/* Sens converter, a mouse pad drawn to scale, a DPI check with a bank card, and a blind A/B test of two sens. */
(function () {
  "use strict";
  var V = window.VTRange, $ = function (id) { return document.getElementById(id); }, touch = V.touchOnly();
  if (!$("conv")) return;
  // Degrees one mouse count turns you at sens 1. Fortnite's sens is in percent, Rainbow Six's at the default 0.02 multiplier.
  var GAMES = [["VALORANT", 0.07, 3], ["Counter-Strike 2", 0.022, 3], ["Apex Legends", 0.022, 2], ["Overwatch 2", 0.0066, 2], ["Call of Duty", 0.0066, 2], ["Marvel Rivals", 0.0175, 2], ["Fortnite (%)", 0.005555, 1], ["Rainbow Six Siege", 0.00572957795, 0]];
  function num(v, d) { return String(+(+v).toFixed(d)); }
  function val(id) { return parseFloat(String($(id).value).replace(",", ".")); }
  ["from", "to"].forEach(function (id) { GAMES.forEach(function (g, i) { var o = document.createElement("option"); o.value = i; o.textContent = g[0]; $(id).append(o); }); });
  $("from").value = V.setup.set ? 0 : 1; $("to").value = 0;
  $("sens").value = V.setup.set ? V.setup.sens : 1; $("dpi").value = V.setup.dpi; $("dpi2").value = V.setup.dpi;
  var last = { v: V.setup.sens, cm: 0 };

  function calc(ev) {
    var a = GAMES[$("from").value], b = GAMES[$("to").value], s = val("sens"), d = val("dpi"), e = val("dpi2") || d;
    if (!(s > 0 && s < 10000) || !(d >= 50 && d <= 40000) || !(e >= 50 && e <= 40000)) { $("result").textContent = "–"; $("words").textContent = "Fill in a sens and a DPI between 50 and 40,000."; return; }
    var cm360 = 360 / (a[1] * s) / d * 2.54, out = s * a[1] * d / (b[1] * e), v = 360 / (0.07 * e * cm360 / 2.54);
    last = { v: v, cm: cm360, dpi: e };
    $("result").textContent = num(out, b[2]); $("result-name").textContent = b[0] + " sens" + (e !== d ? " at " + e + " DPI" : "");
    $("cm360").textContent = num(cm360, 1) + " cm"; $("in360").textContent = num(cm360 / 2.54, 1) + " in"; $("edpi").textContent = num(v * e, 0);
    if (ev && e >= 100 && e <= 32000 && v > 0.01 && v < 10) V.save({ sens: +num(v, 4), dpi: e, set: true }); // only after the visitor typed something
    $("ab-sens").textContent = num(v, 3);
    pad(); words(b, out);
  }
  function words(b, out) {
    var c = last.cm, e = b[0] === "VALORANT" ? "Type " + num(out, 3) + " in VALORANT and every turn takes the same hand movement as before. " : "";
    $("words").textContent = e + (c < 20 ? "This is very fast. Small corrections on far heads get hard, because 1 mm of mouse already turns you " + num(36 / c, 1) + "°."
      : c < 35 ? "On the fast side: you can turn around with your wrist and a little arm."
      : c < 65 ? "A middle-of-the-road sens for a tactical shooter. You aim with your arm and correct with your wrist."
      : "Slow and steady. Big turns need a lot of pad, so check the drawing below.");
  }

  /* ---------- The pad, to scale ---------- */
  function pad() {
    var W = +$("pad").value, H = W <= 32 ? 27 : 40, c = last.cm, svg = [], y = 0;
    svg.push('<rect x="0" y="0" width="' + W + '" height="' + H + '" fill="#fff" stroke="#17212b" stroke-width=".25"/>');
    for (var i = 1; i < W; i++) svg.push('<path d="M' + i + ' ' + H + 'v' + (i % 10 === 0 ? -1.6 : i % 5 === 0 ? -1.1 : -0.6) + '" stroke="#17212b" stroke-width=".12"/>');
    [["180° turn", c / 2, "#d8323f"], ["90° corner", c / 4, "#17212b"], ["Edge of the screen", c * 51.5 / 360, "#17212b"], ["10° flick", c / 36, "#17212b"]].forEach(function (r) {
      y += H / 5.2; var w = Math.min(r[1], W - 2), over = r[1] > W - 2, x = (W - w) / 2;
      svg.push('<path d="M' + x + ' ' + y + 'h' + w + '" stroke="' + r[2] + '" stroke-width="1"' + (over ? ' stroke-dasharray="1.6 .8"' : "") + "/>");
      svg.push('<text x="' + W / 2 + '" y="' + (y + 2.6) + '" font-size="1.7" text-anchor="middle" fill="#17212b">' + r[0] + ", " + num(r[1], 1) + " cm" + (over ? ", too wide for this pad" : "") + "</text>");
    });
    $("pad-svg").setAttribute("viewBox", "-.4 -.4 " + (W + 0.8) + " " + (H + 0.8)); $("pad-svg").innerHTML = svg.join("");
    $("pad-say").textContent = c / 2 > W - 6 ? "A 180° turn takes " + num(c / 2, 1) + " cm. The mouse itself needs about 6 cm, so on this pad you will have to lift it." : "A 180° turn takes " + num(c / 2, 1) + " cm and fits on this pad with " + num(W - 6 - c / 2, 0) + " cm to spare.";
  }
  ["from", "to", "sens", "dpi", "dpi2", "pad"].forEach(function (id) { $(id).addEventListener("input", calc); });
  $("dpi").addEventListener("input", function () { $("dpi2").value = $("dpi").value; calc(); });

  /* ---------- Bank card: 8.56 cm of real movement ---------- */
  var card = $("card"), sum = 0, on = false;
  card.addEventListener("click", function () {
    if (touch) return;
    if (on) { document.exitPointerLock(); return; }
    var p; try { p = card.requestPointerLock({ unadjustedMovement: true }); } catch (e) { p = null; }
    if (p && p.catch) p.catch(function () { return card.requestPointerLock(); }).catch(function () { $("card-say").textContent = "Your browser didn't let the page hold the mouse."; });
  });
  document.addEventListener("pointerlockchange", function () {
    var now = document.pointerLockElement === card;
    if (now) { on = true; sum = 0; card.textContent = "Slide the mouse from one end of the card to the other, then click."; }
    else if (on) {
      on = false; card.textContent = "Click here to measure again";
      var got = Math.abs(sum) / (8.56 / 2.54), said = val("dpi") || 800;
      if (got < 80) { $("card-say").textContent = "That was almost no movement. Try again with the mouse flat on the pad."; return; }
      var r = got / said;
      if (Math.abs(r - 1) < 0.08) { V.save({ scale: 1 }); $("card-say").textContent = "Measured " + Math.round(got) + ", you typed " + said + ". That matches."; }
      else if (r > 0.4 && r < 2.6) { V.save({ scale: said / got }); $("card-say").textContent = "Measured about " + Math.round(got) + ", you typed " + said + ". Either the mouse runs at another DPI than you think, or your browser scales mouse movement. The tests on this site now correct for it."; }
      else $("card-say").textContent = "Measured about " + Math.round(got) + ", which is far from the " + said + " you typed. Check the DPI in your mouse's own software.";
    }
  });
  document.addEventListener("mousemove", function (e) { if (on) sum += e.movementX; });

  /* ---------- Blind A/B: 40 heads, four rounds, A-B-B-A or B-A-A-B ---------- */
  var box = $("ab-range"), range = null, T = null;
  function begin() {
    var base = last.v, k = +$("ab-step").value, flip = Math.random() < 0.5; // which letter is your own sens
    T = { own: flip ? "B" : "A", s: { A: flip ? base * k : base, B: flip ? base : base * k }, order: Math.random() < 0.5 ? "ABBA" : "BAAB", i: 0, seed: 1 + (Math.random() * 1e6 | 0), r: { A: [], B: [] } };
    $("ab-out").hidden = true; round();
  }
  function round() {
    box.hidden = false; box.classList.add("live");
    range = range || V.create($("range"), { onDone: next, onStop: function () { box.classList.remove("live"); box.hidden = true; $("ab-go").textContent = "Start again"; $("ab-say").textContent = "Stopped. A half-finished test says nothing, so start again when you're ready."; T = null; }, onError: function () { box.classList.remove("live"); box.hidden = true; $("ab-say").textContent = "Your browser didn't let the page hold the mouse. Try Chrome, Edge or Firefox."; T = null; } });
    // Rounds 1 and 2 use one set of targets, rounds 3 and 4 another, so both sens meet the same flicks.
    range.start({ mode: "heads", n: 10, sens: T.s[T.order[T.i]], seed: T.seed + (T.i === 0 || T.i === 1 ? 0 : 7), fake: window.__vtFake });
  }
  function next(r) {
    var L = T.order[T.i]; box.classList.remove("live");
    r.kills.forEach(function (q) { T.r[L].push({ s: q.ms / Math.log2(q.D / q.rad + 1), ms: q.ms, first: q.first, a: q.land ? q.land.along : null, rad: q.rad }); });
    T.i++;
    if (T.i < 4) { $("ab-go").textContent = "Round " + (T.i + 1) + " of 4"; $("ab-say").textContent = "Round " + T.i + " done. Take a breath. The sens may or may not change now."; box.hidden = true; return; }
    result();
  }
  function mean(a) { return a.reduce(function (x, y) { return x + y; }, 0) / a.length; }
  function chance(a, b) { // permutation test: how often shuffled labels give a gap this big
    a = a.map(Math.log); b = b.map(Math.log); var all = a.concat(b), d = Math.abs(mean(a) - mean(b)), n = 0, N = 4000;
    for (var k = 0; k < N; k++) { for (var i = all.length - 1; i > 0; i--) { var j = Math.random() * (i + 1) | 0, t = all[i]; all[i] = all[j]; all[j] = t; } if (Math.abs(mean(all.slice(0, a.length)) - mean(all.slice(a.length))) >= d) n++; }
    return n / N;
  }
  function result() {
    box.hidden = true; $("ab-go").textContent = "Run it again";
    var A = T.r.A, B = T.r.B, p = chance(A.map(function (q) { return q.s; }), B.map(function (q) { return q.s; }));
    var g = Math.exp(mean(A.map(function (q) { return Math.log(q.s); })) - mean(B.map(function (q) { return Math.log(q.s); }))), win = g < 1 ? "A" : "B", clear = p < 0.1;
    ["A", "B"].forEach(function (L) {
      var q = T.r[L], o = $("ab-" + L), land = q.filter(function (z) { return z.a !== null; });
      o.className = clear && L === win ? "win" : "";
      o.innerHTML = "<h3></h3><p></p>"; o.firstChild.textContent = L + " was " + num(T.s[L], 3) + (L === T.own ? ", your sens" : "");
      o.lastChild.textContent = Math.round(V.median(q.map(function (z) { return z.ms; }))) + " ms per head, " + q.filter(function (z) { return z.first; }).length + " of " + q.length + " with the first bullet, " + land.filter(function (z) { return z.a > z.rad; }).length + " flicks past the head and " + land.filter(function (z) { return z.a < -z.rad; }).length + " short of it.";
    });
    var pct = Math.round(Math.abs(1 - (g < 1 ? g : 1 / g)) * 100);
    $("ab-say").textContent = clear ? (win === T.own ? "You needed " + pct + "% less time on your own sens. Keep it." : "You needed " + pct + "% less time on " + num(T.s[win], 3) + ". Run the test again tomorrow before you change anything: 40 heads is a small sample.")
      : "No real difference (" + pct + "%, and luck gives that much " + Math.round(p * 100) + " times out of 100). Keep the sens you have and stop thinking about it.";
    $("ab-out").hidden = false; T = null;
  }
  $("ab-go").addEventListener("click", function () { if (touch) return; if (T) round(); else begin(); });
  if (touch) { $("ab-go").disabled = card.disabled = true; $("ab-say").textContent = "This part needs a mouse. Open the page on your PC."; }
  window.__vtSens = { get range() { return range; }, get test() { return T; } };
  calc();
})();
