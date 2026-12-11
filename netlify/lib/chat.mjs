// Pub Club Chat (v45) - server side.
// The server only stores and moves CIPHERTEXT. Messages, photos, files, tasks, chat reminders and announcements
// are encrypted in the browser (WebCrypto) before they reach this code. The server checks who may do what
// (session + membership), keeps the order, sends small "pings" (no content) through Supabase Realtime,
// and Web Push notifications.
import crypto from 'node:crypto';
import { db, HttpError, enc, dec, s, isoDate } from './core.mjs';

const env = (k) => (globalThis.Netlify?.env?.get?.(k)) ?? process.env[k];
const EMOJI = ['👍', '❤️', '😂', '🤣', '😮', '😢', '😡', '🙏', '🌹']; // v52: 🌹 = Cảm ơn
const KINDS = ['text', 'sticker', 'file', 'image'];
const COLORS = ['#1b6a9c', '#c2185b', '#6a3fb5', '#00897b', '#d9822b', '#5d7f1f', '#8d6e63', '#3949ab', '#546e7a', '#b52b27'];
const B64 = /^[A-Za-z0-9+/=_-]*$/;

// ---------- secrets ----------
function pepper() {
  const p = env('CHAT_PEPPER');
  if (!p || p.length < 16) throw new HttpError(500, 'CHAT_PEPPER is not set on Netlify yet (see addendum-v45)');
  return p;
}
const hmac = (data) => crypto.createHmac('sha256', pepper()).update(String(data)).digest('base64url');
const userTopic = (uid) => 'pcu-' + hmac('topic:' + uid).slice(0, 26);
const teamTopic = () => 'pct-' + hmac('team').slice(0, 26);
const sameB64 = (a, b) => { const x = Buffer.from(String(a)); const y = Buffer.from(String(b)); return x.length === y.length && crypto.timingSafeEqual(x, y); };

const b64 = (v, max, name = 'data') => {
  const t = String(v ?? '');
  if (!t || t.length > max || !B64.test(t)) throw new HttpError(400, `Bad ${name}`);
  return t;
};
const uidNum = (v) => { const n = Number(v); if (!Number.isInteger(n) || n <= 0) throw new HttpError(400, 'Người dùng không hợp lệ'); return n; };

// ---------- Supabase (optional): Realtime broadcast + Storage ----------
const SB = () => {
  // v48b: only the project address counts ("https://xxxx.supabase.co"); a pasted ".../rest/v1/" is cut off
  let url = (env('SUPABASE_URL') || '').trim();
  try { if (url) url = new URL(url).origin; } catch { url = ''; }
  const key = env('SUPABASE_SERVICE_KEY');
  return url && key ? { url, key } : null;
};
async function sbFetch(path, opt = {}) {
  const sb = SB(); if (!sb) return null;
  const r = await fetch(sb.url + path, {
    ...opt,
    // new-style keys (sb_secret_...) go only in "apikey"; legacy service_role JWT also as Bearer
    headers: { apikey: sb.key, ...(sb.key.startsWith('sb_') ? {} : { authorization: 'Bearer ' + sb.key }), 'content-type': 'application/json', ...(opt.headers || {}) },
    signal: AbortSignal.timeout(6000),
  });
  if (!r.ok) throw new Error(`supabase ${r.status} ${(await r.text()).slice(0, 200)}`);
  return r.json().catch(() => ({}));
}
// small ping to every member's private channel (no message content)
async function ping(uids, payload) {
  if (!SB() || !uids.length) return;
  try {
    await sbFetch('/realtime/v1/api/broadcast', {
      method: 'POST',
      body: JSON.stringify({ messages: [...new Set(uids)].map((u) => ({ topic: userTopic(u), event: 'p', payload })) }),
    });
  } catch (e) { console.error('broadcast', e.message); }
}
// v81: other pages (Trang) use the same team channel: a small "something changed" signal, no content
export const teamPing = (payload) => pingTeam(payload);
async function pingTeam(payload) {
  if (!SB()) return;
  try { await sbFetch('/realtime/v1/api/broadcast', { method: 'POST', body: JSON.stringify({ messages: [{ topic: teamTopic(), event: 'p', payload }] }) }); }
  catch (e) { console.error('broadcast', e.message); }
}
const BUCKET = 'chat-files';
const encPath = (p) => p.split('/').map(encodeURIComponent).join('/');

// ---------- Web Push ----------
let _wp;
async function webpush() {
  if (_wp !== undefined) return _wp;
  const pub = env('VAPID_PUBLIC_KEY'); const priv = env('VAPID_PRIVATE_KEY');
  if (!pub || !priv) { _wp = null; return null; }
  const m = await import('web-push');
  const wp = m.default || m;
  wp.setVapidDetails(env('VAPID_SUBJECT') || 'https://pb.fsma.team', pub, priv);
  _wp = wp; return wp;
}
async function push(uids, payload) {
  const wp = await webpush(); if (!wp || !uids.length) return;
  const sql = db();
  const subs = await sql`select id, user_id, endpoint, p256dh, auth from push_subs where user_id in ${sql(uids)}`;
  const list = subs;
  await Promise.allSettled(list.map(async (x) => {
    try {
      const body = JSON.stringify({ ...payload, to: x.user_id });
      await wp.sendNotification({ endpoint: x.endpoint, keys: { p256dh: x.p256dh, auth: x.auth } }, body, { TTL: 3600, timeout: 5000, urgency: 'high' });
      await sql`update push_subs set last_ok=now() where id=${x.id}`;
    } catch (e) {
      if (e.statusCode === 404 || e.statusCode === 410) await sql`delete from push_subs where id=${x.id}`;
      else console.error('push', e.statusCode || e.message);
    }
  }));
}

// ---------- helpers ----------
async function membership(sql, convId, uid) {
  const [r] = await sql`select c.*, m.last_read_id, m.hidden_before, m.bg from chat_convs c
    join chat_members m on m.conv_id=c.id and m.user_id=${uid} and m.left_at is null where c.id=${convId}`;
  if (!r) throw new HttpError(403, 'Bạn không ở trong cuộc chat này');
  return r;
}
const activeMembers = (sql, convId) => sql`select m.user_id, u.active, u.display_name from chat_members m join users u on u.id=m.user_id
  where m.conv_id=${convId} and m.left_at is null`;
// 1-1 chat with a deactivated account = read-only
async function frozenCheck(sql, conv, uid) {
  if (conv.is_group) return;
  const ms = await activeMembers(sql, conv.id);
  if (ms.some((m) => m.user_id !== uid && !m.active)) throw new HttpError(403, 'Tài khoản đã tắt - cuộc chat này chỉ xem được');
}
async function nameOf(sql, uid) {
  const [r] = await sql`select coalesce(nullif(p.chat_name,''), u.display_name) as n from users u left join chat_profiles p on p.user_id=u.id where u.id=${uid}`;
  return r?.n || '';
}

// after a new message: ping members + Web Push to the others
async function notify(sql, conv, msg, fromUid, extra = {}) {
  const ms = await activeMembers(sql, conv.id);
  const ids = ms.filter((m) => m.active).map((m) => m.user_id);
  await ping(ids, { e: 'msg', c: String(conv.id), m: String(msg.id), ...extra });
  const others = ids.filter((u) => u !== fromUid);
  if (!others.length) return;
  const from = await nameOf(sql, fromUid);
  // the push payload is encrypted to each browser by the Web Push standard; text stays E2EE (ct) and is
  // only decrypted by the service worker on the device (when "show message text" is on)
  const small = msg.ct && msg.ct.length < 2400;
  await push(others, {
    t: 'msg', c: String(conv.id), m: String(msg.id), k: msg.kind, from, g: conv.is_group ? (conv.name || 'Group') : '',
    v: msg.v, iv: small ? msg.iv : undefined, ct: small ? msg.ct : undefined, st: msg.sticker || undefined, ...extra,
  });
}

