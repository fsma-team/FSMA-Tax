// Plannings: list of planning sessions + a Word-like summary page for each one.
import { state, api, GET, esc, toast, confirmBox, modal, fmtDate, fmtDateTime, isAdmin, todayISO, shortName, isoFromInput } from './core.js';
import { notePill, notesPop } from './notes.js';

const usd = (n) => (n === null || n === undefined || n === '' ? '' : '$' + Number(n).toLocaleString('en-US', { minimumFractionDigits: 0, maximumFractionDigits: 2 }));

export async function planningsPage(host) {
  let rows = await GET('/plannings');
  let editId = null; let adding = false;
  const planners = () => [...new Set([...(state.agents || []).map((a) => shortName(a)), ...rows.map((r) => r.planner).filter(Boolean)])];
  const edRow = (r) => `<tr class="editing" data-id="${r.id || 'new'}"><td class="muted">${r.plan_no || 'new'}</td>
    <td><input type="text" data-f="client_name" value="${esc(r.client_name || '')}" placeholder="Client name"></td>
    <td><input type="text" data-f="plan_date" data-date value="${esc(fmtDate(r.plan_date || todayISO()))}" placeholder="mm/dd/yyyy" style="width:110px"></td>
    <td><input type="text" data-f="fees" value="${esc(r.fees ?? '')}" placeholder="150" inputmode="decimal" style="width:80px"></td>
    <td class="muted small">${r.id ? 'Save first, then open the doc' : 'after saving'}</td>
    <td><input type="text" data-f="planner" list="plannerList" value="${esc(r.planner || shortName(state.user.display_name))}" style="width:110px"></td>
    <td class="nowrap right small"><button class="link" data-a="save">Save</button> · <button class="link" data-a="esc">Cancel</button></td></tr>`;
  // search box: #, client name, planner, date
  let q = '';
  const norm = (x) => String(x ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/đ/gi, 'd').toLowerCase();
  const hit = (r) => !q || norm([r.plan_no, r.client_name, r.planner, fmtDate(r.plan_date), r.fees].join(' ')).includes(q);
  // v86: the page is "Taxes": Plannings (as before) + Resolution
  host.innerHTML = `<div class="page-head"><div><h1>Taxes</h1></div></div>
    <h2 class="tx-sec">Plannings</h2><div class="sub" data-sub></div>
    <div class="btnrow" style="margin-bottom:10px;align-items:center"><input type="search" data-pq placeholder="Search: client, #, planner, date…" style="width:300px"></div><div data-body></div>
    <div id="resBox"></div>`;
  resolutionSection(host.querySelector('#resBox'));
  const body = host.querySelector('[data-body]');
  const draw = () => {
    const shown = rows.filter(hit);
    host.querySelector('[data-sub]').textContent = q ? `${shown.length} of ${rows.length} plannings` : `${rows.length} planning${rows.length === 1 ? '' : 's'}`;
    body.innerHTML = `<datalist id="plannerList">${planners().map((p) => `<option value="${esc(p)}">`).join('')}</datalist>
      <div class="table-wrap plan-wrap"><table class="t plan-t"><thead><tr><th style="width:44px">#</th><th>Client name</th><th>Planning date</th><th class="right">Fees</th><th>Summary</th><th>Planner</th><th></th></tr></thead><tbody>
      ${adding ? edRow({}) : `<tr><td colspan="7" class="addline"><button class="link" data-a="add" style="font-weight:700">+ Add</button> <span class="muted small">new planning #${(rows[0]?.plan_no || 0) + 1}</span></td></tr>`}
      ${q && !shown.length ? '<tr><td colspan="7" class="muted">Nothing found.</td></tr>' : ''}
      ${shown.map((r) => (String(editId) === String(r.id) ? edRow(r) : `<tr data-id="${r.id}" class="hv"><td class="muted">${r.plan_no}</td><td><b>${esc(r.client_name)}</b></td>
        <td class="nowrap">${fmtDate(r.plan_date)}</td><td class="right">${usd(r.fees)}</td>
        <td class="nowrap">${r.has_doc ? `<button class="link" data-a="view" style="font-weight:600" title="edited ${esc(fmtDateTime(r.doc_at))}${r.doc_by ? ' by ' + esc(r.doc_by) : ''}">View Summary</button> <span class="small faint">${esc(fmtDate(String(r.doc_at || '').slice(0, 10)))}</span>` : `<a href="#/plannings/${r.id}/doc" class="muted">Add Summary here</a>`}</td>
        <td>${esc(r.planner || '')}</td>
        <td class="nowrap right small"><button class="link" data-a="edit">Edit</button>${isAdmin() ? ' &nbsp;<button class="link danger" data-a="del">Delete</button>' : ''}</td></tr>`)).join('')}
      </tbody></table></div>`;
  };
  draw();
  const reload = async () => { rows = await GET('/plannings'); editId = null; adding = false; draw(); };
  const save = async (tr) => {
    const b = {}; tr.querySelectorAll('[data-f]').forEach((i) => { b[i.dataset.f] = i.value; });
    if (!b.client_name.trim()) { toast('Enter the client name', true); tr.querySelector('[data-f=client_name]').focus(); return; }
    try { if (tr.dataset.id === 'new') await api('POST', '/plannings', b); else await api('PUT', '/plannings/' + tr.dataset.id, b); toast('Saved'); await reload(); } catch (x) { toast(x.message, true); }
  };
  host.onclick = async (e) => {
    const b = e.target.closest('[data-a]'); if (!b) return; const tr = b.closest('tr'); const a = b.dataset.a;
    if (a === 'view') {   // summary in a pop-up; Edit summary opens the editor
      const r = rows.find((x) => String(x.id) === tr.dataset.id);
      const doc = await GET(`/plannings/${r.id}/doc`);
      const m = modal(`#${r.plan_no} ${r.client_name} - Summary`, `<div class="small muted" style="margin-bottom:8px">${fmtDate(r.plan_date)}${r.planner ? ' · Planner: ' + esc(r.planner) : ''}${doc.doc_by ? ' · Last edited by ' + esc(doc.doc_by) + ' ' + esc(fmtDateTime(doc.doc_at)) : ''}</div>
        <div class="doc-body doc-view">${cleanHtml(doc.html || '')}</div>`, { wide: true, submitText: 'Edit summary', onSubmit: async (f, close) => { close(); location.hash = `#/plannings/${r.id}/doc`; } });
      void m; return;
    }
    if (a === 'add') { adding = true; editId = null; draw(); host.querySelector('[data-f=client_name]').focus(); }
    else if (a === 'esc') { adding = false; editId = null; draw(); }
    else if (a === 'edit') { editId = tr.dataset.id; adding = false; draw(); host.querySelector('tr.editing [data-f=client_name]').focus(); }
    else if (a === 'save') await save(tr);
    else if (a === 'del') { const r = rows.find((x) => String(x.id) === tr.dataset.id); if (await confirmBox('Delete planning', `Delete #${r.plan_no} ${r.client_name} (with its summary)? It goes to Settings > Trash.`)) { await api('DELETE', '/plannings/' + r.id); toast('Moved to Trash'); reload(); } }
  };
  let qTm; host.querySelector('[data-pq]').oninput = (e) => { clearTimeout(qTm); qTm = setTimeout(() => { q = norm(e.target.value.trim()); draw(); }, 250); };
  host.onkeydown = (e) => { const tr = e.target.closest('tr.editing'); if (!tr) return; if (e.key === 'Enter') { e.preventDefault(); save(tr); } if (e.key === 'Escape') { adding = false; editId = null; draw(); } };
}

