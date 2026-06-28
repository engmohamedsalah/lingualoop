/* ============================================================
   LinguaLoop — shared client logic (mockup layer)
   Closes UX gaps:
   - C2: persist + apply personalization (mode + vibe)
   - C5: role context (learner / teacher) + correct profile chip
   Pure localStorage; no backend. Safe to include on every page.
   ============================================================ */
(function () {
  "use strict";

  var KEYS = {
    mode: "lingualoop_modes",   // JSON array e.g. ["visual","reading"]
    vibe: "lingualoop_vibe",    // "playful" | "calm" | "focused"
    role: "lingualoop_role",    // "learner" | "teacher"
    mascot: "lingualoop_mascot" // "on" | "off"
  };

  // ---- Defaults ----
  function get(key, fallback) {
    try { var v = localStorage.getItem(key); return v === null ? fallback : v; }
    catch (e) { return fallback; }
  }
  function set(key, val) { try { localStorage.setItem(key, val); } catch (e) {} }

  var LL = {
    getModes: function () {
      try { return JSON.parse(get(KEYS.mode, '["visual","reading"]')); }
      catch (e) { return ["visual", "reading"]; }
    },
    setModes: function (arr) { set(KEYS.mode, JSON.stringify(arr)); },
    getVibe: function () { return get(KEYS.vibe, "playful"); },
    setVibe: function (v) { set(KEYS.vibe, v); LL.applyVibe(); },
    getRole: function () { return get(KEYS.role, "learner"); },
    setRole: function (r) { set(KEYS.role, r); },
    getMascot: function () { return get(KEYS.mascot, "on"); },
    setMascot: function (m) { set(KEYS.mascot, m); },
    keys: KEYS
  };

  // ---- C2: apply vibe globally ----
  // Adds body class vibe-playful|calm|focused and a data attribute other
  // scripts (e.g. the level-up confetti) can read.
  LL.applyVibe = function () {
    var v = LL.getVibe();
    var b = document.body;
    if (!b) return;
    b.classList.remove("vibe-playful", "vibe-calm", "vibe-focused");
    b.classList.add("vibe-" + v);
    b.setAttribute("data-vibe", v);
    // Focused vibe = calmer surfaces: dial back decorative blur blobs.
    var blobs = document.querySelectorAll(".blur-blob");
    blobs.forEach(function (el) {
      el.style.opacity = v === "focused" ? "0" : (v === "calm" ? "0.5" : "");
    });
  };

  // ---- C5: keep the sidebar profile chip honest about WHO you are ----
  // Looks for the profile chip injected in each sidebar and rewrites the
  // name/subtitle/avatar + logo subtitle to match the active role.
  var IDENTITY = {
    learner: { name: "Ahmed K.", sub: "Learner · IELTS 6.5", initial: "A", logoSub: "Your English Journey", avatar: "bg-tertiary-container" },
    teacher: { name: "Nancy Okafor", sub: "Teacher · English", initial: "N", logoSub: "Teacher Portal", avatar: "bg-primary-container" }
  };

  // A page may declare its canonical role with <body data-role="teacher">.
  // Teacher screens: 01,02,12,14-19 (the whole Teacher app). Else learner.
  function pageRole() {
    var b = document.body;
    if (b && b.getAttribute("data-role")) return b.getAttribute("data-role");
    var p = (location.pathname || "").toLowerCase();
    if (/(^|\/)(01-teacher|02-teacher|12-student-detail|14-teacher|15-teacher|16-teacher|17-teacher|18-teacher|19-teacher|24-teacher)/.test(p)) return "teacher";
    return "learner";
  }

  LL.applyIdentity = function () {
    var role = pageRole();
    LL.setRole(role);
    var id = IDENTITY[role] || IDENTITY.learner;
    // Profile chip: marked with [data-ll-profile]
    var chip = document.querySelector("[data-ll-profile]");
    if (chip) {
      var nameEl = chip.querySelector("[data-ll-name]");
      var subEl = chip.querySelector("[data-ll-sub]");
      var avEl = chip.querySelector("[data-ll-avatar]");
      if (nameEl) nameEl.textContent = id.name;
      if (subEl) subEl.textContent = id.sub;
      if (avEl) avEl.textContent = id.initial;
    }
    // Logo subtitle: marked with [data-ll-logosub]
    var logoSub = document.querySelector("[data-ll-logosub]");
    if (logoSub) logoSub.textContent = id.logoSub;
  };

  // ---- C5: role switcher (small control injected at top of sidebar) ----
  LL.injectRoleSwitcher = function () {
    var nav = document.querySelector("nav");
    if (!nav || document.getElementById("ll-role-switch")) return;
    var role = pageRole();
    var wrap = document.createElement("div");
    wrap.id = "ll-role-switch";
    wrap.className = "mx-2 mb-2 flex items-center gap-1 bg-surface-container-low rounded-full p-1 text-label-caps font-label-caps";
    wrap.innerHTML =
      '<span class="px-2 py-1 rounded-full ' + (role === "learner" ? "bg-primary-container text-on-primary-container font-bold" : "text-on-surface-variant") + '">Learner</span>' +
      '<span class="px-2 py-1 rounded-full ' + (role === "teacher" ? "bg-primary-container text-on-primary-container font-bold" : "text-on-surface-variant") + '">Teacher</span>';
    // Clicking switches to the canonical home of that role.
    var spans = wrap.querySelectorAll("span");
    spans[0].style.cursor = "pointer";
    spans[1].style.cursor = "pointer";
    spans[0].onclick = function () { if (role !== "learner") location.href = "03-learner-dashboard.html"; };
    spans[1].onclick = function () { if (role !== "teacher") location.href = "01-teacher-dashboard.html"; };
    // Insert just after the logo block (first child div)
    var logo = nav.querySelector("div");
    if (logo && logo.parentNode === nav) nav.insertBefore(wrap, logo.nextSibling);
    else nav.insertBefore(wrap, nav.firstChild);
  };

  // ---- expose + init ----
  window.LinguaLoop = LL;
  function init() {
    LL.applyVibe();
    LL.applyIdentity();
    LL.injectRoleSwitcher();
  }
  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", init);
  } else { init(); }
})();
