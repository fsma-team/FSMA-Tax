// Medicare tracker (folders + applications + notes), Trust, ITIN, Life & IRA.
import crypto from 'node:crypto';
import { db, HttpError, audit, s, isoDate, money, bool, enc, dec, isOwner, isDecFail } from './core.mjs';
import { hasPayment } from '../../public/js/payment.js';
import { undoKeys } from './trash.mjs';
import { getRules } from './rules.mjs';
import { openRow, openRows, plainPII, sealRows, searchCodes, dobCode } from './pii.mjs';
import * as RX from '../../public/js/rules.js';
import { withNotes, sysNote, sysNoteOff } from './recnotes.mjs';

const toNum = (v) => (v === null || v === undefined ? null : Number(v));
const todayLA = () => new Date().toLocaleDateString('en-CA', { timeZone: 'America/Los_Angeles' });

// Folder # = number + optional X (old-database folders): "264" or "674X"
export function folderKey(v) {
  const m = /^\s*(\d{1,6})\s*([xX]?)\s*$/.exec(String(v ?? ''));
  const no = m ? Number(m[1]) : 0;
  if (!m || no <= 0) throw new HttpError(400, 'Folder # must be a number (an old folder can end with X, e.g. 674X)');
  return { no, sfx: m[2].toUpperCase() };
}
const folderLabel = (no, sfx) => (sfx ? `${no}${sfx}` : no);

// Field types: caps / text / date / bool / money. "adminFields" can only be set (and seen) by an admin.
const ENT = {
  mc: {
    table: 'mc_apps', name: 'mc_app',
    from: 'mc_apps a join mc_folders f on f.id = a.folder_id and f.deleted_at is null',
    cols: 'a.*, f.folder_no, f.folder_sfx, f.name as folder_name',
    date: 'a.app_date', recent: { last: 15 },
    search: ['coalesce(a.name, f.name)', "(f.folder_no::text || f.folder_sfx)", 'f.medicare_no', "to_char(f.dob, 'MM/DD/YYYY')", "regexp_replace(coalesce(f.phone, ''), '[^0-9]', '', 'g')",
      "(select string_agg(m.member_id, ' ') from mc_member_ids m where m.folder_id = f.id and m.deleted_at is null)"],
    filters: { carrier: 'a.carrier', agent: 'a.agent', status: 'a.status' },
    fields: { name: ['caps', 150], app_date: ['date'], carrier: ['text', 80], plan: ['text', 120], eff_date: ['date'], agent: ['text', 80],
      status: ['text', 60], aga: ['bool'], hra: ['bool'], note: ['text', 5000], comm: ['money'] },
    adminFields: ['paid'],
  },
  trust: {
    table: 'trusts', name: 'trust',
    from: 'trusts a', cols: 'a.*', date: 'a.trust_date', recent: { year: true },
    search: ['a.name', "(select string_agg(n.body, ' ') from rec_notes n where n.entity = 'trust' and n.entity_id = a.id and n.deleted_at is null)", 'a.trust_no::text', 'a.kind', 'a.notary'], filters: {},
    fields: { trust_date: ['date'], trust_no: ['int'], name: ['caps', 200], kind: ['text', 20], peter: ['bool'], paid: ['bool'], record: ['bool'], notary: ['text', 60], note: ['text', 1000] },
    adminFields: ['atty_paid', 'fee'], hideForStaff: ['fee'], editAdminOnly: true,
  },
  itin: {
    table: 'itins', name: 'itin',
    from: 'itins a', cols: 'a.*', date: 'coalesce(a.mailed, a.created_at::date)', recent: { last: 10 },
    search: ['a.applicant', 'a.tracking', "(select string_agg(n.body, ' ') from rec_notes n where n.entity = 'itin' and n.entity_id = a.id and n.deleted_at is null)", 'a.by_agent'], filters: {},
    fields: { applicant: ['caps', 150], fee: ['money'], mailed: ['date'], by_agent: ['text', 80], tracking: ['text', 80], received: ['date'], efiled: ['bool'], note: ['text', 1000] },
    adminFields: [],
  },
  la: {
    table: 'la_policies', name: 'la_policy',
    from: 'la_policies a', cols: 'a.*', date: 'a.pol_date', recent: { year: true },
    search: ['a.client_name', 'a.policy_no', 'a.carrier', 'a.product', "(select string_agg(n.body, ' ') from rec_notes n where n.entity = 'la' and n.entity_id = a.id and n.deleted_at is null)"], filters: { agent: 'a.agent' },
    fields: { pol_date: ['date'], client_name: ['caps', 150], policy_no: ['text', 60], carrier: ['text', 80], product: ['text', 80], class: ['text', 20],
      premium: ['money'], agent: ['text', 80], status: ['text', 40], note: ['text', 1000] },
    adminFields: ['comm', 'paid', 'chargeback', 'share_manual'], hideForStaff: ['comm', 'paid', 'chargeback', 'share_manual'],
  },
  trk: {
    table: 'trackings', name: 'tracking',
    from: 'trackings a', cols: 'a.*', date: 'a.mailed', recent: { last: 5 },
    search: ['a.for_text', 'a.tracking', 'a.note'], filters: {}, noFold: true,
    fields: { mailed: ['date'], tracking: ['text', 60], for_text: ['text', 250], note: ['text', 500], delivered: ['bool'] },
    adminFields: [],
  },
};
const ADMIN_TYPES = { share_manual: ['money'], paid: ['bool'], atty_paid: ['bool'], comm: ['money'], chargeback: ['money'], fee: ['money'] };
const REQUIRED = { mc: ['carrier'], trust: ['name'], itin: ['applicant'], la: ['client_name'], trk: ['tracking'] };

// Medicare: the "no commission" agents (Settings > Rules, e.g. Daniel) get no commission (blacked out, never paid);
// lines with Eff before the "paid before" date of Settings > Rules count as paid. Same for Life & IRA (its own date).
const mdyOf = (iso) => `${Number(iso.slice(5, 7))}/${Number(iso.slice(8, 10))}/${iso.slice(0, 4)}`;
function mcRules(RU, c, old = {}) {
  const agent = 'agent' in c ? c.agent : old.agent;
  if (RX.isNoComm(RU, agent)) { if ('comm' in c || 'paid' in c || 'agent' in c) { c.comm = null; c.paid = false; c.paid_by = null; c.paid_at = null; } return; }
  const eff = 'eff_date' in c ? c.eff_date : old.eff_date instanceof Date ? old.eff_date.toISOString().slice(0, 10) : old.eff_date;
  const app = 'app_date' in c ? c.app_date : old.app_date instanceof Date ? old.app_date.toISOString().slice(0, 10) : old.app_date;
  const d = eff || app; const before = RU.mc_paid_before;
  if (before && d && String(d) < before && !old.paid && !c.paid) { c.paid = true; c.paid_by = `auto (before ${mdyOf(before)})`; c.paid_at = new Date(String(d) + 'T12:00:00Z'); }
}
function laRules(RU, c, old = {}) {
  const d = 'pol_date' in c ? c.pol_date : old.pol_date instanceof Date ? old.pol_date.toISOString().slice(0, 10) : old.pol_date;
  const before = RU.la_paid_before;
  if (before && d && String(d) < before && !old.paid && !c.paid) c.paid = true;
}
const ent = (k) => { const e = ENT[k]; if (!e) throw new HttpError(404, 'Not found'); return e; };

function clean(def, v) {
  const [type, max] = def;
  if (type === 'bool') return bool(v);
  if (type === 'date') return isoDate(v);
  if (type === 'money') return money(v);
  if (type === 'int') { const n = s(v, 10); if (!n) return null; if (!/^\d{1,6}$/.test(n)) throw new HttpError(400, 'The # must be a number'); return Number(n); }
  const t = s(v, max || 300);
  return t && type === 'caps' ? t.toUpperCase() : t;
}

function shape(k, r, admin) {
  const o = { ...r };
  delete o._d; delete o._id;
  if (k === 'mc' && 'folder_sfx' in o) { o.folder_no = folderLabel(o.folder_no, o.folder_sfx); delete o.folder_sfx; }
  for (const f of ['comm', 'premium', 'fee', 'chargeback', 'share_manual']) if (f in o) o[f] = toNum(o[f]);
  if (!admin) { for (const f of ENT[k].hideForStaff || []) delete o[f]; if (k === 'trust') delete o.atty_paid; }
  return o;
}

