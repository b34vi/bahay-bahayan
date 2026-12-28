// Naglalako: every cfg.farm.peddlerDays (±30%) a seed seller walks in from the map edge nearest the houses, stands near
// the settlement for cfg.farm.peddlerStay game hours, then walks out. The player buys from an offer card (opens on
// arrival, on the message, or by clicking him). Stock = 3 random crops, a few seeds each, priced per seed.
(function (B) {
  var cfg = B.cfg, W = B.World, FC = cfg.farm, COLS = cfg.cols, TK = B.Truck;
  var PD = { on: false, c: null, next: 0, stock: [], card: null };
  function clear(x, y) {                                       // open ground with no object or floor within 1 tile (so he isn't hidden)
    for (var yy = y - 1; yy <= y + 4; yy++) for (var xx = x - 2; xx <= x + 2; xx++) { var i = yy * COLS + xx; if (xx < 0 || yy < 0 || xx >= COLS || yy >= cfg.rows || W.objAt[i] || W.floor[i] || W.wall[i] || W.paddy[i] || (yy > y && !W.walkable(xx, yy))) return false; }
    return true;
  }
  function home() {                                            // centre of the villagers, snapped to a walkable tile
    var L = B.Villagers.list, sx = 0, sy = 0, k, x, y, r;
    if (!L.length) return null;
    for (k = 0; k < L.length; k++) { sx += L[k].x; sy += L[k].y; }
    sx = Math.floor(sx / L.length); sy = Math.floor(sy / L.length);
    for (r = 0; r < 12; r++) for (y = sy - r; y <= sy + r; y++) for (x = sx - r; x <= sx + r; x++) if (W.walkable(x, y) && clear(x, y)) return [x, y];
    return null;
  }
  // up to 3 stops: open ground near different houses (one per room with a bed), nearest-first from the entry
  function spotNear(x0, y0) {
    for (var r = 1; r < 8; r++) for (var y = y0 - r; y <= y0 + r; y++) for (var x = x0 - r; x <= x0 + r; x++) if (W.walkable(x, y) && clear(x, y)) return [x, y];
    return null;
  }
  function ok(x, y) { var i = y * COLS + x; return W.walkable(x, y) && !W.objAt[i] && !W.wall[i] && !W.paddy[i]; }
  function near(x0, y0) {                                      // a walkable open tile close to (x0, y0), not on a house floor
    for (var r = 1; r < 6; r++) for (var y = y0 - r; y <= y0 + r; y++) for (var x = x0 - r; x <= x0 + r; x++) if (ok(x, y) && !W.floor[y * COLS + x]) return [x, y];
    return null;
  }
  function dens(x0, y0) {                                       // walls + floors + finished objects around a spot
    var n = 0, x, y, i, R = 8;
    for (y = Math.max(0, y0 - R); y <= Math.min(cfg.rows - 1, y0 + R); y++) for (x = Math.max(0, x0 - R); x <= Math.min(COLS - 1, x0 + R); x++) { i = y * COLS + x; if (W.wall[i]) n += 2; else if (W.floor[i]) n += 1; if (W.objAt[i]) n += 1; }
    return n;
  }
  function stops(ex, ey) {                                     // near the houses (a bed per room), the kalans and the people themselves
    var seen = {}, out = [], k, o, sp;
    function add(p) { if (p && !out.some(function (q) { return Math.abs(q[0] - p[0]) + Math.abs(q[1] - p[1]) < 5; })) out.push(p); }
    W.objs.forEach(function (o) { if ((o.type === 'stove' || o.type === 'kitchen' || o.type === 'store') && !o.bp) add(near(o.x + 1, o.y + o.h + 1)); });
    B.Villagers.list.forEach(function (v) { add(near(Math.floor(v.x), Math.floor(v.y) + 1)); });
    for (k = 0; k < W.objs.length; k++) { o = W.objs[k]; if (o.type !== 'bed' || seen[o.room]) continue; seen[o.room] = 1; sp = spotNear(o.x, o.y + o.h + 1); if (sp && !out.some(function (q) { return Math.abs(q[0] - sp[0]) + Math.abs(q[1] - sp[1]) < 5; })) out.push(sp); }
    if (!out.length) { sp = home(); if (sp) out.push(sp); }
    // Bea: go where the buildings are. Score each spot by built stuff within 8 tiles, keep the busiest ones
    out.forEach(function (p) { p.d = dens(p[0], p[1]); });
    var top = out.reduce(function (a, p) { return Math.max(a, p.d); }, 0);
    out = out.filter(function (p) { return p.d >= top * 0.5; }).sort(function (a, b) { return b.d - a.d; }).slice(0, 4);
    var ord = [], cx = ex, cy = ey;
    while (out.length && ord.length < 4) { out.sort(function (a, b) { return (Math.abs(a[0] - cx) + Math.abs(a[1] - cy)) - (Math.abs(b[0] - cx) + Math.abs(b[1] - cy)); }); var n = out.shift(); ord.push(n); cx = n[0]; cy = n[1]; }
    return ord;
  }
  function start() {
    var h = home(); if (!h) return false;
    var e = TK.edgeFrom(h[1] * COLS + h[0]); if (e < 0) return false;
    var c = { x: e % COLS + 0.5, y: ((e / COLS) | 0) + 0.5, view: 0, flip: 1, walked: 0, ph: 1, path: [], pi: 0, ex: e % COLS, ey: (e / COLS) | 0, st: 'in', t: 0, style: (Math.random() * 3) | 0 };   // carry style changes per visit
    c.stops = stops(c.ex, c.ey); c.si = 0; if (!c.stops.length) return false;
    if (!TK.route(c, c.stops[0][0], c.stops[0][1])) return false;
    var CO = B.cropOrder.slice(), k; PD.stock = [];
    for (k = 0; k < 3 && CO.length; k++) { var n = CO.splice((Math.random() * CO.length) | 0, 1)[0]; PD.stock.push({ crop: n, q: 3 + ((Math.random() * 4) | 0), price: FC.seedPrice + (B.crops[n].tree ? 25 : 0) }); }
    PD.c = c; PD.on = true;
    return true;
  }
  PD.tick = function (dt) {
    if (!PD.on) {
      if (W.time >= PD.next) {
        var hr = B.Day.hour();
        if (hr < 7 || hr > 16) PD.next = W.time + ((hr < 7 ? 7 : 31) - hr + Math.random() * 3) / 24 * cfg.daySec;   // QA: only comes 7:00-16:00, never at 2 am
        else { PD.next = W.time + FC.peddlerDays * cfg.daySec * (0.7 + Math.random() * 0.6); start(); }
      }
      return;
    }
    var c = PD.c, stayT = FC.peddlerStay * cfg.daySec / 24 / Math.max(1, c.stops.length);
    if (c.st === 'in' || c.st === 'walk') {                           // walking to the next stop
      c.ph = 1;
      if (TK.step(c, dt, FC.peddlerWalk * (c.style === 1 ? 1 : 0.85))) {
        c.st = 'stay'; c.t = stayT; c.ph = 2; c.view = 0; c.call = 3;
        if (c.si === 0) { if (B.notify) B.notify('A naglalako is selling seeds. Tap to see what he has.', function () { PD.open(); return { x: c.x, y: c.y }; }, 'info', undefined, false, true); PD.open(); }
      }
    } else if (c.st === 'stay') {
      c.t -= dt; c.call = Math.max(0, c.call - dt);
      // strolls around the stop calling out ("Binhi! Binhi kayo diyan!") instead of standing still
      if (c.roam) { c.ph = 1; if (TK.step(c, dt, FC.peddlerWalk * 0.6)) { c.roam = false; c.pause = 2 + Math.random() * 3; c.view = 0; } }
      else { c.ph = 2; c.pause = (c.pause || 0) - dt;
        if (c.pause <= 0) { var s0 = c.stops[c.si], tx = s0[0] + ((Math.random() * 9) | 0) - 4, ty = s0[1] + ((Math.random() * 7) | 0) - 3;
          if (ok(tx, ty) && !W.floor[ty * COLS + tx] && TK.route(c, tx, ty)) c.roam = true; else c.pause = 0.5; } }
      if (c.t <= 0 || !PD.stock.some(function (s) { return s.q > 0; })) {
        c.si++;
        c.roam = false;
        if (c.si < c.stops.length && PD.stock.some(function (s) { return s.q > 0; }) && TK.route(c, c.stops[c.si][0], c.stops[c.si][1])) c.st = 'walk';
        else { c.st = 'out'; PD.close(); if (B.unnotify) B.unnotify('A naglalako is selling seeds. Tap to see what he has.'); var e = TK.edgeFrom(Math.floor(c.y) * COLS + Math.floor(c.x)); if (e >= 0) { c.ex = e % COLS; c.ey = (e / COLS) | 0; } TK.route(c, c.ex, c.ey); }   // leaves by the edge nearest his last stop
      }
    } else {
      c.ph = 1;
      if (TK.step(c, dt, FC.peddlerWalk)) { PD.on = false; PD.c = null; }
    }
  };
  PD.buy = function (i, n) {
    var s = PD.stock[i]; if (!s || s.q <= 0) return;
    n = Math.min(n, s.q); var cost = n * s.price;
    if (W.budget < cost) { if (B.notify) B.notify('Not enough budget for that (₱' + cost + ').', null, 'warn', 3); return; }
    W.budget -= cost; s.q -= n; B.Farm.seeds[s.crop] = (B.Farm.seeds[s.crop] || 0) + n; if (B.markCrop) B.markCrop();
    if (B.Sound && B.Sound.ui) B.Sound.ui('sfx-coin-kaching');
    if (!PD.batch) PD.render();
  };
  // offer card in the top-centre stack (same look as the rescue card), stays while he is here
  PD.open = function () {
    if (!PD.on || PD.c.st === 'out' || PD.c.st === 'in') return;
    if (!PD.card) {
      PD.card = document.createElement('div'); PD.card.className = 'fcard pcard';
      document.getElementById('stack').appendChild(PD.card);
    }
    PD.render();
  };
  PD.close = function () { if (PD.card) { PD.card.remove(); PD.card = null; } PD.qty = {}; };
  // shop card: one row per crop (icon, where it grows, days, owned), − qty + stepper, running total, one Buy button
  PD.render = function () {
    var el = PD.card; if (!el) return;
    if (!PD.qty) PD.qty = {};
    var tot = 0, h = '<div style="flex:1;min-width:300px"><div style="display:flex;justify-content:space-between;align-items:baseline"><b>Naglalako · binhi</b><a href="#" data-x="1" title="Close">✕</a></div>';
    PD.stock.forEach(function (s, i) {
      var cr = B.crops[s.crop], q = Math.min(PD.qty[i] || 0, s.q), where = cr.tree ? 'tree' : cr.wet ? 'palayan' : 'kama bed';
      PD.qty[i] = q; tot += q * s.price;
      h += '<div class="prow"><span data-ci="' + s.crop + '" class="pic"></span><div class="pinfo"><b>' + cr.name + '</b> <span class="ptag">' + where + '</span><br><small>' + cr.grow + ' days · you have ' + (B.Farm.seeds[s.crop] || 0) + ' · ₱' + s.price + ' each · ' + s.q + ' left</small></div>' +
        (s.q ? '<div class="pq"><button data-d="' + i + '" data-v="-1">−</button><b>' + q + '</b><button data-d="' + i + '" data-v="1">+</button></div>' : '<i>sold out</i>') + '</div>';
    });
    var ok = tot > 0 && W.budget >= tot;
    h += '<div class="pfoot"><span>Budget ₱' + Math.floor(W.budget).toLocaleString() + '</span><button data-buy="1"' + (ok ? '' : ' disabled') + '>' + (tot ? 'Buy · ₱' + tot : 'Pick seeds') + '</button></div></div>';
    el.innerHTML = h;
    el.querySelectorAll('span[data-ci]').forEach(function (sp) { var t = B.FarmArt.thumb(sp.getAttribute('data-ci')); t.style.width = '24px'; t.style.height = '30px'; sp.appendChild(t); });
    el.querySelectorAll('button[data-d]').forEach(function (b) { b.onclick = function (e) { e.stopPropagation(); var i = +b.getAttribute('data-d'); PD.qty[i] = Math.max(0, Math.min(PD.stock[i].q, (PD.qty[i] || 0) + +b.getAttribute('data-v'))); PD.render(); }; });
    el.querySelector('[data-buy]').onclick = function (e) { e.stopPropagation(); PD.stock.forEach(function (s, i) { if (PD.qty[i]) PD.buy(i, PD.qty[i]); }); PD.qty = {}; PD.render(); };
    el.querySelector('[data-x]').onclick = function (e) { e.preventDefault(); e.stopPropagation(); PD.close(); };
  };
  PD.near = function (x, y) { return PD.on && PD.c && Math.abs(PD.c.x - x) < 0.6 && PD.c.y - y > -0.4 && PD.c.y - y < 1.4; };
  PD.reset = function () { PD.on = false; PD.c = null; PD.close(); PD.next = cfg.daySec * 0.6; };
  PD.save = function () { return { n: PD.next }; };
  PD.load = function (d) { PD.reset(); if (d) PD.next = d.n; };
  B.Peddler = PD;
})(window.BRGY);
