/* v24: customer page tax.fsma.team/b/<code> (no login). Data: /api/public/b/<code> */
(function () {
  var app = document.getElementById('app');
  var token = (location.pathname.match(/\/b\/([A-Za-z0-9]+)/) || [])[1] || '';
  var D = null, panel = '', err = '', saved = '', busy = false, draft = null;
  var OFFICE = '(714) 640-6654';
  var esc = function (s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); };
  var icon = function (p) { return '<svg aria-hidden="true" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round">' + p + '</svg>'; };
  var I = {
    edit: icon('<path d="M4 20l1-4L16 5l3 3L8 19z"/>'),
    cal: icon('<rect x="4" y="5" width="16" height="15" rx="2"/><path d="M4 10h16M9 3v4M15 3v4M12 13v4M10 15h4"/>'),
    pin: icon('<path d="M12 21s-6-5.6-6-11a6 6 0 0 1 12 0c0 5.4-6 11-6 11z"/><circle cx="12" cy="10" r="2.2"/>'),
    move: icon('<rect x="4" y="5" width="16" height="15" rx="2"/><path d="M4 10h16M9 3v4M15 3v4M9 15h6M13 13l2 2-2 2"/>'),
    x: icon('<circle cx="12" cy="12" r="8.5"/><path d="M9 9l6 6M15 9l-6 6"/>'),
    up: icon('<path d="M12 16V5M7.5 9.5L12 5l4.5 4.5M5 19h14"/>') // v25
  };
  var SVC = [['health', 'Obamacare & Medicare', 'Compare health plans and see what you may qualify for.'],
    ['business', 'Business services', 'Payroll, bookkeeping, sales tax. Open or close an LLC or C-Corp.'],
    ['life', 'Life insurance', 'Protect the people who count on you.'],
    ['loan', 'Home loan', 'Know your budget before you start shopping.']];
  var tel = function () { return 'tel:' + String(D.phone || OFFICE).replace(/[^\d+]/g, ''); };
  var call = function () { return '<a class="btn pri" href="' + tel() + '">Call ' + esc(D.phone) + '</a>'; };
  var fmtPhone = function (v) { var d = String(v || '').replace(/\D/g, ''); return d.length === 10 ? '(' + d.slice(0, 3) + ') ' + d.slice(3, 6) + '-' + d.slice(6) : v; };
  var head = '<img class="logo" src="/img/fs-logo.png" alt="First Source">';

  function row(k, ic, label, red) { return '<button type="button" class="row' + (red ? ' red' : '') + '" data-open="' + k + '" aria-expanded="' + (panel === k) + '">' + ic + label + '</button>'; }
  function panels(k) {
    if (panel !== k) return '';
    if (k === 'edit') return '<form class="sub" id="ef"><label>Name<input id="en" autocomplete="name" value="' + esc(draft.name) + '"></label><label>Phone<input id="ep" type="tel" autocomplete="tel" value="' + esc(draft.phone) + '"></label>' +
      '<label>Email<input id="ee" type="email" autocomplete="email" placeholder="you@example.com" value="' + esc(draft.email) + '"></label>' + (err ? '<div class="err" role="alert">' + esc(err) + '</div>' : '') + '<button class="btn pri" type="submit"' + (busy ? ' disabled' : '') + '>Save</button></form>';
    if (k === 'cal') return '<div class="sub"><a class="btn sec" href="/api/public/b/' + esc(token) + '/ics">Apple / Outlook</a><a class="btn sec" target="_blank" rel="noopener" href="' + esc(D.google) + '">Google Calendar</a></div>';
    if (k === 'dir') { var q = encodeURIComponent(D.address); return '<div class="sub"><span>' + esc(D.address) + '</span><a class="btn sec" target="_blank" rel="noopener" href="https://www.google.com/maps/search/?api=1&query=' + q + '">Google Maps</a><a class="btn sec" target="_blank" rel="noopener" href="https://maps.apple.com/?q=' + q + '">Apple Maps</a></div>'; }
    if (k === 'move') return '<div class="sub"><span>To reschedule, please call our office.</span>' + call() + '</div>';
    if (k === 'cancel') return D.canCancel
      ? '<div class="sub"><b>Cancel your appointment on ' + esc(D.date) + '?</b>' + (err ? '<div class="err" role="alert">' + esc(err) + '</div>' : '') + '<button type="button" class="btn danger" id="cxYes"' + (busy ? ' disabled' : '') + '>Yes, cancel booking</button><button type="button" class="btn sec" data-open="">Keep my booking</button></div>'
      : '<div class="sub"><span>Online cancellation closes the day before your appointment. Please call us.</span>' + call() + '</div>';
    return '';
  }
  function services() {
    return '<section class="card svc"><div class="head"><h2>Free 30-minute consultation</h2><p>Have questions beyond your tax return? Pick a topic and we’ll call you back.</p></div><div class="grid">' +
      SVC.map(function (s, i) {
        var on = D.requested.indexOf(s[0]) >= 0;
        return '<div class="tile' + (on ? ' on' : '') + '"><span class="dot d' + i + '"></span><b>' + esc(s[1]) + '</b><p>' + esc(s[2]) + '</p>' +
          (on ? '<div class="done"><span>✓ Request sent</span><button type="button" class="link undo" data-svc="' + s[0] + '" data-on="0">Undo</button></div>'
            : '<button type="button" class="ask" data-svc="' + s[0] + '" data-on="1">Request a callback</button>') + '</div>';
      }).join('') + '</div><div class="trust"><span><i>★</i> 4.9 on Google (34 reviews)</span><span>Multi-licensed since 2012</span></div></section>';
  }
  function tail() {
    return '<section class="site"><h2>Tax · Life · Health, under one roof</h2><a class="btn go" href="https://fsma.team" target="_blank" rel="noopener">Visit our website →</a><div class="social"><a href="https://www.facebook.com/fsma.team" target="_blank" rel="noopener">Facebook</a><a href="https://www.instagram.com/fsma.team" target="_blank" rel="noopener">Instagram</a><a href="https://www.yelp.com/biz/first-source-insurance-agency-westminster-4" target="_blank" rel="noopener">Yelp</a></div></section>' +
      '<footer>First Source Tax &amp; Insurance Agency · CA Lic. #0H92095<br>Daniel Phan · CA Lic. #0K30131<br>' + esc(D.address) + '<br>' + esc(D.phone) + ' · ' + esc(D.email) + '<br><a href="https://fsma.team/privacy" target="_blank" rel="noopener">Privacy</a> · <a href="https://fsma.team/terms" target="_blank" rel="noopener">Terms</a></footer>';
  }
  function draw() {
    if (D.expired) { app.innerHTML = '<section class="card center">' + head + '<div class="rule"></div><h2>This link has expired.</h2><p class="muted">Please call our office.</p>' + call() + '</section>'; return; }
    var cx = D.phase === 'cancelled', after = D.phase === 'after';
    var h = '<section class="card">' + head + '<div class="mark' + (cx ? ' cx' : '') + '"><svg aria-hidden="true" width="34" height="34" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="' + (cx ? 'M7 7l10 10M17 7L7 17' : 'M5 12.5l4.5 4.5L19 7.5') + '"/></svg></div>' +
      '<h1>' + (cx ? 'Your booking has been cancelled' : after ? 'Thank you for visiting First Source' : 'You have a booking with First Source!') + '</h1><div class="rule"></div>' +
      '<div class="lab">Date</div><div class="val' + (cx ? ' cx' : '') + '">' + esc(D.date) + ' at ' + esc(D.time) + ' PT</div><div class="lab">Name</div><div class="val">' + esc(D.name) + '</div>' +
      (D.customerPhone ? '<div class="lab">Phone</div><div class="val">' + esc(D.customerPhone) + '</div>' : '') + (D.customerEmail ? '<div class="lab">Email</div><div class="val">' + esc(D.customerEmail) + '</div>' : '');
    if (saved) h += '<div class="rule"></div><div class="ok" role="status">' + esc(saved) + '</div>';
    if (D.phase === 'upcoming') h += '<div class="rule"></div><a class="row" href="/u/' + esc(token) + '">' + I.up + 'Upload documents</a>' + row('edit', I.edit, 'Edit details') + panels('edit') + row('cal', I.cal, 'Add to calendar') + panels('cal') + row('dir', I.pin, 'Get directions') + panels('dir') + row('move', I.move, 'Reschedule') + panels('move') + row('cancel', I.x, 'Cancel booking', true) + panels('cancel');
    if (cx) h += '<div class="rule"></div><p class="center">To book a new time, please call our office.</p>' + call();
    h += '</section>';
    if (after) h += '<section class="card center"><h2>We value your feedback</h2><p class="muted">Please take a moment to share your experience with our team.</p><a class="btn pri" href="' + esc(D.review) + '" target="_blank" rel="noopener">Leave a Google review</a></section>';
    if (D.phase === 'upcoming') h += '<section class="card tight"><h2>What to bring</h2><ul class="bring"><li>Photo ID</li><li>Tax documents (W-2, 1099, K-1…)</li><li>Home mortgage &amp; property tax</li><li>Health insurance (1095-A, B or C)</li></ul></section>';
    app.innerHTML = h + services() + tail();
    bind();
  }
  function post(action, body) {
    return fetch('/api/public/b/' + encodeURIComponent(token) + '/' + action, { method: 'POST', headers: { 'content-type': 'application/json', 'x-tax': '1' }, body: JSON.stringify(body || {}) })
      .then(function (r) { return r.json().then(function (d) { if (!r.ok) throw new Error(d.error || 'Something went wrong.'); return d; }); }, function () { throw new Error('No connection. Please try again.'); });
  }
  function keep() { if (document.getElementById('en')) draft = { name: document.getElementById('en').value, phone: document.getElementById('ep').value, email: document.getElementById('ee').value }; }
  function bind() {
    [].forEach.call(app.querySelectorAll('[data-open]'), function (b) {
      b.onclick = function () {
        var k = b.getAttribute('data-open'); panel = panel === k ? '' : k; err = ''; saved = '';
        if (panel === 'edit') draft = { name: D.name, phone: D.customerPhone, email: D.customerEmail };
        draw();
      };
    });
    var f = document.getElementById('ef');
    if (f) {
      document.getElementById('ep').onblur = function () { this.value = fmtPhone(this.value); };
      f.onsubmit = function (e) {
        e.preventDefault(); if (busy) return; keep(); busy = true; err = ''; draw();
        post('edit', draft).then(function (d) { D = d; busy = false; panel = ''; saved = 'Saved. Our office has your new details.'; draw(); })
          .catch(function (x) { busy = false; err = x.message; draw(); });
      };
    }
    var y = document.getElementById('cxYes');
    if (y) y.onclick = function () { busy = true; err = ''; draw(); post('cancel').then(function (d) { D = d; busy = false; panel = ''; draw(); window.scrollTo(0, 0); }).catch(function (x) { busy = false; err = x.message; draw(); }); };
    [].forEach.call(app.querySelectorAll('[data-svc]'), function (b) {
      b.onclick = function () {
        keep(); b.disabled = true;
        post('callback', { service: b.getAttribute('data-svc'), on: b.getAttribute('data-on') === '1' }).then(function (d) { D = d; draw(); }).catch(function (x) { b.disabled = false; alert(x.message); });
      };
    });
  }
  function missing() { app.innerHTML = '<section class="card center">' + head + '<div class="rule"></div><h2>Link not found.</h2><p class="muted">Please call ' + OFFICE + ' or email contact@fsma.team.</p></section>'; }
  if (!token) { missing(); return; }
  fetch('/api/public/b/' + encodeURIComponent(token)).then(function (r) { if (!r.ok) throw new Error(r.status); return r.json(); }).then(function (d) { D = d; draw(); }).catch(missing);
})();
