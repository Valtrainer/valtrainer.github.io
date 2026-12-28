/* The crosshair tester: paste a code, see it at real size on 11 maps' colours, change it, shoot with it, copy it. */
(function () {
  "use strict";
  var X = window.VTX, V = window.VTRange, $ = function (id) { return document.getElementById(id); };
  var box = $("lab-range"), cv = $("range"), loupe = $("loupe"), touch = V.touchOnly();
  if (!box) return;

  var map = X.MAPS[6], s = X.style(), enemyName = V.setup.enemy in X.ENEMY ? V.setup.enemy : "red";
  var range = V.create(cv, { palette: map[1], dummy: [{ x: -2.2, z: -11 }, { x: 5.6, z: -19 }], onDone: done, onStop: function () { box.classList.remove("live"); }, onError: function () { box.classList.remove("live"); $("shoot-msg").textContent = "Your browser didn't let the page hold the mouse. Try Chrome, Edge or Firefox on a PC."; } });
  range.look(-13.5, 0.4);

  /* ---------- Controls ---------- */
  var sliders = [
    ["Outline opacity", 0, 1, 0.05, function () { return s.outline ? s.oa : 0; }, function (v) { s.outline = v > 0; if (v > 0) s.oa = v; }],
    ["Centre dot", 0, 6, 1, function () { return s.dot ? s.dz : 0; }, function (v) { s.dot = v > 0; if (v > 0) { s.dz = v; s.da = Math.max(s.da, 0.5); } }],
    ["Line length", 0, 20, 1, function () { return s.inner.show ? s.inner.l : 0; }, function (v) { s.inner.show = v > 0; s.inner.l = v; if (s.inner.unlink) s.inner.v = v; else s.inner.v = 6; if (v > 0 && s.inner.a < 0.2) s.inner.a = 1; }],
    ["Line thickness", 1, 10, 1, function () { return s.inner.t; }, function (v) { s.inner.t = v; }],
    ["Gap", 0, 20, 1, function () { return Math.round(s.inner.o); }, function (v) { s.inner.o = v; }],
    ["Line opacity", 0.1, 1, 0.05, function () { return s.inner.a; }, function (v) { s.inner.a = v; }],
    ["Outer lines", 0, 10, 1, function () { return s.outer.show ? s.outer.l : 0; }, function (v) { s.outer.show = v > 0; s.outer.l = v; }]
  ];
  var holder = $("sliders");
  sliders.forEach(function (d, i) {
    var id = "sl" + i, l = document.createElement("label"), r = document.createElement("input"), o = document.createElement("output");
    l.htmlFor = id; l.textContent = d[0]; r.type = "range"; r.id = id; r.min = d[1]; r.max = d[2]; r.step = d[3]; o.htmlFor = id;
    r.addEventListener("input", function () { d[5](parseFloat(r.value)); update("slider"); });
    d.input = r; d.out = o; holder.append(l, r, o);
  });
  var sw = $("swatches"), swb = X.PRESETS.map(function (c, i) {
    var b = document.createElement("button"); b.type = "button"; b.style.background = "rgb(" + c.join(",") + ")"; b.title = X.NAMES[i]; b.setAttribute("aria-label", X.NAMES[i]);
    b.addEventListener("click", function () { s.color = c.concat(1); update(); }); sw.append(b); return b;
  });
  var custom = document.createElement("input"); custom.type = "color"; custom.setAttribute("aria-label", "Your own colour"); custom.title = "Your own colour";
  custom.addEventListener("input", function () { var h = custom.value; s.color = [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16), 1]; update(); });
  sw.append(custom);

  document.querySelectorAll("[data-enemy]").forEach(function (b) {
    b.addEventListener("click", function () { enemyName = b.getAttribute("data-enemy"); V.save({ enemy: enemyName }); update(); });
  });

  /* ---------- Map list ---------- */
  var rows = X.MAPS.map(function (m) {
    var b = document.createElement("button"); b.type = "button";
    b.innerHTML = "<b></b><span class=\"bar\"><i></i></span><span class=\"t\"></span>"; b.firstChild.textContent = m[0];
    b.addEventListener("click", function () { map = m; range.setPalette(m[1]); update(); });
    $("maps").append(b); return b;
  });
  var WORDS = ["disappears", "weak", "clear", "strong"];

  function best() {
    var top = null;
    X.PRESETS.forEach(function (c, i) {
      if (X.deltaE(c, X.ENEMY[enemyName]) < 45) return;
      var t = X.style(); t.color = c.concat(1); t.outline = s.outline; t.oa = s.oa; t.ot = s.ot;
      var w = 1e9, a = 0; X.MAPS.forEach(function (m) { var q = X.onMap(t, m); w = Math.min(w, q.worst); a += q.avg / 11; });
      var score = w + a; if (!top || score > top.score) top = { i: i, score: score };
    });
    return top.i;
  }

  function update(from) {
    var bad = [], weak = [], low = 1e9, where = "", near = X.deltaE(s.color, X.ENEMY[enemyName]) < 45, code = X.encode(s);
    X.MAPS.forEach(function (m, i) {
      var q = X.onMap(s, m), g = X.grade(q.worst), b = rows[i];
      b.children[1].firstChild.style.width = Math.min(100, q.worst / 60 * 100) + "%"; b.children[1].firstChild.className = g === 0 ? "w" : "";
      b.children[2].textContent = WORDS[g] + (g < 2 ? ", " + q.where : ""); b.children[2].className = "t g" + g; b.setAttribute("aria-pressed", m === map);
      if (g === 0) bad.push(m[0]); else if (g === 1) weak.push(m[0]);
      if (q.worst < low) { low = q.worst; where = m[0] + "'s " + q.where; }
    });
    var t;
    if (near) t = "Too close to your " + enemyName + " enemy highlight. It melts into the outline exactly when you're on target.";
    else if (bad.length) t = "Disappears somewhere on " + (bad.length === 11 ? "every map" : bad.length + " of 11 maps") + ". Worst spot: " + where + ".";
    else if (weak.length) t = "Never disappears, but it gets weak on " + weak.length + " of 11 maps. Weakest spot: " + where + ".";
    else t = "Stays visible on all 11 maps. Weakest spot: " + where + ".";
    $("verdict").textContent = t;
    var bi = best(), same = X.presetOf(s.color) === bi;
    $("fix-color").hidden = same; $("fix-color").textContent = "Try " + X.NAMES[bi].toLowerCase(); $("fix-color").onclick = function () { s.color = X.PRESETS[bi].concat(1); update(); };
    $("fix-outline").hidden = s.outline && s.oa >= 0.95; $("fix-outline").onclick = function () { s.outline = true; s.oa = 1; update(); };

    sliders.forEach(function (d) { var v = d[4](); if (from !== "slider") d.input.value = v; d.out.textContent = Math.round(v * 100) / 100; });
    var pi = X.presetOf(s.color); swb.forEach(function (b, i) { b.setAttribute("aria-pressed", i === pi); });
    if (pi < 0) custom.value = "#" + s.color.slice(0, 3).map(function (n) { return ("0" + n.toString(16)).slice(-2); }).join("");
    document.querySelectorAll("[data-enemy]").forEach(function (b) { b.setAttribute("aria-pressed", b.getAttribute("data-enemy") === enemyName); });
    if (from !== "code") { $("code").value = code; $("code-err").textContent = ""; }
    $("out").textContent = code;
    V.save({ code: code });
    range.setXhair(s); range.setEnemy(X.ENEMY[enemyName]); look();
  }

  /* 8 times bigger: the same pixels on wall, floor and an enemy. */
  function look() {
    var n = 176, z = 8, g = loupe.getContext("2d"), small = document.createElement("canvas"); loupe.width = loupe.height = n;
    small.width = small.height = n / z; var h = small.getContext("2d"), p = map[1], m = n / z / 2;
    h.fillStyle = "rgb(" + p[1].join(",") + ")"; h.fillRect(0, 0, m, 2 * m); h.fillStyle = "rgb(" + p[0].join(",") + ")"; h.fillRect(m, 0, m, 2 * m);
    X.draw(h, s, m, m, 1); g.imageSmoothingEnabled = false; g.drawImage(small, 0, 0, n, n);
  }

  function load(code) {
    var d = X.decode(code);
    if (!d) { $("code-err").textContent = "That isn't a crosshair code. It should start with 0; like 0;P;c;1;h;0;0l;4"; return false; }
    $("code-err").textContent = d.adsOwn ? "This code also holds a separate ADS crosshair. You're looking at the primary one." : "";
    s = d.primary; update("code"); return true;
  }
  $("code").addEventListener("input", function () { if (X.decode($("code").value)) load($("code").value); });
  $("code").addEventListener("change", function () { load($("code").value); });
  $("copy").addEventListener("click", function () {
    var b = $("copy"); if (!navigator.clipboard) return;
    navigator.clipboard.writeText($("out").textContent).then(function () { b.textContent = "Copied"; setTimeout(function () { b.textContent = "Copy code"; }, 1500); }).catch(function () { /* blocked */ });
  });

  /* ---------- Shapes ---------- */
  document.querySelectorAll("[data-shape]").forEach(function (b) {
    var d = X.decode(b.getAttribute("data-shape")).primary, c = b.querySelector("canvas"), g = c.getContext("2d");
    c.width = 144; c.height = 88; g.fillStyle = "rgb(118,124,122)"; g.fillRect(0, 0, 144, 88); X.draw(g, d, 72, 44, 4);
    b.addEventListener("click", function () { load(b.getAttribute("data-shape")); $("code").value = b.getAttribute("data-shape"); $("lab").scrollIntoView({ block: "start" }); });
  });

  /* ---------- Shoot with it ---------- */
  $("sens").value = V.setup.sens;
  if (touch) $("sens-field").hidden = true;
  $("shoot").addEventListener("click", function () {
    var v = parseFloat(String($("sens").value).replace(",", "."));
    if (!touch && !(v > 0.01 && v < 10)) { $("shoot-msg").textContent = "Type your VALORANT sens first, for example 0.35."; return; }
    if (!touch) V.save({ sens: v, set: true });
    box.classList.add("live"); $("shoot-msg").textContent = "";
    range.start({ mode: "heads", n: 10, touch: touch, fake: window.__vtFake });
  });
  function done(r) {
    box.classList.remove("live"); range.look(-13.5, 0.4);
    var q = V.summary(r);
    $("shoot-msg").textContent = "10 heads at " + Math.round(q.ms) + " ms each, " + q.first + " with the first bullet, on " + map[0] + "'s colours. Change something and shoot again to compare.";
  }

  window.__vtLab = { range: range, load: load };
  if (!load(V.setup.code)) load("0");
  $("code").value = V.setup.code;
})();