// ---------- v86: Resolution (Taxes page) ----------
// v88: # by Request date (oldest = 1, no gaps; from the server), Tax ID (last 4) + Phone, status flat text (double-click = change), + Cancelled
const RESOLVERS = ['Hailey', 'Daniel'];
const ST = ['Intake', 'Pending', 'Done', 'Cancelled'];
const PAYS = ['Prepay', 'Paid in full'];   // v89
export const fmtPhone = (v) => { const t = String(v ?? '').trim(); let d = t.replace(/\D/g, ''); if (d.length === 11 && d[0] === '1') d = d.slice(1); return d.length === 10 ? `(${d.slice(0, 3)}) ${d.slice(3, 6)}-${d.slice(6)}` : t; };
async function resolutionSection(box) {
  let rows = []; let editId = null; let adding = false; let q = ''; let fSt = ''; let stId = null; let payId = null;
  const norm = (x) => String(x ?? '').normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/đ/gi, 'd').toLowerCase();
  box.innerHTML = `<h2 class="tx-sec">Resolution</h2><div class="sub" data-rsub></div>
    <div class="btnrow" style="margin-bottom:10px;align-items:center"><input type="search" data-rq placeholder="Search: client, #, tax ID, phone, resolver, status…" style="width:340px">
      <select data-rf style="width:auto"><option value="">All status</option>${ST.map((x) => `<option>${x}</option>`).join('')}</select></div><div data-rbody></div>
    <div class="hint">Double-click Status hoặc Payment để đổi (mỗi lần đổi ghi vào Dates log). Done hỏi ngày done (income tính vào tháng đó). Cancelled không tính income.</div>`;
  const body = box.querySelector('[data-rbody]');
  const meName = shortName(state.user?.display_name);
  const edRow = (r) => `<tr class="editing r-editing" data-rid="${r.id || 'new'}"><td class="muted">${r.res_no || 'new'}</td>
    <td><input type="text" data-f="client_name" value="${esc(r.client_name || '')}" placeholder="Client name"></td>
    <td><input type="text" data-f="tax_id4" value="${esc(r.tax_id4 || '')}" placeholder="1234" maxlength="11" inputmode="numeric" style="width:64px"></td>
    <td><input type="text" data-f="phone" value="${esc(fmtPhone(r.phone))}" placeholder="(714) 555-1234" inputmode="tel" style="width:136px"></td>
    <td><input type="text" data-f="req_date" data-date value="${esc(fmtDate(r.req_date || todayISO()))}" placeholder="mm/dd/yyyy" style="width:116px"></td>
    <td><input type="text" data-f="fees" value="${esc(r.fees ?? '')}" placeholder="150" inputmode="decimal" style="width:70px"></td>
    <td class="nowrap">${payInputs(r, 'f')}</td>
    <td><span class="st88 ${esc(r.status || 'Intake')}">${esc(r.status || 'Intake')}</span></td>
    <td class="muted small">${r.id ? notePill(r, true) : 'after saving'}</td>
    <td><select data-f="resolver" style="width:auto"><option value=""></option>${RESOLVERS.map((x) => `<option ${x === (r.id ? r.resolver : (RESOLVERS.includes(meName) ? meName : '')) ? 'selected' : ''}>${x}</option>`).join('')}</select></td>
    <td class="nowrap right small"><button class="link" data-r="save">Save</button> · <button class="link" data-r="esc">Cancel</button></td></tr>`;
  // v89: Payment: — | Prepay (+ how much) | Paid in full. Double-click the cell to change; every change goes in the Dates log.
  const payInputs = (r, attr) => `<select data-${attr}="pay_status" data-paysel style="width:auto"><option value="">—</option>${PAYS.map((x) => `<option ${x === r.pay_status ? 'selected' : ''}>${x}</option>`).join('')}</select>
    <input type="text" data-${attr}="prepaid" data-payamt value="${esc(r.prepaid ?? '')}" placeholder="$" inputmode="decimal" style="width:64px${r.pay_status === 'Prepay' ? '' : ';display:none'}">`;
  const payCell = (r) => {
    if (String(payId) === String(r.id)) return `<span class="pay-ed">${payInputs(r, 'p')} <button class="link small" data-r="paysave">OK</button></span>`;
    const due = r.pay_status === 'Prepay' && r.fees !== null && r.fees !== undefined ? Number(r.fees) - Number(r.prepaid || 0) : null;
    if (r.pay_status === 'Paid in full') return `<span class="pay88 full" data-pdbl title="Double-click để đổi">Paid in full</span>`;
    if (r.pay_status === 'Prepay') return `<span class="pay88 pre" data-pdbl title="Double-click để đổi${due !== null ? ' · còn ' + usd(due) : ''}">Prepaid ${usd(r.prepaid)}</span>${due > 0 ? ` <span class="small faint">· ${usd(due)} due</span>` : ''}`;
    return `<span class="pay88 none" data-pdbl title="Double-click để ghi Payment">—</span>`;
  };
  const stCell = (r) => (String(stId) === String(r.id)
    ? `<select class="st88-ed" data-st>${ST.map((x) => `<option ${x === r.status ? 'selected' : ''}>${x}</option>`).join('')}</select>`
    : `<span class="st88 ${esc(r.status)}" data-dbl title="Double-click để đổi${r.status === 'Done' && r.done_on ? ' · Done ' + fmtDate(r.done_on) + ' → income ' + r.done_on.slice(5, 7) + '/' + r.done_on.slice(0, 4) : ''}${r.status === 'Cancelled' ? ' · không tính income' : ''}">${esc(r.status)}</span>`);
  const draw = () => {
    const shown = rows.filter((r) => (!fSt || r.status === fSt) && (!q || norm([r.res_no, r.client_name, r.tax_id4, r.phone, String(r.phone || '').replace(/\D/g, ''), r.resolver, r.status, fmtDate(r.req_date), r.fees].join(' ')).includes(q)));
    const n = (st) => rows.filter((r) => r.status === st).length;
    box.querySelector('[data-rsub]').textContent = `${rows.length} resolution${rows.length === 1 ? '' : 's'} · ${ST.map((x) => `${n(x)} ${x}`).join(' · ')}`;
    body.innerHTML = `<div class="table-wrap plan-wrap"><table class="t plan-t res-t res88"><thead><tr><th style="width:44px">#</th><th>Client name</th><th class="tid">Tax ID</th><th>Phone</th><th>Request date</th><th class="right">Fees</th><th>Payment</th><th>Status</th><th>Notes</th><th>Resolver</th><th></th></tr></thead><tbody>
      ${adding ? edRow({}) : `<tr><td colspan="11" class="addline"><button class="link" data-r="add" style="font-weight:700">+ Add</button> <span class="muted small">new resolution #${rows.length + 1}</span></td></tr>`}
      ${(q || fSt) && !shown.length ? '<tr><td colspan="11" class="muted">Nothing found.</td></tr>' : ''}
      ${shown.map((r) => (String(editId) === String(r.id) ? edRow(r) : `<tr data-rid="${r.id}" class="hv${r.status === 'Cancelled' ? ' cx' : ''}"><td class="muted">${r.res_no ?? ''}</td><td><b>${esc(r.client_name)}</b></td>
        <td class="tid">${r.tax_id4 ? '•' + esc(r.tax_id4) : ''}</td><td class="ph">${esc(fmtPhone(r.phone))}</td>
        <td class="nowrap">${fmtDate(r.req_date)}</td><td class="right fee">${usd(r.fees)}</td>
        <td class="nowrap">${payCell(r)}</td><td>${stCell(r)}</td><td>${notePill(r, true)}</td><td>${esc(r.resolver || '')}</td>
        <td class="nowrap right small"><button class="link" data-r="edit">Edit</button>${isAdmin() ? ' &nbsp;<button class="link danger" data-r="del">Delete</button>' : ''}</td></tr>`)).join('')}
      </tbody></table></div>`;
    box.querySelector('select[data-st]')?.focus();
    box.querySelector('.pay-ed select')?.focus();
  };
  const reload = async () => { rows = await GET('/resolutions'); editId = null; adding = false; stId = null; payId = null; draw(); };
  const save = async (tr) => {
    const b = {}; tr.querySelectorAll('[data-f]').forEach((i) => { b[i.dataset.f] = i.value; });
    if (!b.client_name.trim()) { toast('Enter the client name', true); tr.querySelector('[data-f=client_name]').focus(); return; }
    try { if (tr.dataset.rid === 'new') await api('POST', '/resolutions', b); else await api('PUT', '/resolutions/' + tr.dataset.rid, b); toast('Saved'); await reload(); } catch (x) { toast(x.message, true); }
  };
  // Done: which day was it done? (income goes in that month)
  const askDone = (r) => new Promise((resolve) => {
    let ok = false;
    const m = modal(`Done · #${r.res_no} ${r.client_name}`, `<p style="margin-top:0">Done ngày nào? <span class="muted small">(income tính vào tháng của ngày này)</span></p>
      <label class="f"><span>Done on</span><input type="text" name="done_on" data-date value="${esc(fmtDate(todayISO()))}" placeholder="mm/dd/yyyy"></label>
      <div class="btnrow" style="margin-top:8px"><button type="button" class="btn small" data-q="0">Today</button><button type="button" class="btn small" data-q="1">Yesterday</button></div>
      <div class="small muted" style="margin-top:10px">Request ${fmtDate(r.req_date)} · ${usd(r.fees) || 'no fee'} → income <b data-mon></b></div>`, {
      submitText: 'Mark Done',
      onSubmit: async (f, close) => { const d = isoFromInput(f.done_on.value); if (!d) throw new Error('Type the date like 11/14/2026'); await api('PUT', `/resolutions/${r.id}/status`, { status: 'Done', done_on: d }); ok = true; close(); resolve(true); },
      onOpen: (f) => {
        const mon = () => { const d = isoFromInput(f.done_on.value); f.querySelector('[data-mon]').textContent = d ? `${d.slice(5, 7)}/${d.slice(0, 4)}` : '—'; };
        f.done_on.addEventListener('input', mon); f.done_on.addEventListener('change', mon); mon();
        f.querySelectorAll('[data-q]').forEach((b) => { b.onclick = () => { const t = new Date(todayISO() + 'T12:00:00'); t.setDate(t.getDate() - Number(b.dataset.q)); f.done_on.value = fmtDate(t.toISOString().slice(0, 10)); mon(); }; });
      } });
    const obs = new MutationObserver(() => { if (!document.body.contains(m.form)) { obs.disconnect(); if (!ok) resolve(false); } });
    obs.observe(document.body, { childList: true });
  });
  const savePay = async (tr) => {
    const r = rows.find((x) => String(x.id) === tr.dataset.rid); if (!r) return;
    const st = tr.querySelector('[data-p=pay_status]').value; const amt = tr.querySelector('[data-p=prepaid]').value;
    try { const x = await api('PUT', `/resolutions/${r.id}/pay`, { pay_status: st, prepaid: amt }); if (!x.unchanged) toast('Saved'); await reload(); } catch (err) { toast(err.message, true); }
  };
  box.addEventListener('dblclick', (e) => {
    const pd = e.target.closest('[data-pdbl]');
    if (pd) { payId = pd.closest('tr').dataset.rid; stId = null; draw(); return; }
    const sp = e.target.closest('[data-dbl]'); if (!sp) return;
    stId = sp.closest('tr').dataset.rid; draw();
  });
  box.addEventListener('focusout', (e) => {
    if (e.target.matches?.('select[data-st]')) setTimeout(() => { if (stId !== null && !box.querySelector('select[data-st]:focus')) { stId = null; draw(); } }, 150);
    if (e.target.matches?.('[data-f=phone]')) e.target.value = fmtPhone(e.target.value);
    if (e.target.matches?.('[data-f=tax_id4]')) e.target.value = e.target.value.replace(/\D/g, '').slice(-4);
  });
  box.addEventListener('change', async (e) => {
    const ps = e.target.closest('[data-paysel]');
    if (ps) {   // Prepay: show the amount box; the others save right away (inline) / with the row (Edit)
      const amt = ps.parentElement.querySelector('[data-payamt]'); amt.style.display = ps.value === 'Prepay' ? '' : 'none';
      if (ps.value === 'Prepay') { amt.focus(); return; }
      if (ps.dataset.p && !ps.closest('tr.r-editing')) savePay(ps.closest('tr'));
      return;
    }
    const sel = e.target.closest('[data-st]'); if (!sel) return;
    const tr = sel.closest('tr'); const r = rows.find((x) => String(x.id) === tr.dataset.rid); if (!r) return;
    const to = sel.value; stId = null;
    if (to === r.status) { draw(); return; }
    try {
      if (to === 'Done') { if (!(await askDone(r))) { draw(); return; } toast('Done'); }
      else { await api('PUT', `/resolutions/${r.id}/status`, { status: to }); toast(to === 'Cancelled' ? 'Cancelled - không tính income' : 'Saved'); }
      await reload();
    } catch (x) { toast(x.message, true); draw(); }
  });
  box.addEventListener('click', async (e) => {
    e.stopPropagation();
    const nb = e.target.closest('[data-a=notes]');
    if (nb) { const tr = nb.closest('tr'); if (tr?.dataset.rid && tr.dataset.rid !== 'new') notesPop('res', Number(tr.dataset.rid), reload); return; }
    const b = e.target.closest('[data-r]'); if (!b) return; const tr = b.closest('tr'); const a = b.dataset.r;
    if (a === 'add') { adding = true; editId = null; draw(); box.querySelector('[data-f=client_name]').focus(); }
    else if (a === 'esc') { adding = false; editId = null; draw(); }
    else if (a === 'edit') { editId = tr.dataset.rid; adding = false; draw(); box.querySelector('tr.r-editing [data-f=client_name]').focus(); }
    else if (a === 'save') await save(tr);
    else if (a === 'paysave') await savePay(tr);
    else if (a === 'del') { const r = rows.find((x) => String(x.id) === tr.dataset.rid); if (await confirmBox('Delete resolution', `Delete #${r.res_no} ${r.client_name}? It goes to Settings > Trash.`)) { await api('DELETE', '/resolutions/' + r.id); toast('Moved to Trash'); reload(); } }
  });
  box.addEventListener('keydown', (e) => { e.stopPropagation(); if (e.key === 'Escape' && (stId !== null || payId !== null)) { stId = null; payId = null; draw(); return; }
    if (e.key === 'Enter' && e.target.closest('.pay-ed')) { e.preventDefault(); savePay(e.target.closest('tr')); return; } const tr = e.target.closest('tr.r-editing'); if (!tr) return; if (e.key === 'Enter') { e.preventDefault(); save(tr); } if (e.key === 'Escape') { adding = false; editId = null; draw(); } });
  let qTm; box.querySelector('[data-rq]').oninput = (e) => { clearTimeout(qTm); qTm = setTimeout(() => { q = norm(e.target.value.trim()); draw(); }, 250); };
  box.querySelector('[data-rf]').onchange = (e) => { fSt = e.target.value; draw(); };
  try { await reload(); } catch (x) { body.innerHTML = `<div class="err">${esc(x.message)}</div>`; }
}

