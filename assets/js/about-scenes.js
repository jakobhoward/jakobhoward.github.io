

(function () {
  'use strict';

  var stage = document.querySelector('.about-intro--photo');
  var section = stage && stage.parentElement;
  var scenes = Array.prototype.slice.call(document.querySelectorAll('[data-about-scene]'));
  if (!stage || scenes.length < 2) return;
  if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;

  var ARRIVE = [0.1, 0.5];
  var LEAVE = [0.05, 0.45];
  var last = scenes.length - 1;
  var queued = false;

  function smooth(t) {
    t = Math.min(1, Math.max(0, t));
    return t * t * (3 - 2 * t);
  }

  function ease(d, span) {
    return smooth((d - span[0]) / (span[1] - span[0]));
  }

  function publish(el, name, value) {
    if (value > 0) el.style.setProperty(name, value.toFixed(4));
    else el.style.removeProperty(name);
  }

  function layout() {
    var h = stage.offsetHeight;
    var stuck = parseFloat(getComputedStyle(stage).top) || 0;
    var top = Math.min(stuck, section.getBoundingClientRect().bottom - h);
    var column = scenes[0].offsetParent.getBoundingClientRect().top;
    return {
      stuck: stuck,
      box: { top: top, bottom: top + h, height: h },
      rows: scenes.map(function (scene) {
        var t = column + scene.offsetTop;
        return { top: t, bottom: t + scene.offsetHeight };
      })
    };
  }

  function paint() {
    queued = false;
    var at = layout(), box = at.box, rows = at.rows;
    rows.forEach(function (r, i) {
      var arrive = i === 0 ? 0 : ease((r.top - box.top) / box.height, ARRIVE);
      var leave = i === last ? 0 : ease((box.bottom - r.bottom) / box.height, LEAVE);
      publish(scenes[i], '--scene-arrive', arrive);
      publish(scenes[i], '--scene-leave', leave);
      scenes[i].classList.toggle('is-moving', arrive > 0 || leave > 0);
    });
    var run = rows[last].top - rows[0].top;
    publish(stage, '--about-hold', run > 0 ? smooth((box.top - rows[0].top) / run) : 0);
  }

  function queue() {
    if (queued) return;
    queued = true;
    window.requestAnimationFrame(paint);
  }

  window.addEventListener('scroll', queue, { passive: true });
  window.addEventListener('resize', queue);
  document.addEventListener('about:layout-change', queue);

  var QUIET_MS = 150;
  var settle = 0;
  scenes.forEach(function (scene, i) {
    scene.addEventListener('focusin', function (e) {
      var at0 = layout();
      var r = e.target.getBoundingClientRect();
      if (r.top >= at0.stuck && r.bottom <= window.innerHeight) return;
      if (at0.rows[i].bottom - at0.rows[i].top > at0.box.height + 1) return;
      function rest() {
        window.removeEventListener('scroll', wait);
        var at = layout();
        var off = at.rows[i].top - at.stuck;
        if (Math.abs(off) > 1) window.scrollTo({ top: window.scrollY + off, behavior: 'instant' });
      }
      function wait() {
        window.clearTimeout(settle);
        settle = window.setTimeout(rest, QUIET_MS);
      }
      window.addEventListener('scroll', wait, { passive: true });
      wait();
    });
  });

  paint();
}());
