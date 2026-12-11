// Admin: users, dropdown lists, duplicates, bulk delete, trash, audit, import.
import bcrypt from 'bcryptjs';
import { db, enc, s, bool, isoDate, money, HttpError, audit, isDecFail } from './core.mjs';
import { openRow, plainPII, sealRows } from './pii.mjs';
import { hasPayment } from '../../public/js/payment.js';
import { toBin, undoKeys } from './trash.mjs';

// ---------- users ----------
export async function listUsers() {
  return db()`select id, username, display_name, coalesce(name_aliases, '{}') as name_aliases, role, active, failed_count, lock_until, last_login_at, created_at
              from users order by active desc, display_name`;
}

function checkPw(pw) {
  if (!pw || String(pw).length < 8) throw new HttpError(400, 'Password must be at least 8 characters');
  return String(pw);
}
const ROLES = ['admin', 'staff', 'backoffice', 'chat'];

export async function createUser(user, body, sqlIn) {
  const username = s(body.username, 40);
  const display_name = s(body.display_name, 60);
  if (!username || !/^[a-zA-Z0-9._-]{2,40}$/.test(username)) throw new HttpError(400, 'Username: letters/numbers only');
  if (!display_name) throw new HttpError(400, 'Enter a display name');
  const role = ROLES.includes(body.role) ? body.role : 'staff';
  const pw_hash = await bcrypt.hash(checkPw(body.password), 10);
  const sql = sqlIn || db();
  await nameFree(sql, display_name, null);
  try {
    const [u] = await sql`insert into users (username, display_name, role, pw_hash) values (${username}, ${display_name}, ${role}, ${pw_hash}) returning id`;
    await audit(sql, user, 'create', 'user', u.id, null, { username, role });
    return { id: u.id };
  } catch (e) {
    if (String(e.message).includes('users_username_uq')) throw new HttpError(400, 'That username is taken');
    throw e;
  }
}

// Display names are unique (not case-sensitive): reminders / notes / Trang cases are owned by name.
async function nameFree(sql, name, exceptId) {
  const [x] = await sql`select id from users where (lower(trim(display_name)) = lower(trim(${name}))
      or exists (select 1 from unnest(coalesce(name_aliases, '{}')) a where lower(trim(a)) = lower(trim(${name}))))
    ${exceptId ? sql`and id <> ${exceptId}` : sql``} limit 1`;
  if (x) throw new HttpError(400, 'Another user already has (or had) that display name');
}

// Old display names stay linked to the user (name_aliases): anything later written with an old
// name (e.g. a new import from the old CRM) is saved under the current name.
export async function nameMap(sql) {
  const m = new Map();
  const us = await sql`select username, display_name, coalesce(name_aliases, '{}') as a from users`;
  // login names first (old CRM often wrote the short name, e.g. "Hailey"), then old names, then display names win
  for (const u of us) if (u.username) m.set(u.username.trim().toLowerCase(), u.display_name);
  for (const u of us) for (const n of u.a) if (n && n.trim()) m.set(n.trim().toLowerCase(), u.display_name);
  for (const u of us) if (u.display_name) m.set(u.display_name.trim().toLowerCase(), u.display_name);
  return (v, max = 100) => { const t = s(v, max); return t ? (m.get(t.toLowerCase()) || t) : t; };
}

export async function updateUser(user, id, body) {
  const sql = db();
  const [u] = await sql`select id, role, active, display_name, coalesce(name_aliases, '{}') as name_aliases from users where id=${id}`;
  if (!u) throw new HttpError(404, 'User not found');
  const upd = {};
  if ('display_name' in body) upd.display_name = s(body.display_name, 60) || undefined;
  if ('role' in body && ROLES.includes(body.role)) upd.role = body.role;
  if ('active' in body) upd.active = bool(body.active);
  if (body.password) upd.pw_hash = await bcrypt.hash(checkPw(body.password), 10);
  if (body.unlock || body.password) { upd.failed_count = 0; upd.lock_level = 0; upd.lock_until = null; }
  for (const k of Object.keys(upd)) if (upd[k] === undefined) delete upd[k];
  // never remove the last active admin
  if ((upd.role && upd.role !== 'admin') || upd.active === false) {
    if (u.role === 'admin') {
      const [{ n }] = await sql`select count(*)::int as n from users where role='admin' and active and id<>${id}`;
      if (!n) throw new HttpError(400, 'Keep at least one active admin');
    }
  }
  const oldName = u.display_name || '';
  const renamed = upd.display_name && upd.display_name.trim() !== oldName.trim();
  if (upd.display_name && !renamed) delete upd.display_name;
  if (renamed) await nameFree(sql, upd.display_name, id);
  // rename + move ownership in one transaction, so no reminder / note / case is left with the old name
  if (renamed) {
    // keep the old name (and older ones) as aliases; the new name is not an alias
    const nl = upd.display_name.trim().toLowerCase();
    const all = [...u.name_aliases, oldName].map((x) => String(x || '').trim()).filter((x) => x && x.toLowerCase() !== nl);
    upd.name_aliases = [...new Map(all.map((x) => [x.toLowerCase(), x])).values()];
  }
  const moved = await sql.begin(async (t) => {
    if (Object.keys(upd).length) await t`update users set ${t(upd)} where id=${id}`;
    if (!renamed) return null;
    const nn = upd.display_name;
    const olds = [oldName, ...u.name_aliases].map((x) => String(x || '').trim().toLowerCase()).filter(Boolean);
    const n = async (q) => (await q).count;
    return {
      reminders: await n(t`update reminders set created_by=${nn} where lower(trim(created_by)) in ${t(olds)}`),
      notes_created: await n(t`update notes set created_by=${nn} where lower(trim(created_by)) in ${t(olds)}`),
      notes_updated: await n(t`update notes set updated_by=${nn} where lower(trim(updated_by)) in ${t(olds)}`),
      trang_from: await n(t`update delegate set from_name=${nn} where lower(trim(from_name)) in ${t(olds)}`),
      trang_created: await n(t`update delegate set created_by=${nn} where lower(trim(created_by)) in ${t(olds)}`),
    };
  });
  if (upd.active === false || upd.pw_hash) await sql`delete from sessions where user_id=${id}`;
  // Pub Club Chat: turned off = frozen (read-only 1-1, left out of group keys); on again = unfrozen
  if ('active' in upd && upd.active !== u.active) {
    const { userActiveChanged } = await import('./chat.mjs');
    await userActiveChanged(sql, id, upd.active).catch((e) => console.error('chat', e));
  }
  await audit(sql, user, 'update', 'user', id, null, {
    fields: Object.keys(upd).filter((k) => k !== 'pw_hash' && k !== 'name_aliases'), password_reset: !!upd.pw_hash,
    ...(moved ? { renamed: { from: oldName, to: upd.display_name }, rows_changed: moved } : {}),
  });
  return { ok: true, ...(moved ? { rows_changed: moved } : {}) };
}