// ---------- Commission to be paid (admin): Eff date passed, status Active, not paid yet ----------
export async function commissionDue() {
  const RU = await getRules(); const sql = db(); const ncRe = RX.noCommRegex(RU);
  const rows = await sql`select a.*, f.folder_no, f.folder_sfx, f.name as folder_name from mc_apps a join mc_folders f on f.id = a.folder_id and f.deleted_at is null
    where a.deleted_at is null and not a.paid and a.status = 'Active' and a.eff_date is not null
      and a.eff_date <= (now() at time zone 'America/Los_Angeles')::date ${RU.mc_paid_before ? sql`and a.eff_date >= ${RU.mc_paid_before}::date` : sql``}
      ${ncRe ? sql`and coalesce(a.agent, '') !~* ${ncRe}` : sql``}
    order by a.agent nulls last, a.eff_date, a.id`;
  return { rows: rows.map((r) => shape('mc', r, true)) };
}

// Admin: tick several lines on "Commission to be paid", then Save = all of them are marked Paid at once
export async function payMany(user, body) {
  const ids = [...new Set((Array.isArray(body.ids) ? body.ids : []).map(Number).filter((n) => Number.isInteger(n) && n > 0))].slice(0, 500);
  if (!ids.length) throw new HttpError(400, 'Tick at least one line');
  // v79: ONE update for all the lines (was one by one)
  const RU = await getRules(); const ncRe = RX.noCommRegex(RU);
  return db().begin(async (t) => {
    const done = await t`update mc_apps set paid = true, paid_by = ${user.display_name}, paid_at = now(), updated_at = now(), updated_by = ${user.display_name}
      where id in ${t(ids)} and deleted_at is null and not paid ${ncRe ? t`and coalesce(agent, '') !~* ${ncRe}` : t``}
      returning id`;
    if (done.length) {
      await t`insert into audit (user_id, user_name, action, entity, entity_id, detail)
        select ${user.id}, ${user.display_name}, 'update', 'mc_app', x, ${t.json({ changes: { paid: { from: false, to: true } } })} from unnest(${done.map((r) => r.id)}::bigint[]) as x`;
    }
    return { ok: true, n: done.length };
  });
}

// ---------- lists ----------
// mode=recent (default): mc last 15, itin last 10, trust / la = this year. Always oldest -> newest.
// mode=all: years >= 2025 in pages of 50 (+ "folds" = older years with counts); year=YYYY opens one folded year.
export async function list(user, k, url) {
  const e = ent(k);
  const sql = db();
  const q = url.searchParams;
  const conds = ['a.deleted_at is null'];
  const args = [];
  const text = (q.get('q') || '').trim();
  if (text) {
    args.push('%' + text.replace(/[%_\\]/g, '\\$&') + '%');
    const ors = e.search.map((c) => `${c} ilike $${args.length}`);
    // v79: Medicare # / DOB / address of the folder are encrypted: searched by their codes
    if (k === 'mc') {
      const codes = searchCodes(text);
      if (codes.length) { args.push(codes); ors.push(`f.pii_tok @> $${args.length}::text[]`); }
      let iso = null; try { iso = /\d{1,2}[/.-]\d{1,2}[/.-]\d{2,4}/.test(text) ? isoDate(text) : null; } catch { iso = null; }
      if (iso) { args.push(dobCode(iso)); ors.push(`f.dob_h = $${args.length}`); }
    }
    conds.push('(' + ors.join(' or ') + ')');
  }
  for (const [p, col] of Object.entries(e.filters)) { const v = (q.get(p) || '').trim(); if (v) { args.push(v); conds.push(`${col} = $${args.length}`); } }
  if (k === 'la') { const c = q.get('cls'); if (c === 'Life') conds.push(`a.class = 'Life'`); else if (c === 'IRA') conds.push(`a.class is distinct from 'Life'`); }
  const where = conds.join(' and ');
  const yr = `extract(year from ${e.date})::int`;
  const run = (query) => sql.unsafe(query, args);
  const out = {};
  let rows;
  if (q.get('mode') !== 'all') {
    if (e.recent.last) {
      const r = await run(`select * from (select ${e.cols}, ${e.date} as _d, a.id as _id from ${e.from} where ${where}
        order by _d desc, _id desc limit ${e.recent.last}) z order by _d, _id`);
      rows = r;
    } else {
      rows = await run(`select ${e.cols} from ${e.from} where ${where}
        and ${yr} = extract(year from (now() at time zone 'America/Los_Angeles'))::int order by ${e.date}, a.id`);
    }
  } else if (q.get('year')) {
    const y = Number(q.get('year')) || 0;
    rows = await run(`select ${e.cols} from ${e.from} where ${where} and ${yr} = ${y} order by ${e.date}, a.id limit 3000`);
  } else {
    // View All: the current year is listed in one long page; earlier years are folded (click to open)
    const curY = Number(todayLA().slice(0, 4));
    const flat = args.length > 0 || e.noFold;   // searching or filtering: every year in one list
    const scope = flat ? 'true' : `${yr} >= ${curY}`;
    rows = await run(`select ${e.cols} from ${e.from} where ${where} and ${scope} order by ${e.date}, a.id limit 3000`);
    out.total = rows.length;
    out.folds = flat ? [] : await run(`select ${yr} as year, count(*)::int as n from ${e.from} where ${where} and ${yr} < ${curY} group by 1 order by 1 desc`);
    out.year = curY;
  }
  out.rows = rows.map((r) => shape(k, r, user.role === 'admin'));
  if (['itin', 'trust', 'la'].includes(k)) await withNotes(sql, k, out.rows);   // v86: Note = pop-up (count + last note)
  return out;
}

// ---------- add / update / delete ----------
// Medicare follows the office (local) folders, so the Folder # is TYPED (v79b):
//  - a Folder # that exists = that client (its name comes in by itself);
//  - a new Folder # = a new client (type the name). The next number goes straight in; any other free number asks "Are you sure?" first;
//  - Folder # left empty + a name = a new client with the next number.
async function folderFor(t, user, folderNo, name, confirm) {
  if (String(folderNo ?? '').trim()) {
    const { no, sfx } = folderKey(folderNo);
    const [f] = await t`select id, folder_no, folder_sfx, name from mc_folders where folder_no=${no} and folder_sfx=${sfx} and deleted_at is null`;
    if (f) return { ...f, _new: false };
  }
  const nm = s(name, 150);
  if (!nm) throw new HttpError(400, String(folderNo ?? '').trim() ? `Folder # ${String(folderNo).trim().toUpperCase()} is new - type the name` : 'Type the Folder # (or the name of a new client)');
  const k = await takeFolderNo(t, folderNo, confirm);
  const [n] = await t`insert into mc_folders (folder_no, folder_sfx, legacy_db, name, created_by) values (${k.no}, ${k.sfx}, ${k.sfx !== ''}, ${nm.toUpperCase()}, ${user.display_name}) returning id, folder_no, folder_sfx, name`;
  await audit(t, user, 'create', 'mc_folder', n.id, null, { folder_no: folderLabel(n.folder_no, n.folder_sfx) });
  return { ...n, _new: true };
}

function pick(e, body, admin, partial) {
  const c = {};
  for (const [col, def] of Object.entries(e.fields)) if (!partial || col in body) c[col] = clean(def, body[col]);
  for (const col of e.adminFields) if (admin && (!partial || col in body)) c[col] = clean(ADMIN_TYPES[col], body[col]);
  return c;
}

