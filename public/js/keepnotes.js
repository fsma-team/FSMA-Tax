// v91: Sticky Note + To-Dos. One personal copy per person; shown as two Keep tabs and as Notes / To-Do in the Chat app.
import { api, GET, esc, toast, todayISO, fmtDate } from './core.js';

const COLORS = ['#fff7c2', '#ffffff', '#d9efff', '#e2f6d8', '#ffe3e0', '#eadcff'];
const when = (iso) => { const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(iso || ''); return m ? `${m[2]}/${m[3]}` : ''; };

// ---------- Sticky Note ----------
export async function notesTab(host, opts = {}) {
  let rows = await GET('/chat/notes').catch(() => []);
  if (opts.app) return notesApp(host, rows);
  const draw = () => {
    host.innerHTML = `<div class="kn-wall">${rows.map((n) => `<div class="kn-note" data-id="${n.id}" style="background:${n.color}">
        <textarea data-body placeholder="Ghi chú…" spellcheck="false">${esc(n.body)}</textarea>
        <div class="kn-foot"><span class="kn-colors">${COLORS.map((c) => `<i data-c="${c}" style="background:${c}" class="${c === n.color ? 'on' : ''}"></i>`).join('')}</span>
          <button type="button" data-pin title="Ghim lên đầu" class="${n.pinned ? 'on' : ''}">📌</button><button type="button" data-del title="Xóa">🗑</button></div></div>`).join('')}
      <button type="button" class="kn-add" data-new>＋ Ghi chú mới</button></div>`;
  };
  const save = (id, patch) => api('PUT', '/chat/notes/' + id, patch).catch((e) => toast(e.message, true));
  host.onclick = async (e) => {
    const card = e.target.closest('.kn-note'); const id = card && Number(card.dataset.id);
    if (e.target.closest('[data-new]')) { const r = await api('POST', '/chat/notes', { body: '', color: COLORS[0] }); rows.unshift({ id: r.id, body: '', color: COLORS[0], pinned: false }); draw(); host.querySelector('.kn-note textarea')?.focus(); return; }
    if (!card) return; const n = rows.find((x) => x.id === id);
    if (e.target.closest('[data-del]')) { await api('DELETE', '/chat/notes/' + id).catch(() => {}); rows = rows.filter((x) => Number(x.id) !== id); draw(); }
    else if (e.target.closest('[data-pin]')) { n.pinned = !n.pinned; save(id, { pinned: n.pinned }); rows.sort((a, b) => Number(b.pinned) - Number(a.pinned)); draw(); }
    else if (e.target.dataset.c) { n.color = e.target.dataset.c; save(id, { color: n.color }); card.style.background = n.color; card.querySelectorAll('.kn-colors i').forEach((i) => i.classList.toggle('on', i.dataset.c === n.color)); }
  };
  host.addEventListener('focusout', (e) => {
    if (!e.target.matches('[data-body]')) return; const card = e.target.closest('.kn-note'); const n = rows.find((x) => Number(x.id) === Number(card.dataset.id));
    if (n && n.body !== e.target.value) { n.body = e.target.value; save(n.id, { body: n.body }); }
  });
  draw();
}

