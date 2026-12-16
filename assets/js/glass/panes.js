

(function () {
  'use strict';

  var LG = window.LiquidGlass;
  if (!LG) return;
  var animating = LG.util.animating, easeInOut = LG.util.easeInOut;

  var CORNERS = ['borderTopLeftRadius', 'borderTopRightRadius', 'borderBottomRightRadius', 'borderBottomLeftRadius'];

  function glslFloat(x) { var t = String(+x); return /[.e]/.test(t) ? t : t + '.0'; }

  function shader(R, shaped, rig) {
    function flag(name, on) { return '#define ' + name + ' ' + (on ? 1 : 0); }
    return [
      '#version 300 es',
      flag('LG_UNDER', R.under), flag('LG_SHAPE', shaped), flag('LG_FLUTE', R.flute > 0),
      flag('LG_TINT_LIGHT', R.lightColor || R.lightFromBackdrop), flag('LG_CORNERS', R.corners),
      flag('LG_RIG', rig), '#define LG_BAND_W ' + glslFloat(rig ? +R.bandWidth || 34 : 16),
      flag('LG_TURN', R.lightTurn), flag('LG_VEIL', R.veil),
      flag('LG_FINE', R.fine), flag('LG_PRISM', R.fine && R.prism > 0),
      '#define LG_BEVEL ' + glslFloat(Math.max(4, +R.bevel || 18)),
      'precision highp float;',
      'uniform sampler2D uBg;',
      'uniform vec2 uRes; uniform float uDpr;',
      'uniform int uN;',
      'uniform vec4 uPane[16]; uniform vec4 uShape[16];',
      'uniform vec4 uK;',
      'uniform vec4 uL;',
      'uniform vec3 uTint;',
      'uniform vec3 uLight;',
      'uniform vec4 uLook;',
      'uniform vec4 uPool;',
      'uniform vec2 uSweep;',
      'uniform float uOn;',
      '#if LG_TINT_LIGHT',
      'uniform vec3 uLC;',
      '#endif',
      '#if LG_FLUTE',
      'uniform vec2 uFlute;',
      '#endif',
      '#if LG_RIG',
      'uniform float uGain;',
      '#endif',
      '#if LG_TURN',
      'uniform float uTurn;',
      '#endif',
      '#if LG_VEIL',
      'uniform vec4 uVeil;',
      '#endif',
      '#if LG_FINE',
      'uniform vec4 uFine;',
      'uniform vec4 uFine2;',
      'uniform vec4 uFine3;',
      'uniform vec4 uFine4;',
      '#endif',
      'out vec4 o;',
      '#if LG_VEIL',
      'vec4 bg(vec2 p, float l){ vec4 t = textureLod(uBg, clamp(p/uRes, vec2(0.0), vec2(1.0)), l); return vec4(mix(t.rgb, uVeil.rgb*t.a, uVeil.a), t.a); }',
      '#else',
      'vec4 bg(vec2 p, float l){ return textureLod(uBg, clamp(p/uRes, vec2(0.0), vec2(1.0)), l); }',
      '#endif',
      'vec4 soft(vec2 p, float l){ if (l < 0.3) return bg(p, l); vec4 s = bg(p, l); float r = exp2(l)*0.85;',
      '  for (int i = 0; i < 6; i++){ float a = float(i)*1.0472 + 0.4; s += bg(p + vec2(cos(a), sin(a))*r, l); } return s/7.0; }',
      'float sdBox(vec2 p, vec2 c, vec2 h, float r){ vec2 q = abs(p-c)-h+r; return min(max(q.x,q.y),0.0)+length(max(q,0.0))-r; }',
      '#if LG_FINE',
      'float hash12(vec2 p){ vec3 q = fract(vec3(p.xyx)*0.1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y)*q.z); }',
      'float luma(vec3 c){ return dot(c, vec3(0.2126, 0.7152, 0.0722)); }',

      'vec4 frost(vec2 p, float l){ if (l < 0.3) return bg(p, l); vec4 s = bg(p, l)*1.5; float r = exp2(l)*0.8;',
      '  for (int i = 0; i < 6; i++){ float a = float(i)*1.0472 + 0.4; s += bg(p + vec2(cos(a), sin(a))*r, l); }',
      '  for (int i = 0; i < 6; i++){ float a = float(i)*1.0472 + 0.9236; s += bg(p + vec2(cos(a), sin(a))*r*1.9, l)*0.6; } return s/11.1; }',

      'vec4 gather(vec2 q, vec2 gd, float sq, float l){ if (l >= 0.3) return frost(q, l); if (sq < 1.25) return bg(q, l);',
      '  float m = max(l, log2(max(sq*0.25, 1.0))); vec4 a = vec4(0.0);',
      '  for (int i = 0; i < 4; i++){ a += bg(q + gd*((float(i) - 1.5)*0.25*sq/uDpr), m); } return a*0.25; }',

      'float hairAt(float inside){ return smoothstep(0.0, 0.5, inside)*(1.0 - smoothstep(0.8, 1.7, inside)); }',
      '#endif',
      '#if LG_SHAPE',

      'float sdP(vec2 p, vec2 c, vec2 h, float r, float ring){ float d = sdBox(p, c, h, r); return ring > 0.0 ? abs(d) - ring*0.5 : d; }',
      '#define SDI(q_, c_, h_, s_) sdP(q_, c_, h_, s_.x, s_.w)',
      '#define SD(q_) sdP(q_, c, hs, r, ring)',
      '#else',
      '#define SDI(q_, c_, h_, s_) sdBox(q_, c_, h_, s_.x)',
      '#define SD(q_) sdBox(q_, c, hs, r)',
      '#endif',
      '#if LG_CORNERS',

      'uniform vec4 uCorner[16];',
      'float sdBox4(vec2 p, vec2 c, vec2 h, vec4 r){ vec2 d = p-c; float rr = d.x > 0.0 ? (d.y > 0.0 ? r.z : r.y) : (d.y > 0.0 ? r.w : r.x);',
      '  vec2 q = abs(d)-h+rr; return min(max(q.x,q.y),0.0)+length(max(q,0.0))-rr; }',
      'float sdC(vec2 p, vec2 c, vec2 h, int j){ float d = sdBox4(p, c, h, uCorner[j]); return uShape[j].w > 0.0 ? abs(d) - uShape[j].w*0.5 : d; }',
      '#undef SDI',
      '#undef SD',
      '#define SDI(q_, c_, h_, s_) sdC(q_, c_, h_, i)',
      '#define SD(q_) sdC(q_, c, hs, k)',
      '#endif',
      'void main(){',
      '  vec2 p = vec2(gl_FragCoord.x, uRes.y*uDpr - gl_FragCoord.y) / uDpr;',
      '#if LG_UNDER',
      '  vec4 col = vec4(0.0);',
      '#else',
      '  vec4 col = bg(p, 0.0);',
      '#endif',
      '  if (uOn <= 0.0 || uN == 0) { o = col; return; }',
      '  float best = 1e9; int k = 0;',
      '  for (int i = 0; i < 16; i++) { if (i >= uN) break; vec4 b = uPane[i];',
      '    float d = SDI(p, b.xy + b.zw*0.5, b.zw*0.5, uShape[i]); if (d < best) { best = d; k = i; } }',
      '  vec4 b = uPane[k]; vec2 c = b.xy + b.zw*0.5; vec2 hs = b.zw*0.5; float r = uShape[k].x;',
      '#if LG_SHAPE',
      '  float boost = uShape[k].z; float ring = uShape[k].w;',
      '#endif',
      '  float on = uOn*uShape[k].y;',
      '  vec2 L = uLight.z > 0.0 ? normalize(uLight.xy - c + vec2(1e-3)) : uLight.xy;',
      '#if LG_TURN',
      '  { float ct = cos(uTurn), st = sin(uTurn); L = vec2(L.x*ct - L.y*st, L.x*st + L.y*ct); }',
      '#endif',
      '  float d = best;',
      '#if LG_FINE',

      '  float n1 = hash12(floor((p - b.xy)*uDpr) + 7.0) - 0.5;',
      '  if (d > 0.0) {',

      '    float ds = SD(p - vec2(0.0, uFine2.y));',
      '    float sa = 1.0 - smoothstep(-uFine2.x*0.3, uFine2.x, ds);',
      '    float sh = uL.w*sa*sa*on;',
      '    sh = clamp(sh + n1*(1.6/255.0)*step(0.003, sh), 0.0, 1.0);',
      '#if LG_UNDER',
      '    o = vec4(0.0, 0.0, 0.0, sh); return;',
      '#else',
      '    o = vec4(col.rgb*(1.0 - sh), col.a); return;',
      '#endif',
      '  }',
      '  float inside = -d;',
      '  float zone = clamp(min(b.z, b.w)*0.34, 4.0, LG_BEVEL);',
      '  float s = clamp(inside/zone, 0.0, 1.0);',

      '  float r2 = min(r + zone, min(hs.x, hs.y));',
      '  float e = 0.75;',
      '  vec2 gd = vec2(sdBox(p+vec2(e,0.0), c, hs, r2) - sdBox(p-vec2(e,0.0), c, hs, r2), sdBox(p+vec2(0.0,e), c, hs, r2) - sdBox(p-vec2(0.0,e), c, hs, r2));',
      '  gd = gd / max(length(gd), 1e-5);',

      '  float bend = (1.0 - s)*(1.0 - s);',
      '  vec2 off = gd*zone*uK.x*bend;',

      '  float squeeze = 1.0 + 2.0*uK.x*(1.0 - s);',
      '  vec2 q = c + (p - c)*(1.0 - uK.w) + off;',

      '  vec2 toL = normalize(c + L*length(hs)*uFine3.y - p);',
      '  float facing = max(dot(gd, toL), 0.0);',
      '  float lit = pow(facing, uFine.y);',
      '  float far = pow(max(-dot(gd, toL), 0.0), uFine.y*2.0)*uFine4.y;',

      '  float ease = s*s*(3.0 - 2.0*s);',
      '  float thick = mix(1.0, ease, uFine4.z);',
      '  float lod = uK.y*mix(1.0, ease, uFine3.w);',
      '  vec4 g;',
      '#if LG_PRISM',

      '  float dk = uFine3.x*(0.45 + 0.55*facing);',
      '  if (uFine3.x*bend > 0.003) {',

      '    vec3 acc = vec3(0.0); vec3 ws = vec3(0.0); float al = 0.0;',
      '    float m = max(lod, log2(max(squeeze*0.25, 1.0)));',
      '    for (int i = 0; i < 12; i++) { float t = (float(i) + 0.5)/12.0;',
      '      vec2 qs = q + off*dk*(t*2.0 - 1.0);',
      '      vec4 sm = lod >= 0.3 ? frost(qs, lod) : bg(qs, m);',
      '      vec3 wv = max(vec3(0.0), 1.0 - abs(t - vec3(0.1667, 0.5, 0.8333))*3.0);',
      '      acc += sm.rgb*wv; ws += wv; al += sm.a; }',
      '    g = vec4(acc/ws, al/12.0);',
      '  } else g = gather(q, gd, squeeze, lod);',
      '#else',
      '  g = gather(q, gd, squeeze, lod);',
      '#endif',
      '  vec3 rgb = mix(g.rgb, uTint*g.a, uL.y*thick)*mix(1.0, uL.x, thick);',
      '  rgb = mix(rgb, vec3(0.90, 0.94, 1.0)*max(g.a, 0.9), uLook.x*thick);',
      '  rgb = mix(vec3(luma(rgb)), rgb, uFine3.z);',

      '  float Y = luma(pow(max(rgb, 0.0), vec3(2.2)));',

      '  if (uFine2.z > 0.0) { float top = uFine2.z*pow(max(Y, 1e-5), uFine4.w); float Yc = top*(1.0 - exp(-Y/max(top, 1e-6)));',
      '    rgb *= mix(1.0, pow(Yc/max(Y, 1e-5), 0.4545), thick); Y = mix(Y, Yc, thick); }',
      '  if (uFine2.w > 0.0 && Y < 1.0) { float up = 1.0 - Y; float Yf = 1.0 - (1.0 - uFine2.w)*(1.0 - exp(-up/(1.0 - uFine2.w)));',
      '    rgb = pow(mix(pow(max(rgb, 0.0), vec3(2.2)), vec3(g.a), thick*clamp((Yf - Y)/max(up, 1e-5), 0.0, 1.0)), vec3(0.4545)); }',
      '  float pool = 0.0;',
      '  if (uPool.w > 0.0) { float dd = length(p - uPool.xy); pool = exp(-dd*dd/(2.0*uPool.z*uPool.z))*uPool.w; }',
      '  float sweep = 0.0;',
      '  if (uSweep.y > 0.0) { float sx = (p.x - uSweep.x) + (p.y - c.y)*0.4; sweep = exp(-sx*sx/(2.0*LG_BAND_W*LG_BAND_W))*uSweep.y; }',
      '  float hair = hairAt(inside)*(uFine.x*(lit + far) + uFine.z) + exp(-inside/3.5)*uFine4.x*uFine.x*lit;',
      '#if LG_TINT_LIGHT',
      '  vec3 lc = uLC;',
      '#else',
      '  vec3 lc = vec3(1.0);',
      '#endif',
      '#if LG_PRISM',

      '  float fr = min(1.0, uFine3.x)*0.55;',
      '  vec3 hv = vec3(hairAt(inside - 2.0*fr), hairAt(inside - fr), hairAt(inside))*(uFine.x*lit + uFine.z);',

      '  float along = clamp((gd.x*toL.y - gd.y*toL.x)*2.4, -1.0, 1.0)*min(1.0, uFine3.x*1.4);',
      '  vec3 split = along > 0.0 ? mix(vec3(1.0), vec3(1.0, 0.58, 0.18), along) : mix(vec3(1.0), vec3(0.28, 0.62, 1.0), -along);',
      '  hv = (hv + exp(-inside/3.5)*uFine4.x*uFine.x*lit)*split;',

      '  hv += vec3(hairAt(inside - 2.6), hairAt(inside - 1.3), hairAt(inside))*uFine.x*far;',
      '  vec3 addv = lc*(hv + pool + sweep);',
      '#else',
      '  vec3 addv = lc*(hair + pool + sweep);',
      '#endif',
      '  rgb += addv*(1.0 - rgb*0.25);',
      '  rgb += n1*uFine.w*g.a;',
      '  float add = max(addv.r, max(addv.g, addv.b));',
      '  g.a = max(g.a, min(1.0, add));',
      '  g.rgb = min(max(rgb, 0.0), vec3(g.a));',
      '  o = mix(col, g, smoothstep(0.0, 1.0, inside)*on);',
      '#else',
      '  if (d > 0.0) {',
      '    float ds = SD(p + L*4.0);',
      '    float sh = uL.w*exp(-max(ds, 0.0)/6.0)*on;',
      '#if LG_UNDER',
      '    o = vec4(0.0, 0.0, 0.0, sh); return;',
      '#else',
      '    o = vec4(col.rgb*(1.0 - sh), col.a); return;',
      '#endif',
      '  }',
      '  float e = 0.75;',
      '  vec2 gd = vec2(SD(p+vec2(e,0.0)) - SD(p-vec2(e,0.0)), SD(p+vec2(0.0,e)) - SD(p-vec2(0.0,e)));',
      '  gd = gd / max(length(gd), 1e-5);',
      '  float inside = -d;',
      '  float bevel = clamp(min(b.z, b.w)*0.34, 4.0, LG_BEVEL);',

      '#if LG_SHAPE',
      '  if (ring > 0.0) bevel = ring*0.5; else if (boost > 0.0) bevel *= 1.0 + boost*1.5;',
      '#endif',
      '  float s = clamp(inside/bevel, 0.0, 1.0);',
      '  float h = sqrt(1.0 - (1.0 - s)*(1.0 - s));',
      '  float slope = (1.0 - s)/max(h, 0.10);',
      '#if LG_FLUTE',

      '  vec2 tilt = gd*slope;',
      '#if LG_SHAPE',
      '  if (ring <= 0.0)',
      '#endif',
      '  { float u = fract((p.x - b.x)/uFlute.x)*2.0 - 1.0; tilt.x += u/max(sqrt(1.0 - u*u), 0.35)*uFlute.y*smoothstep(0.7, 1.0, s); }',
      '  vec3 n = normalize(vec3(tilt, 1.0));',
      '#else',
      '  vec3 n = normalize(vec3(gd*slope, 1.0));',
      '#endif',
      '  vec3 rr = refract(vec3(0.0, 0.0, -1.0), n, 1.0/1.5);',

      '  vec2 off = -rr.xy/max(-rr.z, 0.25)*bevel*uK.x;',
      '#if LG_SHAPE',
      '  if (boost > 0.0) off *= 1.0 + boost*2.5;',
      '  float mg = ring > 0.0 ? 0.0 : boost > 0.0 ? uK.w + boost*0.25 : uK.w;',
      '  vec2 q = c + (p - c)*(1.0 - mg) + off;',
      '#else',
      '  vec2 q = c + (p - c)*(1.0 - uK.w) + off;',
      '#endif',
      '  vec4 g = soft(q, uK.y);',
      '  float dk = uK.z*(1.0 - s);',
      '  if (dk > 0.001) { g.r = soft(q + off*dk, uK.y).r; g.b = soft(q - off*dk, uK.y).b; }',
      '  g.rgb = mix(g.rgb, uTint*g.a, uL.y)*uL.x;',

      '  g.rgb = mix(g.rgb, vec3(0.90, 0.94, 1.0)*max(g.a, 0.9), uLook.x);',
      '  float facing = dot(gd, L);',
      '  float rim = 1.0 - s;',

      '  float lightRim = pow(rim, 1.3)*max(facing, 0.0)*uL.z;',
      '  float caustic = pow(rim, 2.2)*max(-facing, 0.0)*uLook.y;',
      '  float darkRim = pow(rim, 2.5)*max(-facing, 0.0)*0.10;',
      '  float edge = smoothstep(1.8, 0.3, inside)*(0.30 + 0.70*max(facing, 0.0))*uLook.z;',
      '  float glint = smoothstep(0.55, 0.95, facing)*smoothstep(0.35, 0.95, rim)*uLook.w;',
      '  vec3 L3 = normalize(vec3(L, 0.85));',
      '  float spec = pow(max(dot(n, normalize(L3 + vec3(0.0, 0.0, 1.0))), 0.0), 40.0)*uL.z*1.2;',
      '  float pool = 0.0;',
      '  if (uPool.w > 0.0) { float dd = length(p - uPool.xy); pool = exp(-dd*dd/(2.0*uPool.z*uPool.z))*uPool.w; }',
      '  float sweep = 0.0;',
      '  if (uSweep.y > 0.0) { float sx = (p.x - uSweep.x) + (p.y - c.y)*0.4; sweep = exp(-sx*sx/(2.0*LG_BAND_W*LG_BAND_W))*uSweep.y; }',
      '  g.rgb *= 1.0 - darkRim;',
      '#if LG_RIG',
      '  float add = (lightRim + caustic + edge + glint + spec)*uGain + pool + sweep;',
      '#else',
      '  float add = lightRim + caustic + edge + glint + spec + pool + sweep;',
      '#endif',
      '#if LG_TINT_LIGHT',
      '  g.rgb += uLC*add*(1.0 - g.rgb*0.25);',
      '#else',
      '  g.rgb += vec3(add)*(1.0 - g.rgb*0.25);',
      '#endif',
      '  g.a = max(g.a, min(1.0, add));',
      '  g.rgb = min(g.rgb, vec3(g.a));',
      '  o = mix(col, g, smoothstep(0.0, 1.0, inside)*on);',
      '#endif',
      '}'
    ].join('\n');
  }

  LG.panes = function (opts) {
    var R = opts.recipe || {};
    var reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    var rig = opts.light || null;
    var layer = opts.layer;
    var live = false, on = 0, onAt = 0;
    var lastScroll = 0, lastPointer = 0, pointer = null;
    var radii = new WeakMap();
    var sweepAt = 0, sweepMs = 0, span = [0, 0];
    var spot = null, spotFor = -1;
    var packed = new Float32Array(64), shape = new Float32Array(64), corners = new Float32Array(64);

    function noop() {}
    var s = LG.surface({
      parent: opts.parent,
      before: opts.before,
      className: opts.className,
      decorative: true,
      children: [layer],
      fs: shader(R, !!(opts.ring || opts.boost), !!rig),
      uniforms: ['uBg', 'uRes', 'uDpr', 'uN', 'uPane', 'uShape', 'uK', 'uL', 'uTint', 'uLight', 'uLook', 'uPool', 'uSweep', 'uOn', 'uLC', 'uFlute', 'uCorner', 'uGain', 'uTurn', 'uVeil', 'uFine', 'uFine2', 'uFine3', 'uFine4'],
      draw: draw,
      busy: busy,
      resized: function (s) { layer.style.width = s.W + 'px'; layer.style.height = s.H + 'px'; },
      ready: function (s) { return backdropEmpty(s) ? 'the backdrop came back empty' : null; },

      onLive: function (s) {
        live = true; onAt = 0;
        if (R.under) { on = 1; draw(performance.now()); }
        if (opts.onLive) opts.onLive();
        s.kick();
      },
      onDemote: opts.onDemote
    });
    if (!s) return { destroy: noop, kick: noop, sweep: noop, canvas: null };
    var gl = s.gl, U = s.U;
    gl.uniform1i(U.uBg, 0);
    gl.uniform4f(U.uK, R.lens || 0.9, R.frost || 1.2, R.disp || 0.1, R.mag || 0.02);
    gl.uniform4f(U.uL, R.dim || 0.7, R.tintAmt || 0.2, R.rim == null ? 0.35 : R.rim, R.shadow == null ? 0.18 : R.shadow);
    gl.uniform4f(U.uLook, R.body || 0, R.caustic || 0, R.edge == null ? 0.4 : R.edge, R.glint || 0);
    var tint = R.tint || [0.06, 0.07, 0.13];
    gl.uniform3f(U.uTint, tint[0], tint[1], tint[2]);
    var lc = R.lightColor || [1, 1, 1];
    gl.uniform3f(U.uLC, lc[0], lc[1], lc[2]);
    gl.uniform2f(U.uFlute, R.flutePeriod || 12, R.flute || 0);
    function knob(v, dflt) { return v == null ? dflt : +v; }
    if (R.fine) {
      gl.uniform4f(U.uFine, knob(R.hair, 0.8), knob(R.hairFocus, 3), knob(R.hairAmbient, 0.05), knob(R.grain, 0.014));
      gl.uniform4f(U.uFine2, knob(R.shadowBlur, 30), knob(R.shadowDrop, 9), knob(R.ceiling, 0), knob(R.floor, 0));
      gl.uniform4f(U.uFine3, knob(R.prism, 0), knob(R.lightOff, 1.3), knob(R.sat, 1), knob(R.clearRim, 0));
      gl.uniform4f(U.uFine4, knob(R.hairBloom, 0), knob(R.hairBack, 0), knob(R.thinRim, 0), knob(R.grade, 0));
    }

    function lightDir() {
      var a = rig ? rig.angle() : typeof R.light === 'function' ? R.light(s) : R.light == null ? -2.16 : R.light;
      if (R.scrollLight && !reduced) a += (window.scrollY / Math.max(1, window.innerHeight)) * 1.4;
      return [Math.cos(a), Math.sin(a)];
    }

    function draw(now) {
      var bg = s.picture(layer);
      if (!bg) return false;
      var cr = s.canvas.getBoundingClientRect();
      if (!cr.width || !cr.height) return false;
      var sx = s.W / cr.width, sy = s.H / cr.height;
      var list = opts.panes(), n = 0;
      for (var i = 0; i < list.length && n < 16; i++) {
        var el = list[i];
        var r = el.getBoundingClientRect();
        if (!r.width || !r.height || r.bottom < cr.top || r.top > cr.bottom) continue;
        var cs = getComputedStyle(el);
        var alpha = parseFloat(cs.opacity);
        for (var a = el.parentElement; a && a !== document.body && alpha > 0.01; a = a.parentElement) alpha *= parseFloat(getComputedStyle(a).opacity);
        if (cs.visibility === 'hidden' || alpha < 0.02) continue;
        var rad = radii.get(el);
        if (rad == null) {
          rad = (R.corners ? CORNERS : CORNERS.slice(0, 1)).map(function (k) {
            var v = cs[k];
            return v.indexOf('%') !== -1 ? { pct: parseFloat(v) / 100 } : parseFloat(v) || 0;
          });
          radii.set(el, rad);
        }
        var pw = r.width * sx, ph = r.height * sy;
        var px = function (v) { return Math.min(typeof v === 'number' ? v * sx : v.pct * Math.min(pw, ph), ph / 2, pw / 2); };
        packed.set([(r.left - cr.left) * sx, (r.top - cr.top) * sy, pw, ph], n * 4);
        shape[n * 4] = px(rad[0]);
        if (R.corners) corners.set(rad.map(px), n * 4);
        shape[n * 4 + 1] = alpha;
        shape[n * 4 + 2] = opts.boost ? +opts.boost(el, r) || 0 : 0;
        shape[n * 4 + 3] = opts.ring ? (+opts.ring(el) || 0) * sx : 0;
        n++;
      }
      span = n ? [packed[0], packed[0] + packed[2]] : span;
      for (var j = 1; j < n; j++) { span[0] = Math.min(span[0], packed[j * 4]); span[1] = Math.max(span[1], packed[j * 4] + packed[j * 4 + 2]); }
      var target = live ? 1 : 0, L = null;
      if (on !== target) {
        if (!onAt) onAt = now;
        on = reduced || R.under ? target : Math.min(1, (now - onAt) / 420);
      }
      if (R.lightFromBackdrop && bg.uploads !== spotFor) {
        spotFor = bg.uploads;
        spot = brightest(bg);
        var sc = spot ? spot.color : lc;
        gl.uniform3f(U.uLC, sc[0], sc[1], sc[2]);
      }
      gl.uniform2f(U.uRes, s.W, s.H);
      gl.uniform1f(U.uDpr, s.dpr);
      gl.uniform1i(U.uN, n);
      gl.uniform4fv(U.uPane, packed);
      gl.uniform4fv(U.uShape, shape);
      if (R.corners) gl.uniform4fv(U.uCorner, corners);
      if (R.pointer && pointer) gl.uniform3f(U.uLight, (pointer[0] - cr.left) * sx, (pointer[1] - cr.top) * sy, 1);
      else if (spot) gl.uniform3f(U.uLight, spot.x, spot.y, 1);
      else { L = lightDir(); gl.uniform3f(U.uLight, L[0], L[1], 0); }
      gl.uniform1f(U.uOn, on);
      if (R.lightTurn) {
        var from = spot && n ? Math.atan2(spot.y - packed[1] - packed[3] / 2, spot.x - packed[0] - packed[2] / 2)
          : (L ? Math.atan2(L[1], L[0]) : -2.16);
        gl.uniform1f(U.uTurn, +R.lightTurn(s, from) || 0);
      }
      if (R.veil) { var veil = R.veil(s) || [0, 0, 0, 0]; gl.uniform4f(U.uVeil, veil[0], veil[1], veil[2], veil[3]); }
      if (R.pool && pointer && !reduced) gl.uniform4f(U.uPool, (pointer[0] - cr.left) * sx, (pointer[1] - cr.top) * sy, R.poolRadius || 70, R.pool);
      else gl.uniform4f(U.uPool, 0, 0, 1, 0);
      var st = sweepMs ? (now - sweepAt) / sweepMs : 2;
      var band = rig && rig.band(span);
      if (st >= 0 && st < 1) gl.uniform2f(U.uSweep, span[0] - 60 + (span[1] - span[0] + 120) * easeInOut(st), Math.sin(Math.PI * st) * (R.sweepStrength || 0.6));
      else { gl.uniform2f(U.uSweep, band ? band[0] : 0, band ? band[1] : 0); sweepMs = 0; }
      if (rig) gl.uniform1f(U.uGain, rig.gain());
      gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(gl.TEXTURE_2D, bg.t);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
      return true;
    }

    function busy(now) {
      var act = !!(opts.active && opts.active());
      return act || animating(opts.watch) || now - lastScroll < 180 || now - lastPointer < 450 ||
        sweepMs > 0 || (live && on < 1) || !!(rig && rig.busy(now));
    }

    function readPicture(pic, level, fn) {
      var fb = null;
      try {
        fb = gl.createFramebuffer();
        gl.bindFramebuffer(gl.FRAMEBUFFER, fb);
        gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, pic.t, level);
        return fn(function (x, y, w, h) {
          var px = new Uint8Array(w * h * 4);
          gl.readPixels(x, y, w, h, gl.RGBA, gl.UNSIGNED_BYTE, px);
          return px;
        });
      } catch (e) { return null; } finally {
        gl.bindFramebuffer(gl.FRAMEBUFFER, null);
        if (fb) gl.deleteFramebuffer(fb);
      }
    }

    function backdropEmpty(s) {
      var bg = s.picture(layer);
      var seen = readPicture(bg, 0, function (read) {
        var n = 0;
        for (var i = 1; i <= 3; i++) for (var j = 1; j <= 3; j++) {
          if (read(Math.floor(bg.w * i / 4), Math.floor(bg.h * j / 4), 1, 1)[3] > 0) n++;
        }
        return n;
      });
      return seen === 0;
    }

    function brightest(bg) {
      var level = Math.max(0, Math.min(bg.levels - 1, Math.ceil(Math.log2(Math.max(bg.w, bg.h) / 64))));
      var mw = Math.max(1, bg.w >> level), mh = Math.max(1, bg.h >> level);
      return readPicture(bg, level, function (read) {
        var px = read(0, 0, mw, mh), sx = 0, sy = 0, sw = 0, c = [0, 0, 0];
        for (var j = 0; j < mh; j++) for (var i = 0; i < mw; i++) {
          var o = (j * mw + i) * 4;
          var wt = Math.pow((0.2126 * px[o] + 0.7152 * px[o + 1] + 0.0722 * px[o + 2]) / 255, 6);
          sx += wt * (i + 0.5); sy += wt * (j + 0.5); sw += wt;
          c[0] += wt * px[o]; c[1] += wt * px[o + 1]; c[2] += wt * px[o + 2];
        }
        if (!(sw > 0)) return null;
        var m = Math.max(c[0], c[1], c[2]) || 1;
        return { x: sx / sw / mw * s.W, y: sy / sw / mh * s.H, color: c.map(function (v) { return 0.3 + 0.7 * v / m; }) };
      });
    }

    if (R.scrollRedraw !== false || R.scrollLight) {
      s.listen(window, 'scroll', function () { lastScroll = performance.now(); s.kick(); }, { passive: true });
    }
    if (rig) rig.bind(s);
    if (R.pointer && !reduced) {
      s.listen(window, 'pointermove', function (e) { pointer = [e.clientX, e.clientY]; lastPointer = performance.now(); s.kick(); }, { passive: true });
    }

    s.every(300, function () { if (s.visible && busy(performance.now())) s.kick(); });
    s.observe(opts.watch);

    function sweep(ms) { if (s.dead || reduced) return; sweepAt = performance.now(); sweepMs = ms || 1100; s.kick(); }

    return { destroy: s.destroy, kick: s.kick, sweep: sweep, canvas: s.canvas };
  };
})();
