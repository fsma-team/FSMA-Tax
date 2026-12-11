// Keep (admin: licenses, certs, bank, plans, subscriptions; everyone: Free notes) and Plannings (everyone).
import { db, enc, dec, s, isoDate, money, HttpError, audit, isDecFail } from './core.mjs';
import { toBin } from './trash.mjs';
import bcrypt from 'bcryptjs';

const isAdmin = (u) => u.role === 'admin';
const mask = (v) => { const t = String(v || ''); return t ? (t.length > 4 ? '•••• ' + t.slice(-4) : '••••') : ''; };
// PIN: 3 or 4 digits typed -> saved twice (317 -> 317317)
export const pinRule = (v) => { const t = String(v || '').replace(/\s+/g, ''); return /^\d{3,4}$/.test(t) ? t + t : t; };

// kind -> table + inputs { input name: [column, convert, secret?] }. Secret = encrypted + masked until Show.
const T = (n) => (v) => s(v, n);
const E = (n, f = (x) => x) => (v) => enc(f(s(v, n)));
const KINDS = {
  licenses: { table: 'keep_licenses', kind: 'License', label: (r) => r.name, need: 'name',
    inputs: { name: ['name', T(150)], expires_on: ['expires_on', (v) => (v ? isoDate(v) : null)], note: ['note', T(1000)] } },
  certs: { table: 'keep_certs', kind: 'Cert', label: (r) => `${r.tab}: ${r.c1 || ''}`,
    inputs: { tab: ['tab', (v) => (['Office', 'Daniel', 'Hailey'].includes(v) ? v : 'Office')], c1: ['c1', T(150)], c2: ['c2_enc', E(500)], c3: ['c3_enc', E(500)] } },
  bank: { table: 'keep_bank', kind: 'Bank account', label: (r) => `${r.owner} ${r.bank || ''}`, need: 'owner',
    inputs: { owner: ['owner', T(80)], bank: ['bank', T(120)], ein: ['ein_enc', E(60), 1], routing: ['routing_enc', E(60), 1], account: ['account_enc', E(60), 1] } },
  plans: { table: 'keep_plans', kind: 'Plan', label: (r) => r.name, need: 'name',
    inputs: { name: ['name', T(150)], conf: ['conf_enc', E(120), 1], eff: ['eff', T(10)], pin: ['pin_enc', E(30, pinRule), 1] } },
  subs: { table: 'keep_subs', kind: 'Subscription', label: (r) => r.name, need: 'name',
    inputs: { name: ['name', T(150)], period: ['period', (v) => (['Monthly', 'Quarterly', 'Annually', 'One time'].includes(v) ? v : 'Monthly')],
      renewal: ['renewal', T(150)], amount: ['amount', money], account: ['account', T(200)], note: ['note', T(2000)] } },
};
const kindOf = (k) => { const d = KINDS[k]; if (!d) throw new HttpError(404, 'Not found'); return d; };
const secretCols = (d) => Object.fromEntries(Object.entries(d.inputs).filter(([, x]) => x[2]).map(([n, x]) => [n, x[0]]));

function view(k, r) {
  const o = { ...r };
  if (k === 'certs') { o.c2 = dec(r.c2_enc); o.c3 = dec(r.c3_enc); }
  for (const [name, col] of Object.entries(secretCols(KINDS[k]))) o[name] = mask(dec(r[col]));
  for (const key of Object.keys(o)) if (key.endsWith('_enc')) delete o[key];
  return o;
}

export async function keepAll(user) {
  if (!isAdmin(user)) throw new HttpError(403, 'Not allowed for your role');
  const sql = db(); const out = {};
  for (const [k, d] of Object.entries(KINDS)) {
    const rows = await sql`select * from ${sql(d.table)} order by ${k === 'licenses' ? sql`expires_on nulls last,` : sql``} sort, id`;
    out[k] = rows.map((r) => view(k, r));
  }
  return out;
}

