// Pub Club CRM - single API function. Every request goes to /api/...
import bcrypt from 'bcryptjs';
import crypto from 'node:crypto';
import {
  db, json, HttpError, requireUser, requireRole, createSession, cookieHeader, isChatApp, appOf, audit, s, dec, isDecFail, logError, errRef,
} from '../lib/core.mjs';
import * as PII from '../lib/pii.mjs';
import * as R from '../lib/rules.mjs';
import * as C from '../lib/clients.mjs';
import * as L from '../lib/lists.mjs';
import * as A from '../lib/admin.mjs';
import * as W from '../lib/work.mjs';
import * as H from '../lib/home.mjs';
import * as F from '../lib/fun.mjs';
import * as T from '../lib/track.mjs';
import * as K from '../lib/keep.mjs';
import * as MN from '../lib/mynotes.mjs';
import * as TR from '../lib/trash.mjs';
import * as V from '../lib/verif.mjs';
import * as CH from '../lib/chat.mjs';
import * as RN from '../lib/recnotes.mjs';

const DUMMY_HASH = '$2a$10$c5w3A/iP.Nz2R0t0kPqxZ.ePVDX4qlS0yi0wvUulgrpcYeICZUreG';
const env = (k) => (globalThis.Netlify?.env?.get?.(k)) ?? process.env[k];

// ---------- auth ----------
// v81 sign-in rules:
//  - one message for a wrong username OR a wrong password (nobody can find out which usernames exist);
//  - wait PER USERNAME ON EACH COMPUTER: 5 wrong tries in a row = wait 1 minute, then 2, 4 ... up to 30 minutes.
//    The others on the same computer / office network can still sign in (v79 made the whole office wait);
//  - one computer with 30 wrong tries in 1 hour (any usernames: someone guessing names) = that computer waits 30 minutes;
//  - an account (not an admin) is locked after 10 wrong tries in a row (15 min, then 30, 60 ... up to 24 h; an admin can unlock it);
//  - an ADMIN account is never locked (only the per-computer wait applies).
const WRONG = 'Wrong username or password';
const USER_IP_FREE = 5;       // wrong tries of one username on one computer before waiting
const IP_MAX_HOUR = 30;       // wrong tries of one computer in 1 hour (all usernames) before the whole computer waits
const USER_FREE = 10;         // wrong tries per account before the lock (not admins)
const ipOf = (req, ctx) => String(ctx?.ip || req.headers.get('x-nf-client-connection-ip') || (req.headers.get('x-forwarded-for') || '').split(',')[0] || 'unknown').trim().slice(0, 64);
const laTime = (d) => new Date(d).toLocaleTimeString('en-US', { timeZone: 'America/Los_Angeles', hour: 'numeric', minute: '2-digit' });
const kUser = (ip, uname) => `u|${ip}|${String(uname || '').toLowerCase().slice(0, 40)}`;
const kIp = (ip) => `a|${ip}`;

async function ipWait(sql, ip, uname) {
  const rows = await sql`select ip, until from login_throttle where ip in ${sql([kUser(ip, uname), kIp(ip)])} and until > now() order by until desc`;
  if (rows[0]) throw new HttpError(429, `Too many wrong tries. Please wait until ${laTime(rows[0].until)} and try again.`);
}
async function ipFail(sql, ip, uname) {
  // this username on this computer: 5 in a row -> 1, 2, 4 ... 30 minutes
  await sql`insert into login_throttle as x (ip, uname, ip_addr, fails, until, updated_at) values (${kUser(ip, uname)}, ${String(uname || '').slice(0, 40)}, ${ip}, 1, null, now())
    on conflict (ip) do update set
      fails = case when x.updated_at < now() - interval '1 day' then 1 else x.fails + 1 end,
      until = case when x.updated_at >= now() - interval '1 day' and x.fails + 1 >= ${USER_IP_FREE}
                   then now() + least(power(2, x.fails + 1 - ${USER_IP_FREE}), 30) * interval '1 minute' else null end,
      updated_at = now()`;
  // the whole computer: 30 wrong tries within 1 hour (any usernames) -> 30 minutes
  await sql`insert into login_throttle as x (ip, uname, ip_addr, fails, until, updated_at) values (${kIp(ip)}, null, ${ip}, 1, null, now())
    on conflict (ip) do update set
      fails = case when x.updated_at < now() - interval '1 hour' then 1 else x.fails + 1 end,
      until = case when x.updated_at >= now() - interval '1 hour' and x.fails + 1 >= ${IP_MAX_HOUR} then now() + interval '30 minutes' else x.until end,
      updated_at = now()`;
}

async function login(req, ctx) {
  const body = await req.json().catch(() => ({}));
  const username = s(body.username, 40) || '';
  const password = String(body.password || '');
  const sql = db();
  const ip = ipOf(req, ctx);
  await ipWait(sql, ip, username);
  const [u] = await sql`select * from users where lower(username)=lower(${username})`;
  if (!u || !u.active) {
    await bcrypt.compare(password, DUMMY_HASH);
    await ipFail(sql, ip, username);
    throw new HttpError(401, WRONG);
  }
  if (u.role !== 'admin' && u.lock_until && new Date(u.lock_until) > new Date()) {
    await ipFail(sql, ip, username);
    throw new HttpError(423, `This account is locked for a while after many wrong tries (until ${laTime(u.lock_until)}). An admin can unlock it in Settings > Security.`);
  }
  const ok = await bcrypt.compare(password, u.pw_hash);
  if (!ok) {
    await ipFail(sql, ip, username);
    if (u.role === 'admin') {
      await sql`update users set failed_count = failed_count + 1 where id=${u.id}`;   // counted (shown in Settings), never locked
    } else {
      await sql`update users set
          failed_count = case when failed_count + 1 >= ${USER_FREE} then 0 else failed_count + 1 end,
          lock_until = case when failed_count + 1 >= ${USER_FREE} then now() + least(15 * power(2, lock_level), 1440) * interval '1 minute' else lock_until end,
          lock_level = case when failed_count + 1 >= ${USER_FREE} then least(lock_level + 1, 7) else lock_level end
        where id=${u.id}`;
    }
    await audit(sql, { id: u.id, display_name: u.display_name }, 'login_failed', 'user', u.id, null, { ip });
    throw new HttpError(401, WRONG);
  }
  if (u.role === 'chat' && !isChatApp(req)) throw new HttpError(403, 'This account is for the Chat app only: open pb.fsma.team/chat.html');
  await sql`update users set failed_count=0, lock_level=0, lock_until=null, last_login_at=now() where id=${u.id}`;
  await sql`delete from login_throttle where ip=${kUser(ip, username)}`;
  await sql`delete from sessions where expires_at < now() or (not no_idle and last_seen < now() - interval '1 day')`;
  const chatApp = appOf(req) || false;   // 'chat' | false
  const sess = await createSession(u.id, u.role, chatApp, { ua: req.headers.get('user-agent'), ip });
  await audit(sql, u, 'login', 'user', u.id, null, null);
  return json({ ok: true }, 200, { 'set-cookie': cookieHeader(sess.token, sess.maxAge, chatApp) });
}

