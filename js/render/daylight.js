// Day cycle look: colour tint over the world and the sun's wall shadow. Numbers live in cfg.sky.
(function (B) {
  var cfg = B.cfg, sky = cfg.sky, sh = cfg.shadow;
  var mul = [0, 0, 0], add = [0, 0, 0], mulCss = '', addCss = '', mulKey = -1, addKey = -1, grey = 0;

  function hour() { return (B.World.time % cfg.daySec) / cfg.daySec * 24; }
  function update() {
    var h = hour(), n = sky.length, i = 0, j, a, b, t, k;
    while (i < n && sky[i][0] <= h) i++;
    a = sky[(i + n - 1) % n]; b = sky[i % n];
    t = ((h - a[0] + 24) % 24) / ((b[0] - a[0] + 24) % 24);
    for (j = 0; j < 3; j++) { mul[j] = Math.round(a[1 + j] + (b[1 + j] - a[1 + j]) * t); add[j] = Math.round(a[4 + j] + (b[4 + j] - a[4 + j]) * t); }
    sh.x = a[7] + (b[7] - a[7]) * t; sh.y = a[8] + (b[8] - a[8]) * t; sh.a = a[9] + (b[9] - a[9]) * t;
    grey = a[10] + (b[10] - a[10]) * t;
    k = mul[0] << 16 | mul[1] << 8 | mul[2];
    if (k !== mulKey) { mulKey = k; mulCss = 'rgb(' + mul.join(',') + ')'; }
    k = add[0] << 16 | add[1] << 8 | add[2];
    if (k !== addKey) { addKey = k; addCss = 'rgb(' + add.join(',') + ')'; }
  }
  // lamps: the night colour is painted on a small light map, lamp pools lift it, then it is multiplied over the world
  var W = B.World, TS = cfg.tile, COLS = cfg.cols, LP = 4; // world px per light map px
  function sprite(size, stops, rgb) {
    var c = document.createElement('canvas'), g, i, r;
    c.width = c.height = size; g = c.getContext('2d'); r = g.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
    for (i = 0; i <= 8; i++) r.addColorStop(i / 8, 'rgba(' + rgb + ',' + stops(i / 8).toFixed(3) + ')');
    g.fillStyle = r; g.fillRect(0, 0, size, size);
    return c;
  }
  var POOL = sprite(128, function (q) { var v = 1 - q * q; return v * v; }, '255,230,194');
  var FLAME = sprite(64, function (q) { return Math.exp(-4.5 * q * q) * (1 - q); }, '60,36,8');
  var lm = document.createElement('canvas'), lg = lm.getContext('2d');

  // indoor lamps light only their room and its walls; outdoor lamps stay out of closed rooms
  function clipTo(room, cx, cy, rad) {
    var x0 = Math.max(0, Math.floor((cx - rad) / TS)), x1 = Math.min(COLS - 1, Math.floor((cx + rad) / TS));
    var y0 = Math.max(0, Math.floor((cy - rad) / TS)), y1 = Math.min(cfg.rows - 1, Math.floor((cy + rad) / TS)), x, y, i, hit;
    var inside = room >= 0 && W.rooms[room] && W.rooms[room].indoor;
    lg.beginPath();
    if (!inside) lg.rect(cx - rad, cy - rad, rad * 2, rad * 2);
    for (y = y0; y <= y1; y++) for (x = x0; x <= x1; x++) {
      i = y * COLS + x;
      if (inside) {
        hit = W.room[i] === room || W.wall[i] && (W.room[i - 1] === room || W.room[i + 1] === room || W.room[i - COLS] === room || W.room[i + COLS] === room ||
          W.room[i - COLS - 1] === room || W.room[i - COLS + 1] === room || W.room[i + COLS - 1] === room || W.room[i + COLS + 1] === room);
      } else hit = W.room[i] >= 0 && W.rooms[W.room[i]] && W.rooms[W.room[i]].indoor;
      if (hit) lg.rect(x * TS, y * TS, TS, TS);
    }
    lg.clip(inside ? 'nonzero' : 'evenodd');
  }
  function lamps(ctx, x, y, w, h, k) {
    var objs = W.objs, i, j, o, d, fu, p, lx, ly, gx, gy, rad, lw = Math.ceil(w / LP) + 1, lh = Math.ceil(h / LP) + 1;
    if (lm.width < lw || lm.height < lh) { lm.width = lw; lm.height = lh; }
    lg.setTransform(1, 0, 0, 1, 0, 0); lg.fillStyle = mulCss; lg.fillRect(0, 0, lw, lh);
    lg.setTransform(1 / LP, 0, 0, 1 / LP, -x / LP, -y / LP);
    for (i = 0; i < objs.length; i++) {
      o = objs[i]; d = B.objects[o.type]; rad = d.light;
      if (!rad) continue;
      gx = (o.x + 0.5) * TS; gy = (o.y + 0.7) * TS;
      if (gx + rad < x || gx - rad > x + w || gy + rad < y || gy - rad > y + h) continue;
      lg.save(); clipTo(o.room, gx, gy, rad);
      lg.globalAlpha = k; lg.drawImage(POOL, gx - rad, gy - rad, rad * 2, rad * 2);
      lg.restore();
    }
    glows(x, y, w, h, k, false);
    ctx.save(); ctx.globalCompositeOperation = 'multiply'; ctx.imageSmoothingEnabled = true;
    ctx.drawImage(lm, 0, 0, lw, lh, x, y, lw * LP, lh * LP);
    ctx.globalCompositeOperation = 'lighter'; ctx.globalAlpha = k;
    for (i = 0; i < objs.length; i++) {
      o = objs[i];
      if (!B.objects[o.type].light) continue;
      p = B.furn[o.type].lamp[o.rot & 3]; lx = o.x * TS + p[0] * 2 + 1; ly = o.y * TS + p[1] * 2 + 1;
      j = 44 * (0.9 + 0.1 * Math.sin((B.state.anim * 1000) / 70 + o.id * 3) + 0.06 * Math.sin((B.state.anim * 1000) / 23 + o.id)); // flicker
      ctx.drawImage(FLAME, lx - j / 2, ly - j / 2, j, j);
      ctx.fillStyle = '#ffe890'; ctx.fillRect(lx - 3, ly - 3, 6, 6);
    }
    glows(x, y, w, h, k, ctx);
    ctx.restore();
  }
  // night glow: cooking fires (kalan, dirty kitchen) and windows of rooms with a lit lamp.
  // pass 1 (to false) lifts the light map; pass 2 (to ctx, 'lighter') adds the warm glow itself
  var LIT = {}, FIRE = { stove: [0.5, 0.45], kitchen: [0.85, 0.55] };
  function glows(x, y, w, h, k, to) {
    var objs = W.objs, i, o, f, gx, gy, x0, y0, x1, y1, tx, ty, j, r, up, dn, fl = 0.85 + 0.15 * Math.sin((B.state.anim * 1000) / 90);
    if (!to) { LIT = {}; for (i = 0; i < objs.length; i++) if (B.objects[objs[i].type].light && objs[i].room >= 0) LIT[objs[i].room] = 1; }
    for (i = 0; i < objs.length; i++) {
      o = objs[i]; f = FIRE[o.type];
      if (!f) continue;
      var fp = B.furn[o.type] && B.furn[o.type].fx;     // art with a fire anchor (dirty kitchen): glow at the kalan mouth
      if (fp) { gx = o.x * TS + fp[o.rot & 3][0] * 2; gy = o.y * TS + (fp[o.rot & 3][1] + 9) * 2; }
      else { gx = (o.x + o.w * f[0] * (o.rot & 1 ? 0.6 : 1)) * TS; gy = (o.y + o.h * f[1]) * TS; }
      if (gx < x - 80 || gx > x + w + 80 || gy < y - 80 || gy > y + h + 80) continue;
      r = o.use ? 60 : 34;
      if (!to) { lg.globalAlpha = k * (o.use ? 0.8 : 0.45); lg.drawImage(POOL, gx - r, gy - r, r * 2, r * 2); lg.globalAlpha = 1; }
      else { to.globalAlpha = k * (o.use ? 0.9 : 0.5) * fl; to.drawImage(FLAME, gx - 16, gy - 16, 32, 32); to.globalAlpha = k; }
    }
    x0 = Math.max(0, Math.floor(x / TS) - 1); y0 = Math.max(1, Math.floor(y / TS) - 1); x1 = Math.min(COLS - 1, Math.ceil((x + w) / TS) + 1); y1 = Math.min(cfg.rows - 2, Math.ceil((y + h) / TS) + 1);
    for (ty = y0; ty <= y1; ty++) for (tx = x0; tx <= x1; tx++) {
      j = ty * COLS + tx;
      if (!W.win[j]) continue;
      up = W.room[j - COLS]; dn = W.room[j + COLS];
      if (!(up >= 0 && LIT[up]) && !(dn >= 0 && LIT[dn])) continue;
      if (!to) { lg.globalAlpha = k * 0.7; lg.drawImage(POOL, tx * TS - 24, ty * TS - 16, 80, 80); lg.globalAlpha = 1; }
      else { to.globalAlpha = k * 0.45; to.fillStyle = '#ffc870'; to.fillRect(tx * TS + 6, ty * TS + 1, 20, 22); to.globalAlpha = k; }
    }
  }
  function tint(ctx, x, y, w, h) {
    var k = Math.min(1, Math.max(0, (245 - mul[0]) / (245 - 100)));

    ctx.save();
    if (grey > 0.005) { ctx.globalCompositeOperation = 'saturation'; ctx.globalAlpha = grey; ctx.fillStyle = '#808080'; ctx.fillRect(x, y, w, h); ctx.globalAlpha = 1; }
    if (k > 0.1) lamps(ctx, x, y, w, h, k);
    else if (mulKey !== 0xffffff) { ctx.globalCompositeOperation = 'multiply'; ctx.fillStyle = mulCss; ctx.fillRect(x, y, w, h); }
    if (addKey !== 0) { ctx.globalCompositeOperation = 'lighter'; ctx.fillStyle = addCss; ctx.fillRect(x, y, w, h); }
    ctx.restore();
  }
  function clock() {
    var m = Math.floor(hour() * 6) * 10;
    return ((m / 60) | 0) + ':' + ('0' + (m % 60)).slice(-2);
  }

  B.Day = { update: update, tint: tint, clock: clock, hour: hour };
})(window.BRGY);
