// Garbage truck (side view, 72 x 46 art px, faces right) parked on the map edge, and the kolektor (a cast sprite with an
// orange vest + cap) walking to the bins. Both drawn in the y-sorted row pass. Scale: villager 29 art px tall, truck 46.
(function (B) {
  var cfg = B.cfg, TS = cfg.tile, TK = B.Truck, K = 2, W = 72, H = 46;
  var cv = document.createElement('canvas'), g = cv.getContext('2d'); cv.width = W; cv.height = H;
  function r(x, y, w, h, c) { g.fillStyle = c; g.fillRect(x, y, w, h); }
  // dump box (old green barangay truck, wooden side boards on top), cab right
  r(3, 10, 44, 22, '#3f7a4a'); r(3, 10, 44, 2, '#5c9c64'); r(3, 29, 44, 3, '#2c5634');
  for (var k = 7; k < 46; k += 6) r(k, 12, 1, 17, '#2f6038');                                  // ribs
  r(3, 3, 44, 7, '#8a6a42'); r(3, 3, 44, 1, '#a8844f'); for (k = 3; k < 47; k += 11) r(k, 3, 1, 7, '#5e4528');   // side boards
  r(6, 0, 9, 3, '#6a5a3a'); r(15, 1, 7, 2, '#3a6aa0'); r(23, 0, 6, 3, '#c8b890'); r(31, 1, 8, 2, '#7a8a4a'); r(36, 0, 2, 1, '#d84a30');  // sacks heaped
  r(10, 16, 28, 8, '#e8e2c8'); r(12, 18, 3, 4, '#3f7a4a'); r(17, 18, 8, 1, '#3f7a4a'); r(17, 21, 6, 1, '#3f7a4a'); r(27, 18, 9, 4, '#e8762a'); // plain stripes, no brand
  r(48, 12, 18, 20, '#d8c24a'); r(48, 12, 18, 2, '#ecd86c'); r(65, 18, 3, 14, '#c0a838');       // cab
  r(54, 14, 10, 8, '#9ac4d0'); r(55, 15, 3, 2, '#d0e8ec'); r(49, 14, 4, 16, '#b8a238'); r(50, 22, 2, 1, '#333');   // window, door, handle
  r(66, 26, 4, 3, '#e8e2c8'); r(67, 20, 2, 2, '#f8f0a0');                                      // bumper, headlight
  r(2, 32, 68, 3, '#3a3a3a');                                                                   // chassis
  [[11, 35], [24, 35], [57, 35]].forEach(function (p) { r(p[0] - 5, p[1], 11, 10, '#1e1e1e'); r(p[0] - 5, p[1], 11, 1, '#2e2e2e'); r(p[0] - 2, p[1] + 3, 5, 4, '#6a6a6a'); r(p[0] - 1, p[1] + 4, 3, 2, '#9a9a9a'); });
  r(0, 26, 3, 6, '#b84a30');                                                                   // tail light / rear
  // supplier truck (E3): small closed delivery truck, blue cab, cream box with stacked cartons painted on the side
  var cv2 = document.createElement('canvas'), g2 = cv2.getContext('2d'); cv2.width = W; cv2.height = H;
  (function () {
    function q(x, y, w, h, c) { g2.fillStyle = c; g2.fillRect(x, y, w, h); }
    q(3, 4, 44, 28, '#e6dcc0'); q(3, 4, 44, 2, '#f4ecd6'); q(3, 29, 44, 3, '#b8ac8c'); q(46, 4, 1, 28, '#b8ac8c');
    q(8, 13, 10, 8, '#c08a4a'); q(19, 13, 10, 8, '#b07a3c'); q(13, 6, 10, 7, '#c89458'); q(30, 15, 9, 6, '#c08a4a');   // cartons
    [[8, 13, 10], [19, 13, 10], [13, 6, 10], [30, 15, 9]].forEach(function (b) { q(b[0], b[1] + 3, b[2], 1, '#8a5a2c'); });
    q(6, 23, 36, 4, '#3a6aa0'); q(6, 23, 36, 1, '#5a8ac0');                                     // stripe, no brand
    q(48, 12, 18, 20, '#3a6aa0'); q(48, 12, 18, 2, '#5a8ac0'); q(65, 18, 3, 14, '#2c5482');
    q(54, 14, 10, 8, '#9ac4d0'); q(55, 15, 3, 2, '#d0e8ec'); q(49, 14, 4, 16, '#2c5482'); q(50, 22, 2, 1, '#ddd');
    q(66, 26, 4, 3, '#e8e2c8'); q(67, 20, 2, 2, '#f8f0a0'); q(2, 32, 68, 3, '#3a3a3a');
    [[12, 35], [57, 35]].forEach(function (p) { q(p[0] - 5, p[1], 11, 10, '#1e1e1e'); q(p[0] - 5, p[1], 11, 1, '#2e2e2e'); q(p[0] - 2, p[1] + 3, 5, 4, '#6a6a6a'); q(p[0] - 1, p[1] + 4, 3, 2, '#9a9a9a'); });
    q(0, 26, 3, 6, '#b84a30');
  })();
  // kolektor: cast row 9 with the shirt colour swapped to an orange vest + a cap
  var VA = B.vart, img = new Image(), crew = null, ped = null; img.src = VA.src;
  var driver = null;
  img.onload = function () { crew = recolor(3, [232, 118, 42]); driver = recolor(5, [70, 110, 170]); };
  // a cast row with its shirt colour swapped (kolektor: orange vest; naglalako: faded khaki)
  function recolor(row, to) {
    var c = document.createElement('canvas'), cg = c.getContext('2d'), x, y, p, d, cnt = {}, best = '', bn = 0;
    c.width = img.width; c.height = VA.h * 3; cg.drawImage(img, 0, row * 3 * VA.h, img.width, VA.h * 3, 0, 0, img.width, VA.h * 3);
    d = cg.getImageData(0, 0, c.width, c.height);
    for (y = 15; y < 20; y++) for (x = 6 + 8 * VA.w; x < 14 + 8 * VA.w; x++) { p = (y * c.width + x) * 4; if (d.data[p + 3] > 200) { var key = d.data[p] + ',' + d.data[p + 1] + ',' + d.data[p + 2]; cnt[key] = (cnt[key] || 0) + 1; if (cnt[key] > bn) { bn = cnt[key]; best = key; } } }
    var b = best.split(',').map(Number);
    for (p = 0; p < d.data.length; p += 4) {
      if (d.data[p + 3] < 200 || ((p / 4) / c.width | 0) % VA.h < 12) continue;
      var dr = d.data[p] - b[0], dg = d.data[p + 1] - b[1], db = d.data[p + 2] - b[2], l;
      if (dr * dr + dg * dg + db * db < 2200) { l = (d.data[p] + d.data[p + 1] + d.data[p + 2]) / (b[0] + b[1] + b[2] + 1); d.data[p] = Math.min(255, to[0] * l); d.data[p + 1] = Math.min(255, to[1] * l); d.data[p + 2] = Math.min(255, to[2] * l); }
    }
    cg.putImageData(d, 0, 0); return c;
  }
  function drawTruck(ctx, TK, cv) {
    var a = TK.a, slide = (1 - a) * 2 * TS, px, py = TK.y * TS + TS * 0.4, flip = TK.side === 1;
    if (TK.side === 3) px = TK.x * TS - slide - W * K * 0.15;
    else if (TK.side === 1) px = TK.x * TS + slide + W * K * 0.15;
    else px = TK.x * TS + (TK.side === 0 ? -1 : 1) * 0 + slide;
    if (TK.side === 0) py = Math.max(py, H * K * 0.55);
    ctx.save(); ctx.globalAlpha = Math.max(0, Math.min(1, a));
    ctx.fillStyle = 'rgba(30,40,25,0.3)'; ctx.fillRect(Math.round(px - W * K / 2 + 6), Math.round(py - 6), W * K - 12, 10);
    ctx.translate(Math.round(px), Math.round(py - H * K)); if (flip) ctx.scale(-1, 1);
    ctx.imageSmoothingEnabled = false; ctx.drawImage(cv, -W * K / 2, 0, W * K, H * K);
    ctx.restore();
  }
  // driving trucks (js/sim/drive.js): baked art/trucks.png from claude/trucks_plate.py (rows: supplier, garbage + kolektor,
  // garbage empty step; cols E0 E1 W0 W1 at 104 px, then S0 S1 N0 N1 at 48 px; row 60 tall, wheels on y 57)
  var TI = new Image(); TI.src = 'art/trucks.png';
  function drawDrive(ctx, v, row) {
    if (!TI.complete) return;
    var k = 2, i, d, f = Math.floor(v.dist / 0.35) % 2, sx, sw, ax;
    for (i = 0; i < v.dust.length; i++) {                         // dust puffs
      d = v.dust[i]; var u = d.t / cfg.drive.dustLife;
      ctx.fillStyle = 'rgba(216,196,154,' + (0.45 * (1 - u)).toFixed(3) + ')';
      var r = (3 + u * 7) * k; ctx.fillRect(Math.round(d.x * TS - r), Math.round(d.y * TS - r * 0.6 - u * 6 * k), Math.round(r * 2), Math.round(r * 1.2));
    }
    if (v.dir === 1 || v.dir === 3) { sw = 104; sx = (v.dir === 1 ? 0 : 2 * 104) + f * 104; ax = 55; }
    else { sw = 48; sx = 4 * 104 + (v.dir === 0 ? 0 : 2 * 48) + f * 48; ax = 24; }
    ctx.save(); ctx.imageSmoothingEnabled = false;
    ctx.drawImage(TI, sx, row * 60, sw, 60, Math.round(v.x * TS - ax * k), Math.round(v.y * TS + TS * 0.4 - 57 * k), sw * k, 60 * k);
    ctx.restore();
  }
  function drawCrew(ctx, c, crew) {
    var foot = c.y * TS + TS * 0.3, vx = c.x * TS, f = c.ph === 1 ? Math.floor(c.walked / VA.stride) % 8 : 8, k = VA.k;
    ctx.fillStyle = cfg.paint.shadow; ctx.beginPath(); ctx.ellipse(vx, foot, 5 * k, 1.5 * k, 0, 0, 6.2832); ctx.fill();
    ctx.save(); ctx.translate(Math.round(vx), Math.round(foot)); ctx.scale(c.view === 1 ? c.flip : 1, 1); ctx.imageSmoothingEnabled = false;
    ctx.drawImage(crew, f * VA.w, c.view * VA.h, VA.w, VA.h, -10 * k, -28 * k, VA.w * k, VA.h * k);
    ctx.fillStyle = crew === driver ? '#2c5482' : '#e8762a'; ctx.fillRect(-4 * k, -29 * k, 8 * k, 2 * k); ctx.fillRect(c.view === 1 ? 2 * k : -4 * k, -27 * k, 4 * k, k);   // cap
    if (c.box) { ctx.fillStyle = '#c08a4a'; ctx.fillRect(-5 * k, -19 * k, 10 * k, 7 * k); ctx.fillStyle = '#8a5a2c'; ctx.fillRect(-5 * k, -16 * k, 10 * k, k); }   // carton held in front
    if (c.sack) { ctx.fillStyle = '#3a6aa0'; ctx.fillRect(4 * k, -20 * k, 6 * k, 7 * k); ctx.fillStyle = '#2a4a70'; ctx.fillRect(5 * k, -21 * k, 4 * k, k); }   // sack over the shoulder
    ctx.restore();
  }
  // naglalako: baked art/peddler.png (claude/peddler_plate.py BAKE): row = carry style (0 pingga, 1 bike, 2 bakol), col = view
  var PI = new Image(); PI.src = 'art/peddler.png';
  function drawPed(ctx, c) {
    if (!PI.complete) return;
    var foot = c.y * TS + TS * 0.3, vx = c.x * TS, k = 2, bob = c.ph === 1 ? (Math.floor(c.walked / 0.3) % 2) * k : 0;
    ctx.fillStyle = cfg.paint.shadow; ctx.beginPath(); ctx.ellipse(vx, foot, (c.style === 1 && c.view === 1 ? 14 : 8) * k, 2 * k, 0, 0, 6.2832); ctx.fill();
    ctx.save(); ctx.translate(Math.round(vx), Math.round(foot - bob)); if (c.view === 1 && c.flip < 0) ctx.scale(-1, 1); ctx.imageSmoothingEnabled = false;
    ctx.drawImage(PI, c.view * 64, (c.style || 0) * 48, 64, 48, -32 * k, -44 * k, 64 * k, 48 * k);
    ctx.restore();
  }
  B.TruckArt = {
    row: function (ctx, y) {                                    // call once per row in the y-sorted pass
      var P = B.Peddler;
      if (P && P.on && Math.floor(P.c.y) === y) drawPed(ctx, P.c);
      var SP = B.Store;
      if (SP && SP.on) { if (Math.floor(SP.y) === y) { if (SP.drv) drawDrive(ctx, SP.drv, 0); else drawTruck(ctx, SP, cv2); } if (SP.c && driver && Math.floor(SP.c.y) === y) drawCrew(ctx, SP.c, driver); }
      if (!TK.on) return;
      if (Math.floor(TK.y) === y) { if (TK.drv) drawDrive(ctx, TK.drv, TK.ph === 2 ? 2 : 1); else drawTruck(ctx, TK, cv); }
      if (TK.crew && crew && Math.floor(TK.crew.y) === y) drawCrew(ctx, TK.crew, crew);
    },
    draw: function () {}
  };
})(window.BRGY);
