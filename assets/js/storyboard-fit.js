

(function () {
  'use strict';
  var FLOOR = 0.72;
  var GAP = 8;
  if (!window.matchMedia) return;
  var mq = window.matchMedia('(orientation: landscape) and (max-height: 500px)');
  var stages = Array.prototype.slice.call(document.querySelectorAll('.plsb-stage'));
  if (!stages.length) return;
  var root = document.documentElement;

  function px(name) { return parseFloat(getComputedStyle(root).getPropertyValue(name)) || 0; }
  function screenH() {
    var sv = window.StableViewport;
    return (sv && sv.small && sv.small()) || window.innerHeight;
  }

  function fit() {
    var on = mq.matches;
    var band = screenH() - px('--hud-bar-height') - GAP;
    stages.forEach(function (stage) {
      stage.style.zoom = '';
      if (!on) { delete stage.dataset.fit; return; }
      var natural = stage.getBoundingClientRect().height;
      if (!natural) return;
      var z = Math.max(FLOOR, Math.min(1, band / natural));
      if (z < 1) {
        stage.style.zoom = z.toFixed(3);

        var zoomed = stage.getBoundingClientRect().height;
        if (zoomed > band && z > FLOOR) {
          z = Math.max(FLOOR, z * band / zoomed);
          stage.style.zoom = z.toFixed(3);
        }
      }
      stage.dataset.fit = z.toFixed(2);
    });
  }

  var queued = false;
  function schedule() {
    if (queued) return;
    queued = true;
    requestAnimationFrame(function () { queued = false; fit(); });
  }
  if (mq.addEventListener) mq.addEventListener('change', schedule);
  if (window.StableViewport && window.StableViewport.onChange) window.StableViewport.onChange(schedule);
  window.addEventListener('load', schedule);
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(schedule);
  schedule();
})();
