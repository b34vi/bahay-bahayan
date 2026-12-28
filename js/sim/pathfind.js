(function (B) {
  var W = B.World, cfg = B.cfg, COLS = cfg.cols, ROWS = cfg.rows, N = COLS * ROWS;
  var g = new Float32Array(N), parent = new Int32Array(N), seen = new Int32Array(N), closed = new Int32Array(N);
  var HCAP = N * 8, heapI = new Int32Array(HCAP), heapF = new Float32Array(HCAP), hn = 0, stamp = 0;
  var DX = [1, -1, 0, 0, 1, 1, -1, -1], DY = [0, 0, 1, -1, 1, -1, 1, -1];

  function push(i, f) {
    if (hn >= HCAP) return;
    var c = hn++, p;
    while (c > 0) {
      p = (c - 1) >> 1;
      if (heapF[p] <= f) break;
      heapI[c] = heapI[p]; heapF[c] = heapF[p]; c = p;
    }
    heapI[c] = i; heapF[c] = f;
  }
  var popF = 0;
  function pop() {
    var top = heapI[0], i = heapI[--hn], f = heapF[hn], c = 0, l, r;
    popF = heapF[0];
    if (hn > 0) {
      for (;;) {
        l = c * 2 + 1; r = l + 1;
        if (l >= hn) break;
        if (r < hn && heapF[r] < heapF[l]) l = r;
        if (heapF[l] >= f) break;
        heapI[c] = heapI[l]; heapF[c] = heapF[l]; c = l;
      }
      heapI[c] = i; heapF[c] = f;
    }
    return top;
  }
  function h(x, y, tx, ty) {
    var dx = Math.abs(x - tx), dy = Math.abs(y - ty);
    return Math.max(dx, dy) + 0.414 * Math.min(dx, dy);
  }

  // writes tile indices (excluding start) into out; returns length, or -1 if no path
  function find(sx, sy, tx, ty, out, max, ok) { // ok(x, y): optional passability test (animals); default = villagers
    var WK = ok || walk;
    var s = sy * COLS + sx, t = ty * COLS + tx, k, len, i, x, y, nx, ny, ni, ng, step;
    if (s === t) return 0;
    if (!WK(tx, ty)) return -1;
    stamp++; hn = 0;
    seen[s] = stamp; g[s] = 0; parent[s] = -1;
    push(s, h(sx, sy, tx, ty));
    var found = false;
    while (hn > 0) {
      i = pop();
      if (closed[i] === stamp) continue;
      closed[i] = stamp;
      if (i === t) { found = true; break; }
      x = i % COLS; y = (i / COLS) | 0;
      for (k = 0; k < 8; k++) {
        nx = x + DX[k]; ny = y + DY[k];
        if (!WK(nx, ny)) continue;
        if (k >= 4 && (!WK(x + DX[k], y) || !WK(x, y + DY[k]))) continue;
        ni = ny * COLS + nx;
        if (closed[ni] === stamp) continue;
        step = k >= 4 ? 1.414 : 1;
        ng = g[i] + step;
        if (seen[ni] !== stamp || ng < g[ni]) {
          seen[ni] = stamp; g[ni] = ng; parent[ni] = i;
          push(ni, ng + h(nx, ny, tx, ty));
        }
      }
    }
    if (!found) return -1;
    len = 0;
    for (i = t; i !== s; i = parent[i]) len++;
    if (len > max) return -1;
    k = len;
    for (i = t; i !== s; i = parent[i]) out[--k] = i;
    return len;
  }

  function walk(x, y) { return W.walkable(x, y); }
  B.Path = { find: find };
})(window.BRGY);
