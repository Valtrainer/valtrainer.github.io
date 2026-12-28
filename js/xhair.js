/* VALORANT crosshair codes: read, write and draw them, and score how well they stand out.
   A JavaScript copy of the rules in the ValTrainer app (src/Valorant/CrosshairCode.cs, src/UI/CrosshairView.cs,
   src/Modes/CrosshairFinderCore.cs). No dependencies. */
(function (root) {
  "use strict";

  var PRESETS = [[255, 255, 255], [0, 255, 0], [127, 255, 0], [223, 255, 0], [255, 255, 0], [0, 255, 255], [255, 0, 255], [255, 0, 0]];
  var NAMES = ["White", "Green", "Yellow Green", "Green Yellow", "Yellow", "Cyan", "Pink", "Red"];
  var ENEMY = { red: [250, 50, 50], yellow: [250, 235, 40], purple: [190, 70, 255] };

  function lines(outer) {
    return outer
      ? { show: true, t: 2, l: 2, v: 2, unlink: false, o: 10, a: 0.35, move: true, moveS: 1, fire: true, fireS: 1 }
      : { show: true, t: 2, l: 6, v: 6, unlink: false, o: 3, a: 0.8, move: false, moveS: 1, fire: true, fireS: 1 };
  }
  function style() {
    return { color: [255, 255, 255, 1], outline: true, ot: 1, oa: 0.5, dot: false, dz: 2, da: 1, fade: true, spec: true, over: false, inner: lines(false), outer: lines(true) };
  }

  /* ---------- Read ---------- */
  function num(d, k, def, lo, hi) {
    if (!(k in d)) return def;
    var x = Number(d[k]);
    if (d[k] === "" || !isFinite(x)) return def;
    return Math.min(hi, Math.max(lo, Math.round(x * 1000) / 1000));
  }
  function bool(d, k, def) { if (!(k in d)) return def; var x = Number(d[k]); return d[k] === "" || !isFinite(x) ? def : x !== 0; }
  function hex(h) {
    if (h == null) return [255, 255, 255, 1];
    h = String(h).replace(/^#/, "");
    if (!/^([0-9a-f]{6}|[0-9a-f]{8})$/i.test(h)) return [255, 255, 255, 1];
    return [parseInt(h.slice(0, 2), 16), parseInt(h.slice(2, 4), 16), parseInt(h.slice(4, 6), 16), h.length === 8 ? parseInt(h.slice(6, 8), 16) / 255 : 1];
  }
  function readLines(d, p, l, maxLen, maxOff) {
    l.show = bool(d, p + "b", l.show); l.t = num(d, p + "t", l.t, 0, 10); l.l = num(d, p + "l", l.l, 0, maxLen);
    l.v = num(d, p + "v", l.v, 0, maxLen); l.unlink = bool(d, p + "g", l.unlink); l.o = num(d, p + "o", l.o, 0, maxOff);
    l.a = num(d, p + "a", l.a, 0, 1); l.move = bool(d, p + "m", l.move); l.moveS = num(d, p + "s", l.moveS, 0, 3);
    l.fire = bool(d, p + "f", l.fire); l.fireS = num(d, p + "e", l.fireS, 0, 3);
  }
  function readStyle(d) {
    var s = style(), c = Math.round(num(d, "c", 0, 0, 8)), custom = bool(d, "b", false) || c === 8;
    s.color = custom ? hex(d.u) : PRESETS[c].concat(1);
    s.outline = bool(d, "h", true); s.ot = num(d, "t", 1, 1, 6); s.oa = num(d, "o", 0.5, 0, 1);
    s.dot = bool(d, "d", false); s.dz = num(d, "z", 2, 1, 6); s.da = num(d, "a", 1, 0, 1);
    s.fade = bool(d, "f", true); s.spec = bool(d, "s", true); s.over = bool(d, "m", false);
    readLines(d, "0", s.inner, 20, 20); readLines(d, "1", s.outer, 10, 40);
    return s;
  }
  /* Returns { primary, ads, adsOwn } or null when the text isn't a crosshair code. */
  function decode(code) {
    if (!code || code.length > 2000) return null;
    var tok = code.trim().split(";").map(function (t) { return t.trim(); });
    while (tok.length && tok[tok.length - 1] === "") tok.pop();
    if (!tok.length || tok[0] !== "0") return null;
    var sec = { "": {}, P: {}, A: {}, S: {} }, cur = "", skip = false;
    for (var i = 1; i < tok.length;) {
      var t = tok[i];
      if (/^[A-Z]{1,16}$/.test(t)) { skip = !(t === "P" || t === "A" || t === "S"); if (!skip) cur = t; i++; continue; }
      if (skip) { i++; continue; }
      if (!t.length || t.length > 3 || i + 1 >= tok.length) return null;
      sec[cur][t] = tok[i + 1]; i += 2;
    }
    var copy = bool(sec[""], "p", true), adv = bool(sec[""], "s", false);
    return { primary: readStyle(sec.P), ads: readStyle(sec.A), adsOwn: adv && !copy };
  }

  /* ---------- Write (primary only, defaults left out, in VALORANT's order) ---------- */
  function fmt(v) { return String(Math.round(v * 1000) / 1000); }
  function hx(n) { return ("0" + Math.round(n).toString(16)).slice(-2).toUpperCase(); }
  function presetOf(c) {
    if (c[3] < 0.999) return -1;
    for (var i = 0; i < 8; i++) if (PRESETS[i][0] === c[0] && PRESETS[i][1] === c[1] && PRESETS[i][2] === c[2]) return i;
    return -1;
  }
  function encode(s) {
    var out = "", ci = presetOf(s.color);
    function put(k, v) { out += ";" + k + ";" + v; }
    function n(k, v, def, int) { if (int) v = Math.round(v); if (Math.abs(v - def) > 1e-6) put(k, fmt(v)); }
    if (ci < 0) { put("c", "8"); put("u", hx(s.color[0]) + hx(s.color[1]) + hx(s.color[2]) + hx(s.color[3] * 255)); } else if (ci) put("c", ci);
    if (!s.outline) put("h", "0");
    n("t", s.ot, 1, true); n("o", s.oa, 0.5);
    if (s.dot) put("d", "1");
    if (ci < 0) put("b", "1");
    n("z", s.dz, 2, true); n("a", s.da, 1);
    if (!s.fade) put("f", "0");
    if (!s.spec) put("s", "0");
    if (s.over) put("m", "1");
    [["0", s.inner, lines(false)], ["1", s.outer, lines(true)]].forEach(function (x) {
      var p = x[0], l = x[1], d = x[2];
      if (l.show !== d.show) put(p + "b", l.show ? 1 : 0);
      n(p + "t", l.t, d.t, true); n(p + "l", l.l, d.l, true); n(p + "v", l.v, d.v, true);
      if (l.unlink !== d.unlink) put(p + "g", l.unlink ? 1 : 0);
      n(p + "o", l.o, d.o); n(p + "a", l.a, d.a);
      if (l.move !== d.move) put(p + "m", l.move ? 1 : 0);
      n(p + "s", l.moveS, d.moveS);
      if (l.fire !== d.fire) put(p + "f", l.fire ? 1 : 0);
      n(p + "e", l.fireS, d.fireS);
    });
    return out ? "0;P" + out : "0";
  }

  /* ---------- Draw ---------- */
  function partRects(s, cx, cy, k, moveErr, firePx) {
    var parts = [];
    k = k || 1;
    if (s.dot && s.da > 0) { var d = Math.max(1, Math.round(s.dz * k)); parts.push([[[cx - d / 2, cy - d / 2, d, d]], s.da]); }
    [s.inner, s.outer].forEach(function (l) {
      if (!l.show || l.a <= 0 || l.t <= 0) return;
      var len = Math.round(l.l * k), lenV = Math.round((l.unlink ? l.v : l.l) * k);
      if (len <= 0 && lenV <= 0) return;
      var t = Math.max(1, Math.round(l.t * k));
      var spread = (l.move ? (moveErr || 0) * 14 * l.moveS : 0) + (l.fire ? (firePx || 0) * l.fireS : 0);
      var off = Math.round((l.o + spread) * k), half = Math.floor(t / 2), r = [];
      if (len > 0) { r.push([cx + off, cy - half, len, t]); r.push([cx - off - len, cy - half, len, t]); }
      if (lenV > 0) { r.push([cx - half, cy - off - lenV, t, lenV]); r.push([cx - half, cy + off, t, lenV]); }
      var a = l.a;
      if (s.fade && l.fire) a *= 1 - 0.65 * Math.min(1, Math.max(0, (firePx || 0) * l.fireS / 30));
      parts.push([r, a]);
    });
    return parts;
  }
  /* Fills the union of the rectangles, so crossing arms don't blend twice. */
  function fillUnion(ctx, rects, color) {
    ctx.fillStyle = color;
    ctx.beginPath();
    rects.forEach(function (r) { ctx.rect(r[0], r[1], r[2], r[3]); });
    ctx.fill("nonzero");
  }
  function rgba(c, a) { return "rgba(" + c[0] + "," + c[1] + "," + c[2] + "," + a + ")"; }
  function draw(ctx, s, cx, cy, k, moveErr, firePx) {
    cx = Math.floor(cx); cy = Math.floor(cy); k = k || 1;
    var parts = partRects(s, cx, cy, k, moveErr, firePx), al = s.color[3] == null ? 1 : s.color[3];
    if (s.outline && s.ot > 0 && s.oa > 0) {
      var o = Math.round(s.ot * k);
      parts.forEach(function (p) {
        fillUnion(ctx, p[0].map(function (r) { return [r[0] - o, r[1] - o, r[2] + 2 * o, r[3] + 2 * o]; }), rgba([0, 0, 0], s.oa * Math.min(1, p[1] * 1.5)));
      });
    }
    parts.forEach(function (p) { fillUnion(ctx, p[0], rgba(s.color, p[1] * al)); });
  }

  /* ---------- How well does it stand out? ---------- */
  function lin(v) { v /= 255; return v <= 0.04045 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); }
  function lab(c) {
    var r = lin(c[0]), g = lin(c[1]), b = lin(c[2]);
    var x = (0.4124 * r + 0.3576 * g + 0.1805 * b) / 0.95047, y = 0.2126 * r + 0.7152 * g + 0.0722 * b, z = (0.0193 * r + 0.1192 * g + 0.9505 * b) / 1.08883;
    function f(t) { return t > 0.008856 ? Math.pow(t, 1 / 3) : 7.787 * t + 16 / 116; }
    return [116 * f(y) - 16, 500 * (f(x) - f(y)), 200 * (f(y) - f(z))];
  }
  function deltaE(a, b) { a = lab(a); b = lab(b); return Math.sqrt(Math.pow(a[0] - b[0], 2) + Math.pow(a[1] - b[1], 2) + Math.pow(a[2] - b[2], 2)); }
  /* Thin lines: lightness difference at full weight, colour difference at 0.4. */
  function contrast(a, b) { a = lab(a); b = lab(b); return Math.sqrt(Math.pow(a[0] - b[0], 2) + 0.16 * (Math.pow(a[1] - b[1], 2) + Math.pow(a[2] - b[2], 2))); }
  /* A black outline adds half its own contrast (scaled by its opacity), minus a little for the bulkier shape. */
  function visibility(s, bg) {
    var fill = contrast(s.color, bg), edge = s.outline && s.ot > 0 ? s.oa * contrast([0, 0, 0], bg) : 0;
    return edge > 0 ? Math.sqrt(fill * fill + 0.25 * edge * edge) * 0.93 : fill;
  }

  /* Our own maps' colours: floor, wall, trim, cover, raised floor, sky. */
  var MAPS = [
    ["Abyss", [[108, 110, 106], [118, 124, 122], [62, 90, 98], [96, 110, 92], [112, 110, 104], [150, 172, 196]]],
    ["Ascent", [[124, 114, 102], [208, 184, 150], [172, 96, 66], [204, 170, 124], [180, 172, 160], [160, 190, 220]]],
    ["Bind", [[178, 150, 112], [222, 190, 142], [178, 98, 62], [170, 124, 82], [44, 128, 134], [165, 195, 220]]],
    ["Breeze", [[210, 196, 168], [228, 182, 154], [236, 150, 44], [196, 152, 104], [118, 134, 142], [140, 200, 240]]],
    ["Corrode", [[136, 130, 120], [172, 166, 154], [178, 98, 56], [150, 122, 92], [118, 124, 130], [186, 200, 214]]],
    ["Haven", [[132, 126, 114], [228, 220, 202], [116, 66, 46], [176, 174, 164], [146, 142, 134], [160, 188, 212]]],
    ["Icebox", [[232, 238, 246], [214, 212, 226], [222, 184, 70], [214, 124, 62], [128, 134, 148], [170, 196, 230]]],
    ["Lotus", [[168, 146, 118], [196, 150, 116], [54, 142, 140], [150, 104, 66], [150, 134, 112], [176, 204, 214]]],
    ["Split", [[86, 87, 86], [198, 190, 178], [92, 118, 124], [168, 128, 86], [120, 112, 104], [150, 182, 210]]],
    ["Summit", [[150, 148, 140], [234, 228, 214], [52, 150, 138], [156, 118, 82], [128, 138, 132], [232, 206, 150]]],
    ["Sunset", [[176, 164, 150], [232, 186, 150], [184, 96, 64], [96, 146, 142], [160, 148, 136], [246, 184, 132]]]
  ];
  var SURFACES = ["floor", "wall", "trim", "cover", "raised floor", "sky"], WEIGHT = [1, 1.2, 0.5, 1, 0.6, 0.5];
  function shade(c, k) { return [Math.min(255, c[0] * k), Math.min(255, c[1] * k), Math.min(255, c[2] * k)]; }
  /* Every surface in normal light, in shade and in sun. Returns { avg, worst, where } for one map. */
  function onMap(s, map) {
    var sum = 0, w = 0, worst = 1e9, where = "";
    map[1].forEach(function (c, i) {
      [[1, 1, ""], [0.55, 0.5, " in shade"], [1.18, 0.5, " in sun"]].forEach(function (l) {
        var v = visibility(s, shade(c, l[0]));
        sum += Math.min(100, v) * WEIGHT[i] * l[1]; w += WEIGHT[i] * l[1];
        if (v < worst) { worst = v; where = SURFACES[i] + l[2]; }
      });
    });
    return { avg: sum / w, worst: worst, where: where };
  }
  function grade(v) { return v < 20 ? 0 : v < 35 ? 1 : v < 55 ? 2 : 3; } /* fades, weak, clear, strong */

  root.VTX = { PRESETS: PRESETS, NAMES: NAMES, ENEMY: ENEMY, MAPS: MAPS, style: style, decode: decode, encode: encode, partRects: partRects, draw: draw,
    contrast: contrast, deltaE: deltaE, visibility: visibility, onMap: onMap, grade: grade, shade: shade, presetOf: presetOf };
})(typeof window === "undefined" ? globalThis : window);