export async function keepSave(user, k, id, body) {
  const d = kindOf(k); const sql = db(); const f = {};
  for (const [name, [col, conv, secret]] of Object.entries(d.inputs)) {
    if (id && !(name in body)) continue;                                        // not sent: not changed
    if (id && secret && /^\u2022\u2022\u2022\u2022/.test(String(body[name] || ''))) continue;   // still masked: not changed
    f[col] = conv(body[name]);
  }
  if (d.need && (!id || d.need in f) && !f[d.need]) throw new HttpError(400, 'Enter a name');
  f.updated_at = new Date(); f.updated_by = user.display_name;
  if (id) {
    const r = await sql`update ${sql(d.table)} set ${sql(f)} where id=${id} returning id`;
    if (!r.length) throw new HttpError(404, 'Not found');
  } else {
    const [{ n }] = await sql`select coalesce(max(sort), 0) + 1 as n from ${sql(d.table)}`;
    [{ id }] = await sql`insert into ${sql(d.table)} ${sql({ ...f, sort: n })} returning id`;
  }
  await audit(sql, user, 'save', d.table, id, null, null);
  const [row] = await sql`select * from ${sql(d.table)} where id=${id}`;
  return view(k, row);
}

export async function keepOrder(user, k, body) {
  const d = kindOf(k); const ids = (Array.isArray(body.ids) ? body.ids : []).map(Number).filter(Boolean);
  const sql = db();
  await sql.begin(async (t) => { for (let i = 0; i < ids.length; i++) await t`update ${t(d.table)} set sort=${i + 1} where id=${ids[i]}`; });
  return { ok: true };
}

export async function keepDelete(user, k, id) {
  const d = kindOf(k);
  return db().begin(async (t) => {
    const [r] = await t`select * from ${t(d.table)} where id=${id}`;
    if (!r) throw new HttpError(404, 'Not found');
    return toBin(t, user, { section: 'keep', kind: d.kind, label: d.label(r), table: d.table, id });
  });
}

// Show one hidden value (written in the Audit log)
// Show / Copy a secret: the user's own password is asked every time (5 wrong = locked like a wrong login)
async function checkPassword(sql, user, password) {
  const [u] = await sql`select id, pw_hash, lock_until from users where id=${user.id}`;
  if (!u) throw new HttpError(401, 'Not logged in');
  if (u.lock_until && new Date(u.lock_until) > new Date()) throw new HttpError(423, 'Too many wrong tries. Locked for a while.');
  if (await bcrypt.compare(String(password || ''), u.pw_hash)) { await sql`update users set failed_count=0 where id=${u.id}`; return; }
  const [r] = await sql`update users set
      failed_count = case when failed_count + 1 >= 5 then 0 else failed_count + 1 end,
      lock_until = case when failed_count + 1 >= 5 then now() + least(15 * power(2, lock_level), 1440) * interval '1 minute' else lock_until end,
      lock_level = case when failed_count + 1 >= 5 then least(lock_level + 1, 7) else lock_level end
    where id=${u.id} returning failed_count`;
  await audit(sql, user, 'show_denied', 'user', u.id, null, null);
  if (r.failed_count === 0) { await sql`delete from sessions where user_id=${u.id}`; throw new HttpError(423, 'Too many wrong tries. Locked for a while.'); }
  throw new HttpError(403, `Wrong password (${5 - r.failed_count} tries left)`);
}

export async function keepReveal(user, k, id, field, body = {}) {
  const d = kindOf(k); const col = secretCols(d)[field];
  if (!col) throw new HttpError(400, 'Bad field');
  const sql = db();
  await checkPassword(sql, user, body.password);
  const [r] = await sql`select ${sql(col)} as v, ${sql(k === 'bank' ? 'owner' : 'name')} as who from ${sql(d.table)} where id=${id}`;
  if (!r) throw new HttpError(404, 'Not found');
  await audit(sql, user, 'show', d.table, id, null, { field, of: r.who });
  return { value: dec(r.v) };
}

// licenses ending within 60 days (Home, admin)
export async function licenseAlerts() {
  return db()`select id, name, expires_on::text as expires_on, (expires_on - (now() at time zone 'America/Los_Angeles')::date) as days
    from keep_licenses where expires_on is not null and expires_on <= (now() at time zone 'America/Los_Angeles')::date + 60 order by expires_on`;
}

