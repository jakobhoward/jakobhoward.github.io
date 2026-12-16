

(function () {
  'use strict';

  if (!('IntersectionObserver' in window)) return;

  var BAND = '-30% 0px -40% 0px';
  var MID = 0.45;

  function start(panel) {
    var units = Array.prototype.filter.call(panel.querySelectorAll('.pnl-state, .pnl-part'), function (u) {
      return u.querySelector(':scope > .pnl-why');
    });
    if (!units.length) return;
    var live = [];

    function pick() {
      if (panel.hasAttribute('data-pnl-focus-held')) return;
      var mid = window.innerHeight * MID;
      var best = null;
      var gap = Infinity;
      live.forEach(function (u) {
        var r = u.getBoundingClientRect();
        var d = Math.abs((r.top + r.bottom) / 2 - mid);
        if (d < gap) { gap = d; best = u; }
      });
      units.forEach(function (u) { u.classList.toggle('is-on', u === best); });
    }

    var io = new IntersectionObserver(function (entries) {
      entries.forEach(function (e) {
        var i = live.indexOf(e.target);
        if (e.isIntersecting && i < 0) live.push(e.target);
        if (!e.isIntersecting && i >= 0) live.splice(i, 1);
      });
      pick();
    }, { rootMargin: BAND });

    var queued = false;
    window.addEventListener('scroll', function () {
      if (queued || !live.length) return;
      queued = true;
      requestAnimationFrame(function () { queued = false; pick(); });
    }, { passive: true });

    panel.addEventListener('pnl-focus:release', pick);
    panel.classList.add('pnl--focus');
    units.forEach(function (u) { io.observe(u); });
  }

  Array.prototype.forEach.call(document.querySelectorAll('[data-pnl-focus]'), start);
})();
