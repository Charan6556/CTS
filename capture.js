// Runs on job sites.
// 1) Shows a fit badge on job postings (scored against your profile).
// 2) Remembers the posting you're viewing.
// 3) Saves the job automatically when an "application submitted" screen appears.
// 4) Imports every application from "My applications" pages.
(function () {
  const SUBMITTED = /(your application (was|has been|is) (sent|submitted|received|complete)|application (submitted|received|sent|complete)|thank(s| you) for (applying|your application|submitting)|you have successfully (applied|submitted)|successfully (applied|submitted)|we('ve| have) (received|got) your application|you('ve| have) applied)/i;
  const host = location.hostname;
  const X = self.JobSaverExtract, M = self.JobMatch, V = self.JobSaverFitView, PR = self.JobSaverProfile;
  let profile = null;

  const pad = (n) => String(n).padStart(2, "0");
  const isoDay = (d) => d.getFullYear() + "-" + pad(d.getMonth() + 1) + "-" + pad(d.getDate());
  const today = () => isoDay(new Date());
  const plusDays = (n) => { const d = new Date(); d.setDate(d.getDate() + n); return isoDay(d); };
  const accent = () => PR.accentPair(profile && profile.accent).light;

  function looksLikePosting(j) {
    return j.role && j.role.length < 160 && (j.jobIds || /job|career|position|requisition|opening/i.test(location.href));
  }

  function toast(msg) {
    const t = document.createElement("div");
    t.textContent = msg;
    t.style.cssText = "position:fixed;right:16px;bottom:16px;z-index:2147483647;background:#0b0b0b;color:#fff;border-left:3px solid " + accent() + ";padding:10px 14px;border-radius:2px;font:13px system-ui,sans-serif;box-shadow:0 4px 14px rgba(0,0,0,.25)";
    document.body.appendChild(t);
    setTimeout(() => t.remove(), 4000);
  }

  function fitFor(j, text, meta) {
    if (!profile || !PR.isSetUp(profile)) return null;
    try { return M.score({ company: j.company, role: j.role, text, meta }, profile); } catch (e) { return null; }
  }
  const summary = (r) => r ? { score: r.score, verdict: r.verdict, eligibility: r.eligibility ? r.eligibility.status : "", confidence: r.confidence ? r.confidence.level : "", resume: r.resume || "" } : null;
  function fitNote(r) { return r ? (r.score == null ? "Fit unknown" : "Fit " + r.score + "/100 (" + (r.fitLabel || r.verdict) + ")") + (r.eligibility ? " · " + (r.eligibility.label || r.eligibility) : "") : ""; }

  // ---------- On-page fit badge (Shadow DOM so the site's CSS can't break it) ----------
  let host$ = null, shadow = null, lastKey = "", current = null;
  function ensureBadge() {
    if (host$) return;
    host$ = document.createElement("div");
    host$.id = "job-saver-badge";
    host$.style.cssText = "position:fixed;left:16px;bottom:16px;z-index:2147483646";
    shadow = host$.attachShadow({ mode: "open" });
    const a = PR.accentPair(profile.accent);
    shadow.innerHTML = `<style>
:host{all:initial}
${self.CTSThemes.cssFor(profile.theme || "tapeout", profile.themeMode || "auto", profile, ".wrap")}
.wrap{font:13px/1.45 var(--ui);color:var(--ink)}
.pill{display:flex;align-items:center;gap:8px;background:var(--bg);color:var(--ink);border:1px solid var(--line);border-left:3px solid var(--accent);border-radius:2px;padding:6px 10px;cursor:pointer;box-shadow:0 4px 16px rgba(0,0,0,.18);font:inherit}
.pill .n{font-family:"Bodoni Moda","Bodoni 72",Didot,Georgia,serif;font-size:20px;line-height:1}
.pill .v{font-size:10px;text-transform:uppercase;letter-spacing:.12em;font-weight:700}
.pill .e{font-size:10px;font-weight:600;padding:0 6px;border:1px solid currentColor}
.pill .e.eligible{color:var(--good)}.pill .e.review{color:var(--warn)}.pill .e.blocked{color:#fff;background:var(--bad);border-color:var(--bad)}
.panel{width:330px;max-height:70vh;overflow:auto;background:var(--bg);border:1px solid var(--line);border-top:3px solid var(--accent);border-radius:2px;padding:12px 14px;margin-bottom:8px;box-shadow:0 8px 28px rgba(0,0,0,.22)}
.top{display:flex;justify-content:space-between;gap:8px;align-items:flex-start;margin-bottom:6px}
.t{font-weight:700;font-size:12px}.s{color:var(--muted);font-size:11px}
.x{background:none;border:none;color:var(--muted);cursor:pointer;font-size:16px;line-height:1}
.bar{display:flex;gap:6px;margin-top:10px}
.btn{font:inherit;font-size:12px;font-weight:600;border-radius:2px;padding:6px 10px;cursor:pointer;border:1px solid var(--ink);background:var(--ink);color:var(--bg)}
.btn:hover{background:var(--accent);border-color:var(--accent);color:#fff}
.ghost{background:transparent;color:var(--ink);border-color:var(--line)}
.msg{font-size:11px;color:var(--accent);margin-top:6px;min-height:14px}
${V.CSS}</style>
<div class="wrap"><div class="panel" hidden></div><button class="pill" type="button"></button></div>`;
    shadow.querySelector(".pill").addEventListener("click", () => { const p = shadow.querySelector(".panel"); p.hidden = !p.hidden; });
    document.documentElement.appendChild(host$);
  }
  function showBadge(j, r) {
    ensureBadge();
    current = { j, r };
    const pill = shadow.querySelector(".pill");
    pill.textContent = "";
    const n = document.createElement("span"); n.className = "n"; n.textContent = r.score == null ? "?" : r.score;
    const v = document.createElement("span"); v.className = "v"; v.textContent = r.fitLabel;
    v.style.color = /strong|good/i.test(r.fitLabel) ? "var(--accent)" : "var(--muted)";
    const e = document.createElement("span"); e.className = "e " + r.eligibility.status; e.textContent = r.eligibility.label;
    pill.append(n, v, e); pill.title = "CTS — " + r.fitLabel + " · " + r.eligibility.label + " · " + r.confidence.label + " (click for details)";
    const panel = shadow.querySelector(".panel");
    panel.textContent = "";
    const top = document.createElement("div"); top.className = "top";
    const tt = document.createElement("div");
    const t1 = document.createElement("div"); t1.className = "t"; t1.textContent = j.company + " — " + j.role;
    const t2 = document.createElement("div"); t2.className = "s"; t2.textContent = (j.jobIds || "no job ID") + " · scored for " + (profile.name || "you");
    tt.append(t1, t2);
    const x = document.createElement("button"); x.className = "x"; x.textContent = "×"; x.title = "Close";
    x.addEventListener("click", () => { panel.hidden = true; });
    top.append(tt, x); panel.appendChild(top);
    const body = document.createElement("div"); panel.appendChild(body);
    V.render(body, r);
    const bar = document.createElement("div"); bar.className = "bar";
    const save = document.createElement("button"); save.className = "btn"; save.textContent = "Save as Planned";
    const msg = document.createElement("div"); msg.className = "msg";
    save.addEventListener("click", async () => { const ok = await addJob(j, r, "Planned", ""); msg.textContent = ok ? "Saved to your dashboard as Planned." : "Already saved."; });
    bar.append(save); panel.append(bar, msg);
    host$.style.display = "";
  }
  function hideBadge() { if (host$) host$.style.display = "none"; current = null; }

  async function addJob(j, r, status, note) {
    const job = {
      company: j.company, role: j.role, jobIds: j.jobIds || "", status,
      source: "Cold", contact: "", resume: r ? r.resume : "",
      applied: status === "Planned" ? "" : today(),
      followUp: status === "Planned" ? "" : plusDays(Number(profile && profile.followUpDays) || 7),
      notes: [note, fitNote(r)].filter(Boolean).join("\n"), synced: false,
      url: j.url || location.href, jd: j.jd || "",
      jdMeta: j.jdMeta || null, fit: r && r.eligibility && r.eligibility.flags ? summary(r) : r, created: new Date().toISOString()
    };
    job.key = (job.company + "|" + (job.jobIds || job.role)).toLowerCase();
    const s = await chrome.storage.local.get("jobs");
    const jobs = s.jobs || [];
    const i = jobs.findIndex((x) => x.key === job.key || self.JobSaverAppList.sameJob(x, job));
    if (i >= 0) {
      // Planned → Applied upgrade when you actually submit
      if (jobs[i].status === "Planned" && status === "Applied") {
        jobs[i] = Object.assign({}, jobs[i], { status, history:[...(jobs[i].history||[]),{from:"Planned",to:status,at:new Date().toISOString()}], applied: job.applied, followUp: job.followUp, synced: false, notes: (jobs[i].notes ? jobs[i].notes + "\n" : "") + note, jd: jobs[i].jd || job.jd, jdMeta: jobs[i].jdMeta || job.jdMeta, url: jobs[i].url || job.url });
        await chrome.storage.local.set({ jobs }); return true;
      }
      if (!jobs[i].jd && job.jd) { jobs[i] = Object.assign({}, jobs[i], { jd: job.jd, jdMeta: job.jdMeta, url: jobs[i].url || job.url, fit: jobs[i].fit || job.fit });
        await chrome.storage.local.set({ jobs }); return true;
      }
      return false;
    }
    jobs.push(job);
    await chrome.storage.local.set({ jobs });
    return true;
  }

  // ---------- Remember the posting, score it ----------
  async function remember() {
    const j = X.job();
    if (!looksLikePosting(j)) { hideBadge(); return; }
    const d = X.description(), text = d.text;
    const meta = { truncated: d.truncated, source: d.source, max: d.max, chars: d.chars };
    const key = j.url + "|" + j.role + "|" + Math.round(text.length / 500);
    if (key === lastKey) return;
    lastKey = key;
    const r = text.length > 300 ? fitFor(j, text, meta) : null;
    if (text.length > 300) { j.jd = text; j.jdMeta = meta; }          // saved text == scored text
    const s = await chrome.storage.local.get("lastSeen");
    const lastSeen = s.lastSeen || {};
    lastSeen[host] = Object.assign({}, j, { at: Date.now(), fit: summary(r) });
    await chrome.storage.local.set({ lastSeen });
    if (r && profile.showBadge !== false) showBadge(j, r); else hideBadge();
  }

  let savedForThisPage = false;
  async function saveSubmitted() {
    if (savedForThisPage) return;
    savedForThisPage = true;
    hideBadge();
    let j = X.job(), fit = null;
    if (!looksLikePosting(j) || !j.jobIds) {
      const s = await chrome.storage.local.get("lastSeen");
      const seen = (s.lastSeen || {})[host];
      if (seen && Date.now() - seen.at < 3 * 60 * 60 * 1000) { j = seen; fit = seen.fit; }
    }
    if (!j.role) { savedForThisPage = false; return; }
    const ok = await addJob(j, fit, "Applied", "Auto-saved on submit");
    if (ok) toast("CTS: saved " + j.company + " — " + j.role);
  }

  // ---------- Import "My applications" pages (any company) ----------
  // Rescans whenever the page changes (tab switch, scrolling, slow loading).
  // New applications are added; existing ones move forward (e.g. Applied → Rejected).
  const L = self.JobSaverAppList;
  let lastSig = "";
  async function importListPage() {
    const found = L.scan("");
    if (!found.length) return;
    self.CTSStore.notePortal(host, location.href, found[0].company, found.length).catch(() => {});
    const sig = found.map((f) => f.company + f.role + f.jobIds + f.status).join("|");
    if (sig === lastSig) return;
    lastSig = sig;
    const s = await chrome.storage.local.get("jobs");
    const res = L.merge(s.jobs || [], found, found[0].company + " applications page");
    if (!res.added && !res.updated.length) return;
    await chrome.storage.local.set({ jobs: res.jobs });
    const parts = [];
    if (res.added) parts.push("imported " + res.added);
    if (res.updated.length) parts.push("updated " + res.updated.length + " (" + res.updated.slice(0, 2).map((u) => u.split(" → ")[1]).join(", ") + (res.updated.length > 2 ? "…" : "") + ")");
    toast("CTS: " + parts.join(", ") + " from this page");
  }

  // Keyboard shortcut (Alt+Shift+S): save this posting as Planned, with its description and fit
  chrome.runtime.onMessage.addListener((msg, sender, reply) => {
    if (!msg || msg.type !== "cts-save-planned") return;
    (async () => {
      const j = X.job();
      if (!j.role) { toast("CTS: couldn't find a job on this page"); return reply({ handled: true, ok: false }); }
      const d = X.description(), meta = { truncated: d.truncated, source: d.source, max: d.max, chars: d.chars };
      if (d.text.length > 300) { j.jd = d.text; j.jdMeta = meta; }
      const r = d.text.length > 300 ? fitFor(j, d.text, meta) : null;
      const ok = await addJob(j, r, "Planned", "Saved with Alt+Shift+S");
      toast(ok ? "CTS: saved " + j.company + " — " + j.role + (r && r.score != null ? " · fit " + r.score : "") : "CTS: already saved — " + j.company);
      reply({ handled: true, ok });
    })();
    return true;
  });

  let timer = null;
  function check() {
    clearTimeout(timer);
    timer = setTimeout(() => {
      if (L.isListPage()) { hideBadge(); importListPage(); return; }
      // Confirmation popups are usually added at the END of the page (dialogs, toasts),
      // so check open dialogs and the end of the page, not just the first 30,000 characters.
      const all = document.body ? document.body.innerText : "";
      const dialogs = [...document.querySelectorAll('[role="dialog"], [role="alertdialog"], [aria-modal="true"], [role="alert"], [role="status"]')]
        .map((el) => el.innerText || "").join(" \n ");
      const visible = dialogs + " \n " + all.slice(0, 30000) + " \n " + all.slice(-15000);
      if (SUBMITTED.test(visible)) saveSubmitted();
      else { savedForThisPage = false; remember(); }
    }, 900);
  }

  PR.load().then((p) => {
    profile = p;
    check();
    new MutationObserver((muts) => { if (host$ && muts.every((m) => host$.contains(m.target) || m.target === host$)) return; check(); })
      .observe(document.documentElement, { childList: true, subtree: true });
  });
  chrome.storage.onChanged.addListener((c) => { if (c.profile) { profile = PR.withDefaults(c.profile.newValue); lastKey = ""; if (host$) { host$.remove(); host$ = null; } check(); } });
})();
