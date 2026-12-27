// CTS background: badge, upgrades on update, daily auto-backup, morning reminders, keyboard shortcuts.
importScripts("themes.js","roles.js","profile.js", "store.js", "match.js");
const PR = self.JobSaverProfile, ST = self.CTSStore;
const DASH = () => chrome.runtime.getURL("dashboard.html");

function iso(d) { return d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0") + "-" + String(d.getDate()).padStart(2, "0"); }
const today = () => iso(new Date());
const plusDays = (n) => { const d = new Date(); d.setDate(d.getDate() + n); return iso(d); };
const open = (j) => !["Rejected", "Offer"].includes(j.status);

// ---------- Badge: follow-ups due ----------
async function updateBadge() {
  const r = await chrome.storage.local.get(["jobs", "profile"]);
  const due = (r.jobs || []).filter((j) => j.followUp && j.followUp <= today() && open(j) && j.status !== "Planned").length;
  chrome.action.setBadgeText({ text: due ? String(due) : "" });
  chrome.action.setBadgeBackgroundColor({ color: self.CTSThemes.resolve(r.profile?.theme || "tapeout",r.profile).light.accent });
  chrome.action.setTitle({ title: due ? "CTS — " + due + " follow-up(s) due" : "CTS" });
}

// ---------- What needs attention today ----------
async function attention() {
  const r = await chrome.storage.local.get(["jobs", "contacts"]);
  const jobs = r.jobs || [], contacts = r.contacts || [];
  const name = (id) => (contacts.find((c) => c.id === id) || {}).name || "your contact";
  const due = jobs.filter((j) => j.followUp && j.followUp <= today() && open(j) && j.status !== "Planned");
  const asks = jobs.filter((j) => j.referral && j.referral.status === "Asked" && j.referral.date && (Date.now() - new Date(j.referral.date + "T12:00:00")) / 864e5 >= 7);
  const tomorrow = plusDays(1);
  const iv = [];
  jobs.forEach((j) => (j.interviews || []).forEach((x) => { const d = String(x.date || "").slice(0, 10); if (d === today() || d === tomorrow) iv.push({ j, x, when: d === today() ? "today" : "tomorrow" }); }));
  return { due, asks, iv, name };
}

// ---------- Morning reminder (once a day, after your chosen hour) ----------
async function maybeRemind(force) {
  const r = await chrome.storage.local.get(["profile", "reminderState"]);
  const p = PR.withDefaults(r.profile);
  const st = r.reminderState || {};
  if (!force && (!p.reminders || new Date().getHours() < Number(p.reminderHour || 9) || st.day === today())) return;
  const a = await attention();
  await chrome.storage.local.set({ reminderState: { day: today() } });
  const lines = [];
  if (a.iv.length) lines.push(a.iv.map((x) => x.j.company + " " + (x.x.stage || "interview") + " " + x.when).join(" · "));
  if (a.due.length) lines.push(a.due.length + " follow-up(s) due: " + a.due.slice(0, 3).map((j) => j.company).join(", ") + (a.due.length > 3 ? "…" : ""));
  if (a.asks.length) lines.push(a.asks.length + " referral ask(s) waiting 7+ days: " + a.asks.slice(0, 2).map((j) => a.name(j.referral.contactId) + " (" + j.company + ")").join(", "));
  if (!lines.length) return;
  chrome.notifications.create("cts-daily-" + today(), {
    type: "basic", iconUrl: "icons/128.png", title: "CTS — today",
    message: lines.join("\n"), priority: 1, requireInteraction: false
  });
}
chrome.notifications.onClicked.addListener((id) => { chrome.tabs.create({ url: DASH() + (id.startsWith("cts-daily") ? "#due" : "") }); chrome.notifications.clear(id); });

// ---------- Auto-backup to Downloads/CTS6-preview-backups (only when something changed) ----------
async function maybeBackup(force) {
  const r = await chrome.storage.local.get(["profile", "backupState"]);
  const p = PR.withDefaults(r.profile);
  if (!force && !p.autoBackup) return { skipped: "off" };
  const st = r.backupState || {};
  if (!force && st.day === today()) return { skipped: "today" };
  const snap = await ST.snapshot();
  if (!snap.jobs.length && !(snap.profile && snap.profile.name)) return { skipped: "empty" };
  const hash = ST.hashOf(snap);
  if (!force && hash === st.hash) { await chrome.storage.local.set({ backupState: Object.assign({}, st, { day: today() }) }); return { skipped: "unchanged" }; }
  const json = JSON.stringify(snap);
  const url = "data:application/json;base64," + btoa(unescape(encodeURIComponent(json)));
  const files = ["CTS6-preview-backups/cts-backup-latest.json"];
  if (!st.weekly || (Date.now() - new Date(st.weekly)) / 864e5 >= 7) files.push("CTS6-preview-backups/cts-backup-" + today() + ".json");
  for (const filename of files) await chrome.downloads.download({ url, filename, conflictAction: "overwrite", saveAs: false });
  await chrome.storage.local.set({ backupState: { day: today(), hash, at: new Date().toISOString(), weekly: files.length > 1 ? new Date().toISOString() : st.weekly, jobs: snap.jobs.length } });
  return { saved: files };
}

// ---------- Keyboard shortcut: save the job you're viewing ----------
async function saveActiveJob() {
  const [tab] = await chrome.tabs.query({ active: true, lastFocusedWindow: true });
  if (!tab) return;
  // On supported job sites the CTS page script saves it (no extra permission needed); elsewhere read the page directly.
  try { const r = await chrome.tabs.sendMessage(tab.id, { type: "cts-save-planned" }); if (r && r.handled) return; } catch (e) {}
  try { await saveFrom(tab); } catch (e) { chrome.notifications.create({ type: "basic", iconUrl: "icons/128.png", title: "CTS", message: "Couldn't read this page. Open the CTS popup and save from there." }); }
}
async function saveFrom(tab) {
  await chrome.scripting.executeScript({ target: { tabId: tab.id }, files: ["extract.js"] });
  const [res] = await chrome.scripting.executeScript({ target: { tabId: tab.id }, func: () => ({ job: self.JobSaverExtract.job(), d: self.JobSaverExtract.description() }) });
  const { job, d } = (res && res.result) || {};
  if (!job || !job.role) return toastIn(tab.id, "CTS: couldn't find a job on this page");
  const r0 = await chrome.storage.local.get(["jobs", "profile"]);
  const p = PR.withDefaults(r0.profile), jobs = r0.jobs || [];
  const text = d && d.text && d.text.length > 300 ? d.text : "";
  const meta = d ? { truncated: d.truncated, source: d.source, max: d.max, chars: d.chars } : {};
  let fit = null;
  if (text && PR.isSetUp(p)) { try { fit = self.JobMatch.score({ company: job.company, role: job.role, text, meta }, p); } catch (e) {} }
  const j = { company: job.company, role: job.role, jobIds: job.jobIds || "", status: "Planned", source: "Cold", contact: "", resume: fit ? fit.resume : "", applied: "", followUp: "", url: job.url,
    notes: fit ? (fit.score == null ? "Fit unknown" : "Fit " + fit.score + "/100 (" + fit.fitLabel + ")") + " · " + fit.eligibility.label : "", jd: text, jdMeta: text ? meta : null, interviews: [], created: new Date().toISOString() };
  j.key = ST.keyOf(j);
  if (jobs.some((x) => x.key === j.key)) return toastIn(tab.id, "CTS: already saved — " + j.company);
  jobs.push(j);
  await chrome.storage.local.set({ jobs });
  toastIn(tab.id, "CTS: saved " + j.company + " — " + j.role + (fit && fit.score != null ? " · fit " + fit.score : ""));
}
function toastIn(tabId, msg) {
  chrome.scripting.executeScript({ target: { tabId }, args: [msg], func: (m) => {
    const t = document.createElement("div"); t.textContent = m;
    t.style.cssText = "position:fixed;right:16px;bottom:16px;z-index:2147483647;background:#0b0b0b;color:#fff;border-left:3px solid #7a1f2b;padding:10px 14px;border-radius:2px;font:13px system-ui,sans-serif;box-shadow:0 4px 14px rgba(0,0,0,.25)";
    document.body.appendChild(t); setTimeout(() => t.remove(), 3500);
  } }).catch(() => {});
}
chrome.commands.onCommand.addListener((cmd) => {
  if (cmd === "save-job") saveActiveJob();
  if (cmd === "open-dashboard") chrome.tabs.create({ url: DASH() });
});

// ---------- Messages from pages ----------
chrome.runtime.onMessage.addListener((msg, sender, reply) => {
  if (msg && msg.type === "cts-backup-now") { maybeBackup(true).then(reply, (e) => reply({ error: String(e) })); return true; }
  if (msg && msg.type === "cts-remind-now") { maybeRemind(true).then(() => reply({ ok: true })); return true; }
  if (msg && msg.type === "cts-attention") { attention().then((a) => reply({ due: a.due.length, asks: a.asks.length, iv: a.iv.length })); return true; }
});

// ---------- Lifecycle ----------
chrome.alarms.onAlarm.addListener((a) => { if (a.name === "cts-tick") { updateBadge(); maybeRemind(false); maybeBackup(false); } });
chrome.storage.onChanged.addListener((c) => { if (c.jobs || c.profile) updateBadge(); });
chrome.runtime.onStartup.addListener(() => { updateBadge(); maybeRemind(false); });
chrome.runtime.onInstalled.addListener(async (d) => {
  await ST.migrate();                                   // upgrade saved data to the current format
  chrome.alarms.create("cts-tick", { periodInMinutes: 30, delayInMinutes: 1 });
  updateBadge();
  if (d.reason === "install") {
    const r = await chrome.storage.local.get(["profile", "jobs"]);
    if (!PR.isSetUp(r.profile)) chrome.tabs.create({ url: chrome.runtime.getURL("options.html") + (r.jobs && r.jobs.length ? "" : "#welcome") });
  }
});
