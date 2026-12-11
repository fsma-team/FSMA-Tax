// Admin pages: users, dropdowns, duplicates, trash, audit log, import.
import { state, api, GET, esc, toast, modal, confirmBox, formData, opts, fmtDate, fmtDateTime, fmtPhone, fullName } from './core.js';
import { refreshLists } from './app.js';
import { importPage, reminderImportPage } from './import.js';
import { mcImportPage } from './mcimport.js';
import { phonesTab } from './home.js';

// v81: a menu on the left (groups) instead of 12 tabs in a row
const GROUPS = [
  ['People', [['users', 'Users'], ['phones', 'Employee Phones']]],
  ['Rules & lists', [['rules', 'Rules'], ['formats', 'Note Formats'], ['lists', 'Dropdowns & Carriers']]],
  ['Data', [['duplicates', 'Duplicates'], ['trash', 'Trash'], ['audit', 'Audit log']]],
  ['Security', [['security', 'Security']]],
  ['Import (one time)', [['import', 'Old CRM'], ['remimport', 'Reminders'], ['mcimport', 'Medicare folders']]],
];
const TABS = GROUPS.flatMap(([, list]) => list);
export const setErrBadge = (n) => { state.errorsOpen = n; document.querySelectorAll('[data-errn]').forEach((b) => { b.textContent = n || ''; b.classList.toggle('hidden', !n); }); };

export async function adminPage(host, tab) {
  if (!TABS.some(([k]) => k === tab)) tab = 'users';
  const page = document.createElement('div');
  host.replaceChildren(page);
  page.innerHTML = `<div class="page-head"><div><h1>Settings</h1><div class="sub">Admins only</div></div></div>
    <div class="set-layout"><nav class="set-nav">${GROUPS.map(([g, list]) => `<div class="g">${g}</div>${list.map(([k, l]) => `<a href="#/settings/${k}" class="${tab === k ? 'on' : ''}">${l}${k === 'security' ? `<span class="n ${state.errorsOpen ? '' : 'hidden'}" data-errn>${state.errorsOpen || ''}</span>` : ''}</a>`).join('')}`).join('')}</nav>
    <div id="tab" class="set-main"></div></div>`;
  await drawTab(page.querySelector('#tab'), tab);
}
// v82: another Settings part = only the right side changes (no reload of the whole page, no jump to the top)
export async function adminSwitch(tab) {
  const layout = document.querySelector('#page .set-layout');
  if (!layout) return false;
  if (!TABS.some(([k]) => k === tab)) tab = 'users';
  layout.querySelectorAll('.set-nav a').forEach((a) => a.classList.toggle('on', a.getAttribute('href') === '#/settings/' + tab));
  const old = layout.querySelector('#tab');
  const el = document.createElement('div'); el.id = 'tab'; el.className = 'set-main';
  el.style.minHeight = old.offsetHeight + 'px';   // keep the page height while the part loads (the page does not jump)
  el.innerHTML = '<div class="muted small">Loading…</div>';
  old.replaceWith(el);
  await drawTab(el, tab);
  el.style.minHeight = '';
  return true;
}
async function drawTab(el, tab) {
  if (tab === 'users') await usersTab(el);
  else if (tab === 'rules') await rulesTab(el);
  else if (tab === 'security') await securityTab(el);
  else if (tab === 'phones') await phonesTab(el);
  else if (tab === 'lists') await listsTab(el);
  else if (tab === 'formats') await formatsTab(el);
  else if (tab === 'duplicates') await dupTab(el);
  else if (tab === 'trash') await trashTab(el);
  else if (tab === 'audit') await auditTab(el);
  else if (tab === 'import') await importPage(el);
  else if (tab === 'remimport') await reminderImportPage(el);
  else if (tab === 'mcimport') await mcImportPage(el);
}

// ---------- users ----------
const ROLE = { admin: 'Admin', staff: 'Staff', backoffice: 'Back office', chat: 'Chat only (no Pub Club)' };
async function usersTab(el) {
  const users = await GET('/admin/users');
  el.innerHTML = `<div class="card" style="margin-bottom:12px"><div class="small" style="padding:8px 12px">Link app Chat gửi cho mọi người: <b id="chatLink">${location.origin}/chat.html</b> <button class="btn small" id="copyChatLink">Copy</button> <span class="muted">(iPhone: mở bằng Safari → Share → Add to Home Screen. Role "Chat only" chỉ vào được app Chat.)</span></div></div>
    <div class="card"><div class="card-head"><h2>Users</h2><button class="btn primary small" data-act="new">+ New user</button></div>
    <div class="table-wrap"><table class="t"><thead><tr><th>Name</th><th>Username</th><th>Role</th><th>Status</th><th>Last login</th><th></th></tr></thead><tbody>
    ${users.map((u) => {
      const locked = u.lock_until && new Date(u.lock_until) > new Date();
      return `<tr><td><span class="name-cell">${esc(u.display_name)}</span>${u.name_aliases?.length ? `<div class="small muted">old name: ${esc(u.name_aliases.join(', '))}</div>` : ''}</td><td>${esc(u.username)}</td><td>${ROLE[u.role]}</td>
      <td>${!u.active ? '<span class="badge b-gray">Inactive</span>' : locked ? '<span class="badge b-red">Locked</span>' : '<span class="badge b-med">Active</span>'}</td>
      <td class="muted">${fmtDateTime(u.last_login_at)}</td>
      <td class="right nowrap"><button class="link" data-act="edit" data-id="${u.id}">Edit</button>
        ${locked ? ` &nbsp; <button class="link" data-act="unlock" data-id="${u.id}">Unlock</button>` : ''}</td></tr>`;
    }).join('')}</tbody></table></div>
    <p class="hint">Admin: everything. Staff: clients, notes, policies, reminders (no deleting). Chat only: only the Chat app (cannot log in to Pub Club). Back office: like Staff, plus Trang, and can edit / delete / add a reminder on anyone's note (deleted notes go to Trash).
    Wrong passwords: the same computer waits after 5 tries in a row (1 min, then longer). A staff / back office account is locked after 10 tries in a row (15 min, longer each time); an admin can unlock or reset it here. Admin accounts are never locked.</p></div>`;
  el.onclick = async (e) => {
    if (e.target.id === 'copyChatLink') { try { await navigator.clipboard.writeText(location.origin + '/chat.html'); toast('Copied'); } catch { toast(location.origin + '/chat.html'); } return; }
    const a = e.target.closest('[data-act]'); if (!a) return;
    const u = users.find((x) => String(x.id) === a.dataset.id);
    if (a.dataset.act === 'unlock') { await api('PATCH', '/admin/users/' + u.id, { unlock: true }); toast('Unlocked'); usersTab(el); return; }
    const isNew = a.dataset.act === 'new';
    modal(isNew ? 'New user' : `Edit ${u.display_name}`, `<div class="fields">
      ${isNew ? '<label class="f"><span>Username</span><input type="text" name="username" autocapitalize="off"></label>' : ''}
      <label class="f"><span>Display name</span><input type="text" name="display_name" value="${esc(u?.display_name || '')}"></label>
      ${isNew ? '' : '<div class="f hidden" id="renameHint"><span></span><div class="small b-warn">Notes, reminders và case Trang của người này sẽ đổi theo tên mới. Tên cũ vẫn được giữ làm "old name".</div></div>'}
      <label class="f"><span>Role</span><select name="role">${Object.entries(ROLE).map(([k, l]) => `<option value="${k}" ${u?.role === k ? 'selected' : ''}>${l}</option>`).join('')}</select></label>
      <label class="f"><span>${isNew ? 'Password (8+ characters)' : 'New password (leave blank to keep)'}</span><input type="password" name="password" autocomplete="new-password"></label>
      ${isNew ? '' : `<label class="f" style="align-self:end;padding-bottom:9px"><label class="check"><input type="checkbox" name="active" ${u.active ? 'checked' : ''}> Active</label></label>`}
    </div>`, {
      onSubmit: async (f, close) => {
        const d = formData(f); if (!d.password) delete d.password;
        if (isNew) { await api('POST', '/admin/users', d); close(); toast('Saved'); usersTab(el); return; }
        const r = await api('PATCH', '/admin/users/' + u.id, d);
        if (r.rows_changed && u.id === state.user.id) state.user.display_name = String(d.display_name).trim();
        const n = r.rows_changed ? Object.values(r.rows_changed).reduce((a, b) => a + b, 0) : 0;
        close(); toast(r.rows_changed ? `Saved - ${n} notes / reminders / Trang cases moved to the new name` : 'Saved'); usersTab(el);
      },
      onOpen: (f) => {
        const hint = f.querySelector('#renameHint'); if (!hint) return;
        f.display_name.addEventListener('input', () => hint.classList.toggle('hidden', f.display_name.value.trim() === (u.display_name || '').trim()));
      },
    });
  };
}

