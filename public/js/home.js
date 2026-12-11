// Home page: greeting, leaderboard, goals / Năm nay / poll / quiz, Back Office Hero + Office Important, work schedule (sched.js), employee phones.
import { api, GET, esc, toast, modal, confirmBox, formData, fmtDate, isAdmin, state, crown } from './core.js';
import { buddyHtml, buddyPicker } from './buddy.js';
import { schedule } from './sched.js';

// v81 phone: every page as a flat grid of words at the top of Home (the bar at the bottom has Home, OBM, Medicare, Reminders, Chat)
const HOME_GRID = [['trang', 'Trang'], ['trust', 'Trust & ITIN'], ['life', 'Life & IRA'], ['plannings', 'Taxes'], ['resources', 'Resources'],
  ['search', 'Search'], ['verif', 'Letters'], ['keep', 'Keep']];
// ===================== v84 Home =====================
// v85: the buddy (buddy.js) replaces the cat
const QUOTES = ['Coffee first. Then we save the world, one renewal at a time.', 'Hôm nay mình không lười, mình chỉ đang ở chế độ tiết kiệm pin.',
  'Deadlines are like cats: they show up exactly when you are not ready.', 'Done is better than perfect. Perfect is also nice, but done.',
  'Mỗi cuộc gọi follow-up là một hạt giống. Có hạt nảy mầm, có hạt… gọi lại sau.', 'Small steps every day. Also snacks.',
  'Kiên nhẫn là khi khách đọc sai số điện thoại 3 lần mà mình vẫn cười.', 'Good things come to those who follow up.',
  'A clear desk is a sign of a very full drawer.', 'Hôm nay làm tốt, mai làm tốt hơn, cuối tuần thì nghỉ cho đã.',
  'Be the reason a client says: wow, that was easy.', 'The best time to send the letter was yesterday. The second best is before 5 PM.'];
const POLL_EX = [['Trưa nay ăn gì?', ['Phở', 'Cơm tấm', 'Bánh mì', 'Bún bò']], ['Thứ 6 uống gì?', ['Trà sữa', 'Cà phê sữa đá', 'Nước mía', 'Sinh tố']],
  ['Chiều nay ăn vặt gì?', ['Bánh tráng trộn', 'Chè', 'Trái cây', 'Donut']], ['Tiệc cuối năm: lẩu hay BBQ?', ['Lẩu Thái', 'Lẩu nấm', 'Korean BBQ', 'Buffet hải sản']],
  ['Team outing tháng 12 đi đâu?', ['Big Bear', 'Laguna Beach', 'Bowling', 'Karaoke']], ['Nhạc trong office hôm nay?', ['Bolero', 'Nhạc Hoa lời Việt', 'Pop US-UK', 'Lofi chill']],
  ['Tiệc Giáng sinh mặc màu gì?', ['Đỏ', 'Xanh lá', 'Trắng', 'Ugly sweater']], ['Sinh nhật: bánh gì?', ['Bánh kem dâu', 'Bánh flan', 'Tiramisu', 'Bánh bò']]];
const COLORS = ['#6a3fb5', '#c2185b', '#d9822b', '#2e7d32', '#1b6a9c', '#8e6bd0', '#00897b', '#b45f06'];
const colorOf = (id) => COLORS[Math.abs(Number(id) || 0) % COLORS.length];
const LA = (o) => new Intl.DateTimeFormat('en-US', { timeZone: 'America/Los_Angeles', ...o });
const WX_ICO = {
  sun: '<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="5" fill="#f6b51e"/><g stroke="#f6b51e" stroke-width="2" stroke-linecap="round"><path d="M12 2v2.5M12 19.5V22M2 12h2.5M19.5 12H22M4.9 4.9l1.8 1.8M17.3 17.3l1.8 1.8M4.9 19.1l1.8-1.8M17.3 6.7l1.8-1.8"/></g></svg>',
  part: '<svg viewBox="0 0 24 24"><circle cx="9" cy="9" r="4.2" fill="#f6b51e"/><path d="M8 19h10a3.6 3.6 0 000-7.2 5 5 0 00-9.6 1.3A3 3 0 008 19z" fill="#cfdceb" stroke="#9fb6cc" stroke-width="1"/></svg>',
  cloud: '<svg viewBox="0 0 24 24"><path d="M6.5 19h11a4 4 0 00.3-8 6 6 0 00-11.4 1.4A3.4 3.4 0 006.5 19z" fill="#cfdceb" stroke="#9fb6cc" stroke-width="1"/></svg>',
  rain: '<svg viewBox="0 0 24 24"><path d="M6.5 15h11a4 4 0 00.3-8 6 6 0 00-11.4 1.4A3.4 3.4 0 006.5 15z" fill="#b9c9da" stroke="#8ea7bf" stroke-width="1"/><path d="M8 18l-1 3M12 18l-1 3M16 18l-1 3" stroke="#4a90d9" stroke-width="1.8" stroke-linecap="round"/></svg>',
};
const wxOf = (c) => (c === 0 ? ['sun', 'Nắng'] : c <= 2 ? ['part', 'Nắng, ít mây'] : c === 3 ? ['cloud', 'Nhiều mây'] : c <= 48 ? ['cloud', 'Sương mù']
  : c <= 67 || (c >= 80 && c <= 82) ? ['rain', 'Mưa'] : c >= 95 ? ['rain', 'Giông'] : ['cloud', 'Mây']);
