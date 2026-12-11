// Trang tab (cases delegated to back office) and Resources (phone contacts).
import { cheer } from './cheer.js';
import { rtLive } from './chat/chat.js';
import { state, api, GET, esc, toast, modal, confirmBox, formData, opts, listVals, isAdmin, fmtDate, fmtDateTime, fmtDay, fullName, todayISO, smartDate, shortName } from './core.js';

const memo = { show: 'open', from: '', result: '', sort: '', q: '' };
const COL_DEFAULT = { cb: 74, from: 70, car: 66, case: 78, date: 62, added: 62, doneat: 62, todo: 230, free: 190 };   // Ghi chú (note) takes the rest
const colKey = () => 'pb.trangCols.' + (state.user?.id || '0');
const getCols = () => { try { return JSON.parse(localStorage.getItem(colKey()) || '{}') || {}; } catch { return {}; } };
const setCols = (o) => { try { localStorage.setItem(colKey(), JSON.stringify(o)); } catch {} };
const ZOOM_KEY = 'pb.trangZoom';
const getZoom = () => { try { const z = Number(localStorage.getItem(ZOOM_KEY)); return z >= 80 && z <= 160 ? z : 100; } catch { return 100; } };
const setZoom = (z) => { try { localStorage.setItem(ZOOM_KEY, String(z)); } catch {} };
const md = (iso) => { const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(iso || ''); return m ? `${m[2]}/${m[3]}` : ''; };
const remCls = (d, today) => { if (!d) return ''; const in7 = new Date(new Date(today + 'T12:00:00').getTime() + 7 * 86400000).toISOString().slice(0, 10); return d < today ? 'late' : d <= in7 ? 'soon' : 'later'; };
// Los Angeles clock + Trang's hours (LA time)
function laNow() {
  const f = new Intl.DateTimeFormat('en-US', { timeZone: 'America/Los_Angeles', weekday: 'short', month: '2-digit', day: '2-digit', hour: 'numeric', minute: '2-digit' }).formatToParts(new Date());
  const g = (k) => (f.find((p) => p.type === k) || {}).value || '';
  return { day: g('weekday'), text: `${g('month')}/${g('day')} · ${g('hour')}:${g('minute')} ${g('dayPeriod')}` };
}
function freeCell(r, can, today) {
  const chip = r.free_remind ? `<span class="fu ${remCls(r.free_remind, today)}" title="${esc(fmtDate(r.free_remind))}">Nhắc ${md(r.free_remind)}</span>` : '';
  const txt = r.free_note ? `<div class="free-txt">${esc(r.free_note)}</div>` : '';
  return `<div class="free-ed ${can ? 'can' : ''}" ${can ? 'title="Double-click to write"' : ''}>
    <div class="free-view">${chip || txt ? chip + txt : `<span class="cv-empty">${can ? 'Double-click to write…' : '—'}</span>`}</div>
    <div class="free-form hidden"><textarea style="min-height:90px">${esc(r.free_note || '')}</textarea>
      <div class="btnrow" style="margin-top:6px;align-items:center"><span class="small muted">Nhắc</span><input type="text" class="free-date" data-date placeholder="mm/dd" value="${esc(fmtDate(r.free_remind || ''))}" style="width:110px">
        <button class="btn small primary" data-act="free-save">Save</button><button class="btn small" data-act="free-cancel">Cancel</button></div></div></div>`;
}
const RESULT_CLS = { 'Follow Up': 'b-warn', Processing: 'b-obm', Done: 'b-med', 'C.O': 'b-mc' };
const carrierRows = () => { const seen = new Set(); return [...listVals('obm_carrier'), ...listVals('medicare_carrier')].filter((x) => { const k = x.value.toLowerCase(); if (seen.has(k)) return false; seen.add(k); return true; }); };
const carrierNames = () => [...new Set([...listVals('obm_carrier'), ...listVals('medicare_carrier')].map((x) => x.value))];

// "Send to Trang" (new case) or "Edit case" (case #, carrier, date). From = the person logged in.
export function delegateModal(pre = {}, row = null, onDone) {
  const r = row || {};
  const m = modal('Send Case to Trang', `
    <div class="fields">
      <div class="f"><span>From</span><b>${esc(row ? r.from_name : state.user.display_name)}</b></div>
      <label class="f"><span>Case (Client #)</span><input type="text" name="client_no" inputmode="numeric" value="${esc(r.client_no || pre.client_no || '')}"></label>
      <div class="f"><span></span><span class="small muted" id="cname">&nbsp;</span></div>
      <label class="f"><span>Carrier</span><input type="text" name="carrier" list="carrierList" placeholder="Choose or type" value="${esc(r.carrier || pre.carrier || '')}">
        <datalist id="carrierList">${carrierNames().map((c) => `<option value="${esc(c)}">`).join('')}</datalist></label>
      <label class="f callc"><span></span><span class="chk"><input type="checkbox" name="call_client" ${(row ? r.call_client : pre.call_client) ? 'checked' : ''}> ☎ Gọi khách</span></label>
      <label class="f"><span>Date</span><input type="text" name="task_date" data-date placeholder="mm/dd" value="${esc(fmtDate(r.task_date || todayISO()))}"></label>
      ${row ? '' : '<label class="f"><span>Cần làm</span><textarea name="todo" style="min-height:110px"></textarea></label>'}
    </div>`, {
    wide: true, submitText: row ? 'Save' : 'Send to Trang',
    onSubmit: async (f, close) => {
      const d = formData(f);
      d.task_date = row && d.task_date === fmtDate(row.task_date) ? row.task_date : smartDate(d.task_date);   // typed date -> a real date (year this year or later)
      if (row) await api('PUT', '/trang/' + row.id, d); else await api('POST', '/trang', d);
      close(); toast(row ? 'Saved' : 'Sent to Trang'); onDone?.();
    },
  });
  const look = async () => {
    const no = m.form.client_no.value.trim(); const el = m.form.querySelector('#cname');
    if (!/^\d{4,6}$/.test(no)) { el.innerHTML = '&nbsp;'; return; }
    try { const x = await GET('/clients/no/' + no); el.textContent = fullName(x); } catch { el.textContent = 'Client # not found'; }
  };
  let t; m.form.client_no.oninput = () => { clearTimeout(t); t = setTimeout(look, 300); };
  look();
}

function editable(r, field, canEdit = true) {
  const val = r[field] || '';
  return `<div class="ed" data-field="${field}">
    <div class="ed-view"><div style="white-space:pre-wrap">${esc(val) || '<span class="faint">—</span>'}</div>
      ${canEdit ? `<button class="link" data-act="ed">${val ? 'Edit' : '+ Add'}</button>` : ''}</div>
    <div class="ed-form hidden"><textarea style="min-height:90px">${esc(val)}</textarea>
      <div class="btnrow" style="margin-top:6px"><button class="btn small primary" data-act="ed-save">Save</button><button class="btn small" data-act="ed-cancel">Cancel</button></div></div>
  </div>`;
}

// Ghi chú = list of entries, newest on top. An entry starts after a blank line (or with "- " in old notes). Only the 2 newest show; older ones are in History.
function splitBullets(text) {
  const out = []; let fresh = true;
  for (const line of String(text || '').split('\n')) {
    if (!line.trim()) { fresh = true; continue; }
    if (fresh || /^\s*-\s/.test(line) || !out.length) out.push(line); else out[out.length - 1] += '\n' + line;
    fresh = false;
  }
  return out.filter((x) => x.trim());
}
function noteCell(r, canNote) {
  const b = splitBullets(r.note);
  return `<div class="ed note-ed ${canNote ? 'can' : ''}" data-field="note" ${canNote ? 'title="Double-click to write"' : ''}>
    <div class="ed-view">
      ${b.length ? `<div style="white-space:pre-wrap">${esc((r.note_top || b.slice(0, 2)).join('\n'))}</div>` : `<span class="cv-empty">${canNote ? 'Double-click to write…' : '—'}</span>`}
      ${b.length > 2 ? `<button class="link small always" data-act="hist">+ ${b.length - 2} older (History)</button>` : ''}
      ${canNote && b.length ? '<div class="btnrow" style="gap:12px"><button class="link" data-act="ed">Edit all</button></div>' : ''}</div>
    <div class="ed-form hidden"><textarea style="min-height:110px">${esc(r.note || '')}</textarea>
      <div class="btnrow" style="margin-top:6px"><button class="btn small primary" data-act="ed-save">Save</button><button class="btn small" data-act="ed-cancel">Cancel</button></div></div>
    <div class="add-form hidden"><textarea style="min-height:64px" placeholder="Type, then Enter to save (Shift+Enter = new line, Esc = cancel)"></textarea></div>
  </div>`;
}

