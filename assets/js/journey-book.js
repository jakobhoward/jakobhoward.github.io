

(function () {
  'use strict';

  var root = document.querySelector('.journey[data-shelf]');
  if (!root || !window.LiquidGlass || !window.LiquidGlass.book || !window.LiquidGlass.supported()) return;
  if (document.documentElement.classList.contains('journey-pick-off')) return;

  var util = window.LiquidGlass.util;
  var kind = root.dataset.shelf;
  var wide = window.matchMedia('(min-width: 1100px)');
  var still = window.matchMedia('(prefers-reduced-motion: reduce)');
  var all = function (sel, el) { return [].slice.call((el || root).querySelectorAll(sel)); };
  var list = root.querySelector('.journey-list');
  var stages = all('.journey-stage'), spines = all('.journey-pick'), spreads = all('.journey-leaf');
  var art = root.querySelector('.journey-art');
  var ours = Math.max(0, stages.findIndex(function (s) { return s.classList.contains('journey-stage--ours'); }));

  var NEAR = 700;
  var FOLLOW_MS = 110;
  var PICK_MS = 820;
  var LEAF_MS = 760, LEAF_GAP = 130;
  var DEPTH = 190, LEDGE = 9, LIP = 12, BACK = -64;
  var EYE = { y: -300, z: 2200 };
  var WALL = [112, 110, 176];

  function clamp(x, a, b) { return x < a ? a : x > b ? b : x; }
  function mix(a, b, t) { return a + (b - a) * t; }
  function smooth(a, b, x) { x = clamp((x - a) / (b - a), 0, 1); return x * x * (3 - 2 * x); }
  function blend(values, amount) { return values.reduce(function (sum, v, i) { return sum + v * amount[i]; }, 0); }

  function colours(v) { return (String(v).match(/rgba?\([^)]+\)/g) || []).map(function (c) { return c.match(/[\d.]+/g).slice(0, 3).map(Number); }); }
  function cloth(el) {
    var cs = getComputedStyle(el), g = colours(cs.backgroundImage);
    return g.length > 1 ? [g[0], g[g.length - 1]] : [colours(cs.backgroundColor)[0], colours(cs.backgroundColor)[0]];
  }
  function dye(amount) {
    return [0, 1].map(function (end) {
      return [0, 1, 2].map(function (ch) { return blend(look.cloth.map(function (c) { return c[end][ch]; }), amount); });
    });
  }

  var sf = null, box = null, look = null, at = null;

  function reach() {
    var top = (sf ? sf.slot : root).getBoundingClientRect().top, vh = window.innerHeight;
    var from = vh * 0.96, to = vh * 0.56 - box.h / 2;
    return clamp((from - top) / Math.max(1, from - to), 0, 1);
  }

  var pick = { to: ours, t0: 0, amount: null, leaves: null };
  function picked() { return clamp(+(root.dataset.picked || ours), 0, stages.length - 1); }
  function amounts(now) {
    var k = still.matches ? 1 : util.easeInOut(clamp((now - pick.t0) / PICK_MS, 0, 1));
    return pick.amount.map(function (a, i) { return mix(a, i === pick.to ? 1 : 0, k); });
  }
  function leafAt(l, now) {
    var k = still.matches ? 1 : clamp((now - pick.t0 - l.wait) / LEAF_MS, 0, 1);
    return { t: mix(l.t, l.to, util.easeInOut(k)), bend: mix(l.bend, l.to > l.t ? 1 : l.to < l.t ? -1 : l.bend, smooth(0, 0.25, k)) };
  }
  function repick() {
    var to = picked();
    if (to === pick.to) return;
    var now = performance.now(), next = amounts(now);
    var moved = 0, order = to > pick.to ? pick.leaves : pick.leaves.slice().reverse();
    order.forEach(function (l) {
      var v = leafAt(l, now), goal = l.k < to ? 1 : 0;
      l.t = v.t; l.bend = v.t <= 0 ? 1 : v.t >= 1 ? -1 : v.bend; l.to = goal;
      l.wait = v.t === goal ? 0 : moved++ * LEAF_GAP;
    });
    pick.span = kind === 'turn' ? LEAF_MS + Math.max(0, moved - 1) * LEAF_GAP : PICK_MS;
    pick.amount = next; pick.to = to; pick.t0 = now;
    if (sf) { sf.paint(); sf.kick(); }
  }
  function picking(now) { return !still.matches && now - pick.t0 < (pick.span || 0) + 40; }

  var flow = { p: null, t: 0, hover: stages.map(function () { return 0; }) };
  var over = -1, ring = -1;
  function leaning(i) { return i === over && i !== pick.to ? 1 : 0; }
  function advance(now) {
    var dt = flow.t ? Math.min(64, now - flow.t) : 16, to = still.matches ? 1 : reach();
    flow.t = now;
    if (flow.p == null || still.matches) flow.p = to;
    flow.p = to + (flow.p - to) * Math.exp(-dt / FOLLOW_MS);
    if (Math.abs(flow.p - to) < 0.0004) flow.p = to;
    flow.hover = flow.hover.map(function (h, i) {
      var on = leaning(i), v = on + (h - on) * Math.exp(-dt / (still.matches ? 1 : 90));
      return Math.abs(v - on) < 0.002 ? on : v;
    });
  }
  function settling() {
    return flow.p !== (still.matches ? 1 : reach()) || flow.hover.some(function (h, i) { return h !== leaning(i); });
  }

  function hand(p) {
    if (!at.art) return null;
    var n = look.covers.length, w = at.art.w * 76 / 220, h = w * look.ratio, room = at.art.room - w;

    var start = kind === 'walk' ? 0.56 : 0.30;
    var f = smooth(start, 0.97, p) * (n - 1), fan = smooth(start - 0.2, start + 0.2, p), gaps = [], sum = 0;
    function near(i) { var d = Math.max(0, 1 - Math.abs(i - f)); return d * d * (3 - 2 * d); }
    for (var i = 0; i < n - 1; i++) { gaps.push(mix(1, 2.5, near(i))); sum += gaps[i]; }
    var x = 0, out = [];
    for (i = 0; i < n; i++) {
      out.push({ u: at.art.u + w / 2 + mix(i * 40 / 76 * w, x / sum * room, fan), v: at.art.v + h / 2 - 5 * near(i) * fan,
        w: w, h: h, rot: ((i - (n - 1) / 2) * 0.030 - 0.012) * fan, lift: 0.5 + i * 1.5 + 7 * near(i) * fan });
      if (i < n - 1) x += gaps[i];
    }
    return out;
  }

  function scene(now) {
    if (priming && spreads.every(function (el) { return sf && sf.picture(el); })) prime(false);
    advance(now);
    var p = flow.p, o = amounts(now), e = smooth(0, 1, p), walk = kind === 'walk', turn = kind === 'turn';
    var step = at.spine + at.gap, x = 0, books = [], open = [];

    stages.forEach(function (st, i) {

      var back = mix(BACK, 0, o[i]), lean = flow.hover[i];
      if (walk) lean = Math.max(lean, (1 - o[i]) * bump((p - 0.17 - i * 0.2) / 0.17) * 1.9);
      else back *= smooth(-0.3, 0.75, p);
      var bound = walk ? smooth(0.08, 0.9, o[i]) : 0;
      var spine = at.spine * (1 - bound);
      books.push({ x: x, w: Math.max(1, spine), z: back + lean * 34, tip: lean * 0.055, ring: ring === i ? 1 : 0,
        labelWidth: at.spine, bound: bound,
        lamp: mix(mix(0.92, 1, Math.min(1, lean)), 1, o[i]), color: look.cloth[i], gilt: look.gilt[i] });
      x += spine;
      if (!turn && o[i] > 0.003) {
        open.push(spread(x, o[i], back, i, i, look.cloth[i], i === ours ? hand(p) : null));
        x += at.page * o[i];
      }
      x += at.gap;
    });
    function bump(d) { d = Math.max(0, 1 - d * d); return d * d; }
    function spread(sx, amount, z, left, right, board, covers) {
      return { x: sx, w: at.page, z: z, gutter: at.gutter, open: amount, dip: mix(16, 44, e),
        lamp: walk ? mix(0, 0.14, smooth(0.5, 0.95, p)) : mix(0.05, turn ? 0.2 : 0.14, e),
        left: left, right: right, board: board, covers: covers };
    }

    var air = null;
    if (turn) {
      var last = pick.leaves.length - 1;
      var leaves = pick.leaves.map(function (l) {
        var v = leafAt(l, now);
        return { t: v.t, bend: v.bend, over: mix(last - l.k, l.k, v.t), left: l.k + 1, right: l.k };
      });

      var landed = leaves.filter(function (l) { return l.t >= 1; }).length, lifted = leaves.filter(function (l) { return l.t > 0; }).length;
      open.push(spread(stages.length * step - at.gap, 1, 0, landed, lifted, dye(o), lifted === ours ? hand(p) : null));
      air = leaves.filter(function (l) { return l.t > 0 && l.t < 1; });
    }

    var rest = blend(stages.map(function (st, i) {
      return turn ? mix(open[0].x + 200, i * step + at.spine / 2, i === ours ? 0.5 : 0.75) : i * step + at.spine + 94;
    }), o);
    var from = walk ? -45 : -120, lx = walk ? mix(from, rest, p) : mix(from, rest, e);
    return {
      eye: [walk ? mix(-900, at.w / 2, smooth(-0.15, 1, p)) : at.w / 2, EYE.y, EYE.z],
      height: at.h, depth: DEPTH, paper: look.paper,
      shelf: { x: [0, at.w], lip: LIP, ledge: LEDGE, wood: look.wood },
      light: { x: lx, y: -430, z: 420, reach: walk ? mix(230, 320, smooth(0.6, 1, p)) : 290, ambient: 0.72, key: 0.72, glow: 0.42, wall: WALL },
      books: books, open: open, turn: air
    };
  }

  function measure() {
    var l = util.layoutBox(list, root), leaf = spreads[ours], q = leaf.querySelector('.journey-q');
    at = { w: l.w, h: l.h, spine: spines[0].offsetWidth, page: leaf.offsetWidth, gutter: q.offsetWidth,
      gap: parseFloat(getComputedStyle(root).getPropertyValue('--shelf-gap')) || 0 };
    if (art) {
      var a = util.layoutBox(art, leaf);
      at.art = { u: a.x, v: a.y, w: a.w, room: leaf.querySelector('.journey-did').offsetWidth };
    }
  }
  function read() {
    var band = spines.map(function (s) { return colours(getComputedStyle(s, '::before').backgroundColor)[0]; });
    var wood = colours(getComputedStyle(root.querySelector('.journey-ledge')).backgroundImage);
    look = { cloth: spines.map(cloth), gilt: band, wood: [wood[0], wood[wood.length - 1]],
      paper: colours(getComputedStyle(spreads[ours]).backgroundColor)[0], covers: [], ratio: 1.5 };
  }

  function loadCovers() {
    return Promise.all(all('img', art || root).map(function (img) {
      var i = new Image();
      i.src = img.currentSrc || img.src;
      return i.decode().then(function () { return i; });
    }));
  }

  var priming = false;
  function prime(on) { priming = on; root.classList.toggle('journey--priming', on); }

  var mounting = false, spent = false, width = 0, again = 0;
  function mount() {
    if (sf || mounting || spent || !wide.matches) return;
    mounting = true;
    loadCovers().then(function (imgs) {
      mounting = false;
      if (sf || !wide.matches) return;
      box = { h: root.offsetHeight };
      read();
      look.covers = imgs;
      if (imgs[0]) look.ratio = imgs[0].naturalHeight / imgs[0].naturalWidth;
      pick.to = picked();
      pick.t0 = -1e6;
      pick.amount = stages.map(function (s, i) { return i === pick.to ? 1 : 0; });
      pick.leaves = stages.slice(1).map(function (s, k) { var v = k < pick.to ? 1 : 0; return { k: k, t: v, to: v, bend: v ? -1 : 1, wait: 0 }; });
      var r = root.getBoundingClientRect(), side = Math.min(84, r.left - 2, document.documentElement.clientWidth - r.right - 2);
      flow.p = null;
      width = document.documentElement.clientWidth;
      sf = window.LiquidGlass.book({
        root: root, pad: [Math.max(0, Math.floor(side)), 100], list: list, spines: spines, spreads: spreads,
        hide: art ? [art] : [], covers: imgs, scene: scene,

        wants: function (el) { var i = spreads.indexOf(el); return i < 0 || i === pick.to || priming; },
        busy: function (now) { return picking(now) || settling(); },
        cleanup: function () { prime(false); root.classList.remove('journey--book'); },
        onDemote: function () { sf = null; spent = true; }
      });
      if (!sf) return;

      root.classList.add('journey--book');
      prime(true);
      measure();
      sf.listen(window, 'scroll', function () { sf.kick(); }, { passive: true });
      spines.forEach(function (b, i) {
        sf.listen(b, 'pointerenter', function (e) { if (e.pointerType === 'mouse') { over = i; sf.kick(); } });
        sf.listen(b, 'pointerleave', function () { if (over === i) over = -1; sf.kick(); });
        sf.listen(b, 'focus', function () { ring = b.matches(':focus-visible') ? i : -1; sf.kick(); });
        sf.listen(b, 'blur', function () { if (ring === i) ring = -1; sf.kick(); });
      });
    }, function () { mounting = false; spent = true; });
  }

  function unmount() { if (sf) { var s = sf; sf = null; s.destroy(); } }

  window.addEventListener('resize', function () {
    if (document.documentElement.clientWidth === width && wide.matches) { if (sf) sf.kick(); return; }
    width = document.documentElement.clientWidth;
    unmount();
    clearTimeout(again);
    again = setTimeout(near, 250);
  });
  still.addEventListener('change', function () { if (sf) sf.kick(); });

  new MutationObserver(function () { if (sf) repick(); }).observe(root, { attributes: true, attributeFilter: ['data-picked'] });

  function near() {
    var r = root.getBoundingClientRect();
    if (!sf && r.top < window.innerHeight + NEAR && r.bottom > -NEAR) mount();
  }
  window.addEventListener('scroll', near, { passive: true });
  near();
})();
