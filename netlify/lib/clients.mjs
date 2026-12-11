// Client / person / policy / note logic.
import { db, enc, dec, s, isoDate, money, bool, HttpError, audit, isOwner, isDecFail } from './core.mjs';
import { openRow, openRows, plainPII, sealRows } from './pii.mjs';
import { hasPayment } from '../../public/js/payment.js';
import { folderFromClient } from './track.mjs';
import { toBin, undoKeys } from './trash.mjs';

export const UPPER = ['first_name', 'middle_name', 'last_name', 'address', 'city', 'state', 'cit_other', 'medicare_no'];
const PERSON_TEXT = ['relationship', 'first_name', 'middle_name', 'last_name', 'gender', 'marital', 'phone', 'phone2',
  'email', 'address', 'city', 'state', 'zip', 'cit_other', 'medicare_no', 'est_income'];

// ---------- serialization ----------
export function personOut(p) {
  openRow(p);
  return {
    id: p.id, client_id: p.client_id, client_no: p.client_no, is_primary: p.is_primary, relationship: p.relationship,
    first_name: p.first_name, middle_name: p.middle_name, last_name: p.last_name, dob: p.dob,
    gender: p.gender, marital: p.marital, phone: p.phone, phone2: p.phone2, email: p.email, email_np: p.email_np,
    same_address: p.same_address, address: p.address, city: p.city, state: p.state, zip: p.zip,
    ssn: dec(p.ssn_enc), citizenship: p.citizenship, us_born: p.us_born, gc_front: dec(p.gc_front_enc), gc_back: dec(p.gc_back_enc),
    gc_exp: p.gc_exp, cit_other: p.cit_other, cit_other_no: dec(p.cit_other_no_enc),
    medicare_no: p.medicare_no, medi_cal: p.medi_cal, incomes: p.incomes || [], est_income: p.est_income,
    no_income: p.no_income, sort: p.sort,
    plan_tier: p.plan_tier ?? null, plan_premium: p.plan_premium === null || p.plan_premium === undefined ? null : Number(p.plan_premium),
    plan_subsidy: p.plan_subsidy === null || p.plan_subsidy === undefined ? null : Number(p.plan_subsidy),
    plan_carrier: p.plan_carrier ?? null, plan_type: p.plan_type ?? null, plan_eff: p.plan_eff ?? null,
  };
}

function cleanIncomes(list) {
  if (!Array.isArray(list)) return [];
  return list.slice(0, 20).map((r) => ({
    type: ['Wages', '1099', 'SSA', 'Other'].includes(r?.type) ? r.type : 'Other',
    other: s(r?.other, 100) || '',
    text: s(r?.text, 300) || '',
  })).filter((r) => r.text || r.other);
}

// Converts form input to DB columns (encrypts sensitive fields).
function personCols(p) {
  const c = {};
  for (const k of PERSON_TEXT) c[k] = s(p[k], k === 'address' ? 255 : 150);
  // client info is always saved in CAPITAL LETTERS (email stays as typed)
  for (const k of UPPER) if (c[k]) c[k] = c[k].toUpperCase();
  if (c.state) c.state = c.state.slice(0, 30);
  c.dob = isoDate(p.dob);
  c.gc_exp = isoDate(p.gc_exp);
  c.plan_tier = s(p.plan_tier, 50); c.plan_premium = money(p.plan_premium); c.plan_subsidy = money(p.plan_subsidy);
  c.plan_carrier = s(p.plan_carrier, 100); c.plan_type = s(p.plan_type, 100); c.plan_eff = isoDate(p.plan_eff);
  c.email_np = bool(p.email_np);
  if (c.email_np) c.email = null;
  c.same_address = p.same_address === undefined ? true : bool(p.same_address);
  c.medi_cal = bool(p.medi_cal);
  c.no_income = bool(p.no_income);
  c.incomes = db().json(cleanIncomes(p.incomes));
  const cit = s(p.citizenship, 10);
  c.citizenship = ['US', 'GC', 'Other'].includes(cit) ? cit : null;
  c.us_born = c.citizenship === 'US' && bool(p.us_born);
  const ssn = s(p.ssn, 20);
  c.ssn_enc = enc(ssn);
  const ssnDigits = (ssn || '').replace(/\D/g, '');
  c.ssn_last4 = ssnDigits.length >= 4 ? ssnDigits.slice(-4) : null;
  c.gc_front_enc = c.citizenship === 'GC' ? enc(s(p.gc_front, 40)) : null;
  c.gc_back_enc = c.citizenship === 'GC' ? enc(s(p.gc_back, 40)) : null;
  if (c.citizenship !== 'GC') c.gc_exp = null;
  c.cit_other_no_enc = c.citizenship === 'Other' ? enc(s(p.cit_other_no, 60)) : null;
  if (c.citizenship !== 'Other') c.cit_other = null;
  return c;
}
// v79: a field the server could not decrypt comes back from the form as "[cannot decrypt]".
// It is left out of the update, so the real (encrypted) value in the database stays as it is.
function keepUnreadable(p) {
  const q = { ...p }; const keep = [];
  for (const k of ['ssn', 'gc_front', 'gc_back', 'cit_other_no', 'dob', 'address', 'medicare_no']) if (isDecFail(q[k])) { keep.push(k); q[k] = null; }
  return { q, keep };
}
function personColsSafe(p) {
  const { q, keep } = keepUnreadable(p);
  const c = personCols(q);
  for (const k of keep) {
    if (k === 'ssn') { delete c.ssn_enc; delete c.ssn_last4; }
    else if (['gc_front', 'gc_back', 'cit_other_no'].includes(k)) delete c[k + '_enc'];
    else delete c[k];
  }
  return c;
}

