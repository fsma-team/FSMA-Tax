// Shared browser helpers.
import * as RX from './rules.js';
export const state = { user: null, lists: {}, due: 0, title: 'Pub Club', chatUnread: 0 };

// v75: the browser tab name = the page you are on (Home, OBM, 15325, 232, Trust...), with "(3) " in front for unread chat
// v90: "OBM (2)" (the count after the page name) + a red dot on the tab icon while there are unread chats
export function applyTitle() { const n = state.chatUnread || 0; document.title = (state.title || 'Pub Club') + (n ? ` (${n})` : ''); favDot(n > 0); }
let favOn = null; let favBase = null;
function favDot(on) {
  if (on === favOn || typeof document === 'undefined') return; favOn = on;
  const links = [...document.querySelectorAll('link[rel~="icon"]')]; if (!links.length) return;
  if (!favBase) favBase = links.map((l) => l.href);
  if (!on) { links.forEach((l, i) => { l.href = favBase[i]; }); return; }
  const img = new Image();
  img.onload = () => {
    if (!favOn) return;
    const cv = document.createElement('canvas'); cv.width = cv.height = 64; const g = cv.getContext('2d');
    g.drawImage(img, 0, 0, 64, 64);
    g.beginPath(); g.arc(48, 16, 15, 0, Math.PI * 2); g.fillStyle = '#e53935'; g.fill(); g.lineWidth = 4; g.strokeStyle = '#fff'; g.stroke();
    const url = cv.toDataURL('image/png'); links.forEach((l) => { l.href = url; });
  };
  img.src = (favBase.find((h) => h.includes('.png')) || favBase[0]);
}
// v77: one flat crown per leaderboard title, each its own color (Home leaderboard + badge next to a name in Chat)
export const CROWN = {
  followup: { c: '#2f86c9', d: '#1f6aa5', t: 'Thánh Follow-up' },
  renew: { c: '#2fa36b', d: '#1f8253', t: 'Thánh Renew' },
  medicare: { c: '#e2a50b', d: '#b98400', t: 'Vua Medicare' },
  notes: { c: '#d6537a', d: '#b03a60', t: 'Bà Hoàng viết note' },
};
export function crown(k, size = 16) {
  const x = CROWN[k]; if (!x) return '';
  return `<svg class="crown" viewBox="0 0 24 24" width="${size}" height="${size}" aria-hidden="true"><path d="M3 7.5l4.6 4.2L12 4.5l4.4 7.2L21 7.5 19.2 17H4.8z" fill="${x.c}"/><rect x="4.8" y="17.6" width="14.4" height="2.6" rx="1.1" fill="${x.d}"/><circle cx="3" cy="7.3" r="1.5" fill="${x.c}"/><circle cx="12" cy="4.2" r="1.5" fill="${x.c}"/><circle cx="21" cy="7.3" r="1.5" fill="${x.c}"/></svg>`;
}
export function setTitle(t) { state.title = String(t || 'Pub Club'); applyTitle(); }

export const esc = (v) => (v === null || v === undefined ? '' : String(v))
  .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');

export class ApiError extends Error { constructor(status, msg, data) { super(msg); this.status = status; this.data = data || {}; } }

// v45b: log out ONLY after 60 minutes in a row without activity (mouse, keyboard, scroll, touch).
// Activity is reported to the server at most every 4 minutes (POST /api/alive). Chat background calls do not count.
let lastAct = Date.now(); let lastServer = Date.now(); let lastCheck = 0;
['mousemove', 'mousedown', 'keydown', 'wheel', 'scroll', 'touchstart'].forEach((ev) => window.addEventListener(ev, () => { lastAct = Date.now(); }, { passive: true, capture: true }));
setInterval(async () => {
  if (!state.user || window.PB_CHAT_APP) return; // Chat app: no idle logout
  const now = Date.now();
  if (lastAct > lastServer && now - lastServer > 4 * 60000) { lastServer = now; api('POST', '/alive').catch(() => {}); return; }
  // idle more than 60 min: ask (without counting as activity) whether the session ended -> login screen
  if (now - lastAct > 61 * 60000 && now - lastCheck > 60000) {
    lastCheck = now;
    try { const r = await fetch('/api/me', { headers: { 'x-pb': '1', 'x-pb-bg': '1' }, credentials: 'same-origin' }); if (r.status === 401) window.dispatchEvent(new CustomEvent('pb:logout')); } catch { /* offline */ }
  }
}, 30000);

