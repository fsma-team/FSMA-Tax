// Core helpers: database, encryption, sessions, HTTP responses, audit.
import postgres from 'postgres';
import crypto from 'node:crypto';

const env = (k) => (globalThis.Netlify?.env?.get?.(k)) ?? process.env[k];

// ---------- Database ----------
let _sql;
export function db() {
  if (!_sql) {
    const url = env('DATABASE_URL');
    if (!url) throw new HttpError(500, 'DATABASE_URL is not set');
    _sql = postgres(url, {
      prepare: false,                 // required for Supabase transaction pooler (port 6543)
      max: 3,
      idle_timeout: 20,
      connect_timeout: 15,
      ssl: env('PGSSL') === 'disable' ? false : 'require',
      types: { date: { to: 1082, from: [1082], serialize: (x) => x, parse: (x) => x } }, // keep dates as 'YYYY-MM-DD'
    });
  }
  return _sql;
}

// ---------- Errors / responses ----------
export class HttpError extends Error {
  constructor(status, message, extra) { super(message); this.status = status; this.extra = extra; }
}
export function json(data, status = 200, headers = {}) {
  return new Response(JSON.stringify(data), {
    status,
    headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store', ...headers },
  });
}

// ---------- Encryption (AES-256-GCM) ----------
let _key;
function key() {
  if (!_key) {
    const b64 = env('ENC_KEY');
    if (!b64) throw new HttpError(500, 'ENC_KEY is not set');
    _key = Buffer.from(b64, 'base64');
    if (_key.length !== 32) throw new HttpError(500, 'ENC_KEY must be 32 bytes (base64)');
  }
  return _key;
}
// v79: a value that could not be decrypted is shown as DEC_FAIL. It must NEVER be saved back over the real (encrypted) value:
// enc() refuses any text that holds it, and the client form keeps the old value of such a field (see clients.mjs).
export const DEC_FAIL = '[cannot decrypt]';
export const isDecFail = (v) => typeof v === 'string' && v.includes(DEC_FAIL);
let decFails = 0;
export const decFailCount = () => decFails;
export function enc(text) {
  if (text === null || text === undefined || text === '') return null;
  if (isDecFail(String(text))) throw new HttpError(409, 'This text could not be read (encryption key problem), so it was NOT saved. Please tell the admin.');
  const iv = crypto.randomBytes(12);
  const c = crypto.createCipheriv('aes-256-gcm', key(), iv);
  const ct = Buffer.concat([c.update(String(text), 'utf8'), c.final()]);
  return 'v1:' + Buffer.concat([iv, c.getAuthTag(), ct]).toString('base64');
}
export function dec(blob) {
  if (!blob) return '';
  try {
    const raw = Buffer.from(blob.slice(3), 'base64');
    const d = crypto.createDecipheriv('aes-256-gcm', key(), raw.subarray(0, 12));
    d.setAuthTag(raw.subarray(12, 28));
    return Buffer.concat([d.update(raw.subarray(28)), d.final()]).toString('utf8');
  } catch (e) {
    if (e instanceof HttpError) throw e;   // ENC_KEY missing / wrong length
    decFails++;
    if (decFails <= 3 || decFails % 100 === 0) console.error(`decrypt failed (${decFails} so far) - is ENC_KEY the right key?`);
    return DEC_FAIL;
  }
}
// keyed hash ("blind index"): the same text always gives the same short code, but the text cannot be read back from it
// and nobody can make the code without ENC_KEY. Used to search / find duplicates on encrypted fields.
let _bk;
export function blind(text) {
  if (!_bk) _bk = crypto.createHmac('sha256', key()).update('pb-blind-index-v1').digest();
  return crypto.createHmac('sha256', _bk).update(String(text)).digest('base64url').slice(0, 22);
}

