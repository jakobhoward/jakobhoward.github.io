

(function () {
  'use strict';

  var LG = window.LiquidGlass;
  if (!LG) return;
  var util = LG.util;

  var GROW = 1.5;
  var MAX_RIM = 6;
  var SHADOW = { x: 0, y: 12, blur: 32, spread: 0, alpha: 0.35, color: [0, 0, 0] };

  var VS = [
    '#version 300 es',
    'uniform mat3 uH;',
    'uniform vec2 uRes;',
    'uniform vec4 uQuad;',
    'out vec2 vPx;',
    'void main(){',
    '  vec2 px = uQuad.xy + vec2(float(gl_VertexID & 1), float(gl_VertexID >> 1))*uQuad.zw;',
    '  vPx = px;',
    '  vec3 h = uH*vec3(px, 1.0);',
    '  gl_Position = vec4(2.0*h.x/uRes.x - h.z, h.z - 2.0*h.y/uRes.y, 0.0, h.z);',
    '}'
  ].join('\n');

  var FS = [
    '#version 300 es',
    'precision highp float;',
    'uniform sampler2D uT, uBg;',
    'uniform int uMode;',
    'uniform vec2 uSize;',
    'uniform vec4 uRect;',
    'uniform vec4 uEdge;',
    'uniform vec4 uLook;',
    'uniform vec4 uColor;',
    'uniform vec4 uShadow;',
    'uniform vec4 uGlass;',
    'uniform vec2 uFb;',
    'in vec2 vPx;',
    'out vec4 o;',
    util.glsl.sdBox,
    util.glsl.lit,

    'float cov(float d){ float w = length(vec2(dFdx(d), dFdy(d))); return clamp(0.5 - d/max(w, 1e-6), 0.0, 1.0); }',

    'vec2 erf2(vec2 x){ vec2 s = sign(x), a = abs(x); x = 1.0 + (0.278393 + (0.230389 + 0.078108*(a*a))*a)*a; x *= x; return s - s/(x*x); }',

    'float boxShadow(vec2 p, vec2 lo, vec2 hi, float sg, float r){',
    '  vec2 c = (lo + hi)*0.5, h = max((hi - lo)*0.5, vec2(0.0)); p -= c; r = min(r, min(h.x, h.y));',
    '  float y0 = clamp(-3.0*sg, p.y - h.y, p.y + h.y), y1 = clamp(3.0*sg, p.y - h.y, p.y + h.y);',
    '  float st = (y1 - y0)/8.0, y = y0 + st*0.5, v = 0.0;',
    '  for (int i = 0; i < 8; i++){',
    '    float dy = min(h.y - r - abs(p.y - y), 0.0);',
    '    float hx = h.x - r + sqrt(max(0.0, r*r - dy*dy));',
    '    vec2 e = erf2((p.x + vec2(-hx, hx))*(0.70710678/sg));',
    '    v += 0.5*(e.y - e.x)*exp(-y*y/(2.0*sg*sg))*st; y += st; }',
    '  return v/(2.5066283*sg); }',
    'void main(){',
    '  vec2 p = vPx;',
    '  vec2 hb = (uRect.zw - uRect.xy)*0.5, cc = uRect.xy + hb;',
    '  if (uMode == 0) {',
    '    float sx = 1.0/max(length(vec2(dFdx(p.x), dFdy(p.x))), 1e-6), sy = 1.0/max(length(vec2(dFdx(p.y), dFdy(p.y))), 1e-6);',

    '    vec4 d = vec4((uRect.x - p.x)*sx, (uRect.y - p.y)*sy, (p.x - uRect.z)*sx, (p.y - uRect.w)*sy);',
    '    vec4 k = mix(step(d, vec4(0.5)), clamp(0.5 - d, 0.0, 1.0), uEdge);',
    '    float c = min(min(k.x, k.y), min(k.z, k.w));',

    '    if (uLook.w > 0.5) { vec2 hc = vec2(uSize.x, uLook.w > 1.5 ? uRect.w : uSize.y)*0.5; float dd = sdBox(p, hc, hc, uLook.z);',
    '      c = min(c, uLook.w > 1.5 ? cov(dd) : cov(dd - length(vec2(dFdx(dd), dFdy(dd))))); }',
    '    if (c <= 0.0) discard;',
    '    vec4 t = texture(uT, p/uSize, -0.2);',
    '    o = vec4(t.rgb*uLook.y, t.a)*(uLook.x*c);',
    '  } else if (uMode == 1) {',
    '    float a = boxShadow(p - uShadow.xy, uRect.xy - uShadow.w, uRect.zw + uShadow.w, max(uShadow.z, 0.01), uLook.z + uShadow.w);',

    '    a *= 1.0 - cov(sdBox(p, cc, hb, uLook.w > 0.5 ? 0.0 : uLook.z));',
    '    if (a <= 0.0) discard;',
    '    o = uColor*(a*uLook.x);',
    '  } else if (uMode == 2) {',
    '    float c = cov(sdBox(p, cc, hb, uLook.z));',
    '    if (c <= 0.0) discard;',
    '    o = vec4(uColor.rgb*uLook.y, uColor.a)*(uLook.x*c);',
    '  } else {',
    '    float d = sdBox(p, cc, hb, uLook.z);',
    '    vec2 g = vec2(dFdx(d), dFdy(d)); float w = max(length(g), 1e-6);',
    '    float c = clamp(0.5 - d/w, 0.0, 1.0);',
    '    if (c <= 0.0) discard;',
    '    vec2 fc = gl_FragCoord.xy;',
    '    vec4 under = texture(uBg, fc/uFb);',
    '    float k = uGlass.x, rim = uGlass.y;',
    '    float inside = -d/w/uGlass.z;',
    '    float f = rim > 0.0 ? clamp(1.0 - inside/rim, 0.0, 1.0) : 0.0;',
    '    vec2 off = -(g/w)*f*f*rim*uGlass.z*0.75*k;',
    '    vec4 bg = vec4(texture(uBg, (fc + off*0.92)/uFb).r, texture(uBg, (fc + off)/uFb).g,',
    '      texture(uBg, (fc + off*1.1)/uFb).b, texture(uBg, (fc + off)/uFb).a);',
    '    float body = 0.07*k;',
    '    vec4 col = vec4(vec3(0.84, 0.89, 1.0)*body, body) + bg*(1.0 - body);',
    '    float top = exp(-pow((p.y - uRect.y)/2.5, 2.0))*0.22;',
    '    float hair = exp(-pow(inside - 0.6, 2.0)*1.2)*0.3;',
    '    o = mix(under, lit(col, (top + hair)*k), c);',
    '  }',
    '}'
  ].join('\n');

  function squareToQuad(q) {
    var x0 = q[0][0], y0 = q[0][1], x1 = q[1][0], y1 = q[1][1];
    var x2 = q[2][0], y2 = q[2][1], x3 = q[3][0], y3 = q[3][1];
    var sx = x0 - x1 + x2 - x3, sy = y0 - y1 + y2 - y3;
    if (Math.abs(sx) < 1e-9 && Math.abs(sy) < 1e-9) {
      return [x1 - x0, x3 - x0, x0, y1 - y0, y3 - y0, y0, 0, 0, 1];
    }
    var dx1 = x1 - x2, dx2 = x3 - x2, dy1 = y1 - y2, dy2 = y3 - y2;
    var det = dx1 * dy2 - dx2 * dy1;
    if (Math.abs(det) < 1e-9) return null;
    var g = (sx * dy2 - dx2 * sy) / det, h = (dx1 * sy - sx * dy1) / det;
    return [x1 - x0 + g * x1, x3 - x0 + h * x3, x0, y1 - y0 + g * y1, y3 - y0 + h * y3, y0, g, h, 1];
  }

  function rectToQuad(rect, quad) {
    var S = squareToQuad(quad);
    if (!S || !(rect.w > 0) || !(rect.h > 0)) return null;
    var a = 1 / rect.w, e = 1 / rect.h, c = -(rect.x || 0) * a, f = -(rect.y || 0) * e;
    return [S[0] * a, S[1] * e, S[0] * c + S[1] * f + S[2],
      S[3] * a, S[4] * e, S[3] * c + S[4] * f + S[5],
      S[6] * a, S[7] * e, S[6] * c + S[7] * f + S[8]];
  }

  function toDOMMatrix(H) {
    return new DOMMatrix([H[0], H[3], 0, H[6], H[1], H[4], 0, H[7], 0, 0, 1, 0, H[2], H[5], 0, H[8]]);
  }
  function toMat3(H, out) {
    out = out || new Float32Array(9);
    out[0] = H[0]; out[1] = H[3]; out[2] = H[6];
    out[3] = H[1]; out[4] = H[4]; out[5] = H[7];
    out[6] = H[2]; out[7] = H[5]; out[8] = H[8];
    return out;
  }

  function fromDOMMatrix(m) {
    return [m.m11, m.m21, m.m41, m.m12, m.m22, m.m42, m.m14, m.m24, m.m44];
  }

  function homography(rect, quad) {
    var H = rectToQuad({ x: rect.x || 0, y: rect.y || 0, w: rect.w, h: rect.h }, quad);
    return H ? { H: H, mat3: toMat3(H), matrix: toDOMMatrix(H) } : null;
  }

  function area(q) {
    var s = 0;
    for (var i = 0; i < 4; i++) { var a = q[i], b = q[(i + 1) & 3]; s += a[0] * b[1] - b[0] * a[1]; }
    return s / 2;
  }

  function apply(m, x, y, z) {
    var w = m.m14 * x + m.m24 * y + m.m34 * z + m.m44;
    return [(m.m11 * x + m.m21 * y + m.m31 * z + m.m41) / w,
      (m.m12 * x + m.m22 * y + m.m32 * z + m.m42) / w,
      (m.m13 * x + m.m23 * y + m.m33 * z + m.m43) / w];
  }

  function perspective(p, d, ex, ey) {
    if (!d) return [p[0], p[1]];
    var k = d - p[2];
    if (k <= 1e-6) return null;
    k = d / k;
    return [ex + (p[0] - ex) * k, ey + (p[1] - ey) * k];
  }

  function project(rect, t, o) {
    o = o || {};
    var org = o.origin || [rect.x + rect.w / 2, rect.y + rect.h / 2, 0];
    var ox = org[0], oy = org[1], oz = org[2] || 0;
    var d = +o.perspective || 0, eye = o.eye || [ox, oy];
    var xs = [rect.x, rect.x + rect.w, rect.x + rect.w, rect.x];
    var ys = [rect.y, rect.y, rect.y + rect.h, rect.y + rect.h];
    var q = [], z = 0;
    for (var i = 0; i < 4; i++) {
      var p = apply(t, xs[i] - ox, ys[i] - oy, -oz);
      p[0] += ox; p[1] += oy; p[2] += oz;
      var s = perspective(p, d, eye[0], eye[1]);
      if (!s) return null;
      q.push(s);
      z += p[2] / 4;
    }
    q.z = z;
    q.facing = area(q) / Math.max(1e-9, rect.w * rect.h);
    return q;
  }

  var FACES = {
    front: [[-1, -1, 1], [1, -1, 1], [1, 1, 1], [-1, 1, 1]],
    back: [[1, -1, -1], [-1, -1, -1], [-1, 1, -1], [1, 1, -1]],
    left: [[-1, -1, -1], [-1, -1, 1], [-1, 1, 1], [-1, 1, -1]],
    right: [[1, -1, 1], [1, -1, -1], [1, 1, -1], [1, 1, 1]],
    top: [[-1, -1, -1], [1, -1, -1], [1, -1, 1], [-1, -1, 1]],
    bottom: [[-1, 1, 1], [1, 1, 1], [1, 1, -1], [-1, 1, -1]]
  };
  var FACE_NAMES = ['front', 'back', 'left', 'right', 'top', 'bottom'];
  function mid(a, b) { return [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2]; }

  function cubeFaces(size, rot, o) {
    o = o || {};
    var h = size / 2;
    var c = o.center || [h, h];
    var C = [c[0], c[1], -h];
    var d = +o.perspective || 0, eye = o.eye || [c[0], c[1]];
    var R = rot || new DOMMatrix();
    var tw = o.twist && +o.twist.angle % 360 ? o.twist : null;
    var ax = tw ? (tw.axis === 'x' ? 0 : 1) : -1, layer = tw ? (tw.layer < 0 ? -1 : 1) : 0;
    var T = tw ? new DOMMatrix().rotateAxisAngle(ax === 0 ? 1 : 0, ax === 1 ? 1 : 0, 0, +tw.angle) : null;
    var parts = [];

    function add(face, part, lay, src, pts) {
      if (T && lay === layer) pts = pts.map(function (p) { return apply(T, p[0], p[1], p[2]); });
      var w3 = pts.map(function (p) { var r = apply(R, p[0] * h, p[1] * h, p[2] * h); return [r[0] + C[0], r[1] + C[1], r[2] + C[2]]; });
      var q = [], z = 0;
      for (var i = 0; i < 4; i++) {
        var s = perspective(w3[i], d, eye[0], eye[1]);
        if (!s) return;
        q.push(s);
        z += w3[i][2] / 4;
      }

      var u = [w3[1][0] - w3[0][0], w3[1][1] - w3[0][1], w3[1][2] - w3[0][2]];
      var v = [w3[3][0] - w3[0][0], w3[3][1] - w3[0][1], w3[3][2] - w3[0][2]];
      var n = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]];
      var cx = (w3[0][0] + w3[2][0]) / 2, cy = (w3[0][1] + w3[2][1]) / 2, cz = (w3[0][2] + w3[2][2]) / 2;
      var view = d ? [eye[0] - cx, eye[1] - cy, d - cz] : [0, 0, 1];
      var nl = Math.hypot(n[0], n[1], n[2]) || 1, vl = Math.hypot(view[0], view[1], view[2]) || 1;
      var facing = (n[0] * view[0] + n[1] * view[1] + n[2] * view[2]) / nl / vl;
      if (facing <= 1e-6 || area(q) <= 0) return;
      parts.push({ face: face, part: part, layer: lay, src: src, quad: q, facing: facing, z: z });
    }

    FACE_NAMES.forEach(function (name) {
      var P = FACES[name];
      if (!tw) { add(name, null, 0, { x: 0, y: 0, w: 1, h: 1 }, P); return; }
      var du = P[1][ax] - P[0][ax], dv = P[3][ax] - P[0][ax];
      if (!du && !dv) { add(name, null, P[0][ax] < 0 ? -1 : 1, { x: 0, y: 0, w: 1, h: 1 }, P); return; }
      var A, B, sa, sb;
      if (du) {
        var mt = mid(P[0], P[1]), mb = mid(P[3], P[2]);
        A = [P[0], mt, mb, P[3]]; B = [mt, P[1], P[2], mb];
        sa = { x: 0, y: 0, w: 0.5, h: 1 }; sb = { x: 0.5, y: 0, w: 0.5, h: 1 };
      } else {
        var ml = mid(P[0], P[3]), mr = mid(P[1], P[2]);
        A = [P[0], P[1], mr, ml]; B = [ml, mr, P[2], P[3]];
        sa = { x: 0, y: 0, w: 1, h: 0.5 }; sb = { x: 0, y: 0.5, w: 1, h: 0.5 };
      }
      [[A, sa], [B, sb]].forEach(function (it) {
        var q = it[0], cAx = (q[0][ax] + q[2][ax]) / 2, lay = cAx < 0 ? -1 : 1;
        add(name, ax === 1 ? (lay < 0 ? 'top' : 'bottom') : (lay < 0 ? 'left' : 'right'), lay, it[1], q);
      });
    });
    if (tw) {

      var plus = ax === 1 ? FACES.bottom : FACES.right, minus = ax === 1 ? FACES.top : FACES.left;
      var flat = function (P) { return P.map(function (p) { var q = p.slice(); q[ax] = 0; return q; }); };
      add('core', null, -1, null, flat(plus));
      add('core', null, 1, null, flat(minus));

      var N = apply(R, ax === 0 ? 1 : 0, ax === 1 ? 1 : 0, 0), O = apply(R, 0, 0, 0);
      N = [N[0] - O[0], N[1] - O[1], N[2] - O[2]];
      var side = d ? N[0] * (eye[0] - C[0]) + N[1] * (eye[1] - C[1]) + N[2] * (d - C[2]) : N[2];
      var near = side > 0 ? 1 : -1;
      parts.sort(function (a, b) { return (a.layer === near) - (b.layer === near) || a.z - b.z; });
    } else {
      parts.sort(function (a, b) { return a.z - b.z; });
    }
    return parts;
  }

  function num(v, d) { v = +v; return isFinite(v) ? v : d; }

  function shown(el) {
    if (el.checkVisibility) return el.checkVisibility({ visibilityProperty: true });
    var cs = getComputedStyle(el);
    return cs.visibility !== 'hidden' && cs.display !== 'none';
  }

  LG.scene = function (opts) {
    opts = opts || {};
    var wrapEl = opts.wrap || null;
    var bl = opts.bleed || {};
    var bleed = wrapEl ? { t: 0, r: 0, b: 0, l: 0 } : { t: num(bl.t, 0), r: num(bl.r, 0), b: num(bl.b, 0), l: num(bl.l, 0) };
    var ownSize = !wrapEl && (bleed.t || bleed.r || bleed.b || bleed.l || typeof opts.size === 'function');
    var SH = {};
    for (var k in SHADOW) SH[k] = opts.shadow && opts.shadow[k] != null ? opts.shadow[k] : SHADOW[k];
    var rim = Math.max(0, Math.min(MAX_RIM, num(opts.glassRim, 0)));
    var children = (opts.ground ? [opts.ground] : []).concat(opts.children || []);
    var pieces = (opts.pieces || []).slice().sort(function (a, b) {
      return a === b ? 0 : a.compareDocumentPosition(b) & Node.DOCUMENT_POSITION_FOLLOWING ? -1 : 1;
    });
    var own = children.concat(pieces);

    var held = new Map(), stands = [], lazy = [];
    own.forEach(function (el) {
      held.set(el, {
        style: el.getAttribute('style'),
        pe: el.style.getPropertyValue('pointer-events'), pePri: el.style.getPropertyPriority('pointer-events'),
        width: el.style.getPropertyValue('width'), widthPri: el.style.getPropertyPriority('width'),
        peOn: el.isConnected ? getComputedStyle(el).pointerEvents : 'auto'
      });
      var imgs = Array.prototype.slice.call(el.querySelectorAll('img[loading="lazy"]'));
      if (el.tagName === 'IMG' && el.loading === 'lazy') imgs.push(el);
      imgs.forEach(function (img) { lazy.push(img); img.loading = 'eager'; });
    });

    var was = new Map(), homes = new Map(), tops = new Map(), rel = new Map(), frac = new Map();
    children.forEach(function (el) {
      if (!el.parentNode || !el.isConnected) return;
      var r = el.getBoundingClientRect(), p = el.offsetParent;
      var pr = p ? p.getBoundingClientRect() : { left: -window.scrollX, top: -window.scrollY };
      was.set(el, r);
      el.style.setProperty('width', getComputedStyle(el).width);
      var copy = el.cloneNode(true);
      [copy].concat(Array.prototype.slice.call(copy.querySelectorAll('[id],[name],[autoplay]'))).forEach(function (n) {
        n.removeAttribute('id'); n.removeAttribute('name'); n.removeAttribute('autoplay');
      });
      copy.setAttribute('aria-hidden', 'true');
      copy.inert = true;
      var cs = copy.style;
      cs.position = 'absolute';
      cs.margin = '0';
      cs.pointerEvents = 'none';
      cs.left = (r.left - pr.left - (p ? p.clientLeft - p.scrollLeft : 0)) + 'px';
      cs.top = (r.top - pr.top - (p ? p.clientTop - p.scrollTop : 0)) + 'px';
      el.parentNode.insertBefore(copy, el);
      stands.push(copy);
    });
    pieces.forEach(function (el) {
      for (var c = el.parentElement; c && !was.has(c); c = c.parentElement) {}
      if (!c) return;
      var r = el.getBoundingClientRect(), cr = was.get(c);
      rel.set(el, [r.left - cr.left, r.top - cr.top]);
    });

    var api = { stats: { draws: 0, skips: 0, places: 0, cpu: 0, cpuMax: 0 } };
    var s = null, gl = null, U = null, gone = false, live = false;
    var list = opts.pose || null, posed = !!list, wanted = null;
    var boxes = new Map(), radii = new WeakMap(), placed = new Map(), on = new Map();
    var content = { w: 0, h: 0 }, applied = null, origin = [bleed.l, bleed.t], layoutOrigin = [0, 0];
    var sigN = [], sigT = [], drawnRecs = [], ro = null, copyTex = null, copyW = 0, copyH = 0;
    var mat = new Float32Array(9), lastMode = -1, lastOrder = [];

    function cleanup() {
      gone = true;
      if (ro) ro.disconnect();
      stands.forEach(function (c) { if (c.parentNode) c.parentNode.removeChild(c); });
      own.forEach(function (el) {
        var h = held.get(el);
        el.style.setProperty('pointer-events', h.pe, h.pePri);
        if (children.indexOf(el) !== -1) el.style.setProperty('width', h.width, h.widthPri);

        if (h.style == null && el.getAttribute('style') === '') el.removeAttribute('style');
      });
      lazy.forEach(function (img) { img.loading = 'lazy'; });
    }

    function measure() {
      if (!ownSize) return;
      var w = 0, h = 0;
      if (typeof opts.size === 'function') { var z = opts.size() || {}; w = num(z.w, 0); h = num(z.h, 0); }
      else children.forEach(function (el) { var at = homes.get(el) || [0, 0]; w = Math.max(w, at[0] + el.offsetWidth); h = Math.max(h, at[1] + el.offsetHeight); });
      w = Math.ceil(w - 0.001); h = Math.ceil(h - 0.001);
      if (content.w === w && content.h === h && applied) return;
      content = { w: w, h: h };
      applied = [w + bleed.l + bleed.r, h + bleed.t + bleed.b];
      var cs = s.canvas.style;
      cs.width = applied[0] + 'px';
      cs.height = applied[1] + 'px';
      cs.margin = (margin[0] - bleed.t) + 'px ' + (margin[1] - bleed.r) + 'px ' + (margin[2] - bleed.b) + 'px ' + (margin[3] - bleed.l) + 'px';
      cs.maxWidth = cs.maxHeight = 'none';
      boxes.clear();
    }

    function top(el) {
      var t = tops.get(el);
      if (t === undefined) {
        for (t = el; t && !homes.has(t); t = t.parentElement) {}
        tops.set(el, t = t || null);
      }
      return t;
    }

    function snap(v) { var d = s ? s.dpr : 1; return Math.round(v * d) / d; }
    function box(el) {
      var b = boxes.get(el);
      if (!b) {
        var l = util.layoutBox(el, s.canvas), c = top(el), x = l.x - layoutOrigin[0], y = l.y - layoutOrigin[1];
        if (c) {
          var lc = c === el ? l : util.layoutBox(c, s.canvas), h = homes.get(c), f = frac.get(el);
          if (c !== el && !f) {
            var pr = rel.get(el);
            frac.set(el, f = pr ? [pr[0] - (l.x - lc.x), pr[1] - (l.y - lc.y)] : [0, 0]);
          }
          x = snap(h[0] + l.x - lc.x + (f ? f[0] : 0));
          y = snap(h[1] + l.y - lc.y + (f ? f[1] : 0));
        }
        b = { x: x, y: y, w: l.w, h: l.h };
        boxes.set(el, b);
      }
      return b;
    }
    function rest(el) { var b = box(el); return new DOMMatrix([1, 0, 0, 1, b.x, b.y]); }
    function restPose() { return own.map(function (el) { return { el: el }; }); }

    function corner(el) {
      var r = radii.get(el);
      if (r == null) {
        var cs = getComputedStyle(el), v = cs.borderTopLeftRadius;
        r = { px: v.indexOf('%') !== -1 ? 0 : parseFloat(v) || 0, pct: v.indexOf('%') !== -1 ? parseFloat(v) / 100 : 0, cast: cs.boxShadow !== 'none' };
        radii.set(el, r);
      }
      return r;
    }

    function opacity(el, memo) {
      if (!el || el === s.canvas || el === document.body) return 1;
      var v = memo.get(el);
      if (v != null) return v;
      v = parseFloat(getComputedStyle(el).opacity);
      if (!(v >= 0)) v = 1;
      v *= opacity(el.parentElement, memo);
      memo.set(el, v);
      return v;
    }

    function setWanted(l) {
      var next = new Set();
      (l || []).forEach(function (e) { if (e && e.el) next.add(e.el); });
      var need = false;
      if (wanted && s) {
        wanted.forEach(function (el) { if (!next.has(el)) s.retake(el); });
        next.forEach(function (el) { if (!wanted.has(el) || !s.picture(el)) need = true; });
      }
      wanted = next;
      if (need && s) s.paint();
    }

    function setPE(el, yes) {
      if (on.get(el) === yes) return;
      on.set(el, yes);
      el.style.setProperty('pointer-events', yes ? held.get(el).peOn : 'none');
    }

    function resolve(e, memo) {
      if (!e || e.visible === false) return null;
      var r = { e: e, el: e.el || null, kind: e.el ? 0 : e.fill ? 2 : e.glass != null ? 3 : -1 };
      if (r.kind < 0) return null;
      var w, h;
      if (r.el) {
        if (!held.has(r.el) && r.el !== s.frame) return null;
        if (!shown(r.el)) return null;
        r.pic = s.picture(r.el);
        if (!r.pic) { r.missing = true; return r; }
        w = r.pic.w / s.dpr; h = r.pic.h / s.dpr;
        r.alpha = opacity(r.el, memo) * num(e.alpha, 1);
      } else {
        var z = e.size || [0, 0];
        w = num(z[0], 0); h = num(z[1], 0);
        r.alpha = num(e.alpha, 1);
      }
      if (!(w > 0 && h > 0) || r.alpha <= 0.001) return null;
      var src = e.src || null;
      var x0 = src ? src.x * w : 0, y0 = src ? src.y * h : 0;
      var x1 = src ? (src.x + src.w) * w : w, y1 = src ? (src.y + src.h) * h : h;

      var part = { x: x0, y: y0, w: x1 - x0, h: y1 - y0 };
      r.clipped = 0;
      if (e.clipH != null && e.clipH < y1) { y1 = Math.max(y0, +e.clipH); r.clipped = 1; }
      if (y1 - y0 < 0.5 || x1 - x0 < 0.5) return null;
      r.size = [w, h];
      r.rect = [x0, y0, x1, y1];
      r.edge = [src && src.x > 0.001 ? 0 : 1, src && src.y > 0.001 ? 0 : 1,
        src && src.x + src.w < 0.999 ? 0 : 1, r.clipped || !src || src.y + src.h >= 0.999 ? 1 : 0];
      var H;
      if (e.quad) H = rectToQuad(part, e.quad);
      else if (e.m || e.H) { var m = e.m || e.H; H = m.matrix ? m.H : fromDOMMatrix(m); }
      else if (r.el) { var b = box(r.el); H = [1, 0, b.x, 0, 1, b.y, 0, 0, 1]; }
      else H = null;
      if (!H) return null;

      H = [H[0] + origin[0] * H[6], H[1] + origin[0] * H[7], H[2] + origin[0] * H[8],
        H[3] + origin[1] * H[6], H[4] + origin[1] * H[7], H[5] + origin[1] * H[8], H[6], H[7], H[8]];
      r.H = H;
      var q = corners(H, x0, y0, x1, y1);
      if (!q) return null;
      r.area = area(q);
      if (r.area <= 0 && !e.twoSided) return null;
      r.quad = q;
      r.shade = num(e.shade, 1);
      var cn = r.el ? corner(r.el) : null;
      r.radius = e.radius != null ? +e.radius : cn ? cn.px || cn.pct * Math.min(w, h) : 0;
      r.cast = !!(cn && cn.cast && r.radius > 0);
      if (r.clipped) r.clipped = 2;
      if (e.shadow && r.kind !== 3) {
        var so = typeof e.shadow === 'object' ? e.shadow : null, str = so ? num(so.strength, 1) : e.shadow === true ? 1 : num(e.shadow, 0);
        var g = function (k) { return so && so[k] != null ? so[k] : SH[k]; };
        if (str > 0) r.shadow = { x: +g('x'), y: +g('y'), sigma: +g('blur') / 2, spread: +g('spread'), alpha: +g('alpha') * str, color: g('color') };
        if (r.shadow) {
          var reach = 3 * r.shadow.sigma + Math.max(Math.abs(r.shadow.x), Math.abs(r.shadow.y)) + Math.abs(r.shadow.spread) + 1;
          if (!corners(H, x0 - reach, y0 - reach, x1 + reach, y1 + reach)) r.shadow = null;
          else r.shadow.reach = reach;
        }
      }
      if (r.cast && !r.clipped && !r.shadow) r.clipped = 1;
      if (r.kind === 3) r.glass = Math.max(0, Math.min(1, num(e.glass, 1)));
      if (r.kind === 2) r.color = e.fill;
      return r;
    }

    function corners(H, x0, y0, x1, y1) {
      var xs = [x0, x1, x1, x0], ys = [y0, y0, y1, y1], q = [];
      for (var i = 0; i < 4; i++) {
        var w = H[6] * xs[i] + H[7] * ys[i] + H[8];
        if (w <= 1e-6) return null;
        q.push([(H[0] * xs[i] + H[1] * ys[i] + H[2]) / w, (H[3] * xs[i] + H[4] * ys[i] + H[5]) / w]);
      }
      return q;
    }

    function signature(recs) {
      var n = [s.W, s.H, s.dpr, recs.length], t = [];
      recs.forEach(function (r) {
        n.push(r.kind, r.alpha, r.shade, r.radius, r.clipped, r.glass || 0);
        n.push.apply(n, r.H); n.push.apply(n, r.rect);
        if (r.pic) { n.push(r.pic.uploads); t.push(r.pic.t); }
        if (r.shadow) n.push(r.shadow.x, r.shadow.y, r.shadow.sigma, r.shadow.spread, r.shadow.alpha);
        if (r.color) n.push.apply(n, r.color);
      });
      var same = n.length === sigN.length && t.length === sigT.length;
      for (var i = 0; same && i < n.length; i++) same = n[i] === sigN[i];
      for (var j = 0; same && j < t.length; j++) same = t[j] === sigT[j];
      sigN = n; sigT = t;
      return same;
    }

    function mode(m) { if (m !== lastMode) { gl.uniform1i(U.uMode, m); lastMode = m; } }
    function quadUniforms(r, grow) {
      gl.uniformMatrix3fv(U.uH, false, toMat3(r.H, mat));
      gl.uniform4f(U.uQuad, r.rect[0] - grow, r.rect[1] - grow, r.rect[2] - r.rect[0] + 2 * grow, r.rect[3] - r.rect[1] + 2 * grow);
      gl.uniform4f(U.uRect, r.rect[0], r.rect[1], r.rect[2], r.rect[3]);
    }

    function copyUnder(r) {
      var cw = s.canvas.width, ch = s.canvas.height;
      if (!copyTex || copyW !== cw || copyH !== ch) {
        if (copyTex) gl.deleteTexture(copyTex);
        copyTex = gl.createTexture();
        gl.bindTexture(gl.TEXTURE_2D, copyTex);
        gl.texStorage2D(gl.TEXTURE_2D, 1, gl.RGBA8, cw, ch);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
        copyW = cw; copyH = ch;
      }
      var xs = r.quad.map(function (p) { return p[0] * s.dpr; }), ys = r.quad.map(function (p) { return ch - p[1] * s.dpr; });
      var x0 = Math.max(0, Math.floor(Math.min.apply(null, xs)) - 2), x1 = Math.min(cw, Math.ceil(Math.max.apply(null, xs)) + 2);
      var y0 = Math.max(0, Math.floor(Math.min.apply(null, ys)) - 2), y1 = Math.min(ch, Math.ceil(Math.max.apply(null, ys)) + 2);
      gl.activeTexture(gl.TEXTURE1);
      gl.bindTexture(gl.TEXTURE_2D, copyTex);
      if (x1 > x0 && y1 > y0) gl.copyTexSubImage2D(gl.TEXTURE_2D, 0, x0, y0, x0, y0, x1 - x0, y1 - y0);
      gl.activeTexture(gl.TEXTURE0);
    }

    function paint(recs) {
      gl.clearColor(0, 0, 0, 0);
      gl.clear(gl.COLOR_BUFFER_BIT);
      gl.enable(gl.BLEND);
      gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
      gl.uniform2f(U.uRes, s.W, s.H);
      gl.uniform2f(U.uFb, s.canvas.width, s.canvas.height);
      lastMode = -1;
      recs.forEach(function (r) {
        if (r.shadow) {
          var sh = r.shadow, c = sh.color || [0, 0, 0];
          mode(1);
          quadUniforms(r, sh.reach);
          gl.uniform4f(U.uLook, r.alpha, 1, r.radius, r.cast && !r.clipped ? 1 : 0);
          gl.uniform4f(U.uShadow, sh.x, sh.y, sh.sigma, sh.spread);
          gl.uniform4f(U.uColor, c[0] * sh.alpha, c[1] * sh.alpha, c[2] * sh.alpha, sh.alpha);
          gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
        }
        mode(r.kind);
        quadUniforms(r, GROW);
        gl.uniform4f(U.uLook, r.alpha, r.shade, r.radius, r.clipped);
        if (r.kind === 0) {
          gl.uniform2f(U.uSize, r.size[0], r.size[1]);
          gl.uniform4f(U.uEdge, r.edge[0], r.edge[1], r.edge[2], r.edge[3]);
          gl.bindTexture(gl.TEXTURE_2D, r.pic.t);
        } else if (r.kind === 2) {
          var f = r.color, a = num(f[3], 1);
          gl.uniform4f(U.uColor, f[0] * a, f[1] * a, f[2] * a, a);
        } else {
          copyUnder(r);
          gl.uniform4f(U.uGlass, r.glass, rim, s.dpr, 0);
          gl.disable(gl.BLEND);
        }
        gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
        if (r.kind === 3) gl.enable(gl.BLEND);
      });
    }

    function geometry(recs) {
      var pick = new Map(), order = [], under = [];
      recs.forEach(function (r) {
        if (r.kind !== 0 || r.e.hit === false) return;
        var p = pick.get(r.el);
        if (!p) (r.e.hit === 'under' ? under : order).push(r.el);
        if (!p || (r.e.hit === true && p.e.hit !== true) || (p.e.hit !== true && r.area > p.area)) pick.set(r.el, r);
      });
      order = under.concat(order);
      own.forEach(function (el) { setPE(el, pick.has(el)); });
      var moved = order.length !== lastOrder.length;
      for (var j = 0; !moved && j < order.length; j++) moved = order[j] !== lastOrder[j];
      for (var k = 0; !moved && k < order.length; k++) {
        var last = placed.get(order[k]), H = pick.get(order[k]).H;
        moved = !last;
        for (var i = 0; !moved && i < 9; i++) moved = last[i] !== H[i];
      }
      if (!moved) return;
      lastOrder = order;
      order.forEach(function (el) {
        var H = pick.get(el).H;
        placed.set(el, H.slice());
        s.place(el, toDOMMatrix(H));
        api.stats.places++;
      });
    }

    function seat() {
      own.forEach(function (el) {
        var b = box(el), H = [1, 0, b.x + origin[0], 0, 1, b.y + origin[1], 0, 0, 1];
        placed.set(el, H);
        s.place(el, toDOMMatrix(H));
        setPE(el, true);
      });
    }

    function draw(now) {
      if (gone) return false;
      if (applied && (Math.abs(s.W - applied[0]) > 0.5 || Math.abs(s.H - applied[1]) > 0.5)) return false;
      var t0 = performance.now();
      if (opts.frame) {
        var l = opts.frame(now, api);
        if (l) { list = l; posed = true; setWanted(list); }
      }
      var cur = list || restPose(), memo = new Map(), recs = [], missing = false;
      for (var i = 0; i < cur.length; i++) {
        var r = resolve(cur[i], memo);
        if (!r) continue;
        if (r.missing) { missing = true; continue; }
        recs.push(r);
      }

      if (!live && (missing || (!recs.some(function (q) { return q.kind === 0; }) &&
        cur.some(function (e) { return e && e.el && e.visible !== false; })))) return false;
      if (signature(recs)) { api.stats.skips++; geometry(recs); return true; }
      paint(recs);
      geometry(recs);
      drawnRecs = recs;
      var ms = performance.now() - t0;
      api.stats.draws++;
      api.stats.cpu = ms;
      api.stats.cpuMax = Math.max(api.stats.cpuMax, ms);
      return true;
    }

    function empty() {
      var pics = drawnRecs.filter(function (r) { return r.kind === 0; }).slice(0, 8);
      if (!pics.length) return false;
      var fb = gl.createFramebuffer(), px = new Uint8Array(4), seen = 0;
      try {
        gl.bindFramebuffer(gl.FRAMEBUFFER, fb);
        pics.forEach(function (r) {
          gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, r.pic.t, 0);
          for (var i = 1; i <= 3; i++) for (var j = 1; j <= 3; j++) {
            gl.readPixels(Math.floor(r.pic.w * i / 4), Math.floor(r.pic.h * j / 4), 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px);
            if (px[3] > 0) seen++;
          }
        });
      } catch (err) { return false; } finally {
        gl.bindFramebuffer(gl.FRAMEBUFFER, null);
        gl.deleteFramebuffer(fb);
      }
      return seen === 0;
    }

    s = LG.surface({
      parent: opts.parent, before: opts.before, wrap: wrapEl, pad: opts.pad,
      className: opts.className,
      children: children, pieces: pieces,
      drawOnPaint: opts.drawOnPaint,
      vs: VS, fs: FS,
      uniforms: ['uH', 'uRes', 'uQuad', 'uT', 'uBg', 'uMode', 'uSize', 'uRect', 'uEdge', 'uLook', 'uColor', 'uShadow', 'uGlass', 'uFb'],
      wants: function (el) { return (!wanted || wanted.has(el)) && shown(el); },
      draw: draw,
      busy: function (now) { return !!(opts.busy && opts.busy(now, api)); },
      resized: function () { boxes.clear(); },
      ready: function () { return empty() ? 'the pictures came back empty' : null; },
      onLive: function () {
        live = true;
        stands.forEach(function (c) { if (c.parentNode) c.parentNode.removeChild(c); });
        if (opts.onLive) opts.onLive(api);
      },
      cleanup: cleanup,
      onDemote: opts.onDemote
    });
    if (!s) return null;
    gl = s.gl; U = s.U;
    gl.uniform1i(U.uT, 0);
    gl.uniform1i(U.uBg, 1);
    if (wrapEl) layoutOrigin = origin = (function () { var b = util.layoutBox(wrapEl, s.canvas); return [b.x, b.y]; })();
    else {
      s.canvas.style.pointerEvents = 'none';
      if (getComputedStyle(s.canvas).display === 'inline') s.canvas.style.display = 'block';
    }

    var mc = getComputedStyle(s.canvas), margin = ['Top', 'Right', 'Bottom', 'Left'].map(function (k) { return parseFloat(mc['margin' + k]) || 0; });
    measure();

    if (was.size) {
      var cr = s.canvas.getBoundingClientRect(), ox = cr.left + origin[0], oy = cr.top + origin[1];
      was.forEach(function (r, el) { homes.set(el, [snap(r.left - ox), snap(r.top - oy)]); });
      applied = null;
      measure();
    }
    if (ownSize || children.length) {
      ro = new ResizeObserver(function () { if (!gone) { measure(); s.kick(); } });
      children.forEach(function (el) { ro.observe(el); });
    }
    seat();
    if (posed) setWanted(list);

    api.canvas = s.canvas;
    api.frame = s.frame || null;
    api.surface = s;
    api.pose = function (l) {
      if (gone) return;
      list = l || null; posed = !!l;
      setWanted(list);
      s.kick();
    };
    api.kick = function () { if (!gone) s.kick(); };
    api.box = function (el) { return gone ? null : box(el); };
    api.rest = function (el) { return gone ? null : rest(el); };
    api.relayout = function () { if (gone) return; boxes.clear(); applied = null; measure(); s.kick(); };
    api.at = function (x, y) {
      if (gone) return null;
      var cr = s.canvas.getBoundingClientRect(), px = x - cr.left, py = y - cr.top;
      for (var n = 2 * drawnRecs.length - 1; n >= 0; n--) {
        var r = drawnRecs[n % drawnRecs.length];
        if (r.kind !== 0 || r.e.hit === false || (r.e.hit === 'under') !== (n < drawnRecs.length)) continue;
        var H = r.H;

        var a = H[0] - px * H[6], b = H[1] - px * H[7], c = px * H[8] - H[2];
        var d = H[3] - py * H[6], e = H[4] - py * H[7], f = py * H[8] - H[5];
        var det = a * e - b * d;
        if (Math.abs(det) < 1e-12) continue;
        var u = (c * e - b * f) / det, v = (a * f - c * d) / det;
        if (u >= r.rect[0] && u < r.rect[2] && v >= r.rect[1] && v < r.rect[3]) return { el: r.el, x: u, y: v };
      }
      return null;
    };
    api.handBack = api.destroy = function () { s.destroy(); };
    Object.defineProperty(api, 'dead', { get: function () { return gone; } });
    return api;
  };

  LG.scene.project = project;
  LG.scene.homography = homography;
  LG.scene.cubeFaces = cubeFaces;
})();
