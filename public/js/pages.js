// List pages: Clients / OBM / Medicare, Policies, Reminders, Reports, Search, misc.
import { cheer } from './cheer.js';
import { shortName, state, api, GET, esc, toast, fmtDate, fmtDay, fmtPhone, fullName, badges, opts, listVals, isAdmin,
  confirmBox, formData, todayISO, money, modal, isMine, rules as RU, isPhone } from './core.js';
import * as RX from './rules.js';
import { updateRemCount } from './app.js';

const memo = {}; // remembers search/filter per list while the tab is open

function pager(d, onGo, bottom = false) {
  const div = document.createElement('div');
  div.className = 'pager' + (bottom ? ' bottom' : '');
  const per = d.per || 50;
  const from = d.total ? (d.page - 1) * per + 1 : 0, to = Math.min(d.page * per, d.total);
  div.innerHTML = `<span class="pg-long">Result from ${from.toLocaleString()} to ${to.toLocaleString()} of total ${d.total.toLocaleString()} records</span><span class="pg-short">${from.toLocaleString()}-${to.toLocaleString()} of ${d.total.toLocaleString()}</span><span>
    <button data-p="1" class="pg-top" ${d.page <= 1 ? 'disabled' : ''}>&lt;&lt;Top</button>
    <button data-p="${d.page - 1}" ${d.page <= 1 ? 'disabled' : ''}>&lt;Prev</button>
    <span class="muted" style="font-weight:400">Page ${d.page} / ${d.pages}</span>
    <button data-p="${d.page + 1}" ${d.page >= d.pages ? 'disabled' : ''}>Next&gt;</button>
    <button data-p="${d.pages}" ${d.page >= d.pages ? 'disabled' : ''}>Last&gt;&gt;</button></span>`;
  div.onclick = (e) => { const b = e.target.closest('[data-p]'); if (b && !b.disabled) onGo(Number(b.dataset.p)); };
  return div;
}

function caseCell(r) {
  if (!r.case_no) return '';
  return `<span class="nowrap">${esc(r.case_no)}</span>`;
}

export function clientRows(rows, { checkbox = false } = {}) {
  if (!rows.length) return '<div class="empty">No clients found.</div>';
  return `<div class="table-wrap"><table class="t clist"><thead><tr>
    ${checkbox ? '<th class="cb"><input type="checkbox" data-all></th>' : ''}
    <th>Client #</th><th>Name</th><th>DOB</th><th>Phone</th><th>City</th><th>Coverage</th><th>Case #</th></tr></thead><tbody>
    ${rows.map((r) => `<tr class="click" data-open="${r.id}">
      ${checkbox ? `<td class="cb"><input type="checkbox" data-id="${r.id}"></td>` : ''}
      <td class="muted cno">${r.client_no}</td>
      <td class="cname"><span class="name-cell">${esc(fullName(r))}</span>${r.n_persons > 1 ? ` <span class="badge b-gray" title="People in household">+${r.n_persons - 1}</span>` : ''}</td>
      <td class="nowrap cdob">${fmtDate(r.dob)}</td>
      <td class="nowrap cph">${esc(fmtPhone(r.phone))}</td>
      <td class="ccity">${esc(r.city || '')}</td>
      <td class="ccov">${badges({ ...r, medi_cal: false })}</td>
      <td class="ccase">${caseCell(r)}</td>
      <td class="caddr">${esc([fmtPhone(r.phone), [r.address, r.city].filter(Boolean).join(', ')].filter(Boolean).join(' · '))}</td></tr>`).join('')}
    </tbody></table></div>`;
}

export function wireRows(el, onSelChange) {
  el.addEventListener('click', (e) => {
    if (e.target.matches('input[type=checkbox]')) {
      if (e.target.dataset.all !== undefined) el.querySelectorAll('input[data-id]').forEach((c) => { c.checked = e.target.checked; });
      onSelChange?.([...el.querySelectorAll('input[data-id]:checked')].map((c) => c.dataset.id));
      return;
    }
    if (e.target.closest('.cb')) return;
    const tr = e.target.closest('[data-open]');
    if (tr) location.hash = '#/client/' + tr.dataset.open;
  });
}

// ---------- Clients (home) / OBM / Medicare ----------
export async function clientsPage(page, { cov = '' }) {
  const key = 'clients' + cov;
  const m = (memo[key] ||= { q: '', cov, sort: 'recent', page: 1 });
  const title = cov === 'OBM' ? 'OBM Clients' : cov === 'Medicare' ? 'Medicare Clients' : 'List of Clients';
  const newBtns = cov === 'Medicare' ? '<a class="btn primary" href="#/medicare/new">+ New Medicare client</a>'
    : cov === 'OBM' ? '<a class="btn primary" href="#/obm/new">+ New OBM client</a>'
    : '<a class="btn" href="#/medicare/new">+ New Medicare client</a><a class="btn primary" href="#/obm/new">+ New OBM client</a>';
  page.innerHTML = `
    <div class="page-head"><div><h1>${title}</h1></div>
      <div class="btnrow">${newBtns}</div></div>
    <div class="searchbar">
      <input type="search" id="q" placeholder="Name, phone, Client #, Case #, email, Medicare #" value="${esc(m.q)}" autocomplete="off">
      ${cov ? '' : `<div class="tabs plain" id="covTabs">${[['', 'All'], ['OBM', 'OBM'], ['Medicare', 'Medicare']].map(([v, l]) => `<button data-cov="${v}" class="${m.cov === v ? 'on' : ''}">${l}</button>`).join('')}</div>`}
      <select id="sort" style="width:auto;margin-left:auto">
        <option value="recent"${m.sort === 'recent' ? ' selected' : ''}>Recently updated</option>
        <option value="name"${m.sort === 'name' ? ' selected' : ''}>Name A–Z</option>
        <option value="no"${m.sort === 'no' ? ' selected' : ''}>Newest Client #</option></select>
    </div>
    <div class="card"><div id="pgTop"></div><div id="res"></div><div id="pg"></div></div>
    ${isAdmin() ? '<div class="btnrow hidden" id="bulk"><button class="btn danger" id="delSel">Delete selected</button><span class="muted small" id="selN"></span></div>' : ''}`;
  const res = page.querySelector('#res');
  let sel = [];
  const load = async () => {
    const d = await GET(`/clients?q=${encodeURIComponent(m.q)}&cov=${m.cov}&sort=${m.sort}&page=${m.page}`);
    res.innerHTML = clientRows(d.rows, { checkbox: isAdmin() });
    for (const [sel, bot] of [['#pgTop', false], ['#pg', true]]) { const pg = page.querySelector(sel); pg.innerHTML = ''; if (d.total) pg.appendChild(pager(d, (p) => { m.page = p; load(); }, bot)); }
    sel = []; page.querySelector('#bulk')?.classList.add('hidden');
  };
  wireRows(res, (ids) => {
    sel = ids;
    const b = page.querySelector('#bulk'); if (!b) return;
    b.classList.toggle('hidden', !ids.length); page.querySelector('#selN').textContent = `${ids.length} selected`;
  });
  let t;
  const q = page.querySelector('#q');
  q.oninput = () => { clearTimeout(t); t = setTimeout(() => { m.q = q.value.trim(); m.page = 1; load(); }, 300); };
  q.focus();
  page.querySelector('#sort').onchange = (e) => { m.sort = e.target.value; m.page = 1; load(); };
  page.querySelector('#covTabs')?.addEventListener('click', (e) => {
    const b = e.target.closest('[data-cov]'); if (!b) return;
    m.cov = b.dataset.cov; m.page = 1;
    page.querySelectorAll('#covTabs button').forEach((x) => x.classList.toggle('on', x === b)); load();
  });
  page.querySelector('#delSel')?.addEventListener('click', async () => {
    if (!(await confirmBox('Delete clients', `Delete ${sel.length} client(s)? They go to Settings > Trash and can be restored.`))) return;
    const r = await api('POST', '/admin/bulk-delete', { entity: 'clients', ids: sel });
    toast(`${r.deleted} deleted`); load();
  });
  await load();
}