// ---------- dropdown lists ----------
export const LIST_KEYS = {
  obm_carrier: 'OBM carriers', obm_plan_type: 'OBM plan types', tier: 'Qualified tiers',
  medicare_carrier: 'Medicare carriers', medicare_plan_type: 'Medicare plan types',
  relationship: 'Relationships', marital: 'Marital status', agent: 'Agents',
  note_format: 'Note formats (name + text)', trang_result: 'Trang - Results',
  mc_status: 'Medicare app status', trust_notary: 'Trust notary', itin_fee: 'ITIN fees',
  la_carrier: 'Life & IRA carriers', la_product: 'Life & IRA products', la_status: 'Life & IRA status',
};

export async function getLists(all = false) {
  const rows = all
    ? await db()`select id, list_key, value, sort, orange, active, extra, scope from lists order by list_key, sort, id`
    : await db()`select id, list_key, value, sort, orange, extra, scope from lists where active order by list_key, sort, id`;
  const out = {};
  for (const k of Object.keys(LIST_KEYS)) out[k] = [];
  for (const r of rows) (out[r.list_key] ||= []).push(r);
  return out;
}

export async function addListItem(user, body) {
  const key = body.list_key;
  if (!LIST_KEYS[key]) throw new HttpError(400, 'Unknown list');
  const value = s(body.value, 100);
  if (!value) throw new HttpError(400, 'Enter a value');
  const sql = db();
  const [{ n }] = await sql`select coalesce(max(sort),0)+1 as n from lists where list_key=${key}`;
  try {
    const scope = key === 'note_format' ? (['OBM', 'Medicare', 'Both'].includes(body.scope) ? body.scope : 'OBM') : null;
    const [r] = await sql`insert into lists (list_key, value, sort, orange, extra, scope) values (${key}, ${value}, ${n}, ${bool(body.orange)}, ${s(body.extra, 2000)}, ${scope}) returning id`;
    await audit(sql, user, 'create', 'list', r.id, null, { key, value });
    return { id: r.id };
  } catch (e) {
    if (String(e.message).includes('lists_uq')) throw new HttpError(400, 'Already in the list');
    throw e;
  }
}

export async function updateListItem(user, id, body) {
  const sql = db();
  const upd = {};
  if ('value' in body) { upd.value = s(body.value, 100); if (!upd.value) throw new HttpError(400, 'Enter a value'); }
  if ('orange' in body) upd.orange = bool(body.orange);
  if ('active' in body) upd.active = bool(body.active);
  if ('sort' in body) upd.sort = Number(body.sort) || 0;
  if ('extra' in body) upd.extra = s(body.extra, 2000);
  if ('scope' in body && ['OBM', 'Medicare', 'Both'].includes(body.scope)) upd.scope = body.scope;
  if (!Object.keys(upd).length) return { ok: true };
  await sql`update lists set ${sql(upd)} where id=${id}`;
  await audit(sql, user, 'update', 'list', id, null, upd);
  return { ok: true };
}

export async function deleteListItem(user, id) {
  const sql = db();
  return sql.begin(async (t) => {
    const [r] = await t`select list_key, value from lists where id=${id}`;
    if (!r) throw new HttpError(404, 'Not found');
    return toBin(t, user, { section: 'other', kind: 'Dropdown value', label: `${LIST_KEYS[r.list_key] || r.list_key}: ${r.value}`, table: 'lists', id });
  });
}

// ---------- bulk delete / trash ----------
const ENT = { clients: 'clients', policies: 'policies', notes: 'notes' };

export async function bulkDelete(user, body) {
  const table = ENT[body.entity];
  const ids = (Array.isArray(body.ids) ? body.ids : []).map(Number).filter(Boolean).slice(0, 2000);
  if (!table || !ids.length) throw new HttpError(400, 'Nothing selected');
  const sql = db();
  return sql.begin(async (t) => {
    const rows = await t`update ${t(table)} set deleted_at=now(), deleted_by=${user.display_name}
                         where id in ${t(ids)} and deleted_at is null returning id, ${t(table === 'clients' ? 'id' : 'client_id')} as client_id`;
    for (const r of rows) await audit(t, user, 'delete', table.replace(/s$/, '').replace('policie', 'policy'), r.id, r.client_id, null);
    return { deleted: rows.length, undo: undoKeys(table, rows.map((r) => r.id)) };
  });
}

