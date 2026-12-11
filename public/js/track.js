// Medicare tracker (+ Folder # page), Trust & ITIN, Life & IRA.
// One table component: rows show text, a "+ date" line at the bottom turns into a row of inputs.
import { findPayment } from './payment.js';
import { state, api, GET, esc, toast, modal, confirmBox, formData, opts, listVals, isAdmin, canAllNotes, isMine, withFolderConfirm, fmtDate, fmtDateTime, yearOf, todayISO, shortName, rules, isPhone } from './core.js';
import * as RX from './rules.js';
import { notePill, notesPop } from './notes.js';

const short = (iso) => { const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(iso || ''); return m ? `${m[2]}/${m[3]}/${m[1].slice(2)}` : ''; };
const usd = (n) => (n === null || n === undefined || n === '' ? '' : '$' + Number(n).toLocaleString('en-US', { maximumFractionDigits: 2 }));
const agentList = () => state.agents || [];
const KINDS = ['Single', 'Joint', 'Separate'];
const CLASSES = ['Life', 'IRA', 'Roth IRA', 'SEP IRA'];
const COMM = ['25', '50'];
// v79: prices, fees, % and the "no commission" names come from Settings > Rules (rules.js)
export const trustFeeDefault = (kind) => RX.trustDefault(rules(), kind);
export const laIncome = (r) => RX.laIncome(rules(), r);
export const laShare = (r) => RX.laShare(rules(), r);
export const laShareAuto = (r) => RX.laShareAuto(rules(), r);
export const noComm = (agent) => RX.isNoComm(rules(), agent);
export const attyFee = (kind, date) => RX.attyFee(rules(), kind, date);

const optHtml = (src, cur) => {
  const list = src === 'agents' ? agentList() : src === 'kinds' ? KINDS : src === 'classes' ? CLASSES : src === 'comm' ? COMM : listVals(src);
  return opts(list, cur === null || cur === undefined ? '' : String(cur), { blankText: src === 'comm' ? '—' : '' });
};

// ---------- column sets ----------
const uspsOf = (r) => { const n = String(r.tracking || '').replace(/\s+/g, ''); return /^\d{10,}$/.test(n) ? `https://tools.usps.com/go/TrackConfirmAction?tLabels=${n}` : ''; };
const firstName = (n) => shortName(n);
// Note in the tracker: short; a long note shows "View all notes" (pop-up where it can be read and written)
const NOTE_MAX = 28;
const noteShort = (t) => { const v = String(t || ''); if (!v) return ''; if (v.length <= NOTE_MAX && !v.includes('\n')) return esc(v);
  return `<span title="${esc(v)}">${esc(v.split('\n')[0].slice(0, NOTE_MAX))}…</span> <button type="button" class="link vnote" data-a="mc-note">View all notes</button>`; };
const C = {
  mc: (full = true) => [
    full && { label: 'Folder #', cells: [{ k: 'folder_no', type: 'num', w: 56, req: true, ie: 'admindbl', link: (r) => `#/medicare/folder/${r.folder_no}` }] },
    { label: 'Date', cells: [{ k: 'app_date', type: 'date', w: 82, ie: 'dbl' }] },
    full && { label: 'Name', cells: [{ k: 'name', type: 'caps', w: 118, req: true, disp: (r) => r.folder_name || r.name }] },
    { label: 'Carrier · Plan', cells: [{ k: 'carrier', type: 'select', src: 'medicare_carrier', w: 98, req: true, ie: 'dblsel' }, { k: 'plan', type: 'text', w: 98, ph: 'Plan', ie: 'dbl', html: (r) => (r.plan ? `<span class="cut" style="max-width:120px" title="${esc(r.plan)}">${esc(r.plan)}</span>` : '') }] },
    { label: 'Eff', cells: [{ k: 'eff_date', type: 'date', w: 82, ie: 'dbl' }] },
    { label: 'Agent', cells: [{ k: 'agent', type: 'select', src: 'agents', w: 100, ie: 'admindblsel', html: (r) => (r.agent ? `<span title="${esc(r.agent)}">${esc(firstName(r.agent))}</span>` : '') }] },
    { label: 'Status', cells: [{ k: 'status', type: 'select', src: 'mc_status', w: 104, ie: 'sel', cls: (r) => ({ Active: 'b-med', 'Online Submitted': 'b-warn' }[r.status] || 'b-gray') }] },
    full && { label: 'AGA', cells: [{ k: 'aga', type: 'check' }] },
    full && { label: 'HRA', cells: [{ k: 'hra', type: 'check' }] },
    full && { label: 'Comm $', right: true, cells: [{ k: 'comm', type: 'money', w: 58, ph: '25 / 50', fmt: usd, ie: 'dbl' }] },
    full && { label: 'Paid', cells: [{ k: 'paid', type: 'check', adminOnly: true, lockOn: true }] },
    full && { label: 'Note', cells: [{ k: 'note', type: 'text', w: 100, ph: 'Note', ie: 'dbl', html: (r) => noteShort(r.note) }] },
  ].filter(Boolean),
  trust: () => [
    { label: 'Date', cells: [{ k: 'trust_date', type: 'date', w: 82 }] },
    { label: '#', cells: [{ k: 'trust_no', type: 'auto', ie: 'dbl', dbl: true, w: 50 }] },
    { label: 'Trust name', cells: [{ k: 'name', type: 'caps', w: 250, req: true }] },
    { label: 'Type', cells: [{ k: 'kind', type: 'select', src: 'kinds', w: 82 }] },
    { label: 'Fee', admin: true, right: true, cells: [{ k: 'fee', type: 'money', w: 64, ph: `${rules().trust_price.Single} / ${rules().trust_price.Joint}`, html: (r) => (r.fee !== null && r.fee !== undefined && r.fee !== '' ? usd(r.fee) : trustFeeDefault(r.kind) ? `<span class="faint" title="Not typed - usual price">${usd(trustFeeDefault(r.kind))}</span>` : '') }] },
    { label: 'Peter take care', cells: [{ k: 'peter', type: 'check' }] },
    { label: '$ Paid', cells: [{ k: 'paid', type: 'check' }] },
    { label: 'Record', cells: [{ k: 'record', type: 'check' }] },
    { label: 'Notary', cells: [{ k: 'notary', type: 'select', src: 'trust_notary', w: 76 }] },
    { label: 'Note', cells: [{ k: 'notes', type: 'notes' }] },
    { label: 'Atty fee due', admin: true, right: true, cells: [{ k: 'atty_fee', type: 'auto', calc: (r) => usd(attyFee(r.kind, r.trust_date)) }] },
    { label: 'Paid Atty', admin: true, cells: [{ k: 'atty_paid', type: 'check', adminOnly: true }] },
  ],
  itin: () => [
    { label: 'Name', cells: [{ k: 'applicant', type: 'caps', w: 170, req: true, html: (r) => `${r.received && !r.cancelled ? '<span class="rd" title="ITIN received">&#10003;</span>' : r.resent && !r.cancelled ? '<span class="rd rdb" title="Resent' + (r.resent_on ? ' ' + short(r.resent_on) : '') + '">&#10003;</span>' : '<span class="rd0"></span>'}<b>${esc(r.applicant)}</b>` }] },
    { label: 'Fee', right: true, cells: [{ k: 'fee', type: 'select', src: 'itin_fee', w: 70, fmt: usd }] },
    { label: 'Mailed', cells: [{ k: 'mailed', type: 'date', w: 82 }] },
    { label: 'ITIN received', cells: [{ k: 'received', type: 'date', w: 82, html: (r) => (r.cancelled || (r.resent && !r.received) ? '<b>---</b>' : r.received ? esc(short(r.received)) : r.mailed ? '<span class="badge b-warn small">chờ IRS</span>' : '') }] },
    { label: 'By', cells: [{ k: 'by_agent', type: 'select', src: 'agents', w: 112, html: (r) => `<span title="${esc(r.by_agent || '')}">${esc(shortName(r.by_agent))}</span>` }] },
    { label: 'Tracking', cells: [{ k: 'tracking', type: 'text', w: 150, ph: 'Tracking #', ext: uspsOf }] },
    { label: 'Cancel', center: true, cells: [{ k: 'cancelled', type: 'cancel' }] },
    { label: 'Resent', center: true, cells: [{ k: 'resent', type: 'resent' }] },
    { label: 'Note', cells: [{ k: 'notes', type: 'notes' }] },
  ],
  trk: () => [
    { label: 'Mailed', cells: [{ k: 'mailed', type: 'date', w: 82 }] },
    { label: 'Tracking', cells: [{ k: 'tracking', type: 'text', w: 200, req: true, ph: 'Tracking #', ext: uspsOf }] },
    { label: 'For', cells: [{ k: 'for_text', type: 'text', w: 260 }] },
    { label: 'Note', cells: [{ k: 'note', type: 'text', w: 160 }] },
    { label: 'Delivered', center: true, cells: [{ k: 'delivered', type: 'deliv' }] },
  ],
  la: () => [
    { label: 'Date', cells: [{ k: 'pol_date', type: 'date', w: 80 }] },
    { label: 'Client', cells: [{ k: 'client_name', type: 'caps', w: 108, req: true }] },
    { label: 'Policy no.', cells: [{ k: 'policy_no', type: 'text', w: 74 }] },
    { label: 'Carrier · Product', cells: [{ k: 'carrier', type: 'select', src: 'la_carrier', w: 104 }, { k: 'product', type: 'select', src: 'la_product', w: 104 }] },
    { label: 'Class', cells: [{ k: 'class', type: 'select', src: 'classes', w: 62 }] },
    { label: 'Premium', right: true, cells: [{ k: 'premium', type: 'money', w: 62, fmt: usd }] },
    { label: 'Agent', cells: [{ k: 'agent', type: 'select', src: 'agents', w: 80, html: (r) => (r.agent ? `<span title="${esc(r.agent)}">${esc(shortName(r.agent))}</span>` : '') }] },
    { label: 'Status', cells: [{ k: 'status', type: 'select', src: 'la_status', w: 78, cls: (r) => ({ Active: 'b-med', Cancelled: 'b-gray', Submitted: 'b-warn' }[r.status] || '') }] },
    { label: 'Income', admin: true, right: true, cells: [{ k: 'income', type: 'auto', calc: (r) => usd(laIncome(r)), html: (r) => { const v = laIncome(r); return v === null ? '' : `<span title="${esc(RX.incomeHelp(rules()))}">${usd(v)}</span>`; } }] },
    { label: 'Agent share', admin: true, right: true, cells: [{ k: 'share_manual', type: 'money', w: 62, ph: (r) => { const v = laShareAuto(r); return v === null ? 'auto' : String(v); }, html: (r) => { const v = laShare(r); if (v === null) return ''; const man = r.share_manual !== null && r.share_manual !== undefined && r.share_manual !== '';
      return `<span title="${man ? 'Typed by admin (auto would be ' + usd(laShareAuto(r)) + ') - Edit and clear the box to go back to auto' : esc(RX.shareHelp(rules(), r))}">${usd(v)}${man ? ' <b class="small" style="color:#b8620a">✎</b>' : ''}</span>`; } }] },
    { label: 'Paid', admin: true, cells: [{ k: 'paid', type: 'check', adminOnly: true }] },
    { label: 'Note', cells: [{ k: 'notes', type: 'notes' }] },
  ],
};

