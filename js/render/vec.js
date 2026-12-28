// Paints vector shapes with the same wobble + brush streaks as the terrain, cached to canvases per (type, orientation).
(function (B) {
  var cfg = B.cfg, PPT = 128, PAD = 4, J = 0.012, cache = {};
  function hash(a, b, c) {
    var n = (Math.imul(a, 374761393) + Math.imul(b, 668265263) + Math.imul(c, 2147483647) + cfg.seed) | 0;
    n = Math.imul(n ^ (n >>> 13), 1274126177);
    return ((n ^ (n >>> 16)) >>> 0) / 4294967296;
  }
  function sid(s) { var h = 7, i; for (i = 0; i < s.length; i++) h = (Math.imul(h, 31) + s.charCodeAt(i)) | 0; return h; }
  function shade(hex, f) {
    var n = parseInt(hex.slice(1), 16), r = Math.min(255, Math.max(0, (n >> 16) * f)), g = Math.min(255, Math.max(0, ((n >> 8) & 255) * f)), b = Math.min(255, Math.max(0, (n & 255) * f));
    return 'rgb(' + (r | 0) + ',' + (g | 0) + ',' + (b | 0) + ')';
  }
  // geometry of a shape in (maybe transposed) tile coordinates
  function geo(s, tr) {
    return tr ? { x: s.y, y: s.x, w: s.h, h: s.w } : { x: s.x, y: s.y, w: s.w, h: s.h };
  }
  function path(c, s, g, seed, amp, inset) {
    var pts = [], i, n = 0, a, k = PPT, x = g.x, y = g.y, w = g.w, h = g.h, r, q, t, st, cx, cy;
    function P(px, py) {
      var ex = (px - (x + w / 2)), ey = (py - (y + h / 2)), L = Math.sqrt(ex * ex + ey * ey) || 1;
      px -= ex / L * inset; py -= ey / L * inset;
      pts.push((px + (hash(seed, n, 1) - 0.5) * 2 * amp) * k + PAD, (py + (hash(seed, n, 2) - 0.5) * 2 * amp) * k + PAD); n++;
    }
    function edge(x0, y0, x1, y1) { var len = Math.abs(x1 - x0) + Math.abs(y1 - y0), m = Math.max(1, Math.ceil(len / 0.14)), j; for (j = 0; j < m; j++) P(x0 + (x1 - x0) * j / m, y0 + (y1 - y0) * j / m); }
    if (s.k === 'r') {
      r = Math.min(s.rad, w / 2, h / 2);
      edge(x + r, y, x + w - r, y); for (t = 0; t < 4; t++) { a = -1.5708 + t * 0.3927; P(x + w - r + Math.cos(a) * r, y + r + Math.sin(a) * r); }
      edge(x + w, y + r, x + w, y + h - r); for (t = 0; t < 4; t++) { a = t * 0.3927; P(x + w - r + Math.cos(a) * r, y + h - r + Math.sin(a) * r); }
      edge(x + w - r, y + h, x + r, y + h); for (t = 0; t < 4; t++) { a = 1.5708 + t * 0.3927; P(x + r + Math.cos(a) * r, y + h - r + Math.sin(a) * r); }
      edge(x, y + h - r, x, y + r); for (t = 0; t < 4; t++) { a = 3.1416 + t * 0.3927; P(x + r + Math.cos(a) * r, y + r + Math.sin(a) * r); }
    } else {
      for (i = 0; i < 24; i++) { a = i / 24 * 6.2832; P(x + Math.cos(a) * w, y + Math.sin(a) * h); }
    }
    c.beginPath(); c.moveTo(pts[0], pts[1]);
    for (i = 2; i < pts.length; i += 2) c.lineTo(pts[i], pts[i + 1]);
    c.closePath();
  }
  function streak(c, g, col, seed) {
    var k = PPT, i, horiz = g.w >= g.h, len = (horiz ? g.w : g.h) * k, wid = Math.min(g.w, g.h) * k, px, py, ln;
    for (i = 0; i < 9; i++) {
      px = (g.x + g.w * (0.1 + 0.8 * hash(seed, i, 3))) * k + PAD; py = (g.y + g.h * (0.1 + 0.8 * hash(seed, i, 4))) * k + PAD;
      ln = len * (0.12 + 0.22 * hash(seed, i, 5));
      c.save(); c.translate(px, py); c.rotate((horiz ? 0 : 1.5708) + (hash(seed, i, 6) - 0.5) * 0.25);
      c.globalAlpha = 0.28; c.fillStyle = i % 3 === 1 ? shade(col, 0.78) : shade(col, 1.2);
      c.beginPath(); c.ellipse(0, 0, Math.max(4, ln), Math.max(1.5, Math.min(wid * 0.07, 3.5)), 0, 0, 6.2832); c.fill(); c.restore();
    }
  }
  function paint(c, shapes, tr, key) {
    var i, s, g, seed;
    for (i = 0; i < shapes.length; i++) {
      s = shapes[i]; g = geo(s, tr); seed = sid(key) + i * 131;
      if (s.k === 'ring') { path(c, s, g, seed, 0.012, 0); c.lineWidth = s.lw * PPT; c.strokeStyle = s.c; c.stroke(); continue; }
      path(c, s, g, seed + 7, 0.022, 0);
      c.fillStyle = shade(s.c, 0.8); c.fill();
      path(c, s, g, seed, 0.022, 0.012);
      c.fillStyle = shade(s.c, 0.96 + hash(seed, 9, 9) * 0.1); c.fill();
      if (Math.min(g.w, g.h) > 0.1) { c.save(); c.clip(); streak(c, g, s.c, seed); c.restore(); }
    }
  }
  function canvas(def, tr) {
    var cv = document.createElement('canvas'), w = tr ? def.ch : def.cw, h = tr ? def.cw : def.ch;
    cv.width = Math.ceil(w * PPT + PAD * 2); cv.height = Math.ceil(h * PPT + PAD * 2); return cv;
  }
  // z: 0 / 1 layer of the object body; or a prop by name
  function layer(type, tr, z) {
    var key = type + '|' + (tr ? 1 : 0) + '|z' + z, e = cache[key], def = B.art[type], cv;
    if (e) return e;
    var shapes = def.shapes.filter(function (s) { return s.z === z; });
    if (!shapes.length) return (cache[key] = null);
    cv = canvas(def, tr); paint(cv.getContext('2d'), shapes, tr, key);
    return (cache[key] = cv);
  }
  function prop(type, tr, p) {
    var key = type + '|' + (tr ? 1 : 0) + '|p' + p.name, e = cache[key], cv;
    if (e) return e;
    cv = canvas(B.art[type], tr); paint(cv.getContext('2d'), p.shapes, tr, key);
    return (cache[key] = cv);
  }
  var pc = [], GR = ['#2f7f74', '#3f9580', '#55aa82', '#72c07f', '#97d487'], TRUNK = '#4a8f78';
  function R(seed, i) { return hash(seed, i, 11); }
  // lumpy closed curve: lobes of different size, smoothed through midpoints
  function blob(c, x, y, rx, ry, lobes, seed, col, flat) {
    var n = lobes * 3, pts = [], i, a, k, ph = R(seed, 0) * 6.28, rr, j;
    for (i = 0; i < n; i++) {
      a = i / n * 6.2832; k = 1 + 0.2 * Math.sin(a * lobes + ph) + 0.1 * Math.sin(a * (lobes + 2) + R(seed, 1) * 6) + (R(seed, i + 5) - 0.5) * 0.12;
      rr = k; pts.push([x + Math.cos(a) * rx * rr, y + Math.sin(a) * ry * rr * (flat && Math.sin(a) > 0 ? 0.55 : 1)]);
    }
    c.beginPath();
    for (i = 0; i < n; i++) {
      j = (i + 1) % n;
      if (!i) c.moveTo((pts[0][0] + pts[n - 1][0]) / 2, (pts[0][1] + pts[n - 1][1]) / 2);
      c.quadraticCurveTo(pts[i][0], pts[i][1], (pts[i][0] + pts[j][0]) / 2, (pts[i][1] + pts[j][1]) / 2);
    }
    c.closePath(); c.fillStyle = col; c.fill(); c.strokeStyle = B.cfg.pal.ink; c.lineWidth = 1.6; c.stroke();
  }
  function trunk(c, x, yb, yt, w, bend, col) {
    c.beginPath(); c.moveTo(x - w * 1.5, yb); c.quadraticCurveTo(x - w * 0.5 + bend, (yb + yt) / 2, x - w * 0.6 + bend, yt);
    c.lineTo(x + w * 0.6 + bend, yt); c.quadraticCurveTo(x + w * 0.5 + bend, (yb + yt) / 2, x + w * 1.5, yb); c.closePath();
    c.fillStyle = col; c.fill(); c.strokeStyle = B.cfg.pal.ink; c.lineWidth = 1.6; c.stroke();
  }
  function flick(c, x, y, n, seed) { var i; c.strokeStyle = B.cfg.pal.ink; c.lineWidth = 1; c.beginPath(); for (i = 0; i < n; i++) { c.moveTo(x + R(seed, i) * 26, y + R(seed, i + 9) * 14); c.lineTo(x + R(seed, i) * 26 - 3, y + R(seed, i + 9) * 14 + 7); } c.stroke(); }
  // v: 0-2 mushroom-cap trees, 3-4 tall teardrops, 5-6 lumpy bushes, 7 banana, 8 palm
  function plant(v) {
    if (pc[v]) return pc[v];
    var cv = document.createElement('canvas'), c, P = B.cfg.pal, s = 300 + v * 17, k, a, h;
    cv.width = 150; cv.height = 190; c = cv.getContext('2d'); c.lineJoin = 'round'; c.lineCap = 'round';
    if (v <= 2) {
      trunk(c, 75, 184, 104, 9 + v * 2, (v - 1) * 8, TRUNK);
      blob(c, 75 + (v - 1) * 8, 100, 62, 28, 4, s, GR[1], false);
      blob(c, 60 - v * 4, 74, 46, 24, 4, s + 1, GR[2], false);
      blob(c, 88, 52, 38, 20, 3, s + 2, GR[3], false);
      if (v) blob(c, 70, 30, 26, 14, 3, s + 3, GR[4], false);
      flick(c, 60, 80, 3, s);
    } else if (v <= 4) {
      trunk(c, 75, 184, 160, 8, 3, TRUNK);
      h = v === 3 ? 120 : 150;
      blob(c, 75, 184 - h * 0.55 - 20, 38 + (v - 3) * 6, h * 0.5, 3, s, GR[v === 3 ? 1 : 0], true);
      blob(c, 84, 184 - h * 0.62 - 20, 22, h * 0.34, 3, s + 1, GR[2], true);
      flick(c, 62, 70, 3, s);
    } else if (v <= 6) {
      blob(c, 46, 160, 38, 26, 4, s, GR[1], true); blob(c, 100, 158, 40, 28, 4, s + 1, GR[2], true); blob(c, 72, 138, 34, 26, 4, s + 2, GR[3], true);
      flick(c, 58, 134, 3, s);
    } else if (v === 7) {
      trunk(c, 75, 184, 96, 6, 2, TRUNK);
      for (k = 0; k < 5; k++) { a = -2.7 + k * 0.62; c.save(); c.translate(75, 98); c.rotate(a); blob(c, 30, 0, 34, 9, 2, s + k, k % 2 ? GR[2] : GR[3], false); c.restore(); }
    } else {
      trunk(c, 72, 186, 62, 5, 14, '#c9a46a');
      for (k = 0; k < 6; k++) { a = -3.5 + k * 0.62; c.save(); c.translate(84, 64); c.rotate(a); blob(c, 28, 0, 32, 7, 2, s + k, k % 2 ? GR[1] : GR[3], false); c.restore(); }
    }
    return (pc[v] = cv);
  }
  function ln2(c, x0, y0, x1, y1) { c.beginPath(); c.moveTo(x0, y0); c.lineTo(x1, y1); c.stroke(); }
  B.Vec = { plant: plant, blob: blob, layer: layer, prop: prop, PPT: PPT, PAD: PAD, hash: hash, shade: shade };
})(window.BRGY);