export async function trash(url) {
  const sql = db();
  const entity = url.searchParams.get('entity') || 'clients';
  if (entity === 'clients') {
    return { rows: await sql`select c.id, c.client_no, c.deleted_at, c.deleted_by, p.first_name, p.last_name
      from clients c left join lateral (select * from persons pp where pp.client_id=c.id order by pp.is_primary desc, pp.id limit 1) p on true
      where c.deleted_at is not null order by c.deleted_at desc limit 300` };
  }
  if (entity === 'policies') {
    return { rows: await sql`select y.id, y.kind, y.case_no, y.carrier, y.deleted_at, y.deleted_by, c.client_no, c.id as client_id
      from policies y join clients c on c.id=y.client_id where y.deleted_at is not null order by y.deleted_at desc limit 300` };
  }
  if (entity === 'persons') {
    return { rows: await sql`select x.id, x.first_name, x.middle_name, x.last_name, x.relationship, x.client_no as person_no, x.deleted_at, x.deleted_by,
        c.id as client_id, c.client_no, (c.deleted_at is not null) as client_deleted
      from persons x join clients c on c.id=x.client_id where x.deleted_at is not null order by x.deleted_at desc limit 300` };
  }
  if (entity === 'notes') {
    return { rows: await sql`select n.id, n.created_at, n.created_by, n.deleted_at, n.deleted_by, c.client_no, c.id as client_id
      from notes n join clients c on c.id=n.client_id where n.deleted_at is not null order by n.deleted_at desc limit 300` };
  }
  throw new HttpError(400, 'Unknown list');
}

// Household members: back into their household (never as primary). Needs the client to be alive.
export async function restorePersons(user, ids) {
  const sql = db();
  return sql.begin(async (t) => {
    let restored = 0; const skipped = [];
    for (const id of ids) {
      const [p] = await t`select x.*, c.deleted_at as c_deleted, c.client_no as household_no from persons x join clients c on c.id=x.client_id
                          where x.id=${id} and x.deleted_at is not null for update of x`;
      if (!p) continue;
      const who = [p.first_name, p.last_name].filter(Boolean).join(' ') || `person ${id}`;
      if (p.c_deleted) { skipped.push(`${who} (household # ${p.household_no} is deleted - restore the client first)`); continue; }
      let no = p.client_no;
      if (no) {
        const [taken] = await t`select 1 from persons where client_no=${no} and id<>${id} union all select 1 from clients where client_no=${no} and id<>${p.client_id} limit 1`;
        if (taken) no = null;
      }
      if (!no) [{ no }] = await t`select nextval('client_no_seq')::int as no`;
      const [{ mx }] = await t`select coalesce(max(sort), 0) as mx from persons where client_id=${p.client_id} and deleted_at is null`;
      await t`update persons set deleted_at=null, deleted_by=null, is_primary=false, client_no=${no}, sort=${Number(mx) + 1}, updated_at=now() where id=${id}`;
      await t`insert into notes (client_id, body_enc, created_by) values (${p.client_id},
              ${enc(`${who}${p.relationship ? ` (${p.relationship})` : ''} restored to this household from Trash - Client # ${no}${no !== p.client_no ? ` (old # ${p.client_no} was taken)` : ''}`)}, ${user.display_name})`;
      await t`update clients set updated_at=now(), updated_by=${user.display_name} where id=${p.client_id}`;
      await audit(t, user, 'restore', 'person', id, p.client_id, { client_no: no, old_client_no: p.client_no });
      restored++;
    }
    return { restored, skipped };
  });
}

export async function restore(user, body) {
  if (body.entity === 'persons') {
    const ids = (Array.isArray(body.ids) ? body.ids : []).map(Number).filter(Boolean).slice(0, 500);
    if (!ids.length) throw new HttpError(400, 'Nothing selected');
    return restorePersons(user, ids);
  }
  const table = ENT[body.entity];
  const ids = (Array.isArray(body.ids) ? body.ids : []).map(Number).filter(Boolean);
  if (!table || !ids.length) throw new HttpError(400, 'Nothing selected');
  const sql = db();
  const rows = await sql`update ${sql(table)} set deleted_at=null, deleted_by=null where id in ${sql(ids)} returning id`;
  for (const r of rows) await audit(sql, user, 'restore', table, r.id, table === 'clients' ? r.id : null, null);
  return { restored: rows.length };
}

// ---------- audit log ----------
export async function auditLog(url) {
  const sql = db();
  const page = Math.max(1, Number(url.searchParams.get('page')) || 1);
  const clientNo = Number(url.searchParams.get('client_no')) || 0;
  const who = s(url.searchParams.get('user'), 60);
  let cond = sql`true`;
  if (clientNo) cond = sql`${cond} and a.client_id = (select id from clients where client_no=${clientNo})`;
  if (who) cond = sql`${cond} and a.user_name = ${who}`;
  const rows = await sql`select a.id, a.at, a.user_name, a.action, a.entity, a.entity_id, a.detail, a.client_id, c.client_no
    from audit a left join clients c on c.id=a.client_id where ${cond} order by a.at desc limit 100 offset ${(page - 1) * 100}`;
  return { rows, page };
}