// ---------- To-Dos (Apple Reminders style) ----------
export async function todosTab(host, opts = {}) {
  let D = await GET('/chat/todos').catch(() => ({ lists: [], items: [] }));
  if (opts.app) return todosApp(host, D);
  let view = 'today';
  const today = todayISO();
  const smart = [['today', 'Hôm nay', '#1b6a9c', (t) => !t.done && t.due && t.due <= today], ['sched', 'Có lịch', '#e5534b', (t) => !t.done && t.due], ['all', 'Tất cả', '#4a5560', (t) => !t.done], ['flag', 'Gắn cờ', '#f2a516', (t) => !t.done && t.flagged], ['done', 'Đã xong', '#2f9e57', (t) => t.done]];
  const inView = (t) => { const s = smart.find((x) => x[0] === view); return s ? s[3](t) : !t.done && String(t.list_id) === String(view); };
  const draw = () => {
    const cnt = (f) => D.items.filter(f).length;
    const items = D.items.filter(inView);
    const title = (smart.find((x) => x[0] === view) || [0, (D.lists.find((l) => String(l.id) === String(view)) || {}).name || ''])[1];
    host.innerHTML = `<div class="kt-wrap"><div class="kt-nav">${smart.map(([k, n, c, f]) => `<button data-v="${k}" class="${view === k ? 'on' : ''}"><i style="background:${c}"></i>${n}<span>${cnt(f)}</span></button>`).join('')}
      <div class="kt-h">Danh sách của tôi</div>${D.lists.map((l) => `<button data-v="${l.id}" class="${String(view) === String(l.id) ? 'on' : ''}"><i style="background:${l.color}"></i>${esc(l.name)}<span>${cnt((t) => !t.done && t.list_id === l.id)}</span></button>`).join('')}
      <button data-newlist class="kt-link">＋ Danh sách mới</button></div>
      <div class="kt-main"><h3>${esc(title)}</h3>${view !== 'done' ? `<form class="kt-add"><input name="t" placeholder="Việc mới" autocomplete="off"><input name="d" type="date" title="Hạn"><button type="submit" class="btn primary">Thêm</button></form>` : ''}
      ${items.map((t) => `<div class="kt-item ${t.done ? 'done' : ''}" data-id="${t.id}"><input type="checkbox" ${t.done ? 'checked' : ''} data-ck><div class="kt-tx"><div>${esc(t.text)}</div>${t.due ? `<small class="${!t.done && t.due < today ? 'late' : ''}">${when(t.due)}${t.list_id ? ' · ' + esc((D.lists.find((l) => l.id === t.list_id) || {}).name || '') : ''}</small>` : ''}</div>
        <button type="button" data-flag class="${t.flagged ? 'on' : ''}" title="Gắn cờ">⚑</button><button type="button" data-del title="Xóa">✕</button></div>`).join('') || '<div class="faint" style="padding:14px 4px">Trống</div>'}</div></div>`;
  };
  const reload = async () => { D = await GET('/chat/todos'); draw(); };
  host.onclick = async (e) => {
    const nv = e.target.closest('[data-v]'); if (nv) { view = nv.dataset.v; draw(); return; }
    if (e.target.closest('[data-newlist]')) { const name = prompt('Tên danh sách'); if (name?.trim()) { await api('POST', '/chat/todolists', { name }).catch((x) => toast(x.message, true)); await reload(); } return; }
    const row = e.target.closest('.kt-item'); if (!row) return; const t = D.items.find((x) => Number(x.id) === Number(row.dataset.id));
    if (e.target.closest('[data-del]')) { await api('DELETE', '/chat/todos/' + t.id).catch(() => {}); D.items = D.items.filter((x) => x !== t); draw(); }
    else if (e.target.closest('[data-flag]')) { t.flagged = !t.flagged; api('PUT', '/chat/todos/' + t.id, { flagged: t.flagged }).catch(() => {}); draw(); }
    else if (e.target.closest('.kt-tx > div:first-child') && !e.target.closest('input')) {   // click the text to edit
      const box = e.target.closest('.kt-tx > div:first-child'); const inp = document.createElement('input'); inp.className = 'kt-edit'; inp.value = t.text; box.textContent = ''; box.appendChild(inp); inp.focus(); inp.select(); let fin = false;
      const commit = async (save) => { if (fin) return; fin = true; const v = inp.value.trim(); if (save && v && v !== t.text) { t.text = v; await api('PUT', '/chat/todos/' + t.id, { text: v }).catch((x) => toast(x.message, true)); } draw(); };
      inp.onkeydown = (k) => { if (k.key === 'Enter') { k.preventDefault(); commit(true); } else if (k.key === 'Escape') commit(false); }; inp.onblur = () => commit(true);
    }
  };
  host.onchange = (e) => { if (!e.target.matches('[data-ck]')) return; const t = D.items.find((x) => Number(x.id) === Number(e.target.closest('.kt-item').dataset.id)); t.done = e.target.checked; api('PUT', '/chat/todos/' + t.id, { done: t.done }).catch(() => {}); setTimeout(draw, 250); };
  host.onsubmit = async (e) => {
    e.preventDefault(); const f = e.target; const text = f.t.value.trim(); if (!text) return;
    const lid = smart.some((x) => x[0] === view) ? null : Number(view);
    const due = f.d.value || (view === 'today' ? today : null);
    try { await api('POST', '/chat/todos', { text, due, list_id: lid }); await reload(); host.querySelector('.kt-add input')?.focus(); } catch (x) { toast(x.message, true); }
  };
  draw();
}

