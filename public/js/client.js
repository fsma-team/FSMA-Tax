// Client page: header + key info, personal details, household, income, policies, notes & reminders.
import { setTitle, shortName, state, api, GET, esc, toast, modal, confirmBox, formData, opts, listVals, isAdmin, canAllNotes, isMine, withFolderConfirm,
  fmtDate, fmtDateTime, fmtDay, fmtPhone, fmtSSN, fullName, age, money, yearOf, todayISO } from './core.js';
import { findPayment } from './payment.js';
import { cheer } from './cheer.js';
import { refreshLists } from './app.js';
import { delegateModal } from './work.js';
import { policyFields, wireTotal } from './policy.js';

const canRem = (r) => isAdmin() || isMine(r);

const open = {}; // which old years are expanded, per client

// v81: on a phone the SSN is hidden (•••-••-1234) until "Show" is pressed; a computer shows it as before
function ssnHtml(v) {
  if (!v) return '';
  const last = String(v).replace(/\D/g, '').slice(-4);
  return `<span class="ssn"><span class="ssn-full">${esc(fmtSSN(v))}</span><span class="ssn-mask">•••-••-${esc(last)} <button type="button" class="link" data-ssn-show>Show</button></span></span>`;
}
document.addEventListener('click', (e) => { const b = e.target.closest('[data-ssn-show]'); if (b) b.closest('.ssn').classList.add('open'); });
function row(label, value) {
  if (value === null || value === undefined || value === '' || value === false) return '';
  return `<dt>${esc(label)}</dt><dd>${value}</dd>`;
}
const address = (p) => {
  const l2 = [p.city, [p.state, p.zip].filter(Boolean).join(' ')].filter(Boolean).join(', ');
  return [p.address, l2].filter(Boolean).map(esc).join('<br>');
};
function citizenshipText(p) {
  if (p.citizenship === 'US') return p.us_born ? 'US citizen · US born' : 'US citizen';
  if (p.citizenship === 'GC') {
    const nums = [p.gc_front, p.gc_back].filter(Boolean).map(esc).join(' / ');
    return 'Green card' + (nums ? ` · ${nums}` : '') + (p.gc_exp ? ` · exp ${fmtDate(p.gc_exp)}` : '');
  }
  if (p.citizenship === 'Other') return esc(['Other', p.cit_other, p.cit_other_no].filter(Boolean).join(' · '));
  return '';
}
function incomeHtml(p) {
  if (p.no_income) return '<div>No income</div>';
  const rows = (p.incomes || []).map((r) => `<div><span class="muted">${esc(r.type === 'Other' ? (r.other || 'Other') : r.type === 'Wages' ? 'W-2' : r.type)}:</span> ${esc(r.text)}</div>`).join('');
  const est = p.est_income ? `<div><span class="muted">Estimated:</span> ${esc(p.est_income)}</div>` : '';
  return rows + est;
}

export function highlight(text, off = false) {
  const ranges = off ? [] : findPayment(text);
  if (!ranges.length) return esc(text);
  let out = '', i = 0;
  for (const r of ranges) {
    out += esc(text.slice(i, r.start)) + `<mark class="pay" title="Payment info (${r.kind})">${esc(text.slice(r.start, r.end))}</mark>`;
    i = r.end;
  }
  return out + esc(text.slice(i));
}

// a long run of digits (card / account / routing…) in a note (any year)
const looksPayment = (n) => n.flagged || /\d(?:[ -]?\d){7,}/.test(n.body || '');
const isPay = (n) => !n.not_payment && (n.flagged || findPayment(n.body).length > 0);

function noteRow(n, canAddRem, yc = '') {
  const canEdit = canAllNotes() || isMine(n);
  const auto = !n.not_payment && findPayment(n.body).length > 0;   // detected by the rules (not the old saved flag)
  const pay = !n.not_payment && (n.flagged || auto);
  return `<tr data-note="${n.id}" class="${pay ? 'flagged' : ''}${n.reminders.length ? ' has-rem' : ''}${yc ? ' y-first' : ''}">
    <td class="yc">${yc}</td><td class="note-body"><div class="nb">${highlight(n.body, n.not_payment)}${n.updated_at ? ' <span class="faint">(edited)</span>' : ''}${pay ? ' <span class="paytag">payment info</span>' : ''}<span class="note-acts">
        ${canEdit ? '<button class="link" data-act="edit-note">Edit</button>' : ''}
        ${pay ? `<button class="link" data-act="notpay-note">Mark not a payment method</button>`
          : (n.not_payment || looksPayment(n)) ? `<button class="link" data-act="flag-note">Mark as payment info</button>` : ''}
        ${canAddRem || canAllNotes() ? '<button class="link" data-act="add-rem">Add reminder</button>' : ''}
        ${canAllNotes() ? '<button class="link danger" data-act="del-note">Delete</button>' : ''}
      </span></div>
      ${n.reminders.map((r) => `<div class="rem-line">Reminder: ${esc(r.text)}</div>`).join('')}</td>
    <td class="nowrap">${n.reminders.length ? n.reminders.map((r) => `<div>${fmtDate(r.remind_on)}${r.remind_on < todayISO() ? ' <span class="b-red">overdue</span>' : ''}
      ${canRem(r) ? `<span class="rem-acts"><button class="link" data-act="edit-rem" data-id="${r.id}" data-date="${r.remind_on}" data-text="${esc(r.text)}">Edit</button>
      <button class="link danger" data-act="del-rem" data-id="${r.id}">Delete</button></span>` : ''}</div>`).join('') : 'N/A'}</td>
    <td class="nowrap">${fmtLong(n.created_at)}</td>
    <td class="nowrap right">${esc(n.created_by || '')}</td></tr>`;
}