// o.bg = a call the page makes by itself (auto refresh): it does not keep the login alive (60-min idle logout still works)
export async function api(method, path, body, o = {}) {
  if (!o.bg) lastServer = Date.now();
  const opt = { method, headers: { 'x-pb': '1' }, credentials: 'same-origin' };
  if (window.PB_CHAT_APP) opt.headers['x-pb-app'] = 'chat';
  if (o.bg) opt.headers['x-pb-bg'] = '1';
  if (body !== undefined) { opt.headers['content-type'] = 'application/json'; opt.body = JSON.stringify(body); }
  let r;
  try { r = await fetch('/api' + path, opt); } catch { throw new ApiError(0, 'No connection - please try again'); }
  const data = await r.json().catch(() => ({}));
  if (r.status === 401 && path !== '/login') { window.dispatchEvent(new CustomEvent('pb:logout')); }
  if (!r.ok) throw new ApiError(r.status, data.error || 'Something went wrong', data);
  if (Array.isArray(data?.undo) && data.undo.length && !o.noUndo) showUndo(data.undo);
  return data;
}
export const GET = (p, o) => api('GET', p, undefined, o);
// v79b: Medicare Folder # that is not the next number: ask "Are you sure?" and send again with the confirm flag
export async function withFolderConfirm(send, flag = 'confirm') {
  try { return await send({}); } catch (x) {
    if (!x.data?.need_confirm) throw x;
    if (!(await confirmBox('Folder #', x.message, `Yes, use ${x.data.folder_no}`))) { const e = new Error('Cancelled'); e.cancelled = true; throw e; }
    return send({ [flag]: true });
  }
}

// v79: after a delete, "Deleted · Undo" stays 6 seconds. Undo puts it back (same as Settings > Trash > Restore) and redraws the page.
let undoTimer = null;
export function showUndo(items) {
  document.querySelector('.undo-bar')?.remove();
  clearTimeout(undoTimer);
  const el = document.createElement('div');
  el.className = 'undo-bar';
  el.innerHTML = `<span>${items.length > 1 ? `${items.length} items deleted` : 'Deleted'}</span><button type="button">Undo</button><i></i>`;
  document.body.appendChild(el);
  const close = () => { clearTimeout(undoTimer); el.remove(); };
  undoTimer = setTimeout(close, 6000);
  el.querySelector('button').onclick = async () => {
    close();
    try {
      const r = await api('POST', '/undo', { items }, { noUndo: true });
      if (r.skipped?.length && !r.restored) throw new Error(r.skipped[0]);
      toast(r.skipped?.length ? `Restored ${r.restored} - ${r.skipped.length} could not be restored` : 'Restored');
      window.dispatchEvent(new CustomEvent('pb:reroute'));
    } catch (x) { toast(x.message, true); }
  };
}

