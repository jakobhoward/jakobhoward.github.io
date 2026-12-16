

(function() {
  'use strict';

  if (window.VideoFacade) return;

  var HOST = 'https://www.youtube-nocookie.com';

  function mount(btn, opts) {
    if (!btn || btn.dataset.mounted) return null;
    btn.dataset.mounted = '1';
    var start = Math.max(0, Math.floor((opts && opts.start) || 0));
    var query = ['autoplay=1', 'playsinline=1', 'rel=0'];
    if (start) query.push('start=' + start);

    var end = Math.floor(Number(btn.dataset.end) || 0);
    if (end > start) query.push('end=' + end);
    if (btn.hasAttribute('data-api')) query.push('enablejsapi=1', 'origin=' + encodeURIComponent(location.origin));
    var iframe = document.createElement('iframe');

    iframe.src = HOST + '/embed/' + encodeURIComponent(btn.dataset.videoId || '') + '?' + query.join('&');

    iframe.setAttribute('referrerpolicy', 'strict-origin-when-cross-origin');
    iframe.setAttribute('allow', 'accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; fullscreen');
    iframe.setAttribute('sandbox', 'allow-scripts allow-same-origin allow-presentation allow-popups allow-popups-to-escape-sandbox');
    iframe.setAttribute('allowfullscreen', '');
    iframe.title = btn.getAttribute('aria-label') || 'Video';

    var shell = document.createElement('div');
    shell.className = 'video-embed is-loading';
    var poster = btn.querySelector('img');
    var glyph = btn.querySelector('.video-facade-play');

    var back = [poster, glyph].filter(Boolean).map(function(el) {
      var spot = document.createComment('');
      el.before(spot);
      shell.appendChild(el);
      return { el: el, spot: spot };
    });
    shell.appendChild(iframe);
    var shown = function() { shell.classList.remove('is-loading'); };
    iframe.addEventListener('load', shown, { once: true });
    setTimeout(shown, 10000);
    btn.replaceWith(shell);
    mounted.set(iframe, { btn: btn, shell: shell, back: back });

    iframe.focus({ preventScroll: true });
    shell.dispatchEvent(new CustomEvent('videofacade:mount', { bubbles: true, detail: { iframe: iframe, start: start } }));
    return iframe;
  }

  var mounted = new WeakMap();

  function unmount(iframe) {
    var m = iframe && mounted.get(iframe);
    if (!m) return null;
    mounted.delete(iframe);
    var hadFocus = m.shell.contains(document.activeElement) || document.activeElement === iframe;
    m.back.forEach(function(b) { b.spot.replaceWith(b.el); });
    delete m.btn.dataset.mounted;
    m.shell.replaceWith(m.btn);
    if (hadFocus) m.btn.focus({ preventScroll: true });
    return m.btn;
  }

  document.addEventListener('click', function(e) {
    var btn = e.target.closest('.video-facade');
    if (btn) mount(btn);
  });

  window.VideoFacade = { mount: mount, unmount: unmount, host: HOST };
})();