// ---------- cell html ----------
const attr = (c) => `data-f="${c.k}" style="width:${c.w ? c.w + 'px' : '100%'};padding:3px 5px;font-size:12.5px"`;
function inputHtml(c, row) {
  const v = row[c.k];
  if (c.type === 'cancel' || c.type === 'resent' || c.type === 'deliv') return '';
  if (c.type === 'notes') return row.id ? notePill(row) : '<span class="faint small">after Save</span>';
  if (c.type === 'select') return `<select ${attr(c)}>${optHtml(c.src, v)}</select>`;
  if (c.type === 'check') return `<input type="checkbox" data-f="${c.k}" ${v ? 'checked' : ''} ${c.adminOnly && !isAdmin() ? 'disabled' : ''}>`;
  if (c.type === 'auto') return `<span class="faint">${esc(c.calc ? c.calc(row) : v ?? 'auto')}</span>`;
  const val = c.type === 'date' ? fmtDate(v) : v ?? '';
  return `<input type="text" ${attr(c)} value="${esc(val)}" ${c.type === 'date' ? 'data-date placeholder="mm/dd/yyyy"' : ''} ${c.type === 'num' && c.k !== 'folder_no' ? 'inputmode="numeric"' : ''} placeholder="${esc((typeof c.ph === 'function' ? c.ph(row) : c.ph) || '')}">`;
}
function showHtml(c, row, can, inline) {
  const v = row[c.k];
  if (c.type === 'check') {
    if (c.lockOn && v) return `<span class="paid-lock" title="Paid${row.paid_by ? ' by ' + esc(row.paid_by) : ''}${row.paid_at ? ' ' + esc(fmtDate(String(row.paid_at).slice(0, 10))) : ''}">&#10003;</span>`;
    const ok = can && (!c.adminOnly || isAdmin());
    return `<input type="checkbox" data-live="${c.k}" ${v ? 'checked' : ''} ${ok ? '' : 'disabled'}>`;
  }
  if (c.type === 'cancel') return row.cancelled ? '<button type="button" class="cb1" data-a="itin-uncancel" title="Cancelled - click to undo">&#10003;</button>' : !row.received ? '<button type="button" class="cb0" data-a="itin-cancel" title="Cancel this ITIN">&#10003;</button>' : '';
  if (c.type === 'resent') return row.resent ? '<button type="button" class="cb1 cbb" data-a="itin-unresent" title="Resent - click to undo">&#10003;</button>' : !row.received && !row.cancelled ? '<button type="button" class="cb0 cbb0" data-a="itin-resent" title="Mark as resent">&#10003;</button>' : '';
  if (c.type === 'notes') return notePill(row);
  if (c.type === 'deliv') return `<button type="button" class="bx ${v ? 'ok' : 'no'}" data-a="deliv" title="${v ? 'Delivered - click to change' : 'Not delivered - click to change'}">${v ? '&#10003;' : '&#10007;'}</button>`;
  if (c.calc) return esc(c.calc(row));
  // Medicare lines (inline): Status is always a dropdown; the others become a box on double-click
  if (inline && can && c.ie === 'sel') return `<select class="isel ${c.cls ? c.cls(row) : ''}" data-ie-sel="${c.k}">${optHtml(c.src, v).replace(/>Online Submitted(\s*\*?)</g, '>Submitted$1<')}</select>`;
  let t = c.html ? c.html(row) : esc(c.disp ? c.disp(row) : c.type === 'date' ? short(v) : c.fmt ? c.fmt(v) : v ?? '');
  const ext = c.ext ? c.ext(row) : '';
  if (c.html) { /* ready-made html */ }
  else if (ext && t) t = `<a href="${esc(ext)}" target="_blank" rel="noopener" title="Track on USPS">${t}</a>`;
  else if (c.link && t) t = `<a href="${c.link(row)}"><b>${t}</b></a>`;
  else if (c.cls && v) t = `<span class="badge ${c.cls(row)}">${t}</span>`;
  else if (c.k === 'name' || c.k === 'client_name' || c.k === 'applicant') t = `<b>${t}</b>`;
  if ((inline || c.dbl) && can && c.ie && !((c.ie === 'admindblsel' || c.ie === 'admindbl') && !isAdmin())) t = `<span class="ie" data-ie="${c.k}" title="Double-click to edit">${t || '&nbsp;'}</span>`;
  return t;
}
const cellsHtml = (col, row, mode, can, inline) => col.cells.map((c) => (mode === 'show' ? showHtml(c, row, can, inline) : inputHtml(c, row))).join(mode === 'show' ? ' <span class="faint">·</span> ' : '<br style="line-height:4px">');

// after a brand-new client was added from the tracker: DOB, MBI, phone, email, address now?
export async function askPersonal(nf) {
  if (!(await confirmBox('New client', `Folder # ${nf.folder_no} was created. Do you want to input this client's Personal details now?`, 'Yes'))) return;
  const d = await GET('/mc/folder/' + encodeURIComponent(nf.folder_no)); const f = d.folder;
  const inp = (n, l, extra = '') => `<label class="f"><span>${l}</span><input type="text" name="${n}" value="${esc(n === 'dob' ? fmtDate(f[n]) : f[n] ?? '')}" ${extra}></label>`;
  modal(`Personal details · ${f.name} (Folder # ${f.folder_no})`, `<div class="fields">
    ${inp('dob', 'DOB', 'data-date placeholder="MM/DD/YYYY"')}${inp('medicare_no', 'MBI (Medicare #)')}${inp('phone', 'Phone', 'data-phone')}${inp('email', 'Email')}
    <label class="f w2"><span>Address</span><input type="text" name="address" value="${esc(f.address || '')}"></label>
    ${inp('city', 'City')}${inp('state', 'State')}${inp('zip', 'Zip')}</div>`, { wide: true,
    onSubmit: async (fm, close) => {
      const b = formData(fm);
      await api('PUT', '/mc/folders/' + f.id, { name: f.name, folder_no: f.folder_no, client_no: f.client_no || '', medi_cal: f.medi_cal, ...b, state: b.state || (b.address ? 'CA' : '') });
      close(); toast('Personal details saved');
    } });
}