// ---------- duplicates ----------
export async function findDuplicates(url) {
  const sql = db();
  const type = url.searchParams.get('type') || 'name_dob';
  // v79: DOB / address are encrypted: compared by their codes (dob_h, addr_h); rows not encrypted yet by the plain value
  const live = sql`select x.*, c.client_no, coalesce(x.dob_h, x.dob::text) as dk,
                     coalesce(x.addr_h, case when length(x.address) > 5 then lower(regexp_replace(x.address,'[^a-zA-Z0-9]','','g')) || '|' || left(coalesce(x.zip,''),5) end) as ak
                   from persons x join clients c on c.id=x.client_id
                   where x.deleted_at is null and c.deleted_at is null`;
  let pairs;
  if (type === 'name_dob') {
    pairs = await sql`with p as (${live})
      select distinct a.client_id as a, b.client_id as b from p a join p b
        on a.client_id < b.client_id and a.dk = b.dk
       and extensions.unaccent(lower(trim(a.first_name))) = extensions.unaccent(lower(trim(b.first_name)))
       and extensions.unaccent(lower(trim(a.last_name))) = extensions.unaccent(lower(trim(b.last_name)))
      where a.dk is not null and a.first_name is not null and a.last_name is not null limit 1000`;
  } else if (type === 'phone') {
    pairs = await sql`with p as (select client_id, right(regexp_replace(phone,'[^0-9]','','g'),10) as ph from (${live}) z where phone is not null),
      q as (select * from p where length(ph)=10 and ph !~ '^(\\d)\\1+$'),
      g as (select ph from q group by ph having count(distinct client_id) between 2 and 5)
      select distinct a.client_id as a, b.client_id as b from q a join q b on a.ph=b.ph and a.client_id<b.client_id
      where a.ph in (select ph from g) limit 1000`;
  } else if (type === 'ssn4') {
    pairs = await sql`with p as (${live})
      select distinct a.client_id as a, b.client_id as b from p a join p b
        on a.client_id < b.client_id and a.ssn_last4 = b.ssn_last4
       and (a.dk = b.dk or extensions.unaccent(lower(trim(a.last_name))) = extensions.unaccent(lower(trim(b.last_name))))
      where a.ssn_last4 is not null limit 1000`;
  } else if (type === 'address') {
    pairs = await sql`with p as (select client_id, ak as k from (${live}) z where is_primary and ak is not null),
      g as (select k from p group by k having count(distinct client_id) between 2 and 4)
      select distinct a.client_id as a, b.client_id as b from p a join p b on a.k=b.k and a.client_id<b.client_id
      where a.k in (select k from g) limit 1000`;
  } else throw new HttpError(400, 'Unknown type');
  const ign = await sql`select a_id, b_id from dup_ignore`;
  const ignored = new Set(ign.map((r) => r.a_id + '-' + r.b_id));
  pairs = pairs.filter((p) => !ignored.has(p.a + '-' + p.b)).slice(0, 300);
  const ids = [...new Set(pairs.flatMap((p) => [p.a, p.b]))];
  if (!ids.length) return { pairs: [], clients: {} };
  const info = await sql`select c.id, c.client_no, c.is_obm, c.is_medicare, c.created_at, c.case_no,
      p.first_name, p.middle_name, p.last_name, p.dob::text as dob, p.dob_enc, p.phone, p.address, p.address_enc, p.city, p.zip, p.ssn_last4, p.email,
      (select count(*)::int from notes n where n.client_id=c.id and n.deleted_at is null) as n_notes,
      (select count(*)::int from policies y where y.client_id=c.id and y.deleted_at is null) as n_policies,
      (select max(n.created_at) from notes n where n.client_id=c.id and n.deleted_at is null) as last_note
    from clients c left join lateral (select * from persons pp where pp.client_id=c.id and pp.deleted_at is null
      order by pp.is_primary desc, pp.sort, pp.id limit 1) p on true where c.id in ${sql(ids)}`;
  const clients = {};
  for (const r of info) clients[r.id] = openRow(r);
  return { pairs, clients };
}

