

(function () {
  'use strict';

  var intro = document.querySelector('.about-intro[data-glass]');
  var photo = intro && intro.querySelector('.about-intro--photo');
  var roles = intro && intro.querySelector('[data-roles]');
  if (!photo || !roles || !window.LiquidGlass || !window.LiquidGlass.supported()) return;

  var RECIPES = {
    clear: { lens: 1.1, frost: 0.8, disp: 0.14, mag: 0.03, dim: 0.82, tintAmt: 0.08, rim: 0.75, shadow: 0.32, body: 0, caustic: 0.3, edge: 0.55, glint: 0.45, light: -2.16 }
  };
  var recipe = RECIPES[intro.getAttribute('data-glass')] || RECIPES.clear;
  var ground = window.AboutGround || null;
  var lightName = intro.getAttribute('data-light');
  var wide = window.matchMedia('(min-width: 1101px), (min-width: 769px) and (orientation: landscape)');
  var glass = null;

  function panes() {
    pushIn();
    return Array.prototype.slice.call(roles.querySelectorAll('.about-roles-list li, .about-role-word, .about-role-flyer'));
  }

  function playing() {
    return roles.getAnimations({ subtree: true }).some(function (a) { return a.playState === 'running'; });
  }

  function progress() {
    var top = roles.getBoundingClientRect().top + window.scrollY - photo.getBoundingClientRect().top;
    return top > 0 ? Math.min(1, window.scrollY / (0.6 * top)) : 1;
  }
  function light() {
    var named = window.LiquidGlass.light && window.LiquidGlass.light.named[lightName];
    if (!named) return null;
    var o = { progress: progress }, k;
    for (k in named) o[k] = named[k];
    return window.LiquidGlass.light(o);
  }

  var BG = ['backgroundImage', 'backgroundSize', 'backgroundPosition', 'backgroundRepeat', 'backgroundColor', 'backgroundOrigin', 'backgroundClip'];
  var layer = null, veil = null, stage = null, sync = 0;
  function copyBackground() {
    if (!layer) return;
    var cs = getComputedStyle(photo);
    BG.forEach(function (k) { if (layer.style[k] !== cs[k]) layer.style[k] = cs[k]; });
    var shade = ground && ground.shade() || 'none';
    if (veil && veil.style.background !== shade) veil.style.background = shade;
  }

  function makeStage() {
    stage = document.createElement('div');
    stage.className = 'about-glass-stage';
    photo.insertAdjacentElement('afterend', stage);
    return stage;
  }
  function pushIn() {
    var hold = photo.style.getPropertyValue('--about-hold') || '0';
    if (stage && stage.style.getPropertyValue('--about-hold') !== hold) stage.style.setProperty('--about-hold', hold);
  }

  function mount() {
    if (glass || !wide.matches) return;
    layer = document.createElement('div');
    layer.className = 'about-glass-layer';
    var look = recipe;
    if (ground) {
      veil = layer.appendChild(document.createElement('div'));
      veil.style.cssText = 'width:100%;height:100%';
      look = { under: true };
      for (var k in recipe) look[k] = recipe[k];
    }
    copyBackground();
    sync = setInterval(copyBackground, 400);
    glass = window.LiquidGlass.panes({
      parent: ground ? makeStage() : photo,
      layer: layer,
      panes: panes,
      recipe: look,
      active: playing,
      light: light(),
      watch: intro,
      className: 'about-glass',
      onLive: function () { intro.classList.add('is-glass'); },
      onDemote: unmount
    });
  }
  function unmount() {
    clearInterval(sync);
    if (glass) glass.destroy();
    glass = null;
    layer = veil = null;
    if (stage) stage.remove();
    stage = null;
    intro.classList.remove('is-glass');
  }

  wide.addEventListener('change', function () { if (wide.matches) mount(); else unmount(); });

  document.addEventListener('about:ground-change', function () { copyBackground(); if (glass) glass.kick(); });
  mount();
})();
