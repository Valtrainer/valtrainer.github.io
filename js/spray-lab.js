/* The spray chart: every gun's recoil on a paper target, the mouse travel it takes at your sens, and a spray of your own next to it. */
(function () {
  "use strict";
  var G = window.VT_GUNS, V = window.VTRange, $ = function (id) { return document.getElementById(id); }, D = Math.PI / 180, touch = V.touchOnly();
  if (!$("target")) return;
  var gun = G.filter(function (g) { return g.n === "Vandal"; })[0], dist = 10, mine = null, shown = 1e9, timer = 0, sample = null;
  var INK = "#17212b", DIM = "#6d6a62", LINE = "#cfc8ba", RED = "#d8323f";
  var wrap = $("spray-range"), range = V.create($("range"), {
    onDone: done, onStop: close,
    onError: function () { close(); $("say").textContent = "Your browser didn't let the page hold the mouse. Try Chrome, Edge or Firefox on a PC."; }
  });

  /* ---------- Gun buttons ---------- */
  var holder = $("guns"), groups = [];
  G.forEach(function (g) { var k = groups.filter(function (q) { return q.c === g.c; })[0]; if (!k) groups.push(k = { c: g.c, l: [] }); k.l.push(g); });
  groups.forEach(function (k) {
    var h = document.createElement("h3"), s = document.createElement("div"); k.t = k.c === "Heavy" ? "Machine guns" : k.c + "s"; h.textContent = k.t; s.className = "seg"; s.setAttribute("role", "group"); s.setAttribute("aria-label", k.t);
    k.l.forEach(function (g) { var b = document.createElement("button"); b.type = "button"; b.textContent = g.n; g.btn = b; b.addEventListener("click", function () { gun = g; mine = null; play(); update(); }); s.append(b); });
    var d = document.createElement("div"); d.append(h, s); holder.append(d);
  });

  function cm(deg) { return deg / (V.DEG_PER_COUNT * V.setup.sens) / V.setup.dpi * 2.54; }
  function num(v, d) { return (Math.round(v * Math.pow(10, d)) / Math.pow(10, d)).toString(); }
  function count() { return gun.auto ? Math.min(gun.mag, 30) : Math.min(gun.mag, gun.p.length); }
  function at(a, i) { return a[Math.min(i, a.length - 1)]; }

  /* ---------- Canvas ---------- */
  function begin(id) {
    var c = $(id), r = c.getBoundingClientRect(), k = Math.min(2, window.devicePixelRatio || 1), w = Math.max(200, Math.round(r.width)), h = Math.max(200, Math.round(r.height));
    if (c.width !== w * k || c.height !== h * k) { c.width = w * k; c.height = h * k; }
    var x = c.getContext("2d"); x.setTransform(k, 0, 0, k, 0, 0); x.clearRect(0, 0, w, h); x.font = "14px 'Segoe UI', system-ui, sans-serif"; x.lineJoin = "round"; return { x: x, w: w, h: h };
  }

  /* The paper target: a person at the chosen distance, the aim on the head, and where each bullet goes if you don't pull. */
  function target() {
    var q = begin("target"), x = q.x, n = Math.min(count(), shown), all = count(), i, lab = 0, top = 0.35, wide = 0.7;
    var P = []; for (i = 0; i < all; i++) { P.push([Math.tan(at(gun.y, i) * gun.side * D) * dist, Math.tan(at(gun.p, i) * D) * dist, Math.tan(at(gun.s, i) * D) * dist]); top = Math.max(top, P[i][1] + P[i][2]); wide = Math.max(wide, Math.abs(P[i][0]) + P[i][2]); }
    if (mine) mine.hits.forEach(function (h) { top = Math.max(top, Math.min(h.v, 4)); wide = Math.max(wide, Math.min(Math.abs(h.u), 3)); });
    var s = Math.min((q.h - 34) / (top + 1.75), (q.w - 24) / (2 * wide)), cx = q.w / 2, cy = q.h - 14 - 1.65 * s;
    var step = [0.25, 0.5, 1, 2, 5].filter(function (m) { return m * s > 34; })[0] || 5;
    x.strokeStyle = LINE; x.lineWidth = 1; x.beginPath();
    for (i = -20; i <= 20; i++) { x.moveTo(cx + i * step * s, 0); x.lineTo(cx + i * step * s, q.h); x.moveTo(0, cy - i * step * s); x.lineTo(q.w, cy - i * step * s); }
    x.stroke();
    function m(u, v) { return [cx + u * s, cy - v * s]; }
    x.fillStyle = "#b9b1a2"; x.beginPath(); // the person, from the same shape the range uses
    [[-0.09, -0.14], [-0.23, -0.21], [-0.33, -0.48], [-0.24, -0.62], [-0.19, -0.75], [-0.25, -1.65], [-0.07, -1.65], [0, -0.85], [0.07, -1.65], [0.22, -1.65], [0.19, -0.75], [0.24, -0.62], [0.33, -0.48], [0.23, -0.21], [0.09, -0.14]].forEach(function (p, j) { var a = m(p[0], p[1]); if (j) x.lineTo(a[0], a[1]); else x.moveTo(a[0], a[1]); });
    x.fill(); x.beginPath(); x.ellipse(cx, cy, 0.12 * s, 0.14 * s, 0, 0, 7); x.fillStyle = "#8f8778"; x.fill();
    if (gun.pel > 1) {
      for (i = 0; i < gun.pel; i++) { var r = Math.sqrt((i + 0.5) / gun.pel) * P[0][2], a = i * 2.4, b = m(Math.cos(a) * r, Math.sin(a) * r); dot(b, 4, INK); }
      x.strokeStyle = INK; x.setLineDash([4, 4]); x.beginPath(); x.arc(cx, cy, P[0][2] * s, 0, 7); x.stroke(); x.setLineDash([]);
    } else {
      x.strokeStyle = "rgba(23,33,43,.45)"; x.lineWidth = 1.5; x.beginPath(); P.slice(0, n).forEach(function (p, j) { var a = m(p[0], p[1]); if (j) x.lineTo(a[0], a[1]); else x.moveTo(a[0], a[1]); }); x.stroke();
      P.slice(0, n).forEach(function (p, j) {
        var a = m(p[0], p[1]);
        if (sample) dot(m(p[0] + sample[j][0] * p[2], p[1] + sample[j][1] * p[2]), 4, INK); else dot(a, mine ? 2.5 : 4, mine ? DIM : INK);
        if (!mine && !sample && (j + 1) % 5 === 0 && (!lab || Math.abs(a[1] - lab) > 16)) { lab = a[1]; x.fillStyle = DIM; x.textAlign = "left"; x.fillText(j + 1, a[0] + 10, a[1] + 5); }
      });
    }
    if (mine) mine.hits.forEach(function (h) { dot(m(h.u, h.v), 4.5, h.z === "miss" ? INK : RED); });
    x.fillStyle = DIM; x.textAlign = "left"; x.fillText(step + " m squares", 10, 20);
    function dot(p, r, c) { x.beginPath(); x.arc(p[0], p[1], r, 0, 7); x.fillStyle = c; x.fill(); }
  }

  /* How far the mouse has to come down, bullet by bullet, in centimetres on your pad. */
  function pull() {
    var q = begin("pull"), x = q.x, n = count(), i, L = 46, R = 14, T = 44, B = 36, max = 0;
    for (i = 0; i < n; i++) max = Math.max(max, cm(at(gun.p, i)));
    if (mine) mine.hits.forEach(function (h) { max = Math.max(max, Math.min(cm(h.pull), max * 1.6)); });
    max = Math.max(max * 1.08, 0.2);
    var step = [0.1, 0.2, 0.5, 1, 2, 5, 10].filter(function (s) { return max / s <= 6; })[0] || 20, w = q.w - L - R, h = q.h - T - B;
    function X(b) { return L + (n > 1 ? b / (n - 1) : 0.5) * w; } function Y(v) { return T + Math.max(0, Math.min(1, v / max)) * h; } // down on the pad is down on the chart
    x.strokeStyle = LINE; x.fillStyle = DIM; x.textAlign = "right"; x.lineWidth = 1;
    for (var v = 0; v <= max; v += step) { x.beginPath(); x.moveTo(L, Y(v)); x.lineTo(q.w - R, Y(v)); x.stroke(); x.fillText(num(v, 1), L - 8, Y(v) + 5); }
    x.textAlign = "center"; for (i = 0; i < n; i++) if (i === 0 || (i + 1) % 5 === 0) x.fillText(i + 1, X(i), q.h - 12);
    x.textAlign = "left"; x.fillText("Mouse travel down in cm, by bullet", L, 20);
    function path(f, m, c, lw) { x.strokeStyle = c; x.lineWidth = lw; x.beginPath(); for (var j = 0; j < m; j++) { if (j) x.lineTo(X(j), Y(f(j))); else x.moveTo(X(j), Y(f(j))); } x.stroke(); }
    path(function (j) { return cm(at(gun.p, j)); }, Math.min(n, shown), INK, 2.5);
    if (mine) path(function (j) { return cm(mine.hits[j].pull); }, mine.hits.length, RED, 2.5);
  }

  function draw() { target(); pull(); }

  /* ---------- Numbers ---------- */
  function far(e) { return e ? 0.14 / Math.tan(e * D) : 1e9; }
  function metres(e) { var m = far(e); return m > 150 ? "over 150 m" : num(m, 0) + " m"; }
  function update() {
    G.forEach(function (g) { g.btn.setAttribute("aria-pressed", g === gun); });
    $("dist-out").textContent = dist + " m";
    var ten = Math.min(10, count()) - 1, f = [["Fire rate", num(gun.rps, 2) + " a second"], ["Magazine", gun.mag]];
    if (gun.pel > 1) f.push(["Pellets", gun.pel]);
    else {
      f.push(["First bullet, standing", gun.hip ? "within " + gun.hip + "°" : "dead centre"], ["Always hits a head up to", metres(gun.hip)]);
      if (gun.ads !== gun.hip) f.push(["The same, aiming down sights", metres(gun.ads)]);
    }
    if (gun.auto) f.push(["Climb by bullet " + (ten + 1), num(at(gun.p, ten), 1) + "°"], ["Full climb", num(Math.max.apply(null, gun.p), 1) + "°"]);
    f.push(["Recoil resets in", num(gun.rec, 3) + " s"]);
    $("facts").innerHTML = ""; f.forEach(function (r) { var a = document.createElement("dt"), b = document.createElement("dd"); a.textContent = r[0]; b.textContent = r[1]; var w = document.createElement("div"); w.append(a, b); $("facts").append(w); });
    $("name").textContent = gun.n;
    $("try").disabled = touch || !gun.auto;
    if (!mine) $("say").textContent = gun.auto
      ? "Bring your mouse down " + num(cm(at(gun.p, ten)), 1) + " cm over the first " + (ten + 1) + " bullets, in " + num(ten / gun.rps, 1) + " seconds. " + (Math.max.apply(null, gun.y.slice(0, 10).map(Math.abs)) < 0.6 ? "Sideways hardly matters until then." : "It also drifts " + (gun.side < 0 ? "left" : "right") + " on the way.")
      : gun.pel > 1 ? "The dashed circle is where all " + gun.pel + " pellets land at " + dist + " m." : "This one fires once per click. The dots show " + count() + " clicks as fast as the gun allows, without waiting for the reset.";
    draw();
  }

  /* ---------- Play at the gun's own speed ---------- */
  function play(real) {
    cancelAnimationFrame(timer); shown = 1e9; sample = null;
    if (!real) return;
    mine = null; sample = []; for (var i = 0; i < 60; i++) { var u = Math.random(), a = Math.random() * 6.283; sample.push([Math.cos(a) * u * u, Math.sin(a) * u * u]); }
    var t0 = performance.now();
    (function step() { shown = Math.floor((performance.now() - t0) / 1000 * gun.rps) + 1; draw(); if (shown < count()) timer = requestAnimationFrame(step); })();
  }
  $("play").addEventListener("click", function () { play(true); update(); });
  $("dist").addEventListener("input", function () { dist = +$("dist").value; mine = null; update(); });

  /* ---------- Your sens ---------- */
  ["sens", "dpi"].forEach(function (k) {
    $(k).value = V.setup[k];
    $(k).addEventListener("input", function () { var v = parseFloat(String($(k).value).replace(",", ".")), p = {}; if (!(k === "sens" ? v > 0.01 && v < 10 : v >= 100 && v <= 32000)) return; p[k] = v; p.set = true; V.save(p); update(); });
  });

  /* ---------- Your own spray ---------- */
  $("try").addEventListener("click", function () { if (!gun.auto || touch) return; play(); mine = null; wrap.hidden = false; $("sheet").hidden = true; wrap.classList.add("live"); range.start({ mode: "spray", gun: gun, dist: dist, n: Math.min(gun.mag, 25), fake: window.__vtFake }); });
  function close() { wrap.hidden = true; wrap.classList.remove("live"); $("sheet").hidden = false; update(); }
  function done(r) {
    mine = r; close();
    var h = r.hits, heads = h.filter(function (q) { return q.z === "head"; }).length, body = h.filter(function (q) { return q.z === "body"; }).length;
    var part = h.slice(2), dv = V.median(part.map(function (q) { return q.pull - q.kick; })), du = V.median(part.map(function (q) { return q.side + q.drift; })), t = h.length + " bullets: " + heads + " head, " + body + " body, " + (h.length - heads - body) + " missed. ";
    var lim = Math.atan(0.2 / r.dist) / D;
    if (h.length < 6) t += "Hold longer to see how your pull compares.";
    else if (dv < -lim) t += "You pulled too little, about " + num(cm(-dv), 1) + " cm short. Start the pull with the second bullet.";
    else if (dv > lim) t += "You pulled too far, about " + num(cm(dv), 1) + " cm past it. Slow down, the climb flattens out.";
    else if (Math.abs(du) > lim) t += "Your pull down matched the gun. The spray left to the " + (du < 0 ? "left" : "right") + ", so lean the other way.";
    else t += "Your pull matched the gun. What still missed is spread, and nobody can pull that back.";
    $("say").textContent = t;
  }
  if (touch) $("touch-note").hidden = false;
  window.addEventListener("resize", draw);
  window.__vtSpray = { range: range, pick: function (n) { G.forEach(function (g) { if (g.n === n) g.btn.click(); }); } };
  update();
})();