// ---------- keep only safe formatting (paste from Word / Google Docs, and before saving) ----------
const TAGS = new Set(['P', 'BR', 'B', 'STRONG', 'I', 'EM', 'U', 'S', 'STRIKE', 'SPAN', 'DIV', 'H1', 'H2', 'H3', 'H4', 'UL', 'OL', 'LI', 'TABLE', 'THEAD', 'TBODY', 'TFOOT', 'TR', 'TD', 'TH', 'COLGROUP', 'COL', 'A', 'IMG', 'BLOCKQUOTE', 'HR', 'SUB', 'SUP', 'FONT', 'CAPTION']);
const DROP = new Set(['SCRIPT', 'STYLE', 'IFRAME', 'OBJECT', 'EMBED', 'FORM', 'INPUT', 'BUTTON', 'SELECT', 'TEXTAREA', 'LINK', 'META', 'TITLE', 'svg', 'SVG', 'MATH', 'NOSCRIPT', 'TEMPLATE', 'VIDEO', 'AUDIO', 'CANVAS']);
const PROPS = ['color', 'background-color', 'font-weight', 'font-style', 'text-decoration', 'text-decoration-line', 'text-align', 'font-size', 'font-family', 'vertical-align',
  'border', 'border-top', 'border-right', 'border-bottom', 'border-left', 'border-collapse', 'padding', 'padding-left', 'padding-right', 'padding-top', 'padding-bottom', 'width', 'margin-left', 'line-height', 'list-style-type'];
