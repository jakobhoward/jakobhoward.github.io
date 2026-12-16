

(function() {
  'use strict';

  const PINNED = ['left', 'top', 'width', 'height', 'zIndex'];
  const CLIPS = ['--clip-t', '--clip-r', '--clip-b', '--clip-l'];
  const SIGHT_PX = 160;
  const STAGGER_CAP_MS = 200;

  const canMove = () => !!window.GridMotion && !window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const inSight = r => r.bottom > -SIGHT_PX && r.top < window.innerHeight + SIGHT_PX;

  function token(el, prop) {
    const v = getComputedStyle(el).getPropertyValue(prop).trim();
    return (parseFloat(v) || 0) * (/\ds$/.test(v) ? 1000 : 1);
  }

  function create(folder) {
    const own = sel => folder.querySelector(`:scope > ${sel}`);
    const face = own('.folder-face');
    const box = own('.folder-members');
    const panel = own('.folder-panel');
    const rows = [own('.folder-head'), own('.folder-foot')].filter(Boolean);
    let ending = null;
    let riding = [];

    const isOpen = () => folder.classList.contains('is-open');
    const isFolding = () => folder.classList.contains('is-folding');

    function parts() {
      return [...box.children]
        .flatMap(el => (el.classList.contains('is-dissolved')
          ? [...el.querySelectorAll(':scope > .folder-members > .project-card')] : [el]))
        .filter(el => el.style.display !== 'none');
    }

    const link = () => {
      const first = parts()[0];
      return first && first.querySelector('.card-link');
    };

    function seat(i, at) {
      const k = Math.min(i, 2);
      if (!k) return { left: at.left, top: at.top, width: at.width };
      const inset = at.width * token(folder, `--folder-inset-${k}`) / 100;
      return { left: at.left + inset, bottom: at.bottom + token(folder, `--folder-peek-${k}`), width: at.width - 2 * inset };
    }

    function pin(el, at, cell) {
      el.style.left = `${at.left - cell.left}px`;
      el.style.top = `${at.top - cell.top}px`;
      el.style.width = `${at.width}px`;
      el.style.height = `${at.height}px`;
    }

    const ride = (el, to, from) => el.style.setProperty('--ride', window.GridMotion.offset(to, from) || 'none');

    function clip(at, hole) {
      [hole.top - at.top, at.right - hole.right, at.bottom - hole.bottom, hole.left - at.left]
        .forEach((gap, i) => folder.style.setProperty(CLIPS[i], `${Math.max(0, gap)}px`));
    }

    function settle() {
      clearTimeout(ending);
      ending = null;
      folder.classList.remove('is-opening', 'is-folding');
      CLIPS.forEach(v => folder.style.removeProperty(v));
      [face, panel, ...rows, ...riding].filter(Boolean).forEach(el => {
        PINNED.forEach(side => { el.style[side] = ''; });
        el.style.removeProperty('--ride');
        el.classList.remove('is-riding', 'is-first', 'is-far');
      });
      riding = [];
    }

    const pace = extra => ({ ms: token(folder, '--folder-move'), ease: getComputedStyle(folder).getPropertyValue('--folder-ease').trim() || 'ease', ...extra });

    function open({ instant = false, then = () => {} } = {}) {
      warm();
      settle();
      if (instant || !canMove()) {
        folder.classList.add('is-open');
        then();
        return;
      }

      const from = face.getBoundingClientRect();
      const stagger = token(folder, '--folder-stagger');
      const origins = new Map();
      const how = pace({ delays: new Map() });
      let last = 0;
      window.GridMotion.run(() => {
        folder.classList.add('is-open', 'is-opening');
        then();
        const out = parts().map(el => [el, el.getBoundingClientRect()]);
        let i = 0;
        out.forEach(([el, rest]) => {
          if (!inSight(rest)) return origins.set(el, null);
          origins.set(el, seat(i, from));
          how.delays.set(el, last = Math.min(i++ * stagger, STAGGER_CAP_MS));
        });

        pin(face, from, folder.getBoundingClientRect());
        face.style.height = '';
        if (out.length) ride(face, out[0][1], from);
        if (panel) clip(panel.getBoundingClientRect(), from);
      }, origins, how);
      ending = setTimeout(settle, how.ms + last + 40);
    }

    function stand() {
      return new Map([...parts(), ...rows, panel].filter(Boolean).map(el => [el, el.getBoundingClientRect()]));
    }

    function fold({ instant = false, then = () => {}, was } = {}) {
      settle();
      if (instant || !canMove()) {
        folder.classList.remove('is-open');
        then();
        return;
      }
      const gathers = !isOpen();
      const stood = was || stand();
      const origins = new Map();
      const how = pace();
      window.GridMotion.run(() => {
        folder.classList.remove('is-open');
        folder.classList.add('is-folding');
        then();
        const cell = folder.getBoundingClientRect();
        let first = null;
        let n = 0;
        riding = parts();
        riding.forEach(el => {
          const at = stood.get(el);
          if (!at || !inSight(at)) return el.classList.add('is-far');
          el.classList.add('is-riding');
          el.classList.toggle('is-first', !first);
          first = first || at;
          pin(el, at, cell);
          el.style.zIndex = Math.max(1, 4 - n);
          ride(el, seat(n++, cell), at);
        });
        [panel, ...rows].filter(Boolean).forEach(el => {
          if (stood.has(el)) pin(el, stood.get(el), cell);
          else el.classList.add('is-far');
        });
        if (panel && stood.has(panel)) clip(stood.get(panel), cell);

        origins.set(face, (!gathers && first) || cell);
      }, origins, how);
      ending = setTimeout(settle, how.ms + 40);
    }

    const WARM_PARTS = 9;
    function warm() {
      [...parts().slice(0, WARM_PARTS), ...rows, panel].filter(Boolean).forEach(el => {
        el.querySelectorAll('img[loading="lazy"]').forEach(img => {
          img.loading = 'eager';
          if (img.decode) img.decode().catch(() => {});
        });
      });
    }

    return { isOpen, isFolding, open, fold, stand, settle, warm, link, parts };
  }

  const known = new WeakMap();
  window.FolderMotion = {
    canMove,
    of(folder) {
      if (!known.has(folder)) known.set(folder, create(folder));
      return known.get(folder);
    }
  };
})();
