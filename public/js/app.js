// App shell: login, top menu, router.
import { state, api, GET, esc, toast, modal, formData, restoreDrafts, clearDrafts, setTitle } from './core.js';
import * as P from './pages.js';
import { clientPage, householdView } from './client.js';
import { clientForm } from './forms.js';
import { adminPage, adminSwitch } from './admin.js';
import { trangPage, resourcesPage } from './work.js';
import { homePage } from './home.js';
import { applyTheme, themePicker } from './buddy.js';
import { searchPage } from './search.js';
import { medicarePage, folderPage, folderForm, trustPage, lifePage, viewAll, commissionPage } from './track.js';
import { keepPage } from './keep.js';
import { planningsPage, planDocPage } from './plannings.js';
import { verifPage } from './verif.js';
import * as Chat from './chat/chat.js';

const root = document.getElementById('root');

const MENU = [
  ['home', 'Home'], ['obm', 'OBM'], ['medicare', 'Medicare'], ['trang', 'Trang'], ['trust', 'Trust & ITIN'], ['life', 'Life & IRA'],
  ['verif', 'Letters'], ['plannings', 'Taxes'], ['resources', 'Resources'], ['reminders', 'Reminders'], ['search', 'Search'], ['chat', 'Chat'],
  ['reports', 'Reports'], ['keep', 'Keep'],   // v69: the last two sit in the right corner (gap before them)
];
const MENU_RIGHT = ['reports', 'keep'];
// v81: the bar at the bottom of a phone (flat, words only)
const MNAV = [['home', 'Home'], ['obm', 'OBM'], ['medicare', 'Medicare'], ['reminders', 'Reminders'], ['chat', 'Chat']];

function shell() {
  root.innerHTML = `
  <header class="topbar"><div class="inner">
    <a class="brand" href="#/home"><img src="/img/logo-full.png" alt="First Source"><span>Pub Club</span></a>
    <div class="userbox">
      <div class="welcome">Welcome ${esc(state.user.display_name)}</div>
      <div class="ulinks"><a href="#" id="thmLink">Màu menu</a>${state.user.role === 'admin' ? '<a href="#/settings">Settings</a>' : ''}<a href="#/password">Change password</a><button class="logout" id="logoutBtn">LOGOUT</button></div>
    </div>
  </div></header>
  <div class="menubar"><nav class="nav">${MENU.filter(([k]) => !['reports', 'verif'].includes(k) || state.user.role === 'admin').map(([k, l]) => `${k === 'reports' || (k === 'keep' && state.user.role !== 'admin') ? '<span class="navgap"></span>' : ''}<a href="#/${k}" data-nav="${k}">${l}${k === 'reminders' ? '<span class="count hidden" id="remCount"></span>' : ''}${k === 'trang' ? `<span class="count" id="trangCount">${state.trang ? `(${state.trang})` : ''}</span>` : ''}${k === 'chat' ? '<span class="count chatn hidden" id="chatCount"></span>' : ''}</a>`).join('')}</nav></div>
  <header class="mtop"><a class="mbrand" href="#/home"><img src="/img/icon-192.png" alt=""><span>Pub Club</span></a><span class="sp"></span><button type="button" class="mmenu" id="mMenu">Menu</button></header>
  <div id="annBar"></div>
  <main class="page" id="page"></main>
  <nav class="mnav" id="mNav">${MNAV.map(([k, l]) => `<a href="#/${k}" data-nav="${k}">${l}${k === 'reminders' ? '<span class="n hidden" data-remn></span>' : ''}${k === 'chat' ? '<span class="n chatn hidden" data-chatn></span>' : ''}</a>`).join('')}</nav>
  <div class="mdrawer hidden" id="mDrawer"><div class="mpanel"><div class="mu"><b>${esc(state.user.display_name)}</b> <span class="muted small">${esc(state.user.role)}</span><button type="button" class="link" data-mclose style="float:right">Close</button></div>
    ${MENU.filter(([k]) => !['reports', 'verif'].includes(k) || state.user.role === 'admin').map(([k, l]) => `<a href="#/${k}" data-nav="${k}">${l}${k === 'trang' ? `<span class="count">${state.trang ? state.trang : ''}</span>` : ''}</a>`).join('')}
    <div class="mg"></div>${state.user.role === 'admin' ? '<a href="#/settings">Settings</a>' : ''}<a href="#/password">Change password</a><a href="#" data-mlogout class="danger">Logout</a></div></div>
  <div class="ver">Pub Club v94</div>`;
  const logout = async () => { await api('POST', '/logout').catch(() => {}); clearDrafts(); location.hash = ''; loginScreen(); };
  document.getElementById('logoutBtn').onclick = logout;
  // v81: phone - Menu = every page + Settings / password / logout
  const dr = document.getElementById('mDrawer');
  document.getElementById('mMenu').onclick = () => dr.classList.remove('hidden');
  dr.onclick = (e) => {
    if (e.target.closest('[data-mlogout]')) { e.preventDefault(); logout(); return; }
    if (e.target === dr || e.target.closest('[data-mclose]') || e.target.closest('a')) dr.classList.add('hidden');
  };
  // v85: each person picks the menu color
  document.getElementById('thmLink')?.addEventListener('click', (e) => { e.preventDefault(); themePicker(e.currentTarget, state.prefs?.theme || 'pill', (t) => {
    state.prefs = { ...(state.prefs || {}), theme: t }; applyTheme(t); api('PUT', '/me/prefs', { theme: t }).catch((x) => toast(x.message, true)); }); });
  updateRemCount();
  Chat.start().catch((e) => console.warn('chat', e));
}

