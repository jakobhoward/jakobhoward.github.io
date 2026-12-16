

(function (root, factory) {
  var api = factory();
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  if (root) root.WalkthroughShared = api;
})(typeof window !== 'undefined' ? window : null, function () {
  'use strict';

  function clamp(v, lo, hi) { return Math.max(lo, Math.min(hi, v)); }

  function easeOutCubic(t) { return 1 - Math.pow(1 - t, 3); }

  function smoothStep(t) { return t * t * (3 - 2 * t); }

  function springStep(t, omega, zeta) {
    if (t <= 0) return 0;
    var d = zeta * omega * t;
    if (zeta >= 1) return 1 - Math.exp(-omega * t) * (1 + omega * t);
    var wd = omega * Math.sqrt(1 - zeta * zeta);
    return 1 - Math.exp(-d) * (Math.cos(wd * t) + (zeta / Math.sqrt(1 - zeta * zeta)) * Math.sin(wd * t));
  }

  function smoothInt(x) { return x * x * x - (x * x * x * x) / 2; }

  function trapEase(t, r) {
    if (!(r > 0)) return t;
    var n = 1 - r;
    if (t < r) return r * smoothInt(t / r) / n;
    if (t > 1 - r) return 1 - r * smoothInt((1 - t) / r) / n;
    return (r / 2 + (t - r)) / n;
  }

  function debounce(fn, delay) {
    var timeout;
    return function () { clearTimeout(timeout); timeout = setTimeout(fn, delay); };
  }

  var lvhProbe = null;
  function stableViewportH() {
    if (typeof window !== 'undefined' && window.StableViewport) return window.StableViewport.large();
    if (typeof document === 'undefined') return 0;
    if (!lvhProbe) {
      lvhProbe = document.createElement('div');
      lvhProbe.style.cssText =
        'position:fixed;top:0;left:0;width:1px;height:100lvh;visibility:hidden;pointer-events:none;';
      (document.body || document.documentElement).appendChild(lvhProbe);
    }
    var h = lvhProbe.offsetHeight;
    return h > 0 ? h : window.innerHeight;
  }

  var viewport = (typeof window !== 'undefined' && window.StableViewport) || {
    large: stableViewportH,
    small: stableViewportH,
    moving: function () { return false; },
    write: function (y) { window.scrollTo(window.scrollX, y); },
    settle: function (fn) { fn(); },
    anchor: function () { return function () {}; },
    armed: function () { return false; },
    onRest: function () { return function () {}; },
    onChange: function (fn) {
      if (typeof window === 'undefined') return function () {};
      var h = debounce(fn, 150);
      window.addEventListener('resize', h);
      return function () { window.removeEventListener('resize', h); };
    },
    afterChange: function (fn) { return this.onChange(fn); }
  };

  function rafThrottle(fn) {
    var ticking = false;
    return function () {
      if (!ticking) {
        ticking = true;
        requestAnimationFrame(function () { ticking = false; fn(); });
      }
    };
  }

  function debugLog() {
    var d = (typeof window !== 'undefined') && window.debug;
    if (d && typeof d.log === 'function') d.log.apply(d, arguments);
  }

  var SLIDE_EASE = 0.15;

  var SLIDE_RUNWAY = 0.1;

  var ZOOM_EDGE_PX = 14;

  var POP_EDGE_PX = 4;

  var BOX_EDGE_SNAP_PX = 8;
  var BOX_EDGE_RUNOFF_PX = 32;

  var UNDERLINE_DROP_PX = 2;

  var RAIL_PAD_PX = 1.5;

  var CONTENT_KEEP_PX = 6;

  function typeEdges(el) {
    var EPS = 0.5;
    var ext = { top: null, bottom: null, left: null, right: null };
    function pick(edge, v, dir, kind) {
      var cur = ext[edge];
      if (!cur || (v - cur.v) * dir > EPS || (Math.abs(v - cur.v) <= EPS && kind === 'type')) ext[edge] = { v: v, kind: kind };
    }
    var nodes = [el].concat(Array.prototype.slice.call(el.querySelectorAll('*')));
    for (var i = 0; i < nodes.length; i++) {
      var n = nodes[i];
      var kind = null;

      if (/(^|\s)igg-headline-img(--inset)?(\s|$)/.test(n.getAttribute('class') || '')) kind = 'type';
      else if (/^(img|video|picture|canvas|svg)$/i.test(n.tagName)) kind = 'media';
      else {
        for (var c = n.firstChild; c; c = c.nextSibling) {
          if (c.nodeType === 3 && /\S/.test(c.nodeValue)) { kind = 'type'; break; }
        }
      }
      if (!kind) continue;
      var r = n.getBoundingClientRect();
      if (!(r.width > 0 && r.height > 0)) continue;
      var l = r.left, t = r.top, rt = r.right, b = r.bottom;
      if (kind === 'type' && n.tagName !== 'IMG') {
        var cs = window.getComputedStyle(n);
        l += (parseFloat(cs.paddingLeft) || 0) + (parseFloat(cs.borderLeftWidth) || 0);
        t += (parseFloat(cs.paddingTop) || 0) + (parseFloat(cs.borderTopWidth) || 0);
        rt -= (parseFloat(cs.paddingRight) || 0) + (parseFloat(cs.borderRightWidth) || 0);
        b -= (parseFloat(cs.paddingBottom) || 0) + (parseFloat(cs.borderBottomWidth) || 0);
      }
      pick('top', t, -1, kind); pick('bottom', b, 1, kind);
      pick('left', l, -1, kind); pick('right', rt, 1, kind);
    }
    var out = {};
    for (var e in ext) out[e] = ext[e] && ext[e].kind === 'type' ? ext[e].v : null;
    return out;
  }

  function contentRect(el, keep) {
    var k = keep || 0;
    var r = el.getBoundingClientRect();
    var l = r.left, t = r.top, rt = r.right, b = r.bottom;
    var cs = window.getComputedStyle(el);
    var painted = (cs.backgroundImage && cs.backgroundImage !== 'none') ||
      (parseFloat(cs.borderTopWidth) || parseFloat(cs.borderLeftWidth) ||
       parseFloat(cs.borderRightWidth) || parseFloat(cs.borderBottomWidth)) ||
      !/^(rgba\(0, 0, 0, 0\)|transparent)$/.test(cs.backgroundColor || '');
    if (!painted) {
      l += Math.max(0, (parseFloat(cs.paddingLeft) || 0) - k);
      rt -= Math.max(0, (parseFloat(cs.paddingRight) || 0) - k);
      t += Math.max(0, (parseFloat(cs.paddingTop) || 0) - k);
      b -= Math.max(0, (parseFloat(cs.paddingBottom) || 0) - k);
    }
    if (k > 0 && !painted) {
      var te = typeEdges(el);
      if (te.top !== null && t > te.top - k) t = te.top - k;
      if (te.bottom !== null && b < te.bottom + k) b = te.bottom + k;
      if (te.left !== null && l > te.left - k) l = te.left - k;
      if (te.right !== null && rt < te.right + k) rt = te.right + k;
    }
    return { left: l, top: t, right: rt, bottom: b, width: rt - l, height: b - t };
  }

  function outlineSpan(top, bottom, cutT, cutB, snap, runoff) {
    var vis0 = Math.max(top, cutT), vis1 = Math.min(bottom, cutB);
    if (vis1 <= vis0) return { y0: vis0, y1: vis0 };
    return {
      y0: top >= cutT - snap ? vis0 : cutT - runoff,
      y1: bottom <= cutB + snap ? vis1 : cutB + runoff
    };
  }

  var GHOST_GAP_PX = 8;
  var GHOST_TRIM_MAX = 0.35;

  function ghostOutline(g, c, gap, trimMax) {
    if (!g || !c) return g;
    if (gap == null) gap = GHOST_GAP_PX;
    if (trimMax == null) trimMax = GHOST_TRIM_MAX;
    var gx1 = g.x + g.w, gy1 = g.y + g.h;
    var cx0 = c.x - gap, cy0 = c.y - gap;
    var cx1 = c.x + c.w + gap, cy1 = c.y + c.h + gap;
    if (gx1 <= cx0 || g.x >= cx1 || gy1 <= cy0 || g.y >= cy1) return g;
    var best = null;
    function consider(loss, extent, box) {
      if (!(extent > 0) || loss / extent > trimMax) return;
      if (!best || loss < best.loss) best = { loss: loss, box: box };
    }
    if (g.y < cy0) consider(gy1 - cy0, g.h, { x: g.x, y: g.y, w: g.w, h: cy0 - g.y });
    if (gy1 > cy1) consider(cy1 - g.y, g.h, { x: g.x, y: cy1, w: g.w, h: gy1 - cy1 });
    if (g.x < cx0) consider(gx1 - cx0, g.w, { x: g.x, y: g.y, w: cx0 - g.x, h: g.h });
    if (gx1 > cx1) consider(cx1 - g.x, g.w, { x: cx1, y: g.y, w: gx1 - cx1, h: g.h });
    return best ? best.box : null;
  }

  var SAME_BOX_PX = 2;

  function sameBox(a, b, bw, bh, tol) {
    if (!a || !b) return false;
    if (tol == null) tol = SAME_BOX_PX;
    return Math.abs(a.x - b.x) * bw <= tol &&
      Math.abs(a.x + a.w - b.x - b.w) * bw <= tol &&
      Math.abs(a.y - b.y) * bh <= tol &&
      Math.abs(a.y + a.h - b.y - b.h) * bh <= tol;
  }

  function sameSpec(a, b) {
    if (!a || !b) return !a && !b;
    var sa = a.scale != null ? a.scale : a.u;
    var sb = b.scale != null ? b.scale : b.u;
    return Math.abs(sa - sb) < 1e-3 &&
      Math.abs(a.panX - b.panX) < 1 && Math.abs(a.panXEnd - b.panXEnd) < 1 &&
      Math.abs(a.scrollY - b.scrollY) < 1;
  }

  function zoomFit(p) {
    var regionW = p.regW * p.blockWidth;
    var vTerm = p.frameH / p.blockHeight;
    var s0 = clamp(Math.min(p.frameW / regionW, vTerm), 1, p.maxScale);
    var far = (p.regXEnd == null ? p.regX : Math.max(p.regX, p.regXEnd)) + p.regW;
    var mL = Math.min(ZOOM_EDGE_PX, Math.max(0, p.regX) * p.blockWidth * s0);
    var mR = Math.min(ZOOM_EDGE_PX, Math.max(0, 1 - far) * p.blockWidth * s0);
    var scale = clamp(Math.min((p.frameW - mL - mR) / regionW, vTerm), 1, p.maxScale);
    function originFor(xf) {
      var winW = p.frameW / scale;
      var slack = Math.max(0, winW - regionW - (mL + mR) / scale);
      return clamp(p.blockLeft + xf * p.blockWidth - mL / scale - slack / 2,
                   0, Math.max(0, p.contentW - winW));
    }
    var panX = originFor(p.regX);
    var panXEnd = p.regXEnd == null ? panX : originFor(p.regXEnd);
    var pop = (p.reachL > 0 || p.reachR > 0) ? popSpan(p, vTerm) : null;
    var pan = pop && p.popWin ? popPan(p, pop) : null;
    if (pan) {
      return {
        scale: pan.scale, panX: pan.panX, panXEnd: pan.panX,
        scrollY: p.blockTop - p.popWin.top / pan.scale,
        scrollYEnd: p.blockTop + p.blockHeight - p.popWin.bottom / pan.scale,
        popL: pan.popL, popR: pan.popR, popWin: p.popWin
      };
    }
    if (pop) { scale = pop.scale; panX = panXEnd = pop.panX; }

    var winH = p.frameH / scale;
    var yContain = p.blockTop + p.blockHeight - winH;
    var centred = p.blockTop + p.blockHeight / 2 - winH / 2;
    var scrollY;
    if (p.parkY == null) {
      scrollY = centred;
    } else {

      var aim = (p.blockHeight <= winH && centred > p.parkY) ? centred : p.parkY;
      var lo = Math.min(yContain, p.blockTop), hi = Math.max(yContain, p.blockTop);

      if (p.inPlace) {
        var fits = p.blockHeight <= winH;
        var line = fits ? p.blockTop + p.blockHeight / 2
          : clamp(p.parkY + p.frameH / 2, p.blockTop, p.blockTop + p.blockHeight);
        var held = line - (line - p.parkY) / scale;
        aim = pop ? held : Math.max(aim, held);
        if (fits && pop) {

          var air = Math.min(ZOOM_EDGE_PX / scale, (winH - p.blockHeight) / 2);
          lo += air; hi -= air;
        } else if (fits) {
          hi = Math.max(hi - ZOOM_EDGE_PX / scale, Math.min(p.parkY, hi));
        }
      }
      scrollY = clamp(aim, lo, hi);
    }
    scrollY = clamp(scrollY, 0, Math.max(0, p.contentH - winH));
    var fit = { scale: scale, panX: panX, scrollY: scrollY, panXEnd: panXEnd };
    if (pop) { fit.popL = pop.popL; fit.popR = pop.popR; }
    return fit;
  }

  function popSpan(p, vTerm) {
    var lo = p.regXEnd == null ? p.regX : Math.min(p.regX, p.regXEnd);
    var far = (p.regXEnd == null ? p.regX : Math.max(p.regX, p.regXEnd)) + p.regW;
    if (p.popW > 0) { lo = p.popX || 0; far = lo + p.popW; }
    var spanW = (far - lo) * p.blockWidth;
    var reachL = Math.max(0, p.reachL || 0), reachR = Math.max(0, p.reachR || 0);

    var edge = POP_EDGE_PX + Math.max(0, p.popAir || 0);
    var scale = clamp(Math.min((p.frameW + reachL + reachR - 2 * edge) / spanW, vTerm),
      1, p.maxScale);
    var boxW = spanW * scale + 2 * edge;
    var over = Math.max(0, boxW - p.frameW);
    var popL = Math.min(over / 2, reachL);
    var popR = Math.min(over - popL, reachR);
    popL = Math.min(over - popR, reachL);

    var slack = Math.max(0, p.frameW - boxW);
    var mid = p.blockLeft + (lo + far) / 2 * p.blockWidth;
    var inset = clamp(mid - boxW / 2, 0, slack);
    var panX = p.blockLeft + lo * p.blockWidth - (edge - popL + inset) / scale;
    return {
      scale: scale, popL: popL, popR: popR,
      panX: clamp(panX, 0, Math.max(0, p.contentW - p.frameW / scale))
    };
  }

  var POP_WHOLE_MIN = 1.25;
  var POP_PAN_GAIN = 1.15;
  var POP_PAN_SCREENS = 1.6;
  function popPan(p, whole) {
    if (whole.scale >= POP_WHOLE_MIN) return null;
    var band = p.popWin.bottom - p.popWin.top;
    var fit = popSpan(p, (band + POP_PAN_SCREENS * p.frameH) / p.blockHeight);
    return fit.scale >= whole.scale * POP_PAN_GAIN && fit.scale * p.blockHeight > band ? fit : null;
  }

  function rampOrigin(from, aim, scale, env) {
    var sk = scale - 1;
    if (!(sk > 1e-3)) return from + (aim - from) * env;
    var pivot = (scale * aim - from) / sk;
    return pivot - (pivot - from) / (1 + sk * env);
  }

  function normalizeRegion(ann, mobile, base) {
    if (!ann) return null;
    var b = base || 'data-region-';
    var p = (mobile && ann.hasAttribute(b + 'm-y')) ? b + 'm-' : b;
    var y = parseFloat(ann.getAttribute(p + 'y'));
    var h = parseFloat(ann.getAttribute(p + 'h'));
    if (isNaN(y) || isNaN(h) || h <= 0) return null;
    var x = parseFloat(ann.getAttribute(p + 'x'));
    var w = parseFloat(ann.getAttribute(p + 'w'));
    var x2 = parseFloat(ann.getAttribute(p + 'x2'));
    x = (isNaN(x) || x < 0) ? 0 : x;
    w = (isNaN(w) || w <= 0) ? null : w;
    return {
      y: y, h: h, x: x, w: w,
      xEnd: (w && !isNaN(x2) && x2 >= 0 && x2 !== x) ? x2 : null
    };
  }

  function regionSpotFrac(reg) {
    var fx = reg.x || 0;
    var fw = reg.w || 1;
    if (reg.w && reg.xEnd != null) {
      var lo = Math.min(fx, reg.xEnd);
      fw = Math.max(fx, reg.xEnd) + fw - lo;
      fx = lo;
    }
    return { fx: fx, fy: reg.y, fw: fw, fh: reg.h };
  }

  function regionUnderlines(block) {
    var out = [];
    var spans = block ? block.querySelectorAll('.wt-underline') : [];
    for (var i = 0; i < spans.length; i++) {
      var n = spans[i];
      while (n && n !== block && !n.hasAttribute('data-callout')) n = n.parentNode;
      if (n === block) out.push(spans[i]);
    }
    return out;
  }

  function resolveFocusEls(content, annotations) {
    var blocks = content.querySelectorAll('[data-focus]');
    var byName = {};
    for (var b = 0; b < blocks.length; b++) {
      var nm = blocks[b].getAttribute('data-focus');
      if (nm && !byName[nm]) byName[nm] = blocks[b];
    }
    var out = [];
    for (var i = 0; i < annotations.length; i++) {
      var ann = annotations[i];
      var ref = ann.getAttribute('data-focus-ref') || ann.getAttribute('data-annotation');
      out.push((ref && byName[ref]) || blocks[i] || null);
    }

    while (out.length && out[out.length - 1] === null) out.pop();
    return out;
  }

  function publishStop(section, index, count, phase) {
    var prev = section.walkthroughStopState;
    if (prev && prev.index === index && prev.count === count && prev.phase === phase) return;
    var state = { index: index, count: count, phase: phase };
    section.walkthroughStopState = state;
    section.dispatchEvent(new CustomEvent('walkthrough:stop', { detail: state }));
  }

  function wordlessPart(ann) {
    var parts = ann.querySelectorAll('.walkthrough-callout-text[data-continues="true"]');
    for (var j = 0; j < parts.length; j++) if (!parts[j].textContent.trim()) return true;
    return false;
  }

  function stepMarks(annotations, opts) {
    var wordless = !!(opts && opts.wordless);
    var rows = Array.prototype.map.call(annotations, function(ann) {
      var n = ann.querySelectorAll('.walkthrough-callout-text').length;
      if (n < 2 || (wordless && !wordlessPart(ann))) return null;
      var row = document.createElement('span');
      row.className = 'wt-steps';
      row.setAttribute('aria-hidden', 'true');
      for (var k = 0; k < n; k++) row.appendChild(document.createElement('i'));
      var label = ann.querySelector('.walkthrough-annotation-label');
      if (label && label.nextSibling) ann.insertBefore(row, label.nextSibling);
      else ann.appendChild(row);
      return row;
    });
    return {
      paint: function(i, k) {
        var row = rows[i];
        if (!row) return;
        for (var j = 0; j < row.children.length; j++) row.children[j].classList.toggle('on', j < k);
      },
      destroy: function() {
        rows.forEach(function(row) { if (row && row.parentNode) row.parentNode.removeChild(row); });
      }
    };
  }

  var MODE_CLASSES = {
    pinned: null,
    'static': 'is-static',
    synced: 'is-synced',
    interleaved: 'is-interleaved'
  };

  var PHONE_MAX = 768;
  var TABLET_MAX = 1024;

  function actMode(section) {
    var keys = Object.keys(MODE_CLASSES);
    for (var i = 0; i < keys.length; i++) {
      var cls = MODE_CLASSES[keys[i]];
      if (cls && section.classList.contains(cls)) return keys[i];
    }
    return 'pinned';
  }

  function chromeOffset() {
    var cs = getComputedStyle(document.documentElement);
    return (parseFloat(cs.getPropertyValue('--header-height')) || 0) +
      (parseFloat(cs.getPropertyValue('--hud-height')) || 0);
  }

  function playQuietly(v) {
    var p = v.play();
    if (p && p.catch) p.catch(function () {});
  }

  function heldVideo(v) {
    return !!(v.hasAttribute && v.hasAttribute('data-ba-hold'));
  }

  function observeVideos(videos, root) {
    if (!videos.length || !('IntersectionObserver' in window)) return null;
    var io = new IntersectionObserver(function (entries) {
      entries.forEach(function (entry) {
        if (heldVideo(entry.target)) return;
        if (entry.isIntersecting) playQuietly(entry.target);
        else entry.target.pause();
      });
    }, { root: root, threshold: 0.1 });
    videos.forEach(function (v) { io.observe(v); });
    return io;
  }

  function videoRectSync(videos, screen) {
    var last = 0;
    return function sync() {
      if (!videos.length) return;
      var now = Date.now();
      if (now - last < 250) return;
      last = now;
      var sr = screen.getBoundingClientRect();
      Array.prototype.forEach.call(videos, function (v) {
        if (heldVideo(v)) return;
        var r = v.getBoundingClientRect();
        var vis = r.height > 0 && r.bottom > sr.top && r.top < sr.bottom;
        if (vis && v.paused) playQuietly(v);
        else if (!vis && !v.paused) v.pause();
      });
    };
  }

  return {
    clamp: clamp,
    easeOutCubic: easeOutCubic,
    springStep: springStep,
    smoothStep: smoothStep,
    smoothInt: smoothInt,
    trapEase: trapEase,
    debounce: debounce,
    stableViewportH: stableViewportH,
    viewport: viewport,
    rafThrottle: rafThrottle,
    debugLog: debugLog,
    zoomFit: zoomFit,
    rampOrigin: rampOrigin,
    normalizeRegion: normalizeRegion,
    regionSpotFrac: regionSpotFrac,
    regionUnderlines: regionUnderlines,
    resolveFocusEls: resolveFocusEls,
    publishStop: publishStop,
    stepMarks: stepMarks,
    MODE_CLASSES: MODE_CLASSES,
    PHONE_MAX: PHONE_MAX,
    TABLET_MAX: TABLET_MAX,
    actMode: actMode,
    chromeOffset: chromeOffset,
    playQuietly: playQuietly,
    observeVideos: observeVideos,
    videoRectSync: videoRectSync,
    SLIDE_EASE: SLIDE_EASE,
    SLIDE_RUNWAY: SLIDE_RUNWAY,
    ZOOM_EDGE_PX: ZOOM_EDGE_PX,
    POP_EDGE_PX: POP_EDGE_PX,
    outlineSpan: outlineSpan,
    RAIL_PAD_PX: RAIL_PAD_PX,
    CONTENT_KEEP_PX: CONTENT_KEEP_PX,
    contentRect: contentRect,
    ghostOutline: ghostOutline,
    sameBox: sameBox,
    sameSpec: sameSpec,
    BOX_EDGE_SNAP_PX: BOX_EDGE_SNAP_PX,
    BOX_EDGE_RUNOFF_PX: BOX_EDGE_RUNOFF_PX,
    UNDERLINE_DROP_PX: UNDERLINE_DROP_PX,
    GHOST_GAP_PX: GHOST_GAP_PX,
    SAME_BOX_PX: SAME_BOX_PX
  };
});
