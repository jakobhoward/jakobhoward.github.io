

(function () {
  'use strict';

  if (!document.documentElement.classList.contains('js-motion')) return;

  const WS = window.WalkthroughShared;
  const CPS = 24;
  const MIN_DWELL = 3500;
  const MAX_DWELL = 9000;
  const LOOK = 36;
  const TRAVEL = [320, 15];
  const ARM_MS = 450;
  const SHOW = 0.5;
  const HIDE = 0.35;
  const SEEK_MS = 600;
  const SWIPE = 40;

  const BEAT = 35, REST = 20, ARRIVE = 0.3, WALK = 0.7;
  const LAND = 0.12;

  const clamp01 = v => Math.max(0, Math.min(1, v));
  const ease = t => t * t * (3 - 2 * t);
  const lerp = (a, b, t) => a + (b - a) * t;

  function start(root) {
    const run = root.querySelector('.weeks-run');
    const stage = root.querySelector('.weeks-stage');
    const cell = root.querySelector('.weeks-cards');
    const fill = root.querySelector('.weeks-fill');
    const head = root.querySelector('.weeks-now-rail');
    const play = root.querySelector('[data-weeks-play]');
    const cards = Array.from(root.querySelectorAll('.weeks-card'));
    const flags = Array.from(root.querySelectorAll('.weeks-flag'));
    if (!run || !stage || !cell || !fill || !head || !play || cards.length < 2 || !flags.length) return;

    const scrolls = root.classList.contains('weeks--scroll');
    const wide = window.matchMedia('(min-width: 821px)');
    const n = cards.length;
    const pinOf = cards.map(card => Number(card.getAttribute('data-weeks-pin')));
    const xs = flags.map(flag => Number(flag.getAttribute('data-x')));
    const from = i => (i ? xs[pinOf[i - 1]] : 0);

    const marks = flags.map((flag, j) => Array.from(root.querySelectorAll('[data-weeks-dot="' + j + '"]')));

    const share = cards.map((card, i) => {
      const mine = pinOf.reduce((list, pin, j) => (pin === pinOf[i] ? list.concat(j) : list), []);
      return { k: mine.indexOf(i), m: mine.length };
    });

    const pins = flags.map((flag, j) => {
      const label = flag.querySelector('.weeks-pin');
      const pin = document.createElement('button');
      pin.type = 'button';
      pin.className = label.className;
      while (label.firstChild) pin.appendChild(label.firstChild);
      flag.replaceChild(pin, label);
      pin.addEventListener('click', () => seek(pinOf.indexOf(j)));
      return pin;
    });
    const bars = flags.map(flag => flag.querySelector('.weeks-pin-bar'));

    const list = root.querySelector('.weeks-flags');
    let listTo = -1;
    function follow(j) {
      const room = list.scrollHeight - list.clientHeight;
      const at = flags[Math.max(0, j - 1)].getBoundingClientRect().top - list.getBoundingClientRect().top + list.scrollTop;
      const to = room < 1 ? 0 : Math.round(Math.max(0, Math.min(room, at)));
      list.classList.toggle('is-clipped-top', to > 0);
      list.classList.toggle('is-clipped-bottom', room >= 1 && to < room - 1);
      if (to === listTo && Math.abs(list.scrollTop - to) < 1) return;
      listTo = to;
      list.scrollTo({ top: to, behavior: 'smooth' });
    }
    const followShown = () => follow(shown < 0 ? 0 : shownLeft ? flags.length - 1 : pinOf[shown]);

    function clockOf(tr, dw, outro, hold) {
      const at = [];
      let sum = 0;
      cards.forEach((card, i) => { at[i] = sum; sum += tr[i] + dw[i]; });
      const outroAt = sum;
      function poseAt(t) {
        let i = 0;
        while (i < n && t >= at[i] + tr[i] + dw[i]) i++;
        if (i === n) {
          const a = outro ? clamp01((t - outroAt) / outro) : 1;
          return { step: n - 1, x: lerp(xs[pinOf[n - 1]], 100, ease(a)), dwell: 1, left: true, rest: a >= 1 };
        }
        const a = tr[i] ? clamp01((t - at[i]) / tr[i]) : 1;
        return { step: i, x: lerp(from(i), xs[pinOf[i]], ease(a)), dwell: clamp01((t - at[i] - tr[i]) / dw[i]), left: false, rest: false };
      }
      return { at, tr, dw, total: sum + outro + hold, poseAt };
    }

    const count = el => el.textContent.replace(/\s+/g, ' ').trim().length;
    const read = card => Array.from(card.querySelectorAll('.weeks-vis, .weeks-head:not([aria-hidden]), .weeks-line, .weeks-struck'))
      .reduce((sum, el) => sum + count(el) - Array.from(el.querySelectorAll('.visually-hidden')).reduce((cut, hid) => cut + count(hid), 0),
        card.querySelector('.weeks-frame') ? LOOK : 0);
    const hop = (a, b) => (b > a ? TRAVEL[0] + TRAVEL[1] * (b - a) : 0);
    const played = clockOf(cards.map((card, i) => hop(from(i), xs[pinOf[i]])),
      cards.map(card => Math.min(MAX_DWELL, Math.max(MIN_DWELL, read(card) / CPS * 1000))), hop(xs[pinOf[n - 1]], 100), 0);

    const arrive = cards.map((card, i) => (xs[pinOf[i]] > from(i) ? BEAT * ARRIVE : 0));
    const scrolled = clockOf(arrive, arrive.map(a => BEAT - a), REST * WALK, REST * (1 - WALK));

    let shown = -1, shownLeft = null, shownRest = null, drawnX = -1;
    const lit = flags.map(() => null);
    const filled = flags.map(() => -1);

    function render(p) {
      const x = Math.round(p.x * 100);
      if (x !== drawnX) {
        drawnX = x;
        fill.style.transform = 'scaleX(' + (x / 10000) + ')';
        head.style.transform = 'translateX(' + (x / 100) + '%)';
      }
      const pin = pinOf[p.step];

      flags.forEach((flag, j) => {
        const on = p.x >= xs[j] - 0.01;
        if (on === lit[j]) return;
        lit[j] = on;
        marks[j].forEach(mark => mark.classList.toggle('is-lit', on));
      });

      bars.forEach((bar, j) => {
        const past = j < pin || (j === pin && p.left);
        const v = past ? 1 : j === pin ? (share[p.step].k + p.dwell) / share[p.step].m : 0;
        const key = Math.round(v * 1000);
        if (key === filled[j]) return;
        filled[j] = key;
        bar.style.transform = 'scaleX(' + (key / 1000) + ')';
      });

      if (p.step === shown && p.left === shownLeft && p.rest === shownRest) return;

      const kept = shown >= 0 && shown !== p.step && pinOf[shown] === pin;
      cards.forEach((card, j) => {
        const on = j === p.step;
        card.classList.toggle('is-kept', kept && (on || j === shown));
        card.classList.toggle('is-before', j < p.step);
        card.classList.toggle('is-on', on);

        Array.prototype.forEach.call(card.querySelectorAll('.chl-zoom-frame, .term-trigger'), el => {
          el.setAttribute('tabindex', on ? '0' : '-1');
        });
      });
      flags.forEach((flag, j) => {
        const past = j < pin || (j === pin && p.left);
        const on = j === pin && !p.left;
        flag.classList.toggle('is-on', on);
        flag.classList.toggle('is-past', past);
        flag.classList.toggle('is-ahead', !on && !past);
        if (on) pins[j].setAttribute('aria-current', 'step');
        else pins[j].removeAttribute('aria-current');
      });
      root.classList.toggle('is-rest', p.rest);
      shown = p.step; shownLeft = p.left; shownRest = p.rest;
      followShown();
    }

    let scrolling = false;

    let clock = 0, last = 0, raf = 0, holdUntil = 0, seekTimer = 0;
    let started = false, ended = false, userPaused = false;
    let inView = false, hover = false, focus = false, armTimer = 0;

    const running = () => !scrolling && started && !ended && !userPaused && !hover && !focus && inView && !document.hidden;

    function tick(now) {
      raf = 0;
      if (!running()) return;

      const dt = Math.max(0, Math.min(100, now - last));
      if (dt > 0) last = now;
      clock = Math.min(played.total, clock + dt);
      render(played.poseAt(clock));
      if (clock >= played.total) { ended = true; sync(); return; }
      raf = requestAnimationFrame(tick);
    }

    function sync() {
      play.setAttribute('data-state', ended ? 'ended' : started && !userPaused ? 'playing' : 'paused');
      if (running() && !raf) {
        last = Math.max(performance.now(), holdUntil);
        raf = requestAnimationFrame(tick);
      }
    }

    function easeTo(t) {
      clock = t;
      root.classList.add('is-seek');
      clearTimeout(seekTimer);
      seekTimer = setTimeout(() => root.classList.remove('is-seek'), SEEK_MS);
      holdUntil = performance.now() + SEEK_MS;
      last = holdUntil;
      render(played.poseAt(clock));
    }

    function rewind() {
      started = false; ended = false; userPaused = false;
      clock = 0;
      clearTimeout(seekTimer);
      root.classList.remove('is-seek');
      render(played.poseAt(0));
      if (inView) arm();
      sync();
    }

    play.addEventListener('click', () => {
      if (ended) { ended = false; userPaused = false; started = true; easeTo(0); }
      else if (!started || userPaused) { started = true; userPaused = false; }
      else userPaused = true;
      sync();
    });

    function arm() {
      if (scrolling || started || armTimer) return;
      armTimer = setTimeout(() => {
        armTimer = 0;
        if (inView && !started) { started = true; sync(); }
      }, ARM_MS);
    }

    let io = null;
    function watch() {
      if (io) io.disconnect();
      const chrome = WS && WS.chromeOffset ? WS.chromeOffset() : 0;
      io = new IntersectionObserver(entries => {
        const ratio = entries[entries.length - 1].intersectionRatio;
        if (ratio >= SHOW) { inView = true; arm(); }
        else if (ratio < HIDE) { inView = false; clearTimeout(armTimer); armTimer = 0; }
        sync();
      }, { rootMargin: '-' + Math.round(chrome) + 'px 0px 0px 0px', threshold: [0, HIDE, SHOW, 0.75, 1] });
      io.observe(stage);
    }

    let px = null, py = null;
    cell.addEventListener('pointermove', event => {
      if (event.pointerType !== 'mouse') return;
      const moved = px !== null && (event.clientX !== px || event.clientY !== py);
      px = event.clientX; py = event.clientY;
      if (moved && !hover) { hover = true; sync(); }
    });
    cell.addEventListener('pointerleave', () => {
      px = py = null;
      if (hover) { hover = false; sync(); }
    });

    cell.addEventListener('focusin', event => {
      const i = cards.indexOf(event.target.closest('.weeks-card'));
      focus = true;
      if (i >= 0 && i !== shown) seek(i);
      else sync();
    });
    cell.addEventListener('focusout', () => {
      setTimeout(() => { focus = cell.contains(document.activeElement); sync(); }, 0);
    });

    function opened(event) {
      if (event.type === 'keydown' && event.key !== 'Enter' && event.key !== ' ') return;
      if (scrolling || !event.target.closest('.chl-zoom-frame')) return;
      started = true; userPaused = true;
      sync();
    }
    cell.addEventListener('click', opened);
    cell.addEventListener('keydown', opened);

    let sx = null, sy = 0;
    cell.addEventListener('pointerdown', event => {
      if (event.pointerType === 'touch' && event.isPrimary) { sx = event.clientX; sy = event.clientY; }
    });
    cell.addEventListener('pointercancel', () => { sx = null; });
    cell.addEventListener('pointerup', event => {
      if (sx === null) return;
      const dx = event.clientX - sx, dy = event.clientY - sy;
      sx = null;
      if (Math.abs(dx) < SWIPE || Math.abs(dx) < 1.5 * Math.abs(dy)) return;
      const to = Math.max(0, Math.min(n - 1, shown + (dx < 0 ? 1 : -1)));
      if (to !== shown) seek(to);
    });

    document.addEventListener('visibilitychange', sync);
    document.addEventListener('motion:replay', () => { if (!scrolling) rewind(); });

    let travel = 0;

    function scrub() {
      if (!scrolling) return;
      const ridden = stage.getBoundingClientRect().top - run.getBoundingClientRect().top;
      render(scrolled.poseAt(clamp01(ridden / travel) * scrolled.total));
    }

    function centre() {
      if (!scrolling || !wide.matches) { stage.style.removeProperty('--weeks-center'); return; }
      const chrome = WS && WS.chromeOffset ? WS.chromeOffset() : 0;
      const view = WS && WS.stableViewportH ? WS.stableViewportH() : document.documentElement.clientHeight;
      stage.style.setProperty('--weeks-center', Math.max(8, Math.round((view - chrome - stage.offsetHeight) / 2)) + 'px');
    }

    function seek(i) {
      if (i < 0) return;
      if (scrolling) {
        const t = scrolled.at[i] + scrolled.tr[i] + LAND * scrolled.dw[i];
        const pinnedAt = parseFloat(getComputedStyle(stage).top) || 0;
        const y = window.scrollY + run.getBoundingClientRect().top - pinnedAt + t / scrolled.total * travel;
        window.scrollTo({ top: Math.round(y), behavior: 'smooth' });
        return;
      }
      started = true; ended = false; userPaused = true;
      easeTo(played.at[i] + played.tr[i]);
      sync();
    }

    function measure() {
      if (scrolls) {
        travel = run.offsetHeight - stage.offsetHeight;
        const next = travel > 4;
        if (next !== scrolling) {
          scrolling = next;
          root.classList.toggle('is-scrolled', scrolling);
          if (!scrolling) rewind();
        }
        centre();
        scrub();
      }
      followShown();
      watch();
    }

    if (scrolls) window.addEventListener('scroll', WS && WS.rafThrottle ? WS.rafThrottle(scrub) : scrub, { passive: true });
    if (WS && WS.viewport && WS.viewport.onChange) WS.viewport.onChange(measure);
    if (scrolls && document.fonts && document.fonts.ready) document.fonts.ready.then(measure);

    render(played.poseAt(0));
    sync();
    measure();

    root.classList.add('is-live');
  }

  Array.prototype.forEach.call(document.querySelectorAll('[data-weeks-run]'), root => {
    try { start(root); } catch (error) {
      root.classList.remove('is-live', 'is-scrolled', 'is-seek', 'is-rest');
      document.documentElement.classList.add('weeks-run-off');
      setTimeout(() => { throw error; }, 0);
    }
  });
})();