function validate(kind, persons) {
  const errs = [];
  const p = persons[0] || {};
  const need = (v, label) => { if (!s(v)) errs.push(label); };
  need(p.first_name, 'First name'); need(p.last_name, 'Last name');
  need(p.phone, 'Phone'); need(p.address, 'Address'); need(p.city, 'City'); need(p.zip, 'Zip');
  if (kind === 'OBM' && !s(p.email) && !bool(p.email_np)) errs.push('Email (or tick "Not provided")');
  if (kind === 'Medicare') need(p.medicare_no, 'Medicare #');
  persons.slice(1).forEach((x, i) => {
    if (!s(x.first_name) || !s(x.last_name)) errs.push(`Person ${i + 2}: name`);
    if (!s(x.relationship)) errs.push(`Person ${i + 2}: relationship`);
  });
  if (errs.length) throw new HttpError(400, 'Please fill in: ' + errs.join(', '));
}

const ADDR = ['address', 'city', 'state', 'zip'];
function copyAddress(cols, primaryCols) {
  if (cols.same_address) for (const k of ADDR) { if (k in primaryCols) cols[k] = primaryCols[k]; else delete cols[k]; }
}

const nextNo = async (t) => (await t`select nextval('client_no_seq')::int as n`)[0].n;

// ---------- policies ----------
function policyCols(p) {
  const kind = p.kind === 'Medicare' ? 'Medicare' : 'OBM';
  const case_no = s(p.case_no, 30);
  if (kind === 'OBM' && case_no && !/^\d{10}$/.test(case_no))
    throw new HttpError(400, 'Case # must be 10 digits (Covered CA)');
  const premium = money(p.premium), subsidy = money(p.subsidy);
  // Total = premium + subsidy (always calculated)
  const total = premium !== null || subsidy !== null ? Math.round(((premium || 0) + (subsidy || 0)) * 100) / 100 : null;
  return {
    kind, case_no, carrier: s(p.carrier, 100), plan_type: s(p.plan_type, 100), tier: s(p.tier, 50),
    premium, subsidy, total, effective_date: isoDate(p.effective_date),
    ...('plan_name' in p ? { plan_name: s(p.plan_name, 150) } : {}),
    ...('note' in p ? { note: s(p.note, 200) } : {}),
  };
}

async function orangeNote(sql, user, clientId, pol) {
  if (pol.kind !== 'Medicare' || !pol.carrier) return;
  const [r] = await sql`select 1 from lists where list_key='medicare_carrier' and lower(value)=lower(${pol.carrier}) and orange`;
  if (!r) return;
  await sql`insert into notes (client_id, body_enc, created_by)
            values (${clientId}, ${enc(`Check AGA Portal (${pol.carrier})`)}, ${user.display_name})`;
}

async function refreshCase(sql, clientId, newCase) {
  if (newCase) await sql`update clients set case_no=${newCase} where id=${clientId}`;
}

export async function insertPolicy(sql, user, clientId, body) {
  const cols = policyCols(body);
  const [row] = await sql`insert into policies ${sql({ ...cols, client_id: clientId, created_by: user.display_name, created_by_id: user.id })} returning id`;
  await refreshCase(sql, clientId, cols.case_no);
  if (cols.kind === 'Medicare') await sql`update clients set is_medicare=true where id=${clientId}`;
  else await sql`update clients set is_obm=true where id=${clientId}`;
  await orangeNote(sql, user, clientId, cols);
  await audit(sql, user, 'create', 'policy', row.id, clientId, { carrier: cols.carrier, case_no: cols.case_no, kind: cols.kind });
  return row.id;
}

export async function updatePolicy(user, id, body) {
  const sql = db();
  return sql.begin(async (t) => {
    const [old] = await t`select * from policies where id=${id} and deleted_at is null`;
    if (!old) throw new HttpError(404, 'Policy not found');
    const cols = policyCols({ kind: old.kind, ...body });
    await t`update policies set ${t({ ...cols, updated_at: new Date() })} where id=${id}`;
    if (cols.case_no && cols.case_no !== old.case_no) await refreshCase(t, old.client_id, cols.case_no);
    if (cols.carrier !== old.carrier) await orangeNote(t, user, old.client_id, cols);
    await audit(t, user, 'update', 'policy', id, old.client_id, { carrier: cols.carrier, case_no: cols.case_no });
    return { ok: true };
  });
}