// ---------- formatting ----------
export function fmtDate(iso) {
  if (!iso) return '';
  const m = String(iso).match(/^(\d{4})-(\d{2})-(\d{2})/);
  return m ? `${m[2]}/${m[3]}/${m[1]}` : String(iso);
}
// Easy date typing for Trang: 01/15, 1/15, 0115, 01/15/27, 01/15/2027, 01152027.
// No year typed -> this year, or NEXT year when that day has already passed. A typed year must be this year or later.
// Returns YYYY-MM-DD ('' for empty). Throws Error(message) when it cannot be used.
export function smartDate(text) {
  const t = String(text || '').trim();
  if (!t) return '';
  const today = todayISO(); const cy = +today.slice(0, 4);
  let m; let mo; let d; let y = null;
  if ((m = t.match(/^(\d{4})-(\d{2})-(\d{2})$/))) { y = +m[1]; mo = +m[2]; d = +m[3]; }
  else if ((m = t.match(/^(\d{1,2})[/.\-](\d{1,2})(?:[/.\-](\d{2}|\d{4}))?$/))) { mo = +m[1]; d = +m[2]; if (m[3]) y = m[3].length === 2 ? 2000 + Number(m[3]) : Number(m[3]); }
  else if ((m = t.match(/^(\d{2})(\d{2})(\d{2}|\d{4})?$/))) { mo = +m[1]; d = +m[2]; if (m[3]) y = m[3].length === 2 ? 2000 + Number(m[3]) : Number(m[3]); }
  else throw new Error('Type the date like 01/15 or 01/15/2027');
  const dim = (yy, mm) => new Date(Date.UTC(yy, mm, 0)).getUTCDate();
  if (mo < 1 || mo > 12 || d < 1 || d > dim(y || cy, mo)) throw new Error('That date does not exist');
  const iso = (yy) => `${yy}-${String(mo).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
  if (y === null) { y = cy; if (iso(y) < today) y = cy + 1; }
  if (y < cy) throw new Error(`The year must be ${cy} or later`);
  if (y > cy + 5) throw new Error('That year is too far away');
  return iso(y);
}
// v86: a date box value -> YYYY-MM-DD (any year; '' when it cannot be read): 11/14/2026, 11/14/26, 111426, 11142026, 11/14 (this year)
export function isoFromInput(text) {
  const t = String(text || '').trim(); let m;
  if ((m = t.match(/^(\d{4})-(\d{2})-(\d{2})$/))) return t;
  m = t.match(/^(\d{1,2})[/.-](\d{1,2})(?:[/.-](\d{2}|\d{4}))?$/) || t.match(/^(\d{2})(\d{2})(\d{2}|\d{4})?$/);
  if (!m) return '';
  let y = m[3] ? Number(m[3]) : Number(todayISO().slice(0, 4)); if (y < 100) y += y > 40 ? 1900 : 2000;
  const mo = +m[1]; const d = +m[2]; if (mo < 1 || mo > 12 || d < 1 || d > new Date(Date.UTC(y, mo, 0)).getUTCDate()) return '';
  return `${y}-${String(mo).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
}
export function fmtDateTime(ts) {
  if (!ts) return '';
  const d = new Date(ts);
  return d.toLocaleString('en-US', { timeZone: 'America/Los_Angeles', month: '2-digit', day: '2-digit', year: 'numeric', hour: 'numeric', minute: '2-digit' });
}
export function fmtDay(ts) {
  if (!ts) return '';
  return new Date(ts).toLocaleDateString('en-US', { timeZone: 'America/Los_Angeles', month: '2-digit', day: '2-digit', year: 'numeric' });
}
export const yearOf = (ts) => Number(new Date(ts).toLocaleDateString('en-US', { timeZone: 'America/Los_Angeles', year: 'numeric' }));
export function todayISO() {
  const d = new Date().toLocaleDateString('en-CA', { timeZone: 'America/Los_Angeles' });
  return d; // YYYY-MM-DD
}
export function age(iso) {
  if (!iso) return '';
  const [y, m, d] = iso.split('-').map(Number);
  const t = todayISO().split('-').map(Number);
  let a = t[0] - y; if (t[1] < m || (t[1] === m && t[2] < d)) a--;
  return a >= 0 && a < 130 ? a : '';
}
export const money = (n) => (n === null || n === undefined || n === '' ? '' : '$' + Number(n).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 }));
export const fullName = (p) => [p?.first_name, p?.middle_name, p?.last_name].filter(Boolean).join(' ') || '(no name)';
export function fmtPhone(v) {
  const d = String(v || '').replace(/\D/g, '');
  const x = d.length === 11 && d[0] === '1' ? d.slice(1) : d;
  return x.length === 10 ? `(${x.slice(0, 3)}) ${x.slice(3, 6)}-${x.slice(6)}` : (v || '');
}
export function fmtSSN(v) {
  const d = String(v || '').replace(/\D/g, '');
  return d.length === 9 ? `${d.slice(0, 3)}-${d.slice(3, 5)}-${d.slice(5)}` : (v || '');
}
export function toInputDate(iso) { return iso ? fmtDate(iso) : ''; }

// ---------- UI ----------
let toastTimer;
export function toast(msg, isErr = false) {
  document.querySelector('.toast')?.remove();
  const el = document.createElement('div');
  el.className = 'toast' + (isErr ? ' err' : '');
  el.textContent = msg;
  document.body.appendChild(el);
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => el.remove(), isErr ? 5000 : 2600);
}