// v55: "Nov 18, 2014" like the old Pub Club
const fmtLong = (ts) => (ts ? new Date(ts).toLocaleDateString('en-US', { timeZone: 'America/Los_Angeles', month: 'short', day: 'numeric', year: 'numeric' }) : '');
// Oldest first, newest at the bottom. v53: every year has a blue year heading;
// years before 2025 are folded (payment info notes still show), 2025 and later are open.
const FOLD_BEFORE = 2025;
function notesTable(notes, clientId) {
  if (!notes.length) return '<div class="muted">No notes yet.</div>';
  const list = [...notes].reverse();
  const st = (open[clientId] ||= {});
  const lastIds = new Set(list.slice(-2).map((n) => n.id));
  const byY = new Map();
  for (const n of list) { const y = yearOf(n.created_at); if (!byY.has(y)) byY.set(y, []); byY.get(y).push(n); }
  let html = '';
  // v57: the year sits in the left column ON THE SAME ROW as its first note (like "Subject" in the old Pub Club)
  const cnt = (k) => `<div class="ycnt">${k} note${k > 1 ? 's' : ''}</div>`;
  for (const y of [...byY.keys()].sort((a, b) => a - b)) {
    const ns = byY.get(y);
    if (y >= FOLD_BEFORE) { html += ns.map((n, i) => noteRow(n, lastIds.has(n.id), i ? '' : `<span class="year-lbl">${y}</span>`)).join(''); continue; }
    const tg = `<button class="ytg" data-act="toggle-year" data-y="${y}">${st[y] ? '−' : '+'} ${y}</button>`;
    const show = st[y] ? ns : ns.filter(isPay);
    if (!show.length) { html += `<tr class="year-row"><td class="yc">${tg}</td><td colspan="4"><span class="muted">${ns.length} note${ns.length > 1 ? 's' : ''}</span></td></tr>`; continue; }
    html += show.map((n, i) => noteRow(n, lastIds.has(n.id), i ? '' : tg + cnt(ns.length))).join('');
  }
  // v55: View all notes / Hide all previous years
  const oldYs = [...byY.keys()].filter((y) => y < FOLD_BEFORE);
  const allOpen = oldYs.length && oldYs.every((y) => st[y]);
  const tools = oldYs.length ? `<div class="notes-tools"><button class="btn small" data-act="notes-all">${allOpen ? `Hide all previous years (${FOLD_BEFORE - 1} and older)` : 'View all notes'}</button></div>` : '';
  return `${tools}<table class="notes-t"><colgroup><col style="width:68px"><col><col style="width:120px"><col style="width:120px"><col style="width:170px"></colgroup><thead><tr><th>Year</th><th>Comment</th><th>Remind On</th><th>Created On</th><th class="right">Added By</th></tr></thead><tbody>${html}</tbody></table>`;
}

function policyModal(client, pol, onDone) {
  const m = modal('Edit Policy', policyFields(pol.kind, pol), {
    wide: true,
    onSubmit: async (f, close) => { await api('PUT', '/policies/' + pol.id, formData(f)); close(); toast('Policy saved'); onDone(); },
  });
  wireTotal(m.form);
}

function reminderModal(title, date, text, onSave) {
  modal(title, `<div class="fields">
    <label class="f"><span>Date</span><input type="text" name="date" data-date placeholder="MM/DD/YYYY" value="${esc(fmtDate(date || ''))}"></label>
    <label class="f"><span>What to do</span><input type="text" name="text" value="${esc(text || '')}"></label></div>`,
  { onSubmit: async (f, close) => { const d = formData(f); if (!String(d.date || '').trim()) throw new Error('Choose a date'); await onSave(d); close(); } });
}

let lastTab = 'details';
const showAllNotes = {};

