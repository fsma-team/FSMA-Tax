// v79: Medicare #, date of birth and street address are kept ENCRYPTED (persons, Medicare folders; DOB of old relations).
//
// How it works (one rule everywhere):
//   1. a write puts the plain value in the old column (dob / address / medicare_no) and sets <col>_enc = null
//      (helper plainPII), in a transaction;
//   2. before the transaction ends, sealRows() moves every plain value into <col>_enc (AES-256-GCM, same key as SSN),
//      empties the plain column and makes the search codes:
//        dob_h   = code of the date of birth  (search by DOB, duplicates)
//        addr_h  = code of street address + zip (duplicates by address)
//        pii_tok = codes of the beginnings of every word of the street address and of the Medicare #
//                  ("12 MAIN ST" -> 12, MA, MAI, MAIN, ST), so a word typed in a search box still finds the person;
//   3. a read calls openRow(), which gives back dob / address / medicare_no in clear text (old plain rows still work).
// A daily job (keepalive) and Settings > Security "Encrypt now" seal any row that is still plain.
import { db, enc, dec, blind, isDecFail } from './core.mjs';

export const PII_TABLES = {
  persons: { cols: ['dob', 'address', 'medicare_no'], codes: true },
  mc_folders: { cols: ['dob', 'address', 'medicare_no'], codes: true },
  relations: { cols: ['dob'], codes: false },
};

// ---------- words -> codes ----------
const fold = (v) => String(v ?? '').normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[đĐ]/g, 'd').toUpperCase();
export const words = (v) => fold(v).replace(/[^A-Z0-9]+/g, ' ').split(' ').filter(Boolean);
const MAX_PREFIX = 15;
// code of one search word (the same as the codes stored for the beginnings of the words)
export const tokCode = (w) => blind('t|' + fold(w).replace(/[^A-Z0-9]/g, '').slice(0, MAX_PREFIX));
export const dobCode = (iso) => (iso ? blind('d|' + String(iso).slice(0, 10)) : null);
export function addrCode(address, zip) {
  const a = fold(address).replace(/[^A-Z0-9]/g, '');
  if (a.length <= 5) return null;
  return blind('a|' + a + '|' + String(zip || '').replace(/\D/g, '').slice(0, 5));
}
function tokens(address, medicareNo) {
  const out = new Set();
  // Medicare #: every part, and also the whole number without dashes / spaces ("1EG4-TE5-MK73" -> 1EG4TE5MK73)
  const mc = words(medicareNo); const compact = mc.join('');
  for (const w of [...words(address), ...mc, ...(mc.length > 1 ? [compact] : [])]) {
    const top = Math.min(w.length, MAX_PREFIX);
    for (let n = Math.min(2, w.length); n <= top; n++) out.add(tokCode(w.slice(0, n)));
  }
  return out.size ? [...out] : null;
}
// codes to look for, from what was typed in a search box (words of 2+ letters / digits)
export const searchCodes = (q) => [...new Set(words(q).filter((w) => w.length >= 2).map(tokCode))];

// ---------- write side ----------
// cols that are written in clear for a moment: their _enc is emptied so sealRows knows the plain value is the new one
export function plainPII(cols) {
  const o = { ...cols };
  for (const k of ['dob', 'address', 'medicare_no']) if (k in o) o[k + '_enc'] = null;
  return o;
}

// Encrypts the plain values of these rows and refreshes their search codes. Safe to call many times.
export async function sealRows(t, table, ids) {
  const cfg = PII_TABLES[table];
  const list = [...new Set((ids || []).map(Number).filter((n) => Number.isInteger(n) && n > 0))];
  if (!cfg || !list.length) return 0;
  let done = 0;
  for (let k = 0; k < list.length; k += 500) {
    const part = list.slice(k, k + 500);
    const rows = cfg.codes
      ? await t`select id, dob::text as dob, dob_enc, address, address_enc, medicare_no, medicare_no_enc, zip from ${t(table)} where id in ${t(part)}`
      : await t`select id, dob, dob_enc from ${t(table)} where id in ${t(part)}`;
    const upd = rows.map((r) => sealOne(cfg, r));
    if (!upd.length) continue;
    if (cfg.codes) {
      await t`update ${t(table)} x set dob = null, address = null, medicare_no = null,
          dob_enc = u.dob_enc, address_enc = u.address_enc, medicare_no_enc = u.medicare_no_enc,
          dob_h = u.dob_h, addr_h = u.addr_h, pii_tok = u.pii_tok
        from jsonb_to_recordset(${t.json(upd)}) as u(id bigint, dob_enc text, address_enc text, medicare_no_enc text, dob_h text, addr_h text, pii_tok text[])
        where x.id = u.id`;
    } else {
      await t`update ${t(table)} x set dob = null, dob_enc = u.dob_enc
        from jsonb_to_recordset(${t.json(upd)}) as u(id bigint, dob_enc text) where x.id = u.id`;
    }
    done += upd.length;
  }
  return done;
}
function sealOne(cfg, r) {
  const o = { id: String(r.id) };
  const val = {};
  for (const c of cfg.cols) {
    const plain = r[c] === null || r[c] === undefined || String(r[c]).trim() === '' ? null : String(r[c]);
    if (plain !== null) { o[c + '_enc'] = enc(plain); val[c] = plain; }
    else { o[c + '_enc'] = r[c + '_enc'] || null; val[c] = r[c + '_enc'] ? dec(r[c + '_enc']) : null; }
    if (isDecFail(val[c])) val[c] = null;   // cannot be read: keep the old encrypted value as it is, no search code for it
  }
  if (cfg.codes) {
    o.dob_h = dobCode(val.dob);
    o.addr_h = addrCode(val.address, r.zip);
    const tk = tokens(val.address, val.medicare_no);
    o.pii_tok = tk;
  }
  return o;
}

// rows of a table that still hold a plain value (or have no search codes yet): sealed in batches
export async function sweep(table, limit = 1000) {
  const cfg = PII_TABLES[table];
  const sql = db();
  const ids = cfg.codes
    ? (await sql`select id from ${sql(table)} where dob is not null or address is not null or medicare_no is not null
        or (pii_tok is null and (address_enc is not null or medicare_no_enc is not null)) or (dob_h is null and dob_enc is not null) limit ${limit}`).map((r) => r.id)
    : (await sql`select id from ${sql(table)} where dob is not null limit ${limit}`).map((r) => r.id);
  if (!ids.length) return 0;
  return sql.begin((t) => sealRows(t, table, ids));
}
export async function plainLeft() {
  const sql = db();
  const [r] = await sql`select
      (select count(*)::int from persons where dob is not null or address is not null or medicare_no is not null) as persons,
      (select count(*)::int from mc_folders where dob is not null or address is not null or medicare_no is not null) as mc_folders,
      (select count(*)::int from relations where dob is not null) as relations`;
  return r;
}

// ---------- read side ----------
// puts dob / address / medicare_no back in clear text (and removes the codes from what is sent to the browser)
export function openRow(r, prefix = '') {
  if (!r) return r;
  for (const c of ['dob', 'address', 'medicare_no']) {
    const e = r[prefix + c + '_enc'];
    if (e !== undefined) {
      if (e) r[prefix + c] = dec(e);
      else if (r[prefix + c] === undefined) r[prefix + c] = null;
      delete r[prefix + c + '_enc'];
    }
  }
  for (const c of ['dob_h', 'addr_h', 'pii_tok']) delete r[prefix + c];
  return r;
}
export const openRows = (rows, prefix = '') => { for (const r of rows || []) openRow(r, prefix); return rows; };
