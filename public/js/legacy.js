// Reads a phpMyAdmin dump of the old CRM (wogcrm) and turns it into new-CRM records.
// Works in the browser (Admin > Import) and in Node (tools/analyze-dump.mjs).
// Nothing here talks to the server.

// ---------- SQL dump parser ----------
export function parseDump(text) {
  const tables = {};
  const re = /INSERT INTO `(\w+)` \(([^)]*)\) VALUES\s*/g;
  let m;
  while ((m = re.exec(text))) {
    const table = m[1];
    const cols = m[2].split(',').map((c) => c.trim().replace(/`/g, ''));
    let i = re.lastIndex;
    const rows = (tables[table] ||= { cols, rows: [] }).rows;
    // parse tuples until ';'
    for (;;) {
      while (i < text.length && /\s|,/.test(text[i])) i++;
      if (text[i] === ';') { i++; break; }
      if (text[i] !== '(') throw new Error(`Unexpected text in ${table} near position ${i}`);
      i++;
      const vals = [];
      for (;;) {
        while (text[i] === ' ' || text[i] === '\n' || text[i] === '\r' || text[i] === '\t') i++;
        const ch = text[i];
        if (ch === "'") {
          let out = ''; i++;
          for (;;) {
            const c = text[i];
            if (c === undefined) throw new Error('Unterminated string');
            if (c === '\\') {
              const n = text[i + 1];
              out += n === 'n' ? '\n' : n === 'r' ? '\r' : n === 't' ? '\t' : n === '0' ? '' : n === 'Z' ? '\x1a' : n;
              i += 2;
            } else if (c === "'") {
              if (text[i + 1] === "'") { out += "'"; i += 2; } else { i++; break; }
            } else { out += c; i++; }
          }
          vals.push(out);
        } else {
          let j = i;
          while (j < text.length && text[j] !== ',' && text[j] !== ')') j++;
          const raw = text.slice(i, j).trim();
          vals.push(raw.toUpperCase() === 'NULL' ? null : Number.isNaN(Number(raw)) ? raw : Number(raw));
          i = j;
        }
        while (text[i] === ' ' || text[i] === '\n' || text[i] === '\r') i++;
        if (text[i] === ',') { i++; continue; }
        if (text[i] === ')') { i++; break; }
        throw new Error(`Bad row in ${table} near position ${i}`);
      }
      const o = {};
      cols.forEach((c, k) => { o[c] = vals[k]; });
      rows.push(o);
    }
    re.lastIndex = i;
  }
  return tables;
}

// ---------- text fixes ----------
// Old tables were latin1 but held UTF-8 text, so Vietnamese can look like "Nguyá»…n". This repairs it.
const CP1252 = { 0x20ac: 0x80, 0x201a: 0x82, 0x192: 0x83, 0x201e: 0x84, 0x2026: 0x85, 0x2020: 0x86, 0x2021: 0x87, 0x2c6: 0x88, 0x2030: 0x89,
  0x160: 0x8a, 0x2039: 0x8b, 0x152: 0x8c, 0x17d: 0x8e, 0x2018: 0x91, 0x2019: 0x92, 0x201c: 0x93, 0x201d: 0x94, 0x2022: 0x95, 0x2013: 0x96,
  0x2014: 0x97, 0x2dc: 0x98, 0x2122: 0x99, 0x161: 0x9a, 0x203a: 0x9b, 0x153: 0x9c, 0x17e: 0x9e, 0x178: 0x9f };
const utf8 = new TextDecoder('utf-8', { fatal: true });
export function fixText(s) {
  if (typeof s !== 'string' || !/[Â-ô][\u0080-¿Œ-™]/.test(s)) return s;
  const bytes = new Uint8Array(s.length);
  for (let k = 0; k < s.length; k++) {
    const c = s.charCodeAt(k);
    if (c < 0x100) bytes[k] = c;
    else if (CP1252[c] !== undefined) bytes[k] = CP1252[c];
    else return s;
  }
  try { return utf8.decode(bytes); } catch { return s; }
}
const t = (v) => {
  if (v === null || v === undefined) return '';
  const x = fixText(String(v)).trim();
  return x === '0' ? '' : x;
};

export function tsToDate(ts) {
  const n = Number(ts);
  if (!n) return null;
  const d = new Date((n + 43200) * 1000).toISOString().slice(0, 10);
  const y = Number(d.slice(0, 4));
  return y >= 1890 && y <= 2100 ? d : null;
}
const tsToISO = (ts) => (Number(ts) > 0 ? new Date(Number(ts) * 1000).toISOString() : null);
const num = (v) => { const n = Number(String(v ?? '').replace(/[$,\s]/g, '')); return v !== null && v !== '' && Number.isFinite(n) && n !== 0 ? n : null; };
const numZero = (v) => { const n = Number(String(v ?? '').replace(/[$,\s]/g, '')); return v !== null && v !== '' && Number.isFinite(n) ? n : null; };   // keeps 0 (premium $0)

const CARRIER_FIX = {
  'blue shied': 'Blue Shield', 'blue shield': 'Blue Shield', 'blue cross': 'Anthem', 'anthem blue cross': 'Anthem', 'medi-cal': 'Medi-Cal', 'medical': 'Medi-Cal',
  'united health care': 'UHC', 'unitedhealthcare': 'UHC', 'health net': 'Health Net', 'la care': 'LA Care', 'l.a. care': 'LA Care',
  'kaiser permanente': 'Kaiser', 'kaiser': 'Kaiser', 'central health': 'Central Health', 'humana': 'Humana', 'care 1st': 'Care 1st',
};
function carrierOf(raw) {
  let c = t(raw);
  if (!c || /not applied/i.test(c)) return { carrier: null, medicare: false };
  let medicare = false;
  if (/^medicare\s*-\s*/i.test(c)) { medicare = true; c = c.replace(/^medicare\s*-\s*/i, ''); }
  return { carrier: CARRIER_FIX[c.toLowerCase()] || c, medicare };
}
const PLAN_TYPE_FIX = { mapd: 'Medicare Advantage', 'med supplement': 'Supplement' };
const planType = (v) => { const x = t(v); return PLAN_TYPE_FIX[x.toLowerCase()] || x || null; };

function splitName(full) {
  const parts = t(full).split(/\s+/).filter(Boolean);
  if (!parts.length) return {};
  if (parts.length === 1) return { first_name: parts[0] };
  return { first_name: parts[0], last_name: parts[parts.length - 1], middle_name: parts.slice(1, -1).join(' ') || null };
}

// ---------- mapping ----------
export function analyze(tables, { keepOldNumbers = true } = {}) {
  const rows = (n) => tables[n]?.rows || [];
  const stateCode = {};
  for (const s of rows('states')) stateCode[String(s.state).toLowerCase()] = s.code;
  const clients = rows('client');
  const byId = new Map(clients.map((c) => [Number(c.client_id), c]));
  const isPhone = (c) => /phone/i.test(t(c.type));
  // only ObamaCare (and blank) clients come over; Medicare is handled below, other lines (loans, legal, life…) are skipped
  const isOtherType = (c) => { const x = t(c.type); return !!x && !/obama|obm|covered|medicare|phone|lead|prospect/i.test(x); };
  const isLead = (c) => /lead|prospect/i.test(t(c.type)) || /lead|prospect/i.test(t(c.status));
  const typeCounts = {}; const uscCounts = {}; const statusCounts = {};
  for (const c of clients) {
    typeCounts[t(c.type) || '(blank)'] = (typeCounts[t(c.type) || '(blank)'] || 0) + 1;
    uscCounts[t(c.usc) || '(blank)'] = (uscCounts[t(c.usc) || '(blank)'] || 0) + 1;
    statusCounts[t(c.status) || '(blank)'] = (statusCounts[t(c.status) || '(blank)'] || 0) + 1;
  }
  // head of household for each old client row
  const headOf = (c) => {
    let cur = c; const seen = new Set();
    while (Number(cur.master_id) > 0 && byId.has(Number(cur.master_id)) && !seen.has(cur.client_id)) { seen.add(cur.client_id); cur = byId.get(Number(cur.master_id)); }
    return cur;
  };
  const skipped = { other: 0, lead: 0, phone: 0, orphan_members: 0, phone_notes: 0 };
  const groups = new Map(); // head old id -> {head, members[]}
  for (const c of clients) {
    const h = headOf(c);
    if (isPhone(h) || isPhone(c)) { skipped.phone++; continue; }
    if (isLead(h) || isLead(c)) { skipped.lead++; continue; }
    if (isOtherType(h)) { skipped.other++; continue; }
    const k = Number(h.client_id);
    if (!groups.has(k)) groups.set(k, { head: h, members: [] });
    if (c !== h) groups.get(k).members.push(c);
  }
  // owner client for any old client id
  const ownerOf = new Map();
  for (const [k, g] of groups) { ownerOf.set(k, k); for (const m of g.members) ownerOf.set(Number(m.client_id), k); }

  const st = (v) => { const x = t(v); if (!x) return 'CA'; return stateCode[x.toLowerCase()] || (x.length <= 3 ? x.toUpperCase() : x); };
  function person(c) {
    let first = t(c.fname), last = t(c.lname), middle = t(c.mname);
    if (!first && !last) { const sp = splitName(c.fullname); first = sp.first_name || ''; last = sp.last_name || ''; middle = sp.middle_name || ''; }
    const phones = [t(c.phone_cell), t(c.phone_home), t(c.phone_business)].filter(Boolean).filter((v, i, a) => a.indexOf(v) === i);
    const usc = t(c.usc); const gc = t(c.greencardno);
    // US: US CITIZEN, US CITI, CITI, US, USC, CITIZEN, PASSPORT, US BORN(ED). "Born" also ticks US Born.
    // GC: GC, GREENCARD, GREEN CARD. Blank stays blank (unless the old record has a GC #).
    let citizenship = null, cit_other = null, us_born = false;
    if (/green|^gc\b|resident|^pr$/i.test(usc)) citizenship = 'GC';
    else if (/born/i.test(usc)) { citizenship = 'US'; us_born = true; }
    else if (/citi|^us|passport/i.test(usc)) citizenship = 'US';
    else if (!usc && gc) citizenship = 'GC';
    else if (usc && !/^no$/i.test(usc)) { citizenship = 'Other'; cit_other = usc; }
    const incomes = [];
    const inc = (type, name, amt, other = '') => { const a = t(name), b = t(amt); if (a || b) incomes.push({ type, other, text: [a, b].filter(Boolean).join(' - ') }); };
    inc('Wages', c.company, c.company_salary); inc('Wages', c.company2, c.company_salary2); inc('1099', c.business, c.business_salary);
    if (t(c.other_business) || t(c.other_business_salary)) incomes.push({ type: 'Other', other: t(c.other_business), text: t(c.other_business_salary) });
    if (t(c.other_business2) || t(c.other_business_salary2)) incomes.push({ type: 'Other', other: t(c.other_business2), text: t(c.other_business_salary2) });
    return {
      legacy_id: Number(c.client_id), relationship: t(c.relationship) || null,
      first_name: first || null, middle_name: middle || null, last_name: last || null,
      dob: tsToDate(c.dob), gender: t(c.gender) || null, marital: t(c.maritalstatus) || null,
      phone: phones[0] || null, phone2: phones[1] || null, email: t(c.email) || t(c.email2) || null,
      address: t(c.address) || null, city: t(c.city) || null, state: st(c.state), zip: t(c.zipcode) || null,
      ssn: t(c.ssn) || null, citizenship, us_born, cit_other, gc_front: citizenship === 'GC' ? gc || null : null, gc_exp: tsToDate(c.cardexpdate),
      medicare_no: t(c.medicareid) || null, medi_cal: false, incomes,
      // old CRM Household form: Carrier "Not Applied For Insurance" (the only plan info that is brought over)
      plan: { notApplied: /not\s*appl/i.test(t(c.carrier)), tier: t(c.plancode) || null, premium: numZero(c.client_premium), subsidy: num(c.subsidy),
        carrier: carrierOf(c.carrier).carrier, plan_type: planType(c.plantype), eff: tsToDate(c.effective_date) },
    };
  }

  // old client numbers
  const nos = new Map();
  const counts = {};
  for (const [, g] of groups) { const n = Number(g.head.clientno) || 0; if (n) counts[n] = (counts[n] || 0) + 1; }
  const oldNos = Object.keys(counts).map(Number);
  const dupNos = oldNos.filter((n) => counts[n] > 1).length;
  let next = Math.max(9999, ...(keepOldNumbers ? oldNos : [0])) + 1;
  const sortedHeads = [...groups.keys()].sort((a, b) => a - b);
  for (const k of sortedHeads) {
    const n = Number(groups.get(k).head.clientno) || 0;
    nos.set(k, keepOldNumbers && n && counts[n] === 1 ? n : next++);
  }

  // household members keep their old Client # when it is not used by anyone else
  const usedNos = new Set(nos.values());
  const memberCount = {};
  for (const [, g] of groups) for (const m of g.members) { const n = Number(m.clientno) || 0; if (n) memberCount[n] = (memberCount[n] || 0) + 1; }
  const memberNo = (m) => { const n = Number(m.clientno) || 0; return n && keepOldNumbers && memberCount[n] === 1 && !usedNos.has(n) ? n : null; };

  const items = new Map();
  for (const k of sortedHeads) {
    const g = groups.get(k); const h = g.head;
    const typ = t(h.type);
    const { carrier: hc, medicare: hm } = carrierOf(h.carrier);
    const isMed = /medicare/i.test(typ) || hm || /mapd|supplement/i.test(t(h.plantype));
    const persons = [person(h), ...g.members.map((m) => ({ ...person(m), client_no: memberNo(m) }))];
    if (persons[0].medicare_no && !isMed) { /* keep as OBM + medicare no */ }
    const legacy = {};
    for (const f of ['type', 'status', 'client_app_status', 'title', 'inus1996', 'currinsured', 'householdcount', 'addref_no', 'email2', 'note']) {
      const x = t(h[f]); if (x && f !== 'note') legacy[f] = x;
    }
    if (tsToDate(h.applicationdate)) legacy.applicationdate = tsToDate(h.applicationdate);
    if (tsToDate(h.processcompletedate)) legacy.processcompletedate = tsToDate(h.processcompletedate);
    items.set(k, {
      legacy_id: k, client_no: nos.get(k),
      _medHead: isMed && !/obm|obama|covered/i.test(typ),
      client: { is_obm: !isMed || /obm|obama|covered/i.test(typ), is_medicare: isMed, agent: t(h.agent) || null, case_no: t(h.cccno) || null,
        created_at: tsToISO(h.createdate), created_by: t(h.uploadedby) || null, legacy },
      persons, relations: [], policies: [], notes: [],
      _clientPlan: hc || t(h.planname) || t(h.plancode) ? {
        kind: isMed ? 'Medicare' : 'OBM', case_no: t(h.cccno) || null, carrier: hc, plan_type: planType(h.plantype), tier: t(h.plancode) || null,
        plan_name: t(h.planname) || null, premium: numZero(h.client_premium), subsidy: num(h.subsidy), total: null,
        effective_date: tsToDate(h.effective_date), created_at: tsToISO(h.createdate), created_by: t(h.uploadedby) || null, legacy_id: null } : null,
      _note: t(h.note) ? { body: t(h.note), created_at: tsToISO(h.createdate), created_by: t(h.uploadedby) || null, legacy_id: null } : null,
    });
    for (const m of g.members) if (t(m.note)) items.get(k).notes.push({ body: `(${[t(m.fname), t(m.lname)].filter(Boolean).join(' ')}) ${t(m.note)}`, created_at: tsToISO(m.createdate), created_by: t(m.uploadedby) || null });
  }

  const orphan = { policies: 0, notes: 0, relations: 0 };
  for (const p of rows('client_policy')) {
    const k = ownerOf.get(Number(p.client_id)); const it = k && items.get(k);
    if (!it) { orphan.policies++; continue; }
    const { carrier, medicare } = carrierOf(p.carrier);
    const pt = planType(p.plantype);
    const kind = medicare || /medicare|supplement/i.test(pt || '') || /med supp|pdp|mapd/i.test(t(p.coverage)) ? 'Medicare' : 'OBM';
    it.policies.push({ legacy_id: Number(p.client_polocy_id), kind, case_no: t(p.policyno) || null, carrier, plan_type: pt, tier: t(p.plancode) || null,
      plan_name: [t(p.planname), /health/i.test(t(p.coverage)) || !t(p.coverage) ? '' : `(${t(p.coverage)})`].filter(Boolean).join(' ') || null,
      premium: numZero(p.client_premium), subsidy: num(p.subsidy), total: num(p.total), effective_date: tsToDate(p.effective_date),
      created_at: tsToISO(p.createdate), created_by: t(p.uploadedby) || null });
    if (kind === 'Medicare') it.client.is_medicare = true;
  }
  let remindersOpen = 0, remindersClosed = 0;
  for (const n of rows('client_notes')) {
    const k = ownerOf.get(Number(n.client_id)); const it = k && items.get(k);
    if (!it) { orphan.notes++; continue; }
    const body = t(n.note); // note subjects are not imported
    if (!body) continue;
    let reminder = null;
    if (Number(n.remind) > 0) {
      if (Number(n.remind_close) === 0) { remindersOpen++; reminder = { date: tsToDate(n.remind), text: body.slice(0, 120), created_by: t(n.uploadedby) || null }; }
      else remindersClosed++;
    }
    it.notes.push({ legacy_id: Number(n.client_notes_id), body, created_at: tsToISO(n.createdate), created_by: t(n.uploadedby) || null, reminder: reminder?.date ? reminder : null });
  }
  for (const r of rows('client_relation')) {
    const k = ownerOf.get(Number(r.client_id)); const it = k && items.get(k);
    if (!it) { orphan.relations++; continue; }
    if (!t(r.name)) continue;
    const dobRaw = t(r.dob);
    it.relations.push({ legacy_id: Number(r.client_relation_id), type: t(r.type) || null, name: t(r.name),
      dob: /^\d{6,}$/.test(dobRaw) ? (tsToDate(dobRaw) || dobRaw) : dobRaw || null, phone: t(r.phone_cell) || t(r.phone_business) || null, note: t(r.note) || null });
  }
  // client-row plan & note
  for (const it of items.values()) {
    if (it._clientPlan && !it.policies.length) it.policies.push(it._clientPlan);
    if (it._note) it.notes.push(it._note);
    delete it._clientPlan; delete it._note;
    // household members: same address?
    const p0 = it.persons[0];
    for (const p of it.persons.slice(1)) p.same_address = !p.address || (p.address === p0.address && p.zip === p0.zip);
  }

  // Old Medicare clients are not imported. OBM clients keep everything except their Medicare policies.
  const med = { clients: 0, policies: 0 };
  for (const [k, it] of items) {
    const onlyMed = it.policies.length && it.policies.every((p) => p.kind === 'Medicare');
    if (it._medHead || onlyMed) { med.clients++; items.delete(k); continue; }
    const before = it.policies.length;
    it.policies = it.policies.filter((p) => p.kind !== 'Medicare');
    med.policies += before - it.policies.length;
    it.client.is_obm = true; it.client.is_medicare = false;
    delete it._medHead;
  }
  const list = [...items.values()];
  const citRes = {};
  for (const i of list) for (const p of i.persons) { const k = p.citizenship ? p.citizenship + (p.us_born ? ' + US Born' : '') : '(blank)'; citRes[k] = (citRes[k] || 0) + 1; }
  const summary = {
    old_client_rows: clients.length, households: list.length,
    household_members: list.reduce((a, i) => a + i.persons.length - 1, 0),
    skipped_phone_clients: skipped.phone, skipped_leads: skipped.lead, skipped_other_types: skipped.other, skipped_medicare_clients: med.clients, medicare_policies_dropped: med.policies,
    obm: list.filter((i) => i.client.is_obm).length, medicare: list.filter((i) => i.client.is_medicare).length,
    policies: list.reduce((a, i) => a + i.policies.length, 0), notes: list.reduce((a, i) => a + i.notes.length, 0),
    relations: list.reduce((a, i) => a + i.relations.length, 0),
    reminders_open: remindersOpen, reminders_closed_dropped: remindersClosed,
    orphans_skipped: orphan, files_not_moved: rows('client_files').length,
    old_client_numbers: { used: oldNos.length, duplicated: dupNos, min: oldNos.length ? Math.min(...oldNos) : null, max: oldNos.length ? Math.max(...oldNos) : null },
    cit_result: citRes, type_values: typeCounts, usc_values: uscCounts, status_values: statusCounts,
  };
  return { items: list, summary };
}

// Splits records into upload batches (~1.5 MB or 250 clients each).
export function batches(items, maxBytes = 1_500_000, maxCount = 250) {
  const out = []; let cur = []; let size = 0;
  for (const it of items) {
    const s = JSON.stringify(it).length;
    if (cur.length && (size + s > maxBytes || cur.length >= maxCount)) { out.push(cur); cur = []; size = 0; }
    cur.push(it); size += s;
  }
  if (cur.length) out.push(cur);
  return out;
}


// Household Edit plan rows of the old CRM (Qualified Tiers, Premium, Subsidy, Carrier, Plan Type, Effective Date, "Not Applied For Insurance")
// for every person that is already imported. The server skips anybody edited in the new CRM since 10/28/2026.
export function planList(tables) {
  const { items } = analyze(tables, { keepOldNumbers: true });
  const out = [];
  for (const it of items.values()) for (const p of it.persons) {
    const x = p.plan; if (!p.legacy_id || !x) continue;
    const carrier = x.notApplied ? 'Not Applied For Insurance' : x.carrier;
    if (!(carrier || x.tier || x.premium !== null || x.subsidy !== null || x.plan_type || x.eff)) continue;
    out.push({ legacy_id: p.legacy_id, tier: x.tier, premium: x.premium, subsidy: x.subsidy, carrier, plan_type: x.plan_type, eff: x.eff });
  }
  return out;
}

// [old note id, old client id] for every old note: which household member wrote / owns it (Settings > Import > Fix note owners)
export function noteOwnerPairs(tables) {
  return (tables.client_notes?.rows || []).map((n) => [Number(n.client_notes_id), Number(n.client_id)]).filter(([a, b]) => a > 0 && b > 0);
}