// ---------- v92: compact views for the Chat app / phone (same design as the mockup) ----------
const PAPER = ['#ffffff', '#fff7c2', '#d9efff', '#e2f6d8', '#ffe3e0', '#eadcff'];
function notesApp(host, rows) {
  // v92.6: search bar + "+" ; "+" and tapping a note both pop the note up for typing; tapping outside saves and closes it.
  let q = '';
  const save = (id, patch) => api('PUT', '/chat/notes/' + id, patch).catch((e) => toast(e.message, true));
  const card = (n) => `<div class="nc" data-id="${n.id}" style="background:${n.color}"><button class="nx" data-del="${n.id}" title="Xóa">✕</button><div class="nt">${esc(n.body) || '<span style="color:#9aa6b2">Ghi chú trống</span>'}</div></div>`;
  const grid = () => rows.filter((n) => !q || n.body.toLowerCase().includes(q.toLowerCase())).map(card).join('');
  const draw = () => {
    const g = host.querySelector('.ng');
    if (g) { g.innerHTML = grid(); return; }
    host.innerHTML = `<div class="pb"><div class="nform"><input class="nsearch" id="nq" type="search" placeholder="Tìm ghi chú…" value="${esc(q)}"><button type="button" class="nadd" data-new title="Ghi chú mới">＋</button></div><div class="ng">${grid()}</div></div>`;
    const inp = host.querySelector('#nq');
    inp.oninput = () => { q = inp.value; host.querySelector('.ng').innerHTML = grid(); };
  };
  host.onclick = async (e) => {
    const d = e.target.closest('[data-del]');
    if (d) {
      const id = Number(d.dataset.del); await api('DELETE', '/chat/notes/' + id).catch((x) => toast(x.message, true)); rows = rows.filter((n) => Number(n.id) !== id);
      document.querySelectorAll(`.kpaper[data-id="${id}"]`).forEach((x) => x.remove()); draw(); return;
    }
    if (e.target.closest('[data-new]')) { paper({ id: null, body: '', color: '#fff7c2', pinned: false }); return; }
    const c = e.target.closest('.nc'); if (c) paper(rows.find((n) => Number(n.id) === Number(c.dataset.id)));
  };
  function closeAllPapers() { document.querySelectorAll('.kpaper').forEach((x) => x._close && x._close()); }
  function paper(n) {   // paper window: type straight in, auto-saves; tap outside = save + close
    if (!n) return;
    closeAllPapers();
    const w = document.createElement('div'); w.className = 'kpaper'; if (n.id) w.dataset.id = n.id;
    const W = Math.min(340, innerWidth - 24); const top = innerWidth <= 760 ? 64 : 80;
    w.style.cssText = `width:${W}px;left:${Math.max(12, (innerWidth - W) / 2)}px;top:${top}px;background:${n.color === '#fff7c2' ? '#fff' : n.color}`;
    w.innerHTML = `<div class="phd"><span style="flex:1"></span><span class="swt">${PAPER.map((c) => `<b class="sd" data-c="${c}" style="background:${c}"></b>`).join('')}</span><button data-px title="Xong">✕</button></div><textarea placeholder="Gõ ghi chú…" spellcheck="false">${esc(n.body)}</textarea>`;
    document.body.appendChild(w); const ta = w.querySelector('textarea'); ta.focus();
    let t = 0; let busy = Promise.resolve(); let saved = n.body;
    const persist = () => { busy = busy.then(async () => {
      try {
        if (!n.id) { if (!n.body.trim()) return; const r = await api('POST', '/chat/notes', { body: n.body, color: n.color }); n.id = r.id; w.dataset.id = n.id; rows.unshift(n); saved = n.body; }
        else if (n.body !== saved) { saved = n.body; await save(n.id, { body: n.body }); }
      } catch (x) { toast(x.message, true); }
      if (host.isConnected) draw();
    }); return busy; };
    ta.oninput = () => { n.body = ta.value; clearTimeout(t); t = setTimeout(persist, 600); };
    const outside = (e) => { if (!w.contains(e.target)) w._close(); };
    w._close = async () => {
      document.removeEventListener('pointerdown', outside, true); clearTimeout(t); w.remove(); w._close = null;
      await persist();
      if (n.id && !n.body.trim()) { await api('DELETE', '/chat/notes/' + n.id).catch(() => {}); rows = rows.filter((x) => x !== n); if (host.isConnected) draw(); }
    };
    setTimeout(() => document.addEventListener('pointerdown', outside, true), 0);
    w.onclick = (e) => {
      const c = e.target.closest('[data-c]'); if (c) { n.color = c.dataset.c; w.style.background = n.color === '#fff7c2' ? '#fff' : n.color; if (n.id) save(n.id, { color: n.color }).then(() => host.isConnected && draw()); }
      if (e.target.closest('[data-px]')) w._close();
    };
  }
  draw();
}