// ---------- Policies ----------
export async function policiesPage(page) {
  const m = (memo.pol ||= { kind: '', carrier: '', year: '', q: '', sort: 'created', dir: 'desc', page: 1 });
  const carriers = [...new Set([...listVals('obm_carrier'), ...listVals('medicare_carrier')].map((x) => x.value))].sort();
  const thisYear = Number(todayISO().slice(0, 4));
  page.innerHTML = `
    <div class="page-head"><div><h1>Policies</h1><div class="sub">All OBM and Medicare policies</div></div></div>
    <div class="searchbar">
      <input type="search" id="q" placeholder="Name, Client # or Case #" value="${esc(m.q)}">
      <select id="kind" style="width:auto">${opts(['OBM', 'Medicare'], m.kind, { blankText: 'All types' })}</select>
      <select id="carrier" style="width:auto">${opts(carriers, m.carrier, { blankText: 'All carriers' })}</select>
      <select id="year" style="width:auto">${opts([0, 1, 2, 3, 4].map((i) => String(thisYear + 1 - i)), m.year, { blankText: 'Any year' })}</select>
    </div>
    <div class="card"><div id="pgTop"></div><div id="res"></div><div id="pg"></div></div>
    ${isAdmin() ? '<div class="btnrow hidden" id="bulk"><button class="btn danger" id="delSel">Delete selected</button><span class="muted small" id="selN"></span></div>' : ''}`;
  const res = page.querySelector('#res');
  let sel = [];
  const th = (k, l) => `<th class="sort" data-sort="${k}">${l}${m.sort === k ? (m.dir === 'asc' ? ' ▲' : ' ▼') : ''}</th>`;
  const load = async () => {
    const d = await GET(`/policies?kind=${m.kind}&carrier=${encodeURIComponent(m.carrier)}&year=${m.year}&q=${encodeURIComponent(m.q)}&sort=${m.sort}&dir=${m.dir}&page=${m.page}`);
    res.innerHTML = !d.rows.length ? '<div class="empty">No policies found.</div>' : `<div class="table-wrap"><table class="t"><thead><tr>
      ${isAdmin() ? '<th class="cb"><input type="checkbox" data-all></th>' : ''}
      ${th('client_no', 'Client #')}${th('client', 'Client')}${th('kind', 'Type')}${th('carrier', 'Carrier')}${th('case_no', 'Case #')}${th('plan', 'Plan Type / Tier')}${th('effective', 'Effective')}${th('created', 'Added')}
      </tr></thead><tbody>${d.rows.map((r) => `<tr class="click" data-open="${r.client_id}">
      ${isAdmin() ? `<td class="cb"><input type="checkbox" data-id="${r.id}"></td>` : ''}
      <td>${r.client_no}</td><td class="name-cell">${esc(fullName(r))}</td>
      <td><span class="badge ${r.kind === 'Medicare' ? 'b-med' : 'b-obm'}">${r.kind}</span></td>
      <td>${esc(r.carrier || '')}</td><td class="nowrap">${esc(r.case_no || '')}</td>
      <td>${esc([r.plan_type, r.tier].filter(Boolean).join(' · '))}</td>
      <td class="nowrap">${fmtDate(r.effective_date)}</td><td class="nowrap muted">${fmtDay(r.created_at)}</td></tr>`).join('')}</tbody></table></div>`;
    for (const [sel, bot] of [['#pgTop', false], ['#pg', true]]) { const pg = page.querySelector(sel); pg.innerHTML = ''; if (d.total) pg.appendChild(pager(d, (p) => { m.page = p; load(); }, bot)); }
    sel = []; page.querySelector('#bulk')?.classList.add('hidden');
  };
  res.addEventListener('click', (e) => {
    const h = e.target.closest('[data-sort]');
    if (h) { if (m.sort === h.dataset.sort) m.dir = m.dir === 'asc' ? 'desc' : 'asc'; else { m.sort = h.dataset.sort; m.dir = 'asc'; } m.page = 1; load(); }
  });
  wireRows(res, (ids) => {
    sel = ids; const b = page.querySelector('#bulk'); if (!b) return;
    b.classList.toggle('hidden', !ids.length); page.querySelector('#selN').textContent = `${ids.length} selected`;
  });
  let t;
  page.querySelector('#q').oninput = (e) => { clearTimeout(t); t = setTimeout(() => { m.q = e.target.value.trim(); m.page = 1; load(); }, 300); };
  for (const k of ['kind', 'carrier', 'year']) page.querySelector('#' + k).onchange = (e) => { m[k] = e.target.value; m.page = 1; load(); };
  page.querySelector('#delSel')?.addEventListener('click', async () => {
    if (!(await confirmBox('Delete policies', `Delete ${sel.length} policy(ies)?`))) return;
    const r = await api('POST', '/admin/bulk-delete', { entity: 'policies', ids: sel });
    toast(`${r.deleted} deleted`); load();
  });
  await load();
}

