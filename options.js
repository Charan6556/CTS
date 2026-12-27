const PR = self.JobSaverProfile;
const $ = (id) => document.getElementById(id);
const inputs = [...document.querySelectorAll("[data-k]")];
let profile = null, timer = null;

const css = document.createElement("style"); css.textContent = self.JobSaverFitView.CSS; document.head.appendChild(css);
const refreshSkills=self.skillPicker($("skillPicker"),document.querySelector('[data-k="strongSkills"]'),document.querySelector('[data-k="familiarSkills"]'));

function getPath(o, k) { return k.split(".").reduce((a, p) => (a == null ? a : a[p]), o); }
function setPath(o, k, v) { const ps = k.split("."); let a = o; ps.slice(0, -1).forEach((p) => { a[p] = a[p] || {}; a = a[p]; }); a[ps[ps.length - 1]] = v; }

function fillForm(p) {
  inputs.forEach((el) => {
    const v = getPath(p, el.dataset.k);
    if(el.dataset.k==="clearance")el.value=v==null?"":v?"yes":"no";
    else if (el.type === "checkbox") el.checked = !!v;
    else el.value = v == null ? "" : v;
  });
  refreshSkills();PR.applyTheme(document, p);
  meter();
}
function readForm() {
  const p = PR.withDefaults(profile);
  inputs.forEach((el) => {
    let v = el.type === "checkbox" ? el.checked : el.value;
    if (el.type === "number" || el.dataset.k === "reminderHour") v = v === "" ? "" : Number(v);
    if(el.dataset.k==="clearance")v=v===""?null:v==="yes";
    setPath(p, el.dataset.k, v);
  });
  return p;
}
function meter() {
  const keys = ["name", "degree", "gradDate", "auth", "targetRoles", "strongSkills", "projects", "mustNotClaim", "resumes"];
  const p = readForm();
  const done = keys.filter((k) => String(getPath(p, k) || "").trim()).length;
  const pct = Math.round(100 * done / keys.length);
  $("pct").textContent = pct + "%"; $("fill").style.width = pct + "%";
}
function state(text, ok) { $("saveState").textContent = text; $("saveState").className = "status" + (ok ? " ok" : ""); }

async function saveNow() {
  profile = readForm();
  await PR.save(profile);
  PR.applyTheme(document, profile);
  state("Saved ✓", true);
}
// Theme changes preview instantly with a cross-fade
["theme", "themeMode", "motion", "accent"].forEach((k) => { const el = document.querySelector('[data-k="' + k + '"]'); if (el) el.addEventListener("change", () => { self.CTSThemes.crossfade(document); PR.applyTheme(document, readForm()); }); });
inputs.forEach((el) => el.addEventListener(el.tagName === "SELECT" || el.type === "checkbox" || el.type === "color" ? "change" : "input", () => {
  state("Saving…"); meter(); clearTimeout(timer); timer = setTimeout(saveNow, 500);
}));

// Export / import
$("exportBtn").addEventListener("click", () => {
  const p = readForm();
  const blob = new Blob([JSON.stringify(p, null, 2)], { type: "application/json" });
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = "job-saver-profile-" + (p.name || "me").toLowerCase().replace(/[^a-z0-9]+/g, "-") + ".json";
  a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 2000);
});
$("importBtn").addEventListener("click", () => $("importFile").click());
$("importFile").addEventListener("change", async () => {
  const f = $("importFile").files[0]; if (!f) return;
  try {
    const data = JSON.parse(await f.text());
    if (!data || typeof data !== "object" || !("strongSkills" in data || "name" in data)) throw new Error("bad");
    profile = PR.withDefaults(data);
    fillForm(profile); await PR.save(profile); state("Imported ✓", true);
  } catch (e) { state("That file isn't a CTS profile."); }
  $("importFile").value = "";
});
$("resetBtn").addEventListener("click", async () => {
  const b = $("resetBtn");
  if (b.textContent !== "Click again to clear") { b.textContent = "Click again to clear"; setTimeout(() => { b.textContent = "Clear my profile"; }, 4000); return; }
  profile = PR.withDefaults({}); fillForm(profile); await PR.save(profile); b.textContent = "Clear my profile"; state("Cleared", true);
});

// Test box
$("testBtn").addEventListener("click", () => {
  const p = readForm(), box = $("tResult");
  box.hidden = false;
  if (!PR.isSetUp(p)) { box.textContent = "Add at least one skill first."; return; }
  if ($("tText").value.trim().length < 80) { box.textContent = "Paste the full job description."; return; }
  const r = self.JobMatch.score({ company: $("tCompany").value, role: $("tRole").value, text: $("tText").value.slice(0, self.JobMatch.MAX_TEXT), meta: { source: "pasted" } }, p);
  self.JobSaverFitView.render(box, r, { open: true });
});

// Highlight the section you're reading
const links = [...document.querySelectorAll("nav a")];
const io = new IntersectionObserver((es) => es.forEach((e) => {
  if (e.isIntersecting) links.forEach((a) => a.classList.toggle("on", a.getAttribute("href") === "#" + e.target.id));
}), { rootMargin: "-20% 0px -70% 0px" });
document.querySelectorAll("main section").forEach((s) => io.observe(s));

(async () => {
  profile = await PR.load();
  fillForm(profile);
  state(PR.isSetUp(profile) ? "Saved ✓" : "Not set up yet", PR.isSetUp(profile));
})();

// ---------- Backup / restore ----------
async function showBackupState() {
  const r = await (self.CTSWeb || chrome).storage.local.get("backupState"); const b = r.backupState;
  $("backupState").textContent = b && b.at ? "Last backup " + new Date(b.at).toLocaleString() + " (" + (b.jobs || 0) + " jobs)" : "No backup yet";
}
$("backupNow").addEventListener("click", async () => {
  const res = await (self.CTSWeb || chrome).runtime.sendMessage({ type: "cts-backup-now" });
  $("backupState").textContent = res && res.saved ? "Saved to Downloads › " + res.saved[0] : res && res.skipped === "empty" ? "Nothing to back up yet." : "Backup failed — check Chrome's download settings.";
  setTimeout(showBackupState, 1500);
});
$("remindNow").addEventListener("click", async () => { await (self.CTSWeb || chrome).runtime.sendMessage({ type: "cts-remind-now" }); $("backupState").textContent = "Reminder sent (only shows if something needs attention)."; });
const doRestore = () => $("restoreFile").click();
$("restoreBtn").addEventListener("click", doRestore);
$("welcomeRestore").addEventListener("click", doRestore);
$("welcomeSkip").addEventListener("click", () => { $("welcome").hidden = true; });
$("restoreFile").addEventListener("change", async () => {
  const f = $("restoreFile").files[0]; if (!f) return;
  try {
    const res = await self.CTSStore.restore(JSON.parse(await f.text()));
    profile = await PR.load(); fillForm(profile);
    state("Restored ✓", true);
    $("backupState").textContent = "Restored " + res.added + " job(s), " + res.people + " contact(s)" + (res.profile ? ", and your profile." : ".");
    $("welcome").hidden = true;
  } catch (e) { state("That file isn't a CTS / Job Saver backup."); }
  $("restoreFile").value = "";
});
if (location.hash === "#welcome") $("welcome").hidden = false;
showBackupState();
