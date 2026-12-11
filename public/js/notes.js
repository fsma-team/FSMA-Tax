// v86: notes pop-up of a Resolution / ITIN / Trust / Life & IRA line (like the notes of a client):
// add a note (+ Remind on), edit / delete your own notes (admin: all), and the "Dates log" of the line at the bottom.
import { state, api, GET, esc, toast, confirmBox, fmtDate, fmtDateTime, isAdmin, isMine, smartDate } from './core.js';

const yearOf = (ts) => new Date(ts).toLocaleDateString('en-US', { timeZone: 'America/Los_Angeles', year: 'numeric' });
const dayOf = (ts) => new Date(ts).toLocaleDateString('en-CA', { timeZone: 'America/Los_Angeles' });

// Note button of a line: count + the last note (grey dashed "+ note" when there is none)
// v88: flat = no box (Resolution table, same row height as Plannings)
export function notePill(r, flat) {
  const n = r.note_n || 0;
  const red = r.note_last_sys === 'cancel' || r.note_last_sys === 'resent';
  return `<button type="button" class="${flat ? 'nflat' : 'nbtn'} ${n ? '' : 'empty'}" data-a="notes" title="${n ? esc(r.note_last || '') : 'Add a note'}">${n ? `<span class="nn">${n}</span><span class="last ${red ? 'redtxt' : ''}">${esc(r.note_last || '')}</span>` : '+ note'}</button>`;
}

// "Remind on" box: the usual calendar (icon at the right) + quick typing 1114 / 11/14 / 111426 / 11/14/26
document.addEventListener('focusout', (e) => {
  const el = e.target; if (!el.matches?.('input[data-smart]')) return;
  const t = el.value.trim(); if (!t) return;
  try { const iso = smartDate(t); if (iso) el.value = fmtDate(iso); el.classList.remove('bad'); } catch { el.classList.add('bad'); }
});
const remISO = (el) => {
  const t = el.value.trim(); if (!t) return '';
  const full = t.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/); if (full) return `${full[3]}-${full[1].padStart(2, '0')}-${full[2].padStart(2, '0')}`;   // an old date kept as it is
  try { return smartDate(t); } catch (x) { el.classList.add('bad'); el.focus(); throw x; }
};

