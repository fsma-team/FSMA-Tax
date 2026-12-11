/* v24: Appointment changes (client edits / cancels / call-back requests), new sign-in with passkey, no on-screen instructions. */
(function () {
  S.chg = { unseen: 0, rows: null, calls: [], called: [] };
  var marks = {}, calls = {}; // booking token -> unread change / call back still to do

  function loadChanges(force) {
    if (!S.me) return Promise.resolve();
    return api('GET', '/changes').then(function (d) {
      var sig = JSON.stringify(d), changed = sig !== S._chgSig; S._chgSig = sig; S.chg = d; marks = {}; calls = {};
      d.rows.forEach(function (r) { if (!r.seen_at) marks[r.token] = true; });
      d.calls.forEach(function (r) { calls[r.token] = true; });
      if (!changed && !force) return;
      badge(); paintMarks();
      if (S.page === 'appt' && !uiBusy() && !S._dk) renderKeep();
    }).catch(function () {});
  }
  setInterval(function () { if (S.me && !document.hidden && Date.now() - S.lastAct < 30 * 60 * 1000) loadChanges(); }, 30000);

  var DOT = '<i class="dot241" title="Requested call back"></i>';
  function badge() { // v24.1: yellow dot on the Appointment menu while somebody waits for a call
    [].forEach.call(document.querySelectorAll('#nav [data-p="appt"], #pbar [data-pb="appt"]'), function (b) {
      var x = b.querySelector('.dot241'); if (x) x.remove();
      if (S.chg.calls.length) b.insertAdjacentHTML('beforeend', DOT);
    });
  }
  function paintMarks() {
    [].forEach.call(document.querySelectorAll('td.bk[data-k], .pbk[data-bk]'), function (c) {
      var b = S.bookings[c.getAttribute('data-k') || c.getAttribute('data-bk')];
      c.classList.toggle('chg24', !!(b && b.tk && marks[b.tk]));
      var on = !!(b && b.tk && calls[b.tk]), dot = c.querySelector('.celldot241'); // a real element: the themes hide td::after
      c.classList.toggle('call241', on);
      if (on && !dot) c.insertAdjacentHTML('beforeend', '<i class="celldot241" title="Requested call back"></i>');
      if (!on && dot) dot.remove();
    });
  }

  // ---------- tabs and lists ----------
  var ACT = { cancel: 'Cancelled', name: 'Edited name', phone: 'Edited phone', email: 'Edited email', callback: 'Call back request', callback_undo: 'Call back withdrawn' };
  var shortTs = function (ts) { return new Date(ts).toLocaleString('en-US', { timeZone: 'America/Los_Angeles', month: '2-digit', day: '2-digit', hour: 'numeric', minute: '2-digit' }).replace(',', ''); };
  var hour = function (slot) { var p = String(slot).split(':'), h = +p[0]; return ((h + 11) % 12 + 1) + ':' + p[1] + ' ' + (h < 12 ? 'AM' : 'PM'); };
  var head = function (x) { return '<h2 class="chgh24">' + x + '</h2>'; };
  var none = function (x) { return '<div class="muted">' + x + '</div>'; };

  function changeTable(list, first, when) {
    return '<div class="wrap"><table class="t2 chg24t"><tr><th>' + first + '</th><th>Client</th><th>Actions</th><th>Before</th><th>After</th><th></th></tr>' + list.map(function (r) {
      return '<tr class="' + (r.seen_at ? 'seen' : 'new') + '"><td class="w">' + when(r) + '</td><td><b>' + esc(r.now_client || r.client) + '</b></td><td class="a24 ' + r.kind + '">' + ACT[r.kind] + '</td>' +
        '<td class="muted" data-l="Before">' + esc(r.before || '—') + '</td><td data-l="After">' + esc(r.after) + '</td>' +
        '<td class="w act24">' + (r.seen_at ? '<span class="muted">✓ ' + esc(r.seen_by || '') + '</span>' : '<button data-seen="' + r.id + '">Seen</button>') + ' · <button data-open="' + r.id + '">Open</button></td></tr>';
    }).join('') + '</table></div>';
  }
  function callCards() {
    var list = S.chg.calls;
    return head('Requested call back (' + list.length + ')') + (list.length ? '<div class="cards241">' + list.map(function (r) {
      return '<div class="card241"><i class="dot241"></i><div><b>' + esc(r.now_client || r.client) + '</b><span>' + esc(r.after) + '</span><small>' + esc(r.now_phone) + ' · ' + shortTs(r.at) + '</small></div><button data-called="' + r.id + '">Called</button></div>';
    }).join('') + '</div>' : none('No requests.'));
  }
  function nearList(cal) { // appointments of THIS calendar, today and tomorrow, that the client changed
    var d = S.chg;
    var key = function (r) { return (r.now_day || r.day) + ' ' + (r.now_slot || r.slot); };
    var list = (d.rows || []).filter(function (r) { var day = r.now_day || r.day; return (r.now_cal || r.cal) === cal && (day === d.today || day === d.tomorrow); })
      .sort(function (a, b) { return key(a) < key(b) ? -1 : key(a) > key(b) ? 1 : 0; });
    return head('Changes · today &amp; tomorrow') + (list.length ? changeTable(list, 'Appointment', function (r) { return ((r.now_day || r.day) === d.today ? 'Today ' : 'Tomorrow ') + hour(r.now_slot || r.slot); }) : none('No changes.'));
  }
  function under(cal) { return S.chg.rows ? '<div class="under241">' + (cal === 'Office' ? callCards() : '') + nearList(cal) + '</div>' : ''; }
  function changesPage() {
    if (!S.chg.rows) return head('Client changes made') + none('Đang tải…');
    return head('Client changes made') + (S.chg.rows.length ? changeTable(S.chg.rows, 'Time', function (r) { return shortTs(r.at); }) : none('No changes yet.'));
  }
  function calledPage() {
    var list = S.chg.called;
    return head('Called back') + (list.length ? '<div class="wrap"><table class="t2 chg24t called241"><tr><th>Called at</th><th>Client</th><th>Phone</th><th>Service</th><th>Requested</th><th>Called by</th><th></th></tr>' + list.map(function (r) {
      return '<tr><td class="w">' + shortTs(r.seen_at) + '</td><td><b>' + esc(r.now_client || r.client) + '</b></td><td class="w">' + esc(r.now_phone) + '</td><td>' + esc(r.after) + '</td><td class="muted w" data-l="Requested">' + shortTs(r.at) + '</td><td data-l="Called by"><b>' + esc(r.seen_by || '') + '</b></td><td class="act24"><button data-uncall="' + r.id + '">UNDO</button></td></tr>';
    }).join('') + '</table></div>' : none('Nothing yet.'));
  }

  var OWN = { Changes: changesPage, Called: calledPage };
  var tabBtns = function () {
    return '<button class="btn' + (S.apptSub === 'Changes' ? ' on' : '') + '" data-sub="Changes">Appointment changes' + (S.chg.unseen ? ' (' + S.chg.unseen + ')' : '') + '</button>' +
      '<button class="btn' + (S.apptSub === 'Called' ? ' on' : '') + '" data-sub="Called">Called back</button>';
  };
  var officeDot = function (h) { return S.chg.calls.length ? h.replace(/(data-sub="Office">Office)(<\/button>)/, '$1' + DOT + '$2') : h; };
  var SUBS = ['Office', 'Daniel', 'Peter', 'Work Schedule'];
  var CALS = ['Office', 'Daniel', 'Peter'];

  var _pa = pageAppt;
  pageAppt = function () {
    if (OWN[S.apptSub]) {
      return officeDot('<div class="appt21 apx apv-4 pst-1"><div class="appt19"><div class="page-head ah21"><div><h1>Appointment</h1></div></div><div class="sub-tabs abar21">' +
        SUBS.map(function (n) { return '<button class="btn" data-sub="' + n + '">' + n + '</button>'; }).join('') + tabBtns() + '</div>' + OWN[S.apptSub]() + '</div></div>');
    }
    var h = _pa().replace(/(<button class="btn[^"]*" data-sub="Work Schedule">Work Schedule<\/button>)/, '$1' + tabBtns());
    return officeDot(h) + (CALS.indexOf(S.apptSub) >= 0 ? under(S.apptSub) : '');
  };
  var _ph = phoneAppt;
  phoneAppt = function () {
    var btns = '<button class="' + (S.apptSub === 'Changes' ? 'on' : '') + '" data-sub="Changes">Changes' + (S.chg.unseen ? ' (' + S.chg.unseen + ')' : '') + '</button>' +
      '<button class="' + (S.apptSub === 'Called' ? 'on' : '') + '" data-sub="Called">Called</button>';
    if (OWN[S.apptSub]) return officeDot('<div class="pat"><div class="phtabs">' + CALS.map(function (n) { return '<button data-sub="' + n + '">' + n + '</button>'; }).join('') + btns + '</div></div>') + OWN[S.apptSub]();
    var h = _ph().replace(/(data-sub="Peter">Peter<\/button>)/, '$1' + btns);
    return officeDot(h) + (CALS.indexOf(S.apptSub) >= 0 ? under(S.apptSub) : '');
  };
  var _bp = bindPhoneAppt;
  bindPhoneAppt = function () {
    if (!OWN[S.apptSub]) return _bp.apply(this, arguments);
    $$('[data-sub]').forEach(function (b) { b.onclick = function () { S.apptSub = b.getAttribute('data-sub'); render(); }; });
  };

  function openChange(r) {
    var tk = r.token, cal = r.now_cal || r.cal, day = r.now_day || r.day, slot = r.now_slot || r.slot;
    S.apptSub = cal; S.weekStart = mondayISO(day); S.pday = day; render();
    refreshWeek(S.weekStart).then(function () {
      render();
      var k = cal + '|' + day + '|' + slot;
      if (S.bookings[k] && S.bookings[k].tk === tk) openBooking(k, k.split('|'));
      else toast('Hẹn này đã bị hủy', true);
    });
  }
  document.addEventListener('click', function (e) {
    var t = e.target.closest && e.target.closest('.chg24t [data-seen], .chg24t [data-open], .chg24t [data-uncall], [data-called]');
    if (!t) return;
    var done = function () { return loadChanges(true); };
    if (t.hasAttribute('data-called')) { t.disabled = true; api('POST', '/changes/' + t.getAttribute('data-called') + '/seen').then(done).catch(fail); }
    else if (t.hasAttribute('data-uncall')) api('POST', '/changes/' + t.getAttribute('data-uncall') + '/unseen').then(done).catch(fail);
    else if (t.hasAttribute('data-seen')) api('POST', '/changes/' + t.getAttribute('data-seen') + '/seen').then(done).catch(fail);
    else { var id = +t.getAttribute('data-open'); var r = S.chg.rows.filter(function (x) { return x.id === id; })[0]; if (r) openChange(r); }
  });

  // ---------- booking pop-up: who booked + what the client changed ----------
  var _ob = openBooking;
  openBooking = function (k, p) {
    _ob.apply(this, arguments);
    var b = S.bookings[k];
    if (!b || !b.tk) return;
    api('GET', '/changes/history?token=' + encodeURIComponent(b.tk)).then(function (d) {
      var box = document.querySelector('#modalHost .box .row-end'); if (!box) return;
      var lines = d.rows.map(function (r) { return '<li>' + shortTs(r.at) + ' · ' + ACT[r.kind] + (r.kind === 'callback' || r.kind === 'callback_undo' ? ': ' + esc(r.after) : r.kind === 'cancel' ? '' : ': ' + esc(r.before) + ' → <b>' + esc(r.after) + '</b>') + '</li>'; }).join('');
      if (!lines && !d.email) return;
      box.insertAdjacentHTML('beforebegin', '<div class="hist24">' + (d.email ? '<div>Email: ' + esc(d.email) + '</div>' : '') + (lines ? '<ul>' + (d.by ? '<li class="muted">Booked by ' + esc(d.by) + '</li>' : '') + lines + '</ul>' : '') + '</div>');
    }).catch(function () {});
  };


  // ---------- sign in (new design) + passkey ----------
  var PK = {
    dec: function (s) { s = s.replace(/-/g, '+').replace(/_/g, '/'); var b = atob(s + '==='.slice((s.length + 3) % 4)), a = new Uint8Array(b.length); for (var i = 0; i < b.length; i++) a[i] = b.charCodeAt(i); return a.buffer; },
    enc: function (buf) { var a = new Uint8Array(buf), s = ''; for (var i = 0; i < a.length; i++) s += String.fromCharCode(a[i]); return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, ''); },
    ok: function () { return !!(window.PublicKeyCredential && navigator.credentials); },
    create: function (o) {
      var p = Object.assign({}, o, { challenge: PK.dec(o.challenge), user: Object.assign({}, o.user, { id: PK.dec(o.user.id) }), excludeCredentials: (o.excludeCredentials || []).map(function (c) { return Object.assign({}, c, { id: PK.dec(c.id) }); }) });
      return navigator.credentials.create({ publicKey: p }).then(function (c) {
        return { id: c.id, rawId: PK.enc(c.rawId), type: c.type, clientExtensionResults: c.getClientExtensionResults(), response: { clientDataJSON: PK.enc(c.response.clientDataJSON), attestationObject: PK.enc(c.response.attestationObject), transports: c.response.getTransports ? c.response.getTransports() : [] } };
      });
    },
    get: function (o) {
      var p = Object.assign({}, o, { challenge: PK.dec(o.challenge), allowCredentials: (o.allowCredentials || []).map(function (c) { return Object.assign({}, c, { id: PK.dec(c.id) }); }) });
      return navigator.credentials.get({ publicKey: p }).then(function (c) {
        return { id: c.id, rawId: PK.enc(c.rawId), type: c.type, clientExtensionResults: c.getClientExtensionResults(), response: { clientDataJSON: PK.enc(c.response.clientDataJSON), authenticatorData: PK.enc(c.response.authenticatorData), signature: PK.enc(c.response.signature), userHandle: c.response.userHandle ? PK.enc(c.response.userHandle) : undefined } };
      });
    },
    why: function (e) { return e && e.name === 'NotAllowedError' ? 'Cancelled or timed out. Please try again.' : e && e.name === 'InvalidStateError' ? 'This device already has a passkey for this account.' : (e && e.message) || 'Passkey failed. Please try again.'; }
  };
  var deviceName = function () { var u = navigator.userAgent; return /iPhone/.test(u) ? 'iPhone' : /iPad/.test(u) ? 'iPad' : /Android/.test(u) ? 'Android' : /Mac/.test(u) ? 'Mac' : /Windows/.test(u) ? 'Windows PC' : 'Device'; };

  function frame(inner) {
    document.title = 'Sign in';
    $('#root').innerHTML = '<div class="si24"><div class="si24-pic"><div><b>Tax · Life · Health</b><span>All under one roof.</span></div></div><div class="si24-main"><div class="si24-box">' +
      '<div class="si24-brand"><img src="/img/fs-logo.png" alt="First Source"><span>TAX PORTAL</span></div>' + inner + '</div></div></div>';
  }
  var trustBox = '<label class="si24-chk"><input type="checkbox" id="trust"> Trust this computer for 30 days</label>';
  function signedOutError(er) { if (er.status === 440) showLogin(er.message); else if ($('#le')) $('#le').textContent = er.message; }

  showLogin = function (msg) {
    S.me = null;
    frame('<h1>Welcome back</h1>' + (msg ? '<div class="si24-msg">' + esc(msg) + '</div>' : '') +
      '<form id="lf"><label>Username<input type="text" id="lu" autocomplete="username" autocapitalize="none" required></label><label>Password<input type="password" id="lp" autocomplete="current-password" required></label><div class="err" id="le" role="alert"></div><button class="si24-btn" type="submit">Sign in</button></form>');
    $('#lu').focus();
    $('#lf').onsubmit = function (e) {
      e.preventDefault(); $('#le').textContent = '';
      api('POST', '/login', { username: $('#lu').value, password: $('#lp').value }).then(function (d) {
        if (d.mfa === 'enroll') setupScreen(d.ticket); else if (d.mfa === 'verify') verifyScreen(d.ticket); else start();
      }).catch(function (er) { $('#le').textContent = er.message; });
    };
  };

  function setupScreen(ticket) {
    frame('<h1>Set up your passkey</h1><p class="si24-p">Face ID, fingerprint or Windows PIN.</p>' + trustBox + '<div class="err" id="le" role="alert"></div><button class="si24-btn" id="pkGo">Create passkey</button><button class="si24-link" id="back">Back</button>');
    $('#back').onclick = function () { showLogin(); };
    if (!PK.ok()) { $('#le').textContent = 'This browser does not support passkeys. Please use Chrome, Edge or Safari.'; return; }
    $('#pkGo').onclick = function () {
      var b = this, trust = $('#trust').checked; b.disabled = true; $('#le').textContent = '';
      api('POST', '/mfa/options', { ticket: ticket }).then(function (d) { return PK.create(d.options).catch(function (e) { throw new Error(PK.why(e)); }); })
        .then(function (resp) { return api('POST', '/mfa/register', { ticket: ticket, response: resp, name: deviceName(), trust: trust }); })
        .then(function (d) { codesScreen(d.codes, start); })
        .catch(function (er) { b.disabled = false; signedOutError(er); });
    };
  }

  function codesHtml(codes) { return '<div class="si24-codes">' + codes.map(function (c) { return '<span>' + c + '</span>'; }).join('') + '</div><p class="si24-p">Each code works once. Shown only now.</p>'; }
  function printCodes(codes) {
    var d = document.createElement('div'); d.className = 'print24';
    d.innerHTML = '<h2>First Source Tax Portal · backup codes</h2>' + codes.map(function (c) { return '<p>' + c + '</p>'; }).join('');
    document.body.appendChild(d); document.body.classList.add('printing24'); window.print(); document.body.classList.remove('printing24'); d.remove();
  }
  function codesScreen(codes, done) {
    frame('<h1>Save your backup codes</h1>' + codesHtml(codes) + '<button class="si24-btn sec" id="pr">Print</button><button class="si24-btn" id="ok">Done</button>');
    $('#pr').onclick = function () { printCodes(codes); };
    $('#ok').onclick = done;
  }

  function verifyScreen(ticket) {
    frame('<h1>Confirm it’s you</h1>' + trustBox + '<div class="err" id="le" role="alert"></div><button class="si24-btn" id="pkGo">Use passkey</button><button class="si24-link" id="useCode">Use a backup code</button><button class="si24-link" id="back">Back</button>');
    $('#back').onclick = function () { showLogin(); };
    $('#useCode').onclick = function () { codeScreen(ticket); };
    var go = function () {
      var b = $('#pkGo'), trust = $('#trust').checked; b.disabled = true; $('#le').textContent = '';
      api('POST', '/mfa/options', { ticket: ticket }).then(function (d) { return PK.get(d.options).catch(function (e) { throw new Error(PK.why(e)); }); })
        .then(function (resp) { return api('POST', '/mfa/verify', { ticket: ticket, response: resp, trust: trust }); })
        .then(function () { start(); })
        .catch(function (er) { b.disabled = false; signedOutError(er); });
    };
    $('#pkGo').onclick = go;
    if (!PK.ok()) { codeScreen(ticket); }
  }
  function codeScreen(ticket) {
    frame('<h1>Backup code</h1><form id="bf"><label>8-digit code<input type="text" id="code" inputmode="numeric" autocomplete="one-time-code" maxlength="9" required></label>' + trustBox + '<div class="err" id="le" role="alert"></div><button class="si24-btn" type="submit">Sign in</button></form><button class="si24-link" id="back">Back</button>');
    $('#code').focus(); $('#back').onclick = function () { showLogin(); };
    $('#bf').onsubmit = function (e) {
      e.preventDefault(); $('#le').textContent = '';
      api('POST', '/mfa/backup', { ticket: ticket, code: $('#code').value, trust: $('#trust').checked }).then(function () { start(); }).catch(signedOutError);
    };
  }

  // ---------- Settings > Users: my passkeys, codes, reset the other admin ----------
  var mine = null;
  function loadMine() { api('GET', '/my/mfa').then(function (d) { mine = d; paintSec(); }).catch(function () {}); }
  function paintSec() {
    var el = $('#sec24'); if (!el || !mine) return;
    var others = (S.users || []).filter(function (u) { return u.role === 'Admin' && u.active && u.id !== S.me.id; });
    el.innerHTML = '<h3>2-step sign-in</h3><div class="sec24-row"><b>My passkeys:</b> ' + (mine.passkeys.length ? mine.passkeys.map(function (p) { return esc(p.name || 'Device') + ' <span class="muted">(' + fmtTs(p.created_at).split(',')[0] + ')</span>'; }).join(' · ') : '—') +
      ' <button class="btn sm" id="pkAdd">+ Add this device</button></div><div class="sec24-row"><b>Backup codes left:</b> ' + mine.codes + ' <button class="btn sm" id="bcNew">New codes</button></div>' +
      others.map(function (u) { return '<div class="sec24-row">' + esc(u.n) + ' <button class="btn sm" data-mfar="' + u.id + '">Reset passkey</button></div>'; }).join('');
    $('#pkAdd').onclick = function () {
      api('POST', '/my/mfa/add/options').then(function (d) { return PK.create(d.options).catch(function (e) { throw new Error(PK.why(e)); }).then(function (resp) { return api('POST', '/my/mfa/add', { ticket: d.ticket, response: resp, name: deviceName() }); }); })
        .then(function () { toast('Passkey added'); loadMine(); }).catch(fail);
    };
    $('#bcNew').onclick = function () {
      if (!confirm('Tạo 8 mã mới? Mã cũ sẽ hết dùng.')) return;
      api('POST', '/my/mfa/codes').then(function (d) {
        var m = $('#modalHost');
        m.innerHTML = '<div class="modal"><div class="box"><h3>Backup codes</h3>' + codesHtml(d.codes) + '<div class="row-end"><button class="btn" id="pr">Print</button><button class="btn pri" id="ok">Done</button></div></div></div>';
        $('#pr').onclick = function () { printCodes(d.codes); }; $('#ok').onclick = function () { m.innerHTML = ''; loadMine(); };
      }).catch(fail);
    };
    $$('[data-mfar]').forEach(function (b) {
      b.onclick = function () {
        var u = others.filter(function (x) { return x.id === +b.getAttribute('data-mfar'); })[0];
        if (!confirm('Reset passkey của ' + u.n + '? Lần đăng nhập sau sẽ phải tạo passkey mới.')) return;
        api('POST', '/users/' + u.id + '/mfa-reset').then(function () { toast('Đã reset passkey của ' + u.n); }).catch(fail);
      };
    });
  }
  function addSec() {
    if (!S.me || S.page !== 'settings' || S.setSub !== 'users' || !isAdmin() || $('#sec24')) return;
    if (isPhone() && !S.pSet) return;
    var pg = $('#page'); if (!pg) return;
    pg.insertAdjacentHTML('beforeend', '<div class="card sec24" id="sec24"></div>');
    if (mine) paintSec();
    loadMine();
  }

  var _render = render;
  render = function () { _render.apply(this, arguments); if (S.me) { badge(); paintMarks(); addSec(); } };
  var _bs = buildShell;
  buildShell = function () { _bs.apply(this, arguments); loadChanges(true); };
  var _rw = refreshWeek;
  refreshWeek = function () { return _rw.apply(this, arguments).then(function (x) { paintMarks(); return x; }); };
})();