// ---------- Sessions ----------
export const COOKIE = 'pb_sess';
export const COOKIE_CHAT = 'pb_chat'; // v59: separate login for the Chat app (chat.html)
export const appOf = (req) => (req.headers.get('x-pb-app') === 'chat' ? 'chat' : '');   // v83: Chat inside tax.fsma.team removed
export const isChatApp = (req) => !!appOf(req);
const IDLE_MIN = 60;          // v45b: log out ONLY after 60 minutes in a row without activity
const MAX_DAYS = 30;          // v79: every session ends after 30 days at most (Trang and the Chat app included)
const SEEN_EVERY_SEC = 60;    // v79: "last seen" is written at most once a minute (not on every request)

export const sha256 = (s) => crypto.createHash('sha256').update(s).digest('hex');
export const newToken = () => crypto.randomBytes(32).toString('base64url');

export function cookieHeader(token, maxAgeSec, chat = false) {
  const secure = env('INSECURE_COOKIE') === '1' ? '' : ' Secure;';
  return `${chat ? COOKIE_CHAT : COOKIE}=${token}; Path=/; HttpOnly;${secure} SameSite=Strict; Max-Age=${maxAgeSec}`;
}

// back office (Trang) and the Chat app: no idle logout (no_idle), but still 30 days max
// v81: a short name of the browser / device ("Chrome · Windows", "iPhone · Chat app") for Settings > Security
export function deviceOf(ua, chat = false) {
  const u = String(ua || '');
  const os = /iPhone/.test(u) ? 'iPhone' : /iPad/.test(u) ? 'iPad' : /Android/.test(u) ? 'Android' : /Windows/.test(u) ? 'Windows' : /Mac OS X|Macintosh/.test(u) ? 'Mac' : /Linux/.test(u) ? 'Linux' : '';
  const br = /Edg\//.test(u) ? 'Edge' : /OPR\//.test(u) ? 'Opera' : /Chrome\//.test(u) ? 'Chrome' : /Firefox\//.test(u) ? 'Firefox' : /Safari\//.test(u) ? 'Safari' : '';
  return [chat ? 'Chat app' : br, os].filter(Boolean).join(' · ') || 'Unknown';
}
export async function createSession(userId, role, chat = false, info = {}) {
  const token = newToken();
  const noIdle = chat || role === 'backoffice';
  await db()`insert into sessions (token_hash, user_id, expires_at, no_idle, ua, ip)
             values (${sha256(token)}, ${userId}, now() + ${MAX_DAYS + ' days'}::interval, ${noIdle}, ${deviceOf(info.ua, chat)}, ${info.ip ? String(info.ip).slice(0, 64) : null})`;
  return { token, maxAge: MAX_DAYS * 86400 };
}

// v81: errors (server + web page) are kept in app_errors and shown in Settings > Security.
// The same error (same place + same message) is counted, not repeated. Never throws.
export async function logError({ ref, src = 'server', place, message, detail, user }) {
  try {
    const msg = String(message || '').slice(0, 500);
    const pl = String(place || '').slice(0, 200);
    const sig = crypto.createHash('sha1').update(src + '|' + pl + '|' + msg.replace(/\d+/g, '#')).digest('hex');
    await db()`insert into app_errors (ref, src, sig, place, message, detail, user_id, user_name)
      values (${ref}, ${src}, ${sig}, ${pl}, ${msg}, ${String(detail || '').slice(0, 2000)}, ${user?.id ?? null}, ${user?.display_name ?? null})
      on conflict (sig) where fixed_at is null do update set times = app_errors.times + 1, last_at = now(), ref = excluded.ref,
        user_id = coalesce(excluded.user_id, app_errors.user_id), user_name = coalesce(excluded.user_name, app_errors.user_name), detail = excluded.detail`;
  } catch (e) { console.error('logError', e.message); }
}
export const errRef = (p = 'E') => p + Date.now().toString(36).slice(-4).toUpperCase() + crypto.randomBytes(2).toString('hex').toUpperCase();

function cookieVal(req, name) {
  const c = req.headers.get('cookie') || '';
  const m = c.match(new RegExp('(?:^|;\\s*)' + name + '=([^;]+)'));
  return m ? m[1] : null;
}
// Chat app (x-pb-app: chat) uses its own cookie. Calls without the header (e.g. the service worker) use either one.
function readCookie(req) {
  const a = appOf(req);
  return a === 'chat' ? cookieVal(req, COOKIE_CHAT) : (cookieVal(req, COOKIE) || cookieVal(req, COOKIE_CHAT));
}

