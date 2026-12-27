const $ = (id) => document.getElementById(id);
const FIELDS = ["company", "role", "jobIds", "status", "resume", "source", "contact", "followUp", "notes"];
const PR = self.JobSaverProfile;
let pageUrl = "", pageText = "", pageMeta = null, profile = null, fit = null;

const pad = (n) => String(n).padStart(2, "0");
const isoDay = (d) => d.getFullYear() + "-" + pad(d.getMonth() + 1) + "-" + pad(d.getDate());
const today = () => isoDay(new Date());
const plusDays = (n) => { const d = new Date(); d.setDate(d.getDate() + n); return isoDay(d); };

async function getSaved() { const r = await chrome.storage.local.get("jobs"); return r.jobs || []; }
async function setSaved(jobs) { await chrome.storage.local.set({ jobs }); }

async function renderList() {
  const jobs = await getSaved();
  $("count").textContent = jobs.length;
  const ul = $("list"); ul.textContent = "";
  jobs.slice().reverse().forEach((j) => {
    const li = document.createElement("li");
    const span = document.createElement("span");
    span.textContent = j.company + " — " + j.role;
    const small = document.createElement("small");
    small.textContent = (j.jobIds || "no ID") + " · " + j.status + (j.applied ? " · " + j.applied : "") + "";
    span.appendChild(small);
    const del = document.createElement("button");
    del.className = "danger"; del.textContent = "×"; del.title = "Remove";
    del.addEventListener("click", async () => { const all = await getSaved(); await setSaved(all.filter((x) => x.key !== j.key)); renderList(); });
    li.append(span, del);
    ul.appendChild(li);
  });
}

async function readPage(tabId) {
  await chrome.scripting.executeScript({ target: { tabId }, files: ["extract.js"] });
  const [res] = await chrome.scripting.executeScript({ target: { tabId }, func: () => ({ job: self.JobSaverExtract.job(), desc: self.JobSaverExtract.description() }) });
  const out = res && res.result ? res.result : { job: {}, desc: { text: "" } };
  return { job: out.job, text: out.desc.text, meta: { truncated: out.desc.truncated, source: out.desc.source, max: out.desc.max, chars: out.desc.chars } };
}

async function prefill() {
  $("followUp").value = plusDays(Number(profile.followUpDays) || 7);
  try {
    const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
    if (!tab || !tab.id || !/^https?:/.test(tab.url || "")) { $("msg").textContent = "Open a job posting, then click the extension."; return; }
    const { job, text, meta } = await readPage(tab.id);
    $("company").value = job.company || "";
    $("role").value = job.role || "";
    $("jobIds").value = job.jobIds || "";
    pageUrl = job.url || tab.url;
    pageText = text && text.length > 300 ? text : "";      // saved text == scored text
    pageMeta = meta;
    if (PR.isSetUp(profile) && pageText) {
      fit = self.JobMatch.score({ company: job.company, role: job.role, text: pageText, meta }, profile);
      $("fit").hidden = false;
      self.JobSaverFitView.render($("fit"), fit);
      if (fit.resume) $("resume").value = fit.resume;
      if (fit.eligibility.status === "blocked" || fit.score == null || fit.score < 40) $("status").value = "Planned";
    }
    $("msg").textContent = job.jobIds ? "" : "No job ID found. Add it if the page shows one.";
  } catch (e) {
    $("msg").textContent = "Couldn't read this page. Fill the fields in yourself.";
  }
}

$("save").addEventListener("click", async () => {
  const job = {};
  FIELDS.forEach((f) => { job[f] = $(f).value.trim(); });
  if (!job.company || !job.role) { $("msg").textContent = "Add a company and a role."; return; }
  job.applied = job.status === "Planned" ? "" : today();
  if (job.status === "Planned") job.followUp = job.followUp || "";
  job.key = (job.company + "|" + (job.jobIds || job.role)).toLowerCase();
  const jobs = await getSaved();
  if (jobs.some((x) => x.key === job.key)) { $("msg").textContent = "Already saved."; return; }
  job.synced = false;
  const extra = fit ? (fit.score == null ? "Fit unknown" : "Fit " + fit.score + "/100 (" + fit.fitLabel + ")") + " · " + fit.eligibility.label + " · " + fit.confidence.label : "";
  job.url = pageUrl; job.jd = pageText; job.jdMeta = pageMeta;
  job.fit = fit ? { score: fit.score, verdict: fit.verdict, eligibility: fit.eligibility.status, confidence: fit.confidence.level, resume: fit.resume } : null;
  job.created = new Date().toISOString();
  job.notes = [job.notes, extra].filter(Boolean).join("\n");
  jobs.push(job);
  await setSaved(jobs);
  $("msg").textContent = "Saved to your dashboard.";
  renderList();
});

