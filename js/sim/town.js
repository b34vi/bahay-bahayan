// builds BRGY.town onto a clear block of the map (playtest start only)
(function (B) {
  var cfg = B.cfg, COLS = cfg.cols, ROWS = cfg.rows;
  function findBlock(W, sx, sy) {                 // closest block to the settlement spot with no water, paddy or dug ground
    var TW = B.town.w, TH = B.town.h, best = null, bs = 1e9, ax, ay, x, y, i, ok, d;
    for (ay = 1; ay + TH < ROWS - 1; ay++) for (ax = 1; ax + TW < COLS - 1; ax++) {
      d = Math.abs(ax + TW / 2 - sx) + Math.abs(ay + TH / 2 - sy);
      if (d >= bs) continue;
      for (ok = true, y = ay; y < ay + TH && ok; y++) for (x = ax; x < ax + TW; x++) {
        i = y * COLS + x;
        if (W.terrain[i] === W.T.WATER || W.paddy[i] || B.Terra.depth[i]) { ok = false; break; }
      }
      if (ok) { bs = d; best = [ax, ay]; }
    }
    return best;
  }
  function build(W, at, rnd) {
    var T = B.town, ax = at[0], ay = at[1], px = 0, pn = 0, i, x, y, missed = [], lots = [];
    for (i = 0; i < W.paddy.length; i++) if (W.paddy[i]) { px += i % COLS; pn++; }
    var flip = pn > 0 && px / pn < ax + T.w / 2;
    function X(x0, w) { return ax + (flip ? T.w - x0 - (w || 1) : x0); }
    for (y = ay - T.margin; y < ay + T.h + T.margin; y++) for (x = ax - T.margin; x < ax + T.w + T.margin; x++) {   // trees near the block would hide it
      if (!W.inb(x, y)) continue; i = y * COLS + x;
      if (W.resAt[i]) W.clearRes(W.resAt[i] - 1);
    }
    function wall(x0, y0, mat, door) { var j = (ay + y0) * COLS + X(x0); W.wall[j] = door ? W.DOOR : W.WALL; W.floor[j] = 0; W.mat[j] = mat; W.hp[j] = 100; }
    function put(type, x0, y0, rot) {
      var o = B.objects[type], x1 = X(x0, rot & 1 ? o.h : o.w), y1 = ay + y0, why = W.objCheck(type, x1, y1, rot || 0);
      if (why) { missed.push(type + ' ' + x0 + ',' + y0 + ': ' + why); return; }
      W.addObject(type, x1, y1, rot || 0, true, 1);
    }
    for (y = ay; y < ay + T.h; y++) for (x = ax; x < ax + T.w; x++) B.Terra.tov[y * COLS + x] = 6;
    function trail(pts, kind) {                                    // mark the tiles a polyline crosses
      for (var k = 1; k < pts.length; k++) {
        var a = pts[k - 1], b = pts[k], n = Math.max(Math.abs(b[0] - a[0]), Math.abs(b[1] - a[1]), 1), t, j;
        for (t = 0; t <= n; t++) {
          j = (ay + Math.round(a[1] + (b[1] - a[1]) * t / n)) * COLS + X(Math.round(a[0] + (b[0] - a[0]) * t / n));
          if (B.Terra.tov[j] !== 5) B.Terra.tov[j] = kind;
        }
      }
    }
    T.roads.forEach(function (p) { trail(p, 5); });
    T.walk.forEach(function (p) { trail(p, 7); });
    T.lots.forEach(function (lot) {
      var h = lot.house, dx = h.x + h.dx, x, y, edge, xs = [h.x, h.x + h.w - 1], ys = [h.y, h.y + h.h - 1];
      lot.fence.forEach(function (f) { xs.push(f[0], f[2]); ys.push(f[1], f[3]); });
      var x0 = Math.min.apply(null, xs), x1 = Math.max.apply(null, xs);
      lots.push({ rect: [X(x0, x1 - x0 + 1), ay + Math.min.apply(null, ys), X(x0, x1 - x0 + 1) + x1 - x0, ay + Math.max.apply(null, ys)],
        beds: lot.beds.map(function (p) { return [X(p[0]), ay + p[1]]; }) });
      for (y = h.y; y < h.y + h.h; y++) for (x = h.x; x < h.x + h.w; x++) {
        edge = x === h.x || x === h.x + h.w - 1 || y === h.y || y === h.y + h.h - 1;
        if (edge) wall(x, y, h.mat); else W.floor[(ay + y) * COLS + X(x)] = 1;
      }
      wall(dx, h.y + h.h - 1, h.mat, true); wall(dx, h.y, h.mat, true);          // front and back door
      if (h.split) { for (y = h.y + 1; y < h.y + h.h - 1; y++) wall(h.x + h.split, y, h.mat); wall(h.x + h.split, h.y + 3, h.mat, true); }
      for (x = h.x + 1; x < h.x + h.w - 1; x++) W.floor[(ay + lot.porch) * COLS + X(x)] = 1;
      lot.fence.forEach(function (f) {
        for (y = f[1]; y <= f[3]; y++) for (x = f[0]; x <= f[2]; x++) put('fence', x, y, f[0] === f[2] ? 1 : 0);
      });
      put('gate', lot.gate[0], lot.gate[1], 1);
      lot.obj.forEach(function (o) { put(o[0], o[1], o[2], o[3]); });
      var c = B.cropOrder.indexOf(lot.crop), b = lot.bed, j;
      for (y = b[1]; y < b[1] + b[3]; y++) for (x = b[0]; x < b[0] + b[2]; x++) {
        j = (ay + y) * COLS + X(x);
        W.paddy[j] = 2; B.Farm.crop[j] = 1; B.Farm.crop2[j] = c; B.Farm.ocrop[j] = c; B.Farm.g[j] = 0.35 + rnd() * 0.5; B.Farm.wl[j] = 1;
      }
    });
    T.shared.forEach(function (o) { put(o[0], o[1], o[2], o[3]); });
    W.stock.bigas = 4; W.stock.gulay = 4; W.stock.palay = 4; W.stock.wood += 40; W.stock.bamboo += 20; W.stock.stone += 20;
    B.Farm.dirty = true; if (B.Farm.refresh) B.Farm.refresh();
    cfg.startX = X(T.start[0]); cfg.startY = ay + T.start[1];
    if (B.MapArt && B.MapArt.patch) B.MapArt.patch();
    return { flip: flip, at: at, missed: missed, lots: lots };
  }
  B.Town = { findBlock: findBlock, build: build };
})(window.BRGY);
