// Settings > Import Medicare folders: (0) download what the web has for the local tool, (2) upload the tool's result.
import { api, GET, esc, toast, confirmBox } from './core.js';

const BATCH = 25;

function download(name, text) {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([text], { type: 'application/json' }));
  a.download = name; document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 2000);
}

export async function mcImportPage(el) {
  el.innerHTML = `<div class="card"><h2>Step 0 - Export for the tool</h2>
    <p class="muted" style="margin-top:0">Downloads the Medicare folders that are on the web now (Folder #, name, DOB, Medicare #, Member IDs, applications). No notes, no SSN.
    Give this file to the local tool so it can match the computer folders. Download a fresh one right before each run.</p>
    <button class="btn" id="exp">Download medicare-folders-export.json</button></div>
  <div class="card"><h2>Step 2 - Import the tool's result</h2>
    <p class="muted" style="margin-top:0">Pick <b>medicare-import-result.json</b> made by the tool. Nothing is saved until you press Import.
    Only empty fields are filled, nothing is overwritten, and running it again does not add anything twice.
    The file contains note text that is not encrypted yet (the web encrypts it) - keep it on your computer and delete it when done.</p>
    <input type="file" id="file" accept=".json,application/json"><div id="out" style="margin-top:18px"></div></div>`;

  el.querySelector('#exp').onclick = async (e) => {
    e.target.disabled = true;
    try { const d = await GET('/admin/mc-export'); download('medicare-folders-export.json', JSON.stringify(d)); toast(`${d.folders.length} folders exported`); }
    catch (x) { toast(x.message, true); }
    e.target.disabled = false;
  };

  const out = el.querySelector('#out');
  el.querySelector('#file').onchange = async (e) => {
    const f = e.target.files[0]; if (!f) return;
    let d;
    try { d = JSON.parse(await f.text()); } catch { out.innerHTML = '<div class="error-box">This is not a JSON file.</div>'; return; }
    if (d.format !== 'pb-medicare-import' || !Array.isArray(d.folders)) { out.innerHTML = '<div class="error-box">This is not a result file from the Medicare tool.</div>'; return; }
    const fl = d.folders;
    const n = (k) => fl.reduce((a, x) => a + (Array.isArray(x[k]) ? x[k].length : 0), 0);
    const created = fl.filter((x) => x.match === 'new').length;
    const ren = fl.filter((x) => x.rename === true);
    const fixA = fl.filter((x) => x.fix_address && x.fix_address.address);
    const pay = fl.reduce((a, x) => a + (x.notes || []).filter((y) => y.payment).length, 0);
    out.innerHTML = `<table class="t" style="max-width:560px"><tbody>
      <tr><td>Database</td><td>${d.db === 'old' ? 'Old' : 'New'} (${esc(d.created || '')})</td></tr>
      <tr><td>Folders in the file</td><td><b>${fl.length}</b></td></tr>
      <tr><td>New folders (number + X)</td><td>${created}</td></tr>
      <tr><td>Existing folders (empty fields only)</td><td>${fl.length - created}</td></tr>
      <tr><td>Names fixed on the web</td><td>${ren.length}${ren.length ? `<div class="small muted">${ren.slice(0, 30).map((x) => `${esc(x.folder_no + (x.sfx || ''))}: ${esc(x.web_name || '')} &rarr; ${esc(x.name)}`).join('<br>')}${ren.length > 30 ? '<br>…' : ''}</div>` : ''}</td></tr>
      <tr><td>Addresses fixed on the web</td><td>${fixA.length}${fixA.length ? `<div class="small muted">${fixA.slice(0, 30).map((x) => `${esc(x.folder_no + (x.sfx || ''))}: ${esc(x.web_address || '')} &rarr; ${esc(x.fix_address.address)}`).join('<br>')}${fixA.length > 30 ? '<br>…' : ''}</div>` : ''}</td></tr>
      <tr><td>Applications</td><td>${n('apps')}</td></tr>
      <tr><td>Notes</td><td>${n('notes')}</td></tr>
      <tr><td>Member IDs</td><td>${n('member_ids')}</td></tr>
      <tr><td>Empty fields to fill</td><td>${['address', 'dob', 'medicare_no', 'phone'].map((k) => `${{ address: 'Address', dob: 'DOB', medicare_no: 'Medicare #', phone: 'Phone' }[k]}: <b>${fl.filter((x) => x.fill && x.fill[k]).length}</b>`).join(' &nbsp;·&nbsp; ')}
        <div class="small muted">Only fields that are empty on the web are filled.</div></td></tr></tbody></table>
      <p class="muted small">The web decides itself which notes are payment info and which applications are already on the tracker.</p>
      <button class="btn primary" id="go">Import</button> <span class="muted" id="st"></span><div id="res" style="margin-top:16px"></div>`;
    const go = out.querySelector('#go'); const st = out.querySelector('#st'); const res = out.querySelector('#res');
    go.onclick = async () => {
      go.disabled = true; e.target.disabled = true;
      const tot = { created: 0, renamed: 0, address_fixed: 0, filled_fields: 0, apps_added: 0, apps_skipped: 0, notes_added: 0, notes_skipped: 0, payment_notes: 0, member_ids_added: 0, files_added: 0 };
      const warnings = []; const failed = []; const filled = {}; const addrList = []; let personsFilled = 0;
      for (let k = 0; k < fl.length; k += BATCH) {
        const part = fl.slice(k, k + BATCH);
        st.textContent = `Sending ${Math.min(k + BATCH, fl.length)} / ${fl.length}…`;
        try {
          const r = await api('POST', '/admin/mc-import', { folders: part });
          for (const key of Object.keys(tot)) tot[key] += r[key] || 0;
          warnings.push(...(r.warnings || []));
          for (const [k, v] of Object.entries(r.filled || {})) filled[k] = (filled[k] || 0) + v;
          addrList.push(...(r.address_folders || [])); personsFilled += r.client_persons_filled || 0;
        } catch (x) { failed.push(`Folders ${k + 1}-${k + part.length}: ${x.message}`); }
      }
      st.textContent = '';
      res.innerHTML = `<div class="tiles"><div class="tile"><div class="n">${tot.created}</div><div class="l">Folders created</div></div>
        <div class="tile"><div class="n">${tot.renamed}</div><div class="l">Names fixed</div></div>
        <div class="tile"><div class="n">${tot.address_fixed}</div><div class="l">Addresses fixed</div></div>
        <div class="tile"><div class="n">${tot.apps_added}</div><div class="l">Applications added (${tot.apps_skipped} already there)</div></div>
        <div class="tile"><div class="n">${tot.notes_added}</div><div class="l">Notes added (${tot.notes_skipped} already there, ${tot.payment_notes} payment)</div></div>
        <div class="tile"><div class="n">${tot.member_ids_added}</div><div class="l">Member IDs added</div></div>
        <div class="tile"><div class="n">${filled.address || 0}</div><div class="l">Addresses filled</div></div>
        <div class="tile"><div class="n">${tot.filled_fields}</div><div class="l">Empty fields filled (DOB ${filled.dob || 0}, Medicare # ${filled.medicare_no || 0}, phone ${filled.phone || 0})</div></div></div>
        ${personsFilled ? `<p class="small muted">${personsFilled} linked OBM client(s) got the same info in Personal Details.</p>` : ''}
        ${addrList.length ? `<details style="margin-top:10px"><summary class="small">Folders that got an address (${addrList.length})</summary><div class="small muted" style="columns:3;margin-top:6px">${addrList.map(esc).join('<br>')}</div></details>` : ''}`
        + (warnings.length ? `<div class="error-box" style="margin-top:10px">${warnings.length} warning(s):<br>${warnings.slice(0, 50).map(esc).join('<br>')}</div>` : '')
        + (failed.length ? `<div class="error-box" style="margin-top:10px">${failed.length} batch(es) failed - nothing from them was saved. Fix and run the same file again (safe):<br>${failed.map(esc).join('<br>')}</div>` : '<p class="muted small" style="margin-top:12px">Done. Delete the result file from your computer.</p>');
      toast(failed.length ? 'Finished with errors' : 'Done', !!failed.length);
      go.disabled = false; e.target.disabled = false;
    };
  };
  cleanupCard(el);
}

