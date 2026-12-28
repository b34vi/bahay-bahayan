// L7: a day-by-day log of how the barangay is doing (balance checks). One row per game day at midnight,
// plus hourly samples of what people were doing. BRGY.Log.rows, BRGY.Log.table() prints it in the console.
(function (B) {
  var W = B.World, L = { rows: [], acts: {}, hunger: [], lastH: -1 };
  function avg(a, f) { return a.length ? a.reduce(function (s, x) { return s + f(x); }, 0) / a.length : 0; }
  L.sample = function () {                                   // once a game hour
    B.Villagers.list.forEach(function (v) { var k = v.kind || 'idle'; L.acts[k] = (L.acts[k] || 0) + 1; L.hunger.push(v.n.hunger); });
  };
  L.row = function (day) {
    var V = B.Villagers.list, H = B.House, now = W.time;
    var top = Object.keys(L.acts).sort(function (a, b) { return L.acts[b] - L.acts[a]; }).slice(0, 5).map(function (k) { return k + ' ' + L.acts[k]; }).join(', ');
    L.rows.push({
      day: day, pop: V.length,
      morale: Math.round(avg(V, function (v) { return v.mood; }) * 100),
      hungerAvg: Math.round(avg(L.hunger, function (x) { return x; }) * 100),
      hungerLow: Math.round(Math.min.apply(null, L.hunger.concat([1])) * 100),
      gutom: V.filter(function (v) { return v.ml && v.ml.gutom && v.ml.gutom[1] > now; }).length,
      sick: V.filter(function (v) { return v.sick > 0; }).length,
      foodDays: +B.Cook.days().toFixed(1), cooked: B.Cook.servings(),
      bigas: H.total('bigas'), gulay: H.total('gulay'), raw: H.total('food'), palay: H.total('palay'),
      famMoney: Math.round(H.list.reduce(function (s, h) { return s + h.money; }, 0)), fund: Math.round(W.budget),
      wood: W.stock.wood || 0, stone: W.stock.stone || 0, bamboo: W.stock.bamboo || 0,
      poop: W.poop.length, doing: top
    });
    L.acts = {}; L.hunger = [];
  };
  L.tick = function () {
    var h = Math.floor(W.time / (B.cfg.daySec / 24));
    if (h === L.lastH) return;
    if (L.lastH >= 0 && h % 24 === 0) L.row(W.day - 1);
    L.lastH = h; L.sample();
  };
  L.reset = function () { L.rows = []; L.acts = {}; L.hunger = []; L.lastH = -1; };
  L.table = function () { console.table(L.rows); return L.rows; };
  B.Log = L;
})(window.BRGY);
