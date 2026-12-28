// Rescued animals of the santuwaryo: they arrive for the pieces you build, roam free and use the pieces. Nobody owns or eats them.
(function (B) {
  var cfg = B.cfg, W = B.World, COLS = cfg.cols, ROWS = cfg.rows, OB = B.objects, T = W.T;
  // pals: colour variants in BRGY.animalArt. likes: piece -> pose while using it. spd: tiles per second
  var KIND = {
    pig:     { name: 'Pig', pals: ['pig_pink', 'pig_black'], spd: 1.1, likes: { putikan: 'mud', laruan: 'stand', kainan: 'stand', silungan: 'lie' } },
    kalabaw: { name: 'Kalabaw', pals: ['kalabaw'], spd: 0.8, likes: { putikan: 'mud', silungan: 'lie', kainan: 'stand' } },
    goat:    { name: 'Goat', pals: ['goat_white', 'goat_brown'], spd: 1.3, likes: { laruan: 'stand', kainan: 'eat', silungan: 'lie' } },
    chicken: { name: 'Chicken', pals: ['hen_white', 'hen_brown', 'hen_black'], spd: 1.2, likes: { dustbath: 'dust', dapuan: 'lie', kainan: 'stand' } },
    duck:    { name: 'Duck (itik)', pals: ['itik', 'duck_white'], spd: 0.9, likes: { putikan: 'swim', kainan: 'stand', firstaid: 'lie' } }
  };
  var SLEEP = { silungan: 1, dapuan: 1 }, INSIDE = { putikan: 1, dustbath: 1, silungan: 1 };
  // fun-fact cards, shown once: the first time that kind of animal arrives
  var FACT = {
    pig: 'Pigs barely sweat. They roll in mud to cool down, and the mud also keeps off sunburn and bugs. They learn tricks and play about as well as dogs.',
    kalabaw: 'The kalabaw is a swamp buffalo. It sheds heat poorly, so it soaks in mud and water on hot days.',
    goat: 'Goats are curious climbers. They like to stand up high on logs and rocks to look around.',
    chicken: 'Hens sort themselves into a pecking order. They bathe in dust, not water, to keep their feathers clean.',
    duck: 'Ducks need water deep enough to dip their heads in. It keeps their eyes and nostrils clean.'
  };
  var A = { list: [], seen: {}, t: 6, KIND: KIND }, seed = 4242, nextId = 1;
  function rnd() {
    seed = (seed + 0x6D2B79F5) >>> 0;
    var t = seed; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  }
  function pick(a) { return a[Math.floor(rnd() * a.length)]; }
  function kindOf(pal) { for (var k in KIND) if (KIND[k].pals.indexOf(pal) >= 0) return k; return 'chicken'; }

  // animals walk on grass, through gates and santuwaryo pieces; fences, walls and other objects stop them
  function pass(x, y) {
    if (x < 0 || y < 0 || x >= COLS || y >= ROWS) return false;
    var i = y * COLS + x, o;
    if (W.terrain[i] !== T.GRASS || W.wall[i]) return false;
    if (!W.objAt[i]) return true;
    o = W.byId[W.objAt[i]];
    return !!(o && (OB[o.type].sant || OB[o.type].walk));
  }
  function pieces(out) {
    out.length = 0;
    for (var i = 0; i < W.objs.length; i++) if (OB[W.objs[i].type].sant) out.push(W.objs[i]);
    return out;
  }
  var PS = [];
  function cap() { return Math.min(14, 2 * pieces(PS).length); }

  // where an animal stands to use a piece: inside open pieces, else in front of it (rot 0 S, 1 W, 2 N, 3 E)
  function spotAt(o, p) {
    var r = o.rot & 3;
    if (INSIDE[o.type]) { p.x = o.x + 0.3 + rnd() * (o.w - 0.6); p.y = o.y + 0.45 + rnd() * (o.h - 0.65); return; }
    p.x = o.x + 0.3 + rnd() * (o.w - 0.6); p.y = o.y + 0.3 + rnd() * (o.h - 0.6);
    if (r === 0) p.y = o.y + o.h + 0.35; else if (r === 2) p.y = o.y - 0.25;
    else if (r === 1) p.x = o.x - 0.35; else p.x = o.x + o.w + 0.35;
  }
  var SP = { x: 0, y: 0 };
  var NAMES = { pig: ['Biboy', 'Taba', 'Pinky', 'Bondat', 'Lechon (joke lang)', 'Mamon'], chicken: ['Tikling', 'Kikay', 'Manok-manok', 'Tisay', 'Pula'],
    kalabaw: ['Kardo', 'Bunso', 'Lakas', 'Tonyo'], goat: ['Gigi', 'Bebang', 'Kambal', 'Tsong'], duck: ['Kwek', 'Itchy', 'Pato', 'Bibi'] };

  // fun-fact card: stacks under the messages (top centre), pops in with the animal hopping, stays until tapped or ~40 s
  var card = null, YI = new Image(); YI.src = 'art/yard.png';
  function showCard(kind, pal) {
    if (A.seen[kind]) return;
    A.seen[kind] = 1;
    var st = document.getElementById('stack') || document.body;
    if (card) card.remove();
    card = document.createElement('div'); card.className = 'fcard box px';
    var cv = document.createElement('canvas'), fr = B.animalArt[pal] && B.animalArt[pal].side && B.animalArt[pal].side.stand;
    cv.style.imageRendering = 'pixelated';
    if (fr) { var k = Math.max(1, Math.floor(40 / Math.max(fr[2], fr[3]))); cv.width = fr[2] * k; cv.height = fr[3] * k; var g = cv.getContext('2d'); g.imageSmoothingEnabled = false;
      var dr = function () { g.drawImage(YI, fr[0], fr[1], fr[2], fr[3], 0, 0, fr[2] * k, fr[3] * k); }; if (YI.complete) dr(); else YI.onload = dr; }
    card.appendChild(cv);
    var tx = document.createElement('div');
    tx.innerHTML = '<b>A rescued ' + KIND[kind].name.toLowerCase() + ' arrived</b><br>' + FACT[kind] + '<br><small style="color:#7a6a58">Tap to close</small>';
    card.appendChild(tx);
    card.onclick = function () { card.remove(); card = null; };
    st.appendChild(card);
  }
  function add(pal, x, y) {
    var nm = NAMES[kindOf(pal)] || ['Bantay'];
    var a = { id: nextId++, name: nm[(nextId * 7) % nm.length], born: W.day, pal: pal, kind: kindOf(pal), x: x, y: y, px: x, py: y, tx: x, ty: y, st: 'idle', t: 1 + rnd() * 2,
      pose: 'stand', view: 'front', flip: false, walked: 0, at: 0, fails: 0 };
    A.list.push(a);
    return a;
  }
  // a rescued animal walks in from the edge of the map toward the santuwaryo (never pops up inside it)
  var EDGE = new Int32Array(256);
  function arrive() {
    var o = pick(pieces(PS)), kind = pick(OB[o.type].sant), a, k, ex, ey, best = null, bd = 1e9, d, side;
    spotAt(o, SP);
    if (!pass(Math.floor(SP.x), Math.floor(SP.y))) { SP.x = o.x + o.w / 2; SP.y = o.y + o.h / 2; }
    for (k = 0; k < 60; k++) {                                  // edge tiles, nearest first, with a route in
      side = k % 4; d = rnd();
      ex = side === 0 ? 0 : side === 1 ? COLS - 1 : Math.floor(d * COLS); ey = side === 2 ? 0 : side === 3 ? cfg.rows - 1 : Math.floor(d * cfg.rows);
      if (!pass(ex, ey)) continue;
      d = Math.abs(ex - SP.x) + Math.abs(ey - SP.y);
      if (d < bd && B.Path.find(ex, ey, Math.floor(SP.x), Math.floor(SP.y), EDGE, 256, pass) >= 0) { bd = d; best = [ex + 0.5, ey + 0.5]; }
    }
    if (!best) return null;                                     // no way in right now: try again later
    a = add(pick(KIND[kind].pals), best[0], best[1]);
    goTo(a, SP.x, SP.y, KIND[kind].likes[o.type] || 'stand', o.id, 10);
    if (B.notify) B.notify('A rescued ' + KIND[kind].name.toLowerCase() + ' is wandering in toward the santuwaryo.', function () { return { x: a.x, y: a.y, a: a.id }; });
    showCard(kind, a.pal);
    return a;
  }

  function face(a, dx, dy) {
    if (Math.abs(dx) > Math.abs(dy)) { a.view = 'side'; a.flip = dx > 0; } // side art faces left
    else if (dy > 0) a.view = 'front'; else if (dy < 0) a.view = 'back';
  }
  // routes go round fences and buildings (A* on the animal grid); no route = the animal picks something else
  function goTo(a, x, y, pose, at, dwell) {
    var sx = Math.floor(a.x), sy = Math.floor(a.y), gx = Math.floor(x), gy = Math.floor(y), n;
    if (!a.path) a.path = new Int32Array(256);
    n = pass(gx, gy) ? B.Path.find(sx, sy, gx, gy, a.path, 256, pass) : -1;
    if (n < 0) { a.st = 'idle'; a.pose = 'stand'; a.t = 0.5 + rnd(); return; }
    a.pn = n; a.pi = 0;
    a.tx = x; a.ty = y; a.st = 'go'; a.use = pose; a.at = at; a.dwell = dwell; a.fails = 0; a.goT = 0;
  }
  function choose(a) {
    var k = KIND[a.kind], night = B.Villagers.isNight(), i, o, best = null, bd = 1e9, d, opts = [], r;
    pieces(PS);
    if (night) { // to a shelter or roost for the night, else lie down where it is
      for (i = 0; i < PS.length; i++) {
        o = PS[i]; if (!SLEEP[o.type] || !k.likes[o.type]) continue;
        d = Math.abs(o.x - a.x) + Math.abs(o.y - a.y);
        if (d < bd && d < 24) { bd = d; best = o; }
      }
      if (best) { spotAt(best, SP); goTo(a, SP.x, SP.y, 'lie', best.id, 1e9); return; }
      a.st = 'use'; a.pose = 'lie'; a.t = 30; return;
    }
    for (i = 0; i < PS.length; i++) { o = PS[i]; if (k.likes[o.type] && Math.abs(o.x - a.x) + Math.abs(o.y - a.y) < 18) opts.push(o); }
    r = rnd();
    if (opts.length && r < 0.65) { o = pick(opts); spotAt(o, SP); goTo(a, SP.x, SP.y, k.likes[o.type], o.id, 8 + rnd() * 14); return; }
    if (r < 0.85) { a.st = 'idle'; a.pose = B.animalArt[a.pal].side.eat && rnd() < 0.55 ? 'eat' : 'stand'; a.t = 1.5 + rnd() * 3; return; } // graze, peck or root; or look around
    goTo(a, a.x + (rnd() - 0.5) * 7, a.y + (rnd() - 0.5) * 7, 'stand', 0, 1 + rnd() * 3); // amble
  }
  function step(a, dt) {
    var wx = a.tx, wy = a.ty, last = !a.pn || a.pi >= a.pn - 1;
    if (!last) { wx = a.path[a.pi] % COLS + 0.5; wy = Math.floor(a.path[a.pi] / COLS) + 0.5; } // next tile centre on the route
    var dx = wx - a.x, dy = wy - a.y, d = Math.sqrt(dx * dx + dy * dy), s = KIND[a.kind].spd * dt, nx, ny;
    if (!last && d < 0.12) { a.pi++; return; }
    if (d < 0.05) { a.st = 'use'; a.t = a.dwell; a.pose = a.use; var o = W.byId[a.at]; if (o) face(a, o.x + o.w / 2 - a.x, o.y + o.h / 2 - a.y); return; }
    if (s > d) s = d;
    nx = a.x + dx / d * s; ny = a.y + dy / d * s;
    face(a, dx, dy);
    if (!pass(Math.floor(nx), Math.floor(ny))) { // slide along one axis, else give up
      if (pass(Math.floor(nx), Math.floor(a.y))) ny = a.y; else if (pass(Math.floor(a.x), Math.floor(ny))) nx = a.x;
      else nx = a.x, ny = a.y;
    }
    a.goT += dt;
    if (Math.abs(nx - a.x) + Math.abs(ny - a.y) < s * 0.3) a.fails++; else a.fails = 0;
    if (a.fails > 8 || a.goT > 25 + a.pn * 0.8) { a.st = 'idle'; a.pose = 'stand'; a.t = 0.5 + rnd(); return; } // stuck: think again
    a.walked += Math.abs(nx - a.x) + Math.abs(ny - a.y); a.x = nx; a.y = ny;
    a.pose = Math.floor(a.walked / 0.22) % 2 ? 'walk1' : 'walk0';
  }

  A.fact = function (kind) { return FACT[kind]; };
  A.byId = function (id) { for (var i = 0; i < A.list.length; i++) if (A.list[i].id === id) return A.list[i]; return null; };
  // a villager pets / plays with it: it stays put, facing them
  A.hold = function (a, v, sec) { a.st = 'use'; a.pose = 'stand'; a.t = sec; a.dwell = sec; face(a, v.x - a.x, v.y - a.y); };
  // a kid brings it home for a while: it trails the kid until the time is up
  A.follow = function (a, v, until) { a.follow = v.id; a.followT = until; };
  A.update = function (dt) {
    var i, a;
    A.t -= dt;
    if (A.t <= 0) { A.t = cfg.daySec * (cfg.animalEvery || 1.5) * (0.7 + rnd() * 0.6); if (A.list.length < cap()) arrive(); }
    for (i = 0; i < A.list.length; i++) {
      a = A.list[i]; a.px = a.x; a.py = a.y;
      if (!pass(Math.floor(a.x), Math.floor(a.y)) && a.st !== 'go') { a.st = 'idle'; a.t = 0; } // something was built on it
      if (a.follow) {                                          // trailing a kid: re-aim at them now and then
        var fv = B.Villagers.byId ? B.Villagers.byId(a.follow) : null;
        if (!fv || W.time > a.followT || fv.inBed) a.follow = 0;
        else if (a.st !== 'go' || (a.rt = (a.rt || 0) - dt) <= 0) {
          a.rt = 1.2; var fd = Math.abs(fv.x - a.x) + Math.abs(fv.y - a.y);
          if (fd > 1.4) goTo(a, fv.x - 0.6, fv.y + 0.3, 'stand', 0, 1); else if (a.st !== 'go') { a.st = 'use'; a.pose = 'stand'; a.t = 1; }
        }
      }
      if (a.st === 'go') step(a, dt);
      else {
        a.t -= dt;
        if (a.pose === 'lie' && !B.Villagers.isNight() && a.dwell > 1e8) a.t = 0; // morning
        if (a.t <= 0) choose(a);
      }
    }
  };
  A.reset = function () { A.list.length = 0; A.seen = {}; A.t = 6; nextId = 1; };
  A.save = function () { return { l: A.list.map(function (a) { return [a.pal, Math.round(a.x * 100) / 100, Math.round(a.y * 100) / 100, a.name, a.born]; }), s: Object.keys(A.seen) }; };
  A.load = function (d) {
    A.reset();
    if (!d) return;
    (d.l || []).forEach(function (s) { var a = add(s[0], s[1], s[2]); if (s[3]) a.name = s[3]; if (s[4] != null) a.born = s[4]; });
    (d.s || []).forEach(function (k) { A.seen[k] = 1; });
  };
  A.near = function (hx, hy, r) {
    var i, a, best = null, bd = r * r, dx, dy;
    for (i = 0; i < A.list.length; i++) { a = A.list[i]; dx = a.x - hx; dy = a.y - 0.3 - hy; if (dx * dx + dy * dy < bd) { bd = dx * dx + dy * dy; best = a; } }
    return best;
  };
  B.Animals = A;
})(window.BRGY);