// Everyone: only "is it up". Admin (logged in): which settings are present (never their values), database, encryption check.
async function health(req) {
  let admin = false;
  try { const u = await requireUser(req); admin = u.role === 'admin'; } catch { admin = false; }
  let dbOk = false; let n = null;
  try { [n] = await db()`select (select count(*)::int from users) as users, (select count(*)::int from contacts) as contacts`; dbOk = true; } catch (e) {
    if (admin) return json({ ok: false, database: 'ERROR: ' + String(e.message || e).replace(/postgres(ql)?:\/\/[^\s]+/g, '[url]').slice(0, 200) });
  }
  const ENC_KEY_ok = (() => { try { return Buffer.from(env('ENC_KEY') || '', 'base64').length === 32; } catch { return false; } })();
  if (!admin) {
    // before the first admin exists (first setup), the list of missing settings is shown so the setup can be checked
    if (dbOk && n.users > 0) return json({ ok: dbOk && ENC_KEY_ok, database: 'connected', more: 'log in as an admin to see the details' });
  }
  const out = {
    ok: dbOk && ENC_KEY_ok,
    DATABASE_URL: !!env('DATABASE_URL'), ENC_KEY: !!env('ENC_KEY'), SETUP_CODE: !!env('SETUP_CODE'),
    CHAT_PEPPER: !!env('CHAT_PEPPER'), SUPABASE_URL: !!env('SUPABASE_URL'), SUPABASE_ANON_KEY: !!env('SUPABASE_ANON_KEY'),
    SUPABASE_SERVICE_KEY: !!env('SUPABASE_SERVICE_KEY'), VAPID_PUBLIC_KEY: !!env('VAPID_PUBLIC_KEY'), VAPID_PRIVATE_KEY: !!env('VAPID_PRIVATE_KEY'),
    ENC_KEY_ok,
    database: dbOk ? 'connected' : 'ERROR',
  };
  if (!ENC_KEY_ok) out.ENC_KEY_help = 'Open /keygen.html on this site to make a key';
  if (!admin) return json(out);
  out.users = n?.users; out.tables = dbOk ? 'ok' : 'ERROR';
  out.chat_storage = await CH.storageHealth().catch((e) => 'ERROR: ' + e.message);
  out.files_storage = await W.filesHealth().catch((e) => 'ERROR: ' + e.message);
  // v79: does ENC_KEY open the data that is already saved? (a wrong key = "[cannot decrypt]" everywhere)
  try {
    const [x] = await db()`select ssn_enc from persons where ssn_enc is not null limit 1`;
    out.enc_key_matches_data = x ? !isDecFail(dec(x.ssn_enc)) : 'no encrypted data yet';
  } catch { out.enc_key_matches_data = 'not checked'; }
  out.plain_personal_data_left = await PII.plainLeft().catch(() => 'not checked');
  return json(out);
}

// first admin: only when there is no user yet. The code check takes the same time whatever is typed.
async function setup(req) {
  const body = await req.json().catch(() => ({}));
  const code = (env('SETUP_CODE') || '').trim();
  if (!code) throw new HttpError(500, 'SETUP_CODE is not set on Netlify yet (add it, then redeploy)');
  const a = crypto.createHash('sha256').update(String(body.code || '').trim()).digest();
  const b = crypto.createHash('sha256').update(code).digest();
  if (!crypto.timingSafeEqual(a, b)) throw new HttpError(403, 'Wrong setup code (it is case-sensitive)');
  const sql = db();
  // one at a time: two setups at the same moment cannot both make an admin
  return sql.begin(async (t) => {
    await t`select pg_advisory_xact_lock(hashtext('pb_setup'))`;
    const [{ n }] = await t`select count(*)::int as n from users`;
    if (n > 0) throw new HttpError(400, 'Setup already done');
    await A.createUser(null, { ...body, role: 'admin' }, t);
    return json({ ok: true });
  });
}

