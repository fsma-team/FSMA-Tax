// v86: Taxes > Resolution, and the notes pop-up of Resolution / ITIN / Trust / Life & IRA lines (with reminders + dates log).
import { db, s, isoDate, money, HttpError, audit, isOwner } from './core.mjs';
import { toBin } from './trash.mjs';

const isAdmin = (u) => u.role === 'admin';
const todayLA = () => new Date().toLocaleDateString('en-CA', { timeZone: 'America/Los_Angeles' });
const STATUSES = ['Intake', 'Pending', 'Done', 'Cancelled'];   // v88: + Cancelled (not income)
// v88: the # of a Resolution = its place by Request date (oldest = 1), no gaps (counted when read, so a delete renumbers)
export const RES_NO = (sql) => sql`(select count(*)::int from resolutions x where (coalesce(x.req_date, '1900-01-01'::date), x.id) <= (coalesce(resolutions.req_date, '1900-01-01'::date), resolutions.id))`;
// v88: phone -> (xxx) xxx-xxxx whatever way it was typed; Tax ID -> last 4 digits
export const fmtPhone = (v) => { const t = String(v ?? '').trim(); let d = t.replace(/\D/g, ''); if (d.length === 11 && d[0] === '1') d = d.slice(1); return d.length === 10 ? `(${d.slice(0, 3)}) ${d.slice(3, 6)}-${d.slice(6)}` : t.slice(0, 40) || null; };
// v89: Payment of a Resolution: none | Prepay (+ amount) | Paid in full
export const PAYS = ['Prepay', 'Paid in full'];
const usd = (n) => '$' + Number(n).toLocaleString('en-US', { maximumFractionDigits: 2 });
const payFields = (b, fees) => {
  const st = PAYS.includes(b.pay_status) ? b.pay_status : null;
  const pre = st === 'Prepay' ? money(b.prepaid) : null;
  if (st === 'Prepay' && !(pre > 0)) throw new HttpError(400, 'Type how much was prepaid');
  if (st === 'Prepay' && fees !== null && fees !== undefined && pre > Number(fees)) throw new HttpError(400, 'Prepaid is more than the Fees');
  return { pay_status: st, prepaid: pre };
};
// the short line for the Dates log: "prepaid $150", "paid remaining $450", "paid in full $600"
const payText = (old, f, fees) => {
  if (f.pay_status === 'Prepay') return `prepaid ${usd(f.prepaid)}`;
  if (f.pay_status === 'Paid in full') {
    const pre = old.pay_status === 'Prepay' && old.prepaid ? Number(old.prepaid) : 0;
    if (pre && fees !== null && fees !== undefined) return `paid remaining ${usd(Number(fees) - pre)}`;
    return fees !== null && fees !== undefined ? `paid in full ${usd(fees)}` : 'paid in full';
  }
  return 'payment cleared';
};
const last4 = (v) => { const d = String(v ?? '').replace(/\D/g, ''); return d ? d.slice(-4) : null; };
export const RESOLVERS = ['Hailey', 'Daniel'];

// the line a note belongs to: table + audit name + how the line is called in the pop-up / Reminders
export const NOTE_ENTS = {
  res: { table: 'resolutions', audit: 'resolution', soft: false, label: (r) => `Resolution #${r.rno ?? r.res_no ?? ''}`, who: (r) => r.client_name,
    q: (sql, id) => sql`select id, ${RES_NO(sql)} as rno, client_name, tax_id4, phone, req_date::text as req_date, fees, status, done_on::text as done_on, resolver, pay_status, prepaid from resolutions where id=${id}` },
  itin: { table: 'itins', audit: 'itin', soft: true, label: () => 'ITIN', who: (r) => r.applicant,
    q: (sql, id) => sql`select id, applicant, fee, mailed::text as mailed, received::text as received, by_agent, tracking, cancelled, resent, resent_on::text as resent_on from itins where id=${id} and deleted_at is null` },
  trust: { table: 'trusts', audit: 'trust', soft: true, label: (r) => `Trust #${r.trust_no ?? ''}`, who: (r) => r.name,
    q: (sql, id) => sql`select id, trust_no, name, kind, trust_date::text as trust_date, peter, paid, record from trusts where id=${id} and deleted_at is null` },
  la: { table: 'la_policies', audit: 'la_policy', soft: true, label: (r) => (r.class === 'Life' ? 'Life' : 'IRA'), who: (r) => r.client_name,
    q: (sql, id) => sql`select id, client_name, policy_no, class, premium, agent, status, pol_date::text as pol_date from la_policies where id=${id} and deleted_at is null` },
};
const entOf = (k) => { const e = NOTE_ENTS[k]; if (!e) throw new HttpError(404, 'Not found'); return e; };
const canStaff = (u) => ['admin', 'staff', 'backoffice'].includes(u.role);

