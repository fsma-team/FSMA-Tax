// Trang tab (delegated cases) and Resources (phone contacts).
import { db, s, isoDate, bool, HttpError, audit } from './core.mjs';
import { toBin, undoKeys } from './trash.mjs';
import * as ST from './storage.mjs';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';

// ---------- Trang ----------
// v81: real time - after every change a small signal goes to everyone's open Trang page (Supabase Realtime, the same team channel as Chat).
// The page then reloads the list once. No Netlify call is made by the pages while nothing changes.
async function live(user, id, what) {
  try { const m = await import('./chat.mjs'); await m.teamPing({ e: 'trang', id: String(id || ''), by: user.id, n: user.display_name, f: what || '' }); } catch (e) { console.error('trang ping', e.message); }
}
// a date that cannot be right (year 0002 ...) is refused
const trangDate = (v) => { const r = isoDate(v); if (r && Number(r.slice(0, 4)) < 2020) throw new HttpError(400, 'The year looks wrong - use 2026 or later'); return r; };
// Ghi chú entries: a blank line (or "- " at the start of a line) starts a new entry
function splitBullets(text) {
  const out = []; let fresh = true;
  for (const line of String(text || '').split('\n')) {
    if (!line.trim()) { fresh = true; continue; }
    if (fresh || /^\s*-\s/.test(line) || !out.length) out.push(line); else out[out.length - 1] += '\n' + line;
    fresh = false;
  }
  return out.filter((x) => x.trim());
}
// v86 Reminders page: the cases I sent to Trang - open ones + the ones Trang marked Done (tick) until I press "Remove from follow up".
// Admin can look at another person's list (?who=Name).
export async function myDelegates(user, url) {
  const sql = db();
  const who = user.role === 'admin' ? (s(url.searchParams.get('who'), 80) || user.display_name) : user.display_name;
  const uid = who === user.display_name ? user.id : (await sql`select public.pb_user_id(${who}) as id`)[0]?.id;
  const byName = sql`extensions.unaccent(lower(trim(d.from_name))) = extensions.unaccent(lower(trim(${who})))`;
  const mine = uid ? sql`(d.from_id = ${uid} or (d.from_id is null and ${byName}))` : byName;
  const rows = await sql`
    select d.id, d.task_date::text as task_date, d.client_no, d.carrier, d.call_client, d.todo, d.note, d.done, d.done_at, d.from_name, d.from_id, x.client_id, x.first_name, x.last_name
    from delegate d
    left join lateral (select p.client_id, p.first_name, p.last_name from persons p join clients c on c.id=p.client_id
                       where p.client_no = d.client_no and p.deleted_at is null and c.deleted_at is null limit 1) x on true
    where d.deleted_at is null and not d.sender_hidden and ${mine}
    order by d.done, d.task_date nulls last, d.id limit 300`;
  for (const r of rows) { r.last = (splitBullets(r.note)[0] || '').trim().replace(/^-\s*/, '') || null; delete r.note; }
  return { who, rows };
}
export async function unfollowDelegate(user, id) {
  const sql = db();
  const [d] = await sql`select id, from_id, from_name from delegate where id=${id} and deleted_at is null`;
  if (!d) throw new HttpError(404, 'Not found');
  const mine = d.from_id ? Number(d.from_id) === Number(user.id) : String(d.from_name || '').trim().toLowerCase() === String(user.display_name).trim().toLowerCase();
  if (!mine && user.role !== 'admin') throw new HttpError(403, 'Only the person who sent it (or an admin) can do this');
  await sql`update delegate set sender_hidden = true where id=${id}`;
  await audit(sql, user, 'update', 'delegate', id, null, { sender_hidden: true });
  return { ok: true };
}

