// Trash for everything. Two kinds of deleted things:
//  - tables with deleted_at (clients, notes, folders ...): the row stays, deleted_at is set
//  - everything else (reminders, fees rows, contacts, Keep, Plannings ...): the row is copied into trash_bin, then removed
// Both show in Settings > Trash, can be restored to where they were, and are removed for good after 100 days.
import { db, dec, s, HttpError, audit } from './core.mjs';
import { removeObjects } from './storage.mjs';

export const KEEP_DAYS = 100;

export const SECTIONS = {
  obm: 'OBM', medicare: 'Medicare', trust: 'Trust & ITIN', life: 'Life & IRA', trang: 'Trang', keep: 'Keep',
  plannings: 'Taxes', verif: 'Verifications', resources: 'Resources', other: 'Other',
};

// ---------- put a hard-deleted row into the bin ----------
// children: [{ table, col }] rows of other tables that point to this row and are removed with it (restored too)
export async function toBin(t, user, { section, kind, label, table, id, children = [] }) {
  const [row] = await t`select to_jsonb(x) as j from ${t(table)} x where id = ${id}`;
  if (!row) throw new HttpError(404, 'Not found');
  const kids = [];
  for (const c of children) {
    const rows = await t`select to_jsonb(x) as j from ${t(c.table)} x where ${t(c.col)} = ${id}`;
    if (rows.length) kids.push({ table: c.table, rows: rows.map((r) => r.j) });
    await t`delete from ${t(c.table)} where ${t(c.col)} = ${id}`;
  }
  await t`delete from ${t(table)} where id = ${id}`;
  const [b] = await t`insert into trash_bin (section, kind, label, src_table, src_id, row_data, children, deleted_by, deleted_by_id)
    values (${section}, ${kind}, ${s(label, 300)}, ${table}, ${id}, ${t.json(row.j)}, ${kids.length ? t.json(kids) : null}, ${user.display_name}, ${user.id ?? null}) returning id`;
  await audit(t, user, 'delete', table, id, null, { trash: b.id, label: s(label, 120) });
  return { ok: true, trash: b.id, undo: [`bin:${b.id}`] };
}
// v79: what a delete answers so the page can show "Undo" for a few seconds (see /api/undo)
export const undoKeys = (table, ids) => (ids || []).map((id) => `${table}:${id}`);