$("clear").addEventListener("click", async () => {
  const b = $("clear");
  if (b.textContent !== "Sure?") { b.textContent = "Sure?"; setTimeout(() => { b.textContent = "Clear saved"; }, 3000); return; }
  const before=await getSaved();
  if(!before.length){b.textContent="Clear saved";return}
  await chrome.storage.local.set({clearedJobs:before});
  await setSaved([]);
  b.textContent = "Clear saved";
  $("msg").textContent = "Cleared. Restore using Undo clear.";
  $("forgetClear").hidden=$("undoClear").hidden=false;
  renderList();
});

$("scan").addEventListener("click", async () => {
  const msg = $("msg");
  try {
    const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
    if (!tab || !/^https?:/.test(tab.url || "")) { msg.textContent = "Open your “My applications” page first."; return; }
    await chrome.scripting.executeScript({ target: { tabId: tab.id }, files: ["extract.js", "applist.js"] });
    const company = $("company").value.trim();
    const [res] = await chrome.scripting.executeScript({ target: { tabId: tab.id }, func: (c) => self.JobSaverAppList.scan(c), args: [company] });
    const found = (res && res.result) || [];
    if (!found.length) { msg.textContent = "No applications found here. Scroll so they're all on screen, then try again."; return; }
    const r = self.JobSaverAppList.merge(await getSaved(), found, (company || found[0].company) + " applications page");
    try { await self.CTSStore.notePortal(new URL(tab.url).hostname, tab.url, company || found[0].company, found.length); } catch (e) {}
    await setSaved(r.jobs);
    const by = {}; found.forEach((f) => { by[f.status] = (by[f.status] || 0) + 1; });
    msg.textContent = "Found " + found.length + " (" + Object.keys(by).map((k) => by[k] + " " + k).join(", ") + "). Added " + r.added + ", updated " + r.updated.length + ".";
    renderList();
  } catch (e) { msg.textContent = "Couldn't scan this page."; }
});

$("shot").addEventListener("click", async () => {
  try {
    const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
    const dataUrl = await chrome.tabs.captureVisibleTab(tab.windowId, { format: "png" });
    await chrome.storage.session.set({ pendingShot: { dataUrl, url: tab.url, title: tab.title, at: Date.now() } });
    chrome.tabs.create({ url: chrome.runtime.getURL("dashboard.html") + "#capture" });
  } catch (e) { $("msg").textContent = "Couldn't take a screenshot of this tab."; }
});
$("openProfile").addEventListener("click", () => chrome.runtime.openOptionsPage());
$("openDash").addEventListener("click", () => chrome.tabs.create({ url: chrome.runtime.getURL("dashboard.html") }));
$("setupBtn").addEventListener("click", () => chrome.runtime.openOptionsPage());

(async function init() {
  profile = await PR.load();
  const css = document.createElement("style"); css.textContent = self.JobSaverFitView.CSS; document.head.appendChild(css);
  PR.applyTheme(document, profile);
  $("setup").hidden = PR.isSetUp(profile);
  $("who").textContent = PR.isSetUp(profile) ? "Scoring for " + (profile.name || "your profile") + (profile.headline ? " · " + profile.headline : "") : "";
  const dl = $("resumeList");
  String(profile.resumes || "").split("\n").map((l) => l.split(":")[0].trim()).filter(Boolean).forEach((n) => { const o = document.createElement("option"); o.value = n; dl.appendChild(o); });
  prefill();
  renderList();
})();

$("undoClear").onclick=async()=>{
  const {clearedJobs}=await chrome.storage.local.get("clearedJobs");
  if(clearedJobs?.length)await self.CTSStore.restore({jobs:clearedJobs});
  await chrome.storage.local.remove("clearedJobs");$("forgetClear").hidden=$("undoClear").hidden=true;
  $("msg").textContent="Previous jobs restored.";renderList()
};
chrome.storage.local.get("clearedJobs").then(r=>{$("forgetClear").hidden=$("undoClear").hidden=!r.clearedJobs?.length});

$("forgetClear").onclick=async()=>{
 if(!confirm("Permanently remove the cleared list from extension storage?"))return;
 await chrome.storage.local.remove("clearedJobs");$("forgetClear").hidden=$("undoClear").hidden=true;
 $("msg").textContent="Cleared list removed. Downloaded backups are unchanged.";
};
