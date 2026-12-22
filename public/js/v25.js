/* v25: client documents (Dropbox). Document Uploads tab, compact booking pop-up with Documents + Texts, Send upload link, paperclip badge on the calendar.
   Loaded after v24.js; uses globals from app.js / v17 / v19 / v24. */
(function () {
  var CLIP = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M21 11.5l-8.6 8.6a5 5 0 0 1-7.1-7.1l8.9-8.9a3.4 3.4 0 0 1 4.8 4.8l-8.9 8.9a1.7 1.7 0 0 1-2.4-2.4l8.1-8.1"/></svg>';
  S.up = { history: null, waiting: [], total: 0, page: 0, demo: false }; S.upNew = 0;
  var PAGE = 10;
  var tsLA = function (ts, o) { return new Date(ts).toLocaleString('en-US', Object.assign({ timeZone: 'America/Los_Angeles' }, o)); };
  var shortTs = function (ts) { return tsLA(ts, { month: '2-digit', day: '2-digit', hour: 'numeric', minute: '2-digit' }).replace(',', ''); };
  var md2 = function (ts) { return tsLA(ts, { month: '2-digit', day: '2-digit' }); };
  var mdyy = function (ts) { return tsLA(ts, { month: '2-digit', day: '2-digit', year: '2-digit' }); };
  var none = function (x) { return '<div class="none">' + x + '</div>'; };

  function copyText(t) {
    var fb = function () { var a = document.createElement('textarea'); a.value = t; a.className = 'cp25'; document.body.appendChild(a); a.select(); try { document.execCommand('copy'); } catch (e) { /* ignore */ } a.remove(); };
    if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(t).catch(fb); else fb();
  }
  function emailTpl(name, link) {
    var first = String(name || '').trim().split(/\s+/)[0] || '';
    return {
      subj: 'Please upload your tax documents - First Source',
      body: 'Hi ' + first + ',\n\nPlease send your tax documents here:\n' + link + '\n\nPlease send PDF files or scanned documents (one PDF with all pages is best) instead of photos. Clear photos are OK only if you can\'t scan.\n\nPlease do NOT email or text your SSN, bank account or credit card numbers.\n\nThe link works for 30 days. Questions? Call us at (714) 640-6654.\n\nFirst Source Tax & Insurance Agency',
    };
  }

  // ---------- data ----------
  function badge() { [].forEach.call(document.querySelectorAll('[data-sub="Uploads"]'), function (b) { var x = b.querySelector('.n25'); if (x) x.remove(); if (S.upNew) b.insertAdjacentHTML('beforeend', '<span class="n25">' + S.upNew + '</span>'); }); }
  function load(force) {
    if (!S.me) return Promise.resolve();
    return api('GET', '/uploads').then(function (d) {
      var sig = JSON.stringify(d), changed = sig !== S._upSig; S._upSig = sig;
      S.up.history = d.history; S.up.waiting = d.waiting; S.up.total = d.waitingTotal; S.up.demo = d.demo; S.upNew = d.newCount;
      if (!changed && !force) return;
      badge();
      if (S.page === 'appt' && S.apptSub === 'Uploads' && !uiBusy() && !S._dk) renderKeep();
    }).catch(function () {});
  }
  setInterval(function () { if (S.me && !document.hidden && Date.now() - S.lastAct < 30 * 60 * 1000) load(); }, 60000);
  setTimeout(function () { load(); }, 2500);

  // ---------- tab ----------
  var upBtn = function (cls) { return '<button class="' + (cls || 'btn') + (S.apptSub === 'Uploads' ? ' on' : '') + '" data-sub="Uploads">' + (cls ? 'Uploads' : 'Document Uploads') + (S.upNew ? '<span class="n25">' + S.upNew + '</span>' : '') + '</button>'; };
  function uploadsPage() {
    var U = S.up;
    if (!U.history) return '<div class="up25"><div class="none">Đang tải…</div></div>';
    var pages = Math.max(1, Math.ceil(U.history.length / PAGE)); if (U.page >= pages) U.page = pages - 1;
    var from = U.page * PAGE, rows = U.history.slice(from, from + PAGE);
    var h = '<div class="up25"><div class="h25">Document uploads <span class="n">' + S.upNew + ' new</span><small>NEW = the last 2 days</small></div>';
    h += rows.length ? '<table class="t25"><tr><th>Client</th><th>Source</th><th class="num">Files</th><th>Date uploaded</th><th>Note from client</th><th>Folder name</th></tr>' + rows.map(function (r) {
      return '<tr><td><b>' + esc(r.client) + '</b>' + (r.isNew ? '<span class="newm">NEW</span>' : '') + '</td><td class="src">' + esc(r.source) + '</td><td class="num">' + r.files + '</td><td class="src">' + shortTs(r.at) + '</td><td class="nt">' + (r.note ? esc(r.note) : '<span class="muted">—</span>') + '</td><td>' + esc(r.folder) + '</td></tr>';
    }).join('') + '</table>' : none('No uploads in the last 15 days.');
    if (U.history.length > PAGE) h += '<div class="pager25"><span>' + (from + 1) + '–' + Math.min(U.history.length, from + PAGE) + ' of ' + U.history.length + '</span><button class="btn sm" data-up="prev"' + (U.page === 0 ? ' disabled' : '') + '>Prev</button><button class="btn sm" data-up="next"' + (U.page >= pages - 1 ? ' disabled' : '') + '>Next</button></div>';
    h += '<div class="h25 wt">Waiting for files <span class="n g">' + U.total + '</span><small>link sent with nothing uploaded the past 15 days</small></div>';
    h += U.waiting.length ? '<table class="t25"><tr><th>Client</th><th>Phone</th><th>Link sent</th><th>Link will die on</th><th></th></tr>' + U.waiting.map(function (r) {
      return '<tr><td><b>' + esc(r.client) + '</b></td><td class="src">' + esc(r.phone) + '</td><td class="src">' + mdyy(r.sent) + ' · ' + esc(r.via || '—') + '</td><td class="src">' + mdyy(r.dies) + '</td><td class="act"><button class="btn sm" data-up-resend="' + esc(r.token) + '" data-via="' + esc(r.via) + '">Resend link</button><button class="btn sm" data-up-copy="' + esc(r.token) + '">Copy link</button></td></tr>';
    }).join('') + '</table>' : none('Nothing waiting.');
    return h + '</div>';
  }
  var _pa = pageAppt;
  pageAppt = function () {
    if (S.apptSub === 'Uploads') {
      if (!S.up.history) load(true);
      var btns = ['Office', 'Daniel', 'Peter', 'Work Schedule'].map(function (n) { return '<button class="btn" data-sub="' + n + '">' + n + '</button>'; }).join('') +
        '<button class="btn" data-sub="Called">Called Request</button>' + upBtn();
      return '<div class="appt21 apx apv-4 pst-1"><div class="appt19"><div class="page-head ah21"><div><h1>Appointment</h1></div></div><div class="sub-tabs abar21">' + btns + '</div>' + uploadsPage() + '</div></div>';
    }
    return _pa().replace(/(data-sub="Called">Called Request<\/button>)/, '$1' + upBtn());
  };
  var _ph = phoneAppt;
  phoneAppt = function () {
    if (S.apptSub === 'Uploads') {
      if (!S.up.history) load(true);
      return '<div class="pat"><div class="phtabs">' + ['Office', 'Daniel', 'Peter'].map(function (n) { return '<button data-sub="' + n + '">' + n + '</button>'; }).join('') +
        '<button data-sub="Called">Called Request</button>' + upBtn('on') + '</div></div>' + uploadsPage();
    }
    return _ph().replace(/(data-sub="Called">Called Request<\/button>)/, '$1' + upBtn(''));
  };
  var _bp = bindPhoneAppt;
  bindPhoneAppt = function () {
    if (S.apptSub !== 'Uploads') return _bp.apply(this, arguments);
    $$('[data-sub]').forEach(function (b) { b.onclick = function () { S.apptSub = b.getAttribute('data-sub'); render(); }; });
  };

  // ---------- paperclip badge on the calendar (stays once the client ever uploaded, even after files are deleted) ----------
  var _ar = afterRender;
  afterRender = function () {
    _ar.apply(this, arguments);
    [].forEach.call(document.querySelectorAll('td.bk[data-k], .pbk[data-bk]'), function (c) {
      var b = S.bookings[c.getAttribute('data-k') || c.getAttribute('data-bk')];
      if (b && b.up > 0 && !c.querySelector('.upb25')) c.insertAdjacentHTML('beforeend', '<span class="upb25" title="Client uploaded documents">' + CLIP + b.up + '</span>');
    });
  };

  // ---------- clicks on the Uploads tab ----------
  document.addEventListener('click', function (e) {
    var t = e.target.closest && e.target.closest('[data-up], [data-up-resend], [data-up-copy]'); if (!t) return;
    if (t.hasAttribute('data-up') && !/^(send|test|prev|next)$/.test(t.getAttribute('data-up'))) return; // v25.4: Settings tab-order arrows also use data-up="<number>"
    if (t.getAttribute('data-up') === 'send') return openSend();
    if (t.getAttribute('data-up') === 'test') { var bx = document.getElementById('dbxres25'); if (bx) bx.textContent = 'Testing…'; api('GET', '/uploads/dropbox-test').then(function (r) { if (bx) bx.innerHTML = r.steps.map(function (s) { return '<div class="' + (s.ok ? 'ok' : 'bad') + '">' + (s.ok ? '✓ ' : '✗ ') + esc(s.step) + ' — ' + esc(s.msg) + '</div>'; }).join(''); }).catch(function (er) { if (bx) bx.textContent = (er && er.message) || 'Error'; }); return; }
    if (t.getAttribute('data-up') === 'prev') { S.up.page = Math.max(0, S.up.page - 1); return renderKeep(); }
    if (t.getAttribute('data-up') === 'next') { S.up.page++; return renderKeep(); }
    var tk = t.getAttribute('data-up-resend') || t.getAttribute('data-up-copy');
    if (t.hasAttribute('data-up-copy')) { api('GET', '/uploads/link?token=' + encodeURIComponent(tk)).then(function (r) { copyText(r.link); toast('Link copied'); }).catch(fail); return; }
    t.disabled = true;
    if (t.getAttribute('data-via') === 'Texted') api('POST', '/uploads/resend', { token: tk }).then(function (r) { t.disabled = false; smsToast(r.smsRes, 'Link texted again'); load(true); }).catch(function (er) { t.disabled = false; fail(er); });
    else api('GET', '/uploads/link?token=' + encodeURIComponent(tk)).then(function (r) { t.disabled = false; var x = emailTpl(r.client, r.link); copyText(x.subj + '\n\n' + x.body); toast('Email message copied. Paste it into your email'); }).catch(function (er) { t.disabled = false; fail(er); });
  });

  // ---------- Send upload link (client with no appointment) ----------
  function openSend() {
    var m = $('#modalHost'), tok = '', sig = '', via = 'text';
    var today = md2(new Date());
    m.innerHTML = '<div class="modal"><div class="box sd25"><h3>Send upload link</h3>' +
      '<div class="g2"><div class="full"><label class="l">Client name *</label><input type="text" id="sdn" autocomplete="off"></div>' +
      '<div><label class="l">Phone *</label><input type="tel" id="sdp" placeholder="714-000-0000"></div><div><label class="l">Email</label><input type="email" id="sde"></div></div>' +
      '<div class="sendby"><span class="k">Send by</span><label><input type="checkbox" id="sdt" checked> Text</label><label><input type="checkbox" id="sdm"> Email</label></div>' +
      '<div class="pnl" id="sdtp"><label class="chk2"><input type="checkbox" id="sdc" checked> Client agreed to receive texts</label></div>' +
      '<div class="pnl" id="sdep" hidden><div class="rowc"><input type="text" id="sdsub"><button class="btn sm" id="sdcs">Copy subject</button></div><textarea id="sdbody"></textarea><div class="btnrow25"><button class="btn pri sm" id="sdcb">Copy message</button></div></div>' +
      '<div class="pv2"><span class="k">Folder Name</span> <code id="sdfn"></code></div><div class="err" id="sderr"></div><div class="row-end"><button class="btn" id="sdx">Close</button><button class="btn pri" id="sdsend">Send text</button></div></div></div>';
    var G = function (i) { return document.getElementById(i); };
    G('sdn').focus();
    var name = function () { return titleCase(G('sdn').value.trim()); };
    var phone = function () { return G('sdp').value.replace(/\D/g, '').replace(/^1(?=\d{10}$)/, ''); };
    var dash = function (d) { return d.length === 10 ? d.slice(0, 3) + '-' + d.slice(3, 6) + '-' + d.slice(6) : d; };
    var valid = function () { return name().length > 1 && phone().length === 10; };
    function fn() { G('sdfn').textContent = 'mm-dd - Onl - ' + today.replace('/', '-') + ' - ' + (name() || 'Client name') + ' - ' + (dash(phone()) || 'phone'); }
    function fillEmail() { var x = emailTpl(name(), tok ? location.origin + '/u/' + tok : '(link)'); G('sdsub').value = x.subj; G('sdbody').value = x.body; }
    // the link exists as soon as the client has a name and phone; changing them later updates the same (unused) link
    function ensure() {
      if (!valid()) { G('sderr').textContent = 'Enter the client name and phone first.'; return Promise.resolve(false); }
      G('sderr').textContent = '';
      var s2 = name() + '|' + phone() + '|' + G('sde').value.trim() + '|' + via;
      if (tok && s2 === sig) return Promise.resolve(true);
      return api('POST', '/uploads/send', { token: tok || undefined, client: name(), phone: phone(), email: G('sde').value.trim(), via: 'email' }).then(function (r) { tok = r.token; sig = s2; fillEmail(); load(true); return true; })
        .catch(function (er) { G('sderr').textContent = er.message || 'Error'; return false; });
    }
    // v25.2: two tick boxes instead of two tabs. Text = just a consent tick + Send text (no preview). Email = editable template to copy.
    function pick() {
      var t = G('sdt').checked, e = G('sdm').checked;
      G('sdtp').hidden = !t; G('sdep').hidden = !e; G('sdsend').hidden = !t; via = e ? 'email' : 'text';
      if (e) ensure().then(function (ok) { if (ok) fillEmail(); });
    }
    ['sdn', 'sdp', 'sde'].forEach(function (i) { G(i).oninput = function () { fn(); }; });
    G('sdp').onblur = function () { var d = phone(); if (d.length === 10) this.value = '(' + d.slice(0, 3) + ') ' + d.slice(3, 6) + '-' + d.slice(6); if (G('sdm').checked) ensure(); };
    G('sdn').onblur = function () { if (G('sdm').checked) ensure(); };
    G('sde').onblur = function () { if (G('sdm').checked) ensure(); };
    G('sdt').onchange = pick; G('sdm').onchange = pick;
    G('sdcs').onclick = function () { copyText(G('sdsub').value); this.textContent = 'Copied ✓'; var b = this; setTimeout(function () { b.textContent = 'Copy subject'; }, 2000); };
    G('sdcb').onclick = function () { copyText(G('sdbody').value); this.textContent = 'Copied ✓'; var b = this; setTimeout(function () { b.textContent = 'Copy message'; }, 2000); };
    G('sdsend').onclick = function () {
      if (!G('sdc').checked) { G('sderr').textContent = 'Tick: client agreed to receive texts.'; return; }
      if (!valid()) { G('sderr').textContent = 'Enter the client name and phone first.'; return; }
      var b = this; b.disabled = true; G('sderr').textContent = '';
      api('POST', '/uploads/send', { token: tok || undefined, client: name(), phone: phone(), email: G('sde').value.trim(), via: 'text' }).then(function (r) { smsToast(r.smsRes, 'Link texted'); m.innerHTML = ''; load(true); })
        .catch(function (er) { b.disabled = false; G('sderr').textContent = er.message || 'Error'; });
    };
    G('sdx').onclick = function () { m.innerHTML = ''; load(true); };
    fn(); pick();
  }

  // ---------- booking pop-up (compact): name / phone / files, Documents, Texts ----------
  var TXT = { created: 'Booking created', updated: 'Booking changed', cancelled: 'Cancelled', reminder: 'Reminder', thanks: 'Thank-you', upload: 'Upload link', test: 'Test' };
  openBooking = function (k, p) {
    var ex = !!S.bookings[k], b = S.bookings[k] || { n: '', p: '', f: 1, s: '', note: '', span: 1 }, m = $('#modalHost'), off = p[0] === 'Office', dupOk = false, dupFor = '', textAfter = false;
    var digits = function (v) { return String(v || '').replace(/\D/g, '').slice(-10); };
    var head = ex ? '<h3>' + esc(b.n) + '</h3><div class="sub2"><span id="bby"></span></div>' : '<h3>New appointment</h3>'; // v25.2: the cell was just clicked, so no calendar / date / time here
    m.innerHTML = '<div class="modal"><div class="box bk25">' + head +
      '<div class="gB"><div class="a"><label class="l">Client name *</label><input type="text" id="bn" value="' + esc(b.n) + '"></div>' +
      '<div class="b"><label class="l">Phone *</label><input type="tel" id="bp" value="' + esc(b.p) + '" placeholder="714-000-0000"></div>' +
      '<div class="c"><label class="l">Files *</label><input type="number" id="bf" min="1" value="' + esc(b.f) + '" placeholder="1"></div>' +
      (off ? '<div class="d"><label class="l">Preparer</label><select id="bs"><option value="">(optional)</option>' + S.prep.map(function (o) { var ok = availPrep(o, p[1], p[2]); return '<option value="' + esc(o) + '"' + (o === b.s ? ' selected' : '') + (ok ? '' : ' class="dim" style="color:#aaa"') + '>' + esc(o) + '</option>'; }).join('') + '</select></div>' : '') +
      '<div class="' + (off ? 'e' : 'f12') + '"><label class="l">Notes</label><input type="text" id="bnote" value="' + esc(b.note) + '" placeholder="(optional)"></div></div>' +
      '<div class="chks"><label class="biz19" id="bbizR"><input type="checkbox" id="bbiz"' + (b.biz ? ' checked' : '') + '> <b>Business?</b></label>' + (smsOn() ? '<label><input type="checkbox" id="bsms"' + (b.sms === false ? '' : ' checked') + '> Text client</label>' : '') + '</div>' +
      '<div class="pchg" id="pchg"><span>Phone changed.</span><button type="button" class="btn sm pri" id="btxt">Text booking link to new number</button></div>' +
      '<div class="dup19" id="bdup" hidden></div>' +
      (ex && b.tk ? '<div class="sec" id="bdocs"></div><div class="sec" id="bemail"></div><div class="sec" id="btexts"></div><div id="bhist"></div>' : '') +
      '<div class="err" id="berr"></div><div class="stk"><div class="row-end">' + (ex ? '<button class="btn del" id="bdel">Delete this appt</button><span style="flex:1"></span>' : '') + '<button class="btn" id="bc">Cancel</button><button class="btn pri" id="bsv">Save</button></div></div></div></div>';

    function bizShow() { var on = bizAllowed(p[0], $('#bs') ? $('#bs').value : ''); $('#bbizR').style.display = on ? '' : 'none'; if (!on) $('#bbiz').checked = false; }
    bizShow();
    $('#bc').onclick = function () { m.innerHTML = ''; };
    if ($('#bs')) { var dimSel = function () { var o = $('#bs').selectedOptions[0]; $('#bs').style.color = o && o.classList.contains('dim') ? '#aaa' : ''; }; $('#bs').onchange = function () { dimSel(); bizShow(); }; dimSel(); }
    if ($('#bdel')) $('#bdel').onclick = function () { askDeleteBooking(k, p, b, function () { m.innerHTML = ''; }); };
    function checkDup() {
      var dg = digits($('#bp').value); if (dg.length < 10) { $('#bdup').hidden = true; return Promise.resolve([]); }
      if (dupFor === dg && dupOk) return Promise.resolve(null);
      return api('GET', '/bookings/phone?p=' + dg + (ex ? '&not=' + encodeURIComponent(k) : '')).then(function (list) {
        dupFor = dg;
        if (!list.length) { $('#bdup').hidden = true; dupOk = true; $('#bsv').textContent = 'Save'; return list; }
        $('#bdup').hidden = false; $('#bdup').innerHTML = '⚠️ <b>Số này đã có hẹn:</b><ul>' + list.map(function (x) { return '<li>' + dayLbl(x.date) + ' · ' + x.slot + ' — ' + esc(x.n) + ' <span class="muted">(' + esc(x.cal) + (x.cal === 'Office' && x.s ? ' · ' + esc(x.s) : '') + ')</span></li>'; }).join('') + '</ul>Bạn chắc chắn muốn đặt thêm hẹn này?';
        dupOk = true; $('#bsv').textContent = 'Save anyway'; return list;
      }).catch(function () { dupOk = true; return []; });
    }
    $('#bp').onblur = function () { if (digits(this.value) !== dupFor) { dupOk = false; checkDup(); } };
    $('#bp').oninput = function () {
      if (digits(this.value) !== dupFor) { dupOk = false; $('#bdup').hidden = true; $('#bsv').textContent = 'Save'; }
      $('#pchg').classList.toggle('on', ex && !!b.tk && digits(this.value).length === 10 && digits(this.value) !== digits(b.p));
    };
    $('#bsv').onclick = function () {
      var n = $('#bn').value.trim(), ph = $('#bp').value.trim(), f = parseInt($('#bf').value, 10);
      if (!n || !ph || !(f > 0)) { $('#berr').textContent = 'Cần điền Client name, Phone và Files.'; return; }
      var go = function () {
        var sp = $('#bs') ? $('#bs').value : '';
        var nb = { n: titleCase(n), p: ph, f: f, s: sp, note: $('#bnote').value.trim(), span: b.span || 1, sms: $('#bsms') ? $('#bsms').checked : (b.sms !== false), tk: b.tk || '', biz: $('#bbiz').checked && bizAllowed(p[0], sp), up: b.up || 0, em: b.em || '' };
        if (sp && !availPrep(sp, p[1], p[2]) && !confirm(sp + ' không có lịch đi làm vào giờ này. Vẫn đặt hẹn cho ' + sp + '?')) return;
        var bsv = $('#bsv'); bsv.disabled = true;
        apiSaveBooking(p[0], p[1], p[2], nb, ex ? { cal: p[0], day: p[1], slot: p[2] } : null).then(function (r) {
          m.innerHTML = ''; nb.id = r && r.id; nb.tk = r && r.tk; localMove(ex ? k : null, k, nb); smsToast(r && r.smsRes);
          if (textAfter && r && r.tk) api('POST', '/sms/resend', { token: r.tk, kind: 'created', phone: ph }).then(function (x) { smsToast(x.smsRes, 'Booking link texted'); }).catch(fail);
          reloadWeek();
        }).catch(function (e) { bsv.disabled = false; $('#berr').textContent = e.message; });
      };
      var phoneChanged = !ex || digits(ph) !== digits(b.p);
      if (!phoneChanged || dupOk && dupFor === digits(ph)) { go(); return; }
      var bsv = $('#bsv'); bsv.disabled = true; checkDup().then(function (list) { bsv.disabled = false; if (list && list.length) return; go(); });
    };
    $('#btxt').onclick = function () { textAfter = true; $('#bsv').click(); };
    if (!(ex && b.tk)) return;

    // Email upload link: its own block (not part of the Documents card), drawn at once so nothing jumps
    $('#bemail').innerHTML = '<div class="emrow25"><input type="email" id="bem" placeholder="Client email" value="' + esc(b.em || '') + '"><button type="button" class="btn" id="bemb">Email upload link</button></div>' +
      '<div class="empanel25" id="bemp"><div class="rowc"><input type="text" id="bsub"><button type="button" class="btn sm" id="bcs">Copy subject</button></div><textarea id="bbody"></textarea><div class="rowc"><button type="button" class="btn sm pri" id="bcb">Copy message</button></div></div>';
    $('#bemb').onclick = function () {
      var v = $('#bem').value.trim();
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(v)) { toast('Type the client\'s email first', true); $('#bem').focus(); return; }
      api('POST', '/uploads/email', { token: b.tk, email: v }).then(function (r) { var x = emailTpl(b.n, r.link); $('#bsub').value = x.subj; $('#bbody').value = x.body; $('#bemp').classList.add('on'); b.em = v; var s = S.bookings[k]; if (s) s.em = v; toast('Email saved to this booking'); }).catch(fail);
    };
    $('#bcs').onclick = function () { copyText($('#bsub').value); var t = this; t.textContent = 'Copied ✓'; setTimeout(function () { t.textContent = 'Copy subject'; }, 2000); };
    $('#bcb').onclick = function () { copyText($('#bbody').value); var t = this; t.textContent = 'Copied ✓'; setTimeout(function () { t.textContent = 'Copy message'; }, 2000); };

    // Documents card: a placeholder of the same height shows at once (the count comes from the week list), the details fill in when the server answers
    $('#bdocs').innerHTML = '<div class="dcard25"><div class="dh25">' + CLIP + '<b>' + (b.up ? b.up + ' file' + (b.up > 1 ? 's' : '') : 'Documents') + '</b></div></div>';
    api('GET', '/uploads/booking?token=' + encodeURIComponent(b.tk)).then(function (d) {
      var box = $('#bdocs'); if (!box) return;
      var mdp = function (ts) { return md2(ts); };
      box.innerHTML = '<div class="dcard25"><div class="dh25">' + CLIP + '<b>' + (d.nfiles ? d.nfiles + ' file' + (d.nfiles > 1 ? 's' : '') : 'No files yet') + '</b><span class="mut">' + (d.last ? 'uploaded ' + mdp(d.last) : '') + (d.expired ? ' · link expired' : '') + '</span></div>' +
        (d.note ? '<div class="nline25"><span class="k">Note from client:</span> ' + esc(d.note) + '</div>' : '') +
        (d.folder ? '<div class="fnb25"><span class="k">Folder</span>' + esc(d.folder) + '</div>' : '') + '</div>';
      var em = $('#bem'); if (em && !em.value && d.email) em.value = d.email;
    }).catch(function () { var m2 = $('#bdocs .mut'); if (m2) m2.textContent = ''; });

    // Texts: history + Resend text
    var drawTexts = function (list) {
      var box = $('#btexts'); if (!box) return;
      box.innerHTML = '<div class="thead"><span class="k">Texts</span><button type="button" class="btn pri sm" id="bagain">Resend text</button></div>' +
        (list.length ? '<div class="hist">' + list.map(function (x) { return '<span class="dt">' + md2(x.at) + '</span><span class="' + (x.status === 'failed' || x.status === 'skipped' ? 'bad' : '') + '" title="' + esc(x.error || '') + '">' + (TXT[x.kind] || x.kind) + (x.status === 'queued' ? ' (waiting)' : '') + '</span>'; }).join('') + '</div>' : '<div class="mut">No texts yet.</div>') +
        '<div class="again" id="bagn"><span class="mut">To <b id="bto"></b>:</span><button type="button" class="btn sm" data-rs="created">Booking link</button><button type="button" class="btn sm" data-rs="reminder">Reminder</button></div>';
      $('#bagain').onclick = function () { $('#bto').textContent = $('#bp').value.trim(); $('#bagn').classList.toggle('on'); };
      [].forEach.call(box.querySelectorAll('[data-rs]'), function (bt) {
        bt.onclick = function () { bt.disabled = true; api('POST', '/sms/resend', { token: b.tk, kind: bt.getAttribute('data-rs'), phone: $('#bp').value.trim() }).then(function (r) { smsToast(r.smsRes, 'Texted'); return api('GET', '/sms/log?token=' + encodeURIComponent(b.tk)).then(drawTexts); }).catch(function (er) { bt.disabled = false; fail(er); }); };
      });
    };
    api('GET', '/sms/log?token=' + encodeURIComponent(b.tk)).then(drawTexts).catch(function () {});
    // who booked + what the client changed (from v24)
    api('GET', '/changes/history?token=' + encodeURIComponent(b.tk)).then(function (d) {
      var ACT = { cancel: 'Cancelled', name: 'Edited name', phone: 'Edited phone', email: 'Edited email', callback: 'Call back request', callback_undo: 'Call back withdrawn' };
      if (d.by && $('#bby')) $('#bby').textContent = 'Booked by ' + d.by;
      var lines = d.rows.map(function (r) { return '<li>' + shortTs(r.at) + ' · ' + (ACT[r.kind] || r.kind) + (r.kind === 'callback' || r.kind === 'callback_undo' ? ': ' + esc(r.after) : r.kind === 'cancel' ? '' : ': ' + esc(r.before) + ' → <b>' + esc(r.after) + '</b>') + '</li>'; }).join('');
      if (lines && $('#bhist')) $('#bhist').innerHTML = '<div class="hist24"><ul>' + lines + '</ul></div>';
    }).catch(function () {});
  };

  // v25.2: click on the dark area outside the box = close without saving (appointment popup and Send upload link)
  var _dn = false;
  document.addEventListener('mousedown', function (e) { _dn = !!(e.target.classList && e.target.classList.contains('modal') && e.target.querySelector('.bk25, .sd25, .ws25')); }, true);
  document.addEventListener('mouseup', function (e) {
    if (_dn && e.target.classList && e.target.classList.contains('modal') && e.target.querySelector('.bk25, .sd25, .ws25')) { var host = e.target.parentNode; if (host) host.innerHTML = ''; }
    _dn = false;
  }, true);


  // ================= v25.4 =================
  // zodiac / "Nhịp hôm nay" / Quick reading removed from Home
  window.MECHIPS21 = function () { return ''; };
  pulseHtml = function () { return ''; };

  // keep the scroll position when only the sub-tab / state of the same page changes (Appointment tabs, Fees, Reports, Settings, Accounting …)
  var _render25 = render, _lastPage25 = null;
  render = function () {
    var same = _lastPage25 === S.page, y = window.scrollY, x = window.scrollX;
    var r = _render25.apply(this, arguments);
    _lastPage25 = S.page;
    if (same && (y || x)) window.scrollTo(x, y);
    return r;
  };

  // Appointment header: [View Office Work Schedule] [+ Send upload link]; tabs Office · Daniel · Peter | Document Uploads · Called Request
  var IC_CAL = '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="5" width="18" height="16" rx="2"/><path d="M3 10h18M8 3v4M16 3v4"/></svg>';
  var IC_SEND = '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M22 2 11 13M22 2l-7 20-4-9-9-4z"/></svg>';
  var HBTNS = '<div class="hbtns25"><button class="btn" data-hb="ws">View Office Work Schedule</button><button class="btn pri" data-up="send">+ Send upload link</button></div>';
  var btnRe = function (n) { return new RegExp('<button class="btn[^"]*" data-sub="' + n + '">[\\s\\S]*?<\\/button>'); };
  function fixAppt(h) {
    h = h.replace(/<span class="smschip21[\s\S]*?<\/span>/, '').replace(/<span class="tw21">[^<]*<\/span>/, '');
    h = h.replace(/(<div class="page-head ah21">[\s\S]*?<\/h1><\/div>)(<\/div>)/, function (m, a, b) { return a + HBTNS + b; });
    h = h.replace(btnRe('Work Schedule'), '');
    var up = h.match(btnRe('Uploads')), cl = h.match(btnRe('Called')), add = '';
    if (up) { h = h.replace(up[0], ''); add += up[0].replace('class="btn', 'class="btn sep25'); }
    if (cl) { h = h.replace(cl[0], ''); add += cl[0]; }
    var pe = h.match(btnRe('Peter'));
    return pe ? h.replace(pe[0], function () { return pe[0] + add; }) : h;
  }
  function fixPhone(h) {
    var re = /<div class="pat"><div class="phtabs">[\s\S]*?<\/div>(<button class="btn pri" id="apAdd">[^<]*<\/button>)?<\/div>/, m = h.match(re);
    if (!m) return h;
    var om = m[0].match(/data-sub="Office">([\s\S]*?)<\/button>/), on = S.apptSub, c = function (n) { return on === n ? ' class="on"' : ''; };
    var seg = '<div class="seg25"><div class="sg">' + ['Office', 'Daniel', 'Peter'].map(function (n) { return '<button' + c(n) + ' data-sub="' + n + '">' + (n === 'Office' && om ? om[1] : n) + '</button>'; }).join('') + '</div>' + (m[1] || '') + '</div>';
    var sub = '<div class="sub25"><button' + c('Uploads') + ' data-sub="Uploads">Document Uploads' + (S.upNew ? '<span class="n25">' + S.upNew + '</span>' : '') + '</button><button' + c('Called') + ' data-sub="Called">Called Request</button></div>';
    var acts = '<div class="acts25"><button data-hb="ws">' + IC_CAL + 'Work Schedule</button><button class="pri" data-up="send">' + IC_SEND + 'Send upload link</button></div>';
    return h.replace(re, function () { return '<div class="pat25">' + seg + sub + acts + '</div>'; });
  }
  var _pa4 = pageAppt; pageAppt = function () { return fixAppt(_pa4()); };
  var _ph4 = phoneAppt; phoneAppt = function () { return fixPhone(_ph4()); };

  // read-only popup: this period + next period
  function openWs() {
    var dk = ['mon', 'tue', 'wed', 'thu', 'fri', 'sat', 'sun'], dn = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'], today = todayISO(), h = '';
    (S.sched || []).slice().sort(function (a, b) { return a.start < b.start ? -1 : 1; }).filter(function (p) { return p.end >= today; }).slice(0, 2).forEach(function (p) {
      var tag = (today >= p.start && today <= p.end) ? 'This period' : 'Next period';
      h += '<div class="per"><b>' + md(p.start) + ' – ' + mdy(p.end) + '</b><span class="tag">' + tag + '</span></div><div class="hrs">Mon–Fri ' + esc(p.week) + ' · Sat ' + esc(p.sat) + (p.sun ? ' · Sun ' + esc(p.sun) : '') + '</div><div class="wrap"><table class="t2 sch"><tr><th></th>' + dn.map(function (d) { return '<th>' + d + '</th>'; }).join('') + '</tr>' +
        p.rows.map(function (r) { return '<tr><td><b>' + esc(r.n) + '</b>' + (r.hrs ? ' <span class="muted small">' + esc(r.hrs) + '</span>' : '') + (r.note ? ' <span class="muted small">' + esc(r.note) + '</span>' : '') + '</td>' + dk.map(function (k, ki) { return k in r.days ? '<td class="on">' + dn[ki] + (r.days[k] ? '<small>' + esc(r.days[k]) + '</small>' : '') + '</td>' : '<td></td>'; }).join('') + '</tr>'; }).join('') + '</table></div>';
    });
    $('#modalHost').innerHTML = '<div class="modal"><div class="box ws25"><h3>Office Work Schedule</h3>' + (h || '<div class="muted">No schedule yet.</div>') + '<div class="row-end" style="margin-top:12px"><button class="btn" data-hb="wsx">Close</button></div></div></div>';
  }
  document.addEventListener('click', function (e) {
    var t = e.target.closest && e.target.closest('[data-hb]'); if (!t) return;
    if (t.getAttribute('data-hb') === 'ws') openWs(); else $('#modalHost').innerHTML = '';
  });

  // v25.2: wake the server and its database connection while the page / login screen is still loading
  try { fetch('/api/warm', { credentials: 'same-origin', cache: 'no-store' }).catch(function () {}); } catch (e) { /* ignore */ }
})();