// ================= keys + Chat PIN =================
export async function keyState(user) {
  const [k] = await db()`select salt, pubkey, wrapped is not null as ready, tries, locked_until from chat_keys where user_id=${user.id}`;
  if (!k) return { has: false };
  const locked = k.locked_until && new Date(k.locked_until) > new Date() ? k.locked_until : null;
  return { has: k.ready, salt: k.salt, pub: k.pubkey, locked_until: locked, tries_left: 5 - k.tries };
}
const authHash = (uid, auth) => hmac(`auth:${uid}:${auth}`);
const wrapSecret = (uid) => hmac(`wrap:${uid}`);

// first time ever: create the key (the browser wraps the private key and sends it with PUT /chat/key/wrapped)
export async function keySetup(user, body) {
  const sql = db();
  const [k] = await sql`select wrapped from chat_keys where user_id=${user.id}`;
  if (k && k.wrapped) throw new HttpError(409, 'Bạn đã có Chat PIN rồi');
  const pubkey = b64(body.pubkey, 200, 'key'); const salt = b64(body.salt, 64, 'salt'); const auth = b64(body.auth, 100, 'PIN');
  await sql`insert into chat_keys (user_id, pubkey, salt, auth_h) values (${user.id}, ${pubkey}, ${salt}, ${authHash(user.id, auth)})
    on conflict (user_id) do update set pubkey=excluded.pubkey, salt=excluded.salt, auth_h=excluded.auth_h, wrapped=null, tries=0, updated_at=now()`;
  return { w: wrapSecret(user.id) };
}
export async function keyWrapped(user, body) {
  const wrapped = b64(body.wrapped, 800, 'key');
  const r = await db()`update chat_keys set wrapped=${wrapped}, updated_at=now() where user_id=${user.id} and wrapped is null returning user_id`;
  if (!r.length) throw new HttpError(409, 'Khóa đã được lưu rồi');
  await sharePending(user.id);
  return { ok: true };
}
// checks the Chat PIN proof; wrong 5 times = locked 15 min, then 30, 60 ... (like the login)
async function checkPin(sql, uid, auth) {
  const [k] = await sql`select * from chat_keys where user_id=${uid}`;
  if (!k || !k.wrapped) throw new HttpError(400, 'Chưa có Chat PIN');
  if (k.locked_until && new Date(k.locked_until) > new Date()) {
    const t = new Date(k.locked_until).toLocaleTimeString('en-US', { timeZone: 'America/Los_Angeles', hour: 'numeric', minute: '2-digit' });
    throw new HttpError(423, `Sai Chat PIN nhiều lần. Khóa tới ${t}.`);
  }
  if (sameB64(k.auth_h, authHash(uid, b64(auth, 100, 'PIN')))) {
    if (k.tries) await sql`update chat_keys set tries=0, lock_level=0 where user_id=${uid}`;
    return k;
  }
  const [r] = await sql`update chat_keys set
      tries = case when tries + 1 >= 5 then 0 else tries + 1 end,
      locked_until = case when tries + 1 >= 5 then now() + least(15 * power(2, lock_level), 1440) * interval '1 minute' else locked_until end,
      lock_level = case when tries + 1 >= 5 then least(lock_level + 1, 7) else lock_level end
    where user_id=${uid} returning tries`;
  if (r.tries === 0) throw new HttpError(423, 'Sai Chat PIN 5 lần. Chat bị khóa tạm 15 phút.');
  throw new HttpError(400, `Sai Chat PIN (còn ${5 - r.tries} lần)`);
}
export async function keyUnlock(user, body) {
  const k = await checkPin(db(), user.id, body.auth);
  return { w: wrapSecret(user.id), wrapped: k.wrapped, pubkey: k.pubkey };
}
// change Chat PIN: old PIN proof + new salt / proof / wrapped key (same key pair)
export async function keyRepin(user, body) {
  const sql = db();
  await checkPin(sql, user.id, body.auth);
  const salt = b64(body.salt, 64, 'salt'); const auth = b64(body.new_auth, 100, 'PIN'); const wrapped = b64(body.wrapped, 800, 'key');
  await sql`update chat_keys set salt=${salt}, auth_h=${authHash(user.id, auth)}, wrapped=${wrapped}, tries=0, lock_level=0, updated_at=now() where user_id=${user.id}`;
  return { ok: true };
}
// "Quên Chat PIN?": brand new key pair; the old conversation keys are deleted (old history unreadable).
// The browser then makes new conversation keys (rotate) for every chat it is in.
export async function keyReset(user, body) {
  const sql = db();
  const [k] = await sql`select locked_until from chat_keys where user_id=${user.id}`;
  if (k?.locked_until && new Date(k.locked_until) > new Date()) throw new HttpError(423, 'Chat đang bị khóa tạm, thử lại sau.');
  const pubkey = b64(body.pubkey, 200, 'key'); const salt = b64(body.salt, 64, 'salt'); const auth = b64(body.auth, 100, 'PIN');
  await sql.begin(async (t) => {
    await t`insert into chat_keys (user_id, pubkey, salt, auth_h, reset_at) values (${user.id}, ${pubkey}, ${salt}, ${authHash(user.id, auth)}, now())
      on conflict (user_id) do update set pubkey=excluded.pubkey, salt=excluded.salt, auth_h=excluded.auth_h, wrapped=null, tries=0, lock_level=0,
        locked_until=null, reset_at=now(), updated_at=now()`;
    await t`delete from chat_conv_keys where user_id=${user.id}`;
    await t`update chat_convs set rotate_needed=true where id in (select conv_id from chat_members where user_id=${user.id} and left_at is null)`;
  });
  return { w: wrapSecret(user.id) };
}
export async function pubkeys() {
  const rows = await db()`select k.user_id, k.pubkey from chat_keys k join users u on u.id=k.user_id where k.wrapped is not null and u.active`;
  return Object.fromEntries(rows.map((r) => [r.user_id, r.pubkey]));
}

// /api/health: is the private Storage bucket reachable with the server key?
export async function storageHealth() {
  if (!SB()) return 'not set up (files kept in database, max 4 MB)';
  try { const b = await sbFetch(`/storage/v1/bucket/${BUCKET}`, { method: 'GET' }); return b && b.id ? (b.public ? 'ERROR: bucket is PUBLIC' : 'ok (private)') : 'ERROR: bucket chat-files not found'; }
  catch (e) { return 'ERROR: ' + String(e.message).slice(0, 160); }
}

// ================= boot / state =================
export async function boot(user) {
  const sb = SB();
  const anon = env('SUPABASE_ANON_KEY');
  return {
    me: user.id,
    key: await keyState(user).catch(() => ({ has: false })),
    rt: sb && anon && env('CHAT_PEPPER') ? { url: sb.url, anon, me: userTopic(user.id), team: teamTopic() } : null,
    vapid: env('VAPID_PUBLIC_KEY') || null,
    pepper_ok: !!(env('CHAT_PEPPER') && env('CHAT_PEPPER').length >= 16),
  };
}

