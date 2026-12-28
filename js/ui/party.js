// Salo-salo moments (Bea, Dec 28): the kapitan builds, the people don't pay, so they're happy. A new house (a new indoor
// room) or a new public piece (store, karinderya, CR, poso, balon, hoop, dirty kitchen) gets a confetti shower, a party
// popper and a good mood for everyone for a day. Confetti lives in world space, pooled, drawn after the people.
(function (B) {
  var W = B.World, cfg = B.cfg, TS = cfg.tile, P = cfg.party;
  var KIND = { store: 'sari-sari', wstore: 'sari-sari', karinderya: 'karinderya', wkarinderya: 'karinderya', kubeta: 'CR', inodoro: 'CR', poso: 'poso', balon: 'balon', hoop: 'basketball hoop', kitchen: 'dirty kitchen' };
  var COL = ['#e84a3a', '#f2c230', '#3d8ad8', '#3fae6a', '#f08ac0', '#ffffff', '#ff8a2a'];
  var Pp = { seeded: false, seen: {}, rooms: {}, bits: [], acc: 0 };
  for (var i = 0; i < 160; i++) Pp.bits.push({ on: false, x: 0, y: 0, vx: 0, vy: 0, z: 0, vz: 0, c: '', t: 0, w: 0 });
  Pp.reset = function () { Pp.seeded = false; Pp.seen = {}; Pp.rooms = {}; Pp.bits.forEach(function (b) { b.on = false; }); };
  function anchors() {                                       // one tile id per indoor room (its first tile), so a new house shows as a new anchor
    var out = {}, i, r;
    for (i = 0; i < W.room.length; i++) { r = W.room[i]; if (r >= 0 && W.rooms[r] && W.rooms[r].indoor && out['r' + r] == null) out['r' + r] = i; }
    var a = {}; for (var k in out) a[out[k]] = 1; return a;
  }
  Pp.fire = function (x, y, what) {
    var n = 0, k, b;
    for (k = 0; k < Pp.bits.length && n < P.count; k++) {
      b = Pp.bits[k]; if (b.on) continue; n++;
      b.on = true; b.x = x + (Math.random() - 0.5) * 1.2; b.y = y + (Math.random() - 0.5) * 0.8; b.z = 1.6 + Math.random() * 0.8;
      var a = Math.random() * 6.283, s = 0.6 + Math.random() * 1.8; b.vx = Math.cos(a) * s; b.vy = Math.sin(a) * s * 0.5; b.vz = 2 + Math.random() * 2.5;
      b.c = COL[(Math.random() * COL.length) | 0]; b.t = 0; b.w = Math.random() * 6.283;
    }
    if (B.Sound && B.Sound.ui) B.Sound.ui('sfx-popper');
    B.Villagers.list.forEach(function (u) { B.Cook.mood(u, 'bago', P.mood, P.hours); });
    if (B.notify) B.notify('Bagong ' + what + '! Libre mula sa barangay. Everyone is happy.', { x: x, y: y }, 'good', 6);
  };
  Pp.tick = function (dt) {
    var k, b, o;
    for (k = 0; k < Pp.bits.length; k++) {                       // confetti: up, then flutters down, sways, lands, fades
      b = Pp.bits[k]; if (!b.on) continue;
      b.t += dt; b.vz -= P.grav * dt; if (b.vz < -P.fall) b.vz = -P.fall;
      b.x += (b.vx + Math.sin(b.t * 6 + b.w) * 0.4) * dt; b.y += b.vy * dt; b.vx *= 0.98; b.vy *= 0.98; b.z = Math.max(0, b.z + b.vz * dt);
      if (b.z === 0 && b.t > P.life) b.on = false;
    }
    Pp.acc += dt; if (Pp.acc < 0.5 || !W.rooms) return; Pp.acc = 0;
    var an = anchors(), nw = null;
    if (!Pp.seeded) { Pp.rooms = an; W.objs.forEach(function (q) { Pp.seen[q.id] = 1; }); Pp.seeded = true; return; }
    for (k in an) if (!Pp.rooms[k]) nw = +k;
    Pp.rooms = an;
    if (nw != null) Pp.fire(nw % cfg.cols + 1.5, Math.floor(nw / cfg.cols) + 1.5, 'bahay');
    for (k = 0; k < W.objs.length; k++) {
      o = W.objs[k]; if (Pp.seen[o.id]) continue; Pp.seen[o.id] = 1;
      if (KIND[o.type] && !o.bp) Pp.fire(o.x + o.w / 2, o.y + o.h / 2, KIND[o.type]);
    }
  };
  Pp.draw = function (ctx) {
    var k, b, sz;
    for (k = 0; k < Pp.bits.length; k++) {
      b = Pp.bits[k]; if (!b.on) continue;
      ctx.globalAlpha = b.z === 0 ? Math.max(0, 1 - (b.t - P.life + 1)) : 1; ctx.fillStyle = b.c;
      sz = Math.abs(Math.sin(b.t * 9 + b.w)) > 0.5 ? 4 : 2;            // a flat bit catching the light as it turns
      ctx.fillRect(Math.round(b.x * TS), Math.round(b.y * TS - b.z * TS), 4, sz);
    }
    ctx.globalAlpha = 1;
  };
  B.Party = Pp;
})(window.BRGY);
