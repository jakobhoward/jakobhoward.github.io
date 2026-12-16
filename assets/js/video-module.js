

(function () {
  'use strict';

  if (!window.VideoClock) return;

  const MIN_READ_MS = 5000;
  const WORDS_PER_S = 2.5;
  const HOLD_MS = 12000;
  const SETTLE_MS = 1200;
  const BOARD_MS = 1800;
  const WIPE_MS = 900;
  const FRAME_CAP_MS = 250;
  const READ_BAND = [0.25, 0.65, 0.4];

  document.querySelectorAll('.vm').forEach(reelFor);

  function reelFor(root) {
    const player = root.querySelector('[data-vm-player]');
    const reel = root.querySelector('[data-vm-reel]');
    const strip = reel && reel.querySelector('.vm-scenes');
    if (!player || !strip) return;

    const scenes = [...strip.querySelectorAll('.vm-scene')];
    const times = scenes.map(s => Number(s.dataset.t));
    const dots = [...reel.querySelectorAll('.vm-dot')];
    const bar = root.querySelector('[data-vm-bar]');
    const lines = window.VideoClock.linesIn(strip);
    const reads = readTimes(scenes, lines);
    const reduce = window.matchMedia('(prefers-reduced-motion: reduce)');
    const behavior = () => (reduce.matches ? 'auto' : 'smooth');

    const flag = name => getComputedStyle(reel).getPropertyValue(name).trim();
    const autoOn = () => flag('--vm-auto') === '1';
    const column = () => flag('--vm-axis') === 'y';
    const taps = () => flag('--vm-tap') === '1';

    let current = -1;
    let at = 0;
    let holdUntil = 0;
    let ownScrollAt = -Infinity;
    let inView = false;
    let walked = 0;

    const sceneAt = sec => {
      let i = -1;
      times.forEach((t, k) => { if (t <= sec + 0.25) i = k; });
      return i;
    };
    const stripPad = () => parseFloat(getComputedStyle(strip).paddingLeft) || 0;
    const held = () => performance.now() < holdUntil;

    const boards = scenes.map(s => {
      const layer = s.querySelector('[data-vm-board]');
      return layer ? boardWipe(layer, reduce) : null;
    });
    boards.forEach(b => b && b.prime());

    const boardIn = i => { if (inView && boards[i]) boards[i].play(); };

    if ('IntersectionObserver' in window && boards.some(Boolean)) {
      const offStrip = new IntersectionObserver(entries => entries.forEach(e => {
        if (!e.isIntersecting) boards[scenes.indexOf(e.target)].prime();
      }), { root: strip });
      scenes.forEach((s, k) => { if (boards[k]) offStrip.observe(s); });
    }

    function setAt(i) {
      at = i;
      walked = 0;
      dots.forEach((d, k) => {
        d.classList.toggle('is-at', k === i);
        if (k === i) d.setAttribute('aria-current', 'true'); else d.removeAttribute('aria-current');
      });
      if (timeline) {
        timeline.setAt(i);
        if (!clock.live()) timeline.paintHold(i, 0);
      }
      boardIn(i);
    }

    const present = i => scenes.forEach((s, k) => s.classList.toggle('is-open', k === i));

    const topIn = el => el.getBoundingClientRect().top - strip.getBoundingClientRect().top + strip.scrollTop;

    function columnTop(i) {
      const view = strip.clientHeight;
      const h = scenes[i].offsetHeight;
      const room = view - h;
      return Math.max(0, topIn(scenes[i]) - (room > view * 0.2 ? room / 2 : view * 0.08));
    }

    function show(i, how) {
      i = Math.max(0, Math.min(scenes.length - 1, i));

      present(i);
      setAt(i);
      ownScrollAt = performance.now();
      if (column()) strip.scrollTo({ top: columnTop(i), behavior: how || behavior() });
      else strip.scrollTo({ left: scenes[i].offsetLeft - stripPad(), behavior: how || behavior() });
    }

    function mark(i) {
      if (i === current) return;
      current = i;
      scenes.forEach((s, k) => s.classList.toggle('is-current', k === i));
      if (i >= 0 && !held()) show(i);
    }

    const hold = () => { holdUntil = performance.now() + HOLD_MS; };

    function followWord(word) {
      if (!word || !column() || held() || current < 0 || !scenes[current].contains(word)) return;
      const view = strip.clientHeight;
      if (scenes[current].offsetHeight <= view * 0.8) return;
      const y = topIn(word) - strip.scrollTop;
      const [from, to, back] = READ_BAND;
      if (y >= view * from && y <= view * to) return;
      ownScrollAt = performance.now();
      strip.scrollTo({ top: Math.max(0, topIn(word) - view * back), behavior: behavior() });
    }

    let last = 0;
    let raf = 0;
    const onReel = () => reel.matches(':hover, :focus-within');
    const turning = () => !clock.live() && !held() && autoOn() && !reduce.matches && !onReel();
    function frame(now) {
      raf = 0;

      if (!inView || (reduce.matches && !clock.live())) { last = 0; return; }
      if (turning()) {
        walked += last ? Math.min(now - last, FRAME_CAP_MS) : 0;
        if (walked >= reads[at]) show((at + 1) % scenes.length);
      }
      if (timeline) {
        if (clock.live()) timeline.paintTime(clock.time());
        else timeline.paintHold(at, walked / reads[at]);
      }
      last = now;
      raf = requestAnimationFrame(frame);
    }
    const run = () => { if (!raf && inView) raf = requestAnimationFrame(frame); };

    function showPlayer() {
      const r = player.getBoundingClientRect();
      const top = window.WalkthroughShared && WalkthroughShared.chromeOffset ? WalkthroughShared.chromeOffset() : 0;
      if (r.top < top || r.bottom > window.innerHeight) player.scrollIntoView({ block: 'start', behavior: behavior() });
    }

    const clock = window.VideoClock.watch(player, {
      id: root.id,
      lines,
      onTime: t => mark(sceneAt(t)),
      onWord: followWord,
      onState: run,

      onEnded: () => {
        holdUntil = 0;
        mark(-1);
        show(scenes.length - 1);
        holdUntil = Infinity;
        if (timeline) timeline.paintHold(scenes.length - 1, 1);
      }
    });
    const timeline = bar && window.VideoTimeline
      ? window.VideoTimeline.create(bar, { onPlay: t => playFrom(t), onShow: i => { hold(); show(i); } })
      : null;

    if ('IntersectionObserver' in window) {
      new IntersectionObserver(entries => {
        inView = entries.some(e => e.isIntersecting);
        if (inView) { run(); boardIn(at); }
      }, { threshold: 0.4 }).observe(reel);
    } else {
      inView = true;
      run();
    }
    if (reduce.addEventListener) reduce.addEventListener('change', run);

    function playFrom(t) {
      clock.playFrom(t);
      holdUntil = 0;
      mark(sceneAt(t));
      showPlayer();
    }

    strip.addEventListener('click', e => {
      const btn = e.target.closest('.vm-time');
      if (btn) { playFrom(Number(btn.dataset.t)); return; }

      const card = taps() && !e.target.closest('a, button') && e.target.closest('.vm-scene');
      if (!card || String(window.getSelection && window.getSelection())) return;
      if (card.dataset.t != null) playFrom(Number(card.dataset.t));
      else { hold(); show(scenes.indexOf(card)); }
    });

    reel.addEventListener('click', e => {
      const dot = e.target.closest('.vm-dot');
      if (!dot) return;
      hold();
      show(dots.indexOf(dot));
    });

    let queued = false;
    strip.addEventListener('scroll', () => {
      if (queued) return;
      queued = true;
      requestAnimationFrame(() => {
        queued = false;
        if (performance.now() - ownScrollAt < SETTLE_MS) return;
        const y = column();
        const aim = y ? strip.scrollTop + strip.clientHeight / 2 : strip.scrollLeft + stripPad();
        const place = s => (y ? topIn(s) + s.offsetHeight / 2 : s.offsetLeft);
        let best = 0;
        scenes.forEach((s, i) => {
          if (Math.abs(place(s) - aim) < Math.abs(place(scenes[best]) - aim)) best = i;
        });
        if (best !== at) { hold(); setAt(best); }
      });
    }, { passive: true });

    show(0, 'auto');
  }

  function boardWipe(layer, reduce) {
    let primed = false, timer = 0, raf = 0;
    const paint = p => layer.style.setProperty('--ba-pos', p.toFixed(2));
    const ease = t => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);
    function prime() {
      clearTimeout(timer);
      cancelAnimationFrame(raf);
      timer = raf = 0;
      layer.classList.remove('is-active');
      primed = !reduce.matches;
      paint(primed ? 100 : 0);
    }
    function wipe() {
      timer = 0;
      layer.classList.add('is-active');
      let t0 = 0;
      const step = now => {
        if (!t0) t0 = now;
        const t = Math.min(1, (now - t0) / WIPE_MS);
        paint(100 * (1 - ease(t)));
        raf = t < 1 ? requestAnimationFrame(step) : 0;
        if (!raf) layer.classList.remove('is-active');
      };
      raf = requestAnimationFrame(step);
    }
    function play() {
      if (reduce.matches) { prime(); return; }
      if (!primed) return;
      primed = false;
      timer = setTimeout(wipe, BOARD_MS);
    }
    return { prime, play };
  }

  function readTimes(scenes, lines) {
    const count = el => (el ? el.textContent.trim().split(/\s+/).filter(Boolean).length : 0);
    let words = 0, secs = 0;
    lines.forEach(l => { words += l.words.length; secs += l.end - l.starts[0]; });
    const pace = words && secs > 0 ? words / secs : WORDS_PER_S;
    return scenes.map(s => {
      const line = s.querySelector('.vm-line');
      const timed = lines.find(l => l.words.length && line && line.contains(l.words[0]));
      const sec = timed ? timed.end - timed.starts[0] : count(line) / pace;
      return Math.max(MIN_READ_MS, Math.round(sec * 1000));
    });
  }
})();
