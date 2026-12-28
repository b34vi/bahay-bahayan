// Rice chain (F3a): palay bundles (from Ani) -> hampasan (giik, thresh) -> grain spread on a bilaran (dries in daylight,
// faster when raked) -> collected as dry palay (stock.tuyo) -> lusong (bayo + tahip) -> bigas. Stations are built
// objects; villagers pick the jobs by themselves when there is input. Numbers in cfg.rice (ASSUMED).
(function (B) {
  var cfg = B.cfg, W = B.World, RC = cfg.rice;
  var R = { claim: {} };
  function objs(t) { return W.objs.filter(function (o) { return o.type === t && !o.bp; }); }
  function near(list, v) { var b = null, bd = 1e9; list.forEach(function (o) { var d = Math.abs(o.x - v.x) + Math.abs(o.y - v.y); if (d < bd) { bd = d; b = o; } }); return b; }
  function free(o, k) { return !R.claim[o.id + k]; }
  R.state = function (o) { return !o.load ? 0 : o.dry >= 1 ? 3 : o.dry > 0.45 ? 2 : 1; };   // trapal frame: empty / basa / natutuyo / tuyo
  // L2: each family threshes, dries and pounds ITS OWN palay (pantry); barangay palay (W.stock) is public work for anyone.
  // A bilaran holds one owner's grain at a time (o.fam: household id, 0 = barangay).
  function pool(f) { var h = f && B.House.byId(f); return h ? h.pantry : W.stock; }
  R.pool = pool;
  function fits(b, f) { return (b.load || 0) + (b.inc || 0) < RC.bilCap && (b.dry || 0) < 0.3 && (!(b.load || b.inc) || (b.fam || 0) === f); }
  // the next rice job for v, or null: { kind, o, k, f }. Own family's grain first, then the barangay's.
  R.pick = function (v, kid, elder) {
    var bil = objs('bilaran'), fs = v.fam && B.House.byId(v.fam) ? [v.fam, 0] : [0], o, n, f;
    for (n = 0; n < fs.length; n++) {
      f = fs[n]; var S = pool(f);
      if (!kid && !elder) {
        o = near(bil.filter(function (b) { return b.load && (b.fam || 0) === f && (b.dry || 0) >= 1 && free(b, 'i'); }), v); if (o) return { kind: 'ipon', o: o, k: 'i', f: f };
        if (S.palay > 0 && bil.some(function (b) { return fits(b, f); })) { var h = near(objs('hampasan').filter(function (x) { return free(x, 'g'); }), v); if (h) return { kind: 'giik', o: h, k: 'g', f: f }; }
        if (S.tuyo >= 1) { o = near(objs('lusong').filter(function (x) { return free(x, 'b'); }), v); if (o) return { kind: 'bayo', o: o, k: 'b', f: f }; }
      }
      if (!elder && R.day()) { o = near(bil.filter(function (b) { return b.load && (b.fam || 0) === f && (b.dry || 0) < 1 && free(b, 'r'); }), v); if (o) return { kind: 'kalaykay', o: o, k: 'r', f: f }; }
    }
    return null;
  };
  R.claimJob = function (j, v) { R.claim[j.o.id + j.k] = v.id; if (j.kind === 'giik') { var b = R.target(j.f); if (b) { b.inc = (b.inc || 0) + 1; b.fam = j.f; } j.b = b ? b.id : 0; } };
  R.release = function (j) { if (!j) return; delete R.claim[j.o.id + j.k]; var b = j.b && W.byId[j.b]; if (b && b.inc) b.inc--; };
  R.target = function (f) { var bil = objs('bilaran').filter(function (b) { return fits(b, f || 0); }); bil.sort(function (a, b) { return (b.load || 0) - (a.load || 0); }); return bil[0] || null; };
  R.time = function (k) { return RC.t[k]; };
  // the job's work is done: change the owner's stock
  R.done = function (j) {
    var S = pool(j.f), b, who = j.f ? B.House.name(j.f) : 'Barangay';
    if (j.kind === 'giik' && S.palay > 0) {
      b = W.byId[j.b];
      if (b && (b.dry || 0) < 0.3 && (!b.load || (b.fam || 0) === j.f)) { S.palay--; b.load = b.load || 0; b.dry = (b.dry || 0) * b.load / (b.load + 1); b.load++; b.fam = j.f; }
    } else if (j.kind === 'ipon' && j.o.load && j.o.dry >= 1) {
      S.tuyo = (S.tuyo || 0) + j.o.load; if (B.notify) B.notify(who + ': ' + j.o.load + ' dry palay collected. Pound it in the lusong for bigas.', { x: j.o.x + 1.5, y: j.o.y + 1.5 });
      j.o.load = 0; j.o.dry = 0; j.o.fam = 0;
    } else if (j.kind === 'bayo' && S.tuyo >= 1) {
      S.tuyo--; S.bfrac = (S.bfrac || 0) + RC.yield; var n = Math.floor(S.bfrac + 1e-6); S.bfrac -= n; S.bigas = (S.bigas || 0) + n;
    } else if (j.kind === 'kalaykay') j.o.dry = Math.min(1, (j.o.dry || 0) + RC.rake);
    R.release(j);
  };
  R.day = function () { var h = B.Day.hour(); return h >= RC.sunFrom && h < RC.sunTo; };
  R.tick = function (dt) {                                    // spread grain dries only in daylight
    if (!R.day()) return;
    var k = dt / (RC.dryH * cfg.daySec / 24);
    W.objs.forEach(function (o) { if (o.type === 'bilaran' && o.load && o.dry < 1) o.dry = Math.min(1, (o.dry || 0) + k); });
  };
  R.reset = function () { R.claim = {}; };
  B.Rice = R;
})(window.BRGY);
