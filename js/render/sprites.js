(function (B) {
  var A = B.atlas, img = new Image(), S = { ready: false, img: img };
  img.onload = function () { S.ready = true; };
  img.src = A.src;
  S.vill = new Image(); S.villReady = false;
  S.vill.onload = function () { S.villReady = true; };
  S.vill.src = B.vart.src;
  S.plants = new Image(); S.plantsReady = false;
  S.plants.onload = function () { S.plantsReady = true; };
  S.plants.src = B.plants.src;
  // pixel plant: bottom row on y, trunk on x, with a flat shadow down-right
  S.plant = function (ctx, d, x, y) {
    var k = B.plants.k;
    ctx.fillStyle = B.cfg.paint.shadow;
    ctx.beginPath(); ctx.ellipse(x + 4 * k, y - k, Math.min(d.w, 26) * k * 0.4, 2.5 * k, 0, 0, 6.2832); ctx.fill();
    ctx.drawImage(S.plants, d.x, d.y, d.w, d.h, x - d.ax * k, y - d.h * k, d.w * k, d.h * k);
  };
  S.get = function (g, n) { return A.sprites[g] && A.sprites[g][n]; };
  S.list = function (g, prefix) {
    var o = [], k, grp = A.sprites[g];
    for (k in grp) if (k.indexOf(prefix) === 0) o.push(k);
    o.sort(function (a, b) { return (+a.slice(prefix.length)) - (+b.slice(prefix.length)); });
    return o;
  };
  // draw sprite d with its bottom-centre on (x,y), world scale k (world units per atlas px); optional rotation about the anchor
  S.stand = function (ctx, d, x, y, k, rot, alpha) {
    var bb = d.bb || [0, 0, d.w, d.h], cx = (bb[0] + bb[2]) / 2, by = bb[3];
    if (alpha !== undefined) ctx.globalAlpha = alpha;
    if (rot) {
      ctx.save(); ctx.translate(x, y); ctx.rotate(rot);
      ctx.drawImage(img, d.x, d.y, d.w, d.h, -cx * k, -by * k, d.w * k, d.h * k); ctx.restore();
    } else ctx.drawImage(img, d.x, d.y, d.w, d.h, x - cx * k, y - by * k, d.w * k, d.h * k);
    if (alpha !== undefined) ctx.globalAlpha = 1;
  };
  B.Sprites = S;
})(window.BRGY);
