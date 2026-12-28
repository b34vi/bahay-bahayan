(function (B) {
  var cfg = B.cfg, COLS = cfg.cols, ROWS = cfg.rows, N = COLS * ROWS;
  var T = { GRASS: 0, JUNGLE: 1, WATER: 2 }, WALL = 1, DOOR = 2;
  var FLOOR = 3, WINDOW = 4, KIND = [null, 'wall', 'door', 'floor', 'window']; // blueprint codes
  var stack = new Int32Array(N);

  function rng(seed) {
    var s = seed >>> 0;
    return function () {
      s = (s + 0x6D2B79F5) >>> 0;
      var t = s;
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  var World = {
    T: T, WALL: WALL, DOOR: DOOR, FLOOR: FLOOR, WINDOW: WINDOW, cols: COLS, rows: ROWS,
    terrain: new Uint8Array(N), floor: new Uint8Array(N), wall: new Uint8Array(N), hp: new Float32Array(N),
    mat: new Uint8Array(N), win: new Uint8Array(N), bp: new Uint8Array(N), bpMat: new Uint8Array(N), bpG: new Uint16Array(N), planG: 0, buildMat: 0,
    objAt: new Int32Array(N), desig: new Uint8Array(N), claim: new Int32Array(N), chopClaim: new Int32Array(N),
    block: new Float32Array(N), room: new Int32Array(N), paid: new Uint8Array(N),   // paid: the blueprint's materials were taken when it was laid out
    rooms: [], objs: [], byId: {}, nextId: 1, moves: [], rsv: new Int32Array(N), // rsv: tile held for a move (object id)
    budget: cfg.startBudget, day: 1, time: 0, dirty: true,
    // baked map (BRGY.mapPack): res[j] = [species, x, y, spr, shd, tiles]; resAt[tile] = j + 1 on every tile it covers (terrain JUNGLE)
    map: null, res: [], resAt: new Int32Array(N), resGone: new Uint8Array(0), resReady: new Float64Array(0), resRev: 0,
    stock: {}, paddy: new Uint8Array(N),

    // ---- materials: m = {wood: 2, stone: 1}
    hasMat: function (m) { for (var k in m) if ((this.stock[k] || 0) < m[k]) return false; return true; },
    takeMat: function (m) { for (var k in m) this.stock[k] = (this.stock[k] || 0) - m[k]; },
    giveMat: function (m, f) { for (var k in m) this.stock[k] = (this.stock[k] || 0) + Math.floor(m[k] * f); },
    matText: function (m) { var a = [], k; for (k in m) if (m[k]) a.push(m[k] + ' ' + B.stockLabel[k].toLowerCase()); return a.join(', '); },
    matFor: function (i) { // what a blueprint uses when it is built
      var kind = KIND[this.bp[i]], d = B.structs[kind], m = {}, k, wm = B.structs.wall.mat[this.bpMat[i]] || {};
      if (kind === 'wall') return wm;
      for (k in d.mat) m[k] = d.mat[k];
      if (kind === 'window' && !this.wall[i]) for (k in wm) m[k] = (m[k] || 0) + wm[k];
      return m;
    },

    // ---- resources
    resKind: function (j) { return B.resKinds[this.res[j][0]] || B.resKinds.narra; },
    resBox: function (j) {
      var t = this.res[j][5], x0 = 1e9, y0 = 1e9, x1 = -1, y1 = -1, k, x, y;
      for (k = 0; k < t.length; k++) { x = t[k] % COLS; y = (t[k] / COLS) | 0; x0 = Math.min(x0, x); y0 = Math.min(y0, y); x1 = Math.max(x1, x); y1 = Math.max(y1, y); }
      return [x0, y0, x1 - x0 + 1, y1 - y0 + 1];
    },
    ripe: function (j) { return !this.resKind(j).keep || this.resReady[j] <= this.time; },
    clearRes: function (j) {
      var t = this.res[j][5], k;
      for (k = 0; k < t.length; k++) {
        if (this.resAt[t[k]] === j + 1) { this.resAt[t[k]] = 0; this.terrain[t[k]] = T.GRASS; }
        this.desig[t[k]] = 0; this.chopClaim[t[k]] = 0;
      }
      this.resGone[j] = 1; this.resRev++; this.dirty = true;
    },
    gather: function (i) { // a villager finished work on tile i
      var j = this.resAt[i] - 1, d, t, k;
      if (j < 0) { this.terrain[i] = T.GRASS; this.desig[i] = 0; this.dirty = true; this.budget += cfg.lumberValue; return; } // old-save jungle tile
      d = this.resKind(j);
      if (d.keep && this.desig[i] === 2) {                       // fruit tree marked to cut down: wood, and it's gone
        this.giveMat(d.cut || { wood: 8 }, 1); this.clearRes(j); if (d.back) this.resReady[j] = this.time + d.back * cfg.daySec; return;
      }
      var fg = {}, fk; for (fk in d.give) if (fk === 'food') B.House.give('food', d.give[fk], i); else fg[fk] = d.give[fk];   // L5: food goes to whoever owns the ground
      this.giveMat(fg, 1);
      var gx = i % COLS + 0.5, gy = ((i / COLS) | 0) + 0.5, gt = Object.keys(d.give).map(function (k) { return '+' + d.give[k] + ' ' + (B.stockLabel[k] || k).toLowerCase(); }).join(' · ');
      if (d.seed && Math.random() < d.seed[1]) { B.Farm.seeds[d.seed[0]] = (B.Farm.seeds[d.seed[0]] || 0) + 1; gt += ' · +1 ' + B.crops[d.seed[0]].name.toLowerCase() + ' binhi'; if (B.markCrop) B.markCrop(); }   // fruit trees drop a seed or sucker now and then
      if (B.pop) B.pop(gx, gy, gt);
      if (!d.keep) { this.clearRes(j); if (d.back) this.resReady[j] = this.time + d.back * cfg.daySec; return; }
      this.resReady[j] = this.time + (d.regrow || 1) * cfg.daySec;
      for (t = this.res[j][5], k = 0; k < t.length; k++) { this.desig[t[k]] = 0; this.chopClaim[t[k]] = 0; }
      this.resRev++;
    },
    // gathered trees, kawayan and rocks come back on their own spot once it is clear (checked a few times a day)
    regrowTick: function () {
      var j, t, k, i, ok, V = B.Villagers && B.Villagers.list, A = B.Animals && B.Animals.list, n, q;
      for (j = 0; j < this.res.length; j++) {
        if (!this.resGone[j] || !(this.resReady[j] > 0) || this.resReady[j] > this.time) continue;
        t = this.res[j][5]; ok = true;
        for (k = 0; k < t.length && ok; k++) {
          i = t[k];
          if (this.terrain[i] !== T.GRASS || this.wall[i] || this.floor[i] || this.bp[i] || this.objAt[i] || this.rsv[i]) ok = false;
          for (n = 0; ok && V && n < V.length; n++) if (Math.floor(V[n].x) === i % COLS && Math.floor(V[n].y) === ((i / COLS) | 0)) ok = false;
          for (n = 0; ok && A && n < A.length; n++) { q = A[n]; if (Math.floor(q.x) === i % COLS && Math.floor(q.y) === ((i / COLS) | 0)) ok = false; }
        }
        if (!ok) { this.resReady[j] = this.time + cfg.daySec * 0.25; continue; } // someone or something is there: try later
        for (k = 0; k < t.length; k++) { this.terrain[t[k]] = T.JUNGLE; this.resAt[t[k]] = j + 1; }
        this.resGone[j] = 0; this.resReady[j] = 0; this.resRev++; this.dirty = true;
      }
    },
    setMap: function (m) {
      var n = m ? m.res.length : 0;
      this.map = m; this.res = m ? m.res : []; this.paddy.fill(0); this.resGone = new Uint8Array(n); this.resReady = new Float64Array(n);
      this.resAt.fill(0); this.resRev++;
    },
    applyMap: function () { // terrain + resource tiles from the map, minus what is gone
      var m = this.map, i, j, t, k;
      for (i = 0; i < N; i++) { this.terrain[i] = m.tiles.charCodeAt(i) === 50 ? T.WATER : T.GRASS; this.paddy[i] = m.tiles.charCodeAt(i) === 51 ? 1 : 0; }
      this.resAt.fill(0);
      for (j = 0; j < this.res.length; j++) {
        if (this.resGone[j]) continue;
        for (t = this.res[j][5], k = 0; k < t.length; k++) { this.terrain[t[k]] = T.JUNGLE; this.resAt[t[k]] = j + 1; }
      }
      this.resRev++;
    },
    pickMap: function (seed) {
      var P = B.mapPack, q = /[?&]map=([a-z]+)/.exec(location.search || ''), id = q ? q[1] : cfg.mapId, i;
      if (!P || !P.maps.length) return null;
      for (i = 0; i < P.maps.length; i++) if (P.maps[i].id === id) return P.maps[i];
      return P.maps[Math.floor(Math.random() * P.maps.length)];
    },

    inb: function (x, y) { return x >= 0 && y >= 0 && x < COLS && y < ROWS; },

    walkable: function (x, y) {
      if (x < 0 || y < 0 || x >= COLS || y >= ROWS) return false;
      var i = y * COLS + x;
      return (this.terrain[i] === T.GRASS || this.terrain[i] === T.WATER && B.Terra.walk(i)) && this.wall[i] !== WALL && (this.objAt[i] === 0 || this.passable(i));
    },

    passable: function (i) { var o = this.byId[this.objAt[i]]; return !!(o && B.objects[o.type].walk); }, // open gates

    // ---- structures
    can: function (kind, x, y) {
      if (!this.inb(x, y)) return false;
      var i = y * COLS + x;
      if (this.terrain[i] === T.WATER || this.terrain[i] === T.JUNGLE && kind !== 'wall' && kind !== 'floor') return false;
      if (this.paddy[i]) return false;                     // a palayan plot: remove it first (Demolish)
      var b = this.bp[i];
      if (kind !== 'floor' && this.rsv[i]) return false;
      if (kind === 'wall') return this.wall[i] === 0 && this.objAt[i] === 0 && b !== DOOR && b !== WINDOW;
      if (kind === 'floor') return this.floor[i] === 0 && this.wall[i] === 0 && b === 0;
      if (this.objAt[i] !== 0 || this.win[i]) return false;
      var we = this.solid(x - 1, y), ea = this.solid(x + 1, y), ewOk = we && ea;
      if (kind === 'door') return this.wall[i] !== DOOR && (ewOk || !we && !ea && this.solid(x, y - 1) && this.solid(x, y + 1) &&
        !this.solid(x - 1, y - 1) && !this.solid(x + 1, y - 1)); // not under a back corner: its face would hide the gap
      if (!ewOk) return false; // windows only sit in east-west walls
      if (kind === 'window') return this.wall[i] === WALL || b === WALL || b === WINDOW;
      return false;
    },
    solid: function (x, y) {
      if (!this.inb(x, y)) return false;
      var i = y * COLS + x;
      return this.wall[i] !== 0 || (this.bp[i] !== 0 && this.bp[i] !== FLOOR);
    },
    // blueprint: paid now, built by a villager
    plan: function (kind, x, y) {
      var i = y * COLS + x, was = this.bp[i];
      if (was) this.cancelPlan(i);
      this.bp[i] = KIND.indexOf(kind); this.bpMat[i] = this.buildMat; this.bpG[i] = this.planG;
      this.budget -= B.structs[kind].cost;
      this.takeMat(this.matFor(i)); this.paid[i] = 1;          // materials are set aside when it is laid out (no going negative later)
      if (this.terrain[i] === T.JUNGLE) this.chopTile(x, y); // a tree or rock on the plan is cut down first
    },
    cancelPlan: function (i) {
      if (!this.bp[i]) return;
      this.budget += B.structs[KIND[this.bp[i]]].cost;
      if (this.paid[i]) this.giveMat(this.matFor(i), 1);       // a cancelled plan gives its materials back
      this.bp[i] = 0; this.claim[i] = 0; this.paid[i] = 0; this.bpG[i] = 0;
    },
    // cancel every blueprint laid out in the same drag as tile i (QA: one wall cancels its whole batch, nothing else)
    // ungrouped plans (old saves, other placement paths): the connected plan counts as one batch
    planGroup: function (i) { var g = this.bpG[i], a = [], j; if (!this.bp[i]) return a; if (!g) { var q = [i], seen = {}; seen[i] = 1; while (q.length && a.length < 4000) { j = q.pop(); a.push(j); var x = j % COLS, y = (j / COLS) | 0; [j - 1, j + 1, j - COLS, j + COLS].forEach(function (k, d) { if (k < 0 || k >= N || seen[k] || (d < 2 && ((k / COLS) | 0) !== y)) return; seen[k] = 1; if (this.bp[k] && !this.bpG[k]) q.push(k); }, this); } return a; } for (j = 0; j < N; j++) if (this.bp[j] && this.bpG[j] === g) a.push(j); return a; },
    cancelGroup: function (i) { var a = this.planGroup(i); a.forEach(function (j) { this.cancelPlan(j); }, this); this.dirty = true; return a.length; },
    build: function (i) {
      var kind = KIND[this.bp[i]];
      if (!this.paid[i]) this.takeMat(this.matFor(i));          // older saves: blueprints laid out before materials were set aside
      this.bp[i] = 0; this.claim[i] = 0; this.paid[i] = 0; this.bpG[i] = 0;
      if (kind === 'wall' || kind === 'door' || !this.wall[i] && kind === 'window') this.mat[i] = this.bpMat[i];
      this.apply(kind, i % COLS, (i / COLS) | 0, true);
    },
    apply: function (kind, x, y, free) {
      var i = y * COLS + x;
      if (kind === 'wall') { this.wall[i] = WALL; this.hp[i] = 100; }
      else if (kind === 'floor') this.floor[i] = 1;
      else if (kind === 'window') { if (!this.wall[i]) this.hp[i] = 100; this.wall[i] = WALL; this.win[i] = 1; }
      else if (kind === 'door') { this.wall[i] = DOOR; this.hp[i] = 100; }
      if (!free) this.budget -= B.structs[kind].cost;
      this.dirty = true;
    },
    removeWall: function (i) {
      var kind = this.wall[i] === DOOR ? 'door' : this.win[i] ? 'window' : 'wall';
      this.giveMat(kind === 'wall' ? B.structs.wall.mat[this.mat[i]] || {} : B.structs[kind].mat, cfg.refund);
      if (this.objAt[i]) this.removeObject(this.objAt[i]); // a wall store goes down with its wall
      this.win[i] = 0; this.wall[i] = 0; this.hp[i] = 0; this.claim[i] = 0;
      this.budget += Math.round(B.structs[kind].cost * cfg.refund);
      this.dirty = true;
    },

    // ---- objects
    // one menu item, two builds: on a wall tile it merges into the wall, elsewhere it stands alone
    variant: function (type, x, y) {
      var d = B.objects[type], base = d.base || type, w = B.objects[base].wallType;
      return w && this.inb(x, y) && this.wall[y * COLS + x] ? w : base;
    },
    signName: function () {
      var S = B.signs, pick = function (a) { return a[Math.floor(Math.random() * a.length)]; }, t, i, s, c, n;
      for (n = 0; n < 20; n++) {
        i = Math.floor(Math.random() * 4);
        if (i === 0) t = 'ALING ' + pick(S.aling);
        else if (i === 1) t = (2 + Math.floor(Math.random() * 5)) + ' ' + pick(S.letters) + "'S";
        else if (i === 2) t = pick(S.family);
        else for (t = '', s = S.initials.split(''), c = 0; c < 3; c++) t += s.splice(Math.floor(Math.random() * s.length), 1)[0];
        if (!this.objs.some(function (o) { return o.sign && o.sign[0] === t; })) break;
      }
      return [t, pick(S.kinds)];
    },
    objCheck: function (type, x0, y0, rot, self) { // self: id of an object being moved, ignored
      var d = B.objects[type];
      rot = d.norot ? 0 : d.inwall ? rot & 2 : rot & 3;
      var w = rot & 1 ? d.h : d.w, h = rot & 1 ? d.w : d.h, x, y, i;
      if (x0 < 0 || y0 < 0 || x0 + w > COLS || y0 + h > ROWS) return 'Out of bounds';
      if (d.inwall) {
        for (x = x0; x < x0 + w; x++) {
          i = y0 * COLS + x;
          if (this.wall[i] !== WALL || this.win[i] || this.bp[i]) return 'Needs a plain east-west wall';
          if (this.objAt[i] && this.objAt[i] !== self) return 'Tile occupied';
          if (this.rsv[i] && this.rsv[i] !== self) return 'Held for a move';
        }
        return '';
      }
      for (y = y0; y < y0 + h; y++) for (x = x0; x < x0 + w; x++) {
        i = y * COLS + x;
        if (this.terrain[i] !== T.GRASS) return 'Needs clear ground';
        if (this.paddy[i]) return 'On a palayan plot';
        if (this.wall[i]) return 'Blocked by a wall';
        if (this.bp[i] && this.bp[i] !== FLOOR) return 'Blocked by a blueprint';
        if (this.objAt[i] && this.objAt[i] !== self) return 'Tile occupied';
        if (this.rsv[i] && this.rsv[i] !== self) return 'Held for a move';
      }
      return '';
    },
    addObject: function (type, x0, y0, rot, free, hp) {
      var d = B.objects[type];
      rot = d.norot ? 0 : d.inwall ? rot & 2 : rot & 3;
      var w = rot & 1 ? d.h : d.w, h = rot & 1 ? d.w : d.h, x, y;
      var o = { id: this.nextId++, type: type, x: x0, y: y0, w: w, h: h, rot: rot, hp: hp == null ? 1 : hp, room: -1, owner: 0, workers: 0, repairBy: 0, block: 0, sel: false };
      if (d.sign) o.sign = this.signName();
      this.objs.push(o); this.byId[o.id] = o;
      for (y = y0; y < y0 + h; y++) for (x = x0; x < x0 + w; x++) this.objAt[y * COLS + x] = o.id;
      if (!free) { this.budget -= d.cost; this.takeMat(d.mat || {}); }
      this.dirty = true;
      return o;
    },
    removeObject: function (id) {
      var o = this.byId[id], x, y;
      if (!o) return false;
      for (y = o.y; y < o.y + o.h; y++) for (x = o.x; x < o.x + o.w; x++) this.objAt[y * COLS + x] = 0;
      this.objs.splice(this.objs.indexOf(o), 1);
      delete this.byId[id];
      this.cancelMove(id);
      this.budget += Math.round(B.objects[o.type].cost * cfg.refund); this.giveMat(B.objects[o.type].mat || {}, cfg.refund);
      this.dirty = true;
      return true;
    },

    // ---- moves: order -> a villager takes it down, carries it, installs it free
    moveOf: function (id) {
      for (var i = 0; i < this.moves.length; i++) if (this.moves[i].id === id) return this.moves[i];
      return null;
    },
    hold: function (m, v) {
      for (var y = m.y; y < m.y + m.h; y++) for (var x = m.x; x < m.x + m.w; x++) this.rsv[y * COLS + x] = v;
    },
    orderMove: function (id, x0, y0, rot) {
      var o = this.byId[id], m = this.moveOf(id), d;
      if (!o || m && m.carried) return false;
      var type = this.variant(o.type, x0, y0);
      d = B.objects[type]; rot = d.norot ? 0 : d.inwall ? rot & 2 : rot & 3;
      if (this.objCheck(type, x0, y0, rot, id)) return false;
      this.cancelMove(id);
      if (x0 === o.x && y0 === o.y && rot === o.rot && type === o.type) return true;
      m = { id: id, type: type, x: x0, y: y0, w: rot & 1 ? d.h : d.w, h: rot & 1 ? d.w : d.h, rot: rot, claim: 0, carried: false, obj: o, owner: 0, block: 0 };
      this.moves.push(m); this.hold(m, id);
      return true;
    },
    cancelMove: function (id) {
      var m = this.moveOf(id);
      if (!m || m.carried) return;
      this.hold(m, 0);
      this.moves.splice(this.moves.indexOf(m), 1);
    },
    pickUp: function (m) {
      var o = m.obj, x, y;
      for (y = o.y; y < o.y + o.h; y++) for (x = o.x; x < o.x + o.w; x++) this.objAt[y * COLS + x] = 0;
      this.objs.splice(this.objs.indexOf(o), 1);
      delete this.byId[o.id];
      m.owner = o.owner; m.carried = true;
      this.dirty = true;
    },
    putDown: function (m) {
      var o = m.obj, x, y;
      o.type = m.type; o.x = m.x; o.y = m.y; o.w = m.w; o.h = m.h; o.rot = m.rot; o.sel = false; o.owner = 0; o.workers = 0; o.repairBy = 0;
      this.objs.push(o); this.byId[o.id] = o;
      for (y = o.y; y < o.y + o.h; y++) for (x = o.x; x < o.x + o.w; x++) this.objAt[y * COLS + x] = o.id;
      this.hold(m, 0);
      this.moves.splice(this.moves.indexOf(m), 1);
      this.dirty = true;
    },

    // ---- rect operations (inclusive tile bounds)
    // Demolish takes ONE layer: the highest one found in the drag, and only that.
    // 5 object / tree mark / blueprint, 4 window or door (back to plain wall), 3 wall, 2 floor, 1 palayan plot (tools.js).
    layerAt: function (i) {
      if (this.objAt[i] || this.desig[i] || (this.bp[i] && this.bp[i] !== FLOOR)) return 5;
      if (this.terrain[i] === T.JUNGLE || this.paddy[i] === 3) return 5;   // trees and rocks: demolish marks them to be cut / mined
      if (this.win[i] || this.wall[i] === DOOR) return 4;
      if (this.wall[i]) return 3;
      if (this.floor[i] || this.bp[i]) return 2;
      if (this.paddy[i]) return 1;
      return 0;
    },
    demolishTop: function (x0, y0, x1, y1) {
      var x, y, l = 0;
      for (y = Math.max(0, Math.min(y0, y1)); y <= Math.min(ROWS - 1, Math.max(y0, y1)); y++)
        for (x = Math.max(0, Math.min(x0, x1)); x <= Math.min(COLS - 1, Math.max(x0, x1)); x++) l = Math.max(l, this.layerAt(y * COLS + x));
      return l;
    },
    demolishRect: function (xa, ya, xb, yb) {
      var x0 = Math.min(xa, xb), x1 = Math.max(xa, xb), y0 = Math.min(ya, yb), y1 = Math.max(ya, yb), x, y, i, n = 0, kind;
      var top = this.demolishTop(x0, y0, x1, y1);
      for (y = Math.max(0, y0); y <= Math.min(ROWS - 1, y1); y++) for (x = Math.max(0, x0); x <= Math.min(COLS - 1, x1); x++) {
        i = y * COLS + x;
        if (this.layerAt(i) !== top || top < 2) continue;
        if (top === 5) {
          if (this.objAt[i]) { this.removeObject(this.objAt[i]); n++; }
          if (this.desig[i]) { this.desig[i] = 0; this.chopClaim[i] = 0; n++; }
          else if (this.terrain[i] === T.JUNGLE) { this.chopTile(x, y, 2); n++; }
          else if (this.paddy[i] === 3 && B.Farm.order[i] !== 5) { B.Farm.orderTile(5, x, y); n++; }
          if (this.bp[i] && this.bp[i] !== FLOOR) { this.cancelPlan(i); n++; }
        } else if (top === 4) {                                // window or door out, the wall stays
          kind = this.wall[i] === DOOR ? 'door' : 'window';
          this.giveMat(B.structs[kind].mat, cfg.refund); this.budget += Math.round(B.structs[kind].cost * cfg.refund);
          this.win[i] = 0; this.wall[i] = WALL; this.dirty = true; n++;
        } else if (top === 3) { this.removeWall(i); n++; }
        else if (top === 2) {
          if (this.bp[i]) this.cancelPlan(i);
          else { this.floor[i] = 0; this.budget += Math.round(B.structs.floor.cost * cfg.refund); this.dirty = true; }
          n++;
        }
      }
      return n;
    },
    chopTile: function (x, y, mode) {                            // mode 2 = cut a fruit tree down instead of picking
      if (!this.inb(x, y)) return false;
      var i = y * COLS + x;
      if (this.terrain[i] !== T.JUNGLE) return false;
      var j = this.resAt[i] - 1, t, k;
      if (j >= 0) for (t = this.res[j][5], k = 0; k < t.length; k++) this.desig[t[k]] = mode || 1; // the whole rock or tree
      else this.desig[i] = 1;
      return true;
    },

    // ---- rooms: flood fill between walls/doors; a region is indoors if fully enclosed and small
    rebuildRooms: function () {
      var i, j, k, sp, size, open, id, x, y, nx, ny, nj, o, r, n;
      var dx = [1, -1, 0, 0], dy = [0, 0, 1, -1];
      this.dirty = false;
      this.room.fill(-1);
      this.rooms.length = 0;
      for (i = 0; i < N; i++) {
        if (this.room[i] !== -1 || this.wall[i] !== 0 || this.terrain[i] === T.WATER) continue;
        id = this.rooms.length; size = 0; open = false; sp = 0;
        stack[sp++] = i; this.room[i] = id;
        while (sp > 0) {
          j = stack[--sp]; size++;
          x = j % COLS; y = (j / COLS) | 0;
          for (k = 0; k < 4; k++) {
            nx = x + dx[k]; ny = y + dy[k];
            if (nx < 0 || ny < 0 || nx >= COLS || ny >= ROWS) { open = true; continue; }
            nj = ny * COLS + nx;
            if (this.terrain[nj] === T.WATER) { open = true; continue; }
            if (this.wall[nj] === 0 && this.room[nj] === -1) { this.room[nj] = id; stack[sp++] = nj; }
          }
        }
        this.rooms.push({ id: id, size: size, indoor: !open && size <= cfg.roomMax, n: {}, role: 'Outdoors' });
      }
      for (i = 0; i < this.objs.length; i++) {
        o = this.objs[i];
        o.room = this.room[o.y * COLS + o.x + (B.objects[o.type].inwall ? (o.rot === 2 ? COLS : -COLS) : 0)]; // wall stores belong to the room behind
        r = this.rooms[o.room];
        if (r) r.n[o.type] = (r.n[o.type] || 0) + 1;
      }
      for (i = 0; i < this.rooms.length; i++) {
        r = this.rooms[i]; n = r.n;
        if (!r.indoor) { r.role = 'Outdoors'; continue; }
        r.role = n.store || n.wstore ? 'Store' : n.bed ? 'Bedroom' : (n.stove || n.table) ? 'Kitchen' : (n.karaoke || n.hoop) ? 'Rec room' : 'Empty room';
      }
    },

    roomAt: function (x, y) {
      if (!this.inb(x, y)) return null;
      return this.rooms[this.room[y * COLS + x]] || null;
    },

    // ---- generation
    init: function (seed) {
      var r = rng(seed), x, y, i, k, self = this;
      this.terrain.fill(T.GRASS); this.floor.fill(0); this.wall.fill(0); this.hp.fill(0);
      this.objAt.fill(0); this.desig.fill(0); this.claim.fill(0); this.chopClaim.fill(0); this.block.fill(0);
      this.mat.fill(0); this.win.fill(0); this.bp.fill(0); this.bpMat.fill(0); this.bpG.fill(0); this.paid.fill(0);
      this.objs.length = 0; this.byId = {}; this.nextId = 1; this.moves.length = 0; this.rsv.fill(0);
      this.budget = cfg.startBudget; this.day = 1; this.time = cfg.daySec * cfg.startPhase;
      this.poop = []; if (B.Terra) B.Terra.reset(); if (B.Clean) B.Clean.reset(); if (B.Farm) B.Farm.reset(); if (B.Trash) B.Trash.reset(); if (B.Truck) B.Truck.reset(); if (B.Store) B.Store.reset(); if (B.Peddler) B.Peddler.reset(); if (B.Rice) B.Rice.reset(); if (B.Cook) B.Cook.reset(); if (B.House) B.House.reset(); if (B.Tut) B.Tut.reset(); if (B.Jobs) B.Jobs.reset(); if (B.Log) B.Log.reset(); if (B.Party) B.Party.reset(); this.town = null;
      this.stock = {}; for (k in B.startStock) this.stock[k] = B.startStock[k];
      var map = this.pickMap(seed);
      this.setMap(map);
      if (map) { this.applyMap(); cfg.startX = map.start[0]; cfg.startY = map.start[1]; }

      for (k = 0; k < (map ? 0 : 16); k++) {
        var bx = r() * COLS, by = r() * ROWS, br = 3 + r() * 5;
        for (y = Math.max(0, (by - br) | 0); y < Math.min(ROWS, by + br); y++) {
          for (x = Math.max(0, (bx - br) | 0); x < Math.min(COLS, bx + br); x++) {
            var dx = x - bx, dy = y - by;
            if (dx * dx + dy * dy < br * br && r() < 0.88) this.terrain[y * COLS + x] = T.JUNGLE;
          }
        }
      }
      for (y = 0; y < (map ? 0 : ROWS); y++) {
        var cx = COLS * 0.7 + Math.sin(y * 0.15) * 4 + Math.sin(y * 0.05) * 6;
        for (x = Math.floor(cx - 1.5); x <= Math.ceil(cx + 1.5); x++) {
          if (x >= 0 && x < COLS) this.terrain[y * COLS + x] = T.WATER;
        }
      }
      var sx = cfg.startX, sy = cfg.startY;
      if (map && !cfg.playtest) {                           // L1 real start: open ground, tiny barangay stock, no houses
        for (k in cfg.start.stock) this.stock[k] = cfg.start.stock[k];
        this.budget = cfg.start.budget; this.rebuildRooms(); return;
      }
      for (y = sy - 10; y <= sy + 10; y++) {
        for (x = sx - 13; x <= sx + 13; x++) {
          if (!this.inb(x, y)) continue;
          i = y * COLS + x;
          if (!map && this.terrain[i] === T.JUNGLE && (x - sx) * (x - sx) / 169 + (y - sy) * (y - sy) / 100 < 1 && r() < 0.95) this.terrain[i] = T.GRASS;
        }
      }

      // starter houses (post-typhoon: walls and furniture are damaged)
      function box(x0, y0, w, h, doorOff, mat) {
        var xx, yy, ii, edge;
        for (yy = y0 - 1; yy <= y0 + h; yy++) for (xx = x0 - 1; xx <= x0 + w; xx++) {
          if (!self.inb(xx, yy)) continue;
          if (self.resAt[yy * COLS + xx]) self.clearRes(self.resAt[yy * COLS + xx] - 1); // a tree or rock on the lot is gone
          self.terrain[yy * COLS + xx] = T.GRASS;
        }
        for (yy = y0; yy < y0 + h; yy++) for (xx = x0; xx < x0 + w; xx++) {
          ii = yy * COLS + xx;
          edge = xx === x0 || xx === x0 + w - 1 || yy === y0 || yy === y0 + h - 1;
          if (edge) { self.wall[ii] = WALL; self.mat[ii] = mat; self.hp[ii] = r() < 0.7 ? 35 + r() * 55 : 100; }
          else self.floor[ii] = 1;
        }
        ii = (y0 + h - 1) * COLS + x0 + doorOff;
        self.wall[ii] = DOOR; self.mat[ii] = mat; self.hp[ii] = 80;
      }
      function put(type, x0, y0, ix, iy, rot) {
        self.addObject(type, x0 + 1 + ix, y0 + 1 + iy, rot, true, 0.5 + r() * 0.5);
      }
      var houses = [
        [sx - 10, sy - 6, [['bed', 0, 0], ['bed', 1, 0], ['table', 2, 1]]],
        [sx - 3, sy - 7, [['bed', 0, 0], ['bed', 1, 0], ['stove', 2, 0]]],
        [sx + 4, sy - 6, [['shelf', 0, 0], ['table', 1, 1], ['bed', 3, 0]]],
        [sx - 9, sy + 1, [['bed', 0, 0], ['bed', 1, 0], ['bed', 3, 0]]]
      ];
      // on a baked map a lot may hit water or another house: slide it to the nearest dry, free spot
      var lots = [], REACH = new Uint8Array(N), QQ = [], qh = 0;   // land you can walk to from the settlement spot
      if (map && self.inb(sx, sy)) {
        REACH[sy * COLS + sx] = 1; QQ.push(sy * COLS + sx);
        while (qh < QQ.length) {
          var qi = QQ[qh++], qx = qi % COLS, qy = (qi / COLS) | 0, qk, nx2, ny2, nq;
          for (qk = 0; qk < 4; qk++) {
            nx2 = qx + [1, -1, 0, 0][qk]; ny2 = qy + [0, 0, 1, -1][qk];
            if (!self.inb(nx2, ny2)) continue; nq = ny2 * COLS + nx2;
            if (!REACH[nq] && self.terrain[nq] !== T.WATER && self.terrain[nq] !== T.JUNGLE) { REACH[nq] = 1; QQ.push(nq); }
          }
        }
      }
      function fits(x0, y0) {
        var xx, yy, ii, q;
        if (x0 < 1 || y0 < 1 || x0 + 7 > COLS || y0 + 6 > ROWS) return false;
        if (map && !REACH[(y0 + 5) * COLS + x0 + 2]) return false;   // the door must open onto land the others can reach
        for (q = 0; q < lots.length; q++) if (x0 < lots[q][0] + 7 && x0 + 7 > lots[q][0] && y0 < lots[q][1] + 6 && y0 + 6 > lots[q][1]) return false; // 1 tile apart
        for (yy = y0 - 1; yy <= y0 + 5; yy++) for (xx = x0 - 1; xx <= x0 + 6; xx++) {
          ii = yy * COLS + xx;
          if (self.terrain[ii] === T.WATER || self.paddy[ii] || self.wall[ii] || self.floor[ii]) return false;
        }
        return true;
      }
      var PT = cfg.playtest && map ? B.Town.findBlock(this, sx, sy) : null;      // playtest: a planned barangay (js/data/town.js)
      if (PT) { this.town = B.Town.build(this, PT, r); this.rebuildRooms(); return; }
      this.town = null;
      if (map) houses.forEach(function (h) {
        var rr, dx, dy;
        for (rr = 0; rr < 14; rr++) for (dy = -rr; dy <= rr; dy++) for (dx = -rr; dx <= rr; dx++) {
          if (Math.max(Math.abs(dx), Math.abs(dy)) !== rr) continue;
          if (fits(h[0] + dx, h[1] + dy)) { h[0] += dx; h[1] += dy; lots.push([h[0], h[1]]); return; }
        }
      });
      houses.forEach(function (h, n) {
        box(h[0], h[1], h[3] || 6, h[4] || 5, ((h[3] || 6) / 2) | 0, n % 2);
        h[2].forEach(function (o) { put(o[0], h[0], h[1], o[1], o[2], 0); });
      });
      var hx0 = sx + 1, hy0 = sy + 3, hr, hdx, hdy, hi_;
      search: for (hr = 0; hr < 10; hr++) for (hdy = -hr; hdy <= hr; hdy++) for (hdx = -hr; hdx <= hr; hdx++) {
        if (!this.inb(sx + 1 + hdx, sy + 3 + hdy)) continue;
        hi_ = (sy + 3 + hdy) * COLS + sx + 1 + hdx;
        if (this.terrain[hi_] !== T.WATER && !this.paddy[hi_] && !this.wall[hi_] && !this.floor[hi_] && !this.objAt[hi_]) { hx0 = sx + 1 + hdx; hy0 = sy + 3 + hdy; break search; }
      }
      if (this.resAt[hy0 * COLS + hx0]) this.clearRes(this.resAt[hy0 * COLS + hx0] - 1);
      this.terrain[hy0 * COLS + hx0] = T.GRASS;
      this.addObject('hoop', hx0, hy0, 0, true, 0.8);
      this.rebuildRooms();
    },

    poop: [],                                            // [x, y, time]: no CR near, someone went outside
    // water near: a poso or balon object, or river / pond water, within cfg.waterReach tiles of the object
    wetOK: function (o) {
      var R = cfg.waterReach, i, q, x, y, cx = o.x + o.w / 2, cy = o.y + o.h / 2;
      if (o.wetT > this.time - 2) return o.wet;
      o.wetT = this.time; o.wet = false;
      for (i = 0; i < this.objs.length && !o.wet; i++) { q = this.objs[i]; if (B.objects[q.type].water && Math.abs(q.x + q.w / 2 - cx) + Math.abs(q.y + q.h / 2 - cy) <= R + 1) o.wet = true; }
      for (y = Math.max(0, Math.floor(cy) - R); y <= Math.min(cfg.rows - 1, Math.floor(cy) + R) && !o.wet; y++)
        for (x = Math.max(0, Math.floor(cx) - R); x <= Math.min(COLS - 1, Math.floor(cx) + R); x++) if (this.terrain[y * COLS + x] === T.WATER) { o.wet = true; break; }
      return o.wet;
    },
    save: function () {
      return {
        budget: this.budget, time: this.time, daySec: cfg.daySec,
        t: Array.from(this.terrain), f: Array.from(this.floor), w: Array.from(this.wall),
        h: Array.from(this.hp, Math.round), d: Array.from(this.desig),
        m: Array.from(this.mat), wn: Array.from(this.win), bp: Array.from(this.bp), bm: Array.from(this.bpMat), bg: Array.from(this.bpG).reduce(function (a, g, j) { if (g) a.push(j, g); return a; }, []), pg: this.planG, bpp: Array.from(this.paid).reduce(function (a, q, j) { if (q) a.push(j); return a; }, []),
        o: this.objs.map(function (o) { return o.type === 'bilaran' && o.load ? [o.type, o.x, o.y, o.rot, o.hp, 0, [o.fam || 0, null, o.load, Math.round(o.dry * 100) / 100]] : o.stock ? [o.type, o.x, o.y, o.rot, o.hp, o.sign || 0, [o.fam || 0, o.stock]] : [o.type, o.x, o.y, o.rot, o.hp, o.sign]; })
          // a carried object is saved as already installed
          .concat(this.moves.filter(function (m) { return m.carried; }).map(function (m) { return [m.type, m.x, m.y, m.rot, m.obj.hp, m.obj.sign]; })),
        mv: this.moves.filter(function (m) { return !m.carried; }).map(function (m) { return [m.obj.x, m.obj.y, m.x, m.y, m.rot]; }),
        map: this.map ? this.map.id : null, st: this.stock, tf: B.Terra.save(), cl: B.Clean.save(), fm: B.Farm.save(), tr: B.Trash.save(), tk: B.Truck.save(), sp: B.Store.save(), pd: B.Peddler.save(), ck: B.Cook.save(), hh: B.House.save(), tu: B.Tut ? B.Tut.save() : null, jb: B.Jobs ? B.Jobs.save() : null, pp: this.poop.map(function (p) { return [p[0], p[1], Math.round(p[2])]; }),
        rg: this.map ? Array.from(this.resGone).reduce(function (a, g, j) { if (g) a.push(j); return a; }, []) : [],
        rr: this.map ? Array.from(this.resReady).reduce(function (a, t, j) { if (t > 0) a.push([j, Math.round(t)]); return a; }, []) : []
      };
    },
    load: function (d) {
      var i, refund = 0, m = null, k;
      if (d.map && B.mapPack) for (i = 0; i < B.mapPack.maps.length; i++) if (B.mapPack.maps[i].id === d.map) m = B.mapPack.maps[i];
      this.setMap(m); // old saves (no map) keep their own terrain and the painted look
      if (m) {
        (d.rg || []).forEach(function (j) { this.resGone[j] = 1; }, this);
        (d.rr || []).forEach(function (a) { this.resReady[a[0]] = a[1]; }, this);
        cfg.startX = m.start[0]; cfg.startY = m.start[1];
      }
      this.poop = (d.pp || []).slice();
      this.stock = {}; for (k in B.startStock) this.stock[k] = d.st && d.st[k] != null ? d.st[k] : B.startStock[k];
      this.terrain.set(d.t); this.floor.set(d.f); this.wall.set(d.w); this.hp.set(d.h); this.desig.set(d.d);
      this.claim.fill(0); this.chopClaim.fill(0); this.block.fill(0); this.objAt.fill(0);
      this.mat.fill(0); this.win.fill(0); this.bp.fill(0); this.bpMat.fill(0);
      if (m) { this.applyMap(); for (i = 0; i < N; i++) if (d.t[i] === T.GRASS && this.resAt[i]) this.clearRes(this.resAt[i] - 1); } // cleared lots stay cleared
      if (d.wn) this.win.set(d.wn);
      if (d.m) { this.mat.set(d.m); this.bp.set(d.bp); this.bpMat.set(d.bm); }
      this.bpG.fill(0); var bg = d.bg || []; for (i = 0; i + 1 < bg.length; i += 2) this.bpG[bg[i]] = bg[i + 1]; this.planG = d.pg || 0;   // old saves: no groups, each plan cancels alone
      this.paid.fill(0); (d.bpp || []).forEach(function (j) { this.paid[j] = 1; }, this);
      this.objs.length = 0; this.byId = {}; this.nextId = 1; this.moves.length = 0; this.rsv.fill(0);
      for (i = 0; i < d.o.length; i++) {
        var so = d.o[i], sd = B.objects[so[0]];
        if (!sd) { refund += 1000; continue; } // the old Counter was removed: give its price back
        // saved turned, but this item now has one facing: stand it up if it fits, else refund it
        if (so[3] && sd.norot && this.objCheck(so[0], so[1], so[2], 0)) { refund += sd.cost; continue; }
        var added = this.addObject(so[0], so[1], so[2], so[3], true, so[4]);
        if (so[5]) added.sign = so[5];
        if (so[6]) { added.fam = so[6][0]; if (so[6][1]) added.stock = so[6][1]; if (so[6][2]) { added.load = so[6][2]; added.dry = so[6][3] || 0; } }   // store stock / grain on a bilaran
      }
      (d.mv || []).forEach(function (a) { var id = this.objAt[a[1] * COLS + a[0]]; if (id) this.orderMove(id, a[2], a[3], a[4]); }, this);
      B.Terra.load(d.tf); B.Clean.load(d.cl); B.Farm.load(d.fm); B.Trash.load(d.tr); B.Truck.load(d.tk); B.Store.load(d.sp); B.Peddler.load(d.pd); B.Cook.load(d.ck); B.House.load(d.hh); if (B.Tut) B.Tut.load(d.tu); if (B.Jobs) B.Jobs.load(d.jb); if (B.Party) B.Party.reset();
      this.budget = d.budget + refund; this.time = d.time / (d.daySec || 60) * cfg.daySec; this.day = 1 + Math.floor(this.time / cfg.daySec);
      this.rebuildRooms();
    },

    tick: function (dt) {
      var was = Math.floor(this.time / (cfg.daySec / 24));
      this.time += dt;
      if (Math.floor(this.time / (cfg.daySec / 24)) !== was) {   // once per game hour
        this.regrowTick(); B.Terra.hour();
        // poop no longer vanishes: villagers scoop it and bury it in a hukay (B.Trash)
      }
      this.day = 1 + Math.floor(this.time / cfg.daySec);
      if (!B.Terra.scanned) B.Terra.scan();
      B.Terra.flow(dt);
      if (!B.Farm.scanned) B.Farm.scan();
      B.Farm.tick(dt);
      B.Trash.tick(dt);
      B.Truck.tick(dt); B.Store.tick(); B.Store.tickTruck(dt); B.Store.daily(); B.Peddler.tick(dt); B.Rice.tick(dt); B.Cook.tick(dt); if (B.Log) B.Log.tick();
      B.Clean.tick(dt);
    }
  };

  B.World = World;
})(window.BRGY);
