

(function () {
  var reduce = window.matchMedia('(prefers-reduced-motion: reduce)');

  function arrow(id) {
    return '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><use href="#' + id + '"/></svg>';
  }

  document.querySelectorAll('.home-module-visual').forEach(function (visual) {
    var rail = visual.querySelector('.home-module-rail');
    if (!rail) return;
    var name = rail.getAttribute('aria-label') || 'Examples';

    function button(dir, label, icon) {
      var b = document.createElement('button');
      b.type = 'button';
      b.className = 'home-module-step home-module-step--' + (dir < 0 ? 'prev' : 'next');
      b.setAttribute('aria-label', name + ', ' + label);
      b.innerHTML = arrow(icon);
      b.addEventListener('click', function () {
        rail.scrollBy({ left: dir * rail.clientWidth * 0.8, behavior: reduce.matches ? 'instant' : 'smooth' });
      });
      visual.appendChild(b);
      return b;
    }
    var prev = button(-1, 'back', 'i-chevron-left');
    var next = button(1, 'forward', 'i-chevron-right');

    function sync() {
      var max = rail.scrollWidth - rail.clientWidth;
      var atStart = rail.scrollLeft <= 1;
      var atEnd = rail.scrollLeft >= max - 1;
      visual.classList.toggle('is-scrollable', max > 1);
      if (max > 1) rail.tabIndex = 0;
      else rail.removeAttribute('tabindex');
      visual.classList.toggle('at-start', atStart);
      visual.classList.toggle('at-end', atEnd);
      prev.disabled = atStart;
      next.disabled = atEnd;
    }
    rail.addEventListener('scroll', sync, { passive: true });
    window.addEventListener('resize', sync);
    sync();
  });
})();
