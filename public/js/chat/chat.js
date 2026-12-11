// Pub Club Chat (v45) - browser side. Everything is encrypted / decrypted here (see cc.js).
// Layout: popup dock bottom-right on every page, full Chat page (#/chat), phone = one column + bottom tabs.
import { state, esc, todayISO, fmtDate, applyTitle, crown, CROWN } from '../core.js';
import * as K from './cc.js';
import { notesTab, todosTab } from '../keepnotes.js';
import { PICKER as SETS, sticker, stickerName } from './stickers.js';
import { ensureStickerDefs } from './stickers2.js';
import { EMOTICONS, emoSvg, splitEmo, onlyEmo, ensureDefs } from './emoticons.js';
const MAXPOPS = 3; const POPMIN = 260; const POPMAX = 330; // v45c: up to 3 chat windows in the dock

// ---------- constants ----------
const I = {
  quote: '<svg viewBox="0 0 24 24" fill="currentColor"><path d="M4 11.5C4 7.9 6.2 5.4 9.6 5l.5 1.6C8.2 7.3 7.4 8.6 7.3 10H10v8H4zm10 0c0-3.6 2.2-6.1 5.6-6.5l.5 1.6c-1.9.7-2.7 2-2.8 3.4H20v8h-6z"/></svg>',
  thumb: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linejoin="round"><path d="M7 10v10H4V10zM7 10l4-7q2.5 0 2.5 2.5L13 9h6q2 .3 1.7 2.4l-1.4 6.5q-.5 2.1-2.5 2.1H7"/></svg>',
  clip: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M21 11l-8.5 8.5a5 5 0 01-7-7L14 4a3.5 3.5 0 015 5l-8.5 8.5a2 2 0 01-3-3L15 7"/></svg>',
  img: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="3" y="4" width="18" height="16" rx="2"/><circle cx="9" cy="10" r="2"/><path d="M21 17l-5-5-9 8"/></svg>',
  task: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="3" y="3" width="18" height="18" rx="2"/><path d="M8 12l3 3 5-6"/></svg>',
  smile: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="9"/><path d="M8 14s1.5 2 4 2 4-2 4-2"/><circle cx="9" cy="10" r=".6" fill="currentColor"/><circle cx="15" cy="10" r=".6" fill="currentColor"/></svg>',
  pin: '<svg viewBox="0 0 24 24" fill="currentColor"><path d="M15 3l6 6-3 1-4 4 1 5-2 1-4-4-5 5-1-1 5-5-4-4 1-2 5 1 4-4z"/></svg>',
  side: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="3" y="4" width="18" height="16" rx="2"/><path d="M15 4v16"/></svg>',
  bell: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M6 8a6 6 0 1112 0c0 7 3 8 3 8H3s3-1 3-8M10 20a2 2 0 004 0"/></svg>',
  lock: '<svg viewBox="0 0 24 24" fill="currentColor"><path d="M6 10V8a6 6 0 1112 0v2h1a1 1 0 011 1v10a1 1 0 01-1 1H5a1 1 0 01-1-1V11a1 1 0 011-1h1zm2 0h8V8a4 4 0 10-8 0v2z"/></svg>',
  dots: '<svg viewBox="0 0 24 24" fill="currentColor"><circle cx="5" cy="12" r="2"/><circle cx="12" cy="12" r="2"/><circle cx="19" cy="12" r="2"/></svg>',
  copy: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="8" y="8" width="13" height="13" rx="2"/><path d="M16 8V5a2 2 0 00-2-2H5a2 2 0 00-2 2v9a2 2 0 002 2h3"/></svg>',
  undo: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M9 14L4 9l5-5"/><path d="M4 9h10a6 6 0 010 12h-3"/></svg>',
  paint: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M12 3a9 9 0 100 18c1 0 1.5-.8 1.5-1.6 0-1.3-1-1.4-1-2.4 0-.8.7-1.5 1.5-1.5H16a5 5 0 005-5c0-4-4-7.5-9-7.5z"/><circle cx="7.5" cy="11" r="1.2" fill="currentColor"/><circle cx="10" cy="7" r="1.2" fill="currentColor"/><circle cx="15" cy="7.5" r="1.2" fill="currentColor"/></svg>',
  gear: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="3"/><path d="M12 2v3M12 19v3M4.2 4.2l2.1 2.1M17.7 17.7l2.1 2.1M2 12h3M19 12h3M4.2 19.8l2.1-2.1M17.7 6.3l2.1-2.1"/></svg>',
  stk: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M4 4h16v10l-6 6H4z"/><path d="M14 20v-6h6"/><circle cx="9" cy="10" r=".8" fill="currentColor"/><circle cx="14" cy="10" r=".8" fill="currentColor"/></svg>',
  pinS: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M12 17v5M5 17h14l-2-4V6h1V3H6v3h1v7z"/></svg>',
};
const PICS = [
  ['linear-gradient(135deg,#ff9a9e,#fad0c4)', '🌸'], ['linear-gradient(135deg,#a1c4fd,#c2e9fb)', '🐬'], ['linear-gradient(135deg,#fddb92,#d1fdff)', '☀️'],
  ['linear-gradient(135deg,#84fab0,#8fd3f4)', '🌴'], ['linear-gradient(135deg,#cfd9df,#e2ebf0)', '🐼'], ['linear-gradient(135deg,#f6d365,#fda085)', '🦊'],
  ['linear-gradient(135deg,#d4fc79,#96e6a1)', '🍀'], ['linear-gradient(135deg,#a18cd1,#fbc2eb)', '🦋'], ['linear-gradient(135deg,#fbc2eb,#a6c1ee)', '🐱'],
  ['linear-gradient(135deg,#ffecd2,#fcb69f)', '☕'], ['linear-gradient(135deg,#667eea,#764ba2)', '🚀'], ['linear-gradient(135deg,#43e97b,#38f9d7)', '⚽']];
const COLORS = ['#1b6a9c', '#c2185b', '#6a3fb5', '#00897b', '#d9822b', '#5d7f1f', '#8d6e63', '#3949ab', '#546e7a', '#b52b27'];
const BGS = [['white', 'Trắng (mặc định)', '#fff'], ['sky', 'Xanh nhạt', '#eef6fc'], ['mint', 'Bạc hà', '#eef8f1'], ['peach', 'Đào', '#fdf1ea'], ['lav', 'Tím nhạt', '#f4f0fb'],
  ['paper', 'Giấy kẻ', 'repeating-linear-gradient(#fffef6 0 23px,#e6eef7 23px 24px)'], ['dots', 'Chấm bi', 'radial-gradient(#e3e9f0 1.5px,#fff 1.6px) 0 0/16px 16px'],
  ['tet', 'Tết', 'radial-gradient(circle at 20% 20%,#ffe9e9,transparent 40%),radial-gradient(circle at 80% 70%,#fff4d6,transparent 40%),#fffafa']];
// reactions: stored as these keys; shown with our own drawn (funny) emoticons
const EMO = ['❤️', '👍', '🌹', '🙏', '😢', '😂']; // v52: tim, like, cảm ơn, lạy, huhu, cười (old kinds still show)
const REACT_ART = { '🌹': 'love', '👍': 'like', '❤️': 'love', '😂': 'laugh', '🤣': 'rofl', '😮': 'wow', '😢': 'cry', '😡': 'angry', '🙏': 'pray' };
const REACT_NAME = { '👍': 'Like', '❤️': 'Thương', '🌹': 'Cảm ơn', '🙏': 'Lạy', '😢': 'Huhu', '😂': 'Cười', '🤣': 'Cười lăn lộn', '😮': 'Hết hồn', '😡': 'Tức' };
// v49b: clear small drawings for heart / like / thanks (faces were hard to read at this size)
const REACT_SVG = {   // v79: redrawn (shaded, glossy); gradients come from emoticons.js (pce-*)
  '❤️': '<svg class="emo-svg ea-pulse" viewBox="0 0 32 32"><g class="em-body"><ellipse cx="16" cy="30.4" rx="8" ry="1.3" fill="#000" opacity=".12"/><path d="M16 28.2C5.4 20.6 2.4 14.6 2.4 10A6.6 6.6 0 0 1 16 6.4A6.6 6.6 0 0 1 29.6 10c0 4.6-3 10.6-13.6 18.2z" fill="url(#pce-heart)" stroke="#a3153c" stroke-width="1.2"/><path d="M6 9.6q1.4-4 5.6-3.6q-3.6 1.2-4.2 4.6z" fill="#fff" opacity=".6"/></g></svg>',
  '👍': '<svg class="emo-svg ea-bounce" viewBox="0 0 32 32"><g class="em-body"><ellipse cx="16" cy="30.4" rx="10" ry="1.3" fill="#000" opacity=".12"/><rect x="3" y="13.4" width="6.4" height="15" rx="1.6" fill="#2f80ed" stroke="#0d47a1" stroke-width="1.2"/><path d="M9.4 14.4l5-9.2q4.2-1 4.2 3.2l-1 5h8.2q3.2.6 2.6 3.6l-2 8.2q-.8 3-3.6 3H9.4z" fill="url(#pce-hand)" stroke="#b9772f" stroke-width="1.3" stroke-linejoin="round"/><path d="M18.6 18h6M18.2 22h5.6" stroke="#d99a55" stroke-width="1" stroke-linecap="round"/></g></svg>',
  '🙏': '<svg class="emo-svg ea-bow" viewBox="0 0 32 32"><g class="em-body"><ellipse cx="16" cy="30.6" rx="9" ry="1.2" fill="#000" opacity=".12"/><path d="M15.6 4.6Q11 5 9.6 10.4L7.4 18.6Q6.2 23.6 9 26.6L10.6 28h5z" fill="url(#pce-hand)" stroke="#b9772f" stroke-width="1.2" stroke-linejoin="round"/><path d="M16.4 4.6Q21 5 22.4 10.4l2.2 8.2q1.2 5-1.6 8L21.4 28h-5z" fill="url(#pce-hand)" stroke="#b9772f" stroke-width="1.2" stroke-linejoin="round"/><path d="M9.6 17.4q-2.6-.6-3.4 1.6M22.4 17.4q2.6-.6 3.4 1.6" stroke="#b9772f" stroke-width="1.2" fill="none" stroke-linecap="round"/><path d="M16 6v21" stroke="#d99a55" stroke-width=".9"/><rect x="9" y="26.6" width="14" height="3.4" rx="1.2" fill="#5b9be6" stroke="#2c6cc0" stroke-width=".8"/><path d="M5 7.4l-2-1.2M4.6 11.6H2.2M27 7.4l2-1.2M27.4 11.6h2.4" stroke="#f2b705" stroke-width="1.3" stroke-linecap="round"/></g></svg>',
};
// a rose for "Cảm ơn"
REACT_SVG['🌹'] = '<svg class="emo-svg ea-tilt" viewBox="0 0 32 32"><g class="em-body"><path d="M16 17v12" stroke="#2e7d32" stroke-width="2" stroke-linecap="round"/><path d="M16 24q-6-1-7-6q5 0 7 4zM16 22q5-3 8-1q-2 4-8 3z" fill="#43a047" stroke="#1b5e20" stroke-width="1"/><path d="M8.6 9.4q0-6.4 7.4-6.4t7.4 6.4q0 7.6-7.4 7.6t-7.4-7.6z" fill="url(#pce-heart)" stroke="#9a1236" stroke-width="1.1"/><path d="M12 8.6q4-3.6 8 0M11.6 11.6q4.4 3 8.8 0M16 4.2q-2.6 3 0 6q2.6-3 0-6" stroke="#9a1236" stroke-width=".9" fill="none" stroke-linecap="round"/><path d="M10.2 7.4q1-2.6 3.4-3" stroke="#fff" stroke-width="1" opacity=".6" stroke-linecap="round" fill="none"/></g></svg>';
const rArt = (e) => (REACT_SVG[e] ? `<span class="emo">${REACT_SVG[e]}</span>` : REACT_ART[e] ? `<span class="emo">${emoSvg(REACT_ART[e]).replace('viewBox="-3 -5 38 38"', 'viewBox="-1 -1 34 34"')}</span>` : esc(e));
const TZ = 'America/Los_Angeles';
const PHONE = () => !document.documentElement.classList.contains('pcpop') && window.matchMedia('(max-width: 760px)').matches;
const FS_MIN = -2; const FS_MAX = 5;
function applyFs(d) { d = Math.max(FS_MIN, Math.min(FS_MAX, Number(d) || 0)); S.fs = d; document.documentElement.style.setProperty('--pcfd', d + 'px'); return d; }
const fsBtns = () => `<span class="fsb"><button data-a="fs" data-v="-1" title="Chữ nhỏ hơn" ${S.fs <= FS_MIN ? 'disabled' : ''}>A−</button><button data-a="fs" data-v="1" title="Chữ lớn hơn" ${S.fs >= FS_MAX ? 'disabled' : ''}>A+</button></span>`;
const ls = { get(k, d) { try { const v = localStorage.getItem(k); return v === null ? d : JSON.parse(v); } catch { return d; } }, set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* private mode */ } } };

// ---------- state ----------
const S = {
  started: false, boot: null, me: 0, people: new Map(), convs: new Map(), order: [], members: new Map(),
  keysW: new Map(), ck: new Map(), need: [], anns: [], tasksOpen: 0,
  priv: null, pub: null,
  M: new Map(), msg: new Map(), dec: new Map(), reacts: new Map(), tasks: new Map(), files: new Map(),
  pics: new Map(), online: new Map(), rtOk: false, rt: null, team: null, lookups: new Map(), myTasks: [],
  drafts: {}, reply: {}, att: {}, stick: {}, forceBottom: null, busy: false, pending: new Set(), stDraft: null, fullLoaded: false, installEvt: null,
  set: { notif: false, preview: true, sound: true },
  ui: { page: false, cur: null, view: 'list', ltab: 'friends', filter: 'all', q: '', rtab: 'info', pops: [], min: {}, dockOpen: false, menu: null, spick: null, stab: 'emo', hl: null },
};
let pageEl = null; let dockEl = null; let modalEl = null; let toastEl = null;

// ---------- api ----------
async function capi(method, path, body, bg = false) {
  const h = { 'x-pb': '1' }; if (bg) h['x-pb-bg'] = '1'; if (window.PB_CHAT_APP) h['x-pb-app'] = 'chat';
  const opt = { method, headers: h, credentials: 'same-origin' };
  if (body !== undefined) { h['content-type'] = 'application/json'; opt.body = JSON.stringify(body); }
  let r;
  try { r = await fetch('/api' + path, opt); } catch { const e = new Error('Mất kết nối - thử lại'); e.status = 0; throw e; }
  const d = await r.json().catch(() => ({}));
  if (r.status === 401) window.dispatchEvent(new CustomEvent('pb:logout'));
  if (!r.ok) { const e = new Error(d.error || 'Có lỗi, thử lại'); e.status = r.status; throw e; }
  return d;
}

// ---------- people / presence ----------
const P = (u) => S.people.get(Number(u)) || { id: u, name: '?', chat_name: '', active: false };
const nm = (u) => { const p = P(u); return p.chat_name || p.name || '?'; };
const real = (u) => P(u).name || '';
const colorOf = (u) => P(u).color || COLORS[Number(u) % COLORS.length];
function look(u) {
  u = Number(u); const p = P(u);
  if (!p.active || p.away) return 'off';
  if (u === S.me) return S.busy ? 'busy' : 'on';
  if (S.rtOk) { const o = S.online.get(u); return o ? (o.b ? 'busy' : 'on') : 'off'; }
  return p.online ? (p.busy ? 'busy' : 'on') : 'off';
}
const isOn = (u) => look(u) !== 'off';
const LOOK = { on: 'Online', busy: 'Busy', off: 'Offline' };
function faceSvg(s, cls, attrs, title) {
  const y = s !== 'off'; const fill = y ? '#ffd23f' : '#cfcfcf'; const st = y ? '#b8860b' : '#9a9a9a';
  return `<svg class="face ${cls}" data-st="${s === 'on' || s === 'busy' ? s : 'off'}" ${attrs} viewBox="0 0 24 24"><title>${esc(title)}</title><circle cx="12" cy="12" r="10.5" fill="${fill}" stroke="${st}" stroke-width="1.5"/><circle cx="8.6" cy="10" r="1.4" fill="#333"/><circle cx="15.4" cy="10" r="1.4" fill="#333"/>${y ? '<path d="M7.5 14q4.5 4.5 9 0" stroke="#333" stroke-width="1.6" fill="none" stroke-linecap="round"/>' : '<path d="M8.5 15.5h7" stroke="#555" stroke-width="1.6" stroke-linecap="round"/>'}${s === 'busy' ? '<circle cx="19" cy="19" r="4.2" fill="#e53935" stroke="#fff" stroke-width="1.2"/><path d="M16.8 19h4.4" stroke="#fff" stroke-width="1.6"/>' : ''}</svg>`;
}
const face = (u, cls = '') => faceSvg(look(u), cls, `data-a="prof" data-u="${Number(u)}"`, LOOK[look(u)]);
function gface(c, cls = '') {
  const on = memberIds(c.id).some((u) => u !== S.me && isOn(u));
  return faceSvg(on ? 'on' : 'off', cls, '', on ? 'Có người online' : 'Không ai online');
}
function pic(u, size = 's40') {
  u = Number(u); const p = P(u); const t = `${esc(nm(u))} · ${esc(real(u))}`;
  if (p.has_pic) {
    const d = S.pics.get(u + ':' + p.pic_ver);
    if (d === undefined) loadPic(u);
    if (d) return `<div class="pic ${size}" data-a="prof" data-u="${u}" title="${t}"><img src="${d}" alt=""></div>`;
  }
  const pr = PICS[p.pic_preset];
  if (pr) return `<div class="pic ${size}" data-a="prof" data-u="${u}" style="background:${pr[0]}" title="${t}">${pr[1]}</div>`;
  return `<div class="pic ${size}" data-a="prof" data-u="${u}" style="background:${colorOf(u)}" title="${t}">${esc((nm(u)[0] || '?').toUpperCase())}</div>`;
}
// v48: chat window header = their picture while online / busy (busy = small red dot); grey face when offline
function headPic(u, size) {
  const st = look(u);
  if (st === 'off') return face(u, size === 's40' ? 'xl' : 'lg');
  return `<span class="hpic ${size}">${pic(u, size)}${faceSvg(st, 'hbadge', '', LOOK[st])}</span>`; // v51: same smiley as the Bạn bè list
}
async function loadPic(u) {
  const p = P(u); const k = u + ':' + p.pic_ver;
  if (S.pics.has(k)) return; S.pics.set(k, null);
  try { const r = await capi('GET', '/chat/pic/' + u, undefined, true); S.pics.set(k, r.pic || null); render(); } catch { /* keep initials */ }
}

// ---------- conversations helpers ----------
const conv = (id) => S.convs.get(Number(id));
const memberIds = (cid) => (S.members.get(Number(cid)) || []).map((m) => m.user_id);
const other = (c) => (c.is_group ? null : (memberIds(c.id).find((u) => u !== S.me) ?? S.me));
const cTitle = (c) => (c.is_group ? c.name : nm(other(c)));
const frozen = (c) => !c.is_group && !P(other(c)).active;
// v76: the #1 of each Home leaderboard gets a badge next to their name (week: Follow-up, Renew; month: Medicare, Notes)
const BADGE_P = { followup: 'tuần này', renew: 'tuần này', medicare: 'tháng này', notes: 'tháng này' };
const bdg = (u) => (S.badges?.[u] || []).filter((k) => CROWN[k]).map((k) => `<span class="cbdg" title="${CROWN[k].t} (${BADGE_P[k]})">${crown(k, 14)}</span>`).join('');   // v77: a crown, one color per title
async function loadBadges() { try { const r = await capi('GET', '/chat/leaders', undefined, true); S.badges = r.badges || {}; render(); } catch { /* not important */ } }
const unreadTot = () => [...S.convs.values()].reduce((a, c) => a + (c.unread || 0), 0);
const bgOf = (c) => (BGS.find((b) => b[0] === c.bg) || BGS[0])[2];

// ---------- dates ----------
const dayKey = (ts) => new Date(ts).toLocaleDateString('en-CA', { timeZone: TZ });
const tm = (ts) => new Date(ts).toLocaleTimeString('en-US', { timeZone: TZ, hour: 'numeric', minute: '2-digit' });
function dayLabel(ts) {
  const k = dayKey(ts); const t = todayISO();
  const y = new Date(Date.now() - 864e5).toLocaleDateString('en-CA', { timeZone: TZ });
  if (k === t) return 'Today'; if (k === y) return 'Yesterday';
  return new Date(ts).toLocaleDateString('en-US', { timeZone: TZ, weekday: 'short', month: '2-digit', day: '2-digit' });
}
const listTime = (ts) => (!ts ? '' : dayKey(ts) === todayISO() ? tm(ts) : new Date(ts).toLocaleDateString('en-US', { timeZone: TZ, month: '2-digit', day: '2-digit' }));
const addDays = (n) => { const d = new Date(todayISO() + 'T12:00:00'); d.setDate(d.getDate() + n); return d.toISOString().slice(0, 10); };
function nextMonday() { const d = new Date(todayISO() + 'T12:00:00'); const w = d.getDay(); d.setDate(d.getDate() + ((8 - w) % 7 || 7)); return d.toISOString().slice(0, 10); }

// ================= keys =================
async function convKey(cid, v) {
  cid = Number(cid); v = Number(v);
  const id = `${cid}:${v}`;
  if (S.ck.has(id)) return S.ck.get(id);
  const stored = await K.kvGet(`ck:${S.me}:${id}`);
  if (stored) { S.ck.set(id, stored); return stored; }
  const w = S.keysW.get(id);
  if (!w || !S.priv) return null;
  try {
    const raw = await K.openSealed(S.priv, w);
    const k = await K.importConvKey(raw);
    S.ck.set(id, k); K.kvSet(`ck:${S.me}:${id}`, k);
    return k;
  } catch { return null; }
}
let _pubs = null; let _pubsAt = 0;
async function pubkeys(force) {
  if (!_pubs || force || Date.now() - _pubsAt > 60000) { _pubs = await capi('GET', '/chat/pubkeys', undefined, true); _pubsAt = Date.now(); }
  return _pubs;
}
async function sealKeyFor(uids, raw) {
  const pubs = await pubkeys(true); const keys = {};
  for (const u of uids) if (pubs[u]) keys[u] = await K.sealTo(pubs[u], raw);
  return keys;
}
async function rotateConv(c) {
  if (!S.priv) return false;
  const raw = K.newConvKeyRaw();
  const ms = memberIds(c.id).filter((u) => P(u).active);
  const keys = await sealKeyFor(ms, raw);
  try {
    const r = await capi('POST', `/chat/convs/${c.id}/rotate`, { version: c.key_version + 1, keys }, true);
    c.key_version = r.version; c.rotate_needed = false;
    const k = await K.importConvKey(raw); const id = `${c.id}:${r.version}`;
    S.ck.set(id, k); K.kvSet(`ck:${S.me}:${id}`, k); if (keys[S.me]) S.keysW.set(id, keys[S.me]);
    return true;
  } catch (e) { if (e.status === 409) return false; throw e; }
}
async function shareNeeded() {
  if (!S.priv || !S.need.length) return;
  const by = new Map(); for (const n of S.need) { if (n.user_id === S.me) continue; (by.get(n.conv_id) || by.set(n.conv_id, []).get(n.conv_id)).push(n); }
  for (const [cid, list] of by) {
    const items = [];
    try {
      const pubs = await pubkeys(true);
      for (const n of list) {
        const w = S.keysW.get(`${cid}:${n.version}`); if (!w || !pubs[n.user_id]) continue;
        items.push({ u: n.user_id, v: n.version, w: await K.sealTo(pubs[n.user_id], await K.openSealed(S.priv, w)) });
      }
      if (items.length) await capi('POST', `/chat/convs/${cid}/share`, { items }, true);
    } catch { /* next time */ }
  }
}
let rotating = false;
async function keyHousekeeping() {
  if (!S.priv || rotating) return;
  rotating = true;
  try {
    for (const c of S.convs.values()) if (c.rotate_needed) await rotateConv(c).catch(() => {});
    await shareNeeded();
  } finally { rotating = false; }
}

// encrypt something for a conversation (rotates first when needed)
async function encFor(cid, obj) {
  const c = conv(cid);
  if (c.rotate_needed) await rotateConv(c);
  const k = await convKey(cid, c.key_version);
  if (!k) throw new Error('Chưa có khóa cho chat này. Chờ một người trong chat online để chia khóa.');
  return { v: c.key_version, ...(await K.encJson(k, obj)) };
}
// POST with one retry after the key changed
async function postEnc(cid, path, obj, extra = {}) {
  for (let i = 0; i < 2; i++) {
    const e = await encFor(cid, obj);
    try { return await capi('POST', path, { ...extra, ...e }); } catch (err) {
      if (err.status === 409 && i === 0) { await loadState(); continue; }
      throw err;
    }
  }
}

// ---------- decrypt ----------
async function decryptRow(m) {
  if (m.recalled_at) { S.dec.set(m.id, { rec: 1 }); return; }
  if (m.kind === 'sys') { try { S.dec.set(m.id, JSON.parse(m.ct || '{}')); } catch { S.dec.set(m.id, {}); } return; }
  if (m.kind === 'sticker' || m.kind === 'buzz') { S.dec.set(m.id, {}); return; }
  if (!m.ct) { S.dec.set(m.id, { err: 'bad' }); return; }
  if (!S.priv) return;
  const k = await convKey(m.conv_id, m.v);
  if (!k) { S.dec.set(m.id, { err: 'nokey' }); return; }
  try { S.dec.set(m.id, await K.decJson(k, m.iv, m.ct)); } catch { S.dec.set(m.id, { err: 'bad' }); }
}
async function decryptAll(rows) { await Promise.all(rows.filter((m) => !S.dec.has(m.id) || S.dec.get(m.id).err === 'nokey').map(decryptRow)); queueLookups(rows); }
async function decTask(t) {
  if (t._title !== undefined || !t.ct) return;
  const k = await convKey(t.conv_id, t.v); if (!k) { t._title = '🔒'; return; }
  try { t._title = (await K.decJson(k, t.iv, t.ct)).t || ''; } catch { t._title = '🔒'; }
}
function txtOf(m) {
  if (!m) return '';
  const d = S.dec.get(m.id);
  if (m.recalled_at) return '↩ Message recalled';
  if (m.kind === 'buzz') return (FXI[fxOf(m)] || FXI.buzz).short;
  if (m.kind === 'sticker') { const [s, i] = String(m.sticker || ':').split(':'); return '[Sticker] ' + stickerName(s, +i); }
  if (m.kind === 'sys') return sysText(m, d || {});
  if (!d) return S.priv ? '…' : '🔒 Tin nhắn mã hóa';
  if (d.err) return d.err === 'nokey' ? '🔒 Không đọc được (khóa cũ)' : '🔒 Không giải mã được';
  if (m.kind === 'image') return '[Photo] ' + (d.n || '');
  if (m.kind === 'file') return '[File] ' + (d.n || '');
  if (m.kind === 'task') return '[Task] ' + (d.t || '');
  if (m.kind === 'ann') return '📣 ' + plainFmt(d.t);
  return plainFmt(d.t);
}
function sysText(m, d) {
  const who = d.by ? (Number(d.by) === S.me ? 'Bạn' : nm(d.by)) : '';
  if (d.t === 'created') return `${who} đã tạo group "${d.name || ''}"`;
  if (d.t === 'renamed') return `${who} đổi tên group thành "${d.name || ''}"`;
  if (d.t === 'added') return `${who} đã thêm ${(d.users || []).map(nm).join(', ')}`;
  if (d.t === 'left') return `${who} đã rời group`;
  return '';
}