const HIST_LABEL = { todo: 'Cần làm', note: 'Ghi chú', client_no: 'Case # changed', carrier: 'Carrier changed', task_date: 'Date changed',
  result: 'Process changed', call_client: 'Gọi khách', done: 'Done / Open', free_note: 'Free notes changed', free_remind: 'Nhắc date changed' };
// each saved version of Ghi chú / Cần làm holds the whole text: show only the lines that are new in that version
function newLines(entries) {
  let prev = new Set(); const out = [];
  for (const h of entries) {
    const lines = String(h.value || '').split('\n').map((x) => x.trim()).filter(Boolean);
    const fresh = lines.filter((l) => !prev.has(l));
    if (fresh.length) out.push({ text: fresh.join('\n'), at: h.at, by: h.by_name });
    prev = new Set(lines);
  }
  return out.reverse();
}
async function historyPanel(row) {
  document.querySelector('.drawer')?.remove();
  const list = await GET(`/trang/${row.id}/history`);
  const asc = [...list].reverse();
  const notes = newLines(asc.filter((h) => h.field === 'note'));
  const todos = newLines(asc.filter((h) => h.field === 'todo'));
  const changes = list.filter((h) => h.field === 'client_no' || h.field === 'done');
  const when = (at, by) => `<span class="hwhen">· ${at ? fmtDateTime(at) : ''}${by ? ' · ' + esc(by) : ''}</span>`;
  const line = (text, at, by) => `<div class="hline"><span style="white-space:pre-wrap">${esc(text)}</span> ${when(at, by)}</div>`;
  const sec = (title, html) => `<div class="hsec">${title}</div>${html || '<div class="muted small" style="padding:6px 4px">—</div>'}`;
  const el = document.createElement('div');
  el.className = 'drawer';
  el.innerHTML = `<div class="drawer-head"><div><h2>History</h2><div class="small muted">Case ${esc(row.client_no || '')} ${row.client_id ? '· ' + esc(fullName(row)) : ''}</div></div>
    <button class="btn small" data-x>Close</button></div>
    ${sec('Ghi chú - all', notes.length ? notes.map((n) => line(n.text, n.at, n.by)).join('') : (row.note ? line(row.note, null, '') : ''))}
    ${sec('Cần làm - all', todos.length ? todos.map((n) => line(n.text, n.at, n.by)).join('') : (row.todo ? line(row.todo, null, '') : ''))}
    ${sec('Changes - all', changes.map((h) => line((h.field === 'client_no' ? 'Case # ' : '') + String(h.value || ''), h.at, h.by_name)).join(''))}`;
  document.body.appendChild(el);
  el.querySelector('[data-x]').onclick = () => el.remove();
}

function deleteModal(row, onDone) {
  const isTrang = state.user.role === 'backoffice';
  modal('Delete Case', isTrang ? '<p>Delete this case?</p>' : `
    <p style="margin-top:0">Why are you deleting this case?</p>
    <div style="display:grid;gap:10px">
      <label class="check"><input type="radio" name="why" value="No longer needed" checked> No longer needed</label>
      <label class="check"><input type="radio" name="why" value="Case done"> Case done</label>
      <label class="check"><input type="radio" name="why" value="other"> Other: <input type="text" name="other" style="width:280px"></label>
    </div>`, {
    submitText: 'Delete', danger: true,
    onSubmit: async (f, close) => {
      let reason = null;
      if (!isTrang) {
        const why = f.querySelector('[name=why]:checked').value;
        reason = why === 'other' ? f.other.value.trim() : why;
        if (!reason) throw new Error('Write the reason');
        if (why === 'other') reason = 'Other: ' + reason;
      }
      await api('DELETE', '/trang/' + row.id, { reason }); close(); if (reason === 'Case done') cheer(); toast('Deleted'); onDone();
    },
  });
}

