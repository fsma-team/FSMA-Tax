// Home page: work schedule (periods) and employee phones.
import { db, s, isoDate, HttpError, audit, nameKey } from './core.mjs';
import { toBin } from './trash.mjs';
import { licenseAlerts } from './keep.mjs';

const DAYS = ['mon', 'tue', 'wed', 'thu', 'fri', 'sat', 'sun'];
const PCOLS = 'id, start_date::text as start_date, end_date::text as end_date, hours_week, hours_sat, hours_sun';
const today = (sql) => sql`(now() at time zone 'America/Los_Angeles')::date`;

// v87: every period (the page shows two side by side and moves with ‹ ›); the rows are in one shared order (by name)
export async function getHome(user, url) {
  const sql = db();
  void url;
  const periods = await sql`select * from (select ${sql.unsafe(PCOLS)} from sched_periods order by start_date desc limit 40) x order by start_date`;
  const ids = periods.map((p) => p.id);
  const rows = ids.length ? await sql`select * from sched_rows where period_id = any(${ids}) order by sort, id` : [];
  const phones = await sql`select * from staff_phones order by sort, id`;
  const [{ t }] = await sql`select ${today(sql)}::text as t`;
  // v84.1: License alerts may not hold the Home page more than 4 seconds; time goes to the Netlify log ("home ... ms")
  const t1 = Date.now();
  const licenses = user.role === 'admin' ? await Promise.race([licenseAlerts().catch(() => []), new Promise((r) => setTimeout(() => r([]), 4000))]) : [];
  console.log(`home licenses ${Date.now() - t1}ms`);
  return { today: t, periods: periods.map((p) => ({ ...p, rows: rows.filter((r) => r.period_id === p.id) })), phones, licenses };
}

export async function savePeriod(user, id, b) {
  const sql = db();
  const f = { start_date: isoDate(b.start_date), end_date: isoDate(b.end_date), hours_week: s(b.hours_week, 40), hours_sat: s(b.hours_sat, 40), hours_sun: s(b.hours_sun, 40) };
  if (!f.start_date || !f.end_date) throw new HttpError(400, 'Enter the start and end date');
  if (f.end_date < f.start_date) throw new HttpError(400, 'End date is before start date');
  if (id) { await sql`update sched_periods set ${sql(f)} where id=${id}`; }
  else {
    const [p] = await sql`insert into sched_periods ${sql(f)} returning id`;
    id = p.id;
    // copy the staff from the latest earlier period so only changes need editing
    if (b.copy) await sql`insert into sched_rows (period_id, name, note, color, days, sort)
      select ${id}, name, note, color, days, sort from sched_rows where period_id = (
        select id from sched_periods where id <> ${id} order by start_date desc limit 1)`;
  }
  await audit(sql, user, 'save', 'schedule', id, null, null);
  return { id };
}
export async function deletePeriod(user, id) {
  return db().begin(async (t) => {
    const [p] = await t`select start_date::text as a, end_date::text as b from sched_periods where id=${id}`;
    if (!p) throw new HttpError(404, 'Not found');
    return toBin(t, user, { section: 'other', kind: 'Work schedule', label: `${p.a} - ${p.b}`, table: 'sched_periods', id, children: [{ table: 'sched_rows', col: 'period_id' }] });
  });
}