// actions: [{keep, other, action:'merge'|'delete'|'ignore'}]
export async function applyDuplicates(user, body) {
  const actions = Array.isArray(body.actions) ? body.actions.slice(0, 500) : [];
  if (!actions.length) throw new HttpError(400, 'Nothing selected');
  const sql = db();
  let done = 0;
  const skipped = [];
  for (const a of actions) {
    const keep = Number(a.keep), other = Number(a.other);
    if (!keep || !other || keep === other) continue;
    await sql.begin(async (t) => {
      const both = await t`select id, client_no, case_no, is_obm, is_medicare from clients where id in (${keep}, ${other}) and deleted_at is null`;
      if (both.length !== 2) { skipped.push(`${keep}/${other}`); return; }
      const K = both.find((x) => Number(x.id) === keep), O = both.find((x) => Number(x.id) === other);
      if (a.action === 'ignore') {
        const [lo, hi] = keep < other ? [keep, other] : [other, keep];
        await t`insert into dup_ignore (a_id, b_id) values (${lo}, ${hi}) on conflict do nothing`;
      } else if (a.action === 'delete') {
        await t`update clients set deleted_at=now(), deleted_by=${user.display_name} where id=${other}`;
        await audit(t, user, 'delete', 'client', other, other, { duplicate_of: K.client_no });
      } else if (a.action === 'merge') {
        await t`update notes set client_id=${keep} where client_id=${other}`;
        await t`update reminders set client_id=${keep} where client_id=${other}`;
        await t`update policies set client_id=${keep} where client_id=${other}`;
        await t`update relations set client_id=${keep} where client_id=${other}`;
        // v70c: household links of the other file now belong to the kept file (a link that already exists there is dropped)
        await t`update household_links set deleted_at=now(), deleted_by=${user.display_name} where client_id=${other} and deleted_at is null
                and person_id in (select person_id from household_links where client_id=${keep} and deleted_at is null)`;
        await t`update household_links set client_id=${keep} where client_id=${other} and deleted_at is null`;
        // fill blanks of the kept primary person from the other primary person
        const [kp] = await t`select * from persons where client_id=${keep} and deleted_at is null order by is_primary desc, sort, id limit 1`;
        const [op] = await t`select * from persons where client_id=${other} and deleted_at is null order by is_primary desc, sort, id limit 1`;
        if (kp && op) {
          // v79: DOB / address / Medicare # are compared and copied in clear text, then encrypted again (sealRows)
          openRow(kp); openRow(op);
          const fill = {};
          for (const k of ['middle_name', 'dob', 'gender', 'marital', 'phone', 'phone2', 'email', 'address', 'city', 'state', 'zip',
            'ssn_enc', 'ssn_last4', 'citizenship', 'gc_front_enc', 'gc_back_enc', 'gc_exp', 'cit_other', 'cit_other_no_enc', 'medicare_no', 'est_income']) {
            if (isDecFail(op[k]) || isDecFail(kp[k])) continue;
            if ((kp[k] === null || kp[k] === '') && op[k] !== null && op[k] !== '') fill[k] = op[k];
          }
          if (!kp.phone2 && op.phone && op.phone !== kp.phone && kp.phone) fill.phone2 = op.phone;
          if (op.medi_cal && !kp.medi_cal) fill.medi_cal = true;
          if (Object.keys(fill).length) { await t`update persons set ${t(plainPII(fill))} where id=${kp.id}`; await sealRows(t, 'persons', [kp.id]); }
          // household members of the other client that are not already here
          const others = await t`select id, first_name, last_name from persons where client_id=${other} and deleted_at is null and id<>${op.id}`;
          for (const m of others) {
            const [dup] = await t`select 1 from persons where client_id=${keep} and deleted_at is null
              and lower(coalesce(first_name,''))=lower(coalesce(${m.first_name},'')) and lower(coalesce(last_name,''))=lower(coalesce(${m.last_name},''))`;
            if (!dup) await t`update persons set client_id=${keep}, is_primary=false where id=${m.id}`;
          }
        }
        await t`update clients set is_obm = is_obm or ${O.is_obm}, is_medicare = is_medicare or ${O.is_medicare},
                case_no = coalesce(case_no, ${O.case_no}), updated_at=now(), updated_by=${user.display_name} where id=${keep}`;
        await t`update clients set deleted_at=now(), deleted_by=${user.display_name} where id=${other}`;
        await t`insert into notes (client_id, body_enc, created_by) values (${keep}, ${enc(`Merged with duplicate Client # ${O.client_no}`)}, ${user.display_name})`;
        await audit(t, user, 'merge', 'client', keep, keep, { merged: O.client_no });
      }
      done++;
    });
  }
  return { done, skipped };
}

// ---------- import from old CRM (batches prepared by the browser) ----------
// body: { clients: [{ legacy_id, client_no, client:{...}, persons:[...], relations:[...], policies:[...], notes:[...] }] }
// Old data can hold things Postgres refuses: NUL characters, years like 20015, amounts too big for numeric(10,2).
const NUL = /\u0000/g;
const clean = (v) => (typeof v === 'string' ? v.replace(NUL, '') : Array.isArray(v) ? v.map(clean)
  : v && typeof v === 'object' ? Object.fromEntries(Object.entries(v).map(([k, y]) => [k, clean(y)])) : v);
const up = (v, n) => s(v, n)?.toUpperCase() ?? null;
const okYear = (y) => y >= 1890 && y <= 2100;
const iDate = (v) => { const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(v || '')); if (!m || !okYear(+m[1])) return null;
  const d = new Date(`${m[0]}T12:00:00Z`); return Number.isNaN(d.getTime()) || d.toISOString().slice(0, 10) !== m[0] ? null : m[0]; };
const iTs = (v, dflt = null) => { if (!v) return dflt; const d = new Date(v); return Number.isNaN(d.getTime()) || !okYear(d.getUTCFullYear()) ? dflt : d.toISOString(); };
const iMoney = (v) => { if (v === null || v === undefined || v === '') return null; const n = Number(v); return Number.isFinite(n) && Math.abs(n) < 1e8 ? Math.round(n * 100) / 100 : null; };

export async function importBatch(user, body) {
  try { return await importBatchRun(clean(body || {})); } catch (e) {
    if (e instanceof HttpError) throw e;
    console.error('import batch', e);
    // admin only: show the real database message so a bad record can be found
    throw new HttpError(422, `Database: ${String(e.message || e).slice(0, 300)}${e.detail ? ' - ' + String(e.detail).slice(0, 200) : ''}`);
  }
}