export async function add(user, k, body) {
  const e = ent(k);
  const admin = user.role === 'admin';
  const c = pick(e, body, admin, false);
  for (const col of REQUIRED[k]) if (!c[col]) throw new HttpError(400, { carrier: 'Choose the carrier', name: 'Enter the name', applicant: 'Enter the applicant name', client_name: 'Enter the client name', tracking: 'Enter the tracking #' }[col] || 'Missing ' + col);
  let newFolder = null;
  return db().begin(async (t) => {
    let extra = {};
    if (k === 'mc') {
      const f = await folderFor(t, user, body.folder_no, body.name, bool(body.confirm_folder));
      extra = { folder_id: f.id };
      c.name = f.name;                                     // the line always shows the folder's name (change it in the folder: Move to Edit)
      newFolder = f._new ? { id: String(f.id), folder_no: folderLabel(f.folder_no, f.folder_sfx) } : null;
      c.app_date = c.app_date || todayLA();
      mcRules(await getRules(), c);
    } else if (k === 'trust') {
      c.trust_date = c.trust_date || todayLA();
      // v79: Trust # = next number of a counter that never goes back (never a number already used)
      await t`select pg_advisory_xact_lock(hashtext('pb_trust_no'))`;
      let n = 0;
      for (let i = 0; i < 200 && !n; i++) {
        const [{ v }] = await t`select nextval('trust_no_seq')::int as v`;
        const [used] = await t`select 1 from trusts where trust_no=${v} and deleted_at is null limit 1`;
        if (!used) n = v;
      }
      extra = { trust_no: n };
    } else if (k === 'la') { c.pol_date = c.pol_date || todayLA(); laRules(await getRules(), c); }
    else if (k === 'trk') c.mailed = c.mailed || todayLA();
    const row = { ...c, ...extra, created_by: user.display_name, ...(k === 'mc' ? { created_by_id: user.id } : {}) };
    const [r] = await t`insert into ${t(e.table)} ${t(row)} returning id`;
    await audit(t, user, 'create', e.name, r.id, null, null);
    return { id: r.id, new_folder: newFolder };
  });
}

export async function update(user, k, id, body) {
  const e = ent(k);
  const admin = user.role === 'admin';
  if (e.editAdminOnly && !admin) throw new HttpError(403, 'Only an admin can edit this');
  const c = pick(e, body, admin, true);
  return db().begin(async (t) => {
    const [old] = await t`select * from ${t(e.table)} where id=${id} and deleted_at is null`;
    if (!old) throw new HttpError(404, 'Not found');
    if (k === 'mc' && 'folder_no' in body) {
      const [cur] = await t`select folder_no, folder_sfx from mc_folders where id=${old.folder_id}`;
      const nk = folderKey(body.folder_no);
      if (nk.no !== cur.folder_no || nk.sfx !== cur.folder_sfx) { const f = await folderFor(t, user, body.folder_no, body.name || old.name, bool(body.confirm_folder)); c.folder_id = f.id; c.name = f.name; }
      else delete c.name;
    } else if (k === 'mc') delete c.name;                       // the name is changed in the folder (Move to Edit), not in the tracker
    if (k === 'mc' && old.paid && 'paid' in c && !c.paid) throw new HttpError(400, 'This line is already paid');
    if (k === 'mc' && !admin) delete c.agent;                    // Agent of a Medicare line can only be changed by an admin
    if (k === 'itin' && c.received) c.cancelled = false;          // an ITIN that arrived is not cancelled
    const RU = await getRules();
    const agentNow = 'agent' in c ? c.agent : old.agent;
    if (k === 'mc' && RX.isNoComm(RU, agentNow) && ((c.paid && !old.paid) || (c.comm !== undefined && c.comm !== null))) throw new HttpError(400, `${agentNow}'s own applications have no commission (Settings > Rules)`);
    if (k === 'mc' && 'paid' in c) { if (c.paid && !old.paid) { c.paid_by = user.display_name; c.paid_at = new Date(); } if (!c.paid) { c.paid_by = null; c.paid_at = null; } }
    if (k === 'mc') mcRules(RU, c, old);
    if (k === 'la') laRules(RU, c, old);
    const changes = {};
    for (const [col, v] of Object.entries(c)) {
      const a = old[col] instanceof Date ? old[col].toISOString() : String(old[col] ?? '');
      const b = v instanceof Date ? v.toISOString() : String(v ?? '');
      if (a !== b && !['paid_by', 'paid_at'].includes(col)) changes[col] = { from: old[col] ?? null, to: v ?? null };
    }
    if (!Object.keys(changes).length) return { ok: true, unchanged: true };
    for (const col of REQUIRED[k]) if (col in c && !c[col]) throw new HttpError(400, 'Required field is empty');
    await t`update ${t(e.table)} set ${t({ ...c, updated_at: new Date(), updated_by: user.display_name })} where id=${id}`;
    await audit(t, user, 'update', e.name, id, null, { changes });
    return { ok: true };
  });
}

export async function remove(user, k, id) {
  const e = ent(k);
  const r = await db()`update ${db()(e.table)} set deleted_at=now(), deleted_by=${user.display_name} where id=${id} and deleted_at is null returning id`;
  if (!r.length) throw new HttpError(404, 'Not found');
  await audit(db(), user, 'delete', e.name, id, null, null);
  return { ok: true, undo: undoKeys(e.table, [id]) };
}

// ---------- Medicare folders ----------
const FOLDER_TEXT = { name: ['caps', 150], phone: ['text', 40], medicare_no: ['caps', 40], email: ['text', 150], address: ['caps', 255], city: ['caps', 100], state: ['caps', 30], zip: ['text', 15] };

export async function folderLookup(key) {
  let k; try { k = folderKey(key); } catch { return { found: false }; }
  const [f] = await db()`select f.id, f.folder_no, f.folder_sfx, f.name, (select count(*)::int from mc_apps a where a.folder_id=f.id and a.deleted_at is null) as apps
    from mc_folders f where f.folder_no=${k.no} and f.folder_sfx=${k.sfx} and f.deleted_at is null`;
  return f ? { ...f, folder_no: folderLabel(f.folder_no, f.folder_sfx), folder_sfx: undefined } : { found: false };
}

export async function getFolder(user, key) {
  const sql = db();
  let k; try { k = folderKey(key); } catch { throw new HttpError(404, 'Folder # not found'); }
  const [f] = await sql`select f.*, c.client_no from mc_folders f left join clients c on c.id=f.client_id and c.deleted_at is null
    where f.folder_no=${k.no} and f.folder_sfx=${k.sfx} and f.deleted_at is null`;
  if (!f) throw new HttpError(404, 'Folder # not found');
  openRow(f);
  f.folder_no = folderLabel(f.folder_no, f.folder_sfx);
  const admin = user.role === 'admin';
  const apps = await sql`select a.* from mc_apps a where a.folder_id=${f.id} and a.deleted_at is null order by a.app_date, a.id`;
  const notes = await sql`select id, body_enc, created_at, created_by, created_by_id, updated_at, updated_by from mc_notes where folder_id=${f.id} and deleted_at is null order by created_at, id`;
  const member_ids = await sql`select id, member_id, carrier from mc_member_ids where folder_id=${f.id} and deleted_at is null order by carrier, id`;
  return {
    folder: f, member_ids,
    apps: apps.map((r) => shape('mc', { ...r, folder_no: f.folder_no }, admin)),
    files: await sql`select file_name, kind, year from mc_files where folder_id=${f.id} order by year desc nulls last, file_name`,
    notes: notes.map((n) => ({ id: n.id, body: dec(n.body_enc), created_at: n.created_at, created_by: n.created_by, created_by_id: n.created_by_id, updated_at: n.updated_at, updated_by: n.updated_by })),
  };
}

async function folderCols(t, body) {
  const c = {};
  for (const [col, def] of Object.entries(FOLDER_TEXT)) { if (isDecFail(body[col])) continue; c[col] = clean(def, body[col]); }   // v79: unreadable = keep the saved value
  if (!c.name) throw new HttpError(400, 'Enter the name');
  if (!isDecFail(body.dob)) c.dob = isoDate(body.dob);
  c.medi_cal = bool(body.medi_cal);
  const cn = s(body.client_no, 12);
  if (cn) {
    const [cl] = await t`select id from clients where client_no=${Number(cn) || 0} and deleted_at is null`;
    if (!cl) throw new HttpError(400, `Client # ${cn} not found`);
    c.client_id = cl.id;
  } else c.client_id = null;
  return c;
}

