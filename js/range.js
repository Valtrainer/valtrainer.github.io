/* A small first-person range for the browser: VALORANT's field of view and turn rate, 2D canvas, no dependencies.
   Used by the home page (20 heads), the crosshair tester, the spray lab and the blind sens test.
   Nothing leaves the page: results live in memory, your sens and crosshair in this browser's own storage. */
(function () {
  "use strict";

  var DEG = Math.PI / 180;
  var DEG_PER_COUNT = 0.07;                          // VALORANT: degrees per mouse count at sens 1
  var VFOV = 2 * Math.atan(Math.tan(51.5 * DEG) * 9 / 16); // 103 degrees across at 16:9
  var EYE = 1.65, HEAD_R = 0.14, NEAR = 0.08;

  /* ---------- What the visitor told us (this browser only) ---------- */
  var KEY = "vt-setup";
  var setup = { sens: 0.35, dpi: 800, code: "0;P;c;1;h;0;0l;4;0o;2;0a;1;0f;0;1b;0", enemy: "red", scale: 1, sound: true, set: false };
  try { var saved = JSON.parse(localStorage.getItem(KEY) || "null"); if (saved) for (var k in setup) if (typeof saved[k] === typeof setup[k]) setup[k] = saved[k]; } catch (e) { /* storage blocked */ }
  function save(patch) {
    for (var k in patch) setup[k] = patch[k];
    try { localStorage.setItem(KEY, JSON.stringify(setup)); } catch (e) { /* storage blocked */ }
  }

  /* ---------- Sound: two short tones, made here ---------- */
  var ac = null;
  function blip(kind) {
    if (!setup.sound) return;
    try {
      ac = ac || new (window.AudioContext || window.webkitAudioContext)();
      if (ac.state === "suspended") ac.resume();
      var t = ac.currentTime, g = ac.createGain(); g.connect(ac.destination);
      if (kind === "shot") {
        var len = 0.07, buf = ac.createBuffer(1, ac.sampleRate * len, ac.sampleRate), d = buf.getChannelData(0);
        for (var i = 0; i < d.length; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / d.length, 3);
        var s = ac.createBufferSource(), f = ac.createBiquadFilter(); f.type = "lowpass"; f.frequency.value = 1500;
        s.buffer = buf; s.connect(f); f.connect(g); g.gain.value = 0.16; s.start(t);
      } else {
        var o = ac.createOscillator(); o.type = "triangle"; o.frequency.setValueAtTime(kind === "head" ? 1320 : 520, t);
        g.gain.setValueAtTime(kind === "head" ? 0.16 : 0.08, t); g.gain.exponentialRampToValueAtTime(0.001, t + 0.16);
        o.connect(g); o.start(t); o.stop(t + 0.17);
      }
    } catch (e) { /* no audio */ }
  }

  function rng(seed) { var s = seed >>> 0 || 1; return function () { s ^= s << 13; s >>>= 0; s ^= s >>> 17; s ^= s << 5; s >>>= 0; return s / 4294967296; }; }
  function css(c, k) { k = k || 1; return "rgb(" + Math.min(255, c[0] * k | 0) + "," + Math.min(255, c[1] * k | 0) + "," + Math.min(255, c[2] * k | 0) + ")"; }

  var PAPER = [[178, 172, 160], [214, 208, 196], [190, 66, 66], [150, 140, 124], [168, 164, 154], [150, 176, 196]];
  var BOXES = [ // x0, x1, z0 (near), z1 (far), height, colour (3 cover, 4 raised floor)
    [-14, -7, -25, -30, 1.1, 4], [4.6, 6.2, -13, -14.6, 1.35, 3], [-6.4, -5, -16, -17.4, 1.35, 3], [8.6, 11.4, -21.5, -24, 2.5, 3], [-1.1, 0.4, -24, -25.5, 1.2, 3]
  ];

  function Range(canvas, opt) {
    opt = opt || {};
    var ctx = canvas.getContext("2d", { alpha: false });
    var W = 0, H = 0, F = 1, dpr = 1;
    var yaw = opt.yaw || 0, pitch = opt.pitch || 0, rp = 0, ry = 0; // aim, plus the gun's kick
    var pal = opt.palette || PAPER, xh = null, enemy = opt.enemy || null;
    var run = null, target = null, marks = [], fx = [], raf = 0, locked = false, held = false, last = 0;
    var self = { setup: setup };

    function size() {
      var r = canvas.getBoundingClientRect();
      dpr = Math.min(2, window.devicePixelRatio || 1);
      var w = Math.max(200, Math.round(r.width * dpr)), h = Math.max(150, Math.round(r.height * dpr));
      if (w !== canvas.width || h !== canvas.height) { canvas.width = w; canvas.height = h; }
      W = w; H = h; F = (H / 2) / Math.tan(VFOV / 2);
      // Never wider than VALORANT's 103 degrees: a very wide strip is cropped top and bottom instead.
      F = Math.max(F, (W / 2) / Math.tan(51.5 * DEG));
    }

    /* ---------- World to screen ---------- */
    var cy_, sy_, cp_, sp_;
    function camera() { var a = (yaw + ry) * DEG, b = (pitch + rp) * DEG; cy_ = Math.cos(a); sy_ = Math.sin(a); cp_ = Math.cos(b); sp_ = Math.sin(b); }
    function cam(x, y, z) { // camera space: right, up, forward
      y -= EYE;
      var f = -z * cy_ + x * sy_, r = x * cy_ + z * sy_;
      return [r, y * cp_ - f * sp_, f * cp_ + y * sp_];
    }
    function poly(pts, fill, stroke, lw) {
      var a = pts.map(function (p) { return cam(p[0], p[1], p[2]); }), out = [];
      for (var i = 0; i < a.length; i++) { // clip against the near plane
        var p = a[i], q = a[(i + 1) % a.length], pi = p[2] > NEAR, qi = q[2] > NEAR;
        if (pi) out.push(p);
        if (pi !== qi) { var t = (NEAR - p[2]) / (q[2] - p[2]); out.push([p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t, NEAR]); }
      }
      if (out.length < 3) return;
      ctx.beginPath();
      out.forEach(function (p, i) { var x = W / 2 + F * p[0] / p[2], y = H / 2 - F * p[1] / p[2]; if (i) ctx.lineTo(x, y); else ctx.moveTo(x, y); });
      ctx.closePath();
      if (fill) { ctx.fillStyle = fill; ctx.fill(); ctx.strokeStyle = fill; ctx.lineWidth = 1; ctx.stroke(); }
      if (stroke) { ctx.strokeStyle = stroke; ctx.lineWidth = lw || 1; ctx.stroke(); }
    }
    function line(a, b, color, w) {
      a = cam(a[0], a[1], a[2]); b = cam(b[0], b[1], b[2]);
      if (a[2] <= NEAR && b[2] <= NEAR) return;
      if (a[2] <= NEAR || b[2] <= NEAR) {
        var t = (NEAR - a[2]) / (b[2] - a[2]), m = [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, NEAR];
        if (a[2] <= NEAR) a = m; else b = m;
      }
      ctx.beginPath(); ctx.moveTo(W / 2 + F * a[0] / a[2], H / 2 - F * a[1] / a[2]); ctx.lineTo(W / 2 + F * b[0] / b[2], H / 2 - F * b[1] / b[2]);
      ctx.strokeStyle = color; ctx.lineWidth = w || 1; ctx.stroke();
    }
    function project(x, y, z) { var p = cam(x, y, z); return p[2] <= NEAR ? null : [W / 2 + F * p[0] / p[2], H / 2 - F * p[1] / p[2], F / p[2]]; }

    /* ---------- The room: floor, a wall in shade, one in normal light, one in sun, crates, sky ---------- */
    function room() {
      var hz = H / 2 + F * Math.tan((pitch + rp) * DEG), g = ctx.createLinearGradient(0, hz - F * 0.9, 0, hz);
      g.addColorStop(0, css(pal[5], 0.86)); g.addColorStop(1, css(pal[5], 1.08));
      ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
      poly([[-14, 0, 3], [14, 0, 3], [14, 0, -30], [-14, 0, -30]], css(pal[0]));
      var ln = "rgba(0,0,0,.10)", i;
      for (i = -12; i <= 12; i += 4) line([i, 0, 3], [i, 0, -30], ln, dpr);
      for (i = 0; i >= -28; i -= 4) line([-14, 0, i], [14, 0, i], ln, dpr);
      poly([[-14, 0.005, 3], [-9, 0.005, 3], [-8, 0.005, -30], [-14, 0.005, -30]], "rgba(20,24,34,.34)");
      var fl = ctx.createLinearGradient(0, hz, 0, H); fl.addColorStop(0, "rgba(255,255,255,.10)"); fl.addColorStop(1, "rgba(20,24,34,.16)");
      if (hz < H) { ctx.fillStyle = fl; ctx.fillRect(0, Math.max(0, hz), W, H); }
      function wall(a, b, k) {
        poly([[a[0], 0, a[1]], [b[0], 0, b[1]], [b[0], 4.6, b[1]], [a[0], 4.6, a[1]]], css(pal[1], k));
        poly([[a[0], 4.6, a[1]], [b[0], 4.6, b[1]], [b[0], 5.2, b[1]], [a[0], 5.2, a[1]]], css(pal[2], k));
        poly([[a[0], 0, a[1]], [b[0], 0, b[1]], [b[0], 0.35, b[1]], [a[0], 0.35, a[1]]], css(pal[2], k * 0.9));
      }
      wall([-14, -30], [14, -30], 1); wall([-14, 3], [-14, -30], 0.55); wall([14, -30], [14, 3], 1.18);
      for (i = -26; i < 3; i += 4) { line([-14, 0.35, i], [-14, 4.6, i], ln, dpr); line([14, 0.35, i], [14, 4.6, i], ln, dpr); }
      for (i = -12; i <= 12; i += 4) line([i, 0.35, -30], [i, 4.6, -30], ln, dpr);
    }
    function box(b) {
      var c = pal[b[5]], x0 = b[0], x1 = b[1], z0 = b[2], z1 = b[3], h = b[4], e = "rgba(0,0,0,.18)";
      poly([[x0 - 0.5, 0.01, z0 + 0.1], [x1, 0.01, z0 + 0.1], [x1, 0.01, z1], [x0 - 0.5, 0.01, z1]], "rgba(20,24,34,.28)");
      if (x1 < 0) poly([[x1, 0, z0], [x1, 0, z1], [x1, h, z1], [x1, h, z0]], css(c, 0.72), e, dpr);
      if (x0 > 0) poly([[x0, 0, z0], [x0, 0, z1], [x0, h, z1], [x0, h, z0]], css(c, 0.72), e, dpr);
      if (h < EYE) poly([[x0, h, z0], [x1, h, z0], [x1, h, z1], [x0, h, z1]], css(c, 1.16), e, dpr);
      poly([[x0, 0, z0], [x1, 0, z0], [x1, h, z0], [x0, h, z0]], css(c), e, dpr);
    }

    /* ---------- A target: a dark figure with the enemy outline. Local units are metres. ---------- */
    var BODY = [ // [colour, points]
      ["#2a2d36", [[-0.05, 0.92], [-0.2, 0.9], [-0.215, 0.5], [-0.185, 0.1], [-0.25, 0], [-0.1, 0], [-0.09, 0.1], [-0.07, 0.5]]],
      ["#25282f", [[0.05, 0.92], [0.2, 0.9], [0.2, 0.52], [0.17, 0.12], [0.21, 0], [0.07, 0], [0.08, 0.12], [0.065, 0.5]]],
      ["#33363f", [[-0.19, 1.02], [0.19, 1.02], [0.205, 0.86], [0, 0.78], [-0.205, 0.86]]],
      ["#3a3e48", [[-0.09, 1.51], [0.09, 1.51], [0.23, 1.44], [0.205, 1.15], [0.17, 0.97], [-0.17, 0.97], [-0.205, 1.15], [-0.23, 1.44]]],
      ["#4b505c", [[-0.13, 1.43], [0.13, 1.43], [0.155, 1.12], [0.12, 1.05], [-0.12, 1.05], [-0.155, 1.12]]],
      ["#2f323b", [[-0.15, 1.46], [-0.26, 1.42], [-0.345, 1.17], [-0.3, 1.1], [-0.07, 1.15], [-0.05, 1.23], [-0.24, 1.21], [-0.16, 1.35]]],
      ["#2f323b", [[0.15, 1.46], [0.26, 1.42], [0.325, 1.15], [0.27, 1.08], [0.04, 1.22], [0.07, 1.3], [0.22, 1.2], [0.16, 1.35]]],
      ["#15171c", [[0.18, 1.33], [0.13, 1.41], [0.02, 1.34], [-0.13, 1.22], [-0.2, 1.12], [-0.17, 1.09], [-0.04, 1.17], [-0.03, 1.08], [0.02, 1.08], [0.05, 1.23]]],
      ["#5b5f6a", [[-0.05, 1.58], [0.05, 1.58], [0.07, 1.49], [-0.07, 1.49]]]
    ];
    function drawTarget(t, alpha) {
      var c = enemy || window.VTX.ENEMY[setup.enemy] || [250, 50, 50];
      poly([[t.x - 0.4, 0.02, t.z + 0.16], [t.x + 0.2, 0.02, t.z + 0.16], [t.x + 0.2, 0.02, t.z - 0.24], [t.x - 0.9, 0.02, t.z - 0.24]], "rgba(20,24,34," + 0.32 * alpha + ")");
      var p = project(t.x, EYE, t.z);
      if (!p) return;
      var s = p[2];
      function path(pts) { ctx.beginPath(); pts.forEach(function (q, i) { var x = p[0] + q[0] * s, y = p[1] + (EYE - q[1]) * s; if (i) ctx.lineTo(x, y); else ctx.moveTo(x, y); }); ctx.closePath(); }
      function head(r) { ctx.beginPath(); ctx.ellipse(p[0], p[1], HEAD_R * 0.86 * s + r, HEAD_R * s + r, 0, 0, 7); }
      ctx.globalAlpha = alpha; ctx.lineJoin = "round";
      ctx.strokeStyle = css(c); ctx.lineWidth = Math.max(3 * dpr, s * 0.05);
      BODY.forEach(function (b) { path(b[1]); ctx.stroke(); }); head(0); ctx.stroke();
      BODY.forEach(function (b) { path(b[1]); ctx.fillStyle = b[0]; ctx.fill(); });
      head(0); ctx.fillStyle = "#6a6e79"; ctx.fill();
      ctx.beginPath(); ctx.ellipse(p[0], p[1] - 0.035 * s, HEAD_R * 0.86 * s, HEAD_R * 0.76 * s, 0, Math.PI, 0); ctx.fillStyle = "#23262e"; ctx.fill(); // hair
      if (s > 26 * dpr) { ctx.fillStyle = "#15171c"; ctx.fillRect(p[0] - 0.085 * s, p[1] - 0.02 * s, 0.17 * s, 0.04 * s); } // visor
      ctx.globalAlpha = 1;
    }
    /* Where the view ray meets the target's plane: [u, v] in metres from the head's centre. */
    function offset(t, dx, dy) {
      var a = (yaw + ry) * DEG, b = (pitch + rp) * DEG;
      if (dx || dy) { a += Math.atan(dx / F); b += Math.atan(dy / F); }
      var ty = Math.atan2(t.x, -t.z), d = Math.sqrt(t.x * t.x + t.z * t.z), da = a - ty;
      if (Math.abs(da) > 1.4) return [99, 99];
      return [d * Math.tan(da), Math.tan(b) * d / Math.cos(da)];
    }
    function zone(o) {
      if (o[0] * o[0] + o[1] * o[1] <= HEAD_R * HEAD_R) return "head";
      var v = o[1] + EYE;
      if (v > 0 && v < 1.52 && Math.abs(o[0]) < (v > 1 ? 0.25 : 0.17)) return "body";
      return "miss";
    }

    function draw() {
      if (!W) size();
      camera(); room();
      var list = BOXES.map(function (b) { return { d: Math.max(b[2], b[3]), f: function () { box(b); } }; });
      if (target) list.push({ d: target.z, f: function () { drawTarget(target, 1); } });
      if (opt.dummy && !run) opt.dummy.forEach(function (t) { list.push({ d: t.z, f: function () { drawTarget(t, 1); } }); });
      fx.forEach(function (e) { if (e.t) list.push({ d: e.t.z, f: function () { drawTarget(e.t, Math.max(0, 1 - e.age / 0.16)); } }); });
      list.sort(function (a, b) { return a.d - b.d; }).forEach(function (i) { i.f(); });
      marks.forEach(function (m) {
        var p = project(m.x, m.y, m.z); if (!p) return;
        ctx.beginPath(); ctx.arc(p[0], p[1], Math.max(2 * dpr, 0.028 * p[2]), 0, 7); ctx.fillStyle = m.c; ctx.fill();
      });
      if (xh) window.VTX.draw(ctx, xh, W / 2, H / 2, 1);
      if (run && run.hud) {
        ctx.font = "600 " + 15 * dpr + "px Bahnschrift, 'DIN Alternate', sans-serif"; ctx.textAlign = "center";
        var txt = run.hud(), w = ctx.measureText(txt).width + 24 * dpr;
        ctx.fillStyle = "rgba(15,25,35,.82)"; ctx.fillRect(W / 2 - w / 2, 12 * dpr, w, 28 * dpr);
        ctx.fillStyle = "#ece8e1"; ctx.fillText(txt, W / 2, 31 * dpr);
      }
    }

    /* ---------- Heads: one target after another, only a head hit clears it ---------- */
    function spawn() {
      var r = run, from = yaw, best = null, i;
      for (i = 0; i < 60; i++) {
        var z = -(9 + r.rand() * 15), x = (r.rand() * 2 - 1) * 11.5, a = Math.atan2(x, -z) / DEG, step = Math.abs(a - from);
        if (step < 6 || step > 34 || (r.touch && Math.abs(a) > r.maxYaw)) continue;
        if (BOXES.some(function (b) { return x > b[0] - 0.8 && x < b[1] + 0.8 && z < b[2] + 1.2 && z > b[3] - 5; })) continue;
        best = { x: x, z: z }; break;
      }
      target = best || { x: from > 0 ? -4 : 4, z: -12 };
      var d = Math.sqrt(target.x * target.x + target.z * target.z), ty = Math.atan2(target.x, -target.z) / DEG;
      r.cur = { t0: performance.now(), y0: yaw, p0: pitch, dy: ty - yaw, dp: -pitch, rad: Math.atan(HEAD_R / d) / DEG, dist: d, path: [], shots: 0 };
      r.cur.D = Math.sqrt(r.cur.dy * r.cur.dy + r.cur.dp * r.cur.dp);
    }
    /* The first flick: where the mouse first came to rest (its speed under 15 % of the peak), or where the first shot was fired. */
    function landing(c) {
      var P = c.path, peak = 0, ip = 0, i, sp = [];
      if (P.length < 6) return null;
      for (i = 0; i < P.length; i++) {
        var j = i; while (j > 0 && P[i][0] - P[j][0] < 14) j--;
        var dt = P[i][0] - P[j][0];
        sp[i] = dt > 0 ? Math.sqrt(Math.pow(P[i][1] - P[j][1], 2) + Math.pow(P[i][2] - P[j][2], 2)) / dt : 0;
        if (sp[i] > peak) { peak = sp[i]; ip = i; }
      }
      if (!peak) return null;
      var end = P[P.length - 1];
      for (i = ip + 1; i < P.length; i++) {
        var gap = P[i][0] - P[i - 1][0] > 30;
        if (gap) { end = P[i - 1]; break; }
        if (sp[i] < peak * 0.15) { end = P[i]; break; }
        if (c.shotAt && P[i][0] >= c.shotAt) { end = P[i]; break; }
      }
      var ux = c.dy / c.D, uy = c.dp / c.D, a = end[1] - c.y0, b = end[2] - c.p0;
      return { along: a * ux + b * uy - c.D, across: -a * uy + b * ux, D: c.D, rad: c.rad };
    }
    function fire(dx, dy) {
      var r = run, now = performance.now();
      if (!r || r.mode !== "heads" || !target || now - r.lastShot < 100) return;
      r.lastShot = now; r.shots++; r.cur.shots++; if (!r.cur.shotAt) r.cur.shotAt = now;
      var z = zone(offset(target, dx || 0, dy || 0));
      blip("shot");
      if (z !== "head") { if (z === "body") { r.body++; blip("body"); } draw(); return; }
      blip("head");
      r.kills.push({ ms: now - r.cur.t0, first: r.cur.shots === 1, shots: r.cur.shots, D: r.cur.D, rad: r.cur.rad, land: r.touch ? null : landing(r.cur) });
      fx.push({ t: target, age: 0 }); target = null;
      if (r.touch && dx != null) { /* fixed view on touch screens */ }
      if (r.kills.length >= r.n) finish(); else spawn();
    }

    /* ---------- Spray: hold to fire, the gun kicks the view, you pull it back ---------- */
    function sprayShot(now) {
      var r = run, g = r.gun, i = r.fired, last = g.p.length - 1, u = Math.random(), a = Math.random() * 2 * Math.PI;
      var err = g.s[Math.min(i, g.s.length - 1)], e = Math.tan(err * DEG) * u * u, o = offset(target), d = r.dist;
      var hit = [o[0] + Math.cos(a) * e * d, o[1] + Math.sin(a) * e * d], z = zone(hit);
      r.hits.push({ u: hit[0], v: hit[1], z: z, pull: r.py0 - pitch, side: yaw - r.yw0, kick: rp, drift: ry });
      marks.push({ x: target.x + hit[0], y: EYE + hit[1], z: target.z + 0.02, c: z === "head" ? "#ff4655" : z === "body" ? "#fac446" : "#1d2733" });
      r.fired++; blip("shot");
      r.heat = Math.min(r.fired, last);
      if (r.fired > g.prot && Math.random() < 0.1) r.side = -r.side;
      r.next = now + 1000 / g.rps;
      if (r.fired >= r.n) finish();
    }

    function finish() {
      var r = run; run = null; held = false; target = null; rp = ry = 0;
      if (document.pointerLockElement === canvas) document.exitPointerLock();
      if (document.fullscreenElement === canvas.parentNode) document.exitFullscreen();
      if (opt.onDone) opt.onDone(r);
      draw(); loop();
    }
    self.stop = function () { if (!run) return; var r = run; run = null; target = null; marks = []; rp = ry = 0; held = false; if (opt.onStop) opt.onStop(r); draw(); };

    function loop() {
      cancelAnimationFrame(raf);
      last = performance.now();
      raf = requestAnimationFrame(function tick(now) {
        var dt = Math.min(0.1, (now - last) / 1000); last = now;
        fx = fx.filter(function (e) { e.age += dt; return e.age < 0.16; });
        var r = run;
        if (r && r.mode === "spray") {
          if (held && now >= r.next) { r.next = r.next || now; sprayShot(now); r = run; }
          if (r) {
            var g = r.gun, h = r.heat, i = Math.min(Math.floor(h), g.p.length - 1), f = h - i, n = Math.min(i + 1, g.p.length - 1);
            r.sb += Math.max(-dt / 0.3, Math.min(dt / 0.3, r.side - r.sb));
            var wantP = h > 0 ? g.p[i] + (g.p[n] - g.p[i]) * f : 0, wantY = h > 0 ? (g.y[i] + (g.y[n] - g.y[i]) * f) * r.sb : 0, k = 1 - Math.exp(-dt * 40);
            rp += (wantP - rp) * k; ry += (wantY - ry) * k;
          }
        }
        draw();
        if (run || fx.length) raf = requestAnimationFrame(tick);
      });
    }

    /* ---------- Input ---------- */
    function move(e) {
      if (!run || (!locked && !run.fake)) return;
      var ev = e.getCoalescedEvents ? e.getCoalescedEvents() : null;
      if (!ev || !ev.length) ev = [e];
      ev.forEach(function (m) {
        var k = DEG_PER_COUNT * run.sens * setup.scale;
        yaw += m.movementX * k; pitch = Math.max(-80, Math.min(80, pitch - m.movementY * k));
        if (run && run.cur) run.cur.path.push([m.timeStamp || performance.now(), yaw, pitch]);
      });
    }
    canvas.addEventListener("pointermove", move);
    canvas.addEventListener("pointerdown", function (e) {
      if (!run) return;
      if (e.pointerType === "touch" && run.mode === "heads") {
        var b = canvas.getBoundingClientRect(); e.preventDefault();
        fire((e.clientX - b.left) * dpr - W / 2, H / 2 - (e.clientY - b.top) * dpr); return;
      }
      if (e.button !== 0) return;
      if (!locked && !run.fake) { lock(); return; }
      if (run.mode === "spray") { if (!held) { held = true; run.next = performance.now(); run.py0 = pitch; run.yw0 = yaw; } } else fire();
    });
    window.addEventListener("pointerup", function (e) { if (e.button === 0 && held) { held = false; if (run && run.mode === "spray" && run.fired >= 3) finish(); } });
    document.addEventListener("pointerlockchange", function () {
      var now = document.pointerLockElement === canvas;
      if (locked && !now && run) { locked = false; self.stop(); return; }
      locked = now;
      if (now && run && run.mode === "heads" && !target) spawn();
    });
    document.addEventListener("keydown", function (e) {
      if (!run || (e.key !== "f" && e.key !== "F") || e.ctrlKey || e.metaKey) return;
      e.preventDefault();
      if (document.fullscreenElement) document.exitFullscreen(); else if (canvas.parentNode.requestFullscreen) canvas.parentNode.requestFullscreen().catch(function () { /* refused */ });
    });
    function lock() {
      if (!canvas.requestPointerLock) return Promise.reject(new Error("no pointer lock"));
      var p;
      try { p = canvas.requestPointerLock({ unadjustedMovement: true }); } catch (e) { p = null; }
      if (p && p.catch) return p.catch(function () { return canvas.requestPointerLock(); });
      return Promise.resolve();
    }

    /* o: { mode: "heads" | "spray", n, sens, seed, gun, dist } */
    self.start = function (o) {
      size(); marks = []; fx = []; rp = ry = 0; yaw = 0; pitch = o.mode === "heads" ? -2 : 0;
      var touch = !!o.touch;
      run = { mode: o.mode, n: o.n || 20, sens: o.sens || setup.sens, rand: rng(o.seed || (Math.random() * 1e9 | 0)), shots: 0, body: 0, kills: [], lastShot: 0, touch: touch, fake: !!o.fake, began: performance.now(), tag: o.tag };
      if (touch) { run.maxYaw = Math.atan(W / 2 / F) / DEG * 0.8; pitch = -3; }
      if (o.mode === "spray") {
        run.gun = o.gun; run.dist = o.dist || 15; run.n = o.n || o.gun.mag; run.fired = 0; run.hits = []; run.heat = 0; run.side = o.gun.side; run.sb = o.gun.side; run.next = 0;
        target = { x: 0, z: -run.dist };
        run.hud = function () { return run.fired ? run.fired + " / " + run.n : "Hold to spray " + o.gun.n + ", pull down to stay on"; };
      } else {
        run.hud = function () { return run.kills.length || touch ? run.kills.length + " / " + run.n : "Hit the head. F for full screen, Esc to stop"; };
        if (touch || run.fake) spawn(); else target = null;
      }
      if (!touch && !run.fake) lock().catch(function () { self.stop(); if (opt.onError) opt.onError(); });
      loop();
    };
    self.fire = fire;
    self.aim = function (dy, dp) { move({ movementX: dy, movementY: dp, timeStamp: performance.now() }); };
    self.hold = function (on) { held = on; if (on && run) { run.next = performance.now(); run.py0 = pitch; run.yw0 = yaw; } };
    self.state = function () { return { yaw: yaw, pitch: pitch, target: target, run: run, rp: rp, ry: ry }; };
    self.setPalette = function (p) { pal = p || PAPER; if (!run) draw(); };
    self.setEnemy = function (c) { enemy = c; if (!run) draw(); };
    self.setXhair = function (s) { xh = s; if (!run) draw(); };
    self.look = function (y, p) { if (run) return; yaw = y; pitch = p; draw(); };
    self.clear = function () { marks = []; draw(); };
    self.redraw = function () { size(); draw(); };
    if (window.ResizeObserver) new ResizeObserver(function () { size(); draw(); }).observe(canvas);
    window.addEventListener("resize", function () { size(); draw(); });
    var first = window.VTX && window.VTX.decode(setup.code); xh = first ? first.primary : null;
    size(); draw();
    return self;
  }

  /* ---------- Reading a run ---------- */
  function median(a) { if (!a.length) return 0; a = a.slice().sort(function (x, y) { return x - y; }); var m = a.length >> 1; return a.length % 2 ? a[m] : (a[m - 1] + a[m]) / 2; }
  function summary(r) {
    var over = 0, under = 0, on = 0, L = [];
    r.kills.forEach(function (k) {
      if (!k.land) return;
      L.push(k.land);
      if (Math.abs(k.land.along) <= k.rad) on++; else if (k.land.along > 0) over++; else under++;
    });
    return { ms: median(r.kills.map(function (k) { return k.ms; })), first: r.kills.filter(function (k) { return k.first; }).length, n: r.kills.length,
      acc: r.shots ? r.kills.length / r.shots : 0, shots: r.shots, body: r.body, over: over, under: under, on: on, lands: L };
  }

  function touchOnly() { try { return window.matchMedia("(hover: none) and (pointer: coarse)").matches; } catch (e) { return false; } }
  window.VTRange = { create: Range, setup: setup, save: save, summary: summary, median: median, touchOnly: touchOnly, HEAD_R: HEAD_R, EYE: EYE, rng: rng, DEG_PER_COUNT: DEG_PER_COUNT };
})();
