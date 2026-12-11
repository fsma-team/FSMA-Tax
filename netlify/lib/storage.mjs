// v79: Supabase Storage (private buckets) used by Tools & Docs files. Chat keeps its own copy of these helpers (chat.mjs).
// Needs SUPABASE_URL + SUPABASE_SERVICE_KEY on Netlify (the same ones as Chat). Without them files stay in the database.
const env = (k) => (globalThis.Netlify?.env?.get?.(k)) ?? process.env[k];

export const SB = () => {
  let url = (env('SUPABASE_URL') || '').trim();
  try { if (url) url = new URL(url).origin; } catch { url = ''; }
  const key = env('SUPABASE_SERVICE_KEY');
  return url && key ? { url, key } : null;
};
const encPath = (p) => p.split('/').map(encodeURIComponent).join('/');
const headers = (sb, extra = {}) => ({ apikey: sb.key, ...(sb.key.startsWith('sb_') ? {} : { authorization: 'Bearer ' + sb.key }), ...extra });

export async function sbFetch(path, opt = {}, raw = false) {
  const sb = SB(); if (!sb) return null;
  const r = await fetch(sb.url + path, {
    ...opt,
    headers: headers(sb, { 'content-type': 'application/json', ...(opt.headers || {}) }),
    signal: AbortSignal.timeout(opt.timeout || 8000),
  });
  if (!r.ok) throw new Error(`supabase ${r.status} ${(await r.text()).slice(0, 200)}`);
  if (raw) return r;
  return r.json().catch(() => ({}));
}
const full = (u) => SB().url + '/storage/v1' + (u.startsWith('/') ? u : '/' + u);

// a link the browser uses to PUT the file straight into Storage (the file never goes through Netlify)
export async function signUpload(bucket, path) {
  const r = await sbFetch(`/storage/v1/object/upload/sign/${bucket}/${encPath(path)}`, { method: 'POST', body: '{}' });
  const u = r?.url || r?.signedURL || '';
  if (!u) throw new Error('no upload url');
  return full(u);
}
// a link to read the file for a short time; download = file name -> the browser saves it instead of opening it
export async function signDownload(bucket, path, seconds = 120, download = null) {
  const r = await sbFetch(`/storage/v1/object/sign/${bucket}/${encPath(path)}`, { method: 'POST', body: JSON.stringify({ expiresIn: seconds }) });
  const u = r?.signedURL || r?.signedUrl || '';
  if (!u) throw new Error('no download url');
  const link = full(u);
  return download ? link + (link.includes('?') ? '&' : '?') + 'download=' + encodeURIComponent(download) : link;
}
export async function getObject(bucket, path) {
  const r = await sbFetch(`/storage/v1/object/${bucket}/${encPath(path)}`, { method: 'GET', timeout: 9000 }, true);
  return Buffer.from(await r.arrayBuffer());
}
export async function putObject(bucket, path, buf, type = 'application/octet-stream') {
  const sb = SB();
  const r = await fetch(`${sb.url}/storage/v1/object/${bucket}/${encPath(path)}`, {
    method: 'POST', body: buf, headers: headers(sb, { 'content-type': type, 'x-upsert': 'true' }), signal: AbortSignal.timeout(9000),
  });
  if (!r.ok) throw new Error(`supabase ${r.status} ${(await r.text()).slice(0, 200)}`);
}
// size of an object (null = not there). Uses the "list" call (works on every Supabase version).
export async function objectSize(bucket, path) {
  const i = path.lastIndexOf('/'); const dir = i < 0 ? '' : path.slice(0, i); const name = path.slice(i + 1);
  const list = await sbFetch(`/storage/v1/object/list/${bucket}`, { method: 'POST', body: JSON.stringify({ prefix: dir, search: name, limit: 5 }) });
  const hit = (Array.isArray(list) ? list : []).find((o) => o.name === name);
  return hit ? Number(hit.metadata?.size ?? hit.metadata?.contentLength ?? 0) : null;
}
export async function removeObjects(bucket, paths) {
  const list = (paths || []).filter(Boolean);
  if (!SB() || !list.length) return;
  for (let k = 0; k < list.length; k += 100) {
    try { await sbFetch(`/storage/v1/object/${bucket}`, { method: 'DELETE', body: JSON.stringify({ prefixes: list.slice(k, k + 100) }) }); }
    catch (e) { console.error('storage delete', e.message); }
  }
}
export async function bucketHealth(bucket) {
  if (!SB()) return 'not set up (files kept in the database, max 4 MB)';
  try { const b = await sbFetch(`/storage/v1/bucket/${bucket}`, { method: 'GET' }); return b && b.id ? (b.public ? 'ERROR: bucket is PUBLIC' : 'ok (private)') : `ERROR: bucket ${bucket} not found (run sql/33)`; }
  catch (e) { return 'ERROR: ' + String(e.message).slice(0, 160); }
}
