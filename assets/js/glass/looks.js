

(function () {
  'use strict';

  var LG = window.LiquidGlass;
  if (!LG) return;

  var INK = [16 / 255, 16 / 255, 30 / 255];

  var LOOKS = {
    hairline: {
      fine: true, bevel: 26, lens: 3.2, frost: 0.05, mag: 0.0001, thinRim: 0.1,
      dim: 0.94, tint: INK, tintAmt: 0.13, sat: 1.12, ceiling: 0.11, grade: 0.35,
      hair: 1, hairFocus: 5, hairAmbient: 0.05, hairBloom: 0.18, lightOff: 1.3,
      shadow: 0.42, shadowBlur: 36, shadowDrop: 12, grain: 0.014
    },
    frosted: {
      fine: true, bevel: 24, lens: 3, frost: 4.2, mag: 0.0001, clearRim: 1, thinRim: 0.1,
      dim: 0.9, tint: INK, tintAmt: 0.2, body: 0.07, sat: 0.95, ceiling: 0.11, grade: 0.35,
      hair: 0, hairFocus: 3, hairAmbient: 0.03, lightOff: 1.3,
      shadow: 0.46, shadowBlur: 38, shadowDrop: 12, grain: 0.03
    },
    prism: {
      fine: true, bevel: 28, lens: 3.2, frost: 0.05, mag: 0.0001, thinRim: 0.2, prism: 0.8,
      dim: 0.94, tint: INK, tintAmt: 0.13, sat: 1.3, ceiling: 0.11, grade: 0.35,
      hair: 1, hairFocus: 3, hairAmbient: 0.04, hairBloom: 0.3, hairBack: 0.3, lightOff: 1.3,
      shadow: 0.42, shadowBlur: 36, shadowDrop: 12, grain: 0.014
    }
  };

  LG.look = function (name, over) {
    var base = LOOKS[name] || LOOKS.hairline, r = {}, k;
    for (k in base) r[k] = base[k];
    for (k in over || {}) r[k] = over[k];
    return r;
  };
  LG.look.names = Object.keys(LOOKS);
  LG.look.paper = function (r) {
    r.tint = [1, 1, 1]; r.tintAmt = 0.16; r.dim = 1; r.body = 0.04;
    r.ceiling = 0; r.floor = 0.5; r.shadow = Math.min(r.shadow, 0.16);
    r.lightColor = null; r.lightFromBackdrop = false;
    return r;
  };
})();