async function importBatchRun(body) {
  const items = Array.isArray(body.clients) ? body.clients.slice(0, 1000) : [];
  if (!items.length) return { inserted: 0, skipped: 0 };
  const sql = db();
  const who = await nameMap(sql);
  return sql.begin(async (t) => {
    const legacyIds = items.map((i) => Number(i.legacy_id));
    const existing = await t`select legacy_id from clients where legacy_id in ${t(legacyIds)}`;
    const have = new Set(existing.map((r) => r.legacy_id));
    const todo = items.filter((i) => !have.has(Number(i.legacy_id)));
    if (!todo.length) return { inserted: 0, skipped: items.length };
    const usedNos = new Set((await t`select client_no from clients where client_no in ${t(todo.map((i) => Number(i.client_no) || -1))}`).map((r) => r.client_no));
    const crow = todo.map((i) => {
      const r = {
        legacy_id: Number(i.legacy_id), is_obm: !!i.client.is_obm, is_medicare: !!i.client.is_medicare,
        agent: s(i.client.agent, 60), case_no: s(i.client.case_no, 30), legacy: t.json(i.client.legacy || {}),
        created_at: iTs(i.client.created_at, new Date()), created_by: who(i.client.created_by) || 'Old CRM',
        updated_at: iTs(i.client.updated_at) || iTs(i.client.created_at, new Date()), updated_by: 'Import',
      };
      return r;
    });
    // client numbers: keep the old one if free, else take the next number
    // (a new number is picked here, above every old number, so it never hits a Client # of a later batch)
    const withNo = [], withoutNo = [];
    todo.forEach((i, k) => {
      const no = Number(i.client_no);
      if (Number.isInteger(no) && no > 0 && no < 2e9 && !usedNos.has(no)) { usedNos.add(no); withNo.push({ ...crow[k], client_no: no }); } else withoutNo.push(crow[k]);
    });
    if (withoutNo.length) {
      const [{ mx }] = await t`select greatest((select coalesce(max(client_no),0) from clients), (select coalesce(max(client_no),0) from persons)) as mx`;
      let next = Math.max(Number(mx) || 0, Number(body.reserve_to) || 0, ...withNo.map((r) => r.client_no), 9999) + 1;
      for (const r of withoutNo) r.client_no = next++;
    }
    const ins = [];
    if (withNo.length) ins.push(...await t`insert into clients ${t(withNo)} returning id, legacy_id`);
    if (withoutNo.length) ins.push(...await t`insert into clients ${t(withoutNo)} returning id, legacy_id`);
    const idOf = new Map(ins.map((r) => [Number(r.legacy_id), r.id]));
    const noOf = new Map((await t`select id, client_no from clients where id in ${t(ins.map((r) => r.id))}`).map((r) => [r.id, r.client_no]));
    const persons = [], relations = [], policies = [], notes = [], reminders = [];
    for (const i of todo) {
      const cid = idOf.get(Number(i.legacy_id));
      (i.persons || []).forEach((p, k) => {
        const ssn = s(p.ssn, 20); const d = (ssn || '').replace(/\D/g, '');
        persons.push({
          client_id: cid, client_no: k === 0 ? noOf.get(cid) : (Number(p.client_no) || null), is_primary: k === 0, relationship: k === 0 ? null : s(p.relationship, 60), sort: k,
          first_name: up(p.first_name, 150), middle_name: up(p.middle_name, 150), last_name: up(p.last_name, 150),
          dob: iDate(p.dob), gender: s(p.gender, 30), marital: s(p.marital, 30), phone: s(p.phone, 50), phone2: s(p.phone2, 50),
          email: s(p.email, 150), email_np: false, same_address: k === 0 ? false : !!p.same_address,
          address: up(p.address, 255), city: up(p.city, 150), state: up(p.state, 30), zip: s(p.zip, 20),
          ssn_enc: enc(ssn), ssn_last4: d.length >= 4 ? d.slice(-4) : null,
          citizenship: ['US', 'GC', 'Other'].includes(p.citizenship) ? p.citizenship : null,
          us_born: p.citizenship === 'US' && !!p.us_born,
          gc_front_enc: enc(s(p.gc_front, 60)), gc_back_enc: null, gc_exp: iDate(p.gc_exp),
          cit_other: up(p.cit_other, 150), cit_other_no_enc: null,
          medicare_no: up(p.medicare_no, 40), medi_cal: !!p.medi_cal,
          plan_carrier: p.plan?.notApplied ? 'Not Applied For Insurance' : null,
          incomes: t.json(Array.isArray(p.incomes) ? p.incomes : []), est_income: null, no_income: false,
          legacy_id: p.legacy_id ? Number(p.legacy_id) : null,
        });
      });
      for (const r of i.relations || []) relations.push({ client_id: cid, type: s(r.type, 60), name: s(r.name, 150), dob: s(r.dob, 32),
        phone: s(r.phone, 60), note: s(r.note, 2000), legacy_id: r.legacy_id ? Number(r.legacy_id) : null });
      for (const p of i.policies || []) policies.push({ client_id: cid, kind: p.kind === 'Medicare' ? 'Medicare' : 'OBM',
        case_no: s(p.case_no, 30), carrier: s(p.carrier, 100), plan_type: s(p.plan_type, 100), tier: s(p.tier, 50),
        plan_name: s(p.plan_name, 150), note: s(p.plan_name, 200), premium: iMoney(p.premium), subsidy: iMoney(p.subsidy), total: iMoney(p.total),
        effective_date: iDate(p.effective_date), created_at: iTs(p.created_at, new Date()), created_by: who(p.created_by),
        legacy_id: p.legacy_id ? Number(p.legacy_id) : null });
      for (const n of i.notes || []) {
        const body = String(n.body || '').slice(0, 20000);
        if (!body.trim()) continue;
        notes.push({ client_id: cid, body_enc: enc(body), has_payment: hasPayment(body), flagged: false,
          created_at: iTs(n.created_at, new Date()), created_by: who(n.created_by),
          legacy_id: n.legacy_id ? Number(n.legacy_id) : null, _rem: n.reminder || null });
      }
    }
    const chunk = async (table, rows) => {
      const out = [];
      for (let k = 0; k < rows.length; k += 500) {
        const part = rows.slice(k, k + 500);
        out.push(...await t`insert into ${t(table)} ${t(part)} on conflict do nothing returning id, legacy_id`);
      }
      return out;
    };
    // person numbers already taken -> null now, filled after the import (finish)
    const wanted = persons.map((p) => p.client_no).filter(Boolean);
    const taken = new Set(wanted.length ? (await t`select client_no from persons where client_no in ${t(wanted)}`).map((r) => r.client_no) : []);
    const seen = new Set();
    for (const p of persons) { if (p.client_no && (taken.has(p.client_no) || seen.has(p.client_no))) p.client_no = null; if (p.client_no) seen.add(p.client_no); }
    const insP = await chunk('persons', persons);
    const insR = await chunk('relations', relations);
    // v79: DOB / address / Medicare # of the imported people are encrypted before the batch ends
    await sealRows(t, 'persons', insP.map((r) => r.id));
    await sealRows(t, 'relations', insR.map((r) => r.id));
    await chunk('policies', policies);
    const remByLegacy = new Map();
    const noteRows = notes.map(({ _rem, ...r }) => { if (_rem && r.legacy_id) remByLegacy.set(r.legacy_id, { _rem, client_id: r.client_id }); return r; });
    const insNotes = await chunk('notes', noteRows);
    for (const n of insNotes) {
      const x = remByLegacy.get(Number(n.legacy_id));
      if (x && iDate(x._rem.date)) reminders.push({ note_id: n.id, client_id: x.client_id, remind_on: iDate(x._rem.date), text: s(x._rem.text, 1000) || 'Follow up', created_by: who(x._rem.created_by) });
    }
    for (let k = 0; k < reminders.length; k += 500) await t`insert into reminders ${t(reminders.slice(k, k + 500))}`;
    return { inserted: todo.length, skipped: items.length - todo.length, persons: persons.length, notes: notes.length, policies: policies.length };
  });
}

