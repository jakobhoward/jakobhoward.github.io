

(function () {
  'use strict';

  var LG = window.LiquidGlass;
  if (!LG) return;

  var LEAN_MS = 320;
  var FLARE_IN_MS = 70;
  var FLARE_OUT_MS = 420;
  var FAST = 2.4;

  function clamp01(x) { return x < 0 ? 0 : x > 1 ? 1 : x; }
  function smooth(x) { x = clamp01(x); return x * x * (3 - 2 * x); }

  LG.light = function (opts) {
    var reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    var from = opts.from == null ? -2.16 : +opts.from;
    var turn = reduced ? 0 : +opts.turn || 0;
    var band = reduced ? 0 : +opts.band || 0;
    var flare = reduced ? 0 : +opts.flare || 0;
    var lean = reduced ? 0 : +opts.lean || 0;
    var progress = opts.progress || function () { return 0; };

    var leanTo = 0, leanAt = 0, leanT = 0;
    var heat = 0, heatT = 0, lastY = window.scrollY, lastScrollT = 0;
    var s = null;

    function ease(v, to, dt, ms) { return to + (v - to) * Math.exp(-dt / ms); }

    function step(now) {
      if (leanT) leanAt = ease(leanAt, leanTo, now - leanT, LEAN_MS);
      leanT = now;
      if (heatT) heat = ease(heat, 0, now - heatT, FLARE_OUT_MS);
      heatT = now;
    }

    var rig = {
      bind: function (surface) {
        s = surface;
        if (turn || band || flare) {
          s.listen(window, 'scroll', function () {
            var now = performance.now(), y = window.scrollY;
            if (flare && lastScrollT) {
              var v = Math.abs(y - lastY) / Math.max(8, now - lastScrollT);
              var to = clamp01(v / FAST);
              if (to > heat) heat = to + (heat - to) * Math.exp(-(now - lastScrollT) / FLARE_IN_MS);
            }
            lastY = y; lastScrollT = now;
            s.kick();
          }, { passive: true });
        }
        if (lean) {
          s.listen(window, 'pointermove', function (e) {

            leanTo = (clamp01(e.clientX / Math.max(1, window.innerWidth)) * 2 - 1) * lean;
            s.kick();
          }, { passive: true });
          s.listen(document.documentElement, 'pointerleave', function () { leanTo = 0; s.kick(); });
        }
      },
      angle: function () {
        step(performance.now());
        return from + turn * smooth(progress()) + leanAt;
      },
      band: function (span) {
        if (!band) return null;
        var k = clamp01(progress());
        var strength = Math.sin(Math.PI * k) * band;
        if (strength < 0.01) return null;
        var w = span[1] - span[0];
        return [span[0] - 80 + (w + 160) * smooth(k), strength];
      },
      gain: function () { return 1 + flare * heat; },
      busy: function () {
        return Math.abs(leanTo - leanAt) > 0.002 || heat > 0.01;
      }
    };
    return rig;
  };

  var TURN = 1.18, LEAN = 0.17;
  LG.light.named = {
    'scroll-lean': { turn: TURN, lean: LEAN },
    'scroll-flare': { turn: TURN, lean: LEAN, flare: 1.2 }
  };
})();