export async function state(user) {
  const sql = db();
  const me = user.id;
  const convs = await sql`select c.id, c.is_group, c.name, c.key_version, c.rotate_needed, c.pinned_msg, c.last_msg_id, c.last_at, c.created_by,
      m.last_read_id, m.hidden_before, m.bg,
      (select count(*) from chat_messages x where x.conv_id=c.id and x.id > greatest(m.last_read_id, m.hidden_before)
         and x.sender_id is distinct from ${me} and x.kind <> 'sys')::int as unread
    from chat_convs c join chat_members m on m.conv_id=c.id and m.user_id=${me} and m.left_at is null
    order by c.last_at desc nulls last, c.id desc`;
  const ids = convs.map((c) => c.id);
  const members = ids.length ? await sql`select conv_id, user_id, last_read_id from chat_members where conv_id in ${sql(ids)} and left_at is null` : [];
  const msgIds = convs.flatMap((c) => [c.last_msg_id > c.hidden_before ? c.last_msg_id : null, c.pinned_msg]).filter(Boolean);
  const msgs = msgIds.length ? await sql`select id, conv_id, sender_id, kind, v, iv, ct, sticker, created_at, recalled_at from chat_messages where id in ${sql(msgIds)}` : [];
  const keys = await sql`select conv_id, version, wrapped from chat_conv_keys where user_id=${me}`;
  // v45b: members who are missing ANY key version of a chat (new member / made their Chat PIN later / account
  // turned on again) -> an online member shares it, so they can read the WHOLE history.
  // Not after "Quên Chat PIN": versions older than the reset stay unreadable for that person.
  const need = ids.length ? await sql`select m.conv_id, m.user_id, v.version from chat_members m
      join users u on u.id=m.user_id and u.active join chat_keys k on k.user_id=m.user_id and k.wrapped is not null
      join (select conv_id, version, min(created_at) as t from chat_conv_keys where conv_id in ${sql(ids)} group by 1, 2) v on v.conv_id=m.conv_id
      where m.conv_id in ${sql(ids)} and m.left_at is null
        and not exists (select 1 from chat_conv_keys x where x.conv_id=m.conv_id and x.version=v.version and x.user_id=m.user_id)
        and (k.reset_at is null or k.reset_at < v.t)` : [];
  const anns = ids.length ? await sql`select a.id, a.conv_id, a.msg_id, a.created_by, a.created_at,
      (select count(*) from chat_ann_seen s where s.ann_id=a.id)::int as seen,
      (select count(*) from chat_members m join users u on u.id=m.user_id and u.active where m.conv_id=a.conv_id and m.left_at is null)::int as total,
      exists (select 1 from chat_ann_seen s where s.ann_id=a.id and s.user_id=${me}) as mine
    from chat_announcements a where a.active and a.conv_id in ${sql(ids)} order by a.id desc` : [];
  const annMsgs = anns.length ? await sql`select id, conv_id, sender_id, kind, v, iv, ct, created_at from chat_messages where id in ${sql(anns.map((a) => a.msg_id))} and recalled_at is null` : [];
  return { convs, members, msgs: [...msgs, ...annMsgs], keys, need, anns, people: await people(), tasks_open: await openTaskCount(sql, me) };
}

export async function people() {
  return db()`select u.id, u.display_name as name, u.active, p.chat_name, p.color, p.pic_preset, coalesce(p.pic_ver,0) as pic_ver,
      p.pic is not null as has_pic, p.status, coalesce(p.busy,false) as busy,
      (p.seen_at > now() - interval '400 seconds') as online, (k.wrapped is not null) as has_key,
      -- v47: Trang (back office) = Offline in the Trang tab -> Offline in Chat too
      (u.role = 'backoffice' and coalesce((select value from app_state where key = 'trang_status'), 'off') = 'off') as away
    from users u left join chat_profiles p on p.user_id=u.id left join chat_keys k on k.user_id=u.id
    order by u.active desc, lower(coalesce(nullif(p.chat_name,''), u.display_name))`;
}
async function openTaskCount(sql, me) {
  const [r] = await sql`select count(*)::int as n from chat_tasks t join chat_members m on m.conv_id=t.conv_id and m.user_id=${me} and m.left_at is null
    where t.deleted_at is null and not t.done and (t.assignee_id=${me} or t.assignee_id is null)`;
  return r.n;
}

// heartbeat (only used when Supabase Realtime is not set up)
export async function heartbeat(user, body) {
  const busy = body && 'busy' in body ? !!body.busy : null;
  await db()`insert into chat_profiles (user_id, seen_at, busy) values (${user.id}, now(), ${busy ?? false})
    on conflict (user_id) do update set seen_at=now(), busy=coalesce(${busy}, chat_profiles.busy)`;
  return { ok: true };
}

// ================= profile =================
export async function saveProfile(user, body) {
  const sql = db();
  const upd = {};
  if ('chat_name' in body) upd.chat_name = s(body.chat_name, 30);
  if ('status' in body) upd.status = s(body.status, 70);
  if ('busy' in body) upd.busy = !!body.busy;
  if ('color' in body) upd.color = COLORS.includes(body.color) ? body.color : null;
  if ('pic_preset' in body) { const n = Number(body.pic_preset); upd.pic_preset = Number.isInteger(n) && n >= 0 && n < 24 ? n : null; }
  if ('pic' in body) {
    if (body.pic === null || body.pic === '') upd.pic = null;
    else {
      const p = String(body.pic);
      if (!/^data:image\/(jpeg|webp|png);base64,[A-Za-z0-9+/=]+$/.test(p) || p.length > 140000) throw new HttpError(400, 'Hình quá lớn (tối đa ~100 KB)');
      upd.pic = enc(p);
    }
  }
  if (!Object.keys(upd).length) return { ok: true };
  await sql`insert into chat_profiles (user_id) values (${user.id}) on conflict (user_id) do nothing`;
  await sql`update chat_profiles set ${sql(upd)}, updated_at=now() ${'pic' in upd ? sql`, pic_ver=pic_ver+1` : sql``} where user_id=${user.id}`;
  await pingTeam({ e: 'prof', u: user.id });
  return { ok: true };
}
export async function getPic(uid) {
  const [r] = await db()`select pic, pic_ver from chat_profiles where user_id=${uidNum(uid)}`;
  return { pic: r?.pic ? dec(r.pic) : null, ver: r?.pic_ver || 0 };
}

// ================= conversations =================
function keysFor(body, uids, max = 800) {
  const keys = body.keys || {};
  for (const u of uids) if (!keys[u]) throw new HttpError(400, 'Thiếu khóa của một người - tải lại trang rồi thử lại');
  return uids.map((u) => [u, b64(keys[u], max, 'key')]);
}
async function usersWithKeys(sql, uids) {
  if (!uids.length) return [];
  return (await sql`select k.user_id from chat_keys k join users u on u.id=k.user_id where k.user_id in ${sql(uids)} and k.wrapped is not null and u.active`).map((r) => r.user_id);
}
async function sysMsg(t, convId, uid, data) {
  const [m] = await t`insert into chat_messages (conv_id, sender_id, kind, ct) values (${convId}, ${uid}, 'sys', ${JSON.stringify(data)}) returning id, created_at`;
  await t`update chat_convs set last_msg_id=${m.id}, last_at=${m.created_at} where id=${convId}`;
  return m;
}

export async function createConv(user, body) {
  const sql = db();
  const isGroup = !!body.is_group;
  const others = [...new Set((body.members || []).map(uidNum))].filter((u) => u !== user.id);
  if (!others.length) throw new HttpError(400, 'Chọn ít nhất 1 người');
  if (!isGroup && others.length !== 1) throw new HttpError(400, 'Cuộc chat không hợp lệ');
  const ok = await sql`select id from users where id in ${sql(others)} and active`;
  if (ok.length !== others.length) throw new HttpError(400, 'Có người không còn hoạt động');
  const pair = isGroup ? null : [user.id, others[0]].sort((a, b) => a - b).join(':');
  if (pair) {
    const [ex] = await sql`select id from chat_convs where pair=${pair}`;
    if (ex) {
      await sql`insert into chat_members (conv_id, user_id) values (${ex.id}, ${user.id}) on conflict (conv_id, user_id) do update set left_at=null`;
      return { id: ex.id, existed: true };
    }
  }
  const name = isGroup ? s(body.name, 40) : null;
  if (isGroup && !name) throw new HttpError(400, 'Nhập tên group');
  const withKey = await usersWithKeys(sql, [user.id, ...others]);
  if (!withKey.includes(user.id)) throw new HttpError(400, 'Hãy tạo Chat PIN trước');
  const keys = keysFor(body, withKey);
  const id = await sql.begin(async (t) => {
    const [c] = await t`insert into chat_convs (is_group, name, pair, created_by, last_at) values (${isGroup}, ${name}, ${pair}, ${user.id}, now()) returning id`;
    for (const u of [user.id, ...others]) await t`insert into chat_members (conv_id, user_id) values (${c.id}, ${u})`;
    for (const [u, w] of keys) await t`insert into chat_conv_keys (conv_id, version, user_id, wrapped) values (${c.id}, 1, ${u}, ${w})`;
    if (isGroup) await sysMsg(t, c.id, user.id, { t: 'created', by: user.id, name });
    return c.id;
  });
  await ping([user.id, ...others], { e: 'conv', c: String(id) });
  return { id };
}

