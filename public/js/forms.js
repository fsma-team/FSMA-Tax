// New OBM / Medicare client form and Edit client form.
// Layout: one row per field, one COLUMN per person (like the old "Relative 1..5" table).
// "+ Add person" adds a new column.
import { api, GET, esc, toast, opts, listVals, fmtDate, fullName } from './core.js';
import { policyFields, wireTotal } from './policy.js';

const v = (x) => esc(x ?? '');
const req = ' <span class="req">*</span>';

// ----- the person table -----
const inp = (p, i, k, extra = '') => `<input type="text" data-k="${k}" data-i="${i}" value="${v(p[k])}" ${extra}>`;
const sel = (p, i, k, list, blank = '') => `<select data-k="${k}" data-i="${i}">${opts(list, p[k] || '', { blankText: blank })}</select>`;
const chk = (p, i, k, label) => `<label class="check"><input type="checkbox" data-k="${k}" data-i="${i}" ${p[k] ? 'checked' : ''}> ${label}</label>`;

// US / GC status is ONE dropdown: (blank), US Citizen, US Born, GC, Other
const CS = { '': [null, false], 'US Citizen': ['US', false], 'US Born': ['US', true], GC: ['GC', false], Other: ['Other', false] };
const csOf = (p) => (p.cs !== undefined ? p.cs : p.citizenship === 'US' ? (p.us_born ? 'US Born' : 'US Citizen') : p.citizenship === 'GC' ? 'GC' : p.citizenship === 'Other' ? 'Other' : '');
const MAX_PEOPLE = 8;

// one line per income, the same line number for everybody (SSA sits on the same row as W-2)
const INC_TYPES = [['Wages', 'W-2'], ['1099', '1099'], ['SSA', 'SSA'], ['Other', 'Other']];
function incomeLine(p, i, j) {
  const r = (p.incomes || [])[j] || {};
  let typ = r.type || 'Wages'; let txt = r.text || '';
  if (typ === 'Other' && r.other) {                                   // old data: "Other" + "SSA" -> type SSA; any other name goes in front of the amount
    if (/^\s*ssa\s*$/i.test(r.other)) typ = 'SSA'; else txt = [r.other, r.text].filter(Boolean).join(' - ');
  }
  const off = p.no_income ? 'disabled' : '';
  return `<div class="two"><select data-it="${j}" data-i="${i}" ${off}>${INC_TYPES.map(([val, lab]) => `<option value="${val}" ${val === typ ? 'selected' : ''}>${lab}</option>`).join('')}</select>
    <input type="text" data-ix="${j}" data-i="${i}" value="${v(txt)}" ${off}></div>`;
}

