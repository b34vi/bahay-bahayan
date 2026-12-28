// E3: the sari-sari is a family business. o.fam = the keeper's household (owner), o.stock = goods on the shelf.
// Neighbours pay the owner from their own family purse. Every cfg.store.everyDays a supplier truck parks at the map
// edge, a driver carries boxes to the store, the owner restocks up to cfg.store.target with their own ₱ (bigas first),
// and families sell their spare gulay to the truck. Barangay wages + paid bayanihan: S.wage / S.oddJob.
(function (B) {
  var cfg = B.cfg, W = B.World, C = cfg.store, COLS = cfg.cols;
  var S = { on: false, x: 0, y: 0, side: 0, a: 0, ph: 0, next: 1, c: null };
  var said = {};
  S.pol = { tax: 0, wage: 1 }; S.today = { wages: 0, tax: 0, day: -1 }; S.reliefDay = -9;
  function H() { return B.House; }
  S.is = function (o) { return o && B.objects[o.type].shop; };
  S.list = function () { return W.objs.filter(S.is); };
  S.init = function (o) { if (!o.stock) o.stock = Object.assign({}, C.start); if (o.fam == null) o.fam = 0; };
  S.open = function (o) { return S.is(o) && o.workers > 0; };
  S.total = function (k) { return S.list().reduce(function (a, o) { return a + (o.stock && o.stock[k] || 0); }, 0); };
  // the keeper's household owns the store (first keeper claims it; a store on a family lot belongs to that family)
  S.tick = function () {
    S.list().forEach(function (o) {
      S.init(o);
      if (o.fam) return;
      var own = H().own[o.y * COLS + o.x], v;
      if (own) { o.fam = own; return; }
      v = B.Villagers.list.filter(function (u) { return u.job === o.id && u.fam; })[0];
      if (v) o.fam = v.fam;
    });
  };
  function warnOnce(key, m, at) { if (said[key] === W.day || !B.notify) return; said[key] = W.day; B.notify(m, at, 'warn', 6); }
  function pay(from, to, n) {                                   // family to family; same family = no money moves
    if (from === to) return true;
    var a = H().byId(from), b = H().byId(to);
    if (a && a.money < n) return false;
    if (a) a.money -= n; if (b) { b.money += n; H().earn(to, n); } else W.budget += n;
    return true;
  }
  // a buy visit: one item. Returns the good key, or '' (out of stock / no money)
  S.buy = function (v, o) {
    S.init(o);
    var G = B.goods, kid = B.Villagers.isKid(v), opts = Object.keys(G).filter(function (k) { return kid ? G[k].kid : !G[k].kid && k !== 'bigas'; });
    var k = opts[Math.floor(Math.random() * opts.length)], g = G[k];
    if (!(o.stock[k] > 0)) {
      B.Cook.mood(v, 'ubos', -0.03, 3);
      warnOnce('ubos' + o.id + k, 'The sari-sari ran out of ' + g.short + '. The supplier truck comes every ' + C.everyDays + ' days.', { x: o.x + 1, y: o.y });
      return '';
    }
    if (!pay(v.fam, o.fam, g.sell)) { B.Cook.mood(v, 'walangpera', -0.04, 4); return ''; }
    o.stock[k]--;
    if (g.fun) v.n.fun = Math.min(1, v.n.fun + g.fun);
    if (g.pantry) { var h = H().byId(v.fam); if (h) h.pantry[g.pantry] = (h.pantry[g.pantry] || 0) + 1; else W.stock[g.pantry] = (W.stock[g.pantry] || 0) + 1; }
    return k;
  };
  // shopping for bigas: up to cfg.store.bigasBuy kilos, what the purse allows
  S.wantBigas = function (fam) {
    var h = H().byId(fam);
    return h && (h.pantry.bigas || 0) < C.bigasLow && !(h.shopAt > W.time) && h.money >= B.goods.bigas.sell;
  };
  S.bigasStore = function (fam) { return S.list().filter(function (o) { S.init(o); return S.open(o) && o.stock.bigas > 0; })[0] || null; };
  S.buyBigas = function (v, o) {
    var h = H().byId(v.fam), g = B.goods.bigas, n = 0;
    if (h) h.shopAt = W.time + C.shopCool * cfg.daySec / 24;
    while (n < C.bigasBuy && o.stock.bigas > 0 && pay(v.fam, o.fam, g.sell)) { o.stock.bigas--; n++; }
    if (n && h) h.pantry.bigas = (h.pantry.bigas || 0) + n;
    if (!n && !(o.stock.bigas > 0)) warnOnce('bigas' + o.id, 'No bigas left at the sari-sari. Families will go hungry until the supplier truck comes.', { x: o.x + 1, y: o.y });
    if (n && B.pop) B.pop(v.x, v.y - 1, '+' + n + ' bigas · -₱' + n * g.sell);
    return n;
  };
  // barangay wage for public work, paid from the fund into the worker's family purse
  S.wage = function (v, kind) {
    var n = (cfg.money.wage[kind] || 0) * cfg.kap.wages[S.pol.wage], h = H().byId(v.fam);
    if (!n || !h || W.budget < n || cfg.oneFund) return;   // sandbox: one fund, no wages
    if (kind === 'rice' && v.job2 && v.job2.f === v.fam) return;   // milling your own family's palay is not public work
    W.budget -= n; h.money += n; H().earn(v.fam, n); day(); S.today.wages += n; h.paid = 1;
    if (B.Tut) B.Tut.once('wage', 'First wage: ₱' + n + ' from the barangay fund to ' + h.name + '. Every finished job pays. Tap ₱ at the top to see where money comes from.');
    if (B.pop) B.pop(v.x, v.y - 1, '+₱' + n);
  };
  function day() { if (S.today.day !== W.day) S.today = { wages: 0, tax: 0, day: W.day }; }
  // E4 kapitan tools. Tax: each morning every family pays tax% of its money to the fund; everyone's mood drops a little
  // for the day (more the higher it is). Wages: 0 none (unpaid bayanihan, people grumble), 1 normal, 2 double.
  function mood(key, val, h) { B.Villagers.list.forEach(function (u) { B.Cook.mood(u, key, val, h); }); }
  var taxDay = -1;
  S.daily = function () {
    var hr = (W.time / cfg.daySec - Math.floor(W.time / cfg.daySec)) * 24;
    if (hr < 6 || taxDay === W.day) return;
    taxDay = W.day; day();
    var r = cfg.kap.taxes[S.pol.tax], got = 0, M = cfg.money, kapos = [];
    // L4 tax on INCOME since the last tax (wages, sales, store takings), not on savings; only families who paid feel it
    H().list.forEach(function (q, n) {
      if (cfg.oneFund) return;                                     // sandbox: no tax, no gastos
      var t = r ? Math.floor((q.inc || 0) * r / 100) : 0; q.inc = 0;
      if (t > 0) { q.money -= t; got += t; B.Villagers.list.forEach(function (u) { if (u.fam === n + 1) B.Cook.mood(u, 'buwis', cfg.kap.taxMood * r, 24); }); }
      var g = W.day >= M.gastosFrom ? B.Cook.members(n + 1) * M.gastos : 0;                  // L4 daily gastos: money that leaves the barangay
      if (q.money >= g) q.money -= g; else { q.money = 0; kapos.push(q.name); B.Villagers.list.forEach(function (u) { if (u.fam === n + 1) B.Cook.mood(u, 'kapos', M.kaposMood, 24); }); }
    });
    W.budget += got + cfg.kap.ira; S.today.tax = got; S.today.ira = cfg.kap.ira;
    if (B.Tut) { B.Tut.once('ira', 'Morning: the barangay fund got its ₱' + cfg.kap.ira + ' daily allotment. Builds, wages and seeds are paid from this fund.'); if (W.day >= M.gastosFrom) B.Tut.once('gastos', 'From today each family pays ₱' + M.gastos + ' per person a day in gastos (load, kuryente, school). Wages and selling food cover it.'); }      // L4 allotment: steady outside money into the fund
    if (kapos.length && B.notify) B.notify(kapos.join(', ') + ' could not cover the daily gastos (load, kuryente, school). Kapos.', null, 'warn', 6);
    if (!cfg.kap.wages[S.pol.wage]) mood('walangsahod', cfg.kap.cutMood, 24);
    if (got && B.notify) B.notify('Families paid ₱' + got + ' in barangay tax (' + r + '% of yesterday\'s income).', null, 'info', 5, true);
  };
  // relief: buy bigas for every family at the supplier price, from the fund (once a day)
  S.reliefCost = function () { return H().list.length * cfg.kap.reliefKilos * B.goods.bigas.cost; };
  S.relief = function () {
    var c = S.reliefCost();
    if (S.reliefDay === W.day || !H().list.length) return 'Relief already given today.';
    if (W.budget < c) return 'Not enough funds (₱' + c + ').';
    W.budget -= c; S.reliefDay = W.day;
    H().list.forEach(function (q) { q.pantry.bigas = (q.pantry.bigas || 0) + cfg.kap.reliefKilos; });
    mood('relief', cfg.kap.reliefMood, 24);
    return '';
  };
  // work on another family's plot: they pay the helper's family if they can
  S.oddJob = function (v, owner) {
    var n = cfg.money.oddJob, a = H().byId(owner), b = H().byId(v.fam);
    if (!a || !b || owner === v.fam || a.money < n) return;
    a.money -= n; b.money += n; H().earn(v.fam, n);
    if (B.pop) B.pop(v.x, v.y - 1, '+₱' + n + ' (tulong)');
  };

  // ---- supplier truck
  function front(o) {
    var c = [[o.x + 1, o.y + o.h], [o.x, o.y + o.h], [o.x + 1, o.y - 1], [o.x - 1, o.y], [o.x + o.w, o.y]], k;
    for (k = 0; k < c.length; k++) if (W.walkable(c[k][0], c[k][1])) return c[k];
    return null;
  }
  function edgeOf(i) { var x = i % COLS, y = (i / COLS) | 0; return x === 0 ? 3 : x === COLS - 1 ? 1 : y === 0 ? 0 : y === cfg.rows - 1 ? 2 : -1; }
  // L3: no sari-sari yet: the truck still comes and the driver walks to where the people are (a bagsakan)
  function meet() {
    var V = B.Villagers.list, x = 0, y = 0, k, i, best = null, bd = 1e9;
    if (!V.length) return null;
    V.forEach(function (u) { x += u.x; y += u.y; }); x = Math.floor(x / V.length); y = Math.floor(y / V.length);
    for (k = 0; k < 12 && !best; k++) for (i = 0; i < V.length; i++) {
      var dx = ((i * 7 + k * 3) % 7) - 3, dy = ((i * 5 + k) % 5) - 2;
      if (W.walkable(x + dx, y + dy)) { best = [x + dx, y + dy]; break; }
    }
    return best || [Math.floor(V[0].x), Math.floor(V[0].y)];
  }
  function start(o) {
    var f = o ? front(o) : meet(); if (!f) return false;
    var pl = B.Drive ? B.Drive.plan(f[0], f[1]) : null;
    if (pl) {                                                      // drives in along the road / trail, parks, driver walks the rest
      S.drv = B.Drive.make(pl); S.x = S.drv.x; S.y = S.drv.y; S.a = 1; S.ph = 1; S.on = true; S.t = 0; S.honk = 0; S.dest = f; S.store0 = o ? o.id : 0;
      if (B.notify) B.notify(o ? 'The supplier truck is coming with stock for the sari-sari, and to buy spare gulay and bigas.' : 'The supplier truck is coming. Families can sell spare gulay and bigas, and buy bigas from the driver.', function () { return { x: S.x, y: S.y }; }, 'info', 8);
      return true;
    }
    S.drv = null;
    var e = B.Truck.edgeFrom(f[1] * COLS + f[0]); if (e < 0) return false;
    S.side = edgeOf(e); S.x = e % COLS + 0.5; S.y = ((e / COLS) | 0) + 0.5; S.a = 0; S.ph = 1; S.on = true; S.t = 0;
    S.c = { x: S.x, y: S.y, view: 0, flip: 1, walked: 0, ph: 1, path: [], pi: 0, box: 1, store: o ? o.id : 0, wait: 0, leg: 0, hx: e % COLS, hy: (e / COLS) | 0 };
    B.Truck.route(S.c, f[0], f[1]);
    if (B.notify) B.notify(o ? 'The supplier truck is here. The driver is bringing stock to the sari-sari, and buying spare gulay and bigas.' : 'The supplier truck is here. Families can sell spare gulay and bigas, and buy bigas from the driver.', function () { return { x: S.c ? S.c.x : S.x, y: S.c ? S.c.y : S.y }; }, 'info', 8);
    return true;
  }
  function restock(o) {
    S.init(o);
    var h = H().byId(o.fam), G = B.goods, spent = 0, got = 0;
    Object.keys(C.target).forEach(function (k) {                // bigas first (it is listed first)
      var want = C.target[k] - (o.stock[k] || 0);
      while (want-- > 0 && (!h || h.money - G[k].cost >= C.reserve)) { if (h) h.money -= G[k].cost; else W.budget -= G[k].cost; spent += G[k].cost; got++; o.stock[k] = (o.stock[k] || 0) + 1; }
    });
    if (B.notify) B.notify((h ? h.name : 'The store') + ' restocked ' + got + ' items (₱' + spent + ').' + trade(false), { x: o.x + 1, y: o.y }, 'good', 9);
  }
  // L3: families sell what they won't eat (gulay, bigas above members x keep) to the driver; with no store they buy bigas from him
  function trade(buy) {
    var out = [], G = B.goods.bigas;
    H().list.forEach(function (q, n) {
      var m = B.Cook.members(n + 1), s = [], x;
      if (cfg.oneFund) { x = 0; if (buy) { while ((q.pantry.bigas || 0) < m * C.bigasLow && W.budget >= C.truckBigas + C.reserve) { W.budget -= C.truckBigas; q.pantry.bigas = (q.pantry.bigas || 0) + 1; x++; } } if (x) out.push(q.name + ': bought ' + x + ' bigas -₱' + x * C.truckBigas); return; }   // pooled fund: selling is manual (S.sellOpen)
      x = (q.pantry.gulay || 0) - m * C.gulayKeep; if (x > 0) { q.pantry.gulay -= x; q.money += x * C.gulayPrice; q.inc = (q.inc || 0) + x * C.gulayPrice; s.push(x + ' gulay ₱' + x * C.gulayPrice); }
      x = Math.floor((q.pantry.bigas || 0) - m * C.bigasKeep); if (x > 0) { q.pantry.bigas -= x; q.money += x * C.bigasPrice; q.inc = (q.inc || 0) + x * C.bigasPrice; s.push(x + ' bigas ₱' + x * C.bigasPrice); }
      if (buy) { var b = 0; while ((q.pantry.bigas || 0) < m * C.bigasLow && q.money >= C.truckBigas) { q.money -= C.truckBigas; q.pantry.bigas = (q.pantry.bigas || 0) + 1; b++; } if (b) s.push('bought ' + b + ' bigas -₱' + b * C.truckBigas); }
      if (s.length) out.push(q.name + ': ' + s.join(', '));
      if (s.length && /₱/.test(s[0]) && !/bought/.test(s[0])) { q.sold = 1; if (B.Tut) B.Tut.once('sell', 'Spare gulay and bigas sold to the truck. That is family income. Keep farming to earn more.'); }
    });
    return out.length ? ' ' + out.join('. ') + '.' : '';
  }
  S.trade = trade;
  // pooled fund: the player chooses what to sell while the supplier truck is here
  S.SELL = [['gulay', 'Gulay', 'gulayPrice'], ['bigas', 'Bigas', 'bigasPrice'], ['food', 'Fruit', 'fruitPrice']];
  S.have = function (k) { return (W.stock[k] || 0) + H().list.reduce(function (a, q) { return a + Math.floor(q.pantry[k] || 0); }, 0); };
  S.sell = function (k, n) {
    var row = S.SELL.filter(function (r) { return r[0] === k; })[0], left = n, t;
    if (!row || !S.on || n <= 0) return 0;
    t = Math.min(left, W.stock[k] || 0); W.stock[k] = (W.stock[k] || 0) - t; left -= t;
    H().list.forEach(function (q) { t = Math.min(left, Math.floor(q.pantry[k] || 0)); q.pantry[k] = (q.pantry[k] || 0) - t; left -= t; if (t) q.sold = 1; });
    n -= left; W.budget += n * C[row[2]]; day(); S.today.sold = (S.today.sold || 0) + n * C[row[2]];
    return n;
  };
  function walk(c, dt) {
    if (c.wait > 0) { c.wait -= dt; c.ph = 2; return; }
    c.ph = 1;
    if (!B.Truck.step(c, dt, C.walk)) return;
    if (c.leg === 0) { var o = c.store && W.byId[c.store]; if (o) restock(o); else { var t = trade(true); if (B.notify) { if (cfg.oneFund) { var at = function () { if (B.sellWin) B.sellWin(); return null; }; at.label = 'Sell ›'; B.notify('Supplier truck is here for ' + C.stayH + ' hours. Sell gulay, bigas or fruit for the fund.' + (t || ''), at, 'good', C.stayH / 24 * cfg.daySec, false, true); } else B.notify('Bagsakan with the supplier truck.' + (t || ' Nothing to sell, nobody could buy.'), { x: c.x, y: c.y }, t ? 'good' : 'info', 9); } } c.box = 0; c.wait = C.stayH / 24 * cfg.daySec; c.leg = 1; B.Truck.route(c, c.hx, c.hy); return; }
    return 'done';
  }
  S.tickTruck = function (dt) {
    var day = Math.floor(W.time / cfg.daySec), h = (W.time / cfg.daySec - day) * 24, o;
    if (!S.on) {
      if (day >= S.next && h >= C.hour && h < C.hour + 2 && B.Villagers.list.length) { o = S.list()[0] || null; S.next = day + C.everyDays; start(o); }
      return;
    }
    S.t += dt;
    if (S.drv) {
      var v = S.drv;
      if (S.ph === 1) { if (B.Drive.step(v, dt)) { S.ph = 2; S.honk = 1; var pk = B.Drive.park(v); S.c = { x: v.x, y: v.y, view: 0, flip: 1, walked: 0, ph: 1, path: [], pi: 0, box: 1, store: S.store0, wait: 0.8, leg: 0, hx: pk[0], hy: pk[1] }; B.Truck.route(S.c, S.dest[0], S.dest[1]); } }
      else if (S.ph === 2) { if (!S.c || walk(S.c, dt) === 'done') { S.c = null; S.ph = 3; B.Drive.back(v); S.honk = 1; } }
      else if (B.Drive.step(v, dt)) { S.on = false; S.drv = null; }
      S.x = v.x; S.y = v.y; return;
    }
    if (S.ph === 1) { S.a = Math.min(1, S.a + dt / C.fade); if (S.a >= 1 && S.t > 1.5) S.ph = 2; return; }
    if (S.ph === 2) { if (!S.c || walk(S.c, dt) === 'done') { S.c = null; S.ph = 3; } return; }
    S.a -= dt / C.fade; if (S.a <= 0) { S.on = false; S.c = null; }
  };
  S.reset = function () { S.on = false; S.c = null; S.drv = null; S.next = 1; said = {}; S.pol = { tax: 0, wage: 1 }; S.reliefDay = -9; taxDay = -1; };
  S.save = function () { return { n: S.next, p: S.pol, r: S.reliefDay }; };
  S.load = function (d) { S.reset(); if (d) { S.next = d.n || 1; if (d.p) S.pol = d.p; S.reliefDay = d.r == null ? -9 : d.r; } };
  B.Store = S;
})(window.BRGY);