export async function renameConv(user, convId, body) {
  const sql = db();
  const c = await membership(sql, convId, user.id);
  if (!c.is_group) throw new HttpError(400, 'Chỉ nhóm mới có tên');
  const name = s(body.name, 40); if (!name) throw new HttpError(400, 'Nhập tên group');
  await sql.begin(async (t) => { await t`update chat_convs set name=${name} where id=${convId}`; await sysMsg(t, convId, user.id, { t: 'renamed', by: user.id, name }); });
  await ping((await activeMembers(sql, convId)).map((m) => m.user_id), { e: 'conv', c: String(convId) });
  return { ok: true };
}

// add members: they get the current key now; the adder's browser then shares every older version (whole history)
export async function addMembers(user, convId, body) {
  const sql = db();
  const c = await membership(sql, convId, user.id);
  if (!c.is_group) throw new HttpError(400, 'Chỉ dùng cho nhóm');
  const add = [...new Set((body.add || []).map(uidNum))];
  if (!add.length) throw new HttpError(400, 'Chọn người');
  const ok = await sql`select id from users where id in ${sql(add)} and active`;
  if (ok.length !== add.length) throw new HttpError(400, 'Có người không còn hoạt động');
  const withKey = await usersWithKeys(sql, add);
  const keys = keysFor(body, withKey);
  await sql.begin(async (t) => {
    for (const u of add) await t`insert into chat_members (conv_id, user_id) values (${convId}, ${u}) on conflict (conv_id, user_id) do update set left_at=null, joined_at=now()`;
    for (const [u, w] of keys) await t`insert into chat_conv_keys (conv_id, version, user_id, wrapped) values (${convId}, ${c.key_version}, ${u}, ${w}) on conflict do nothing`;
    await sysMsg(t, convId, user.id, { t: 'added', by: user.id, users: add });
  });
  await ping((await activeMembers(sql, convId)).map((m) => m.user_id), { e: 'conv', c: String(convId) });
  return { ok: true };
}

export async function leaveConv(user, convId) {
  const sql = db();
  const c = await membership(sql, convId, user.id);
  if (!c.is_group) throw new HttpError(400, 'Chat 1-1: dùng "Xóa tất cả tin nhắn" thay vì rời');
  await sql.begin(async (t) => {
    await sysMsg(t, convId, user.id, { t: 'left', by: user.id });
    await t`update chat_members set left_at=now() where conv_id=${convId} and user_id=${user.id}`;
    await t`update chat_convs set rotate_needed=true where id=${convId}`; // new key so the person who left cannot read new messages
  });
  await ping((await activeMembers(sql, convId)).map((m) => m.user_id), { e: 'conv', c: String(convId) });
  return { ok: true };
}

// new conversation key (member left / account turned off or on / someone reset their Chat PIN)
export async function rotate(user, convId, body) {
  const sql = db();
  const c = await membership(sql, convId, user.id);
  const version = Number(body.version);
  if (version !== c.key_version + 1) throw new HttpError(409, 'Khóa đã đổi - tải lại trang');
  const ms = (await activeMembers(sql, convId)).filter((m) => m.active).map((m) => m.user_id);
  const withKey = await usersWithKeys(sql, ms);
  const keys = keysFor(body, withKey);
  const done = await sql.begin(async (t) => {
    const r = await t`update chat_convs set key_version=${version}, rotate_needed=false where id=${convId} and key_version=${c.key_version} returning id`;
    if (!r.length) return false;
    for (const [u, w] of keys) await t`insert into chat_conv_keys (conv_id, version, user_id, wrapped) values (${convId}, ${version}, ${u}, ${w})`;
    return true;
  });
  if (!done) throw new HttpError(409, 'Khóa đã đổi - tải lại trang');
  await ping(ms, { e: 'conv', c: String(convId) });
  return { ok: true, version };
}

// share key versions with members who miss them (body.items = [{u, v, w}])
export async function shareKeys(user, convId, body) {
  const sql = db();
  await membership(sql, convId, user.id);
  const ms = (await activeMembers(sql, convId)).filter((m) => m.active).map((m) => m.user_id);
  const n = new Set();
  for (const it of (Array.isArray(body.items) ? body.items : []).slice(0, 500)) {
    const uid = uidNum(it.u); const ver = Number(it.v);
    if (!ms.includes(uid) || !Number.isInteger(ver) || ver < 1) continue;
    const [k] = await sql`select reset_at from chat_keys where user_id=${uid} and wrapped is not null`;
    if (!k) continue;
    const [v] = await sql`select min(created_at) as t from chat_conv_keys where conv_id=${convId} and version=${ver}`;
    if (!v?.t) continue;
    if (k.reset_at && new Date(k.reset_at) > new Date(v.t)) continue;
    const r = await sql`insert into chat_conv_keys (conv_id, version, user_id, wrapped) values (${convId}, ${ver}, ${uid}, ${b64(it.w, 800, 'key')}) on conflict do nothing returning user_id`;
    if (r.length) n.add(uid);
  }
  if (n.size) await ping([...n], { e: 'conv', c: String(convId) });
  return { ok: true, shared: n.size };
}
// when someone finishes their first Chat PIN: ask online members to share keys
async function sharePending(uid) {
  const sql = db();
  const convs = await sql`select conv_id from chat_members where user_id=${uid} and left_at is null`;
  if (!convs.length) return;
  const ms = await sql`select distinct user_id from chat_members where conv_id in ${sql(convs.map((c) => c.conv_id))} and left_at is null`;
  await ping(ms.map((m) => m.user_id), { e: 'need' });
}

export async function setMine(user, convId, body) {
  const sql = db();
  await membership(sql, convId, user.id);
  const BG = ['white', 'sky', 'mint', 'peach', 'lav', 'paper', 'dots', 'tet'];
  const bg = BG.includes(body.bg) ? body.bg : null;
  await sql`update chat_members set bg=${bg} where conv_id=${convId} and user_id=${user.id}`;
  return { ok: true };
}

export async function markRead(user, convId, body) {
  const sql = db();
  const c = await membership(sql, convId, user.id);
  const id = Math.min(Number(body.id) || 0, Number(c.last_msg_id));
  if (id <= Number(c.last_read_id)) return { ok: true };
  await sql`update chat_members set last_read_id=${id} where conv_id=${convId} and user_id=${user.id} and last_read_id < ${id}`;
  await ping((await activeMembers(sql, convId)).map((m) => m.user_id), { e: 'read', c: String(convId), u: user.id });
  return { ok: true };
}

