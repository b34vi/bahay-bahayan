// Baked map art (BRGY.mapPack, made by claude/bake-maps.py): ground image, resource sprites, resource shadows.
// Art px -> world px x2 (16 art px = 1 tile). Shadows live in one multiply layer, rebuilt when a resource goes.
(function (B) {
  var cfg = B.cfg, W = B.World, TS = cfg.tile, K = 2;
  var cur = null, img = {}, rows = [], layer = null, layerRev = -1, n = 0, sunKey = '', SH = cfg.shadow;
  var GC = null, GX = null, ORIG = null, IW = 0, rev = 0;        // editable copy of the ground, original pixels
  // baked shadows were swept down-right by height (.45, .2 art px per art px of height). Each one is sheared about its
  // resource's foot so it sweeps along today's sun instead (wall shadow offset / 56 world px of wall = per height).

  function load(m) {
    cur = m; img = {}; n = 0; rows = []; FB = {}; FM = null; layerRev = -1; GC = null; ORIG = null; SOIL = null; WT = null;
    if (!m) return;
    ['ground', 'atlas', 'shade'].forEach(function (k) {
      // fetched as a blob so the canvas never gets tainted (pixel reads for patches/water need clean pixels);
      // a failed fetch falls back to a plain <img> and is reported on the loading screen (B.mapErr)
      var im = new Image(), mm = m; im.onload = function () { if (cur === mm) { n++; layerRev = -1; } };
      im.onerror = function () { (B.mapErr = B.mapErr || []).push(k + ' image failed'); };
      img[k] = im;
      fetch(m[k]).then(function (r) { if (!r.ok) throw new Error(k + ' HTTP ' + r.status); return r.blob(); })
        .then(function (bl) { im.src = URL.createObjectURL(bl); })
        .catch(function (e) { (B.mapErr = B.mapErr || []).push(String(e.message || e)); im.src = mm[k]; });
    });
    var j, r, t, k, maxRow;
    for (j = 0; j < m.res.length; j++) {
      r = m.res[j]; maxRow = 0;
      for (t = r[5], k = 0; k < t.length; k++) maxRow = Math.max(maxRow, (t[k] / cfg.cols) | 0);
      (rows[maxRow] || (rows[maxRow] = [])).push(j);
    }
    for (k = 0; k < rows.length; k++) if (rows[k]) rows[k].sort(function (a, b) { return m.res[a][2] - m.res[b][2] || m.res[a][1] - m.res[b][1]; });
  }
  function sync() {
    if (W.map !== cur) load(W.map);
    if (cur && n === 3 && !GC) build();
    return cur && n === 3;
  }

  // ---- ground patch: a tile whose terrain changed (fill, dug water) gets its spot of the ground repainted
  // from a nearby donor tile of the right kind, with a ragged edge toward neighbours of another kind.
  function build() {
    GC = document.createElement('canvas'); GC.width = img.ground.width; GC.height = img.ground.height; GC.complete = true;
    GX = GC.getContext('2d'); GX.drawImage(img.ground, 0, 0); IW = GC.width;
    try { ORIG = GX.getImageData(0, 0, GC.width, GC.height).data; } catch (e) { ORIG = null; }
    repaint();
  }
  // tov kinds: 1 grass, 2 water, 3 ditch (dug, dry), 4 fresh soil (a fill that has not grown over yet), 5 road, 6 town ground, 7 footpath
  var SOIL = null;                                           // baked tiles that are mostly wet mud / dry path soil
  function repaint() {                                       // back to the baked picture, then every changed tile
    if (!GC) return;
    GX.drawImage(img.ground, 0, 0);
    var TF = B.Terra, i;
    if (ORIG && TF) {
      if (!SOIL) soilList();
      for (i = 0; i < TF.tov.length; i++) if (TF.tov[i]) paint(i, TF.tov[i]);
      for (i = 0; i < TF.tov.length; i++) if (TF.tov[i] === 2) join(i);
      trails();
    }
    if (B.FarmArt) for (i = 0; i < W.paddy.length; i++) if (W.paddy[i]) B.FarmArt.paintFloor(GX, i);   // palayan floors over the baked ones
    rev++; if (B.Amb && B.Amb.reset) B.Amb.reset();
  }
  // roads and footpaths, drawn the way the map generator draws its paths (claude/study-ground-g9.py): wavy noisy edge,
  // four earth tones in soft blobs, lighter toward the middle, a darker rim, grass blades leaning in along the sides.
  var PATH = [[0xb8, 0x9a, 0x62], [0xc8, 0xab, 0x6c], [0xd4, 0xb9, 0x76], [0xdd, 0xc4, 0x7f]];
  function vn(x, y, s, seed) {                               // smooth value noise, 0..1
    var gx = x / s, gy = y / s, x0 = Math.floor(gx), y0 = Math.floor(gy), fx = gx - x0, fy = gy - y0;
    fx = fx * fx * (3 - 2 * fx); fy = fy * fy * (3 - 2 * fy);
    var a = hsh(x0 + seed, y0), b = hsh(x0 + 1 + seed, y0), c = hsh(x0 + seed, y0 + 1), d = hsh(x0 + 1 + seed, y0 + 1);
    return a + (b - a) * fx + (c - a) * fy + (a - b - c + d) * fx * fy;
  }
  function trails() {
    var TF = B.Terra, COLS = cfg.cols, N = TF.tov.length, segs = {}, i, any = false;
    function on(x, y) { if (x < 0 || y < 0 || x >= COLS || y >= cfg.rows) return 0; var k = TF.tov[y * COLS + x]; return k === 5 || k === 7 ? k : 0; }
    function add(x0, y0, x1, y1, w) {                        // file the segment under every tile it can reach
      var s = [x0 * 16 + 8, y0 * 16 + 8, x1 * 16 + 8, y1 * 16 + 8, w], x, y;
      for (y = Math.min(y0, y1) - 2; y <= Math.max(y0, y1) + 2; y++) for (x = Math.min(x0, x1) - 2; x <= Math.max(x0, x1) + 2; x++)
        if (x >= 0 && y >= 0 && x < COLS && y < cfg.rows) (segs[y * COLS + x] || (segs[y * COLS + x] = [])).push(s);
    }
    for (i = 0; i < N; i++) {
      var x = i % COLS, y = (i / COLS) | 0, k = on(x, y); if (!k) continue; any = true;
      add(x, y, x, y, k === 5 ? 11 : 4.5);
      [[1, 0], [0, 1], [1, 1], [-1, 1]].forEach(function (d) {
        var q = on(x + d[0], y + d[1]); if (!q) return;
        if (d[0] && d[1] && (on(x + d[0], y) || on(x, y + d[1]))) return;      // corner already joined the straight way
        add(x, y, x + d[0], y + d[1], k === 5 && q === 5 ? 11 : 4.5);
      });
    }
    if (!any) return;
    Object.keys(segs).forEach(function (key) {
      var t = +key, tx = t % COLS, ty = (t / COLS) | 0, L = segs[key], im = GX.getImageData(tx * 16, ty * 16, 16, 16), px = im.data, xx, yy, n, ax, ay, wx, wy, d, w, s, dx, dy, u, e, v, c, p;
      for (yy = 0; yy < 16; yy++) for (xx = 0; xx < 16; xx++) {
        ax = tx * 16 + xx; ay = ty * 16 + yy;
        wx = ax + (vn(ax, ay, 23, 11) - 0.5) * 9; wy = ay + (vn(ax, ay, 23, 57) - 0.5) * 9; d = 99; w = 0;
        for (n = 0; n < L.length; n++) {
          s = L[n]; dx = s[2] - s[0]; dy = s[3] - s[1];
          u = dx || dy ? Math.max(0, Math.min(1, ((wx - s[0]) * dx + (wy - s[1]) * dy) / (dx * dx + dy * dy))) : 0;
          e = Math.hypot(wx - s[0] - dx * u, wy - s[1] - dy * u) - s[4];
          if (e < d) { d = e; w = s[4]; }
        }
        d += (vn(ax, ay, 9, 5) - 0.5) * 7 + (vn(ax, ay, 3, 8) - 0.5) * 3;
        p = (yy * 16 + xx) * 4;
        if (d < 0) {
          if (w < 8 && d > -3 && hsh(ax * 3, ay * 5) < 0.45) continue;        // footpath: thin, grass still pokes through
          v = (vn(ax, ay, 14, 21) - 0.5) * 1.3 + 0.45 + Math.min(1, -d / 12) * 0.3 + (hsh((ax / 3) | 0, ay) - 0.5) * 0.12;
          c = PATH[d > -2.2 ? 0 : Math.max(0, Math.min(3, (v * 4) | 0))];
        } else if (d < 4 && hsh(ax * 7, (ay / 3) | 0) < 0.05) c = [0x72, 0xa0, 0x4c];
        else continue;
        px[p] = c[0]; px[p + 1] = c[1]; px[p + 2] = c[2]; px[p + 3] = 255;
      }
      GX.putImageData(im, tx * 16, ty * 16);
    });
  }
  function hsh(a, b) { var h = Math.imul(a * 374761393 + b * 668265263, 1274126177); h ^= h >>> 13; return ((Math.imul(h, 1103515245) >>> 0) % 10007) / 10007; }
  function tileStats(x, y) {                                 // on the baked picture: water, mud, path pixels
    var xx, yy, p, r, g, b, w = 0, m = 0, pa = 0;
    for (yy = 0; yy < 16; yy++) for (xx = 0; xx < 16; xx++) {
      p = ((y * 16 + yy) * IW + x * 16 + xx) * 4; r = ORIG[p]; g = ORIG[p + 1]; b = ORIG[p + 2];
      if (g > r + 5 && b >= g - 16 && b > r && r > 90) w++;
      else if (r > g && g > b && r - b > 35) { if (r < 150) m++; else pa++; }
    }
    return [w, m, pa];
  }
  function soilList() {
    SOIL = { mud: [], path: [] }; var x, y, st;
    for (y = 0; y < cfg.rows; y++) for (x = 0; x < cfg.cols; x++) {
      st = tileStats(x, y);
      if (st[0] === 0 && st[1] >= 150) SOIL.mud.push(y * cfg.cols + x);
      if (st[0] === 0 && st[2] >= 150) SOIL.path.push(y * cfg.cols + x);
    }
  }
  // L: drivable baked dirt trail (a looser test than SOIL.path), built once per map for the trucks (js/sim/drive.js)
  var TRAIL = null, TRAILid = null;
  function trail() {
    if (!sync() || !ORIG) return null;
    if (TRAIL && TRAILid === cur.id) return TRAIL;
    TRAIL = new Uint8Array(cfg.cols * cfg.rows); TRAILid = cur.id;
    for (var y = 0; y < cfg.rows; y++) for (var x = 0; x < cfg.cols; x++) { var st = tileStats(x, y); if (st[0] < 20 && st[2] >= 60) TRAIL[y * cfg.cols + x] = 1; }
    return TRAIL;
  }
  function nearest(L, x0, y0) {
    var k, j, d, best = -1, bd = 1e9;
    for (k = 0; k < L.length; k++) { j = L[k]; d = Math.abs(j % cfg.cols - x0) + Math.abs(((j / cfg.cols) | 0) - y0) + hsh(j, x0 * 31 + y0) * 6; if (d < bd) { bd = d; best = j; } }
    return best;
  }
  function donor(x0, y0, kind) {
    if (kind === 3) return nearest(SOIL.mud, x0, y0);
    if (kind === 4) { var p = nearest(SOIL.path, x0, y0); return p >= 0 ? p : nearest(SOIL.mud, x0, y0); }
    var water = kind === 2, T = W.T, TF = B.Terra, COLS = cfg.cols, ROWS = cfg.rows, best = -1, bs = 1e9, r, x, y, i, st, sc;
    for (r = 1; r <= 10 && best < 0; r += 3) {
      for (y = Math.max(0, y0 - r); y <= Math.min(ROWS - 1, y0 + r); y++) for (x = Math.max(0, x0 - r); x <= Math.min(COLS - 1, x0 + r); x++) {
        i = y * COLS + x; if (TF.tov[i]) continue;
        if (water ? W.terrain[i] !== T.WATER : (W.terrain[i] !== T.GRASS || TF.ground[i])) continue;
        st = tileStats(x, y);
        if (water ? st[0] < 230 : (st[0] > 0 || st[1] > 8 || st[2] > 8)) continue;
        sc = Math.abs(x - x0) + Math.abs(y - y0) + hsh(x * 7 + x0, y * 13 + y0) * 2;
        if (sc < bs) { bs = sc; best = i; }
      }
    }
    return best;
  }
  // is the neighbour the same kind (no ragged edge toward it)?
  function same(x, y, kind) {
    var T = W.T, TF = B.Terra;
    if (x < 0 || y < 0 || x >= cfg.cols || y >= cfg.rows) return true;
    var i = y * cfg.cols + x, k = TF.tov[i];
    if (kind === 3) return k === 3 || k === 2 || W.terrain[i] === T.WATER;   // ditch runs into water with no lip
    if (kind === 2) return k === 2 || W.terrain[i] === T.WATER;
    if (k) return k === kind;
    if (kind === 2) return W.terrain[i] === T.WATER;
    if (kind === 4) return false;
    if (W.terrain[i] !== T.GRASS || TF.ground[i]) return false;
    var st = tileStats(x, y); return st[0] === 0 && st[1] <= 8;   // baked mud or puddle next door counts as another kind
  }
  // grass is rebuilt from the grass right around it: each 3 px dab is copied from a nearby baked grass pixel run,
  // so the patch takes the local tone and has no square edge. Puddle or mud slivers in neighbouring tiles go too.
  function isGrass(p) { var r = ORIG[p], g = ORIG[p + 1], b = ORIG[p + 2]; return g > r + 4 && g > b + 25; }   // strict: green leads
  function isEarth(p) { var r = ORIG[p], g = ORIG[p + 1], b = ORIG[p + 2]; return r > g && g >= b && r - b > 25; }               // earth: path soil or mud
  var isT = isGrass;
  // what the ground around the tile mostly is (ring 2..14 px outside, on the baked picture): grass or dry earth
  function around(x, y) {
    var gr = 0, ea = 0, ax, ay, p, X0 = x * 16 - 14, Y0 = y * 16 - 14;
    for (ay = Y0; ay < Y0 + 44; ay += 2) for (ax = X0; ax < X0 + 44; ax += 2) {
      if (ax < 0 || ay < 0 || ax >= IW || ay >= GC.height) continue;
      if (ax >= x * 16 - 2 && ax < x * 16 + 18 && ay >= y * 16 - 2 && ay < y * 16 + 18) continue;
      p = (ay * IW + ax) * 4; if (isGrass(p)) gr++; else if (isEarth(p) || (ORIG[p] > ORIG[p + 1] && ORIG[p + 1] > ORIG[p + 2])) ea++;
    }
    return gr >= ea * 2 ? isGrass : isEarth;          // any real share of earth around: stay earth
  }
  // a nearby block of plain grass (28 x 28, at most 3% non-grass), nearest first; its top-left in art px
  function grassBlock(x, y) {
    var TF = B.Terra, S = 28, cx = x * 16 - 6, cy = y * 16 - 6, best = null, bd = 1e9, r, ax, ay, bad, xx, yy, ok, d;
    for (r = 16; r <= 96 && !best; r += 16) {
      for (ay = cy - r; ay <= cy + r; ay += 4) for (ax = cx - r; ax <= cx + r; ax += 4) {
        if (ax < 0 || ay < 0 || ax + S > IW || ay + S > GC.height) continue;
        if (Math.abs(ax - cx) < 20 && Math.abs(ay - cy) < 20) continue;       // not the spot itself
        d = Math.abs(ax - cx) + Math.abs(ay - cy); if (d >= bd) continue;
        bad = 0; ok = true;
        for (yy = 0; yy < S && ok; yy += 2) for (xx = 0; xx < S; xx += 2) {
          var ti = (((ay + yy) / 16) | 0) * cfg.cols + (((ax + xx) / 16) | 0);
          if (TF.tov[ti] && TF.tov[ti] < 5 || !isT(((ay + yy) * IW + ax + xx) * 4)) { if (++bad > (isT === isEarth ? 30 : 6)) { ok = false; break; } }
        }
        if (ok) { bd = d; best = [ax, ay]; }
      }
    }
    return best;
  }
  function paintGrass(i, plain) {
    var COLS = cfg.cols, x = i % COLS, y = (i / COLS) | 0, TF = B.Terra, src;
    isT = plain ? isGrass : around(x, y); src = grassBlock(x, y);
    if (!src && isT === isEarth) { isT = isGrass; src = grassBlock(x, y); }
    if (!src) return false;
    var M = 6, X0 = x * 16 - M, Y0 = y * 16 - M, w = 28, hgt = 28, im, px, ax, ay, xx, yy, p, q, inside, ti, r, g, b, wet, e, ex, ey, run, o;
    if (X0 < 0 || Y0 < 0 || X0 + w > IW || Y0 + hgt > GC.height) return false;
    im = GX.getImageData(X0, Y0, w, hgt); px = im.data;
    for (yy = 0; yy < hgt; yy++) for (xx = 0; xx < w; xx++) {
      ax = X0 + xx; ay = Y0 + yy; p = (yy * w + xx) * 4; q = ((src[1] + yy) * IW + src[0] + xx) * 4;
      r = px[p]; g = px[p + 1]; b = px[p + 2];
      wet = g > r + 5 && b >= g - 16 && b > r && r > 90;                       // puddle water
      inside = ax >= x * 16 && ax < x * 16 + 16 && ay >= y * 16 && ay < y * 16 + 16;
      if (!inside) {                                         // ring: only wet or muddy pixels on plain grass tiles
        ti = ((ay / 16) | 0) * COLS + ((ax / 16) | 0);
        if (TF.tov[ti] || TF.ground[ti] || W.terrain[ti] !== W.T.GRASS || !wet) continue;
      } else {
        ex = ax - x * 16; ey = ay - y * 16; e = Math.min(ex, ey, 15 - ex, 15 - ey);
        run = ((xx + ((hsh(i, yy) * 3) | 0)) / 3) | 0;
        if (!wet && isT(((ay) * IW + ax) * 4) && e < 4 && hsh(i * 7 + run, yy) < (4 - e) / 4.5) continue;  // tile edge: keep matching ground, in dabs
        if (!wet && !plain && !isT((ay * IW + ax) * 4) && e < 2 && hsh(i * 9 + run, yy) < 0.5) continue;           // and break the outline a little
        o = W.terrain[i + (ey < 8 ? -COLS : COLS)] === W.T.WATER || W.terrain[i + (ex < 8 ? -1 : 1)] === W.T.WATER;
        if (o && e < 3 && hsh(x * 40 + run, y * 16 + yy) < (3 - e) / 4) continue;   // ragged toward real water
      }
      px[p] = ORIG[q]; px[p + 1] = ORIG[q + 1]; px[p + 2] = ORIG[q + 2]; px[p + 3] = 255;
    }
    GX.putImageData(im, X0, Y0);
    return true;
  }
  // Dug, flooded and filled tiles are painted from the map generator's own palette (claude/study-ground-gen.py), not copied
  // from another tile, so a hole never carries someone else's stones. Tones are laid in 3 px horizontal dabs like the ref;
  // edges toward a different kind of ground keep the old pixels in dabs, so there's no square outline.
  var PAL = {
    mud: [[0x6a, 0x54, 0x37], [0x78, 0x60, 0x41], [0x86, 0x6e, 0x4b]],          // ditch floor (wet earth)
    deep: [[0x55, 0x43, 0x2c], [0x61, 0x4d, 0x33], [0x6d, 0x57, 0x3b]],         // 2-deep hole floor
    soil: [[0x98, 0x7a, 0x4f], [0xa7, 0x89, 0x5a], [0xb3, 0x95, 0x65]],         // fresh tambak
    water: [[0x7f, 0x9e, 0x98], [0x8f, 0xb0, 0xa9], [0xa1, 0xc0, 0xb7]],        // shallow water (the river's light tones)
    pool: [[0x6f, 0x90, 0x8a], [0x7f, 0x9e, 0x98], [0x8f, 0xb0, 0xa9]],         // 2-deep water
    sed: [0xa7, 0xad, 0x8e], lip: [0xbe, 0xa3, 0x6f]
  };
  function paint(i, kind) {
    if (kind === 1 && paintGrass(i)) return;
    if (kind >= 5) { var es = tileStats(i % cfg.cols, (i / cfg.cols) | 0); if (es[1] + es[2] > 2) paintGrass(i, true); return; }   // town block: old baked paths grow over
    var COLS = cfg.cols, x = i % COLS, y = (i / COLS) | 0, TF = B.Terra, d = TF.depth[i];
    var im = GX.getImageData(x * 16, y * 16, 16, 16), px = im.data, xx, yy, p, e, run, c, f, t, keep, L;
    var sN = same(x, y - 1, kind), sE = same(x + 1, y, kind), sS = same(x, y + 1, kind), sW = same(x - 1, y, kind);
    L = kind === 2 ? (d >= 2 ? PAL.pool : PAL.water) : kind === 3 ? (d >= 2 ? PAL.deep : PAL.mud) : PAL.soil;
    for (yy = 0; yy < 16; yy++) for (xx = 0; xx < 16; xx++) {
      e = 9;
      if (!sN) e = Math.min(e, yy); if (!sS) e = Math.min(e, 15 - yy); if (!sW) e = Math.min(e, xx); if (!sE) e = Math.min(e, 15 - xx);
      run = ((xx + ((hsh(x * 16 + 3, y * 16 + yy) * 3) | 0)) / 3) | 0;
      keep = e < 3 && hsh(x * 40 + run, y * 16 + yy) < (3 - e) / (kind === 4 ? 3.2 : 4.5);
      if (keep) continue;                                    // ragged edge: old ground shows through in dabs
      t = hsh(x * 61 + run * 7, y * 29 + yy);                // tone per dab
      c = L[t < 0.3 ? 0 : t < 0.8 ? 1 : 2]; f = 1;
      p = (yy * 16 + xx) * 4;
      if (kind === 3) {                                      // a hole: inner wall in shade under the north rim, light lip south
        var rim = d >= 2 ? 6 : 4;
        if (!sN && yy < rim) f = 0.7 + yy * (0.3 / rim);
        if (!sW && xx < 2) f *= 0.88;
        if (!sS && yy > 14) c = PAL.lip;
      } else if (kind === 2) {                               // water: sediment shallows toward land, a darker band under the north bank
        if (e < 4 && d < 2 && hsh(x * 13 + run, y * 7 + yy) < 0.55) c = PAL.sed;
        if (!sN && yy < 2) f = 0.86;
      }
      px[p] = Math.min(255, c[0] * f); px[p + 1] = Math.min(255, c[1] * f); px[p + 2] = Math.min(255, c[2] * f); px[p + 3] = 255;
    }
    GX.putImageData(im, x * 16, y * 16);
  }
  // dug water meets natural water: carve the bank strip out of the natural tile on the side facing the dug one
  var JN = [[0, -1], [1, 0], [0, 1], [-1, 0]];
  function join(i) {
    var COLS = cfg.cols, x = i % COLS, y = (i / COLS) | 0, k, nx, ny, j, d, im, px, xx, yy, p, q, r, g, b, depth, run;
    for (k = 0; k < 4; k++) {
      nx = x + JN[k][0]; ny = y + JN[k][1];
      if (nx < 0 || ny < 0 || nx >= COLS || ny >= cfg.rows) continue;
      j = ny * COLS + nx; if (B.Terra.tov[j] || W.terrain[j] !== W.T.WATER) continue;
      d = donor(nx, ny, 2); if (d < 0) continue;
      im = GX.getImageData(nx * 16, ny * 16, 16, 16); px = im.data;
      for (yy = 0; yy < 16; yy++) for (xx = 0; xx < 16; xx++) {
        depth = k === 0 ? 15 - yy : k === 2 ? yy : k === 1 ? xx : 15 - xx;     // px from the shared edge
        run = ((((k & 1) ? yy : xx) + 1) / 3) | 0;                             // ends broken in 3 px dabs
        if (depth > 9 + hsh(nx * 40 + run, ny + k) * 4) continue;
        if (((k & 1) ? yy : xx) < 1 + hsh(j, 1) * 2 || ((k & 1) ? yy : xx) > 14 - hsh(j, 2) * 2) continue;
        p = (yy * 16 + xx) * 4; r = px[p]; g = px[p + 1]; b = px[p + 2];
        if (g > r + 5 && b >= g - 16 && b > r && r > 90) continue;              // already water
        q = ((((d / COLS) | 0) * 16 + yy) * IW + (d % COLS) * 16 + xx) * 4;
        px[p] = ORIG[q]; px[p + 1] = ORIG[q + 1]; px[p + 2] = ORIG[q + 2];
      }
      GX.putImageData(im, nx * 16, ny * 16);
    }
  }
  // a 16x16 piece of water texture, for ditches that are filling up
  var WT = null;
  function waterTile() {
    if (WT || !GC || !ORIG) return WT;
    var COLS = cfg.cols, d = donor((COLS / 2) | 0, (cfg.rows / 2) | 0, 2);
    if (d < 0) return null;
    WT = document.createElement('canvas'); WT.width = WT.height = 16;
    WT.getContext('2d').drawImage(img.ground, (d % COLS) * 16, ((d / COLS) | 0) * 16, 16, 16, 0, 0, 16, 16);
    return WT;
  }
  function patch() { if (GC && ORIG) repaint(); }

  // ground for a paint chunk: tiles x0..x1, y0..y1 inclusive, drawn in world px on a context already scaled to world
  function ground(c, x0, y0, x1, y1) {
    if (!sync()) return false;
    c.imageSmoothingEnabled = false;
    c.drawImage(GC || img.ground, x0 * 16, y0 * 16, (x1 - x0 + 1) * 16, (y1 - y0 + 1) * 16, x0 * TS, y0 * TS, (x1 - x0 + 1) * TS, (y1 - y0 + 1) * TS);
    return true;
  }

  // shadow layer: rebuilt when the sun moves or a resource goes. Built a slice per frame into a back canvas, then
  // swapped in, so a rebuild (1000+ sheared sprites on the big map) never stalls one frame. First build is all at once.
  var back = null, bj = 0, bKey = '', bRev = -1, building = false, bmx = 0, bmy = 0;
  function startLayer() {
    if (!back) { back = document.createElement('canvas'); back.width = cfg.cols * 16; back.height = cfg.rows * 16; }
    var c = back.getContext('2d');
    c.setTransform(1, 0, 0, 1, 0, 0); c.globalCompositeOperation = 'source-over'; c.fillStyle = '#fff'; c.fillRect(0, 0, back.width, back.height);
    c.globalCompositeOperation = 'darken';                     // overlapping shadows merge, never stack darker
    var sx = SH.x / 56, sy = SH.y / 56;
    bmx = Math.max(-3.5, Math.min(3.5, (sx - 0.45) / 0.2)); bmy = Math.max(0.5, Math.min(1.5, sy / 0.2));
    bj = 0; building = true; bKey = key(); bRev = W.resRev;
  }
  function stepLayer(n) {
    var c = back.getContext('2d'), end = Math.min(cur.res.length, bj + n), r, s;
    for (; bj < end; bj++) {
      if (W.resGone[bj]) continue;
      r = cur.res[bj]; s = cur.shd[r[4]];
      if (!s) continue;
      c.setTransform(1, 0, bmx, bmy, r[1], r[2]);
      c.drawImage(img.shade, s[0], s[1], s[2], s[3], s[4], s[5], s[2], s[3]);
    }
    if (bj < cur.res.length) return;
    c.setTransform(1, 0, 0, 1, 0, 0); c.globalCompositeOperation = 'source-over';
    var t = layer; layer = back; back = t; building = false; layerRev = bRev; sunKey = bKey;
  }
  function buildLayer() { startLayer(); stepLayer(1e9); }
  function key() { return Math.round(SH.x / 3) + ',' + Math.round(SH.y / 3); }  // rebuild only when the sun moved a bit
  // multiply the shadow layer over the visible tiles; it fades with the sun (none at night)
  function shadows(ctx, x0, y0, x1, y1) {
    if (!sync() || SH.a <= 0.01) return;
    if (!layer) buildLayer();
    else if (!building && (layerRev !== W.resRev || sunKey !== key())) startLayer();
    if (building) stepLayer(250);
    ctx.save(); ctx.imageSmoothingEnabled = false; ctx.globalCompositeOperation = 'multiply'; ctx.globalAlpha = Math.min(1, SH.a / 0.32) * Math.min(1, Math.pow(56 / Math.max(1, Math.hypot(SH.x, SH.y)), 0.2))   // long late-day shadows stay readable; // long low-sun shadows are softer
    ctx.drawImage(layer, x0 * 16, y0 * 16, (x1 - x0) * 16, (y1 - y0) * 16, x0 * TS, y0 * TS, (x1 - x0) * TS, (y1 - y0) * TS);
    ctx.restore();
  }
  // see-through trees: a tree fades smoothly to cfg.treeFade while a person (or the naglalako / driver) is behind it,
  // so you can see where people are. FA[j] = current alpha per resource, eased on the render clock.
  var FA = null, FAt = 0, FAdt = 0, PPL = [];
  function behind(wx, wy, w, foot) {   // QA: any part of the body under the crown counts (body ~12 px wide, ~30 px tall)
    for (var k = 0; k < PPL.length; k += 2) { var px = PPL[k], py = PPL[k + 1]; if (py < foot - 2 && py > wy - 4 && px > wx - 6 && px < wx + w + 6) return true; }
    return false;
  }
  function people() {
    var V = B.Villagers.list, i; PPL.length = 0;
    for (i = 0; i < V.length; i++) PPL.push(V[i].x * TS, V[i].y * TS);
    if (B.Peddler && B.Peddler.c) PPL.push(B.Peddler.c.x * TS, B.Peddler.c.y * TS);
    if (B.Store && B.Store.c) PPL.push(B.Store.c.x * TS, B.Store.c.y * TS);
    if (B.Store && B.Store.on) PPL.push(B.Store.x * TS, B.Store.y * TS);
    if (B.Truck && B.Truck.on) PPL.push(B.Truck.x * TS, B.Truck.y * TS);
    if (B.Truck && B.Truck.crew) PPL.push(B.Truck.crew.x * TS, B.Truck.crew.y * TS);
  }
  // resources whose lowest tile is row y, culled to columns tx0..tx1 (world px margin for wide crowns)
  function row(ctx, y, tx0, tx1) {
    if (!sync() || !rows[y]) return;
    var L = rows[y], i, j, r, s, wx, wy, sw, minX = tx0 * TS, maxX = tx1 * TS, T0 = B.state.anim, calm = B.cam.zoom < cfg.swayMinZoom, a, tg;
    ctx.imageSmoothingEnabled = false;
    if (!FA || FA.length !== cur.res.length) FA = new Float32Array(cur.res.length).fill(1);
    if (T0 !== FAt) { FAdt = Math.min(0.1, Math.abs(T0 - FAt)); FAt = T0; people(); }
    for (i = 0; i < L.length; i++) {
      j = L[i]; if (W.resGone[j]) continue;
      r = cur.res[j]; s = cur.spr[r[3]];
      wx = (r[1] + s[4]) * K; wy = (r[2] + s[5]) * K;
      if (wx > maxX || wx + s[2] * K < minX) continue;
      tg = s[3] > 20 && behind(wx, wy, s[2] * K, r[2] * K) ? cfg.treeFade : 1;   // small rocks/stones never fade
      a = FA[j] += (tg - FA[j]) * Math.min(1, FAdt * 6);
      sw = calm ? 0 : B.Amb.sway(r[0], j, r[1], T0);
      if (a < 0.99) ctx.globalAlpha = a;
      if (!sw) { ctx.drawImage(img.atlas, s[0], s[1], s[2], s[3], wx, wy, s[2] * K, s[3] * K); if (a < 0.99) ctx.globalAlpha = 1; continue; }
      ctx.save(); ctx.translate(r[1] * K, r[2] * K); ctx.transform(1, 0, -sw / s[3], 1, 0, 0);   // crown leans, foot stays
      ctx.drawImage(img.atlas, s[0], s[1], s[2], s[3], s[4] * K, s[5] * K, s[2] * K, s[3] * K);
      ctx.restore(); if (a < 0.99) ctx.globalAlpha = 1;
    }
  }

  // ---- far view (zoom < cfg.swayMinZoom): trees don't sway, so each block of 8 rows x 16 columns is flattened once into
  // one canvas (in the same back-to-front order) and drawn as a single image. Hundreds of overlapping sprite draws per
  // frame become a few dozen. A block is redrawn when one of its resources is gathered or grows back.
  var BR = 8, BC = 16, FB = {}, FM = null;
  function farMargins() {
    var j, r, s, l = 0, rr = 0, t = 0, b = 0;
    for (j = 0; j < cur.res.length; j++) {
      r = cur.res[j]; s = cur.spr[r[3]];
      l = Math.min(l, s[4]); rr = Math.max(rr, s[4] + s[2]); t = Math.min(t, s[5]); b = Math.max(b, s[5] + s[3]);
    }
    FM = { l: -l, r: rr, t: -t, b: b, key: cur.id };
  }
  function farBlock(bx, by) {
    var k = by * 1000 + bx, e = FB[k], L, j, i, r, s, sig = 0, rows0 = by * BR, c;
    if (!e) {
      L = [];
      for (i = rows0; i < rows0 + BR; i++) if (rows[i]) for (j = 0; j < rows[i].length; j++) {
        r = cur.res[rows[i][j]]; if (((r[1] / 16) | 0) >= bx * BC && ((r[1] / 16) | 0) < (bx + 1) * BC) L.push(rows[i][j]);
      }
      e = FB[k] = { list: L, sig: -1, cv: null, x: bx * BC * 16 - FM.l, y: rows0 * 16 - FM.t };
    }
    if (!e.list.length) return null;
    for (j = 0; j < e.list.length; j++) if (W.resGone[e.list[j]]) sig += e.list[j] + 1;
    if (sig !== e.sig) {
      if (!e.cv) { e.cv = document.createElement('canvas'); e.cv.width = BC * 16 + FM.l + FM.r; e.cv.height = BR * 16 + FM.t + FM.b; }
      c = e.cv.getContext('2d'); c.clearRect(0, 0, e.cv.width, e.cv.height); c.imageSmoothingEnabled = false;
      for (j = 0; j < e.list.length; j++) {
        if (W.resGone[e.list[j]]) continue;
        r = cur.res[e.list[j]]; s = cur.spr[r[3]];
        c.drawImage(img.atlas, s[0], s[1], s[2], s[3], r[1] + s[4] - e.x, r[2] + s[5] - e.y, s[2], s[3]);
      }
      e.sig = sig;
    }
    return e;
  }
  // all resources whose lowest tile row is in block row `by`, for columns tx0..tx1
  function band(ctx, by, tx0, tx1) {
    if (!sync()) return;
    if (!FM || FM.key !== cur.id) { farMargins(); FB = {}; }
    var bx, e, bx0 = Math.max(0, Math.floor((tx0 * 16 - FM.r) / 16 / BC)), bx1 = Math.floor((tx1 * 16 + FM.l) / 16 / BC);
    ctx.imageSmoothingEnabled = false;
    for (bx = bx0; bx <= bx1; bx++) {
      e = farBlock(bx, by); if (!e) continue;
      ctx.drawImage(e.cv, e.x * K, e.y * K, e.cv.width * K, e.cv.height * K);
    }
  }
  B.MapArt = { trail: trail, baseImage: function () { return sync() ? img.ground : null; }, band: band, bandRows: BR, groundImage: function () { return sync() ? GC || img.ground : null; }, patch: patch, waterTile: function () { return waterTile(); }, rev: function () { return rev; }, sync: sync, ground: ground, shadows: shadows, row: row, ready: function () { return sync(); } };
})(window.BRGY);