// drag & drop to reorder rows (handle = .drag). onDrop gets the ids in the new order.
function sortable(container, itemSel, onDrop) {
  let dragEl = null;
  // only the ☰ handle starts a drag (so typing in the inputs still works)
  container.addEventListener('mousedown', (e) => { const h = e.target.closest('.drag'); const it = h?.closest(itemSel); if (it) it.draggable = true; });
  container.addEventListener('mouseup', () => container.querySelectorAll('[draggable=true]').forEach((x) => { x.draggable = false; }));
  container.addEventListener('dragstart', (e) => {
    const it = e.target.closest(itemSel); if (!it) return;
    dragEl = it; it.classList.add('dragging'); e.dataTransfer.effectAllowed = 'move';
  });
  container.addEventListener('dragover', (e) => {
    if (!dragEl) return; e.preventDefault();
    const over = e.target.closest(itemSel); if (!over || over === dragEl || over.parentElement !== dragEl.parentElement) return;
    const r = over.getBoundingClientRect();
    over.parentElement.insertBefore(dragEl, e.clientY < r.top + r.height / 2 ? over : over.nextSibling);
  });
  container.addEventListener('dragend', async () => {
    if (!dragEl) return;
    const parent = dragEl.parentElement; dragEl.classList.remove('dragging'); dragEl.draggable = false; dragEl = null;
    await onDrop([...parent.querySelectorAll(itemSel)].map((x) => x.dataset.id));
  });
}
async function saveOrder(ids) {
  for (let k = 0; k < ids.length; k++) await api('PATCH', '/admin/lists/' + ids[k], { sort: k + 1 });
  await refreshLists(); toast('Order saved');
}

// ---------- dropdowns (in pairs) ----------
const LIST_GROUPS = [
  ['Carriers', [['obm_carrier', 'OBM Carriers'], ['medicare_carrier', 'Medicare Carriers']]],
  ['Plan types', [['obm_plan_type', 'OBM Plan Types'], ['medicare_plan_type', 'Medicare Plan Types']]],
  ['Client info', [['relationship', 'Relationships'], ['marital', 'Marital Status']]],
  ['Other', [['tier', 'OBM Qualified Tiers'], ['trang_result', 'Trang - Process']]],
  ['Medicare / Trust / ITIN', [['mc_status', 'Medicare App Status'], ['trust_notary', 'Trust Notary'], ['itin_fee', 'ITIN Fees']]],
  ['Life & IRA', [['la_carrier', 'Life & IRA Carriers'], ['la_product', 'Life & IRA Products'], ['la_status', 'Life & IRA Status']]],
];
async function listsTab(el) {
  const { lists } = await GET('/admin/lists');
  const card = (key, label) => `<div class="card list-editor" data-key="${key}"><h2>${esc(label)}</h2>
    <div data-items>${(lists[key] || []).map((it) => `<div class="item" data-id="${it.id}">
      <span class="drag" title="Drag to reorder">☰</span>
      <input type="text" value="${esc(it.value)}" data-f="value">
      ${key === 'obm_carrier' || key === 'medicare_carrier' ? `<input type="text" value="${esc(it.extra || '')}" data-f="extra" placeholder="Short" title="Short name shown in Trang" style="width:64px">` : ''}
      ${key === 'medicare_carrier' ? `<label class="check small" title="Not on the AGA portal: a note &quot;Check AGA Portal&quot; is added by itself"><input type="checkbox" data-f="orange" ${it.orange ? 'checked' : ''}> <span class="orange">Not AGA</span></label>` : ''}
      <label class="check small" title="Tick to hide it from the forms"><input type="checkbox" data-f="off" ${it.active ? '' : 'checked'}> Off</label>
      <button class="link danger" data-act="del" style="margin-left:auto">Remove</button></div>`).join('')}</div>
    <form class="btnrow" style="margin-top:12px" data-add><input type="text" name="value" placeholder="Add a value" style="max-width:220px"><button class="btn small">Add</button></form>
    ${key === 'medicare_carrier' ? '<div class="hint">Not AGA = the carrier is not on the AGA portal: a new Medicare policy with it adds the note "Check AGA Portal" by itself.</div>' : ''}
  </div>`;
  el.innerHTML = `<p class="muted" style="margin-top:0">These lists fill the dropdowns in the forms. Drag ☰ to change the order. "Off" hides a value from new entries but keeps it on old records.</p>
    ${LIST_GROUPS.map(([title, pair]) => `<h3 class="group-title">${title}</h3><div class="grid2">${pair.map(([k, l]) => card(k, l)).join('')}</div>`).join('')}`;
  const done = async () => { await refreshLists(); listsTab(el); };
  el.onchange = async (e) => {
    const it = e.target.closest('[data-id]'); const f = e.target.dataset.f; if (!it || !f) return;
    const body = f === 'off' ? { active: !e.target.checked } : { [f]: e.target.type === 'checkbox' ? e.target.checked : e.target.value };
    try { await api('PATCH', '/admin/lists/' + it.dataset.id, body); toast('Saved'); await refreshLists(); } catch (x) { toast(x.message, true); }
  };
  el.onclick = async (e) => {
    const a = e.target.closest('[data-act=del]'); if (!a) return;
    if (await confirmBox('Remove value', 'Remove this value from the list? Old records keep their text.', 'Remove')) { await api('DELETE', '/admin/lists/' + a.closest('[data-id]').dataset.id); done(); }
  };
  el.querySelectorAll('[data-add]').forEach((f) => {
    f.onsubmit = async (e) => {
      e.preventDefault();
      try { await api('POST', '/admin/lists', { list_key: f.closest('[data-key]').dataset.key, value: f.value.value }); done(); } catch (x) { toast(x.message, true); }
    };
  });
  sortable(el, '.item', saveOrder);
}