// next Folder # = the highest number used (also folders in Trash) + 1
async function maxNext(t) {
  const [{ n }] = await t`select coalesce(max(folder_no), 0) + 1 as n from mc_folders where folder_sfx = ''`;
  return Number(n);
}
// the Folder # for a NEW folder: typed (must be free; not the next number = "Are you sure?") or, left empty, the next number
export async function takeFolderNo(t, typed, confirm) {
  await t`select pg_advisory_xact_lock(hashtext('pb_mc_folder_no'))`;
  const next = await maxNext(t);
  if (!String(typed ?? '').trim()) return { no: next, sfx: '' };
  const { no, sfx } = folderKey(typed);
  const lbl = folderLabel(no, sfx);
  const [dup] = await t`select name, deleted_at from mc_folders where folder_no=${no} and folder_sfx=${sfx} order by deleted_at nulls first limit 1`;
  if (dup && !dup.deleted_at) throw new HttpError(400, `Folder # ${lbl} is already used by ${dup.name}`);
  if (dup) throw new HttpError(400, `Folder # ${lbl} (${dup.name}) is in Settings > Trash - restore it, or type another Folder #`);
  if ((sfx || no !== next) && !confirm) {
    throw new HttpError(409, `Folder # ${lbl} is not the next number (the next one is ${next}). Are you sure you want ${lbl}?`, { need_confirm: true, next, folder_no: lbl });
  }
  return { no, sfx };
}
export const nextFolderNo = async (t) => (await takeFolderNo(t, '', true)).no;
// what the next number is (shown on the forms)
export async function nextFolderPreview() {
  return { next: await maxNext(db()) };
}
export async function createFolder(user, body) {
  return db().begin(async (t) => {
    const c = await folderCols(t, body);
    const { no, sfx } = await takeFolderNo(t, body.folder_no, bool(body.confirm));
    const [r] = await t`insert into mc_folders ${t(plainPII({ ...c, folder_no: no, folder_sfx: sfx, legacy_db: sfx !== '', created_by: user.display_name }))} returning id`;
    await sealRows(t, 'mc_folders', [r.id]);
    await audit(t, user, 'create', 'mc_folder', r.id, null, { folder_no: folderLabel(no, sfx) });
    return { id: r.id, folder_no: folderLabel(no, sfx) };
  });
}

export async function updateFolder(user, id, body) {
  return db().begin(async (t) => {
    const [old] = await t`select * from mc_folders where id=${id} and deleted_at is null`;
    if (!old) throw new HttpError(404, 'Folder not found');
    const c = await folderCols(t, body);
    const k = String(body.folder_no ?? '').trim() ? folderKey(body.folder_no) : { no: old.folder_no, sfx: old.folder_sfx };
    if (k.no !== old.folder_no || k.sfx !== old.folder_sfx) {
      if (user.role !== 'admin') throw new HttpError(403, 'Only an admin can change the Folder #');
      const [dup] = await t`select name from mc_folders where folder_no=${k.no} and folder_sfx=${k.sfx} and deleted_at is null and id<>${id}`;
      if (dup) throw new HttpError(400, `Folder # ${folderLabel(k.no, k.sfx)} is already used by ${dup.name}`);
      c.folder_no = k.no; c.folder_sfx = k.sfx;
    }
    await t`update mc_folders set ${t(plainPII({ ...c, updated_at: new Date(), updated_by: user.display_name }))} where id=${id}`;
    await sealRows(t, 'mc_folders', [id]);
    if (c.name && c.name !== old.name) await t`update mc_apps set name=${c.name} where folder_id=${id} and deleted_at is null`;
    await audit(t, user, 'update', 'mc_folder', id, null, { folder_no: folderLabel(k.no, k.sfx), ...(c.name !== old.name ? { name: { from: old.name, to: c.name } } : {}), ...(k.no !== old.folder_no || k.sfx !== old.folder_sfx ? { folder_from: folderLabel(old.folder_no, old.folder_sfx) } : {}) });
    return { ok: true, folder_no: folderLabel(k.no, k.sfx) };
  });
}

export async function deleteFolder(user, id) {
  return db().begin(async (t) => {
    const r = await t`update mc_folders set deleted_at=now(), deleted_by=${user.display_name} where id=${id} and deleted_at is null returning id`;
    if (!r.length) throw new HttpError(404, 'Folder not found');
    await audit(t, user, 'delete', 'mc_folder', id, null, null);
    return { ok: true, undo: undoKeys('mc_folders', [id]) };
  });
}

// ---------- folder notes ----------
export async function addFolderNote(user, folderId, body) {
  const text = s(body.body, 20000);
  if (!text) throw new HttpError(400, 'Note is empty');
  const [f] = await db()`select id from mc_folders where id=${folderId} and deleted_at is null`;
  if (!f) throw new HttpError(404, 'Folder not found');
  const [n] = await db()`insert into mc_notes (folder_id, body_enc, created_by, created_by_id) values (${folderId}, ${enc(text)}, ${user.display_name}, ${user.id}) returning id`;
  await audit(db(), user, 'create', 'mc_note', n.id, null, null);
  return { id: n.id };
}

export async function updateFolderNote(user, id, body) {
  const text = s(body.body, 20000);
  if (!text) throw new HttpError(400, 'Note is empty');
  const [n] = await db()`select id, created_by, created_by_id from mc_notes where id=${id} and deleted_at is null`;
  if (!n) throw new HttpError(404, 'Note not found');
  if (user.role !== 'admin' && user.role !== 'backoffice' && !isOwner(user, n)) throw new HttpError(403, 'Only the writer or an admin can edit this note');
  await db()`update mc_notes set body_enc=${enc(text)}, updated_at=now(), updated_by=${user.display_name} where id=${id}`;
  await audit(db(), user, 'update', 'mc_note', id, null, null);
  return { ok: true };
}

export async function deleteFolderNote(user, id) {
  const r = await db()`update mc_notes set deleted_at=now(), deleted_by=${user.display_name} where id=${id} and deleted_at is null returning id`;
  if (!r.length) throw new HttpError(404, 'Note not found');
  await audit(db(), user, 'delete', 'mc_note', id, null, null);
  return { ok: true, undo: undoKeys('mc_notes', [id]) };
}

// Used by Convert to Medicare: make (or link) a folder for the client.
// Folder # typed by the agent (empty = the next number); not the next number = needs confirm
export async function folderFromClient(t, user, clientId, personId, folderNo, confirm) {
  const [p] = openRows(await t`select first_name, middle_name, last_name, dob::text as dob, dob_enc, phone, email, address, address_enc, city, state, zip, medicare_no, medicare_no_enc, medi_cal from persons where id=${personId}`);
  const { no, sfx } = await takeFolderNo(t, folderNo, confirm);
  const name = [p.first_name, p.middle_name, p.last_name].filter(Boolean).join(' ').toUpperCase() || '(NO NAME)';
  const ok = (v) => (isDecFail(v) ? null : v);
  const [r] = await t`insert into mc_folders ${t(plainPII({ folder_no: no, folder_sfx: sfx, legacy_db: sfx !== '', name, phone: p.phone, dob: ok(p.dob), medicare_no: ok(p.medicare_no), email: p.email, address: ok(p.address), city: p.city, state: p.state, zip: p.zip, medi_cal: p.medi_cal, client_id: clientId, created_by: user.display_name }))} returning id`;
  await sealRows(t, 'mc_folders', [r.id]);
  await audit(t, user, 'create', 'mc_folder', r.id, clientId, { folder_no: folderLabel(no, sfx), from_client: true });
  return { ...r, folder_no: folderLabel(no, sfx) };
}

// ---------- ITIN cancel (a reason is required; the received date is cleared) ----------
export async function cancelItin(user, id, body) {
  const reason = s(body.reason, 300);
  if (!reason) throw new HttpError(400, 'Write the reason for the cancel');
  return db().begin(async (t) => {
    const [o] = await t`select id, cancelled, received::text as received from itins where id=${id} and deleted_at is null`;
    if (!o) throw new HttpError(404, 'Not found');
    // v86: the reason is a note of the line (Note pop-up); Undo takes it out again
    await sysNoteOff(t, user, 'itin', id, 'cancel');
    await sysNote(t, user, 'itin', id, 'cancel', 'Cancelled: ' + reason);
    await t`update itins set cancelled=true, received=null, updated_at=now(), updated_by=${user.display_name} where id=${id}`;
    await audit(t, user, 'update', 'itin', id, null, { changes: { cancelled: { from: o.cancelled, to: true }, ...(o.received ? { received: { from: o.received, to: null } } : {}) }, reason });
    return { ok: true };
  });
}
export async function uncancelItin(user, id) {
  // back to the blank state it was before the cancel: the box is empty again and the "Cancelled: ..." note is taken out
  return db().begin(async (t) => {
    const [o] = await t`select id from itins where id=${id} and deleted_at is null`;
    if (!o) throw new HttpError(404, 'Not found');
    await sysNoteOff(t, user, 'itin', id, 'cancel');
    await t`update itins set cancelled=false, updated_at=now(), updated_by=${user.display_name} where id=${id}`;
    await audit(t, user, 'update', 'itin', id, null, { changes: { cancelled: { from: true, to: false } } });
    return { ok: true };
  });
}

