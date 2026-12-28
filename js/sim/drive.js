// Trucks drive in (Bea, Dec 28): from the map edge along a built road (Terra.tov 5) or, with none, the map's baked dirt
// trail (MapArt.trail), to the road/trail tile nearest where they are going; park; later drive back out the same way.
// No connected road or trail = null (the caller falls back to parking at the edge). Shared by the supplier + garbage truck.
(function (B) {
  var cfg = B.cfg, W = B.World, COLS = cfg.cols, ROWS = cfg.rows, N = COLS * ROWS, C = cfg.drive;
  var FROM = new Int32Array(N), Q = new Int32Array(N), D = {};
  function edge(i) { var x = i % COLS, y = (i / COLS) | 0; return x === 0 || y === 0 || x === COLS - 1 || y === ROWS - 1; }
  function free(i) { var x = i % COLS, y = (i / COLS) | 0; return W.walkable(x, y) && !W.objAt[i] && !W.wall[i] && !W.paddy[i]; }
  // BFS from every edge tile of the set, then the reached tile nearest (tx, ty)
  function search(ok, tx, ty) {
    var h = 0, t = 0, i, k, x, y, ni, best = -1, bd = 1e9, d;
    FROM.fill(-2);
    for (i = 0; i < N; i++) if (edge(i) && ok(i)) { FROM[i] = -1; Q[t++] = i; }
    while (h < t) {
      i = Q[h++]; x = i % COLS; y = (i / COLS) | 0;
      d = Math.abs(x - tx) + Math.abs(y - ty); if (d < bd) { bd = d; best = i; }
      for (k = 0; k < 4; k++) {
        var nx = x + (k === 0 ? 1 : k === 1 ? -1 : 0), ny = y + (k === 2 ? 1 : k === 3 ? -1 : 0);
        if (nx < 0 || ny < 0 || nx >= COLS || ny >= ROWS) continue;
        ni = ny * COLS + nx; if (FROM[ni] !== -2 || !ok(ni)) continue;
        FROM[ni] = i; Q[t++] = ni;
      }
    }
    if (best < 0) return null;
    var p = []; for (i = best; i >= 0; i = FROM[i]) p.push(i);
    return { path: p.reverse(), dist: bd };
  }
  // a route from the edge to near (tx, ty): built road first, else the baked trail
  D.plan = function (tx, ty) {
    var TF = B.Terra, T = B.MapArt && B.MapArt.trail(), r = null;
    if (TF && TF.tov) r = search(function (i) { return TF.tov[i] === 5 && free(i); }, tx, ty);
    if ((!r || r.dist > C.maxWalk) && T) { var r2 = search(function (i) { return (T[i] || TF && TF.tov[i] === 5) && free(i); }, tx, ty); if (r2 && (!r || r2.dist < r.dist)) r = r2; }
    return r && r.path.length > 3 ? r.path : null;
  };
  // a vehicle following a tile path. v.dir 0 S, 1 E, 2 N, 3 W (from a point a few tiles ahead, so it doesn't flicker)
  D.make = function (path) {
    var i = path[0];
    return { path: path, pi: 0, x: i % COLS + 0.5, y: ((i / COLS) | 0) + 0.5, dir: 1, dist: 0, sp: 0, moving: true, dust: [] };
  };
  function look(v) {
    var j = v.path[Math.min(v.path.length - 1, v.pi + C.look)], dx = j % COLS + 0.5 - v.x, dy = ((j / COLS) | 0) + 0.5 - v.y;
    if (Math.abs(dx) + Math.abs(dy) < 0.3) return;
    var nd = Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? 1 : 3) : (dy > 0 ? 0 : 2);
    if (nd !== v.dir) { v.turn = (v.turn || 0) + 1; if (v.turn > C.turnHold) { v.dir = nd; v.turn = 0; } } else v.turn = 0;
  }
  // returns true when the path is done. Slows down over the last tiles (parking), dust puffs behind while moving.
  D.step = function (v, dt) {
    var left = v.path.length - v.pi, want = left < 4 ? C.speed * Math.max(0.25, left / 4) : C.speed;
    v.sp += (want - v.sp) * Math.min(1, dt * 2);
    var s = v.sp * dt;
    while (s > 0 && v.pi < v.path.length) {
      var j = v.path[v.pi], tx = j % COLS + 0.5, ty = ((j / COLS) | 0) + 0.5, dx = tx - v.x, dy = ty - v.y, d = Math.hypot(dx, dy);
      if (d <= s) { v.x = tx; v.y = ty; v.pi++; s -= d; v.dist += d; } else { v.x += dx / d * s; v.y += dy / d * s; v.dist += s; s = 0; }
    }
    look(v);
    v.dt = (v.dt || 0) + dt;
    if (v.dt > C.dustEvery && v.sp > 0.5) { v.dt = 0; v.dust.push({ x: v.x - [0, 1, 0, -1][v.dir] * C.half, y: v.y - [1, 0, -1, 0][v.dir] * C.half * 0.5, t: 0 }); }
    for (var k = v.dust.length - 1; k >= 0; k--) { v.dust[k].t += dt; if (v.dust[k].t > C.dustLife) v.dust.splice(k, 1); }
    v.moving = v.pi < v.path.length;
    return !v.moving;
  };
  D.back = function (v) { v.path = v.path.slice().reverse(); v.pi = 0; v.sp = 0; v.moving = true; };
  D.park = function (v) { var j = v.path[v.path.length - 1]; return [j % COLS, (j / COLS) | 0]; };
  B.Drive = D;
})(window.BRGY);
