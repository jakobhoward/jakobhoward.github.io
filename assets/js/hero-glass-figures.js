

(function () {
  'use strict';

  var tag = document.currentScript;
  var LG = window.LiquidGlass;
  var firstPaint = 'hero-aurora-first-paint';
  function useDefault() { document.documentElement.classList.remove(firstPaint); }
  if (!tag || !LG || !LG.glyphs || !LG.supported()) { useDefault(); return; }
  var hero = document.querySelector('.hero-scrolly');
  var floor = hero && hero.querySelector('.hero-metrics-floor');
  var grid = floor && floor.querySelector('.metrics-grid');
  var photo = hero && hero.querySelector('.scrolly-bg');
  var img = photo && photo.querySelector('img');
  var overlay = hero && hero.querySelector('[data-scene="1"] .scrolly-overlay');

  if (!grid || !img || hero.querySelector('.scrolly-bg-video') || hero.hasAttribute('data-hero-handoff')) { useDefault(); return; }

  function nums(name, n) {
    var v = (tag.getAttribute(name) || '').split(',').map(Number);
    return v.length === n && v.every(isFinite) ? v : null;
  }

  var LAMP = [0.9, 0.95, 1];

  function picture(win) {
    return { window: win, throw: [-0.58, -0.32, 0.52, 0.52], floor: 0.76, white: 0.95, black: 0.05, sat: 2.2, grade: [0.94, 1, 0.88], hot: 0.04, solid: true, drift: 1, soft: true };
  }

  var LOOKS = {
    aurora: function () {
      var lamp = nums('data-lamp', 2), win = nums('data-window', 4);
      return lamp && win && { lamp: lamp, lightColor: LAMP, lens: 5, disp: 0.05, rim: 0, spec: 0, shade: 0, sheen: 0, shadow: 0.5, pad: 64, gold: { front: 0.2 },
        picture: picture(win),
        cast: { shadow: 0, pool: 0.5, reach: 0.3, gain: 0, glint: 0.9, spread: 0.1 } };
    }
  };
  var look = LOOKS[tag.getAttribute('data-glass')];
  var recipe = look && look();
  if (!recipe) { useDefault(); return; }

  var wide = window.matchMedia('(min-width: 769px) and (pointer: fine)');
  var WS = window.WalkthroughShared;
  var glass = null;
  var settled = false, pullBy = 0;

  function scrubbed() {
    return getComputedStyle(hero).getPropertyValue('--hero-entrance').trim() === 'scrubbed';
  }
  function values() {
    return Array.prototype.slice.call(grid.querySelectorAll('.metric-value'));
  }
  function ramp(a, b) {
    var o = overlay ? parseFloat(overlay.style.opacity) || 0 : 0;
    var t = Math.max(0, Math.min(1, (o - a) / (b - a)));
    return t * t * (3 - 2 * t);
  }

  function power() { return 1 - ramp(0.52, 0.94); }

  function gilt() { return ramp(0.94, 1); }

  function glint() { return Math.max(0, Math.min(1, (window.scrollY - hero.offsetTop) / window.innerHeight / 1.2 - 0.42)); }

  function mount() {
    if (glass || !wide.matches || !grid.isConnected) return;
    if (!scrubbed()) { useDefault(); return; }
    document.documentElement.classList.add(firstPaint);

    var pad = [24, Math.max(recipe.pad, Math.ceil(grid.offsetHeight * 0.14) + 24)];
    glass = LG.glyphs({
      wrap: grid,
      pad: pad,
      glyphs: values,
      image: img,
      photoIn: photo,
      recipe: recipe,
      power: power,
      gold: gilt,
      glint: glint,
      className: 'hero-glass-figures',
      onLive: function () { floor.classList.add('is-glass'); },
      onDemote: function () { unmount(); useDefault(); }
    });
    if (!glass.canvas) { glass = null; useDefault(); return; }

    if (settled) glass.focus(1);
    else pullBy = setTimeout(function () { if (glass) glass.focus(900); }, 2400);
  }
  function unmount() {
    clearTimeout(pullBy);
    if (glass) glass.destroy();
    glass = null;
    floor.classList.remove('is-glass');
  }
  function remount() { unmount(); mount(); }

  function start() {
    var ready = document.fonts && document.fonts.ready ? document.fonts.ready : Promise.resolve();
    ready.then(mount, mount);
    if (WS && WS.viewport) WS.viewport.onChange(remount);
    else window.addEventListener('resize', remount);
    wide.addEventListener('change', remount);
    document.addEventListener('hero-odometer:settled', function () {
      settled = true;
      clearTimeout(pullBy);
      if (!glass) return;
      glass.focus(900);
    });

    document.addEventListener('motion:replay', function () { settled = false; if (glass) glass.defocus(); });
  }
  if (document.readyState === 'complete') start();
  else document.addEventListener('DOMContentLoaded', start);
})();