// ---------- the pop-up: notes + dates log ----------
const FIELD_LABEL = {
  status: 'Status', resolver: 'Resolver', fees: 'Fees', req_date: 'Request date', client_name: 'Client name', done_on: 'Done date',
  mailed: 'Mailed', received: 'ITIN received', cancelled: 'Cancelled', resent: 'Resent', tracking: 'Tracking', tax_id4: 'Tax ID', phone: 'Phone', fee: 'Fee', by_agent: 'By', applicant: 'Name', efiled: 'E-filed',
  trust_date: 'Date', paid: '$ Paid', record: 'Record', peter: 'Peter take care', atty_paid: 'Paid Atty', notary: 'Notary', kind: 'Type', name: 'Trust name',
  pol_date: 'Date', agent: 'Agent', premium: 'Premium', policy_no: 'Policy no.', class: 'Class', product: 'Product', carrier: 'Carrier', share_manual: 'Agent share',
};
const LOG_FIELDS = {
  res: ['status', 'resolver', 'fees', 'req_date', 'done_on', 'tax_id4', 'phone'],
  itin: ['mailed', 'received', 'cancelled', 'resent', 'tracking', 'fee', 'by_agent'],
  trust: ['trust_date', 'paid', 'record', 'peter', 'atty_paid', 'notary', 'kind'],
  la: ['status', 'pol_date', 'agent', 'premium', 'paid'],
};
const mdy = (iso) => `${iso.slice(5, 7)}/${iso.slice(8, 10)}/${iso.slice(0, 4)}`;
const val = (v) => (v === true ? '✓' : v === false ? '✗' : v === null || v === undefined || v === '' ? '—' : v instanceof Date ? mdy(v.toISOString()) : /^\d{4}-\d{2}-\d{2}/.test(String(v)) ? mdy(String(v)) : String(v));

export async function getNotes(user, k, id) {
  if (!canStaff(user)) throw new HttpError(403, 'Not allowed for your role');
  const e = entOf(k); const sql = db();
  const [r] = await e.q(sql, id); if (!r) throw new HttpError(404, 'Not found');
  const notes = await sql`select id, body, remind_on::text as remind_on, rem_done, sys, created_at, created_by, created_by_id, updated_at, updated_by
    from rec_notes where entity=${k} and entity_id=${id} and deleted_at is null order by created_at, id`;
  const aud = await sql`select at, user_name, action, detail from audit where entity=${e.audit} and entity_id=${id} and action in ('create', 'update', 'save') order by at, id limit 300`;
  const log = [];
  for (const a of aud) {
    if (a.action === 'create') { if (k === 'res' && a.detail?.pay_text) log.push({ at: a.at, by: a.user_name, kind: 'pay', text: a.detail.pay_text }); log.push({ at: a.at, by: a.user_name, kind: 'create', status: a.detail?.status || null, text: k === 'res' ? `Created · ${a.detail?.status || 'Intake'}${a.detail?.resolver ? ' · Resolver ' + a.detail.resolver : ''}` : 'Created' }); continue; }
    if (k === 'res' && a.detail?.pay_text) log.push({ at: a.at, by: a.user_name, kind: 'pay', text: a.detail.pay_text });
    const ch = a.detail?.changes || {};
    for (const f of LOG_FIELDS[k]) {
      if (!(f in ch)) continue;
      const { from, to } = ch[f];
      if (k === 'res' && f === 'done_on') continue;   // said on the Status line
      let text = `${FIELD_LABEL[f] || f}: ${val(from)} → ${val(to)}`;
      if (k === 'res' && f === 'status' && to === 'Done' && ch.done_on?.to) text += ` · done ${val(ch.done_on.to)} (income ${String(ch.done_on.to).slice(5, 7)}/${String(ch.done_on.to).slice(0, 4)})`;
      log.push({ at: a.at, by: a.user_name, kind: f === 'status' ? String(to || '') : 'change', field: f, to: to ?? null, text, ...(k === 'res' && f === 'status' && to === 'Done' && ch.done_on?.to ? { day: String(ch.done_on.to).slice(0, 10) } : {}) });
    }
  }
  // the record's own dates (also for lines made before v86, when the audit has nothing)
  const facts = [];
  if (k === 'itin') { if (r.mailed) facts.push([r.mailed, 'Mailed']); if (r.resent_on) facts.push([r.resent_on, 'Resent']); if (r.received) facts.push([r.received, 'ITIN received']); }
  if (k === 'trust' && r.trust_date) facts.push([r.trust_date, 'Trust date']);
  if (k === 'la' && r.pol_date) facts.push([r.pol_date, 'Policy date']);
  if (k === 'res') { if (r.req_date) facts.push([r.req_date, 'Request date']); if (r.status === 'Done' && r.done_on) facts.push([r.done_on, `Done · income ${r.done_on.slice(5, 7)}/${r.done_on.slice(0, 4)}`]); }
  for (const [d, text] of facts) log.push({ day: d, text, kind: 'date', fact: text.split(' ·')[0] });
  return { rec: { ...r, label: e.label(r), who: e.who(r) }, notes, log };
}

