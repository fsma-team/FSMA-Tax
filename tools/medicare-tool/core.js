// Pub Club - Medicare folder tool: pure logic (no browser needed, so it can be tested in Node).
(function (root) {
  'use strict';
  const PBT = {};

  // ---------- names ----------
  const nameKey = (v) => String(v || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[đĐ]/g, 'd').replace(/\s+/g, ' ').trim().toLowerCase();
  const tokens = (v) => nameKey(v).split(/[^a-z0-9]+/).filter(Boolean);
  PBT.nameKey = nameKey;
  // 0..1: share of name words that are the same (order does not matter)
  PBT.nameSim = (a, b) => {
    const A = new Set(tokens(a)); const B = new Set(tokens(b));
    if (!A.size || !B.size) return 0;
    let n = 0; for (const x of A) if (B.has(x)) n++;
    return n / Math.max(A.size, B.size);
  };
  PBT.sameNameSet = (a, b) => { const A = tokens(a).sort().join(' '); const B = tokens(b).sort().join(' '); return !!A && A === B; };

  // "23.  DAO BUI" -> { no: 23, name: "DAO BUI" }
  PBT.parseFolderName = (dir) => {
    const m = /^\s*(\d{1,6})\s*\.?\s*[-.]?\s*(.+?)\s*$/.exec(String(dir || ''));
    if (!m) return null;
    return { no: Number(m[1]), name: m[2].replace(/\s+/g, ' ').toUpperCase() };
  };

  // ---------- file type / year from the file name ----------
  PBT.classifyFile = (name) => {
    const n = String(name || ''); const low = n.toLowerCase();
    const ext = (/\.([a-z0-9]+)$/.exec(low) || [])[1] || '';
    const ym = /(?:^|[^0-9])(20\d{2})(?!\d)/.exec(n);
    const year = ym ? Number(ym[1]) : null;
    let kind = 'OTHER';
    const has = (re) => re.test(low);
    if (['docx', 'txt'].includes(ext)) kind = 'NOTES';
    else if (has(/\bsoa\b|scope of/)) kind = 'SOA';
    else if (has(/\bhra\b|health risk/)) kind = 'HRA';
    else if (has(/\bapp(lication)?\b|\bapp\d|\d app\b/)) kind = 'APP';
    else if (has(/medicare/) && has(/card|mbi|\+|id/) && !has(/other agent/)) kind = 'MEDICARE CARD';
    else if (has(/medicare/) && !has(/other agent/)) kind = 'MEDICARE CARD';
    else if (has(/\bid\b|driver|license|dl\b/)) kind = 'ID';
    // "ID + MEDICARE" = one scan with both
    const both = /\bid\b/.test(low) && /medicare/.test(low);
    if (both) kind = 'ID';
    return { kind, year, ext, both };
  };

  // ---------- dates ----------
  const pad = (n) => String(n).padStart(2, '0');
  const dim = (y, m) => new Date(Date.UTC(y, m, 0)).getUTCDate();
  const iso = (y, m, d) => `${y}-${pad(m)}-${pad(d)}`;
  // "04/07/2022", "6/23/2023", "1/28/24", "10/01" -> {m, d, y|null}
  PBT.parseDate = (text) => {
    const m = /^\s*(\d{1,2})\s*[/.-]\s*(\d{1,2})(?:\s*[/.-]\s*(\d{4}|\d{2}))?\s*$/.exec(String(text || ''));
    if (!m) return null;
    const mo = +m[1], d = +m[2]; let y = m[3] ? +m[3] : null;
    if (y !== null && y < 100) y += y > 40 ? 1900 : 2000;
    if (mo < 1 || mo > 12 || d < 1 || d > 31) return null;
    if (y !== null && d > dim(y, mo)) return null;
    return { m: mo, d, y };
  };
  const dayNum = (y, m, d) => Math.floor(Date.UTC(y, m - 1, d) / 86400000);

  // Notes are oldest -> newest. A date without a year takes the year of the line before it
  // (the next year when it jumps clearly backwards). Lines before the first full date use the first full date.
  PBT.inferYears = (rows, fallbackYear) => {
    let prev = null;
    for (const r of rows) {
      if (!r.pd) continue;
      if (r.pd.y !== null) { prev = { y: r.pd.y, m: r.pd.m, d: r.pd.d }; r.date = iso(r.pd.y, r.pd.m, r.pd.d); continue; }
      let y = prev ? prev.y : null;
      if (y !== null) {
        const dn = dayNum(y, r.pd.m, Math.min(r.pd.d, dim(y, r.pd.m))); const pn = dayNum(prev.y, prev.m, prev.d);
        if (dn < pn - 60) y += 1;
        r.guessed = true;
      }
      r.pd.y = y; if (y !== null) { r.date = iso(y, r.pd.m, Math.min(r.pd.d, dim(y, r.pd.m))); prev = { y, m: r.pd.m, d: r.pd.d }; }
    }
    // rows at the start without a year: use the year of the first full date after them, else the file year
    const firstFull = rows.find((r) => r.pd && r.pd.y !== null && !r.guessed);
    for (let i = 0; i < rows.length; i++) {
      const r = rows[i]; if (!r.pd || r.date) continue;
      const y = firstFull ? firstFull.pd.y : fallbackYear || null;
      if (y !== null) {
        let yy = y;
        if (firstFull && dayNum(yy, r.pd.m, 1) > dayNum(firstFull.pd.y, firstFull.pd.m, firstFull.pd.d) + 30) yy -= 1;
        r.date = iso(yy, r.pd.m, Math.min(r.pd.d, dim(yy, r.pd.m))); r.guessed = true;
      }
    }
    return rows;
  };

  // ---------- notes .docx (read word/document.xml) ----------
  const unxml = (s) => s.replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&apos;/g, "'").replace(/&amp;/g, '&');
  const paraText = (p) => unxml(p.replace(/<w:tab\b[^>]*\/>/g, '\t').replace(/<w:(?:br|cr)\b[^>]*\/>/g, '\n').replace(/<\/w:t>\s*<w:t[^>]*>/g, '').replace(/<(?!\/?w:t\b)[^>]*>/g, '').replace(/<\/?w:t[^>]*>/g, ''));
  PBT.parseDocxXml = (xml) => {
    const body = (/<w:body[^>]*>([\s\S]*)<\/w:body>/.exec(xml) || [0, xml])[1];
    const tables = []; const header = [];
    let rest = body;
    rest = rest.replace(/<w:tbl>[\s\S]*?<\/w:tbl>/g, (tbl) => {
      const rows = [];
      for (const tr of tbl.match(/<w:tr[ >][\s\S]*?<\/w:tr>/g) || []) {
        const cells = (tr.match(/<w:tc>[\s\S]*?<\/w:tc>/g) || []).map((tc) => (tc.match(/<w:p[ >][\s\S]*?<\/w:p>/g) || []).map(paraText).join('\n').replace(/[ \t]+\n/g, '\n').trim());
        rows.push(cells);
      }
      tables.push(rows); return '';
    });
    for (const p of rest.match(/<w:p[ >][\s\S]*?<\/w:p>/g) || []) { const t = paraText(p).trim(); if (t) header.push(t); }
    return { header, tables };
  };

  const carrierOfId = (label) => { const k = nameKey(label); if (/^delta/.test(k)) return 'Delta Dental'; return label.trim() || null; };
  PBT.parseMemberIds = (lines) => {
    const out = []; const idx = new Map();
    const add = (id, carrier) => {
      id = String(id || '').trim(); if (id.length < 5) return;
      const k = id.toUpperCase();
      if (idx.has(k)) { const o = out[idx.get(k)]; if (!o.carrier && carrier) o.carrier = carrier; return; }   // same number written twice: keep the carrier
      idx.set(k, out.length); out.push({ member_id: k, carrier: carrier || null });
    };
    for (const line of lines) {
      if (/\bpcp\b/i.test(line)) continue;
      let m;
      if ((m = /\bdelta\s*(?:dental\s*)?id\s*#?\s*[:#]?\s*([A-Za-z0-9-]{5,})/i.exec(line))) add(m[1], 'Delta Dental');
      else if ((m = /\bmember\s*id\s*#?\s*[:#]?\s*([A-Za-z0-9-]{5,})/i.exec(line))) add(m[1], null);
    }
    return out;
  };

  // table DATE | NOTE | NAME -> notes. A row with no date continues the line before it. Empty rows are dropped.
  PBT.parseNotesTable = (rows, fallbackYear) => {
    let start = 0;
    if (rows.length && /date/i.test(rows[0][0] || '') && /note/i.test(rows[0][1] || '')) start = 1;
    const out = [];
    for (const cells of rows.slice(start)) {
      const date = (cells[0] || '').trim(); const text = (cells[1] || '').trim(); const by = (cells[2] || '').trim();
      if (!date && !text && !by) continue;
      if (!date && out.length) { if (text) out[out.length - 1].text += '\n' + text; if (by && !out[out.length - 1].by) out[out.length - 1].by = by; continue; }
      if (!text) continue;
      out.push({ dateRaw: date, pd: PBT.parseDate(date), text, by: by || null, date: null, guessed: false });
    }
    PBT.inferYears(out, fallbackYear);
    return out;
  };

  // plain .txt note: a line that starts with a date starts a new note
  PBT.parseNoteTxt = (text, fallbackYear) => {
    const out = [];
    for (const raw of String(text || '').replace(/\r/g, '').split('\n')) {
      const line = raw.replace(/\s+$/, '');
      const m = /^\s*(\d{1,2}\/\d{1,2}(?:\/\d{2,4})?)\s*[-:]?\s*(.*)$/.exec(line);
      if (m && PBT.parseDate(m[1])) out.push({ dateRaw: m[1], pd: PBT.parseDate(m[1]), text: m[2].trim(), by: null, date: null, guessed: false });
      else if (line.trim()) { if (out.length) out[out.length - 1].text += (out[out.length - 1].text ? '\n' : '') + line.trim(); else out.push({ dateRaw: '', pd: null, text: line.trim(), by: null, date: null, guessed: false }); }
    }
    PBT.inferYears(out, fallbackYear);
    return out.filter((n) => n.text);
  };

  // ---------- who wrote the note ----------
  // aliases: { "dong": "Elon Dong Dang", ... } (keys without accents). users: display names on the web.
  PBT.DEFAULT_ALIASES = { 'dong': 'Elon Dong Dang', 'đông': 'Elon Dong Dang', 'elon': 'Elon Dong Dang', 'hoa': 'Hoà', 'bao': 'Hailey Yen', 'ngoc': 'Kim Ngọc Nguyen', 'nina': 'Nina Ngọc Nguyễn' };
  PBT.mapAuthor = (raw, users, aliases) => {
    const r = String(raw || '').trim(); if (!r) return { name: null, mapped: true };
    const k = nameKey(r);
    const byKey = new Map(users.map((u) => [nameKey(u), u]));
    if (byKey.has(k)) return { name: byKey.get(k), mapped: true };
    const al = {}; for (const [a, v] of Object.entries(aliases || {})) al[nameKey(a)] = v;
    if (al[k]) { const t = al[k]; return { name: byKey.get(nameKey(t)) || t, mapped: true }; }
    const hits = users.filter((u) => tokens(u).includes(k));
    if (hits.length === 1) return { name: hits[0], mapped: true };
    return { name: r, mapped: false };
  };

  // ---------- Medicare number (MBI) ----------
  const A = 'AC-HJKMNP-RT-Y'; // letters allowed (no S L O I B Z)
  const MBI_RE = new RegExp(`^[1-9][${A}][${A}0-9][0-9][${A}][${A}0-9][0-9][${A}]{2}[0-9]{2}$`);
  PBT.isMbi = (s) => MBI_RE.test(String(s || '').toUpperCase());
  const NUMFIX = { O: '0', Q: '0', D: '0', I: '1', L: '1', S: '5', B: '8', Z: '2', G: '6' };
  // positions that must be a digit (1-based): 1, 4, 7, 10, 11 ; letter: 2, 5, 8, 9 ; either: 3, 6
  const DIGIT_POS = new Set([0, 3, 6, 9, 10]);
  PBT.repairMbi = (raw) => {
    const s = String(raw || '').toUpperCase().replace(/[^A-Z0-9]/g, '');
    if (s.length !== 11) return null;
    if (MBI_RE.test(s)) return { mbi: s, repaired: false };
    let t = '';
    for (let i = 0; i < 11; i++) { const c = s[i]; t += DIGIT_POS.has(i) && NUMFIX[c] ? NUMFIX[c] : c; }
    return MBI_RE.test(t) ? { mbi: t, repaired: true } : null;
  };
  // find MBI candidates in OCR text (spaces / dashes inside are allowed)
  PBT.findMbis = (text) => {
    const out = []; const seen = new Set();
    const re = /(?:[A-Za-z0-9][ \-]?){11}/g; let m;
    const flat = String(text || '').replace(/[\r\n]+/g, '\n');
    for (const line of flat.split('\n')) {
      re.lastIndex = 0;
      while ((m = re.exec(line))) {
        const cand = m[0].replace(/[ \-]/g, ''); if (cand.length !== 11) continue;
        const r = PBT.repairMbi(cand); if (r && !seen.has(r.mbi)) { seen.add(r.mbi); out.push({ ...r, text: m[0] }); }
        re.lastIndex = m.index + 1;
      }
    }
    return out;
  };

  // ---------- one Medicare number from several readings (card scan, ID scan, application text, notes, web) ----------
  // cands: [{ mbi, conf, src, kind: 'text' | 'ocr' | 'note' | 'web' }]. Readings that differ by a few characters are the same number read
  // differently (T / 7, A / 4 ...): each position is voted by weight (typed text 1, web .9, note .5, OCR = its confidence).
  PBT.consensusMbi = (cands) => {
    cands = (cands || []).filter((c) => PBT.isMbi(c.mbi)).map((c) => ({ ...c, mbi: String(c.mbi).toUpperCase() }));
    if (!cands.length) return null;
    const W = { text: 1, web: 0.9, note: 0.5 };
    const w = (c) => (c.kind === 'ocr' ? Math.max(0.1, (c.conf || 50) / 100) : W[c.kind] || 0.5);
    const ham = (a, b) => { let n = 0; for (let i = 0; i < 11; i++) if (a[i] !== b[i]) n++; return n; };
    const clusters = [];
    for (const c of [...cands].sort((a, b) => w(b) - w(a))) {
      const cl = clusters.find((k) => k.members.some((m) => ham(m.mbi, c.mbi) <= 3));
      if (cl) cl.members.push(c); else clusters.push({ members: [c] });
    }
    for (const cl of clusters) cl.weight = cl.members.reduce((a, m) => a + w(m), 0);
    clusters.sort((a, b) => b.weight - a.weight);
    const best = clusters[0];
    let mbi = ''; const conflicts = [];
    for (let i = 0; i < 11; i++) {
      const votes = new Map(); for (const m of best.members) votes.set(m.mbi[i], (votes.get(m.mbi[i]) || 0) + w(m));
      const ranked = [...votes.entries()].sort((a, b) => b[1] - a[1]);
      mbi += ranked[0][0]; if (ranked.length > 1) conflicts.push({ pos: i + 1, chars: ranked.map((r) => r[0]) });
    }
    if (!PBT.isMbi(mbi)) mbi = best.members[0].mbi;
    const exact = new Set(best.members.filter((m) => m.mbi === mbi).map((m) => m.src)).size;
    const kinds = [...new Set(best.members.map((m) => m.kind))];
    const exactKinds = [...new Set(best.members.filter((m) => m.mbi === mbi).map((m) => m.kind))];
    const ocrConf = Math.max(0, ...best.members.filter((m) => m.kind === 'ocr').map((m) => m.conf || 0));
    return { mbi, exact, kinds, exactKinds, support: [...new Set(best.members.map((m) => m.src))], conflicts, fixed: best.members.some((m) => m.mbi !== mbi), ocrConf,
      other: clusters.slice(1).flatMap((cl) => cl.members.map((m) => ({ mbi: m.mbi, src: m.src }))) };
  };

  // ---------- date of birth from OCR text ----------
  // ---------- a US mailing address in free text (typed PDF, OCR of a driver licence / application, notes) ----------
  // returns [{ address, city, state, zip, line, ctx }] in the order found
  const US_ST = new Set('AL AK AZ AR CA CO CT DE FL GA HI ID IL IN IA KS KY LA ME MD MA MI MN MS MO MT NE NV NH NJ NM NY NC ND OH OK OR PA RI SC SD TN TX UT VT VA WA WV WI WY DC PR GU'.split(' '));
  const STREET_T = '(?:ST|STREET|AVE|AV|AVENUE|RD|ROAD|BLVD|BOULEVARD|DR|DRIVE|LN|LANE|WAY|CT|COURT|PL|PLACE|CIR|CIRCLE|PKWY|PARKWAY|HWY|HIGHWAY|TER|TERRACE|TRL|TRAIL|LOOP|SQ|PLZ|PLAZA|ROW|RUN|PT|POINT|XING|WALK|PATH|CV|COVE|GRN|GLN|HTS)';
  const UNIT = '(?:\\s*,?\\s*(?:#|APT|UNIT|SPC|SPACE|STE|SUITE|SP|BLDG|TRLR)\\.?\\s*#?\\s*[A-Z0-9-]{1,6})?';
  const RE_STREET = new RegExp(`\\b(\\d{1,6}[A-Z]?(?:\\s+[NSEW]\\.?)?(?:\\s+[A-Z0-9][A-Z0-9'.-]*){1,5}\\s+${STREET_T}\\b\\.?${UNIT})`, 'i');
  const RE_POBOX = /\b(P\.?\s*O\.?\s*BOX\s+\d{1,6})\b/i;
  const RE_CSZ = /(?:^|[\s,:])([A-Z][A-Z .'-]{1,28}?)\s*,?\s+([A-Z]{2})\.?\s+(\d{5})(?:\s*-\s*\d{4})?(?!\d)/i;
  const BAD_CTX = /\b(business|agent|broker|producer|agency|insurance (?:company|services)|plan sponsor|send (?:this|to|your)|mail (?:to|this)|return (?:to|this)|attn|corporate|headquarters|customer service|member services|our address|office address|po box 1|website|www\.|\.com)\b/i;
  PBT.findAddress = (text) => {
    const lines = String(text || '').split(/\r?\n/).map((l) => l.replace(/[|_~"“”]+/g, ' ').replace(/\s+/g, ' ').trim()).filter(Boolean);
    const out = [];
    lines.forEach((l, i) => {
      const m = RE_CSZ.exec(l); if (!m || !US_ST.has(m[2].toUpperCase())) return;
      const pre = l.slice(0, m.index + m[0].indexOf(m[1])) + m[1];   // everything before the state
      let city = m[1].replace(/^(city|ciudad)\s*:?\s*/i, '').trim();
      let street = null;
      const sb = RE_STREET.exec(pre) || RE_POBOX.exec(pre);
      if (sb) {   // "123 MAIN ST WESTMINSTER CA 92683" on one line: the city is what is left after the street
        street = sb[1]; city = pre.slice(sb.index + sb[1].length).replace(/^[\s,]+/, '').replace(/\s*,\s*$/, '').trim();
        if (city.split(' ').length > 4) city = city.split(' ').slice(-3).join(' ');
      } else {
        for (let j = i - 1; j >= Math.max(0, i - 2) && !street; j--) {
          const x = RE_STREET.exec(lines[j]) || RE_POBOX.exec(lines[j]);
          if (x) street = x[1];
          else if (/^\d{1,6}[A-Z]?\s+[A-Z][A-Z0-9 .'#-]{2,45}$/i.test(lines[j]) && !/\d{5}/.test(lines[j].slice(1))) street = lines[j];
        }
      }
      if (!street) return;
      city = city.replace(/^\d+\s*/, '').replace(/[^A-Za-z .'-]/g, '').trim();
      if (!city || city.length < 2 || /^(state|zip|city|ca)$/i.test(city)) return;
      const ctx = lines.slice(Math.max(0, i - 3), i + 1).join(' ');
      out.push({ address: street.replace(/\s+/g, ' ').replace(/[.,]+$/, '').toUpperCase(), city: city.toUpperCase(), state: m[2].toUpperCase(), zip: m[3], line: i, ctx, bad: BAD_CTX.test(ctx) });
    });
    // forms with labels: "Address: 123 Main St ... City: Westminster  State: CA  ZIP: 92683" (one or more lines)
    const flat = lines.join('\n');
    const lc = /\bcity\s*[:.]?\s*([A-Z][A-Z .'-]{1,28}?)\s+state\s*[:.]?\s*([A-Z]{2})\b[\s\S]{0,25}?\bzip(?:\s*code)?\s*[:.]?\s*(\d{5})/i.exec(flat);
    if (lc && US_ST.has(lc[2].toUpperCase()) && !out.some((o) => o.zip === lc[3])) {
      const before = flat.slice(Math.max(0, lc.index - 220), lc.index);
      const st = [...before.matchAll(/\b(?:street\s+address|residence\s+address|permanent\s+address|home\s+address|address(?:\s*\(?line\s*1\)?)?)\s*[:.]?\s*(\d{1,6}[A-Z]?\s+[A-Z0-9][A-Z0-9 .'#-]{2,48})/gi)].pop();
      if (st) {
        const street = st[1].trim();
        const ctx = flat.slice(Math.max(0, lc.index - 220), lc.index + 40).replace(/\s+/g, ' ');
        out.push({ address: street.toUpperCase(), city: lc[1].trim().toUpperCase(), state: lc[2].toUpperCase(), zip: lc[3], line: flat.slice(0, lc.index).split('\n').length - 1, ctx, bad: /\b(agent|broker|producer|agency)\b/i.test(before.slice(-120)) });
      }
    }
    return out;
  };
  // first address that is not a company / agent address
  // order: not a company context, California, a street (not a P.O. Box), first found
  PBT.pickAddress = (text) => {
    const all = PBT.findAddress(text).filter((a) => !a.bad);
    const score = (a) => (a.state === 'CA' ? 2 : 0) + (/BOX/.test(a.address) ? 0 : 1);
    return all.sort((a, b) => score(b) - score(a) || a.line - b.line)[0] || null;
  };

  PBT.findDob = (text, nowYear) => {
    const cy = nowYear || new Date().getFullYear();
    const lines = String(text || '').split(/\r?\n/);
    const cands = [];
    const re = /(\d{1,2})\s*[/\-.]\s*(\d{1,2})\s*[/\-.]\s*(\d{4})/g; let m;
    lines.forEach((line, i) => {
      re.lastIndex = 0;
      while ((m = re.exec(line))) {
        const mo = +m[1], d = +m[2], y = +m[3];
        if (mo < 1 || mo > 12 || d < 1 || d > 31 || y < 1900 || y > cy - 18) continue;
        const ctx = (lines[i - 1] || '') + ' ' + line.slice(Math.max(0, m.index - 14), m.index);
        const labeled = /\b(dob|d\.o\.b|birth|born|date of birth)\b/i.test(ctx);
        const bad = /\b(exp|expir|iss|issue|valid|eff)\b/i.test(line.slice(Math.max(0, m.index - 12), m.index));
        cands.push({ date: iso(y, mo, d), labeled, bad, y });
      }
    });
    const good = cands.filter((c) => !c.bad);
    // a California licence prints the birth date again as 8 digits (11041956): seeing both = sure
    const flat = String(text || '').replace(/[^0-9]/g, '');
    const compact = (d) => d.slice(5, 7) + d.slice(8, 10) + d.slice(0, 4);
    const twice = good.find((c) => flat.includes(compact(c.date)) && flat.split(compact(c.date)).length > 1 && String(text).includes(compact(c.date)));
    const lab = good.find((c) => c.labeled) || twice; if (lab) return { dob: lab.date, certain: true };
    const old = good.filter((c) => c.y <= cy - 50);
    if (old.length === 1) return { dob: old[0].date, certain: false };
    const uniq = [...new Set(old.map((c) => c.date))];
    if (uniq.length === 1) return { dob: uniq[0], certain: false };
    return null;
  };

  // does the OCR text look like this person? (60% of the name words must be there)
  PBT.ocrNameOk = (text, folderName) => {
    const flat = nameKey(text).replace(/[^a-z0-9]/g, ''); const toks = tokens(folderName).filter((t) => t.length >= 2);
    if (!toks.length || !flat) return null;
    const hit = toks.filter((t) => flat.includes(t)).length;
    return hit / toks.length >= 0.6;
  };

  // ---------- application PDF text (lines with x positions made from pdf.js items) ----------
  PBT.linesFromItems = (items) => {
    const rows = [];
    for (const it of items) {
      if (!it.str || !it.str.trim()) continue;
      const y = it.y; let row = rows.find((r) => Math.abs(r.y - y) <= 3);
      if (!row) { row = { y, items: [] }; rows.push(row); }
      row.items.push({ x: it.x, w: it.w || 0, s: it.str });
    }
    rows.sort((a, b) => b.y - a.y);
    return rows.map((r) => {
      r.items.sort((a, b) => a.x - b.x); const segs = [];
      for (const it of r.items) {
        const last = segs[segs.length - 1];
        if (last && it.x - (last.x + last.w) < 5) { last.s += (it.x - (last.x + last.w) > 1 ? ' ' : '') + it.s; last.w = it.x + it.w - last.x; }
        else segs.push({ x: it.x, w: it.w, s: it.s });
      }
      return { y: r.y, segs, text: segs.map((s) => s.s.trim()).join('  ') };
    });
  };
  const LABELS = ['confirmation number', 'application date', 'plan name', 'selected plan', 'contact / plan / segment id', 'effective date', 'monthly premium', 'total monthly premium', 'carrier name', 'address 1', 'address 2', 'city', 'state', 'zip', 'zip code', 'business phone', 'website', 'first name', 'last name', 'date of birth', 'phone number', 'member name', 'county', 'email', 'phone', 'sex', 'middle initial', 'address (line 1)', 'address (line 2)', 'address line 1', 'address line 2', 'street address', 'residence address', 'home address', 'permanent address', 'mailing address', 'address', 'apt / unit', 'apartment', 'zip/postal code', 'postal code'];
  const lab = (s) => nameKey(s).replace(/\*/g, '').replace(/\s+/g, ' ').trim();
  PBT.field = (lines, label, from = 0) => {
    const L = lab(label);
    for (let i = from; i < lines.length; i++) {
      const segs = lines[i].segs; const k = segs.findIndex((s) => lab(s.s) === L);
      if (k < 0) continue;
      const nextSeg = segs[k + 1];
      if (nextSeg && !LABELS.includes(lab(nextSeg.s))) return { value: nextSeg.s.trim(), line: i };   // "Label   value" on one line
      const lx = segs[k].x; const nl = segs.slice(k + 1).find((s) => LABELS.includes(lab(s.s)));
      for (let j = i + 1; j <= i + 2 && j < lines.length; j++) {
        const cand = lines[j].segs.filter((s) => s.x >= lx - 6 && (!nl || s.x < nl.x - 2)).sort((a, b) => a.x - b.x)[0];
        if (cand && !LABELS.includes(lab(cand.s))) return { value: cand.s.trim(), line: j };
      }
      return { value: '', line: i };
    }
    return null;
  };
  const effToIso = (v) => {
    const t = String(v || '').trim(); let m;
    if ((m = /^(\d{2})(\d{2})(\d{4})$/.exec(t))) return iso(+m[3], +m[1], +m[2]);
    const p = PBT.parseDate(t); return p && p.y ? iso(p.y, p.m, p.d) : null;
  };
  PBT.pickCarrier = (text, carriers) => {
    const k = nameKey(text); if (!k) return null;
    const hits = (carriers || []).filter((c) => k.includes(nameKey(c)));
    if (hits.length) return hits.sort((a, b) => b.length - a.length)[0];
    const first = (carriers || []).find((c) => tokens(c)[0] && tokens(c)[0] === tokens(text)[0]);
    return first || String(text).trim().slice(0, 80);
  };
  // address of the member on a typed application: labels first, then "Member Address" block, then any address in the text
  function pickAppAddress(g, oldAddr, allLines) {
    const first = (...ls) => { for (const l of ls) { const v = g(l); if (v && !/^(n\/?a|none|-+)$/i.test(v)) return v; } return ''; };
    let address = first('Address (Line 1)', 'Address Line 1', 'Street Address', 'Address 1', 'Residence Address', 'Home Address', 'Permanent Address', 'Address');
    const line2 = first('Address (Line 2)', 'Address Line 2', 'Address 2', 'Apt / Unit', 'Apartment');
    let city = first('City'); let state = first('State'); let zip = first('ZIP Code', 'Zip', 'ZIP', 'Zip/Postal Code', 'Postal Code');
    const zm = /(\d{5})/.exec(zip || ''); zip = zm ? zm[1] : '';
    if (!/^[A-Za-z]{2}$/.test(state || '')) { const sm = /\b([A-Z]{2})\b/.exec(String(state || '').toUpperCase()); state = sm && US_ST.has(sm[1]) ? sm[1] : ''; }
    if (!(address && /\d|box/i.test(address))) address = '';
    if (address && line2 && !address.toUpperCase().includes(line2.toUpperCase())) address = `${address} ${/^(#|apt|unit|spc|ste|space|suite)/i.test(line2) ? line2 : '#' + line2}`;
    if (address && city && zip) return { address: address.toUpperCase(), city: city.toUpperCase(), state: (state || 'CA').toUpperCase(), zip };
    if (oldAddr) return oldAddr;
    const any = PBT.pickAddress(allLines.map((l) => l.text).join('\n'));
    if (any) return { address: any.address, city: any.city, state: any.state, zip: any.zip };
    return { address: address ? address.toUpperCase() : null, city: city ? city.toUpperCase() : null, state: state || null, zip: zip || null };
  }
  // pages: array of lines arrays. Returns null when it does not look like an application.
  PBT.parseAppText = (allLines, carriers) => {
    const f = (l) => (PBT.field(allLines, l) || {}).value || '';
    const conf = f('Confirmation Number'); const appDate = f('Application Date');
    if (!conf && !appDate) return null;
    const ad = (() => { const p = PBT.parseDate(appDate); return p && p.y ? iso(p.y, p.m, p.d) : null; })();
    const plan = f('Plan Name') || f('Selected Plan');
    const eff = effToIso(f('Effective Date'));
    const carrierRaw = f('Carrier Name') || '';
    const carrier = PBT.pickCarrier(carrierRaw || plan, carriers);
    const dob = (() => { const p = PBT.parseDate(f('Date of Birth')); return p && p.y ? iso(p.y, p.m, p.d) : null; })();
    // address block under "Permanent Residence"
    const pr = allLines.findIndex((l) => /permanent residence/i.test(l.text));
    const sub = pr >= 0 ? allLines.slice(pr) : allLines;
    const g = (l) => (PBT.field(sub, l) || {}).value || '';
    const mbi = (() => { const m = PBT.findMbis(f('Medicare Number') || f('Medicare Claim Number') || ''); return m[0] ? m[0].mbi : null; })();
    // older downloaded format: "Member Address" label with the street above and "City, ST 12345" below
    let oldAddr = null;
    const ma = allLines.findIndex((l) => l.segs.some((s) => lab(s.s) === 'member address'));
    if (ma >= 0) {
      const seen = [];
      for (let j = Math.max(0, ma - 2); j <= Math.min(allLines.length - 1, ma + 2); j++) for (const s of allLines[j].segs) if (lab(s.s) !== 'member address') seen.push({ j, t: s.s.trim() });
      const csz = seen.find((x) => /^.+,\s*[A-Za-z]{2}\s+\d{5}(?:-\d{4})?$/.test(x.t));
      if (csz) {
        const m = /^(.+?),\s*([A-Za-z]{2})\s+(\d{5})(?:-\d{4})?$/.exec(csz.t);
        const st = seen.filter((x) => x !== csz && /^\d/.test(x.t) && x.j <= csz.j).sort((a, b) => b.j - a.j)[0];
        if (st) oldAddr = { address: st.t.toUpperCase(), city: m[1].toUpperCase(), state: m[2].toUpperCase(), zip: m[3] };
      }
    }
    return {
      conf, app_date: ad, eff_date: eff, plan: plan || null, carrier, dob, medicare_no: mbi,
      phone: f('Phone Number') ? f('Phone Number').replace(/[^\d]/g, '').replace(/^1(\d{10})$/, '$1') : null,
      ...pickAppAddress(g, oldAddr, allLines),
    };
  };

  // ---------- match a folder on the computer with the web ----------
  // web = array from the export. returns { status: 'ok'|'review'|'new', how, target, candidates, reasons }
  PBT.matchFolder = (disk, info, web, dbType) => {
    const reasons = []; const keyOf = (w) => `${w.folder_no}${w.sfx || ''}`;
    const cand = (w, why) => ({ id: w.id, key: keyOf(w), folder_no: w.folder_no, sfx: w.sfx || '', name: w.name, why });
    const sameNo = web.filter((w) => w.folder_no === disk.no);
    if (dbType === 'new') {
      const w = sameNo.find((x) => !x.sfx);
      if (!w) return { status: 'new', how: 'new', target: { folder_no: disk.no, sfx: '' }, reasons: ['Số này chưa có trên web: sẽ tạo folder mới'] };
      const sim = PBT.nameSim(disk.name, w.name);
      if (sim >= 0.6) return { status: 'ok', how: 'folder_no', web: w, target: { folder_no: w.folder_no, sfx: '' }, reasons };
      return { status: 'review', how: 'folder_no', kind: 'name', web: w, candidates: [cand(w, 'cùng số, tên khác')], reasons: [`Folder # ${disk.no} trên web là ${w.name}, trên máy là ${disk.name}`] };
    }
    // old database: (a) same number + similar name (already imported before, or same person), (b) name, (c) DOB, (d) Medicare #
    const a = sameNo.filter((w) => PBT.nameSim(disk.name, w.name) >= 0.6);
    if (a.length === 1) return { status: 'ok', how: 'folder_no', web: a[0], target: { folder_no: a[0].folder_no, sfx: a[0].sfx || '' }, reasons };
    if (a.length > 1) return { status: 'review', kind: 'multi', candidates: a.map((w) => cand(w, 'cùng số và tên')), reasons: ['Nhiều folder cùng số và tên'] };
    const byName = web.filter((w) => PBT.sameNameSet(disk.name, w.name));
    const dob = info.dob; const mbi = info.medicare_no;
    if (byName.length === 1) return { status: 'ok', how: 'name', web: byName[0], target: { folder_no: byName[0].folder_no, sfx: byName[0].sfx || '' }, reasons: [`Khớp theo tên với Folder # ${keyOf(byName[0])}`] };
    if (byName.length > 1) {
      const narrowed = dob ? byName.filter((w) => w.dob === dob) : [];
      if (narrowed.length === 1) return { status: 'ok', how: 'name+dob', web: narrowed[0], target: { folder_no: narrowed[0].folder_no, sfx: narrowed[0].sfx || '' }, reasons: ['Nhiều người cùng tên, chọn theo ngày sinh'] };
      return { status: 'review', kind: 'multi', candidates: byName.map((w) => cand(w, `cùng tên${w.dob ? ', DOB ' + w.dob : ''}`)), reasons: ['Nhiều người cùng tên trên web'] };
    }
    if (mbi) { const m = web.filter((w) => w.medicare_no && w.medicare_no.toUpperCase() === mbi); if (m.length === 1) return { status: 'ok', how: 'medicare', web: m[0], target: { folder_no: m[0].folder_no, sfx: m[0].sfx || '' }, reasons: [`Khớp theo Medicare # với Folder # ${keyOf(m[0])}`] }; }
    if (dob) {
      const d = web.filter((w) => w.dob === dob);
      const share = d.filter((w) => PBT.nameSim(disk.name, w.name) > 0);
      if (share.length === 1) return { status: 'ok', how: 'dob', web: share[0], target: { folder_no: share[0].folder_no, sfx: share[0].sfx || '' }, reasons: [`Khớp theo ngày sinh và một phần tên với Folder # ${keyOf(share[0])}`] };
      if (d.length) return { status: 'review', kind: 'multi', candidates: d.map((w) => cand(w, 'cùng ngày sinh')), reasons: ['Cùng ngày sinh nhưng tên khác'] };
    }
    return { status: 'new', how: 'new', target: { folder_no: disk.no, sfx: 'X' }, reasons: ['Không có trên web: tạo folder mới ' + disk.no + 'X'] };
  };

  // ---------- result file for the web ----------
  PBT.buildResult = (recs, dbType) => {
    const folders = [];
    for (const r of recs) {
      if (r.skip) continue;
      const t = r.final; if (!t) continue;
      folders.push({
        folder_no: t.folder_no, sfx: t.sfx, match: t.isNew ? 'new' : t.how || 'folder_no', name: t.name, rename: t.fixName ? true : undefined, web_name: t.fixName ? t.webName : undefined, fix_address: r.fixAddr || undefined, web_address: r.fixAddr && r.web ? r.web.address : undefined, legacy: dbType === 'old', old_no: dbType === 'old' && (t.isNew || t.folder_no !== r.no || t.sfx === 'X') ? r.no : null,
        fill: r.fill || {}, apps: (r.apps || []).filter((a) => !a.exists).map((a) => ({ app_date: a.app_date, eff_date: a.eff_date, carrier: a.carrier, plan: a.plan })),
        notes: (r.notes || []).map((n) => ({ date: n.date, by: n.byFinal, text: n.text, payment: !!n.payment })),
        member_ids: r.member_ids || [], files: (r.fileList || []).map((f) => ({ name: f.name, kind: f.kind === 'NOTES' ? 'OTHER' : f.kind, year: f.year })),
      });
    }
    return { format: 'pb-medicare-import', version: 1, db: dbType, created: new Date().toISOString().slice(0, 10), folders };
  };

  if (typeof module !== 'undefined' && module.exports) module.exports = PBT; else root.PBT = PBT;
})(typeof window !== 'undefined' ? window : globalThis);
