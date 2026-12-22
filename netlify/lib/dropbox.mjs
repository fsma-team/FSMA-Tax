// v25: Dropbox for client documents. The server holds the key; the client's browser uploads straight to Dropbox with a temporary link.
// Env (Netlify): DROPBOX_APP_KEY, DROPBOX_APP_SECRET, DROPBOX_REFRESH_TOKEN (app with "App folder" access), optional DROPBOX_ROOT (sub-folder inside the app folder).
// Without those three the page works in DEMO mode: nothing is sent to Dropbox, so the whole flow can be tried first.
import { env, HttpError } from './core.mjs';

export const dbxOn = () => !!(env('DROPBOX_APP_KEY') && env('DROPBOX_APP_SECRET') && env('DROPBOX_REFRESH_TOKEN'));
export const MAX_FILE = 100 * 1024 * 1024; // Dropbox temporary upload links accept up to 150 MB; we stop at 100 MB

const root = () => { const r = String(env('DROPBOX_ROOT') || '').replace(/^\/+|\/+$/g, ''); return r ? '/' + r : ''; };
const pathOf = (folder, file) => root() + '/' + folder + (file ? '/' + file : '');

// Dropbox does not allow \ / : ? * < > " | in names, and trailing dots / spaces
export function cleanName(v, max = 110) {
  let t = String(v || '').normalize('NFC').replace(/[\\/:*?"<>|\u0000-\u001f]/g, ' ').replace(/\s+/g, ' ').trim().replace(/[. ]+$/, '');
  if (t.length > max) { const m = /\.[A-Za-z0-9]{1,6}$/.exec(t); const ext = m ? m[0] : ''; t = t.slice(0, max - ext.length).trim() + ext; }
  return t || 'file';
}

let _tok = null, _exp = 0;
async function token() {
  if (_tok && Date.now() < _exp - 60000) return _tok;
  const r = await fetch('https://api.dropboxapi.com/oauth2/token', {
    method: 'POST',
    headers: { authorization: 'Basic ' + Buffer.from(env('DROPBOX_APP_KEY') + ':' + env('DROPBOX_APP_SECRET')).toString('base64'), 'content-type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({ grant_type: 'refresh_token', refresh_token: env('DROPBOX_REFRESH_TOKEN') }),
  });
  const d = await r.json().catch(() => ({}));
  if (!r.ok || !d.access_token) { console.error('dropbox token', r.status, d); throw new HttpError(503, 'Dropbox is not available right now. Please call our office.'); }
  _tok = d.access_token; _exp = Date.now() + (Number(d.expires_in) || 14400) * 1000;
  return _tok;
}
async function rpc(endpoint, arg, okConflict = false) {
  const r = await fetch('https://api.dropboxapi.com/2/' + endpoint, { method: 'POST', headers: { authorization: 'Bearer ' + await token(), 'content-type': 'application/json' }, body: JSON.stringify(arg) });
  const d = await r.json().catch(() => ({}));
  if (r.ok) return d;
  if (okConflict && r.status === 409) return { conflict: true, error: d };
  console.error('dropbox', endpoint, r.status, JSON.stringify(d).slice(0, 300));
  throw new HttpError(503, 'Dropbox is not available right now. Please call our office.');
}

export async function ensureFolder(folder) {
  if (!dbxOn()) return;
  // v25.1: best-effort. Creating a folder needs the "files.metadata.write" permission; without it Dropbox still creates the folder by itself when the first file arrives.
  try { await rpc('files/create_folder_v2', { path: pathOf(folder), autorename: false }, true); } catch (e) { /* ignore: the upload link creates the folder */ }
}

// v25.1: staff "Test Dropbox" button: says which step fails and why (the real Dropbox message), nothing is created that stays.
export async function dbxTest() {
  const out = { on: dbxOn(), steps: [] };
  if (!out.on) { out.steps.push({ step: 'env', ok: false, msg: 'DROPBOX_APP_KEY / DROPBOX_APP_SECRET / DROPBOX_REFRESH_TOKEN missing in Netlify' }); return out; }
  const tryStep = async (step, fn) => { try { const v = await fn(); out.steps.push({ step, ok: true, msg: v || 'ok' }); return true; } catch (e) { out.steps.push({ step, ok: false, msg: e.detail || e.message }); return false; } };
  const call = async (url, opt) => { const r = await fetch(url, opt); const t = await r.text(); if (!r.ok) { const er = new Error('HTTP ' + r.status); er.detail = 'HTTP ' + r.status + ' ' + t.slice(0, 300); throw er; } try { return JSON.parse(t); } catch { return {}; } };
  let tk = '';
  if (!await tryStep('1 token', async () => {
    const d = await call('https://api.dropboxapi.com/oauth2/token', { method: 'POST', headers: { authorization: 'Basic ' + Buffer.from(env('DROPBOX_APP_KEY') + ':' + env('DROPBOX_APP_SECRET')).toString('base64'), 'content-type': 'application/x-www-form-urlencoded' }, body: new URLSearchParams({ grant_type: 'refresh_token', refresh_token: env('DROPBOX_REFRESH_TOKEN') }) });
    tk = d.access_token; return 'scope: ' + (d.scope || '?');
  })) return out;
  const H = { authorization: 'Bearer ' + tk, 'content-type': 'application/json' };
  await tryStep('2 temporary upload link', async () => { const d = await call('https://api.dropboxapi.com/2/files/get_temporary_upload_link', { method: 'POST', headers: H, body: JSON.stringify({ commit_info: { path: pathOf('_test', 'test.txt'), mode: 'add', autorename: true, mute: true }, duration: 300 }) }); return d.link ? 'link ok' : 'no link'; });
  await tryStep('3 create folder (optional)', async () => { const d = await call('https://api.dropboxapi.com/2/files/create_folder_v2', { method: 'POST', headers: H, body: JSON.stringify({ path: pathOf('_test'), autorename: false }) }).catch((e) => { if (/path\/conflict/.test(e.detail || '')) return {}; throw e; }); return 'ok'; });
  return out;
}
export async function uploadLink(folder, file) {
  if (!dbxOn()) return null;
  const d = await rpc('files/get_temporary_upload_link', { commit_info: { path: pathOf(folder, file), mode: 'add', autorename: true, mute: true }, duration: 14400 });
  return d.link;
}
export async function putText(folder, file, text) {
  if (!dbxOn()) return;
  const r = await fetch('https://content.dropboxapi.com/2/files/upload', {
    method: 'POST',
    headers: { authorization: 'Bearer ' + await token(), 'content-type': 'application/octet-stream', 'dropbox-api-arg': JSON.stringify({ path: pathOf(folder, file), mode: 'add', autorename: true, mute: true }).replace(/[\u007f-\uffff]/g, (c) => '\\u' + ('0000' + c.charCodeAt(0).toString(16)).slice(-4)) },
    body: Buffer.from('\uFEFF' + String(text).replace(/\r?\n/g, '\r\n') + '\r\n', 'utf8'), // UTF-8 with BOM so Notepad shows Vietnamese correctly
  });
  if (!r.ok) { console.error('dropbox upload', r.status, (await r.text()).slice(0, 200)); throw new HttpError(503, 'Dropbox is not available right now. Please call our office.'); }
}
export async function renameFolder(from, to) {
  if (!dbxOn() || from === to) return true;
  const d = await rpc('files/move_v2', { from_path: pathOf(from), to_path: pathOf(to), autorename: false }, true);
  return !d.conflict;
}