export async function listDelegate(url) {
  const sql = db();
  const show = url.searchParams.get('show') || 'open';
  const from = s(url.searchParams.get('from'), 60);
  const result = s(url.searchParams.get('result'), 60);
  let cond = sql`d.deleted_at is null and d.done = ${show === 'done'}`;
  if (from) cond = sql`${cond} and lower(trim(d.from_name)) = lower(trim(${from}))`;
  if (result) cond = sql`${cond} and d.result = ${result}`;
  // search box: Client #, name of the client, carrier, From, Cần làm, Ghi chú, Free notes
  const q = s(url.searchParams.get('q'), 100);
  if (q) {
    const lq = '%' + q.toLowerCase().replace(/[%_\\]/g, '\\$&') + '%';
    cond = sql`${cond} and (d.client_no::text = ${q.replace(/\D/g, '') || '-'} or extensions.unaccent(lower(coalesce(d.todo,'') || ' ' || coalesce(d.note,'') || ' ' || coalesce(d.free_note,'') || ' ' || coalesce(d.carrier,'') || ' ' || coalesce(d.from_name,'') || ' ' || coalesce(d.result,''))) like extensions.unaccent(${lq})
      or exists (select 1 from persons p where p.client_no = d.client_no and p.deleted_at is null
        and extensions.unaccent(lower(coalesce(p.first_name,'') || ' ' || coalesce(p.last_name,''))) like extensions.unaccent(${lq})))`;
  }
  const rowsQ = sql`
    select d.*, x.client_id, x.first_name, x.last_name,
           (select count(*)::int from delegate_history h where h.delegate_id = d.id) as n_history
    from delegate d
    left join lateral (select p.client_id, p.first_name, p.last_name from persons p join clients c on c.id=p.client_id
                       where p.client_no = d.client_no and p.deleted_at is null and c.deleted_at is null limit 1) x on true
    where ${cond}
    order by ${show === 'done' ? sql`d.done_at desc` : url.searchParams.get('sort') === 'due' ? sql`d.task_date nulls last, d.id` : sql`coalesce(d.free_remind, d.task_date) nulls last, d.task_date nulls last, d.id`} limit 500`;
  const rows = await rowsQ;
  // Ghi chú: the 2 NEWEST entries (by when each entry first appeared in History; entries older than History: lower = newer)
  const withNote = rows.filter((r) => r.note).map((r) => r.id);
  if (withNote.length) {
    const hist = await sql`select delegate_id, value from delegate_history where field = 'note' and delegate_id in ${sql(withNote)} order by at, id`;
    const by = new Map(); for (const h of hist) (by.get(String(h.delegate_id)) || by.set(String(h.delegate_id), []).get(String(h.delegate_id))).push(h.value || '');
    for (const r of rows) {
      if (!r.note) continue;
      const entries = splitBullets(r.note); const vers = (by.get(String(r.id)) || []).map((v) => new Set(splitBullets(v).map((x) => x.trim())));
      const seen = (e) => { const k = e.trim(); const i = vers.findIndex((v) => v.has(k)); return i < 0 ? -1 : i; };
      // same History version: a date at the start ("- 10/26 …") decides; else in the first / old text the lower one is newer, in later versions the upper one
      const md = (e) => { const m = /^\s*-?\s*(\d{1,2})\/(\d{1,2})\b/.exec(e); return m ? Number(m[1]) * 100 + Number(m[2]) : null; };
      r.note_top = entries.map((e, pos) => ({ e, v: seen(e), pos, d: md(e) }))
        .sort((a, b) => b.v - a.v || (a.d !== null && b.d !== null && a.d !== b.d ? b.d - a.d : a.v <= 0 ? b.pos - a.pos : a.pos - b.pos)).slice(0, 2).map((x) => x.e);
    }
  }
  const [meta] = await sql`select
      (select count(*)::int from delegate where deleted_at is null and not done) as n,
      (select coalesce(json_agg(z.f order by z.f), '[]'::json) from (select distinct from_name as f from delegate where deleted_at is null and from_name is not null) z) as froms,
      (select row_to_json(s) from (select value, updated_at, updated_by from app_state where key = 'trang_status') s) as st`;
  return { rows, open: meta.n, froms: meta.froms || [], status: meta.st || { value: 'off' } };
}

