// Search page: one box (name, phone, address, Client #, Case #, Medicare #, Folder #, e-mail, DOB).
// Household members are listed right under the main person.
import { GET, esc, fmtPhone, fmtDate, money } from './core.js';

let last = '';

export async function searchPage(page, fromUrl) {
  if (fromUrl) last = fromUrl;
  page.innerHTML = `<div class="page-head"><div><h1>Search</h1><div class="sub">OBM clients only (name, phone, address, Client #, Case #, e-mail, DOB). Medicare: use the search on the Medicare tab.</div></div></div>
    <form class="sbox" data-f><input type="search" name="q" value="" placeholder="${last ? esc(last) : 'Name, phone, address, Client #, Case #, e-mail, DOB'}" autocomplete="off" autofocus><button class="btn primary">Search</button></form>
    <div data-res></div>`;
  const form = page.querySelector('[data-f]');
  const res = page.querySelector('[data-res]');
  const run = async (again) => {
    const q = again || form.q.value.trim(); if (!q) return;
    last = q; form.q.value = ''; form.q.placeholder = 'Search again…';   // v74: the box is empty again, ready for the next search
    history.replaceState(null, '', q ? '#/search/' + encodeURIComponent(q) : '#/search');   // keeps the search when you go Back / reload
    res.innerHTML = '<div class="muted small">Searching…</div>';
    const d = await GET('/search?q=' + encodeURIComponent(q));
    if (last !== q) return;
    res.innerHTML = `<div class="sres-head">Client Details <span class="muted small">· ${d.total} found for "<b>${esc(q)}</b>"</span></div>
      ${d.rows.length ? `<div class="table-wrap"><table class="t sres"><thead><tr><th>Client #</th><th>Name</th><th>Type</th><th>Phone</th><th>Address</th><th>City</th><th>Zip Code</th><th>State</th></tr></thead><tbody>
      ${d.rows.map((r) => `<tr class="${r.member ? 'sub' : ''}"><td><a href="${esc(r.href)}">${esc(r.client_no)}</a></td>
        <td class="${r.member ? 'nm' : ''}">${r.member ? `<span class="rel">↳ ${esc(r.relationship || '')}</span>` : ''}<a href="${esc(r.href)}">${esc(r.name)}</a></td>
        <td class="ty">${esc(r.type)}</td><td class="nowrap">${esc(fmtPhone(r.phone))}</td><td>${esc(r.address || '')}</td><td>${esc(r.city || '')}</td><td>${esc(r.zip || '')}</td><td>${esc(r.state || '')}</td></tr>`).join('')}
      </tbody></table></div>` : '<div class="empty">No one found.</div>'}
      ${(d.policies || []).length ? `<div class="sres-head" style="margin-top:26px">Policy Details <span class="muted small">· policy # contains "${esc(q)}"</span></div>
      <div class="table-wrap"><table class="t sres"><thead><tr><th>Policy #</th><th>Holder</th><th>Carrier</th><th>Type</th><th>Tier</th><th class="right">Premium</th><th class="right">Subsidy</th><th class="right">Total</th><th>Eff. Date</th><th>Added By</th></tr></thead><tbody>
      ${d.policies.map((y) => `<tr><td><a href="#/client/${y.client_id}">${esc(y.case_no || '')}</a></td><td><a href="#/client/${y.client_id}">${esc(y.holder)}</a></td><td>${esc(y.carrier || '')}</td><td>${esc(y.plan_type || '')}</td><td>${esc(y.tier || '')}</td>
        <td class="right">${money(y.premium)}</td><td class="right">${money(y.subsidy)}</td><td class="right">${money(y.total)}</td><td class="nowrap">${esc(fmtDate(y.effective_date))}</td><td>${esc(y.created_by || '')}</td></tr>`).join('')}
      </tbody></table></div>` : ''}`;
  };
  form.onsubmit = (e, again) => { e.preventDefault(); run(again).catch(() => { res.innerHTML = '<div class="empty">Could not search - try again.</div>'; }); };
  if (last) form.onsubmit(new Event('submit'), last);
  form.q.focus();
}
