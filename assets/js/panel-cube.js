

(function () {
  'use strict';

  var LG = window.LiquidGlass;
  if (!LG || !LG.cube || !LG.supported()) return;
  var panel = document.querySelector('.pnl[data-pnl-cube]');
  var list = panel && panel.querySelector(':scope > ol.pnl-states');
  if (!list) return;
  var lis = Array.prototype.filter.call(list.children, function (li) {
    return li.matches('.pnl-state') && li.querySelector(':scope > .pnl-box');
  });
  if (lis.length < 2) return;
  var boxes = lis.map(function (li) { return li.querySelector(':scope > .pnl-box'); });
  var whys = lis.map(function (li) { return li.querySelector(':scope > .pnl-why'); });
  var n = boxes.length;

  var CALM = '(prefers-reduced-motion: reduce)';
  var EDGE_MIN = 360, EDGE_MAX = 440;
  var OVER = 0.08;
  var SWING = 0.21;
  var SPARE = 8;
  var TWIST_MS = 720;
  var HOLD = 0.56;
  var FOLLOW_MS = 110;
  var CATCH_MS = 420;
  var REST_MS = 220;
  var NOTE_GAP = 64;

  function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }
  function smooth(x) { x = clamp(x, 0, 1); return x * x * (3 - 2 * x); }
  function ease(x) { return LG.util.easeInOut(clamp(x, 0, 1)); }
  var WS = window.WalkthroughShared;
  function chrome() { return WS && WS.chromeOffset ? WS.chromeOffset() : 108; }
  function screenH() { return WS && WS.stableViewportH ? WS.stableViewportH() : window.innerHeight; }

  function plan() {
    if (matchMedia(CALM).matches) return null;
    var card = boxes[0].getBoundingClientRect();
    var note = whys.filter(Boolean)[0];
    if (!note || getComputedStyle(lis[0]).display !== 'grid') return null;
    var noteH = 0;
    whys.forEach(function (w) { if (w) noteH = Math.max(noteH, w.offsetHeight); });
    var room = screenH() - chrome();
    var words = card.right - boxes[0].querySelector(':scope > .pnl-text').getBoundingClientRect().right;
    var tall = (room - 34 - NOTE_GAP - noteH) / 1.15;
    var wide = (document.documentElement.clientWidth - card.right + words + SPARE) / (1.26 + SWING);
    var S = 2 * Math.floor(Math.min(EDGE_MAX, tall, wide) / 2);
    if (S < EDGE_MIN) return null;
    var m = LG.cube.metrics(S);
    var over = Math.round(S * OVER);
    var g = {
      S: S, m: m, over: over, card: card, words: words,
      aside: Math.max(0, Math.round(over + S * SWING - words - SPARE)),
      left: m.side + 4,
      above: m.up + 4,
      below: NOTE_GAP - 4
    };
    g.W = g.left + S + m.side + g.aside;
    g.H = g.above + S + g.below;

    var whole = g.above + S + NOTE_GAP + noteH;
    g.face = Math.round(chrome() + g.above + Math.max(4, (room - whole) / 2));
    return g;
  }

  var live = null, failed = false;

  function near() {
    var r = list.getBoundingClientRect(), h = screenH();
    return r.bottom > -1.5 * h && r.top < 2.5 * h;
  }
  function mount() {
    if (live || failed || !near()) return;
    var g = plan();
    if (g) live = cube(g, function () { failed = true; unmount(); });
  }
  function unmount() {
    var m = live;
    live = null;
    if (m) m.destroy();
  }

  function remount() { unmount(); mount(); }

  document.fonts.ready.then(function () {
    new IntersectionObserver(function (es) {
      if (es[es.length - 1].isIntersecting) mount();
    }, { rootMargin: '150% 0px' }).observe(list);
    if (WS && WS.viewport && WS.viewport.onChange) WS.viewport.onChange(remount);
    else window.addEventListener('resize', remount);
  });

  panel.pnlCube = {
    state: function () { return live ? live.state() : null; },
    to: function (i, f) { return live ? live.to(i, f) : 0; }
  };

  function holder() {
    var held = false, shown = -1, landed = false;
    function light() {
      lis.forEach(function (li, k) {
        var on = held && k === shown && !!whys[k];
        li.classList.toggle('is-on', on);
        boxes[k].classList.toggle('is-on', on && landed);
      });
    }
    function release() {
      held = false;
      light();
      if (!panel.hasAttribute('data-pnl-focus-held')) return;
      panel.removeAttribute('data-pnl-focus-held');
      panel.dispatchEvent(new Event('pnl-focus:release'));
    }
    return {

      band: function () {
        var r = list.getBoundingClientRect(), h = screenH();
        var on = r.top < h * 0.6 && r.bottom > h * 0.3;
        if (on === held) return;
        held = on;
        if (on) { panel.setAttribute('data-pnl-focus-held', ''); light(); }
        else release();
      },
      show: function (i, flat) {
        if (i === shown && flat === landed) return;
        shown = i; landed = flat;
        if (held) light();
      },
      release: release
    };
  }

  function copy(el) {
    var c = el.cloneNode(true);
    [c].concat(Array.prototype.slice.call(c.querySelectorAll('[id], .is-on'))).forEach(function (e) {
      e.removeAttribute('id');
      e.classList.remove('is-on');
    });
    c.inert = true;
    return c;
  }

  function face(box) {
    var c = copy(box), img = c.querySelector(':scope > .pnl-tile');
    if (img) c.style.setProperty('--pnl-cube-art', 'url("' + (img.currentSrc || img.src) + '")');
    return c;
  }

  function cube(g, fail) {
    var S = g.S, focus = holder();
    var lr = list.getBoundingClientRect();
    var Lh = lr.height, tops = [], heights = [], names = [];
    boxes.forEach(function (b, i) {
      var r = lis[i].getBoundingClientRect(), name = b.querySelector(':scope > .pnl-h'), range = document.createRange();
      range.selectNodeContents(name);
      var t = range.getBoundingClientRect();
      tops.push(r.top - lr.top);
      heights.push(r.height);

      names.push({ x: t.right - g.card.left + 14, y: t.top + t.height / 2 - r.top });
    });

    var lead = 40, tail = NOTE_GAP - 4;
    var line0 = 110, line1 = S - 20;
    var RUN = Lh + lead - S - tail;
    function run() {
      var f = clamp((g.face + lead - list.getBoundingClientRect().top) / RUN, 0, 1);
      return line0 - lead + f * (RUN + line1 - line0);
    }
    function runTop(y) {
      return g.face + lead - clamp((y - line0 + lead) / (RUN + line1 - line0), 0, 1) * RUN;
    }

    function place() {
      var y = run();
      for (var i = n - 1; i > 0; i--) {
        var w = (1 - HOLD) / 2 * Math.min(heights[i - 1], heights[i]);
        if (y >= tops[i] + w) return i;
        if (y > tops[i] - w) return i - 1 + (y - (tops[i] - w)) / (2 * w);
      }
      return 0;
    }

    var vars = {
      edge: S + 'px', inset: g.m.inset + 'px', gap: g.m.gap + 'px', rows: n,
      top: g.face - g.above + 'px', rise: -(lead + g.above) + 'px',
      left: -(g.over + g.left + parseFloat(getComputedStyle(lis[0]).columnGap)) + 'px',
      note: g.face + S + NOTE_GAP + 'px', 'note-rise': S + NOTE_GAP - lead + 'px'
    };
    Object.keys(vars).forEach(function (k) { panel.style.setProperty('--pnl-cube-' + k, vars[k]); });
    boxes.forEach(function (b, i) {
      b.style.setProperty('--pnl-cube-row', i + 1);
      b.style.setProperty('--pnl-cube-h', heights[i] + 'px');
      b.style.setProperty('--pnl-lead-x', names[i].x + 'px');
      b.style.setProperty('--pnl-lead-y', names[i].y + 'px');
    });

    var faces = boxes.map(face);

    var shown = 0, target = 0, mv = null, sc = null, gone = false;
    var pos = 0, aim = 0, lastNow = 0, moved = -1e9, ties = [];

    function twisted(from, to, u) {
      var dir = to > from ? 1 : -1, show = { front: faces[from] };
      show[dir > 0 ? 'left' : 'right'] = faces[to];
      tie([[from, 1 - smooth(u / 0.4)], [to, smooth((u - 0.6) / 0.4)]]);
      return {
        show: show, glow: { top: glow(from, to, smooth(u)) },
        twist: { top: 90 * dir * ease(u / 0.58), bottom: 90 * dir * ease((u - 0.42) / 0.58) },
        aside: g.aside * smooth(u / 0.3) * smooth((1 - u) / 0.3)
      };
    }
    function rest(i) { tie([[i, 1]]); return { show: { front: faces[i] }, glow: { top: glow(i) } }; }

    function glow(from, to, mix) {
      return { from: faces[from], to: to == null ? null : faces[to], mix: mix || 0, at: [0.25, 0.25], reach: 0.07, blur: 5 };
    }

    function tie(next) {
      ties.forEach(function (t) {
        if (!next.some(function (k) { return k[0] === t[0]; })) boxes[t[0]].style.removeProperty('--pnl-lead');
      });
      next.forEach(function (t) { boxes[t[0]].style.setProperty('--pnl-lead', t[1].toFixed(4)); });
      ties = next;
    }

    function around(games) {
      var out = [];
      games.forEach(function (i) {
        [i - 1, i, i + 1].forEach(function (k) { if (k >= 0 && k < n && out.indexOf(faces[k]) === -1) out.push(faces[k]); });
      });
      return out;
    }

    function timed(now) {
      var u = clamp((now - mv.t0) / TWIST_MS, 0, 1);
      if (u < 1) return twisted(mv.from, mv.to, u);
      pos = shown = mv.to;
      mv = null;
      return null;
    }

    function frame(now) {
      var p = null, i;
      var dt = clamp(now - lastNow, 1, 50);
      lastNow = now;
      aim = place();
      target = Math.round(aim);
      if (mv) p = timed(now);
      if (!mv && !p) {

        if (now - moved > REST_MS) aim = target;
        if (Math.abs(aim - pos) > 1.25) {

          var edge = aim > pos ? Math.ceil(pos - 1e-3) : Math.floor(pos + 1e-3);
          if (Math.abs(edge - pos) > 0.004) aim = edge;
          else {
            pos = shown = edge;
            aim = target;
            if (sc.ready(faces[target])) { mv = { from: edge, to: target, t0: now }; p = timed(now); }
            else aim = pos;
          }
        }
        if (!mv) {

          i = aim > pos ? Math.floor(pos + 1e-3) + 1 : Math.ceil(pos - 1e-3) - 1;
          if (pos === Math.round(pos) && aim !== pos && i >= 0 && i < n && !sc.ready(faces[i])) aim = pos;

          var gap = aim - pos, step = Math.max(Math.abs(gap) * (1 - Math.exp(-dt / FOLLOW_MS)), dt / CATCH_MS);
          pos = Math.abs(gap) <= step ? aim : pos + (gap > 0 ? step : -step);
          i = Math.floor(pos);
          shown = Math.round(pos);
          p = pos === i ? rest(i) : twisted(i, i + 1, pos - i);
        }
      }
      focus.show(mv ? mv.to : shown, !mv && pos === shown);
      p.keep = around([Math.floor(pos), Math.min(n - 1, Math.ceil(pos)), target]);
      return p;
    }

    panel.classList.add('pnl--cube');
    sc = LG.cube({
      before: lis[0],
      className: 'pnl-cube-stage',
      decorative: true,
      faces: faces,
      edge: S,
      size: { w: g.W, h: g.H },
      center: [g.left + S / 2, g.above + S / 2],
      shadowFrom: g.left + g.over - g.words,
      drawOnPaint: false,
      frame: frame,
      busy: function (now) {
        return !!mv || target !== shown || aim !== pos || (pos !== Math.round(pos) && now - moved <= REST_MS + 50);
      },
      onLive: function () {

        var r = sc.canvas.getBoundingClientRect(), vh = screenH();
        panel.classList.toggle('pnl--cube-fade', r.top < vh * 0.7 && r.bottom > vh * 0.3);
        panel.classList.add('pnl--cube-on');
      },
      onDemote: function () { if (!gone) fail(); }
    });
    if (!sc) { undo(); fail(); return null; }
    pos = aim = shown = target = Math.round(place());
    focus.band();
    focus.show(shown, true);

    sc.surface.listen(window, 'scroll', function () { moved = performance.now(); focus.band(); sc.kick(); }, { passive: true });

    function undo() {
      panel.classList.remove('pnl--cube', 'pnl--cube-on', 'pnl--cube-fade');
      [panel].concat(boxes).forEach(function (el) {
        Array.prototype.slice.call(el.style).forEach(function (k) { if (/^--pnl-(cube|lead)/.test(k)) el.style.removeProperty(k); });
        if (el.getAttribute('style') === '') el.removeAttribute('style');
      });
      focus.release();
    }

    return {
      state: function () { return { shown: shown, target: target, pos: pos, moving: !!mv || pos !== Math.round(pos) }; },
      to: function (i, f) { return list.getBoundingClientRect().top - runTop(tops[i] + heights[i] * (f == null ? 0.5 : f)); },
      destroy: function () { gone = true; sc.destroy(); undo(); }
    };
  }
})();