// ---------- Free notes (sheets): everyone ----------
const MAX_SHEET = 1500000;
// v92.4: Notes tabs are personal - every call is limited to the logged-in person (owner_id).
export async function sheetList(user) {
  const sql = db();
  let rows = await sql`select id, name, sort, version, updated_at, updated_by from keep_sheets where owner_id=${user.id} order by sort, id`;
  if (!rows.length) {
    await sql`insert into keep_sheets (name, sort, owner_id, updated_by) values ('Notes', 1, ${user.id}, ${user.display_name})`;
    rows = await sql`select id, name, sort, version, updated_at, updated_by from keep_sheets where owner_id=${user.id} order by sort, id`;
  }
  return rows;
}
export async function sheetGet(user, id) {
  const [r] = await db()`select * from keep_sheets where id=${id} and owner_id=${user.id}`;
  if (!r) throw new HttpError(404, 'Not found');
  const raw = r.data_enc ? dec(r.data_enc) : '';
  // v79: unreadable (encryption key problem) = refuse, so an empty sheet is never saved over the real one
  if (isDecFail(raw)) throw new HttpError(409, 'This tab could not be read (encryption key problem). Nothing was changed - tell the admin.');
  let data = {}; try { data = raw ? JSON.parse(raw) : {}; } catch { data = {}; }
  return { id: r.id, name: r.name, version: r.version, updated_at: r.updated_at, updated_by: r.updated_by, data };
}
export async function sheetCreate(user, body) {
  const sql = db();
  const name = s(body.name, 60) || 'New tab';
  const [{ n }] = await sql`select coalesce(max(sort), 0) + 1 as n from keep_sheets where owner_id=${user.id}`;
  const [r] = await sql`insert into keep_sheets (name, sort, owner_id, updated_by) values (${name}, ${n}, ${user.id}, ${user.display_name}) returning id`;
  await audit(sql, user, 'create', 'keep_sheet', r.id, null, { name });
  return { id: r.id };
}
export async function sheetSave(user, id, body) {
  const sql = db(); const upd = {};
  if ('name' in body) { upd.name = s(body.name, 60); if (!upd.name) throw new HttpError(400, 'Enter a name'); }
  if ('data' in body) {
    const txt = JSON.stringify(body.data || {});
    if (txt.length > MAX_SHEET) throw new HttpError(400, 'This tab is too big - move some of it to a new tab');
    upd.data_enc = enc(txt);
  }
  if (!Object.keys(upd).length) return { ok: true };
  const ver = Number(body.version) || 0;
  const r = await sql`update keep_sheets set ${sql({ ...upd, updated_at: new Date(), updated_by: user.display_name })}, version = version + 1
    where id=${id} and owner_id=${user.id} ${'data' in body && !body.force ? sql`and version=${ver}` : sql``} returning version, updated_at`;
  if (!r.length) {
    const [x] = await sql`select updated_by from keep_sheets where id=${id} and owner_id=${user.id}`;
    if (!x) throw new HttpError(404, 'This tab was deleted');
    throw new HttpError(409, `${x.updated_by || 'Someone'} changed this tab just now. Reload to see their change.`);
  }
  return { version: r[0].version, updated_at: r[0].updated_at };
}
export async function sheetDelete(user, id) {
  return db().begin(async (t) => {
    const [r] = await t`select name from keep_sheets where id=${id} and owner_id=${user.id}`;
    if (!r) throw new HttpError(404, 'Not found');
    const [{ n }] = await t`select count(*)::int as n from keep_sheets where owner_id=${user.id}`;
    if (n <= 1) throw new HttpError(400, 'Keep at least one tab');
    return toBin(t, user, { section: 'keep', kind: 'Free notes tab', label: r.name, table: 'keep_sheets', id });
  });
}
export async function sheetOrder(user, body) {
  const ids = (Array.isArray(body.ids) ? body.ids : []).map(Number).filter(Boolean);
  await db().begin(async (t) => { for (let i = 0; i < ids.length; i++) await t`update keep_sheets set sort=${i + 1} where id=${ids[i]} and owner_id=${user.id}`; });
  return { ok: true };
}

