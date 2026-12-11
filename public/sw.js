// Pub Club service worker (v57): Web Push notifications for Chat + "Install as app".
// The push message holds only ciphertext; it is decrypted HERE with the key kept on this device
// (IndexedDB, non-extractable) when "show message text" is on.
const VER = 'pc-v94';
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', (e) => e.waitUntil(self.clients.claim()));
// network only (no offline cache: the CRM always needs the server)
self.addEventListener('fetch', () => {});

function kvGet(k) {
  return new Promise((res) => {
    const r = indexedDB.open('pubclub-chat', 1);
    r.onupgradeneeded = () => r.result.createObjectStore('kv');
    r.onerror = () => res(undefined);
    r.onsuccess = () => {
      try { const g = r.result.transaction('kv', 'readonly').objectStore('kv').get(k); g.onsuccess = () => res(g.result); g.onerror = () => res(undefined); } catch { res(undefined); }
    };
  });
}
const fromB64 = (s) => Uint8Array.from(atob(String(s).replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0));
const STK = { lay: ['103 kìa!', '103 nữa sao?', 'Cứu tui với', 'Phao đâu?', 'Cháy nhà rồi', 'Hóng drama', 'Toang rồi', 'Ngồi im uống trà', 'Nằm im 5 phút', 'Chạy deadline', 'Gánh team', 'Ủa lương đâu'] };

async function bodyOf(p) {
  const set = (await kvGet('set:' + p.to)) || { preview: true };
  if (p.buzz) return 'đã BUZZ bạn!!!';
  if (p.fx === 'angry') return '😡 I WILL KILL YOU!!! (bực mình quá)';
  if (p.fx === 'rain') return 'buồn muốn khóc… mưa rơi tõng tõng 😭 có biết hong?';
  if (p.fx === 'heart') return 'thả ngàn tim cho bạn ❤️❤️❤️';
  if (p.fx === 'kiss') return 'Chụt!!! 💋 hun màn hình bạn';
  if (!set.preview) return `Tin nhắn mới từ ${p.from}`;
  if (p.k === 'sticker') { const [s, i] = String(p.st || '').split(':'); return '[Sticker] ' + ((STK[s] || [])[+i] || ''); }
  if (!p.ct) return p.k === 'image' ? '[Photo]' : p.k === 'file' ? '[File]' : `Tin nhắn mới từ ${p.from}`;
  try {
    const key = await kvGet(`ck:${p.to}:${p.c}:${p.v}`);
    if (!key) return `Tin nhắn mới từ ${p.from}`;
    const pt = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: fromB64(p.iv) }, key, fromB64(p.ct));
    const d = JSON.parse(new TextDecoder().decode(pt));
    if (p.k === 'image') return '[Photo] ' + (d.n || '');
    if (p.k === 'file') return '[File] ' + (d.n || '');
    if (p.k === 'task') return '[Task] ' + (d.t || '');
    if (p.k === 'ann') return '📣 ' + (d.t || '');
    return d.t || '';
  } catch { return `Tin nhắn mới từ ${p.from}`; }
}

self.addEventListener('push', (e) => {
  let p = {}; try { p = e.data.json(); } catch { return; }
  e.waitUntil((async () => {
    const wins = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
    // v79: no Windows / phone notification while a Pub Club window is open in front of you (the page itself
    // shows the new message, plays the sound and counts it). Only when Pub Club is in the background / closed.
    if (p.c && wins.some((w) => w.visibilityState === 'visible' && w.focused)) return;
    if (p.t === 'st' && /iPhone|iPod|Android|Mobile/i.test(self.navigator.userAgent)) return; // v63: phone = no Online/Offline alerts
    if (p.t === 'st') { // v47/v51: Online / Offline (same smiley / grey face as the Bạn bè list)
      await self.registration.showNotification(p.from || 'Pub Club', { body: p.on ? 'đã Online' : 'đã Offline', tag: 'pc-st-' + p.u, icon: p.on ? '/img/face-on.png' : '/img/face-off.png', badge: '/img/icon-192.png', data: {} });
      return;
    }
    if (p.t === 'imp') { // v91/v93: Office Important - own notification, click opens Home (where Office Important lives)
      await self.registration.showNotification('Important · ' + (p.from || 'Office'), { body: p.text || '', tag: 'pc-imp', renotify: true, badge: '/img/icon-192.png', data: { imp: 1 } });
      return;
    }
    // v64: ONE combined notification for the whole Chat app (all people / groups), replaced in place
    const text = await bodyOf(p);
    const old = (await self.registration.getNotifications({ tag: 'pc-all' }))[0];
    const items = ((old && old.data && old.data.items) || []).filter(Boolean);
    items.push({ c: p.c, m: p.m, from: p.from || 'Chat', g: p.g || '', text, buzz: !!p.buzz });
    while (items.length > 12) items.shift();
    await showCombined(items, true);
  })());
});

