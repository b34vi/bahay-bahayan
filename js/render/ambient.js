// Small life in the world: water glints, morning/evening mist, sun motes, fireflies at night.
// Daylight step 3. Strengths by hour live in cfg.amb. Real time drives motion, so pausing keeps the air alive.
(function (B) {
  var cfg = B.cfg, W = B.World, TS = cfg.tile, COLS = cfg.cols, T = W.T;
  var A = cfg.amb || (cfg.amb = { mist: 0.6, motes: 0.6, flies: 0.9 });
  function hash(x, y) { var h = Math.imul(x * 374761393 + y * 668265263, 1274126177); return ((h ^ (h >>> 13)) >>> 0) / 4294967296; }
  function hour() { return (W.time % cfg.daySec) / cfg.daySec * 24; }
  function ramp(h, a, b, c, d) { return h <= a || h >= d ? 0 : h < b ? (h - a) / (b - a) : h <= c ? 1 : (d - h) / (d - c); }
  function blob(size, rgb, fall) {
    var c = document.createElement('canvas'), g, r, i;
    c.width = c.height = size; g = c.getContext('2d'); r = g.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
    for (i = 0; i <= 6; i++) r.addColorStop(i / 6, 'rgba(' + rgb + ',' + fall(i / 6).toFixed(3) + ')');
    g.fillStyle = r; g.fillRect(0, 0, size, size);
    return c;
  }
  var MIST = blob(128, '232,238,240', function (q) { return (1 - q) * (1 - q); });
  var FLY = blob(32, '214,255,120', function (q) { return Math.exp(-5 * q * q) * (1 - q); });

  // ---- water. Drawn on the art-pixel grid (1 art px = 2 world px) into a small buffer, then clipped to the
  // water-coloured pixels of the baked ground, so nothing spills onto banks. Rivers: wave crests (light dab with a dark
  // pixel under) drift downstream, faster mid-channel. Still water: crests swell and fade in place. Puddles: glint + ring.
  var AP = TS / 16, WROW = [], FX = null, FY = null, KND = null, DEEP = null, PUD = [], wmap = null, MASK = null, BUF = null, BG = null;
  var WL = '#cfe1d9', WM = '#aac5bc', WD = '#76958f', WS = '#f4faf6';
  function dist(D, x, y, i) { if (x < 0 || y < 0 || x >= COLS || y >= cfg.rows) return D[i]; var v = D[y * COLS + x]; return v < 0 ? D[i] : v; }
  function downstream(N, R) {
    var D = new Int32Array(N).fill(-1), grp = new Int32Array(N).fill(-1), groups = [], i, x, y, k, q, h, t, nx, ny, ni, Q = new Int32Array(N);
    function edge(x, y) { return x === 0 || y === 0 || x === COLS - 1 || y === R - 1; }
    for (i = 0; i < N; i++) {                                   // edge water stretches (connected along the border)
      x = i % COLS; y = (i / COLS) | 0;
      if (grp[i] >= 0 || W.terrain[i] !== T.WATER || !edge(x, y)) continue;
      var g = [], gi = groups.length; h = t = 0; Q[t++] = i; grp[i] = gi;
      while (h < t) {
        q = Q[h++]; g.push(q); x = q % COLS; y = (q / COLS) | 0;
        for (k = 0; k < 4; k++) {
          nx = x + (k === 0 ? 1 : k === 1 ? -1 : 0); ny = y + (k === 2 ? 1 : k === 3 ? -1 : 0);
          if (nx < 0 || ny < 0 || nx >= COLS || ny >= R || !edge(nx, ny)) continue;
          ni = ny * COLS + nx; if (grp[ni] < 0 && W.terrain[ni] === T.WATER) { grp[ni] = gi; Q[t++] = ni; }
        }
      }
      groups.push(g);
    }
    if (!groups.length) return null;
    var big = 0, score = function (g) { var sx = 0; g.forEach(function (j) { sx += j % COLS + ((j / COLS) | 0); }); return g.length * 1000 + sx / g.length; };
    groups.forEach(function (g, n) { if (score(g) > score(groups[big])) big = n; });   // biggest (ties: further south-east) = the mouth
    h = t = 0;
    groups.forEach(function (g, n) { if (n !== big || groups.length === 1) g.forEach(function (j) { D[j] = 0; Q[t++] = j; }); });
    while (h < t) {
      q = Q[h++]; x = q % COLS; y = (q / COLS) | 0;
      for (k = 0; k < 4; k++) {
        nx = x + (k === 0 ? 1 : k === 1 ? -1 : 0); ny = y + (k === 2 ? 1 : k === 3 ? -1 : 0);
        if (nx < 0 || ny < 0 || nx >= COLS || ny >= R) continue;
        ni = ny * COLS + nx; if (D[ni] < 0 && W.terrain[ni] === T.WATER) { D[ni] = D[q] + 1; Q[t++] = ni; }
      }
    }
    return D;
  }
  function prep() {
    if (wmap === W.map && FX) return;
    wmap = W.map; var N = COLS * cfg.rows, R = cfg.rows, x, y, i, dx, dy, n, sxx, syy, sxy, a, l1, l2, ux, uy, rr = 3;
    var fx = new Float32Array(N), fy = new Float32Array(N);
    FX = new Float32Array(N); FY = new Float32Array(N); KND = new Uint8Array(N); DEEP = new Float32Array(N); PUD = [];
    for (y = 0; y < R; y++) for (x = 0; x < COLS; x++) {
      i = y * COLS + x; if (W.terrain[i] !== T.WATER) continue;
      n = 0; sxx = syy = sxy = 0;
      for (dy = -rr; dy <= rr; dy++) for (dx = -rr; dx <= rr; dx++) {
        if (x + dx < 0 || y + dy < 0 || x + dx >= COLS || y + dy >= R || W.terrain[i + dy * COLS + dx] !== T.WATER) continue;
        n++; sxx += dx * dx; syy += dy * dy; sxy += dx * dy;
      }
      a = Math.sqrt((sxx - syy) * (sxx - syy) / 4 + sxy * sxy); l1 = (sxx + syy) / 2 + a; l2 = (sxx + syy) / 2 - a;
      if (n < 26 && l1 > 1.6 * l2) {                    // narrow and long: a river or stream
        ux = sxy; uy = l1 - sxx; if (Math.abs(ux) + Math.abs(uy) < 1e-6) { ux = 1; uy = 0; }
        l1 = Math.hypot(ux, uy); ux /= l1; uy /= l1;
        if (Math.abs(uy) >= Math.abs(ux) ? uy < 0 : ux < 0) { ux = -ux; uy = -uy; } // one way: south, else east
        fx[i] = ux; fy[i] = uy; KND[i] = 1;
      } else KND[i] = 2;
      n = 0; for (dy = -1; dy <= 1; dy++) for (dx = -1; dx <= 1; dx++)
        if (x + dx >= 0 && y + dy >= 0 && x + dx < COLS && y + dy < R && W.terrain[i + dy * COLS + dx] === T.WATER) n++;
      DEEP[i] = n / 9;                                 // 1 = mid-channel, low = near the bank
    }
    // one downstream direction for the whole river: distance along the water from its sources (every map-edge
    // water stretch except the biggest one, which is where it drains: sea or lower river). Crests run toward higher D.
    var D = downstream(N, R);
    if (D) for (i = 0; i < N; i++) {
      if (KND[i] !== 1) continue; x = i % COLS; y = (i / COLS) | 0;
      var gx = dist(D, x + 1, y, i) - dist(D, x - 1, y, i), gy = dist(D, x, y + 1, i) - dist(D, x, y - 1, i);
      if (fx[i] * gx + fy[i] * gy < 0) { fx[i] = -fx[i]; fy[i] = -fy[i]; }
    }
    for (y = 0; y < R; y++) for (x = 0; x < COLS; x++) { // smooth the flow so bends turn gradually
      i = y * COLS + x; if (KND[i] !== 1) continue; ux = uy = 0;
      for (dy = -1; dy <= 1; dy++) for (dx = -1; dx <= 1; dx++) {
        if (x + dx < 0 || y + dy < 0 || x + dx >= COLS || y + dy >= R) continue;
        n = i + dy * COLS + dx; if (KND[n] === 1) { ux += fx[n]; uy += fy[n]; }
      }
      l1 = Math.hypot(ux, uy) || 1; FX[i] = ux / l1; FY[i] = uy / l1;
    }
    WROW = []; for (y = 0; y < R; y++) { WROW.push([]); for (x = 0; x < COLS; x++) if (KND[y * COLS + x]) WROW[y].push(x); }   // water tiles per row: skip land fast
    var g = W.map && B.MapArt.groundImage && B.MapArt.groundImage(), c, cg, d, md, px, cnt, mx, my, xx, yy, r0, g0, b0;
    if (!g || !g.complete || !g.width) { wmap = null; return; }       // try again once the ground has loaded
    try {
      c = document.createElement('canvas'); c.width = g.width; c.height = g.height; cg = c.getContext('2d'); cg.drawImage(g, 0, 0);
      d = cg.getImageData(0, 0, g.width, g.height); md = d.data;
      for (px = 0; px < md.length; px += 4) {          // water mask: cool grey-green-blue pixels (grass has blue far below green)
        r0 = md[px]; g0 = md[px + 1]; b0 = md[px + 2];
        md[px + 3] = g0 > r0 + 5 && b0 >= g0 - 16 && b0 > r0 && r0 > 90 ? 255 : 0;
        md[px] = md[px + 1] = md[px + 2] = 255;
      }
      cg.putImageData(d, 0, 0);
      MASK = document.createElement('canvas'); MASK.width = c.width; MASK.height = c.height; MASK.getContext('2d').drawImage(c, 0, 0);
      // ^ a canvas that was read back (getImageData) stays in CPU memory; drawing it every frame re-uploads it to the GPU.
      //   This copy is never read, so it lives on the GPU.
      for (y = 0; y < R; y++) for (x = 0; x < COLS; x++) {
        i = y * COLS + x; if (W.terrain[i] === T.WATER) continue;
        cnt = mx = my = 0;
        for (yy = 0; yy < 16; yy++) for (xx = 0; xx < 16; xx++) {
          if (md[((y * 16 + yy) * g.width + x * 16 + xx) * 4 + 3]) { cnt++; mx += xx; my += yy; }
        }
        if (cnt >= 6 && !W.paddy[i]) PUD.push([x * 16 + Math.round(mx / cnt), y * 16 + Math.round(my / cnt), Math.min(1, cnt / 40), hash(x, y)]);
      }
    } catch (e) { PUD = []; MASK = null; }
    BUF = document.createElement('canvas'); BUF.width = COLS * 16; BUF.height = R * 16; BG = BUF.getContext('2d');
  }
  function water(ctx, x0, y0, x1, y1, t) {
    prep(); if (!FX || !BG) return;
    var x, y, i, h, h2, k, s, ux, uy, a, b, px, py, w, sp, ax0 = x0 * 16, ay0 = y0 * 16, aw = (x1 - x0) * 16, ah = (y1 - y0) * 16;
    var hr = hour(), sun = ramp(hr, 6.5, 8, 16.5, 18);
    if (aw <= 0 || ah <= 0) return;
    // zoomed out, crests move under 1 screen px a frame: refresh the buffer at most 20x a second, blit it every frame
    var same = x0 === LV[0] && y0 === LV[1] && x1 === LV[2] && y1 === LV[3];
    var every = B.cam.zoom < 0.6 ? 0.1 : 0.05;   // crests move a few px/s: 10-20 Hz is enough
    if (same && t - LV[4] < every && t >= LV[4]) { if (LV[5]) blitWater(ctx, x0, y0, aw, ah); return; }
    var anyW = false, yq;                                      // nothing wet in view: skip the buffer, the mask and the blit
    for (yq = y0; yq < y1 && !anyW; yq++) { var wr = WROW[yq] || []; for (var q2 = 0; q2 < wr.length; q2++) if (wr[q2] >= x0 && wr[q2] < x1) { anyW = true; break; } }
    if (!anyW) for (k = 0; k < PUD.length; k++) { var pb = PUD[k]; if (pb[0] >= ax0 - 8 && pb[1] >= ay0 - 8 && pb[0] <= ax0 + aw + 8 && pb[1] <= ay0 + ah + 8) { anyW = true; break; } }
    if (!anyW) for (yq = y0; yq < y1 && !anyW; yq++) for (k = x0; k < x1; k++) if (W.paddy[yq * COLS + k] === 1) { anyW = true; break; }
    LV[5] = anyW;
    if (!anyW) { LV[0] = x0; LV[1] = y0; LV[2] = x1; LV[3] = y1; LV[4] = t; return; }
    LV[0] = x0; LV[1] = y0; LV[2] = x1; LV[3] = y1; LV[4] = t;
    BG.globalCompositeOperation = 'source-over'; BG.clearRect(0, 0, aw, ah);
    for (y = y0; y < y1; y++) { var WR = WROW[y] || []; for (var wq = 0; wq < WR.length; wq++) {
      x = WR[wq]; if (x < x0 || x >= x1) continue;
      i = y * COLS + x;
      if (KND[i] === 1) {
        ux = FX[i]; uy = FY[i]; sp = 4 + DEEP[i] * 7;  // art px per second
        for (k = 0; k < 3; k++) {
          h = hash(x * 4 + k, y * 3 + 1); h2 = hash(y * 5 + k, x + 9); if (h2 > 0.4 + DEEP[i] * 0.45) continue;
          s = (t / (2 + h * 1.6) + h * 7) % 1; a = Math.sin(s * Math.PI);
          w = Math.round((2 + (h2 * 4 | 0)) * Math.min(1, a * 1.6)); if (w < 1) continue;
          px = Math.round(x * 16 + h2 * 14 + ux * s * sp * 2.4 - ax0); py = Math.round(y * 16 + h * 14 + uy * s * sp * 2.4 - ay0);
          BG.fillStyle = a > 0.55 ? WL : WM; BG.fillRect(px, py, w, 1);
          if (w > 1) { BG.fillStyle = WD; BG.fillRect(px + 1, py + 1, w - 1, 1); }
        }
      } else {
        for (k = 0; k < 2; k++) {
          h = hash(x * 2 + k, y + 40); if (h > 0.6) continue; h2 = hash(y + k, x * 3);
          s = (t / (5 + h * 4) + h * 11) % 1; a = Math.sin(s * Math.PI);
          w = Math.round((2 + (h2 * 3 | 0)) * a); if (w < 1) continue;
          px = Math.round(x * 16 + h2 * 13 + s * 2 - ax0); py = Math.round(y * 16 + h * 14 - ay0);
          BG.fillStyle = a > 0.6 ? WL : WM; BG.fillRect(px, py, w, 1);
          if (w > 2) { BG.fillStyle = WD; BG.fillRect(px + 1, py + 1, w - 2, 1); }
        }
      }
      if (sun > 0.05) {                                  // sun sparkle: a single bright pixel for a blink
        h = hash(x + 70, y * 2 + 5); s = (t * (0.25 + h * 0.2) + h * 13) % 1;
        if (h < 0.35 && s < 0.06 * sun) { BG.fillStyle = WS; BG.fillRect(Math.round(x * 16 + h * 40 % 14 - ax0), Math.round(y * 16 + (h * 97 % 1) * 14 - ay0), 1, 1); }
      }
    } }
    for (k = 0; k < PUD.length; k++) {                   // puddles: drifting glint, now and then a ring (a drip)
      b = PUD[k]; px = b[0] - ax0; py = b[1] - ay0; if (px < -8 || py < -8 || px > aw + 8 || py > ah + 8) continue;
      s = (t * 0.2 + b[3] * 13) % 1; a = Math.sin(s * Math.PI);
      if (a > 0.3) { BG.fillStyle = a > 0.7 ? WL : WM; BG.fillRect(Math.round(px - 2 + s * 3), py - 1, 2, 1); }
      s = (t * 0.25 + b[3] * 31) % 3;
      if (s < 1) ring(px, py, 1 + Math.round(s * 4), s < 0.5 ? WL : WM);
    }
    if (B.FarmArt) B.FarmArt.crests(BG, x0, y0, x1, y1, ax0, ay0, t, WL, WM);
    if (MASK) { BG.globalCompositeOperation = 'destination-in'; BG.drawImage(MASK, ax0, ay0, aw, ah, 0, 0, aw, ah); }
    blitWater(ctx, x0, y0, aw, ah);
  }
  var LV = [-1, -1, -1, -1, -1, 0];                         // last water view x0 y0 x1 y1 and time
  function blitWater(ctx, x0, y0, aw, ah) {
    var sm = ctx.imageSmoothingEnabled; ctx.imageSmoothingEnabled = false;
    ctx.drawImage(BUF, 0, 0, aw, ah, x0 * TS, y0 * TS, aw * AP, ah * AP);
    ctx.imageSmoothingEnabled = sm;
  }
  function ring(cx, cy, r, col) {                       // a flat pixel ellipse, twice as wide as tall
    var q, n = 4 + r * 4, px, py;
    BG.fillStyle = col;
    for (q = 0; q < n; q++) { px = Math.round(cx + Math.cos(q / n * 6.2832) * r * 1.6); py = Math.round(cy + Math.sin(q / n * 6.2832) * r * 0.7); BG.fillRect(px, py, 1, 1); }
  }
  // wind over grass: short light dabs on the art-pixel grid that run with a moving gust band (open ground only)
  function wind(ctx, x0, y0, x1, y1, t) {
    var x, y, i, h, g, s, px, py, w;
    ctx.fillStyle = 'rgba(236,244,200,0.28)';
    for (y = y0; y < y1; y++) for (x = x0; x < x1; x++) {
      i = y * COLS + x;
      if (W.terrain[i] !== T.GRASS || W.floor[i] || W.wall[i] || W.objAt[i]) continue;
      h = hash(x + 11, y + 5); if (h > 0.35) continue;
      g = Math.sin((x * 0.35 + y * 0.12) - t * 0.9); if (g < 0.75) continue;  // the gust band sweeps east
      s = (t * 0.8 + h * 4) % 1; w = g > 0.9 ? 4 : 3;
      px = Math.round((x * 16 + h * 12 + s * 5)) * AP; py = Math.round(y * 16 + 3 + (h * 71 % 1) * 10) * AP;
      ctx.fillRect(px, py, w * AP, AP);
    }
  }
  // after the day tint: mist hugs the ground at dawn and dusk, motes float in low sun, fireflies blink at night
  function air(ctx, x, y, w, h, t) {
    var hr = hour(), mist = Math.max(ramp(hr, 4.3, 5.4, 6.8, 8.6), 0.6 * ramp(hr, 17.6, 18.6, 19.2, 20.5)) * A.mist;
    var motes = Math.max(ramp(hr, 6.4, 7.2, 8.4, 9.6), ramp(hr, 15.2, 16.2, 17.4, 18.2)) * A.motes;
    var flies = Math.max(ramp(hr, 18.4, 19.4, 24.5, 25), ramp(hr, -1, 0, 4, 5)) * A.flies;
    var cx, cy, i, j, hh, px, py, a, x0 = Math.floor(x / TS), y0 = Math.floor(y / TS), x1 = Math.ceil((x + w) / TS), y1 = Math.ceil((y + h) / TS), cell, k;
    life(ctx, x, y, w, h, t, hr);
    if (mist > 0.01) { // a pale veil over everything, plus thin low wisps lying over water and puddles
      ctx.fillStyle = 'rgba(236,240,242,' + (0.08 * mist).toFixed(3) + ')'; ctx.fillRect(x, y, w, h);
      prep(); ctx.globalAlpha = 0.22 * mist;
      if (KND) for (j = Math.max(0, y0); j < Math.min(cfg.rows, y1); j++) for (i = Math.max(0, x0); i < Math.min(COLS, x1); i++) {
        if (!KND[j * COLS + i]) continue;
        hh = hash(i, j + 3); if (hh > 0.18) continue;
        px = (i + 0.5) * TS + Math.sin(t * 0.05 + hh * 40) * 40; py = (j + 0.5) * TS;
        ctx.drawImage(MIST, px - 70, py - 9, 140, 18);
      }
      for (k = 0; k < PUD.length; k++) {
        if (PUD[k][3] > 0.5) continue; px = PUD[k][0] * AP + Math.sin(t * 0.06 + PUD[k][3] * 9) * 12; py = PUD[k][1] * AP;
        if (px < x - 80 || px > x + w + 80 || py < y - 20 || py > y + h + 20) continue;
        ctx.drawImage(MIST, px - 40, py - 6, 80, 12);
      }
      ctx.globalAlpha = 1;
    }
    if (motes > 0.01) { // pale gold specks wandering in the light
      ctx.fillStyle = '#fff1c2';
      for (cy = Math.floor(y / (3 * TS)); cy <= Math.ceil((y + h) / (3 * TS)); cy++) for (cx = Math.floor(x / (3 * TS)); cx <= Math.ceil((x + w) / (3 * TS)); cx++) {
        hh = hash(cx + 7, cy);
        if (hh > 0.6) continue;
        px = (cx + hh) * 3 * TS + Math.sin(t * 0.4 + hh * 30) * 22; py = (cy + hash(cx, cy + 7)) * 3 * TS + Math.sin(t * 0.3 + hh * 11) * 14 - (t * 4 % 30);
        a = 0.5 + 0.5 * Math.sin(t * 1.3 + hh * 40);
        ctx.globalAlpha = motes * a; ctx.fillRect(Math.round(px), Math.round(py), 2, 2);
      }
      ctx.globalAlpha = 1;
    }
    if (flies > 0.01) critters(ctx, x, y, w, h, t, flies, 'fly');
  }
  // ---- fireflies + butterflies as free creatures in world space, living where they would really be found.
  // Fireflies: in clusters by water, mud and tree edges, away from houses; a cluster blinks together
  // (Philippine fireflies in the bakawan sync their flashes). Butterflies: sunny open spots by the jungle edge,
  // they flit to a spot, land with wings shut a while, then pick another nearby spot.
  var CR = { fly: null, but: null }, CRmap = null, CRt = -1;
  function habitat(kind) {
    var out = [], i, j, c, sc, k, d, dx, dy, nb;
    for (j = 2; j < cfg.rows - 2; j++) for (i = 2; i < COLS - 2; i++) {
      c = j * COLS + i;
      if (W.terrain[c] !== T.GRASS || W.wall[c] || W.floor[c]) continue;
      var wet = 0, tree = 0;
      for (dy = -2; dy <= 2; dy++) for (dx = -2; dx <= 2; dx++) {
        nb = W.terrain[c + dy * COLS + dx];
        if (nb === T.WATER) wet++; else if (nb === T.JUNGLE) tree++;
      }
      var mud = B.Terra && B.Terra.ground[c] ? 1 : 0;
      if (kind === 'fly') sc = (wet ? 2 + Math.min(wet, 4) * 0.5 : 0) + (tree ? 1.5 : 0) + mud * 2;
      else sc = (tree && tree < 12 && !wet ? 2 : 0) + (!wet && !tree ? 0.4 : 0);   // sunny jungle edge, a little open field
      if (sc > 0) out.push(c, sc);
    }
    return out;
  }
  function pick(H, r) {                                      // weighted pick from [cell, score, ...]
    var tot = 0, k; for (k = 1; k < H.length; k += 2) tot += H[k];
    var v = r * tot; for (k = 1; k < H.length; k += 2) { v -= H[k]; if (v <= 0) return H[k - 1]; }
    return H[H.length - 2];
  }
  function spawn(kind) {
    var H = habitat(kind), L = [], n = kind === 'fly' ? 90 : 26, k = 0, cl = 0, home, m, j, r = 1;
    if (!H.length) return L;
    while (k < n) {
      home = pick(H, hash(cl, kind === 'fly' ? 11 : 23)); m = kind === 'fly' ? 4 + Math.floor(hash(cl, 5) * 7) : 1;
      for (j = 0; j < m && k < n; j++, k++) {
        var hx = (home % COLS + 0.5) * TS + (hash(k, 2) - 0.5) * TS * 2.5, hy = ((home / COLS | 0) + 0.5) * TS + (hash(k, 3) - 0.5) * TS * 2;
        L.push({ x: hx, y: hy, hx: hx, hy: hy, a: hash(k, 4) * 6.28, cl: cl, ph: hash(cl, 8) * 6.28, per: 2.2 + hash(cl, 9) * 2.5, rest: 0, H: H, s: hash(k, 6) });
      }
      cl++;
    }
    return L;
  }
  function critters(ctx, x, y, w, h, t, alpha, kind) {
    if (CRmap !== W.map) { CRmap = W.map; CR.fly = CR.but = null; }
    if (!CR[kind]) CR[kind] = spawn(kind);
    var q, run = B.state.speed > 0, L = CR[kind], dt = CRt < 0 ? 0 : Math.min(0.1, t - CRt), k, c, a, px, py, dx, dy, d, sp;
    if (kind === 'but') CRt = t;
    ctx.save(); if (kind === 'fly') ctx.globalCompositeOperation = 'lighter';
    for (k = 0; k < L.length; k++) {
      c = L[k];
      if (kind === 'fly') {                                  // slow wander, tethered to its spot
        if (run) {
        c.a += (Math.sin(t * 0.7 + c.s * 40) + Math.sin(t * 1.9 + c.s * 13)) * 0.9 * (1 / 30);
        dx = c.hx - c.x; dy = c.hy - c.y; d = Math.hypot(dx, dy);
        if (d > TS * 1.6) c.a += (Math.atan2(dy, dx) - c.a) * 0.05;
        c.x += Math.cos(c.a) * 7 / 30; c.y += Math.sin(c.a) * 5 / 30;
        }
        q = ((t / c.per + c.ph / 6.28 + c.s * 0.35) % 1 + 1) % 1;   // own phase, loosely with its cluster
        a = q < 0.08 ? q / 0.08 : q < 0.45 ? Math.pow(1 - (q - 0.08) / 0.37, 2) : 0;   // quick flash in, slow glow out, dark gap
        a = 0.12 + a * 0.88;                                                     // a faint body glow while it drifts
        if (a < 0.03) continue;
        px = c.x + Math.sin(t * 0.37 + c.s * 31) * 5; py = c.y - 12 - Math.sin(t * 0.45 + c.s * 20) * 7 - Math.sin(t * 1.3 + c.s * 7) * 2;   // floating: slow rise and sink, lazy sway
        if (px < x - 30 || px > x + w + 30 || py < y - 30 || py > y + h + 30) continue;
        ctx.globalAlpha = alpha * a; ctx.drawImage(FLY, px - 12, py - 12, 24, 24);
        ctx.fillStyle = '#f4ffb0'; ctx.fillRect(Math.round(px / AP) * AP - 1, Math.round(py / AP) * AP - 1, 2, 2);
      } else {                                               // flit to a nearby sunny spot, land, rest, go again
        if (!run) { /* paused: hold still */ }
        else if (c.rest > 0) c.rest -= 1 / 30;
        else {
          dx = c.hx - c.x; dy = c.hy - c.y; d = Math.hypot(dx, dy);
          if (d < 4) {
            c.rest = 2 + hash(Math.floor(t), k) * 5;
            var nc = pick(c.H, hash(Math.floor(t * 3), k + 50)), nx = (nc % COLS + 0.5) * TS, ny = ((nc / COLS | 0) + 0.5) * TS;
            if (Math.hypot(nx - c.x, ny - c.y) > TS * 7) { nx = c.x + (hash(k, Math.floor(t)) - 0.5) * TS * 5; ny = c.y + (hash(Math.floor(t), k) - 0.5) * TS * 4; }
            c.hx = nx; c.hy = ny;
          } else {
            sp = 38 / 30;
            c.x += dx / d * sp + Math.sin(t * 9 + c.s * 30) * 1.2; c.y += dy / d * sp + Math.cos(t * 7 + c.s * 20) * 1.2;
          }
        }
        px = Math.round(c.x / AP) * AP; py = Math.round((c.y - (c.rest > 0 ? 2 : 12 + Math.abs(Math.sin(t * 3.1 + c.s * 70)) * 8)) / AP) * AP;
        if (px < x - 20 || px > x + w + 20 || py < y - 20 || py > y + h + 20) continue;
        var open = c.rest > 0 ? Math.sin(t * 2 + c.s * 9) > 0.7 : Math.sin(t * 14 + c.s * 99) > 0;   // resting: wings mostly shut
        ctx.globalAlpha = alpha; ctx.fillStyle = BUT[(c.s * 1000 | 0) % 4];
        if (open) { ctx.fillRect(px - AP, py - AP, AP, AP); ctx.fillRect(px + AP, py - AP, AP, AP); ctx.fillRect(px - AP, py, AP, AP); ctx.fillRect(px + AP, py, AP, AP); }
        else ctx.fillRect(px, py - 2 * AP, AP, AP * 2);
        ctx.fillStyle = '#3a2a1c'; ctx.fillRect(px, py, AP, AP);
      }
    }
    ctx.restore();
  }
  // day life: butterflies near plants and the jungle edge, now and then a few birds crossing high up
  var BUT = ['#f2d14a', '#f4f1e6', '#e88a3a', '#9fc4e8'];
  function life(ctx, x, y, w, h, t, hr) {
    var day = ramp(hr, 7, 8.5, 16, 17.5), i, j, cell, hh, px, py, f, x0 = Math.floor(x / TS), y0 = Math.floor(y / TS), x1 = Math.ceil((x + w) / TS), y1 = Math.ceil((y + h) / TS), n = 0;
    if (day > 0.01) critters(ctx, x, y, w, h, t, day, 'but');
    // a small flock crosses the whole map now and then, in world space (they stay put when the camera moves).
    // Pixel birds, two wing frames, with a faint shadow on the ground far below.
    var cyc = 40, ph = (t % cyc) / cyc, fl = Math.floor(t / cyc), k, bx, by, up, dir, MW = COLS * TS, MH = cfg.rows * TS, q, sx, sy;
    if (day > 0.01 && ph < 0.6) {
      q = ph / 0.6; dir = hash(fl, 9) < 0.5 ? 1 : -1;
      sx = dir > 0 ? -200 + (MW + 400) * q : MW + 200 - (MW + 400) * q;
      sy = MH * (0.15 + hash(fl, 3) * 0.7) + (hash(fl, 5) - 0.5) * 300 * q;
      for (k = 0; k < 5; k++) {
        bx = sx - dir * (k >> 1) * 22 + dir * (k & 1 ? 0 : 6); by = sy + (k === 0 ? 0 : (k & 1 ? -1 : 1) * ((k + 1) >> 1) * 16) + Math.sin(t * 1.7 + k * 2) * 3;
        bx = Math.round(bx / AP) * AP; by = Math.round(by / AP) * AP;
        if (bx < x - 60 || bx > x + w + 60 || by < y - 60 || by > y + h + 140) continue;
        ctx.globalAlpha = 0.16 * day; ctx.fillStyle = '#1e2a1e';        // shadow, down-right with the sun
        ctx.fillRect(bx + 40 - 2 * AP, by + 96, 5 * AP, AP);
        up = Math.sin(t * 6 + k * 1.3) > 0; ctx.globalAlpha = day;            // white tagak (cattle egrets), seen from above
        ctx.fillStyle = '#c9c6ba'; ctx.fillRect(bx - AP, by + AP, 3 * AP, AP);       // shaded underside
        ctx.fillStyle = '#f4f2ea'; ctx.fillRect(bx - AP, by, 3 * AP, AP); ctx.fillRect(bx + dir * 2 * AP, by, AP, AP); // body + head
        ctx.fillStyle = '#e2a64a'; ctx.fillRect(bx + dir * 3 * AP, by, AP, AP);      // bill
        ctx.fillStyle = '#f4f2ea';
        if (up) { ctx.fillRect(bx - 2 * AP, by - AP, AP, AP); ctx.fillRect(bx - 3 * AP, by - 2 * AP, AP, AP); ctx.fillRect(bx + 2 * AP, by - AP, AP, AP); ctx.fillRect(bx + 3 * AP, by - 2 * AP, AP, AP); }
        else { ctx.fillRect(bx - 3 * AP, by, 2 * AP, AP); ctx.fillRect(bx + 2 * AP, by + AP, 2 * AP, AP); ctx.fillRect(bx - 3 * AP, by + AP, AP, AP); }
      }
    }
    ctx.globalAlpha = 1;
  }
  // smoke from house kalans while someone cooks
  function smoke(ctx, x0, y0, x1, y1, t) {
    var objs = W.objs, i, o, k, ph, sx, sy;
    for (i = 0; i < objs.length; i++) {
      o = objs[i]; if (o.type !== 'stove' || !o.use || o.x < x0 - 2 || o.x > x1 + 2 || o.y < y0 - 3 || o.y > y1 + 2) continue;
      sx = (o.x + o.w * (o.rot & 1 ? 0.5 : 0.3)) * TS; sy = o.y * TS - 6;
      for (k = 0; k < 4; k++) {
        ph = (t * 0.45 + k / 4 + o.id * 0.21) % 1;
        ctx.fillStyle = 'rgba(232,230,222,' + (0.5 * (1 - ph)).toFixed(2) + ')';
        ctx.fillRect(Math.round(sx + Math.sin(ph * 7 + k) * 4 - 3 - ph * 4), Math.round(sy - ph * 40), 6 + ph * 8, 6 + ph * 6);
      }
    }
  }
  // trees and plants sway a little in the wind: a small shear about the foot, stepped by whole art px
  var STILL = { boulder: 1, outcrop: 1, fallen: 1 };
  function sway(species, j, x, t) {
    if (STILL[species]) return 0;
    var g = Math.sin(t * 0.6 + x * 0.004) * 0.5 + 0.5;                // a slow gust moving across the map
    return Math.round((Math.sin(t * (1.6 + (j % 5) * 0.15) + j * 1.7) * (0.6 + g)) * 1.2);
  }
  B.Amb = { reset: function () { wmap = null; FX = null; LV[0] = -1; }, smoke: smoke, water: water, wind: wind, air: air, sway: sway, hash: hash, _flow: function () { prep(); return { FX: FX, FY: FY, KND: KND }; } };
})(window.BRGY);