// ---------- note formats ----------
async function formatsTab(el) {
  const { lists } = await GET('/admin/lists');
  const items = lists.note_format || [];
  const scopeSel = (v) => `<select data-f="scope" style="width:auto">${['OBM', 'Medicare', 'Both'].map((x) => `<option ${x === (v || 'OBM') ? 'selected' : ''}>${x}</option>`).join('')}</select>`;
  el.innerHTML = `<div class="card"><div class="card-head"><h2>Note Formats</h2></div>
    <p class="muted" style="margin-top:0">Staff pick these on a client's Notes tab; the text goes into the note (they can pick several).
      "For" = which clients see it. Drag ☰ to change the order. Tick "Off" to hide a format.</p>
    <div class="table-wrap"><table class="t"><thead><tr><th style="width:30px"></th><th style="width:230px">Name</th><th>Text added to the note</th><th>For</th><th>Off</th><th></th></tr></thead><tbody>
    ${items.map((it) => `<tr data-id="${it.id}" class="${it.active ? '' : 'is-off'}"><td class="drag" title="Drag to reorder">☰</td>
      <td><input type="text" data-f="value" value="${esc(it.value)}"></td>
      <td><textarea data-f="extra" style="min-height:56px">${esc(it.extra || '')}</textarea></td>
      <td>${scopeSel(it.scope)}</td><td><input type="checkbox" data-f="off" ${it.active ? '' : 'checked'}></td>
      <td class="nowrap"><button class="link danger" data-act="del">Remove</button></td></tr>`).join('')}
    </tbody></table></div>
    <h3 style="margin:26px 0 12px">Add a format</h3>
    <form id="addFmt" class="fields" style="grid-template-columns:1fr">
      <label class="f"><span>Name</span><input type="text" name="value" placeholder="e.g. Make payment"></label>
      <label class="f"><span>Text</span><textarea name="extra" placeholder="Ref#_ : paid $ for [month]…"></textarea></label>
      <label class="f"><span>For</span><select name="scope" style="max-width:200px"><option>OBM</option><option>Medicare</option><option>Both</option></select></label>
      <div class="f"><span></span><div><button class="btn primary">Add Format</button></div></div>
    </form></div>`;
  el.onchange = async (e) => {
    const tr = e.target.closest('tr[data-id]'); const f = e.target.dataset.f; if (!tr || !f) return;
    const body = f === 'off' ? { active: !e.target.checked } : { [f]: e.target.value };
    if (f === 'off') tr.classList.toggle('is-off', e.target.checked);
    try { await api('PATCH', '/admin/lists/' + tr.dataset.id, body); toast('Saved'); await refreshLists(); } catch (x) { toast(x.message, true); }
  };
  el.onclick = async (e) => {
    const a = e.target.closest('[data-act=del]'); if (!a) return;
    if (await confirmBox('Remove format', 'Remove this note format?', 'Remove')) { await api('DELETE', '/admin/lists/' + a.closest('tr').dataset.id); await refreshLists(); formatsTab(el); }
  };
  el.querySelector('#addFmt').onsubmit = async (e) => {
    e.preventDefault();
    try { await api('POST', '/admin/lists', { list_key: 'note_format', ...formData(e.target) }); toast('Added'); await refreshLists(); formatsTab(el); }
    catch (x) { toast(x.message, true); }
  };
  sortable(el.querySelector('tbody'), 'tr[data-id]', saveOrder);
}

// ---------- duplicates ----------
const DUP_TYPES = [['name_dob', 'Same name + DOB'], ['phone', 'Same phone'], ['ssn4', 'Same SSN last 4 (+ DOB or last name)'], ['address', 'Same address']];
async function dupTab(el, type = 'name_dob') {
  el.innerHTML = `<div class="tabs plain" style="margin-bottom:18px">${DUP_TYPES.map(([k, l]) => `<button data-t="${k}" class="${k === type ? 'on' : ''}">${l}</button>`).join('')}</div>
    <div class="card"><div class="muted">Looking for duplicates…</div></div>`;
  el.querySelector('.tabs').onclick = (e) => { const b = e.target.closest('[data-t]'); if (b) dupTab(el, b.dataset.t); };
  const { pairs, clients } = await GET('/admin/duplicates?type=' + type);
  const side = (c, keep, pi) => `<div class="side ${keep ? 'keep' : ''}" data-side="${c.id}">
    <div style="display:flex;justify-content:space-between;gap:8px"><a href="#/client/${c.id}" target="_blank" class="name-cell">${esc(fullName(c))}</a>
      <label class="check small"><input type="radio" name="keep${pi}" value="${c.id}" ${keep ? 'checked' : ''}> keep</label></div>
    <div class="muted">#${c.client_no} · ${c.is_obm ? 'OBM ' : ''}${c.is_medicare ? 'Medicare' : ''}</div>
    <div>${[fmtDate(c.dob), fmtPhone(c.phone), c.ssn_last4 ? 'SSN …' + c.ssn_last4 : ''].filter(Boolean).map(esc).join(' · ')}</div>
    <div>${esc([c.address, c.city, c.zip].filter(Boolean).join(', '))}</div>
    <div class="muted small">${c.n_notes} notes · ${c.n_policies} policies · created ${fmtDate(String(c.created_at).slice(0, 10))}${c.case_no ? ' · case ' + esc(c.case_no) : ''}</div></div>`;
  el.querySelector('.card').innerHTML = !pairs.length ? '<div class="empty">No duplicates found for this check.</div>' : `
    <div class="card-head"><h2>${pairs.length} possible duplicate pair(s)</h2>
      <div class="btnrow"><span class="muted small">Set all to:</span>
      <button class="btn small" data-all="merge">Merge</button><button class="btn small" data-all="ignore">Not duplicate</button><button class="btn small" data-all="">Skip</button></div></div>
    <p class="muted" style="margin-top:0"><b>Merge</b> moves notes, policies and reminders into the kept client and fills its empty fields, then deletes the other.
      <b>Delete</b> deletes the other client only. <b>Not duplicate</b> hides the pair next time. Deleted clients can be restored in Trash.</p>
    <form id="dupForm">${pairs.map((p, i) => {
      const A = clients[p.a], B = clients[p.b]; if (!A || !B) return '';
      return `<div class="dup-pair" data-pair="${i}" data-a="${A.id}" data-b="${B.id}">${side(A, true, i)}${side(B, false, i)}
        <div class="dup-actions"><span class="muted small">Action:</span>
          ${[['', 'Skip'], ['merge', 'Merge'], ['delete', 'Delete the other'], ['ignore', 'Not duplicate']].map(([v, l]) => `<label class="check small"><input type="radio" name="act${i}" value="${v}" ${v === '' ? 'checked' : ''}> ${l}</label>`).join('')}</div></div>`;
    }).join('')}
    <div class="btnrow" style="margin-top:20px"><button class="btn primary">Apply selected actions</button></div></form>`;
  const form = el.querySelector('#dupForm'); if (!form) return;
  el.querySelectorAll('[data-all]').forEach((b) => { b.onclick = () => form.querySelectorAll(`input[name^=act][value="${b.dataset.all}"]`).forEach((r) => { r.checked = true; }); });
  form.addEventListener('change', (e) => {
    if (e.target.name?.startsWith('keep')) {
      const pair = e.target.closest('[data-pair]');
      pair.querySelectorAll('[data-side]').forEach((s) => s.classList.toggle('keep', s.dataset.side === e.target.value));
    }
  });
  form.onsubmit = async (e) => {
    e.preventDefault();
    const actions = [...form.querySelectorAll('[data-pair]')].map((p) => {
      const i = p.dataset.pair;
      const act = form.querySelector(`input[name=act${i}]:checked`)?.value;
      const keep = form.querySelector(`input[name=keep${i}]:checked`).value;
      return act ? { keep, other: keep === p.dataset.a ? p.dataset.b : p.dataset.a, action: act } : null;
    }).filter(Boolean);
    if (!actions.length) { toast('Choose an action for at least one pair', true); return; }
    if (!(await confirmBox('Apply actions', `Apply ${actions.length} action(s)?`, 'Apply'))) return;
    const r = await api('POST', '/admin/duplicates', { actions });
    toast(`${r.done} done${r.skipped.length ? `, ${r.skipped.length} skipped (already changed)` : ''}`);
    dupTab(el, type);
  };
}