export async function trangPage(host) {
  const page = document.createElement('div');
  host.replaceChildren(page);
  const canMark = ['backoffice', 'admin'].includes(state.user.role);
  const isTrang = state.user.role === 'backoffice';
  host.closest('.page')?.classList.add('wide');
  if (memo.show === 'contacts') memo.show = 'open';
  let zoom = getZoom();
  page.innerHTML = `
    <div class="page-head"><div><h1>Trang</h1><div class="sub">Cases sent to Trang (back office). Case = Client # - click it to open the client. Click Carrier, Date or ✎ to change them.</div></div>
      </div>
    <div class="tstrip">
      <div class="sb"><div class="lbl">Los Angeles time</div><div class="clock"><span id="laDay"></span> <span id="laTime"></span></div></div>
      <div class="sb"><div class="lbl">Trang's hours (LA time)</div>
        <div class="days"><span>Mon</span><span>Tue</span><span>Wed <em>until 1pm</em></span><span>Thu</span><span>Fri</span><span class="hr">9am – 5pm</span></div></div>
      <div class="sb st-box" id="stBox"><div class="lbl">Status</div><div id="stVal"></div></div>
      <div class="sb"><div class="lbl">Office</div><div class="office">714 640 6654</div></div>
    </div>
    <div class="tabs" id="show"><button data-s="open">Open <span class="n" id="nOpen"></span></button><button data-s="done">Done</button>${canMark ? '<button type="button" id="contactsBtn">Contacts</button>' : ''}</div>
    <div class="searchbar" id="filters"><button type="button" class="plusbtn" id="plus" title="Add a case">+</button><input type="search" id="tq" placeholder="Search: Client #, name, Cần làm, Ghi chú…" value="${esc(memo.q)}" style="width:260px"><select id="from" style="width:auto"></select>
      <select id="sort" style="width:auto"><option value="">Sort: Date to do (Nhắc counts)</option><option value="due" ${memo.sort === 'due' ? 'selected' : ''}>Sort: Due date only</option></select>
      <a href="#" class="link small" id="resetCols" style="margin-left:auto;margin-right:14px">Reset columns</a><span class="zoom" style="margin-left:0">Zoom <button type="button" id="zm" title="Smaller">−</button><b id="zv"></b><button type="button" id="zp" title="Bigger">+</button></span></div>
    <div class="card" id="res"></div>`;
  // clock (stops when the page is left)
  const tick = () => { if (!page.isConnected) { clearInterval(clock); return; } const n = laNow(); page.querySelector('#laDay').textContent = n.day; page.querySelector('#laTime').textContent = n.text; };
  const clock = setInterval(tick, 20000); tick();
  // status: Online (yellow box) / Offline - only Trang changes it
  const showStatus = (st) => {
    const on = st?.value === 'on';
    page.querySelector('#stBox').classList.toggle('on', on);
    page.querySelector('#stVal').innerHTML = isTrang
      ? `<select id="stSel" class="stsel ${on ? 'on' : 'off'}"><option value="on" ${on ? 'selected' : ''}>● Online</option><option value="off" ${on ? '' : 'selected'}>● Offline</option></select>`
      : `<span class="stsel-ro ${on ? 'on' : 'off'}">● ${on ? 'Online' : 'Offline'}</span>`;
    const sel = page.querySelector('#stSel');
    if (sel) sel.onchange = async () => { try { showStatus(await api('PUT', '/trang-status', { value: sel.value })); toast(sel.value === 'on' ? 'You are Online' : 'You are Offline'); } catch (x) { toast(x.message, true); } };
  };
  const applyZoom = () => { page.querySelector('#zv').textContent = zoom + '%'; page.querySelector('#res').style.setProperty('--tz', zoom / 100); };
  page.querySelector('#zp').onclick = () => { zoom = Math.min(160, zoom + 10); setZoom(zoom); applyZoom(); };
  page.querySelector('#zm').onclick = () => { zoom = Math.max(80, zoom - 10); setZoom(zoom); applyZoom(); };
  applyZoom();
  const res = page.querySelector('#res');
  let rows = [];
  let adding = false;
  const markTabs = () => {
    page.querySelectorAll('#show [data-s]').forEach((b) => b.classList.toggle('on', b.dataset.s === memo.show));
    page.querySelector('#plus').classList.toggle('hidden', memo.show !== 'open');
    page.querySelector('#sort').classList.toggle('hidden', memo.show === 'done');
  };
  // true while somebody is typing / editing inside the table (a refresh would wipe what they type)
  const isBusy = () => adding || document.body.classList.contains('col-dragging') || !!document.querySelector('.overlay')
    || !!res.querySelector('.cell-input, .ed-form:not(.hidden), .add-form:not(.hidden), .free-form:not(.hidden)')
    || !!document.activeElement?.matches?.('#res input:not([type=checkbox]), #res textarea, #res select');
  const cache = {};   // last answer per tab / filter: shown at once when you switch back, then refreshed
  const load = async (o = {}) => {
    res.onclick = null;
    const done = memo.show === 'done';
    const key = `${memo.show}|${memo.from}|${done ? '' : memo.sort}|${memo.q}`;
    const paint = (d) => {
    rows = d.rows;
    showStatus(d.status);
    page.querySelector('#nOpen').textContent = `(${d.open})`;
    document.getElementById('trangCount')?.replaceChildren(document.createTextNode(d.open ? `(${d.open})` : ''));
    page.querySelector('#from').innerHTML = opts(d.froms, memo.from, { blankText: 'From: everyone' });
    const today = todayISO();
    const first = (n) => shortName(n);
    const shortC = (n) => { const x = carrierRows().find((l) => l.value.toLowerCase() === String(n || '').toLowerCase()); return (x && x.extra) || n || ''; };
    const counts = {}; if (!done) for (const r of rows) if (r.client_no) counts[r.client_no] = (counts[r.client_no] || 0) + 1;
    const flag = (no) => (counts[no] > 1 ? '<span class="dupflag" title="This Client # is also in the list">⚠</span>' : '');
    const addRow = () => `<tr class="addrow" id="addRow"><td></td><td class="nowrap">${esc(first(state.user.display_name))}</td>
      <td><select name="carrier" style="width:70px"><option value=""></option>${carrierRows().map((l) => `<option value="${esc(l.value)}">${esc(l.extra || l.value)}</option>`).join('')}</select></td>
      <td class="case"><input type="text" name="client_no" inputmode="numeric" maxlength="6" style="width:72px"><span id="addFlag"></span></td>
      <td><input type="text" name="task_date" data-date value="${esc(fmtDate(todayISO()).slice(0, 5))}" style="width:62px"></td>
      <td class="col-todo"><input type="text" name="todo" placeholder="Cần làm" style="width:100%"></td>
      <td class="col-note">${canMark ? '<input type="text" name="note" placeholder="Ghi chú" style="width:100%">' : ''}</td>
      <td class="nowrap"><button class="link" data-act="case-save">Save</button> · <button class="link" data-act="case-cancel">Esc</button></td></tr>`;
    const showTable = rows.length || (adding && !done);
    res.innerHTML = !showTable ? `<div class="empty">${memo.q ? `Nothing found for "${esc(memo.q)}" in ${done ? 'Done' : 'Open'}.` : 'Nothing here.'}</div>` : `<div class="table-wrap"><table class="t trang trang2 trang3">${(() => {
        const ids = ['cb', 'from', 'car', 'case', ...(done ? ['added', 'doneat'] : ['date']), 'todo', 'note', 'free'];
        const saved = getCols();
        return `<colgroup>${ids.map((id) => { const w = saved[id] || COL_DEFAULT[id]; return `<col data-cid="${id}"${w ? ` style="width:${w}px"` : ''}>`; }).join('')}</colgroup>`;
      })()}<thead><tr>
      <th class="cb" data-cid="cb">Done<i class="grip"></i></th><th data-cid="from">From<i class="grip"></i></th><th data-cid="car">Carrier<i class="grip"></i></th><th data-cid="case">Case<i class="grip"></i></th>${done ? '<th data-cid="added">Added<i class="grip"></i></th><th data-cid="doneat">Done<i class="grip"></i></th>' : '<th data-cid="date">Date<i class="grip"></i></th>'}
      <th class="col-todo" data-cid="todo">Cần làm<i class="grip"></i></th><th class="col-note" data-cid="note">Ghi chú<i class="grip"></i></th><th class="col-free" data-cid="free">Free notes (Trang)<i class="grip"></i></th></tr></thead><tbody>
      ${adding && !done ? addRow() : ''}
      ${rows.map((r) => `<tr data-id="${r.id}">
        <td class="cb"><input type="checkbox" data-done ${r.done ? 'checked' : ''} ${canMark ? '' : 'disabled title="Only Trang can mark done"'}>
          <span class="lk"><button class="link" data-act="hist">History${r.n_history ? ` (${r.n_history})` : ''}</button><button class="link danger" data-act="del">Delete</button></span></td>
        <td class="nowrap">${esc(first(r.from_name))}</td>
        <td class="nowrap"><span class="cv ab" data-edit="carrier">${esc(shortC(r.carrier)) || '<span class="cv-empty">—</span>'}</span><button class="callbadge ${r.call_client ? 'on' : 'off'}" data-call title="Gọi khách">☎</button></td>
        <td class="nowrap case">${r.client_id ? `<a href="#/client/${r.client_id}">${r.client_no}</a>` : r.client_no ? `<span class="b-red" title="Client # not found">${esc(r.client_no)}?</span>` : ''}<button class="link pen" data-edit-case title="Change case #">✎</button>${flag(r.client_no)}</td>
        ${done ? `<td class="nowrap" title="${esc(fmtDay(r.created_at))}">${esc(fmtDay(r.created_at).slice(0, 5))}</td><td class="nowrap" title="${esc(fmtDay(r.done_at))}">${esc(fmtDay(r.done_at).slice(0, 5))}</td>`
          : `<td class="nowrap"><span class="cv ${{ late: 'b-red', soon: 'b-med' }[remCls(r.task_date, today)] || ''}" data-edit="task_date" title="${esc(fmtDate(r.task_date))}">${md(r.task_date) || '<span class="cv-empty">—</span>'}</span></td>`}
        <td class="col-todo">${editable(r, 'todo', !isTrang)}</td>
        <td class="col-note small">${noteCell(r, canMark)}</td>
        <td class="col-free">${freeCell(r, canMark, today)}</td></tr>`).join('')}
      </tbody></table></div><datalist id="carrierList">${carrierNames().map((c) => `<option value="${esc(c)}">`).join('')}</datalist>`;
    if (adding && !done) {
      const row = res.querySelector('#addRow'); const no = row.querySelector('[name=client_no]');
      const check = () => { const v = no.value.replace(/\D/g, ''); row.querySelector('#addFlag').innerHTML = v && counts[v] ? '<span class="dupflag" title="This Client # is already in the list">⚠</span>' : ''; };
      no.oninput = check;
      no.focus();
    }
    };
    if (o.cached && cache[key]) paint(cache[key]);
    try {
      const d = await GET(`/trang?show=${memo.show}&from=${encodeURIComponent(memo.from)}${!done && memo.sort ? '&sort=' + memo.sort : ''}${memo.q ? '&q=' + encodeURIComponent(memo.q) : ''}`, { bg: !!o.silent });   // v79: auto refresh = not "working"
      if (o.silent) {
        // background refresh: only when something changed, and never while somebody is typing / editing here
        if (key !== `${memo.show}|${memo.from}|${memo.show === 'done' ? '' : memo.sort}|${memo.q}` || !page.isConnected) return;
        if (JSON.stringify(d) === JSON.stringify(cache[key])) return;
        if (isBusy()) { if (o.who) toast(`${o.who} just changed${o.no ? ' case #' + o.no : ' a case'} - it shows after you save`); return; }
        const sc = res.querySelector('.table-wrap'); const sx = sc?.scrollLeft || 0; const sy = sc?.scrollTop || 0;
        cache[key] = d; paint(d);
        const nw = res.querySelector('.table-wrap'); if (nw) { nw.scrollLeft = sx; nw.scrollTop = sy; }
        // v81: the line somebody just changed blinks yellow
        if (o.flash) { const tr = res.querySelector(`tr[data-id="${CSS.escape(String(o.flash))}"]`); if (tr) { tr.classList.remove('rt-flash'); void tr.offsetWidth; tr.classList.add('rt-flash'); } }
        return;
      }
      cache[key] = d;
      paint(d);
    } catch (x) {
      if (o.silent) return;
      if (x.status === 401) throw x;
      console.error('Trang', x);
      res.innerHTML = `<div class="error-box">Could not load the list: ${esc(x.message || String(x))} <button class="btn small" id="retryTrang">Retry</button></div>`;
      res.querySelector('#retryTrang').onclick = () => load();
    }
  };
  // click a value to change it (Process, Carrier, Date, Case #)
  const startEdit = (span, field, row) => {
    let el;
    if (field === 'result') { el = document.createElement('select'); el.innerHTML = opts(listVals('trang_result'), row.result || '', { blankText: '—' }); }
    else { el = document.createElement('input'); el.type = 'text'; el.value = field === 'task_date' ? fmtDate(row[field]) : (row[field] || ''); if (field === 'task_date') { el.placeholder = 'mm/dd'; el.style.width = '96px'; } if (field === 'carrier') el.setAttribute('list', 'carrierList'); if (field === 'client_no') el.style.width = '90px'; }
    el.className = 'cell-input';
    span.replaceWith(el); el.focus(); if (field === 'task_date') el.select();
    let saved = false;
    const orig = el.value;
    const save = async () => {
      if (saved) return; saved = true;
      if (el.value !== orig) {
        try {
          const val = field === 'task_date' ? smartDate(el.value) : el.value;
          await api('PUT', '/trang/' + row.id, { [field]: val }); toast(field === 'task_date' ? 'Saved ' + fmtDate(val) : 'Saved');
        } catch (x) { toast(x.message, true); }
      }
      load();
    };
    el.addEventListener('change', save);
    el.addEventListener('blur', save);
    el.addEventListener('keydown', (ev) => { if (ev.key === 'Enter') el.blur(); if (ev.key === 'Escape') { saved = true; load(); } });
  };
  // v81: somebody else changed the same box while it was open here -> show their text and let the person choose (nothing is lost)
  const saveBox = async (form, ta, body, row) => {
    try { await api('PUT', '/trang/' + row.id, body); toast('Saved'); load(); return; } catch (x) {
      if (!x.data?.conflict) throw x;
      form.querySelector('.rt-clash')?.remove();
      const cur = x.data.current || ''; const base = String(body.base || '').trim();
      const mineNew = body.value.split('\n').filter((l) => l.trim() && !base.split('\n').map((b) => b.trim()).includes(l.trim()));
      form.insertAdjacentHTML('beforeend', `<div class="rt-clash"><b>${esc(x.data.by || 'Somebody')}</b> changed this box while you were writing. Their text now:
        <div class="rt-new">${esc(cur) || '<i>(empty)</i>'}</div>
        <div class="btnrow"><button type="button" class="btn small" data-clash="theirs">Use their text</button>
        ${mineNew.length ? '<button type="button" class="btn small primary" data-clash="merge">Add my new lines under it</button>' : ''}
        <button type="button" class="btn small" data-clash="mine">Save mine anyway</button></div></div>`);
      form.querySelector('.rt-clash').onclick = async (ev) => {
        const c = ev.target.closest('[data-clash]')?.dataset.clash; if (!c) return; ev.stopPropagation();
        try {
          if (c === 'theirs') { load(); return; }
          const value = c === 'merge' ? [cur.trimEnd(), ...mineNew].filter(Boolean).join('\n') : ta.value;
          const { base: _b, ...rest } = body;
          await api('PUT', '/trang/' + row.id, { ...rest, value }); toast('Saved'); load();
        } catch (y) { toast(y.message, true); }
      };
    }
  };
  res.addEventListener('dblclick', (e) => {
    const fe = e.target.closest('.free-ed.can');
    if (fe && fe.querySelector('.free-form').classList.contains('hidden')) {
      fe.querySelector('.free-view').classList.add('hidden'); fe.querySelector('.free-form').classList.remove('hidden');
      const ta = fe.querySelector('textarea'); ta.focus(); ta.setSelectionRange(ta.value.length, ta.value.length);
      ta.onkeydown = (ev) => { if (ev.key === 'Escape') load(); };
      return;
    }
    const ed = e.target.closest('.note-ed.can'); if (!ed || !ed.querySelector('.add-form').classList.contains('hidden')) return;
    if (!ed.querySelector('.ed-form').classList.contains('hidden')) return;
    ed.querySelector('.ed-view').classList.add('hidden'); ed.querySelector('.add-form').classList.remove('hidden');
    const ta = ed.querySelector('.add-form textarea'); ta.focus();
    const row = rows.find((x) => String(x.id) === ed.closest('tr').dataset.id);
    let done = false;
    const finish = async (save) => {
      if (done) return; done = true;
      if (save && ta.value.trim()) {
        try { await api('PUT', '/trang/' + row.id, { field: 'note_add', value: ta.value }); toast('Saved'); } catch (x) { toast(x.message, true); }
      }
      load();
    };
    ta.addEventListener('keydown', (ev) => {
      if (ev.key === 'Enter' && !ev.shiftKey) { ev.preventDefault(); finish(true); }
      if (ev.key === 'Escape') finish(false);
    });
    ta.addEventListener('blur', () => finish(true));
  });
  res.addEventListener('change', async (e) => {
    if (!e.target.matches('[data-done]')) return;
    const id = e.target.closest('tr').dataset.id;
    try { await api('PUT', '/trang/' + id, { done: e.target.checked }); if (e.target.checked) cheer(); toast(e.target.checked ? 'Moved to Done' : 'Added back to Open'); load(); }
    catch (x) { toast(x.message, true); e.target.checked = !e.target.checked; }
  });
  res.addEventListener('click', async (e) => {
    const cb = e.target.closest('[data-call]');
    if (cb) {
      const tr = cb.closest('tr[data-id]'); const row = rows.find((x) => String(x.id) === tr.dataset.id); if (!row) return;
      try { await api('PUT', '/trang/' + row.id, { call_client: !row.call_client }); row.call_client = !row.call_client; cb.className = 'callbadge ' + (row.call_client ? 'on' : 'off'); }
      catch (x) { toast(x.message, true); }
      return;
    }
  });
  res.addEventListener('click', (e) => {
    const sp = e.target.closest('[data-edit]'); const pen = e.target.closest('[data-edit-case]');
    if (!sp && !pen) return;
    const tr = e.target.closest('tr[data-id]'); const row = rows.find((x) => String(x.id) === tr.dataset.id);
    if (pen) { const span = document.createElement('span'); pen.replaceWith(span); startEdit(span, 'client_no', row); }
    else startEdit(sp, sp.dataset.edit, row);
  });
  res.addEventListener('click', async (e) => {
    const a = e.target.closest('[data-act]'); if (!a) return;
    const tr = a.closest('tr[data-id]'); const row = tr ? rows.find((x) => String(x.id) === tr.dataset.id) : null;
    const ed = a.closest('.ed');
    const show = (cls) => { ['.ed-view', '.ed-form', '.add-form'].forEach((c) => ed.querySelector(c)?.classList.toggle('hidden', c !== cls)); };
    try {
      if (a.dataset.act === 'ed') { show('.ed-form'); ed.querySelector('.ed-form textarea').focus(); }
      else if (a.dataset.act === 'add-note') { show('.add-form'); ed.querySelector('.add-form textarea').focus(); }
      else if (a.dataset.act === 'ed-cancel' || a.dataset.act === 'add-cancel') { ed.querySelector('.ed-form textarea').value = row[ed.dataset.field] || ''; show('.ed-view'); }
      else if (a.dataset.act === 'ed-save') {
        const ta = ed.querySelector('.ed-form textarea');
        await saveBox(ed.querySelector('.ed-form'), ta, { field: ed.dataset.field, value: ta.value, base: row[ed.dataset.field] || '' }, row);
      }
      else if (a.dataset.act === 'add-save') { await api('PUT', '/trang/' + row.id, { field: 'note_add', value: ed.querySelector('.add-form textarea').value }); toast('Saved'); load(); }
      else if (a.dataset.act === 'free-cancel') load();
      else if (a.dataset.act === 'free-save') {
        const fe = a.closest('.free-ed');
        const fd = fe.querySelector('.free-date');
        const remind = fd.value.trim() === fd.defaultValue.trim() ? (row.free_remind || '') : smartDate(fd.value);
        await saveBox(fe.querySelector('.free-form'), fe.querySelector('textarea'), { field: 'free', value: fe.querySelector('textarea').value, free_remind: remind, base: row.free_note || '' }, row);
      }
      else if (a.dataset.act === 'case-save') {
        const r = a.closest('#addRow'); const f = formData(r);
        f.task_date = smartDate(f.task_date);   // MM/DD = this year (next year if already passed)
        await api('POST', '/trang', f); adding = false; toast('Sent to Trang'); load();
      }
      else if (a.dataset.act === 'case-cancel') { adding = false; load(); }
      else if (a.dataset.act === 'hist') historyPanel(row);
      else if (a.dataset.act === 'del') deleteModal(row, load);
    } catch (x) { toast(x.message, true); }
  });
  res.addEventListener('keydown', (e) => {
    if (!e.target.closest('#addRow')) return;
    if (e.key === 'Enter' && e.target.matches('input')) { e.preventDefault(); e.target.closest('#addRow').querySelector('[data-act=case-save]').click(); }
    if (e.key === 'Escape') { adding = false; load(); }
  });
  page.querySelector('#plus').onclick = () => { adding = true; load(); };
  page.querySelector('#show').onclick = (e) => { const b = e.target.closest('[data-s]'); if (!b) return; memo.show = b.dataset.s; markTabs(); load({ cached: true }); };
  page.querySelector('#from').onchange = (e) => { memo.from = e.target.value; load({ cached: true }); };
  page.querySelector('#sort').onchange = (e) => { memo.sort = e.target.value; load({ cached: true }); };
  let qTm; page.querySelector('#tq').oninput = (e) => { clearTimeout(qTm); qTm = setTimeout(() => { memo.q = e.target.value.trim(); load({ cached: true }); }, 350); };
  page.querySelector('#contactsBtn')?.addEventListener('click', contactsPopup);
  // Excel-like column widths: drag the grip on the right edge of a header. Only widths change, never the rows.
  // Saved on this login / computer only, so nobody else's layout is touched.
  res.addEventListener('mousedown', (e) => {
    const g = e.target.closest('.grip'); if (!g) return;
    e.preventDefault();
    const th = g.closest('th'); const id = th.dataset.cid; const col = res.querySelector(`col[data-cid="${id}"]`); if (!col) return;
    const startX = e.clientX; const startW = parseFloat(col.style.width) || th.offsetWidth; const z = zoom / 100;
    document.body.classList.add('col-dragging');
    const move = (ev) => { col.style.width = Math.max(44, Math.round(startW + (ev.clientX - startX) / z)) + 'px'; };
    const up = () => {
      document.removeEventListener('mousemove', move); document.removeEventListener('mouseup', up); document.body.classList.remove('col-dragging');
      const saved = getCols(); saved[id] = parseFloat(col.style.width); setCols(saved);
    };
    document.addEventListener('mousemove', move); document.addEventListener('mouseup', up);
  });
  res.addEventListener('dblclick', (e) => { const g = e.target.closest('.grip'); if (!g) return; const id = g.closest('th').dataset.cid; const s = getCols(); delete s[id]; setCols(s); load(); });
  page.querySelector('#resetCols').onclick = (e) => { e.preventDefault(); setCols({}); load(); };
  markTabs();
  await load();
  // v81 real time: every change sends a small signal (Supabase Realtime, same channel as Chat) and this page reloads once.
  // Nothing is asked to the server while nothing changes. Only when real time is not connected: check every 3 minutes
  // (and right when you come back to the tab).
  const stopAll = () => { clearInterval(timer); document.removeEventListener('visibilitychange', onVis); window.removeEventListener('pb:trang', onLive); };
  const poll = () => { if (!page.isConnected) { stopAll(); return; } if (!document.hidden) load({ silent: true }); };
  const onVis = () => { if (!document.hidden) poll(); };
  const onLive = (e) => {
    if (!page.isConnected) { stopAll(); return; }
    const p = e.detail || {};
    if (String(p.by) === String(state.user?.id)) return;   // my own change: already shown
    const r = rows.find((x) => String(x.id) === String(p.id));
    const what = { todo: 'Cần làm', note: 'Ghi chú', note_add: 'Ghi chú', free: 'Free notes', done: 'Done', new: 'a new case', delete: 'Delete' }[p.f] || '';
    if (!document.hidden && !isBusy()) toast(`${p.n || 'Somebody'}: ${p.f === 'new' ? 'new case' : p.f === 'delete' ? 'deleted' : what ? 'changed ' + what : 'changed'}${r?.client_no ? ' · case #' + r.client_no : ''}`);
    load({ silent: true, flash: p.id, who: p.n, no: r?.client_no });
  };
  const timer = setInterval(() => { if (!rtLive()) poll(); }, 3 * 60000);
  document.addEventListener('visibilitychange', onVis);
  window.addEventListener('pb:trang', onLive);
}

