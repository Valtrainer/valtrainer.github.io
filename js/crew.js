/* ValTrainer Crew: live version on Supabase (project valtrainer-supporters).
   The publishable key below is meant to be public; every write is checked by row-level security
   and by the crew_* database functions. The ValTrainer app itself never talks to this. */
(function () {
  "use strict";

  var SUPABASE_URL = "https://ktnsibbyxctiktqmjnxk.supabase.co";
  var SUPABASE_KEY = "sb_publishable_Xzx5Y3329jlziYFW2pEXJg_gTJ0WC6q";
  var BUCKET = "crew-videos";
  var MAX_BYTES = 50 * 1024 * 1024;
  var STAGES = [["applicant", "Apply", "Discord login, role, sample"], ["trial", "Trial", "2 weeks, starter quests"],
    ["crew", "Crew", "Full quests, points to shares"], ["trusted", "Trusted", "Review others, more access"]];
  var SUB_LABEL = { lead_review: "Waiting for a team lead", owner_review: "Waiting for the owner's final yes",
    approved: "Approved, waiting to be posted", scheduled: "Scheduled", posted: "Posted", sent_back: "Sent back with notes" };
  var PIPE = [["lead_review", "Lead review"], ["owner_review", "Owner yes"], ["approved", "Approved"], ["posted", "Posted"]];

  var sb = null;
  var D = { teams: [], roles: [], quests: [], members: [], ledger: [], points: [] };
  var U = { session: null, me: null, apps: [], subs: [] };
  var R = { apps: [], subs: [], urls: {} };
  var UI = { step: 1, role: null, gate: null, lastChecks: [] };

  var $ = function (id) { return document.getElementById(id); };
  var esc = function (s) { return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", "\"": "&quot;", "'": "&#39;" }[c]; }); };
  var by = function (list, key, val) { return list.filter(function (x) { return x[key] === val; })[0]; };
  var team = function (id) { return by(D.teams, "id", id) || { name: id || "No team", share: 0, color: "#5c6870" }; };
  var memberName = function (uid) { var m = by(D.members, "user_id", uid); return m ? m.display_name : "Member"; };
  var tag = function (label, cls, text) { return "<li><span class=\"crew-tag " + cls + "\">" + esc(label) + "</span><span>" + esc(text) + "</span></li>"; };
  var isMember = function () { return U.me && ["trial", "crew", "trusted"].indexOf(U.me.stage) >= 0; };
  var isOwner = function () { return !!(U.me && U.me.is_owner && U.me.stage !== "removed"); };
  var isReviewer = function () { return !!(U.me && U.me.stage !== "removed" && (U.me.is_owner || U.me.is_lead)); };
  var safeUrl = function (u) { return /^https:\/\//i.test(u || "") ? u : "#"; };

  function status(msg, isError) {
    var el = $("status");
    if (!msg) { el.hidden = true; return; }
    el.textContent = msg; el.hidden = false;
    el.className = "crew-status" + (isError ? " is-error" : "");
  }
  function fail(e) { status((e && (e.message || e.error_description)) || "Something went wrong.", true); }

  /* ---------------- data ---------------- */
  async function loadPublic() {
    var res = await Promise.all([
      sb.from("crew_teams").select("*").order("sort"),
      sb.from("crew_roles").select("*").order("sort"),
      sb.from("crew_quests").select("*").eq("active", true).order("sort"),
      sb.from("crew_members").select("user_id,display_name,avatar_url,team_id,role_id,stage,is_lead,is_owner"),
      sb.from("crew_ledger").select("*").order("id", { ascending: false }).limit(100),
      sb.from("crew_points").select("*")
    ]);
    res.forEach(function (r) { if (r.error) throw r.error; });
    D.teams = res[0].data; D.roles = res[1].data; D.quests = res[2].data;
    D.members = res[3].data; D.ledger = res[4].data; D.points = res[5].data;
    if (!UI.role && D.roles.length) UI.role = D.roles[0].id;
  }

  async function loadMe() {
    var s = await sb.auth.getSession();
    U.session = s.data.session;
    U.me = null; U.apps = []; U.subs = [];
    if (!U.session) return;
    var uid = U.session.user.id;
    U.me = by(D.members, "user_id", uid) || null;
    var res = await Promise.all([
      sb.from("crew_applications").select("*").eq("user_id", uid).order("created_at", { ascending: false }),
      sb.from("crew_submissions").select("*").eq("user_id", uid).order("created_at", { ascending: false })
    ]);
    res.forEach(function (r) { if (r.error) throw r.error; });
    U.apps = res[0].data; U.subs = res[1].data;
  }

  async function loadReview() {
    R.apps = []; R.subs = [];
    if (!isReviewer()) return;
    var res = await Promise.all([
      sb.from("crew_applications").select("*").eq("status", "pending").order("created_at"),
      sb.from("crew_submissions").select("*").in("stage", ["lead_review", "owner_review", "approved"]).order("created_at")
    ]);
    res.forEach(function (r) { if (r.error) throw r.error; });
    R.apps = res[0].data; R.subs = res[1].data;
    var paths = R.subs.map(function (s) { return s.video_path; }).filter(function (p) { return p && !R.urls[p]; });
    if (paths.length) {
      var signed = await sb.storage.from(BUCKET).createSignedUrls(paths, 3600);
      (signed.data || []).forEach(function (x) { if (x.signedUrl) R.urls[x.path] = x.signedUrl; });
    }
    if (!UI.gate) UI.gate = "lead";
  }

  async function reload() {
    try { await loadPublic(); await loadMe(); await loadReview(); render(); }
    catch (e) { fail(e); render(); }
  }

  /* ---------------- views ---------------- */
  function renderTop() {
    var logged = !!U.session;
    $("login").hidden = logged; $("logout").hidden = !logged;
    if (!logged) { $("me").textContent = "Not logged in"; }
    else {
      var meta = U.session.user.user_metadata || {};
      var name = U.me ? U.me.display_name : ((meta.custom_claims && meta.custom_claims.global_name) || meta.full_name || meta.name || "You");
      var stage = U.me ? U.me.stage : "not applied";
      $("me").innerHTML = (meta.avatar_url ? "<img class=\"crew-avatar\" alt=\"\" src=\"" + esc(safeUrl(meta.avatar_url)) + "\">" : "") +
        esc(name) + " · " + esc(stage) + (isOwner() ? " · owner" : (U.me && U.me.is_lead ? " · lead" : ""));
    }
    document.querySelectorAll(".crew-tabs a[data-need]").forEach(function (a) {
      a.hidden = (a.dataset.need === "member" && !isMember()) || (a.dataset.need === "reviewer" && !isReviewer());
    });
  }

  function renderJoin() {
    $("split").innerHTML = D.teams.map(function (t) { return "<div style=\"width:" + Number(t.share) + "%;background:" + esc(t.color) + "\"></div>"; }).join("");
    $("legend").innerHTML = D.teams.map(function (t) { return "<li><span class=\"crew-dot\" style=\"background:" + esc(t.color) + "\"></span>" + esc(t.name) + " <b>" + Number(t.share) + "%</b></li>"; }).join("");
    $("roles").innerHTML = D.roles.filter(function (r) { return r.open; }).map(function (r) {
      var t = team(r.team_id);
      return "<div class=\"panel\"><h3>" + esc(r.name) + "</h3><p class=\"crew-meta\">" + esc(t.name) + " · " + Number(t.share) + "% team share</p><p class=\"dim\">" + esc(r.description) + "</p>" +
        "<a class=\"btn btn-ghost btn-sm\" href=\"#apply\" data-role=\"" + esc(r.id) + "\">Apply as " + esc(r.name) + "</a></div>";
    }).join("");
  }

  function renderApply() {
    var gate = $("apply-gate"), body = $("apply-body");
    var pending = U.apps.filter(function (a) { return a.status === "pending"; })[0];
    body.hidden = true;
    if (!U.session) {
      gate.innerHTML = "<div class=\"panel\"><p>Log in with Discord to apply. We only read your Discord name and avatar.</p><button type=\"button\" class=\"btn btn-primary\" data-act=\"login\">Log in with Discord</button></div>";
      return;
    }
    if (isMember()) { gate.innerHTML = "<div class=\"panel\"><p>You're already in the crew. Head to <a href=\"#quests\">Quests</a>.</p></div>"; return; }
    if (pending) {
      gate.innerHTML = "<div class=\"panel\"><p>Your application for <b>" + esc((by(D.roles, "id", pending.role_id) || {}).name) + "</b> is waiting for review. You'll see the result on <a href=\"#path\">My path</a>.</p></div>";
      return;
    }
    gate.innerHTML = U.apps.length && U.apps[0].status === "rejected"
      ? "<p class=\"note\">Your last application wasn't accepted" + (U.apps[0].note ? ": " + esc(U.apps[0].note) : "") + ". You can apply again.</p>" : "";
    body.hidden = false;
    $("steps").innerHTML = ["1 · Role", "2 · Questions", "3 · Sample"].map(function (l, i) {
      return "<li" + (i + 1 === UI.step ? " aria-current=\"step\"" : "") + ">" + l + "</li>";
    }).join("");
    $("role-pick").innerHTML = D.roles.filter(function (r) { return r.open; }).map(function (r) {
      var t = team(r.team_id);
      return "<button type=\"button\" data-pick=\"" + esc(r.id) + "\" aria-pressed=\"" + (r.id === UI.role) + "\"><span><b>" + esc(r.name) + "</b><small>" + esc(r.description) + "</small></span><small>" + esc(t.name) + " · " + Number(t.share) + "%</small></button>";
    }).join("");
    document.querySelectorAll("#apply-form fieldset[data-step]").forEach(function (f) { f.hidden = Number(f.dataset.step) !== UI.step; });
    var role = by(D.roles, "id", UI.role) || {};
    $("sample-hint").textContent = "For " + (role.name || "this role") + ": " + (role.sample_hint || "");
    $("a-next").textContent = UI.step === 3 ? "Submit application" : "Next";
  }

  function myPoints() { if (!U.session) return 0; return D.points.filter(function (p) { return p.user_id === U.session.user.id; }).reduce(function (a, p) { return a + p.points; }, 0); }

  function renderPath() {
    var stage = U.me ? U.me.stage : null;
    var idx = stage ? Math.max(0, STAGES.map(function (s) { return s[0]; }).indexOf(stage)) : -1;
    var pending = U.apps.filter(function (a) { return a.status === "pending"; })[0];
    var line;
    if (!U.session) line = "Log in with Discord to start.";
    else if (!stage || (stage === "applicant" && !pending)) line = "You have not applied yet. Pick a role to start.";
    else if (stage === "applicant") line = "Your application is waiting for review.";
    else if (stage === "removed") line = "Your crew membership has ended.";
    else line = "You are on the " + team(U.me.team_id).name + " team as " + ((by(D.roles, "id", U.me.role_id) || {}).name || "a member") + ".";
    $("path-line").textContent = line;
    $("stages").innerHTML = STAGES.map(function (s, i) {
      var cls = i < idx ? "is-done" : (i === idx ? "is-now" : "");
      return "<li class=\"" + cls + "\"><span class=\"crew-n\">" + (i + 1) + "</span><b>" + s[1] + "</b><span>" + s[2] + "</span></li>";
    }).join("");
    $("path-cards").hidden = !isMember();
    $("path-cta").innerHTML = !U.session ? "<button type=\"button\" class=\"btn btn-primary\" data-act=\"login\">Log in with Discord</button>"
      : (!isMember() && !pending ? "<a class=\"btn btn-primary\" href=\"#apply\">Start your application</a>" : "");
    if (!isMember()) return;
    var pts = myPoints();
    $("checklist").innerHTML = [["Application accepted", true], ["Submit your first piece of work", U.subs.length > 0], ["Get one piece of work approved", pts > 0]]
      .map(function (c) { return tag(c[1] ? "DONE" : "TO DO", c[1] ? "t-good" : "t-off", c[0]); }).join("");
    $("nums").innerHTML = "<div><b>" + pts + "</b><span>points</span></div><div><b>" +
      U.subs.filter(function (s) { return ["lead_review", "owner_review"].indexOf(s.stage) >= 0; }).length + "</b><span>in review</span></div><div><b>" +
      U.subs.filter(function (s) { return s.stage === "posted"; }).length + "</b><span>posted</span></div>";
  }

  function renderQuests() {
    $("quests").innerHTML = D.quests.length ? D.quests.map(function (q) {
      return "<div class=\"crew-item\"><div><span class=\"crew-meta\">" + esc(team(q.team_id).name) + " · " + q.points + " pts" + (q.due_label ? " · " + esc(q.due_label) : (q.trial ? " · trial quest" : "")) + "</span>" +
        "<h3>" + esc(q.title) + "</h3><p class=\"dim small\"><b>Done means:</b> " + esc(q.done_means) + "</p></div>" +
        (isMember() ? "<a class=\"btn btn-ghost btn-sm\" href=\"#studio\" data-quest=\"" + q.id + "\">Submit in Studio</a>" : "") + "</div>";
    }).join("") : "<p class=\"crew-empty\">No open quests right now.</p>";
  }

  function subTrack(s) {
    var at = PIPE.map(function (p) { return p[0]; }).indexOf(s.stage);
    if (s.stage === "sent_back") return "";
    return "<ol class=\"crew-track\" style=\"grid-template-columns:repeat(4,minmax(0,1fr))\">" + PIPE.map(function (p, i) {
      return "<li class=\"" + (i < at ? "is-done" : (i === at ? "is-now" : "")) + "\">" + p[1] + "</li>";
    }).join("") + "</ol>";
  }

  function renderStudio() {
    $("studio-gate").innerHTML = isMember() ? "" : "<div class=\"panel\"><p>The Studio opens once your application is accepted.</p></div>";
    $("studio-body").hidden = !isMember();
    var sel = $("v-quest"), keep = sel.value;
    sel.innerHTML = D.quests.map(function (q) { return "<option value=\"" + q.id + "\">" + esc(q.title) + " (" + q.points + " pts)</option>"; }).join("");
    if (keep && by(D.quests, "id", keep)) sel.value = keep;
    syncQuestKind();
    $("checks").innerHTML = UI.lastChecks.length ? UI.lastChecks.map(function (c) { return tag(c[0], c[1], c[2]); }).join("")
      : tag("INFO", "t-blue", "Choose a video to run the checks.");
    $("mine").innerHTML = U.subs.length ? U.subs.map(function (s) {
      return "<div class=\"crew-item\"><div><h3>" + esc(s.title) + "</h3><span class=\"crew-meta\">" + esc(SUB_LABEL[s.stage] || s.stage) + " · " + s.points + " pts</span>" +
        (s.stage === "sent_back" && s.note ? "<p class=\"crew-kv\"><b>Notes:</b> " + esc(s.note) + "</p>" : "") + subTrack(s) +
        (s.stage === "sent_back" ? "<div class=\"crew-inline\"><button type=\"button\" class=\"btn btn-ghost btn-sm\" data-act=\"resubmit\" data-id=\"" + s.id + "\">Resubmit as is</button><span class=\"dim small\">or make a new submission with the fixes</span></div>" : "") +
        "</div></div>";
    }).join("") : "<p class=\"crew-empty\">Nothing submitted yet.</p>";
  }

  function syncQuestKind() {
    var q = by(D.quests, "id", $("v-quest").value);
    var video = !q || q.kind === "video";
    $("v-video-fields").hidden = !video; $("v-link-fields").hidden = video; $("v-targets").hidden = !video;
  }

  function renderReview() {
    if (!isReviewer()) { $("gates").innerHTML = ""; $("queue").innerHTML = "<p class=\"crew-empty\">Only team leads and the owner can review.</p>"; return; }
    var myTeams = function (s) { return isOwner() || (U.me.is_lead && U.me.team_id === s.team_id); };
    var lists = {
      apps: R.apps,
      lead: R.subs.filter(function (s) { return s.stage === "lead_review" && myTeams(s); }),
      owner: isOwner() ? R.subs.filter(function (s) { return s.stage === "owner_review"; }) : [],
      ready: isOwner() ? R.subs.filter(function (s) { return s.stage === "approved" && s.video_path; }) : []
    };
    var gates = [["apps", "Applications"], ["lead", "Team lead"]].concat(isOwner() ? [["owner", "Owner: final yes"], ["ready", "Ready to post"]] : []);
    if (!lists[UI.gate]) UI.gate = "lead";
    $("gates").innerHTML = gates.map(function (g) {
      return "<button type=\"button\" data-gate=\"" + g[0] + "\" aria-pressed=\"" + (UI.gate === g[0]) + "\">" + g[1] + " (" + lists[g[0]].length + ")</button>";
    }).join("");
    var items = lists[UI.gate];
    if (!items.length) { $("queue").innerHTML = "<p class=\"crew-empty\">Nothing waiting here.</p>"; return; }
    if (UI.gate === "apps") {
      $("queue").innerHTML = items.map(function (a) {
        var role = by(D.roles, "id", a.role_id) || {};
        return "<div class=\"crew-item\"><div><span class=\"crew-meta\">" + esc(memberName(a.user_id)) + " · applied as " + esc(role.name) + " · " + esc(new Date(a.created_at).toLocaleDateString()) + "</span>" +
          "<p class=\"crew-kv\"><b>Why:</b> " + esc(a.why) + "</p>" + (a.made ? "<p class=\"crew-kv\"><b>Made before:</b> " + esc(a.made) + "</p>" : "") +
          (a.hours ? "<p class=\"crew-kv\"><b>Hours a week:</b> " + esc(a.hours) + "</p>" : "") +
          "<p class=\"crew-kv\"><b>Sample:</b> <a href=\"" + esc(safeUrl(a.sample_url)) + "\" target=\"_blank\" rel=\"noopener noreferrer nofollow\">" + esc(a.sample_url) + "</a></p>" +
          "<textarea class=\"crew-note\" id=\"note-" + a.id + "\" rows=\"2\" placeholder=\"Note to the applicant (optional)\" aria-label=\"Note to the applicant\"></textarea></div>" +
          "<div class=\"crew-btns\"><button type=\"button\" class=\"btn btn-ghost btn-sm\" data-act=\"app-no\" data-id=\"" + a.id + "\">Not now</button>" +
          "<button type=\"button\" class=\"btn btn-ok btn-sm\" data-act=\"app-yes\" data-id=\"" + a.id + "\">Accept to trial</button></div></div>";
      }).join("");
      return;
    }
    $("queue").innerHTML = items.map(function (s) {
      var checks = Array.isArray(s.checks) ? s.checks : [];
      var flags = checks.filter(function (c) { return c[0] !== "PASS"; }).map(function (c) { return c[2]; });
      var media = s.video_path ? (R.urls[s.video_path] ? "<video controls preload=\"metadata\" src=\"" + esc(R.urls[s.video_path]) + "\"></video>" : "<p class=\"dim small\">Video loading failed.</p>")
        : "<p class=\"crew-kv\"><b>Link:</b> <a href=\"" + esc(safeUrl(s.proof_url)) + "\" target=\"_blank\" rel=\"noopener noreferrer nofollow\">" + esc(s.proof_url) + "</a></p>";
      var actions = UI.gate === "ready"
        ? "<div class=\"crew-inline\"><input type=\"url\" id=\"yt-" + s.id + "\" placeholder=\"YouTube URL\" aria-label=\"YouTube URL\"><input type=\"url\" id=\"ig-" + s.id + "\" placeholder=\"Instagram URL\" aria-label=\"Instagram URL\">" +
          "<button type=\"button\" class=\"btn btn-ok btn-sm\" data-act=\"posted\" data-id=\"" + s.id + "\">Mark as posted</button></div>"
        : "<textarea class=\"crew-note\" id=\"note-" + s.id + "\" rows=\"2\" placeholder=\"Notes (needed when sending back)\" aria-label=\"Review notes\"></textarea>" +
          "<div class=\"crew-btns\" style=\"margin-top:0.5rem\"><button type=\"button\" class=\"btn btn-ghost btn-sm\" data-act=\"sub-no\" data-id=\"" + s.id + "\">Send back with notes</button>" +
          "<button type=\"button\" class=\"btn btn-ok btn-sm\" data-act=\"sub-yes\" data-id=\"" + s.id + "\">" + (UI.gate === "owner" ? "Final yes" : (s.video_path ? "Approve, send to owner" : "Approve")) + "</button></div>";
      return "<div class=\"crew-item\"><div><span class=\"crew-meta\">" + esc(memberName(s.user_id)) + " · " + esc(team(s.team_id).name) + " · " + s.points + " pts" +
        (s.targets && s.targets.length ? " · " + esc(s.targets.join(" + ")) : "") + "</span><h3>" + esc(s.title) + "</h3>" +
        (s.caption ? "<p class=\"crew-kv\"><b>Caption:</b> " + esc(s.caption) + "</p>" : "") +
        (s.video_path ? "<p class=\"crew-kv\"><b>Auto-checks:</b> " + (flags.length ? esc(flags.join("; ")) : "all passed") + "</p>" : "") +
        media + actions + "</div></div>";
    }).join("");
  }

  function renderLedger() {
    $("money").innerHTML = [["NOW", "t-good", "Points for approved work, carried over"], ["NOW", "t-good", "Allowed today: passive ads and sponsors on the site and videos"],
      ["NEXT", "t-warn", "Riot Developer Portal registration for ValTrainer (applied)"], ["THEN", "t-blue", "After approval: team shares paid monthly from real revenue"]]
      .map(function (m) { return tag(m[0], m[1], m[2]); }).join("");
    var teamTotals = {}, userTotals = {};
    D.points.forEach(function (p) {
      teamTotals[p.team_id] = (teamTotals[p.team_id] || 0) + p.points;
      var k = p.user_id + "|" + p.team_id; userTotals[k] = (userTotals[k] || 0) + p.points;
    });
    $("team-pts").innerHTML = D.teams.map(function (t) {
      return "<tr><th><span class=\"crew-team\"><span class=\"crew-dot\" style=\"background:" + esc(t.color) + "\"></span>" + esc(t.name) + "</span></th><td>" + Number(t.share) + "% share</td><td>" + (teamTotals[t.id] || 0) + " pts</td></tr>";
    }).join("");
    var rows = Object.keys(userTotals).map(function (k) { var p = k.split("|"); return { uid: p[0], team: p[1], pts: userTotals[k] }; })
      .sort(function (a, b) { return b.pts - a.pts; });
    $("holders").innerHTML = rows.length ? rows.map(function (r) {
      var tot = teamTotals[r.team] || 0;
      return "<tr><th>" + esc(memberName(r.uid)) + "</th><td>" + esc(team(r.team).name) + "</td><td>" + r.pts + "</td><td>" + (tot ? Math.round(r.pts / tot * 100) : 0) + "%</td></tr>";
    }).join("") : "<tr><td colspan=\"4\" class=\"dim\">No points yet. The first approved work shows up here.</td></tr>";
    $("log").innerHTML = D.ledger.length ? D.ledger.map(function (l) {
      return "<li>" + esc(new Date(l.at).toLocaleDateString()) + " · " + esc(l.text) + "</li>";
    }).join("") : "<li>No decisions yet.</li>";
  }

  var VIEWS = ["join", "apply", "path", "quests", "studio", "review", "ledger"];
  function current() { var h = location.hash.slice(1); return VIEWS.indexOf(h) >= 0 ? h : "join"; }
  function render() {
    var v = current();
    document.querySelectorAll(".crew-view").forEach(function (s) { s.hidden = s.dataset.view !== v; });
    document.querySelectorAll(".crew-tabs a").forEach(function (a) {
      if (a.dataset.tab === v) a.setAttribute("aria-current", "page"); else a.removeAttribute("aria-current");
    });
    renderTop(); renderJoin(); renderApply(); renderPath(); renderQuests(); renderStudio(); renderReview(); renderLedger();
  }

  /* ---------------- video checks ---------------- */
  function readVideo(file) {
    return new Promise(function (resolve, reject) {
      var v = document.createElement("video"), url = URL.createObjectURL(file);
      v.preload = "metadata"; v.muted = true;
      v.onloadedmetadata = function () { var r = { w: v.videoWidth, h: v.videoHeight, d: v.duration }; URL.revokeObjectURL(url); resolve(r); };
      v.onerror = function () { URL.revokeObjectURL(url); reject(new Error("This browser can't read that video. Try an MP4.")); };
      v.src = url;
    });
  }
  async function runChecks(file, caption) {
    var c = [], cap = (caption || "").toLowerCase(), ok = true;
    function add(pass, text, lead) { c.push(lead ? ["LEAD", "t-blue", text] : [pass ? "PASS" : "FIX", pass ? "t-good" : "t-warn", text]); if (!pass && !lead) ok = false; }
    add(file.size <= MAX_BYTES, "File size " + (file.size / 1048576).toFixed(1) + " MB (max 50 MB)");
    var m = await readVideo(file), ratio = m.w / m.h;
    add(m.h > m.w && ratio > 0.5 && ratio < 0.6, "Vertical 9:16 (" + m.w + "×" + m.h + ")");
    add(m.d >= 15 && m.d <= 60, "Length " + Math.round(m.d) + " s (15–60 s)");
    add(cap.indexOf("valorant players") >= 0, "Caption says \"for VALORANT players\"");
    add(/not endorsed by riot/.test(cap), "Caption says \"not endorsed by Riot Games\"");
    add(!/#\s*(valorant|riot|riotgames|playvalorant)\b/.test(cap), "No Riot hashtags in the caption");
    add(true, "Background music is licensed or royalty-free: the lead checks", true);
    add(true, "No Riot art, audio or logos in the frames: the lead checks", true);
    add(true, "Drill or simulated footage isn't shown as a real player's results: the lead checks", true);
    return { ok: ok, list: c };
  }

  /* ---------------- actions ---------------- */
  async function login() {
    var r = await sb.auth.signInWithOAuth({ provider: "discord", options: { redirectTo: location.origin + location.pathname } });
    if (r.error) fail(r.error);
  }

  async function act(name, id) {
    status("");
    var note = $("note-" + id) ? $("note-" + id).value.trim() : null;
    var r;
    if (name === "app-yes" || name === "app-no") r = await sb.rpc("crew_decide_application", { p_app: id, p_accept: name === "app-yes", p_note: note || null });
    else if (name === "sub-yes" || name === "sub-no") {
      if (name === "sub-no" && !note) { status("Write a note so they know what to fix.", true); return; }
      r = await sb.rpc("crew_review", { p_sub: id, p_approve: name === "sub-yes", p_note: note || null });
    } else if (name === "posted") {
      var urls = {}, yt = $("yt-" + id).value.trim(), ig = $("ig-" + id).value.trim();
      if (yt) urls.youtube = yt; if (ig) urls.instagram = ig;
      r = await sb.rpc("crew_mark_posted", { p_sub: id, p_urls: urls });
    } else if (name === "resubmit") {
      var s = by(U.subs, "id", id);
      r = await sb.rpc("crew_resubmit", { p_sub: id, p_title: s.title, p_caption: s.caption, p_video_path: null, p_proof_url: null });
    }
    if (r && r.error) { fail(r.error); return; }
    status("Saved.");
    await reload();
  }

  async function submitApplication() {
    var why = $("a-why").value.trim(), link = $("a-link").value.trim();
    if (!why) { UI.step = 2; render(); status("Tell us why you want to join.", true); return; }
    if (!/^https:\/\//i.test(link)) { status("Your sample link must start with https://", true); return; }
    if (!$("a-ok").checked) { status("Please accept the crew deal.", true); return; }
    var r = await sb.rpc("crew_apply", { p_role: UI.role, p_why: why, p_made: $("a-made").value.trim(), p_hours: $("a-hours").value.trim(), p_sample_url: link, p_agreed: true });
    if (r.error) { fail(r.error); return; }
    UI.step = 1; status("Application sent. A team lead will review it.");
    await reload(); location.hash = "path";
  }

  async function submitWork() {
    status("");
    var q = by(D.quests, "id", $("v-quest").value), title = $("v-title").value.trim(), caption = $("v-cap").value.trim();
    if (!q) { status("Pick a quest.", true); return; }
    if (!title) { status("Give it a title.", true); return; }
    var btn = $("v-submit"); btn.disabled = true;
    try {
      if (q.kind !== "video") {
        var proof = $("v-proof").value.trim();
        if (!/^https:\/\//i.test(proof)) { status("Your link must start with https://", true); return; }
        var r0 = await sb.rpc("crew_submit", { p_quest: q.id, p_title: title, p_caption: caption, p_video_path: null, p_proof_url: proof, p_targets: [], p_checks: [] });
        if (r0.error) throw r0.error;
      } else {
        var file = $("v-file").files[0];
        if (!file) { status("Choose a video first.", true); return; }
        status("Running checks…");
        var res = await runChecks(file, caption);
        UI.lastChecks = res.list; renderStudio();
        if (!res.ok) { status("Fix the items marked FIX, then submit again.", true); return; }
        status("Uploading…");
        var ext = (file.name.split(".").pop() || "mp4").toLowerCase().replace(/[^a-z0-9]/g, "");
        var path = U.session.user.id + "/" + Date.now() + "." + ext;
        var up = await sb.storage.from(BUCKET).upload(path, file, { contentType: file.type, upsert: false });
        if (up.error) throw up.error;
        var targets = Array.prototype.map.call(document.querySelectorAll("#v-targets input:checked"), function (i) { return i.value; });
        var r1 = await sb.rpc("crew_submit", { p_quest: q.id, p_title: title, p_caption: caption, p_video_path: path, p_proof_url: null, p_targets: targets, p_checks: res.list });
        if (r1.error) throw r1.error;
      }
      status("Submitted. A team lead will review it.");
      $("v-file").value = ""; $("v-drop").firstChild.textContent = "Choose a vertical video"; UI.lastChecks = [];
      await reload();
    } catch (e) { fail(e); } finally { btn.disabled = false; }
  }

  /* ---------------- wiring ---------------- */
  window.addEventListener("hashchange", function () { render(); window.scrollTo(0, 0); });
  document.addEventListener("click", function (e) {
    var t = e.target.closest("[data-role],[data-pick],[data-gate],[data-act],[data-quest]");
    if (!t) return;
    if (t.dataset.role) { UI.role = t.dataset.role; UI.step = 1; }
    if (t.dataset.quest) { $("v-quest").value = t.dataset.quest; }
    if (t.dataset.pick) { UI.role = t.dataset.pick; render(); }
    if (t.dataset.gate) { UI.gate = t.dataset.gate; render(); }
    if (t.dataset.act === "login") login();
    else if (t.dataset.act) act(t.dataset.act, t.dataset.id);
  });

  document.addEventListener("DOMContentLoaded", function () {
    if (!window.supabase) { status("Couldn't load the crew service. Check your connection or ad blocker and reload.", true); return; }
    sb = window.supabase.createClient(SUPABASE_URL, SUPABASE_KEY, { auth: { flowType: "pkce", persistSession: true, detectSessionInUrl: true } });
    sb.auth.onAuthStateChange(function (event) {
      if (event === "SIGNED_IN" && /[?&]code=/.test(location.search)) {
        history.replaceState(null, "", location.pathname + (location.hash || "#path"));
      }
      if (event === "SIGNED_IN" || event === "SIGNED_OUT") setTimeout(reload, 0);
    });
    $("login").addEventListener("click", login);
    $("logout").addEventListener("click", async function () { await sb.auth.signOut(); location.hash = "join"; });
    $("v-quest").addEventListener("change", syncQuestKind);
    $("v-file").addEventListener("change", function () { var f = this.files[0]; if (f) $("v-drop").firstChild.textContent = f.name; });
    $("apply-form").addEventListener("submit", function (e) {
      e.preventDefault();
      if (UI.step < 3) { UI.step++; render(); return; }
      submitApplication();
    });
    $("a-back").addEventListener("click", function () { if (UI.step > 1) { UI.step--; render(); } else { location.hash = "join"; } });
    $("studio-form").addEventListener("submit", function (e) { e.preventDefault(); submitWork(); });
    reload();
  });
})();