// New case: From = the person logged in. Results / Ghi chú are filled by Trang later.
export async function addDelegate(user, body) {
  const sql = db();
  const f = {
    from_name: user.display_name, from_id: user.id, carrier: s(body.carrier, 60), call_client: bool(body.call_client),
    client_no: Number(String(body.client_no || '').replace(/\D/g, '')) || null,
    task_date: trangDate(body.task_date), todo: s(body.todo, 4000), created_by: user.display_name,
  };
  if (['backoffice', 'admin'].includes(user.role) && s(body.note, 4000)) {
    f.note = s(body.note, 4000);   // plain text: the date is in History
  }
  if (!f.client_no) throw new HttpError(400, 'Enter the Case (Client #)');
  if (!f.todo) throw new HttpError(400, 'Enter what needs to be done (Cần làm)');
  return sql.begin(async (t) => {
    const [r] = await t`insert into delegate ${t(f)} returning id`;
    await t`insert into delegate_history (delegate_id, field, value, by_name) values (${r.id}, 'todo', ${f.todo}, ${user.display_name})`;
    await audit(t, user, 'create', 'delegate', r.id, null, { client_no: f.client_no });
    return { id: r.id };
  }).then(async (out) => { await live(user, out.id, 'new'); return out; });
}

// body: {field:'todo'|'note', value} | {result} | {done} | {carrier, client_no, task_date}
export async function updateDelegate(user, id, body) {
  const sql = db();
  return sql.begin(async (t) => {
    const [d] = await t`select * from delegate where id=${id} and deleted_at is null for update`;
    if (!d) throw new HttpError(404, 'Not found');
    const upd = { updated_at: new Date(), updated_by: user.display_name };
    const trangSide = ['backoffice', 'admin'].includes(user.role);
    if ((body.field === 'note' || body.field === 'note_add') && !trangSide) throw new HttpError(403, 'Only Trang can write Ghi chú');
    if (body.field === 'todo' && user.role === 'backoffice') throw new HttpError(403, 'Cần làm is written by the agent');
    if (body.field === 'note_add') {
      // new Ghi chú goes on top as plain text (no date added: the date + who are in History); a blank line separates entries
      const txt = s(body.value, 4000);
      if (!txt) throw new HttpError(400, 'Write something first');
      body = { field: 'note', value: txt + (d.note ? '\n\n' + d.note : '') };
    }
    // v81: somebody else changed this box while it was open here -> ask (nothing is lost)
    const baseCol = { todo: 'todo', note: 'note', free: 'free_note' }[body.field];
    if (baseCol && 'base' in body && (d[baseCol] || '').trim() !== String(body.base ?? '').trim()) {
      const by = body.field === 'free' ? d.free_note_by : d[body.field + '_edited_by'];
      throw new HttpError(409, `${by || 'Somebody'} changed this box while you were writing.`, { conflict: true, current: d[baseCol] || '', by: by || '' });
    }
    if (body.field === 'todo' || body.field === 'note') {
      const v = s(body.value, 8000);
      if ((v || '') === (d[body.field] || '')) return { ok: true };
      upd[body.field] = v;
      upd[body.field + '_edited_at'] = new Date();
      upd[body.field + '_edited_by'] = user.display_name;
      await t`insert into delegate_history (delegate_id, field, value, by_name) values (${id}, ${body.field}, ${v}, ${user.display_name})`;
    }
    if (body.field === 'free') {
      // Free notes: Trang's own scratch notes + optional "Nhắc" date (no history)
      if (!trangSide) throw new HttpError(403, 'Only Trang can write Free notes');
      upd.free_note = s(body.value, 8000);
      upd.free_remind = trangDate(body.free_remind);
      upd.free_note_at = new Date(); upd.free_note_by = user.display_name;
    }
    if ('result' in body) upd.result = s(body.result, 60);
    if ('done' in body) {
      if (!['backoffice', 'admin'].includes(user.role)) throw new HttpError(403, 'Only Trang (back office) can mark a case done');
      upd.done = bool(body.done); upd.done_at = upd.done ? new Date() : null;
    }
    if ('carrier' in body) upd.carrier = s(body.carrier, 60);
    if ('call_client' in body) upd.call_client = bool(body.call_client);
    if ('client_no' in body) upd.client_no = Number(String(body.client_no || '').replace(/\D/g, '')) || null;
    if ('task_date' in body) upd.task_date = trangDate(body.task_date);
    // every change of Case #, Carrier, Date, Process, Done and Free notes goes into History as "old → new"
    const changes = {};
    const v = (x) => (x === null || x === undefined || x === '' ? '' : String(x));
    for (const f of ['client_no', 'carrier', 'call_client', 'task_date', 'result', 'done', 'free_note', 'free_remind']) {
      if (!(f in upd)) continue;
      const before = f === 'done' ? (d.done ? 'Done' : 'Open') : f === 'call_client' ? (d.call_client ? 'Gọi khách' : 'Không') : v(d[f]);
      const after = f === 'done' ? (upd.done ? 'Done' : 'Open') : f === 'call_client' ? (upd.call_client ? 'Gọi khách' : 'Không') : v(upd[f]);
      if (before === after) continue;
      changes[f] = { from: before, to: after };
      await t`insert into delegate_history (delegate_id, field, value, by_name) values (${id}, ${f}, ${`${before || '—'} → ${after || '—'}`}, ${user.display_name})`;
    }
    await t`update delegate set ${t(upd)} where id=${id}`;
    await audit(t, user, 'update', 'delegate', id, null, { fields: Object.keys(upd).filter((k) => !k.startsWith('updated')), changes });
    return { ok: true, _f: body.field || Object.keys(body).find((k) => ['done', 'carrier', 'call_client', 'client_no', 'task_date', 'result'].includes(k)) || '' };
  }).then(async (out) => { if ('_f' in out) { await live(user, id, out._f); delete out._f; } return out; });
}

