/* Home page: 20 heads in the browser, and the small previews on the tool links. */
(function () {
  "use strict";
  var V = window.VTRange, X = window.VTX, $ = function (id) { return document.getElementById(id); };
  var box = $("hero-range"), cv = $("range"), touch = V.touchOnly();
  if (!box || !cv) return;

  var range = V.create(cv, {
    yaw: -17.2, pitch: 0.55,
    dummy: [{ x: -2.9, z: -8.2 }, { x: 2.6, z: -15 }, { x: 7.2, z: -20 }],
    onDone: done,
    onStop: function () { box.className = "range"; },
    onError: function () { $("hero-err").textContent = "Your browser didn't let the page hold the mouse. Try Chrome, Edge or Firefox on a PC."; box.className = "range"; }
  });
  function place() { range.look(window.innerWidth > 860 ? -27.5 : -17.2, 0.15); }
  place(); window.addEventListener("resize", place);

  $("sens").value = V.setup.sens;
  if (touch) { $("sens-field").hidden = true; $("play").textContent = "Tap 20 heads here"; }

  function play() {
    var s = parseFloat(String($("sens").value).replace(",", "."));
    if (!touch && !(s > 0.01 && s < 10)) { $("hero-err").textContent = "Type your VALORANT sens, for example 0.35."; return; }
    $("hero-err").textContent = "";
    if (!touch) V.save({ sens: s, set: true });
    $("result").hidden = true;
    box.className = "range live";
    range.redraw();
    range.start({ mode: "heads", n: 20, touch: touch, fake: window.__vtFake });
  }
  $("play").addEventListener("click", play);
  $("again").addEventListener("click", play);
  $("close").addEventListener("click", function () { $("result").hidden = true; box.className = "range"; place(); });

  function done(r) {
    var s = V.summary(r);
    box.className = "range done";
    $("result").hidden = false;
    $("r-ms").textContent = Math.round(s.ms) + " ms";
    $("r-first").textContent = s.first + " of " + s.n;
    $("r-acc").textContent = Math.round(s.acc * 100) + "%";
    $("r-body").textContent = s.body;
    var t;
    if (r.touch) t = "Tapping isn't aiming with a mouse, so there's no flick chart here. Come back on a PC and type in your sens.";
    else if (s.over + s.under + s.on < 8) t = "Too few clean flicks to read. Play it again without lifting the mouse mid-flick.";
    else if (s.over > s.under * 1.6 && s.over > 5) t = s.over + " of your first flicks went past the head and " + s.under + " stopped short. You're throwing the mouse further than you need: slow the last third of the flick, or try a slightly lower sens.";
    else if (s.under > s.over * 1.6 && s.under > 5) t = s.under + " of your first flicks stopped short of the head and " + s.over + " went past it. That costs you a second movement every time: commit to the full distance.";
    else t = s.on + " of your first flicks landed on the head. The misses split evenly, " + s.over + " long and " + s.under + " short, so your sens isn't pulling you one way.";
    $("r-text").textContent = t;
    $("r-fig").hidden = !!r.touch;
    if (!r.touch) plot($("r-plot"), s.lands);
    $("result").focus({ preventScroll: true });
  }

  /* Every first flick, turned so that it always travels left to right. The circle is the head. */
  function plot(c, L) {
    var k = Math.min(2, window.devicePixelRatio || 1), n = Math.round(c.clientWidth * k) || 300; c.width = c.height = n;
    var g = c.getContext("2d"), m = n / 2, u = n / 11; // u = one head radius
    g.fillStyle = "#ece8e1"; g.fillRect(0, 0, n, n);
    g.strokeStyle = "#c5beb1"; g.lineWidth = k;
    [1, 2, 3, 4, 5].forEach(function (i) { g.beginPath(); g.arc(m, m, u * i, 0, 7); g.stroke(); });
    g.beginPath(); g.moveTo(0, m); g.lineTo(n, m); g.moveTo(m, 0); g.lineTo(m, n); g.stroke();
    g.beginPath(); g.arc(m, m, u, 0, 7); g.fillStyle = "#17212b"; g.fill();
    L.forEach(function (l) {
      var x = Math.max(-5.2, Math.min(5.2, l.along / l.rad)), y = Math.max(-5.2, Math.min(5.2, l.across / l.rad));
      g.beginPath(); g.arc(m + x * u, m - y * u, 4.5 * k, 0, 7); g.fillStyle = "#ff4655"; g.fill(); g.strokeStyle = "#ece8e1"; g.lineWidth = 1.5 * k; g.stroke();
    });
    g.fillStyle = "#55606a"; g.font = 13 * k + "px Segoe UI, sans-serif"; g.textAlign = "left"; g.fillText("stopped short", 6 * k, m - 7 * k); g.textAlign = "right"; g.fillText("went past", n - 6 * k, m - 7 * k);
  }
  window.__vtHome = { range: range, plot: plot, done: done };

  var VANDAL = [[0,0],[0.4,0.1],[0.9,0.1],[2.2,0.1],[3.6,0.3],[4.9,0.5],[6.3,0.7],[7.6,0.9],[7.5,1.1],[7.5,1.3],[7.9,1.5],[8.0,1.7],[7.7,1.9],[7.6,2.0],[7.9,2.0],[8.1,1.9],[8.0,2.0],[7.9,2.1],[7.9,2.0],[8.1,2.0],[8.3,2.0],[8.1,2.1],[8.0,2.1],[7.9,2.0],[7.9,1.9]]; // up and sideways, degrees per bullet

  /* ---------- Previews on the four tool links ---------- */
  function prep(id) {
    var c = $(id); if (!c) return null;
    var k = Math.min(2, window.devicePixelRatio || 1); c.width = Math.round(c.clientWidth * k); c.height = Math.round(c.clientHeight * k);
    var g = c.getContext("2d"); g.k = k; g.w = c.width; g.h = c.height; return g;
  }
  function previews() {
    var g = prep("p-xhair"), i;
    if (g) {
      var P = X.MAPS[6][1], w = g.w / 3;
      [[P[0], X.PRESETS[0]], [P[0], X.PRESETS[1]], [[58, 60, 68], X.PRESETS[7]]].forEach(function (p, i) {
        g.fillStyle = "rgb(" + p[0].join(",") + ")"; g.fillRect(i * w, 0, w + 1, g.h);
        var s = X.decode("0;P;h;0;0l;4;0o;2;0a;1;0f;0;1b;0").primary; s.color = p[1].concat(1);
        X.draw(g, s, (i + 0.5) * w, g.h / 2, Math.round(6 * g.k));
      });
    }
    g = prep("p-spray");
    if (g) {
      var V9 = VANDAL, s = g.h / 11; g.strokeStyle = "#c5beb1"; g.lineWidth = g.k;
      for (i = 0; i < 10; i += 2) { g.beginPath(); g.moveTo(0, g.h - (i + 1) * s); g.lineTo(g.w, g.h - (i + 1) * s); g.stroke(); }
      V9.forEach(function (b, i) { g.beginPath(); g.arc(g.w / 2 - b[1] * s, g.h - (b[0] + 1) * s, 4.4 * g.k, 0, 7); g.fillStyle = i < 5 ? "#ff4655" : "#17212b"; g.fill(); });
    }
    g = prep("p-sens");
    if (g) {
      var y = g.h * 0.62, L = g.w * 0.94, x0 = g.w * 0.03; g.strokeStyle = "#17212b"; g.lineWidth = 1.5 * g.k;
      g.strokeRect(x0, g.h * 0.12, L, g.h * 0.76);
      for (i = 0; i <= 45; i++) { g.beginPath(); g.moveTo(x0 + L * i / 45, g.h * 0.88); g.lineTo(x0 + L * i / 45, g.h * (i % 5 ? 0.83 : 0.77)); g.stroke(); }
      g.strokeStyle = "#ff4655"; g.lineWidth = 5 * g.k; g.beginPath(); g.moveTo(x0 + L * 0.25, y - g.h * 0.15); g.lineTo(x0 + L * 0.75, y - g.h * 0.15); g.stroke();
      g.fillStyle = "#17212b"; g.font = "600 " + 17 * g.k + "px Bahnschrift, sans-serif"; g.textAlign = "center"; g.fillText("180° turn", g.w / 2, y - g.h * 0.24);
    }
    g = prep("p-warm");
    if (g) {
      var parts = [2, 1.5, 1.5, 2, 3, 2], tot = 12, x = 0; g.font = "600 " + 15 * g.k + "px Bahnschrift, sans-serif"; g.textAlign = "left";
      parts.forEach(function (p, i) { var w = g.w * p / tot, h = g.h * [0.28, 0.5, 0.66, 0.8, 0.95, 0.5][i]; g.fillStyle = i === 4 ? "#ff4655" : "#17212b"; g.fillRect(x, g.h - h, w - 2 * g.k, h); x += w; });
    }
  }
  previews(); window.addEventListener("resize", previews);
})();