// Step 3 (one time): keep only the new numbering. Old folders are deleted for good (they stay on the office computer).
function cleanupCard(el) {
  el.insertAdjacentHTML('beforeend', `<div class="card"><h2>Step 3 - Remove the old folders (one time)</h2>
    <p class="muted" style="margin-top:0">Pick the <b>medicare-import-result.json</b> of the NEW folders (1-263). Folders in that file, and folders made on the web after it, are kept.
    Every other Medicare folder (old numbering) is <b>deleted for good</b> with its applications and notes. Nothing is deleted until you press Apply.</p>
    <input type="file" id="cfile" accept=".json,application/json"><div id="cout" style="margin-top:16px"></div></div>`);
  const out = el.querySelector('#cout');
  el.querySelector('#cfile').onchange = async (e) => {
    const f = e.target.files[0]; if (!f) return;
    let d; try { d = JSON.parse(await f.text()); } catch { out.innerHTML = '<div class="error-box">This is not a JSON file.</div>'; return; }
    if (d.format !== 'pb-medicare-import' || !Array.isArray(d.folders)) { out.innerHTML = '<div class="error-box">This is not a result file from the Medicare tool.</div>'; return; }
    out.innerHTML = '<div class="muted">Checking…</div>';
    let p;
    try { p = await api('POST', '/admin/mc-cleanup/preview', { created: d.created, keep: d.folders.filter((x) => x.match !== 'skip').map((x) => ({ folder_no: x.folder_no, sfx: x.sfx, name: x.name })) }); }
    catch (x) { out.innerHTML = `<div class="error-box">${esc(x.message)}</div>`; return; }
    // old folders sitting on a number of the new range (e.g. 263): shown apart, kept unless you choose Delete
    const inRange = new Set((p.missing || []).filter((m) => m.what === 'old').map((m) => String(m.id)));
    const openOld = p.old.filter((x) => x.open_apps > 0 && !inRange.has(String(x.id))); const rangeOld = p.old.filter((x) => inRange.has(String(x.id)));
    const restOld = p.old.filter((x) => !x.open_apps && !inRange.has(String(x.id)));
    const act = (name, opts, def) => `<select data-${name} style="width:auto">${opts.map(([v, l]) => `<option value="${v}" ${v === def ? 'selected' : ''}>${l}</option>`).join('')}</select>`;
    out.innerHTML = `<div class="tiles"><div class="tile"><div class="n">${p.keep}</div><div class="l">New folders kept</div></div>
        <div class="tile"><div class="n">${p.old.length}</div><div class="l">Old folders</div></div>
        <div class="tile"><div class="n">${p.wrong.length}</div><div class="l">Lines with another person's name</div></div>
        <div class="tile"><div class="n">${p.new_max}</div><div class="l">Highest new Folder #</div></div></div>
      ${(p.odd_fix || []).length ? `<h3>Folder # with an extra digit (${p.odd_fix.length}) - back to 3 digits</h3><p class="small muted">Done last, after the old folders are deleted. Same person already on the 3-digit number = the two folders are merged (lines, notes, member IDs).</p>
        <table class="t"><thead><tr><th>Folder</th><th>Name</th><th>Now on that number</th><th>What to do</th></tr></thead><tbody>${p.odd_fix.map((x) => `<tr data-xid="${x.id}"><td>${esc(x.folder)}</td><td><b>${esc(x.name)}</b></td>
          <td>${x.status === 'free' ? '<span class="muted">nobody</span>' : x.status === 'same' ? `${esc(x.target_name)} <span class="b-med small">same person - merge</span>` : x.status === 'old' ? `${esc(x.target_name)} <span class="muted small">(old folder, deleted first)</span>` : `<b>${esc(x.target_name)}</b> <span class="b-red small">another person - type another #</span>`}</td>
          <td>${act('xact', [['fix', 'Change to'], ['leave', 'Leave as is']], 'fix')} <input type="text" data-xno value="${x.status === 'taken' ? '' : x.target}" placeholder="new #" style="width:80px"></td></tr>`).join('')}</tbody></table>` : ''}
      ${p.keep_list.length ? `<p class="small muted">Also kept (made on the web after the file): ${p.keep_list.map((x) => `${esc(x.folder)} ${esc(x.name)}`).join(', ')}</p>` : ''}
      ${(p.missing || []).length ? `<p class="small"><b>Folder # not in the kept list (${p.missing.length}):</b> ${p.missing.map((m) => { const o = (p.odd_fix || []).find((x) => x.target === m.n); return `${m.n}${m.name ? ' ' + esc(m.name) : ''} <span class="muted">(${o && m.what === 'none' ? `${esc(o.folder)} ${esc(o.name)} goes here` : { old: 'old folder - see below', check: 'different name - kept', 'in file, not on web': 'in the file but not on the web', none: 'not used' }[m.what]})</span>`; }).join(', ')}</p>` : `<p class="small"><b>No missing numbers</b> between 1 and ${p.new_max}.</p>`}
      ${rangeOld.length ? `<h3>Old folders on a number of the new range (${rangeOld.length})</h3><p class="small muted">Kept with the same Folder # unless you choose Delete.</p>
        <table class="t"><thead><tr><th>Folder</th><th>Name</th><th>Apps</th><th>Last app</th><th>What to do</th></tr></thead><tbody>${rangeOld.map((x) => `<tr data-rid="${x.id}" data-rno="${esc(x.folder)}"><td>${esc(x.folder)}</td><td><b>${esc(x.name)}</b></td><td>${x.apps}</td><td>${esc(x.last_app || '')}</td>
          <td>${act('ract', [['keep', 'Keep (same #)'], ['del', 'Delete']], 'keep')}</td></tr>`).join('')}</tbody></table>` : ''}
      ${openOld.length ? `<h3>Old folders with an open application (${openOld.length})</h3><p class="small muted">Not paid yet / not Active / applied in the last 6 months. Give them a new Folder # to keep them, or delete.</p>
        <table class="t"><thead><tr><th>Folder</th><th>Name</th><th>Apps</th><th>Last app</th><th>What to do</th></tr></thead><tbody>${openOld.map((x) => `<tr data-oid="${x.id}"><td>${esc(x.folder)}</td><td><b>${esc(x.name)}</b></td><td>${x.apps}</td><td>${esc(x.last_app || '')}</td>
          <td>${act('oact', [['new', 'Keep with new Folder #'], ['del', 'Delete']], 'new')} <input type="text" data-ono placeholder="new #" style="width:80px"></td></tr>`).join('')}</tbody></table>` : ''}
      ${p.wrong.length ? `<h3>Lines typed with an old number into a new folder (${p.wrong.length})</h3><p class="small muted">The line's name is another person than the folder (e.g. Folder # 194 is BACH LE but the line says KIMBERLY PHAM).</p>
        <table class="t"><thead><tr><th>Folder</th><th>Folder name</th><th>Line name</th><th>Date</th><th>Carrier · Plan</th><th>Status</th><th>What to do</th></tr></thead><tbody>${p.wrong.map((x) => `<tr data-aid="${x.id}"><td>${esc(x.folder)}</td><td>${esc(x.folder_name)}</td><td><b>${esc(x.name)}</b>${x.open ? ' <span class="b-warn small">open</span>' : ''}</td><td>${esc(x.app_date)}</td>
          <td>${esc([x.carrier, x.plan].filter(Boolean).join(' · '))}</td><td>${esc(x.status || '')}${x.paid ? ' · paid' : ''}</td>
          <td>${act('aact', [['new', 'Move to new Folder #'], ['del', 'Delete line'], ['keep', 'Keep (same person)']], x.open ? 'new' : 'del')} <input type="text" data-ano placeholder="new #" style="width:80px"></td></tr>`).join('')}</tbody></table>` : ''}
      ${p.check.length ? `<h3>Same number, different name (${p.check.length}) - kept</h3><p class="small muted">${p.check.map((x) => `${esc(x.folder)} web: ${esc(x.name)} (${esc(x.why)})`).join('<br>')}</p>` : ''}
      <details style="margin:12px 0"><summary>Other old folders to delete (${restOld.length})</summary><div class="small muted" style="max-height:260px;overflow:auto;margin-top:6px">${restOld.map((x) => `${esc(x.folder)} ${esc(x.name)} · ${x.apps} app(s)${x.last_app ? ' · last ' + esc(x.last_app) : ''}`).join('<br>')}</div></details>
      <button class="btn danger" id="capply">Apply</button> <span class="muted" id="cst"></span><div id="cres" style="margin-top:12px"></div>`;
    out.querySelector('#capply').onclick = async () => {
      const delF = restOld.map((x) => x.id); const renumber = []; const moveApps = []; const delApps = []; const errs = [];
      out.querySelectorAll('[data-rid]').forEach((tr) => { if (tr.querySelector('[data-ract]').value === 'del') delF.push(tr.dataset.rid); else renumber.push({ id: tr.dataset.rid, folder_no: tr.dataset.rno }); });
      out.querySelectorAll('[data-oid]').forEach((tr) => { const a = tr.querySelector('[data-oact]').value; const n = tr.querySelector('[data-ono]').value.trim();
        if (a === 'del') delF.push(tr.dataset.oid); else if (n) renumber.push({ id: tr.dataset.oid, folder_no: n }); else errs.push(`folder ${tr.children[0].textContent}: type the new #`); });
      out.querySelectorAll('[data-aid]').forEach((tr) => { const a = tr.querySelector('[data-aact]').value; const n = tr.querySelector('[data-ano]').value.trim();
        if (a === 'del') delApps.push(tr.dataset.aid); else if (a === 'new') { if (n) moveApps.push({ id: tr.dataset.aid, folder_no: n }); else errs.push(`line ${tr.children[2].textContent}: type the new #`); } });
      const fixOdd = [];
      out.querySelectorAll('[data-xid]').forEach((tr) => { if (tr.querySelector('[data-xact]').value !== 'fix') return; const n = tr.querySelector('[data-xno]').value.trim();
        if (n) fixOdd.push({ id: tr.dataset.xid, folder_no: n }); else errs.push(`folder ${tr.children[0].textContent}: type the new #`); });
      if (errs.length) { toast('Type the new Folder # for: ' + errs.slice(0, 5).join('; '), true); return; }
      if (!(await confirmBox('Delete old folders', `Delete ${delF.length} old folder(s) and ${delApps.length} line(s) for good? ${renumber.length + moveApps.length + fixOdd.length} will get a new Folder #. This cannot be undone (you have the backup).`, 'Apply'))) return;
      const btn = out.querySelector('#capply'); const st = out.querySelector('#cst'); btn.disabled = true;
      const tot = { renumbered: 0, moved: 0, apps_deleted: 0, folders_deleted: 0, merged: 0 };
      try {
        const add = (r) => { for (const k of Object.keys(tot)) tot[k] += r[k] || 0; };
        add(await api('POST', '/admin/mc-cleanup/apply', { renumber, move_apps: moveApps, delete_apps: delApps }));
        for (let i = 0; i < delF.length; i += 500) { st.textContent = `Deleting ${Math.min(i + 500, delF.length)} / ${delF.length}…`; add(await api('POST', '/admin/mc-cleanup/apply', { delete_folders: delF.slice(i, i + 500) })); }
        if (fixOdd.length) { st.textContent = 'Changing the 4-digit Folder #…'; add(await api('POST', '/admin/mc-cleanup/apply', { fix_odd: fixOdd })); }
        out.querySelector('#cres').innerHTML = `<div class="tiles"><div class="tile"><div class="n">${tot.folders_deleted}</div><div class="l">Old folders deleted</div></div><div class="tile"><div class="n">${tot.apps_deleted}</div><div class="l">Lines deleted</div></div>
          <div class="tile"><div class="n">${tot.renumbered + tot.moved}</div><div class="l">Got a new Folder #</div></div>${tot.merged ? `<div class="tile"><div class="n">${tot.merged}</div><div class="l">Merged (same person)</div></div>` : ''}</div><p class="muted">Done. To change a Folder # (e.g. 266 to 264): open the folder > Move to Edit.</p>`;
        toast('Done');
      } catch (x) { toast(x.message, true); out.querySelector('#cres').innerHTML = `<div class="error-box">${esc(x.message)} - run Apply again with the same file (what was done stays done).</div>`; }
      st.textContent = ''; btn.disabled = false;
    };
  };
}