export async function delegateHistory(id) {
  return db()`select field, value, at, by_name from delegate_history where delegate_id=${id} order by at desc, id desc`;
}

export async function deleteDelegate(user, id, body = {}) {
  const sql = db();
  const reason = s(body.reason, 300);
  if (user.role !== 'backoffice' && !reason) throw new HttpError(400, 'Choose a reason');
  await sql`update delegate set deleted_at=now(), deleted_by=${user.display_name}, delete_reason=${reason} where id=${id}`;
  await audit(sql, user, 'delete', 'delegate', id, null, { reason });
  await live(user, id, 'delete');
  return { ok: true, undo: undoKeys('delegate', [id]) };
}

// ---------- Contacts ----------
export async function listContacts(user) {
  const sql = db();
  const admin = user.role === 'admin';
  return sql`select id, section, name, license, phone, phone2, info, tips, admin_only, sort from contacts
             where ${admin ? sql`true` : sql`not admin_only`} order by sort, id`;
}

const C_FIELDS = (b) => ({
  section: s(b.section, 80) || 'OBM / Life / IRA / Tax', name: s(b.name, 150), license: s(b.license, 1000),
  phone: s(b.phone, 1000), phone2: s(b.phone2, 1000), info: s(b.info, 4000), tips: s(b.tips, 8000), admin_only: bool(b.admin_only),
});

export async function saveContact(user, id, body) {
  const sql = db();
  const f = C_FIELDS(body);
  if (!f.name) throw new HttpError(400, 'Enter a name');
  if (id) await sql`update contacts set ${sql({ ...f, updated_at: new Date(), updated_by: user.display_name })} where id=${id}`;
  else {
    const [{ n }] = await sql`select coalesce(max(sort),0)+1 as n from contacts`;
    const [r] = await sql`insert into contacts ${sql({ ...f, sort: n, updated_by: user.display_name })} returning id`;
    id = r.id;
  }
  await audit(sql, user, 'save', 'contact', id, null, { name: f.name });
  return { id };
}