// "Xóa tất cả tin nhắn" = hide everything up to now from MY view only. Always asks the Chat PIN.
export async function hideMine(user, body) {
  const sql = db();
  await checkPin(sql, user.id, body.auth);
  if (body.conv_id) {
    const c = await membership(sql, Number(body.conv_id), user.id);
    await sql`update chat_members set hidden_before=${c.last_msg_id}, last_read_id=greatest(last_read_id, ${c.last_msg_id}) where conv_id=${c.id} and user_id=${user.id}`;
  } else {
    await sql`update chat_members m set hidden_before=c.last_msg_id, last_read_id=greatest(m.last_read_id, c.last_msg_id)
      from chat_convs c where c.id=m.conv_id and m.user_id=${user.id}`;
  }
  return { ok: true };
}

// ================= messages =================
const MSG_COLS = (sql) => sql`m.id, m.conv_id, m.sender_id, m.kind, m.v, m.iv, m.ct, m.sticker, m.file_id, m.task_id, m.created_at, m.recalled_at`;
export async function listMsgs(user, convId, url) {
  const sql = db();
  const c = await membership(sql, convId, user.id);
  const before = Number(url.searchParams.get('before')) || null;
  const after = Number(url.searchParams.get('after')) || null;
  const all = url.searchParams.get('all') === '1';
  const lim = all ? 3000 : Math.min(Number(url.searchParams.get('limit')) || 60, 200);
  const floor = Number(c.hidden_before) || 0;
  let rows;
  if (after) rows = await sql`select ${MSG_COLS(sql)} from chat_messages m where m.conv_id=${convId} and m.id > ${Math.max(after, floor)} order by m.id limit ${lim}`;
  else rows = (await sql`select ${MSG_COLS(sql)} from chat_messages m where m.conv_id=${convId} and m.id > ${floor}
      ${before ? sql`and m.id < ${before}` : sql``} order by m.id desc limit ${lim}`).reverse();
  return { msgs: rows, ...(await msgExtras(sql, convId, rows)), more: !after && rows.length === lim };
}
export async function getMsgs(user, convId, url) {
  const sql = db();
  const c = await membership(sql, convId, user.id);
  const ids = String(url.searchParams.get('ids') || '').split(',').map(Number).filter((n) => Number.isInteger(n) && n > 0).slice(0, 100);
  if (!ids.length) return { msgs: [], reacts: [], tasks: [], files: [] };
  const rows = await sql`select ${MSG_COLS(sql)} from chat_messages m where m.conv_id=${convId} and m.id in ${sql(ids)} and m.id > ${c.hidden_before}`;
  return { msgs: rows, ...(await msgExtras(sql, convId, rows)) };
}
async function msgExtras(sql, convId, rows) {
  const ids = rows.map((r) => r.id);
  const tids = rows.map((r) => r.task_id).filter(Boolean);
  const fids = rows.map((r) => r.file_id).filter(Boolean);
  return {
    reacts: ids.length ? await sql`select msg_id, user_id, emoji from chat_reactions where msg_id in ${sql(ids)} order by created_at` : [],
    tasks: tids.length ? await sql`select id, conv_id, msg_id, v, iv, ct, assignee_id, due, done, done_by, created_by, deleted_at from chat_tasks where id in ${sql(tids)}` : [],
    files: fids.length ? await sql`select id, size, deleted_at is not null as gone from chat_files where id in ${sql(fids)}` : [],
  };
}

async function insertMsg(sql, user, conv, data) {
  const [m] = await sql`insert into chat_messages ${sql(data)} returning id, conv_id, sender_id, kind, v, iv, ct, sticker, file_id, task_id, created_at`;
  await sql`update chat_convs set last_msg_id=${m.id}, last_at=${m.created_at} where id=${conv.id}`;
  await sql`update chat_members set last_read_id=${m.id} where conv_id=${conv.id} and user_id=${user.id}`;
  return m;
}
function checkVersion(conv, v) {
  if (conv.rotate_needed) throw new HttpError(409, 'ROTATE');
  if (Number(v) !== conv.key_version) throw new HttpError(409, 'KEY');
}

export async function sendMsg(user, convId, body) {
  const sql = db();
  const c = await membership(sql, convId, user.id);
  await frozenCheck(sql, c, user.id);
  const kind = KINDS.includes(body.kind) ? body.kind : 'text';
  const data = { conv_id: convId, sender_id: user.id, kind };
  if (kind === 'sticker') {
    const st = String(body.sticker || '');
    if (!/^[a-z]{2,8}:\d{1,2}$/.test(st)) throw new HttpError(400, 'Sticker không hợp lệ');
    data.sticker = st;
  } else {
    checkVersion(c, body.v);
    data.v = c.key_version; data.iv = b64(body.iv, 40, 'iv'); data.ct = b64(body.ct, 40000, 'message');
    if (kind === 'file' || kind === 'image') {
      const [f] = await sql`select id from chat_files where id=${Number(body.file_id) || 0} and conv_id=${convId} and uploader_id=${user.id} and deleted_at is null`;
      if (!f) throw new HttpError(400, 'Không thấy file - gửi lại');
      data.file_id = f.id;
    }
  }
  const m = await insertMsg(sql, user, c, data);
  await notify(sql, c, m, user.id);
  return { id: m.id, created_at: m.created_at };
}

// BUZZ!: max 1 per 10 seconds per sender per chat
// v70: the same endpoint also sends the screen effects "fx:heart" (thả ngàn tim) and "fx:kiss" (Chụt hun màn hình); kept in the plain sticker column
const FX = ['heart', 'kiss', 'angry', 'rain'];
export async function buzz(user, convId, body = {}) {
  const sql = db();
  const fx = FX.includes(body?.fx) ? body.fx : null; const stk = fx ? 'fx:' + fx : null;
  const c = await membership(sql, convId, user.id);
  await frozenCheck(sql, c, user.id);
  const [last] = await sql`select 1 from chat_messages where conv_id=${convId} and sender_id=${user.id} and kind='buzz' and sticker is not distinct from ${stk} and created_at > now() - interval '10 seconds' limit 1`;
  if (last) throw new HttpError(429, fx ? 'Từ từ… mỗi 10 giây chỉ gửi được 1 lần' : 'Từ từ… mỗi 10 giây chỉ BUZZ được 1 lần');
  const m = await insertMsg(sql, user, c, { conv_id: convId, sender_id: user.id, kind: 'buzz', sticker: stk });
  await notify(sql, c, m, user.id, fx ? { fx } : { buzz: 1 });
  return { id: m.id };
}

async function removeFile(sql, fileId) {
  const [f] = await sql`update chat_files set deleted_at=now(), data=null where id=${fileId} and deleted_at is null returning path`;
  if (f?.path && SB()) {
    try { await sbFetch(`/storage/v1/object/${BUCKET}`, { method: 'DELETE', body: JSON.stringify({ prefixes: [f.path] }) }); }
    catch (e) { console.error('storage delete', e.message); }
  }
}

// v79: photos / files are kept 30 days, then removed (Storage + database). Files never sent in a message: removed after 1 day.
export const FILE_DAYS = 30;
export async function cleanupOldFiles() {
  const sql = db();
  const old = await sql`update chat_files set deleted_at=now(), data=null where deleted_at is null and created_at < now() - ${FILE_DAYS + ' days'}::interval returning path`;
  const lost = await sql`update chat_files f set deleted_at=now(), data=null where f.deleted_at is null and f.created_at < now() - interval '1 day'
      and not exists (select 1 from chat_messages m where m.file_id = f.id) returning path`;
  const paths = [...old, ...lost].map((r) => r.path).filter(Boolean);
  if (paths.length && SB()) {
    for (let k = 0; k < paths.length; k += 100) {
      try { await sbFetch(`/storage/v1/object/${BUCKET}`, { method: 'DELETE', body: JSON.stringify({ prefixes: paths.slice(k, k + 100) }) }); }
      catch (e) { console.error('storage delete', e.message); }
    }
  }
  return { expired: old.length, unsent: lost.length };
}