// ---------- Medicare folder: Member IDs ----------
function mcMemberCols(b) {
  const member_id = s(b.member_id, 60);
  if (!member_id) throw new HttpError(400, 'Enter the Member ID');
  return { member_id: member_id.toUpperCase(), carrier: s(b.carrier, 80) };
}
export async function addMcMemberId(user, folderId, body) {
  const c = mcMemberCols(body);
  const sql = db();
  const [f] = await sql`select id from mc_folders where id=${folderId} and deleted_at is null`;
  if (!f) throw new HttpError(404, 'Folder not found');
  const [r] = await sql`insert into mc_member_ids ${sql({ ...c, folder_id: folderId, created_by: user.display_name })} returning id`;
  await audit(sql, user, 'create', 'mc_member_id', r.id, null, { folder_id: folderId });
  return { id: r.id };
}
export async function updateMcMemberId(user, id, body) {
  const c = mcMemberCols(body);
  const sql = db();
  const r = await sql`update mc_member_ids set ${sql({ ...c, updated_at: new Date(), updated_by: user.display_name })} where id=${id} and deleted_at is null returning id`;
  if (!r.length) throw new HttpError(404, 'Not found');
  await audit(sql, user, 'update', 'mc_member_id', id, null, null);
  return { ok: true };
}
export async function deleteMcMemberId(user, id) {
  const sql = db();
  const r = await sql`update mc_member_ids set deleted_at=now(), deleted_by=${user.display_name} where id=${id} and deleted_at is null returning id`;
  if (!r.length) throw new HttpError(404, 'Not found');
  await audit(sql, user, 'delete', 'mc_member_id', id, null, null);
  return { ok: true, undo: undoKeys('mc_member_ids', [id]) };
}

// ---------- ITIN resent (ITIN received becomes "---", a red note says when) ----------
const mdy = (iso) => `${iso.slice(5, 7)}/${iso.slice(8, 10)}/${iso.slice(2, 4)}`;
export async function resentItin(user, id, body) {
  const on = isoDate(body.date) || todayLA();
  const reason = s(body.reason, 300);
  return db().begin(async (t) => {
    const [o] = await t`select id from itins where id=${id} and deleted_at is null`;
    if (!o) throw new HttpError(404, 'Not found');
    await sysNoteOff(t, user, 'itin', id, 'resent');
    await sysNote(t, user, 'itin', id, 'resent', `Resent ${mdy(on)}` + (reason ? ` - ${reason}` : ''));
    await t`update itins set resent=true, resent_on=${on}, received=null, updated_at=now(), updated_by=${user.display_name} where id=${id}`;
    await audit(t, user, 'update', 'itin', id, null, { changes: { resent: { from: false, to: on } } });
    return { ok: true };
  });
}
export async function unresentItin(user, id) {
  return db().begin(async (t) => {
    const [o] = await t`select id from itins where id=${id} and deleted_at is null`;
    if (!o) throw new HttpError(404, 'Not found');
    await sysNoteOff(t, user, 'itin', id, 'resent');
    await t`update itins set resent=false, resent_on=null, updated_at=now(), updated_by=${user.display_name} where id=${id}`;
    await audit(t, user, 'update', 'itin', id, null, { changes: { resent: { from: true, to: false } } });
    return { ok: true };
  });
}

// ---------- Medicare folders: export for the local tool + import of its result (admin) ----------
// Export: what the web already has, so the local tool can match the computer folders against it. No notes, no SSN.
export async function mcExport() {
  const sql = db();
  const folders = openRows(await sql`select id, folder_no, folder_sfx, name, dob::text as dob, dob_enc, medicare_no, medicare_no_enc, phone, address, address_enc, city, state, zip, email, legacy_db from mc_folders where deleted_at is null order by folder_no, folder_sfx`);
  const mids = await sql`select folder_id, member_id, carrier from mc_member_ids where deleted_at is null`;
  const apps = await sql`select folder_id, app_date, eff_date, carrier, plan from mc_apps where deleted_at is null`;
  const users = (await sql`select display_name from users where active and role <> 'chat' order by display_name`).map((u) => u.display_name);
  const carriers = (await sql`select value from lists where list_key = 'medicare_carrier' and active order by sort, id`).map((c) => c.value);
  const by = (rows) => { const m = new Map(); for (const r of rows) { const k = String(r.folder_id); (m.get(k) || m.set(k, []).get(k)).push(r); } return m; };
  const mm = by(mids); const aa = by(apps);
  return {
    format: 'pb-medicare-export', version: 1, exported_at: new Date().toISOString(), users, carriers,
    folders: folders.map((f) => ({
      id: String(f.id), folder_no: f.folder_no, sfx: f.folder_sfx, name: f.name, dob: f.dob, medicare_no: f.medicare_no, phone: f.phone,
      address: f.address, city: f.city, state: f.state, zip: f.zip, email: f.email, legacy: f.legacy_db,
      member_ids: (mm.get(String(f.id)) || []).map((m) => ({ member_id: m.member_id, carrier: m.carrier })),
      apps: (aa.get(String(f.id)) || []).map((a) => ({ app_date: a.app_date, eff_date: a.eff_date, carrier: a.carrier, plan: a.plan })),
    })),
  };
}

const okDate = (v) => { try { const d = isoDate(v); return d && d >= '1890-01-01' && d <= '2100-12-31' ? d : null; } catch { return null; } };
const noNul = (v) => String(v ?? '').replace(/\u0000/g, '');
const hash = (x) => crypto.createHash('sha256').update(x).digest('hex').slice(0, 40);
const KINDS_OK = new Set(['APP', 'SOA', 'HRA', 'ID', 'MEDICARE CARD', 'OTHER']);
const FILL = { dob: 'date', medicare_no: 'caps', phone: 'text', email: 'text', address: 'caps', city: 'caps', state: 'caps', zip: 'text' };

