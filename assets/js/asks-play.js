

(function () {
  'use strict';

  if (!document.documentElement.classList.contains('js-motion')) return;
  if (!('IntersectionObserver' in window)) return;

  var LEAD = 650;
  var BEAT = 1000;

  function start(asks) {
    var beats = Array.prototype.slice.call(asks.querySelectorAll('[data-ask]'));
    if (beats.length < 2) return;
    var n = beats.reduce(function (most, el) { return Math.max(most, Number(el.getAttribute('data-ask'))); }, 0);
    var timers = [], played = false, inView = false;

    function set(step) {
      var rest = step > n;
      asks.setAttribute('data-step', String(step));
      asks.classList.toggle('is-rest', rest);
      beats.forEach(function (el) {
        var k = Number(el.getAttribute('data-ask'));
        el.classList.toggle('is-shown', k <= step);
        el.classList.toggle('is-on', !rest && k === step);
        el.classList.toggle('is-past', !rest && k > 0 && k < step);
      });
    }

    function arm() {
      timers.forEach(clearTimeout);
      timers = [];
      played = false;
      asks.classList.add('is-armed');
      asks.classList.remove('is-rest');
      asks.removeAttribute('data-step');
      beats.forEach(function (el) { el.classList.remove('is-shown', 'is-on', 'is-past'); });
    }

    function play() {
      if (played) return;
      played = true;
      set(0);
      for (var k = 1; k <= n + 1; k++) timers.push(setTimeout(set, LEAD + (k - 1) * BEAT, k));
    }

    var steps = [];
    for (var t = 0; t <= 20; t++) steps.push(t / 20);
    var io = new IntersectionObserver(function (entries) {
      var e = entries[entries.length - 1];
      inView = e.isIntersecting && (e.intersectionRatio >= 0.3 || e.boundingClientRect.top <= window.innerHeight / 2);
      if (inView) play();
    }, { threshold: steps });

    arm();
    io.observe(asks);
    document.addEventListener('motion:replay', function () {
      arm();
      if (inView) play();
    });
  }

  Array.prototype.forEach.call(document.querySelectorAll('.asks--plays'), start);
})();
