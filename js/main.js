(function (B) {
  var cfg = B.cfg, W = B.World, cam = B.cam, camera = B.camera, TS = cfg.tile, COLS = cfg.cols, ROWS = cfg.rows;
  var cv = document.getElementById('c'), ctx = cv.getContext('2d');
  var elClock = document.getElementById('clockt'), elRes = document.getElementById('res'), elInfo = document.getElementById('info'), elMsg = document.getElementById('msg'), elFps = document.getElementById('fps');
  var elMenu = document.getElementById('menu'), T = B.T;
  // notifications stack below the menu while it is open (QA: they used to cover it)
  function toggleMenu() { elMenu.style.display = elMenu.style.display === 'block' ? 'none' : 'block'; if (elMenu.style.display === 'block' && logOn) { logOn = false; logRender(); document.getElementById('logbtn').classList.remove('on'); } stackUnder(); }
  function stackUnder() {
    var st = document.getElementById('stack'); if (!st) return;
    var open = elMenu.style.display === 'block';     // stack beside the menu, left of it, so nothing is covered
    st.style.right = open ? (innerWidth - elMenu.getBoundingClientRect().left + 8) + 'px' : '';
    st.style.width = open ? 'min(420px,' + Math.max(240, elMenu.getBoundingClientRect().left - 24) + 'px)' : '';
  }
  document.getElementById('menubtn').onclick = toggleMenu;
  var TOUCH = matchMedia('(pointer: coarse)').matches || navigator.maxTouchPoints > 1;
  if (TOUCH) { document.body.classList.add('touch'); cfg.zoomMax = Math.min(cfg.zoomMax, cfg.zoomMaxTouch); }
  var bar = document.getElementById('bar'), spd = document.getElementById('speed');
  var vw = 0, vh = 0, dpr = 1;
  var S = {
    speed: 1, anim: 0, alive: true, rot: 0, moveId: 0, tool: 'select', objType: 'bed', tx: -1, ty: -1, hx: -1, hy: -1, alpha: 0, keys: {},
    msg: '', msgT: 0, fps: 0, drag: null, sel: { v: [], o: [], w: [], t: [], a: [] }
  };
  var ex = 0, ey = 0;

  // graphics: 'fast' = 1 canvas px per CSS px (pixel art loses nothing), 'sharp' = device ratio (max 2), 'auto' = fast, and
  // 0.75 while fps stays under cfg.gfx.autoBelow. Fill rate (pixels drawn) is the main cost, so this scales with every asset.
  try { cfg.playtest = localStorage.getItem('brgy.playtest') === '1'; } catch (e) {}   // dev toggle, used by the next new game
  var GFX = 'fast', autoLow = false, autoT = 0; try { GFX = localStorage.getItem('brgy.gfx') || 'fast'; } catch (e) {}
  function gfxScale() { return GFX === 'sharp' ? Math.min(window.devicePixelRatio || 1, 2) : GFX === 'auto' && autoLow ? 0.75 : 1; }
  B.setGfx = function (g) { GFX = g; autoLow = false; try { localStorage.setItem('brgy.gfx', g); } catch (e) {} resize(); };
  B.gfxTick = function (dt, fps) {
    if (GFX !== 'auto') return;
    autoT = (fps < cfg.gfx.autoBelow) !== autoLow ? autoT + dt : 0;
    if (autoT > cfg.gfx.autoHold) { autoLow = !autoLow; autoT = 0; resize(); }
  };
  function resize() {
    dpr = gfxScale(); cv.style.imageRendering = dpr < 1.5 ? 'pixelated' : '';
    vw = window.innerWidth; vh = window.innerHeight;
    cv.width = Math.round(vw * dpr); cv.height = Math.round(vh * dpr);
    camera.clamp(vw, vh);
  }
  // NEW tags: anything the player hasn't tried yet (per browser; cleared on first click)
  var USED = {}; try { USED = JSON.parse(localStorage.getItem('brgy.used') || '{}'); } catch (e) { USED = {}; }
  function newTag(c, key) { if (!USED[key]) mk('span', 'new', 'NEW', c); }
  function used(key, c) {
    if (USED[key]) return; USED[key] = 1; try { localStorage.setItem('brgy.used', JSON.stringify(USED)); } catch (e) {}
    var n = c && c.querySelector('.new'); if (n) n.remove();
  }
  function jump(atv) {
    var at = atv && (typeof atv === 'function' ? atv() : atv); if (!at) return;
    camera.centerOn(at.x, at.y, vw, vh); if (cam.zoom < 1.2) cam.tz = 1.6;
    if (at.v) { S.sel.v = [at.v]; S.sel.o = []; S.sel.w = []; S.sel.t = []; S.sel.a = []; B.Select.sync(S); }
    if (at.a) { S.sel.v = []; S.sel.o = []; S.sel.w = []; S.sel.t = []; S.sel.a = [at.a]; B.Select.sync(S); }
  };
  // announcements: stacked cards (newest on top, max 3), coloured by kind, fade out; click jumps to the place, ✕ closes.
  // kind: 'warn' (problems), 'good' (done / ready), 'info'. Guessed from the words when not given.
  var TOASTS = [], KIND = { warn: ['#c0392b', '!'], good: ['#3f8a46', '✓'], info: ['#3f6f9e', 'i'] };
  function guessKind(m) {
    if (/sick|died|dead|dry|drying|no |not enough|cut off|careful|piling|went outside|waiting|need|heads up|can't|cannot/i.test(m)) return 'warn';
    if (/ripe|collected|emptied|ready|done|arrived|built|harvest|took the trash|went swimming/i.test(m)) return 'good';
    return 'info';
  }
  function toast(m) { B.notify(m, null, 'info', 2.5, true); }
  // notify(m, at, kind, sec, quiet, keep): at = {x, y} tile position or a getter returning one.
  // Important cards (problems, or keep) stay until ✕. Passing ones fade by themselves; longer text stays longer.
  var elMore = document.createElement('div'); elMore.id = 'more'; var SHOW = 3;
  var NLOG = [], logEl = null, logOn = false;
  function logRender() {
    if (!logEl) return; logEl.style.display = logOn ? 'block' : 'none'; if (!logOn) return;
    logEl.innerHTML = '<h4>Notifications</h4>' + (NLOG.length ? NLOG.slice().reverse().map(function (n) { return '<div class="hr"><span>' + n.m + '</span><b>' + n.w + '</b></div>'; }).join('') : '<p class="mu">Nothing yet.</p>');
  }
  (function () {
    var b = document.createElement('button'); b.id = 'logbtn'; b.className = 'box px'; b.setAttribute('aria-label', 'Notification log'); b.textContent = '☰ Log';
    var mb = document.getElementById('menubtn'); mb.parentNode.insertBefore(b, mb);
    logEl = document.createElement('div'); logEl.id = 'nlog'; logEl.className = 'box px'; document.body.appendChild(logEl);
    b.onclick = function () { logOn = !logOn; b.classList.toggle('on', logOn); if (logOn && elMenu.style.display === 'block') toggleMenu(); logRender(); };
  })();
  B.notify = function (m, at, kind, sec, quiet, keep) {
    NLOG.push({ m: String(m).replace(/</g, '&lt;'), w: 'Day ' + W.day + ' ' + (function () { var h = (W.time % cfg.daySec) / cfg.daySec * 24, m = Math.floor(h % 1 * 60); return Math.floor(h) + ':' + (m < 10 ? '0' : '') + m; })() }); if (NLOG.length > 120) NLOG.shift(); if (logOn) logRender();
    if (!m) return;
    var k = kind || guessKind(m), dup = TOASTS.filter(function (t) { return t.m === m; })[0];
    var sticky = keep || k === 'warn' && sec === undefined, life = Math.max(sec || 0, at ? 9 : 6, 3 + m.length / 14);
    if (quiet && !sticky && sec && sec < 4) life = Math.max(3.5, m.length / 16);   // tool feedback: short
    if (dup) { dup.t = life; dup.el.classList.remove('out'); return; }
    var el = document.createElement('div'), c = KIND[k];
    el.className = 'toast box px t-' + k; el.style.borderLeftColor = c[0];
    el.innerHTML = '<span class="ti" style="background:' + c[0] + '">' + c[1] + '</span><span class="tm"></span>' + (at ? '<span class="tgo">' + (at.label || 'Show ›') + '</span>' : '') + '<span class="tx">✕</span>';
    var tm = el.querySelector('.tm');   // one line block per sentence; keep "(…)" and "₱ 5" together
    m.replace(/\([^)]*\)/g, function (p) { return p.length > 14 ? p : p.replace(/ /g, '\u00a0'); }).split(/([.!?]) (?=[A-Z])/).reduce(function (a, p, i) { if (i % 2) a[a.length - 1] += p; else a.push(p); return a; }, []).forEach(function (line) { mk('span', null, line.replace(/ (\S+)$/, '\u00a0$1'), tm); });   // no one-word last line
    var t = { m: m, el: el, t: life, at: at, sticky: sticky };
    el.onclick = function (e) { if (e.target.className === 'tx') { drop(t); return; } if (at) { jump(at); if (!t.sticky) drop(t); } };
    elMsg.parentNode.insertBefore(el, elMsg.parentNode.firstChild); TOASTS.unshift(t);
    layout();
    if (!quiet) B.Sound.ui('sfx-notify-gong');
  };
  // at most SHOW cards on screen: old passing ones go first; important ones wait behind "+N more"
  function layout() {
    var i, hid = 0;
    for (i = TOASTS.length - 1; i >= 0 && TOASTS.length > SHOW; i--) if (!TOASTS[i].sticky) drop(TOASTS[i], true);
    for (i = 0; i < TOASTS.length; i++) { TOASTS[i].el.style.display = i < SHOW ? '' : 'none'; if (i >= SHOW) hid++; }
    elMore.textContent = hid ? '+' + hid + ' more (close one to see)' : '';
    if (hid) elMsg.parentNode.insertBefore(elMore, elMsg); else elMore.remove();
  }
  function drop(t, inLayout) { var i = TOASTS.indexOf(t); if (i < 0) return; TOASTS.splice(i, 1); t.el.classList.add('out'); setTimeout(function () { t.el.remove(); }, 250); if (!inLayout) layout(); }
  B.unnotify = function (m) { TOASTS.filter(function (t) { return t.m === m; }).forEach(function (t) { drop(t); }); };
  B.clearNotes = function () { TOASTS.slice().forEach(function (t) { drop(t); }); NLOG.length = 0; logRender(); };
  function toastTick(dt) { for (var i = TOASTS.length - 1; i >= 0; i--) { var t = TOASTS[i]; if (!t.sticky && (t.t -= dt) < 0) drop(t); } }

  // ---- HUD: bottom bar (Select | Build | Orders | People | Barangay) + one drawer per mode
  var MODES = [['select', 'Q'], ['build', 'B'], ['orders', 'O'], ['people', 'P'], ['barangay', 'I']];
  var DRAW = { build: document.getElementById('dbuild'), orders: document.getElementById('dorders'), people: document.getElementById('dpeople'), barangay: document.getElementById('dbrgy'), find: document.getElementById('dfind') };
  // Build = things villagers construct or reshape; Orders = instructions on what already exists
  var STRUCT = [['room', 'Z'], ['wall', 'E'], ['floor', 'F'], ['door', 'G'], ['window', 'T'], ['bridge', 'Y'], ['stones', 'L']];
  var EARTH = [['dig', 'K'], ['canal', 'J'], ['fillt', 'U'], ['till', ''], ['bed', '']];
  var TABS = [['structure', null], ['earth', 'EARTH'], ['home', ['bed', 'table', 'chair', 'stove', 'shelf', 'kitchen']], ['shops', ['store', 'karinderya']], ['fun', ['karaoke', 'hoop', 'duyan', 'sampayan']],
    ['lights', ['gasera', 'lantern', 'polea', 'poleb', 'polec']], ['yard', ['fence', 'gate']],
    ['sanctuary', ['putikan', 'dustbath', 'kainan', 'dapuan', 'silungan', 'laruan', 'firstaid']],
    ['farm', ['bilaran', 'hampasan', 'lusong']],
    ['hygiene', ['poso', 'balon', 'balde', 'inodoro', 'kubeta', 'labahan', 'drum', 'tapayan', 'basurahan', 'sigaan']]];
  var TOOLKEY = { q: 'select', e: 'wall', z: 'room', f: 'floor', g: 'door', t: 'window', c: 'chop', x: 'demolish', k: 'dig', j: 'canal', u: 'fillt', y: 'bridge', l: 'stones' };
  var BUILDT = { room: 1, wall: 1, floor: 1, door: 1, window: 1, obj: 1, bridge: 1, stones: 1, dig: 1, canal: 1, fillt: 1, till: 1, bed: 1 }, ORDERT = { plant: 1, reap: 1, linis: 1, chop: 1, demolish: 1, move: 1, cancel: 1 };
  var PIC = { room: 0, wall: 1, floor: 2, door: 3, window: 4, bridge: 5, stones: 6, dig: 7, canal: 8, fillt: 9, till: 10, bed: 11 };   // art/icons.png (tools/card_icons.py), 24 px cells
  var ICON = { room: '▣', wall: '▬', floor: '▦', door: '▯', window: '▤', bridge: '═', stones: '∘', dig: '▾', canal: '≈', fillt: '▣', till: '▥', bed: '▤' };
  var modeBtns = {}, cards = {}, tab = 'structure', mode = 'select';
  var FIMG = new Image(), YIMG = new Image(), VIMG = new Image(), HIMG = new Image();
  HIMG.src = 'art/hygiene.png'; var CLIMG = new Image(); CLIMG.src = 'art/clean.png'; var RCIMG = new Image(); RCIMG.src = 'art/rice.png';
  FIMG.src = 'art/furniture.png'; YIMG.src = 'art/yard.png'; VIMG.src = 'art/villagers.png';
  function icon(path, c) { return '<svg width="14" height="14" viewBox="0 0 8 8" shape-rendering="crispEdges" aria-hidden="true">' + path + '</svg>'; }
  var ICO = {
    money: icon('<path fill="#e0a92e" d="M2 0h4v1h1v1h1v4H7v1H6v1H2V7H1V6H0V2h1V1h1z"/><path fill="#fff1a8" d="M3 2h2v1H4v1h1v1H4v1H3z"/>'),
    pop: icon('<path fill="#c9875a" d="M3 0h2v3H3z"/><path fill="#d8574a" d="M2 4h4v4H2z"/>'),
    animals: icon('<path fill="#e9a3a8" d="M1 3h6v3H1z"/><path fill="#c9787e" d="M6 2h2v2H6zM1 6h1v2H1zM5 6h1v2H5z"/>'),
    wood: icon('<path fill="#8a5a2e" d="M0 2h6v4H0z"/><path fill="#d9b27a" d="M6 2h2v4H6z"/>'),
    stone: icon('<path fill="#8f8f88" d="M2 2h4v1h1v4H1V3h1z"/><path fill="#c9c9c0" d="M2 3h2v1H2z"/>'),
    bamboo: icon('<path fill="#6f9f3a" d="M1 0h2v8H1zM5 1h2v7H5z"/><path fill="#4f7a2a" d="M1 3h2v1H1zM5 5h2v1H5z"/>'),
    food: icon('<path fill="#fbf6e6" d="M2 1h4v2H2z"/><path fill="#4f80b4" d="M0 3h8v2H7v1H6v1H2V6H1V5H0z"/>'),
    soil: icon('<path fill="#8a6a44" d="M1 4h6v3H1z"/><path fill="#b8925e" d="M2 3h4v1H2z"/><path fill="#5a4430" d="M1 6h6v1H1z"/>'),
    gulay: icon('<path fill="#4f6840" d="M2 3h4v4H2z"/><path fill="#8e9656" d="M3 1h2v3H3z"/><path fill="#c8382a" d="M6 2h1v2H6z"/>'),
    palay: icon('<path fill="#c9a94e" d="M2 1h4v1h1v5H1V2h1z"/><path fill="#e8d27a" d="M3 2h2v2H3z"/><path fill="#8a6e3a" d="M2 3h4v1H2z"/>'),
    tuyo: icon('<path fill="#d8c676" d="M1 3h6v4H1z"/><path fill="#b09a4a" d="M2 2h4v1H2zM1 6h6v1H1z"/>'),
    bigas: icon('<path fill="#ece8dc" d="M2 1h4v1h1v5H1V2h1z"/><path fill="#3f6f9e" d="M1 4h6v1H1z"/><path fill="#c8423a" d="M3 3h2v1H3z"/>'),
    morale: icon('<path fill="#d8463e" d="M1 1h2v1h2V1h2v1h1v2H7v1H6v1H5v1H3V6H2V5H1V4H0V2h1z"/>')
  };
  // a pixel thumbnail of an object from the game atlases (first facing)
  function thumb(type) {
    var fu = B.furn && B.furn[type], c = document.createElement('canvas'), f, img, x, y, w, h, k;
    if (fu && fu.stall) return stallThumb(fu.stall[0].f, c);
    if (!fu || !fu.f) return null;
    f = fu.f[0];
    if (fu.yard) { img = fu.src === 'h' ? HIMG : fu.src === 'c' ? CLIMG : fu.src === 'r' ? RCIMG : YIMG; x = f[0]; y = f[1]; w = f[2]; h = f[3]; } else { img = FIMG; x = f[0]; y = 0; w = f[1]; h = f[2]; }
    k = Math.max(1, Math.min(2, Math.floor(Math.min(64 / w, 40 / h))));
    if (w * k > 70 || h * k > 40) k = Math.min(70 / w, 40 / h);
    c.width = Math.round(w * k); c.height = Math.round(h * k);
    function paint() { var g = c.getContext('2d'); g.imageSmoothingEnabled = false; g.clearRect(0, 0, c.width, c.height); g.drawImage(img, x, y, w, h, 0, 0, c.width, c.height); }
    if (img.complete && img.naturalWidth) paint(); else img.addEventListener('load', paint);
    return c;
  }
  // layered stalls (karinderya): stack the layers of the first facing, each [atlas x, w, h, dy, dx]
  function stallThumb(L, c) {
    var x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9, k, i, l;
    for (i = 0; i < L.length; i++) if (L[i]) { l = L[i]; x0 = Math.min(x0, l[4]); y0 = Math.min(y0, l[3]); x1 = Math.max(x1, l[4] + l[1]); y1 = Math.max(y1, l[3] + l[2]); }
    k = Math.min(2, 70 / (x1 - x0), 40 / (y1 - y0));
    c.width = Math.round((x1 - x0) * k); c.height = Math.round((y1 - y0) * k);
    function paint() {
      var g = c.getContext('2d'); g.imageSmoothingEnabled = false; g.clearRect(0, 0, c.width, c.height);
      for (i = 0; i < L.length; i++) if (L[i]) { l = L[i]; g.drawImage(FIMG, l[0], 0, l[1], l[2], (l[4] - x0) * k, (l[3] - y0) * k, l[1] * k, l[2] * k); }
    }
    if (FIMG.complete && FIMG.naturalWidth) paint(); else FIMG.addEventListener('load', paint);
    return c;
  }
  // a villager's face and shoulders from the sprite sheet
  function face(v, k) {
    var m = (B.vsprite[v.name] || [0, 0]), c = document.createElement('canvas'), y0 = m[1] ? 6 : 1;
    k = k || 2; c.width = 18 * k; c.height = 15 * k;
    function paint() { var g = c.getContext('2d'); g.imageSmoothingEnabled = false; g.drawImage(VIMG, 8 * 20 + 1, m[0] * 3 * 29 + y0, 18, 15, 0, 0, c.width, c.height); }
    if (VIMG.complete && VIMG.naturalWidth) paint(); else VIMG.addEventListener('load', paint);
    return c;
  }
  B.faceOf = face;
  function mk(tag, cls, html, parent) { var e = document.createElement(tag); if (cls) e.className = cls; if (html != null) e.innerHTML = html; if (parent) parent.appendChild(e); return e; }

  function buildBar() {
    bar.innerHTML = '';
    MODES.forEach(function (m) {
      var b = mk('button', 'tb', T(m[0]) + '<kbd>' + m[1] + '</kbd>', bar);
      b.onclick = function () { setMode(mode === m[0] && m[0] !== 'select' ? 'select' : m[0]); };
      modeBtns[m[0]] = b;
    });
    var fb = document.getElementById('findbtn') || mk('button', 'box px', '🔍<span>' + T('find') + '</span>', document.body);   // QA: Find is a corner tool, not a menu tab
    fb.id = 'findbtn'; fb.title = 'Find materials on the map';
    fb.onclick = function () { setMode(mode === 'find' ? 'select' : 'find'); };
    modeBtns.find = fb;
  }
  // touch action strip: the keyboard-only actions (R, N, M, Esc) as buttons; shown only on touch screens
  var ACT = null, actKey = '';
  function actTick() {
    if (!TOUCH) return;
    if (!ACT) { ACT = mk('div', 'box px', null, document.body); ACT.id = 'act'; }
    var placing = S.tool !== 'select', one = S.sel.o.length === 1 && !!W.byId[S.sel.o[0]], any = S.sel.v.length + S.sel.o.length + S.sel.w.length + S.sel.t.length + (S.sel.a ? S.sel.a.length : 0) > 0;
    var k = (placing ? 'p' + S.tool : '') + (one ? 'o' : '') + (any ? 'a' : '') + W.buildMat + mode;
    if (k === actKey) return; actKey = k;
    ACT.innerHTML = '';
    function btn(label, fn) { var b = mk('button', 'tb', label, ACT); b.onclick = fn; return b; }
    if (placing && S.tool !== 'demolish') btn('⟳ ' + T('rotate').replace(/^R /, ''), function () { S.rot = (S.rot + (S.onWall ? 2 : 1)) & 3; });
    if (placing && mode === 'build') btn(WMAT[W.buildMat][1] + ' ' + WMAT[W.buildMat][0] + ' ▾', function (e) { matPick(e.currentTarget); actKey = ''; });
    if (!placing && one) btn('✥ Move', startMove);
    if (placing || any || mode !== 'select') btn('✕ ' + (placing ? 'Cancel' : 'Close'), function () { cancel(); actKey = ''; });
    ACT.style.display = ACT.children.length ? 'flex' : 'none';
  }
  // wall material picker (like emoji skin tones): the Material card opens a row of options. A material you can't
  // afford yet shows as a locked '?' (no spoiler). Picking one also offers to rebuild selected walls in it.
  var WMAT = [['Lala', '▧', 'bamboo'], ['Hollow block', '▥', 'stone'], ['Tabla', '☰', 'wood']]   // Yero (mat 3) art is in walls.js; unlocks later with scraps/ores, MP = null;
  function matNeed(m) { var q = B.structs.wall.mat[m] || {}, k; for (k in q) if ((W.stock[k] || 0) < q[k]) return k; return ''; }
  function matPick(anchor) {
    if (!MP) { MP = mk('div', 'box px', null, document.body); MP.id = 'mpick'; document.addEventListener('pointerdown', function (e) { if (MP.style.display === 'flex' && !e.target.closest('#mpick') && !e.target.closest('.mtag') && e.target.closest('.card') !== anchor) MP.style.display = 'none'; }); }
    MP.innerHTML = '';
    WMAT.forEach(function (m, n) {
      var lack = matNeed(n), q = B.structs.wall.mat[n], k, need = [];
      for (k in q) need.push(q[k] + ' ' + stI(k).replace('margin-right:6px', 'margin-right:2px') + k);
      var b = mk('button', 'tb' + (W.buildMat === n ? ' on' : ''), lack ? '<span class="ic">?</span><b>???</b><small>need more ' + lack + '</small>' : '<span class="ic">' + m[1] + '</span><b>' + m[0] + '</b><small>' + need.join(', ') + ' / tile</small>', MP);
      if (lack && W.buildMat !== n) b.disabled = true;
      b.onclick = function () {
        W.buildMat = n; MP.style.display = 'none'; buildDrawer();
        var ws = S.sel.w.filter(function (i) { return W.wall[i] === W.WALL && !W.win[i] && !W.objAt[i] && W.mat[i] !== n; });
        if (ws.length) { W.planG = W.planG % 65535 + 1; ws.forEach(function (i) { W.removeWall(i); W.plan('wall', i % COLS, (i / COLS) | 0); }); S.sel.w = []; B.Select.sync(S); toast(ws.length + ' wall tile' + (ws.length > 1 ? 's' : '') + ' will be rebuilt in ' + m[0]); }
      };
    });
    var r = anchor.getBoundingClientRect();
    MP.style.display = 'flex'; MP.style.left = Math.max(8, Math.min(innerWidth - MP.offsetWidth - 8, r.left)) + 'px'; MP.style.top = (r.top - MP.offsetHeight - 8) + 'px';
  }
  B.matPick = matPick;
  var BQ = '';
  function buildDrawer() {
    var d = DRAW.build, tabs, row, strip, info, list;
    d.innerHTML = ''; cards = {};
    var tw = mk('div', 'tabsw', null, d), tl = mk('button', 'arrow tb', '‹', tw);
    tabs = mk('div', 'tabs', null, tw);
    var tr = mk('button', 'arrow tb', '›', tw), tcur = null;
    var srch = mk('input', 'bsearch', null, tw); srch.placeholder = '🔍 Search'; srch.value = BQ;   // QA: search the build menu
    srch.oninput = function () { BQ = srch.value; buildDrawer(); var e2 = DRAW.build.querySelector('.bsearch'); e2.focus(); e2.setSelectionRange(BQ.length, BQ.length); };
    srch.onkeydown = function (e) { e.stopPropagation(); if (e.key === 'Escape') { BQ = ''; buildDrawer(); } };
    tl.onclick = function () { tabs.scrollBy({ left: -160, behavior: 'smooth' }); };
    tr.onclick = function () { tabs.scrollBy({ left: 160, behavior: 'smooth' }); };
    TABS.forEach(function (t) {
      var b = mk('button', 'tb' + (t[0] === tab ? ' cur' : ''), T(t[0]), tabs);
      if (t[0] === tab) tcur = b;
      b.onclick = function () { var sl = tabs.scrollLeft; tab = t[0]; buildDrawer(); DRAW.build.querySelector('.tabs').scrollLeft = sl; };
    });
    if (tcur) setTimeout(function () { if (tcur.offsetLeft + tcur.offsetWidth > tabs.scrollLeft + tabs.clientWidth || tcur.offsetLeft < tabs.scrollLeft) tcur.scrollIntoView({ block: 'nearest', inline: 'nearest' }); }, 0);
    row = mk('div', 'stripw', null, d);
    var la = mk('button', 'arrow tb', '‹', row); la.setAttribute('aria-label', 'Scroll left');
    strip = mk('div', 'strip', null, row);
    var ra = mk('button', 'arrow tb', '›', row); ra.setAttribute('aria-label', 'Scroll right');
    la.onclick = function () { strip.scrollBy({ left: -240, behavior: 'smooth' }); };
    ra.onclick = function () { strip.scrollBy({ left: 240, behavior: 'smooth' }); };
    var t = TABS.filter(function (q) { return q[0] === tab; })[0];
    var bq = BQ.trim().toLowerCase();
    if (bq) {   // search: matching structures, earthworks and objects from every tab
      var hit = function (n) { return String(n).toLowerCase().indexOf(bq) >= 0; };
      t = ['search', null]; var SL = STRUCT.concat(EARTH).filter(function (st) { return hit(T(st[0])) || hit(st[0]); }), OL = [];
      TABS.forEach(function (q) { if (Array.isArray(q[1])) q[1].forEach(function (k) { if (B.objects[k] && (hit(B.objects[k].name) || hit(k)) && OL.indexOf(k) < 0) OL.push(k); }); });
      t[2] = SL; t[1] = OL;
      if (!SL.length && !OL.length) mk('div', 'dempty', 'Nothing called "' + BQ.replace(/</g, '') + '"', strip);
    }
    if (t[2] || !t[1] || t[1] === 'EARTH') {
      (t[2] || (t[1] ? EARTH : STRUCT)).forEach(function (st) {
        var c = mk('button', 'card tb', '<div class="th">' + (PIC[st[0]] != null ? '<span class="pic24" style="background-position:-' + PIC[st[0]] * 48 + 'px 0"></span>' : '<span class="ic">' + ICON[st[0]] + '</span>') + '</div><b>' + T(st[0]) + '</b><i class="hk">' + st[1] + '</i>', strip);
        c.onclick = function () { used(st[0], c); setTool(st[0]); }; cards[st[0]] = c; newTag(c, st[0]);
        if (st[0] === 'wall' || st[0] === 'window') {   // QA: material is a skin of the object, picked on its own card
          var mt = mk('span', 'mtag skin', WMAT[W.buildMat][1] + ' ' + WMAT[W.buildMat][0] + ' ▾', c); mt.title = T('material');
          mt.onclick = function (e) { e.stopPropagation(); used(st[0], c); setTool(st[0]); matPick(mt); };
        }
      });
    }
    if (Array.isArray(t[1])) {
      t[1].forEach(function (k) {
        var d0 = B.objects[k]; if (!d0) return;
        var c = mk('button', 'card tb', null, strip), th = mk('div', 'th', null, c), cv2 = thumb(k);
        if (cv2) th.appendChild(cv2); else th.innerHTML = '<span class="ic">◆</span>';
        mk('b', null, d0.name, c); mk('i', null, '₱' + d0.cost.toLocaleString(), c);
        c.title = d0.name; c.onclick = function () { used('obj:' + k, c); setTool('obj', k); }; cards['obj:' + k] = c; newTag(c, 'obj:' + k);
      });
    }
    info = mk('div', 'dinfo', null, d); mk('span', null, '', info); mk('span', 'hk', T('rotate'), info);
    refs.binfo = info.firstChild;
    markTool();
  }
  // Find: pick a material, every source of it glows on the map (draw.js), with counts; one tap marks those on screen
  var FINDS = [['wood', 'Wood', 'wood'], ['bamboo', 'Bamboo', 'bamboo'], ['stone', 'Stone', 'stone'], ['food', 'Fruit', 'food']];
  function findList(mat, onScreen) {
    var out = [], j, z = cam.zoom, x0 = cam.x / TS, y0 = cam.y / TS, x1 = (cam.x + vw / z) / TS, y1 = (cam.y + vh / z) / TS, b, kd;
    for (j = 0; j < W.res.length; j++) {
      if (W.resGone[j]) continue; kd = W.resKind(j);
      if (!(kd.give && kd.give[mat])) continue;
      if (kd.keep && !W.ripe(j)) continue;
      if (onScreen) { b = W.resBox(j); if (b[0] + b[2] < x0 || b[0] > x1 || b[1] + b[3] < y0 || b[1] > y1) continue; }
      out.push(j);
    }
    return out;
  }
  B.findList = findList;
  function buildFind() {
    var d = DRAW.find, strip; d.innerHTML = ''; d.style.flexDirection = 'column'; d.style.width = 'min(520px,96vw)';
    strip = mk('div', 'strip', null, d);
    FINDS.forEach(function (f) {
      var n = findList(f[0], false).length, c = mk('button', 'card tb fc' + (S.find === f[0] ? ' sel' : ''), '<div class="th">' + stI(f[2]) + '</div><b>' + f[1] + '</b><small>' + n + ' on map</small>', strip);
      c.onclick = function () { S.find = S.find === f[0] ? '' : f[0]; buildFind(); };
    });
    if (S.find) {
      var vis = findList(S.find, true), g = mk('button', 'tb fgo', 'Gather the ' + vis.length + ' on screen', d);
      g.onclick = function () { var n = 0; vis.forEach(function (j) { var t = W.res[j][5][0]; if (!W.desig[t]) { W.chopTile(t % COLS, (t / COLS) | 0); n++; } }); toast(n ? n + ' marked for gathering' : 'Already marked'); buildFind(); };
      mk('div', 'dinfo', 'Glowing = ' + FINDS.filter(function (f) { return f[0] === S.find; })[0][1].toLowerCase() + '. Pan around to see more.', d);
    }
  }
  function buildOrders() {
    var d = DRAW.orders, strip;
    d.innerHTML = ''; d.style.width = 'min(640px,96vw)';                // 7 order cards
    strip = mk('div', 'strip', null, d);
    [['chop', 'C', '⛏'], ['plant', '', '❦'], ['reap', '', '⌒'], ['demolish', 'X', '✕'], ['move', 'M', '⇄'], ['linis', '', '✦'], ['cancel', '', '⌫']].forEach(function (o) {
      var c = mk('button', 'card tb', '<div class="th"><span class="ic">' + o[2] + '</span></div><b>' + T(o[0] === 'chop' ? 'gather' : o[0]) + '</b><i class="hk">' + o[1] + '</i>', strip);
      c.onclick = function () { used(o[0], c); if (o[0] === 'move') startMove(); else setTool(o[0]); }; cards[o[0]] = c; newTag(c, o[0]);
    });
    var info = mk('div', 'dinfo', null, d); mk('span', null, '', info);
    refs.oinfo = info.firstChild;
    refs.crops = mk('div', 'strip', null, d); refs.crops.style.display = 'none';   // crop picker, shown with Tanim
    B.cropOrder.forEach(function (c) {
      var b = mk('button', 'card tb', '<div class="th"></div><b>' + B.crops[c].name + '</b><i>' + (B.crops[c].tree ? 'tree · ' : '') + '<span data-seed="' + c + '"></span></i>', refs.crops);
      b.firstChild.appendChild(B.FarmArt.thumb(c));
      b.onclick = function () { used('crop:' + c, b); S.crop = c; markCrop(); }; cards['crop:' + c] = b; newTag(b, 'crop:' + c);
    });
    markTool();
  }
  function markCrop() {
    if (!refs.crops) return;
    refs.crops.style.display = S.tool === 'plant' ? 'flex' : 'none';
    B.cropOrder.forEach(function (c) {
      var b = cards['crop:' + c]; if (!b) return; b.classList.toggle('on', S.crop === c);
      b.querySelector('[data-seed]').textContent = (B.Farm.seeds[c] || 0) + ' ' + T('seeds');
    });
  }
  B.markCrop = markCrop;
  var refs = {}, peopleRows = [];
  function buildPeople() {
    var d = DRAW.people, list = mk('div', 'list', null, null);
    d.innerHTML = ''; d.appendChild(list); peopleRows = [];
    B.Villagers.list.forEach(function (v) {
      var r = mk('button', 'prow tb', null, list), info;
      r.appendChild(face(v, 2));
      info = mk('div', null, null, r); info.style.flex = '1';
      var nm = mk('div', 'nm', v.name, info), ac = mk('div', 'ac', '', info), bl = mk('div', 'blks', '', r);
      r.onclick = function () { S.sel.v = [v.id]; S.sel.o = []; S.sel.w = []; S.sel.t = []; B.Select.sync(S); camera.centerOn(v.x, v.y, vw, vh); };
      peopleRows.push([v, ac, bl]);
    });
  }
  function refreshPeople() {
    peopleRows.forEach(function (p) {
      var v = p[0], n = Math.round(v.mood * 10), h = '', i;
      p[1].textContent = B.Villagers.label(v);
      for (i = 0; i < 10; i++) h += '<span' + (i < n ? ' style="background:' + (v.mood < 0.3 ? '#c9483a' : '#2f7a52') + '"' : '') + '></span>';
      if (p[2].innerHTML !== h) p[2].innerHTML = h;
    });
  }
  DRAW.barangay.addEventListener('click', function (e) {
    var b = e.target.closest('button'); if (!b) return;
    if (b.dataset.pol) { B.Store.pol[b.dataset.pol] = +b.dataset.v; refreshBrgy(); }
    if (b.dataset.jm) { B.Jobs.move(b.dataset.jm, +b.dataset.d); refreshBrgy(); return; }
    if (b.dataset.jt) { B.Jobs.toggle(b.dataset.jt); refreshBrgy(); return; }
    if (b.dataset.relief) { var r = B.Store.relief(); B.notify(r || 'Relief packs given: every family got ' + cfg.kap.reliefKilos + ' kilos of bigas.', null, r ? 'warn' : 'good', 5); refreshBrgy(); }
  });
  function refreshBrgy() {
    var V = B.Villagers.list, m = 0, i;
    for (i = 0; i < V.length; i++) m += V[i].mood;
    var h = '<div class="kv"><span class="mu">' + T('budget') + '</span><b>₱' + Math.round(W.budget).toLocaleString() + '</b>' +
      '<span class="mu">' + T('pop') + '</span><b>' + V.length + '</b>' +
      '<span class="mu">' + T('animals') + '</span><b>' + B.Animals.list.length + '</b>' +
      '<span class="mu">' + T('morale') + '</span><b>' + (V.length ? Math.round(m / V.length * 100) : 0) + '%</b>' +
      '<span class="mu">' + T('stock') + '</span><b>' + B.stockKeys.map(function (k) { return B.stockLabel[k] + ' ' + (W.stock[k] || 0); }).join(' · ') + '</b></div>';
    var SP = B.Store, KP = cfg.kap, td = SP.today.day === W.day ? SP.today : { wages: 0, tax: 0 };
    function opts(key, list, fmt) { return list.map(function (x, n) { return '<button data-pol="' + key + '" data-v="' + n + '" class="' + (SP.pol[key] === n ? 'on' : '') + '">' + fmt(x, n) + '</button>'; }).join(''); }
    h += '<div class="kap"><h4>Kapitan</h4>' +
      '<div class="krow"><span class="mu">Tax</span><span class="kb">' + opts('tax', KP.taxes, function (x) { return x + '%'; }) + '</span></div>' +
      '<div class="kn">' + (KP.taxes[SP.pol.tax] ? 'Each morning families pay ' + KP.taxes[SP.pol.tax] + '% of what they earned since the last tax. Mood drops a little for those who paid.' : 'No tax. The fund gets the ₱' + KP.ira + '/day allotment only.') + '</div>' +
      '<div class="krow"><span class="mu">Wages</span><span class="kb">' + opts('wage', KP.wages, function (x) { return ['None', 'Normal', 'Double'][x]; }) + '</span></div>' +
      '<div class="kn">' + ['Public work is unpaid bayanihan. People grumble.', 'Public work (gathering, building, trash, barangay plots) pays a small wage.', 'Double pay for public work. Families earn faster, the fund drains faster.'][SP.pol.wage] + '</div>' +
      '<div class="krow"><span class="mu">Relief</span><button data-relief="1"' + (SP.reliefDay === W.day || W.budget < SP.reliefCost() ? ' disabled' : '') + '>Bigas ×' + KP.reliefKilos + ' per family · ₱' + SP.reliefCost() + '</button></div>' +
      '<div class="kn">Today: allotment +₱' + (td.ira || 0) + ' · tax in ₱' + td.tax + ' · wages paid ₱' + td.wages + '</div>' +
      (B.House.list.length ? '<h4>Families</h4>' + B.House.list.map(function (q) { return '<div class="krow"><span>' + q.name + '</span><b>₱' + Math.floor(q.money) + ' · bigas ' + (q.pantry.bigas || 0) + '</b></div>'; }).join('') : '') + '</div>';
    var jh = '<div class="kap">' + '<h4>Work priority</h4><div class="kn">People take the first job on this list that has work. Elders skip heavy work; kids don\'t work.</div>' +
      B.Jobs.order.map(function (k, n) { var off = B.Jobs.off[k]; return '<div class="krow"><span' + (off ? ' class="mu" style="text-decoration:line-through"' : '') + '>' + (n + 1) + '. ' + B.Jobs.defs[k].name + '</span><span class="kb"><button data-jm="' + k + '" data-d="-1"' + (n ? '' : ' disabled') + '>▲</button><button data-jm="' + k + '" data-d="1"' + (n < B.Jobs.order.length - 1 ? '' : ' disabled') + '>▼</button><button data-jt="' + k + '" class="' + (off ? '' : 'on') + '">' + (off ? 'Off' : 'On') + '</button></span></div>'; }).join('') + '</div>';
    var D = DRAW.barangay, bm = D.querySelector('#bmain'), bj = D.querySelector('#bjobs');
    if (!bm) { D.innerHTML = '<div id="bmain"></div><div id="bjobs"></div>'; bm = D.querySelector('#bmain'); bj = D.querySelector('#bjobs'); }
    if (bm._h !== h) { bm._h = h; bm.innerHTML = h; }
    if (bj._h !== jh) { bj._h = jh; bj.innerHTML = jh; }   // own box: the list isn't rebuilt under the mouse every refresh
  }
  function setMode(m) {
    mode = m;
    for (var k in DRAW) DRAW[k].style.display = k === m ? 'flex' : 'none';
    for (var b in modeBtns) modeBtns[b].classList.toggle('on', b === m);
    if (m === 'build') buildDrawer();
    if (m === 'orders') buildOrders();
    if (m === 'find') buildFind(); else S.find = '';
    if (m === 'people') buildPeople();
    if (m === 'barangay') { DRAW.barangay.style.width = 'min(360px,96vw)'; DRAW.barangay.style.maxHeight = 'calc(100vh - 150px)'; DRAW.barangay.style.overflowY = 'auto'; DRAW.barangay.style.flexDirection = 'column'; refreshBrgy(); }
    if (m === 'select' || m === 'people' || m === 'barangay') { if (S.tool !== 'select') { S.tool = 'select'; S.drag = null; } }
    document.getElementById('tip').classList.toggle('up', m === 'build' || m === 'orders' || m === 'people');
  }
  function markTool() {
    for (var c in cards) cards[c].classList.toggle('sel', c === S.tool || c === 'obj:' + S.objType && S.tool === 'obj');
  }
  function startMove() {
    var o = S.sel.o.length === 1 && W.byId[S.sel.o[0]];
    if (!o) { toast(T('m_note')); return; }
    S.moveId = o.id; S.rot = o.rot; setTool('move');
  }
  function setTool(k, objType) {
    S.tool = k; S.drag = null;
    var tab0 = tab;
    if (BUILDT[k] && k !== 'obj') tab = EARTH.some(function (q) { return q[0] === k; }) ? 'earth' : 'structure';
    if (objType) { S.objType = objType; tab = (TABS.filter(function (t) { return Array.isArray(t[1]) && t[1].indexOf(objType) >= 0; })[0] || [tab])[0]; }
    var want = BUILDT[k] ? 'build' : ORDERT[k] ? 'orders' : (mode === 'people' || mode === 'barangay') ? mode : 'select';
    if (want !== mode || want === 'build' && objType && !cards['obj:' + objType]) { var keep = S.tool; setMode(want); S.tool = keep; }
    else if (want === 'build' && tab !== tab0) buildDrawer();          // a hotkey from another tab: show its tab
    markTool();
    if (refs.binfo) refs.binfo.textContent = k === 'obj' ? (B.objects[S.objType].name + ' · ' + B.objects[S.objType].w + '×' + B.objects[S.objType].h + ' · ' + W.matText(B.objects[S.objType].mat || {})) : BUILDT[k] ? T(k + '_note') : '';
    if (refs.oinfo) refs.oinfo.textContent = k === 'chop' ? T('g_note') : k === 'demolish' ? T('d_note') : k === 'move' ? T('m_note') : T(k + '_note');
    if (k === 'plant' && !S.crop) S.crop = 'palay';
    markCrop();
  }
  // credits: own centred pop-up (dim backdrop, Esc / ✕ / click outside closes)
  function openCredits() {
    var C = B.credits, bg = document.createElement('div'), bx;
    bg.id = 'credbg'; bg.innerHTML = '<div class="box px" id="credbox"><button class="tb" id="credx">✕</button><h3>' + T('credits') + '</h3><p>Cooked with <a href="https://claude.ai" target="_blank" rel="noopener">Claude</a> by <a href="https://www.instagram.com/b34vi/" target="_blank" rel="noopener">Bea V.</a></p><p>' + C.code + '</p><h4>Sounds</h4><ul>' +
      C.sounds.map(function (c) { return '<li><a href="' + c[3] + '" target="_blank" rel="noopener">' + c[0].replace(/</g, '&lt;') + '</a> · ' + c[1].replace(/</g, '&lt;') + ' · ' + c[2] + '</li>'; }).join('') + '</ul></div>';
    document.body.appendChild(bg);
    function close() { bg.remove(); removeEventListener('keydown', key, true); }
    function key(e) { if (e.key === 'Escape') { e.stopPropagation(); close(); } }
    bg.onclick = function (e) { if (e.target === bg) close(); };
    document.getElementById('credx').onclick = close; addEventListener('keydown', key, true);
  }
  B.openCredits = openCredits; B.toggleMenu = toggleMenu;
  function buildMenu() {
    var h = '<div class="row" id="mgame"><button class="tb" id="msave">Save</button><button class="tb" id="mhome">Main menu</button></div><h4>' + T('language') + '</h4><div class="row"><button class="tb' + (B.lang() === 'en' ? ' on' : '') + '" data-l="en">English</button><button class="tb' + (B.lang() === 'tl' ? ' on' : '') + '" data-l="tl">Tagalog</button></div>';
    if (B.mapPack) h += '<h4>' + T('newmap') + '</h4><select id="mapsel"><option value="">—</option><option value="*">' + T('random') + '</option>' + B.mapPack.maps.map(function (m) { return '<option value="' + m.id + '">' + m.name + '</option>'; }).join('') + '</select>';
    var SS = B.Sound.settings;
    if (B.mapPack) h += '<div class="row"><button class="tb' + (cfg.playtest ? ' on' : '') + '" id="ptgl" title="Dev: next new game starts with 4 furnished households">Playtest start: ' + (cfg.playtest ? 'on' : 'off') + '</button></div>';
    h += '<h4>' + T('sound') + '</h4><div class="row"><button class="tb' + (SS.on ? ' on' : '') + '" id="sndon">' + (SS.on ? T('on') : T('off')) + '</button></div>' +
      [['master', 'snd_master'], ['amb', 'snd_amb'], ['music', 'snd_music'], ['sfx', 'snd_sfx']].map(function (r) {
        return '<label class="vol"><span>' + T(r[1]) + '</span><input type="range" min="0" max="100" data-v="' + r[0] + '" value="' + Math.round(SS[r[0]] * 100) + '"><b>' + Math.round(SS[r[0]] * 100) + '</b></label>';
      }).join('');
    h += '<h4>Graphics</h4><div class="row">' + [['fast', 'Fast'], ['auto', 'Auto'], ['sharp', 'Sharp']].map(function (g) { return '<button class="tb' + (GFX === g[0] ? ' on' : '') + '" data-g="' + g[0] + '">' + g[1] + '</button>'; }).join('') + '</div>';
    h += '<h4><button class="tb" id="helpt" style="padding:0;color:var(--text)">' + T('help') + ' ▾</button></h4><div id="help">' + T('helpText') + '</div>';
    var C = B.credits;
    h += '<h4><button class="tb" id="credt" style="padding:0;color:var(--text)">' + T('credits') + ' ›</button></h4>';
    elMenu.innerHTML = h;
    elMenu.querySelectorAll('[data-g]').forEach(function (b) { b.onclick = function () { B.setGfx(b.getAttribute('data-g')); buildMenu(); }; });
    elMenu.querySelectorAll('[data-l]').forEach(function (b) { b.onclick = function () { B.setLang(b.getAttribute('data-l')); }; });
    document.getElementById('credt').onclick = openCredits;
    var ms0 = document.getElementById('msave'), mh0 = document.getElementById('mhome');
    if (ms0) ms0.onclick = function () { B.Landing.saveNow(); toggleMenu(); };
    if (mh0) mh0.onclick = function () { toggleMenu(); B.Landing.askExit(); };
    document.getElementById('sndon').onclick = function () { B.Sound.start(); B.Sound.set('on', !B.Sound.settings.on); buildMenu(); };
    elMenu.querySelectorAll('input[data-v]').forEach(function (r) { r.oninput = function () { B.Sound.start(); B.Sound.set(r.getAttribute('data-v'), r.value / 100); r.nextSibling.textContent = r.value; }; });
    document.getElementById('helpt').onclick = function () { var e = document.getElementById('help'); e.style.display = e.style.display === 'block' ? 'none' : 'block'; };
    var pt = document.getElementById('ptgl');
    if (pt) pt.onclick = function () { cfg.playtest = !cfg.playtest; try { localStorage.setItem('brgy.playtest', cfg.playtest ? '1' : '0'); } catch (e) {} buildMenu(); };
    var ms = document.getElementById('mapsel');
    if (ms) ms.onchange = function () {
      var v = ms.value, name = ms.options[ms.selectedIndex].text; ms.value = '';
      if (v) B.dlg({ title: 'Start a new barangay?', text: (v === '*' ? 'On a random map' : 'On ' + name) + '. The current one is lost.', ok: 'Start' }).then(function (y) { if (y) newGame(v === '*' ? null : v); });
    };
  }
  B.onLang = function () { buildBar(); buildMenu(); setMode(mode); lastClock = lastRes = ''; B.Panel.reset(); };
  buildBar(); buildMenu();

  // ---- time speed: 1 2 3, space pauses
  var spBtns = [], lastSpeed = 1, SP = cfg.speeds, SPL = ['❚❚', '1×', '2×', '4×'];
  SP.forEach(function (v, i) {
    var b = document.createElement('button');
    b.className = 'tb';
    b.textContent = SPL[i];
    b.title = i === 0 ? 'Pause (Space)' : 'Speed ' + i + ' (key ' + i + ')';
    b.onclick = function () { setSpeedIdx(i); };
    spd.appendChild(b); spBtns.push(b);
  });
  function setSpeedIdx(i) {
    if (i > 0) lastSpeed = i;
    S.speed = SP[i]; S.speedIdx = i;
    spBtns.forEach(function (b, j) { b.classList.toggle('on', j === i); });
  }
  setSpeedIdx(1);

  // ---- input
  function evTile(e) {
    var wx = e.clientX / cam.zoom + cam.x, wy = e.clientY / cam.zoom + cam.y;
    S.hx = wx / TS; S.hy = wy / TS;
    ex = Math.floor(wx / TS); ey = Math.floor(wy / TS);
    if (ex < 0 || ey < 0 || ex >= COLS || ey >= ROWS) { S.tx = -1; S.ty = -1; }
    else { S.tx = ex; S.ty = ey; }
  }
  function clampT(v, m) { return Math.max(0, Math.min(m - 1, v)); }

  // a click/tap on a blueprint offers to cancel the whole batch it was laid out with
  // manual selling to the supplier truck (pooled fund)
  B.sellWin = function () {
    var St = B.Store, C = cfg.store, q = {}, bg = document.createElement('div'); bg.id = 'dlg';
    function draw() {
      if (!St.on) { bg.remove(); toast('The supplier truck has left.'); return; }
      bg.innerHTML = '<div class="box px dbox"><b>Sell to the supplier truck</b><p>Money goes to the barangay fund.</p>' + St.SELL.map(function (r) {
        var h = St.have(r[0]), n = Math.min(q[r[0]] || 0, h); q[r[0]] = n;
        return '<div class="srow"><span>' + r[1] + ' <small>' + h + ' · ₱' + C[r[2]] + ' each</small></span><button class="tb" data-k="' + r[0] + '" data-d="-1">−</button><b>' + n + '</b><button class="tb" data-k="' + r[0] + '" data-d="1">+</button><button class="tb" data-k="' + r[0] + '" data-d="all">All</button></div>';
      }).join('') + '<p>Total ₱' + St.SELL.reduce(function (a, r) { return a + (q[r[0]] || 0) * C[r[2]]; }, 0) + '</p><div class="dbtn"><button class="tb dno">Close</button><button class="tb dok">Sell</button></div></div>';
    }
    bg.onclick = function (e) {
      var b = e.target.closest('button'); if (!b) return;
      if (b.dataset.k) { var k = b.dataset.k, h = St.have(k); q[k] = b.dataset.d === 'all' ? h : Math.max(0, Math.min(h, (q[k] || 0) + (+b.dataset.d))); draw(); return; }
      if (b.classList.contains('dok')) { var got = 0; St.SELL.forEach(function (r) { got += St.sell(r[0], q[r[0]] || 0) * C[r[2]]; }); if (got) { toast('Sold for ₱' + got + ' to the fund'); B.Sound.ui('sfx-notify-gong'); } }
      bg.remove();
    };
    bg.onkeydown = function (e) { e.stopPropagation(); if (e.key === 'Escape') bg.remove(); };
    draw(); document.body.appendChild(bg);
  };
  function planPrompt() {
    if (S.tx < 0) return;
    var i0 = S.ty * COLS + S.tx;
    if (!W.bp[i0]) {                                            // a marked order (gather, dig, farm): offer to cancel the marked patch it belongs to
      var kind = W.desig[i0] ? 'd' : B.Terra.order[i0] ? 't' : B.Farm.order[i0] ? 'f' : '';
      if (!kind) return;
      var val = kind === 'd' ? 1 : kind === 't' ? B.Terra.order[i0] : B.Farm.order[i0];
      var get = function (j) { return kind === 'd' ? (W.desig[j] ? 1 : 0) : kind === 't' ? B.Terra.order[j] : B.Farm.order[j]; };
      var seen = {}, q = [i0], patch = [], j, x, y; seen[i0] = 1;
      while (q.length && patch.length < 2000) { j = q.pop(); patch.push(j); x = j % COLS; y = (j / COLS) | 0;
        [[1, 0], [-1, 0], [0, 1], [0, -1]].forEach(function (dd) { var nx = x + dd[0], ny = y + dd[1], nj = ny * COLS + nx; if (nx >= 0 && ny >= 0 && nx < COLS && ny < ROWS && !seen[nj] && get(nj) === val) { seen[nj] = 1; q.push(nj); } }); }
      var one = function (k) { var px = k % COLS, py = (k / COLS) | 0; if (kind === 'd') W.desig[k] = 0; else if (kind === 't') B.Terra.cancelRect(px, py, px, py); else B.Farm.cancelRect(px, py, px, py); };
      B.dlg({ title: 'Marked order', text: patch.length + ' tile' + (patch.length > 1 ? 's' : '') + ' marked here.', cancel: 'Keep', alt: 'Cancel this tile', ok: patch.length > 1 ? 'Cancel all ' + patch.length : 'Cancel order' }).then(function (r) {
        if (r === 'alt') { one(i0); toast('Order cancelled on 1 tile'); } else if (r) { patch.forEach(one); toast('Order cancelled (' + patch.length + ' tiles)'); }
      });
      return;
    }
    var n = W.planGroup(i0).length;
    B.dlg({ title: 'Planned build', text: n + ' tile' + (n > 1 ? 's' : '') + ' laid out together.', cancel: 'Keep', alt: 'Cancel this tile', ok: n > 1 ? 'Cancel all ' + n : 'Cancel plan' }).then(function (r) {   // QA: per tile or whole plan
      if (!W.bp[i0] || !r) return;
      if (r === 'alt') { W.cancelPlan(i0); W.dirty = true; toast('1 tile cancelled, refunded'); }
      else toast('Plan cancelled (' + W.cancelGroup(i0) + ' tiles), refunded');
    });
  }
  function cancel() {
    S.drag = null;
    if (S.tool !== 'select') { S.tool = 'select'; markTool(); if (refs.binfo) refs.binfo.textContent = ''; }
    else if (mode !== 'select') setMode('select');
    else B.Select.clear(S);
  }

  cv.addEventListener('contextmenu', function (e) { e.preventDefault(); });
  cv.addEventListener('mousedown', function (e) { if (e.button === 1) e.preventDefault(); });   // no browser autoscroll on middle click
  // iPad: one finger pans in select mode, long-press then drag = box select, two fingers = pinch zoom + pan
  var TP = {}, TPn = 0, PINCH = null, lpT = 0, MPAN = null;
  function pinchStart() {
    var k = Object.keys(TP), a = TP[k[0]], c = TP[k[1]];
    S.drag = null; clearTimeout(lpT);
    PINCH = { d: Math.hypot(a.x - c.x, a.y - c.y) || 1, mx: (a.x + c.x) / 2, my: (a.y + c.y) / 2 };
  }
  cv.addEventListener('pointerdown', function (e) {
    evTile(e);
    if (e.pointerType === 'touch') {
      TP[e.pointerId] = { x: e.clientX, y: e.clientY }; TPn++;
      if (TPn === 2) { pinchStart(); return; }
      if (TPn > 2 || PINCH) return;
    }
    if (e.button === 1) { e.preventDefault(); cv.setPointerCapture(e.pointerId); MPAN = { id: e.pointerId, x: e.clientX, y: e.clientY }; return; }   // middle mouse: pan
    if (e.button === 2) {
      if (S.drag) { S.drag = null; return; }                        // cancel the drag in progress only, keep the tool
      if (S.tool === 'select' && S.tx >= 0 && W.bp[S.ty * COLS + S.tx]) { var nc = W.cancelGroup(S.ty * COLS + S.tx); toast('Plan cancelled (' + nc + ' tile' + (nc > 1 ? 's' : '') + '), refunded'); return; }
      cancel(); return;
    }
    if (e.button !== 0) return;
    cv.setPointerCapture(e.pointerId);
    var tx = clampT(ex, COLS), ty = clampT(ey, ROWS), isSel = S.tool === 'select';
    S.drag = {
      id: e.pointerId, sx: e.clientX, sy: e.clientY, lx: e.clientX, ly: e.clientY, moved: false, touch: e.pointerType === 'touch', lp: false,
      x0: tx, y0: ty, x1: tx, y1: ty, wx0: S.hx * TS, wy0: S.hy * TS, wx1: S.hx * TS, wy1: S.hy * TS, active: !isSel
    };
    if (e.pointerType === 'touch' && isSel) {
      var d0 = S.drag;
      clearTimeout(lpT);
      lpT = setTimeout(function () { if (S.drag === d0 && !d0.moved) { d0.lp = true; d0.active = true; if (navigator.vibrate) navigator.vibrate(15); } }, cfg.longPress);
    }
  });
  cv.addEventListener('pointermove', function (e) {
    if (MPAN && MPAN.id === e.pointerId) { cam.x -= (e.clientX - MPAN.x) / cam.zoom; cam.y -= (e.clientY - MPAN.y) / cam.zoom; camera.clamp(vw, vh); MPAN.x = e.clientX; MPAN.y = e.clientY; return; }
    if (e.pointerType === 'touch' && TP[e.pointerId]) {
      TP[e.pointerId].x = e.clientX; TP[e.pointerId].y = e.clientY;
      if (PINCH) {
        if (TPn !== 2) return;
        var k = Object.keys(TP), a = TP[k[0]], c = TP[k[1]], dd = Math.hypot(a.x - c.x, a.y - c.y) || 1, mx = (a.x + c.x) / 2, my = (a.y + c.y) / 2;
        cam.x -= (mx - PINCH.mx) / cam.zoom; cam.y -= (my - PINCH.my) / cam.zoom;
        camera.zoomBy(mx, my, dd / PINCH.d, vw, vh); camera.clamp(vw, vh);
        PINCH.d = dd; PINCH.mx = mx; PINCH.my = my;
        return;
      }
    }
    evTile(e);
    var d = S.drag;
    if (!d || d.id !== e.pointerId) return;
    d.x1 = clampT(ex, COLS); d.y1 = clampT(ey, ROWS);
    d.wx1 = S.hx * TS; d.wy1 = S.hy * TS;
    if (!d.moved && Math.abs(e.clientX - d.sx) + Math.abs(e.clientY - d.sy) > (d.touch ? cfg.touchSlop : cfg.dragThreshold)) d.moved = true;
    if (d.touch && S.tool === 'select' && d.moved && !d.lp) {
      clearTimeout(lpT);
      cam.x -= (e.clientX - d.lx) / cam.zoom; cam.y -= (e.clientY - d.ly) / cam.zoom;
      camera.clamp(vw, vh);
    } else if (S.tool === 'select') d.active = d.moved || d.lp;
    d.lx = e.clientX; d.ly = e.clientY;
  });
  cv.addEventListener('dblclick', function () {                   // select all of that kind on screen (batch orders)
    if (S.tool !== 'select') return;
    var z = cam.zoom; B.Select.same(S, cam.x / TS, cam.y / TS, (cam.x + vw / z) / TS, (cam.y + vh / z) / TS);
  });
  function touchEnd(e) {
    if (e.pointerType !== 'touch' || !TP[e.pointerId]) return false;
    delete TP[e.pointerId]; TPn = Math.max(0, TPn - 1);
    if (PINCH) { if (!TPn) PINCH = null; S.drag = null; S.tx = -1; S.ty = -1; return true; }
    return false;
  }
  cv.addEventListener('pointercancel', function (e) { touchEnd(e); S.drag = null; clearTimeout(lpT); });
  cv.addEventListener('pointerup', function (e) {
    clearTimeout(lpT);
    if (MPAN && MPAN.id === e.pointerId) { MPAN = null; return; }
    if (touchEnd(e)) return;
    var d = S.drag;
    if (d && d.id === e.pointerId && e.button === 0) {
      evTile(e);
      d.x1 = clampT(ex, COLS); d.y1 = clampT(ey, ROWS);
      if (S.tool === 'select') {
        if (d.touch && d.moved && !d.lp) { /* panned */ }
        else if (d.moved) B.Select.rect(S, d.x0, d.y0, d.x1, d.y1, e.shiftKey);
        else if (d.lp) { B.Select.point(S, S.hx, S.hy, false); B.Select.same(S, cam.x / TS, cam.y / TS, (cam.x + vw / cam.zoom) / TS, (cam.y + vh / cam.zoom) / TS); }
        else { B.Select.point(S, S.hx, S.hy, e.shiftKey); planPrompt(); }
      } else {
        S.drag.active = true;
        B.Tools.commit(S, toast);
      }
      S.drag = null;
    }
    if (e.pointerType === 'touch') { S.tx = -1; S.ty = -1; }
  });
  cv.addEventListener('pointerleave', function (e) { if (e.pointerType !== 'touch') { S.tx = -1; S.ty = -1; } });
  cv.addEventListener('wheel', function (e) {
    e.preventDefault();
    var dy = e.deltaMode === 1 ? e.deltaY * 33 : e.deltaY;
    camera.zoomBy(e.clientX, e.clientY, Math.max(0.6, Math.min(1.7, Math.exp(-dy * 0.0025))), vw, vh);
  }, { passive: false });

  window.addEventListener('keydown', function (e) {
    var k = e.key.toLowerCase();
    S.keys[k] = true;
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    if (k === ' ') { e.preventDefault(); setSpeedIdx(S.speed ? 0 : lastSpeed); }
    else if (k === '1' || k === '2' || k === '3') setSpeedIdx(+k);
    else if (k === 'escape') { if (elMenu.style.display === 'block') toggleMenu(); else if (S.drag) S.drag = null; else if (S.tool !== 'select' || mode !== 'select' || S.sel.v.length + S.sel.o.length + S.sel.w.length + S.sel.t.length + (S.sel.a ? S.sel.a.length : 0)) cancel(); else toggleMenu(); }
    else if (k === 'h') toggleMenu();
    else if (k === 'r') S.rot = (S.rot + (S.onWall ? 2 : 1)) & 3;
    else if (k === 'n') { W.buildMat = (W.buildMat + 1) % WMAT.length; toast(T('material') + ': ' + WMAT[W.buildMat][0]); if (mode === 'build') buildDrawer(); }
    else if (k === 'b') setMode(mode === 'build' ? 'select' : 'build');
    else if (k === 'p') setMode(mode === 'people' ? 'select' : 'people');
    else if (k === 'i') setMode(mode === 'barangay' ? 'select' : 'barangay');
    else if (k === 'v') { S.alive = !S.alive; toast('Animated scenery ' + (S.alive ? 'on' : 'off')); }
    else if (k === 'o') setMode(mode === 'orders' ? 'select' : 'orders');
    else if (k === 'm') startMove();
    else if (TOOLKEY[k]) setTool(TOOLKEY[k]);
  });
  window.addEventListener('keyup', function (e) { S.keys[e.key.toLowerCase()] = false; });
  window.addEventListener('blur', function () { S.keys = {}; });
  window.addEventListener('resize', resize);

  // ---- loop: fixed-timestep sim, per-frame render and camera
  function update(dt) {
    if (W.dirty) W.rebuildRooms();
    W.tick(dt);
    B.Villagers.update(dt);
    B.Animals.update(dt);
  }

  B.step = update;   // L7: headless balance runs step the sim directly

  function describe(x, y) {
    var i = y * COLS + x, s = '(' + x + ',' + y + ') ', o = W.byId[W.objAt[i]], r = W.roomAt(x, y);
    if (o) s += B.objects[o.type].name + ' · ' + Math.round(o.hp * 100) + '%';
    else if (W.wall[i]) s += (W.wall[i] === W.DOOR ? 'Door' : 'Wall') + ' · ' + Math.round(W.hp[i]) + '%';
    else if (W.resAt[i]) s += W.resKind(W.resAt[i] - 1).name + (W.ripe(W.resAt[i] - 1) ? '' : ' (fruit growing back)');
    else if (W.paddy[i]) {
      var FM = B.Farm, c = FM.crop[i];
      var cn = B.crops[FM.cropName(i)].name.toLowerCase();
      if (W.paddy[i] === 3) s += B.crops[FM.cropName(i)].name + ' tree · ' + (FM.g[i] >= 1 ? (FM.dry[i] <= W.time ? 'fruit ready (Ani)' : 'fruit growing') : 'growing ' + Math.round(FM.g[i] * 100) + '%') + ' · Gather to cut';
      else s += (W.paddy[i] === 2 ? 'Kama' : 'Palayan') + ' · ' + (c === 1 ? (FM.g[i] >= 1 ? 'ripe ' + cn : cn + ' ' + Math.round(FM.g[i] * 100) + '%') : c === 2 ? 'harvested' : c === 3 ? 'dead ' + cn : 'empty') +
        ' · ' + (FM.wl[i] >= cfg.farm.wetMin ? 'flooded' : 'dry') + (FM.watered(i) ? '' : ' · no water source');
    }
    else s += ['Grass', 'Jungle tree', 'Water'][W.terrain[i]] + (W.floor[i] ? ' · floor' : '');
    if (r && r.indoor) s += ' · ' + r.role;
    return s;
  }

  var lastClock = '', lastRes = '', lastInfo = '', lastMsg = '';
  // ---- top bar groups: a popover under the bar with the breakdown; rows with a place jump there
  var HG = '', hpT = 0, elHP = document.createElement('div'); elHP.id = 'hpop'; elHP.className = 'box px'; document.body.appendChild(elHP);
  elRes.addEventListener('click', function (e) { var c = e.target.closest('.chip'); if (!c) return; var g = c.getAttribute('data-g'); HG = HG === g ? '' : g; if (HG === 'money') B.seenMoney = 1; lastRes = ''; hpop(); });
  elHP.addEventListener('click', function (e) {
    var r = e.target.closest('[data-at]'); if (!r) return; var p = r.getAttribute('data-at').split(',');
    jump({ x: +p[0], y: +p[1], v: p[2] === 'v' ? +p[3] : 0, a: p[2] === 'a' ? +p[3] : 0 });
  });
  document.addEventListener('pointerdown', function (e) { if (HG && !e.target.closest('#res') && !e.target.closest('#hpop')) { HG = ''; lastRes = ''; elHP.style.display = 'none'; document.body.classList.remove('hp'); } });   // click anywhere else closes it
  // popover icons as cached data URLs (the list rebuilds every half second)
  var IC = {}, YIc = new Image(); YIc.src = 'art/yard.png';
  function url(key, make) { if (IC[key]) return IC[key]; var c = make(); if (!c) return ''; try { var u = c.toDataURL(); if (u.length > 200) IC[key] = u; return u; } catch (e) { return ''; } }
  function img(u, w) { return u ? '<img src="' + u + '" style="width:' + w + 'px;image-rendering:pixelated;vertical-align:middle;margin-right:6px">' : ''; }
  function faceI(v) { return img(url('f' + v.name, function () { return VIMG.complete ? face(v, 1) : null; }), 24); }
  function animI(a) { return img(url('a' + a.pal, function () { var fr = B.animalArt[a.pal] && B.animalArt[a.pal].side && B.animalArt[a.pal].side.stand; if (!fr || !YIc.complete) return null; var c = document.createElement('canvas'); c.width = fr[2]; c.height = fr[3]; c.getContext('2d').drawImage(YIc, fr[0], fr[1], fr[2], fr[3], 0, 0, fr[2], fr[3]); return c; }), 22); }
  function cropI(c) { return img(url('c' + c, function () { return B.FarmArt.thumb(c); }), 14); }
  function stI(k) { return ICO[k] ? '<span style="display:inline-flex;vertical-align:middle;margin-right:6px">' + ICO[k] + '</span>' : ''; }
  // "Saan galing?" guide rows: where a resource comes from and where it goes (teach the economy in place)
  function GUIDE(t, rows) { return '<h4>' + t + '</h4>' + rows.map(function (r) { return '<div class="gd"><b>' + r[0] + '</b><span>' + r[1] + '</span></div>'; }).join(''); }
  function moneyGuide() {
    if (cfg.oneFund) return GUIDE('Barangay fund: saan galing?', [['+ Allotment', '₱' + cfg.kap.ira + ' every morning'], ['+ Selling', 'spare gulay + bigas sell to the supplier truck'], ['+ Demolish', 'part of the cost comes back'], ['− Building', 'every Build order costs ₱'], ['− Seeds + bigas', 'bought from the truck, naglalako or sari-sari']]);
    var WG = Object.keys(cfg.money.wage).map(function (k) { return cfg.money.wage[k]; }), td = B.Store.today && B.Store.today.day === W.day ? B.Store.today : { wages: 0, tax: 0 }, M = cfg.money, K = cfg.kap;
    return GUIDE('Barangay fund: saan galing?', [['+ Allotment', '₱' + K.ira + ' every morning'], ['+ Tax', 'set in Barangay › Tax (today ₱' + (td.tax || 0) + ')'], ['− Building', 'every Build order costs ₱'], ['+ Demolish', 'part of the cost comes back'], ['− Wages', 'paid per job done (today ₱' + Math.round(td.wages || 0) + ')'], ['− Seeds', 'bought from the naglalako']]) +
      GUIDE('Family money: saan galing?', [['+ Wages', '₱' + Math.min.apply(null, WG) + '–' + Math.max.apply(null, WG) + ' per job (gather, build, farm)'], ['+ Selling', 'spare gulay + bigas sell to the truck'], ['− Gastos', '₱' + M.gastos + '/person/day from day ' + M.gastosFrom], ['− Sari-sari', 'bigas, delata, noodles'], ['Tip', 'more jobs = more wages. Farm early so there is food to sell.']]);
  }
  function hpop() {
    if (!HG || HG === 'money' || HG === 'morale') { elHP.style.display = HG === 'money' || HG === 'morale' ? 'block' : 'none'; }
    var h = '', st = W.stock, V = B.Villagers.list, k;
    function row(a, b, at) { return '<div class="hr"' + (at ? ' data-at="' + at + '"' : '') + '><span>' + a + '</span><b>' + b + '</b></div>'; }
    if (HG === 'pop') { h = '<h4>People</h4>' + V.map(function (v) { return row(faceI(v) + v.name, B.Villagers.label(v), v.x + ',' + v.y + ',v,' + v.id); }).join(''); }
    else if (HG === 'animals') { h = '<h4>Rescued animals</h4>' + B.Animals.list.map(function (a) { return row(animI(a) + a.name + ' <small>' + a.kind + '</small>', 'day ' + (a.born || 1), a.x + ',' + a.y + ',a,' + a.id); }).join(''); }
    else if (HG === 'mat') { h = '<h4>Materials</h4>' + row(stI('wood') + 'Wood', st.wood || 0) + row(stI('stone') + 'Stone', st.stone || 0) + row(stI('bamboo') + 'Bamboo', st.bamboo || 0) + row(stI('soil') + 'Lupa (soil)', st.soil || 0) + GUIDE('Saan galing?', [['Wood', 'Orders › Gather on trees'], ['Bamboo', 'Orders › Gather on kawayan'], ['Stone', 'Orders › Gather on rocks'], ['Lupa', 'Earthworks › Hukay (dig)'], ['Used by', 'walls, floors, furniture, bridges']]); }
    else if (HG === 'food') {
      var dd = B.Cook.days();
      h = '<h4>Food · ' + dd.toFixed(1) + ' days for ' + V.length + ' people</h4><h4>Cooked</h4>' + (B.Cook.pots.length ? B.Cook.pots.map(function (p) { return row(stI('food') + B.recipes[p.r].name + (p.fam ? ' · ' + B.House.name(p.fam) : ''), p.n + ' · spoils in ' + Math.max(0, Math.round((p.until - W.time) / (cfg.daySec / 24))) + 'h'); }).join('') : row('Nothing cooked', '—')) +
        (B.House.list.length ? '' : row('Cooks next', B.Cook.best() ? B.recipes[B.Cook.best()].name : 'nothing to cook')) +
        (B.Store.list().length ? row('At the sari-sari', 'bigas ' + B.Store.total('bigas') + ' · canned/noodles ' + (B.Store.total('delata') + B.Store.total('noodle'))) : '') +
        (B.House.list.length ? '<h4>Family pantries</h4>' + B.House.list.map(function (q, n) { var c = B.Cook.servings(n + 1); return row(q.name, c || B.Cook.best(n + 1) ? 'cooked ' + c + ' · bigas ' + (q.pantry.bigas || 0) + ' · gulay ' + (q.pantry.gulay || 0) + (q.pantry.food ? ' · canned ' + q.pantry.food : '') : 'nothing to cook'); }).join('') : '') +
        '<h4>' + (B.House.list.length ? 'Barangay stock' : 'Ingredients') + '</h4>' + row(stI('bigas') + 'Bigas', st.bigas || 0) + row(stI('gulay') + 'Gulay', st.gulay || 0) + row(stI('food') + 'Raw food (fruit)', st.food || 0) +
        '<h4>Rice on the way</h4>' + row(stI('palay') + 'Palay bundles (to thresh)', B.House.total('palay')) + row(stI('tuyo') + 'Drying on bilaran', W.objs.reduce(function (a, o) { return a + (o.type === 'bilaran' ? o.load || 0 : 0); }, 0)) + row(stI('tuyo') + 'Dry palay (to pound)', B.House.total('tuyo'));
      var F = B.Farm, any = 0; for (k in F.store) if (F.store[k]) { if (!any) h += '<h4>Harvested so far</h4>'; any = 1; h += row(cropI(k) + B.crops[k].name, F.store[k]); }
      h += GUIDE('Saan galing?', [['Fruit', 'Orders › Gather on mango, niyog, saging'], ['Gulay', 'Kama bed + Orders › Tanim'], ['Bigas', 'Palay › hampasan › bilaran › lusong, or the sari-sari / truck'], ['Seeds', 'kept from harvest, or bought from the naglalako (fund)'], ['Cooked', 'needs a kalan; spoils after a while']]);
      h += '<h4>Seeds</h4>' + B.cropOrder.filter(function (c) { return F.seeds[c]; }).map(function (c) { return row(cropI(c) + B.crops[c].name, F.seeds[c]); }).join('');
    } else if (HG === 'money') h = '<h4>Budget</h4>' + row(stI('money') + 'Barangay funds', '₱' + Math.round(W.budget).toLocaleString()) +
      (B.House.list.length && !cfg.oneFund ? '<h4>Family money</h4>' + B.House.list.map(function (q) { return row(q.name, '₱' + Math.floor(q.money)); }).join('') : '') +
      '<h4>Supplier truck</h4>' + row('Next visit', B.Store.on ? 'here now' : 'day ' + (B.Store.next + 1)) + moneyGuide();
    else if (HG === 'morale') h = '<h4>Morale</h4>' + V.slice().sort(function (a, b) { return a.mood - b.mood; }).map(function (v) { return row(faceI(v) + v.name, Math.round(v.mood * 100) + '%', v.x + ',' + v.y + ',v,' + v.id); }).join('');
    elHP.innerHTML = h; elHP.style.display = HG ? 'block' : 'none'; document.body.classList.toggle('hp', !!HG);
    var c = elRes.querySelector('.chip[data-g="' + HG + '"]');
    if (c) { var rc = c.getBoundingClientRect(); elHP.style.left = Math.max(8, Math.min(innerWidth - 268, rc.left + rc.width / 2 - 130)) + 'px'; elHP.style.top = (rc.bottom + 8) + 'px'; }
  }
  function hud() {
    var hr = B.Day.hour(), ph = B.Villagers.isNight() ? 'night' : hr < 11 ? 'morning' : hr < 14 ? 'noon' : hr < 17.5 ? 'afternoon' : 'evening';
    var c = '<b>' + T('day') + ' ' + W.day + ' · ' + B.Day.clock() + '</b><small>' + T(ph) + (S.speed ? '' : ' · ' + T('paused')) + '</small>';
    if (c !== lastClock) { elClock.innerHTML = c; lastClock = c; }
    var V = B.Villagers.list, mo = 0, q, ALWAYS = { wood: 1, stone: 1, bamboo: 1, food: 1 };
    for (q = 0; q < V.length; q++) mo += V[q].mood;
    // grouped chips: hover = name, click = breakdown (people, animals, materials, food, harvest)
    var st = W.stock, days = B.Cook.days(), mor = V.length ? Math.round(mo / V.length * 100) : 0;
    function chip(g, tip, inner, cls) { return '<span class="chip' + (HG === g ? ' on' : '') + (cls ? ' ' + cls : '') + '" data-g="' + g + '" data-tip="' + tip + '">' + inner + '</span>'; }
    function n(ico, v) { return ico + '<b>' + v + '</b>'; }
    var r = chip('money', T('budget'), n(ICO.money, Math.round(W.budget).toLocaleString())) +
      chip('pop', 'People', n(ICO.pop, V.length)) +
      chip('animals', 'Rescued animals', n(ICO.animals, B.Animals.list.length)) +
      chip('mat', 'Materials: wood · stone · bamboo', n(ICO.wood, st.wood || 0) + n(ICO.stone, st.stone || 0) + n(ICO.bamboo, st.bamboo || 0)) +
      chip('food', 'Food: days left (cooked + what the stock can cook)', n(ICO.food, (days >= 10 ? Math.round(days) : days.toFixed(1)) + 'd'), days < 1 ? 'bad' : days < 2 ? 'low' : '') +
      chip('morale', T('morale'), n(ICO.morale, mor + '%'), mor < 35 ? 'bad' : mor < 55 ? 'low' : 'ok') +
      '';
    var fp = S.fps + ' fps'; if (elFps.textContent !== fp) elFps.textContent = fp;
    if (r !== lastRes) { elRes.innerHTML = r; lastRes = r; }
    if (HG && (hpT -= 1 / 30) <= 0) { hpT = 0.5; hpop(); }
    if (mode === 'people' && (S.anim * 2 | 0) !== hud.pt) { hud.pt = S.anim * 2 | 0; refreshPeople(); }
    if (mode === 'barangay') refreshBrgy();
    var info = '';
    if (S.tool !== 'select') { B.Tools.fill(S); S.toolTag = B.Tools.summary(S); info = ''; }   // shown beside the cursor (draw.js)
    else if (S.tx >= 0) {
      var vv = B.Villagers.near(S.hx, S.hy, 0.7);
      var an = !vv && B.Animals.near(S.hx, S.hy, 0.6);
      info = vv ? vv.name + ' (click to inspect)' : an ? 'Rescued ' + B.Animals.KIND[an.kind].name.toLowerCase() + ' · free to roam' : describe(S.tx, S.ty);
    }
    if (info !== lastInfo) { elInfo.textContent = info; lastInfo = info; }
  }

  var acc = 0, last = performance.now(), frames = 0, fpsT = 0;
  // zoom-out floor follows this device: while zoomed out near the floor and the frame rate is low, the floor
  // creeps in (camera eases in with it); when it runs smooth again, the floor relaxes back toward cfg.zoomMin.
  var ZF = cfg.zoomFloor, slow = 0, smooth = 0;
  function zoomFloor(dt) {
    if (document.hidden) return;
    var near = cam.zoom <= cam.floor + 0.06;
    if (near && S.fps < ZF.lowFps) { slow += dt; smooth = 0; } else if (S.fps >= ZF.goodFps) { smooth += dt; slow = 0; } else { slow = smooth = 0; }
    if (slow >= ZF.slowSec) { cam.floor = Math.min(ZF.max, cam.floor + ZF.step); slow = 0; cam.ax = vw / 2; cam.ay = vh / 2; camera.clamp(vw, vh); }
    if (smooth >= ZF.smoothSec && cam.floor > cfg.zoomMin) { cam.floor = Math.max(cfg.zoomMin, cam.floor - ZF.step); smooth = 0; }
  }
  function frame(now) {
    var dt = Math.min((now - last) / 1000, cfg.maxFrameDt);
    last = now;
    toastTick(dt);
    if (S.speed) S.anim += dt;
    acc += dt * S.speed;
    var steps = 0;
    while (acc >= cfg.fixedDt && steps < 10) { update(cfg.fixedDt); acc -= cfg.fixedDt; steps++; }
    if (steps === 10) acc = 0;
    S.alpha = acc / cfg.fixedDt;
    camera.step(Math.min(dt, 0.1), S.keys, vw, vh);
    B.draw(ctx, vw, vh, dpr, S);
    B.Sound.tick(vw, vh);
    B.Panel.update(S);
    frames++; fpsT += dt;
    if (fpsT >= 0.5) { S.fps = Math.round(frames / fpsT); frames = 0; fpsT = 0; zoomFloor(0.5); B.gfxTick(0.5, S.fps); }
    hud(); actTick(); if (B.Tut) B.Tut.tick(dt); if (B.Party && S.speed) B.Party.tick(dt * S.speed);
    requestAnimationFrame(frame);
  }

  function spawnFolk() {
    if (W.map && !cfg.playtest) { B.Villagers.spawn(B.Family.pickOne(Math.random)); B.House.startOne(B.Villagers.list); if (B.Tut) B.Tut.start(); return; }   // L1 real start
    B.Villagers.spawn(); if (W.town) B.House.moveIn(B.Villagers.list, W.town.lots);
  }

  function boot(d) {
    W.init(cfg.seed);
    resize();
    var oldSize = d && d.w && d.w.t && d.w.t.length !== cfg.cols * cfg.rows; // save from the smaller map: start fresh
    if (d && d.w && d.w.t && !oldSize) {
      W.load(d.w);
      if (d.v && d.v.length) B.Villagers.load(d.v); else spawnFolk();
      B.Animals.load(d.a);
      cam.zoom = d.z || 1; cam.x = d.cx; cam.y = d.cy;
    } else {
      spawnFolk();
      camera.centerOn(cfg.startX, cfg.startY, vw, vh);
      if (oldSize) setTimeout(function () { toast('The world is bigger now · new barangay'); }, 500);
    }
    cam.tz = cam.zoom;
    camera.clamp(vw, vh);
    setMode('select'); S.tool = 'select';
    B.Select.sync(S);
    requestAnimationFrame(frame);
    if (B.Landing) B.Landing.init(d);
  }
  // new barangay on a baked map (old saves keep their painted map until this is used)
  function newGame(id) {
    B.clearNotes();
    if (B.mapPack) cfg.mapId = id || null;
    W.init(Math.floor(Math.random() * 1e9));
    spawnFolk(); B.Animals.reset();
    cam.zoom = cam.tz = 1; camera.centerOn(cfg.startX, cfg.startY, vw, vh); camera.clamp(vw, vh);
    S.sel.v = []; S.sel.o = []; S.sel.w = []; S.sel.t = []; B.Select.sync(S);
    setMode('select'); S.tool = 'select'; toast('New barangay: ' + (W.map ? W.map.name : 'classic map'));
  }
  B.snapshot = function () { return { w: W.save(), v: B.Villagers.save(), a: B.Animals.save(), z: cam.zoom, cx: cam.x, cy: cam.y }; };
  // load a save (landing screen slots); same path as boot()
  B.loadGame = function (d) {
    B.clearNotes(); W.init(cfg.seed); W.load(d.w);
    if (d.v && d.v.length) B.Villagers.load(d.v); else spawnFolk();
    B.Animals.load(d.a);
    cam.zoom = cam.tz = d.z || 1; cam.x = d.cx || 0; cam.y = d.cy || 0; camera.clamp(vw, vh);
    S.sel.v = []; S.sel.o = []; S.sel.w = []; S.sel.t = []; B.Select.sync(S);
    setMode('select'); S.tool = 'select';
  };
  var hot = window.claude && window.claude.hot;   // old one-slot save: read once at boot, moved into a landing slot

  B.state = S;
  B.update = update;
  B.setTool = setTool;
  B.startMove = startMove;
  B.newGame = newGame;
  if (hot && hot.ready) hot.ready(boot); else boot(null);
})(window.BRGY);
