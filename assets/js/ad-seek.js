

(function () {
  'use strict';

  var shared = window.AdUnits;
  if (!shared || shared.reduce) return;
  var STEP = 2;

  function fmt(t) {
    t = Math.max(0, Math.round(t));
    return Math.floor(t / 60) + ':' + ('0' + (t % 60)).slice(-2);
  }

  shared.section.querySelectorAll('.adu-media').forEach(function (media) {
    var v = media.querySelector('video.adu-video');
    if (!v) return;
    var bar = document.createElement('div');
    bar.className = 'adu-seek';
    bar.tabIndex = 0;
    bar.setAttribute('role', 'slider');
    bar.setAttribute('aria-label', 'Seek');
    bar.innerHTML = '<span class="adu-seek-fill"></span>';
    media.appendChild(bar);
    var fill = bar.firstChild;
    var frame = 0;

    function paint() {
      var d = v.duration || 0;
      fill.style.transform = 'scaleX(' + (d ? v.currentTime / d : 0) + ')';
      bar.setAttribute('aria-valuemax', Math.round(d));
      bar.setAttribute('aria-valuenow', Math.round(v.currentTime));
      bar.setAttribute('aria-valuetext', fmt(v.currentTime) + ' of ' + fmt(d));
    }
    function tick() { paint(); frame = v.paused ? 0 : requestAnimationFrame(tick); }
    v.addEventListener('play', function () { if (!frame) frame = requestAnimationFrame(tick); });
    ['pause', 'seeked', 'loadedmetadata'].forEach(function (ev) { v.addEventListener(ev, paint); });

    function seekTo(t) {
      var d = v.duration;
      if (!d) return;
      v.currentTime = Math.min(Math.max(t, 0), d - 0.05);
      paint();
    }
    function seekAt(e) {
      var r = bar.getBoundingClientRect();
      seekTo((e.clientX - r.left) / r.width * v.duration);
    }

    bar.addEventListener('pointerdown', function (e) {
      if (e.button) return;
      bar.setPointerCapture(e.pointerId);
      bar.classList.add('is-dragging');
      seekAt(e);
    });
    bar.addEventListener('pointermove', function (e) {
      if (bar.hasPointerCapture(e.pointerId)) seekAt(e);
    });
    function end(e) {
      if (bar.hasPointerCapture(e.pointerId)) bar.releasePointerCapture(e.pointerId);
      bar.classList.remove('is-dragging');
    }
    bar.addEventListener('pointerup', end);
    bar.addEventListener('pointercancel', end);
    bar.addEventListener('keydown', function (e) {
      var to = { ArrowLeft: -STEP, ArrowRight: STEP }[e.key];
      if (to) seekTo(v.currentTime + to);
      else if (e.key === 'Home') seekTo(0);
      else if (e.key === 'End') seekTo(v.duration);
      else return;
      e.preventDefault();
    });
    paint();
  });
})();
