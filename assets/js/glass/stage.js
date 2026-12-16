

(function () {
  'use strict';

  var LG = window.LiquidGlass;
  if (!LG) return;
  var easeInOut = LG.util.easeInOut;
  var EFFECTS = { rod: 1, lens: 2, ripple: 3, frost: 4 };

  var FS = [
    '#version 300 es',
    'precision highp float;',
    'uniform sampler2D uA, uB;',
    'uniform vec2 uRes; uniform float uDpr;',
    'uniform float uT, uDir; uniform int uMode;',
    'uniform vec4 uBox; uniform float uRad;',
    'out vec4 o;',
    'vec4 A(vec2 p, float l){ return textureLod(uA, p/uRes, l); }',
    'vec4 B(vec2 p, float l){ return textureLod(uB, p/uRes, l); }',

    'vec4 dispA(vec2 p, vec2 off, float k, float l){',
    '  vec4 r = A(p + off*(1.0-k), l), g = A(p + off, l), b = A(p + off*(1.0+k), l);',
    '  return vec4(r.r, g.g, b.b, (r.a+g.a+b.a)/3.0); }',
    'vec4 dispB(vec2 p, vec2 off, float k, float l){',
    '  vec4 r = B(p + off*(1.0-k), l), g = B(p + off, l), b = B(p + off*(1.0+k), l);',
    '  return vec4(r.r, g.g, b.b, (r.a+g.a+b.a)/3.0); }',
    'float sdBox(vec2 p, vec2 c, vec2 h, float r){ vec2 q = abs(p-c)-h+r;',
    '  return min(max(q.x,q.y),0.0) + length(max(q,0.0)) - r; }',

    'vec4 softA(vec2 p, float l){ vec4 s = A(p, l); if (l < 0.5) return s; float r = exp2(l)*0.9;',
    '  for (int i = 0; i < 6; i++){ float a = float(i)*1.0472 + 0.5; s += A(p + vec2(cos(a), sin(a))*r, l); } return s/7.0; }',
    'vec4 softB(vec2 p, float l){ vec4 s = B(p, l); if (l < 0.5) return s; float r = exp2(l)*0.9;',
    '  for (int i = 0; i < 6; i++){ float a = float(i)*1.0472 + 0.5; s += B(p + vec2(cos(a), sin(a))*r, l); } return s/7.0; }',
    'vec4 lit(vec4 c, float a){ a = clamp(a, 0.0, 1.0); return vec4(c.rgb + vec3(a)*(1.0-c.rgb*0.35), max(c.a, a)); }',
    'void main(){',
    '  vec2 p = vec2(gl_FragCoord.x, uRes.y*uDpr - gl_FragCoord.y) / uDpr;',
    '  if (uMode == 0) { o = A(p, 0.0); return; }',
    '  float t = clamp(uT, 0.0, 1.0);',
    '  vec4 rest = t < 0.5 ? A(p, 0.0) : B(p, 0.0);',
    '  if (uMode == 1) { float hw0 = clamp(uBox.w*0.085, 30.0, 70.0); float yc0 = uDir > 0.0 ? mix(uBox.y + uBox.w + hw0*1.6, uBox.y - hw0*1.6, t) : mix(uBox.y - hw0*1.6, uBox.y + uBox.w + hw0*1.6, t); rest = (uDir > 0.0 ? p.y < yc0 : p.y > yc0) ? A(p, 0.0) : B(p, 0.0); }',
    '  vec2 c = uBox.xy + uBox.zw*0.5;',
    '  float inBox = sdBox(p, c, uBox.zw*0.5, uRad);',
    '  if (inBox > 1.0) { o = rest; return; }',
    '  float edge = 1.0 - smoothstep(-1.0, 1.0, inBox);',
    '  vec4 g;',
    '  if (uMode == 1) {',

    '    float hw = clamp(uBox.w*0.085, 30.0, 70.0);',
    '    float yA = uBox.y + uBox.w + hw*1.6, yB = uBox.y - hw*1.6;',
    '    float yc = uDir > 0.0 ? mix(yA, yB, t) : mix(yB, yA, t);',
    '    float u = (p.y - yc) / hw;',
    '    float au = abs(u);',
    '    if (au >= 1.0) {',
    '      bool ahead = uDir > 0.0 ? u < 0.0 : u > 0.0;',
    '      g = ahead ? A(p, 0.0) : B(p, 0.0);',
    '      float below = max(u - 1.0, 0.0), above = max(-u - 1.0, 0.0);',
    '      g.rgb *= 1.0 - 0.24*exp(-below*below*5.0)*step(1.0, u) - 0.07*exp(-above*above*9.0)*step(u, -1.0);',
    '    } else {',
    '      float f = u*(0.56 + 0.46*u*u);',
    '      float k = 0.05*u*u*u;',
    '      float lod = 1.3*smoothstep(0.62, 1.0, au);',
    '      vec2 q0 = vec2(p.x, yc + hw*(f - k)), q1 = vec2(p.x, yc + hw*f), q2 = vec2(p.x, yc + hw*(f + k));',
    '      float lead = uDir > 0.0 ? yc - hw : yc + hw;',
    '      vec4 s0 = (uDir > 0.0 ? q0.y < lead : q0.y > lead) ? A(q0, lod) : B(q0, lod);',
    '      vec4 s1 = (uDir > 0.0 ? q1.y < lead : q1.y > lead) ? A(q1, lod) : B(q1, lod);',
    '      vec4 s2 = (uDir > 0.0 ? q2.y < lead : q2.y > lead) ? A(q2, lod) : B(q2, lod);',
    '      g = vec4(s0.r, s1.g, s2.b, s1.a);',

    '      g.rgb = g.rgb*vec3(0.975, 0.99, 1.02);',
    '      g.rgb = mix(g.rgb, vec3(1.0)*g.a, 0.06);',
    '      g.rgb *= 1.0 - 0.20*smoothstep(0.72, 1.0, au);',
    '      float streak = exp(-pow((u + 0.48)*6.5, 2.0))*0.46 + exp(-pow((u + 0.48)*2.2, 2.0))*0.08 + exp(-pow((u - 0.64)*10.0, 2.0))*0.14;',
    '      float hair = smoothstep(0.94, 0.995, au)*0.34;',
    '      g = lit(g, (streak + hair)*max(g.a, 0.35));',
    '    }',
    '  } else if (uMode == 2) {',

    '    float maxR = length(uBox.zw)*0.5 + 18.0;',
    '    float e = t*t*(3.0 - 2.0*t);',
    '    float R = mix(6.0, maxR, e);',
    '    vec2 d = p - c; float r = length(d) / R;',
    '    if (r >= 1.0) {',
    '      g = A(p, 0.0);',
    '      g.rgb *= 1.0 - 0.22*exp(-pow((r - 1.0)*R/26.0, 2.0))*(1.0 - e);',
    '    } else {',
    '      float k = (1.0 - e)*0.9 + 0.1;',
    '      float h = sqrt(1.0 - r*r);',
    '      vec2 dir = d / max(length(d), 1e-4);',
    '      float slope = r / max(h, 0.14);',
    '      vec3 n = normalize(vec3(-dir*slope*k, 1.0));',
    '      vec3 rr = refract(vec3(0.0, 0.0, -1.0), n, 1.0/1.5);',
    '      vec2 off = rr.xy / max(-rr.z, 0.3) * R * 0.20 * k;',
    '      vec2 q = c + d*mix(1.0, 0.84, k);',
    '      g = dispB(q + off, off*0.6, 0.22*k, 0.0);',
    '      float rim = smoothstep(0.78, 1.0, r)*0.24*k;',
    '      float spec = pow(max(0.0, dot(normalize(vec3(-dir*slope, 1.0)), normalize(vec3(-0.45, -0.6, 0.66)))), 22.0)*0.55*k;',
    '      g = lit(g, rim + spec);',
    '    }',
    '  } else if (uMode == 3) {',

    '    float maxR = length(uBox.zw)*0.5 + 70.0;',
    '    float Rw = mix(0.0, maxR, t);',
    '    float w = 34.0;',
    '    vec2 d = p - c; float r = length(d); vec2 dir = d / max(r, 1e-4);',
    '    float x = (r - Rw) / w;',
    '    float amp = 11.0*(1.0 - t*0.7);',
    '    float env = exp(-x*x);',
    '    float wave = env * sin(x*4.2);',
    '    float slope = env * (4.2*cos(x*4.2) - 2.0*x*sin(x*4.2));',
    '    vec2 off = dir * wave * amp;',
    '    float inner = smoothstep(0.6, -0.6, x);',
    '    float trail = exp(-max(-x, 0.0)*0.25) * (1.0 - t);',
    '    vec2 off2 = dir * sin(r*0.11 - t*24.0) * 2.5 * trail * inner;',
    '    vec4 a = dispA(p + off, off*0.3, 0.2, 0.0), b = dispB(p + off + off2, (off + off2)*0.3, 0.2, 0.0);',
    '    g = mix(a, b, inner);',
    '    g = lit(g, (max(0.0, slope)*0.05 + env*0.06)*(1.0 - t*0.6)*g.a);',
    '  } else {',

    '    float f = t < 0.5 ? t*2.0 : (1.0 - t)*2.0;',
    '    float lod = f*f*3.0;',
    '    vec2 off = vec2(f*5.0, f*2.0);',
    '    vec4 a = softA(p + off*0.5, lod), b = softB(p + off*0.5, lod);',
    '    a.r = softA(p + off, lod).r; b.r = softB(p + off, lod).r;',
    '    g = mix(a, b, smoothstep(0.40, 0.60, t));',
    '    g.rgb = mix(g.rgb, g.rgb*0.93 + vec3(0.05)*g.a, f*0.6);',
    '    float s = (p.x - uBox.x)/uBox.z*0.65 + (p.y - uBox.y)/uBox.w*0.35;',
    '    float band = exp(-pow((s - mix(-0.3, 1.3, smoothstep(0.45, 1.0, t)))*7.0, 2.0)) * step(0.45, t);',
    '    g = lit(g, band*0.18*g.a);',
    '  }',
    '  o = g*edge + rest*(1.0 - edge);',
    '}'
  ].join('\n');

  LG.stage = function (opts) {
    var items = opts.items.slice();
    var mode = EFFECTS[opts.effect] || EFFECTS.rod;
    var duration = opts.duration || 700;
    var reduced = window.matchMedia('(prefers-reduced-motion: reduce)');
    var current = Math.max(0, Math.min(items.length - 1, opts.shown || 0));
    var pair = null;

    function noop() {}
    var s = LG.surface({
      parent: opts.parent,
      before: opts.before,
      className: opts.className,
      children: items,
      fs: FS,
      uniforms: ['uA', 'uB', 'uRes', 'uDpr', 'uT', 'uDir', 'uMode', 'uBox', 'uRad'],
      wants: function (el) { return el.classList.contains('lg-vis'); },
      draw: draw,
      busy: function () { return !!(pair && pair.timed); },
      resized: function (s) { items.forEach(function (el) { s.place(el); }); },
      cleanup: function () { items.forEach(function (el) { el.classList.remove('lg-vis'); }); },
      onLive: function () { if (opts.onLive) opts.onLive(); },
      onDemote: opts.onDemote
    });
    if (!s) return { show: noop, scrub: noop, settle: noop, destroy: noop, canvas: null, current: current };
    var gl = s.gl, U = s.U;
    gl.uniform1i(U.uA, 0);
    gl.uniform1i(U.uB, 1);

    function cardBox(a, b) {
      var cr = s.canvas.getBoundingClientRect();
      var box = null, rad = 0;
      [a, b].forEach(function (i) {
        var card = items[i].querySelector('[data-lg-card]') || items[i];
        var r = card.getBoundingClientRect();
        if (!r.width || !r.height) return;
        var x0 = r.left - cr.left, y0 = r.top - cr.top;
        var next = [x0, y0, x0 + r.width, y0 + r.height];
        box = box ? [Math.min(box[0], next[0]), Math.min(box[1], next[1]), Math.max(box[2], next[2]), Math.max(box[3], next[3])] : next;
        rad = Math.max(rad, parseFloat(getComputedStyle(card).borderTopLeftRadius) || 0);
      });
      if (!box) box = [0, 0, s.W, s.H];
      return { x: box[0], y: box[1], w: box[2] - box[0], h: box[3] - box[1], rad: rad };
    }

    function draw(now) {
      gl.uniform2f(U.uRes, s.W, s.H);
      gl.uniform1f(U.uDpr, s.dpr);
      var ta = pair && s.picture(items[pair.a]), tb = pair && s.picture(items[pair.b]);
      if (ta && tb) {
        if (pair.timed) {
          if (!pair.t0) pair.t0 = now;
          pair.t = easeInOut(Math.min(1, (now - pair.t0) / duration));
        }
        var box = cardBox(pair.a, pair.b);
        gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, ta.t);
        gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, tb.t);
        gl.uniform1i(U.uMode, mode);
        gl.uniform1f(U.uT, pair.t);
        gl.uniform1f(U.uDir, pair.dir);
        gl.uniform4f(U.uBox, box.x, box.y, box.w, box.h);
        gl.uniform1f(U.uRad, box.rad);
        gl.drawArrays(gl.TRIANGLES, 0, 3);
        if (pair.timed && now - pair.t0 >= duration) land(pair.b);
        return true;
      }
      var shown = s.picture(items[pair ? pair.a : current]);
      if (!shown) return false;
      gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, shown.t);
      gl.uniform1i(U.uMode, 0);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
      return true;
    }

    function land(i) {
      pair = null;
      current = i;
      items.forEach(function (el, k) {
        var on = k === i;
        el.classList.toggle('lg-vis', on);
        if (!on && s.picture(el)) s.retake(el);
      });
    }

    land(current);
    s.paint();

    function show(i, dir) {
      if (s.dead || i < 0 || i >= items.length) return;
      if (pair) land(pair.timed ? pair.b : (pair.t >= 0.5 ? pair.b : pair.a));
      if (i === current) return;
      if (reduced.matches) { land(i); s.retake(items[i]); s.paint(); return; }
      pair = { a: current, b: i, t: 0, dir: dir || (i > current ? 1 : -1), timed: true, t0: 0 };
      items[i].classList.add('lg-vis');
      s.paint();
      s.kick();
    }

    function scrub(a, b, t, dir) {
      if (s.dead || a === b) return settle(b);
      if (reduced.matches) return settle(t >= 0.5 ? b : a);
      if (!pair || pair.timed || pair.a !== a || pair.b !== b) {
        pair = { a: a, b: b, t: 0, dir: dir || (b > a ? 1 : -1), timed: false, t0: 0 };
        items.forEach(function (el, k) { el.classList.toggle('lg-vis', k === a || k === b); });
      }
      pair.t = Math.max(0, Math.min(1, t));
      s.paint();
      s.kick();
    }

    function settle(i) {
      if (s.dead) return;
      if (!pair && i === current) return;
      land(i);
      s.paint();
    }

    return {
      show: show, scrub: scrub, settle: settle, destroy: s.destroy, canvas: s.canvas,
      get current() { return current; }
    };
  };
})();
