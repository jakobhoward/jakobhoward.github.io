

(function () {
  'use strict';

  if (!document.documentElement.classList.contains('js-motion')) return;

  var WS = window.WalkthroughShared;
  var slice = function (list) { return Array.prototype.slice.call(list); };
  var clamp = function (v, lo, hi) { return Math.max(lo, Math.min(hi, v)); };

  var OPEN_SHARE = 0.7, STEP_SHARE = 1, SUM_SHARE = 0.9;
  var TONES = ['accent', 'teal', 'rest', 'field'];

  function lineUp(n, seed) {
    var list = [], i, j, held;
    for (i = 0; i < n; i++) list.push(i);
    if (seed === undefined) return list;
    for (i = n - 1; i > 0; i--) {
      seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
      j = Math.floor(seed / 4294967296 * (i + 1));
      held = list[i]; list[i] = list[j]; list[j] = held;
    }
    return list;
  }

  function toneOf(pip) {
    var cluster = pip.closest('.dots-cluster');
    if (!cluster) return 'teal';
    for (var t = 0; t < TONES.length; t++) if (cluster.classList.contains('dots-cluster--' + TONES[t])) return TONES[t];
    return 'muted';
  }

  function makeActors(stage, count) {
    var box = document.createElement('div'), actors = [];
    box.className = 'dots-actors';
    box.setAttribute('aria-hidden', 'true');
    for (var k = 0; k < count; k++) {
      var dot = document.createElement('i');
      dot.className = 'dots-actor';
      dot.style.setProperty('--i', k);
      box.appendChild(dot);
      actors.push(dot);
    }
    stage.appendChild(box);
    return actors;
  }

  function snapper(stage) {
    return function (fn) {
      stage.classList.add('is-snap');
      fn();
      void stage.offsetHeight;
      stage.classList.remove('is-snap');
    };
  }

  function placeDots(actors, spots, cast, scatter) {
    cast.forEach(function (i, spot) {
      var dot = actors[i], p = spots[spot];
      if (!p) { dot.style.opacity = '0'; return; }
      dot.style.opacity = '';
      var dx = scatter ? Math.round(Math.sin(i * 12.9898) * 90) : 0;
      var dy = scatter ? Math.round(Math.cos(i * 78.233) * 70) : 0;
      dot.style.transform = 'translate(' + (p.x + dx).toFixed(1) + 'px,' + (p.y + dy).toFixed(1) + 'px) scale(' + p.s.toFixed(3) + ')';
      dot.setAttribute('data-tone', p.tone);
    });
  }

  function readPlaces(stage, pips, base) {
    var origin = stage.getBoundingClientRect();
    return pips.map(function (pip) {
      var r = pip.getBoundingClientRect();
      return { x: r.left - origin.left, y: r.top - origin.top, s: r.width / base, tone: toneOf(pip) };
    });
  }

  function counter(lists) {
    var finals = lists.map(function (list) { return list.map(function (el) { return parseInt(el.textContent, 10) || 0; }); });
    var ticking = 0;
    return {
      tick: function (k) {
        var mine = ++ticking, list = lists[k], ends = finals[k], t0 = null;
        function frame(now) {
          if (mine !== ticking) return;
          if (t0 === null) t0 = now;
          var p = clamp((now - t0 - 850) / 650, 0, 1);
          var eased = 1 - Math.pow(1 - p, 3);
          list.forEach(function (el, i) { el.textContent = String(Math.round(ends[i] * eased)); });
          if (p < 1) requestAnimationFrame(frame);
        }
        list.forEach(function (el) { el.textContent = '0'; });
        requestAnimationFrame(frame);
      },
      settle: function () {
        ticking++;
        lists.forEach(function (list, k) { list.forEach(function (el, i) { el.textContent = String(finals[k][i]); }); });
      },

      hold: function (on) {
        lists.forEach(function (list) {
          list.forEach(function (el) { el.style.minWidth = ''; if (on) el.style.minWidth = el.offsetWidth + 'px'; });
        });
      }
    };
  }

  function spread(beats, steps) {
    var whole = beats.reduce(function (t, b) { return t + b.share; }, 0), edge = 0;
    beats.forEach(function (b) { b.from = edge / whole; edge += b.share; b.to = edge / whole; });
    var spans = [];
    for (var s = 0; s < steps; s++) {
      var mine = beats.filter(function (b) { return b.step === s; });
      spans.push({ from: mine[0].from, to: mine[mine.length - 1].to });
    }
    return spans;
  }
  function beatAt(beats, p) {
    for (var i = beats.length - 1; i > 0; i--) if (p >= beats[i].from) return i;
    return 0;
  }

  function ride(movers, fn) {
    var before = movers.map(function (el) { return el.getBoundingClientRect().top; });
    fn();
    movers.forEach(function (el, i) {
      var dy = before[i] - el.getBoundingClientRect().top;
      if (!dy || !el.animate) return;
      el.animate([{ transform: 'translateY(' + dy + 'px)' }, { transform: 'none' }],
        { duration: 600, delay: 120, fill: 'backwards', easing: 'cubic-bezier(0.22, 1, 0.36, 1)' });
    });
  }

  function runway(track, stage) {
    var top = 0, travel = 0;
    return {
      measure: function () {
        top = parseFloat(getComputedStyle(stage).top) || 0;
        travel = track.offsetHeight - stage.offsetHeight;
      },
      progress: function () {
        return travel > 0 ? clamp((top - track.getBoundingClientRect().top) / travel, 0, 1) : 0;
      },

      at: function (p) { return window.scrollY + track.getBoundingClientRect().top - top + p * travel; }
    };
  }

  function liveIn(root) { return getComputedStyle(root).getPropertyValue('--dots-live').trim() === '1'; }

  function listen(update, measure, replay) {
    window.addEventListener('scroll', WS.rafThrottle(update), { passive: true });
    WS.viewport.onChange(measure);
    if (document.fonts && document.fonts.ready) document.fonts.ready.then(measure);
    window.addEventListener('load', measure);
    document.addEventListener('motion:replay', replay);
  }

  function start(root) {
    var track = root.querySelector('.dots-track');
    var stage = root.querySelector('.dots-stage');
    var key = root.querySelector('.dots-key');
    var open = root.querySelector('.dots-open');
    var sum = root.querySelector('.dots-sum');
    var marksBox = root.querySelector('.dots-marks');
    var scenes = slice(root.querySelectorAll('.dots-scene'));
    if (!track || !stage || !key || !open || !sum || !marksBox || !scenes.length) return;

    var layers = [open].concat(scenes, [sum]);
    var last = layers.length - 1;
    var beats = [{ step: 0, share: OPEN_SHARE }];
    scenes.forEach(function (scene, i) {
      beats.push({ step: i + 1, changed: false, share: STEP_SHARE }, { step: i + 1, changed: true, share: STEP_SHARE });
    });
    beats.push({ step: last, share: SUM_SHARE });
    var spans = spread(beats, layers.length);

    var pips = layers.map(function (layer) { return slice(layer.querySelectorAll('.dots-pips i')); });
    var count = Math.max.apply(null, pips.map(function (p) { return p.length; }));

    var casts = layers.map(function (layer, s) {
      return s === 0 || s === last ? lineUp(count) : lineUp(count, 2654435761 * s + 1);
    });
    var counts = counter(scenes.map(function (scene) { return slice(scene.querySelectorAll('.dots-lead .dots-num')); }));

    var live = false, seen = false, at = -1;
    var places = [], marks = [];
    var actors = makeActors(stage, count);
    var snap = snapper(stage);
    var run = runway(track, stage);

    var total = scenes.length;
    layers.forEach(function (layer, s) {
      var mark = document.createElement('button');
      mark.type = 'button';
      mark.className = 'dots-mark';
      var q = layer.querySelector('.dots-question');
      mark.setAttribute('aria-label', s === 0 ? key.textContent
        : s === last ? sum.querySelector('.dots-sum-label').textContent
          : 'Question ' + s + ' of ' + total + ': ' + (q ? q.textContent : ''));
      mark.appendChild(document.createElement('i'));

      mark.style.flexGrow = String(spans[s].to - spans[s].from);
      mark.addEventListener('click', function () { go(s, false); });
      marks.push(mark);
      marksBox.appendChild(mark);
    });
    marksBox.setAttribute('role', 'group');
    marksBox.setAttribute('aria-label', 'Steps');

    function measurePlaces() {
      if (stage.getAnimations) stage.getAnimations({ subtree: true }).forEach(function (a) { a.cancel(); });
      var base = actors[0].offsetWidth || 1;
      [false, true].forEach(function (changed) {
        scenes.forEach(function (scene) { scene.classList.toggle('is-changed', changed); });
        beats.forEach(function (b, i) {
          if (b.step === 0 || b.step === last ? !changed : !!b.changed === changed) places[i] = readPlaces(stage, pips[b.step], base);
        });
      });

      var first = places[0][0], end = places[0][places[0].length - 1];
      var s = parseFloat(getComputedStyle(root).getPropertyValue('--key-s')) || 1;
      var rows = places[0].map(function (p) { return p.y; });
      var mid = (first.x + end.x + base * end.s) / 2;
      stage.style.setProperty('--key-x', Math.round(mid - key.offsetWidth * s / 2 - key.offsetLeft) + 'px');
      stage.style.setProperty('--key-y', Math.round(Math.min.apply(null, rows) - key.offsetHeight * s - 28 - key.offsetTop) + 'px');
      counts.hold(true);
    }

    function place(beat, scatter) {
      placeDots(actors, places[beat] || [], casts[beats[beat].step], scatter);
    }

    function pose(scene, changed, carry) {
      if (scene.classList.contains('is-changed') === changed) return false;
      var flip = function () { scene.classList.toggle('is-changed', changed); };
      if (carry) ride(slice(scene.querySelectorAll('.dots-plot, .dots-question, .dots-scope, .dots-lead, .dots-note')), flip);
      else flip();
      return carry;
    }

    function show(beat, outright) {
      if (beat === at && !outright) return;
      var b = beats[beat], step = b.step, from = at;
      at = beat;

      var forward = beat === from + 1;
      stage.classList.toggle('is-quick', !forward && !outright);
      stage.setAttribute('data-step', String(step));
      layers.forEach(function (layer, s) { layer.classList.toggle('is-on', s === step); });
      var rode = false;
      scenes.forEach(function (scene, i) {
        var s = i + 1, same = from >= 0 && beats[from].step === step;
        if (pose(scene, s < step || (s === step && !!b.changed), s === step && same && !outright && seen)) rode = true;
      });
      stage.classList.toggle('is-ride', rode);
      if (seen) place(beat, false);
      marks.forEach(function (mark, s) {
        if (s === step) mark.setAttribute('aria-current', 'step');
        else mark.removeAttribute('aria-current');
      });
      counts.settle();
      if (seen && forward && !outright && step > 0 && step < last && !b.changed) counts.tick(step - 1);
    }

    function update() {
      if (!live) return;
      var p = run.progress();
      show(beatAt(beats, p), false);
      marks.forEach(function (mark, s) {
        mark.style.setProperty('--fill', clamp((p - spans[s].from) / (spans[s].to - spans[s].from), 0, 1).toFixed(3));
      });

      if (!seen && places[at] && places[at].length &&
          stage.getBoundingClientRect().top + places[at][0].y < WS.stableViewportH() * 0.86) arrive();
    }

    function arrive() {
      seen = true;
      stage.classList.remove('is-waiting');
      place(at, false);
    }
    function wait() {
      seen = false;
      snap(function () {
        stage.classList.add('is-waiting');
        place(Math.max(at, 0), true);
      });
    }

    function go(step, toChange) {
      var span = spans[step];
      var into = step === 0 || step === last ? 0.5 : toChange ? 0.75 : 0.25;
      window.scrollTo({ top: Math.round(run.at(span.from + (span.to - span.from) * into)), behavior: 'smooth' });
    }

    function measure() {
      var on = liveIn(root);
      if (on !== live) {
        live = on;
        root.classList.toggle('is-live', on);
        if (!on) {
          counts.settle();
          scenes.forEach(function (scene) { scene.classList.remove('is-changed'); });
          counts.hold(false);
        }
        at = -1;
      }
      if (!live) return;
      run.measure();
      snap(function () {
        measurePlaces();
        at = -1;
        show(beatAt(beats, run.progress()), true);
        if (!seen) wait();
      });
      update();
    }

    scenes.forEach(function (scene, i) {
      scene.addEventListener('focusin', function () {
        if (live && !(scene.classList.contains('is-on') && scene.classList.contains('is-changed'))) go(i + 1, true);
      });
    });

    listen(update, measure, function () { if (live) { wait(); update(); } });
    measure();
  }

  function startParts(root) {
    var track = root.querySelector('.dots-track');
    var stage = root.querySelector('.dots-stage');
    var parts = slice(root.querySelectorAll('.dots-part'));
    var marksBox = root.querySelector('.dots-marks');
    var marks = slice(root.querySelectorAll('.dots-mark'));
    if (!track || !stage || !marksBox || !parts.length || marks.length !== parts.length) return;

    var findings = parts.map(function (part) { return slice(part.querySelectorAll('.dots-finding')); });
    var last = parts.length - 1, beats = [];
    parts.forEach(function (part, s) {
      var n = findings[s].length;
      beats.push({ step: s, beat: 'from', said: 0, share: s === 0 ? OPEN_SHARE : STEP_SHARE });
      for (var j = 1; j <= n; j++) beats.push({ step: s, beat: 'said', said: j, share: STEP_SHARE });
      beats.push({ step: s, beat: 'became', said: n, share: s === last ? SUM_SHARE : STEP_SHARE });
    });
    var spans = spread(beats, parts.length);

    var pips = beats.map(function (b) {
      var holder = b.beat === 'from' ? parts[b.step].querySelector('.dots-wait') : findings[b.step][b.said - 1];
      return holder ? slice(holder.querySelectorAll('.dots-pips i')) : [];
    });
    var count = Math.max.apply(null, pips.map(function (p) { return p.length; }));

    var casts = beats.map(function (b) { return b.beat === 'from' ? lineUp(count) : lineUp(count, 2654435761 * (b.step * 4 + b.said) + 1); });
    var flat = [];
    findings.forEach(function (list) { list.forEach(function (f) { flat.push(f); }); });
    var counts = counter(flat.map(function (f) { return slice(f.querySelectorAll('.dots-num')); }));
    var findingIndex = function (b) { return flat.indexOf(findings[b.step][b.said - 1]); };

    var live = false, seen = false, at = -1;
    var places = [];
    var actors = makeActors(stage, count);
    var snap = snapper(stage);
    var run = runway(track, stage);
    marksBox.setAttribute('role', 'group');
    marksBox.setAttribute('aria-label', 'Parts');

    function poseAt(part, s, beat, said) {
      part.setAttribute('data-beat', beat);
      findings[s].forEach(function (f, j) { f.classList.toggle('is-on', j === said - 1); });
    }

    function poseAll(b) {
      parts.forEach(function (part, s) {
        part.classList.toggle('is-on', s === b.step);
        if (s === b.step) poseAt(part, s, b.beat, b.said);
        else if (s < b.step) poseAt(part, s, 'became', findings[s].length);
        else poseAt(part, s, 'from', 0);
      });
    }

    function measurePlaces() {
      if (stage.getAnimations) stage.getAnimations({ subtree: true }).forEach(function (a) { a.cancel(); });
      var base = actors[0].offsetWidth || 1;
      beats.forEach(function (b, i) {
        poseAll(b);
        places[i] = readPlaces(stage, pips[i], base);
      });
      counts.hold(true);
    }

    function place(beat, scatter) { placeDots(actors, places[beat] || [], casts[beat], scatter); }

    function show(beat, outright) {
      if (beat === at && !outright) return;
      var b = beats[beat], from = at;
      at = beat;
      var forward = beat === from + 1;
      var same = from >= 0 && beats[from].step === b.step;
      stage.classList.toggle('is-quick', !forward && !outright);
      stage.setAttribute('data-step', String(b.step));
      stage.setAttribute('data-beat', b.beat);

      var carry = !outright && seen;
      var flip = function () { poseAll(b); };
      var movers = !carry ? [] : same ? slice(parts[b.step].querySelectorAll('.dots-beat-label, .dots-ask, .dots-plot, .dots-wait-key')) : [marksBox];
      if (movers.length) ride(movers, flip);
      else flip();
      stage.classList.toggle('is-ride', carry && same);
      if (seen) place(beat, false);
      marks.forEach(function (mark, s) {
        if (s === b.step) mark.setAttribute('aria-current', 'step');
        else mark.removeAttribute('aria-current');
      });
      counts.settle();
      if (seen && forward && !outright && b.beat === 'said') counts.tick(findingIndex(b));
    }

    function update() {
      if (!live) return;
      var p = run.progress();
      show(beatAt(beats, p), false);
      marks.forEach(function (mark, s) {
        mark.style.setProperty('--fill', clamp((p - spans[s].from) / (spans[s].to - spans[s].from), 0, 1).toFixed(3));
      });
      if (!seen && places[at] && places[at].length &&
          stage.getBoundingClientRect().top + places[at][0].y < WS.stableViewportH() * 0.86) arrive();
    }

    function arrive() {
      seen = true;
      stage.classList.remove('is-waiting');
      place(at, false);
    }
    function wait() {
      seen = false;
      snap(function () {
        stage.classList.add('is-waiting');
        place(Math.max(at, 0), true);
      });
    }

    function go(step, beatName) {
      var b = beats.filter(function (x) { return x.step === step && (!beatName || x.beat === beatName); })[0] || beats[0];
      window.scrollTo({ top: Math.round(run.at(b.from + (b.to - b.from) * 0.4)), behavior: 'smooth' });
    }
    marks.forEach(function (mark, s) { mark.addEventListener('click', function () { go(s); }); });
    parts.forEach(function (part, s) {
      part.addEventListener('focusin', function (e) {
        if (!live) return;
        var toChange = !!e.target.closest('.dots-beat--became');
        if (!part.classList.contains('is-on') || (toChange && part.getAttribute('data-beat') !== 'became')) go(s, toChange ? 'became' : null);
      });
    });

    function measure() {
      var on = liveIn(root);
      if (on !== live) {
        live = on;
        root.classList.toggle('is-live', on);
        if (!on) {
          counts.settle();
          counts.hold(false);
          parts.forEach(function (part, s) { poseAt(part, s, 'from', 0); part.classList.remove('is-on'); });
        }
        at = -1;
      }
      if (!live) return;
      run.measure();
      snap(function () {
        measurePlaces();
        at = -1;
        show(beatAt(beats, run.progress()), true);
        if (!seen) wait();
      });
      update();
    }

    listen(update, measure, function () { if (live) { wait(); update(); } });
    measure();
  }

  slice(document.querySelectorAll('[data-dots-field]')).forEach(function (root) {
    try {
      if (!WS || !WS.viewport || !WS.rafThrottle) throw new Error('dots-field: WalkthroughShared is missing');
      (root.classList.contains('dots--parts') ? startParts : start)(root);
    } catch (error) {
      root.classList.remove('is-live');
      slice(root.querySelectorAll('.dots-num')).forEach(function (el) { el.style.minWidth = ''; });
      document.documentElement.classList.add('dots-field-off');
      setTimeout(function () { throw error; }, 0);
    }
  });
})();