// Recall: own message, within 24 hours (checked here, not only in the browser). Everyone sees "Message recalled".
export async function recall(user, msgId) {
  const sql = db();
  const [m] = await sql`select m.*, u.active from chat_messages m join users u on u.id=m.sender_id where m.id=${msgId}`;
  if (!m) throw new HttpError(404, 'Không thấy tin nhắn');
  const c = await membership(sql, m.conv_id, user.id);
  if (m.sender_id !== user.id) throw new HttpError(403, 'Chỉ thu hồi được tin của mình');
  if (m.recalled_at) return { ok: true };
  if (['sys', 'buzz'].includes(m.kind)) throw new HttpError(400, 'Không thu hồi được tin này');
  const r = await sql`update chat_messages set ct=null, iv=null, sticker=null, recalled_at=now()
    where id=${msgId} and sender_id=${user.id} and recalled_at is null and created_at > now() - interval '24 hours' returning id`;
  if (!r.length) throw new HttpError(400, 'Quá 24 giờ - không thu hồi được nữa');
  await sql`delete from chat_reactions where msg_id=${msgId}`;
  if (m.file_id) await removeFile(sql, m.file_id);
  if (m.task_id) await sql`update chat_tasks set deleted_at=now(), ct=null, iv=null where id=${m.task_id}`;
  if (Number(c.pinned_msg) === Number(msgId)) await sql`update chat_convs set pinned_msg=null where id=${c.id}`;
  await sql`update chat_announcements set active=false where msg_id=${msgId}`;
  await ping((await activeMembers(sql, c.id)).map((x) => x.user_id), { e: 'upd', c: String(c.id), m: String(msgId) });
  return { ok: true };
}

export async function react(user, msgId, body) {
  const sql = db();
  const emoji = String(body.emoji || '');
  if (!EMOJI.includes(emoji)) throw new HttpError(400, 'Biểu tượng không hợp lệ');
  const [m] = await sql`select conv_id, recalled_at, kind from chat_messages where id=${msgId}`;
  if (!m || m.recalled_at || m.kind === 'sys') throw new HttpError(404, 'Không thấy tin nhắn');
  const c = await membership(sql, m.conv_id, user.id);
  await frozenCheck(sql, c, user.id);
  const del = await sql`delete from chat_reactions where msg_id=${msgId} and user_id=${user.id} and emoji=${emoji} returning msg_id`;
  if (!del.length) await sql`insert into chat_reactions (msg_id, user_id, emoji) values (${msgId}, ${user.id}, ${emoji}) on conflict do nothing`;
  await ping((await activeMembers(sql, c.id)).map((x) => x.user_id), { e: 'upd', c: String(c.id), m: String(msgId) });
  return { ok: true, on: !del.length };
}

export async function pin(user, convId, body) {
  const sql = db();
  const c = await membership(sql, convId, user.id);
  await frozenCheck(sql, c, user.id);
  if (!c.is_group && body.msg_id) throw new HttpError(400, 'Chỉ ghim tin trong group');
  let id = body.msg_id ? Number(body.msg_id) : null;
  if (id) {
    const [m] = await sql`select id from chat_messages where id=${id} and conv_id=${convId} and recalled_at is null and kind in ('text','ann','task','file','image')`;
    if (!m) throw new HttpError(400, 'Không ghim được tin này');
  } else id = null;
  await sql`update chat_convs set pinned_msg=${id} where id=${convId}`;
  await ping((await activeMembers(sql, convId)).map((x) => x.user_id), { e: 'conv', c: String(convId) });
  return { ok: true };
}

// ================= files (encrypted on the device; the server never sees the bytes in clear) =================
export async function newFile(user, body) {
  const sql = db();
  const convId = Number(body.conv_id);
  const c = await membership(sql, convId, user.id);
  await frozenCheck(sql, c, user.id);
  const size = Number(body.size) || 0;
  if (size <= 0 || size > 15 * 1024 * 1024) throw new HttpError(400, 'File quá lớn (tối đa 15 MB)');
  const path = `${convId}/${crypto.randomBytes(18).toString('base64url')}`;
  const [f] = await sql`insert into chat_files (conv_id, uploader_id, path, size) values (${convId}, ${user.id}, ${path}, ${size}) returning id`;
  if (SB()) {
    try {
      const r = await sbFetch(`/storage/v1/object/upload/sign/${BUCKET}/${encPath(path)}`, { method: 'POST', body: '{}' });
      const u = r.url || r.signedURL || '';
      if (u) return { id: f.id, upload: SB().url + '/storage/v1' + (u.startsWith('/') ? u : '/' + u), small: size <= DB_MAX };
      throw new Error('no upload url');
    } catch (e) {
      // v47: Storage not reachable / bucket missing / wrong key -> keep small files (photos ~200 KB) in the database
      console.error('storage sign', e.message);
      if (size > DB_MAX) throw new HttpError(502, 'Supabase Storage lỗi (' + String(e.message).slice(0, 120) + '). Xem /api/health');
    }
  }
  if (size > DB_MAX) throw new HttpError(400, 'File quá lớn khi chưa có Supabase Storage (tối đa 4 MB)');
  return { id: f.id, dev: true };
}
const DB_MAX = 4 * 1024 * 1024; // Netlify request limit is 6 MB (base64 adds 1/3)
export async function putFileData(user, fileId, body) {
  const raw = Buffer.from(b64(body.data, 6 * 1024 * 1024, 'file'), 'base64');
  if (raw.length > DB_MAX) throw new HttpError(400, 'File quá lớn (tối đa 4 MB khi lưu trong database)');
  const r = await db()`update chat_files set data=${raw}, path=null, uploaded=true where id=${fileId} and uploader_id=${user.id} and deleted_at is null returning id`;
  if (!r.length) throw new HttpError(404, 'Không thấy file');
  return { ok: true };
}
export async function getFile(user, fileId) {
  const sql = db();
  const [f] = await sql`select id, conv_id, path, deleted_at, created_at, data is not null as has_data from chat_files where id=${fileId}`;
  if (!f) throw new HttpError(404, 'Không thấy file');
  await membership(sql, f.conv_id, user.id);
  if (f.deleted_at) throw new HttpError(410, new Date(f.created_at) < new Date(Date.now() - FILE_DAYS * 864e5) ? `File đã tự xóa (hình / file chỉ giữ ${FILE_DAYS} ngày)` : 'File đã bị thu hồi');
  if (f.has_data || !SB()) {
    const [d] = await sql`select data from chat_files where id=${fileId}`;
    if (!d?.data) throw new HttpError(404, 'File chưa gửi xong');
    return { data: Buffer.from(d.data).toString('base64') };
  }
  const r = await sbFetch(`/storage/v1/object/sign/${BUCKET}/${encPath(f.path)}`, { method: 'POST', body: JSON.stringify({ expiresIn: 300 }) });
  const u = r.signedURL || r.signedUrl || '';
  return { url: SB().url + '/storage/v1' + (u.startsWith('/') ? u : '/' + u) };
}