// ================= loading =================
function ingestState(d) {
  S.people = new Map(d.people.map((p) => [Number(p.id), p]));
  checkPresence(); // v51: anyone going Online / Offline -> notice (Trang tab switch included)
  const old = new Map(S.convs);
  S.convs = new Map(); S.order = [];
  for (const c of d.convs) {
    const o = old.get(Number(c.id));
    const n = { ...c, id: Number(c.id), last_msg_id: Number(c.last_msg_id), last_read_id: Number(c.last_read_id), hidden_before: Number(c.hidden_before), pinned_msg: c.pinned_msg ? Number(c.pinned_msg) : null, _prevLast: o ? o.last_msg_id : null };
    S.convs.set(n.id, n); S.order.push(n.id);
  }
  S.members = new Map();
  for (const m of d.members) { const k = Number(m.conv_id); (S.members.get(k) || S.members.set(k, []).get(k)).push({ user_id: Number(m.user_id), last_read_id: Number(m.last_read_id) }); }
  for (const k of d.keys) S.keysW.set(`${Number(k.conv_id)}:${k.version}`, k.wrapped);
  S.need = d.need.map((x) => ({ conv_id: Number(x.conv_id), user_id: Number(x.user_id), version: Number(x.version) }));
  S.anns = d.anns.map((a) => ({ ...a, id: Number(a.id), conv_id: Number(a.conv_id), msg_id: Number(a.msg_id) }));
  S.tasksOpen = d.tasks_open;
  const rows = d.msgs.map(normMsg);
  for (const m of rows) if (!S.msg.has(m.id) || S.msg.get(m.id).recalled_at !== m.recalled_at) { S.msg.set(m.id, m); S.dec.delete(m.id); }
  return rows;
}
const normMsg = (m) => ({ ...m, id: Number(m.id), conv_id: Number(m.conv_id), sender_id: m.sender_id === null ? null : Number(m.sender_id), file_id: m.file_id ? Number(m.file_id) : null, task_id: m.task_id ? Number(m.task_id) : null });

let stateBusy = null;
async function loadState(bg = false) {
  if (stateBusy) return stateBusy;
  stateBusy = (async () => {
    const d = await capi('GET', '/chat/state', undefined, bg);
    const nk = S.keysW.size;
    const rows = ingestState(d);
    await decryptAll(rows);
    if (S.keysW.size > nk) { // new keys shared with me: the older messages can be read now
      await decryptAll([...S.msg.values()].filter((m) => S.dec.get(m.id)?.err === 'nokey'));
      for (const t of S.tasks.values()) if (t._title === '🔒') { t._title = undefined; await decTask(t); }
    }
    detectIncoming();
    keyHousekeeping().then(() => { if (S.convs.size) render(); });
    render();
  })().finally(() => { stateBusy = null; });
  return stateBusy;
}
function ingestMsgs(cid, r, mode) {
  cid = Number(cid);
  const rows = r.msgs.map(normMsg);
  for (const m of rows) { const prev = S.msg.get(m.id); if (!prev || prev.recalled_at !== m.recalled_at || prev.ct !== m.ct) S.dec.delete(m.id); S.msg.set(m.id, m); }
  const ids = new Set(rows.map((m) => m.id));
  for (const id of ids) S.reacts.delete(id);
  for (const x of r.reacts) { const k = Number(x.msg_id); (S.reacts.get(k) || S.reacts.set(k, []).get(k)).push({ u: Number(x.user_id), e: x.emoji }); }
  for (const t of r.tasks) { const o = S.tasks.get(Number(t.id)); S.tasks.set(Number(t.id), { ...t, id: Number(t.id), conv_id: Number(t.conv_id), msg_id: Number(t.msg_id), _title: o && o.ct === t.ct ? o._title : undefined }); }
  for (const f of r.files) S.files.set(Number(f.id), f);
  const M = S.M.get(cid) || { list: [], more: false, loaded: false };
  const set = new Set(M.list);
  if (mode === 'replace') { M.list = rows.map((m) => m.id); M.more = r.more; M.loaded = true; }
  else if (mode === 'older') { M.list = [...rows.map((m) => m.id).filter((id) => !set.has(id)), ...M.list]; M.more = r.more; }
  else { for (const m of rows) if (!set.has(m.id)) M.list.push(m.id); M.list.sort((a, b) => a - b); }
  const c = conv(cid); if (c) M.list = M.list.filter((id) => id > c.hidden_before);
  S.M.set(cid, M);
  return rows;
}
async function ensureMsgs(cid, bg = false) {
  const M = S.M.get(Number(cid));
  if (M?.loaded) return loadNew(cid, bg);
  const r = await capi('GET', `/chat/convs/${cid}/msgs`, undefined, bg);
  const rows = ingestMsgs(cid, r, 'replace');
  await decryptAll(rows); await Promise.all([...S.tasks.values()].filter((t) => t.conv_id === Number(cid)).map(decTask));
  render();
}
async function loadNew(cid, bg = false) {
  const M = S.M.get(Number(cid)); if (!M?.loaded) return;
  const last = M.list.length ? M.list[M.list.length - 1] : 0;
  const r = await capi('GET', `/chat/convs/${cid}/msgs?after=${last}`, undefined, bg);
  const rows = ingestMsgs(cid, r, 'append');
  await decryptAll(rows); await Promise.all(r.tasks.map((t) => decTask(S.tasks.get(Number(t.id)))));
  render();
}
async function loadSome(cid, ids, bg = true) {
  const M = S.M.get(Number(cid)); if (!M?.loaded) return;
  const r = await capi('GET', `/chat/convs/${cid}/some?ids=${ids.join(',')}`, undefined, bg);
  const rows = ingestMsgs(cid, r, 'append');
  await decryptAll(rows); await Promise.all(r.tasks.map((t) => decTask(S.tasks.get(Number(t.id)))));
  render();
}
async function loadOlder(cid) {
  const M = S.M.get(Number(cid)); if (!M?.list.length) return;
  const r = await capi('GET', `/chat/convs/${cid}/msgs?before=${M.list[0]}`);
  const rows = ingestMsgs(cid, r, 'older');
  await decryptAll(rows); keepScroll = true; render();
}
async function loadTasks() {
  const rows = await capi('GET', '/chat/tasks', undefined, true);
  S.myTasks = rows.map((t) => { const o = S.tasks.get(Number(t.id)); const n = { ...t, id: Number(t.id), conv_id: Number(t.conv_id), msg_id: Number(t.msg_id), _title: o && o.ct === t.ct ? o._title : undefined }; S.tasks.set(n.id, n); return n; });
  await Promise.all(S.myTasks.map(decTask));
  render();
}

// ---------- incoming (new messages since the last state) ----------
// v90: a chat counts as READ only when you are really in it:
//  - the Chat page with that chat open, Pub Club window in front; or
//  - a chat box (pop) on another page that you clicked into / are typing in.
// Just opening Pub Club, or a box that popped up by itself, keeps it unread (the tab shows "OBM (2)" + red dot).
function visibleConv(cid) {
  if (document.hidden || !document.hasFocus()) return false;
  if (S.ui.page && pageEl?.isConnected && S.ui.cur === cid && (!PHONE() || S.ui.view === 'chat')) return true;
  if (S.ui.page || PHONE() || !S.ui.pops.includes(cid) || S.ui.min[cid]) return false;
  const a = document.activeElement; return !!(a && a.closest?.(`.pop[data-cv="${cid}"]`));
}
function detectIncoming() {
  for (const c of S.convs.values()) {
    const prev = c._prevLast; if (prev === null || c.last_msg_id <= prev) continue;
    const m = S.msg.get(c.last_msg_id);
    if (m) tyStop(c.id, m.sender_id);
    if (S.M.get(c.id)?.loaded) loadNew(c.id, true).catch(() => {});
    if (!m || m.sender_id === S.me) continue;
    if (visibleConv(c.id)) { markRead(c); if (m.kind === 'buzz') { buzzFx(c.id, fxOf(m)); } continue; }
    if (m.kind === 'buzz') { onBuzz(c); continue; }
    if (m.kind === 'sys') continue;
    beep('msg');
    if (!S.ui.page && !PHONE() && S.priv) {
      if (!S.ui.pops.includes(c.id)) { S.ui.pops.push(c.id); if (S.ui.pops.length > MAXPOPS) S.ui.pops.shift(); S.ui.min[c.id] = true; }
    } else if (!(S.ui.page && S.ui.cur === c.id)) {
      ptoast(c.is_group ? `${nm(m.sender_id)} · ${c.name}` : nm(m.sender_id), txtOf(m), () => openConv(c.id));
    }
    localNotify(c, m);
  }
}
const fxOf = (m) => (m && m.kind === 'buzz' && /^fx:/.test(m.sticker || '') ? m.sticker.slice(3) : null);
const fxSay = (fx) => (FXI[fx] || FXI.buzz).say;
function onBuzz(c) {
  const m = S.msg.get(c.last_msg_id); const fx = fxOf(m);
  if (fx) { screenFx(fx); ptoast(nm(m?.sender_id), fxSay(fx), () => openConv(c.id)); render(); return; } // hearts / kiss: the whole screen, no chat window needed
  if (!S.priv) { beep('buzz'); ptoast(nm(m?.sender_id), 'đã BUZZ bạn!!!', () => openConv(c.id)); return; }
  if (!S.ui.page && !PHONE()) {
    if (!S.ui.pops.includes(c.id)) { S.ui.pops.push(c.id); if (S.ui.pops.length > MAXPOPS) S.ui.pops.shift(); }
    S.ui.min[c.id] = false; ensureMsgs(c.id, true).then(() => { setTimeout(() => buzzFx(c.id), 30); render(); });   // v90: popped up by itself = still unread
  } else { S.ui.page && S.ui.cur === c.id ? buzzFx(c.id) : (beep('buzz'), ptoast(nm(m?.sender_id), 'đã BUZZ bạn!!!', () => openConv(c.id))); }
  render();
}
// v70: BUZZ shakes harder and longer (the chat window + a little of the whole page)
function buzzFx(cid, fx) {
  if (fx) { screenFx(fx); return; }
  beep('buzz');
  requestAnimationFrame(() => {
    const els = [...document.querySelectorAll(`[data-cv="${cid}"]`)];
    for (const el of els) { el.classList.remove('pcshake'); void el.offsetWidth; el.classList.add('pcshake'); }
    const pg = document.getElementById('page'); const dk = document.getElementById('pcDock');
    for (const el of [pg, dk]) { if (!el) continue; el.classList.remove('pcshake2'); void el.offsetWidth; el.classList.add('pcshake2'); }
    setTimeout(() => { els.concat([pg, dk]).forEach((el) => el?.classList.remove('pcshake', 'pcshake2')); }, 1700);
  });
}
// v70: "Thả ngàn tim" = hearts fly up over the whole screen; "Chụt" = lipstick kisses stamped on the screen (like Yahoo)
const LIPS = (c1, c2) => `<svg viewBox="0 0 120 70" aria-hidden="true"><path d="M4 34 C18 14 34 6 46 10 C52 12 56 16 60 18 C64 16 68 12 74 10 C86 6 102 14 116 34 C100 38 84 40 60 40 C36 40 20 38 4 34Z" fill="${c1}"/><path d="M4 34 C20 38 36 40 60 40 C84 40 100 38 116 34 C104 54 84 66 60 66 C36 66 16 54 4 34Z" fill="${c2}"/><path d="M8 34 C30 39 90 39 112 34" stroke="#7a0016" stroke-width="2.4" fill="none" stroke-linecap="round" opacity=".55"/><path d="M36 50 C46 56 58 57 70 54" stroke="#fff" stroke-width="3" fill="none" stroke-linecap="round" opacity=".35"/><path d="M30 20 C36 16 42 15 46 16" stroke="#fff" stroke-width="2.4" fill="none" stroke-linecap="round" opacity=".35"/></svg>`;
// v73: every screen effect in one place (title / chat line / toast / notification text)
const FXI = {
  buzz: { ico: '<svg viewBox=\"0 0 24 24\" width=\"16\" height=\"16\" aria-hidden=\"true\"><path d=\"M13.6 1.8 4.6 13.4h6.1l-1.5 8.8 9.6-12.4h-6.3z\" fill=\"#ffd21f\" stroke=\"#a86a00\" stroke-width=\"1.3\" stroke-linejoin=\"round\"/></svg>', title: 'BUZZ! Rung cửa sổ chat của người kia', short: 'BUZZ!!!', line: 'đã BUZZ!!!', say: 'đã BUZZ bạn!!!' },
  heart: { ico: '❤️', title: 'Thả ngàn tim', short: '❤️ Thả ngàn tim!!!', line: 'đã thả ngàn tim ❤️❤️❤️', say: 'thả ngàn tim cho bạn ❤️' },
  kiss: { ico: '💋', title: 'Chụt! Hun màn hình', short: '💋 Chụt!!!', line: 'đã Chụt!!! 💋 hun màn hình', say: 'Chụt!!! 💋 hun màn hình bạn' },
  angry: { ico: '😡', title: 'I will kill you!!! (bực mình quá)', short: '😡 I WILL KILL YOU!!!', line: 'đang bực: I WILL KILL YOU!!! 😡🔥', say: '😡 I WILL KILL YOU!!! (bực mình quá)' },
  rain: { ico: '🌧️', title: 'Buồn muốn khóc, mưa rơi tõng tõng', short: '🌧️ Buồn muốn khóc…', line: 'buồn muốn khóc… mưa rơi tõng tõng 😭 có biết hong?', say: 'buồn muốn khóc… mưa rơi tõng tõng 😭 có biết hong?' },
};
const FXL = { buzz: 'BUZZ!!!', heart: 'Thả ngàn tim', kiss: 'Chụt! Hun màn hình', angry: 'I WILL KILL YOU!!!', rain: 'Buồn muốn khóc' };   // v75: names in the phone list
const fxMenu = (c) => (S.ui.menu === 'fx:' + c.id ? `<div class="menu fxmenu">${['buzz', 'heart', 'kiss', 'angry', 'rain'].map((k) => `<button class="${k === 'buzz' ? 'fxbz' : ''}" data-a="${k === 'buzz' ? 'buzz' : 'fx'}" data-fx="${k}" data-c="${c.id}"><span class="fi">${FXI[k].ico}</span>${FXL[k]}</button>`).join('')}</div>` : '');
const fxButtons = (c, cls) => ['buzz', 'heart', 'kiss', 'angry', 'rain'].map((k) => `<button class="${cls}${k === 'buzz' ? ' fxbz' : ''}" data-a="${k === 'buzz' ? 'buzz' : 'fx'}" data-fx="${k}" data-c="${c.id}" title="${FXI[k].title}">${FXI[k].ico}</button>`).join('');
let fxBusy = 0;
function screenFx(fx) {
  if (Date.now() - fxBusy < 1500) return; fxBusy = Date.now();
  const box = document.createElement('div'); box.className = 'pcfx'; document.body.appendChild(box);
  const R = (a, b) => a + Math.random() * (b - a);
  if (fx === 'heart') {
    beep('heart');
    const H = ['❤️', '💖', '💗', '💕', '❤️', '💓', '❤️', '💘'];
    const n = isPhone() ? 90 : 170; let html = '';
    for (let i = 0; i < n; i++) {
      html += `<span class="ht" style="left:${R(-2, 98).toFixed(1)}%;font-size:${R(16, 46).toFixed(0)}px;animation-delay:${R(0, 2.2).toFixed(2)}s;animation-duration:${R(2.4, 4.2).toFixed(2)}s;--dx:${R(-90, 90).toFixed(0)}px;--rt:${R(-40, 40).toFixed(0)}deg">${H[i % H.length]}</span>`;
    }
    html += '<div class="bigheart">❤️</div>';
    box.innerHTML = html;
    setTimeout(() => box.remove(), 6800);
  } else if (fx === 'angry') {
    // "I WILL KILL YOU!!!": red flash, the page shakes, angry faces pop up everywhere
    const A = ['😡', '🤬', '💢', '🔥', '😤', '🔪', '💢', '😡'];
    const n = isPhone() ? 26 : 44; let html = '<div class="redflash"></div>';
    for (let i = 0; i < n; i++) html += `<span class="ang" style="left:${R(2, 92).toFixed(1)}%;top:${R(4, 86).toFixed(1)}%;font-size:${R(28, 70).toFixed(0)}px;animation-delay:${R(0, 2.4).toFixed(2)}s;--rt:${R(-30, 30).toFixed(0)}deg">${A[i % A.length]}</span>`;
    html += '<div class="kill">I WILL KILL YOU!!!</div>';
    box.innerHTML = html;
    beep('angry'); setTimeout(() => beep('angry'), 900);
    for (const el of [document.getElementById('page'), document.getElementById('pcDock')]) { if (!el) continue; el.classList.remove('pcshake'); void el.offsetWidth; el.classList.add('pcshake'); setTimeout(() => el.classList.remove('pcshake'), 1600); }
    setTimeout(() => box.remove(), 5200);
  } else if (fx === 'rain') {
    // "buồn muốn khóc, mưa rơi tõng tõng có biết hong": gray sky, rain all over, a crying cloud, drops going "tõng"
    const n = isPhone() ? 70 : 140; let html = '<div class="gloomsky"></div>';
    for (let i = 0; i < n; i++) html += `<span class="rd" style="left:${R(-2, 100).toFixed(1)}%;animation-delay:${R(0, 3.5).toFixed(2)}s;animation-duration:${R(0.7, 1.3).toFixed(2)}s;height:${R(14, 30).toFixed(0)}px"></span>`;
    html += '<div class="sadcloud"><span class="cl">🌧️</span><span class="cry">😭</span></div><div class="saytext">Buồn muốn khóc…<br><small>mưa rơi tõng tõng 💧 có biết hong?</small></div>';
    box.innerHTML = html;
    for (let i = 0; i < 9; i++) setTimeout(() => beep('drop'), 200 + i * 480 + R(0, 200));
    setTimeout(() => box.remove(), 6500);
  } else {
    const spots = [[50, 46, 0, 2.3], [R(14, 30), R(18, 36), R(-25, -8), R(1.1, 1.5)], [R(68, 86), R(20, 40), R(8, 25), R(1.1, 1.5)], [R(18, 36), R(62, 80), R(-15, 15), R(1, 1.4)], [R(64, 84), R(60, 80), R(-20, 10), R(1, 1.4)]];
    box.innerHTML = spots.map(([x, y, r, sc], i) => `<div class="kiss" style="left:${x.toFixed(1)}%;top:${y.toFixed(1)}%;--r:${r.toFixed(0)}deg;--s:${sc.toFixed(2)};animation-delay:${i === 0 ? 0 : (0.45 + i * 0.28).toFixed(2)}s">${LIPS('#e0244a', '#c3123a')}</div>`).join('') + '<div class="chut">Chụt!!!</div>';
    spots.forEach((_, i) => setTimeout(() => beep('kiss'), i === 0 ? 0 : (450 + i * 280)));
    setTimeout(() => box.remove(), 5200);
  }
  box.addEventListener('click', () => box.remove());
}
// a local notification when the tab is hidden and Web Push is not on
async function localNotify(c, m) {
  // v48: also while you are on another page / another chat (not only when the tab is hidden). With Web Push on, the service worker shows it.
  if (S.set.notif || visibleConv(c.id) || !('Notification' in window) || Notification.permission !== 'granted') return;
  try {
    const reg = await navigator.serviceWorker?.getRegistration();
    const title = c.is_group ? `${nm(m.sender_id)} · ${c.name}` : nm(m.sender_id);
    const body = S.set.preview ? txtOf(m) : `Tin nhắn mới từ ${nm(m.sender_id)}`;
    if (reg) reg.showNotification(title, { body, tag: 'pc-' + c.id, icon: '/img/icon-192.png', data: { c: c.id } });
  } catch { /* ignore */ }
}
// ---------- v51: Online / Offline notices for everybody (same look as the Bạn bè list) ----------
// Waits 8 s before telling (a page reload / short network drop is not a real Offline), and only after the first 10 s.
const PRES = { ready: false, shown: new Map(), t: new Map() };
function presenceStart() { setTimeout(() => { PRES.ready = true; for (const p of S.people.values()) PRES.shown.set(Number(p.id), isOn(p.id)); }, 10000); }
function checkPresence() {
  if (!PRES.ready) return;
  for (const p of S.people.values()) {
    const u = Number(p.id); if (u === S.me) continue;
    const on = isOn(u);
    if (!PRES.shown.has(u)) { PRES.shown.set(u, on); continue; }
    if (PRES.shown.get(u) === on) { clearTimeout(PRES.t.get(u)); PRES.t.delete(u); continue; }
    if (PRES.t.has(u)) continue;
    PRES.t.set(u, setTimeout(() => {
      PRES.t.delete(u);
      const now = isOn(u); if (now === PRES.shown.get(u)) return;
      PRES.shown.set(u, now);
      if (P(u).active) presenceNotify(u, now);
    }, 8000));
  }
}
function presenceNotify(u, on) {
  if (isPhone()) return; // v63: phone = no Online / Offline alerts (only new messages)
  const body = on ? 'đã Online' : 'đã Offline';
  ptoast(nm(u), body, () => openPerson(u), faceSvg(on ? 'on' : 'off', 'lg', '', LOOK[on ? 'on' : 'off']));
  beep('msg');
  if (!document.hidden || !('Notification' in window) || Notification.permission !== 'granted') return;
  navigator.serviceWorker?.getRegistration().then((reg) => reg?.showNotification(nm(u), { body, tag: 'pc-st-' + u, icon: on ? '/img/face-on.png' : '/img/face-off.png', data: {} })).catch(() => {});
}
let readTimer = {};
// v79: also works when the page is not (yet) "controlled" by the service worker
function swSay(m) {
  try {
    const c = navigator.serviceWorker?.controller;
    if (c) c.postMessage(m); else navigator.serviceWorker?.ready.then((r) => r.active?.postMessage(m)).catch(() => {});
  } catch { /* no SW */ }
}
function markRead(c) {
  if (!c || !c.last_msg_id) return;
  swSay({ t: 'read', c: String(c.id) });   // v79: always: the Windows / phone notification of this chat goes away as soon as it is open
  if (c.unread) c.unread = 0;
  if (c.last_read_id >= c.last_msg_id) return;
  c.last_read_id = c.last_msg_id;
  clearTimeout(readTimer[c.id]);
  readTimer[c.id] = setTimeout(() => capi('POST', `/chat/convs/${c.id}/read`, { id: c.last_msg_id }, true).catch(() => {}), 400);
}

// ---------- sound ----------
let actx;
// v70: new-message sound is a thin, light "ting-ting" (high sine, soft, short fade) instead of the old fuller beep
const TONES = {
  msg: [[0, 1976, 'sine', 0.022, 0.16], [0.075, 2637, 'sine', 0.016, 0.22]],
  buzz: [[0, 180, 'square', 0.05, 0.09], [0.12, 180, 'square', 0.05, 0.09], [0.24, 180, 'square', 0.05, 0.09], [0.36, 150, 'square', 0.05, 0.09], [0.48, 180, 'square', 0.05, 0.09], [0.6, 130, 'square', 0.05, 0.12]],
  heart: [[0, 1047, 'sine', 0.03, 0.25], [0.1, 1319, 'sine', 0.028, 0.25], [0.2, 1568, 'sine', 0.026, 0.3], [0.32, 2093, 'sine', 0.022, 0.5]],
  angry: [[0, 110, 'sawtooth', 0.05, 0.18], [0.16, 98, 'sawtooth', 0.05, 0.18], [0.32, 82, 'sawtooth', 0.06, 0.35]],
};
function beep(kind) {
  if (!S.set.sound) return;
  try {
    actx ||= new (window.AudioContext || window.webkitAudioContext)();
    if (actx.state === 'suspended') actx.resume().catch(() => {});
    const now = actx.currentTime;
    if (kind === 'drop') {                                        // "tõng": a water drop (pitch jumps up then falls)
      const o = actx.createOscillator(); const g = actx.createGain();
      o.type = 'sine'; o.frequency.setValueAtTime(700, now); o.frequency.exponentialRampToValueAtTime(1500, now + 0.04); o.frequency.exponentialRampToValueAtTime(900, now + 0.16);
      g.gain.setValueAtTime(0.0001, now); g.gain.exponentialRampToValueAtTime(0.05, now + 0.01); g.gain.exponentialRampToValueAtTime(0.0001, now + 0.22);
      o.connect(g); g.connect(actx.destination); o.start(now); o.stop(now + 0.24);
      return;
    }
    if (kind === 'kiss') {                                        // "chụt": a short filtered pop that drops in pitch
      const o = actx.createOscillator(); const g = actx.createGain(); const f = actx.createBiquadFilter();
      o.type = 'sine'; o.frequency.setValueAtTime(1500, now); o.frequency.exponentialRampToValueAtTime(320, now + 0.09);
      f.type = 'bandpass'; f.frequency.value = 900; f.Q.value = 0.8;
      g.gain.setValueAtTime(0.0001, now); g.gain.exponentialRampToValueAtTime(0.18, now + 0.008); g.gain.exponentialRampToValueAtTime(0.0001, now + 0.12);
      o.connect(f); f.connect(g); g.connect(actx.destination); o.start(now); o.stop(now + 0.14);
      return;
    }
    for (const [t, fq, type, g0, len] of TONES[kind] || TONES.msg) {
      const o = actx.createOscillator(); const g = actx.createGain();
      o.type = type; o.frequency.value = fq; o.connect(g); g.connect(actx.destination);
      g.gain.setValueAtTime(0.0001, now + t); g.gain.exponentialRampToValueAtTime(g0, now + t + 0.006); g.gain.exponentialRampToValueAtTime(0.0001, now + t + len);
      o.start(now + t); o.stop(now + t + len + 0.02);
    }
  } catch { /* no audio */ }
}