export function cleanHtml(html) {
  const doc = new DOMParser().parseFromString(`<body>${html}</body>`, 'text/html');
  const walk = (node) => {
    for (const ch of [...node.childNodes]) {
      if (ch.nodeType === 8) { ch.remove(); continue; }
      if (ch.nodeType !== 1) continue;
      if (DROP.has(ch.tagName) || /^(O|W|V|M):/i.test(ch.tagName)) { ch.remove(); continue; }
      walk(ch);
      if (!TAGS.has(ch.tagName)) { ch.replaceWith(...ch.childNodes); continue; }
      const keep = {};
      if (ch.tagName === 'A') { const h = ch.getAttribute('href') || ''; if (/^(https?:|mailto:|tel:)/i.test(h)) keep.href = h; }
      if (ch.tagName === 'IMG') { const s = ch.getAttribute('src') || ''; if (!/^data:image\/(png|jpe?g|gif|webp);base64,/i.test(s)) { ch.remove(); continue; } keep.src = s; for (const k of ['width', 'height']) if (/^\d+%?$/.test(ch.getAttribute(k) || '')) keep[k] = ch.getAttribute(k); }
      for (const k of ['colspan', 'rowspan']) if (/^\d+$/.test(ch.getAttribute(k) || '')) keep[k] = ch.getAttribute(k);
      if (ch.tagName === 'FONT') { const c = ch.getAttribute('color'); if (c) ch.style.color = c; const f = ch.getAttribute('face'); if (f) ch.style.fontFamily = f; }
      const css = []; for (const p of PROPS) { const v = ch.style.getPropertyValue(p); if (v && !/url\(|expression|javascript/i.test(v)) css.push(`${p}:${v}`); }
      for (const a of [...ch.attributes]) ch.removeAttribute(a.name);
      for (const [k, v] of Object.entries(keep)) ch.setAttribute(k, v);
      if (css.length) ch.setAttribute('style', css.join(';'));
      if (ch.tagName === 'A') { ch.setAttribute('target', '_blank'); ch.setAttribute('rel', 'noopener'); }
    }
  };
  walk(doc.body);
  return doc.body.innerHTML;
}

export async function planDocPage(host, id) {
  const d = await GET(`/plannings/${id}/doc`);
  const main = document.getElementById('page'); main.classList.add('wide');
  host.innerHTML = `<div class="doc-top no-print"><a href="#/plannings">&larr; Plannings</a><span class="doc-st small muted" data-st></span></div>
    <div class="doc-head"><h1>#${d.plan_no} ${esc(d.client_name)}</h1><div class="muted">${fmtDate(d.plan_date)}${d.planner ? ' · Planner: ' + esc(d.planner) : ''}${d.fees ? ' · Fees: ' + usd(d.fees) : ''}</div></div>
    <div class="doc-bar no-print">
      <select data-c="fontName" title="Font">${['Arial', 'Calibri', 'Times New Roman', 'Georgia', 'Verdana', 'Courier New'].map((f) => `<option>${f}</option>`).join('')}</select>
      <select data-c="fontSize" title="Size"><option value="2">Small</option><option value="3" selected>Normal</option><option value="4">Large</option><option value="5">Larger</option><option value="6">Huge</option></select>
      <select data-c="formatBlock" title="Style"><option value="P">Text</option><option value="H1">Title</option><option value="H2">Heading</option><option value="H3">Sub-heading</option></select>
      <span class="sh-sep"></span>
      <button class="sh-b" data-c="bold" title="Bold"><b>B</b></button><button class="sh-b" data-c="italic" title="Italic"><i>I</i></button><button class="sh-b" data-c="underline" title="Underline"><u>U</u></button>
      <label class="sh-b sh-col" title="Text color"><span style="border-bottom:3px solid #c00">A</span><input type="color" data-c="foreColor" value="#cc0000"></label>
      <label class="sh-b sh-col" title="Highlight"><span class="sh-fill">&#9641;</span><input type="color" data-c="hiliteColor" value="#fff2a8"></label>
      <span class="sh-sep"></span>
      <button class="sh-b" data-c="insertUnorderedList" title="Bullets">&#8226; List</button><button class="sh-b" data-c="insertOrderedList" title="Numbers">1. List</button>
      <button class="sh-b" data-c="outdent" title="Less indent">&#8676;</button><button class="sh-b" data-c="indent" title="More indent">&#8677;</button>
      <span class="sh-sep"></span>
      <button class="sh-b" data-c="justifyLeft" title="Left">L</button><button class="sh-b" data-c="justifyCenter" title="Center">C</button><button class="sh-b" data-c="justifyRight" title="Right">R</button>
      <span class="sh-sep"></span>
      <button class="sh-b" data-x="table" title="Insert a table">Table</button><button class="sh-b" data-c="removeFormat" title="Clear formatting">Clear</button>
      <button class="btn small" data-x="print" style="margin-left:auto">Print / Save as PDF</button></div>
    <div class="doc-paper"><div class="doc-body" contenteditable="true" spellcheck="true">${cleanHtml(d.html || '')}</div></div>
    <div class="small faint no-print" style="margin-top:8px">Paste straight from Word, Google Docs or an email - the formatting is kept (no scripts, no links to outside pictures). Saved by itself.</div>`;
  const body = host.querySelector('.doc-body'); const st = host.querySelector('[data-st]');
  let dirty = false; let timer = null; let saving = false; let last = { at: d.doc_at, by: d.doc_by };
  const status = () => { st.textContent = saving ? 'Saving…' : dirty ? 'Not saved yet' : last.at ? `Last edited by ${last.by || '?'} · ${fmtDateTime(last.at)}` : 'Empty - start typing or paste'; };
  status();
  if (!body.innerHTML.trim()) body.innerHTML = '<p><br></p>';
  try { document.execCommand('styleWithCSS', false, true); document.execCommand('defaultParagraphSeparator', false, 'p'); } catch {}
  const save = async () => {
    if (!dirty || saving) return; saving = true; status();
    const html = cleanHtml(body.innerHTML); const snap = body.innerHTML;
    try { const r = await api('PUT', `/plannings/${id}/doc`, { html: html === '<p><br></p>' ? '' : html }); last = { at: r.doc_at, by: r.doc_by }; if (body.innerHTML === snap) dirty = false; }
    catch (x) { toast(x.message, true); }
    saving = false; status(); if (dirty) { clearTimeout(timer); timer = setTimeout(save, 1500); }
  };
  const changed = () => { dirty = true; status(); clearTimeout(timer); timer = setTimeout(save, 1500); };
  body.addEventListener('input', changed);
  body.addEventListener('paste', (e) => {
    const html = e.clipboardData.getData('text/html'); const text = e.clipboardData.getData('text/plain');
    e.preventDefault();
    if (html) document.execCommand('insertHTML', false, cleanHtml(html.replace(/^[\s\S]*<!--StartFragment-->|<!--EndFragment-->[\s\S]*$/g, '')));
    else document.execCommand('insertText', false, text);
    changed();
  });
  const bar = host.querySelector('.doc-bar');
  bar.addEventListener('mousedown', (e) => { if (e.target.closest('button')) e.preventDefault(); });   // keep the text selection
  bar.addEventListener('click', (e) => {
    const b = e.target.closest('button'); if (!b) return;
    if (b.dataset.c) { body.focus(); document.execCommand(b.dataset.c, false, null); changed(); }
    else if (b.dataset.x === 'print') { flush(); window.print(); }
    else if (b.dataset.x === 'table') {
      const t = prompt('Table size: rows x columns', '3 x 3'); const m = /(\d+)\s*[x×*,]\s*(\d+)/i.exec(t || ''); if (!m) return;
      const r = Math.min(+m[1], 50), c = Math.min(+m[2], 12);
      body.focus();
      document.execCommand('insertHTML', false, `<table style="border-collapse:collapse;width:100%">${Array.from({ length: r }, () => `<tr>${Array.from({ length: c }, () => '<td style="border:1px solid #999;padding:4px 6px"><br></td>').join('')}</tr>`).join('')}</table><p><br></p>`);
      changed();
    }
  });
  bar.addEventListener('change', (e) => {
    const c = e.target.dataset.c; if (!c) return; body.focus();
    document.execCommand(c, false, c === 'formatBlock' ? `<${e.target.value}>` : e.target.value); changed();
    if (c !== 'fontName') e.target.selectedIndex = c === 'fontSize' ? 1 : 0;
  });
  const flush = () => { if (dirty) { clearTimeout(timer); save(); } };
  window.addEventListener('hashchange', flush, { once: true });
  window.addEventListener('beforeunload', (e) => { if (dirty && host.isConnected) { flush(); e.preventDefault(); } });
}
