// Policy fields used on the client page (Policies tab) and in the New client forms.
// Left: (Type), Case #, Carrier, Plan Type, Tier.  Right: Effective Date, Premium, Subsidy, Total (auto).
// In the New client form Case # goes to the bottom of the left column (caseLast).
import { esc, opts, listVals, fmtDate } from './core.js';

export function policyFields(kind, p = {}, { showType = false, caseLast = false } = {}) {
  const isMed = kind === 'Medicare';
  const total = (Number(p.premium) || 0) + (Number(p.subsidy) || 0);
  const caseField = isMed ? '' : `<label class="f"><span>Case #</span><input type="text" name="case_no" inputmode="numeric" maxlength="10" placeholder="10 digits" value="${esc(p.case_no || '')}"></label>`;
  return `<div class="pcols">
    <div>
      ${showType ? `<label class="f"><span>Type</span><select name="kind">${opts(['OBM', 'Medicare'], kind, { blank: false })}</select></label>` : ''}
      ${caseLast ? '' : caseField}
      <label class="f"><span>Carrier</span><select name="carrier">${opts(listVals(isMed ? 'medicare_carrier' : 'obm_carrier'), p.carrier || '')}</select></label>
      <label class="f"><span>Plan Type</span><select name="plan_type">${opts(listVals(isMed ? 'medicare_plan_type' : 'obm_plan_type'), p.plan_type || '')}</select></label>
      ${isMed ? '' : `<label class="f"><span>Qualified Tier</span><select name="tier">${opts(listVals('tier'), p.tier || '')}</select></label>`}
      ${caseLast ? caseField : ''}
      <label class="f"><span>Notes</span><input type="text" name="note" maxlength="200" value="${esc(p.note || '')}"></label>
    </div>
    <div>
      <label class="f"><span>Effective Date</span><input type="text" name="effective_date" data-date placeholder="MM/DD/YYYY" value="${esc(fmtDate(p.effective_date))}"></label>
      <label class="f"><span>Premium</span><input type="text" name="premium" inputmode="decimal" value="${esc(p.premium ?? '')}" data-money></label>
      ${isMed ? '' : `<label class="f"><span>Subsidy</span><input type="text" name="subsidy" inputmode="decimal" value="${esc(p.subsidy ?? '')}" data-money></label>
      <label class="f"><span>Total</span><input type="text" data-total readonly tabindex="-1" value="${total ? '$' + total.toFixed(2) : ''}" style="background:#f7f7f7;font-weight:700"></label>`}
    </div>
  </div>${isMed ? '<div class="hint">Carriers marked <span class="orange">*</span> automatically add a note "Check AGA Portal". Medicare Advantage puts Premium at $0 (you can change it).</div>' : ''}`;
}

// keeps "Total" = Premium + Subsidy while typing; Medicare Advantage -> Premium $0
export function wireTotal(root) {
  const recalc = (box) => {
    const n = (sel) => Number(String(box.querySelector(sel)?.value || '').replace(/[$,\s]/g, '')) || 0;
    const t = n('[name=premium]') + n('[name=subsidy]');
    const out = box.querySelector('[data-total]'); if (out) out.value = t ? '$' + t.toFixed(2) : '';
  };
  root.addEventListener('input', (e) => {
    if (!e.target.matches('[data-money]')) return;
    const box = e.target.closest('.pcols'); if (box) recalc(box);
  });
  root.addEventListener('change', (e) => {
    if (e.target.name !== 'plan_type' || e.target.value !== 'Medicare Advantage') return;
    const box = e.target.closest('.pcols'); const prem = box?.querySelector('[name=premium]');
    if (prem && !prem.value.trim()) { prem.value = '0'; recalc(box); }
  });
}
