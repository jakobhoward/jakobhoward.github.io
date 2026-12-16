

(function () {
  'use strict';

  var LG = window.LiquidGlass;
  if (!LG || !LG.panes || !LG.look || !LG.supported()) return;
  var util = LG.util;
  var WS = window.WalkthroughShared;
  var reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  var wide = window.matchMedia('(min-width: 1024px) and (hover: hover) and (pointer: fine)');

  var TURN = 1.75;

  function recipe(card) {
    var r = LG.look('hairline', { under: true, scrollRedraw: false, lightFromBackdrop: true });
    if (!reduced) {
      var runway = card.closest('.plsb-runway') || card;
      r.scrollRedraw = true;
      r.lightTurn = function (s, from) {
        var vh = WS ? WS.stableViewportH() : window.innerHeight;
        var b = runway.getBoundingClientRect(), h = card.offsetHeight;
        var t = Math.min(1, Math.max(0, (vh - b.top - h) / Math.max(1, b.height + vh - h)));
        return (Math.cos(from) < 0 ? TURN : -TURN) * t;
      };
    }

    if (card.closest('.plsb-theme-paper')) LG.look.paper(r);
    return r;
  }

  var MEDIA = ['objectFit', 'objectPosition', 'transform', 'transformOrigin', 'opacity', 'filter', 'clipPath', 'mixBlendMode'];
  var GROUND = ['opacity', 'transform', 'transformOrigin', 'filter', 'clipPath', 'mixBlendMode', 'display'];

  function Board(card) {
    var img = card.querySelector('img.plsb-canvas-media');
    var scrim = card.querySelector('.plsb-canvas-scrim--establish');
    var box = card.querySelector('.prelaunch-heading--canvas > .plsb-delivered');
    var glass = null, layer = null, still = null, ground = null, ro = null, raf = 0;

    function place(dst, src, props) {
      util.copyComputed(dst, src, props);
      dst.style.left = src.offsetLeft + 'px';
      dst.style.top = src.offsetTop + 'px';
      dst.style.width = src.offsetWidth + 'px';
      dst.style.height = src.offsetHeight + 'px';
    }

    function copy() {
      if (!layer) return;
      if (still.src !== img.currentSrc) still.src = img.currentSrc;
      place(still, img, MEDIA.concat(util.MASK));
      if (scrim) place(ground, scrim, GROUND.concat(util.BACKGROUND, util.MASK));
      util.copyComputed(layer, card, util.BACKGROUND);
    }

    function mount() {
      if (glass || !wide.matches || !img.currentSrc) return;
      layer = document.createElement('div');
      layer.className = 'plsb-glass-layer';
      still = document.createElement('img');
      still.alt = '';
      still.loading = 'eager';
      layer.appendChild(still);
      if (scrim) { ground = document.createElement('div'); layer.appendChild(ground); }
      copy();
      var pending = layer;
      still.decode().catch(function () {}).then(function () {
        if (layer !== pending || glass || !wide.matches) return;
        glass = LG.panes({
          parent: card,
          layer: layer,
          panes: function () { return [box]; },
          recipe: recipe(card),
          watch: card,
          className: 'plsb-glass',
          onLive: function () { card.classList.add('is-glass'); },
          onDemote: unmount
        });
        if (!glass.canvas) return;
        ro = new ResizeObserver(function () {
          cancelAnimationFrame(raf);
          raf = requestAnimationFrame(function () { copy(); if (glass) glass.kick(); });
        });
        ro.observe(card);
      });
    }
    function unmount() {
      cancelAnimationFrame(raf);
      if (ro) ro.disconnect();
      if (glass) glass.destroy();
      glass = layer = still = ground = ro = null;
      card.classList.remove('is-glass');
    }

    card.addEventListener('transitionrun', function () { if (glass) glass.kick(); });
    wide.addEventListener('change', function () { if (wide.matches) mount(); else unmount(); });

    var io = new IntersectionObserver(function (entries) {
      if (!entries[0].isIntersecting) return;
      io.disconnect();
      if (img.complete && img.naturalWidth) mount();
      else img.addEventListener('load', mount, { once: true });
    }, { rootMargin: '50% 0px' });
    io.observe(card);
  }

  Array.prototype.forEach.call(document.querySelectorAll('.plsb-canvas--establish'), function (card) {
    if (card.querySelector('img.plsb-canvas-media') && card.querySelector('.prelaunch-heading--canvas > .plsb-delivered')) Board(card);
  });
})();
