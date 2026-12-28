// Cleaning (C2): dirt per floor tile, rooms show the average. Villagers sweep on their own when a room passes
// cfg.clean.sweepAt, or first when the player gives a Linis order. Mud on the feet leaves prints indoors.
// Numbers ASSUMED (per game day unless said); tune in cfg.clean.
(function () {
  var B = window.BRGY, cfg = B.cfg, W = B.World, COLS = cfg.cols, ROWS = cfg.rows, N = COLS * ROWS;
  var C = cfg.clean = cfg.clean || {
    person: 0.5,      // dirt a person adds to the tile they stand on indoors, per game day
    mudX: 4,          // muddy feet multiply that
    cook: 0.8,        // cooking at a kalan or dirty kitchen indoors, to the tiles around it
    poop: 0.6,        // poop within 2 tiles of an indoor tile
    sweepAt: 0.4,     // a room this dirty gets swept on its own
    linisMin: 0.03,   // a Linis order sweeps down to this
    sweepTime: 4,     // seconds per 3x3 patch
    moodAt: 0.5, moodHit: 0.5,    // fun lost per game day while in a room dirtier than moodAt
    sleepAt: 0.8, hygHit: 0.4     // extra hygiene lost per game day sleeping in a room dirtier than sleepAt
  };
  var K = B.Clean = {
    dirt: new Float32Array(N), prints: new Float32Array(N), linis: new Uint8Array(N), skip: new Float32Array(N), sweeper: {}, acc: 0
  };
  var NB8 = [-1, 1, -COLS, COLS, -COLS - 1, -COLS + 1, COLS - 1, COLS + 1];

  function indoor(i) { var r = W.rooms[W.room[i]]; return !!(r && r.indoor); }
  function add(i, a) { if (W.floor[i] && indoor(i) && W.walkable(i % COLS, (i / COLS) | 0)) K.dirt[i] = Math.min(1, K.dirt[i] + a); }

  // once a game second: people, muddy feet, cooking, poop; then the room averages
  K.tick = function (dt) {
    K.acc += dt; if (K.acc < 1) return;
    var s = K.acc / cfg.daySec, i, k, v, V = B.Villagers.list, x, y, j, r;
    K.acc = 0;
    for (k = 0; k < V.length; k++) {
      v = V[k]; if (v.inBed || v.down) continue;
      i = Math.floor(v.y) * COLS + Math.floor(v.x);
      if (!W.floor[i] || !indoor(i)) continue;
      add(i, C.person * s * (v.mud > 0 ? C.mudX : 1));
      if (v.mud > 0 && v.ph === 1) K.prints[i] = Math.min(1, K.prints[i] + 0.25);
      if (v.kind === 'need' && v.need === 'hunger' && v.ph === 2) {         // cooking or eating at a kalan
        var b = W.byId[v.bid];
        if (b && (b.type === 'stove' || b.type === 'kitchen')) for (j = 0; j < 8; j++) add(i + NB8[j], C.cook * s / 4);
      }
    }
    for (k = 0; k < W.poop.length; k++) {                                   // poop next to a house dirties it
      var p = W.poop[k], px = Math.floor(p[0]), py = Math.floor(p[1]);
      for (y = py - 2; y <= py + 2; y++) for (x = px - 2; x <= px + 2; x++) if (W.inb(x, y)) add(y * COLS + x, C.poop * s / 25);
    }
    for (k = 0; k < W.rooms.length; k++) { r = W.rooms[k]; r.dsum = 0; r.dn = 0; r.lin = 0; }
    for (i = 0; i < N; i++) {
      r = W.rooms[W.room[i]];
      if (!r || !r.indoor || !W.floor[i]) continue;
      r.dsum += K.dirt[i] + K.prints[i] * 0.3; r.dn++; if (K.linis[i]) r.lin = 1;
    }
    for (k = 0; k < W.rooms.length; k++) { r = W.rooms[k]; r.dirt = r.dn ? Math.min(1, r.dsum / r.dn) : 0; }
  };

  // effects on a villager each frame: dirty room = less fun; sleeping in a filthy room = hygiene drops
  K.effect = function (v, dt) {
    var r = W.roomAt(Math.floor(v.inBed || v.down ? v.ux : v.x), Math.floor(v.inBed || v.down ? v.uy : v.y));
    if (!r || !r.indoor || !r.dirt) return;
    if (r.dirt > C.moodAt) v.n.fun = Math.max(0, v.n.fun - C.moodHit * dt / cfg.daySec);
    if (v.kind === 'sleep' && r.dirt > C.sleepAt) v.n.hygiene = Math.max(0, v.n.hygiene - C.hygHit * dt / cfg.daySec);
  };

  // where to sweep next: rooms with a Linis order first, then rooms past sweepAt; the dirtiest walkable tile in it
  K.target = function (v, linisOnly) {
    var k, r, best = null, bs = 0, i, d, bi = -1, bd = -1;
    for (k = 0; k < W.rooms.length; k++) {
      r = W.rooms[k]; if (!r.indoor || !r.dn) continue;
      var sw = K.sweeper[k]; if (sw && sw !== v.id && B.Villagers.byId(sw)) continue;
      var sc = r.lin ? (r.dirt > C.linisMin ? 2 + r.dirt : 0) : (linisOnly ? 0 : (r.dirt > C.sweepAt ? r.dirt : 0));
      if (sc > bs) { bs = sc; best = k; }
    }
    if (best === null) return -1;
    for (i = 0; i < N; i++) {                                 // dirtiest, then nearest; tiles boxed in by furniture are skipped a while
      if (W.room[i] !== best || !W.floor[i] || K.skip[i] > W.time || !W.walkable(i % COLS, (i / COLS) | 0)) continue;
      d = K.dirt[i] + K.prints[i] * 0.3 - (Math.abs(i % COLS - v.x) + Math.abs(((i / COLS) | 0) - v.y)) * 0.004;
      if (d > bd) { bd = d; bi = i; }
    }
    if (bi >= 0) K.sweeper[best] = v.id;
    return bi;
  };
  K.unreachable = function (i) { K.skip[i] = W.time + 30; };
  K.release = function (id) { for (var k in K.sweeper) if (K.sweeper[k] === id) delete K.sweeper[k]; };

  // a swept 3x3 patch in the same room
  K.swept = function (i) {
    var rm = W.room[i], x0 = i % COLS, y0 = (i / COLS) | 0, x, y, j, r = W.rooms[rm];
    for (y = y0 - 1; y <= y0 + 1; y++) for (x = x0 - 1; x <= x0 + 1; x++) {
      if (!W.inb(x, y)) continue; j = y * COLS + x;
      if (W.room[j] === rm) { K.dirt[j] = 0; K.prints[j] = 0; }
    }
    var s = 0, n = 0;
    for (j = 0; j < N; j++) if (W.room[j] === rm && W.floor[j]) { s += K.dirt[j] + K.prints[j] * 0.3; n++; }
    if (r) r.dirt = n ? s / n : 0;
    if (!n || s / n <= C.linisMin) { for (j = 0; j < N; j++) if (W.room[j] === rm) K.linis[j] = 0; if (r) r.lin = 0; }
  };

  // Linis order: every tile of each indoor room touched by the drag
  K.order = function (x0, y0, x1, y1) {
    var rooms = {}, x, y, i, n = 0;
    for (y = y0; y <= y1; y++) for (x = x0; x <= x1; x++) { i = y * COLS + x; if (indoor(i)) rooms[W.room[i]] = 1; }
    for (i = 0; i < N; i++) if (rooms[W.room[i]]) { K.linis[i] = 1; n++; }
    for (x in rooms) if (W.rooms[x]) W.rooms[x].lin = 1;
    return Object.keys(rooms).length;
  };
  K.cancel = function (x0, y0, x1, y1) {
    var rooms = {}, x, y, i;
    for (y = y0; y <= y1; y++) for (x = x0; x <= x1; x++) { i = y * COLS + x; if (K.linis[i]) rooms[W.room[i]] = 1; }
    for (i = 0; i < N; i++) if (rooms[W.room[i]]) K.linis[i] = 0;
  };

  K.reset = function () { K.skip.fill(0); K.dirt.fill(0); K.prints.fill(0); K.linis.fill(0); K.sweeper = {}; K.acc = 0; };
  K.save = function () {
    var out = [], i;
    for (i = 0; i < N; i++) if (K.dirt[i] > 0.01 || K.prints[i] > 0.01 || K.linis[i]) out.push([i, Math.round(K.dirt[i] * 100), Math.round(K.prints[i] * 100), K.linis[i]]);
    return out;
  };
  K.load = function (a) {
    K.reset(); if (!a) return;
    a.forEach(function (e) { K.dirt[e[0]] = e[1] / 100; K.prints[e[0]] = e[2] / 100; K.linis[e[0]] = e[3] || 0; });
  };
})();