// ---------- v79: Settings > Security ----------
const SCHEMA_NEED = 39;   // sql/39-update.sql (v89)
// v82: Settings > Security is loaded part by part (v81 loaded everything in one call and it hung on the real data).
// Every part has its own time limit and writes how long it took in the Netlify log ("security <part> 123ms").
const withLimit = (p, ms, what) => Promise.race([p, new Promise((_, rej) => setTimeout(() => rej(new HttpError(504, `${what} took more than ${ms / 1000} seconds`)), ms))]);
const SEC_PARTS = {
  async signin(sql) {
    const throttle = await sql`select ip as key, uname, ip_addr, fails, until, updated_at from login_throttle
        where updated_at > now() - interval '1 day' and (fails > 0 or until > now()) order by updated_at desc limit 50`;
    const locked = await sql`select id, username, display_name, lock_until, failed_count from users where active and lock_until > now() order by lock_until desc`;
    return { throttle: throttle.map((r) => ({ ...r, kind: String(r.key).startsWith('a|') ? 'computer' : 'user' })), locked };
  },
  async errors(sql) {
    const errors = await sql`select id, ref, src, place, message, left(detail, 600) as detail, user_name, times, first_at, last_at, fixed_at, fixed_by from app_errors
        where last_at > now() - interval '30 days' order by (fixed_at is null) desc, last_at desc limit 100`;
    return { errors, errors_open: errors.filter((x) => !x.fixed_at).length };
  },
  async sessions(sql, user) {
    const sessions = await sql`select s.id, s.ua, s.ip, s.created_at, s.last_seen, (s.token_hash = ${user.token_hash}) as me, u.display_name, u.username
        from sessions s join users u on u.id = s.user_id
        where s.expires_at > now() and s.last_seen > now() - interval '30 days' and (s.no_idle or s.last_seen > now() - interval '60 minutes')
        order by s.last_seen desc limit 60`;
    return { sessions };
  },
  async data(sql) {
    const [plain_left, files] = [await PII.plainLeft(), await W.filesState()];
    let enc_key_ok = null;
    const [x] = await sql`select ssn_enc from persons where ssn_enc is not null limit 1`;
    if (x) enc_key_ok = !isDecFail(dec(x.ssn_enc));
    return { plain_left, files, enc_key_ok };
  },
  async system(sql) {
    const [ver] = await sql`select value from app_state where key = 'schema_version'`;
    const env1 = (k) => !!env(k);
    return { schema: ver?.value ? Number(ver.value) : null, schema_need: SCHEMA_NEED,
      realtime: env1('SUPABASE_URL') && env1('SUPABASE_ANON_KEY') && env1('SUPABASE_SERVICE_KEY') && env1('CHAT_PEPPER'),
      push: env1('VAPID_PUBLIC_KEY') && env1('VAPID_PRIVATE_KEY'), storage: env1('SUPABASE_URL') && env1('SUPABASE_SERVICE_KEY') };
  },
};
async function securityPart(user, part) {
  const fn = SEC_PARTS[part]; if (!fn) throw new HttpError(404, 'Not found');
  const t0 = Date.now();
  try { return await withLimit(fn(db(), user), 8000, part); } finally { console.log(`security ${part} ${Date.now() - t0}ms`); }
}
// v81: errors from the web page (window.onerror / unhandled promise). A page sends at most a few; the same error is counted, not repeated.
async function clientError(user, body) {
  const ref = errRef('W');
  await logError({ ref, src: 'web', place: s(body.page, 200) || '', message: s(body.message, 500) || 'Unknown error', detail: s(body.stack, 2000), user });
  return { ok: true, ref };
}
// encrypts what is still in clear text, a batch per click (the page repeats until nothing is left)
async function piiMigrate(user) {
  const t0 = Date.now(); let done = 0;
  for (const t of ['persons', 'mc_folders', 'relations']) {
    while (Date.now() - t0 < 6000) { const n = await PII.sweep(t, 800); done += n; if (!n) break; }
  }
  const left = await PII.plainLeft();
  if (done) await audit(db(), user, 'encrypt', 'personal_data', null, null, { rows: done, left });
  return { done, left };
}

async function me(user) {
  if (user.role === 'chat') return { user: { id: user.id, username: user.username, display_name: user.display_name, role: user.role }, lists: {}, agents: [], due_reminders: await CH.dueChatReminders(user.id).catch(() => 0), trang_open: 0 };
  const lists = await A.getLists();
  const [{ n, t, rn }] = await db()`select (select count(*)::int from reminders r join notes nn on nn.id=r.note_id join clients c on c.id=r.client_id
       where r.remind_on <= (now() at time zone 'America/Los_Angeles')::date and nn.deleted_at is null and c.deleted_at is null
         and (r.created_by_id = ${user.id} or (r.created_by_id is null
           and extensions.unaccent(lower(trim(r.created_by))) = extensions.unaccent(lower(trim(${user.display_name})))))) as n,
    (select count(*)::int from delegate where deleted_at is null and not done) as t,
    (select count(*)::int from rec_notes x where x.created_by_id = ${user.id} and x.remind_on <= (now() at time zone 'America/Los_Angeles')::date
       and not x.rem_done and x.deleted_at is null) as rn`;
  const chatDue = await CH.dueChatReminders(user.id).catch(() => 0);
  const agents = (await db()`select display_name from users where active and role not in ('backoffice', 'chat') order by display_name`).map((r) => r.display_name);
  const errorsOpen = user.role === 'admin' ? (await db()`select count(*)::int as n from app_errors where fixed_at is null`.catch(() => [{ n: 0 }]))[0].n : 0;
  const prefs = await F.getPrefs(user.id).catch(() => ({ theme: 'pill', buddy: 'cat' }));   // v85: menu color + Home buddy
  return { user: { id: user.id, username: user.username, display_name: user.display_name, role: user.role }, lists, agents, due_reminders: n + rn + chatDue, trang_open: t, rules: await R.getRules(), errors_open: errorsOpen, prefs };
}

async function changePassword(user, body) {
  const [u] = await db()`select pw_hash from users where id=${user.id}`;
  if (!(await bcrypt.compare(String(body.old || ''), u.pw_hash))) throw new HttpError(400, 'Current password is wrong');
  if (!body.new || String(body.new).length < 8) throw new HttpError(400, 'New password must be at least 8 characters');
  const h = await bcrypt.hash(String(body.new), 10);
  await db()`update users set pw_hash=${h} where id=${user.id}`;
  await db()`delete from sessions where user_id=${user.id} and token_hash<>${user.token_hash}`;
  await audit(db(), user, 'change_password', 'user', user.id, null, null);
  return { ok: true };
}

