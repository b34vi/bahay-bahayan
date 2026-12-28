// Palayan art, from the F1 plate (claude/f1_plate.py): floors are painted into the ground copy (MapArt calls paintFloor),
// rice plants are small per-tile sprites drawn row by row (they hide the shins of anyone wading behind them),
// and flooded plots get calm water crests in the ambient water pass. 16 art px = 1 tile; rice hills every 4 px, rows E-W.
(function (B) {
  var cfg = B.cfg, W = B.World, COLS = cfg.cols, ROWS = cfg.rows, TS = cfg.tile, F = B.Farm, FK = F.FK;
  function hs(a, b) { var h = Math.imul(a * 374761393 + b * 668265263, 1274126177); h ^= h >>> 13; return ((Math.imul(h, 1103515245) >>> 0) % 10007) / 10007; }
  function D(x, y, s) { return Math.max(-1, Math.min(1, ((hs(x + s, y) + hs(x + 1 + s, y) + hs(x + 2 + s, y) + hs(x + 3 + s, y)) / 4 - 0.5) * 3.4)); }   // short horizontal dabs
  function DW(x, y) {                                        // long soft streaks for water
    var c = Math.floor(x / 9), f = x / 9 - c, r = Math.floor(y / 3), v = y / 3 - r, a, b, a2, b2;
    f = f * f * (3 - 2 * f); v = v * v * (3 - 2 * v);
    a = hs(c + 500, r) + (hs(c + 501, r) - hs(c + 500, r)) * f; b = hs(c + 500, r + 1) + (hs(c + 501, r + 1) - hs(c + 500, r + 1)) * f;
    a2 = hs(Math.floor(x / 4) + 900, y);                    // a little per-row grain
    return Math.max(-1, Math.min(1, ((a + (b - a) * v) * 0.8 + a2 * 0.2 - 0.5) * 2.3));
  }
  function rgb(h) { return [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16)]; }
  var C = {}; ['#8a6e48', '#97794e', '#7a6040', '#6a5236', '#a08a62', '#b09a70', '#6e5a3c', '#8a7048', '#9a7f52', '#86998d', '#9aae9f', '#b2c4b4', '#dde7e1', '#8a8a70',
    '#a48a5c', '#b09566', '#8a6a44', '#86704e', '#a38a62', '#6a4e30', '#94744a', '#86a650', '#7fa24c', '#93b25a'].forEach(function (h) { C[h] = rgb(h); });
  var PK = 1;                                                  // plot kind being drawn: 1 palayan, 2 kama (they don't join)
  function pd(x, y) { return x >= 0 && y >= 0 && x < COLS && y < ROWS && W.paddy[y * COLS + x] === PK; }
  function wet(x, y) { return x >= 0 && y >= 0 && x < COLS && y < ROWS && W.terrain[y * COLS + x] === W.T.WATER; }
  function crack(gx, gy) {                                   // dry mud cracks: edges of jittered 8 px cells
    var cx = Math.floor(gx / 8), cy = Math.floor(gy / 8), i, j, px, py, d, d1 = 1e9, d2 = 1e9;
    for (j = -1; j <= 1; j++) for (i = -1; i <= 1; i++) {
      px = (cx + i) * 8 + hs(cx + i, cy + j + 77) * 8; py = (cy + j) * 8 + hs(cx + i + 33, cy + j) * 8;
      d = Math.hypot(gx - px, (gy - py) * 1.4);
      if (d < d1) { d2 = d1; d1 = d; } else if (d < d2) d2 = d;
    }
    return d2 - d1 < 1.3;
  }
  // which pixels of a tile are pilapil (dike): 3 px toward any side or inner corner that is not plot; gaps where water feeds in
  function band(x, y, px, py) {
    PK = W.paddy[y * COLS + x] || 1;
    var n = !pd(x, y - 1), e = !pd(x + 1, y), s = !pd(x, y + 1), w = !pd(x - 1, y), d = 9, gap;
    if (n) d = Math.min(d, py); if (s) d = Math.min(d, 15 - py); if (w) d = Math.min(d, px); if (e) d = Math.min(d, 15 - px);
    if (!n && !w && !pd(x - 1, y - 1)) d = Math.min(d, Math.max(px, py));
    if (!n && !e && !pd(x + 1, y - 1)) d = Math.min(d, Math.max(15 - px, py));
    if (!s && !w && !pd(x - 1, y + 1)) d = Math.min(d, Math.max(px, 15 - py));
    if (!s && !e && !pd(x + 1, y + 1)) d = Math.min(d, Math.max(15 - px, 15 - py));
    if (d < 3) {                                             // sanggaan: an opening where the plot meets water
      gap = (n && py < 3 && wet(x, y - 1) || s && py > 12 && wet(x, y + 1)) && px >= 5 && px <= 10 ||
            (w && px < 3 && wet(x - 1, y) || e && px > 12 && wet(x + 1, y)) && py >= 5 && py <= 10;
      if (gap) return -1;
    }
    var oc = (n && w && px + py < 1) || (n && e && 15 - px + py < 1) || (s && w && px + 15 - py < 1) || (s && e && 30 - px - py < 1);
    return oc ? -2 : d;                                      // -2: rounded outer corner keeps the old ground
  }
  // paint one plot tile into the ground copy (GX). Kind from F.fk.
  function paintFloor(GX, i) {
    if (W.paddy[i] === 3) return;                            // planted tree: plain ground
    var x = i % COLS, y = (i / COLS) | 0, k = F.fk[i] || FK.LINANG, im = GX.getImageData(x * 16, y * 16, 16, 16), p = im.data;
    var px, py, gx, gy, c, d, d2, dw, b, f, o, n = !pd(x, y - 1), w = !pd(x - 1, y);
    for (py = 0; py < 16; py++) for (px = 0; px < 16; px++) {
      gx = x * 16 + px; gy = y * 16 + py; o = (py * 16 + px) * 4; b = band(x, y, px, py);
      if (b === -2) continue;
      d = D(gx, gy, 0); d2 = D(gx, gy, 311); dw = DW(gx, gy); f = 1;
      if (W.paddy[i] === 2) {                                // kama: raised soil rows (E-W), tudling furrows, light rim, dry = pale + cracks
        var dryB = k === FK.BEDDRY;
        c = C[dryB ? (d > .3 ? '#b09a70' : '#a38a62') : (d > .3 ? '#94744a' : '#8a6a44')];
        if (py % 8 >= 6) c = C[dryB ? '#86704e' : '#6a4e30'];
        if (b >= 0 && b < 2) c = C[dryB ? '#b09a70' : '#94744a'];
        if (dryB && crack(gx, gy)) c = C['#6e5a3c'];
        if (b === -2) continue;
        f = (b >= 0 && b < 1 && (n || w)) ? 1.08 : 1;
        p[o] = Math.min(255, c[0] * f); p[o + 1] = Math.min(255, c[1] * f); p[o + 2] = Math.min(255, c[2] * f); p[o + 3] = 255; continue;
      }
      if (b >= 0 && b < 3) {                                 // pilapil: earth sides, grassy top 1 px in from the outer edge
        c = C[d > 0.2 ? '#b09566' : '#a48a5c'];
        if (b === 1) c = C[d2 > 0.3 ? '#7fa24c' : d2 < -0.4 ? '#93b25a' : '#86a650'];
      } else if (k === FK.WATER || b === -1 && k !== FK.TUYO) {
        c = C['#9aae9f']; if (dw > 0.5) c = C['#b2c4b4']; if (dw < -0.5) c = C['#86998d'];
        if (dw > 0.93) c = C['#dde7e1']; if (dw < -0.96) c = C['#8a8a70'];
      } else if (k === FK.TUYO) {
        c = C[d > 0.3 ? '#b09a70' : '#a08a62']; if (crack(gx, gy)) c = C['#6e5a3c'];
      } else if (k === FK.ANI) {
        c = C[d > 0.3 ? '#9a7f52' : '#8a7048']; if (dw < -0.8) c = C['#86998d'];
      } else {
        c = C[d > 0.25 ? '#97794e' : d < -0.3 ? '#7a6040' : '#8a6e48'];
        if (gy % 3 === 0 && d2 > -0.4) c = C['#6a5236'];      // furrows from the asarol
      }
      if (b >= 3 && (n && py >= 3 && py < 5 || w && px >= 3 && px < 5)) f = 0.8;   // shade under the north and west dikes
      p[o] = c[0] * f; p[o + 1] = c[1] * f; p[o + 2] = c[2] * f; p[o + 3] = 255;
    }
    GX.putImageData(im, x * 16, y * 16);
  }

  // ---- plants: one sprite per (look, dike mask, variant); 16 x 28 art px, tile top at y 12
  var SPR = {}, M = 12;
  function look(i) {
    var c = F.crop[i], g = F.g[i];
    if (c === 2) return 'A';
    if (c === 3) return 'X';
    if (c !== 1) return '';
    if (F.wl[i] < cfg.farm.wetMin) return g < 0.25 ? 'd' : 'D';
    if (g < 0.25) return 'T';
    if (g >= 1) return 'G';
    return 'L' + Math.min(3, Math.floor((g - 0.25) / 0.75 * 4));
  }
  function maskOf(x, y) { return (pd(x, y - 1) ? 1 : 0) | (pd(x + 1, y) ? 2 : 0) | (pd(x, y + 1) ? 4 : 0) | (pd(x - 1, y) ? 8 : 0) | (pd(x - 1, y - 1) ? 16 : 0) | (pd(x + 1, y - 1) ? 32 : 0) | (pd(x - 1, y + 1) ? 64 : 0) | (pd(x + 1, y + 1) ? 128 : 0); }
  function sprite(lk, x, y) {
    var m = maskOf(x, y), vr = (x * 3 + y * 5) & 3, key = lk + m + '_' + vr;
    if (SPR[key]) return SPR[key];
    var cv = document.createElement('canvas'); cv.width = 16; cv.height = 16 + M;
    var g = cv.getContext('2d'), px, py, j, pv, h, b, k, L, pts;
    function dot(ax, ay, col) { g.fillStyle = col; g.fillRect(ax, ay + M, 1, 1); }
    function line(ax, ay, bx, by, col) {                     // pixel line
      var n = Math.max(Math.abs(bx - ax), Math.abs(by - ay)), s;
      for (s = 0; s <= n; s++) dot(Math.round(ax + (bx - ax) * s / (n || 1)), Math.round(ay + (by - ay) * s / (n || 1)), col);
    }
    for (py = 0; py < 16; py++) for (px = 0; px < 16; px++) {
      if (py % 4 !== 1 || (px + (py >> 2) * 2) % 4 !== 1) continue;      // rice hill centres
      b = band(x, y, px, py); if (b !== 9 && (b < 0 || b < 4)) continue;  // not on the pilapil
      j = hs(px * 7 + vr * 131, py * 13 + 5); pv = Math.round((hs(px + vr * 17, py + 300) - 0.5) * 2.4);
      if (lk === 'T') {
        dot(px, py, '#4f7a2e'); dot(px - 1, py - 1, '#4f7a2e'); dot(px + 1, py - 1, '#4f7a2e'); dot(px, py - 1, '#4f7a2e');
        dot(px - 1, py - 2, '#6c9540'); dot(px + 1, py - 2, '#6c9540'); dot(px, py - 3, '#86a84a');
      } else if (lk[0] === 'L') {
        h = 2 + (+lk[1]) * 0.7 + j * 2 + pv; h = Math.max(2, Math.round(h)); L = j > 0.7 ? 1 : 0;
        for (k = -2; k <= 2; k++) line(px, py, px + k + L, py - h + Math.abs(k), k === -2 || k === 2 ? '#5a8236' : k ? '#6c9540' : '#84ab4c');
        dot(px - 1, py - h + 1, '#9cbc5c');
      } else if (lk === 'G') {
        h = 7 + Math.round(j * 2) + pv;
        [-2, -1, 1, 2].forEach(function (q) { line(px, py, px + q, py - h + 2 + Math.abs(q), Math.abs(q) === 2 ? '#8a8a3c' : '#9c9440'); });
        line(px, py, px, py - h, '#a89a44');
        pts = [[0, -h], [1, -h], [2, -h + 1], [3, -h + 2], [-1, -h + 1]];
        pts.forEach(function (q, n) { dot(px + q[0], py + q[1], n % 2 ? '#d6c472' : '#c9b45c'); });
        dot(px + 3, py - h + 3, '#b49c4a');
      } else if (lk === 'A') {
        dot(px, py, '#b49c4a'); dot(px + 1, py, '#b49c4a'); dot(px, py - 1, '#c9b45c');
      } else if (lk === 'D' || lk === 'X' || lk === 'd') {   // wilted, browning (X: dead, browner, sparser)
        if (((px >> 2) + (py >> 2)) % 2 && lk !== 'd') continue;
        h = (lk === 'd' ? 2 : 4) + Math.round(j * 2);
        var c1 = lk === 'X' ? '#8a7a48' : '#8a8a40', c2 = lk === 'X' ? '#9a8650' : '#a8a050', c3 = lk === 'X' ? '#a89460' : '#b8a858';
        [-2, -1, 1, 2].forEach(function (q) { line(px, py, px + q, py - h + 2 + Math.abs(q), Math.abs(q) === 2 ? c1 : c2); });
        line(px, py, px + 1, py - h, c3); dot(px + 2, py - h + 1, lk === 'X' ? '#b8a070' : '#c8b868');
      }
    }
    SPR[key] = cv; return cv;
  }
  // vegetables: baked per-tile sprites (claude/bake_crops.py -> art/crops.png, BRGY.cropArt)
  var CA = B.cropArt, CIMG = new Image(); CIMG.src = CA.src;
  function cropCell(ctx, i, x, y) {
    if (!CIMG.complete || !CIMG.width) return;
    var r = CA.rows.indexOf(F.cropName(i)), g = F.g[i], st;
    if (r < 0) return;
    st = F.crop[i] === 3 || F.wl[i] < cfg.farm.wetMin && g > 0.12 ? 4 : g < 0.12 ? 0 : g < 0.4 ? 1 : g < 1 ? 2 : 3;
    ctx.drawImage(CIMG, st * CA.w, r * CA.h, CA.w, CA.h, x * TS, y * TS - CA.m * 2, TS, CA.h * 2);
  }
  // planted trees: growth sprites (claude/bake_trees.py -> art/treegrow.png, BRGY.treeArt); foot at the tile's bottom centre
  var TA = B.treeArt, TIMG = new Image(); TIMG.src = TA.src;
  function treeStage(g) { return g < 0.08 ? 'tanim' : g < 0.2 ? 'usbong' : g < 0.45 ? 'lumalaki' : g < 1 ? 'bata' : 'handa'; }
  function treeCell(ctx, i, x, y) {
    if (!TIMG.complete || !TIMG.width || F.crop[i] !== 1) return;
    var r = TA.r[F.cropName(i) + ':' + treeStage(F.g[i])]; if (!r) return;
    ctx.drawImage(TIMG, r[0], r[1], r[2], r[3], x * TS + TS / 2 - r[4] * 2, y * TS + TS - 6 - r[5] * 2, r[2] * 2, r[3] * 2);
  }
  var RV = -1;
  function row(ctx, y, tx0, tx1) {
    if (y < 0 || y >= ROWS) return;
    if (RV !== F.rev) { RV = F.rev; }
    var x, i, lk, s, sm = ctx.imageSmoothingEnabled;
    ctx.imageSmoothingEnabled = false;
    for (x = tx0; x < tx1; x++) {
      i = y * COLS + x; if (!W.paddy[i]) continue;
      if (W.paddy[i] === 3) { treeCell(ctx, i, x, y); continue; }
      if (F.crop2[i] && (F.crop[i] === 1 || F.crop[i] === 3)) { cropCell(ctx, i, x, y); continue; }
      if (F.crop2[i] && F.crop[i] === 2) continue;             // vegetable stubble: just the bed / plot
      lk = look(i); if (!lk) continue;
      s = sprite(lk, x, y); ctx.drawImage(s, x * TS, y * TS - M * 2, TS, TS + M * 2);
    }
    ctx.imageSmoothingEnabled = sm;
  }
  // order marks (on top, like blueprints)
  var OCOL = [null, 'rgba(176,132,70,0.45)', 'rgba(110,170,70,0.45)', 'rgba(220,190,80,0.5)'];
  function marks(ctx, x0, y0, x1, y1) {
    var x, y, i, k;
    for (y = y0; y < y1; y++) for (x = x0; x < x1; x++) {
      i = y * COLS + x; k = F.order[i]; if (!k) continue;
      ctx.fillStyle = OCOL[k]; ctx.fillRect(x * TS + 2, y * TS + 2, TS - 4, TS - 4);
      ctx.strokeStyle = F.ready(i) ? '#fff3c8' : '#d8574a'; ctx.lineWidth = 2; ctx.setLineDash(F.ready(i) ? [] : [4, 3]);
      ctx.strokeRect(x * TS + 3, y * TS + 3, TS - 6, TS - 6); ctx.setLineDash([]);
    }
  }
  // calm crests on flooded plots, drawn into the ambient water buffer (art px), clipped by its water mask
  function crests(BG, x0, y0, x1, y1, ax0, ay0, t, WL, WM) {
    var x, y, i, h, h2, s, a, w;
    for (y = y0; y < y1; y++) for (x = x0; x < x1; x++) {
      i = y * COLS + x; if (!W.paddy[i] || F.fk[i] !== FK.WATER) continue;
      h = hs(x * 2 + 7, y + 91); if (h > 0.7) continue; h2 = hs(y + 3, x * 3 + 1);
      s = (t / (7 + h * 5) + h * 11) % 1; a = Math.sin(s * Math.PI);
      w = Math.round((1 + (h2 * 3 | 0)) * a); if (w < 1) continue;
      BG.fillStyle = a > 0.7 ? WL : WM; BG.fillRect(Math.round(x * 16 + 3 + h2 * 9 + s * 2 - ax0), Math.round(y * 16 + 4 + h * 9 - ay0), w, 1);
    }
  }
  // picker icon: the ready-to-pick crop on a patch of its own ground (wet plot or kama), like the furniture cards
  function thumb(c) {                                         // picker icon: the plant alone, crisp pixels at a whole-number scale
    var cv = document.createElement('canvas'), g = cv.getContext('2d'), r = CA.rows.indexOf(c);
    cv.width = 48; cv.height = 60; cv.style.width = '48px'; cv.style.height = '60px'; cv.style.imageRendering = 'pixelated';
    function fit(img, sx, sy, sw, sh) {
      var tmp = document.createElement('canvas'), tg = tmp.getContext('2d'), d, x0 = sw, y0 = sh, x1 = -1, y1 = -1, x, y, k;
      tmp.width = sw; tmp.height = sh; tg.drawImage(img, sx, sy, sw, sh, 0, 0, sw, sh); var id = tg.getImageData(0, 0, sw, sh); d = id.data;
      for (k = 3; k < d.length; k += 4) if (d[k] < 200) d[k] = 0;   // no contact shadow: the plant alone
      tg.putImageData(id, 0, 0);
      for (y = 0; y < sh; y++) for (x = 0; x < sw; x++) if (d[(y * sw + x) * 4 + 3] > 0) { x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); }
      if (x1 < 0) return;
      var w = x1 - x0 + 1, h = y1 - y0 + 1; k = Math.max(1, Math.floor(Math.min(48 / w, 60 / h)));
      if (w * k > 48 || h * k > 60) k = 1;
      g.imageSmoothingEnabled = false; g.clearRect(0, 0, 48, 60);
      g.drawImage(tmp, x0, y0, w, h, Math.round(24 - w * k / 2), 60 - h * k, w * k, h * k);
    }
    function draw() {
      var tr = TA.r[c + ':bata'];                               // trees: the young tree reads best at icon size
      if (B.crops[c].tree && tr) fit(TIMG, tr[0], tr[1], tr[2], tr[3]);
      else if (r >= 0) {                                        // one plant (the left hill) from the ready stage
        fit(CIMG, 3 * CA.w, r * CA.h, 9, CA.m + 10);
      } else { var s2 = sprite('G', 1, 1); fit(s2, 0, 0, 9, s2.height); }
    }
    var src = B.crops[c].tree ? TIMG : CIMG;
    if (r < 0 && !B.crops[c].tree || src.complete && src.width) draw(); else src.addEventListener('load', draw);
    return cv;
  }
  B.FarmArt = { thumb: thumb, paintFloor: paintFloor, row: row, marks: marks, crests: crests };
})(window.BRGY);
