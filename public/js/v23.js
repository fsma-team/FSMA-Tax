// v23: every page has its own address (#/payroll/biz, #/staff/daniel ...) and its own browser-tab title.
// Why: before, clicking a menu only changed a variable in memory, so Back left the site and F5 went Home.
// How: wrap render() once (outermost). After each render we write the current page into the URL (pushState),
// and on Back/Forward (hashchange) we read the URL back into S.page + sub-state and render again.
(function () {
  var TITLE = { home: 'Tax Home', fees: 'Fees', appt: 'Appointments', attn: 'Attention', tools: 'Tools', acct: 'Accounting', records: 'Records', pay: 'Payroll', settings: 'Settings', search: 'Search', psearch: 'Search' };
  var PATH = { home: 'home', fees: 'fees', appt: 'appointments', attn: 'attention', tools: 'tools', acct: 'accounting', records: 'records', pay: 'payroll', settings: 'settings' };
  var FEE_SUB = ['fees', 'eic'], REC_SUB = ['summary', 'report', 'prep', 'daily', 'clients'], ACCT_SUB = ['cash', 'pay'];
  var SET_SUB = ['users', 'tabs', 'appt', 'sched', 'fees', 'sms', 'log', 'backup'];
  var firstDone = false, applying = false;

  function slug(s) { return String(s || '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, ''); }
  function dec(s) { try { return decodeURIComponent(s); } catch (e) { return s; } }
  function staffBySlug(sl) { return (S.staff || []).filter(function (s) { return slug(s.name) === sl || String(s.id) === sl; })[0]; }

  // state -> hash
  function hashNow() {
    var p = S.page, h;
    if (p === 'search' || p === 'psearch') return null; // search results keep the current address
    if (sById(p)) { var st = sById(p); return '#/staff/' + (slug(st.name) || st.id); }
    h = '#/' + (PATH[p] || 'home');
    if (p === 'fees' && S.feeSub && S.feeSub !== 'fees') h += '/' + S.feeSub;
    else if (p === 'appt' && S.apptSub && S.apptSub !== 'Office') h += '/' + encodeURIComponent(S.apptSub);
    else if (p === 'records' && S.recSub && S.recSub !== 'summary') h += '/' + S.recSub;
    else if (p === 'acct' && S.acctSub && S.acctSub !== 'cash') h += '/' + S.acctSub;
    else if (p === 'settings' && S.setSub && S.setSub !== 'users') h += '/' + S.setSub;
    else if (p === 'pay' && window.PAY20) { var r = PAY20.route(); if (r && r !== 'home') h += '/' + r; }
    return h;
  }

  function titleNow() {
    var p = S.page;
    if (sById(p)) return sById(p).name;
    return TITLE[p] || 'Tax';
  }

  // hash -> state (returns true if it understood the address)
  function applyHash(hash) {
    var m = String(hash || '').replace(/^#\/?/, '').split('/');
    var a = (m[0] || 'home').toLowerCase(), b = m.slice(1).join('/');
    if (a === 'staff') { var st = staffBySlug(dec(b)); if (!st) return false; S.page = st.id; return true; }
    var page = Object.keys(PATH).filter(function (k) { return PATH[k] === a; })[0];
    if (!page) return false;
    S.page = page;
    if (page === 'fees') S.feeSub = FEE_SUB.indexOf(b) >= 0 ? b : 'fees';
    if (page === 'records') S.recSub = REC_SUB.indexOf(b) >= 0 ? b : 'summary';
    if (page === 'acct') S.acctSub = ACCT_SUB.indexOf(b) >= 0 ? b : 'cash';
    if (page === 'settings') { S.setSub = SET_SUB.indexOf(b) >= 0 ? b : 'users'; if (S.pSet !== undefined) S.pSet = b && SET_SUB.indexOf(b) >= 0 ? b : null; }
    if (page === 'appt') {
      var v = b ? dec(b) : 'Office';
      var ok = v === 'Office' || v === 'Work Schedule' || v === 'Changes' || v === 'Called' || v === 'Uploads' || (S.staff || []).some(function (s) { return s.name === v; });
      S.apptSub = ok ? v : 'Office';
    }
    if (page === 'pay' && window.PAY20) PAY20.go(b || 'home', true);
    return true;
  }

  var _render = render;
  render = function () {
    if (!S.me) return _render.apply(this, arguments);
    if (!firstDone) { // opening / refreshing the site on a deep link
      firstDone = true;
      if (location.hash && location.hash.length > 2) { applying = true; try { applyHash(location.hash); } catch (e) { console.warn(e); } applying = false; }
    }
    _render.apply(this, arguments);
    sync();
  };

  // write the current page into the tab title + address bar (also called by Payroll's own sub-menu)
  function sync() {
    try {
      if (!S.me) return;
      document.title = titleNow();
      var h = hashNow();
      if (h && h !== location.hash) {
        if (!location.hash || location.hash.length <= 2 || applying) history.replaceState(null, '', h); // first load / Back: no extra history step
        else history.pushState(null, '', h);
      }
    } catch (e) { console.warn(e); }
  }
  window.V23 = { sync: sync };

  // Back / Forward / address typed by hand
  window.addEventListener('hashchange', function () {
    if (!S.me) return;
    if (location.hash === hashNow()) return; // our own pushState never lands here, this is just a safety
    applying = true;
    try { if (applyHash(location.hash)) { render(); window.scrollTo(0, 0); } } catch (e) { console.warn(e); }
    applying = false;
  });
})();
