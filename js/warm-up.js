/* A warm-up timer that tells you when to switch. No account, nothing stored except which routine you picked last. */
(function () {
  "use strict";
  var $ = function (id) { return document.getElementById(id); }; if (!$("timer")) return;
  var STEPS = {
    12: [["Check your setup", 30, "Headset on, right DPI, match volume. Pick one thing to work on today, like keeping your crosshair at head height."],
      ["Easy targets", 120, "The Range, bots standing still. Go slowly enough to hit nearly all of them. You're waking your arm up, not setting a score."],
      ["Flicks", 180, "Heads only, one bullet each. If you hit every single one, go faster. If you miss every second one, slow down."],
      ["Stop, then shoot", 120, "Bots on strafe. Step out, tap the opposite key to stop, fire one bullet. The order matters more than the speed."],
      ["Deathmatch", 240, "Join a deathmatch and play it like round one: crosshair at head height, one angle at a time. If you have time, finish the match."],
      ["Queue", 30, "Sit back and shake your hands out. Say the one thing you picked at the start, then press play."]],
    7: [["Check your setup", 20, "Headset on, right DPI. Pick one thing to work on."],
      ["Easy targets", 90, "Bots standing still, slowly enough to hit nearly all of them."],
      ["Flicks", 90, "Heads only, one bullet each."],
      ["Stop, then shoot", 60, "Bots on strafe. Stop with the opposite key, then one bullet."],
      ["Deathmatch", 140, "Two minutes at match pace, crosshair at head height."],
      ["Queue", 20, "Shake your hands out and go."]]
  };
  var kind = 12, i = 0, left = 0, on = false, end = 0, tick = 0, ac = null, lock = null, title = document.title;
  try { if (localStorage.getItem("vt-warm") === "7") kind = 7; } catch (e) { /* storage blocked */ }

  function mmss(s) { s = Math.max(0, Math.ceil(s)); return Math.floor(s / 60) + ":" + ("0" + s % 60).slice(-2); }
  function beep(f, n) {
    if (!$("sound").checked) return;
    try { ac = ac || new (window.AudioContext || window.webkitAudioContext)(); if (ac.state === "suspended") ac.resume();
      for (var k = 0; k < n; k++) { var t = ac.currentTime + k * 0.22, o = ac.createOscillator(), g = ac.createGain(); o.frequency.value = f; g.gain.setValueAtTime(0.18, t); g.gain.exponentialRampToValueAtTime(0.001, t + 0.18); o.connect(g); g.connect(ac.destination); o.start(t); o.stop(t + 0.2); }
    } catch (e) { /* no audio */ }
  }
  function awake(yes) { // keep a phone's screen on while the timer runs
    if (yes && navigator.wakeLock && !lock) navigator.wakeLock.request("screen").then(function (l) { lock = l; l.addEventListener("release", function () { lock = null; }); }).catch(function () { /* refused */ });
    if (!yes && lock) lock.release();
  }
  function build() {
    var t = $("track"), all = STEPS[kind]; t.innerHTML = "";
    all.forEach(function (s, n) {
      var b = document.createElement("button"); b.type = "button"; b.style.flex = Math.max(s[1], 45) + " 1 0"; b.append(s[0]);
      var m = document.createElement("small"), bar = document.createElement("i"); m.textContent = mmss(s[1]); b.append(m, bar); b.title = "Jump to " + s[0];
      b.addEventListener("click", function () { go(n); }); t.append(b);
    });
    document.querySelectorAll("[data-kind]").forEach(function (b) { b.setAttribute("aria-pressed", +b.getAttribute("data-kind") === kind); });
    stop(); i = 0; left = all[0][1]; draw();
  }
  function draw() {
    var all = STEPS[kind], s = all[i];
    $("clock").textContent = mmss(left); $("step").textContent = s[0]; $("what").textContent = s[2];
    $("next").textContent = all[i + 1] ? "Next: " + all[i + 1][0] : "Last one";
    [].forEach.call($("track").children, function (b, n) { b.className = n === i ? "cur" : ""; b.lastChild.style.width = (n < i ? 100 : n === i ? (1 - left / s[1]) * 100 : 0) + "%"; });
    $("go").textContent = on ? "Pause" : left < s[1] || i ? "Carry on" : "Start";
    document.title = on ? mmss(left) + " " + s[0] : title;
  }
  function start() { on = true; end = performance.now() + left * 1000; awake(true); clearInterval(tick); tick = setInterval(step, 200); draw(); }
  function stop() { on = false; clearInterval(tick); awake(false); }
  function go(n) { i = n; left = STEPS[kind][i][1]; if (on) end = performance.now() + left * 1000; draw(); }
  function step() {
    left = (end - performance.now()) / 1000;
    if (left <= 0) {
      if (STEPS[kind][i + 1]) { var over = left; i++; left = STEPS[kind][i][1] + Math.max(over, -2); end = performance.now() + left * 1000; beep(880, 2); }
      else { left = 0; stop(); beep(660, 3); draw(); $("step").textContent = "You're warm"; $("what").textContent = "Queue now. The effect wears off if you sit around for half an hour."; $("go").textContent = "Start over"; i = 0; left = STEPS[kind][0][1]; return; }
    }
    draw();
  }
  $("go").addEventListener("click", function () { if (on) { stop(); draw(); } else { start(); beep(880, 1); } });
  $("skip").addEventListener("click", function () { if (STEPS[kind][i + 1]) go(i + 1); });
  $("reset").addEventListener("click", build);
  document.querySelectorAll("[data-kind]").forEach(function (b) { b.addEventListener("click", function () { kind = +b.getAttribute("data-kind"); try { localStorage.setItem("vt-warm", String(kind)); } catch (e) { /* storage blocked */ } build(); }); });
  document.addEventListener("visibilitychange", function () { if (on && !document.hidden) awake(true); });
  window.__vtWarm = { ff: function (s) { end -= s * 1000; step(); return i + " " + $("step").textContent + " " + $("clock").textContent; } };
  build();
})();
