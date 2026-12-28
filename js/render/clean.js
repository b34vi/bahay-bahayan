// Floor dirt (C1 plate look): dust specks, more by the walls; 2x2 mud prints; spills and a wrapper when filthy.
// Drawn on floor tiles under walls and people, on the art-pixel grid. No allocation per frame.
(function () {
  var B = window.BRGY, cfg = B.cfg, W = B.World, K = B.Clean, COLS = cfg.cols, TS = cfg.tile, AP = TS / 16;
  function h(a, b) { var x = Math.imul(a * 374761393 + b * 668265263, 1274126177); x ^= x >>> 13; return ((Math.imul(x, 1103515245) >>> 0) % 10007) / 10007; }
  function wallBy(x, y) { return (W.inb(x, y) && W.wall[y * COLS + x] && W.wall[y * COLS + x] !== W.DOOR) ? 1 : 0; }
  B.CleanR = {
    draw: function (ctx, tx0, tx1, ty0, ty1) {
      var x, y, i, d, p, n, k, ax, ay, edge, wx, wy;
      for (y = ty0; y < ty1; y++) for (x = tx0; x < tx1; x++) {
        i = y * COLS + x; d = K.dirt[i]; p = K.prints[i];
        if (!W.floor[i] || (d < 0.04 && p < 0.05)) continue;
        wx = x * TS; wy = y * TS;
        edge = wallBy(x - 1, y) + wallBy(x + 1, y) + wallBy(x, y - 1) + wallBy(x, y + 1);
        n = Math.floor(d * 16 * (1 + edge * 0.5));
        ctx.fillStyle = 'rgba(112,92,66,0.6)';
        for (k = 0; k < n; k++) {
          ax = Math.floor(h(i, k) * 16); ay = Math.floor(h(k, i + 7) * 16);
          if (edge) {                                         // pull specks toward the wall sides
            if (wallBy(x - 1, y) && h(i + 3, k) < 0.5) ax = ax >> 2;
            if (wallBy(x + 1, y) && h(i + 4, k) < 0.5) ax = 15 - (ax >> 2);
            if (wallBy(x, y - 1) && h(i + 5, k) < 0.5) ay = ay >> 2;
          }
          ctx.fillRect(wx + ax * AP, wy + ay * AP, AP, AP);
        }
        if (p > 0.05) {                                       // two prints per tile, a step apart
          ctx.fillStyle = 'rgba(78,54,32,' + Math.min(0.85, p).toFixed(2) + ')';
          for (k = 0; k < 2; k++) {                          // a foot: 2 px ball, a gap, a 1 px heel; left and right a step apart
            ax = 4 + k * 5 + Math.floor(h(i, 30 + k) * 2); ay = 3 + k * 6 + Math.floor(h(i, 40 + k) * 2);
            ctx.fillRect(wx + ax * AP, wy + ay * AP, AP * 2, AP);
            ctx.fillRect(wx + ax * AP, wy + (ay + 1) * AP, AP, AP);
            ctx.fillRect(wx + (ax + (k ? 1 : 0)) * AP, wy + (ay + 3) * AP, AP, AP);
          }
        }
        if (d > 0.75 && h(i, 99) < 0.45) {                    // spill
          ax = 3 + Math.floor(h(i, 50) * 9); ay = 3 + Math.floor(h(i, 51) * 9);
          ctx.fillStyle = 'rgba(96,74,48,0.6)';
          ctx.fillRect(wx + ax * AP, wy + ay * AP, AP * 3, AP); ctx.fillRect(wx + (ax + 1) * AP, wy + (ay + 1) * AP, AP * 2, AP);
          if (h(i, 77) < 0.35) {                              // a wrapper
            ctx.fillStyle = '#ce362c'; ctx.fillRect(wx + (ax + 5) * AP, wy + (ay + 3) * AP, AP, AP);
            ctx.fillStyle = '#e6e6dc'; ctx.fillRect(wx + (ax + 6) * AP, wy + (ay + 3) * AP, AP, AP);
          }
        }
      }
    }
  };
})();
