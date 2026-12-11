// Admin > Import old CRM: pick the phpMyAdmin .sql file, check the summary, then import in batches.
import { api, esc, toast } from './core.js';
import { parseDump, analyze, batches, planList, noteOwnerPairs } from './legacy.js';

export async function importPage(el) {
  el.innerHTML = `<div class="card"><h2>Import from the old CRM (wogcrm)</h2>
    <p class="muted" style="margin-top:0">In GoDaddy phpMyAdmin: Export &rarr; Custom &rarr; choose <b>Structure and data</b> &rarr; Go. Then pick that .sql file here.
    The file is read in this browser (it is not uploaded); the CRM receives the clients with Vietnamese text fixed and fields matched.
    Only ObamaCare clients are imported (also ones with a blank type). Not imported: Leads, Telephone clients, Medicare clients, other types (loans, legal, life, auto…), note subjects, closed reminders and old passwords.
    Running it again later only adds clients that are not imported yet.</p>
    <input type="file" id="file" accept=".sql,.txt">
    <div id="out" style="margin-top:20px"></div></div>
    <div class="card"><h2>Update plans (Household Edit)</h2>
    <p class="muted" style="margin-top:0">Pick the old-CRM .sql file. For every person already imported it fills <b>Qualified Tiers, Premium, Subsidy, Carrier (incl. Not Applied For Insurance), Plan Type, Effective Date</b> from the old CRM and replaces what is there now.
    <b>Not touched:</b> anybody whose plan was filled in the new CRM since 10/28/2026 (empty plans are still imported). Safe to run twice.</p>
    <input type="file" id="pfile" accept=".sql,.txt"><div id="pout" style="margin-top:16px"></div></div>
    <div class="card"><h2>Fix note owners (one household)</h2>
    <p class="muted" style="margin-top:0">For ONE household only (type its Client #, e.g. 24594). Pick the old-CRM .sql file: the old notes of that household go back to the person they were written for (a linked member's notes show on their own page). Only notes from the old CRM that are not given to anybody yet; notes written in this CRM and every other client are not touched. Safe to run again.</p>
    <input type="text" id="nno" placeholder="Client #" inputmode="numeric" style="width:140px;margin-bottom:8px"><br>
    <input type="file" id="nfile" accept=".sql,.txt"><div id="nout" style="margin-top:16px"></div></div>`;
  const nout = el.querySelector('#nout');
  el.querySelector('#nfile').onchange = async (e) => {
    const f = e.target.files[0]; if (!f) return;
    const no = el.querySelector('#nno').value.trim();
    if (!no) { nout.innerHTML = '<div class="error-box">Type the Client # first, then pick the file again.</div>'; e.target.value = ''; return; }
    nout.innerHTML = '<div class="muted">Reading file…</div>';
    try {
      const pairs = noteOwnerPairs(parseDump(await f.text()));
      let changed = 0;
      for (let k = 0; k < pairs.length; k += 10000) {
        const r = await api('POST', '/admin/note-owners', { client_no: no, pairs: pairs.slice(k, k + 10000) }); changed += r.changed || 0;
        nout.innerHTML = `<div class="muted">${Math.min(k + 10000, pairs.length)} / ${pairs.length} notes checked…</div>`;
      }
      nout.innerHTML = `<p><b>${changed}</b> notes of Client # ${esc(no)}'s household moved to the person they belong to.</p>`; toast('Done');
    } catch (x) { nout.innerHTML = `<div class="error-box">${esc(x.message)}</div>`; }
  };
  const pout = el.querySelector('#pout');
  el.querySelector('#pfile').onchange = async (e) => {
    const f = e.target.files[0]; if (!f) return;
    pout.innerHTML = '<div class="muted">Reading file…</div>';
    try {
      const list = planList(parseDump(await f.text()));
      pout.innerHTML = `<p><b>${list.length}</b> people in the old CRM have plan info.</p><button class="btn primary" id="pgo">Import plans</button> <span id="pst" class="muted"></span>`;
      pout.querySelector('#pgo').onclick = async () => {
        pout.querySelector('#pgo').disabled = true;
        const tot = { updated: 0, protected_edited: 0, not_found: 0, failed: 0, failed_ids: [] };
        try {
          for (let k = 0; k < list.length; k += 100) {
            const r = await api('POST', '/admin/import-plans', { items: list.slice(k, k + 100) });
            for (const key of ['updated', 'protected_edited', 'not_found', 'failed']) tot[key] += r[key] || 0; tot.failed_ids.push(...(r.failed_ids || []));
            pout.querySelector('#pst').textContent = `${Math.min(k + 100, list.length)} / ${list.length}`;
          }
          pout.innerHTML = `<div class="tiles"><div class="tile"><div class="n">${tot.updated}</div><div class="l">Updated</div></div><div class="tile"><div class="n">${tot.protected_edited}</div><div class="l">Skipped (plan filled since 10/28)</div></div><div class="tile"><div class="n">${tot.not_found}</div><div class="l">Person not in the CRM</div></div></div>`;
          if (tot.failed) pout.insertAdjacentHTML('beforeend', `<div class="error-box" style="margin-top:10px">${tot.failed} could not be saved:<br>${tot.failed_ids.map(esc).join('<br>')}</div>`);
          toast('Done');
        } catch (x) { pout.insertAdjacentHTML('beforeend', `<div class="error-box" style="margin-top:10px">${esc(x.message)} (stopped at ${esc(pout.querySelector('#pst')?.textContent || '')})</div>`); }
      };
    } catch (x) { pout.innerHTML = `<div class="error-box">${esc(x.message)}</div>`; }
  };
  const out = el.querySelector('#out');
  let tables = null;
  el.querySelector('#file').onchange = async (e) => {
    const f = e.target.files[0]; if (!f) return;
    out.innerHTML = '<div class="muted">Reading file…</div>';
    try {
      const text = await f.text();
      tables = parseDump(text);
      if (!tables.client) throw new Error('No client data found. Make sure the export includes "data", not only "structure".');
      show();
    } catch (x) { out.innerHTML = `<div class="error-box">${esc(x.message)}</div>`; }
  };

  function show(keep = true) {
    const { items, summary: s } = analyze(tables, { keepOldNumbers: keep });
    const kv = (o) => Object.entries(o).sort((a, b) => b[1] - a[1]).slice(0, 15).map(([k, v]) => `${esc(k)}: ${v}`).join(' · ');
    out.innerHTML = `
      <div class="tiles">${[['Clients (households)', s.households], ['Household members', s.household_members], ['Medicare clients skipped', s.skipped_medicare_clients],
        ['Policies', s.policies], ['Notes', s.notes], ['Open reminders', s.reminders_open], ['Telephone clients skipped', s.skipped_phone_clients], ['Leads skipped', s.skipped_leads], ['Other types skipped (loans, legal, life…)', s.skipped_other_types]]
        .map(([l, n]) => `<div class="tile"><div class="n">${Number(n).toLocaleString()}</div><div class="l">${l}</div></div>`).join('')}</div>
      <pre class="log">Old client rows: ${s.old_client_rows}
Relatives (old "relations"): ${s.relations}
Medicare policies of OBM clients (not imported): ${s.medicare_policies_dropped}
Closed reminders (not imported): ${s.reminders_closed_dropped}
Rows of skipped or missing clients: policies ${s.orphans_skipped.policies}, notes ${s.orphans_skipped.notes}, relations ${s.orphans_skipped.relations}
Uploaded files on GoDaddy (not moved): ${s.files_not_moved}
Old Client #s: ${s.old_client_numbers.used} used, ${s.old_client_numbers.duplicated} duplicated, range ${s.old_client_numbers.min ?? '-'} – ${s.old_client_numbers.max ?? '-'}
"type" values: ${kv(s.type_values)}
"usc" values: ${kv(s.usc_values)}
US / GC after import: ${kv(s.cit_result)}
"status" values: ${kv(s.status_values)}</pre>
      <div style="margin:18px 0" class="radios">
        <label class="check"><input type="radio" name="nums" value="keep" ${keep ? 'checked' : ''}> Keep old Client #s (new numbers only where missing or duplicated)</label>
        <label class="check"><input type="radio" name="nums" value="new" ${keep ? '' : 'checked'}> Give everyone a new Client # from 10000</label></div>
      <details style="margin-bottom:18px"><summary class="link">Preview first 3 clients</summary><pre class="log">${esc(JSON.stringify(items.slice(0, 3).map((i) => ({ ...i, persons: i.persons.map((p) => ({ ...p, ssn: p.ssn ? '***' : null })) })), null, 2))}</pre></details>
      <button class="btn primary" id="go">Start import (${items.length.toLocaleString()} clients)</button>
      <div class="progress hidden" id="bar"><div></div></div><pre class="log hidden" id="log"></pre>`;
    out.querySelectorAll('[name=nums]').forEach((r) => { r.onchange = () => show(r.value === 'keep'); });
    out.querySelector('#go').onclick = () => run(items, s);
  }

  async function run(items, s) {
    const btn = out.querySelector('#go'); btn.disabled = true;
    const bar = out.querySelector('#bar'); const log = out.querySelector('#log');
    bar.classList.remove('hidden'); log.classList.remove('hidden');
    const parts = batches(items);
    const reserve = items.reduce((m, i) => Math.max(m, Number(i.client_no) || 0), 0);
    const failed = [];
    let ins = 0, skip = 0;
    const wait = (ms) => new Promise((res) => setTimeout(res, ms));
    const post = async (list) => {
      for (let tries = 1; ; tries++) {
        try { return await api('POST', '/admin/import', { clients: list, reserve_to: reserve }); } catch (x) {
          if (x.status === 401 || x.status === 403 || tries >= 2) throw x;
          await wait(2000);
        }
      }
    };
    // A batch that fails is split in half until the bad client is found; that one is listed and skipped.
    const send = async (list, k) => {
      try { const r = await post(list); ins += r.inserted; skip += r.skipped; } catch (x) {
        if (x.status === 401 || x.status === 403 || x.status === 0) throw x;
        if (list.length === 1) {
          const c = list[0]; const p = c.persons?.[0] || {};
          failed.push(`Client # ${c.client_no} (old id ${c.legacy_id}) ${[p.first_name, p.last_name].filter(Boolean).join(' ')}: ${x.message}`);
          return;
        }
        log.textContent = `Batch ${k + 1} / ${parts.length}: finding the bad record…`;
        const h = Math.ceil(list.length / 2);
        await send(list.slice(0, h), k); await send(list.slice(h), k);
      }
    };
    const showFailed = () => failed.length ? `\n\nNot imported (${failed.length}) - fix in the old CRM or add by hand:\n${failed.join('\n')}` : '';
    for (let k = 0; k < parts.length; k++) {
      try { await send(parts[k], k); } catch (x) {
        log.textContent += `\nStopped at batch ${k + 1}: ${x.message}. You can run the import again - finished clients are skipped.${showFailed()}`;
        btn.disabled = false; return;
      }
      bar.firstElementChild.style.width = `${((k + 1) / parts.length) * 100}%`;
      log.textContent = `Batch ${k + 1} / ${parts.length} · imported ${ins.toLocaleString()} · already there ${skip.toLocaleString()}${failed.length ? ` · not imported ${failed.length}` : ''}`;
    }
    const f = await api('POST', '/admin/import/finish', { summary: { households: s.households, notes: s.notes, policies: s.policies, not_imported: failed.length } });
    log.textContent += `\nDone. ${f.imported_total.toLocaleString()} imported clients in the CRM. New clients will continue numbering after the highest Client #.${showFailed()}`;
    toast('Import finished');
  }
}