// ---------- trash ----------
const TR_SECTIONS = [['all', 'All'], ['obm', 'OBM'], ['medicare', 'Medicare'], ['trust', 'Trust & ITIN'], ['life', 'Life & IRA'], ['trang', 'Trang'], ['keep', 'Keep'], ['plannings', 'Taxes'], ['verif', 'Verifications'], ['resources', 'Resources'], ['other', 'Other']];
const trState = { section: 'all', q: '', by: '' };
async function trashTab(el) {
  const f = trState;
  const d = await GET(`/admin/trash?section=${f.section}&q=${encodeURIComponent(f.q)}&by=${encodeURIComponent(f.by)}`);
  const total = Object.values(d.counts).reduce((a, b) => a + b, 0);
  const secName = Object.fromEntries(TR_SECTIONS);
  el.innerHTML = `<div class="tabs plain" style="margin-bottom:14px">${TR_SECTIONS.map(([k, l]) => `<button data-s="${k}" class="${k === f.section ? 'on' : ''}">${l} <span class="n">${k === 'all' ? total : d.counts[k] || 0}</span></button>`).join('')}</div>
    <form class="searchbar" id="tf"><input type="search" name="q" placeholder="Search name, Client #, text…" value="${esc(f.q)}">
      <select name="by" style="max-width:200px"><option value="">Deleted by: anyone</option>${d.people.map((p) => `<option ${p === f.by ? 'selected' : ''}>${esc(p)}</option>`).join('')}</select>
      <button class="btn">Search</button><span class="muted small" style="margin-left:auto">Everything deleted comes here. It is removed for good ${d.keep_days} days after it was deleted.</span></form>
    <div class="card" style="padding:0 0 16px">${!d.rows.length ? '<div class="empty">Trash is empty.</div>' : `<div class="table-wrap"><table class="t trash-t"><thead><tr><th class="cb"><input type="checkbox" data-all></th>
      <th>Where</th><th>What</th><th>Details</th><th>Deleted</th><th>By</th><th>Removed for good</th></tr></thead><tbody>
      ${d.rows.map((r) => `<tr><td class="cb"><input type="checkbox" data-k="${esc(r.key)}" ${r.blocked ? 'disabled title="Restore the household client first"' : ''}></td>
        <td class="nowrap muted">${esc(secName[r.section] || r.section)}</td><td class="nowrap"><b>${esc(r.kind)}</b></td>
        <td>${r.link ? `<a href="${esc(r.link)}">${esc(r.label || '')}</a>` : esc(r.label || '')}</td>
        <td class="nowrap muted">${fmtDateTime(r.deleted_at)}</td><td class="muted nowrap">${esc(r.deleted_by || '')}</td><td class="nowrap faint">${fmtDate(String(r.purge_on).slice(0, 10))}</td></tr>`).join('')}</tbody></table></div>
      ${d.total > d.rows.length ? `<div class="muted small" style="padding:8px 12px">Showing ${d.rows.length} of ${d.total}. Search to find older items.</div>` : ''}
      <div class="btnrow" style="padding:14px 10px 0"><button class="btn primary" id="restore">Restore selected</button><button class="btn danger" id="purge" style="margin-left:auto">Delete permanently</button></div>`}</div>`;
  el.querySelector('.tabs').onclick = (e) => { const b = e.target.closest('[data-s]'); if (b) { f.section = b.dataset.s; trashTab(el); } };
  el.querySelector('#tf').onsubmit = (e) => { e.preventDefault(); Object.assign(f, formData(e.target)); trashTab(el); };
  el.querySelector('#tf [name=by]').onchange = (e) => { f.by = e.target.value; trashTab(el); };
  el.querySelector('[data-all]')?.addEventListener('change', (e) => el.querySelectorAll('[data-k]:not(:disabled)').forEach((c) => { c.checked = e.target.checked; }));
  const picked = () => [...el.querySelectorAll('[data-k]:checked')].map((c) => c.dataset.k);
  el.querySelector('#restore')?.addEventListener('click', async () => {
    const items = picked(); if (!items.length) { toast('Tick what to restore', true); return; }
    try { const r = await api('POST', '/admin/restore', { items });
      toast(`${r.restored} restored${r.skipped?.length ? ` · not restored: ${r.skipped.join('; ')}` : ''}`, !!r.skipped?.length); await refreshLists(); trashTab(el); }
    catch (x) { toast(x.message, true); }
  });
  el.querySelector('#purge')?.addEventListener('click', async () => {
    const items = picked(); if (!items.length) { toast('Tick what to delete', true); return; }
    if (!(await confirmBox('Delete permanently', `Delete ${items.length} item(s) for good? This cannot be undone. A client also loses its notes, policies and people; a folder its applications and notes.`, 'Delete permanently'))) return;
    try { const r = await api('POST', '/admin/trash/purge', { items }); toast(`${r.removed} removed for good`); trashTab(el); } catch (x) { toast(x.message, true); }
  });
}

// ---------- audit ----------
async function auditTab(el, f = { client_no: '', user: '', page: 1 }) {
  const d = await GET(`/admin/audit?client_no=${f.client_no}&user=${encodeURIComponent(f.user)}&page=${f.page}`);
  el.innerHTML = `<form class="searchbar" id="af"><input type="text" name="client_no" placeholder="Client #" value="${esc(f.client_no)}" style="max-width:160px">
    <input type="text" name="user" placeholder="User name" value="${esc(f.user)}" style="max-width:200px"><button class="btn">Filter</button></form>
    <div class="card" style="padding:8px 10px 16px"><table class="t"><thead><tr><th>When</th><th>Who</th><th>Action</th><th>What</th><th>Client #</th><th>Details</th></tr></thead><tbody>
    ${d.rows.map((r) => `<tr><td class="nowrap muted">${fmtDateTime(r.at)}</td><td>${esc(r.user_name || '')}</td><td>${esc(r.action)}</td>
      <td>${esc(r.entity || '')}</td><td>${r.client_no ? `<a href="#/client/${r.client_id}">${r.client_no}</a>` : ''}</td>
      <td class="small muted">${esc(r.detail ? JSON.stringify(r.detail) : '')}</td></tr>`).join('') || '<tr><td colspan="6" class="muted">Nothing</td></tr>'}</tbody></table>
    <div class="pager" style="padding:0 12px"><span></span><span class="btnrow">
      <button class="btn small" data-p="${f.page - 1}" ${f.page <= 1 ? 'disabled' : ''}>&larr; Newer</button>
      <button class="btn small" data-p="${f.page + 1}" ${d.rows.length < 100 ? 'disabled' : ''}>Older &rarr;</button></span></div></div>`;
  el.querySelector('#af').onsubmit = (e) => { e.preventDefault(); auditTab(el, { ...formData(e.target), page: 1 }); };
  el.querySelectorAll('[data-p]').forEach((b) => { b.onclick = () => auditTab(el, { ...f, page: Number(b.dataset.p) }); });
}