export async function importFinish(user, body) {
  const sql = db();
  await sql`select setval('client_no_seq', greatest((select coalesce(max(client_no),0) from clients) + 1,
            (select coalesce(max(client_no),0) from persons) + 1, 10000), false)`;
  await sql`update persons set client_no = nextval('client_no_seq') where client_no is null`;
  const [{ n }] = await sql`select count(*)::int as n from clients where legacy_id is not null`;
  await audit(sql, user, 'import', 'client', null, null, { total_imported: n, ...(body?.summary || {}) });
  return { ok: true, imported_total: n };
}

// ---------- import a list of reminders (JSON file made by the CRM helper) ----------
// items: [{ name, remind_on: 'YYYY-MM-DD', created_on: 'YYYY-MM-DD', text }]; owner = username of the person they belong to.
const normName = (v) => String(v || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[đĐ]/g, 'd').toUpperCase().replace(/\s+/g, ' ').trim();
export async function importReminders(user, body) {
  const sql = db();
  const items = Array.isArray(body.items) ? body.items : [];
  if (!items.length) throw new HttpError(400, 'The file has no reminders');
  const [owner] = await sql`select display_name, coalesce(name_aliases, '{}') as name_aliases from users where lower(username)=lower(${s(body.owner, 40) || ''}) and active`;
  const ownerNames = [owner?.display_name, ...(owner?.name_aliases || [])].filter(Boolean).map((x) => String(x).trim().toLowerCase());
  if (!owner) throw new HttpError(400, 'No active user with that username');
  const out = { owner: owner.display_name, added: 0, already_there: 0, not_found: [], several: [] };
  for (const it of items) {
    const name = normName(it.name); const text = s(it.text, 20000);
    const remindOn = isoDate(it.remind_on); const createdOn = isoDate(it.created_on) || remindOn;
    if (!name || !text || !remindOn) { out.not_found.push(`${it.name || '(no name)'} - missing data`); continue; }
    const found = await sql`select distinct c.id, c.client_no from persons p join clients c on c.id = p.client_id
      where p.deleted_at is null and c.deleted_at is null
        and upper(extensions.unaccent(regexp_replace(trim(coalesce(p.first_name,'')||' '||coalesce(p.middle_name,'')||' '||coalesce(p.last_name,'')), '[[:space:]]+', ' ', 'g'))) = ${name}`;
    if (!found.length) { out.not_found.push(it.name); continue; }
    if (found.length > 1) { out.several.push(`${it.name}: Client # ${found.map((f) => f.client_no).join(', ')}`); continue; }
    const cid = found[0].id;
    const rtext = text.slice(0, 1000);
    // already there = the client has a reminder for that date from this person (any name of hers), written by hand or imported before
    const [dup] = await sql`select 1 from reminders r join notes n on n.id = r.note_id and n.deleted_at is null
      where r.client_id=${cid} and r.remind_on=${remindOn} and lower(trim(r.created_by)) = any(${ownerNames}) limit 1`;
    if (dup) { out.already_there++; continue; }
    await sql.begin(async (t) => {
      const [n] = await t`insert into notes (client_id, body_enc, has_payment, flagged, created_at, created_by)
        values (${cid}, ${enc(text)}, ${hasPayment(text)}, false, ${createdOn + ' 12:00:00-07'}, ${owner.display_name}) returning id`;
      await t`insert into reminders (note_id, client_id, remind_on, text, created_at, created_by)
        values (${n.id}, ${cid}, ${remindOn}, ${rtext}, ${createdOn + ' 12:00:00-07'}, ${owner.display_name})`;
      await audit(t, user, 'import', 'reminder', n.id, cid, { owner: owner.display_name });
    });
    out.added++;
  }
  return out;
}