// ================= Chat PIN flows =================
function pinBoxes(id) { return `<div class="pinrow" id="${id}">${Array.from({ length: 6 }, (_, i) => `<input type="password" inputmode="numeric" autocomplete="off" maxlength="1" data-pi="${i}">`).join('')}</div>`; }
function wirePins(row, onEnter) {
  const ins = [...row.querySelectorAll('input')];
  ins.forEach((x, i) => {
    x.oninput = () => { x.value = x.value.replace(/\D/g, '').slice(-1); if (x.value && ins[i + 1]) ins[i + 1].focus(); };
    x.onkeydown = (e) => { if (e.key === 'Backspace' && !x.value && ins[i - 1]) ins[i - 1].focus(); if (e.key === 'Enter') onEnter(); };
    x.onpaste = (e) => { const t = (e.clipboardData.getData('text') || '').replace(/\D/g, '').slice(0, 6); if (t.length) { e.preventDefault(); t.split('').forEach((ch, j) => { if (ins[j]) ins[j].value = ch; }); ins[Math.min(t.length, 5)].focus(); } };
  });
  return () => ins.map((x) => x.value).join('');
}
// generic PIN dialog. step(pin1, pin2) may throw to show an error. Resolves true when done, false on cancel.
function pinDialog({ title, html = '', twice = false, ok = 'OK', danger = false, forgot = false, step }) {
  return new Promise((resolve) => {
    modal(`<h3>${title}</h3>${html}${twice ? '<div class="pinlbl">Chat PIN mới (6 số)</div>' : ''}${pinBoxes('pin1')}${twice ? `<div class="pinlbl">Nhập lại</div>${pinBoxes('pin2')}` : ''}
      <div class="pinerr" id="perr"></div>${forgot ? '<div class="note" style="text-align:center">Sai 5 lần = khóa tạm. <a data-a="forgot">Quên Chat PIN?</a></div>' : ''}`,
    { ok, danger, wide: false, onClose: () => resolve(false), onOk: async () => {
      const a = get1(); const b = twice ? get2() : a;
      const err = modalEl.querySelector('#perr');
      if (!/^\d{6}$/.test(a)) { err.textContent = 'Cần đủ 6 số'; return false; }
      if (twice && a !== b) { err.textContent = 'Hai lần nhập không giống nhau'; return false; }
      if (twice && /^(\d)\1{5}$|^(012345|123456|234567|345678|456789|987654|654321)$/.test(a)) { err.textContent = 'PIN quá dễ đoán, chọn số khác'; return false; }
      err.textContent = 'Đang kiểm tra…';
      try { await step(a); resolve(true); return true; } catch (e) { err.textContent = e.message || 'Lỗi'; return false; }
    } });
    const okBtn = () => modalEl.querySelector('[data-ok]')?.click();
    const get1 = wirePins(modalEl.querySelector('#pin1'), okBtn);
    const get2 = twice ? wirePins(modalEl.querySelector('#pin2'), okBtn) : () => '';
    modalEl.querySelector('#pin1 input')?.focus();
  });
}
// v70: the Chat PIN is asked once a week (first login from Monday, LA time), never at every login
function weekKey() {
  const d = new Date(new Date().toLocaleString('en-US', { timeZone: 'America/Los_Angeles' }));
  d.setDate(d.getDate() - ((d.getDay() + 6) % 7));               // back to Monday
  return `${d.getFullYear()}-${d.getMonth() + 1}-${d.getDate()}`;
}
async function saveDeviceKey(priv, pub) {
  const k = await K.lockIn(priv);
  await K.kvSet('me:' + S.me, { priv: k, pub, wk: weekKey() });
  S.priv = k; S.pub = pub; S._weekly = false;
}
async function setupFlow() {
  const ok = await pinDialog({
    title: 'Tạo Chat PIN', twice: true, ok: 'Tạo',
    html: '<p style="margin:0">Lần đầu dùng Chat: tạo <b>Chat PIN 6 số</b>. Dùng để đọc lại tin cũ trên máy mới / điện thoại mới và để "Xóa tất cả tin nhắn". <b>Quên PIN = mất lịch sử chat</b>, kể cả admin cũng không lấy lại được.</p>',
    step: async (pin) => {
      const salt = K.toB64(K.rnd(16)); const bits = await K.pinBits(pin, salt); const auth = await K.pinProof(bits);
      const { kp, pub } = await K.newKeyPair();
      const r = await capi('POST', '/chat/key/setup', { pubkey: pub, salt, auth });
      await capi('PUT', '/chat/key/wrapped', { wrapped: await K.wrapPriv(kp.privateKey, bits, r.w) });
      await saveDeviceKey(kp.privateKey, pub);
      S.boot.key = { has: true, salt, pub };
    },
  });
  if (!ok) return false;
  await privacyModal(true);
  return true;
}
async function unlockFlow() {
  const ks = await capi('GET', '/chat/key'); S.boot.key = ks;
  if (!ks.has) return setupFlow();
  let forgot = false;
  const ok = await pinDialog({
    title: S._weekly ? 'Chat PIN đầu tuần' : 'Máy mới: nhập Chat PIN', forgot: true, ok: 'Mở khóa',
    html: `<p style="margin:0">${S._weekly ? 'Tuần mới: nhập Chat PIN 1 lần. Cả tuần này đăng xuất / đăng nhập lại trên máy này sẽ không hỏi nữa.' : 'Lần đầu bạn mở Chat trên máy / trình duyệt này. Nhập Chat PIN để mở khóa tin nhắn. Sau đó mỗi tuần chỉ hỏi 1 lần (lần đăng nhập đầu tiên từ thứ Hai).'}</p>${ks.locked_until ? '<div class="warnbox" style="margin-top:8px">Chat đang bị khóa tạm vì sai PIN nhiều lần.</div>' : ''}`,
    step: async (pin) => {
      const bits = await K.pinBits(pin, ks.salt); const auth = await K.pinProof(bits);
      const r = await capi('POST', '/chat/key/unlock', { auth });
      const priv = await K.unwrapPriv(r.wrapped, bits, r.w, true);
      await saveDeviceKey(priv, r.pubkey);
    },
  }).then((v) => v, () => false);
  if (S._forgot) { S._forgot = false; forgot = true; }
  if (forgot) return forgotFlow();
  return !!ok;
}
async function forgotFlow() {
  const go = await confirmModal('Quên Chat PIN', '<div class="warnbox">Không ai lấy lại được Chat PIN, <b>kể cả admin</b>. Tạo PIN mới = chìa khóa mới: <b>toàn bộ tin nhắn cũ của bạn sẽ không đọc được nữa</b> (người khác vẫn đọc được phía họ).</div>', 'Tạo PIN mới', true);
  if (!go) return false;
  const ok = await pinDialog({
    title: 'Chat PIN mới', twice: true, ok: 'Tạo', danger: true,
    step: async (pin) => {
      const salt = K.toB64(K.rnd(16)); const bits = await K.pinBits(pin, salt); const auth = await K.pinProof(bits);
      const { kp, pub } = await K.newKeyPair();
      const r = await capi('POST', '/chat/key/reset', { pubkey: pub, salt, auth });
      await capi('PUT', '/chat/key/wrapped', { wrapped: await K.wrapPriv(kp.privateKey, bits, r.w) });
      await K.kvClearPrefix(`ck:${S.me}:`); S.ck.clear(); S.keysW.clear(); S.dec.clear();
      await saveDeviceKey(kp.privateKey, pub);
      S.boot.key = { has: true, salt, pub };
    },
  });
  if (!ok) return false;
  await loadState();
  return true;
}
async function changePinFlow() {
  const ks = await capi('GET', '/chat/key');
  let old = null;
  const ok1 = await pinDialog({
    title: 'Đổi Chat PIN', html: '<p style="margin:0">Nhập Chat PIN hiện tại.</p>', ok: 'Tiếp',
    step: async (pin) => {
      const bits = await K.pinBits(pin, ks.salt); const auth = await K.pinProof(bits);
      const r = await capi('POST', '/chat/key/unlock', { auth });
      old = { auth, w: r.w, priv: await K.unwrapPriv(r.wrapped, bits, r.w, true) };
    },
  });
  if (!ok1) return;
  const ok2 = await pinDialog({
    title: 'Chat PIN mới', twice: true, ok: 'Lưu',
    step: async (pin) => {
      const salt = K.toB64(K.rnd(16)); const bits = await K.pinBits(pin, salt); const nauth = await K.pinProof(bits);
      await capi('POST', '/chat/key/repin', { auth: old.auth, salt, new_auth: nauth, wrapped: await K.wrapPriv(old.priv, bits, old.w) });
      S.boot.key.salt = salt;
    },
  });
  if (ok2) ptoast('Chat PIN', 'Đã đổi Chat PIN');
}
// asks the Chat PIN, returns the proof (the server checks it)
async function askPinProof(title, html) {
  const ks = await capi('GET', '/chat/key');
  let proof = null;
  const ok = await pinDialog({ title, html, ok: 'OK', danger: true, step: async (pin) => { proof = await K.pinProof(await K.pinBits(pin, ks.salt)); } });
  return ok ? proof : null;
}
// unlock the keys on this device when needed (only the first time on a new device / browser)
let gating = null;
// v75: right after login, every chat with unread messages opens up (PC: chat windows, up to 3 + the list; phone / Chat page: the Unread list)
function showUnread() {
  if (S._unreadShown || !S.priv || !S.started) return;
  S._unreadShown = true;
  const list = S.order.map(conv).filter((c) => c && c.unread > 0);
  if (!list.length) return;
  const tot = list.reduce((a, c) => a + c.unread, 0);
  if (S.ui.page || PHONE()) {
    S.ui.ltab = 'chats'; S.ui.filter = 'unread';
    if (!S.ui.page) ptoast('Chat', `Bạn có ${tot} tin chưa đọc (${list.length} chat) - bấm để xem`, () => { location.hash = '#/chat'; });
    render(); return;
  }
  for (const c of list.slice(0, MAXPOPS).reverse()) {
    if (!S.ui.pops.includes(c.id)) { S.ui.pops.push(c.id); if (S.ui.pops.length > MAXPOPS) S.ui.pops.shift(); }
    S.ui.min[c.id] = false;
    ensureMsgs(c.id, true).then(() => render()).catch(() => {});   // v90: opened by itself = still unread until you click in it
  }
  if (list.length > MAXPOPS) { S.ui.dockOpen = true; S.ui.ltab = 'chats'; S.ui.filter = 'unread'; }   // the rest wait in the list (Chats · Unread)
  render();
}
export async function needKeys() {
  if (S.priv) return true;
  await start();                                                  // v70: wait for the key on this device (no PIN right after login)
  if (S.priv) return true;
  if (!S.boot?.pepper_ok) { ptoast('Chat chưa cài xong', 'Admin cần thêm CHAT_PEPPER trên Netlify (addendum v45).'); return false; }
  if (gating) return gating;
  gating = (S.boot.key?.has ? unlockFlow() : setupFlow()).catch((e) => { ptoast('Chat', e.message); return false; }).finally(() => { gating = null; });
  const ok = await gating;
  if (ok) { S.dec.clear(); for (const M of S.M.values()) M.loaded = false; await loadState(); loadTasks().catch(() => {}); setTimeout(askNotif, 800); showUnread(); }
  render();
  return ok;
}

// ================= modals / toasts =================
function modal(html, { ok = 'OK', cancel = 'Cancel', danger = false, wide = false, onOk = null, onClose = null, noCancel = false } = {}) {
  modalEl.innerHTML = `<div class="ovl"><div class="pm ${wide ? 'wide' : ''}">${html}<div class="btns">${onOk && !noCancel ? `<button class="cancel" data-x>${esc(cancel)}</button>` : ''}<button class="send ${danger ? 'danger' : ''}" data-ok>${esc(onOk ? ok : (ok === 'OK' ? 'Đóng' : ok))}</button></div></div></div>`;
  const box = modalEl.firstElementChild;
  const close = () => { box.remove(); }; // only this modal (a newer one may already be open)
  box.querySelector('[data-x]')?.addEventListener('click', () => { close(); onClose?.(); });
  const okB = box.querySelector('[data-ok]');
  okB.onclick = async () => {
    if (!onOk) { close(); onClose?.(); return; }
    okB.disabled = true;
    try { const r = await onOk(); if (r !== false) close(); } catch (e) { const er = modalEl.querySelector('.err,#perr'); if (er) er.textContent = e.message; else ptoast('Lỗi', e.message); } finally { okB.disabled = false; }
  };
  setTimeout(() => modalEl.querySelector('input[type=text],textarea,select')?.focus(), 30);
  return close;
}
function confirmModal(title, html, ok = 'OK', danger = false) {
  return new Promise((res) => modal(`<h3 ${danger ? 'style="color:#b52b27"' : ''}>${title}</h3>${html}`, { ok, danger, onOk: () => { res(true); }, onClose: () => res(false) }));
}
const isPhone = () => /iPhone|iPod|Android.*Mobile|Mobile/i.test(navigator.userAgent) || window.matchMedia('(max-width: 760px)').matches;
let toastT;
function ptoast(title, body, onClick, icon = '') {
  toastEl.innerHTML = `<div class="ptoast">${icon}<div><b>${esc(title || '')}</b>${esc(body || '')}</div></div>`;
  toastEl.firstChild.onclick = () => { toastEl.innerHTML = ''; onClick?.(); };
  clearTimeout(toastT); toastT = setTimeout(() => { toastEl.innerHTML = ''; }, isPhone() ? 3500 : 5000);
}
function privacyModal(first) {
  return new Promise((res) => {
    modal(`<h3>${I.lock.replace('<svg', '<svg style="width:15px;height:15px;vertical-align:-2px"')} Quyền riêng tư của Chat</h3>
    <ul>
    <li><b>Mã hóa đầu-cuối:</b> tin nhắn, hình, file, task, reminder mã hóa trên máy trước khi gửi; server, Supabase, backup, export database chỉ có dữ liệu đã mã hóa.</li>
    <li><b>Chỉ người trong cuộc chat đọc được;</b> admin cũng không; không có chức năng "xem chat của nhân viên".</li>
    <li><b>Chat PIN</b> dùng để đọc lại tin cũ trên máy mới / điện thoại mới, và để "Xóa tất cả tin nhắn".</li>
    <li><b>Quên Chat PIN thì lịch sử chat không thể khôi phục, kể cả admin.</b></li>
    <li><b>Thu hồi:</b> chỉ tin của mình, trong 24 giờ; mọi người thấy "Message recalled", hình/file bị xóa khỏi server.</li>
    <li><b>Hình / file:</b> giữ 30 ngày, sau đó tự xóa khỏi server (tin nhắn vẫn còn).</li>
    <li><b>"Xóa tất cả tin nhắn"</b> chỉ xóa phía bạn; người khác vẫn thấy.</li>
    </ul>`,
    { ok: first ? 'Tôi đã hiểu' : 'Đóng', wide: true, onOk: first ? () => res(true) : null, noCancel: true, onClose: () => res(true) });
  });
}

// ================= rendering =================
let rq = false; let keepScroll = false;
export function render() { if (rq) return; rq = true; requestAnimationFrame(() => { rq = false; try { doRender(); } catch (e) { console.error(e); } }); }
// v83: the "..." menu of a message (Nhắc tôi / Add task / Thu hồi) must stay INSIDE the chat box
// (in the small chat windows it went past the edge and was cut off)
function fitMenus() {
  document.querySelectorAll('.pc .mmenu').forEach((mn) => {
    const box = mn.closest('.msgs') || mn.closest('.pop') || document.body; mn.style.transform = '';
    const b = box.getBoundingClientRect(); const r = mn.getBoundingClientRect(); let dx = 0;
    if (r.right > b.right - 6) dx = b.right - 6 - r.right;
    if (r.left + dx < b.left + 6) dx = b.left + 6 - r.left;
    if (dx) mn.style.transform = `translateX(${Math.round(dx)}px)`;
  });
}
// v91: phone Notes / To-Do / Reminders views keep their own element so a re-render does not wipe what is being typed
const PX = {};
function mountPx() {
  const h = document.getElementById('pxHost'); if (!h) return; const k = h.dataset.px;
  if (!PX[k]) { PX[k] = document.createElement('div'); if (k === 'notes') notesTab(PX[k], { app: true }); else if (k === 'todo') todosTab(PX[k], { app: true }); }
  if (k === 'rem') { PX.rem = PX.rem || document.createElement('div'); if (PX.remFresh !== S.ui.remStamp) { PX.remFresh = S.ui.remStamp; PX.rem.innerHTML = '<div class="faint">…</div>'; remHtml().then((x) => { PX.rem.innerHTML = x; }); } h.appendChild(PX.rem); return; }
  h.appendChild(PX[k]);
}
function doRender() {
  if (!S.started || !state.user) return;
  // remember scroll + focus
  const sc = {}; document.querySelectorAll('.pc [data-sc]').forEach((el) => { sc[el.dataset.sc] = { top: el.scrollTop, bottom: el.scrollHeight - el.scrollTop - el.clientHeight < 40, h: el.scrollHeight }; });
  const ae = document.activeElement; const keep = ae?.dataset?.keep; const sel = keep && 'selectionStart' in ae ? [ae.selectionStart, ae.selectionEnd] : null;
  renderNav(); renderAnn(); renderDock(); renderPage(); mountPx(); renderRemind(); if (FIND.on) findApply(false);
  document.querySelectorAll('.pc [data-sc]').forEach((el) => {
    const o = sc[el.dataset.sc];
    if (el.dataset.sc.startsWith('m:')) {
      const hl = S.ui.hl && el.querySelector(`#m-${el.dataset.sc.split(':')[1]}-${S.ui.hl}`);
      // v77: jump to the quoted (original) message and STAY there (before, the next redraw / a loading photo pulled it back to the bottom)
      if (hl) {
        if (S.ui.hlDone !== S.ui.hl + el.dataset.sc) { el.scrollTop += hl.getBoundingClientRect().top - el.getBoundingClientRect().top - (el.clientHeight - hl.offsetHeight) / 2; S.ui.hlDone = S.ui.hl + el.dataset.sc; }
        else if (o) el.scrollTop = o.top;
        S.stick[el.dataset.sc] = false; return;
      }
      if (!o || o.bottom || S.stick[el.dataset.sc] !== false || S.forceBottom === el.dataset.sc.split(':')[2]) el.scrollTop = el.scrollHeight;
      else if (keepScroll) el.scrollTop = el.scrollHeight - o.h + o.top;
      else el.scrollTop = o.top;
    } else if (o) el.scrollTop = o.top;
  });
  keepScroll = false; S.forceBottom = null;
  fitMenus();
  if (S.actKey) { const el = document.getElementById(S.actKey); if (el) { el.classList.add('act'); actM = el; flipAct(el); } } // keep the bar after a redraw
  if (keep) { const el = document.querySelector(`[data-keep="${CSS.escape(keep)}"]`); if (el) { el.focus(); if (sel) try { el.setSelectionRange(sel[0], sel[1]); } catch { /* */ } } }
  document.querySelectorAll('.pc textarea[data-ta]').forEach(grow);
  state.chatUnreadNames = (S.order || []).map(conv).filter((c) => c && c.unread).map((c) => cTitle(c)).filter(Boolean);
  state.chatUnread = unreadTot(); applyTitle();
}
let navSig = '';
function renderNav() {
  const n = unreadTot();
  // v84: Home shows how many unread + who sent them
  const names = (S.order || []).map(conv).filter((c) => c && c.unread).map((c) => cTitle(c)).filter(Boolean);
  const sig = n + '|' + names.join(',');
  if (sig !== navSig) { navSig = sig; state.chatUnread = n; state.chatUnreadNames = names; window.dispatchEvent(new CustomEvent('pb:chatn')); }
  document.querySelectorAll('[data-chatn]').forEach((b) => { b.textContent = n || ''; b.classList.toggle('hidden', !n); });   // v81: phone bar
  const el = document.getElementById('chatCount'); if (!el) return;
  el.textContent = n || ''; el.classList.toggle('hidden', !n);
}
function renderAnn() {
  const bar = document.getElementById('annBar'); if (!bar) return;
  const a = S.anns.find((x) => !x.mine);
  if (!a) { bar.innerHTML = ''; return; }
  const m = S.msg.get(a.msg_id); const d = m && S.dec.get(m.id);
  const text = d && d.t ? inlineFmt(plainFmt(d.t).replace(/\n+/g, ' ')) : '<i>Thông báo mới trong Chat (mở Chat để đọc)</i>';
  bar.innerHTML = `<div class="ann pc"><span class="atag">Team</span><span class="txt"><b>${esc(nm(a.created_by))}:</b> ${text}</span><span class="faint" style="font-size:12px;white-space:nowrap">Seen ${a.seen}/${a.total}</span><button data-a="annok" data-id="${a.id}">Got it</button></div>`;
}

// ---------- list (Bạn bè / Chats) ----------

