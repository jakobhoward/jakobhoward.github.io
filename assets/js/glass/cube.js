

(function () {
  'use strict';

  var LG = window.LiquidGlass;
  if (!LG) return;
  var util = LG.util;

  var SEAM = 0.0032;
  var ROUND = 0.032;
  var BEZEL = 0.025;
  var SCREEN_R = 0.042;
  var CORE = SEAM + ROUND * 0.6;
  var EYE_D = 3.4;
  var EYE_UP = 1.05;
  var OFF = [0.020, 0.022, 0.028];

  var FACES = {
    front: { o: [-1, -1, 1], u: [1, 0, 0], v: [0, 1, 0], n: [0, 0, 1] },
    back: { o: [1, -1, -1], u: [-1, 0, 0], v: [0, 1, 0], n: [0, 0, -1] },
    left: { o: [-1, -1, -1], u: [0, 0, 1], v: [0, 1, 0], n: [-1, 0, 0] },
    right: { o: [1, -1, 1], u: [0, 0, -1], v: [0, 1, 0], n: [1, 0, 0] },
    top: { o: [-1, -1, -1], u: [1, 0, 0], v: [0, 0, 1], n: [0, -1, 0] },
    bottom: { o: [-1, 1, 1], u: [1, 0, 0], v: [0, 0, -1], n: [0, 1, 0] }
  };
  var FACE_NAMES = ['front', 'back', 'left', 'right', 'top', 'bottom'];

  function metrics(edge) {
    var inset = Math.round(edge * BEZEL);
    return {
      inset: inset, gap: 2 * inset, screen: edge / 2 - 2 * inset, radius: Math.round(edge * SCREEN_R),

      up: Math.ceil(edge * 0.15), side: Math.ceil(edge * 0.26), floor: Math.ceil(edge * 0.25)
    };
  }

  var STUDIO = [
    'float card(vec3 r, vec3 c, vec3 up, vec2 hf, float soft){',
    '  float k = dot(r, c); if (k <= 0.0) return 0.0;',
    '  vec3 rt = normalize(cross(up, c)); vec3 u = cross(c, rt);',
    '  vec2 p = abs(vec2(dot(r, rt), dot(r, u))/k);',
    '  vec2 d = 1.0 - smoothstep(hf - soft, hf + soft, p); return d.x*d.y; }',
    'vec3 studio(vec3 r){',
    '  float up = -r.y;',
    '  float front = smoothstep(-0.15, 0.8, r.z);',
    '  vec3 c = vec3(0.008);',
    '  c += vec3(0.92, 0.94, 1.0)*(1.0 - smoothstep(0.10, 0.185, up))*smoothstep(-0.5, -0.02, up)*(1.0 - front);',
    '  c += vec3(0.42, 0.42, 0.44)*smoothstep(0.0, 0.45, -up)*(1.0 - 0.94*front);',
    '  c += vec3(1.35, 1.32, 1.26)*card(r, normalize(vec3(0.0, -1.0, -0.12)), vec3(0.0, 0.0, -1.0), vec2(0.62, 0.42), 0.2);',
    '  c += vec3(0.95, 0.98, 1.06)*card(r, normalize(vec3(-0.86, -0.16, 0.48)), vec3(0.0, -1.0, 0.0), vec2(0.07, 0.8), 0.05);',
    '  c += vec3(0.60, 0.60, 0.64)*card(r, normalize(vec3(0.9, -0.2, 0.1)), vec3(0.0, -1.0, 0.0), vec2(0.16, 0.7), 0.1);',
    '  return c; }'
  ].join('\n');

  var BODY_VS = [
    '#version 300 es',
    'layout(location = 0) in vec3 aP;',
    'layout(location = 1) in vec3 aN;',
    'uniform mat4 uM, uP;',
    'out vec3 vW, vN, vL;',
    'void main(){',
    '  vec4 w = uM*vec4(aP, 1.0);',
    '  vW = w.xyz; vN = mat3(uM)*aN; vL = aN;',
    '  gl_Position = uP*w;',
    '}'
  ].join('\n');
  var BODY_FS = [
    '#version 300 es',
    'precision highp float;',
    'uniform vec3 uEye;',
    'uniform vec4 uOct;',
    'in vec3 vW, vN, vL;',
    'out vec4 o;',
    STUDIO,
    'void main(){',
    '  vec3 N = normalize(vN), V = normalize(uEye - vW), nl = normalize(vL);',
    '  float nv = max(dot(N, V), 0.0);',

    '  float inner = max(uOct.w, smoothstep(0.3, 0.8, max(max(-nl.x*uOct.x, -nl.y*uOct.y), -nl.z*uOct.z)));',
    '  float F = min(0.04 + 0.96*pow(1.0 - nv, 5.0), 0.30);',
    '  float key = max(dot(N, normalize(vec3(-0.2, -0.92, 0.3))), 0.0);',
    '  vec3 c = vec3(0.0050, 0.0054, 0.0068)*(0.8 + 2.6*key) + studio(reflect(-V, N))*F*(1.0 - inner);',
    '  c *= mix(1.0, 0.3, inner);',
    '  o = vec4(pow(c, vec3(0.4545)), 1.0);',
    '}'
  ].join('\n');

  var TILE_VS = [
    '#version 300 es',
    'uniform mat4 uM, uP;',
    'uniform vec3 uC, uU, uV;',
    'uniform vec3 uTile;',
    'uniform vec3 uUV;',
    'out vec2 vP, vUV; out vec3 vW;',
    'void main(){',
    '  vec2 q = vec2(float(gl_VertexID & 1), float(gl_VertexID >> 1))*2.0 - 1.0;',
    '  vP = q*(uTile.x + uTile.y);',
    '  vec4 w = uM*vec4(uC + uU*vP.x + uV*vP.y, 1.0);',
    '  vW = w.xyz;',
    '  vUV = uUV.xy + vP*uUV.z;',
    '  gl_Position = uP*w;',
    '}'
  ].join('\n');
  var TILE_FS = [
    '#version 300 es',
    'precision highp float;',
    'uniform sampler2D uT, uT2;',
    'uniform vec3 uEye, uN, uTu, uTv;',
    'uniform vec3 uTile;',
    'uniform vec3 uLook;',
    'uniform vec4 uGlow;',
    'uniform vec3 uOff;',
    'in vec2 vP, vUV; in vec3 vW;',
    'out vec4 o;',
    STUDIO,
    'void main(){',
    '  vec2 q = abs(vP) - uTile.x + uTile.z;',
    '  float d = min(max(q.x, q.y), 0.0) + length(max(q, 0.0)) - uTile.z;',
    '  float cover = clamp(0.5 - d/max(fwidth(d), 1e-4), 0.0, 1.0);',
    '  if (cover <= 0.0) discard;',
    '  float inset = -d;',
    '  vec3 scr = uOff;',
    '  if (uLook.x > 1.5) {',
    '    vec2 guv = uGlow.xy + (vUV - 0.5)*2.0*uGlow.z;',
    '    scr = mix(textureLod(uT, guv, uGlow.w).rgb, textureLod(uT2, guv, uGlow.w).rgb, uLook.z);',
    '    scr = clamp(mix(vec3(dot(scr, vec3(0.30, 0.59, 0.11))), scr, 1.3), 0.0, 1.0)*0.94;',
    '  } else if (uLook.x > 0.5) scr = texture(uT, vUV, -0.25).rgb;',

    '  scr *= mix(0.62, 1.0, smoothstep(-0.5, 2.6, inset));',

    '  vec2 g = q.x > 0.0 && q.y > 0.0 ? sign(vP)*normalize(q) : q.x > q.y ? vec2(sign(vP.x), 0.0) : vec2(0.0, sign(vP.y));',
    '  vec3 out3 = uTu*g.x + uTv*g.y;',
    '  vec3 N = normalize(uN + out3*0.5*(1.0 - smoothstep(0.0, 6.0, inset)));',
    '  vec3 V = normalize(uEye - vW);',
    '  float F = min(0.045 + 0.955*pow(1.0 - max(dot(N, V), 0.0), 5.0), 0.36)*uLook.y;',
    '  vec3 lin = pow(scr, vec3(2.2));',
    '  lin = lin*(1.0 - F) + studio(reflect(-V, N))*F;',

    '  float hair = 1.0 - smoothstep(0.2, 1.3, abs(inset - 1.1));',
    '  lin += studio(reflect(-V, normalize(uN*0.6 + out3)))*hair*0.14;',
    '  o = vec4(pow(lin, vec3(0.4545)), 1.0)*cover;',
    '}'
  ].join('\n');

  var FLOOR_FS = [
    '#version 300 es',
    'precision highp float;',
    'uniform vec2 uRes; uniform float uDpr;',
    'uniform vec3 uEye;',
    'uniform float uFloor;',
    'uniform vec3 uA;',
    'uniform float uHalf;',
    'uniform vec2 uS;',
    'uniform vec2 uFrom;',
    'out vec4 o;',
    util.glsl.noise,
    'float foot(vec2 p, vec3 f, float hf){',
    '  vec2 q = p - f.xy; float c = cos(f.z), s = sin(f.z);',
    '  vec2 d = abs(vec2(c*q.x + s*q.y, c*q.y - s*q.x)) - hf;',
    '  return length(max(d, 0.0)) + min(max(d.x, d.y), 0.0); }',
    'void main(){',
    '  vec2 px = vec2(gl_FragCoord.x, uRes.y*uDpr - gl_FragCoord.y)/uDpr;',
    '  float t = (uFloor - uEye.y)/max(px.y - uEye.y, 1e-3);',
    '  vec2 f = vec2(uEye.x + t*(px.x - uEye.x), uEye.z*(1.0 - t));',
    '  float dA = foot(f, uA, uHalf);',

    '  float a = 1.0 - (1.0 - 0.80*exp(-max(dA + uS.y, 0.0)/(uS.x*0.012)))',
    '    *(1.0 - 0.30*exp(-max(dA, 0.0)/(uS.x*0.055)));',

    '  vec2 e = min(px, uRes - px);',
    '  a *= smoothstep(0.0, uS.x*0.12, min(e.x, e.y))*smoothstep(0.0, uFrom.y, px.x - uFrom.x);',
    '  if (a <= 0.003) discard;',
    '  a += (hash12(gl_FragCoord.xy) - 0.5)/255.0;',
    '  o = vec4(vec3(0.03, 0.035, 0.07)*a, a);',
    '}'
  ].join('\n');

  function cubieMesh(h, r) {
    var a = h - r, t = [0, Math.tan(Math.PI / 12), Math.tan(Math.PI / 6), 1], line = [], i;
    for (i = 3; i >= 0; i--) line.push(-a - r * t[i]);
    for (i = 0; i <= 3; i++) line.push(a + r * t[i]);
    var P = [], N = [], I = [];
    for (var k = 0; k < 3; k++) for (var s = -1; s <= 1; s += 2) {
      var base = P.length / 3, k1 = (k + 1) % 3, k2 = (k + 2) % 3;
      for (var y = 0; y < 8; y++) for (var x = 0; x < 8; x++) {
        var p = [0, 0, 0];
        p[k] = s * h; p[k1] = line[x]; p[k2] = line[y];
        var q = [Math.max(-a, Math.min(a, p[0])), Math.max(-a, Math.min(a, p[1])), Math.max(-a, Math.min(a, p[2]))];
        var d = [p[0] - q[0], p[1] - q[1], p[2] - q[2]], l = Math.hypot(d[0], d[1], d[2]) || 1;
        N.push(d[0] / l, d[1] / l, d[2] / l);
        P.push(q[0] + d[0] / l * r, q[1] + d[1] / l * r, q[2] + d[2] / l * r);
      }
      for (y = 0; y < 7; y++) for (x = 0; x < 7; x++) {
        var i0 = base + y * 8 + x;

        if (s > 0) I.push(i0, i0 + 1, i0 + 8, i0 + 1, i0 + 9, i0 + 8);
        else I.push(i0, i0 + 8, i0 + 1, i0 + 1, i0 + 8, i0 + 9);
      }
    }
    return { P: new Float32Array(P), N: new Float32Array(N), I: new Uint16Array(I) };
  }

  function projection(w, h, ex, ey, d, near, far) {
    var wn = 1 - near / d, wf = 1 + far / d;
    var b = 2 / (1 / wf - 1 / wn), a = 1 - b / wf;
    return new Float32Array([
      2 / w, 0, 0, 0,
      0, -2 / h, 0, 0,
      1 / d - 2 * ex / (w * d), 2 * ey / (h * d) - 1 / d, -a / d, -1 / d,
      -1, 1, a + b, 1
    ]);
  }

  function uniforms(gl, prog, names) {
    var U = {};
    names.forEach(function (n) { U[n] = gl.getUniformLocation(prog, n); });
    return U;
  }

  LG.cube = function (opts) {
    opts = opts || {};
    var S = Math.max(2, 2 * Math.round((+opts.edge || 0) / 2)), h = S / 2;
    var M = metrics(S);
    var faces = (opts.faces || []).slice();
    var size = opts.size || { w: S * 2, h: S * 2 };
    var cx = Math.round(opts.center ? opts.center[0] : size.w / 2), cy = Math.round(opts.center ? opts.center[1] : size.h / 2);
    var eye = [cx, cy - S * EYE_UP, S * EYE_D];

    var held = new Map(), lazy = [];
    faces.forEach(function (el) {
      held.set(el, {
        style: el.getAttribute('style'),
        pe: el.style.getPropertyValue('pointer-events'), pri: el.style.getPropertyPriority('pointer-events'),
        on: el.isConnected ? getComputedStyle(el).pointerEvents : 'auto'
      });
      var imgs = Array.prototype.slice.call(el.querySelectorAll('img[loading="lazy"]'));
      imgs.forEach(function (img) { lazy.push(img); img.loading = 'eager'; });
    });

    var api = { stats: { draws: 0, skips: 0, cpu: 0, cpuMax: 0 } };
    var s = null, gl = null, gone = false, live = false;
    var pose = opts.pose || { show: {} }, wanted = null, sig = [], hitEl = null, placedAt = new Map();
    var body = null, tile = null, floor = null, mesh = null, core = null, vaoNone = null, proj = null;

    function cleanup() {
      gone = true;
      faces.forEach(function (el) {
        var k = held.get(el);
        el.style.setProperty('pointer-events', k.pe, k.pri);

        if (k.style == null && el.getAttribute('style') === '') el.removeAttribute('style');
      });
      lazy.forEach(function (img) { img.loading = 'lazy'; });
    }

    function setWanted(p) {
      var next = new Set();
      FACE_NAMES.forEach(function (f) {
        var g = p.glow && p.glow[f];
        if (p.show && p.show[f]) next.add(p.show[f]);
        if (g && g.from) next.add(g.from);
        if (g && g.to) next.add(g.to);
      });
      (p.keep || []).forEach(function (el) { if (el) next.add(el); });
      var need = false;
      if (wanted && s) {
        wanted.forEach(function (el) { if (!next.has(el)) s.retake(el); });
        next.forEach(function (el) { if (!wanted.has(el) || !s.picture(el)) need = true; });
      }
      wanted = next;
      if (need && s) s.paint();
    }

    function setPE(el, yes) {
      el.style.setProperty('pointer-events', yes ? held.get(el).on : 'none');
    }

    function hit(el) {
      if (opts.decorative || el === hitEl) return;
      if (hitEl) setPE(hitEl, false);
      hitEl = el;
      if (!el) return;
      var at = (cx - h) + ',' + (cy - h);
      if (placedAt.get(el) !== at) { placedAt.set(el, at); s.place(el, new DOMMatrix([1, 0, 0, 1, cx - h, cy - h])); }
      setPE(el, true);
    }

    function turn(m, v) {
      return [m.m11 * v[0] + m.m21 * v[1] + m.m31 * v[2], m.m12 * v[0] + m.m22 * v[1] + m.m32 * v[2], m.m13 * v[0] + m.m23 * v[1] + m.m33 * v[2]];
    }
    function point(m, v) { var t = turn(m, v); return [t[0] + m.m41, t[1] + m.m42, t[2] + m.m43]; }
    function draw(now) {
      if (gone) return false;
      var t0 = performance.now();
      if (opts.frame) {
        var p = opts.frame(now, api);
        if (p) { pose = p; setWanted(pose); }
      }
      var show = pose.show || {}, pics = {}, missing = false;
      FACE_NAMES.forEach(function (f) {
        if (!show[f]) return;
        var pic = s.picture(show[f]);
        if (pic) pics[f] = pic; else missing = true;
      });

      if (!live) {
        if (missing || !pics.front) return false;
        if (empty(pics.front)) {
          if (s.visible) { wanted.forEach(function (el) { s.retake(el); }); s.paint(); }
          return false;
        }
      }

      var tw = pose.twist || null, ta = tw ? +tw.top || 0 : 0, tb = tw ? +tw.bottom || 0 : 0, mx = cx + (+pose.aside || 0);
      hit(!ta && !tb && mx === cx && pics.front ? show.front : null);

      var glows = {};
      FACE_NAMES.forEach(function (f) {
        var g = pose.glow && pose.glow[f], a = g && g.from && s.picture(g.from), b = g && g.to ? s.picture(g.to) : a;
        if (!a || !b || pics[f]) return;
        var k = Math.min(1, Math.max(0, +g.mix || 0));
        glows[f] = { a: a, b: b, mix: k, at: g.at || [0.5, 0.5], reach: g.reach != null ? +g.reach : 0.1, blur: g.blur != null ? +g.blur : 4, ids: [faces.indexOf(g.from), faces.indexOf(g.to || g.from)] };
      });

      var n = [s.W, s.H, s.dpr, ta, tb, mx];
      FACE_NAMES.forEach(function (f) {
        var pic = pics[f], G = glows[f];
        n.push(pic ? pic.uploads : -1, pic ? faces.indexOf(show[f]) : -1);
        if (G) n.push(G.a.uploads, G.b.uploads, G.mix, G.ids[0], G.ids[1], G.at[0], G.at[1], G.reach, G.blur); else n.push(-1);
      });
      var same = n.length === sig.length;
      for (var i = 0; same && i < n.length; i++) same = n[i] === sig[i];
      sig = n;
      if (same) { api.stats.skips++; return true; }

      var base = new DOMMatrix().translate(mx, cy, -h);
      var layers = [ta ? base.rotateAxisAngle(0, 1, 0, ta) : base, tb ? base.rotateAxisAngle(0, 1, 0, tb) : base];
      var mats = layers.map(function (m) { return m.toFloat32Array(); });
      function layerOf(c) { return c[1] < 0 ? 0 : 1; }

      gl.clearColor(0, 0, 0, 0);
      gl.clearDepth(1);
      gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
      gl.enable(gl.BLEND);
      gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);

      gl.disable(gl.DEPTH_TEST);
      gl.depthMask(false);
      gl.useProgram(floor.p);
      gl.bindVertexArray(vaoNone);
      gl.uniform2f(floor.U.uRes, s.W, s.H);
      gl.uniform1f(floor.U.uDpr, s.dpr);
      gl.uniform3f(floor.U.uEye, eye[0], eye[1], eye[2]);
      gl.uniform1f(floor.U.uFloor, cy + h);

      gl.uniform3f(floor.U.uA, mx, -h, -tb * Math.PI / 180);
      gl.uniform1f(floor.U.uHalf, h);
      gl.uniform2f(floor.U.uS, S, S * (SEAM + ROUND));
      gl.uniform2f(floor.U.uFrom, opts.shadowFrom == null ? -2 : opts.shadowFrom, opts.shadowFrom == null ? 1 : S * 0.08);
      gl.drawArrays(gl.TRIANGLES, 0, 3);

      gl.enable(gl.DEPTH_TEST);
      gl.depthFunc(gl.LEQUAL);
      gl.depthMask(true);
      gl.disable(gl.BLEND);

      gl.enable(gl.CULL_FACE);
      gl.frontFace(gl.CW);
      gl.useProgram(body.p);
      gl.uniformMatrix4fv(body.U.uP, false, proj);
      gl.uniform3f(body.U.uEye, eye[0], eye[1], eye[2]);

      for (var pass = 0; pass < 2; pass++) {
        var part = pass ? core : mesh, off = pass ? h / 2 - CORE * S / 2 : h / 2;
        gl.bindVertexArray(part.vao);
        for (i = 0; i < 8; i++) {
          var oct = [i & 1 ? 1 : -1, i & 2 ? 1 : -1, i & 4 ? 1 : -1];
          var m = layers[layerOf(oct)].translate(oct[0] * off, oct[1] * off, oct[2] * off);
          gl.uniformMatrix4fv(body.U.uM, false, m.toFloat32Array());
          gl.uniform4f(body.U.uOct, oct[0], oct[1], oct[2], pass);
          gl.drawElements(gl.TRIANGLES, part.I.length, gl.UNSIGNED_SHORT, 0);
        }
      }

      gl.disable(gl.CULL_FACE);
      gl.enable(gl.BLEND);
      gl.depthMask(false);
      gl.useProgram(tile.p);
      gl.bindVertexArray(vaoNone);
      gl.uniformMatrix4fv(tile.U.uP, false, proj);
      gl.uniform3f(tile.U.uEye, eye[0], eye[1], eye[2]);
      gl.uniform3f(tile.U.uTile, M.screen / 2, 1.5, M.radius);
      gl.uniform3f(tile.U.uOff, OFF[0], OFF[1], OFF[2]);
      gl.activeTexture(gl.TEXTURE0);
      FACE_NAMES.forEach(function (f) {
        var F = FACES[f], pic = pics[f], G = pic ? null : glows[f];
        if (pic) gl.bindTexture(gl.TEXTURE_2D, pic.t);
        else if (G) {
          gl.bindTexture(gl.TEXTURE_2D, G.a.t);
          gl.activeTexture(gl.TEXTURE1);
          gl.bindTexture(gl.TEXTURE_2D, G.b.t);
          gl.activeTexture(gl.TEXTURE0);
          gl.uniform4f(tile.U.uGlow, G.at[0], G.at[1], G.reach, G.blur);
        }
        for (var j = 0; j < 4; j++) {
          var ku = (j & 1) * 2 + 1, kv = (j >> 1) * 2 + 1;
          var c = [F.o[0] * h + (F.u[0] * ku + F.v[0] * kv) * h / 2, F.o[1] * h + (F.u[1] * ku + F.v[1] * kv) * h / 2, F.o[2] * h + (F.u[2] * ku + F.v[2] * kv) * h / 2];
          var li = layerOf(c), L = layers[li];
          var nw = turn(L, F.n), cw = point(L, c);
          if (nw[0] * (eye[0] - cw[0]) + nw[1] * (eye[1] - cw[1]) + nw[2] * (eye[2] - cw[2]) <= 0) continue;
          var tu = turn(L, F.u), tv = turn(L, F.v);
          gl.uniformMatrix4fv(tile.U.uM, false, mats[li]);
          gl.uniform3f(tile.U.uC, c[0], c[1], c[2]);
          gl.uniform3f(tile.U.uU, F.u[0], F.u[1], F.u[2]);
          gl.uniform3f(tile.U.uV, F.v[0], F.v[1], F.v[2]);
          gl.uniform3f(tile.U.uUV, ku / 4, kv / 4, 1 / S);
          gl.uniform3f(tile.U.uN, nw[0], nw[1], nw[2]);
          gl.uniform3f(tile.U.uTu, tu[0], tu[1], tu[2]);
          gl.uniform3f(tile.U.uTv, tv[0], tv[1], tv[2]);

          var gloss = Math.min(1, Math.max(0, (1 - nw[2]) / 0.02));
          gl.uniform3f(tile.U.uLook, pic ? 1 : G ? 2 : 0, gloss * gloss * (3 - 2 * gloss), G ? G.mix : 0);
          gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
        }
      });
      gl.depthMask(true);
      gl.disable(gl.DEPTH_TEST);

      var ms = performance.now() - t0;
      api.stats.draws++;
      api.stats.cpu = ms;
      api.stats.cpuMax = Math.max(api.stats.cpuMax, ms);
      return true;
    }

    function empty(pic) {
      var fb = gl.createFramebuffer(), px = new Uint8Array(4), seen = 0;
      try {
        gl.bindFramebuffer(gl.FRAMEBUFFER, fb);
        gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, pic.t, 0);
        for (var i = 1; i <= 3; i++) for (var j = 1; j <= 3; j++) {
          gl.readPixels(Math.floor(pic.w * i / 4), Math.floor(pic.h * j / 4), 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px);
          if (px[3] > 0) seen++;
        }
      } catch (err) { return false; } finally {
        gl.bindFramebuffer(gl.FRAMEBUFFER, null);
        gl.deleteFramebuffer(fb);
      }
      return seen === 0;
    }

    s = LG.surface({
      parent: opts.parent, before: opts.before,
      className: opts.className,
      decorative: opts.decorative,
      children: faces,
      drawOnPaint: opts.drawOnPaint,
      context: { depth: true, antialias: true },
      vs: BODY_VS, fs: BODY_FS,
      uniforms: ['uM', 'uP', 'uEye', 'uOct'],
      wants: function (el) { return !wanted || wanted.has(el); },
      draw: draw,
      busy: function (now) { return !!(opts.busy && opts.busy(now, api)); },
      resized: function () { sig = []; },
      onLive: function () { live = true; if (opts.onLive) opts.onLive(api); },
      cleanup: cleanup,
      onDemote: opts.onDemote
    });
    if (!s) return null;
    gl = s.gl;
    body = { p: s.program, U: s.U };
    try {
      var tp = util.program(gl, TILE_FS, TILE_VS), fp = util.program(gl, FLOOR_FS);
      tile = { p: tp, U: uniforms(gl, tp, ['uM', 'uP', 'uC', 'uU', 'uV', 'uTile', 'uUV', 'uT', 'uT2', 'uEye', 'uN', 'uTu', 'uTv', 'uLook', 'uGlow', 'uOff']) };
      floor = { p: fp, U: uniforms(gl, fp, ['uRes', 'uDpr', 'uEye', 'uFloor', 'uA', 'uHalf', 'uS', 'uFrom']) };
    } catch (e) { s.demote('shader: ' + e.message); return null; }
    gl.useProgram(tile.p);
    gl.uniform1i(tile.U.uT, 0);
    gl.uniform1i(tile.U.uT2, 1);

    var cs = s.canvas.style;
    cs.width = size.w + 'px';
    cs.height = size.h + 'px';
    cs.pointerEvents = 'none';
    if (getComputedStyle(s.canvas).display === 'inline') cs.display = 'block';
    faces.forEach(function (el) { setPE(el, false); });

    function upload(part) {
      part.vao = gl.createVertexArray();
      gl.bindVertexArray(part.vao);
      [part.P, part.N].forEach(function (data, loc) {
        gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
        gl.bufferData(gl.ARRAY_BUFFER, data, gl.STATIC_DRAW);
        gl.enableVertexAttribArray(loc);
        gl.vertexAttribPointer(loc, 3, gl.FLOAT, false, 0, 0);
      });
      gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, gl.createBuffer());
      gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, part.I, gl.STATIC_DRAW);
      return part;
    }
    mesh = upload(cubieMesh(h / 2 - S * SEAM, S * ROUND));
    core = upload(cubieMesh(h / 2 - CORE * S / 2, 0.5));
    vaoNone = gl.createVertexArray();
    gl.bindVertexArray(vaoNone);
    proj = projection(size.w, size.h, eye[0], eye[1], eye[2], S * 1.2, S * 3);
    setWanted(pose);

    api.canvas = s.canvas;
    api.surface = s;
    api.pose = function (p) { if (gone) return; pose = p || { show: {} }; setWanted(pose); s.kick(); };
    api.kick = function () { if (!gone) s.kick(); };
    api.ready = function (el) { return !gone && !!s.picture(el); };
    api.at = function (x, y) {
      if (gone || !hitEl) return null;
      var cr = s.canvas.getBoundingClientRect(), u = x - cr.left - (cx - h), v = y - cr.top - (cy - h);
      return u >= 0 && u < S && v >= 0 && v < S ? { el: hitEl, x: u, y: v } : null;
    };
    api.destroy = function () { s.destroy(); };
    Object.defineProperty(api, 'dead', { get: function () { return gone; } });
    return api;
  };

  LG.cube.metrics = metrics;
})();