// One batch (about 25 folders) = one transaction, a few set-based queries (one query per row timed out before).
export async function mcImportBatch(user, body) {
  const list = Array.isArray(body.folders) ? body.folders : [];
  if (!list.length) throw new HttpError(400, 'No folders in this batch');
  if (list.length > 40) throw new HttpError(400, 'Too many folders in one batch (max 40)');
  const by = `${user.display_name}`;
  const out = { folders: list.length, created: 0, renamed: 0, address_fixed: 0, filled: {}, address_folders: [], client_persons_filled: 0, filled_fields: 0, apps_added: 0, apps_skipped: 0, notes_added: 0, notes_skipped: 0, payment_notes: 0, member_ids_added: 0, files_added: 0, warnings: [] };

  return db().begin(async (t) => {
    // 1) find / create the folders
    const keys = list.map((f) => {
      const no = Number(f.folder_no); const sfx = String(f.sfx || '').toUpperCase() === 'X' ? 'X' : '';
      if (!Number.isInteger(no) || no <= 0) throw new HttpError(400, `Bad Folder # in file: ${noNul(f.folder_no)}`);
      return { no, sfx };
    });
    const existing = openRows(await t`select f.* from mc_folders f join unnest(${keys.map((k) => k.no)}::int[], ${keys.map((k) => k.sfx)}::text[]) as k(no, sfx)
      on f.folder_no = k.no and f.folder_sfx = k.sfx where f.deleted_at is null`);
    const touched = [];   // v79: folders whose DOB / address / Medicare # changed: encrypted again at the end
    const have = new Map(existing.map((r) => [`${r.folder_no}|${r.folder_sfx}`, r]));
    const toCreate = [];
    list.forEach((f, i) => {
      const k = keys[i];
      if (have.has(`${k.no}|${k.sfx}`)) return;
      if (f.match !== 'new') { out.warnings.push(`Folder ${k.no}${k.sfx}: not found on the web (it was matched in the tool). Skipped.`); return; }
      const nm = s(noNul(f.name), 150);
      if (!nm) { out.warnings.push(`Folder ${k.no}${k.sfx}: no name. Skipped.`); return; }
      toCreate.push({ folder_no: k.no, folder_sfx: k.sfx, legacy_db: !!f.legacy || k.sfx === 'X', name: nm.toUpperCase(), created_by: by });
    });
    if (toCreate.length) {
      const made = await t`insert into mc_folders ${t(toCreate)} returning *`;
      for (const r of made) have.set(`${r.folder_no}|${r.folder_sfx}`, { ...r, _new: true });
      out.created = made.length;
    }
    const rowOf = (i) => have.get(`${keys[i].no}|${keys[i].sfx}`);

    // 1b) "fix the name on the web": the tool says the computer folder has the right name
    const renames = [];
    list.forEach((f, i) => {
      const r = rowOf(i); if (!r || r._new || f.rename !== true) return;
      const nm = s(noNul(f.name), 150).toUpperCase(); if (!nm || nm === String(r.name || '').toUpperCase()) return;
      if (f.web_name && String(f.web_name).toUpperCase() !== String(r.name || '').toUpperCase()) { out.warnings.push(`Folder ${keys[i].no}${keys[i].sfx}: name on the web changed since the export (${r.name}). Name not changed.`); return; }
      renames.push({ id: String(r.id), name: nm, old: r.name }); r.name = nm;
    });
    if (renames.length) {
      await t`update mc_folders f set name = x.name, updated_at = now(), updated_by = ${by} from jsonb_to_recordset(${t.json(renames)}) as x(id bigint, name text) where f.id = x.id`;
      await t`update mc_apps a set name = x.name from jsonb_to_recordset(${t.json(renames)}) as x(id bigint, name text, old text)
        where a.folder_id = x.id and a.deleted_at is null and upper(coalesce(a.name, '')) = upper(coalesce(x.old, ''))`;
      for (const x of renames) await audit(t, user, 'rename', 'mc_folder', x.id, null, { from: x.old, to: x.name, by: 'Medicare import' });
      out.renamed = renames.length;
    }

    // 1c) "fix the address on the web" (ticked in the tool): replaces the 4 address fields
    const addrFix = [];
    list.forEach((f, i) => {
      const r = rowOf(i); const x = f.fix_address; if (!r || r._new || !x || typeof x !== 'object') return;
      const address = s(noNul(x.address), 255); if (!address) return;
      if (f.web_address && String(f.web_address).toUpperCase() !== String(r.address || '').toUpperCase()) { out.warnings.push(`Folder ${keys[i].no}${keys[i].sfx}: address on the web changed since the export. Address not changed.`); return; }
      const one = { id: String(r.id), address: address.toUpperCase(), city: (s(noNul(x.city), 150) || '').toUpperCase() || null, state: (s(noNul(x.state), 150) || '').toUpperCase() || null, zip: s(noNul(x.zip), 20), old: [r.address, r.city, r.state, r.zip].filter(Boolean).join(', ') };
      addrFix.push(one); Object.assign(r, { address: one.address, city: one.city, state: one.state, zip: one.zip });
    });
    if (addrFix.length) {
      await t`update mc_folders f set address = x.address, address_enc = null, city = x.city, state = x.state, zip = x.zip, updated_at = now(), updated_by = ${by}
        from jsonb_to_recordset(${t.json(addrFix)}) as x(id bigint, address text, city text, state text, zip text) where f.id = x.id`;
      touched.push(...addrFix.map((x) => x.id));
      for (const x of addrFix) await audit(t, user, 'fix_address', 'mc_folder', x.id, null, { from: x.old, to: [x.address, x.city, x.state, x.zip].filter(Boolean).join(', '), by: 'Medicare import' });
      out.address_fixed = addrFix.length;
    }

    // 2) fill empty fields only
    const fills = [];
    list.forEach((f, i) => {
      const r = rowOf(i); if (!r || !f.fill) return;
      const one = { id: String(r.id) };
      for (const [col, type] of Object.entries(FILL)) {
        let v = f.fill[col]; if (v === undefined || v === null || v === '') continue;
        v = noNul(v).trim();
        if (type === 'date') v = okDate(v); else { v = s(v, col === 'address' ? 255 : 150); if (v && type === 'caps') v = v.toUpperCase(); }
        if (!v) continue;
        if (r[col] !== null && r[col] !== undefined && String(r[col]).trim() !== '') continue;   // already has a value: never overwritten (also when it is encrypted: r is decrypted)
        one[col] = v; out.filled_fields++; out.filled[col] = (out.filled[col] || 0) + 1;
      }
      if (one.address) out.address_folders.push(`${keys[i].no}${keys[i].sfx} ${r.name}`);
      if (Object.keys(one).length > 1) fills.push(one);
    });
    if (fills.length) {
      // only the fields that were empty are in x (checked above on the decrypted values); encrypted ones are replaced by the plain value + sealed below
      await t`update mc_folders f set
          dob = case when x.dob is not null then x.dob::date else f.dob end, dob_enc = case when x.dob is not null then null else f.dob_enc end,
          medicare_no = case when x.medicare_no is not null then x.medicare_no else f.medicare_no end, medicare_no_enc = case when x.medicare_no is not null then null else f.medicare_no_enc end,
          address = case when x.address is not null then x.address else f.address end, address_enc = case when x.address is not null then null else f.address_enc end,
          phone = coalesce(nullif(f.phone, ''), x.phone), email = coalesce(nullif(f.email, ''), x.email),
          city = coalesce(nullif(f.city, ''), x.city), state = coalesce(nullif(f.state, ''), x.state), zip = coalesce(nullif(f.zip, ''), x.zip),
          updated_at = now(), updated_by = ${by}
        from jsonb_to_recordset(${t.json(fills)}) as x(id bigint, dob text, medicare_no text, phone text, email text, address text, city text, state text, zip text)
        where f.id = x.id`;
      touched.push(...fills.map((x) => x.id));
      // folder linked to an OBM client (Convert to Medicare): the same person on the client page gets the empty fields too
      // "empty" = no plain value AND no encrypted value
      const r2 = await t`update persons p set
          dob = case when p.dob is null and p.dob_enc is null then nullif(x.dob, '')::date else p.dob end,
          medicare_no = case when coalesce(p.medicare_no, '') = '' and p.medicare_no_enc is null then x.medicare_no else p.medicare_no end,
          phone = coalesce(nullif(p.phone, ''), x.phone),
          address = case when coalesce(p.address, '') = '' and p.address_enc is null then x.address else p.address end,
          city = case when coalesce(p.address, '') = '' and p.address_enc is null and x.address is not null then x.city else p.city end,
          state = case when coalesce(p.address, '') = '' and p.address_enc is null and x.address is not null then x.state else p.state end,
          zip = case when coalesce(p.address, '') = '' and p.address_enc is null and x.address is not null then x.zip else p.zip end,
          updated_at = now()
        from jsonb_to_recordset(${t.json(fills)}) as x(id bigint, dob text, medicare_no text, phone text, address text, city text, state text, zip text)
        join mc_folders f on f.id = x.id
        where f.client_id is not null and p.client_id = f.client_id and p.deleted_at is null
          and extensions.unaccent(upper(regexp_replace(concat_ws(' ', p.first_name, p.middle_name, p.last_name), '\s+', ' ', 'g')))
            = extensions.unaccent(upper(regexp_replace(f.name, '\s+', ' ', 'g')))
        returning p.id`;
      out.client_persons_filled = r2.length;
      await sealRows(t, 'persons', r2.map((x) => x.id));
    }
    await sealRows(t, 'mc_folders', touched);

    // 3) applications (skip one that is already there: same folder + same Eff date, or same app date when there is no Eff date)
    const apps = [];
    list.forEach((f, i) => {
      const r = rowOf(i); if (!r) return;
      const seen = new Set();
      for (const a of Array.isArray(f.apps) ? f.apps : []) {
        const eff = okDate(a.eff_date); const ad = okDate(a.app_date) || eff;
        if (!ad) { out.warnings.push(`Folder ${keys[i].no}${keys[i].sfx}: an application has no date. Skipped.`); continue; }
        const k = eff ? 'e' + eff : 'a' + ad; if (seen.has(k)) { out.apps_skipped++; continue; } seen.add(k);
        apps.push({ folder_id: String(r.id), name: r.name, app_date: ad, eff_date: eff, carrier: s(noNul(a.carrier), 80), plan: s(noNul(a.plan), 120) });
      }
    });
    if (apps.length) {
      const r = await t`insert into mc_apps (folder_id, name, app_date, eff_date, carrier, plan, created_by)
        select x.folder_id, x.name, x.app_date::date, nullif(x.eff_date, '')::date, x.carrier, x.plan, ${by}
        from jsonb_to_recordset(${t.json(apps.map((a) => ({ ...a, eff_date: a.eff_date || '' })))}) as x(folder_id bigint, name text, app_date text, eff_date text, carrier text, plan text)
        where not exists (select 1 from mc_apps o where o.folder_id = x.folder_id and o.deleted_at is null
          and ((nullif(x.eff_date, '') is not null and o.eff_date = nullif(x.eff_date, '')::date) or (nullif(x.eff_date, '') is null and o.app_date = x.app_date::date)))
        returning id`;
      out.apps_added = r.length; out.apps_skipped += apps.length - r.length;
    }

    // 4) notes (text encrypted here; payment flag decided here; same note is never added twice)
    const notes = [];
    list.forEach((f, i) => {
      const r = rowOf(i); if (!r) return;
      const count = new Map();
      const all = [...(Array.isArray(f.notes) ? f.notes : [])];
      if (f.old_no) all.unshift({ date: null, by: 'Import', text: r._new ? `Hồ sơ cũ (database cũ) - Folder # cũ: ${noNul(f.old_no)}` : `Hồ sơ cũ (database cũ) Folder # ${noNul(f.old_no)} đã gộp vào folder này`, sys: true });
      all.forEach((n, j) => {
        const text = noNul(n.text).trim(); if (!text) return;
        const d = n.date ? okDate(n.date) : null;
        const base = n.sys ? `legacy|${r.id}|${noNul(f.old_no)}` : `${r.id}|${d || ''}|${text}`;   // the "old folder" note keeps the same key on every run
        const c = (count.get(base) || 0) + 1; count.set(base, c);
        const pay = hasPayment(text);
        notes.push({ folder_id: String(r.id), body_enc: enc(text.slice(0, 20000)), has_payment: pay, import_key: hash(`${base}|${c}`),
          created_at: d ? `${d}T12:00:${String(Math.min(j, 59)).padStart(2, '0')}Z` : new Date().toISOString(), created_by: s(noNul(n.by), 80) });
        if (pay) out.payment_notes++;
      });
    });
    if (notes.length) {
      const r = await t`insert into mc_notes ${t(notes, 'folder_id', 'body_enc', 'has_payment', 'import_key', 'created_at', 'created_by')} on conflict (folder_id, import_key) where import_key is not null do nothing returning id, has_payment`;
      out.notes_added = r.length; out.notes_skipped = notes.length - r.length;
      out.payment_notes = r.filter((x) => x.has_payment).length;
    }

    // 5) Member IDs
    const mids = [];
    list.forEach((f, i) => {
      const r = rowOf(i); if (!r) return; const seen = new Set();
      for (const m of Array.isArray(f.member_ids) ? f.member_ids : []) {
        const id = s(noNul(m.member_id), 60); if (!id) continue;
        const k = id.toUpperCase(); if (seen.has(k)) continue; seen.add(k);
        mids.push({ folder_id: String(r.id), member_id: k, carrier: s(noNul(m.carrier), 80) });
      }
    });
    if (mids.length) {
      const r = await t`insert into mc_member_ids (folder_id, member_id, carrier, created_by)
        select x.folder_id, x.member_id, x.carrier, ${by} from jsonb_to_recordset(${t.json(mids)}) as x(folder_id bigint, member_id text, carrier text)
        where not exists (select 1 from mc_member_ids o where o.folder_id = x.folder_id and o.deleted_at is null and upper(o.member_id) = x.member_id) returning id`;
      out.member_ids_added = r.length;
    }

    // 6) list of files that stay on the office computer (name / type / year only)
    const files = [];
    list.forEach((f, i) => {
      const r = rowOf(i); if (!r) return; const seen = new Set();
      for (const x of Array.isArray(f.files) ? f.files : []) {
        const nm = s(noNul(x.name), 250); if (!nm || seen.has(nm)) continue; seen.add(nm);
        const kind = String(x.kind || 'OTHER').toUpperCase(); const y = Number(x.year);
        files.push({ folder_id: String(r.id), file_name: nm, kind: KINDS_OK.has(kind) ? kind : 'OTHER', year: y >= 1990 && y <= 2100 ? y : null });
      }
    });
    if (files.length) {
      const r = await t`insert into mc_files (folder_id, file_name, kind, year, created_by)
        select x.folder_id, x.file_name, x.kind, x.year, ${by} from jsonb_to_recordset(${t.json(files)}) as x(folder_id bigint, file_name text, kind text, year int)
        on conflict (folder_id, file_name) do nothing returning id`;
      out.files_added = r.length;
    }

    await audit(t, user, 'import', 'mc_batch', null, null, { ...out, warnings: out.warnings.length, address_folders: out.address_folders.length });
    return out;
  });
}

