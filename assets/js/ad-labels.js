

(function () {
  'use strict';

  var shared = window.AdUnits;
  if (!shared) return;
  var sets = Array.prototype.slice.call(shared.section.querySelectorAll('.adl-set--labeled'));

  var boxed = Array.prototype.slice.call(shared.section.querySelectorAll('.adu--boxed'));
  var arrivals = sets.concat(boxed);
  if (!arrivals.length) return;

  if (window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;

  function open(set) { set.classList.add('is-open'); }

  function shut(set) {
    var slabs = Array.prototype.filter.call(set.querySelectorAll(':scope > .adu > *'), function (part) {
      return part.offsetParent && getComputedStyle(part).position !== 'absolute';
    });
    var opens = getComputedStyle(set).getPropertyValue('--adl-seams').trim() === '1';
    if (!opens || !slabs.length) {
      slabs.forEach(function (part) { part.style.removeProperty('--adl-shift'); });
      return;
    }
    slabs.sort(function (a, b) { return a.offsetTop - b.offsetTop; });

    var seams = slabs.map(function (part, i) {
      var gap = i ? part.offsetTop - (slabs[i - 1].offsetTop + slabs[i - 1].offsetHeight) : 0;
      return gap < 4 ? 0 : gap;
    });
    var last = slabs[slabs.length - 1];
    var card = last.offsetTop + last.offsetHeight - slabs[0].offsetTop - seams.reduce(function (a, b) { return a + b; }, 0);
    var shift = Math.round((set.offsetHeight - card) / 2 - slabs[0].offsetTop);
    slabs.forEach(function (part, i) {
      shift -= seams[i];
      part.style.setProperty('--adl-shift', shift + 'px');
    });
  }
  function shutAll() { sets.forEach(shut); }
  shutAll();
  shared.onViewportChange(shutAll);
  window.addEventListener('load', shutAll);
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(shutAll);

  if (!shared.hasIO) { arrivals.forEach(open); return; }
  var steps = [];
  for (var i = 0; i <= 20; i++) steps.push(i / 20);
  var io = new IntersectionObserver(function (entries) {
    entries.forEach(function (e) {
      var need = Math.min(0.3 * e.boundingClientRect.height, 0.4 * window.innerHeight);
      if (e.intersectionRect.height >= need) open(e.target);
      else if (!e.isIntersecting) {
        e.target.classList.remove('is-open');

        if (sets.indexOf(e.target) >= 0) shut(e.target);
      }
    });
  }, { threshold: steps });
  arrivals.forEach(function (ad) { io.observe(ad); });

  document.addEventListener('motion:replay', function () {
    arrivals.forEach(function (ad) {
      ad.classList.remove('is-open');
      io.unobserve(ad);
      io.observe(ad);
    });
  });
})();