// Opens a modal. onSubmit(form, close) may throw to show an error.
export function modal(title, bodyHtml, { submitText = 'Save', onSubmit, wide = false, danger = false, onOpen } = {}) {
  const ov = document.createElement('div');
  ov.className = 'overlay';
  ov.innerHTML = `<form class="modal" style="${wide ? 'max-width:820px' : ''}" novalidate>
    <h2>${esc(title)}</h2><div class="error-box hidden"></div>${bodyHtml}
    <div class="foot"><button type="button" class="btn" data-x>Cancel</button>
    ${onSubmit ? `<button class="btn ${danger ? 'danger' : 'primary'}" type="submit">${esc(submitText)}</button>` : ''}</div></form>`;
  document.body.appendChild(ov);
  const form = ov.querySelector('form');
  const close = () => { ov.remove(); document.removeEventListener('keydown', onKey); };
  const onKey = (e) => { if (e.key === 'Escape') close(); };
  document.addEventListener('keydown', onKey);
  ov.querySelector('[data-x]').onclick = close;
  ov.addEventListener('mousedown', (e) => { if (e.target === ov) close(); });
  form.onsubmit = async (e) => {
    e.preventDefault();
    const btn = form.querySelector('[type=submit]');
    btn.disabled = true;
    try { await onSubmit(form, close); } catch (err) {
      const box = form.querySelector('.error-box'); box.textContent = err.message; box.classList.remove('hidden');
    } finally { btn.disabled = false; }
  };
  onOpen?.(form);
  setTimeout(() => form.querySelector('input:not([type=hidden]):not([type=checkbox]),select,textarea')?.focus(), 30);
  return { form, close };
}

export function confirmBox(title, text, okText = 'Delete') {
  return new Promise((resolve) => {
    let ok = false;
    const m = modal(title, `<p>${esc(text)}</p>`, { submitText: okText, danger: true, onSubmit: (f, close) => { ok = true; close(); resolve(true); } });
    const obs = new MutationObserver(() => { if (!document.body.contains(m.form)) { obs.disconnect(); if (!ok) resolve(false); } });
    obs.observe(document.body, { childList: true });
  });
}

export function opts(list, selected, { blank = true, blankText = '' } = {}) {
  const vals = (list || []).map((x) => (typeof x === 'string' ? { value: x } : x));
  let has = false;
  const o = vals.map((x) => {
    const sel = x.value === selected; if (sel) has = true;
    return `<option value="${esc(x.value)}"${sel ? ' selected' : ''}${x.orange ? ' style="color:#c2570c;font-weight:600"' : ''}>${esc(x.value)}${x.orange ? ' *' : ''}</option>`;
  }).join('');
  const extra = selected && !has ? `<option value="${esc(selected)}" selected>${esc(selected)}</option>` : '';
  return (blank ? `<option value="">${esc(blankText)}</option>` : '') + extra + o;
}
export const listVals = (key) => state.lists[key] || [];

export function formData(form) {
  const o = {};
  for (const el of form.querySelectorAll('[name]')) {
    if (el.type === 'checkbox') o[el.name] = el.checked;
    else if (el.type === 'radio') { if (el.checked) o[el.name] = el.value; }
    else o[el.name] = el.value;
  }
  return o;
}

export function badges(c) {
  return `<span class="badges">${c.is_obm ? '<span class="badge b-obm">OBM</span>' : ''}${c.is_medicare ? '<span class="badge b-med">Medicare</span>' : ''}${c.medi_cal ? '<span class="badge b-mc">Medi-Cal</span>' : ''}</span>`;
}

export const isAdmin = () => state.user?.role === 'admin';
// v79: is this row mine? By user ID; old rows without an ID: by name
const nmk = (v) => String(v || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[đĐ]/g, 'd').replace(/\s+/g, ' ').trim().toLowerCase();
export const isMine = (r, idKey = 'created_by_id', nameKey = 'created_by') =>
  r?.[idKey] !== null && r?.[idKey] !== undefined ? String(r[idKey]) === String(state.user?.id) : nmk(r?.[nameKey]) === nmk(state.user?.display_name);
export const isBO = () => state.user?.role === 'backoffice';
// admin or Back office: may edit / delete / add a reminder on anybody's note
export const canAllNotes = () => isAdmin() || isBO();

