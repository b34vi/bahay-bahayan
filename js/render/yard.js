// Draws the yard set, santuwaryo pieces (art/yard.png, js/data/yard.js) and the animals.
// Objects have an upright layer (f) and a ground layer (g: mud, bedding, shadows) that goes under people and animals.
(function (B) {
  var cfg = B.cfg, W = B.World, TS = cfg.tile, AA = B.animalArt, IMG = new Image(), HIMG = new Image(), CIMG = new Image(), RIMG = new Image(), FL = new Image(), VSP = B.vsprite;
  IMG.src = 'art/yard.png'; HIMG.src = 'art/hygiene.png'; CIMG.src = 'art/clean.png'; RIMG.src = 'art/rice.png'; FL.src = 'art/floorsleep.png';
  for (var k in B.yardFurn) B.furn[k] = B.yardFurn[k];
  var Y = { rowPass: false };

  function idx(fu, o, anim) {
    var n = fu.anim || 1;
    return (o.rot & 3) * n + (n > 1 ? Math.floor(anim * fu.fps + o.id * 0.37) % n : 0);
  }
  function blit(ctx, fr, sx, sy, img) {
    if (fr) ctx.drawImage(img || IMG, fr[0], fr[1], fr[2], fr[3], sx + fr[5] * 2, sy + fr[4] * 2, fr[2] * 2, fr[3] * 2);
  }
  // dirty kitchen: smoke rises from the pot, thicker while someone cooks
  function smoke(ctx, o, fu, anim) {
    var p = fu.fx[o.rot & 3], x = o.x * TS + p[0] * 2, y = o.y * TS + p[1] * 2, n = o.use || o.burning ? 4 : 2, i, ph;
    for (i = 0; i < n; i++) {
      ph = (anim * 0.45 + i / n + o.id * 0.13) % 1;
      ctx.fillStyle = 'rgba(232,230,222,' + ((o.use || o.burning ? 0.55 : 0.28) * (1 - ph)).toFixed(2) + ')';
      ctx.fillRect(Math.round(x + Math.sin(ph * 7 + i) * 4 - 3 - ph * 4), Math.round(y - ph * 40), 6 + ph * 8, 6 + ph * 6);
    }
  }
  // someone resting in the duyan: the side-lying sleeper art on the cloth (straight hammocks only)
  function inHammock(ctx, o) {
    var v = o.user, m = VSP[v.name] || [0, 0], cx = o.x * TS + 48, cy = o.y * TS + 2;
    ctx.drawImage(FL, 0, m[0] * 24, 36, 24, cx - 36, cy - 26, 72, 48);   // 2 art px lower: sits in the sag of the cloth
  }
  Y.obj = function (ctx, o, anim) {
    var fu = B.furn[o.type], i = idx(fu, o, anim), sx = o.x * TS, sy = o.y * TS;
    ctx.imageSmoothingEnabled = false;
    if (!Y.rowPass && fu.g) blit(ctx, fu.g[i], sx, sy); // ghosts, moves, carried: both layers at once
    if (fu.st && Y.rowPass) { if (o.sel) { ctx.strokeStyle = '#ffd84a'; ctx.lineWidth = 3; ctx.strokeRect(sx + 1, sy + 1, o.w * TS - 2, o.h * TS - 2); } return; }   // bilaran: drawn flat in the ground pass
    var fr = fu.st ? fu.st[B.Rice.state(o)] : ((o.use || o.burning) && fu.u ? fu.u : fu.f)[i];   // st: bilaran trapal by drying state
    blit(ctx, fr, sx, sy, fu.src === 'h' ? HIMG : fu.src === 'c' ? CIMG : fu.src === 'r' ? RIMG : IMG);   // u: in-use frames (dirty kitchen: flame in the kalan)
    if (o.type === 'duyan' && o.user) inHammock(ctx, o);
    ctx.imageSmoothingEnabled = true;
    if (fu.fx && (o.type !== 'sigaan' || o.burning)) smoke(ctx, o, fu, anim);   // a sigaan smokes only while burning
    if (o.hp < 0.5) { ctx.fillStyle = 'rgba(40,25,10,0.6)'; ctx.fillRect(sx + 6, sy + o.h * TS - 12, 8, 2); ctx.fillRect(sx + 12, sy + o.h * TS - 10, 8, 2); }
    if (o.sel) { ctx.strokeStyle = '#ffd84a'; ctx.lineWidth = 3; ctx.strokeRect(sx + 1, sy + 1, o.w * TS - 2, o.h * TS - 2); }
  };
  Y.ground = function (ctx, x0, y0, x1, y1, anim) {
    var i, o, fu;
    ctx.imageSmoothingEnabled = false;
    for (i = 0; i < W.objs.length; i++) {
      o = W.objs[i]; fu = B.furn[o.type];
      if (fu && fu.st && !(o.x > x1 + 1 || o.y > y1 + 1 || o.x + o.w < x0 - 1 || o.y + o.h < y0 - 1)) { blit(ctx, fu.st[B.Rice.state(o)], o.x * TS, o.y * TS, RIMG); continue; }   // flat trapal: ground layer
      if (!fu || !fu.yard || !fu.g || o.x > x1 + 1 || o.y > y1 + 1 || o.x + o.w < x0 - 1 || o.y + o.h < y0 - 1) continue;
      blit(ctx, fu.g[idx(fu, o, anim)], o.x * TS, o.y * TS);
    }
    var CF = B.cleanArt.f, L = B.Trash.litter;                 // litter: wrappers, bottles, scraps on the ground
    for (i = 0; i < L.length; i++) {
      var lf = CF['lit' + L[i][2]]; if (L[i][0] < x0 - 1 || L[i][0] > x1 + 1 || L[i][1] < y0 - 1 || L[i][1] > y1 + 1) continue;
      ctx.drawImage(CIMG, lf[0], lf[1], lf[2], lf[3], L[i][0] * TS, L[i][1] * TS, TS, TS);
    }
    for (i = 0; i < W.poop.length; i++) {                     // no-CR poop: small brown heap + a fly
      var p = W.poop[i], px0 = p[0] * TS + 12 + (p[2] * 7 % 8), py0 = p[1] * TS + 18;
      if (p[0] < x0 - 1 || p[0] > x1 + 1 || p[1] < y0 - 1 || p[1] > y1 + 1) continue;
      ctx.fillStyle = '#5a3a1e'; ctx.fillRect(px0, py0 + 2, 8, 4); ctx.fillRect(px0 + 2, py0, 4, 2);
      ctx.fillStyle = '#7a5230'; ctx.fillRect(px0 + 2, py0 + 2, 2, 2);
      ctx.fillStyle = '#1f1c1a'; ctx.fillRect(px0 + 4 + Math.round(Math.sin(anim * 9 + i) * 6), py0 - 6 + Math.round(Math.cos(anim * 7 + i) * 3), 2, 2);
    }
    ctx.imageSmoothingEnabled = true;
  };
  // animals whose feet are in tile row y, back to front
  var ROW = [];
  Y.animals = function (ctx, y, al) {
    var L = B.Animals.list, i, j, a, f, ax, ay, n = 0;
    for (i = 0; i < L.length; i++) {
      a = L[i]; ay = a.py + (a.y - a.py) * al;
      if (Math.floor(ay) !== y) continue;
      for (j = n - 1; j >= 0 && ROW[j].y > a.y; j--) ROW[j + 1] = ROW[j];
      ROW[j + 1] = a; n++;
    }
    ctx.imageSmoothingEnabled = false;
    for (i = 0; i < n; i++) {
      a = ROW[i]; ax = (a.px + (a.x - a.px) * al) * TS; ay = (a.py + (a.y - a.py) * al) * TS;
      f = AA[a.pal][a.view][a.pose] || AA[a.pal][a.view].stand;
      if (a.sel) { ctx.strokeStyle = '#ffd84a'; ctx.lineWidth = 2; ctx.beginPath(); ctx.ellipse(ax, ay, 14, 6, 0, 0, 6.283); ctx.stroke(); }
      if (a.pose !== 'mud' && a.pose !== 'swim') {
        ctx.fillStyle = 'rgba(40,50,20,0.28)';
        ctx.beginPath(); ctx.ellipse(ax, ay, Math.max(3, f[2] - 2), 2.5, 0, 0, 6.2832); ctx.fill();
      } else { // a ring spreads where it sits in mud or water
        var rp = (B.state.anim * 0.6 + a.id * 0.37) % 1;
        ctx.strokeStyle = 'rgba(200,190,160,' + (0.45 * (1 - rp)).toFixed(2) + ')'; ctx.lineWidth = 1.5;
        ctx.beginPath(); ctx.ellipse(ax, ay - 1, f[2] * (0.9 + rp * 0.8), 2 + rp * 3, 0, 0, 6.2832); ctx.stroke();
      }
      ctx.save(); ctx.translate(Math.round(ax), Math.round(ay));
      if (a.flip) ctx.scale(-1, 1);
      ctx.drawImage(IMG, f[0], f[1], f[2], f[3], f[4] * 2, f[5] * 2, f[2] * 2, f[3] * 2);
      ctx.restore();
      ROW[i] = null;
    }
    ctx.imageSmoothingEnabled = true;
  };
  B.Yard = Y;
})(window.BRGY);