export async function saveRow(user, id, b) {
  const sql = db();
  const days = {};
  for (const d of DAYS) if (b.days && Object.hasOwn(b.days, d)) days[d] = s(b.days[d], 20) || '';
  const f = { name: s(b.name, 60), note: s(b.note, 60), color: /^#[0-9a-f]{6}$/i.test(b.color || '') ? b.color : null, days: sql.json(days) };
  if (!f.name) throw new HttpError(400, 'Enter a name');
  if (id) await sql`update sched_rows set ${sql(f)} where id=${id}`;
  else {
    const pid = Number(b.period_id);
    if (!Number.isInteger(pid)) throw new HttpError(400, 'Missing period');
    // v87: one order for everyone in every period: the same name keeps its place
    const [{ n }] = await sql`select coalesce((select min(sort) from sched_rows where lower(trim(name)) = lower(trim(${f.name}))), (select coalesce(max(sort),0)+1 from sched_rows)) as n`;
    const [r] = await sql`insert into sched_rows ${sql({ ...f, period_id: pid, sort: n })} returning id`;
    id = r.id;
  }
  return { id };
}
export async function deleteRow(user, id) {
  return db().begin(async (t) => {
    const [r] = await t`select r.name, p.start_date::text as a from sched_rows r join sched_periods p on p.id=r.period_id where r.id=${id}`;
    if (!r) throw new HttpError(404, 'Not found');
    return toBin(t, user, { section: 'other', kind: 'Schedule row', label: `${r.a}: ${r.name}`, table: 'sched_rows', id });
  });
}
// v87: body.names = the people in their new order; the order is shared by every period (rows of the same name get the same place)
export async function orderRows(b) {
  const sql = db();
  if (Array.isArray(b?.names)) {
    const names = b.names.map((n) => String(n || '').trim().toLowerCase()).filter(Boolean);
    await sql.begin(async (t) => {
      for (let i = 0; i < names.length; i++) await t`update sched_rows set sort=${i + 1} where lower(trim(name)) = ${names[i]}`;
      await t`update sched_rows set sort = sort + ${names.length} where not (lower(trim(name)) = any(${names}))`;
    });
    return { ok: true };
  }
  const ids = Array.isArray(b?.ids) ? b.ids : [];
  for (let i = 0; i < ids.length; i++) await sql`update sched_rows set sort=${i + 1} where id=${Number(ids[i])}`;
  return { ok: true };
}

// v87: "Copy → period mới": a new period with the opening hours, the people, their days and other hours of period :id
export async function copyPeriod(user, id, b) {
  const sql = db();
  const f = { start_date: isoDate(b.start_date), end_date: isoDate(b.end_date), hours_week: s(b.hours_week, 40), hours_sat: s(b.hours_sat, 40), hours_sun: s(b.hours_sun, 40) };
  if (!f.start_date || !f.end_date) throw new HttpError(400, 'Enter the start and end date');
  if (f.end_date < f.start_date) throw new HttpError(400, 'End date is before start date');
  return sql.begin(async (t) => {
    const [src] = await t`select id from sched_periods where id=${id}`;
    if (!src) throw new HttpError(404, 'Not found');
    const [p] = await t`insert into sched_periods ${t(f)} returning id`;
    if (b.copy !== false) await t`insert into sched_rows (period_id, name, note, color, days, sort) select ${p.id}, name, note, color, days, sort from sched_rows where period_id=${id}`;
    await audit(t, user, 'save', 'schedule', p.id, null, { copy_of: Number(id) });
    return { id: p.id };
  });
}

// v87: Save of one person on the schedule (inline edit): note + days in each period shown. periods = [{ pid, id (row id or null), days (null = not in that period) }]
export async function savePerson(user, b) {
  const name = s(b.name, 60); if (!name) throw new HttpError(400, 'Enter a name');
  const note = s(b.note, 60);
  const list = Array.isArray(b.periods) ? b.periods.slice(0, 6) : [];
  return db().begin(async (t) => {
    const [{ n }] = await t`select coalesce((select min(sort) from sched_rows where lower(trim(name)) = lower(trim(${name}))), (select coalesce(max(sort),0)+1 from sched_rows)) as n`;
    const out = [];
    for (const x of list) {
      const pid = Number(x.pid); const rid = x.id ? Number(x.id) : null;
      if (!x.days) {
        if (rid) { const [r] = await t`select r.name, p.start_date::text as a from sched_rows r join sched_periods p on p.id=r.period_id where r.id=${rid}`;
          if (r) await toBin(t, user, { section: 'other', kind: 'Schedule row', label: `${r.a}: ${r.name}`, table: 'sched_rows', id: rid }); }
        out.push({ pid, id: null });
        continue;
      }
      const days = {};
      for (const d of DAYS) if (Object.hasOwn(x.days, d)) days[d] = s(x.days[d], 20) || '';
      if (rid) { await t`update sched_rows set ${t({ name, note, days: t.json(days) })} where id=${rid}`; out.push({ pid, id: rid }); }
      else {
        if (!Number.isInteger(pid)) throw new HttpError(400, 'Missing period');
        const [r] = await t`insert into sched_rows ${t({ name, note, days: t.json(days), period_id: pid, sort: n })} returning id`;
        out.push({ pid, id: r.id });
      }
    }
    return { rows: out, sort: n };
  });
}

export async function savePhone(user, id, b) {
  const sql = db();
  const f = { name: s(b.name, 60), phone: s(b.phone, 60) };
  if (!f.name) throw new HttpError(400, 'Enter a name');
  if (b.sort !== undefined) f.sort = Number(b.sort) || 0;
  if (id) await sql`update staff_phones set ${sql(f)} where id=${id}`;
  else {
    const [{ n }] = await sql`select coalesce(max(sort),0)+1 as n from staff_phones`;
    const [r] = await sql`insert into staff_phones ${sql({ ...f, sort: f.sort ?? n })} returning id`;
    id = r.id;
  }
  await audit(sql, user, 'save', 'staff_phone', id, null, null);
  return { id };
}
export async function deletePhone(user, id) {
  return db().begin(async (t) => {
    const [r] = await t`select name from staff_phones where id=${id}`;
    if (!r) throw new HttpError(404, 'Not found');
    return toBin(t, user, { section: 'other', kind: 'Employee phone', label: r.name, table: 'staff_phones', id });
  });
}

// ---------- v76: leaderboard (Home + a badge next to the name in Chat) ----------
// Week = Monday..Sunday, month = calendar month (Los Angeles time). Only names that belong to a login count
// (old names in name_aliases count for that person; "Import ..." rows do not).
export const LEADER_CATS = [
  { key: 'followup', period: 'week', icon: '🙏', title: 'Thánh Follow-up', unit: 'reminders cleared' },
  { key: 'renew', period: 'week', icon: '🔄', title: 'Thánh Renew', unit: 'cases renewed' },
  { key: 'medicare', period: 'month', icon: '👑', title: 'Vua Medicare', unit: 'Medicare cases' },
  { key: 'notes', period: 'month', icon: '✍️', title: 'Bà Hoàng viết note', unit: 'notes' },
];
let leadCache = { at: 0, v: null };
export async function getLeaders() {
  if (leadCache.v && Date.now() - leadCache.at < 60000) return leadCache.v;   // Home + every Chat window: at most 1 count a minute
  const sql = db();
  const LA = 'America/Los_Angeles';
  const [d] = await sql`select (now() at time zone ${LA})::date::text as today,
      date_trunc('week', now() at time zone ${LA})::date::text as wk,
      (date_trunc('week', now() at time zone ${LA}) + interval '6 days')::date::text as wk_end,
      date_trunc('month', now() at time zone ${LA})::date::text as mo,
      extract(year from (now() at time zone ${LA}) + interval '2 months')::int as ry`;
  const renewOn = `${d.ry}-01-01`;   // Nov / Dec / Jan: plans for next Jan 1 (e.g. 01/01/2027)
  const users = await sql`select id, display_name, name_aliases from users where active and role in ('admin','staff','backoffice')`;
  // name -> user (full name, old names, and the first name when only one person has it)
  const byKey = new Map(); const first = new Map();
  for (const u of users) {
    for (const n of [u.display_name, ...(u.name_aliases || [])]) {
      const k = nameKey(n); if (!k) continue;
      byKey.set(k, u);
      const f = k.split(' ')[0]; first.set(f, first.has(f) && first.get(f) !== u ? null : u);
    }
  }
  const byId = new Map(users.map((u) => [String(u.id), u]));
  // v79: by user ID; rows without an ID (old ones, imports) by name
  const who = (r) => { if (r.uid !== null && r.uid !== undefined) return byId.get(String(r.uid)) || null; const k = nameKey(r.n); return byKey.get(k) || first.get(k) || first.get(k.split(' ')[0]) || null; };
  const ts = (col) => sql`(${sql(col)} at time zone ${LA})`;
  const [followup, renew, medicare, notes, [mw]] = await Promise.all([
    sql`select deleted_by_id as uid, deleted_by as n, count(*)::int as c from trash_bin where src_table = 'reminders' and ${ts('deleted_at')} >= ${d.wk}::date group by 1, 2`,
    sql`select created_by_id as uid, created_by as n, count(distinct client_id)::int as c from policies where deleted_at is null and kind = 'OBM' and effective_date = ${renewOn}::date and ${ts('created_at')} >= ${d.wk}::date group by 1, 2`,
    sql`select null::int as uid, coalesce(nullif(trim(agent), ''), created_by) as n, count(*)::int as c from mc_apps where deleted_at is null and app_date >= ${d.mo}::date and app_date <= ${d.today}::date group by 2`,
    sql`select uid, n, sum(c)::int as c from (select created_by_id as uid, created_by as n, count(*) as c from notes where deleted_at is null and ${ts('created_at')} >= ${d.mo}::date group by 1, 2
        union all select created_by_id, created_by, count(*) from mc_notes where deleted_at is null and ${ts('created_at')} >= ${d.mo}::date group by 1, 2) x group by 1, 2`,
    sql`select count(*)::int as c from mc_apps where deleted_at is null and app_date >= ${d.wk}::date and app_date <= ${d.today}::date`,   // v84: weekly goal
  ]);
  const raw = { followup, renew, medicare, notes };
  const badges = {};
  const cats = LEADER_CATS.map((cat) => {
    const tot = new Map();
    for (const r of raw[cat.key]) { const u = who(r); if (!u) continue; const o = tot.get(u.id) || { uid: u.id, name: u.display_name, n: 0 }; o.n += r.c; tot.set(u.id, o); }
    const rows = [...tot.values()].filter((r) => r.n > 0).sort((a, b) => b.n - a.n || a.name.localeCompare(b.name));
    const top = rows.length ? rows[0].n : 0;
    for (const r of rows) if (r.n === top) { r.win = true; (badges[r.uid] ||= []).push(cat.key); }
    return { ...cat, rows: rows.slice(0, 3) };
  });
  // v84: office totals this week (Home > Mục tiêu tuần)
  const sum = (rows) => rows.reduce((n, r) => n + (r.c || 0), 0);
  const totals = { followup: sum(followup), renew: sum(renew), medicare: mw ? mw.c : 0 };
  const v = { week: { from: d.wk, to: d.wk_end }, month: d.mo, renew_on: renewOn, cats, badges, totals, today: d.today };
  leadCache = { at: Date.now(), v };
  return v;
}