// ================= tasks =================
export async function newTask(user, convId, body) {
  const sql = db();
  const c = await membership(sql, convId, user.id);
  await frozenCheck(sql, c, user.id);
  checkVersion(c, body.v);
  let who = body.assignee_id ? uidNum(body.assignee_id) : null;
  if (who) {
    const [ok] = await sql`select 1 from chat_members m join users u on u.id=m.user_id and u.active where m.conv_id=${convId} and m.user_id=${who} and m.left_at is null`;
    if (!ok) throw new HttpError(400, 'Người này không ở trong chat');
  } else if (!c.is_group) who = null;
  const due = body.due ? isoDate(body.due) : null;
  const iv = b64(body.iv, 40, 'iv'); const ct = b64(body.ct, 4000, 'task');
  const m = await sql.begin(async (t) => {
    const [tk] = await t`insert into chat_tasks (conv_id, v, iv, ct, assignee_id, due, created_by) values (${convId}, ${c.key_version}, ${iv}, ${ct}, ${who}, ${due}, ${user.id}) returning id`;
    const msg = await insertMsg(t, user, c, { conv_id: convId, sender_id: user.id, kind: 'task', task_id: tk.id, v: c.key_version, iv, ct });
    await t`update chat_tasks set msg_id=${msg.id} where id=${tk.id}`;
    return msg;
  });
  await notify(sql, c, m, user.id);
  return { id: m.task_id, msg_id: m.id };
}
export async function setTask(user, taskId, body) {
  const sql = db();
  const [t] = await sql`select * from chat_tasks where id=${taskId} and deleted_at is null`;
  if (!t) throw new HttpError(404, 'Không thấy task');
  const c = await membership(sql, t.conv_id, user.id);
  await frozenCheck(sql, c, user.id);
  const upd = {};
  if ('done' in body) { upd.done = !!body.done; upd.done_by = upd.done ? user.id : null; upd.done_at = upd.done ? new Date() : null; }
  if ('due' in body) upd.due = body.due ? isoDate(body.due) : null;
  if (!Object.keys(upd).length) return { ok: true };
  await sql`update chat_tasks set ${sql(upd)} where id=${taskId}`;
  await ping((await activeMembers(sql, c.id)).map((x) => x.user_id), { e: 'task', c: String(c.id), m: String(t.msg_id || '') });
  return { ok: true };
}
export async function listTasks(user) {
  const sql = db();
  return sql`select t.id, t.conv_id, t.msg_id, t.v, t.iv, t.ct, t.assignee_id, t.due, t.done, t.done_by, t.created_by, t.created_at
    from chat_tasks t join chat_members m on m.conv_id=t.conv_id and m.user_id=${user.id} and m.left_at is null
    where t.deleted_at is null and (not t.done or t.done_at > now() - interval '30 days') and t.msg_id > m.hidden_before
    order by t.done, t.due nulls last, t.id`;
}

// ================= chat reminders (only the owner; text encrypted to the owner's own key) =================
export async function listReminders(user) {
  return db()`select r.id, r.conv_id, r.msg_id, r.remind_on, r.client_id, r.data, r.created_at, c.client_no,
      p.first_name, p.last_name
    from chat_reminders r left join clients c on c.id=r.client_id and c.deleted_at is null
    left join lateral (select first_name, last_name from persons pp where pp.client_id=c.id and pp.deleted_at is null order by pp.is_primary desc, pp.sort limit 1) p on true
    where r.owner_id=${user.id} order by r.remind_on, r.id`;
}
export async function addReminder(user, body) {
  const sql = db();
  const convId = body.conv_id ? Number(body.conv_id) : null;
  if (convId) await membership(sql, convId, user.id);
  const on = isoDate(body.remind_on); if (!on) throw new HttpError(400, 'Chọn ngày');
  let client = body.client_id ? Number(body.client_id) : null;
  if (client) { const [x] = await sql`select id from clients where id=${client} and deleted_at is null`; if (!x) client = null; }
  const [r] = await sql`insert into chat_reminders (owner_id, conv_id, msg_id, remind_on, client_id, data)
    values (${user.id}, ${convId}, ${body.msg_id ? Number(body.msg_id) : null}, ${on}, ${client}, ${b64(body.data, 6000, 'reminder')}) returning id`;
  return { id: r.id };
}
export async function updReminder(user, id, body) {
  const sql = db();
  const upd = {};
  if ('remind_on' in body) upd.remind_on = isoDate(body.remind_on);
  if ('data' in body) upd.data = b64(body.data, 6000, 'reminder');
  if (!Object.keys(upd).length) return { ok: true };
  const r = await sql`update chat_reminders set ${sql(upd)} where id=${id} and owner_id=${user.id} returning id`;
  if (!r.length) throw new HttpError(404, 'Không thấy nhắc nhở');
  return { ok: true };
}
export async function delReminder(user, id) {
  await db()`delete from chat_reminders where id=${id} and owner_id=${user.id}`;
  return { ok: true };
}
export async function dueChatReminders(uid) {
  const [r] = await db()`select count(*)::int as n from chat_reminders where owner_id=${uid} and remind_on <= (now() at time zone 'America/Los_Angeles')::date`;
  return r.n;
}

// ================= team announcement =================
export async function announce(user, convId, body) {
  const sql = db();
  if (user.role !== 'admin') throw new HttpError(403, 'Chỉ admin');
  const c = await membership(sql, convId, user.id);
  if (!c.is_group) throw new HttpError(400, 'Thông báo chỉ gửi vào nhóm');
  checkVersion(c, body.v);
  const m = await sql.begin(async (t) => {
    const msg = await insertMsg(t, user, c, { conv_id: convId, sender_id: user.id, kind: 'ann', v: c.key_version, iv: b64(body.iv, 40, 'iv'), ct: b64(body.ct, 8000, 'text') });
    await t`update chat_announcements set active=false where conv_id=${convId} and active`;
    const [a] = await t`insert into chat_announcements (conv_id, msg_id, created_by) values (${convId}, ${msg.id}, ${user.id}) returning id`;
    await t`insert into chat_ann_seen (ann_id, user_id) values (${a.id}, ${user.id})`;
    await t`update chat_convs set pinned_msg=${msg.id} where id=${convId}`;
    return msg;
  });
  await notify(sql, c, m, user.id, { ann: 1 });
  return { id: m.id };
}
export async function annSeen(user, annId) {
  const sql = db();
  const [a] = await sql`select conv_id from chat_announcements where id=${annId}`;
  if (!a) throw new HttpError(404, 'Không thấy');
  await membership(sql, a.conv_id, user.id);
  await sql`insert into chat_ann_seen (ann_id, user_id) values (${annId}, ${user.id}) on conflict do nothing`;
  await ping((await activeMembers(sql, a.conv_id)).map((x) => x.user_id), { e: 'ann' });
  return { ok: true };
}
export async function annEnd(user, annId) {
  if (user.role !== 'admin') throw new HttpError(403, 'Chỉ admin');
  const sql = db();
  const [a] = await sql`update chat_announcements set active=false where id=${annId} returning conv_id, msg_id`;
  if (a) {
    await sql`update chat_convs set pinned_msg=null where id=${a.conv_id} and pinned_msg=${a.msg_id}`;
    await ping((await activeMembers(sql, a.conv_id)).map((x) => x.user_id), { e: 'conv', c: String(a.conv_id) });
  }
  return { ok: true };
}

