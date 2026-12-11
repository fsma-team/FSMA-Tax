// v79: Settings > Rules (saved in app_state 'rules' as JSON). The rule functions themselves are in public/js/rules.js
// (the same code runs here and in the pages).
import { db, audit, HttpError } from './core.mjs';
import { mergeRules, DEFAULT_RULES } from '../../public/js/rules.js';

let cache = { at: 0, v: null };
export async function getRules(fresh = false) {
  if (!fresh && cache.v && Date.now() - cache.at < 60000) return cache.v;
  let saved = null;
  try {
    const [r] = await db()`select value from app_state where key = 'rules'`;
    saved = r?.value ? JSON.parse(r.value) : null;
  } catch (e) { console.error('rules', e.message); }
  const v = mergeRules(saved);
  cache = { at: Date.now(), v };
  return v;
}

// v81: Settings > Rules also shows who saved last and when
export async function getRulesAdmin() {
  const [r] = await db()`select updated_at, updated_by from app_state where key = 'rules'`.catch(() => []);
  return { rules: await getRules(true), saved_at: r?.updated_at || null, saved_by: r?.updated_by || null };
}

export async function saveRules(user, body) {
  if (body?.reset) {
    await db()`delete from app_state where key = 'rules'`;
    cache = { at: 0, v: null };
    await audit(db(), user, 'update', 'rules', null, null, { reset: true });
    return getRules(true);
  }
  const v = mergeRules(body?.rules || body);
  const txt = JSON.stringify(v);
  if (txt.length > 20000) throw new HttpError(400, 'Too long');
  const old = await getRules(true);
  await db()`insert into app_state (key, value, updated_at, updated_by) values ('rules', ${txt}, now(), ${user.display_name})
    on conflict (key) do update set value = excluded.value, updated_at = now(), updated_by = excluded.updated_by`;
  cache = { at: 0, v: null };
  const changed = Object.keys(v).filter((k) => JSON.stringify(v[k]) !== JSON.stringify(old[k]));
  await audit(db(), user, 'update', 'rules', null, null, { changed });
  return getRules(true);
}
export { DEFAULT_RULES };
