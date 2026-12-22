// v24: the customer page (no login): tax.fsma.team/b/<code>.
// The code in the link is the only key, so everything here touches that ONE appointment and nothing else.
import { db, HttpError, todayLA, s } from './core.mjs';
import { syncFolder } from './uploads.mjs'; // v25
import { smsCfg, fmtDayLong, fmtHour, linkData, toE164, fmtPhone } from './sms.mjs';

export const SERVICES = { health: 'Obamacare & Medicare', business: 'Business services', life: 'Life insurance', loan: 'Home loan' };
const REVIEW = 'https://g.page/r/CcQO4fFeyN8OEAI/review';
const DOWL = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const longDay = (d) => { const x = new Date(d + 'T12:00:00Z'); return `${DOWL[x.getUTCDay()]}, ${MON[x.getUTCMonth()]} ${x.getUTCDate()}`; };
const z = (x) => x.toISOString().replace(/[-:]/g, '').replace(/\.\d{3}/, '');

async function load(token, getSettings) {
  if (!/^[A-Za-z0-9]{6,20}$/.test(token)) throw new HttpError(404, 'Not found');
  const sql = db();
  const [l] = await sql`select *, appt_at < now() - interval '7 days' as expired, appt_at < now() as past from booking_links where token=${token}`;
  if (!l) throw new HttpError(404, 'Not found');
  const [b] = await sql`select * from bookings where token=${token}`;
  const cfg = smsCfg(await getSettings(sql));
  return { sql, l, b, cfg };
}
const stateOf = ({ l, b }) => {
  const cancelled = l.status === 'cancelled' || !b;
  const phase = cancelled ? 'cancelled' : l.past ? 'after' : 'upcoming';
  const day = b ? b.day : l.data.day;
  return { cancelled, phase, day, canCancel: phase === 'upcoming' && todayLA() < day }; // online until the day before
};

export async function publicView(token, getSettings) {
  const x = await load(token, getSettings);
  const { sql, l, b, cfg } = x;
  const office = { phone: fmtPhone(cfg.phone), email: cfg.email, address: cfg.address };
  if (l.expired) return { expired: true, ...office };
  const st = stateOf(x);
  const d = l.data;
  const slot = b ? b.slot : d.slot;
  const asked = await sql`select kind, after from booking_changes where token=${token} and kind in ('callback','callback_undo') order by id`;
  const on = new Set(); for (const r of asked) { if (r.kind === 'callback') on.add(r.after); else on.delete(r.after); }
  const start = new Date(l.appt_at); const end = new Date(start.getTime() + 30 * 60000);
  return {
    ...office, phase: st.phase, canCancel: st.canCancel,
    date: longDay(st.day), time: fmtHour(slot),
    name: b ? b.client : (d.client || d.name || ''), customerPhone: fmtPhone(b ? b.phone : d.phone), customerEmail: b ? b.email : (d.email || ''),
    review: cfg.review || REVIEW,
    requested: Object.keys(SERVICES).filter((k) => on.has(SERVICES[k])),
    google: `https://calendar.google.com/calendar/render?action=TEMPLATE&text=${encodeURIComponent(cfg.business + ' - tax appointment')}&dates=${z(start)}/${z(end)}&location=${encodeURIComponent(cfg.address)}`,
  };
}

export async function publicIcs(token, getSettings) {
  const { l, cfg } = await load(token, getSettings);
  if (l.expired || l.status === 'cancelled') throw new HttpError(404, 'Not found');
  const st = new Date(l.appt_at); const en = new Date(st.getTime() + 30 * 60000);
  const esc = (v) => String(v).replace(/[\;,]/g, (c) => '\\' + c);
  const body = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//First Source//Tax//EN', 'BEGIN:VEVENT', `UID:${token}@tax.fsma.team`, `DTSTAMP:${z(new Date())}`,
    `DTSTART:${z(st)}`, `DTEND:${z(en)}`, `SUMMARY:${esc(cfg.business + ' - tax appointment')}`, `LOCATION:${esc(cfg.address)}`,
    `DESCRIPTION:${esc('Questions: ' + fmtPhone(cfg.phone) + ' / ' + cfg.email)}`, 'END:VEVENT', 'END:VCALENDAR'].join('\r\n');
  return new Response(body, { status: 200, headers: { 'content-type': 'text/calendar; charset=utf-8', 'content-disposition': 'attachment; filename="appointment.ics"', 'cache-control': 'no-store', 'x-robots-tag': 'noindex' } });
}

async function limit(sql, token) {
  await sql`delete from public_hits where at < now() - interval '1 day'`;
  const [{ n }] = await sql`select count(*)::int as n from public_hits where token=${token} and at > now() - interval '1 hour'`;
  if (n >= 30) throw new HttpError(429, 'Too many changes. Please call our office.');
  await sql`insert into public_hits (token) values (${token})`;
}
const change = (sql, token, kind, bk, before, after, snapshot = null) => sql`
  insert into booking_changes (token, kind, cal, day, slot, client, before, after, snapshot)
  values (${token}, ${kind}, ${bk.cal}, ${bk.day}, ${bk.slot}, ${bk.client}, ${before}, ${after}, ${snapshot ? sql.json(snapshot) : null})`;

