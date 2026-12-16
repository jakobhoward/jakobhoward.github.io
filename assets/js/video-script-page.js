

(function () {
  'use strict';

  if (!window.VideoClock) return;
  const root = document.querySelector('[data-vsp-play]');
  const player = root && root.querySelector('[data-vsp-player]');
  const sheet = root && root.querySelector('.vsp-sheet');
  if (!player || !sheet) return;

  const HOLD_MS = 12000;
  const SETTLE_MS = 900;
  const BAND = [0.18, 0.72];
  const reduce = window.matchMedia('(prefers-reduced-motion: reduce)');

  let ownScrollAt = -Infinity;
  let holdUntil = 0;

  function roomTop() {
    const header = document.querySelector('.site-header');
    let top = header ? Math.max(0, header.getBoundingClientRect().bottom) : 0;
    const dock = player.getBoundingClientRect();
    if (dock.left < sheet.getBoundingClientRect().right - 1 && dock.top <= top + 2) top = Math.max(top, dock.bottom);
    return top;
  }

  function follow(word) {
    if (!word || reduce.matches || performance.now() < holdUntil) return;
    const top = roomTop();
    const room = window.innerHeight - top;
    const r = word.getBoundingClientRect();
    if (r.top >= top + room * BAND[0] && r.bottom <= top + room * BAND[1]) return;
    ownScrollAt = performance.now();
    window.scrollTo({ top: window.scrollY + r.top - (top + room * 0.3), behavior: 'smooth' });
  }

  window.addEventListener('scroll', () => {
    if (performance.now() - ownScrollAt > SETTLE_MS) holdUntil = performance.now() + HOLD_MS;
  }, { passive: true });

  window.VideoClock.watch(player, {
    id: 'vsp-player',
    lines: window.VideoClock.linesIn(sheet),
    marks: () => !reduce.matches,
    onWord: follow,
    onState: playing => {
      root.classList.toggle('is-playing', playing);
      if (playing) holdUntil = 0;
    },
    onEnded: () => root.classList.remove('is-playing')
  });
})();
