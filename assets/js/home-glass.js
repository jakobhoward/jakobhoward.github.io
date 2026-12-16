

(function () {
  'use strict';

  var hero = document.querySelector('.home-hero[data-glass]');
  var LG = window.LiquidGlass;
  if (!hero || !LG || !LG.supported()) return;
  var util = LG.util;

  var GLASS = {
    lens: { lens: 1.4, frost: 0.8, disp: 0.14, mag: 0.06, dim: 0.38, tintAmt: 0.08, rim: 0.6, shadow: 0.32, body: 0, caustic: 0.3, edge: 0.45, glint: 0.3, bevel: 9, corners: true, under: true, scrollRedraw: false }
  };
  var recipe = GLASS[hero.getAttribute('data-glass')] || GLASS.lens;
  var lightName = hero.getAttribute('data-light');

  var bubbles = Array.prototype.slice.call(hero.querySelectorAll('.home-hero-typing, .home-hero-title, .home-hero-role'));
  var wide = window.matchMedia('(min-width: 1101px), (min-width: 769px) and (orientation: landscape)');
  var glass = null, layer = null, token = 0;

  function layers(v) {
    var out = [], depth = 0, from = 0;
    for (var i = 0; i < v.length; i++) {
      var c = v.charAt(i);
      if (c === '(') depth++;
      else if (c === ')') depth--;
      else if (c === ',' && !depth) { out.push(v.slice(from, i).trim()); from = i + 1; }
    }
    out.push(v.slice(from).trim());
    return out;
  }
  function last(v) { var l = layers(v); return l[l.length - 1]; }

  function backdrop() {
    var el = document.createElement('div');
    el.className = 'home-glass-layer';
    util.copyComputed(el, hero, util.BACKGROUND);
    ['backgroundImage', 'backgroundSize', 'backgroundPosition', 'backgroundRepeat', 'backgroundOrigin', 'backgroundClip', 'backgroundBlendMode']
      .forEach(function (k) { el.style[k] = last(el.style[k]); });
    el.style.backgroundColor = 'transparent';
    return el;
  }

  function decodeAll(urls) {
    return Promise.all(urls.map(function (u) {
      var im = new Image();
      im.src = u;
      return im.decode ? im.decode().catch(function () {}) : Promise.resolve();
    }));
  }
  function urlsOf(el) {
    var out = [], re = /url\(\s*(['"]?)(.*?)\1\s*\)/g, m;
    while ((m = re.exec(el.style.backgroundImage))) out.push(m[2]);
    return out;
  }

  function running(el) { return el.getAnimations().some(function (a) { return a.playState === 'running'; }); }

  function active() { return bubbles.some(running); }

  var title = hero.querySelector('.home-hero-title');
  function progress() {
    var top = title.getBoundingClientRect().top - hero.getBoundingClientRect().top;
    return top > 0 ? Math.min(1, window.scrollY / top) : 1;
  }
  function light() {
    var named = LG.light && LG.light.named[lightName];
    return named ? LG.light(Object.assign({ progress: progress }, named)) : null;
  }

  function mount() {
    if (glass || !wide.matches) return;
    var my = ++token;
    var bg = backdrop();
    decodeAll(urlsOf(bg)).then(function () {
      if (my !== token || glass || !wide.matches) return;
      layer = bg;
      hero.classList.add('glass-on');
      glass = LG.panes({
        parent: hero,
        layer: layer,
        panes: function () { return bubbles; },
        recipe: recipe,
        active: active,
        light: light(),
        className: 'home-glass',
        onLive: function () { hero.classList.add('is-glass'); },
        onDemote: unmount
      });
      if (!glass.canvas) glass = null;
    });
  }
  function unmount() {
    token++;
    var g = glass;
    glass = layer = null;
    if (g) g.destroy();
    hero.classList.remove('is-glass', 'glass-on');
  }

  wide.addEventListener('change', function () { if (wide.matches) mount(); else unmount(); });
  mount();
})();
