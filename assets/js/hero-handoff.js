

(function(root) {
  'use strict';

  var FRAME_EASE = 1.6;

  var CARD_SCRIM_FROM = 0.45;

  var SCRIM_OUT_VH = 0.45;

  var FOOT_IN = 0.4;

  var FOOT_TAIL_PX = 16;

  var LAND_MARGIN_PX = 16;

  function clamp(v, lo, hi) { return v < lo ? lo : v > hi ? hi : v; }
  function lerp(a, b, t) { return a + (b - a) * t; }
  function smooth(t) { return t * t * (3 - 2 * t); }

  function axisOffset(token, spare) {
    var m = /^(-?[\d.]+)(px|%)$/.exec(token || '');
    if (!m) return null;
    return m[2] === 'px' ? parseFloat(m[1]) : spare * parseFloat(m[1]) / 100;
  }

  function coverRect(boxW, boxH, natW, natH, pos) {
    if (!(boxW > 0 && boxH > 0 && natW > 0 && natH > 0)) return null;
    var k = Math.max(boxW / natW, boxH / natH);
    var w = natW * k, h = natH * k;
    var parts = String(pos || '50% 50%').trim().split(/\s+/);
    var x = axisOffset(parts[0], boxW - w);
    var y = axisOffset(parts[1] || '50%', boxH - h);
    if (x === null || y === null) return null;
    return { x: x, y: y, w: w, h: h };
  }

  function footFade(mask, ground) {
    if (!/^linear-gradient\(/.test(mask || '') || /[*\/]|deg|to (top|left|right)/.test(mask)) return null;
    var stops = [], re = /(rgba?\([^)]*\)|transparent|black)\s*(?:(?:calc\()?(-?[\d.]+)%\)?)?/g, m;
    while ((m = re.exec(mask))) {
      var parts = m[1].match(/[\d.]+/g) || [];
      var alpha = m[1] === 'transparent' ? 0 : parts.length > 3 ? parseFloat(parts[3]) : 1;
      stops.push({ a: alpha, at: m[2] === undefined ? null : parseFloat(m[2]) / 100 });
    }
    if (stops.length < 2 || stops[0].a !== 1 || stops[0].at === null) return null;
    if (stops[stops.length - 1].at === null) stops[stops.length - 1].at = 1;
    if (stops.some(function(s) { return s.at === null; })) return null;
    var from = stops[0].at, span = 1 - from;
    if (!(span > 0)) return null;
    return {
      from: from,
      css: 'linear-gradient(to bottom, ' + stops.map(function(s) {
        return 'color-mix(in srgb, ' + ground + ' ' + ((1 - s.a) * 100).toFixed(1) + '%, transparent) ' +
          'calc((100% - ' + FOOT_TAIL_PX + 'px) * ' + ((s.at - from) / span).toFixed(4) + ')';
      }).join(', ') + ')'
    };
  }

  function lerpRect(a, b, t) {
    return { x: lerp(a.x, b.x, t), y: lerp(a.y, b.y, t), w: lerp(a.w, b.w, t), h: lerp(a.h, b.h, t) };
  }

  function landTop(vh, chrome, cardH) {
    return Math.round(chrome + Math.max(LAND_MARGIN_PX, (vh - chrome - cardH) / 2));
  }

  function fitsBand(vh, chrome, cardH) {
    return cardH <= vh - chrome - 2 * LAND_MARGIN_PX;
  }

  function progress(cardTop, vh, land) {
    var p = clamp((vh - cardTop) / Math.max(vh - land, 1), 0, 1);
    return {
      p: p,
      frame: 1 - Math.pow(1 - p, FRAME_EASE),

      landed: cardTop <= land + 0.5,
      cardScrim: smooth(clamp((p - CARD_SCRIM_FROM) / (1 - CARD_SCRIM_FROM), 0, 1))
    };
  }

  var geometry = {
    CARD_SCRIM_FROM: CARD_SCRIM_FROM, FRAME_EASE: FRAME_EASE, coverRect: coverRect, lerpRect: lerpRect, landTop: landTop,
    footFade: footFade, fitsBand: fitsBand, progress: progress
  };

  if (typeof module !== 'undefined' && module.exports) { module.exports = geometry; return; }

  function init() {
    var WS = root.WalkthroughShared;
    var hero = document.querySelector('.hero-scrolly[data-hero-handoff]');
    if (!WS || !hero || !document.documentElement.classList.contains('js-motion')) return;
    var scene = hero.querySelector('.scrolly-scene[data-scene="1"]');
    var card = document.querySelector('.pl-light-panel');
    var est = !card && document.querySelector('.plsb-stage .plsb-canvas--establish');
    if (est) card = est.closest('.plsb-panel');
    var stage = est && card ? card.closest('.plsb-stage') : null;
    var canvas = card && card.querySelector('.plsb-canvas');
    var still = canvas && canvas.querySelector('img.plsb-canvas-media');
    if (!scene || !still) return;

    var host = card.parentElement;
    function setPin() {
      if (stage) return;
      var vh = WS.stableViewportH(), chrome = WS.chromeOffset(), h = canvas.offsetHeight;
      var pin = fitsBand(vh, chrome, h);
      host.classList.toggle('is-handoff-pin', pin);

      if (pin) host.style.setProperty('--handoff-land', (landTop(vh, chrome, h) - card.clientTop) + 'px');
      else host.style.removeProperty('--handoff-land');
    }
    setPin();

    still.loading = 'eager';

    var cardScrimSrc = canvas.querySelector('.plsb-canvas-scrim');

    var overlaySrc = hero.querySelector('.hero-metrics-floor') && scene.querySelector('.scrolly-overlay');
    var layer = null, img = null, scrim = null, cardScrim = null, darken = null, foot = null, fade = null;
    var sceneRect = null, cardRect = null, land = 0, radius = 0, armed = false, frameE = 0;

    function paintDarken() {
      if (darken) darken.style.opacity = ((parseFloat(overlaySrc.style.opacity) || 0) * (1 - frameE)).toFixed(3);
    }
    if (overlaySrc && root.MutationObserver) {
      new MutationObserver(paintDarken).observe(overlaySrc, { attributes: true, attributeFilter: ['style'] });
    }

    function build() {
      layer = document.createElement('div');
      layer.className = 'hero-handoff';
      layer.setAttribute('aria-hidden', 'true');
      img = document.createElement('img');
      img.className = 'hero-handoff-img';
      img.alt = '';
      img.decoding = 'sync';
      img.src = still.currentSrc || still.src;
      scrim = document.createElement('div');
      scrim.className = 'hero-handoff-scrim';

      cardScrim = document.createElement('div');
      cardScrim.className = 'hero-handoff-card-scrim';
      foot = document.createElement('div');
      foot.className = 'hero-handoff-foot';
      layer.appendChild(img);
      layer.appendChild(foot);
      if (overlaySrc) {
        darken = document.createElement('div');
        darken.className = 'hero-handoff-darken';
        layer.appendChild(darken);
      }
      layer.appendChild(cardScrim);
      layer.appendChild(scrim);
      hero.insertBefore(layer, hero.firstChild);
    }

    function measure() {

      card.classList.remove('is-handoff-stack');
      var cs = getComputedStyle(still);
      var mask = cs.maskImage || cs.webkitMaskImage || 'none';
      fade = mask === 'none' ? null : footFade(mask, getComputedStyle(canvas).backgroundColor);
      var plain = cs.objectFit === 'cover' && cs.transform === 'none' && (mask === 'none' || !!fade);
      var nw = still.naturalWidth, nh = still.naturalHeight;
      var vh = WS.stableViewportH();
      sceneRect = coverRect(scene.offsetWidth, scene.offsetHeight, nw, nh, '50% 50%');
      cardRect = plain ? coverRect(still.offsetWidth, still.offsetHeight, nw, nh, cs.objectPosition) : null;
      if (!sceneRect || !cardRect) return disarm();

      cardRect.x += still.offsetLeft;
      cardRect.y += still.offsetTop;
      if (!layer) build();
      if (img.src !== (still.currentSrc || still.src)) img.src = still.currentSrc || still.src;
      img.style.width = sceneRect.w + 'px';
      img.style.height = sceneRect.h + 'px';
      layer.style.backgroundColor = getComputedStyle(canvas).backgroundColor;
      foot.style.display = fade ? '' : 'none';
      if (fade) {
        foot.style.width = sceneRect.w + 'px';
        foot.style.height = (sceneRect.h * (1 - fade.from) + FOOT_TAIL_PX) + 'px';
        foot.style.backgroundImage = fade.css;
      }
      if (darken) darken.style.backgroundColor = getComputedStyle(overlaySrc).backgroundColor;
      cardScrim.style.width = canvas.offsetWidth + 'px';
      cardScrim.style.height = canvas.offsetHeight + 'px';
      var scrimCs = cardScrimSrc && getComputedStyle(cardScrimSrc);
      cardScrim.style.backgroundImage = scrimCs && scrimCs.display !== 'none' ? scrimCs.backgroundImage : 'none';
      radius = parseFloat(getComputedStyle(card).borderTopLeftRadius) ||
        parseFloat(getComputedStyle(canvas).borderTopLeftRadius) || 0;
      land = stage ? deckLand(vh) : landTop(vh, WS.chromeOffset(), canvas.offsetHeight);
      setPin();
      if (!armed) {
        armed = true;
        hero.classList.add('is-handoff');
        card.classList.add('is-handoff');
        if (stage) stage.classList.add('is-handoff-deck');
      }
      card.classList.toggle('is-handoff-stack', !!fade);
    }

    function deckLand(vh) {
      var cs = getComputedStyle(stage);
      var top = parseFloat(cs.top);
      if (cs.position !== 'sticky' || isNaN(top)) return landTop(vh, WS.chromeOffset(), canvas.offsetHeight);
      return Math.round(top + canvas.getBoundingClientRect().top - stage.getBoundingClientRect().top);
    }

    var waiting = null;
    function setWait(on) {
      if (!stage || on === waiting) return;
      waiting = on;
      stage.classList.toggle('is-handoff-wait', on);
      stage.dispatchEvent(new CustomEvent('plsb:handoff'));
    }

    function disarm() {
      if (!armed) return;
      armed = false;
      hero.classList.remove('is-handoff');
      card.classList.remove('is-handoff', 'is-handoff-stack', 'is-landed');
      if (stage) stage.classList.remove('is-handoff-deck');
      setWait(false);
      host.classList.remove('is-handoff-pin');
      host.style.removeProperty('--handoff-land');
      card.style.removeProperty('--handoff-card');
    }

    function update() {
      if (!armed) return;
      var vh = WS.stableViewportH();
      var vw = layer.offsetWidth;
      var heroTop = hero.getBoundingClientRect().top;

      var y0 = Math.max(heroTop, 0);
      var c = canvas.getBoundingClientRect();
      var t = progress(c.top, vh, land);

      card.classList.toggle('is-landed', t.landed);
      setWait(!t.landed);
      card.style.setProperty('--handoff-card', t.landed ? '1' : '0');
      layer.style.visibility = t.landed ? 'hidden' : '';
      if (t.landed) return;

      var e = frameE = t.frame;

      var frame = lerpRect({ x: 0, y: y0, w: vw, h: vh }, { x: c.left, y: land, w: c.width, h: c.height }, e);
      if (fade) frame.h = Math.min(c.bottom, vh) - frame.y;
      var at = lerpRect(
        { x: sceneRect.x, y: sceneRect.y + y0, w: sceneRect.w, h: sceneRect.h },
        { x: cardRect.x + c.left, y: cardRect.y + land, w: cardRect.w, h: cardRect.h }, e);
      layer.style.clipPath = 'inset(' + frame.y.toFixed(2) + 'px ' + (vw - frame.x - frame.w).toFixed(2) + 'px ' +
        (vh - frame.y - frame.h).toFixed(2) + 'px ' + frame.x.toFixed(2) + 'px round ' + (radius * e).toFixed(2) + 'px)';
      img.style.transform = 'translate(' + at.x.toFixed(2) + 'px,' + at.y.toFixed(2) + 'px) scale(' +
        (at.w / sceneRect.w).toFixed(5) + ')';
      if (fade) {

        var k = at.w / sceneRect.w, grow = smooth(clamp(e / FOOT_IN, 0, 1));
        foot.style.transform = 'translate(' + at.x.toFixed(2) + 'px,' +
          (at.y + at.h * (1 - (1 - fade.from) * grow)).toFixed(2) + 'px) scale(' + k.toFixed(5) + ',' + (k * grow).toFixed(5) + ')';
      }
      cardScrim.style.transform = 'translate(' + frame.x.toFixed(2) + 'px,' + frame.y.toFixed(2) + 'px) scale(' +
        (frame.w / c.width).toFixed(5) + ',' + (frame.h / c.height).toFixed(5) + ')';
      cardScrim.style.opacity = t.cardScrim.toFixed(3);
      paintDarken();

      scrim.style.opacity = (overlaySrc ? 1 - e : 1 - clamp(-heroTop / (vh * SCRIM_OUT_VH), 0, 1)).toFixed(3);
    }

    var schedule = WS.rafThrottle(update);
    function remeasure() { measure(); schedule(); }

    function start() {
      measure();
      update();
      root.addEventListener('scroll', schedule, { passive: true });
      root.addEventListener('load', remeasure);
      if (root.ResizeObserver) new ResizeObserver(WS.debounce(remeasure, 100)).observe(canvas);
      WS.viewport.onChange(remeasure);
    }

    if (still.complete && still.naturalWidth) start();
    else still.addEventListener('load', start, { once: true });
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})(typeof window !== 'undefined' ? window : this);