// ---------- One-time clean-up: keep only the folders of the new numbering, delete the old ones ----------
// keep = the folders in the tool's result file (new folders 1-263 ...) + folders made on the web since that file.
const nk = (v) => String(v || '').normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[đĐ]/g, 'd').toUpperCase().replace(/[^A-Z ]/g, ' ').split(/\s+/).filter(Boolean);
const sameish = (a, b) => { const x = nk(a), y = nk(b); if (!x.length || !y.length) return true; const set = new Set(y); const hit = x.filter((w) => set.has(w)).length;
  return x.join('') === y.join('') || hit >= Math.min(2, Math.min(x.length, y.length)) || (x.length === 1 && hit === 1); };
export async function mcCleanupPreview(body) {
  const keepList = Array.isArray(body.keep) ? body.keep : [];
  if (!keepList.length) throw new HttpError(400, 'Choose the result file of the new folders');
  const since = isoDate(body.created) || todayLA();
  const keepKey = new Map(keepList.map((k) => [`${Number(k.folder_no)}|${String(k.sfx || '').toUpperCase()}`, k.name]));
  const sql = db();
  const folders = await sql`select f.id, f.folder_no, f.folder_sfx, f.name, f.created_at::date::text as created,
      (select count(*)::int from mc_apps a where a.folder_id=f.id and a.deleted_at is null) as apps,
      (select max(a.app_date)::text from mc_apps a where a.folder_id=f.id and a.deleted_at is null) as last_app,
      (select count(*)::int from mc_apps a where a.folder_id=f.id and a.deleted_at is null and not a.paid and a.status is distinct from 'Cancelled'
          and (a.app_date >= (now() at time zone 'America/Los_Angeles')::date - 180 or a.status is distinct from 'Active')) as open_apps
    from mc_folders f where f.deleted_at is null order by f.folder_no, f.folder_sfx`;
  const keep = [], old = [], check = [];
  for (const f of folders) {
    const k = `${f.folder_no}|${f.folder_sfx}`;
    const row = { id: String(f.id), folder: `${f.folder_no}${f.folder_sfx}`, name: f.name, apps: f.apps, last_app: f.last_app, open_apps: f.open_apps, created: f.created };
    if (keepKey.has(k)) { if (sameish(keepKey.get(k), f.name)) keep.push(row); else check.push({ ...row, why: `file says ${keepKey.get(k)}` }); }
    else if (!f.folder_sfx && f.created >= since) keep.push({ ...row, why: 'made on the web after the file' });
    else old.push(row);
  }
  // lines typed with an old number into a new folder (name of the line is another person)
  const keepIds = keep.map((x) => x.id);
  const lines = keepIds.length ? await sql`select a.id, a.name, a.app_date::text as app_date, a.carrier, a.plan, a.status, a.paid, a.comm, a.agent, f.folder_no, f.folder_sfx, f.name as folder_name
    from mc_apps a join mc_folders f on f.id=a.folder_id where a.deleted_at is null and f.id in ${sql(keepIds)} and a.name is not null` : [];
  const wrong = lines.filter((a) => !sameish(a.name, a.folder_name)).map((a) => ({ id: String(a.id), folder: `${a.folder_no}${a.folder_sfx}`, folder_name: a.folder_name, name: a.name,
    app_date: a.app_date, carrier: a.carrier, plan: a.plan, status: a.status, paid: a.paid, agent: a.agent,
    open: !a.paid && a.status !== 'Cancelled' && (a.status !== 'Active' || a.app_date >= new Date(Date.now() - 180 * 864e5).toISOString().slice(0, 10)) }));
  // numbers like 2631 (= 263 + 1, typed to get around a taken number) are listed apart
  const plain = keep.filter((x) => /^\d+$/.test(x.folder)).map((x) => Number(x.folder)).sort((x, y) => x - y);
  const odd = plain.filter((n) => n >= 1000 || (n > 50 && plain.length && n > plain[Math.floor(plain.length * 0.95)] * 3));
  const newMax = Math.max(0, ...plain.filter((n) => !odd.includes(n)));
  // numbers of the new range that are NOT kept: what is there now (an old folder that would be deleted, a different name, or nothing)
  const fileMax = Math.max(0, ...keepList.map((k) => Number(k.folder_no)).filter((n) => n > 0 && n < 1000 && !String(keepList.find((k2) => Number(k2.folder_no) === n)?.sfx || '')));
  const rangeMax = fileMax || newMax;   // the numbers of the file (1-263)
  const keptSet = new Set(plain);
  const missing = [];
  const topMax = Math.max(rangeMax, newMax, 263);   // above the file: only report numbers an old folder sits on (e.g. 263, 264)
  for (let n = 1; n <= topMax; n++) {
    if (keptSet.has(n)) continue;
    const o = old.find((x) => x.folder === String(n)); const c = check.find((x) => x.folder === String(n));
    if (n > rangeMax && !o && !c) continue;
    missing.push({ n, what: o ? 'old' : c ? 'check' : keepKey.has(`${n}|`) ? 'in file, not on web' : 'none', name: (o || c || {}).name || keepKey.get(`${n}|`) || '', id: (o || c || {}).id || null });
  }
  // 4-digit numbers typed to get around a taken number (2631 = 263 + "1"): back to the first 3 digits
  const oddFix = keep.filter((x) => /^\d{4,}$/.test(x.folder)).map((x) => {
    const target = Math.floor(Number(x.folder) / 10);
    const on = folders.find((f) => f.folder_no === target && !f.folder_sfx && String(f.id) !== x.id);
    const isOld = on && old.some((o) => o.id === String(on.id));
    return { id: x.id, folder: x.folder, name: x.name, target, target_name: on ? on.name : null,
      status: !on ? 'free' : sameish(on.name, x.name) ? 'same' : isOld ? 'old' : 'taken' };
  });
  return { keep: keep.length, keep_list: keep.filter((x) => x.why), old, check, wrong, new_max: newMax, file_max: fileMax, missing, odd_fix: oddFix,
    odd: keep.filter((x) => odd.includes(Number(x.folder))).map((x) => `${x.folder} ${x.name}`) };
}

