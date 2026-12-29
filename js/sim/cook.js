// Cooking (F3b): an adult cooks at a kalan / dirty kitchen when the pot is low, using the best recipe the stock allows
// (BRGY.recipes, best first). A cooked batch = servings + a mood value + a spoil time. Eating at a kalan, kitchen or
// table takes one serving. No cooked food: a little raw food (stock.food) with "Gutom" mood, else nothing.
// Moodlets: v.ml[key] = [value, until W.time], added to mood in villagers.js.
(function (B) {
  var cfg = B.cfg, W = B.World, CC = cfg.cook;
  var K = { pots: [] };                                     // { r: recipe key, n: servings left, until: spoil time, fam: household (0 = shared) }
  // E2: with households, every family cooks and keeps its own pot
  K.hh = function () { return B.House.list.length > 0; };
  K.servings = function (fam) { var s = 0; K.pots.forEach(function (p) { if (fam == null || p.fam === fam) s += p.n; }); return s; };
  K.has = function (fam) {                                  // is there anything this person could eat right now?
    if (B.House.have('food', fam) > 0) return true;
    return K.pots.some(function (p) { return p.n > 0 && (!p.fam || p.fam === fam || K.servings(p.fam) > K.members(p.fam)); });
  };
  K.members = function (fam) { return B.Villagers.list.filter(function (u) { return u.fam === fam; }).length; };
  K.can = function (r, fam) { var R = B.recipes[r], k; for (k in R.needs) if (B.House.have(k, fam) < R.needs[k]) return false; return true; };
  // best dish for one household (own pantry + barangay stock); no fam given = the best any household could cook
  K.best = function (fam) {
    var k, i, n = B.House.list.length;
    for (k in B.recipes) { if (fam != null || !n) { if (K.can(k, fam)) return k; } else for (i = 1; i <= n; i++) if (K.can(k, i)) return k; }
    return null;
  };
  K.needCook = function (fam) {                             // fam = the would-be cook's household
    if (K.hh() && fam != null) return K.servings(fam) < Math.max(2, K.members(fam) * CC.perHead) && !!K.best(fam);
    return K.servings() < Math.max(4, B.Villagers.list.length * CC.perHead) && !!K.best();
  };
  // meals the stock could still become (greedy: best recipe first, like the cooks), plus cooked servings
  K.potential = function () {
    var st = {}, n = 0, k, r, R, g = 0;
    for (k in W.stock) st[k] = B.House.total(k);
    st.bigas = B.House.total('bigas'); st.gulay = B.House.total('gulay');
    while (g++ < 300) {
      r = null; for (k in B.recipes) { R = B.recipes[k]; var ok = true; for (var q in R.needs) if ((st[q] || 0) < R.needs[q]) ok = false; if (ok) { r = R; break; } }
      if (!r) break; for (q in r.needs) st[q] -= r.needs[q]; n += r.serves;
    }
    return n + K.servings();
  };
  K.days = function () { var p = B.Villagers.list.length || 1; return K.potential() / (p * CC.perDay); };
  K.stations = function () { return W.objs.filter(function (o) { return (o.type === 'stove' || o.type === 'kitchen') && !o.bp; }); };
  K.cooked = function (v) {                                 // the cook finished: take the ingredients, add a pot
    var r = K.best(v.fam); if (!r) return;
    var R = B.recipes[r], k; for (k in R.needs) B.House.take(k, R.needs[k], v.fam);
    K.pots.push({ r: r, n: R.serves, until: W.time + CC.spoilH * cfg.daySec / 24, fam: K.hh() ? v.fam : 0 });
    if (B.notify) B.notify(v.name + ' cooked ' + R.name + ' (' + R.serves + ' servings).', { x: v.x, y: v.y, v: v.id }, 'good', 5, true);
  };
  function mood(v, key, val, hours) { if (!v.ml) v.ml = {}; v.ml[key] = [val, W.time + hours * cfg.daySec / 24]; }
  K.mood = mood;
  // a villager eats: returns the hunger level they reach (now + the dish's fill; raw food a little; nothing = no change)
  K.eat = function (v) {
    var all = K.pots.filter(function (q) { return q.n > 0; }).sort(function (a, b) { return a.until - b.until; });   // oldest first
    var p = all.filter(function (q) { return !q.fam || q.fam === v.fam; })[0], given = false;
    if (!p) { p = all.filter(function (q) { return K.servings(q.fam) > K.members(q.fam); })[0]; given = !!p; }   // a neighbour's spare food
    if (p) {
      p.n--; var R = B.recipes[p.r];
      mood(v, 'meal', R.mood, CC.mealH);
      if (given) mood(v, 'shared', CC.shared, 6);
      if (R.rice === false) mood(v, 'nokanin', CC.noRice, CC.mealH);                       // "walang kanin"
      var fam = B.Villagers.list.filter(function (u) { return u !== v && u.fam === v.fam && u.kind === 'need' && u.need === 'hunger' && u.ph === 2 && Math.abs(u.x - v.x) + Math.abs(u.y - v.y) < 4; });
      if (fam.length) { mood(v, 'family', CC.family, CC.mealH); fam.forEach(function (u) { mood(u, 'family', CC.family, CC.mealH); }); }
      K.pots = K.pots.filter(function (q) { return q.n > 0; });
      return Math.min(1, v.n.hunger + (R.fill || 0.6));                // L5: a serving fills by how hearty the dish is
    }
    if (B.House.have('food', v.fam) > 0) { B.House.take('food', 1, v.fam); mood(v, 'nokanin', CC.noRice, CC.mealH); return Math.min(1, v.n.hunger + CC.rawFill); }   // L5: one rule, own pantry then barangay stock
    mood(v, 'gutom', CC.hungry, 3); return v.n.hunger;                  // L5: nothing to eat = no free hunger
  };
  var warnDay = -1;
  K.starving = function () {                                // L7: once a day, say WHY people are starving
    if (warnDay === W.day || !B.notify) return;
    var v = B.Villagers.list.filter(function (u) { return u.n.hunger < cfg.critical && (!K.servings(u.fam) && K.best(u.fam) && !K.stations().length || u.n.hunger < 0.12 && !K.has(u.fam)); })[0]; if (!v) return;
    warnDay = W.day;
    var canCook = !!K.best(v.fam), st = K.stations().length;
    B.notify(v.name + (v.n.hunger < 0.12 ? ' is starving. ' : ' is hungry. ') + (canCook && !st ? 'No kalan, so the food here cannot be cooked: build one (Build > Home).' : canCook ? 'There is food to cook: put Cooking higher in Work priority (Barangay, I).' : 'Nothing left to eat: Gather fruit trees, harvest plots, or buy bigas.'), { x: v.x, y: v.y, v: v.id }, 'warn', 12);
  };
  K.tick = function () {                                     // spoilage: leftovers past their time go bad (or get shared first)
    var now = W.time, left = []; K.starving();
    K.pots.forEach(function (p) {
      if (now < p.until) { left.push(p); return; }
      if (p.n >= CC.shareMin && Math.random() < CC.shareChance) {
        B.Villagers.list.forEach(function (u) { mood(u, 'shared', CC.shared, 6); });
        if (B.notify) B.notify('Extra ' + B.recipes[p.r].name + ' was shared with the neighbours before it spoiled.', null, 'good');
      } else if (B.notify) B.notify(p.n + ' servings of ' + B.recipes[p.r].name + ' spoiled. Cook less, or eat sooner.', null, 'warn');
    });
    K.pots = left;
  };
  K.save = function () { return K.pots.map(function (p) { return [p.r, p.n, Math.round(p.until), p.fam || 0]; }); };
  K.load = function (d) { K.pots = (d || []).filter(function (p) { return B.recipes[p[0]]; }).map(function (p) { return { r: p[0], n: p[1], until: p[2], fam: p[3] || 0 }; }); };
  K.reset = function () { K.pots = []; };
  B.Cook = K;
})(window.BRGY);