export async function deleteContact(user, id) {
  const sql = db();
  return sql.begin(async (t) => {
    const [r] = await t`select name, section from contacts where id=${id}`;
    if (!r) throw new HttpError(404, 'Not found');
    return toBin(t, user, { section: 'resources', kind: 'Phone contact', label: `${r.section}: ${r.name}`, table: 'contacts', id });
  });
}
// admin drags a row: new order for everyone
export async function orderContacts(user, body) {
  const ids = (Array.isArray(body.ids) ? body.ids : []).map(Number).filter(Number.isInteger).slice(0, 2000);
  await db().begin(async (t) => { for (let k = 0; k < ids.length; k++) await t`update contacts set sort=${k + 1} where id=${ids[k]}`; });
  await audit(db(), user, 'order', 'contact', null, null, { n: ids.length });
  return { ok: true };
}

// ---------- Resources tables (Fees, OBM / Medi-Cal Notes) ----------
const TABS = ['fees', 'notes'];
export async function listResRows(user, tab) {
  if (!TABS.includes(tab)) throw new HttpError(400, 'Unknown tab');
  const admin = user.role === 'admin';
  return db()`select id, section, sec_sort, sort, is_header, cells, admin_only from res_rows
              where tab=${tab} and ${admin ? db()`true` : db()`not admin_only`} order by sec_sort, section, sort, id`;
}
export async function saveResRow(user, id, body) {
  const sql = db();
  const cells = (Array.isArray(body.cells) ? body.cells : []).slice(0, 15).map((c) => String(c ?? '').slice(0, 4000));
  while (cells.length && !cells[cells.length - 1].trim()) cells.pop();
  const f = { cells, is_header: bool(body.is_header), admin_only: bool(body.admin_only), updated_at: new Date(), updated_by: user.display_name };
  if (id) { await sql`update res_rows set ${sql(f)} where id=${id}`; }
  else {
    const tab = TABS.includes(body.tab) ? body.tab : null; const section = s(body.section, 150);
    if (!tab || !section) throw new HttpError(400, 'Missing section');
    const [{ ss, n }] = await sql`select coalesce((select max(sec_sort) from res_rows where tab=${tab} and section=${section}),
      (select coalesce(max(sec_sort),0)+1 from res_rows where tab=${tab})) as ss,
      coalesce((select max(sort) from res_rows where tab=${tab} and section=${section}),0)+1 as n`;
    const [r] = await sql`insert into res_rows ${sql({ ...f, tab, section, sec_sort: ss, sort: n })} returning id`;
    id = r.id;
  }
  await audit(sql, user, 'save', 'resource', id, null, null);
  return { id };
}
export async function deleteResRow(user, id) {
  return db().begin(async (t) => {
    const [r] = await t`select tab, section, cells from res_rows where id=${id}`;
    if (!r) throw new HttpError(404, 'Not found');
    return toBin(t, user, { section: 'resources', kind: r.tab === 'fees' ? 'Fee row' : 'Resources row', label: `${r.section}: ${(r.cells || []).filter(Boolean).join(' | ')}`, table: 'res_rows', id });
  });
}
export async function renameSection(user, body) {
  const tab = TABS.includes(body.tab) ? body.tab : null;
  const from = s(body.from, 150), to = s(body.to, 150);
  if (!tab || !from || !to) throw new HttpError(400, 'Missing name');
  await db()`update res_rows set section=${to} where tab=${tab} and section=${from}`;
  return { ok: true };
}