export async function mcCleanupApply(user, body) {
  const del = (Array.isArray(body.delete_folders) ? body.delete_folders : []).map(Number).filter(Boolean).slice(0, 20000);
  const delApps = (Array.isArray(body.delete_apps) ? body.delete_apps : []).map(Number).filter(Boolean);
  const moveApps = Array.isArray(body.move_apps) ? body.move_apps : [];           // [{ id, folder_no }]: the line becomes a new folder (its own name)
  const renum = Array.isArray(body.renumber) ? body.renumber : [];                // [{ id, folder_no }]: an old folder kept with a new number
  return db().begin(async (t) => {
    const out = { renumbered: 0, moved: 0, apps_deleted: 0, folders_deleted: 0, merged: 0 };
    for (const r of renum) {
      const k = folderKey(r.folder_no);
      const [dup] = await t`select name from mc_folders where folder_no=${k.no} and folder_sfx=${k.sfx} and deleted_at is null and id<>${Number(r.id)}`;
      if (dup) throw new HttpError(400, `Folder # ${folderLabel(k.no, k.sfx)} is already used by ${dup.name}`);
      await t`update mc_folders set folder_no=${k.no}, folder_sfx=${k.sfx}, legacy_db=false, updated_at=now(), updated_by=${user.display_name} where id=${Number(r.id)}`;
      out.renumbered++;
    }
    for (const m of moveApps) {
      const [a] = await t`select id, name from mc_apps where id=${Number(m.id)} and deleted_at is null`; if (!a) continue;
      const k = folderKey(m.folder_no);
      const [ex] = await t`select id, name from mc_folders where folder_no=${k.no} and folder_sfx=${k.sfx} and deleted_at is null`;
      if (ex && !sameish(ex.name, a.name)) throw new HttpError(400, `Folder # ${folderLabel(k.no, k.sfx)} is ${ex.name}, not ${a.name}`);
      const f = ex || (await t`insert into mc_folders (folder_no, folder_sfx, name, created_by) values (${k.no}, ${k.sfx}, ${a.name}, ${user.display_name}) returning id, name`)[0];
      await t`update mc_apps set folder_id=${f.id}, name=${f.name}, updated_at=now(), updated_by=${user.display_name} where id=${a.id}`;
      out.moved++;
    }
    if (delApps.length) out.apps_deleted = (await t`delete from mc_apps where id in ${t(delApps)}`).count;
    if (del.length) {
      for (const c of ['mc_apps', 'mc_notes', 'mc_member_ids', 'mc_files']) await t`delete from ${t(c)} where folder_id in ${t(del)}`;
      out.folders_deleted = (await t`delete from mc_folders where id in ${t(del)}`).count;
    }
    // last step: 4-digit folders back to 3 digits (after the old folders are gone). Same person already on that number = merged into it.
    const fixOdd = Array.isArray(body.fix_odd) ? body.fix_odd : [];
    for (const r of fixOdd) {
      const [src] = await t`select * from mc_folders where id=${Number(r.id)} and deleted_at is null`; if (!src) continue;
      const k = folderKey(r.folder_no);
      if (k.no === src.folder_no && k.sfx === src.folder_sfx) continue;
      const [ex] = await t`select * from mc_folders where folder_no=${k.no} and folder_sfx=${k.sfx} and deleted_at is null and id<>${src.id}`;
      if (!ex) {
        await t`update mc_folders set folder_no=${k.no}, folder_sfx=${k.sfx}, legacy_db=false, updated_at=now(), updated_by=${user.display_name} where id=${src.id}`;
        out.renumbered++; continue;
      }
      if (!sameish(ex.name, src.name)) throw new HttpError(400, `Folder # ${folderLabel(k.no, k.sfx)} is ${ex.name}, not ${src.name} - type another number for ${src.folder_no}${src.folder_sfx}`);
      // merge: lines, notes, member IDs, files move into the 3-digit folder; its empty details are filled from the 4-digit one
      await t`delete from mc_notes s where s.folder_id=${src.id} and s.import_key is not null and exists (select 1 from mc_notes x where x.folder_id=${ex.id} and x.import_key=s.import_key)`;
      await t`delete from mc_files s where s.folder_id=${src.id} and exists (select 1 from mc_files x where x.folder_id=${ex.id} and x.file_name=s.file_name)`;
      for (const c of ['mc_apps', 'mc_notes', 'mc_member_ids', 'mc_files']) await t`update ${t(c)} set folder_id=${ex.id} where folder_id=${src.id}`;
      await t`update mc_apps set name=${ex.name} where folder_id=${ex.id} and deleted_at is null`;
      // v79: the encrypted values move as they are (a field is copied only when the kept folder has nothing there)
      await t`update mc_folders set phone=coalesce(phone, ${src.phone}),
          dob_enc = case when dob is null and dob_enc is null then ${src.dob_enc} else dob_enc end, dob = case when dob is null and dob_enc is null then ${src.dob}::date else dob end,
          medicare_no_enc = case when medicare_no is null and medicare_no_enc is null then ${src.medicare_no_enc} else medicare_no_enc end, medicare_no = case when medicare_no is null and medicare_no_enc is null then ${src.medicare_no} else medicare_no end,
          address_enc = case when address is null and address_enc is null then ${src.address_enc} else address_enc end, address = case when address is null and address_enc is null then ${src.address} else address end,
          email=coalesce(email, ${src.email}), city=coalesce(city, ${src.city}), state=coalesce(state, ${src.state}),
          zip=coalesce(zip, ${src.zip}), client_id=coalesce(client_id, ${src.client_id}), medi_cal=coalesce(medi_cal, ${src.medi_cal}),
          updated_at=now(), updated_by=${user.display_name} where id=${ex.id}`;
      await sealRows(t, 'mc_folders', [ex.id]);
      await t`delete from mc_folders where id=${src.id}`;
      out.merged++;
    }
    await audit(t, user, 'mc_cleanup', 'mc_folder', null, null, out);
    return out;
  });
}
