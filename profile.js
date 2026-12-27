// The user's profile: stored only in this browser ((self.CTSWeb || chrome).storage.local, key "profile").
(function (root) {
  const DEFAULT = {
    jobSaverProfile: 1,
    name: "", email: "", headline: "",
    degree: "", field: "", school: "", gradDate: "", years: "",
    auth: "", clearance: null,
    jobTypes: { fulltime: false, intern: false },
    location: "", relocate: false,
    targetRoles: "", avoidWords: "",
    targetCompanies: "",
    strongSkills: "", familiarSkills: "", projects: "", mustNotClaim: "", resumes: "", resumeTexts: "",
    followUpDays: 7, showBadge: true, accent: "#7a1f2b",
    theme: "tapeout", themeMode: "auto", motion: "full",
    reminders: true, reminderHour: 9, autoBackup: true
  };

  function withDefaults(p) {
    const out = Object.assign({}, DEFAULT, p || {});
    out.jobTypes = Object.assign({}, DEFAULT.jobTypes, (p && p.jobTypes) || {});
    return out;
  }
  async function load() { const r = await (self.CTSWeb || chrome).storage.local.get("profile"); return withDefaults(r.profile); }
  async function save(p) { await (self.CTSWeb || chrome).storage.local.set({ profile: withDefaults(p) }); }
  function isSetUp(p) { return !!(p && (String(p.strongSkills || "").trim() || String(p.familiarSkills || "").trim())); }

  // Lighter version of the accent for dark mode
  function lighten(hex, amt) {
    const m = /^#?([0-9a-f]{6})$/i.exec(hex || ""); if (!m) return hex;
    const n = parseInt(m[1], 16), c = [n >> 16, (n >> 8) & 255, n & 255].map((v) => Math.round(v + (255 - v) * amt));
    return "#" + c.map((v) => v.toString(16).padStart(2, "0")).join("");
  }
  function accentPair(accent) {
    const a = /^#[0-9a-f]{6}$/i.test(accent || "") ? accent : DEFAULT.accent;
    return { light: a, dark: a.toLowerCase() === "#7a1f2b" ? "#c64a5d" : lighten(a, 0.35) };
  }
  // Pages call applyTheme(document, profile). Uses the CTS theme system when loaded.
  function applyTheme(doc, p) {
    if (root.CTSThemes) return root.CTSThemes.applyTheme(doc, typeof p === "object" && p ? p : { theme: "custom", accent: p });
    const a = accentPair(typeof p === "object" && p ? p.accent : p);
    let s = doc.getElementById("js-accent");
    if (!s) { s = doc.createElement("style"); s.id = "js-accent"; doc.head.appendChild(s); }
    s.textContent = ":root{--accent:" + a.light + "}@media (prefers-color-scheme: dark){:root{--accent:" + a.dark + "}}";
  }
  // First name for headings ("Alex's jobs"); the extension itself is always called CTS.
  const firstName = (p) => String((p && p.name) || "").trim().split(/\s+/)[0] || "";

  root.JobSaverProfile = { DEFAULT, withDefaults, load, save, isSetUp, accentPair, applyTheme, firstName };
})(typeof self !== "undefined" ? self : globalThis);
