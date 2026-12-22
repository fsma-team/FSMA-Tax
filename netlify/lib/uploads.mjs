// v25: client documents. Customer page tax.fsma.team/u/<code> (no login) + the staff side (Document Uploads tab, booking pop-up, Send upload link).
// The code in the link is the only key: it touches ONE folder and the client can only add files (cannot list, open or delete anything).
import crypto from 'node:crypto';
import { db, HttpError, s, todayLA } from './core.mjs';
import { smsCfg, fmtPhone, toE164, sendAtFor, queueSms, sendOne, siteUrl, fmtHour } from './sms.mjs';
import * as DBX from './dropbox.mjs';

const OK_EXT = new Set(['pdf', 'jpg', 'jpeg', 'png', 'heic', 'heif', 'gif', 'webp', 'tif', 'tiff', 'doc', 'docx', 'xls', 'xlsx', 'csv', 'txt', 'rtf', 'zip']);
const MAX_FILES = 25;
const DAYS_LINK = 30;
const DOWL = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const longDay = (d) => { const x = new Date(d + 'T12:00:00Z'); return `${DOWL[x.getUTCDay()]}, ${MON[x.getUTCMonth()]} ${x.getUTCDate()}`; };
const mmdd = (iso) => iso.slice(5, 7) + '-' + iso.slice(8, 10);
const laDay = (ts) => new Date(ts).toLocaleDateString('en-CA', { timeZone: 'America/Los_Angeles' });
const laStamp = (ts) => { // "02-03 2-14PM"
  const d = new Date(ts); const p = Object.fromEntries(new Intl.DateTimeFormat('en-US', { timeZone: 'America/Los_Angeles', month: '2-digit', day: '2-digit', hour: 'numeric', minute: '2-digit', hour12: true }).formatToParts(d).map((x) => [x.type, x.value]));
  return `${p.month}-${p.day} ${p.hour}-${p.minute}${p.dayPeriod}`;
};
const digits = (v) => String(v || '').replace(/\D/g, '').replace(/^1(?=\d{10}$)/, '');
const dashPhone = (v) => { const d = digits(v); return d.length === 10 ? `${d.slice(0, 3)}-${d.slice(3, 6)}-${d.slice(6)}` : d; };
const newCode = () => crypto.randomBytes(12).toString('base64url').replace(/[-_]/g, '').slice(0, 12).padEnd(12, 'x');
export const uploadLinkOf = (token) => `${siteUrl()}/u/${token}`;
export const UPLOAD_SMS = (link) => `Upload your tax documents (PDF or scanned) here: ${link}. Do not text SSN or bank/card numbers. Reply STOP to opt out.`;

// ---------- folder names ----------
// appointment: 01-18 - Anh Nguyen - 6654 · online: 12-31 - Onl - 12-24 - Hoa Truong - 714-555-0142 (first-upload day, request day only when different)
export function folderFor(u, bk, firstDay) {
  if (u.kind === 'appt') {
    const day = (bk && bk.day) || u.apptDay;
    const name = (bk && bk.client) || u.client;
    const ph = digits((bk && bk.phone) || u.phone);
    return DBX.cleanName(`${mmdd(day)} - ${name} - ${ph.slice(-4)}`);
  }
  const ask = laDay(u.created_at);
  return DBX.cleanName(`${mmdd(firstDay)} - Onl - ${ask !== firstDay ? mmdd(ask) + ' - ' : ''}${u.client} - ${dashPhone(u.phone)}`);
}

