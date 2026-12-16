

(function () {
  'use strict';
  var LEAVE_MS = 300;
  var KEY_STEP = 10;
  var TURN_MS = 150;

  var TURN_ON = 55;
  var TURN_OFF = 45;

  var INK_BACK = 3;
  var PAN_OUT_MS = 320;
  var debugLog = window.WalkthroughShared.debugLog;

  function easeInOutCubic(t) { return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2; }

  function bind(layer) {
    var section = layer.closest('.campaign-walkthrough-section');
    if (!section) return;
    var stop = Number(layer.getAttribute('data-ba-stop')) || 0;
    var card = section.querySelectorAll('.walkthrough-annotation')[stop] || null;
    var grip = layer.querySelector('.wt-ba-grip');
    var video = layer.parentNode.querySelector('video');

    var cut = layer.classList.contains('wt-ba--plate') ? layer.nextElementSibling : null;
    var marks = layer.querySelector('.wt-ba-new');
    var pos = 0;
    var raf = 0;
    var active = false;
    var heldAt = null;
    var heldInk = false;
    var comparing = false;
    var strokes = [];
    var noteLabel = layer.getAttribute('data-ba-label');
    var note = card && layer.getAttribute('data-ba-annotation');
    var turned = false;
    var turnTimer = 0;
    var saved = null;
    var peak = 0;
    var inked = false;

    var scroller = section.querySelector('.wt-phone-scroll');
    var screen = section.querySelector('.wt-phone-screen');
    var panX = 0;
    var panRaf = 0;
    var panScrollY = 0;
    if (note) card.classList.add('has-ba-note');
    if (cut) {
      ['--ba-x', '--ba-y', '--ba-w', '--ba-h'].forEach(function (v) {
        cut.style.setProperty(v, layer.style.getPropertyValue(v));
      });
    }

    function compare(on) {
      if (on === comparing) return;
      comparing = on;
      if (cut) cut.classList.toggle('wt-ba-cut', on);
      if (video && !cut && on) {
        video.setAttribute('data-ba-hold', '');
        video.pause();
        video.load();
      } else if (video && !cut) {
        video.removeAttribute('data-ba-hold');
        var r = video.getBoundingClientRect();
        if (r.height > 0 && r.bottom > 0 && r.top < window.innerHeight) {
          var played = video.play();
          if (played && played.catch) played.catch(function () {});
        }
      }

      if (on) strokes = Array.prototype.slice.call(section.querySelectorAll('.walkthrough-underline.revealed'));
      for (var i = 0; i < strokes.length; i++) {
        strokes[i].style.transition = on ? 'opacity 0.15s ease' : '';
        strokes[i].style.opacity = on ? '0' : '';
      }
      if (!on) strokes = [];
      debugLog('walkthrough-before-after', 'compare', stop, on);
    }

    function turn(on) {
      if (!note || on === turned) return;
      turned = on;
      clearTimeout(turnTimer);
      card.classList.add('is-ba-turning');
      turnTimer = setTimeout(function () {
        var label = card.querySelector('.walkthrough-annotation-label');
        var text = card.querySelector('.walkthrough-annotation-text');
        if (on && !saved && label && text) {
          saved = { label: label.innerHTML, text: text.innerHTML };
          label.textContent = noteLabel;
          text.textContent = note;
        } else if (!on && saved) {
          label.innerHTML = saved.label;
          text.innerHTML = saved.text;
          saved = null;
        }
        card.classList.toggle('is-ba-before', !!saved);
        card.classList.remove('is-ba-turning');
      }, TURN_MS);
    }

    function ink(on) {
      if (!marks || on === inked) return;
      inked = on;
      layer.classList.toggle('is-inked', on);
    }

    function paint(p) {
      pos = Math.max(0, Math.min(100, p));
      layer.style.setProperty('--ba-pos', pos.toFixed(2));
      if (cut) cut.style.setProperty('--ba-pos', pos.toFixed(2));
      if (grip) grip.setAttribute('aria-valuenow', String(Math.round(pos)));
      compare(pos > 0);
      if (pos >= TURN_ON) turn(true);
      else if (pos <= TURN_OFF) turn(false);
    }

    function steer(p) {
      peak = Math.max(peak, pos);
      if (p < peak - INK_BACK) ink(true);
      paint(p);
    }

    function cancel() {
      if (raf) cancelAnimationFrame(raf);
      raf = 0;
    }

    function touch() {
      layer.classList.add('is-touched');
    }

    function tween(to, ms, then) {
      var from = pos;
      var t0 = 0;
      function step(now) {
        if (!t0) t0 = now;
        var t = Math.min(1, (now - t0) / ms);
        paint(from + (to - from) * easeInOutCubic(t));
        if (t < 1) raf = requestAnimationFrame(step);
        else { raf = 0; if (then) then(); }
      }
      raf = requestAnimationFrame(step);
    }

    function panTo(x) {
      panX = x;
      if (section.walkthroughReaderPan) section.walkthroughReaderPan(x);
      else scroller.style.translate = x ? (-x).toFixed(2) + 'px 0' : '';
      window.dispatchEvent(new Event('scroll'));
    }
    function panOut() {
      if (panRaf) cancelAnimationFrame(panRaf);
      panRaf = 0;
      if (!panX) return;
      var from = panX;
      var t0 = 0;
      function step(now) {
        if (!t0) t0 = now;
        var t = Math.min(1, (now - t0) / PAN_OUT_MS);
        panTo(from * (1 - easeInOutCubic(t)));
        panRaf = t < 1 ? requestAnimationFrame(step) : 0;
      }
      panRaf = requestAnimationFrame(step);
    }

    window.addEventListener('scroll', function () {
      if (panX && !panRaf && Math.abs(window.scrollY - panScrollY) > 2) panOut();
    }, { passive: true });

    function panDrag(box, x0) {
      if (!scroller || !screen) return null;
      if (!section.walkthroughReaderPan && !section.classList.contains('is-synced')) return null;
      var sr = screen.getBoundingClientRect();
      var W = box.width;
      var P = sr.width;
      if (W <= P + 2) return null;
      var v0 = sr.left - box.left;
      var vLeft = Math.min(v0, 0);
      var vRight = Math.max(v0, W - P);
      var p0 = pos;
      var engine = v0 - panX;
      function view(p) {
        if (p >= p0) return p0 >= 100 ? v0 : v0 + (p - p0) / (100 - p0) * (vRight - v0);
        return vLeft + (v0 - vLeft) * p / p0;
      }
      function rule(p) { return sr.left - view(p) + p / 100 * W; }

      var half = grip.getBoundingClientRect().width / 2;
      var grab = Math.max(-half, Math.min(half, x0 - rule(p0)));
      panScrollY = window.scrollY;
      return function (x) {
        var aim = x - grab;
        var lo = 0, hi = 100;
        for (var n = 0; n < 24; n++) {
          var mid = (lo + hi) / 2;
          if (rule(mid) < aim) lo = mid; else hi = mid;
        }
        var p = (lo + hi) / 2;
        panTo(view(p) - engine);
        steer(p);
      };
    }

    var nth = scroller ? Array.prototype.indexOf.call(scroller.querySelectorAll('.wt-ba'), layer) : -1;
    function twin() {
      var lens = nth >= 0 && screen && screen.querySelector('.wt-lens.is-open');
      return (lens && lens.querySelectorAll('.wt-ba')[nth]) || null;
    }

    function seenWindow() {
      return (twin() || layer).querySelector('.wt-ba-window').getBoundingClientRect();
    }

    function onGrip(g, e) {
      var r = g.getBoundingClientRect();
      var area = getComputedStyle(g, '::before');
      var k = g.offsetWidth ? r.width / g.offsetWidth : 1;
      var dx = Math.max(0, -parseFloat(area.left) * k || 0);
      var dy = Math.max(0, -parseFloat(area.top) * k || 0);
      return e.clientX >= r.left - dx && e.clientX <= r.right + dx &&
        e.clientY >= r.top - dy && e.clientY <= r.bottom + dy;
    }

    function take(e) {
      cancel();
      touch();
      grip.setPointerCapture(e.pointerId);
      peak = pos;
      if (panRaf) { cancelAnimationFrame(panRaf); panRaf = 0; }
      var panned = twin() ? null : panDrag(seenWindow(), e.clientX);
      function move(ev) {
        if (!active) return;
        if (panned) { panned(ev.clientX); return; }
        var box = seenWindow();
        steer((ev.clientX - box.left) / box.width * 100);
      }
      function up() {
        ink(false);
        grip.removeEventListener('pointermove', move);
        grip.removeEventListener('pointerup', up);
        grip.removeEventListener('pointercancel', up);
      }
      grip.addEventListener('pointermove', move);
      grip.addEventListener('pointerup', up);
      grip.addEventListener('pointercancel', up);
    }

    function arrive() {
      active = true;
      layer.classList.add('is-active');
      cancel();
      paint(heldAt !== null ? heldAt : 0);
      if (heldInk) ink(true);
      debugLog('walkthrough-before-after', 'arrive', stop);
    }

    function leave() {
      active = false;
      layer.classList.remove('is-active');
      cancel();
      ink(false);
      if (scroller) panOut();
      tween(0, LEAVE_MS);
    }

    function sync() {
      var s = section.walkthroughStopState || {};
      var on = s.index === stop && s.phase === 'tour' && (!card || card.classList.contains('active'));
      if (on && !active) arrive();
      else if (!on && active) leave();
    }
    section.addEventListener('walkthrough:stop', sync);
    if (card) new MutationObserver(sync).observe(card, { attributes: true, attributeFilter: ['class'] });

    if (grip) {

      grip.addEventListener('pointerdown', function (e) {
        if (active && !twin()) take(e);
      });

      section.addEventListener('pointerdown', function (e) {
        var t = active && twin();
        if (!t || !onGrip(t.querySelector('.wt-ba-grip'), e)) return;
        e.preventDefault();
        take(e);
      }, true);
      grip.addEventListener('keydown', function (e) {
        if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return;
        e.preventDefault();
        e.stopPropagation();
        cancel();
        touch();
        peak = pos;
        steer(pos + (e.key === 'ArrowRight' ? KEY_STEP : -KEY_STEP));
      });
      grip.addEventListener('keyup', function (e) {
        if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') ink(false);
      });
    }

    layer.walkthroughBeforeAfterHold = function (p, withInk) {
      heldAt = p;
      heldInk = !!withInk;
      if (active) { cancel(); paint(p); ink(heldInk); }
    };
  }

  function init() {
    var layers = document.querySelectorAll('.wt-ba');
    for (var i = 0; i < layers.length; i++) bind(layers[i]);
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})();
