(function (B) {
  var cfg = B.cfg;
  var cam = { x: 0, y: 0, zoom: 1, tz: 1, ax: 0, ay: 0, vx: 0, vy: 0, floor: cfg.zoomMin || 0 };

  B.cam = cam;
  B.camera = {
    minZoom: function (vw, vh) {
      return Math.max(vw / (cfg.cols * cfg.tile), vh / (cfg.rows * cfg.tile), cam.floor || 0); // big map: don't draw all of it at once
    },
    clamp: function (vw, vh) {
      var W = cfg.cols * cfg.tile, H = cfg.rows * cfg.tile, mz = this.minZoom(vw, vh);
      cam.zoom = Math.max(cam.zoom, vw / W, vh / H, cfg.zoomMin || 0); // the adaptive floor only moves tz, so zoom eases in
      cam.tz = Math.max(mz, Math.min(cfg.zoomMax, cam.tz));
      var ox = cam.x, oy = cam.y;
      cam.x = Math.max(0, Math.min(W - vw / cam.zoom, cam.x));
      cam.y = Math.max(0, Math.min(H - vh / cam.zoom, cam.y));
      if (cam.x !== ox) cam.vx = 0;
      if (cam.y !== oy) cam.vy = 0;
    },
    zoomBy: function (sx, sy, factor, vw, vh) {
      cam.tz = Math.max(this.minZoom(vw, vh), Math.min(cfg.zoomMax, cam.tz * factor));
      cam.ax = sx; cam.ay = sy;
    },
    // per rendered frame (real dt): eased keyboard pan and eased zoom
    step: function (dt, keys, vw, vh) {
      var dx = (keys.d || keys.arrowright ? 1 : 0) - (keys.a || keys.arrowleft ? 1 : 0);
      var dy = (keys.s || keys.arrowdown ? 1 : 0) - (keys.w || keys.arrowup ? 1 : 0);
      if (dx && dy) { dx *= 0.7071; dy *= 0.7071; }
      var sp = cfg.panSpeed / cam.zoom, k = 1 - Math.exp(-cfg.panAccel * dt);
      cam.vx += (dx * sp - cam.vx) * k;
      cam.vy += (dy * sp - cam.vy) * k;
      if (Math.abs(cam.vx) < 0.5 && !dx) cam.vx = 0;
      if (Math.abs(cam.vy) < 0.5 && !dy) cam.vy = 0;
      cam.x += cam.vx * dt;
      cam.y += cam.vy * dt;
      if (Math.abs(cam.tz - cam.zoom) > 1e-4) {
        var wx = cam.ax / cam.zoom + cam.x, wy = cam.ay / cam.zoom + cam.y;
        cam.zoom += (cam.tz - cam.zoom) * (1 - Math.exp(-cfg.zoomSmooth * dt));
        if (Math.abs(cam.tz - cam.zoom) < 1e-4) cam.zoom = cam.tz;
        cam.x = wx - cam.ax / cam.zoom;
        cam.y = wy - cam.ay / cam.zoom;
      }
      this.clamp(vw, vh);
    },
    centerOn: function (tx, ty, vw, vh) {
      cam.x = (tx + 0.5) * cfg.tile - vw / 2 / cam.zoom;
      cam.y = (ty + 0.5) * cfg.tile - vh / 2 / cam.zoom;
    }
  };
})(window.BRGY);
