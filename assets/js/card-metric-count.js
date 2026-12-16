

(function() {
  'use strict';

  var FINE_POINTER = window.matchMedia('(hover: hover) and (pointer: fine)');

  var INTENT_MS = 100;
  var DURATION_MS = 400;

  var amounts = document.querySelectorAll('.project-card .overlay-amount[data-count-to]');
  if (!amounts.length) return;

  var stops = [];
  var rearms = [];
  var byCard = new WeakMap();

  function reducedMotion() {
    return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  }

  function fmt(n) {
    return n.toLocaleString('en-US');
  }

  function buildRail(el, prefix, finalStr, suffix) {
    el.textContent = '';
    el.appendChild(document.createTextNode(prefix));
    var cells = [];
    for (var i = 0; i < finalStr.length; i++) {
      var ch = finalStr.charAt(i);
      var cell = document.createElement('span');
      if (ch >= '0' && ch <= '9') {
        cell.style.display = 'inline-block';
        cell.style.width = '1ch';
        cell.style.textAlign = 'center';
      }
      cell.textContent = ch;
      cell.style.visibility = 'hidden';
      el.appendChild(cell);
      cells.push(cell);
    }
    if (suffix) el.appendChild(document.createTextNode(suffix));
    return cells;
  }

  function paint(cells, str) {
    var offset = cells.length - str.length;
    for (var i = 0; i < cells.length; i++) {
      if (i < offset) {
        cells[i].style.visibility = 'hidden';
      } else {
        var ch = str.charAt(i - offset);
        if (cells[i].textContent !== ch) cells[i].textContent = ch;
        cells[i].style.visibility = 'visible';
      }
    }
  }

  function arm(el) {
    var card = el.closest('.project-card');
    var target = parseInt(el.getAttribute('data-count-to'), 10);
    var duration = parseInt(el.getAttribute('data-count-duration'), 10) || DURATION_MS;
    var steps = (el.getAttribute('data-count-steps') || '').split(',')
      .map(parseFloat).filter(function(n) { return n > 0 && n <= 1; });
    var raw = el.textContent;
    var digitAt = raw.search(/\d/);
    var lastDigitAt = -1;
    for (var i = raw.length - 1; i >= 0; i--) {
      if (raw.charAt(i) >= '0' && raw.charAt(i) <= '9') { lastDigitAt = i; break; }
    }
    if (!card || !isFinite(target) || digitAt === -1 || lastDigitAt < digitAt) return;
    var prefix = raw.slice(0, digitAt);
    var suffix = raw.slice(lastDigitAt + 1);

    var counted = false;
    var intentTimer = null;
    var rafId = null;

    function shown(t) {
      if (!steps.length) return 1 - Math.pow(1 - t, 4);
      var k = Math.min(Math.floor(t * steps.length), steps.length - 1);
      var u = t * steps.length - k;
      var from = k ? steps[k - 1] : 0;
      return from + (steps[k] - from) * (1 - Math.pow(1 - u, 4));
    }

    function snapFinal() {
      el.textContent = prefix + fmt(target) + suffix;
    }

    function announce(phase) {
      card.dispatchEvent(new CustomEvent('cardcount:' + phase));
    }

    function stop() {
      if (intentTimer) {
        clearTimeout(intentTimer);
        intentTimer = null;
        announce('end');
      }
      if (rafId !== null) {
        cancelAnimationFrame(rafId);
        rafId = null;
        snapFinal();
        announce('end');
      }
    }

    function start() {
      intentTimer = null;
      var grid = card.closest('.projects-grid');
      if (grid && grid.hasAttribute('data-flip-active')) {
        announce('end');
        return;
      }
      counted = true;
      var cells = buildRail(el, prefix, fmt(target), suffix);
      var t0 = null;
      rafId = requestAnimationFrame(function frame(now) {
        if (t0 === null) t0 = now;
        var t = Math.min((now - t0) / duration, 1);
        var eased = shown(t);
        if (t < 1) {
          paint(cells, fmt(Math.round(target * eased)));
          card.dispatchEvent(new CustomEvent('cardcount:progress', { detail: { fraction: eased } }));
          rafId = requestAnimationFrame(frame);
        } else {
          rafId = null;
          snapFinal();
          announce('end');
        }
      });
    }

    card.addEventListener('mouseenter', function() {
        if (!FINE_POINTER.matches || counted || intentTimer || reducedMotion()) return;
        var grid = card.closest('.projects-grid');
        if (grid && grid.hasAttribute('data-flip-active')) return;
        intentTimer = setTimeout(start, INTENT_MS);
        announce('start');
      });
    card.addEventListener('mouseleave', stop);
    stops.push(stop);
    rearms.push(function() { stop(); counted = false; });

    byCard.set(card, function() {
      if (counted || rafId !== null || reducedMotion()) return;
      announce('start');
      start();
    });
  }

  Array.prototype.forEach.call(amounts, arm);

  window.cardMetricCount = {
    countCard: function(card) {
      var run = card && byCard.get(card);
      if (run) run();
    }
  };

  document.addEventListener('visibilitychange', function() {
    if (document.hidden) stops.forEach(function(stop) { stop(); });
  });

  document.addEventListener('motion:replay', function() {
    rearms.forEach(function(rearm) { rearm(); });
  });
})();
