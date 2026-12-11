// Verifications (admin only): EA letters / Profit & Loss for loan officers. One table per year, the current year open.
import { api, GET, esc, toast, modal, confirmBox, fmtDate, todayISO } from './core.js';

const SERVICES = ['Combo', 'Letter', 'P & L', 'Other'];
const usd = (n) => (n === null || n === undefined || n === '' ? '' : '$' + Number(n).toLocaleString('en-US', { maximumFractionDigits: 2 }));
const SVC_CLS = { Combo: 'sv-combo', Letter: 'sv-letter', 'P & L': 'sv-pl' };
const openYears = {};
// Note: one small line; "view" opens the whole note (read + change it)
const noteCell = (r) => { if (!r.note) return '<button class="link vf-add" data-a="note">+ note</button>'; const first = r.note.split('\n').find((x) => x.trim()) || ''; const multi = r.note.trim().includes('\n');
  return `<div class="vf-nw"><span class="vf-n" title="${esc(r.note)}">${esc(first)}</span>${multi || r.note.length > 16 ? `<button class="link vf-view" data-a="note" title="Read / change the whole note">${multi ? 'view (' + r.note.trim().split('\n').filter((x) => x.trim()).length + ' lines)' : 'view'}</button>` : ''}</div>`; };

export async function verifPage(host) {
  let d = await GET('/verif');
  let editId = null; let adding = false;
  const cy = Number(todayISO().slice(0, 4));
  if (openYears[cy] === undefined) openYears[cy] = true;
  const loEmail = (n) => (d.los.find((x) => x.name.toLowerCase() === String(n || '').toLowerCase()) || {}).email || '';
  const knownLo = (n) => d.los.some((x) => x.name.toLowerCase() === String(n || '').trim().toLowerCase());

  function stats(rows, y) {
    const normal = rows.filter((r) => !r.is_special); const sp = rows.filter((r) => r.is_special);
    const total = rows.reduce((a, r) => a + (Number(r.fee) || 0), 0);
    const months = y === cy ? Number(todayISO().slice(5, 7)) : 12;
    const by = new Map();
    for (const r of normal) { const k = String(r.lo || '').trim(); if (!k || /^n\/?a$/i.test(k)) continue; const o = by.get(k) || { n: 0, s: 0 }; o.n++; o.s += Number(r.fee) || 0; by.set(k, o); }
    const arr = [...by.entries()];
    const most = arr.sort((a, b) => b[1].n - a[1].n || b[1].s - a[1].s)[0];
    const top = [...arr].sort((a, b) => b[1].s - a[1].s)[0];
    const spTotal = sp.reduce((a, r) => a + (Number(r.fee) || 0), 0);
    return { total, n: normal.length, avg: total / months, months, most, top, spTotal };
  }
  const statsHtml = (st, y) => `<div class="vf-sum"><span>Own clients: <b>${usd(st.total - st.spTotal)}</b> (${st.n})</span><span>Vincent: <b>${usd(st.spTotal)}</b></span><span class="vf-tot">${y} total: <b>${usd(st.total)}</b></span>
    <span>Avg ${usd(Math.round(st.avg))} / month${st.months < 12 ? ` (${st.months} months)` : ''}</span>
    ${st.most ? `<span>Most clients: <b>${esc(st.most[0])}</b> (${st.most[1].n})</span>` : ''}${st.top ? `<span>Highest total: <b>${esc(st.top[0])}</b> (${usd(st.top[1].s)})</span>` : ''}</div>`;

  const edRow = (r) => `<tr class="editing" data-id="${r.id || 'new'}">
    <td><input type="text" data-f="vdate" data-date value="${esc(fmtDate(r.vdate || todayISO()))}" style="width:100%;padding-left:4px;padding-right:2px"></td>
    <td><input type="text" data-f="client_name" value="${esc(r.client_name || '')}" placeholder="Client name"></td>
    <td><input type="text" data-f="business" value="${esc(r.business || '')}" placeholder="Self / business"></td>
    <td><input type="text" data-f="lo" list="loList" value="${esc(r.lo || '')}" placeholder="L.O" style="width:140px"></td>
    <td><select data-f="service"><option value=""></option>${SERVICES.map((x) => `<option ${x === r.service ? 'selected' : ''}>${x}</option>`).join('')}</select></td>
    <td><input type="text" data-f="fee" value="${esc(r.fee_expr ?? '')}" placeholder="400" style="width:80px;text-align:right"></td>
    <td class="c"><input type="checkbox" data-f="sent" ${r.sent ? 'checked' : ''}></td><td class="c"><input type="checkbox" data-f="paid" ${r.paid ? 'checked' : ''}></td>
    <td>${String(r.note || '').includes('\n') ? `<span class="muted small">${esc(r.note.split('\n')[0])}…</span> <button class="link small" data-a="note">view</button>` : `<input type="text" data-f="note" value="${esc(r.note || '')}">`}</td>
    <td class="nowrap small right"><button class="link" data-a="save">Save</button> · <button class="link" data-a="esc">Esc</button></td></tr>`;
  const row = (r) => (String(editId) === String(r.id) ? edRow(r) : r.is_special
    ? `<tr data-id="${r.id}" class="vf-special"><td class="muted">—</td><td><b>${esc(r.client_name)}</b></td><td>${esc(r.business || '')}</td><td>${esc(r.lo || '')}</td>
      <td>${r.service ? `<span class="sv ${SVC_CLS[r.service] || ''}">${esc(r.service)}</span>` : ''}</td>
      <td class="right vf-fee"><b>${usd(r.fee)}</b><div><button class="link small" data-a="vadd" data-y="${r.vyear}">+ add</button></div></td>
      <td class="c">${r.sent ? '&#10003;' : ''}</td><td class="c">${r.paid ? '&#10003;' : ''}</td><td class="vf-note">${noteCell(r)}</td>
      <td class="nowrap small right"><button class="link" data-a="vadd" data-y="${r.vyear}">Edit</button></td></tr>`
    : `<tr data-id="${r.id}" class="hv"><td class="nowrap" data-k="vdate">${fmtDate(r.vdate)}</td><td data-k="client_name" title="${esc(r.client_name)}"><b>${esc(r.client_name)}</b></td><td data-k="business" title="${esc(r.business || '')}">${esc(r.business || '')}</td>
      <td data-lo title="${esc(loEmail(r.lo) ? 'Email: ' + loEmail(r.lo) : 'No email yet - double-click to add')}">${esc(r.lo || '')}</td>
      <td data-k="service">${r.service ? `<span class="sv ${SVC_CLS[r.service] || ''}">${esc(r.service)}</span>` : ''}</td>
      <td class="right" data-k="fee" title="${esc(r.fee_expr || '')}">${usd(r.fee)}</td>
      <td class="c"><input type="checkbox" data-live="sent" ${r.sent ? 'checked' : ''}></td><td class="c"><input type="checkbox" data-live="paid" ${r.paid ? 'checked' : ''}></td>
      <td class="vf-note">${noteCell(r)}</td>
      <td class="nowrap small right"><button class="link" data-a="edit">Edit</button> <button class="link danger" data-a="del">Del</button></td></tr>`);

  // search box: client, business, L.O, service, fee, date, note (all years)
  let q = '';
  const norm = (x) => String(x ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/đ/gi, 'd').toLowerCase();
  const hit = (r) => !q || norm([r.client_name, r.business, r.lo, r.service, r.fee, r.note, fmtDate(r.vdate), r.is_special ? 'Vincent' : ''].join(' ')).includes(q);
  host.innerHTML = `<div class="page-head"><div><h1>Verifications</h1><div class="sub">EA letters &amp; Profit &amp; Loss · admin only · the Vincent line is the last line of each year</div></div>
      <div class="btnrow"><button class="btn small" data-a="los">L.O emails</button></div></div>
    <div class="btnrow" style="margin-bottom:10px;align-items:center"><input type="search" data-vq placeholder="Search: client, business, L.O, note…" style="width:300px"><span class="muted small" data-vn></span></div>
    <div data-body></div>`;
  const body = host.querySelector('[data-body]');
  const draw = () => {
    const all = [...new Set([cy, ...d.rows.map((r) => r.vyear)])].sort((a, b) => b - a);
    const years = q ? all.filter((y) => d.rows.some((r) => r.vyear === y && hit(r))) : all;
    host.querySelector('[data-vn]').textContent = q ? `${d.rows.filter(hit).length} found · all years` : '';
    body.innerHTML = `<datalist id="loList">${d.los.map((x) => `<option value="${esc(x.name)}">`).join('')}</datalist>
      ${q && !years.length ? '<div class="empty">Nothing found.</div>' : ''}
      ${years.map((y) => {
        const rows = d.rows.filter((r) => r.vyear === y && hit(r));
        const normal = rows.filter((r) => !r.is_special).sort((a, b) => String(a.vdate || '').localeCompare(String(b.vdate || '')) || a.id - b.id);
        const sp = rows.filter((r) => r.is_special);
        const st = stats(rows, y); const open = q ? true : !!openYears[y];
        return `<div class="card vf-year"><div class="card-head"><h2>${y} <span class="muted small" style="font-weight:400">· own ${usd(st.total - st.spTotal)} (${st.n}) + Vincent ${usd(st.spTotal)} = ${usd(st.total)}</span></h2><button class="link" data-a="year" data-y="${y}">${open ? 'Hide' : 'Show'}</button></div>
          ${open ? `<div class="table-wrap plan-wrap"><table class="t vf-t"><colgroup><col style="width:92px"><col style="width:21%"><col style="width:19%"><col style="width:14%"><col style="width:72px"><col style="width:70px"><col style="width:46px"><col style="width:46px"><col style="width:16%"><col style="width:66px"></colgroup><thead><tr><th>Date</th><th>Client name</th><th>Business</th><th>L.O</th><th>Service</th><th class="right">Fee</th><th class="c">Sent</th><th class="c">Paid</th><th>Note</th><th></th></tr></thead><tbody>
            ${normal.map(row).join('')}${y === cy ? (adding ? edRow({ sent: false, paid: false }) : q ? '' : '<tr><td colspan="10"><button class="link" data-a="add" style="font-weight:700">+ Click to add a new line</button></td></tr>') : ''}
            ${sp.length ? sp.map(row).join('') : q ? '' : `<tr class="vf-special"><td class="muted">—</td><td><b>Vincent</b></td><td colspan="8"><button class="link" data-a="vadd" data-y="${y}">+ add amount</button></td></tr>`}
          </tbody></table></div>` : ''}
          ${statsHtml(st, y)}</div>`;
      }).join('')}`;
  };
  draw();
  const reload = async () => { d = await GET('/verif'); editId = null; adding = false; draw(); };
  const loModal = (name, after) => modal(`L.O: ${name}`, `<div class="fields" style="grid-template-columns:1fr"><label class="f"><span>Name</span><input type="text" name="name" value="${esc(name)}"></label>
    <label class="f"><span>Email</span><input type="text" name="email" value="${esc(loEmail(name))}" placeholder="name@company.com"></label></div>`, {
    onSubmit: async (f, close) => { await api('PUT', '/verif-lo', { name: f.name.value, email: f.email.value }); close(); toast('Saved'); await after?.(f.name.value); } });
  const save = async (tr) => {
    const b = {}; tr.querySelectorAll('[data-f]').forEach((i) => { b[i.dataset.f] = i.type === 'checkbox' ? i.checked : i.value; });
    if (!b.client_name.trim()) { toast('Enter the client name', true); return; }
    const isNewLo = b.lo.trim() && !/^n\/?a$/i.test(b.lo.trim()) && !knownLo(b.lo);
    const go = async (email) => {
      try { if (email !== undefined) b.lo_email = email; if (tr.dataset.id === 'new') await api('POST', '/verif', b); else await api('PUT', '/verif/' + tr.dataset.id, b); toast('Saved'); await reload(); } catch (x) { toast(x.message, true); }
    };
    if (!isNewLo) return go();
    modal(`New L.O: ${b.lo.trim()}`, `<p class="muted" style="margin-top:0">This L.O is new. Email address (shown when you point at the name):</p><input type="text" name="email" placeholder="name@company.com">`, {
      submitText: 'Save', onSubmit: async (f, close) => { close(); await go(f.email.value.trim()); } });
  };
  host.onclick = async (e) => {
    const b = e.target.closest('[data-a]'); const tr = e.target.closest('tr');
    if (!b) {
      const td = e.target.closest('td[data-k]'); if (td && tr && !tr.classList.contains('editing')) { editId = tr.dataset.id; adding = false; draw(); host.querySelector(`tr.editing [data-f=${td.dataset.k}]`)?.focus(); }
      return;
    }
    const a = b.dataset.a;
    if (a === 'year') { openYears[b.dataset.y] = !openYears[b.dataset.y]; draw(); }
    else if (a === 'add') { q = ''; host.querySelector('[data-vq]').value = ''; adding = true; editId = null; openYears[cy] = true; draw(); host.querySelector('tr.editing [data-f=client_name]')?.focus(); }
    else if (a === 'esc') { adding = false; editId = null; draw(); }
    else if (a === 'edit') { editId = tr.dataset.id; adding = false; draw(); host.querySelector('tr.editing [data-f=client_name]')?.focus(); }
    else if (a === 'save') await save(tr);
    else if (a === 'del') { if (await confirmBox('Delete', 'Delete this line? It goes to Settings > Trash.')) { await api('DELETE', '/verif/' + tr.dataset.id); toast('Moved to Trash'); reload(); } }
    else if (a === 'note') {
      const r = d.rows.find((x) => String(x.id) === tr.dataset.id);
      modal(`Note · ${r.client_name}${r.vdate ? ' · ' + fmtDate(r.vdate) : r.is_special ? ' ' + r.vyear : ''}`, `<textarea name="note" style="min-height:${r.note && r.note.includes('\n') ? 340 : 160}px">${esc(r.note || '')}</textarea><div class="hint">Enter = new line.</div>`, { wide: true, submitText: 'Save',
        onSubmit: async (f, close) => { if (r.is_special) await api('POST', '/verif-special', { year: r.vyear, note: f.note.value }); else await api('PUT', '/verif/' + r.id, { note: f.note.value }); close(); toast('Saved'); reload(); },
        onOpen: (f) => setTimeout(() => f.note.focus(), 40) });
    } else if (a === 'vadd') {   // Vincent: add an amount (+) - the whole list stays visible and can be fixed
      const y = Number(b.dataset.y); const r = d.rows.find((x) => x.vyear === y && x.is_special) || {};
      modal(`Vincent ${y}`, `<p style="margin-top:0">Now: <b>${usd(r.fee || 0)}</b></p>
        <div class="fields" style="grid-template-columns:1fr"><label class="f"><span>Add amount</span><input type="text" name="add" placeholder="e.g. 200 (or -100)"></label>
        <label class="f"><span>All amounts</span><textarea name="expr" style="min-height:70px">${esc(r.fee_expr || '')}</textarea></label>
        <label class="f"><span>Note (Enter = new line)</span><textarea name="note" style="min-height:150px">${esc(r.note || '')}</textarea></label></div>
        <div class="hint">"Add amount" is put at the end (+). Or fix the list itself (numbers with + / -).</div>`, {
        submitText: 'Save',
        onSubmit: async (f, close) => {
          const add = f.add.value.trim(); const expr = f.expr.value.trim();
          const body = { year: y, note: f.note.value };
          if (add) body.add = add; else if (expr !== (r.fee_expr || '')) body.expr = expr;
          const x = await api('POST', '/verif-special', body); close(); toast(`Vincent ${y}: ${usd(x.fee)}`); reload();
        },
        onOpen: (f) => setTimeout(() => f.add.focus(), 40) });
    } else if (a === 'los') {
      modal('L.O emails', `<div style="max-height:60vh;overflow:auto"><table class="t"><tbody>${d.los.map((x) => `<tr><td><b>${esc(x.name)}</b></td><td><input type="text" data-lo="${esc(x.name)}" value="${esc(x.email || '')}" placeholder="email"></td></tr>`).join('')}</tbody></table></div>`, {
        wide: true, submitText: 'Save',
        onSubmit: async (f, close) => {
          for (const i of f.querySelectorAll('[data-lo]')) if (i.value.trim() !== loEmail(i.dataset.lo)) await api('PUT', '/verif-lo', { name: i.dataset.lo, email: i.value.trim() });
          close(); toast('Saved'); reload();
        } });
    }
  };
  let qTm; host.querySelector('[data-vq]').oninput = (e) => { clearTimeout(qTm); qTm = setTimeout(() => { q = norm(e.target.value.trim()); draw(); }, 250); };
  host.ondblclick = (e) => { const td = e.target.closest('td[data-lo]'); if (!td) return; const tr = td.closest('tr'); const r = d.rows.find((x) => String(x.id) === tr.dataset.id);
    loModal(r.lo || '', async (name) => { if (name !== r.lo) await api('PUT', '/verif/' + r.id, { lo: name }); reload(); }); };
  host.onchange = async (e) => {
    const el = e.target.closest('[data-live]'); if (!el) return;
    try { await api('PUT', '/verif/' + el.closest('tr').dataset.id, { [el.dataset.live]: el.checked }); toast('Saved'); const r = d.rows.find((x) => String(x.id) === el.closest('tr').dataset.id); if (r) r[el.dataset.live] = el.checked; }
    catch (x) { el.checked = !el.checked; toast(x.message, true); }
  };
  host.onkeydown = (e) => { const tr = e.target.closest('tr.editing'); if (!tr) return; if (e.key === 'Enter') { e.preventDefault(); save(tr); } if (e.key === 'Escape') { adding = false; editId = null; draw(); } };
}