// ---------- v79: Settings > Rules (prices, fees, %, "no commission" names, nicknames) ----------
// v81: Rules - grouped in 2 columns, names as chips, a worked example in each part, changed boxes in yellow,
// and a Save bar at the bottom that says what changed (old -> new).
async function rulesTab(el) {
  const meta = await GET('/admin/rules');
  const R = meta.rules || meta;
  const n = (v) => (v === null || v === undefined ? '' : esc(v));
  const money0 = (v) => (v === null || v === undefined || v === '' || !Number.isFinite(Number(v)) ? '—' : '$' + Number(v).toLocaleString('en-US', { maximumFractionDigits: 2 }));
  const KIND = ['Single', 'Joint', 'Separate'];
  const LBL = { trust_price: 'Trust fee', atty_fee: 'Attorney fee', notary_fee: 'Notary fee', atty_fee_old: 'Old attorney fee', life_months: 'Life months', life_share_pct: "Agent's Life %",
    mc_paid_before: 'Medicare paid before', la_paid_before: 'Life & IRA paid before', 'atty_fee_old.until': 'Old fee up to', no_comm_agents: 'No commission', free_notary: 'Free notary' };
  const chips = (key, list) => `<span class="chips" data-chips="${key}">${list.map((x) => `<span class="chip" data-v="${esc(x)}"><b>${esc(x)}</b><button type="button" class="x" data-chip-rm title="Remove">×</button></span>`).join('')}<button type="button" class="chip add" data-chip-add>+ Add name</button></span>`;
  const kinds = (key, label, extra = '') => `<tr><td>${label}${extra}</td>${KIND.map((k) => `<td><input type="text" inputmode="decimal" class="num" name="${key}.${k}" value="${n(R[key][k])}"></td>`).join('')}</tr>`;
  const COLS = {
    ira_pct: [['carrier', '', 'Carrier words, e.g. NL, LSW'], ['pct', 'num pct', '%']],
    ira_share: [['min', 'num', 'Premium from'], ['amt', 'num', 'Agent $']],
    agent_deals: [['agent', 'w110', 'Agent'], ['years', 'w90', '2025 / 2027+'], ['life_pct', 'num pct', 'Life %'], ['ira_pct', 'num pct', 'IRA %']],
    aliases: [['from', 'w120', 'First name'], ['to', 'w120', 'Shown as']],
  };
  const cell = (key, c, cls, ph, v) => `<input type="text" data-l="${key}" data-c="${c}" class="${cls}" value="${n(v)}" placeholder="${ph}"${cls.includes('num') ? ' inputmode="decimal"' : ''}>`;
  const rowHtml = (key, r = {}) => {
    if (key === 'ira_share') return `<tr><td>Premium from $ ${cell(key, 'min', 'num', '0', r.min)}</td><td>→ agent $ ${cell(key, 'amt', 'num', '0', r.amt)}</td><td class="right"><button type="button" class="link danger" data-rm>Remove</button></td></tr>`;
    if (key === 'aliases') return `<tr><td>${cell(key, 'from', 'w120', 'First name', r.from)}</td><td class="muted">→</td><td>${cell(key, 'to', 'w120', 'Shown as', r.to)}</td><td class="right"><button type="button" class="link danger" data-rm>Remove</button></td></tr>`;
    return `<tr>${COLS[key].map(([c, cls, ph]) => `<td${cls.includes('num') ? ' class="right"' : ''}>${cell(key, c, cls, ph, r[c])}</td>`).join('')}<td class="right"><button type="button" class="link danger" data-rm>Remove</button></td></tr>`;
  };
  const block = (key, head, list, addText = '+ Add a line') => `<table class="t mini" data-list="${key}">${head ? `<thead><tr>${head.map((h) => `<th${/%/.test(h) ? ' class="right"' : ''}>${h}</th>`).join('')}<th></th></tr></thead>` : ''}
    <tbody>${(list || []).map((r) => rowHtml(key, r)).join('')}</tbody></table><button type="button" class="link" data-add="${key}" style="margin-top:6px">${addText}</button>`;
  const dt = (iso) => (iso ? fmtDate(iso) : '');
  el.innerHTML = `<form id="rf" novalidate autocomplete="off" data-nodraft>
    <div class="rules-top"><h2>Rules</h2><span class="lastsaved">${meta.saved_at ? `Last saved by ${esc(meta.saved_by || '?')} · ${fmtDateTime(meta.saved_at)}` : 'Usual values (never changed)'}</span></div>
    <p class="hint" style="margin:6px 0 18px">Used by the Medicare / Trust / Life &amp; IRA trackers, Commission to be paid and Reports. Lines already marked Paid do not change.</p>
    <div class="rules-grid"><div>
      <div class="card"><h2>No commission</h2>${chips('no_comm_agents', R.no_comm_agents)}
        <div class="hint">Their own applications have no agent commission (Medicare + Life &amp; IRA).</div></div>
      <div class="card"><h2>Living Trust</h2>
        <table class="t fee mini"><thead><tr><th></th>${KIND.map((k) => `<th>${k}</th>`).join('')}</tr></thead><tbody>
          ${kinds('trust_price', 'Trust fee', ' <span class="muted small">(when none is typed)</span>')}${kinds('atty_fee', 'Attorney fee')}${kinds('notary_fee', 'Notary fee')}
          ${kinds('atty_fee_old', 'Old attorney fee', `<div class="small muted">for trusts dated up to <input type="text" data-date name="atty_fee_old.until" class="dt" value="${dt(R.atty_fee_old.until)}" placeholder="MM/DD/YYYY"></div>`)}</tbody></table>
        <div class="rl-row"><span class="lab">Free notary</span>${chips('free_notary', R.free_notary)}</div>
        <div class="ex" data-ex="trust"></div></div>
      <div class="card"><h2>Marked Paid automatically</h2>
        <div class="rl-row"><span class="lab">Medicare dated before</span><input type="text" data-date name="mc_paid_before" class="dt" value="${dt(R.mc_paid_before)}" placeholder="MM/DD/YYYY"></div>
        <div class="rl-row"><span class="lab">Life &amp; IRA dated before</span><input type="text" data-date name="la_paid_before" class="dt" value="${dt(R.la_paid_before)}" placeholder="MM/DD/YYYY"></div>
        <div class="hint">Medicare: Eff date (or App date). Empty = none.</div></div>
      <div class="card"><h2>Nicknames in tables</h2>${block('aliases', null, R.aliases)}</div>
    </div><div>
      <div class="card"><h2>Life</h2>
        <div class="rl-row"><span class="lab">Life income</span>monthly premium × <input type="text" inputmode="decimal" class="num pct" name="life_months" value="${n(R.life_months)}"> months</div>
        <div class="rl-row"><span class="lab">Agent gets</span><input type="text" inputmode="decimal" class="num pct" name="life_share_pct" value="${n(R.life_share_pct)}"> % of Life income</div>
        <div class="ex" data-ex="life"></div></div>
      <div class="card"><h2>IRA</h2>
        <div class="small" style="margin-bottom:4px"><b>Income</b> = premium × % (the first carrier that matches; other carriers: the Comm typed)</div>
        ${block('ira_pct', ['Carrier words', '%'], R.ira_pct, '+ Add a carrier')}
        <div class="small" style="margin:14px 0 4px"><b>Agent gets</b> (by premium)</div>
        ${block('ira_share', null, R.ira_share)}
        <div class="ex" data-ex="ira"></div></div>
      <div class="card"><h2>Special deals <span class="muted small" style="font-weight:400">win over Life / IRA above</span></h2>
        ${block('agent_deals', ['Agent', 'Years', 'Life %', 'IRA %'], R.agent_deals, '+ Add a deal')}
        <div class="hint">Years: 2025 · 2027+ (and later) · 2025-2026 · empty = every year.</div></div>
    </div></div>
    <div class="error-box hidden"></div>
    <div class="savebar hidden" id="rsave"><i class="dot"></i><b data-cnt></b><span class="muted" data-what></span><span class="sp"></span>
      <button type="button" class="link" id="rreset" style="margin-right:10px">Back to the usual values</button><button type="button" class="btn small" id="rundo">Undo changes</button><button class="btn primary small">Save rules</button></div>
    <div class="rules-foot" id="rfoot"><button type="button" class="link" id="rreset2">Back to the usual values</button></div>
  </form>`;
  const form = el.querySelector('#rf'); const err = form.querySelector('.error-box');
  const iso = (v) => { const t = String(v || '').trim(); if (!t) return ''; const m = t.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/); if (!m) throw new Error(`Date: ${t} (type MM/DD/YYYY)`); return `${m[3]}-${m[1].padStart(2, '0')}-${m[2].padStart(2, '0')}`; };
  const numOf = (v, label) => { const t = String(v ?? '').replace(/[$,\s%]/g, ''); if (t === '') return null; const x = Number(t); if (!Number.isFinite(x)) throw new Error(`${label}: "${v}" is not a number`); return x; };
  const v = (name) => form.querySelector(`[name="${name}"]`).value;
  const names = (key) => [...form.querySelectorAll(`[data-chips="${key}"] .chip[data-v]`)].map((c) => c.dataset.v);
  const list = (key, numCols) => [...form.querySelectorAll(`[data-list="${key}"] tbody tr`)].map((tr) => {
    const o = {}; for (const i of tr.querySelectorAll('input')) o[i.dataset.c] = numCols.includes(i.dataset.c) ? numOf(i.value, i.dataset.c) : i.value.trim();
    return o;
  }).filter((o) => Object.values(o).some((x) => x !== '' && x !== null));
  const read = () => {
    const kindsOf = (key) => Object.fromEntries(KIND.map((k) => [k, numOf(v(`${key}.${k}`), `${LBL[key]} ${k}`)]));
    return {
      no_comm_agents: names('no_comm_agents'), free_notary: names('free_notary'),
      trust_price: kindsOf('trust_price'), atty_fee: kindsOf('atty_fee'), notary_fee: kindsOf('notary_fee'),
      atty_fee_old: { ...kindsOf('atty_fee_old'), until: iso(v('atty_fee_old.until')) },
      life_months: numOf(v('life_months'), 'Life months'), life_share_pct: numOf(v('life_share_pct'), 'Life %'),
      ira_pct: list('ira_pct', ['pct']), ira_share: list('ira_share', ['min', 'amt']), agent_deals: list('agent_deals', ['life_pct', 'ira_pct']),
      mc_paid_before: iso(v('mc_paid_before')), la_paid_before: iso(v('la_paid_before')), aliases: list('aliases', []),
    };
  };
  // ---- what changed (yellow boxes + the Save bar) ----
  const orig = new Map(); form.querySelectorAll('input[name], input[data-l]').forEach((i) => orig.set(i, i.value));
  const origChips = { no_comm_agents: names('no_comm_agents').join(', '), free_notary: names('free_notary').join(', ') };
  const origRows = Object.fromEntries(Object.keys(COLS).map((k) => [k, form.querySelectorAll(`[data-list="${k}"] tbody tr`).length]));
  const changes = () => {
    const out = [];
    for (const [i, o] of orig) {
      if (!i.isConnected) continue;
      const ch = i.value.trim() !== o.trim(); i.classList.toggle('chg', ch);
      if (ch && i.name) { const [key, k] = i.name.split('.'); out.push(`${LBL[i.name] || LBL[key] || key}${k && k !== 'until' ? ' · ' + k : ''}: ${o || '—'} → ${i.value.trim() || '—'}`); }
      else if (ch) out.push(`${i.closest('[data-list]').closest('.card').querySelector('h2').firstChild.textContent.trim()} line`);
    }
    form.querySelectorAll('input[data-l]').forEach((i) => { if (!orig.has(i)) { i.classList.add('chg'); } });
    for (const k of Object.keys(COLS)) { const nRows = form.querySelectorAll(`[data-list="${k}"] tbody tr`).length; if (nRows !== origRows[k]) out.push(`${k === 'ira_pct' ? 'IRA carriers' : k === 'ira_share' ? 'IRA agent lines' : k === 'agent_deals' ? 'Special deals' : 'Nicknames'}: ${origRows[k]} → ${nRows} lines`); }
    for (const k of ['no_comm_agents', 'free_notary']) { const now = names(k).join(', '); if (now !== origChips[k]) out.push(`${LBL[k]}: ${origChips[k] || '—'} → ${now || '—'}`); }
    return [...new Set(out)];
  };
  const bar = form.querySelector('#rsave');
  const refresh = () => {
    const c = changes();
    bar.classList.toggle('hidden', !c.length); form.querySelector('#rfoot').classList.toggle('hidden', !!c.length);
    bar.querySelector('[data-cnt]').textContent = c.length === 1 ? '1 change not saved' : `${c.length} changes not saved`;
    bar.querySelector('[data-what]').textContent = c.length ? `(${c.slice(0, 2).join(' · ')}${c.length > 2 ? ' …' : ''})` : '';
    examples();
  };
  // ---- worked examples with the numbers on the screen ----
  const examples = () => {
    let x;
    try { x = read(); } catch { return; }
    const free = x.free_notary;
    form.querySelector('[data-ex="trust"]').innerHTML = `<b>Example:</b> Joint trust → fee <b>${money0(x.trust_price.Joint)}</b> · attorney <b>${money0(x.atty_fee.Joint)}</b> · notary <b>${money0(x.notary_fee.Joint)}</b>.${free.length ? `<br>Same trust, notary ${free.map(esc).join(' or ')} → notary <b>$0</b>.` : ''}`;
    const inc = 100 * (x.life_months || 0);
    form.querySelector('[data-ex="life"]').innerHTML = `<b>Example:</b> premium $100 / month → income <b>${money0(inc)}</b> → agent <b>${money0(Math.round(inc * (x.life_share_pct || 0)) / 100)}</b>.`;
    const c = x.ira_pct[x.ira_pct.length - 1]; const tier = [...x.ira_share].sort((a, b) => (b.min || 0) - (a.min || 0)).find((r) => 20000 >= (r.min || 0));
    form.querySelector('[data-ex="ira"]').innerHTML = c ? `<b>Example:</b> IRA $20,000 at ${esc(String(c.carrier).split(',')[0])} → income <b>${money0(20000 * (c.pct || 0) / 100)}</b> (${c.pct ?? 0}%) → agent <b>${money0(tier?.amt)}</b>.` : '<b>Example:</b> no carrier % yet: the Comm typed on each line is used.';
  };
  form.addEventListener('input', refresh);
  form.addEventListener('change', refresh);
  form.addEventListener('click', (e) => {
    const add = e.target.closest('[data-add]');
    if (add) { const key = add.dataset.add; const tb = form.querySelector(`[data-list="${key}"] tbody`); tb.insertAdjacentHTML('beforeend', rowHtml(key)); tb.lastElementChild.querySelector('input').focus(); refresh(); return; }
    if (e.target.closest('[data-rm]')) { e.target.closest('tr').remove(); refresh(); return; }
    if (e.target.closest('[data-chip-rm]')) { e.target.closest('.chip').remove(); refresh(); return; }
    const ca = e.target.closest('[data-chip-add]');
    if (ca) {
      const inp = document.createElement('input'); inp.type = 'text'; inp.className = 'chip-in'; inp.placeholder = 'Name, then Enter';
      ca.replaceWith(inp); inp.focus();
      let fin = false;
      const done = (keep) => {
        if (fin) return; fin = true;
        const val = inp.value.trim(); const box = inp.closest('[data-chips]');
        if (keep && val && !names(box.dataset.chips).some((x) => x.toLowerCase() === val.toLowerCase())) inp.insertAdjacentHTML('beforebegin', `<span class="chip" data-v="${esc(val)}"><b>${esc(val)}</b><button type="button" class="x" data-chip-rm title="Remove">×</button></span>`);
        inp.replaceWith(ca); refresh();
      };
      inp.addEventListener('keydown', (ev) => { if (ev.key === 'Enter') { ev.preventDefault(); done(true); } if (ev.key === 'Escape') done(false); });
      inp.addEventListener('blur', () => done(true));
    }
  });
  form.querySelector('#rundo').onclick = () => rulesTab(el);
  const reset = async () => {
    if (!(await confirmBox('Usual values', 'Put every rule back to the usual values (Daniel, $800 / $900, 25% ...)?', 'Reset'))) return;
    try { state.rules = await api('PUT', '/admin/rules', { reset: true }); toast('Rules reset'); rulesTab(el); } catch (x) { toast(x.message, true); }
  };
  form.querySelector('#rreset').onclick = reset; form.querySelector('#rreset2').onclick = reset;
  form.onsubmit = async (e) => {
    e.preventDefault(); err.classList.add('hidden');
    try {
      state.rules = await api('PUT', '/admin/rules', { rules: read() });
      toast('Rules saved'); rulesTab(el);
    } catch (x) { err.textContent = x.message; err.classList.remove('hidden'); err.scrollIntoView({ block: 'center' }); }
  };
  examples();
}