// ---------- the grid ----------
// cfg: { ent, cols, rows, fixed (extra fields sent on add), canAdd, canEdit(), folds:[{year,n,open,rows}], onFold(year), reload, addDefaults, showAdd }
export function grid(host, cfg) {
  const cols = cfg.cols.filter((c) => !c.admin || isAdmin());
  const canEdit = cfg.canEdit ? cfg.canEdit() : true;
  let editId = null; let adding = false;
  const colspan = cols.length + 1;
  const td = (col, inner) => `<td class="${col.right ? 'right' : ''} ${col.admin ? 'adm' : ''} ${col.wrap ? 'wrapc' : ''}" style="${['check', 'cancel', 'resent', 'deliv'].includes(col.cells[0].type) || col.center ? 'text-align:center' : ''}">${inner}</td>`;
  const rowHtml = (r) => String(editId) === String(r.id)
    ? `<tr data-id="${r.id}" style="background:#fffbe0">${cols.map((col) => td(col, cellsHtml(col, r, 'edit'))).join('')}<td class="nowrap"><button class="link" data-a="save">Save</button> · <button class="link" data-a="cancel">Esc</button></td></tr>`
    : `<tr data-id="${r.id}" class="hv">${cols.map((col) => (cfg.ent === 'trust' && r.peter && ['atty_fee', 'atty_paid'].includes(col.cells[0].k) ? '<td class="blackout" title="Peter takes care of this one"></td>' : cfg.ent === 'mc' && noComm(r.agent) && ['comm', 'paid'].includes(col.cells[0].k) ? `<td class="blackout" title="${esc(shortName(r.agent))}'s own application - no commission (Settings &gt; Rules)"></td>` : cfg.ent === 'la' && (noComm(r.agent) || r.status === 'Cancelled') && ['share_manual', 'paid'].includes(col.cells[0].k) ? `<td class="blackout" title="${r.status === 'Cancelled' ? 'Cancelled - no agent share' : esc(shortName(r.agent)) + '&#39;s own policy - no agent share (Settings &gt; Rules)'}"></td>` : cfg.ent === 'mc' && r.status === 'Cancelled' && ['comm', 'paid'].includes(col.cells[0].k) ? '<td class="blackout" title="Cancelled - no commission"></td>' : td(col, cellsHtml(col, r, 'show', canEdit, cfg.inline)))).join('')}<td class="nowrap right small">${canEdit && !cfg.inline ? '<button class="link" data-a="edit">Edit</button>' : ''}${isAdmin() ? ' <button class="link danger" data-a="del">Del</button>' : ''}</td></tr>`;
  const DK = { mc: 'app_date', trust: 'trust_date', itin: 'mailed', la: 'pol_date', trk: 'mailed' };
  const me = state.user?.display_name;
  const defaults = () => ({ [DK[cfg.ent]]: todayISO(), ...(agentList().includes(me) ? { agent: me, by_agent: me } : {}), ...(cfg.fixed || {}) });
  const addRow = () => {
    if (cfg.showAdd === false || cfg.canAdd === false) return '';
    if (!adding) return `<tr><td colspan="${colspan}"><button class="link" data-a="add" style="font-weight:700">+ Click to add a new line</button></td></tr>`;
    const d = defaults();
    return `<tr data-add style="background:#fffbe0">${cols.map((col) => td(col, cellsHtml(col, d, 'edit'))).join('')}<td class="nowrap"><button class="link" data-a="create">Save</button> · <button class="link" data-a="cancel">Esc</button></td></tr>`;
  };
  const foldHtml = () => (cfg.folds || []).slice().sort((a, b) => a.year - b.year).map((f) => `<tr class="year-row"><td colspan="${colspan}"><button class="link" data-a="fold" data-y="${f.year}">${f.open ? '−' : '+'} ${f.year} <span class="muted">(${f.n})</span></button></td></tr>${f.open ? (f.rows || []).map(rowHtml).join('') : ''}`).join('');
  // v82 phone: the Medicare tracker is a list of 2-line rows (no sideways scrolling); tap a line = open the folder to change it
  const mcPhone = () => {
    const stCls = (s) => (/cancel|term/i.test(s || '') ? 'c' : /active/i.test(s || '') ? 'a' : 'p');
    const md = (iso) => { const m = /^\d{4}-(\d{2})-(\d{2})/.exec(iso || ''); return m ? `${m[1]}/${m[2]}` : ''; };
    const rowsOf = [...(cfg.folds || []).slice().sort((a, b) => a.year - b.year).flatMap((f) => [{ fold: f }, ...(f.open ? f.rows || [] : [])]), ...cfg.rows];
    host.innerHTML = `<div class="mcl"><div class="hd"><span>#</span><span>Name · Carrier · Plan</span><span class="right">Status · Eff</span></div>
      ${rowsOf.map((r) => (r.fold ? `<button class="link mcl-fold" data-a="fold" data-y="${r.fold.year}">${r.fold.open ? '−' : '+'} ${r.fold.year} <span class="muted">(${r.fold.n})</span></button>`
        : `<a class="r" href="#/medicare/folder/${encodeURIComponent(r.folder_no)}"><span class="f">${esc(r.folder_no)}</span><span class="nm">${esc(r.name || r.folder_name || '')}</span><span class="st ${stCls(r.status)}">${esc(r.status || '')}</span>
          <span class="d">${md(r.app_date)}</span><span class="s">${esc([r.carrier, r.plan].filter(Boolean).join(' · '))}${r.aga ? '<span class="flag aga">AGA</span>' : ''}${r.hra ? '<span class="flag hra">HRA</span>' : ''}</span><span class="t">${r.eff_date ? 'Eff ' + md(r.eff_date) : ''}${r.agent ? ' · ' + esc(shortName(r.agent)) : ''}</span></a>`)).join('')
        || `<div class="muted" style="padding:8px 0">${esc(cfg.emptyText || 'Nothing yet.')}</div>`}</div>`;
  };
  const draw = () => {
    if (cfg.ent === 'mc' && isPhone() && !adding && editId === null) { mcPhone(); return; }
    host.innerHTML = `<div class="table-wrap"><table class="t ${cfg.ent === 'itin' ? 'itin-t' : ''}"><thead><tr>${cols.map((c) => `<th class="${c.admin ? 'adm' : ''} ${c.right ? 'right' : ''}">${esc(c.label)}</th>`).join('')}<th></th></tr></thead>
      <tbody>${foldHtml()}${cfg.rows.length || !cfg.emptyText ? cfg.rows.map(rowHtml).join('') : `<tr><td colspan="${colspan}" class="muted">${esc(cfg.emptyText)}</td></tr>`}${addRow()}</tbody></table></div>`;
    if (cfg.picked) host.querySelectorAll('tr[data-id] input[data-live=paid]').forEach((cb) => { cb.checked = cfg.picked.has(String(cb.closest('tr').dataset.id)); });
    if (adding) { const f = host.querySelector('[data-add] [data-f]'); const first = host.querySelector('[data-add] input[type=text]'); (first || f)?.focus(); }
  };
  const read = (tr) => { const o = {}; tr.querySelectorAll('[data-f]').forEach((el) => { o[el.dataset.f] = el.type === 'checkbox' ? el.checked : el.value; }); return o; };
  const allRows = () => [...cfg.rows, ...(cfg.folds || []).flatMap((f) => f.rows || [])];
  const doSave = async (fn, okMsg) => { try { await fn(); toast(okMsg); await cfg.reload(); } catch (x) { if (!x.cancelled) toast(x.message, true); } };
  host.onclick = async (e) => {
    const b = e.target.closest('[data-a]'); if (!b) return;
    const a = b.dataset.a; const tr = b.closest('tr'); const id = tr?.dataset.id ? Number(tr.dataset.id) : null;
    if (a === 'add') { adding = true; editId = null; draw(); }
    else if (a === 'cancel') { adding = false; editId = null; draw(); }
    else if (a === 'edit') { editId = id; adding = false; draw(); host.querySelector(`tr[data-id="${id}"] ${b.classList.contains('clamp2') ? '[data-f=note]' : 'input[type=text]'}`)?.focus(); }
    else if (a === 'create') {
      let made = null;
      await doSave(async () => { made = await withFolderConfirm((x) => api('POST', `/track/${cfg.ent}`, { ...cfg.fixed, ...read(tr), ...x }), 'confirm_folder'); }, 'Added');
      if (made && made.new_folder) askPersonal(made.new_folder);
    } else if (a === 'mc-note') {   // the whole tracker note: read it and keep writing, then Save
      const r = allRows().find((x) => String(x.id) === String(id)); if (!r) return;
      modal(`Notes · ${r.folder_name || r.name || ''} (Folder # ${r.folder_no})`, `<div class="small muted" style="margin-bottom:6px">Tracker note of this application (not the notes inside the folder).</div>
        <textarea name="note" style="min-height:260px">${esc(r.note || '')}</textarea>`, { wide: true, submitText: 'Save',
        onSubmit: async (f, close) => { await api('PUT', `/track/${cfg.ent}/${id}`, { note: f.note.value }); close(); toast('Saved'); await cfg.reload(); },
        onOpen: (f) => setTimeout(() => { const ta = f.note; ta.focus(); ta.setSelectionRange(ta.value.length, ta.value.length); ta.scrollTop = ta.scrollHeight; }, 40) });
    }
    else if (a === 'notes') { if (id) notesPop(cfg.ent, id, cfg.reload); }
    else if (a === 'save') await doSave(() => api('PUT', `/track/${cfg.ent}/${id}`, read(tr)), 'Saved');
    else if (a === 'del') { if (await confirmBox('Delete', 'Delete this line?')) await doSave(() => api('DELETE', `/track/${cfg.ent}/${id}`), 'Deleted'); }
    else if (a === 'fold') cfg.onFold?.(Number(b.dataset.y));
    else if (a === 'itin-cancel') {            // reason box (required) opens in the Note cell
      const cell = tr.children[cols.length - 1]; cell.dataset.orig = cell.innerHTML;
      cell.innerHTML = '<input type="text" data-cr placeholder="Reason for cancel (required)" style="width:210px;border-color:#c9606a;padding:3px 6px;font-size:12.5px"> <button class="link" data-a="itin-cancel-save">Save</button> · <button class="link" data-a="itin-cancel-esc">Esc</button>';
      cell.querySelector('[data-cr]').focus();
    } else if (a === 'itin-resent') {          // date (today) + optional reason open in the Note cell
      const cell = tr.children[cols.length - 1]; cell.dataset.orig = cell.innerHTML;
      cell.innerHTML = `<input type="text" data-rd data-date value="${esc(fmtDate(todayISO()))}" style="width:88px;padding:3px 6px;font-size:12.5px"> <input type="text" data-rr placeholder="Reason (optional)" style="width:150px;padding:3px 6px;font-size:12.5px"> <button class="link" data-a="itin-resent-save">Save</button> · <button class="link" data-a="itin-cancel-esc">Esc</button>`;
      cell.querySelector('[data-rr]').focus();
    } else if (a === 'itin-resent-save') {
      await doSave(() => api('POST', `/track/itin/${id}/resent`, { date: tr.querySelector('[data-rd]').value, reason: tr.querySelector('[data-rr]').value.trim() }), 'Marked as resent');
    } else if (a === 'itin-unresent') { if (await confirmBox('Undo resent', 'Take the Resent mark off this ITIN? The "Resent …" note is removed too.', 'Undo')) await doSave(() => api('POST', `/track/itin/${id}/unresent`), 'Resent removed'); }
    else if (a === 'itin-cancel-esc') draw();
    else if (a === 'itin-cancel-save') {
      const inp = tr.querySelector('[data-cr]'); const reason = inp.value.trim();
      if (!reason) { toast('Write the reason for the cancel', true); inp.focus(); return; }
      await doSave(() => api('POST', `/track/itin/${id}/cancel`, { reason }), 'Cancelled');
    } else if (a === 'itin-uncancel') { if (await confirmBox('Undo cancel', 'Take the cancel off this ITIN? The "Cancelled: …" note is removed too and the line goes back to blank.', 'Undo')) await doSave(() => api('POST', `/track/itin/${id}/uncancel`), 'Cancel removed'); }
    else if (a === 'deliv') {
      const r = allRows().find((x) => String(x.id) === String(id)); if (!r) return;
      try { await api('PUT', `/track/${cfg.ent}/${id}`, { delivered: !r.delivered }); r.delivered = !r.delivered; draw(); } catch (x) { toast(x.message, true); }
    }
  };
  // ----- Medicare lines: double-click a cell to change it (Status = dropdown, ticks = live) -----
  let navTimer = null;
  host.addEventListener('click', (e) => {
    const link = e.target.closest('.ie a[href^="#/medicare/folder"]'); if (!link) return;
    e.preventDefault(); clearTimeout(navTimer); navTimer = setTimeout(() => { location.hash = link.getAttribute('href'); }, 280);   // a double-click edits instead of opening
  });
  host.addEventListener('dblclick', (e) => {
    const sp = e.target.closest('[data-ie]'); if (!sp || !(cfg.inline || cfg.ent === 'trust')) return;
    clearTimeout(navTimer);
    const tr = sp.closest('tr[data-id]'); if (!tr) return;
    const k = sp.dataset.ie; const id = Number(tr.dataset.id); const r = allRows().find((x) => String(x.id) === String(id)); if (!r) return;
    const def = cols.flatMap((c) => c.cells).find((c) => c.k === k); if (!def) return;
    const isSel = def.ie === 'dblsel' || def.ie === 'admindblsel';
    const el = document.createElement(isSel ? 'select' : 'input');
    if (isSel) el.innerHTML = optHtml(def.src, r[k]);
    else { el.type = 'text'; el.value = def.type === 'date' ? fmtDate(r[k]) : r[k] ?? ''; if (def.type === 'date') el.setAttribute('data-date', ''); }
    el.className = 'cell-ed'; el.style.width = Math.max(isSel ? 110 : 70, (def.w || 90)) + 'px';
    sp.replaceWith(el); el.focus(); if (!isSel) el.select();
    let done = false;
    const finish = async (save) => {
      if (done) return; done = true;
      const val = el.value;
      if (!save || String(val).trim() === String(def.type === 'date' ? fmtDate(r[k]) : r[k] ?? '').trim()) { draw(); return; }
      const body = { [k]: val };
      if (k === 'folder_no') {
        body.name = r.folder_name || r.name;
        if (!(await confirmBox('Move this line', `Move this application from Folder # ${r.folder_no} to Folder # ${String(val).trim().toUpperCase()}?`, 'Move'))) { draw(); return; }
      }
      try { await withFolderConfirm((x) => api('PUT', `/track/${cfg.ent}/${id}`, { ...body, ...x }), 'confirm_folder'); toast('Saved'); await cfg.reload(); } catch (x) { if (!x.cancelled) toast(x.message, true); draw(); }
    };
    if (isSel) el.addEventListener('change', () => finish(true));
    el.addEventListener('blur', () => finish(true));
    el.addEventListener('keydown', (ev) => { if (ev.key === 'Enter') { ev.preventDefault(); finish(true); } if (ev.key === 'Escape') { ev.stopPropagation(); finish(false); } });
  });
  host.onchange = async (e) => {
    const sel = e.target.closest('[data-ie-sel]'); if (sel) {
      const id = Number(sel.closest('tr').dataset.id);
      try { await api('PUT', `/track/${cfg.ent}/${id}`, { [sel.dataset.ieSel]: sel.value }); toast('Saved'); await cfg.reload(); } catch (x) { toast(x.message, true); }
      return;
    }
    const el = e.target.closest('[data-live]'); if (el) {
      const id = Number(el.closest('tr').dataset.id);
      if (cfg.onPick && el.dataset.live === 'paid') { cfg.onPick(String(id), el.checked); return; }   // Commission page: tick many, then Save
      if (cfg.ent === 'mc' && el.dataset.live === 'paid' && el.checked) {
        if (!(await confirmBox('Mark as paid', 'Mark the commission of this line as PAID? This cannot be undone.', 'Mark paid'))) { el.checked = false; return; }
        try { await api('PUT', `/track/mc/${id}`, { paid: true }); toast('Paid'); await cfg.reload(); } catch (x) { el.checked = false; toast(x.message, true); }
        return;
      }
      try { await api('PUT', `/track/${cfg.ent}/${id}`, { [el.dataset.live]: el.checked }); toast('Saved'); const r = allRows().find((x) => String(x.id) === String(id)); if (r) r[el.dataset.live] = el.checked; if (cfg.ent === 'trust' && el.dataset.live === 'peter') draw(); }
      catch (x) { el.checked = !el.checked; toast(x.message, true); }
      return;
    }
    // Folder # typed: fill the name when that folder already exists
    const f = e.target.closest('[data-f=folder_no]');
    if (f && cfg.ent === 'mc') {
      const tr = f.closest('tr'); const nm = tr.querySelector('[data-f=name]');
      if (!nm) return;
      // Folder # that exists = that client (name comes in); a new Folder # = a new client (type the name); empty = next number
      if (!f.value.trim()) { if (nm.readOnly) nm.value = ''; nm.readOnly = false; nm.classList.remove('locked'); nm.title = 'New client: type the name (empty Folder # = the next number)'; return; }
      try {
        const r = await GET('/mc/lookup/' + encodeURIComponent(f.value.trim()));
        if (r.name) { nm.value = r.name; nm.readOnly = true; nm.classList.add('locked'); nm.title = `Folder # ${r.folder_no} is ${r.name} (${r.apps} app(s)). To change the name: open the folder > Move to Edit`; }
        else { if (nm.readOnly) nm.value = ''; nm.readOnly = false; nm.classList.remove('locked'); nm.title = 'New folder: type the name'; nm.focus(); }
      } catch {}
    }
  };
  host.onkeydown = (e) => {
    if (e.key === 'Enter' && e.target.matches('[data-rr], [data-rd]')) { e.preventDefault(); e.target.closest('tr').querySelector('[data-a=itin-resent-save]')?.click(); return; }
    if (e.key === 'Enter' && e.target.matches('[data-cr]')) { e.preventDefault(); e.target.closest('tr').querySelector('[data-a=itin-cancel-save]')?.click(); return; }
    if (e.key === 'Enter' && e.target.matches('input[type=text]')) { e.preventDefault(); const tr = e.target.closest('tr'); tr.querySelector('[data-a=create],[data-a=save]')?.click(); }
    if (e.key === 'Escape') { adding = false; editId = null; draw(); }
  };
  draw();
}

