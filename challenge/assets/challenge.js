/* ═══════════════════════════════════════════════════════════════
   ADIOX CHALLENGES — page behaviour
   The challenge catalogue comes from the portal's public API:
     GET https://portal.adiox.io/api/public/challenges
     → { generatedAt, firstPurchaseOffer: { balance, fee }, payoutPlans: [ { key, label, days, sharePct } ],
         challenges: [ { id, name, description, status, type, steps, instantFunded, payLater, totalJoined, creditAllowedPct,
           rules: { dailyLossPct, maxLossPct, minTradingDays, weekendHolding, singleTradeLossPct },
           phases: [ { phase, profitTargetPct, minTradingDays, dailyLossPct, maxLossPct } ],
           packages: [ { id, balance, fee, activationFee, popular } ],
           servers: [ { label, platform, available } ] } ] }
   Rule amounts are shown as dollars beside the percentage of the chosen account size, as in the portal's Challenge Arena.
═══════════════════════════════════════════════════════════════ */
(function () {
  'use strict';
  document.documentElement.classList.add('js');
  var $ = function (s, r) { return (r || document).querySelector(s); };
  var $$ = function (s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); };
  var num = function (v) { var n = parseFloat(v); return isFinite(n) ? n : 0; };
  var esc = function (s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); };
  var PORTAL = 'https://portal.adiox.io';

  /* ─── Reveal ─── */
  var rv = $$('.rv');
  if ('IntersectionObserver' in window) {
    var io = new IntersectionObserver(function (es) { es.forEach(function (e) { if (e.isIntersecting) { e.target.classList.add('in'); io.unobserve(e.target); } }); }, { rootMargin: '0px 0px -6% 0px', threshold: 0.05 });
    rv.forEach(function (el) { io.observe(el); });
  } else rv.forEach(function (el) { el.classList.add('in'); });

  /* ─── Highlight the section in view ─── */
  var links = $$('.hnav a');
  if ('IntersectionObserver' in window && links.length) {
    var map = {};
    links.forEach(function (a) { map[a.getAttribute('href').slice(1)] = a; });
    var so = new IntersectionObserver(function (es) {
      es.forEach(function (e) {
        if (e.isIntersecting && map[e.target.id]) { links.forEach(function (a) { a.classList.remove('on'); }); map[e.target.id].classList.add('on'); }
      });
    }, { rootMargin: '-45% 0px -50% 0px' });
    Object.keys(map).forEach(function (id) { var s = document.getElementById(id); if (s) so.observe(s); });
  }

  $$('[data-year]').forEach(function (el) { el.textContent = new Date().getFullYear(); });

  /* ═══ Challenges (portal public API) ═══ */
  var API = (function () {
    var meta = $('meta[name="adiox-api"]'), base = meta ? meta.content : '';
    // Local development only: ?api=http://localhost:xxxx/api/public/challenges
    if (/^(localhost|127\.0\.0\.1)$/.test(location.hostname)) {
      var q = new URLSearchParams(location.search).get('api');
      if (q && /^https?:\/\//.test(q)) base = q;
    }
    return base.replace(/\/+$/, '');
  })();
  var grid = $('#ch-grid'), state = $('#ch-state');
  if (!grid) return;

  function getJSON(url) {
    var ctrl = 'AbortController' in window ? new AbortController() : null;
    var timer = ctrl ? setTimeout(function () { ctrl.abort(); }, 10000) : null;
    return fetch(url, { headers: { Accept: 'application/json' }, credentials: 'omit', signal: ctrl ? ctrl.signal : undefined })
      .then(function (r) { if (!r.ok) throw new Error('HTTP ' + r.status); return r.json(); })
      .finally(function () { if (timer) clearTimeout(timer); });
  }
  function money(v) {
    v = num(v);
    return '$' + v.toLocaleString('en-US', { minimumFractionDigits: v % 1 ? 2 : 0, maximumFractionDigits: 2 });
  }
  function compact(v) {
    v = num(v);
    if (v >= 1e6) return '$' + +(v / 1e6).toFixed(2) + 'M';
    if (v >= 1e3) return '$' + +(v / 1e3).toFixed(1) + 'K';
    return money(v);
  }
  function pctText(p) { return +num(p).toFixed(2) + '%'; }
  // "$500 (5%)": the percentage of the chosen account size in money, like the portal's challenge rules.
  function amountPct(pct, pkg) {
    if (!pkg) return pctText(pct);
    return money(Math.round(num(pkg.balance) * num(pct)) / 100) + '<small>(' + pctText(pct) + ')</small>';
  }
  function typeLabel(c) {
    if (c.instantFunded) return 'Instant Funded';
    if (c.payLater) return 'Pay Later';
    return (num(c.steps) || 1) + '-Step';
  }
  function typeBadge(c) { return c.instantFunded ? 'b-gold' : c.payLater ? 'b-green' : 'b-blue'; }

  var data = null, filter = 'all', chosen = {};
  function offerApplies(pkg) {
    var o = data && data.firstPurchaseOffer;
    return o && pkg && num(pkg.balance) === num(o.balance) && num(pkg.fee) > num(o.fee);
  }
  function pickPackage(c) {
    var id = chosen[c.id], list = c.packages || [];
    return list.filter(function (p) { return p.id === id; })[0] || list.filter(function (p) { return p.popular; })[0] || list[0] || null;
  }

  function rulesHtml(c, pkg) {
    var r = c.rules || {}, rows = [];
    var row = function (k, v, cls) { rows.push('<div' + (cls ? ' class="' + cls + '"' : '') + '><dt>' + k + '</dt><dd>' + v + '</dd></div>'); };
    (c.phases || []).forEach(function (p) {
      if (num(p.profitTargetPct) > 0) row('Phase ' + p.phase + ' profit target', amountPct(p.profitTargetPct, pkg), 'good');
    });
    if (c.instantFunded) row('Profit target', 'None', 'good');
    if (r.dailyLossPct != null) row('Daily drawdown', amountPct(r.dailyLossPct, pkg), 'warn');
    if (r.maxLossPct != null) row('Max drawdown', amountPct(r.maxLossPct, pkg), 'warn');
    if (r.singleTradeLossPct) row('Single-trade loss (mandatory)', amountPct(r.singleTradeLossPct, pkg), 'bad');
    if (r.minTradingDays != null) row('Minimum trading days', num(r.minTradingDays) ? num(r.minTradingDays) + ' days' : 'None');
    if (r.weekendHolding != null) row('Weekend holding', r.weekendHolding ? 'Allowed' : 'Not allowed', r.weekendHolding ? 'good' : '');
    if (num(c.creditAllowedPct) > 0) row('Payable with bonus credit', 'Up to ' + pctText(c.creditAllowedPct) + ' of the fee');
    return '<dl class="rules">' + rows.join('') + '</dl>';
  }
  function priceHtml(c, pkg) {
    if (!pkg) return '<div class="price"><div class="amt"><small>Upfront fee</small><b>—</b></div></div>';
    var offer = offerApplies(pkg);
    var amt = '<div class="amt"><small>Upfront fee · ' + money(pkg.balance) + ' account</small><b>' + money(pkg.fee) + '</b></div>';
    var later = num(pkg.activationFee) > 0
      ? '<div class="later">Activation fee<b>' + money(pkg.activationFee) + '</b>only after you pass</div>'
      : (c.steps > 1 ? '<div class="later">Later phases<b>Free</b></div>' : '');
    var note = offer ? '<div class="note">First-time buyers pay ' + money(data.firstPurchaseOffer.fee) + ' for this size.</div>' : '';
    return '<div class="price">' + amt + later + note + '</div>';
  }
  function card(c) {
    var pkg = pickPackage(c), soon = c.status !== 'active';
    var sizes = (c.packages || []).map(function (p) {
      return '<button type="button" data-ch="' + c.id + '" data-pkg="' + p.id + '" aria-pressed="' + (pkg && p.id === pkg.id) + '">' +
        compact(p.balance) + (p.popular ? '<span class="pop">Popular</span>' : '') + '</button>';
    }).join('');
    var servers = (c.servers || []).map(function (s) {
      return '<span class="badge ' + (s.available ? 'b-green' : '') + '">' + esc(s.label) + (s.available ? '' : ' · coming soon') + '</span>';
    }).join('');
    var head = c.instantFunded ? 'Challenge rules' : (num(c.steps) ? num(c.steps) + '-phase challenge rules' : 'Challenge rules');
    return '<article class="ch-card' + (soon ? ' soon' : '') + '" id="challenge-' + c.id + '" aria-labelledby="ch-' + c.id + '">' +
      '<div class="ch-top"><h3 id="ch-' + c.id + '">' + esc(c.name) + '</h3></div>' +
      '<div class="ch-badges"><span class="badge ' + typeBadge(c) + '">' + typeLabel(c) + '</span>' +
        (soon ? '<span class="badge b-blue dot">Coming soon</span>' : '<span class="badge b-green dot">Open</span>') +
        (num(c.totalJoined) ? '<span class="badge">' + num(c.totalJoined).toLocaleString('en-US') + ' joined</span>' : '') + '</div>' +
      (c.description ? '<p class="ch-desc">' + esc(c.description) + '</p>' : '') +
      (sizes ? '<p class="ch-label">Account size</p><div class="sizes" role="group" aria-label="Account size for ' + esc(c.name) + '">' + sizes + '</div>' : '') +
      '<div data-live="' + c.id + '">' + priceHtml(c, pkg) + '<p class="ch-label">' + head + '</p>' + rulesHtml(c, pkg) + '</div>' +
      (servers ? '<div class="servers"><span>Trading platform:</span>' + servers + '</div>' : '') +
      '<div class="ch-act"><a class="btn btn-gold" href="' + PORTAL + '" target="_blank" rel="noopener" aria-label="' + (soon ? 'Open the Adiox portal' : 'Start ' + esc(c.name) + ' in the Adiox portal') + '">' +
        (soon ? 'Coming soon · open the portal ↗' : 'Start this challenge ↗') + '</a></div>' +
      '</article>';
  }

  function visible() {
    var list = data ? data.challenges : [];
    return filter === 'all' ? list : list.filter(function (c) { return typeLabel(c) === filter; });
  }
  function showState(title, text, extra) {
    state.hidden = false;
    state.innerHTML = '<b>' + title + '</b>' + text + '<div class="actions" style="justify-content:center;">' + (extra || '') +
      '<a class="btn btn-gold btn-sm" href="' + PORTAL + '" target="_blank" rel="noopener">Open the Adiox portal ↗</a></div>';
  }
  function render() {
    grid.classList.remove('is-loading');
    grid.setAttribute('aria-busy', 'false');
    var list = visible();
    if (!list.length) {
      grid.innerHTML = '';
      showState('New challenges are on the way', 'Challenges appear here as soon as they are published. The portal always has the full list.');
      return;
    }
    state.hidden = true;
    grid.innerHTML = list.map(card).join('');
  }
  function renderFilters() {
    var box = $('#ch-filters'), counts = {};
    data.challenges.forEach(function (c) { var t = typeLabel(c); counts[t] = (counts[t] || 0) + 1; });
    var types = Object.keys(counts);
    if (types.length < 2) { box.hidden = true; filter = 'all'; return; }
    if (filter !== 'all' && !counts[filter]) filter = 'all';
    box.innerHTML = '<button type="button" data-filter="all" aria-pressed="' + (filter === 'all') + '">All <span class="n">' + data.challenges.length + '</span></button>' +
      types.map(function (t) { return '<button type="button" data-filter="' + esc(t) + '" aria-pressed="' + (filter === t) + '">' + esc(t) + ' <span class="n">' + counts[t] + '</span></button>'; }).join('');
    box.hidden = false;
  }

  grid.addEventListener('click', function (e) {
    var b = e.target.closest('[data-pkg]'); if (!b) return;
    var id = Number(b.getAttribute('data-ch')), c = data.challenges.filter(function (x) { return x.id === id; })[0];
    if (!c) return;
    chosen[id] = Number(b.getAttribute('data-pkg'));
    var pkg = pickPackage(c), cardEl = b.closest('.ch-card');
    $$('[data-pkg]', cardEl).forEach(function (x) { x.setAttribute('aria-pressed', String(Number(x.getAttribute('data-pkg')) === pkg.id)); });
    var head = c.instantFunded ? 'Challenge rules' : (num(c.steps) ? num(c.steps) + '-phase challenge rules' : 'Challenge rules');
    $('[data-live="' + id + '"]', cardEl).innerHTML = priceHtml(c, pkg) + '<p class="ch-label">' + head + '</p>' + rulesHtml(c, pkg);
  });
  $('#ch-filters').addEventListener('click', function (e) {
    var b = e.target.closest('[data-filter]'); if (!b) return;
    filter = b.getAttribute('data-filter');
    $$('[data-filter]', this).forEach(function (x) { x.setAttribute('aria-pressed', String(x === b)); });
    render();
  });
  state.addEventListener('click', function (e) {
    if (e.target.closest('#ch-retry')) { state.hidden = true; grid.classList.add('is-loading'); grid.innerHTML = '<div class="skel" aria-hidden="true"></div><div class="skel" aria-hidden="true"></div>'; load(); }
  });

  // Offer, payout plans and hero numbers from the API (the HTML holds the same values as a fallback).
  function extras() {
    var o = data.firstPurchaseOffer;
    if (o && num(o.balance) && num(o.fee)) {
      var t = money(o.balance) + ' account for ' + money(o.fee);
      $('#hero-offer').innerHTML = 'First-time buyers: <b>' + t + '</b>';
      $('#strip-offer').textContent = t + '.';
    }
    var plans = data.payoutPlans || [];
    if (plans.length) {
      $('#plans').innerHTML = plans.map(function (p, i) {
        return '<div class="plan' + (i === 0 ? ' best' : '') + '" data-plan="' + esc(p.key) + '"><small>' + esc(p.label) + ' · every ' + num(p.days) + ' days</small><b>' + +num(p.sharePct).toFixed(1) + '%</b><span>profit share' + (i === 0 ? ' · best split' : '') + '</span></div>';
      }).join('');
    }
    var open = data.challenges.filter(function (c) { return c.status === 'active'; });
    var pk = [].concat.apply([], open.map(function (c) { return c.packages || []; }));
    var pill = $('#n-all'); pill.textContent = data.challenges.length ? data.challenges.length + ' challenges' : ''; pill.hidden = !data.challenges.length;
    var box = $('#live-stats');
    if (box && open.length) {
      var fees = pk.map(function (p) { return offerApplies(p) ? num(data.firstPurchaseOffer.fee) : num(p.fee); }).filter(function (f) { return f > 0; });
      var bals = pk.map(function (p) { return num(p.balance); });
      box.innerHTML = '<span><i class="pulse"></i><b>' + open.length + '</b> challenges open</span>' +
        (bals.length ? '<span>Accounts <b>' + compact(Math.min.apply(null, bals)) + '–' + compact(Math.max.apply(null, bals)) + '</b></span>' : '') +
        (fees.length ? '<span>From <b>' + money(Math.min.apply(null, fees)) + '</b></span>' : '');
      box.hidden = false;
    }
  }
  // Structured data: the live catalogue (only real data from the API).
  function listSchema() {
    var old = $('#live-challenges'); if (old) old.remove();
    var list = data.challenges.filter(function (c) { return (c.packages || []).length; });
    if (!list.length) return;
    var el = document.createElement('script');
    el.type = 'application/ld+json'; el.id = 'live-challenges';
    el.textContent = JSON.stringify({
      '@context': 'https://schema.org', '@type': 'ItemList', name: 'Adiox prop firm challenges', url: 'https://challenge.adiox.io/#challenges', numberOfItems: list.length,
      itemListElement: list.map(function (c, i) {
        var fees = c.packages.map(function (p) { return num(p.fee); });
        return { '@type': 'ListItem', position: i + 1, item: {
          '@type': 'Service', name: c.name, description: c.description || undefined, serviceType: typeLabel(c) + ' prop firm challenge',
          provider: { '@type': 'Organization', name: 'Adiox', url: 'https://adiox.io/' }, url: 'https://challenge.adiox.io/#challenge-' + c.id,
          offers: { '@type': 'AggregateOffer', priceCurrency: 'USD', lowPrice: String(Math.min.apply(null, fees)), highPrice: String(Math.max.apply(null, fees)), offerCount: fees.length,
            availability: c.status === 'active' ? 'https://schema.org/InStock' : 'https://schema.org/PreOrder' } } };
      })
    });
    document.head.appendChild(el);
  }

  function load() {
    if (!API) { data = { challenges: [] }; render(); return; }
    getJSON(API).then(function (res) {
      var first = !data;
      data = { challenges: res && Array.isArray(res.challenges) ? res.challenges : [], firstPurchaseOffer: res && res.firstPurchaseOffer, payoutPlans: res && res.payoutPlans };
      renderFilters(); render(); extras(); listSchema();
      if (first && location.hash && /^#challenge-\d+$/.test(location.hash)) { var t = $(location.hash); if (t) t.scrollIntoView(); }
      $('#ch-updated').textContent = 'Updated ' + new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) + ' · data from the Adiox portal';
    }).catch(function () {
      if (data) return; // keep the list from an earlier load
      grid.classList.remove('is-loading'); grid.setAttribute('aria-busy', 'false'); grid.innerHTML = '';
      showState('Challenges couldn’t be loaded right now', 'Please try again in a moment. Every challenge, with its sizes and rules, is always in the Adiox portal.',
        '<button class="btn btn-ghost btn-sm" type="button" id="ch-retry">Try again</button>');
    });
  }
  load();
  setInterval(function () { if (!document.hidden) load(); }, 5 * 60000);
})();