// ---------- client detail ----------
export async function getClient(id) {
  const sql = db();
  const [c] = await sql`select * from clients where id=${id}`;
  if (!c) throw new HttpError(404, 'Client not found');
  const [persons, relations, policies, notes, reminders, member_ids] = await Promise.all([
    sql`select * from persons where client_id=${id} and deleted_at is null order by is_primary desc, sort, id`,
    sql`select id, type, name, dob, dob_enc, phone, note from relations where client_id=${id} and deleted_at is null order by id`,
    sql`select id, kind, case_no, carrier, plan_type, tier, plan_name, note, premium, subsidy, total, effective_date, created_at, created_by
        from policies where client_id=${id} and deleted_at is null order by coalesce(effective_date, created_at::date) desc, id desc`,
    sql`select id, person_id, body_enc, has_payment, flagged, not_payment, tags, created_at, created_by, created_by_id, updated_at, updated_by
        from notes where client_id=${id} and deleted_at is null order by created_at desc, id desc`,
    sql`select id, note_id, remind_on, text, created_by, created_by_id, created_at from reminders where client_id=${id} order by remind_on`,
    sql`select id, member_id, carrier, person_id from member_ids where client_id=${id} and deleted_at is null order by carrier, id`,
  ]);
  // v70c: people LINKED into this household (they keep their own client file: notes, policies, member IDs stay there)
  const linked = await sql`select l.id as link_id, l.relationship as link_rel, c2.client_no as own_no, p.*
      from household_links l join persons p on p.id=l.person_id and p.deleted_at is null
      join clients c2 on c2.id=p.client_id and c2.deleted_at is null
      where l.client_id=${id} and l.deleted_at is null order by l.sort, l.id`;
  // ...and the households the people of THIS client are linked to
  const linkedTo = persons.length ? await sql`select l.id as link_id, l.relationship, l.person_id, h.id as hh_id, h.client_no as hh_no,
        hp.first_name, hp.middle_name, hp.last_name
      from household_links l join clients h on h.id=l.client_id and h.deleted_at is null
      left join persons hp on hp.client_id=h.id and hp.is_primary and hp.deleted_at is null
      where l.deleted_at is null and l.person_id in ${sql(persons.map((p) => p.id))} order by l.id` : [];
  // cases Trang has in her to-do list for this client (Case = Client #)
  const nos = persons.map((p) => Number(p.client_no)).filter(Boolean);
  const trang = nos.length ? await sql`select id, client_no, from_name, todo, task_date from delegate where deleted_at is null and not done and client_no = any(${nos}::int[]) order by task_date nulls last, id` : [];
  const remByNote = {};
  for (const r of reminders) (remByNote[r.note_id] ||= []).push(r);
  // Covered CA case # = starts with 5 and has 10 digits; other policy numbers are usually carrier member IDs
  const isCC = (x) => /^5\d{9}$/.test(String(x || '').replace(/\D/g, ''));
  // newest policy first (policies are sorted newest first); the client-level number is only a fallback
  const ccCase = policies.find((p) => isCC(p.case_no))?.case_no || (isCC(c.case_no) ? c.case_no : c.case_no);
  return {
    client: {
      id: c.id, client_no: c.client_no, is_obm: c.is_obm, is_medicare: c.is_medicare, agent: c.agent,
      case_no: ccCase, created_at: c.created_at, created_by: c.created_by, updated_at: c.updated_at,
      updated_by: c.updated_by, deleted_at: c.deleted_at,
    },
    persons: persons.map(personOut),
    linked: linked.map((p) => ({ ...personOut(p), is_primary: false, relationship: p.link_rel, link_id: p.link_id, own_client_id: p.client_id, own_client_no: p.own_no })),
    linked_to: linkedTo,
    relations: openRows(relations),
    policies,
    member_ids,
    trang,
    notes: notes.map((n) => ({
      id: n.id, person_id: n.person_id, body: dec(n.body_enc), has_payment: n.has_payment, flagged: n.flagged, not_payment: !!n.not_payment, tags: n.tags || [],
      created_at: n.created_at, created_by: n.created_by, created_by_id: n.created_by_id, updated_at: n.updated_at, updated_by: n.updated_by,
      reminders: remByNote[n.id] || [],
    })),
  };
}

