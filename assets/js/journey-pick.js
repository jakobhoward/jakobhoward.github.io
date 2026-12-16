

(() => {

  try { document.querySelectorAll('.journey[data-pick]').forEach(start); } catch (err) {
    document.documentElement.classList.add('journey-pick-off');
    throw err;
  }

  function start(root) {
    const stages = [...root.querySelectorAll('.journey-stage')];
    const triggers = stages.map(s => s.querySelector('.journey-pick'));
    if (!stages.length || triggers.some(t => !t)) return;
    const ours = stages.findIndex(s => s.classList.contains('journey-stage--ours'));
    const pick = (i, focus) => {
      if (i !== Math.max(ours, 0)) root.classList.add('journey--browsed');
      stages.forEach((s, k) => {
        s.classList.toggle('is-picked', k === i);
        triggers[k].setAttribute('aria-expanded', String(k === i));
      });
      root.dataset.picked = String(i);
      if (focus) triggers[i].focus();
    };
    const step = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 };
    triggers.forEach((t, i) => {
      t.addEventListener('click', () => pick(i));
      t.addEventListener('keydown', e => {
        const d = step[e.key];
        if (!d) return;
        e.preventDefault();
        pick((i + d + stages.length) % stages.length, true);
      });
      if (root.hasAttribute('data-pick-hover')) {
        stages[i].addEventListener('pointerenter', e => { if (e.pointerType === 'mouse') pick(i); });
      }
    });
    root.classList.add('journey--live');
    pick(Math.max(ours, 0));
    const hint = root.querySelector('.journey-hint');
    if (!hint) return;
    if (!('IntersectionObserver' in window)) { hint.classList.add('is-inked'); return; }
    const inkIo = new IntersectionObserver(entries => {
      if (!entries.some(e => e.isIntersecting)) return;
      hint.classList.add('is-inked');
      inkIo.unobserve(hint);
    }, { threshold: 1 });
    inkIo.observe(hint);

    document.addEventListener('motion:replay', () => { hint.classList.remove('is-inked'); inkIo.observe(hint); });
  }
})();
