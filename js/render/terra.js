// Draws terraformed tiles over the baked ground (art/terra.png from claude/terra.py) and the order marks.
// Sheet rows: 0 ditch, 1 water in a ditch, 2 mud, 3 puddle, 4-6 fill (new, 1 day, 2 days), 7 bridge; row 8 stepping stones.
// Columns = neighbour mask (1 N, 2 E, 4 S, 8 W joined).
(function (B) {
  var cfg = B.cfg, W = B.World, TF = B.Terra, G = TF.G, COLS = cfg.cols, ROWS = cfg.rows, TS = cfg.tile, IMG = new Image();
  IMG.src = 'art/terra.png';
  var BR = new Image(); BR.src = 'art/bridge.png';           // claude/bake_bridge.py: rows ew / ns / stones, 32 px cells, tile at (8,8)
  var NB = [[0, -1, 1], [1, 0, 2], [0, 1, 4], [-1, 0, 8]];
  var MARK = ['', 'rgba(150,100,50,0.42)', 'rgba(110,80,40,0.42)', 'rgba(200,170,90,0.45)', 'rgba(150,150,140,0.45)'];
  function group(g) { return g === G.DITCH || g === G.DUG ? 1 : g === G.MUD || g === G.PUDDLE ? 2 : g === G.FILL ? 3 : 0; }
  function mask(x, y, gr, i) {
    var m = 0, k, xx, yy, j;
    for (k = 0; k < 4; k++) {
      xx = x + NB[k][0]; yy = y + NB[k][1];
      if (xx < 0 || yy < 0 || xx >= COLS || yy >= ROWS) { m |= NB[k][2]; continue; }
      j = yy * COLS + xx;
      if (gr === 4) { if (TF.bridge[j] === 1) m |= NB[k][2]; }
      else if (group(TF.ground[j]) === gr || (gr === 1 && W.terrain[j] === W.T.WATER)) m |= NB[k][2];
    }
    return m;
  }
  function blit(row, col, x, y) { ctx0.drawImage(IMG, col * 16, row * 16, 16, 16, x * TS, y * TS, TS, TS); }
  var ctx0 = null;
  function isBr(x, y) { return x >= 0 && y >= 0 && x < COLS && y < ROWS && TF.bridge[y * COLS + x] === 1; }
  function land(x, y) { return x >= 0 && y >= 0 && x < COLS && y < ROWS && W.terrain[y * COLS + x] !== W.T.WATER; }
  // a bridge runs east-west if it joins bridges that way (or, alone, if land is east and west); else north-south
  function bridgeTile(ctx, x, y, i) {
    var row, col, a, b;
    if (TF.bridge[i] === 2) { row = 2; col = (x + y) & 1; }
    else {
      var ew = isBr(x - 1, y) || isBr(x + 1, y) || (!isBr(x, y - 1) && !isBr(x, y + 1) && (land(x - 1, y) || land(x + 1, y) || !(land(x, y - 1) || land(x, y + 1))));
      row = ew ? 0 : 1;
      a = ew ? isBr(x - 1, y) : isBr(x, y - 1); b = ew ? isBr(x + 1, y) : isBr(x, y + 1);
      col = a && b ? 0 : !a && b ? 1 : a && !b ? 2 : 3;
    }
    ctx.drawImage(BR, col * 32, row * 32, 32, 32, (x * 16 - 8) * TS / 16, (y * 16 - 8) * TS / 16, TS * 2, TS * 2);
  }
  // a dug tile taking water: a thin stream first, widening as it fills, joined to wet neighbours so a kanal reads as
  // one strip (no squares). A glint slides along while it is still a trickle.
  function wetAt(x, y) {
    if (x < 0 || y < 0 || x >= COLS || y >= ROWS) return 0;
    var j = y * COLS + x; return W.terrain[j] === W.T.WATER ? 1 : TF.wl[j];
  }
  function ditchWater(ctx, x, y, i) {
    var L = TF.wl[i], m = TS * (0.42 - 0.34 * L), px = x * TS, py = y * TS, n = wetAt(x, y - 1), s = wetAt(x, y + 1), w = wetAt(x - 1, y), e = wetAt(x + 1, y);
    ctx.globalAlpha = 0.5 + 0.4 * L; ctx.fillStyle = L < 0.5 ? '#6f9ea4' : '#4f8c9c';
    ctx.fillRect(px + m, py + m, TS - 2 * m, TS - 2 * m);
    if (n) ctx.fillRect(px + m, py, TS - 2 * m, m);
    if (s) ctx.fillRect(px + m, py + TS - m, TS - 2 * m, m);
    if (w) ctx.fillRect(px, py + m, m, TS - 2 * m);
    if (e) ctx.fillRect(px + TS - m, py + m, m, TS - 2 * m);
    if (L < 0.9) {
      var t = ((B.state.anim * 1000) / 700 + (x * 7 + y * 3) * 0.13) % 1, vert = (n || s) && !(w || e);
      ctx.globalAlpha = 0.6 * (1 - L); ctx.fillStyle = '#d6ecec';
      if (vert) ctx.fillRect(px + TS / 2 - 1, py + t * TS, 2, 4); else ctx.fillRect(px + t * TS, py + TS / 2 - 1, 4, 2);
    }
    ctx.globalAlpha = 1;
  }
  B.TerraArt = {
    draw: function (ctx, x0, y0, x1, y1) {
      if (!IMG.complete || !IMG.naturalWidth) return;
      var x, y, i, g, wt = null;
      ctx0 = ctx; ctx.imageSmoothingEnabled = false;
      for (y = Math.max(0, y0); y < Math.min(ROWS, y1); y++) for (x = Math.max(0, x0); x < Math.min(COLS, x1); x++) {
        i = y * COLS + x; g = TF.ground[i];
        if (g === G.DITCH && TF.wl[i] > 0) ditchWater(ctx, x, y, i);   // water running in / rising in a dug tile
        if (TF.bridge[i] && BR.complete && BR.naturalWidth) bridgeTile(ctx, x, y, i);
        if (TF.order[i]) {
          ctx.fillStyle = MARK[TF.order[i]]; ctx.fillRect(x * TS + 2, y * TS + 2, TS - 4, TS - 4);
          ctx.strokeStyle = !W.hasMat(TF.cost(TF.order[i], i)) ? 'rgba(230,90,70,0.85)' : TF.claim[i] ? '#fff3c4' : 'rgba(255,243,196,0.6)';   // red = waiting for materials ctx.lineWidth = 2; ctx.setLineDash([4, 3]);
          ctx.strokeRect(x * TS + 3, y * TS + 3, TS - 6, TS - 6); ctx.setLineDash([]);
        }
      }
      ctx.imageSmoothingEnabled = true;
    }
  };
})(window.BRGY);
