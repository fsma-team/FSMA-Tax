// v24: second step for Admin sign-in = passkey (Face ID / fingerprint / Windows PIN), with 8 one-time backup codes.
// Flow: password OK -> short "ticket" (10 min) -> passkey (or backup code) -> session.
// An admin without a passkey must create one first (that is the only time a ticket may register one).
import crypto from 'node:crypto';
import bcrypt from 'bcryptjs';
import { generateRegistrationOptions, verifyRegistrationResponse, generateAuthenticationOptions, verifyAuthenticationResponse } from '@simplewebauthn/server';
import { db, json, HttpError, createSession, cookieHeader, sha256, newToken, env } from './core.mjs';

const TRUST = 'tax_trust';
const TRUST_DAYS = 30;
export const mfaRequired = (u) => u.role === 'admin';

const site = (req) => { const u = new URL(req.url); return { rpID: u.hostname, origin: u.origin }; };
const secure = () => (env('INSECURE_COOKIE') === '1' ? '' : ' Secure;');
const trustCookie = (t, age) => `${TRUST}=${t}; Path=/api; HttpOnly;${secure()} SameSite=Strict; Max-Age=${age}`;
const readTrust = (req) => (req.headers.get('cookie') || '').match(/(?:^|;\s*)tax_trust=([^;]+)/)?.[1] || null;

export async function isTrusted(req, userId) {
  const t = readTrust(req);
  if (!t) return false;
  const [r] = await db()`select 1 as x from trusted_devices where token_hash=${sha256(t)} and user_id=${userId} and expires_at > now()`;
  return !!r;
}

export async function newTicket(userId) {
  const sql = db(); const token = newToken();
  await sql`delete from mfa_tickets where expires_at < now()`;
  await sql`insert into mfa_tickets (token_hash, user_id, expires_at) values (${sha256(token)}, ${userId}, now() + interval '10 minutes')`;
  const [{ n }] = await sql`select count(*)::int as n from passkeys where user_id=${userId}`;
  return { mfa: n ? 'verify' : 'enroll', ticket: token };
}

async function ticketOf(token) {
  const sql = db();
  const [t] = await sql`select m.*, u.username, u.display_name, u.role, u.active from mfa_tickets m join users u on u.id=m.user_id
    where m.token_hash=${sha256(String(token || ''))} and m.expires_at > now()`;
  if (!t || !t.active) throw new HttpError(440, 'Sign-in timed out. Please sign in again.');
  return t;
}

async function regOptions(req, user, existing) {
  return generateRegistrationOptions({
    rpName: 'First Source Tax Portal', rpID: site(req).rpID,
    userID: new TextEncoder().encode('fsma-' + user.id), userName: user.username, userDisplayName: user.display_name,
    attestationType: 'none',
    excludeCredentials: existing.map((p) => ({ id: p.cred_id, transports: p.transports ? p.transports.split(',') : undefined })),
    authenticatorSelection: { residentKey: 'preferred', userVerification: 'required' },
  });
}
async function saveCredential(req, userId, challenge, response, name) {
  let v;
  try { v = await verifyRegistrationResponse({ response, expectedChallenge: challenge, expectedOrigin: site(req).origin, expectedRPID: site(req).rpID, requireUserVerification: true }); }
  catch (e) { console.error('passkey register', e.message); throw new HttpError(400, 'Passkey could not be verified. Please try again.'); }
  if (!v.verified || !challenge) throw new HttpError(400, 'Passkey could not be verified. Please try again.');
  const c = v.registrationInfo.credential;
  await db()`insert into passkeys (user_id, cred_id, public_key, counter, transports, name)
    values (${userId}, ${c.id}, ${Buffer.from(c.publicKey).toString('base64url')}, ${c.counter}, ${(c.transports || []).join(',')}, ${String(name || '').slice(0, 60)})`;
}

export async function makeCodes(userId) {
  const sql = db(); const codes = [];
  for (let i = 0; i < 8; i++) { const n = String(crypto.randomInt(0, 1e8)).padStart(8, '0'); codes.push(n.slice(0, 4) + '-' + n.slice(4)); }
  const hashes = await Promise.all(codes.map((c) => bcrypt.hash(c.replace('-', ''), 8)));
  await sql.begin(async (t) => {
    await t`delete from backup_codes where user_id=${userId}`;
    for (const h of hashes) await t`insert into backup_codes (user_id, code_hash) values (${userId}, ${h})`;
  });
  return codes;
}

// create the real session (+ remember this computer for 30 days when asked)
async function signIn(t, trust, extra = {}) {
  const sql = db();
  await sql`delete from mfa_tickets where token_hash=${t.token_hash}`;
  await sql`update users set last_login_at=now() where id=${t.user_id}`;
  const sess = await createSession(t.user_id);
  const res = json({ ok: true, ...extra });
  res.headers.append('set-cookie', cookieHeader(sess.token, sess.maxAge));
  if (trust) {
    const tk = newToken();
    await sql`delete from trusted_devices where expires_at < now()`;
    await sql`insert into trusted_devices (token_hash, user_id, expires_at) values (${sha256(tk)}, ${t.user_id}, now() + ${TRUST_DAYS + ' days'}::interval)`;
    res.headers.append('set-cookie', trustCookie(tk, TRUST_DAYS * 86400));
  }
  return res;
}

