// Client lists, search, policies list, reminders list, reports.
import { db, s, isoDate, HttpError } from './core.mjs';
import { getRules } from './rules.mjs';
import { openRow, openRows, tokCode, dobCode, searchCodes } from './pii.mjs';
import * as RX from '../../public/js/rules.js';
import { RES_NO } from './recnotes.mjs';   // v88: # of a Resolution

const PAGE = 50;

// Builds the "matches this text" condition for clients (OBM list + Search page).
// FAST: names, address, phone digits, e-mail and Medicare # are searched in ONE indexed column (persons.search_txt, trigram index),
// so a search is a couple of index lookups instead of many scans. Accents are removed here (in JS), not in SQL.
const norm = (v) => String(v || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[đĐ]/g, 'd').toLowerCase().trim();
const likeOf = (s) => '%' + s.replace(/[%_\\]/g, '\\$&') + '%';
// v83: phone digits by their parts, like the old CRM ("(909) 706-8058" contains 8058, "(805) 844-4485" does NOT).
// 7+ digits: anywhere in the number (7068058, 9097068058). Fewer: inside the area code, the 3 middle digits or the last 4,
// or the end of the number (68058). phone and phone2 each on their own; a leading 1 is dropped.
function phoneLike(sql, d) {
  const one = (col) => {
    const n = sql`regexp_replace(regexp_replace(coalesce(${col}, ''), '[^0-9]', '', 'g'), '^1(?=[0-9]{10}$)', '')`;
    if (d.length >= 7) return sql`${n} like ${likeOf(d)}`;
    return sql`(right(${n}, 4) like ${likeOf(d)} or substr(${n}, 4, 3) like ${likeOf(d)} or left(${n}, 3) like ${likeOf(d)} or ${n} like ${'%' + d})`;
  };
  // search_txt (indexed) first: it holds every phone digit, so it narrows the rows before the exact check
  return sql`x.search_txt like ${likeOf(d)} and (${one(sql`x.phone`)} or ${one(sql`x.phone2`)})`;
}
function textMatch(sql, q) {
  q = (q || '').trim();
  if (!q) return sql`true`;
  const nq = norm(q);
  const tokens = nq.split(/\s+/).filter(Boolean).slice(0, 6);
  const digits = q.replace(/\D/g, '');
  const conds = [];
  const P = (cond) => sql`c.id in (select x.client_id from persons x where x.deleted_at is null and ${cond})`;
  const dateQ = /^\d{1,2}\/\d{1,2}\/\d{2,4}$/.test(q);
  const phoneQ = /^[\d\s()+\-./]+$/.test(q) && digits.length >= 3 && !dateQ;
  // every word somewhere in name / address / city / zip / e-mail / phone / Medicare #
  // v83: a number-only search (8058, 706-8058, (909) 706-8058) does NOT look inside search_txt any more: there the phone digits are
  // glued together ("8058444485" = (805) 844-4485, "7148805827" = (714) 880-5827), so 8058 matched every 805-8xx and xxx-x80-58xx phone.
  // It looks at the phone by its parts instead (phoneLike), the zip, and the beginning of the words of the address / Medicare #.
  if (phoneQ) {
    conds.push(P(phoneLike(sql, digits)));
    if (digits.length <= 5) conds.push(P(sql`x.zip like ${digits + '%'}`));
    const codes = searchCodes(q);
    if (codes.length) conds.push(P(sql`x.pii_tok @> ${codes}::text[]`));
  } else if (tokens.length) {
    let all = sql`true`;
    // v79: street address and Medicare # are encrypted: a word also matches the code of the beginning of their words
    for (const w of tokens) all = w.replace(/[^a-z0-9]/g, '').length >= 2
      ? sql`${all} and (x.search_txt like ${likeOf(w)} or x.pii_tok @> ${[tokCode(w)]}::text[])`
      : sql`${all} and x.search_txt like ${likeOf(w)}`;
    conds.push(P(all));
    const compact = tokens.join('');
    if (tokens.length > 1 && compact.length >= 4) conds.push(P(sql`x.search_txt like ${likeOf(compact)}`));   // "kim loan" typed as kimloan in the data
    if (tokens.length === 1 && /^[a-z]{6,}$/.test(tokens[0])) {                                               // "kimloan" = KIM LOAN / LOAN ... KIM
      const w = tokens[0];
      for (let i = 3; i <= w.length - 3 && i <= 8; i++) conds.push(P(sql`x.search_txt like ${likeOf(w.slice(0, i))} and x.search_txt like ${likeOf(w.slice(i))}`));
    }
  }
  if (dateQ) { try { const iso = isoDate(q); conds.push(P(sql`(x.dob_h = ${dobCode(iso)} or x.dob = ${iso})`)); } catch { /* not a date */ } }
  if (/^\d{3,6}$/.test(q)) {
    conds.push(sql`c.client_no = ${Number(q)}`);
    conds.push(P(sql`x.client_no = ${Number(q)}`));
    if (q.length === 4) conds.push(P(sql`x.ssn_last4 = ${q}`));
  }
  // v83: Case # (10 digits) of the client list only from 6 digits up (4 digits = many case # by chance); shorter: Policy Details below
  if (digits.length >= 6 && /^[\d\s()+\-./]+$/.test(q) && !dateQ) {
    conds.push(sql`c.case_no like ${likeOf(digits)}`);
    conds.push(sql`c.id in (select y.client_id from policies y where y.deleted_at is null and y.case_no like ${likeOf(digits)})`);
  }
  if (q.length >= (/^\d+$/.test(q) ? 6 : 3)) conds.push(sql`c.id in (select m.client_id from member_ids m where m.deleted_at is null and m.member_id ilike ${likeOf(q)})`);
  if (!conds.length) return sql`false`;
  let out = conds[0];
  for (const c of conds.slice(1)) out = sql`${out} or ${c}`;
  return sql`(${out})`;
}