export async function notesPop(k, id, onChange) {
  let d = await GET(`/rnotes/${k}/${id}`);
  let editId = null; let changed = false;
  const ov = document.createElement('div'); ov.className = 'overlay';
  ov.innerHTML = `<div class="modal rn-modal"><h2><span data-t></span><button type="button" class="rn-x" data-x aria-label="Close">×</button></h2><div class="rn-body"></div></div>`;
  document.body.appendChild(ov);
  const close = () => { ov.remove(); document.removeEventListener('keydown', onKey); if (changed) onChange?.(); };
  const onKey = (e) => { if (e.key === 'Escape' && !document.querySelector('.calbox')) close(); };
  document.addEventListener('keydown', onKey);
  ov.addEventListener('mousedown', (e) => { if (e.target === ov) close(); });
  const body = ov.querySelector('.rn-body');
  const meta = (r) => {
    if (k === 'res') return `Request ${fmtDate(r.req_date)} · ${r.fees !== null ? '$' + Number(r.fees).toLocaleString('en-US') : 'no fee'}${r.pay_status === 'Prepay' ? ' (prepaid $' + Number(r.prepaid).toLocaleString('en-US') + ')' : r.pay_status === 'Paid in full' ? ' (paid in full)' : ''} · ${esc(r.status)}${r.tax_id4 ? ' · Tax ID •' + esc(r.tax_id4) : ''}${r.phone ? ' · ' + esc(r.phone) : ''}${r.resolver ? ' · Resolver ' + esc(r.resolver) : ''}`;
    if (k === 'itin') return `ITIN · Mailed ${fmtDate(r.mailed) || '—'}${r.by_agent ? ' · By ' + esc(r.by_agent) : ''}${r.tracking ? ' · Tracking ' + esc(r.tracking) : ''}`;
    if (k === 'trust') return `${esc(r.kind || '')} · ${fmtDate(r.trust_date)}${r.peter ? ' · Peter take care' : ''}`;
    return `Life &amp; IRA · ${esc(r.class || '')} · ${r.premium !== null ? '$' + Number(r.premium).toLocaleString('en-US') : ''} · ${esc(r.agent || '')} · ${esc(r.status || '')}`;
  };
  const can = (n) => isAdmin() || isMine(n);
  // v88: Dates log on one line, oldest first: "11/02 intake · 11/10 pending · 11/20 done" (hover = who / the full text)
  const logLine = (kk, lg) => {
    const items = [];
    for (const x of [...lg].reverse()) {
      let t = x.text; let cls = '';
      if (kk === 'res') {
        if (x.kind === 'date' && x.fact === 'Request date') continue;   // in the line above
        if (x.kind === 'pay') cls = 'lg-pay';   // v89: "prepaid $150", "paid remaining $450"
        if (x.kind === 'create') { t = String(x.status || 'Intake').toLowerCase(); cls = 'lg-' + (x.status || 'Intake'); }
        else if (/^(Intake|Pending|Done|Cancelled)$/.test(x.kind)) { t = x.kind.toLowerCase(); cls = 'lg-' + x.kind; }
        else if (x.kind === 'date' && x.fact === 'Done') { if (lg.some((y) => y.kind === 'Done' && y.day === x.day)) continue; t = 'done'; cls = 'lg-Done'; }
        else if (x.field === 'fees') t = `fees ${x.to !== null ? '$' + Number(x.to).toLocaleString('en-US') : '—'}`;
        else if (x.field) t = `${x.field === 'req_date' ? 'request' : x.field === 'tax_id4' ? 'tax ID' : x.field} ${x.field === 'req_date' && x.to ? fmtDate(x.to).slice(0, 5) : x.to ?? '—'}`;
      } else if (/^(Intake|Pending|Done)$/.test(x.kind)) cls = 'lg-' + x.kind;
      // v89: the same day on one item: "11/08 intake & prepaid $150"
      const tip = `${x.by ? esc(x.by) : ''}${t !== x.text ? (x.by ? ' · ' : '') + esc(x.text) : ''}`;
      const last = items[items.length - 1];
      if (last && last.day === x.day) { last.parts.push(`<span class="${cls}">${esc(t)}</span>`); if (tip) last.tips.push(tip); }
      else items.push({ day: x.day, parts: [`<span class="${cls}">${esc(t)}</span>`], tips: tip ? [tip] : [] });
    }
    const html = items.map((it) => `<span class="it" title="${esc(fmtDate(it.day))}${it.tips.length ? ' · ' + it.tips.join(' · ') : ''}"><b>${fmtDate(it.day).slice(0, 5)}</b>${it.parts.join(' <span class="amp">&amp;</span> ')}</span>`);
    return `<div class="rn-log88"><span class="h">Dates log</span>${html.length ? html.join('') : '<span class="muted">Nothing yet.</span>'}</div>`;
  };
  // v89: keep what is typed in the Add box when the list redraws (Edit / Save / Del of a note below)
  let draftC = ''; let draftR = '';
  const draw = (clearDraft) => {
    const r = d.rec;
    const c0 = body.querySelector('[data-c]'); const r0 = body.querySelector('[data-r]');
    if (clearDraft) { draftC = ''; draftR = ''; } else if (c0) { draftC = c0.value; draftR = r0?.value || ''; }
    ov.querySelector('[data-t]').textContent = `Notes · ${r.label} · ${r.who}${k === 'la' && r.policy_no ? ' · ' + r.policy_no : ''}`;
    const list = [...d.notes].reverse();
    const log = d.log.map((x) => ({ ...x, day: x.day || dayOf(x.at) })).sort((a, b) => (b.day + (b.at || '')).localeCompare(a.day + (a.at || '')));
    body.innerHTML = `<div class="small muted rn-meta">${meta(r)}</div>
      <div class="rn-add"><label><span>Note</span><textarea data-c rows="2" placeholder="Add a note…">${esc(draftC)}</textarea></label>
        <label><span>Remind on</span><input type="text" data-date data-quick data-smart data-r placeholder="mmddyy" autocomplete="off" value="${esc(draftR)}"></label>
        <button type="button" class="btn green" data-add>Add note</button></div>
      ${list.length ? `<div class="table-wrap"><table class="t notes-t rn-t"><thead><tr><th style="width:56px">Year</th><th>Comment</th><th style="width:110px">Remind On</th><th style="width:104px">Created On</th><th style="width:110px">Added By</th><th style="width:90px"></th></tr></thead><tbody>
        ${list.map((n) => (String(n.id) === String(editId)
    ? `<tr data-n="${n.id}" class="rn-ed"><td>${yearOf(n.created_at)}</td><td><textarea data-ec rows="3">${esc(n.body)}</textarea></td><td colspan="2"><input type="text" data-date data-quick data-smart data-er value="${esc(fmtDate(n.remind_on))}" placeholder="mmddyy"></td><td>${esc(n.created_by || '')}</td>
          <td class="right nowrap"><button type="button" class="link" data-sv>Save</button> · <button type="button" class="link" data-cx>Esc</button></td></tr>`
    : `<tr data-n="${n.id}"><td>${yearOf(n.created_at)}</td><td class="note-body">${esc(n.body).replace(/\n/g, '<br>')}${n.sys === 'old' ? ' <span class="oldtag" title="Moved from the old Note box">note cũ</span>' : ''}${n.updated_at ? `<span class="edited">edited ${fmtDate(dayOf(n.updated_at))}${n.updated_by && n.updated_by !== n.created_by ? ' by ' + esc(n.updated_by) : ''}</span>` : ''}</td>
          <td>${n.remind_on ? `<span class="${n.rem_done ? 'faint' : 'rem-o'}" title="${n.rem_done ? 'Reminder done' : ''}">${fmtDate(n.remind_on)}${n.rem_done ? ' ✓' : ''}</span>` : ''}</td>
          <td title="${esc(fmtDateTime(n.created_at))}">${fmtDate(dayOf(n.created_at))}</td><td>${esc(n.created_by || '')}</td>
          <td class="right nowrap small">${can(n) ? '<button type="button" class="link" data-e>Edit</button> <button type="button" class="link danger" data-d>Del</button>' : ''}</td></tr>`)).join('')}
      </tbody></table></div>` : '<div class="muted">No notes yet.</div>'}
      ${logLine(k, log)}`;
  };
  const reload = async (clearDraft) => { d = await GET(`/rnotes/${k}/${id}`); changed = true; draw(clearDraft); };
  draw();
  setTimeout(() => body.querySelector('[data-c]')?.focus(), 30);
  ov.addEventListener('click', async (e) => {
    if (e.target.closest('[data-x]')) { close(); return; }
    const b = e.target.closest('button'); if (!b) return;
    const tr = b.closest('tr[data-n]'); const nid = tr?.dataset.n;
    try {
      if ('add' in b.dataset) {
        const text = body.querySelector('[data-c]').value.trim(); if (!text) { body.querySelector('[data-c]').focus(); return; }
        const rem = remISO(body.querySelector('[data-r]'));
        b.disabled = true;
        await api('POST', `/rnotes/${k}/${id}`, { body: text, remind_on: rem });
        toast(rem ? `Note added · reminder ${fmtDate(rem)}` : 'Note added'); await reload(true);
      } else if ('e' in b.dataset) { editId = nid; draw(); tr.closest('tbody')?.querySelector('[data-ec]')?.focus(); body.querySelector('[data-ec]')?.focus(); }
      else if ('cx' in b.dataset) { editId = null; draw(); }
      else if ('sv' in b.dataset) {
        const text = tr.querySelector('[data-ec]').value.trim(); if (!text) return;
        await api('PUT', `/rnotes/${nid}`, { body: text, remind_on: remISO(tr.querySelector('[data-er]')) });
        editId = null; toast('Saved'); await reload();
      } else if ('d' in b.dataset) {
        if (!(await confirmBox('Delete note', 'Delete this note?'))) return;
        await api('DELETE', `/rnotes/${nid}`); toast('Deleted'); await reload();
      }
    } catch (x) { b.disabled = false; toast(x.message, true); }
  });
  void state;
}
