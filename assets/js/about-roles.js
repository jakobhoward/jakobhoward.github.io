

(function () {
  'use strict';

  var root = document.querySelector('[data-roles]');
  if (!root || !root.animate) return;
  if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;

  var items = Array.prototype.slice.call(root.querySelectorAll('li'));
  var line = root.querySelector('.about-role');
  var word = root.querySelector('[data-roles-word]');
  if (!items.length || !line || !word) return;

  var RAMP_ROLES = 5;
  var START_MS = 450;
  var TYPE_MS = [26, 17];
  var HOLD_MS = [220, 150];
  var RISE_MS = [560, 470];
  var NEXT_MS = [160, 105];
  var END_MS = 700;
  var RISE_EASE = 'cubic-bezier(0.22, 1, 0.36, 1)';

  var finished = line.innerHTML;
  var finalWord = word.textContent;
  var done = false;
  var timers = [];
  var observer = null;

  function wait(ms) {
    return new Promise(function (resolve) { timers.push(window.setTimeout(resolve, ms)); });
  }

  function pace(beat, i) {
    var t = Math.min(1, i / Math.max(1, Math.min(RAMP_ROLES, items.length - 1)));
    return beat[0] + (beat[1] - beat[0]) * t * t * (3 - 2 * t);
  }

  var tail = document.createElement('span');
  while (word.nextSibling) tail.appendChild(word.nextSibling);
  var tailText = tail.textContent;
  var caret = document.createElement('span');
  caret.className = 'about-role-caret';

  var typed = document.createElement('span');

  var spoken = document.createElement('span');
  spoken.className = 'visually-hidden';
  spoken.textContent = line.textContent + tailText;
  var shown = document.createElement('span');
  shown.setAttribute('aria-hidden', 'true');
  while (line.firstChild) shown.appendChild(line.firstChild);
  shown.appendChild(tail);
  line.appendChild(spoken);
  line.appendChild(shown);

  word.textContent = '';
  word.appendChild(typed);
  word.appendChild(caret);
  word.classList.add('is-empty');
  tail.textContent = '';
  root.classList.add('is-playing');

  function holdHeight() {
    typed.textContent = finalWord;
    tail.textContent = tailText;
    line.style.minHeight = line.getBoundingClientRect().height + 'px';
    typed.textContent = '';
    tail.textContent = '';
  }

  function type(target, text, ms) {
    var i = 0;
    function next() {
      if (done) return Promise.resolve();
      target.textContent = text.slice(0, ++i);
      if (target === typed) word.classList.remove('is-empty');
      return i < text.length ? wait(ms).then(next) : Promise.resolve();
    }
    return next();
  }

  function rise(item, text, ms) {
    var box = root.getBoundingClientRect();
    caret.remove();
    var from = word.getBoundingClientRect();
    var to = item.getBoundingClientRect();
    var scale = parseFloat(getComputedStyle(item).fontSize) / parseFloat(getComputedStyle(word).fontSize);
    var flyer = document.createElement('span');
    flyer.className = 'about-role-flyer';
    flyer.setAttribute('aria-hidden', 'true');
    flyer.textContent = text;
    flyer.style.left = (from.left - box.left) + 'px';
    flyer.style.top = (from.top - box.top) + 'px';
    root.appendChild(flyer);
    typed.textContent = '';
    word.appendChild(caret);
    word.classList.add('is-empty');
    return flyer.animate([
      { transform: 'translate(0, 0) scale(1)' },
      { transform: 'translate(' + (to.left - from.left) + 'px, ' + (to.top - from.top) + 'px) scale(' + scale + ')' }
    ], { duration: ms, easing: RISE_EASE, fill: 'forwards' }).finished.then(function () {
      item.classList.add('is-in');
      flyer.remove();
    }, function () {   });
  }

  function finish() {
    if (done) return;
    done = true;
    timers.forEach(window.clearTimeout);
    Array.prototype.forEach.call(root.querySelectorAll('.about-role-flyer'), function (flyer) { flyer.remove(); });
    line.innerHTML = finished;
    line.style.minHeight = '';
    root.classList.remove('is-playing');
    root.removeEventListener('pointerdown', finish);
    document.removeEventListener('keydown', onKey);
    document.removeEventListener('visibilitychange', onHide);
    window.removeEventListener('resize', finish);
    if (observer) observer.disconnect();
  }

  function sweep() {
    items.forEach(function (item, i) { item.style.setProperty('--i', i); });
    var landed = root.querySelector('[data-roles-word]');
    if (landed) landed.style.setProperty('--i', items.length);
    root.classList.add('is-swept');
  }

  function onKey(event) { if (event.key === 'Escape') finish(); }
  function onHide() { if (document.hidden) finish(); }

  function play(i) {
    if (done) return;
    if (i === items.length) {
      type(typed, finalWord, pace(TYPE_MS, i)).then(function () {
        shown.appendChild(caret);
        return type(tail, tailText, pace(TYPE_MS, i));
      }).then(function () {
        return wait(END_MS);
      }).then(function () {
        if (done) return;
        finish();
        sweep();
      });
      return;
    }
    var text = items[i].textContent;
    type(typed, text, pace(TYPE_MS, i)).then(function () { return wait(pace(HOLD_MS, i)); }).then(function () {
      if (done) return;
      rise(items[i], text, pace(RISE_MS, i));
      wait(pace(NEXT_MS, i)).then(function () { play(i + 1); });
    });
  }

  root.addEventListener('pointerdown', finish);
  document.addEventListener('keydown', onKey);
  document.addEventListener('visibilitychange', onHide);
  window.addEventListener('resize', finish);
  if ('IntersectionObserver' in window) {
    observer = new IntersectionObserver(function (entries) {
      if (!entries[entries.length - 1].isIntersecting) finish();
    });
    observer.observe(root);
  }

  var fonts = document.fonts && document.fonts.ready ? document.fonts.ready : Promise.resolve();
  Promise.race([fonts, wait(2000)]).then(function () {
    if (document.hidden) return finish();
    holdHeight();
    return wait(START_MS).then(function () { play(0); });
  });
}());