// ---------- tables with deleted_at ----------
const nm = (r) => [r.first_name, r.middle_name, r.last_name].filter(Boolean).join(' ');
const snip = (enc) => { const t = dec(enc).replace(/\s+/g, ' ').trim(); return t.length > 90 ? t.slice(0, 90) + '…' : t; };
const SOFT = {
  clients: { section: 'obm', kind: 'Client', q: (x) => x`select c.id, c.deleted_at, c.deleted_by, c.client_no, p.first_name, p.middle_name, p.last_name
      from clients c left join lateral (select * from persons pp where pp.client_id=c.id order by pp.is_primary desc, pp.id limit 1) p on true where c.deleted_at is not null`,
    label: (r) => `#${r.client_no} ${nm(r)}`, link: (r) => `#/client/${r.id}` },
  persons: { section: 'obm', kind: 'Person', q: (x) => x`select x.id, x.deleted_at, x.deleted_by, x.first_name, x.middle_name, x.last_name, x.relationship, c.client_no, c.id as client_id, (c.deleted_at is not null) as client_deleted
      from persons x join clients c on c.id=x.client_id where x.deleted_at is not null`,
    label: (r) => `${nm(r)}${r.relationship ? ` (${r.relationship})` : ''} - household #${r.client_no}${r.client_deleted ? ' (client deleted: restore it first)' : ''}`, link: (r) => `#/client/${r.client_id}` },
  policies: { section: 'obm', kind: 'Policy', q: (x) => x`select y.id, y.deleted_at, y.deleted_by, y.kind, y.case_no, y.carrier, c.client_no, c.id as client_id
      from policies y join clients c on c.id=y.client_id where y.deleted_at is not null`,
    label: (r) => `#${r.client_no} ${[r.kind, r.carrier, r.case_no].filter(Boolean).join(' · ')}`, link: (r) => `#/client/${r.client_id}` },
  notes: { section: 'obm', kind: 'Note', q: (x) => x`select n.id, n.deleted_at, n.deleted_by, n.body_enc, n.created_by, n.created_at, c.client_no, c.id as client_id
      from notes n join clients c on c.id=n.client_id where n.deleted_at is not null`,
    label: (r) => `#${r.client_no} - ${r.created_by || ''}: ${snip(r.body_enc)}`, link: (r) => `#/client/${r.client_id}` },
  member_ids: { section: 'obm', kind: 'Member ID', q: (x) => x`select m.id, m.deleted_at, m.deleted_by, m.member_id, m.carrier, c.client_no, c.id as client_id
      from member_ids m join clients c on c.id=m.client_id where m.deleted_at is not null`,
    label: (r) => `#${r.client_no} ${r.member_id} ${r.carrier || ''}`, link: (r) => `#/client/${r.client_id}` },
  mc_folders: { section: 'medicare', kind: 'Folder', q: (x) => x`select id, deleted_at, deleted_by, folder_no, folder_sfx, name from mc_folders where deleted_at is not null`,
    label: (r) => `Folder # ${r.folder_no}${r.folder_sfx || ''} ${r.name || ''}` },
  mc_apps: { section: 'medicare', kind: 'Application', q: (x) => x`select a.id, a.deleted_at, a.deleted_by, a.app_date, a.carrier, a.plan, f.folder_no, f.folder_sfx, f.name
      from mc_apps a join mc_folders f on f.id=a.folder_id where a.deleted_at is not null`,
    label: (r) => `Folder # ${r.folder_no}${r.folder_sfx || ''} ${r.name || ''} - ${r.app_date} ${[r.carrier, r.plan].filter(Boolean).join(' · ')}`, link: (r) => `#/medicare/folder/${r.folder_no}${r.folder_sfx || ''}` },
  mc_notes: { section: 'medicare', kind: 'Note', q: (x) => x`select n.id, n.deleted_at, n.deleted_by, n.body_enc, n.created_by, f.folder_no, f.folder_sfx, f.name
      from mc_notes n join mc_folders f on f.id=n.folder_id where n.deleted_at is not null`,
    label: (r) => `Folder # ${r.folder_no}${r.folder_sfx || ''} - ${r.created_by || ''}: ${snip(r.body_enc)}`, link: (r) => `#/medicare/folder/${r.folder_no}${r.folder_sfx || ''}` },
  mc_member_ids: { section: 'medicare', kind: 'Member ID', q: (x) => x`select m.id, m.deleted_at, m.deleted_by, m.member_id, m.carrier, f.folder_no, f.folder_sfx
      from mc_member_ids m join mc_folders f on f.id=m.folder_id where m.deleted_at is not null`,
    label: (r) => `Folder # ${r.folder_no}${r.folder_sfx || ''} ${r.member_id} ${r.carrier || ''}`, link: (r) => `#/medicare/folder/${r.folder_no}${r.folder_sfx || ''}` },
  trusts: { section: 'trust', kind: 'Living Trust', q: (x) => x`select id, deleted_at, deleted_by, trust_date, name from trusts where deleted_at is not null`, label: (r) => `${r.trust_date} ${r.name}` },
  itins: { section: 'trust', kind: 'ITIN', q: (x) => x`select id, deleted_at, deleted_by, mailed, applicant from itins where deleted_at is not null`, label: (r) => `${r.mailed || ''} ${r.applicant}` },
  trackings: { section: 'trust', kind: 'Tracking', q: (x) => x`select id, deleted_at, deleted_by, mailed, tracking, for_text from trackings where deleted_at is not null`, label: (r) => `${r.mailed} ${r.tracking} ${r.for_text || ''}` },
  la_policies: { section: 'life', kind: 'Life & IRA', q: (x) => x`select id, deleted_at, deleted_by, pol_date, client_name, carrier from la_policies where deleted_at is not null`, label: (r) => `${r.pol_date} ${r.client_name} ${r.carrier || ''}` },
  delegate: { section: 'trang', kind: 'Trang case', q: (x) => x`select id, deleted_at, deleted_by, task_date, client_no, todo, delete_reason from delegate where deleted_at is not null`,
    label: (r) => `${r.task_date || ''} #${r.client_no || ''} ${String(r.todo || '').slice(0, 80)}${r.delete_reason ? ` (reason: ${r.delete_reason})` : ''}` },
  files: { section: 'resources', kind: 'File', q: (x) => x`select id, deleted_at, deleted_by, folder, name from files where deleted_at is not null`, label: (r) => `${r.folder || ''} / ${r.name}` },
};

const purgeOn = (d) => new Date(new Date(d).getTime() + KEEP_DAYS * 86400000).toISOString();

