/* ═══════════════════════════════════════════════════════════════
   ADIOX TELEGRAM COPIER — page behaviour
   The hero animation: a Telegram signal → the copier reads it → the trade on the user's MT5 account → a follow-up
   message manages the trade. The HTML holds the finished state; this script plays it as a loop.
   - Pause / Replay buttons; pauses by itself when scrolled out of view or the tab is hidden.
   - prefers-reduced-motion: no animation at all, the finished state stays.
═══════════════════════════════════════════════════════════════ */
(function () {
  'use strict';
  document.documentElement.classList.add('js');
  var $ = function (s, r) { return (r || document).querySelector(s); };
  var $$ = function (s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); };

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

  /* ═══ Signal → trade animation ═══ */
  var stage = $('#anim');
  if (!stage) return;
  var reduce = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  if (reduce) return; // the finished state in the HTML stays as it is

  var A = function (k) { return $('[data-a="' + k + '"]', stage); };
  var panels = $$('.panel', stage), stages = $$('#stages li'), say = $('#anim-say'), ctl = $('#anim-ctl');
  var playBtn = $('#anim-play'), replayBtn = $('#anim-replay');
  var FINAL = say.innerHTML;
  var SAY = [
    '<b>1 · Signal posted.</b> A GOLD BUY signal arrives in your Telegram channel.',
    '<b>2 · Copier reads it.</b> GOLD becomes XAUUSD; the entry, stop loss and both take-profits are picked out and your risk settings are applied.',
    '<b>3 · Trade placed.</b> Two 0.01 lot XAUUSD trades open on your MT5 account, one per take-profit.',
    '<b>4 · Trade managed.</b> TP1 is hit and the channel says “move SL to entry”: the copier moves the stop loss on the open trade.',
  ];

  function show(k, on) { var el = A(k); if (el) el.classList.toggle('show', on !== false); }
  function focus(i) { panels.forEach(function (p, j) { p.classList.toggle('on', j === i); }); }
  function step(i) {
    stages.forEach(function (li, j) { li.classList.toggle('on', j === i); li.classList.toggle('done', j < i); });
    say.innerHTML = SAY[i];
  }
  function run(k) { var el = A(k); if (!el) return; el.classList.remove('run'); void el.offsetWidth; el.classList.add('run'); }

  function reset() {
    ['typing', 'msg1', 'msg2', 'f1', 'f2', 'f3', 'f4', 'f5', 'f6', 'r1', 'r2', 'p1', 'p2', 't1', 't2'].forEach(function (k) { show(k, false); });
    ['w1', 'w2', 'scan'].forEach(function (k) { A(k).classList.remove('run'); });
    A('p1').classList.remove('closed'); A('p2').classList.remove('be');
    A('p1pl').textContent = '+$2.40';
    A('p2sl').textContent = 'SL 2340.0';
    stages.forEach(function (li) { li.classList.remove('on', 'done'); });
    focus(-1);
  }

  // [time in ms, action]
  var SCRIPT = [
    [0, function () { reset(); step(0); focus(0); show('typing'); }],
    [900, function () { show('typing', false); show('msg1'); }],
    [1800, function () { run('w1'); step(1); }],
    [2600, function () { focus(1); run('scan'); }],
    [2900, function () { show('f1'); }], [3100, function () { show('f2'); }], [3300, function () { show('f3'); }],
    [3500, function () { show('f4'); }], [3700, function () { show('f5'); }], [3900, function () { show('f6'); }],
    [4300, function () { show('r1'); }],
    [5000, function () { run('w2'); step(2); }],
    [5800, function () { focus(2); show('p1'); }],
    [6100, function () { show('p2'); }],
    [6500, function () { show('t1'); }],
    [8400, function () { step(3); focus(0); show('typing'); }],
    [9200, function () { show('typing', false); show('msg2'); }],
    [9800, function () { run('w1'); }],
    [10600, function () { focus(1); show('r2'); }],
    [11200, function () { run('w2'); }],
    [12000, function () {
      focus(2);
      A('p1').classList.add('closed'); A('p1pl').textContent = 'TP1 ✓';
      A('p2').classList.add('be'); A('p2sl').textContent = 'SL 2350.0';
      show('t2');
    }],
    [14800, function () { stages.forEach(function (li) { li.classList.remove('on'); li.classList.add('done'); }); say.innerHTML = FINAL; }],
  ];
  var LOOP = 16800;

  // A clock-driven ticker: elapsed time follows the real clock, each tick capped at 1 s so a throttled or
  // returning tab never skips a step of the story.
  var elapsed = 0, next = 0, last = null, userPaused = false, autoPaused = false, timer = null;
  var now = function () { return window.performance && performance.now ? performance.now() : Date.now(); };
  function playing() { return !userPaused && !autoPaused; }
  function tick() {
    if (!playing()) { stop(); return; }
    var t = now();
    if (last !== null) elapsed += Math.min(t - last, 1000);
    last = t;
    while (next < SCRIPT.length && SCRIPT[next][0] <= elapsed) { SCRIPT[next][1](); next++; }
    if (elapsed >= LOOP) { elapsed = 0; next = 0; }
  }
  function stop() { if (timer) { clearInterval(timer); timer = null; } last = null; }
  function resume() {
    stage.classList.toggle('paused', !playing());
    if (playing() && !timer) { last = null; timer = setInterval(tick, 40); tick(); }
    else if (!playing()) stop();
  }
  function restart() { elapsed = 0; next = 0; resume(); if (!playing()) { SCRIPT[0][1](); next = 1; } }

  playBtn.addEventListener('click', function () {
    userPaused = !userPaused;
    playBtn.setAttribute('aria-pressed', String(userPaused));
    playBtn.textContent = userPaused ? '▶ Play' : '❚❚ Pause';
    resume();
  });
  replayBtn.addEventListener('click', function () {
    if (userPaused) { userPaused = false; playBtn.setAttribute('aria-pressed', 'false'); playBtn.textContent = '❚❚ Pause'; }
    restart();
  });
  document.addEventListener('visibilitychange', function () { autoPaused = document.hidden || offscreen; resume(); });
  var offscreen = false;
  if ('IntersectionObserver' in window) {
    new IntersectionObserver(function (es) { offscreen = !es[0].isIntersecting; autoPaused = document.hidden || offscreen; resume(); }, { threshold: 0.15 }).observe(stage);
  }

  // Screen readers get the full description once (the static caption); the looping captions stay quiet.
  say.setAttribute('aria-live', 'off');
  ctl.hidden = false;
  restart();
})();
