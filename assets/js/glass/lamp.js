

(function () {
  'use strict';

  var LG = window.LiquidGlass;
  if (!LG) return;

  var REACH = 0.72;
  var BEHIND = 0.04;

  function or(v, d) { return v == null ? d : v; }

  function shader(R) {
    return [
      '#version 300 es',
      '#define LG_PROJ ' + (R.picture ? 1 : 0),
      '#define LG_BEAM ' + (R.beam ? 1 : 0),
      'precision highp float;',
      'uniform sampler2D uPh;',
      'uniform vec2 uRes; uniform float uDpr;',
      'uniform vec4 uCan;',
      'uniform vec4 uLens;',
      'uniform vec4 uAll;',
      'uniform float uMid;',
      'uniform vec3 uLC;',
      'uniform vec4 uPool;',
      'uniform vec4 uBeam;',
      'uniform vec4 uWin, uThrow;',
      'out vec4 o;',
      LG.util.glsl.sdBox,
      LG.util.glsl.noise,
      'vec4 glow(vec3 c){ c = max(c, 0.0); return vec4(c, max(c.r, max(c.g, c.b))); }',
      '#if LG_PROJ',

      'vec3 rayOf(vec2 v, float x, float soft){',
      '  vec2 q = (v - uLens.xy)*clamp((x - uLens.x)/min(v.x - uLens.x, -1.0), 0.15, 8.0);',
      '  return textureLod(uPh, uWin.xy + clamp((q/uLens.z - uThrow.xy)/uThrow.zw, 0.0, 1.0)*uWin.zw, soft).rgb; }',
      '#endif',
      'void main(){',
      '  vec2 p = vec2(gl_FragCoord.x, uRes.y*uDpr - gl_FragCoord.y)/uDpr;',
      '  vec2 v = uCan.xy + p*(uCan.zw/uRes);',
      '  vec2 d = v - uLens.xy; float r = length(d)/uLens.z;',
      '  o = vec4(0.0);',
      '  if (uLens.w < 0.003 || r > ' + REACH.toFixed(2) + ') return;',
      '  float out_ = 1.0 - smoothstep(' + (REACH * 0.45).toFixed(3) + ', ' + REACH.toFixed(2) + ', r);',

      '  out_ *= 1.0 - smoothstep(0.0, ' + (BEHIND * 0.8).toFixed(3) + ', d.x/uLens.z);',
      '  vec3 air = vec3(0.0);',
      '#if LG_BEAM',
      '  float ang = atan(-d.y, -d.x);',
      '  float lo = smoothstep(uBeam.x - uBeam.z, uBeam.x + uBeam.z, ang);',
      '  float hi = 1.0 - smoothstep(uBeam.y - uBeam.z*2.0, uBeam.y + uBeam.z*2.0, ang);',
      '  float rays = 0.66 + 0.34*vnoise(vec2(ang*42.0, 3.1)) + 0.16*(vnoise(vec2(ang*130.0, 7.7)) - 0.5);',
      '  float core = 0.82 + 0.18*smoothstep(uBeam.x, uBeam.x + 0.5, ang);',
      '  float lit = lo*hi*rays*core*smoothstep(0.004, 0.03, r)/(1.0 + pow(r/0.17, 1.5));',
      '  vec3 ray = vec3(0.78, 0.9, 1.0);',
      '#if LG_PROJ',
      '  if (lit > 0.004) ray = mix(ray, rayOf(v, uLens.x - 0.3*uLens.z, 4.0)*2.6, 0.55);',
      '#endif',
      '  air = ray*lit*uBeam.w;',
      '#else',

      '  vec2 hb = uAll.zw*0.5 + 14.0, c = uAll.xy + uAll.zw*0.5, toC = c - uLens.xy;',
      '  float dc = max(length(toC), 1.0), away = length(d);',
      '  float gap = sdBox(uLens.xy, c, hb, 14.0);',
      '  float left = sdBox(v, c, hb, 14.0)/max(gap, 1.0);',
      '  float lands = smoothstep(0.0, 0.5, left)*(1.0 - smoothstep(0.7, 1.35, away/max(gap, 1.0)));',

      '  lands *= smoothstep(8.0, 64.0, gap);',
      '  if (lands > 0.004) {',
      '    vec2 ax = toC/dc;',
      '    float off = acos(clamp(dot(d/max(away, 1e-3), ax), -1.0, 1.0));',
      '    float wide = atan((abs(hb.x*ax.y) + abs(hb.y*ax.x))/dc) + uPool.z;',
      '    float thin = (0.55 + 0.45*smoothstep(0.0, 0.06, r))/(1.0 + r/uPool.y);',

      '    float turn = atan(-d.y, -d.x);',
      '    float streak = 0.84 + 0.16*vnoise(vec2(turn*26.0, 1.3)) + 0.05*(vnoise(vec2(turn*80.0, 5.1)) - 0.5);',
      '    vec3 tint = uLC;',
      '#if LG_PROJ',

      '    vec3 c3 = rayOf(v, uMid, 5.0); float l = dot(c3, vec3(0.2126, 0.7152, 0.0722));',
      '    tint = mix(uLC*0.8, min(c3*(1.15/max(l, 0.02)), 1.5), smoothstep(0.02, 0.12, l));',
      '#endif',
      '    air = tint*(uPool.x*exp(-off*off/(wide*wide))*thin*streak*lands);',
      '  }',
      '#endif',
      '  o = glow(min(air, 1.0))*(out_*uLens.w);',
      '}'
    ].join('\n');
  }

  LG.lamp = function (opts) {
    var R = opts.recipe, C = R.cast || {}, P = R.picture, B = R.beam;
    var state = null, drawn = '';

    function place(canvas) {
      var pr = opts.parent.getBoundingClientRect(), b = opts.photoBox();
      var x = b[0] + b[2] * opts.at[0] - pr.left, y = b[1] + b[3] * opts.at[1] - pr.top, far = REACH * b[3];
      var x0 = Math.max(0, x - far), x1 = Math.min(pr.width, x + BEHIND * b[3]);
      var y0 = Math.max(0, y - far), y1 = Math.min(pr.height, y + far);
      var st = canvas.style;
      st.position = 'absolute';
      st.left = x0 / pr.width * 100 + '%';
      st.top = y0 / pr.height * 100 + '%';
      st.width = Math.max(1, x1 - x0) / pr.width * 100 + '%';
      st.height = Math.max(1, y1 - y0) / pr.height * 100 + '%';
      st.zIndex = '1';
      st.pointerEvents = 'none';
    }

    var s = LG.surface({
      parent: opts.parent,
      className: opts.className,
      decorative: true,
      drawOnPaint: false,
      fs: shader(R),
      uniforms: ['uPh', 'uRes', 'uDpr', 'uCan', 'uLens', 'uAll', 'uMid', 'uLC', 'uPool', 'uBeam', 'uWin', 'uThrow'],
      draw: draw,
      resized: function () { drawn = ''; },
      onDemote: opts.onDemote
    });
    if (!s) return null;
    place(s.canvas);
    var gl = s.gl, U = s.U, lc = R.lightColor || [1, 1, 1];
    gl.uniform1i(U.uPh, 0);
    gl.uniform3f(U.uLC, lc[0], lc[1], lc[2]);
    gl.uniform4f(U.uPool, or(C.pool, 0.1), or(C.reach, 0.3), or(C.spread, 0.1), 0);
    if (B) gl.uniform4f(U.uBeam, B.from, B.to, or(B.feather, 0.1), or(B.strength, 0.15));
    if (P) {
      var win = P.window || [0, 0, 1, 1], thr = P.throw || [-0.5, -0.5, 1, 1];
      gl.uniform4f(U.uWin, win[0], win[1], win[2], win[3]);
      gl.uniform4f(U.uThrow, thr[0], thr[1], thr[2], thr[3]);
      gl.bindTexture(gl.TEXTURE_2D, gl.createTexture());
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, opts.image);
      gl.generateMipmap(gl.TEXTURE_2D);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
    }

    function draw() {
      var st = state, on = st ? st.power : 0;
      var cr = s.canvas.getBoundingClientRect(), b = opts.photoBox();
      var lx = b[0] + b[2] * opts.at[0], ly = b[1] + b[3] * opts.at[1];

      var key = [on, on && lx - cr.left, on && ly - cr.top, on && b[3]]
        .concat(on && !B ? [st.all[0] - cr.left, st.all[1] - cr.top, st.all[2], st.all[3], st.mid - cr.left] : [])
        .map(function (n) { return (+n).toFixed(3); }).join();
      if (key === drawn) return true;
      drawn = key;
      gl.uniform2f(U.uRes, s.W, s.H);
      gl.uniform1f(U.uDpr, s.dpr);
      gl.uniform4f(U.uCan, cr.left, cr.top, cr.width, cr.height);
      gl.uniform4f(U.uLens, lx, ly, b[3], on);
      if (st) {
        gl.uniform4f(U.uAll, st.all[0], st.all[1], st.all[2], st.all[3]);
        gl.uniform1f(U.uMid, st.mid);
      }
      gl.viewport(0, 0, s.canvas.width, s.canvas.height);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
      return true;
    }

    return {

      show: function (st) {
        state = st;
        if (!s.dead && s.visible) draw();
      },
      destroy: s.destroy,
      canvas: s.canvas
    };
  };
})();
