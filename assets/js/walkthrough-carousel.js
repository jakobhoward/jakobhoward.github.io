

(function () {
  'use strict';
  var DWELL_MS = 4500;
  var SWIPE_FRAC = 0.12;
  var SWIPE_MIN_PX = 24;
  var WHEEL_STEP_PX = 40;
  var WHEEL_QUIET_MS = 200;
  var WHEEL_AGAIN_PX = 6;
  var WHEEL_FELL = 0.5;
  var WHEEL_GAP_MS = 350;
  var WHEEL_AVG = 0.4;

  var VISIBLE = 0.3;
  var debugLog = window.WalkthroughShared.debugLog;
  var reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  var steppers = new WeakMap();
  var train = null;

  function bind(root) {
    var block = root.parentNode;
    var strip = root.querySelector('.igg-carousel-strip');
    var fade = root.classList.contains('igg-carousel--fade');
    var frames = strip.children;
    var count = Number(root.getAttribute('data-slides')) || (fade ? frames.length : frames.length - 1);
    var states = block.querySelectorAll('.igg-carousel-state img');
    var navs = block.querySelectorAll('.igg-carousel-nav');
    var dwell = Number(root.getAttribute('data-carousel-dwell')) || DWELL_MS;
    var autoplay = root.getAttribute('data-autoplay') !== 'off';
    var swipe = root.getAttribute('data-swipe') !== 'off';
    var index = 0;
    var timer = 0;
    var visible = false;
    var held = false;
    var gone = true;
    var parked = false;

    function current() { return ((index % count) + count) % count; }

    function paint(animate) {
      root.classList.toggle('is-moving', !!animate && !reduced);
      if (fade) {
        for (var f = 0; f < frames.length; f++) frames[f].classList.toggle('is-current', f === current());
      } else {
        root.style.setProperty('--car-i', index);
      }
      var k = current();
      for (var s = 0; s < states.length; s++) states[s].style.transform = 'translateY(' + (-100 * k / count) + '%)';
      for (var b = 0; b < navs.length; b++) {
        if (navs[b].hasAttribute('data-hide-on-first')) navs[b].hidden = k === 0;
        if (navs[b].hasAttribute('data-hide-on-last')) navs[b].hidden = k === count - 1;
        if (navs[b].hasAttribute('data-goto')) navs[b].setAttribute('aria-pressed', String(Number(navs[b].getAttribute('data-goto')) === k));
      }
    }

    function settle(i) {
      index = i;
      paint(false);
      void strip.offsetWidth;
    }

    function go(delta) {
      if (!fade) {
        if (index >= count) settle(index - count);
        if (delta < 0 && index === 0) settle(count);
      }
      index = fade ? (index + delta + count) % count : index + delta;
      paint(true);
      debugLog('walkthrough-carousel', 'slide', current() + 1, 'of', count);
    }

    strip.addEventListener('transitionend', function (e) {
      if (e.target !== strip || fade || index < count) return;
      settle(0);
    });

    function stop() { if (timer) { clearInterval(timer); timer = 0; } }
    function run() {
      var go_ = autoplay && visible && !held && !parked && !document.hidden && !reduced;
      if (go_ && !timer) timer = setInterval(function () { go(1); }, dwell);
      if (!go_) stop();
    }
    function byHand(delta) { touched(); held = false; parked = false; gone = false; stop(); go(delta); run(); }

    var hint = null, handled = false;
    if (swipe && root.hasAttribute('data-swipe-hint')) {
      var at = (root.getAttribute('data-swipe-hint') || '').split(',').map(Number);
      if (!(at.length === 2 && at.every(isFinite))) {
        var px = function (v) { return Number(root.style.getPropertyValue('--car-' + v)) || 0; };
        at = [px('x') + px('w') / 2, px('y') + px('h') - 60];
      }
      hint = document.createElement('span');
      hint.className = 'igg-carousel-hint';
      hint.setAttribute('aria-hidden', 'true');
      hint.style.setProperty('--hint-x', at[0]);
      hint.style.setProperty('--hint-y', at[1]);
      hint.innerHTML = '<svg viewBox="0 0 24 24" focusable="false"><path d="M3 12h18M7.5 7.5 3 12l4.5 4.5M16.5 7.5 21 12l-4.5 4.5"/></svg>Swipe';
      block.appendChild(hint);
    }
    function touched() {
      if (handled) return;
      handled = true;
      root.classList.add('is-touched');
      showHint();
    }

    var focus = block.closest('[data-focus]');
    var section = root.closest('.campaign-walkthrough-section');
    var name = focus && focus.getAttribute('data-focus');
    var card = null;
    if (section && name) {
      var cards = section.querySelectorAll('.walkthrough-annotation');
      for (var c = 0; c < cards.length && !card; c++) {
        if ((cards[c].getAttribute('data-focus-ref') || cards[c].getAttribute('data-annotation')) === name) card = cards[c];
      }
    }
    var cardUp = false;
    function showHint() {
      if (hint) root.classList.toggle('is-hinting', !handled && (card ? cardUp : visible));
    }
    function park() {
      var up = !!card && card.classList.contains('active');
      if (up === cardUp) return;
      cardUp = up;
      showHint();
      var k = Number(root.getAttribute('data-stop-slide'));
      parked = up && root.hasAttribute('data-stop-slide') && k >= 0 && k < count;
      if (parked && !held) {
        gone = false;
        stop();
        var delta = k - current();
        if (delta) go(delta);
        debugLog('walkthrough-carousel', 'parked on slide', k + 1, 'for its stop');
      }
      run();
    }
    if (card) new MutationObserver(park).observe(card, { attributes: true, attributeFilter: ['class'] });

    root.walkthroughCarouselGoTo = function (k) {
      held = true;
      stop();
      var delta = (((k % count) + count) % count) - current();
      if (delta) go(delta);
    };

    for (var n = 0; n < navs.length; n++) {
      navs[n].addEventListener('click', function (e) {
        e.preventDefault();
        if (this.hasAttribute('data-goto')) {
          var delta = Number(this.getAttribute('data-goto')) - current();
          if (delta) byHand(delta);
        } else {
          byHand(Number(this.getAttribute('data-step')) < 0 ? -1 : 1);
        }
      });
    }

    var drag = null;
    root.addEventListener('pointerdown', function (e) {
      if (!swipe || e.pointerType === 'mouse' || e.button !== 0 || drag) return;
      drag = { id: e.pointerId, x: e.clientX, y: e.clientY, dx: 0, live: false,
        scale: root.getBoundingClientRect().width / (root.offsetWidth || 1) };
    });
    root.addEventListener('pointermove', function (e) {
      if (!drag || e.pointerId !== drag.id) return;
      var dx = e.clientX - drag.x;
      if (!drag.live) {
        if (Math.abs(dx) < 6) return;
        if (Math.abs(e.clientY - drag.y) > Math.abs(dx)) { drag = null; return; }
        drag.live = true;
        touched();
        stop();
        if (!fade && index >= count) settle(index - count);
        root.classList.add('is-dragging');
        try { root.setPointerCapture(e.pointerId); } catch (err) {   }
      }
      drag.dx = dx;
      if (!fade) root.style.setProperty('--car-drag', (dx / drag.scale) + 'px');
    });
    function release(e) {
      if (!drag || e.pointerId !== drag.id) return;
      var d = drag;
      drag = null;
      if (!d.live) return;
      root.classList.remove('is-dragging');
      root.style.removeProperty('--car-drag');
      var far = Math.abs(d.dx) > Math.max(SWIPE_MIN_PX, SWIPE_FRAC * root.getBoundingClientRect().width);
      if (far && e.type === 'pointerup') byHand(d.dx < 0 ? 1 : -1);
      else { paint(true); run(); }
    }
    root.addEventListener('pointerup', release);
    root.addEventListener('pointercancel', release);

    root.addEventListener('dragstart', function (e) { e.preventDefault(); });

    if (swipe) steppers.set(root, byHand);

    if (typeof IntersectionObserver === 'function') {
      new IntersectionObserver(function (entries) {
        var e = entries[entries.length - 1];
        var now = e.isIntersecting && e.intersectionRatio >= VISIBLE;
        if (!e.isIntersecting) gone = true;
        if (now && !visible && gone && !drag && !held && !parked) { stop(); settle(0); }
        if (now) gone = false;
        if (!now && (visible || !e.isIntersecting)) held = false;
        visible = now;
        showHint();
        run();
      }, { threshold: [0, VISIBLE] }).observe(root);
    }
    document.addEventListener('visibilitychange', run);
    root.classList.add('is-live');
    paint(false);
  }

  function nextSwipe(t, mag, dir, now) {
    var turn = dir && dir !== t.dir && mag >= WHEEL_AGAIN_PX;
    t.avg = t.avg ? t.avg + (mag - t.avg) * WHEEL_AVG : mag;
    var m = t.avg;
    if (!turn && !t.fell && m >= t.peak) { t.peak = t.low = m; return false; }
    var climb = turn || (t.fell && m - t.low >= WHEEL_AGAIN_PX && m >= 2 * t.low);
    if (!climb) {
      t.rising = false;
      if (m < t.low) t.low = m;
      if (t.low <= t.peak * WHEEL_FELL) t.fell = true;
      return false;
    }
    if (now - t.at < WHEEL_GAP_MS) return false;
    if (!t.rising) { t.rising = true; return false; }
    return true;
  }

  function onWheel(e) {
    if (e.ctrlKey) return;
    if (train && e.timeStamp - train.last > WHEEL_QUIET_MS) train = null;
    if (!train) {
      if (Math.abs(e.deltaX) <= Math.abs(e.deltaY)) return;
      var hit = document.elementFromPoint(e.clientX, e.clientY);
      var root = hit && hit.closest('.igg-carousel');
      if (!root || !steppers.has(root)) return;
      train = { root: root, sum: 0, done: false, last: 0, dir: 0, peak: 0, low: 0, fell: false, rising: false, at: 0, avg: 0 };
    }
    train.last = e.timeStamp;
    e.preventDefault();
    var unit = e.deltaMode === 1 ? 16 : e.deltaMode === 2 ? train.root.clientWidth : 1;
    var travel = e.deltaX * unit;
    var mag = Math.abs(travel);
    if (train.done) {
      if (!nextSwipe(train, mag, travel > 0 ? 1 : travel < 0 ? -1 : 0, e.timeStamp)) return;
      train.sum = 0;
      train.done = false;
    }
    train.sum += travel;
    if (Math.abs(train.sum) >= WHEEL_STEP_PX) {
      train.done = true;
      train.dir = train.sum > 0 ? 1 : -1;
      train.peak = train.low = mag;
      train.fell = false;
      train.rising = false;
      train.avg = mag;
      train.at = e.timeStamp;
      steppers.get(train.root)(train.dir);
    }
  }

  function init() {
    var roots = document.querySelectorAll('.igg-carousel');
    var swipes = false;
    for (var i = 0; i < roots.length; i++) { bind(roots[i]); swipes = swipes || steppers.has(roots[i]); }
    if (swipes) document.addEventListener('wheel', onWheel, { passive: false });
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})();
