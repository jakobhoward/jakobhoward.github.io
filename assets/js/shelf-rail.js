

(function() {
  'use strict';

  var reduce = window.matchMedia('(prefers-reduced-motion: reduce)');

  function arrow(dir, label) {
    var b = document.createElement('button');
    b.type = 'button';
    b.className = 'social-carousel-arrow';
    b.setAttribute('aria-label', label);

    b.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true"><use href="#i-chevron-' +
      (dir < 0 ? 'left' : 'right') + '"/></svg>';
    return b;
  }

  function setup(rail) {
    var cards = Array.from(rail.children);
    if (cards.length < 2) return;

    var nav = rail.nextElementSibling;
    if (!nav || !nav.classList.contains('ashelf-rail-nav')) return;
    var prev = arrow(-1, 'Previous cards');
    var next = arrow(1, 'Next cards');
    var dots = document.createElement('div');
    dots.className = 'ashelf-rail-dots';
    nav.appendChild(prev);
    nav.appendChild(dots);
    nav.appendChild(next);

    var per = 1, views = 1, pitch = 0;

    function measure() {
      pitch = cards[1].offsetLeft - cards[0].offsetLeft;
      per = Math.max(1, Math.round((rail.clientWidth + (pitch - cards[0].offsetWidth)) / pitch));
      var n = Math.ceil(cards.length / per);
      if (n !== views || dots.children.length !== n) {
        views = n;
        dots.textContent = '';
        for (var i = 0; i < n; i++) {
          var d = document.createElement('button');
          d.type = 'button';
          d.className = 'social-carousel-dot';
          d.setAttribute('aria-label', 'Posts ' + (i * per + 1) + ' to ' + Math.min(cards.length, (i + 1) * per));
          d.addEventListener('click', go.bind(null, i));
          dots.appendChild(d);
        }
      }
      nav.hidden = rail.scrollWidth <= rail.clientWidth + 1;
      sync();
    }

    function current() {
      var max = rail.scrollWidth - rail.clientWidth;
      if (rail.scrollLeft >= max - 1) return views - 1;
      return Math.max(0, Math.min(views - 1, Math.round(rail.scrollLeft / (per * pitch))));
    }

    function go(i) {
      var max = rail.scrollWidth - rail.clientWidth;
      var left = Math.max(0, Math.min(max, i * per * pitch));
      rail.scrollTo({ left: left, behavior: reduce.matches ? 'instant' : 'smooth' });
    }

    function sync() {
      var k = current();
      Array.prototype.forEach.call(dots.children, function(d, i) {
        if (i === k) d.setAttribute('aria-current', 'true');
        else d.removeAttribute('aria-current');
      });
      prev.setAttribute('aria-disabled', String(k === 0));
      next.setAttribute('aria-disabled', String(k === views - 1));
    }

    prev.addEventListener('click', function() { if (current() > 0) go(current() - 1); });
    next.addEventListener('click', function() { if (current() < views - 1) go(current() + 1); });
    var raf = 0;
    rail.addEventListener('scroll', function() {
      if (!raf) raf = requestAnimationFrame(function() { raf = 0; sync(); });
    }, { passive: true });
    window.addEventListener('resize', measure);
    measure();
  }

  document.addEventListener('DOMContentLoaded', function() {
    document.querySelectorAll('.ashelf-list--rail').forEach(setup);
  });
})();
