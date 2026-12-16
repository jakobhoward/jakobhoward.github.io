

(function () {
  'use strict';

  if (!window.VideoFacade || window.VideoClock) return;

  const HOST = window.VideoFacade.host;
  const ENDED = 0, PLAYING = 1, BUFFERING = 3;
  const LINGER_S = 0.3;
  const LEAD_S = 0.15;

  function linesIn(root) {
    const lines = [];
    let words = [];
    const lastIn = host => { const ws = host.querySelectorAll('.vm-w'); return ws[ws.length - 1]; };
    root.querySelectorAll('.vm-w').forEach(w => {
      words.push(w);
      const host = w.parentElement.closest('[data-end]');
      const end = w.dataset.end != null ? w.dataset.end
        : host && lastIn(host) === w ? host.dataset.end : null;
      if (end == null) return;
      lines.push({ words, starts: words.map(x => Number(x.dataset.s)), end: Number(end) });
      words = [];
    });
    return lines;
  }

  function watch(player, opts) {
    const o = opts || {};
    const lines = o.lines || [];
    const marks = o.marks || (() => true);
    const call = (f, ...a) => { if (typeof f === 'function') f(...a); };

    let iframe = null;
    let live = false;
    let playing = false;
    let clockT = 0;
    let clockAt = 0;
    let rate = 1;
    let running = false;
    let said = null;
    let ticking = false;

    const now = () => clockT + (running ? ((performance.now() - clockAt) / 1000) * rate : 0);

    function wordAt(sec) {
      for (const l of lines) {
        if (sec < l.starts[0] || sec >= l.end + LINGER_S) continue;
        let k = 0;
        while (k + 1 < l.starts.length && l.starts[k + 1] <= sec) k++;
        return l.words[k];
      }
      return null;
    }

    function setWord(w) {
      if (w === said) return;
      if (said) said.classList.remove('is-said');
      if (w) w.classList.add('is-said');
      said = w;
      call(o.onWord, w);
    }

    const markWord = () => setWord(marks() ? wordAt(now() + LEAD_S) : null);

    function frame() {
      markWord();
      if (running) requestAnimationFrame(frame); else ticking = false;
    }

    function clock(t) {
      if (typeof t === 'number') { clockT = t; clockAt = performance.now(); }
      if (!lines.length) return;
      if (running && !ticking) { ticking = true; requestAnimationFrame(frame); } else markWord();
    }

    function send(func, args) {
      if (iframe && iframe.contentWindow) {
        iframe.contentWindow.postMessage(JSON.stringify({ event: 'command', func, args: args || [] }), HOST);
      }
    }

    function ended() {
      window.VideoFacade.unmount(iframe);
      iframe = null;
      live = playing = running = false;
      setWord(null);
      call(o.onEnded);
    }

    function playFrom(t) {
      if (!iframe) {
        iframe = window.VideoFacade.mount(player.querySelector('.video-facade'), { start: t });
      } else if (live) {
        send('seekTo', [t, true]);
        send('playVideo');
      } else {
        const url = new URL(iframe.src);
        url.searchParams.set('start', String(t));
        iframe.src = url.toString();
      }
    }

    document.addEventListener('videofacade:mount', e => {
      if (!player.contains(e.target)) return;
      iframe = e.detail.iframe;
      iframe.addEventListener('load', () => {
        let tries = 0;
        const hello = setInterval(() => {
          if (live || ++tries > 40 || !iframe || !iframe.contentWindow) { clearInterval(hello); return; }
          iframe.contentWindow.postMessage(JSON.stringify({ event: 'listening', id: o.id, channel: 'widget' }), HOST);
        }, 250);
      });
    });

    window.addEventListener('message', e => {
      if (!iframe || e.source !== iframe.contentWindow || e.origin !== HOST) return;
      let data;
      try { data = typeof e.data === 'string' ? JSON.parse(e.data) : e.data; } catch (err) { return; }
      if (!data || typeof data !== 'object') return;
      live = true;
      const info = data.info;
      if (info && typeof info.playbackRate === 'number' && info.playbackRate > 0) rate = info.playbackRate;
      if (info && info.playerState === ENDED) { ended(); return; }
      if (info && typeof info.playerState === 'number') {
        const was = playing;
        playing = info.playerState === PLAYING || info.playerState === BUFFERING;

        const runs = info.playerState === PLAYING;
        if (runs !== running) { clockT = now(); clockAt = performance.now(); running = runs; }
        if (playing !== was) call(o.onState, playing);
      }
      const t = info && info.currentTime;
      if (data.event === 'infoDelivery' && typeof t === 'number') call(o.onTime, t);
      if (data.event === 'infoDelivery' || data.event === 'onReady') clock(data.event === 'infoDelivery' ? t : undefined);
    });

    return { playFrom, live: () => live, playing: () => live && playing, time: now };
  }

  window.VideoClock = { watch, linesIn };
})();