// ---------- Plannings ----------
export async function planList() {
  return db()`select id, plan_no, client_name, plan_date::text as plan_date, fees, planner, (doc_enc is not null) as has_doc, doc_at, doc_by, created_by
    from plannings order by plan_no desc, id desc`;
}
const pFields = (b) => ({ client_name: s(b.client_name, 200), plan_date: b.plan_date ? isoDate(b.plan_date) : null, fees: money(b.fees), planner: s(b.planner, 80) });
export async function planSave(user, id, body) {
  const sql = db(); const f = pFields(body);
  if (!f.client_name) throw new HttpError(400, 'Enter the client name');
  if (id) {
    const r = await sql`update plannings set ${sql({ ...f, updated_at: new Date(), updated_by: user.display_name })} where id=${id} returning id`;
    if (!r.length) throw new HttpError(404, 'Not found');
  } else {
    // v79: Planning # = next number of a counter that never goes back (a deleted number is never given again)
    id = await sql.begin(async (t) => {
      await t`select pg_advisory_xact_lock(hashtext('pb_plan_no'))`;
      let n = 0;
      for (let i = 0; i < 200 && !n; i++) {
        const [{ v }] = await t`select nextval('plan_no_seq')::int as v`;
        const [used] = await t`select 1 from plannings where plan_no=${v} limit 1`;
        if (!used) n = v;
      }
      const [r] = await t`insert into plannings ${t({ ...f, plan_no: n || null, created_by: user.display_name })} returning id`;
      return r.id;
    });
  }
  await audit(sql, user, 'save', 'planning', id, null, { client: f.client_name });
  return { id };
}
export async function planDelete(user, id) {
  return db().begin(async (t) => {
    const [r] = await t`select plan_no, client_name from plannings where id=${id}`;
    if (!r) throw new HttpError(404, 'Not found');
    return toBin(t, user, { section: 'plannings', kind: 'Planning', label: `#${r.plan_no} ${r.client_name}`, table: 'plannings', id });
  });
}
export async function planDoc(id) {
  const [r] = await db()`select id, plan_no, client_name, plan_date::text as plan_date, fees, planner, doc_enc, doc_at, doc_by from plannings where id=${id}`;
  if (!r) throw new HttpError(404, 'Not found');
  const { doc_enc: e, ...o } = r;
  return { ...o, html: e ? dec(e) : '' };
}
const MAX_DOC = 3500000;
// the page cleans the HTML before sending; here: size, and no script / event handlers / javascript: as a 2nd guard
export async function planDocSave(user, id, body) {
  let html = String(body.html || '');
  if (html.length > MAX_DOC) throw new HttpError(400, 'The summary is too big (pictures?) - remove some pictures');
  html = html.replace(/<\s*(script|style|iframe|object|embed|form|link|meta)[\s\S]*?(<\/\s*\1\s*>|$)/gi, '')
    .replace(/\son\w+\s*=\s*("[^"]*"|'[^']*'|[^\s>]+)/gi, '').replace(/javascript:/gi, '');
  const sql = db();
  const r = await sql`update plannings set doc_enc=${html.trim() ? enc(html) : null}, doc_at=now(), doc_by=${user.display_name} where id=${id} returning doc_at, doc_by`;
  if (!r.length) throw new HttpError(404, 'Not found');
  return r[0];
}

// Admin imports the Keep data once from a file kept on the computer (secret numbers never go into the code).
// body = { licenses:[{name, expires_on, note}], subs:[{name, period, renewal, amount, account, note}], certs:[{tab, c1, c2, c3}] }
// Same name (licenses / subs) or same tab + item (certs) already there: certs fill their empty numbers, the others are skipped.
export async function keepImport(user, body) {
  const sql = db(); const out = { licenses: 0, subs: 0, certs: 0, skipped: 0 };
  const same = (a, b) => String(a || '').trim().toLowerCase() === String(b || '').trim().toLowerCase();
  for (const k of ['licenses', 'subs']) {
    const have = await sql`select name, renewal from ${sql(KINDS[k].table)}`.catch(() => sql`select name from ${sql(KINDS[k].table)}`);
    for (const x of Array.isArray(body[k]) ? body[k] : []) {
      if (have.some((h) => same(h.name, x.name) && (k !== 'subs' || same(h.renewal, x.renewal)))) { out.skipped++; continue; }
      await keepSave(user, k, null, x); out[k]++;
    }
  }
  const certs = await sql`select id, tab, c1, c2_enc, c3_enc from keep_certs`;
  for (const x of Array.isArray(body.certs) ? body.certs : []) {
    const m = certs.find((c) => c.tab === x.tab && (same(c.c1, x.c1) || (x.match && same(c.c1, x.match))));
    if (!m) { await keepSave(user, 'certs', null, x); out.certs++; continue; }
    const upd = {};
    if (x.c1 && !same(m.c1, x.c1)) upd.c1 = x.c1;
    if (x.c2 && !dec(m.c2_enc)) upd.c2 = x.c2;
    if (x.c3 && !dec(m.c3_enc)) upd.c3 = x.c3;
    if (Object.keys(upd).length) { await keepSave(user, 'certs', m.id, upd); out.certs++; } else out.skipped++;
  }
  await audit(sql, user, 'import', 'keep', null, null, out);
  return out;
}
