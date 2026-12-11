// Keep: Licenses & IDs, Subscriptions (admin) and Free notes (everyone).
import { api, GET, esc, toast, modal, confirmBox, formData, fmtDate, isAdmin, todayISO } from './core.js';
import { sheetEditor } from './sheet.js';
import { notesTab, todosTab } from './keepnotes.js';

const usd = (n) => (n === null || n === undefined || n === '' ? '' : '$' + Number(n).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 }));
const days = (iso) => Math.round((Date.parse(iso + 'T12:00:00Z') - Date.parse(todayISO() + 'T12:00:00Z')) / 86400000);

export async function keepPage(host, sub, arg) {
  const admin = isAdmin();
  const sheets = await GET('/sheets');
  if (!sub) sub = admin ? 'licenses' : 'sheet';
  if (!admin && (sub === 'licenses' || sub === 'subs')) sub = 'sheet';
  let sheetId = sub === 'sheet' ? (arg && sheets.some((s) => String(s.id) === String(arg)) ? String(arg) : String(sheets[0]?.id || '')) : null;
  const main = document.getElementById('page'); if (sub === 'sheet') main.classList.add('wide');
  host.innerHTML = `<div class="page-head"><div><h1>Keep</h1></div></div>
    <div class="tabs keep-tabs">${admin ? `<a href="#/keep/licenses" class="${sub === 'licenses' ? 'on' : ''}">Licenses &amp; IDs</a><a href="#/keep/subs" class="${sub === 'subs' ? 'on' : ''}">Subscriptions</a>` : ''}
      <a href="#/keep/notes" class="${sub === 'notes' ? 'on' : ''}">Sticky Note</a><a href="#/keep/todos" class="${sub === 'todos' ? 'on' : ''}">To-Dos</a>
      ${sheets.map((s) => `<a href="#/keep/sheet/${s.id}" data-sheet="${s.id}" class="${String(s.id) === sheetId ? 'on' : ''}" title="Double-click to rename · right-click to delete">${esc(s.name)}</a>`).join('')}
      <button class="keep-plus" id="addSheet" title="Add a Free notes tab">+</button></div>
    <div id="ktab"></div>`;
  const el = host.querySelector('#ktab');
  const tabs = host.querySelector('.keep-tabs');
  tabs.querySelector('#addSheet').onclick = async () => {
    const r = await api('POST', '/sheets', { name: `Notes ${sheets.length + 1}` }); location.hash = `#/keep/sheet/${r.id}`;
  };
  const rename = (id) => {
    const s = sheets.find((x) => String(x.id) === String(id));
    modal('Rename tab', `<div class="fields" style="grid-template-columns:1fr"><label class="f"><span>Name</span><input type="text" name="name" value="${esc(s.name)}"></label></div>`, {
      onSubmit: async (f, close) => { await api('PUT', '/sheets/' + id, { name: f.name.value }); close(); keepPage(host, 'sheet', id); } });
  };
  tabs.addEventListener('dblclick', (e) => { const a = e.target.closest('[data-sheet]'); if (a) { e.preventDefault(); rename(a.dataset.sheet); } });
  tabs.addEventListener('contextmenu', async (e) => {
    const a = e.target.closest('[data-sheet]'); if (!a) return; e.preventDefault();
    const s = sheets.find((x) => String(x.id) === a.dataset.sheet);
    modal(`Tab "${s.name}"`, '<p>Rename this tab, or delete it (it goes to Settings &gt; Trash, an admin can restore it).</p>', {
      submitText: 'Delete tab', danger: true,
      onSubmit: async (f, close) => { await api('DELETE', '/sheets/' + s.id); close(); toast('Tab moved to Trash'); location.hash = '#/keep/sheet'; keepPage(host, 'sheet'); },
      onOpen: (f) => { const b = document.createElement('button'); b.type = 'button'; b.className = 'btn'; b.textContent = 'Rename'; b.onclick = () => { f.closest('.overlay').remove(); rename(s.id); }; f.querySelector('.foot').prepend(b); },
    });
  });
  if (sub === 'notes') await notesTab(el);
  else if (sub === 'todos') await todosTab(el);
  else if (sub === 'licenses') await licensesTab(el);
  else if (sub === 'subs') await subsTab(el);
  else if (sheetId) {
    const s = await GET('/sheets/' + sheetId);
    el.innerHTML = '<div class="sheet-host"></div>';
    sheetEditor(el.querySelector('.sheet-host'), s);
  } else el.innerHTML = '<div class="empty">No tab yet. Press + to add one.</div>';
}