async function showCombined(items, renotify) {
  if (!items.length) { for (const n of await self.registration.getNotifications({ tag: 'pc-all' })) n.close(); return; }
  const last = items[items.length - 1];
  const convs = new Set(items.map((x) => x.c));
  const title = items.length === 1 ? (last.g ? `${last.from} · ${last.g}` : last.from) : `PubClub Chat · ${items.length} tin mới`;
  // v79: small: only the last 2 messages, no big picture, no buttons (click = open the chat)
  const cut = (t) => (t.length > 60 ? t.slice(0, 59) + '…' : t);
  const body = items.length === 1 ? cut(last.text) : items.slice(-2).map((x) => cut(`${x.from}: ${x.text}`)).join('\n') + (items.length > 2 ? `\n+${items.length - 2} more` : '');
  await self.registration.showNotification(title, {
    body, tag: 'pc-all', renotify: !!renotify, icon: '/img/chat-192.png', badge: '/img/chat-192.png', silent: false,
    data: { items, c: convs.size === 1 ? last.c : '', m: last.m },   // v91: BUZZ no longer sticks until clicked
  });
}

// v83: which page uses Chat on this browser ('crm' = Pub Club, 'chat' = chat.html app), kept in the Cache storage
async function setApp(app) { try { const c = await caches.open('pc-meta'); await c.put('/__pc_app', new Response(app)); } catch { /* */ } }
async function getApp() { try { const c = await caches.open('pc-meta'); const r = await c.match('/__pc_app'); return r ? await r.text() : 'crm'; } catch { return 'crm'; } }

// the page tells us what was read: drop those chats from the combined notification (close it when nothing is left)
self.addEventListener('message', (e) => {
  const d = e.data || {};
  if (d.t === 'clearall') { e.waitUntil(showCombined([], false)); return; }
  if (d.t === 'app') { e.waitUntil(setApp(d.app === 'chat' ? 'chat' : 'crm')); return; }
  if (d.t !== 'read' && d.t !== 'sync') return;
  e.waitUntil((async () => {
    const old = (await self.registration.getNotifications({ tag: 'pc-all' }))[0];
    if (!old) return;
    const items = (old.data.items || []).filter((x) => (d.t === 'read' ? String(x.c) !== String(d.c) : (d.unread || []).map(String).includes(String(x.c))));
    if (items.length === (old.data.items || []).length) return;
    await showCombined(items, false);
  })());
});

self.addEventListener('notificationclick', (e) => {
  const d = e.notification.data || {};
  e.notification.close();
  e.waitUntil((async () => {
    if (e.action === 'read') {
      const last = new Map(); for (const x of d.items || []) last.set(x.c, Math.max(last.get(x.c) || 0, Number(x.m) || 0));
      await Promise.all([...last].map(([c, m]) => fetch(`/api/chat/convs/${c}/read`, { method: 'POST', credentials: 'same-origin', headers: { 'x-pb': '1', 'x-pb-bg': '1', 'content-type': 'application/json' }, body: JSON.stringify({ id: m }) }).catch(() => {})));
      return;
    }
    // v83: use the Pub Club tab / Chat app window that is already open (top window, not a frame); the one in front first
    const wins = (await self.clients.matchAll({ type: 'window', includeUncontrolled: true }))
      .filter((x) => new URL(x.url).origin === self.location.origin && x.frameType !== 'nested' && !/keygen/.test(x.url));
    if (d.imp) { // v93: Office Important lives on the Home page (not in chat.html)
      const hw = wins.filter((x) => !/chat\.html/.test(x.url)); const hp = hw.find((x) => x.focused) || hw.find((x) => x.visibilityState === 'visible') || hw[0];
      if (hp) { try { const w = (await hp.focus()) || hp; w.postMessage({ t: 'goto', hash: '#/home' }); return; } catch { /* open below */ } }
      await self.clients.openWindow('/#/home'); return;
    }
    const pick = wins.find((x) => x.focused) || wins.find((x) => x.visibilityState === 'visible') || wins[0];
    if (pick) {
      try { const w = (await pick.focus()) || pick; if (d.c) w.postMessage({ t: 'open', c: d.c }); return; } catch { /* could not focus: open a new one below */ }
    }
    // v83: nothing open (or the tab was put to sleep by the browser): open the app the person USES (Pub Club, not always chat.html).
    // Pub Club keeps its own login, so no new log in.
    const app = await getApp();
    const base = app === 'chat' ? '/chat.html#/chat' : '/#/chat';
    await self.clients.openWindow(d.c ? base + '/' + d.c : base);
  })());
});
self.VER = VER;