// Returns the logged-in user or throws 401.
// x-pb-bg: 1 = a call the page makes by itself (auto refresh, chat ping): it does not count as "working" for the idle logout.
export async function requireUser(req) {
  const token = readCookie(req);
  if (!token) throw new HttpError(401, 'Not logged in');
  const h = sha256(token);
  const bg = req.headers.get('x-pb-bg') === '1';
  const rows = await db()`
    with s as (
      select user_id from sessions
      where token_hash = ${h} and expires_at > now()
        and (no_idle or last_seen > now() - ${IDLE_MIN + ' minutes'}::interval)
    ), up as (
      update sessions set last_seen = now()
      where token_hash = ${h} and not ${bg} and exists (select 1 from s) and last_seen < now() - ${SEEN_EVERY_SEC + ' seconds'}::interval
      returning 1
    )
    select u.id, u.username, u.display_name, u.role, u.active, (select count(*) from up)::int as _seen
    from s join users u on u.id = s.user_id`;
  const u = rows[0];
  if (!u || !u.active) throw new HttpError(401, 'Session expired - please log in again');
  delete u._seen;
  u.token_hash = h;
  return u;
}

export function requireRole(user, ...roles) {
  if (!roles.includes(user.role)) throw new HttpError(403, 'Not allowed for your role');
}

// ---------- Audit ----------
export async function audit(sql, user, action, entity, entityId, clientId, detail) {
  await sql`insert into audit (user_id, user_name, action, entity, entity_id, client_id, detail)
            values (${user?.id ?? null}, ${user?.display_name ?? null}, ${action}, ${entity ?? null},
                    ${entityId ?? null}, ${clientId ?? null}, ${detail ? sql.json(detail) : null})`;
}

// ---------- names without accents: "Nina Ngoc Nguyen" = "Nina Ngọc Nguyễn" ----------
export const nameKey = (v) => String(v || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[đĐ]/g, 'd').replace(/\s+/g, ' ').trim().toLowerCase();
export const sameName = (a, b) => nameKey(a) === nameKey(b);
// v79: who owns a row = the user ID; old rows that have no ID yet fall back to the name
export const isOwner = (user, row, idCol = 'created_by_id', nameCol = 'created_by') =>
  row?.[idCol] !== null && row?.[idCol] !== undefined ? Number(row[idCol]) === Number(user.id) : sameName(row?.[nameCol], user.display_name);

// ---------- small utils ----------
export const s = (v, max = 500) => {
  if (v === null || v === undefined) return null;
  const t = String(v).trim();
  return t === '' ? null : t.slice(0, max);
};
export const isoDate = (v) => {
  const t = s(v, 20);
  if (!t) return null;
  if (/^\d{4}-\d{2}-\d{2}$/.test(t)) return t;
  // v68: 01/15/2027, 1/5/27, 01-15-27, 01.15.27, 011527, 01152027
  const m = t.match(/^(\d{1,2})[/.-](\d{1,2})[/.-](\d{2}|\d{4})$/) || t.match(/^(\d{2})(\d{2})(\d{4}|\d{2})$/);
  if (m) {
    let y = +m[3]; if (y < 100) y += y > 40 ? 1900 : 2000;
    const mo = +m[1]; const d = +m[2];
    if (mo >= 1 && mo <= 12 && d >= 1 && d <= 31) return `${y}-${String(mo).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
  }
  throw new HttpError(400, `Bad date: ${t}`);
};
export const money = (v) => {
  const t = s(v, 30);
  if (!t) return null;
  const n = Number(t.replace(/[$,\s]/g, ''));
  if (!Number.isFinite(n)) throw new HttpError(400, `Bad amount: ${t}`);
  return Math.round(n * 100) / 100;
};
export const bool = (v) => v === true || v === 'true' || v === 1 || v === '1' || v === 'on';