// ---------- create / update ----------
export async function createClient(user, body) {
  const kind = body.kind === 'Medicare' ? 'Medicare' : 'OBM';
  const persons = Array.isArray(body.persons) ? body.persons.slice(0, 15) : [];
  validate(kind, persons);
  const sql = db();
  return sql.begin(async (t) => {
    const [c] = await t`insert into clients ${t({
      is_obm: kind === 'OBM', is_medicare: kind === 'Medicare', agent: s(body.agent, 60) || user.display_name,
      created_by: user.display_name, updated_by: user.display_name,
    })} returning id, client_no`;
    const primary = personColsSafe(persons[0]);
    primary.same_address = false;
    const made = [];
    made.push(...await t`insert into persons ${t(plainPII({ ...primary, client_id: c.id, client_no: c.client_no, is_primary: true, relationship: null, sort: 0 }))} returning id`);
    for (let i = 1; i < persons.length; i++) {
      const pc = personColsSafe(persons[i]);
      copyAddress(pc, primary);
      pc.phone = pc.phone || null;
      made.push(...await t`insert into persons ${t(plainPII({ ...pc, client_id: c.id, client_no: await nextNo(t), is_primary: false, sort: i }))} returning id`);
    }
    await sealRows(t, 'persons', made.map((r) => r.id));
    if (body.policy && (s(body.policy.carrier) || s(body.policy.case_no))) {
      await insertPolicy(t, user, c.id, { ...body.policy, kind });
    }
    await audit(t, user, 'create', 'client', c.id, c.id, { kind, client_no: c.client_no });
    return { id: c.id, client_no: c.client_no };
  });
}

export async function updateClient(user, id, body) {
  const sql = db();
  return sql.begin(async (t) => {
    const [c] = await t`select id from clients where id=${id} and deleted_at is null for update`;
    if (!c) throw new HttpError(404, 'Client not found');
    const persons = Array.isArray(body.persons) ? body.persons.slice(0, 15) : [];
    const live = persons.filter((p) => !p.remove && !p.link_id);
    if (!live.length) throw new HttpError(400, 'A client needs at least one person');
    if (!s(live[0].first_name) || !s(live[0].last_name)) throw new HttpError(400, 'Primary person needs first and last name');
    persons.filter((p) => !p.remove).slice(1).forEach((x, i) => {
      if (!s(x.relationship)) throw new HttpError(400, `Person ${i + 2}: choose a relationship`);
    });
    const existing = await t`select id from persons where client_id=${id} and deleted_at is null`;
    const ids = new Set(existing.map((r) => Number(r.id)));
    let primaryCols = null; const changed = []; const touched = [];
    for (let i = 0; i < persons.length; i++) {
      const p = persons[i];
      if (p.link_id) {   // v70c: a linked person: their own record is updated, nothing moves between clients
        const [l] = await t`select id, person_id from household_links where id=${Number(p.link_id)} and client_id=${id} and deleted_at is null`;
        if (!l || String(l.person_id) !== String(p.id)) throw new HttpError(400, 'Linked person not found - reload the page');
        if (p.remove) {
          await t`update household_links set deleted_at=now(), deleted_by=${user.display_name} where id=${l.id}`;
          await audit(t, user, 'unlink_member', 'client', id, id, { person: l.person_id });
          continue;
        }
        const cols = personColsSafe(p); delete cols.relationship; delete cols.same_address;
        await t`update persons set ${t(plainPII({ ...cols, updated_at: new Date() }))} where id=${l.person_id}`;
        touched.push(l.person_id);
        await t`update household_links set relationship=${s(p.relationship, 60)}, sort=${i} where id=${l.id}`;
        continue;
      }
      const pid = p.id ? Number(p.id) : null;
      if (pid && !ids.has(pid)) throw new HttpError(400, 'Person does not belong to this client');
      if (p.remove) {
        if (pid) { await t`update persons set deleted_at=now(), deleted_by=${user.display_name} where id=${pid}`; changed.push(`removed person ${pid}`); }
        continue;
      }
      const isPrimary = primaryCols === null;
      const cols = personColsSafe(p);
      if (isPrimary) { cols.same_address = false; cols.relationship = null; primaryCols = cols; }
      else copyAddress(cols, primaryCols);
      const row = plainPII({ ...cols, is_primary: isPrimary, sort: i, updated_at: new Date() });
      if (pid) { await t`update persons set ${t(row)} where id=${pid}`; touched.push(pid); }
      else { const [np] = await t`insert into persons ${t({ ...row, client_id: id, client_no: await nextNo(t) })} returning id`; touched.push(np.id); changed.push('added person'); }
    }
    await sealRows(t, 'persons', touched);
    const upd = { updated_at: new Date(), updated_by: user.display_name };
    if ('agent' in body) upd.agent = s(body.agent, 60);
    if ('case_no' in body) upd.case_no = s(body.case_no, 30);
    await t`update clients set ${t(upd)} where id=${id}`;
    await audit(t, user, 'update', 'client', id, id, { changed });
    return { ok: true };
  });
}

export async function convertMedicare(user, id, body) {
  const sql = db();
  return sql.begin(async (t) => {
    const [c] = await t`select id from clients where id=${id} and deleted_at is null`;
    if (!c) throw new HttpError(404, 'Client not found');
    const medicare_no = s(body.medicare_no, 40);
    if (!medicare_no) throw new HttpError(400, 'Medicare # is required');
    const [p] = await t`select id from persons where id=${body.person_id || 0} and client_id=${id} and deleted_at is null`;
    if (!p) throw new HttpError(400, 'Choose the person');
    await t`update persons set medicare_no=${medicare_no.toUpperCase()}, medicare_no_enc=null, medi_cal=${bool(body.medi_cal)}, updated_at=now() where id=${p.id}`;
    await sealRows(t, 'persons', [p.id]);
    await t`update clients set is_medicare=true, updated_at=now(), updated_by=${user.display_name} where id=${id}`;
    if (body.policy && s(body.policy.carrier)) await insertPolicy(t, user, id, { ...body.policy, kind: 'Medicare' });
    const f = await folderFromClient(t, user, id, p.id, body.folder_no, bool(body.confirm));   // Folder # typed (empty = next)
    await audit(t, user, 'convert_medicare', 'client', id, id, { person_id: p.id, folder_no: f.folder_no });
    return { ok: true, folder_no: f.folder_no };
  });
}