export async function trashList(url) {
  const sql = db();
  await autoPurge().catch((e) => console.error('purge', e));
  const sec = url.searchParams.get('section') || 'all';
  const q = (url.searchParams.get('q') || '').trim().toLowerCase();
  const by = (url.searchParams.get('by') || '').trim().toLowerCase();
  const items = [];
  for (const [table, d] of Object.entries(SOFT)) {
    if (sec !== 'all' && d.section !== sec) continue;
    const rows = await d.q(sql);
    for (const r of rows) items.push({ key: `${table}:${r.id}`, section: d.section, kind: d.kind, label: d.label(r), link: d.link ? d.link(r) : null, deleted_at: r.deleted_at, deleted_by: r.deleted_by, blocked: r.client_deleted || false });
  }
  const bin = sec === 'all' ? await sql`select id, section, kind, label, deleted_at, deleted_by from trash_bin order by deleted_at desc limit 2000`
    : await sql`select id, section, kind, label, deleted_at, deleted_by from trash_bin where section=${sec} order by deleted_at desc limit 2000`;
  for (const r of bin) items.push({ key: `bin:${r.id}`, section: r.section, kind: r.kind, label: r.label, deleted_at: r.deleted_at, deleted_by: r.deleted_by });
  const people = [...new Set(items.map((x) => x.deleted_by).filter(Boolean))].sort();
  let out = items;
  if (by) out = out.filter((x) => String(x.deleted_by || '').toLowerCase() === by);
  if (q) out = out.filter((x) => `${x.kind} ${x.label} ${x.deleted_by}`.toLowerCase().includes(q));
  out.sort((a, b) => new Date(b.deleted_at) - new Date(a.deleted_at));
  const counts = {}; for (const x of items) counts[x.section] = (counts[x.section] || 0) + 1;
  return { rows: out.slice(0, 1000).map((x) => ({ ...x, purge_on: purgeOn(x.deleted_at) })), total: out.length, people, counts, keep_days: KEEP_DAYS };
}

const parseKeys = (body) => (Array.isArray(body.items) ? body.items : []).slice(0, 1000).map((k) => {
  const m = /^([a-z_]+):(\d+)$/.exec(String(k)); if (!m) throw new HttpError(400, 'Bad item');
  if (m[1] !== 'bin' && !SOFT[m[1]]) throw new HttpError(400, 'Bad item');
  return { table: m[1], id: Number(m[2]) };
});

// restore: needs restorePersons from admin.mjs (household rules), passed in to avoid an import loop
export async function trashRestore(user, body, restorePersons) {
  const keys = parseKeys(body);
  if (!keys.length) throw new HttpError(400, 'Nothing selected');
  const sql = db();
  let restored = 0; const skipped = [];
  const persons = keys.filter((k) => k.table === 'persons').map((k) => k.id);
  if (persons.length) { const r = await restorePersons(user, persons); restored += r.restored; skipped.push(...r.skipped); }
  for (const k of keys) {
    if (k.table === 'persons') continue;
    try {
      await sql.begin(async (t) => {
        if (k.table === 'bin') {
          const [b] = await t`select * from trash_bin where id=${k.id} for update`;
          if (!b) return;
          await t`insert into ${t(b.src_table)} select * from jsonb_populate_record(null::${t(b.src_table)}, ${t.json(b.row_data)})`;
          for (const c of b.children || []) for (const row of c.rows) await t`insert into ${t(c.table)} select * from jsonb_populate_record(null::${t(c.table)}, ${t.json(row)})`;
          await t`delete from trash_bin where id=${k.id}`;
          await audit(t, user, 'restore', b.src_table, b.src_id, null, { label: b.label });
        } else {
          const r = await t`update ${t(k.table)} set deleted_at=null, deleted_by=null where id=${k.id} and deleted_at is not null returning id`;
          if (!r.length) return;
          await audit(t, user, 'restore', k.table, k.id, k.table === 'clients' ? k.id : null, null);
        }
        restored++;
      });
    } catch (e) {
      const msg = String(e.message || e);
      skipped.push(`${k.table === 'bin' ? 'item' : k.table} ${k.id}: ${/unique|duplicate/i.test(msg) ? 'the same number / name is already used by another record' : /foreign key|violates/i.test(msg) ? 'what it belonged to is deleted - restore that first' : 'could not restore'}`);
    }
  }
  return { restored, skipped };
}

