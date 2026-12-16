

(function () {
  'use strict';

  var intro = document.querySelector('.about-intro[data-ground]');
  var photo = intro && intro.querySelector('.about-intro--photo');
  var scenes = intro ? Array.prototype.slice.call(intro.querySelectorAll('[data-about-scene]')) : [];
  var look = intro && intro.getAttribute('data-ground');
  var Photo = window.AboutPhoto;
  if (!photo || !Photo || !scenes.length || (look !== 'cards' && look !== 'scrim')) return;

  var LABEL = { sel: '.section-label', ratio: 4.5 };
  var NAME = { sel: '.about-name', ratio: 4.5 };
  var SENTENCE = { sel: '.about-role', ratio: 4.5 };
  var BIO = { sel: '.about-bio', ratio: 6 };
  var PILLS = { sel: '.about-roles-list li, .about-role-word', ratio: 4.5, glass: 3.9 };
  var PILL_BOXES = { sel: PILLS.sel, box: true };

  var LIGHT = [225, 232, 255];
  var CARD = { x: [30, 0.022, 46], y: [28, 0.02, 42], open: [52, 0.042, 108], lift: 0.075 };

  var SHADE_PAD = [26, 12];

  var COLUMN = { reach: 24, ramp: [110, 0.1, 260], over: 44, under: 0.1, rise: 0.24 };

  var PHOTO_GROUNDS = {
    DSC09833: { cardOpen: [28, 0.03, 58], columnRamp: [76, 0.065, 136], lead: [19, 10], edge: '224 235 247' },
    DSC00065: { cardOpen: [64, 0.065, 134], columnRamp: [110, 0.12, 270], lead: [30, 14], edge: '255 220 176' },
    DSC00126: { cardOpen: [46, 0.048, 102], columnRamp: [88, 0.085, 204], lead: [24, 13], edge: '187 218 255' }
  };
  var chosen = null;

  var GLASS = { dim: 0.82, tint: [15, 18, 33], tintAmt: 0.08 };
  var SAFE = 1.15;
  var MAX = 0.94;

  var wide = window.matchMedia('(min-width: 1101px), (min-width: 769px) and (orientation: landscape)');
  var still = window.matchMedia('(prefers-reduced-motion: reduce)');
  var opening = scenes.filter(function (s) { return s.querySelector('[data-roles]'); })[0] || scenes[0];
  var bios = scenes.filter(function (s) { return s.querySelector('.about-bio'); });

  var grounds = [];
  var column = null;
  var needs = [];
  var map = null;
  var seen = '';
  var image = null, imageSrc = '';
  var timer = 0, queued = false;

  function clamp(span, width) { return Math.min(span[2], Math.max(span[0], span[1] * width)); }

  function pageColor() { return Photo.color(getComputedStyle(intro).getPropertyValue('--color-bg').trim()); }

  function glassed(v, k) { return (v + (GLASS.tint[k] - v) * GLASS.tintAmt) * GLASS.dim; }
  function frosted(v, k, g) { return v + (LIGHT[k] - v) * CARD.lift * (1 - g); }

  function boxesOf(copy, words) {
    var out = [];
    Array.prototype.forEach.call(copy.querySelectorAll(words.sel), function (el) {
      if (words.box) { var q = el.getBoundingClientRect(); if (q.width && q.height) out.push({ left: q.left, top: q.top, right: q.right, bottom: q.bottom }); return; }
      var range = document.createRange(), lines = [];
      var walk = document.createTreeWalker(el, NodeFilter.SHOW_TEXT), node;
      while ((node = walk.nextNode())) {
        range.selectNodeContents(node);
        var rects = range.getClientRects();
        for (var i = 0; i < rects.length; i++) {
          var r = rects[i], hit = null;
          if (r.width < 1 || !r.height) continue;
          for (var j = 0; j < lines.length && !hit; j++) {
            if (Math.min(r.bottom, lines[j].bottom) - Math.max(r.top, lines[j].top) > 0.5 * Math.min(r.height, lines[j].bottom - lines[j].top)) hit = lines[j];
          }
          if (!hit) lines.push({ left: r.left, top: r.top, right: r.right, bottom: r.bottom });
          else { hit.left = Math.min(hit.left, r.left); hit.top = Math.min(hit.top, r.top); hit.right = Math.max(hit.right, r.right); hit.bottom = Math.max(hit.bottom, r.bottom); }
        }
      }
      out = out.concat(lines);
    });
    return out;
  }
  function union(boxes) {
    return boxes.length ? boxes.reduce(function (u, q) {
      return { left: Math.min(u.left, q.left), top: Math.min(u.top, q.top), right: Math.max(u.right, q.right), bottom: Math.max(u.bottom, q.bottom) };
    }) : null;
  }

  function sceneX(copy) { return copy.offsetParent.getBoundingClientRect().left - intro.getBoundingClientRect().left; }
  function atRest(copy, boxes) {
    var r = copy.getBoundingClientRect(), x = sceneX(copy) + copy.offsetLeft - r.left, y = copy.offsetTop - r.top;
    return boxes.map(function (q) { return { left: q.left + x, top: q.top + y, right: q.right + x, bottom: q.bottom + y }; });
  }

  function readAt(boxes, bh) {
    var u = union(boxes);
    if (!u || (!still.matches && u.bottom - u.top <= bh)) return boxes;
    return boxes.map(function (b) { return { left: b.left, right: b.right, top: 0, bottom: bh }; });
  }

  function needOf(scene, words, boxes, rgb, ratio, through) {
    var copy = scene.querySelector('.about-scene-copy');
    return Math.min(MAX, Photo.need(map, rgb, readAt(boxes, photo.clientHeight), {
      ink: Photo.luminance(Photo.color(getComputedStyle(copy.querySelector(words.sel)).color)),
      ratio: ratio * SAFE, hold: holdAt(scenes.indexOf(scene)), through: through
    }));
  }

  function holdAt(i) { var t = scenes.length > 1 && !still.matches ? i / (scenes.length - 1) : 0; return t * t * (3 - 2 * t); }

  function add(scene, kind, holds) {
    var copy = scene.querySelector('.about-scene-copy');
    holds = holds.filter(function (w) { return copy && copy.querySelector(w.sel); });
    if (!holds.length) return;
    var el = document.createElement('span');
    el.className = 'about-ground about-ground--' + kind;
    el.setAttribute('aria-hidden', 'true');
    if (kind === 'card') el.innerHTML = sheets();
    scene.insertBefore(el, scene.firstChild);
    grounds.push({ el: el, scene: scene, copy: copy, card: kind === 'card', holds: holds, need: 0 });
  }

  var FROST = !(window.CSS && CSS.supports('-moz-appearance', 'none'));
  function sheets() {
    var tint = '<span class="about-ground-tint"></span>';
    return FROST ? '<span class="about-ground-frost"></span>' + tint : tint;
  }
  function make() {
    if (look === 'cards') scenes.forEach(function (scene) { add(scene, 'card', [LABEL, NAME, SENTENCE, BIO]); });
    else {
      [LABEL, NAME, SENTENCE].forEach(function (w) { add(opening, 'shade', [w]); });
      column = document.createElement('span');
      column.className = 'about-ground about-ground--column';
      column.setAttribute('aria-hidden', 'true');
      photo.appendChild(column);
    }
  }
  function unmake() {
    grounds.forEach(function (g) { g.el.remove(); });
    if (column) column.remove();
    grounds = []; column = null; map = null; seen = '';
    intro.classList.remove('is-grounded');
  }

  function place(g, box) {
    var st = g.el.style;
    st.left = (box.left - sceneX(g.copy)).toFixed(1) + 'px';
    st.top = box.top.toFixed(1) + 'px';
    st.width = (box.right - box.left).toFixed(1) + 'px';
    st.height = (box.bottom - box.top).toFixed(1) + 'px';
  }
  function grown(b, x, y) { return { left: b.left - x, top: b.top - y, right: b.right + x, bottom: b.bottom + y }; }

  function lay(typing) {
    if (!map) return;
    var bw = photo.clientWidth, bh = photo.clientHeight;
    grounds.forEach(function (g) {
      var words = [], need = 0;
      g.holds.forEach(function (w) {
        var boxes = atRest(g.copy, boxesOf(g.copy, w));
        words = words.concat(boxes);
        if (!typing && boxes.length) need = Math.max(need, needOf(g.scene, w, boxes, g.card ? map.soft : map.rgb, w.ratio, g.card ? frosted : null));
      });
      g.el.hidden = !words.length;
      if (!words.length) return;
      if (!typing) {
        g.need = need;
        g.el.style.setProperty('--need', need.toFixed(3));
      }
      if (g.card) layCard(g, words, bw);
      else layShade(g, words);
    });
    if (typing) return;
    if (column) layColumn(bw, bh);
    pills();
    settle();
    document.dispatchEvent(new CustomEvent('about:ground-change'));
  }

  function layCard(g, words, bw) {
    var pad = clamp(CARD.x, bw), open = clamp(chosen ? chosen.cardOpen : CARD.open, bw);
    var box = grown(union(words.concat(atRest(g.copy, boxesOf(g.copy, PILL_BOXES)))), pad, clamp(CARD.y, bw));
    var width = box.right - box.left - pad + open;
    if (map.right) box.left = box.right - width; else box.right = box.left + width;
    place(g, box);
    g.el.style.setProperty('--lift', (CARD.lift * (1 - g.need)).toFixed(3));
    g.el.style.setProperty('--open', open.toFixed(1) + 'px');
    g.el.style.setProperty('--thin', 'linear-gradient(' + (map.right ? '270deg' : '90deg') + ', ' + eased(width - open + 4, width, true) + ')');
  }

  function layShade(g, words) {
    var pad = chosen ? chosen.lead : SHADE_PAD;
    var all = grown(union(words), pad[0], pad[1]);
    place(g, all);
    g.el.style.background = words.map(function (b) {
      var q = grown(b, pad[0], pad[1]);
      return 'linear-gradient(var(--color-bg), var(--color-bg)) ' + (q.left - all.left).toFixed(1) + 'px ' + (q.top - all.top).toFixed(1) + 'px / ' +
        (q.right - q.left).toFixed(1) + 'px ' + (q.bottom - q.top).toFixed(1) + 'px no-repeat';
    }).join(', ');
  }

  function layColumn(bw, bh) {
    var boxes = [];
    needs = bios.map(function (scene) {
      var copy = scene.querySelector('.about-scene-copy'), lines = atRest(copy, boxesOf(copy, BIO));
      if (!lines.length) return 0;
      var u = union(lines);
      boxes.push({ left: u.left, right: u.right, top: Math.max(0, u.top), bottom: Math.min(bh, u.bottom) });
      return needOf(scene, BIO, lines, map.rgb, BIO.ratio);
    });
    var u = union(boxes);
    if (!u) return;
    var ramp = clamp(chosen ? chosen.columnRamp : COLUMN.ramp, bw), rise = COLUMN.rise * bh, foot = u.bottom + COLUMN.under * bh;
    var edge = map.right ? bw - u.left + COLUMN.reach : u.right + COLUMN.reach;
    var across = 'linear-gradient(' + (map.right ? '270deg' : '90deg') + ', ' + eased(edge, edge + ramp, true) + ')';
    var down = 'linear-gradient(180deg, ' + eased(u.top - COLUMN.over - rise, u.top - COLUMN.over, false) + ', ' + eased(foot, foot + rise, true) + ')';
    column.style.webkitMaskImage = column.style.maskImage = across + ', ' + down;
  }

  function eased(from, to, out) {
    return [0, 0.2, 0.35, 0.5, 0.65, 0.8, 1].map(function (t) {
      var a = t * t * (3 - 2 * t);
      return 'rgb(0 0 0 / ' + (out ? 1 - a : a).toFixed(3) + ') ' + (from + (to - from) * t).toFixed(1) + 'px';
    }).join(', ');
  }

  var pillNeed = 0;
  function pills() {
    var scene = opening, copy = scene.querySelector('.about-scene-copy');
    if (!copy || !copy.querySelector(PILLS.sel)) return;
    var boxes = atRest(copy, boxesOf(copy, PILLS)), under = grounds.filter(function (g) { return g.card && g.scene === scene; })[0], card = under ? under.need : 0;
    pillNeed = needOf(scene, PILLS, boxes, map.rgb, PILLS.glass, glassed);
    var css = needOf(scene, PILLS, boxes, card ? map.soft : map.rgb, PILLS.ratio, function (v, k) { return v + (map.page[k] - v) * card; });
    intro.style.setProperty('--pill-need', css.toFixed(3));
  }

  function shown(scene) {
    if (still.matches) {
      var r = scene.getBoundingClientRect(), b = photo.getBoundingClientRect(), mid = (b.top + b.bottom) / 2;
      return r.top <= mid && r.bottom > mid ? 1 : 0;
    }
    var st = scene.style;
    return 1 - Math.max(parseFloat(st.getPropertyValue('--scene-arrive')) || 0, parseFloat(st.getPropertyValue('--scene-leave')) || 0);
  }

  function settle() {
    queued = false;
    if (!column || !map) return;
    var k = 0;
    bios.forEach(function (scene, i) { k = Math.max(k, needs[i] * lead(shown(scene))); });
    column.style.opacity = k.toFixed(3);
  }
  function lead(s) { var t = Math.min(1, s / 0.6); return t * t * (3 - 2 * t); }
  function queueSettle() {
    if (queued || !column) return;
    queued = true;
    window.requestAnimationFrame(settle);
  }

  function signature(cs) {
    return [cs.backgroundImage, cs.backgroundSize, cs.backgroundPosition, photo.clientWidth, photo.clientHeight].join('|');
  }

  function measure() {
    if (!wide.matches) { if (grounds.length) unmake(); return; }
    var cs = getComputedStyle(photo), src = Photo.source(cs);
    if (!src) { if (map) fail(); return; }
    if (!grounds.length) make();
    if (src !== imageSrc) {
      imageSrc = src; image = null;
      var match = /(?:\/|final-)(DSC\d+)(?:-\d+)?\.jpg(?:[?#]|$)/i.exec(src);
      chosen = match && PHOTO_GROUNDS[match[1].toUpperCase()];
      if (chosen) intro.style.setProperty('--about-card-light', chosen.edge);
      else intro.style.removeProperty('--about-card-light');
      var img = new Image();
      img.decoding = 'async';
      img.onload = function () { if (src === imageSrc) { image = img; seen = ''; measure(); } };
      img.src = src;
    }
    if (!image) return;
    intro.classList.add('is-grounded');
    var sig = signature(cs);
    if (sig !== seen) {
      var next = Photo.read(photo, image, pageColor());
      if (!next) return fail();
      map = next; seen = sig;

      if (look === 'cards') map.soft = FROST
        ? Photo.soften(map, 0.7 * (parseFloat(getComputedStyle(intro).getPropertyValue('--card-frost')) || 30))
        : map.rgb;
    }
    lay();
  }
  function fail() { map = null; seen = ''; intro.classList.remove('is-grounded'); }

  window.AboutGround = {
    shade: function () {
      if (!map || !intro.classList.contains('is-grounded')) return null;
      return 'rgb(' + map.page[0] + ' ' + map.page[1] + ' ' + map.page[2] + ' / ' + pillNeed.toFixed(3) + ')';
    }
  };

  function queue() {
    window.clearTimeout(timer);
    timer = window.setTimeout(measure, 60);
  }

  wide.addEventListener('change', measure);
  window.addEventListener('resize', queue);
  window.addEventListener('scroll', queueSettle, { passive: true });
  document.addEventListener('about:layout-change', function () { window.requestAnimationFrame(measure); });
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(measure);

  var role = intro.querySelector('.about-role');
  if (role && window.MutationObserver) new MutationObserver(function () { lay(true); queue(); }).observe(role, { childList: true, characterData: true, subtree: true });

  window.setInterval(function () {
    if (document.hidden || !wide.matches) return;
    var box = intro.getBoundingClientRect();
    if (box.bottom < 0 || box.top > window.innerHeight) return;
    if (!map || signature(getComputedStyle(photo)) !== seen) measure();
  }, 400);

  measure();
})();
