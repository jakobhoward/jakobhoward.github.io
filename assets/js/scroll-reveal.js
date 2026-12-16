

(function () {
  if (!('IntersectionObserver' in window)) return;
  document.documentElement.classList.add('js-reveal');

  var DURATION = 600;
  var STAGGER = 70;

  var items = Array.prototype.map.call(
    document.querySelectorAll('[data-reveal], [data-reveal-stagger]'),
    function (el) {
      var attr = el.hasAttribute('data-reveal-stagger') ? 'data-reveal-stagger' : 'data-reveal';
      return { el: el, attr: attr, value: el.getAttribute(attr), timer: null };
    });

  function index(item) {
    if (item.attr !== 'data-reveal-stagger') return;
    Array.prototype.forEach.call(item.el.children, function (child, i) {
      child.style.setProperty('--reveal-i', i);
    });
  }

  function settle(item) {
    var isStagger = item.attr === 'data-reveal-stagger';
    var wait = DURATION + 100 + (isStagger ? STAGGER * item.el.children.length : 0);
    item.timer = setTimeout(function () {
      item.timer = null;
      item.el.removeAttribute('data-reveal');
      item.el.removeAttribute('data-reveal-stagger');
      Array.prototype.forEach.call(item.el.children, function (child) {
        child.style.removeProperty('--reveal-i');
      });
    }, wait);
  }

  var byEl = new Map();
  var observer = new IntersectionObserver(function (entries) {
    entries.forEach(function (entry) {
      if (entry.isIntersecting) {
        entry.target.classList.add('is-visible');
        observer.unobserve(entry.target);
        settle(byEl.get(entry.target));
      }
    });
  }, { threshold: 0.1, rootMargin: '0px 0px -40px 0px' });

  items.forEach(function (item) {
    byEl.set(item.el, item);
    index(item);
    observer.observe(item.el);
  });

  document.addEventListener('motion:replay', function () {
    items.forEach(function (item) {
      clearTimeout(item.timer);
      item.timer = null;
      item.el.classList.remove('is-visible');
      item.el.setAttribute(item.attr, item.value);
      index(item);
      observer.observe(item.el);
    });
  });
})();