export function updateRemCount(n) {
  if (n !== undefined) state.due = n;
  document.querySelectorAll('[data-remn]').forEach((b) => { b.textContent = state.due || ''; b.classList.toggle('hidden', !state.due); });
  const el = document.getElementById('remCount');
  if (!el) return;
  el.textContent = `(${state.due})`; el.classList.toggle('hidden', !state.due);
}

function loginScreen(msg) {
  Chat.stop();
  setTitle(window.PB_CHAT_APP ? 'Chat' : 'Pub Club');
  document.body.classList.remove('chat-on');
  state.user = null;
  // v94: split sign-in page (blue brand panel + form); on a narrow screen the panel becomes a top bar
  const appName = window.PB_CHAT_APP ? 'Pub Club Chat' : 'Pub Club';
  root.innerHTML = `<div class="si-wrap">
    <div class="si-brand">
      <div class="si-co"><img src="/img/logo.png" alt=""><span>First Source</span></div>
      <div class="si-name"><div class="si-title">${appName}</div><i></i><p>Internal workspace for the First Source team.</p></div>
      <div class="si-note">Authorized staff only</div>
    </div>
    <div class="si-main"><form class="si-form" novalidate>
      <h1>Sign in</h1><div class="si-sub">Use your Pub Club account.</div>
      <div class="error-box hidden"></div>
      <label for="si-user">Username</label>
      <input id="si-user" type="text" name="username" autocomplete="username" autocapitalize="off">
      <label for="si-pw">Password</label>
      <div class="si-pw"><input id="si-pw" type="password" name="password" autocomplete="current-password"><button type="button" class="si-eye" tabindex="-1" title="Hiện / ẩn mật khẩu" aria-label="Show or hide password"><svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7-10-7-10-7Z"/><circle cx="12" cy="12" r="3"/></svg></button></div>
      <button class="si-btn">Sign in</button>
      ${window.PB_CHAT_APP ? '' : '<a href="#" id="setupLink">First time setup</a>'}
    </form></div></div>`;
  const form = root.querySelector('form');
  form.querySelector('.si-eye')?.addEventListener('click', () => { form.password.type = form.password.type === 'password' ? 'text' : 'password'; });
  const err = form.querySelector('.error-box');
  if (msg) { err.textContent = msg; err.classList.remove('hidden'); }
  form.username.focus();
  form.onsubmit = async (e) => {
    e.preventDefault();
    err.classList.add('hidden');
    try { await api('POST', '/login', formData(form)); await boot(); } catch (ex) { err.textContent = ex.message; err.classList.remove('hidden'); form.password.value = ''; form.password.focus(); }
  };
  const ib = document.getElementById('instBtn'); if (ib) ib.onclick = () => { window.PB_INSTALL.prompt(); window.PB_INSTALL = null; ib.remove(); };
  const sl = document.getElementById('setupLink');
  if (sl) sl.onclick = (e) => {
    e.preventDefault();
    modal('Create the first admin', `<div class="fields" style="grid-template-columns:1fr">
      <label class="f"><span>Setup code (from Netlify)</span><input type="password" name="code"></label>
      <label class="f"><span>Username</span><input type="text" name="username"></label>
      <label class="f"><span>Display name</span><input type="text" name="display_name"></label>
      <label class="f"><span>Password (8+ characters)</span><input type="password" name="password"></label></div>`,
    { submitText: 'Create admin', onSubmit: async (f, close) => { await api('POST', '/setup', formData(f)); close(); toast('Admin created - please sign in'); } });
  };
}