// Move to another household = LINK (v70c): nothing is moved, the people keep their own client file.
export async function moveToHousehold(user, id, body) {
  const targetNo = Number(body.target_client_no);
  const moves = Array.isArray(body.moves) ? body.moves : [];
  if (!targetNo) throw new HttpError(400, 'Enter the Client # of the household');
  if (!moves.length) throw new HttpError(400, 'Choose who to move');
  return db().begin(async (t) => {
    const [dst] = await t`select id, client_no from clients where client_no=${targetNo} and deleted_at is null`;
    if (!dst) throw new HttpError(404, `Client # ${targetNo} not found`);
    const n = await linkCore(t, user, Number(id), dst, moves);
    return { ok: true, target_id: dst.id, linked: n, source_deleted: false };
  });
}

// v70c: link people of client `srcId` to household `dst`. ONLY a link row: notes, policies, reminders, member IDs,
// Medicare folders and the person record all stay on their own client file. Unlink = the link row is removed, nothing else.
async function linkCore(t, user, srcId, dst, moves) {
  const [src] = await t`select id, client_no from clients where id=${srcId} and deleted_at is null`;
  if (!src) throw new HttpError(404, 'Client not found');
  if (String(dst.id) === String(src.id)) throw new HttpError(400, 'That is the same client');
  const [{ n }] = await t`select coalesce(max(sort),0)+1 as n from household_links where client_id=${dst.id} and deleted_at is null`;
  let sort = Math.max(Number(n), 50); let made = 0;
  for (const m of moves) {
    const rel = s(m.relationship, 60);
    if (!rel) throw new HttpError(400, 'Choose a relationship for each person');
    const [p] = await t`select id from persons where id=${m.person_id} and client_id=${src.id} and deleted_at is null`;
    if (!p) throw new HttpError(400, 'Person not found in that client');
    const [dup] = await t`select 1 from household_links where client_id=${dst.id} and person_id=${p.id} and deleted_at is null`;
    if (dup) continue;
    await t`insert into household_links (client_id, person_id, relationship, sort, created_by) values (${dst.id}, ${p.id}, ${rel}, ${sort++}, ${user.display_name})`;
    made++;
  }
  await audit(t, user, 'link_member', 'client', dst.id, dst.id, { from: src.client_no, persons: moves.map((m) => String(m.person_id)) });
  return made;
}
// v70c: remove a link (from the household page or from the linked person's own page). Nothing else changes.
export async function unlinkMember(user, clientId, linkId) {
  return db().begin(async (t) => {
    const [l] = await t`select l.id, l.client_id, l.person_id from household_links l join persons p on p.id=l.person_id
      where l.id=${linkId} and l.deleted_at is null and (l.client_id=${clientId} or p.client_id=${clientId})`;
    if (!l) throw new HttpError(404, 'Link not found');
    await t`update household_links set deleted_at=now(), deleted_by=${user.display_name} where id=${l.id}`;
    await audit(t, user, 'unlink_member', 'client', l.client_id, l.client_id, { person: l.person_id });
    return { ok: true };
  });
}

// whose notes: admin ticks the notes that belong to a household member (the rest stay with the household / primary)
export async function setNoteOwner(user, clientId, body) {
  const pid = Number(body.person_id) || 0;
  const on = (Array.isArray(body.on) ? body.on : []).map(Number).filter(Boolean);
  const off = (Array.isArray(body.off) ? body.off : []).map(Number).filter(Boolean);
  return db().begin(async (t) => {
    const [p] = await t`select id from persons where id=${pid} and client_id=${clientId} and deleted_at is null and not is_primary`;
    if (!p) throw new HttpError(400, 'Choose a household member');
    let n = 0;
    if (on.length) n += (await t`update notes set person_id=${pid} where client_id=${clientId} and id in ${t(on)}`).count;
    if (off.length) n += (await t`update notes set person_id=null where client_id=${clientId} and person_id=${pid} and id in ${t(off)}`).count;
    await audit(t, user, 'note_owner', 'person', pid, clientId, { on: on.length, off: off.length });
    return { changed: n };
  });
}
// notes that were written on this person's old client file before it was linked (from the audit log)
export async function noteSuggest(clientId, personId) {
  const sql = db();
  const moves = await sql`select entity_id from audit where action='move_household' and detail->'persons' @> ${sql.json([String(personId)])}::jsonb
    or (action='move_household' and detail->'persons' @> ${sql.json([Number(personId)])}::jsonb)`;
  const src = moves.map((m) => m.entity_id).filter(Boolean);
  if (!src.length) return { ids: [], from: [] };
  const ids = await sql`select n.id from notes n join audit a on a.action='create' and a.entity='note' and a.entity_id=n.id
    where n.client_id=${clientId} and a.client_id in ${sql(src)}`;
  const from = await sql`select client_no from clients where id in ${sql(src)}`;
  return { ids: ids.map((r) => String(r.id)), from: from.map((r) => r.client_no) };
}

