// Selection panel (bottom-left): villager stats, single thing details, or multi-select summary with commands.
(function (B) {
  var cfg = B.cfg, W = B.World, V = B.Villagers, COLS = cfg.cols, ND = B.needs, NK = B.needKeys, OB = B.objects;
  var root = document.getElementById('panel'), cur = '', refs = null;

  function el(tag, cls, txt, parent) {
    var e = document.createElement(tag);
    if (cls) e.className = cls;
    if (txt != null) e.textContent = txt;
    if (parent) parent.appendChild(e);
    return e;
  }
  // label : value row (QA: the card was one block of text)
  function kv(e, k, v) { var t = '<span>' + k + '</span><b>' + String(v).replace(/</g, '&lt;') + '</b>'; if (e.innerHTML !== t) e.innerHTML = t; }
  function btn(txt, fn, parent) { var b = el('button', 'pb', txt, parent); b.onclick = fn; return b; }
  function roomText(r) { return r ? (r.indoor ? r.role + ' (indoors) · ' + B.T('clean') + ' ' + Math.round((1 - (r.dirt || 0)) * 100) + '%' + (r.lin ? ' · ' + B.T('linis') + '!' : '') : 'Outdoors') : 'Outdoors'; }

  function build(S) {
    var s = S.sel, total = s.v.length + s.o.length + s.w.length + s.t.length + (s.a ? s.a.length : 0), i, k, row, v;
    root.innerHTML = ''; refs = { bars: {} };
    if (!total) { root.style.display = 'none'; return; }
    root.style.display = 'block';
    if (total === 1 && s.a && s.a.length === 1) {               // a rescued animal's profile
      refs.kind = 'a';
      refs.title = el('div', 'pt', '', root);
      refs.l1 = el('div', 'pa', '', root);
      refs.l2 = el('div', 'pr', '', root);
      refs.l3 = el('div', 'pr', '', root);
      var A0 = B.Animals.byId(s.a[0]);
      if (A0) { var fd = el('div', 'pr', B.Animals.fact(A0.kind) || '', root); fd.style.fontSize = '11px'; fd.style.opacity = '.85'; }
      btn('Follow', function () { var a = B.Animals.byId(s.a[0]); if (a) B.camera.centerOn(a.x, a.y, innerWidth, innerHeight); }, root);
    } else if (total === 1 && s.v.length === 1) {
      refs.kind = 'v';
      refs.title = el('div', 'pt', '', root);
      refs.act = el('div', 'pa', '', root);
      refs.job = el('div', 'pr kv', '', root);
      refs.home = el('div', 'pr kv', '', root);
      refs.hh = el('div', 'pr kv', '', root); refs.hh2 = el('div', 'pr kv', '', root);
      refs.mood = el('div', 'pr kv', '', root);
      var bg = el('div', 'bgrid', '', root);
      for (i = 0; i < NK.length; i++) {
        row = el('div', 'brow', '', bg);
        el('span', '', B.T(NK[i] === 'fun' ? 'fun_n' : NK[i]), row);
        var bar = el('div', 'bar', '', row), cells = [];
        for (k = 0; k < 10; k++) cells.push(el('i', '', '', bar));
        refs.bars[NK[i]] = cells;
      }
      v = V.byId(s.v[0]);
      var fam = v ? B.Family.of(v, V.list) : [];
      if (fam.length) {
        var fr = el('div', 'fam', '', root);
        fam.forEach(function (r) {                                 // family as faces: click one to jump to them
          var f = el('button', 'face tb', '', fr);
          if (B.faceOf) f.appendChild(B.faceOf(r.who, 2));
          el('b', '', r.who.name.split(' ').pop(), f); el('span', '', r.label, f);
          f.title = r.who.name; f.onclick = function () { S.sel.v = [r.who.id]; B.Select.sync(S); };
        });
      }
    } else if (total === 1) {
      refs.kind = 'x';
      refs.title = el('div', 'pt', '', root);
      refs.l1 = el('div', 'pr', '', root);
      refs.l2 = el('div', 'pr', '', root);
      refs.l3 = el('div', 'pr', '', root);
      if (s.t.length && W.paddy[s.t[0]]) {                    // a farm tile: plot or planted tree
        var fi = s.t[0], fx = fi % cfg.cols, fy = (fi / cfg.cols) | 0;
        if (W.paddy[fi] === 3) {
          refs.gbtn = btn('Pick fruit', function () { B.Farm.orderTile(3, fx, fy); }, root);
          btn('Cut down', function () { B.Farm.orderTile(5, fx, fy); }, root);
        } else {
          refs.reap = btn('Harvest', function () { B.Farm.orderTile(3, fx, fy); }, root);
          refs.up = btn('Uproot', function () { B.Farm.orderTile(6, fx, fy); }, root);
          btn('Remove plot', function () { B.Farm.removeRect(fx, fy, fx, fy); }, root);
        }
        if (B.House.own[fi]) refs.bay = btn('Bayanihan', function () { B.Farm.bayan[fi] ^= 1; }, root);
      } else if (s.t.length) {
        var ri = s.t[0], rj0 = W.resAt[ri] - 1, rk0 = rj0 >= 0 ? W.resKind(rj0) : null;
        refs.gbtn = btn('Gather', function () { W.chopTile(ri % cfg.cols, (ri / cfg.cols) | 0, 1); }, root);
        if (rk0 && rk0.keep) btn('Cut down', function () { W.chopTile(ri % cfg.cols, (ri / cfg.cols) | 0, 2); }, root);   // fruit trees: wood instead
      } else {
        if (s.o.length) {
          refs.move = btn('Move (M)', function () { B.startMove(); }, root);
          refs.stop = btn('Cancel move', function () { W.cancelMove(s.o[0]); }, root);
        }
        btn('Demolish', function () { demolish(S); }, root);
      }
    } else {
      refs.kind = 'm';
      el('div', 'pt', total + ' selected', root);
      if (s.v.length) el('div', 'pr', s.v.length + ' villager' + (s.v.length > 1 ? 's' : ''), root);
      if (s.o.length) el('div', 'pr', s.o.length + ' object' + (s.o.length > 1 ? 's' : ''), root);
      if (s.w.length) el('div', 'pr', s.w.length + ' wall/door tile' + (s.w.length > 1 ? 's' : ''), root);
      var farmT = s.t.filter(function (t) { return W.paddy[t]; }), resT = s.t.filter(function (t) { return !W.paddy[t]; });
      if (resT.length) el('div', 'pr', resT.length + ' tree/rock tile' + (resT.length > 1 ? 's' : ''), root);
      if (farmT.length) el('div', 'pr', farmT.length + ' farm tile' + (farmT.length > 1 ? 's' : '') + ' (plots, crops, planted trees)', root);
      row = el('div', 'prow2', '', root);
      if (farmT.some(function (t) { return B.House.own[t]; })) btn('Bayanihan (anyone helps)', function () { farmT.forEach(function (t) { B.Farm.bayan[t] = 1; }); }, row);
      if (resT.length) { btn('Gather all', function () { resT.forEach(function (t) { W.chopTile(t % cfg.cols, (t / cfg.cols) | 0); }); }, row); btn('Cut down all', function () { resT.forEach(function (t) { W.chopTile(t % cfg.cols, (t / cfg.cols) | 0, 2); }); }, row); }
      if (farmT.length) {
        btn('Harvest ripe', function () { farmT.forEach(function (t) { B.Farm.orderTile(3, t % cfg.cols, (t / cfg.cols) | 0); }); }, row);
        btn('Uproot unripe', function () { farmT.forEach(function (t) { B.Farm.orderTile(6, t % cfg.cols, (t / cfg.cols) | 0); }); }, row);
        btn('Cut planted trees', function () { farmT.forEach(function (t) { if (W.paddy[t] === 3) B.Farm.orderTile(5, t % cfg.cols, (t / cfg.cols) | 0); }); }, row);
        btn('Remove plots', function () { farmT.forEach(function (t) { if (W.paddy[t] !== 3) B.Farm.removeRect(t % cfg.cols, (t / cfg.cols) | 0, t % cfg.cols, (t / cfg.cols) | 0); }); }, row);
      }
      if (s.o.length || s.w.length) btn('Demolish', function () { demolish(S); }, row);
      if (s.v.length) {
        row = el('div', 'prow2', '', root);
        s.v.forEach(function (id) {
          var v = V.byId(id);
          if (v) btn(v.name, function () { S.sel.v = [id]; S.sel.o = []; S.sel.w = []; S.sel.t = []; B.Select.sync(S); }, row);
        });
      }
    }
  }

  function demolish(S) {
    var s = S.sel;
    s.o.slice().forEach(function (id) { W.removeObject(id); });
    s.w.slice().forEach(function (i) { if (W.wall[i]) W.removeWall(i); });
    s.o.length = 0; s.w.length = 0;
    B.Select.sync(S);
  }

  function pct(x) { return Math.round(x * 100); }

  function dynamic(S) {
    var s = S.sel, v, i, k, o, r, t;
    if (refs.kind === 'a') {
      var a = B.Animals.byId(s.a[0]); if (!a) return;
      var KN = { pig: 'Pig', chicken: 'Chicken', kalabaw: 'Kalabaw', goat: 'Goat', duck: 'Itik (duck)' };
      refs.title.textContent = a.name + ' · rescued ' + (KN[a.kind] || a.kind).toLowerCase();
      refs.l1.textContent = a.follow ? 'Tagging along with ' + ((V.byId(a.follow) || {}).name || 'a kid') : a.st === 'go' ? 'Walking' : a.pose === 'lie' ? 'Resting' : a.pose === 'mud' ? 'Cooling off in the mud' : a.pose === 'swim' ? 'Paddling' : a.pose === 'eat' ? 'Eating' : a.pose === 'dust' ? 'Dust bathing' : 'Looking around';
      refs.l2.textContent = 'With us since day ' + (a.born || 1) + ' · free to roam, nobody owns them';
      refs.l3.textContent = '';
      return;
    }
    if (refs.kind === 'v') {
      v = V.byId(s.v[0]); if (!v) return;
      refs.title.textContent = v.name;
      refs.act.textContent = V.label(v);
      o = W.byId[v.job];
      kv(refs.job, 'Job', o ? (OB[o.type].jobLabel ? 'Tends ' + OB[o.type].jobLabel : 'Shopkeeper, ' + OB[o.type].name.toLowerCase()) : 'Odd jobs');
      o = W.byId[v.home];
      kv(refs.home, 'Sleeps', o ? 'Own bed' : 'On the ground');
      var hh = B.House.byId(v.fam);
      if (hh) { kv(refs.hh, 'Family', hh.name + (cfg.oneFund ? '' : ' · ₱' + Math.floor(hh.money))); kv(refs.hh2, 'Food', B.Cook.servings(v.fam) + ' cooked · bigas ' + (hh.pantry.bigas || 0) + ' · gulay ' + (hh.pantry.gulay || 0)); } else { refs.hh.textContent = ''; refs.hh2.textContent = ''; }
      var ML = { meal: 'Ate well', nokanin: 'Walang kanin', gutom: 'Gutom', family: 'Ate with family', shared: 'Neighbours shared food', ubos: 'Store sold out', walangpera: 'No money to buy', buwis: 'Barangay tax', walangsahod: 'Unpaid public work', relief: 'Got relief bigas', kapos: 'Kapos (short on gastos)', bago: 'New from the barangay' }, mls = [];
      if (v.ml) for (var mk in v.ml) mls.push((v.ml[mk][0] > 0 ? '+' : '') + Math.round(v.ml[mk][0] * 100) + ' ' + (ML[mk] || mk));
      var WHY = { hunger: 'hungry', rest: 'tired', fun: 'bored', hygiene: 'dirty' };   // why the mood is low: the needs themselves
      for (var wk in WHY) if (v.n[wk] < B.cfg.critical) mls.push(WHY[wk] + (wk === 'fun' && v.miss ? ' (nothing to do)' : ''));
      if (v.sick > 0) mls.push('sick');
      kv(refs.mood, B.T('mood'), pct(v.mood) + '%' + (mls.length ? ' · ' + mls.join(', ') : ''));
      var COL = { hunger: '#d9a23a', rest: '#5f93c4', fun: '#c9604e' };
      for (i = 0; i < NK.length; i++) {
        k = NK[i];
        var n = Math.round(v.n[k] * 10), cs = refs.bars[k], j, col = v.n[k] < 0.2 ? '#b8392d' : COL[k] || '#2f7a52';
        for (j = 0; j < 10; j++) cs[j].style.background = j < n ? col : '';
      }
    } else if (refs.kind === 'x') {
      if (s.o.length) {
        o = W.byId[s.o[0]]; if (!o) return;
        r = W.rooms[o.room];
        refs.title.textContent = OB[o.type].name;
        refs.l1.textContent = 'Condition ' + pct(o.hp) + '% · ' + roomText(r);
        t = OB[o.type].provides ? 'Restores ' + Object.keys(OB[o.type].provides).map(function (n) { return ND[n].label.toLowerCase(); }).join(', ') : (OB[o.type].job ? 'Job station' : 'Decor');
        if (o.type === 'basurahan') t = 'Trash ' + (o.fill || 0) + '/' + cfg.trash.binCap + (o.fill >= cfg.trash.burnAt ? ' · needs a sigaan burn' : '');
        if (o.type === 'sigaan') t = o.burning ? 'Burning: smoke bothers people nearby' : 'Burns full basurahan';
        if (B.Store.is(o) && o.stock) t = 'Stock: ' + Object.keys(B.goods).map(function (k) { return B.goods[k].short + ' ' + (o.stock[k] || 0); }).join(' · ');
        if (o.type === 'bed') t += o.owner ? ' · owned by ' + (V.byId(o.owner) || { name: '?' }).name : ' · unassigned';
        refs.l2.textContent = t;
        var ofam = B.Store.is(o) && o.fam ? o.fam : B.House.own[o.y * COLS + o.x], oh = B.House.byId(ofam);
        refs.l3.textContent = B.House.list.length ? 'Owner: ' + B.House.name(ofam) + (oh ? ' · ₱' + Math.floor(oh.money) : '') + (B.Store.is(o) ? (o.workers ? ' · open' : ' · closed (no keeper)') : '') : '';
        refs.move.style.display = W.moveOf(o.id) ? 'none' : '';
        refs.stop.style.display = W.moveOf(o.id) ? '' : 'none';
      } else if (s.w.length) {
        i = s.w[0];
        refs.title.textContent = W.wall[i] === W.DOOR ? 'Door' : W.win[i] ? 'Window' : 'Wall';
        refs.l1.textContent = 'Condition ' + Math.round(W.hp[i]) + '%';
        refs.l2.textContent = B.House.list.length ? 'Owner: ' + B.House.name(B.House.own[i]) : '';
      } else if (s.t.length && W.paddy[s.t[0]]) {
        var FM = B.Farm, pi = s.t[0], cn = B.crops[FM.cropName(pi)], c = FM.crop[pi];
        if (W.paddy[pi] === 3) {
          refs.title.textContent = cn.name + ' tree (planted)';
          refs.l1.textContent = FM.order[pi] === 5 ? 'Marked: cut down' : FM.g[pi] >= 1 ? (FM.dry[pi] <= W.time ? 'Fruit ready' : 'Fruit growing back') : 'Growing ' + Math.round(FM.g[pi] * 100) + '%';
          refs.l2.textContent = 'Cut down: ' + Math.round(cn.wood * (FM.g[pi] >= 1 ? 1 : FM.g[pi] >= 0.45 ? 0.35 : 0)) + ' wood';
        } else {
          refs.title.textContent = W.paddy[pi] === 2 ? 'Kama bed' : 'Palayan';
          refs.l1.textContent = c === 1 ? cn.name + ' ' + (FM.g[pi] >= 1 ? 'ripe' : Math.round(FM.g[pi] * 100) + '%') : c === 2 ? 'Harvested' : c === 3 ? 'Dead ' + cn.name.toLowerCase() : 'Empty';
          refs.l2.textContent = (FM.wl[pi] >= cfg.farm.wetMin ? 'Has water' : 'Dry: needs water') + ' · replants ' + cn.name;
          if (refs.reap) refs.reap.style.display = FM.can(3, pi % cfg.cols, (pi / cfg.cols) | 0) ? '' : 'none';
          if (refs.up) refs.up.style.display = FM.can(6, pi % cfg.cols, (pi / cfg.cols) | 0) ? '' : 'none';
          if (FM.order[pi] === 6) refs.l1.textContent += ' · marked: uproot';
        }
        refs.l3.textContent = B.House.list.length ? 'Owner: ' + B.House.name(B.House.own[pi]) : '';
        if (refs.bay) refs.bay.textContent = FM.bayan[pi] ? 'Bayanihan: on (anyone helps)' : 'Bayanihan: off (family only)';
      } else if (s.t.length) {
        var rj = W.resAt[s.t[0]] - 1, rk = rj >= 0 ? W.resKind(rj) : null, jb = rk ? B.resJob[rk.job] : ['Chop', 'Chopping'];
        refs.title.textContent = rk ? rk.name : 'Jungle tree';
        refs.l1.textContent = W.desig[s.t[0]] === 2 ? 'Marked: cut down' : W.desig[s.t[0]] ? 'Marked: ' + jb[0].toLowerCase() : rk ? jb[0] + ' for ' + W.matText(rk.give) + (rk.keep ? ' (stays, fruits again). Cut down: ' + W.matText(rk.cut || {}) : ' (clears the land)') : 'Chop to clear land (₱' + cfg.lumberValue + ').';
        refs.l2.textContent = rk && !W.ripe(rj) ? 'Fruit growing back' : '';
        if (refs.gbtn) refs.gbtn.textContent = jb[0];
      }
    }
  }

  function update(S) {
    B.Select.prune(S);
    var s = S.sel, key = s.v.join(',') + '|' + s.o.join(',') + '|' + s.w.join(',') + '|' + s.t.join(',') + '|' + (s.a || []).join(',');
    if (key !== cur) { cur = key; build(S); }
    if (refs) dynamic(S);
  }

  B.Panel = { update: update, reset: function () { cur = '#'; } };
})(window.BRGY);