const css = () => { if (document.getElementById('trackCss')) return; const s = document.createElement('style'); s.id = 'trackCss'; s.textContent = `
  .page.trk table.t th,.page.trk table.t td{font-size:13px;padding:6px 7px;white-space:nowrap}
  .page.trk table.t td select,.page.trk table.t td input[type=text]{height:auto;margin:1px 0}
  .page.trk th.adm,.page.trk td.adm{background:#f6f3ff} .page.trk table.t tr.hv td.nowrap button{opacity:0} .page.trk table.t tr.hv:hover td.nowrap button{opacity:1}
  .comm-card table.t{table-layout:fixed;width:100%} .comm-card table.t td{overflow:hidden;text-overflow:ellipsis}
  .comm-card table.t th:nth-child(1){width:72px} .comm-card table.t th:nth-child(2){width:78px} .comm-card table.t th:nth-child(3){width:190px}
  .comm-card table.t th:nth-child(5){width:78px} .comm-card table.t th:nth-child(6){width:150px} .comm-card table.t th:nth-child(7),.comm-card table.t th:nth-child(8){width:48px}
  .comm-card table.t th:nth-child(9){width:72px} .comm-card table.t th:nth-child(10){width:48px} .comm-card table.t th:nth-child(11){width:150px} .comm-card table.t th:nth-child(12){width:44px}
  .comm-bar{position:sticky;top:0;z-index:5;display:flex;gap:10px;align-items:center;background:#eef6ee;border:1px solid #b9d8b9;padding:6px 12px;margin:0 0 12px;font-size:14px}
  .page.trk .trk-note{background:#fff8d6;border:1px solid #e6d98a;padding:5px 10px;font-size:12.5px;margin-top:10px}`; document.head.appendChild(s); };