// ---------- link rows ----------
async function getLink(sql, token) {
  if (!/^[A-Za-z0-9]{6,20}$/.test(token)) throw new HttpError(404, 'Not found');
  // v25.1: both lookups at once (each round trip to the database costs time)
  const [[l], [u0]] = await Promise.all([
    sql`select token, data, appt_at, status from booking_links where token=${token}`,
    sql`select * from upload_links where token=${token}`,
  ]);
  let u = u0;
  if (!u && l) { // first time this appointment's link is opened or asked about
    const d = l.data || {};
    await sql`insert into upload_links (token, kind, client, phone, email, expires_at)
      values (${token}, 'appt', ${d.client || d.name || ''}, ${d.phone || ''}, ${d.email || ''}, ${l.appt_at}::timestamptz + ${DAYS_LINK + ' days'}::interval) on conflict do nothing`;
    [u] = await sql`select * from upload_links where token=${token}`;
  }
  if (!u) throw new HttpError(404, 'Not found');
  if (u.kind === 'appt' && l) { // the appointment may have moved: the link follows it
    const want = new Date(new Date(l.appt_at).getTime() + DAYS_LINK * 86400000);
    if (Math.abs(want.getTime() - new Date(u.expires_at).getTime()) > 1000) {
      const [x] = await sql`update upload_links set expires_at = ${l.appt_at}::timestamptz + ${DAYS_LINK + ' days'}::interval where token=${token} returning expires_at`;
      u.expires_at = x.expires_at;
    }
    u.apptDay = l.data?.day; u.apptSlot = l.data?.slot;
  }
  u.expired = new Date(u.expires_at).getTime() < Date.now();
  return u;
}
async function limit(sql, token, max = 60) {
  const k = 'u:' + token;
  await sql`delete from public_hits where at < now() - interval '1 day'`;
  const [{ n }] = await sql`select count(*)::int as n from public_hits where token=${k} and at > now() - interval '1 hour'`;
  if (n >= max) throw new HttpError(429, 'Too many tries. Please call our office.');
  await sql`insert into public_hits (token) values (${k})`;
}

// ---------- customer side ----------
export async function publicView(token, getSettings) {
  const sql = db();
  const cfg = smsCfg(await getSettings(sql));
  const u = await getLink(sql, token);
  const office = { phone: fmtPhone(cfg.phone) };
  if (u.expired) return { expired: true, ...office };
  return {
    ...office, kind: u.kind, name: u.client, files: u.nfiles,
    appt: u.kind === 'appt' && u.apptDay ? `${longDay(u.apptDay)} at ${fmtHour(u.apptSlot)} PT` : '',
    demo: !DBX.dbxOn(), maxMb: Math.round(DBX.MAX_FILE / 1048576),
  };
}
const fileList = (arr) => {
  if (!Array.isArray(arr) || !arr.length) throw new HttpError(400, 'Please choose a file.');
  if (arr.length > MAX_FILES) throw new HttpError(400, `Please send up to ${MAX_FILES} files at a time.`);
  return arr.map((f) => {
    const name = DBX.cleanName(f && f.name);
    const ext = (name.split('.').pop() || '').toLowerCase();
    const size = Number(f && f.size) || 0;
    if (!OK_EXT.has(ext)) throw new HttpError(400, `"${name}" is not a type we can accept. Please send PDF, photos, Word or Excel files.`);
    if (size > DBX.MAX_FILE) throw new HttpError(400, `"${name}" is too large (limit ${Math.round(DBX.MAX_FILE / 1048576)} MB).`);
    return { name, size };
  });
};
export async function publicAction(token, action, body, { getSettings }) {
  const sql = db();
  const u = await getLink(sql, token);
  if (u.expired) throw new HttpError(410, 'This link has expired. Please call our office.');
  await limit(sql, token);

  if (action === 'start') {
    const files = fileList(body.files);
    let folder = u.folder;
    if (!folder) {
      const first = todayLA();
      const want = folderFor(u, null, first);
      await DBX.ensureFolder(want);
      const [r] = await sql`update upload_links set folder=${want} where token=${token} and folder='' returning folder`;
      folder = r ? r.folder : (await sql`select folder from upload_links where token=${token}`)[0].folder; // someone else won the race: use theirs
    } else if (u.kind === 'appt') {
      await DBX.ensureFolder(folder);
    }
    const out = [];
    for (const f of files) {
      const link = await DBX.uploadLink(folder, f.name);
      out.push({ name: f.name, url: link || `/api/public/u/${token}/sink`, demo: !link });
    }
    return { files: out };
  }

  if (action === 'sink') return { ok: true }; // demo mode only: the browser "uploads" here and the bytes are dropped

  if (action === 'done') {
    const files = fileList(body.files);
    if (!u.folder) throw new HttpError(409, 'Please try again.');
    for (const f of files) await sql`insert into upload_files (token, name, size) values (${token}, ${f.name}, ${f.size})`;
    await sql`update upload_links set nfiles = nfiles + ${files.length}, first_upload_at = coalesce(first_upload_at, now()), last_upload_at = now() where token=${token}`;
    return { ok: true };
  }

  if (action === 'note') {
    const text = String(body.text || '').replace(/\r/g, '').trim().slice(0, 2000);
    if (!text) throw new HttpError(400, 'Please type your message.');
    if (!u.folder) throw new HttpError(409, 'Please send your files first.');
    await DBX.putText(u.folder, `00 Note from client ${laStamp(new Date())}.txt`, text);
    await sql`insert into upload_notes (token, text) values (${token}, ${text})`;
    return { ok: true };
  }
  throw new HttpError(404, 'Not found');
}