// Admin: tick the notes that belong to this household member (shown on their page, not on the primary's)
// v89: "notes" next to a household member = only that person's notes (newest first); admin can still choose which notes are theirs
function personNotesModal(c, d, p, reload) {
  const list = d.notes.filter((n) => String(n.person_id) === String(p.id)).sort((a, b) => String(b.created_at).localeCompare(String(a.created_at)));
  const m = modal(`Notes of ${fullName(p)}`, `${list.length ? `<div style="max-height:60vh;overflow:auto"><table class="t pn-t"><thead><tr><th style="width:96px">Date</th><th>Note</th><th style="width:130px">By</th></tr></thead><tbody>
      ${list.map((n) => `<tr><td class="nowrap">${fmtDay(n.created_at)}</td><td class="note-body">${esc(String(n.body || '')).replace(/\n/g, '<br>')}</td><td class="small">${esc(n.created_by || '')}</td></tr>`).join('')}</tbody></table></div>`
    : `<div class="muted">${esc(fullName(p))} chưa có note riêng. Note chung của hộ nằm ở trang primary.</div>`}
    <div class="btnrow" style="margin-top:12px;gap:14px"><a href="#/client/${c.id}/person/${p.id}" data-go>Mở trang của ${esc(fullName(p))}</a>${isAdmin() ? '<button type="button" class="link" data-choose>Chọn note nào là của người này…</button>' : ''}</div>`, {
    wide: true,
    onOpen: (f) => {
      const shut = () => f.querySelector('[data-x]').click();
      f.querySelector('[data-x]').textContent = 'Close';
      f.querySelector('[data-go]').addEventListener('click', shut);
      f.querySelector('[data-choose]')?.addEventListener('click', () => { shut(); noteOwnerModal(c, d, p, reload); });
    },
  });
  void m;
}
async function noteOwnerModal(c, d, p, reload) {
  const sg = await GET(`/clients/${c.id}/persons/${p.id}/note-suggest`).catch(() => ({ ids: [], from: [] }));
  const sug = new Set(sg.ids.map(String));
  const list = [...d.notes].sort((a, b) => String(a.created_at).localeCompare(String(b.created_at)));
  modal(`Notes of ${fullName(p)}`, `<p class="muted" style="margin-top:0">Ticked notes show on ${esc(fullName(p))}'s page only. Unticked notes stay with the household (primary).
    ${sug.size ? `<b>${sug.size}</b> note(s) marked <span class="b-warn">from old file #${esc(sg.from.join(', #'))}</span> were written on this person's own file before it was linked.` : ''}</p>
    <div style="max-height:55vh;overflow:auto"><table class="t"><tbody>${list.map((n) => `<tr><td class="cb"><input type="checkbox" data-n="${n.id}" ${String(n.person_id) === String(p.id) ? 'checked' : ''} ${n.person_id && String(n.person_id) !== String(p.id) ? 'disabled title="Belongs to another member"' : ''}></td>
      <td class="nowrap small">${fmtDay(n.created_at)}</td><td class="small">${esc(n.created_by || '')}</td><td class="small">${esc(String(n.body || '').slice(0, 140))}${sug.has(String(n.id)) ? ` <span class="b-warn">from old file</span>` : ''}</td></tr>`).join('')}</tbody></table></div>
    ${sug.size ? '<button type="button" class="link" data-tick-sug style="margin-top:8px">Tick the notes from the old file</button>' : ''}`, {
    wide: true, submitText: 'Save',
    onOpen: (f) => f.querySelector('[data-tick-sug]')?.addEventListener('click', () => f.querySelectorAll('[data-n]').forEach((x) => { if (sug.has(x.dataset.n) && !x.disabled) x.checked = true; })),
    onSubmit: async (f, close) => {
      const on = [], off = [];
      f.querySelectorAll('[data-n]:not(:disabled)').forEach((x) => (x.checked ? on : off).push(x.dataset.n));
      await api('PUT', `/clients/${c.id}/note-owner`, { person_id: p.id, on, off }); close(); toast('Saved'); reload();
    },
  });
}

export async function clientPage(host, id, tab, personId) {
  const d = await GET('/clients/' + id);
  const page = document.createElement('div');
  host.replaceChildren(page);
  const c = d.client;
  // a household member can be opened by their own Client # (#/client/<id>/person/<pid>)
  const P = d.persons.find((p) => String(p.id) === String(personId)) || d.persons[0] || {};
  const others = d.persons.filter((p) => p !== P);
  if (location.hash.split('/')[2] === String(id)) setTitle(P.client_no || c.client_no);   // v75: tab name = Client #
  const anyMediCal = d.persons.some((p) => p.medi_cal);
  tab = tab || lastTab;

  if (c.deleted_at) {
    page.innerHTML = `<div class="empty"><h2>This client was deleted</h2><p>Client # ${c.client_no}. An admin can restore it in Settings &gt; Trash.</p></div>`;
    return;
  }

  const personal = `<dl class="dl">
      ${row('Client No.', `<b>${P.client_no || c.client_no}</b>`)}
      ${c.case_no ? row('Covered CA Case #', esc(c.case_no)) : ''}
      ${row('Name', esc(fullName(P)))}
      ${row('DOB', P.dob ? `${fmtDate(P.dob)} <span class="muted">(${age(P.dob)})</span>` : '')}
      ${row('SSN', ssnHtml(P.ssn))}
      ${row('US / GC Status', citizenshipText(P))}
      ${row('Gender', esc(P.gender))}${row('Marital Status', esc(P.marital))}
      ${row('Medicare #', esc(P.medicare_no))}${row('Medi-Cal', P.medi_cal ? 'Yes' : '')}
      ${row('Agent', esc(c.agent))}
    </dl>`;
  const contact = `<dl class="dl">
      ${row('Cell Phone', esc(fmtPhone(P.phone)))}${row('Phone 2', esc(fmtPhone(P.phone2)))}
      ${row('Email', P.email ? `<a href="mailto:${esc(P.email)}">${esc(P.email)}</a>` : P.email_np ? '<span class="muted">Not provided</span>' : '')}
      ${row('Address', esc(P.address))}${row('City', esc(P.city))}${row('State', esc(P.state))}${row('Zip Code', esc(P.zip))}
    </dl>`;
  const income = incomeHtml(P);
  const personLink = (p) => (p.is_primary ? `#/client/${c.id}` : `#/client/${c.id}/person/${p.id}`);
  const relations = `
    <div class="card"><div class="card-head"><h2>Relations</h2><button class="btn small" data-act="link-members">Link members</button></div>
    ${!others.length && !d.relations.length && !(d.linked || []).length && !(d.linked_to || []).length ? '<div class="muted">No household members yet. Press Link members to add people who already have a client file.</div>' : `<div class="table-wrap"><table class="t rel-t"><thead><tr><th>Client #</th><th>Relationship</th><th>Name</th><th>DOB</th><th></th></tr></thead><tbody>
      ${others.map((p) => `<tr class="member" data-pid="${p.id}"><td>${p.client_no ? `<a href="${personLink(p)}">${p.client_no}</a>` : ''}</td><td>${p.is_primary ? 'Primary' : esc(p.relationship || '')}</td><td><a href="${personLink(p)}">${esc(fullName(p))}</a></td>
        <td class="nowrap">${fmtDate(p.dob)}</td><td class="right nowrap"><button class="link" data-act="toggle-member">details</button>
          ${!p.is_primary ? ' <button class="link" data-act="own-notes" title="Notes of this person only">notes</button>' : ''}
          ${p.is_primary ? '' : ' <button class="link danger" data-act="rm-person">Remove</button>'}</td></tr>
        <tr class="hidden more-row"><td></td><td colspan="4"><dl class="dl">
          ${row('Phone', esc(fmtPhone(p.phone)))}${row('SSN', ssnHtml(p.ssn))}${row('Status', citizenshipText(p))}
          ${row('Email', esc(p.email))}${row('Address', p.same_address ? '<span class="muted">Same as primary</span>' : esc([p.address, p.city, p.state, p.zip].filter(Boolean).join(', ')))}
          ${row('Medicare #', esc(p.medicare_no))}${row('Medi-Cal', p.medi_cal ? 'Yes' : '')}${row('Income', incomeHtml(p))}
        </dl></td></tr>`).join('')}
      ${(d.linked || []).map((p) => `<tr class="member" data-lid="${p.link_id}"><td><a href="#/client/${p.own_client_id}">${p.client_no || p.own_client_no}</a></td><td>${esc(p.relationship || '')}</td><td><a href="#/client/${p.own_client_id}">${esc(fullName(p))}</a> <span class="faint small" title="Linked: keeps their own client file (notes, policies)">linked</span></td>
        <td class="nowrap">${fmtDate(p.dob)}</td><td class="right nowrap"><button class="link" data-act="toggle-member">details</button> <button class="link danger" data-act="unlink" data-name="${esc(fullName(p))}">Unlink</button></td></tr>
        <tr class="hidden more-row"><td></td><td colspan="4"><dl class="dl">
          ${row('Phone', esc(fmtPhone(p.phone)))}${row('SSN', ssnHtml(p.ssn))}${row('Status', citizenshipText(p))}
          ${row('Email', esc(p.email))}${row('Address', esc([p.address, p.city, p.state, p.zip].filter(Boolean).join(', ')))}
          ${row('Medicare #', esc(p.medicare_no))}${row('Medi-Cal', p.medi_cal ? 'Yes' : '')}${row('Income', incomeHtml(p))}
        </dl></td></tr>`).join('')}
      ${(d.linked_to || []).map((h) => `<tr data-lid="${h.link_id}"><td><a href="#/client/${h.hh_id}">${h.hh_no}</a></td><td>Household</td><td><a href="#/client/${h.hh_id}">${esc(fullName(h))}</a> <span class="faint small">· ${esc(fullName(d.persons.find((p) => String(p.id) === String(h.person_id)) || {}))} is ${esc(h.relationship || 'linked')}</span></td>
        <td></td><td class="right nowrap"><button class="link danger" data-act="unlink" data-name="${esc(fullName(d.persons.find((p) => String(p.id) === String(h.person_id)) || {}))}">Unlink</button></td></tr>`).join('')}
      ${d.relations.map((r) => `<tr data-rid="${r.id}"><td></td><td>${esc(r.type || '')}</td><td>${esc(r.name || '')}${r.phone ? ` <span class="muted small">${esc(fmtPhone(r.phone))}</span>` : ''}${r.note ? `<div class="muted small">${esc(r.note)}</div>` : ''}</td>
        <td class="nowrap">${esc(r.dob || '')}</td><td class="right nowrap"><span class="faint small">old CRM</span> <button class="link danger" data-act="rm-relation">Remove</button></td></tr>`).join('')}
    </tbody></table></div>`}</div>`;

  const newestCase = c.case_no || '';
  const firstName = (n) => esc(shortName(n));
  const polRow = (p) => `<tr><td class="nowrap">${esc(p.case_no || '')}</td>
          <td>${esc(p.carrier || '')}</td><td class="polnote" title="${esc(p.note || '')}">${esc(p.note || '')}</td><td>${esc(p.tier || '')}</td><td>${esc(p.plan_type || '')}</td>
          <td>${money(p.premium)}</td><td>${money(p.subsidy)}</td><td>${money(p.total ?? ((Number(p.premium) || 0) + (Number(p.subsidy) || 0) || null))}</td><td class="nowrap">${fmtDate(p.effective_date).replace(/\/(\d\d)(\d\d)$/, '/$2')}</td>
          <td class="byc">${firstName(p.created_by)}</td>
          <td class="nowrap right"><button class="link" data-act="edit-policy" data-id="${p.id}">Edit</button>
            <button class="link danger" data-act="del-policy" data-id="${p.id}">Del</button></td></tr>`;
  // oldest first, newest at the bottom; v50: every year shown (no folding)
  const pols = [...d.policies].reverse();
  const ui = { polAdd: false, midAdd: false, midEdit: null };
  const polKind = c.is_obm ? 'OBM' : 'Medicare';
  const smallIn = (n, v = '', w = 80, extra = '') => `<input type="text" name="${n}" value="${esc(v)}" style="width:${w}px" ${extra}>`;
  const addPolRow = () => `<tr class="addrow" data-addpol><td>${polKind === 'OBM' ? smallIn('case_no', newestCase, 82, 'inputmode="numeric" maxlength="10"') : ''}<input type="hidden" name="kind" value="${polKind}"></td>
      <td><select name="carrier" style="width:72px">${opts(listVals(polKind === 'Medicare' ? 'medicare_carrier' : 'obm_carrier'), '')}</select></td>
      <td>${smallIn('note', '', 76, 'maxlength="200" placeholder="Notes"')}</td>
      <td>${polKind === 'Medicare' ? '' : `<select name="tier" style="width:68px">${opts(listVals('tier'), '')}</select>`}</td>
      <td><select name="plan_type" style="width:44px">${opts(listVals(polKind === 'Medicare' ? 'medicare_plan_type' : 'obm_plan_type'), '')}</select></td>
      <td>${smallIn('premium', '', 58, 'inputmode="decimal" data-money placeholder="0.00"')}</td>
      <td>${polKind === 'Medicare' ? '' : smallIn('subsidy', '', 66, 'inputmode="decimal" data-money placeholder="0.00"')}</td>
      <td class="muted small" data-total>auto</td>
      <td>${smallIn('effective_date', '', 62, 'data-date placeholder="MM/DD/YYYY"')}</td><td></td>
      <td class="nowrap right"><button class="link" data-act="pol-save">Save</button> · <button class="link" data-act="pol-cancel">Esc</button></td></tr>`;
  const polTable = () => {
    return `<table class="t pol-t pol-fixed"><colgroup><col style="width:88px"><col style="width:78px"><col style="width:84px"><col style="width:72px"><col style="width:46px"><col style="width:70px"><col style="width:70px"><col style="width:72px"><col style="width:64px"><col style="width:100px"><col style="width:66px"></colgroup>
      <thead><tr><th>Case #</th><th>Carrier</th><th>Notes</th><th>Tier</th><th>Type</th><th>Premium</th><th>Subsidy</th><th>Total</th><th>Eff.</th><th class="byc">By</th><th></th></tr></thead><tbody>
      ${pols.map(polRow).join('')}
      ${ui.polAdd ? addPolRow() : '<tr><td colspan="11"><button class="plusbtn" data-act="pol-add" title="Add a policy">+</button> <span class="muted small">add a policy</span></td></tr>'}
    </tbody></table>`;
  };
  // Member IDs: carrier list = carriers of this client's policies (newest first), then the rest
  const mCarriers = () => {
    const seen = new Set(); const out = [];
    for (const p of d.policies) if (p.carrier && !seen.has(p.carrier)) { seen.add(p.carrier); out.push(p.carrier); }
    for (const x of [...listVals('obm_carrier'), ...listVals('medicare_carrier')]) if (!seen.has(x.value)) { seen.add(x.value); out.push(x.value); }
    return out;
  };
  const personName = (id) => { const x = d.persons.find((q) => q.id === id); return x ? fullName(x) : ''; };
  const midInputs = (m = {}) => `<td><input type="text" name="member_id" value="${esc(m.member_id || '')}" placeholder="Member ID" style="width:122px"></td>
      <td><select name="carrier" style="width:104px">${opts(mCarriers(), m.carrier || mCarriers()[0] || '', { blank: false })}</select></td>
      <td><select name="person_id" style="width:150px">${d.persons.map((x) => `<option value="${x.id}" ${String(x.id) === String(m.person_id || d.persons[0]?.id) ? 'selected' : ''}>${esc(fullName(x))}</option>`).join('')}</select></td>`;
  const midTable = () => `<table class="t pol-t mid-t"><thead><tr><th>Member ID</th><th>Carrier</th><th>Member</th><th></th></tr></thead><tbody>
      ${d.member_ids.map((m) => (String(ui.midEdit) === String(m.id)
        ? `<tr class="addrow" data-mid="${m.id}">${midInputs(m)}<td class="nowrap right"><button class="link" data-act="mid-save">Save</button> · <button class="link" data-act="mid-cancel">Esc</button></td></tr>`
        : `<tr data-mid="${m.id}"><td>${esc(m.member_id)}</td><td>${esc(m.carrier || '')}</td><td>${esc(personName(m.person_id))}</td><td class="nowrap right"><button class="link" data-act="mid-edit">Edit</button> <button class="link danger" data-act="mid-del">Del</button></td></tr>`)).join('')}
      ${ui.midAdd ? `<tr class="addrow" data-mid="new">${midInputs()}<td class="nowrap right"><button class="link" data-act="mid-save">Save</button> · <button class="link" data-act="mid-cancel">Esc</button></td></tr>`
        : '<tr><td colspan="4"><button class="plusbtn" data-act="mid-add" title="Add a Member ID">+</button> <span class="muted small">add a Member ID</span></td></tr>'}
    </tbody></table>`;
  // Trang's to-do cases for this client: blue line under the last note, View opens a second blue line
  const trangOpen = new Set();
  const dueOf = (t) => (t.task_date ? fmtDate(String(t.task_date).slice(0, 10)).replace(/\/(\d\d)(\d\d)$/, '/$2') : '');
  const trangLines = () => (d.trang || []).map((t) => `<div class="trangline" data-trang="${t.id}"><span class="grow">Trang is having this case in her to-do task${dueOf(t) ? ' · due ' + dueOf(t) : ''}</span>
      <button class="btn small" data-act="trang-view">${trangOpen.has(String(t.id)) ? 'Hide' : 'View'}</button><button class="btn small" data-act="trang-all">View all Trang cases</button></div>
    ${trangOpen.has(String(t.id)) ? `<div class="trangline sub">From ${esc(t.from_name || '—')} · Cần làm: ${esc(t.todo || '')}${dueOf(t) ? ' · Due ' + dueOf(t) : ''}</div>` : ''}`).join('');
  const policies = `
    <div class="polgrid">
      <div class="card"><h2>Policies</h2><div class="table-wrap" id="polTable">${polTable()}</div></div>
      <div class="card"><h2>Member IDs</h2><div class="table-wrap" id="midTable">${midTable()}</div></div>
    </div>`;

  // note formats for this client: OBM ones, Medicare ones, or both
  const formats = listVals('note_format').filter((f) => f.scope === 'Both' || (c.is_obm && f.scope === 'OBM') || (c.is_medicare && f.scope === 'Medicare') || !f.scope);
  // each person sees their own notes: the primary sees the household's notes + their own; a member sees the notes that are theirs
  const mine = (n) => (P.is_primary ? !n.person_id || String(n.person_id) === String(P.id) : String(n.person_id) === String(P.id));
  const shownNotes = () => (showAllNotes[c.id] ? d.notes : d.notes.filter(mine));
  const hiddenN = d.notes.length - d.notes.filter(mine).length;
  const notes = `
    <form class="card addnote" id="addNote"><h2>Notes</h2>
      <div class="sidelabel"><span>Format</span><div>
        <div class="btnrow" style="flex-wrap:nowrap"><select id="fmtSel" title="Fills the Note box with the text - the format name is not saved"><option value="">Choose a format…</option>${formats.map((f, i) => `<option value="${i}">${esc(f.value)}</option>`).join('')}</select>
          </div>
        </div></div>
      <div class="sidelabel" style="margin-top:4px"><span>Note</span><textarea name="body" placeholder="Write a note…"></textarea></div>
      <div class="sidelabel" style="margin-top:12px"><span>Remind Me On</span>
        <div class="btnrow" style="flex-wrap:nowrap"><input type="text" name="rdate" data-date placeholder="MM/DD/YYYY" style="max-width:130px"><input type="text" name="rtext" placeholder="What to do (for the reminder)"></div></div>
      <div class="sidelabel" style="margin-top:12px"><span></span><div class="opts"><button class="btn primary">Add Note</button>
        <label class="check small"><input type="checkbox" name="flagged"> Mark as payment info</label></div></div>
    </form>
    <div class="card"><div class="card-head"><h2>Notes / Comment${others.length && !P.is_primary ? ` <span class="muted small" style="font-weight:400">· ${esc(fullName(P))}</span>` : ''}</h2>${hiddenN ? `<button class="link" data-act="all-notes">${showAllNotes[c.id] ? 'Only this person\'s notes' : `Show all household notes (+${hiddenN})`}</button>` : ''}</div>
      <div id="notes">${notesTable(shownNotes(), c.id)}</div><div id="trangBox">${trangLines()}</div></div>`;

  page.innerHTML = `
    <div class="btnrow" style="justify-content:flex-end;margin-bottom:8px">
      <button class="btn small" data-act="delegate">Send to Trang</button>
      ${c.is_medicare ? '' : '<button class="btn small" data-act="convert">Convert to Medicare Client</button>'}
      <button class="btn small green" data-act="move">Move to Household</button>
      ${isAdmin() ? '<button class="btn small danger" data-act="del-client">Delete Client</button>' : ''}
    </div>
    <div class="tabs" id="ctabs">
      <button data-tab="details">Personal Details</button>
      <button data-tab="policies">Policies</button>
      <button data-tab="notes">Notes</button>
      <span class="tabname" style="font-weight:400">${esc(fullName(P))} · #${P.client_no || c.client_no}</span>
    </div>
    <nav class="m-jump"><a data-jump="details">Details</a><a data-jump="policies">Policies</a><a data-jump="notes">Notes (${d.notes.length})</a></nav>
    <section data-panel="details">
      <div class="pdgrid">
        <div>
          <div class="card"><div class="card-head"><h2>Personal Details</h2><a class="link" href="#/client/${c.id}/edit">Edit</a></div>${personal}</div>
          <div class="card"><div class="card-head"><h2>Contact Details</h2><a class="link" href="#/client/${c.id}/edit">Edit</a></div>${contact}</div>
          ${income ? `<div class="card"><h2>Income</h2><dl class="dl">${row('Income', income)}</dl></div>` : ''}
        </div>
        <div>${relations}</div>
      </div>
      <div class="small faint">Created ${fmtDateTime(c.created_at)}${c.created_by ? ' by ' + esc(c.created_by) : ''} · Updated ${fmtDateTime(c.updated_at)}${c.updated_by ? ' by ' + esc(c.updated_by) : ''}</div>
    </section>
    <section data-panel="policies">${policies}</section>
    <section data-panel="notes">${notes}</section>`;

  const showTab = (t) => {
    lastTab = t;
    page.querySelectorAll('#ctabs [data-tab]').forEach((b) => b.classList.toggle('on', b.dataset.tab === t));
    page.querySelectorAll('[data-panel]').forEach((s) => s.classList.toggle('hidden', s.dataset.panel !== t));
    host.closest('.page')?.classList.add('w13'); // v50: same page width on every tab, so headings never move
  };
  showTab(tab);
  page.querySelector('#ctabs').onclick = (e) => { const b = e.target.closest('[data-tab]'); if (b) showTab(b.dataset.tab); };
  // v81 phone: no tabs - every part on one page; the small bar jumps to a part
  page.querySelector('.m-jump').onclick = (e) => { const a = e.target.closest('[data-jump]'); if (!a) return; const s = page.querySelector(`[data-panel="${a.dataset.jump}"]`); if (s) window.scrollTo({ top: s.getBoundingClientRect().top + window.scrollY - 50, behavior: 'smooth' }); };

  const reload = () => clientPage(host, id, lastTab, personId);
  const noteById = (nid) => d.notes.find((n) => String(n.id) === String(nid));

  // add note (+ formats)
  const nf = page.querySelector('#addNote');
  page.querySelector('#fmtSel').onchange = (e) => {
    if (e.target.value === '') return;
    const f = formats[Number(e.target.value)]; e.target.value = '';
    if (!f) return;
    const ta = nf.body;
    ta.value = (ta.value.trim() ? ta.value.replace(/\s+$/, '') + '\n' : '') + (f.extra || f.value);
    ta.focus();
    const m = ta.value.search(/_{2,}|\$ |\[[^\]]*\]/);
    if (m >= 0) ta.setSelectionRange(m, m);
  };
  nf.onsubmit = async (e) => {
    e.preventDefault();
    const f = formData(nf);
    if (!f.body.trim()) { nf.body.focus(); return; }
    await api('POST', `/clients/${c.id}/notes`, { body: f.body, flagged: f.flagged, person_id: P.is_primary ? null : P.id, reminder: f.rdate ? { date: f.rdate, text: f.rtext } : null })
      .then(() => { toast('Note saved'); if (f.rdate) refreshLists(); reload(); }).catch((x) => toast(x.message, true));
  };

  // policies + member IDs: lines are added / edited in place
  const redrawPol = () => { page.querySelector('#polTable').innerHTML = polTable(); };
  const redrawMid = () => { page.querySelector('#midTable').innerHTML = midTable(); };
  page.addEventListener('input', (e) => {
    if (!e.target.matches('[data-money]')) return;
    const row = e.target.closest('[data-addpol]'); if (!row) return;
    const n = (q) => Number(String(row.querySelector(q)?.value || '').replace(/[$,\s]/g, '')) || 0;
    const tot = n('[name=premium]') + n('[name=subsidy]');
    row.querySelector('[data-total]').textContent = tot ? '$' + tot.toFixed(2) : 'auto';
  });

  page.addEventListener('keydown', (e) => {
    if (e.key === 'Enter' && e.target.matches('.addrow input')) { e.preventDefault(); e.target.closest('.addrow').querySelector('[data-act$=save]')?.click(); }
    if (e.key === 'Escape' && e.target.closest('.addrow')) e.target.closest('.addrow').querySelector('[data-act$=cancel]')?.click();
  });
  page.addEventListener('click', async (e) => {
    const a = e.target.closest('[data-act]'); if (!a) return;
    const act = a.dataset.act;
    const noteEl = a.closest('[data-note]');
    const note = noteEl ? noteById(noteEl.dataset.note) : null;
    try {
      if (act === 'trang-view') { const id = String(a.closest('[data-trang]').dataset.trang); if (trangOpen.has(id)) trangOpen.delete(id); else trangOpen.add(id); page.querySelector('#trangBox').innerHTML = trangLines(); }
      else if (act === 'trang-all') { location.hash = '#/trang'; }
      else if (act === 'pol-add') { ui.polAdd = true; redrawPol(); page.querySelector('[data-addpol] [name=carrier]')?.focus(); }
      else if (act === 'pol-cancel') { ui.polAdd = false; redrawPol(); }
      else if (act === 'pol-save') {
        const row = a.closest('[data-addpol]'); const f = formData(row);
        await api('POST', `/clients/${c.id}/policies`, f); toast('Policy added'); reload();
      } else if (act === 'mid-add') { ui.midAdd = true; ui.midEdit = null; redrawMid(); page.querySelector('[data-mid=new] [name=member_id]')?.focus(); }
      else if (act === 'mid-edit') { ui.midEdit = Number(a.closest('[data-mid]').dataset.mid); ui.midAdd = false; redrawMid(); }
      else if (act === 'mid-cancel') { ui.midAdd = false; ui.midEdit = null; redrawMid(); }
      else if (act === 'mid-save') {
        const row = a.closest('[data-mid]'); const f = formData(row);
        if (!f.member_id.trim()) { row.querySelector('[name=member_id]').focus(); return; }
        if (row.dataset.mid === 'new') await api('POST', `/clients/${c.id}/member-ids`, f); else await api('PUT', '/member-ids/' + row.dataset.mid, f);
        toast('Saved'); reload();
      } else if (act === 'mid-del') {
        if (await confirmBox('Delete Member ID', 'Delete this Member ID?')) { await api('DELETE', '/member-ids/' + a.closest('[data-mid]').dataset.mid); toast('Deleted'); reload(); }
      }
      else if (act === 'notes-all') { const st = (open[c.id] ||= {}); const ys = [...new Set(shownNotes().map((n) => yearOf(n.created_at)))].filter((y) => y < FOLD_BEFORE); const all = ys.every((y) => st[y]); for (const y of ys) st[y] = !all; page.querySelector('#notes').innerHTML = notesTable(shownNotes(), c.id); }
      else if (act === 'toggle-year') { const st = (open[c.id] ||= {}); st[a.dataset.y] = !st[a.dataset.y]; page.querySelector('#notes').innerHTML = notesTable(shownNotes(), c.id); }
      else if (act === 'all-notes') { showAllNotes[c.id] = !showAllNotes[c.id]; reload(); }
      else if (act === 'own-notes') personNotesModal(c, d, d.persons.find((p) => String(p.id) === a.closest('tr').dataset.pid), reload);
      else if (act === 'toggle-member') { a.closest('tr').nextElementSibling.classList.toggle('hidden'); a.textContent = a.textContent === 'details' ? 'hide' : 'details'; }
      else if (act === 'edit-note') {
        modal('Edit Note', `<textarea name="body" style="min-height:200px">${esc(note.body)}</textarea>`, {
          wide: true, onSubmit: async (f, close) => { await api('PUT', '/notes/' + note.id, { body: f.body.value }); close(); toast('Saved'); reload(); } });
      } else if (act === 'flag-note') { await api('PUT', '/notes/' + note.id, { flagged: true, not_payment: false }); reload(); }
      else if (act === 'notpay-note') { await api('PUT', '/notes/' + note.id, { flagged: false, not_payment: true }); reload(); }
      else if (act === 'del-note') {
        if (await confirmBox('Delete note', 'Delete this note? (It goes to Settings > Trash.)')) { await api('DELETE', '/notes/' + note.id); toast('Note deleted'); reload(); }
      } else if (act === 'add-rem') {
        reminderModal('Add Reminder', '', '', async (r) => { await api('POST', `/notes/${note.id}/reminder`, r); toast('Reminder added'); refreshLists(); reload(); });
      } else if (act === 'edit-rem') {
        reminderModal('Edit Reminder', a.dataset.date, a.dataset.text, async (r) => { await api('PUT', '/reminders/' + a.dataset.id, r); toast('Saved'); refreshLists(); reload(); });
      } else if (act === 'del-rem') {
        if (await confirmBox('Delete reminder', 'Delete this reminder? It will be gone completely.')) { await api('DELETE', '/reminders/' + a.dataset.id); cheer(); toast('Reminder cleared'); refreshLists(); reload(); }
      } else if (act === 'edit-policy') policyModal(c, d.policies.find((p) => String(p.id) === a.dataset.id), reload);
      else if (act === 'del-policy') {
        if (await confirmBox('Delete policy', 'Delete this policy?')) { await api('DELETE', '/policies/' + a.dataset.id); toast('Policy deleted'); reload(); }
      } else if (act === 'del-client') {
        if (await confirmBox('Delete client', `Delete Client # ${c.client_no} (${fullName(P)})? It goes to Settings > Trash.`)) { await api('DELETE', '/clients/' + c.id); toast('Client deleted'); location.hash = '#/clients'; }
      } else if (act === 'convert') convertModal(c, d, reload);
      else if (act === 'move') location.hash = `#/client/${c.id}/edit`;
      else if (act === 'link-members') linkMembersModal(c, d, reload);
      else if (act === 'unlink') {
        if (await confirmBox('Unlink', `Unlink ${a.dataset.name || 'this person'} from the household? Only the link is removed: notes, policies and client files stay exactly as they are.`, 'Unlink')) {
          await api('POST', `/clients/${c.id}/links/${a.closest('tr').dataset.lid}/remove`); toast('Unlinked'); reload();
        }
      }
      else if (act === 'rm-person') removePersonModal(c, d.persons.find((p) => String(p.id) === a.closest('tr').dataset.pid), reload);
      else if (act === 'rm-relation') {
        if (await confirmBox('Remove relation', 'Remove this old-CRM relation from the client?', 'Remove')) { await api('DELETE', `/clients/${c.id}/relations/${a.closest('tr').dataset.rid}`); toast('Removed'); reload(); }
      }
      else if (act === 'delegate') delegateModal({ client_no: P.client_no || c.client_no, carrier: (d.policies[0] || {}).carrier || '' });
    } catch (x) { toast(x.message, true); }
  });
}