const wideOn = (host) => { css(); host.closest('.page')?.classList.add('trk'); };

// admin-only columns get a tint
const tint = () => {};

// ---------- recent-lists (home page of each tab) ----------
async function recentCard(host, { title, sub, ent, cols, viewAll, query = '', extraHead = '', canEdit, fixed, emptyText, inline }) {
  host.innerHTML = `<div class="card"><div class="card-head"><h2>${esc(title)} <span class="muted small" style="font-weight:400">${esc(sub)}</span></h2><div class="btnrow">${extraHead}<a class="btn small" href="${viewAll}">View All</a></div></div><div data-g></div></div>`;
  const g = host.querySelector('[data-g]');
  const load = async () => {
    const d = await GET(`/track/${ent}?${query}`);
    grid(g, { ent, cols, rows: d.rows, reload: load, canEdit, fixed, emptyText, inline }); tint(g);
  };
  await load();
}

// Admin: Eff date passed + Active + not Paid, per agent, oldest Eff first.
// Tick Paid on as many lines as needed (or "Tick all" for one agent), then "Save paid" marks them all at once.
export async function commissionPage(page) {
  wideOn(page);
  const d = await GET('/mc-commission');
  const by = new Map();
  for (const r of d.rows) { const k = r.agent || '(no agent)'; (by.get(k) || by.set(k, []).get(k)).push(r); }
  const sum = (rs) => rs.reduce((a, r) => a + (Number(r.comm) || 0), 0);
  const groups = [...by.entries()].sort((a, b) => sum(b[1]) - sum(a[1]));
  const picked = new Set();
  page.innerHTML = `<div class="page-head"><div><h1>Commission to be paid</h1><div class="sub">Eff date passed · status Active · not Paid yet. Tick Paid on the lines you pay, then press <b>Save paid</b>. (${rules().mc_paid_before ? `Eff before ${fmtDate(rules().mc_paid_before)} = paid; ` : ''}${esc(rules().no_comm_agents.join(', ') || 'nobody')}: own apps have no commission - see Settings &gt; Rules.)</div></div><div class="btnrow"><a class="btn" href="#/medicare">← Medicare</a></div></div>
    ${groups.length ? `<div class="comm-total">Total to pay: <b>${usd(sum(d.rows))}</b> · ${d.rows.length} line${d.rows.length === 1 ? '' : 's'}${groups.length > 1 ? ' · ' + groups.map(([a, rs], i) => `<a href="#" data-go="${i}">${esc(firstName(a) || a)} ${usd(sum(rs))}</a>`).join(' · ') : ''}</div>
      <div class="comm-bar" data-bar><span data-picked>Nothing ticked</span><button class="btn small green" data-save disabled>Save paid</button><button class="btn small" data-clear disabled>Clear</button></div>` : '<div class="empty">Nothing to pay right now.</div>'}
    ${groups.map(([a], i) => `<div class="card comm-card" id="ag${i}"><div class="card-head"><h2>${esc(firstName(a) || a)}: <span data-sum="${i}"></span> <button class="link small" data-all="${i}" style="font-weight:400;margin-left:8px">Tick all</button></h2><span class="muted small">${esc(a)}</span></div><div data-g="${i}"></div></div>`).join('')}`;
  const cols = C.mc().filter((c) => c.label !== 'Agent');
  const rowsById = new Map(d.rows.map((r) => [String(r.id), r]));
  const grids = [];
  const bar = () => {
    const el = page.querySelector('[data-picked]'); if (!el) return;
    const rs = [...picked].map((id) => rowsById.get(id)).filter(Boolean);
    el.innerHTML = rs.length ? `Ticked: <b>${rs.length}</b> line${rs.length === 1 ? '' : 's'} · <b>${usd(sum(rs))}</b>` : 'Nothing ticked';
    page.querySelector('[data-save]').disabled = !rs.length; page.querySelector('[data-clear]').disabled = !rs.length;
  };
  const redraw = () => grids.forEach((g) => g());
  const onPick = (id, on) => { if (on) picked.add(id); else picked.delete(id); bar(); };
  groups.forEach(([a, rs], i) => {
    page.querySelector(`[data-sum="${i}"]`).textContent = `${usd(sum(rs))} (${rs.length})`;
    rs.sort((x, y) => String(x.eff_date).localeCompare(String(y.eff_date)) || x.id - y.id);
    const host = page.querySelector(`[data-g="${i}"]`);
    const cfg = { ent: 'mc', cols, rows: rs, inline: true, showAdd: false, picked, onPick, reload: () => commissionPage(page) };
    grid(host, cfg);
    grids.push(() => host.querySelectorAll('tr[data-id] input[data-live=paid]').forEach((cb) => { cb.checked = picked.has(String(cb.closest('tr').dataset.id)); }));
  });
  page.querySelectorAll('[data-go]').forEach((t) => { t.onclick = (e) => { e.preventDefault(); page.querySelector('#ag' + t.dataset.go)?.scrollIntoView({ behavior: 'smooth' }); }; });
  page.querySelectorAll('[data-all]').forEach((b) => { b.onclick = () => {
    const rs = groups[Number(b.dataset.all)][1]; const all = rs.every((r) => picked.has(String(r.id)));
    rs.forEach((r) => (all ? picked.delete(String(r.id)) : picked.add(String(r.id)))); b.textContent = all ? 'Tick all' : 'Untick all'; redraw(); bar();
  }; });
  const clr = page.querySelector('[data-clear]'); if (clr) clr.onclick = () => { picked.clear(); page.querySelectorAll('[data-all]').forEach((b) => { b.textContent = 'Tick all'; }); redraw(); bar(); };
  const sv = page.querySelector('[data-save]'); if (sv) sv.onclick = async () => {
    const rs = [...picked].map((id) => rowsById.get(id)).filter(Boolean); if (!rs.length) return;
    const per = new Map(); for (const r of rs) { const k = firstName(r.agent) || '(no agent)'; per.set(k, (per.get(k) || 0) + (Number(r.comm) || 0)); }
    const msg = `Mark ${rs.length} line${rs.length === 1 ? '' : 's'} as PAID (${usd(sum(rs))}: ${[...per].map(([k, v]) => `${k} ${usd(v)}`).join(', ')})? This cannot be undone.`;
    if (!(await confirmBox('Save paid', msg, 'Save paid'))) return;
    sv.disabled = true;
    try { const r = await api('POST', '/mc-commission/pay', { ids: rs.map((x) => Number(x.id)) }); toast(`${r.n} line${r.n === 1 ? '' : 's'} marked paid`); await commissionPage(page); }
    catch (x) { toast(x.message, true); sv.disabled = false; }
  };
}

export async function medicarePage(page) {
  wideOn(page);
  const st = { q: '', carrier: '', agent: '', status: '' };
  page.innerHTML = `<div class="page-head"><h1>Medicare</h1><div class="btnrow">${isAdmin() ? '<a class="btn green" href="#/medicare/commission">Commission to be paid</a>' : ''}<a class="btn primary" href="#/medicare/new">+ Add Medicare Client</a></div></div>
    <div class="btnrow" style="margin-bottom:12px;align-items:center" data-filters>
      <input type="search" data-q placeholder="Search name, Folder #, Medicare #, DOB, phone" style="width:260px"><button type="button" class="btn small m-ftog" data-ftog>Filter ▾</button>
      <select data-carrier style="width:auto"><option value="">All carriers</option>${opts(listVals('medicare_carrier'), '', { blank: false })}</select>
      <select data-agent style="width:auto"><option value="">All agents</option>${opts(agentList(), '', { blank: false })}</select>
      <select data-status style="width:auto"><option value="">All status</option>${opts(listVals('mc_status'), '', { blank: false })}</select></div>
    <div data-c></div>
    <div class="trk-note"><b>+ Add Medicare Client</b> = client info. <b>Click to add a new line</b> adds an application. Everybody can change every field except <b>Paid</b> and <b>Agent</b> (Admin only): Status is a dropdown; <b>double-click</b> Carrier, Comm $, Folder #, Date, Name, Plan, Eff or Note to change it (Enter saves, Esc cancels).</div>`;
  const box = page.querySelector('[data-c]');
  let seq = 0;
  const draw = async () => {
    const my = ++seq;
    if (!(st.q || st.carrier || st.agent || st.status)) {
      await recentCard(box, { title: 'Tracker', sub: '· latest 15 applications', ent: 'mc', cols: C.mc(), viewAll: '#/medicare/all', inline: true });
      return;
    }
    box.innerHTML = `<div class="card"><div class="card-head"><h2>Results <span class="muted small" style="font-weight:400" data-n></span></h2><div class="btnrow"><button class="btn small" data-clear>Clear</button></div></div><div data-g></div></div>`;
    const g = box.querySelector('[data-g]');
    const load = async () => {
      const d = await GET(`/track/mc?mode=all&q=${encodeURIComponent(st.q)}&carrier=${encodeURIComponent(st.carrier)}&agent=${encodeURIComponent(st.agent)}&status=${encodeURIComponent(st.status)}`);
      if (my !== seq) return;
      box.querySelector('[data-n]').textContent = `· ${d.rows.length} application${d.rows.length === 1 ? '' : 's'} · all years`;
      grid(g, { ent: 'mc', cols: C.mc(), rows: d.rows, reload: load, inline: true, showAdd: false, emptyText: 'Nothing found.' });
    };
    await load();
  };
  let tm;
  page.addEventListener('input', (e) => { if (e.target.matches('[data-q]')) { clearTimeout(tm); tm = setTimeout(() => { st.q = e.target.value.trim(); draw(); }, 350); } });
  page.addEventListener('change', (e) => { for (const k of ['carrier', 'agent', 'status']) if (e.target.matches(`[data-${k}]`)) { st[k] = e.target.value; draw(); } });
  page.addEventListener('click', (e) => {
    if (e.target.closest('[data-ftog]')) { page.querySelector('[data-filters]').classList.toggle('fopen'); return; }   // v82 phone
    if (!e.target.closest('[data-clear]')) return;
    st.q = st.carrier = st.agent = st.status = '';
    page.querySelector('[data-q]').value = ''; for (const k of ['carrier', 'agent', 'status']) page.querySelector(`[data-${k}]`).value = '';
    draw();
  });
  await draw();
}