// ---------- Settings > Security (v79: encryption + files; v81: sign-in, errors, who is signed in, system) ----------
async function securityTab(el, showFixed = false) {
  // v82: every part loads by itself (a slow / broken part shows its own message, the others still show)
  const PARTS = [['signin', 'Sign-in'], ['errors', 'Errors'], ['sessions', 'Signed in now'], ['data', 'Personal data & files'], ['system', 'System']];
  el.innerHTML = PARTS.map(([k, l]) => `<div class="card sec-part" data-part="${k}"><h2>${esc(l)}</h2><div class="muted small">Loading…</div></div>`).join('');
  const t = (ts) => (ts ? fmtDateTime(ts).replace(/\/\d{4}/, '') : '');
  const ago = (ts) => { const m = Math.round((Date.now() - new Date(ts)) / 60000); return m < 2 ? 'now' : m < 60 ? `${m} min ago` : m < 1440 ? `${Math.round(m / 60)} h ago` : t(ts); };
  const until = (ts) => new Date(ts).toLocaleTimeString('en-US', { timeZone: 'America/Los_Angeles', hour: 'numeric', minute: '2-digit' });
  const live = (ts) => ts && new Date(ts) > new Date();
  const dot = (ok) => `<i class="${ok === true ? 'okd' : ok === false ? 'bd' : 'wd'}"></i>`;
  const R = {
    signin: (st) => {
      const rows = [
        ...st.locked.map((u) => `<tr><td><b>${esc(u.username)}</b> <span class="muted small">${esc(u.display_name)}</span></td><td class="muted">any computer</td><td><span class="stg r">Locked until ${until(u.lock_until)}</span></td><td>10+</td><td></td><td class="right"><button class="btn primary small" data-unlock="${u.id}">Unlock</button></td></tr>`),
        ...st.throttle.map((r) => {
          const status = live(r.until) ? (r.kind === 'computer' ? `<span class="stg gr">Computer blocked until ${until(r.until)}</span>` : `<span class="stg o">Wait until ${until(r.until)}</span>`) : '<span class="stg g">Can sign in</span>';
          return `<tr><td>${r.kind === 'computer' ? '<span class="muted">all names on this computer</span>' : `<b>${esc(r.uname)}</b>`}</td><td>${esc(r.ip_addr || '')}</td><td>${status}</td><td>${r.fails}</td><td>${t(r.updated_at)}</td>
            <td class="right">${live(r.until) || r.fails ? `<button class="btn small" data-clear="${esc(r.key)}">Clear</button>` : ''}</td></tr>`;
        }),
      ];
      return `<div class="card-head"><h2>Sign-in</h2><span class="small muted">Wrong tries in the last 24 hours. A wait is per username on each computer.</span></div>
        ${rows.length ? `<div class="table-wrap"><table class="t"><thead><tr><th>Username</th><th>Computer (IP)</th><th>Status</th><th>Wrong tries</th><th>Last wrong try</th><th></th></tr></thead><tbody>${rows.join('')}</tbody></table></div>
        <div class="hint">The others in the office can still sign in. A computer that tries many usernames (30 wrong tries in 1 hour) is blocked as a whole for 30 minutes.</div>` : '<div class="muted">No wrong tries in the last 24 hours.</div>'}`;
    },
    errors: (st) => {
      setErrBadge(st.errors_open);
      const errs = st.errors.filter((x) => showFixed || !x.fixed_at);
      return `<div class="card-head"><h2>Errors <span class="muted small" style="font-weight:400">web page + server · kept 30 days</span></h2>
          <span class="btnrow">${st.errors_open > 1 ? '<button class="link" data-fixall>Mark all fixed</button>' : ''}<button class="link" data-showfixed>${showFixed ? 'Hide fixed' : 'Show fixed'}</button></span></div>
        ${errs.length ? `<div class="table-wrap"><table class="t errs"><thead><tr><th>Last seen</th><th>Code</th><th>Where</th><th>Who</th><th>Message</th><th class="right">Times</th><th></th></tr></thead><tbody>
          ${errs.map((x) => `<tr class="${x.fixed_at ? 'fixed' : ''}"><td class="nowrap">${t(x.last_at)}</td><td><code class="ref">${esc(x.ref)}</code></td><td>${x.src === 'web' ? 'Web page' : 'Server'} · ${esc(x.place || '')}</td>
            <td>${esc(x.user_name || '')}</td><td class="errmsg" title="${esc(x.detail || '')}">${esc(x.message || '')}</td><td class="right">${x.times}</td>
            <td class="right nowrap">${x.fixed_at ? `<span class="small muted">fixed · ${esc(x.fixed_by || '')}</span>` : `<button class="btn small" data-fixed="${x.id}">Mark fixed</button>`}</td></tr>`).join('')}</tbody></table></div>
          <div class="hint">Send the code (and what you were doing) to Claude when asking to fix it. The same code is in Netlify &gt; Functions &gt; logs.</div>` : `<div class="muted">${showFixed ? 'No errors in the last 30 days.' : 'No open errors.'}</div>`}`;
    },
    sessions: (st) => `<div class="card-head"><h2>Signed in now</h2>${st.sessions.length > 1 ? '<button class="btn small" data-endall style="color:var(--red-ink)">Sign out everyone (but me)</button>' : ''}</div>
      <div class="table-wrap"><table class="t"><thead><tr><th>Who</th><th>Device</th><th>Last active</th><th>Signed in</th><th></th></tr></thead><tbody>
      ${st.sessions.map((x) => `<tr><td><b>${esc(x.display_name)}</b> <span class="muted small">${esc(x.username)}</span></td><td>${esc(x.ua || '—')}</td><td>${x.me ? 'now (you)' : ago(x.last_seen)}</td><td>${t(x.created_at)}</td>
        <td class="right">${x.me ? '' : `<button class="link danger" data-end="${x.id}">Sign out</button>`}</td></tr>`).join('')}</tbody></table></div>
      <div class="hint">A Pub Club login ends after 60 minutes without work (Back office and the Chat app: after 30 days).</div>`,
    data: (st) => {
      const left = st.plain_left || {}; const nLeft = (left.persons || 0) + (left.mc_folders || 0) + (left.relations || 0);
      return `<h2>Personal data &amp; files</h2>
        <div class="sec-row">${dot(!nLeft)}SSN, green card, DOB, street address and Medicare # are encrypted<span class="v">${nLeft ? `<b class="b-warn">${nLeft} left in clear text</b> <button class="btn primary small" id="encNow">Encrypt now</button> <span class="muted small" id="encMsg"></span>` : '0 left in clear text'}</span></div>
        <div class="sec-row">${dot(st.enc_key_ok === null ? null : st.enc_key_ok)}The encryption key (ENC_KEY) opens the saved data<span class="v">${st.enc_key_ok === false ? '<b class="b-red">NO - check ENC_KEY on Netlify</b>' : st.enc_key_ok ? 'OK' : 'no encrypted data yet'}</span></div>
        <div class="sec-row">${dot(st.files.storage ? !st.files.in_db : null)}Tools &amp; Docs: ${st.files.in_storage} file(s) in Storage, ${st.files.in_db} in the database<span class="v">${st.files.storage && st.files.in_db ? '<button class="btn primary small" id="filesNow">Move to Storage</button> <span class="muted small" id="filesMsg"></span>' : st.files.storage ? '' : 'Storage not set up (max 4 MB / file)'}</span></div>
        <div class="hint">Every morning the server also encrypts anything left in clear text.</div>`;
    },
    system: (s) => `<h2>System</h2>
      <div class="sec-row">${dot(s.schema >= s.schema_need)}Database<span class="v">connected · ${s.schema ? `sql/${s.schema}` : 'version unknown'}${s.schema >= s.schema_need ? ' (matches the code)' : ` - <b class="b-red">run sql/${s.schema_need}-update.sql</b>`}</span></div>
      <div class="sec-row">${dot(s.realtime)}Real-time (Chat, Trang)<span class="v">${s.realtime ? 'set up' : 'not set up: pages check every 3 minutes'}</span></div>
      <div class="sec-row">${dot(s.push)}Phone / Windows notifications (Push)<span class="v">${s.push ? 'set up' : 'not set up'}</span></div>
      <div class="sec-row">${dot(s.storage)}Supabase Storage<span class="v">${s.storage ? 'set up · up to 25 MB / file' : 'not set up'}</span></div>`,
  };
  const loadPart = async (k) => {
    const box = el.querySelector(`[data-part="${k}"]`); if (!box) return;
    const t0 = Date.now();
    try {
      const d = await Promise.race([GET('/admin/security/' + k), new Promise((_, rej) => setTimeout(() => rej(new Error('No answer after 15 seconds')), 15000))]);
      if (!box.isConnected) return;
      box.innerHTML = R[k](d);
      if (k === 'data') wireData(box);
    } catch (x) {
      if (!box.isConnected) return;
      box.innerHTML = `<h2>${esc(PARTS.find((p) => p[0] === k)[1])}</h2><div class="error-box">Could not load this part (${((Date.now() - t0) / 1000).toFixed(1)} s): ${esc(x.message || String(x))} <button class="btn small" data-retry="${k}">Retry</button></div>`;
    }
  };
  el.onclick = async (e) => {
    const b = e.target.closest('button'); if (!b) return;
    try {
      if (b.dataset.retry) { el.querySelector(`[data-part="${b.dataset.retry}"]`).innerHTML = '<div class="muted small">Loading…</div>'; loadPart(b.dataset.retry); }
      else if (b.dataset.unlock) { await api('POST', `/admin/users/${b.dataset.unlock}/unlock`); toast('Unlocked'); loadPart('signin'); }
      else if (b.dataset.clear) { await api('POST', '/admin/throttle/clear', { key: b.dataset.clear }); toast('Cleared'); loadPart('signin'); }
      else if (b.dataset.fixed) { await api('POST', `/admin/errors/${b.dataset.fixed}/fixed`); loadPart('errors'); }
      else if ('fixall' in b.dataset) { await api('POST', '/admin/errors/fixed-all'); loadPart('errors'); }
      else if ('showfixed' in b.dataset) { showFixed = !showFixed; loadPart('errors'); }
      else if (b.dataset.end) { await api('POST', `/admin/sessions/${b.dataset.end}/end`); toast('Signed out'); loadPart('sessions'); }
      else if ('endall' in b.dataset) {
        if (!(await confirmBox('Sign out everyone', 'Everybody else (Pub Club, Trang, Chat app) has to sign in again. You stay signed in.', 'Sign out everyone'))) return;
        const r = await api('POST', '/admin/sessions/end-others'); toast(`${r.n} signed out`); loadPart('sessions');
      }
    } catch (x) { toast(x.message, true); }
  };
  const loop = async (btn, msg, path, doneOf, leftOf) => {
    btn.disabled = true; let total = 0;
    try {
      for (let i = 0; i < 200; i++) {
        const r = await api('POST', path);
        total += doneOf(r); msg.textContent = `${total} done, ${leftOf(r)} left…`;
        if (!leftOf(r) || !doneOf(r)) break;
      }
      toast('Done'); loadPart('data');
    } catch (x) { toast(x.message, true); btn.disabled = false; }
  };
  const wireData = (box) => {
    const enc = box.querySelector('#encNow');
    if (enc) enc.onclick = (e) => { e.stopPropagation(); loop(enc, box.querySelector('#encMsg'), '/admin/pii-migrate', (r) => r.done, (r) => (r.left.persons || 0) + (r.left.mc_folders || 0) + (r.left.relations || 0)); };
    const fb = box.querySelector('#filesNow');
    if (fb) fb.onclick = (e) => { e.stopPropagation(); loop(fb, box.querySelector('#filesMsg'), '/admin/files-migrate', (r) => r.moved, (r) => r.in_db); };
  };
  PARTS.forEach(([k]) => loadPart(k));
}