export async function publicAction(token, action, body, { getSettings, linkUpsert, bookingSms }) {
  const x = await load(token, getSettings);
  const { sql, l, b } = x;
  if (l.expired) throw new HttpError(410, 'This link has expired. Please call our office.');
  await limit(sql, token);
  const st = stateOf(x);

  if (action === 'callback') {
    const name = SERVICES[body.service];
    if (!name) throw new HttpError(400, 'Unknown service');
    const bk = b || { cal: l.data.cal, day: l.data.day, slot: l.data.slot, client: l.data.client || l.data.name || '' };
    const rows = await sql`select * from booking_changes where token=${token} and after=${name} and kind in ('callback','callback_undo') order by id desc limit 1`;
    const last = rows[0];
    if (body.on) { if (!last || last.kind !== 'callback') await change(sql, token, 'callback', bk, '', name); }
    else if (last && last.kind === 'callback') {
      if (last.seen_at) { await change(sql, token, 'callback_undo', bk, '', name); await sql`update booking_changes set seen_at=now() where token=${token} and kind='callback_undo' and seen_at is null`; } // v24.1
      else await sql`delete from booking_changes where id=${last.id}`;
    }
    return publicView(token, getSettings);
  }

  if (st.phase !== 'upcoming') throw new HttpError(409, 'This appointment can no longer be changed online. Please call our office.');

  if (action === 'edit') {
    const name = s(body.name, 80) || '';
    const phone = String(body.phone || '').replace(/\D/g, '').replace(/^1(?=\d{10}$)/, '');
    const email = s(body.email, 80) || '';
    if (name.length < 2) throw new HttpError(400, 'Please enter your name.');
    if (phone.length !== 10 || !toE164(phone)) throw new HttpError(400, 'Please enter a 10-digit phone number.');
    if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email)) throw new HttpError(400, 'Please check your email address.');
    const phoneNew = fmtPhone(phone);
    const samePhone = fmtPhone(b.phone) === phoneNew;
    const [nb] = await sql`update bookings set client=${name}, phone=${samePhone ? b.phone : phoneNew}, email=${email}, updated_at=now() where id=${b.id} returning *`;
    if (name !== b.client) await change(sql, token, 'name', nb, b.client, name);
    if (!samePhone) await change(sql, token, 'phone', nb, fmtPhone(b.phone), phoneNew);
    if (email !== b.email) await change(sql, token, 'email', nb, b.email || '—', email || '—');
    await linkUpsert(sql, nb, l.status);
    await syncFolder(sql, nb); // v25
    return publicView(token, getSettings);
  }

  if (action === 'cancel') {
    if (!st.canCancel) throw new HttpError(409, 'Online cancellation closes the day before your appointment. Please call our office.');
    const [gone] = await sql`delete from bookings where id=${b.id} returning *`;
    if (gone) {
      await change(sql, token, 'cancel', gone, `${gone.cal} · ${fmtDayLong(gone.day)} ${fmtHour(gone.slot)}`, 'Cancelled', gone);
      await linkUpsert(sql, gone, 'cancelled');
      try { await bookingSms(sql, { display_name: 'client' }, 'cancelled', gone); } catch (e) { console.error('sms', e); }
    }
    return publicView(token, getSettings);
  }
  throw new HttpError(404, 'Not found');
}

// ---------- staff side ----------
// v24.1: edits / cancels in one list, call-back requests apart (pending = not "Called" yet)
export async function listChanges() {
  const sql = db();
  const pick = (cond, order, max) => sql`select c.id, c.token, c.kind, c.cal, c.day, c.slot, c.client, c.before, c.after, c.at, c.seen_at, c.seen_by,
      b.cal as now_cal, b.day as now_day, b.slot as now_slot, b.client as now_client, coalesce(b.phone, l.data->>'phone') as now_phone
    from booking_changes c left join bookings b on b.token=c.token left join booking_links l on l.token=c.token
    where ${cond} order by ${order} limit ${max}`;
  const edits = sql`c.kind in ('cancel','name','phone','email')`;
  const rows = await pick(sql`${edits} and (c.seen_at is null or c.at > now() - interval '60 days')`, sql`(c.seen_at is null) desc, c.at desc`, 200);
  const calls = await pick(sql`c.kind='callback' and c.seen_at is null`, sql`c.at desc`, 100);
  const called = await pick(sql`c.kind='callback' and c.seen_at > now() - interval '120 days'`, sql`c.seen_at desc`, 200);
  const [{ n }] = await sql`select count(*)::int as n from booking_changes c where ${edits} and c.seen_at is null`;
  const today = todayLA();
  const tomorrow = new Date(Date.parse(today + 'T12:00:00Z') + 864e5).toISOString().slice(0, 10);
  const out = (list) => list.map((r) => ({ ...r, id: Number(r.id), now_phone: fmtPhone(r.now_phone) }));
  return { unseen: n, today, tomorrow, rows: out(rows), calls: out(calls), called: out(called) };
}
// v24.1: somebody pressed "Called" by mistake
export async function unmarkCalled(id) {
  const sql = db();
  const [c] = await sql`update booking_changes set seen_at=null, seen_by=null where id=${id} and kind='callback' returning token, after`;
  if (c) await sql`delete from booking_changes where token=${c.token} and after=${c.after} and kind='callback_undo' and id > ${id}`;
  return { ok: true };
}
export async function bookingHistory(token) {
  const sql = db();
  const [b] = await sql`select created_by, email from bookings where token=${token}`;
  const rows = await sql`select kind, before, after, at from booking_changes where token=${token} order by id`;
  return { by: b?.created_by || '', email: b?.email || '', rows };
}
export async function markSeen(user, id) {
  await db()`update booking_changes set seen_at=now(), seen_by=${user.display_name} where id=${id} and seen_at is null`;
  return { ok: true };
}