// ---------- staff side ----------
const sourceOf = (r) => (r.kind === 'online' ? 'Online' : 'Appt' + (r.cal === 'Office' && r.prep ? ` (${r.prep})` : ''));
export async function listUploads() {
  const sql = db();
  const hist = await sql`select u.token, u.kind, coalesce(b.client, u.client) as client, u.nfiles, u.last_upload_at, u.folder, b.cal, b.preparer as prep,
      (select text from upload_notes n where n.token=u.token order by n.id desc limit 1) as note,
      (u.last_upload_at > now() - interval '2 days') as is_new
    from upload_links u left join bookings b on b.token=u.token
    where u.last_upload_at > now() - interval '15 days' order by u.last_upload_at desc limit 300`;
  const wait = await sql`select token, client, phone, created_at, expires_at, sent_via from upload_links
    where kind='online' and first_upload_at is null and created_at > now() - interval '15 days' order by created_at desc limit 10`;
  const [{ n }] = await sql`select count(*)::int as n from upload_links where kind='online' and first_upload_at is null and created_at > now() - interval '15 days'`;
  return {
    newCount: hist.filter((r) => r.is_new).length,
    history: hist.map((r) => ({ token: r.token, client: r.client, source: sourceOf(r), files: r.nfiles, at: r.last_upload_at, note: r.note || '', folder: r.folder, isNew: r.is_new })),
    waiting: wait.map((r) => ({ token: r.token, client: r.client, phone: fmtPhone(r.phone), sent: r.created_at, via: r.sent_via || '', dies: r.expires_at })),
    waitingTotal: n, demo: !DBX.dbxOn(),
  };
}
export async function newCount() {
  const [{ n }] = await db()`select count(*)::int as n from upload_links where last_upload_at > now() - interval '2 days'`;
  return n;
}
// pop-up of an appointment: upload summary
export async function bookingInfo(token) {
  const sql = db();
  const u = await getLink(sql, String(token || '')).catch(() => null);
  if (!u) return { nfiles: 0 };
  const [[b], [n], [{ c: notes }]] = await Promise.all([ // v25.1: three lookups at once
    sql`select day, client, phone, email from bookings where token=${token}`,
    sql`select text from upload_notes where token=${token} order by id desc limit 1`,
    sql`select count(*)::int as c from upload_notes where token=${token}`,
  ]);
  return {
    nfiles: u.nfiles, last: u.last_upload_at, until: u.expires_at, expired: u.expired, note: n ? n.text : '', notes,
    folder: u.folder || (b ? folderFor(u, b) : ''), email: (b && b.email) || u.email || '', link: uploadLinkOf(token),
  };
}
export async function saveEmail(user, body) {
  const token = String(body.token || ''), email = s(body.email, 80) || '';
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email)) throw new HttpError(400, 'Please check the email address.');
  const sql = db();
  const [b] = await sql`update bookings set email=${email}, updated_at=now() where token=${token} returning id`;
  if (!b) throw new HttpError(404, 'Appointment not found');
  await sql`update upload_links set email=${email} where token=${token}`;
  return { ok: true, link: uploadLinkOf(token) };
}
// Send upload link (client with no appointment)
export async function sendLink(user, body, getSettings) {
  const sql = db();
  const client = s(body.client, 100) || '';
  const phone = fmtPhone(s(body.phone, 30) || '');
  const email = s(body.email, 80) || '';
  const via = body.via === 'text' ? 'text' : 'email';
  if (client.length < 2) throw new HttpError(400, 'Please enter the client name.');
  if (!toE164(phone)) throw new HttpError(400, 'Please enter a 10-digit phone number.');
  if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email)) throw new HttpError(400, 'Please check the email address.');
  const via2 = via === 'text' ? 'Texted' : 'Emailed';
  let token = String(body.token || '');
  let upd = null;
  if (token) [upd] = await sql`update upload_links set client=${client}, phone=${phone}, email=${email}, sent_via=${via2}
    where token=${token} and kind='online' and first_upload_at is null and expires_at > now() returning token`; // same unused link: just fix the details
  if (!upd) {
    token = newCode();
    await sql`insert into upload_links (token, kind, client, phone, email, expires_at, sent_via, created_by)
      values (${token}, 'online', ${client}, ${phone}, ${email}, now() + ${DAYS_LINK + ' days'}::interval, ${via2}, ${user.display_name})`;
  }
  const link = uploadLinkOf(token);
  let smsRes = 'off';
  if (via === 'text') smsRes = await textLink(sql, user, { token, phone, getSettings });
  return { token, link, smsRes };
}
async function textLink(sql, user, { token, phone, getSettings }) {
  const cfg = smsCfg(await getSettings(sql));
  const sendAt = await sendAtFor(sql, cfg);
  const q = await queueSms(sql, { token, kind: 'upload', ref: 'u@' + Date.now(), phone, body: UPLOAD_SMS(uploadLinkOf(token)), sendAt, by: user.display_name });
  if (!q) return 'off';
  if (q.skipped) return 'skipped';
  if (!q.due) return 'queued';
  return (await sendOne(sql, q.id)) || 'queued';
}
export async function resendLink(user, body, getSettings) {
  const sql = db();
  const [u] = await sql`select * from upload_links where token=${String(body.token || '')} and kind='online'`;
  if (!u) throw new HttpError(404, 'Link not found');
  if (u.expires_at < new Date()) throw new HttpError(409, 'This link has expired.');
  const smsRes = await textLink(sql, user, { token: u.token, phone: u.phone, getSettings });
  return { smsRes, link: uploadLinkOf(u.token) };
}
export async function linkOf2(token) { // Copy link / email template for a waiting row
  const [u] = await db()`select token, client, email from upload_links where token=${String(token || '')}`;
  if (!u) throw new HttpError(404, 'Link not found');
  return { link: uploadLinkOf(u.token), client: u.client, email: u.email };
}
// keep the Dropbox folder name right when the appointment / client changes (best effort, never blocks saving)
export async function syncFolder(sql, b) {
  try {
    if (!b || !b.token) return;
    const [u] = await sql`select * from upload_links where token=${b.token} and kind='appt' and folder<>''`;
    if (!u) return;
    const want = folderFor(u, b);
    if (want === u.folder) return;
    if (await DBX.renameFolder(u.folder, want)) await sql`update upload_links set folder=${want}, client=${b.client}, phone=${b.phone} where token=${b.token}`;
  } catch (e) { console.error('syncFolder', e); }
}
// staff pressed "Resend text" in a booking pop-up
export async function resendBookingText(user, body, deps) {
  const sql = db();
  const kind = body.kind === 'reminder' ? 'reminder' : 'created';
  const [b] = await sql`select * from bookings where token=${String(body.token || '')}`;
  if (!b) throw new HttpError(404, 'Appointment not found');
  const phone = s(body.phone, 30) || b.phone;
  return { smsRes: await deps.forceSms(sql, user, kind, { ...b, phone }) };
}