const CLIENT_ROW = (sql) => sql`
  c.id, c.client_no, c.is_obm, c.is_medicare, c.updated_at, c.created_at,
  coalesce((select y.case_no from policies y where y.client_id=c.id and y.deleted_at is null and y.case_no ~ '^5[0-9]{9}$'
     order by coalesce(y.effective_date, y.created_at::date) desc, y.id desc limit 1),
    case when c.case_no ~ '^5[0-9]{9}$' then c.case_no end, c.case_no) as case_no,
  p.first_name, p.middle_name, p.last_name, p.dob, p.dob_enc, p.phone, p.city, p.address, p.address_enc, p.zip, p.medicare_no, p.medicare_no_enc, p.medi_cal,
  (select count(*)::int from persons x where x.client_id=c.id and x.deleted_at is null) as n_persons`;

const PRIMARY_JOIN = (sql) => sql`left join lateral (
  select * from persons pp where pp.client_id=c.id and pp.deleted_at is null order by pp.is_primary desc, pp.sort, pp.id limit 1) p on true`;

export async function listClients(url) {
  const sql = db();
  const q = url.searchParams.get('q') || '';
  const cov = url.searchParams.get('cov') || '';
  const sort = url.searchParams.get('sort') || 'recent';
  const page = Math.max(1, Number(url.searchParams.get('page')) || 1);
  const covCond = cov === 'OBM' ? sql`c.is_obm` : cov === 'Medicare' ? sql`c.is_medicare`
    : cov === 'MediCal' ? sql`exists (select 1 from persons x where x.client_id=c.id and x.deleted_at is null and x.medi_cal)` : sql`true`;
  const order = sort === 'name' ? sql`p.last_name nulls last, p.first_name`
    : sort === 'no' ? sql`c.client_no desc` : sql`c.updated_at desc`;
  const where = sql`c.deleted_at is null and ${covCond} and ${textMatch(sql, q)}`;
  const [rows, [{ total }]] = await Promise.all([
    sql`select ${CLIENT_ROW(sql)} from clients c ${PRIMARY_JOIN(sql)} where ${where}
        order by ${order} limit ${PAGE} offset ${(page - 1) * PAGE}`,
    sql`select count(*)::int as total from clients c where ${where}`,
  ]);
  return { rows: openRows(rows), total, page, pages: Math.max(1, Math.ceil(total / PAGE)) };
}