// ---------- Trang > Contacts (Trang + admin add / edit / delete / move) ----------
let contactsCache = null;
function contactsPopup() {
  const ov = document.createElement('div');
  ov.className = 'overlay';
  ov.innerHTML = '<div class="modal" style="max-width:940px;width:94vw"><div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:6px"><h2 style="margin:0">Contacts</h2><button type="button" class="btn small" data-x>Close</button></div><div data-body><div class="muted">Loading…</div></div></div>';
  document.body.appendChild(ov);
  const onKey = (e) => { if (e.key === 'Escape' && document.querySelectorAll('.overlay').length === 1) close(); };
  const close = () => { ov.remove(); document.removeEventListener('keydown', onKey); };
  document.addEventListener('keydown', onKey);
  ov.querySelector('[data-x]').onclick = close;
  ov.addEventListener('mousedown', (e) => { if (e.target === ov) close(); });
  contactsView(ov.querySelector('[data-body]'), null, { useCache: true }).catch((x) => { toast(x.message, true); close(); });
}

async function contactsView(res, refreshStatus, o = {}) {
  refreshStatus?.();
  const fromCache = !!(o.useCache && contactsCache);
  const list = fromCache ? contactsCache : await GET('/trang-contacts');
  contactsCache = list;
  if (fromCache) GET('/trang-contacts').then((f) => { if (res.isConnected && JSON.stringify(f) !== JSON.stringify(list)) { contactsCache = f; contactsView(res); } }).catch(() => {});
  let editing = res.dataset.editing === '1';
  const groups = [...new Set(list.map((c) => c.grp))];
  const draw = () => {
    res.innerHTML = `<div class="btnrow" style="justify-content:flex-end;margin-bottom:10px">
        <span class="small muted" style="margin-right:auto">Click a number to copy it.</span>
        <button class="btn small" id="cEdit">${editing ? 'Done editing' : 'Edit'}</button><button class="btn small" id="cAdd">+ Add</button></div>
      ${!list.length ? '<div class="empty">No contacts yet. Click + Add.</div>' : `<div class="ccols">${groups.map((g) => `<div><h3 class="ctitle">${esc(g)}</h3>
        <table class="t ct">${list.filter((c) => c.grp === g).map((c) => `<tr data-id="${c.id}">
          <td>${esc(c.name)}</td><td class="ph"><button class="link copy" data-copy="${esc(c.phone || '')}" title="Copy">${esc(c.phone || '')}</button></td>
          <td class="muted">${esc(c.extra || '')}</td>
          ${editing ? `<td class="nowrap right"><button class="link" data-c="up" title="Move up">↑</button> <button class="link" data-c="down" title="Move down">↓</button>
            <button class="link" data-c="edit">Edit</button> <button class="link danger" data-c="del">Delete</button></td>` : ''}</tr>`).join('')}</table></div>`).join('')}</div>`}`;
  };
  const form = (c = {}) => modal(c.id ? 'Edit contact' : 'Add contact', `<div class="fields">
      <label class="f"><span>Group</span><input type="text" name="grp" list="cGroups" value="${esc(c.grp || groups[0] || 'Carriers')}">
        <datalist id="cGroups">${groups.map((g) => `<option value="${esc(g)}">`).join('')}</datalist></label>
      <label class="f"><span>Name</span><input type="text" name="name" value="${esc(c.name || '')}"></label>
      <label class="f"><span>Phone</span><input type="text" name="phone" value="${esc(c.phone || '')}"></label>
      <label class="f"><span>Other info</span><input type="text" name="extra" value="${esc(c.extra || '')}" placeholder="PIN, 2nd number, hours…"></label></div>`, {
    onSubmit: async (f, close) => { await api(c.id ? 'PUT' : 'POST', '/trang-contacts' + (c.id ? '/' + c.id : ''), formData(f)); close(); toast('Saved'); contactsView(res); },
  });
  draw();
  res.onclick = async (e) => {
    const cp = e.target.closest('[data-copy]');
    if (cp) { try { await navigator.clipboard.writeText(cp.dataset.copy); toast('Copied ' + cp.dataset.copy); } catch { toast('Could not copy', true); } return; }
    if (e.target.closest('#cEdit')) { editing = !editing; res.dataset.editing = editing ? '1' : ''; draw(); return; }
    if (e.target.closest('#cAdd')) { form(); return; }
    const b = e.target.closest('[data-c]'); if (!b) return;
    const c = list.find((x) => String(x.id) === b.closest('tr').dataset.id);
    try {
      if (b.dataset.c === 'edit') form(c);
      else if (b.dataset.c === 'del') { if (await confirmBox('Delete contact', `Delete ${c.name}?`)) { await api('DELETE', '/trang-contacts/' + c.id); toast('Deleted'); contactsView(res); } }
      else {
        const same = list.filter((x) => x.grp === c.grp); const k = same.indexOf(c); const j = b.dataset.c === 'up' ? k - 1 : k + 1;
        if (j < 0 || j >= same.length) return;
        [same[k], same[j]] = [same[j], same[k]];
        const ids = groups.flatMap((g) => (g === c.grp ? same : list.filter((x) => x.grp === g)).map((x) => x.id));
        await api('PUT', '/trang-contacts/order', { ids }); contactsView(res);
      }
    } catch (x) { toast(x.message, true); }
  };
}

