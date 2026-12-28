// P65 walls and doors (study-build-walls13.py). Art px: face 22 + top 6 = 28 tall, 16 = 1 tile, 2 world px each.
(function (B) {
  var cfg = B.cfg, W = B.World, COLS = cfg.cols, TS = cfg.tile, K = 2, H = 22, CAP = 6, FH = H + CAP;
  var BAM = ['#7a5c2c', '#a07f3e', '#c3a05b', '#dcc078', '#efdc9e'], WOOD = ['#2e1a14', '#55291f', '#7a3d28'];
  var STONE = ['#3a3d3c', '#5f6560', '#878d84', '#b2b5a8', '#d6d6c8'], SHUT = ['#2f5f86', '#7badca', '#b8d3e8'], PLY = ['#6b4a2c', '#9a7044', '#c2955c', '#d6ae74'];
  var TAB = ['#4a3b2e', '#6e5a46', '#8a7560', '#a28c74', '#b8a48a'], YER = ['#5c666c', '#8a9499', '#a3acb0', '#b6bec1', '#c9d0d2'], RUST = ['#8a4a26', '#a8653a', '#9a5a32'];
  var PAL = [[BAM[1], BAM[3], BAM[0]], [STONE[3], STONE[4], STONE[2]], [TAB[2], TAB[4], TAB[1]], [YER[2], YER[3], YER[1]]]; // base, lit, dark per material (0 lala, 1 block, 2 tabla, 3 yero)
  var cache = {}, q = 0, c = null;

  function rnd(n) { q = (Math.imul(q ^ (q >>> 15), 0x2C1B3C6D) + 0x9E3779B9) | 0; return (q >>> 0) % n; }
  function dot(x, y, w, col, h) { c.fillStyle = col; c.fillRect(x, y, w, h || 1); }

  function sawali(y0) {
    var x, y, v, col;
    for (y = 0; y < H; y++) for (x = 0; x < 16; x++) {
      v = ((((x / 5) | 0) % 2 === 0 ? x + y : x - y) % 4 + 4) % 4;
      col = v < 2 ? BAM[3] : BAM[2];
      if (rnd(100) < 8) col = v >= 2 ? BAM[1] : BAM[4];
      dot(x, y0 + y, 1, col);
    }
    dot(0, y0, 16, BAM[1]); dot(0, y0 + H - 2, 16, BAM[1]); dot(0, y0 + H - 1, 16, BAM[0]);
    dot(0, y0, 2, BAM[2], H); dot(1, y0, 1, BAM[1], H);
    for (y = 3; y < H - 2; y += 6) dot(0, y0 + y, 2, BAM[0]);
  }
  function cement(y0) {
    var x, y, i, row;
    dot(0, y0, 16, STONE[3], H);
    for (y = 0; y < H; y++) {
      row = ((H - 1 - y) / 5) | 0;
      if ((H - 1 - y) % 5 === 4) dot(0, y0 + y, 16, STONE[2]);
      for (x = (row % 2) * 4; x < 16; x += 8) dot(x, y0 + y, 1, STONE[2]);
    }
    for (i = 0; i < H; i++) dot(rnd(14), y0 + rnd(H), 2, [STONE[3], STONE[4], '#a7aa9e'][rnd(3)]);
    dot(0, y0 + H - 1, 16, STONE[1]);
  }
  function tabla(y0) {                       // horizontal wooden planks (tabla), 4 px boards, dark seams, nails at the posts
    var x, y, b, col;
    for (y = 0; y < H; y++) {
      b = (y / 4) | 0;
      for (x = 0; x < 16; x++) {
        col = (y % 4 === 3) ? TAB[0] : (y % 4 === 0 ? TAB[3] : TAB[2]);
        if (b % 2 && y % 4 !== 3 && rnd(100) < 10) col = TAB[1];
        if (y % 4 === 1 && rnd(100) < 6) col = TAB[4];
        dot(x, y0 + y, 1, col);
      }
      if (y % 4 === 3) continue;
    }
    for (y = 1; y < H; y += 4) { dot(1, y0 + y, 1, TAB[0]); dot(14, y0 + y, 1, TAB[0]); }
    dot(0, y0, 1, TAB[1], H); dot(15, y0, 1, TAB[1], H); dot(0, y0 + H - 1, 16, TAB[0]);
  }
  function yero(y0) {                        // corrugated GI sheet: soft ribs, lap seam, rust streaks running down from the nails
    var x, y, v, col;
    for (y = 0; y < H; y++) for (x = 0; x < 16; x++) {
      v = x % 4; col = v === 0 ? YER[1] : v === 1 ? YER[2] : v === 2 ? YER[4] : YER[3];
      dot(x, y0 + y, 1, col);
    }
    dot(0, y0 + 10, 16, YER[0]); dot(0, y0 + 11, 16, YER[4]);                  // lap seam: upper sheet over lower
    for (x = 2; x < 16; x += 4) {
      dot(x, y0 + 1, 1, YER[0]); dot(x, y0 + 9, 1, YER[0]); dot(x, y0 + H - 3, 1, YER[0]);
      if (rnd(3)) { var L = 2 + rnd(4); dot(x, y0 + 12, 1, RUST[rnd(3)], L); }   // streak below the seam nail
    }
    for (x = 0; x < 16; x++) if (rnd(100) < 45) dot(x, y0 + H - 2, 1, RUST[rnd(3)]);   // rusty bottom edge
    dot(0, y0 + H - 1, 16, YER[0]);
  }
  var FACE = [sawali, cement, tabla, yero];
  function cap(m) {
    var p = PAL[m], i;
    dot(0, 0, 16, p[0], CAP); dot(0, 1, 16, p[1]); dot(0, CAP - 1, 16, p[2]);
    for (i = 0; i < 4; i++) dot(rnd(14), 1 + rnd(3), 2, rnd(2) ? p[2] : p[1]);
  }
  function winKubo() { // tukod shutter propped open
    var y = CAP + 3, r, i, w;
    dot(3, y + 1, 10, WOOD[0], 13); dot(2, y + 14, 12, BAM[0]); dot(2, y + 13, 12, BAM[4]);
    for (r = 0; r < 5; r++) {
      w = 12 + 2 * ((r * 2 / 5) | 0);
      for (i = 0; i < w; i++) dot(8 - w / 2 + i, y + r, 1, i % 3 ? '#a35f38' : WOOD[2]);
    }
    dot(1, y + 5, 14, WOOD[1]); dot(3, y + 6, 10, '#140c08', 2);
    for (i = 0; i <= 6; i++) dot(5 + i, y + 12 - i, 1, BAM[4]);
  }
  function winBlock() { // jalousie with grill
    var y = CAP + 5, r;
    dot(2, y, 12, STONE[4], 14);
    for (r = 0; r < 12; r++) dot(3, y + 1 + r, 10, [SHUT[2], SHUT[1], SHUT[0]][r % 3]);
    dot(8, y + 1, 1, STONE[4], 12); dot(5, y + 1, 1, STONE[0], 12); dot(11, y + 1, 1, STONE[0], 12);
    dot(2, y + 14, 13, STONE[1]);
  }
  function post(x, m) {
    var p = PAL[m], y;
    dot(x, CAP, 3, p[0], H); dot(x + 1, CAP, 1, p[1], H); dot(x + 2, CAP, 1, p[2], H); dot(x, CAP, 1, p[2], H);
    for (y = 4; y < H - 1; y += 7) dot(x, CAP + y, 3, p[2]);
  }
  function door(m, open) {
    var i, k;
    post(0, m); post(13, m);
    if (open) {
      dot(3, CAP, 4, m ? PLY[1] : BAM[2], H); dot(6, CAP, 1, m ? PLY[0] : BAM[0], H); dot(3, FH - 1, 4, m ? PLY[0] : BAM[0]);
      dot(3, CAP + 2, 3, m ? PLY[0] : WOOD[2]); dot(3, FH - 3, 3, m ? PLY[0] : WOOD[2]);
    } else if (!m) {
      for (i = 0; i < 10; i++) dot(3 + i, CAP, 1, [BAM[3], BAM[2], BAM[0]][i % 3], H);
      for (k = 0; k < 2; k++) dot(3, CAP + (k ? H - 3 : 2), 10, WOOD[2]);
      dot(11, CAP + 11, 1, WOOD[0], 2); dot(3, FH - 1, 10, WOOD[1]);
    } else {
      dot(3, CAP, 10, PLY[2], H); dot(3, CAP, 1, PLY[1], H); dot(12, CAP, 1, PLY[0], H);
      dot(5, CAP + 2, 4, PLY[3]); dot(8, CAP + 5, 3, PLY[3]); dot(5, CAP + 8, 3, PLY[3]);
      dot(10, CAP + 11, 2, STONE[0], 2); dot(3, FH - 1, 10, PLY[0]);
    }
    cap(m);
  }

  // cached 16 x 28 sprite. type: 0 east-west piece (x0..x1), 1 south end face, 2 door closed, 3 door open, 4 east-west with window
  function sprite(m, type, x0, x1, va) {
    var key = m + '.' + type + '.' + x0 + '.' + x1 + '.' + va, cv = cache[key], t;
    if (cv) return cv;
    cv = cache[key] = document.createElement('canvas'); cv.width = 16; cv.height = FH;
    c = cv.getContext('2d'); q = 1234 + va * 7919 + m * 31;
    if (type === 2 || type === 3) { door(m, type === 3); return cv; }
    FACE[m](CAP);
    if (type !== 1) {
      if (type === 4) (m === 1 || m === 3 ? winBlock : winKubo)();
      cap(m);
      if (x0 > 0) c.clearRect(0, 0, x0, FH);
      if (x1 < 16) c.clearRect(x1, 0, 16 - x1, FH);
    } else {
      t = c.getImageData(5, CAP, 6, H); c.clearRect(0, 0, 16, FH); c.putImageData(t, 5, CAP);
      dot(10, CAP, 1, PAL[m][2], H);
    }
    return cv;
  }

  function at(x, y) { return x >= 0 && y >= 0 && x < COLS && y < cfg.rows ? W.wall[y * COLS + x] : 0; }
  function has(x, y) { return at(x, y) === W.WALL; }
  function ew(x, y) { return at(x - 1, y) !== 0 || at(x + 1, y) !== 0; }

  // door in a north-south wall: seen edge on, so the wall breaks
  function side(x, y) { return at(x, y) === W.DOOR && !ew(x, y) && (at(x, y - 1) !== 0 || at(x, y + 1) !== 0); }
  // side door in the front door's own language: wall width, post shading, same materials, no outline
  function sideDoor(ctx, x, y, m, open) {
    var px = x * TS, top = (y * 16 - 22) * K, p = PAL[m];
    function r(ax, ay, w, h, col) { ctx.fillStyle = col; ctx.fillRect(px + ax * K, top + ay * K, w * K, h * K); }
    function leaf(ay, h) {
      if (m) { r(5, ay, 6, h, PLY[2]); r(5, ay, 1, h, PLY[1]); r(10, ay, 1, h, PLY[0]); }
      else { r(5, ay, 2, h, BAM[3]); r(7, ay, 1, h, BAM[0]); r(8, ay, 2, h, BAM[2]); r(10, ay, 1, h, BAM[0]); }
    }
    function jamb(ay) { r(4, ay, 8, 3, p[0]); r(4, ay + 1, 8, 1, p[1]); r(4, ay + 2, 8, 1, p[2]); }
    if (open) { r(5, 3, 6, 20, 'rgba(60,35,10,0.18)'); leaf(3, 3); leaf(20, 3); } // halves slid into the ends
    else {
      leaf(3, 20);
      if (m) { r(6, 6, 1, 4, PLY[3]); r(8, 9, 1, 3, PLY[3]); r(7, 17, 1, 3, PLY[3]); r(9, 13, 2, 2, STONE[0]); }
      else { r(5, 5, 6, 1, WOOD[2]); r(5, 20, 6, 1, WOOD[2]); r(9, 13, 1, 2, WOOD[0]); }
    }
    jamb(0); jamb(23);
  }

  function put(ctx, cv, x, y) { ctx.drawImage(cv, x * TS, (y + 1) * TS - FH * K, 16 * K, FH * K); }
  // north-south wall top between art-px rows y0..y1 of column x
  function strip(ctx, x, y0, y1, m, seed) {
    var p = PAL[m], px = x * TS + 5 * K, n = (y1 - y0) * K, i;
    ctx.fillStyle = p[0]; ctx.fillRect(px, y0 * K, 6 * K, n);
    ctx.fillStyle = p[1]; ctx.fillRect(px + K, y0 * K, K, n);
    ctx.fillStyle = p[2]; ctx.fillRect(px + 5 * K, y0 * K, K, n);
    for (i = y0 + 3; i < y1 - 2; i += 5) {
      ctx.fillStyle = (i + seed) % 2 ? p[2] : p[1];
      ctx.fillRect(px + (2 + (i + seed) % 2) * K, i * K, K, 2 * K);
    }
  }
  function cracks(ctx, x, y, hp) {
    var bx = x * TS + 10 + (x * 7 + y * 3) % 12, top = (y + 1) * TS - H * K;
    ctx.fillStyle = 'rgba(46,26,20,0.5)';
    for (var i = 0; i < 6; i++) ctx.fillRect(bx + [0, 2, 2, 4, 2, 4][i], top + 4 + i * 4, 2, 4);
    if (hp < 40) for (i = 0; i < 4; i++) ctx.fillRect(bx - 2 - i * 2, top + 16 + i * 4, 2, 4);
  }

  // all wall tiles of row y, left to right, then the tops that run down into this row
  function row(ctx, y, x0, x1, villagers) {
    var x, i, m, n, s, a, b, j, v, open, top;
    for (x = x0; x < x1; x++) {
      i = y * COLS + x;
      if (!W.wall[i]) continue;
      m = W.mat[i];
      if (W.wall[i] === W.DOOR) {
        open = false;
        for (j = 0; j < villagers.length; j++) {
          v = villagers[j];
          if (Math.abs(v.x - x - 0.5) < 0.8 && Math.abs(v.y - y - 0.5) < 0.9) { open = true; break; }
        }
        if (side(x, y)) sideDoor(ctx, x, y, m, open);
        else put(ctx, sprite(m, open ? 3 : 2, 0, 16, (x + y) & 3), x, y);
        continue;
      }
      n = has(x, y - 1); s = has(x, y + 1);
      if (ew(x, y)) {
        a = at(x - 1, y) || !(n || s) ? 0 : 5; b = at(x + 1, y) || !(n || s) ? 16 : 11;
        put(ctx, sprite(m, W.win[i] ? 4 : 0, a, b, (x * 3 + y) & 3), x, y);
      } else {
        top = (y + 1) * 16 - FH;
        if (!s && !side(x, y + 1)) put(ctx, sprite(m, 1, 0, 16, (x * 3 + y) & 3), x, y);
        strip(ctx, x, top, top + (s ? 1 : CAP), m, x + y);
      }
      if (W.hp[i] < 70) cracks(ctx, x, y, W.hp[i]);
    }
    for (x = x0; x < x1; x++) {
      if (!has(x, y) || !has(x, y - 1)) continue;
      top = y * 16 - FH;
      strip(ctx, x, top + (ew(x, y - 1) ? CAP - 1 : 1), top + 16 + (ew(x, y) ? 1 : (has(x, y + 1) ? 1 : CAP)), W.mat[y * COLS + x], x + y);
    }
  }

  // flat ground shadow: each wall footprint swept along the sun vector, one union fill, outdoors only
  function sweep(ctx, x0, y0, x1, y1, dx, dy) {
    ctx.moveTo(x0, y0); ctx.lineTo(x1, y0);
    if (dx >= 0) { ctx.lineTo(x1 + dx, y0 + dy); ctx.lineTo(x1 + dx, y1 + dy); ctx.lineTo(x0 + dx, y1 + dy); ctx.lineTo(x0, y1); }
    else { ctx.lineTo(x1, y1); ctx.lineTo(x1 + dx, y1 + dy); ctx.lineTo(x0 + dx, y1 + dy); ctx.lineTo(x0 + dx, y0 + dy); }
    ctx.closePath();
  }
  function shadows(ctx, x0, x1, y0, y1) {
    var sh = cfg.shadow, x, y, i, a, b, n;
    if (sh.a <= 0.01) return;
    ctx.save();
    ctx.beginPath(); ctx.rect((x0 - 3) * TS, (y0 - 3) * TS, (x1 - x0 + 6) * TS, (y1 - y0 + 6) * TS);
    for (y = y0; y < y1; y++) for (x = x0; x < x1; x++) {
      i = y * COLS + x;
      if (W.floor[i]) ctx.rect(x * TS, y * TS, TS, TS);
      else if (W.wall[i]) { // the room side of a wall tile is indoors too
        if (W.floor[i + 1] || W.floor[i + 1 - COLS] || W.floor[i + 1 + COLS]) ctx.rect(x * TS + 22, y * TS, TS - 22, TS);
        if (W.floor[i - 1] || W.floor[i - 1 - COLS] || W.floor[i - 1 + COLS]) ctx.rect(x * TS, y * TS, 10, TS);
      }
    }
    ctx.clip('evenodd');
    ctx.beginPath();
    for (y = Math.max(0, y0 - 1); y < y1; y++) {
      for (x = Math.max(0, x0 - 2); x < Math.min(COLS, x1 + 2); x++) {
        i = y * COLS + x;
        if (!W.wall[i]) continue;
        if (ew(x, y)) {
          n = at(x, y - 1) !== 0 || at(x, y + 1) !== 0;
          a = at(x - 1, y) || !n ? 0 : 10; b = at(x + 1, y) || !n ? TS : 22;
          sweep(ctx, x * TS + a, (y + 1) * TS - 8, x * TS + b, (y + 1) * TS, sh.x, sh.y);
          if (at(x, y - 1)) sweep(ctx, x * TS + 10, y * TS, x * TS + 22, (y + 1) * TS - 8, sh.x, sh.y);
        } else {
          sweep(ctx, x * TS + 10, y * TS + (at(x, y - 1) ? 0 : TS - 8), x * TS + 22, (y + 1) * TS, sh.x, sh.y);
        }
      }
    }
    ctx.fillStyle = 'rgb(31,52,70)'; ctx.globalAlpha = sh.a; ctx.fill();
    ctx.restore();
  }

  B.Walls = { row: row, shadows: shadows };
})(window.BRGY);