// ---------- hidden values: Show (written in the Audit log) / Copy (clipboard cleared after 30 s) ----------
// Show / Copy asks for your login password every time (written in the Audit log). Wrong password: the box stays open with the error.
function reveal(kind, id, field, what) {
  return new Promise((resolve) => {
    let done = false;
    const m = modal(`Password to ${what}`, `<p class="muted" style="margin-top:0">Type your login password.</p><input type="password" name="pw" autocomplete="current-password">`, {
      submitText: 'OK', onSubmit: async (f, close) => {
        const r = await api('POST', `/keep/reveal/${kind}/${id}/${field}`, { password: f.pw.value });
        done = true; close(); resolve(r.value);
      } });
    const ov = m.form.parentElement;
    const obs = new MutationObserver(() => { if (!ov.isConnected) { obs.disconnect(); if (!done) resolve(null); } });
    obs.observe(document.body, { childList: true });
  });
}
// v90: what was copied gets a dashed green frame (like Excel) and the button says "Copied ✓" for 2 seconds
function copyFx(btn, target) {
  if (btn) { if (!btn.dataset.lbl) btn.dataset.lbl = btn.textContent; btn.textContent = 'Copied ✓'; btn.classList.add('copied-b'); }
  target?.classList.add('copied');
  clearTimeout(btn?._cpT); const t = setTimeout(() => { if (btn) { btn.textContent = btn.dataset.lbl; btn.classList.remove('copied-b'); } target?.classList.remove('copied'); }, 2000);
  if (btn) btn._cpT = t;
}
async function copyText(v, secret, btn, target) {
  try { await navigator.clipboard.writeText(v); } catch { toast('Copy is blocked by the browser', true); return; }
  copyFx(btn, target);
  toast(secret ? 'Copied - clipboard is cleared in 30 seconds' : 'Copied');
  if (secret) setTimeout(async () => { try { const now = await navigator.clipboard.readText().catch(() => v); if (now === v) await navigator.clipboard.writeText(''); } catch {} }, 30000);
}
const secretCell = (kind, id, field, masked) => masked
  ? `<span class="sec" data-sec="${kind}|${id}|${field}" data-m="${esc(masked)}"><span class="sv">${esc(masked)}</span> <button class="link" data-show>Show</button> <button class="link" data-copy>Copy</button></span>` : '<span class="faint">—</span>';
function wireSecrets(el) {
  if (el.dataset.secWired) return;   // the tab re-draws into the same element: one listener only (two made Hide show it again)
  el.dataset.secWired = '1';
  el.addEventListener('click', async (e) => {
    const s = e.target.closest('[data-sec]'); if (!s) return;
    const [kind, id, field] = s.dataset.sec.split('|');
    try {
      const b = e.target.closest('[data-show]');
      if (b) {
        if (s.dataset.open === '1') { s.querySelector('.sv').textContent = s.dataset.m; b.textContent = 'Show'; s.dataset.open = ''; return; }
        const v = await reveal(kind, id, field, 'show'); if (v === null) return;
        s.querySelector('.sv').textContent = v; b.textContent = 'Hide'; s.dataset.open = '1';
        clearTimeout(s._t); s._t = setTimeout(() => { if (s.dataset.open === '1') { s.querySelector('.sv').textContent = s.dataset.m; b.textContent = 'Show'; s.dataset.open = ''; } }, 60000);
      } else if (e.target.closest('[data-copy]')) { const v = await reveal(kind, id, field, 'copy'); if (v !== null) await copyText(v, true, e.target.closest('[data-copy]'), s.querySelector('.sv')); }
    } catch (x) { toast(x.message, true); }
  });
}

