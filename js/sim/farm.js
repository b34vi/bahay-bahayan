// Palayan (F2): rice paddies. Plan + milestones in claude/farming-plan.md.
// A plot tile is W.paddy[i] = 1 (the map's own paddies count). The player orders each stage:
//   till (Linang): clear grass -> empty plot, or clears stubble / a dead crop;
//   plant (Tanim): an empty plot with water -> seedlings;   reap (Ani): ripe palay -> palay in the stock, stubble left.
// Water: plots joined (4-way) to a plot that touches water (river, pond, a kanal full of water) flood over hours;
// cut off, they dry out over cfg.farm.dryH game hours. A planted plot without water stops growing; dry too long, it dies.
// crop: 0 empty, 1 growing (g 0..1, ripe at 1), 2 stubble after ani, 3 dead (wilted, needs Linang again).
(function (B) {
  var cfg = B.cfg, W = B.World, COLS = cfg.cols, ROWS = cfg.rows, N = COLS * ROWS, T = W.T, FC = cfg.farm;
  var F = {
    crop: new Uint8Array(N), g: new Float32Array(N), wl: new Float32Array(N), dry: new Float32Array(N), src: new Uint8Array(N), edge: new Uint8Array(N), nw: new Float32Array(N),
    order: new Uint8Array(N), crop2: new Uint8Array(N), ocrop: new Uint8Array(N), seeds: {}, store: {}, claim: new Int32Array(N), bayan: new Uint8Array(N), block: new Float32Array(N), fk: new Uint8Array(N), scanned: false, rev: 0
  };
  var NB = [[0, -1], [1, 0], [0, 1], [-1, 0]], Q = new Int32Array(N);
  F.FK = { LINANG: 1, WATER: 2, TUYO: 3, ANI: 4, BED: 5, BEDDRY: 6 };
  var CO = B.cropOrder;                                         // crop2[i] / ocrop[i] = index in B.cropOrder (0 palay)
  F.cropName = function (i) { return CO[F.crop2[i]]; };            // floor kinds painted into the ground

  function clearGrass(i) {
    return W.terrain[i] === T.GRASS && !W.resAt[i] && !W.wall[i] && !W.floor[i] && !W.objAt[i] && !W.bp[i] && !W.rsv[i] &&
      !(B.Terra.order[i]) && !(B.Terra.depth[i]) && !(B.Terra.bridge[i]);
  }
  // order kinds: 1 till palayan (wet plot), 2 plant (crop c), 3 reap (ripe only), 4 till kama (dry bed), 5 cut a tree, 6 uproot
  F.can = function (kind, x, y, c) {
    if (x < 0 || y < 0 || x >= COLS || y >= ROWS) return false;
    var i = y * COLS + x;
    if (kind === 1 || kind === 4) {
      var want = kind === 1 ? 1 : 2;
      return W.paddy[i] ? (W.paddy[i] !== want || F.crop[i] !== 0) : clearGrass(i);   // re-till anything, or switch plot type
    }
    if (kind === 2) {
      c = c || CO[0];
      if ((F.seeds[c] || 0) <= 0) return false;
      if (B.crops[c].tree) return !W.paddy[i] && clearGrass(i);   // a tree goes on plain grass
      return !!W.paddy[i] && W.paddy[i] !== 3 && F.crop[i] === 0 && (W.paddy[i] === 1) === !!B.crops[c].wet;
    }
    if (kind === 5) return W.paddy[i] === 3 && F.crop[i] === 1;          // cut a planted tree down (Gather)
    if (kind === 3) return !!W.paddy[i] && F.crop[i] === 1 && F.g[i] >= 1 && (W.paddy[i] !== 3 || F.dry[i] <= W.time);   // ripe only
    if (kind === 6) return (W.paddy[i] === 1 || W.paddy[i] === 2) && (F.crop[i] === 2 || F.crop[i] === 3 || F.crop[i] === 1 && F.g[i] < 1);   // pull out what is not ripe
    return false;
  };
  F.time = function (k, i) {
    if (k === 5) { var cd = B.crops[CO[F.crop2[i]]]; return cd.cutT * (0.25 + 0.75 * F.g[i]); }   // big trees take long to cut
    return [0, FC.tillT, FC.plantT, FC.reapT, FC.tillT * 0.7, 0, FC.plantT][k];
  };
  F.orderTile = function (k, x, y, c) {
    if (!F.can(k, x, y, c)) return false;
    var i = y * COLS + x; F.order[i] = k; F.claim[i] = 0; if (k === 2) F.ocrop[i] = Math.max(0, CO.indexOf(c || CO[0])); return true;
  };
  F.cancelRect = function (x0, y0, x1, y1) {
    var x, y, i, n = 0;
    for (y = y0; y <= y1; y++) for (x = x0; x <= x1; x++) { i = y * COLS + x; if (F.order[i]) { F.order[i] = 0; F.claim[i] = 0; F.bayan[i] = 0; n++; } }
    return n;
  };
  // demolish on a plot with no order: back to grass
  F.removeRect = function (x0, y0, x1, y1) {
    var x, y, i, n = 0;
    for (y = y0; y <= y1; y++) for (x = x0; x <= x1; x++) {
      i = y * COLS + x; if (!W.paddy[i] || W.objAt[i] || W.wall[i] || W.desig[i]) continue;
      F.order[i] = 0; F.claim[i] = 0;
      W.paddy[i] = 0; F.crop[i] = 0; F.g[i] = 0; F.wl[i] = 0; F.dry[i] = 0;
      B.Terra.tov[i] = 1; n++;                                   // repaint as grass (a baked map paddy would show again)
    }
    if (n) { F.dirty = true; F.repaint(); }
    return n;
  };
  // is the job ready to start? (planting waits for water)
  F.ready = function (i) { return F.order[i] !== 2 || !W.paddy[i] || F.wl[i] >= FC.wetMin; };   // trees go on plain grass: always ready
  F.done = function (i) {
    var k = F.order[i], x = i % COLS + 0.5, y = ((i / COLS) | 0) + 0.5;
    if (!k) return false;
    if (k === 6) { F.crop[i] = 0; F.g[i] = 0; F.dry[i] = 0; F.rev++; if (B.markCrop) B.markCrop(); }   // uprooted: nothing back
    else if (k === 3 && !F.can(3, i % COLS, (i / COLS) | 0)) { F.order[i] = 0; F.claim[i] = 0; return false; }   // not ripe
    else if (k === 1 || k === 4) {
      var want = k === 1 ? 1 : 2;
      if (W.paddy[i] !== want) { W.paddy[i] = want; F.wl[i] = 0; if (B.Terra.tov[i] === 1) B.Terra.tov[i] = 0; }
      F.crop[i] = 0; F.g[i] = 0; F.dry[i] = 0; F.dirty = true;
    } else if (k === 2) {
      var c = CO[F.ocrop[i]];
      if ((F.seeds[c] || 0) <= 0) { F.order[i] = 0; F.claim[i] = 0; return false; }   // ran out of binhi meanwhile
      F.seeds[c]--; F.crop2[i] = F.ocrop[i]; F.crop[i] = 1; F.g[i] = 0; F.dry[i] = 0;
      if (B.crops[c].tree) { W.paddy[i] = 3; F.wl[i] = 1; }
      if (B.markCrop) B.markCrop();
    } else if (k === 3 && W.paddy[i] === 3) {                   // pick fruit; the tree stays, fruit comes back later
      var tn = CO[F.crop2[i]], td = B.crops[tn];
      B.House.give('food', td.n, i); F.store[tn] = (F.store[tn] || 0) + td.n;
      var sd = tn !== 'saging' && Math.random() < 0.5 ? 1 : 0; if (sd) F.seeds[tn] = (F.seeds[tn] || 0) + 1;   // a nut or seed to plant
      B.pop(x, y, '+' + td.n + ' ' + td.name.toLowerCase() + (sd ? ' · +1 binhi' : ''));
      F.dry[i] = W.time + td.regrow * cfg.daySec;
      if (B.markCrop) B.markCrop();
    } else if (k === 5) {                                           // cut down: wood by size, suckers from a saging
      var xn = CO[F.crop2[i]], xd = B.crops[xn], gw = F.g[i] >= 1 ? 1 : F.g[i] >= 0.45 ? 0.35 : 0;
      W.stock.wood = (W.stock.wood || 0) + Math.round(xd.wood * gw);
      if (xn === 'saging' && F.g[i] >= 1) F.seeds.saging = (F.seeds.saging || 0) + 2;
      B.pop(x, y, '+' + Math.round(xd.wood * gw) + ' wood' + (xn === 'saging' && F.g[i] >= 1 ? ' · +2 suhi' : ''));
      W.paddy[i] = 0; F.crop[i] = 0; F.g[i] = 0; F.dry[i] = 0; F.dirty = true;
    } else if (k === 3) {
      var cn = CO[F.crop2[i]], cd = B.crops[cn];
      var got = cd.n;
      F.crop[i] = 2; F.g[i] = 0;
      var to = B.House.give(cd.item === 'palay' ? 'palay' : 'gulay', got, i);   // the owner's pantry, else the barangay stock
      if (cd.item !== 'palay') F.store[cn] = (F.store[cn] || 0) + got;
      var bs = 1 + (Math.random() < 0.5 ? 1 : 0); if (bs) F.seeds[cn] = (F.seeds[cn] || 0) + bs;   // keep binhi from the harvest
      if (got || bs) B.pop(x, y, (got ? '+' + got + ' ' + cd.name.toLowerCase() : '') + (bs ? (got ? ' · ' : '') + '+' + bs + ' binhi' : '') + (to && got ? ' → ' + to.name : ''));
      if (B.markCrop) B.markCrop();
      if (F.crop[i] === 2 && (F.seeds[cn] || 0) > 0) {        // the plot remembers its crop: clear the stubble and plant it again
        F.crop[i] = 0; F.order[i] = 2; F.ocrop[i] = F.crop2[i]; F.claim[i] = 0; F.rev++; F.refresh(); return true;
      }
    }
    F.order[i] = 0; F.claim[i] = 0; F.bayan[i] = 0;
    F.refresh();
    return true;
  };

  // ---- water: which plots are joined to water
  F.dirty = true;
  function sources() {
    var h = 0, t = 0, i, k, x, y, xx, yy, j;
    F.src.fill(0); F.edge.fill(0);
    for (i = 0; i < N; i++) {
      if (W.paddy[i] !== 1) continue;
      x = i % COLS; y = (i / COLS) | 0;
      for (k = 0; k < 4; k++) {
        xx = x + NB[k][0]; yy = y + NB[k][1];
        if (xx >= 0 && yy >= 0 && xx < COLS && yy < ROWS && W.terrain[yy * COLS + xx] === T.WATER) { F.src[i] = 1; F.edge[i] = 1; Q[t++] = i; break; }
      }
    }
    while (h < t) {
      i = Q[h++]; x = i % COLS; y = (i / COLS) | 0;
      for (k = 0; k < 4; k++) {
        xx = x + NB[k][0]; yy = y + NB[k][1];
        if (xx < 0 || yy < 0 || xx >= COLS || yy >= ROWS) continue;
        j = yy * COLS + xx; if (W.paddy[j] === 1 && !F.src[j]) { F.src[j] = 1; Q[t++] = j; }
      }
    }
    bedWater();
    F.dirty = false;
  }
  function bedWater() {                                         // kama: a water source within cfg.farm.bedReach tiles
    var R = FC.bedReach, i, x, y, xx, yy, ok, o, pts = [];
    W.objs.forEach(function (o) { if (B.objects[o.type] && B.objects[o.type].water) pts.push([o.x, o.y]); });
    for (i = 0; i < N; i++) {
      if (W.paddy[i] !== 2) continue;
      x = i % COLS; y = (i / COLS) | 0; ok = false;
      for (yy = Math.max(0, y - R); yy <= Math.min(ROWS - 1, y + R) && !ok; yy++)
        for (xx = Math.max(0, x - R); xx <= Math.min(COLS - 1, x + R); xx++) if (W.terrain[yy * COLS + xx] === T.WATER) { ok = true; break; }
      for (o = 0; o < pts.length && !ok; o++) if (Math.abs(pts[o][0] - x) <= R && Math.abs(pts[o][1] - y) <= R) ok = true;
      F.src[i] = ok ? 1 : 0;
    }
  }
  F.watered = function (i) { return !!F.src[i]; };

  function floorKind(i) {
    if (!W.paddy[i] || W.paddy[i] === 3) return 0;
    if (W.paddy[i] === 2) return F.wl[i] >= FC.wetMin ? F.FK.BED : F.FK.BEDDRY;
    if (F.crop[i] === 2) return F.FK.ANI;
    if (F.wl[i] >= FC.wetMin) return F.FK.WATER;
    return F.crop[i] ? F.FK.TUYO : F.FK.LINANG;
  }
  // floor kinds changed -> repaint the ground (MapArt calls F.paintTiles); stage changes only touch the plants
  F.refresh = function () {
    var i, ch = false, k;
    for (i = 0; i < N; i++) { k = floorKind(i); if (k !== F.fk[i]) { F.fk[i] = k; ch = true; } }
    F.rev++;
    if (ch) F.repaint();
  };
  F.repaint = function () { if (B.MapArt && B.MapArt.patch) B.MapArt.patch(); };

  // palayan water moves plot to plot: the tile at the river/kanal fills first, the next fills once its neighbour is past
  // FC.flowFront, so water runs along joined plots. Plots with no source share their water (levels even out over
  // FC.shareH) and slowly dry. Results go to F.nw, then tick copies them into F.wl.
  function flow(step, hr) {
    var i, k, x, y, j, s, n, m, fr = FC.flowFront || 0.4;
    for (i = 0; i < N; i++) {
      if (W.paddy[i] !== 1) continue;
      x = i % COLS; y = (i / COLS) | 0; s = 0; n = 0; m = 0;
      for (k = 0; k < 4; k++) {
        var xx = x + NB[k][0], yy = y + NB[k][1]; if (xx < 0 || yy < 0 || xx >= COLS || yy >= ROWS) continue;
        j = yy * COLS + xx; if (W.paddy[j] !== 1) continue;
        s += F.wl[j]; n++; if (F.wl[j] > m) m = F.wl[j];
      }
      var w = F.wl[i];
      if (F.src[i] && (F.edge[i] || m >= fr)) w = Math.min(1, w + step / (FC.fillH * hr));        // fed: the front reaches it
      else {
        if (n) w += (s / n - w) * Math.min(1, step / ((FC.shareH || 1) * hr));                       // shares with joined plots
        if (!F.src[i]) w -= step / (FC.dryH * hr);                                                     // no source: dries slowly
      }
      F.nw[i] = Math.max(0, Math.min(1, w));
    }
  }
  var acc = 0, hAcc = 0, saidDry = -1, saidRipe = -1;
  F.tick = function (dt) {
    var hr = cfg.daySec / 24, i, step, ripe = 0, dryRice = 0, dead = 0, was, at = null, ripeName = null;
    acc += dt; if (acc < 0.25) return; step = acc; acc = 0;
    hAcc += step; if (F.dirty || hAcc > hr * 0.5) { sources(); hAcc = 0; }
    flow(step, hr);
    for (i = 0; i < N; i++) {
      if (!W.paddy[i]) continue;
      if (W.paddy[i] === 3) { F.wl[i] = 1; } else if (W.paddy[i] === 1) F.wl[i] = F.nw[i];
      else if (F.src[i]) F.wl[i] = Math.min(1, F.wl[i] + step / (FC.fillH * hr));
      else F.wl[i] = Math.max(0, F.wl[i] - step / (FC.dryH * hr));
      if (F.crop[i] !== 1) continue;
      // E2: a family harvests its own ripe plot (or picks its ripe tree) without being told
      if (B.House.own[i] && !F.order[i] && F.g[i] >= 1 && (W.paddy[i] !== 3 || F.dry[i] <= W.time)) F.order[i] = 3;
      if (W.paddy[i] === 3) {                                       // trees: rain-fed, just slow
        was = F.g[i]; F.g[i] = Math.min(1, F.g[i] + step / (B.crops[CO[F.crop2[i]]].grow * cfg.daySec));
        if ([0.08, 0.2, 0.45, 1].some(function (q) { return was < q && F.g[i] >= q; })) F.rev++;
        continue;
      }
      if (F.wl[i] >= FC.wetMin) {
        F.dry[i] = Math.max(0, F.dry[i] - step / hr);
        was = F.g[i]; F.g[i] = Math.min(1, F.g[i] + step / (B.crops[CO[F.crop2[i]]].grow * cfg.daySec));
        if (F.g[i] >= 1 && was < 1 && !B.House.own[i]) { ripe++; ripeName = B.crops[CO[F.crop2[i]]].name; at = { x: i % COLS + 0.5, y: ((i / COLS) | 0) + 0.5 }; }
        if ((was < 0.25) !== (F.g[i] < 0.25) || (was < 0.12) !== (F.g[i] < 0.12)) F.rev++;
      } else {
        F.dry[i] += step / hr; dryRice++; if (!at) at = { x: i % COLS + 0.5, y: ((i / COLS) | 0) + 0.5 };
        if (F.dry[i] > FC.dieDays * 24) { F.crop[i] = 3; F.dry[i] = 0; dead++; }
      }
    }
    if (ripe && saidRipe !== W.day && B.notify) { saidRipe = W.day; B.notify(B.T('f_ripe').replace(/palay|Palay/, ripeName || 'Palay'), at, 'good', undefined, false, true); }
    if (dryRice && saidDry !== W.day && B.notify) { saidDry = W.day; B.notify(B.T('f_dry'), at); }
    if (dead && B.notify) B.notify(B.T('f_dead'), at);
    F.refresh();
  };

  // ---- the map's own paddies: read their look (flooded / green / golden) once from the baked ground
  F.scan = function () {
    if (F.scanned) return;
    if (!W.map) { F.gulayan(); F.scanned = true; return; }
    var g = B.MapArt.baseImage && B.MapArt.baseImage();     // the baked picture, not the repainted copy
    if (!g || !g.width) return;
    var c = document.createElement('canvas'), d, x, y, xx, yy, p, r, gg, b, wc, gc, oc, i;
    c.width = g.width; c.height = g.height; c.getContext('2d').drawImage(g, 0, 0);
    try { d = c.getContext('2d').getImageData(0, 0, g.width, g.height).data; } catch (e) { F.scanned = true; return; }
    for (i = 0; i < N; i++) {
      if (!W.paddy[i] || F.crop[i] || F.wl[i]) continue;
      x = i % COLS; y = (i / COLS) | 0; wc = gc = oc = 0;
      for (yy = 0; yy < 16; yy++) for (xx = 0; xx < 16; xx++) {
        p = ((y * 16 + yy) * g.width + x * 16 + xx) * 4; r = d[p]; gg = d[p + 1]; b = d[p + 2];
        if (gg > r + 5 && b >= gg - 16 && b > r && r > 90) wc++;
        else if (r > 170 && gg > 140 && b < 90 && r >= gg) oc++;           // golden heads (the pilapil earth is darker)
        else if (gg > r + 15 && gg > b + 30) gc++;
      }
      F.wl[i] = FC.startWl;                                    // still wet from before; dries out unless a kanal reaches it
      if (oc > wc && oc > gc) { F.crop[i] = 1; F.g[i] = 1; }
      else if (gc > wc) { F.crop[i] = 1; F.g[i] = 0.55; }
    }
    F.gulayan();
    F.scanned = true; F.dirty = true; F.refresh();
    // warn only when there are real palayan plots (kind 1, not kama beds) and none of them has a water source yet
    setTimeout(function () {
      var any = false, fed = false, i;
      for (i = 0; i < N; i++) if (W.paddy[i] === 1) { any = true; if (F.src[i]) { fed = true; break; } }
      if (B.notify && any && !fed) B.notify(B.T('f_need'));
    }, 4000);
  };

  // the old yard 'gulayan' object becomes a real kama bed (2x2) with pechay already growing
  F.gulayan = function () {
    var L = W.objs.filter(function (o) { return o.type === 'gulayan'; });
    L.forEach(function (o) {
      var x0 = o.x, y0 = o.y, w = o.w, h = o.h, x, y, i; W.removeObject(o.id);
      for (y = y0; y < y0 + h; y++) for (x = x0; x < x0 + w; x++) { i = y * COLS + x; W.paddy[i] = 2; F.crop[i] = 1; F.crop2[i] = CO.indexOf('pechay'); F.g[i] = 0.5; F.wl[i] = 1; }
    });
    if (L.length) { F.dirty = true; F.refresh(); }
  };
  F.slow = function (i) { return W.paddy[i] === 1 && F.wl[i] >= FC.wetMin ? FC.wadeSlow : W.paddy[i] === 2 ? FC.bedSlow : 1; };

  F.reset = function () {
    F.crop2.fill(0); F.ocrop.fill(0); F.seeds = Object.assign({}, B.startSeeds); F.store = {};
    F.crop.fill(0); F.g.fill(0); F.wl.fill(0); F.dry.fill(0); F.src.fill(0); F.order.fill(0); F.claim.fill(0); F.bayan.fill(0); F.block.fill(0); F.fk.fill(0);
    F.scanned = false; F.dirty = true; F.rev++; F.peddler = cfg.daySec * FC.peddlerDays;
  };
  F.save = function () {
    var out = [], i;
    for (i = 0; i < N; i++) if (W.paddy[i] || F.order[i]) out.push([i, W.paddy[i], F.crop[i], Math.round(F.g[i] * 1000), Math.round(F.wl[i] * 100), F.order[i], Math.round(F.dry[i] * 10), F.crop2[i], F.ocrop[i], F.bayan[i]]);
    return { s: F.scanned ? 1 : 0, t: out, sd: F.seeds, st: F.store, pd: F.peddler };
  };
  F.load = function (d) {
    F.reset();
    if (!d) return;                                            // older save: read the map's paddies again
    W.paddy.fill(0);
    F.scanned = !!d.s;
    d.t.forEach(function (a) { var i = a[0]; W.paddy[i] = a[1]; F.crop[i] = a[2]; F.g[i] = a[3] / 1000; F.wl[i] = a[4] / 100; F.order[i] = a[5]; F.dry[i] = (a[6] || 0) / 10; F.crop2[i] = a[7] || 0; F.ocrop[i] = a[8] || 0; F.bayan[i] = a[9] || 0; });
    if (d.sd) F.seeds = Object.assign({}, B.startSeeds, d.sd); if (d.st) F.store = d.st; if (d.pd) F.peddler = d.pd;
    F.gulayan();
    F.dirty = true; F.refresh();
  };
  B.Farm = F;
})(window.BRGY);