// ---------- v91: Ảnh / Files / Link of this chat (from the messages already loaded on this device) ----------
function mediaHtml(c) {
  const list = (S.M.get(c.id)?.list || []).filter((m) => !m.recalled_at);
  const k = S.ui.mtab || 'img';
  const imgs = list.filter((m) => m.kind === 'image'), files = list.filter((m) => m.kind === 'file');
  const links = []; for (const m of list) { if (m.kind !== 'text') continue; const t = (S.dec.get(m.id) || {}).t || ''; for (const u of t.match(/https?:\/\/[^\s<>"]+/g) || []) links.push({ u, m }); }
  const tab = (id, l, n) => `<button class="chip ${k === id ? 'on' : ''}" data-a="mtab" data-v="${id}">${l} (${n})</button>`;
  let body;
  if (k === 'img') body = `<div class="pvgrid">${imgs.slice().reverse().map((m) => { const d = S.dec.get(m.id) || {}; return `<a data-a="img" data-m="${m.id}">${d.th ? `<img src="${esc(d.th)}" alt="">` : '<div class="ph">🔒</div>'}</a>`; }).join('') || '<div class="faint">Chưa có ảnh</div>'}</div>`;
  else if (k === 'file') body = files.slice().reverse().map((m) => { const d = S.dec.get(m.id) || {}; const gone = S.files.get(m.file_id)?.gone; return `<div class="mem"><div><div>${esc(d.n || 'File')}</div><small>${fmtSize(d.s)} · ${fmtDate(String(m.created_at).slice(0, 10)).slice(0, 5)} · ${gone ? 'đã xóa' : `<a data-a="dl" data-m="${m.id}">Download</a>`}</small></div></div>`; }).join('') || '<div class="faint">Chưa có file</div>';
  else body = links.slice().reverse().map(({ u, m }) => `<div class="mem"><div><a href="${esc(u)}" target="_blank" rel="noopener noreferrer">${esc(u.length > 52 ? u.slice(0, 50) + '…' : u)}</a><small>${esc(nm(m.sender_id))} · ${fmtDate(String(m.created_at).slice(0, 10)).slice(0, 5)}</small></div></div>`).join('') || '<div class="faint">Chưa có link</div>';
  return `<div class="lrow" style="margin-bottom:8px">${tab('img', 'Ảnh', imgs.length)}${tab('file', 'Files', files.length)}${tab('link', 'Link', links.length)}</div>${body}`;
}
async function remHtml() {
  let r; try { r = await capi('GET', '/reminders?range=week'); } catch { return '<div class="faint" style="padding:14px">Không tải được</div>'; }
  const today = todayISO();
  let tds = []; try { tds = ((await capi('GET', '/chat/todos')).items || []).filter((t) => !t.done && t.due && String(t.due).slice(0, 10) <= addDays(7)); } catch { /* todo list optional */ }
  const items = [
    ...tds.map((t) => ({ d: String(t.due).slice(0, 10), t: t.text, no: 'To-Do', n: '', todo: true })),
    ...(r.rows || []).map((x) => ({ d: String(x.remind_on).slice(0, 10), t: [x.first_name, x.last_name].filter(Boolean).join(' ') || '#' + x.client_no, no: x.client_no ? '#' + x.client_no : '', n: x.text || '', href: `/#/client/${x.client_id}` })),
    ...(r.rec || []).map((x) => ({ d: String(x.remind_on).slice(0, 10), t: x.who || x.src || 'Note', no: x.src || '', n: x.body || '', href: '/#/reminders' })),
    ...((S.priv && S.myRems) || []).filter((x) => x.remind_on <= addDays(7)).map((x) => ({ d: x.remind_on, t: [x.first_name, x.last_name].filter(Boolean).join(' ') || 'Chat', no: x.client_no ? '#' + x.client_no : 'Chat', n: x._d?.t || '', href: x.client_id ? `/#/client/${x.client_id}` : '/#/reminders' })),
  ].sort((a, b) => a.d.localeCompare(b.d));
  const grp = [['Quá hạn', 'red', (x) => x.d < today], ['Hôm nay', '', (x) => x.d === today], ['Sắp tới', '', (x) => x.d > today]];
  const row = (x) => x.todo ? `<div class="ri td ${x.d < today ? 'od' : ''}" data-a="${PHONE() ? 'ptodo' : 'rail'}" data-v="todo" style="cursor:pointer"><span class="rdot"></span><div><b>${esc(x.t)}</b><small><span class="cs">To-Do</span> · ${esc(fmtDate(x.d).slice(0, 5))}</small></div><span class="go">Mở ›</span></div>` : `<a class="ri ${x.d < today ? 'od' : ''}" href="${esc(x.href)}" target="_blank" rel="noopener"><span class="rdot"></span><div><b>${esc(x.t)}</b><small>${x.no ? `<span class="cs">${esc(x.no)}</span> · ` : ''}${esc(fmtDate(x.d).slice(0, 5))}${x.n ? ' · ' + esc(x.n.length > 80 ? x.n.slice(0, 78) + '…' : x.n) : ''}</small></div><span class="go">Mở PB ↗</span></a>`;
  const body = grp.map(([n, c, f]) => { const L = items.filter(f); return L.length ? `<div class="sec ${c}">${n} · ${L.length}</div>${L.map(row).join('')}` : ''; }).join('');
  return body || '<div class="faint" style="padding:16px">Không có reminder trong 7 ngày tới</div>';
}

function myCard() {
  const p = P(S.me); const st = S.stDraft ?? p.status ?? '';
  return `<div class="mycard">${window.PB_CHAT_APP ? `<span class="mtile">${pic(S.me, 's48')}${face(S.me, 'tbadge')}</span>` : pic(S.me, 's48')}<div style="flex:1;min-width:0"><div class="who">${window.PB_CHAT_APP ? '' : face(S.me)} <span class="nm">${esc(nm(S.me))}</span>${bdg(S.me)}<select data-ch="busy" title="Trạng thái">${[['on', 'Online'], ['busy', 'Busy'], ...(state.user.role === 'backoffice' ? [['off', 'Offline']] : [])].map(([k, l]) => `<option value="${k}" ${(p.away ? 'off' : S.busy ? 'busy' : 'on') === k ? 'selected' : ''}>${l}</option>`).join('')}</select></div>
    <input class="stmsg" data-keep="st" data-ch="status" value="${esc(st)}" placeholder="Viết status…" maxlength="70"></div></div>`;
}
function lastOf(c) { return c.last_msg_id > c.hidden_before ? S.msg.get(c.last_msg_id) : null; }
function convRow(c, dock) {
  const l = lastOf(c);
  const w = !l || ['sys', 'buzz'].includes(l.kind) ? '' : l.sender_id === S.me ? 'You: ' : c.is_group ? nm(l.sender_id) + ': ' : '';
  const u = other(c);
  return `<div class="conv ${!dock && c.id === S.ui.cur && S.ui.page ? 'on' : ''} ${c.unread ? 'unread' : ''} ${frozen(c) ? 'inact' : ''}" data-a="open" data-c="${c.id}">${c.is_group ? gface(c, 'lg') : face(u, 'lg')}<div class="cmid"><div class="cname"><span>${esc(cTitle(c))}${c.is_group ? '' : bdg(u)}${frozen(c) ? ' <span class="tagc off">inactive</span>' : ''}</span><span class="t">${listTime(c.last_at)}</span></div><div class="clast"><span class="txt">${l ? esc(w + txtOf(l)) : '<i>Chưa có tin nhắn</i>'}</span>${c.unread ? `<span class="ub">${c.unread}</span>` : ''}</div></div></div>`;
}
// Bạn bè: Online, then Groups, then Offline (Yahoo style). A small red dot = unread messages from them / in that group.
function buddyList() {
  const ppl = [...S.people.values()].filter((p) => p.id !== S.me);
  const act = ppl.filter((p) => p.active); const ina = ppl.filter((p) => !p.active);
  const byNm = (a, b) => nm(a.id).localeCompare(nm(b.id), 'vi');
  const on = act.filter((p) => isOn(p.id)).sort(byNm); const off = act.filter((p) => !isOn(p.id)).sort(byNm);
  const dm = new Map(); for (const c of S.convs.values()) if (!c.is_group) dm.set(other(c), c);
  const dot = (n) => (n ? `<span class="ub" title="${n} tin chưa đọc">${n}</span>` : '');
  // v79: one short line per person (name · status · red number of unread messages) = more people fit
  const row = (p) => { const n = dm.get(p.id)?.unread || 0; return `<div class="conv bud ${p.active ? '' : 'inact'} ${n ? 'unread' : ''}" data-a="person" data-u="${p.id}">${face(p.id)}<span class="bn">${esc(nm(p.id))}${bdg(p.id)}${p.active ? '' : ' <span class="tagc off">inactive</span>'}</span><span class="bst">${esc(p.status || '')}</span>${dot(n)}</div>`; };
  const groups = S.order.map(conv).filter((c) => c && c.is_group).sort((a, b) => a.name.localeCompare(b.name, 'vi'));
  const grow = (c) => { const on2 = memberIds(c.id).filter((u) => u !== S.me && isOn(u)).length; return `<div class="conv bud ${c.unread ? 'unread' : ''}" data-a="open" data-c="${c.id}">${gface(c)}<span class="bn">${esc(c.name)}</span><span class="bst">${memberIds(c.id).length} · ${on2} online</span>${dot(c.unread)}</div>`; };
  const A = !!window.PB_CHAT_APP; const gl = (en, vi, n) => (A ? `${vi} · ${n}` : `${en} (${n})`);
  return `<div class="grp-h">${gl('Online', 'Online', on.length)}</div>${on.map(row).join('')}${groups.length ? `<div class="grp-h">${gl('Groups', 'Nhóm', groups.length)}</div>${groups.map(grow).join('')}` : ''}<div class="grp-h">${gl('Offline', 'Offline', off.length)}</div>${off.map(row).join('')}${ina.length ? `<div class="grp-h">Inactive (${ina.length})</div>${ina.map(row).join('')}` : ''}`;
}
function searchResults() {
  const q = S.ui.q.trim().toLowerCase(); const res = [];
  if (!S.fullLoaded) return '<div class="grp-h">Đang tải và giải mã trên máy này…</div>';
  for (const c of S.convs.values()) {
    const M = S.M.get(c.id); if (!M) continue;
    for (const id of M.list) { const m = S.msg.get(id); if (!m || m.recalled_at || ['sys', 'buzz'].includes(m.kind)) continue; const t = txtOf(m); if (t.toLowerCase().includes(q)) res.push([c, m, t]); }
  }
  res.sort((a, b) => b[1].id - a[1].id);
  const hi = (s) => esc(s).replace(new RegExp('(' + esc(S.ui.q.trim()).replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + ')', 'gi'), '<mark>$1</mark>');
  return `<div class="grp-h">${res.length} kết quả · tìm trên máy này</div>` + res.slice(0, 200).map(([c, m, t]) => `<div class="sres" data-a="open" data-c="${c.id}" data-m="${m.id}"><span class="w">${esc(cTitle(c))}</span> · ${esc(m.sender_id === S.me ? 'Bạn' : nm(m.sender_id))} · <span class="faint">${dayLabel(m.created_at)} ${tm(m.created_at)}</span><div>${hi(t)}</div></div>`).join('');
}
function leftList(dock) {
  if (!dock && S.ui.q.trim().length > 1) return searchResults();
  if (S.ui.ltab === 'friends') return buddyList();
  const list = S.order.map(conv).filter((c) => c && (dock || S.ui.filter === 'all' || (S.ui.filter === 'unread' && c.unread) || (S.ui.filter === 'groups' && c.is_group)));
  return list.length ? list.map((c) => convRow(c, dock)).join('') : '<div class="empty2">Chưa có chat nào</div>';
}
function ltabs() {
  if (window.PB_CHAT_APP) {   // v92: as the mockup - Bạn bè | Chats (red count) + icons: new group, my tasks, settings
    const sv = (d) => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">${d}</svg>`;
    const u = unreadTot();
    return `<div class="lrow ltab2"><button class="chip ${S.ui.ltab === 'friends' ? 'on' : ''}" data-a="ltab" data-v="friends">Bạn bè</button><button class="chip ${S.ui.ltab === 'chats' ? 'on' : ''}" data-a="ltab" data-v="chats">Chats${u ? ` <span class="ub">${u}</span>` : ''}</button><span class="sp"></span><button class="chip grp" data-a="newgroup" title="Tạo group mới">＋ Group</button><button class="ibtn tb" data-a="ptasks" title="My open tasks">${sv('<rect x="4" y="4" width="16" height="16" rx="3.5"/><path d="m8.5 12 2.5 2.5 4.5-5"/>')}</button><button class="ibtn tb" data-a="settings" title="Settings">${sv('<circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z"/>')}</button></div>`;
  }
  return `<div class="lrow"><button class="chip ${S.ui.ltab === 'friends' ? 'on' : ''}" data-a="ltab" data-v="friends">Bạn bè</button><button class="chip ${S.ui.ltab === 'chats' ? 'on' : ''}" data-a="ltab" data-v="chats">Chats</button><button class="chip" data-a="newgroup" style="color:var(--link);margin-left:auto">+ Group</button></div>`;
}

// ---------- one conversation ----------
const linkTok = /#(\d{3,8})\b|(?<![\w#&-])([A-Za-z0-9][A-Za-z0-9-]{4,24}[A-Za-z0-9])(?![\w-])/g;
const bareOk = (t) => /\d/.test(t) && !/^\d{1,5}$/.test(t) && t.length >= 6;
function tokensOf(text) { const out = []; String(text || '').replace(linkTok, (m, a, b) => { if (a) out.push('#' + a); else if (b && bareOk(b)) out.push(b); return m; }); return out; }
let lookT = null;
function queueLookups(rows) {
  if (state.user?.role === 'chat') return;   // v79: Chat-only accounts do not look up client numbers / IDs
  const want = new Set();
  for (const m of rows) { const d = S.dec.get(m.id); if (!d || !d.t) continue; for (const t of tokensOf(d.t)) if (!S.lookups.has(t)) want.add(t); }
  for (const t of want) S.lookups.set(t, undefined);
  if (!want.size) return;
  S._lk = [...(S._lk || []), ...want];
  clearTimeout(lookT);
  lookT = setTimeout(async () => {
    const ns = S._lk.splice(0, 40);
    try { const r = await capi('POST', '/chat/lookup', { ns }, true); for (const t of ns) S.lookups.set(t, r[t] || null); render(); } catch { for (const t of ns) S.lookups.delete(t); }
    if (S._lk.length) queueLookups([]);
  }, 150);
}
function linkify(text) {
  return esc(text).replace(linkTok, (m, a, b) => {
    const tok = a ? '#' + a : b; const r = S.lookups.get(tok);
    if (!r) return m;
    const cls = r.t === 'client' && !r.k ? 'lk' : 'lk pol';
    return `<a class="${cls}" data-a="link" data-tok="${esc(tok)}" title="${esc(r.k || (r.t === 'folder' ? 'Medicare folder' : 'Open client'))}">${esc(m)} <small>${esc(r.name || '')}</small></a>`;
  });
}
// v45b: basic text formatting: **bold**, _italic_, ~~strike~~, "- " bullets, "1. " numbered lines
function inlineFmt(t) {
  const parts = splitEmo(t); const emos = [];
  const raw = parts.map((p) => { if (p.t === 'text') return p.v; emos.push(p); return String.fromCharCode(0xE000 + emos.length - 1); }).join('');
  return fmtInline(raw).replace(/[\uE000-\uE0FF]/g, (ch) => { const p = emos[ch.charCodeAt(0) - 0xE000]; return p ? `<span class="emo" title="${esc(p.name)}  ${esc(p.code)}">${emoSvg(p.v)}</span>` : ''; });
}
function fmtInline(t) {
  return linkify(t)
    .replace(/\*\*(?=\S)([^*\n]*?\S)\*\*/g, '<b>$1</b>')
    .replace(/(^|[^\w])_(?=\S)([^_\n]*?\S)_(?!\w)/g, '$1<i>$2</i>')
    .replace(/~~(?=\S)([^~\n]*?\S)~~/g, '<s>$1</s>');
}
function fmtText(text) {
  let out = ''; let list = null;
  const close = () => { if (list) { out += `</${list}>`; list = null; } };
  String(text || '').split('\n').forEach((ln, i) => {
    let m;
    if ((m = ln.match(/^\s*[-•*]\s+(.*)$/))) { if (list !== 'ul') { close(); out += '<ul>'; list = 'ul'; } out += `<li>${inlineFmt(m[1])}</li>`; return; }
    const after = !!list; close();
    out += (i && !after ? '\n' : '') + inlineFmt(ln);
  });
  close();
  return out;
}
const plainFmt = (t) => String(t || '').replace(/\*\*|~~/g, '').replace(/(^|[^\w])_(\S[^_\n]*?)_(?!\w)/g, '$1$2').replace(/^\s*[-•*]\s+/gm, '• ');
function fmtAct(ta, v) {
  const a = ta.selectionStart; const b = ta.selectionEnd; const val = ta.value;
  if (v === 'b' || v === 'i' || v === 's') {
    const mk = v === 'b' ? '**' : v === 'i' ? '_' : '~~';
    const sel = val.slice(a, b);
    if (sel.length >= 2 * mk.length && sel.startsWith(mk) && sel.endsWith(mk)) { ta.value = val.slice(0, a) + sel.slice(mk.length, -mk.length) + val.slice(b); ta.setSelectionRange(a, b - 2 * mk.length); }
    else if (val.slice(a - mk.length, a) === mk && val.slice(b, b + mk.length) === mk) { ta.value = val.slice(0, a - mk.length) + sel + val.slice(b + mk.length); ta.setSelectionRange(a - mk.length, b - mk.length); }
    else { ta.value = val.slice(0, a) + mk + sel + mk + val.slice(b); ta.setSelectionRange(a + mk.length, b + mk.length); }
  } else {
    const st = val.lastIndexOf('\n', a - 1) + 1; let en = val.indexOf('\n', b); if (en < 0) en = val.length;
    const lines = val.slice(st, en).split('\n');
    const re = v === 'ul' ? /^\s*[-•*]\s+/ : /^\s*\d{1,3}[.)]\s+/;
    const strip = (l) => l.replace(/^\s*([-•*]|\d{1,3}[.)])\s+/, '');
    const all = lines.every((l) => re.test(l));
    const nl = all ? lines.map(strip) : lines.map((l) => '• ' + strip(l));
    const rep = nl.join('\n');
    ta.value = val.slice(0, st) + rep + val.slice(en);
    ta.setSelectionRange(st + rep.length, st + rep.length);
  }
  ta.focus(); S.drafts[ta.dataset.ta] = ta.value; grow(ta);
}
// Shift+Enter inside a list line: next bullet / number (empty item = end the list)
function listEnter(ta) {
  const a = ta.selectionStart; const val = ta.value;
  const st = val.lastIndexOf('\n', a - 1) + 1; const line = val.slice(st, a);
  const m = line.match(/^(\s*)([-•*])\s+(.*)$/);
  if (!m) return false;
  if (!m[3].trim()) { ta.value = val.slice(0, st) + val.slice(a); ta.setSelectionRange(st, st); }
  else { const nx = `\n${m[1]}• `; ta.value = val.slice(0, a) + nx + val.slice(ta.selectionEnd); ta.setSelectionRange(a + nx.length, a + nx.length); }
  S.drafts[ta.dataset.ta] = ta.value; grow(ta);
  return true;
}
function reactsHtml(m) {
  // v79: ONE small pill beside the message: up to 3 icons + the total (like Messenger). Click = who reacted with what.
  const list = S.reacts.get(m.id) || [];
  if (!list.length) return '';
  const by = new Map(); for (const r of list) (by.get(r.e) || by.set(r.e, []).get(r.e)).push(r.u);
  const top = [...by].sort((a, b) => b[1].length - a[1].length).slice(0, 3);
  const mine = list.some((r) => r.u === S.me);
  const tip = [...by].map(([e, us]) => `${REACT_NAME[e] || e}: ${us.map(nm).join(', ')}`).join(' · ');
  // v87: our own tooltip (shows right away; the browser title waits ~1 second)
  const tipHtml = [...by].map(([e, us]) => `<span class="rtl">${rArt(e)}<span>${esc(us.map((u) => (u === S.me ? 'Bạn' : nm(u))).join(', '))}</span></span>`).join('');
  void tip;
  return `<div class="reacts"><button class="rc rcall ${mine ? 'mine' : ''}" data-a="rwhoall" data-m="${m.id}" aria-label="${esc(tip)}"><span class="rtip">${tipHtml}</span><span class="rics">${top.map(([e]) => rArt(e)).join('')}</span>${list.length > 1 ? `<span class="rn">${list.length}</span>` : ''}</button></div>`;
}
const canRecall = (m) => m.sender_id === S.me && !m.recalled_at && !['sys', 'buzz'].includes(m.kind) && Date.now() - new Date(m.created_at).getTime() < 24 * 3600e3;
function msgHtml(c, m, prev, where) {
  const d = S.dec.get(m.id) || {};
  if (m.kind === 'sys') return `<div class="sys">${esc(sysText(m, d))}</div>`;
  if (m.kind === 'buzz') return `<div class="buzzline ${fxOf(m) || ''}">${esc(m.sender_id === S.me ? 'Bạn' : nm(m.sender_id))} ${(FXI[fxOf(m)] || FXI.buzz).line} <span style="font-weight:400;font-size:11px;color:#999">${tm(m.created_at)}</span></div>`;
  const me = m.sender_id === S.me;
  const cont = prev && prev.sender_id === m.sender_id && dayKey(prev.created_at) === dayKey(m.created_at) && !['sys', 'buzz', 'ann'].includes(prev.kind) && new Date(m.created_at) - new Date(prev.created_at) < 600000;
  const who = c.is_group && !me && !cont ? `<div class="who" style="color:${colorOf(m.sender_id)}" title="${esc(real(m.sender_id))}">${esc(nm(m.sender_id))}${bdg(m.sender_id)}${P(m.sender_id).active ? '' : ' <span class="tagc off">inactive</span>'}</div>` : '';
  const t = `<span class="tm">${tm(m.created_at)}</span>`;
  let inner; let text = '';
  if (m.recalled_at) inner = `<div class="bub rec">${who}↩ Message recalled${t}</div>`;
  else if (m.kind === 'sticker') { const [s, i] = String(m.sticker).split(':'); inner = `${who}<div class="stk" title="${esc(stickerName(s, +i))}">${sticker(s, +i)}</div><div class="tm2">${tm(m.created_at)}</div>`; }
  else if (d.err || !S.dec.has(m.id)) inner = `<div class="bub bad">${who}${esc(txtOf(m))}${t}</div>`;
  else if (m.kind === 'ann') { text = d.t || ''; inner = `<div class="annline"><span class="atag">Team</span>${fmtText(text)}<span class="tm">${tm(m.created_at)}</span></div>`; }
  else if (m.kind === 'text') { text = d.t || ''; inner = `<div class="bub ${onlyEmo(text) && !d.r ? 'bigemo' : ''}">${who}${quoteHtml(c, d.r)}${fmtText(text)}${t}</div>`; }
  else if (m.kind === 'image') {
    const gone = S.files.get(m.file_id)?.gone;
    text = d.n || '';
    inner = `${who}<a class="imgw" data-a="img" data-m="${m.id}">${d.th && !gone ? `<img src="${esc(d.th)}" alt="" ${imgWH(d)}>` : `<div class="ph">🔒 ${esc(d.n || 'Photo')}</div>`}</a><div class="tm2">${tm(m.created_at)}</div>`;
  } else if (m.kind === 'file') {
    const ext = (String(d.n || '').split('.').pop() || 'file').slice(0, 4);
    text = d.n || '';
    const gone = S.files.get(m.file_id)?.gone;   // v79: files are kept 30 days
    inner = `${who}<div class="file"><span class="ext">${esc(ext)}</span><div><div class="fn">${esc(d.n || 'File')}</div><div class="fs">${fmtSize(d.s)} · ${gone ? '<span class="muted">đã xóa (giữ 30 ngày)</span>' : `<a data-a="dl" data-m="${m.id}">Download</a>`}</div></div></div><div class="tm2">${tm(m.created_at)}</div>`;
  } else if (m.kind === 'task') {
    const tk = S.tasks.get(m.task_id); text = d.t || '';
    if (!tk || tk.deleted_at) inner = `<div class="bub rec">Task removed</div>`;
    else {
      const late = !tk.done && tk.due && tk.due < todayISO();
      inner = `${who}<div class="task ${tk.done ? 'done' : ''}"><div class="h ${late ? 'late' : ''}">Task · ${tk.assignee_id ? esc(nm(tk.assignee_id)) : 'whole group'}${tk.due ? ' · due ' + fmtDate(tk.due).slice(0, 5) : ''}${late ? ' · LATE' : ''}</div><label><input type="checkbox" data-ch="task" data-t="${tk.id}" ${tk.done ? 'checked' : ''} ${frozen(c) ? 'disabled' : ''}><span class="tt">${linkify(text)}</span></label>${tk.done && tk.done_by ? `<div class="tm2">✓ ${esc(nm(tk.done_by))}</div>` : ''}</div><div class="tm2">${tm(m.created_at)}</div>`;
    }
  }
  const remd = S.myRems?.some((r) => Number(r.msg_id) === m.id);
  // v52 (Zalo style): small Like button on the bottom corner of the message -> rê chuột = 6 reactions;
  // beside the message: Reply + "..." (Reminder, Add task, Pin in groups, Recall for my own)
  const can = !(m.recalled_at || frozen(c) || !S.dec.has(m.id));
  const rs = S.reacts.get(m.id) || []; const myR = rs.find((r) => r.u === S.me)?.e;
  const chips = reactsHtml(m);
  const like = can ? `<span class="rlike"><button class="rbtn ${myR ? 'on' : ''}" data-a="react" data-m="${m.id}" data-e="${myR || '👍'}" title="${myR ? 'Bỏ ' + esc(REACT_NAME[myR] || '') : 'Like'}">${myR ? rArt(myR) : I.thumb}</button><span class="rpop">${EMO.map((e) => `<button class="emo" data-a="react" data-m="${m.id}" data-e="${e}" title="${REACT_NAME[e]}">${rArt(e)}</button>`).join('')}</span></span>` : '';
  const corner = chips || like ? `<div class="rcorner">${chips}${like}</div>` : '';
  const mopen = S.ui.menu === 'm:' + m.id;
  const mmenu = mopen ? `<div class="menu mmenu ${S.ui.menuUp ? 'up' : ''}"><button data-a="remind" data-m="${m.id}">${I.bell} Nhắc tôi (Reminder)</button><button data-a="mktask" data-m="${m.id}">${I.task} Add task</button>${c.is_group && m.kind !== 'ann' ? `<button data-a="pinmsg" data-m="${m.id}">${I.pin} Ghim tin nhắn</button>` : ''}${me ? (canRecall(m) ? `<hr><button data-a="recall" data-m="${m.id}" class="danger">${I.undo} Thu hồi</button>` : `<hr><button class="off" disabled title="Chỉ thu hồi được trong 24 giờ">${I.undo} Thu hồi (quá 24 giờ)</button>`) : ''}</div>` : '';
  const side = can ? `<div class="mside"><button data-a="reply" data-m="${m.id}" title="Trả lời">${I.quote}</button><button data-a="menu" data-v="m:${m.id}" title="Thêm">${I.dots}</button>${mmenu}</div>` : '';
  return `<div class="m ${me ? 'me' : ''} ${cont ? 'cont' : ''} ${chips ? 'hasr' : ''} ${mopen ? 'mopen' : ''} ${S.ui.hl === m.id ? 'hl' : ''}" id="m-${where}-${m.id}" data-mid="${m.id}">${me || !c.is_group ? '' : pic(m.sender_id, 's26')}<div class="bwrap"><div class="bin">${inner}${side}${corner}</div>${remd ? '<div class="mtag">⏰ Reminder set (only you)</div>' : ''}</div></div>`;
}
// v52: reply = a quote of the other message, kept INSIDE the encrypted message (no new table)
const snip = (m) => String(txtOf(m) || '').replace(/\s+/g, ' ').trim().slice(0, 120);
function quoteHtml(c, r) {
  if (!r || !r.i) return '';
  const o = S.msg.get(Number(r.i));
  const s = o?.recalled_at ? '↩ Message recalled' : String(r.s || '');
  return `<div class="quote" data-a="goq" data-c="${c.id}" data-m="${Number(r.i)}" title="Xem tin gốc"><b>${esc(nm(r.u))}</b><span>${esc(s)}</span></div>`;
}
function replyBar(c) {
  const m = S.msg.get(S.reply[c.id]); if (!m) return '';
  return `<div class="rplbar"><span class="ic">${I.quote}</span><div class="q"><b>Trả lời ${esc(nm(m.sender_id))}</b><span>${esc(snip(m))}</span></div><button data-a="rplx" data-c="${c.id}" title="Bỏ trả lời (Esc)">✕</button></div>`;
}
function takeReply(cid) {
  const m = S.msg.get(S.reply[cid]); delete S.reply[cid];
  return m ? { i: m.id, u: m.sender_id, s: snip(m) } : null;
}
const imgWH = (d) => { const w = Number(d.w) || 0; const h = Number(d.h) || 0; if (!w || !h) return ''; const k = Math.min(1, 240 / w, 240 / h); return `width="${Math.round(w * k)}" height="${Math.round(h * k)}"`; };
const fmtSize = (n) => (!n ? '' : n > 1048576 ? (n / 1048576).toFixed(1) + ' MB' : Math.max(1, Math.round(n / 1024)) + ' KB');
function msgsHtml(c, where) {
  const M = S.M.get(c.id);
  if (!M || !M.loaded) return '<div class="sys">Đang tải…</div>';
  let h = M.more ? `<div class="more"><button class="chip" data-a="older" data-c="${c.id}">Tin cũ hơn…</button></div>` : '';
  let pd = null; let prev = null;
  for (const id of M.list) {
    const m = S.msg.get(id); if (!m) continue;
    const dk = dayKey(m.created_at);
    if (dk !== pd) { h += `<div class="day"><span>${dayLabel(m.created_at)}</span></div>`; pd = dk; prev = null; }
    h += msgHtml(c, m, prev, where); prev = m;
  }
  const last = [...M.list].reverse().map((id) => S.msg.get(id)).find((m) => m && !['sys'].includes(m.kind));
  if (last && last.sender_id === S.me && !last.recalled_at && last.kind !== 'buzz') {
    const seen = (S.members.get(c.id) || []).filter((x) => x.user_id !== S.me && x.last_read_id >= last.id).map((x) => x.user_id);
    h += `<div class="seen">${seen.length ? (c.is_group ? 'Seen by ' + seen.map(nm).join(', ') : 'Seen') : 'Sent'}</div>`;
  }
  return h || '<div class="sys">Chưa có tin nhắn. Nói xin chào 👋</div>';
}
function spickHtml(c, where) {
  if (S.ui.spick !== `${where}:${c.id}`) return '';
  const tabs = `<div class="stabs"><button data-a="stab" data-v="recent" class="${S.ui.stab === 'recent' ? 'on' : ''}">Gần đây</button><button data-a="stab" data-v="emo" class="${S.ui.stab === 'emo' ? 'on' : ''}">Mặt cười</button>${SETS.map((s) => `<button data-a="stab" data-v="${s.k}" class="${S.ui.stab === s.k ? 'on' : ''}">${s.name}</button>`).join('')}</div>`;
  if (S.ui.stab === 'emo') return `<div class="spick">${tabs}<div class="egrid">${EMOTICONS.map((e) => `<button data-a="insemo" data-v="${esc(e.code)}" data-n="${esc(e.name)}" data-codes="${esc(e.codes.join('   '))}" title="${esc(e.name)}  ${esc(e.codes.join('  '))}">${emoSvg(e.id)}</button>`).join('')}</div><div class="ehint">Gõ tắt kiểu Yahoo cũng ra hình: =)) :)) :D :x ;) :( B-) …  (rê chuột để xem mã)</div></div>`;
  const list = S.ui.stab === 'recent' ? recentStk() : (SETS.find((s) => s.k === S.ui.stab) || SETS[0]).list;
  // v81: one fixed size for every tab (the box no longer grows / shrinks, the tab names stay on one line)
  const foot = '<div class="ehint shint"><span class="muted">Rê chuột lên một sticker để xem tên</span></div>';
  if (!list.length) return `<div class="spick">${tabs}<div class="sgrid sempty"><div>Chưa có sticker nào gửi gần đây. Chọn 1 bộ ở trên nhé.</div></div>${foot}</div>`;
  return `<div class="spick">${tabs}<div class="sgrid">${list.map((v) => { const [k, i] = v.split(':'); return `<button data-a="sendstk" data-c="${c.id}" data-v="${v}" data-sn="${esc(stickerName(k, +i))}" title="${esc(stickerName(k, +i))}">${sticker(k, +i)}</button>`; }).join('')}</div>${foot}</div>`;
}
function compHtml(c, where) {
  if (frozen(c)) return '<div class="comp dis">Account inactive · read-only. Messages stay as they are.</div>';
  if (!S.priv) return `<div class="comp dis"><button class="send" data-a="unlock">🔒 Mở khóa Chat (Chat PIN)</button></div>`;
  const up = S.uploading?.[c.id];
  return `<div class="comp">${spickHtml(c, where)}<div class="tools"><button class="ibtn" data-a="spick" data-tab="emo" data-c="${c.id}" data-w="${where}" title="Mặt cười">${I.smile}<span class="lbl">Icon</span></button><button class="ibtn" data-a="spick" data-tab="lay" data-c="${c.id}" data-w="${where}" title="Sticker">${I.stk}<span class="lbl">Sticker</span></button><button class="ibtn" data-a="pickimg" data-c="${c.id}">${I.img}<span class="lbl">Photo</span></button><button class="ibtn" data-a="pickfile" data-c="${c.id}">${I.clip}<span class="lbl">File</span></button><button class="ibtn" data-a="newtask" data-c="${c.id}">${I.task}<span class="lbl">Task</span></button><span class="fsep"></span><button class="ibtn fmt" data-a="fmt" data-v="b" title="Bold (Ctrl+B)"><b>B</b></button><button class="ibtn fmt" data-a="fmt" data-v="i" title="Italic (Ctrl+I)"><i>I</i></button><button class="ibtn fmt" data-a="fmt" data-v="s" title="Gạch ngang"><s>S</s></button><button class="ibtn fmt" data-a="fmt" data-v="ul" title="Bullet list">•≡</button><span class="sp"></span>${up ? `<span class="upl">${esc(up)}</span>` : ''}<span class="lock">${I.lock} E2EE</span></div>
    ${attHtml(c)}${replyBar(c)}<div class="crow"><textarea data-ta="${c.id}" data-keep="ta:${where}:${c.id}" rows="1" placeholder="Nhắn ${esc(cTitle(c))}…">${esc(S.drafts[c.id] || '')}</textarea><button class="send" data-a="send" data-c="${c.id}">Send</button></div></div>`;
}
function pinnedHtml(c) {
  if (!c.pinned_msg) return '';
  const m = S.msg.get(c.pinned_msg); if (!m) return '';
  const ann = S.anns.find((a) => a.msg_id === m.id);
  const canX = ann ? state.user.role === 'admin' : !frozen(c);
  return `<div class="pinned" data-a="gopin" data-c="${c.id}" data-m="${m.id}">${I.pin}<span class="ptx"><b>${ann ? 'Team announcement' : 'Pinned'}:</b> ${esc(ann ? (S.dec.get(m.id)?.t || txtOf(m)) : txtOf(m))}</span>${canX ? `<button class="x" data-a="unpin" data-c="${c.id}" ${ann ? `data-ann="${ann.id}"` : ''} title="Bỏ ghim">✕</button>` : ''}</div>`;
}
function headMenu(c) {
  return `<div class="menu">${c.is_group ? `<button data-a="rename" data-c="${c.id}">Đổi tên group</button><button data-a="addmem" data-c="${c.id}">Thêm người vào group</button>${state.user.role === 'admin' ? `<button data-a="announce" data-c="${c.id}">📣 Team announcement</button>` : ''}<hr>` : ''}
    <button data-a="bg" data-c="${c.id}">Đổi hình nền chat này</button><button data-a="myprofile">Hồ sơ của tôi (hình, tên, status)</button><button data-a="settings">Chat settings & notifications</button><button data-a="privacy">Quyền riêng tư</button><hr>
    ${c.is_group ? `<button data-a="leave" data-c="${c.id}" class="danger">Rời group</button>` : ''}<button data-a="delmine" data-c="${c.id}" class="danger">Xóa tất cả tin nhắn (chỉ phía tôi) · cần Chat PIN</button></div>`;
}
function convBanner(c) {
  let h = '';
  if (frozen(c)) h += `<div class="frozen"><b>${esc(real(other(c)))}</b>: tài khoản đã tắt. Chỉ đọc; không ai gửi, thu hồi hay xóa được.</div>`;
  else if (S.priv && !S.keysW.has(`${c.id}:${c.key_version}`) && !c.rotate_needed) h += '<div class="nokey">Chưa có khóa cho chat này trên tài khoản của bạn. Khi một người trong chat online, khóa sẽ được chia tự động.</div>';
  return h + pinnedHtml(c);
}

// ---------- full Chat page ----------

// v92: bottom bar (phone + app list window), same 5 entries as the mockup: icon + label + badge
const NAVI = {
  chat: '<path d="M21 12a8 8 0 0 1-11.5 7.2L4 21l1.8-5A8 8 0 1 1 21 12z"/>',
  rem: '<path d="M6 8a6 6 0 1 1 12 0c0 7 3 8 3 8H3s3-1 3-8M10 20a2 2 0 0 0 4 0"/>',
  notes: '<path d="M5 4h14v11l-5 5H5z"/><path d="M14 20v-5h5M8.5 9h7M8.5 12.5h4"/>',
  todo: '<circle cx="12" cy="12" r="8.5"/><path d="m8.3 12.2 2.6 2.6 4.9-5.4"/>',
};
function navBtns() {
  const ni = (k) => `<svg class="nico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">${NAVI[k]}</svg>`;
  const on = (k) => (S.ui.view === 'list' && k === 'chat') || (S.ui.view === 'side' && S.ui.rtab === k) ? 'on' : '';
  const bd = (n) => (n ? `<span class="ub">${n}</span>` : '');
  if (!window.PB_CHAT_APP) return `<button class="${S.ui.view === 'list' ? 'on' : ''}" data-a="view" data-v="list">Chat${unreadTot() ? ` <span class="ub">${unreadTot()}</span>` : ''}</button><button class="${S.ui.view === 'side' ? 'on' : ''}" data-a="ptasks">Tasks</button><button data-a="goto" data-v="#/reminders">Reminders</button><button data-a="settings">⚙</button>`;
  return `<button class="${on('chat')}" data-a="view" data-v="list">${ni('chat')}Chat${bd(unreadTot())}</button><button class="${on('rem')}" data-a="prem">${ni('rem')}Reminders</button><button class="${on('notes')}" data-a="pnotes">${ni('notes')}Notes</button><button class="${on('todo')}" data-a="ptodo">${ni('todo')}To-Do</button>`;
}

function phHead(k) {   // v92: panel title bar like the mockup (title + small note)
  const H = { rem: ['Reminders', ''], notes: ['Sticky Notes', ''], todo: ['To-Do', ''], tasks: ['My open tasks', ''] }[k] || [k, ''];
  if (k === 'todo') return '';
  return `<div class="ph"><h3>${H[0]}</h3></div>`;
}
function renderPage() {
  if (!S.ui.page || !pageEl?.isConnected) return;
  if (!S.boot?.pepper_ok) { pageEl.innerHTML = '<div class="empty" style="padding:30px"><h2>Chat chưa cài xong</h2><p>Admin: thêm CHAT_PEPPER (và các biến Supabase / VAPID) trên Netlify, rồi deploy lại. Xem addendum-v45.</p></div>'; return; }
  if (!S.priv) {
    pageEl.innerHTML = `<div class="pc" style="text-align:center;padding:70px 16px"><div style="font-size:40px">🔒</div><h1>Pub Club Chat</h1><p class="muted">${S.boot.key?.has ? (S._weekly ? 'Tuần mới: nhập Chat PIN 1 lần để mở khóa tin nhắn cả tuần.' : 'Máy / trình duyệt mới: cần Chat PIN để mở khóa tin nhắn.') : 'Lần đầu dùng Chat: tạo Chat PIN 6 số.'}</p><button class="send" data-a="unlock">${S.boot.key?.has ? 'Nhập Chat PIN' : 'Tạo Chat PIN'}</button></div>`;
    return;
  }
  const phone = PHONE();
  let c = conv(S.ui.cur);
  if (!c && !phone && S.order.length) { c = conv(S.order[0]); S.ui.cur = c.id; ensureMsgs(c.id, true).catch(() => {}); }
  const view = phone ? S.ui.view : (S.ui.rtabOpen ? 'side' : 'chat');
  const u = c ? other(c) : null;
  let center = '<div class="empty2">Chọn một chat để bắt đầu</div>';
  let right = '';
  if (c) {
    const on = memberIds(c.id).filter((x) => x !== S.me && isOn(x)).length;
    center = `<div class="chead"><button class="ibtn back" data-a="view" data-v="list">‹</button>${c.is_group ? gface(c, 'lg') : headPic(u, 's40')}<div style="min-width:0"><div class="ttl">${esc(cTitle(c))}${c.is_group ? '' : bdg(u)}${frozen(c) ? ' <span class="tagc off">inactive</span>' : ''}</div><div class="sub2">${typingText(c) ? `<span class="tyh">${esc(typingText(c))}</span> · ` : ''}${c.is_group ? `${memberIds(c.id).length} members · ${on} online` : `${esc(real(u))}${P(u).status ? ' · <i>' + esc(P(u).status) + '</i>' : ''}`} · <span class="lock">${I.lock} E2EE</span></div></div><span class="sp"></span>
      ${frozen(c) ? '' : `<span class="fxg">${fxButtons(c, 'fxb')}</span><button class="ibtn fxtog" data-a="menu" data-v="fx:${c.id}" title="BUZZ / hiệu ứng">${FXI.buzz.ico}<span class="car">▾</span></button>${fxMenu(c)}`}<button class="ibtn" data-a="findchat" title="Tìm trong chat này (Ctrl F)"><svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><circle cx="11" cy="11" r="6.5"/><path d="m20 20-4.5-4.5"/></svg></button><button class="ibtn hidep" data-a="bg" data-c="${c.id}" title="Hình nền">${I.paint}</button><button class="ibtn" data-a="side" title="${c.is_group ? 'Members' : 'Profile'} / Tasks">${I.side}</button><button class="ibtn" data-a="menu" data-v="c:${c.id}">${I.dots}</button>${S.ui.menu === 'c:' + c.id ? headMenu(c) : ''}</div>
      ${convBanner(c)}<div class="msgs" data-sc="m:p:${c.id}" style="background:${bgOf(c)}">${msgsHtml(c, 'p')}${typingHtml(c)}</div>${compHtml(c, 'p')}`;
    const here = S.myTasks.filter((t) => t.conv_id === c.id);
    const taskRow = (t, showConv) => { const late = !t.done && t.due && t.due < todayISO(); return `<div class="ti ${t.done ? 'done' : ''} ${late ? 'late' : ''}"><label><input type="checkbox" data-ch="task" data-t="${t.id}" ${t.done ? 'checked' : ''}><span class="tt">${linkify(t._title ?? '…')}</span></label><div class="meta">${showConv ? esc(cTitle(conv(t.conv_id)) || '') + ' · ' : ''}${t.assignee_id ? esc(nm(t.assignee_id)) : 'Whole group'}${t.due ? ' · due ' + fmtDate(t.due).slice(0, 5) : ''}${late ? ' · LATE' : ''}</div></div>`; };
    const mine = S.myTasks.filter((t) => !t.done && (t.assignee_id === S.me || (t.assignee_id === null && conv(t.conv_id)?.is_group)));
    const tasks = `${frozen(c) ? '' : `<button class="addt" data-a="newtask" data-c="${c.id}">+ Add task here</button>`}<div class="rsec">In this chat</div>${here.map((t) => taskRow(t)).join('') || '<div class="faint" style="font-size:13px">No tasks</div>'}
      <div class="rsec">My open tasks</div>${mine.map((t) => taskRow(t, true)).join('') || '<div class="faint" style="font-size:13px">None</div>'}`;
    const memRow = (x) => `<div class="mem">${face(x)} ${pic(x, 's26')}<div>${esc(nm(x))}${bdg(x)}${x === S.me ? ' (you)' : ''}${P(x).active ? '' : ' <span class="tagc off">inactive</span>'}<small>${esc(real(x))}${P(x).status ? ' · <i>' + esc(P(x).status) + '</i>' : ''}</small></div></div>`;
    const byName = (a, b) => (a === S.me ? -1 : b === S.me ? 1 : nm(a).localeCompare(nm(b), 'vi'));
    const mOn = memberIds(c.id).filter((x) => isOn(x)).sort(byName); const mOff = memberIds(c.id).filter((x) => !isOn(x)).sort(byName);
    const info = c.is_group ? `<div class="rsec">${memberIds(c.id).length} members</div><div class="rsec on">Online (${mOn.length})</div>${mOn.map(memRow).join('')}<div class="rsec">Offline (${mOff.length})</div>${mOff.map(memRow).join('') || '<div class="faint" style="font-size:12.5px">—</div>'}
      <div style="margin-top:8px;display:flex;gap:8px"><button class="chip" data-a="addmem" data-c="${c.id}">+ Thêm người</button><button class="chip" data-a="leave" data-c="${c.id}">Rời group</button></div>`
      : `<div class="bigpic">${pic(u, 's140')}<div class="n">${face(u)} ${esc(nm(u))}${bdg(u)}</div><div class="r">${esc(real(u))}</div>${P(u).status ? `<div class="s">${esc(P(u).status)}</div>` : ''}</div>`;
    right = `<div class="rtabs"><button class="ibtn back" data-a="view" data-v="chat" style="flex:none">‹</button>${[['info', c.is_group ? 'Members' : 'Profile'], ['tasks', 'Tasks'], ['media', 'Ảnh/Files']].map(([k, l]) => `<button data-a="rtab" data-v="${k}" class="${S.ui.rtab === k ? 'on' : ''}">${l}</button>`).join('')}</div><div class="rbody">${S.ui.rtab === 'tasks' ? tasks : S.ui.rtab === 'media' ? mediaHtml(c) : info}</div>`;
  } else if (phone && S.ui.view === 'side') {
    const mine = S.myTasks.filter((t) => !t.done && (t.assignee_id === S.me || t.assignee_id === null));
    const PT = { rem: 'Reminders', notes: 'Notes', todo: 'To-Do' };
    if (PT[S.ui.rtab]) right = `${phHead(S.ui.rtab)}<div class="rbody" id="pxHost" data-px="${S.ui.rtab}"></div>`;
    else right = `<div class="rtabs"><button class="on">My open tasks</button></div><div class="rbody">${mine.map((t) => `<div class="ti"><div>${linkify(t._title ?? '…')}</div><div class="meta" style="margin-left:0">${esc(cTitle(conv(t.conv_id)) || '')}${t.due ? ' · due ' + fmtDate(t.due).slice(0, 5) : ''}</div></div>`).join('') || '<div class="faint">None</div>'}</div>`;
  }
  const rail = '';
  pageEl.innerHTML = `<div class="ptop">${window.PB_CHAT_APP ? '' : '<a href="#/home" class="pback">‹ Home</a>'}<span style="flex:1">Pub Club Chat</span><small style="font-weight:400">${esc(nm(S.me))}</small>${window.PB_CHAT_APP ? '<a data-a="settings" style="font-size:15px;font-weight:400;margin-left:8px;cursor:pointer">⚙</a><a data-a="signout" style="font-size:12px;font-weight:400;margin-left:6px;cursor:pointer;text-decoration:underline">Sign out</a>' : ''}</div>
    <div class="pc chat v-${view}">${rail}
    <div class="col left">${myCard()}<div class="lhead">${window.PB_CHAT_APP ? `<div class="psbox"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round"><circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/></svg><input class="search" data-keep="q" data-ch="q" placeholder="Tìm tin nhắn" value="${esc(S.ui.q)}"><kbd>Ctrl K</kbd></div>` : `<input class="search" data-keep="q" data-ch="q" placeholder="Tìm tin nhắn cũ…" value="${esc(S.ui.q)}">`}${ltabs()}${S.ui.ltab === 'chats' && S.ui.q.trim().length < 2 ? `<div class="lrow">${['all', 'unread', 'groups'].map((f) => `<button class="chip ${S.ui.filter === f ? 'on' : ''}" data-a="filter" data-v="${f}">${f[0].toUpperCase() + f.slice(1)}</button>`).join('')}${window.PB_CHAT_APP ? `<span style="margin-left:auto" class="pc-fs">${fsBtns()}</span>` : `<span style="margin-left:auto" class="pc-fs">${fsBtns()}</span><button class="ibtn" data-a="settings" style="padding:2px 4px" title="Settings">${I.gear}</button>`}</div>` : ''}</div><div class="list" data-sc="l:p">${leftList(false)}</div></div>
    <div class="col center" ${c ? `data-cv="${c.id}"` : ''}>${center}</div>
    <div class="col rcol">${right}</div></div>
    <div class="ptabs pc ${window.PB_CHAT_APP ? 'icn' : ''}" ${S.ui.view === 'chat' ? 'hidden' : ''}>${navBtns()}</div>`;
}

// ---------- dock (every page except Chat) ----------
function renderDock() {
  if (!dockEl) return;
  if (S.ui.page || PHONE() || !S.boot?.pepper_ok) { dockEl.innerHTML = ''; return; }
  const ut = unreadTot();
  // v78: windows squeeze to fit (330px down to 260px each); only when even 260px does not fit is the oldest one left out. Always at least 1.
  const all = S.priv ? S.ui.pops.map(conv).filter(Boolean) : [];
  const avail = window.innerWidth - 32 - 300;
  const n = Math.max(1, Math.min(all.length, Math.floor((avail + 10) / (POPMIN + 10))));
  const pw = Math.max(POPMIN, Math.min(POPMAX, Math.floor((avail - 10 * (n - 1)) / n)));
  const pops = all.slice(-n).map((c) => {
    const min = S.ui.min[c.id]; const u = other(c);
    const sub = c.is_group ? `${memberIds(c.id).length} members` : frozen(c) ? 'inactive · read-only' : (P(u).status || LOOK[look(u)]);
    return `<div class="pop ${min ? 'min' : ''} ${min && c.unread ? 'flash' : ''} ${c.unread ? 'glow' : ''}" data-cv="${c.id}" style="width:${pw}px"><div class="phead" data-a="ptoggle" data-c="${c.id}">${c.is_group ? gface(c, 'lg') : headPic(u, 's26')}<div class="nm">${esc(cTitle(c))}${c.unread && min ? ` <span class="ub">${c.unread}</span>` : ''}<small>${typingText(c) ? '<span class="tyh">đang gõ…</span>' : esc(sub)}</small></div>
      ${frozen(c) ? '' : `<span class="pfxg">${fxButtons(c, 'pfx')}</span><button class="pfxtog" data-a="menu" data-v="fx:${c.id}" title="BUZZ / hiệu ứng">${FXI.buzz.ico}<span class="car">▾</span></button>${fxMenu(c)}`}<button data-a="menu" data-v="p:${c.id}" title="More">⋯</button><button data-a="full" data-c="${c.id}" title="Open in Chat page">⤢</button><button data-a="pmin" data-c="${c.id}" title="Minimize">–</button><button data-a="pclose" data-c="${c.id}" title="Close">✕</button>${S.ui.menu === 'p:' + c.id ? headMenu(c) : ''}</div>
      <div class="pbody">${min ? '' : `${convBanner(c)}<div class="msgs" data-sc="m:d:${c.id}" style="background:${bgOf(c)}">${msgsHtml(c, 'd')}${typingHtml(c)}</div>${compHtml(c, 'd')}`}</div></div>`;
  }).join('');
  dockEl.innerHTML = pops + `<div class="dlist ${S.ui.dockOpen ? '' : 'min'}"><div class="phead" data-a="dock"><span style="font-weight:700;display:flex;gap:6px;align-items:center">${face(S.me)} Chat ${ut ? `<span class="ub">${ut}</span>` : ''}</span><span>${fsBtns()}<button data-a="settings" title="Settings">⚙</button><button data-a="dock">${S.ui.dockOpen ? '▾' : '▴'}</button></span></div>
    <div class="dbody">${S.ui.dockOpen ? `${myCard()}<div style="padding:7px 8px 6px">${ltabs()}</div><div class="list" data-sc="l:d">${leftList(true)}</div>` : ''}</div></div>`;
  placeRemind();
}

// ================= v79: "Bạn nhớ xem tin nhắn của …" =================
// A chat unread for more than 10 minutes shows a box in the middle of every Pub Club tab. Checked every 5 minutes (in the browser:
// no extra server call; the unread numbers are already here). Read / answered = gone at once. ✕ = hidden 5 minutes (all tabs).
const REM_AFTER = 10 * 60000; const REM_EVERY = 5 * 60000; const REM_SNOOZE = 5 * 60000;
let remDue = []; let remEl = null; let remT = null;
const remSince = (c) => {   // when we first saw this chat unread (shared by the tabs of this browser)
  const k = `pc.unr:${S.me}:${c.id}:${c.last_read_id || 0}`;
  let t = Number(ls.get(k, 0));
  if (!t) { t = Math.min(Date.now(), new Date(c.last_at || Date.now()).getTime() || Date.now()); ls.set(k, t); }
  return t;
};
function remCheck() {
  if (!S.started || !S.priv) return;
  const now = Date.now();
  if (Number(ls.get(`pc.remsnooze:${S.me}`, 0)) > now) { remDue = []; renderRemind(); return; }
  remDue = [...S.convs.values()].filter((c) => c.unread > 0 && !frozen(c) && now - remSince(c) >= REM_AFTER).map((c) => c.id);
  renderRemind();
}
function renderRemind() {
  const list = remDue.map(conv).filter((c) => c && c.unread > 0 && !visibleConv(c.id));
  if (!list.length || PHONE()) { remEl?.remove(); remEl = null; return; }
  if (!remEl) { remEl = document.createElement('div'); remEl.className = 'pc pcrem-wrap'; document.body.appendChild(remEl); }
  const pic = (c) => (c.is_group ? gface(c) : face(other(c)));
  // v81: a small box right above the Friends list (it no longer covers the page you are typing in)
  remEl.innerHTML = `<div class="pcrem"><button class="x" data-a="remx" title="Ẩn 5 phút">✕</button><div class="t"><span class="bell">🔔</span>Tin chưa xem (hơn 10 phút)</div>
    <div class="people">${list.map((c) => `<button class="who" data-a="remopen" data-c="${c.id}">${pic(c)}<span>${esc(cTitle(c))}</span><b>${c.unread}</b></button>`).join('')}</div></div>`;
  placeRemind();
}
function placeRemind() {
  if (!remEl) return;
  const dl = dockEl?.querySelector('.dlist');
  remEl.style.bottom = Math.round((dl?.isConnected ? dl.getBoundingClientRect().height : 0) + 10) + 'px';
}
function remStart() { clearInterval(remT); remT = setInterval(remCheck, REM_EVERY); setTimeout(remCheck, 4000); }

// ================= actions =================
export async function openConv(cid, hl) {
  S.ui.panel = null;
  cid = Number(cid);
  if (!(await needKeys())) return;
  const c = conv(cid); if (!c) return;
  S.ui.hl = hl ? Number(hl) : null; S.ui.hlDone = null;
  if (S.ui.page || PHONE()) {
    S.ui.cur = cid; S.ui.view = 'chat';
    if (S.ui.page) try { history.replaceState(null, '', '#/chat/' + cid); } catch { /* */ } // the service worker reads this to skip a notice for the chat you are looking at
    if (!S.ui.page) { location.hash = '#/chat/' + cid; }
  } else {
    if (!S.ui.pops.includes(cid)) { S.ui.pops.push(cid); if (S.ui.pops.length > MAXPOPS) S.ui.pops.shift(); }
    S.ui.min[cid] = false;
  }
  render();
  await ensureMsgs(cid).catch((e) => ptoast('Chat', e.message));
  if (hl && S.M.get(cid) && !S.M.get(cid).list.includes(Number(hl))) {
    const r = await capi('GET', `/chat/convs/${cid}/msgs?all=1`); ingestMsgs(cid, r, 'replace'); await decryptAll(r.msgs.map(normMsg));
  }
  markRead(c); render();
  if (hl) setTimeout(() => { if (S.ui.hl === Number(hl)) { S.ui.hl = null; render(); } }, 4000);
}
async function openPerson(u) {
  u = Number(u);
  if (!(await needKeys())) return;
  let c = [...S.convs.values()].find((x) => !x.is_group && other(x) === u && memberIds(x.id).includes(u));
  if (u === S.me) c = [...S.convs.values()].find((x) => !x.is_group && memberIds(x.id).every((m) => m === S.me));
  if (!c) {
    if (!P(u).active) { ptoast('Chat', 'Tài khoản này đã tắt'); return; }
    const raw = K.newConvKeyRaw(); const keys = await sealKeyFor([...new Set([S.me, u])], raw);
    try {
      const r = await capi('POST', '/chat/convs', { is_group: false, members: [u], keys });
      await loadState();
      c = conv(r.id);
      if (c && !r.existed) { const k = await K.importConvKey(raw); S.ck.set(`${c.id}:1`, k); K.kvSet(`ck:${S.me}:${c.id}:1`, k); }
    } catch (e) { ptoast('Chat', e.message); return; }
  }
  if (c) openConv(c.id);
}
async function sendText(cid) {
  cid = Number(cid); typingSend(cid, true);
  const ta = document.querySelector(`.pc textarea[data-ta="${cid}"]`);
  const text = (S.drafts[cid] ?? ta?.value ?? '').trim();
  const atts = S.att[cid] || [];
  if (atts.length) { // pictures / files first, then the text (like Zalo)
    delete S.att[cid];
    if (text) { S.drafts[cid] = ''; if (ta) { ta.value = ''; grow(ta); } }
    render();
    for (const a of atts) { await sendFile(cid, a.f); if (a.url) URL.revokeObjectURL(a.url); }
    if (!text) { delete S.reply[cid]; return; }
    const rp = takeReply(cid);
    try { const r = await postEnc(cid, `/chat/convs/${cid}/msgs`, rp ? { t: text, r: rp } : { t: text }, { kind: 'text' }); await afterSend(cid, r); } catch (e) { S.drafts[cid] = text; ptoast('Không gửi được', e.message); render(); }
    return;
  }
  if (!text) return;
  if (text.length > 8000) { ptoast('Chat', 'Tin quá dài (tối đa 8000 ký tự)'); return; }
  S.drafts[cid] = ''; if (ta) { ta.value = ''; grow(ta); }
  const rp = takeReply(cid);
  try { const r = await postEnc(cid, `/chat/convs/${cid}/msgs`, rp ? { t: text, r: rp } : { t: text }, { kind: 'text' }); await afterSend(cid, r); } catch (e) { S.drafts[cid] = text; ptoast('Không gửi được', e.message); render(); }
}
async function afterSend(cid) { S.forceBottom = String(cid); for (const k of Object.keys(S.stick)) if (k.endsWith(':' + cid)) S.stick[k] = true; const c = conv(cid); await loadNew(cid); const M = S.M.get(cid); if (c && M?.list.length) { c.last_msg_id = Math.max(c.last_msg_id, M.list[M.list.length - 1]); c.last_read_id = c.last_msg_id; c.last_at = new Date().toISOString(); S.order = [cid, ...S.order.filter((x) => x !== cid)]; } render(); }
// v51: "Gần đây" = the stickers I sent last (this device), newest first
const RECENT_MAX = 24;
function recentStk() {
  const valid = new Set(SETS.flatMap((x) => x.list));
  let r = ls.get('pc-stk-recent:' + S.me, null);
  if (!Array.isArray(r)) { // first time on this device: take them from my loaded messages
    r = [...S.msg.values()].filter((m) => m.kind === 'sticker' && m.sender_id === S.me && !m.recalled_at).sort((a, b) => b.id - a.id).map((m) => m.sticker);
  }
  return [...new Set(r)].filter((v) => valid.has(v)).slice(0, RECENT_MAX);
}
function pushRecent(v) { ls.set('pc-stk-recent:' + S.me, [v, ...recentStk().filter((x) => x !== v)].slice(0, RECENT_MAX)); }
async function sendSticker(cid, v) {
  pushRecent(v);
  try { await capi('POST', `/chat/convs/${cid}/msgs`, { kind: 'sticker', sticker: v }); S.ui.spick = null; await afterSend(Number(cid)); } catch (e) { ptoast('Không gửi được', e.message); }
}
const lastFx = {};
async function doBuzz(cid, fx) {
  const k = fx || 'buzz';
  if (Date.now() - (lastFx[k] || 0) < 10000) { ptoast('Từ từ…', 'Mỗi 10 giây chỉ gửi được 1 lần'); return; }
  lastFx[k] = Date.now();
  try { await capi('POST', `/chat/convs/${cid}/buzz`, fx ? { fx } : undefined); await afterSend(Number(cid)); buzzFx(cid, fx); } catch (e) { ptoast(fx ? 'Chat' : 'BUZZ', e.message); }
}

// ---------- photos & files ----------
function pickFile(accept, multiple = false) {
  return new Promise((res) => { const i = document.createElement('input'); i.type = 'file'; if (accept) i.accept = accept; i.multiple = multiple; i.onchange = () => res(multiple ? [...i.files] : (i.files[0] || null)); i.click(); });
}
// v49: like Zalo - pasted / picked / dropped files wait in the box; type a message; Enter sends all
function addAtt(cid, files) {
  cid = Number(cid); const c = conv(cid); if (!c || frozen(c) || !S.priv) return;
  const list = (S.att[cid] ||= []);
  for (const f of files) {
    if (list.length >= 10) { ptoast('Chat', 'Tối đa 10 hình / file mỗi lần'); break; }
    if (f.size > 15 * 1024 * 1024) { ptoast('File quá lớn', (f.name || 'file') + ' (tối đa 15 MB)'); continue; }
    list.push({ f, url: f.type.startsWith('image/') ? URL.createObjectURL(f) : null });
  }
  render();
  requestAnimationFrame(() => document.querySelector(`.pc textarea[data-ta="${cid}"]`)?.focus());
}
function attHtml(c) {
  const list = S.att[c.id]; if (!list?.length) return '';
  const imgs = list.filter((x) => x.url).length; const files = list.length - imgs;
  return `<div class="atray"><div class="ahead">${[imgs ? imgs + ' ảnh' : '', files ? files + ' file' : ''].filter(Boolean).join(' · ')}</div><div class="alist">${list.map((x, i) => `<div class="ait">${x.url ? `<img src="${x.url}" alt="">` : `<div class="afile"><b>${esc((x.f.name.split('.').pop() || 'file').slice(0, 4).toUpperCase())}</b><span>${esc(x.f.name)}</span></div>`}<button class="ax" data-a="attdel" data-c="${c.id}" data-v="${i}" title="Bỏ">✕</button></div>`).join('')}${list.length < 10 ? `<button class="aplus" data-a="attadd" data-c="${c.id}" title="Thêm hình / file">+</button>` : ''}</div></div>`;
}
async function toJpeg(file, maxSide, maxBytes, q0 = 0.82) {
  const bmp = await createImageBitmap(file).catch(() => null);
  if (!bmp) throw new Error('Không đọc được hình này');
  let side = maxSide; let blob; let w; let h;
  for (let tries = 0; tries < 8; tries++) {
    const sc = Math.min(1, side / Math.max(bmp.width, bmp.height));
    w = Math.max(1, Math.round(bmp.width * sc)); h = Math.max(1, Math.round(bmp.height * sc));
    const cv = document.createElement('canvas'); cv.width = w; cv.height = h;
    const g = cv.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, w, h); g.drawImage(bmp, 0, 0, w, h);
    for (let q = q0; q >= 0.45; q -= 0.12) { blob = await new Promise((r) => cv.toBlob(r, 'image/jpeg', q)); if (blob.size <= maxBytes) return { blob, w, h }; }
    side = Math.round(side * 0.75);
  }
  return { blob, w, h };
}
const blobToDataURL = (b) => new Promise((r) => { const f = new FileReader(); f.onload = () => r(f.result); f.readAsDataURL(b); });
async function uploadEncrypted(cid, bytes, label) {
  const c = conv(cid);
  if (c.rotate_needed) await rotateConv(c);
  const key = await convKey(cid, c.key_version); if (!key) throw new Error('Chưa có khóa cho chat này');
  const e = await K.encBytes(key, bytes);
  S.uploading = { ...(S.uploading || {}), [cid]: `Đang gửi ${label}…` }; render();
  try {
    const f = await capi('POST', '/chat/files', { conv_id: cid, size: e.data.length });
    let ok = false;
    if (f.upload) {
      try { const r = await fetch(f.upload, { method: 'PUT', body: new Blob([e.data]), headers: { 'content-type': 'application/octet-stream', 'x-upsert': 'false' } }); ok = r.ok; if (!ok) console.warn('storage upload', r.status, await r.text().catch(() => '')); } catch (er) { console.warn('storage upload', er); }
      if (!ok && !f.small) throw new Error('Upload lên Supabase Storage lỗi (file lớn hơn 4 MB)');
    }
    // no Storage, or Storage failed: small files (photos) go through the Pub Club server instead
    if (!ok) await capi('PUT', `/chat/files/${f.id}/data`, { data: K.toB64(e.data) });
    return { id: f.id, fiv: e.iv, v: c.key_version };
  } finally { delete S.uploading[cid]; render(); }
}
async function sendImage(cid, file) {
  cid = Number(cid);
  try {
    const big = await toJpeg(file, 1600, 220 * 1024);
    const th = await toJpeg(file, 320, 14 * 1024, 0.6);
    const up = await uploadEncrypted(cid, new Uint8Array(await big.blob.arrayBuffer()), 'hình');
    const name = (file.name || 'photo').replace(/\.[^.]+$/, '') + '.jpg';
    await postEnc(cid, `/chat/convs/${cid}/msgs`, { n: name, s: big.blob.size, m: 'image/jpeg', fiv: up.fiv, fv: up.v, w: big.w, h: big.h, th: await blobToDataURL(th.blob) }, { kind: 'image', file_id: up.id });
    await afterSend(cid);
  } catch (e) { ptoast('Không gửi được hình', e.message); }
}
async function sendFile(cid, file) {
  cid = Number(cid);
  if (file.type.startsWith('image/') && !/gif|svg/.test(file.type)) return sendImage(cid, file);
  if (file.size > 15 * 1024 * 1024) { ptoast('File quá lớn', 'Tối đa 15 MB'); return; }
  try {
    const up = await uploadEncrypted(cid, new Uint8Array(await file.arrayBuffer()), 'file');
    await postEnc(cid, `/chat/convs/${cid}/msgs`, { n: file.name || 'file', s: file.size, m: file.type || 'application/octet-stream', fiv: up.fiv, fv: up.v }, { kind: 'file', file_id: up.id });
    await afterSend(cid);
  } catch (e) { ptoast('Không gửi được file', e.message); }
}
async function fetchFile(m) {
  const d = S.dec.get(m.id);
  const r = await capi('GET', '/chat/files/' + m.file_id);
  let data;
  if (r.url) { const x = await fetch(r.url); if (!x.ok) throw new Error('Không tải được (' + x.status + ')'); data = new Uint8Array(await x.arrayBuffer()); } else data = K.fromB64(r.data);
  const key = await convKey(m.conv_id, d.fv || m.v); if (!key) throw new Error('Không có khóa');
  return new Blob([await K.decBytes(key, d.fiv, data)], { type: d.m || 'application/octet-stream' });
}
// v87: Zalo-style photo viewer: every photo of this conversation, ‹ › / ← → to move, thumbnails at the bottom,
// "n / N", who sent it + when, Download, ✕ / Esc / click outside to close; the photos next to it are loaded ahead.
let LB = null;
function lbList(cid) {
  return [...S.msg.values()].filter((x) => x.conv_id === cid && x.kind === 'image' && !x.recalled_at && S.dec.has(x.id) && !S.files.get(x.file_id)?.gone)
    .sort((a, b) => new Date(a.created_at) - new Date(b.created_at) || a.id - b.id);
}
function lbClose() {
  if (!LB) return;
  for (const u of LB.urls.values()) if (typeof u === 'string') URL.revokeObjectURL(u);
  document.removeEventListener('keydown', LB.onKey, true);
  LB.el.remove(); LB = null;
}
async function lbUrl(m) {
  if (LB.urls.has(m.id)) return LB.urls.get(m.id);
  const p = fetchFile(m).then((b) => { const u = URL.createObjectURL(b); if (LB) LB.urls.set(m.id, u); return u; });
  LB.urls.set(m.id, p); p.catch(() => LB?.urls.delete(m.id));
  return p;
}
async function lbShow(i) {
  if (!LB) return;
  const n = LB.list.length; LB.i = Math.max(0, Math.min(n - 1, i));
  const m = LB.list[LB.i]; const d = S.dec.get(m.id) || {}; const el = LB.el;
  el.querySelector('.lb-who').innerHTML = `${esc(m.sender_id === S.me ? 'Bạn' : nm(m.sender_id))}<small>${fmtDate(new Date(m.created_at).toLocaleDateString('en-CA', { timeZone: TZ }))} · ${tm(m.created_at)}</small>`;
  el.querySelector('.lb-cnt').textContent = `${LB.i + 1} / ${n}`;
  el.querySelector('.lb-prev').disabled = LB.i === 0; el.querySelector('.lb-next').disabled = LB.i === n - 1;
  el.querySelectorAll('.lb-strip img').forEach((t, k) => t.classList.toggle('on', k === LB.i));
  el.querySelector('.lb-strip img.on')?.scrollIntoView({ block: 'nearest', inline: 'center' });
  const img = el.querySelector('.lb-stage img'); const err = el.querySelector('.lb-err');
  err.textContent = '';
  if (d.th) { img.src = d.th; img.classList.add('lo'); }
  const want = m.id;
  try {
    const u = await lbUrl(m);
    if (!LB || LB.list[LB.i].id !== want) return;
    img.src = u; img.classList.remove('lo');
    const a = el.querySelector('.lb-dl'); a.href = u; a.download = d.n || 'photo.jpg';
  } catch (e) { if (LB && LB.list[LB.i].id === want) err.textContent = e.status === 410 ? 'Hình đã bị thu hồi' : e.message; }
  // preload the photos next to it
  for (const k of [LB?.i + 1, LB?.i - 1]) if (LB && LB.list[k]) lbUrl(LB.list[k]).catch(() => {});
}
async function showImage(mid) {
  const m = S.msg.get(Number(mid)); if (!m) return;
  lbClose();
  const list = lbList(m.conv_id); let i = list.findIndex((x) => x.id === m.id); if (i < 0) { list.push(m); i = list.length - 1; }
  const el = document.createElement('div'); el.className = 'lbx';
  el.innerHTML = `<div class="lb-top"><div class="lb-who"></div><span class="lb-cnt"></span><a class="lb-ib lb-dl" href="#" download>Download</a><button type="button" class="lb-ib lb-x" title="Đóng (Esc)">✕</button></div>
    <div class="lb-stage"><button type="button" class="lb-nav lb-prev" title="Hình trước (←)">‹</button><img alt=""><div class="lb-err"></div><button type="button" class="lb-nav lb-next" title="Hình sau (→)">›</button></div>
    <div class="lb-strip">${list.map((x, k) => { const dx = S.dec.get(x.id) || {}; return dx.th ? `<img src="${esc(dx.th)}" data-k="${k}" alt="">` : `<span class="lb-ph" data-k="${k}">🖼</span>`; }).join('')}</div>`;
  (modalEl?.parentNode || document.body).appendChild(el);
  LB = { el, list, i, urls: new Map() };
  LB.onKey = (e) => {
    if (!LB) return;
    if (e.key === 'Escape') { e.preventDefault(); e.stopImmediatePropagation(); lbClose(); }
    else if (e.key === 'ArrowLeft') { e.preventDefault(); e.stopImmediatePropagation(); lbShow(LB.i - 1); }
    else if (e.key === 'ArrowRight') { e.preventDefault(); e.stopImmediatePropagation(); lbShow(LB.i + 1); }
  };
  document.addEventListener('keydown', LB.onKey, true);
  el.addEventListener('click', (e) => {
    e.stopPropagation();
    const t = e.target;
    if (t.closest('.lb-x')) { lbClose(); return; }
    if (t.closest('.lb-prev')) { lbShow(LB.i - 1); return; }
    if (t.closest('.lb-next')) { lbShow(LB.i + 1); return; }
    const k = t.closest('[data-k]'); if (k) { lbShow(Number(k.dataset.k)); return; }
    if (t.closest('.lb-dl')) { if (t.closest('.lb-dl').getAttribute('href') === '#') e.preventDefault(); return; }
    if (t.tagName !== 'IMG' && !t.closest('.lb-top') && !t.closest('.lb-strip')) lbClose();   // click on the dark background
  });
  // phone: swipe left / right
  let x0 = null;
  el.addEventListener('touchstart', (e) => { x0 = e.touches[0].clientX; }, { passive: true });
  el.addEventListener('touchend', (e) => { if (x0 === null || !LB) return; const dx = e.changedTouches[0].clientX - x0; x0 = null; if (Math.abs(dx) > 50) lbShow(LB.i + (dx < 0 ? 1 : -1)); });
  lbShow(i);
}
async function downloadFile(mid) {
  const m = S.msg.get(Number(mid)); const d = S.dec.get(m.id);
  try { const b = await fetchFile(m); const url = URL.createObjectURL(b); const a = document.createElement('a'); a.href = url; a.download = d.n || 'file'; document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(url), 30000); } catch (e) { ptoast('File', e.status === 410 ? 'File đã bị thu hồi' : e.message); }
}

// ---------- tasks ----------
function taskModal(cid, txt = '') {
  const c = conv(cid);
  const ms = memberIds(cid).filter((u) => P(u).active);
  modal(`<h3>New task · ${esc(cTitle(c))}</h3><label class="pf">Task</label><input type="text" id="tt" value="${esc(txt.slice(0, 300))}" maxlength="300" placeholder="vd: Gọi lại khách #24594"><label class="pf">Assign to</label><select id="tw">${c.is_group ? '<option value="">Whole group</option>' : ''}${ms.map((u) => `<option value="${u}" ${!c.is_group && u !== S.me ? 'selected' : ''}>${esc(nm(u))}${u === S.me ? ' (me)' : ''}</option>`).join('')}</select><label class="pf">Due</label><input type="date" id="td" value="${addDays(3)}"><div class="err"></div>`,
  { ok: 'Create task', onOk: async () => {
    const t = modalEl.querySelector('#tt').value.trim(); if (!t) throw new Error('Nhập task');
    await postEnc(cid, `/chat/convs/${cid}/tasks`, { t }, { assignee_id: modalEl.querySelector('#tw').value || null, due: modalEl.querySelector('#td').value || null });
    await afterSend(Number(cid)); loadTasks().catch(() => {});
  } });
}
async function toggleTask(id, done) {
  const t = S.tasks.get(Number(id)); if (t) t.done = done;
  try { await capi('PUT', '/chat/tasks/' + id, { done }); if (t) t.done_by = done ? S.me : null; loadTasks().catch(() => {}); } catch (e) { if (t) t.done = !done; ptoast('Task', e.message); }
  render();
}

// ---------- reminders (private, encrypted to my own key) ----------
function remModal(mid) {
  const m = S.msg.get(Number(mid)); const c = conv(m.conv_id); const t = txtOf(m);
  const clients = []; for (const tok of tokensOf(S.dec.get(m.id)?.t || '')) { const r = S.lookups.get(tok); if (r && r.t === 'client' && !clients.some((x) => x.id === r.id)) clients.push({ id: r.id, label: tok + ' ' + (r.name || '') }); }
  const days = [['Tomorrow', addDays(1)], ['In 3 days', addDays(3)], ['Next Monday', nextMonday()], ['In 2 weeks', addDays(14)]];
  modal(`<h3>⏰ Remind me</h3><div class="quote"><b>${esc(m.sender_id === S.me ? 'Bạn' : nm(m.sender_id))}</b> · ${esc(cTitle(c))} · ${dayLabel(m.created_at)} ${tm(m.created_at)}<br>${linkify(t)}</div>
    <label class="pf">When</label><div class="qd">${days.map((d, i) => `<button data-d="${d[1]}" class="${i === 0 ? 'on' : ''}">${d[0]}</button>`).join('')}</div><input type="date" id="rd" value="${days[0][1]}">
    <label class="pf">Reminder</label><input type="text" id="rt" maxlength="300" value="${esc(t.length > 120 ? t.slice(0, 120) + '…' : t)}">
    <label class="pf">Client</label><select id="rc"><option value="">— none —</option>${clients.map((x, i) => `<option value="${x.id}" ${i === 0 ? 'selected' : ''}>${esc(x.label)}</option>`).join('')}</select>
    <div class="err"></div>`,
  { ok: 'Add reminder', onOk: async () => {
    const text = modalEl.querySelector('#rt').value.trim(); if (!text) throw new Error('Nhập nội dung');
    const data = await K.sealJson(S.pub, { t: text, q: t.slice(0, 300), from: m.sender_id === S.me ? nm(S.me) : nm(m.sender_id), conv: cTitle(c) });
    await capi('POST', '/chat/reminders', { conv_id: c.id, msg_id: m.id, remind_on: modalEl.querySelector('#rd').value, client_id: modalEl.querySelector('#rc').value || null, data });
    await loadMyRems(); ptoast('Added to Reminders', text.slice(0, 60), () => { location.hash = '#/reminders'; });
  } });
  modalEl.querySelectorAll('.qd button').forEach((b) => { b.onclick = () => { modalEl.querySelectorAll('.qd button').forEach((x) => x.classList.toggle('on', x === b)); modalEl.querySelector('#rd').value = b.dataset.d; }; });
}
async function loadMyRems() {
  try { S.myRems = await capi('GET', '/chat/reminders', undefined, true); } catch { S.myRems = []; }
  if (S.priv) for (const r of S.myRems) { try { r._d = await K.openJson(S.priv, r.data); } catch { r._d = { t: '🔒 (khóa cũ)' }; } }
  render();
  window.dispatchEvent(new CustomEvent('pc:rems'));
}
// v86: Reminders page = ONE list: the chat reminders come in as rows (only my own, decrypted here). fresh=false: from memory (after pc:rems)
export async function chatRemRows(range, fresh = true) {
  await start();
  if (!S.boot?.pepper_ok) return null;
  if (fresh) await loadMyRems();
  const today = todayISO(); const wk = addDays(7);
  const rows = (S.myRems || []).filter((r) => (range === 'due' ? r.remind_on <= today : range === 'week' ? r.remind_on <= wk : true));
  return { locked: !S.priv, rows };
}
export async function chatRemDone(id) {
  await capi('DELETE', '/chat/reminders/' + id);
  S.myRems = (S.myRems || []).filter((x) => String(x.id) !== String(id));
}
// Reminders page section (only my own; admin "Review others' reminders" does not show these)
export async function chatRemindersSection(box, range) {
  if (!box) return;
  await start();
  if (!S.boot?.pepper_ok) { box.remove(); return; }
  await loadMyRems();
  const today = todayISO(); const wk = addDays(7);
  const rows = (S.myRems || []).filter((r) => (range === 'due' ? r.remind_on <= today : range === 'week' ? r.remind_on <= wk : range === 'upcoming' ? r.remind_on > today : true));
  const draw = () => {
    if (!box.isConnected) return;
    box.innerHTML = `<div class="rem-sec"><h2>From chat <span class="muted">(${rows.length})</span></h2><span class="muted small">Only you see these (encrypted with your key).</span></div>` + (!rows.length ? '<div class="empty">Nothing here.</div>'
      : !S.priv ? `<div class="empty pc">🔒 ${rows.length} chat reminder(s). <button class="send" data-a="unlock">Mở khóa Chat</button></div>`
        : `<div class="table-wrap"><table class="t rem chat-rem"><thead><tr><th>Date</th><th>Client #</th><th>Client</th><th>Reminder</th><th></th></tr></thead><tbody>${rows.map((r) => {
          const late = r.remind_on < today; const soon = r.remind_on === today;
          return `<tr><td class="nowrap ${late ? 'rem-late' : soon ? 'rem-soon' : 'rem-later'}">${fmtDate(r.remind_on)}</td><td>${r.client_no || ''}</td><td>${r.client_id ? `<a class="name-cell" href="#/client/${r.client_id}">${esc([r.first_name, r.last_name].filter(Boolean).join(' '))}</a>` : '—'}</td>
          <td>${esc(r._d?.t || '')}<div class="from pc"><span class="badge b-warn">From chat</span> ${esc(r._d?.conv || '')} · ${esc(r._d?.from || '')}${r.conv_id ? ` · <a data-a="open" data-c="${r.conv_id}" data-m="${r.msg_id || ''}">Open message</a>` : ''} · <span class="muted">only you</span></div></td>
          <td class="cb right"><button class="link danger" data-delrem="${r.id}">Delete</button></td></tr>`;
        }).join('')}</tbody></table></div>`);
    box.querySelectorAll('[data-delrem]').forEach((b) => { b.onclick = async () => { await capi('DELETE', '/chat/reminders/' + b.dataset.delrem); const i = rows.findIndex((x) => String(x.id) === b.dataset.delrem); if (i >= 0) rows.splice(i, 1); S.myRems = (S.myRems || []).filter((x) => String(x.id) !== b.dataset.delrem); draw(); }; });
  };
  draw();
  const again = () => { if (!box.isConnected) { window.removeEventListener('pc:rems', again); return; } const fresh = (S.myRems || []).filter((r) => rows.some((x) => x.id === r.id)); rows.splice(0, rows.length, ...fresh); draw(); };
  window.addEventListener('pc:rems', again);
}

// ---------- profile ----------
function profileCard(u) {
  u = Number(u); const p = P(u);
  modal(`<div class="pcard">${pic(u, 's140')}<div><div class="n">${face(u, 'lg')} ${esc(nm(u))}${bdg(u)}</div><div class="r">${esc(real(u))}${p.active ? '' : ' · <span class="tagc off">inactive</span>'}</div><div class="r">${LOOK[look(u)]}</div>${p.status ? `<div class="s">${esc(p.status)}</div>` : ''}
    ${u === S.me ? '<div style="margin-top:12px"><button class="cancel" data-a="myprofile">Đổi hình / tên / status</button></div>' : p.active ? `<div style="margin-top:12px;display:flex;gap:8px"><button class="send" data-a="person" data-u="${u}">Chat</button><button class="buzz" data-a="buzzp" data-u="${u}">BUZZ!</button></div>` : ''}</div></div>`, { ok: 'Đóng' });
}
async function cropSquare(file) {
  const bmp = await createImageBitmap(file).catch(() => null); if (!bmp) throw new Error('Không đọc được hình');
  const s = Math.min(bmp.width, bmp.height); const sx = (bmp.width - s) / 2; const sy = (bmp.height - s) / 2;
  for (const side of [256, 200, 160, 128]) {
    const cv = document.createElement('canvas'); cv.width = side; cv.height = side;
    cv.getContext('2d').drawImage(bmp, sx, sy, s, s, 0, 0, side, side);
    for (let q = 0.85; q >= 0.5; q -= 0.1) { const b = await new Promise((r) => cv.toBlob(r, 'image/jpeg', q)); if (b.size <= 50 * 1024) return blobToDataURL(b); }
  }
  throw new Error('Hình quá lớn');
}
function profileModal() {
  const me = P(S.me);
  const p = { chat_name: me.chat_name || '', status: me.status || '', color: me.color || '', pic_preset: me.pic_preset ?? null, pic: undefined };
  const preview = () => {
    const box = modalEl.querySelector('#pv'); if (!box) return;
    const pr = PICS[p.pic_preset]; const up = p.pic !== undefined ? p.pic : (me.has_pic ? S.pics.get(S.me + ':' + me.pic_ver) : null);
    const pv = up ? `<div class="pic s96"><img src="${up}" alt=""></div>` : pr ? `<div class="pic s96" style="background:${pr[0]}">${pr[1]}</div>` : `<div class="pic s96" style="background:${p.color || colorOf(S.me)}">${esc((p.chat_name || me.name || '?')[0].toUpperCase())}</div>`;
    box.innerHTML = `${pv}<div><div style="font-weight:700;font-size:16px;color:${p.color || 'inherit'}">${face(S.me)} ${esc(p.chat_name || me.name)}</div><div style="font-style:italic;color:#7a7a7a">${esc(p.status)}</div></div>`;
  };
  modal(`<h3>Hồ sơ Chat của tôi</h3>
    <label class="pf">Hình đại diện (người khác bấm vào mặt bạn hoặc mở chat mới thấy)</label><div class="picgrid">${PICS.map((x, i) => `<button data-pp="${i}" class="${p.pic_preset === i && !me.has_pic ? 'on' : ''}"><div class="pic s48" style="background:${x[0]};margin:auto">${x[1]}</div></button>`).join('')}</div>
    <div style="margin-top:8px;display:flex;gap:8px;align-items:center;flex-wrap:wrap"><button class="cancel" id="up">📷 Upload hình của bạn…</button>${me.has_pic ? '<button class="cancel" id="rmpic">Bỏ hình</button>' : ''}</div>
    <label class="pf">Tên trong Chat</label><input type="text" id="pn" value="${esc(p.chat_name)}" maxlength="30" placeholder="${esc(me.name)}">
    <label class="pf">Màu tên trong group</label><div class="colors">${COLORS.map((c) => `<button data-col="${c}" style="background:${c}" class="${p.color === c ? 'on' : ''}"></button>`).join('')}</div>
    <label class="pf">Status (hiện dưới tên, kiểu Yahoo)</label><input type="text" id="ps" value="${esc(p.status)}" maxlength="70" placeholder=".đi ăn trưa, 1h về">
    <div style="display:flex;gap:14px;align-items:center;background:#f5f7fa;border-radius:6px;padding:10px;margin-top:10px" id="pv"></div><div class="err"></div>`,
  { ok: 'Lưu', onOk: async () => {
    const body = { chat_name: p.chat_name, status: p.status, color: p.color || null, pic_preset: p.pic_preset };
    if (p.pic !== undefined) body.pic = p.pic;
    await capi('PUT', '/chat/profile', body);
    if (p.pic) { S.pics.set(S.me + ':' + (me.pic_ver + 1), p.pic); }
    await loadState(); ptoast('Đã lưu', 'Hồ sơ chat của bạn');
  } });
  modalEl.querySelector('#pn').oninput = (e) => { p.chat_name = e.target.value; preview(); };
  modalEl.querySelector('#ps').oninput = (e) => { p.status = e.target.value; preview(); };
  modalEl.querySelectorAll('[data-pp]').forEach((b) => { b.onclick = () => { p.pic_preset = +b.dataset.pp; p.pic = null; modalEl.querySelectorAll('[data-pp]').forEach((x) => x.classList.toggle('on', x === b)); preview(); }; });
  modalEl.querySelectorAll('[data-col]').forEach((b) => { b.onclick = () => { p.color = b.dataset.col; modalEl.querySelectorAll('[data-col]').forEach((x) => x.classList.toggle('on', x === b)); preview(); }; });
  modalEl.querySelector('#up').onclick = async () => { const f = await pickFile('image/*'); if (!f) return; try { p.pic = await cropSquare(f); preview(); } catch (e) { modalEl.querySelector('.err').textContent = e.message; } };
  modalEl.querySelector('#rmpic')?.addEventListener('click', () => { p.pic = null; preview(); });
  preview();
}

// v48: ask everyone (once per device, again after 3 days if "Để sau") to turn on Windows / phone notifications
function askNotif() {
  if (S.set.notif || !S.boot?.vapid || !('serviceWorker' in navigator) || !('PushManager' in window) || !('Notification' in window)) return;
  if (Notification.permission === 'denied') return;
  if (Notification.permission === 'granted') { setPush(true).catch(() => {}); return; }
  if (modalEl?.innerHTML || Date.now() - ls.get('pc.askNotif', 0) < 3 * 864e5) return;
  modal(`<h3>🔔 Bật thông báo Windows / điện thoại?</h3><p style="margin:0">Có tin nhắn hoặc BUZZ là hiện thông báo ở góc màn hình, kể cả khi bạn đang ở trang khác, Chrome thu nhỏ hay đóng tab (Chrome vẫn chạy). Nút <b>Open</b> / <b>Mark as read</b> ngay trên thông báo.</p><div class="err"></div>`,
    { ok: 'Bật thông báo', cancel: 'Để sau', onOk: async () => { await setPush(true); ptoast('Đã bật thông báo', 'Thông báo Windows / điện thoại'); }, onClose: () => ls.set('pc.askNotif', Date.now()) });
}

// ---------- settings + notifications ----------
function urlB64(s) { const p = '='.repeat((4 - (s.length % 4)) % 4); return Uint8Array.from(atob((s + p).replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0)); }
async function saveSet() { ls.set('pc.set', S.set); await K.kvSet('set:' + S.me, { preview: S.set.preview, sound: S.set.sound }); }
async function setPush(on) {
  if (!on) {
    try { const reg = await navigator.serviceWorker?.getRegistration(); const sub = await reg?.pushManager.getSubscription(); if (sub) { await capi('POST', '/chat/push/unsub', { endpoint: sub.endpoint }).catch(() => {}); await sub.unsubscribe(); } } catch { /* */ }
    S.set.notif = false; await saveSet(); return true;
  }
  if (!('serviceWorker' in navigator) || !('PushManager' in window) || !('Notification' in window)) throw new Error('Trình duyệt này không hỗ trợ thông báo. iPhone: cần "Add to Home Screen" trước.');
  if (!S.boot.vapid) throw new Error('Admin chưa thêm VAPID keys trên Netlify');
  const perm = await Notification.requestPermission();
  if (perm !== 'granted') throw new Error('Bạn đã chặn thông báo. Mở cài đặt trình duyệt (biểu tượng ổ khóa cạnh địa chỉ) để cho phép.');
  const reg = await navigator.serviceWorker.ready;
  let sub = await reg.pushManager.getSubscription();
  if (!sub) sub = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: urlB64(S.boot.vapid) });
  await capi('POST', '/chat/push/sub', sub.toJSON());
  S.set.notif = true; await saveSet();
  return true;
}
function settingsModal() {
  const s = S.set;
  const row = (label, ctl) => `<div class="csr"><span class="csl">${label}</span>${ctl}</div>`;
  const sw = (id, on) => `<input type="checkbox" class="csw" id="${id}" ${on ? 'checked' : ''}>`;
  const btn = (t, a, extra = '') => `<button class="cancel csb" data-a="${a}" ${extra}>${t}</button>`;
  modal(`<h3>Cài đặt Chat</h3><div class="cset">
    ${row('Hồ sơ Chat', btn('Sửa', 'myprofile'))}
    ${row('Thông báo điện thoại / trình duyệt', sw('s1', s.notif))}
    ${row('Hiện nội dung tin trong thông báo', sw('s2', s.preview))}
    ${row('Âm thanh (kể cả BUZZ)', sw('s3', s.sound))}
    ${row('Giao diện Chat', `<select id="pctSel" class="csel">${[['classic', 'Cổ điển'], ['modern', 'Hiện đại']].map(([k, n]) => `<option value="${k}" ${(state.prefs?.pct || 'classic') === k ? 'selected' : ''}>${n}</option>`).join('')}</select>`)}
    ${row('Cài như app', '<button class="cancel csb" id="inst">Install</button>')}
    ${row('Chat PIN', btn('Đổi', 'chpin'))}
    ${row('Đăng xuất', btn('Sign out', 'signout'))}
    ${row('<a data-a="privacy">Quyền riêng tư</a>', '<button class="cancel csb dng" data-a="delmine" data-c="">Xóa tất cả tin nhắn…</button>')}
  </div><div class="err"></div>`,
  { ok: 'Lưu', onOk: async () => {
    const want = modalEl.querySelector('#s1') ? modalEl.querySelector('#s1').checked : s.notif;
    s.preview = modalEl.querySelector('#s2').checked; s.sound = modalEl.querySelector('#s3').checked;
    if (want !== s.notif) await setPush(want); else await saveSet();
    ptoast('Đã lưu', 'Cài đặt Chat');
  } });
  modalEl.querySelector('#pctSel').onchange = (e) => { const k = e.target.value; state.prefs = { ...(state.prefs || {}), pct: k }; document.documentElement.dataset.pct = k; try { localStorage.setItem('pc-pct', k); } catch {} capi('PUT', '/me/prefs', { pct: k }).catch(() => {}); };
  const instB = modalEl.querySelector('#inst'); if (instB) instB.onclick = async () => {
    if (S.installEvt || window.PB_INSTALL) { (S.installEvt || window.PB_INSTALL).prompt(); S.installEvt = null; window.PB_INSTALL = null; return; }
    if (window.matchMedia('(display-mode: standalone)').matches) { modalEl.querySelector('.err').textContent = 'Pub Club đã được cài như app.'; return; }
    modalEl.querySelector('.err').textContent = 'Chrome: menu ⋮ → Cast, save, and share → Install page as app. iPhone (Safari): Share → Add to Home Screen.';
  };
}
async function delMine(cid) {
  const c = cid ? conv(cid) : null;
  const where = c ? `trong <b>${esc(cTitle(c))}</b>` : 'trong <b>tất cả các chat</b>';
  const go = await confirmModal('Xóa tất cả tin nhắn · chỉ phía tôi', `<div class="warnbox">Xóa mọi tin ${where} khỏi màn hình <b>của bạn</b> (trên mọi máy của bạn). <b>Người khác vẫn thấy.</b> Không hoàn tác được.<br>Muốn xóa 1 tin của mình cho mọi người: dùng <b>Thu hồi</b> (trong 24 giờ).</div><div class="note">Bước tiếp theo sẽ hỏi Chat PIN.</div>`, 'Tiếp tục', true);
  if (!go) return;
  const ks = await capi('GET', '/chat/key');
  const ok = await pinDialog({ title: 'Xác nhận bằng Chat PIN', html: '<p style="margin:0">Nhập Chat PIN để xóa.</p>', ok: 'Xóa', danger: true, step: async (pin) => {
    const auth = await K.pinProof(await K.pinBits(pin, ks.salt));
    await capi('POST', '/chat/hide', { conv_id: c ? c.id : null, auth });
  } });
  if (!ok) return;
  for (const x of c ? [c] : S.convs.values()) { x.hidden_before = x.last_msg_id; const M = S.M.get(x.id); if (M) M.list = []; }
  await loadState(); ptoast('Đã xóa', 'Chỉ phía bạn');
}

// ---------- groups ----------
function groupModal(cid) {
  const c = cid ? conv(cid) : null;
  const inn = c ? memberIds(c.id) : [S.me];
  const ppl = [...S.people.values()].filter((p) => p.active && !inn.includes(p.id));
  if (c && !ppl.length) { ptoast('Group', 'Mọi người đã ở trong group'); return; }
  modal(`<h3>${c ? 'Thêm người · ' + esc(c.name) : 'Tạo group mới'}</h3>${c ? '' : '<label class="pf">Tên group</label><input type="text" id="gn" maxlength="40" placeholder="vd: Trust team">'}
    <label class="pf">Thành viên</label>${ppl.map((p) => `<label style="display:flex;gap:8px;align-items:center;padding:3px 0;cursor:pointer"><input type="checkbox" value="${p.id}">${face(p.id)} ${esc(nm(p.id))} <span class="faint" style="font-size:12px">${esc(p.name)}</span>${p.has_key ? '' : ' <span class="faint" style="font-size:11px">(chưa dùng Chat)</span>'}</label>`).join('')}<div class="err"></div>`,
  { ok: c ? 'Thêm' : 'Tạo', onOk: async () => {
    const mem = [...modalEl.querySelectorAll('.pm input[type=checkbox]:checked')].map((x) => Number(x.value));
    if (!mem.length) throw new Error('Chọn ít nhất 1 người');
    if (c) {
      const w = S.keysW.get(`${c.id}:${c.key_version}`); if (!w) throw new Error('Bạn chưa có khóa của group này');
      const raw = await K.openSealed(S.priv, w);
      await capi('POST', `/chat/convs/${c.id}/members`, { add: mem, keys: await sealKeyFor(mem, raw) });
      await loadState(); return;
    }
    const name = modalEl.querySelector('#gn').value.trim(); if (!name) throw new Error('Nhập tên group');
    const raw = K.newConvKeyRaw(); const keys = await sealKeyFor([S.me, ...mem], raw);
    const r = await capi('POST', '/chat/convs', { is_group: true, name, members: mem, keys });
    const k = await K.importConvKey(raw); S.ck.set(`${r.id}:1`, k); K.kvSet(`ck:${S.me}:${r.id}:1`, k);
    S.ui.ltab = 'chats'; ls.set('pc.ltab', 'chats');
    await loadState(); openConv(r.id);
  } });
}
function renameModal(cid) {
  const c = conv(cid);
  modal(`<h3>Đổi tên group</h3><input type="text" id="gn" maxlength="40" value="${esc(c.name)}"><div class="err"></div>`, { ok: 'Lưu', onOk: async () => { await capi('PUT', `/chat/convs/${cid}`, { name: modalEl.querySelector('#gn').value }); await loadState(); } });
}
function bgModal(cid) {
  const c = conv(cid); let cur = c.bg || 'white';
  modal(`<h3>Hình nền · ${esc(cTitle(c))}</h3><div class="bggrid" style="margin-top:10px">${BGS.map((b) => `<button data-bgk="${b[0]}" class="${cur === b[0] ? 'on' : ''}" style="background:${b[2]}">${b[1]}</button>`).join('')}</div>`,
  { ok: 'Lưu', onOk: async () => { await capi('PUT', `/chat/convs/${cid}/me`, { bg: cur }); c.bg = cur; render(); } });
  modalEl.querySelectorAll('[data-bgk]').forEach((b) => { b.onclick = () => { cur = b.dataset.bgk; modalEl.querySelectorAll('[data-bgk]').forEach((x) => x.classList.toggle('on', x === b)); }; });
}
function announceModal(cid) {
  const c = conv(cid);
  modal(`<h3>📣 Team announcement · ${esc(c.name)}</h3><textarea id="at" maxlength="500" style="width:100%;min-height:90px" placeholder="vd: Thứ 7 này văn phòng mở 9h-1h."></textarea><div class="err"></div>`,
  { ok: 'Gửi', onOk: async () => { const t = modalEl.querySelector('#at').value.trim(); if (!t) throw new Error('Nhập nội dung'); await postEnc(cid, `/chat/convs/${cid}/announce`, { t }); await afterSend(Number(cid)); await loadState(); } });
}

// ================= events =================
const A = {
  // v79: the "Bạn nhớ xem tin nhắn" box
  remopen: (el) => { const cid = Number(el.dataset.c); remDue = remDue.filter((x) => x !== cid); openConv(cid); renderRemind(); },
  remx: () => { ls.set(`pc.remsnooze:${S.me}`, Date.now() + REM_SNOOZE); remDue = []; renderRemind(); },
  unlock: () => needKeys(),
  forgot: () => { S._forgot = true; modalEl.querySelector('[data-x]')?.click(); },
  prof: (el) => profileCard(el.dataset.u),
  person: (el) => { modalEl.innerHTML = ''; openPerson(el.dataset.u); },
  buzzp: async (el) => { modalEl.innerHTML = ''; await openPerson(el.dataset.u); const c = [...S.convs.values()].find((x) => !x.is_group && other(x) === Number(el.dataset.u)); if (c) doBuzz(c.id); },
  open: (el) => openConv(el.dataset.c, el.dataset.m || null),
  ltab: (el) => { S.ui.ltab = el.dataset.v; ls.set('pc.ltab', el.dataset.v); render(); },
  filter: (el) => { S.ui.filter = el.dataset.v; render(); },
  newgroup: () => needKeys().then((ok) => ok && groupModal()),
  addmem: (el) => groupModal(el.dataset.c),
  rename: (el) => renameModal(el.dataset.c),
  leave: async (el) => { const c = conv(el.dataset.c); if (await confirmModal('Rời group?', `<p>Bạn sẽ không nhận tin mới trong <b>${esc(c.name)}</b> nữa.</p>`, 'Rời group', true)) { await capi('POST', `/chat/convs/${c.id}/leave`); S.ui.pops = S.ui.pops.filter((x) => x !== c.id); if (S.ui.cur === c.id) S.ui.cur = null; await loadState(); } },
  announce: (el) => announceModal(el.dataset.c),
  dock: async (el, e) => { if (e.target.closest('[data-a=prof],[data-a=settings]')) return; if (!S.ui.dockOpen && !(await needKeys())) return; S.ui.dockOpen = !S.ui.dockOpen; render(); },
  ptoggle: (el, e) => { if (e.target.closest('button,[data-a=prof]')) return; const id = Number(el.dataset.c); if (S.ui.min[id]) { S.ui.min[id] = false; ensureMsgs(id).then(() => markRead(conv(id))); } else S.ui.min[id] = true; render(); },
  pmin: (el) => { S.ui.min[Number(el.dataset.c)] = true; render(); },
  pclose: (el) => { S.ui.pops = S.ui.pops.filter((x) => x !== Number(el.dataset.c)); render(); },
  full: (el) => { const id = Number(el.dataset.c); S.ui.pops = S.ui.pops.filter((x) => x !== id); S.ui.cur = id; location.hash = '#/chat/' + id; },
  menu: (el) => { if (el.dataset.v?.startsWith('m:')) { const box = el.closest('.msgs'); S.ui.menuUp = !!box && el.getBoundingClientRect().top - box.getBoundingClientRect().top > box.clientHeight / 2; } S.ui.menu = S.ui.menu === el.dataset.v ? null : el.dataset.v; render(); },
  side: () => { if (PHONE()) { S.ui.view = 'side'; } else if (window.innerWidth <= 1100) { S.ui.rtabOpen = !S.ui.rtabOpen; } else { S.ui.rtab = S.ui.rtab === 'tasks' ? 'info' : 'tasks'; } loadTasks().catch(() => {}); render(); },
  rtab: (el) => { S.ui.rtab = el.dataset.v; if (el.dataset.v === 'tasks') loadTasks().catch(() => {}); render(); },
  view: (el) => { S.ui.view = el.dataset.v; S.ui.rtabOpen = false; if (el.dataset.v === 'list' && PHONE()) S.ui.cur = null; render(); },
  rail: (el) => { const v = el.dataset.v; S.ui.panel = v === 'chats' ? null : v; if (v === 'rem') S.ui.remStamp = Date.now(); if (v === 'tasks') loadTasks().catch(() => {}); render(); },
  findchat: () => { if (S.ui.cur) findOpen(); },
  mtab: (el) => { S.ui.mtab = el.dataset.v; render(); },
  prem: () => { S.ui.view = 'side'; S.ui.rtab = 'rem'; S.ui.remStamp = Date.now(); render(); },
  pnotes: () => { S.ui.view = 'side'; S.ui.rtab = 'notes'; render(); },
  ptodo: () => { S.ui.view = 'side'; S.ui.rtab = 'todo'; render(); },
  ptasks: () => { S.ui.view = 'side'; S.ui.rtab = 'tasks'; loadTasks().catch(() => {}); render(); },
  goto: (el) => { location.hash = el.dataset.v; },
  send: (el) => sendText(el.dataset.c),
  fmt: (el) => { const ta = el.closest('.comp')?.querySelector('textarea[data-ta]'); if (ta) fmtAct(ta, el.dataset.v); },
  spick: (el) => {
    const k = `${el.dataset.w}:${el.dataset.c}`; const tab = el.dataset.tab || 'emo';
    const wantEmo = tab === 'emo'; const isEmo = S.ui.stab === 'emo';
    if (S.ui.spick === k && wantEmo === isEmo) S.ui.spick = null; else { S.ui.spick = k; S.ui.stab = wantEmo ? 'emo' : (() => { const last = ls.get('pc.stab', ''); return last && last !== 'emo' && (last === 'recent' ? recentStk().length : SETS.some((s) => s.k === last)) ? last : (recentStk().length ? 'recent' : 'duck'); })(); }   // v81: the sticker tab used last // v51: Sticker opens on "Gần đây"
    render();
  },
  insemo: (el) => {
    const ta = el.closest('.comp')?.querySelector('textarea[data-ta]'); if (!ta) return;
    const a = ta.selectionStart ?? ta.value.length; const b = ta.selectionEnd ?? a; const v = ta.value;
    const pre = a > 0 && !/\s/.test(v[a - 1]) ? ' ' : ''; const ins = pre + el.dataset.v + ' ';
    ta.value = v.slice(0, a) + ins + v.slice(b); S.drafts[ta.dataset.ta] = ta.value;
    S.ui.spick = null; doRender(); // now, so the next keys typed go into the box
    const t2 = document.querySelector(`.pc textarea[data-ta="${ta.dataset.ta}"]`); if (t2) { t2.focus(); t2.setSelectionRange(a + ins.length, a + ins.length); }
  },
  stab: (el) => { S.ui.stab = el.dataset.v; ls.set('pc.stab', S.ui.stab); render(); requestAnimationFrame(() => document.querySelectorAll('.spick .stabs .on').forEach((b) => b.scrollIntoView({ block: 'nearest', inline: 'center' }))); },
  sendstk: (el) => sendSticker(el.dataset.c, el.dataset.v),
  pickimg: async (el) => { const fs = await pickFile('image/*', true); if (fs.length) addAtt(el.dataset.c, fs); },
  pickfile: async (el) => { const fs = await pickFile('', true); if (fs.length) addAtt(el.dataset.c, fs); },
  attadd: async (el) => { const fs = await pickFile('', true); if (fs.length) addAtt(el.dataset.c, fs); },
  attdel: (el) => { const l = S.att[Number(el.dataset.c)] || []; const [x] = l.splice(Number(el.dataset.v), 1); if (x?.url) URL.revokeObjectURL(x.url); render(); },
  newtask: (el) => taskModal(el.dataset.c),
  mktask: (el) => { const m = S.msg.get(Number(el.dataset.m)); taskModal(m.conv_id, txtOf(m)); },
  remind: (el) => remModal(el.dataset.m),
  copy: async (el) => { const m = S.msg.get(Number(el.dataset.m)); try { await navigator.clipboard.writeText(S.dec.get(m.id)?.t || S.dec.get(m.id)?.n || ''); ptoast('Copied', ''); } catch { ptoast('Copy', 'Không copy được'); } },
  pinmsg: async (el) => { const m = S.msg.get(Number(el.dataset.m)); try { await capi('POST', `/chat/convs/${m.conv_id}/pin`, { msg_id: m.id }); await loadState(); } catch (e) { ptoast('Pin', e.message); } },
  unpin: async (el, e) => { e.stopPropagation(); try { if (el.dataset.ann) await capi('POST', `/chat/anns/${el.dataset.ann}/end`); else await capi('POST', `/chat/convs/${el.dataset.c}/pin`, { msg_id: null }); await loadState(); } catch (er) { ptoast('Pin', er.message); } },
  gopin: (el, e) => { if (e.target.closest('[data-a=unpin]')) return; openConv(el.dataset.c, el.dataset.m); },
  react: async (el) => { const mid = Number(el.dataset.m); const e = el.dataset.e; const list = S.reacts.get(mid) || []; const i = list.findIndex((r) => r.u === S.me && r.e === e); if (i >= 0) list.splice(i, 1); else list.push({ u: S.me, e }); S.reacts.set(mid, list); render(); try { await capi('POST', `/chat/msgs/${mid}/react`, { emoji: e }); } catch (er) { ptoast('Reaction', er.message); } },
  reply: (el) => { const m = S.msg.get(Number(el.dataset.m)); if (!m) return; S.reply[m.conv_id] = m.id; S.ui.menu = null; render(); const box = el.closest('.pop, .pcpage, .pc') || document; (box.querySelector(`textarea[data-ta="${m.conv_id}"]`) || document.querySelector(`.pc textarea[data-ta="${m.conv_id}"]`))?.focus(); },
  rplx: (el) => { delete S.reply[Number(el.dataset.c)]; render(); },
  goq: (el) => openConv(el.dataset.c, el.dataset.m),
  rwhoall: (el) => {
    const mid = Number(el.dataset.m); const by = new Map(); for (const r of S.reacts.get(mid) || []) (by.get(r.e) || by.set(r.e, []).get(r.e)).push(r.u);
    modal(`<h3>Cảm xúc · ${[...by.values()].reduce((a, x) => a + x.length, 0)}</h3>${[...by].map(([e, us]) => us.map((u) => `<div class="mem">${face(u)} ${pic(u, 's26')}<div>${esc(nm(u))}<small>${esc(real(u))}</small></div><span class="emo" style="margin-left:auto;width:24px;height:24px">${rArt(e).replace(/^<span class="emo">|<\/span>$/g, '')}</span></div>`).join('')).join('')}`, { ok: 'Close' });
  },
  rwho: (el) => { const mid = Number(el.dataset.m); const us = (S.reacts.get(mid) || []).filter((r) => r.e === el.dataset.e).map((r) => r.u); modal(`<h3>${rArt(el.dataset.e)} ${esc(REACT_NAME[el.dataset.e] || '')} · ${us.length}</h3>${us.map((u) => `<div class="mem">${face(u)} ${pic(u, 's26')}<div>${esc(nm(u))}<small>${esc(real(u))}</small></div></div>`).join('')}`, { ok: 'Close' }); },
  recall: async (el) => {
    const m = S.msg.get(Number(el.dataset.m)); const c = conv(m.conv_id);
    if (!(await confirmModal('Thu hồi tin nhắn?', `<div class="quote">${linkify(txtOf(m))}</div>`, 'Thu hồi', true))) return;
    try { await capi('POST', `/chat/msgs/${m.id}/recall`); m.recalled_at = new Date().toISOString(); S.dec.set(m.id, { rec: 1 }); S.reacts.delete(m.id); loadState(); } catch (e) { ptoast('Thu hồi', e.message); }
  },
  older: (el) => loadOlder(el.dataset.c),
  img: (el) => showImage(el.dataset.m),
  dl: (el) => downloadFile(el.dataset.m),
  link: (el, e) => {
    e.preventDefault(); const r = S.lookups.get(el.dataset.tok); if (!r) return;
    const href = r.t === 'client' ? '#/client/' + r.id : r.t === 'folder' ? '#/medicare/folder/' + r.no : '#/life';
    if (S.ui.page && !PHONE()) window.open('/' + href, '_blank'); else location.hash = href;
  },
  fs: (el) => { applyFs((S.fs || 0) + Number(el.dataset.v)); ls.set('pc.fs', S.fs); render(); },
  buzz: (el) => { if (el.closest('.fxmenu')) { S.ui.menu = null; render(); } return doBuzz(el.dataset.c); },
  fx: (el) => { if (el.closest('.fxmenu')) { S.ui.menu = null; render(); } return doBuzz(el.dataset.c, el.dataset.fx); },
  bg: (el) => bgModal(el.dataset.c),
  myprofile: () => profileModal(),
  settings: () => settingsModal(),
  signout: () => { window.dispatchEvent(new CustomEvent('pb:signout')); },
  privacy: () => privacyModal(false),
  chpin: () => changePinFlow(),
  delmine: (el) => delMine(el.dataset.c ? Number(el.dataset.c) : null),
  annok: async (el) => { const a = S.anns.find((x) => x.id === Number(el.dataset.id)); if (a) a.mine = true; render(); await capi('POST', `/chat/anns/${el.dataset.id}/seen`).catch(() => {}); },
};
document.addEventListener('scroll', (e) => { const el = e.target; if (el?.dataset?.sc?.startsWith('m:')) S.stick[el.dataset.sc] = el.scrollHeight - el.scrollTop - el.clientHeight < 40; }, true);
document.addEventListener('load', (e) => { const box = e.target?.closest?.('.pc .msgs[data-sc]'); if (box && S.stick[box.dataset.sc] !== false) box.scrollTop = box.scrollHeight; }, true);
// v49c: only ONE message action bar at a time. Moving the mouse up onto the bar crosses the message above,
// so switching to another message waits a moment (stay on the bar = it stays).
let actM = null; let actT = null;
function setAct(m) { if (actM === m) return; actM?.classList.remove('act', 'up'); actM = m; m?.classList.add('act'); S.actKey = m?.id || null; if (m) flipAct(m); }
// v51: bar opens under the message; if that would go past the bottom of the chat box, open it above instead
function flipAct(m) {
  // v52: keep the reaction popup inside the chat box (left / right edge)
  const pop = m.querySelector('.rpop'); const box = m.closest('.msgs'); if (!pop || !box) return;
  pop.classList.remove('down'); pop.style.setProperty('--dx', '0px');
  const r = pop.getBoundingClientRect(); const bx = box.getBoundingClientRect();
  const dx = r.left < bx.left + 4 ? bx.left + 4 - r.left : r.right > bx.right - 4 ? bx.right - 4 - r.right : 0;
  pop.style.setProperty('--dx', Math.round(dx) + 'px');
  pop.classList.toggle('down', r.top < bx.top + 2);
}
document.addEventListener('mouseover', (e) => {
  if (!window.matchMedia('(hover: hover)').matches) return;
  const m = e.target.closest?.('.pc .msgs .m[data-mid]');
  clearTimeout(actT);
  if (m && m === actM) return;
  if (m && (!actM || !actM.isConnected)) { setAct(m); return; }
  actT = setTimeout(() => setAct(m && m.isConnected ? m : null), m ? 260 : 450);
});
document.addEventListener('mousedown', (e) => { if (e.target.closest?.('.pc [data-a=fmt]')) e.preventDefault(); });
function onClick(e) {
  const el = e.target.closest('[data-a]');
  if (S.ui.menu && !e.target.closest('.menu') && !(el && el.dataset.a === 'menu')) { S.ui.menu = null; render(); }
  if (S.ui.spick && !e.target.closest('.spick') && !(el && el.dataset.a === 'spick')) { S.ui.spick = null; render(); }
  if (!el || !el.closest('.pc')) return;
  const fn = A[el.dataset.a]; if (!fn) return;
  if (el.closest('.mmenu') && S.ui.menu) { S.ui.menu = null; render(); }
  if (el.tagName === 'A' || el.tagName === 'BUTTON') e.preventDefault();
  if (el.dataset.a !== 'dock' && el.dataset.a !== 'ptoggle' && el.dataset.a !== 'gopin') e.stopPropagation();
  Promise.resolve(fn(el, e)).catch((er) => ptoast('Chat', er.message));
}
function grow(ta) { ta.style.height = 'auto'; ta.style.height = Math.min(ta.closest('.pop') ? 64 : 140, Math.max(ta.closest('.pop') ? 28 : 34, ta.scrollHeight + 2)) + 'px'; }   // v76: small window - the box stops at ~4 lines so older messages stay in view
let qT = null;
function onInput(e) {
  const t = e.target;
  if (t.matches?.('.pc textarea[data-ta]')) { S.drafts[t.dataset.ta] = t.value; grow(t); typingSend(t.dataset.ta, !t.value.trim()); return; }
  if (t.dataset?.ch === 'q') {
    S.ui.q = t.value; clearTimeout(qT);
    qT = setTimeout(async () => { if (S.ui.q.trim().length > 1 && !S.fullLoaded) { render(); await loadEverything(); } render(); }, 250);
  }
  if (t.dataset?.ch === 'status') S.stDraft = t.value;
}
async function loadEverything() {
  for (const c of S.convs.values()) {
    try { const r = await capi('GET', `/chat/convs/${c.id}/msgs?all=1`); ingestMsgs(c.id, r, 'replace'); await decryptAll(r.msgs.map(normMsg)); } catch { /* skip */ }
  }
  S.fullLoaded = true;
}
async function onChange(e) {
  const t = e.target; const ch = t.dataset?.ch; if (!ch || !t.closest('.pc')) return;
  if (ch === 'busy' && state.user.role === 'backoffice' && (t.value === 'off') !== !!P(S.me).away) {
    // Trang: Offline / Online here = the same switch as in the Trang tab
    try { await capi('PUT', '/trang-status', { value: t.value === 'off' ? 'off' : 'on' }); P(S.me).away = t.value === 'off'; } catch (er) { ptoast('Status', er.message); return; }
    if (t.value === 'off') { render(); ptoast('Trạng thái: Offline', 'Mọi người thấy mặt xám (giống tab Trang)'); return; }
  }
  if (ch === 'busy') { S.busy = t.value === 'busy'; ls.set('pc.busy', S.busy); trackPresence(); capi('PUT', '/chat/profile', { busy: S.busy }).catch(() => {}); if (!S.rtOk) capi('POST', '/chat/ping', { busy: S.busy }, true).catch(() => {}); render(); ptoast('Trạng thái: ' + (S.busy ? 'Busy' : 'Online'), S.busy ? 'Mọi người thấy mặt vàng + chấm đỏ' : 'Mọi người thấy mặt vàng'); }
  if (ch === 'status') { const v = t.value.trim(); S.stDraft = null; t.blur(); try { await capi('PUT', '/chat/profile', { status: v }); P(S.me).status = v; render(); ptoast('Status đã đổi', v || '(trống)'); } catch (er) { ptoast('Status', er.message); } }
  if (ch === 'task') toggleTask(t.dataset.t, t.checked);
}
function onKey(e) {
  const t = e.target;
  if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k' && S.ui.page) { e.preventDefault(); S.ui.panel = null; render(); document.querySelector('.pc .search[data-ch=q]')?.focus(); return; }
  if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'f' && S.ui.page && S.ui.cur) { e.preventDefault(); findOpen(); return; }
  if (t.matches?.('.pc textarea[data-ta]')) {
    if (e.key === 'Enter' && !e.shiftKey && !e.isComposing) { e.preventDefault(); sendText(t.dataset.ta); return; }
    if (e.key === 'Escape' && S.reply[t.dataset.ta]) { e.preventDefault(); delete S.reply[t.dataset.ta]; render(); return; }
    if (e.key === 'Enter' && e.shiftKey && listEnter(t)) { e.preventDefault(); return; }
    if ((e.ctrlKey || e.metaKey) && ['b', 'i'].includes(e.key.toLowerCase())) { e.preventDefault(); fmtAct(t, e.key.toLowerCase()); return; }
  }
  if (t.dataset?.ch === 'status' && e.key === 'Enter') { e.preventDefault(); t.blur(); }
  if (e.key === 'Escape' && modalEl?.innerHTML) modalEl.querySelector('[data-x],[data-ok]')?.click();
}
// v45c: paste (Ctrl+V) or drop a picture / file -> preview -> Send
function filesOf(dt) {
  const out = [...(dt?.files || [])];
  if (!out.length) for (const it of dt?.items || []) { if (it.kind === 'file') { const f = it.getAsFile(); if (f) out.push(f); } }
  return out;
}
function onPaste(e) {
  const t = e.target; if (!t.matches?.('.pc textarea[data-ta]')) return;
  const fs = filesOf(e.clipboardData); if (!fs.length) return;
  e.preventDefault(); addAtt(Number(t.dataset.ta), fs);
}
function onDrop(e) {
  const box = e.target.closest?.('.pc [data-cv]'); if (!box) return;
  const fs = filesOf(e.dataTransfer); if (!fs.length) return;
  e.preventDefault(); box.classList.remove('dragon');
  addAtt(box.dataset.cv, fs);
}
function onDragOver(e) { const box = e.target.closest?.('.pc [data-cv]'); if (!box || ![...(e.dataTransfer?.types || [])].includes('Files')) return; e.preventDefault(); box.classList.add('dragon'); }
function onDragLeave(e) { const box = e.target.closest?.('.pc [data-cv]'); if (box && !box.contains(e.relatedTarget)) box.classList.remove('dragon'); }
// long-press on phone shows the reaction / action bar
let lpT = null;
function onTouchStart(e) { if (!e.target.closest?.('.mside, .rcorner, .mmenu')) document.querySelectorAll('.pc .m.showact').forEach((x) => x.classList.remove('showact')); const m = e.target.closest?.('.pc .m[data-mid]'); if (!m) return; clearTimeout(lpT); lpT = setTimeout(() => { document.querySelectorAll('.pc .m.showact').forEach((x) => x.classList.remove('showact')); m.classList.add('showact'); flipAct(m); }, 450); }
function onTouchEnd() { clearTimeout(lpT); }

// ================= realtime / presence =================
let pingT = null; const pingQ = { state: false, upd: new Map() };
function onPing(p) {
  if (!p) return;
  if (p.e === 'imp') { window.dispatchEvent(new Event('pb:imp')); return; }   // v93: Office Important changed - the Home page redraws it
  if (p.e === 'trang') { window.dispatchEvent(new CustomEvent('pb:trang', { detail: p })); return; }   // v81: Trang page real time
  if (p.e === 'prof') { pingQ.state = true; S.pics.forEach((v, k) => { if (k.startsWith(p.u + ':')) S.pics.delete(k); }); }
  else if ((p.e === 'upd' || p.e === 'task') && p.c) { const k = Number(p.c); (pingQ.upd.get(k) || pingQ.upd.set(k, new Set()).get(k)).add(Number(p.m)); pingQ.state = true; if (p.e === 'task') S._taskDirty = true; }
  else pingQ.state = true;
  clearTimeout(pingT);
  pingT = setTimeout(async () => {
    const upd = new Map(pingQ.upd); pingQ.upd.clear(); pingQ.state = false;
    try { await loadState(true); } catch { /* */ }
    for (const [cid, ids] of upd) loadSome(cid, [...ids].filter(Boolean)).catch(() => {});
    if (S._taskDirty) { S._taskDirty = false; loadTasks().catch(() => {}); }
  }, 250);
}
const TY1 = ['{n} đang gõ…', '{n} đang mò câu trả lời…', '{n} đang soạn sớ…', '{n} đang gõ, xóa, rồi gõ lại…', '{n} đang lựa lời…', '{n} đang nghĩ cách từ chối khéo…', '{n} is typing a novel…', '{n} đang kiếm sticker cho hợp…', '{n} đang gõ. Đừng hối.', '{n} đang viết essay…'];
const TYLONG = ['{n} vẫn đang gõ. Chắc là tiểu thuyết.', '{n} gõ lâu quá, pha cà phê đợi đi ☕'];
const TY2 = ['{a} và {b} đang tranh nhau trả lời…', '{a} và {b} cùng gõ. Căng à nha.'];
const TY3 = ['Cả team đang gõ… ai nói trước đây?', '{a}, {b} và {c} người nữa đang gõ…'];
const tyMap = new Map();   // conv id -> Map(user id -> { since, until, pick })
const tySent = {};
let tyTimer = null;
function typingSend(cid, stop = false) {
  if (!S.team || !S.rtOk || !cid) return;
  const now = Date.now();
  if (!stop && now - (tySent[cid] || 0) < 3000) return;   // at most 1 signal every 3 seconds while typing
  if (stop && !tySent[cid]) return;
  tySent[cid] = stop ? 0 : now;
  S.team.send({ type: 'broadcast', event: 't', payload: { u: S.me, c: Number(cid), s: stop ? 1 : 0 } }).catch(() => {});
}
function onTyping(p) {
  const cid = Number(p?.c); const u = Number(p?.u);
  if (!cid || !u || u === S.me || !conv(cid)) return;
  const m = tyMap.get(cid) || tyMap.set(cid, new Map()).get(cid);
  const was = m.has(u);
  if (p.s) { if (was) { m.delete(u); render(); } return; }
  const now = Date.now();
  if (was) m.get(u).until = now + 6000;
  else { m.set(u, { since: now, until: now + 6000, pick: Math.random() }); render(); }
  if (!tyTimer) tyTimer = setInterval(tyTick, 1000);
}
function tyTick() {
  const now = Date.now(); let ch = false; let any = false;
  for (const m of tyMap.values()) for (const [u, x] of m) {
    if (x.until < now) { m.delete(u); ch = true; continue; }
    any = true;
    if (!x.long && now - x.since > 20000) { x.long = true; ch = true; }
  }
  if (ch) render();
  if (!any) { clearInterval(tyTimer); tyTimer = null; }
}
function tyStop(cid, u) { const m = tyMap.get(Number(cid)); if (m?.delete(Number(u))) render(); }
function typingText(c) {
  const m = tyMap.get(c.id); if (!m || !m.size) return '';
  const xs = [...m.entries()].sort((a, b) => a[1].since - b[1].since);
  const pk = (arr, r) => arr[Math.floor(r * arr.length) % arr.length];
  if (xs.length === 1) { const [u, x] = xs[0]; return pk(x.long ? TYLONG : TY1, x.pick).replace('{n}', nm(u)); }
  const r = xs[0][1].pick;
  if (xs.length === 2) return pk(TY2, r).replace('{a}', nm(xs[0][0])).replace('{b}', nm(xs[1][0]));
  return pk(TY3, r).replace('{a}', nm(xs[0][0])).replace('{b}', nm(xs[1][0])).replace('{c}', xs.length - 2);
}
const typingHtml = (c) => { const t = typingText(c); return t ? `<div class="typing"><span class="dots"><i></i><i></i><i></i></span><span class="tx">${esc(t)}</span></div>` : ''; };
function trackPresence() { if (S.team && S.rtOk) S.team.track({ b: S.busy ? 1 : 0 }).catch(() => {}); }
async function startRealtime() {
  const rt = S.boot.rt; if (!rt) return false;
  try {
    const { RealtimeClient } = await import('../vendor/realtime.js');
    const client = new RealtimeClient(rt.url.replace(/^http/, 'ws') + '/realtime/v1', { params: { apikey: rt.anon, eventsPerSecond: 5 } });
    S.rt = client;
    const meCh = client.channel(rt.me);
    meCh.on('broadcast', { event: 'p' }, ({ payload }) => onPing(payload)).subscribe();
    const team = client.channel(rt.team, { config: { presence: { key: String(S.me) } } });
    S.team = team;
    team.on('presence', { event: 'sync' }, () => {
      const st = team.presenceState(); S.online = new Map();
      for (const [k, arr] of Object.entries(st)) S.online.set(Number(k), { b: arr.some((x) => x.b) });
      checkPresence(); render();
    }).on('broadcast', { event: 'p' }, ({ payload }) => onPing(payload))
      .on('broadcast', { event: 't' }, ({ payload }) => onTyping(payload));   // v78: someone is typing
    const ok = await new Promise((res) => {
      const t = setTimeout(() => res(false), 12000);
      team.subscribe((status) => {
        if (status === 'SUBSCRIBED') { clearTimeout(t); S.rtOk = true; trackPresence(); res(true); loadState(true).catch(() => {}); }
        if (status === 'CHANNEL_ERROR' || status === 'TIMED_OUT' || status === 'CLOSED') { S.rtOk = false; render(); }
      });
    });
    return ok;
  } catch (e) { console.warn('realtime', e); return false; }
}
// fallback when Supabase Realtime is not set up: poll + heartbeat (slower, more server calls)
let pollT = null; let hbT = null;
function startPolling() {
  clearInterval(pollT); clearInterval(hbT);
  // v68: no more heartbeat (Realtime presence tells who is online; saves Netlify function calls)
  pollT = setInterval(() => { if (S.rtOk) return; if (document.hidden && Math.random() < 0.5) return; pollTick(); }, 15000);
}
// polling only: reactions / recalls / task ticks of the chats on screen are picked up by re-reading the last 60
async function pollTick() {
  await loadState(true).catch(() => {});
  for (const c of S.convs.values()) {
    if (!visibleConv(c.id) || !S.M.get(c.id)?.loaded) continue;
    try { const r = await capi('GET', `/chat/convs/${c.id}/msgs?limit=60`, undefined, true); const rows = ingestMsgs(c.id, r, 'append'); await decryptAll(rows); await Promise.all(r.tasks.map((t) => decTask(S.tasks.get(Number(t.id))))); } catch { /* */ }
  }
  render();
}

// ================= public: start / page / stop =================
let startP = null;
export function start() {
  if (startP) return startP;
  startP = (async () => {
    S.me = state.user.id; S.started = true; remStart(); ensureDefs(); ensureStickerDefs();
    S.ui.ltab = ls.get('pc.ltab', 'friends') === 'chats' ? 'chats' : 'friends';
    S.busy = !!ls.get('pc.busy', false);
    S.set = { ...S.set, ...ls.get('pc.set', {}) };
    applyFs(ls.get('pc.fs', 0));
    dockEl = document.getElementById('pcDock') || Object.assign(document.createElement('div'), { id: 'pcDock', className: 'pc dock' });
    modalEl = document.getElementById('pcModal') || Object.assign(document.createElement('div'), { id: 'pcModal', className: 'pc' });
    toastEl = document.getElementById('pcToast') || Object.assign(document.createElement('div'), { id: 'pcToast', className: 'pc' });
    document.body.append(dockEl, modalEl, toastEl);
    if (!window.__pcEv) {
      window.__pcEv = true;
      document.addEventListener('click', onClick); document.addEventListener('input', onInput); document.addEventListener('change', onChange);
      // v79: emoticon picker: the face under the mouse is shown big with its name + shortcut at the bottom
      document.addEventListener('mouseover', (e) => {
        const sb = e.target.closest?.('.sgrid button[data-sn]');   // v81: sticker name at the bottom too
        if (sb) { const h = sb.closest('.spick')?.querySelector('.shint'); if (h) h.innerHTML = `<b>${esc(sb.dataset.sn)}</b>`; return; }
        const b = e.target.closest?.('.egrid button[data-n]'); if (!b) return;
        const h = b.closest('.spick')?.querySelector('.ehint'); if (!h) return;
        h.innerHTML = `<span class="ehbig emo-demo">${b.innerHTML}</span><b>${esc(b.dataset.n)}</b><code>${esc(b.dataset.codes)}</code>`;
      });
      document.addEventListener('keydown', onKey); document.addEventListener('paste', onPaste);
      document.addEventListener('drop', onDrop); document.addEventListener('dragover', onDragOver); document.addEventListener('dragleave', onDragLeave);
      document.addEventListener('touchstart', onTouchStart, { passive: true }); document.addEventListener('touchend', onTouchEnd); document.addEventListener('touchmove', onTouchEnd, { passive: true });
      window.addEventListener('focus', () => { if (S.started) swSay({ t: 'clearall' }); });   // v79: back to Pub Club = the notification goes away
      window.addEventListener('focus', () => { if (S.started && S.ui.page && S.ui.cur && conv(S.ui.cur)?.unread && visibleConv(S.ui.cur)) { markRead(conv(S.ui.cur)); render(); } });   // v90: back on the Chat page
      // v90: click / type inside a chat box = read (not the close / minimize buttons)
      const touchBox = (e) => { if (!S.started) return; const box = e.target.closest?.('.pop[data-cv]'); if (!box || e.target.closest('[data-a=pclose],[data-a=pmin]')) return;
        const c = conv(Number(box.dataset.cv)); if (c?.unread && !S.ui.min[c.id]) { markRead(c); setTimeout(render, 300); } };   // redraw after the click went through
      document.addEventListener('pointerdown', touchBox, true); document.addEventListener('focusin', touchBox, true);
      document.addEventListener('visibilitychange', () => { if (!document.hidden && S.started) { swSay({ t: 'clearall' }); (S.rtOk ? loadState(true) : pollTick()).catch(() => {}); if (S.ui.page && S.ui.cur && visibleConv(S.ui.cur)) markRead(conv(S.ui.cur)); } });
      window.addEventListener('resize', () => { sizePage(); render(); });
      // v63: phone layout cannot be pinch-zoomed / double-tap-zoomed (iOS ignores user-scalable=no, so block the gestures)
      ['gesturestart', 'gesturechange', 'gestureend'].forEach((g) => document.addEventListener(g, (e) => { if (isPhone()) e.preventDefault(); }));
      document.addEventListener('touchmove', (e) => { if (isPhone() && e.touches.length > 1) e.preventDefault(); }, { passive: false });
      window.addEventListener('beforeinstallprompt', (e) => { e.preventDefault(); S.installEvt = e; });
      navigator.serviceWorker?.addEventListener('message', (e) => { if (e.data?.t === 'open') openConv(e.data.c); else if (e.data?.t === 'goto' && !window.PB_CHAT_APP) location.hash = String(e.data.hash || '#/home'); });
    }
    swSay({ t: 'clearall' });
    swSay({ t: 'app', app: window.PB_CHAT_APP ? 'chat' : 'crm' });   // v83: a notification click opens THIS app when nothing is open
    try { S.boot = await capi('GET', '/chat/boot'); } catch (e) { S.boot = { pepper_ok: false }; console.warn(e); return; }
    if (!S.boot.pepper_ok) { render(); return; }
    // the key on this device (no PIN at a normal login)
    const dev = await K.kvGet('me:' + S.me);
    S._weekly = false;
    if (dev && S.boot.key?.has && dev.pub === S.boot.key.pub) {
      const wk = weekKey();
      if (!dev.wk) { dev.wk = wk; await K.kvSet('me:' + S.me, dev); }   // devices from before v70: the weekly cycle starts next Monday
      if (dev.wk === wk) { S.priv = dev.priv; S.pub = dev.pub; } else S._weekly = true;
    }
    else if (dev) { await K.kvDel('me:' + S.me); await K.kvClearPrefix(`ck:${S.me}:`); }
    await K.kvSet('set:' + S.me, { preview: S.set.preview, sound: S.set.sound });
    await loadState().catch((e) => console.warn(e));
    if (S.priv) { loadTasks().catch(() => {}); loadMyRems().catch(() => {}); showUnread(); }
    loadBadges(); clearInterval(S.badgeT); S.badgeT = setInterval(loadBadges, 15 * 60 * 1000);   // v76
    const ok = await startRealtime();
    if (!ok) startPolling();
    presenceStart();
    // keep the Web Push subscription fresh
    if (S.set.notif && S.boot.vapid) setPush(true).catch(() => {});
    else if (S.priv) setTimeout(askNotif, 1500);
    if (S._weekly) setTimeout(() => { if (S.started && !S.priv) needKeys().then((ok) => ok && render()).catch(() => {}); }, 1200);
  })();
  return startP;
}
// v81: is Supabase Realtime connected? (the Trang page asks the server only when it is not)
export const rtLive = () => !!(S.started && S.rtOk);
export function stop() {
  S.started = false; startP = null; clearInterval(pollT); clearInterval(hbT); clearInterval(remT); remDue = []; remEl?.remove(); remEl = null;
  try { S.rt?.disconnect(); } catch { /* */ }
  S.rt = null; S.team = null; S.rtOk = false; S.priv = null; S.pub = null; S.boot = null; S._weekly = false; S._unreadShown = false; clearInterval(S.badgeT); S.badges = {};
  S.convs.clear(); S.M.clear(); S.msg.clear(); S.dec.clear(); S.ck.clear(); S.keysW.clear(); S.ui.pops = []; S.ui.page = false;
  dockEl?.remove(); modalEl?.remove(); toastEl?.remove(); dockEl = modalEl = toastEl = null;
  state.chatUnread = 0; applyTitle();
}
function sizePage() {
  const main = document.getElementById('page');
  if (!main || !S.ui.page) return;
  const top = main.getBoundingClientRect().top + window.scrollY;
  main.style.setProperty('--chatH', Math.max(380, window.innerHeight - top) + 'px');
}
export async function chatPage(page, convId, msgId) {
  S.ui.page = true; pageEl = page;
  document.body.classList.add('chat-on');
  const main = document.getElementById('page'); main.classList.add('chatpage');
  sizePage();
  await start();
  if (convId) { S.ui.cur = Number(convId); S.ui.view = 'chat'; }
  else if (PHONE()) S.ui.view = 'list';
  render();
  if (!(await needKeys())) { render(); return; }
  if (S.ui.cur && conv(S.ui.cur)) { await ensureMsgs(S.ui.cur).catch(() => {}); if (visibleConv(S.ui.cur)) { markRead(conv(S.ui.cur)); render(); } }
  if (msgId) openConv(S.ui.cur, msgId);
  loadTasks().catch(() => {});
  render();
}
export function leavePage() {
  if (!S.ui.page) return;
  S.ui.page = false; pageEl = null; document.body.classList.remove('chat-on');
  document.getElementById('page')?.classList.remove('chatpage');
  render();
}

// ================= v91: search inside one chat (Ctrl F). Works on the messages already shown; no accents needed =================
const FIND = { on: false, q: '', i: 0 };
const fnorm = (t) => t.split('').map((ch) => (ch === 'đ' || ch === 'Đ' ? 'd' : ch.normalize('NFD')[0].toLowerCase())).join('');
function findClear() { document.querySelectorAll('.pc .msgs mark.fnd').forEach((m) => m.replaceWith(document.createTextNode(m.textContent))); document.querySelectorAll('.pc .msgs').forEach((n) => n.normalize()); }
function findApply(reset) {
  const bar = document.getElementById('pcFind'); const box = document.querySelector('.pc .col.center .msgs'); if (!bar || !box) return;
  findClear(); const q = fnorm(FIND.q.trim()); const cn = bar.querySelector('.cn');
  if (!q) { cn.textContent = ''; return; }
  const w = document.createTreeWalker(box, NodeFilter.SHOW_TEXT, { acceptNode: (n) => (n.parentElement.closest('.bub, .bubble, .tx') ? NodeFilter.FILTER_ACCEPT : NodeFilter.FILTER_REJECT) }); const nodes = []; let n; while ((n = w.nextNode())) nodes.push(n);
  for (const nd of nodes) {
    const t = nd.nodeValue; const nt = fnorm(t); let idx = nt.indexOf(q); if (idx < 0 || nt.length !== t.length) continue;
    const f = document.createDocumentFragment(); let last = 0;
    while (idx >= 0) { if (idx > last) f.append(t.slice(last, idx)); const mk = document.createElement('mark'); mk.className = 'fnd'; mk.textContent = t.slice(idx, idx + q.length); f.append(mk); last = idx + q.length; idx = nt.indexOf(q, last); }
    if (last < t.length) f.append(t.slice(last)); nd.replaceWith(f);
  }
  const ms = [...box.querySelectorAll('mark.fnd')]; if (reset || FIND.i >= ms.length || FIND.i < 0) FIND.i = ms.length - 1;
  cn.textContent = ms.length ? `${FIND.i + 1}/${ms.length}` : 'Không có';
  ms.forEach((m, k) => m.classList.toggle('cur', k === FIND.i)); if (reset && ms[FIND.i]) ms[FIND.i].scrollIntoView({ block: 'center' });
}
function findStep(d) { const ms = [...document.querySelectorAll('.pc .msgs mark.fnd')]; if (!ms.length) return; FIND.i = (FIND.i + d + ms.length) % ms.length; ms.forEach((m, k) => m.classList.toggle('cur', k === FIND.i)); ms[FIND.i].scrollIntoView({ block: 'center', behavior: 'smooth' }); document.querySelector('#pcFind .cn').textContent = `${FIND.i + 1}/${ms.length}`; }
function findClose() { FIND.on = false; FIND.q = ''; findClear(); document.getElementById('pcFind')?.remove(); }
function findOpen() {
  let bar = document.getElementById('pcFind');
  if (!bar) {
    bar = document.createElement('div'); bar.id = 'pcFind';
    bar.innerHTML = '<input placeholder="Tìm trong cuộc trò chuyện" autocomplete="off" spellcheck="false"><span class="cn"></span><button data-d="-1" title="Cũ hơn (Enter)">▲</button><button data-d="1" title="Mới hơn (Shift+Enter)">▼</button><button data-x title="Đóng (Esc)">✕</button>';
    document.body.appendChild(bar); FIND.on = true;
    const inp = bar.querySelector('input');
    inp.addEventListener('input', () => { FIND.q = inp.value; findApply(true); });
    inp.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); findStep(e.shiftKey ? 1 : -1); } if (e.key === 'Escape') { e.stopPropagation(); findClose(); } });
    bar.addEventListener('click', (e) => { const b = e.target.closest('button'); if (!b) return; if (b.hasAttribute('data-x')) findClose(); else findStep(+b.dataset.d); });
  }
  bar.querySelector('input').focus(); bar.querySelector('input').select();
}