// "Link members" on a client page: LINK people of other clients to THIS household (each with a relationship). v70c: nothing moves.
// body.links = [{ client_id, moves: [{ person_id, relationship }] }]
export async function linkMembers(user, id, body) {
  const links = (Array.isArray(body.links) ? body.links : []).filter((l) => Array.isArray(l.moves) && l.moves.length).slice(0, 20);
  if (!links.length) throw new HttpError(400, 'Add at least one person');
  return db().begin(async (t) => {
    const [dst] = await t`select id, client_no from clients where id=${id} and deleted_at is null`;
    if (!dst) throw new HttpError(404, 'Client not found');
    let people = 0;
    for (const l of links) people += await linkCore(t, user, Number(l.client_id), dst, l.moves);
    return { ok: true, people, merged_clients: 0 };
  });
}

// v70b: undo a link. Finds the client this person was moved from (audit 'move_household'); when that client has nobody left
// (deleted by the move, or restored empty from Trash) it is brought back with the same Client #, and what came along is moved back.
async function undoLink(t, user, cur, p) {
  const pid = String(p.id);
  const [mv] = await t`select entity_id, detail from audit where action='move_household'
      and (detail->'persons' @> ${t.json([pid])}::jsonb or detail->'persons' @> ${t.json([Number(pid)])}::jsonb)
      and (detail->>'to')::int = ${cur.client_no} order by id desc limit 1`;
  if (!mv?.entity_id) return null;
  const [old] = await t`select id, client_no, deleted_at from clients where id=${mv.entity_id}`;
  if (!old || String(old.id) === String(cur.id)) return null;
  const [busy] = await t`select 1 from persons where client_id=${old.id} and deleted_at is null limit 1`;
  if (busy) return null;                                           // someone else still lives there: make a new client instead
  const others = (await t`select count(*)::int as n from persons where client_id=${cur.id} and deleted_at is null and id<>${p.id}`)[0].n;
  await t`update clients set deleted_at=null, deleted_by=null, updated_at=now(), updated_by=${user.display_name} where id=${old.id}`;
  await t`update persons set client_id=${old.id}, client_no=${old.client_no}, is_primary=true, relationship=null, sort=0, same_address=false, updated_at=now() where id=${p.id}`;
  const back = async (tb, list) => { const ids = (list || []).map(Number).filter(Boolean); if (ids.length) await t`update ${t(tb)} set client_id=${old.id} where client_id=${cur.id} and id in ${t(ids)}`; };
  const m = mv.detail?.moved;
  if (m) {
    for (const tb of ['notes', 'reminders', 'policies', 'relations', 'member_ids', 'mc_folders']) await back(tb, m[tb]);
  } else {
    // links made before v70b: notes / member IDs of this person, and what was created on the old client (audit)
    const made = async (ent) => (await t`select entity_id from audit where action='create' and entity=${ent} and client_id=${old.id}`).map((r) => r.entity_id);
    await back('notes', await made('note')); await back('policies', await made('policy')); await back('reminders', await made('reminder'));
  }
  await t`update notes set client_id=${old.id} where client_id=${cur.id} and person_id=${p.id}`;
  await t`update member_ids set client_id=${old.id} where person_id=${p.id}`;
  await t`update notes set person_id=null where client_id=${old.id} and person_id=${p.id}`; // their own client now: notes are the primary's
  if (!others) await t`update clients set deleted_at=now(), deleted_by=${user.display_name} where id=${cur.id}`;
  await t`insert into notes (client_id, body_enc, created_by) values (${old.id}, ${enc(`Removed from household Client # ${cur.client_no} - back to own Client # ${old.client_no} (undo link)`)}, ${user.display_name})`;
  return old.id;
}