// ---------- Licenses & IDs ----------
const CERT_TABS = { Office: ['Preparer', 'PTIN number', 'Other license'], Daniel: ['Item', 'Number', 'PIN / note'], Hailey: ['Item', 'Number', 'PIN / note'] };
let certTab = 'Office';
async function licensesTab(el) {
  const d = await GET('/keep');
  const reload = () => licensesTab(el);
  const lic = d.licenses.map((x) => { const n = x.expires_on ? days(x.expires_on) : null; const cls = n === null ? '' : n < 0 ? 'exp-red' : n <= 60 ? 'exp-orange' : '';
    return `<tr data-id="${x.id}" class="${cls}"><td><b>${esc(x.name)}</b></td><td class="nowrap">${fmtDate(x.expires_on)}${n !== null && n < 0 ? ' <span class="small">expired</span>' : n !== null && n <= 60 ? ` <span class="small">${n} days left</span>` : ''}</td>
      <td class="muted">${esc(x.note || '')}</td><td class="right nowrap small"><button class="link" data-a="lic-edit">Edit</button> &nbsp;<button class="link danger" data-a="lic-del">Delete</button></td></tr>`; }).join('');
  const certs = d.certs.filter((x) => x.tab === certTab);
  const cols = CERT_TABS[certTab];
  const certRows = certs.map((x) => `<tr data-id="${x.id}"><td><b>${esc(x.c1 || '')}</b></td><td class="num">${x.c2 ? `<span class="cpv">${esc(x.c2)}</span> <button class="link" data-cp="${esc(x.c2)}">Copy</button>` : ''}</td><td class="num">${esc(x.c3 || '')}</td>
      <td class="right nowrap small"><button class="link" data-a="cert-edit">Edit</button> &nbsp;<button class="link danger" data-a="cert-del">Delete</button></td></tr>`).join('');
  const banks = d.bank;
  const plans = d.plans.map((x) => `<tr data-id="${x.id}"><td><b>${esc(x.name)}</b></td><td>${secretCell('plans', x.id, 'conf', x.conf)}</td><td class="num">${esc(x.eff || '')}</td><td>${secretCell('plans', x.id, 'pin', x.pin)}</td>
      <td class="right nowrap small"><button class="link" data-a="plan-edit">Edit</button> &nbsp;<button class="link danger" data-a="plan-del">Delete</button></td></tr>`).join('');
  const empty = !d.licenses.length && !d.subs.length;
  el.innerHTML = `<div class="btnrow" style="justify-content:flex-end;margin:-6px 0 10px"><label class="btn small ${empty ? 'primary' : ''}" style="position:relative;overflow:hidden">Import from file (keep-import.json)<input type="file" accept=".json" data-kimp style="position:absolute;inset:0;opacity:0;cursor:pointer"></label></div>
    <div class="grid2 keep-grid">
    <div class="card"><div class="card-head"><h2>License expiration</h2><button class="link" data-a="lic-add">+ Add license</button></div>
      <table class="t kt"><thead><tr><th>License</th><th>Expires on</th><th>Note</th><th></th></tr></thead><tbody>${lic || '<tr><td colspan="4" class="muted">No license yet.</td></tr>'}</tbody></table>
      <div class="hint"><span class="exp-dot o"></span> less than 60 days (also shown on Home) &nbsp; <span class="exp-dot r"></span> expired</div></div>
    <div class="card"><div class="card-head"><h2>Certs</h2><button class="link" data-a="cert-add">+ Add</button></div>
      <div class="tabs plain" style="margin-bottom:12px">${Object.keys(CERT_TABS).map((t) => `<button data-ct="${t}" class="${t === certTab ? 'on' : ''}">${t}</button>`).join('')}</div>
      <table class="t kt"><thead><tr>${cols.map((c) => `<th>${c}</th>`).join('')}<th></th></tr></thead><tbody>${certRows || `<tr><td colspan="4" class="muted">Nothing yet. Press Add.</td></tr>`}</tbody></table></div>
    </div>
    <div class="card"><div class="card-head"><h2>Bank</h2><button class="link" data-a="bank-add">+ Add account</button></div>
      ${banks.length ? `<div class="table-wrap"><table class="t kt bank-t"><thead><tr><th></th>${banks.map((b) => `<th data-id="${b.id}">${esc(b.owner)}${b.bank ? ` <span class="muted" style="font-weight:400">${esc(b.bank)}</span>` : ''}
          <div class="small" style="font-weight:400"><button class="link" data-a="bank-edit" data-id="${b.id}">Edit</button> &nbsp;<button class="link danger" data-a="bank-del" data-id="${b.id}">Delete</button></div></th>`).join('')}</tr></thead><tbody>
        ${[['ein', 'EIN / SSN'], ['routing', 'Routing'], ['account', 'Account']].map(([k, l]) => `<tr><td><b>${l}</b></td>${banks.map((b) => `<td>${secretCell('bank', b.id, k, b[k])}</td>`).join('')}</tr>`).join('')}
      </tbody></table></div>` : '<div class="muted">No account yet.</div>'}
      <div class="hint">Numbers are encrypted and hidden. Show / Copy asks for your password and is written in the Audit log. Shown numbers hide again after 1 minute. Copy clears the clipboard after 30 seconds.</div></div>
    <div class="card"><div class="card-head"><h2>Plans</h2><button class="link" data-a="plan-add">+ Add</button></div>
      <table class="t kt"><thead><tr><th>Name</th><th>Conf#</th><th>Effective date</th><th>PIN</th><th></th></tr></thead><tbody>${plans || '<tr><td colspan="5" class="muted">Nothing yet.</td></tr>'}</tbody></table></div>`;
  wireSecrets(el);
  el.querySelector('[data-kimp]').onchange = async (e) => {
    const f = e.target.files[0]; if (!f) return;
    try {
      const j = JSON.parse(await f.text()); if (j.format !== 'pb-keep-import') throw new Error('This is not a Keep import file');
      const r = await api('POST', '/keep-import', j);
      toast(`Imported: ${r.licenses} licenses, ${r.subs} subscriptions, ${r.certs} cert lines${r.skipped ? ` (${r.skipped} already there)` : ''}. Delete the file now.`); reload();
    } catch (x) { toast(x.message, true); }
  };
  const find = (list, id) => list.find((x) => String(x.id) === String(id));
  el.onclick = async (e) => {
    const cp = e.target.closest('[data-cp]'); if (cp) { copyText(cp.dataset.cp, false, cp, cp.previousElementSibling); return; }
    const ct = e.target.closest('[data-ct]'); if (ct) { certTab = ct.dataset.ct; reload(); return; }
    const b = e.target.closest('[data-a]'); if (!b) return;
    const a = b.dataset.a; const id = b.dataset.id || b.closest('tr')?.dataset.id;
    const del = async (kind, what) => { if (await confirmBox('Delete', `Delete ${what}? It goes to Settings > Trash.`)) { await api('DELETE', `/keep/${kind}/${id}`); toast('Moved to Trash'); reload(); } };
    try {
      if (a === 'lic-add' || a === 'lic-edit') {
        const x = a === 'lic-edit' ? find(d.licenses, id) : null;
        modal(x ? 'Edit license' : 'Add license', `<div class="fields" style="grid-template-columns:1fr">
          <label class="f"><span>License</span><input type="text" name="name" value="${esc(x?.name || '')}"></label>
          <label class="f"><span>Expires on</span><input type="text" name="expires_on" data-date placeholder="mm/dd/yyyy" value="${esc(fmtDate(x?.expires_on))}"></label>
          <label class="f"><span>Note</span><input type="text" name="note" value="${esc(x?.note || '')}"></label></div>`, {
          onSubmit: async (f, close) => { await api(x ? 'PUT' : 'POST', `/keep/licenses${x ? '/' + x.id : ''}`, formData(f)); close(); toast('Saved'); reload(); } });
      } else if (a === 'lic-del') await del('licenses', 'this license');
      else if (a === 'cert-add' || a === 'cert-edit') {
        const x = a === 'cert-edit' ? find(d.certs, id) : null;
        modal(`${x ? 'Edit' : 'Add'} - ${certTab}`, `<div class="fields" style="grid-template-columns:1fr">
          ${cols.map((c, i) => `<label class="f"><span>${c}</span><input type="text" name="c${i + 1}" value="${esc(x ? x['c' + (i + 1)] || '' : '')}"></label>`).join('')}</div>`, {
          onSubmit: async (f, close) => { await api(x ? 'PUT' : 'POST', `/keep/certs${x ? '/' + x.id : ''}`, { ...formData(f), tab: certTab }); close(); toast('Saved'); reload(); } });
      } else if (a === 'cert-del') await del('certs', 'this line');
      else if (a === 'bank-add' || a === 'bank-edit') {
        const x = a === 'bank-edit' ? find(d.bank, id) : null;
        const sec = (n, l) => `<label class="f"><span>${l}</span><input type="text" name="${n}" autocomplete="off" placeholder="${x && x[n] ? esc(x[n]) + ' (leave blank = keep)' : ''}"></label>`;
        modal(x ? 'Edit account' : 'Add account', `<div class="fields" style="grid-template-columns:1fr">
          <label class="f"><span>Person / entity</span><input type="text" name="owner" value="${esc(x?.owner || '')}" placeholder="FS, Daniel…"></label>
          <label class="f"><span>Bank</span><input type="text" name="bank" value="${esc(x?.bank || '')}"></label>
          ${sec('ein', 'EIN / SSN')}${sec('routing', 'Routing')}${sec('account', 'Account')}</div>`, {
          onSubmit: async (f, close) => { const body = formData(f); if (x) for (const k of ['ein', 'routing', 'account']) if (!body[k].trim()) delete body[k];
            await api(x ? 'PUT' : 'POST', `/keep/bank${x ? '/' + x.id : ''}`, body); close(); toast('Saved'); reload(); } });
      } else if (a === 'bank-del') await del('bank', 'this account');
      else if (a === 'plan-add' || a === 'plan-edit') {
        const x = a === 'plan-edit' ? find(d.plans, id) : null;
        const sec = (n, l, hint = '') => `<label class="f"><span>${l}</span><input type="text" name="${n}" autocomplete="off" placeholder="${x && x[n] ? esc(x[n]) + ' (leave blank = keep)' : hint}"></label>`;
        modal(x ? 'Edit plan' : 'Add plan', `<div class="fields" style="grid-template-columns:1fr">
          <label class="f"><span>Name</span><input type="text" name="name" value="${esc(x?.name || '')}"></label>
          ${sec('conf', 'Conf#')}
          <label class="f"><span>Effective date</span><input type="text" name="eff" value="${esc(x?.eff || '')}" placeholder="MM/YY" maxlength="5"></label>
          ${sec('pin', 'PIN', '3 digits, e.g. 317 (saved as 317317)')}</div>
          <div class="hint">PIN: type 3 (or 4) digits, it is saved twice: 317 &rarr; 317317.</div>`, {
          onSubmit: async (f, close) => { const body = formData(f);
            if (body.eff && !/^(0[1-9]|1[0-2])\/\d{2}$/.test(body.eff.trim())) throw new Error('Effective date: MM/YY, e.g. 03/27');
            if (x) for (const k of ['conf', 'pin']) if (!body[k].trim()) delete body[k];
            await api(x ? 'PUT' : 'POST', `/keep/plans${x ? '/' + x.id : ''}`, body); close(); toast('Saved'); reload(); },
          onOpen: (f) => f.eff.addEventListener('input', () => { const v = f.eff.value.replace(/\D/g, '').slice(0, 4); f.eff.value = v.length > 2 ? v.slice(0, 2) + '/' + v.slice(2) : v; }) });
      } else if (a === 'plan-del') await del('plans', 'this plan');
    } catch (x) { toast(x.message, true); }
  };
}

