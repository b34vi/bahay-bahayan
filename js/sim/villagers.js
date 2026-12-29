(function (B) {
  var cfg = B.cfg, W = B.World, PF = B.Path, COLS = cfg.cols, N = COLS * cfg.rows;
  var NK = B.needKeys, ND = B.needs, OB = B.objects;
  var list = [], nextId = 1, seedS = 777, timer = 0, tmp = new Int32Array(512);
  var nx = 0, ny = 0, bi = -1, bd = 0, fx = 0, fy = 0, rx = 0, ry = 0, rkind = 0, robj = null;

  function rnd() {
    seedS = (seedS + 0x6D2B79F5) >>> 0;
    var t = seedS;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  }
  function isNight() {
    var p = (W.time % cfg.daySec) / cfg.daySec;
    return p >= cfg.nightStart || p < cfg.nightEnd;
  }
  function nearestWalkable(x, y) {
    var r, dx, dy;
    for (r = 0; r <= 8; r++) for (dy = -r; dy <= r; dy++) for (dx = -r; dx <= r; dx++) {
      if (Math.max(Math.abs(dx), Math.abs(dy)) !== r) continue;
      if (W.walkable(x + dx, y + dy)) { nx = x + dx; ny = y + dy; return true; }
    }
    return false;
  }
  function consider(x, y) {
    if (!W.walkable(x, y)) return;
    var d = Math.abs(x - fx) + Math.abs(y - fy);
    if (d < bd) { bd = d; bi = y * COLS + x; }
  }
  // walkable tile touching a footprint, nearest to (px,py); -1 if none
  function adj(x, y, w, h, px, py) {
    var xx, yy;
    bi = -1; bd = 1e9; fx = px; fy = py;
    for (xx = x; xx < x + w; xx++) { consider(xx, y - 1); consider(xx, y + h); }
    for (yy = y; yy < y + h; yy++) { consider(x - 1, yy); consider(x + w, yy); }
    return bi;
  }

  // where to stand, as tile offsets from the object, per facing: S, W, N, E
  var SPOTS = {
    hoop: [[[0, 2], [-1, 2], [1, 2]], [[-2, 0], [-2, 1], [-2, -1]], [[0, -2], [-1, -2], [1, -2]], [[2, 0], [2, 1], [2, -1]]],
    karaoke: [[[0, 1], [-1, 1], [1, 1]], [[-1, 0], [-1, 1], [-1, -1]], [[0, -1], [-1, -1], [1, -1]], [[1, 0], [1, 1], [1, -1]]],
    store: [[[1, -1]], [[1, 1]], [[1, 1]], [[-1, 1]]] // the shopkeeper stands behind the counter
  };
  function spotFor(b, v, sx, sy) {
    var s = SPOTS[b.type], i, k, x, y, d, u;
    if (s) {
      s = s[b.rot & 3];
      for (i = 0; i < s.length; i++) {
        x = b.x + s[i][0]; y = b.y + s[i][1];
        if (!W.walkable(x, y)) continue;
        d = y * COLS + x;
        for (k = 0; k < list.length; k++) { u = list[k]; if (u !== v && u.kind && u.bid === b.id && u.dest === d) break; }
        if (k === list.length) return d;
      }
    }
    return adj(b.x, b.y, b.w, b.h, sx, sy);
  }

  function create(name, x, y) {
    var v = {
      id: nextId++, name: name, x: x, y: y, px: x, py: y, ux: x, uy: y, inBed: false, sel: false,
      n: { hunger: 1, rest: 1, fun: 1, hygiene: 1, cr: 1 }, mood: 1, sick: 0, after: '', lastTile: -1, view: 0, flip: 1, walked: 0,
      home: 0, job: 0, fam: 0, age: 30, male: false, mom: 0, dad: 0, spouse: 0, sib: 0, chase: 0, ph: 0, kind: '', need: '', bid: 0, rt: 0, tx: 0, ty: 0, dest: 0, t: 0, wait: 0, cool: 0,
      path: new Int32Array(512), plen: 0, pi: 0,
      color: 'hsl(' + ((nextId * 67) % 360) + ',55%,52%)'
    };
    list.push(v);
    return v;
  }

  function goTo(v, dest) {
    var n = PF.find(Math.floor(v.x), Math.floor(v.y), dest % COLS, (dest / COLS) | 0, v.path, v.path.length);
    if (n < 0) return false;
    v.plen = n; v.pi = 0; v.dest = dest;
    return true;
  }
  function endIntent(v) {
    var i, b;
    v.cap = null;
    if (v.kind === 'rice' && v.job2) { B.Rice.release(v.job2); v.job2 = null; }
    if (v.kind === 'repair') {
      if (v.rt === 0) { i = v.ty * COLS + v.tx; if (W.claim[i] === v.id) W.claim[i] = 0; }
      else { b = W.byId[v.bid]; if (b && b.repairBy === v.id) b.repairBy = 0; }
    } else if (v.kind === 'build') {
      i = v.ty * COLS + v.tx; if (W.claim[i] === v.id) W.claim[i] = 0;
    } else if (v.kind === 'move') {
      b = W.moveOf(v.bid);
      if (b && b.claim === v.id) { b.claim = 0; if (b.carried) W.putDown(b); } // carried: set it where it was going
    } else if (v.kind === 'terra') {
      i = v.ty * COLS + v.tx; if (TF.claim[i] === v.id) TF.claim[i] = 0;
    } else if (v.kind === 'scoop' || v.kind === 'bury' || v.kind === 'pulot' || v.kind === 'sunog') {
      B.Trash.release(v.id); B.Trash.unclaimBurn(v.id);
      if (v.kind === 'bury' && v.job2) { W.poop.push(v.job2.p.slice(0, 3)); }   // dropped it on the way: the poop is back
      v.job2 = null;
    } else if (v.kind === 'farm') {
      i = v.ty * COLS + v.tx; if (FM.claim[i] === v.id) FM.claim[i] = 0;
    } else if (v.kind === 'sweep') {
      B.Clean.release(v.id);
    } else if (v.kind === 'chop') {
      i = v.ty * COLS + v.tx; if (W.chopClaim[i] === v.id) W.chopClaim[i] = 0;
    }
    if (v.kind === 'sit') { b = W.byId[v.bid]; if (b && b.sitter === v.id) b.sitter = 0; }
    if (v.inBed || v.down) { v.inBed = v.down = false; v.x = v.ux; v.y = v.uy; v.px = v.x; v.py = v.y; }
    v.lie = 0; v.shop = false;
    v.ph = 0; v.kind = '';
  }
  function begin(v, kind, bid, need, dest) {
    v.kind = kind; v.bid = bid; v.need = need || '';
    if (!goTo(v, dest)) { endIntent(v); v.cool = cfg.decideCooldown; return false; }
    v.ph = 1; v.t = 0;
    return true;
  }
  // no bed: lie on the floor. Indoors if there is room, near family; otherwise outside.
  function freeToLie(v, x, y) {
    var i = y * COLS + x, k, u, ux, uy;
    if (!W.walkable(x, y) || W.wall[i] || W.rsv[i]) return false;
    for (k = 0; k < list.length; k++) {
      u = list[k];
      if (u === v || !u.lie) continue;
      ux = u.spot % COLS; uy = (u.spot / COLS) | 0;
      if (y >= uy && y <= uy + (u.lie === 2 ? 1 : 0) && x >= ux && x <= ux + (u.lie === 1 ? 1 : 0)) return false;
    }
    return true;
  }
  var tried = [];
  function liesDown(v, outside) {
    tried.length = 0;
    while (tried.length < 12) if (tryLie(v, outside)) return true; else if (!v.spot) return false;
    return false;
  }
  function tryLie(v, outside) {
    v.spot = 0;
    var i, x, y, k, u, r, s, lie, best = -1, bestLie = 0, bestS = -1e9, sx = Math.floor(v.x), sy = Math.floor(v.y);
    for (i = 0; i < N; i++) {
      x = i % COLS; y = (i / COLS) | 0;
      r = W.roomAt(x, y);
      if (outside && r && r.indoor) continue;
      if (!(r && r.indoor) && Math.abs(x - sx) + Math.abs(y - sy) > 6) continue; // outside: stay close
      if (!freeToLie(v, x, y) || tried.indexOf(i) >= 0) continue;
      lie = freeToLie(v, x + 1, y) ? 1 : 0; // the side-lying art is sideways only
      if (!lie) continue;
      s = -Math.abs(x - sx) - Math.abs(y - sy);
      if (r && r.indoor) {
        s += 1000;
        for (k = 0; k < list.length; k++) { u = list[k]; if (u !== v && u.fam === v.fam && roomOfBed(u) === r) { s += 200; break; } }
      }
      if (W.wall[i + COLS] || (lie === 1 && W.wall[i + 1 + COLS])) s -= 100; // the front wall would hide them
      if (s > bestS) { bestS = s; best = i; bestLie = lie; }
    }
    if (best < 0) return false;
    tried.push(best);
    v.spot = best; v.lie = bestLie;
    if (begin(v, 'sleep', 0, 'rest', best)) return true;
    v.spot = best; // unreachable: try the next best
    return false;
  }
  function arrive(v) {
    v.ph = 2; v.t = 0;
    if (v.kind === 'sleep' && !v.bid && v.lie) {
      v.ux = v.x; v.uy = v.y;
      v.x = v.spot % COLS + (v.lie === 1 ? 1 : 0.5); v.y = ((v.spot / COLS) | 0) + (v.lie === 1 ? 0.5 : 1); v.px = v.x; v.py = v.y;
      v.down = true;
    }
    if (v.kind === 'sleep' && v.bid) {
      var b = W.byId[v.bid];
      if (b) {
        v.ux = v.x; v.uy = v.y;
        v.x = b.x + b.w / 2; v.y = b.y + b.h / 2; v.px = v.x; v.py = v.y;
        v.inBed = true;
      }
    }
  }

  function nearestOf(type, sx, sy, r, v) {
    var i, o, best = null, bd = r;
    for (i = 0; i < W.objs.length; i++) { o = W.objs[i]; if (o.type === type && mine(o, v) && Math.abs(o.x - sx) + Math.abs(o.y - sy) < bd) { bd = Math.abs(o.x - sx) + Math.abs(o.y - sy); best = o; } }
    return best;
  }
  // no bath / CR with water near: walk to the nearest bank of the river or a pond and wash there
  var BQ = new Int32Array(N), BSEEN = new Uint8Array(N), bankSaid = -1;
  function findBank(v, sx, sy) {
    var h = 0, t = 0, i, x, y, k, n, nx, ny, D = [1, 0, -1, 0, 0, 1, 0, -1], seen = [];
    if (!W.walkable(sx, sy)) return -1;
    BQ[t++] = sy * COLS + sx; BSEEN[sy * COLS + sx] = 1; seen.push(sy * COLS + sx);
    var found = -1;
    while (h < t && t < cfg.bankSearch) {
      i = BQ[h++]; x = i % COLS; y = (i / COLS) | 0;
      for (k = 0; k < 8; k += 2) {
        nx = x + D[k]; ny = y + D[k + 1]; if (nx < 0 || ny < 0 || nx >= COLS || ny >= W.rows) continue;
        n = ny * COLS + nx;
        if (W.terrain[n] === W.T.WATER && !(B.Terra.bridge[n] > 0)) { found = i; v.wx = nx; v.wy = ny; break; }
      }
      if (found >= 0) break;
      for (k = 0; k < 8; k += 2) {
        nx = x + D[k]; ny = y + D[k + 1]; if (nx < 0 || ny < 0 || nx >= COLS || ny >= W.rows) continue;
        n = ny * COLS + nx; if (BSEEN[n] || !W.walkable(nx, ny)) continue;
        BSEEN[n] = 1; seen.push(n); BQ[t++] = n;
      }
    }
    for (k = 0; k < seen.length; k++) BSEEN[seen[k]] = 0;
    return found;
  }
  // furniture placed around someone (or a tight starter house) can box them in: step out to the nearest open tile
  function boxed(x, y) {
    for (var k = 0; k < 8; k++) if (W.walkable(x + [1, -1, 0, 0, 1, 1, -1, -1][k], y + [0, 0, 1, -1, 1, -1, 1, -1][k])) return false;
    return true;
  }
  function unstick(v) {
    var sx = Math.floor(v.x), sy = Math.floor(v.y), r, x, y;
    for (r = 1; r <= 6; r++) for (y = sy - r; y <= sy + r; y++) for (x = sx - r; x <= sx + r; x++) {
      if (Math.max(Math.abs(x - sx), Math.abs(y - sy)) !== r || !W.walkable(x, y) || boxed(x, y)) continue;
      v.x = v.px = x + 0.5; v.y = v.py = y + 0.5; v.plen = 0; return;
    }
  }
  function riverDirty(x, y) {                                    // poop near this stretch of bank makes the water dirty
    var r = cfg.river.poopR, p, k;
    for (k = 0; k < W.poop.length; k++) { p = W.poop[k]; if (Math.abs(p[0] - x) <= r && Math.abs(p[1] - y) <= r) return true; }
    return false;
  }
  var poopSaid = -1;
  function poop(v, sx, sy) {                                     // no CR: goes behind the nearest bush, the barangay notices
    W.poop.push([sx, sy, W.time]); v.n.cr = 1; v.n.hygiene = Math.max(0, v.n.hygiene - 0.2);
    v.cool = cfg.decideCooldown;
    if (poopSaid !== W.day && B.notify) { poopSaid = W.day; B.notify('No CR near water: ' + v.name + ' went outside. Build a kubeta or inodoro by a poso.', { x: sx, y: sy }); }
  }
  function stepPoop(tile) {
    for (var i = 0; i < W.poop.length; i++) if (W.poop[i][1] * COLS + W.poop[i][0] === tile) return true;
    return false;
  }
  function mine(o, v) { return B.House.mayUse(o.y * COLS + o.x, v); }
  function providerFor(need, v) {
    var home = W.byId[v.home], i, o, best = null, d, bestD = 1e9;
    if (need === 'rest' && home) { best = home; bestD = Math.abs(home.x - v.x) + Math.abs(home.y - v.y); } // a nearer duyan wins in the day
    for (i = 0; i < W.objs.length; i++) {
      o = W.objs[i];
      if (!OB[o.type].provides || !OB[o.type].provides[need] || need === 'rest' && o.type === 'bed') continue;
      if (!mine(o, v)) continue;                                     // another family's kalan / CR / table
      if (o.type === 'hoop' && (isElder(v) || isMother(v))) continue; // lola and the nanays don't play basketball
      if (OB[o.type].wet && !W.wetOK(o)) continue;                    // bath, CR, labahan need water near
      d = Math.abs(o.x - v.x) + Math.abs(o.y - v.y);
      if (d < bestD) { bestD = d; best = o; }
    }
    return best;
  }
  function findChop(v) {
    var i, d, best = -1, bestD = 1e9, x, y;
    for (i = 0; i < N; i++) {
      if (!W.desig[i] || W.chopClaim[i] || W.terrain[i] !== W.T.JUNGLE || W.block[i] > W.time) continue;
      if (W.resAt[i] && !W.ripe(W.resAt[i] - 1)) continue; // fruit not back yet
      x = i % COLS; y = (i / COLS) | 0;
      d = Math.abs(x - v.x) + Math.abs(y - v.y);
      if (d < bestD) { bestD = d; best = i; }
    }
    if (best < 0) return false;
    rx = best % COLS; ry = (best / COLS) | 0;
    return true;
  }
  // walls and windows wait while floor next to them is still to be laid, so nobody gets shut out
  function floorPending(x, y) {
    var dx, dy, i;
    for (dy = -1; dy <= 1; dy++) for (dx = -1; dx <= 1; dx++) {
      if (!W.inb(x + dx, y + dy)) continue;
      i = (y + dy) * COLS + x + dx;
      if (W.bp[i] === W.FLOOR && W.block[i] <= W.time) return true;
    }
    return false;
  }
  // raise walls from the unfloored side when there is one, so the builder stays outside
  function outside(x, y, px, py) {
    var k, nx, ny, d, best = -1, bestD = 1e9;
    for (k = 0; k < 4; k++) {
      nx = x + (k === 0 ? 1 : k === 1 ? -1 : 0); ny = y + (k === 2 ? 1 : k === 3 ? -1 : 0);
      if (!W.walkable(nx, ny) || W.floor[ny * COLS + nx]) continue;
      d = Math.abs(nx - px) + Math.abs(ny - py);
      if (d < bestD) { bestD = d; best = ny * COLS + nx; }
    }
    return best;
  }
  // nearest unclaimed blueprint with a free neighbour, floors first; unreachable ones are skipped for a while
  function startBuild(v, sx, sy) {
    var i, d, best = -1, bestD = 1e9, x, y;
    for (i = 0; i < N; i++) {
      if (!W.bp[i] || W.claim[i] || W.block[i] > W.time || W.terrain[i] !== W.T.GRASS) continue; // a tree on the plan is cut first
      if (!W.paid[i] && !W.hasMat(W.matFor(i))) continue; // old unpaid blueprints still wait for wood, stone or bamboo
      x = i % COLS; y = (i / COLS) | 0;
      if ((W.bp[i] === W.WALL || W.bp[i] === W.WINDOW) && floorPending(x, y)) continue;
      d = Math.abs(x - v.x) + Math.abs(y - v.y) + (W.bp[i] === W.FLOOR ? 0 : 1000);
      if (d < bestD) { bestD = d; best = i; }
    }
    if (best < 0) return false;
    x = best % COLS; y = (best / COLS) | 0;
    d = W.bp[best] === W.FLOOR ? -1 : outside(x, y, sx, sy);
    if (d < 0) d = adj(x, y, 1, 1, sx, sy);
    if (d >= 0) {
      W.claim[best] = v.id; v.tx = x; v.ty = y;
      if (begin(v, 'build', 0, '', d)) return true;
    }
    W.block[best] = W.time + cfg.blockSec / 6;
    return false;
  }
  // terraforming orders: dig, fill, bridge, stones. Fill waits for lupa, bridges for bamboo or stone.
  var TF = B.Terra;
  function startTerra(v, sx, sy) {
    var i, d, best = -1, bestD = 1e9, x, y;
    for (i = 0; i < N; i++) {
      if (!TF.order[i] || TF.claim[i] || TF.block[i] > W.time) continue;
      if (!W.hasMat(TF.cost(TF.order[i], i))) continue;
      x = i % COLS; y = (i / COLS) | 0;
      d = Math.abs(x - v.x) + Math.abs(y - v.y);
      if (d < bestD) { bestD = d; best = i; }
    }
    if (best < 0) return false;
    x = best % COLS; y = (best / COLS) | 0;
    d = adj(x, y, 1, 1, sx, sy);
    if (d >= 0) { TF.claim[best] = v.id; v.tx = x; v.ty = y; v.tfk = TF.order[best]; if (begin(v, 'terra', 0, '', d)) return true; }
    TF.block[best] = W.time + cfg.blockSec / 3;
    return false;
  }
  // palayan orders: till, plant, reap. The worker stands on the plot tile (wading when it is flooded).
  var FM = B.Farm;
  function startFarm(v, sx, sy) {
    var i, d, best = -1, bestD = 1e9, x, y;
    for (i = 0; i < N; i++) {
      if (!FM.order[i] || FM.claim[i] || FM.block[i] > W.time || !FM.ready(i)) continue;
      if (!FM.bayan[i] && !B.House.mayUse(i, v)) continue;        // a family works its own plot, unless bayanihan
      x = i % COLS; y = (i / COLS) | 0;
      d = Math.abs(x - v.x) + Math.abs(y - v.y);
      if (d < bestD) { bestD = d; best = i; }
    }
    if (best < 0) return false;
    x = best % COLS; y = (best / COLS) | 0;
    FM.claim[best] = v.id; v.tx = x; v.ty = y; v.fk = FM.order[best];
    if (begin(v, 'farm', 0, '', best)) return true;
    FM.claim[best] = 0; FM.block[best] = W.time + cfg.blockSec / 3;
    return false;
  }
  // C3/C4: scoop poop -> bury in a dry hukay; pick up litter; burn a full basurahan at the sigaan
  var TR = B.Trash;
  function toward(v, x, y, w, h, kind, sx, sy) {               // walk onto a walkable tile, else beside it
    var i = y * COLS + x, d = W.walkable(x, y) && w === 1 && h === 1 ? i : adj(x, y, w, h, sx, sy);
    return d >= 0 && begin(v, kind, 0, '', d);
  }
  function startClean(v, sx, sy) {
    var j;
    if (!isKid(v) && (j = TR.pickBurn(v))) {
      v.job2 = j; if (toward(v, j.fire.x, j.fire.y, 1, 1, 'sunog', sx, sy)) return true;
      TR.unclaimBurn(v.id); v.job2 = null;
    }
    if (!isKid(v) && !isElder(v) && (j = TR.pickScoop(v))) {
      v.job2 = j; v.tx = Math.floor(j.p[0]); v.ty = Math.floor(j.p[1]);
      if (toward(v, v.tx, v.ty, 1, 1, 'scoop', sx, sy)) return true;
      TR.release(v.id); v.job2 = null;
    }
    if (!isKid(v) && (j = TR.pickLitter(v))) {
      v.job2 = j; v.tx = j.l[0]; v.ty = j.l[1];
      if (toward(v, v.tx, v.ty, 1, 1, 'pulot', sx, sy)) return true;
      TR.release(v.id); v.job2 = null;
    }
    return false;
  }
  function startShop(v, sx, sy) {
    if (!B.House.list.length || !B.Store.wantBigas(v.fam) || list.some(function (u) { return u.shop && u.fam === v.fam; })) return false;
    var o = B.Store.bigasStore(v.fam); if (!o) return false;
    var d = (o.rot & 2 ? o.y - 1 : o.y + 1) * COLS + o.x + 1;
    if (!W.walkable(d % COLS, (d / COLS) | 0)) d = adj(o.x, o.y, o.w, o.h, sx, sy);
    if (d < 0 || !begin(v, 'buy', o.id, '', d)) return false;
    v.shop = true; return true;
  }
  function startCook(v, sx, sy) {
    var hh = B.Cook.hh();
    if (!B.Cook.needCook(v.fam) || !B.Cook.best(v.fam) || list.some(function (u) { return u.kind === 'cook' && (!hh || u.fam === v.fam); })) return false;   // one cook per household
    var st = B.Cook.stations(), best = null, bd = 1e9, d;
    st.forEach(function (o) { d = Math.abs(o.x - sx) + Math.abs(o.y - sy); if (d < bd && !o.use && mine(o, v)) { bd = d; best = o; } });
    if (!best) return false;
    d = adj(best.x, best.y, best.w, best.h, sx, sy);
    return d >= 0 && begin(v, 'cook', best.id, '', d);
  }
  // rice chain jobs (js/sim/rice.js): walk beside the station (onto the trapal for raking), work, change the stock
  function startRice(v, sx, sy) {
    var j = B.Rice.pick(v, isKid(v), isElder(v)); if (!j) return false;
    var o = j.o, d = j.kind === 'kalaykay' ? (o.y + 1) * COLS + o.x + 1 : adj(o.x, o.y, o.w, o.h, sx, sy);
    B.Rice.claimJob(j, v); v.job2 = j;
    if (d >= 0 && begin(v, 'rice', o.id, '', d)) return true;
    B.Rice.release(j); v.job2 = null; return false;
  }
  // sweeping: a Linis room first (linisOnly), else a room past cfg.clean.sweepAt. Stands on the dirtiest tile.
  function startSweep(v, linisOnly) {
    for (var k = 0; k < 4; k++) {                                // a few tries: some floor is boxed in by furniture
      var i = B.Clean.target(v, linisOnly);
      if (i < 0) return false;
      v.tx = i % COLS; v.ty = (i / COLS) | 0;
      if (begin(v, 'sweep', 0, '', i)) return true;
      B.Clean.unreachable(i); B.Clean.release(v.id);
    }
    return false;
  }
  // a move order: walk to the object; the destination must be reachable from there
  function startMove(v, sx, sy) {
    var i, m, o, d, e;
    for (i = 0; i < W.moves.length; i++) {
      m = W.moves[i]; o = m.obj;
      if (m.claim || m.carried || m.block > W.time || inUse(o.id)) continue;
      d = adj(o.x, o.y, o.w, o.h, sx, sy);
      if (d >= 0) {
        e = adj(m.x, m.y, m.w, m.h, d % COLS, (d / COLS) | 0);
        if (e >= 0 && PF.find(d % COLS, (d / COLS) | 0, e % COLS, (e / COLS) | 0, tmp, tmp.length) >= 0) {
          m.claim = v.id;
          if (begin(v, 'move', o.id, '', d)) return true;
          m.claim = 0;
        }
      }
      m.block = W.time + cfg.blockSec / 6;
    }
    return false;
  }
  function inUse(id) {
    for (var i = 0; i < list.length; i++) if (list[i].inBed && list[i].bid === id) return true;
    return false;
  }
  // idle kids play near mom or dad: run about, chase another kid, or hop on the spot
  function play(v, sx, sy) {
    var p = parentOf(v), cx = p ? Math.floor(p.x) : sx, cy = p ? Math.floor(p.y) : sy, r = rnd(), tries, tx, ty, o = null, i;
    v.chase = 0;
    if (r < 0.25 && (!p || Math.abs(cx - sx) + Math.abs(cy - sy) <= cfg.playRange + 1)) { // hop
      v.kind = 'play'; v.bid = 0; v.need = ''; v.ph = 2; v.t = 0; v.wait = 0.8 + rnd();
      return true;
    }
    for (i = 0; i < list.length; i++) {
      if (list[i] !== v && isKid(list[i]) && !list[i].inBed && Math.abs(list[i].x - cx) + Math.abs(list[i].y - cy) <= cfg.playRange * 2) o = list[i];
    }
    v.wait = 0.1 + rnd() * 0.4;
    if (o && r > 0.65) {
      tx = Math.floor(o.x); ty = Math.floor(o.y);
      if ((tx !== sx || ty !== sy) && W.walkable(tx, ty) && begin(v, 'play', 0, '', ty * COLS + tx)) { v.chase = o.id; return true; }
    }
    for (tries = 0; tries < 8; tries++) {
      tx = cx + Math.round((rnd() - 0.5) * 2 * cfg.playRange); ty = cy + Math.round((rnd() - 0.5) * 2 * cfg.playRange);
      if ((tx !== sx || ty !== sy) && W.walkable(tx, ty) && begin(v, 'play', 0, '', ty * COLS + tx)) return true;
    }
    return false;
  }
  function parentOf(v) {
    var a = byId(v.mom), b = byId(v.dad);
    if (a && a.inBed) a = null;
    if (b && b.inBed) b = null;
    if (!a || !b) return a || b;
    return Math.abs(a.x - v.x) + Math.abs(a.y - v.y) <= Math.abs(b.x - v.x) + Math.abs(b.y - v.y) ? a : b;
  }
  function isKid(v) { return v.age < 13; }
  function isElder(v) { return v.age >= 60; }
  function isMother(v) { if (v.male || isKid(v)) return false; for (var i = 0; i < list.length; i++) if (list[i].mom === v.id) return true; return false; }

  function occupied(x, y) {
    for (var i = 0; i < list.length; i++) if (Math.floor(list[i].x) === x && Math.floor(list[i].y) === y) return true;
    return false;
  }
  function findRepair(v) {
    var i, d, o, bestD = 1e9, x, y;
    rkind = -1; robj = null;
    for (i = 0; i < N; i++) {
      if (!W.wall[i] || W.hp[i] >= 90 || W.claim[i] || W.block[i] > W.time) continue;
      x = i % COLS; y = (i / COLS) | 0;
      d = Math.abs(x - v.x) + Math.abs(y - v.y);
      if (d < bestD) { bestD = d; rkind = 0; rx = x; ry = y; }
    }
    for (i = 0; i < W.objs.length; i++) {
      o = W.objs[i];
      if (o.hp >= 0.9 || o.repairBy || o.block > W.time) continue;
      d = Math.abs(o.x - v.x) + Math.abs(o.y - v.y);
      if (d < bestD) { bestD = d; rkind = 1; robj = o; }
    }
    return rkind >= 0;
  }

  // ---- everyday life: mano po when a kid meets an elder, a buy visit at an open sari-sari, sitting on a monobloc
  function standing(u) { return u.ph === 2 && (u.kind === 'wander' || u.kind === 'play') || u.ph === 0; }
  function social(v, sx, sy) {
    var i, u, o, d, best = null, bd = 1e9, r = rnd();
    if (isKid(v) && v.manoDay !== W.day) {
      for (i = 0; i < list.length; i++) {
        u = list[i];
        if (u === v || !isElder(u) || u.inBed || u.down || !standing(u)) continue;
        if (Math.abs(u.x - v.x) + Math.abs(u.y - v.y) > 2.5) continue;
        endIntent(u);
        v.kind = u.kind = 'mano'; v.ph = u.ph = 2; v.t = u.t = 0; v.wait = u.wait = 1.8; v.bid = u.bid = 0;
        v.partner = u.id; u.partner = v.id; v.manoDay = W.day;
        return true;
      }
    }
    if (r < cfg.buyChance) {                                    // a store with its keeper in: walk up to the window and buy
      for (i = 0; i < W.objs.length; i++) {
        o = W.objs[i];
        if (!B.Store.open(o)) continue;
        d = Math.abs(o.x - sx) + Math.abs(o.y - sy);
        if (d < bd && d < 30) { bd = d; best = o; }
      }
      if (best) {
        d = (best.rot & 2 ? best.y - 1 : best.y + 1) * COLS + best.x + 1;
        if (W.walkable(d % COLS, (d / COLS) | 0) && begin(v, 'buy', best.id, '', d)) return true;
      }
    }
    if (B.Animals.list.length && rnd() < (isKid(v) ? cfg.alaga.kid : cfg.alaga.adult)) {   // pet, feed or play with a rescued animal
      var an = null, ad = 1e9, q, aa;
      for (q = 0; q < B.Animals.list.length; q++) { aa = B.Animals.list[q]; d = Math.abs(aa.x - sx) + Math.abs(aa.y - sy); if (d < ad && d < cfg.alaga.reach && !aa.follow) { ad = d; an = aa; } }
      if (an) { var at = adj(Math.floor(an.x), Math.floor(an.y), 1, 1, sx, sy); if (at >= 0 && begin(v, 'alaga', 0, '', at)) { v.aid = an.id; return true; } }
    }
    // swimming: warm daytime hours, someone goes to the water and calls their idle family along (kids splash, adults swim/wade)
    var hr = B.Day.hour(), SW = cfg.swim;
    if (!isElder(v) && hr >= SW.from && hr < SW.to && v.n.fun < SW.below && rnd() < (isKid(v) ? SW.kid : SW.adult)) {
      d = findBank(v, sx, sy);
      if (d >= 0 && Math.abs(d % COLS - sx) + Math.abs(((d / COLS) | 0) - sy) < SW.reach && begin(v, 'swim', 0, '', d)) {
        var asked = 0;
        for (i = 0; i < list.length && asked < SW.family; i++) {
          u = list[i];
          if (u === v || u.fam !== v.fam || !standing(u) || u.inBed || u.down || isElder(u) || Math.abs(u.x - v.x) + Math.abs(u.y - v.y) > SW.call) continue;
          var ux = Math.floor(u.x), uy = Math.floor(u.y), ud = findBank(u, ux, uy);
          if (ud >= 0) { endIntent(u); if (begin(u, 'swim', 0, '', ud)) asked++; }
        }
        if (asked && B.notify && rnd() < 0.5) B.notify(v.name + "'s family went swimming.", function () { return { x: v.x, y: v.y, v: v.id }; });
        return true;
      }
    }
    best = null; bd = 1e9;
    if (!isKid(v) && r > 1 - cfg.sitChance) {                  // a free monobloc nearby: sit for a while
      for (i = 0; i < W.objs.length; i++) {
        o = W.objs[i];
        if (o.type !== 'chair' || o.sitter) continue;
        d = Math.abs(o.x - sx) + Math.abs(o.y - sy);
        if (d < bd && d < 16) { bd = d; best = o; }
      }
      if (best) {
        d = adj(best.x, best.y, 1, 1, sx, sy);
        if (d >= 0 && begin(v, 'sit', best.id, '', d)) { best.sitter = v.id; v.wait = 8 + rnd() * 10; return true; }
      }
    }
    return false;
  }

  function doChop(v, sx, sy) {
    var tx, ty, i, d;
    if (!findChop(v)) return false;
    tx = rx; ty = ry; i = ty * COLS + tx;
    if (W.resAt[i]) { var rb = W.resBox(W.resAt[i] - 1); d = adj(rb[0], rb[1], rb[2], rb[3], sx, sy); }
    else d = adj(tx, ty, 1, 1, sx, sy);
    if (d >= 0) { W.chopClaim[i] = v.id; v.tx = tx; v.ty = ty; if (begin(v, 'chop', 0, '', d)) return true; }
    W.block[i] = W.time + cfg.blockSec; return false;
  }
  function doRepair(v, sx, sy) {
    var tx, ty, i, d, b;
    if (!findRepair(v)) return false;
    if (rkind === 0) {
      tx = rx; ty = ry; i = ty * COLS + tx; d = adj(tx, ty, 1, 1, sx, sy);
      if (d >= 0) { W.claim[i] = v.id; v.rt = 0; v.tx = tx; v.ty = ty; if (begin(v, 'repair', 0, '', d)) return true; }
      W.block[i] = W.time + cfg.blockSec;
    } else {
      b = robj; d = adj(b.x, b.y, b.w, b.h, sx, sy);
      if (d >= 0) { b.repairBy = v.id; v.rt = 1; if (begin(v, 'repair', b.id, '', d)) return true; }
      b.block = W.time + cfg.blockSec;
    }
    return false;
  }
  // L6: work types in the kapitan's priority order. adult = elders skip it (kids never reach work). Order + off are saved ('jb').
  var JOBS = { defs: {
    linis:  { name: 'Linis orders',      fn: function (v) { return startSweep(v, true); } },
    cook:   { name: 'Cooking',           fn: startCook },
    farm:   { name: 'Farming',           adult: true, fn: startFarm },
    build:  { name: 'Building',          adult: true, fn: startBuild },
    move:   { name: 'Moving objects',    adult: true, fn: startMove },
    terra:  { name: 'Earthworks',        adult: true, fn: startTerra },
    rice:   { name: 'Rice (giik, bayo)', fn: startRice },
    clean:  { name: 'Trash and poop',    fn: startClean },
    sweep:  { name: 'Sweeping',          fn: function (v) { return startSweep(v, false); } },
    gather: { name: 'Gathering',         adult: true, fn: doChop },
    repair: { name: 'Repairs',           adult: true, fn: doRepair }
  }, order: null, off: {} };
  JOBS.base = ['linis', 'move', 'build', 'terra', 'farm', 'sweep', 'clean', 'rice', 'cook', 'gather', 'repair'];   // same order as before L6
  JOBS.reset = function () { JOBS.order = JOBS.base.slice(); JOBS.off = {}; };
  JOBS.move = function (k, d) { var i = JOBS.order.indexOf(k), j = i + d; if (i < 0 || j < 0 || j >= JOBS.order.length) return; JOBS.order[i] = JOBS.order[j]; JOBS.order[j] = k; };
  JOBS.toggle = function (k) { if (JOBS.off[k]) delete JOBS.off[k]; else JOBS.off[k] = 1; };
  JOBS.save = function () { return [JOBS.order, Object.keys(JOBS.off)]; };
  JOBS.load = function (d) {
    JOBS.reset(); if (!d) return;
    var o = (d[0] || []).filter(function (k) { return JOBS.defs[k]; });
    JOBS.base.forEach(function (k) { if (o.indexOf(k) < 0) o.push(k); });   // new job types join at the end
    JOBS.order = o; (d[1] || []).forEach(function (k) { if (JOBS.defs[k]) JOBS.off[k] = 1; });
  };
  JOBS.reset(); B.Jobs = JOBS;
  // one urgent need: start whatever fixes it. false = nothing here can, so the next need gets its turn
  function meet(v, k, night, sx, sy) {
    var b, d;
    if (k === 'hunger' && !night && !isKid(v) && !(v.sick > 0) && B.Cook.hh() && !B.Cook.servings(v.fam) && startCook(v, sx, sy)) return true;
    b = providerFor(k, v);
    if (b) { d = spotFor(b, v, sx, sy); if (d >= 0 && begin(v, 'need', b.id, k, d)) return true; }
    if (k === 'hunger') return B.Cook.has(v.fam) && begin(v, 'need', 0, 'hunger', sy * COLS + sx);   // L1: no kalan or table yet: eat where they stand
    if (k === 'cr') { poop(v, sx, sy); return true; }            // no CR with water near: goes outside
    if (k === 'hygiene' && !night) {                             // no bath with water near: wash at the river
      d = findBank(v, sx, sy);
      if (d >= 0 && begin(v, 'ilog', 0, 'hygiene', d)) {
        if (bankSaid !== W.day && B.notify) { bankSaid = W.day; B.notify(v.name + ' walked to the river to wash: slower, no privacy, never fully clean. A balde or poso nearby is better.'); }
        return true;
      }
    }
    if (k === 'fun' && !b) {
      v.miss = 1;
      if (funSaid !== W.day && B.notify) { funSaid = W.day; B.notify(v.name + ' has nothing to do for fun. Build a duyan or sampayan (Build > Fun).', { x: v.x, y: v.y, v: v.id }, 'warn', 12); }
    }
    return false;
  }
  var CAND = [], funSaid = -1;
  function decide(v) {
    var night = isNight(), i, j, k, n = 0, b, d, sx = Math.floor(v.x), sy = Math.floor(v.y), tries, tx, ty;
    v.urg = 0; v.miss = 0;
    if (boxed(sx, sy)) { unstick(v); sx = Math.floor(v.x); sy = Math.floor(v.y); }
    // nothing to eat last time: go work (harvest, cook) for a while instead of standing at an empty kalan
    var empty = v.noFood > W.time && !B.Cook.has(v.fam);
    for (i = 0; i < NK.length; i++) {                              // urgent needs, lowest first
      k = NK[i];
      if (v.n[k] >= cfg.critical || empty && k === 'hunger') continue;
      for (j = n++; j > 0 && v.n[CAND[j - 1]] > v.n[k]; j--) CAND[j] = CAND[j - 1];
      CAND[j] = k;
    }
    for (i = 0; i < n; i++) {
      if (CAND[i] === 'rest' && night) break;                      // sleep comes next anyway
      if (meet(v, CAND[i], night, sx, sy)) { v.urg = urgentMask(v); return; }
    }
    if (v.after === 'hang' && !night) {                          // washed clothes go on the sampayan
      v.after = ''; b = nearestOf('sampayan', sx, sy, 24, v);
      if (b) { d = spotFor(b, v, sx, sy); if (d >= 0 && begin(v, 'hang', b.id, '', d)) return; }
    }
    if (night) {
      b = W.byId[v.home];
      if (b) { d = adj(b.x, b.y, b.w, b.h, sx, sy); if (d >= 0 && begin(v, 'sleep', b.id, 'rest', d)) return; }
      if (liesDown(v, false) || liesDown(v, true)) return;
      v.kind = 'sleep'; v.bid = 0; v.cool = 0; // nowhere to walk to: lie down right here
      v.lie = 1; v.spot = sy * COLS + sx; arrive(v);
      return;
    }
    v.urg = urgentMask(v);   // from here on: work and idling
    if (isKid(v) && play(v, sx, sy)) return;
    if (!isKid(v) && !(v.sick > 0) && startShop(v, sx, sy)) return;   // E3: family low on bigas: buy at the sari-sari
    if (!isKid(v) && !(v.sick > 0)) {   // sick: no work until better
    b = W.byId[v.job];
    if (b) { d = spotFor(b, v, sx, sy); if (d >= 0 && begin(v, 'work', b.id, '', d)) return; }
    for (var jk = 0; jk < JOBS.order.length; jk++) {             // L6: the kapitan's work priority list
      var J = JOBS.defs[JOBS.order[jk]];
      if (!J || JOBS.off[JOBS.order[jk]] || (J.adult && isElder(v))) continue;
      if (J.fn(v, sx, sy)) return;
    }
    }
    if (social(v, sx, sy)) return;
    for (tries = 0; tries < 6; tries++) {
      tx = sx + Math.round((rnd() - 0.5) * 12); ty = sy + Math.round((rnd() - 0.5) * 12);
      if (W.walkable(tx, ty)) { v.wait = 1 + rnd() * 3; if (begin(v, 'wander', 0, '', ty * COLS + tx)) return; }
    }
    v.cool = cfg.decideCooldown;
  }

  function move(v, dt) {
    if (v.pi >= v.plen) { arrive(v); return; }
    var wp = v.path[v.pi], wx = wp % COLS, wy = (wp / COLS) | 0;
    if (!W.walkable(wx, wy)) {
      if (!goTo(v, v.dest)) { endIntent(v); v.cool = cfg.decideCooldown; }
      return;
    }
    var dx = wx + 0.5 - v.x, dy = wy + 0.5 - v.y, d = Math.sqrt(dx * dx + dy * dy), st = cfg.walkSpeed * (v.kind === 'play' ? cfg.runBoost : 1) * TF.slow(Math.floor(v.x), Math.floor(v.y)) * dt;
    // facing: 0 front, 1 side, 2 back
    // facing: change only when the new heading is clear (axis margin) and holds a moment, so corners don't flicker views
    // heading = toward a point 2 waypoints ahead, so staircase paths read as one direction (no flicker), and a real
    // turn shows as soon as the path bends. The new view must stay the same candidate for cfg.faceHold (game s).
    var hx = dx, hy = dy;
    if (v.pi + 1 < v.plen) { var wq = v.path[v.pi + 1]; hx = (wq % COLS) + 0.5 - v.x; hy = ((wq / COLS) | 0) + 0.5 - v.y; }
    var nv = v.view, nf = v.flip, ax = Math.abs(hx), ay = Math.abs(hy);
    if (ax > ay * 1.25) { nv = 1; nf = hx < 0 ? -1 : 1; }
    else if (ay > ax * 1.25) { nv = hy < 0 ? 2 : 0; nf = 1; }
    if (nv !== v.view || nf !== v.flip) {
      var cand = nv * 3 + nf;
      if (v.vc !== cand) { v.vc = cand; v.vt = 0; }
      v.vt = (v.vt || 0) + dt;
      if (v.vt >= cfg.faceHold || v.view === undefined) { v.view = nv; v.flip = nf; v.vt = 0; v.vc = -9; }
    } else { v.vt = 0; v.vc = -9; }
    v.walked += Math.min(d, st);
    if (d <= st) { v.x = wx + 0.5; v.y = wy + 0.5; v.pi++; }
    else { v.x += dx / d * st; v.y += dy / d * st; }
  }

  // needs already urgent when the task was picked don't cancel it: decide() had no way to fix them,
  // and cancelling would only restart the same task every tick
  function urgentMask(v) {
    for (var i = 0, m = 0; i < NK.length; i++) if (v.n[NK[i]] < cfg.urgent) m |= 1 << i;
    return m;
  }
  function anyUrgent(v) {
    for (var i = 0; i < NK.length; i++) if (v.n[NK[i]] < cfg.urgent && !(v.urg & 1 << i)) return true;
    return false;
  }

  function activity(v, dt) {
    var b = v.bid ? W.byId[v.bid] : null, def, r, i, room, f;
    v.t += dt;
    if (v.kind === 'move') return carry(v);
    if (v.bid && !b) return endIntent(v);
    if (v.kind === 'mano' && !byId(v.partner)) return endIntent(v);
    switch (v.kind) {
      case 'need':
        if (v.need === 'rest' && isNight()) return endIntent(v); // go to bed properly
        r = b ? OB[b.type].provides && OB[b.type].provides[v.need] : v.need === 'hunger' ? cfg.eatGround : 0;   // no object: eating on the ground
        if (!r) return endIntent(v);
        if (v.need === 'hunger' && v.cap == null) { var h0 = v.n.hunger; v.cap = B.Cook.eat(v); v.ate = v.cap - h0 > 0.15; if (v.cap - h0 < 0.01) { v.noFood = W.time + 3 * cfg.daySec / 24; v.cap = null; endIntent(v); break; } }   // takes a serving (or raw food) when they sit down to eat
        v.n[v.need] = Math.min(v.need === 'hunger' ? Math.max(v.cap, v.n.hunger) : 1, v.n[v.need] + r * dt);
        if (v.need === 'hunger' && v.n.hunger >= v.cap - 0.005) { v.cap = null; endIntent(v); break; }
        if (v.need === 'hygiene' && v.sick > 0) v.sick -= dt * 4;      // washing up helps you get better
        if (v.n[v.need] >= 0.97 || v.t > cfg.activityMax) {
          if (b && b.type === 'labahan') v.after = 'hang';
          if (v.need === 'hunger' && v.ate && Math.random() < cfg.trash.perMeal) TR.make(v.x, v.y, 1);   // balat, plastik, tira
          endIntent(v);
        }
        break;
      case 'sleep':
        if (!isNight()) return endIntent(v);
        if (b) {
          room = W.rooms[b.room];
          f = room && room.indoor ? 1 : cfg.outdoorBed;
          v.n.rest = Math.min(1, v.n.rest + OB[b.type].provides.rest * f * dt);
        } else v.n.rest = Math.min(1, v.n.rest + cfg.groundRest * dt);
        break;
      case 'work':
        def = OB[b.type].job;
        if (isNight() || !def || anyUrgent(v)) return endIntent(v);
        room = W.rooms[b.room];
        f = room && room.n.shelf ? 1 : cfg.shelfFactor;
        if (def.food || def.feed) { // food stock moves in whole units
          W.foodAcc = (W.foodAcc || 0) + ((def.food || 0) - (def.feed || 0)) / (cfg.daySec * cfg.workFrac) * dt;
          while (W.foodAcc >= 1) { B.House.give('food', 1, Math.floor(b.y) * cfg.cols + Math.floor(b.x)); W.foodAcc -= 1; }   // L5: the gulayan's owner
          while (W.foodAcc <= -1) { if (W.stock.food > 0) W.stock.food -= 1; W.foodAcc += 1; }
          if (def.feed && !(W.stock.food > 0)) break; // no food for the animals: no visitors' donations either
          f = 1;
        }
        W.budget += def.income * f / (cfg.daySec * cfg.workFrac) * dt;
        break;
      case 'repair':
        if (v.rt === 0) {
          i = v.ty * COLS + v.tx;
          if (!W.wall[i]) return endIntent(v);
          W.hp[i] = Math.min(100, W.hp[i] + cfg.repairRate * 100 * dt);
          if (W.hp[i] >= 100) { B.Store.wage(v, 'repair'); endIntent(v); }
        } else {
          b.hp = Math.min(1, b.hp + cfg.repairRate * dt);
          if (b.hp >= 1) { B.Store.wage(v, 'repair'); endIntent(v); }
        }
        if (v.kind && (isNight() || anyUrgent(v))) endIntent(v);
        break;
      case 'terra':
        i = v.ty * COLS + v.tx;
        if (!TF.order[i] || TF.claim[i] !== v.id) return endIntent(v);
        if (v.t >= TF.time(TF.order[i])) { TF.done(i); B.Store.wage(v, 'terra'); endIntent(v); }
        else if (isNight() || anyUrgent(v) || v.t > cfg.activityMax) endIntent(v);
        break;
      case 'farm':
        i = v.ty * COLS + v.tx;
        if (!FM.order[i] || FM.claim[i] !== v.id) return endIntent(v);
        if (v.t >= FM.time(FM.order[i], i)) { var fo = B.House.owner(i); FM.done(i); if (!fo) B.Store.wage(v, 'farm'); else if (fo !== v.fam) B.Store.oddJob(v, fo); endIntent(v); }
        else if (isNight() || anyUrgent(v) || v.t > Math.max(cfg.activityMax, FM.time(FM.order[i], i) + 2)) endIntent(v);
        break;
      case 'scoop':                                              // pala under the poop, then off to the hukay
        if (v.t >= cfg.trash.scoopT) {
          var jb = v.job2; if (!jb) return endIntent(v);
          TR.scooped(jb.key); var hx = jb.hole % COLS, hy = (jb.hole / COLS) | 0, jp = jb;
          v.kind = 'bury'; v.job2 = jp; v.tx = hx; v.ty = hy;
          var dd = adj(hx, hy, 1, 1, Math.floor(v.x), Math.floor(v.y));
          if (dd < 0 || !goTo(v, dd)) { W.poop.push(jp.p.slice(0, 3)); v.job2 = null; endIntent(v); }
          else { v.ph = 1; v.t = 0; }
        } else if (isNight() || anyUrgent(v)) endIntent(v);
        break;
      case 'bury':
        if (v.t >= cfg.trash.buryT) { TR.bury(v.job2.hole); B.Store.wage(v, 'bury'); v.job2 = null; endIntent(v); }
        break;
      case 'swim':                                               // in the water: fun up, a little cleaner; out at dusk or when tired
        v.n.fun = Math.min(1, v.n.fun + cfg.swim.fun * dt); v.n.hygiene = Math.min(0.8, v.n.hygiene + cfg.swim.wash * dt);
        if (v.t > cfg.swim.time || isNight() || anyUrgent(v) || B.Day.hour() >= cfg.swim.to + 1) endIntent(v);
        break;
      case 'alaga': {
        var am = B.Animals.byId(v.aid); if (!am) return endIntent(v);
        if (v.t < 0.2) B.Animals.hold(am, v, cfg.alaga.time + 1);
        if (v.t >= cfg.alaga.time) {
          v.n.fun = Math.min(1, v.n.fun + cfg.alaga.fun);
          if (isKid(v) && rnd() < cfg.alaga.bring) { B.Animals.follow(am, v, W.time + cfg.daySec / 24); if (B.notify && rnd() < 0.5) B.notify(v.name + ' is bringing a rescued ' + am.kind + ' home for a bit.', function () { return { x: v.x, y: v.y, v: v.id }; }); }
          endIntent(v);
        }
        break;
      }
      case 'pulot':
        if (v.t >= cfg.trash.pickT) { TR.pickedUp(v.job2.key, v.x, v.y); B.Store.wage(v, 'pulot'); v.job2 = null; endIntent(v); }
        else if (isNight()) endIntent(v);
        break;
      case 'cook':
        if (b) b.use = 1;
        if (v.t >= cfg.cook.time) { if (b) b.use = 0; B.Cook.cooked(v); endIntent(v); }
        else if (isNight() && v.t < 1 || anyUrgent(v)) { if (b) b.use = 0; endIntent(v); }
        break;
      case 'rice':
        if (!v.job2 || !W.byId[v.job2.o.id]) { endIntent(v); break; }
        if (v.t >= B.Rice.time(v.job2.kind)) { B.Rice.done(v.job2); B.Store.wage(v, 'rice'); v.job2 = null; endIntent(v); }
        else if (isNight() || anyUrgent(v)) endIntent(v);
        break;
      case 'sunog':
        if (v.t >= cfg.trash.burnT) { TR.burned(v.job2.fire, v.job2.bin); B.Store.wage(v, 'sunog'); v.job2 = null; endIntent(v); }
        break;
      case 'sweep':
        if (v.t >= cfg.clean.sweepTime) { B.Clean.swept(v.ty * COLS + v.tx); TR.sweepUp(v.tx, v.ty); endIntent(v); }
        else if (isNight() || anyUrgent(v)) endIntent(v);
        break;
      case 'build':
        i = v.ty * COLS + v.tx;
        if (!W.bp[i] || W.claim[i] !== v.id) return endIntent(v);
        if (v.t >= (W.bp[i] === W.FLOOR ? cfg.floorTime : cfg.buildTime) &&
          !((W.bp[i] === W.WALL || (W.bp[i] === W.WINDOW && !W.wall[i])) && occupied(v.tx, v.ty))) { W.build(i); if (!B.House.own[i]) B.Store.wage(v, 'build'); endIntent(v); }
        else if (isNight() || anyUrgent(v) || v.t > cfg.activityMax) endIntent(v);
        break;
      case 'chop':
        i = v.ty * COLS + v.tx;
        if (W.terrain[i] !== W.T.JUNGLE || !W.desig[i]) return endIntent(v);
        if (v.t >= (W.resAt[i] ? (W.desig[i] === 2 && W.resKind(W.resAt[i] - 1).cutT || W.resKind(W.resAt[i] - 1).t) : cfg.chopTime)) {
          W.gather(i); if (!B.House.own[i]) B.Store.wage(v, 'chop');
          endIntent(v);
        } else if (isNight() || anyUrgent(v)) endIntent(v);
        break;
      case 'buy':
        if (isNight()) return endIntent(v);
        if (v.t > cfg.buyTime) {
          var bo = W.byId[v.bid];                                 // E3: pay the owner family from our own purse
          if (v.shop) { B.Store.buyBigas(v, bo); v.shop = false; }
          else if (B.Store.buy(v, bo)) TR.make(v.x, v.y, 1);     // plastic labo + wrappers
          endIntent(v);
        }
        break;
      case 'ilog': {                                             // river wash vs a real CR/bath: slower, never fully clean,
        if (isNight()) return endIntent(v);                       // no privacy, and dirty if someone pooped near the bank
        var RV = cfg.river, cap = RV.cap, seen = 0, dirty = riverDirty(v.wx, v.wy);
        for (i = 0; i < list.length; i++) { b = list[i]; if (b !== v && !isKid(b) && b.fam !== v.fam && Math.abs(b.x - v.x) + Math.abs(b.y - v.y) < RV.watchR) seen++; }
        if (dirty) cap = RV.dirtyCap;
        if (seen) { cap -= RV.watchedCut; v.n.fun = Math.max(0, v.n.fun - RV.shy * dt); v.shy = 1; }
        v.dirtyWater = dirty ? 1 : 0; if (!seen) v.shy = 0;
        v.n.hygiene = Math.min(cap, v.n.hygiene + cfg.riverBath * dt);
        if (v.sick > 0 && !dirty) v.sick -= dt * 2;
        if (v.n.hygiene >= cap - 0.005 || v.t > cfg.activityMax) {
          if (dirty && rnd() < RV.sickChance && !(v.sick > 0)) { v.sick = cfg.sickDays * cfg.daySec; if (B.notify) B.notify(v.name + ' got sick from washing in dirty river water. A CR keeps poop away from the river.'); }
          endIntent(v);
        }
        break;
      }
      case 'hang':
        if (!b || isNight()) return endIntent(v);
        if (v.t > 4) { v.n.hygiene = Math.min(1, v.n.hygiene + 0.08); v.n.fun = Math.min(1, v.n.fun + 0.02); endIntent(v); }
        break;
      case 'sit':
        if (!b || v.t > v.wait || anyUrgent(v) || isNight()) { if (b && b.sitter === v.id) b.sitter = 0; return endIntent(v); }
        v.n.rest = Math.min(1, v.n.rest + 0.01 * dt);
        break;
      default: // wander, play, mano
        if (v.t > v.wait || anyUrgent(v)) endIntent(v);
    }
  }

  function carry(v) {
    var m = W.moveOf(v.bid), d;
    if (!m || m.claim !== v.id) { v.ph = 0; v.kind = ''; return; }
    if (!m.carried) {
      if (isNight() || anyUrgent(v) || inUse(v.bid)) return endIntent(v);
      if (v.t < cfg.moveTime) return;
      W.pickUp(m);
      d = adj(m.x, m.y, m.w, m.h, Math.floor(v.x), Math.floor(v.y));
      if (d < 0 || !goTo(v, d)) return endIntent(v);
      v.ph = 1; v.t = 0;
    } else if (v.t >= cfg.moveTime) {
      W.putDown(m);
      if (m.owner) { d = byId(m.owner); if (d) d.home = m.id; }
      v.ph = 0; v.kind = '';
    }
  }

  // families take beds in the same indoor room
  function roomOfBed(v) { var b = W.byId[v.home], r = b && W.rooms[b.room]; return r && r.indoor ? r : null; }
  function bedScore(b, v) {
    var r = W.rooms[b.room], i, u, s = 0;
    if (!r || !r.indoor) return 0;
    for (i = 0; i < list.length; i++) {
      u = list[i];
      if (u === v || roomOfBed(u) !== r) continue;
      s += u.fam === v.fam ? 100 : -10;
    }
    for (i = 0; i < W.objs.length; i++) if (W.objs[i].type === 'bed' && W.objs[i].room === b.room && !W.objs[i].owner) s += 1;
    return s + 1;
  }
  function claimBed(v) {
    var i, b, s, best = null, bestS = -1e9, cur = W.byId[v.home];
    for (i = 0; i < W.objs.length; i++) {
      b = W.objs[i];
      if (b.type !== 'bed' || b.owner || !mine(b, v)) continue;
      s = bedScore(b, v);
      if (s > bestS) { bestS = s; best = b; }
    }
    // move to a new bed only when it puts the person with family
    if (!best || cur && !(bestS >= 100 && bedScore(cur, v) < 100) || v.inBed) return;
    if (cur) cur.owner = 0;
    v.home = best.id; best.owner = v.id;
  }

  function assign() {
    var i, j, v, b, def;
    for (i = 0; i < W.objs.length; i++) { W.objs[i].owner = 0; W.objs[i].workers = 0; }
    for (i = 0; i < list.length; i++) {
      v = list[i];
      b = W.byId[v.home];
      if (b && b.type === 'bed' && !b.owner && mine(b, v)) b.owner = v.id; else v.home = 0;
      b = W.byId[v.job];
      def = b && OB[b.type].job;
      if (def && !isKid(v) && b.workers < def.slots) b.workers++; else v.job = 0;
    }
    var order = list.slice().sort(function (p, q) { return p.fam - q.fam || p.age - q.age; }); // a household at a time, kids first
    for (i = 0; i < order.length; i++) {
      v = order[i];
      claimBed(v);
      for (j = 0; j < W.objs.length && !v.job && !isKid(v); j++) {
        b = W.objs[j];
        def = OB[b.type].job;
        if (!v.job && def && b.workers < def.slots) { v.job = b.id; b.workers++; }
      }
    }
  }

  function update(dt) {
    var i, k, v, sum;
    timer -= dt;
    if (W.dirty) W.rebuildRooms();
    if (timer <= 0) { timer = 1; assign(); }
    for (i = 0; i < list.length; i++) {
      v = list[i];
      v.px = v.x; v.py = v.y;
      if (!v.inBed && !v.down && !W.walkable(Math.floor(v.x), Math.floor(v.y)) && nearestWalkable(Math.floor(v.x), Math.floor(v.y))) {
        v.x = nx + 0.5; v.y = ny + 0.5; v.px = v.x; v.py = v.y;
        if (v.ph === 1 && !goTo(v, v.dest)) endIntent(v);
      }
      sum = 0; var cnt = 0, tile;
      for (k = 0; k < NK.length; k++) {
        if (!(v.kind === 'sleep' && v.ph === 2 && (NK[k] === 'rest' || NK[k] === 'cr'))) {
          v.n[NK[k]] = Math.max(0, v.n[NK[k]] - ND[NK[k]].decay * (v.sick > 0 && NK[k] === 'rest' ? 2 : 1) * (v.kind === 'sleep' && cfg.sleepNeed[NK[k]] != null ? cfg.sleepNeed[NK[k]] : 1) * dt / cfg.daySec);   // L7: hunger and CR slow down asleep
        }
        if (!ND[NK[k]].noMood) { sum += v.n[NK[k]]; cnt++; }
      }
      v.mood = sum / cnt - (v.sick > 0 ? 0.1 : 0);
      if (v.ml) for (var mk in v.ml) { if (v.ml[mk][1] < W.time) delete v.ml[mk]; else v.mood += v.ml[mk][0]; }   // moodlets (meals, walang kanin, family)
      v.mood = Math.max(0, Math.min(1, v.mood));
      if (v.sick > 0) v.sick -= dt;   // filthy = a chance per day to fall sick (QA: was certain)
      else if ((v.n.hygiene < cfg.sickBelow && !isKid(v) || v.n.hygiene < cfg.sickBelow * 0.7) && rnd() < cfg.sickPerDay * dt / cfg.daySec) { v.sick = cfg.sickDays * cfg.daySec; if (B.notify) B.notify(v.name + ' got sick (hygiene too low)'); }
      tile = Math.floor(v.y) * COLS + Math.floor(v.x);
      if (tile !== v.lastTile) {
        v.lastTile = tile; if (stepPoop(tile)) v.n.fun = Math.max(0, v.n.fun - 0.04);
        if (TF.slow(Math.floor(v.x), Math.floor(v.y)) < 1) v.mud = 6; else if (v.mud > 0) v.mud--;   // muddy feet for a few steps
      }
      B.Clean.effect(v, dt);
      if (v.cool > 0) v.cool -= dt;
      if (v.ph === 0) { if (v.cool <= 0) decide(v); }
      else if (v.ph === 1) move(v, dt);
      else activity(v, dt);
    }
  }

  function spawn(names) {                                       // names: the real start's one family; none = the full cast
    var i, x, y, v, n = names ? names.length : cfg.villagerCount;
    list.length = 0; nextId = 1;
    for (i = 0; i < n; i++) {
      x = cfg.startX + Math.round((rnd() - 0.5) * 14); y = cfg.startY + Math.round(rnd() * 7);
      if (!W.walkable(x, y)) { if (!nearestWalkable(x, y)) continue; x = nx; y = ny; }
      v = create(names ? names[i] : B.names[i % B.names.length], x + 0.5, y + 0.5);
      v.n.hunger = 0.6 + rnd() * 0.4; v.n.rest = 0.6 + rnd() * 0.4; v.n.fun = 0.5 + rnd() * 0.5; v.n.hygiene = 0.6 + rnd() * 0.4; v.n.cr = 0.5 + rnd() * 0.5;
    }
    if (names) B.Family.one(list); else B.Family.roll(list, Math.random);
    timer = 0;
  }

  function targetName(v) {
    var b = v.bid ? W.byId[v.bid] : null;
    return b ? OB[b.type].name.toLowerCase() : '';
  }
  function label(v) { return (v.sick > 0 ? 'Sick · ' : '') + label0(v); }
  function label0(v) {
    var go = v.ph === 1, m, r;
    switch (v.kind) {
      case 'sleep': r = W.roomAt(Math.floor(v.x), Math.floor(v.y)); return v.bid ? (go ? 'Walking to bed' : 'Sleeping in bed') : go ? 'Looking for a place to sleep' : r && r.indoor ? 'Sleeping on the floor' : 'Sleeping outside';
      case 'work': m = W.byId[v.bid]; m = m && OB[m.type].jobLabel; return m ? (go ? 'Walking to ' : 'Tending ') + m : go ? 'Walking to the counter' : 'Working at the counter';
      case 'repair': return (go ? 'Heading to repair ' : 'Repairing ') + (v.rt === 0 ? 'a wall' : 'the ' + targetName(v));
      case 'build': return go ? 'Heading to build' : W.bp[v.ty * COLS + v.tx] === W.FLOOR ? 'Laying floor' : 'Building';
      case 'chop': m = W.resAt[v.ty * COLS + v.tx] ? W.resKind(W.resAt[v.ty * COLS + v.tx] - 1) : null; r = m ? B.resJob[m.job] : ['Chop', 'Chopping'];
        return (go ? 'Heading to ' + r[0].toLowerCase() + ' ' : r[1] + ' ') + 'the ' + (m ? m.name.toLowerCase() : 'tree');
      case 'need': if (!v.bid) return 'Eating on the ground'; return (go ? 'Heading to the ' : 'Using the ') + targetName(v) + ' (' + ND[v.need].label.toLowerCase() + ')';
      case 'wander': return go ? 'Strolling' : 'Standing around';
      case 'buy': return v.shop ? (go ? 'Going to buy bigas' : 'Buying bigas') : go ? 'Going to the sari-sari' : 'Buying at the sari-sari';
      case 'alaga': return go ? 'Going to see the animals' : (isKid(v) ? 'Playing with a rescued animal' : 'Petting a rescued animal');
      case 'scoop': return go ? 'Going to scoop poop' : 'Scooping poop';
      case 'bury': return 'Burying poop in a hukay';
      case 'pulot': return 'Picking up litter';
      case 'cook': return go ? 'Going to cook' : 'Cooking';
      case 'rice': m = v.job2 && v.job2.kind; return (go ? 'Going to ' : '') + ({ giik: go ? 'thresh palay' : 'Threshing palay', ipon: go ? 'collect dry palay' : 'Collecting dry palay', bayo: go ? 'pound palay' : 'Pounding palay into bigas', kalaykay: go ? 'rake the bilaran' : 'Raking palay on the bilaran' }[m] || 'Rice work');
      case 'sunog': return 'Burning trash at the sigaan';
      case 'sit': return go ? 'Looking for a seat' : 'Sitting on the monobloc';
      case 'terra': m = ['', 'dig', 'fill', 'build the bridge', 'set the stones'][v.tfk || 1]; return (go ? 'Heading to ' : '') + (go ? m : ['', 'Digging', 'Filling with lupa', 'Building the bridge', 'Setting stepping stones'][v.tfk || 1]);
      case 'farm': return go ? ['', 'Heading to till', 'Heading to plant', 'Heading to harvest', 'Heading to make a bed', 'Heading to cut a tree', 'Heading to uproot'][v.fk || 1] : ['', 'Tilling', 'Planting', 'Harvesting', 'Making a kama bed', 'Cutting a tree', 'Uprooting'][v.fk || 1];
      case 'swim': return go ? 'Going for a swim' : isKid(v) ? 'Splashing in the water' : 'Swimming';
      case 'ilog': return go ? 'Walking to the river to wash' : 'Washing at the river' + (v.dirtyWater ? ' (dirty water)' : '') + (v.shy ? ' (no privacy, hiya)' : '');
      case 'hang': return go ? 'Bringing the wash to the sampayan' : 'Hanging the laundry';
      case 'mano': m = byId(v.partner); return m ? (isKid(v) ? 'Mano po, ' + m.name : 'Blessing ' + m.name) : 'Greeting';
      case 'play': m = v.chase && byId(v.chase); return m ? 'Chasing ' + m.name : go ? 'Running around' : 'Jumping';
      case 'move': m = W.moveOf(v.bid); return !m ? 'Moving something' : (m.carried ? 'Carrying the ' : 'Going to move the ') + OB[m.obj.type].name.toLowerCase();
    }
    return 'Idle';
  }
  function near(hx, hy, r) {
    var i, best = null, bestD = r * r, dx, dy;
    for (i = 0; i < list.length; i++) {
      if (list[i].off) { dx = list[i].ax / 32 - hx; dy = list[i].ay / 32 - 0.75 - hy; }      // drawn away from its spot (chair, window)
      else { dx = list[i].x - hx; dy = list[i].y - (list[i].down || list[i].inBed ? 0 : 0.45) - hy; } // aim at the body, not the feet
      if (dx * dx + dy * dy < bestD) { bestD = dx * dx + dy * dy; best = list[i]; }
    }
    return best;
  }
  function byId(id) {
    for (var i = 0; i < list.length; i++) if (list[i].id === id) return list[i];
    return null;
  }
  function save() {
    return list.map(function (v) {
      return [v.name, v.inBed || v.down ? v.ux : v.x, v.inBed || v.down ? v.uy : v.y, v.n.hunger, v.n.rest, v.n.fun, [v.fam, v.mom, v.dad, v.spouse, v.sib], [v.n.hygiene, v.n.cr, Math.round(v.sick)]];
    });
  }
  function load(arr) {
    list.length = 0; nextId = 1;
    arr.forEach(function (s) {
      var v = create(s[0], s[1], s[2]);
      v.n.hunger = s[3]; v.n.rest = s[4]; v.n.fun = s[5];
      B.Family.stamp(v);
      if (s[7]) { v.n.hygiene = s[7][0]; v.n.cr = s[7][1]; v.sick = s[7][2]; }
      if (s[6]) { v.fam = s[6][0]; v.mom = s[6][1]; v.dad = s[6][2]; v.spouse = s[6][3]; v.sib = s[6][4]; }
    });
    if (arr.length && !arr[0][6]) B.Family.roll(list, Math.random); // older save
    timer = 0;
  }

  B.Villagers = { stinky: function (v) { return v.n.hygiene < cfg.stinkBelow; }, isKid: isKid, isElder: isElder, list: list, spawn: spawn, update: update, near: near, byId: byId, label: label, save: save, load: load, isNight: isNight };
})(window.BRGY);