// Advanced search (Search page): every filled field must match.
export async function advancedSearch(url) {
  const sql = db();
  const g = (k) => (url.searchParams.get(k) || '').trim();
  let cond = sql`c.deleted_at is null`;
  const px = (inner) => sql`exists (select 1 from persons x where x.client_id=c.id and x.deleted_at is null and ${inner})`;
  if (g('first')) cond = sql`${cond} and ${px(sql`extensions.unaccent(lower(coalesce(x.first_name,''))) like extensions.unaccent(${g('first').toLowerCase() + '%'})`)}`;
  if (g('last')) cond = sql`${cond} and ${px(sql`extensions.unaccent(lower(coalesce(x.last_name,''))) like extensions.unaccent(${g('last').toLowerCase() + '%'})`)}`;
  if (g('dob')) { const iso = isoDate(g('dob')); cond = sql`${cond} and ${px(sql`(x.dob_h = ${dobCode(iso)} or x.dob = ${iso})`)}`; }
  if (g('phone')) { const d = g('phone').replace(/\D/g, ''); if (d) cond = sql`${cond} and ${px(sql`x.phone_digits like ${'%' + d + '%'}`)}`; }
  if (g('ssn4')) cond = sql`${cond} and ${px(sql`x.ssn_last4 = ${g('ssn4').replace(/\D/g, '').slice(-4)}`)}`;
  if (g('email')) cond = sql`${cond} and ${px(sql`lower(x.email) like ${'%' + g('email').toLowerCase() + '%'}`)}`;
  // v79: street address / Medicare # are encrypted: every word typed must be the beginning of a word of the address (or city / zip)
  if (g('address')) {
    for (const w of g('address').toLowerCase().split(/[^a-z0-9]+/).filter(Boolean)) {
      cond = sql`${cond} and ${px(sql`(lower(coalesce(x.address,'')||' '||coalesce(x.city,'')||' '||coalesce(x.zip,'')) like ${'%' + w + '%'}
        ${w.length >= 2 ? sql`or x.pii_tok @> ${[tokCode(w)]}::text[]` : sql``})`)}`;
    }
  }
  if (g('medicare')) {
    const codes = searchCodes(g('medicare'));
    cond = sql`${cond} and ${px(sql`(lower(x.medicare_no) like ${'%' + g('medicare').toLowerCase() + '%'} ${codes.length ? sql`or x.pii_tok @> ${codes}::text[]` : sql``})`)}`;
  }
  if (g('client_no')) cond = sql`${cond} and (c.client_no = ${Number(g('client_no')) || 0} or ${px(sql`x.client_no = ${Number(g('client_no')) || 0}`)})`;
  if (g('case_no')) cond = sql`${cond} and (c.case_no like ${'%' + g('case_no') + '%'} or exists (select 1 from policies y where y.client_id=c.id and y.deleted_at is null and y.case_no like ${'%' + g('case_no') + '%'}))`;
  if (g('carrier')) cond = sql`${cond} and exists (select 1 from policies y where y.client_id=c.id and y.deleted_at is null and y.carrier = ${g('carrier')})`;
  const rows = await sql`select ${CLIENT_ROW(sql)} from clients c ${PRIMARY_JOIN(sql)} where ${cond}
                         order by p.last_name nulls last, p.first_name limit 200`;
  return { rows: openRows(rows), total: rows.length };
}


// Search page: one box. Returns one line per person, household members right under the main person.
export async function smartSearch(url) {
  const q = (url.searchParams.get('q') || '').trim();
  if (!q) return { rows: [], total: 0 };
  const sql = db();
  const clientsQ = sql`select c.id, c.client_no, c.is_obm, c.is_medicare from clients c ${PRIMARY_JOIN(sql)}
    where c.deleted_at is null and c.is_obm and ${textMatch(sql, q)} order by p.last_name nulls last, p.first_name limit 80`;   // Search tab = OBM clients only (Medicare has its own search)
  // Medicare folders are not searched here any more (Search tab = OBM only)
  const policiesQ = q.length >= 3 ? sql`select y.id, y.kind, y.case_no, y.carrier, y.plan_type, y.tier, y.note, y.premium, y.subsidy, y.total, y.effective_date, y.created_by,
      c.id as client_id, c.client_no, p.first_name, p.middle_name, p.last_name
    from policies y join clients c on c.id = y.client_id and c.deleted_at is null ${PRIMARY_JOIN(sql)}
    where y.deleted_at is null and c.is_obm and y.kind is distinct from 'Medicare' and y.case_no ilike ${likeOf(q)} order by y.effective_date desc nulls last, y.id desc limit 60` : Promise.resolve([]);
  const [clients, folders, policies] = await Promise.all([clientsQ, Promise.resolve([]), policiesQ]);
  const ids = clients.map((c) => c.id);
  const persons = ids.length ? openRows(await sql`select * from persons where client_id in ${sql(ids)} and deleted_at is null order by is_primary desc, sort, id`) : [];
  const rows = [];
  for (const c of clients) {
    const ps = persons.filter((x) => x.client_id === c.id);
    const main = ps.find((x) => x.is_primary) || ps[0];
    const type = c.is_obm && c.is_medicare ? 'OBM / Medicare' : c.is_medicare ? 'Medicare' : 'OBM';
    ps.forEach((x, i) => {
      const addr = x.same_address && main && x !== main ? main : x;
      rows.push({ client_id: c.id, client_no: x.client_no || c.client_no, person_id: x.id, member: i > 0, relationship: i > 0 ? x.relationship : null,
        name: [x.first_name, x.middle_name, x.last_name].filter(Boolean).join(' '), type, phone: x.phone,
        address: addr.address, city: addr.city, zip: addr.zip, state: addr.state || 'CA',
        href: i === 0 || x.is_primary ? `#/client/${c.id}` : `#/client/${c.id}/person/${x.id}` });
    });
  }
  // Medicare people (Folder #) that are not already shown through their client
  for (const m of folders) {
    if (m.client_id && ids.includes(m.client_id)) continue;
    rows.push({ client_id: null, client_no: 'Folder ' + m.folder_no + m.folder_sfx, member: false, name: m.name, type: 'Medicare', phone: m.phone, address: m.address,
      city: m.city, zip: m.zip, state: m.state || 'CA', href: `#/medicare/folder/${m.folder_no}${m.folder_sfx}` });
  }
  const num = (v) => (v === null || v === undefined ? null : Number(v));
  return { rows, total: clients.length + folders.length,
    policies: policies.map((y) => ({ id: y.id, client_id: y.client_id, client_no: y.client_no, case_no: y.case_no, carrier: y.carrier, plan_type: y.plan_type, tier: y.tier, note: y.note,
      premium: num(y.premium), subsidy: num(y.subsidy), total: num(y.total), effective_date: y.effective_date, created_by: y.created_by,
      holder: [y.first_name, y.middle_name, y.last_name].filter(Boolean).join(' ') })) };
}

