

(function() {
  'use strict';

  const PF = window.ProjectFilters;
  const Kit = window.FilterModel;
  const grid = document.querySelector('.projects-grid');
  const shell = document.getElementById('industry-folder');
  if (!PF || !Kit || !window.FolderMotion || !grid || !shell) return;

  const TILES = 4;
  const BAR_GAP_PX = 24;

  const home = [...grid.children];
  const dataOf = new Map(PF.cardData.map(d => [d.el, d]));
  const notes = JSON.parse((document.getElementById('industry-notes') || {}).textContent || '{}');

  let drawn = new Map();
  let asked = [];
  let openSlug = null;
  let beat = null;

  const isFolder = item => item.classList.contains('project-folder');
  const cardsOf = item => (isFolder(item) ? [...item.querySelectorAll(':scope > .folder-members > .project-card')] : [item]);
  const fits = (card, slug) => PF.matches(dataOf.get(card), { types: PF.state.types, industries: [slug], query: PF.state.query });
  const holds = slug => home.filter(item => cardsOf(item).some(card => fits(card, slug)));
  const countText = n => `${n} project${n === 1 ? '' : 's'}`;

  function setChildren(el, wanted) {
    wanted.forEach((child, i) => {
      if (el.children[i] !== child) el.insertBefore(child, el.children[i] || null);
    });
  }

  function make(slug) {
    const label = Kit.labelFor('industries', slug);
    const el = shell.content.firstElementChild.cloneNode(true);
    const find = sel => el.querySelector(sel);
    const id = `industry-${slug}`;
    const button = find('.folder-face .card-link');
    const folds = [...el.querySelectorAll('.folder-fold')];
    const box = find('.folder-members');

    find('.folder-face').id = `${id}-face`;
    find('.folder-head').id = `${id}-head`;
    box.id = id;
    el.querySelectorAll('.folder-name').forEach(name => { name.textContent = label; });
    el.querySelectorAll('.folder-note').forEach(note => {
      if (notes[slug]) note.textContent = notes[slug];
      else note.remove();
    });
    [button, ...folds].forEach(b => b.setAttribute('aria-controls', id));
    folds.forEach(b => b.setAttribute('aria-label', `${b.textContent.trim()} ${label}`));

    const f = { slug, el, box, button, motion: window.FolderMotion.of(el) };

    f.label = () => {
      const n = Kit.countFor({ industries: slug });
      el.querySelectorAll('.folder-count').forEach(count => { count.textContent = countText(n); });
      find('.folder-cta').textContent = { 1: 'Open', 2: 'See both' }[n] || `See all ${n}`;
      button.setAttribute('aria-label', `${label}, ${countText(n)}`);
      el.dataset.stack = Math.min(n, 3);
      [button, ...folds].forEach(b => b.setAttribute('aria-expanded', String(f.motion.isOpen())));
      cover(find('.folder-tiles'), slug);
    };

    button.addEventListener('click', () => {
      if (f.motion.isOpen() || beat) return;
      turnTo(f, { focus: true });
      el.dispatchEvent(new CustomEvent('archivefolder:open', { bubbles: true, detail: { id } }));
    });
    folds.forEach(b => b.addEventListener('click', () => putAway(f)));
    el.addEventListener('keydown', e => {
      if (e.key !== 'Escape' || !f.motion.isOpen()) return;
      e.preventDefault();
      putAway(f);
    });
    return f;
  }

  function cover(tiles, slug) {
    const art = holds(slug).slice(0, TILES).map(item => {
      const cards = cardsOf(item).filter(card => fits(card, slug));
      const from = isFolder(item) && cards.length < cardsOf(item).length ? cards[0] : item;
      return from.querySelector('.card-image img');
    }).filter(Boolean);
    const key = art.map(img => img.src).join(' ');
    if (tiles.dataset.key === key) return;
    tiles.dataset.key = key;
    tiles.replaceChildren(...art.map(img => {
      const tile = img.cloneNode();
      tile.alt = '';
      tile.loading = 'eager';
      return tile;
    }));
  }

  function lay(first, last) {
    const waiting = new Set(home);
    const order = [first, ...drawn.values()].filter((f, i, all) => f && all.indexOf(f) === i);
    order.forEach(f => {
      const inside = holds(f.slug).filter(item => waiting.delete(item));
      setChildren(f.box, inside);
    });
    const folders = [...[...drawn.values()].filter(f => f !== last), last].filter(Boolean);
    setChildren(grid, [...folders.map(f => f.el), ...home.filter(item => waiting.has(item))]);
  }

  function narrow(f) {
    [...f.box.children].filter(isFolder).forEach(item => cardsOf(item).forEach(card => {
      card.style.display = fits(card, f.slug) ? '' : 'none';
    }));
    if (window.ArchiveFolder) window.ArchiveFolder.sync();
  }

  function bringTop() {
    const top = grid.getBoundingClientRect().top;
    const bar = document.querySelector('.fs-sentence');
    const under = (parseFloat(getComputedStyle(bar || grid).top) || 0) + (bar ? bar.offsetHeight : 0) + BAR_GAP_PX;
    if (top >= under - BAR_GAP_PX && top < window.innerHeight * 0.5) return;
    window.scrollBy({ top: top - under, behavior: 'instant' });
  }

  const relabel = () => drawn.forEach(f => f.label());

  function stopBeat() {
    clearTimeout(beat);
    beat = null;
  }

  function show(f, { instant = false, focus = false } = {}) {
    stopBeat();
    const run = instant ? change => change() : window.GridMotion.run;
    run(() => {
      drawn.forEach(other => other !== f && other.motion.settle());
      lay(f, f);
      narrow(f);
      f.motion.open({ instant, then: relabel });
    });
    if (focus) {
      const link = f.motion.link();
      if (link) link.focus({ preventScroll: true });
    }
  }

  function turnTo(f, { instant = !window.FolderMotion.canMove(), gather = false, focus = false } = {}) {
    stopBeat();
    const out = [...drawn.values()].find(other => other.motion.isOpen());
    openSlug = f.slug;
    if (instant || (!out && !gather)) {
      if (out) out.motion.fold({ instant: true });
      show(f, { instant, focus });
      return;
    }
    window.GridMotion.run(() => {
      if (out) narrow(out);
      const was = out && out.motion.stand();
      lay(out || f, f);
      bringTop();
      if (out) out.motion.fold({ was, then: relabel });
      else f.motion.fold({ was: new Map(f.motion.parts().map(el => [el, window.GridMotion.stood(el)])), then: relabel });
    });
    f.motion.warm();
    const wait = parseFloat(getComputedStyle(f.el).getPropertyValue('--folder-beat')) || 0;
    beat = setTimeout(() => show(f, { focus }), wait);
  }

  function putAway(f) {
    if (!f.motion.isOpen()) return;
    stopBeat();
    openSlug = null;
    f.motion.fold({ then: () => { relabel(); bringTop(); } });
    f.button.focus({ preventScroll: true });
  }

  function remove(folders) {
    folders.forEach(f => { f.motion.settle(); f.el.remove(); });
  }

  function follow({ instant } = {}) {
    const here = PF.state.industries.filter(slug => holds(slug).length);
    const fresh = here.filter(slug => !asked.includes(slug));
    const before = drawn;
    asked = [...PF.state.industries];
    drawn = new Map(here.map(slug => [slug, before.get(slug) || make(slug)]));
    const gone = [...before.values()].filter(f => !drawn.has(f.slug));

    if (!here.length) {
      stopBeat();
      openSlug = null;
      setChildren(grid, home);
      remove(gone);
      return;
    }
    const gather = !before.size;
    const lost = !!openSlug && !drawn.has(openSlug);
    const next = fresh.length ? fresh[fresh.length - 1] : gather || lost ? here[here.length - 1] : openSlug;
    const f = drawn.get(next);
    if (next !== openSlug) {

      if (gone.length) lay(f, f);
      remove(gone);
      turnTo(f, { instant, gather });
      return;
    }

    lay(f, f);
    remove(gone);
    if (f) narrow(f);
    relabel();
  }

  grid.addEventListener('projectfilters:apply', () => follow());
  follow({ instant: true });
})();