// Remove someone from a household (divorce, moved out…): make them their own client, or delete them.
export async function removePerson(user, clientId, personId, body) {
  const sql = db();
  return sql.begin(async (t) => {
    const [p] = await t`select * from persons where id=${personId} and client_id=${clientId} and deleted_at is null`;
    if (!p) throw new HttpError(404, 'Person not found');
    if (p.is_primary) throw new HttpError(400, 'The primary person cannot be removed');
    const [src] = await t`select id, client_no, is_obm, is_medicare from clients where id=${clientId}`;
    const who = [p.first_name, p.last_name].filter(Boolean).join(' ');
    let newId = null;
    if (body.mode === 'delete') {
      await t`update persons set deleted_at=now(), deleted_by=${user.display_name} where id=${p.id}`;
    } else if ((newId = await undoLink(t, user, src, p))) {
      // v70b: the person came from their own client by "Link members / Move to Household": that client comes back (same Client #, notes, policies...)
    } else {
      const [taken] = p.client_no ? await t`select 1 from clients where client_no=${p.client_no}` : [1];
      const [nc] = taken
        ? await t`insert into clients ${t({ is_obm: src.is_obm, is_medicare: src.is_medicare, agent: user.display_name, created_by: user.display_name, updated_by: user.display_name })} returning id, client_no`
        : await t`insert into clients ${t({ client_no: p.client_no, is_obm: src.is_obm, is_medicare: src.is_medicare, agent: user.display_name, created_by: user.display_name, updated_by: user.display_name })} returning id, client_no`;
      await t`update persons set client_id=${nc.id}, client_no=${nc.client_no}, is_primary=true, relationship=null, sort=0, same_address=false, updated_at=now() where id=${p.id}`;
      await t`insert into notes (client_id, body_enc, created_by) values (${nc.id}, ${enc(`Removed from household Client # ${src.client_no} (was ${p.relationship || 'member'})`)}, ${user.display_name})`;
      newId = nc.id;
    }
    await t`insert into notes (client_id, body_enc, created_by) values (${clientId}, ${enc(`${who} (${p.relationship || 'member'}) removed from this household${body.mode === 'delete' ? '' : ' - now their own client'}`)}, ${user.display_name})`;
    await audit(t, user, 'remove_person', 'client', clientId, clientId, { person: p.id, mode: body.mode === 'delete' ? 'delete' : 'own' });
    return { ok: true, new_client_id: newId, ...(body.mode === 'delete' ? { undo: undoKeys('persons', [p.id]) } : {}) };
  });
}
export async function removeOldRelation(user, clientId, relId) {
  await db()`update relations set deleted_at=now() where id=${relId} and client_id=${clientId}`;
  await audit(db(), user, 'remove_relation', 'client', clientId, clientId, { relation: relId });
  return { ok: true };
}

// ---------- notes / reminders ----------
export async function addNote(user, clientId, body) {
  const text = s(body.body, 20000);
  if (!text) throw new HttpError(400, 'Note is empty');
  const sql = db();
  return sql.begin(async (t) => {
    const [c] = await t`select id from clients where id=${clientId} and deleted_at is null`;
    if (!c) throw new HttpError(404, 'Client not found');
    const tags = (Array.isArray(body.tags) ? body.tags : []).map((x) => s(x, 80)).filter(Boolean).slice(0, 10);
    // written on a household member's page: the note is that person's own
    let pid = null;
    if (body.person_id) { const [p] = await t`select id, is_primary from persons where id=${Number(body.person_id) || 0} and client_id=${clientId} and deleted_at is null`; if (p && !p.is_primary) pid = p.id; }
    const [n] = await t`insert into notes (client_id, person_id, body_enc, has_payment, flagged, created_by, created_by_id, tags)
      values (${clientId}, ${pid}, ${enc(text)}, ${hasPayment(text)}, ${bool(body.flagged)}, ${user.display_name}, ${user.id}, ${tags}) returning id`;
    if (body.reminder && s(body.reminder.date)) {
      await t`insert into reminders (note_id, client_id, remind_on, text, created_by, created_by_id)
              values (${n.id}, ${clientId}, ${isoDate(body.reminder.date)}, ${s(body.reminder.text, 1000) || 'Follow up'}, ${user.display_name}, ${user.id})`;
    }
    await t`update clients set updated_at=now(), updated_by=${user.display_name} where id=${clientId}`;
    await audit(t, user, 'create', 'note', n.id, clientId, null);
    return { id: n.id };
  });
}

export async function updateNote(user, id, body) {
  const sql = db();
  const [n] = await sql`select id, client_id, created_by, created_by_id from notes where id=${id} and deleted_at is null`;
  if (!n) throw new HttpError(404, 'Note not found');
  const upd = {};
  if ('flagged' in body) upd.flagged = bool(body.flagged);
  if ('not_payment' in body) upd.not_payment = bool(body.not_payment);
  if ('body' in body) {
    if (user.role !== 'admin' && user.role !== 'backoffice' && !isOwner(user, n)) throw new HttpError(403, 'Only the writer, Back office or an admin can edit this note');
    const text = s(body.body, 20000);
    if (!text) throw new HttpError(400, 'Note is empty');
    upd.body_enc = enc(text); upd.has_payment = hasPayment(text); if (!('not_payment' in body)) upd.not_payment = false;   // text changed: check it again
    upd.updated_at = new Date(); upd.updated_by = user.display_name;
  }
  if (!Object.keys(upd).length) return { ok: true };
  await sql`update notes set ${sql(upd)} where id=${id}`;
  await audit(sql, user, 'body' in body ? 'update' : 'flag', 'note', id, n.client_id, 'flagged' in body ? { flagged: upd.flagged } : null);
  return { ok: true };
}

