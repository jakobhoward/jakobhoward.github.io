

(function () {
  'use strict';

  var LG = window.LiquidGlass;
  if (!LG) return;
  var easeInOut = LG.util.easeInOut;
  var MAX = 4;
  var EASE_MS = 400;
  var DRIFT_MS = 32;

  function or(v, d) { return v == null ? d : v; }
  function clamp01(x) { return Math.max(0, Math.min(1, x)); }
  function smooth(a, b, x) { var t = clamp01((x - a) / (b - a)); return t * t * (3 - 2 * t); }

  function shader(R) {
    return [
      '#version 300 es',
      '#define LG_LAMP ' + (R.cast || R.picture || R.beam ? 1 : 0),
      '#define LG_PROJ ' + (R.picture ? 1 : 0),
      '#define LG_BEAM ' + (R.beam ? 1 : 0),
      '#define LG_GOLD ' + (R.gold ? 1 : 0),
      '#define LG_SHADOW ' + (R.cast && or(R.cast.shadow, 0.3) > 0 ? 1 : 0),
      'precision highp float;',
      'uniform sampler2D uEl, uPh;',
      'uniform vec2 uRes; uniform float uDpr, uLod;',
      'uniform vec4 uCan;',
      'uniform vec4 uImg;',
      'uniform int uN, uNx, uNs;',
      'uniform vec4 uBox[4];',
      'uniform vec4 uAlpha;',
      'uniform vec4 uEx[4];',
      'uniform vec4 uJoint;',
      'uniform vec4 uAll;',
      'uniform vec4 uBody;',
      'uniform vec4 uLook;',
      'uniform vec4 uMix;',
      'uniform vec3 uLight;',
      'uniform vec3 uLC;',
      'uniform vec3 uSweep;',
      'uniform vec4 uSh[3];',
      'uniform vec3 uShC[3];',
      'uniform vec4 uLens;',
      'uniform vec3 uCast;',
      'uniform vec3 uGlow;',
      'uniform vec4 uWin, uThrow;',
      'uniform vec2 uOrigin;',
      'uniform vec4 uTone;',
      'uniform vec3 uGrade;',
      'uniform vec4 uPic;',
      'uniform vec2 uBeam;',
      'uniform vec4 uApex;',
      'uniform vec3 uGold;',
      'out vec4 o;',
      LG.util.glsl.sdBox,
      LG.util.glsl.noise,
      'const vec3 LUM = vec3(0.2126, 0.7152, 0.0722);',
      'vec4 E(vec2 p, float l){ return textureLod(uEl, p/uRes, max(l + uLod, 0.0)); }',
      'float H(vec2 p){ return 0.55*E(p, 1.2).a + 0.45*E(p, 2.4).a; }',

      'float blurA(vec2 p, float b){ if (b < 0.5) return E(p, 0.0).a; float l = log2(2.0*b);',
      '  float s = E(p, l).a; float r = b*0.62;',
      '  for (int i = 0; i < 6; i++){ float a = float(i)*1.0472 + 0.5; s += E(p + vec2(cos(a), sin(a))*r, l).a; } return s/7.0; }',
      'vec3 PH(vec2 v){ return texture(uPh, clamp((v - uImg.xy)/uImg.zw, vec2(0.0005), vec2(0.9995))).rgb; }',
      '#if LG_LAMP',

      '#if LG_SHADOW',
      'float shadowAt(vec2 p, vec2 dir, float len){',
      '  vec2 d = dir*len + vec2(1e-4), t1 = (uAll.xy - 16.0 - p)/d, t2 = (uAll.xy + uAll.zw + 16.0 - p)/d;',
      '  vec2 lo = min(t1, t2), hi = max(t1, t2);',
      '  float f0 = max(max(lo.x, lo.y), 0.0), f1 = min(min(hi.x, hi.y), 1.0);',
      '  if (f0 > f1) return 0.0;',
      '  float s = 0.0, j = fract(52.9829189*fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715))));',
      '  vec2 side = vec2(-dir.y, dir.x);',
      '  for (int i = 0; i < 10; i++){ float f = (float(i) + j)/10.0; if (f < f0 || f > f1) continue;',
      '    float l = 0.5 + 3.1*f, fade = 1.0 - f; vec2 q = p + dir*(len*f);',
      '    float a = (E(q, l).a*0.5 + E(q + side*(len*f*0.16), l).a*0.25 + E(q - side*(len*f*0.16), l).a*0.25)*fade;',
      '    a *= a; s += a*a; }',
      '  return sqrt(sqrt(s)); }',
      '#endif',
      '#endif',
      '#if LG_PROJ',

      'vec2 spot(vec2 v){ return ((v - uOrigin)/uLens.z - uThrow.xy)/uThrow.zw; }',
      'vec3 where(vec2 v){',
      '  vec2 t = spot(v); float tm = uPic.z;',
      '  t += 0.07*(vec2(vnoise(t*vec2(4.2, 2.3) + vec2(tm*0.05, 0.0)), vnoise(t*vec2(3.6, 2.8) + vec2(9.2, -tm*0.04))) - 0.5);',
      '  return vec3(t, 0.78*fbm(vec2(t.x*7.0 + tm*0.09, t.y*0.9 - tm*0.03)) + 0.22*vnoise(vec2(t.x*34.0 - tm*0.16, t.y*2.2))); }',
      'vec3 shown(vec3 at, vec2 nudge, float soft){',
      '  return textureLod(uPh, uWin.xy + clamp(at.xy + nudge, 0.0, 1.0)*uWin.zw, soft*4.5).rgb*(0.5 + mix(at.z, 0.5, soft)); }',

      'vec3 tone(vec3 c, float hot){',
      '  c *= uGrade; float l = dot(c, LUM);',
      '  c = max(mix(vec3(l), c, uTone.w), 0.0);',
      '  float up = smoothstep(uTone.y, uTone.x, l);',
      '  float want = min(mix(uTone.z, 0.93, up*up) + hot, 0.97);',
      '  c = min(c*(want/max(l, 1e-3)), 1.0);',
      '  l = dot(c, LUM);',
      '  return mix(c, vec3(1.0), clamp((want - l)/max(1.0 - l, 1e-3), 0.0, 1.0)); }',
      '#endif',
      '#if LG_BEAM',

      'float caught(vec2 v){ vec2 d = v - uApex.xy;',
      '  return smoothstep(uBeam.x - uBeam.y, uBeam.x + uBeam.y, atan(-d.y, -d.x)); }',
      '#endif',
      '#if LG_GOLD',

      'vec3 goldAt(vec2 p, vec2 g, float thin){',
      '  vec2 q = (p - uJoint.xy)/uJoint.zw; float wide = uJoint.z/max(uJoint.w, 1.0);',
      '  float x = q.x*wide - (q.y - 0.5)*0.6 - mix(-1.4, wide*0.84, uGold.y);',
      '  float light = 0.85*exp(-x*x/5.0) + 0.35*exp(-x*x/0.5);',
      '  float foot = smoothstep(0.18, 0.98, q.y);',
      '  float r = 0.58 - 0.34*foot + 0.36*light + 0.22*clamp(g.y*5.0, -0.6, 1.0)*thin;',
      '  r += 0.035*(vnoise(p*vec2(0.9, 7.0)) - 0.5) + 0.05*(vnoise(vec2(p.x*0.035, p.y*0.05)) - 0.5);',
      '  vec3 c = mix(vec3(0.66, 0.43, 0.15), vec3(0.92, 0.72, 0.34), smoothstep(0.16, 0.60, r));',
      '  return mix(c, vec3(1.0, 0.965, 0.84), smoothstep(0.56, 1.04, r)); }',
      '#endif',
      'void main(){',
      '  vec2 p = vec2(gl_FragCoord.x, uRes.y*uDpr - gl_FragCoord.y)/uDpr;',
      '  vec4 e = E(p, 0.0);',
      '  vec2 v = uCan.xy + p*(uCan.zw/uRes);',
      '  float w = 0.0; int k = 0;',
      '  for (int i = 0; i < 4; i++){ if (i >= uN) break; vec4 b = uBox[i];',
      '    float wi = 1.0 - smoothstep(-4.0, 0.0, sdBox(p, b.xy + b.zw*0.5, b.zw*0.5, 0.0));',
      '    if (wi > w) { w = wi; k = i; } }',

      '  vec4 under = vec4(0.0); float lit = 1.0;',
      '#if LG_LAMP',
      '  vec2 toL = uLens.xy - v; float dl = max(length(toL), 1e-3); vec2 Ld = toL/dl;',
      '  float dn = dl/uLens.z; float fall = 1.0/(1.0 + dn*dn/(uCast.z*uCast.z));',
      '  float pw = uLens.w*uMix.x;',
      '#if LG_BEAM',
      '  lit = mix(caught(v), uApex.w, step(0.5, uApex.z));',
      '#endif',
      '#if LG_SHADOW',
      '  if (pw > 0.003) {',
      '    vec2 q0 = min(p, uRes - p); float edge = smoothstep(0.0, 56.0, min(q0.x, q0.y));',
      '    under.a = shadowAt(p, Ld*(uRes/uCan.zw), uCast.x)*uCast.y*edge*pw;',
      '  }',
      '#endif',
      '#endif',
      '  if (w <= 0.0) { o = e + under*(1.0 - e.a); return; }',
      '  float vo = max(uAlpha[k], 0.05);',

      '  float sa = 0.0; vec3 sc = vec3(0.0);',
      '  for (int i = 0; i < 3; i++){ if (i >= uNs) break; vec4 d = uSh[i];',
      '#if LG_SHADOW',

      '    d.xy = mix(d.xy, -Ld*(uRes/uCan.zw)*length(d.xy)*uGlow.z, pw);',
      '#endif',
      '    float si = clamp(blurA(p - d.xy, d.z)/vo, 0.0, 1.0)*d.w;',
      '    sc = sc*(1.0 - si) + uShC[i]*si; sa = sa + si*(1.0 - sa); }',
      '  bool ex = false;',
      '  for (int i = 0; i < 4; i++){ if (i >= uNx) break; vec4 b = uEx[i];',
      '    if (p.x >= b.x && p.y >= b.y && p.x <= b.x + b.z && p.y <= b.y + b.w) ex = true; }',

      '  { vec4 b = uBox[k]; vec2 m = vec2(' + (or(R.bleed, [16, 12])[0] - 2).toFixed(1) + ', ' + (or(R.bleed, [16, 12])[1] - 2).toFixed(1) + ');',
      '    if (any(lessThan(p, b.xy + m)) || any(greaterThan(p, b.xy + b.zw - m))) ex = true; }',
      '  if (ex) { vec4 u = vec4(sc, sa)*vo*w; u += under*(1.0 - u.a);',
      '    o = e + u*(1.0 - e.a); return; }',
      '  float a = clamp(e.a/vo, 0.0, 1.0);',
      '  vec3 own = e.rgb/max(e.a, 1e-4);',
      '  float dd = 1.2;',
      '  vec2 g = vec2(H(p + vec2(dd, 0.0)) - H(p - vec2(dd, 0.0)), H(p + vec2(0.0, dd)) - H(p - vec2(0.0, dd)))/(2.0*dd*vo);',
      '  float h = clamp(H(p)/vo, 0.0, 1.0);',
      '  vec3 n = normalize(vec3(-g*3.2, 1.0));',
      '  vec3 L = uLight.z > 0.0',
      '    ? normalize(vec3(normalize(uLight.xy - v + vec2(1e-3))*0.85, 0.5))',
      '    : normalize(vec3(uLight.xy*0.93, 0.55));',
      '  float spec = pow(max(dot(n, normalize(L + vec3(0.0, 0.0, 1.0))), 0.0), 40.0);',
      '  float rim = (1.0 - h)*a;',
      '  float lite = max(dot(n.xy, normalize(L.xy)), 0.0)*length(n.xy);',
      '  vec2 off = -g*uLook.x;',
      '  vec3 bent = vec3(PH(v + off*(1.0 - uLook.y)).r, PH(v + off).g, PH(v + off*(1.0 + uLook.y)).b);',
      '  vec3 glass = own*uBody.x + bent*uBody.y + vec3(uBody.z);',
      '  glass += uLC*(spec*uLook.w + lite*rim*uLook.z) + vec3(0.55)*rim*uBody.w;',
      '  glass *= 1.0 - uMix.z*rim*(1.0 - lite);',
      '#if LG_LAMP',

      '  glass *= 1.0 + uGlow.y*(fall*1.5 - 0.5)*uLens.w;',
      '  float thin = a*(1.0 - smoothstep(0.45, 0.96, E(p, 1.5).a/vo));',
      '  float face = max(dot(normalize(-g + vec2(1e-5)), Ld), 0.0);',
      '#endif',
      '#if LG_PROJ',

      '  if (a > 0.004 && lit > 0.004) {',
      '    vec3 at = where(v + off*0.5); vec2 split = off*uLook.y/(uLens.z*uThrow.zw);',
      '    vec3 pic = vec3(shown(at, split, uPic.y).r, shown(at, vec2(0.0), uPic.y).g, shown(at, -split, uPic.y).b);',
      '    glass = mix(glass, tone(pic, uPic.x*fall*uLens.w), lit);',
      '  }',
      '#endif',
      '#if LG_LAMP',
      '  glass += uLC*thin*face*face*(0.3 + fall)*uGlow.x*uLens.w*lit;',
      '#endif',
      '#if LG_GOLD',

      '  if (uGold.x > 0.0) {',
      '    float far = uLens.x > uCan.x + (uJoint.x + uJoint.z*0.5)*(uCan.z/uRes.x) ? 1.0 : -1.0;',
      '    float fx = ((p.x - uJoint.x)/uJoint.z - 0.5)*far + 0.5 + (p.y - uJoint.y - uJoint.w*0.5)*0.0012;',
      '    float at = mix(-uGold.z, 1.0 + uGold.z, uGold.x), m = 1.0 - smoothstep(at - uGold.z, at + uGold.z, fx);',
      '    glass = mix(glass, goldAt(p, g, thin), m); glass += vec3(1.0, 0.82, 0.45)*m*(1.0 - m)*0.9; }',
      '#endif',
      '  if (uSweep.y > 0.0) { float sx = (p.x - uSweep.x) + (p.y - uJoint.y - uJoint.w*0.5)*0.4;',
      '    glass += uLC*exp(-sx*sx/(2.0*uSweep.z*uSweep.z))*uSweep.y*(0.3 + 1.6*rim); }',
      '  vec3 col = clamp(mix(own, glass, uMix.x), 0.0, 1.0);',
      '  float cs = clamp(E(p - vec2(0.0, 2.5), 3.0).a/vo, 0.0, 1.0)*uMix.y*uMix.x;',
      '  sc = sc*(1.0 - cs); sa = sa + cs*(1.0 - sa);',

      '  float show = vo;',
      '#if LG_PROJ',

      '  show = mix(vo, 1.0, uPic.w*lit*uMix.x);',
      '#endif',
      '  vec4 fig = (vec4(col*a, a) + vec4(sc, sa)*w*(1.0 - a))*show;',
      '  o = fig + under*(1.0 - fig.a);',
      '}'
    ].join('\n');
  }

  function dropShadows(filter) {
    var out = [], re = /drop-shadow\((rgba?\([^)]*\)|#[0-9a-f]+|[a-z]+)?\s*(-?[\d.]+)px\s+(-?[\d.]+)px(?:\s+([\d.]+)px)?\s*(rgba?\([^)]*\))?\)/gi, m;
    while ((m = re.exec(filter || '')) && out.length < 3) {
      var c = (m[1] || m[5] || 'rgba(0, 0, 0, 1)').match(/[\d.]+/g) || [0, 0, 0];
      out.push({ x: +m[2], y: +m[3], blur: +(m[4] || 0), rgba: [c[0] / 255, c[1] / 255, c[2] / 255, c[3] == null ? 1 : +c[3]] });
    }
    return out;
  }

  LG.glyphs = function (opts) {
    var R = opts.recipe || {};
    var C = R.cast, P = R.picture, B = R.beam;
    var reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    var img = opts.image;
    var bleed = R.bleed || [16, 12];
    var photo = null;
    var live = false, ease = reduced ? 1 : 0, easeAt = 0, lastScroll = 0;
    var sweepAt = 0, sweepMs = 0, pending = 0;
    var held = null;
    var focus = P && P.soft && !reduced ? 1 : 0, focusAt = 0, focusMs = 0, focusFrom = 0, focusPending = 0;
    var clock = 0, clockAt = 0;
    var lastPaint = 0, lastUploads = -1, drifting = false, shows = 1;
    var boxes = new Float32Array(16), alphas = new Float32Array(4), ex = new Float32Array(16);
    var joint = [0, 0, 1, 1], all = [0, 0, 1, 1];
    var stood = [];
    var shadows = [];
    var lamp = null;

    function noop() {}
    var s = LG.surface({
      wrap: opts.wrap,
      pad: opts.pad,
      drawOnPaint: false,
      className: opts.className,
      fs: shader(R),
      uniforms: ['uEl', 'uPh', 'uRes', 'uDpr', 'uLod', 'uCan', 'uImg', 'uN', 'uNx', 'uNs', 'uBox', 'uAlpha', 'uEx',
        'uJoint', 'uAll', 'uWin', 'uThrow', 'uBody', 'uLook', 'uMix', 'uLight', 'uLC', 'uSweep', 'uSh', 'uShC',
        'uLens', 'uOrigin', 'uCast', 'uGlow', 'uTone', 'uGrade', 'uPic', 'uBeam', 'uApex', 'uGold'],
      draw: draw,
      busy: busy,
      ready: function (s) { return glyphsEmpty(s) ? 'the glyphs came back empty' : null; },
      onLive: function (s) {
        live = true;
        if (opts.onLive) opts.onLive();
        s.kick();
      },
      cleanup: function () {
        stood.forEach(function (x) { x[0].style.filter = x[1]; });
        stood = [];
        if (lamp) lamp.destroy();
      },
      onDemote: opts.onDemote
    });
    if (!s) return { destroy: noop, kick: noop, sweep: noop, focus: noop, defocus: noop, canvas: null };
    var gl = s.gl, U = s.U;

    opts.glyphs().forEach(function (el) {
      var f = getComputedStyle(el).filter;
      if (!shadows.length) shadows = dropShadows(f);
      if (f && f !== 'none') { stood.push([el, el.style.filter]); el.style.filter = 'none'; }
    });

    gl.uniform1i(U.uEl, 0);
    gl.uniform1i(U.uPh, 1);
    gl.uniform4f(U.uBody, or(R.tint, 0), or(R.photo, 1), R.lift || 0, or(R.sheen, 0.35));
    gl.uniform4f(U.uLook, or(R.lens, 9), or(R.disp, 0.08), or(R.rim, 1.4), or(R.spec, 0.9));
    var lc = R.lightColor || [1, 1, 1];
    gl.uniform3f(U.uLC, lc[0], lc[1], lc[2]);
    if (C || P || B) {
      var c = C || { length: 1, shadow: 0, pool: 0, glint: 0, gain: 0 };
      gl.uniform3f(U.uCast, or(c.length, 44), or(c.shadow, 0.3), or(c.reach, 0.3));
      gl.uniform3f(U.uGlow, or(c.glint, 0.8), or(c.gain, 0.3), or(c.lean, 1));
    }
    if (P) {
      var win = P.window || [0, 0, 1, 1], thr = P.throw || [-0.5, -0.5, 1, 1];
      gl.uniform4f(U.uWin, win[0], win[1], win[2], win[3]);
      gl.uniform4f(U.uThrow, thr[0], thr[1], thr[2], thr[3]);
      gl.uniform4f(U.uTone, or(P.white, 0.6), or(P.black, 0.05), or(P.floor, 0.7), or(P.sat, 1.2));
      var grade = P.grade || [1, 1, 1];
      gl.uniform3f(U.uGrade, grade[0], grade[1], grade[2]);
    }
    if (B) gl.uniform2f(U.uBeam, B.from, or(B.feather, 0.1));
    var sh = new Float32Array(12), shc = new Float32Array(9);
    shadows.forEach(function (d, i) {
      sh.set([d.x, d.y, d.blur, d.rgba[3]], i * 4);
      shc.set([d.rgba[0], d.rgba[1], d.rgba[2]], i * 3);
    });
    gl.uniform1i(U.uNs, shadows.length);
    gl.uniform4fv(U.uSh, sh);
    gl.uniform3fv(U.uShC, shc);

    var fit = 'fill', pos = [0.5, 0.5], taking = '';
    function takePhoto() {
      if (!img || !img.complete || !img.naturalWidth) return false;
      var src = img.currentSrc || img.src;
      if (photo && photo.src === src) return true;
      if (taking === src) return false;
      taking = src;
      createImageBitmap(img).then(function (bmp) {
        if (s.dead || taking !== src) return;
        try {
          gl.activeTexture(gl.TEXTURE1);
          var t = photo ? photo.t : gl.createTexture();
          gl.bindTexture(gl.TEXTURE_2D, t);
          gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, bmp);
          gl.generateMipmap(gl.TEXTURE_2D);
          gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
          gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
          gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
          gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
          photo = { t: t, src: src };
          var cs = getComputedStyle(img);
          fit = cs.objectFit;
          pos = cs.objectPosition.split(/\s+/);
          lightAir(bmp);
        } catch (e) { s.demote('photo: ' + e.message); return; } finally { gl.activeTexture(gl.TEXTURE0); bmp.close(); }
        s.kick();
      }, function (e) { if (!s.dead) s.demote('photo: ' + (e && e.message)); });
      return false;
    }
    if (img) s.listen(img, 'load', function () { takePhoto(); });

    function lightAir(bmp) {
      if (!R.lamp || !opts.photoIn || !(B || (C && or(C.pool, 0.1) > 0))) return;
      if (lamp) lamp.destroy();
      lamp = LG.lamp ? LG.lamp({
        parent: opts.photoIn, image: bmp, at: R.lamp, photoBox: photoBox, recipe: R,
        className: opts.className ? opts.className + '-lamp' : '',
        onDemote: function (why) { s.demote('lamp: ' + why); }
      }) : null;
      if (!lamp) s.demote('no lamp');
    }

    function photoBox() {
      var r = img.getBoundingClientRect();
      if (fit !== 'cover' && fit !== 'contain') return [r.left, r.top, r.width, r.height];
      var iw = img.naturalWidth, ih = img.naturalHeight;
      var k = (fit === 'cover' ? Math.max : Math.min)(r.width / iw, r.height / ih);
      var w = iw * k, h = ih * k;
      function at(v, spare) { return /%$/.test(v) ? spare * parseFloat(v) / 100 : parseFloat(v) || 0; }
      return [r.left + at(pos[0] || '50%', r.width - w), r.top + at(pos[1] || '50%', r.height - h), w, h];
    }

    function opacityOf(el) {
      var a = 1;
      for (var n = el; n && n !== s.frame && a > 0.01; n = n.parentElement) a *= parseFloat(getComputedStyle(n).opacity);
      return a;
    }

    function draw(now) {
      if (scrollRaf) return false;
      var pic = s.picture(s.frame);
      if (drifting && !moving(now) && pic && pic.uploads === lastUploads && now - lastPaint < DRIFT_MS) return false;
      return paint(now);
    }
    function paint(now) {
      var pic = s.picture(s.frame);
      if (!pic) return false;
      var cr = s.canvas.getBoundingClientRect();
      if (!cr.width || !cr.height) return false;
      var kx = s.W / cr.width, ky = s.H / cr.height;
      var list = opts.glyphs(), n = 0, nx = 0, jx0 = 1e9, jy0 = 1e9, jx1 = -1e9, jy1 = -1e9;
      var ax0 = 1e9, ay0 = 1e9, ax1 = -1e9, ay1 = -1e9;
      for (var i = 0; i < list.length && n < MAX; i++) {
        var el = list[i], r = el.getBoundingClientRect();
        if (!r.width || !r.height) continue;
        var x0 = (r.left - cr.left) * kx, y0 = (r.top - cr.top) * ky, x1 = (r.right - cr.left) * kx, y1 = (r.bottom - cr.top) * ky;
        boxes.set([x0 - bleed[0], y0 - bleed[1], x1 - x0 + 2 * bleed[0], y1 - y0 + 2 * bleed[1]], n * 4);
        alphas[n] = opacityOf(el);
        jx0 = Math.min(jx0, x0); jy0 = Math.min(jy0, y0); jx1 = Math.max(jx1, x1); jy1 = Math.max(jy1, y1);
        n++;
        var sib = el.parentElement ? el.parentElement.children : [];
        for (var j = 0; j < sib.length && nx < MAX; j++) {
          if (sib[j] === el) continue;
          var q = sib[j].getBoundingClientRect();
          if (!q.width || !q.height) continue;
          ex.set([(q.left - cr.left) * kx, (q.top - cr.top) * ky, q.width * kx, q.height * ky], nx * 4);
          ax0 = Math.min(ax0, ex[nx * 4]); ay0 = Math.min(ay0, ex[nx * 4 + 1]);
          ax1 = Math.max(ax1, ex[nx * 4] + ex[nx * 4 + 2]); ay1 = Math.max(ay1, ex[nx * 4 + 1] + ex[nx * 4 + 3]);
          nx++;
        }
      }
      if (n) {
        joint = [jx0, jy0, jx1 - jx0, jy1 - jy0];
        ax0 = Math.min(ax0, jx0); ay0 = Math.min(ay0, jy0); ax1 = Math.max(ax1, jx1); ay1 = Math.max(ay1, jy1);
        all = [ax0, ay0, ax1 - ax0, ay1 - ay0];
      }

      var hasPhoto = !!photo || takePhoto();
      if (s.dead) return false;
      if (live && hasPhoto && ease < 1) {
        if (!easeAt) easeAt = now;
        ease = Math.min(1, (now - easeAt) / EASE_MS);
      }
      if (ease >= 1 && pending) { var ms = pending; pending = 0; sweep(ms); }
      if (ease >= 1 && focusPending) { var fm = focusPending; focusPending = 0; pull(fm); }
      var fade = opts.fade ? clamp01(+opts.fade() || 0) : 0;
      var on = live && hasPhoto ? easeInOut(ease) * (1 - fade) : 0;

      gl.uniform2f(U.uRes, s.W, s.H);
      gl.uniform1f(U.uDpr, s.dpr);
      gl.uniform1f(U.uLod, Math.log2(s.dpr / 2));
      gl.uniform4f(U.uCan, cr.left, cr.top, cr.width, cr.height);
      if (hasPhoto) { var b = photoBox(); gl.uniform4f(U.uImg, b[0], b[1], b[2], b[3]); }
      gl.uniform1i(U.uN, n);
      gl.uniform1i(U.uNx, nx);
      gl.uniform4fv(U.uBox, boxes);
      gl.uniform4fv(U.uAlpha, alphas);
      gl.uniform4fv(U.uEx, ex);
      gl.uniform4f(U.uJoint, joint[0], joint[1], joint[2], joint[3]);
      gl.uniform4f(U.uAll, all[0], all[1], all[2], all[3]);
      gl.uniform4f(U.uMix, on, or(R.shadow, 0.5), or(R.shade, 0.12), 0);
      drifting = false;
      if (R.lamp && hasPhoto) {

        var lx = b[0] + b[2] * R.lamp[0], ly = b[1] + b[3] * R.lamp[1];
        var cx = cr.left + (joint[0] + joint[2] / 2) / kx, cy = cr.top + (joint[1] + joint[3] / 2) / ky;
        if (reduced && !held) held = [lx - cx, ly - cy];
        var power = opts.power ? clamp01(+opts.power() || 0) : 1;
        gl.uniform3f(U.uLight, lx, ly, 1);
        gl.uniform4f(U.uLens, lx, ly, b[3], power);
        gl.uniform2f(U.uOrigin, held ? cx + held[0] : lx, held ? cy + held[1] : ly);
        if (lamp) {
          lamp.show({ power: power * on, mid: cx,
            all: [cr.left + all[0] / kx, cr.top + all[1] / ky, all[2] / kx, all[3] / ky] });
        }
        var lit = 1;
        if (B) {

          var fe = or(B.feather, 0.1), hw = joint[2] / 2 / kx, hh = joint[3] / 2 / ky;
          var angle = function (x, y) { return Math.atan2(-(y - ly), -(x - lx)); };
          lit = smooth(B.from - fe, B.from + fe, Math.max(angle(cx - hw, cy - hh), angle(cx + hw, cy - hh)));
          gl.uniform4f(U.uApex, lx, ly, reduced ? 1 : 0, angle(cx, cy) >= B.from ? 1 : 0);
        }

        var gilt = R.gold && opts.gold ? clamp01(+opts.gold() || 0) : 0;
        if (R.gold) gl.uniform3f(U.uGold, gilt, opts.glint ? +opts.glint() || 0 : 0.5, or(R.gold.front, 0.2));
        if (P) {
          var ft = focusMs ? (now - focusAt) / focusMs : 2;
          if (ft >= 0 && ft < 1) focus = focusFrom * Math.pow(1 - ft, 3);
          else if (focusMs) { focus = 0; focusMs = 0; }

          shows = lit;
          drifting = !reduced && !!P.drift && live && lit > 0.02 && gilt < 1;
          if (drifting) { if (clockAt && now - clockAt < 250) clock += now - clockAt; clockAt = now; } else clockAt = 0;
          gl.uniform4f(U.uPic, or(P.hot, 0.05), focus, clock / 1000 * (P.drift || 0), P.solid ? 1 : 0);
        }
      } else {
        var a = R.light == null ? -2.2 : R.light;
        gl.uniform3f(U.uLight, Math.cos(a), Math.sin(a), 0);
        gl.uniform4f(U.uLens, 0, 0, 1, 0);
      }
      var st = sweepMs ? (now - sweepAt) / sweepMs : 2;
      if (st >= 0 && st < 1) {
        gl.uniform3f(U.uSweep, joint[0] - 80 + (joint[2] + 160) * easeInOut(st),
          Math.sin(Math.PI * st) * (R.sweepStrength || 0.6), R.sweepWidth || 14);
      } else { gl.uniform3f(U.uSweep, 0, 0, 1); sweepMs = 0; }

      if (hasPhoto) { gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, photo.t); }
      gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(gl.TEXTURE_2D, pic.t);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
      lastPaint = now;
      lastUploads = pic.uploads;
      return true;
    }

    function moving(now) {
      return now - lastScroll < 180 || sweepMs > 0 || focusMs > 0 || (live && ease < 1);
    }
    function busy(now) { return moving(now) || drifting; }

    function glyphsEmpty(s) {
      var pic = s.picture(s.frame), cr = s.canvas.getBoundingClientRect();
      if (!pic || !cr.width) return true;
      var fb = null, seen = false;
      try {
        fb = gl.createFramebuffer();
        gl.bindFramebuffer(gl.FRAMEBUFFER, fb);
        gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, pic.t, 0);
        var sx = pic.w / cr.width, sy = pic.h / cr.height;
        opts.glyphs().forEach(function (el) {
          if (seen) return;
          var r = el.getBoundingClientRect();
          var x0 = Math.max(0, Math.floor((r.left - cr.left) * sx)), x1 = Math.min(pic.w, Math.ceil((r.right - cr.left) * sx));
          var y = Math.floor((r.top - cr.top + r.height / 2) * sy);
          if (x1 <= x0 || y < 0 || y >= pic.h) return;

          var row = new Uint8Array((x1 - x0) * 4);
          gl.readPixels(x0, y, x1 - x0, 1, gl.RGBA, gl.UNSIGNED_BYTE, row);
          for (var i = 3; i < row.length; i += 4) if (row[i] > 0) { seen = true; break; }
        });
      } catch (e) { return false; } finally {
        gl.bindFramebuffer(gl.FRAMEBUFFER, null);
        if (fb) gl.deleteFramebuffer(fb);
      }
      return !seen;
    }

    var scrollRaf = 0;
    s.listen(window, 'scroll', function () {
      lastScroll = performance.now();
      if (!live) { s.kick(); return; }
      if (!scrollRaf) scrollRaf = requestAnimationFrame(function (now) {
        scrollRaf = 0;
        if (s.dead || !s.visible) return;
        gl.viewport(0, 0, s.canvas.width, s.canvas.height);
        paint(now);
        if (busy(now)) s.kick();
      });
    }, { passive: true });

    function sweep(ms) {
      if (s.dead || reduced) return;
      if (!live || ease < 1) { pending = ms || 900; return; }
      sweepAt = performance.now(); sweepMs = ms || 900; s.kick();
    }

    function pull(ms) {
      if (s.dead || !P || focus <= 0) return;
      if (!live || ease < 1) { focusPending = ms || 900; return; }

      if (shows <= 0.02) { focus = 0; return; }
      focusFrom = focus; focusAt = performance.now(); focusMs = ms || 900; s.kick();
    }
    function defocus() {
      if (s.dead || !P || !P.soft || reduced) return;
      focus = 1; focusMs = 0; focusPending = 0; s.kick();
    }

    return { destroy: s.destroy, kick: s.kick, sweep: sweep, focus: pull, defocus: defocus, canvas: s.canvas };
  };
})();
