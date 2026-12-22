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
  await rpc('files/create_folder_v2', { path: pathOf(folder), autorename: false }, true); // already exists = fine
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