// ---------- Subscriptions ----------
const PERIODS = ['Monthly', 'Quarterly', 'Annually', 'One time'];
const perYear = (p) => ({ Monthly: 12, Quarterly: 4, Annually: 1 }[p] || 0);
// a date inside "Renewal info": 11/05, 11/05/2026, 2026-11-05 -> next date it happens
export function renewDate(text, period) {
  const t = String(text || ''); let m; const today = todayISO(); const cy = +today.slice(0, 4);
  let y, mo, d;
  if ((m = /(\d{4})-(\d{2})-(\d{2})/.exec(t))) { y = +m[1]; mo = +m[2]; d = +m[3]; }
  else if ((m = /\b(\d{1,2})\/(\d{1,2})(?:\/(\d{2,4}))?\b/.exec(t))) { mo = +m[1]; d = +m[2]; y = m[3] ? (m[3].length === 2 ? 2000 + +m[3] : +m[3]) : null; }
  else if ((m = /\b(jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*\.?(?:\s+(\d{1,2})(?:st|nd|rd|th)?)?(?:,?\s*(\d{4}))?\b/i.exec(t))) {   // "August 19", "Nov 1st", "October"
    mo = 'janfebmaraprmayjunjulaugsepoctnovdec'.indexOf(m[1].toLowerCase().slice(0, 3)) / 3 + 1; d = m[2] ? +m[2] : 1; y = m[3] ? +m[3] : null;
  } else if (period === 'Monthly' && (m = /\b(?:day\s*)?(\d{1,2})(?:st|nd|rd|th)\b/i.exec(t))) { d = +m[1]; const [ty, tm] = today.split('-').map(Number); const iso = (yy, mm) => `${yy}-${String(mm).padStart(2, '0')}-${String(d).padStart(2, '0')}`; let r = iso(ty, tm); if (r < today) r = tm === 12 ? iso(ty + 1, 1) : iso(ty, tm + 1); return r; }
  else return null;
  if (mo < 1 || mo > 12 || d < 1 || d > 31) return null;
  const iso = (yy) => `${yy}-${String(mo).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
  if (!y) { y = cy; if (iso(y) < today) y++; }
  return iso(y);
}
async function subsTab(el) {
  const d = await GET('/keep');
  let rows = d.subs; let editId = null; let adding = false;
  const draw = () => {
    const per = rows.reduce((a, x) => a + (Number(x.amount) || 0) * perYear(x.period), 0);
    const soon = rows.map((x) => ({ x, d: renewDate(x.renewal, x.period) })).filter((o) => o.d && days(o.d) >= 0 && days(o.d) <= 30).sort((a, b) => a.d.localeCompare(b.d));
    const inp = (x, k, extra = '') => `<input type="text" data-f="${k}" value="${esc(x[k] ?? '')}" ${extra}>`;
    const edRow = (x) => `<tr data-id="${x.id || 'new'}" class="editing">
      <td>${inp(x, 'name', 'placeholder="Name"')}</td>
      <td><select data-f="period">${PERIODS.map((p) => `<option ${p === (x.period || 'Monthly') ? 'selected' : ''}>${p}</option>`).join('')}</select></td>
      <td>${inp(x, 'renewal', 'placeholder="e.g. 11/05 or 15th"')}</td><td>${inp(x, 'amount', 'placeholder="0.00" inputmode="decimal" style="text-align:right"')}</td><td class="muted right">auto</td>
      <td>${inp(x, 'account', 'placeholder="Email / account"')}</td><td>${inp(x, 'note')}</td>
      <td class="nowrap right small"><button class="link" data-a="save">Save</button> · <button class="link" data-a="esc">Cancel</button></td></tr>`;
    el.innerHTML = `${soon.length ? `<div class="renew-box"><b>Renewing in the next 30 days:</b> ${soon.map((o) => `${esc(o.x.name)} - ${fmtDate(o.d)} (${usd(o.x.amount)})`).join(' &nbsp;·&nbsp; ')}</div>` : ''}
      <div class="card"><div class="card-head"><h2>Subscriptions</h2><span class="muted small">Total <b>${usd(per / 12)}</b> / month &nbsp;·&nbsp; <b>${usd(per)}</b> / year</span></div>
      <div class="table-wrap"><table class="t subs-t"><thead><tr><th>Name</th><th>Period</th><th>Renewal info</th><th class="right">Amount</th><th class="right">Annually</th><th>Email / Acc linked</th><th>Note</th><th></th></tr></thead><tbody>
      ${rows.map((x) => (String(editId) === String(x.id) ? edRow(x) : `<tr data-id="${x.id}" class="hv">
        <td data-k="name"><b>${esc(x.name)}</b></td><td data-k="period">${esc(x.period)}</td>
        <td data-k="renewal">${esc(x.renewal || '')}${(() => { const r = renewDate(x.renewal, x.period); return r && days(r) >= 0 && days(r) <= 30 ? ' <span class="b-warn small">soon</span>' : ''; })()}</td>
        <td data-k="amount" class="right">${usd(x.amount)}</td><td class="right">${perYear(x.period) ? usd((Number(x.amount) || 0) * perYear(x.period)) : '<span class="faint">—</span>'}</td>
        <td data-k="account">${esc(x.account || '')}</td><td data-k="note" class="muted">${esc(x.note || '')}</td>
        <td class="nowrap right small"><button class="link" data-a="edit">Edit</button> &nbsp;<button class="link danger" data-a="del">Delete</button></td></tr>`)).join('')}
      ${adding ? edRow({}) : `<tr><td colspan="8"><button class="link" data-a="add" style="font-weight:700">+ Add row</button></td></tr>`}
      </tbody></table></div><div class="hint">Click a cell (or Edit) to change a line. Annually = Monthly × 12, Quarterly × 4. A date in "Renewal info" (11/05, 11/05/2026, or "15th" for monthly) gives the 30-day warning.</div></div>`;
  };
  draw();
  const reload = async () => { rows = (await GET('/keep')).subs; editId = null; adding = false; draw(); };
  const save = async (tr) => {
    const body = {}; tr.querySelectorAll('[data-f]').forEach((i) => { body[i.dataset.f] = i.value; });
    if (!body.name.trim()) { tr.querySelector('[data-f=name]').focus(); toast('Enter a name', true); return; }
    try { if (tr.dataset.id === 'new') await api('POST', '/keep/subs', body); else await api('PUT', '/keep/subs/' + tr.dataset.id, body); toast('Saved'); await reload(); } catch (x) { toast(x.message, true); }
  };
  // v90 phone: a line opens in a pop-up with the boxes one under the other (the row of 7 small boxes did not fit the screen)
  const subModal = (x, focusK) => modal(x ? 'Edit subscription' : 'Add subscription', `<div class="fields" style="grid-template-columns:1fr">
      <label class="f"><span>Name</span><input type="text" name="name" value="${esc(x?.name || '')}"></label>
      <label class="f"><span>Period</span><select name="period">${PERIODS.map((p) => `<option ${p === (x?.period || 'Monthly') ? 'selected' : ''}>${p}</option>`).join('')}</select></label>
      <label class="f"><span>Renewal info</span><input type="text" name="renewal" value="${esc(x?.renewal || '')}" placeholder="e.g. 11/05 or 15th"></label>
      <label class="f"><span>Amount</span><input type="text" name="amount" value="${esc(x?.amount ?? '')}" inputmode="decimal" placeholder="0.00"></label>
      <label class="f"><span>Email / account</span><input type="text" name="account" value="${esc(x?.account || '')}"></label>
      <label class="f"><span>Note</span><input type="text" name="note" value="${esc(x?.note || '')}"></label></div>`, {
    onSubmit: async (f, close) => { const body = formData(f); if (!String(body.name || '').trim()) throw new Error('Enter a name');
      if (x) await api('PUT', '/keep/subs/' + x.id, body); else await api('POST', '/keep/subs', body); close(); toast('Saved'); await reload(); },
    onOpen: (f) => { if (focusK) setTimeout(() => f.querySelector(`[name=${focusK}]`)?.focus(), 60); } });
  const phone = () => matchMedia('(max-width: 760px)').matches;
  el.onclick = async (e) => {
    const b = e.target.closest('[data-a]'); const tr = e.target.closest('tr');
    if (phone() && (!b || ['add', 'edit'].includes(b.dataset.a))) {
      const td = e.target.closest('td[data-k]');
      if (b?.dataset.a === 'add') { subModal(null, 'name'); return; }
      if (b || td) { const x = rows.find((r) => String(r.id) === tr?.dataset.id); if (x) subModal(x, td?.dataset.k || 'name'); return; }
      return;
    }
    if (!b) { const td = e.target.closest('td[data-k]'); if (td && tr && !tr.classList.contains('editing')) { editId = tr.dataset.id; adding = false; draw(); el.querySelector(`tr.editing [data-f=${td.dataset.k}]`)?.focus(); } return; }
    const a = b.dataset.a;
    if (a === 'add') { adding = true; editId = null; draw(); el.querySelector('tr.editing [data-f=name]').focus(); }
    else if (a === 'esc') { adding = false; editId = null; draw(); }
    else if (a === 'edit') { editId = tr.dataset.id; adding = false; draw(); el.querySelector('tr.editing [data-f=name]').focus(); }
    else if (a === 'save') await save(tr);
    else if (a === 'del') { if (await confirmBox('Delete', 'Delete this subscription? It goes to Settings > Trash.')) { await api('DELETE', '/keep/subs/' + tr.dataset.id); toast('Moved to Trash'); reload(); } }
  };
  el.onkeydown = (e) => { const tr = e.target.closest('tr.editing'); if (!tr) return; if (e.key === 'Enter') { e.preventDefault(); save(tr); } if (e.key === 'Escape') { adding = false; editId = null; draw(); } };
}
