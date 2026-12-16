

(function () {
  'use strict';

  var tree = document.querySelector('.exh-tree[data-layers="arrive"]');
  var root = tree && tree.querySelector('.exh-tree-root');
  var hubs = tree && tree.querySelector('.exh-tree-hubs');
  if (!root || !hubs) return;
  var wide = window.matchMedia('(min-width: 961px)');
  var still = window.matchMedia('(prefers-reduced-motion: reduce)');

  var MAX_TILT = 16, MAX_GAP = 30;
  var TILT = Math.min(MAX_TILT, 14), GAP = Math.min(MAX_GAP, 26);
  var STEP_MS = 250, LAND_MS = 650;
  var NEAR_PX = 400;
  var ARRIVE = 0.8;

  var canvasEl = null, BLEED = { t: 0, r: 24, b: 28, l: 24 };
  function span() {
    if (canvasEl && canvasEl.isConnected) {
      var c = canvasEl.getBoundingClientRect();
      return { top: c.top + BLEED.t, foot: c.bottom - BLEED.b };
    }
    return { top: root.getBoundingClientRect().top, foot: hubs.getBoundingClientRect().bottom };
  }
  function near(s) { return s.top < innerHeight + NEAR_PX && s.foot > -NEAR_PX; }
  function arrived(s) { return s.top < innerHeight * ARRIVE && s.foot > innerHeight * (1 - ARRIVE); }
  function ease(x) { x = Math.max(0, Math.min(1, x)); return 1 - Math.pow(1 - x, 3); }
  function landing(t, L) { return 1 - ease((t - L * STEP_MS) / LAND_MS); }
  var TOTAL = 3 * STEP_MS + LAND_MS;

  var hold = null;
  if (window.debug && window.debug.flag('tree-layers')) {
    window.TreeLayers = {
      hold: function (v) { hold = v; if (sc) sc.kick(); },
      release: function () { hold = null; if (sc) sc.kick(); },
      scene: function () { return sc; }
    };
  }

  if (!window.LiquidGlass || !window.LiquidGlass.scene || !window.LiquidGlass.supported()) return;

  var level = new Map();
  var rows = [2, 3].reduce(function (all, L) {
    var sel = L === 2 ? '.exh-tree-pages > .exh-tree-item > .exh-tree-row' : '.exh-tree-children .exh-tree-row';
    tree.querySelectorAll(sel).forEach(function (el) { level.set(el, L); all.push(el); });
    return all;
  }, []);

  var panes = [].slice.call(hubs.querySelectorAll('.exh-tree-pages'));
  var PANE_TOP = -4;
  var items = [].slice.call(hubs.querySelectorAll(':scope > .exh-tree-hub-item'));

  var DEPTH = [0, 1, 2, 2.6];
  var RIM = 4, PANE_PAD = 5, PANE_RADIUS = 10, PIVOT = 0.85, PERSPECTIVE = 1800;

  function rgba(c) { var m = String(c).match(/[\d.]+/g) || [0, 0, 0, 0]; return [m[0] / 255, m[1] / 255, m[2] / 255, m[3] == null ? 1 : +m[3]]; }
  function pseudo(el, which, L) {
    var cs = getComputedStyle(el, which);
    if (cs.content === 'none' || cs.display === 'none') return null;
    var px = function (k) { return parseFloat(cs[k]) || 0; };
    var bb = cs.boxSizing === 'border-box';
    var w = px('width') + (bb ? 0 : px('borderLeftWidth') + px('borderRightWidth'));
    var h = px('height') + (bb ? 0 : px('borderTopWidth') + px('borderBottomWidth'));
    if (!(w > 0 && h > 0)) return null;

    return { el: el, L: L, dx: el.clientLeft + px('left'), dy: el.clientTop + px('top'), w: w, h: h,
      color: rgba(px('borderLeftWidth') ? cs.borderLeftColor : cs.borderTopColor) };
  }
  var joins = null;

  function flat() { return { tilt: 0, lv: [0, 1, 2, 3].map(function () { return { z: 0, glass: 0 }; }) }; }
  function parted(tilt, part) {
    var st = flat();
    st.tilt = Math.max(0, Math.min(MAX_TILT, tilt));
    st.lv.forEach(function (lv, L) {
      var k = Math.max(0, Math.min(1, part[L]));
      lv.z = -DEPTH[L] * Math.min(MAX_GAP, GAP) * k;
      lv.glass = L === 2 ? k : 0;
    });
    return st;
  }

  var sc = null;
  function camera(st) {
    if (!st.tilt && st.lv.every(function (lv) { return !lv.z; })) return null;
    var hb = sc.box(hubs), rb = sc.box(root);
    var cx = hb.x + hb.w / 2, cy = rb.y + (hb.y + hb.h - rb.y) * PIVOT;
    var P = new DOMMatrix([1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, -1 / PERSPECTIVE, 0, 0, 0, 1]);
    return new DOMMatrix().translate(cx, cy).multiply(P).rotate(st.tilt, 0, 0).translate(-cx, -cy);
  }
  function at(cam, lv, x, y, dz) {
    var t = new DOMMatrix().translate(x, y, lv.z + (dz || 0));
    return cam ? cam.multiply(t) : t;
  }
  function build(st) {
    var cam = camera(st), list = [];

    var order = [3, 2, 1, 0].sort(function (a, b) { return (st.lv[a].z - st.lv[b].z) || (b - a); });
    order.forEach(function (L) {
      var lv = st.lv[L];
      if (L === 2 && lv.glass >= 0.002) panes.forEach(function (ul) {
        var b = sc.box(ul);
        list.push({ glass: lv.glass, size: [b.w + 2 * PANE_PAD, b.h + PANE_TOP + PANE_PAD], radius: PANE_RADIUS, hit: false,
          m: at(cam, lv, b.x - PANE_PAD, b.y - PANE_TOP, -1),
          shadow: { strength: lv.glass, y: 8, blur: 24, alpha: 0.3 } });
      });
      joins.forEach(function (j) {
        if (j.L !== L) return;
        var b = sc.box(j.el);
        list.push({ fill: j.color, size: [j.w, j.h], radius: 0, hit: false, m: at(cam, lv, b.x + j.dx, b.y + j.dy) });
      });
      var shade = 1 - 0.04 * L * Math.min(1, -lv.z / MAX_GAP / Math.max(1, L));
      if (L === 0) list.push(entry(root, cam, lv, shade));
      else if (L === 1) { var e = entry(hubs, cam, lv, shade); e.hit = 'under'; list.push(e); }
      else rows.forEach(function (el) { if (level.get(el) === L) list.push(entry(el, cam, lv, shade)); });
      function entry(el, c, v, sh) {
        var e = { el: el };
        if (cam) { var b = sc.box(el); e.m = at(c, v, b.x, b.y); }
        if (sh < 0.999) e.shade = sh;
        return e;
      }
    });
    return list;
  }

  var drive = (function () {
    var t0 = null;
    function t(now) { return hold != null ? +hold : t0 == null ? 0 : now - t0; }
    return {
      play: function () { if (t0 == null) { t0 = performance.now(); if (sc) sc.kick(); } },
      finish: function () { hold = null; t0 = performance.now() - TOTAL - 1; if (sc) sc.kick(); },
      playing: function () { return t0 != null; },
      done: function (now) { return hold == null && t0 != null && now - t0 > TOTAL; },
      pose: function (now) {
        var x = t(now);
        return parted(TILT * (1 - ease(x / TOTAL)), [0, 1, 2, 3].map(function (L) { return landing(x, L); }));
      },
      busy: function (now) { return hold == null && t0 != null && now - t0 <= TOTAL + 50; }
    };
  })();

  function frame(now) {
    if (!sc || !joins) return undefined;
    if (drive.done(now)) { setTimeout(handBack, 0); return build(flat()); }
    return build(drive.pose(now));
  }

  function focusInside() { var a = document.activeElement; return !!a && (root.contains(a) || hubs.contains(a)); }

  function mount() {
    if (sc || !wide.matches || still.matches || focusInside()) return;

    var H0 = hubs.getBoundingClientRect().bottom - root.getBoundingClientRect().top, hubsH0 = hubs.offsetHeight;
    tree.style.setProperty('--exh-tree-layers-trim', (H0 - Math.ceil(H0 - 0.001)).toFixed(3) + 'px');
    sc = window.LiquidGlass.scene({
      before: root,
      className: 'exh-tree-layers',
      children: [root, hubs],
      pieces: rows,
      bleed: BLEED,
      size: function () { return { w: hubs.offsetWidth, h: H0 + hubs.offsetHeight - hubsH0 }; },
      glassRim: RIM,
      frame: function (now) { return frame(now); },
      busy: function (now) { return drive.busy(now); },
      onLive: function () {
        tree.classList.add('is-layers');

        if (!drive.playing() && arrived(span())) drive.finish();
      },
      onDemote: function () { sc = null; canvasEl = null; unmark(); }
    });
    if (!sc) return;
    canvasEl = sc.canvas;
    joins = [pseudo(root, '::after', 0)].concat(items.reduce(function (all, it) {
      return all.concat([pseudo(it, '::before', 1), pseudo(it, '::after', 1)]);
    }, [])).filter(Boolean);
    sc.pose(build(drive.pose(performance.now())));
  }

  function unmark() { tree.classList.remove('is-layers'); tree.style.removeProperty('--exh-tree-layers-trim'); }

  var spent = false;
  function handBack() {
    if (!sc) return;
    var a = document.activeElement, inside = focusInside();
    sc.handBack();
    sc = null; canvasEl = null; joins = null;
    unmark();
    if (inside && document.activeElement !== a && a.focus) a.focus({ preventScroll: true });
    if (drive.playing()) spent = true;
  }

  function check() {
    if (spent) return;
    var s = span();
    if (!sc) { if (near(s) && !arrived(s)) mount(); return; }
    if (arrived(s)) drive.play();
    else if (!near(s) && !drive.playing()) handBack();
  }
  var queued = false;
  function soon() { if (!queued) { queued = true; requestAnimationFrame(function () { queued = false; check(); }); } }
  addEventListener('scroll', soon, { passive: true });

  ['pointerdown', 'keydown', 'focusin'].forEach(function (type) {
    tree.addEventListener(type, function () { if (sc) drive.finish(); }, true);
  });

  function relayout() { if (sc) { drive.finish(); spent = true; handBack(); } }

  var treeW = tree.offsetWidth;
  new ResizeObserver(function () {
    if (tree.offsetWidth !== treeW) { treeW = tree.offsetWidth; relayout(); }
  }).observe(tree);
  wide.addEventListener('change', relayout);
  still.addEventListener('change', relayout);

  if (arrived(span())) spent = true;
  check();
})();
