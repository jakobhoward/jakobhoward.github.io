

(function () {
  'use strict';
  if (window.LiquidGlass) return;

  var MAX_SIDE = 4096;
  var MAX_DPR = 2;
  var WATCHDOG_MS = 3000;
  var MAX_MISSES = 60;
  var LODS = 6;
  var geo = 0;
  var alive = 0;

  function supported() {
    try {
      if (window.matchMedia('(prefers-reduced-transparency: reduce)').matches) return false;
      if (!window.WebGL2RenderingContext) return false;
      if (!('texElementSubImage2D' in WebGL2RenderingContext.prototype)) return false;
      var c = document.createElement('canvas');
      c.setAttribute('content', 'drawable');
      if (c.content !== 'drawable') return false;
      return typeof c.requestPaint === 'function' && 'onpaint' in c &&
        typeof c.getElementImageDefaultSize === 'function';
    } catch (e) { return false; }
  }

  var VS = '#version 300 es\n' +
    'void main(){ vec2 p = vec2(float((gl_VertexID<<1)&2), float(gl_VertexID&2));' +
    ' gl_Position = vec4(p*2.0-1.0, 0.0, 1.0); }';

  function compile(gl, type, src) {
    var s = gl.createShader(type);
    gl.shaderSource(s, src);
    gl.compileShader(s);
    if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s) || 'shader');
    return s;
  }

  function program(gl, fs, vs) {
    var prog = gl.createProgram();
    gl.attachShader(prog, compile(gl, gl.VERTEX_SHADER, vs || VS));
    gl.attachShader(prog, compile(gl, gl.FRAGMENT_SHADER, fs));
    gl.linkProgram(prog);
    if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(prog) || 'link');
    return prog;
  }

  function uploadElement(gl, canvas, el, entry) {
    var s = canvas.getElementImageDefaultSize(el);
    var w = Math.max(1, Math.round(s.width)), h = Math.max(1, Math.round(s.height));
    if (!entry || entry.w !== w || entry.h !== h) {
      if (entry) gl.deleteTexture(entry.t);
      var levels = Math.min(LODS, Math.floor(Math.log2(Math.max(w, h))) + 1);
      var t = gl.createTexture();
      gl.bindTexture(gl.TEXTURE_2D, t);
      gl.texStorage2D(gl.TEXTURE_2D, levels, gl.RGBA8, w, h);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
      entry = { t: t, w: w, h: h, levels: levels, uploads: entry ? entry.uploads : 0 };
    }
    gl.bindTexture(gl.TEXTURE_2D, entry.t);
    gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true);
    gl.texElementSubImage2D(gl.TEXTURE_2D, 0, 0, 0, el, { width: w, height: h });
    gl.generateMipmap(gl.TEXTURE_2D);
    entry.uploads++;
    return entry;
  }

  function animating(el) {
    return !!el && el.getAnimations({ subtree: true }).some(function (a) { return a.playState === 'running'; });
  }

  function easeInOut(x) { return x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2; }

  var BACKGROUND = ['backgroundImage', 'backgroundSize', 'backgroundPosition', 'backgroundRepeat',
    'backgroundColor', 'backgroundOrigin', 'backgroundClip', 'backgroundBlendMode'];

  var MASK = ['webkitMaskImage', 'webkitMaskSize', 'webkitMaskPosition', 'webkitMaskRepeat',
    'webkitMaskOrigin', 'webkitMaskClip', 'webkitMaskComposite',
    'webkitMaskBoxImageSource', 'webkitMaskBoxImageSlice', 'webkitMaskBoxImageWidth',
    'webkitMaskBoxImageOutset', 'webkitMaskBoxImageRepeat',
    'maskImage', 'maskMode', 'maskRepeat', 'maskPosition', 'maskClip', 'maskOrigin',
    'maskSize', 'maskComposite', 'maskType'];
  function copyComputed(dst, src, props, pseudo) {
    var cs = getComputedStyle(src, pseudo || null);
    props.forEach(function (k) {
      var v = cs[k];
      if (v != null && dst.style[k] !== v) dst.style[k] = v;
    });
    return dst;
  }

  function layoutBox(el, canvas) {
    var x = 0, y = 0, n = el, p;
    while (n && n !== canvas) {
      p = n.offsetParent;
      x += n.offsetLeft; y += n.offsetTop;
      if (p === canvas) break;
      if (p && canvas.contains(p)) { x += p.clientLeft; y += p.clientTop; n = p; continue; }
      for (var m = canvas; m && m !== p; m = m.offsetParent) {
        x -= m.offsetLeft; y -= m.offsetTop;
        if (m.offsetParent && m.offsetParent !== p) { x -= m.offsetParent.clientLeft; y -= m.offsetParent.clientTop; }
      }
      x -= canvas.clientLeft; y -= canvas.clientTop;
      break;
    }
    return { x: x, y: y, w: el.offsetWidth, h: el.offsetHeight };
  }

  var glsl = {

    sdBox: 'float sdBox(vec2 p, vec2 c, vec2 h, float r){ vec2 q = abs(p-c)-h+r;' +
      ' return min(max(q.x,q.y),0.0) + length(max(q,0.0)) - r; }\n',

    noise: 'float hash12(vec2 p){ vec3 q = fract(vec3(p.xyx)*0.1031); q += dot(q, q.yzx + 33.33);' +
      ' return fract((q.x + q.y)*q.z); }\n' +
      'float vnoise(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.0 - 2.0*f);' +
      ' return mix(mix(hash12(i), hash12(i + vec2(1.0, 0.0)), f.x),' +
      ' mix(hash12(i + vec2(0.0, 1.0)), hash12(i + vec2(1.0, 1.0)), f.x), f.y); }\n' +
      'float fbm(vec2 p){ float s = 0.0, a = 0.5;' +
      ' for (int i = 0; i < 4; i++){ s += a*vnoise(p); p = p*2.03 + vec2(17.0, 9.0); a *= 0.5; }' +
      ' return s/0.9375; }\n',

    lit: 'vec4 lit(vec4 c, float a){ a = clamp(a, 0.0, 1.0);' +
      ' return vec4(c.rgb + vec3(a)*(1.0 - c.rgb*0.35), max(c.a, a)); }\n'
  };

  var SLOT_COPY = ['float', 'clear', 'verticalAlign', 'order', 'alignSelf', 'justifySelf',
    'gridRowStart', 'gridRowEnd', 'gridColumnStart', 'gridColumnEnd',
    'marginTop', 'marginRight', 'marginBottom', 'marginLeft'];
  var INSETS = ['top', 'right', 'bottom', 'left'];

  var PLACED = /^(margin|inset)(-|$)|^(top|right|bottom|left|width|height|block-size|inline-size|float|position|display|pointer-events|interactivity)$/;

  function after(node) {
    for (var n = node.nextElementSibling; n; n = n.nextElementSibling) {
      var c = getComputedStyle(n);
      if (c.display !== 'none' && c.position !== 'absolute' && c.position !== 'fixed') return n.getBoundingClientRect().top;
    }
    return node.parentElement ? node.parentElement.getBoundingClientRect().bottom : 0;
  }

  function wrapElement(el, canvas, pad) {
    var px = Math.max(0, +(Array.isArray(pad) ? pad[0] : pad) || 0);
    var py = Math.max(0, +(Array.isArray(pad) ? pad[1] : pad) || 0);
    var parent = el.parentNode;
    if (!parent || !el.isConnected) throw new Error('not in the page');
    var cs = getComputedStyle(el);
    var d = cs.display;
    if (d === 'none' || d === 'contents' || d === 'inline' || /^(table-|ruby)/.test(d)) throw new Error('display ' + d);

    var c = {};
    SLOT_COPY.concat(INSETS, ['position', 'zIndex', 'width', 'height', 'boxSizing', 'pointerEvents']).forEach(function (k) { c[k] = cs[k]; });
    var edges = c.boxSizing === 'border-box' ? 0 : 1;
    var num = function (k) { return parseFloat(cs[k]) || 0; };
    var w = num('width') + edges * (num('paddingLeft') + num('paddingRight') + num('borderLeftWidth') + num('borderRightWidth'));
    var h = num('height') + edges * (num('paddingTop') + num('paddingBottom') + num('borderTopWidth') + num('borderBottomWidth'));
    var flow = c.position !== 'absolute' && c.position !== 'fixed';
    var gridded = !!el.parentElement && /flex|grid/.test(getComputedStyle(el.parentElement).display);
    var inline = d.indexOf('inline') === 0;
    var style = el.getAttribute('style'), next = el.nextSibling;
    var r0 = el.getBoundingClientRect(), n0 = flow ? after(el) : 0;
    var was = {};
    for (var p = 0; p < cs.length; p++) was[cs[p]] = cs.getPropertyValue(cs[p]);

    var slot = document.createElement('div');
    slot.setAttribute('data-lg-slot', '');
    var ss = slot.style;
    SLOT_COPY.forEach(function (k) { ss[k] = c[k]; });
    ss.display = inline ? 'inline-block' : 'flow-root';
    ss.position = c.position === 'static' ? 'relative' : c.position;
    if (c.position !== 'static') INSETS.forEach(function (k) { ss[k] = c[k]; });
    if (c.position !== 'static' || gridded) ss.zIndex = c.zIndex;
    ss.boxSizing = 'border-box';
    ss.width = w + 'px';
    ss.height = h + 'px';
    ss.padding = '0';
    ss.border = '0';
    ss.flex = 'none';
    ss.minWidth = ss.minHeight = '0';
    ss.maxWidth = ss.maxHeight = 'none';

    function seat(node, events) {
      var st = node.style;
      st.margin = '0';
      st.width = c.width;
      st.height = c.height;
      st.float = 'none';
      if (inline) st.display = d === 'inline-block' ? 'flow-root' : d.slice(7);
      if (c.position !== 'static') { st.position = 'relative'; INSETS.forEach(function (k) { st[k] = 'auto'; }); }
      st.pointerEvents = events;
    }
    var stand = el.cloneNode(true);
    [stand].concat(Array.prototype.slice.call(stand.querySelectorAll('[id],[name],[autoplay]'))).forEach(function (n) {
      n.removeAttribute('id'); n.removeAttribute('name'); n.removeAttribute('autoplay');
    });
    stand.setAttribute('aria-hidden', 'true');
    stand.inert = true;
    seat(stand, 'none');
    parent.replaceChild(slot, el);
    slot.appendChild(stand);

    var now = getComputedStyle(stand), pins = [];
    for (var name in was) if (!PLACED.test(name) && now.getPropertyValue(name) !== was[name]) pins.push(name);
    function pin(node) { pins.forEach(function (n) { node.style.setProperty(n, was[n]); }); }
    pin(stand);

    var inner = stand.offsetTop;
    if (Math.abs(inner) >= 1) stand.style.marginTop = -inner + 'px'; else inner = 0;
    if (flow) {
      for (var i = 0; i < 3; i++) {
        var r1 = stand.getBoundingClientRect(), sb = slot.getBoundingClientRect();
        var k = w > 0 && sb.width > 0 ? sb.width / w : 1;
        var dy = (r0.top - r1.top) / k, dx = (r0.left - r1.left) / k;
        if (Math.abs(dy) > 0.1) ss.marginTop = (parseFloat(ss.marginTop) || 0) + dy + 'px';
        if (Math.abs(dx) > 0.1) ss.marginLeft = (parseFloat(ss.marginLeft) || 0) + dx + 'px';
        var dn = (n0 - after(slot)) / k;
        if (Math.abs(dn) > 0.1) ss.marginBottom = (parseFloat(ss.marginBottom) || 0) + dn + 'px';
        if (Math.abs(dy) <= 0.1 && Math.abs(dx) <= 0.1 && Math.abs(dn) <= 0.1) break;
      }
    }

    var sr = slot.getBoundingClientRect();
    var unscaled = w <= 0 || Math.abs(sr.width - w) < 0.01;
    var fx = unscaled ? (((sr.left + window.scrollX - px) % 1) + 1) % 1 : 0;
    var fy = unscaled ? (((sr.top + window.scrollY - py) % 1) + 1) % 1 : 0;
    var cw = Math.ceil(w + 2 * px + fx - 0.001), chh = Math.ceil(h + 2 * py + fy - 0.001);
    var cv = canvas.style;
    cv.position = 'absolute';
    cv.left = -(px + fx) + 'px';
    cv.top = -(py + fy) + 'px';
    cv.width = cw + 'px';
    cv.height = chh + 'px';
    cv.margin = '0';
    cv.maxWidth = cv.maxHeight = 'none';
    cv.display = 'block';
    cv.pointerEvents = 'none';
    slot.appendChild(canvas);
    var frame = document.createElement('div');
    frame.style.cssText = 'display:flow-root;box-sizing:border-box;margin:0;pointer-events:none;' +
      'width:' + cw + 'px;height:' + chh + 'px;padding:' + (py + fy) + 'px 0 0 ' + (px + fx) + 'px;';
    seat(el, c.pointerEvents);
    pin(el);
    if (inner) el.style.marginTop = -inner + 'px';
    frame.appendChild(el);

    return {
      slot: slot,
      frame: frame,
      reveal: function () { if (stand.parentNode) stand.parentNode.removeChild(stand); },
      restore: function () {
        if (stand.parentNode) stand.parentNode.removeChild(stand);

        el.getAttribute('style');
        if (style == null) el.removeAttribute('style'); else el.setAttribute('style', style);
        if (slot.parentNode) slot.parentNode.replaceChild(el, slot);
        else parent.insertBefore(el, next && next.parentNode === parent ? next : null);
      }
    };
  }

  function surface(opts) {
    if (alive >= util.budget) {
      if (window.console && console.info) console.info('[liquid-glass] back to CSS: budget');
      if (opts.cleanup) opts.cleanup();
      if (opts.onDemote) opts.onDemote('budget');
      return null;
    }
    var canvas = document.createElement('canvas');
    canvas.setAttribute('content', 'drawable');
    if (opts.decorative) canvas.setAttribute('aria-hidden', 'true');
    canvas.className = opts.className || '';
    var wrapped = null;
    if (opts.wrap) {
      try { wrapped = wrapElement(opts.wrap, canvas, opts.pad); } catch (e) {
        if (window.console && console.info) console.info('[liquid-glass] back to CSS: wrap: ' + e.message);
        if (opts.cleanup) opts.cleanup();
        if (opts.onDemote) opts.onDemote('wrap: ' + e.message);
        return null;
      }
    }

    var children = (wrapped ? [wrapped.frame] : []).concat(opts.children || []);
    var pieces = (opts.pieces || []).slice();
    var all = children.concat(pieces);
    var wants = opts.wants || function () { return true; };
    var paintDraws = opts.drawOnPaint !== false;

    var homes = children.map(function (el) { return { el: el, parent: el.parentNode, next: el.nextSibling }; });

    if (!wrapped) {
      var host = opts.before ? opts.before.parentNode : opts.parent;
      host.insertBefore(canvas, opts.before || null);
    }
    children.forEach(function (el) {
      el.setAttribute('drawable', '');
      canvas.appendChild(el);
    });
    pieces.forEach(function (el) { el.setAttribute('drawable', ''); });
    alive++;

    var s = { canvas: canvas, gl: null, program: null, U: {}, W: 1, H: 1, dpr: 1, visible: false, dead: false };
    if (wrapped) { s.slot = wrapped.slot; s.frame = wrapped.frame; }
    var tex = new Map(), stale = new Set(), undo = [];
    var drew = false, watchdog = 0, raf = 0, geoRaf = 0, misses = 0, io = null, ro = null, gl = null;

    var seats = pieces.concat(wrapped ? [wrapped.frame] : []), seated = new Map(), owned = new Set();

    function teardown() {
      s.dead = true;
      alive--;
      cancelAnimationFrame(raf);
      cancelAnimationFrame(geoRaf);
      clearTimeout(watchdog);
      if (io) io.disconnect();
      if (ro) ro.disconnect();
      undo.forEach(function (f) { f(); });
      canvas.onpaint = null;
      pieces.forEach(function (el) { el.removeAttribute('drawable'); });
      homes.forEach(function (h) {
        h.el.removeAttribute('drawable');
        if (!h.parent) return;
        if (h.next && h.next.parentNode === h.parent) h.parent.insertBefore(h.el, h.next);
        else h.parent.appendChild(h.el);
      });
      if (wrapped) wrapped.restore();
      if (canvas.parentNode) canvas.parentNode.removeChild(canvas);

      var lose = gl && gl.getExtension('WEBGL_lose_context');
      if (lose) lose.loseContext();
      if (opts.cleanup) opts.cleanup();
    }
    s.destroy = function () { if (!s.dead) teardown(); };
    s.demote = function (why) {
      if (s.dead) return;
      teardown();
      if (window.console && console.info) console.info('[liquid-glass] back to CSS:', why);
      if (opts.onDemote) opts.onDemote(why);
    };

    var attrs = { alpha: true, premultipliedAlpha: true, antialias: false, depth: false, stencil: false, preserveDrawingBuffer: true };
    for (var k in opts.context || {}) attrs[k] = opts.context[k];
    gl = canvas.getContext('webgl2', attrs);
    if (!gl) { s.demote('no WebGL2'); return null; }
    canvas.addEventListener('webglcontextlost', function (e) {
      if (s.dead) return;
      e.preventDefault();
      s.demote('context lost');
    });
    try { s.program = program(gl, opts.fs, opts.vs); } catch (e) { s.demote('shader: ' + e.message); return null; }
    s.gl = gl;
    (opts.uniforms || []).forEach(function (n) { s.U[n] = gl.getUniformLocation(s.program, n); });
    gl.useProgram(s.program);
    gl.bindVertexArray(gl.createVertexArray());

    s.picture = function (el) { return tex.get(el) || null; };
    s.retake = function (el) {
      var e = tex.get(el);
      if (e) { gl.deleteTexture(e.t); tex.delete(el); }
      stale.add(el);
    };

    function frame(now) {
      gl.viewport(0, 0, canvas.width, canvas.height);
      if (!opts.draw(now, s) || drew) return;
      var why = opts.ready && opts.ready(s);
      if (why) { s.demote(why); return; }
      drew = true;
      clearTimeout(watchdog);
      if (wrapped) wrapped.reveal();
      if (opts.onLive) opts.onLive(s);
    }
    function moving() {
      return all.some(function (el) { return wants(el) && animating(el); });
    }
    function tick() {
      raf = 0;
      if (s.dead || !s.visible) return;
      var now = performance.now();
      frame(now);
      if (!s.dead && opts.busy && opts.busy(now, s)) raf = requestAnimationFrame(tick);
    }
    s.kick = function () { if (!raf && !s.dead && s.visible) raf = requestAnimationFrame(tick); };
    s.paint = function () { if (!s.dead) canvas.requestPaint(); };

    function seatAll() {
      for (var i = 0; i < seats.length; i++) {
        var el = seats[i];
        if (owned.has(el)) continue;
        var b = layoutBox(el, canvas), at = b.x + ',' + b.y;
        if (seated.get(el) === at) continue;
        seated.set(el, at);
        place(el, new DOMMatrix([1, 0, 0, 1, b.x, b.y]));
      }
    }

    canvas.onpaint = function (e) {
      if (s.dead) return;
      if (seats.length) seatAll();
      var changed = e && e.changedElements, retry = false;
      for (var i = 0; i < all.length; i++) {
        var el = all[i];
        if (!wants(el)) continue;
        if (stale.has(el) || !tex.has(el) || !changed || changed.indexOf(el) !== -1 || animating(el)) {
          try { tex.set(el, uploadElement(gl, canvas, el, tex.get(el))); stale.delete(el); misses = 0; }
          catch (err) {

            if (++misses > MAX_MISSES) { s.demote('upload: ' + err.message); return; }
            stale.add(el);
            retry = true;
          }
        }
      }
      if (paintDraws && (drew || !wrapped)) frame(performance.now());
      else s.kick();
      if (!s.dead && (retry || moving())) canvas.requestPaint();
    };

    function resize(pw, ph) {
      var W = Math.max(1, canvas.clientWidth), H = Math.max(1, canvas.clientHeight);
      var want = Math.min(MAX_DPR, window.devicePixelRatio || 1);
      pw = Math.round(Math.min(Math.max(pw || 0, W * want), W * MAX_DPR));
      ph = Math.round(Math.min(Math.max(ph || 0, H * want), H * MAX_DPR));
      var cap = Math.min(1, MAX_SIDE / Math.max(pw, ph));
      canvas.width = Math.max(1, Math.round(pw * cap));
      canvas.height = Math.max(1, Math.round(ph * cap));
      s.W = W; s.H = H; s.dpr = canvas.width / W;
      all.forEach(function (el) { stale.add(el); });
      if (opts.resized) opts.resized(s);
    }
    ro = new ResizeObserver(function (es) {
      if (s.dead) return;
      es.forEach(function (e) {
        if (e.target !== canvas) return;
        var b = e.devicePixelContentBoxSize && e.devicePixelContentBoxSize[0];
        resize(b && b.inlineSize, b && b.blockSize);
        canvas.requestPaint();
      });
      s.kick();
    });
    ro.observe(canvas);
    s.observe = function (el) { if (el && !s.dead) ro.observe(el); };

    io = new IntersectionObserver(function (es) {
      s.visible = es[es.length - 1].isIntersecting;
      if (s.dead || !s.visible) return;
      canvas.requestPaint();
      s.kick();
      if (!drew && !watchdog) watchdog = setTimeout(function () { if (!drew) s.demote('no frame'); }, WATCHDOG_MS);
    });
    io.observe(canvas);

    function place(el, m) {
      try { canvas.updateElementGeometry(el, { canvasTransform: m || new DOMMatrix() }); } catch (e) { return; }
      if (!geoRaf) geoRaf = requestAnimationFrame(function () {
        geoRaf = 0;
        document.documentElement.setAttribute('data-lg-geometry', String(++geo));
      });
    }
    s.place = function (el, m) {
      if (seats.indexOf(el) !== -1) {
        if (m) owned.add(el);
        else { owned.delete(el); seated.delete(el); seatAll(); return; }
      }
      place(el, m);
    };

    s.listen = function (target, type, fn, o) {
      target.addEventListener(type, fn, o);
      undo.push(function () { target.removeEventListener(type, fn, o); });
    };
    s.every = function (ms, fn) {
      var id = setInterval(fn, ms);
      undo.push(function () { clearInterval(id); });
    };

    resize();
    canvas.requestPaint();
    return s;
  }

  var util = {
    program: program, uploadElement: uploadElement, animating: animating, easeInOut: easeInOut, VS: VS,
    layoutBox: layoutBox, copyComputed: copyComputed, BACKGROUND: BACKGROUND, MASK: MASK, glsl: glsl,
    budget: 6
  };

  window.LiquidGlass = {
    supported: supported,
    surface: surface,
    util: util
  };
})();
