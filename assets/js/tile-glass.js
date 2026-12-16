

(function () {
  'use strict';

  var LG = window.LiquidGlass;
  if (!LG || !LG.panes || !LG.look || !LG.light || !LG.supported()) return;
  var util = LG.util;
  var WS = window.WalkthroughShared;
  var reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  var wide = window.matchMedia('(min-width: 1024px) and (hover: hover) and (pointer: fine)');

  var PAD = 84;
  var LAMP = [1, 0.95, 0.86];
  var LIGHT = -2.2;
  var TURN = 1.75;
  var ARRIVE = 0.9;

  var SLABS = {
    won: { grow: [12, 6], lens: 1.7, bevel: 22, dim: 1.75, tintAmt: 0.04, ceiling: 0.085, grade: 0.1, sat: 1.35, hair: 1, hairFocus: 3.5, shadow: 0.62, shadowBlur: 34, shadowDrop: 14, band: 0.2 },
    placed: { grow: [0, 0], lens: 3, bevel: 20, dim: 1.2, tintAmt: 0.12, ceiling: 0.028, grade: 0, sat: 1.25, hair: 0.5, hairFocus: 4, shadow: 0.3, shadowBlur: 20, shadowDrop: 7 },
    out: { grow: [-5, -2], lens: 2.5, bevel: 15, dim: 1.05, tintAmt: 0.3, ceiling: 0.032, grade: 0, sat: 1.2, hair: 0, hairBloom: 0, hairAmbient: 0.05, shadow: 0 },
    plate: { grow: [0, 0], lens: 3.2, bevel: 26, dim: 1.1, tint: [0.1, 0.11, 0.22], tintAmt: 0.16, ceiling: 0.16, grade: 0.62, sat: 1.3, hair: 0.85, hairFocus: 5, hairAmbient: 0.025, shadow: 0.46, shadowBlur: 40, shadowDrop: 14 },
    clear: { grow: [0, 0], lens: 3, bevel: 20, dim: 1.3, tint: [0.1, 0.11, 0.22], tintAmt: 0.05, ceiling: 0.102, grade: 0.55, sat: 1.15, hair: 0.85, hairFocus: 4, hairAmbient: 0.02, shadow: 0.42, shadowBlur: 24, shadowDrop: 9 },
    frosted: { look: 'frosted', grow: [0, 0], lens: 2.4, bevel: 18, frost: 5, dim: 0.95, body: 0.065, tint: [0.1, 0.11, 0.22], tintAmt: 0.25, ceiling: 0.03, grade: 0.1, hairAmbient: 0.02, shadow: 0.16, shadowBlur: 16, shadowDrop: 5 }
  };
  var MEDIA = ['objectFit', 'objectPosition', 'transform', 'transformOrigin', 'opacity', 'filter'];
  var GROUND = ['opacity', 'filter', 'mixBlendMode'];

  function clamp01(x) { return x < 0 ? 0 : x > 1 ? 1 : x; }

  function Tile(panel, list) {
    var img = panel.querySelector('.plsb-bg img');
    var scrim = panel.querySelector('.plsb-bg-scrim');
    var after = panel.querySelector('.plsb-bg');
    var strip = panel.parentNode, stage = panel.closest('.plsb-stage') || panel, runway = panel.closest('.plsb-runway') || stage;
    var slabs = [], live = 0, ro = null, raf = 0;

    function held() {
      var r = runway.getBoundingClientRect(), b = stage.getBoundingClientRect(), run = r.height - b.height;
      if (run > 1) return clamp01((b.top - r.top) / run);
      var vh = WS ? WS.stableViewportH() : window.innerHeight;
      return clamp01((vh - b.bottom) / Math.max(1, vh));
    }
    function turn() {
      if (reduced) return 0;
      var b = panel.getBoundingClientRect(), s = strip.getBoundingClientRect();
      var off = (b.left + b.width / 2 - s.left - s.width / 2) / Math.max(1, b.width);
      return TURN * held() - ARRIVE * Math.max(-1, Math.min(1, off));
    }

    function Slab(el, name) {
      var spec = SLABS[name];
      var host = document.createElement('div'), box = document.createElement('i');
      var layer = document.createElement('div'), still = document.createElement('img'), ground = document.createElement('div');
      var glass = null;
      host.className = 'plsb-slab plsb-slab--' + name;
      box.className = 'plsb-slab-box';
      layer.className = 'plsb-slab-layer';
      box.style.inset = -spec.grow[1] + 'px ' + -spec.grow[0] + 'px';
      still.alt = '';
      still.loading = 'eager';
      layer.appendChild(still);
      layer.appendChild(ground);
      host.setAttribute('aria-hidden', 'true');
      box.setAttribute('aria-hidden', 'true');

      function place() {
        var b = util.layoutBox(el, panel), x = Math.max(0, b.x - PAD), y = Math.max(0, b.y - PAD);
        host.style.left = x + 'px'; host.style.top = y + 'px';
        host.style.width = Math.min(panel.clientWidth, b.x + b.w + PAD) - x + 'px';
        host.style.height = Math.min(panel.clientHeight, b.y + b.h + PAD) - y + 'px';
        if (still.src !== img.currentSrc) still.src = img.currentSrc;
        util.copyComputed(still, img, MEDIA);
        util.copyComputed(ground, scrim, GROUND.concat(util.BACKGROUND, util.MASK));
        [still, ground].forEach(function (n) {
          n.style.left = -x + 'px'; n.style.top = -y + 'px';
          n.style.width = panel.clientWidth + 'px'; n.style.height = panel.clientHeight + 'px';
        });
        layer.style.backgroundColor = getComputedStyle(panel).backgroundColor;
      }
      return {
        mount: function () {
          el.style.position = 'relative';
          el.appendChild(box);
          after.parentNode.insertBefore(host, after.nextSibling);
          place();
          return still.decode().catch(function () {});
        },
        start: function (done, fail) {
          var r = LG.look(spec.look || 'hairline', { under: true, scrollRedraw: !reduced, light: LIGHT, lightColor: LAMP, lightTurn: turn, bandWidth: 60 });
          for (var k in spec) if (k !== 'grow' && k !== 'band' && k !== 'look') r[k] = spec[k];
          glass = LG.panes({
            parent: host, layer: layer, panes: function () { return [box]; }, recipe: r, watch: el,
            light: spec.band ? LG.light({ from: LIGHT, band: spec.band, progress: held }) : null,
            className: 'plsb-slab-canvas', onLive: done, onDemote: fail
          });
        },
        place: function () { place(); if (glass) glass.kick(); },
        kick: function () { if (glass) glass.kick(); },
        unmount: function () { if (glass) glass.destroy(); glass = null; el.style.position = ''; box.remove(); host.remove(); }
      };
    }

    function mount() {
      if (slabs.length || !wide.matches || !img.currentSrc) return;
      slabs = list().map(function (d) { return Slab(d[0], d[1]); });
      var mine = slabs;
      live = 0;
      Promise.all(slabs.map(function (s) { return s.mount(); })).then(function () {
        if (slabs !== mine) return;
        mine.forEach(function (s) {
          if (slabs === mine) s.start(function () { if (++live === mine.length) panel.classList.add('is-tile-glass'); }, unmount);
        });
        if (slabs !== mine) return;
        ro = new ResizeObserver(function () {
          cancelAnimationFrame(raf);
          raf = requestAnimationFrame(function () { slabs.forEach(function (s) { s.place(); }); });
        });
        ro.observe(panel);
      });
    }
    function unmount() {
      var old = slabs;
      slabs = [];
      cancelAnimationFrame(raf);
      if (ro) ro.disconnect();
      ro = null;
      old.forEach(function (s) { s.unmount(); });
      panel.classList.remove('is-tile-glass');
    }

    function kick() { slabs.forEach(function (s) { s.kick(); }); }

    panel.addEventListener('animationstart', kick);
    if (!reduced) strip.addEventListener('scroll', kick, { passive: true });
    wide.addEventListener('change', function () { if (wide.matches) mount(); else unmount(); });

    var io = new IntersectionObserver(function (entries) {
      if (!entries[0].isIntersecting) return;
      io.disconnect();
      img.loading = 'eager';
      if (img.complete && img.naturalWidth) mount();
      else img.addEventListener('load', mount, { once: true });
    }, { rootMargin: '50% 0px' });
    io.observe(runway);
  }

  Array.prototype.forEach.call(document.querySelectorAll('.plsb-panel--bg'), function (panel) {
    if (!panel.querySelector('.plsb-bg img') || !panel.querySelector('.plsb-bg-scrim')) return;
    var rows = panel.querySelectorAll('.plsb-rank'), ledger = panel.querySelector('.plsb-ledger');
    if (rows.length > 1) {
      Tile(panel, function () {
        return Array.prototype.map.call(rows, function (row, i) { return [row, i === 0 ? 'won' : i === rows.length - 1 ? 'out' : 'placed']; });
      });
    } else if (ledger) {

      LG.util.budget = Math.max(LG.util.budget, 8);
      Tile(panel, function () {
        return Array.prototype.map.call(ledger.querySelectorAll('.plsb-ledger-col'), function (col) {
          return [col, col.classList.contains('plsb-ledger-col--cross') ? 'frosted' : 'clear'];
        }).concat([[ledger, 'plate']]);
      });
    }
  });
})();