// live phone formatting on blur
document.addEventListener('focusout', (e) => {
  if (e.target.matches?.('input[data-phone]')) e.target.value = fmtPhone(e.target.value);
  if (e.target.matches?.('input[data-ssn]')) e.target.value = fmtSSN(e.target.value);
});
document.addEventListener('focusout', (e) => {
  if (!e.target.matches?.('input[data-date]')) return;
  const t = e.target.value.trim();
  let m = t.match(/^(\d{2})(\d{2})(\d{4}|\d{2})$/) || t.match(/^(\d{1,2})[/.-](\d{1,2})[/.-](\d{2}|\d{4})$/); // v68: 011527 and 01152027 both work
  if (m) {
    let y = m[3]; if (y.length === 2) y = (Number(y) > 40 ? '19' : '20') + y;
    e.target.value = `${m[1].padStart(2, '0')}/${m[2].padStart(2, '0')}/${y}`;
    e.target.dispatchEvent(new Event('input', { bubbles: true }));   // v74: the kept draft gets the MM/DD/YYYY form too
  }
});

document.addEventListener('input', (e) => { e.target.classList?.remove('bad'); });

// v74: a calendar on every date box. Type 011526 / 01152026 / 1/15/26 as before, or click the calendar icon at the right.
// v81: Pub Club's own calendar (the Chrome one opened far from the box the first time). It always opens right under the box,
// looks the same on every computer and phone. Reminder boxes also get quick buttons: Tomorrow, +1 week, +2 weeks, +1 month.
// (Quick double-click editors in the tracker tables keep typing only: they save as soon as you leave the box.)
const CAL_QUICK = '[name=rdate],[name=date],[name=task_date],.free-date,[data-quick]';
let calEl = null; let calFor = null; let calMonth = null;
const isoOf = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
const localOf = (iso) => { const [y, m, d] = iso.split('-').map(Number); return new Date(y, m - 1, d); };
function calClose() { calEl?.remove(); calEl = null; calFor = null; }
function calPick(iso) {
  const el = calFor; calClose(); if (!el) return;
  if (iso) { const [y, m, d] = iso.split('-'); el.value = `${m}/${d}/${y}`; } else el.value = '';
  el.classList.remove('bad');
  el.dispatchEvent(new Event('input', { bubbles: true })); el.dispatchEvent(new Event('change', { bubbles: true }));
  el.focus();
}
function calDraw() {
  const today = todayISO(); const v = calFor.value.trim().match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/);
  const sel = v ? `${v[3]}-${v[1].padStart(2, '0')}-${v[2].padStart(2, '0')}` : '';
  const y = calMonth.getFullYear(); const m = calMonth.getMonth();
  const start = new Date(y, m, 1 - new Date(y, m, 1).getDay());
  let cells = '';
  for (let i = 0; i < 42; i++) {
    const d = new Date(start.getFullYear(), start.getMonth(), start.getDate() + i); const iso = isoOf(d);
    cells += `<button type="button" data-d="${iso}" class="${d.getMonth() !== m ? 'o' : ''} ${iso === today ? 't' : ''} ${iso === sel ? 's' : ''}">${d.getDate()}</button>`;
  }
  const quick = calFor.matches(CAL_QUICK) ? `<div class="cal-q">${[[1, 'Tomorrow'], [7, '+1 week'], [14, '+2 weeks'], ['m', '+1 month']].map(([n, l]) => `<button type="button" data-q="${n}">${l}</button>`).join('')}</div>` : '';
  const years = []; for (let k = y - 100; k <= y + 10; k++) years.push(k);
  calEl.innerHTML = `<div class="cal-h"><button type="button" data-mv="-1" aria-label="Previous month">‹</button>
      <span><select data-cm aria-label="Month">${['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'].map((x, i) => `<option value="${i}" ${i === m ? 'selected' : ''}>${x}</option>`).join('')}</select>
      <select data-cy aria-label="Year">${years.map((k) => `<option ${k === y ? 'selected' : ''}>${k}</option>`).join('')}</select></span>
      <button type="button" data-mv="1" aria-label="Next month">›</button></div>${quick}
    <div class="cal-g">${['Su', 'Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa'].map((w) => `<b>${w}</b>`).join('')}${cells}</div>
    <div class="cal-f"><button type="button" data-clear>Clear</button><button type="button" data-today>Today</button></div>`;
}
function calPlace() {
  if (!calEl || !calFor) return;
  const r = calFor.getBoundingClientRect(); const w = calEl.offsetWidth; const h = calEl.offsetHeight;
  let left = Math.min(Math.max(8, r.left), window.innerWidth - w - 8);
  let top = r.bottom + 4; if (top + h > window.innerHeight - 8 && r.top - h - 4 > 8) top = r.top - h - 4;   // no room below: above the box
  calEl.style.left = Math.round(left) + 'px'; calEl.style.top = Math.round(top) + 'px';
}
function calOpen(el) {
  calClose(); calFor = el;
  const v = el.value.trim().match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/);
  const base = v ? new Date(+v[3], +v[1] - 1, 1) : localOf(todayISO());
  calMonth = new Date(base.getFullYear(), base.getMonth(), 1);
  calEl = document.createElement('div'); calEl.className = 'calbox'; calEl.setAttribute('role', 'dialog');
  document.body.appendChild(calEl); calDraw(); calPlace();
  calEl.addEventListener('mousedown', (e) => { if (!e.target.closest('select')) e.preventDefault(); });   // keep the focus in the date box
  calEl.addEventListener('change', (e) => {
    if (e.target.matches('[data-cm],[data-cy]')) { calMonth = new Date(+calEl.querySelector('[data-cy]').value, +calEl.querySelector('[data-cm]').value, 1); calDraw(); }
  });
  calEl.addEventListener('click', (e) => {
    const b = e.target.closest('button'); if (!b) return;
    if (b.dataset.mv) { calMonth = new Date(calMonth.getFullYear(), calMonth.getMonth() + Number(b.dataset.mv), 1); calDraw(); return; }
    if (b.dataset.d) return calPick(b.dataset.d);
    if ('today' in b.dataset) return calPick(todayISO());
    if ('clear' in b.dataset) return calPick('');
    if (b.dataset.q) {
      const d = localOf(todayISO());
      if (b.dataset.q === 'm') d.setMonth(d.getMonth() + 1); else d.setDate(d.getDate() + Number(b.dataset.q));
      return calPick(isoOf(d));
    }
  });
}
document.addEventListener('mousedown', (e) => {
  if (calEl && !calEl.contains(e.target) && e.target !== calFor) calClose();
  const el = e.target;
  if (!el.matches?.('input[data-date]:not(.cell-ed):not([disabled]):not([readonly])')) return;
  const r = el.getBoundingClientRect(); if (e.clientX < r.right - 24) return;   // only the icon area
  e.preventDefault();
  if (calEl && calFor === el) { calClose(); return; }
  el.focus(); calOpen(el);
});
document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && calEl) { e.stopPropagation(); calClose(); } }, true);
document.addEventListener('input', (e) => { if (calEl && e.target === calFor) calClose(); });
window.addEventListener('resize', calClose);
document.addEventListener('scroll', (e) => { if (calEl && !calEl.contains(e.target)) calPlace(); }, true);
window.addEventListener('hashchange', calClose);

