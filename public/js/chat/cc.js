// Pub Club Chat - end-to-end encryption on the device (WebCrypto) + key storage (IndexedDB).
// Keys kept in IndexedDB are NON-extractable CryptoKeys: scripts can use them but cannot read them out.
const te = new TextEncoder();
const td = new TextDecoder();
const C = crypto.subtle;

export const toB64 = (buf) => {
  const b = buf instanceof Uint8Array ? buf : new Uint8Array(buf);
  let s = ''; for (let i = 0; i < b.length; i += 0x8000) s += String.fromCharCode.apply(null, b.subarray(i, i + 0x8000));
  return btoa(s);
};
export const fromB64 = (s) => Uint8Array.from(atob(String(s).replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0));
export const rnd = (n) => crypto.getRandomValues(new Uint8Array(n));
const cat = (...a) => { const o = new Uint8Array(a.reduce((n, x) => n + x.length, 0)); let i = 0; for (const x of a) { o.set(x, i); i += x.length; } return o; };

// ---------- IndexedDB (tiny key/value store, shared with the service worker) ----------
let _db;
function idb() {
  if (_db) return _db;
  _db = new Promise((res, rej) => {
    const r = indexedDB.open('pubclub-chat', 1);
    r.onupgradeneeded = () => r.result.createObjectStore('kv');
    r.onsuccess = () => res(r.result);
    r.onerror = () => rej(r.error);
  });
  return _db;
}
async function tx(mode, fn) {
  const d = await idb();
  return new Promise((res, rej) => {
    const t = d.transaction('kv', mode); const st = t.objectStore('kv');
    const r = fn(st); t.oncomplete = () => res(r?.result); t.onerror = () => rej(t.error);
  });
}
export const kvGet = (k) => tx('readonly', (s) => s.get(k)).catch(() => undefined);
export const kvSet = (k, v) => tx('readwrite', (s) => s.put(v, k)).catch(() => {});
export const kvDel = (k) => tx('readwrite', (s) => s.delete(k)).catch(() => {});
export async function kvClearPrefix(prefix) {
  const d = await idb();
  await new Promise((res) => {
    const t = d.transaction('kv', 'readwrite'); const st = t.objectStore('kv');
    const r = st.openCursor();
    r.onsuccess = () => { const c = r.result; if (!c) return; if (String(c.key).startsWith(prefix)) c.delete(); c.continue(); };
    t.oncomplete = res; t.onerror = res;
  });
}

// ---------- Chat PIN -> keys ----------
// PBKDF2(PIN, salt, 600k). The result is combined with a server secret given only after the PIN proof is checked
// (5 wrong = locked), so a copy of the database alone is not enough to guess the 6-digit PIN.
export async function pinBits(pin, saltB64) {
  const base = await C.importKey('raw', te.encode(String(pin)), 'PBKDF2', false, ['deriveBits']);
  return new Uint8Array(await C.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt: fromB64(saltB64), iterations: 600000 }, base, 256));
}
export async function pinProof(bits) {
  const k = await C.importKey('raw', bits, { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  return toB64(await C.sign('HMAC', k, te.encode('pubclub-chat-auth')));
}
async function wrapKey(bits, w) {
  const ikm = await C.importKey('raw', cat(bits, te.encode(w)), 'HKDF', false, ['deriveKey']);
  return C.deriveKey({ name: 'HKDF', hash: 'SHA-256', salt: new Uint8Array(32), info: te.encode('pubclub-chat-wrap') }, ikm, { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']);
}
export async function newKeyPair() {
  const kp = await C.generateKey({ name: 'ECDH', namedCurve: 'P-256' }, true, ['deriveBits']);
  return { kp, pub: toB64(await C.exportKey('raw', kp.publicKey)) };
}
export async function wrapPriv(privateKey, bits, w) {
  const k = await wrapKey(bits, w);
  const iv = rnd(12);
  const ct = new Uint8Array(await C.encrypt({ name: 'AES-GCM', iv }, k, await C.exportKey('pkcs8', privateKey)));
  return toB64(cat(iv, ct));
}
export async function unwrapPriv(wrapped, bits, w, extractable = false) {
  const k = await wrapKey(bits, w);
  const raw = fromB64(wrapped);
  const pk8 = await C.decrypt({ name: 'AES-GCM', iv: raw.subarray(0, 12) }, k, raw.subarray(12));
  return C.importKey('pkcs8', pk8, { name: 'ECDH', namedCurve: 'P-256' }, extractable, ['deriveBits']);
}
// keep a non-extractable copy on this device
export async function lockIn(privateKey) {
  const pk8 = await C.exportKey('pkcs8', privateKey);
  return C.importKey('pkcs8', pk8, { name: 'ECDH', namedCurve: 'P-256' }, false, ['deriveBits']);
}

// ---------- sealed box (ECIES): wrap a key / note to someone's public key ----------
async function ecdhAes(priv, pubRaw) {
  const pub = await C.importKey('raw', pubRaw, { name: 'ECDH', namedCurve: 'P-256' }, false, []);
  const bits = await C.deriveBits({ name: 'ECDH', public: pub }, priv, 256);
  const ikm = await C.importKey('raw', bits, 'HKDF', false, ['deriveKey']);
  return C.deriveKey({ name: 'HKDF', hash: 'SHA-256', salt: new Uint8Array(32), info: te.encode('pubclub-chat-seal') }, ikm, { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']);
}
export async function sealTo(pubB64, bytes) {
  const eph = await C.generateKey({ name: 'ECDH', namedCurve: 'P-256' }, true, ['deriveBits']);
  const k = await ecdhAes(eph.privateKey, fromB64(pubB64));
  const iv = rnd(12);
  const ct = new Uint8Array(await C.encrypt({ name: 'AES-GCM', iv }, k, bytes));
  return toB64(cat(new Uint8Array(await C.exportKey('raw', eph.publicKey)), iv, ct));
}
export async function openSealed(priv, b64) {
  const raw = fromB64(b64);
  const k = await ecdhAes(priv, raw.subarray(0, 65));
  return new Uint8Array(await C.decrypt({ name: 'AES-GCM', iv: raw.subarray(65, 77) }, k, raw.subarray(77)));
}
export const sealJson = (pub, obj) => sealTo(pub, te.encode(JSON.stringify(obj)));
export const openJson = async (priv, b64) => JSON.parse(td.decode(await openSealed(priv, b64)));

// ---------- conversation keys (AES-GCM 256) ----------
export const newConvKeyRaw = () => rnd(32);
export const importConvKey = (raw) => C.importKey('raw', raw, { name: 'AES-GCM' }, false, ['encrypt', 'decrypt']);
export async function encJson(key, obj) {
  const iv = rnd(12);
  const ct = await C.encrypt({ name: 'AES-GCM', iv }, key, te.encode(JSON.stringify(obj)));
  return { iv: toB64(iv), ct: toB64(ct) };
}
export async function decJson(key, ivB64, ctB64) {
  const pt = await C.decrypt({ name: 'AES-GCM', iv: fromB64(ivB64) }, key, fromB64(ctB64));
  return JSON.parse(td.decode(pt));
}
export async function encBytes(key, bytes) {
  const iv = rnd(12);
  return { iv: toB64(iv), data: new Uint8Array(await C.encrypt({ name: 'AES-GCM', iv }, key, bytes)) };
}
export async function decBytes(key, ivB64, data) {
  return new Uint8Array(await C.decrypt({ name: 'AES-GCM', iv: fromB64(ivB64) }, key, data));
}
