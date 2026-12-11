// v87: Home > Work Schedule. Two periods side by side (‹ › to move), the name once on the left.
// Day letters (M T W Th F Sa Su): green = works, yellow = other hours (small under it), stripes = not in that period.
// Admin: Edit right on the row (Save keeps the page where it is), drag ⋮⋮ to change the order (shared by every period),
// "Copy → period mới", "+ Add staff", Edit period.
import { api, GET, esc, toast, modal, confirmBox, formData, fmtDate, isAdmin } from './core.js';

const DAYS = [['mon', 'Mon', 'M'], ['tue', 'Tue', 'T'], ['wed', 'Wed', 'W'], ['thu', 'Thu', 'Th'], ['fri', 'Fri', 'F'], ['sat', 'Sat', 'Sa'], ['sun', 'Sun', 'Su']];
const key = (n) => String(n || '').trim().toLowerCase();
const md = (iso) => fmtDate(iso).slice(0, 5);
const addDays = (iso, n) => { const d = new Date(iso + 'T12:00:00'); d.setDate(d.getDate() + n); return d.toISOString().slice(0, 10); };
const len = (p) => Math.round((Date.parse(p.end_date + 'T12:00:00') - Date.parse(p.start_date + 'T12:00:00')) / 864e5);
const tight = (h) => String(h).replace(/\s*-\s*/g, '-');   // v88: "9AM - 6PM" -> "9AM-6PM" so the hours fit on one line
const hrsOf = (p) => [p.hours_week && `Mon-Fri ${tight(p.hours_week)}`, p.hours_sat && `Sat ${tight(p.hours_sat)}`, p.hours_sun && `Sun ${tight(p.hours_sun)}`].filter(Boolean).join(' · ');
// v88: only the first period after today is "Next period", the ones after it "Later"
const tagOf = (p, today, all = []) => (p.start_date <= today && p.end_date >= today ? 'This period' : p.start_date > today ? (all.some((o) => o.start_date > today && o.start_date < p.start_date) ? 'Later' : 'Next period') : 'Past');

// phone: who works today (current period only)
function todayChips(p, today) {
  if (!p || !(p.start_date <= today && p.end_date >= today)) return '';
  const k = DAYS[(new Date(today + 'T12:00:00').getDay() + 6) % 7][0];
  const on = p.rows.filter((r) => Object.hasOwn(r.days || {}, k)); const off = p.rows.filter((r) => !Object.hasOwn(r.days || {}, k));
  return `<div class="m-today"><span class="lbl">Working today</span>${on.map((r) => `<span class="on">${esc(r.name)}${r.days[k] ? ' ' + esc(r.days[k]) : ''}</span>`).join('')}${off.map((r) => `<span class="off">${esc(r.name)}</span>`).join('')}</div>`;
}

