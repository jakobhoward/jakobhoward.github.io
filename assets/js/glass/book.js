

(function () {
  'use strict';

  var LG = window.LiquidGlass;
  if (!LG) return;

  var MAX_BOOKS = 6, MAX_COVERS = 8;

  var K = { FRAME: 0, WALL: 1, SHELF: 2, BOOK: 3, BLOCK: 4, BOARD: 5, PAGE: 6, TURN: 7, COVER: 8 };

  var SHARED = '#version 300 es\n' +
    'precision highp float; precision highp int;\n' +
    Object.keys(K).map(function (k) { return '#define K_' + k + ' ' + K[k] + '\n'; }).join('') +
    'uniform int uKind, uFace, uBn, uSelf, uCn;\n' +
    'uniform ivec2 uGrid;\n' +
    'uniform vec3 uEye;\n' +
    'uniform vec2 uCanvas, uOrigin;\n' +
    'uniform float uDpr, uBase;\n' +
    'uniform vec4 uA, uB, uC;\n' +

    'uniform vec4 uSa, uSb;\n' +

    'float sheet(float u){ float o = abs(u - uSa.z);' +
    ' float side = u < uSa.z ? uSa.z : uSa.y - uSa.z;' +
    ' float crown = exp(-pow((o - 96.0)/92.0, 2.0))*uSb.z*0.30;' +
    ' float outer = o/side; outer = outer*outer*outer*uSb.z*0.20;' +
    ' return crown - outer - uSb.z*exp(-o/20.0); }\n' +

    'vec2 fold(float u){ float c = uSa.w, s = sqrt(max(0.0, 1.0 - c*c));' +
    ' return u < uSa.z ? vec2(u*c, -u*s) : vec2(u*c, -uSa.z*s + (u - uSa.z)*s); }\n';

  var VS = SHARED +
    'out vec3 vP; out vec3 vN; out vec2 vT; out float vK;\n' +
    'vec4 project(vec3 P){ float w = (uEye.z - P.z)/uEye.z;' +
    ' vec2 q = uEye.xy + (P.xy - uEye.xy)/w;' +
    ' vec2 c = (q + uOrigin)/uCanvas*2.0 - 1.0;' +
    ' return vec4(c.x*w, -c.y*w, -P.z/800.0*w, w); }\n' +
    'void main(){\n' +
    ' int q = gl_VertexID/6, c = gl_VertexID - q*6;\n' +
    ' ivec2 cell = ivec2(q % uGrid.x, q/uGrid.x);\n' +
    ' vec2 k = c == 0 ? vec2(0.0) : (c == 1 || c == 4) ? vec2(1.0, 0.0) : (c == 2 || c == 3) ? vec2(0.0, 1.0) : vec2(1.0);\n' +
    ' vec2 t = (vec2(cell) + k)/vec2(uGrid);\n' +
    ' vec3 P = vec3(0.0), N = vec3(0.0, 0.0, 1.0); vec2 T = t; vK = 0.0;\n' +
    ' if (uKind == K_FRAME || uKind == K_WALL) {\n' +
    '  vP = vec3(t*uCanvas - uOrigin, 0.0); vN = N; vT = t;\n' +
    '  gl_Position = vec4(t.x*2.0 - 1.0, 1.0 - t.y*2.0, 0.0, 1.0); return;\n' +
    ' }\n' +
    ' if (uKind == K_SHELF) {\n' +

    '  if (uFace == 0) { P = vec3(mix(uA.x, uA.y, t.x), uB.x, mix(uA.z, uA.w, t.y)); N = vec3(0.0, -1.0, 0.0); }\n' +
    '  else P = vec3(mix(uA.x, uA.y, t.x), uB.x + t.y*uB.y, uA.w);\n' +
    '  T = vec2(P.x - uA.x, P.y - uB.x);\n' +
    ' } else if (uKind == K_BOOK) {\n' +

    '  float e = 2.0*t.x - 1.0, r = uB.w*(sqrt(max(0.0, 1.0 - e*e*0.92)) - 1.0);\n' +
    '  vec3 L = vec3(0.0);\n' +
    '  if (uFace == 0) { L = vec3(t.x*uA.z, mix(uB.x, uB.y, t.y), r);\n' +
    '    N = normalize(vec3(uB.w*e*0.92/sqrt(max(0.09, 1.0 - e*e*0.92))/(uA.z*0.5), 0.0, 1.0)); T = vec2(L.x, L.y - uB.x); }\n' +
    '  else if (uFace == 1) { L = vec3(t.x*uA.z, uB.x, mix(-uA.w, r, t.y)); N = vec3(0.0, -1.0, 0.0); T = vec2(L.x, -L.z); }\n' +
    '  else { float rr = uB.w*(sqrt(0.08) - 1.0); L = vec3(uFace == 2 ? 0.0 : uA.z, mix(uB.x, uB.y, t.y), mix(rr, -uA.w, t.x));\n' +
    '    N = vec3(uFace == 2 ? -1.0 : 1.0, 0.0, 0.0); T = vec2(-L.z, L.y - uB.x); }\n' +
    '  float ca = cos(uB.z), sa = sin(uB.z), dy = L.y - uB.y;\n' +
    '  P = vec3(uA.x + L.x, uB.y + dy*ca + L.z*sa, uA.y + L.z*ca - dy*sa);\n' +
    '  N = vec3(N.x, N.y*ca + N.z*sa, N.z*ca - N.y*sa);\n' +
    ' } else if (uKind == K_PAGE) {\n' +

    '  float u = mix(uA.x, uA.y, t.x); vec2 f = fold(u);\n' +
    '  P = vec3(uSa.x + f.x, mix(uSb.x, uSb.y, t.y), f.y + sheet(u)); T = vec2(u, P.y);\n' +
    ' } else if (uKind == K_BLOCK) {\n' +

    '  float s = sqrt(max(0.0, 1.0 - uSa.w*uSa.w));\n' +
    '  if (uFace == 0) { float u = mix(uA.x, uA.y, t.x); vec2 f = fold(u);\n' +
    '    float z = mix(min(-uSb.w, sheet(u) - 1.0), sheet(u), t.y); vec2 n = u < uSa.z ? vec2(s, uSa.w) : vec2(-s, uSa.w);\n' +
    '    P = vec3(uSa.x + f.x + n.x*min(0.0, z), uSb.x, f.y + (z < 0.0 ? n.y*z : z)); N = vec3(0.0, -1.0, 0.0); T = vec2(u, z); }\n' +
    '  else { vec2 f = fold(uA.y); float z = sheet(uA.y);\n' +
    '    vec2 n = vec2(-s, uSa.w), a = vec2(uSa.w, s);\n' +
    '    vec2 q0 = f + vec2(0.0, z), q1 = f + a*uA.z - n*uSb.w;\n' +
    '    vec2 qq = mix(q0, q1, t.x); P = vec3(uSa.x + qq.x, mix(uSb.x + 5.0, uSb.y - 6.0, t.y), qq.y);\n' +
    '    N = normalize(vec3(uSb.w, 0.0, uA.z)); T = vec2(t.x*uA.z, P.y); }\n' +
    ' } else if (uKind == K_BOARD) {\n' +

    '  float u = mix(uA.x, uA.y, t.x); vec2 f = fold(u); float s = sqrt(max(0.0, 1.0 - uSa.w*uSa.w));\n' +
    '  vec2 n = u < uSa.z ? vec2(s, uSa.w) : vec2(-s, uSa.w);\n' +
    '  P = vec3(uSa.x + f.x - n.x*uA.w, mix(uSb.x - uA.z, uSb.y + uA.z, t.y), f.y - n.y*uA.w - uSb.z*0.8*exp(-abs(u - uSa.z)/24.0)); T = vec2(u, P.y);\n' +
    ' } else if (uKind == K_TURN) {\n' +

    '  float y = mix(uSb.x, uSb.y, t.y);\n' +
    '  float p = clamp(uA.x*(1.0 + uB.x) - uB.x*(1.0 - t.y), 0.0, 1.0);\n' +
    '  float a = 3.14159265*p; float w = mix(uA.z, uA.w, p), sl = t.x*w;\n' +
    '  float kk = uA.y*1.25*sin(a); float a0 = a - kk*0.5;\n' +
    '  vec2 v = abs(kk) < 0.02 ? vec2(cos(a), sin(a))*sl : w/kk*vec2(sin(a0 + kk*t.x) - sin(a0), cos(a0) - cos(a0 + kk*t.x));\n' +
    '  float g = uSa.z; float uFlat = g + v.x; float lie = smoothstep(0.0, 0.16, p)*smoothstep(0.0, 0.16, 1.0 - p);\n' +
    '  float zl = sheet(clamp(uFlat, 0.0, uSa.y)) + uB.y;\n' +
    '  P = vec3(uSa.x + uFlat, y, mix(zl, max(zl, sheet(g) + v.y*0.66), lie));\n' +
    '  float ta = a0 + kk*t.x; N = normalize(vec3(-sin(ta), 0.0, cos(ta)));\n' +
    '  T = vec2(sl/w, y); vK = lie;\n' +
    ' } else {\n' +

    '  vec2 l; float hh;\n' +
    '  if (uFace == 0) { l = (t - 0.5)*uB.xy; hh = uB.z; T = t; }\n' +
    '  else if (uFace == 1) { l = vec2((t.x - 0.5)*uB.x, -0.5*uB.y); hh = t.y*uB.z; N = vec3(0.0, -1.0, 0.0); T = vec2(t.x*uB.x, hh); }\n' +
    '  else { l = vec2(uFace == 2 ? -0.5*uB.x : 0.5*uB.x, (t.x - 0.5)*uB.y); hh = t.y*uB.z; N = vec3(uFace == 2 ? -1.0 : 1.0, 0.0, 0.0); T = vec2(t.x*uB.y, hh); }\n' +
    '  float c2 = cos(uA.z), s2 = sin(uA.z); vec2 m = uA.xy + mat2(c2, s2, -s2, c2)*l;\n' +
    '  N.xy = mat2(c2, s2, -s2, c2)*N.xy;\n' +
    '  float s = sqrt(max(0.0, 1.0 - uSa.w*uSa.w)); vec2 n = vec2(-s, uSa.w), f = fold(m.x);\n' +
    '  float up = hh + uA.w + sheet(uA.x);\n' +

    '  P = vec3(uSa.x + f.x + n.x*up, m.y + (hh + uA.w)*0.46, f.y + n.y*up); vK = hh/uB.z;\n' +
    ' }\n' +
    ' if (uKind >= K_BLOCK) P.z += uBase;\n' +
    ' vP = P; vN = N; vT = T; gl_Position = project(P);\n' +
    '}';

  var FS = SHARED +
    'in vec3 vP; in vec3 vN; in vec2 vT; in float vK; out vec4 frag;\n' +
    'uniform sampler2D uTex, uTex2; uniform vec2 uTexOn;\n' +
    'uniform vec4 uLight; uniform vec3 uLamp;\n' +
    'uniform vec3 uCol0, uCol1, uGilt, uWall;\n' +
    'uniform vec4 uBa[' + MAX_BOOKS + '], uBb[' + MAX_BOOKS + '];\n' +
    'uniform vec4 uCa[' + MAX_COVERS + ']; uniform vec3 uCb;\n' +
    'uniform vec4 uTurn;\n' +
    'uniform vec4 uLabel;\n' +
    'uniform float uFlat;\n' +
    LG.util.glsl.noise +

    'float through(vec3 ro, vec3 rd, vec3 a, vec3 b){ vec3 i = 1.0/rd, p = (a - ro)*i, q = (b - ro)*i;' +
    ' vec3 mn = min(p, q), mx = max(p, q);' +
    ' return min(min(mx.x, mx.y), mx.z) - max(max(max(mn.x, mn.y), mn.z), 0.0); }\n' +
    'vec3 toLight(vec3 P){ vec3 d = normalize(uLight.xyz - P); return d + vec3(lessThan(abs(d), vec3(1e-3)))*2e-3; }\n' +
    'float shade(vec3 P, vec3 rd){ float s = 1.0;' +
    ' for (int i = 0; i < uBn; i++) { if (i == uSelf) continue;' +
    '  s *= 1.0 - 0.8*uBb[i].w*smoothstep(-6.0, 54.0, through(P, rd, uBa[i].xyz, uBb[i].xyz)); }' +
    ' return s; }\n' +
    'float spot(vec3 P){ float d = (P.x - uLight.x)/uLight.w; return exp(-d*d); }\n' +
    'float box2(vec2 p, vec2 h, float r){ vec2 q = abs(p) - h + r; return min(max(q.x, q.y), 0.0) + length(max(q, 0.0)) - r; }\n' +

    'vec3 warm(float l){ return pow(vec3(clamp(l, 0.0, 1.0)), vec3(0.80, 1.0, 1.26)); }\n' +

    'vec2 erf2(vec2 x){ vec2 g = sign(x), a = abs(x); x = 1.0 + (0.278393 + (0.230389 + 0.078108*(a*a))*a)*a; x *= x; return g - g/(x*x); }\n' +
    'float soft(vec2 p, vec2 h, float s){ vec2 a = erf2((p + h)/(1.4142*s)), b = erf2((p - h)/(1.4142*s)); vec2 q = 0.5*(a - b); return q.x*q.y; }\n' +

    'float coverShade(int i, vec2 at, vec3 rd, float under){ float g = uCa[i].w + uCb.z - under; vec2 off = -rd.xy/max(0.35, rd.z)*g*0.42;' +
    ' vec2 p = at - uCa[i].xy - vec2(0.0, (uCa[i].w - under)*0.46); float c = cos(uCa[i].z), s = sin(uCa[i].z); mat2 m = mat2(c, -s, s, c);' +
    ' return max(0.36*soft(m*(p - off), uCb.xy*0.5 - 1.5, 2.5 + g*0.5), 0.34*soft(m*(p - vec2(0.0, uCb.z*0.5)), uCb.xy*0.5, 1.8)); }\n' +
    'vec2 here(){ return vec2(gl_FragCoord.x, uCanvas.y*uDpr - gl_FragCoord.y)/uDpr - uOrigin; }\n' +
    'vec4 words(sampler2D s, vec2 uvScreen, vec2 uvMesh){\n' +
    ' vec4 a = textureLod(s, uvScreen, 0.0); if (uFlat > 0.999) return a;\n' +
    ' return texture(s, mix(uvMesh, uvScreen, uFlat), -0.6); }\n' +

    'vec3 held(vec3 c){ float m = max(c.r, max(c.g, c.b)); return m > 1.0 ? c/m + (m - 1.0)*0.16 : c; }\n' +
    'vec3 over(vec3 c, vec4 p){ return c*(1.0 - p.a) + p.rgb; }\n' +
    'void main(){\n' +
    ' vec3 N = normalize(vN); vec3 col = vec3(0.0); float a = 1.0;\n' +
    ' float dith = (hash12(gl_FragCoord.xy) - 0.5)/255.0;\n' +
    ' if (uKind == K_FRAME) { frag = texture(uTex, vT); return; }\n' +
    ' if (uKind == K_WALL) {\n' +

    '  vec2 p = vP.xy; vec2 d = (p - vec2(uLight.x, uA.x))/vec2(uLight.w*1.15, uA.y);\n' +
    '  float g = exp(-dot(d, d))*uLamp.z; vec2 e = min(vT, 1.0 - vT)*uCanvas;\n' +
    '  float win = smoothstep(0.0, 170.0, e.x)*smoothstep(0.0, 90.0, e.y);\n' +
    '  float sh = 0.34*exp(-max(0.0, box2(p - vec2(uB.x, uB.y + 10.0), uB.zw, 8.0))/17.0);\n' +
    '  g = g*win; vec3 wl = max(uWall*g*(1.0 - sh) + dith*smoothstep(0.0, 0.03, g), 0.0); frag = vec4(wl, max(sh*smoothstep(0.0, 60.0, min(e.x, e.y)), max(wl.r, max(wl.g, wl.b)))); return;\n' +
    ' }\n' +
    ' vec3 rd = toLight(vP); float sp = spot(vP);\n' +
    ' if (uKind == K_SHELF) {\n' +
    '  float w = fbm(vec2(vP.x*0.012, vP.z*0.35 + vP.y*0.5))*0.10 + 0.95;\n' +
    '  if (uFace == 0) {\n' +
    '   float sh = shade(vP, rd); float ao = 1.0;\n' +
    '   for (int i = 0; i < uBn; i++) { vec2 c = (uBa[i].xz + uBb[i].xz)*0.5, h = (uBb[i].xz - uBa[i].xz)*0.5;' +
    '     ao *= 1.0 - 0.62*uBb[i].w*exp(-max(0.0, box2(vP.xz - c, h, 2.0))/7.0); }\n' +
    '   col = uCol0*w*(uLamp.x*0.8 + uLamp.y*1.3*sp*sh)*ao;\n' +
    '  } else { float l = vT.y/uB.y; col = mix(uCol0*1.12, uCol1, smoothstep(0.0, 1.0, l))*w*(uLamp.x + uLamp.y*0.55*sp);\n' +
    '   col += vec3(1.0, 0.93, 0.8)*0.22*sp*smoothstep(1.6, 0.0, vT.y); }\n' +
    '  float end = min(vT.x, uA.y - uA.x - vT.x); a = smoothstep(0.0, 1.0, end);\n' +
    ' } else if (uKind == K_BOOK) {\n' +
    '  float W = uA.z, H = uB.y - uB.x; vec3 cloth = mix(uCol0, uCol1, uFace == 1 ? 0.0 : clamp(vT.y/H, 0.0, 1.0));\n' +
    '  if (uFace == 0) {\n' +
    '   vec2 q = vT; float ex = min(q.x, W - q.x);\n' +
    '   float weave = (vnoise(vec2(q.x*2.6, q.y*0.42)) + vnoise(vec2(q.x*0.42, q.y*2.6)) - 1.0)*0.055;\n' +
    '   cloth *= 1.0 + weave;\n' +

    '   float groove = exp(-pow((ex - 6.0)/1.7, 2.0)); N = normalize(N + vec3((q.x < W*0.5 ? 1.0 : -1.0)*0.5*sign(ex - 6.0)*groove, 0.0, 0.0));\n' +
    '   float nl = max(dot(N, rd), 0.0), sh = shade(vP + N*0.6, rd);\n' +
    '   float lit = uLamp.x + uLamp.y*nl*sp*sh; lit = uC.y*(lit < 1.0 ? lit : 1.0 + (lit - 1.0)*0.75); col = cloth*lit*mix(vec3(1.0), vec3(1.04, 1.0, 0.93), sp)*(1.0 - 0.20*groove);\n' +

    '   vec3 V = normalize(vec3(uEye.xy, uEye.z) - vP), Hh = normalize(rd + V); float sheen = pow(max(dot(N, Hh), 0.0), 26.0);\n' +
    '   col += cloth*sheen*sp*sh*0.42;\n' +
    '   col = held(col)*(1.0 - 0.34*exp(-ex/2.6)); col *= mix(0.86, 1.0, smoothstep(0.0, 5.0, H - q.y));\n' +
    '   col += vec3(1.0, 0.95, 0.86)*0.10*sp*smoothstep(2.4, 0.0, q.y);\n' +

    '   float by = min(abs(q.y - 13.0), abs(q.y - (H - 13.0))); float foil = smoothstep(1.5, 0.7, by)*smoothstep(9.0, 10.5, ex);\n' +
    '   vec3 fc = uGilt*(0.46 + 1.15*pow(max(dot(N, Hh), 0.0), 9.0)*sp*sh); col = mix(col, fc, foil*0.9);\n' +
    '   vec2 org = uLabel.xy; col = over(col, uTexOn.x*words(uTex, (here() - org)/uLabel.zw, q/vec2(W, H)));\n' +
    '   float ring = smoothstep(1.3, 0.4, abs(abs(box2(q - vec2(W, H)*0.5, vec2(W, H)*0.5 - 5.0, 4.0)) - 0.2) - 0.8); col = mix(col, vec3(0.302, 0.714, 0.675), ring*uC.x);\n' +
    '   a = smoothstep(0.6, -0.6, box2(q - vec2(W, H)*0.5, vec2(W, H)*0.5, 3.0));\n' +
    '  } else if (uFace == 1) {\n' +

    '   float ex = min(vT.x, W - vT.x); float board = 1.0 - smoothstep(3.6, 4.4, ex); board = max(board, 1.0 - smoothstep(5.0, 6.0, vT.y - uB.w*0.2));\n' +
    '   float leaf = vnoise(vec2(vT.x*2.3, 3.0))*0.16 + vnoise(vec2(vT.x*0.7, vT.y*0.06))*0.10;\n' +
    '   vec3 paper = vec3(0.97, 0.94, 0.88)*(0.84 + leaf); float inset = exp(-max(0.0, ex - 4.0)/5.0);\n' +
    '   vec3 c = mix(paper*(1.0 - 0.38*inset), cloth*1.05, board); float sh = shade(vP + vec3(0.0, -0.6, 0.0), rd);\n' +
    '   col = c*(uLamp.x*0.72 + uLamp.y*0.75*sp*sh)*mix(1.0, 0.62, clamp(vT.y/uA.w, 0.0, 1.0));\n' +
    '  } else { float nl = max(dot(N, rd), 0.0); col = cloth*(uLamp.x*0.66 + uLamp.y*nl*sp*shade(vP + N*0.6, rd))*mix(1.0, 0.56, clamp(vT.x/uA.w, 0.0, 1.0)); }\n' +
    ' } else if (uKind == K_BOARD) {\n' +
    '  float g = abs(vT.x - uSa.z); col = held(mix(uCol0, uCol1, clamp((vP.y - uSb.x)/(uSb.y - uSb.x), 0.0, 1.0))*(uLamp.x + 0.06 + uLamp.y*0.45*sp))*(1.0 - 0.3*exp(-g/14.0));\n' +
    '  vec2 c = vec2((uA.x + uA.y)*0.5, (uSb.x + uSb.y)*0.5), h = vec2((uA.y - uA.x)*0.5, (uSb.y - uSb.x)*0.5 + uA.z); a = smoothstep(0.6, -0.6, box2(vT - c, h, 4.0));\n' +
    ' } else if (uKind == K_BLOCK) {\n' +
    '  if (uFace == 0) { float ln = vnoise(vec2(vT.x*0.02, vT.y*1.3)); float g = abs(vT.x - uSa.z);\n' +
    '   col = uCol0*warm((0.78 + 0.20*ln)*(uLamp.x + uLamp.y*0.42*sp)*(1.0 - 0.4*exp(-g/18.0))); }\n' +
    '  else { float ln = 0.5 + 0.5*cos(vT.x/uA.z*6.2832*4.0); col = uCol0*warm((0.80 + 0.14*ln)*(uLamp.x + 0.08 + uLamp.y*0.40*sp)*mix(1.0, 0.92, vT.x/uA.z)); }\n' +
    ' } else if (uKind == K_PAGE || uKind == K_TURN) {\n' +
    '  bool turn = uKind == K_TURN; vec3 nn; float u = vT.x, y = vT.y; vec2 uvM; vec4 ink = vec4(0.0);\n' +
    '  float o = abs(u - uSa.z), ao = 1.0;\n' +
    '  if (!turn) {\n' +
    '   float dz = sheet(u + 0.5) - sheet(u - 0.5), s = sqrt(max(0.0, 1.0 - uSa.w*uSa.w)), ss = u < uSa.z ? -s : s;\n' +
    '   vec2 tx = normalize(vec2(uSa.w, ss + dz)); nn = vec3(-tx.y, 0.0, tx.x);\n' +
    '   ao = 1.0 - 0.40*exp(-o/6.0) - 0.13*exp(-o/34.0);\n' +
    '   uvM = vec2(u/uSa.y, y/uLabel.w); vec2 uvS = (here() - uLabel.xy)/uLabel.zw;\n' +
    '   ink = u < uSa.z ? (uTexOn.x*words(uTex, uvS, uvM)) : (uTexOn.y*words(uTex2, uvS, uvM));\n' +
    '  } else {\n' +

    '   bool face = !gl_FrontFacing; nn = face ? N : -N; float g = uSa.z;\n' +
    '   uvM = face ? vec2((g + vT.x*uA.z)/uSa.y, y/uLabel.w) : vec2((g - vT.x*uA.w)/uSa.y, y/uLabel.w);\n' +
    '   vec2 uvS = (here() - uLabel.xy)/uLabel.zw;\n' +
    '   ink = face ? uTexOn.y*words(uTex2, uvS, uvM) : uTexOn.x*words(uTex, uvS, uvM);\n' +
    '   ao = (1.0 - 0.30*exp(-vT.x*300.0/16.0))*(1.0 - 0.16*vK*smoothstep(0.994, 1.0, vT.x));\n' +
    '  }\n' +
    '  float sh = shade(vP + nn*0.8, rd); float nl = max(dot(nn, rd), 0.0);\n' +
    '  float lit = uLamp.x + uC.x - 0.15*vK + uLamp.y*nl*(0.40 + 0.60*sp)*(0.35 + 0.65*sh); lit = min(1.0, lit);\n' +
    '  if (!turn) for (int i = 0; i < uCn; i++) lit *= 1.0 - coverShade(i, vec2(u, y), rd, 0.0);\n' +

    '  { float d = turn ? vP.x - uSa.x - uSa.z : u - uSa.z; vec2 lf = d > 0.0 ? uTurn.xy : uTurn.zw; float blur = 14.0 + 70.0*lf.y;\n' +
    '   lit *= 1.0 - (0.10 + 0.22*lf.y)*step(0.5, lf.x)*(1.0 - smoothstep(lf.x - blur*0.4, lf.x + blur, abs(d))); }\n' +
    '  float fib = (vnoise(vP.xy*1.3) - 0.5)*0.012; col = uCol0*warm(lit*ao)*(1.0 + fib);\n' +
    '  col *= 1.0 - 0.05*smoothstep(22.0, 0.0, uSb.y - y);\n' +
    '  col = over(col, ink);\n' +
    '  float right = uA.y - u; if (!turn) { a = smoothstep(0.6, -0.6, box2(vec2(u, y) - vec2(uA.y*0.5 - 20.0, (uSb.x + uSb.y)*0.5), vec2(uA.y*0.5 + 20.0, (uSb.y - uSb.x)*0.5), 9.0));\n' +
    '   col *= 1.0 - 0.10*smoothstep(1.4, 0.2, right); }\n' +
    '  else { float wd = mix(uA.z, uA.w, uA.x); a = smoothstep(0.6, -0.6, box2(vec2(vT.x*wd, y) - vec2(wd*0.5 - 20.0, (uSb.x + uSb.y)*0.5), vec2(wd*0.5 + 20.0, (uSb.y - uSb.x)*0.5), 9.0)); }\n' +
    ' } else {\n' +
    '  float nl = max(dot(N, rd), 0.0); float lit = uLamp.x + 0.10 + uLamp.y*(uFace == 0 ? max(rd.z, 0.0) : nl)*(0.45 + 0.55*sp);\n' +
    '  if (uFace == 0) { vec4 p = texture(uTex, vT, -0.7); col = p.rgb*min(1.03, lit);\n' +

    '   float c0 = cos(uA.z), s0 = sin(uA.z); vec2 at = uA.xy + mat2(c0, s0, -s0, c0)*((vT - 0.5)*uB.xy);\n' +
    '   for (int i = uSelf + 1; i < uCn; i++) col *= 1.0 - 1.25*coverShade(i, at, rd, uA.w);\n' +
    '   float hx = vT.x*uB.x; col *= 1.0 - 0.22*exp(-pow((hx - 4.5)/1.1, 2.0)); col += 0.05*exp(-pow((hx - 6.6)/1.0, 2.0));\n' +
    '   vec2 q2 = (vT - 0.5)*uB.xy; a = smoothstep(0.5, -0.5, box2(q2, uB.xy*0.5, 1.6));\n' +
    '  } else { float ln = 0.5 + 0.5*cos(vT.y*6.2832/1.5); vec3 pg = vec3(0.95, 0.92, 0.85)*(0.86 + 0.10*ln); float bd = 1.0 - smoothstep(0.9, 1.3, min(vT.y, uB.z - vT.y));\n' +
    '   col = mix(pg, texture(uTex, vec2(vT.x/uB.x, 0.02)).rgb, bd)*warm(uLamp.x + 0.06 + uLamp.y*0.45*sp); }\n' +
    '  frag = vec4(clamp(col + dith, 0.0, 1.0)*a, a); return;\n' +
    ' }\n' +
    ' frag = vec4(clamp(col + dith, 0.0, 1.0)*a, a);\n' +
    '}';

  var NAMES = ['uKind', 'uFace', 'uBn', 'uSelf', 'uCn', 'uGrid', 'uEye', 'uCanvas', 'uOrigin', 'uDpr', 'uBase',
    'uA', 'uB', 'uC', 'uSa', 'uSb', 'uTex', 'uTex2', 'uTexOn', 'uLight', 'uLamp', 'uCol0', 'uCol1',
    'uGilt', 'uWall', 'uBa', 'uBb', 'uCa', 'uCb', 'uTurn', 'uLabel', 'uFlat'];

  var BLOCK = 32, BOARD = 5, RAKE = 16, BULGE = 9, THICK = 6;
  var COVER_PX = 304;

  LG.book = function (opts) {
    var pieces = opts.spines.concat(opts.spreads, opts.hide || []);
    var covers = [], seats = [], s = null;
    var gl, U, S, H, E, box;

    function coverTexture(img) {
      var c = document.createElement('canvas');
      c.width = COVER_PX; c.height = Math.round(COVER_PX * img.naturalHeight / img.naturalWidth);
      c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
      var t = s.gl.createTexture(), g = s.gl;
      g.bindTexture(g.TEXTURE_2D, t);
      g.pixelStorei(g.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true);
      g.texImage2D(g.TEXTURE_2D, 0, g.RGBA8, g.RGBA, g.UNSIGNED_BYTE, c);
      g.generateMipmap(g.TEXTURE_2D);
      g.texParameteri(g.TEXTURE_2D, g.TEXTURE_MIN_FILTER, g.LINEAR_MIPMAP_LINEAR);
      g.texParameteri(g.TEXTURE_2D, g.TEXTURE_WRAP_S, g.CLAMP_TO_EDGE);
      g.texParameteri(g.TEXTURE_2D, g.TEXTURE_WRAP_T, g.CLAMP_TO_EDGE);
      return t;
    }

    function v4(n, a) { gl.uniform4f(U[n], a[0] || 0, a[1] || 0, a[2] || 0, a[3] || 0); }
    function rgb(n, c) { gl.uniform3f(U[n], c[0] / 255, c[1] / 255, c[2] / 255); }
    function bind(unit, t) { gl.activeTexture(gl.TEXTURE0 + unit); gl.bindTexture(gl.TEXTURE_2D, t); }
    function snap(v, o) { return Math.round((v + o) * s.dpr) / s.dpr - o; }
    function paint(kind, face, gx, gy) {
      gl.uniform1i(U.uKind, kind); gl.uniform1i(U.uFace, face); gl.uniform2i(U.uGrid, gx, gy);
      gl.drawArrays(gl.TRIANGLES, 0, 6 * gx * gy);
    }

    function setUp() {
      var L = S.light, a = [], b = [];
      gl.uniform1i(U.uTex, 0); gl.uniform1i(U.uTex2, 1);
      gl.uniform2f(U.uCanvas, s.W, s.H);
      gl.uniform2f(U.uOrigin, box.x, box.y);
      gl.uniform1f(U.uDpr, s.dpr);
      gl.uniform3f(U.uEye, E[0], E[1], E[2]);
      v4('uLight', [L.x, L.y, L.z, L.reach]);
      gl.uniform3f(U.uLamp, L.ambient, L.key, L.glow);
      rgb('uWall', L.wall);
      gl.uniform1f(U.uFlat, 1);
      gl.uniform1i(U.uCn, 0);
      S.books.forEach(function (k) { a.push(k.x, 0, k.z - S.depth, 0); b.push(k.x + k.w, H, k.z - 2, 1); });
      S.open.slice(0, MAX_BOOKS - S.books.length).forEach(function (o) {
        a.push(o.x, 0, -BLOCK - 8, 0); b.push(o.x + o.w * o.open, H, -6, Math.pow(o.open, 4));
      });
      gl.uniform4fv(U.uBa, a); gl.uniform4fv(U.uBb, b);
      gl.uniform1i(U.uBn, a.length / 4);
      gl.uniform1i(U.uSelf, -1);
    }

    function drawShelf() {
      var x0 = S.shelf.x[0], x1 = S.shelf.x[1];

      gl.disable(gl.DEPTH_TEST);
      bind(0, s.picture(s.frame).t);
      paint(K.FRAME, 0, 1, 1);
      v4('uA', [H * 0.30, H * 0.62]);
      v4('uB', [(x0 + x1) / 2, H / 2 + 4, (x1 - x0) / 2 - 12, H / 2 + 2]);
      paint(K.WALL, 0, 1, 1);
      gl.enable(gl.DEPTH_TEST);
      rgb('uCol0', S.shelf.wood[0]); rgb('uCol1', S.shelf.wood[1]);
      v4('uA', [x0, x1, -S.depth - 70, S.shelf.lip]);
      v4('uB', [H, S.shelf.ledge]);
      paint(K.SHELF, 0, 1, 1);
      paint(K.SHELF, 1, 1, 1);
    }

    function drawClosed(b, i) {
      gl.uniform1i(U.uSelf, i);
      rgb('uCol0', b.color[0]); rgb('uCol1', b.color[1]); rgb('uGilt', b.gilt);
      v4('uA', [b.x, b.z, b.w, S.depth]);
      v4('uB', [0, H, b.tip, Math.min(BULGE, b.w * 0.3)]);
      v4('uC', [b.ring, b.lamp]);
      if (b.bound > 0.98) {
        s.place(opts.spines[i], new DOMMatrix([0.015, 0, 0, 1, box.x + b.x, box.y]));
        return;
      }
      if (E[0] < b.x) paint(K.BOOK, 2, 1, 1);
      if (E[0] > b.x + b.w) paint(K.BOOK, 3, 1, 1);
      paint(K.BOOK, 1, 18, 1);

      var k = E[2] / (E[2] - b.z), mx = E[0] + (b.x + b.w / 2 - E[0]) * k, my = E[1] + (H / 2 - E[1]) * k;
      bind(0, s.picture(opts.spines[i]).t);
      gl.uniform2f(U.uTexOn, b.bound < 0.22 ? 1 : 0, 1);
      v4('uLabel', [snap(mx - b.w / 2, box.x), snap(my - H / 2, box.y), b.w, H]);
      gl.uniform1f(U.uFlat, 1 - Math.min(1, Math.abs(b.tip) / 0.02));
      paint(K.BOOK, 0, 18, 8);
      gl.uniform1f(U.uFlat, 1);

      var hx = E[0] + (b.x - E[0]) * k, hy = E[1] - E[1] * k;
      var seat = [hx, hy, k].map(function (v) { return v.toFixed(2); }).join();
      if (seats[i] === seat) return;
      seats[i] = seat;
      s.place(opts.spines[i], new DOMMatrix([k * b.w / b.labelWidth, 0, 0, k, box.x + hx, box.y + hy]));
    }

    function drawOpen(o, n) {
      if (o.open < 0.004) return;
      var edge = o.w - RAKE - 4, thin = o.covers && covers.length ? o.covers.slice(0, MAX_COVERS) : [];
      var thick = BLOCK * Math.min(1, Math.max(0.02, o.open * 1.25));

      function pages(left, right, flat) {
        bind(0, s.picture(opts.spreads[left]).t); bind(1, s.picture(opts.spreads[right]).t);
        v4('uLabel', [snap(o.x, box.x), snap(0, box.y), o.w, H]);
        gl.uniform1f(U.uFlat, Math.max(0, flat));
      }
      gl.uniform1i(U.uSelf, S.books.length + n);
      gl.uniform2f(U.uTexOn, 1, 1);
      v4('uSa', [o.x, o.w, o.gutter, o.open]);
      v4('uSb', [4, H - 5, o.dip * Math.min(1, o.open * 1.6), thick]);
      gl.uniform1f(U.uBase, o.z);

      rgb('uCol0', o.board[0]); rgb('uCol1', o.board[1]);
      v4('uA', [0, o.w + 9, BOARD, thick + 2]);
      paint(K.BOARD, 0, 24, 1);
      rgb('uCol0', S.paper);
      v4('uA', [0, edge - 7, RAKE, 0]);
      paint(K.BLOCK, 0, 64, 1);
      v4('uA', [0, edge, RAKE, 0]);
      paint(K.BLOCK, 1, 1, 1);

      var air = n === 0 ? (S.turn || []).filter(function (t) { return t.t > 0 && t.t < 1; }) : [];

      function above(height) {
        return air.reduce(function (most, t) {
          var a = Math.PI * t.t, c = Math.cos(a), up = Math.sin(a), at = c < 0 ? 2 : 0;
          var far = Math.abs(c) * (at ? o.gutter : edge - o.gutter) + up * 60;
          if (up > height && far > most[at]) { most[at] = far; most[at + 1] = up; }
          return most;
        }, [0, 0, 0, 0]);
      }
      if (thin.length) {
        gl.uniform1i(U.uCn, thin.length);
        gl.uniform4fv(U.uCa, thin.reduce(function (all, c) { return all.concat([c.u, c.v, c.rot, c.lift]); }, []));
        gl.uniform3f(U.uCb, thin[0].w, thin[0].h, THICK);
      }
      pages(o.left, o.right, 1 - (1 - o.open) / 0.004);
      v4('uTurn', above(0));
      v4('uA', [0, edge]);
      v4('uC', [o.lamp]);
      paint(K.PAGE, 0, 120, 1);

      gl.depthMask(false);
      thin.forEach(function (c, i) {
        gl.uniform1i(U.uSelf, i);
        bind(0, covers[i]);
        v4('uA', [c.u, c.v, c.rot, c.lift]);
        v4('uB', [c.w, c.h, THICK]);
        paint(K.COVER, 1, 1, 1);
        paint(K.COVER, 0, 1, 1);
      });
      gl.depthMask(true);
      gl.uniform1i(U.uCn, 0);

      gl.uniform1i(U.uSelf, S.books.length + n);
      air.forEach(function (t) {
        pages(t.left, t.right, 1 - Math.min(t.t, 1 - t.t) / 0.05);
        v4('uTurn', above(Math.sin(Math.PI * t.t)));
        v4('uA', [t.t, t.bend, edge - o.gutter, o.gutter]);
        v4('uB', [0.10, 0.8 + t.over * 1.6]);
        paint(K.TURN, 0, 48, 12);
      });
    }

    function draw(now) {
      S = opts.scene(now);
      if (!S) return false;

      var shown = S.open.concat(S.turn || []).reduce(function (all, o) {
        return all.concat([opts.spreads[o.left], opts.spreads[o.right]]);
      }, [s.frame].concat(opts.spines));
      if (shown.some(function (el) { return !s.picture(el); })) return false;
      gl = s.gl; U = s.U; H = S.height; E = S.eye;
      box = LG.util.layoutBox(opts.list, s.canvas);
      gl.clearColor(0, 0, 0, 0);
      gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
      gl.enable(gl.BLEND);
      gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
      gl.depthFunc(gl.LEQUAL);
      setUp();
      drawShelf();

      S.books.map(function (b, i) { return i; }).sort(function (a, b) { return S.books[a].z - S.books[b].z; })
        .forEach(function (i) { drawClosed(S.books[i], i); });
      S.open.forEach(drawOpen);
      return true;
    }

    s = LG.surface({
      wrap: opts.root, pad: opts.pad, className: 'lg-book',
      pieces: pieces, fs: FS, vs: VS, uniforms: NAMES,
      context: { depth: true, antialias: true },
      wants: opts.wants, draw: draw, busy: opts.busy, cleanup: opts.cleanup, onDemote: opts.onDemote
    });
    if (s) covers = (opts.covers || []).map(coverTexture);
    return s;
  };
})();