// ---------- old CRM plan rows (Household Edit) for people that are already imported ----------
// items: [{ legacy_id, tier, premium, subsidy, carrier, plan_type, eff }]. Replaces the 6 plan fields, EXCEPT for people whose plan was filled in the
// new CRM since 10/28/2026 (persons.updated_at >= cutoff AND a plan field is not empty); those are never touched. Empty plans are still imported. updated_at is not changed, so running it twice is safe.
const PLAN_PROTECT_FROM = '2026-10-28 00:00:00-07';
export async function importPlans(user, body) {
  try { return await importPlansInner(user, body); }
  catch (e) { if (e instanceof HttpError) throw e; console.error('importPlans', e); throw new HttpError(500, 'Import plans failed: ' + String(e.message || e).slice(0, 200)); }
}
async function importPlansInner(user, body) {
  const sql = db();
  const items = Array.isArray(body.items) ? body.items.slice(0, 1000) : [];
  const out = { updated: 0, protected_edited: 0, not_found: 0 };
  // clean the rows in JS, then ONE select + ONE update for the whole batch (row by row was too slow for the 10 s function limit)
  const rows = [];
  for (const it of items) {
    const id = Number(it.legacy_id); if (!id) continue;
    let eff = null; try { eff = isoDate(it.eff); } catch { eff = null; }
    let prem = null, sub = null; try { prem = money(it.premium); } catch { prem = null; } try { sub = money(it.subsidy); } catch { sub = null; }
    // old data can hold garbage: keep amounts that fit numeric(10,2) and sane dates, otherwise leave that one field empty
    const okAmt = (n) => (n !== null && Number.isFinite(n) && Math.abs(n) < 1e7 ? n : null);
    const okEff = eff && /^\d{4}-\d{2}-\d{2}$/.test(eff) && +eff.slice(0, 4) >= 1990 && +eff.slice(0, 4) <= 2100 && new Date(eff + 'T00:00:00Z').toISOString().slice(0, 10) === eff ? eff : null;
    rows.push({ legacy_id: id, tier: s(it.tier, 50), premium: okAmt(prem), subsidy: okAmt(sub), carrier: s(it.carrier, 100), plan_type: s(it.plan_type, 100), eff: okEff });
  }
  if (!rows.length) return out;
  const ids = rows.map((r) => r.legacy_id);
  const found = await sql`select legacy_id,
      (updated_at >= ${PLAN_PROTECT_FROM}::timestamptz
        and (plan_tier is not null or plan_premium is not null or plan_subsidy is not null or plan_carrier is not null or plan_type is not null or plan_eff is not null)) as keep
    from persons where legacy_id = any(${ids}::int[]) and deleted_at is null`;
  const keep = new Map(found.map((f) => [Number(f.legacy_id), f.keep]));
  const todo = rows.filter((r) => keep.has(r.legacy_id) && !keep.get(r.legacy_id));
  out.not_found = rows.length - keep.size;
  out.protected_edited = [...keep.values()].filter(Boolean).length;
  out.failed = 0; out.failed_ids = [];
  const one = (r) => sql`update persons set plan_tier=${r.tier}, plan_premium=${r.premium}, plan_subsidy=${r.subsidy}, plan_carrier=${r.carrier}, plan_type=${r.plan_type}, plan_eff=${r.eff}
      where legacy_id=${r.legacy_id} and deleted_at is null returning id`;
  if (todo.length) try {
    const r = await sql`update persons p set plan_tier = x.tier, plan_premium = x.premium, plan_subsidy = x.subsidy,
        plan_carrier = x.carrier, plan_type = x.plan_type, plan_eff = x.eff
      from jsonb_to_recordset(${sql.json(todo)}) as x(legacy_id int, tier text, premium numeric, subsidy numeric, carrier text, plan_type text, eff date)
      where p.legacy_id = x.legacy_id and p.deleted_at is null returning p.id`;
    out.updated = r.length;
  } catch (e) {
    console.error('importPlans batch failed, retrying row by row:', e);
    out.updated = 0;
    for (const r of todo) {
      try { out.updated += (await one(r)).length; } catch (x) { out.failed++; if (out.failed_ids.length < 20) out.failed_ids.push(`${r.legacy_id}: ${String(x.message).slice(0, 80)}`); }
    }
  }
  if (out.updated || out.protected_edited) await audit(sql, user, 'import', 'plans', null, null, out);
  return out;
}

// Notes from the old CRM go to the household member they were written for (old note id -> old client id = that person's legacy id).
// ONLY the household of the Client # typed; only notes from the old CRM not given to anybody yet; only non-primary people. Safe to run again.
export async function fixNoteOwners(user, body) {
  const pairs = (Array.isArray(body.pairs) ? body.pairs : []).slice(0, 20000).map((x) => [Number(x[0]) | 0, Number(x[1]) | 0]).filter(([a, b]) => a > 0 && b > 0);
  const no = Number(String(body.client_no || '').replace(/\D/g, '')) || 0;
  if (!no) throw new HttpError(400, 'Enter the Client #');
  if (!pairs.length) return { changed: 0 };
  const sql = db();
  // only the household this Client # is in (a person's own # or the household #)
  const [hh] = await sql`select p.client_id from persons p join clients c on c.id = p.client_id and c.deleted_at is null
    where p.deleted_at is null and (p.client_no = ${no} or c.client_no = ${no}) limit 1`;
  if (!hh) throw new HttpError(404, `Client # ${no} not found`);
  const r = await sql`with x as (select * from unnest(${pairs.map((p) => p[0])}::int[], ${pairs.map((p) => p[1])}::int[]) as x(nid, cid))
    update notes n set person_id = p.id
    from x join persons p on p.legacy_id = x.cid and p.deleted_at is null and not p.is_primary
    where n.legacy_id = x.nid and n.person_id is null and n.client_id = p.client_id and n.client_id = ${hh.client_id} and n.deleted_at is null`;
  if (r.count) await audit(sql, user, 'note_owner_fix', 'client', hh.client_id, hh.client_id, { client_no: no, changed: r.count });
  return { changed: r.count };
}