// Policies tab
export async function listPolicies(url) {
  const sql = db();
  const g = (k) => (url.searchParams.get(k) || '').trim();
  const page = Math.max(1, Number(g('page')) || 1);
  let cond = sql`y.deleted_at is null and c.deleted_at is null`;
  if (g('kind')) cond = sql`${cond} and y.kind = ${g('kind')}`;
  if (g('carrier')) cond = sql`${cond} and y.carrier = ${g('carrier')}`;
  if (g('year')) cond = sql`${cond} and extract(year from y.effective_date) = ${Number(g('year'))}`;
  if (g('q')) {
    const q = g('q'); const lq = '%' + q.toLowerCase() + '%';
    cond = sql`${cond} and (y.case_no like ${'%' + q + '%'} or c.client_no::text = ${q}
      or extensions.unaccent(lower(coalesce(p.first_name,'')||' '||coalesce(p.last_name,''))) like extensions.unaccent(${lq})
      or extensions.unaccent(lower(coalesce(p.last_name,'')||' '||coalesce(p.first_name,''))) like extensions.unaccent(${lq}))`;
  }
  const cols = { client: sql`p.last_name`, client_no: sql`c.client_no`, kind: sql`y.kind`, carrier: sql`y.carrier`,
    case_no: sql`y.case_no`, effective: sql`y.effective_date`, created: sql`y.created_at`, plan: sql`y.plan_name` };
  const sortCol = cols[g('sort')] || sql`y.created_at`;
  const dir = g('dir') === 'asc' ? sql`asc` : sql`desc`;
  const [rows, [{ total }]] = await Promise.all([
    sql`select y.id, y.kind, y.case_no, y.carrier, y.plan_type, y.tier, y.plan_name, y.effective_date, y.premium, y.created_at,
               c.id as client_id, c.client_no, p.first_name, p.last_name
        from policies y join clients c on c.id=y.client_id ${PRIMARY_JOIN(sql)}
        where ${cond} order by ${sortCol} ${dir} nulls last, y.id desc limit ${PAGE} offset ${(page - 1) * PAGE}`,
    sql`select count(*)::int as total from policies y join clients c on c.id=y.client_id ${PRIMARY_JOIN(sql)} where ${cond}`,
  ]);
  return { rows, total, page, pages: Math.max(1, Math.ceil(total / PAGE)) };
}

// Reminders tab
export async function listReminders(url, user) {
  const sql = db();
  const range = url.searchParams.get('range') || 'due';
  // staff only see their own reminders; admins can review someone else's (or everyone's)
  const who = user.role === 'admin' ? (url.searchParams.get('who') ?? user.display_name) : user.display_name;
  let cond = sql`c.deleted_at is null and n.deleted_at is null`;
  if (range === 'due') cond = sql`${cond} and r.remind_on <= (now() at time zone 'America/Los_Angeles')::date`;
  else if (range === 'week') cond = sql`${cond} and r.remind_on <= (now() at time zone 'America/Los_Angeles')::date + 7`;
  else if (range === 'upcoming') cond = sql`${cond} and r.remind_on > (now() at time zone 'America/Los_Angeles')::date`;
  let uid = null;
  if (who !== '*') {
    // v79: by user ID (old reminders without an ID: by name)
    uid = who === user.display_name ? user.id : (await sql`select public.pb_user_id(${who}) as id`)[0]?.id;
    const byName = sql`extensions.unaccent(lower(trim(r.created_by))) = extensions.unaccent(lower(trim(${who})))`;
    cond = uid ? sql`${cond} and (r.created_by_id = ${uid} or (r.created_by_id is null and ${byName}))` : sql`${cond} and ${byName}`;
  }
  const cov = url.searchParams.get('cov');
  if (cov === 'OBM') cond = sql`${cond} and c.is_obm`;
  if (cov === 'Medicare') cond = sql`${cond} and c.is_medicare`;
  const rows = await sql`
    select r.id, r.note_id, r.remind_on, r.text, r.created_by, r.created_by_id, r.created_at, c.id as client_id, c.client_no, c.is_obm, c.is_medicare,
           p.first_name, p.last_name, p.phone
    from reminders r join notes n on n.id=r.note_id join clients c on c.id=r.client_id ${PRIMARY_JOIN(sql)}
    where ${cond} order by r.remind_on, r.id limit 500`;
  // v86: + reminders written in the notes of Resolution / ITIN / Trust / Life & IRA lines
  const rec = cov ? [] : await (await import('./recnotes.mjs')).noteReminders(sql, uid, range);
  return { rows, rec };
}

