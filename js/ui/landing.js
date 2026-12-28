// Landing screen + save slots. Saves live in this browser (IndexedDB 'brgy': meta + data stores), one slot per barangay,
// autosaved every minute and when the tab hides. Export/Import = a .json file (moves saves between browsers, later online).
// Behind the menu a fresh demo barangay runs at 1x, close up, the camera drifting slowly.
(function (B) {
  var cfg = B.cfg, W = B.World, cam = B.cam, camera = B.camera;
  var L = { on: false, cur: null }, el = null, page = 'home', DB = null, dl = null, drift = 0, lastT = 0, autoT = 0;
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return '&#' + c.charCodeAt(0) + ';'; }); }

  // ---- IndexedDB: meta {id, name, mode, map, day, pop, ts}; data {id, d}
  function idb() {
    return DB || (DB = new Promise(function (res, rej) {
      var r = indexedDB.open('brgy', 1);
      r.onupgradeneeded = function () { r.result.createObjectStore('meta', { keyPath: 'id' }); r.result.createObjectStore('data', { keyPath: 'id' }); };
      r.onsuccess = function () { res(r.result); }; r.onerror = function () { rej(r.error); };
    }));
  }
  function run(stores, mode, fn) {
    return idb().then(function (db) {
      return new Promise(function (res, rej) {
        var t = db.transaction(stores, mode), q = fn(t);
        t.oncomplete = function () { res(q && 'result' in q ? q.result : undefined); }; t.onerror = t.onabort = function () { rej(t.error); };
      });
    });
  }
  function localList() { return run(['meta'], 'readonly', function (t) { return t.objectStore('meta').getAll(); }).then(function (a) { return (a || []).sort(function (x, y) { return y.ts - x.ts; }); }); }
  function localGet(id) { return run(['data'], 'readonly', function (t) { return t.objectStore('data').get(id); }).then(function (r) { return r && r.d; }); }
  function localPut(meta, d) { return run(['meta', 'data'], 'readwrite', function (t) { t.objectStore('meta').put(meta); t.objectStore('data').put({ id: meta.id, d: d }); }); }
  function localDel(id) { return run(['meta', 'data'], 'readwrite', function (t) { t.objectStore('meta').delete(id); t.objectStore('data').delete(id); }); }
  // ---- MP2 online saves (functions/api). The browser keeps only the player code; saves live in D1, gzipped.
  // Browser (IndexedDB) saves from before MP2 are uploaded once, then left alone.
  var PK = 'brgy.player', MIG = 'brgy.migrated', ready = null;
  L.code = function () { try { return localStorage.getItem(PK) || ''; } catch (e) { return ''; } };
  function api(path, opt) {
    opt = opt || {}; opt.headers = { 'x-player': L.code(), 'content-type': 'application/json' };
    return fetch('/api/' + path, opt).then(function (r) { return r.json().then(function (j) { if (!r.ok) throw new Error(j.error || ('HTTP ' + r.status)); return j; }); });
  }
  function b64(buf) { var s = '', a = new Uint8Array(buf), i; for (i = 0; i < a.length; i += 0x8000) s += String.fromCharCode.apply(null, a.subarray(i, i + 0x8000)); return btoa(s); }
  function zip(o) { return new Response(new Blob([JSON.stringify(o)]).stream().pipeThrough(new CompressionStream('gzip'))).arrayBuffer().then(b64); }
  function unzip(t) {
    var bin = atob(t), a = new Uint8Array(bin.length), i; for (i = 0; i < bin.length; i++) a[i] = bin.charCodeAt(i);
    return new Response(new Blob([a]).stream().pipeThrough(new DecompressionStream('gzip'))).text().then(JSON.parse);
  }
  function ensure() {
    if (ready) return ready;
    ready = (L.code() ? Promise.resolve() : api('player', { method: 'POST' }).then(function (r) { localStorage.setItem(PK, r.code); }))
      .then(function () {
        if (localStorage.getItem(MIG)) return;
        return localList().catch(function () { return []; }).then(function (a) {
          return a.reduce(function (pr, m) { return pr.then(function () { return localGet(m.id).then(function (d) { if (d) return put(m, d); }); }); }, Promise.resolve());
        }).then(function () { localStorage.setItem(MIG, '1'); });
      });
    ready.catch(function () { ready = null; });
    return ready;
  }
  // safety net: if the save server can't be reached, keep playing on this browser's storage (and say so once)
  var OFF = false;
  function offline() { if (!OFF) { OFF = true; setTimeout(function () { B.notify('Save server unreachable: saving in this browser for now.', null, 'warn', 8); }, 2000); } }
  L.list = function () { if (OFF) return localList(); return ensure().then(function () { return api('saves'); }).catch(function (e) { if (/HTTP 5|fetch|Failed|Server/.test(e.message)) { offline(); return localList(); } throw e; }); };
  function getData(id) { if (OFF) return localGet(id); return ensure().then(function () { return api('save/' + encodeURIComponent(id)); }).then(function (r) { return unzip(r.data); }); }
  function put(meta, d) { if (OFF) return localPut(meta, d); return zip(d).then(function (z) { return api('save/' + encodeURIComponent(meta.id), { method: 'PUT', body: JSON.stringify({ meta: meta, data: z }) }); }).then(function (r) { if (r.visit) meta.visit = r.visit; return r; }); }
  function del(id) { if (OFF) return localDel(id); return api('save/' + encodeURIComponent(id), { method: 'DELETE' }); }
  // player code: shown so it can be kept; pasting another device's code switches to that player's saves
  function codeDialog() {
    ensure().then(function () {
      B.dlg({ title: 'Player code', text: 'Keep it secret: anyone with this code can open your saves. On another device, paste that device\'s code here to switch to its saves.', value: L.code(), select: true, max: 40, ok: 'Use this code' }).then(function (nc) {
        if (!nc || nc.toUpperCase() === L.code()) return;
        var old = L.code(); localStorage.setItem(PK, nc.toUpperCase());
        api('player').then(function () { render(); }, function () { localStorage.setItem(PK, old); say('Code not found', 'No player has that code. Check it and try again.'); });
      });
    }, function () { say('Offline', 'Could not reach the save server. Check the internet connection.'); });
  }
  // visit a friend's barangay by its 6-letter code: view only, nothing is saved
  function visit() {
    B.dlg({ title: 'Visit a friend', text: 'Type their barangay code. They can find it on their Load page.', value: '', ph: 'e.g. KX7P2Q', max: 8, ok: 'Visit' }).then(function (c) { if (!c) return;
    api('visit/' + encodeURIComponent(c.trim().toUpperCase())).then(function (r) {
      return unzip(r.data).then(function (d) {
        L.visit = r.name; play({ id: '', name: r.name, mode: r.mode, visit: true }, d);
        setTimeout(function () { B.notify('Visiting ' + r.name + ' (view only). Nothing you change here is saved. ≡ › Main menu to leave.', null, 'info', undefined, false, true); }, 1500);
      });
    }, function (e) { say('Not found', e.message || 'No barangay with that code.'); }); });
  }
  // in-game dialog (replaces the browser's prompt/confirm/alert): returns a Promise of the typed text, true, or null
  B.dlg = function (o) {
    return new Promise(function (res) {
      var bg = document.createElement('div'); bg.id = 'dlg';
      bg.innerHTML = '<div class="box px dbox"><b>' + esc(o.title || '') + '</b>' + (o.text ? '<p>' + esc(o.text) + '</p>' : '') +
        (o.value != null ? '<input class="dinp" maxlength="' + (o.max || 60) + '" value="' + esc(o.value) + '"' + (o.ph ? ' placeholder="' + esc(o.ph) + '"' : '') + '>' : '') +
        '<div class="dbtn">' + (o.cancel === false ? '' : '<button class="tb dno">' + esc(o.cancel || 'Cancel') + '</button>') + (o.alt ? '<button class="tb dalt">' + esc(o.alt) + '</button>' : '') + '<button class="tb dok">' + esc(o.ok || 'OK') + '</button></div></div>';
      document.body.appendChild(bg);
      var inp = bg.querySelector('.dinp');
      function done(v) { bg.remove(); res(v); }
      bg.querySelector('.dok').onclick = function () { done(inp ? inp.value.trim() || null : true); };
      var al = bg.querySelector('.dalt'); if (al) al.onclick = function () { done('alt'); };
      var no = bg.querySelector('.dno'); if (no) no.onclick = function () { done(null); };
      bg.onkeydown = function (e) { e.stopPropagation(); if (e.key === 'Enter') bg.querySelector('.dok').click(); if (e.key === 'Escape') done(null); };
      setTimeout(function () { (inp || bg.querySelector('.dok')).focus(); if (inp && o.select) inp.select(); }, 30);
    });
  };
  function say(t, x) { return B.dlg({ title: t, text: x, cancel: false }); }
  function newId() { return 's' + Date.now().toString(36) + Math.floor(Math.random() * 1e4).toString(36); }
  function metaNow(m) {
    return { id: m.id, name: m.name, mode: m.mode || 'sandbox', map: W.map ? W.map.name : 'Classic', day: W.day, pop: B.Villagers.list.length, ts: Date.now() };
  }

  // ---- save / load
  L.saved = 0;
  L.saveNow = function (quiet) {
    if (L.on || !L.cur || L.cur.visit) return Promise.resolve();
    var m = metaNow(L.cur); L.cur = m;
    return put(m, B.snapshot()).then(function () { L.saved = Date.now(); if (!quiet) B.notify('Saved: ' + m.name, null, 'good', 2.5, true); },
      function () { B.notify('Could not save online (no internet?). It will try again in a minute.', null, 'warn', 6); });
  };
  function play(meta, d) {
    L.cur = meta; cfg.mode = meta.mode; if (!meta.visit) L.visit = '';
    if (d) B.loadGame(d); else B.newGame(meta.mapId);
    if (!d) delete meta.mapId;
    loading(false, function () { close(); L.saveNow(true); });
  }
  function loadSlot(id) {
    L.list().then(function (a) {
      var m = a.filter(function (q) { return q.id === id; })[0];
      getData(id).then(function (d) { if (m && d) play(m, d); else say('Could not open', 'That save could not be read.'); });
    });
  }

  // ---- export / import (.json)
  function exportSlot(id) {
    Promise.all([L.list(), getData(id)]).then(function (r) {
      var m = r[0].filter(function (q) { return q.id === id; })[0]; if (!m || !r[1]) return;
      var json = JSON.stringify({ brgy: 1, meta: m, data: r[1] }), name = (m.name || 'barangay').replace(/[^\w\- ]+/g, '').trim().replace(/ +/g, '-') + '.json';
      if (dl) { dl.save({ filename: name, data: new Blob([json], { type: 'application/json' }) }).catch(function () {}); return; }
      var a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([json], { type: 'application/json' })); a.download = name;
      document.body.appendChild(a); a.click(); setTimeout(function () { URL.revokeObjectURL(a.href); a.remove(); }, 1000);
    });
  }
  function importFile(f) {
    var r = new FileReader();
    r.onload = function () {
      var o; try { o = JSON.parse(r.result); } catch (e) { o = null; }
      if (!o || !o.brgy || !o.data || !o.data.w || !o.data.w.t) { say('Wrong file', 'That is not a Bahay-Bahayan save file.'); return; }
      var m = Object.assign({}, o.meta || {}, { id: newId(), ts: Date.now() }); m.name = String(m.name || 'Imported barangay').slice(0, 40);
      put(m, o.data).then(function () { page = 'load'; render(); });
    };
    r.readAsText(f);
  }

  // ---- demo world behind the menu
  function demo() {
    var ids = B.mapPack ? B.mapPack.maps.map(function (m) { return m.id; }) : [null];
    B.newGame(ids[Math.floor(Math.random() * ids.length)]);
    if (B.Tut) B.Tut.reset();
    B.clearNotes();
    cam.zoom = cam.tz = 2;
    var v = B.Villagers.list[0];
    if (v) camera.centerOn(v.x, v.y, innerWidth, innerHeight);
    drift = Math.random() * 6.28;
  }
  function tick(now) {
    var dt = Math.min(0.1, (now - (lastT || now)) / 1000); lastT = now;
    if (L.on) {                                       // slow figure-eight drift, eased
      drift += dt * 0.05;
      cam.x += Math.cos(drift) * 9 * dt; cam.y += Math.sin(drift * 2) * 5 * dt;
      camera.clamp(innerWidth, innerHeight);
    } else if ((autoT += dt) > 60) { autoT = 0; L.saveNow(true); }
    requestAnimationFrame(tick);
  }

  // ---- loading screen: waits for fonts, sprites and the map's baked art (cap 40 s), then "Tap to start"
  // (the tap also unlocks sound, so music starts together with the menu)
  var LD = null, TIPS = ['Nagwawalis ng bakuran…', 'Nagsasalang ng kanin…', 'Nagpapatuyo ng palay…', 'Nagkukuwentuhan sa tindahan…', 'Inaayos ang bubong…'];
  function parts() {
    var S = B.Sprites || {}, mapOk = !W.map || (B.MapArt && B.MapArt.ready());
    return [document.fonts ? document.fonts.status === 'loaded' : true, !!S.ready, !!S.villReady, !!S.plantsReady, mapOk, mapOk];
  }
  function loading(first, done) {
    if (!LD) {
      LD = document.createElement('div'); LD.id = 'lload';
      LD.innerHTML = '<h1>BAHAY-BAHAYAN</h1><div id="lbar"><i></i></div><div id="ltip"></div><button class="tb px" id="lgo">Tap to start</button>';
      document.body.appendChild(LD);
    }
    LD.classList.remove('out'); LD.style.display = '';
    var bar = LD.querySelector('#lbar i'), tip = LD.querySelector('#ltip'), go = LD.querySelector('#lgo'), t0 = performance.now(), k = 0;
    LD.querySelector('#lbar').style.display = ''; go.style.display = 'none';
    (function poll() {
      var p = parts(), ok = p.filter(Boolean).length, el = (performance.now() - t0) / 1000;
      bar.style.width = Math.round(ok / p.length * 100) + '%';
      if (el > k * 1.8) tip.textContent = TIPS[(k++) % TIPS.length] + (B.mapErr && B.mapErr.length ? ' (' + B.mapErr[0] + ')' : '');
      if (ok < p.length && el < 40) { setTimeout(poll, 150); return; }
      bar.style.width = '100%';
      if (ok < p.length) tip.textContent = B.mapErr && B.mapErr.length ? 'Map art failed: ' + B.mapErr.join(', ') : 'Some art is still loading. It will appear as it arrives.';
      if (ok < p.length && first) { setTimeout(function () {}, 0); }
      var finish = function () { LD.classList.add('out'); setTimeout(function () { LD.style.display = 'none'; }, 650); done(); };
      if (!first) { setTimeout(finish, 200); return; }
      setTimeout(function () {
        LD.querySelector('#lbar').style.display = 'none'; tip.textContent = ''; go.style.display = 'block';
        go.onclick = function () { if (B.Sound && B.Sound.start) B.Sound.start(); finish(); };
      }, 250);
    })();
  }
  // ---- UI
  var MODES = {
    sandbox: { t: 'Sandbox', s: 'Build and shape freely', inc: ['One barangay fund + materials (wood, bamboo, stone)', 'Lay out houses, rooms, yards and paths', 'Shape land: hukay, kanal, tambak, palayan', 'Villagers live in what you build and show what works', 'Needs: food, rest, fun, hygiene, CR'] },
    brgy: { t: 'Barangay', s: 'Management · coming soon', soon: true, inc: ['Start with one family after the storm', 'Families come home when the sitio flourishes, leave after long unhappiness', 'Family money, stores, supplier truck', 'Kapitan tools: fees, bayanihan, relief', 'Trust (Tiwala) and barangay events'] }
  };
  // pixel icons as tiny grids (one char = one pixel, palette per icon). 's' cells get class "sm" (kubo smoke).
  var PAL = { r: '#8a5a2c', R: '#d9a25a', b: '#ead39a', B: '#b8935a', d: '#5a3a20', p: '#6b4a22', s: '#e9e4da', g: '#3f7a32', G: '#7cc36a',
    o: '#b86a3e', O: '#d98a58', k: '#4a3020', W: '#b07a44', y: '#f0c24a', h: '#2d2a2a', S: '#e8b58c', c: '#d8463e', u: '#2f7fb0',
    m: '#6e5638', M: '#c9b48a', n: '#8a6a3e', e: '#8e2a22', E: '#e0645a', w: '#fff0e0', a: '#9aa3a9', t: '#c98a58', v: '#2f5fb0', x: '#d8372b' };
  var IC = {
    cont: ['.s.....rr...', '..s...rRRr..', '.....rRRRRr.', '....rRRRRRRr', '...rRRRRRRRR', '..rrrrrrrrrr', '...bbbbbbbb.', '...bBbddbBb.', '...bbbddbbb.', '...bBbddbBb.', '....p....p..', '....p....p..'],
    new: ['.....g......', '....gGg.....', '.gg.gG..gg..', 'gGGggG.gGGg.', '.ggGGG.GGg..', '....GGGG....', '.....GG.....', '..oooooooo..', '..oOOOOOOo..', '...oOOOOo...', '...oOOOOo...', '....oooo....'],
    load: ['............', '..kkkkkkkk..', '.kWWWWWWWWk.', '.kWWWWWWWWk.', '.kkkkyykkkk.', '.kWWWyyWWWk.', '.kWWWWWWWWk.', '.kWWWWWWWWk.', '.kkkkkkkkkk.', '..k......k..'],
    join: ['..hh....hh..', '.hhhh..hhhh.', '.SSSS..SSSS.', '.SSSS..SSSS.', '..SS....SS..', '.cccc..uuuu.', 'cccccc.uuuuu', 'cccccc.uuuuu', '.cccc..uuuu.', '.k..k..k..k.'],
    set: ['....mmmm....', '.mm.mMMm.mm.', '.mMmmMMmmMm.', '..mMMMMMMm..', 'mmMMMnnMMMmm', 'mMMMn..nMMMm', 'mMMMn..nMMMm', 'mmMMMnnMMMmm', '..mMMMMMMm..', '.mMmmMMmmMm.', '.mm.mMMm.mm.', '....mmmm....'],
    cred: ['............', '.eee...eee..', 'eEwEe.eEEEe.', 'eEwEEeEEEEe.', 'eEEEEEEEEEe.', '.eEEEEEEEe..', '..eEEEEEe...', '...eEEEe....', '....eEe.....', '.....e......'],
    sandbox: ['..kkkkkk....', '.kaaaaaak...', '.kaaaaaakk..', '..kkakkk....', '....tk......', '....tk......', '....tk......', '....tk......', '....tk......', '....kk......'],
    brgy: ['.p..........', '.pvvvvvvv...', '.pvvvvvvvv..', '.pyxxxxxxxx.', '.pxxxxxxxx..', '.p..........', '.p..........', '.p..........', '.p..........', 'ppp.........']
  };
  function ico(k) {
    var g = IC[k]; if (!g) return '';
    var w = 12, h = g.length, out = '', sm = '';
    g.forEach(function (row, y) { for (var x = 0; x < row.length; x++) { var c = row[x]; if (c === '.') continue;
      var r = '<rect x="' + x + '" y="' + y + '" width="1" height="1" fill="' + PAL[c] + '"/>'; if (c === 's') sm += r; else out += r; } });
    return '<svg class="ic ic-' + k + '" viewBox="0 0 ' + w + ' ' + h + '" shape-rendering="crispEdges" aria-hidden="true"><g class="ib">' + out + '</g>' + (sm ? '<g class="sm">' + sm + '</g>' : '') + '</svg>';
  }
  function when(ts) { var d = new Date(ts); return d.toLocaleDateString(undefined, { month: 'short', day: 'numeric' }) + ' ' + d.toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' }); }
  function btn(act, label, sub, cls, ic) { return '<button class="lb tb' + (cls ? ' ' + cls : '') + (ic ? ' hi' : '') + '" data-a="' + act + '">' + (ic ? ico(ic) : '') + '<span><b>' + label + '</b>' + (sub ? '<small>' + sub + '</small>' : '') + '</span></button>'; }
  function render() {
    if (!el) return;
    var h = '', card = el.querySelector('#lcard');
    if (page === 'home') {
      L.list().then(function (a) {
        var c = a[0];
        card.innerHTML = (c ? btn('cont:' + c.id, 'Continue', esc(c.name) + ' · Day ' + c.day, 'main', 'cont') : '') +
          btn('new', 'New game', 'Sandbox · Barangay soon', c ? '' : 'main', 'new') +
          btn('load', 'Load', a.length ? a.length + ' saved barangay' + (a.length > 1 ? 's' : '') : 'No saves yet', '', 'load') +
          btn('join', 'Visit a friend', 'Look around their barangay · view only', '', 'join') +
          '<div class="lrow">' + btn('set', 'Settings', '', '', 'set') + btn('code', 'Player code', '', '', 'set') + btn('cred', 'Credits', '', '', 'cred') + '</div>';
      }, function () { card.innerHTML = '<p class="mu">Can\'t reach the save server. Check the internet, then try again.</p>' + btn('home', 'Try again', '', 'main', 'cont'); });
      return;
    }
    if (page === 'new') {
      h = '<div class="lh"><button class="tb lback" data-a="home">‹</button><b>New game</b></div><div class="lmodes">' +
        Object.keys(MODES).map(function (k) {
          var M = MODES[k];
          return '<div class="lmode' + (M.soon ? ' soon' : '') + (L.pick === k ? ' on' : '') + '" data-a="' + (M.soon ? 'info:' + k : 'mode:' + k) + '" tabindex="0">' +
            ico(k) + '<b>' + M.t + '</b><small>' + M.s + '</small>' + (M.soon ? '<i>Soon</i>' : '') +
            '<div class="linc"><span>What\'s included</span><ul>' + M.inc.map(function (x) { return '<li>' + x + '</li>'; }).join('') + '</ul></div></div>';
        }).join('') + '</div>';
      if (L.pick === 'sandbox') {
        h += '<label class="lname">Name <input id="lnm" maxlength="40" value="' + esc(L.nm || 'Barangay ' + (1 + Math.floor(Math.random() * 99))) + '"></label><div class="lmaps">' +
          btn('map:*', 'Random', 'surprise me') +
          (B.mapPack ? B.mapPack.maps.map(function (m) { return btn('map:' + m.id, esc(m.name)); }).join('') : '') + '</div>';
      }
    } else if (page === 'load') {
      h = '<div class="lh"><button class="tb lback" data-a="home">‹</button><b>Load</b><button class="tb lsm" data-a="import">Import file</button></div><div class="lslots">…</div>';
      L.list().then(function (a) {
        var s = el.querySelector('.lslots'); if (!s) return;
        s.innerHTML = a.length ? a.map(function (m) {
          return '<div class="lslot"><button class="tb lsl" data-a="slot:' + m.id + '"><b>' + esc(m.name) + '</b><small>' + esc(m.map) + ' · Day ' + m.day + ' · ' + m.pop + ' people · ' + when(m.ts) + (m.visit ? ' · visit code ' + m.visit : '') + '</small></button>' +
            '<button class="tb lsm" data-a="ren:' + m.id + '" title="Rename">✎</button><button class="tb lsm" data-a="exp:' + m.id + '" title="Export to a file">⤓</button><button class="tb lsm" data-a="del:' + m.id + '" title="Delete">✕</button></div>';
        }).join('') : '<p class="mu">No saves yet. Start a new game, or import a save file.</p>';
      });
    }
    card.innerHTML = h;
    var n = el.querySelector('#lnm'); if (n) n.oninput = function () { L.nm = n.value; };
  }
  function act(a, e) {
    var k = a.split(':'), id = k.slice(1).join(':');
    if (k[0] === 'home' || k[0] === 'new' || k[0] === 'load') { page = k[0]; if (k[0] === 'new') L.pick = 'sandbox'; render(); }
    else if (k[0] === 'cont' || k[0] === 'slot') loadSlot(id);
    else if (k[0] === 'mode') { L.pick = id; render(); }
    else if (k[0] === 'info') { var c = e.target.closest('.lmode'); if (c) c.classList.toggle('show'); }
    else if (k[0] === 'map') {
      var nm = (L.nm || (el.querySelector('#lnm') || {}).value || 'Barangay').trim().slice(0, 40) || 'Barangay';
      var ids = B.mapPack ? B.mapPack.maps.map(function (m) { return m.id; }) : [null];
      L.nm = '';
      play({ id: newId(), name: nm, mode: 'sandbox', mapId: id === '*' ? ids[Math.floor(Math.random() * ids.length)] : id }, null);
    }
    else if (k[0] === 'del') { B.dlg({ title: 'Delete this save?', text: 'This cannot be undone.', ok: 'Delete' }).then(function (y) { if (y) del(id).then(render); }); }
    else if (k[0] === 'ren') {
      L.list().then(function (a) {
        var m = a.filter(function (q) { return q.id === id; })[0]; if (!m) return;
        B.dlg({ title: 'Rename', value: m.name, select: true, max: 40, ok: 'Save' }).then(function (nm) { if (!nm) return;
          m.name = nm.slice(0, 40); getData(id).then(function (d) { put(m, d).then(render); });
          if (L.cur && L.cur.id === id) L.cur.name = m.name; });
      });
    }
    else if (k[0] === 'exp') exportSlot(id);
    else if (k[0] === 'import') el.querySelector('#lfile').click();
    else if (k[0] === 'set') B.toggleMenu();
    else if (k[0] === 'cred') B.openCredits();
    else if (k[0] === 'code') codeDialog();
    else if (k[0] === 'join') visit();
  }
  function build() {
    el = document.createElement('div'); el.id = 'landing';
    el.innerHTML = '<div id="lvig"></div><div id="lside"><div id="ltitle"><h1>BAHAY-<br>BAHAYAN</h1><p>Build a home, a barangay, after the storm</p></div>' +
      '<div id="lcard" class="box px"></div><div id="lfoot">Saves stay in this browser · Export to keep a copy</div><div id="lby">Cooked with <a href="https://claude.ai" target="_blank" rel="noopener">Claude</a> by <a href="https://www.instagram.com/b34vi/" target="_blank" rel="noopener">Bea V.</a></div></div><input type="file" id="lfile" accept=".json,application/json" hidden>';
    document.body.appendChild(el);
    el.addEventListener('click', function (e) { var b = e.target.closest('[data-a]'); if (b && !b.classList.contains('off')) { if (B.Sound && B.Sound.start) B.Sound.start(); act(b.getAttribute('data-a'), e); } });
    el.querySelector('#lfile').onchange = function () { var f = this.files[0]; this.value = ''; if (f) importFile(f); };
    addEventListener('keydown', function (e) {                    // the world behind the menu ignores keys
      if (!L.on || e.target.tagName === 'INPUT') return;
      if (e.key === 'Escape' && page !== 'home') { page = 'home'; render(); }
      e.stopPropagation();
    }, true);
  }
  function close() { L.on = false; document.body.classList.remove('landing'); el.style.display = 'none'; }
  L.open = function () {
    var go = function () { L.on = true; page = 'home'; document.body.classList.add('landing'); el.style.display = ''; demo(); render(); };
    go();
  };
  // Main menu from a game: Save and leave / Leave without saving (back to the last autosave) / Cancel
  L.askExit = function () {
    if (!L.cur) { L.open(); return; }
    var bg = document.createElement('div'); bg.id = 'credbg';
    bg.innerHTML = '<div class="box px" id="lask"><h3>Save before leaving?</h3><p class="mu">Last saved ' + (L.saved ? Math.max(0, Math.round((Date.now() - L.saved) / 1000)) + ' s ago' : 'not yet') + '. Autosave runs every minute.</p>' +
      '<div class="lrow"><button class="lb tb main" data-x="s"><b>Save + leave</b></button><button class="lb tb" data-x="n"><b>Don\'t save</b></button><button class="lb tb" data-x="c"><b>Cancel</b></button></div></div>';
    document.body.appendChild(bg);
    bg.onclick = function (e) {
      var b = e.target.closest('[data-x]'), x = b ? b.getAttribute('data-x') : (e.target === bg ? 'c' : null); if (!x) return;
      bg.remove();
      if (x === 's') L.saveNow(true).then(L.open); else if (x === 'n') { L.cur = null; L.open(); }
    };
  };
  L.init = function (bootData) {
    build();
    if (window.claude && window.claude.use) window.claude.use('downloads').then(function (d) { dl = d; }, function () {});
    var first = bootData && bootData.w && bootData.w.t && bootData.w.t.length === cfg.cols * cfg.rows ? B.snapshot() : null;   // the old one-slot save
    L.list().then(function (a) {
      if (first && !a.length) return put({ id: newId(), name: 'My barangay', mode: 'sandbox', map: W.map ? W.map.name : 'Classic', day: W.day, pop: B.Villagers.list.length, ts: Date.now() }, first);
    }).catch(function () {}).then(function () { L.open(); el.style.visibility = 'hidden'; loading(true, function () { el.style.visibility = ''; render(); }); });
    addEventListener('visibilitychange', function () { if (document.hidden) L.saveNow(true); });
    addEventListener('beforeunload', function (e) {   // closing the tab: save, and ask if the last save is old
      if (L.on || !L.cur) return;
      L.saveNow(true);
      if (Date.now() - L.saved > 15000) { e.preventDefault(); e.returnValue = ''; }
    });
    requestAnimationFrame(tick);
  };
  B.Landing = L;
})(window.BRGY);
