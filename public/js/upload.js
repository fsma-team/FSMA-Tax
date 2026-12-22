/* v25: client document upload page tax.fsma.team/u/<code> (no login). Files go straight from this browser to Dropbox with a temporary link. */
(function () {
  var app = document.getElementById('app');
  var token = (location.pathname.match(/\/u\/([A-Za-z0-9]+)/) || [])[1] || '';
  var D = null, up = { files: [], sent: 0, noted: false };
  var esc = function (s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); };
  var head = '<img class="logo" src="/img/fs-logo.png" alt="First Source">';
  var OFFICE = '(714) 640-6654';
  function call() { return '<a class="btn pri" href="tel:' + String(D && D.phone || OFFICE).replace(/[^\d+]/g, '') + '">Call ' + esc(D && D.phone || OFFICE) + '</a>'; }
  function post(action, body) {
    return fetch('/api/public/u/' + encodeURIComponent(token) + '/' + action, { method: 'POST', headers: { 'content-type': 'application/json', 'x-tax': '1' }, body: JSON.stringify(body || {}) })
      .then(function (r) { return r.json().then(function (d) { if (!r.ok) throw new Error(d.error || 'Something went wrong.'); return d; }); }, function () { throw new Error('No connection. Please try again.'); });
  }
  function missing() { app.innerHTML = '<section class="card center">' + head + '<div class="rule"></div><h2>Link not found.</h2><p class="muted">Please call ' + OFFICE + ' or email contact@fsma.team.</p></section>'; }
  function expired() { app.innerHTML = '<section class="card center">' + head + '<div class="rule"></div><h2>This link has expired.</h2><p class="muted">Please call our office.</p>' + call() + '</section>'; }

  function draw() {
    var h = '<section class="card">' + head + '<div class="rule"></div><h1 class="up">Send your documents</h1>' +
      '<div class="lab">For</div><div class="val">' + esc(D.name) + '</div>' + (D.appt ? '<div class="lab">Appointment</div><div class="val">' + esc(D.appt) + '</div>' : '') + '<div class="rule sm"></div>' +
      '<p class="note"><b>Send what you have been requested or your tax documents here:</b> W-2, 1099, 1095-A, Stocks and Investment-related Income 1099-B, Your residence’s mortgage &amp; property taxes, Children’s Birth certificates, IDs, School Transcripts,…</p>' +
      '<div class="zone"><input type="file" id="fi" class="hidden" multiple accept=".pdf,.jpg,.jpeg,.png,.heic,.heif,.gif,.webp,.tif,.tiff,.doc,.docx,.xls,.xlsx,.csv,.txt,.rtf,.zip,image/*,application/pdf"><button type="button" class="btn pri" id="pick">Choose files or scan</button>' +
      '<p>PDF preferred · JPG, PNG, HEIC OK · up to ' + D.maxMb + ' MB each</p></div><ul class="files" id="fl"></ul><div id="msgs"></div></section>' +
      '<section class="card tight"><div class="safe"><b>Best: scan all pages into one PDF</b> instead of sending many photos. Clear photos are OK if you can’t scan. Please do <b>not</b> text or email your SSN, bank account or credit card numbers.</div></section>' +
      '<footer>First Source Tax &amp; Insurance Agency · CA Lic. #0H92095<br>9741 Bolsa Avenue Suite 217, Westminster CA 92683<br>' + esc(D.phone) + ' · contact@fsma.team</footer>';
    app.innerHTML = h;
    var fi = document.getElementById('fi');
    document.getElementById('pick').onclick = function () { fi.click(); };
    fi.onchange = function () { var a = [].slice.call(fi.files); fi.value = ''; if (a.length) sendBatch(a); };
    if (up.files.length) renderList();
  }
  function renderList() {
    var ul = document.getElementById('fl'); if (!ul) return;
    ul.innerHTML = up.files.map(function (f, i) {
      return '<li><div class="nm">' + esc(f.name) + '<div class="bar"><i id="b' + i + '"></i></div></div><span class="st' + (f.state === 'ok' ? ' ok2' : f.state === 'bad' ? ' bad' : '') + '" id="s' + i + '">' + (f.state === 'ok' ? 'Sent ✓' : f.state === 'bad' ? esc(f.err || 'Failed') : '0%') + '</span></li>';
    }).join('');
    up.files.forEach(function (f, i) { if (f.state === 'ok') document.getElementById('b' + i).style.width = '100%'; });
  }
  function setP(i, p) { var b = document.getElementById('b' + i), s = document.getElementById('s' + i); if (b) b.style.width = p + '%'; if (s && p < 100) s.textContent = Math.round(p) + '%'; }

  function putOne(i, f, spec) {
    return new Promise(function (resolve) {
      var x = new XMLHttpRequest();
      x.open('POST', spec.url);
      if (spec.demo) x.setRequestHeader('x-tax', '1'); else x.setRequestHeader('Content-Type', 'application/octet-stream');
      x.upload.onprogress = function (e) { if (e.lengthComputable) setP(i, e.loaded / e.total * 100); };
      x.onload = function () { if (x.status >= 200 && x.status < 300) { f.state = 'ok'; resolve(true); } else { f.state = 'bad'; f.err = 'Failed. Please try again.'; resolve(false); } };
      x.onerror = function () { f.state = 'bad'; f.err = 'Failed. Please try again.'; resolve(false); };
      x.send(spec.demo ? new Blob([]) : f.file);
    });
  }
  function sendBatch(list) {
    var m = document.getElementById('msgs'); if (m) m.innerHTML = '';
    var base = up.files.length;
    list.forEach(function (file) { up.files.push({ name: file.name, file: file, state: 'wait' }); });
    renderList();
    post('start', { files: list.map(function (f) { return { name: f.name, size: f.size }; }) }).then(function (r) {
      var done = [];
      var run = function (k) {
        if (k >= list.length) return Promise.resolve();
        var f = up.files[base + k];
        return putOne(base + k, f, r.files[k]).then(function (ok) {
          var s = document.getElementById('s' + (base + k)); if (s) { s.textContent = ok ? 'Sent ✓' : f.err; s.className = 'st ' + (ok ? 'ok2' : 'bad'); }
          if (ok) { document.getElementById('b' + (base + k)).style.width = '100%'; done.push({ name: f.name, size: f.file.size }); }
          return run(k + 1);
        });
      };
      return run(0).then(function () { if (!done.length) return; return post('done', { files: done }).then(function () { up.sent += done.length; afterUpload(); }); });
    }).catch(function (e) {
      for (var k = base; k < up.files.length; k++) { up.files[k].state = 'bad'; up.files[k].err = 'Failed'; }
      renderList(); var m2 = document.getElementById('msgs'); if (m2) m2.innerHTML = '<div class="err" role="alert">' + esc(e.message) + '</div>';
    });
  }
  function afterUpload() {
    var m = document.getElementById('msgs'); if (!m) return;
    if (up.noted) { m.innerHTML = '<div class="ok" role="status">Thank you. Our office has your ' + up.sent + ' file' + (up.sent > 1 ? 's' : '') + '.</div>'; return; }
    m.innerHTML = '<div class="msgcard"><b>Anything you want our office to know?</b> <span class="opt">(optional)</span><textarea id="msg" maxlength="2000" placeholder="Type here…"></textarea>' +
      '<div class="row2"><button type="button" class="btn pri" id="sendm">Send message</button><button type="button" class="btn sec" id="nom">No, I’m done</button></div><div id="merr"></div></div>';
    document.getElementById('nom').onclick = function () { thanks(''); };
    document.getElementById('sendm').onclick = function () {
      var v = document.getElementById('msg').value.trim(); if (!v) { thanks(''); return; }
      var b = this; b.disabled = true;
      post('note', { text: v }).then(function () { thanks(v); }).catch(function (e) { b.disabled = false; document.getElementById('merr').innerHTML = '<div class="err" role="alert">' + esc(e.message) + '</div>'; });
    };
  }
  function thanks(msg) {
    up.noted = true;
    var m = document.getElementById('msgs');
    m.innerHTML = '<div class="ok" role="status">Thank you. Our office has your ' + up.sent + ' file' + (up.sent > 1 ? 's' : '') + (msg ? ' and your message' : '') + '.</div>' + (msg ? '<div class="bubble">' + esc(msg) + '</div>' : '') +
      '<p class="note after">You can add more files anytime. To remove or replace a file, please call ' + esc(D.phone) + '.</p>';
  }
  if (!token) { missing(); return; }
  fetch('/api/public/u/' + encodeURIComponent(token)).then(function (r) { if (!r.ok) throw new Error(r.status); return r.json(); }).then(function (d) { D = d; if (d.expired) expired(); else draw(); }).catch(missing);
})();
