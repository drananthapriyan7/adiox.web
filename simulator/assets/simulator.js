/* ═══════════════════════════════════════════════════════════════
   ADIOX CHALLENGE SIMULATOR — page behaviour
   Data from the portal's public API:
     GET https://portal.adiox.io/api/public/simulators
     → { generatedAt, cancelWindowMinutes, customFeeTiers: [ { fromDays, toDays, fee } ], counts: { presets, attemptsFinished },
         presets: [ { id, name, description, status, fee, initialBalance, leverage, mode: "target"|"survival", targetPct,
           overallLossPct, dailyLossPct, duration, durationType, durationLabel, consistency: { maxDaySharePct, minTradingDays }|null,
           allowedSymbols, creditAllowedPct, timesPlayed, results: { completed, passed, passRatePct }|null } ],
         custom: { id, name, description, balance: {min,max}, targetPct: {min,max}, overallLossPct: {min,max},
           dailyLossPct: {min,max}, leverage: {min,max}, tradingDays: {min,max}, creditAllowedPct } | null }
   The "Build your own" checks mirror ChallengeSimulatorService.ValidateCustomSettings and the fee its
   CalculateCustomChallengeFee.
═══════════════════════════════════════════════════════════════ */
(function () {
  'use strict';
  document.documentElement.classList.add('js');
  var $ = function (s, r) { return (r || document).querySelector(s); };
  var $$ = function (s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); };
  var num = function (v) { var n = parseFloat(v); return isFinite(n) ? n : 0; };
  var has = function (v) { return v !== null && v !== undefined && v !== '' && isFinite(parseFloat(v)); };
  var esc = function (s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); };
  var PORTAL = 'https://portal.adiox.io';

  /* ─── Reveal + section highlight ─── */
  var rv = $$('.rv');
  if ('IntersectionObserver' in window) {
    var io = new IntersectionObserver(function (es) { es.forEach(function (e) { if (e.isIntersecting) { e.target.classList.add('in'); io.unobserve(e.target); } }); }, { rootMargin: '0px 0px -6% 0px', threshold: 0.05 });
    rv.forEach(function (el) { io.observe(el); });
    var links = $$('.hnav a'), map = {};
    links.forEach(function (a) { map[a.getAttribute('href').slice(1)] = a; });
    var so = new IntersectionObserver(function (es) {
      es.forEach(function (e) { if (e.isIntersecting && map[e.target.id]) { links.forEach(function (a) { a.classList.remove('on'); }); map[e.target.id].classList.add('on'); } });
    }, { rootMargin: '-45% 0px -50% 0px' });
    Object.keys(map).forEach(function (id) { var s = document.getElementById(id); if (s) so.observe(s); });
  } else rv.forEach(function (el) { el.classList.add('in'); });
  $$('[data-year]').forEach(function (el) { el.textContent = new Date().getFullYear(); });

  /* ═══ Data ═══ */
  var API = (function () {
    var meta = $('meta[name="adiox-api"]'), base = meta ? meta.content : '';
    // Local development only: ?api=http://localhost:xxxx/api/public/simulators
    if (/^(localhost|127\.0\.0\.1)$/.test(location.hostname)) {
      var q = new URLSearchParams(location.search).get('api');
      if (q && /^https?:\/\//.test(q)) base = q;
    }
    return base.replace(/\/+$/, '');
  })();
  var grid = $('#s-grid'), state = $('#s-state');
  if (!grid) return;

  function getJSON(url) {
    var ctrl = 'AbortController' in window ? new AbortController() : null;
    var timer = ctrl ? setTimeout(function () { ctrl.abort(); }, 10000) : null;
    return fetch(url, { headers: { Accept: 'application/json' }, credentials: 'omit', signal: ctrl ? ctrl.signal : undefined })
      .then(function (r) { if (!r.ok) throw new Error('HTTP ' + r.status); return r.json(); })
      .finally(function () { if (timer) clearTimeout(timer); });
  }
  function money(v) { v = num(v); return '$' + v.toLocaleString('en-US', { minimumFractionDigits: v % 1 ? 2 : 0, maximumFractionDigits: 2 }); }
  function pct(v) { return +num(v).toFixed(2) + '%'; }
  function share(bal, p) { return money(Math.round(num(bal) * num(p)) / 100); }

  /* ═══ Preset simulators ═══ */
  var data = null, filter = 'all';
  var FILTERS = [
    { key: 'all', label: 'All', test: function () { return true; } },
    { key: 'target', label: 'Profit target', test: function (s) { return s.mode === 'target'; } },
    { key: 'survival', label: 'Survival', test: function (s) { return s.mode === 'survival'; } },
    { key: 'consistency', label: 'Consistency rule', test: function (s) { return !!s.consistency; } },
  ];
  function card(s) {
    var soon = s.status !== 'active', target = s.mode === 'target';
    var badges = '<span class="badge ' + (target ? 'b-tl' : 'b-blue') + '">' + (target ? 'Profit target' : 'Survival') + '</span>' +
      (s.consistency ? '<span class="badge b-gold">Consistency</span>' : '') + (soon ? '<span class="badge dot b-blue">Coming soon</span>' : '');
    var row = function (k, v, cls) { return '<div' + (cls ? ' class="' + cls + '"' : '') + '><dt>' + k + '</dt><dd>' + v + '</dd></div>'; };
    var rules = (target ? row('Profit target', pct(s.targetPct) + ' · ' + share(s.initialBalance, s.targetPct), 'good') : row('Profit target', 'None: survive the period', 'good')) +
      row('Daily loss limit', pct(s.dailyLossPct) + ' · ' + share(s.initialBalance, s.dailyLossPct), 'warn') +
      row('Overall loss limit', pct(s.overallLossPct) + ' · floor ' + money(num(s.initialBalance) - num(s.initialBalance) * num(s.overallLossPct) / 100), 'warn') +
      (s.consistency ? row('Best day', '≤ ' + pct(s.consistency.maxDaySharePct) + ' of profit' + (s.consistency.minTradingDays ? ' · ' + s.consistency.minTradingDays + '+ days' : '')) : '');
    var syms = (s.allowedSymbols || []).length ? '<div class="syms" aria-label="Allowed symbols">' + s.allowedSymbols.slice(0, 8).map(function (x) { return '<span>' + esc(x) + '</span>'; }).join('') + (s.allowedSymbols.length > 8 ? '<span>+' + (s.allowedSymbols.length - 8) + '</span>' : '') + '</div>' : '';
    var pr = s.results ? '<div class="passrate"><div class="top"><span>Pass rate · ' + num(s.results.completed).toLocaleString('en-US') + ' finished</span><b>' + pct(s.results.passRatePct) + '</b></div><div class="bar"><i style="--w:' + Math.min(100, num(s.results.passRatePct)) + '%"></i></div></div>' : '';
    return '<article class="scard" id="sim-' + s.id + '" aria-labelledby="st-' + s.id + '">' +
      '<div class="sbadges">' + badges + '</div><h3 id="st-' + s.id + '">' + esc(s.name) + '</h3><p class="desc">' + esc(s.description || '') + '</p>' +
      '<div class="fee"><span>Simulator fee' + (num(s.creditAllowedPct) ? ' · up to ' + num(s.creditAllowedPct) + '% with credit' : '') + '</span><b>' + money(s.fee) + '</b></div>' +
      '<div class="sstats"><div><b>' + money(s.initialBalance) + '</b><span>Balance</span></div><div><b>' + (num(s.leverage) ? '1:' + num(s.leverage) : '—') + '</b><span>Leverage</span></div><div><b>' + esc(s.durationLabel || '') + '</b><span>Period</span></div></div>' +
      '<dl class="srules">' + rules + '</dl>' + syms + pr +
      '<div class="sfoot"><span class="meta">Started<b>' + num(s.timesPlayed).toLocaleString('en-US') + '×</b></span>' +
      '<a class="btn ' + (soon ? 'btn-ghost' : 'btn-tl') + ' btn-sm" href="' + PORTAL + '" target="_blank" rel="noopener" aria-label="' + (soon ? 'View ' : 'Start ') + esc(s.name) + ' in the Adiox portal">' + (soon ? 'View ↗' : 'Start ↗') + '</a></div>' +
      '</article>';
  }
  function showState(title, text, extra) {
    state.hidden = false;
    state.innerHTML = '<b>' + title + '</b>' + text + '<div class="actions" style="justify-content:center;">' + (extra || '') +
      '<a class="btn btn-tl btn-sm" href="' + PORTAL + '" target="_blank" rel="noopener">Open the Adiox portal ↗</a></div>';
  }
  function render() {
    grid.classList.remove('is-loading'); grid.setAttribute('aria-busy', 'false');
    var f = FILTERS.filter(function (x) { return x.key === filter; })[0] || FILTERS[0];
    var list = (data.presets || []).filter(f.test).sort(function (a, b) { return (a.status === 'active' ? 0 : 1) - (b.status === 'active' ? 0 : 1); });
    if (!list.length) {
      grid.innerHTML = '';
      showState('New simulators are on the way', 'Simulators appear here as soon as they are published. You can also build your own below.');
      return;
    }
    state.hidden = true;
    grid.innerHTML = list.map(card).join('');
  }
  function renderTabs() {
    var box = $('#s-tabs'), all = data.presets || [];
    var shown = FILTERS.filter(function (f) { var n = all.filter(f.test).length; return f.key === 'all' || (n > 0 && n < all.length); });
    if (shown.length < 2) { box.hidden = true; filter = 'all'; return; }
    box.innerHTML = shown.map(function (f) { var n = all.filter(f.test).length; return '<button type="button" data-f="' + f.key + '" aria-pressed="' + (filter === f.key) + '">' + f.label + ' <span class="n">' + n + '</span></button>'; }).join('');
    box.hidden = false;
  }
  $('#s-tabs').addEventListener('click', function (e) {
    var b = e.target.closest('[data-f]'); if (!b) return;
    filter = b.getAttribute('data-f');
    $$('[data-f]', this).forEach(function (x) { x.setAttribute('aria-pressed', String(x === b)); });
    render();
  });
  state.addEventListener('click', function (e) {
    if (e.target.closest('#s-retry')) { state.hidden = true; grid.classList.add('is-loading'); grid.innerHTML = '<div class="skel" aria-hidden="true"></div><div class="skel" aria-hidden="true"></div><div class="skel" aria-hidden="true"></div>'; load(); }
  });

  /* ═══ Build your own (custom simulator) ═══ */
  var TIERS = [{ fromDays: 1, toDays: 7, fee: 30 }, { fromDays: 8, toDays: 15, fee: 40 }, { fromDays: 16, toDays: null, fee: 50 }];
  var LEVERAGES = [1, 2, 5, 10, 20, 25, 30, 33, 50, 100, 200, 300, 400, 500];
  var built = false, levList = [];
  function feeFor(days) {
    for (var i = 0; i < TIERS.length; i++) { var t = TIERS[i]; if (days >= num(t.fromDays) && (t.toDays == null || days <= num(t.toDays))) return { fee: num(t.fee), i: i }; }
    return { fee: num(TIERS[TIERS.length - 1].fee), i: TIERS.length - 1 };
  }
  function setRange(id, lo, hi, step, value) {
    var el = $('#' + id); el.min = lo; el.max = hi; el.step = step; el.value = Math.min(hi, Math.max(lo, value));
  }
  function buildCustom(c) {
    var ok = c && ['balance', 'targetPct', 'overallLossPct', 'dailyLossPct', 'leverage', 'tradingDays'].every(function (k) { return c[k] && has(c[k].min) && has(c[k].max) && num(c[k].max) >= num(c[k].min); });
    $('#builder').hidden = !ok; $('#build-static').hidden = !!ok;
    if (!ok) return;
    var b = c.balance, t = c.targetPct, o = c.overallLossPct, d = c.dailyLossPct, l = c.leverage, n = c.tradingDays;
    var balStep = num(b.max) - num(b.min) >= 20000 ? 1000 : 500;
    if (!built) {
      // Start on a familiar account size inside the allowed range.
      var startBal = [10000, 25000, 50000, 100000, 5000].filter(function (x) { return x >= num(b.min) && x <= num(b.max); })[0] || num(b.min);
      setRange('b-bal', num(b.min), num(b.max), balStep, startBal);
      setRange('b-tgt', num(t.min), num(t.max), 0.5, Math.max(num(t.min), Math.min(num(t.max), 8)));
      setRange('b-ovl', num(o.min), num(o.max), 0.5, Math.max(num(o.min), Math.min(num(o.max), 10)));
      setRange('b-day', num(d.min), num(d.max), 0.5, Math.max(num(d.min), Math.min(num(d.max), 5)));
      levList = LEVERAGES.filter(function (x) { return x >= num(l.min) && x <= num(l.max); });
      if (!levList.length) levList = [num(l.min)];
      var li = levList.indexOf(100); setRange('b-lev', 0, levList.length - 1, 1, li >= 0 ? li : levList.length - 1);
      setRange('b-days', num(n.min), num(n.max), 1, Math.max(num(n.min), Math.min(num(n.max), 30)));
      [['bal', money(b.min), money(b.max)], ['tgt', pct(t.min), pct(t.max)], ['ovl', pct(o.min), pct(o.max)], ['day', pct(d.min), pct(d.max)],
        ['lev', '1:' + levList[0], '1:' + levList[levList.length - 1]], ['days', num(n.min) + ' d', num(n.max) + ' d']].forEach(function (x) {
        $('#l-' + x[0] + '-min').textContent = x[1]; $('#l-' + x[0] + '-max').textContent = x[2];
      });
      $$('#b-form input').forEach(function (el) { el.addEventListener('input', updateCustom); });
      built = true;
    }
    if (data.customFeeTiers && data.customFeeTiers.length) {
      TIERS = data.customFeeTiers;
      $('#b-tiers').innerHTML = TIERS.map(function (x) { return '<div data-tier="' + num(x.fromDays) + '"><b>' + money(x.fee) + '</b>' + (x.toDays ? num(x.fromDays) + '–' + num(x.toDays) + ' days' : num(x.fromDays) + '+ days') + '</div>'; }).join('');
    }
    updateCustom();
  }
  function updateCustom() {
    var bal = num($('#b-bal').value), tgt = num($('#b-tgt').value), ovl = num($('#b-ovl').value), day = num($('#b-day').value);
    var lev = levList[Math.round(num($('#b-lev').value))] || levList[0], days = Math.round(num($('#b-days').value));
    $('#o-bal').textContent = money(bal); $('#o-tgt').textContent = pct(tgt); $('#o-ovl').textContent = pct(ovl);
    $('#o-day').textContent = pct(day); $('#o-lev').textContent = '1:' + lev; $('#o-days').textContent = days + (days === 1 ? ' day' : ' days');
    var f = feeFor(days);
    $('#b-fee').textContent = money(f.fee);
    $$('#b-tiers > div').forEach(function (el, i) { el.classList.toggle('on', i === f.i); });
    var credit = data && data.custom && num(data.custom.creditAllowedPct);
    $('#b-list').innerHTML =
      '<div><span>Pass at equity</span><b>' + money(bal + bal * tgt / 100) + '</b></div>' +
      '<div><span>Overall loss floor</span><b>' + money(bal - bal * ovl / 100) + '</b></div>' +
      '<div><span>Daily loss limit</span><b>' + money(bal * day / 100) + ' a day</b></div>' +
      '<div><span>Leverage · period</span><b>1:' + lev + ' · ' + days + ' d</b></div>' +
      (credit ? '<div><span>Payable with credit</span><b>up to ' + credit + '%</b></div>' : '');
    // Same checks as ChallengeSimulatorService.ValidateCustomSettings
    var msg = day > ovl ? 'The daily loss limit can’t be above the overall loss limit.'
      : ovl >= tgt * 2 ? 'The overall loss limit must be less than twice the profit target (' + pct(tgt * 2) + ').'
      : '';
    var chk = $('#b-check');
    chk.className = 'b-check ' + (msg ? 'bad' : 'ok');
    chk.textContent = msg || 'These settings are valid. Create the same simulator in the portal.';
  }

  /* ═══ Stats + structured data ═══ */
  function stats() {
    var p = data.presets || [], active = p.filter(function (s) { return s.status === 'active'; });
    var pill = $('#n-all'); pill.textContent = p.length ? p.length + ' simulators' : ''; pill.hidden = !p.length;
    var box = $('#live-stats');
    if (box && active.length) {
      var fees = active.map(function (s) { return num(s.fee); }).filter(function (f) { return f > 0; });
      var fin = num(data.counts && data.counts.attemptsFinished);
      box.innerHTML = '<span><i class="pulse"></i><b>' + active.length + '</b> simulators open</span>' +
        (fees.length ? '<span>From <b>' + money(Math.min.apply(null, fees)) + '</b></span>' : '') +
        (fin ? '<span><b>' + fin.toLocaleString('en-US') + '</b> attempts finished</span>' : '');
      box.hidden = false;
    }
  }
  function listSchema() {
    var old = $('#live-sims'); if (old) old.remove();
    var p = data.presets || []; if (!p.length) return;
    var el = document.createElement('script');
    el.type = 'application/ld+json'; el.id = 'live-sims';
    el.textContent = JSON.stringify({
      '@context': 'https://schema.org', '@type': 'ItemList', name: 'Adiox challenge simulators', url: 'https://simulator.adiox.io/#simulators', numberOfItems: p.length,
      itemListElement: p.map(function (s, i) {
        return { '@type': 'ListItem', position: i + 1, item: { '@type': 'Service', name: s.name, description: s.description || undefined,
          serviceType: (s.mode === 'target' ? 'Profit target' : 'Survival') + ' challenge simulator', url: 'https://simulator.adiox.io/#sim-' + s.id,
          provider: { '@type': 'Organization', name: 'Adiox', url: 'https://adiox.io/' },
          offers: { '@type': 'Offer', price: String(num(s.fee)), priceCurrency: 'USD', availability: s.status === 'active' ? 'https://schema.org/InStock' : 'https://schema.org/PreOrder' } } };
      })
    });
    document.head.appendChild(el);
  }

  function load() {
    if (!API) { data = { presets: [] }; render(); return; }
    getJSON(API).then(function (res) {
      data = res && typeof res === 'object' ? res : { presets: [] };
      renderTabs(); render(); stats(); listSchema(); buildCustom(data.custom);
      $('#s-updated').textContent = 'Updated ' + new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) + ' · data from the Adiox portal';
    }).catch(function () {
      if (data) return;
      grid.classList.remove('is-loading'); grid.setAttribute('aria-busy', 'false'); grid.innerHTML = '';
      showState('Simulators couldn’t be loaded right now', 'Please try again in a moment. Every simulator is always in the Adiox portal.',
        '<button class="btn btn-ghost btn-sm" type="button" id="s-retry">Try again</button>');
    });
  }
  load();
  setInterval(function () { if (!document.hidden) load(); }, 5 * 60000);
})();