// ---------- Files ----------
// v79: files go to Supabase Storage (private bucket "files", up to 25 MB): the browser uploads straight there.
// Without Storage set up they stay in the database as before (max 4 MB).
// HTML tools open in a SANDBOX: their code runs, but cannot use the Pub Club login or read Pub Club data.
const MAX_FILE = 4 * 1024 * 1024;
const MAX_STORAGE = 25 * 1024 * 1024;
const BUCKET = 'files';
const SANDBOX = "sandbox allow-scripts allow-forms allow-popups allow-popups-to-escape-sandbox allow-modals allow-downloads";
export async function listFiles(user) {
  const admin = user.role === 'admin';
  return db()`select id, folder, name, mime, size, url, admin_only, uploaded_by, uploaded_at from files
              where deleted_at is null and not pending and ${admin ? db()`true` : db()`not admin_only`} order by (folder <> 'Tools'), folder, lower(name)`;
}
export async function uploadFile(user, body) {
  const name = s(body.name, 200);
  if (!name) throw new HttpError(400, 'Choose a file');
  const sql = db();
  const base = { folder: s(body.folder, 80) || 'General', name, mime: s(body.mime, 120) || 'application/octet-stream',
    admin_only: user.role === 'admin' && bool(body.admin_only), uploaded_by: user.display_name, trusted: user.role === 'admin' };
  // 1) Storage: make the row (pending) + a link the browser PUTs the file to; POST /files/:id/done ends it
  if (!body.data && ST.SB()) {
    const size = Number(body.size) || 0;
    if (size <= 0) throw new HttpError(400, 'Choose a file');
    if (size > MAX_STORAGE) throw new HttpError(400, 'File is too big (max 25 MB)');
    const objPath = `${crypto.randomBytes(9).toString('base64url')}/${name.replace(/[^\w.\- ]+/g, '_').slice(0, 120) || 'file'}`;
    const [r] = await sql`insert into files ${sql({ ...base, size, path: objPath, pending: true })} returning id`;
    try { return { id: r.id, upload: await ST.signUpload(BUCKET, objPath) }; }
    catch (e) { await sql`delete from files where id=${r.id}`; throw new HttpError(502, 'Supabase Storage error (' + String(e.message).slice(0, 120) + '). See /api/health'); }
  }
  // 2) no Storage: the file itself comes in the request (max 4 MB)
  if (!body.data) return { inline: true, max: MAX_FILE };
  const buf = Buffer.from(String(body.data), 'base64');
  if (buf.length > MAX_FILE) throw new HttpError(400, 'File is too big (max 4 MB without Supabase Storage)');
  const [r] = await sql`insert into files ${sql({ ...base, size: buf.length, data: buf })} returning id`;
  await audit(sql, user, 'upload', 'file', r.id, null, { name });
  return { id: r.id };
}
export async function uploadDone(user, id) {
  const sql = db();
  const [f] = await sql`select id, name, path, size from files where id=${id} and pending`;
  if (!f) throw new HttpError(404, 'File not found');
  const size = await ST.objectSize(BUCKET, f.path).catch(() => null);
  if (size === null) { await sql`delete from files where id=${id}`; throw new HttpError(400, 'The upload did not finish - please try again'); }
  await sql`update files set pending=false, size=${size || f.size}, uploaded_at=now() where id=${id}`;
  await audit(sql, user, 'upload', 'file', id, null, { name: f.name, storage: true });
  return { ok: true };
}
export async function addLink(user, body) {
  const name = s(body.name, 200); const url = s(body.url, 2000);
  if (!name) throw new HttpError(400, 'Enter a name');
  if (!/^https:\/\/[^\s]+$/i.test(url || '')) throw new HttpError(400, 'The link must start with https://');
  const sql = db();
  const [r] = await sql`insert into files ${sql({ folder: s(body.folder, 80) || 'Files', name, url, admin_only: bool(body.admin_only), uploaded_by: user.display_name, trusted: true })} returning id`;
  await audit(sql, user, 'add link', 'file', r.id, null, { name });
  return { id: r.id };
}
export async function downloadFile(user, id) {
  const [f] = await db()`select name, mime, data, path, url, admin_only, trusted from files where id=${id} and deleted_at is null and not pending`;
  if (!f || (!f.data && !f.path) || (f.admin_only && user.role !== 'admin')) throw new HttpError(404, 'File not found');
  // decide by the file name, not the type the browser sent
  const isHtml = /\.html?$/i.test(f.name);
  const ext = (f.name.match(/\.([a-z0-9]+)$/i)?.[1] || '').toLowerCase();
  // Only these open in the browser. Everything else (svg, xml, js, …) always downloads.
  const SAFE = { pdf: 'application/pdf', png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg', gif: 'image/gif', webp: 'image/webp', txt: 'text/plain; charset=utf-8' };
  const trustedHtml = isHtml && !!f.trusted;            // HTML tools open only when an admin added them
  const inline = trustedHtml || (!isHtml && !!SAFE[ext]);
  // Storage: anything but an HTML tool = a short link to Storage (another web address, so nothing there can touch Pub Club)
  if (f.path && !trustedHtml) {
    const link = await ST.signDownload(BUCKET, f.path, 120, inline ? null : f.name);
    return new Response(null, { status: 302, headers: { location: link, 'cache-control': 'no-store' } });
  }
  const data = f.data || await ST.getObject(BUCKET, f.path);
  const type = trustedHtml ? 'text/html; charset=utf-8' : inline ? SAFE[ext] : 'application/octet-stream';
  const headers = {
    'content-type': type, 'cache-control': 'no-store',
    'content-disposition': `${inline ? 'inline' : 'attachment'}; filename*=UTF-8''${encodeURIComponent(f.name)}`,
    'x-content-type-options': 'nosniff',
    // v79: every file opens in a sandbox (HTML tools: their scripts run, but in a separate "origin" without the Pub Club login)
    'content-security-policy': trustedHtml ? SANDBOX : 'sandbox',
    'referrer-policy': 'no-referrer',
  };
  return new Response(data, { headers });
}
export async function deleteFile(user, id) {
  await db()`update files set deleted_at=now(), deleted_by=${user.display_name} where id=${id}`;
  await audit(db(), user, 'delete', 'file', id, null, null);
  return { ok: true, undo: undoKeys('files', [id]) };
}
export const filesHealth = () => ST.bucketHealth(BUCKET);
// Settings > Security: move the files kept in the database into Storage (a few per click, the page repeats until done)
export async function filesState() {
  const [r] = await db()`select count(*) filter (where data is not null and path is null)::int as in_db, count(*) filter (where path is not null)::int as in_storage from files`;
  return { ...r, storage: !!ST.SB() };
}
export async function filesMigrate(user) {
  if (!ST.SB()) throw new HttpError(400, 'Supabase Storage is not set up (SUPABASE_URL / SUPABASE_SERVICE_KEY)');
  const sql = db(); const t0 = Date.now(); let moved = 0;
  while (Date.now() - t0 < 6000) {
    const [f] = await sql`select id, name, mime, data from files where data is not null and path is null order by id limit 1`;
    if (!f) break;
    const objPath = `${crypto.randomBytes(9).toString('base64url')}/${f.name.replace(/[^\w.\- ]+/g, '_').slice(0, 120) || 'file'}`;
    await ST.putObject(BUCKET, objPath, f.data, f.mime || 'application/octet-stream');
    await sql`update files set path=${objPath}, data=null where id=${f.id}`;
    moved++;
  }
  if (moved) await audit(sql, user, 'files_to_storage', 'file', null, null, { moved });
  return { moved, ...(await filesState()) };
}
// uploads that never finished (closed tab ...): removed after a day
export async function filesCleanup() {
  const sql = db();
  const old = await sql`delete from files where pending and uploaded_at < now() - interval '1 day' returning path`;
  await ST.removeObjects(BUCKET, old.map((r) => r.path));
  return old.length;
}

// Adds the starter Tools & Docs (bundled in netlify/seed-docs) that are not in the list yet.
export async function seedFiles(user) {
  const dirs = [path.resolve('netlify/seed-docs'), path.join(process.env.LAMBDA_TASK_ROOT || '/var/task', 'netlify/seed-docs')];
  try { dirs.push(new URL('../seed-docs/', import.meta.url).pathname, new URL('../../netlify/seed-docs/', import.meta.url).pathname); } catch {}
  const dir = dirs.find((d) => { try { return fs.statSync(d).isDirectory(); } catch { return false; } });
  if (!dir) throw new HttpError(500, 'Starter files were not found on the server - please upload them by hand');
  const sql = db();
  let added = 0;
  for (const file of fs.readdirSync(dir).sort()) {
    const m = file.match(/^(\d)\.\s*(.+?)\.html?$/i);
    const name = (m ? m[2] : file.replace(/\.html?$/i, '')) + '.html';
    const folder = /^(Tax Tools|Email Maker - OBM)\.html$/i.test(name) ? 'Tools' : 'Files';
    const [have] = await sql`select 1 from files where name=${name} and folder=${folder} and deleted_at is null`;
    if (have) continue;
    const buf = fs.readFileSync(path.join(dir, file));
    await sql`insert into files ${sql({ folder, name, mime: 'text/html', size: buf.length, data: buf, uploaded_by: user.display_name, trusted: true })}`;
    added++;
  }
  await audit(sql, user, 'seed', 'file', null, null, { added });
  return { added };
}

// ---------- Trang: Online / Offline (only Trang = back office changes it) ----------
export async function setTrangStatus(user, body) {
  if (user.role !== 'backoffice') throw new HttpError(403, 'Only Trang can change the status');
  const v = body.value === 'on' ? 'on' : 'off';
  const sql = db();
  const [old] = await sql`select value from app_state where key = 'trang_status'`;
  const [r] = await sql`insert into app_state (key, value, updated_at, updated_by) values ('trang_status', ${v}, now(), ${user.display_name})
    on conflict (key) do update set value = excluded.value, updated_at = now(), updated_by = excluded.updated_by returning value, updated_at, updated_by`;
  await audit(sql, user, 'update', 'trang_status', null, null, { value: v });
  // v47: her Chat follows (Offline = grey face) and everyone gets a notice
  if ((old?.value || 'off') !== v) {
    const { presenceNotice } = await import('./chat.mjs');
    await presenceNotice(user, v === 'on').catch((e) => console.error('presence notice', e));
  }
  return r;
}

// ---------- Trang: her own Contacts (Trang + admin edit) ----------
const TC = (b) => ({ grp: s(b.grp, 60) || 'Carriers', name: s(b.name, 150), phone: s(b.phone, 200), extra: s(b.extra, 500) });
export async function listTrangContacts() {
  return db()`select id, grp, name, phone, extra, sort from trang_contacts order by sort, id`;
}
export async function saveTrangContact(user, id, body) {
  const f = TC(body || {});
  if (!f.name) throw new HttpError(400, 'Enter a name');
  const sql = db();
  if (id) {
    const [r] = await sql`update trang_contacts set ${sql({ ...f, updated_at: new Date(), updated_by: user.display_name })} where id=${id} returning id`;
    if (!r) throw new HttpError(404, 'Not found');
    await audit(sql, user, 'update', 'trang_contact', id, null, { name: f.name });
    return { id };
  }
  const [{ mx }] = await sql`select coalesce(max(sort), 0) as mx from trang_contacts`;
  const [r] = await sql`insert into trang_contacts ${sql({ ...f, sort: Number(mx) + 1, updated_by: user.display_name })} returning id`;
  await audit(sql, user, 'create', 'trang_contact', r.id, null, { name: f.name });
  return { id: r.id };
}
export async function deleteTrangContact(user, id) {
  const sql = db();
  return sql.begin(async (t) => {
    const [r] = await t`select name from trang_contacts where id=${id}`;
    if (!r) throw new HttpError(404, 'Not found');
    return toBin(t, user, { section: 'trang', kind: 'Trang contact', label: r.name, table: 'trang_contacts', id });
  });
}
export async function orderTrangContacts(user, body) {
  const ids = (Array.isArray(body.ids) ? body.ids : []).map(Number).filter(Number.isInteger).slice(0, 500);
  const sql = db();
  await sql.begin(async (t) => { for (let k = 0; k < ids.length; k++) await t`update trang_contacts set sort=${k + 1} where id=${ids[k]}`; });
  return { ok: true };
}
