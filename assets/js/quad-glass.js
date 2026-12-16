

(function () {
  'use strict';

  var LG = window.LiquidGlass;
  if (!LG || !LG.panes || !LG.look || !LG.supported()) return;
  var util = LG.util;
  var WS = window.WalkthroughShared;
  var reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  var wide = window.matchMedia('(min-width: 1024px) and (hover: hover) and (pointer: fine)');

  var TURN = 2.1;
  var MEDIA = ['objectFit', 'objectPosition', 'filter'];

  function Quad(quad) {
    var card = quad.querySelector('.plsb-quad-center');
    var cells = Array.prototype.slice.call(quad.querySelectorAll('.plsb-quad-cell'));
    var runway = quad.closest('.plsb-runway') || quad;
    var glass = null, layer = null, ro = null, raf = 0;

    function box(el, left, top, width, height) {
      el.style.cssText += ';position:absolute;left:' + left + 'px;top:' + top + 'px;width:' + width + 'px;height:' + height + 'px';
    }

    function copy() {
      if (!layer) return;
      cells.forEach(function (cell, i) {
        var img = cell.querySelector('img'), slot = layer.children[i], pic = slot.firstChild;
        if (pic.src !== img.currentSrc) pic.src = img.currentSrc;
        slot.style.cssText = 'overflow:hidden';
        box(slot, cell.offsetLeft, cell.offsetTop, cell.offsetWidth, cell.offsetHeight);
        pic.style.cssText = '';
        box(pic, 0, 0, cell.offsetWidth, cell.offsetHeight);
        util.copyComputed(pic, img, MEDIA);
        pic.style.filter = getComputedStyle(quad).getPropertyValue('--quad-rest').trim() || pic.style.filter;
        slot.lastChild.style.cssText = '';
        box(slot.lastChild, 0, 0, cell.offsetWidth, cell.offsetHeight);
        util.copyComputed(slot.lastChild, cell, util.BACKGROUND, '::after');
      });
      layer.style.background = getComputedStyle(quad).backgroundColor;
    }

    function turn() {
      if (reduced) return 0;
      var vh = WS ? WS.stableViewportH() : window.innerHeight;
      var b = runway.getBoundingClientRect(), h = quad.offsetHeight;
      return TURN * Math.min(1, Math.max(0, (vh - b.top - h) / Math.max(1, b.height + vh - h)));
    }

    function mount() {
      if (glass || layer || !wide.matches) return;
      layer = document.createElement('div');
      cells.forEach(function () {
        var slot = document.createElement('div'), pic = document.createElement('img');
        pic.alt = '';
        pic.loading = 'eager';
        slot.appendChild(pic);
        slot.appendChild(document.createElement('div'));
        layer.appendChild(slot);
      });
      copy();
      var pending = layer;
      Promise.all(Array.prototype.map.call(layer.querySelectorAll('img'), function (pic) {
        return pic.decode().catch(function () {});
      })).then(function () {
        if (layer !== pending || glass || !wide.matches) return;
        glass = LG.panes({
          parent: quad, before: card, layer: layer,
          panes: function () { return [card]; },

          recipe: LG.look('frosted', {
            under: true, scrollRedraw: !reduced, light: -2.35, lightTurn: turn, lightColor: [1, 0.97, 0.92],
            bevel: 34, lens: 3.2, frost: 5, dim: 0.86, tintAmt: 0.3, body: 0.03, sat: 1.25, ceiling: 0.062, grade: 0.55, thinRim: 0.55,
            hair: 1, hairFocus: 2.6, hairAmbient: 0.07, hairBloom: 0.3,
            shadow: 0.62, shadowBlur: 46, shadowDrop: 16
          }),
          watch: quad,
          className: 'plsb-quad-glass',
          onLive: function () { quad.classList.add('is-glass'); },
          onDemote: unmount
        });
        if (!glass.canvas) return;
        ro = new ResizeObserver(function () {
          cancelAnimationFrame(raf);
          raf = requestAnimationFrame(function () { copy(); if (glass) glass.kick(); });
        });
        ro.observe(quad);
        ro.observe(card);
      });
    }
    function unmount() {
      cancelAnimationFrame(raf);
      if (ro) ro.disconnect();
      if (glass) glass.destroy();
      glass = layer = ro = null;
      quad.classList.remove('is-glass');
    }

    quad.addEventListener('animationstart', function () { if (glass) glass.kick(); });
    wide.addEventListener('change', function () { if (wide.matches) mount(); else unmount(); });

    var io = new IntersectionObserver(function (entries) {
      if (!entries.some(function (e) { return e.isIntersecting; })) return;
      io.disconnect();
      Promise.all(cells.map(function (cell) {
        var img = cell.querySelector('img');
        return img.complete && img.naturalWidth ? null : new Promise(function (done) { img.addEventListener('load', done, { once: true }); });
      })).then(mount);
    }, { rootMargin: '60% 60%' });
    io.observe(quad);
  }

  Array.prototype.forEach.call(document.querySelectorAll('.plsb-quad:not(.plsb-quad--words)'), function (quad) {
    var cells = quad.querySelectorAll('.plsb-quad-cell');
    if (cells.length && quad.querySelectorAll('.plsb-quad-cell img').length === cells.length && quad.querySelector('.plsb-quad-center')) Quad(quad);
  });
})();
