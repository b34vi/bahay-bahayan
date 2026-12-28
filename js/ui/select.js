// RimWorld-style selection: click picks one thing, drag picks everything in the rectangle,
// shift adds/toggles. Selectable: villagers, objects, walls/doors, trees.
(function (B) {
  var cfg = B.cfg, W = B.World, V = B.Villagers, COLS = cfg.cols, ROWS = cfg.rows, N = COLS * ROWS;
  var marks = new Uint8Array(N); // 1 wall/door, 2 tree

  function sync(S) {
    var s = S.sel, i;
    marks.fill(0);
    for (i = 0; i < s.w.length; i++) marks[s.w[i]] = 1;
    for (i = 0; i < s.t.length; i++) marks[s.t[i]] = 2;
    for (i = 0; i < V.list.length; i++) V.list[i].sel = s.v.indexOf(V.list[i].id) >= 0;
    for (i = 0; i < W.objs.length; i++) W.objs[i].sel = s.o.indexOf(W.objs[i].id) >= 0;
    if (!s.a) s.a = [];
    for (i = 0; i < B.Animals.list.length; i++) B.Animals.list[i].sel = s.a.indexOf(B.Animals.list[i].id) >= 0;
  }
  function prune(S) {
    var s = S.sel, ch = false;
    function keep(arr, fn) {
      for (var i = arr.length - 1; i >= 0; i--) if (!fn(arr[i])) { arr.splice(i, 1); ch = true; }
    }
    keep(s.o, function (id) { return !!W.byId[id]; });
    if (s.a) keep(s.a, function (id) { return !!B.Animals.byId(id); });
    keep(s.w, function (i) { return W.wall[i] !== 0; });
    keep(s.t, function (i) { return W.terrain[i] === W.T.JUNGLE || !!W.paddy[i]; });
    if (ch) sync(S);
  }
  function clear(S) {
    var s = S.sel;
    s.v.length = 0; s.o.length = 0; s.w.length = 0; s.t.length = 0; s.a = [];
    sync(S);
  }
  function toggle(arr, x, add) {
    var k = arr.indexOf(x);
    if (add && k >= 0) arr.splice(k, 1);
    else if (k < 0) arr.push(x);
  }

  // fx, fy: fractional tile coords under the cursor
  function point(S, fx, fy, add) {
    var s = S.sel, tx = Math.floor(fx), ty = Math.floor(fy), v = V.near(fx, fy, 0.7), i;
    if (!W.inb(tx, ty)) { if (!add) clear(S); return; }
    i = ty * COLS + tx;
    if (B.Peddler && B.Peddler.near(fx, fy)) { B.Peddler.open(); return; }
    var an = B.Animals.near ? B.Animals.near(fx, fy, 0.8) : null;
    if (!v && an) { s.v.length = 0; s.o.length = 0; s.w.length = 0; s.t.length = 0; s.a = add && s.a ? s.a : []; toggle(s.a, an.id, add); sync(S); return; }
    var hit = v ? ['v', v.id] : W.objAt[i] ? ['o', W.objAt[i]] : W.wall[i] ? ['w', i] : W.terrain[i] === W.T.JUNGLE ? ['t', i] : W.paddy[i] ? ['t', i] : null;
    if (!hit) {                                                // a tree's crown stands above its trunk tiles: look a few rows down
      for (var dy = 1; dy <= 4 && !hit; dy++) {
        var j = (ty + dy) * COLS + tx;
        if (ty + dy < ROWS && (W.terrain[j] === W.T.JUNGLE || W.paddy[j] === 3 && B.Farm.g[j] >= 0.45)) hit = ['t', j];
      }
    }
    if (!add) { s.v.length = 0; s.o.length = 0; s.w.length = 0; s.t.length = 0; s.a = []; }
    if (hit) toggle(s[hit[0]], hit[1], add);
    sync(S);
  }

  function rect(S, xa, ya, xb, yb, add) {
    var s = S.sel, x0 = Math.min(xa, xb), x1 = Math.max(xa, xb), y0 = Math.min(ya, yb), y1 = Math.max(ya, yb), x, y, i, o, v;
    if (!add) { s.v.length = 0; s.o.length = 0; s.w.length = 0; s.t.length = 0; s.a = []; }
    for (i = 0; i < V.list.length; i++) {
      v = V.list[i];
      if (v.x >= x0 && v.x < x1 + 1 && v.y >= y0 && v.y < y1 + 1 && s.v.indexOf(v.id) < 0) s.v.push(v.id);
    }
    for (i = 0; i < W.objs.length; i++) {
      o = W.objs[i];
      if (o.x <= x1 && o.x + o.w > x0 && o.y <= y1 && o.y + o.h > y0 && s.o.indexOf(o.id) < 0) s.o.push(o.id);
    }
    for (y = Math.max(0, y0); y <= Math.min(ROWS - 1, y1); y++) for (x = Math.max(0, x0); x <= Math.min(COLS - 1, x1); x++) {
      i = y * COLS + x;
      if (W.wall[i] && s.w.indexOf(i) < 0) s.w.push(i);
      else if ((W.terrain[i] === W.T.JUNGLE || W.paddy[i]) && s.t.indexOf(i) < 0) s.t.push(i);   // trees, rocks and farm tiles
    }
    sync(S);
  }

  // double-click: select everything of the same kind on screen (people, animal kind, object type, tree/rock species, crop, walls)
  function same(S, x0, y0, x1, y1) {
    var s = S.sel, i, x, y, k, j, sp, seen = {};
    function inV(px, py) { return px >= x0 && px < x1 && py >= y0 && py < y1; }
    if (s.v.length === 1) { s.v.length = 0; V.list.forEach(function (v) { if (inV(v.x, v.y)) s.v.push(v.id); }); }
    else if (s.a && s.a.length === 1) { var ak = B.Animals.byId(s.a[0]).kind; s.a = B.Animals.list.filter(function (a) { return a.kind === ak && inV(a.x, a.y); }).map(function (a) { return a.id; }); }
    else if (s.o.length === 1) { var ot = W.byId[s.o[0]].type; s.o = W.objs.filter(function (o) { return o.type === ot && inV(o.x, o.y); }).map(function (o) { return o.id; }); }
    else if (s.t.length === 1) {
      i = s.t[0]; j = W.resAt[i] - 1; sp = j >= 0 ? W.res[j][0] : null;
      var crop = j < 0 && W.paddy[i] ? W.paddy[i] + ':' + B.Farm.crop2[i] : null; s.t.length = 0;
      for (y = Math.max(0, y0 | 0); y < Math.min(ROWS, y1); y++) for (x = Math.max(0, x0 | 0); x < Math.min(COLS, x1); x++) {
        k = y * COLS + x;
        if (sp != null) { j = W.resAt[k] - 1; if (j >= 0 && W.res[j][0] === sp && !seen[j]) { seen[j] = 1; s.t.push(k); } }
        else if (crop && W.paddy[k] && W.paddy[k] + ':' + B.Farm.crop2[k] === crop) s.t.push(k);
      }
    } else if (s.w.length) { s.w.length = 0; for (y = Math.max(0, y0 | 0); y < Math.min(ROWS, y1); y++) for (x = Math.max(0, x0 | 0); x < Math.min(COLS, x1); x++) if (W.wall[y * COLS + x]) s.w.push(y * COLS + x); }
    sync(S);
  }
  B.Select = { marks: marks, sync: sync, prune: prune, clear: clear, point: point, rect: rect, same: same };
})(window.BRGY);
