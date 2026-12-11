// Verifications (admin only): EA letters / Profit & Loss for loan officers (L.O).
import { db, s, isoDate, bool, HttpError, audit } from './core.mjs';
import { toBin } from './trash.mjs';

const SERVICES = ['Combo', 'Letter', 'P & L', 'Other'];
// "400", "175+175+200", "2450+450-900": numbers with + / - only
export function feeOf(expr) {
  const t = String(expr ?? '').replace(/[$,\s]/g, '');
  if (!t) return { expr: null, fee: null };
  if (!/^[+-]?\d+(\.\d+)?([+-]\d+(\.\d+)?)*$/.test(t)) throw new HttpError(400, 'Fee: type a number, or numbers with + (e.g. 175+200)');
  const fee = (t.match(/[+-]?\d+(\.\d+)?/g) || []).reduce((a, x) => a + Number(x), 0);
  return { expr: t.replace(/^\+/, ''), fee: Math.round(fee * 100) / 100 };
}

export async function verifAll() {
  const sql = db();
  const rows = await sql`select id, vdate::text as vdate, client_name, business, lo, service, fee_expr, fee, sent, paid, note, is_special, vyear, updated_by, updated_at
    from verifs order by vyear desc, is_special, vdate nulls last, id`;
  const los = await sql`select id, name, email from verif_lo order by lower(name)`;
  return { rows: rows.map((r) => ({ ...r, fee: r.fee === null ? null : Number(r.fee) })), los };
}

async function saveLo(t, name, email) {
  const n = s(name, 100); if (!n || /^n\/?a$/i.test(n)) return;
  if (email !== undefined) await t`insert into verif_lo (name, email) values (${n}, ${s(email, 200)}) on conflict (lower(name)) do update set email = excluded.email, updated_at = now()`;
  else await t`insert into verif_lo (name) values (${n}) on conflict do nothing`;
}

export async function verifSave(user, id, b) {
  const f = {};
  if (!id || 'vdate' in b) f.vdate = b.vdate ? isoDate(b.vdate) : null;
  for (const [k, n] of [['client_name', 200], ['business', 200], ['lo', 100], ['note', 2000]]) if (!id || k in b) f[k] = s(b[k], n);
  if (!id || 'service' in b) f.service = SERVICES.includes(b.service) ? b.service : (s(b.service, 40) || null);
  if (!id || 'fee' in b) { const x = feeOf(b.fee); f.fee_expr = x.expr; f.fee = x.fee; }
  for (const k of ['sent', 'paid']) if (!id || k in b) f[k] = bool(b[k]);
  return db().begin(async (t) => {
    if (id) {
      const [old] = await t`select * from verifs where id=${id}`;
      if (!old) throw new HttpError(404, 'Not found');
      if ('client_name' in f && !f.client_name) throw new HttpError(400, 'Enter the client name');
      if (old.is_special) { delete f.vdate; }
      else if ('vdate' in f && f.vdate) f.vyear = Number(f.vdate.slice(0, 4));
      await t`update verifs set ${t({ ...f, updated_at: new Date(), updated_by: user.display_name })} where id=${id}`;
    } else {
      if (!f.client_name) throw new HttpError(400, 'Enter the client name');
      const y = f.vdate ? Number(f.vdate.slice(0, 4)) : Number(new Date().toLocaleDateString('en-CA', { timeZone: 'America/Los_Angeles' }).slice(0, 4));
      [{ id }] = await t`insert into verifs ${t({ ...f, vyear: y, is_special: false, created_by: user.display_name })} returning id`;
    }
    if (f.lo) await saveLo(t, f.lo, b.lo_email);
    await audit(t, user, 'save', 'verif', id, null, null);
    return { id };
  });
}

// the Vincent line of a year: made when missing; "add" appends +amount to what is there
export async function verifSpecial(user, b) {
  const y = Number(b.year) || 0; if (y < 2000 || y > 2100) throw new HttpError(400, 'Bad year');
  return db().begin(async (t) => {
    let [r] = await t`select * from verifs where vyear=${y} and is_special order by id limit 1`;
    if (!r) [r] = await t`insert into verifs (client_name, business, lo, service, sent, paid, is_special, vyear, created_by) values ('Vincent', 'Clients', 'Vincent', 'Combo', true, true, true, ${y}, ${user.display_name}) returning *`;
    let expr = r.fee_expr || '';
    if ('expr' in b) expr = String(b.expr || '');
    else if (b.add !== undefined && String(b.add).trim()) { const a = String(b.add).replace(/\s/g, ''); expr = expr ? `${expr}${/^[+-]/.test(a) ? '' : '+'}${a}` : a.replace(/^\+/, ''); }
    const x = feeOf(expr);
    await t`update verifs set fee_expr=${x.expr}, fee=${x.fee}, note=${'note' in b ? s(b.note, 2000) : r.note}, updated_at=now(), updated_by=${user.display_name} where id=${r.id}`;
    await audit(t, user, 'save', 'verif', r.id, null, { vincent: y, add: b.add || null });
    return { id: r.id, fee: x.fee, expr: x.expr };
  });
}

export async function verifLo(user, b) {
  if (!s(b.name, 100)) throw new HttpError(400, 'Enter the name');
  await db().begin((t) => saveLo(t, b.name, b.email || ''));
  return { ok: true };
}

export async function verifDelete(user, id) {
  return db().begin(async (t) => {
    const [r] = await t`select client_name, vdate::text as d from verifs where id=${id}`;
    if (!r) throw new HttpError(404, 'Not found');
    return toBin(t, user, { section: 'verif', kind: 'Verification', label: `${r.d || ''} ${r.client_name}`, table: 'verifs', id });
  });
}