const lsGet = (k) => { try { return JSON.parse(localStorage.getItem(k) || 'null'); } catch { return null; } };
const lsSet = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* private mode */ } };

// weather in Westminster, CA (Open-Meteo, free, no key), kept 30 minutes in this browser
async function weather() {
  const c = lsGet('pb_wx');
  if (c && Date.now() - c.at < 30 * 60000) return c.v;
  const r = await fetch('https://api.open-meteo.com/v1/forecast?latitude=33.7592&longitude=-117.994&current=temperature_2m,weather_code&daily=temperature_2m_max,temperature_2m_min&temperature_unit=fahrenheit&timezone=America%2FLos_Angeles&forecast_days=1');
  if (!r.ok) throw new Error('wx');
  const d = await r.json();
  const v = { t: Math.round(d.current.temperature_2m), c: d.current.weather_code, hi: Math.round(d.daily.temperature_2m_max[0]), lo: Math.round(d.daily.temperature_2m_min[0]) };
  lsSet('pb_wx', { at: Date.now(), v });
  return v;
}

// deadlines shown only while they are coming (mm/dd)
function countdowns(today) {
  const t = new Date(today + 'T12:00:00'); const y = t.getFullYear(); const m = t.getMonth() + 1;
  const D = (yy, mm, dd) => new Date(`${yy}-${String(mm).padStart(2, '0')}-${String(dd).padStart(2, '0')}T12:00:00`);
  const left = (d) => Math.round((d - t) / 864e5);
  const oeEnd = m >= 11 ? D(y + 1, 1, 31) : D(y, 1, 31);
  const list = [
    { from: D(y, 10, 15), to: D(y, 12, 7), title: 'Hết AEP Medicare', cls: '' },
    { from: D(y, 11, 1), to: D(y, 12, 31), title: `Covered CA cho 01/01/${y + 1}`, cls: 'blue' },
    { from: m >= 11 ? D(y, 11, 1) : D(y - 1, 11, 1), to: oeEnd, title: 'Hết Open Enrollment Covered CA', cls: 'gray' },
    { from: D(y, 1, 1), to: D(y, 3, 31), title: 'Hết MA OEP (Medicare Advantage)', cls: 'purple' },
  ];
  const fmt = (d) => `${String(d.getMonth() + 1).padStart(2, '0')}/${String(d.getDate()).padStart(2, '0')}`;
  return list.filter((x) => t >= x.from && t <= x.to).map((x) => ({ ...x, days: left(x.to), date: fmt(x.to) }));
}

function leaderCard(L, kudos) {
  if (!L) return '';
  const me = state.user?.id;
  const kb = (c, r) => {
    if (!r.win) return '';
    const k = kudos[`${c.key}|${r.uid}`] || { n: 0, mine: false };
    if (String(r.uid) === String(me)) return k.n ? `<span class="hm-kudo self" title="Lời khen bạn nhận">Khen<i>${k.n}</i></span>` : '';
    return `<button class="hm-kudo ${k.mine ? 'on' : ''}" data-kudo="${c.key}" data-uid="${r.uid}" title="Khen ${esc(r.name)}">Khen<i>${k.n}</i></button>`;
  };
  const cat = (c) => `<div class="ld-cat"><div class="ld-h">${crown(c.key, 22)}<b>${esc(c.title)}</b></div>
    ${c.rows.length ? `<ol class="ld-rows">${c.rows.slice(0, 3).map((r) => { const rk = 1 + c.rows.filter((x) => x.n > r.n).length;
      return `<li class="${r.win ? 'win' : ''} ${r.uid === me ? 'me' : ''}"><span class="ld-r r${rk}">${rk}</span><span class="ld-n">${esc(r.name)}</span><b class="ld-c">${r.n}</b>${kb(c, r)}</li>`; }).join('')}</ol>`
      : '<div class="ld-empty">—</div>'}</div>`;
  const side = (period, title) => `<div class="ld-side"><div class="ld-t">${title}</div><div class="ld-cats">${L.cats.filter((c) => c.period === period).map(cat).join('')}</div></div>`;
  return `<div class="card ld-card hm-ld"><div class="card-head"><h2>Bảng xếp hạng</h2></div>
    <div class="ld-grid">${side('week', `Tuần này <span>${fmtDate(L.week.from).slice(0, 5)} - ${fmtDate(L.week.to).slice(0, 5)}</span>`)}${side('month', `Tháng ${Number(L.month.slice(5, 7))}`)}</div></div>`;
}

function goalsCard(g) {
  const t = g.totals || {};
  const row = (l, k, cls) => { const n = t[k] || 0; const max = g[k] || 1; const pct = Math.min(100, Math.round((n / max) * 100));
    return `<div class="hm-gl ${n >= max ? 'done' : ''}"><span class="l">${l}</span><span class="trk"><i class="${cls}" style="width:${pct}%"></i></span><b>${n}/${max}</b></div>`; };
  return `<div class="card"><div class="card-head"><h2>Mục tiêu tuần</h2>${isAdmin() ? '<button class="link small" data-goals>Edit</button>' : '<span class="small muted">Cả office</span>'}</div>
    <div class="hm-bars">${row('Renew', 'renew', '')}${row('Medicare mới', 'medicare', 'g')}${row('Follow-up', 'followup', 'p')}</div>
    ${g.reward ? `<div class="small muted" style="margin-top:8px">${esc(g.reward)}</div>` : ''}</div>`;
}

