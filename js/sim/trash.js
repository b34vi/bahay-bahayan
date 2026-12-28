// Cleaning C3 + C4 (plan: claude/cleaning-plan.md). Numbers in cfg.trash, ASSUMED.
// C3 poop: poop stays until scooped. An adult scoops it (dig pose), carries it to the nearest DRY hukay and buries it there:
//   the hukay comes up one level (fresh fill, no lupa needed). No dry hukay within reach: a hukay is ordered next to the poop.
// C4 trash: meals and sari-sari buys make trash. It goes into the nearest basurahan with room (green = nabubulok, blue =
//   di-nabubulok, both in one 2-tile object); none near = litter on the ground (fun down for whoever steps by, dirties floors).
//   Adults pick up litter into a bin. When bins fill, someone burns them at a sigaan: smoke for a while, mood down nearby.
(function (B) {
  var cfg = B.cfg, W = B.World, COLS = cfg.cols, ROWS = cfg.rows, TF = B.Terra, C = cfg.trash, N = COLS * ROWS;
  var R = { litter: [], claimP: {}, claimL: {}, said: -1 };

  function dist(ax, ay, bx, by) { return Math.abs(ax - bx) + Math.abs(ay - by); }
  function bins() { return W.objs.filter(function (o) { return o.type === 'basurahan'; }); }
  function fires() { return W.objs.filter(function (o) { return o.type === 'sigaan'; }); }

  // ---- C4: someone makes trash at (x, y)
  function binFor(x, y, reach) {                              // nearest bin with room within reach
    var best = null, bd = 1e9, d;
    bins().forEach(function (o) { d = dist(o.x, o.y, x, y); if (d <= reach && (o.fill || 0) < C.binCap && d < bd) { bd = d; best = o; } });
    return best;
  }
  function put(o, n) { o.fill = Math.min(C.binCap, (o.fill || 0) + n); }
  R.make = function (x, y, n) {
    var best = binFor(x, y, C.binReach);
    if (best) { put(best, n); return; }
    for (var k = 0; k < n; k++) {
      var lx = Math.floor(x) + ((Math.random() * 3) | 0) - 1, ly = Math.floor(y) + ((Math.random() * 3) | 0) - 1;
      if (!W.walkable(lx, ly)) { lx = Math.floor(x); ly = Math.floor(y); }   // never inside a wall or a table
      R.litter.push([lx, ly, (Math.random() * 3) | 0]);
    }
    if (R.said !== W.day && B.notify && R.litter.length > 4) { R.said = W.day; B.notify('Litter is piling up. Build a basurahan near the houses.', { x: x, y: y }); }
  };
  R.litterAt = function (x, y) { for (var k = 0; k < R.litter.length; k++) if (R.litter[k][0] === x && R.litter[k][1] === y) return true; return false; };

  // ---- jobs (called from villagers.decide): returns [kind, target tile, extra] or null
  function nearest(list, x, y, claimed, keyFn) {
    var best = -1, bd = 1e9, k, d;
    for (k = 0; k < list.length; k++) {
      if (claimed[keyFn(list[k])]) continue;
      d = dist(list[k][0], list[k][1], x, y); if (d < bd) { bd = d; best = k; }
    }
    return best;
  }
  function pkey(p) { return p[0] + ',' + p[1] + ',' + Math.round(p[2]); }
  function lkey(l) { return l[0] + ',' + l[1]; }
  R.dryHukay = function (x, y) {                              // nearest dug tile without water, within reach
    var best = -1, bd = 1e9, i, d, xx, yy;
    for (i = 0; i < N; i++) {
      if (!TF.depth[i] || W.terrain[i] === W.T.WATER || TF.wl[i] > 0.05 || TF.order[i]) continue;
      xx = i % COLS; yy = (i / COLS) | 0; d = dist(xx, yy, x, y);
      if (d < bd && d <= C.hukayReach) { bd = d; best = i; }
    }
    return best;
  };
  R.pickScoop = function (v) {
    if (!W.poop.length) return null;
    var k = nearest(W.poop, v.x, v.y, R.claimP, pkey); if (k < 0) return null;
    var p = W.poop[k], h = R.dryHukay(p[0], p[1]);
    if (h < 0) {                                               // no hole to bury it in: ask for one beside the poop
      if (!p.asked) {
        for (var r = 1; r <= 3 && !p.asked; r++) for (var dy = -r; dy <= r && !p.asked; dy++) for (var dx = -r; dx <= r; dx++)
          if (TF.can(1, Math.floor(p[0]) + dx, Math.floor(p[1]) + dy) && TF.orderTile(1, Math.floor(p[0]) + dx, Math.floor(p[1]) + dy)) { p.asked = 1; break; }
      }
      return null;
    }
    R.claimP[pkey(p)] = v.id;
    return { p: p, key: pkey(p), hole: h };
  };
  R.scooped = function (key) {                                  // poop is on the pala now
    for (var k = 0; k < W.poop.length; k++) if (pkey(W.poop[k]) === key) { W.poop.splice(k, 1); break; }
  };
  R.release = function (vid) {
    var k; for (k in R.claimP) if (R.claimP[k] === vid) delete R.claimP[k];
    for (k in R.claimL) if (R.claimL[k] === vid) delete R.claimL[k];
  };
  R.bury = function (i) {                                       // the hole comes up one level with the poop in it
    if (!TF.depth[i]) return;
    TF.depth[i]--;
    if (TF.depth[i] === 0) { if (TF.setWet) TF.setWet(i, false); TF.tov[i] = 1; TF.ground[i] = 0; }   // closed up: back to the ground around it, no square of soil
    if (B.MapArt) B.MapArt.patch();
  };
  R.pickLitter = function (v) {
    if (!R.litter.length || !binFor(v.x, v.y, 1e9)) return null;
    var k = nearest(R.litter, v.x, v.y, R.claimL, lkey); if (k < 0) return null;
    R.claimL[lkey(R.litter[k])] = v.id; return { l: R.litter[k], key: lkey(R.litter[k]) };
  };
  R.pickedUp = function (key, x, y) {
    for (var k = 0; k < R.litter.length; k++) if (lkey(R.litter[k]) === key) { R.litter.splice(k, 1); break; }
    delete R.claimL[key]; var o = binFor(x, y, 1e9); if (o) put(o, 1);   // carried to a bin, however far: never dropped again
  };
  R.sweepUp = function (x, y) {                                // the walis takes the litter in its 3x3 too
    var k, l, o = binFor(x, y, 1e9); if (!o) return;
    for (k = R.litter.length - 1; k >= 0; k--) { l = R.litter[k]; if (Math.abs(l[0] - x) <= 1 && Math.abs(l[1] - y) <= 1) { put(o, 1); R.litter.splice(k, 1); delete R.claimL[lkey(l)]; } }
  };
  R.pickBurn = function (v) {                                   // a fullish bin and a sigaan that isn't burning
    var bs = bins().filter(function (o) { return (o.fill || 0) >= C.burnAt && !o.burnBy; }), fs = fires().filter(function (o) { return !(o.burnT > W.time) && !o.burnBy; });
    if (!bs.length || !fs.length) return null;
    var f = fs[0]; f.burnBy = v.id; bs[0].burnBy = v.id; return { fire: f, bin: bs[0] };
  };
  R.burned = function (fire, bin) {
    bin.fill = 0; bin.burnBy = 0; fire.burnBy = 0; fire.burnT = W.time + C.burnH * cfg.daySec / 24; fire.burning = true;
  };
  R.unclaimBurn = function (vid) { W.objs.forEach(function (o) { if (o.burnBy === vid) o.burnBy = 0; }); };

  // ---- effects, once a game second
  var acc = 0;
  R.tick = function (dt) {
    acc += dt; if (acc < 1) return; var s = acc; acc = 0;
    var fs = fires(), vl = B.Villagers.list, k, v, j, f, l;
    for (k = 0; k < fs.length; k++) { f = fs[k]; if (f.burning && !(f.burnT > W.time)) f.burning = false; }
    for (k = 0; k < vl.length; k++) {
      v = vl[k]; if (v.inBed) continue;
      for (j = 0; j < fs.length; j++) if (fs[j].burning && dist(v.x, v.y, fs[j].x + 0.5, fs[j].y + 0.5) <= C.smokeR) v.n.fun = Math.max(0, v.n.fun - C.smokeFun * s);   // usok
      for (j = 0; j < R.litter.length; j++) { l = R.litter[j]; if (Math.floor(v.x) === l[0] && Math.floor(v.y) === l[1]) { v.n.fun = Math.max(0, v.n.fun - C.litterFun); break; } }
    }
  };
  R.reset = function () { R.litter = []; R.claimP = {}; R.claimL = {}; };
  R.save = function () { return { l: R.litter, b: W.objs.filter(function (o) { return o.fill || o.burnT; }).map(function (o) { return [o.id, o.fill || 0, o.burnT || 0]; }) }; };
  R.load = function (d) {
    R.reset(); if (!d) return;
    R.litter = d.l || [];
    (d.b || []).forEach(function (a) { var o = W.byId[a[0]]; if (o) { o.fill = a[1]; o.burnT = a[2]; o.burning = a[2] > W.time; } });
  };
  B.Trash = R;
})(window.BRGY);