// Admin > Import reminders: a .json file {owner, items:[{name, remind_on, created_on, text}]}
export async function reminderImportPage(el) {
  el.innerHTML = `<div class="card"><h2>Import reminders from a file</h2>
    <p class="muted" style="margin-top:0">Pick the .json file you were given. Each reminder is attached to the client with the same name (a new note + reminder) and given to the user named in the file.
    A reminder that is already there is skipped, so it is safe to run twice. Names that match nobody (or several clients) are listed - nothing is guessed.</p>
    <input type="file" id="rfile" accept=".json"><div id="rout" style="margin-top:18px"></div></div>`;
  const out = el.querySelector('#rout');
  el.querySelector('#rfile').onchange = async (e) => {
    const f = e.target.files[0]; if (!f) return;
    try {
      const data = JSON.parse(await f.text());
      if (!Array.isArray(data.items)) throw new Error('Wrong file');
      out.innerHTML = `<p><b>${data.items.length}</b> reminders for user <b>${esc(data.owner)}</b>.</p><button class="btn primary" id="go">Import</button>`;
      out.querySelector('#go').onclick = async () => {
        out.querySelector('#go').disabled = true;
        try {
          const r = await api('POST', '/admin/import-reminders', data);
          out.innerHTML = `<div class="tiles"><div class="tile"><div class="n">${r.added}</div><div class="l">Added for ${esc(r.owner)}</div></div><div class="tile"><div class="n">${r.already_there}</div><div class="l">Already there</div></div><div class="tile"><div class="n">${r.not_found.length}</div><div class="l">Name not found</div></div><div class="tile"><div class="n">${r.several.length}</div><div class="l">Several clients</div></div></div>
            ${r.not_found.length ? `<h3>Name not found</h3><ul>${r.not_found.map((x) => `<li>${esc(x)}</li>`).join('')}</ul>` : ''}
            ${r.several.length ? `<h3>Several clients with that name</h3><ul>${r.several.map((x) => `<li>${esc(x)}</li>`).join('')}</ul>` : ''}`;
          toast('Done');
        } catch (x) { out.innerHTML = `<div class="error-box">${esc(x.message)}</div>`; }
      };
    } catch (x) { out.innerHTML = `<div class="error-box">${esc(x.message)}</div>`; }
  };
}
