

(function () {
  'use strict';

  var reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  var DESK_W = 1120;
  var CANCEL = { cancelled: true };
  var LANG = 'lang=en';
  var SVG = 'http://www.w3.org/2000/svg';

  var MOVE_MS = 560;
  var FADE_MS = 170;
  var CAM_CAP = 1.12;
  var CAM_MIN = 1.12;
  var CAM_FLOOR = 1.35;
  var LENS_MIN = 0.8;
  var LENS_W = 0.46, LENS_H = 0.54;
  var LENS_AREA = 0.6;
  var TRAIL_MS = 95;
  var READ_CPS = 18, READ_MIN = 2200;
  var CAP_W = 240, CAP_H = 64;
  var BAR_H = 76;
  var FADE_PX = 24;
  var tours = 0;
  var LAND_MS = 220;

  var PHONE = window.matchMedia('(max-width: 600px)');
  var FINGER = window.matchMedia('(pointer: coarse), (max-width: 600px)');
  var SETTLE_MS = 260, END_MS = 700;

  var PASS = window.location.search.replace(/^\?/, '');

  function withLang(href) {
    var hash = '', at = href.indexOf('#');
    if (at > -1) { hash = href.slice(at); href = href.slice(0, at); }
    var add = [/[?&]lang=/.test(href) ? '' : LANG, PASS].filter(Boolean).join('&');
    if (add) href += (href.indexOf('?') > -1 ? '&' : '?') + add;
    return href + hash;
  }

  var INDEX = /^(\.\/|index\.html)(?=[?#]|$)/;

  var PAGE_HREF = /^(\.\/|[a-z0-9-]+\.html)([?#].*)?$/i;
  function clamp(v, lo, hi) { return hi < lo ? (lo + hi) / 2 : Math.min(hi, Math.max(lo, v)); }
  function readMs(text) { return Math.max(READ_MIN, text.length / READ_CPS * 1000) + 240; }

  function keyMs(ch, i) { return 30 + (ch === ' ' ? 34 : 0) + (i * 7 % 4) * 7; }
  function typeMs(text) {
    for (var i = 0, ms = 0; i < text.length; i++) ms += keyMs(text.charAt(i), i);
    return ms;
  }

  function cost(a) {
    if (a.wait !== undefined) return a.wait;
    if (a.caption) return readMs(a.caption) + 200;
    if (a.zoom) return 300;
    if (a.scroll) return 800;
    if (a.type) return 1310 + typeMs(a.text);
    return a.click ? 1380 : 760;
  }

  function start(root) {
    var screen = root.querySelector('[data-tour-screen]');
    var frame = root.querySelector('[data-tour-frame]');
    var cursor = root.querySelector('[data-tour-cursor]');
    var yours = root.querySelector('[data-tour-yours]');
    var play = root.querySelector('[data-tour-play]');
    var fileEl = root.querySelector('[data-tour-file]');
    var live = root.querySelector('.tour-live');
    var rail = root.querySelector('.tour-rail');
    var stepBtns = Array.prototype.slice.call(root.querySelectorAll('[data-tour-step]'));
    var notes = Array.prototype.slice.call(root.querySelectorAll('[data-tour-note]'));
    var jumps = Array.prototype.slice.call(root.querySelectorAll('[data-tour-jump]'));
    var base = root.getAttribute('data-tour-base');
    var dim = root.querySelector('[data-tour-dim]');
    var dimPath = dim && dim.querySelector('path');
    var lens = root.querySelector('[data-tour-lens]');
    var copy = root.querySelector('[data-tour-lens-frame]');
    var lensCursor = root.querySelector('[data-tour-lens-cursor]');
    var cap = root.querySelector('[data-tour-caption]');
    var capText = root.querySelector('[data-tour-caption-text]');
    var endCard = root.querySelector('[data-tour-end]');
    if (!screen || !frame || !cursor || !stepBtns.length) return;

    var zoomMode = dim && cap && endCard ? root.getAttribute('data-tour-zoom') || '' : '';

    var steps = stepBtns.map(function (b) {
      return { page: b.getAttribute('data-tour-page'), via: b.getAttribute('data-tour-via'),
        actions: JSON.parse(b.getAttribute('data-tour-actions') || '[]') };
    });
    var run = null;
    var pace = null;
    var mode = 'idle';
    var at = 0;
    var scale = 1;
    var seen = false;
    var inView = false;
    var autoPaused = false;

    var desk = true;
    var view = { s: 1, x: 0, y: 0 };
    var zoomed = false;
    var held = null;
    var part = null;
    var partGone = false;
    var partNew = false;
    var lit = null;
    var litOn = false;
    var spot = null;
    var litPart = null;
    var blendTo = 0;
    var stillAt = 0;
    var lastTick = 0, lastCursor = null, raf = 0;
    var lensHold = true;
    var copyUrl = '', copyReady = false, copyDirty = false;
    var dirty = false;
    var riding = false;
    var careted = null;
    var rings = [], bars = [], fades = null;

    function paint() {
      frame.style.transform = !desk ? 'none'
        : 'translate(' + view.x.toFixed(1) + 'px,' + view.y.toFixed(1) + 'px) scale(' + view.s.toFixed(5) + ')';
    }
    function fit() {
      var w = screen.clientWidth, h = screen.clientHeight;

      desk = w >= 560 && !PHONE.matches;
      scale = desk ? w / DESK_W : 1;
      frame.style.width = desk ? DESK_W + 'px' : '100%';
      frame.style.height = Math.round(h / scale) + 'px';
      if (!zoomMode) { frame.style.transform = desk ? 'scale(' + scale + ')' : 'none'; return; }
      screen.classList.toggle('is-phone', !desk);
      screen.classList.toggle('is-loupe', loupe());
      if (copy) { copy.style.width = DESK_W + 'px'; copy.style.height = frame.style.height; }
      wide(true);
      if (mode !== 'free') matchCopy();
      layout(true);
    }
    function win() { return frame.contentWindow; }
    function doc() { try { return frame.contentDocument; } catch (e) { return null; } }

    function src(href) { return base + withLang(href.replace(INDEX, '')); }

    function file() {
      try {
        var f = win().location.pathname.split('/').pop();
        return !f ? 'index.html' : f.indexOf('.') > -1 ? f : f + '.html';
      } catch (e) { return ''; }
    }
    function find(sel) {
      var d = doc(), el = null;
      try { el = d && d.querySelector(sel); } catch (e) { el = null; }
      return el && el.getClientRects().length ? el : null;
    }

    function boxOf(els) {
      var b = null;
      els.forEach(function (el) {
        if (!el.isConnected || !el.getClientRects().length) return;
        var r = el.getBoundingClientRect();
        b = b ? { left: Math.min(b.left, r.left), top: Math.min(b.top, r.top), right: Math.max(b.right, r.right), bottom: Math.max(b.bottom, r.bottom) }
          : { left: r.left, top: r.top, right: r.right, bottom: r.bottom };
      });
      if (b) { b.width = b.right - b.left; b.height = b.bottom - b.top; }
      return b;
    }

    function adopt() {
      var d = doc();

      if (!d || d.__tourAdopted || d.URL === 'about:blank') return;
      d.__tourAdopted = true;
      d.addEventListener('click', function (e) {
        var a = e.target && e.target.closest ? e.target.closest('a[href]') : null;
        if (!a) return;
        var href = a.getAttribute('href');
        if (PAGE_HREF.test(href)) {
          e.preventDefault();
          win().location.replace(src(href));
        } else if (!/^#/.test(href)) {
          e.preventDefault();
          if (live) window.open(new URL(href, live.href).href, '_blank', 'noopener');
        } else {

          e.preventDefault();
          var to = href.length > 1 ? d.getElementById(decodeURIComponent(href.slice(1))) : null;
          if (to) {
            to.scrollIntoView();
            if (!to.hasAttribute('tabindex')) to.setAttribute('tabindex', '-1');
            to.focus({ preventScroll: true });
          }
        }
      }, true);
      if (fileEl) fileEl.textContent = file();

      if (mode === 'free') {

        if (zoomed) { part = null; wide(true); }
        var here = file();
        if (steps[at].page !== here) {
          for (var i = 0; i < steps.length; i++) if (steps[i].page === here) { show(i); break; }
        }

        var chip = marked();
        if (chip && !on(chip.getAttribute('data-tour-jump'))) mark(null);
      }
      if (!zoomMode) return;

      dirty = false;
      ['pointerdown', 'keydown', 'input'].forEach(function (type) {
        d.addEventListener(type, function (e) { if (e.isTrusted) dirty = true; }, true);
      });
      if (mode !== 'free') matchCopy();
    }
    frame.addEventListener('load', adopt);

    function wide(now) {
      var was = zoomed;
      if (now) frame.style.transition = 'none';
      view = { s: scale, x: 0, y: 0 };
      zoomed = false;
      paint();
      if (now) { void frame.offsetWidth; frame.style.transition = ''; }
      follow();
      return was;
    }

    function viewOn(s, r, ax, ay) {
      var w = screen.clientWidth, h = screen.clientHeight;
      var x = ax < 0 ? 14 - r.left * s : ax > 0 ? w - 14 - r.right * s : w / 2 - (r.left + r.width / 2) * s;
      var y = r.height * s > h - 24 ? 12 - r.top * s : ay < 0 ? 14 - r.top * s : ay > 0 ? h - 14 - r.bottom * s : h / 2 - (r.top + r.height / 2) * s;
      return { s: s, x: Math.min(0, Math.max(w - frame.offsetWidth * s, x)), y: Math.min(0, Math.max(h - frame.offsetHeight * s, y)) };
    }

    function roomy(r, v) {
      var w = screen.clientWidth, h = screen.clientHeight;
      var l = Math.max(0, r.left * v.s + v.x - 6), t = Math.max(0, r.top * v.s + v.y - 6);
      var rt = Math.min(w, r.right * v.s + v.x + 6), b = Math.min(h, r.bottom * v.s + v.y + 6);
      return Math.max(l, w - rt) >= CAP_W + 30 || Math.max(t, h - b) >= CAP_H + 30;
    }
    function setView(v) {
      view = v;
      zoomed = true;
      paint();
      follow();
    }

    function moveIn(els) {
      var r = boxOf(els), w = screen.clientWidth, h = screen.clientHeight;
      if (!r) { wide(); return; }
      var s = Math.min(CAM_CAP, (w - 28) / r.width, Math.max((h - 28) / r.height, scale * CAM_FLOOR));
      if (s < scale * CAM_MIN) { wide(); return; }
      var aims = [[0, 0], [-1, 0], [1, 0], [0, -1], [0, 1]], pick = null;
      for (var z = s; !pick && z >= scale * CAM_MIN; z *= 0.96) {
        for (var i = 0; i < aims.length && !pick; i++) {
          var v = viewOn(z, r, aims[i][0], aims[i][1]);
          if (roomy(r, v)) pick = v;
        }
      }
      setView(pick || viewOn(s, r, 0, 0));
    }

    function covers(el) {
      if (!zoomed) return true;
      var r = el.getBoundingClientRect(), w = screen.clientWidth, h = screen.clientHeight, m = 14;
      var l = r.left * view.s + view.x, t = r.top * view.s + view.y;
      return l >= m && t >= m && l + r.width * view.s <= w - m && t + r.height * view.s <= h - m;
    }

    function attend(el, token) {
      if (part && !part.some(function (p) { return p.contains(el); })) {
        part = null;
        hideCaption();
        return wide() ? sleep(MOVE_MS, token) : Promise.resolve();
      }
      if (covers(el)) return Promise.resolve();
      setView(viewOn(view.s, el.getBoundingClientRect(), 0, 0));
      return sleep(MOVE_MS, token);
    }

    function bar() {
      var d = doc(), w = win();
      if (!d || !d.body) return 0;
      if (d.__tourBar === undefined || d.__tourBarAt !== w.innerWidth) {
        d.__tourBar = 0;
        d.__tourBarAt = w.innerWidth;
        for (var i = 0, kids = d.body.children; i < kids.length; i++) {
          var pos = w.getComputedStyle(kids[i]).position, r = kids[i].getBoundingClientRect();
          if ((pos === 'sticky' || pos === 'fixed') && r.top < 2 && r.bottom > 0 && r.height < w.innerHeight / 2) d.__tourBar = Math.max(d.__tourBar, r.bottom);
        }
      }
      return d.__tourBar;
    }
    function headH() { return bar() + (desk ? 18 : 8); }
    function footH() { return desk ? 0 : BAR_H; }

    function band() {
      var top = headH(), bottom = win().innerHeight - (desk ? 40 : 8) - footH();
      if (zoomed) {
        top = Math.max(top, (14 - view.y) / view.s);
        bottom = Math.min(bottom, (screen.clientHeight - 14 - view.y) / view.s);
      }
      return { top: top, bottom: bottom };
    }
    function pinned(el) {
      for (var w = win(); el && el.nodeType === 1; el = el.parentElement) {
        var pos = w.getComputedStyle(el).position;
        if (pos === 'sticky' || pos === 'fixed') return true;
      }
      return false;
    }

    async function scrollPage(top, token, jump) {
      var w = win(), d = doc();
      top = clamp(top, 0, Math.max(0, d.documentElement.scrollHeight - w.innerHeight));
      if (Math.abs(top - w.scrollY) < 2) return;
      dirty = true;
      riding = !!held && !cursor.hidden;
      if (riding) cursor.style.transition = 'none';
      w.scrollTo({ top: top, behavior: jump ? 'instant' : reduce ? 'auto' : 'smooth' });
      try { await rest(token); } finally {
        if (riding) {
          riding = false;
          follow();
          void cursor.offsetWidth;
          cursor.style.transition = '';
        }
      }
    }
    async function rest(token) {
      var w = win(), last = w.scrollY;
      for (var t = 0, quiet = 0; quiet < 2 && t < 1300; t += 60) {
        await sleep(60, token);
        if (Math.abs(w.scrollY - last) < 0.5) quiet++; else { quiet = 0; last = w.scrollY; }
      }
    }

    function bring(els, token, jump) {
      var w = win(), r = boxOf(els), top = headH(), room = w.innerHeight - top - (jump ? 0 : footH());
      if (!r) return Promise.resolve();
      var fits = r.height < room - 24;
      var want = fits ? top + (room - r.height) / 2 : top + 12;
      var slack = fits && !(zoomMode === 'camera' && desk) ? Math.max(8, (room - r.height) / 2 - 28) : 8;
      return Math.abs(r.top - want) <= slack ? Promise.resolve() : scrollPage(w.scrollY + r.top - want, token, jump);
    }
    function light(els) {
      part = els;
      partNew = true;
      lensHold = false;
    }

    async function zoomTo(target, token, to) {
      var els = target === 'out' ? [] : [find(target), to ? find(to) : null].filter(Boolean);
      partGone = target !== 'out' && !els.length;
      if (!els.length) {
        part = null;
        if (wide()) await sleep(MOVE_MS, token);
        return;
      }

      var r = boxOf(els);
      if (!r) {
        await sleep(250, token);
        els = [find(target), to ? find(to) : null].filter(Boolean);
        r = els.length ? boxOf(els) : null;
      }
      if (!r) {
        partGone = true;
        part = null;
        if (wide()) await sleep(MOVE_MS, token);
        return;
      }
      var shown = r.top < win().innerHeight + 80 && r.bottom > bar() - 80;
      if (shown) light(els);
      await bring(els, token);
      if (!shown) light(els);
      if (zoomMode === 'camera' && desk) moveIn(els);
    }

    function loupe() { return zoomMode === 'loupe' && desk && !!lens && !!copy && !!lensCursor; }
    function cursorAt() {
      if (cursor.hidden) return null;
      var m = new DOMMatrixReadOnly(getComputedStyle(cursor).transform);
      return { x: m.m41, y: m.m42 };
    }
    function partBox() { return part ? boxOf(part) : null; }

    function partAim(now, snap) {
      var r = partBox(), w = win(), pad = 6, v = { s: 1, x: 0, y: 0 };
      if (!r) { spot = null; return null; }
      var to = { x: r.left + w.scrollX, y: r.top + w.scrollY, w: r.width, h: r.height };
      if (part !== litPart) {
        litPart = part;
        blendTo = spot && litOn ? now + 520 : 0;
      }
      if (!spot || snap || reduce || now > blendTo) spot = to; else {
        var k = 1 - Math.exp(-(now - lastTick) / TRAIL_MS);
        ['x', 'y', 'w', 'h'].forEach(function (key) { spot[key] += (to[key] - spot[key]) * k; });
      }
      if (desk) {
        var m = new DOMMatrixReadOnly(getComputedStyle(frame).transform);
        v = { s: m.a, x: m.m41, y: m.m42 };
      }
      return { x: (spot.x - w.scrollX) * v.s + v.x - pad, y: (spot.y - w.scrollY) * v.s + v.y - pad, w: spot.w * v.s + 2 * pad, h: spot.h * v.s + 2 * pad, wx: 0, wy: 0, p: 1, r: 9 };
    }

    function lensAim(W, H) {

      var b = lensBox(W, H, H - 20);
      return !b || Math.max(b.x, W - b.x - b.w) >= CAP_W + 30 || Math.max(b.y, H - b.y - b.h) >= CAP_H + 30 ? b : lensBox(W, H, H * LENS_H);
    }
    function lensBox(W, H, maxH) {
      var c = cursorAt(), r = partBox(), m = 10, pad = 8;
      var fw = frame.offsetWidth, fh = frame.offsetHeight, maxW = W - 2 * m, area = W * H * LENS_AREA;
      var q = c ? { x: c.x / scale, y: c.y / scale } : null;
      var p = 1, ww = Math.min(W * LENS_W, fw), wh = Math.min(H * LENS_H, fh), v = null;
      if (r) {

        var roof = r.bottom > bar() + 40 ? bar() : 0;
        v = { left: Math.max(r.left - pad, 0), top: Math.max(r.top - pad, roof), right: Math.min(r.right + pad, fw), bottom: Math.min(r.bottom + pad, fh) };
        if (v.right - v.left < 40 || v.bottom - v.top < 40) v = null;
      }
      if (!v && !q) return null;
      if (v) {
        var nw = v.right - v.left, nh = v.bottom - v.top;
        var whole = Math.min(1, maxW / nw, maxH / nh, Math.sqrt(area / (nw * nh)));
        if (whole >= LENS_MIN) { p = whole; ww = nw; wh = nh; } else {
          ww = Math.min(nw, maxW);
          wh = Math.min(nh, maxH);
          var over = ww * wh / area;
          if (over > 1) {
            if (wh < nh && ww >= nw) wh /= over;
            else if (ww < nw && wh >= nh) ww /= over;
            else { ww /= Math.sqrt(over); wh /= Math.sqrt(over); }
          }
        }
      }

      function middle(fx, fy) {
        return v ? { x: clamp(fx, v.left + ww / 2, v.right - ww / 2), y: clamp(fy, v.top + wh / 2, v.bottom - wh / 2) }
          : { x: clamp(fx, ww / 2, fw - ww / 2), y: clamp(fy, wh / 2, fh - wh / 2) };
      }

      var at = v ? middle(v.left, v.top) : null;
      if (at && partNew && q && Math.abs(q.x - at.x) <= ww / 2 && Math.abs(q.y - at.y) <= wh / 2) partNew = false;
      if (q && !(at && partNew)) at = middle(q.x, q.y);
      var lw = ww * p, lh = wh * p;
      return { x: clamp(at.x * scale - lw / 2, m, W - m - lw), y: clamp(at.y * scale - lh / 2, m, H - m - lh), w: lw, h: lh, wx: at.x - ww / 2, wy: at.y - wh / 2, p: p, r: 12 };
    }

    function fadesMake() {
      var defs = document.createElementNS(SVG, 'defs'), id = 'tour-fade-' + (++tours) + '-';
      fades = {};
      [['t', 0, 1, 0, 0], ['b', 0, 0, 0, 1], ['l', 1, 0, 0, 0], ['r', 0, 0, 1, 0]].forEach(function (f) {
        var g = document.createElementNS(SVG, 'linearGradient'), rect = document.createElementNS(SVG, 'rect');
        g.setAttribute('id', id + f[0]);
        ['x1', 'y1', 'x2', 'y2'].forEach(function (k, i) { g.setAttribute(k, f[i + 1]); });
        [0, 1].forEach(function (end) {
          var stop = document.createElementNS(SVG, 'stop');
          stop.setAttribute('offset', end);
          stop.setAttribute('stop-opacity', end);
          g.appendChild(stop);
        });
        defs.appendChild(g);
        rect.setAttribute('class', 'tour-dim-fade');
        rect.setAttribute('fill', 'url(#' + id + f[0] + ')');
        rect.setAttribute('visibility', 'hidden');
        fades[f[0]] = rect;
      });
      dim.appendChild(defs);
      Object.keys(fades).forEach(function (k) { dim.appendChild(fades[k]); });
    }
    function fade(k, on, x, y, w, h) {
      var rect = fades[k];
      rect.setAttribute('visibility', on && w > 0 && h > 0 ? 'visible' : 'hidden');
      if (!on) return;
      rect.setAttribute('x', x.toFixed(1));
      rect.setAttribute('y', y.toFixed(1));
      rect.setAttribute('width', Math.max(0, w).toFixed(1));
      rect.setAttribute('height', Math.max(0, h).toFixed(1));
    }

    function cuts(W, H) {
      var r = litOn ? partBox() : null, none = { t: false, b: false, l: false, r: false };
      if (!r) return none;
      if (!loupe()) return { t: lit.y < -8, b: lit.y + lit.h > H + 8, l: lit.x < -8, r: lit.x + lit.w > W + 8 };
      if (lit.wy > r.bottom || lit.wy + lit.h / lit.p < r.top) return none;
      return { t: lit.wy > r.top - 4, b: lit.wy + lit.h / lit.p < r.bottom + 4, l: lit.wx > r.left - 4, r: lit.wx + lit.w / lit.p < r.right + 4 };
    }
    function hole(b, inset) {
      var x = b.x + inset, y = b.y + inset, w = Math.max(0, b.w - 2 * inset), h = Math.max(0, b.h - 2 * inset);
      var r = Math.min(b.r, w / 2, h / 2), n = function (v) { return v.toFixed(1); };
      return 'M' + n(x + r) + ' ' + n(y) + 'h' + n(w - 2 * r) + 'a' + n(r) + ' ' + n(r) + ' 0 0 1 ' + n(r) + ' ' + n(r) +
        'v' + n(h - 2 * r) + 'a' + n(r) + ' ' + n(r) + ' 0 0 1 ' + n(-r) + ' ' + n(r) +
        'h' + n(2 * r - w) + 'a' + n(r) + ' ' + n(r) + ' 0 0 1 ' + n(-r) + ' ' + n(-r) +
        'v' + n(2 * r - h) + 'a' + n(r) + ' ' + n(r) + ' 0 0 1 ' + n(r) + ' ' + n(-r) + 'z';
    }

    function layout(snap) {
      if (!zoomMode) return;
      var W = screen.clientWidth, H = screen.clientHeight, now = performance.now();
      var showing = mode === 'playing' || mode === 'paused';
      if (riding) follow();
      var aim = !showing ? null : loupe() ? (lensHold || !copyReady ? null : lensAim(W, H)) : partAim(now, snap);
      var c = cursorAt();
      if (c && lastCursor && Math.abs(c.x - lastCursor.x) + Math.abs(c.y - lastCursor.y) > 0.4) stillAt = now;
      lastCursor = c;
      if (aim) {

        var k = snap || reduce || !lit || !litOn || !loupe() ? 1 : 1 - Math.exp(-(now - lastTick) / TRAIL_MS);
        if (k === 1) {
          if (!lit || !litOn || Math.abs(aim.x - lit.x) + Math.abs(aim.y - lit.y) + Math.abs(aim.w - lit.w) + Math.abs(aim.h - lit.h) > 0.6) stillAt = now;
          lit = aim;
        } else {
          ['x', 'y', 'w', 'h', 'wx', 'wy', 'p'].forEach(function (key) {
            var d = aim[key] - lit[key];
            if (Math.abs(d) > (key === 'p' ? 0.002 : 0.6)) stillAt = now;
            lit[key] += d * k;
          });
          lit.r = aim.r;
        }
        dimPath.setAttribute('d', 'M0 0H' + W + 'V' + H + 'H0Z' + hole(lit, loupe() ? 1 : 0));
      }
      lastTick = now;
      litOn = !!aim;
      dim.classList.toggle('is-on', litOn);

      var cut = cuts(W, H), glass = loupe(), x0 = litOn ? Math.max(0, lit.x) : 0, y0 = litOn ? Math.max(0, lit.y) : 0;
      var x1 = litOn ? Math.min(W, lit.x + lit.w) : 0, y1 = litOn ? Math.min(H, lit.y + lit.h) : 0;
      fade('t', cut.t && !glass, x0, 0, x1 - x0, FADE_PX);
      fade('b', cut.b && !glass, x0, H - FADE_PX, x1 - x0, FADE_PX);
      fade('l', cut.l && !glass, 0, y0, FADE_PX, y1 - y0);
      fade('r', cut.r && !glass, W - FADE_PX, y0, FADE_PX, y1 - y0);
      if (!lens) return;
      ['t', 'b', 'l', 'r'].forEach(function (k) { lens.classList.toggle('is-cut-' + k, glass && cut[k]); });
      var lensOn = litOn && loupe();
      lens.classList.toggle('is-on', lensOn);
      if (!lensOn) return;
      lens.style.width = lit.w.toFixed(1) + 'px';
      lens.style.height = lit.h.toFixed(1) + 'px';
      lens.style.transform = 'translate(' + lit.x.toFixed(1) + 'px,' + lit.y.toFixed(1) + 'px)';
      copy.style.transform = 'translate(' + (-lit.wx * lit.p).toFixed(1) + 'px,' + (-lit.wy * lit.p).toFixed(1) + 'px) scale(' + lit.p.toFixed(4) + ')';
      try {
        var cw = copy.contentWindow, mw = win();
        if (Math.abs(cw.scrollY - mw.scrollY) > 0.5 || Math.abs(cw.scrollX - mw.scrollX) > 0.5) cw.scrollTo({ left: mw.scrollX, top: mw.scrollY, behavior: 'instant' });
      } catch (e) {   }
      lensCursor.hidden = !c;
      if (c) {
        lensCursor.style.transform = 'translate(' + ((c.x / scale - lit.wx) * lit.p).toFixed(1) + 'px,' + ((c.y / scale - lit.wy) * lit.p).toFixed(1) + 'px)';
        lensCursor.classList.toggle('is-down', cursor.classList.contains('is-down'));
        lensCursor.classList.toggle('is-travel', cursor.classList.contains('is-travel'));
        lensCursor.classList.toggle('is-pointing', cursor.classList.contains('is-pointing'));
      }
    }
    function tick() {
      raf = 0;
      layout(false);
      if (mode === 'playing' || (mode === 'paused' && performance.now() - stillAt < 500)) raf = requestAnimationFrame(tick);
    }
    function wake() { if (zoomMode && !raf) raf = requestAnimationFrame(tick); }

    async function settle(token) {
      if (reduce) { layout(true); return; }
      for (var t = 0; t < 1500; t += 50) {
        await sleep(50, token);
        if (!(loupe() && part && !copyReady) && performance.now() - stillAt > 90) return;
      }
    }

    function copyGo(url) {
      if (!loupe()) return;
      copyUrl = url;
      copyReady = copyDirty = false;
      try { copy.contentWindow.location.replace(url); } catch (e) { copy.src = url; }
    }

    function matchCopy() {
      var here = '';
      try { here = win().location.href; } catch (e) { return; }
      if (loupe() && here !== 'about:blank' && (here !== copyUrl || (copyDirty && !dirty))) copyGo(here);
    }
    function cfind(sel) {
      try { return copy.contentDocument.querySelector(sel); } catch (e) { return null; }
    }

    function mirror(sel, ch) {
      var el = loupe() ? cfind(sel) : null;
      if (!el || (el.closest && el.closest('a[href]'))) return null;
      copyDirty = true;
      if (ch === undefined) el.click();
      else if (ch) {
        el.value += ch;
        el.dispatchEvent(new Event('input', { bubbles: true }));
      }
      return el;
    }
    if (copy) copy.addEventListener('load', function () {
      var d = null;
      try { d = copy.contentDocument; } catch (e) { d = null; }
      if (d && d.URL !== 'about:blank') copyReady = true;
    });

    function caret(el, blink) {
      var d = el.ownerDocument, w = d.defaultView, cs = w.getComputedStyle(el), c = d.__tourCaret;
      var twin = d.createElement('div'), end = d.createElement('span');
      ['fontFamily', 'fontSize', 'fontWeight', 'fontStyle', 'letterSpacing', 'lineHeight', 'textIndent', 'wordSpacing',
        'paddingTop', 'paddingRight', 'paddingBottom', 'paddingLeft',
        'borderTopWidth', 'borderRightWidth', 'borderBottomWidth', 'borderLeftWidth'].forEach(function (key) { twin.style[key] = cs[key]; });
      twin.style.cssText += ';position:absolute;top:0;left:0;visibility:hidden;box-sizing:border-box;border-style:solid;white-space:pre-wrap;overflow-wrap:break-word;width:' + el.offsetWidth + 'px';
      twin.textContent = el.value;
      end.textContent = '​';
      twin.appendChild(end);
      d.body.appendChild(twin);
      var tr = twin.getBoundingClientRect(), er = end.getBoundingClientRect(), r = el.getBoundingClientRect();
      twin.remove();
      if (!c) {
        c = d.__tourCaret = d.createElement('span');
        c.setAttribute('aria-hidden', 'true');
        d.body.appendChild(c);
      }
      c.style.cssText = 'position:absolute;z-index:70;pointer-events:none;width:1.5px;background:' + cs.color +
        ';left:' + (r.left + w.scrollX + er.left - tr.left).toFixed(1) + 'px;top:' + (r.top + w.scrollY + er.top - tr.top - el.scrollTop).toFixed(1) + 'px;height:' + er.height.toFixed(1) + 'px';
      if (c.__blink) { c.__blink.cancel(); c.__blink = null; }
      if (blink && !reduce && c.animate) c.__blink = c.animate([{ opacity: 1 }, { opacity: 1, offset: 0.5 }, { opacity: 0, offset: 0.5 }, { opacity: 0 }], { duration: 1060, iterations: Infinity });
    }
    function carets(sel, blink) {
      var el = find(sel), twin = loupe() ? cfind(sel) : null;
      careted = sel;
      if (el) caret(el, blink);
      if (twin) caret(twin, blink);
    }
    function uncaret() {
      if (!careted) return;
      careted = null;
      [doc(), copy ? copy.contentDocument : null].forEach(function (d) {
        if (d && d.__tourCaret) { d.__tourCaret.remove(); d.__tourCaret = null; }
      });
    }

    function hideCaption() { if (cap) cap.classList.remove('is-on'); }
    function showCaption(text) {
      var W = screen.clientWidth, H = screen.clientHeight, gap = 18, m = 12;
      capText.textContent = text;
      cap.className = 'tour-caption';
      cap.style.maxWidth = '';
      cap.style.transform = '';
      if (!desk) cap.classList.add('is-bar'); else {

        var b = lit && litOn ? lit : { x: 0, y: 0, w: W, h: H };
        var L = { x: Math.max(0, b.x), y: Math.max(0, b.y) };
        L.w = Math.min(W, b.x + b.w) - L.x;
        L.h = Math.min(H, b.y + b.h) - L.y;
        var right = W - L.x - L.w - gap - m, left = L.x - gap - m, below = H - L.y - L.h - gap - m, above = L.y - gap - m;
        var cw = cap.offsetWidth, ch = cap.offsetHeight, side = 'in', x, y;

        if (Math.max(right, left) >= cw) side = right >= left ? 'right' : 'left';
        else if (Math.max(below, above) >= ch) side = below >= above ? 'below' : 'above';
        else if (Math.max(right, left) >= 150) {
          side = right >= left ? 'right' : 'left';
          cap.style.maxWidth = Math.floor(Math.max(right, left)) + 'px';
          cw = cap.offsetWidth;
          ch = cap.offsetHeight;
        }
        if (side === 'right' || side === 'left') {
          x = side === 'right' ? L.x + L.w + gap : L.x - gap - cw;
          y = clamp(L.y + L.h / 2 - ch / 2, m, H - m - ch);
        } else if (side === 'in') {
          x = clamp(L.x + 14, m, W - m - cw);
          y = clamp(L.y + L.h - ch - 14, m, H - m - ch);
        } else {
          x = clamp(L.x + L.w / 2 - cw / 2, m, W - m - cw);
          y = side === 'below' ? L.y + L.h + gap : L.y - gap - ch;
        }

        var mid = side === 'right' || side === 'left' ? y + ch / 2 : x + cw / 2;
        var from = side === 'right' || side === 'left' ? L.y : L.x, to = from + (side === 'right' || side === 'left' ? L.h : L.w);
        cap.classList.add('is-' + side);
        if (side === 'in' || mid < from + 10 || mid > to - 10) cap.classList.add('is-loose');
        cap.style.transform = 'translate(' + Math.round(x) + 'px,' + Math.round(y) + 'px)';
      }
      void cap.offsetWidth;
      cap.classList.add('is-on');
    }
    async function caption(text, token) {
      if (partGone) return;
      await settle(token);
      showCaption(text);
      await sleep(readMs(text), token, true);
    }

    function progressMake() {
      var line = document.createElement('span');
      line.className = 'tour-line';
      line.setAttribute('aria-hidden', 'true');
      stepBtns.forEach(function (b) {
        var n = b.querySelector('.tour-step-n'), seg = document.createElement('i'), bar = document.createElement('b');
        seg.appendChild(bar);
        line.appendChild(seg);
        bars.push(bar);
        if (!n) return;
        var svg = document.createElementNS(SVG, 'svg'), c = document.createElementNS(SVG, 'circle');
        svg.setAttribute('class', 'tour-ring');
        svg.setAttribute('viewBox', '0 0 30 30');
        svg.setAttribute('aria-hidden', 'true');
        svg.setAttribute('focusable', 'false');
        c.setAttribute('cx', '15');
        c.setAttribute('cy', '15');
        c.setAttribute('r', '14');
        c.setAttribute('pathLength', '100');
        svg.appendChild(c);
        n.appendChild(svg);
        rings[bars.length - 1] = c;
      });
      screen.appendChild(line);
    }
    function ring(n, share, ms) {
      var c = rings[n], bar = bars[n], run = ms && !reduce ? Math.round(ms) + 'ms linear' : '';
      share = clamp(share, 0, 1);
      if (c) {
        c.style.transition = run ? 'stroke-dashoffset ' + run : 'none';
        if (!run) void c.getBoundingClientRect();
        c.style.strokeDashoffset = (100 * (1 - share)).toFixed(2);
      }
      if (bar) {
        bar.style.transition = run ? 'transform ' + run : 'none';
        if (!run) void bar.offsetWidth;
        bar.style.transform = 'scaleX(' + share.toFixed(4) + ')';
      }
    }
    function progressHold() {
      rings.forEach(function (c) {
        var now = getComputedStyle(c).strokeDashoffset;
        c.style.transition = 'none';
        c.style.strokeDashoffset = now;
      });
      bars.forEach(function (bar) {
        var now = getComputedStyle(bar).transform;
        bar.style.transition = 'none';
        bar.style.transform = now;
      });
      if (pace) pace.left = Math.max(0, pace.end - performance.now());
    }

    function progressGo() {
      if (!pace) return;
      pace.end = performance.now() + pace.left;
      ring(pace.n, pace.share, Math.max(pace.left, 160));
    }

    function pacer(n, lead) {
      var s = steps[n], total = lead + END_MS, done = 0;
      s.actions.forEach(function (a) { total += cost(a); });
      ring(n, 0, 0);
      return function (ms) {
        done += ms;
        pace = { n: n, share: done / total, end: performance.now() + ms, left: ms };
        if (!(run && run.held)) ring(n, done / total, ms);
      };
    }

    function sleep(ms, token, hold) {
      return new Promise(function (resolve, reject) {
        function done() {
          if (!token.live) reject(CANCEL);
          else if (token.held && !token.through) token.wake.push(done);
          else resolve();
        }
        setTimeout(done, reduce && !(hold && zoomMode) ? Math.min(ms, 40) : ms);
      });
    }
    function release(token) {
      var parked = token.wake || [];
      token.wake = [];
      parked.forEach(function (done) { done(); });
    }
    function go(href, token) {
      return new Promise(function (resolve, reject) {
        var done = false;
        function finish() {
          if (done) return;
          done = true;
          frame.removeEventListener('load', finish);
          adopt();
          if (token.live) resolve(); else reject(CANCEL);
        }
        frame.addEventListener('load', finish);
        setTimeout(finish, 6000);
        try { win().location.replace(src(href)); } catch (e) { frame.src = src(href); }
      });
    }

    async function change(href, token) {
      if (!zoomMode) return go(href, token);
      held = part = null;
      partGone = false;
      lensHold = true;
      hideCaption();
      uncaret();

      token.through++;
      try {
        screen.classList.add('is-changing');
        await sleep(FADE_MS, token);
        wide(true);
        copyGo(new URL(src(href), window.location.href).href);
        await go(href, token);
        screen.classList.remove('is-changing');
        await sleep(FADE_MS, token);
      } finally { token.through--; }
    }

    function pristine(page) {
      try {
        return !dirty && doc().readyState === 'complete' && win().scrollY < 2 &&
          win().location.href === new URL(src(page), window.location.href).href;
      } catch (e) { return false; }
    }

    function on(href) {
      try { return file() + win().location.search === withLang(href); } catch (e) { return false; }
    }

    function reveal(el, token) {
      var w = win(), r = el.getBoundingClientRect();
      if (zoomMode) {
        var b = band();

        var p = !desk && !pinned(el) && part && part.some(function (x) { return x.contains(el); }) ? boxOf(part) : null;
        if (p) {
          var top = b.top + 12, room = b.bottom - 8 - top, d = 0;
          if (r.bottom - p.top <= room) {
            if (p.top < b.top || r.bottom > b.bottom || (p.top > top + 1 && p.height > room)) d = p.top - top;
          } else if (r.bottom > b.bottom) d = r.bottom - b.bottom + 8;
          else if (r.top < b.top) d = r.top - b.top - 8;
          return Math.abs(d) < 4 ? Promise.resolve() : scrollPage(w.scrollY + d, token);
        }
        if (pinned(el) || (r.top >= b.top && r.bottom <= b.bottom)) return Promise.resolve();
        return scrollPage(w.scrollY + r.top - b.top - (b.bottom - b.top) * 0.32, token);
      }
      if (r.top >= 110 && r.bottom <= w.innerHeight - 40) return Promise.resolve();
      w.scrollTo({ top: Math.max(0, w.scrollY + r.top - w.innerHeight * 0.32), behavior: reduce ? 'auto' : 'smooth' });
      return sleep(850, token);
    }
    function place(el) {
      var r = el.getBoundingClientRect();
      var x = (r.left + Math.min(r.width / 2, 70)) * view.s + view.x;
      var y = (r.top + r.height / 2) * view.s + view.y;
      cursor.style.transform = 'translate(' + x.toFixed(1) + 'px,' + y.toFixed(1) + 'px)';
    }

    function follow() {
      if (held && held.isConnected && held.getClientRects().length && !cursor.hidden) place(held);
    }

    function travel(on) { cursor.classList.toggle('is-travel', on); }
    function point(el, token) {

      var lifted = FINGER.matches && cursor.classList.contains('is-pointing');
      cursor.classList.remove('is-pointing');
      if (!zoomMode) {
        var r = el.getBoundingClientRect();
        travel(!cursor.hidden);
        cursor.hidden = false;
        cursor.style.transform = 'translate(' + ((r.left + Math.min(r.width / 2, 70)) * scale).toFixed(1) + 'px,' + ((r.top + r.height / 2) * scale).toFixed(1) + 'px)';
        return sleep(760, token).then(function () { travel(false); }, function (e) { travel(false); throw e; });
      }
      var there = held === el && !cursor.hidden;
      if (cursor.hidden) {

        cursor.style.transition = 'none';
        cursor.style.transform = 'translate(' + (screen.clientWidth * 0.56).toFixed(1) + 'px,' + (screen.clientHeight * 0.66).toFixed(1) + 'px)';
        cursor.hidden = false;
        void cursor.offsetWidth;
        cursor.style.transition = '';
      }
      held = el;
      lensHold = false;
      if (!there) travel(true);
      place(el);

      return (!there ? sleep(760, token) : lifted ? sleep(LAND_MS, token) : Promise.resolve()).then(function () { travel(false); partNew = false; }, function (e) { travel(false); throw e; });
    }
    function press(token) {
      cursor.classList.add('is-down');
      return sleep(200, token).then(function () { cursor.classList.remove('is-down'); });
    }
    function scrollTo(target, token, at) {
      var w = win();
      if (zoomMode) {
        var el = target === 'top' ? null : find(target), b = band();
        if (target !== 'top' && !el) return Promise.resolve();
        return scrollPage(el ? w.scrollY + el.getBoundingClientRect().top - b.top - (b.bottom - b.top) * (at || 0.26) : 0, token);
      }
      if (target === 'top') {
        w.scrollTo({ top: 0, behavior: reduce ? 'auto' : 'smooth' });
        return sleep(700, token);
      }
      var found = find(target);
      if (!found) return Promise.resolve();
      var r = found.getBoundingClientRect();
      w.scrollTo({ top: Math.max(0, w.scrollY + r.top - w.innerHeight * (at || 0.26)), behavior: reduce ? 'auto' : 'smooth' });
      return sleep(950, token);
    }
    async function act(a, token) {
      if (a.wait !== undefined) return sleep(a.wait, token, true);
      if (a.caption) return zoomMode ? caption(a.caption, token) : undefined;
      hideCaption();
      if (a.zoom) return zoomMode ? zoomTo(a.zoom, token, a.to) : undefined;
      if (a.scroll) return scrollTo(a.scroll, token, a.at);
      var el = find(a.point || a.click || a.type);
      if (!el) return;
      await reveal(el, token);
      if (zoomMode) await attend(el, token);
      await point(el, token);

      cursor.classList.toggle('is-pointing', !!a.point);
      if (a.click) {
        await press(token);
        uncaret();
        dirty = true;
        el.click();
        mirror(a.click);
        await sleep(420, token);
      } else if (a.type) {
        await press(token);
        dirty = true;
        for (var i = 0; i < a.text.length; i++) {
          var ch = a.text.charAt(i);
          el.value += ch;
          el.dispatchEvent(new Event('input', { bubbles: true }));
          mirror(a.type, ch);
          if (zoomMode) carets(a.type, false);
          await sleep(zoomMode ? keyMs(ch, i) : 24, token);
        }
        if (zoomMode) carets(a.type, true);
        await sleep(350, token);
      }
    }

    function show(n) {
      at = n;
      stepBtns.forEach(function (b, i) {
        if (i === n) b.setAttribute('aria-current', 'step'); else b.removeAttribute('aria-current');
        b.classList.toggle('is-done', i < n);
      });
      notes.forEach(function (note, i) { note.classList.toggle('is-on', i === n); });
      if (!zoomMode) return;

      bars.forEach(function (bar, i) { if (i !== n) ring(i, i < n ? 1 : 0, 0); });

      if (rail && rail.scrollWidth > rail.clientWidth + 2) {
        var b = stepBtns[n].getBoundingClientRect(), r = rail.getBoundingClientRect();
        rail.scrollTo({ left: rail.scrollLeft + b.left - r.left - (r.width - b.width) / 2, behavior: reduce ? 'auto' : 'smooth' });
      }
    }
    function setMode(next) {
      mode = next;
      var driven = next === 'playing';
      var still = !!zoomMode && next === 'paused';
      var ended = !!zoomMode && next === 'done';
      var from = document.activeElement;

      frame.inert = driven || still || ended;
      screen.classList.toggle('is-driven', driven);
      screen.classList.toggle('is-free', next === 'free');
      if (!driven && !still) { cursor.hidden = true; held = null; cursor.classList.remove('is-pointing'); }
      play.hidden = false;
      play.textContent = driven ? 'Pause' : (next === 'done' ? 'Replay' : 'Play');
      yours.hidden = next === 'free' || ended;
      if (next !== 'free') mark(null);
      if (endCard) endCard.hidden = !ended;

      if (from && ((from === yours && yours.hidden) || (endCard && endCard.hidden && endCard.contains(from)))) {
        (next === 'free' ? frame : ended ? endCard.querySelector('[data-tour-end-yours]') : play).focus({ preventScroll: true });
      }
      if (!zoomMode) return;
      root.classList.toggle('is-timed', driven || still);
      if (still) progressHold();
      if (!driven && !still) {
        part = null;
        hideCaption();
        uncaret();
        wide();
      }
      void endCard.offsetWidth;
      endCard.classList.toggle('is-on', ended);
      layout(false);
      if (driven) wake();
    }
    function stop() {
      var was = run;
      if (run) run.live = false;
      run = null;
      if (was) release(was);
      screen.classList.remove('is-changing');
    }
    function emit(n, i, a) {
      root.dispatchEvent(new CustomEvent('tour:act', { bubbles: true, detail: { step: n, index: i, action: a } }));
    }

    async function playFrom(first) {
      stop();
      var token = run = { live: true, held: false, wake: [], through: 0 };
      pace = null;
      setMode('playing');
      try {
        for (var n = first; n < steps.length; n++) {
          var s = steps[n];
          var link = n > first && s.via ? find(s.via) : null;
          var fresh = zoomMode ? (n === first ? !pristine(s.page) : file() !== s.page) : (n === first || file() !== s.page);

          var lull = n === first && !fresh ? 0 : SETTLE_MS, hop = 2 * FADE_MS + 120;
          var beat = zoomMode ? null : function () {};
          hideCaption();
          if (link) {

            emit(n, -1, { via: s.via });
            await reveal(link, token);
            if (zoomMode) await attend(link, token);
            await point(link, token);
            await press(token);
            show(n);
            beat = beat || pacer(n, hop + lull);
            emit(n, -1, { page: s.page });
            beat(hop);
            await change(link.getAttribute('href'), token);
          } else {
            show(n);
            beat = beat || pacer(n, (fresh ? hop : 0) + lull);
            if (fresh) {
              emit(n, -1, { page: s.page });
              beat(hop);
              await change(s.page, token);
            } else if (zoomMode) matchCopy();
          }
          beat(lull);
          await sleep(zoomMode ? lull : 650, token);
          for (var i = 0; i < s.actions.length; i++) {
            emit(n, i, s.actions[i]);
            beat(cost(s.actions[i]));
            await act(s.actions[i], token);
          }
          beat(END_MS);
          await sleep(zoomMode ? END_MS : 1900, token, true);
        }
        emit(steps.length - 1, -1, { end: true });
        setMode('done');
      } catch (e) {
        if (e !== CANCEL) throw e;
      }
    }

    function pause() {
      if (zoomMode && run) run.held = true; else stop();
      setMode('paused');
    }
    function resume() {
      if (!(run && run.live && run.held)) { playFrom(at); return; }
      run.held = false;
      setMode('playing');
      progressGo();
      release(run);
    }

    function marked() {
      return jumps.filter(function (j) { return j.getAttribute('aria-pressed') === 'true'; })[0] || null;
    }
    function mark(chip) {
      jumps.forEach(function (j) { j.setAttribute('aria-pressed', j === chip ? 'true' : 'false'); });
    }

    function free(href, aim, chip) {
      var keep = document.activeElement;
      stop();
      setMode('free');
      if (!href) return;
      var token = run = { live: true };
      mark(chip || null);
      go(href, token).then(function () {

        setTimeout(function () {
          if (!token.live || document.activeElement !== frame || keep === frame) return;
          frame.blur();
          if (keep && keep !== document.body && keep.isConnected) keep.focus({ preventScroll: true });
        }, 0);
        if (!aim || !zoomMode) return;
        if (zoomMode === 'camera' && desk) return zoomTo(aim, token);
        var el = find(aim);
        if (el) return bring([el], token, true);
      }).catch(function (e) { if (e !== CANCEL) throw e; });
    }

    root.tourShowNote = function (note) {
      var n = notes.indexOf(note);
      if (n < 0 || !steps[n]) return;
      seen = true;
      autoPaused = false;
      if (n === at && mode === 'free') return;
      show(n);
      free(steps[n].page);
    };

    function see(control) {
      if (inView) return;
      var s = screen.getBoundingClientRect(), c = control.getBoundingClientRect();
      if (c.top >= s.bottom) window.scrollBy({ top: c.bottom + 12 - window.innerHeight });
      else screen.scrollIntoView({ block: 'center' });
    }

    stepBtns.forEach(function (b, i) {
      b.disabled = false;
      b.addEventListener('click', function () { autoPaused = false; see(b); playFrom(i); });
    });
    jumps.forEach(function (j) {
      var note = j.closest('[data-tour-note]'), s = note && steps[+note.getAttribute('data-tour-note')];
      var aim = s && s.actions.filter(function (a) { return a.zoom && a.zoom !== 'out'; })[0];
      j.disabled = false;
      j.addEventListener('click', function () { autoPaused = false; see(j); free(j.getAttribute('data-tour-jump'), aim && aim.zoom, j); });
    });
    play.addEventListener('click', function () {
      autoPaused = false;
      if (mode === 'playing') { pause(); return; }
      see(play);
      if (mode === 'paused') resume(); else playFrom(mode === 'done' ? 0 : at);
    });
    yours.hidden = false;
    yours.addEventListener('click', function () { autoPaused = false; free(null); });
    if (zoomMode) {
      progressMake();
      fadesMake();
      endCard.querySelector('[data-tour-end-yours]').addEventListener('click', function () { autoPaused = false; free(null); });
      endCard.querySelector('[data-tour-end-replay]').addEventListener('click', function () { autoPaused = false; playFrom(0); });

      document.addEventListener('motion:replay', function () {
        if (reduce) return;
        autoPaused = false;
        if (inView) playFrom(0); else { stop(); setMode('idle'); show(0); seen = false; }
      });
    }

    var first = src(steps[0].page), early = doc();
    if (early && early.URL !== 'about:blank') {
      try { win().location.replace(first); } catch (e) { frame.src = first; }
    } else frame.src = first;
    fit();
    if ('ResizeObserver' in window) new ResizeObserver(fit).observe(screen);
    else window.addEventListener('resize', fit);
    setMode('idle');
    if (doc() && doc().readyState === 'complete') adopt();

    function watch() {
      var visible = inView && !document.hidden;
      if (visible && !seen) {
        seen = true;
        if (!reduce) playFrom(0);
      } else if (!visible && mode === 'playing') {
        autoPaused = true;
        pause();
      } else if (visible && mode === 'paused' && autoPaused) {
        autoPaused = false;
        resume();
      }
    }
    if ('IntersectionObserver' in window) {
      new IntersectionObserver(function (entries) {
        inView = entries[0].isIntersecting;
        watch();
      }, { threshold: 0.55 }).observe(screen);
      document.addEventListener('visibilitychange', watch);
    }
  }

  function boot() {
    var roots = document.querySelectorAll('[data-tour]');
    for (var i = 0; i < roots.length; i++) start(roots[i]);
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
  else boot();
})();
