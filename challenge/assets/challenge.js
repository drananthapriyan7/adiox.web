/* ═══════════════════════════════════════════════════════════════
   ADIOX CHALLENGES — page behaviour
   The Challenge Arena (same layout and logic as the portal's Challenge/Index) fed by the public API:
     GET https://portal.adiox.io/api/public/challenges
     → { generatedAt, firstPurchaseOffer: { balance, fee }, payoutPlans: [ { key, label, days, sharePct } ],
         challenges: [ { id, name, description, status, type, steps, instantFunded, payLater, totalJoined, creditAllowedPct,
           rules: { dailyLossPct, maxLossPct, minTradingDays, weekendHolding, singleTradeLossPct },
           phases: [ { phase, profitTargetPct, minTradingDays, dailyLossPct, maxLossPct } ],
           packages: [ { id, balance, fee, activationFee, popular } ],
           servers: [ { label, platform, available } ] } ] }
   Visitors aren't signed in, so the Order Summary shows the price (and the first-time buyer price); coupons, credit and
   wallet are applied in the portal at checkout.
═══════════════════════════════════════════════════════════════ */
(function () {
  'use strict';
  document.documentElement.classList.add('js');
  var $ = function (s, r) { return (r || document).querySelector(s); };
  var $$ = function (s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); };
  var num = function (v) { var n = parseFloat(v); return isFinite(n) ? n : 0; };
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

  /* ═══ API ═══ */
  var API = (function () {
    var meta = $('meta[name="adiox-api"]'), base = meta ? meta.content : '';
    // Local development only: ?api=http://localhost:xxxx/api/public/challenges
    if (/^(localhost|127\.0\.0\.1)$/.test(location.hostname)) {
      var q = new URLSearchParams(location.search).get('api');
      if (q && /^https?:\/\//.test(q)) base = q;
    }
    return base.replace(/\/+$/, '');
  })();
  var arena = $('#arena'), state = $('#ch-state');
  if (!arena) return;

  function getJSON(url) {
    var ctrl = 'AbortController' in window ? new AbortController() : null;
    var timer = ctrl ? setTimeout(function () { ctrl.abort(); }, 10000) : null;
    return fetch(url, { headers: { Accept: 'application/json' }, credentials: 'omit', signal: ctrl ? ctrl.signal : undefined })
      .then(function (r) { if (!r.ok) throw new Error('HTTP ' + r.status); return r.json(); })
      .finally(function () { if (timer) clearTimeout(timer); });
  }

  /* ─── Formatting (as in the portal) ─── */
  var money2 = function (v) { return '$' + num(v).toFixed(2); };                                  // $31.00
  var usd0 = function (v) { return '$' + Math.round(num(v)).toLocaleString('en-US'); };            // $400
  var money = function (v) { v = num(v); return '$' + v.toLocaleString('en-US', { minimumFractionDigits: v % 1 ? 2 : 0, maximumFractionDigits: 2 }); };
  // Account sizes read as $5k, $100k (2.5k keeps its decimal)
  var sizeLabel = function (b) { b = num(b); return b >= 1000 ? '$' + (+(b / 1000).toFixed(2)) + 'k' : '$' + (+b.toFixed(2)); };
  var pctText = function (p) { return +num(p).toFixed(2) + '%'; };

  var ICON = {
    info: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" aria-hidden="true"><circle cx="12" cy="12" r="9.5"/><path d="M12 11v5.5M12 7.6v.1"/></svg>',
    check: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg>',
    cross: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" aria-hidden="true"><path d="M6 6l12 12M18 6 6 18"/></svg>',
    checkFill: '<svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M12 2a10 10 0 1 0 0 20 10 10 0 0 0 0-20Zm-1.2 14.2-4-4 1.4-1.4 2.6 2.6 5.6-5.6 1.4 1.4-7 7Z"/></svg>',
    star: '<svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="m12 2 3 6.6 7.2.7-5.4 4.8 1.6 7.1L12 17.5 5.6 21.2l1.6-7.1L1.8 9.3 9 8.6 12 2Z"/></svg>',
    caret: '<svg class="cp-split-caret" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m6 9 6 6 6-6"/></svg>',
  };

  /* ─── State ─── */
  var data = null, CHALLENGES = [], OFFER = { balance: 5000, fee: 4.95 };
  var PLANS = [{ key: 'monthly', label: 'Monthly', days: 30, sharePct: 90 }, { key: 'biweekly', label: 'Biweekly', days: 14, sharePct: 80 }, { key: 'weekly', label: 'Weekly', days: 7, sharePct: 70 }];
  var selectedChallengeId = null, selectedPackageId = null, selectedPayout = 'monthly', exampleOpen = false, lastTotal = null;

  // The first-purchase offer: the $5,000 account at the offer price, for first-time buyers (as in the portal).
  var isOfferPkg = function (p) { return p && num(p.balance) === num(OFFER.balance) && num(p.fee) > num(OFFER.fee); };
  var current = function () { return CHALLENGES.filter(function (c) { return c.id === selectedChallengeId; })[0] || null; };
  var currentPkg = function (ch) { return ch && (ch.packages || []).filter(function (p) { return p.id === selectedPackageId; })[0] || null; };
  // Gain % behind the worked payout example: Phase 1's profit target; Instant Funded / no target uses 10% (as in the portal).
  var exampleGainPct = function (ch) { return (ch.steps > 0 && ch.phases && ch.phases[0] && num(ch.phases[0].profitTargetPct)) || 10; };
  var exampleProfit = function (ch, pkg) { return pkg && num(pkg.balance) > 0 ? num(pkg.balance) * exampleGainPct(ch) / 100 : 0; };

  /* ─── Step 1: challenge type ─── */
  function renderTabs() {
    $('#cpTabs').innerHTML = CHALLENGES.map(function (ch) {
      var on = ch.id === selectedChallengeId;
      return '<button type="button" class="cp-tab" role="tab" id="tab-ch-' + ch.id + '" aria-selected="' + on + '" tabindex="' + (on ? 0 : -1) + '" data-ch="' + ch.id + '">' +
        esc(ch.name) + (ch.status === 'active' ? '' : '<span class="cp-tab-sub">Coming Soon</span>') + '</button>';
    }).join('');
  }

  /* ─── Step 2: account size ─── */
  function sizePrice(p) { return isOfferPkg(p) ? '<s>' + money2(p.fee) + '</s>' + money2(OFFER.fee) : money2(p.fee); }
  function renderSizes(ch) {
    var box = $('#cpSizes');
    if (!(ch.packages || []).length) { box.innerHTML = '<div class="cp-payout-row" style="cursor:default;">No account sizes configured.</div>'; return; }
    box.innerHTML = ch.packages.map(function (p) {
      var on = p.id === selectedPackageId;
      return '<button type="button" class="cp-size' + (p.popular ? ' cp-size-popular' : '') + '" role="radio" aria-checked="' + on + '" tabindex="' + (on ? 0 : -1) + '" data-pkg="' + p.id + '">' +
        '<span class="cp-size-amt">' + sizeLabel(p.balance) + '</span><span class="cp-size-price">' + sizePrice(p) + '</span>' +
        (p.popular ? '<span class="cp-size-tag">Popular</span>' : '') + '</button>';
    }).join('');
  }

  /* ─── Column 1: rules ─── */
  function renderRules(ch, pkg) {
    $('#cpRulesHdr').textContent = ch.steps > 0 ? ch.steps + '-Phase Challenge Rules' : 'Challenge Rules';
    var r = ch.rules || {}, target = [], limits = [], conditions = [], fees = [];
    function pctAmount(pct) {
      if (!pkg) return pctText(pct);
      var amount = Math.round(num(pkg.balance) * num(pct)) / 100;
      var digits = Number.isInteger(amount) ? 0 : 2;
      return pctText(pct) + '<span class="cp-rule-amt">$' + amount.toLocaleString('en-US', { minimumFractionDigits: digits, maximumFractionDigits: digits }) + '</span>';
    }
    function allowed(on) { return on ? [ICON.check + 'Allowed', 'good'] : [ICON.cross + 'Not allowed', 'bad']; }
    function row(key, val, cls, tip) {
      var tipId = 'cpTip' + key.replace(/\W/g, '');
      var info = tip ? '<span class="cp-tip"><button type="button" class="cp-tip-btn" aria-label="About ' + esc(key) + '" aria-describedby="' + tipId + '">' + ICON.info + '</button><span class="cp-tip-box" role="tooltip" id="' + tipId + '">' + esc(tip) + '</span></span>' : '';
      return '<div class="cp-rule-row"><span class="cp-rule-key">' + esc(key) + info + '</span><span class="cp-rule-val ' + (cls || '') + '">' + val + '</span></div>';
    }
    function group(title, rows) { return rows.length ? '<div class="cp-rule-group">' + title + '</div>' + rows.join('') : ''; }

    (ch.phases || []).forEach(function (p) { if (num(p.profitTargetPct) > 0) target.push(row('Phase ' + p.phase + ' profit target', pctAmount(p.profitTargetPct), 'good')); });
    if (ch.rules) {
      limits.push(row('Max daily loss', pctAmount(r.dailyLossPct), 'warn', 'The most you can lose in a single trading day, measured from the previous day’s closing balance. Breaching it ends the challenge attempt.'));
      limits.push(row('Max total loss', pctAmount(r.maxLossPct), 'warn', 'The total you can lose from the starting balance. Breaching it ends the challenge attempt.'));
      if (r.singleTradeLossPct) limits.push(row('Single-trade loss (mandatory)', pctAmount(r.singleTradeLossPct), 'warn'));
      conditions.push(row('Min trading days', num(r.minTradingDays) + (num(r.minTradingDays) === 1 ? ' day' : ' days'), '', 'The minimum number of days on which you must place at least one trade each day, before the phase can be cleared.'));
      var wk = allowed(r.weekendHolding !== false); conditions.push(row('Weekend holding', wk[0], wk[1]));
      var nw = allowed(true); conditions.push(row('News trading', nw[0], nw[1], 'Whether you can trade through high-impact news during the challenge.'));
    }
    if (pkg && num(pkg.activationFee) > 0) fees.push(row('Activation fee (paid on activation)', money2(pkg.activationFee), 'warn'));
    $('#cpRulesList').innerHTML = group('Target', target) + group('Loss limits', limits) + group('Trading conditions', conditions) + group('Fees', fees);
  }

  /* ─── Column 2: account options ─── */
  function splitExample(ch, pkg) {
    var profit = Math.round(exampleProfit(ch, pkg));
    if (!profit) return '';
    var plan = PLANS.filter(function (p) { return p.key === selectedPayout; })[0] || PLANS[0];
    var share = num(plan.sharePct), payout = Math.round(profit * share / 100);
    var line = function (l, v, cls) { return '<div class="cp-split-line ' + (cls || '') + '"><span>' + l + '</span><strong>' + v + '</strong></div>'; };
    return '<div class="cp-split-eg"><button type="button" class="cp-split-btn" aria-expanded="' + exampleOpen + '" aria-controls="cpSplitCalc" data-toggle-example>' + ICON.info +
      '<span>Based on a <strong>' + usd0(profit) + '</strong> profit (' + +exampleGainPct(ch).toFixed(2) + '% gain).</span>' + ICON.caret + '</button>' +
      '<div class="cp-split-calc" id="cpSplitCalc"' + (exampleOpen ? '' : ' hidden') + '><div class="cp-split-title">' + esc(plan.label) + ' payout example</div>' +
      line('Example profit', usd0(profit)) + line('Deduction (' + (100 - share) + '%)', '−' + usd0(profit - payout)) + line('Your payout (' + share + '%)', usd0(payout), 'total') + '</div></div>';
  }
  function platformPills(ch) {
    var adiox = (ch.servers || []).filter(function (s) { return String(s.platform).toUpperCase() === 'ADIOX' && s.available; })[0];
    return '<div class="cp-plat-wrap"><div class="cp-payout-title">Trading Platform</div><div class="cp-plat-line">' +
      (adiox ? '<span class="cp-plat-chip on">' + ICON.checkFill + 'Adiox-Server</span>' : '<span class="cp-plat-chip off">Adiox-Server</span>') +
      '<span class="cp-plat-chip off">MT5 <span class="cp-plat-soon">Coming soon</span></span></div>' +
      (adiox ? '' : '<div class="cp-plat-note">This challenge is not available on Adiox-Server right now.</div>') + '</div>';
  }
  function renderPriceCard(ch, pkg) {
    var best = Math.max.apply(null, PLANS.map(function (p) { return num(p.sharePct); }));
    $('#cpPriceCard').innerHTML =
      '<div class="cp-acct"><span class="cp-acct-label">' + (pkg ? sizeLabel(pkg.balance) : '—') + ' Account</span>' +
        (pkg && pkg.popular ? '<span class="cp-popular-badge">' + ICON.star + ' Popular</span>' : '') +
        (ch.status === 'active' ? '' : '<span class="cp-price-badge cp-badge-soon">● Coming Soon</span>') + '</div>' +
      (isOfferPkg(pkg) ? '<div class="cp-offer-info">✦ First-time buyers pay ' + money2(OFFER.fee) + '. Coupons and welcome bonus can’t be used with this price.</div>' : '') +
      '<div class="cp-payout-head"><span class="cp-payout-title">Payout period</span><span class="cp-payout-title">Your share</span></div>' +
      '<div role="radiogroup" aria-label="Payout period">' + PLANS.map(function (p) {
        var on = selectedPayout === p.key;
        return '<button type="button" class="cp-payout-row" role="radio" aria-checked="' + on + '" data-payout="' + esc(p.key) + '"><span><span class="cp-radio" aria-hidden="true"></span>' + esc(p.label) +
          (num(p.sharePct) === best ? '<span class="cp-best-tag">Best value</span>' : '') + '</span><strong>' + +num(p.sharePct).toFixed(1) + '%</strong></button>';
      }).join('') + '</div>' +
      splitExample(ch, pkg) + platformPills(ch);
  }

  /* ─── Column 3: order summary ─── */
  function renderSummary(ch, pkg) {
    var offer = isOfferPkg(pkg), fee = pkg ? num(pkg.fee) : 0, total = offer ? num(OFFER.fee) : fee;
    $('#cpSumFee').textContent = pkg ? money2(fee) : '—';
    $('#cpSumOfferRow').hidden = !offer;
    if (offer) $('#cpSumOffer').textContent = '−' + money2(fee - num(OFFER.fee));
    var t = $('#cpSumTotal');
    t.textContent = pkg ? money2(total) : '—';
    if (lastTotal !== null && lastTotal !== total) { t.classList.add('changed'); setTimeout(function () { t.classList.remove('changed'); }, 700); }
    lastTotal = total;
    var save = $('#cpSumSave');
    save.hidden = !offer;
    if (offer) save.textContent = 'You save ' + money2(fee - num(OFFER.fee)) + ' (' + Math.round((fee - num(OFFER.fee)) / fee * 100) + '%)';
    var act = $('#cpActivation');
    act.hidden = !(pkg && num(pkg.activationFee) > 0);
    if (!act.hidden) $('#cpActivationAmt').textContent = money2(pkg.activationFee);
    var notes = [];
    if (offer) notes.push('First-time buyers only; otherwise ' + money2(fee) + '.');
    if (num(ch.creditAllowedPct) > 0) notes.push('Up to ' + pctText(ch.creditAllowedPct) + ' of the fee can be paid with bonus credit.');
    if (ch.steps > 1) notes.push('Later phases are free.');
    $('#cpNote').textContent = notes.join(' ');
    var btn = $('#cpStartBtn'), soon = ch.status !== 'active';
    btn.classList.toggle('soon', soon);
    $('#cpStartLabel').textContent = soon ? 'Coming soon · open the portal' : 'Start Challenge';
    btn.setAttribute('aria-label', (soon ? 'Open the Adiox portal' : 'Start ' + ch.name + (pkg ? ', ' + sizeLabel(pkg.balance) + ' account,' : '') + ' in the Adiox portal'));
  }

  /* ─── Selection ─── */
  function renderAll() {
    var ch = current(); if (!ch) return;
    var pkg = currentPkg(ch);
    renderSizes(ch); renderPriceCard(ch, pkg); renderRules(ch, pkg); renderSummary(ch, pkg);
  }
  function selectChallenge(id, focus) {
    var ch = CHALLENGES.filter(function (c) { return c.id === id; })[0]; if (!ch) return;
    selectedChallengeId = id;
    // Default to the $5,000 account (the first-purchase offer size); fall back to the Popular (middle) size — as in the portal
    var pk = ch.packages || [];
    var starter = pk.filter(function (p) { return num(p.balance) === num(OFFER.balance); })[0], popular = pk.filter(function (p) { return p.popular; })[0];
    selectedPackageId = starter ? starter.id : popular ? popular.id : (pk[0] ? pk[0].id : null);
    renderTabs(); renderAll();
    if (focus) { var t = $('#tab-ch-' + id); if (t) t.focus(); }
  }

  $('#cpTabs').addEventListener('click', function (e) { var b = e.target.closest('[data-ch]'); if (b) selectChallenge(Number(b.getAttribute('data-ch'))); });
  $('#cpTabs').addEventListener('keydown', function (e) {
    var d = e.key === 'ArrowRight' ? 1 : e.key === 'ArrowLeft' ? -1 : 0; if (!d || !CHALLENGES.length) return;
    e.preventDefault();
    var i = CHALLENGES.findIndex(function (c) { return c.id === selectedChallengeId; });
    selectChallenge(CHALLENGES[(i + d + CHALLENGES.length) % CHALLENGES.length].id, true);
  });
  $('#cpSizes').addEventListener('click', function (e) { var b = e.target.closest('[data-pkg]'); if (b) { selectedPackageId = Number(b.getAttribute('data-pkg')); renderAll(); var n = $('[data-pkg="' + selectedPackageId + '"]'); if (n) n.focus(); } });
  $('#cpSizes').addEventListener('keydown', function (e) {
    var d = e.key === 'ArrowRight' || e.key === 'ArrowDown' ? 1 : e.key === 'ArrowLeft' || e.key === 'ArrowUp' ? -1 : 0; if (!d) return;
    var pk = (current() || {}).packages || []; if (!pk.length) return;
    e.preventDefault();
    var i = pk.findIndex(function (p) { return p.id === selectedPackageId; });
    selectedPackageId = pk[(i + d + pk.length) % pk.length].id; renderAll();
    var n = $('[data-pkg="' + selectedPackageId + '"]'); if (n) n.focus();
  });
  $('#cpPriceCard').addEventListener('click', function (e) {
    var p = e.target.closest('[data-payout]');
    if (p) { selectedPayout = p.getAttribute('data-payout'); var ch = current(); renderPriceCard(ch, currentPkg(ch)); var n = $('[data-payout="' + selectedPayout + '"]'); if (n) n.focus(); return; }
    var t = e.target.closest('[data-toggle-example]');
    if (t) { exampleOpen = !exampleOpen; t.setAttribute('aria-expanded', String(exampleOpen)); $('#cpSplitCalc').hidden = !exampleOpen; }
  });
  state.addEventListener('click', function (e) { if (e.target.closest('#ch-retry')) { state.hidden = true; arena.hidden = false; load(); } });

  /* ─── Hero numbers, payout plans section, structured data ─── */
  function extras() {
    if (num(OFFER.balance) && num(OFFER.fee)) { var h = $('#hero-offer'); if (h) h.innerHTML = 'First-time buyers: <b>' + money(OFFER.balance) + ' account for ' + money(OFFER.fee) + '</b>'; }
    var plans = $('#plans');
    if (plans && data.payoutPlans && data.payoutPlans.length) {
      plans.innerHTML = data.payoutPlans.map(function (p, i) {
        return '<div class="plan' + (i === 0 ? ' best' : '') + '" data-plan="' + esc(p.key) + '"><small>' + esc(p.label) + ' · every ' + num(p.days) + ' days</small><b>' + +num(p.sharePct).toFixed(1) + '%</b><span>profit share' + (i === 0 ? ' · best split' : '') + '</span></div>';
      }).join('');
    }
    var open = CHALLENGES.filter(function (c) { return c.status === 'active'; });
    var pill = $('#n-all'); if (pill) { pill.textContent = CHALLENGES.length ? CHALLENGES.length + ' challenges' : ''; pill.hidden = !CHALLENGES.length; }
    var box = $('#live-stats');
    if (box && open.length) {
      var pk = [].concat.apply([], open.map(function (c) { return c.packages || []; }));
      var fees = pk.map(function (p) { return isOfferPkg(p) ? num(OFFER.fee) : num(p.fee); }).filter(function (f) { return f > 0; });
      var bals = pk.map(function (p) { return num(p.balance); });
      box.innerHTML = '<span><i class="pulse"></i><b>' + open.length + '</b> challenges open</span>' +
        (bals.length ? '<span>Accounts <b>' + sizeLabel(Math.min.apply(null, bals)) + '–' + sizeLabel(Math.max.apply(null, bals)) + '</b></span>' : '') +
        (fees.length ? '<span>From <b>' + money(Math.min.apply(null, fees)) + '</b></span>' : '');
      box.hidden = false;
    }
  }
  function listSchema() {
    var old = $('#live-challenges'); if (old) old.remove();
    var list = CHALLENGES.filter(function (c) { return (c.packages || []).length; });
    if (!list.length) return;
    var el = document.createElement('script');
    el.type = 'application/ld+json'; el.id = 'live-challenges';
    el.textContent = JSON.stringify({
      '@context': 'https://schema.org', '@type': 'ItemList', name: 'Adiox prop firm challenges', url: 'https://challenge.adiox.io/#challenges', numberOfItems: list.length,
      itemListElement: list.map(function (c, i) {
        var fees = c.packages.map(function (p) { return num(p.fee); });
        return { '@type': 'ListItem', position: i + 1, item: {
          '@type': 'Service', name: c.name, description: c.description || undefined,
          serviceType: (c.instantFunded ? 'Instant Funded' : c.payLater ? 'Pay Later' : (num(c.steps) || 1) + '-Step') + ' prop firm challenge',
          provider: { '@type': 'Organization', name: 'Adiox', url: 'https://adiox.io/' }, url: 'https://challenge.adiox.io/#challenge-' + c.id,
          offers: { '@type': 'AggregateOffer', priceCurrency: 'USD', lowPrice: String(Math.min.apply(null, fees)), highPrice: String(Math.max.apply(null, fees)), offerCount: fees.length,
            availability: c.status === 'active' ? 'https://schema.org/InStock' : 'https://schema.org/PreOrder' } } };
      })
    });
    document.head.appendChild(el);
  }

  function showState(title, text, extra) {
    arena.hidden = true;
    state.hidden = false;
    state.innerHTML = '<b>' + title + '</b>' + text + '<div class="actions" style="justify-content:center;">' + (extra || '') +
      '<a class="btn btn-gold btn-sm" href="' + PORTAL + '" target="_blank" rel="noopener">Open the Adiox portal ↗</a></div>';
  }

  function load() {
    if (!API) { showState('Challenges are on the way', 'The portal always has the full list.'); return; }
    getJSON(API).then(function (res) {
      var first = !data;
      data = res && typeof res === 'object' ? res : {};
      CHALLENGES = Array.isArray(data.challenges) ? data.challenges : [];
      if (data.firstPurchaseOffer && num(data.firstPurchaseOffer.balance)) OFFER = data.firstPurchaseOffer;
      if (Array.isArray(data.payoutPlans) && data.payoutPlans.length) PLANS = data.payoutPlans;
      if (PLANS.every(function (p) { return p.key !== selectedPayout; })) selectedPayout = PLANS[0].key;
      extras(); listSchema();
      if (!CHALLENGES.length) { showState('New challenges are on the way', 'Challenges appear here as soon as they are published. The portal always has the full list.'); return; }
      arena.hidden = false; state.hidden = true;
      arena.classList.remove('is-loading'); arena.setAttribute('aria-busy', 'false');
      // Keep the visitor's choice across refreshes; first load: #challenge-ID from the address, else the first open challenge.
      var keep = CHALLENGES.filter(function (c) { return c.id === selectedChallengeId; })[0];
      if (keep) { var pkgKeep = currentPkg(keep); renderTabs(); if (!pkgKeep) selectChallenge(keep.id); else renderAll(); }
      else {
        var m = first && /^#challenge-(\d+)$/.exec(location.hash);
        var pick = (m && CHALLENGES.filter(function (c) { return c.id === Number(m[1]); })[0]) || CHALLENGES.filter(function (c) { return c.status === 'active'; })[0] || CHALLENGES[0];
        selectChallenge(pick.id);
        if (m) $('#challenges').scrollIntoView();
      }
      $('#ch-updated').textContent = 'Updated ' + new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) + ' · data from the Adiox portal';
    }).catch(function () {
      if (data && CHALLENGES.length) return; // keep the arena from an earlier load
      showState('Challenges couldn’t be loaded right now', 'Please try again in a moment. Every challenge, with its sizes and rules, is always in the Adiox portal.',
        '<button class="btn btn-ghost btn-sm" type="button" id="ch-retry">Try again</button>');
    });
  }
  load();
  setInterval(function () { if (!document.hidden) load(); }, 5 * 60000);
})();
