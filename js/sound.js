// Sound, RimWorld-style: the listener is the camera, not a person. Light and ambient-first.
// Rules (from the sound research in the Project, claude/sound-research.md):
// - 2D beds (jungle day, night) follow time of day and how dense the trees are around the middle of the screen.
// - Tsismis = pixel gibberish voices per mood (made in code), alternating speakers, pitch per person.
// - The river is a "ribbon": its loudness and brightness follow the distance from the screen centre to the nearest water.
// - Zooming out muffles the world (one low-pass tied to zoom), like a camera rising.
// - Effects come from what is near the middle of the screen: full volume close in, softer and duller toward the edge,
//   silent off screen. Each play gets a little random pitch and volume so repeats don't sound the same.
// - Strikes (axe, hammer, shovel, pick, bamboo) play on the pose's strike frame, one hit each, from a small pool.
// - Ongoing chores (cooking, pump, bathing, laundry, sweeping, basketball) are sustained loops that follow the
//   nearest person doing them and stop when nobody is.
// - Game time drives game sounds: paused = no effects; wind, animal calls and music gaps run on game time.
// Responses are direct: level changes settle in ~0.1 s, only day/night and music fade slowly.
(function (B) {
  var cfg = B.cfg, W = B.World, cam = B.cam, TS = cfg.tile, COLS = cfg.cols, ROWS = cfg.rows, SC = cfg.sound;
  var ST = { on: true, master: 0.8, amb: 0.7, music: 0.35, sfx: 0.5 };
  try { var sv = JSON.parse(localStorage.getItem('brgy.audio') || 'null'); if (sv) for (var k in ST) if (sv[k] != null) ST[k] = sv[k]; } catch (e) {}
  var AC = null, bus = {}, buf = {}, asked = {}, loops = {}, live = 0, zoomLP = null;

  function start() {                                       // browsers allow audio only after a click or key press
    if (AC) { if (AC.state === 'suspended') AC.resume(); return; }
    var C = window.AudioContext || window.webkitAudioContext; if (!C) return;
    AC = new C();
    bus.master = AC.createGain(); bus.master.connect(AC.destination);
    zoomLP = AC.createBiquadFilter(); zoomLP.type = 'lowpass'; zoomLP.Q.value = 0.5; zoomLP.connect(bus.master);
    bus.amb = AC.createGain(); bus.amb.connect(bus.master);            // beds: not muffled by zoom (they are the "air")
    bus.world = AC.createGain(); bus.world.connect(zoomLP);           // river + effects: muffled when zoomed out
    bus.music = AC.createGain(); bus.music.connect(bus.master);
    bus.sfx = bus.world;
    apply(); ['amb-day-jungle', 'amb-night', 'amb-sapa'].forEach(get);
    ['chika', 'bulong', 'tawa', 'saya', 'inis', 'lungkot', 'gulat'].forEach(function (e) { for (var n = 1; n <= 3; n++) get('voice-' + e + '-' + n); });
  }
  window.addEventListener('pointerdown', start, true);
  window.addEventListener('keydown', start, true);
  document.addEventListener('visibilitychange', function () { if (AC) { if (document.hidden) AC.suspend(); else AC.resume(); } });

  function apply() {
    if (!AC) return;
    var t = AC.currentTime;
    bus.master.gain.setTargetAtTime(ST.on ? ST.master : 0, t, 0.03);
    bus.amb.gain.setTargetAtTime(ST.amb, t, 0.03); bus.music.gain.setTargetAtTime(ST.music, t, 0.03); bus.world.gain.setTargetAtTime(ST.sfx, t, 0.03);
  }
  function set(key, v) { ST[key] = v; apply(); try { localStorage.setItem('brgy.audio', JSON.stringify(ST)); } catch (e) {} }

  function get(name) {                                     // decoded buffer, or null while it loads
    if (buf[name]) return buf[name];
    if (!AC || asked[name]) return null;
    asked[name] = 1;
    fetch('snd/' + name + '.mp3').then(function (r) { return r.arrayBuffer(); })
      .then(function (a) { return AC.decodeAudioData(a); }).then(function (b) { buf[name] = b; }).catch(function () {});
    return null;
  }

  // ---- loops (beds, river, chore sustains, music): gain and brightness follow a target
  function loop(name, target, busName, tc, cutoff) {
    if (!AC) return;
    var L = loops[name];
    if (!L) {
      if (target < 0.005) return;
      L = loops[name] = { src: null, g: AC.createGain(), f: AC.createBiquadFilter(), cur: -1, cut: -1 };
      L.f.type = 'lowpass'; L.f.frequency.value = 20000; L.g.gain.value = 0; L.f.connect(L.g); L.g.connect(bus[busName || 'amb']);
    }
    if (!L.src) {
      if (target < 0.005) return;
      var b = get(name); if (!b) return;
      L.src = AC.createBufferSource(); L.src.buffer = b; L.src.loop = true; L.src.connect(L.f);
      L.src.start(0, Math.random() * b.duration); L.on = AC.currentTime;
    }
    if (Math.abs(target - L.cur) > 0.003) { L.g.gain.setTargetAtTime(target, AC.currentTime, tc || SC.tc); L.cur = target; }
    if (cutoff && Math.abs(cutoff - L.cut) > 50) { L.f.frequency.setTargetAtTime(cutoff, AC.currentTime, tc || SC.tc); L.cut = cutoff; }
    if (target < 0.005 && L.src && L.g.gain.value < 0.003) { L.src.stop(); L.src.disconnect(); L.src = null; }
  }
  // ---- one-shots, with random pitch/volume and a distance low-pass
  function one(name, vol, pan, busName, cutoff, jitter) {
    if (!AC || vol < 0.015 || AC.state !== 'running') return;
    busName = busName || 'sfx';
    if (busName === 'sfx' && live >= SC.maxSfx) return;
    var b = get(name); if (!b) return;
    var s = AC.createBufferSource(), g = AC.createGain(), f = AC.createBiquadFilter(), p = AC.createStereoPanner ? AC.createStereoPanner() : null;
    var j = jitter == null ? SC.jitter : jitter;
    s.buffer = b; s.playbackRate.value = 1 + (Math.random() * 2 - 1) * j;
    g.gain.value = vol * (1 - Math.random() * j * 2);
    f.type = 'lowpass'; f.frequency.value = cutoff || 20000;
    s.connect(f); f.connect(g);
    if (p) { p.pan.value = Math.max(-1, Math.min(1, pan || 0)); g.connect(p); p.connect(bus[busName]); } else g.connect(bus[busName]);
    if (busName === 'sfx') live++;
    s.onended = function () { if (busName === 'sfx') live--; s.disconnect(); f.disconnect(); g.disconnect(); if (p) p.disconnect(); };
    s.start();
  }
  function pool(base, n) { return base + '-' + (1 + ((Math.random() * n) | 0)); }

  // ---- the listener = middle of the screen
  var V = { cx: 0, cy: 0, vr: 10, zf: 1, cut: 20000 };
  function view(vw, vh) {
    V.cx = (cam.x + vw / 2 / cam.zoom) / TS; V.cy = (cam.y + vh / 2 / cam.zoom) / TS;
    V.vr = Math.max(4, Math.min(vw, vh) / 2 / cam.zoom / TS);
    V.zf = Math.max(SC.farFloor, Math.min(1, (cam.zoom - 0.3) / 0.9));
    V.cut = Math.exp(Math.log(SC.zoomCut[0]) + (Math.log(SC.zoomCut[1]) - Math.log(SC.zoomCut[0])) * Math.max(0, Math.min(1, (cam.zoom - 0.4) / 0.8)));
    if (zoomLP) zoomLP.frequency.setTargetAtTime(V.cut, AC.currentTime, SC.tc);
  }
  // distance model: full inside minR (fraction of the screen radius), falls to 0 at the screen edge (maxR)
  function dist(x, y) { var dx = x - V.cx, dy = y - V.cy; return Math.sqrt(dx * dx + dy * dy) / V.vr; }
  function near(x, y) {
    var d = dist(x, y);
    if (d <= SC.minR) return V.zf;
    if (d >= SC.maxR) return 0;
    var u = (d - SC.minR) / (SC.maxR - SC.minR); return Math.pow(1 - u, 2) * V.zf;
  }
  function dull(x, y) { var d = Math.min(1, dist(x, y) / SC.maxR); return Math.exp(Math.log(16000) + (Math.log(SC.edgeCut) - Math.log(16000)) * d); }
  function panOf(x) { return Math.max(-0.75, Math.min(0.75, (x - V.cx) / V.vr * 0.75)); }

  // ---- surroundings: tree density and distance to the nearest water (the river "ribbon"), 6x a second
  var envT = 0, jd = 0, wd = 99, bamboo = 0;
  function env() {
    var R = Math.max(6, Math.min(12, V.vr)), x0 = Math.max(0, Math.floor(V.cx - R)), x1 = Math.min(COLS - 1, Math.ceil(V.cx + R));
    var y0 = Math.max(0, Math.floor(V.cy - R)), y1 = Math.min(ROWS - 1, Math.ceil(V.cy + R)), x, y, i, j, n = 0, t = 0, bb = 0;
    for (y = y0; y <= y1; y += 2) for (x = x0; x <= x1; x += 2) {
      t++; j = W.resAt[y * COLS + x];
      if (j && !W.resGone[j - 1]) { n++; if (W.res[j - 1][0] === 'kawayan') bb++; }
    }
    jd = t ? Math.min(1, n / t * 2.2) : 0; bamboo = bb;
    var Rw = SC.waterReach, cx = Math.floor(V.cx), cy = Math.floor(V.cy), d, best = 99;
    for (y = Math.max(0, cy - Rw); y <= Math.min(ROWS - 1, cy + Rw); y++) for (x = Math.max(0, cx - Rw); x <= Math.min(COLS - 1, cx + Rw); x++) {
      if (W.terrain[y * COLS + x] !== W.T.WATER) continue;
      d = Math.hypot(x + 0.5 - V.cx, y + 0.5 - V.cy); if (d < best) best = d;
    }
    wd = best;
  }

  // ---- music: a piece now and then, long quiet gaps (game time), no repeat of the last piece.
  // Each piece belongs to a stretch of the day. When the clock leaves it, the piece fades out over half a game hour,
  // so at 4x it is gone in ~2 s and morning music never plays into the night. Dusk/dawn edges stay quiet.
  var WIN = { 'music-umaga': [4.5, 10.5], 'music-palengke': [6, 15], 'music-tanghali': [10, 19],
              'music-gabi': [18.6, 28.5], 'music-harana': [18.6, 24], 'music-ulan': [20, 28.5] };
  var M = { cur: null, t: SC.musicFirst, left: 0, last: '', fade: 0, after: -1, inT: 0 };
  // a time cue (rooster, chimes) hands over to music: the old piece fades, the new one rises as the cue rings out
  function cueThenMusic(sec) { if (M.cur) M.fade = 1; M.after = sec; M.cued = 1; }
  function inWin(m, h) { var w = WIN[m]; if (h < 4.5) h += 24; return h >= w[0] && h < w[1]; }
  function leftH(m, h) { var w = WIN[m]; if (h < 4.5) h += 24; return w[1] - h; }
  function pickMusic(h) {
    var L = Object.keys(WIN).filter(function (m) { return inWin(m, h) && leftH(m, h) >= SC.musicMinLeftH; });
    var c = L.filter(function (m) { return m !== M.last; }); if (!c.length) c = L;
    return c.length ? c[(Math.random() * c.length) | 0] : null;
  }
  function music(dtReal, dtGame, h, paused, speed) {
    var hr = cfg.daySec / 24;
    if (M.after >= 0 && !paused) { M.after -= dtReal; if (M.after < 0 && !M.cur) { M.t = 0; M.cued = 0; } }
    if (M.cur) {
      if (!paused) M.left -= dtReal;
      if (!M.fade && (!inWin(M.cur, h) || M.left <= 3)) M.fade = 1;       // out of its time of day, or its length is up
      if (M.fade) {
        var L = loops[M.cur];
        if (paused) { if (L && L.cur !== -1) { L.g.gain.cancelScheduledValues(AC.currentTime); L.g.gain.setValueAtTime(L.g.gain.value, AC.currentTime); L.cur = -1; } return; }  // hold the fade while paused
        loop(M.cur, 0, 'music', SC.musicFadeH * hr / speed / 3);  // fade measured in game time
        if (!L || L.g.gain.value < 0.004) { loop(M.cur, 0, 'music'); M.last = M.cur; M.cur = null; M.fade = 0; M.t = M.cued ? (M.after > 0 ? M.after * speed : 0) : SC.musicGap[0] + Math.random() * (SC.musicGap[1] - SC.musicGap[0]); M.cued = 0; }
      } else { M.inT += dtReal; loop(M.cur, paused ? 0.45 : 1, 'music', M.inT < 6 ? 4 : 1.2); }   // slow rise = crossfade out of the cue
    } else if ((M.t -= dtGame) <= 0) {
      M.cur = pickMusic(h);
      if (!M.cur) { M.t = hr / 4; return; }                    // nothing fits this hour (dusk, dawn): try again soon
      M.left = SC.musicLen[0] + Math.random() * (SC.musicLen[1] - SC.musicLen[0]); M.inT = 0; get(M.cur);
    }
  }

  // ---- what people and animals are doing
  var STRIKE = { chop: 2.2, terra: 1.8, build: 2.4, repair: 2.4 };          // same rates as the poses in draw.js pick()
  var HIT = { chop: ['hit-chop', 4], cut: ['hit-kawayan', 1], mine: ['hit-bato', 4], dig: ['hit-pala', 3], hammer: ['hit-pukpok', 4] };
  var SUST = { stove: 'loop-prito', kitchen: 'loop-prito', poso: 'loop-poso', balde: 'loop-buhos', inodoro: 'loop-buhos', kubeta: 'loop-buhos',
               labahan: 'loop-kusot', hoop: 'loop-bola', balon: 'loop-buhos' };
  var SUSTVOL = { 'loop-prito': 0.8, 'loop-poso': 0.9, 'loop-buhos': 0.8, 'loop-kusot': 0.8, 'loop-bola': 0.9, 'loop-walis': 0.7 };
  var CALL = { chicken: 'animal-manok', pig: 'animal-baboy', kalabaw: 'animal-kalabaw', goat: 'animal-kambing', duck: 'animal-itik' };
  var lastFr = {}, strikeN = {}, cool = {}, sus = {}, prevGone = null, prevRev = -1, windT = 30, gameNow = 0;
  function strikeKind(v) {
    if (v.kind === 'chop') { if (W.desig[v.ty * COLS + v.tx] === 2) return 'chop'; var k = W.resAt[v.ty * COLS + v.tx], job = k ? W.resKind(k - 1).job : 'chop'; return job === 'cut' ? 'cut' : job === 'mine' ? 'mine' : job === 'harvest' ? 'harvest' : 'chop'; }
    if (v.kind === 'terra') return v.tfk === 1 ? 'dig' : 'hammer';
    if (v.kind === 'farm') return v.fk === 1 || v.fk === 4 || v.fk === 6 ? 'dig' : v.fk === 5 ? 'chop' : 'cut';
    return 'hammer';
  }
  function people(anim, paused) {
    var vl = B.Villagers.list, i, v, g, rate, fr, sk, at, nm, key;
    for (nm in sus) sus[nm] = 0;
    for (i = 0; i < vl.length; i++) {
      v = vl[i]; if (v.ph !== 2 || v.inBed) continue;
      g = near(v.x, v.y); if (g <= 0) { lastFr[v.id] = -1; continue; }
      rate = v.kind === 'farm' ? (v.fk === 1 || v.fk === 4 || v.fk === 6 ? 1.8 : v.fk === 5 ? 2.2 : v.fk === 3 ? 1.4 : 0) : STRIKE[v.kind];   // planting has no strike
      if (rate) {                                              // one hit on each strike frame
        fr = Math.floor(anim * rate + v.id * 0.37) % 2;
        if (fr === 1 && lastFr[v.id] === 0) {
          sk = strikeKind(v);
          if (sk === 'harvest') { strikeN[v.id] = (strikeN[v.id] || 0) + 1; if (strikeN[v.id] % 4 === 1) one('gather-prutas', g * SC.sfxVol * 0.8, panOf(v.x), 'sfx', dull(v.x, v.y)); }
          else one(pool(HIT[sk][0], HIT[sk][1]), g * SC.hitVol, panOf(v.x), 'sfx', dull(v.x, v.y));
        }
        lastFr[v.id] = fr; continue;
      }
      nm = null;
      if (v.kind === 'sweep') nm = 'loop-walis';
      else if ((v.kind === 'need' || v.kind === 'work') && v.bid && (at = W.byId[v.bid])) nm = SUST[at.type];
      else if (v.kind === 'ilog') nm = 'loop-buhos';
      else if (v.kind === 'buy') { key = 'buy' + v.id; if ((cool[key] || 0) < gameNow) { cool[key] = gameNow + 12; one('sfx-coin-kaching', g * SC.sfxVol * 0.6, panOf(v.x), 'sfx', dull(v.x, v.y), 0.03); } }
      if (nm && g > (sus[nm] || 0)) { sus[nm] = g; sus[nm + '_x'] = v.x; }
    }
    for (nm in SUSTVOL) loop(nm, paused ? 0 : (sus[nm] || 0) * SUSTVOL[nm] * SC.sustVol, 'sfx', SC.tc);
    // trucks: diesel engine loop by distance (louder while driving), horn "beep beep" on arrival and on leaving
    var eng = 0;
    [B.Truck, B.Store].forEach(function (T) {
      if (!T || !T.on || !T.drv) return;
      var gv = near(T.x, T.y), mv = T.drv.moving ? 0.55 + 0.45 * Math.min(1, T.drv.sp / cfg.drive.speed) : 0.35;
      eng = Math.max(eng, gv * mv);
      if (T.honk) { T.honk = 0; if (!paused) one('sfx-horn-beep', Math.max(0.25, gv) * SC.sfxVol * SC.hornVol, panOf(T.x), 'sfx', dull(T.x, T.y), 0.03); }
    });
    loop('loop-truck', paused ? 0 : eng * SC.truckVol, 'sfx', 0.3);
  }
  // tsismis: two people standing close talk in pixel gibberish (claude/sound-babble.py), 2-4 lines back and forth.
  // What they sound like follows their moods; each person has their own pitch (men lower, kids higher, elders slower).
  var talk = [];                                               // the conversation playing now: {t, k, n, sp, emo}
  function voiceOf(v) {
    var r = B.Villagers.isKid(v) ? 1.35 : v.male ? 0.8 : 1.12;
    if (B.Villagers.isElder(v)) r *= 0.9;
    return r * (1 + ((v.id * 37) % 11 - 5) * 0.012);         // a little personal offset
  }
  function emoFor(m, kid) {
    var r = Math.random(), L = kid ? ['saya', 'tawa', 'chika', 'gulat'] : m > 0.7 ? ['chika', 'saya', 'tawa', 'bulong', 'gulat'] : m > 0.4 ? ['chika', 'bulong', 'bulong', 'tawa', 'gulat', 'chika'] : ['inis', 'lungkot', 'bulong', 'inis', 'chika'];
    return L[(r * L.length) | 0];
  }
  function say(v, emo) {
    var g = near(v.x, v.y); if (g < 0.05) return 0;
    var name = 'voice-' + emo + '-' + (1 + ((Math.random() * 3) | 0)), b = get(name);
    if (!b || !AC) return 0.6;
    var s = AC.createBufferSource(), gn = AC.createGain(), f = AC.createBiquadFilter(), p = AC.createStereoPanner ? AC.createStereoPanner() : null, rate = voiceOf(v);
    s.buffer = b; s.playbackRate.value = rate * (1 + (Math.random() * 2 - 1) * 0.03);
    gn.gain.value = g * SC.chatVol * (emo === 'bulong' ? 0.8 : 1);
    f.type = 'lowpass'; f.frequency.value = dull(v.x, v.y);
    s.connect(f); f.connect(gn);
    if (p) { p.pan.value = panOf(v.x); gn.connect(p); p.connect(bus.sfx); } else gn.connect(bus.sfx);
    s.onended = function () { s.disconnect(); f.disconnect(); gn.disconnect(); if (p) p.disconnect(); };
    s.start();
    return b.duration / rate;
  }
  function talkTick(now, paused) {                             // one conversation at a time; next line after this one ends
    if (!talk.length) return;
    if (paused) { talk.length = 0; return; }
    var c = talk[0]; if (c.t > now) return;
    var sp = c.sp[c.k % 2], d = say(sp, c.emo[c.k % 2]);
    if (++c.k >= c.n) { talk.length = 0; return; }
    c.t = now + d + SC.voiceGap[0] + Math.random() * (SC.voiceGap[1] - SC.voiceGap[0]);
  }
  function chatter() {
    if (cam.zoom < SC.chatZoom || (cool.chat || 0) > gameNow || talk.length) return;
    var vl = B.Villagers.list, i, j, v, a, g;
    for (i = 0; i < vl.length; i++) {
      v = vl[i]; if (v.ph === 2 || v.inBed || v.kind === 'sleep') continue;
      g = near(v.x, v.y); if (g < 0.2) continue;
      for (j = i + 1; j < vl.length; j++) {
        a = vl[j]; if (a.ph === 2 || a.inBed || a.kind === 'sleep') continue;
        if (Math.abs(a.x - v.x) < 1.8 && Math.abs(a.y - v.y) < 0.9) {
          var kid = B.Villagers.isKid(v) && B.Villagers.isKid(a), e1 = emoFor(((v.mood || 0.6) + (a.mood || 0.6)) / 2, kid), e2 = e1;
          if (e1 === 'gulat') e2 = 'chika'; else if (e1 === 'chika' && Math.random() < 0.3) e2 = 'tawa'; else if (e1 === 'bulong' && Math.random() < 0.3) e2 = 'gulat';
          talk.push({ t: AC.currentTime, k: 0, n: SC.voiceLines[0] + ((Math.random() * (SC.voiceLines[1] - SC.voiceLines[0] + 1)) | 0), sp: [v, a], emo: [e1, e2] });
          cool.chat = gameNow + SC.chatGap[0] + Math.random() * (SC.chatGap[1] - SC.chatGap[0]); return;
        }
      }
    }
  }
  function animals() {
    var al = B.Animals.list, i, a, key, g;
    for (i = 0; i < al.length; i++) {
      a = al[i]; key = 'a' + a.kind;
      if ((cool[key] || 0) > gameNow || Math.random() > 0.06) continue;
      g = near(a.x, a.y); if (g < 0.1) continue;
      cool[key] = gameNow + SC.animalGap[0] + Math.random() * (SC.animalGap[1] - SC.animalGap[0]);
      one(CALL[a.kind], g * SC.animalVol, panOf(a.x), 'sfx', dull(a.x, a.y));
    }
  }
  function treeFall() {
    if (!W.map || W.resRev === prevRev) return;
    if (prevGone && prevGone.length === W.resGone.length) for (var i = 0; i < W.resGone.length; i++) {
      if (!W.resGone[i] || prevGone[i]) continue;
      var kd = W.resKind(i); if (kd.job !== 'chop' || kd.keep) continue;
      var x = W.res[i][1] / 16, y = W.res[i][2] / 16, g = near(x, y);
      if (g > 0.02) one('tree-fall', g * SC.sfxVol, panOf(x), 'sfx', dull(x, y), 0.04);
    }
    prevGone = W.resGone.slice(); prevRev = W.resRev;
  }

  var last = 0, scanT = 0, lastHour = -1;
  function tick(vw, vh) {
    if (!AC || AC.state !== 'running') return;
    var S = B.state, now = AC.currentTime, dt = Math.min(0.25, now - last || 0); last = now;
    var paused = !S.speed, dtG = dt * (S.speed || 0); gameNow += dtG;
    view(vw, vh);
    var h = B.Day.hour();
    if ((envT -= dt) <= 0) { envT = 1 / 6; env(); }
    var day = h < 5 ? 0 : h < 6.5 ? (h - 5) / 1.5 : h < 18 ? 1 : h < 19 ? 1 - (h - 18) : 0;
    var bed = paused ? 0 : SC.ambVol * (0.45 + 0.55 * V.zf);                // paused: the world goes quiet too
    loop('amb-day-jungle', bed * day * (0.35 + 0.65 * jd));
    loop('amb-night', bed * (1 - day) * (0.5 + 0.5 * jd));
    var w = wd <= SC.riverMin ? 1 : wd >= SC.waterReach ? 0 : Math.pow(1 - (wd - SC.riverMin) / (SC.waterReach - SC.riverMin), 1.5);
    loop('amb-sapa', (paused ? 0 : SC.riverVol) * w * (0.35 + 0.65 * V.zf), 'world', SC.tc, SC.riverBright[0] + (SC.riverBright[1] - SC.riverBright[0]) * w);   // soft brook bed, never 'ear in the water'
    if (lastHour >= 0 && !paused) {                          // time-of-day cues when the hour is crossed
      if (lastHour < 5 && h >= 5) { one('cue-madaling-araw', SC.cueVol, -0.3, 'amb', 0, 0.02); cueThenMusic(2.5); }
      if (lastHour < 18 && h >= 18) one('cue-orasyon', SC.cueVol * 0.8, 0.2, 'amb', 0, 0);
      if (lastHour < 18.6 && h >= 18.6) { one('cue-gabi-chimes', SC.cueVol, 0, 'amb', 0, 0.02); cueThenMusic(3); }
    }
    lastHour = h;
    if ((windT -= dtG) <= 0) {                               // a breeze now and then (game time)
      windT = SC.windGap[0] + Math.random() * (SC.windGap[1] - SC.windGap[0]);
      var wn = bamboo > 2 && Math.random() < 0.35 ? 'wind-kawayan' : Math.random() < 0.8 ? 'wind-hangin' : 'wind-bugso';
      one(wn, SC.windVol * (0.5 + 0.5 * V.zf), Math.random() * 0.8 - 0.4, 'amb', 0, 0.05);
    }
    music(dt, dtG, h, paused, S.speed);
    if (!W.map) return;
    people(S.anim, paused);                                   // every frame: strikes must land on the frame
    talkTick(now, paused);
    if ((scanT -= dt) <= 0 && !paused) { scanT = 0.25; chatter(); animals(); treeFall(); }
  }
  function ui(name) { one(name, SC.uiVol, 0, 'amb', 0, 0.03); }
  B.Sound = { tick: tick, ui: ui, set: set, settings: ST, start: start, _loops: loops };
})(window.BRGY);