window.addEventListener('pb:signout', async () => { await api('POST', '/logout').catch(() => {}); clearDrafts(); location.hash = window.PB_CHAT_APP ? '#/chat' : ''; loginScreen(); });
window.addEventListener('pb:logout', () => { if (state.user) loginScreen('Your session ended - please sign in again.'); });

// v75: the browser tab name for each page (a client page changes it to its Client # once loaded)
const TAB = { home: 'Home', obm: 'OBM', clients: 'OBM', client: 'Client', medicare: 'Medicare', trang: 'Trang', trust: 'Trust', life: 'Life',
  verif: 'Letters', plannings: 'Taxes', resources: 'Resources', reminders: 'Reminders', search: 'Search', chat: 'Chat', reports: 'Reports',
  keep: 'Keep', password: 'Password', settings: 'Settings', admin: 'Settings' };
function tabName(a, b, c) {
  if (a === 'obm' && b === 'new') return 'New client';
  if (a === 'medicare' && b === 'new') return 'New folder';
  if (a === 'medicare' && b === 'folder' && c) return decodeURIComponent(c);
  if (a === 'search' && b) return 'Search: ' + decodeURIComponent(b);
  return TAB[a] || 'Pub Club';
}

// Each visit draws into its own fresh box. If an older page is still loading when the user
// clicks another menu, its late code only touches its own (now hidden) box, never the new page.
let routeNo = 0;
let lastA = '';
async function route() {
  if (!state.user) return;
  const main = document.getElementById('page');
  if (!main) return;
  const my = ++routeNo;
  // v82: Settings -> another part of Settings: only the right side changes, the page stays where it is
  {
    const [a0, b0] = (location.hash.replace(/^#\/?/, '') || '').split('/');
    if (a0 === 'settings' && lastA === 'settings' && state.user.role === 'admin' && main.querySelector('.set-layout')) {
      setTitle(tabName(a0, b0));
      try { if (await adminSwitch(b0 || 'users')) return; } catch (e) { if (e.status === 401) return; console.error(e); }
    }
  }
  const page = document.createElement('div');
  main.replaceChildren(page);
  main.classList.remove('wide', 'trk', 'w13', 'keepw');
  const parts = (location.hash.replace(/^#\/?/, '') || (window.PB_CHAT_APP ? 'chat' : 'home')).split('/');
  if (window.PB_CHAT_APP && parts[0] !== 'chat') { location.hash = '#/chat'; return; }
  const [a, b, c] = parts;
  lastA = a;
  setTitle(tabName(a, b, c));   // v75: client / folder pages put their number in after loading
  if (a !== 'chat') Chat.leavePage();
  document.querySelectorAll('[data-nav]').forEach((n) => n.classList.toggle('active', n.dataset.nav === a || (a === 'client' && n.dataset.nav === 'obm') || (a === 'clients' && n.dataset.nav === 'obm')));
  document.body.dataset.page = a;   // v81: phone CSS (Chat full screen, ...)
  window.scrollTo(0, 0);
  page.innerHTML = '<div class="empty">Loading…</div>';
  try {
    if (a === 'home') await homePage(page);
    else if (a === 'clients') await P.clientsPage(page, {});
    else if (a === 'obm' && b === 'new') await clientForm(page, { kind: 'OBM' });
    else if (a === 'medicare' && b === 'new') await folderForm(page);
    else if (a === 'medicare' && b === 'all') await viewAll(page, 'mc');
    else if (a === 'medicare' && b === 'commission' && state.user.role === 'admin') await commissionPage(page);
    else if (a === 'medicare' && b === 'folder' && parts[3] === 'edit') await folderForm(page, c);
    else if (a === 'medicare' && b === 'folder') await folderPage(page, c);
    else if (a === 'medicare') await medicarePage(page);
    else if (a === 'trust' && b === 'all') await viewAll(page, c);
    else if (a === 'trust') await trustPage(page);
    else if (a === 'life' && b === 'all') await viewAll(page, 'la');
    else if (a === 'life') await lifePage(page);
    else if (a === 'obm') await P.clientsPage(page, { cov: 'OBM' });
    else if (a === 'client' && c === 'edit') await clientForm(page, { id: b });
    else if (a === 'client' && c === 'household') await householdView(page, b);
    else if (a === 'client' && c === 'person') await clientPage(page, b, undefined, parts[3]);
    else if (a === 'client') await clientPage(page, b);
    else if (a === 'reminders') await P.remindersPage(page);
    else if (a === 'reports' && state.user.role === 'admin') await P.reportsPage(page);
    else if (a === 'search') await searchPage(page, b ? decodeURIComponent(b) : '');
    else if (a === 'chat') await Chat.chatPage(page, b, c);
    else if (a === 'trang') await trangPage(page);
    else if (a === 'keep') await keepPage(page, b, c);
    else if (a === 'verif' && state.user.role === 'admin') await verifPage(page);
    else if (a === 'plannings' && b && c === 'doc') await planDocPage(page, b);
    else if (a === 'plannings') await planningsPage(page);
    else if (a === 'resources') await resourcesPage(page, b);
    else if (a === 'password') P.passwordPage(page);
    else if ((a === 'settings' || a === 'admin') && state.user.role === 'admin') await adminPage(page, b || 'users');
    else page.innerHTML = '<div class="empty"><h2>Page not found</h2></div>';
    if (my === routeNo) restoreDrafts(page);   // v74: unsent notes come back
  } catch (e) {
    if (e.status === 401 || my !== routeNo) return; // left this page already - ignore
    console.error(e);
    (main.contains(page) ? page : main).innerHTML = `<div class="empty"><h2>Could not load</h2><p>${esc(e.message)}</p></div>`;
  }
}

async function boot() {
  try {
    const me = await GET('/me');
    state.user = me.user; state.prefs = me.prefs || { theme: 'pill', buddy: 'cat' }; applyTheme(state.prefs.theme); document.documentElement.dataset.pct = state.prefs.pct || 'classic'; try { localStorage.setItem('pc-pct', state.prefs.pct || 'classic'); } catch {} state.lists = me.lists; state.agents = me.agents || []; state.due = me.due_reminders; state.trang = me.trang_open; state.errorsOpen = me.errors_open || 0;
    if (me.rules) state.rules = me.rules;   // v79: Settings > Rules
  } catch { return loginScreen(); }
  shell();
  route();
}

export async function refreshLists() {
  const me = await GET('/me');
  state.lists = me.lists; state.agents = me.agents || state.agents; if (me.rules) state.rules = me.rules; updateRemCount(me.due_reminders);
}

window.addEventListener('hashchange', route);
window.addEventListener('pb:reroute', () => route());   // v79: after Undo the page is drawn again
// service worker: Chat notifications (Web Push) + "Install as app"
if ('serviceWorker' in navigator) navigator.serviceWorker.register('/sw.js').catch(() => {});
boot();
