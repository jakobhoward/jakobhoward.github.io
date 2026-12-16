

(function () {
  'use strict';

  var story = document.querySelector('.craft-story');
  if (!story) return;
  var steps = Array.prototype.slice.call(story.querySelectorAll('.craft-step'));

  var shots = steps.map(function (s) { return s.querySelector('.craft-shot'); });
  var units = steps.map(function (s) { return s.querySelector('.adu'); });

  function see(step) {
    var i = steps.indexOf(step);
    step.classList.add('is-seen');
    if (shots[i]) shots[i].classList.add('is-seen');
    if (units[i]) units[i].classList.add('is-inked');
  }

  if (!('IntersectionObserver' in window)) {
    steps.forEach(see);
    return;
  }

  var words = steps.map(function (s) { return s.querySelector('.craft-step-words'); });
  var stepOf = function (el) { return steps[words.indexOf(el)]; };

  var seen = new IntersectionObserver(function (entries) {
    entries.forEach(function (e) {
      if (!e.isIntersecting) return;
      see(stepOf(e.target));
      seen.unobserve(e.target);
    });
  }, { rootMargin: '0px 0px -12% 0px' });
  words.forEach(function (w) { seen.observe(w); });

  var stage = null;
  var activeIndex = Math.max(0, steps.findIndex(function (s) { return s.classList.contains('is-active'); }));
  var glass = (story.getAttribute('data-glass') || '').split('-');
  var scrubbed = glass[1] === 'scrub';

  var active = new IntersectionObserver(function (entries) {
    entries.forEach(function (e) {
      if (!e.isIntersecting) return;
      var now = stepOf(e.target);
      var i = steps.indexOf(now);
      var dir = i > activeIndex ? 1 : -1;
      activeIndex = i;
      steps.forEach(function (s) { s.classList.toggle('is-active', s === now); });
      if (stage && !scrubbed) stage.show(i, dir);
    });
  }, { rootMargin: '-45% 0px -45% 0px' });
  words.forEach(function (w) { active.observe(w); });

  if (!glass[0] || !window.LiquidGlass || !window.LiquidGlass.supported()) return;

  var wide = window.matchMedia('(min-width: 1025px)');
  var holder = null, scrubLoop = 0;

  function mount() {
    if (stage || !wide.matches || shots.some(function (s) { return !s; })) return;
    holder = document.createElement('li');
    holder.className = 'craft-stage';
    holder.setAttribute('role', 'none');
    story.appendChild(holder);

    shots.forEach(function (s) {
      Array.prototype.forEach.call(s.querySelectorAll('img[loading="lazy"]'), function (img) { img.loading = 'eager'; });
    });

    var standIn = document.createElement('div');
    standIn.className = 'craft-stage-standin';
    standIn.setAttribute('aria-hidden', 'true');
    standIn.inert = true;
    standIn.appendChild(shots[activeIndex].cloneNode(true));
    holder.appendChild(standIn);
    var st = window.LiquidGlass.stage({
      parent: holder,
      items: shots,
      className: 'craft-stage-canvas',
      effect: glass[0],
      duration: 720,
      shown: activeIndex,
      onLive: function () {
        if (standIn.parentNode) standIn.parentNode.removeChild(standIn);
        story.classList.add('is-glass');
      },
      onDemote: unmount
    });
    if (!st.canvas) return;
    stage = st;
    if (scrubbed) { window.addEventListener('scroll', onScroll, { passive: true }); onScroll(); }
  }

  function unmount() {
    if (stage) stage.destroy();
    stage = null;
    story.classList.remove('is-glass');
    window.removeEventListener('scroll', onScroll);
    if (holder && holder.parentNode) holder.parentNode.removeChild(holder);
    holder = null;
  }

  function onScroll() {
    if (scrubLoop) return;
    scrubLoop = requestAnimationFrame(function () {
      scrubLoop = 0;
      if (!stage) return;
      var mid = window.innerHeight / 2;
      var band = window.innerHeight * 0.32;
      for (var k = 0; k < words.length - 1; k++) {
        var top = words[k + 1].getBoundingClientRect().top;
        var t = (mid + band / 2 - top) / band;
        if (t <= 0) { stage.settle(k); return; }
        if (t < 1) { stage.scrub(k, k + 1, t, 1); return; }
      }
      stage.settle(words.length - 1);
    });
  }

  wide.addEventListener('change', function () { if (wide.matches) mount(); else unmount(); });
  mount();
})();