// routes used BEFORE there is a session
export async function mfaPublic(req, path, body) {
  const sql = db();
  const t = await ticketOf(body.ticket);
  const keys = await sql`select * from passkeys where user_id=${t.user_id}`;
  if (path === '/mfa/options') {
    const o = keys.length
      ? await generateAuthenticationOptions({ rpID: site(req).rpID, userVerification: 'required', allowCredentials: keys.map((p) => ({ id: p.cred_id, transports: p.transports ? p.transports.split(',') : undefined })) })
      : await regOptions(req, { id: t.user_id, username: t.username, display_name: t.display_name }, []);
    await sql`update mfa_tickets set challenge=${o.challenge} where token_hash=${t.token_hash}`;
    return json({ mode: keys.length ? 'verify' : 'enroll', options: o });
  }
  if (path === '/mfa/register') {
    if (keys.length) throw new HttpError(403, 'This account already has a passkey.');
    await saveCredential(req, t.user_id, t.challenge, body.response, body.name);
    const codes = await makeCodes(t.user_id);
    return signIn(t, !!body.trust, { codes });
  }
  if (path === '/mfa/verify') {
    const p = keys.find((k) => k.cred_id === body.response?.id);
    if (!p || !t.challenge) throw new HttpError(400, 'This passkey is not registered for this account.');
    let v;
    try {
      v = await verifyAuthenticationResponse({ response: body.response, expectedChallenge: t.challenge, expectedOrigin: site(req).origin, expectedRPID: site(req).rpID,
        requireUserVerification: true, credential: { id: p.cred_id, publicKey: Buffer.from(p.public_key, 'base64url'), counter: Number(p.counter) } });
    } catch (e) { console.error('passkey verify', e.message); throw new HttpError(400, 'Passkey could not be verified. Please try again.'); }
    if (!v.verified) throw new HttpError(400, 'Passkey could not be verified. Please try again.');
    await sql`update passkeys set counter=${v.authenticationInfo.newCounter}, last_used_at=now() where id=${p.id}`;
    return signIn(t, !!body.trust);
  }
  if (path === '/mfa/backup') {
    if (!keys.length) throw new HttpError(400, 'Set up your passkey first.');
    const [r] = await sql`update mfa_tickets set tries=tries+1 where token_hash=${t.token_hash} returning tries`;
    if (r.tries > 5) { await sql`delete from mfa_tickets where token_hash=${t.token_hash}`; throw new HttpError(440, 'Too many tries. Please sign in again.'); }
    const code = String(body.code || '').replace(/\D/g, '');
    if (code.length === 8) {
      for (const c of await sql`select * from backup_codes where user_id=${t.user_id} and used_at is null`) {
        if (await bcrypt.compare(code, c.code_hash)) {
          const used = await sql`update backup_codes set used_at=now() where id=${c.id} and used_at is null returning id`;
          if (!used.length) break;
          await sql`insert into activity_log (user_name, tab_name, kind, text) values (${t.display_name}, '', 'login', 'Đăng nhập bằng mã dự phòng')`.catch(() => {});
          return signIn(t, !!body.trust);
        }
      }
    }
    await new Promise((x) => setTimeout(x, 1500));
    throw new HttpError(400, 'That code is not valid.');
  }
  throw new HttpError(404, 'Not found');
}

// routes for a signed-in admin
export async function myMfa(user) {
  const sql = db();
  const keys = await sql`select id, name, created_at, last_used_at from passkeys where user_id=${user.id} order by id`;
  const [{ n }] = await sql`select count(*)::int as n from backup_codes where user_id=${user.id} and used_at is null`;
  return { passkeys: keys, codes: n };
}
export async function addOptions(req, user) {
  const sql = db();
  const keys = await sql`select * from passkeys where user_id=${user.id}`;
  const o = await regOptions(req, user, keys);
  const token = newToken();
  await sql`insert into mfa_tickets (token_hash, user_id, challenge, expires_at) values (${sha256(token)}, ${user.id}, ${o.challenge}, now() + interval '10 minutes')`;
  return { ticket: token, options: o };
}
export async function addPasskey(req, user, body) {
  const t = await ticketOf(body.ticket);
  if (t.user_id !== user.id) throw new HttpError(403, 'Not allowed');
  await saveCredential(req, user.id, t.challenge, body.response, body.name);
  await db()`delete from mfa_tickets where token_hash=${t.token_hash}`;
  return { ok: true };
}
export async function resetMfa(user, id) {
  if (id === user.id) throw new HttpError(400, 'Ask the other Admin to reset your passkey.');
  const sql = db();
  const [u] = await sql`select display_name from users where id=${id}`;
  if (!u) throw new HttpError(404, 'Not found');
  await sql`delete from passkeys where user_id=${id}`; await sql`delete from backup_codes where user_id=${id}`;
  await sql`delete from trusted_devices where user_id=${id}`; await sql`delete from sessions where user_id=${id}`;
  await sql`insert into activity_log (user_name, tab_name, kind, text) values (${user.display_name}, '', 'login', ${'Reset passkey của ' + u.display_name})`.catch(() => {});
  return { ok: true };
}
export const forgetDevices = (userId) => db()`delete from trusted_devices where user_id=${userId}`;
