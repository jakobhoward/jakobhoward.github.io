

(function () {
  'use strict';

  var CELL = 6;

  function lin(v) { v /= 255; return v <= 0.04045 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); }
  function luminance(c) { return 0.2126 * lin(c[0]) + 0.7152 * lin(c[1]) + 0.0722 * lin(c[2]); }

  function split(s) {
    var out = [], depth = 0, from = 0;
    for (var i = 0; i < s.length; i++) {
      var c = s[i];
      if (c === '(') depth++;
      else if (c === ')') depth--;
      else if (c === ',' && !depth) { out.push(s.slice(from, i).trim()); from = i + 1; }
    }
    out.push(s.slice(from).trim());
    return out;
  }

  var probe = null;
  function color(css) {
    if (!probe) { probe = document.createElement('canvas').getContext('2d', { willReadFrequently: true }); probe.canvas.width = probe.canvas.height = 1; }
    probe.clearRect(0, 0, 1, 1);
    probe.fillStyle = '#000';
    probe.fillStyle = css;
    probe.fillRect(0, 0, 1, 1);
    return probe.getImageData(0, 0, 1, 1).data;
  }

  function fade(layer) {
    var args = split(layer.slice(layer.indexOf('(') + 1, -1));
    var deg = /^(-?[\d.]+)deg$/.exec(args[0]), angle = deg ? ((+deg[1] % 360) + 360) % 360 : 180;
    var stops = (deg ? args.slice(1) : args).map(function (a) {
      var pos = /(-?[\d.]+)%\s*$/.exec(a), color = a.replace(/\s*-?[\d.]+%\s*$/, ''), alpha = 1, m;
      if (/^transparent/.test(color)) alpha = 0;
      else if ((m = /\/\s*([\d.]+)(%?)\s*\)$/.exec(color))) alpha = m[2] ? m[1] / 100 : +m[1];
      else if ((m = /^rgba\((?:[^,]+,){3}\s*([\d.]+)\s*\)$/.exec(color))) alpha = +m[1];
      return [pos ? pos[1] / 100 : 0, alpha];
    });
    return { axis: angle % 180 === 90 ? 'x' : 'y', back: angle === 270 || angle === 0, stops: stops };
  }
  function alphaAt(f, t) {
    var s = f.stops;
    if (f.back) t = 1 - t;
    if (t <= s[0][0]) return s[0][1];
    for (var i = 1; i < s.length; i++) {
      if (t <= s[i][0]) return s[i - 1][1] + (s[i][1] - s[i - 1][1]) * (t - s[i - 1][0]) / Math.max(1e-6, s[i][0] - s[i - 1][0]);
    }
    return s[s.length - 1][1];
  }

  function fadesOf(layers) {
    var cut = 0, out;
    while (cut < layers.length && isFade(layers[cut])) cut++;
    out = layers.filter(isFade).map(fade);
    out.scrim = isFade(layers[cut + 1] || '') ? fade(layers[cut + 1]) : null;
    return out;
  }
  function isFade(layer) { return layer.indexOf('linear-gradient(') === 0; }

  function placed(size, position, bw, bh, iw, ih) {
    var dw, dh, m;
    if (size === 'cover') { var k = Math.max(bw / iw, bh / ih); dw = iw * k; dh = ih * k; }
    else if (size === 'contain') { var c = Math.min(bw / iw, bh / ih); dw = iw * c; dh = ih * c; }
    else if ((m = /^([\d.]+)(%|px)(?:\s+auto)?$/.exec(size))) { dw = m[2] === '%' ? bw * m[1] / 100 : +m[1]; dh = dw * ih / iw; }
    else if ((m = /^([\d.]+)(%|px)\s+([\d.]+)(%|px)$/.exec(size))) { dw = m[2] === '%' ? bw * m[1] / 100 : +m[1]; dh = m[4] === '%' ? bh * m[3] / 100 : +m[3]; }
    else return null;
    var p = /^(-?[\d.]+)(%|px)\s+(-?[\d.]+)(%|px)$/.exec(position);
    if (!p) return null;
    return {
      x: p[2] === '%' ? (bw - dw) * p[1] / 100 : +p[1],
      y: p[4] === '%' ? (bh - dh) * p[3] / 100 : +p[3],
      w: dw, h: dh
    };
  }

  function source(cs) {
    return (/^url\(["']?(.*?)["']?\)$/.exec(split(cs.backgroundImage).pop()) || [])[1] || '';
  }

  function read(el, image, page) {
    var cs = getComputedStyle(el), bw = el.clientWidth, bh = el.clientHeight;
    var at = placed(split(cs.backgroundSize).pop(), split(cs.backgroundPosition).pop(), bw, bh, image.naturalWidth, image.naturalHeight);
    if (!at || !bw || !bh) return null;
    var w = Math.ceil(bw / CELL), h = Math.ceil(bh / CELL);
    var ctx = document.createElement('canvas').getContext('2d', { willReadFrequently: true });
    ctx.canvas.width = w; ctx.canvas.height = h;
    ctx.fillStyle = 'rgb(' + page[0] + ',' + page[1] + ',' + page[2] + ')';
    ctx.fillRect(0, 0, w, h);
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(image, at.x / CELL, at.y / CELL, at.w / CELL, at.h / CELL);
    var px;
    try { px = ctx.getImageData(0, 0, w, h).data; } catch (e) { return null; }
    var over = fadesOf(split(cs.backgroundImage)), across = over.filter(function (f) { return f.axis === 'x'; }), down = over.filter(function (f) { return f.axis === 'y'; });

    function through(list, n) {
      return Array.from({ length: n }, function (_, i) { return list.reduce(function (k, f) { return k * (1 - alphaAt(f, (i + 0.5) / n)); }, 1); });
    }
    var cols = through(across, w), rows = through(down, h), rgb = new Float32Array(w * h * 3);
    for (var y = 0; y < h; y++) for (var x = 0; x < w; x++) {
      var i = (y * w + x) * 4, o = (y * w + x) * 3, keep = cols[x] * rows[y];
      for (var c = 0; c < 3; c++) rgb[o + c] = page[c] + (px[i + c] - page[c]) * keep;
    }
    return {
      w: w, h: h, rgb: rgb, page: page,
      origin: cs.transformOrigin.split(' ').map(parseFloat),
      push: parseFloat(cs.getPropertyValue('--about-push')) || 0,
      right: !!(over.scrim && over.scrim.axis === 'x' && over.scrim.back)
    };
  }

  function soften(m, px) {
    var r = Math.max(1, Math.round(px / CELL)), from = m.rgb;
    function pass(src, step, span, lines, along) {
      var out = new Float32Array(src.length);
      for (var l = 0; l < lines; l++) for (var c = 0; c < 3; c++) {
        var base = l * along, sum = 0, n = 2 * r + 1;
        var at = function (i) { return src[(base + Math.min(span - 1, Math.max(0, i)) * step) * 3 + c]; };
        for (var k = -r; k <= r; k++) sum += at(k);
        for (var i = 0; i < span; i++) { out[(base + i * step) * 3 + c] = sum / n; sum += at(i + r + 1) - at(i - r); }
      }
      return out;
    }
    for (var p = 0; p < 3; p++) { from = pass(from, 1, m.w, m.h, m.w); from = pass(from, m.w, m.h, m.w, 1); }
    return from;
  }

  function need(map, rgb, boxes, want) {
    var s = 1 + (want.hold || 0) * map.push, ox = map.origin[0], oy = map.origin[1], page = map.page;
    var most = (want.ink + 0.05) / want.ratio - 0.05, cells = [];
    function cell(v, o, max) { return Math.min(max, Math.max(0, Math.floor((o + (v - o) / s) / CELL))); }
    boxes.forEach(function (b) {
      var x0 = cell(b.left, ox, map.w - 1), x1 = cell(b.right, ox, map.w - 1);
      var y0 = cell(b.top, oy, map.h - 1), y1 = cell(b.bottom, oy, map.h - 1);
      for (var y = y0; y <= y1; y++) for (var x = x0; x <= x1; x++) cells.push((y * map.w + x) * 3);
    });
    var c = [0, 0, 0];
    function reached(g) {
      for (var i = 0; i < cells.length; i++) {
        for (var k = 0; k < 3; k++) {
          var v = rgb[cells[i] + k];
          v += (page[k] - v) * g;
          c[k] = want.through ? want.through(v, k, g) : v;
        }
        if (luminance(c) > most) return false;
      }
      return true;
    }
    if (reached(0)) return 0;
    var lo = 0, hi = 1;
    for (var i = 0; i < 8; i++) { var mid = (lo + hi) / 2; if (reached(mid)) hi = mid; else lo = mid; }
    return hi;
  }

  window.AboutPhoto = { source: source, read: read, soften: soften, need: need, color: color, luminance: luminance };
})();