// ================= auto-link: the browser sends only the numbers it found =================
export async function lookup(body) {
  const sql = db();
  const ns = [...new Set((Array.isArray(body.ns) ? body.ns : []).map((x) => String(x).trim()).filter((x) => x && x.length <= 30))].slice(0, 40);
  const out = {};
  for (const n of ns) {
    if (n.startsWith('#')) {
      const no = Number(n.slice(1));
      if (!Number.isInteger(no) || no <= 0 || no > 99999999) continue;
      // v73: short numbers (#242) = Medicare folder # first (Client # are 5 digits)
      if (no < 10000) {
        const [f0] = await sql`select folder_no, name from mc_folders where folder_no=${no} and deleted_at is null order by folder_sfx limit 1`;
        if (f0) { out[n] = { t: 'folder', no: f0.folder_no, name: f0.name }; continue; }
      }
      const [c] = await sql`select c.id, c.client_no, p.first_name, p.last_name from persons p join clients c on c.id=p.client_id
          where p.client_no=${no} and p.deleted_at is null and c.deleted_at is null
        union all
        select c.id, c.client_no, p.first_name, p.last_name from clients c
          left join lateral (select * from persons pp where pp.client_id=c.id and pp.deleted_at is null order by pp.is_primary desc, pp.sort limit 1) p on true
          where c.client_no=${no} and c.deleted_at is null limit 1`;
      if (c) { out[n] = { t: 'client', id: c.id, name: [c.first_name, c.last_name].filter(Boolean).join(' ') }; continue; }
      const [f] = await sql`select folder_no, name from mc_folders where folder_no=${no} and deleted_at is null limit 1`;
      if (f) out[n] = { t: 'folder', no: f.folder_no, name: f.name };
      continue;
    }
    if (/^\d{1,5}$/.test(n) || !/\d/.test(n) || n.length < 6) continue; // bare 5-digit numbers are NOT linked
    const key = n.toUpperCase();
    const [p] = await sql`select c.id, p.first_name, p.last_name, 'Case #' as k from policies y join clients c on c.id=y.client_id and c.deleted_at is null
        left join lateral (select * from persons pp where pp.client_id=c.id and pp.deleted_at is null order by pp.is_primary desc, pp.sort limit 1) p on true
        where y.deleted_at is null and upper(trim(y.case_no))=${key}
      union all
      select c.id, p.first_name, p.last_name, 'Member ID' from member_ids x join clients c on c.id=x.client_id and c.deleted_at is null
        left join lateral (select * from persons pp where pp.client_id=c.id and pp.deleted_at is null order by pp.is_primary desc, pp.sort limit 1) p on true
        where x.deleted_at is null and upper(trim(x.member_id))=${key} limit 1`;
    if (p) { out[n] = { t: 'client', id: p.id, name: [p.first_name, p.last_name].filter(Boolean).join(' '), k: p.k }; continue; }
    const [mf] = await sql`select f.folder_no, f.name from mc_member_ids x join mc_folders f on f.id=x.folder_id and f.deleted_at is null
      where x.deleted_at is null and upper(trim(x.member_id))=${key} limit 1`;
    if (mf) { out[n] = { t: 'folder', no: mf.folder_no, name: mf.name, k: 'Medicare member ID' }; continue; }
    const [la] = await sql`select client_name, class from la_policies where deleted_at is null and upper(trim(policy_no))=${key} limit 1`;
    if (la) out[n] = { t: 'life', name: la.client_name, k: (la.class || 'Life') + ' policy #' };
  }
  return out;
}

// ================= Web Push subscriptions =================
export async function pushSub(user, body) {
  const ep = String(body.endpoint || '');
  if (!/^https:\/\//.test(ep) || ep.length > 1000) throw new HttpError(400, 'Đăng ký thông báo không hợp lệ');
  const p256dh = b64(body.keys?.p256dh, 200, 'key'); const auth = b64(body.keys?.auth, 100, 'key');
  await db()`insert into push_subs (user_id, endpoint, p256dh, auth) values (${user.id}, ${ep}, ${p256dh}, ${auth})
    on conflict (endpoint) do update set user_id=excluded.user_id, p256dh=excluded.p256dh, auth=excluded.auth`;
  return { ok: true };
}
export async function pushUnsub(user, body) {
  await db()`delete from push_subs where endpoint=${String(body.endpoint || '')} and user_id=${user.id}`;
  return { ok: true };
}

// ================= v47: Trang tab Online / Offline -> everyone gets a notice =================
export async function presenceNotice(user, on) {
  await pingTeam({ e: 'prof', u: user.id, st: on ? 'on' : 'off' });
  const others = (await db()`select id from users where active and id <> ${user.id}`).map((r) => r.id);
  await push(others, { t: 'st', u: user.id, from: await nameOf(db(), user.id), on: !!on });
}

// ================= admin turns an account off / on =================
// Off: sessions already deleted by admin.mjs; push subscriptions removed; their groups need a new key
// (they are left out). 1-1 chats with them become read-only. Their messages stay; nobody can recall them.
// On again: groups get a new key that includes them.
export async function userActiveChanged(sql, uid, active) {
  await sql`update chat_convs set rotate_needed=true where is_group and id in (select conv_id from chat_members where user_id=${uid} and left_at is null)`;
  if (!active) await sql`delete from push_subs where user_id=${uid}`;
  const ms = await sql`select distinct m.user_id from chat_members m where m.conv_id in (select conv_id from chat_members where user_id=${uid}) and m.left_at is null`;
  await ping(ms.map((m) => m.user_id), { e: 'conv' }).catch(() => {});
  await pingTeam({ e: 'prof', u: uid }).catch(() => {});
}

// ================= v91: Office Important (everybody can pin; NEW badge; push) =================
// Plain text on purpose (office notices, not private chat). Max 40 live items; newest first.
const IMP_TAGS = ['Office', 'Tax', 'Medicare', 'Payroll', 'Khác'];
export async function impList(user) {
  const sql = db();
  const rows = await sql`select i.id, i.body, i.tag, i.pinned_by, i.pinned_name, i.created_at,
      (s.user_id is null and i.pinned_by is distinct from ${user.id}) as is_new
    from office_important i left join office_important_seen s on s.item_id=i.id and s.user_id=${user.id}
    where i.removed_at is null order by i.created_at desc limit 40`;
  return { rows, tags: IMP_TAGS, new: rows.filter((r) => r.is_new).length };
}
export async function impAdd(user, body) {
  const text = String(body.body ?? '').trim().slice(0, 600);
  if (!text) throw new HttpError(400, 'Nhập nội dung cần ghim');
  const tag = IMP_TAGS.includes(body.tag) ? body.tag : 'Office';
  const sql = db();
  const name = await nameOf(sql, user.id);
  const [r] = await sql`insert into office_important (body, tag, pinned_by, pinned_name) values (${text}, ${tag}, ${user.id}, ${name}) returning id`;
  await sql`insert into office_important_seen (user_id, item_id) values (${user.id}, ${r.id}) on conflict do nothing`;
  const others = (await sql`select id from users where active and id <> ${user.id}`).map((x) => x.id);
  await ping(others, { e: 'imp', id: String(r.id) });
  await push(others, { t: 'imp', id: String(r.id), from: name, text: text.length > 80 ? text.slice(0, 79) + '…' : text, tag });
  return { id: r.id };
}
export async function impEdit(user, id, body) {
  const sql = db();
  const [r] = await sql`select pinned_by from office_important where id=${Number(id)} and removed_at is null`;
  if (!r) throw new HttpError(404, 'Không thấy');
  if (r.pinned_by !== user.id && user.role !== 'admin') throw new HttpError(403, 'Chỉ người ghim hoặc admin được sửa');
  const text = String(body.body ?? '').trim().slice(0, 600);
  if (!text) throw new HttpError(400, 'Nhập nội dung');
  const tag = IMP_TAGS.includes(body.tag) ? body.tag : 'Office';
  await sql`update office_important set body=${text}, tag=${tag} where id=${Number(id)}`;
  await pingTeam({ e: 'imp' });
  return { ok: true };
}
export async function impSeen(user, body) {
  const sql = db();
  const ids = (Array.isArray(body.ids) ? body.ids : []).map(Number).filter(Number.isFinite).slice(0, 60);
  if (ids.length) await sql`insert into office_important_seen (user_id, item_id) select ${user.id}, id from office_important where id in ${sql(ids)} on conflict do nothing`;
  return { ok: true };
}
export async function impRemove(user, id) {
  const sql = db();
  const [r] = await sql`select pinned_by from office_important where id=${Number(id)} and removed_at is null`;
  if (!r) throw new HttpError(404, 'Không thấy');
  if (r.pinned_by !== user.id && user.role !== 'admin') throw new HttpError(403, 'Chỉ người ghim hoặc admin được gỡ');
  await sql`update office_important set removed_at=now(), removed_by=${String(user.display_name || user.id)} where id=${Number(id)}`;
  await pingTeam({ e: 'imp' });
  return { ok: true };
}