// ---------- Resources ----------
// v84: travel insurance (WorldTrips does not allow being shown inside Pub Club, so the buttons open it in a new tab)
const WT_LINK = 'https://www.worldtrips.com/buynow?referid=24260-001N';
const WT_PLANS = [['Atlas Travel', 'Đi nước ngoài 5 ngày - 1 năm, có evacuation khẩn cấp'], ['StudentSecure', 'Sinh viên, học giả du học · Elite, Select, Budget, Smart'],
  ['Atlas Group', 'Nhóm từ 5 người, tối đa 1 năm, giảm 10%'], ['Atlas MultiTrip', 'Cả năm, nhiều chuyến, mỗi chuyến 30 / 45 ngày']];
const travelBox = () => `<section class="wt"><div class="wt-h"><b>Travel Insurance</b><span class="muted">WorldTrips · Agent ID 24260-001N</span><span class="sp"></span><button type="button" class="link small" data-wtcopy>Copy link<span class="lg"> cho khách</span></button></div>
  <div class="wt-cards">${WT_PLANS.map(([n, d]) => `<a class="wt-c" target="_blank" rel="noopener" href="${WT_LINK}"><b>${n}</b><span>${d}</span><i>Get quote</i></a>`).join('')}</div></section>`;
const RES_TABS = [['contacts', 'Phone Contacts'], ['notes', 'Medi-CAL Changes'], ['fees', 'Fees'], ['files', 'Tools & Docs']];
export async function resourcesPage(host, sub = 'contacts') {
  if (!RES_TABS.some(([k]) => k === sub)) sub = 'contacts';
  const page = document.createElement('div');
  host.replaceChildren(page);
  page.innerHTML = `<div class="page-head"><div><h1>Resources</h1></div></div>${travelBox()}
    <div class="tabs">${RES_TABS.map(([k, l]) => `<a href="#/resources/${k}" class="${k === sub ? 'on' : ''}">${l}</a>`).join('')}</div>
    <div id="rtab"></div>`;
  const el = page.querySelector('#rtab');
  page.querySelector('[data-wtcopy]').onclick = () => { navigator.clipboard?.writeText(WT_LINK).then(() => toast('Đã copy link WorldTrips (có Agent ID) để gửi khách'), () => toast(WT_LINK)); };
  if (sub === 'contacts') await contactsTab(el);
  else if (sub === 'files') await filesTab(el);
  else await sheetTab(el, sub);
}