const remDay = (v) => {
  const t = s(v, 20); if (!t) return null;
  const d = isoDate(t);
  if (d < '2000-01-01' || d > '2100-12-31') throw new HttpError(400, 'Bad reminder date');
  return d;
};
export async function addNote(user, k, id, body) {
  if (!canStaff(user)) throw new HttpError(403, 'Not allowed for your role');
  const e = entOf(k); const sql = db();
  const [r] = await e.q(sql, id); if (!r) throw new HttpError(404, 'Not found');
  const text = s(body.body, 5000); if (!text) throw new HttpError(400, 'Type the note');
  const [n] = await sql`insert into rec_notes (entity, entity_id, body, remind_on, created_by, created_by_id) values (${k}, ${id}, ${text}, ${remDay(body.remind_on)}, ${user.display_name}, ${user.id}) returning id`;
  await audit(sql, user, 'create', 'rec_note', n.id, null, { entity: k, id: Number(id) });
  return { id: n.id };
}
async function ownNote(sql, user, id) {
  const [n] = await sql`select id, entity, entity_id, created_by, created_by_id from rec_notes where id=${id} and deleted_at is null`;
  if (!n) throw new HttpError(404, 'Not found');
  if (!isAdmin(user) && !isOwner(user, n)) throw new HttpError(403, 'Only the writer or an admin can change this note');
  return n;
}
export async function updateNote(user, id, body) {
  const sql = db(); await ownNote(sql, user, id);
  const text = s(body.body, 5000); if (!text) throw new HttpError(400, 'Type the note');
  const rem = remDay(body.remind_on);
  await sql`update rec_notes set body=${text}, remind_on=${rem}, rem_done = case when remind_on is distinct from ${rem}::date then false else rem_done end,
    updated_at=now(), updated_by=${user.display_name} where id=${id}`;
  await audit(sql, user, 'update', 'rec_note', id, null, null);
  return { ok: true };
}
export async function deleteNote(user, id) {
  const sql = db(); await ownNote(sql, user, id);
  await sql`update rec_notes set deleted_at=now(), deleted_by=${user.display_name} where id=${id}`;
  await audit(sql, user, 'delete', 'rec_note', id, null, null);
  return { ok: true };
}
// Reminders page: Done = the reminder goes away (the note stays)
export async function noteRemDone(user, id) {
  const sql = db();
  const [n] = await sql`select id, created_by, created_by_id from rec_notes where id=${id} and deleted_at is null`;
  if (!n) throw new HttpError(404, 'Not found');
  if (!isAdmin(user) && !isOwner(user, n)) throw new HttpError(403, 'Only the writer or an admin can do this');
  await sql`update rec_notes set rem_done=true where id=${id}`;
  return { ok: true };
}