export function schedule(el, data) {
  const admin = isAdmin();
  const today = data.today;
  const periods = [...data.periods].sort((a, b) => a.start_date.localeCompare(b.start_date));
  let view = periods.findIndex((p) => p.end_date >= today);
  if (view < 0) view = Math.max(0, periods.length - 2);
  view = Math.max(0, Math.min(view, periods.length - 2));
  let editKey = null; let draft = null; let busy = false;
  const shown = () => periods.slice(view, view + 2);
  const rowOf = (p, k) => p.rows.find((r) => key(r.name) === k);
  const people = () => {
    const m = new Map();
    for (const p of shown()) for (const r of p.rows) { const k = key(r.name); const o = m.get(k); if (!o) m.set(k, { k, name: r.name, note: r.note || '', sort: r.sort ?? 0 }); else if ((r.sort ?? 0) < o.sort) o.sort = r.sort; }
    if (editKey && draft?.isNew) m.set(editKey, { k: editKey, name: draft.name, note: draft.note, sort: 1e9 });
    return [...m.values()].sort((a, b) => a.sort - b.sort || a.name.localeCompare(b.name));
  };

  const cell = (p, r, i, d) => {
    const cls = `d${i === 0 ? ' first' : ''}`;
    if (!r) return `<td class="${cls} na"></td>`;
    const [k, l, c] = DAYS[i];
    if (!Object.hasOwn(r.days || {}, k)) return `<td class="${cls}"></td>`;
    const h = r.days[k];
    void d;
    return `<td class="${cls}"><span class="lt ${h ? 'cx' : ''}" title="${esc(r.name)} · ${l}${h ? ' ' + esc(h) : ''}">${c}</span>${h ? `<span class="hr2">${esc(h)}</span>` : ''}</td>`;
  };
  const editCells = (p) => {
    const r = draft.days[p.id];
    return DAYS.map(([k, l, c], i) => {
      const cls = `d${i === 0 ? ' first' : ''}`;
      if (!r) return `<td class="${cls} na">${i === 0 ? `<button type="button" class="addp" data-addp="${p.id}" title="Thêm vào period ${md(p.start_date)}">+ thêm</button>` : ''}</td>`;
      const on = Object.hasOwn(r, k);
      return `<td class="${cls}"><button type="button" class="tg ${on ? 'on' : ''}" data-tg="${p.id}|${k}" title="${l}">${c}</button>${on ? `<input class="hin" data-h="${p.id}|${k}" value="${esc(r[k])}" placeholder="giờ" maxlength="20">` : ''}</td>`;
    }).join('');
  };
  const rowHtml = (s) => {
    const ps = shown();
    if (s.k === editKey) {
      return `<tr data-k="${esc(s.k)}" class="ed"><td class="nm"><div class="nmrow">${draft.isNew ? `<input class="nin nnm" data-name value="${esc(draft.name)}" placeholder="Tên">` : `<b>${esc(s.name)}</b>`}
        <input class="nin" data-note value="${esc(draft.note)}" placeholder="ghi chú" maxlength="60"><span class="sp"></span>
        <span class="edbar"><button type="button" class="btn primary small" data-save>Save</button><button type="button" class="btn small" data-cancel>Esc</button></span></div>
        <div class="rmrow">${ps.filter((p) => draft.days[p.id]).map((p) => `<button type="button" class="link danger" data-rm="${p.id}">Remove khỏi ${md(p.start_date)}</button>`).join('')}</div></td>
        ${ps.map(editCells).join('')}</tr>`;
    }
    return `<tr data-k="${esc(s.k)}" ${admin ? 'draggable="true"' : ''}><td class="nm"><div class="nmrow">${admin ? '<span class="grip" title="Kéo để đổi thứ tự">⋮⋮</span>' : ''}<b>${esc(s.name)}</b>${s.note ? `<span class="nt">${esc(s.note)}</span>` : ''}<span class="sp"></span>
      ${admin ? '<button type="button" class="btn small eb" data-edit>Edit</button>' : ''}</div></td>
      ${ps.map((p) => { const r = rowOf(p, s.k); return DAYS.map((_, i) => cell(p, r, i)).join(''); }).join('')}</tr>`;
  };

  const draw = () => {
    const ps = shown();
    const cur = periods.find((p) => p.start_date <= today && p.end_date >= today);
    const sc = el.querySelector('.table-wrap'); const left = sc ? sc.scrollLeft : 0;
    el.innerHTML = `<div class="page-head"><div><h1>Work Schedule</h1></div>${admin ? '<div class="btnrow"><button class="btn primary" data-newp>+ New period</button></div>' : ''}</div>
      <div class="card ws-card"><div class="card-head"><h2></h2>${periods.length > 2 ? `<div class="ws-nav"><button type="button" class="btn small" data-prev ${view === 0 ? 'disabled' : ''} title="Period trước">‹</button>
        <span class="small muted">${ps.map((p) => `${md(p.start_date)}–${md(p.end_date)}`).join(' · ')}</span>
        <button type="button" class="btn small" data-next ${view + 2 >= periods.length ? 'disabled' : ''} title="Period sau">›</button></div>` : ''}</div>
      ${todayChips(cur, today)}
      ${ps.length ? `<div class="table-wrap"><table class="ws"><thead>
        <tr class="ph"><th class="nm"></th>${ps.map((p) => `<th colspan="7" data-p="${p.id}"><div class="pt">${md(p.start_date)} - ${fmtDate(p.end_date)}<span class="ptag">${tagOf(p, today, periods)}</span></div>
          <div class="hrs" title="${esc(hrsOf(p))}">${esc(hrsOf(p)) || '&nbsp;'}</div>${admin ? `<div class="acts"><button type="button" class="link small" data-editp="${p.id}">Edit period</button><button type="button" class="link small" data-copyp="${p.id}">Copy → period mới</button></div>` : ''}</th>`).join('')}</tr>
        <tr class="dh"><th class="nm"></th>${ps.map(() => DAYS.map(([, l], i) => `<th class="${i === 0 ? 'first' : ''}">${l}</th>`).join('')).join('')}</tr></thead>
        <tbody>${people().map(rowHtml).join('') || `<tr><td class="nm muted">No one yet.</td>${ps.map(() => DAYS.map((_, i) => `<td class="d${i === 0 ? ' first' : ''}"></td>`).join('')).join('')}</tr>`}
        ${admin && !(draft?.isNew) ? `<tr class="wsadd"><td class="nm"><button type="button" class="link small" data-adds>+ Add staff</button></td>${ps.map(() => DAYS.map((_, i) => `<td class="d${i === 0 ? ' first' : ''}"></td>`).join('')).join('')}</tr>` : ''}</tbody></table></div>`
    : '<div class="empty">No schedule yet.</div>'}</div>`;
    const sc2 = el.querySelector('.table-wrap'); if (sc2) sc2.scrollLeft = left;
  };

  const startEdit = (k) => {
    const s = people().find((x) => x.k === k);
    editKey = k;
    draft = { name: s.name, note: s.note, days: Object.fromEntries(shown().map((p) => { const r = rowOf(p, k); return [p.id, r ? { ...(r.days || {}) } : null]; })) };
    draw();
    el.querySelector('tr.ed [data-note]')?.focus();
  };
  const cancel = () => { editKey = null; draft = null; draw(); };
  const save = async () => {
    if (busy || !editKey) return;
    const name = (draft.isNew ? draft.name : people().find((x) => x.k === editKey)?.name || '').trim();
    if (!name) { toast('Nhập tên trước nha', true); el.querySelector('[data-name]')?.focus(); return; }
    if (draft.isNew && shown().some((p) => rowOf(p, key(name)))) { toast(`${name} đã có trong lịch — bấm Edit ở dòng đó`, true); return; }
    const ps = shown();
    const list = ps.map((p) => ({ pid: p.id, id: rowOf(p, editKey)?.id || null, days: draft.days[p.id] }));
    if (draft.isNew && !list.some((x) => x.days)) { toast('Bấm "+ thêm" vào ít nhất 1 period', true); return; }
    busy = true;
    try {
      const r = await api('PUT', '/sched-person', { name, note: draft.note.trim(), periods: list });
      // update the local copy (no reload; the page stays where it is)
      const k2 = draft.isNew ? key(name) : editKey;
      for (const x of r.rows) {
        const p = periods.find((q) => String(q.id) === String(x.pid)); const ix = p.rows.findIndex((q) => key(q.name) === k2);
        const days = draft.days[x.pid];
        if (!x.id) { if (ix >= 0) p.rows.splice(ix, 1); continue; }
        const row = { id: x.id, period_id: p.id, name, note: draft.note.trim() || null, days, sort: r.sort };
        if (ix >= 0) p.rows[ix] = { ...p.rows[ix], ...row }; else p.rows.push(row);
      }
      for (const p of periods) for (const q of p.rows) if (key(q.name) === k2) q.note = draft.note.trim() || null;
      editKey = null; draft = null; draw(); toast(`Đã lưu ${name}`);
    } catch (x) { toast(x.message, true); } finally { busy = false; }
  };

  const periodModal = (p) => modal(p ? 'Edit period' : 'New period', `<div class="fields">
      <label class="f"><span>From</span><input type="text" name="start_date" data-date placeholder="MM/DD/YYYY" value="${esc(fmtDate(p?.start_date || ''))}"></label>
      <label class="f"><span>To</span><input type="text" name="end_date" data-date placeholder="MM/DD/YYYY" value="${esc(fmtDate(p?.end_date || ''))}"></label>
      <label class="f"><span>Mon-Fri hours</span><input type="text" name="hours_week" value="${esc(p ? p.hours_week || '' : '9AM - 6PM')}"></label>
      <label class="f"><span>Sat hours</span><input type="text" name="hours_sat" value="${esc(p ? p.hours_sat || '' : '9AM - 5PM')}"></label>
      <label class="f"><span>Sun hours</span><input type="text" name="hours_sun" value="${esc(p?.hours_sun || '')}"></label>
    </div>${p ? '<div style="margin-top:14px"><button type="button" class="link danger" id="delP">Delete this period</button></div>' : '<p class="small muted">Muốn khỏi nhập lại người: dùng <b>Copy → period mới</b> ở period cũ.</p>'}`, {
    onSubmit: async (f, close) => {
      const d = formData(f);
      if (p) await api('PUT', '/sched/' + p.id, d); else await api('POST', '/sched', d);
      close(); toast('Saved'); reload(p ? null : 'new');
    },
    onOpen: (f) => f.querySelector('#delP')?.addEventListener('click', async () => {
      f.closest('.overlay').remove();
      if (!(await confirmBox('Delete period', `Delete ${fmtDate(p.start_date)} - ${fmtDate(p.end_date)} and its schedule?`))) return;
      await api('DELETE', '/sched/' + p.id); toast('Deleted'); reload();
    }),
  });
  const copyModal = (src) => {
    const st = periods[periods.length - 1].end_date; const en = addDays(st, len(src));
    modal(`Copy period ${md(src.start_date)} - ${fmtDate(src.end_date)}`, `<div class="fields">
      <label class="f"><span>From</span><input type="text" name="start_date" data-date value="${fmtDate(st)}"></label>
      <label class="f"><span>To</span><input type="text" name="end_date" data-date value="${fmtDate(en)}"></label>
      <label class="f"><span>Mon-Fri hours</span><input type="text" name="hours_week" value="${esc(src.hours_week || '')}"></label>
      <label class="f"><span>Sat hours</span><input type="text" name="hours_sat" value="${esc(src.hours_sat || '')}"></label>
      <label class="f"><span>Sun hours</span><input type="text" name="hours_sun" value="${esc(src.hours_sun || '')}"></label>
      <div class="f"><span></span><label class="check"><input type="checkbox" name="copy" checked> Copy ${src.rows.length} người + ngày làm + giờ khác</label></div></div>
      <p class="small muted">Period mới hiện ngay bên phải; bấm Edit từng dòng để chỉnh chỗ khác.</p>`, {
      onSubmit: async (f, close) => { const d = formData(f); d.copy = f.copy.checked; const r = await api('POST', `/sched/${src.id}/copy`, d); close(); toast('Đã tạo period mới'); reload(r.id); },
    });
  };
  // reload only the schedule (keeps the page where it is); go to the period that was just made
  const reload = async (goTo) => {
    const d = await GET('/home');
    data.periods = d.periods; periods.length = 0; periods.push(...[...d.periods].sort((a, b) => a.start_date.localeCompare(b.start_date)));
    if (goTo) { const i = goTo === 'new' ? periods.length - 1 : periods.findIndex((p) => String(p.id) === String(goTo)); if (i >= 0) view = Math.max(0, i - 1); }
    view = Math.max(0, Math.min(view, periods.length - 1));
    editKey = null; draft = null; draw();
  };

  el.onclick = async (e) => {
    const t = e.target;
    if (t.closest('[data-prev]')) { view = Math.max(0, view - 2);   // v88: 2 periods at a time
      editKey = null; draft = null; draw(); return; }
    if (t.closest('[data-next]')) { view = Math.min(periods.length - 1, view + 2);
      editKey = null; draft = null; draw(); return; }
    if (!admin) return;
    if (t.closest('[data-newp]')) { periodModal(null); return; }
    const ep = t.closest('[data-editp]'); if (ep) { periodModal(periods.find((p) => String(p.id) === ep.dataset.editp)); return; }
    const cp = t.closest('[data-copyp]'); if (cp) { copyModal(periods.find((p) => String(p.id) === cp.dataset.copyp)); return; }
    if (t.closest('[data-adds]')) {
      if (editKey && !(await confirmBox('Đang sửa', 'Bỏ thay đổi ở dòng đang sửa?'))) return;
      editKey = '\u0000new'; draft = { isNew: true, name: '', note: '', days: Object.fromEntries(shown().map((p, i) => [p.id, i === 0 ? {} : null])) };
      draw(); el.querySelector('[data-name]')?.focus(); return;
    }
    if (t.closest('[data-edit]')) {
      if (editKey && !(await confirmBox('Đang sửa', 'Bỏ thay đổi ở dòng đang sửa?'))) return;
      startEdit(t.closest('tr').dataset.k); return;
    }
    if (!draft) return;
    if (t.closest('[data-cancel]')) { cancel(); return; }
    if (t.closest('[data-save]')) { save(); return; }
    const tg = t.closest('[data-tg]');
    if (tg) { const [pid, d] = tg.dataset.tg.split('|'); const r = draft.days[pid]; if (Object.hasOwn(r, d)) delete r[d]; else r[d] = ''; draw(); el.querySelector(`[data-h="${pid}|${d}"]`)?.focus(); return; }
    const ap = t.closest('[data-addp]'); if (ap) { draft.days[ap.dataset.addp] = {}; draw(); return; }
    const rm = t.closest('[data-rm]'); if (rm) { draft.days[rm.dataset.rm] = null; draw(); }
  };
  el.oninput = (e) => {
    if (!draft) return;
    const t = e.target;
    if (t.dataset.h) { const [pid, d] = t.dataset.h.split('|'); draft.days[pid][d] = t.value.trim(); }
    if (t.hasAttribute('data-note')) draft.note = t.value;
    if (t.hasAttribute('data-name')) draft.name = t.value;
  };
  el.onkeydown = (e) => {
    if (!draft || !e.target.closest('tr.ed')) return;
    if (e.key === 'Enter') { e.preventDefault(); save(); }
    if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); cancel(); }
  };
  // drag ⋮⋮ to change the order (saved right away, the same order in every period)
  let dragK = null;
  el.ondragstart = (e) => { const tr = e.target.closest?.('tr[data-k]'); if (!tr || draft || !admin) { e.preventDefault(); return; } dragK = tr.dataset.k; tr.classList.add('dragging'); e.dataTransfer.effectAllowed = 'move'; try { e.dataTransfer.setData('text/plain', dragK); } catch { /* old browsers */ } };
  el.ondragover = (e) => { const tr = e.target.closest?.('tr[data-k]'); if (!tr || !dragK) return; e.preventDefault(); el.querySelectorAll('tr.over').forEach((x) => x.classList.remove('over')); if (tr.dataset.k !== dragK) tr.classList.add('over'); };
  el.ondragend = () => { dragK = null; el.querySelectorAll('tr.dragging,tr.over').forEach((x) => x.classList.remove('dragging', 'over')); };
  el.ondrop = async (e) => {
    const tr = e.target.closest?.('tr[data-k]'); if (!tr || !dragK) return; e.preventDefault();
    const list = people().map((p) => p.k); const from = list.indexOf(dragK); const to = list.indexOf(tr.dataset.k);
    dragK = null; if (from < 0 || to < 0 || from === to) { draw(); return; }
    const [m] = list.splice(from, 1); list.splice(to, 0, m);
    // everyone else (not in the two periods shown) keeps their place after these
    const all = new Map(); for (const p of periods) for (const r of p.rows) { const k = key(r.name); if (!all.has(k) || r.sort < all.get(k)) all.set(k, r.sort ?? 0); }
    const others = [...all.keys()].filter((k) => !list.includes(k)).sort((a, b) => all.get(a) - all.get(b));
    const names = [...list, ...others];
    names.forEach((k, i) => { for (const p of periods) for (const r of p.rows) if (key(r.name) === k) r.sort = i + 1; });
    draw();
    try { await api('POST', '/sched-order', { names }); toast('Đã đổi thứ tự'); } catch (x) { toast(x.message, true); }
  };
  draw();
}