// Fees / OBM-Medi-Cal Notes: simple tables (sections) that admins can edit row by row
async function sheetTab(el, tab) {
  const rows = await GET('/res/' + tab);
  const q = { v: '' };
  const sections = [...new Set(rows.map((r) => r.section))];
  const draw = () => {
    const ql = q.v.toLowerCase();
    el.querySelector('#sheet').innerHTML = sections.map((sec) => {
      const all = rows.filter((r) => r.section === sec);
      const show = ql ? all.filter((r) => r.is_header || r.cells.join(' ').toLowerCase().includes(ql)) : all;
      if (ql && !show.some((r) => !r.is_header)) return '';
      const n = Math.max(1, ...all.map((r) => r.cells.length));
      const cell = (t) => esc(t || '');
      // one color per service, like the Google Sheet: a row with a name in column 1 starts a service,
      // rows below it with an empty column 1 belong to the same service
      const colored = all.some((r) => !r.is_header && !String(r.cells[0] || '').trim());
      let grp = -1;
      const grpOf = new Map(all.map((r) => { if (!r.is_header && String(r.cells[0] || '').trim()) grp++; return [r.id, r.is_header ? -1 : Math.max(grp, 0)]; }));
      const rowCls = (r) => (colored && !r.is_header ? `svc svc-${grpOf.get(r.id) % 8}${String(r.cells[0] || '').trim() ? ' svc-first' : ''}` : '');
      return `<div class="card"><div class="card-head"><h2>${esc(sec)}</h2>${isAdmin() ? `<span class="btnrow"><button class="link" data-addrow="${esc(sec)}">+ Add row</button><button class="link" data-rename="${esc(sec)}">Rename</button></span>` : ''}</div>
        <div class="table-wrap"><table class="t sheet"><tbody>
        ${show.map((r) => `<tr data-id="${r.id}" class="${r.is_header ? 'hdr' : rowCls(r)}">
          ${Array.from({ length: n }, (_, i) => (r.is_header ? `<th>${cell(r.cells[i])}</th>` : `<td>${i === 0 ? `<b>${cell(r.cells[i])}</b>` : cell(r.cells[i])}</td>`)).join('')}
          ${isAdmin() ? `<td class="right nowrap small">${r.admin_only ? '<span class="b-red">hidden</span> ' : ''}<button class="link" data-editrow>Edit</button></td>` : ''}</tr>`).join('')}
        </tbody></table></div></div>`;
    }).join('') || '<div class="empty">Nothing found.</div>';
  };
  // Fees: white sections with a list of sections on the left (internal price list)
  const drawFees = () => {
    const ql = q.v.toLowerCase();
    const svcCount = (sec) => rows.filter((r) => r.section === sec && !r.is_header && String(r.cells[0] || '').trim()).length;
    el.querySelector('#sheet').innerHTML = sections.map((sec, i) => {
      const all = rows.filter((r) => r.section === sec);
      const hdr = all.find((r) => r.is_header);
      const body = all.filter((r) => !r.is_header && (!ql || r.cells.join(' ').toLowerCase().includes(ql) || (() => { // keep the whole service when its name matches
        let k = all.indexOf(r); while (k > 0 && !String(all[k].cells[0] || '').trim()) k--; return String(all[k].cells[0] || '').toLowerCase().includes(ql); })()));
      if (ql && !body.length) return '';
      const n = hdr ? Math.max(hdr.cells.length, 1) : Math.max(...all.map((r) => r.cells.length), 1);
      const five = n <= 5 && (!hdr || /^service$/i.test(hdr.cells[0] || ''));
      const heads = hdr ? hdr.cells : five ? ['Service', 'Option', 'Fee', 'Time frame', 'Notes'] : [];
      const cnt = svcCount(sec);
      const plain = /^services$/i.test(sec);   // the general price list: no heading (only Payroll etc. have one)
      const hl = heads.map((h) => /bi-?\s*weekly/i.test(h || ''));   // Bi-Weekly column highlighted
      return `<section class="fee-sec ${plain ? 'plain' : ''}" id="fsec${i}">${plain ? (isAdmin() ? `<div class="fee-tools"><button class="link" data-addrow="${esc(sec)}">+ Add row</button></div>` : '') : `<div class="fee-head"><h2>${esc(sec)}</h2><span class="fee-meta">${cnt} row${cnt === 1 ? '' : 's'}${isAdmin() ? ` <button class="link" data-addrow="${esc(sec)}">+ Add row</button> <button class="link" data-rename="${esc(sec)}">Rename</button>` : ''}</span></div>`}
        <table class="fee-t ${five ? 'five' : ''}">${heads.length ? `<thead><tr data-id="${hdr ? hdr.id : ''}">${Array.from({ length: five ? 5 : n }, (_, k) => `<th class="${hl[k] ? 'hl' : ''}">${esc(heads[k] || '')}</th>`).join('')}${isAdmin() ? `<th class="ed">${hdr ? '<button class="link" data-editrow>Edit</button>' : ''}</th>` : ''}</tr></thead>` : ''}
        <tbody>${body.map((r) => `<tr data-id="${r.id}" class="${String(r.cells[0] || '').trim() ? 'first' : 'cont'}">${Array.from({ length: five ? 5 : n }, (_, k) => `<td class="c${k}${hl[k] ? ' hl' : ''}">${esc(r.cells[k] || '')}</td>`).join('')}
          ${isAdmin() ? `<td class="ed">${r.admin_only ? '<span class="b-red small">hidden</span> ' : ''}<button class="link" data-editrow>Edit</button></td>` : ''}</tr>`).join('')}</tbody></table></section>`;
    }).join('') || '<div class="empty">Nothing found.</div>';
  };
  if (tab === 'fees') {
    el.innerHTML = `<div class="searchbar"><input type="search" id="q" placeholder="Search…">
      ${isAdmin() ? '<button class="btn" id="newSec" style="margin-left:auto">+ New section</button>' : ''}</div>
      <div id="sheet" class="fees-one"></div>`;
    drawFees();
    el.querySelector('#q').oninput = (e) => { q.v = e.target.value.trim(); drawFees(); };
  } else {
    el.innerHTML = `<div class="searchbar"><input type="search" id="q" placeholder="Search…">
    ${isAdmin() ? '<button class="btn" id="newSec" style="margin-left:auto">+ New section</button>' : ''}</div><div id="sheet"></div>`;
    draw();
    el.querySelector('#q').oninput = (e) => { q.v = e.target.value.trim(); draw(); };
  }
  const reload = () => sheetTab(el, tab);
  const editRow = (r, section) => {
    const n = Math.max(r ? r.cells.length + 1 : 0, ...rows.filter((x) => x.section === section).map((x) => x.cells.length), 4);
    const cells = r?.cells || [];
    modal(r ? 'Edit row' : `Add row - ${section}`, `<div class="fields">
      ${Array.from({ length: Math.min(n, 12) }, (_, i) => `<label class="f"><span>Column ${i + 1}</span><textarea data-c="${i}" style="min-height:44px">${esc(cells[i] || '')}</textarea></label>`).join('')}
      <div class="f"><span></span><label class="check"><input type="checkbox" name="is_header" ${r?.is_header ? 'checked' : ''}> Header row (bold, grey)</label></div>
      <div class="f"><span></span><label class="check"><input type="checkbox" name="admin_only" ${r?.admin_only ? 'checked' : ''}> Hide from staff</label></div>
    </div>${r ? '<div style="margin-top:12px"><button type="button" class="link danger" id="delRow">Delete this row</button></div>' : ''}`, {
      wide: true,
      onSubmit: async (f, close) => {
        const body = { cells: [...f.querySelectorAll('[data-c]')].map((t) => t.value), is_header: f.is_header.checked, admin_only: f.admin_only.checked, tab, section };
        if (r) await api('PUT', '/res/' + r.id, body); else await api('POST', '/res', body);
        close(); toast('Saved'); reload();
      },
      onOpen: (f) => f.querySelector('#delRow')?.addEventListener('click', async () => {
        if (!(await confirmBox('Delete row', 'Delete this row?'))) return;
        await api('DELETE', '/res/' + r.id); f.closest('.overlay')?.remove(); toast('Deleted'); reload();
      }),
    });
  };
  el.onclick = (e) => {
    const t = e.target;
    if (t.closest('[data-editrow]')) { const r = rows.find((x) => String(x.id) === t.closest('tr').dataset.id); editRow(r, r.section); }
    else if (t.closest('[data-addrow]')) editRow(null, t.closest('[data-addrow]').dataset.addrow);
    else if (t.closest('[data-rename]')) {
      const from = t.closest('[data-rename]').dataset.rename;
      modal('Rename section', `<div class="fields"><label class="f"><span>Name</span><input type="text" name="to" value="${esc(from)}"></label></div>`, {
        onSubmit: async (f, close) => { await api('POST', '/res-section', { tab, from, to: f.to.value }); close(); reload(); } });
    } else if (t.closest('#newSec')) {
      modal('New section', `<div class="fields"><label class="f"><span>Section name</span><input type="text" name="sec"></label></div>`, {
        onSubmit: async (f, close) => { const sec = f.sec.value.trim(); if (!sec) throw new Error('Enter a name'); close(); editRow(null, sec); } });
    }
  };
}

