

(function () {
  'use strict';

  if (!('IntersectionObserver' in window)) return;
  if (window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;

  var figures = document.querySelectorAll('[data-xp-count]');
  if (!figures.length) return;

  var DURATION = 900;

  function parse(raw) {
    var m = String(raw).match(/^([^\d.-]*)([\d.,]+)(.*)$/);
    if (!m) return null;
    var value = parseFloat(m[2].replace(/,/g, ''));
    if (isNaN(value)) return null;
    return {
      prefix: m[1],
      value: value,
      decimals: (m[2].split('.')[1] || '').length,
      suffix: m[3]
    };
  }

  function format(parts, n) {
    var body = parts.decimals
      ? n.toFixed(parts.decimals)
      : String(Math.round(n)).replace(/\B(?=(\d{3})+(?!\d))/g, ',');
    return parts.prefix + body + parts.suffix;
  }

  function animate(el, parts) {
    var gen = runs.get(el);
    var start = null;
    function step(ts) {
      if (runs.get(el) !== gen) return;
      if (start === null) start = ts;
      var t = Math.min(1, (ts - start) / DURATION);

      el.textContent = format(parts, parts.value * (1 - Math.pow(1 - t, 3)));
      if (t < 1) requestAnimationFrame(step);
      else el.textContent = format(parts, parts.value);
    }
    requestAnimationFrame(step);
  }

  var observer = new IntersectionObserver(function (entries) {
    entries.forEach(function (entry) {
      if (!entry.isIntersecting) return;
      observer.unobserve(entry.target);
      animate(entry.target, parse(entry.target.getAttribute('data-xp-count')));
    });
  }, { threshold: 0.4 });

  var runs = new Map();
  function arm(el, parts) {
    runs.set(el, (runs.get(el) || 0) + 1);
    el.textContent = format(parts, 0);
    observer.observe(el);
  }

  var armable = [];
  Array.prototype.forEach.call(figures, function (el) {
    var parts = parse(el.getAttribute('data-xp-count'));
    if (!parts) return;
    armable.push({ el: el, parts: parts });

    if (el.getBoundingClientRect().top <= window.innerHeight) return;
    arm(el, parts);
  });

  document.addEventListener('motion:replay', function () {
    armable.forEach(function (f) { observer.unobserve(f.el); arm(f.el, f.parts); });
  });
}());
