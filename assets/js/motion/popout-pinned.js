

(function () {
  'use strict';

  var WS = window.WalkthroughShared;
  if (!WS) throw new Error('walkthrough-shared.js must load before motion/popout-pinned.js');
  if (!window.LensCopy) throw new Error('motion/lens-copy.js must load before motion/popout-pinned.js');
  var clamp = WS.clamp, easeOutCubic = WS.easeOutCubic;
  var roundRect = window.LensCopy.roundRect;

  var CORNER_PX = 8;

  var JUMP_PX = 28;
  var POP_MS = 200;

  var SHADOW_FULL_PX = 40;
  var NO_PAD = [0, 0, 0, 0];

  function create(ctx) {
    var frame = ctx.phoneFrame, screen = ctx.phoneScreen;
    var bezel = frame ? frame.querySelector('.wt-phone-bezel') : null;
    var shadow = null;
    var on = false;

    var box = null, wantL = 0, wantR = 0, outL = 0, outR = 0;
    var sw = 0, sh = 0;
    var raf = 0, t0 = 0, fromL = 0, fromR = 0;

    var glass = null;
    function pad() { return glass ? glass.rim() : NO_PAD; }

    var radii = null, radiiFor = '';
    function screenRadii() {
      if (radii && radiiFor === sw + 'x' + sh) return radii;
      var parts = getComputedStyle(screen).borderTopLeftRadius.split(' ');
      var px = function(v, of) {
        var n = parseFloat(v) || 0;
        return /%$/.test(v) ? n * of / 100 : n;
      };
      radiiFor = sw + 'x' + sh;
      return (radii = { x: px(parts[0], sw), y: px(parts[1] || parts[0], sh) });
    }

    function teardown() {
      if (!on) return;
      on = false;
      outL = outR = 0;
      frame.classList.remove('is-popout');
      screen.style.clipPath = '';
      if (bezel) bezel.style.clipPath = '';
      if (shadow) shadow.style.opacity = '0';
    }

    function paint() {
      if (!box || (outL < 0.5 && outR < 0.5)) { teardown(); return; }
      var p = pad();
      var l = Math.max(box.l - p[0], -outL), r = Math.min(box.r + p[2], sw + outR);
      var t = clamp(box.t - p[1], 0, sh), b = clamp(box.b + p[3], 0, sh);
      if (!(r > l && b > t)) { teardown(); return; }
      var rad = screenRadii();
      screen.style.clipPath = 'path("' + roundRect(0, 0, sw, sh, rad.x, rad.y) + ' ' +
        roundRect(l, t, r, b, CORNER_PX, CORNER_PX) + '")';
      var ox = screen.offsetLeft, oy = screen.offsetTop;
      if (bezel) {
        bezel.style.clipPath = 'path(evenodd, "M-4000,-4000 H8000 V8000 H-4000 Z ' +
          roundRect(l + ox, t + oy, r + ox, b + oy, CORNER_PX, CORNER_PX) + '")';
      }
      if (!shadow) {
        shadow = document.createElement('div');
        shadow.className = 'wt-pop-shadow';
        shadow.setAttribute('aria-hidden', 'true');
        frame.appendChild(shadow);
      }
      shadow.style.left = (l + ox) + 'px';
      shadow.style.top = (t + oy) + 'px';
      shadow.style.width = (r - l) + 'px';
      shadow.style.height = (b - t) + 'px';
      shadow.style.opacity = String(clamp(Math.max(-l - p[0], r - p[2] - sw) / SHADOW_FULL_PX, 0, 1));
      if (!on) { on = true; frame.classList.add('is-popout'); }
    }

    function tick(now) {
      raf = 0;
      var k = easeOutCubic(clamp((now - t0) / POP_MS, 0, 1));
      outL = fromL + (wantL - fromL) * k;
      outR = fromR + (wantR - fromR) * k;
      paint();
      if (k < 1) raf = requestAnimationFrame(tick);
    }

    function follow() {
      if (raf) return;
      if (Math.abs(wantL - outL) > JUMP_PX || Math.abs(wantR - outR) > JUMP_PX) {
        fromL = outL; fromR = outR; t0 = performance.now();
        raf = requestAnimationFrame(tick);
        return;
      }
      outL = wantL; outR = wantR;
      paint();
    }

    function followBox() {
      var p = pad();

      wantL = Math.max(0, p[0] - box.l);
      wantR = Math.max(0, box.r + p[2] - sw);
      if (on || wantL || wantR) follow();
    }

    var lensCopy = null;

    function lensBox() {
      if (!lensCopy) return;
      if (box) {
        if (glass) glass.box(box.l, box.t, box.r, box.b);
        var p = pad();
        lensCopy.wrap.style.clipPath = 'path("' + roundRect(box.l - p[0], box.t - p[1], box.r + p[2], box.b + p[3], CORNER_PX, CORNER_PX) + '")';
      }
      lensCopy.wrap.classList.toggle('is-open', !!box);
    }

    function reglass() {
      lensBox();
      if (box) followBox();
      if (ctx.refresh) ctx.refresh();
    }
    function lens(page, transform, env, land) {
      if (!page || !screen) {
        if (glass) glass.destroy();
        glass = null;
        if (lensCopy) lensCopy.destroy();
        lensCopy = null;
        return;
      }
      if (!lensCopy) {
        lensCopy = window.LensCopy.create(screen, page);
        var loupe = window.LiquidGlass && window.LiquidGlass.loupe;
        if (loupe) glass = loupe.attach({ wrap: lensCopy.wrap, copy: lensCopy.copy, page: page, screen: screen, changed: reglass });
      }
      if (glass) glass.env(env, land);
      lensCopy.sync();
      lensCopy.copy.style.transformOrigin = '0 0';
      lensCopy.copy.style.transform = transform;
      lensBox();
    }

    function show(l, t, w, h, screenW, screenH) {
      if (!frame || !screen) return;
      sw = screenW; sh = screenH;
      box = { l: l, t: t, r: l + w, b: t + h };
      lensBox();
      followBox();
    }

    function clear(zoomed) {
      if (lensCopy) { box = null; lensBox(); }
      if (!on && !raf) return;
      wantL = wantR = 0;
      if (zoomed) { follow(); return; }
      if (raf) cancelAnimationFrame(raf);
      raf = 0;
      teardown();
    }

    function destroy() {
      if (raf) cancelAnimationFrame(raf);
      raf = 0;
      teardown();
      lens(null);
      if (shadow && shadow.parentNode) shadow.parentNode.removeChild(shadow);
      shadow = null;
    }

    return { show: show, clear: clear, lens: lens, pad: pad, destroy: destroy };
  }

  window.PopoutPinned = { create: create };
})();
