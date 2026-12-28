// Main family relations. Rolled fresh each new game; ages come from the cast.
// Stored per villager: fam (household), mom, dad, spouse, sib (sibling group) as villager ids.
(function (B) {
  var CAST = { // age, male
    'Aling Rosa': [46, 0], 'Mang Tony': [50, 1], 'Ate Joy': [24, 0], 'Kuya Ben': [22, 1], 'Lola Pacita': [72, 0], 'Nene': [7, 0],
    'Totoy': [8, 1], 'Ate Mai': [31, 0], 'Mang Rudy': [42, 1], 'Kuya Jun': [26, 1], 'Tita Baby': [44, 0], 'Dodong': [19, 1]
  };
  function stamp(v) { var c = CAST[v.name] || [30, 0]; v.age = c[0]; v.male = !!c[1]; }
  function shuffle(a, rnd) {
    for (var i = a.length - 1; i > 0; i--) { var j = (rnd() * (i + 1)) | 0, t = a[i]; a[i] = a[j]; a[j] = t; }
    return a;
  }
  function gap(a, b) { return Math.abs(a.age - b.age); }

  function attempt(list, rnd) {
    var adults = [], kids = [], lola = null, couples = [], i, c, v, p, opts, sibs = 0;
    list.forEach(function (u) {
      u.fam = u.mom = u.dad = u.spouse = u.sib = 0;
      if (u.age < 13) kids.push(u); else if (u.age >= 65 && !lola) lola = u; else adults.push(u);
    });
    shuffle(adults, rnd);
    // two couples
    for (i = 0; i < adults.length && couples.length < 2; i++) {
      v = adults[i];
      if (v.male || v.spouse) continue;
      opts = adults.filter(function (m) { return m.male && !m.spouse && gap(m, v) <= 14; });
      if (!opts.length) continue;
      p = opts[(rnd() * opts.length) | 0];
      v.spouse = p.id; p.spouse = v.id; v.fam = p.fam = couples.length + 1;
      couples.push([v, p]);
    }
    if (couples.length < 2) return false;
    function parents(u, c) { u.mom = c[0].id; u.dad = c[1].id; u.fam = c[0].fam; }
    function fits(u) { return couples.filter(function (c) { return c[0].age - u.age >= 18 && c[1].age - u.age >= 18 && c[0].age - u.age <= 45; }); }
    for (i = 0; i < kids.length; i++) {
      opts = fits(kids[i]).filter(function (c) { return c[0].age - kids[i].age <= 45; });
      if (!opts.length) return false;
      parents(kids[i], opts[(rnd() * opts.length) | 0]);
    }
    // lola is the parent of one married adult
    if (lola) {
      opts = [couples[0][0], couples[0][1], couples[1][0], couples[1][1]].filter(function (u) { return lola.age - u.age >= 18 && lola.age - u.age <= 45; });
      if (!opts.length) return false;
      p = opts[(rnd() * opts.length) | 0];
      p.mom = lola.id; lola.fam = p.fam;
    }
    // everyone else: a grown child of a couple, or a sibling of one of them
    for (i = 0; i < adults.length; i++) {
      v = adults[i];
      if (v.spouse) continue;
      opts = fits(v);
      if (opts.length && rnd() < 0.7) { parents(v, opts[(rnd() * opts.length) | 0]); continue; }
      c = couples[(rnd() * 2) | 0];
      p = c.filter(function (u) { return gap(u, v) <= 20; })[0];
      if (!p) { if (!opts.length) return false; parents(v, opts[0]); continue; }
      v.fam = p.fam;
      if (p.mom) { v.mom = p.mom; v.dad = p.dad; }
      else { if (!p.sib) p.sib = ++sibs; v.sib = p.sib; }
    }
    return true;
  }
  function roll(list, rnd) {
    list.forEach(stamp);
    for (var i = 0; i < 200; i++) if (attempt(list, rnd)) return true;
    return false;
  }

  // L1 real start: one family of 4-5. A couple (age gap <= 14), Lola Pacita as the mother of one of them, 1-2 kids.
  function pickOne(rnd) {
    var names = Object.keys(CAST), W_ = [], M_ = [], kids = [], lola = 'Lola Pacita', opts = [], k, a, b;
    names.forEach(function (n) { var c = CAST[n]; if (c[0] < 13) kids.push(n); else if (n !== lola) (c[1] ? M_ : W_).push(n); });
    shuffle(kids, rnd);
    var nk = rnd() < 0.5 ? 1 : 2, young = Math.max.apply(null, kids.slice(0, nk).map(function (n) { return CAST[n][0]; }));
    W_.forEach(function (w) { M_.forEach(function (m) {
      a = CAST[w][0]; b = CAST[m][0];
      if (Math.abs(a - b) > 14 || a - young < 18 || b - young < 18 || a - young > 45) return;
      if ([a, b].some(function (x) { return 72 - x >= 18 && 72 - x <= 45; })) opts.push([w, m]);
    }); });
    k = opts[(rnd() * opts.length) | 0];
    return [k[0], k[1], lola].concat(kids.slice(0, nk));
  }
  function one(list) {                                    // relations for pickOne's family (list in that order)
    list.forEach(function (u) { stamp(u); u.fam = 1; u.mom = u.dad = u.spouse = u.sib = 0; });
    var w = list[0], m = list[1], lola = list[2];
    w.spouse = m.id; m.spouse = w.id;
    var c = [w, m].filter(function (u) { return 72 - u.age >= 18 && 72 - u.age <= 45; });
    c[0].mom = lola.id;
    list.slice(3).forEach(function (u) { u.mom = w.id; u.dad = m.id; });
  }
  function isParent(a, b) { return b.mom === a.id || b.dad === a.id; }
  function siblings(a, b) {
    return !!(a.mom && a.mom === b.mom || a.dad && a.dad === b.dad || a.sib && a.sib === b.sib);
  }
  // main relations of v, closest first
  function of(v, list) {
    var out = [], byId = {};
    list.forEach(function (u) { byId[u.id] = u; });
    function add(order, label, who) { out.push({ order: order, label: label, who: who }); }
    list.forEach(function (u) {
      if (u === v) return;
      var mine = [byId[v.mom], byId[v.dad]], theirs = [byId[u.mom], byId[u.dad]];
      if (v.spouse === u.id) add(0, 'Asawa', u);
      else if (isParent(u, v)) add(1, u.male ? 'Tatay' : 'Nanay', u);
      else if (isParent(v, u)) add(2, 'Anak', u);
      else if (siblings(u, v)) add(3, 'Kapatid', u);
      else if (mine.some(function (p) { return p && isParent(u, p); })) add(4, u.male ? 'Lolo' : 'Lola', u);
      else if (theirs.some(function (p) { return p && isParent(v, p); })) add(5, 'Apo', u);
      else if (mine.some(function (p) { return p && (siblings(u, p) || byId[u.spouse] && siblings(byId[u.spouse], p)); })) add(6, u.male ? 'Tito' : 'Tita', u);
      else if (theirs.some(function (p) { return p && (siblings(v, p) || byId[v.spouse] && siblings(byId[v.spouse], p)); })) add(7, 'Pamangkin', u);
    });
    return out.sort(function (a, b) { return a.order - b.order; });
  }

  B.Family = { roll: roll, stamp: stamp, of: of, pickOne: pickOne, one: one };
})(window.BRGY);
