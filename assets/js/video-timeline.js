

(function () {
  'use strict';

  if (window.VideoTimeline) return;

  function create(bar, opts) {
    const segs = [...bar.querySelectorAll('.vm-seg')];
    const starts = segs.map(s => (s.dataset.t == null ? NaN : Number(s.dataset.t)));
    const spans = segs.map(s => parseFloat(s.style.getPropertyValue('--span')) || 0);
    let place = -1;

    function setAt(i) {
      segs.forEach((s, k) => {
        s.classList.toggle('is-at', k === i);
        if (k === i) s.setAttribute('aria-current', 'true'); else s.removeAttribute('aria-current');
      });
    }

    function paint(i, p) {
      if (i !== place) {
        if (segs[place]) segs[place].style.removeProperty('--p');
        segs.forEach((s, k) => s.classList.toggle('is-past', k < i));
        place = i;
      }
      const seg = segs[i];
      if (!seg) return;
      const f = Math.max(0, Math.min(1, p));
      seg.style.setProperty('--p', f.toFixed(4));
      bar.style.setProperty('--head', `${(seg.offsetLeft + f * seg.offsetWidth).toFixed(1)}px`);
    }

    function paintTime(t) {
      let i = -1;
      starts.forEach((s, k) => { if (s <= t) i = k; });
      if (i < 0) return paint(0, 0);
      paint(i, spans[i] ? (t - starts[i]) / spans[i] : 1);
    }

    bar.addEventListener('click', e => {
      const seg = e.target.closest('.vm-seg');
      if (!seg) return;
      const k = segs.indexOf(seg);
      if (Number.isNaN(starts[k])) opts.onShow(k);
      else opts.onPlay(starts[k]);
    });

    return { setAt, paintTime, paintHold: paint };
  }

  window.VideoTimeline = { create };
})();