export async function trustPage(page) {
  wideOn(page);
  page.innerHTML = `<div class="page-head"><h1>Trust &amp; ITIN</h1></div>
    <div class="btnrow" style="margin-bottom:10px;align-items:center"><input type="search" data-q placeholder="Search Trust, ITIN, Trackings: name, #, tracking, note…" style="width:340px"></div>
    <div data-t></div><div data-i></div><div data-k></div>
    ${isAdmin() ? '<div class="trk-note">Purple columns are admin only. Attorney fee due is automatic: Single $350, Joint / Separate $450.</div>' : ''}`;
  const T = page.querySelector('[data-t]'), I = page.querySelector('[data-i]'), K = page.querySelector('[data-k]');
  let q = ''; let seq = 0;
  // search: every year, the 3 lists that match (a list with nothing is left out)
  const found = async (host, title, ent, cols, canEdit, my) => {
    const d = await GET(`/track/${ent}?mode=all&q=${encodeURIComponent(q)}`); if (my !== seq) return 0;
    if (!d.rows.length) { host.innerHTML = ''; return 0; }
    host.innerHTML = `<div class="card"><div class="card-head"><h2>${esc(title)} <span class="muted small" style="font-weight:400">· ${d.rows.length} found · all years</span></h2></div><div data-g></div></div>`;
    const reload = () => found(host, title, ent, cols, canEdit, seq);
    grid(host.querySelector('[data-g]'), { ent, cols, rows: d.rows, reload, canEdit, showAdd: false, emptyText: 'Nothing found.' });
    return d.rows.length;
  };
  const draw = async () => {
    const my = ++seq;
    if (!q) {
      await recentCard(T, { title: 'Living Trust', sub: `· ${new Date().getFullYear()}`, ent: 'trust', cols: C.trust(), viewAll: '#/trust/all/trust', canEdit: () => isAdmin() });
      await recentCard(I, { title: 'ITIN', sub: '· latest 10', ent: 'itin', cols: C.itin(), viewAll: '#/trust/all/itin' });
      await recentCard(K, { title: 'Other important Trackings', sub: '· latest 5', ent: 'trk', cols: C.trk(), viewAll: '#/trust/all/trk' });
      return;
    }
    const n = (await Promise.all([found(T, 'Living Trust', 'trust', C.trust(), () => isAdmin(), my), found(I, 'ITIN', 'itin', C.itin(), undefined, my), found(K, 'Other important Trackings', 'trk', C.trk(), undefined, my)])).reduce((a, x) => a + x, 0);
    if (my === seq && !n) T.innerHTML = `<div class="empty">Nothing found for "${esc(q)}".</div>`;
  };
  let tm; page.querySelector('[data-q]').oninput = (e) => { clearTimeout(tm); tm = setTimeout(() => { q = e.target.value.trim(); draw(); }, 350); };
  await draw();
}

export async function lifePage(page) {
  wideOn(page);
  const st = { cls: '', agent: '', q: '' };
  page.innerHTML = `<div class="page-head"><h1>Life &amp; IRA</h1><div class="btnrow"><a class="btn small" href="#/life/all">View All</a></div></div>
    <div class="btnrow" style="margin-bottom:10px;align-items:center"><input type="search" data-q placeholder="Search: client, policy no., carrier, note…" style="width:300px"><span data-filters style="display:contents"></span><span class="muted small" data-n></span></div><div data-g></div>`;
  const drawF = () => {
    page.querySelector('[data-filters]').innerHTML = `<div class="tabs plain">${[['', 'All'], ['Life', 'Life'], ['IRA', 'IRA']].map(([v, l]) => `<button data-cls="${v}" class="${st.cls === v ? 'on' : ''}">${l}</button>`).join('')}</div>
      <select data-agent style="width:auto"><option value="">All agents</option>${opts(agentList(), st.agent, { blank: false })}</select>`;
  };
  let seq = 0;
  const load = async () => {
    const my = ++seq;
    drawF();
    const d = await GET(`/track/la?${st.q ? 'mode=all&' : ''}q=${encodeURIComponent(st.q)}&cls=${encodeURIComponent(st.cls)}&agent=${encodeURIComponent(st.agent)}`);
    if (my !== seq) return;
    page.querySelector('[data-n]').textContent = st.q ? `· ${d.rows.length} found · all years` : '';
    grid(page.querySelector('[data-g]'), { ent: 'la', cols: C.la(), rows: d.rows, reload: load, showAdd: !st.q, emptyText: st.q ? 'Nothing found.' : 'Nothing yet this year.' }); tint(page.querySelector('[data-g]'));
  };
  page.onclick = (e) => { const b = e.target.closest('[data-cls]'); if (b) { st.cls = b.dataset.cls; load(); } };
  page.onchange = (e) => { if (e.target.matches('[data-agent]')) { st.agent = e.target.value; load(); } };
  let tm; page.querySelector('[data-q]').oninput = (e) => { clearTimeout(tm); tm = setTimeout(() => { st.q = e.target.value.trim(); load(); }, 350); };
  await load();
}

// ---------- View All (years before 2025 are folded, 50 lines per page) ----------
export async function viewAll(page, ent) {
  wideOn(page);
  const meta = {
    mc: { title: 'Medicare Tracker · All', cols: C.mc(), back: '#/medicare', filters: ['q', 'carrier', 'agent', 'status'], inline: true },
    trk: { title: 'Other important Trackings · All', cols: C.trk(), back: '#/trust', filters: ['q'], all: true },
    trust: { title: 'Living Trust · All', cols: C.trust(), back: '#/trust', filters: ['q'], canEdit: () => isAdmin() },
    itin: { title: 'ITIN · All', cols: C.itin(), back: '#/trust', filters: ['q'] },
    la: { title: 'Life & IRA · All', cols: C.la(), back: '#/life', filters: ['cls', 'agent'] },
  }[ent];
  if (!meta) { page.innerHTML = '<div class="empty"><h2>Page not found</h2></div>'; return; }
  const st = { q: '', carrier: '', agent: '', status: '', cls: '', page: 1, open: {} };
  page.innerHTML = `<div class="page-head"><div><h1>${meta.title}</h1><div class="sub muted">${meta.all ? 'Everything · oldest first.' : 'This year · oldest first · earlier years are folded (click + to open).'}</div></div><div class="btnrow"><a class="btn" href="${meta.back}">← Back</a></div></div>
    <div class="btnrow" style="margin-bottom:10px;align-items:center" data-filters></div><div data-g></div>`;
  const drawF = () => {
    const f = meta.filters; let h = '';
    if (f.includes('q')) h += `<input type="search" data-q placeholder="Search" value="${esc(st.q)}" style="width:210px">`;
    if (f.includes('carrier')) h += `<select data-carrier style="width:auto"><option value="">All carriers</option>${opts(listVals('medicare_carrier'), st.carrier, { blank: false })}</select>`;
    if (f.includes('agent')) h += `<select data-agent style="width:auto"><option value="">All agents</option>${opts(agentList(), st.agent, { blank: false })}</select>`;
    if (f.includes('status')) h += `<select data-status style="width:auto"><option value="">All status</option>${opts(listVals('mc_status'), st.status, { blank: false })}</select>`;
    if (f.includes('cls')) h += `<div class="tabs plain">${[['', 'All'], ['Life', 'Life'], ['IRA', 'IRA']].map(([v, l]) => `<button data-cls="${v}" class="${st.cls === v ? 'on' : ''}">${l}</button>`).join('')}</div>`;
    const el = page.querySelector('[data-filters]');
    if (!el.dataset.done || true) { const hadFocus = document.activeElement?.matches?.('[data-q]'); el.innerHTML = h; if (hadFocus) { const i = el.querySelector('[data-q]'); i.focus(); i.setSelectionRange(i.value.length, i.value.length); } }
  };
  const qs = () => `mode=all&q=${encodeURIComponent(st.q)}&carrier=${encodeURIComponent(st.carrier)}&agent=${encodeURIComponent(st.agent)}&status=${encodeURIComponent(st.status)}&cls=${encodeURIComponent(st.cls)}`;
  const load = async () => {
    const d = await GET(`/track/${ent}?${qs()}`);
    const folds = await Promise.all((d.folds || []).map(async (f) => ({ ...f, open: !!st.open[f.year], rows: st.open[f.year] ? (await GET(`/track/${ent}?${qs()}&year=${f.year}`)).rows : null })));
    grid(page.querySelector('[data-g]'), { ent, cols: meta.cols, rows: d.rows, folds, reload: load, canEdit: meta.canEdit, inline: meta.inline, showAdd: !st.q,
      onFold: (y) => { st.open[y] = !st.open[y]; load(); }, emptyText: 'Nothing found.' });
    tint(page.querySelector('[data-g]'));
  };
  let tm;
  page.addEventListener('input', (e) => { if (e.target.matches('[data-q]')) { clearTimeout(tm); tm = setTimeout(() => { st.q = e.target.value.trim(); st.page = 1; load(); }, 350); } });
  page.addEventListener('change', (e) => { for (const k of ['carrier', 'agent', 'status']) if (e.target.matches(`[data-${k}]`)) { st[k] = e.target.value; st.page = 1; load(); } });
  page.addEventListener('click', (e) => {
    const c = e.target.closest('[data-cls]'); if (c) { st.cls = c.dataset.cls; st.page = 1; drawF(); load(); }
    const p = e.target.closest('[data-pg]'); if (p) { st.page += Number(p.dataset.pg); load(); window.scrollTo(0, 0); }
  });
  drawF(); await load();
}