// ---------- routes ----------
// [method, pattern, handler(ctx), roles?]
const routes = [
  ['GET', '/me', (x) => me(x.user)],
  ['PUT', '/me/prefs', (x) => F.savePrefs(x.user, x.body)],   // v85
  // v79: Undo right after a delete (own deletes, 10 minutes)
  ['POST', '/undo', (x) => TR.undoRecent(x.user, x.body, A.restorePersons)],
  // v45b: the page says "the person is still working here" (mouse / keyboard / scroll in the last minutes)
  ['POST', '/alive', () => ({ ok: true })],
  ['POST', '/client-error', (x) => clientError(x.user, x.body)],   // v81
  ['POST', '/password', (x) => changePassword(x.user, x.body)],

  ['GET', '/clients', (x) => L.listClients(x.url)],
  ['POST', '/clients', (x) => C.createClient(x.user, x.body)],
  ['GET', '/clients/no/:n', async (x) => {
    const n = Number(x.p.n) || 0;
    const [c] = await db()`select c.id, c.client_no, p.first_name, p.last_name from persons p join clients c on c.id=p.client_id
      where p.client_no=${n} and p.deleted_at is null and c.deleted_at is null
      union all
      select c.id, c.client_no, p.first_name, p.last_name from clients c
      left join lateral (select * from persons pp where pp.client_id=c.id and pp.deleted_at is null order by pp.is_primary desc, pp.sort limit 1) p on true
      where c.client_no=${n} and c.deleted_at is null limit 1`;
    if (!c) throw new HttpError(404, 'Client # not found');
    return c;
  }],
  ['GET', '/clients/:id', (x) => C.getClient(x.id)],
  ['PUT', '/clients/:id', (x) => C.updateClient(x.user, x.id, x.body)],
  ['POST', '/clients/:id/convert-medicare', (x) => C.convertMedicare(x.user, x.id, x.body)],
  ['POST', '/clients/:id/persons/:pid/remove', (x) => C.removePerson(x.user, x.id, Number(x.p.pid), x.body)],
  ['DELETE', '/clients/:id/relations/:rid', (x) => C.removeOldRelation(x.user, x.id, Number(x.p.rid))],
  ['POST', '/clients/:id/move', (x) => C.moveToHousehold(x.user, x.id, x.body)],
  ['POST', '/clients/:id/link', (x) => C.linkMembers(x.user, x.id, x.body)],
  ['POST', '/clients/:id/links/:lid/remove', (x) => C.unlinkMember(x.user, x.id, Number(x.p.lid))],
  ['PUT', '/clients/:id/note-owner', (x) => C.setNoteOwner(x.user, x.id, x.body), ['admin']],
  ['GET', '/clients/:id/persons/:pid/note-suggest', (x) => C.noteSuggest(x.id, Number(x.p.pid)), ['admin']],
  ['POST', '/clients/:id/policies', (x) => db().begin((t) => C.insertPolicy(t, x.user, x.id, x.body)).then((id) => ({ id }))],
  ['POST', '/clients/:id/notes', (x) => C.addNote(x.user, x.id, x.body)],
  ['DELETE', '/clients/:id', (x) => A.bulkDelete(x.user, { entity: 'clients', ids: [x.id] }), ['admin']],

  ['PUT', '/policies/:id', (x) => C.updatePolicy(x.user, x.id, x.body)],
  ['DELETE', '/policies/:id', (x) => A.bulkDelete(x.user, { entity: 'policies', ids: [x.id] })],
  ['GET', '/policies', (x) => L.listPolicies(x.url)],

  ['PUT', '/notes/:id', (x) => C.updateNote(x.user, x.id, x.body)],
  ['DELETE', '/notes/:id', (x) => A.bulkDelete(x.user, { entity: 'notes', ids: [x.id] }), ['admin', 'backoffice']],
  ['POST', '/notes/:id/reminder', (x) => C.setReminder(x.user, x.id, x.body)],
  ['PUT', '/reminders/:id', (x) => C.updateReminder(x.user, x.id, x.body)],
  ['DELETE', '/reminders/:id', (x) => C.deleteReminder(x.user, x.id)],
  ['POST', '/reminders/:id/snooze', (x) => C.snoozeReminder(x.user, x.id, x.body)],
  ['GET', '/reminders', (x) => L.listReminders(x.url, x.user)],

  ['GET', '/search', (x) => L.smartSearch(x.url)],
  ['POST', '/clients/:id/member-ids', (x) => C.addMemberId(x.user, x.id, x.body)],
  ['PUT', '/member-ids/:id', (x) => C.updateMemberId(x.user, x.id, x.body)],
  ['DELETE', '/member-ids/:id', (x) => C.deleteMemberId(x.user, x.id)],
  ['GET', '/trang', (x) => W.listDelegate(x.url)],
  ['POST', '/trang', (x) => W.addDelegate(x.user, x.body)],
  ['PUT', '/trang/:id', (x) => W.updateDelegate(x.user, x.id, x.body)],
  ['GET', '/trang/:id/history', (x) => W.delegateHistory(x.id)],
  ['PUT', '/trang-status', (x) => W.setTrangStatus(x.user, x.body), ['backoffice']],
  ['GET', '/trang-contacts', () => W.listTrangContacts(), ['admin', 'backoffice']],
  ['POST', '/trang-contacts', (x) => W.saveTrangContact(x.user, null, x.body), ['admin', 'backoffice']],
  ['PUT', '/trang-contacts/order', (x) => W.orderTrangContacts(x.user, x.body), ['admin', 'backoffice']],
  ['PUT', '/trang-contacts/:id', (x) => W.saveTrangContact(x.user, x.id, x.body), ['admin', 'backoffice']],
  ['DELETE', '/trang-contacts/:id', (x) => W.deleteTrangContact(x.user, x.id), ['admin', 'backoffice']],
  ['GET', '/reminder-people', () => db()`select display_name as name from users where active and role in ('admin', 'staff', 'backoffice') order by 1`, ['admin']],   // v86: every person (pick one to see their reminders)
  ['DELETE', '/trang/:id', (x) => W.deleteDelegate(x.user, x.id, x.body)],
  ['GET', '/res/:tab', (x) => W.listResRows(x.user, x.p.tab)],
  ['POST', '/res', (x) => W.saveResRow(x.user, null, x.body), ['admin']],
  ['PUT', '/res/:id', (x) => W.saveResRow(x.user, x.id, x.body), ['admin']],
  ['DELETE', '/res/:id', (x) => W.deleteResRow(x.user, x.id), ['admin']],
  ['POST', '/res-section', (x) => W.renameSection(x.user, x.body), ['admin']],
  ['GET', '/files', (x) => W.listFiles(x.user)],
  ['POST', '/files', (x) => W.uploadFile(x.user, x.body), ['admin']],
  ['POST', '/files/:id/done', (x) => W.uploadDone(x.user, x.id), ['admin']],   // v79: upload straight to Storage finished
  ['POST', '/files/link', (x) => W.addLink(x.user, x.body), ['admin']],
  ['POST', '/files/seed', (x) => W.seedFiles(x.user), ['admin']],
  ['GET', '/files/:id/download', (x) => W.downloadFile(x.user, x.id)],
  ['DELETE', '/files/:id', (x) => W.deleteFile(x.user, x.id), ['admin']],
  ['GET', '/contacts', (x) => W.listContacts(x.user)],
  ['POST', '/contacts', (x) => W.saveContact(x.user, null, x.body), ['admin']],
  ['PUT', '/contacts/:id', (x) => W.saveContact(x.user, x.id, x.body), ['admin']],
  ['DELETE', '/contacts/:id', (x) => W.deleteContact(x.user, x.id), ['admin']],
  ['PUT', '/contacts-order', (x) => W.orderContacts(x.user, x.body), ['admin']],
  ['GET', '/verif', () => V.verifAll(), ['admin']],
  ['POST', '/verif', (x) => V.verifSave(x.user, null, x.body), ['admin']],
  ['POST', '/verif-special', (x) => V.verifSpecial(x.user, x.body), ['admin']],
  ['PUT', '/verif-lo', (x) => V.verifLo(x.user, x.body), ['admin']],
  ['PUT', '/verif/:id', (x) => V.verifSave(x.user, x.id, x.body), ['admin']],
  ['DELETE', '/verif/:id', (x) => V.verifDelete(x.user, x.id), ['admin']],
  ['POST', '/keep-import', (x) => K.keepImport(x.user, x.body), ['admin']],
  ['GET', '/keep', (x) => K.keepAll(x.user), ['admin']],
  ['POST', '/keep/reveal/:k/:id/:f', (x) => K.keepReveal(x.user, x.p.k, x.id, x.p.f, x.body), ['admin']],
  ['POST', '/keep/:k', (x) => K.keepSave(x.user, x.p.k, null, x.body), ['admin']],
  ['PUT', '/keep/:k/order', (x) => K.keepOrder(x.user, x.p.k, x.body), ['admin']],
  ['PUT', '/keep/:k/:id', (x) => K.keepSave(x.user, x.p.k, x.id, x.body), ['admin']],
  ['DELETE', '/keep/:k/:id', (x) => K.keepDelete(x.user, x.p.k, x.id), ['admin']],
  ['GET', '/sheets', (x) => K.sheetList(x.user)],
  ['POST', '/sheets', (x) => K.sheetCreate(x.user, x.body)],
  ['PUT', '/sheets-order', (x) => K.sheetOrder(x.user, x.body)],
  ['GET', '/sheets/:id', (x) => K.sheetGet(x.user, x.id)],
  ['PUT', '/sheets/:id', (x) => K.sheetSave(x.user, x.id, x.body)],
  ['DELETE', '/sheets/:id', (x) => K.sheetDelete(x.user, x.id)],
  ['GET', '/plannings', () => K.planList()],
  ['POST', '/plannings', (x) => K.planSave(x.user, null, x.body)],
  ['PUT', '/plannings/:id', (x) => K.planSave(x.user, x.id, x.body)],
  ['DELETE', '/plannings/:id', (x) => K.planDelete(x.user, x.id), ['admin']],
  ['GET', '/plannings/:id/doc', (x) => K.planDoc(x.id)],
  ['PUT', '/plannings/:id/doc', (x) => K.planDocSave(x.user, x.id, x.body)],
  // v86: Taxes > Resolution + notes pop-up (Resolution / ITIN / Trust / Life & IRA)
  ['GET', '/resolutions', () => RN.resList()],
  ['POST', '/resolutions', (x) => RN.resSave(x.user, null, x.body)],
  ['PUT', '/resolutions/:id', (x) => RN.resSave(x.user, x.id, x.body)],
  ['PUT', '/resolutions/:id/status', (x) => RN.resStatus(x.user, x.id, x.body)],
  ['PUT', '/resolutions/:id/pay', (x) => RN.resPay(x.user, x.id, x.body)],
  ['DELETE', '/resolutions/:id', (x) => RN.resDelete(x.user, x.id), ['admin']],
  ['POST', '/rnotes/:id/remdone', (x) => RN.noteRemDone(x.user, x.id)],
  ['GET', '/rnotes/:k/:id', (x) => RN.getNotes(x.user, x.p.k, x.id)],
  ['POST', '/rnotes/:k/:id', (x) => RN.addNote(x.user, x.p.k, x.id, x.body)],
  ['PUT', '/rnotes/:id', (x) => RN.updateNote(x.user, x.id, x.body)],
  ['DELETE', '/rnotes/:id', (x) => RN.deleteNote(x.user, x.id)],
  ['GET', '/trang-mine', (x) => W.myDelegates(x.user, x.url)],
  ['POST', '/trang/:id/unfollow', (x) => W.unfollowDelegate(x.user, x.id)],
  ['GET', '/home', (x) => H.getHome(x.user, x.url)],
  ['GET', '/leaders', () => H.getLeaders()],
  // v84: Home extras (Khen, poll, goals, quiz)
  ['GET', '/fun', (x) => F.getFun(x.user)],
  ['POST', '/fun/kudo', (x) => F.toggleKudo(x.user, x.body)],
  ['POST', '/fun/vote', (x) => F.votePoll(x.user, x.body)],
  ['POST', '/fun/poll', (x) => F.newPoll(x.user, x.body), ['admin']],
  ['PUT', '/fun/goals', (x) => F.saveGoals(x.user, x.body), ['admin']],
  ['POST', '/fun/quiz', (x) => F.answerQuiz(x.user, x.body)],
  ['GET', '/fun/hero', () => F.heroKudos()],
  ['POST', '/fun/hero', (x) => F.addHeroKudo(x.user, x.body)],
  ['DELETE', '/fun/hero/:id', (x) => F.deleteHeroKudo(x.user, x.id)],
  ['POST', '/fun/board', (x) => F.addBoardNote(x.user, x.body)],
  ['POST', '/fun/board/:id/like', (x) => F.likeBoardNote(x.user, x.id)],
  ['DELETE', '/fun/board/:id', (x) => F.deleteBoardNote(x.user, x.id)],
  ['GET', '/chat/leaders', () => H.getLeaders()],   // v76: badges in Chat (the Chat app account may only call /chat/...)
  ['POST', '/sched', (x) => H.savePeriod(x.user, null, x.body), ['admin']],
  ['PUT', '/sched/:id', (x) => H.savePeriod(x.user, x.id, x.body), ['admin']],
  ['DELETE', '/sched/:id', (x) => H.deletePeriod(x.user, x.id), ['admin']],
  ['POST', '/sched-rows', (x) => H.saveRow(x.user, null, x.body), ['admin']],
  ['PUT', '/sched-rows/:id', (x) => H.saveRow(x.user, x.id, x.body), ['admin']],
  ['DELETE', '/sched-rows/:id', (x) => H.deleteRow(x.user, x.id), ['admin']],
  ['POST', '/sched-order', (x) => H.orderRows(x.body), ['admin']],
  ['POST', '/sched/:id/copy', (x) => H.copyPeriod(x.user, x.id, x.body), ['admin']],
  ['PUT', '/sched-person', (x) => H.savePerson(x.user, x.body), ['admin']],
  ['POST', '/staff-phones', (x) => H.savePhone(x.user, null, x.body), ['admin']],
  ['PUT', '/staff-phones/:id', (x) => H.savePhone(x.user, x.id, x.body), ['admin']],
  ['DELETE', '/staff-phones/:id', (x) => H.deletePhone(x.user, x.id), ['admin']],
  ['POST', '/track/itin/:id/cancel', (x) => T.cancelItin(x.user, x.id, x.body)],
  ['POST', '/track/itin/:id/uncancel', (x) => T.uncancelItin(x.user, x.id)],
  ['POST', '/track/itin/:id/resent', (x) => T.resentItin(x.user, x.id, x.body)],
  ['POST', '/track/itin/:id/unresent', (x) => T.unresentItin(x.user, x.id)],
  ['GET', '/mc-commission', () => T.commissionDue(), ['admin']],
  ['POST', '/mc-commission/pay', (x) => T.payMany(x.user, x.body), ['admin']],
  ['GET', '/track/:k', (x) => T.list(x.user, x.p.k, x.url)],
  ['POST', '/track/:k', (x) => T.add(x.user, x.p.k, x.body)],
  ['PUT', '/track/:k/:id', (x) => T.update(x.user, x.p.k, x.id, x.body)],
  ['DELETE', '/track/:k/:id', (x) => T.remove(x.user, x.p.k, x.id), ['admin']],
  ['GET', '/mc/next-no', () => T.nextFolderPreview()],   // v79: the Folder # a new Medicare client will get
  ['GET', '/mc/lookup/:no', (x) => T.folderLookup(x.p.no)],
  ['GET', '/mc/folder/:no', (x) => T.getFolder(x.user, x.p.no)],
  ['POST', '/mc/folders', (x) => T.createFolder(x.user, x.body)],
  ['PUT', '/mc/folders/:id', (x) => T.updateFolder(x.user, x.id, x.body)],
  ['DELETE', '/mc/folders/:id', (x) => T.deleteFolder(x.user, x.id), ['admin']],
  ['POST', '/mc/folders/:id/notes', (x) => T.addFolderNote(x.user, x.id, x.body)],
  ['POST', '/mc/folders/:id/member-ids', (x) => T.addMcMemberId(x.user, x.id, x.body)],
  ['PUT', '/mc/member-ids/:id', (x) => T.updateMcMemberId(x.user, x.id, x.body)],
  ['DELETE', '/mc/member-ids/:id', (x) => T.deleteMcMemberId(x.user, x.id)],
  ['PUT', '/mc/notes/:id', (x) => T.updateFolderNote(x.user, x.id, x.body)],
  ['DELETE', '/mc/notes/:id', (x) => T.deleteFolderNote(x.user, x.id), ['admin', 'backoffice']],
  ['GET', '/admin/mc-export', () => T.mcExport(), ['admin']],
  ['POST', '/admin/mc-import', (x) => T.mcImportBatch(x.user, x.body), ['admin']],
  ['POST', '/admin/mc-cleanup/preview', (x) => T.mcCleanupPreview(x.body), ['admin']],
  ['POST', '/admin/mc-cleanup/apply', (x) => T.mcCleanupApply(x.user, x.body), ['admin']],
  ['GET', '/reports', (x) => L.reports(x.url), ['admin']],
  ['GET', '/reports/run', (x) => L.reportRun(x.url), ['admin']],
  ['GET', '/reports/income', (x) => L.incomeReport(x.url), ['admin']],
  ['GET', '/reports/agents', (x) => L.agentReport(x.url), ['admin']],

  // ---------- Pub Club Chat (v45) ----------
  ['GET', '/chat/boot', (x) => CH.boot(x.user)],
  ['GET', '/chat/state', (x) => CH.state(x.user)],
  ['GET', '/chat/people', () => CH.people()],
  ['POST', '/chat/ping', (x) => CH.heartbeat(x.user, x.body)],
  ['GET', '/chat/key', (x) => CH.keyState(x.user)],
  ['POST', '/chat/key/setup', (x) => CH.keySetup(x.user, x.body)],
  ['PUT', '/chat/key/wrapped', (x) => CH.keyWrapped(x.user, x.body)],
  ['POST', '/chat/key/unlock', (x) => CH.keyUnlock(x.user, x.body)],
  ['POST', '/chat/key/repin', (x) => CH.keyRepin(x.user, x.body)],
  ['POST', '/chat/key/reset', (x) => CH.keyReset(x.user, x.body)],
  ['GET', '/chat/pubkeys', () => CH.pubkeys()],
  ['PUT', '/chat/profile', (x) => CH.saveProfile(x.user, x.body)],
  ['GET', '/chat/pic/:uid', (x) => CH.getPic(x.p.uid)],
  ['POST', '/chat/convs', (x) => CH.createConv(x.user, x.body)],
  ['PUT', '/chat/convs/:id', (x) => CH.renameConv(x.user, x.id, x.body)],
  ['POST', '/chat/convs/:id/members', (x) => CH.addMembers(x.user, x.id, x.body)],
  ['POST', '/chat/convs/:id/leave', (x) => CH.leaveConv(x.user, x.id)],
  ['POST', '/chat/convs/:id/rotate', (x) => CH.rotate(x.user, x.id, x.body)],
  ['POST', '/chat/convs/:id/share', (x) => CH.shareKeys(x.user, x.id, x.body)],
  ['PUT', '/chat/convs/:id/me', (x) => CH.setMine(x.user, x.id, x.body)],
  ['POST', '/chat/convs/:id/read', (x) => CH.markRead(x.user, x.id, x.body)],
  ['POST', '/chat/convs/:id/pin', (x) => CH.pin(x.user, x.id, x.body)],
  ['GET', '/chat/convs/:id/msgs', (x) => CH.listMsgs(x.user, x.id, x.url)],
  ['GET', '/chat/convs/:id/some', (x) => CH.getMsgs(x.user, x.id, x.url)],
  ['POST', '/chat/convs/:id/msgs', (x) => CH.sendMsg(x.user, x.id, x.body)],
  ['POST', '/chat/convs/:id/buzz', (x) => CH.buzz(x.user, x.id, x.body)],
  ['POST', '/chat/convs/:id/tasks', (x) => CH.newTask(x.user, x.id, x.body)],
  ['POST', '/chat/convs/:id/announce', (x) => CH.announce(x.user, x.id, x.body), ['admin']],
  ['POST', '/chat/hide', (x) => CH.hideMine(x.user, x.body)],
  ['POST', '/chat/msgs/:id/recall', (x) => CH.recall(x.user, x.id)],
  ['POST', '/chat/msgs/:id/react', (x) => CH.react(x.user, x.id, x.body)],
  ['POST', '/chat/files', (x) => CH.newFile(x.user, x.body)],
  ['PUT', '/chat/files/:id/data', (x) => CH.putFileData(x.user, x.id, x.body)],
  ['GET', '/chat/files/:id', (x) => CH.getFile(x.user, x.id)],
  ['GET', '/chat/tasks', (x) => CH.listTasks(x.user)],
  ['PUT', '/chat/tasks/:id', (x) => CH.setTask(x.user, x.id, x.body)],
  ['GET', '/chat/reminders', (x) => CH.listReminders(x.user)],
  ['POST', '/chat/reminders', (x) => CH.addReminder(x.user, x.body)],
  ['PUT', '/chat/reminders/:id', (x) => CH.updReminder(x.user, x.id, x.body)],
  ['DELETE', '/chat/reminders/:id', (x) => CH.delReminder(x.user, x.id)],
  ['POST', '/chat/anns/:id/seen', (x) => CH.annSeen(x.user, x.id)],
  ['POST', '/chat/anns/:id/end', (x) => CH.annEnd(x.user, x.id), ['admin']],
  ['POST', '/chat/lookup', (x) => CH.lookup(x.body), ['admin', 'staff', 'backoffice']],   // v79: not for Chat-only accounts (client names / IDs)
  ['GET', '/chat/notes', (x) => MN.notesList(x.user)],
  ['POST', '/chat/notes', (x) => MN.noteSave(x.user, null, x.body)],
  ['PUT', '/chat/notes/:id', (x) => MN.noteSave(x.user, x.id, x.body)],
  ['DELETE', '/chat/notes/:id', (x) => MN.noteDelete(x.user, x.id)],
  ['GET', '/chat/todos', (x) => MN.todoAll(x.user)],
  ['POST', '/chat/todos', (x) => MN.todoSave(x.user, null, x.body)],
  ['PUT', '/chat/todos/:id', (x) => MN.todoSave(x.user, x.id, x.body)],
  ['DELETE', '/chat/todos/:id', (x) => MN.todoDelete(x.user, x.id)],
  ['POST', '/chat/todolists', (x) => MN.listSave(x.user, null, x.body)],
  ['PUT', '/chat/todolists/:id', (x) => MN.listSave(x.user, x.id, x.body)],
  ['DELETE', '/chat/todolists/:id', (x) => MN.listDelete(x.user, x.id)],
  ['GET', '/chat/important', (x) => CH.impList(x.user)],
  ['POST', '/chat/important', (x) => CH.impAdd(x.user, x.body)],
  ['POST', '/chat/important/seen', (x) => CH.impSeen(x.user, x.body)],
  ['PUT', '/chat/important/:id', (x) => CH.impEdit(x.user, x.id, x.body)],
  ['DELETE', '/chat/important/:id', (x) => CH.impRemove(x.user, x.id)],
  ['POST', '/chat/push/sub', (x) => CH.pushSub(x.user, x.body)],
  ['POST', '/chat/push/unsub', (x) => CH.pushUnsub(x.user, x.body)],

  ['GET', '/admin/users', () => A.listUsers(), ['admin']],
  // v79: Settings > Rules, Settings > Security
  ['GET', '/admin/rules', () => R.getRulesAdmin(), ['admin']],
  ['PUT', '/admin/rules', (x) => R.saveRules(x.user, x.body), ['admin']],
  ['GET', '/admin/security/:part', (x) => securityPart(x.user, x.p.part), ['admin']],   // v82: signin | errors | sessions | data | system
  ['POST', '/admin/errors/:id/fixed', async (x) => { await db()`update app_errors set fixed_at = now(), fixed_by = ${x.user.display_name} where id = ${x.id} and fixed_at is null`; return { ok: true }; }, ['admin']],
  ['POST', '/admin/errors/fixed-all', async (x) => { const r = await db()`update app_errors set fixed_at = now(), fixed_by = ${x.user.display_name} where fixed_at is null`; return { ok: true, n: r.count }; }, ['admin']],
  ['POST', '/admin/throttle/clear', async (x) => { await db()`delete from login_throttle where ip = ${String(x.body.key || '')}`; await audit(db(), x.user, 'clear_wait', 'login', null, null, { key: String(x.body.key || '').replace(/^.\|/, '') }); return { ok: true }; }, ['admin']],
  ['POST', '/admin/users/:id/unlock', async (x) => { await db()`update users set lock_until = null, failed_count = 0, lock_level = 0 where id = ${x.id}`; await audit(db(), x.user, 'unlock', 'user', x.id, null, null); return { ok: true }; }, ['admin']],
  ['POST', '/admin/sessions/:id/end', async (x) => { await db()`delete from sessions where id = ${x.id} and token_hash <> ${x.user.token_hash}`; await audit(db(), x.user, 'sign_out_other', 'session', x.id, null, null); return { ok: true }; }, ['admin']],
  ['POST', '/admin/sessions/end-others', async (x) => { const r = await db()`delete from sessions where token_hash <> ${x.user.token_hash}`; await audit(db(), x.user, 'sign_out_everyone', 'session', null, null, { n: r.count }); return { ok: true, n: r.count }; }, ['admin']],
  ['POST', '/admin/pii-migrate', (x) => piiMigrate(x.user), ['admin']],
  ['POST', '/admin/files-migrate', (x) => W.filesMigrate(x.user), ['admin']],
  ['POST', '/admin/users', (x) => A.createUser(x.user, x.body), ['admin']],
  ['PATCH', '/admin/users/:id', (x) => A.updateUser(x.user, x.id, x.body), ['admin']],
  ['GET', '/admin/lists', () => A.getLists(true).then((lists) => ({ lists, names: A.LIST_KEYS })), ['admin']],
  ['POST', '/admin/lists', (x) => A.addListItem(x.user, x.body), ['admin']],
  ['PATCH', '/admin/lists/:id', (x) => A.updateListItem(x.user, x.id, x.body), ['admin']],
  ['DELETE', '/admin/lists/:id', (x) => A.deleteListItem(x.user, x.id), ['admin']],
  ['POST', '/admin/bulk-delete', (x) => A.bulkDelete(x.user, x.body), ['admin']],
  ['GET', '/admin/trash', (x) => TR.trashList(x.url), ['admin']],
  ['POST', '/admin/restore', (x) => TR.trashRestore(x.user, x.body, A.restorePersons), ['admin']],
  ['POST', '/admin/trash/purge', (x) => TR.trashPurge(x.user, x.body), ['admin']],
  ['GET', '/admin/audit', (x) => A.auditLog(x.url), ['admin']],
  ['GET', '/admin/duplicates', (x) => A.findDuplicates(x.url), ['admin']],
  ['POST', '/admin/duplicates', (x) => A.applyDuplicates(x.user, x.body), ['admin']],
  ['POST', '/admin/import', (x) => A.importBatch(x.user, x.body), ['admin']],
  ['POST', '/admin/import-plans', (x) => A.importPlans(x.user, x.body), ['admin']],
  ['POST', '/admin/note-owners', (x) => A.fixNoteOwners(x.user, x.body), ['admin']],
  ['POST', '/admin/import-reminders', (x) => A.importReminders(x.user, x.body), ['admin']],
  ['POST', '/admin/import/finish', (x) => A.importFinish(x.user, x.body), ['admin']],
].map(([method, pattern, fn, roles]) => {
  const keys = [];
  const re = new RegExp('^' + pattern.replace(/:(\w+)/g, (_, k) => { keys.push(k); return '([^/]+)'; }) + '$');
  return { method, re, keys, fn, roles, pattern };
});