function personTable(persons, o) {
  const P = persons;
  const cs = P.map(csOf);
  const anyRows = (kind) => true; void anyRows;
  const prim = (i, html, other = '') => (i === 0 ? html : other);
  const row = (label, fn, cls = '') => `<tr class="${cls}"><th>${label}</th>${P.map((p, i) => `<td>${fn(p, i)}</td>`).join('')}</tr>`;
  const head = `<tr><th></th>${P.map((p, i) => `<th class="pcol">${i === 0 ? 'Primary' : `Person ${i + 1}`}${p.client_no ? ` <span class="faint">#${p.client_no}</span>` : ''}
    ${p.link_id ? ' <span class="faint small" title="Linked: keeps their own client file">linked</span>' : ''}${i ? ` <button type="button" class="link danger" data-act="rm-person" data-i="${i}">${p.link_id ? 'Unlink' : 'Remove'}</button>` : ''}</th>`).join('')}
    ${P.length < MAX_PEOPLE ? '<th class="slot"><button type="button" class="addperson" data-act="add-person">+ Add person</button></th>' : ''}</tr>`;
  const addr = (k, label) => row(label, (p, i) => inp(p, i, k, 'data-addr'));
  const nLines = Math.max(o.incomeRows || 2, 2, ...P.map((p) => (p.incomes || []).length));
  o.incomeRows = Math.min(nLines, 6);
  const incLines = Array.from({ length: o.incomeRows }, (_, j) => {
    const last = j === o.incomeRows - 1;
    return `<tr class="inc-row"><th>Income ${j + 1}${last && o.incomeRows < 6 ? ' <a class="addlink" data-act="add-income-row">Add</a>' : ''}</th>${P.map((p, i) => `<td>${incomeLine(p, i, j)}</td>`).join('')}</tr>`;
  }).join('');
  const carriers = [...listVals('obm_carrier').map((x) => x.value), 'Not Applied For Insurance'];
  return `<div class="table-wrap"><table class="ptable${P.length > 3 ? ' many' : ''}"><thead>${head}</thead><tbody>
    ${row('Relationship' + req, (p, i) => prim(i, '<span class="faint small">—</span>', sel(p, i, 'relationship', listVals('relationship'), 'Choose…')))}
    ${row('First Name' + req, (p, i) => inp(p, i, 'first_name'))}
    ${row('Middle Name', (p, i) => inp(p, i, 'middle_name'))}
    ${row('Last Name' + req, (p, i) => inp(p, i, 'last_name'))}
    ${addr('address', 'Address' + req)}${addr('city', 'City' + req)}${addr('state', 'State')}${addr('zip', 'Zip Code' + req)}
    ${row('Phone' + req, (p, i) => `<input type="tel" data-k="phone" data-i="${i}" data-phone value="${v(p.phone)}">`)}
    ${row('Phone 2', (p, i) => `<input type="tel" data-k="phone2" data-i="${i}" data-phone value="${v(p.phone2)}">`)}
    ${row('Email' + (o.kind === 'Medicare' ? '' : req), (p, i) => (i === 0
      ? `<div class="mail"><input type="email" data-k="email" data-i="0" value="${v(p.email)}" ${p.email_np ? 'disabled' : ''}>
         <label class="check nomail${p.email_np ? '' : ' need'}${p.email ? ' hidden' : ''}"><input type="checkbox" data-k="email_np" data-i="0" ${p.email_np ? 'checked' : ''}> No email</label></div>`
      : `<input type="email" data-k="email" data-i="${i}" value="${v(p.email)}">`))}
    ${row('Gender', (p, i) => sel(p, i, 'gender', ['Male', 'Female']))}
    ${o.kind === 'Medicare' ? '' : row('Marital Status', (p, i) => prim(i, sel(p, i, 'marital', listVals('marital'))))}
    ${row('DOB', (p, i) => `<input type="text" data-k="dob" data-i="${i}" data-date placeholder="MM/DD/YYYY" value="${v(fmtDate(p.dob))}">`)}
    ${o.noSSN ? '' : row('SSN', (p, i) => `<input type="text" data-k="ssn" data-i="${i}" data-ssn value="${v(p.ssn)}" autocomplete="off">`)}
    ${o.noCitizenship ? '' : row('US / GC Status', (p, i) => `<select data-k="cs" data-i="${i}">${opts(['US Citizen', 'US Born', 'GC', 'Other'], cs[i], { blankText: '' })}</select>`)}
    ${o.noCitizenship ? '' : row('GC # (front)', (p, i) => inp(p, i, 'gc_front', `autocomplete="off" ${cs[i] === 'GC' ? '' : 'disabled'}`))}
    ${o.noCitizenship ? '' : row('GC # (back)', (p, i) => inp(p, i, 'gc_back', `autocomplete="off" ${cs[i] === 'GC' ? '' : 'disabled'}`))}
    ${o.noCitizenship ? '' : row('GC Exp Date', (p, i) => `<input type="text" data-k="gc_exp" data-i="${i}" data-date placeholder="MM/DD/YYYY" value="${v(fmtDate(p.gc_exp))}" ${cs[i] === 'GC' ? '' : 'disabled'}>`)}
    ${o.noCitizenship ? '' : row('Other - specify', (p, i) => inp(p, i, 'cit_other', cs[i] === 'Other' ? '' : 'disabled'))}
    ${o.noCitizenship ? '' : row('Other - document #', (p, i) => inp(p, i, 'cit_other_no', `autocomplete="off" ${cs[i] === 'Other' ? '' : 'disabled'}`))}
    ${o.showMedicare ? row('Medicare #' + (o.kind === 'Medicare' ? req : ''), (p, i) => inp(p, i, 'medicare_no')) : ''}
    ${o.showMedicare ? row('Medi-Cal', (p, i) => chk(p, i, 'medi_cal', 'Has Medi-Cal')) : ''}
    ${o.showIncome ? row('No income', (p, i) => chk(p, i, 'no_income', 'No income')) : ''}
    ${o.showIncome ? incLines : ''}
    ${o.showIncome ? row('Estimated income', (p, i) => inp(p, i, 'est_income', p.no_income ? 'disabled' : '')) : ''}
    ${o.showPlan ? row('Qualified Tiers', (p, i) => sel(p, i, 'plan_tier', listVals('tier'), '')) : ''}
    ${o.showPlan ? row('Premium/Month', (p, i) => inp(p, i, 'plan_premium', 'inputmode="decimal" data-money')) : ''}
    ${o.showPlan ? row('Subsidy/Month', (p, i) => inp(p, i, 'plan_subsidy', 'inputmode="decimal" data-money')) : ''}
    ${o.showPlan ? row('Carrier', (p, i) => sel(p, i, 'plan_carrier', carriers, '')) : ''}
    ${o.showPlan ? row('Plan Type', (p, i) => sel(p, i, 'plan_type', listVals('obm_plan_type'), '')) : ''}
    ${o.showPlan ? row('Effective Date', (p, i) => `<input type="text" data-k="plan_eff" data-i="${i}" data-date placeholder="MM/DD/YYYY" value="${v(fmtDate(p.plan_eff))}">`) : ''}
  </tbody></table></div>`;
}