function convertModal(c, d, reload) {
  // the next Folder # is filled in (Medicare follows the office folders: another free number can be typed)
  GET('/mc/next-no').then((n) => { const i = document.querySelector('.modal [name=folder_no]'); if (i && !i.value) i.value = n.next; }).catch(() => {});
  modal('Convert to Medicare Client', `
    <p class="muted" style="margin-top:0">Adds Medicare to this client and opens a Medicare folder. Client # ${c.client_no} stays the same.</p>
    <div class="fields">
      <label class="f"><span>Folder # <span class="req">*</span></span><input type="text" name="folder_no" inputmode="numeric" style="max-width:140px" title="The next number is filled in; type the number of the office folder if it is another one"></label>
      <label class="f"><span>Person</span><select name="person_id">${d.persons.map((p) => `<option value="${p.id}">${esc(fullName(p))}</option>`).join('')}</select></label>
      <label class="f"><span>Medicare # <span class="req">*</span></span><input type="text" name="medicare_no"></label>
      <label class="f" style="align-self:end;padding-bottom:9px"><label class="check"><input type="checkbox" name="medi_cal"> Has Medi-Cal</label></label>
    </div>
    <h3 style="margin:22px 0 12px">Medicare policy <span class="muted small" style="font-weight:400">(optional)</span></h3>
    <div class="fields">
      <label class="f"><span>Carrier</span><select name="carrier">${opts(listVals('medicare_carrier'), '')}</select></label>
      <label class="f"><span>Plan type</span><select name="plan_type">${opts(listVals('medicare_plan_type'), '')}</select></label>
      <label class="f"><span>Effective date</span><input type="text" name="effective_date" data-date placeholder="MM/DD/YYYY"></label>
    </div><div class="hint">Carriers marked <span class="orange">*</span> automatically add a note "Check AGA Portal".</div>`, {
    wide: true, submitText: 'Convert',
    onSubmit: async (f, close) => {
      const x = formData(f);
      if (!String(x.folder_no || '').trim()) throw new Error('Folder # is required');
      let r;
      try {
        r = await withFolderConfirm((y) => api('POST', `/clients/${c.id}/convert-medicare`, { person_id: x.person_id, folder_no: x.folder_no, medicare_no: x.medicare_no, medi_cal: x.medi_cal,
          policy: { carrier: x.carrier, plan_type: x.plan_type, effective_date: x.effective_date }, ...y }));
      } catch (e) { if (e.cancelled) return; throw e; }
      close(); toast(`Medicare folder # ${r.folder_no} created`); reload();
    },
  });
}

