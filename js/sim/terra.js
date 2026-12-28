// Terraforming: hukay / kanal (dig), tambak (fill), tulay + stepping stones, mud + puddle tiles, water filling dug tiles.
// ground per tile: 0 plain, 1 mud, 2 puddle, 3 ditch (dug, dry), 4 fresh fill (fades to grass), 5 dug tile full of water.
// order per tile: 1 dig, 2 fill, 3 bridge, 4 stones. tov: terrain kept over the baked map on load (1 grass, 2 water).
// Dec 27 rework, one rule for all three: depth per tile (0 ground, 1 kanal/ditch, 2 hukay/pond; natural water counts as 2).
// Hukay/kanal = dig one level down (gives lupa). Tambak = fill one level up (takes lupa). A dug tile touching water fills
// over the hours (deeper fills faster); a dry hole stays dry. Water 1 deep is shallow: people wade it, slowly.
// Water 2 deep (and the river) blocks walking. Filling the river edge goes 2 -> 1 (shallows) -> 0 (land).
(function (B) {
  var cfg = B.cfg, W = B.World, COLS = cfg.cols, ROWS = cfg.rows, N = COLS * ROWS, T = W.T, TC = cfg.tf;
  var G = { NONE: 0, MUD: 1, PUDDLE: 2, DITCH: 3, FILL: 4, DUG: 5 };
  var TF = {
    G: G, ground: new Uint8Array(N), wl: new Float32Array(N), fillT: new Float32Array(N), bridge: new Uint8Array(N),
    order: new Uint8Array(N), claim: new Int32Array(N), block: new Float32Array(N), tov: new Uint8Array(N), depth: new Uint8Array(N), scanned: false
  };
  var NB = [[0, -1], [1, 0], [0, 1], [-1, 0]];
  function water(x, y) { return x >= 0 && y >= 0 && x < COLS && y < ROWS && W.terrain[y * COLS + x] === T.WATER; }
  function landNear(x, y, r) {
    for (var dy = -r; dy <= r; dy++) for (var dx = -r; dx <= r; dx++) {
      var xx = x + dx, yy = y + dy;
      if (xx >= 0 && yy >= 0 && xx < COLS && yy < ROWS && W.terrain[yy * COLS + xx] !== T.WATER) return true;
    }
    return false;
  }
  function clearLand(i) { return !W.wall[i] && !W.floor[i] && !W.objAt[i] && !W.bp[i] && !W.rsv[i] && !(W.paddy && W.paddy[i]); }

  // ---- what each order may go on
  function natural(i) { return W.terrain[i] === T.WATER && !TF.depth[i]; }          // river / sea / pond from the map
  TF.lvl = function (i) { return natural(i) ? 2 : TF.depth[i]; };
  TF.shallow = function (i) { return W.terrain[i] === T.WATER && TF.depth[i] === 1; };
  function touchesLand(x, y) {
    return NB.some(function (n) { var xx = x + n[0], yy = y + n[1]; return xx >= 0 && yy >= 0 && xx < COLS && yy < ROWS && W.terrain[yy * COLS + xx] === T.GRASS; });
  }
  TF.can = function (kind, x, y) {
    if (x < 0 || y < 0 || x >= COLS || y >= ROWS) return false;
    var i = y * COLS + x;
    if (kind === 1) return !TF.bridge[i] && clearLand(i) && TF.depth[i] < 2 && (W.terrain[i] === T.GRASS || TF.shallow(i));
    if (kind === 2) {
      if (TF.bridge[i]) return false;
      if (natural(i)) return touchesLand(x, y);                // river edge only, one tile at a time
      if (TF.depth[i] > 0) return true;
      return W.terrain[i] === T.GRASS && (TF.ground[i] === G.MUD || TF.ground[i] === G.PUDDLE);
    }
    if (kind === 3) return W.terrain[i] === T.WATER && !TF.bridge[i];
    if (kind === 4) return W.terrain[i] === T.WATER && !TF.bridge[i] && landNear(x, y, 2);
    return false;
  };
  TF.cost = function (kind, i) {                             // what the job takes from the stock
    if (kind === 2) return { soil: TC.fillSoil };
    if (kind === 3) return { bamboo: TC.bridgeBamboo };
    if (kind === 4) return { stone: TC.stonesStone };
    return {};
  };
  function setWet(i, wet) {                                  // keep terrain, ground and tov in step with depth + water
    var d = TF.depth[i]; TF.dirty = true;
    if (d === 0) { W.terrain[i] = T.GRASS; TF.wl[i] = 0; return; }
    if (wet) { TF.wl[i] = 1; W.terrain[i] = T.WATER; TF.ground[i] = G.DUG; TF.tov[i] = 2; }
    else { W.terrain[i] = T.GRASS; TF.ground[i] = G.DITCH; TF.tov[i] = 3; }
  }
  TF.orderTile = function (kind, x, y) {
    if (!TF.can(kind, x, y)) return false;
    var i = y * COLS + x; TF.order[i] = kind; TF.claim[i] = 0; return true;
  };
  TF.cancelRect = function (x0, y0, x1, y1) {
    var x, y, i, n = 0;
    for (y = y0; y <= y1; y++) for (x = x0; x <= x1; x++) {
      i = y * COLS + x;
      if (TF.order[i]) { TF.order[i] = 0; TF.claim[i] = 0; n++; }
      else if (TF.bridge[i]) { TF.bridge[i] = 0; n++; }                 // take the bridge down
    }
    return n;
  };
  TF.time = function (kind) { return [0, TC.digT, TC.fillT, TC.bridgeT, TC.stonesT][kind]; };
  TF.done = function (i) {
    var k = TF.order[i], c = TF.cost(k, i);
    if (!k || !W.hasMat(c)) return false;
    W.takeMat(c);
    if (k === 1) {                                           // one level down
      var wet = W.terrain[i] === T.WATER;
      TF.depth[i] = Math.min(2, TF.depth[i] + 1);
      if (!wet) TF.wl[i] = 0;
      setWet(i, wet);
      W.stock.soil = (W.stock.soil || 0) + TC.digSoil;
    } else if (k === 2) {                                    // one level up
      if (natural(i)) { TF.depth[i] = 1; setWet(i, true); }  // river edge becomes shallows
      else if (TF.depth[i] > 0) {
        TF.depth[i]--;
        if (TF.depth[i] === 0) { setWet(i, false); TF.tov[i] = 4; TF.ground[i] = G.FILL; TF.fillT[i] = W.time; }
        else setWet(i, W.terrain[i] === T.WATER);
      } else { TF.tov[i] = 4; TF.ground[i] = G.FILL; TF.fillT[i] = W.time; }   // mud / puddle covered with lupa
    } else TF.bridge[i] = k === 3 ? 1 : 2;
    TF.order[i] = 0; TF.claim[i] = 0;
    if (k <= 2 && B.MapArt) B.MapArt.patch();
    return true;
  };
  // Water moves on the game clock (Dec 27 v2): a dug tile touching water gets a trickle almost at once, so water runs
  // along a fresh kanal in seconds, then each tile fills toward the level of its wettest neighbour (natural water = full).
  // Tiles near the river fill first, the far end last. Times in game hours (cfg.tf.flowFront / fillH / deepK).
  var FL = new Int32Array(N), nFL = 0, flowAcc = 0;
  TF.dirty = true;
  function srcLevel(x, y) {
    var k, xx, yy, j, best = 0;
    for (k = 0; k < 4; k++) {
      xx = x + NB[k][0]; yy = y + NB[k][1];
      if (xx < 0 || yy < 0 || xx >= COLS || yy >= ROWS) continue;
      j = yy * COLS + xx;
      if (W.terrain[j] === T.WATER) return 1;                 // river, pond or a full dug tile
      if (TF.depth[j] && TF.wl[j] >= TC.trickle && TF.wl[j] > best) best = TF.wl[j];
    }
    return best;
  }
  TF.flow = function (dt) {                                  // called every sim step with game seconds
    var i, k, x, y, s, hr = cfg.daySec / 24, turned = false, step;
    flowAcc += dt; if (flowAcc < 0.1) return; step = flowAcc; flowAcc = 0;
    if (TF.dirty) {
      nFL = 0; for (i = 0; i < N; i++) if (TF.depth[i] && W.terrain[i] !== T.WATER) FL[nFL++] = i;
      TF.dirty = false;
    }
    for (k = 0; k < nFL; k++) {
      i = FL[k]; if (W.terrain[i] === T.WATER || !TF.depth[i]) continue;
      x = i % COLS; y = (i / COLS) | 0; s = srcLevel(x, y);
      if (s <= 0) continue;
      if (TF.wl[i] < TC.trickle) TF.wl[i] = Math.min(TC.trickle, TF.wl[i] + step / (TC.flowFront * hr) * TC.trickle);
      else if (TF.wl[i] < s) TF.wl[i] = Math.min(s, TF.wl[i] + step / (TC.fillH * hr * (TF.depth[i] === 2 ? TC.deepK : 1)) * s);
      if (TF.wl[i] >= 0.999) { setWet(i, true); TF.order[i] = 0; turned = true; }
    }
    if (turned) { TF.dirty = true; if (B.MapArt) B.MapArt.patch(); }
  };
  TF.hour = function () {                                    // once a game hour: fresh fill turns back to grass
    var i, life = TC.fadeDays * cfg.daySec, grown = false;
    for (i = 0; i < N; i++) if (TF.ground[i] === G.FILL && W.time - TF.fillT[i] > life) { TF.ground[i] = G.NONE; TF.tov[i] = 1; grown = true; }
    if (grown && B.MapArt) B.MapArt.patch();
    TF.waiting();
  };
  // ---- will the dig orders, once they fill with water, cut people off? Dig chains that reach water count as water.
  var QB = new Int32Array(N), SEEN = new Uint8Array(N), WET = new Uint8Array(N);
  TF.cutOff = function () {
    var h = 0, t = 0, i, j, k, x, y, V = B.Villagers ? B.Villagers.list : [], comp = new Int32Array(N), c = 0, cnt = [], best = 0, out = [];
    WET.fill(0);
    for (i = 0; i < N; i++) if (W.terrain[i] === T.WATER && !TF.bridge[i]) { WET[i] = 1; QB[t++] = i; }
    while (h < t) {                                          // water spreads along ditches and dig orders
      i = QB[h++]; x = i % COLS; y = (i / COLS) | 0;
      for (k = 0; k < 4; k++) {
        if (x + NB[k][0] < 0 || y + NB[k][1] < 0 || x + NB[k][0] >= COLS || y + NB[k][1] >= ROWS) continue;
        j = i + NB[k][1] * COLS + NB[k][0];
        if (!WET[j] && (TF.order[j] === 1 || TF.ground[j] === G.DITCH)) { WET[j] = 1; QB[t++] = j; }   // (shallow kanal is wadeable, but count it to be safe)
      }
    }
    SEEN.fill(0);
    for (var s0 = 0; s0 < N; s0++) {                         // walkable areas, treating future water as blocked
      if (SEEN[s0] || WET[s0] || !W.walkable(s0 % COLS, (s0 / COLS) | 0)) continue;
      c++; cnt[c] = 0; h = t = 0; QB[t++] = s0; SEEN[s0] = 1;
      while (h < t) {
        i = QB[h++]; comp[i] = c; x = i % COLS; y = (i / COLS) | 0;
        for (k = 0; k < 4; k++) {
          var xx = x + NB[k][0], yy = y + NB[k][1];
          if (xx < 0 || yy < 0 || xx >= COLS || yy >= ROWS) continue;
          j = yy * COLS + xx;
          if (!SEEN[j] && !WET[j] && W.walkable(xx, yy)) { SEEN[j] = 1; QB[t++] = j; }
        }
      }
    }
    V.forEach(function (v) { var q = comp[Math.floor(v.y) * COLS + Math.floor(v.x)]; if (q) cnt[q]++; });
    for (k = 1; k <= c; k++) if (!best || cnt[k] > cnt[best]) best = k;
    V.forEach(function (v) { var q = comp[Math.floor(v.y) * COLS + Math.floor(v.x)]; if (q && q !== best) out.push(v.name); });
    return out;
  };
  // once a game hour: say when jobs are waiting for materials (once a day per material)
  var said = {};
  TF.waiting = function () {
    var need = {}, have = {}, i, c, k, msg = [];
    for (i = 0; i < N; i++) if (TF.order[i]) { c = TF.cost(TF.order[i], i); for (k in c) need[k] = (need[k] || 0) + c[k]; }
    for (k in need) if ((W.stock[k] || 0) < need[k] && said[k] !== W.day) {
      said[k] = W.day;
      msg.push(k === 'soil' ? 'Tambak waiting for lupa (have ' + (W.stock.soil || 0) + ', need ' + need.soil + '). Dig a hukay to get lupa.'
        : (k === 'bamboo' ? 'Tulay' : 'Stones') + ' waiting for ' + (k === 'bamboo' ? 'kawayan' : 'bato') + ' (have ' + (W.stock[k] || 0) + ', need ' + need[k] + ').');
    }
    if (msg.length && B.notify) B.notify(msg.join(' '));
  };
  TF.slow = function (x, y) {
    var g = TF.ground[y * COLS + x];
    if (B.Farm && W.paddy[y * COLS + x]) return B.Farm.slow(y * COLS + x);
    return TF.shallow(y * COLS + x) ? TC.wadeSlow : g === G.MUD || g === G.PUDDLE ? TC.mudSlow : g === G.DITCH ? TC.ditchSlow : 1;
  };
  TF.walk = function (i) { return TF.bridge[i] > 0 || TF.depth[i] === 1; };   // bridges, stones and shallows carry people over water

  // ---- mud and puddles from the baked map picture (once per barangay)
  TF.scan = function () {
    if (TF.scanned || !W.map) return;
    var g = B.MapArt.groundImage && B.MapArt.groundImage();
    if (!g || !g.width) return;
    var c = document.createElement('canvas'), cg, d, x, y, xx, yy, p, r, gg, b, wc, mc, i, bank;
    c.width = g.width; c.height = g.height; cg = c.getContext('2d'); cg.drawImage(g, 0, 0);
    try { d = cg.getImageData(0, 0, g.width, g.height).data; } catch (e) { TF.scanned = true; return; }
    for (y = 0; y < ROWS; y++) for (x = 0; x < COLS; x++) {
      i = y * COLS + x;
      if (W.terrain[i] !== T.GRASS || TF.ground[i]) continue;
      bank = false; for (p = 0; p < 4; p++) if (water(x + NB[p][0], y + NB[p][1])) bank = true;
      wc = mc = 0;
      for (yy = 0; yy < 16; yy++) for (xx = 0; xx < 16; xx++) {
        p = ((y * 16 + yy) * g.width + x * 16 + xx) * 4; r = d[p]; gg = d[p + 1]; b = d[p + 2];
        if (gg > r + 5 && b >= gg - 16 && b > r && r > 90) wc++;
        else if (r > gg && gg > b && r - b > 35 && r < 140 && r > 70) mc++;
      }
      if (wc >= 10 && !bank) TF.ground[i] = G.PUDDLE;
      else if (mc >= 90 && !bank) TF.ground[i] = G.MUD;
    }
    TF.scanned = true;
  };

  TF.reset = function () {
    TF.ground.fill(0); TF.wl.fill(0); TF.fillT.fill(0); TF.bridge.fill(0); TF.order.fill(0); TF.claim.fill(0); TF.block.fill(0); TF.tov.fill(0); TF.depth.fill(0);
    TF.scanned = false; TF.dirty = true;
    if (B.MapArt && B.MapArt.patch) B.MapArt.patch();
  };
  TF.save = function () {
    var out = [], i;
    for (i = 0; i < N; i++) if (TF.ground[i] || TF.bridge[i] || TF.order[i] || TF.tov[i] || TF.depth[i]) out.push([i, TF.ground[i], Math.round(TF.wl[i] * 100), Math.round(TF.fillT[i]), TF.bridge[i], TF.order[i], TF.tov[i], TF.depth[i]]);
    return { s: TF.scanned ? 1 : 0, t: out };
  };
  TF.load = function (d) {
    TF.reset();
    if (!d) return;                                          // older save: scan the mud again
    TF.scanned = !!d.s;
    d.t.forEach(function (a) {
      var i = a[0]; TF.ground[i] = a[1]; TF.wl[i] = a[2] / 100; TF.fillT[i] = a[3]; TF.bridge[i] = a[4]; TF.order[i] = a[5]; TF.tov[i] = a[6];
      TF.depth[i] = a[7] != null ? a[7] : (a[1] === G.DITCH || a[1] === G.DUG ? 1 : 0);   // saves before depth: ditch = 1 deep
      if (a[6] === 2) W.terrain[i] = T.WATER; else if (a[6]) W.terrain[i] = T.GRASS;   // 1 grass, 3 ditch, 4 fresh soil all stand on land
    });
    TF.dirty = true;
    if (B.MapArt && B.MapArt.patch) B.MapArt.patch();
  };
  TF.G = G; TF.setWet = setWet;
  B.Terra = TF;
})(window.BRGY);