// ---------- v79: Undo right after a delete (any user, own deletes, a few minutes) ----------
const UNDO_MIN = 10;
export async function undoRecent(user, body, restorePersons) {
  const keys = parseKeys(body);
  if (!keys.length) throw new HttpError(400, 'Nothing to undo');
  const sql = db();
  const ok = [];
  for (const k of keys) {
    const [r] = k.table === 'bin'
      ? await sql`select deleted_by, deleted_by_id, deleted_at from trash_bin where id=${k.id}`
      : await sql`select deleted_by, deleted_at from ${sql(k.table)} where id=${k.id} and deleted_at is not null`;
    if (!r) continue;
    const mine = r.deleted_by_id ? Number(r.deleted_by_id) === Number(user.id) : String(r.deleted_by || '').trim().toLowerCase() === String(user.display_name || '').trim().toLowerCase();
    const fresh = new Date(r.deleted_at).getTime() > Date.now() - UNDO_MIN * 60000;
    if (user.role === 'admin' || (mine && fresh)) ok.push(`${k.table}:${k.id}`);   // admin: anything, any time
  }
  if (!ok.length) throw new HttpError(400, 'Too late to undo here - an admin can restore it from Settings > Trash');
  return trashRestore(user, { items: ok }, restorePersons);
}

// ---------- remove for good ----------
// rows that point to a removed row are removed too (notes of a client, applications of a folder ...)
async function hardDelete(t, table, ids) {
  if (!ids.length) return 0;
  const del = async (q) => (await q).count;
  if (table === 'clients') {
    await t`update mc_folders set client_id=null where client_id in ${t(ids)}`;
    await del(t`delete from reminders where client_id in ${t(ids)}`);
    await del(t`delete from member_ids where client_id in ${t(ids)}`);
    await del(t`delete from notes where client_id in ${t(ids)}`);
    await del(t`delete from policies where client_id in ${t(ids)}`);
    await del(t`delete from relations where client_id in ${t(ids)}`);
    await del(t`delete from persons where client_id in ${t(ids)}`);
  } else if (table === 'persons') await del(t`delete from member_ids where person_id in ${t(ids)}`);
  else if (table === 'mc_folders') {
    for (const c of ['mc_apps', 'mc_notes', 'mc_member_ids', 'mc_files']) await del(t`delete from ${t(c)} where folder_id in ${t(ids)}`);
  } else if (table === 'files') {
    // v79: the file in Supabase Storage goes too
    const paths = (await t`select path from files where id in ${t(ids)} and path is not null`).map((r) => r.path);
    await removeObjects('files', paths);
  }
  return del(t`delete from ${t(table)} where id in ${t(ids)}`);
}

export async function trashPurge(user, body) {
  const keys = parseKeys(body);
  if (!keys.length) throw new HttpError(400, 'Nothing selected');
  const sql = db();
  return sql.begin(async (t) => {
    let removed = 0;
    const byTable = new Map(); for (const k of keys) (byTable.get(k.table) || byTable.set(k.table, []).get(k.table)).push(k.id);
    for (const [table, ids] of byTable) {
      if (table === 'bin') removed += (await t`delete from trash_bin where id in ${t(ids)}`).count;
      else { const ok = (await t`select id from ${t(table)} where id in ${t(ids)} and deleted_at is not null`).map((r) => r.id); removed += await hardDelete(t, table, ok); }
    }
    await audit(t, user, 'purge', 'trash', null, null, { removed, items: keys.length });
    return { removed };
  });
}

// everything deleted more than 100 days ago (runs every day and when Trash is opened)
let lastPurge = 0;
export async function autoPurge(force = false) {
  if (!force && Date.now() - lastPurge < 3600000) return null;
  lastPurge = Date.now();
  const sql = db();
  return sql.begin(async (t) => {
    const out = { bin: (await t`delete from trash_bin where deleted_at < now() - ${KEEP_DAYS + ' days'}::interval`).count };
    // children first, then parents
    for (const table of ['reminders_x', 'member_ids', 'mc_member_ids', 'mc_notes', 'mc_apps', 'notes', 'policies', 'persons', 'mc_folders', 'clients', 'trusts', 'itins', 'trackings', 'la_policies', 'delegate', 'files']) {
      if (table === 'reminders_x') { out.reminders = (await t`delete from reminders r using notes n where n.id=r.note_id and n.deleted_at < now() - ${KEEP_DAYS + ' days'}::interval`).count; continue; }
      const ids = (await t`select id from ${t(table)} where deleted_at < now() - ${KEEP_DAYS + ' days'}::interval limit 5000`).map((r) => r.id);
      if (ids.length) out[table] = await hardDelete(t, table, ids);
    }
    await t`delete from relations where deleted_at < now() - ${KEEP_DAYS + ' days'}::interval`;
    if (Object.values(out).some((n) => n)) await audit(t, null, 'purge', 'trash', null, null, { auto: true, older_than_days: KEEP_DAYS, ...out });
    return out;
  });
}