// "Link members": find other client files (Client # or name), pick who joins this household and the relationship
function linkMembersModal(c, d, reload) {
  const picked = [];   // { client_id, client_no, persons:[{ id, name, dob, on, rel }] }
  const relOpts = (v) => opts(listVals('relationship'), v || '', { blankText: 'Relationship…' });
  const draw = (f) => {
    f.querySelector('[data-picked]').innerHTML = picked.length ? `<table class="t" style="margin-top:6px"><thead><tr><th></th><th>Client #</th><th>Name</th><th>DOB</th><th>Relationship to ${esc(fullName(d.persons[0]))}</th><th></th></tr></thead><tbody>
      ${picked.map((x, i) => x.persons.map((p, j) => `<tr><td><input type="checkbox" data-on="${i}|${j}" ${p.on ? 'checked' : ''}></td><td>${j === 0 ? '#' + x.client_no : ''}</td><td><b>${esc(p.name)}</b>${p.primary ? '' : ' <span class="muted small">(in that household)</span>'}</td>
        <td class="nowrap">${fmtDate(p.dob)}</td><td><select data-rel="${i}|${j}" style="max-width:180px">${relOpts(p.rel)}</select></td>
        <td>${j === 0 ? `<button type="button" class="link danger" data-unpick="${i}">Remove</button>` : ''}</td></tr>`).join('')).join('')}</tbody></table>
      <p class="hint">Only a link: each person keeps their own client file (Client #, notes, policies, member IDs). Nothing is moved or deleted. Unlink any time.</p>` : '<div class="muted small" style="margin-top:6px">Nobody added yet.</div>';
  };
  modal(`Link members to Client # ${c.client_no}`, `
    <div class="searchbar" style="margin-bottom:6px"><input type="text" data-q placeholder="Client # or name" style="max-width:300px"><button type="button" class="btn" data-find>Find</button></div>
    <div data-results></div><h3 style="margin:16px 0 4px">Will join this household</h3><div data-picked></div>`, {
    wide: true, submitText: 'Link members',
    onOpen: (f) => {
      draw(f);
      const q = f.querySelector('[data-q]'); const res = f.querySelector('[data-results]');
      const find = async () => {
        const t = q.value.trim(); if (!t) return;
        res.innerHTML = '<div class="muted small">Searching…</div>';
        try {
          let rows = [];
          if (/^\d+$/.test(t)) { const x = await GET('/clients/no/' + t).catch(() => null); if (x) rows = [{ id: x.id, client_no: x.client_no, first_name: x.first_name, last_name: x.last_name }]; }
          if (!rows.length) rows = (await GET('/clients?q=' + encodeURIComponent(t))).rows || [];
          rows = rows.filter((r) => String(r.id) !== String(c.id)).slice(0, 12);
          res.innerHTML = rows.length ? `<table class="t"><tbody>${rows.map((r) => `<tr><td>#${r.client_no}</td><td><b>${esc(fullName(r))}</b>${r.n_persons > 1 ? ` <span class="muted small">+${r.n_persons - 1} in household</span>` : ''}</td><td class="nowrap">${fmtDate(r.dob)}</td>
            <td class="right">${picked.some((x) => String(x.client_id) === String(r.id)) ? '<span class="muted small">added</span>' : `<button type="button" class="link" data-pick="${r.id}" style="font-weight:700">+ Add</button>`}</td></tr>`).join('')}</tbody></table>`
            : '<div class="muted small">Nothing found (this client is not shown).</div>';
        } catch (x) { res.innerHTML = `<div class="error-box">${esc(x.message)}</div>`; }
      };
      f.querySelector('[data-find]').onclick = find;
      q.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); find(); } });
      f.addEventListener('click', async (e) => {
        const pk = e.target.closest('[data-pick]');
        if (pk) {
          const o = await GET('/clients/' + pk.dataset.pick);
          const have = new Set([...d.persons, ...(d.linked || [])].map((p) => String(p.id)));
          picked.push({ client_id: o.client.id, client_no: o.client.client_no, persons: o.persons.filter((p) => !have.has(String(p.id))).map((p) => ({ id: p.id, name: fullName(p), dob: p.dob, primary: p.is_primary, on: !!p.is_primary, rel: '' })) });
          pk.outerHTML = '<span class="muted small">added</span>'; draw(f); return;
        }
        const up = e.target.closest('[data-unpick]'); if (up) { picked.splice(Number(up.dataset.unpick), 1); draw(f); find(); }
      });
      f.addEventListener('change', (e) => {
        const on = e.target.closest('[data-on]'); if (on) { const [i, j] = on.dataset.on.split('|').map(Number); picked[i].persons[j].on = on.checked; }
        const rl = e.target.closest('[data-rel]'); if (rl) { const [i, j] = rl.dataset.rel.split('|').map(Number); picked[i].persons[j].rel = rl.value; if (rl.value) { picked[i].persons[j].on = true; draw(f); } }
      });
      setTimeout(() => q.focus(), 40);
    },
    onSubmit: async (f, close) => {
      const links = picked.map((x) => ({ client_id: x.client_id, moves: x.persons.filter((p) => p.on).map((p) => ({ person_id: p.id, relationship: p.rel })) })).filter((l) => l.moves.length);
      if (!links.length) throw new Error('Add at least one person (Find, then + Add)');
      if (links.some((l) => l.moves.some((m) => !m.relationship))) throw new Error('Choose the relationship for each ticked person');
      const r = await api('POST', `/clients/${c.id}/link`, { links });
      close(); toast(`${r.people} linked to this household`); reload();
    },
  });
}

