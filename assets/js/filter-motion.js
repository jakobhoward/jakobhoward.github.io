

(function() {
  'use strict';

  var PF = window.ProjectFilters;
  if (!PF) return;

  var grid = document.querySelector('.projects-grid');
  if (!grid) return;

  var timers = new WeakMap();
  var settleTimer = null;

  function reducedMotion() {
    return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  }

  var STACK = '.project-folder:not(.is-open, .is-dissolved, .is-folding)';

  function movers() {
    return Array.prototype.filter.call(grid.querySelectorAll('.project-card'), function(c) {
      return c.style.display !== 'none' && c.getClientRects().length > 0 && !c.matches('.is-opening > .folder-face');
    }).map(function(c) {
      return c.matches(STACK + ' > .folder-face') ? c.parentNode : c;
    });
  }

  function capture() {
    var rects = new Map();
    movers().forEach(function(c) {
      rects.set(c, c.getBoundingClientRect());
    });
    return rects;
  }

  var PASS_MS = 320;

  function offset(at, rest) {
    var s = at.width && rest.width ? at.width / rest.width : 1;
    if (Math.abs(s - 1) < 0.002) s = 1;
    var top = at.top != null ? at.top : at.bottom - rest.height * s;
    var dx = at.left - rest.left;
    var dy = top - rest.top;
    if (s === 1 && Math.abs(dx) < 1 && Math.abs(dy) < 1) return '';
    return 'translate(' + dx + 'px, ' + dy + 'px)' + (s === 1 ? '' : ' scale(' + s + ')');
  }

  function play(p) {
    var ms = p.ms || PASS_MS;
    var ease = p.ease || 'ease';
    var cards = movers();
    var delays = cards.map(function(c) { return p.delays.get(c) || 0; });
    var span = ms + Math.max.apply(null, delays.concat(0));

    grid.setAttribute('data-flip-active', '');
    if (settleTimer) clearTimeout(settleTimer);
    settleTimer = setTimeout(function() {
      grid.removeAttribute('data-flip-active');
      settleTimer = null;
    }, span + 80);

    cards.forEach(function(c) {
      if (timers.has(c)) { clearTimeout(timers.get(c)); timers.delete(c); }
      c.style.transition = 'none';
      c.style.transform = '';
      c.style.transformOrigin = '';
    });
    var resting = cards.map(function(c) { return c.getBoundingClientRect(); });

    cards.forEach(function(c, i) {
      var old = p.origins.has(c) ? p.origins.get(c)
        : p.before.get(c) || p.before.get(c.querySelector(':scope > .folder-face'));
      if (!old) {
        c.style.opacity = '0';
        return;
      }
      var from = offset(old, resting[i]);
      if (from) {
        c.style.transformOrigin = '0 0';
        c.style.transform = from;
      }
    });
    void grid.offsetWidth;

    cards.forEach(function(c, i) {
      c.style.transition = 'transform ' + ms + 'ms ' + ease + ' ' + delays[i] + 'ms, ' +
        'opacity ' + Math.round(ms * 0.875) + 'ms ease ' + Math.round(ms * 0.1875) + 'ms';
      c.style.transform = '';
      c.style.opacity = '';
      timers.set(c, setTimeout(function() {
        c.style.transition = '';
        c.style.transformOrigin = '';
        timers.delete(c);
      }, span + 80));
    });
  }

  var pass = null;

  function join(p, origins, opts) {
    (origins || []).forEach(function(at, c) { p.origins.set(c, at); });
    if (!opts) return;
    (opts.delays || []).forEach(function(d, c) { p.delays.set(c, d); });
    if (opts.ms) { p.ms = opts.ms; p.ease = opts.ease; }
  }

  function run(mutate, origins, opts) {
    if (reducedMotion()) return mutate();
    var outer = pass;
    var p = outer || { before: capture(), origins: new Map(), delays: new Map(), ms: 0, ease: '' };
    pass = p;
    try {
      var out = mutate();
      join(p, origins, opts);
    } finally {
      pass = outer;
    }
    if (!outer) play(p);
    return out;
  }

  function stood(c) { return pass ? pass.before.get(c) : undefined; }

  window.GridMotion = { run: run, offset: offset, stood: stood };

  PF.MUTATORS.forEach(function(m) {
    var orig = PF[m];
    PF[m] = function() {
      var args = arguments;
      return run(function() { return orig.apply(PF, args); });
    };
  });
})();