// read every input back into the persons array
function readAll(box, persons) {
  for (const el of box.querySelectorAll('[data-k][data-i]')) {
    const p = persons[Number(el.dataset.i)]; if (!p) continue;
    p[el.dataset.k] = el.type === 'checkbox' ? el.checked : el.value.trim();
  }
  persons.forEach((p, i) => {
    if (i > 0 && p.email) p.email_np = false;
    if (p.cs !== undefined) { const m = CS[p.cs] || CS['']; p.citizenship = m[0]; p.us_born = m[1]; }
    const lines = [];
    box.querySelectorAll(`select[data-it][data-i="${i}"]`).forEach((s) => {
      const j = s.dataset.it; const text = (box.querySelector(`input[data-ix="${j}"][data-i="${i}"]`)?.value || '').trim();
      lines.push({ type: s.value || 'Wages', other: '', text });
    });
    if (lines.length) p.incomes = lines.filter((r) => r.text);
  });
  return persons;
}

export async function clientForm(page, { kind, id }) {
  let data = null;
  if (id) data = await GET('/clients/' + id);
  const isEdit = !!data;
  const k = isEdit ? (data.client.is_obm ? 'OBM' : 'Medicare') : kind;
  const o = {
    kind: k,
    showMedicare: isEdit ? data.client.is_medicare : kind === 'Medicare',
    showPlan: isEdit ? data.client.is_obm : kind === 'OBM',   // OBM: each person has his own Tier / Premium / Subsidy / Carrier / Plan Type / Eff (not the Policies tab)
    showIncome: isEdit ? data.client.is_obm || data.persons.some((p) => p.incomes?.length) : kind === 'OBM',
    noCitizenship: isEdit ? !data.client.is_obm && !data.persons.some((p) => p.citizenship) : kind === 'Medicare',
    noSSN: isEdit ? !data.client.is_obm && !data.persons.some((p) => p.ssn) : kind === 'Medicare',
  };
  const persons = isEdit ? data.persons.map((p, i) => ({ ...p, ...(i && !p.same_address ? { _manual: { address: 1, city: 1, state: 1, zip: 1 } } : {}) })) : [{ state: 'CA' }];
  // v70c: people LINKED to this household show as extra columns; their own record is edited, they keep their own address / client file
  if (isEdit) for (const p of data.linked || []) persons.push({ ...p, _manual: { address: 1, city: 1, state: 1, zip: 1 } });
  const removed = [];
  const title = isEdit ? `Edit ${fullName(data.persons[0])}` : kind === 'OBM' ? 'New OBM Client' : 'New Medicare Client';
  const back = isEdit ? `#/client/${id}` : kind === 'OBM' ? '#/obm' : '#/medicare';

  page.innerHTML = `
    <div class="page-head"><div><h1>${esc(title)}</h1>${isEdit ? `<div class="sub">Client # ${data.client.client_no}${data.client.case_no ? ` · Covered CA Case # ${esc(data.client.case_no)}` : ''}</div>` : ''}</div>
      <a class="btn" href="${back}">Cancel</a></div>
    <form id="cf" novalidate>
      <div class="error-box hidden"></div>
      <div class="form-section"><h3>Household</h3>
        <div id="people"></div>
        <div class="hint">* Phone, email and address are required for the primary person only. Other people need relationship and name. Their address is copied from the primary person - change it if different.</div>
      </div>
      ${isEdit || kind === 'OBM' ? '' : `<div class="form-section" id="polSec"><h3>Policy <span class="muted small" style="font-weight:400">(optional - it is also added to the client's Policies tab)</span></h3>${policyFields(kind, {}, { caseLast: true })}</div>`}
      <div class="btnrow"><button class="btn primary" type="submit">${isEdit ? 'Save Changes' : 'Create Client'}</button><a class="btn" href="${back}">Cancel</a></div>
    </form>`;

  const form = page.querySelector('#cf');
  const box = page.querySelector('#people');
  const render = (focusSel) => {
    box.innerHTML = personTable(persons, o);
    if (focusSel) box.querySelector(focusSel)?.focus();
  };
  render('[data-k=first_name][data-i="0"]');

  form.addEventListener('click', (e) => {
    const a = e.target.closest('[data-act]'); if (!a) return;
    readAll(box, persons);
    const i = Number(a.dataset.i);
    if (a.dataset.act === 'add-person') {
      if (persons.length >= MAX_PEOPLE) return;
      const at = persons.findIndex((x) => x.link_id); const ix = at < 0 ? persons.length : at;   // new people go before the linked ones
      persons.splice(ix, 0, { address: persons[0].address, city: persons[0].city, state: persons[0].state, zip: persons[0].zip });
      render(`[data-k=relationship][data-i="${ix}"]`);
      box.querySelector('.table-wrap').scrollLeft = 99999;
    } else if (a.dataset.act === 'rm-person') {
      if (persons[i].id) removed.push(persons[i].link_id ? { id: persons[i].id, link_id: persons[i].link_id, remove: true } : { id: persons[i].id, remove: true });
      persons.splice(i, 1); render();
    } else if (a.dataset.act === 'add-income-row') {
      o.incomeRows = Math.min((o.incomeRows || 2) + 1, 6); render(`[data-ix="${o.incomeRows - 1}"][data-i="0"]`);
    }
  });
  wireTotal(form);
  // v70: Tab / Shift+Tab move DOWN the person's column (next line), then on to the top of the next person
  box.addEventListener('keydown', (e) => {
    if (e.key !== 'Tab' || e.ctrlKey || e.altKey || e.metaKey) return;
    const td = e.target.closest('table.ptable tbody td'); if (!td) return;
    const all = [...box.querySelectorAll('table.ptable tbody td')].flatMap((c) =>
      [...c.querySelectorAll('input, select, textarea')]
        .filter((x) => !x.disabled && x.type !== 'hidden' && x.tabIndex !== -1 && x.offsetParent !== null)
        .map((x) => ({ x, col: c.cellIndex })));
    all.forEach((a, n) => { a.n = n; });
    all.sort((a, b) => a.col - b.col || a.n - b.n);              // column by column, top to bottom
    const at = all.findIndex((a) => a.x === e.target); if (at < 0) return;
    const nx = all[at + (e.shiftKey ? -1 : 1)];
    if (!nx) return;                                             // first / last field: normal Tab leaves the table
    e.preventDefault(); nx.x.focus(); if (nx.x.tagName === 'INPUT' && nx.x.type !== 'checkbox') nx.x.select();
  });
  // members' address follows the primary person's address until it is changed by hand
  form.addEventListener('input', (e) => {
    const el = e.target; if (!el.matches('[data-addr]')) return;
    const i = Number(el.dataset.i), k = el.dataset.k;
    if (i > 0) { (persons[i]._manual ||= {})[k] = true; return; }
    for (let j = 1; j < persons.length; j++) {
      if (persons[j]._manual?.[k]) continue;
      const inpEl = box.querySelector(`[data-k=${k}][data-i="${j}"]`); if (inpEl) inpEl.value = el.value;
      persons[j][k] = el.value;
    }
  });
  form.addEventListener('input', (e) => {
    const el = e.target; if (!el.matches('input[data-k=email][data-i="0"]')) return;
    const lab = el.parentElement.querySelector('.nomail'); if (!lab) return;
    const has = !!el.value.trim(); lab.classList.toggle('hidden', has);
    if (has) lab.querySelector('input').checked = false;
    lab.classList.toggle('need', !lab.querySelector('input').checked);
  });
  form.addEventListener('change', (e) => {
    const kk = e.target.dataset.k;
    if (['cs', 'no_income', 'email_np'].includes(kk)) {
      readAll(box, persons);
      if (kk === 'email_np' && e.target.checked) persons[Number(e.target.dataset.i)].email = '';
      render();
    }
  });

  form.onsubmit = async (e) => {
    e.preventDefault();
    readAll(box, persons);
    const err = form.querySelector('.error-box'); err.classList.add('hidden');
    box.querySelectorAll('.bad').forEach((x) => x.classList.remove('bad'));
    const missing = [];
    const need = (i, key, label) => { if (!String(persons[i][key] || '').trim()) { box.querySelector(`[data-k=${key}][data-i="${i}"]`)?.classList.add('bad'); missing.push(label); } };
    need(0, 'first_name', 'First name'); need(0, 'last_name', 'Last name');
    if (!isEdit) {
      need(0, 'phone', 'Phone'); need(0, 'address', 'Street'); need(0, 'city', 'City'); need(0, 'zip', 'Zip');
      if (k === 'OBM' && !persons[0].email && !persons[0].email_np) { box.querySelector('[data-k=email][data-i="0"]').classList.add('bad'); missing.push('Email (or tick Not provided)'); }
      if (k === 'Medicare') need(0, 'medicare_no', 'Medicare #');
    }
    persons.slice(1).forEach((p, j) => { const i = j + 1; need(i, 'relationship', `Person ${i + 1} relationship`); need(i, 'first_name', `Person ${i + 1} first name`); need(i, 'last_name', `Person ${i + 1} last name`); });
    const fd = {}; for (const el of form.querySelectorAll('[name]')) fd[el.name] = el.value.trim();
    if (fd.case_no && !/^\d{10}$/.test(fd.case_no)) { form.querySelector('[name=case_no]').classList.add('bad'); missing.push('Case # must be 10 digits'); }
    if (missing.length) { err.textContent = 'Please check: ' + missing.join(', '); err.classList.remove('hidden'); window.scrollTo({ top: 0, behavior: 'smooth' }); return; }
    const ps = persons.map((p, i) => {
      const x = { ...p, incomes: p.no_income ? [] : (p.incomes || []).filter((r) => r.text || r.other) };
      delete x.cs;
      if (i > 0 && !x.link_id) {
        const same = ['address', 'city', 'state', 'zip'].every((f) => String(x[f] || '').trim() === String(persons[0][f] || '').trim());
        x.same_address = same;
        if (same) { delete x.address; delete x.city; delete x.state; delete x.zip; }
      }
      delete x._manual;
      return x;
    });
    const btn = form.querySelector('[type=submit]'); btn.disabled = true;
    try {
      if (isEdit) {
        const body = { persons: [...ps, ...removed] };
        await api('PUT', '/clients/' + id, body);
        toast('Saved'); location.hash = '#/client/' + id;
      } else {
        // OBM: the plan lines stay on each person (like Edit); nothing is added to the Policies tab
        const policy = kind === 'OBM' ? null : { case_no: fd.case_no, carrier: fd.carrier, plan_type: fd.plan_type, tier: fd.tier,
          effective_date: fd.effective_date, premium: fd.premium, subsidy: fd.subsidy };
        const r = await api('POST', '/clients', { kind, persons: ps, policy });
        toast(`Client # ${r.client_no} created`); location.hash = '#/client/' + r.id;
      }
    } catch (x) { err.textContent = x.message; err.classList.remove('hidden'); window.scrollTo({ top: 0, behavior: 'smooth' }); }
    finally { btn.disabled = false; }
  };
}

