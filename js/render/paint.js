(function (B) {
  var cfg = B.cfg, W = B.World, TS = cfg.tile, COLS = cfg.cols, ROWS = cfg.rows, T = W.T, P = cfg.pal, CP = cfg.paint;
  var CH = CP.chunk, SC = CP.scale, M = 2;                 // M = margin tiles painted around a chunk
  var NCX = Math.ceil(COLS / CH), NCY = Math.ceil(ROWS / CH), CSZ = Math.ceil((CH + 2) * TS * SC);
  var chunks = [], sigs = [], trees = [], grainPat = null, grainCv = null;
  var stats = { redraws: 0 };

  function hash(x, y, k) {
    var n = (Math.imul(x, 374761393) + Math.imul(y, 668265263) + Math.imul(k, 2147483647) + cfg.seed) | 0;
    n = Math.imul(n ^ (n >>> 13), 1274126177);
    return ((n ^ (n >>> 16)) >>> 0) / 4294967296;
  }
  function rnd(x, y, salt) { var s = salt || 0; return function () { return hash(x, y, s++); }; }

  function dab(c, x, y, w, h, a, col, al) {
    c.save(); c.globalAlpha = al; c.fillStyle = col; c.translate(x, y); c.rotate(a);
    c.beginPath(); c.ellipse(0, 0, w / 2, h / 2, 0, 0, 6.2832); c.fill(); c.restore();
  }
  function pick(arr, r) { return arr[(r() * arr.length) | 0]; }
  function gt(x, y) { return (x < 0 || y < 0 || x >= COLS || y >= ROWS) ? -1 : W.terrain[y * COLS + x]; }
  var DIRS = [[1, 0], [-1, 0], [0, 1], [0, -1]];

  function groundCol(t, r) {
    if (t === T.WATER) return r() < 0.7 ? P.water : P.waterD;
    if (t === T.JUNGLE) return r() < 0.7 ? P.forest : P.forestD;
    return pick(P.grass, r);
  }

  function paintGround(c, x, y) {
    var px = x * TS, py = y * TS, t = W.terrain[y * COLS + x], r = rnd(x, y), n, i;
    c.globalAlpha = 1;
    c.fillStyle = t === T.WATER ? P.water : t === T.JUNGLE ? P.forest : P.grass[1];
    c.fillRect(px - 0.5, py - 0.5, TS + 1, TS + 1);
    if (t === T.GRASS) {
      for (i = 0; i < 2; i++) dab(c, px + r() * TS, py + r() * TS, 26 + r() * 22, 14 + r() * 12, r() * 3.14, pick([P.olive, P.grass[0], P.grass[2], P.lime], r), 0.22);
      n = 5 + ((r() * 4) | 0);
      for (i = 0; i < n; i++) dab(c, px + r() * TS, py + r() * TS, 7 + r() * 5, 1.8 + r(), -1.57 + (r() - 0.5) * 0.9, r() < 0.6 ? P.lime : P.grassD, 0.9);
      n = (r() * 3) | 0;
      for (i = 0; i < n; i++) dab(c, px + r() * TS, py + r() * TS, 2.6, 2, 0, P.grassD, 0.9);
      if (r() < 0.04) dab(c, px + 4 + r() * 24, py + 4 + r() * 24, 3.2, 3.2, 0, r() < 0.5 ? P.mustard : P.tomato, 1);
    } else if (t === T.WATER) {
      for (i = 0; i < 3; i++) dab(c, px + r() * TS, py + r() * TS, 9 + r() * 7, 2.2, (r() - 0.5) * 0.2, P.waterL, 0.85);
      for (i = 0; i < 2; i++) dab(c, px + r() * TS, py + r() * TS, 10 + r() * 8, 2.6, (r() - 0.5) * 0.2, P.waterD, 0.7);
    } else {
      for (i = 0; i < 3; i++) dab(c, px + r() * TS, py + r() * TS, 10 + r() * 10, 7 + r() * 6, r() * 3.14, P.forestD, 0.5);
      for (i = 0; i < 3; i++) dab(c, px + r() * TS, py + r() * TS, 5, 3, r() * 3.14, P.olive, 0.5);
    }
    for (var d = 0; d < 4; d++) {
      var nt = gt(x + DIRS[d][0], y + DIRS[d][1]);
      if (nt < 0 || nt === t) continue;
      var dx = DIRS[d][0], dy = DIRS[d][1], k, u, dp;
      if (t === T.GRASS && nt === T.WATER) {
        for (k = 0; k < 4; k++) {
          u = r() * TS; dp = r() * 8;
          dab(c, dx ? px + (dx > 0 ? TS - dp : dp) : px + u, dy ? py + (dy > 0 ? TS - dp : dp) : py + u, dx ? 7 : 12 + r() * 4, dx ? 12 + r() * 4 : 7, (r() - 0.5) * 0.4, P.sand, 0.95);
        }
      }
      for (k = 0; k < 4; k++) {
        u = r() * TS; dp = r() * (nt === T.WATER ? 3 : 5);
        dab(c, dx ? px + (dx > 0 ? TS - dp : dp) : px + u, dy ? py + (dy > 0 ? TS - dp : dp) : py + u,
          dx ? 6 + r() * 3 : 9 + r() * 6, dx ? 9 + r() * 6 : 6 + r() * 3, (r() - 0.5) * 0.5, groundCol(nt, r), 0.92);
      }
    }
  }

  function paintFloor(c, x, y) {
    var px = x * TS, py = y * TS, r = rnd(x, y, 50), i, n;
    c.globalAlpha = 1; c.fillStyle = pick(P.floor, r); c.fillRect(px - 0.5, py - 0.5, TS + 1, TS + 1);
    for (i = 0; i < 2; i++) dab(c, px + r() * TS, py + r() * TS, 12 + r() * 10, 6 + r() * 6, r() * 3.14, P.floorD, 0.3);
    n = 2 + ((r() * 3) | 0);
    for (i = 0; i < n; i++) dab(c, px + r() * TS, py + r() * TS, 8 + r() * 6, 1.6, (r() - 0.5) * 0.15, r() < 0.5 ? P.floorD : P.floor[2], 0.55);
    c.strokeStyle = P.grout; c.globalAlpha = 0.75; c.lineWidth = 1.2; c.lineCap = 'round';
    c.beginPath();
    c.moveTo(px + TS, py + 1); c.quadraticCurveTo(px + TS + (r() - 0.5) * 2, py + TS / 2, px + TS, py + TS - 1);
    c.moveTo(px + 1, py + TS); c.quadraticCurveTo(px + TS / 2, py + TS + (r() - 0.5) * 2, px + TS - 1, py + TS);
    c.stroke(); c.globalAlpha = 1;
    if (r() < 0.12) dab(c, px + 6 + r() * 20, py + 6 + r() * 20, 4, 3, 0, P.grout, 0.5);
  }

  function floorAt(x, y) { return x >= 0 && y >= 0 && x < COLS && y < ROWS && W.floor[y * COLS + x] !== 0; }
  function underWall(c, x, y) {
    var door = W.wall[y * COLS + x] === W.DOOR, d, dx;
    if (door && (floorAt(x, y - 1) || floorAt(x, y + 1))) { paintFloor(c, x, y); return; }
    for (d = -1; d <= 1; d += 2) {
      if (!floorAt(x + d, y)) continue;
      c.save(); c.beginPath(); dx = x * TS + (d > 0 ? TS / 2 : 0); c.rect(dx, y * TS, TS / 2, TS); c.clip();
      paintFloor(c, x, y); c.restore();
    }
  }

  // static painted decals baked into the chunk (dirt, mud, rocks, fallen leaves)
  var SP = B.Sprites, KS = TS / B.atlas.ppt, DK = { dirt: 2, mud: 3, rock: 6, leaf: 5 };
  function decal(c, d, wx, wy, sc) {
    var k = KS * sc;
    c.drawImage(SP.img, d.x, d.y, d.w, d.h, wx - d.w * k / 2, wy - d.h * k / 2, d.w * k, d.h * k);
  }
  function paintDecals(c, x, y) {
    var i = y * COLS + x, r, kind, n;
    if (!SP.ready || W.terrain[i] !== T.GRASS || W.floor[i] || W.wall[i]) return;
    r = hash(x, y, 200);
    var jn = gt(x + 1, y) === T.JUNGLE || gt(x - 1, y) === T.JUNGLE || gt(x, y + 1) === T.JUNGLE || gt(x, y - 1) === T.JUNGLE;
    if (r < 0.010) kind = 'dirt'; else if (r < 0.016) kind = 'mud'; else if (r < 0.034) kind = 'rock'; else if (jn && r < 0.12) kind = 'leaf'; else return;
    n = (hash(x, y, 201) * DK[kind]) | 0;
    c.globalAlpha = 1;
    decal(c, SP.get('decal', kind + n), x * TS + TS * (0.25 + 0.5 * hash(x, y, 202)), y * TS + TS * (0.25 + 0.5 * hash(x, y, 203)), kind === 'dirt' || kind === 'mud' ? 1 : 0.9);
  }

  function sigOf(cx, cy) {
    var s = 17 + (B.Sprites.ready ? 1 : 0) + (B.MapArt.ready() ? 2 + B.MapArt.rev() * 4 : 0), x, y, i, rm, code;
    var x0 = Math.max(0, cx * CH - M), x1 = Math.min(COLS - 1, (cx + 1) * CH - 1 + M);
    var y0 = Math.max(0, cy * CH - M), y1 = Math.min(ROWS - 1, (cy + 1) * CH - 1 + M);
    for (y = y0; y <= y1; y++) for (x = x0; x <= x1; x++) {
      i = y * COLS + x; rm = W.room[i];
      code = W.terrain[i] | (W.floor[i] << 2) | (W.wall[i] << 3) |
        (((rm >= 0 && W.rooms[rm] && W.rooms[rm].indoor) ? 1 : 0) << 7);
      s = (Math.imul(s, 31) + code) | 0;
    }
    return s;
  }

  function buildChunk(cx, cy, k) {
    var cv = chunks[k] || (chunks[k] = document.createElement('canvas')), c, x, y, i;
    if (cv.width !== CSZ) { cv.width = CSZ; cv.height = CSZ; }
    c = cv.getContext('2d'); c.setTransform(1, 0, 0, 1, 0, 0); c.clearRect(0, 0, CSZ, CSZ);
    c.setTransform(SC, 0, 0, SC, -(cx * CH - 1) * TS * SC, -(cy * CH - 1) * TS * SC);
    var x0 = Math.max(0, cx * CH - M), x1 = Math.min(COLS - 1, (cx + 1) * CH - 1 + M);
    var y0 = Math.max(0, cy * CH - M), y1 = Math.min(ROWS - 1, (cy + 1) * CH - 1 + M);
    var baked = W.map && B.MapArt.ground(c, x0, y0, x1, y1);      // baked map: one image, no painted ground or decals
    if (!baked) {
      for (y = y0; y <= y1; y++) for (x = x0; x <= x1; x++) paintGround(c, x, y);
      for (y = y0; y <= y1; y++) for (x = x0; x <= x1; x++) paintDecals(c, x, y);
    }
    for (y = y0; y <= y1; y++) for (x = x0; x <= x1; x++) if (W.floor[y * COLS + x]) paintFloor(c, x, y);
    c.fillStyle = 'rgba(25,50,30,0.34)';
    if (!baked) for (y = y0; y <= y1; y++) for (x = x0; x <= x1; x++) if (W.terrain[y * COLS + x] === T.JUNGLE) c.fillRect(x * TS - 0.5, y * TS - 0.5, TS + 1, TS + 1);
    var rooms = W.rooms;
    c.fillStyle = 'rgba(60,30,10,0.10)';
    for (y = y0; y <= y1; y++) for (x = x0; x <= x1; x++) {
      i = y * COLS + x;
      if (!W.wall[i] && W.room[i] >= 0 && rooms[W.room[i]] && rooms[W.room[i]].indoor) c.fillRect(x * TS - 0.5, y * TS - 0.5, TS + 1, TS + 1);
    }
    for (y = y0; y <= y1; y++) for (x = x0; x <= x1; x++) if (W.wall[y * COLS + x]) underWall(c, x, y);
    stats.redraws++;
  }

  function chunk(cx, cy) {
    var k = cy * NCX + cx, s = sigOf(cx, cy);
    if (sigs[k] !== s || !chunks[k]) { buildChunk(cx, cy, k); sigs[k] = s; }
    return chunks[k];
  }

  // ---- jungle plants: pixel sprites; tall trees only where the canopy covers jungle, not buildings
  var mix = B.plantMix, mixTotal = 0, mi, TALL = B.tallTrees, PS = B.plants.sprites;
  for (mi = 0; mi < mix.length; mi++) mixTotal += mix[mi][1];
  function deep(x, y) {
    var dx, dy;
    for (dy = -2; dy <= 0; dy++) for (dx = -1; dx <= 1; dx++) if (gt(x + dx, y + dy) !== T.JUNGLE) return false;
    return true;
  }
  function plant(x, y, out) {
    var r, j = 0, cell = (x % 3 === 1 + ((y / 3 | 0) % 2)) && y % 3 === 1;
    if (cell && hash(x, y, 95) < 0.8 && deep(x, y)) {
      out.d = PS[TALL[(hash(x, y, 94) * TALL.length) | 0]]; out.tall = true;
    } else {
      r = hash(x, y, 99) * mixTotal;
      while (j < mix.length - 1 && r >= mix[j][1]) { r -= mix[j][1]; j++; }
      out.d = hash(x, y, 93) < 0.65 ? PS[mix[j][0]] : null; out.tall = false;
    }
    out.x = x * TS + TS * 0.5 + Math.round((hash(x, y, 97) - 0.5) * 6) * 2;
    out.y = y * TS + TS * 0.9 + Math.round((hash(x, y, 96) - 0.5) * 4) * 2;
    return out;
  }

  function grain(ctx, vw, vh, dpr, camx, camy, zoom) {
    if (!grainPat) {
      grainCv = document.createElement('canvas'); grainCv.width = grainCv.height = 128;
      var g = grainCv.getContext('2d'), id = g.createImageData(128, 128), d = id.data, j, v;
      for (j = 0; j < 16384; j++) {
        v = 238 + hash(j & 127, j >> 7, 5) * 17;
        if (hash(j & 127, j >> 7, 6) < 0.04) v -= 22;
        d[j * 4] = v; d[j * 4 + 1] = v - 2; d[j * 4 + 2] = v - 7; d[j * 4 + 3] = 255;
      }
      g.putImageData(id, 0, 0); grainPat = ctx.createPattern(grainCv, 'repeat');
    }
    ctx.save();
    ctx.setTransform(dpr, 0, 0, dpr, -((camx * zoom) % 128) * dpr, -((camy * zoom) % 128) * dpr);
    ctx.globalCompositeOperation = 'multiply'; ctx.globalAlpha = CP.grain; ctx.fillStyle = grainPat;
    ctx.fillRect(0, 0, vw + 128, vh + 128);
    ctx.restore();
  }

  B.Paint = { chunk: chunk, plant: plant, hash: hash, grain: grain, stats: stats, CH: CH, NCX: NCX, NCY: NCY, dab: dab };
})(window.BRGY);