// ---------- Folder # page ----------
export async function folderPage(page, no) {
  wideOn(page);
  const d = await GET('/mc/folder/' + encodeURIComponent(no));
  const f = d.folder;
  const row = (l, v) => (v ? `<dt>${l}</dt><dd>${esc(v)}</dd>` : `<dt>${l}</dt><dd class="faint">—</dd>`);
  const addr = [f.address, [f.city, f.state].filter(Boolean).join(', '), f.zip].filter(Boolean).join(' ');
  const formats = listVals('note_format').filter((x) => x.scope === 'Both' || x.scope === 'Medicare' || !x.scope);
  page.innerHTML = `
    <div class="client-head"><div><h1>${esc(f.name)}</h1><div class="client-meta"><span class="badge b-med">Medicare</span>${f.legacy_db ? ' <span class="badge b-gray" title="From the old database">Old database</span>' : ''}${f.client_no ? ` &nbsp; <span class="muted">OBM Client #</span> <a href="#/clients">${esc(f.client_no)}</a>` : ''}</div></div>
      <div class="casebox"><div class="lbl">Folder #</div><div class="val">${f.folder_no}</div></div></div>
    <div class="btnrow" style="margin:10px 0 16px"><a class="btn small green" href="#/medicare/folder/${f.folder_no}${f.folder_sfx || ''}/edit">Move to Edit</a><a class="btn small" href="#/medicare">← Tracker</a>${isAdmin() ? '<button class="btn small danger" data-del>Delete Folder</button>' : ''}</div>
    <div class="mcdet mg3">
      <div class="card"><h2>Details</h2><dl class="dl">${row('Phone', f.phone)}${row('DOB', fmtDate(f.dob))}${row('Medicare #', f.medicare_no)}${row('Address', addr)}${row('Email', f.email)}${row('Medi-Cal', f.medi_cal ? 'Yes' : 'No')}</dl></div>
      <div class="card"><h2>Member IDs</h2><div class="table-wrap" data-mid></div></div>
      <div class="card mc-apps"><h2>Applications <span class="muted small" style="font-weight:400">· ${d.apps.length}</span></h2><div data-apps></div>
        <div class="trk-note">Same Folder # = same person: add the new application here or in the Tracker. Status, AGA, HRA, comm and notes are in the Tracker.</div></div></div>

    <div class="card"><div class="card-head"><h2>Notes</h2></div>
      <form class="addnote" data-nf style="margin-bottom:12px"><textarea name="body" placeholder="Write a note for Folder # ${f.folder_no}…" style="min-height:90px;width:100%"></textarea>
        <div class="opts" style="margin-top:6px;display:flex;gap:8px;align-items:center"><select data-fmt style="max-width:260px"><option value="">Note format…</option>${formats.map((x, i) => `<option value="${i}">${esc(x.value)}</option>`).join('')}</select><button class="btn small primary">Add Note</button></div></form>
      <div data-notes></div></div>`;
  const reload = () => folderPage(page, no);
  grid(page.querySelector('[data-apps]'), { ent: 'mc', cols: C.mc(false).filter((c) => c.label !== 'Status'), rows: d.apps, inline: true, reload, fixed: { folder_no: f.folder_no, name: f.name }, dateKey: 'app_date' });
  // notes: 2025+ flat, older years folded (click to open), oldest first
  const openY = {};
  // payment info is marked like on the OBM client page
  const payHtml = (text) => { const rs = findPayment(text || ''); if (!rs.length) return esc(text); let o = '', i = 0; for (const r of rs) { o += esc(text.slice(i, r.start)) + `<mark class="pay" title="Payment info (${r.kind})">${esc(text.slice(r.start, r.end))}</mark>`; i = r.end; } return o + esc(text.slice(i)); };
  const isPay = (n) => findPayment(n.body || '').length > 0;
  // v57: same layout as the OBM client page: Year (on the first note's row) | Comment | Created On | Added By
  const fmtLong = (ts) => (ts ? new Date(ts).toLocaleDateString('en-US', { timeZone: 'America/Los_Angeles', month: 'short', day: 'numeric', year: 'numeric' }) : '');
  const noteRow = (n, yc = '') => `<tr data-n="${n.id}" class="${isPay(n) ? 'flagged' : ''}${yc ? ' y-first' : ''}"><td class="yc">${yc}</td><td class="note-body" style="white-space:pre-line">${payHtml(n.body)}${isPay(n) ? ' <span class="paytag">payment info</span>' : ''}${n.updated_by ? `<div class="small faint">edited by ${esc(n.updated_by)}</div>` : ''}</td><td class="nowrap">${fmtLong(n.created_at)}</td><td class="nowrap right">${esc(n.created_by || '')}</td>
    <td class="nowrap right small">${canAllNotes() || isMine(n) ? '<button class="link" data-na="edit">Edit</button>' : ''}${canAllNotes() ? ' <button class="link danger" data-na="del">Del</button>' : ''}</td></tr>`;
  const drawNotes = () => {
    const byY = new Map();
    for (const n of d.notes) { const y = yearOf(n.created_at); (byY.get(y) || byY.set(y, []).get(y)).push(n); }
    const cnt = (k) => `<div class="ycnt">${k} note${k > 1 ? 's' : ''}</div>`;
    let html = '';
    for (const y of [...byY.keys()].sort((a, b) => a - b)) {
      const ns = byY.get(y);
      if (y >= 2025) { html += ns.map((n, i) => noteRow(n, i ? '' : `<span class="year-lbl">${y}</span>`)).join(''); continue; }
      const tg = `<button class="ytg" data-na="year" data-y="${y}">${openY[y] ? '−' : '+'} ${y}</button>`;
      const show = openY[y] ? ns : ns.filter(isPay);
      if (!show.length) { html += `<tr class="year-row"><td class="yc">${tg}</td><td colspan="4"><span class="muted">${ns.length} note${ns.length > 1 ? 's' : ''}</span></td></tr>`; continue; }
      html += show.map((n, i) => noteRow(n, i ? '' : tg + (openY[y] ? '' : cnt(ns.length)))).join('');   // v87: an open year shows only the year
    }
    const oldYs = [...byY.keys()].filter((y) => y < 2025); const allOpen = oldYs.length && oldYs.every((y) => openY[y]);
    page.querySelector('[data-notes]').innerHTML = d.notes.length ? `${oldYs.length ? `<div class="notes-tools"><button class="btn small" data-na="all">${allOpen ? 'Hide all previous years (2024 and older)' : 'View all notes'}</button></div>` : ''}<table class="notes-t"><colgroup><col style="width:68px"><col><col style="width:120px"><col style="width:170px"><col style="width:80px"></colgroup><thead><tr><th>Year</th><th>Comment</th><th>Created On</th><th class="right">Added By</th><th></th></tr></thead><tbody>${html}</tbody></table>` : '<div class="muted">No notes yet.</div>';
  };
  drawNotes();
  // Member IDs (like the OBM client page)
  const mui = { add: false, edit: null };
  const carNames = [...new Set([...listVals('medicare_carrier'), ...listVals('obm_carrier')].map((x) => x.value).concat(['Delta Dental']))];
  const midIn = (m = {}) => `<td><input type="text" name="member_id" value="${esc(m.member_id || '')}" placeholder="Member ID" style="width:130px"></td><td><input type="text" name="carrier" list="midCar" value="${esc(m.carrier || '')}" placeholder="Carrier" style="width:120px"></td>`;
  const midBtns = '<td class="nowrap right"><button class="link" data-ma="save">Save</button> · <button class="link" data-ma="cancel">Esc</button></td>';
  const drawMid = () => {
    page.querySelector('[data-mid]').innerHTML = `<datalist id="midCar">${carNames.map((c) => `<option value="${esc(c)}">`).join('')}</datalist><table class="t pol-t mid-t"><thead><tr><th>Member ID</th><th>Carrier</th><th></th></tr></thead><tbody>
      ${d.member_ids.map((m) => (String(mui.edit) === String(m.id) ? `<tr class="addrow" data-m="${m.id}">${midIn(m)}${midBtns}</tr>`
        : `<tr data-m="${m.id}"><td>${esc(m.member_id)}</td><td>${esc(m.carrier || '')}</td><td class="nowrap right"><button class="link" data-ma="edit">Edit</button> <button class="link danger" data-ma="del">Del</button></td></tr>`)).join('')}
      ${mui.add ? `<tr class="addrow" data-m="new">${midIn()}${midBtns}</tr>` : '<tr><td colspan="3"><button class="plusbtn" data-ma="add" title="Add a Member ID">+</button> <span class="muted small">add a Member ID</span></td></tr>'}</tbody></table>`;
  };
  drawMid();
  page.querySelector('[data-mid]').onclick = async (e) => {
    const b = e.target.closest('[data-ma]'); if (!b) return;
    const tr = b.closest('tr'); const id = tr?.dataset.m;
    try {
      if (b.dataset.ma === 'add') { mui.add = true; mui.edit = null; drawMid(); page.querySelector('[data-m=new] [name=member_id]')?.focus(); }
      else if (b.dataset.ma === 'edit') { mui.edit = d.member_ids.find((x) => String(x.id) === id).id; mui.add = false; drawMid(); }
      else if (b.dataset.ma === 'cancel') { mui.add = false; mui.edit = null; drawMid(); }
      else if (b.dataset.ma === 'save') {
        const body = { member_id: tr.querySelector('[name=member_id]').value, carrier: tr.querySelector('[name=carrier]').value };
        if (!body.member_id.trim()) { tr.querySelector('[name=member_id]').focus(); return; }
        if (id === 'new') await api('POST', `/mc/folders/${f.id}/member-ids`, body); else await api('PUT', '/mc/member-ids/' + id, body);
        toast('Saved'); reload();
      } else if (b.dataset.ma === 'del') { if (await confirmBox('Delete Member ID', 'Delete this Member ID?')) { await api('DELETE', '/mc/member-ids/' + id); toast('Deleted'); reload(); } }
    } catch (x) { toast(x.message, true); }
  };
  const nf = page.querySelector('[data-nf]');
  page.querySelector('[data-fmt]').onchange = (e) => { const x = formats[Number(e.target.value)]; e.target.value = ''; if (!x) return; const ta = nf.body; ta.value = (ta.value.trim() ? ta.value.replace(/\s+$/, '') + '\n' : '') + (x.extra || x.value); ta.focus(); };
  nf.onsubmit = async (e) => { e.preventDefault(); if (!nf.body.value.trim()) return; try { await api('POST', `/mc/folders/${f.id}/notes`, { body: nf.body.value }); toast('Note saved'); reload(); } catch (x) { toast(x.message, true); } };
  page.querySelector('[data-notes]').onclick = async (e) => {
    const b = e.target.closest('[data-na]'); if (!b) return;
    if (b.dataset.na === 'year') { openY[b.dataset.y] = !openY[b.dataset.y]; drawNotes(); return; }
    if (b.dataset.na === 'all') { const ys = [...new Set(d.notes.map((n) => yearOf(n.created_at)))].filter((y) => y < 2025); const all = ys.every((y) => openY[y]); for (const y of ys) openY[y] = !all; drawNotes(); return; }
    const n = d.notes.find((x) => String(x.id) === b.closest('tr').dataset.n);
    if (b.dataset.na === 'edit') modal('Edit Note', `<textarea name="body" style="min-height:200px">${esc(n.body)}</textarea>`, { wide: true, onSubmit: async (fm, close) => { await api('PUT', '/mc/notes/' + n.id, { body: fm.body.value }); close(); toast('Saved'); reload(); } });
    else if (await confirmBox('Delete note', 'Delete this note? (It goes to Settings > Trash.)')) { try { await api('DELETE', '/mc/notes/' + n.id); toast('Note deleted'); reload(); } catch (x) { toast(x.message, true); } }
  };
  page.querySelector('[data-del]')?.addEventListener('click', async () => {
    if (await confirmBox('Delete folder', `Delete Folder # ${f.folder_no} (${f.name}) with its applications and notes?`)) { try { await api('DELETE', '/mc/folders/' + f.id); toast('Folder deleted'); location.hash = '#/medicare'; } catch (x) { toast(x.message, true); } }
  });
}