// Reports (admin). One query at a time (several at once could hang on the Supabase pooler).
// "New" OBM policy: note says Applied -> new; note says Renew -> not new; no note -> new only when the
// client had no policy of the same kind in the 15 months before (a January line after last year's = renewal).
const NEW_OBM = (sql) => sql`coalesce(y.note,'') !~* 'renew' and (coalesce(y.note,'') ~* 'appl'
  or not exists (select 1 from policies z where z.client_id=y.client_id and z.deleted_at is null and z.id<>y.id
     and coalesce(z.kind,'')=coalesce(y.kind,'') and z.effective_date < y.effective_date and z.effective_date >= y.effective_date - interval '15 months'))`;
const MC_LIVE = (sql) => sql`coalesce(a.status,'') !~* 'cancel|deni|withdr|declin'`;

export async function reports(url) {
  const sql = db();
  const { nameMap } = await import('./admin.mjs');
  const cy = new Date().getFullYear();
  let year = Number(url?.searchParams.get('year')) || cy;
  if (year !== cy && year !== cy - 1) year = cy;
  const byMonthObm = await sql`select to_char(date_trunc('month', y.effective_date), 'YYYY-MM') as month, count(*)::int as n
        from policies y join clients c on c.id=y.client_id
        where y.deleted_at is null and c.deleted_at is null
          and y.effective_date >= date_trunc('month', (now() at time zone 'America/Los_Angeles')::date) - interval '11 months'
          and y.effective_date < date_trunc('month', (now() at time zone 'America/Los_Angeles')::date) + interval '3 months'
          and ${NEW_OBM(sql)}
        group by 1`;
  const byMonthMc = await sql`select to_char(date_trunc('month', a.eff_date), 'YYYY-MM') as month, count(*)::int as n
        from mc_apps a join mc_folders f on f.id=a.folder_id
        where a.deleted_at is null and f.deleted_at is null and ${MC_LIVE(sql)}
          and a.eff_date >= date_trunc('month', (now() at time zone 'America/Los_Angeles')::date) - interval '11 months'
          and a.eff_date < date_trunc('month', (now() at time zone 'America/Los_Angeles')::date) + interval '3 months'
        group by 1`;
  const months = [];
  const d0 = new Date(); d0.setDate(1);
  for (let k = -11; k <= 2; k++) { const d = new Date(d0.getFullYear(), d0.getMonth() + k, 1); months.push(`${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`); }
  const pick = (arr, m) => (arr.find((r) => r.month === m) || {}).n || 0;
  const byMonth = months.map((m) => { const obm = pick(byMonthObm, m); const medicare = pick(byMonthMc, m); return { month: m, obm, medicare, total: obm + medicare }; });
  const byCarrier = await sql`select coalesce(nullif(y.kind,''),'OBM') as kind, coalesce(nullif(y.carrier,''),'(none)') as carrier, count(*)::int as n,
               count(*) filter (where ${NEW_OBM(sql)})::int as new_n
        from policies y join clients c on c.id=y.client_id
        where y.deleted_at is null and c.deleted_at is null
          and extract(year from coalesce(y.effective_date, y.created_at::date)) = ${year}
        group by 1,2 order by 1, 3 desc`;
  const byCarrierMc = await sql`select coalesce(nullif(a.carrier,''),'(none)') as carrier, count(*)::int as n
        from mc_apps a join mc_folders f on f.id=a.folder_id
        where a.deleted_at is null and f.deleted_at is null and ${MC_LIVE(sql)}
          and extract(year from coalesce(a.eff_date, a.app_date, a.created_at::date)) = ${year}
        group by 1 order by 2 desc`;
  for (const r of byCarrierMc) byCarrier.push({ kind: 'Medicare', carrier: r.carrier, n: r.n });
  const users = await sql`select created_by as who,
               count(*) filter (where created_at >= date_trunc('month', (now() at time zone 'America/Los_Angeles')::date))::int as this_month,
               count(*) filter (where created_at >= date_trunc('month', (now() at time zone 'America/Los_Angeles')::date) - interval '1 month'
                                  and created_at < date_trunc('month', (now() at time zone 'America/Los_Angeles')::date))::int as last_month
        from notes where deleted_at is null and created_by is not null and trim(created_by) not in ('', '?')
          and created_at >= date_trunc('month', (now() at time zone 'America/Los_Angeles')::date) - interval '1 month'
        group by 1`;
  const nm = await nameMap(sql);
  const um = new Map();
  for (const r of users) { const k = nm(r.who); const o = um.get(k) || { who: k, this_month: 0, last_month: 0 }; o.this_month += r.this_month; o.last_month += r.last_month; um.set(k, o); }
  const byUser = [...um.values()].sort((a, b) => b.this_month - a.this_month || b.last_month - a.last_month);
  const [cnt] = await sql`select (select count(*)::int from clients where deleted_at is null and is_obm) as obm,
               (select count(*)::int from mc_folders where deleted_at is null) as medicare`;
  return { year, years: [cy, cy - 1], byMonth, byCarrier, byUser, counts: cnt };
}

