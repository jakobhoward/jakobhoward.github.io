

(function () {
  'use strict';

  if (!document.documentElement.classList.contains('js-motion')) return;

  var WS = window.WalkthroughShared;
  var STAGGER = 0.09;
  var EDGE = 16;
  var SHORT_HOLD = 0.14;
  var RESET = 350;
  var ARRIVE = 0.72;

  function list(root, selector) { return Array.prototype.slice.call(root.querySelectorAll(selector)); }
  function chromeOffset() { return WS && WS.chromeOffset ? WS.chromeOffset() : 0; }
  function viewportH() {
    return (WS && WS.stableViewportH && WS.stableViewportH()) || document.documentElement.clientHeight;
  }

  function entrance(ledger) {
    var rows = list(ledger, '.retired-row, .retired-also-item, .retired-kept-item');
    if (!rows.length || !('IntersectionObserver' in window)) return null;

    var observer = new IntersectionObserver(function (entries) {
      var n = 0;
      entries.forEach(function (entry) {
        if (!entry.isIntersecting) return;
        entry.target.style.setProperty('--retired-d', (n++ * STAGGER).toFixed(2) + 's');
        entry.target.classList.add('is-in');
        observer.unobserve(entry.target);
      });
    }, { threshold: 0.6, rootMargin: '-' + Math.round(chromeOffset()) + 'px 0px -16% 0px' });

    function clear() {
      rows.forEach(function (row) {
        observer.unobserve(row);
        row.classList.remove('is-in');
        row.style.removeProperty('--retired-d');
      });
    }
    return {
      arm: function () {
        clear();
        ledger.classList.add('is-armed');
        rows.forEach(function (row) { observer.observe(row); });
      },
      disarm: function () {
        clear();
        ledger.classList.remove('is-armed');
      }
    };
  }

  function startLedger(ledger) {
    var rows = entrance(ledger);
    if (!rows) return;
    document.addEventListener('motion:replay', rows.arm);
    rows.arm();
  }

  function startRun(body) {
    var run = body.querySelector('.retired-run');
    var stage = body.querySelector('.retired-stage');
    var steps = list(body, '[data-retired-step]').sort(function (a, b) {
      return a.getAttribute('data-retired-step') - b.getAttribute('data-retired-step');
    });
    var marks = list(body, '.retired-mark');
    var segs = list(body, '[data-retired-seg]');
    var rows = entrance(body);
    var n = steps.length;
    if (!run || !stage || n < 2) { if (rows) rows.arm(); return; }
    var WAITING = -1, UNSET = -2;
    var live = null, at = UNSET, top = 0, travel = 0, arrive = 0, starts = [];

    function show(s) {
      if (s === at) return;
      at = s;
      body.setAttribute('data-step', String(s + 1));
      steps.forEach(function (step, i) { step.classList.toggle('is-on', i === s); });
      segs.forEach(function (seg) {
        var k = seg.getAttribute('data-retired-seg') - 1;
        seg.classList.toggle('is-on', k === s);
        seg.classList.toggle('is-past', k < s);
      });

      var shown = Math.max(0, s);
      marks.forEach(function (mark, i) {
        var first = mark.getAttribute('data-retired-go') - 1;
        var next = i + 1 < marks.length ? marks[i + 1].getAttribute('data-retired-go') - 1 : n;
        if (shown >= first && shown < next) mark.setAttribute('aria-current', 'step');
        else mark.removeAttribute('aria-current');
      });
    }

    function setLive(on) {
      live = on;
      at = UNSET;
      body.classList.toggle('is-live', on);
      if (on) {
        if (rows) rows.disarm();
        return;
      }
      body.removeAttribute('data-step');
      stage.style.removeProperty('--retired-center');
      steps.forEach(function (step) { step.classList.remove('is-on'); });
      if (rows) rows.arm();
    }

    function measure() {
      var on = getComputedStyle(body).getPropertyValue('--retired-runs').trim() === '1';
      if (on !== live) setLive(on);
      if (!live) return;
      var screen = viewportH();
      var band = screen - chromeOffset();
      var height = stage.offsetHeight;
      var fits = height + 2 * EDGE <= band;
      stage.style.setProperty('--retired-center', (fits ? Math.round((band - height) / 2) : EDGE) + 'px');
      top = parseFloat(getComputedStyle(stage).top) || 0;
      travel = run.offsetHeight - height;
      var rest = fits || travel <= 0 ? 1 / n : Math.min(1 / n, SHORT_HOLD * screen / travel);
      starts = steps.map(function (step, i) { return i === n - 1 ? 1 - rest : i * (1 - rest) / (n - 1); });

      var whole = screen - (steps[0].offsetTop + steps[0].offsetHeight);
      arrive = Math.max(top + 1, Math.min(ARRIVE * screen, whole));
      at = UNSET;
      update();
    }

    function update() {
      if (!live) return;
      var y = run.getBoundingClientRect().top;
      if (y > arrive) { show(WAITING); return; }
      var p = travel > 0 ? (top - y) / travel : 0;
      var s = 0;
      for (var i = 1; i < n; i++) if (p >= starts[i]) s = i;
      show(s);
    }

    function go(i) {
      var end = i + 1 < n ? starts[i + 1] : 1;
      var y = window.scrollY + run.getBoundingClientRect().top - top + (starts[i] + end) / 2 * travel;
      window.scrollTo({ top: Math.round(y), behavior: 'smooth' });
    }

    marks.forEach(function (mark) {
      mark.addEventListener('click', function () {
        if (live) go(mark.getAttribute('data-retired-go') - 1);
      });
    });
    window.addEventListener('scroll', WS && WS.rafThrottle ? WS.rafThrottle(update) : update, { passive: true });
    if (WS && WS.viewport && WS.viewport.onChange) WS.viewport.onChange(measure);
    if (document.fonts && document.fonts.ready) document.fonts.ready.then(measure);

    document.addEventListener('motion:replay', function () {
      if (!live) { if (rows) rows.arm(); return; }
      steps.forEach(function (step) { step.classList.remove('is-on'); });
      at = UNSET;
      setTimeout(update, RESET);
    });
    measure();
  }

  list(document, '.retired--ledger').forEach(function (body) {
    if (body.classList.contains('retired--run')) startRun(body);
    else startLedger(body);
  });
})();
