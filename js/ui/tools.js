// Build / designate tools: preview + commit. Drag logic: rectangle for wall/room (outline + floor), floor, chop, demolish;
// single tile for doors and objects.
(function (B) {
  var cfg = B.cfg, W = B.World, COLS = cfg.cols, N = COLS * cfg.rows;
  var PX = new Int16Array(N), PY = new Int16Array(N), PK = new Uint8Array(N), PT = new Uint8Array(N);
  var G = { id: 0, type: 'bed', x: 0, y: 0, w: 1, h: 1, rot: 0, hp: 1, use: 0, occ: null, sel: false }; // hover preview of an object
  var G2 = { id: 0, type: 'bed', x: 0, y: 0, w: 1, h: 1, rot: 0, hp: 1, use: 0, occ: null, sel: false }; // pending-move preview
  var pn = 0, pcost = 0, rx0 = 0, ry0 = 0, rx1 = 0, ry1 = 0, ok = true;
  // PK: 0 invalid, 1 new, 2 already there.  PT: 1 wall, 2 floor, 3 door, 4 chop, 5 demolish, 6 object, 7 window, 8-11 terra, 13 till, 14 plant, 15 reap

  function add(x, y, k, t, cost) {
    PX[pn] = x; PY[pn] = y; PK[pn] = k; PT[pn] = t; pn++;
    if (k === 1) pcost += cost;
  }

  function fill(S) {
    var d = S.drag, x0, y0, x1, y1, x, y, i, k, def;
    pn = 0; pcost = 0;
    if (d && d.active) { x0 = d.x0; y0 = d.y0; x1 = d.x1; y1 = d.y1; }
    else if (S.tx >= 0) { x0 = x1 = S.tx; y0 = y1 = S.ty; }
    else return;
    rx0 = Math.min(x0, x1); rx1 = Math.max(x0, x1); ry0 = Math.min(y0, y1); ry1 = Math.max(y0, y1);
    switch (S.tool) {
      case 'wall': // outline plus floor inside; a drag under 3 wide has no inside
      case 'room':
        for (y = ry0; y <= ry1; y++) for (x = rx0; x <= rx1; x++) {
          i = y * COLS + x;
          if (x === rx0 || x === rx1 || y === ry0 || y === ry1) add(x, y, W.can('wall', x, y) ? 1 : (W.wall[i] || W.bp[i] ? 2 : 0), 1, B.structs.wall.cost);
          else add(x, y, W.can('floor', x, y) ? 1 : (W.floor[i] || W.bp[i] ? 2 : 0), 2, B.structs.floor.cost);
        }
        break;
      case 'floor':
        for (y = ry0; y <= ry1; y++) for (x = rx0; x <= rx1; x++) {
          add(x, y, W.can('floor', x, y) ? 1 : (W.floor[y * COLS + x] || W.bp[y * COLS + x] ? 2 : 0), 2, B.structs.floor.cost);
        }
        break;
      case 'door':
        add(x1, y1, W.can('door', x1, y1) ? 1 : 0, 3, B.structs.door.cost);
        break;
      case 'window':
        add(x1, y1, W.can('window', x1, y1) ? 1 : 0, 7, B.structs.window.cost);
        break;
      case 'chop':
        for (y = ry0; y <= ry1; y++) for (x = rx0; x <= rx1; x++) {
          i = y * COLS + x;
          if (W.terrain[i] === W.T.JUNGLE) add(x, y, W.desig[i] ? 2 : 1, 4, 0);
          else if (W.paddy[i] === 3) add(x, y, B.Farm.order[i] === 5 ? 2 : 1, 17, 0);   // planted tree: cut it down
        }
        break;
      case 'dig': case 'canal': case 'fillt': case 'bridge': case 'stones':      // terraforming orders (canal, bridge, stones: a straight line)
        var tk = { dig: 1, canal: 1, fillt: 2, bridge: 3, stones: 4 }[S.tool];
        if (S.tool === 'canal' || S.tool === 'bridge' || S.tool === 'stones') {
          if (Math.abs(x1 - x0) >= Math.abs(y1 - y0)) { ry0 = ry1 = y0; } else { rx0 = rx1 = x0; }
        }
        for (y = ry0; y <= ry1; y++) for (x = rx0; x <= rx1; x++) {
          i = y * COLS + x;
          if (B.Terra.order[i] === tk) add(x, y, 2, 7 + tk, 0);
          else if (B.Terra.can(tk, x, y)) add(x, y, 1, 7 + tk, 0);
          else if (S.tool !== 'fillt' && S.tool !== 'dig') add(x, y, 0, 7 + tk, 0);
        }
        break;
      case 'till': case 'plant': case 'reap': case 'bed':                   // farm: 13 till, 14 plant, 15 reap, 16 kama
        var fk = { till: 1, plant: 2, reap: 3, bed: 4 }[S.tool];
        for (y = ry0; y <= ry1; y++) for (x = rx0; x <= rx1; x++) {
          i = y * COLS + x;
          if (B.Farm.order[i] === fk) add(x, y, 2, 12 + fk, 0);
          else if (B.Farm.can(fk, x, y, S.crop)) add(x, y, 1, 12 + fk, 0);
          else if (fk === 1 || fk === 4) add(x, y, W.paddy[i] ? 2 : 0, 12 + fk, 0);
        }
        break;
      case 'cancel':                                                        // plans and orders only
        for (y = ry0; y <= ry1; y++) for (x = rx0; x <= rx1; x++) {
          i = y * COLS + x;
          if (W.bp[i] || W.desig[i] || B.Terra.order[i] || B.Clean.linis[i] || B.Farm.order[i]) add(x, y, 1, 5, 0);
        }
        break;
      case 'linis':                                                         // whole rooms light up; 2 = already ordered
        for (y = ry0; y <= ry1; y++) for (x = rx0; x <= rx1; x++) {
          i = y * COLS + x; var rr = W.rooms[W.room[i]];
          if (rr && rr.indoor && W.floor[i]) add(x, y, B.Clean.linis[i] ? 2 : 1, 6, 0);
        }
        break;
      case 'demolish':
        var top = W.demolishTop(rx0, ry0, rx1, ry1);  // only the highest layer in the drag
        for (y = ry0; y <= ry1; y++) for (x = rx0; x <= rx1; x++) {
          i = y * COLS + x;
          if (top && W.layerAt(i) === top || B.Terra.order[i] || B.Terra.bridge[i] || B.Farm.order[i]) add(x, y, 1, 5, 0);
        }
        break;
      case 'move':
      case 'obj':
        var mo = S.tool === 'move' ? W.byId[S.moveId] : null;
        if (S.tool === 'move' && !mo) return;
        var type = mo ? mo.type : S.objType;
        type = W.variant(type, x1, y1); // over a wall it merges into the wall
        def = B.objects[type]; S.onWall = !!def.inwall;
        var turned = (S.rot & 1) && !def.norot && !def.inwall, w = turned ? def.h : def.w, h = turned ? def.w : def.h, gx = x1 - (w >> 1), gy = y1 - (h >> 1);
        ok = !W.objCheck(type, gx, gy, S.rot, mo ? mo.id : 0);
        for (y = gy; y < gy + h; y++) for (x = gx; x < gx + w; x++) if (W.inb(x, y)) add(x, y, ok ? 1 : 0, 6, 0);
        rx0 = gx; ry0 = gy;
        G.id = mo ? mo.id : W.nextId; G.type = type; G.x = gx; G.y = gy; G.w = w; G.h = h; G.rot = def.norot ? 0 : def.inwall ? S.rot & 2 : S.rot;
        if (ok && !mo) pcost = def.cost;
        break;
    }
  }

  // materials the whole drag needs (walls by material, floors, doors, windows incl. the wall under a new window, earthworks)
  function needOf() {
    var need = {}, k, m, i, wm = B.structs.wall.mat[W.buildMat] || {};
    for (i = 0; i < pn; i++) {
      if (PK[i] !== 1) continue;
      m = PT[i] === 1 ? wm : PT[i] === 2 ? B.structs.floor.mat : PT[i] === 3 ? B.structs.door.mat : PT[i] === 7 ? B.structs.window.mat : null;
      if (m) for (k in m) need[k] = (need[k] || 0) + m[k];
      if (PT[i] === 7 && !W.wall[PY[i] * COLS + PX[i]]) for (k in wm) need[k] = (need[k] || 0) + wm[k];
      if (PT[i] >= 8 && PT[i] < 13) { m = B.Terra.cost(PT[i] - 7, PY[i] * COLS + PX[i]); for (k in m) need[k] = (need[k] || 0) + m[k]; }
    }
    return need;
  }
  function summary(S) {
    if (S.tool === 'select' || pn === 0) return '';
    var n = 0, i;
    for (i = 0; i < pn; i++) if (PK[i] === 1) n++;
    if (S.tool === 'move') return 'Move ' + B.objects[G.type].name + (ok ? ' · click the new spot' : ' · blocked');
    if (S.tool === 'obj') { var om = B.objects[G.type].mat || {}; return B.objects[S.objType].name + ' · ₱' + pcost.toLocaleString() + (W.matText(om) ? ' + ' + W.matText(om) : '') + (ok ? (W.hasMat(om) ? '' : ' · not enough materials') : ' · blocked'); }
    var need = needOf();
    if (S.tool === 'dig' || S.tool === 'canal') return n + ' tiles · gives ' + n * cfg.tf.digSoil + ' lupa';
    if (S.tool === 'till') return n + ' tiles' + (d0(S) ? '' : ' · ' + B.T('f_min'));
    if (S.tool === 'plant') { var dryN = 0; for (i = 0; i < pn; i++) if (PK[i] === 1 && !B.Farm.ready(PY[i] * COLS + PX[i])) dryN++; return n + ' tiles · ' + B.crops[S.crop].name + ' · ' + (B.Farm.seeds[S.crop] || 0) + ' ' + B.T('seeds') + (dryN ? ' · ' + dryN + ' ' + B.T('f_wait') : ''); }
    if (S.tool === 'reap') return n + ' tiles · ripe only';
    if (S.tool === 'bed') return n + ' tiles';
    var mt = W.matText(need);
    return n + ' tiles' + (pcost ? ' · ₱' + pcost.toLocaleString() : '') + (mt ? ' + ' + mt + (W.hasMat(need) ? '' : ' · NOT ENOUGH (have ' + Object.keys(need).map(function (k) { return B.stockLabel[k].toLowerCase() + ' ' + (W.stock[k] || 0); }).join(', ') + ')') : '') + (pcost > W.budget ? ' · NOT ENOUGH ₱' : '');
  }

  function d0() { return rx1 - rx0 >= 1 && ry1 - ry0 >= 1; }   // a new plot is at least 2x2
  function need0() { var i, t = 0; for (i = 0; i < N; i++) if (B.Terra.order[i] === 2) t += B.Terra.cost(2, i).soil; return t; }
  function commit(S, toast) {
    var i, n = 0, t;
    fill(S);
    if (pn === 0) return;
    if (pcost > W.budget) { toast('Need ₱' + pcost.toLocaleString() + ' (budget ₱' + Math.round(W.budget).toLocaleString() + ')'); return; }
    var nd = needOf(), short = Object.keys(nd).filter(function (k) { return (W.stock[k] || 0) < nd[k]; });
    if (short.length && S.tool !== 'fillt') { toast('Not enough materials: ' + short.map(function (k) { return B.stockLabel[k].toLowerCase() + ' ' + (W.stock[k] || 0) + '/' + nd[k]; }).join(', ') + '. Gather more first.'); return; }
    if (S.tool === 'obj') {
      if (!ok) {
        var tr = 0, yy, xx;
        for (yy = ry0; yy < ry0 + G.h; yy++) for (xx = rx0; xx < rx0 + G.w; xx++) if (W.inb(xx, yy) && W.terrain[yy * COLS + xx] === W.T.JUNGLE && W.chopTile(xx, yy)) tr++;
        toast(tr ? 'Marked for cutting first · place it when the ground is clear' : W.objCheck(G.type, rx0, ry0, S.rot)); return;
      }
      if (!W.hasMat(B.objects[G.type].mat || {})) { toast('Need ' + W.matText(B.objects[G.type].mat)); return; }
      W.addObject(G.type, rx0, ry0, S.rot, false); B.Sound.ui('sfx-place-pop');
      return;
    }
    if (S.tool === 'move') {
      if (!ok || !W.orderMove(S.moveId, rx0, ry0, S.rot)) toast('Can\'t move it there');
      else { toast('A kababayan will move it'); B.setTool('select'); }
      return;
    }
    if (S.tool === 'demolish') {
      if (W.demolishTop(rx0, ry0, rx1, ry1) !== 5) B.Farm.cancelRect(rx0, ry0, rx1, ry1);
      if (W.demolishTop(rx0, ry0, rx1, ry1) === 1) B.Farm.removeRect(rx0, ry0, rx1, ry1);   // plots only when nothing else is in the drag
      B.Terra.cancelRect(rx0, ry0, rx1, ry1); B.Clean.cancel(rx0, ry0, rx1, ry1); W.demolishRect(rx0, ry0, rx1, ry1);
      return;
    }
    if (S.tool === 'cancel') {
      for (i = 0; i < pn; i++) { t = PY[i] * COLS + PX[i]; if (W.bp[t]) W.cancelPlan(t); W.desig[t] = 0; }
      B.Terra.cancelRect(rx0, ry0, rx1, ry1); B.Clean.cancel(rx0, ry0, rx1, ry1); B.Farm.cancelRect(rx0, ry0, rx1, ry1);
      toast(pn ? B.T('cancel') + ' · ' + pn : B.T('cancel_note')); return;
    }
    if (S.tool === 'plant' && pn) { var need = 0; for (i = 0; i < pn; i++) if (PK[i] === 1) need++; if (need > (B.Farm.seeds[S.crop] || 0)) toast((B.Farm.seeds[S.crop] || 0) + ' ' + B.T('seeds') + ' left for ' + B.crops[S.crop].name + '; the rest of the tiles wait'); }
    if (S.tool === 'till' && !d0(S)) {
      var anyNew = false; for (i = 0; i < pn; i++) if (PK[i] === 1 && !W.paddy[PY[i] * COLS + PX[i]]) anyNew = true;
      if (anyNew) { toast(B.T('f_min')); return; }
    }
    if (S.tool === 'linis') { var nr = B.Clean.order(rx0, ry0, rx1, ry1); toast(nr ? B.T('linis_ok') : B.T('linis_none')); return; }
    W.planG = W.planG % 65535 + 1;                              // one id per drag: cancelling one plan cancels this batch
    for (i = 0; i < pn; i++) {
      if (PK[i] !== 1) continue;
      t = PT[i];
      if (t === 1) W.plan('wall', PX[i], PY[i]);
      else if (t === 2) W.plan('floor', PX[i], PY[i]);
      else if (t === 7) W.plan('window', PX[i], PY[i]);
      else if (t === 3) W.plan('door', PX[i], PY[i]);
      else if (t === 4) W.chopTile(PX[i], PY[i]);
      else if (t >= 13) B.Farm.orderTile(t - 12, PX[i], PY[i], S.crop);
      else if (t >= 8) B.Terra.orderTile(t - 7, PX[i], PY[i]);
      n++;
    }
    if (n) {                                                    // QA: say what the drag just marked (the map shows the hatch)
      var VB = { chop: 'marked to gather', harvest: 'marked to harvest', dig: 'marked to dig', canal: 'marked for a kanal', fillt: 'marked to fill', till: 'marked for palayan', bed: 'marked for kama', plant: 'marked to plant', reap: 'marked to harvest', bridge: 'marked for a tulay', stones: 'marked for stepping stones' };
      toast(n + ' tile' + (n > 1 ? 's' : '') + ' ' + (VB[S.tool] || 'planned to build'));
    }
    if (n && (S.tool === 'dig' || S.tool === 'canal')) {
      var cut = B.Terra.cutOff();
      if (cut.length && B.notify) B.notify('Careful: once this fills with water, ' + cut.slice(0, 3).join(', ') + (cut.length > 3 ? ' +' + (cut.length - 3) : '') + ' will be cut off. Add a tulay or stones.');
    }
    if (n && S.tool === 'fillt' && !W.hasMat({ soil: need0(S) })) toast('Not enough lupa yet · dig a hukay first (have ' + (W.stock.soil || 0) + ')');
    if (n && S.tool === 'till' && !tillWet()) toast(B.T('f_needwater'));
    if (n === 0 && PT[0] >= 13) toast(S.tool === 'plant' ? plantWhy() : B.T(S.tool === 'till' || S.tool === 'bed' ? 'f_no_till' : 'f_no_reap'));
    else if (n === 0 && PT[0] >= 8) toast(S.tool === 'fillt' ? 'Tambak goes on mud, puddles, ditches, ponds or the river bank' : S.tool === 'stones' ? 'Stepping stones need shallow water near the bank' : S.tool === 'bridge' ? 'Bridges go over water' : 'Dig on clear grass or mud');
    else if (n === 0) toast(S.tool === 'door' ? 'Doors go in a straight wall' : S.tool === 'window' ? 'Windows go in an east-west wall' : 'Nothing to do there');
  }

  function plantWhy() {                                              // why nothing could be planted: the first reason that fits
    var c = B.crops[S.crop], i, j, wrong = 0, full = 0, none = 0;
    if (!(B.Farm.seeds[S.crop] > 0)) return 'No ' + c.name + ' ' + B.T('seeds') + ' left';
    for (i = 0; i < pn; i++) { j = PY[i] * COLS + PX[i]; if (!W.paddy[j]) none++; else if ((W.paddy[j] === 1) !== !!c.wet) wrong++; else full++; }
    if (c.tree) return c.name + ' goes on open grass';
    if (wrong) return c.name + (c.wet ? ' needs a flooded palayan' : ' needs a kama bed');
    if (full) return 'Plot already has a crop. Ani it or till it first';
    return c.name + (c.wet ? ' goes on a palayan' : ' goes on a kama bed');
  }
  function tillWet() {                                               // will the new plot touch water (directly or through plots)?
    var i, x, y, k, nb = [[0, -1], [1, 0], [0, 1], [-1, 0]], xx, yy, j;
    for (i = 0; i < pn; i++) {
      x = PX[i]; y = PY[i];
      for (k = 0; k < 4; k++) {
        xx = x + nb[k][0]; yy = y + nb[k][1]; if (!W.inb(xx, yy)) continue; j = yy * COLS + xx;
        if (W.terrain[j] === W.T.WATER || B.Terra.depth[j] || B.Terra.order[j] === 1 || B.Farm.watered(j)) return true;
      }
    }
    return false;
  }
  B.Tools = {
    fill: fill, commit: commit, summary: summary, ghost: G, ghost2: G2,
    get count() { return pn; }, PX: PX, PY: PY, PK: PK
  };
})(window.BRGY);