// ---------- Reminders ----------
// red = past due, green = due within 7 days, blue-gray = later
function remDate(d, today) {
  const in7 = new Date(new Date(today + 'T12:00:00').getTime() + 7 * 86400000).toISOString().slice(0, 10);
  if (d < today) return `<span class="rem-late">${fmtDate(d)}<span class="cell-sub">Past due</span></span>`;
  if (d <= in7) return `<span class="rem-soon">${fmtDate(d)}<span class="cell-sub">${d === today ? 'Today' : 'This week'}</span></span>`;
  return `<span class="rem-later">${fmtDate(d)}</span>`;
}
// Only the person who made a reminder (or an admin) can edit / delete it
const canRem = (r) => isAdmin() || isMine(r);
export async function remindersPage(page) {
  // v86: one flat page. All (default) · Due & overdue · Next 7 days. My reminders = client notes + Taxes / Trust & ITIN / Life & IRA notes + Chat, one list by date.
  // Only "Done". Admin: pick a person to see their reminders. Below: the cases I sent to Trang (tick = Trang done; "Remove from follow up").
  const m = (memo.rem86 ||= { range: 'all', who: '' });
  const me = state.user.display_name; const bo = state.user.role === 'backoffice';
  page.innerHTML = `
    <div class="rem-page rem86">
    <div class="page-head"><div><h1>Reminders</h1><div class="sub">From client notes, Taxes, Trust &amp; ITIN, Life &amp; IRA and Chat. Press Done when it's done.</div></div></div>
    <div class="searchbar"><div class="tabs plain" id="rt">${[['all', 'All'], ['due', 'Due & overdue'], ['week', 'Next 7 days']]
      .map(([v, l]) => `<button data-r="${v}" class="${m.range === v ? 'on' : ''}">${l}</button>`).join('')}</div>
      ${isAdmin() ? `<span style="margin-left:auto" class="btnrow"><span class="muted small">Xem reminders của:</span><select id="who" style="width:auto"><option value="">${esc(shortName(me))} (mình)</option></select></span>` : ''}</div>
    <section class="rem-flat" id="res"></section>
    <section class="rem-flat" id="trang"></section></div>`;
  const res = page.querySelector('#res');
  const today = todayISO();
  const whoName = () => m.who || me;
  // ----- Cases sent to Trang -----
  const loadTrang = async () => {
    const box = page.querySelector('#trang'); if (!box) return;
    if (bo) {   // Trang herself: every open case, as before
      const d = await GET('/trang?show=open').catch(() => null); if (!d) { box.remove(); return; }
      const last = (r) => ((r.note_top && r.note_top[0]) || '').trim().replace(/^-\s*/, '');
      box.innerHTML = `<h2>Cases sent to Trang <span class="muted">(${d.rows.length})</span> <a href="#/trang" class="small" style="font-weight:400">Open Trang tab ›</a></h2>${!d.rows.length ? '<div class="empty">No open cases.</div>' : `<div class="table-wrap"><table class="t rem"><thead><tr>
        <th>Date to do</th><th>Case</th><th>Client</th><th>Carrier</th><th>Cần làm</th><th>From</th></tr></thead><tbody>
        ${d.rows.map((r) => `<tr class="click" data-trang="${r.client_id || ''}"><td class="nowrap">${r.task_date ? remDate(r.task_date, today) : ''}</td><td>${esc(r.client_no || '')}</td>
          <td>${r.client_id ? `<span class="name-cell">${esc(fullName(r))}</span>` : '<span class="b-red small">not found</span>'}</td><td class="nowrap">${esc(r.carrier || '')}${r.call_client ? ' <span class="callbadge" title="Gọi khách">☎</span>' : ''}</td>
          <td>${esc(r.todo || '')}${last(r) ? `<div class="small muted">${esc(last(r))}</div>` : ''}</td><td class="muted nowrap">${esc(r.from_name || '')}</td></tr>`).join('')}</tbody></table></div>`}`;
    } else {
      const d = await GET('/trang-mine' + (m.who ? `?who=${encodeURIComponent(m.who)}` : '')).catch(() => null); if (!d) { box.remove(); return; }
      const mine = !m.who || m.who === me;
      box.innerHTML = `<h2>${mine ? 'Cases you sent to Trang' : `Cases ${esc(shortName(d.who))} sent to Trang`} <span class="muted">(${d.rows.length})</span> <a href="#/trang" class="small" style="font-weight:400">Open Trang tab ›</a></h2>${!d.rows.length ? '<div class="empty">No cases to follow.</div>' : `<div class="table-wrap"><table class="t rem tr-mine"><thead><tr>
        <th style="width:30px"></th><th>Date to do</th><th>Case</th><th>Client</th><th>Carrier</th><th>Cần làm</th><th></th></tr></thead><tbody>
        ${d.rows.map((r) => `<tr class="click ${r.done ? 'tdone' : ''}" data-trang="${r.client_id || ''}" data-did="${r.id}">
          <td>${r.done ? `<span class="tick" title="Trang done${r.done_at ? ' ' + esc(fmtDate(String(r.done_at).slice(0, 10))) : ''}">✓</span>` : '<span class="tick0" title="Trang is working on it"></span>'}</td>
          <td class="nowrap">${r.task_date ? (r.done ? fmtDate(r.task_date) : remDate(r.task_date, today)) : ''}</td><td>${esc(r.client_no || '')}</td>
          <td>${r.client_id ? `<span class="name-cell">${esc(fullName(r))}</span>` : '<span class="b-red small">not found</span>'}</td><td class="nowrap">${esc(r.carrier || '')}${r.call_client ? ' <span class="callbadge" title="Gọi khách">☎</span>' : ''}</td>
          <td>${esc(r.todo || '')}${r.last ? `<div class="small muted">${esc(r.last)}</div>` : ''}${r.done ? `<div class="small tdone-t">Trang done${r.done_at ? ' ' + esc(fmtDate(String(r.done_at).slice(0, 10))) : ''}</div>` : ''}</td>
          <td class="right nowrap"><button class="btn small" data-unf="${r.id}" title="Take this case off your list (it stays on the Trang tab)">Remove from follow up</button></td></tr>`).join('')}</tbody></table></div>`}`;
    }
    box.onclick = async (e) => {
      const u = e.target.closest('[data-unf]');
      if (u) { e.stopPropagation(); try { await api('POST', `/trang/${u.dataset.unf}/unfollow`); toast('Removed from follow up'); loadTrang(); } catch (x) { toast(x.message, true); } return; }
      const tr = e.target.closest('[data-trang]'); if (tr && !e.target.closest('a')) location.hash = tr.dataset.trang ? '#/client/' + tr.dataset.trang : '#/trang';
    };
    limit2(box);
  };
  // v82 phone: each part shows its first 2 lines, "View all" shows the rest
  const limit2 = (box) => {
    if (!box || !isPhone()) return;
    box.querySelectorAll('.m-all').forEach((b) => b.remove());
    for (const tb of box.querySelectorAll('table.rem tbody')) {
      const rows = [...tb.children].filter((r) => r.tagName === 'TR');
      if (rows.length <= 2) continue;
      rows.slice(2).forEach((r) => r.classList.add('mx'));
      const btn = document.createElement('button'); btn.type = 'button'; btn.className = 'm-all'; btn.textContent = `View all ${rows.length} ›`;
      btn.onclick = (e) => { e.stopPropagation(); rows.forEach((r) => r.classList.remove('mx')); btn.remove(); };
      tb.closest('.table-wrap')?.after(btn);
    }
  };
  // ----- My reminders (one list) -----
  let data = null; let chat = null;
  const draw = () => {
    if (!data) return;
    const mine = !m.who || m.who === me;
    const all = [
      ...data.rows.map((r) => ({ kind: 'c', id: r.id, d: r.remind_on, no: r.client_no, open: `#/client/${r.client_id}`, who: fullName(r), text: r.text, can: canRem(r) })),
      ...(data.rec || []).map((r) => ({ kind: 'n', id: r.id, d: r.remind_on, src: r.src, ent: r.entity, eid: r.entity_id, who: r.who, text: r.body, can: true })),
      ...(mine && chat && !chat.locked ? chat.rows.map((r) => ({ kind: 'ch', id: r.id, d: r.remind_on, no: r.client_no || '', open: r.client_id ? `#/client/${r.client_id}` : '', who: [r.first_name, r.last_name].filter(Boolean).join(' '), text: r._d?.t || '', chat: r, can: true })) : []),
    ].sort((a, b) => String(a.d).localeCompare(String(b.d)) || String(a.who).localeCompare(String(b.who)));
    const locked = mine && chat && chat.locked && chat.rows.length;
    res.innerHTML = `<h2>${mine ? 'My reminders' : `Reminders của ${esc(shortName(m.who))}`} <span class="muted">(${all.length})</span></h2>`
      + (locked ? `<div class="small pc rem-lock">🔒 ${chat.rows.length} chat reminder(s) đang khóa. <button class="send" data-a="unlock">Mở khóa Chat</button></div>` : '')
      + (!all.length ? '<div class="empty">Nothing here.</div>' : `<div class="table-wrap"><table class="t rem rem-mine"><thead><tr><th>Date</th><th>Client #</th><th>Client</th><th>Reminder</th><th></th></tr></thead><tbody>
      ${all.map((r) => `<tr class="click ${r.d < today ? 'late' : ''}" data-k="${r.kind}" data-id="${r.id}" ${r.open ? `data-open="${esc(r.open)}"` : ''} ${r.kind === 'n' ? `data-ent="${r.ent}" data-eid="${r.eid}"` : ''}>
        <td class="nowrap rm-d">${remDate(r.d, today)}</td>
        <td class="rm-n">${r.kind === 'n' ? `<span class="badge rm-src">${esc(r.src)}</span>` : esc(r.no || '')}</td><td class="rm-c"><span class="name-cell">${esc(r.who || '—')}</span></td>
        <td class="rm-t">${esc(r.text)}${r.kind === 'ch' ? `<div class="from pc"><span class="badge b-warn">From chat</span> ${esc(r.chat._d?.conv || '')} · ${esc(r.chat._d?.from || '')}${r.chat.conv_id ? ` · <a data-a="open" data-c="${r.chat.conv_id}" data-m="${r.chat.msg_id || ''}">Open message</a>` : ''} · <span class="muted">only you</span></div>` : ''}</td>
        <td class="right nowrap rem-btns">${r.can ? '<button class="btn small" data-done title="Done: the reminder goes away (the note stays)">Done</button>' : ''}</td></tr>`).join('')}</tbody></table></div>`);
    limit2(res);
  };
  const load = async () => {
    data = await GET(`/reminders?range=${m.range}${m.who ? `&who=${encodeURIComponent(m.who)}` : ''}`);
    draw();
    if (!m.who || m.who === me) {
      import('./chat/chat.js').then((C) => C.chatRemRows(m.range)).then((c) => { chat = c; draw();
        if (m.range === 'due' && data.rows.length < 500) updateRemCount(data.rows.length + (data.rec || []).length + (c && !c.locked ? c.rows.length : 0)); }).catch(() => {});
    }
  };
  const onRems = () => { if (!document.body.contains(res)) { window.removeEventListener('pc:rems', onRems); return; } import('./chat/chat.js').then((C) => C.chatRemRows(m.range, false)).then((c) => { chat = c; draw(); }).catch(() => {}); };
  window.addEventListener('pc:rems', onRems);
  res.addEventListener('click', async (e) => {
    if (e.target.closest('.pc [data-a]')) return;   // chat: Open message / unlock
    const tr = e.target.closest('tr[data-k]'); if (!tr) return;
    if (e.target.closest('[data-done]')) {
      e.stopPropagation();
      try {
        if (tr.dataset.k === 'c') await api('DELETE', '/reminders/' + tr.dataset.id);
        else if (tr.dataset.k === 'n') await api('POST', `/rnotes/${tr.dataset.id}/remdone`);
        else { const C = await import('./chat/chat.js'); await C.chatRemDone(tr.dataset.id); chat.rows = chat.rows.filter((x) => String(x.id) !== tr.dataset.id); }
        cheer(); toast('Reminder done'); load();
      } catch (x) { toast(x.message, true); }
      return;
    }
    if (tr.dataset.k === 'n') { const { notesPop } = await import('./notes.js'); notesPop(tr.dataset.ent, Number(tr.dataset.eid), load); return; }
    if (tr.dataset.open) location.hash = tr.dataset.open;
  });
  page.querySelector('#rt').onclick = (e) => {
    const b = e.target.closest('[data-r]'); if (!b) return; m.range = b.dataset.r;
    page.querySelectorAll('#rt button').forEach((x) => x.classList.toggle('on', x === b)); load();
  };
  if (isAdmin()) {
    const sel = page.querySelector('#who');
    GET('/reminder-people').then((people) => {
      sel.innerHTML = `<option value="">${esc(shortName(me))} (mình)</option>` + people.filter((x) => x.name !== me).map((x) => `<option value="${esc(x.name)}">${esc(x.name)}</option>`).join('');
      sel.value = m.who;
    }).catch(() => {});
    sel.onchange = () => { m.who = sel.value; load(); loadTrang(); };
  }
  loadTrang();
  await load();
}

