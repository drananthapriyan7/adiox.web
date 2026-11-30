/* ═══════════════════════════════════════════════════════════════
   FXGAMES by Adiox — page behaviour
   The game library comes from the portal's public API:
     GET https://portal.adiox.io/api/public/games
     → { generatedAt, counts: { singlePlayer, duels, battles, openLobbies, liveGames },
         singlePlayer: [ { id, name, description, status, ruleKey, ruleSummary, conditions: [ { title, detail } ], entryFee,
           initialBalance, rewardCredit, leverage, duration, durationType, durationLabel, allowedSymbols, timesPlayed } ],
         duels / battles: [ { id, kind, name, description, category, imageUrl, status, minPlayers, maxPlayers, feeMin, feeMax,
           feeStep, prizeMin, prizeMax, commissionPct, initialBalance, leverage, hasProfitTarget, targetPct, lossLimitPct,
           allowedSymbols, duration, durationType, durationLabel, timesPlayed, openLobbies, openLobbyFeeMin,
           openLobbyFeeMax, liveGames } ] }
   New game types only need a new entry in KINDS below; the library, tabs, search and sort pick them up.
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

  /* ═══ Game library ═══ */
  var API = (function () {
    var meta = $('meta[name="adiox-api"]'), base = meta ? meta.content : '';
    // Local development only: ?api=http://localhost:xxxx/api/public/games
    if (/^(localhost|127\.0\.0\.1)$/.test(location.hostname)) {
      var q = new URLSearchParams(location.search).get('api');
      if (q && /^https?:\/\//.test(q)) base = q;
    }
    return base.replace(/\/+$/, '');
  })();
  var grid = $('#g-grid'), state = $('#g-state');
  if (!grid) return;

  // Game types: the API field, the tab key, labels and art. Add a type here to support it everywhere.
  var KINDS = [
    { key: 'solo', field: 'singlePlayer', label: 'Single Player', badge: 'b-cyan', players: function () { return '1 player'; } },
    { key: 'duel', field: 'duels', label: 'Doubling Duel', badge: 'b-hot', players: function () { return '1 vs 1'; } },
    { key: 'battle', field: 'battles', label: 'Multiplayer', badge: 'b-gold', players: function (g) {
      var a = num(g.minPlayers), b = num(g.maxPlayers); return (a && b && a !== b ? a + '–' + b : (b || a || '3+')) + ' players'; } },
  ];
  var KIND = {}; KINDS.forEach(function (k) { KIND[k.key] = k; });

  function getJSON(url) {
    var ctrl = 'AbortController' in window ? new AbortController() : null;
    var timer = ctrl ? setTimeout(function () { ctrl.abort(); }, 10000) : null;
    return fetch(url, { headers: { Accept: 'application/json' }, credentials: 'omit', signal: ctrl ? ctrl.signal : undefined })
      .then(function (r) { if (!r.ok) throw new Error('HTTP ' + r.status); return r.json(); })
      .finally(function () { if (timer) clearTimeout(timer); });
  }
  function safeImg(u) { try { var x = new URL(u); return x.protocol === 'https:' ? x.href : ''; } catch (e) { return ''; } }
  function money(v) { v = num(v); return '$' + v.toLocaleString('en-US', { minimumFractionDigits: v % 1 ? 2 : 0, maximumFractionDigits: 2 }); }
  function pct(v) { return +num(v).toFixed(2) + '%'; }
  function minutes(g) { var u = String(g.durationType || 'min').toLowerCase(); return num(g.duration) * (u === 'day' ? 1440 : u === 'hour' ? 60 : 1); }
  var ART = '<svg viewBox="0 0 120 60" fill="none" aria-hidden="true"><path d="M2 48 L20 40 L34 44 L52 26 L66 32 L84 14 L100 20 L118 6" stroke="rgba(255,255,255,.75)" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/></svg>';

  // Every game in one list: { kind, g } — the API's own order within each type.
  var data = null, mode = 'all', query = '', sort = 'popular';
  function all() {
    if (!data) return [];
    return [].concat.apply([], KINDS.map(function (k) { return (data[k.field] || []).map(function (g) { return { kind: k.key, g: g }; }); }));
  }
  function entry(x) { return x.kind === 'solo' ? num(x.g.entryFee) : num(x.g.feeMin); }
  function prize(x) { return x.kind === 'solo' ? num(x.g.rewardCredit) : num(x.g.prizeMax); }
  function visible() {
    var q = query.trim().toLowerCase();
    var list = all().filter(function (x) {
      if (mode !== 'all' && x.kind !== mode) return false;
      if (!q) return true;
      var g = x.g, hay = [g.name, g.description, g.category, g.ruleSummary, KIND[x.kind].label, (g.allowedSymbols || []).join(' ')].join(' ').toLowerCase();
      return hay.indexOf(q) !== -1;
    });
    var by = {
      popular: function (a, b) { return num(b.g.timesPlayed) - num(a.g.timesPlayed); },
      price: function (a, b) { return entry(a) - entry(b); },
      prize: function (a, b) { return prize(b) - prize(a); },
      lobby: function (a, b) { return num(b.g.openLobbies) - num(a.g.openLobbies) || num(b.g.liveGames) - num(a.g.liveGames); },
      short: function (a, b) { return minutes(a.g) - minutes(b.g); },
    }[sort];
    // Active games first, then the chosen order (stable for equal values).
    return list.map(function (x, i) { return { x: x, i: i }; }).sort(function (a, b) {
      var s = (a.x.g.status === 'active' ? 0 : 1) - (b.x.g.status === 'active' ? 0 : 1);
      return s || (by ? by(a.x, b.x) : 0) || a.i - b.i;
    }).map(function (o) { return o.x; });
  }

  function stat(v, label, hi) { return '<div' + (hi ? ' class="hi"' : '') + '><b>' + v + '</b><span>' + label + '</span></div>'; }
  function symbols(g) {
    var s = g.allowedSymbols || [];
    return s.length ? '<div class="syms" aria-label="Allowed symbols">' + s.slice(0, 8).map(function (x) { return '<span>' + esc(x) + '</span>'; }).join('') + (s.length > 8 ? '<span>+' + (s.length - 8) + '</span>' : '') + '</div>' : '';
  }
  function card(x) {
    var g = x.g, k = KIND[x.kind], soon = g.status !== 'active', lobby = num(g.openLobbies), live = num(g.liveGames);
    var img = safeImg(g.imageUrl);
    var badges = '<span class="badge ' + k.badge + '">' + k.label + '</span><span class="badge">' + esc(k.players(g)) + '</span>' + (soon ? '<span class="badge b-blue dot">Coming soon</span>' : '');
    var stats, rules, win;
    if (x.kind === 'solo') {
      win = '<div class="win"><span>Reward credit if you pass</span><b>' + money(g.rewardCredit) + '</b></div>';
      stats = stat(money(g.entryFee), 'Entry fee') + stat(esc(g.durationLabel || ''), 'Duration');
      rules = (g.conditions || []).slice(0, 4).map(function (c) { return '<li>' + esc(c.title) + '</li>'; });
      rules.push('<li>Starting balance ' + money(g.initialBalance) + (num(g.leverage) ? ' · leverage 1:' + num(g.leverage) : '') + '</li>');
    } else {
      var stake = num(g.feeMin) === num(g.feeMax) ? money(g.feeMin) : money(g.feeMin) + '–' + money(g.feeMax);
      win = '<div class="win"><span>' + (x.kind === 'duel' ? 'Pot to the winner' : 'Winner takes all') + '</span><b>' +
        (num(g.prizeMin) && num(g.prizeMin) !== num(g.prizeMax) ? money(g.prizeMin) + '–' + money(g.prizeMax) : money(g.prizeMax)) + '</b></div>';
      stats = stat(stake, 'Stake per player') + stat(esc(g.durationLabel || ''), 'Duration');
      rules = [
        g.hasProfitTarget ? '<li>Profit target ' + pct(g.targetPct) + ' to win</li>' : '<li>No profit target: best profit % wins</li>',
        '<li>Loss limit ' + pct(g.lossLimitPct) + ' eliminates a player</li>',
        '<li>Starting balance ' + money(g.initialBalance) + (num(g.leverage) ? ' · leverage 1:' + num(g.leverage) : '') + '</li>',
        '<li>Commission ' + pct(g.commissionPct) + ' of the pot</li>',
      ];
    }
    var lobbyBadge = !soon && lobby ? '<span class="badge dot b-hot lobby">' + lobby + ' waiting</span>' : '';
    var meta = x.kind === 'solo'
      ? '<span class="meta">Played<b>' + num(g.timesPlayed).toLocaleString('en-US') + '×</b></span>'
      : '<span class="meta">' + (lobby ? 'Open lobbies' : live ? 'Live now' : 'Played') + '<b>' + (lobby ? lobby + (num(g.openLobbyFeeMin) ? ' · from ' + money(g.openLobbyFeeMin) : '') : live ? live + ' game' + (live === 1 ? '' : 's') : num(g.timesPlayed).toLocaleString('en-US') + '×') + '</b></span>';
    var cta = soon ? 'View ↗' : x.kind === 'solo' ? 'Play ↗' : lobby ? 'Join a lobby ↗' : 'Play ↗';
    return '<article class="gcard k-' + x.kind + (soon ? ' soon' : '') + '" id="game-' + x.kind + '-' + g.id + '" aria-labelledby="gt-' + x.kind + '-' + g.id + '">' +
      '<div class="gart">' + (img ? '<img src="' + esc(img) + '" alt="" loading="lazy" onerror="this.remove()">' : ART) + '<div class="badges">' + badges + '</div>' + lobbyBadge + '</div>' +
      '<div class="gbody"><h3 id="gt-' + x.kind + '-' + g.id + '">' + esc(g.name) + '</h3><p class="desc">' + esc(g.description || g.ruleSummary || '') + '</p>' +
      win + '<div class="stats">' + stats + '</div><ul class="rulelist">' + rules.join('') + '</ul>' + symbols(g) +
      '<div class="gfoot">' + meta + '<a class="btn ' + (soon ? 'btn-ghost' : 'btn-neon') + ' btn-sm" href="' + PORTAL + '" target="_blank" rel="noopener" aria-label="' + esc(cta.replace(' ↗', '') + ': ' + g.name) + ' in the Adiox portal">' + cta + '</a></div>' +
      '</div></article>';
  }

  function showState(title, text, extra) {
    state.hidden = false;
    state.innerHTML = '<b>' + title + '</b>' + text + '<div class="actions" style="justify-content:center;">' + (extra || '') +
      '<a class="btn btn-neon btn-sm" href="' + PORTAL + '" target="_blank" rel="noopener">Open the Adiox portal ↗</a></div>';
  }
  function render() {
    grid.classList.remove('is-loading');
    grid.setAttribute('aria-busy', 'false');
    var list = visible();
    if (!list.length) {
      grid.innerHTML = '';
      if (query) showState('No games match “' + esc(query) + '”', 'Try another name or symbol, or show every game.', '<button class="btn btn-ghost btn-sm" type="button" data-reset>Show all games</button>');
      else if (all().length) showState('No ' + KIND[mode].label + ' games open right now', 'New games appear here as soon as they are published.', '<button class="btn btn-ghost btn-sm" type="button" data-reset>Show all games</button>');
      else showState('New games are on the way', 'Games appear here as soon as they are published. The portal always has the full list.');
      return;
    }
    state.hidden = true;
    grid.innerHTML = list.map(card).join('');
  }

  function setMode(m) {
    mode = KIND[m] ? m : 'all';
    $$('.tabs [data-mode]').forEach(function (b) {
      var on = b.getAttribute('data-mode') === mode;
      b.setAttribute('aria-selected', String(on)); b.tabIndex = on ? 0 : -1;
      if (on) grid.setAttribute('aria-labelledby', b.id);
    });
    if (data) render();
  }
  var tabs = $$('.tabs [data-mode]');
  tabs.forEach(function (b, i) {
    b.addEventListener('click', function () { setMode(b.getAttribute('data-mode')); });
    b.addEventListener('keydown', function (e) {
      var d = e.key === 'ArrowRight' ? 1 : e.key === 'ArrowLeft' ? -1 : 0;
      if (d) { e.preventDefault(); var n = tabs[(i + d + tabs.length) % tabs.length]; setMode(n.getAttribute('data-mode')); n.focus(); }
    });
  });
  var timer = null;
  $('#g-search').addEventListener('input', function (e) { clearTimeout(timer); var v = e.target.value; timer = setTimeout(function () { query = v; if (data) render(); }, 120); });
  $('#g-sort').addEventListener('change', function (e) { sort = e.target.value; if (data) render(); });
  state.addEventListener('click', function (e) {
    if (e.target.closest('[data-reset]')) { query = ''; $('#g-search').value = ''; setMode('all'); }
    if (e.target.closest('#g-retry')) { state.hidden = true; grid.classList.add('is-loading'); grid.innerHTML = '<div class="skel" aria-hidden="true"></div><div class="skel" aria-hidden="true"></div><div class="skel" aria-hidden="true"></div>'; load(); }
  });
  function counts() {
    var c = { all: 0 };
    KINDS.forEach(function (k) { c[k.key] = (data[k.field] || []).length; c.all += c[k.key]; });
    Object.keys(c).forEach(function (k) { var el = $('#n-tab-' + k); if (el) el.textContent = c[k] || ''; });
    var pill = $('#n-all'); pill.textContent = c.all ? c.all + ' games' : ''; pill.hidden = !c.all;
    $$('[data-count]').forEach(function (el) {
      var f = el.getAttribute('data-count'), n = (data[f] || []).length; el.textContent = n ? n + ' game' + (n === 1 ? '' : 's') + ' open now' : '';
    });
    var t = data.counts || {}, box = $('#ticker');
    var lob = num(t.openLobbies), live = num(t.liveGames);
    if (box && c.all) {
      box.innerHTML = '<span><i class="pulse"></i><b>' + lob + '</b> ' + (lob === 1 ? 'game' : 'games') + ' waiting for players</span>' +
        '<span><b>' + live + '</b> live now</span><span><b>' + c.all + '</b> games to play</span>';
      box.hidden = false;
    }
  }
  // Structured data: the live library (only real data from the API).
  function listSchema() {
    var old = $('#live-games'); if (old) old.remove();
    var list = all(); if (!list.length) return;
    var el = document.createElement('script');
    el.type = 'application/ld+json'; el.id = 'live-games';
    el.textContent = JSON.stringify({
      '@context': 'https://schema.org', '@type': 'ItemList', name: 'FXGAMES trading games open now', url: 'https://fxgames.adiox.io/#games', numberOfItems: list.length,
      itemListElement: list.map(function (x, i) {
        var g = x.g, solo = x.kind === 'solo';
        return { '@type': 'ListItem', position: i + 1, item: {
          '@type': 'Game', name: g.name, description: g.description || g.ruleSummary || undefined, genre: KIND[x.kind].label + ' trading game',
          url: 'https://fxgames.adiox.io/#game-' + x.kind + '-' + g.id, image: safeImg(g.imageUrl) || undefined,
          numberOfPlayers: solo ? { '@type': 'QuantitativeValue', value: 1 } : { '@type': 'QuantitativeValue', minValue: num(g.minPlayers) || 2, maxValue: num(g.maxPlayers) || 2 },
          offers: solo ? { '@type': 'Offer', price: String(num(g.entryFee)), priceCurrency: 'USD' }
            : { '@type': 'AggregateOffer', lowPrice: String(num(g.feeMin)), highPrice: String(num(g.feeMax)), priceCurrency: 'USD' } } };
      })
    });
    document.head.appendChild(el);
  }

  function load() {
    if (!API) { data = { counts: {} }; render(); return; }
    getJSON(API).then(function (res) {
      var first = !data;
      data = res && typeof res === 'object' ? res : { counts: {} };
      counts(); render(); listSchema();
      if (first && /^#game-[a-z]+-\d+$/.test(location.hash)) { var t = $(location.hash); if (t) t.scrollIntoView(); }
      $('#g-updated').textContent = 'Updated ' + new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) + ' · lobbies refresh every minute';
    }).catch(function () {
      if (data) return; // keep the library from an earlier load
      grid.classList.remove('is-loading'); grid.setAttribute('aria-busy', 'false'); grid.innerHTML = '';
      showState('Games couldn’t be loaded right now', 'Please try again in a moment. Every game is always in the Adiox portal.',
        '<button class="btn btn-ghost btn-sm" type="button" id="g-retry">Try again</button>');
    });
  }
  load();
  setInterval(function () { if (!document.hidden) load(); }, 60000);
})();