// v81: errors of the web page are sent to the server (Settings > Security > Errors) - at most 10 per page load, the same one once
const errSeen = new Set();
function reportError(message, stack) {
  try {
    if (!state.user || errSeen.size >= 10) return;
    const msg = String(message || '').slice(0, 500); if (!msg || /ResizeObserver loop|Script error\.?$/.test(msg) || errSeen.has(msg)) return;
    errSeen.add(msg);
    fetch('/api/client-error', { method: 'POST', credentials: 'same-origin', headers: { 'x-pb': '1', 'x-pb-bg': '1', 'content-type': 'application/json', ...(window.PB_CHAT_APP ? { 'x-pb-app': 'chat' } : {}) },
      body: JSON.stringify({ message: msg, stack: String(stack || '').slice(0, 2000), page: (location.hash || '#/').replace(/\/\d+/g, '/:id').slice(0, 120) }) }).catch(() => {});
  } catch { /* never break the page */ }
}
window.addEventListener('error', (e) => { if (e.error || e.message) reportError(e.message || e.error?.message, e.error?.stack); });
window.addEventListener('unhandledrejection', (e) => {
  const r = e.reason; if (r instanceof ApiError) return;   // server answers (wrong data, no rights...) are shown already
  reportError(r?.message || String(r), r?.stack);
});
// v81: phone layout (same width as the CSS / Chat)
export const isPhone = () => window.matchMedia('(max-width: 760px)').matches;

