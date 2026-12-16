

(function () {
  'use strict';

  var WS = window.WalkthroughShared;

  function roundRect(l, t, r, b, rx, ry) {
    rx = Math.max(0, Math.min(rx, (r - l) / 2));
    ry = Math.max(0, Math.min(ry, (b - t) / 2));
    var arc = ' A' + rx + ',' + ry + ' 0 0 1 ';
    return 'M' + (l + rx) + ',' + t + ' H' + (r - rx) + arc + r + ',' + (t + ry) +
      ' V' + (b - ry) + arc + (r - rx) + ',' + b +
      ' H' + (l + rx) + arc + l + ',' + (b - ry) +
      ' V' + (t + ry) + arc + (l + rx) + ',' + t + ' Z';
  }

  var LIT_TARGETS = '[data-callout], [data-focus], .wt-underline';

  var LIVE_STATE = '.igg-carousel, .igg-carousel-strip > *, .igg-carousel-state img, .wt-ba, .wt-ba--plate + *, .wt-ba-grip';

  var HOOKS = /^data-(focus|callout|anchor|stop|ba-|carousel|wt-|video)/;

  function mirror(from, to, name) {
    var v = from.getAttribute(name);
    if (to.getAttribute(name) === v) return;
    if (v === null) to.removeAttribute(name); else to.setAttribute(name, v);
  }

  function scrub(root) {
    var all = [root].concat(Array.prototype.slice.call(root.querySelectorAll('*')));
    for (var n = 0; n < all.length; n++) {
      var el = all[n];
      el.removeAttribute('id');
      for (var a = el.attributes.length - 1; a >= 0; a--) {
        var name = el.attributes[a].name;
        if (name === 'data-callout') el.setAttribute(name, '');
        else if (HOOKS.test(name)) el.removeAttribute(name);
      }
      if (el.tagName === 'IMG') el.loading = 'eager';
      if (el.tagName === 'VIDEO') { el.removeAttribute('autoplay'); el.preload = 'none'; }
    }
  }

  function create(screen, page) {
    var wrap = document.createElement('div');
    wrap.className = 'wt-lens';
    wrap.setAttribute('aria-hidden', 'true');
    wrap.inert = true;
    var copy = page.cloneNode(true);
    var lit = [], state = [];

    var origs = page.querySelectorAll(LIT_TARGETS), copies = copy.querySelectorAll(LIT_TARGETS);
    for (var i = 0; i < origs.length && i < copies.length; i++) lit.push(origs[i], copies[i]);
    var live = page.querySelectorAll(LIVE_STATE), liveCopies = copy.querySelectorAll(LIVE_STATE);
    for (var s = 0; s < live.length && s < liveCopies.length; s++) state.push(live[s], liveCopies[s]);
    var vids = page.querySelectorAll('video'), vidCopies = copy.querySelectorAll('video');
    var plays = [];
    for (var p = 0; p < vids.length && p < vidCopies.length; p++) plays.push(vids[p], vidCopies[p]);
    scrub(copy);
    wrap.appendChild(copy);
    screen.appendChild(wrap);

    function mirrorState() {
      for (var m = 0; m < state.length; m += 2) {
        mirror(state[m], state[m + 1], 'class');
        mirror(state[m], state[m + 1], 'style');
      }
    }

    var watch = null;
    if (state.length && window.MutationObserver) {
      watch = new MutationObserver(mirrorState);
      for (var w = 0; w < state.length; w += 2) {
        watch.observe(state[w], { attributes: true, attributeFilter: ['class', 'style'] });
      }
    }

    function mirrorPlay(v, c) {
      if (v.paused) { if (!c.paused) c.pause(); return; }
      if (!c.paused) return;
      c.muted = true;
      c.preload = 'auto';
      c.currentTime = v.currentTime;
      WS.playQuietly(c);
    }
    function mirrorPlays() {
      for (var k = 0; k < plays.length; k += 2) mirrorPlay(plays[k], plays[k + 1]);
    }

    for (var e = 0; e < plays.length; e += 2) {
      plays[e].addEventListener('play', mirrorPlays);
      plays[e].addEventListener('pause', mirrorPlays);
    }
    mirrorPlays();

    function sync() {
      for (var j = 0; j < lit.length; j += 2) {
        var on = lit[j].classList.contains('wt-callout-lit');
        if (lit[j + 1].classList.contains('wt-callout-lit') !== on) lit[j + 1].classList.toggle('wt-callout-lit', on);
      }
      mirrorState();
      mirrorPlays();
    }

    function destroy() {
      if (watch) watch.disconnect();
      watch = null;
      for (var d = 0; d < plays.length; d += 2) {
        plays[d].removeEventListener('play', mirrorPlays);
        plays[d].removeEventListener('pause', mirrorPlays);
        plays[d + 1].pause();
      }
      if (wrap.parentNode) wrap.parentNode.removeChild(wrap);
    }

    return { wrap: wrap, copy: copy, sync: sync, destroy: destroy };
  }

  window.LensCopy = { create: create, roundRect: roundRect };
})();