// number of notes + the last one, for the Note button of each line of a list
export async function noteCounts(sql, k, ids) {
  if (!ids.length) return new Map();
  const rows = await sql`select entity_id, count(*)::int as n,
      (array_agg(body order by created_at desc, id desc))[1] as last, (array_agg(sys order by created_at desc, id desc))[1] as last_sys
    from rec_notes where entity=${k} and entity_id in ${sql(ids)} and deleted_at is null group by entity_id`;
  return new Map(rows.map((r) => [String(r.entity_id), r]));
}
export async function withNotes(sql, k, rows) {
  const m = await noteCounts(sql, k, rows.map((r) => r.id));
  for (const r of rows) { const x = m.get(String(r.id)); r.note_n = x?.n || 0; r.note_last = x?.last || null; r.note_last_sys = x?.last_sys || null; }
  return rows;
}
// ITIN Cancel / Resent buttons write a note (and take it out again on undo)
export async function sysNote(t, user, k, id, sys, text) {
  await t`insert into rec_notes (entity, entity_id, body, sys, created_by, created_by_id) values (${k}, ${id}, ${text}, ${sys}, ${user.display_name}, ${user.id})`;
}
export async function sysNoteOff(t, user, k, id, sys) {
  await t`update rec_notes set deleted_at=now(), deleted_by=${user.display_name} where entity=${k} and entity_id=${id} and sys=${sys} and deleted_at is null`;
}

// reminders from these notes, for the Reminders page (the owner = who wrote the note)
export async function noteReminders(sql, uid, range) {
  if (!uid) return [];
  const today = todayLA();
  const cond = range === 'due' ? sql`and n.remind_on <= ${today}::date` : range === 'week' ? sql`and n.remind_on <= ${today}::date + 7` : sql``;
  const rows = await sql`select n.id, n.entity, n.entity_id, n.body, n.remind_on::text as remind_on from rec_notes n
    where n.created_by_id=${uid} and n.remind_on is not null and not n.rem_done and n.deleted_at is null ${cond} order by n.remind_on, n.id limit 300`;
  const out = [];
  for (const k of Object.keys(NOTE_ENTS)) {
    const ids = [...new Set(rows.filter((r) => r.entity === k).map((r) => r.entity_id))];
    if (!ids.length) continue;
    const e = NOTE_ENTS[k];
    const recs = await sql`select *${k === 'res' ? sql`, ${RES_NO(sql)} as rno` : sql``} from ${sql(e.table)} where id in ${sql(ids)} ${e.soft ? sql`and deleted_at is null` : sql``}`;
    const by = new Map(recs.map((r) => [String(r.id), r]));
    for (const n of rows.filter((x) => x.entity === k)) { const r = by.get(String(n.entity_id)); if (r) out.push({ ...n, src: e.label(r), who: e.who(r) }); }
  }
  return out;
}