export async function setReminder(user, noteId, body) {
  const sql = db();
  const [n] = await sql`select id, client_id from notes where id=${noteId} and deleted_at is null`;
  if (!n) throw new HttpError(404, 'Note not found');
  const date = isoDate(body.date);
  if (!date) throw new HttpError(400, 'Choose a date');
  const [r] = await sql`insert into reminders (note_id, client_id, remind_on, text, created_by, created_by_id)
    values (${noteId}, ${n.client_id}, ${date}, ${s(body.text, 1000) || 'Follow up'}, ${user.display_name}, ${user.id}) returning id`;
  await audit(sql, user, 'create', 'reminder', r.id, n.client_id, { date });
  return { id: r.id };
}

// Only the person who made the reminder, or an admin, can edit / delete it
function canRem(user, r) {
  if (user.role !== 'admin' && !isOwner(user, r)) throw new HttpError(403, 'Only the person who made this reminder (or an admin) can change it');
}
export async function updateReminder(user, id, body) {
  const sql = db();
  const [r] = await sql`select id, client_id, created_by, created_by_id from reminders where id=${id}`;
  if (!r) throw new HttpError(404, 'Reminder not found');
  canRem(user, r);
  const date = isoDate(body.date);
  if (!date) throw new HttpError(400, 'Choose a date');
  await sql`update reminders set remind_on=${date}, text=${s(body.text, 1000) || 'Follow up'} where id=${id}`;
  await audit(sql, user, 'update', 'reminder', id, r.client_id, null);
  return { ok: true };
}

// v81: "+1 day" / "+1 week" from the Reminders page (counted from today when the reminder is already late)
export async function snoozeReminder(user, id, body) {
  const sql = db();
  const [r] = await sql`select id, client_id, created_by, created_by_id from reminders where id=${id}`;
  if (!r) throw new HttpError(404, 'Reminder not found');
  canRem(user, r);
  const days = Math.max(1, Math.min(90, Math.round(Number(body.days) || 1)));
  const [x] = await sql`update reminders set remind_on = greatest(remind_on, (now() at time zone 'America/Los_Angeles')::date) + ${days}::int
    where id=${id} returning remind_on`;
  await audit(sql, user, 'snooze', 'reminder', id, r.client_id, { days });
  return { ok: true, remind_on: x.remind_on };
}

export async function deleteReminder(user, id) {
  const sql = db();
  const [x] = await sql`select created_by, created_by_id from reminders where id=${id}`;
  if (!x) throw new HttpError(404, 'Reminder not found');
  canRem(user, x);
  return sql.begin(async (t) => {
    const [r] = await t`select r.remind_on::text as d, r.text, c.client_no from reminders r join clients c on c.id=r.client_id where r.id=${id}`;
    return toBin(t, user, { section: 'obm', kind: 'Reminder', label: `#${r.client_no} ${r.d} ${r.text || ''}`, table: 'reminders', id });
  });
}

// ---------- Member IDs (carrier member ID per household member) ----------
function memberCols(b) {
  const member_id = s(b.member_id, 60);
  if (!member_id) throw new HttpError(400, 'Enter the Member ID');
  return { member_id: member_id.toUpperCase(), carrier: s(b.carrier, 80), person_id: Number(b.person_id) || null };
}
export async function addMemberId(user, clientId, body) {
  const c = memberCols(body);
  const sql = db();
  const [cl] = await sql`select id from clients where id=${clientId} and deleted_at is null`;
  if (!cl) throw new HttpError(404, 'Client not found');
  if (c.person_id) { const [p] = await sql`select id from persons where id=${c.person_id} and client_id=${clientId} and deleted_at is null`; if (!p) throw new HttpError(400, 'Choose a person in this household'); }
  const [r] = await sql`insert into member_ids ${sql({ ...c, client_id: clientId, created_by: user.display_name })} returning id`;
  await audit(sql, user, 'create', 'member_id', r.id, clientId, null);
  return { id: r.id };
}
export async function updateMemberId(user, id, body) {
  const c = memberCols(body);
  const sql = db();
  const [m] = await sql`select id, client_id from member_ids where id=${id} and deleted_at is null`;
  if (!m) throw new HttpError(404, 'Not found');
  if (c.person_id) { const [p] = await sql`select id from persons where id=${c.person_id} and client_id=${m.client_id} and deleted_at is null`; if (!p) throw new HttpError(400, 'Choose a person in this household'); }
  await sql`update member_ids set ${sql({ ...c, updated_at: new Date(), updated_by: user.display_name })} where id=${id}`;
  await audit(sql, user, 'update', 'member_id', id, m.client_id, null);
  return { ok: true };
}
export async function deleteMemberId(user, id) {
  const sql = db();
  const r = await sql`update member_ids set deleted_at=now(), deleted_by=${user.display_name} where id=${id} and deleted_at is null returning client_id`;
  if (!r.length) throw new HttpError(404, 'Not found');
  await audit(sql, user, 'delete', 'member_id', id, r[0].client_id, null);
  return { ok: true, undo: undoKeys('member_ids', [id]) };
}