// Files: upload documents (v79: up to 25 MB in Supabase Storage)
async function filesTab(el) {
  const files = await GET('/files');
  const folders = [...new Set(files.map((f) => f.folder))];
  const size = (n) => (n > 1048576 ? (n / 1048576).toFixed(1) + ' MB' : Math.max(1, Math.round(n / 1024)) + ' KB');
  el.innerHTML = `${isAdmin() ? `<div class="btnrow" style="justify-content:flex-end;margin-bottom:10px"><button class="btn small" id="seed">Add the starter Tools & Docs</button></div>` : ''}
    ${isAdmin() ? `<div class="card"><h2>Upload a file</h2>
      <form id="up" class="fields">
        <label class="f"><span>File</span><input type="file" name="file"></label>
        <label class="f"><span>Folder</span><input type="text" name="folder" list="folderList" placeholder="Tools or Files" value="Files">
          <datalist id="folderList">${folders.map((f) => `<option value="${esc(f)}">`).join('')}</datalist></label>
        <div class="f"><span></span><label class="check"><input type="checkbox" name="admin_only"> Hide from staff</label></div>
        <div class="f"><span></span><div><button class="btn primary">Upload</button> <span class="muted small">Max 25 MB per file (4 MB if Supabase Storage is not set up)</span></div></div>
      </form></div>` : ''}
    ${isAdmin() ? `<div class="card"><h2>Add a link</h2>
      <form id="lk" class="fields">
        <label class="f"><span>Name</span><input type="text" name="name" placeholder="e.g. Plans 2027 Benefits"></label>
        <label class="f"><span>Folder</span><input type="text" name="folder" list="folderList" value="Files"></label>
        <label class="f"><span>Link</span><input type="text" name="url" placeholder="https://docs.google.com/..."></label>
        <div class="f"><span></span><div><button class="btn primary">Add link</button></div></div>
      </form></div>` : ''}
    ${folders.length ? folders.map((fo) => `<div class="card"><h2>${esc(fo)}</h2><div class="table-wrap"><table class="t"><thead><tr><th>Name</th><th>Size</th><th>Uploaded</th><th>By</th><th></th></tr></thead><tbody>
      ${files.filter((f) => f.folder === fo).map((f) => `<tr data-id="${f.id}"><td><a href="${f.url ? esc(f.url) : `/api/files/${f.id}/download`}" target="_blank" rel="noopener noreferrer"><b>${esc(f.name.replace(/\.html?$/i, ''))}</b></a>${f.admin_only ? ' <span class="b-red small">hidden</span>' : ''}</td>
        <td class="nowrap muted">${f.url ? 'Link' : size(f.size)}</td><td class="nowrap">${fmtDay(f.uploaded_at)}</td><td>${esc(f.uploaded_by || '')}</td>
        <td class="right nowrap">${f.url ? `<a class="link" href="${esc(f.url)}" target="_blank" rel="noopener noreferrer">Open</a>` : `<a class="link" href="/api/files/${f.id}/download" download>Download</a>`}${isAdmin() ? ' &nbsp;<button class="link danger" data-delf>Delete</button>' : ''}</td></tr>`).join('')}
      </tbody></table></div></div>`).join('') : '<div class="empty">No files yet.</div>'}`;
  const up = el.querySelector('#up');
  if (up) up.onsubmit = async (e) => {
    e.preventDefault();
    const f = e.target; const file = f.file.files[0];
    if (!file) { toast('Choose a file', true); return; }
    if (file.size > 25 * 1024 * 1024) { toast('File is too big (max 25 MB)', true); return; }
    const btn = f.querySelector('button'); btn.disabled = true; btn.textContent = 'Uploading…';
    const meta = { name: file.name, mime: file.type, folder: f.folder.value, admin_only: f.admin_only?.checked, size: file.size };
    try {
      // v79: the file goes straight to Supabase Storage; without Storage it is sent here (max 4 MB) as before
      const r = await api('POST', '/files', meta);
      if (r.upload) {
        const up = await fetch(r.upload, { method: 'PUT', body: file, headers: { 'content-type': file.type || 'application/octet-stream', 'x-upsert': 'false' } });
        if (!up.ok) throw new Error('Upload failed (' + up.status + ') - please try again');
        await api('POST', `/files/${r.id}/done`);
      } else {
        if (file.size > (r.max || 4 * 1024 * 1024)) throw new Error('File is too big (max 4 MB until Supabase Storage is set up)');
        const data = await new Promise((res, rej) => { const fr = new FileReader(); fr.onload = () => res(String(fr.result).split(',')[1]); fr.onerror = rej; fr.readAsDataURL(file); });
        await api('POST', '/files', { ...meta, data });
      }
      toast('Uploaded'); filesTab(el);
    } catch (x) { toast(x.message, true); btn.disabled = false; btn.textContent = 'Upload'; }
  };
  el.querySelector('#lk')?.addEventListener('submit', async (e) => {
    e.preventDefault();
    try { await api('POST', '/files/link', formData(e.target)); toast('Link added'); filesTab(el); } catch (x) { toast(x.message, true); }
  });
  el.querySelector('#seed')?.addEventListener('click', async () => {
    try { const r = await api('POST', '/files/seed'); toast(r.added ? `${r.added} files added` : 'They are already here'); filesTab(el); } catch (x) { toast(x.message, true); }
  });
  el.onclick = async (e) => {
    if (!e.target.closest('[data-delf]')) return;
    if (!(await confirmBox('Delete file', 'Delete this file?'))) return;
    await api('DELETE', '/files/' + e.target.closest('tr').dataset.id); toast('Deleted'); filesTab(el);
  };
}

