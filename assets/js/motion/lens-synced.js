

(function () {
  'use strict';

  var WS = window.WalkthroughShared;
  if (!WS) throw new Error('walkthrough-shared.js must load before motion/lens-synced.js');
  if (!window.LensCopy) throw new Error('motion/lens-copy.js must load before motion/lens-synced.js');
  var clamp = WS.clamp;

  var CORNER_PX = 8;

  var DROP_MS = 400;

  function create(ctx) {
    var screen = ctx.phoneScreen;
    var made = null, shadow = null, dropTimer = 0;

    function drop() {
      dropTimer = 0;
      if (made) made.destroy();
      made = null;
      if (shadow && shadow.parentNode) shadow.parentNode.removeChild(shadow);
      shadow = null;
    }

    function show(page, transform, l, t, w, h, lift) {
      if (!screen || !page || !(w > 0 && h > 0)) { hide(); return; }
      if (dropTimer) { clearTimeout(dropTimer); dropTimer = 0; }
      if (!made) {

        shadow = document.createElement('div');
        shadow.className = 'wt-lens-shadow';
        shadow.setAttribute('aria-hidden', 'true');
        screen.appendChild(shadow);
        made = window.LensCopy.create(screen, page);
      }
      made.sync();
      made.copy.style.transformOrigin = '0 0';
      made.copy.style.transform = transform;
      made.wrap.style.clipPath = 'path("' + window.LensCopy.roundRect(l, t, l + w, t + h, CORNER_PX, CORNER_PX) + '")';
      made.wrap.classList.add('is-open');
      shadow.style.left = l + 'px';
      shadow.style.top = t + 'px';
      shadow.style.width = w + 'px';
      shadow.style.height = h + 'px';
      shadow.style.opacity = String(clamp(lift, 0, 1));
    }

    function hide() {
      if (!made || dropTimer) return;
      made.wrap.classList.remove('is-open');
      if (shadow) shadow.style.opacity = '0';
      dropTimer = setTimeout(drop, DROP_MS);
    }

    function destroy() {
      if (dropTimer) clearTimeout(dropTimer);
      drop();
    }

    return { show: show, hide: hide, destroy: destroy };
  }

  window.LensSynced = { create: create };
})();
