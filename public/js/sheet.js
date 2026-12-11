// Free notes: a small spreadsheet (like Google Sheets) - one per tab, saved by itself.
// data = { rows, cols, colW:{c:px}, cells:{"r,c":{v,b,i,u,fc,bg,al,ff,fs,bd}}, merges:[{r,c,rs,cs}] }
import { api, esc, toast } from './core.js';

const FONTS = ['Arial', 'Segoe UI', 'Calibri', 'Times New Roman', 'Georgia', 'Courier New', 'Verdana'];
const SIZES = [9, 10, 11, 12, 13, 14, 16, 18, 20, 24, 28, 36];
const DEF_W = 110; const MIN_ROWS = 60; const MIN_COLS = 14;
const colName = (c) => { let s = ''; c += 1; while (c) { const m = (c - 1) % 26; s = String.fromCharCode(65 + m) + s; c = Math.floor((c - 1) / 26); } return s; };
const key = (r, c) => `${r},${c}`;
const clone = (o) => JSON.parse(JSON.stringify(o));
const SAFE_COLOR = /^#[0-9a-f]{3,8}$|^rgba?\([\d\s.,%]+\)$|^[a-z]{3,20}$/i;

function norm(d) {
  const o = { rows: MIN_ROWS, cols: MIN_COLS, colW: {}, cells: {}, merges: [], ...(d || {}) };
  o.rows = Math.max(Number(o.rows) || 0, MIN_ROWS); o.cols = Math.max(Number(o.cols) || 0, MIN_COLS);
  if (!Array.isArray(o.merges)) o.merges = [];
  return o;
}
const TOUCH = () => matchMedia('(pointer: coarse)').matches || 'ontouchstart' in window;
const cellCss = (x) => {
  if (!x) return '';
  let s = '';
  if (x.b) s += 'font-weight:700;'; if (x.i) s += 'font-style:italic;'; if (x.u) s += 'text-decoration:underline;';
  if (x.fc && SAFE_COLOR.test(x.fc)) s += `color:${x.fc};`; if (x.bg && SAFE_COLOR.test(x.bg)) s += `background:${x.bg};`;
  if (['left', 'center', 'right'].includes(x.al)) s += `text-align:${x.al};`;
  if (x.ff && FONTS.includes(x.ff)) s += `font-family:'${x.ff}',Arial,sans-serif;`; if (x.fs && SIZES.includes(Number(x.fs))) s += `font-size:${Number(x.fs)}px;`;
  if (x.bd) for (const [k, side] of [['t', 'top'], ['r', 'right'], ['b', 'bottom'], ['l', 'left']]) if (x.bd.includes(k)) s += `border-${side}:1px solid #333;`;
  return s;
};

// ---------- paste from Google Sheets / Excel ----------
function parseTSV(text) {
  const rows = []; let row = []; let cur = ''; let q = false;
  const t = text.replace(/\r\n?/g, '\n').replace(/\n$/, '');
  for (let i = 0; i < t.length; i++) {
    const ch = t[i];
    if (q) { if (ch === '"' && t[i + 1] === '"') { cur += '"'; i++; } else if (ch === '"') q = false; else cur += ch; continue; }
    if (ch === '"' && cur === '') { q = true; continue; }
    if (ch === '\t') { row.push(cur); cur = ''; } else if (ch === '\n') { row.push(cur); rows.push(row); row = []; cur = ''; } else cur += ch;
  }
  row.push(cur); rows.push(row);
  return rows.map((r) => r.map((v) => ({ v })));
}
const rgbHex = (v) => { const m = /rgba?\((\d+),\s*(\d+),\s*(\d+)(?:,\s*([\d.]+))?\)/.exec(v || ''); if (!m) return SAFE_COLOR.test(v || '') ? v : null; if (m[4] !== undefined && Number(m[4]) === 0) return null; return '#' + [m[1], m[2], m[3]].map((x) => Number(x).toString(16).padStart(2, '0')).join(''); };
function parseHTML(html) {
  const doc = new DOMParser().parseFromString(html, 'text/html');
  const tbl = doc.querySelector('table'); if (!tbl) return null;
  const out = []; const merges = []; const taken = new Set();
  [...tbl.rows].forEach((tr, r) => {
    out[r] = out[r] || []; let c = 0;
    for (const td of tr.cells) {
      while (taken.has(key(r, c))) c++;
      const st = td.style; const x = { v: td.innerText !== undefined ? td.innerText.replace(/\n$/, '') : td.textContent };
      const inner = td.querySelector('b,strong'); const fw = st.fontWeight || (inner ? '700' : '');
      if (fw === 'bold' || Number(fw) >= 600) x.b = 1;
      if (st.fontStyle === 'italic' || td.querySelector('i,em')) x.i = 1;
      if (/underline/.test(st.textDecoration || '') || td.querySelector('u')) x.u = 1;
      const fc = rgbHex(st.color); if (fc && fc !== '#000000') x.fc = fc;
      const bg = rgbHex(st.backgroundColor || td.getAttribute('bgcolor')); if (bg && bg !== '#ffffff') x.bg = bg;
      if (['center', 'right'].includes(st.textAlign)) x.al = st.textAlign;
      const fs = parseInt(st.fontSize, 10); if (fs) { const px = /pt/.test(st.fontSize) ? Math.round(fs * 4 / 3) : fs; const near = SIZES.reduce((a, b) => (Math.abs(b - px) < Math.abs(a - px) ? b : a)); if (near !== 13) x.fs = near; }
      out[r][c] = x;
      const rs = td.rowSpan || 1; const cs = td.colSpan || 1;
      if (rs > 1 || cs > 1) { merges.push({ r, c, rs, cs }); for (let i = 0; i < rs; i++) for (let j = 0; j < cs; j++) if (i || j) taken.add(key(r + i, c + j)); }
      c += cs;
    }
  });
  return { rows: out.map((r) => r || []), merges };
}