// v87: Năm nay (from 10/15): Renew 10/15-01/31, Medicare mới 10/15-12/07, compared with the same day last year
function yearCard(y) {
  if (!y) return '';
  const row = (l, x) => { const pct = x.last ? Math.round(((x.n - x.last) / x.last) * 100) : null;
    const cmp = pct === null ? '<span class="yr"></span>' : `<span class="yr ${pct >= 0 ? 'up' : 'dn'}" title="Cùng ngày năm ngoái: ${x.last}">${pct >= 0 ? '▲' : '▼'} ${Math.abs(pct)}% so với năm ngoái</span>`;
    return `<div class="hm-gl"><span class="l">${l}</span>${cmp}<b>${x.n}</b></div>`; };
  return `<div class="card"><div class="card-head"><h2>Năm nay</h2><span class="small muted">từ ${fmtDate(y.from)}</span></div>
    <div class="hm-bars">${row('Renew', y.renew)}${row('Medicare mới', y.medicare)}</div></div>`;
}

// v87: Back Office Hero (Trang): cases done + lời khen
const HERO_QUICK = ['Cứu bồ!', 'Nhanh như chớp', 'Cảm ơn nhiều nha'];
const whenOf = (ts) => { const d = new Date(ts); const day = LA({ year: 'numeric', month: '2-digit', day: '2-digit' }).format(d); const now = LA({ year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date());
  const y = LA({ year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date(Date.now() - 864e5));
  return day === now ? LA({ hour: 'numeric', minute: '2-digit' }).format(d) : day === y ? 'hôm qua' : day.slice(0, 5); };
const kudoRow = (k, full) => `<div class="boh-k" data-hk="${k.id}"><b>${esc(k.from_name || '')}</b>${esc(k.body)}<small>${full ? LA({ month: '2-digit', day: '2-digit', hour: 'numeric', minute: '2-digit' }).format(new Date(k.created_at)) : whenOf(k.created_at)}</small>${full && (isAdmin() || String(k.from_uid) === String(state.user?.id)) ? ' <button type="button" class="link danger small" data-hkdel>Xóa</button>' : ''}</div>`;
function heroCard(h) {
  if (!h) return '';
  const me = String(h.uid) === String(state.user?.id);
  return `<div class="card" id="heroCard"><div class="card-head"><h2>Back Office Hero</h2><span class="small muted">${esc(h.name)}</span></div>
    <div class="boh-st"><div class="hm-cd purple"><b>${h.week}</b><span>case</span><div>Xong tuần này</div></div><div class="hm-cd purple"><b>${h.month}</b><span>case</span><div>Xong tháng ${h.month_no}</div></div>
      <div class="hm-cd purple" title="Mùa 10/15 - 04/15: xong / tổng case được nhờ"><b>${h.season}</b><span>/ ${h.asked} case</span><div>Xong năm nay</div></div></div>
    ${me ? '' : `<div class="boh-q">${HERO_QUICK.map((q) => `<button type="button" class="btn small" data-hq>${esc(q)}</button>`).join('')}</div>
    <div class="boh-w"><input type="text" id="heroIn" maxlength="200" placeholder="Viết lời khen cho ${esc(String(h.name).split(/\s+/)[0])}…"><button type="button" class="btn primary small" data-hsend>Gửi</button></div>`}
    <div class="boh-l"><div class="card-sub"><span>Lời khen mới nhất</span>${h.kudos_n ? `<button type="button" class="link small" data-hall>View all (${h.kudos_n})</button>` : ''}</div>
      ${h.kudos.map((k) => kudoRow(k)).join('') || '<div class="small muted" style="padding:6px 0">Chưa có lời khen nào — khen phát đầu tiên đi!</div>'}</div></div>`;
}

// v93: Office Important (replaces Bảng dán giấy): everyone can post, nothing expires, only the poster / admin removes it.
const IMP_MAX = 5;
const initialsOf = (n) => String(n || '?').trim().split(/\s+/).map((w) => w[0]).slice(-2).join('').toUpperCase();
function impRow(r, me, admin, ask) {
  const can = admin || String(r.pinned_by) === me;
  if (ask === String(r.id)) return `<div class="imp-it ask" data-imp="${r.id}"><span class="av" style="background:${colorOf(r.pinned_by)}">${esc(initialsOf(r.pinned_name))}</span><span class="tx">Xóa dòng này?</span><span class="acts"><button type="button" class="btn danger small" data-impyes>Xóa</button><button type="button" class="btn small" data-impno>Không</button></span></div>`;
  return `<div class="imp-it ${r.is_new ? 'nw' : ''}" data-imp="${r.id}" data-impopen><span class="av" style="background:${colorOf(r.pinned_by)}">${esc(initialsOf(r.pinned_name))}</span>
    <span class="tx"><b>${esc(String(r.pinned_name || '').split(/\s+/)[0])}</b>${r.is_new ? '<em class="nwb">NEW</em>' : ''}<small>${esc(whenOf(r.created_at))}</small>${esc(r.body).replace(/\n/g, ' ')}</span>${can ? '<button type="button" class="x" data-impdel title="Xóa">×</button>' : '<span></span>'}</div>`;
}
function impCard(imp, draft, ask) {
  const rows = (imp && imp.rows) || []; const me = String(state.user?.id); const admin = isAdmin();
  return `<div class="card" id="impCard"><div class="card-head"><h2>Office Important</h2>${rows.length > IMP_MAX ? `<button type="button" class="link small" data-impall>View all (${rows.length})</button>` : ''}</div>
    <div class="imp-c"><input type="text" id="impIn" maxlength="600" placeholder="Dán thông báo cho cả office…" value="${esc(draft || '')}"><button type="button" class="btn primary small" data-imppost>Dán</button></div>
    <div class="imp-l">${rows.slice(0, IMP_MAX).map((r) => impRow(r, me, admin, ask)).join('') || '<div class="small muted" style="padding:14px 2px">Chưa có gì.</div>'}</div></div>`;
}
function impAll(imp, onChange) {
  const ov = document.createElement('div'); ov.className = 'overlay';
  const me = String(state.user?.id); const admin = isAdmin(); let ask = null;
  const draw = () => { const rows = imp.rows || [];
    ov.innerHTML = `<div class="modal" style="max-width:640px"><h2>Office Important</h2><div class="imp-l imp-pop">${rows.map((r) => impRow(r, me, admin, ask)).join('') || '<div class="small muted" style="padding:14px 2px">Chưa có gì.</div>'}</div><div class="foot"><button type="button" class="btn" data-x>Close</button></div></div>`; };
  const close = () => { ov.remove(); document.removeEventListener('keydown', onKey); };
  const onKey = (e) => { if (e.key === 'Escape') close(); };
  document.addEventListener('keydown', onKey);
  ov.addEventListener('mousedown', (e) => { if (e.target === ov) close(); });
  ov.addEventListener('click', async (e) => {
    const t = e.target; if (t.closest('[data-x]')) { close(); return; }
    const it = t.closest('[data-imp]'); if (!it) return; const id = it.dataset.imp;
    try {
      if (t.closest('[data-impdel]')) { ask = id; draw(); return; }
      if (t.closest('[data-impno]')) { ask = null; draw(); return; }
      if (t.closest('[data-impyes]')) { await api('DELETE', '/chat/important/' + id); imp.rows = imp.rows.filter((r) => String(r.id) !== id); ask = null; onChange(); draw(); return; }
      const r = imp.rows.find((x) => String(x.id) === id);
      if (r && r.is_new) { r.is_new = false; api('POST', '/chat/important/seen', { ids: [Number(id)] }).catch(() => {}); onChange(); draw(); }
    } catch (x) { toast(x.message, true); }
  });
  draw(); document.body.appendChild(ov);
  // everything on screen counts as seen
  const ids = (imp.rows || []).filter((r) => r.is_new).map((r) => Number(r.id));
  if (ids.length) api('POST', '/chat/important/seen', { ids }).then(() => { imp.rows.forEach((r) => { r.is_new = false; }); onChange(); }).catch(() => {});
}

function pollCard(p) {
  if (!p) return isAdmin() ? '<div class="card"><div class="card-head"><h2>Bình chọn</h2><button class="link small" id="askBtn">Hỏi câu mới</button></div><div class="hm-ask" id="ask"></div></div>' : '';
  const tot = p.options.reduce((n, o) => n + o.who.length, 0);
  return `<div class="card" id="pollCard"><div class="card-head"><h2>${esc(p.q)}</h2><span class="small muted">${esc(p.closes)}${isAdmin() ? `${p.closes ? ' · ' : ''}<button class="link small" id="askBtn">Hỏi câu khác</button>` : ''}</span></div>
    <div class="hm-ask" id="ask"></div>
    <div class="hm-opts">${p.options.map((o, i) => `<button class="hm-opt ${p.mine === i ? 'mine' : ''}" data-vote="${i}"><span class="hm-bar" style="width:${tot ? Math.round((o.who.length / tot) * 100) : 0}%"></span><span class="l">${esc(o.t)}</span>
      <span class="vs">${o.who.slice(0, 6).map((w) => `<i class="hm-mini" style="background:${colorOf(w.uid)}" title="${esc(w.name)}">${esc(w.i)}</i>`).join('')}</span><b>${o.who.length}</b></button>`).join('')}</div></div>`;
}

function quizCard(q) {
  if (!q) return '';
  const done = q.pick !== undefined && q.pick !== null;
  const K = ['A', 'B', 'C', 'D', 'E', 'F'];
  const cls = (i) => (!done ? '' : i === q.ans ? 'right' : i === q.pick ? 'wrong' : '');
  return `<div class="card" id="quizCard"><div class="card-head"><h2>Câu đố hôm nay</h2><span class="small muted">${q.stats.n ? `${q.stats.ok}/${q.stats.n} người đúng` : ''}</span></div>
    <div class="qz-q">${esc(q.q)}</div>
    <div class="qz-opts">${q.opts.map((o, i) => `<button class="qz-o ${cls(i)}" data-qz="${i}" ${done ? 'disabled' : ''}><span class="k">${K[i]}</span><span>${esc(o)}</span></button>`).join('')}</div>
    ${done ? `<div class="qz-res"><b class="${q.correct ? 'ok' : 'no'}">${q.correct ? 'Đúng rồi!' : 'Chưa đúng.'}</b> ${esc(q.expl || '')}</div>` : ''}
    ${q.top.length ? `<div class="qz-foot">Vua quiz tháng ${q.month}: ${q.top.map((t) => `<b>${esc(t.name)}</b> ${t.ok}`).join(' · ')}</div>` : ''}</div>`;
}

export async function homePage(host) {
  // v84b: the schedule shows right away; Khen / goals / poll / quiz load after it (never keep the page on "Loading…")
  const data = await GET('/home');
  let fun = null;
  const admin = isAdmin();
  const reload = () => homePage(host);
  let imp = null; let impAsk = null;
  const lic = (data.licenses || []).map((x) => `<div class="lic-alert ${x.days < 0 ? 'late' : ''}"><b>${esc(x.name)}</b> ${x.days < 0 ? 'expired' : 'expires'} ${fmtDate(x.expires_on)}
    <span class="muted">(${x.days < 0 ? `${-x.days} days ago` : x.days === 0 ? 'today' : `in ${x.days} days`})</span> &nbsp;<a href="#/keep/licenses">Open Keep</a></div>`).join('');
  const grid = `<nav class="m-grid">${HOME_GRID.filter(([k]) => k !== 'verif' || admin).map(([k, l]) => `<a href="#/${k}">${l}${k === 'trang' && state.trang ? `<span class="c">${state.trang}</span>` : ''}</a>`).join('')}</nav>`;   // v81: phone only
  const now = new Date();
  const hr = Number(LA({ hour: 'numeric', hour12: false }).format(now)) % 24;
  const first = String(state.user?.display_name || '').trim().split(/\s+/)[0] || '';
  const doy = Math.floor((Date.parse(data.today + 'T12:00:00') - Date.parse('2026-01-01T12:00:00')) / 864e5);
  let qi = Math.floor(Math.random() * QUOTES.length);   // v86: a different quote every time Home opens
  void doy;
  const cds = countdowns(data.today);
  const hello = `<section class="hm-hello"><div class="hm-left"><div class="hm-cat" id="hmBuddy"></div><div class="hm-hi">
      <div class="hm-greet">${hr < 12 ? 'Chào buổi sáng' : hr < 18 ? 'Chào buổi chiều' : 'Chào buổi tối'}, <b>${esc(first)}</b>!</div>
      <div class="hm-quote"><span id="hmQuote">${esc(QUOTES[qi])}</span> <button class="link hm-more" id="qNext">Câu khác</button></div>
      <div class="hm-date"><b>${LA({ weekday: 'long' }).format(now)}</b> · ${fmtDate(data.today)} · <span class="hm-wx" id="wx">Westminster, CA</span></div></div></div>
    <div class="hm-right"><a class="hm-chip ${state.due ? '' : 'zero'}" href="#/reminders"><b>${state.due || 0}</b><span>Reminders due hôm nay</span></a>
      <a class="hm-chip" href="#/chat" id="hmChat"></a><span id="hmHot" class="hm-hot"></span></div></section>`;
  host.innerHTML = `${grid}${lic ? `<div class="card lic-card"><h2 style="margin:0 0 8px">License renewal</h2>${lic}</div>` : ''}${hello}
    <div id="hmLd"></div>
    ${cds.length ? `<div class="card hm-cdc"><div class="card-head"><h2>Đếm ngược</h2></div><div class="hm-cds">${cds.map((c) => `<div class="hm-cd ${c.cls}"><b>${c.days}</b><span>${c.days === 1 ? 'ngày' : 'ngày'}</span><div>${esc(c.title)}<small>${c.date}</small></div></div>`).join('')}</div></div>` : ''}
    <div id="hmRow3"></div>
    <div id="hmRow4"></div>
    <div id="hmSched"></div>
    <div class="card"><div class="card-head"><h2>Employee Phones</h2>${admin ? '<a href="#/settings/phones" class="small">Edit in Settings</a>' : ''}</div>
      <div class="phones">${data.phones.map((x) => `<div><b>${esc(x.name)}</b><a href="tel:${esc((x.phone || '').replace(/[^\d+]/g, ''))}">${esc(x.phone || '')}</a></div>`).join('') || '<span class="muted">No phones yet.</span>'}</div></div>`;

  // unread chat: number + who (from the Chat module)
  const chatChip = () => { const el = host.querySelector('#hmChat'); if (!el) return; const n = state.chatUnread || 0; const names = (state.chatUnreadNames || []).slice(0, 3);
    el.classList.toggle('zero', !n);
    el.innerHTML = `<b class="${n ? 'red' : ''}">${n}</b><span>Tin chưa đọc${names.length ? `<small>${esc(names.join(', '))}${(state.chatUnreadNames || []).length > 3 ? '…' : ''}</small>` : ''}</span>`; };
  chatChip();
  window.removeEventListener('pb:chatn', homePage._chatn || (() => {}));
  homePage._chatn = () => { if (document.body.contains(host.querySelector('#hmChat'))) chatChip(); };
  window.addEventListener('pb:chatn', homePage._chatn);
  // v86: a random thing every time Home opens (picking another buddy keeps the same thing)
  let act = null;
  const drawBuddy = (say) => { const el = host.querySelector('#hmBuddy'); if (!el) return; const b = buddyHtml(state.prefs?.buddy || 'cat', say, act); act = b.act;
    el.className = b.cls; el.title = b.title; el.innerHTML = b.html; };
  drawBuddy(true);
  host.querySelector('#hmBuddy').onclick = (e) => { e.stopPropagation(); const el = e.currentTarget; el.classList.remove('hop'); void el.offsetWidth; el.classList.add('hop'); setTimeout(() => el.classList.remove('hop'), 650);
    buddyPicker(el, state.prefs?.buddy || 'cat', (k) => { state.prefs = { ...(state.prefs || {}), buddy: k }; drawBuddy(true); api('PUT', '/me/prefs', { buddy: k }).catch((x) => toast(x.message, true)); }); };
  // weather
  weather().then((w) => { const el = host.querySelector('#wx'); if (!el) return; const [ico, txt] = wxOf(w.c);
    el.innerHTML = `Westminster, CA <span class="wxi">${WX_ICO[ico]}</span> <b>${w.t}°F</b> ${txt} <span class="faint">· cao ${w.hi}° / thấp ${w.lo}°</span>`; }).catch(() => {});
  schedule(host.querySelector('#hmSched'), data);
  host.querySelector('#qNext').onclick = () => { const el = host.querySelector('#hmQuote'); el.style.opacity = 0; setTimeout(() => { qi = (qi + 1 + Math.floor(Math.random() * (QUOTES.length - 1))) % QUOTES.length; el.textContent = QUOTES[qi]; el.style.opacity = 1; }, 220); };

  // v84.1: the schedule shows right away; Bảng xếp hạng / Mục tiêu / Bình chọn / Câu đố come after (never hold the page)
  const timeout = (ms) => new Promise((_, rej) => setTimeout(() => rej(new Error('quá ' + ms / 1000 + ' giây chưa trả lời')), ms));
  const loadFun = () => {
    const ld = host.querySelector('#hmLd'); const r3 = host.querySelector('#hmRow3');
    if (!ld.innerHTML.trim()) ld.innerHTML = '<div class="small muted" style="margin:0 0 24px">Đang tải bảng xếp hạng…</div>';
    Promise.race([GET('/fun', { bg: true }), timeout(30000)]).then((f) => {
      if (!document.body.contains(host)) return;
      fun = f; fun.kudos ||= {};
      try {
        ld.innerHTML = f.leaders ? leaderCard(f.leaders, f.kudos) : '';
        r3.innerHTML = `<div class="hm-row3"><div class="hm-colL">${goalsCard(f.goals || {})}${yearCard(f.year)}</div>${pollCard(f.poll)}${quizCard(f.quiz)}</div>`
          + (admin && f.problems?.length ? `<div class="small muted" style="margin:-20px 0 24px">Có phần tải chậm / lỗi: ${esc(f.problems.join(' · '))}</div>` : '');
        drawRow4(); hotChips();
      } catch (e) { console.error(e); r3.innerHTML = `<div class="small" style="color:var(--red-ink)">Lỗi hiện Home: ${esc(e.message)}</div>`; }
    }).catch((e) => {
      if (!document.body.contains(host)) return;
      ld.innerHTML = '';
      r3.innerHTML = `<div class="small" style="margin:0 0 24px;color:var(--red-ink)">Không tải được Bảng xếp hạng / Mục tiêu / Bình chọn / Câu đố (${esc(e.message)}). <button class="link" data-funretry>Thử lại</button></div>`;
    });
  };
  // v87: Back Office Hero; v93: + Office Important
  const drawRow4 = () => { const el = host.querySelector('#hmRow4'); if (!el || (!fun && !imp)) return;
    const d = el.querySelector('#impIn'); const draft = d ? d.value : ''; const had = d && document.activeElement === d;
    const hero = fun ? heroCard(fun.hero) : '';
    el.innerHTML = `<div class="hm-row4${hero ? '' : ' one'}">${hero}${impCard(imp, draft, impAsk)}</div>`;
    if (had) { const n = el.querySelector('#impIn'); n.focus(); n.setSelectionRange(n.value.length, n.value.length); } };
  const loadImp = () => GET('/chat/important', { bg: true }).then((d) => { imp = d; drawRow4(); }).catch(() => {});
  const onImp = () => { if (!document.body.contains(host)) { window.removeEventListener('pb:imp', onImp); return; } loadImp(); };
  window.addEventListener('pb:imp', onImp); loadImp();
  // v87: "Câu đố hôm nay · chưa làm" / "Bình chọn mới · chưa chọn" at the top until done
  const hotChips = () => { const el = host.querySelector('#hmHot'); if (!el || !fun) return;
    const q = fun.quiz && (fun.quiz.pick === undefined || fun.quiz.pick === null);
    const p = fun.poll && (fun.poll.mine === null || fun.poll.mine === undefined);
    el.innerHTML = `${q ? '<a class="hm-chip hot" href="#" data-jump="quizCard"><b>?</b><span>Câu đố hôm nay<small>chưa làm</small></span></a>' : ''}${p ? '<a class="hm-chip hot" href="#" data-jump="pollCard"><b>★</b><span>Bình chọn mới<small>chưa chọn</small></span></a>' : ''}`; };
  loadFun();
  const askForm = () => {
    const el = host.querySelector('#ask'); if (!el) return;
    if (el.classList.contains('open')) { el.classList.remove('open'); el.innerHTML = ''; return; }
    el.innerHTML = `<div class="hm-exs">${POLL_EX.map((x, i) => `<button type="button" data-ex="${i}">${esc(x[0])}</button>`).join('')}</div>
      <input class="q" placeholder="Câu hỏi" maxlength="120">
      <div class="ops">${[0, 1, 2, 3, 4, 5].map((i) => `<input class="op" placeholder="Lựa chọn ${i + 1}" maxlength="40">`).join('')}</div>
      <div class="row"><select class="tt"><option>Chốt 11:30 AM</option><option>Chốt 3:00 PM</option><option>Chốt 5:00 PM</option><option>Chốt thứ 6</option><option value="">Không ghi giờ chốt</option></select><span style="flex:1"></span>
      <button type="button" class="link" data-askx>Hủy</button><button type="button" class="btn primary small" data-post>Đăng</button></div>`;
    el.classList.add('open'); el.querySelector('.q').focus();
  };
  host.onclick = async (e) => {
    const t = e.target;
    if (t.closest('[data-funretry]')) { loadFun(); return; }
    try {
      if (t.closest('#askBtn')) { askForm(); return; }
      const ex = t.closest('[data-ex]');
      if (ex) { const [q, ops] = POLL_EX[+ex.dataset.ex]; const el = host.querySelector('#ask'); el.querySelector('.q').value = q; el.querySelectorAll('.op').forEach((x, i) => { x.value = ops[i] || ''; }); el.querySelectorAll('[data-ex]').forEach((b) => b.classList.toggle('on', b === ex)); return; }
      if (t.closest('[data-askx]')) { askForm(); return; }
      if (t.closest('[data-post]')) {
        const el = host.querySelector('#ask'); const question = el.querySelector('.q').value.trim(); const options = [...el.querySelectorAll('.op')].map((x) => x.value.trim()).filter(Boolean);
        if (!question || options.length < 2) { toast('Cần câu hỏi và ít nhất 2 lựa chọn', true); return; }
        await api('POST', '/fun/poll', { question, options, closes: el.querySelector('.tt').value }); toast('Đã đăng câu hỏi mới'); reload(); return;
      }
      const v = t.closest('[data-vote]');
      if (v && fun) { await api('POST', '/fun/vote', { poll: fun.poll.id, opt: Number(v.dataset.vote) }); const f2 = await GET('/fun'); fun.poll = f2.poll; host.querySelector('#pollCard').outerHTML = pollCard(f2.poll); hotChips(); return; }
      const k = t.closest('[data-kudo]');
      if (k && fun) { const r = await api('POST', '/fun/kudo', { cat: k.dataset.kudo, uid: Number(k.dataset.uid) }); k.classList.toggle('on', r.mine); k.querySelector('i').textContent = r.n; k.classList.remove('pop'); void k.offsetWidth; k.classList.add('pop'); fun.kudos[`${k.dataset.kudo}|${k.dataset.uid}`] = r; return; }
      const qz = t.closest('[data-qz]');
      if (qz && !qz.disabled && fun) { const q = await api('POST', '/fun/quiz', { qid: fun.quiz.id, pick: Number(qz.dataset.qz) }); fun.quiz = q; host.querySelector('#quizCard').outerHTML = quizCard(q); hotChips(); return; }
      if (t.closest('[data-goals]') && fun) { goalsModal(fun.goals, reload); return; }
      const jm = t.closest('[data-jump]');
      if (jm) { e.preventDefault(); const c = host.querySelector('#' + jm.dataset.jump); if (c) { c.scrollIntoView({ behavior: 'smooth', block: 'center' }); c.classList.remove('hm-flash'); void c.offsetWidth; c.classList.add('hm-flash'); } return; }
      // Back Office Hero
      const hq = t.closest('[data-hq]');
      if ((hq || t.closest('[data-hsend]')) && fun) {
        const inp = host.querySelector('#heroIn'); const body = hq ? hq.textContent : inp.value.trim();
        if (!body) { inp.focus(); return; }
        const b = hq || t.closest('[data-hsend]'); b.disabled = true;
        try { const r = await api('POST', '/fun/hero', { body }); fun.hero = r.hero; drawRow4(); toast(`Đã gửi lời khen cho ${String(fun.hero.name).split(/\s+/)[0]}`); } finally { b.disabled = false; }
        return;
      }
      if (t.closest('[data-hall]') && fun) { heroAll(fun, drawRow4); return; }
      // Office Important
      if (t.closest('[data-imppost]')) {
        const inp = host.querySelector('#impIn'); const body = inp.value.trim(); if (!body) { inp.focus(); return; }
        await api('POST', '/chat/important', { body }); inp.value = ''; await loadImp(); return;
      }
      if (t.closest('[data-impall]') && imp) { impAll(imp, drawRow4); return; }
      const ii = t.closest('[data-imp]');
      if (ii && imp) { const id = ii.dataset.imp;
        if (t.closest('[data-impdel]')) { impAsk = id; drawRow4(); return; }
        if (t.closest('[data-impno]')) { impAsk = null; drawRow4(); return; }
        if (t.closest('[data-impyes]')) { await api('DELETE', '/chat/important/' + id); imp.rows = imp.rows.filter((r) => String(r.id) !== id); impAsk = null; drawRow4(); return; }
        const r = imp.rows.find((x) => String(x.id) === id);
        if (r) { ii.classList.toggle('open'); if (r.is_new) { r.is_new = false; ii.classList.remove('nw'); ii.querySelector('.nwb')?.remove(); api('POST', '/chat/important/seen', { ids: [Number(id)] }).catch(() => {}); } }
        return; }
    } catch (x) { toast(x.message, true); }
  };
  host.onkeydown = (e) => {
    if (e.key === 'Enter' && e.target.id === 'heroIn') { e.preventDefault(); host.querySelector('[data-hsend]')?.click(); }
    if (e.key === 'Enter' && e.target.id === 'impIn') { e.preventDefault(); host.querySelector('[data-imppost]')?.click(); }
  };
}

// all the lời khen (pop-up); delete your own (admin: all)
async function heroAll(fun, redraw) {
  const list = await GET('/fun/hero');
  const { form } = modal(`Lời khen cho ${fun.hero.name} · ${list.length}`, `<div class="boh-l boh-all">${list.map((k) => kudoRow(k, true)).join('') || '<div class="muted">Chưa có.</div>'}</div>`);
  form.querySelector('[data-x]').textContent = 'Close';
  form.querySelector('.boh-all').addEventListener('click', async (e) => {
    const b = e.target.closest('[data-hkdel]'); if (!b) return;
    const row = b.closest('[data-hk]');
    try { const r = await api('DELETE', '/fun/hero/' + row.dataset.hk); row.remove(); fun.hero = r.hero; redraw(); toast('Đã xóa'); } catch (x) { toast(x.message, true); }
  });
}

function goalsModal(g, reload) {
  modal('Mục tiêu tuần (cả office)', `<div class="fields">
      <label class="f"><span>Renew</span><input type="number" name="renew" value="${g.renew}" style="width:110px"></label>
      <label class="f"><span>Medicare mới</span><input type="number" name="medicare" value="${g.medicare}" style="width:110px"></label>
      <label class="f"><span>Follow-up</span><input type="number" name="followup" value="${g.followup}" style="width:110px"></label>
      <label class="f"><span>Phần thưởng</span><input type="text" name="reward" value="${esc(g.reward || '')}" maxlength="120"></label></div>
    <p class="small muted">Renew = case OBM renew cho 01/01 làm tuần này (1 hộ = 1 case, theo tab Policies) · Medicare mới = đơn Medicare tuần này · Follow-up = reminders đã Done tuần này.</p>`, {
    onSubmit: async (f, close) => { await api('PUT', '/fun/goals', formData(f)); close(); toast('Saved'); reload(); },
  });
}

// Settings > Employee Phones
export async function phonesTab(el) {
  const list = await GET('/home').then((d) => d.phones);
  el.innerHTML = `<div class="card"><div class="card-head"><h2>Employee Phones</h2><button class="btn primary small" id="addPh">+ Add phone</button></div>
    <p class="muted" style="margin-top:0">Shown at the bottom of the Home page.</p>
    <div class="table-wrap"><table class="t" style="max-width:640px"><thead><tr><th>Name</th><th>Phone</th><th>Order</th><th></th></tr></thead><tbody>
    ${list.map((x) => `<tr data-id="${x.id}"><td><b>${esc(x.name)}</b></td><td>${esc(x.phone || '')}</td><td class="muted">${x.sort}</td>
      <td class="right nowrap"><button class="link" data-ed>Edit</button> &nbsp;<button class="link danger" data-del>Delete</button></td></tr>`).join('')
      || '<tr><td colspan="4" class="muted">None yet</td></tr>'}</tbody></table></div></div>`;
  const edit = (x) => modal(x ? `Edit ${x.name}` : 'Add phone', `<div class="fields">
      <label class="f"><span>Name</span><input type="text" name="name" value="${esc(x?.name || '')}"></label>
      <label class="f"><span>Phone</span><input type="text" name="phone" value="${esc(x?.phone || '')}"></label>
      <label class="f"><span>Order</span><input type="number" name="sort" value="${x ? x.sort : list.length + 1}" style="width:90px"></label></div>`, {
    onSubmit: async (f, close) => {
      if (x) await api('PUT', '/staff-phones/' + x.id, formData(f)); else await api('POST', '/staff-phones', formData(f));
      close(); toast('Saved'); phonesTab(el);
    },
  });
  el.querySelector('#addPh').onclick = () => edit(null);
  el.querySelector('tbody').onclick = async (e) => {
    const tr = e.target.closest('tr[data-id]'); if (!tr) return;
    const x = list.find((y) => String(y.id) === tr.dataset.id);
    if (e.target.closest('[data-ed]')) edit(x);
    if (e.target.closest('[data-del]') && await confirmBox('Delete phone', `Delete ${x.name}?`)) { await api('DELETE', '/staff-phones/' + x.id); toast('Deleted'); phonesTab(el); }
  };
}
