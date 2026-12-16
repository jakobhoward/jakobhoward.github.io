

(function() {
  'use strict';

  var folders = [].slice.call(document.querySelectorAll('.project-folder'));
  if (!folders.length) return;

  var SETTLE_MS = 450;
  var INTENT_MS = 100;

  var navType = (function() {
    try {
      var nav = performance.getEntriesByType('navigation')[0];
      return nav ? nav.type : 'navigate';
    } catch (e) { return 'navigate'; }
  })();

  function setHash(hash) {
    var url = window.location.pathname + window.location.search + (hash ? '#' + hash : '');
    try { history.replaceState(history.state, '', url); } catch (e) {   }
  }

  var syncs = [];
  window.ArchiveFolder = { sync: function() { syncs.forEach(function(sync) { sync(); }); } };

  folders.forEach(function(folder) {
    var id = folder.getAttribute('data-folder');
    var face = folder.querySelector('.folder-face');
    var button = face && face.querySelector('.card-link');
    var box = folder.querySelector('.folder-members');
    var folds = [].slice.call(folder.querySelectorAll('.folder-fold'));
    var members = box ? [].slice.call(box.children).filter(function(el) {
      return el.classList.contains('project-card');
    }) : [];
    if (!id || !button || !box || members.length < 2) return;
    var grid = folder.closest('.projects-grid');
    var motion = window.FolderMotion.of(folder);

    function isOpen() { return motion.isOpen(); }

    function isSplit() {
      var PF = window.ProjectFilters;
      return !!(PF && PF.state.query.trim()) || members.some(function(m) { return m.style.display === 'none'; });
    }

    function sync() {
      var open = isOpen();
      var split = isSplit();

      if (split) motion.settle();
      folder.classList.toggle('is-dissolved', split);
      button.setAttribute('aria-expanded', String(open));
      folds.forEach(function(f) { f.setAttribute('aria-expanded', String(open)); });
    }
    syncs.push(sync);

    function announce() {
      folder.dispatchEvent(new CustomEvent('archivefolder:open', { bubbles: true, detail: { id: id } }));
    }

    function isDissolved() { return folder.classList.contains('is-dissolved'); }

    function open(opts) {
      opts = opts || {};
      if (isOpen() || motion.isFolding()) return;
      motion.open({ instant: opts.instant || isDissolved(), then: sync });
      setHash(box.id);
      if (opts.scroll && !isDissolved()) bringIntoView();
      if (opts.focus) {

        var link = motion.link();
        if (link) link.focus({ preventScroll: true });
      }
    }

    function bringIntoView() {
      var top = folder.getBoundingClientRect().top;
      if (top >= 0 && top < window.innerHeight * 0.5) return;
      folder.scrollIntoView({ block: 'start', behavior: 'auto' });
      requestAnimationFrame(function() {
        var bar = document.querySelector('.fs-sentence');
        if (!bar) return;
        var under = bar.getBoundingClientRect().bottom + 24 - folder.getBoundingClientRect().top;
        if (under > 0) window.scrollBy(0, -under);
      });
    }

    function close(opts) {
      opts = opts || {};
      if (!isOpen() || motion.isFolding()) return;
      motion.fold({ instant: opts.instant || isDissolved(), then: sync });
      setHash('');
      if (opts.focus) button.focus({ preventScroll: true });
    }

    folder.archiveFolderShow = function() { if (!isDissolved()) open({ instant: true }); };

    var warmed = false;
    var intent = null;
    function warm() {
      if (intent) { clearTimeout(intent); intent = null; }
      if (warmed) return;
      warmed = true;
      motion.warm();
    }
    face.addEventListener('pointerenter', function() {
      if (!warmed && !intent) intent = setTimeout(warm, INTENT_MS);
    });
    face.addEventListener('pointerleave', function() {
      if (intent) { clearTimeout(intent); intent = null; }
    });
    face.addEventListener('focusin', warm);
    face.addEventListener('touchstart', warm, { passive: true });

    button.addEventListener('click', function() {
      if (isOpen()) return;
      open({ focus: true });
      announce();
    });
    folds.forEach(function(f) {
      f.addEventListener('click', function() { close({ focus: true }); });
    });
    folder.addEventListener('keydown', function(e) {
      if (e.key !== 'Escape' || !isOpen() || isDissolved()) return;
      e.preventDefault();
      e.stopPropagation();
      close({ focus: true });
    });
    if (grid) grid.addEventListener('projectfilters:apply', sync);
    window.addEventListener('hashchange', function() {
      if (window.location.hash === '#' + box.id) open({ instant: true, scroll: true });
      else if (isOpen()) close({ instant: true });
    });

    var marks = [].slice.call(face.querySelectorAll('.folder-roll-item[data-count-mark]'));
    var settle = null;

    face.addEventListener('cardcount:start', function() {
      if (settle) { clearTimeout(settle); settle = null; }
      marks.forEach(function(item) { item.classList.remove('is-lit'); });
      folder.classList.add('is-counting');
    });

    face.addEventListener('cardcount:progress', function(e) {
      var shown = e.detail ? e.detail.fraction : 0;
      marks.forEach(function(item) {
        if (!item.classList.contains('is-lit') &&
            shown >= parseFloat(item.getAttribute('data-count-mark')) - 1e-4) {
          item.classList.add('is-lit');
        }
      });
    });

    face.addEventListener('cardcount:end', function() {
      marks.forEach(function(item) { item.classList.add('is-lit'); });
      settle = setTimeout(function() {
        folder.classList.remove('is-counting');
        settle = null;
      }, SETTLE_MS);
    });

    if (window.location.hash === '#' + box.id) {
      var fresh = navType === 'navigate';
      open({ instant: true, scroll: fresh });
      if (fresh) document.addEventListener('DOMContentLoaded', announce);
    }
    sync();
  });
})();