// ---------- Add / Edit Medicare client (folder info) ----------
export async function folderForm(page, no) {
  let f = {};
  if (no) f = (await GET('/mc/folder/' + encodeURIComponent(no))).folder;
  // v79: a NEW client always gets the next Folder # (given when it is saved)
  const next = no ? null : (await GET('/mc/next-no').catch(() => ({ next: '' }))).next;
  const v = (x) => esc(x ?? '');
  const inp = (n, label, extra = '', req = false) => `<label class="f"><span>${label}${req ? ' <span class="req">*</span>' : ''}</span><input type="text" name="${n}" value="${v(extra || f[n])}" ${n === 'dob' ? 'data-date placeholder="MM/DD/YYYY"' : ''} style="${['name', 'address', 'email'].includes(n) ? '' : ''}"></label>`;
  page.innerHTML = `<div class="page-head"><h1>${no ? 'Edit' : 'Add'} Medicare Client</h1></div>
    <form data-f novalidate style="max-width:760px"><div class="error-box hidden"></div>
    <div class="fields">
      ${inp('folder_no', 'Folder #', no ? f.folder_no : String(next || ''), true)}${inp('name', 'Name', '', true)}
      ${inp('dob', 'DOB', f.dob ? fmtDate(f.dob) : '')}${inp('phone', 'Phone')}
      ${inp('medicare_no', 'Medicare #')}${inp('email', 'Email')}
      <label class="f w2"><span>Address</span><input type="text" name="address" value="${v(f.address)}"></label>
      ${inp('city', 'City')}${inp('state', 'State', f.state || 'CA')}${inp('zip', 'Zip')}
      ${inp('client_no', 'OBM Client # (optional)', f.client_no || '')}
      <label class="f" style="align-self:end"><span></span><label class="check"><input type="checkbox" name="medi_cal" ${f.medi_cal ? 'checked' : ''}> Has Medi-Cal</label></label>
    </div>
    <div class="btnrow" style="margin-top:18px"><button class="btn primary">${no ? 'Save' : 'Add Client'}</button><a class="btn" href="${no ? '#/medicare/folder/' + f.folder_no : '#/medicare'}">Cancel</a></div></form>`;
  const form = page.querySelector('[data-f]'); const err = form.querySelector('.error-box');
  const fno = form.querySelector('[name=folder_no]'); const nm = form.querySelector('[name=name]');
  if (no && !isAdmin()) { fno.readOnly = true; fno.title = 'Only an admin can change the Folder #'; fno.classList.add('locked'); }
  fno.insertAdjacentHTML('afterend', '<div class="small" data-fhint style="grid-column:2"></div>');
  const hint = form.querySelector('[data-fhint]');
  // Add: the next number is filled in (Medicare follows the office folders: another free number can be typed, after "Are you sure?").
  // A Folder # that already exists = that client (name filled in, not typed)
  const check = async () => {
    const val = fno.value.trim(); hint.innerHTML = ''; nm.readOnly = false; nm.classList.remove('locked');
    if (!val) return;
    try {
      const r = await GET('/mc/lookup/' + encodeURIComponent(val));
      if (r.name) { nm.value = r.name; nm.readOnly = true; nm.classList.add('locked'); hint.innerHTML = `<span class="b-warn">Folder # ${esc(r.folder_no)} already exists: ${esc(r.name)}.</span> <a href="#/medicare/folder/${esc(r.folder_no)}">Open the folder</a> (add the new application in the Tracker).`; }
      else if (next && val.toUpperCase() !== String(next)) hint.innerHTML = `<span class="muted">New Folder #. The next number is ${esc(next)}.</span>`;
    } catch {}
  };
  if (!no) { fno.addEventListener('change', check); hint.innerHTML = '<span class="muted">Next number - change it if the office folder has another one.</span>'; }
  (no ? fno : nm).focus();
  form.onsubmit = async (e) => {
    e.preventDefault(); err.classList.add('hidden');
    const body = formData(form);
    if (!String(body.folder_no).trim()) { err.textContent = 'Folder # is required'; err.classList.remove('hidden'); return; }
    if (!no && nm.readOnly) { err.textContent = `Folder # ${body.folder_no} already exists. Open the folder instead, or type another Folder #.`; err.classList.remove('hidden'); return; }
    if (no && String(body.folder_no).trim().toUpperCase() !== String(f.folder_no).toUpperCase()
      && !(await confirmBox('Change Folder #', `Change Folder # ${f.folder_no} to ${String(body.folder_no).trim().toUpperCase()}? All applications and notes of this client move with it.`, 'Change'))) return;
    try {
      const r = no ? await api('PUT', '/mc/folders/' + f.id, body) : await withFolderConfirm((x) => api('POST', '/mc/folders', { ...body, ...x }));
      toast('Saved'); location.hash = '#/medicare/folder/' + (r.folder_no || body.folder_no);
    } catch (x) { if (x.cancelled) return; err.textContent = x.message; err.classList.remove('hidden'); }
  };
}