export default async function handler(req, ctx) {
  let errUser = null;
  const url = new URL(req.url);
  const path = url.pathname.replace(/^\/api/, '').replace(/\/+$/, '') || '/';
  try {
    if (req.method !== 'GET' && req.headers.get('x-pb') !== '1') throw new HttpError(403, 'Bad request');
    if (path === '/login' && req.method === 'POST') return await login(req, ctx);
    if (path === '/setup' && req.method === 'POST') return await setup(req);
    if (path === '/health' && req.method === 'GET') return await health(req);
    if (path === '/logout' && req.method === 'POST') {
      try { const u = await requireUser(req); await db()`delete from sessions where token_hash=${u.token_hash}`; } catch {}
      return json({ ok: true }, 200, { 'set-cookie': cookieHeader('x', 0, appOf(req) || false) });
    }
    for (const r of routes) {
      if (r.method !== req.method) continue;
      const m = path.match(r.re);
      if (!m) continue;
      const user = await requireUser(req);
      errUser = user;
      if (user.role === 'chat' && !/^\/(chat|me|alive|client-error)(\/|$)/.test(path)) throw new HttpError(403, 'Chat app account: not allowed');
      if (r.roles) requireRole(user, ...r.roles);
      const p = {};
      try { r.keys.forEach((k, i) => { p[k] = decodeURIComponent(m[i + 1]); }); } catch { throw new HttpError(400, 'Bad address (link)'); }
      const body = ['POST', 'PUT', 'PATCH', 'DELETE'].includes(req.method) ? await req.json().catch(() => ({})) : {};
      const id = p.id !== undefined ? Number(p.id) : undefined;
      if (p.id !== undefined && !Number.isInteger(id)) throw new HttpError(400, 'Bad id');
      const out = await r.fn({ req, url, user, body, p, id });
      if (out instanceof Response) return out;
      return json(out ?? { ok: true });
    }
    throw new HttpError(404, 'Not found');
  } catch (e) {
    if (e instanceof HttpError) return json({ error: e.message, ...(e.extra || {}) }, e.status);
    // v79: every server error gets a short code; the same code is in the Netlify function log (search for it there)
    const ref = errRef('E');
    console.error(`[${ref}] ${req.method} ${path}`, e);
    const pg = String(e?.code || '');
    // v81: kept for Settings > Security > Errors (the route pattern, never ids or names in the address)
    const place = `${req.method} ${routes.find((r) => r.method === req.method && r.re.test(path))?.pattern || path.replace(/\d+/g, ':id')}`;
    await logError({ ref, src: 'server', place, message: String(e?.message || e).replace(/postgres(ql)?:\/\/[^\s]+/g, '[url]'), detail: String(e?.stack || '').split('\n').slice(0, 6).join('\n'), user: errUser });
    if (pg === '23505') return json({ error: `That number / name is already used by another record (error code ${ref})`, ref }, 409);
    return json({ error: `Server error - please try again. If it happens again, send this error code to the admin: ${ref}`, ref }, 500);
  }
}

export const config = { path: '/api/*' };
