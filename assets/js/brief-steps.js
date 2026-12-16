

(function () {
  'use strict';

  if (!document.documentElement.classList.contains('js-motion')) return;

  function sum(list) { return list.reduce(function (a, b) { return a + b; }, 0); }

  function start(brief) {
    var run = brief.querySelector('.brief-run');
    var stage = brief.querySelector('.brief-stage');
    var facts = Array.prototype.slice.call(brief.querySelectorAll('.brief-fact'));
    if (!run || !stage || facts.length < 2) return;
    var n = facts.length;
    var fold = brief.classList.contains('brief--fold');

    var states = fold ? n + 1 : n;
    var LEAD = 0.6;
    var IN_VIEW = 0.9;
    var section = brief.closest('section');
    var after = section && section.nextElementSibling;
    var cue = after && (after.querySelector('.chl-heading') || after);
    var live = false, at = null, top = 0, travel = 0, queued = false;
    var marked = [], short = [], full = [];
    var WS = window.WalkthroughShared;
    var wide = window.matchMedia('(min-width: 821px)');

    var labels = facts.map(function (fact) { return fact.querySelector('dt').textContent; });
    var marks = labels.map(function (label, i) {
      var mark = document.createElement('button');
      mark.type = 'button';
      mark.className = 'brief-mark';
      mark.textContent = label;
      mark.addEventListener('click', function () { go(i); });
      return mark;
    });

    function phase(i, s) { return i < s ? 'short' : i === s ? 'full' : 'ahead'; }

    function heightOf(i, s) {
      var p = phase(i, s);
      if (p === 'short' && i === n - 1) return full[i];
      return p === 'full' ? full[i] : p === 'short' ? short[i] : marked[i];
    }
    function stackAt(s) { return sum(facts.map(function (fact, i) { return heightOf(i, s); })); }

    function release() {
      facts.forEach(function (fact) {
        fact.style.height = '';
        fact.classList.remove('is-short', 'is-ahead');
      });
    }

    function setLive(on) {
      live = on;
      brief.classList.toggle('is-live', on);
      facts.forEach(function (fact, i) {
        var dt = fact.querySelector('dt');
        dt.textContent = on ? '' : labels[i];
        if (on) dt.appendChild(marks[i]);
        else fact.classList.remove('is-on');
      });
      if (!on && fold) release();
      at = null;
    }

    function show(s) {
      if (s === at) return;
      at = s;
      brief.setAttribute('data-step', String(s + 1));
      facts.forEach(function (fact, j) {
        fact.classList.toggle('is-on', j === s);
        if (!fold) return;
        var p = phase(j, s);
        fact.classList.toggle('is-short', p === 'short');
        fact.classList.toggle('is-ahead', p === 'ahead');
        fact.style.height = heightOf(j, s) + 'px';
      });
      marks.forEach(function (mark, j) {
        if (j === s) mark.setAttribute('aria-current', 'step');
        else mark.removeAttribute('aria-current');
        mark.classList.toggle('is-past', j < s);
      });
    }

    function centre(height) {
      if (!live || !wide.matches) { stage.style.removeProperty('--brief-center'); return; }
      var chrome = WS && WS.chromeOffset ? WS.chromeOffset() : 0;
      var spare = window.innerHeight - chrome - height;
      stage.style.setProperty('--brief-center', Math.max(16, Math.round(spare / 2)) + 'px');
    }

    function measureFold() {
      facts.forEach(function (fact) {
        fact.classList.remove('is-short', 'is-ahead');
        fact.style.transition = 'none';
        fact.style.height = 'auto';
      });
      facts.forEach(function (fact, i) {
        var box = fact.getBoundingClientRect();
        var pad = parseFloat(getComputedStyle(fact).paddingBottom) || 0;
        var dt = fact.querySelector('dt').getBoundingClientRect();
        var cut = fact.querySelector('.brief-short');
        full[i] = fact.offsetHeight;
        marked[i] = Math.ceil(dt.bottom - box.top + pad);
        short[i] = cut ? Math.ceil(cut.getBoundingClientRect().bottom - box.top + pad) : full[i];
      });
      var rest = stage.offsetHeight - sum(full);
      var tallest = 0;
      for (var s = -1; s < states; s++) tallest = Math.max(tallest, stackAt(s));
      centre(rest + tallest);
      top = parseFloat(getComputedStyle(stage).top) || 0;

      travel = run.offsetHeight - (rest + stackAt(n - 1));
      at = null;
      update();
      void stage.offsetHeight;
      facts.forEach(function (fact) { fact.style.transition = ''; });
    }

    function measure() {
      var on = getComputedStyle(stage).position === 'sticky';
      if (on !== live) setLive(on);
      if (!live) return;
      if (fold) { measureFold(); return; }
      centre(stage.offsetHeight);
      top = parseFloat(getComputedStyle(stage).top) || 0;
      travel = run.offsetHeight - stage.offsetHeight;
      update();
    }

    function nextInView(p) {
      if (!cue) return p >= 1;
      return cue.getBoundingClientRect().bottom <= window.innerHeight * IN_VIEW;
    }

    function update() {
      queued = false;
      if (!live) return;
      var p = travel > 0 ? (top - run.getBoundingClientRect().top) / travel : 0;
      var u = p * (n + LEAD) - LEAD;
      var s = u < 0 ? -1 : Math.min(n - 1, Math.floor(u));
      if (fold && s === n - 1 && nextInView(p)) s = n;
      show(s);
    }

    function go(i) {
      var y = window.scrollY + run.getBoundingClientRect().top - top + (i + 0.5 + LEAD) / (n + LEAD) * travel;
      window.scrollTo({ top: Math.round(y), behavior: 'smooth' });
    }

    function queue() {
      if (queued) return;
      queued = true;
      requestAnimationFrame(update);
    }

    facts.forEach(function (fact, i) {
      fact.addEventListener('focusin', function (event) {
        if (!live || !event.target.closest('dd') || at === i) return;
        if (fold && at !== null && phase(i, at) === 'short' && event.target.closest('.brief-short')) return;
        go(i);
      });
    });

    window.addEventListener('scroll', queue, { passive: true });
    if (WS && WS.viewport && WS.viewport.onChange) WS.viewport.onChange(measure);
    else window.addEventListener('resize', measure);
    if (document.fonts && document.fonts.ready) document.fonts.ready.then(measure);
    measure();
  }

  Array.prototype.forEach.call(document.querySelectorAll('.brief--steps'), start);
})();
