(function (B) {
  var cfg = B.cfg, W = B.World, cam = B.cam, TS = cfg.tile, T = W.T, COLS = cfg.cols, OB = B.objects;
  var PA = B.Paint, P = cfg.pal, CH = PA.CH, SP = B.Sprites, KS = TS / B.atlas.ppt, hash = PA.hash, OS = B.objSprite, VSP = B.vsprite, VA = B.vart;
  var ORDER = [];
  var PV = [0, 0, 1, 1, 2, 2, 3, 3, 4, 5, 5, 6, 7, 8], PL = { d: null, k: 1, x: 0, y: 0 }, AL = null, DIRS = [[1, 0], [-1, 0], [0, 1], [0, -1]];
  var PREV = ['rgba(255,60,50,0.5)', 'rgba(80,255,120,0.4)', 'rgba(200,200,200,0.28)', 'rgba(255,170,40,0.5)'];   // 3 = placeable but can't afford

  var VC = B.Vec, ART = B.art, KV = TS / VC.PPT, WORKROOM = {};
  function useCount(S) {
    var vl = B.Villagers.list, i, v, b, k;
    for (k = 0; k < W.objs.length; k++) { W.objs[k].use = 0; W.objs[k].user = W.objs[k].keeper = W.objs[k].eat1 = W.objs[k].eat2 = null; }
    for (k in WORKROOM) WORKROOM[k] = 0;
    for (i = 0; i < vl.length; i++) {
      v = vl[i]; v.seat = false; if (v.ph !== 2 || !v.bid || v.kind === 'sleep') continue;
      b = W.byId[v.bid]; if (!b) continue;
      b.use++;
      if (b.type === 'hoop' && !b.user) b.user = v;
      if (b.type === 'duyan' && v.kind === 'need' && !(b.rot & 1) && !b.user) { b.user = v; v.seat = true; } // lies in the hammock
      if (v.kind === 'work' && b.type === 'store' && !b.rot && Math.floor(v.x) === b.x + 1 && Math.floor(v.y) === b.y - 1) b.keeper = v;
      if (v.kind === 'work') WORKROOM[b.room] = 1;
      if (v.kind === 'work' && b.type === 'wstore' && !b.rot && !b.keeper) { b.keeper = v; v.seat = true; }
      if (b.type === 'karinderya' || b.type === 'wkarinderya') { // vendor and two diners are drawn inside the stall
        if (v.kind === 'work' && !b.keeper) { b.keeper = v; v.seat = true; }
        else if (v.kind === 'need') { if (!b.eat1) { b.eat1 = v; v.seat = true; } else if (!b.eat2) { b.eat2 = v; v.seat = true; } }
      }
    }
  }
  function blit(ctx, cv) { ctx.drawImage(cv, -VC.PAD * KV, -VC.PAD * KV, cv.width * KV, cv.height * KV); }
  var FURN = B.furn, FI = new Image();
  FI.src = 'art/furniture.png';
  // ---- use poses (art/poses.png, claude/poses.py BAKE). pick() turns what a villager is doing into a pose, view and facing.
  var PO = B.poseArt, PI = new Image(), PIDX = {}, PK = { p: '', view: 0, face: 1, at: null, chair: null, rate: 1 };
  PI.src = PO.src; PO.names.forEach(function (n, i) { PIDX[n] = i; });
  var HEAVYP = { chop: 1, cut: 1, mine: 1, hammer: 1, floor: 1, cook: 1, carry: 1, harvest: 1 };
  var FIDGET = ['hips', 'scratch', 'cross', 'wave'], KIDPLAY = ['play', 'piko', 'patintero', 'tumbang'];
  var RES_POSE = { chop: 'chop', cut: 'cut', mine: 'mine', harvest: 'harvest' };
  function faceTo(v, tx, ty) {                                   // view + facing toward a point (tiles)
    var dx = tx - v.x, dy = ty - v.y;
    if (Math.abs(dx) > Math.abs(dy) * 1.2) { PK.view = 1; PK.face = dx > 0 ? 1 : -1; }
    else { PK.view = dy < 0 ? 2 : 0; PK.face = 1; }
  }
  function indoors(v) { var r = W.roomAt(Math.floor(v.x), Math.floor(v.y)); return !!(r && r.indoor); }
  function row(v) { return (VSP[v.name] || [-1])[0]; }
  function hour() { return B.Day.hour(); }
  // sun-following ground shadows for people and objects (cfg.shadow is set from the sky each frame)
  var SHD = cfg.shadow;
  function sunA() { return Math.min(1, SHD.a / 0.32); }
  function personShadow(ctx, vx, foot, k, small) {
    var a = sunA(), r = (small ? 4 : 5) * k; if (a <= 0.02) a = 0.35;              // night: a faint contact shadow only
    var len = Math.min(1.6, Math.hypot(SHD.x, SHD.y) / 40), dx = SHD.x / 56 * 4 * k, ang = Math.atan2(SHD.y * 0.35, SHD.x);
    ctx.globalAlpha = a; ctx.fillStyle = cfg.paint.shadow;
    ctx.beginPath(); ctx.ellipse(vx + (SHD.a > 0.02 ? dx : 0), foot, r * (SHD.a > 0.02 ? Math.max(1, len) : 1), 1.5 * k, SHD.a > 0.02 ? ang * 0.25 : 0, 0, 6.2832); ctx.fill();
    ctx.globalAlpha = 1;
  }
  B.personShadow = personShadow;
  function chatMate(v) {                                         // another adult standing around within reach: tsismis
    var l = B.Villagers.list, i, u;
    if (B.Villagers.isKid(v) || v.kind !== 'wander' || v.ph !== 2) return null;
    for (i = 0; i < l.length; i++) {
      u = l[i];
      if (u !== v && u.kind === 'wander' && u.ph === 2 && !B.Villagers.isKid(u) && !B.Villagers.stinky(u) && !B.Villagers.stinky(v) && Math.abs(u.x - v.x) < 1.8 && Math.abs(u.y - v.y) < 0.9) return u;
    }
    return null;
  }
  function pick(v) {
    var at = v.bid ? W.byId[v.bid] : null, k, r, u, slot, kid = B.Villagers.isKid(v);
    PK.p = ''; PK.at = at; PK.chair = null; PK.rate = 1.4; PK.view = 0; PK.face = 1; PK.water = 0;
    if (v.ph !== 2) return false;
    switch (v.kind) {
      case 'chop':
        k = W.resAt[v.ty * COLS + v.tx];
        if (k) { r = W.resBox(k - 1); faceTo(v, r[0] + r[2] / 2, r[1] + r[3] / 2); PK.p = W.desig[v.ty * COLS + v.tx] === 2 ? 'chop' : RES_POSE[W.resKind(k - 1).job] || 'chop'; }
        else { faceTo(v, v.tx + 0.5, v.ty + 0.5); PK.p = 'chop'; }
        PK.rate = 2.2; break;
      case 'farm': PK.view = 1; PK.face = v.id & 1 ? 1 : -1; PK.p = v.fk === 1 || v.fk === 4 || v.fk === 6 ? 'hoe' : v.fk === 2 ? 'plant' : v.fk === 5 ? 'chop' : 'reap'; PK.rate = v.fk === 5 ? 2.2 : v.fk === 1 || v.fk === 4 ? 1.8 : 1.4; break;
      case 'terra': faceTo(v, v.tx + 0.5, v.ty + 0.5); PK.p = v.tfk === 1 ? 'dig' : v.tfk === 2 ? 'tamp' : v.tfk === 4 ? 'floor' : 'hammer'; PK.rate = 1.8; break;
      case 'sweep': PK.p = 'sweep'; PK.rate = 2.2; break;
      case 'scoop': case 'bury': PK.p = 'dig'; PK.rate = 1.8; break;
      case 'alaga': var an = B.Animals.byId && B.Animals.byId(v.aid); if (an) faceTo(v, an.x, an.y); PK.p = isKidV(v) ? (Math.floor(v.t / 2) % 2 ? 'play' : 'pet') : (v.id % 3 === 0 ? 'feed' : 'pet'); PK.rate = 1.4; break;
      case 'pulot': PK.p = 'sweep'; PK.rate = 2.4; break;
      case 'sunog': PK.p = 'cook'; PK.rate = 1.6; break;
      case 'cook': if (at) faceTo(v, at.x + at.w / 2, at.y + at.h / 2); PK.p = 'cook'; PK.rate = 1.4; break;
      case 'rice': r = v.job2 && v.job2.kind; if (!r) return false; if (at) faceTo(v, at.x + at.w / 2, at.y + at.h / 2);
        PK.p = r === 'giik' ? 'thresh' : r === 'ipon' ? 'pasan' : r === 'kalaykay' ? 'rake' : (v.t % 4 < 2.6 ? 'pound' : 'winnow'); PK.rate = r === 'giik' || r === 'bayo' ? 1.8 : 1.2; break;
      case 'build': faceTo(v, v.tx + 0.5, v.ty + 0.5); PK.p = W.bp[v.ty * COLS + v.tx] === W.FLOOR ? 'floor' : 'hammer'; PK.rate = 2.4; break;
      case 'repair':
        if (v.rt === 0) faceTo(v, v.tx + 0.5, v.ty + 0.5); else if (at) faceTo(v, at.x + at.w / 2, at.y + at.h / 2);
        PK.p = 'hammer'; PK.rate = 2.4; break;
      case 'need': case 'work':
        if (!at && v.kind === 'need' && v.need === 'hunger') { PK.p = 'kamay'; break; }   // L1: eating by hand on the ground
        if (!at) return false;
        faceTo(v, at.x + at.w / 2, at.y + at.h / 2);
        k = at.type;
        if (k === 'table') { PK.p = 'eat'; PK.chair = 1; }
        else if (k === 'stove' || k === 'kitchen') PK.p = kid ? 'eat' : 'cook';
        else if (k === 'karaoke') PK.p = 'sing';
        else if (k === 'hoop') PK.p = 'shoot';
        else if (k === 'sampayan') PK.p = 'sampayan';
        else if (k === 'putikan' || k === 'laruan') PK.p = 'pet';
        else if (k === 'gulayan') PK.p = Math.floor(animT / 6 + v.id) % 2 ? 'water' : 'weed';
        else if (k === 'kainan') PK.p = 'feed';
        else if (k === 'balde') PK.p = 'bathe';
        else if (k === 'inodoro' || k === 'kubeta') PK.p = 'pour';
        else if (k === 'labahan') PK.p = 'scrub';
        else if (k === 'poso') { PK.p = 'pump'; PK.rate = 2; }
        else if (k === 'balon') PK.p = 'draw';
        else return false;
        break;
      case 'ilog': faceTo(v, v.wx + 0.5, v.wy + 0.5); PK.p = 'bathe'; break;
      case 'swim': PK.view = 0; PK.face = 1; PK.p = kid ? 'splash' : Math.floor(animT / 5 + v.id) % 3 ? 'swim' : 'wade'; PK.rate = PK.p === 'swim' ? 1.2 : 1.6; PK.water = 1; break;
      case 'buy': if (at) faceTo(v, at.x + at.w / 2, at.y + at.h / 2); PK.p = 'buy'; PK.rate = 0.8; break;
      case 'hang': if (!at) return false; faceTo(v, at.x + at.w / 2, at.y + at.h / 2); PK.p = 'sampayan'; PK.rate = 0.9; break;
      case 'sit':
        if (!at) return false;
        PK.chair = at; r = at.rot & 3;
        PK.view = r === 0 ? 0 : r === 2 ? 2 : 1; PK.face = r === 1 ? -1 : 1;
        PK.p = B.Villagers.isElder(v) || (hour() > 12 && hour() < 15 && v.id % 2) ? 'nap' : chatMate(v) || v.id % 3 === 0 ? 'sitchat' : 'sit';
        PK.rate = 0.7; break;
      case 'mano':
        u = B.Villagers.byId(v.partner); if (!u) return false;
        PK.view = 1; PK.face = u.x >= v.x ? 1 : -1; PK.p = kid ? 'mano_k' : 'mano_e'; PK.rate = 0.9; break;
      case 'play': if (!kid) return false; PK.p = KIDPLAY[v.id % 4]; PK.rate = 2; break;
      case 'wander':
        u = chatMate(v); slot = Math.floor((animT + v.id * 2.3) / 5);
        if (u) {
          PK.view = 1; PK.face = u.x >= v.x ? 1 : -1;
          PK.p = (v.id < u.id ? ['whisper', 'laugh', 'nguso'] : ['cross', 'laugh', 'hips'])[slot % 3]; PK.rate = 1.2; break;
        }
        if (slot % 3 === 0) return false;                        // a third of the time: just standing
        k = hour();
        if (k >= 6 && k < 8) PK.p = 'stretch';
        else if (k >= 11 && k < 14 && !indoors(v)) PK.p = 'fan';
        else if (row(v) === 9) PK.p = 'squat';                     // tambay
        else if (row(v) === 7 || row(v) === 11) PK.p = 'phone';    // marites, jejemon
        else PK.p = kid ? 'play' : FIDGET[(slot + v.id) % FIDGET.length];
        PK.rate = 1; break;
      default: return false;
    }
    if (kid && HEAVYP[PK.p]) return false;
    return PIDX[PK.p] !== undefined;
  }
  // thought bubble over a head for ~2 s out of every 14
  var BUBI = {}; PO.bubbles.forEach(function (n, i) { BUBI[n] = i; });
  function isKidV(v) { return v.age < 13; }
  function bubbleFor(v) {
    var t = (animT + v.id * 3.7) % 14, c = Math.floor((animT + v.id * 3.7) / 14);
    if (v.kind === 'alaga' && v.ph === 2 && v.t % 3 < 1.6) return BUBI.love;   // a heart while petting an animal
    if (t > 2.2 || v.inBed || v.down) return -1;
    if (v.n.hunger < 0.3) return BUBI.hungry;
    if (v.n.rest < 0.3 || v.kind === 'sit' && PK.p === 'nap') return BUBI.sleepy;
    if (v.kind === 'need' && PK.at && PK.at.type === 'karaoke') return BUBI.music;
    if (v.kind === 'mano' || v.kind === 'play' && c % 2) return BUBI.love;
    if (v.kind === 'wander' && v.ph === 2 && chatMate(v)) return [BUBI.what, BUBI.wow, BUBI.utang][c % 3];
    if (W.budget < 0 && c % 3 === 0) return BUBI.utang;
    var h = hour(); if (h >= 11 && h < 14 && c % 2 && !indoors(v)) return BUBI.hot;
    return -1;
  }
  function someoneBehind(o) {
    var l = B.Villagers.list, i, v;
    for (i = 0; i < l.length; i++) {
      v = l[i];
      if (v !== o.keeper && v.y < o.y && v.y > o.y - 4.5 && Math.abs(v.x - o.x - o.w / 2) < o.w / 2 + 0.5) return true;
    }
    return false;
  }
  var animT = 0;
  function drawNotes(ctx, o, sx, sy) {
    var i, ph, x, y;
    for (i = 0; i < 2; i++) {
      ph = (animT * 0.9 + i * 0.5 + o.id * 0.3) % 1; x = Math.round(sx + (i ? 30 : -6)); y = Math.round(sy - 26 - ph * 18);
      ctx.fillStyle = i ? '#e8b62c' : '#f4ecd2';
      ctx.fillRect(x, y + 10, 6, 4); ctx.fillRect(x + 4, y, 2, 12); ctx.fillRect(x + 6, y + 2, 4, 2);
    }
  }
  function shotPhase(o) { return (animT * 0.7 + o.id * 0.3) % 1; }
  function drawShot(ctx, o, sx, sy) {
    var ph = shotPhase(o), v = o.user;
    if (!v) return;
    var r = o.rot & 3, x0 = v.x * TS, x1 = sx + (r === 1 ? -4 : r === 3 ? 36 : 16), y0 = v.y * TS - 40, y1 = sy - 88;
    var x = x0 + (x1 - x0) * ph, y = y0 + (y1 - y0) * ph - Math.sin(ph * Math.PI) * 30;
    ctx.fillStyle = '#d96a28'; ctx.beginPath(); ctx.arc(x, y, 7, 0, 6.2832); ctx.fill();
    ctx.fillStyle = '#7a3a14'; ctx.fillRect(x - 7, y - 1, 14, 2); ctx.fillRect(x - 1, y - 7, 2, 14);
  }
  // the shopkeeper shows in the window: head and chest, cut off at the counter
  function drawKeeper(ctx, v, dx, dy) {
    var m = VSP[v.name] || [0, 0];
    if (!SP.villReady) return;
    v.ax = dx + 54; v.ay = dy + 50; v.off = true;                  // in the window: name sits just above the head
    ctx.save(); ctx.beginPath(); ctx.rect(dx + 6, dy + 58, 96, 30); ctx.clip();
    var fr = Math.floor(animT * 0.8 + v.id * 0.37) % 2, pk = PIDX.keep;
    if (PI.complete && pk !== undefined) ctx.drawImage(PI, (pk * 2 + fr) * PO.cw + PO.ox, m[0] * 3 * PO.ch + PO.oy, VA.w, VA.h, dx + 54 - 10 * VA.k, dy + 58, VA.w * VA.k, VA.h * VA.k);
    else ctx.drawImage(SP.vill, 8 * VA.w, m[0] * 3 * VA.h, VA.w, VA.h, dx + 54 - 10 * VA.k, dy + 58, VA.w * VA.k, VA.h * VA.k);
    ctx.restore();
  }
  // stall people: sit = on a stool side on (arg 1 faces left), n / s = table ends, vend = arg 0 front, 2 back, -1 / 1 side
  function stallPerson(ctx, v, p, x, y) {
    var m = VSP[v.name] || [0, 0], row = m[0] * 3, fx = 8 * VA.w, px = x + p[1] * 2, py = y + p[2] * 2;
    if (!SP.villReady) return;
    if (p[0] === 'sit') {
      ctx.save(); ctx.translate(px, py - 58); if (p[3]) { ctx.translate(40, 0); ctx.scale(-1, 1); }
      ctx.drawImage(SP.vill, fx, (row + 1) * VA.h, 20, 21, 0, 4, 40, 42);
      ctx.fillStyle = '#4e5aa0'; ctx.fillRect(16, 40, 18, 6);
      ctx.fillStyle = '#ddaa80'; ctx.fillRect(28, 46, 6, 8);
      ctx.fillStyle = '#3f7fa0'; ctx.fillRect(28, 54, 10, 4);
      ctx.restore();
    } else if (p[0] === 'n') ctx.drawImage(SP.vill, fx, row * VA.h, 20, 17, px, py - 44, 40, 34);
    else if (p[0] === 's') ctx.drawImage(SP.vill, fx, (row + 2) * VA.h, 20, 18, px, py - 44, 40, 36);
    else {
      ctx.save(); ctx.translate(px, py); if (p[3] === -1) ctx.scale(-1, 1);
      ctx.drawImage(SP.vill, fx, (row + (p[3] === 0 ? 0 : p[3] === 2 ? 2 : 1)) * VA.h, VA.w, VA.h, -20, -58, VA.w * 2, VA.h * 2);
      ctx.restore();
    }
  }
  function drawStall(ctx, o, fu) {
    var view = fu.stall[o.rot & 3], x = o.x * TS, y = o.y * TS, i, f, p, n = 0, who;
    ctx.imageSmoothingEnabled = false;
    for (i = 0; i < view.f.length; i++) {
      f = view.f[i];
      if (f) ctx.drawImage(FI, f[0], 0, f[1], f[2], x + f[4] * 2, y + f[3] * 2, f[1] * 2, f[2] * 2);
      if (i === 1 && o.sign && !(o.rot & 3)) drawSign(ctx, o, x, y);
      p = view.p[i];
      if (!p) continue;
      if (p[0] === 'vend') who = o.keeper;
      else who = n++ ? o.eat2 : o.eat1;
      if (who) stallPerson(ctx, who, p, x, y);
    }
    ctx.imageSmoothingEnabled = true;
    if (o.sel) { ctx.strokeStyle = '#ffd84a'; ctx.lineWidth = 3; ctx.strokeRect(x + 1, y + 1, o.w * TS - 2, o.h * TS - 2); }
  }
  function drawFurniture(ctx, o) {
    var fu = FURN[o.type], sx = o.x * TS, sy = o.y * TS;
    if (fu.stall) { drawStall(ctx, o, fu); return; }
    if (o.type === 'chair' && seated(o) && !o.drawNow) return;          // drawn under its sitter (drawPose)
    var r = o.rot & 3, fr = fu.f[fu.brands ? fu.brands * r + (o.id || 0) % fu.brands : fu.boards ? (r ? fu.boards + r - 1 : (o.id || 0) % fu.boards) : fu.variants ? fu.variants * r + (o.id || 0) % fu.variants : r + (fu.busy && o.use ? fu.busy : 0)];
    var dx = sx + (fr[4] || 0) * 2, dy = sy + (fr.length > 3 ? fr[3] : fu.dy) * 2;
    ctx.imageSmoothingEnabled = false;
    if ((fu.boards || fu.brands) && someoneBehind(o)) { // tall things go pale over people; the base stays solid
      var base = fu.cut || 22, cut = fr[2] - base, a0 = ctx.globalAlpha;
      ctx.globalAlpha = a0 * 0.4; ctx.drawImage(FI, fr[0], 0, fr[1], cut, dx, dy, fr[1] * 2, cut * 2);
      ctx.globalAlpha = a0; ctx.drawImage(FI, fr[0], cut, fr[1], base, dx, dy + cut * 2, fr[1] * 2, base * 2);
    } else ctx.drawImage(FI, fr[0], 0, fr[1], fr[2], dx, dy, fr[1] * 2, fr[2] * 2);
    if (o.keeper) drawKeeper(ctx, o.keeper, dx, dy);
    if (o.use && o.type === 'karaoke') drawNotes(ctx, o, sx, sy);
    if (o.use && o.type === 'hoop') drawShot(ctx, o, sx, sy);
    if (o.type === 'bed' && o.occ) drawSleeper(ctx, o.occ, o);
    ctx.imageSmoothingEnabled = true;
    if (o.hp < 0.5) { ctx.fillStyle = 'rgba(40,25,10,0.6)'; ctx.fillRect(sx + 6, sy + o.h * TS - 12, 8, 2); ctx.fillRect(sx + 12, sy + o.h * TS - 10, 8, 2); }
    if (o.sel) { ctx.strokeStyle = '#ffd84a'; ctx.lineWidth = 3; ctx.strokeRect(sx + 1, sy + 1, o.w * TS - 2, o.h * TS - 2); }
  }
  function drawObject(ctx, o, anim) {
    animT = anim;
    if (FURN[o.type] && FURN[o.type].yard) { B.Yard.obj(ctx, o, anim); return; }
    if (FURN[o.type]) { drawFurniture(ctx, o); return; }
    var def = ART[o.type], tr = !!(o.rot & 1), sx = o.x * TS, sy = o.y * TS, i, p, cv, n, sh = def.sh, ox = Math.max(-14, Math.min(14, SHD.x * 0.62)), oy = Math.max(2, Math.min(12, SHD.y * 0.88)), g, use = o.use;
    ctx.fillStyle = cfg.paint.shadow; ctx.globalAlpha = Math.max(0.25, sunA());
    for (i = 0; i < sh.length; i++) {
      g = sh[i];
      if (tr) ctx.fillRect(sx + g[1] * TS + ox, sy + g[0] * TS + oy, g[3] * TS, g[2] * TS);
      else ctx.fillRect(sx + g[0] * TS + ox, sy + g[1] * TS + oy, g[2] * TS, g[3] * TS);
    }
    ctx.globalAlpha = 1;
    ctx.save(); ctx.translate(sx, sy);
    cv = VC.layer(o.type, tr, 0); if (cv) blit(ctx, cv);
    {
      for (i = 0; i < def.props.length; i++) {
        p = def.props[i], n = p.kind === 2 ? 0 : use;
        if (p.name === 'goods' && o.type === 'shelf') n = WORKROOM[o.room] ? 1 : 0;
        if (p.name === 'goods' && o.type === 'counter') n = use;
        if (n >= p.min) blit(ctx, VC.prop(o.type, tr, p));
      }
      if (def.fx && use >= def.fx.min) {
        var fx = def.fx, fxx = (tr ? fx.y : fx.x) * TS, fxy = (tr ? fx.x : fx.y) * TS, ph = (anim * 1.4 + o.x * 0.7) % 1;
        if (fx.kind === 'steam') { ctx.fillStyle = 'rgba(245,245,240,' + (0.5 - ph * 0.45).toFixed(2) + ')'; ctx.beginPath(); ctx.arc(fxx + Math.sin(ph * 9) * 3, fxy - ph * 16, 3 + ph * 4, 0, 6.2832); ctx.fill(); }
        else { ctx.fillStyle = 'rgba(31,52,70,' + (0.9 - ph * 0.8).toFixed(2) + ')'; ctx.fillRect(fxx - 14 + ph * 28, fxy - ph * 14, 4, 4); ctx.fillRect(fxx - 8 + ph * 12, fxy - ph * 20, 4, 4); }
      }
    }
    ctx.restore();
    if (o.hp < 0.9) { ctx.fillStyle = 'rgba(40,25,10,' + ((1 - o.hp) * 0.3).toFixed(2) + ')'; ctx.fillRect(sx + 3, sy + 3, o.w * TS - 6, o.h * TS - 6); }
    if (o.sel) { ctx.strokeStyle = '#ffd84a'; ctx.lineWidth = 3; ctx.strokeRect(sx + 1, sy + 1, o.w * TS - 2, o.h * TS - 2); }
  }
  // sleeper on the papag: head on the pillow, under the household's kumot (art/kumot.png, study-kumot.py)
  var KU = new Image();
  KU.src = 'art/kumot.png';
  function drawSleeper(ctx, v, b) {
    var x = b.x * TS, y = b.y * TS, m = VSP[v.name], col = ((v.fam || 1) - 1) % 3, r = b.rot & 3;
    ctx.save();
    if (r & 1) { // sideways: head left (3), mirrored for head right (1)
      if (r === 1) { ctx.translate(x + 64, y - 8); ctx.scale(-1, 1); } else ctx.translate(x, y - 8);
      ctx.drawImage(KU, col * 32, 46, 32, 24, 0, -12, 64, 48);
      if (m) { ctx.save(); ctx.translate(4, 28); ctx.rotate(-Math.PI / 2); ctx.drawImage(KU, m[0] * 14, 36, 14, 10, 0, 0, 28, 20); ctx.restore(); }
    } else if (r === 2) { // head at the near end: kumot flipped
      if (m) { ctx.save(); ctx.translate(x + 30, y + 56); ctx.rotate(Math.PI); ctx.drawImage(KU, m[0] * 14, 36, 14, 10, 0, 0, 28, 20); ctx.restore(); } // chin toward the body
      ctx.translate(x, y + 66); ctx.scale(1, -1); ctx.drawImage(KU, col * 16, 0, 16, 36, 0, 0, 32, 72);
    } else {
      if (m) ctx.drawImage(KU, m[0] * 14, 36, 14, 10, x + 2, y + 2, 28, 20); // head, eyes closed
      ctx.drawImage(KU, col * 16, 0, 16, 36, x, y - 8, 32, 72);
    }
    ctx.restore();
  }

  // no bed: on the bare floor, on the side, knees bent (art/floorsleep.png, one row per villager)
  var FL = new Image();
  FL.src = 'art/floorsleep.png';
  function drawFloorSleeper(ctx, v) {
    var m = VSP[v.name] || [0, 0];
    ctx.imageSmoothingEnabled = false;
    ctx.drawImage(FL, 0, m[0] * 24, 36, 24, (v.x - 1) * TS - 4, (v.y - 0.5) * TS - 12, 72, 48);
    ctx.imageSmoothingEnabled = true;
  }
  // 3x5 sign letters, one row per 3 bits (N is 4 wide)
  var GL = { A: '010101111101101', B: '110101110101110', C: '111100100100111', D: '110101101101110', E: '111100110100111', F: '111100110100100',
    G: '011100101101011', H: '101101111101101', I: '111010010010111', J: '001001001101010', K: '101101110101101', L: '100100100100111',
    M: '101111111101101', N: '10011101101110011001', O: '111101101101111', P: '110101110100100', R: '110101110101101', S: '111100111001111',
    T: '111010010010010', U: '101101101101111', V: '101101101101010', Y: '101101010010010', Z: '111001010100111', "'": '010010000000000',
    2: '110001010100111', 3: '110001010001110', 4: '101101111001001', 5: '111100110001110', 6: '011100111101111' };
  var TXT = {};
  function glyphW(c) { return GL[c] ? GL[c].length / 5 : 2; }
  function textImg(s, color) {
    var key = color + s, cv = TXT[key], g, i, j, x = 0, w = 0, c, n;
    if (cv) return cv;
    for (i = 0; i < s.length; i++) w += glyphW(s[i]) + 1;
    cv = TXT[key] = document.createElement('canvas'); cv.width = w - 1; cv.height = 5;
    g = cv.getContext('2d'); g.fillStyle = color;
    for (i = 0; i < s.length; i++) {
      c = GL[s[i]]; n = glyphW(s[i]);
      if (c) for (j = 0; j < c.length; j++) if (c[j] === '1') g.fillRect(x + j % n, (j / n) | 0, 1, 1);
      x += n + 1;
    }
    return cv;
  }
  // front face only: the stall has a hanging name board, the wall version has owner and kind on the big sign
  function drawSign(ctx, o, x, y) {
    var t = textImg(o.sign[0], '#c9362b'), w, bx, k;
    if (o.type === 'karinderya') {
      w = t.width + 8; bx = x + (32 - (w >> 1)) * 2;
      ctx.fillStyle = '#55291f'; ctx.fillRect(bx, y - 34, w * 2, 20);
      ctx.fillStyle = '#f4ecd2'; ctx.fillRect(bx + 2, y - 32, w * 2 - 4, 16);
      ctx.drawImage(t, x + (32 - (t.width >> 1)) * 2, y - 28, t.width * 2, 10);
    } else {
      k = textImg(o.sign[1], '#2f5f86');
      ctx.drawImage(t, x + (32 - (t.width >> 1)) * 2, y - 66, t.width * 2, 10);
      ctx.drawImage(k, x + (32 - (k.width >> 1)) * 2, y - 52, k.width * 2, 10);
    }
  }
  function drawVillager(ctx, v, vi, vx, vy) {
    var m = VSP[v.name] || [vi % 12, 0], urgent = v.n.hunger < 0.2 || v.n.rest < 0.2 || v.n.fun < 0.2;
    var foot = vy + TS * 0.3, k = VA.k, f, view;
    v.ax = vx; v.ay = foot; v.off = false;                          // where the body is drawn: name, ring and clicks use it
    if (v.inBed || v.seat) return; // drawn with the bed or the stall
    if (v.down) return drawFloorSleeper(ctx, v);
    if (!SP.villReady) {
      PA.dab(ctx, vx, vy, TS * 0.36, TS * 0.5, 0, v.color, 1); PA.dab(ctx, vx, vy - TS * 0.2, TS * 0.34, TS * 0.32, 0, P.skin, 1);
      return;
    }
    f = v.ph === 1 ? Math.floor(v.walked / (m[1] ? VA.kidStride : VA.stride)) % 8 : 8;
    view = v.ph === 1 ? v.view : 0; // standing villagers face the camera
    var at = v.ph === 2 && v.bid ? W.byId[v.bid] : null, face = 1, jump = 0;
    if (at && at.keeper === v) return; // drawn in the store window
    if (B.Villagers.stinky(v)) {                                    // stink lines: wavy, rising above the head
      ctx.fillStyle = 'rgba(120,140,70,0.75)';
      for (var si = 0; si < 3; si++) {
        var ph = (animT * 0.8 + si / 3 + v.id * 0.21) % 1, sxp = vx + (si - 1) * 7 * k / 2;
        for (var sj = 0; sj < 4; sj++) ctx.fillRect(Math.round(sxp + Math.sin(ph * 6 + sj) * k), Math.round(foot - (m[1] ? 30 : 36) * k - ph * 8 * k - sj * k * 1.5), k, k);
      }
    }
    if (PI.complete && pick(v)) return drawPose(ctx, v, m, vx, foot, k, urgent);
    if (at) {
      if (at.type === 'hoop' || at.type === 'karaoke') { view = at.rot & 1 ? 1 : at.rot ? 0 : 2; face = at.rot === 3 ? -1 : 1; if (at.type === 'hoop') jump = Math.max(0, Math.sin(shotPhase(at) * 12.566)) * 4 * k; }
      else if (at.type === 'store' && at.rot) { view = at.rot === 2 ? 2 : 1; face = at.rot === 3 ? 1 : -1; }
    }
    personShadow(ctx, vx, foot, k, m[1]);
    var hop = v.kind === 'play' && v.ph === 2 ? Math.abs(Math.sin(v.t * 9)) * 5 * k : 0; // shadow stays down
    ctx.save(); ctx.translate(Math.round(vx), Math.round(foot - hop - jump)); ctx.scale(view === 1 ? (at ? face : v.flip) : 1, 1);
    ctx.imageSmoothingEnabled = false;
    ctx.drawImage(SP.vill, f * VA.w, (m[0] * 3 + view) * VA.h, VA.w, VA.h, -10 * k, -28 * k, VA.w * k, VA.h * k);
    ctx.restore();
    if (v.kind === 'bury' && v.ph === 1) {                    // carrying the poop on the pala to the hukay
      ctx.fillStyle = '#8a8a86'; ctx.fillRect(Math.round(vx + 14 * k), Math.round(foot - 12 * k), 5 * k, 2 * k);
      ctx.fillStyle = '#5a3a1e'; ctx.fillRect(Math.round(vx + 15 * k), Math.round(foot - 14 * k), 3 * k, 2 * k);
    }
    var bj = PI.complete ? bubbleFor(v) : -1;
    if (bj >= 0) { ctx.imageSmoothingEnabled = false; ctx.drawImage(PI, bj * PO.bubbleW, PO.bubbleY, 13, 13, Math.round(vx + 2 * k), Math.round(foot - (m[1] ? 34 : 42) * k), 13 * k, 13 * k); }
    else if (urgent) PA.dab(ctx, vx, foot - (m[1] ? 22 : 28) * k, 5, 5, 0, '#ff3b30', 1);
  }

  function seated(o) { var u = o.sitter && B.Villagers.byId(o.sitter); return !!(u && u.kind === 'sit' && u.ph === 2 && u.bid === o.id); }
  function drawPose(ctx, v, m, vx, foot, k, urgent) {
    var fr = Math.floor(animT * PK.rate + v.id * 0.37) % 2, pi = PIDX[PK.p], c, fx, hopY = 0, bi;
    if (PK.chair && PK.chair !== 1) {                               // on the monobloc: chair first, then the sitter
      PK.chair.drawNow = true; drawFurniture(ctx, PK.chair); PK.chair.drawNow = false;
      vx = (PK.chair.x + 0.5) * TS; foot = PK.chair.y * TS + TS * 0.8;
    }
    else if (PK.chair === 1) {                                   // eating at the table: a monobloc under them, turned to the table
      c = FURN.chair.f[(PK.view === 0 ? 0 : PK.view === 2 ? 2 : PK.face > 0 ? 3 : 1) * 3 + v.id % 3];
      if (FI.complete) ctx.drawImage(FI, c[0], 0, c[1], c[2], Math.floor(v.x) * TS + c[4] * 2, Math.floor(v.y) * TS + c[3] * 2, c[1] * 2, c[2] * 2);
      vx = (Math.floor(v.x) + 0.5) * TS; foot = Math.floor(v.y) * TS + TS * 0.8;
    }
    v.ax = vx; v.ay = foot; v.off = !!PK.chair;
    if (PK.water) return drawSwim(ctx, v, m, k, fr, pi);
    if (PK.p === 'play') hopY = Math.abs(Math.sin(v.t * 9)) * 5 * k;
    personShadow(ctx, vx, foot, k, m[1]);
    ctx.save(); ctx.translate(Math.round(vx), Math.round(foot - hopY)); ctx.scale(PK.view === 1 ? PK.face : 1, 1);
    ctx.imageSmoothingEnabled = false;
    ctx.drawImage(PI, (pi * 2 + fr) * PO.cw, (m[0] * 3 + PK.view) * PO.ch, PO.cw, PO.ch, -(10 + PO.ox) * k, -(28 + PO.oy) * k, PO.cw * k, PO.ch * k);
    ctx.restore();
    bi = bubbleFor(v);
    if (bi >= 0) { ctx.imageSmoothingEnabled = false; ctx.drawImage(PI, bi * PO.bubbleW, PO.bubbleY, 13, 13, Math.round(vx + 2 * k), Math.round(foot - (m[1] ? 34 : 42) * k), 13 * k, 13 * k); }
    else if (urgent) PA.dab(ctx, vx, foot - (m[1] ? 22 : 28) * k, 5, 5, 0, '#ff3b30', 1);
  }

  // a swimmer: drawn on the water tile next to their bank spot, cut at the waterline (deeper for adults), ripple ring
  function drawSwim(ctx, v, m, k, fr, pi) {
    var kid = m[1], wx = (v.wx + 0.5 + Math.sin(animT * 0.6 + v.id) * 0.15) * TS, foot = (v.wy + 0.7) * TS, depth = (kid ? 8 : PK.p === 'swim' ? 13 : 9) * k, wl = foot - depth;
    v.ax = wx; v.ay = wl; v.off = true;                              // name right under the waterline
    ctx.save(); ctx.beginPath(); ctx.rect(wx - 30 * k, foot - 60 * k, 60 * k, 60 * k - depth); ctx.clip();
    ctx.imageSmoothingEnabled = false;
    ctx.drawImage(PI, (pi * 2 + fr) * PO.cw, (m[0] * 3) * PO.ch, PO.cw, PO.ch, wx - (10 + PO.ox) * k, foot - (28 + PO.oy) * k, PO.cw * k, PO.ch * k);
    ctx.restore();
    ctx.fillStyle = 'rgba(214,232,226,0.85)'; ctx.fillRect(Math.round(wx - 7 * k), Math.round(wl), 14 * k, k);
    ctx.fillStyle = 'rgba(214,232,226,0.45)'; ctx.fillRect(Math.round(wx - 9 * k + (fr ? k : 0)), Math.round(wl + k), 18 * k, k);
    if (kid && fr) { ctx.fillStyle = '#eef6f2'; for (var q = 0; q < 4; q++) ctx.fillRect(Math.round(wx + (q * 5 - 8) * k), Math.round(wl - (3 + (q % 2) * 3) * k), k, k); }
  }
  // the carried object rides above the villager's head, half size
  function drawCarried(ctx, v, vx, vy, anim) {
    var m = W.moveOf(v.bid);
    if (!m || !m.carried) return;
    var o = m.obj;
    ctx.save(); ctx.translate(vx - o.w * TS / 4, vy - TS * 1.45 - o.h * TS / 2); ctx.scale(0.5, 0.5); ctx.translate(-o.x * TS, -o.y * TS);
    o.sel = false; o.occ = null; o.use = 0;
    drawObject(ctx, o, anim);
    ctx.restore();
  }
  // pending moves: faint object at the new spot, dashed line from where it is now
  function drawMoves(ctx, anim) {
    var i, m, g = B.Tools.ghost2, o;
    for (i = 0; i < W.moves.length; i++) {
      m = W.moves[i]; o = m.obj;
      g.id = o.id; g.type = o.type; g.x = m.x; g.y = m.y; g.w = m.w; g.h = m.h; g.rot = m.rot; g.hp = 1;
      ctx.globalAlpha = 0.35; drawObject(ctx, g, anim); ctx.globalAlpha = 1;
      ctx.strokeStyle = '#ffd84a'; ctx.lineWidth = 2; ctx.setLineDash([6, 4]);
      ctx.strokeRect(m.x * TS + 1, m.y * TS + 1, m.w * TS - 2, m.h * TS - 2);
      if (!m.carried) { ctx.beginPath(); ctx.moveTo((o.x + o.w / 2) * TS, (o.y + o.h / 2) * TS); ctx.lineTo((m.x + m.w / 2) * TS, (m.y + m.h / 2) * TS); ctx.stroke(); }
      ctx.setLineDash([]);
    }
  }

  function drawAlive(ctx, S, anim, x0, y0, x1, y1) {
    var x, y, i, q, n, h, r, px, py, d, dir, nx, ny, ph, ax = Math.max(0, x0 - 1), ay = Math.max(0, y0 - 1), bx = Math.min(cfg.cols, x1 + 1), by = Math.min(cfg.rows, y1 + 1);
    if (!AL) AL = { tuft: SP.list('decal', 'tuft'), tall: SP.list('decal', 'tall'), reed: SP.list('decal', 'reed'), flower: SP.list('decal', 'flower'), ripple: SP.list('decal', 'ripple'), foam: SP.list('decal', 'foam'), lily: SP.list('decal', 'lily') };
    function dd(k, j) { return SP.get('decal', AL[k][j]); }
    var zoom = cam.zoom, lod = Math.max(0.12, Math.min(1, (zoom - 0.35) / 0.65)), rotOn = zoom >= 1;
    function sway(d, wx, wy, k, ang) { SP.stand(ctx, d, wx, wy, k, rotOn ? ang : 0); }
    for (y = ay; y < by; y++) {
      for (x = ax; x < bx; x++) {
        i = y * COLS + x; px = x * TS; py = y * TS;
        if (W.terrain[i] === T.WATER) {
          for (q = 0; q < (zoom > 0.8 ? 2 : 1); q++) {
            ph = (anim * (q ? 0.07 : 0.1) + hash(x, y, 300 + q)) % 1;
            d = dd('ripple', (hash(x, y, 310 + q) * AL.ripple.length) | 0);
            ctx.globalAlpha = S.alive ? Math.sin(ph * 3.1416) * 0.85 : 0.5;
            ctx.drawImage(SP.img, d.x, d.y, d.w, d.h, px + (ph * 1.4 - 0.2) * TS - d.w * KS * 0.45, py + (0.15 + 0.7 * hash(x, y, 320 + q)) * TS - d.h * KS * 0.45, d.w * KS * 0.9, d.h * KS * 0.9);
          }
          ctx.globalAlpha = 1;
          n = 0;
          for (dir = 0; dir < 4; dir++) {
            nx = x + DIRS[dir][0]; ny = y + DIRS[dir][1];
            if (nx < 0 || ny < 0 || nx >= COLS || ny >= cfg.rows || W.terrain[ny * COLS + nx] === T.WATER) continue;
            n++;
            d = dd('foam', (hash(x, y, 340 + dir) * AL.foam.length) | 0);
            var lap = Math.sin(anim * 1.5 + hash(x, y, 350 + dir) * 6.28);
            ctx.save();
            ctx.globalAlpha = 0.5 + 0.35 * lap;
            ctx.translate(px + TS / 2 + DIRS[dir][0] * (TS / 2 - 1 - lap * 1.5), py + TS / 2 + DIRS[dir][1] * (TS / 2 - 1 - lap * 1.5));
            if (dir < 2) ctx.rotate(1.5708);
            ctx.drawImage(SP.img, d.x, d.y, d.w, d.h, -d.w * KS * 0.45, -d.h * KS * 0.45, d.w * KS * 0.9, d.h * KS * 0.9);
            ctx.restore();
          }
          if (!n && hash(x, y, 360) < 0.07) {
            d = dd('lily', (hash(x, y, 361) * AL.lily.length) | 0);
            ctx.save(); ctx.translate(px + TS * (0.3 + 0.4 * hash(x, y, 362)), py + TS * (0.3 + 0.4 * hash(x, y, 363)));
            ctx.rotate(Math.sin(anim * 0.7 + hash(x, y, 364) * 6) * 0.06); var bs = 1 + 0.03 * Math.sin(anim * 1.3 + x);
            ctx.drawImage(SP.img, d.x, d.y, d.w, d.h, -d.w * KS * 0.4 * bs, -d.h * KS * 0.4 * bs, d.w * KS * 0.8 * bs, d.h * KS * 0.8 * bs);
            ctx.restore();
          }
          ctx.globalAlpha = 1;
          continue;
        }
        if (W.terrain[i] !== T.GRASS || W.floor[i] || W.wall[i] || W.objAt[i]) continue;
        // reeds on the shore
        if (hash(x, y, 330) < 0.6) {
          for (dir = 0; dir < 4; dir++) {
            nx = x + DIRS[dir][0]; ny = y + DIRS[dir][1];
            if (nx >= 0 && ny >= 0 && nx < COLS && ny < cfg.rows && W.terrain[ny * COLS + nx] === T.WATER) {
              d = dd('reed', (hash(x, y, 331) * AL.reed.length) | 0);
              sway(d, px + TS * (0.3 + 0.4 * hash(x, y, 332)), py + TS * 0.95, KS * 0.85, Math.sin(anim * 1.3 + x * 0.5 + y * 0.3) * 0.05);
              break;
            }
          }
        }
        r = hash(x, y, 340 + 7);
        h = hash(x, y, 341 + 7);
        if (r > 0.52 * lod) continue;
        r /= lod;
        var wx = px + TS * (0.15 + 0.7 * hash(x, y, 342)), wy = py + TS * (0.4 + 0.55 * hash(x, y, 343)), kk = KS * (0.8 + 0.4 * hash(x, y, 344));
        var ang = Math.sin(anim * 1.5 + x * 0.45 + y * 0.27 + h * 3) * 0.07 + Math.sin(anim * 0.5 + (x + y) * 0.12) * 0.03;
        if (r < 0.38) d = dd('tuft', (h * AL.tuft.length) | 0);
        else if (r < 0.46) d = dd('tall', (h * AL.tall.length) | 0);
        else { d = dd('flower', (h * AL.flower.length) | 0); ang *= 1.6; kk *= 0.9; }
        sway(d, wx, wy, kk, ang);
      }
    }
  }

  function render(ctx, vw, vh, dpr, S) {
    var zoom = cam.zoom, x, y, i, k, tiles = B.Tools;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.fillStyle = '#1d2a1f';
    ctx.fillRect(0, 0, vw * dpr, vh * dpr);
    ctx.setTransform(dpr * zoom, 0, 0, dpr * zoom, -cam.x * dpr * zoom, -cam.y * dpr * zoom);

    var x0 = Math.max(0, Math.floor(cam.x / TS)), y0 = Math.max(0, Math.floor(cam.y / TS));
    var x1 = Math.min(cfg.cols, Math.ceil((cam.x + vw / zoom) / TS)), y1 = Math.min(cfg.rows, Math.ceil((cam.y + vh / zoom) / TS));
    var marks = B.Select.marks, rooms = W.rooms;

    var cx, cy, cv, cx0 = Math.floor(x0 / CH), cx1 = Math.floor((x1 - 1) / CH), cy0 = Math.floor(y0 / CH), cy1 = Math.floor((y1 - 1) / CH);
    for (cy = cy0; cy <= cy1; cy++) for (cx = cx0; cx <= cx1; cx++) {
      cv = PA.chunk(cx, cy);
      ctx.imageSmoothingEnabled = !W.map;
      ctx.drawImage(cv, 0, 0, cv.width, cv.height, (cx * CH - 1) * TS, (cy * CH - 1) * TS, (CH + 2) * TS, (CH + 2) * TS);
    }
    var anim = S.alive ? S.anim : 0;
    if (W.map) B.MapArt.shadows(ctx, x0, y0, x1, y1);
    else if (SP.ready) drawAlive(ctx, S, anim, x0, y0, x1, y1);
    B.Yard.ground(ctx, x0, y0, x1, y1, anim); // mud, bedding, object shadows: under everyone
    B.Amb.water(ctx, x0, y0, x1, y1, B.state.anim);
    B.TerraArt.draw(ctx, x0, y0, x1, y1);
    // blueprints, selection and farm-order marks: on the ground, under people (they stand over the square)
    for (y = y0; y < y1; y++) {
      for (x = x0; x < x1; x++) {
        i = y * COLS + x;
        if (W.bp[i] === W.FLOOR) {
          ctx.fillStyle = 'rgba(214,174,116,0.4)'; ctx.fillRect(x * TS + 1, y * TS + 1, TS - 2, TS - 2);
        } else if (W.bp[i]) {
          ctx.fillStyle = 'rgba(120,190,255,0.35)'; ctx.fillRect(x * TS, y * TS, TS, TS);
          ctx.strokeStyle = '#cfe8ff'; ctx.lineWidth = 2; ctx.strokeRect(x * TS + 2, y * TS + 2, TS - 4, TS - 4);
          if (W.bp[i] === W.DOOR) ctx.strokeRect(x * TS + 10, y * TS + 6, TS - 20, TS - 8);
          if (W.bp[i] === W.WINDOW) ctx.strokeRect(x * TS + 8, y * TS + 10, TS - 16, TS - 20);
        }
        if (marks[i]) {
          ctx.strokeStyle = '#ffd84a'; ctx.lineWidth = 3;
          ctx.strokeRect(x * TS + 1.5, y * TS + 1.5, TS - 3, TS - 3);
        }
      }
    }

    if (S.alive) B.Amb.wind(ctx, x0, y0, x1, y1, B.state.anim);
    
    // margins are wide because a tall tree reaches six tiles up and three to each side
    var ty0 = Math.max(0, y0 - 2), ty1 = Math.min(cfg.rows, y1 + (W.map ? 10 : 7)), tx0 = Math.max(0, x0 - 4), tx1 = Math.min(cfg.cols, x1 + 4);
    for (y = y0; y < y1; y++) {
      for (x = x0; x < x1; x++) {
        i = y * COLS + x;
        if (W.desig[i]) {
          ctx.fillStyle = 'rgba(60,120,220,0.38)'; ctx.fillRect(x * TS, y * TS, TS, TS);
          ctx.strokeStyle = '#cfe2ff'; ctx.lineWidth = 2;
          ctx.beginPath(); ctx.moveTo(x * TS + 8, y * TS + 8); ctx.lineTo(x * TS + TS - 8, y * TS + TS - 8);
          ctx.moveTo(x * TS + TS - 8, y * TS + 8); ctx.lineTo(x * TS + 8, y * TS + TS - 8); ctx.stroke();
        }
      }
    }

    var objs = W.objs;
    useCount(S);
    for (k = 0; k < objs.length; k++) objs[k].occ = null;
    for (k = 0; k < B.Villagers.list.length; k++) { var sv = B.Villagers.list[k]; if (sv.inBed && W.byId[sv.bid]) W.byId[sv.bid].occ = sv; }
    var vl = B.Villagers.list, al = S.alpha, vi, oi = 0, o;
    for (vi = 0; vi < vl.length; vi++) { vl[vi].ax = null; vl[vi].off = false; }
    // draw back to front: insertion sort into a reused array, no per-frame allocation
    ORDER.length = vl.length;
    for (vi = 0; vi < vl.length; vi++) {
      for (k = vi - 1; k >= 0 && vl[ORDER[k]].y > vl[vi].y; k--) ORDER[k + 1] = ORDER[k];
      ORDER[k + 1] = vi;
    }
    while (oi < ORDER.length && vl[ORDER[oi]].y < ty0) oi++;
    B.Day.update();
    B.CleanR.draw(ctx, tx0, tx1, ty0, ty1);                  // floor dirt under walls and people
    B.Walls.shadows(ctx, tx0, tx1, ty0, ty1);
    B.Yard.rowPass = true;
    var far = W.map && cam.zoom < cfg.swayMinZoom, BRR = B.MapArt.bandRows, lastBand = Math.floor(ty0 / BRR) - 1;
    for (y = ty0; y < ty1; y++) {
      ctx.imageSmoothingEnabled = false;
      B.FarmArt.row(ctx, y, tx0, tx1); if (y >= y0 && y < y1) B.FarmArt.marks(ctx, x0, y, x1, y + 1);   // order marks over the crop, under the people
      B.Walls.row(ctx, y, tx0, tx1, vl);
      if (W.map) {
        if (!far) B.MapArt.row(ctx, y, tx0, tx1);
        else if ((y + 1) % BRR === 0 || y === ty1 - 1) { for (k = lastBand + 1; k <= ((y / BRR) | 0); k++) B.MapArt.band(ctx, k, tx0, tx1); lastBand = (y / BRR) | 0; }
      }
      else for (x = tx0; x < tx1; x++) {
        i = y * COLS + x;
        if (W.terrain[i] !== T.JUNGLE) continue;
        if (SP.plantsReady) { PA.plant(x, y, PL); if (PL.d) SP.plant(ctx, PL.d, PL.x, PL.y); }
        else { ctx.fillStyle = P.leaf; ctx.beginPath(); ctx.arc(x * TS + TS / 2, y * TS + TS / 2, TS * 0.5, 0, 6.2832); ctx.fill(); }
      }
      ctx.imageSmoothingEnabled = true;
      for (k = 0; k < objs.length; k++) {
        o = objs[k];
        if (o.y + o.h - 1 !== y || o.x + o.w < x0 || o.x > x1) continue;
        drawObject(ctx, o, anim);
      }
      B.Yard.animals(ctx, y, al);
      B.TruckArt.row(ctx, y);
      for (; oi < ORDER.length && vl[ORDER[oi]].y < y + 1; oi++) {
        vi = ORDER[oi];
        var v = vl[vi], vx = (v.px + (v.x - v.px) * al) * TS, vy = (v.py + (v.y - v.py) * al) * TS;
        drawVillager(ctx, v, vi, vx, vy);
        if (v.kind === 'move') drawCarried(ctx, v, vx, vy, anim);
        if (v.sel && !v.inBed && !v.down && !v.seat) {
          ctx.strokeStyle = '#ffd84a'; ctx.lineWidth = 3;
          ctx.beginPath(); ctx.arc(v.ax == null ? vx : v.ax, v.ax == null ? vy : v.ay - TS * 0.3, TS * 0.42, 0, 6.2832); ctx.stroke();
        }
      }
    }
    B.Yard.rowPass = false;
    B.Amb.smoke(ctx, x0, y0, x1, y1, B.state.anim);
    B.Day.tint(ctx, cam.x, cam.y, vw / zoom, vh / zoom);
    B.Amb.air(ctx, cam.x, cam.y, vw / zoom, vh / zoom, B.state.anim);
    drawPops(ctx); if (B.Party) B.Party.draw(ctx);
    drawMoves(ctx, anim);
    // tool preview
    var SHORT = /NOT ENOUGH|not enough|Need ₱/.test(S.toolTag || '');
    if (S.tool !== 'select') {
      tiles.fill(S);
      for (k = 0; k < tiles.count; k++) {
        if ((S.tool === 'obj' || S.tool === 'move') && tiles.PK[k] === 1) continue; // green tint washed out the object preview
        ctx.fillStyle = PREV[tiles.PK[k] === 1 && SHORT ? 3 : tiles.PK[k]];
        ctx.fillRect(tiles.PX[k] * TS, tiles.PY[k] * TS, TS, TS);
        ctx.strokeStyle = 'rgba(255,255,255,0.45)'; ctx.lineWidth = 1 / zoom;               // per-tile grid (QA)
        ctx.strokeRect(tiles.PX[k] * TS + 0.5, tiles.PY[k] * TS + 0.5, TS - 1, TS - 1);
      }
      if ((S.tool === 'obj' || S.tool === 'move') && tiles.count) { // faint object plus footprint outline, so facing and size show before placing
        var gh = tiles.ghost;
        ctx.globalAlpha = 0.65; drawObject(ctx, gh, anim); ctx.globalAlpha = 1;
        ctx.strokeStyle = '#fff'; ctx.lineWidth = 2; ctx.strokeRect(gh.x * TS + 1, gh.y * TS + 1, gh.w * TS - 2, gh.h * TS - 2);
      }
    }

    // selection marquee
    var d = S.drag;
    if (d && d.active && S.tool === 'select') {
      var mx = Math.min(d.wx0, d.wx1), my = Math.min(d.wy0, d.wy1), mw = Math.abs(d.wx1 - d.wx0), mh = Math.abs(d.wy1 - d.wy0);
      ctx.fillStyle = 'rgba(255,255,255,0.12)'; ctx.fillRect(mx, my, mw, mh);
      ctx.strokeStyle = '#fff'; ctx.lineWidth = 1.5 / zoom; ctx.setLineDash([6 / zoom, 4 / zoom]);
      ctx.strokeRect(mx, my, mw, mh); ctx.setLineDash([]);
    }

    // orders / build drag: tile-aligned outline of the area being marked (QA: see the whole selection, not only the hits)
    if (d && d.active && S.tool !== 'select' && S.tool !== 'obj' && S.tool !== 'move' && S.tool !== 'door' && S.tool !== 'window') {
      var ax = Math.min(d.x0, d.x1) * TS, ay = Math.min(d.y0, d.y1) * TS, aw = (Math.abs(d.x1 - d.x0) + 1) * TS, ah = (Math.abs(d.y1 - d.y0) + 1) * TS;
      ctx.strokeStyle = 'rgba(255,255,255,0.85)'; ctx.lineWidth = 1.5 / zoom; ctx.setLineDash([6 / zoom, 4 / zoom]);
      ctx.strokeRect(ax, ay, aw, ah); ctx.setLineDash([]);
    }
    // Find mode: every source of the chosen material on screen glows (list refreshed 4x a second)
    if (S.find && B.findList) {
      var fnow = performance.now();
      if (!S.findC || S.findC.k !== S.find || fnow - S.findC.t > 250) S.findC = { k: S.find, t: fnow, l: B.findList(S.find, true) };
      var pul = 0.55 + 0.35 * Math.sin(fnow / 260), fb, fj;
      ctx.lineWidth = 3 / zoom; ctx.strokeStyle = 'rgba(255,214,90,' + pul + ')'; ctx.fillStyle = 'rgba(255,214,90,' + pul * 0.3 + ')';
      for (fj = 0; fj < S.findC.l.length; fj++) { fb = W.resBox(S.findC.l[fj]); ctx.fillRect(fb[0] * TS, fb[1] * TS, fb[2] * TS, fb[3] * TS); ctx.strokeRect(fb[0] * TS, fb[1] * TS, fb[2] * TS, fb[3] * TS); }
    }
    PA.grain(ctx, vw, vh, dpr, cam.x, cam.y, zoom);
    if (S.tool !== 'select' && S.toolTag && S.tx >= 0) {     // cost / shortage tag beside the cursor (QA: was far away, bottom right)
      ctx.save(); ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      var tt = S.toolTag, tx = ((S.hx + 0.6) * TS - cam.x) * zoom + 14, tyy = ((S.hy) * TS - cam.y) * zoom - 30;
      ctx.font = '600 12px ' + (cfg.paint.sans || 'sans-serif'); ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
      var tw = Math.ceil(ctx.measureText(tt).width) + 18, bad = /blocked|can't/i.test(tt);
      tx = Math.round(Math.max(8, Math.min(tx, vw - tw - 8))); tyy = Math.round(Math.max(8, tyy));
      ctx.fillStyle = '#5a3f24'; ctx.fillRect(tx - 2, tyy - 2, tw + 4, 26);                        // same look as the game's cream panels
      ctx.fillStyle = SHORT ? '#f6c46a' : bad ? '#f0a092' : '#f6ecd2'; ctx.fillRect(tx, tyy, tw, 22);
      ctx.fillStyle = '#3a2a18'; ctx.fillText(tt, tx + 9, tyy + 11.5); ctx.restore();
    }
    // names: constant on-screen size at any zoom
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.textAlign = 'center'; ctx.textBaseline = 'alphabetic'; ctx.lineJoin = 'round';
    // labels never overlap: selected people claim their spot first, then the rest front to back; a name that would
    // collide is skipped (it shows again when the crowd moves, or when you select that person). Far out, only selected.
    var nl = 0, pass, ln, lw, hit, q;
    ctx.font = '600 11px system-ui,sans-serif';
    for (pass = 0; pass < 2; pass++) for (k = ORDER.length - 1; k >= 0; k--) {
      var vv = vl[ORDER[k]];
      if (!vv.sel !== !!pass || vv.seat) continue;
      if (!vv.sel && zoom < 0.75) continue;
      var inW = vv.kind === 'swim' && vv.ph === 2, lx = inW ? vv.wx + 0.5 : vv.px + (vv.x - vv.px) * al, ly = inW ? vv.wy + 0.4 : vv.py + (vv.y - vv.py) * al;   // swimmers: label follows them into the water
      if (vv.ax != null) { lx = vv.ax / TS; ly = vv.ay / TS - 0.3; }                   // chair, table, store window, water
      var sx = (lx * TS - cam.x) * zoom, sy = (ly * TS - cam.y) * zoom + TS * zoom * 0.45 + 11;
      if (sx < -80 || sy < -20 || sx > vw + 80 || sy > vh + 20) continue;
      lw = ctx.measureText(vv.name).width / 2 + 3; ln = vv.sel ? 2 : 1; hit = false;
      for (q = 0; q < nl && !hit; q++) hit = Math.abs(LB[q * 4] - sx) < LB[q * 4 + 2] + lw && Math.abs(LB[q * 4 + 1] - sy) < 7 * (LB[q * 4 + 3] + ln);
      if (hit) continue;
      if (nl < 64) { LB[nl * 4] = sx; LB[nl * 4 + 1] = sy + (ln - 1) * 6; LB[nl * 4 + 2] = lw; LB[nl * 4 + 3] = ln; nl++; }
      var lc = labelCanvas(vv.name, vv.sel); ctx.drawImage(lc, Math.round(sx - lc.width / 2), Math.round(sy - 12));
      if (vv.sel) {
        var lb = B.Villagers.label(vv);
        ctx.font = '11px system-ui,sans-serif'; var lbw = ctx.measureText(lb).width + 10;         // activity on a dark pill (QA: was unreadable)
        ctx.fillStyle = 'rgba(30,24,18,0.82)'; ctx.fillRect(sx - lbw / 2, sy + 2, lbw, 15); ctx.fillStyle = '#fff4dc'; ctx.fillText(lb, sx, sy + 13);
      }
    }
  }
  // name labels pre-rendered once per name + colour (text stroke every frame was a real cost)
  // floating number pops (+3 food · +1 binhi) over the place something was gathered or harvested; pooled, 2.4 s each
  var POPS = [], POPN = 0;
  for (var pq = 0; pq < 24; pq++) POPS.push({ x: 0, y: 0, t: '', s: 0 });
  B.pop = function (x, y, t) { var p = POPS[POPN++ % POPS.length]; p.x = x; p.y = y; p.t = t; p.s = (B.state.anim * 1000); };
  function drawPops(ctx) {
    var now = (B.state.anim * 1000), k, p, a, u;
    ctx.font = 'bold 11px system-ui,sans-serif'; ctx.textAlign = 'center'; ctx.lineWidth = 3; ctx.lineJoin = 'round';
    for (k = 0; k < POPS.length; k++) {
      p = POPS[k]; if (!p.t) continue; u = (now - p.s) / 2400; if (u >= 1) { p.t = ''; continue; }
      a = u < 0.75 ? 1 : (1 - u) / 0.25;
      ctx.globalAlpha = a; ctx.strokeStyle = 'rgba(30,24,18,0.85)'; ctx.fillStyle = '#ffe58a';
      ctx.strokeText(p.t, p.x * TS, p.y * TS - 20 - u * 26); ctx.fillText(p.t, p.x * TS, p.y * TS - 20 - u * 26);
    }
    ctx.globalAlpha = 1;
  }
  var LCACHE = {};
  function labelCanvas(name, sel) {
    var key = (sel ? '1' : '0') + name, c = LCACHE[key], g;
    if (c) return c;
    c = document.createElement('canvas'); g = c.getContext('2d'); g.font = '600 11px system-ui,sans-serif';
    c.width = Math.ceil(g.measureText(name).width) + 8; c.height = 16;
    g.font = '600 11px system-ui,sans-serif'; g.textAlign = 'center'; g.lineWidth = 3; g.strokeStyle = 'rgba(0,0,0,0.75)';
    g.strokeText(name, c.width / 2, 12); g.fillStyle = sel ? '#ffd84a' : '#fff'; g.fillText(name, c.width / 2, 12);
    return (LCACHE[key] = c);
  }
  var LB = new Float32Array(256);   // placed label boxes: x, y, half width, lines

  B.draw = render;
})(window.BRGY);