// ---------- Phone contacts ----------
async function contactsTab(page) {
  let list = await GET('/contacts');
  const draw = (q = '') => {
    const ql = q.toLowerCase();
    const show = list.filter((c) => !ql || [c.name, c.license, c.phone, c.phone2, c.info].join(' ').toLowerCase().includes(ql));
    const sections = [...new Set(show.map((c) => c.section))];
    page.querySelector('#res').innerHTML = !show.length ? '<div class="empty">Nothing found.</div>' : sections.map((s) => `
      <div class="card"><h2>${esc(s)}</h2><div class="table-wrap"><table class="t"><thead><tr>
        ${isAdmin() && !ql ? '<th class="dragc"></th>' : ''}<th style="width:170px">Name</th><th>License / ID</th><th>Phone</th><th>Other phone / Agent line</th><th>Fax / Info</th>${isAdmin() ? '<th></th>' : ''}</tr></thead><tbody>
        ${show.filter((c) => c.section === s).map((c) => `<tr data-id="${c.id}">
          ${isAdmin() && !ql ? '<td class="dragc"><span class="grip" title="Drag to change the order">&#8942;&#8942;</span></td>' : ''}<td><b>${esc(c.name)}</b>${c.tips ? ' &nbsp;<button class="link" data-tips style="font-weight:700">Tips</button>' : ''}${c.admin_only ? '<span class="cell-sub b-red">Hidden from staff</span>' : ''}</td>
          <td style="white-space:pre">${esc(c.license || '')}</td><td style="white-space:pre">${esc(c.phone || '')}</td>
          <td style="white-space:pre">${esc(c.phone2 || '')}</td><td style="white-space:pre-wrap">${esc(c.info || '')}</td>
          ${isAdmin() ? '<td class="right"><button class="link" data-edit>Edit</button></td>' : ''}</tr>`).join('')}
      </tbody></table></div></div>`).join('');
  };
  page.innerHTML = `
    <div class="searchbar"><input type="search" id="q" placeholder="Search carrier, phone, license…">
      ${isAdmin() ? '<button class="btn primary" id="add" style="margin-left:auto">+ Add Contact</button>' : ''}</div>
    <div id="res"></div>`;
  draw();
  page.querySelector('#q').oninput = (e) => draw(e.target.value.trim());
  const edit = (c) => modal(c ? `Edit ${c.name}` : 'Add Contact', `<div class="fields">
      <label class="f"><span>Section</span><input type="text" name="section" list="secList" value="${esc(c?.section || 'OBM / Life / IRA / Tax')}">
        <datalist id="secList"><option value="OBM / Life / IRA / Tax"><option value="Medicare"></datalist></label>
      <label class="f"><span>Name</span><input type="text" name="name" value="${esc(c?.name || '')}"></label>
      <label class="f"><span>License / ID</span><textarea name="license" style="min-height:60px">${esc(c?.license || '')}</textarea></label>
      <label class="f"><span>Phone</span><textarea name="phone" style="min-height:60px">${esc(c?.phone || '')}</textarea></label>
      <label class="f"><span>Other phone</span><textarea name="phone2" style="min-height:60px">${esc(c?.phone2 || '')}</textarea></label>
      <label class="f"><span>Fax / Info</span><textarea name="info" style="min-height:60px">${esc(c?.info || '')}</textarea></label>
      <label class="f"><span>Tips</span><textarea name="tips" style="min-height:80px" placeholder="Shown when staff click Tips">${esc(c?.tips || '')}</textarea></label>
      <div class="f"><span></span><label class="check"><input type="checkbox" name="admin_only" ${c?.admin_only ? 'checked' : ''}> Hide from staff (PIN, PTIN, passwords…)</label></div>
    </div>${c ? '<div style="margin-top:14px"><button type="button" class="link danger" id="delC">Delete this contact</button></div>' : ''}`, {
    wide: true,
    onSubmit: async (f, close) => {
      if (c) await api('PUT', '/contacts/' + c.id, formData(f)); else await api('POST', '/contacts', formData(f));
      close(); toast('Saved'); list = await GET('/contacts'); draw(page.querySelector('#q').value.trim());
    },
    onOpen: (f) => f.querySelector('#delC')?.addEventListener('click', async () => {
      if (!(await confirmBox('Delete contact', `Delete ${c.name}? It goes to Settings > Trash.`))) return;
      await api('DELETE', '/contacts/' + c.id); f.closest('.overlay').remove(); toast('Moved to Trash');
      list = await GET('/contacts'); draw(page.querySelector('#q').value.trim());
    }),
  });
  page.querySelector('#add')?.addEventListener('click', () => edit(null));
  // admin: drag the handle to change the order (saved at once, everyone sees it)
  if (isAdmin()) {
    const res = page.querySelector('#res'); let dragEl = null;
    res.addEventListener('mousedown', (e) => { const g = e.target.closest('.grip'); if (g) g.closest('tr').draggable = true; });
    res.addEventListener('mouseup', () => res.querySelectorAll('tr[draggable=true]').forEach((x) => { x.draggable = false; }));
    res.addEventListener('dragstart', (e) => { const tr = e.target.closest('tr[data-id]'); if (!tr) return; dragEl = tr; tr.classList.add('dragging'); e.dataTransfer.effectAllowed = 'move'; e.dataTransfer.setData('text/plain', tr.dataset.id); });
    res.addEventListener('dragover', (e) => {
      if (!dragEl) return; e.preventDefault();
      const over = e.target.closest('tr[data-id]'); if (!over || over === dragEl || over.parentElement !== dragEl.parentElement) return;
      const r = over.getBoundingClientRect(); over.parentElement.insertBefore(dragEl, e.clientY < r.top + r.height / 2 ? over : over.nextSibling);
    });
    res.addEventListener('dragend', async () => {
      if (!dragEl) return; dragEl.classList.remove('dragging'); dragEl.draggable = false; dragEl = null;
      const shown = [...res.querySelectorAll('tr[data-id]')].map((x) => x.dataset.id);
      const ids = [...shown, ...list.map((c) => String(c.id)).filter((id) => !shown.includes(id))];
      try { await api('PUT', '/contacts-order', { ids }); list = ids.map((id) => list.find((c) => String(c.id) === id)); toast('Order saved'); } catch (x) { toast(x.message, true); }
    });
  }
  page.querySelector('#res').addEventListener('click', (e) => {
    if (e.target.closest('[data-tips]')) {
      const c = list.find((x) => String(x.id) === e.target.closest('tr').dataset.id);
      modal(`${c.name} - Tips`, `<div style="white-space:pre-wrap;line-height:1.6">${esc(c.tips)}</div>`, {});
      return;
    }
    if (!e.target.closest('[data-edit]')) return;
    edit(list.find((x) => String(x.id) === e.target.closest('tr').dataset.id));
  });
}
