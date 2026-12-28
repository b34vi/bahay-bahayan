// Garbage truck: every cfg.truck.everyDays at cfg.truck.hour. Trucks can't drive into the jungle barangay, so it parks
// on the map edge tile closest (on foot) to the bins. A kolektor walks the real path to each bin, empties it into a sack,
// carries it back, then the truck leaves. Only comes when there is at least one bin.
(function (B) {
  var cfg = B.cfg, W = B.World, C = cfg.truck, COLS = cfg.cols, ROWS = cfg.rows, N = COLS * ROWS;
  var TK = { on: false, x: 0, y: 0, side: 0, a: 0, ph: 0, next: 0, crew: null };
  var Q = new Int32Array(N), FROM = new Int32Array(N), SEEN = new Uint8Array(N), PATH = new Int32Array(4096);
  function bins() { return W.objs.filter(function (o) { return o.type === 'basurahan'; }); }
  function edgeOf(i) { var x = i % COLS, y = (i / COLS) | 0; return x === 0 ? 3 : x === COLS - 1 ? 1 : y === 0 ? 0 : y === ROWS - 1 ? 2 : -1; }
  // BFS from a bin's front tile to the nearest walkable map-edge tile
  function nearestEdge(o) {
    var s = -1, cand = [[o.x, o.y + o.h], [o.x + 1, o.y + o.h], [o.x - 1, o.y], [o.x + o.w, o.y], [o.x, o.y - 1]], k;
    for (k = 0; k < cand.length && s < 0; k++) if (W.walkable(cand[k][0], cand[k][1])) s = cand[k][1] * COLS + cand[k][0];
    return edgeFrom(s);
  }
  function edgeFrom(s) {
    var h = 0, t = 0, i, x, y, d, nx, ny, ni;
    if (s < 0) return -1;
    SEEN.fill(0); Q[t++] = s; SEEN[s] = 1;
    while (h < t) {
      i = Q[h++]; if (edgeOf(i) >= 0) return i;
      x = i % COLS; y = (i / COLS) | 0;
      for (d = 0; d < 4; d++) {
        nx = x + (d === 1 ? 1 : d === 3 ? -1 : 0); ny = y + (d === 2 ? 1 : d === 0 ? -1 : 0);
        if (nx < 0 || ny < 0 || nx >= COLS || ny >= ROWS) continue;
        ni = ny * COLS + nx; if (SEEN[ni] || !W.walkable(nx, ny)) continue;
        SEEN[ni] = 1; Q[t++] = ni;
      }
    }
    return -1;
  }
  function route(c, tx, ty) {
    var n = B.Path.find(Math.floor(c.x), Math.floor(c.y), tx, ty, PATH, 4096);
    c.path = n > 0 ? Array.prototype.slice.call(PATH, 0, n) : []; c.pi = 0; return n >= 0;
  }
  function start(bs) {
    var sp0 = binSpot(bs[0]), pl = sp0 && B.Drive ? B.Drive.plan(sp0[0], sp0[1]) : null;
    if (pl) {                                                    // drives in along the road / trail and parks near the bins
      TK.drv = B.Drive.make(pl); TK.x = TK.drv.x; TK.y = TK.drv.y; TK.a = 1; TK.ph = 1; TK.on = true; TK.t = 0; TK.honk = 0;
      var pk = B.Drive.park(TK.drv);
      bs.sort(function (a, b) { return (Math.abs(a.x - pk[0]) + Math.abs(a.y - pk[1])) - (Math.abs(b.x - pk[0]) + Math.abs(b.y - pk[1])); });
      TK.crew = null; TK.todo = bs.map(function (o) { return o.id; }); TK.pk = pk;
      if (B.notify) B.notify('The garbage truck is coming down the road for the bins.', function () { return { x: TK.x, y: TK.y }; });
      return true;
    }
    TK.drv = null;
    var e = nearestEdge(bs[0]); if (e < 0) return false;
    var ex = e % COLS, ey = (e / COLS) | 0;
    TK.side = edgeOf(e); TK.x = ex + 0.5; TK.y = ey + 0.5; TK.a = 0; TK.ph = 1; TK.on = true; TK.t = 0;
    bs.sort(function (a, b) { return (Math.abs(a.x - ex) + Math.abs(a.y - ey)) - (Math.abs(b.x - ex) + Math.abs(b.y - ey)); });
    TK.crew = { x: TK.x, y: TK.y, view: 0, flip: 1, walked: 0, ph: 1, path: [], pi: 0, todo: bs.map(function (o) { return o.id; }), sack: 0, hx: ex, hy: ey, wait: 0, home: false };
    if (B.notify) B.notify('The garbage truck parked at the edge of the barangay. A kolektor is coming for the bins.', function () { return { x: TK.x, y: TK.y }; });
    return true;
  }
  function binSpot(o) { var c = [[o.x, o.y + o.h], [o.x + 1, o.y + o.h], [o.x - 1, o.y], [o.x + o.w, o.y], [o.x, o.y - 1]]; for (var k = 0; k < c.length; k++) if (W.walkable(c[k][0], c[k][1])) return c[k]; return null; }
  function crewTick(c, dt) {
    if (c.wait > 0) { c.wait -= dt; c.ph = 2; return; }
    c.ph = 1;
    if (c.pi >= c.path.length) {                         // arrived: empty a bin, then go to the next or home
      if (c.cur) { var o = W.byId[c.cur]; if (o) { c.sack += o.fill || 0; o.fill = 0; } c.cur = 0; c.wait = C.binTime; return; }
      while (c.todo.length) { var b = W.byId[c.todo.shift()], sp = b && binSpot(b); if (sp && route(c, sp[0], sp[1])) { c.cur = b.id; return; } }
      if (!c.home) { c.home = true; if (route(c, c.hx, c.hy)) return; }
      return 'done';
    }
    var ti = c.path[c.pi], tx = ti % COLS + 0.5, ty = ((ti / COLS) | 0) + 0.5, dx = tx - c.x, dy = ty - c.y, d = Math.hypot(dx, dy), s = C.walk * dt;
    if (Math.abs(dx) > Math.abs(dy) * 1.25) { c.view = 1; c.flip = dx < 0 ? -1 : 1; } else if (Math.abs(dy) > Math.abs(dx) * 1.25) c.view = dy < 0 ? 2 : 0;
    if (d <= s) { c.x = tx; c.y = ty; c.pi++; } else { c.x += dx / d * s; c.y += dy / d * s; }
    c.walked += Math.min(s, d);
  }
  TK.tick = function (dt) {
    var day = Math.floor(W.time / cfg.daySec), h = (W.time / cfg.daySec - day) * 24, bs;
    if (!TK.on) {
      if (day >= TK.next && h >= C.hour && h < C.hour + 2 && (bs = bins()).length) { TK.next = day + C.everyDays; start(bs); }
      return;
    }
    TK.t += dt;
    if (TK.drv) {                                                 // driving version
      var v = TK.drv;
      if (TK.ph === 1) { if (B.Drive.step(v, dt)) { TK.ph = 2; TK.honk = 1; TK.crew = { x: v.x, y: v.y, view: 0, flip: 1, walked: 0, ph: 1, path: [], pi: 0, todo: TK.todo, sack: 0, hx: TK.pk[0], hy: TK.pk[1], wait: 0.8, home: false }; } }
      else if (TK.ph === 2) { if (crewTick(TK.crew, dt) === 'done') { var n2 = TK.crew.sack; TK.crew = null; TK.ph = 3; B.Drive.back(v); TK.honk = 1; if (B.notify) B.notify('The garbage truck took the trash' + (n2 ? ' (' + n2 + ')' : '') + ' and left.', null); } }
      else if (B.Drive.step(v, dt)) { TK.on = false; TK.drv = null; }
      TK.x = v.x; TK.y = v.y; return;
    }
    if (TK.ph === 1) { TK.a = Math.min(1, TK.a + dt / C.fade); if (TK.a >= 1 && TK.t > 1.5) TK.ph = 2; return; }      // pulls in
    if (TK.ph === 2) {
      if (crewTick(TK.crew, dt) === 'done') {
        var n = TK.crew.sack; TK.crew = null; TK.ph = 3;
        if (B.notify) B.notify('The garbage truck took the trash' + (n ? ' (' + n + ')' : '') + ' and left.', null);
      }
      return;
    }
    TK.a -= dt / C.fade; if (TK.a <= 0) { TK.on = false; TK.crew = null; }                                          // drives off
  };
  TK.edgeFrom = edgeFrom; TK.route = route;
  // shared walker step: follows c.path (tile indices) at speed tiles/s; returns true when the path is done
  TK.step = function (c, dt, speed) {
    if (c.pi >= c.path.length) return true;
    var ti = c.path[c.pi], tx = ti % COLS + 0.5, ty = ((ti / COLS) | 0) + 0.5, dx = tx - c.x, dy = ty - c.y, d = Math.hypot(dx, dy), s = speed * dt;
    if (Math.abs(dx) > Math.abs(dy) * 1.25) { c.view = 1; c.flip = dx < 0 ? -1 : 1; } else if (Math.abs(dy) > Math.abs(dx) * 1.25) c.view = dy < 0 ? 2 : 0;
    if (d <= s) { c.x = tx; c.y = ty; c.pi++; } else { c.x += dx / d * s; c.y += dy / d * s; }
    c.walked += Math.min(s, d); return false;
  };
  TK.reset = function () { TK.on = false; TK.next = 0; TK.crew = null; TK.drv = null; };
  TK.save = function () { return { n: TK.next }; };
  TK.load = function (d) { TK.reset(); if (d) TK.next = d.n || 0; };
  B.Truck = TK;
})(window.BRGY);