// v74: unsent text is kept while you move around (this browser tab only). Leave a note half-written, open another page,
// press Back: the note is still there. Sent / saved = the draft is removed. Not kept: passwords, SSN / ID boxes, search boxes,
// Keep, Chat, Settings, and boxes that already have a value.
const DKEY = 'pc.draft:';
const draftOff = (el) => !el.closest?.('#page') || el.closest('[data-nodraft]') || el.matches('[type=password],[type=search],[type=hidden],[type=checkbox],[type=radio],[type=file],[data-ssn],[autocomplete=off],.cell-ed,.sh-ed')
  || /^#\/(keep|chat|settings|admin|password)/.test(location.hash)
  || (el.tagName !== 'TEXTAREA' && !(el.form || el.closest('form'))?.querySelector('textarea'));   // boxes next to a note box only (e.g. Remind Me On)
function draftId(el) {
  const f = el.form || el.closest('form');
  const fi = f ? (f.id || 'f' + [...document.querySelectorAll('#page form')].indexOf(f)) : 'x';
  const n = el.name || el.id || (el.dataset.k ? `${el.dataset.k}:${el.dataset.i || ''}` : '');
  return n ? `${DKEY}${state.user?.id || 0}:${location.hash}|${fi}|${n}` : null;   // v79: drafts belong to the user who typed them
}
// v79: LOGOUT removes every kept draft (nobody else using this computer sees them)
export function clearDrafts() {
  try { for (let i = sessionStorage.length - 1; i >= 0; i--) { const k = sessionStorage.key(i); if (k && k.startsWith(DKEY)) sessionStorage.removeItem(k); } } catch { /* private mode */ }
}
document.addEventListener('input', (e) => {
  const el = e.target; if (!el.matches?.('input,textarea') || draftOff(el)) return;
  el.classList.remove('drafted');
  const id = draftId(el); if (!id) return;
  try { if (el.value.trim()) sessionStorage.setItem(id, el.value); else sessionStorage.removeItem(id); } catch { /* private mode */ }
});
document.addEventListener('submit', (e) => {
  for (const el of e.target.querySelectorAll?.('input,textarea') || []) { const id = draftId(el); if (id) try { sessionStorage.removeItem(id); } catch { /* */ } }
}, true);
export function restoreDrafts(root) {
  if (!root) return;
  watchDrafts();
  for (const el of root.querySelectorAll('input,textarea')) {
    if (el.value || el.disabled || draftOff(el)) continue;
    const id = draftId(el); if (!id) continue;
    let v = null; try { v = sessionStorage.getItem(id); } catch { /* */ }
    if (v) { el.value = v; el.classList.add('drafted'); el.title = el.title || 'Not saved yet - kept from before'; }
  }
}
// pages that redraw part of themselves (client page after saving a policy, folder page...) get their drafts back too.
// v79: only changes INSIDE the page are watched (not Chat, animations, toasts...), and at most ~4 times a second: lighter on slow computers.
let draftT = null; let draftObs = null; let draftBox = null;
function watchDrafts() {
  const box = document.getElementById('page');
  if (!box || box === draftBox) return;
  draftObs?.disconnect();
  draftBox = box;
  draftObs = new MutationObserver((list) => {
    if (!list.some((m) => [...m.addedNodes].some((n) => n.nodeType === 1))) return;   // text changes only: nothing to restore
    if (draftT) return;
    draftT = setTimeout(() => { draftT = null; restoreDrafts(draftBox); }, 250);
  });
  draftObs.observe(box, { childList: true, subtree: true });
}

// short name of a person / agent shown in tables: the first word ("Nina Ngọc Nguyễn" -> "Nina", "Hari Đinh" -> "Hari")
// v79: nicknames (Hải = Hari ...) come from Settings > Rules
export const shortName = (n) => { const w = String(n || '').trim().split(/\s+/)[0] || ''; return w ? RX.aliasOf(rules(), w) : w; };
// the rules of Settings > Rules (sent with /me); the usual values until they arrive
export const rules = () => state.rules || (state.rules = RX.mergeRules(null));