// ---------- Resolution ----------
export async function resList() {
  const sql = db();
  const rows = await sql`select id, ${RES_NO(sql)} as res_no, client_name, tax_id4, phone, req_date::text as req_date, fees, status, done_on::text as done_on, resolver, pay_status, prepaid, created_by from resolutions order by req_date desc nulls last, id desc`;
  return withNotes(sql, 'res', rows);
}
const rFields = (b) => {
  const f = { client_name: s(b.client_name, 200), req_date: b.req_date ? isoDate(b.req_date) : null, fees: money(b.fees) };
  if ('tax_id4' in b) f.tax_id4 = last4(b.tax_id4);
  if ('phone' in b) f.phone = fmtPhone(b.phone);
  if ('resolver' in b) { const v = s(b.resolver, 40); f.resolver = v && RESOLVERS.includes(v) ? v : null; }
  return f;
};
const chg = (old, f) => { const c = {}; for (const [k, v] of Object.entries(f)) { const a = String(old[k] ?? ''); const b2 = String(v ?? ''); if (a !== b2) c[k] = { from: old[k] ?? null, to: v ?? null }; } return c; };
export async function resSave(user, id, body) {
  const sql = db(); const f = rFields(body);
  if (!f.client_name) throw new HttpError(400, 'Enter the client name');
  if (id) {
    const [old] = await sql`select client_name, tax_id4, phone, req_date::text as req_date, fees, resolver, status, done_on::text as done_on, pay_status, prepaid from resolutions where id=${id}`;
    if (!old) throw new HttpError(404, 'Not found');
    if (old.fees !== null) old.fees = Number(old.fees);
    if (!f.req_date) delete f.req_date;   // v88: the Request date gives the #, so it is never emptied
    if (f.req_date && old.done_on && old.done_on < f.req_date) throw new HttpError(400, 'Request date is after the Done date');
    if (old.prepaid !== null) old.prepaid = Number(old.prepaid);
    if ('pay_status' in body) Object.assign(f, payFields(body, f.fees ?? old.fees));
    const changes = chg(old, f);
    if (!Object.keys(changes).length) return { id, unchanged: true };
    const pt = changes.pay_status || changes.prepaid ? payText(old, f, f.fees ?? old.fees) : null;
    await sql`update resolutions set ${sql({ ...f, updated_at: new Date(), updated_by: user.display_name })} where id=${id}`;
    await audit(sql, user, 'update', 'resolution', id, null, { changes, ...(pt ? { pay_text: pt } : {}) });
    return { id };
  }
  f.req_date ||= todayLA(); f.resolver ||= null;
  if (body.pay_status) Object.assign(f, payFields(body, f.fees));
  const pt0 = f.pay_status ? payText({}, f, f.fees) : null;
  const nid = await sql.begin(async (t) => {
    const [r] = await t`insert into resolutions ${t({ ...f, status: 'Intake', created_by: user.display_name, created_by_id: user.id })} returning id`;
    await audit(t, user, 'create', 'resolution', r.id, null, { status: 'Intake', resolver: f.resolver, client: f.client_name, ...(pt0 ? { pay_text: pt0 } : {}) });
    return r.id;
  });
  return { id: nid };
}
// v89: Payment right on the line (double-click)
export async function resPay(user, id, body) {
  const sql = db();
  const [old] = await sql`select fees, pay_status, prepaid from resolutions where id=${id}`;
  if (!old) throw new HttpError(404, 'Not found');
  if (old.prepaid !== null) old.prepaid = Number(old.prepaid);
  const f = payFields(body, old.fees);
  const changes = chg(old, f);
  if (!Object.keys(changes).length) return { ok: true, unchanged: true };
  await sql`update resolutions set ${sql({ ...f, updated_at: new Date(), updated_by: user.display_name })} where id=${id}`;
  await audit(sql, user, 'update', 'resolution', id, null, { changes, pay_text: payText(old, f, old.fees) });
  return { ok: true };
}
// Status right on the line. Done needs the day it was done (income goes in that month); other statuses take the Done day off.
export async function resStatus(user, id, body) {
  const sql = db();
  const st = STATUSES.includes(body.status) ? body.status : null; if (!st) throw new HttpError(400, 'Bad status');
  const [old] = await sql`select status, done_on::text as done_on, req_date::text as req_date from resolutions where id=${id}`;
  if (!old) throw new HttpError(404, 'Not found');
  let done = null;
  if (st === 'Done') {
    done = isoDate(body.done_on) || todayLA();
    if (done > todayLA()) throw new HttpError(400, 'The Done date cannot be after today');
    if (old.req_date && done < old.req_date) throw new HttpError(400, 'The Done date is before the Request date');
  }
  const changes = chg(old, { status: st, done_on: done });
  if (!Object.keys(changes).length) return { ok: true, unchanged: true };
  await sql`update resolutions set status=${st}, done_on=${done}, updated_at=now(), updated_by=${user.display_name} where id=${id}`;
  await audit(sql, user, 'update', 'resolution', id, null, { changes });
  return { ok: true };
}
export async function resDelete(user, id) {
  return db().begin(async (t) => {
    const [r] = await t`select ${RES_NO(t)} as res_no, client_name from resolutions where id=${id}`;
    if (!r) throw new HttpError(404, 'Not found');
    return toBin(t, user, { section: 'plannings', kind: 'Resolution', label: `Resolution #${r.res_no} ${r.client_name}`, table: 'resolutions', id });
  });
}