// ---------- the editor ----------
// host: element. sheet: { id, name, version, data, updated_by, updated_at }
export function sheetEditor(host, sheet, { onSaved } = {}) {
  let D = norm(sheet.data); let version = sheet.version;
  let sel = { r: 0, c: 0, r2: 0, c2: 0 }; let editing = null; let dirty = false; let saving = false; let timer = null; let conflict = false;
  const undo = []; const redo = [];

  host.innerHTML = `<div class="sh-bar">
      <button class="sh-b" data-t="undo" title="Undo (Ctrl+Z)">&#8630;</button><button class="sh-b" data-t="redo" title="Redo (Ctrl+Y)">&#8631;</button><span class="sh-sep"></span>
      <select data-t="ff" title="Font">${FONTS.map((f) => `<option>${f}</option>`).join('')}</select>
      <select data-t="fs" title="Size" style="width:62px">${SIZES.map((f) => `<option ${f === 13 ? 'selected' : ''}>${f}</option>`).join('')}</select><span class="sh-sep"></span>
      <button class="sh-b" data-t="b" title="Bold (Ctrl+B)"><b>B</b></button><button class="sh-b" data-t="i" title="Italic (Ctrl+I)"><i>I</i></button><button class="sh-b" data-t="u" title="Underline (Ctrl+U)"><u>U</u></button>
      <label class="sh-b sh-col" title="Text color"><span style="border-bottom:3px solid #c00">A</span><input type="color" data-t="fc" value="#cc0000"></label>
      <label class="sh-b sh-col" title="Fill color"><span class="sh-fill">&#9641;</span><input type="color" data-t="bg" value="#fff2cc"></label>
      <button class="sh-b" data-t="nobg" title="No fill">&#8856;</button><span class="sh-sep"></span>
      <button class="sh-b" data-t="al-left" title="Align left">&#8676;</button><button class="sh-b" data-t="al-center" title="Center">&#8596;</button><button class="sh-b" data-t="al-right" title="Align right">&#8677;</button><span class="sh-sep"></span>
      <select data-t="bd" title="Borders" style="width:104px"><option value="">Borders…</option><option value="all">All borders</option><option value="outer">Outside border</option><option value="bottom">Bottom border</option><option value="none">No borders</option></select>
      <button class="sh-b" data-t="merge" title="Merge / unmerge cells">Merge</button><button class="sh-b" data-t="clear" title="Clear formatting">Clear format</button>
      <span class="sh-status muted small" data-st></span></div>
    <div class="sh-conflict hidden"></div>
    <div class="sh-wrap" tabindex="0"><table class="sh"></table><textarea class="sh-ed hidden" spellcheck="false"></textarea></div>
    <div class="small faint" style="margin-top:6px">Double-click or type to edit · Enter = next row, Alt+Enter = new line in a cell · right-click = add / delete rows and columns · drag a column edge to resize · paste straight from Google Sheets. Saved by itself.</div>`;
  const wrap = host.querySelector('.sh-wrap'); const tbl = host.querySelector('table.sh'); const ed = host.querySelector('.sh-ed');
  const st = host.querySelector('[data-st]'); const cbox = host.querySelector('.sh-conflict');
  const status = () => { st.textContent = conflict ? '' : saving ? 'Saving…' : dirty ? 'Not saved yet' : `Saved${sheet.updated_by ? ' · last edit ' + sheet.updated_by : ''}`; };

  // ----- merges -----
  const mergeAt = (r, c) => D.merges.find((m) => r >= m.r && r < m.r + m.rs && c >= m.c && c < m.c + m.cs);
  const range = () => { let r1 = Math.min(sel.r, sel.r2), r2 = Math.max(sel.r, sel.r2), c1 = Math.min(sel.c, sel.c2), c2 = Math.max(sel.c, sel.c2);
    // grow to cover merged cells cut by the range
    let grew = true; while (grew) { grew = false; for (const m of D.merges) { if (m.r <= r2 && m.r + m.rs - 1 >= r1 && m.c <= c2 && m.c + m.cs - 1 >= c1) {
      if (m.r < r1) { r1 = m.r; grew = true; } if (m.c < c1) { c1 = m.c; grew = true; } if (m.r + m.rs - 1 > r2) { r2 = m.r + m.rs - 1; grew = true; } if (m.c + m.cs - 1 > c2) { c2 = m.c + m.cs - 1; grew = true; } } } }
    return { r1, r2, c1, c2 }; };

  // ----- draw -----
  function draw() {
    const { r1, r2, c1, c2 } = range();
    const covered = new Set(); for (const m of D.merges) for (let i = 0; i < m.rs; i++) for (let j = 0; j < m.cs; j++) if (i || j) covered.add(key(m.r + i, m.c + j));
    let h = `<colgroup><col style="width:42px">${Array.from({ length: D.cols }, (_, c) => `<col style="width:${D.colW[c] || DEF_W}px">`).join('')}</colgroup>`;
    h += `<thead><tr><th class="corner"></th>${Array.from({ length: D.cols }, (_, c) => `<th class="ch ${c >= c1 && c <= c2 ? 'on' : ''}" data-ch="${c}">${colName(c)}<span class="rz" data-rz="${c}"></span></th>`).join('')}</tr></thead><tbody>`;
    for (let r = 0; r < D.rows; r++) {
      h += `<tr><th class="rh ${r >= r1 && r <= r2 ? 'on' : ''}" data-rh="${r}">${r + 1}</th>`;
      for (let c = 0; c < D.cols; c++) {
        if (covered.has(key(r, c))) continue;
        const m = D.merges.find((x) => x.r === r && x.c === c); const x = D.cells[key(r, c)];
        const inSel = r >= r1 && r <= r2 && c >= c1 && c <= c2; const act = r === sel.r && c === sel.c;
        h += `<td data-r="${r}" data-c="${c}"${m ? ` rowspan="${m.rs}" colspan="${m.cs}"` : ''} class="${inSel ? 'sel' : ''}${act ? ' act' : ''}" style="${cellCss(x)}">${esc(x?.v ?? '')}</td>`;
      }
      h += '</tr>';
    }
    tbl.innerHTML = h + '</tbody>';
    tbl.style.width = (42 + Array.from({ length: D.cols }, (_, c) => D.colW[c] || DEF_W).reduce((x, y) => x + y, 0)) + 'px';
    syncBar();
  }
  function paintSel() {   // cheaper than draw() when only the selection moves
    const { r1, r2, c1, c2 } = range();
    tbl.querySelectorAll('td').forEach((td) => { const r = +td.dataset.r, c = +td.dataset.c; td.classList.toggle('sel', r >= r1 && r <= r2 && c >= c1 && c <= c2); td.classList.toggle('act', r === sel.r && c === sel.c); });
    tbl.querySelectorAll('th.ch').forEach((th) => th.classList.toggle('on', +th.dataset.ch >= c1 && +th.dataset.ch <= c2));
    tbl.querySelectorAll('th.rh').forEach((th) => th.classList.toggle('on', +th.dataset.rh >= r1 && +th.dataset.rh <= r2));
    syncBar();
  }
  function syncBar() {
    const x = D.cells[key(sel.r, sel.c)] || {};
    host.querySelector('[data-t=ff]').value = x.ff || 'Arial'; host.querySelector('[data-t=fs]').value = String(x.fs || 13);
    for (const t of ['b', 'i', 'u']) host.querySelector(`[data-t=${t}]`).classList.toggle('on', !!x[t]);
    for (const a of ['left', 'center', 'right']) host.querySelector(`[data-t=al-${a}]`).classList.toggle('on', (x.al || 'left') === a);
  }

  // ----- changes / undo / save -----
  function change(fn) {
    undo.push(clone(D)); if (undo.length > 80) undo.shift(); redo.length = 0;
    fn(); dirty = true; status(); draw(); clearTimeout(timer); timer = setTimeout(save, 900);
  }
  async function save() {
    if (!dirty || saving || conflict) return;
    saving = true; status(); const sent = JSON.stringify(D);
    try {
      const r = await api('PUT', '/sheets/' + sheet.id, { data: JSON.parse(sent), version });
      version = r.version; sheet.updated_by = 'you'; if (JSON.stringify(D) === sent) dirty = false; onSaved?.(r);
    } catch (x) {
      if (x.status === 409) { conflict = true; cbox.innerHTML = `${esc(x.message)} <button class="btn small" data-reload>Reload</button> <button class="btn small" data-force>Keep mine (overwrite)</button>`; cbox.classList.remove('hidden'); }
      else toast(x.message, true);
    }
    saving = false; status();
    if (dirty && !conflict) { clearTimeout(timer); timer = setTimeout(save, 900); }
  }
  cbox.onclick = async (e) => {
    if (e.target.closest('[data-reload]')) { const s = await api('GET', '/sheets/' + sheet.id); D = norm(s.data); version = s.version; sheet.updated_by = s.updated_by; conflict = false; dirty = false; cbox.classList.add('hidden'); draw(); status(); }
    if (e.target.closest('[data-force]')) { const r = await api('PUT', '/sheets/' + sheet.id, { data: D, version, force: true }); version = r.version; conflict = false; dirty = false; cbox.classList.add('hidden'); status(); }
  };
  const flush = () => { if (dirty) { clearTimeout(timer); save(); } };
  window.addEventListener('beforeunload', (e) => { if (dirty && host.isConnected) { flush(); e.preventDefault(); } });
  window.addEventListener('hashchange', flush, { once: true });

  const each = (fn) => { const { r1, r2, c1, c2 } = range(); for (let r = r1; r <= r2; r++) for (let c = c1; c <= c2; c++) fn(r, c); };
  const setFmt = (k, v) => change(() => each((r, c) => { const x = D.cells[key(r, c)] || (D.cells[key(r, c)] = {}); if (v === null || v === undefined || v === '') delete x[k]; else x[k] = v; tidy(r, c); }));
  const tidy = (r, c) => { const x = D.cells[key(r, c)]; if (x && !Object.keys(x).some((k) => (k === 'v' ? x.v !== '' && x.v !== undefined : true))) delete D.cells[key(r, c)]; };
  const setVal = (r, c, v) => { const x = D.cells[key(r, c)] || (D.cells[key(r, c)] = {}); x.v = v; if (v === '') delete x.v; tidy(r, c); };

  // ----- editing a cell -----
  function startEdit(text) {
    const td = tbl.querySelector(`td[data-r="${sel.r}"][data-c="${sel.c}"]`); if (!td) return;
    editing = { r: sel.r, c: sel.c };
    ed.style.left = td.offsetLeft + 'px'; ed.style.top = td.offsetTop + 'px';
    ed.style.width = Math.max(td.offsetWidth, 140) + 'px'; ed.style.minHeight = td.offsetHeight + 'px'; ed.style.height = Math.max(td.offsetHeight, 30) + 'px';
    ed.style.cssText += cellCss({ ...(D.cells[key(sel.r, sel.c)] || {}), bd: '' });
    if (TOUCH()) {   // v90 phone: 16px so the iPhone does not zoom in (the box stays inside the screen), never wider than what is visible
      ed.style.fontSize = '16px';
      const room = wrap.scrollLeft + wrap.clientWidth - td.offsetLeft - 4;
      ed.style.width = Math.max(Math.min(Math.max(td.offsetWidth, 140), room), 100) + 'px';
      ed.style.height = Math.max(td.offsetHeight, 36) + 'px';
    }
    ed.value = text !== undefined ? text : (D.cells[key(sel.r, sel.c)]?.v ?? '');
    ed.classList.remove('hidden'); ed.focus(); ed.setSelectionRange(ed.value.length, ed.value.length);
  }
  function endEdit(save = true) {
    if (!editing) return; const { r, c } = editing; editing = null;
    const v = ed.value; ed.classList.add('hidden'); ed.removeAttribute('style'); ed.className = 'sh-ed hidden';
    if (save && v !== (D.cells[key(r, c)]?.v ?? '')) change(() => setVal(r, c, v));
    wrap.focus({ preventScroll: true });
  }
  ed.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') { e.preventDefault(); endEdit(false); }
    else if (e.key === 'Enter' && !e.altKey && !e.shiftKey) { e.preventDefault(); endEdit(); move(1, 0); }
    else if (e.key === 'Enter' && e.altKey) { e.preventDefault(); const p = ed.selectionStart; ed.value = ed.value.slice(0, p) + '\n' + ed.value.slice(ed.selectionEnd); ed.setSelectionRange(p + 1, p + 1); }
    else if (e.key === 'Tab') { e.preventDefault(); endEdit(); move(0, e.shiftKey ? -1 : 1); }
    e.stopPropagation();
  });
  ed.addEventListener('input', () => { ed.style.height = 'auto'; ed.style.height = Math.max(ed.scrollHeight, 30) + 'px'; });
  ed.addEventListener('blur', () => { if (editing) endEdit(); });

  function move(dr, dc, extend = false) {
    const m = mergeAt(sel.r, sel.c);
    let r = sel.r + dr, c = sel.c + dc;
    if (m && dr > 0) r = m.r + m.rs; if (m && dc > 0) c = m.c + m.cs;
    r = Math.max(0, r); c = Math.max(0, c);
    if (r >= D.rows) D.rows = r + 10; if (c >= D.cols) D.cols = c + 3;
    const nm = mergeAt(r, c); if (nm && !extend) { r = nm.r; c = nm.c; }
    if (extend) { sel.r2 = Math.max(0, sel.r2 + dr); sel.c2 = Math.max(0, sel.c2 + dc); }
    else sel = { r, c, r2: r, c2: c };
    if (tbl.querySelector(`td[data-r="${r}"][data-c="${c}"]`) || extend) paintSel(); else draw();
    const td = tbl.querySelector(`td[data-r="${extend ? sel.r2 : r}"][data-c="${extend ? sel.c2 : c}"]`); td?.scrollIntoView({ block: 'nearest', inline: 'nearest' });
  }

  // ----- mouse -----
  let dragging = false;
  tbl.addEventListener('mousedown', (e) => {
    if (e.button === 2) { const td = e.target.closest('td'); if (td) { const r = +td.dataset.r, c = +td.dataset.c; const { r1, r2, c1, c2 } = range(); if (!(r >= r1 && r <= r2 && c >= c1 && c <= c2)) { sel = { r, c, r2: r, c2: c }; paintSel(); } } return; }
    const rz = e.target.closest('[data-rz]');
    if (rz) { e.preventDefault(); const c = +rz.dataset.rz; const x0 = e.clientX; const w0 = D.colW[c] || DEF_W; const col = tbl.querySelectorAll('col')[c + 1];
      const t0 = tbl.offsetWidth; const mm = (ev) => { const w = Math.max(30, Math.min(900, w0 + ev.clientX - x0)); col.style.width = w + 'px'; tbl.style.width = (t0 + w - w0) + 'px'; };
      const up = (ev) => { document.removeEventListener('mousemove', mm); document.removeEventListener('mouseup', up); const w = Math.max(30, Math.min(900, w0 + ev.clientX - x0)); if (w !== w0) change(() => { D.colW[c] = w; }); };
      document.addEventListener('mousemove', mm); document.addEventListener('mouseup', up); return; }
    if (editing) endEdit();
    const ch = e.target.closest('[data-ch]'); const rh = e.target.closest('[data-rh]');
    if (ch) { const c = +ch.dataset.ch; if (e.shiftKey) { sel.r = 0; sel.r2 = D.rows - 1; sel.c2 = c; } else sel = { r: 0, c, r2: D.rows - 1, c2: c }; paintSel(); wrap.focus({ preventScroll: true }); return; }
    if (rh) { const r = +rh.dataset.rh; if (e.shiftKey) { sel.c = 0; sel.c2 = D.cols - 1; sel.r2 = r; } else sel = { r, c: 0, r2: r, c2: D.cols - 1 }; paintSel(); wrap.focus({ preventScroll: true }); return; }
    const td = e.target.closest('td'); if (!td) return;
    e.preventDefault(); wrap.focus({ preventScroll: true });
    const r = +td.dataset.r, c = +td.dataset.c;
    if (e.shiftKey) { sel.r2 = r; sel.c2 = c; } else sel = { r, c, r2: r, c2: c };
    dragging = true; paintSel();
  });
  tbl.addEventListener('mouseover', (e) => { if (!dragging) return; const td = e.target.closest('td'); if (!td) return; sel.r2 = +td.dataset.r; sel.c2 = +td.dataset.c; paintSel(); });
  document.addEventListener('mouseup', () => { dragging = false; });
  tbl.addEventListener('dblclick', (e) => { if (e.target.closest('td')) startEdit(); });
  // v90 phone: a tap on a cell opens the box to type in right away (inside the tap, so the keyboard comes up)
  let lastPt = '';
  tbl.addEventListener('pointerdown', (e) => { lastPt = e.pointerType; }, true);
  tbl.addEventListener('click', (e) => {
    if (lastPt !== 'touch' || editing) return;
    const td = e.target.closest('td[data-r]'); if (!td) return;
    sel = { r: +td.dataset.r, c: +td.dataset.c, r2: +td.dataset.r, c2: +td.dataset.c }; paintSel(); startEdit();
  });

  // ----- keyboard -----
  wrap.addEventListener('keydown', (e) => {
    if (editing || e.target !== wrap) return;
    const k = e.key; const mod = e.ctrlKey || e.metaKey;
    if (mod && k.toLowerCase() === 'z') { e.preventDefault(); doUndo(); return; }
    if (mod && (k.toLowerCase() === 'y' || (e.shiftKey && k.toLowerCase() === 'z'))) { e.preventDefault(); doRedo(); return; }
    if (mod && ['b', 'i', 'u'].includes(k.toLowerCase())) { e.preventDefault(); toggle(k.toLowerCase()); return; }
    if (mod && k.toLowerCase() === 'a') { e.preventDefault(); sel = { r: 0, c: 0, r2: D.rows - 1, c2: D.cols - 1 }; paintSel(); return; }
    if (mod) return;   // copy / paste / cut are handled by the clipboard events
    const arrows = { ArrowUp: [-1, 0], ArrowDown: [1, 0], ArrowLeft: [0, -1], ArrowRight: [0, 1] };
    if (arrows[k]) { e.preventDefault(); move(...arrows[k], e.shiftKey); return; }
    if (k === 'Tab') { e.preventDefault(); move(0, e.shiftKey ? -1 : 1); return; }
    if (k === 'Enter' || k === 'F2') { e.preventDefault(); startEdit(); return; }
    if (k === 'Delete' || k === 'Backspace') { e.preventDefault(); change(() => each((r, c) => setVal(r, c, ''))); return; }
    if (k.length === 1 && !e.altKey) { e.preventDefault(); startEdit(k); }
  });

  // ----- clipboard -----
  const active = () => document.activeElement === wrap;
  function copyOut(e) {
    const { r1, r2, c1, c2 } = range(); const rows = [];
    let html = '<table style="border-collapse:collapse">';
    for (let r = r1; r <= r2; r++) {
      const row = []; html += '<tr>';
      for (let c = c1; c <= c2; c++) { const x = D.cells[key(r, c)]; const v = x?.v ?? ''; row.push(/[\t\n"]/.test(v) ? `"${v.replace(/"/g, '""')}"` : v);
        const m = D.merges.find((y) => y.r === r && y.c === c); if (D.merges.some((y) => y !== m && r >= y.r && r < y.r + y.rs && c >= y.c && c < y.c + y.cs)) continue;
        html += `<td${m ? ` rowspan="${m.rs}" colspan="${m.cs}"` : ''} style="${cellCss(x)}">${esc(v).replace(/\n/g, '<br>')}</td>`; }
      rows.push(row.join('\t')); html += '</tr>';
    }
    e.clipboardData.setData('text/plain', rows.join('\n')); e.clipboardData.setData('text/html', html + '</table>'); e.preventDefault();
  }
  const onCopy = (e) => { if (active()) copyOut(e); };
  const onCut = (e) => { if (!active()) return; copyOut(e); change(() => each((r, c) => { delete D.cells[key(r, c)]; })); };
  const onPaste = (e) => {
    if (!active()) return; e.preventDefault();
    const html = e.clipboardData.getData('text/html'); const text = e.clipboardData.getData('text/plain');
    const p = (html && parseHTML(html)) || { rows: parseTSV(text || ''), merges: [] };
    if (!p.rows.length) return;
    const fmt = !!html && /<table/i.test(html);
    change(() => {
      const r0 = Math.min(sel.r, sel.r2), c0 = Math.min(sel.c, sel.c2);
      const h = p.rows.length; const w = Math.max(...p.rows.map((r) => r.length));
      // one value pasted into a bigger selection fills it
      if (h === 1 && w === 1 && (sel.r !== sel.r2 || sel.c !== sel.c2)) { each((r, c) => { D.cells[key(r, c)] = fmt ? { ...p.rows[0][0] } : { ...(D.cells[key(r, c)] || {}), v: p.rows[0][0].v }; tidy(r, c); }); return; }
      D.merges = D.merges.filter((m) => m.r + m.rs <= r0 || m.r >= r0 + h || m.c + m.cs <= c0 || m.c >= c0 + w);
      p.rows.forEach((row, i) => row.forEach((x, j) => { const k = key(r0 + i, c0 + j); D.cells[k] = fmt ? { ...x } : { ...(D.cells[k] || {}), v: x.v }; tidy(r0 + i, c0 + j); }));
      for (const m of p.merges) D.merges.push({ r: m.r + r0, c: m.c + c0, rs: m.rs, cs: m.cs });
      D.rows = Math.max(D.rows, r0 + h + 5); D.cols = Math.max(D.cols, c0 + w);
      sel = { r: r0, c: c0, r2: r0 + h - 1, c2: c0 + w - 1 };
    });
  };
  document.addEventListener('copy', onCopy); document.addEventListener('cut', onCut); document.addEventListener('paste', onPaste);

  // ----- rows / columns -----
  function shift(axis, at, n) {   // n>0 insert n before index `at`, n<0 delete -n starting at `at`
    const cells = {};
    for (const [k, x] of Object.entries(D.cells)) {
      const [r, c] = k.split(',').map(Number); const v = axis === 'r' ? r : c;
      if (n < 0 && v >= at && v < at - n) continue;
      const nv = v >= at ? v + n : v; cells[axis === 'r' ? key(nv, c) : key(r, nv)] = x;
    }
    D.cells = cells;
    D.merges = D.merges.map((m) => {
      const p = axis === 'r' ? 'r' : 'c'; const sz = axis === 'r' ? 'rs' : 'cs'; const o = { ...m };
      if (n > 0) { if (o[p] >= at) o[p] += n; else if (o[p] + o[sz] > at) o[sz] += n; }
      else { const end = at - n; const a = Math.max(o[p], at), b = Math.min(o[p] + o[sz], end); const cut = Math.max(0, b - a); if (o[p] >= end) o[p] += n; else if (o[p] >= at) { o[p] = at; } o[sz] -= cut; }
      return o;
    }).filter((m) => m.rs > 0 && m.cs > 0 && (m.rs > 1 || m.cs > 1));
    if (axis === 'c') { const w = {}; for (const [c, px] of Object.entries(D.colW)) { const v = +c; if (n < 0 && v >= at && v < at - n) continue; w[v >= at ? v + n : v] = px; } D.colW = w; D.cols = Math.max(D.cols + n, MIN_COLS); }
    else D.rows = Math.max(D.rows + n, MIN_ROWS);
  }
  const menu = document.createElement('div'); menu.className = 'sh-menu hidden'; document.body.appendChild(menu);
  const closeMenu = () => menu.classList.add('hidden');
  document.addEventListener('mousedown', (e) => { if (!menu.contains(e.target)) closeMenu(); });
  wrap.addEventListener('contextmenu', (e) => {
    if (!e.target.closest('td,th')) return; e.preventDefault(); if (editing) endEdit();
    const { r1, r2, c1, c2 } = range(); const nr = r2 - r1 + 1, nc = c2 - c1 + 1;
    menu.innerHTML = [['ra', 'Insert row above'], ['rb', 'Insert row below'], ['rd', `Delete row${nr > 1 ? 's ' + (r1 + 1) + '-' + (r2 + 1) : ' ' + (r1 + 1)}`], [],
      ['cl', 'Insert column left'], ['cr', 'Insert column right'], ['cd', `Delete column${nc > 1 ? 's ' + colName(c1) + '-' + colName(c2) : ' ' + colName(c1)}`], [],
      ['cv', 'Clear values'], ['cf', 'Clear formatting']].map(([k, l]) => (k ? `<button data-m="${k}">${l}</button>` : '<hr>')).join('');
    menu.style.left = Math.min(e.clientX, innerWidth - 220) + 'px'; menu.style.top = Math.min(e.clientY, innerHeight - 300) + 'px'; menu.classList.remove('hidden');
    menu.onclick = (ev) => {
      const b = ev.target.closest('[data-m]'); if (!b) return; closeMenu();
      const m = b.dataset.m;
      change(() => {
        if (m === 'ra') shift('r', r1, nr); else if (m === 'rb') shift('r', r2 + 1, nr); else if (m === 'rd') shift('r', r1, -nr);
        else if (m === 'cl') shift('c', c1, nc); else if (m === 'cr') shift('c', c2 + 1, nc); else if (m === 'cd') shift('c', c1, -nc);
        else if (m === 'cv') each((r, c) => setVal(r, c, ''));
        else if (m === 'cf') each((r, c) => { const x = D.cells[key(r, c)]; if (x) D.cells[key(r, c)] = x.v !== undefined ? { v: x.v } : undefined; if (!D.cells[key(r, c)]) delete D.cells[key(r, c)]; });
        if (m === 'rb') sel = { ...sel, r: r2 + 1, r2: r2 + nr }; if (m === 'cr') sel = { ...sel, c: c2 + 1, c2: c2 + nc };
        if (m === 'rd' || m === 'cd') sel = { r: r1, c: c1, r2: r1, c2: c1 };
      });
    };
  });

  // ----- toolbar -----
  const toggle = (k) => { const on = !(D.cells[key(sel.r, sel.c)] || {})[k]; setFmt(k, on ? 1 : null); };
  function doUndo() { if (!undo.length) return; redo.push(clone(D)); D = undo.pop(); dirty = true; status(); draw(); clearTimeout(timer); timer = setTimeout(save, 900); }
  function doRedo() { if (!redo.length) return; undo.push(clone(D)); D = redo.pop(); dirty = true; status(); draw(); clearTimeout(timer); timer = setTimeout(save, 900); }
  function borders(kind) {
    const { r1, r2, c1, c2 } = range();
    change(() => each((r, c) => {
      const x = D.cells[key(r, c)] || (D.cells[key(r, c)] = {}); let b = kind === 'all' ? 'trbl' : kind === 'none' ? '' : x.bd || '';
      if (kind === 'outer') { b = ''; if (r === r1) b += 't'; if (r === r2) b += 'b'; if (c === c1) b += 'l'; if (c === c2) b += 'r'; b = [...new Set((x.bd || '') + b)].join(''); }
      if (kind === 'bottom' && r === r2) b = [...new Set(b + 'b')].join('');
      if (b) x.bd = b; else delete x.bd; tidy(r, c);
    }));
  }
  function merge() {
    const m = mergeAt(sel.r, sel.c); const { r1, r2, c1, c2 } = range();
    if (m && r1 === m.r && c1 === m.c && r2 === m.r + m.rs - 1 && c2 === m.c + m.cs - 1) { change(() => { D.merges = D.merges.filter((x) => x !== m); }); return; }
    if (r1 === r2 && c1 === c2) { toast('Select 2 or more cells to merge'); return; }
    change(() => {
      D.merges = D.merges.filter((x) => x.r + x.rs <= r1 || x.r > r2 || x.c + x.cs <= c1 || x.c > c2);
      D.merges.push({ r: r1, c: c1, rs: r2 - r1 + 1, cs: c2 - c1 + 1 });
      sel = { r: r1, c: c1, r2, c2 };
    });
  }
  host.querySelector('.sh-bar').addEventListener('click', (e) => {
    const b = e.target.closest('button[data-t]'); if (!b) return; const t = b.dataset.t;
    if (editing) endEdit();
    if (t === 'undo') doUndo(); else if (t === 'redo') doRedo();
    else if (['b', 'i', 'u'].includes(t)) toggle(t);
    else if (t.startsWith('al-')) setFmt('al', t.slice(3) === 'left' ? null : t.slice(3));
    else if (t === 'nobg') setFmt('bg', null);
    else if (t === 'merge') merge();
    else if (t === 'clear') change(() => each((r, c) => { const x = D.cells[key(r, c)]; if (x) { D.cells[key(r, c)] = { v: x.v }; tidy(r, c); } }));
    wrap.focus({ preventScroll: true });
  });
  host.querySelector('.sh-bar').addEventListener('change', (e) => {
    const t = e.target.dataset.t;
    if (t === 'ff') setFmt('ff', e.target.value === 'Arial' ? null : e.target.value);
    else if (t === 'fs') setFmt('fs', Number(e.target.value) === 13 ? null : Number(e.target.value));
    else if (t === 'fc') setFmt('fc', e.target.value);
    else if (t === 'bg') setFmt('bg', e.target.value);
    else if (t === 'bd' && e.target.value) { borders(e.target.value); e.target.value = ''; }
    wrap.focus({ preventScroll: true });
  });

  draw(); status();
  // clean up the document listeners when this editor leaves the page
  const obs = new MutationObserver(() => { if (!host.isConnected || !host.contains(wrap)) { flush(); document.removeEventListener('copy', onCopy); document.removeEventListener('cut', onCut); document.removeEventListener('paste', onPaste); menu.remove(); obs.disconnect(); } });
  obs.observe(document.body, { childList: true, subtree: true });
  return { flush, isDirty: () => dirty };
}