function removePersonModal(c, p, reload) {
  modal(`Remove ${fullName(p)} from this household`, `
    <p class="muted" style="margin-top:0">For example after a divorce, or a child moving out. Notes and policies stay with this household.</p>
    <label class="check" style="display:flex;margin-bottom:10px"><input type="radio" name="mode" value="own" checked> &nbsp;Make ${esc(p.first_name || 'them')} their own client (keeps Client # ${p.client_no || ''} and their info)</label>
    ${isAdmin() ? `<label class="check" style="display:flex"><input type="radio" name="mode" value="delete"> &nbsp;Delete this person</label>` : ''}`, {
    submitText: 'Remove', danger: true,
    onSubmit: async (f, close) => {
      const mode = f.querySelector('[name=mode]:checked').value;
      const r = await api('POST', `/clients/${c.id}/persons/${p.id}/remove`, { mode });
      close(); toast(mode === 'delete' ? 'Person deleted' : 'Now their own client');
      if (location.hash.includes('/person/')) location.hash = `#/client/${c.id}`; else reload();
      void r;
    },
  });
}

// "Move to Household": the whole household side by side (like the OBM form), read-only.
export async function householdView(host, id) {
  const d = await GET('/clients/' + id);
  const c = d.client; const P = [...d.persons, ...(d.linked || [])];
  if (location.hash.split('/')[2] === String(id)) setTitle(c.client_no);
  const r = (label, fn) => `<tr><th>${label}</th>${P.map((p) => `<td>${fn(p) || '<span class="faint">—</span>'}</td>`).join('')}</tr>`;
  host.innerHTML = `<div class="page-head"><div><h1>Household · Client # ${c.client_no}</h1>${c.case_no ? `<div class="sub">Covered CA Case # <b>${esc(c.case_no)}</b></div>` : ''}</div>
      <div class="btnrow"><a class="btn" href="#/client/${c.id}">Back to client</a><a class="btn primary" href="#/client/${c.id}/edit">Edit household</a></div></div>
    <div class="table-wrap"><table class="ptable hh"><thead><tr><th></th>${P.map((p, i) => `<th class="pcol">${i === 0 ? 'Primary' : esc(p.relationship || `Person ${i + 1}`)}</th>`).join('')}</tr></thead><tbody>
      ${r('Client #', (p) => (p.link_id ? `<a href="#/client/${p.own_client_id}"><b>${p.client_no || p.own_client_no}</b></a> <span class="faint small">linked</span>` : p.client_no ? `<a href="${p.is_primary ? `#/client/${c.id}` : `#/client/${c.id}/person/${p.id}`}"><b>${p.client_no}</b></a>` : ''))}
      ${r('Name', (p) => `<b>${esc(fullName(p))}</b>`)}
      ${r('DOB', (p) => (p.dob ? `${fmtDate(p.dob)} <span class="muted">(${age(p.dob)})</span>` : ''))}
      ${r('Gender', (p) => esc(p.gender))}${r('Marital Status', (p) => esc(p.marital))}
      ${r('Phone', (p) => esc(fmtPhone(p.phone)))}${r('Phone 2', (p) => esc(fmtPhone(p.phone2)))}
      ${r('Email', (p) => (p.email_np ? '<span class="muted">Not provided</span>' : esc(p.email)))}
      ${r('Address', (p) => address(p))}
      ${r('SSN', (p) => ssnHtml(p.ssn))}
      ${r('US / GC Status', (p) => citizenshipText(p))}
      ${r('Medicare #', (p) => esc(p.medicare_no))}${r('Medi-Cal', (p) => (p.medi_cal ? 'Yes' : ''))}
      ${r('Income', (p) => incomeHtml(p))}
    </tbody></table></div>`;
}
