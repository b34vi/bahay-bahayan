// E1 ownership: households own their lot (tiles), a pantry and a purse. own[i] = household id, 0 = barangay.
// Playtest only for now: the real start is one family with nothing (claude/economy-plan.md).
(function (B) {
  var cfg = B.cfg, W = B.World, COLS = cfg.cols, N = COLS * cfg.rows;
  var H = { list: [], own: new Uint8Array(N) };
  H.reset = function () { H.list = []; H.own.fill(0); };
  // Sandbox one fund (Bea, Dec 29): a family's purse IS the barangay fund. Old saves fold their purses into it once.
  H.oneFund = function () {
    if (!cfg.oneFund) return;
    H.list.forEach(function (h) {
      var d = Object.getOwnPropertyDescriptor(h, 'money');
      if (d && !d.get) { if (h.money > 0) W.budget += h.money; delete h.money; }
      if (!d || !d.get) Object.defineProperty(h, 'money', { get: function () { return W.budget; }, set: function (v) { W.budget = v; }, enumerable: false, configurable: true });
    });
  };
  H.byId = function (id) { return id ? H.list[id - 1] || null : null; };
  H.name = function (id) { var h = H.byId(id); return h ? h.name : 'Barangay'; };
  H.mayUse = function (i, v) { return !H.own[i] || H.own[i] === v.fam; };
  H.have = function (k, fam) { var h = H.byId(fam); return (W.stock[k] || 0) + (h && h.pantry[k] || 0); };
  H.take = function (k, n, fam) {                              // own pantry first, then the barangay stock (relief)
    var h = H.byId(fam), a = h ? Math.min(n, h.pantry[k] || 0) : 0;
    if (a) h.pantry[k] -= a;
    W.stock[k] = (W.stock[k] || 0) - (n - a);
  };
  H.give = function (k, n, i) {                                // a harvest from tile i goes to whoever owns it
    var h = H.byId(H.owner(i));
    if (h) h.pantry[k] = (h.pantry[k] || 0) + n;               // L2: palay too; the family mills its own (rice.js)
    else W.stock[k] = (W.stock[k] || 0) + n;
    return h;
  };
  H.earn = function (fam, n) { var h = H.byId(fam); if (h && n > 0) h.inc = (h.inc || 0) + n; };   // L4: income since the last tax
  H.sole = function () { return H.list.length === 1 && !H.list[0].rect; };   // L1 real start: one family, no lots yet
  H.owner = function (i) { return H.own[i] || (H.sole() ? 1 : 0); };              // ...so the open ground is theirs
  H.total = function (k) { return H.list.reduce(function (a, h) { return a + (h.pantry[k] || 0); }, W.stock[k] || 0); };
  function mark() {
    H.own.fill(0);
    H.list.forEach(function (h, n) {
      var r = h.rect, x, y; if (!r) return;               // the real start's family has no lot yet
      for (y = r[1]; y <= r[3]; y++) for (x = r[0]; x <= r[2]; x++) H.own[y * COLS + x] = n + 1;
    });
  }
  // split the rolled cast into 4 households: 2 couples + their kids in the block houses, the rest in the kubo
  function split(list) {
    var hh = [[], [], [], []], rest = [], lola = null, byId = {}, n = 0, done = {};
    list.forEach(function (v) { byId[v.id] = v; });
    list.forEach(function (v) {
      if (!v.spouse || done[v.id] || n > 1) return;
      var p = byId[v.spouse], f = v.male ? p : v;
      hh[n++].push(f, f === v ? p : v); done[v.id] = done[p.id] = 1;
    });
    list.forEach(function (v) {
      if (done[v.id]) return;
      if (v.age < 13) { (hh[1].some(function (p) { return p.id === v.mom || p.id === v.dad; }) ? hh[1] : hh[0]).push(v); }
      else if (v.age >= 65 && !lola) lola = v; else rest.push(v);
    });
    rest.sort(function (a, b) { return (a.mom || a.sib || 0) - (b.mom || b.sib || 0); });   // siblings stay together
    rest.forEach(function (v) { hh[hh[2].length < 2 ? 2 : 3].push(v); });
    if (lola) hh[hh[3].length ? 3 : 0].push(lola);
    return hh;
  }
  // lots: [{rect, beds: [[x, y]]}] in world tiles, in B.town order (0 and 2 = block houses, 1 and 3 = kubo)
  H.moveIn = function (list, lots) {
    var hh = split(list), at = [0, 2, 1, 3];
    H.reset();
    hh.forEach(function (m, k) {
      if (!m.length) return;
      var lot = lots[at[k]];
      H.list.push({ name: m[0].name + "'s family", rect: lot.rect, money: cfg.house.money, pantry: Object.assign({}, cfg.house.pantry) }); H.oneFund();
      var id = H.list.length;
      m.forEach(function (v) { v.fam = id; });
      lot.beds.slice(0, m.length).forEach(function (b) { W.addObject('bed', b[0], b[1], 0, true, 1); });
    });
    mark(); W.rebuildRooms();
  };
  // L1 real start: one household, no lot (everything they build is barangay ground for now), a little food + cash
  H.startOne = function (list) {
    H.reset();
    H.list.push({ name: list[0].name + "'s family", rect: null, money: cfg.start.money, pantry: Object.assign({}, cfg.start.pantry) }); H.oneFund();
    list.forEach(function (v) { v.fam = 1; });
  };
  H.save = function () { return H.list; };
  H.load = function (d) { H.reset(); H.list = (d || []).slice(); mark(); H.oneFund(); };
  B.House = H;
})(window.BRGY);
