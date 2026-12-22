// v24.2: sign-in throttle by IP + username (like Pub Club v81). Counts the attempt BEFORE checking the password,
// so 50 parallel guesses cannot all get through. 5 wrong tries for one username from one IP -> wait 1, 2, 4 ... 30 min.
// 30 tries / hour from one IP (any username) -> wait. A success clears the username counter.
// The IP comes from Netlify's context.ip (never from a header the visitor can fake).
import { db, HttpError } from './core.mjs';

const U_LIMIT = 5, IP_LIMIT = 30;
const ukey = (ip, uname) => `u|${ip}|${String(uname || '').trim().toLowerCase().slice(0, 40)}`;
const akey = (ip) => `a|${ip}`;

async function bump(sql, k) {
  const [r] = await sql`insert into login_throttle (k, fails, level, at) values (${k}, 1, 0, now())
    on conflict (k) do update set
      fails = case when login_throttle.at < now() - interval '1 hour' then 1 else login_throttle.fails + 1 end,
      at = now()
    returning fails, level, (until is not null and until > now()) as locked, coalesce(extract(epoch from (until - now()))::int, 0) as wait`;
  return r;
}
async function lockNow(sql, k) {
  const [r] = await sql`update login_throttle set until = now() + least(power(2, level), 30) * interval '1 minute', level = least(level + 1, 6), fails = 0
    where k = ${k} returning extract(epoch from (until - now()))::int as wait`;
  return r ? r.wait : 60;
}

// Call before checking a password. Throws 429 when blocked. Returns a ticket for fail() / ok().
export async function enter(ip, uname) {
  const sql = db();
  if (Math.random() < 0.05) await sql`delete from login_throttle where at < now() - interval '1 day'`.catch(() => {});
  const tk = { ip, uk: ukey(ip, uname), ak: ip && ip !== 'unknown' ? akey(ip) : null };
  tk.u = await bump(sql, tk.uk);
  tk.a = tk.ak ? await bump(sql, tk.ak) : null;
  let wait = 0;
  if (tk.u.locked) wait = tk.u.wait;
  else if (tk.u.fails > U_LIMIT) wait = await lockNow(sql, tk.uk);
  if (tk.a) {
    if (tk.a.locked) wait = Math.max(wait, tk.a.wait);
    else if (tk.a.fails > IP_LIMIT) wait = Math.max(wait, await lockNow(sql, tk.ak));
  }
  if (wait > 0) throw new HttpError(429, `Too many attempts. Please wait ${Math.max(1, Math.ceil(wait / 60))} min and try again.`);
  return tk;
}
// Wrong password. Returns true when this try started a lock (caller may react, e.g. end sessions).
export async function fail(tk) {
  const sql = db(); let locked = false;
  if (tk.u.fails >= U_LIMIT) { await lockNow(sql, tk.uk); locked = true; }
  if (tk.a && tk.a.fails >= IP_LIMIT) await lockNow(sql, tk.ak);
  return locked;
}
export async function ok(tk) {
  const sql = db();
  await sql`delete from login_throttle where k = ${tk.uk}`;
  if (tk.ak) await sql`update login_throttle set fails = greatest(fails - 1, 0) where k = ${tk.ak}`;
}
export async function clearAll() { await db()`delete from login_throttle`; }