// Report builder: OBM policies, OBM people (household incl.) or Medicare - by carrier, effective dates, ages, birthdates.
export async function reportRun(url) {
  const sql = db();
  const q = (k) => (url.searchParams.get(k) || '').trim();
  const type = ['obm', 'people', 'medicare'].includes(q('type')) ? q('type') : 'obm';
  const carrier = s(q('carrier'), 80); const status = s(q('status'), 60);
  const effFrom = q('eff_from') ? isoDate(q('eff_from')) : null; const effTo = q('eff_to') ? isoDate(q('eff_to')) : null;
  const dobFrom = q('dob_from') ? isoDate(q('dob_from')) : null; const dobTo = q('dob_to') ? isoDate(q('dob_to')) : null;
  const ageMin = q('age_min') === '' ? null : Number(q('age_min')); const ageMax = q('age_max') === '' ? null : Number(q('age_max'));
  const bm = Number(q('bmonth')) || null; const onlyNew = q('new') === '1'; const one = q('one') === '1'; const live = q('live') === '1';
  // v79: the date of birth is encrypted, so age / birth month / birth dates are checked here (after reading), not in SQL
  const today = new Date().toLocaleDateString('en-CA', { timeZone: 'America/Los_Angeles' });
  const ageOf = (iso) => { const [y, m, d] = iso.split('-').map(Number); const [ty, tm, td] = today.split('-').map(Number); return ty - y - (tm < m || (tm === m && td < d) ? 1 : 0); };
  const hasAge = ageMin !== null && !Number.isNaN(ageMin); const hasAgeMax = ageMax !== null && !Number.isNaN(ageMax);
  const dobFilter = hasAge || hasAgeMax || !!bm || !!dobFrom || !!dobTo;
  const dobOk = (iso) => {
    if (!dobFilter) return true;
    if (!iso || !/^\d{4}-\d{2}-\d{2}/.test(iso)) return false;
    const a = ageOf(iso);
    if (hasAge && a < ageMin) return false;
    if (hasAgeMax && a > ageMax) return false;
    if (bm && Number(iso.slice(5, 7)) !== bm) return false;
    if (dobFrom && iso.slice(0, 10) < dobFrom) return false;
    if (dobTo && iso.slice(0, 10) > dobTo) return false;
    return true;
  };
  const personConds = () => sql`true`;
  const LIMIT = 3000;
  const BIG = 30000;   // read this many at most when the birth date decides (then the first 3000 that match are shown)
  let rows;
  if (type === 'medicare') {
    let c = sql`f.deleted_at is null and ${personConds(sql`f.dob`)}`;
    const appFilter = carrier || effFrom || effTo || status;
    if (carrier) c = sql`${c} and a.carrier ilike ${carrier}`;
    if (effFrom) c = sql`${c} and a.eff_date >= ${effFrom}`;
    if (effTo) c = sql`${c} and a.eff_date <= ${effTo}`;
    if (status) c = sql`${c} and a.status = ${status}`;
    if (live) c = sql`${c} and (a.id is null or ${MC_LIVE(sql)})`;
    if (appFilter) c = sql`${c} and a.id is not null`;
    rows = await sql`select ${one ? sql`distinct on (f.id)` : sql``} f.id as folder_id, f.folder_no, f.folder_sfx, f.name, f.dob::text as dob, f.dob_enc, f.phone, f.city,
          a.carrier, a.plan, a.eff_date as effective_date, a.status, a.agent
        from mc_folders f left join mc_apps a on a.folder_id=f.id and a.deleted_at is null
        where ${c}
        order by ${one ? sql`f.id, a.eff_date desc nulls last, a.id desc` : sql`a.eff_date desc nulls last, f.folder_no`} limit ${dobFilter ? BIG : LIMIT + 1}`;
  } else if (type === 'people') {
    let c = sql`x.deleted_at is null and cl.deleted_at is null and cl.is_obm and ${personConds(sql`x.dob`)}`;
    if (carrier || effFrom || effTo || onlyNew) {
      let pc = sql`y.client_id=cl.id and y.deleted_at is null`;
      if (carrier) pc = sql`${pc} and y.carrier ilike ${carrier}`;
      if (effFrom) pc = sql`${pc} and y.effective_date >= ${effFrom}`;
      if (effTo) pc = sql`${pc} and y.effective_date <= ${effTo}`;
      if (onlyNew) pc = sql`${pc} and ${NEW_OBM(sql)}`;
      c = sql`${c} and exists (select 1 from policies y where ${pc})`;
    }
    rows = await sql`select cl.id as client_id, coalesce(x.client_no, cl.client_no) as client_no, x.first_name, x.middle_name, x.last_name, x.dob::text as dob, x.dob_enc, x.phone, x.city, x.is_primary,
          (select y.carrier from policies y where y.client_id=cl.id and y.deleted_at is null order by y.effective_date desc nulls last, y.id desc limit 1) as carrier
        from persons x join clients cl on cl.id=x.client_id where ${c}
        order by x.last_name limit ${BIG}`;
    // birthday order (month, day) - done after decrypting
    openRows(rows);
    const md = (r) => (r.dob && /^\d{4}-\d{2}-\d{2}/.test(r.dob) ? r.dob.slice(5, 10) : '99-99');
    rows.sort((a, b) => md(a).localeCompare(md(b)) || String(a.last_name || '').localeCompare(String(b.last_name || '')));
  } else {
    let c = sql`y.deleted_at is null and cl.deleted_at is null and ${personConds(sql`p.dob`)}`;
    if (carrier) c = sql`${c} and y.carrier ilike ${carrier}`;
    if (effFrom) c = sql`${c} and y.effective_date >= ${effFrom}`;
    if (effTo) c = sql`${c} and y.effective_date <= ${effTo}`;
    if (onlyNew) c = sql`${c} and ${NEW_OBM(sql)}`;
    rows = await sql`select ${one ? sql`distinct on (cl.id)` : sql``} cl.id as client_id, cl.client_no, p.first_name, p.middle_name, p.last_name, p.dob::text as dob, p.dob_enc, p.phone, p.city,
          y.kind, y.carrier, y.plan_type, y.plan_name, y.effective_date, y.note, y.case_no
        from policies y join clients cl on cl.id=y.client_id
        left join lateral (select * from persons pp where pp.client_id=cl.id and pp.deleted_at is null order by pp.is_primary desc, pp.sort, pp.id limit 1) p on true
        where ${c}
        order by ${one ? sql`cl.id, y.effective_date desc nulls last, y.id desc` : sql`y.effective_date desc nulls last, cl.client_no`} limit ${dobFilter ? BIG : LIMIT + 1}`;
  }
  openRows(rows);
  if (dobFilter) rows = rows.filter((r) => dobOk(r.dob));
  if (one && type === 'medicare') rows.sort((x, y) => (x.folder_no || 0) - (y.folder_no || 0));
  if (one && type === 'obm') rows.sort((x, y) => String(y.effective_date || '').localeCompare(String(x.effective_date || '')) || (x.client_no || 0) - (y.client_no || 0));
  const more = rows.length > LIMIT;
  return { type, rows: rows.slice(0, LIMIT), more };
}