// ---------- Reports ----------
const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const ageTxt = (iso) => { if (!iso) return ''; const d = new Date(iso + 'T00:00:00'), n = new Date(); let a = n.getFullYear() - d.getFullYear(); if (n.getMonth() < d.getMonth() || (n.getMonth() === d.getMonth() && n.getDate() < d.getDate())) a--; return a; };
export async function reportsPage(page) {
  const m = (memo.reports ||= { year: null, f: { type: 'obm', one: '1', live: '1' } });
  let d = await GET('/reports' + (m.year ? '?year=' + m.year : ''));
  const carriers = (t) => [...new Set(listVals(t === 'medicare' ? 'medicare_carrier' : 'obm_carrier').map((x) => x.value))].sort();
  const builder = () => {
    const f = m.f; const t = f.type;
    const inp = (n, l, ph = '', w = 110) => `<label class="f"><span>${l}</span><input type="text" name="${n}" value="${esc(f[n] || '')}" placeholder="${ph}" style="width:${w}px"${/from|to/.test(n) ? ' data-date' : ''}></label>`;
    return `<form class="card rp-form" id="rpf"><h2 style="margin-top:0">Run a report</h2>
      <div class="rp-fields">
        <label class="f"><span>Report</span><select name="type">${[['obm', 'OBM policies'], ['people', 'OBM people (household incl.)'], ['medicare', 'Medicare']].map(([v, l]) => `<option value="${v}" ${v === t ? 'selected' : ''}>${l}</option>`).join('')}</select></label>
        <label class="f"><span>Carrier</span><select name="carrier"><option value="">All carriers</option>${carriers(t).map((c) => `<option ${c === f.carrier ? 'selected' : ''}>${esc(c)}</option>`).join('')}</select></label>
        ${inp('eff_from', 'Effective from', 'mm/dd/yyyy')}${inp('eff_to', 'Effective to', 'mm/dd/yyyy')}
        ${inp('age_min', 'Age from', '', 60)}${inp('age_max', 'Age to', '', 60)}
        <label class="f"><span>Birth month</span><select name="bmonth"><option value="">Any</option>${MON.map((x, i) => `<option value="${i + 1}" ${String(i + 1) === String(f.bmonth) ? 'selected' : ''}>${x}</option>`).join('')}</select></label>
        ${inp('dob_from', 'Born from', 'mm/dd/yyyy')}${inp('dob_to', 'Born to', 'mm/dd/yyyy')}
        ${t === 'medicare' ? `<label class="f"><span>Status</span><select name="status"><option value="">Any</option>${opts(listVals('mc_status'), f.status, { blank: false })}</select></label>` : ''}
      </div>
      <div class="rp-checks">
        ${t !== 'medicare' ? `<label><input type="checkbox" name="new" ${f.new === '1' ? 'checked' : ''}> New policies only (no renewals)</label>` : `<label><input type="checkbox" name="live" ${f.live === '1' ? 'checked' : ''}> Leave out cancelled</label>`}
        ${t !== 'people' ? `<label><input type="checkbox" name="one" ${f.one === '1' ? 'checked' : ''}> One line per client (newest)</label>` : ''}
        <span style="flex:1"></span><button type="button" class="btn small" data-a="clear">Clear</button><button class="btn primary">Run</button>
      </div><div id="rpOut"></div></form>`;
  };
  const read = () => { const fm = page.querySelector('#rpf'); const f = { type: fm.type.value };
    for (const el of fm.querySelectorAll('input, select')) { if (el.name === 'type') continue; f[el.name] = el.type === 'checkbox' ? (el.checked ? '1' : '') : el.value.trim(); }
    m.f = f; };
  let last = null;
  const cols = (t) => t === 'medicare'
    ? [['Folder #', (r) => `<a href="#/medicare/folder/${r.folder_no}">${r.folder_no}${esc(r.folder_sfx || '')}</a>`, (r) => r.folder_no + (r.folder_sfx || '')], ['Name', (r) => `<b>${esc(r.name)}</b>`, (r) => r.name],
      ['DOB', (r) => fmtDate(r.dob), (r) => fmtDate(r.dob)], ['Age', (r) => ageTxt(r.dob), (r) => ageTxt(r.dob)], ['Phone', (r) => fmtPhone(r.phone), (r) => r.phone],
      ['Carrier', (r) => esc(r.carrier || ''), (r) => r.carrier], ['Plan', (r) => `<span class="cut" title="${esc(r.plan || '')}">${esc(r.plan || '')}</span>`, (r) => r.plan], ['Effective', (r) => fmtDate(r.effective_date), (r) => fmtDate(r.effective_date)],
      ['Status', (r) => esc(r.status || ''), (r) => r.status], ['Agent', (r) => esc(shortName(r.agent)), (r) => r.agent]]
    : t === 'people'
      ? [['Client #', (r) => `<a href="#/client/${r.client_id}">${r.client_no || ''}</a>`, (r) => r.client_no], ['Name', (r) => `<b>${esc(fullName(r))}</b>${r.is_primary ? '' : ' <span class="muted small">household</span>'}`, (r) => fullName(r)],
        ['DOB', (r) => fmtDate(r.dob), (r) => fmtDate(r.dob)], ['Age', (r) => ageTxt(r.dob), (r) => ageTxt(r.dob)], ['Phone', (r) => fmtPhone(r.phone), (r) => r.phone], ['City', (r) => esc(r.city || ''), (r) => r.city], ['Carrier (newest)', (r) => esc(r.carrier || ''), (r) => r.carrier]]
      : [['Client #', (r) => `<a href="#/client/${r.client_id}">${r.client_no || ''}</a>`, (r) => r.client_no], ['Name', (r) => `<b>${esc(fullName(r))}</b>`, (r) => fullName(r)],
        ['DOB', (r) => fmtDate(r.dob), (r) => fmtDate(r.dob)], ['Age', (r) => ageTxt(r.dob), (r) => ageTxt(r.dob)], ['Phone', (r) => fmtPhone(r.phone), (r) => r.phone],
        ['Carrier', (r) => esc(r.carrier || ''), (r) => r.carrier], ['Plan', (r) => `<span class="cut" title="${esc([r.plan_type, r.plan_name].filter(Boolean).join(' · '))}">${esc([r.plan_type, r.plan_name].filter(Boolean).join(' · '))}</span>`, (r) => [r.plan_type, r.plan_name].filter(Boolean).join(' ')],
        ['Effective', (r) => fmtDate(r.effective_date), (r) => fmtDate(r.effective_date)], ['Note', (r) => `<span class="cut" title="${esc(r.note || '')}">${esc(r.note || '')}</span>`, (r) => r.note]];
  const showOut = () => {
    const out = page.querySelector('#rpOut'); if (!out || !last) return;
    const c = cols(last.type);
    out.innerHTML = `<div class="rp-res-head"><b>${last.rows.length.toLocaleString()}${last.more ? '+' : ''} result${last.rows.length === 1 ? '' : 's'}</b>${last.more ? ' <span class="muted small">(first 3,000 - narrow it down)</span>' : ''}
      ${last.rows.length ? '<button type="button" class="btn small" data-a="csv">Download CSV</button>' : ''}</div>
      ${last.rows.length ? `<div class="table-wrap rp-res"><table class="t rp-t"><thead><tr>${c.map(([h]) => `<th>${h}</th>`).join('')}</tr></thead><tbody>${last.rows.map((r) => `<tr>${c.map(([, f]) => `<td>${f(r) ?? ''}</td>`).join('')}</tr>`).join('')}</tbody></table></div>` : '<div class="muted">Nothing matches.</div>'}`;
  };
  const run = async () => {
    read(); const out = page.querySelector('#rpOut'); out.innerHTML = '<div class="muted">Running…</div>';
    const qs = new URLSearchParams(Object.entries(m.f).filter(([, v]) => v)).toString();
    try { last = await GET('/reports/run?' + qs); showOut(); } catch (x) { out.innerHTML = `<div class="err">${esc(x.message)}</div>`; }
  };
  // ----- Income & agents -----
  const im = (m.inc ||= { tab: 'income', year: new Date().getFullYear() });
  let incData = null; let agData = null;
  const SRC = [['itin', 'ITIN'], ['trust', 'Trust'], ['verif', 'Verifications'], ['plan', 'Planning'], ['res', 'Resolution'], ['la', 'Life & IRA']];   // v86: + Resolution (Taxes)
  const nowY = new Date().getFullYear(); const nowM = new Date().getMonth() + 1;
  const monthsOf = (y) => (y === nowY ? nowM : 12);
  const usd0 = (n) => (n ? '$' + Number(n).toLocaleString('en-US', { maximumFractionDigits: 0 }) : '<span class="faint">–</span>');
  const first = (n) => shortName(n) || '(none)';
  const incTable = () => {
    const y = incData.year; const it = incData.items; const mm = monthsOf(y);
    const inMo = (x, mo) => mo === 0 || (x.d && Number(x.d.slice(5, 7)) === mo);
    const cell = (src, mo) => it.filter((x) => x.src === src && !x.vincent && x.d && Number(x.d.slice(5, 7)) === mo).reduce((a, x) => a + x.amt, 0);
    const vin = it.filter((x) => x.vincent).reduce((a, x) => a + x.amt, 0);
    // costs taken off for Net: Trust = attorney fee + notary fee; Life & IRA = agents' commission
    const cost = (src, mo) => it.filter((x) => x.src === src && inMo(x, mo)).reduce((a, x) => a + (x.cost || 0), 0);
    const tot = (src) => it.filter((x) => x.src === src).reduce((a, x) => a + x.amt, 0);
    const all = SRC.reduce((a, [k]) => a + tot(k), 0); const allTc = cost('trust', 0); const allLc = cost('la', 0);
    const est = it.filter((x) => x.src === 'trust' && x.est).length;
    const neg = (v, src, mo) => (v ? `<button type="button" class="link inc-c muted" data-src="${src}" data-mo="${mo}" data-cost="1">-${usd0(v)}</button>` : usd0(0));
    const rows = MON.map((mn, i) => { const mo = i + 1; const vals = SRC.map(([k]) => cell(k, mo)); const t = vals.reduce((a, b) => a + b, 0); const tc = cost('trust', mo); const lc = cost('la', mo);
      return `<tr class="${y === nowY && mo > nowM ? 'faint' : ''}"><td class="nowrap">${mn} ${y}</td>${vals.map((v, j) => `<td class="right"><button type="button" class="link inc-c" data-src="${SRC[j][0]}" data-mo="${mo}">${usd0(v)}</button></td>`).join('')}<td class="right"><b>${usd0(t)}</b></td><td class="right">${neg(tc, 'trust', mo)}</td><td class="right">${neg(lc, 'la', mo)}</td><td class="right"><b>${usd0(t - tc - lc)}</b></td></tr>`; }).join('');
    return `<div class="table-wrap"><table class="t inc-t inc-eq"><colgroup><col class="c-m">${'<col class="c-v">'.repeat(SRC.length + 4)}</colgroup><thead><tr><th>Month</th>${SRC.map(([, l]) => `<th class="right">${l}</th>`).join('')}<th class="right">Total</th><th class="right" title="${esc(`Trust: attorney fee (Single $${RU().atty_fee.Single}, Joint $${RU().atty_fee.Joint}, Separate $${RU().atty_fee.Separate}${RU().atty_fee_old.until ? `; up to ${fmtDate(RU().atty_fee_old.until)}: Joint $${RU().atty_fee_old.Joint}, Separate $${RU().atty_fee_old.Separate}` : ''}) + notary fee (Single $${RU().notary_fee.Single}, Joint $${RU().notary_fee.Joint}, Separate $${RU().notary_fee.Separate}; none when ${RU().free_notary.join(' / ') || 'nobody'} is the notary)`)}">Trust atty + notary</th><th class="right" title="Life & IRA agents' share (Life 25% of income; IRA $150 / $75 / $30; none for Daniel's own)">L&amp;I agents</th><th class="right">Net</th></tr></thead><tbody>${rows}
      ${vin ? `<tr><td class="nowrap">Vincent (no date)</td><td></td><td></td><td class="right"><button type="button" class="link inc-c" data-src="verif" data-mo="v">${usd0(vin)}</button></td><td></td><td></td><td></td><td class="right"><b>${usd0(vin)}</b></td><td></td><td></td><td class="right"><b>${usd0(vin)}</b></td></tr>` : ''}
      <tr class="inc-tot"><td>Year ${y}</td>${SRC.map(([k]) => `<td class="right"><button type="button" class="link inc-c" data-src="${k}" data-mo="all"><b>${usd0(tot(k))}</b></button></td>`).join('')}<td class="right"><b>${usd0(all)}</b></td><td class="right">${allTc ? neg(allTc, 'trust', 'all') : ''}</td><td class="right">${allLc ? neg(allLc, 'la', 'all') : ''}</td><td class="right"><b>${usd0(all - allTc - allLc)}</b></td></tr>
      <tr class="inc-avg"><td>Avg / month${mm < 12 ? ` (${mm})` : ''}</td>${SRC.map(([k]) => `<td class="right">${usd0(tot(k) / mm)}</td>`).join('')}<td class="right"><b>${usd0(all / mm)}</b></td><td class="right muted">${allTc ? '-' + usd0(allTc / mm) : ''}</td><td class="right muted">${allLc ? '-' + usd0(allLc / mm) : ''}</td><td class="right"><b>${usd0((all - allTc - allLc) / mm)}</b></td></tr>
      </tbody></table></div>
      <div class="hint">Net = Total − Trust costs (attorney fee + notary fee, see Settings &gt; Rules) − Life &amp; IRA agents' commission. Trusts with "Peter take care" are not counted as income. ITIN: Fee by Mailed date (cancelled left out). Trust: Fee by date${est ? ` - ${est} without a Fee typed use the usual price (Single $${RU().trust_price.Single}, Joint $${RU().trust_price.Joint}, Separate $${RU().trust_price.Separate})` : ''}. Verifications: Fee by date (Vincent has no date). Planning: Fees by date. Resolution: Fees of the Done ones, in the month of the Done date. Life &amp; IRA (by date, cancelled left out): ${esc(RX.incomeHelp(RU()))}; agents' share: Life ${RU().life_share_pct}%, ${esc(RX.shareHelp(RU(), { class: 'IRA' }))} (none for ${esc(RU().no_comm_agents.join(', ') || 'nobody')}). All values: Settings &gt; Rules. Click an amount to see the lines.</div>`;
  };
  const pivot = (rows, val, fmt) => {
    rows = rows.filter((r) => r.agent !== '(none)');   // v69: lines with no agent are not shown
    const agents = [...new Set(rows.map((r) => r.agent))].sort();
    if (!agents.length) return '<div class="muted">Nothing in this year.</div>';
    const g = (mo, a) => rows.filter((r) => Number(r.month.slice(5, 7)) === mo && r.agent === a).reduce((s2, r) => s2 + val(r), 0);
    const tA = (a) => rows.filter((r) => r.agent === a).reduce((s2, r) => s2 + val(r), 0);
    const all = rows.reduce((s2, r) => s2 + val(r), 0); const mm = monthsOf(agData.year);
    return `<div class="table-wrap"><table class="t inc-t"><thead><tr><th>Month</th>${agents.map((a) => `<th class="right" title="${esc(a)}">${esc(first(a))}</th>`).join('')}<th class="right">Total</th></tr></thead><tbody>
      ${MON.map((mn, i) => { const vals = agents.map((a) => g(i + 1, a)); const t = vals.reduce((x, z) => x + z, 0); return `<tr><td class="nowrap">${mn}</td>${vals.map((v) => `<td class="right">${v ? fmt(v) : '<span class="faint">–</span>'}</td>`).join('')}<td class="right"><b>${t ? fmt(t) : '<span class="faint">–</span>'}</b></td></tr>`; }).join('')}
      <tr class="inc-tot"><td>Year</td>${agents.map((a) => `<td class="right"><b>${fmt(tA(a))}</b></td>`).join('')}<td class="right"><b>${fmt(all)}</b></td></tr>
      <tr class="inc-avg"><td>Avg / month${mm < 12 ? ` (${mm})` : ''}</td>${agents.map((a) => `<td class="right">${fmt(Math.round(tA(a) / mm * 10) / 10)}</td>`).join('')}<td class="right">${fmt(Math.round(all / mm * 10) / 10)}</td></tr></tbody></table></div>`;
  };
  const num = (v) => Number(v).toLocaleString('en-US', { maximumFractionDigits: 1 });
  const money0 = (v) => '$' + Number(v).toLocaleString('en-US', { maximumFractionDigits: 0 });
  const commPaid = () => {
    const ml = (agData.laPaid || []).filter((r) => r.agent !== '(none)'); const mm2 = (agData.mcPaid || []).filter((r) => r.agent !== '(none)');
    const agents = [...new Set([...ml, ...mm2].map((r) => r.agent))].sort();
    if (!agents.length) return '<div class="muted">Nothing paid in this year.</div>';
    const g2 = (rows, mo, a, f) => rows.filter((r) => Number(r.month.slice(5, 7)) === mo && (a === null || r.agent === a)).reduce((s2, r) => s2 + f(r), 0);
    const cell = (v) => (v ? money0(v) : '<span class="faint">–</span>');
    const L = (mo, a) => g2(ml, mo, a, (r) => r.amt); const M = (mo, a) => g2(mm2, mo, a, (r) => r.amt);
    const head1 = agents.map((a) => `<th colspan="2" class="right" style="text-align:center" title="${esc(a)}">${esc(first(a))}</th>`).join('');
    const head2 = agents.map(() => '<th class="right">Life &amp; IRA</th><th class="right">Medicare</th>').join('');
    const rowsHtml = MON.map((mn, i) => { const mo = i + 1; const t = agents.reduce((s2, a) => s2 + L(mo, a) + M(mo, a), 0);
      return `<tr><td class="nowrap">${mn}</td>${agents.map((a) => `<td class="right">${cell(L(mo, a))}</td><td class="right">${cell(M(mo, a))}</td>`).join('')}<td class="right"><b>${t ? money0(t) : '<span class="faint">–</span>'}</b></td></tr>`; }).join('');
    const tot = agents.map((a) => `<td class="right"><b>${money0(ml.filter((r) => r.agent === a).reduce((s2, r) => s2 + r.amt, 0))}</b></td><td class="right"><b>${money0(mm2.filter((r) => r.agent === a).reduce((s2, r) => s2 + r.amt, 0))}</b></td>`).join('');
    const all = [...ml, ...mm2].reduce((s2, r) => s2 + r.amt, 0);
    return `<div class="table-wrap"><table class="t inc-t"><thead><tr><th rowspan="2">Month</th>${head1}<th rowspan="2" class="right">Total</th></tr><tr>${head2}</tr></thead><tbody>${rowsHtml}
      <tr class="inc-tot"><td>Total</td>${tot}<td class="right"><b>${money0(all)}</b></td></tr></tbody></table></div>`;
  };
  async function drawInc() {
    const el = page.querySelector('#incCard'); if (!el) return;
    const tabs = [['income', 'All income'], ['mcpaid', 'Agent commissions paid'], ['apps', 'Apps per agent']];
    try {
      if (im.tab === 'income' && (!incData || incData.year !== im.year)) incData = await GET('/reports/income?year=' + im.year);
      if (im.tab !== 'income' && (!agData || agData.year !== im.year)) agData = await GET('/reports/agents?year=' + im.year);
    } catch (x) { el.innerHTML = `<div class="err">${esc(x.message)}</div>`; return; }
    const years = [...new Set([nowY, nowY - 1, nowY - 2, ...(incData?.years || [])])].sort((a, b) => b - a);
    let body = '';
    if (im.tab === 'income') body = incTable();
    else if (im.tab === 'mcpaid') body = `<div class="hint" style="margin:0 0 8px">Per agent: Life &amp; IRA = agent share of the policies ticked Paid (month of the policy) · Medicare = Comm $ ticked Paid (month it was ticked; auto-paid lines before 5/1/2026 not included).</div>${commPaid()}`;
    else body = `<h3 class="rp-k" style="margin-top:0">Medicare apps (by App date)</h3>${pivot(agData.mcApps, (r) => r.n, num)}<h3 class="rp-k">Life &amp; IRA apps (by Date)</h3>${pivot(agData.laApps, (r) => r.n, num)}<h3 class="rp-k">Life &amp; IRA agent share</h3>${pivot(agData.laApps, (r) => r.share, money0)}`;
    el.innerHTML = `<div class="card-head"><h2>Income &amp; agents</h2><div class="seg">${tabs.map(([k, l]) => `<button type="button" class="btn small ${im.tab === k ? 'primary' : ''}" data-inc-tab="${k}">${l}</button>`).join('')}
      <select data-inc-year style="width:auto;margin-left:8px">${years.map((y) => `<option ${y === im.year ? 'selected' : ''}>${y}</option>`).join('')}</select>
      <button type="button" class="btn small" data-inc-csv>CSV</button></div></div>${body}`;
  }
  const incClick = (e) => {
    const t = e.target.closest('[data-inc-tab]'); if (t) { im.tab = t.dataset.incTab; drawInc(); return true; }
    if (e.target.closest('[data-inc-csv]')) {
      const tables = page.querySelectorAll('#incCard table'); const q = (v) => (/[",\n]/.test(v) ? `"${v.replace(/"/g, '""')}"` : v);
      const lines = []; tables.forEach((tb, i) => { if (i) lines.push(''); tb.querySelectorAll('tr').forEach((tr) => lines.push([...tr.children].map((c) => q(c.textContent.trim().replace(/^–$/, ''))).join(','))); });
      const el = document.createElement('a'); el.href = URL.createObjectURL(new Blob(['﻿' + lines.join('\r\n')], { type: 'text/csv' }));
      el.download = `${im.tab}-${im.year}.csv`; document.body.appendChild(el); el.click(); el.remove(); return true;
    }
    const c = e.target.closest('.inc-c'); if (!c || !incData) return false;
    const src = c.dataset.src; const mo = c.dataset.mo;
    const list = incData.items.filter((x) => x.src === src && (mo === 'all' ? true : mo === 'v' ? x.vincent : !x.vincent && x.d && Number(x.d.slice(5, 7)) === Number(mo)))
      .sort((a, b) => String(a.d || '').localeCompare(String(b.d || '')));
    const lbl = SRC.find(([k]) => k === src)[1];
    const sm = (f) => money0(list.reduce((a, x) => a + (f(x) || 0), 0));
    const extraH = src === 'la' ? '<th>How</th><th class="right">Agent share</th><th>Agent</th><th class="right">Net</th>' : src === 'trust' ? '<th class="right">Attorney</th><th class="right">Notary</th><th class="right">Net</th>' : '';
    const extra = (x) => (src === 'la' ? `<td class="small muted">${esc(x.how || '')}</td><td class="right">${x.share ? money0(x.share) : ''}</td><td>${esc(first(x.agent))}</td><td class="right">${money0(x.amt - (x.cost || 0))}</td>`
      : src === 'trust' ? `<td class="right">${money0(x.atty || 0)}</td><td class="right">${money0(x.notary || 0)}${x.notary_by ? ` <span class="faint small">${esc(x.notary_by)}</span>` : ''}</td><td class="right">${money0(x.amt - (x.cost || 0))}</td>` : '');
    const extraF = src === 'la' ? `<td></td><td class="right"><b>${sm((x) => x.share)}</b></td><td></td><td class="right"><b>${sm((x) => x.amt - (x.cost || 0))}</b></td>`
      : src === 'trust' ? `<td class="right"><b>${sm((x) => x.atty)}</b></td><td class="right"><b>${sm((x) => x.notary)}</b></td><td class="right"><b>${sm((x) => x.amt - (x.cost || 0))}</b></td>` : '';
    modal(`${lbl} · ${mo === 'all' ? incData.year : mo === 'v' ? 'Vincent ' + incData.year : MON[mo - 1] + ' ' + incData.year}`, `<div style="max-height:60vh;overflow:auto"><table class="t rp-t"><thead><tr><th>Date</th><th>Name</th><th class="right">Amount</th>${extraH}</tr></thead><tbody>
      ${list.map((x) => `<tr><td>${x.d ? fmtDate(x.d) : '—'}</td><td>${esc(x.name)}${x.est ? ' <span class="faint small">usual price</span>' : ''}${x.unpaid ? ' <span class="badge b-warn small">not paid</span>' : ''}</td><td class="right">${money0(x.amt)}</td>${extra(x)}</tr>`).join('') || '<tr><td colspan="6" class="muted">Nothing</td></tr>'}
      </tbody><tfoot><tr><td></td><td><b>${list.length} line${list.length === 1 ? '' : 's'}</b></td><td class="right"><b>${sm((x) => x.amt)}</b></td>${extraF}</tr></tfoot></table></div>`, { wide: true });
    return true;
  };

  const draw = () => {
    const max = Math.max(1, ...d.byMonth.map((r) => r.total));
    const kinds = {}; for (const r of d.byCarrier) (kinds[r.kind] ||= []).push(r);
    const thisM = todayISO().slice(0, 7);
    page.innerHTML = `
    <div class="page-head"><div><h1>Reports</h1><div class="sub">OBM clients ${Number(d.counts?.obm || 0).toLocaleString()} · Medicare clients (folders) ${Number(d.counts?.medicare || 0).toLocaleString()}</div></div></div>
    ${builder()}
    <div class="card" id="incCard"></div>
    <div class="grid2">
      <div class="card"><h2>New effective policies per month</h2>
        <div class="hint" style="margin:-4px 0 8px">By effective date. OBM: renewals left out (note "Renew…", or the client already had a policy in the 15 months before); note "Applied…" counts as new. Medicare: by Eff date, cancelled left out.</div>
        <table class="t rp-m"><tbody>${d.byMonth.map((r) => `<tr class="${r.month > thisM ? 'muted' : ''}">
          <td class="nowrap" style="width:80px">${MON[Number(r.month.slice(5)) - 1]} ${r.month.slice(0, 4)}</td>
          <td><div class="bar" style="width:${(r.total / max) * 100}%"></div></td><td class="small muted nowrap" style="width:170px">OBM ${r.obm} · Medicare ${r.medicare}${r.month > thisM ? ' · upcoming' : ''}</td>
          <td class="right" style="width:50px"><b>${r.total}</b></td></tr>`).join('')}</tbody></table>
      </div>
      <div>
        <div class="card"><div class="card-head"><h2>Policies by carrier</h2>
          <div class="seg">${d.years.map((y) => `<button class="btn small ${y === d.year ? 'primary' : ''}" data-yr="${y}">${y}</button>`).join('')}</div></div>
          ${Object.entries(kinds).map(([k, rows]) => `<h3 class="rp-k">${esc(k)} <span class="muted small">· ${rows.reduce((a, r) => a + r.n, 0)} in ${d.year} (effective date)</span></h3>
            <table class="t"><thead><tr><th>Carrier</th>${k === 'Medicare' ? '' : '<th class="right">New</th>'}<th class="right">All</th></tr></thead><tbody>${rows.map((r) => `<tr><td>${esc(r.carrier)}</td>${k === 'Medicare' ? '' : `<td class="right">${r.new_n}</td>`}<td class="right"><b>${r.n}</b></td></tr>`).join('')}</tbody><tfoot><tr class="inc-tot"><td><b>Total</b></td>${k === 'Medicare' ? '' : `<td class="right"><b>${rows.reduce((a, r) => a + Number(r.new_n || 0), 0)}</b></td>`}<td class="right"><b>${rows.reduce((a, r) => a + r.n, 0)}</b></td></tr></tfoot></table>`).join('') || `<div class="muted">No policies in ${d.year}</div>`}
        </div>
        <div class="card"><h2>Notes written</h2>
          <table class="t"><thead><tr><th>Who</th><th class="right">This month</th><th class="right">Last month</th></tr></thead>
          <tbody>${d.byUser.map((r) => `<tr><td>${esc(r.who)}</td><td class="right">${r.this_month}</td><td class="right">${r.last_month}</td></tr>`).join('') || '<tr><td colspan="3" class="muted">No notes yet</td></tr>'}</tbody></table></div>
      </div>
    </div>`;
    showOut(); drawInc();
  };
  draw();
  page.onclick = async (e) => {
    if (incClick(e)) return;
    const y = e.target.closest('[data-yr]');
    if (y) { m.year = Number(y.dataset.yr); d = await GET('/reports?year=' + m.year); draw(); return; }
    const a = e.target.closest('[data-a]')?.dataset.a;
    if (a === 'clear') { m.f = { type: m.f.type, one: '1', live: '1' }; last = null; draw(); }
    else if (a === 'csv' && last) {
      const c = cols(last.type); const q = (v) => { const t = v === null || v === undefined ? '' : String(v); return /[",\n]/.test(t) ? `"${t.replace(/"/g, '""')}"` : t; };
      const text = [c.map(([h]) => q(h)).join(','), ...last.rows.map((r) => c.map(([, , g]) => q(g(r))).join(','))].join('\r\n');
      const el = document.createElement('a'); el.href = URL.createObjectURL(new Blob(['﻿' + text], { type: 'text/csv' }));
      el.download = `report-${last.type}-${todayISO()}.csv`; document.body.appendChild(el); el.click(); el.remove();
    }
  };
  page.onchange = (e) => { if (e.target.matches('[data-inc-year]')) { im.year = Number(e.target.value); drawInc(); return; } if (e.target.name === 'type') { read(); m.f.carrier = ''; m.f.status = ''; m.f.one = '1'; m.f.live = '1'; m.f.new = ''; last = null; draw(); } };
  page.onsubmit = (e) => { if (e.target.id === 'rpf') { e.preventDefault(); run(); } };
}

// ---------- Search ----------
export async function searchPage(page) {
  const m = (memo.search ||= {});
  const carriers = [...new Set([...listVals('obm_carrier'), ...listVals('medicare_carrier')].map((x) => x.value))].sort();
  const f = (n, l, ph = '') => `<label class="f"><span>${l}</span><input type="text" name="${n}" value="${esc(m[n] || '')}" placeholder="${ph}"${n === 'dob' ? ' data-date' : ''}></label>`;
  page.innerHTML = `
    <div class="page-head"><div><h1>Search</h1><div class="sub">Fill any fields - all filled fields must match</div></div></div>
    <form class="card" id="sf"><div class="fields">
      ${f('first', 'First name')}${f('last', 'Last name')}${f('dob', 'Date of birth', 'MM/DD/YYYY')}${f('phone', 'Phone')}
      ${f('ssn4', 'SSN (last 4)')}${f('email', 'Email')}${f('address', 'Address / city / zip')}${f('medicare', 'Medicare #')}
      ${f('client_no', 'Client #')}${f('case_no', 'Case #')}
      <label class="f"><span>Carrier</span><select name="carrier">${opts(carriers, m.carrier || '', { blankText: 'Any' })}</select></label>
    </div><div class="btnrow" style="margin-top:22px"><button class="btn primary">Search</button><button type="button" class="btn" id="clr">Clear</button></div></form>
    <div class="card hidden" id="out"></div>`;
  const form = page.querySelector('#sf'); const out = page.querySelector('#out');
  wireRows(out);
  const run = async () => {
    const data = formData(form); Object.assign(m, data);
    const qs = Object.entries(data).filter(([, v]) => v).map(([k, v]) => `${k}=${encodeURIComponent(v)}`).join('&');
    if (!qs) { out.classList.add('hidden'); return; }
    const d = await GET('/search?' + qs);
    out.classList.remove('hidden');
    out.innerHTML = `<div class="muted small" style="padding:8px 14px">${d.total} found${d.total >= 200 ? ' (showing first 200)' : ''}</div>` + clientRows(d.rows);
  };
  form.onsubmit = (e) => { e.preventDefault(); run().catch((x) => toast(x.message, true)); };
  page.querySelector('#clr').onclick = () => { for (const k of Object.keys(m)) delete m[k]; searchPage(page); };
  if (Object.values(m).some(Boolean)) await run();
}

export function placeholder(page, title, text) {
  page.innerHTML = `<div class="page-head"><h1>${esc(title)}</h1></div><div class="card empty"><h2>Coming soon</h2><p>${esc(text)}</p></div>`;
}

export function passwordPage(page) {
  page.innerHTML = `<div class="page-head"><h1>Change password</h1></div>
    <form class="card" style="max-width:480px"><div class="error-box hidden"></div><div class="fields" style="grid-template-columns:1fr">
    <label class="f"><span>Current password</span><input type="password" name="old" autocomplete="current-password"></label>
    <label class="f"><span>New password (8+ characters)</span><input type="password" name="new" autocomplete="new-password"></label>
    <label class="f"><span>New password again</span><input type="password" name="new2" autocomplete="new-password"></label></div>
    <div style="margin-top:22px"><button class="btn primary">Save</button></div></form>`;
  const form = page.querySelector('form'); const err = form.querySelector('.error-box');
  form.onsubmit = async (e) => {
    e.preventDefault(); err.classList.add('hidden');
    const d = formData(form);
    try {
      if (d.new !== d.new2) throw new Error('The two new passwords are different');
      await api('POST', '/password', d); toast('Password changed'); form.reset();
    } catch (x) { err.textContent = x.message; err.classList.remove('hidden'); }
  };
}
