

(function () {
  'use strict';

  var LG = window.LiquidGlass;
  if (!LG) return;
  var util = LG.util;

  var script = document.currentScript;
  var words = ((script && script.getAttribute('data-loupe')) || '').split(/\s+/);
  var GROW = words.indexOf('grow') !== -1;
  var PLAIN = words.indexOf('plain') !== -1;

  var STYLES = {
    '': { rim: 10, shoulder: 2.2, fringe: 1.2, lip: [0.8, 0.13, 0.78], sheen: 0.3, shade: 0.3, clear: 0, hair: 0, contact: 0, prism: 0, spin: 0 },
    thick: { rim: 18, shoulder: 3.2, fringe: 1.4, lip: [0.78, 0.09, 1.0], sheen: 0.14, shade: 0.5, clear: 0.15, hair: 0.3, contact: 0.5, prism: 0, spin: 0 },
    crisp: { rim: 7, shoulder: 1.5, fringe: 0.5, lip: [0.85, 0.14, 0.3], sheen: 0.1, shade: 0.1, clear: 0.4, hair: 1.0, contact: 0.35, prism: 0, spin: 0 },
    prism: { rim: 12, shoulder: 2.2, fringe: 3.2, lip: [0.74, 0.12, 0.6], sheen: 0.16, shade: 0.25, clear: 0.15, hair: 0.2, contact: 0, prism: 0.1, spin: 0 },
    scroll: { rim: 10, shoulder: 2.2, fringe: 1.2, lip: [0.8, 0.11, 0.95], sheen: 0.22, shade: 0.35, clear: 0.2, hair: 0.55, contact: 0.15, prism: 0, spin: 1.2 },
    deep: { rim: 18, fringe: 1, lip: [0.8, 0.07, 0.6], sheen: 0.2, shade: 0, clear: 0.6, hair: 0.9, contact: 0.35, prism: 0, spin: 1.2,
      bend: 54, disperse: 0.45, stripe: 0.14, fire: 0.5, build: 0.5, glint: 80, back: 0.3, depth: 0.12, base: 0.4 },
    fine: { rim: 10, fringe: 1, lip: [0.8, 0.1, 0.0], sheen: 0.1, shade: 0, clear: 0.7, hair: 1.0, contact: 0.45, prism: 0, spin: 1.2,
      bend: 52, disperse: 0.45, stripe: 0.14, fire: 0.7, build: 0.5, glint: 70, back: 0.25, depth: 0, base: 0.35 }
  };
  var LOOK = STYLES[words.filter(function (w) { return STYLES[w]; })[0] || ''];
  var LIGHT = Math.atan2(-0.85, -0.55);
  var RIM = LOOK.rim;
  var CORNER = 8;
  var SHOULDER = LOOK.shoulder || 1;
  var FRINGE = LOOK.fringe;
  var SPECTRAL = !!LOOK.disperse;
  var TAPS = 16;

  var SPLIT = SPECTRAL ? LOOK.disperse * LOOK.bend * (1 + LOOK.fire) * (GROW ? 1 + LOOK.build : 1) : 0;
  var MARGIN = Math.ceil(SPECTRAL ? RIM + LOOK.bend + SPLIT : RIM * SHOULDER) + 4;
  var STEP = 32;
  var REACH = 0.45;
  var NONE = [0, 0, 0, 0];
  var broken = '';

  var FOREIGN = 'iframe, embed, object, portal, track, img, video, source, image, [style*="url("]';
  function sameOrigin(u) {
    if (!u || /^(data|blob):/.test(u)) return true;
    try { return new URL(u, location.href).origin === location.origin; } catch (e) { return false; }
  }
  function foreign(el) {
    var tag = el.tagName.toLowerCase();
    if (/^(iframe|embed|object|portal|track)$/.test(tag)) return true;
    var urls = [];
    if (tag === 'img') urls.push(el.currentSrc || el.src);
    else if (tag === 'video') urls.push(el.currentSrc || el.src, el.poster);
    else if (tag === 'source') urls.push(el.src);
    else if (tag === 'image') urls.push(el.href && el.href.baseVal);
    var bg = el.getAttribute('style') || '';
    var m, re = /url\(\s*['"]?([^'")]+)/g;
    while ((m = re.exec(bg))) urls.push(m[1]);
    return urls.some(function (u) { return !sameOrigin(u); });
  }

  var BEND = ' vec2 dq = n * uFringe * (1.0 - 0.5 * w);\n' +
    ' vec4 cg = tx(q, lod), cr = tx(q + dq, lod), cb = tx(q - dq, lod);\n' +
    ' vec4 col = vec4(cr.r, cg.g, cb.b, cg.a);\n';

  var BEND_SPECTRAL =

    ' vec2 L = uL;\n' +
    ' float facing = max(dot(n, L), 0.0);\n' +
    ' vec2 a = max(h - R, vec2(0.0));\n' +
    ' float P = 4.0 * (a.x + a.y + ARC), unit = clamp(min(h.x, h.y) / 120.0, 0.4, 1.0);\n' +
    ' float u = along(s - c, a) - along(h * L / max(abs(L.x), abs(L.y)), a);\n' +
    ' float xn = (mod(u + 0.5 * P, P) - 0.5 * P) / unit, xf = (mod(u, P) - 0.5 * P) / unit;\n' +
    ' float bend = bendAt(w, dd - dOut);\n' +
    ' float near = 0.4 * facing + 0.6 * exp(-sq(xn / (GLINT * 2.5)));\n' +
    ' float split = bend * DISPERSE * (1.0 + FIRE * near) * uFringe;\n' +
    ' lod = log2(max(1.0, max((1.0 + BENDPX / RIMPX * 6.0 * w * (1.0 - w)) * 0.5, 2.0 * split / float(NT) * uDpr * 0.6)));\n' +
    ' vec4 plain, col = part(q, n * split, lod, plain);\n' +

    ' vec3 dev = col.rgb - plain.rgb, mean = dev;\n' +
    ' for (int k = 0; k < 4; k++) { vec4 pk; vec2 v = q + vec2(-n.y, n.x) * (k < 2 ? 14.0 : 37.0) * (k % 2 == 0 ? 1.0 : -1.0);' +
    ' v.x = clamp(v.x, min(q.x, 1.0), max(q.x, uScreen.x - 1.0)); vec4 ck = part(v, n * split, lod, pk); mean += ck.rgb - pk.rgb; }\n' +
    ' mean *= 0.2; float m = max(max(abs(mean.r), abs(mean.g)), abs(mean.b)), cap = STRIPE * (0.75 + 0.5 * near);\n' +
    ' vec3 kept = plain.rgb + dev - mean * (m > 1e-4 ? 1.0 - cap * (1.0 - exp(-m / cap)) / m : 0.0);\n' +
    ' col = vec4(clamp(kept, min(plain.rgb, col.rgb), max(plain.rgb, col.rgb)), max(col.a, plain.a));\n';

  var PART = 'vec4 part(vec2 v, vec2 dir, float lod, out vec4 plain){ vec3 acc = vec3(0.0), accA = vec3(0.0), ws = vec3(0.0);\n' +
    ' for (int i = 0; i < NT; i++) { float t = (float(i) + 0.5) / float(NT) * 2.0 - 1.0;\n' +
    '  vec3 wv = max(vec3(0.0), 1.0 - abs(t - vec3(-0.667, 0.0, 0.667)) * 1.5);\n' +
    '  vec4 ci = tx(v + dir * t, lod); acc += ci.rgb * wv; accA += ci.a * wv; ws += wv; }\n' +
    ' plain = tx(v, lod); acc /= ws; accA /= ws; return vec4(acc, max(max(accA.r, accA.g), accA.b)); }\n';

  var ALONG = 'float along(vec2 p, vec2 a){ vec2 k = p - clamp(p, -a, a); float q = 1.5707963;\n' +
    ' if (k.x == 0.0) return p.y < 0.0 ? p.x + a.x : 3.0 * a.x + 2.0 * ARC + 2.0 * a.y - p.x;\n' +
    ' if (k.y == 0.0) return p.x > 0.0 ? 2.0 * a.x + ARC + a.y + p.y : 4.0 * a.x + 3.0 * ARC + 3.0 * a.y - p.y;\n' +
    ' if (k.x > 0.0) return k.y < 0.0 ? 2.0 * a.x + ARC * atan(k.x, -k.y) / q : 2.0 * a.x + ARC + 2.0 * a.y + ARC * atan(k.y, k.x) / q;\n' +
    ' return k.y > 0.0 ? 4.0 * a.x + 2.0 * ARC + 2.0 * a.y + ARC * atan(-k.x, k.y) / q : 4.0 * a.x + 3.0 * ARC + 4.0 * a.y + ARC * atan(-k.y, -k.x) / q; }\n';

  var LIT_SPECTRAL =
    ' float sheen = exp(-sq(w / 0.16)) * SHEEN;\n' +
    ' float contact = exp(-sq((dd - 0.9) / 0.7)) * CONTACT;\n' +
    ' float deep = DEPTH * smoothstep(0.3, 0.85, w);\n' +
    ' col = vec4(col.rgb * (1.0 - deep) * (1.0 - contact), col.a + (1.0 - col.a) * deep);\n' +
    ' float lip = exp(-sq((w - LIP.x) / LIP.y)) * LIP.z, hair = exp(-sq((dOut + 0.7) / 0.6)) * HAIR;\n' +
    ' float glint = exp(-sq(xn / GLINT)) * (0.6 + 0.4 * max(dot(n, L), 0.0)) + BACK * exp(-sq(xf / GLINT)) * (0.6 + 0.4 * max(dot(n, -L), 0.0));\n' +
    ' float lit = BASE + (1.0 - BASE) * facing;\n' +
    ' float light = clamp(sheen * facing + lip * (0.15 + 0.85 * facing + glint) + hair * (lit + glint), 0.0, 1.0);\n' +
    ' col += vec4(light) * (1.0 - col);\n';

  var FS = '#version 300 es\nprecision highp float;\n' +
    'uniform sampler2D uTex; uniform vec2 uOrigin; uniform vec2 uBuf; uniform float uDpr;\n' +
    'uniform vec4 uHold; uniform vec4 uBox; uniform vec4 uRim; uniform vec4 uDim; uniform float uFringe; uniform vec2 uScreen; uniform float uK; uniform vec2 uL;\n' +
    'out vec4 o;\n' +
    util.glsl.sdBox + util.glsl.lit +
    'const float R = ' + CORNER.toFixed(1) + ';\n' +
    'const float K = ' + (SHOULDER - 1).toFixed(3) + ';\n' +
    'const vec3 LIP = vec3(' + LOOK.lip.map(function (v) { return v.toFixed(3); }).join(', ') + ');\n' +
    'const float SHEEN = ' + LOOK.sheen.toFixed(3) + ', SHADE = ' + LOOK.shade.toFixed(3) + ', CLEAR = ' + LOOK.clear.toFixed(3) +
    ', HAIR = ' + LOOK.hair.toFixed(3) + ', CONTACT = ' + LOOK.contact.toFixed(3) + ';\n' +
    (SPECTRAL ?
      'const int NT = ' + TAPS + ';\n' +
      'const float BENDPX = ' + LOOK.bend.toFixed(3) + ', RIMPX = ' + RIM.toFixed(3) + ';\n' +
      'const float DISPERSE = ' + LOOK.disperse.toFixed(3) + ', FIRE = ' + LOOK.fire.toFixed(3) + ', GLINT = ' + LOOK.glint.toFixed(3) +
      ', BACK = ' + LOOK.back.toFixed(3) + ', DEPTH = ' + LOOK.depth.toFixed(3) + ', BASE = ' + LOOK.base.toFixed(3) +
      ', ARC = ' + ((CORNER + RIM / 2) * Math.PI / 2).toFixed(3) + ';\n' +
      'const float STRIPE = ' + LOOK.stripe.toFixed(3) + ';\n' : '') +
    'float sq(float x){ return x * x; }\n' +

    (SPECTRAL ? 'float bendAt(float w, float wide){ return BENDPX * min(wide / RIMPX, 1.0) * w * w * (3.0 - 2.0 * w); }\n' : '') +
    (SPECTRAL ? ALONG : '') +

    'vec4 tx(vec2 s, float lod){ vec2 uv = (s * uK - uHold.xy) / uHold.zw;' +
    ' if (uv.x < 0.0 || uv.y < 0.0 || uv.x > 1.0 || uv.y > 1.0) return vec4(0.0);' +
    ' return textureLod(uTex, uv, lod + log2(uK) * 0.8); }\n' +
    (SPECTRAL ? PART : '') +
    'void main(){\n' +
    ' vec2 s = uOrigin + vec2(gl_FragCoord.x, uBuf.y - gl_FragCoord.y) / uDpr;\n' +
    ' vec2 c = (uBox.xy + uBox.zw) * 0.5, h = (uBox.zw - uBox.xy) * 0.5;\n' +
    ' float d = sdBox(s, c, h, R);\n' +

    ' vec4 inside = tx(s, 0.0);\n' +
    ' float px = 1.0 / uDpr;\n' +
    ' if (d <= -0.5 * px) { o = inside; return; }\n' +
    ' vec2 oc = c + vec2(uRim.z - uRim.x, uRim.w - uRim.y) * 0.5;\n' +
    ' vec2 oh = h + vec2(uRim.x + uRim.z, uRim.y + uRim.w) * 0.5;\n' +
    ' float dOut = sdBox(s, oc, oh, R);\n' +
    ' if (max(max(uRim.x, uRim.y), max(uRim.z, uRim.w)) < 0.5 || dOut > 0.5 * px) { o = inside * clamp(0.5 - d * uDpr, 0.0, 1.0); return; }\n' +
    ' float dd = max(d, 0.0);\n' +
    ' float w = clamp(dd / max(dd - dOut, 1e-3), 0.0, 1.0);\n' +

    ' vec2 e = vec2(0.5, 0.0);\n' +
    ' vec2 n = normalize(vec2(sdBox(s + e.xy, c, h, R) - sdBox(s - e.xy, c, h, R),' +
    ' sdBox(s + e.yx, c, h, R) - sdBox(s - e.yx, c, h, R)) + 1e-6);\n' +

    (SPECTRAL ? ' vec2 q = s + n * bendAt(w, dd - dOut);\n' : ' vec2 q = s + n * (K * dd * w);\n') +
    ' float lod = log2(1.0 + 2.0 * K * w) * 0.8;\n' +
    (SPECTRAL ? BEND_SPECTRAL : BEND) +

    ' vec2 inS = clamp(0.5 + min(s, uScreen - s) * uDpr, 0.0, 1.0);\n' +
    ' float onScreen = inS.x * inS.y;\n' +
    ' col *= onScreen;\n' +

    ' float da = uDim.a * (1.0 - CLEAR);\n' +
    ' col = vec4(col.rgb * (1.0 - da) + uDim.rgb * da * col.a, col.a);\n' +
    ' col += vec4(uDim.rgb * da, da) * (1.0 - col.a) * onScreen;\n' +

    (SPECTRAL ? LIT_SPECTRAL :
    ' vec2 L = uL;\n' +
    ' float facing = max(dot(n, L), 0.0);\n' +
    ' float lip = exp(-sq((w - LIP.x) / LIP.y)) * (0.22 + 0.78 * facing) * LIP.z;\n' +
    ' float sheen = exp(-sq(w / 0.16)) * SHEEN;\n' +
    ' float shade = exp(-sq((w - 0.45) / 0.25)) * max(dot(n, -L), 0.0) * SHADE;\n' +
    ' float hair = exp(-sq((dOut + 0.7) / 0.6)) * (0.3 + 0.7 * facing) * HAIR;\n' +
    ' float contact = exp(-sq((dd - 0.9) / 0.7)) * CONTACT;\n' +
    ' col.rgb *= (1.0 - shade) * (1.0 - contact);\n' +
    (LOOK.prism ?

      ' vec3 lc = vec3(exp(-sq((w - LIP.x + ' + LOOK.prism.toFixed(3) + ') / LIP.y)), exp(-sq((w - LIP.x) / LIP.y)),' +
      ' exp(-sq((w - LIP.x - ' + LOOK.prism.toFixed(3) + ') / LIP.y))) * (0.22 + 0.78 * facing) * LIP.z;\n' +
      ' col = vec4(col.rgb + clamp(lc, 0.0, 1.0) * (1.0 - col.rgb * 0.35), max(col.a, min(1.0, max(max(lc.r, lc.g), lc.b))));\n' +
      ' col = lit(col, sheen + hair);\n' :
      ' col = lit(col, lip + sheen + hair);\n')) +
    ' vec4 ring = col * clamp(0.5 - dOut * uDpr, 0.0, 1.0);\n' +
    ' o = mix(inside, ring, clamp(0.5 + d * uDpr, 0.0, 1.0));\n' +
    '}\n';

  function attach(opts) {
    if (window.matchMedia('(prefers-reduced-motion: reduce), (prefers-reduced-transparency: reduce), (pointer: coarse)').matches) return null;
    if (!LG.supported()) return cssRim(opts);
    try { return mount(opts) || cssRim(opts); } catch (e) {
      if (window.console && console.info) console.info('[liquid-glass] back to CSS: loupe: ' + e.message);
      return cssRim(opts);
    }
  }

  function cssRim(opts) {
    var section = opts.screen.closest('.campaign-walkthrough-section');
    var frame = opts.screen.closest('.campaign-walkthrough-sticky');
    if (!section || !frame) return null;
    var rect = opts.screen.getBoundingClientRect(), fr = frame.getBoundingClientRect();
    var rim = document.createElement('span');
    rim.className = 'wt-loupe-rim';
    rim.setAttribute('aria-hidden', 'true');
    opts.wrap.appendChild(rim);
    section.classList.add('has-css-loupe', 'is-loupe-plain');
    var extent = NONE, k = GROW ? 0 : 1;
    return {
      box: function (l, t, r, b) {
        var w = Math.min(RIM, 12) * k;
        var left = Math.max(0, Math.min(w, rect.left + l - fr.left));
        var right = Math.max(0, Math.min(w, fr.right - rect.left - r));
        extent = [left, w, right, w];
        rim.style.left = l - left + 'px';
        rim.style.top = t - w + 'px';
        rim.style.width = r - l + left + right + 'px';
        rim.style.height = b - t + 2 * w + 'px';
        rim.style.borderWidth = w + 'px ' + right + 'px ' + w + 'px ' + left + 'px';
      },
      env: function (value) { if (GROW && value !== undefined) k = Math.max(0, Math.min(1, value)); },
      rim: function () { return extent; },
      destroy: function () { rim.remove(); section.classList.remove('has-css-loupe', 'is-loupe-plain'); }
    };
  }

  function mount(opts) {
    if (broken) return null;
    var wrap = opts.wrap, copy = opts.copy, page = opts.page, screen = opts.screen;
    var section = screen.closest('.campaign-walkthrough-section');
    var spotSvg = section && section.querySelector('.walkthrough-spot-svg');
    var overlay = spotSvg && spotSvg.querySelector('.wt-spot-overlay');

    var sw = screen.clientWidth, sh = screen.clientHeight;
    var sr = screen.getBoundingClientRect();
    var layout = screen.closest('.campaign-walkthrough-layout');
    var notes = layout && layout.querySelector('.campaign-walkthrough-annotations');
    var frame = screen.closest('.campaign-walkthrough-sticky');
    var lr = layout ? layout.getBoundingClientRect() : sr;
    var nr = notes ? notes.getBoundingClientRect() : null;
    var fr = frame ? frame.getBoundingClientRect() : { left: -1e5, right: 1e5 };
    var roomL = Math.min(sr.left - lr.left, REACH * sw) + RIM + 2;
    var roomR = Math.min((nr && nr.left >= sr.right ? nr.left : lr.right) - sr.right, REACH * sw) + RIM + 2;
    var clipL = fr.left - sr.left, clipR = fr.right - sr.left;
    var cx = Math.floor(Math.max(-roomL, clipL)), cr = Math.ceil(Math.min(sw + roomR, clipR));
    var cw = Math.max(1, cr - cx), ch = Math.max(1, sh);

    var undrawable = [];
    var pm = new DOMMatrix(getComputedStyle(page).transform === 'none' ? undefined : getComputedStyle(page).transform);
    var pmInv = pm.inverse();
    Array.prototype.forEach.call(page.querySelectorAll(FOREIGN), function (el) {
      if (!foreign(el)) return;
      var r = el.getBoundingClientRect();
      var a = pmInv.transformPoint(new DOMPoint(r.left - sr.left, r.top - sr.top));
      var b = pmInv.transformPoint(new DOMPoint(r.right - sr.left, r.bottom - sr.top));
      undrawable.push({ tag: el.tagName.toLowerCase(), l: Math.min(a.x, b.x), t: Math.min(a.y, b.y), r: Math.max(a.x, b.x), b: Math.max(a.y, b.y) });
    });

    var holder = document.createElement('div');
    holder.className = 'wt-loupe-picture';
    holder.style.cssText = 'display:block;position:absolute;left:0;top:0;margin:0;padding:0;overflow:hidden;pointer-events:none;width:1px;height:1px;';
    var inner = document.createElement('div');
    inner.style.cssText = 'position:absolute;margin:0;padding:0;pointer-events:none;width:' + sw + 'px;height:' + sh + 'px;';
    holder.appendChild(inner);
    var hold = { x: 0, y: 0, w: 0, h: 0, k: 1 };

    var box = null, envK = 1, land = 0, live = false, dead = false, dim = [0, 0, 0, 0], rims = NONE.slice();
    var mark = function (on) {
      if (!section) return;
      section.classList.toggle('is-loupe', on);
      if (PLAIN) section.classList.toggle('is-loupe-plain', on);
    };

    var s = LG.surface({
      parent: wrap,
      className: 'wt-loupe',
      children: [holder],
      fs: FS,
      uniforms: ['uTex', 'uOrigin', 'uBuf', 'uDpr', 'uHold', 'uBox', 'uRim', 'uDim', 'uFringe', 'uScreen', 'uK', 'uL'],
      draw: draw,
      onLive: function () {
        live = true;
        mark(true);
        if (opts.changed) opts.changed();
      },
      cleanup: function () {
        dead = true;
        live = false;
        mark(false);
        if (written) copy.style.transform = written;
        if (copy.parentNode !== wrap) wrap.insertBefore(copy, wrap.firstChild);
      },
      onDemote: function (why) {
        if (/WebGL2|shader/.test(why)) broken = why;
        if (opts.changed) opts.changed();
      }
    });
    if (!s) { if (copy.parentNode !== wrap) wrap.insertBefore(copy, wrap.firstChild); return null; }
    var cs = s.canvas.style;
    cs.position = 'absolute';
    cs.display = 'block';
    cs.left = cx + 'px';
    cs.top = '0px';
    cs.width = cw + 'px';
    cs.height = ch + 'px';
    cs.margin = '0';
    cs.pointerEvents = 'none';
    inner.appendChild(copy);

    if (LOOK.spin) s.listen(window, 'scroll', function () { s.kick(); }, { passive: true });

    function readDim() {
      var a = 0, c = [26, 26, 46, 0.62];
      if (overlay && spotSvg) {
        var m = getComputedStyle(overlay).fill.match(/[\d.]+/g);
        if (m && m.length >= 3) c = [+m[0], +m[1], +m[2], m.length > 3 ? +m[3] : 1];
        var ss = getComputedStyle(spotSvg);
        a = ss.visibility === 'hidden' ? 0 : c[3] * (+ss.opacity || 0);
      }
      dim = [c[0] / 255, c[1] / 255, c[2] / 255, a];
    }

    function measureRims() {
      if (dead || !box) { rims = NONE.slice(); return; }
      var k = GROW ? Math.max(0, Math.min(1, envK)) : 1;
      var w = RIM * k;
      rims = [
        Math.max(0, Math.min(w, box.l - clipL - 1)),
        w,
        Math.max(0, Math.min(w, clipR - 1 - box.r)),
        w
      ];
      if (w < 0.25) rims = NONE.slice();
    }

    var written = '', mine = '', drawnK = 1, still = 0;
    function drawScale() {
      var t = copy.style.transform || '';
      if (mine && t === mine) return drawnK;
      written = t;
      mine = '';
      drawnK = 1;
      var m = /scale\(([\d.e+-]+)\)/.exec(written);
      var e = m ? +m[1] : 1;
      if (!(e > 0) || !(land > 0) || Math.abs(e - land) <= 1e-9 * land) { still = e; return 1; }
      var to = Math.max(land, still, e);
      if (to <= e * (1 + 1e-9)) return 1;
      copy.style.transform = written.replace(m[0], 'scale(' + to + ')');
      mine = copy.style.transform;
      drawnK = to / e;
      return drawnK;
    }

    function follow(k) {
      var nl = Math.floor((box.l - MARGIN) * k), nt = Math.floor((box.t - MARGIN) * k);
      var nw = Math.ceil((box.r + MARGIN) * k) - nl, nh = Math.ceil((box.b + MARGIN) * k) - nt;
      var x0 = Math.floor(cx * k), x1 = Math.ceil((cx + cw) * k), y1 = Math.ceil(ch * k);
      var w = Math.min(x1 - x0, Math.max(hold.w, Math.ceil(nw / STEP) * STEP));
      var h = Math.min(y1, Math.max(hold.h, Math.ceil(nh / STEP) * STEP));
      var x = Math.max(x0, Math.min(x1 - w, nl - Math.floor((w - nw) / 2)));
      var y = Math.max(0, Math.min(y1 - h, nt - Math.floor((h - nh) / 2)));
      if (x === hold.x && y === hold.y && w === hold.w && h === hold.h && k === hold.k) return false;
      if (w !== hold.w) holder.style.width = w + 'px';
      if (h !== hold.h) holder.style.height = h + 'px';
      if (x !== hold.x) inner.style.left = -x + 'px';
      if (y !== hold.y) inner.style.top = -y + 'px';
      hold = { x: x, y: y, w: w, h: h, k: k };
      s.place(holder, new DOMMatrix([1 / k, 0, 0, 1 / k, x / k - cx, y / k]));
      return true;
    }

    function overForeign() {
      if (!undrawable.length) return '';
      var m = new DOMMatrix(written || undefined).inverse();
      var a = m.transformPoint(new DOMPoint(box.l - RIM, box.t - RIM));
      var b = m.transformPoint(new DOMPoint(box.r + RIM, box.b + RIM));
      for (var i = 0; i < undrawable.length; i++) {
        var u = undrawable[i];
        if (u.l < Math.max(a.x, b.x) && u.r > Math.min(a.x, b.x) && u.t < Math.max(a.y, b.y) && u.b > Math.min(a.y, b.y)) return u.tag;
      }
      return '';
    }

    function draw(now, s) {
      var pic = s.picture(holder);
      if (!pic || !box) return false;
      var gl = s.gl, U = s.U;
      readDim();
      var k = Math.max(0, Math.min(1, envK));
      gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(gl.TEXTURE_2D, pic.t);
      gl.uniform1i(U.uTex, 0);
      gl.uniform2f(U.uOrigin, cx, 0);
      gl.uniform2f(U.uBuf, s.canvas.width, s.canvas.height);
      gl.uniform1f(U.uDpr, s.dpr);
      gl.uniform4f(U.uHold, hold.x, hold.y, hold.w, hold.h);
      gl.uniform4f(U.uBox, box.l, box.t, box.r, box.b);
      gl.uniform4f(U.uRim, rims[0], rims[1], rims[2], rims[3]);
      gl.uniform4f(U.uDim, dim[0], dim[1], dim[2], dim[3]);
      gl.uniform2f(U.uScreen, sw, sh);
      gl.uniform1f(U.uK, hold.k);
      gl.uniform1f(U.uFringe, FRINGE * (GROW ? 1 + (SPECTRAL ? LOOK.build : 1.5) * 4 * k * (1 - k) : 1));
      var a = LIGHT + (LOOK.spin ? LOOK.spin * window.scrollY / Math.max(1, window.innerHeight) : 0);
      gl.uniform2f(U.uL, Math.cos(a), Math.sin(a));
      gl.clearColor(0, 0, 0, 0);
      gl.clear(gl.COLOR_BUFFER_BIT);
      gl.drawArrays(gl.TRIANGLES, 0, 3);

      if (spotSvg && util.animating(spotSvg)) s.kick();
      return true;
    }

    var handle = {
      box: function (l, t, r, b) {
        if (dead) return;
        box = { l: l, t: t, r: r, b: b };
        var k = drawScale();
        var why = overForeign();
        if (why) { s.demote('loupe: undrawable ' + why); return; }
        measureRims();

        if (!follow(k)) s.paint();
      },
      env: function (k, to) {
        if (dead) return;
        land = to || 0;
        if (k === undefined || k === envK) return;
        envK = k;
        if (GROW) measureRims();
      },
      rim: function () { return live && !dead ? rims : NONE; },
      destroy: function () { s.destroy(); }
    };
    return handle;
  }

  LG.loupe = { attach: attach };
})();
