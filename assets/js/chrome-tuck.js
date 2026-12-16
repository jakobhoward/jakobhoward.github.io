

(function () {
  'use strict';
  var header = document.querySelector('.site-header');
  if (!header || !window.matchMedia) return;
  var mq = window.matchMedia('(orientation: landscape) and (max-height: 500px)');
  var root = document.documentElement;
  var TOP_ZONE = 120;
  var TRAVEL = 24;
  var lastY = window.scrollY;
  var run = 0;
  var queued = false;

  function set(on) { root.classList.toggle('chrome-tucked', on); }

  function held() {
    return window.scrollY < TOP_ZONE ||
      header.querySelector('[aria-expanded="true"]') ||
      header.contains(document.activeElement);
  }

  function update() {
    queued = false;
    var y = window.scrollY;
    var d = y - lastY;
    lastY = y;
    if (!mq.matches || held()) { set(false); run = 0; return; }
    run = (d > 0) === (run > 0) ? run + d : d;
    if (run > TRAVEL) set(true);
    else if (run < -TRAVEL) set(false);
  }

  window.addEventListener('scroll', function () {
    if (queued) return;
    queued = true;
    requestAnimationFrame(update);
  }, { passive: true });
  if (mq.addEventListener) mq.addEventListener('change', update);
  header.addEventListener('focusin', function () { set(false); });
})();