// ---------- Income & agents (admin, Reports) ----------
const yearOf = (url) => { const y = Number(url?.searchParams.get('year')); return y >= 2000 && y <= 2100 ? y : new Date().getFullYear(); };
// v79: fees, prices, % and the "no commission" names come from Settings > Rules (public/js/rules.js)
export async function incomeReport(url) {
  const sql = db(); const y = yearOf(url); const RU = await getRules();
  const trustDefault = (k) => RX.trustDefault(RU, k); const attyFee = (k, d) => RX.attyFee(RU, k, d); const notaryFee = (k, w) => RX.notaryFee(RU, k, w);
  const laIncome = (r) => RX.laIncome(RU, r); const laShare = (r) => RX.laShare(RU, r);
  const [yrs] = await sql`select array(select distinct y from (
      select extract(year from coalesce(mailed, created_at::date))::int y from itins where deleted_at is null
      union select extract(year from trust_date)::int from trusts where deleted_at is null and trust_date is not null
      union select vyear from verifs
      union select extract(year from plan_date)::int from plannings where plan_date is not null
      union select extract(year from done_on)::int from resolutions where done_on is not null
      union select extract(year from pol_date)::int from la_policies where deleted_at is null and pol_date is not null
    ) x where y is not null order by 1 desc) as years`;
  const items = [];
  for (const r of await sql`select coalesce(mailed, created_at::date)::text as d, applicant as name, fee from itins
      where deleted_at is null and not coalesce(cancelled, false) and fee is not null and extract(year from coalesce(mailed, created_at::date)) = ${y}`) items.push({ src: 'itin', d: r.d, name: r.name, amt: Number(r.fee) });
  for (const r of await sql`select trust_date::text as d, name, kind, fee, paid, notary from trusts where deleted_at is null and not coalesce(peter, false) and extract(year from trust_date) = ${y}`) {   // Peter takes care = not our income
    const amt = r.fee !== null ? Number(r.fee) : trustDefault(r.kind); if (amt === null) continue;
    // costs of a trust: attorney fee + notary fee (Single / Separate $100, Joint $150; none when Daniel is the notary)
    const atty = attyFee(r.kind, r.d) || 0; const notary = notaryFee(r.kind, r.notary) || 0;
    items.push({ src: 'trust', d: r.d, name: r.name + (r.kind ? ` (${r.kind})` : ''), amt, est: r.fee === null, unpaid: !r.paid, atty, notary, notary_by: r.notary, cost: atty + notary });
  }
  for (const r of await sql`select vdate::text as d, client_name as name, fee, is_special from verifs where vyear = ${y} and fee is not null`) items.push({ src: 'verif', d: r.d, name: r.name, amt: Number(r.fee), vincent: r.is_special });
  for (const r of await sql`select plan_date::text as d, client_name as name, fees from plannings where fees is not null and extract(year from plan_date) = ${y}`) items.push({ src: 'plan', d: r.d, name: r.name, amt: Number(r.fees) });
  // v86: Taxes > Resolution - only Done ones, in the month of the Done day
  for (const r of await sql`select done_on::text as d, client_name as name, fees, ${RES_NO(sql)} as res_no from resolutions where status = 'Done' and done_on is not null and fees is not null and extract(year from done_on) = ${y}`) items.push({ src: 'res', d: r.d, name: `#${r.res_no} ${r.name}`, amt: Number(r.fees) });
  for (const r of await sql`select pol_date::text as d, client_name as name, comm, premium, class, product, carrier, agent, status, share_manual from la_policies
      where deleted_at is null and coalesce(status, '') <> 'Cancelled' and extract(year from pol_date) = ${y}`) {
    const amt = laIncome(r); if (amt === null) continue;
    const share = laShare(r) || 0;
    items.push({ src: 'la', d: r.d, name: r.name, amt, share, cost: share, agent: r.agent, how: /ira/i.test(r.class || r.product || '') ? `IRA ${r.carrier || ''}` : 'Life x12' });
  }
  return { year: y, years: yrs.years.length ? yrs.years : [y], items };
}
export async function agentReport(url) {
  const sql = db(); const y = yearOf(url); const RU = await getRules();
  const laIncome = (r) => RX.laIncome(RU, r); const laShare = (r) => RX.laShare(RU, r); const ncRe = RX.noCommRegex(RU);
  const { nameMap } = await import('./admin.mjs'); const nm = await nameMap(sql);
  const mcPaid = await sql`select to_char(paid_at at time zone 'America/Los_Angeles', 'YYYY-MM') as month, agent, count(*)::int as n, coalesce(sum(comm), 0)::float as amt
      from mc_apps where deleted_at is null and paid and paid_at is not null and extract(year from paid_at at time zone 'America/Los_Angeles') = ${y}
        and coalesce(comm, 0) > 0 and ${ncRe ? sql`coalesce(agent, '') !~* ${ncRe}` : sql`true`} and coalesce(paid_by, '') not like 'auto%' group by 1, 2`;
  const mcApps = await sql`select to_char(app_date, 'YYYY-MM') as month, agent, count(*)::int as n, count(*) filter (where status = 'Active')::int as active
      from mc_apps where deleted_at is null and extract(year from app_date) = ${y} group by 1, 2`;
  const laRows = await sql`select to_char(pol_date, 'YYYY-MM') as month, pol_date::text as d, agent, comm, premium, class, product, carrier, status, share_manual, paid from la_policies where deleted_at is null and extract(year from pol_date) = ${y}`;
  const la = new Map();
  for (const r of laRows) { const k = r.month + '|' + nm(r.agent || ''); const o = la.get(k) || { month: r.month, agent: nm(r.agent || ''), n: 0, comm: 0, share: 0 }; o.n++; if (r.status !== 'Cancelled') { o.comm += laIncome(r) || 0; o.share += laShare(r) || 0; } la.set(k, o); }
  // v69: Life & IRA commission PAID = agent share of the policies ticked Paid, in the month of the policy
  const laPaidM = new Map();
  for (const r of laRows) { if (!r.paid || r.status === 'Cancelled') continue; const k = r.month + '|' + nm(r.agent || ''); const o = laPaidM.get(k) || { month: r.month, agent: nm(r.agent || ''), n: 0, amt: 0 }; o.n++; o.amt += laShare(r) || 0; laPaidM.set(k, o); }
  const fix = (arr) => arr.map((r) => ({ ...r, agent: nm(r.agent || '') || '(none)' }));
  return { year: y, laPaid: [...laPaidM.values()].map((r) => ({ ...r, agent: r.agent || '(none)' })), mcPaid: fix(mcPaid), mcApps: fix(mcApps), laApps: [...la.values()].map((r) => ({ ...r, agent: r.agent || '(none)' })) };
}