function todosApp(host, D) {
  // v92.5: one plain To-Do list (no sections). Tap the text to edit, bell = reminder date, ✕ = delete.
  let showDone = false; const today = todayISO();
  const isOpen = (t) => !t.done;
  const dueCls = (t) => (!t.done && t.due && t.due < today ? 'late' : !t.done && t.due === today ? 'now' : '');
  const row = (t) => `<div class="tdr ${t.done ? 'dn' : ''}" data-id="${t.id}"><span class="ck">${t.done ? '✓' : ''}</span>
      <div class="tdt"><div class="tdx" data-edit>${esc(t.text)}</div>${t.due ? `<small class="tdd ${dueCls(t)}">🔔 ${t.due === today ? 'Hôm nay' : when(t.due)}<b data-clr title="Bỏ nhắc">✕</b></small>` : ''}</div>
      <label class="tdbell ${t.due ? 'on' : ''}" title="Đặt ngày nhắc">🔔<em>Nhắc</em><input type="date" value="${t.due || ''}" data-due></label><button type="button" class="tdx2" data-del title="Xóa">✕</button></div>`;
  const draw = () => {
    const open = D.items.filter(isOpen).sort((a, b) => (a.due || '9999') < (b.due || '9999') ? -1 : (a.due || '9999') > (b.due || '9999') ? 1 : Number(a.id) - Number(b.id));
    const done = D.items.filter((t) => t.done);
    host.innerHTML = `<div class="ph"><b class="tdh">To-Do</b><span style="flex:1"></span><b class="tdn">${open.length}</b></div>
      <div class="pb"><form class="newti" autocomplete="off"><span style="font-size:18px">＋</span><input placeholder="Việc mới" enterkeyhint="done"><button type="submit" class="tadd">Thêm</button></form>
      ${open.map(row).join('') || '<div class="tdempty">Chưa có việc nào</div>'}
      ${done.length ? `<button type="button" class="tddone" data-showdone>Đã xong (${done.length}) ${showDone ? '▾' : '▸'}</button>${showDone ? done.map(row).join('') : ''}` : ''}</div>`;
    host.querySelector('.newti').onsubmit = async (e) => {
      e.preventDefault();
      const inp = host.querySelector('.newti input'); const text = inp.value.trim(); if (!text) return;
      inp.value = '';
      try { await api('POST', '/chat/todos', { text }); D = await GET('/chat/todos'); draw(); host.querySelector('.newti input')?.focus(); } catch (x) { toast(x.message, true); }
    };
  };
  const find = (el) => { const r = el.closest('.tdr'); return r && D.items.find((x) => Number(x.id) === Number(r.dataset.id)); };
  const put = (t, patch) => { Object.assign(t, patch); return api('PUT', '/chat/todos/' + t.id, patch).catch((x) => toast(x.message, true)); };
  host.onclick = async (e) => {
    if (e.target.closest('[data-showdone]')) { showDone = !showDone; draw(); return; }
    if (e.target.closest('[data-due]') || e.target.closest('.tdbell')) return;   // native date picker
    const t = find(e.target); if (!t) return;
    if (e.target.closest('[data-del]')) { await api('DELETE', '/chat/todos/' + t.id).catch((x) => toast(x.message, true)); D.items = D.items.filter((x) => x !== t); draw(); return; }
    if (e.target.closest('[data-clr]')) { await put(t, { due: null }); draw(); return; }
    if (e.target.closest('.ck')) { const row = e.target.closest('.tdr'); const v = !t.done; row.classList.toggle('dn', v); row.querySelector('.ck').textContent = v ? '✓' : ''; await put(t, { done: v }); setTimeout(() => { if (host.isConnected) draw(); }, 450); return; }
    const tx = e.target.closest('[data-edit]');
    if (tx && !tx.querySelector('input')) {
      const inp = document.createElement('input'); inp.className = 'tdedit'; inp.value = t.text; inp.enterKeyHint = 'done'; tx.textContent = ''; tx.appendChild(inp); inp.focus(); inp.select();
      let fin = false;
      const commit = async (save) => { if (fin) return; fin = true; const v = inp.value.trim(); if (save && v && v !== t.text) await put(t, { text: v }); draw(); };
      inp.onkeydown = (k) => { if (k.key === 'Enter') { k.preventDefault(); commit(true); } else if (k.key === 'Escape') commit(false); };
      inp.onblur = () => commit(true);
    }
  };
  host.onchange = (e) => { if (!e.target.matches('[data-due]')) return; const t = find(e.target); if (!t) return; const r = e.target.closest('.tdr'); t.due = e.target.value || null; r.outerHTML = row(t); put(t, { due: t.due }); };   // in place, no full redraw (no lag)
  host.onsubmit = null;
  draw();
}
