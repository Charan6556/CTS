// CTS dashboard — your whole pipeline inside the extension.
// Data lives in (self.CTSWeb || chrome).storage.local ("jobs"). Every job with a saved job description
// is run through the match algorithm (match.js), so each role shows its own fit score.
(function () {
  "use strict";
  const PR = self.JobSaverProfile, M = self.JobMatch, V = self.JobSaverFitView;
  const STATUSES = ["Planned", "Reached out", "Applied", "Referred", "Waiting", "Interviewing", "Offer", "Rejected"];
  const SOURCES = ["Cold", "Referral", "Networking", "Recruiter", "Career fair"];
  const STRIPE = { "Planned": "var(--line)", "Reached out": "var(--muted)", "Applied": "var(--ink)", "Referred": "var(--accent)", "Waiting": "var(--muted)", "Interviewing": "var(--accent)", "Offer": "var(--good)", "Rejected": "var(--line)" };
  const EDIT = ["company", "role", "jobIds", "status", "source", "contact", "resume", "applied", "followUp", "url", "notes"];
  const REDUCED = matchMedia("(prefers-reduced-motion: reduce)").matches;
  { const st = document.createElement("style"); st.textContent = self.JobSaverFitView.CSS; document.head.appendChild(st); }

  let contacts = [], portals = {};
  const extraTabs = {}, drawerExtras = [], insightExtras = [], renderHooks = [];
  const compareKeys = new Set();
  let lens = "all", compact = false;
  let jobs = [], profile = null, fits = new Map(), tab = document.getElementById("toggleNav") ? "home" : "pipeline", filter = "All", sort = "fit", query = "", openKey = null, labResult = null, labInput = null;

  // ---------- small helpers ----------
  const $ = (id) => document.getElementById(id);
  function h(tag, attrs, ...kids) {
    const e = document.createElement(tag);
    if (attrs) for (const k in attrs) {
      const v = attrs[k];
      if (v == null || v === false) continue;
      if (k === "class") e.className = v;
      else if (k === "style" && typeof v === "object") Object.assign(e.style, v);
      else if (k.startsWith("on")) e.addEventListener(k.slice(2), v);
      else if (k === "text") e.textContent = v;
      else e.setAttribute(k, v === true ? "" : v);
    }
    kids.flat().forEach((c) => { if (c == null || c === false) return; e.appendChild(typeof c === "string" || typeof c === "number" ? document.createTextNode(String(c)) : c); });
    return e;
  }
  const svgNS = "http://www.w3.org/2000/svg";
  function s(tag, attrs) { const e = document.createElementNS(svgNS, tag); for (const k in attrs) e.setAttribute(k, attrs[k]); return e; }
  const pad = (n) => String(n).padStart(2, "0");
  const iso = (d) => d.getFullYear() + "-" + pad(d.getMonth() + 1) + "-" + pad(d.getDate());
  const today = () => iso(new Date());
  const plusDays = (n) => { const d = new Date(); d.setDate(d.getDate() + n); return iso(d); };
  const fmt = (d) => { if (!d) return "—"; const p = d.split("-"); return p.length === 3 ? ["Jan","Feb","Mar","Apr","May","Jun","Jul","Aug","Sep","Oct","Nov","Dec"][+p[1] - 1] + " " + (+p[2]) : d; };
  const daysSince = (d) => d ? Math.floor((Date.now() - new Date(d + "T12:00:00").getTime()) / 86400000) : null;
  const isOpen = (j) => j.status !== "Rejected" && j.status !== "Offer";
  const isDue = (j) => isOpen(j) && j.status !== "Planned" && j.followUp && j.followUp <= today();
  const replied = (j) => j.reply === "yes" || j.status === "Interviewing" || j.status === "Offer";
  const keyOf = (j) => (String(j.company || "") + "|" + String(j.jobIds || j.role || "")).toLowerCase();
  const pct = (a, b) => (b ? Math.round((100 * a) / b) : 0);
  const after = (fn) => (REDUCED ? fn() : requestAnimationFrame(() => requestAnimationFrame(fn)));

  function toast(msg) { const t = $("toast"); t.textContent = msg; t.classList.add("show"); clearTimeout(t._h); t._h = setTimeout(() => t.classList.remove("show"), 2600); }
  function countUp(el, to, suffix) {
    suffix = suffix || "";
    if (REDUCED || !isFinite(to)) { el.textContent = (isFinite(to) ? to : "—") + suffix; return; }
    const start = performance.now(), dur = 900;
    (function step(t) { const p = Math.min(1, (t - start) / dur), e = 1 - Math.pow(1 - p, 3); el.textContent = Math.round(to * e) + suffix; if (p < 1) requestAnimationFrame(step); })(start);
  }

  // ---------- data ----------
  async function load() {
    const r = await (self.CTSWeb || chrome).storage.local.get(["jobs", "profile", "contacts", "portals"]);
    const m = self.CTSStore.migrateData(r);
    jobs = m.jobs; contacts = m.contacts; portals = m.portals;
    profile = PR.withDefaults(m.profile || r.profile);
  }
  async function persist(msg) { await (self.CTSWeb || chrome).storage.local.set({ jobs, contacts }); if (msg) toast(msg); }
  function scoreAll() {
    fits = new Map();
    if (!PR.isSetUp(profile)) return;
    jobs.forEach((j) => { if (j.jd && j.jd.length > 200) { try { fits.set(j.key, M.score({ company: j.company, role: j.role, text: j.jd, meta: j.jdMeta || {} }, profile)); } catch (e) {} } });
  }
  const fitOf = (j) => fits.get(j.key) || null;
  let lastChange=null;
  function remember(before,after){
    lastChange={before,after};$("undo61").disabled=false;
  }
  function undo(){
    if(!lastChange)return;
    const {before,after}=lastChange;
    const live=new Map(jobs.map(j=>[j.key,j]));
    if(before.some(({job})=>JSON.stringify(live.get(job.key))!==JSON.stringify(after.get(job.key)))){toast("Record changed since this action. Undo skipped.");return}
    for(const {job,index} of before){
      const i=jobs.findIndex(x=>x.key===job.key);
      if(i<0)jobs.splice(Math.min(index,jobs.length),0,job);else jobs[i]=job;
    }
    lastChange=null;$("undo61").disabled=true;scoreAll();persist("Change undone")
  }
  $("undo61").addEventListener("click",undo);
  function batch(list,status){
    const ids=new Set(list.map(j=>j.key)),before=[],after=new Map(),stamp=new Date().toISOString();
    jobs=jobs.flatMap((j,index)=>{
      if(!ids.has(j.key)||status===j.status)return [j];
      before.push({job:j,index});
      if(!status){fits.delete(j.key);compareKeys.delete(j.key);return []}
      const next={...j,status,synced:false,updated:stamp,history:[...(j.history||[]),{from:j.status,to:status,at:stamp}]};
      if(["Applied","Waiting","Referred","Interviewing","Offer"].includes(status)&&!j.applied)next.applied=today();
      if(["Applied","Waiting","Referred"].includes(status)&&!j.followUp)next.followUp=plusDays(Number(profile.followUpDays)||7);
      after.set(j.key,next);return [next]
    });
    if(before.length){remember(before,after);persist(before.length+(status?" updated":" deleted")+" · Undo in More")}else renderView()
  }
  function updateJob(key, patch, msg, draft=false) {
    const i = jobs.findIndex((j) => j.key === key); if (i < 0) return;
    const old=jobs[i];
    if (patch.status && jobs[i].status !== patch.status) patch.history = [...(jobs[i].history || []), {from:jobs[i].status,to:patch.status,at:new Date().toISOString()}];
    jobs[i] = Object.assign({}, jobs[i], patch, { synced: false, updated: new Date().toISOString() });
    if (patch.jd !== undefined || patch.role !== undefined || patch.company !== undefined) {
      try { if (jobs[i].jd && PR.isSetUp(profile)) fits.set(jobs[i].key, M.score({ company: jobs[i].company, role: jobs[i].role, text: jobs[i].jd, meta: jobs[i].jdMeta || {} }, profile)); else fits.delete(jobs[i].key); } catch (e) {}
    }
    if(!draft && old.status!==jobs[i].status){remember([{job:old,index:i}],new Map([[key,jobs[i]]]));msg=(msg||"Updated")+" · Undo in More"}
    persist(msg);
  }

  // ---------- fit ring ----------
  function ring(r, size) {
    size = size || 52;
    const sw = size > 80 ? 6 : 4, rad = (size - sw) / 2, C = 2 * Math.PI * rad;
    const blocked = r && r.eligibility && r.eligibility.status === "blocked";
    const cls = !r ? "none" : r.score == null ? "none unknown" : blocked ? "block" : r.score >= 60 ? "" : r.score >= 40 ? "mid" : "low";
    const svg = s("svg", { width: size, height: size, viewBox: `0 0 ${size} ${size}` });
    svg.appendChild(s("circle", { class: "track", cx: size / 2, cy: size / 2, r: rad, fill: "none", "stroke-width": sw }));
    const val = s("circle", { class: "val", cx: size / 2, cy: size / 2, r: rad, fill: "none", "stroke-width": sw, "stroke-dasharray": C, "stroke-dashoffset": C });
    svg.appendChild(val);
    const num = h("span", { class: "num", style: { fontSize: Math.round(size * 0.36) + "px" } }, r && r.score != null ? "0" : r ? "?" : size < 48 ? "—" : "no JD");
    const tip = !r ? "No job description saved — open the job to add one" : (r.score == null ? "Fit unknown" : r.fitLabel + " — " + r.score + "/100") + " · " + (r.eligibility ? r.eligibility.label : "") + " · " + (r.confidence ? r.confidence.label : "");
    const mark = r && r.eligibility && r.eligibility.status !== "eligible" ? h("span", { class: "emark " + r.eligibility.status, title: r.eligibility.label }, r.eligibility.status === "blocked" ? "✕" : "!") : null;
    const wrap = h("span", { class: "ring " + cls, title: tip }, svg, num, mark);
    if (r && r.score != null) after(() => { val.setAttribute("stroke-dashoffset", C * (1 - r.score / 100)); countUp(num, r.score); });
    return wrap;
  }

  // ---------- header + KPIs ----------
  function renderHeader() {
    PR.applyTheme(document, profile);
    const first = PR.firstName(profile);
    $("owner").textContent = first ? first + "'s jobs" : "Your jobs";
    document.title = "CTS — " + (first ? first + "'s jobs" : "Dashboard");
    $("who").textContent = PR.isSetUp(profile) ? "Scoring every role for " + (profile.name || "your profile") + (profile.headline ? " · " + profile.headline : "") : "Set up your profile to score roles →";
  }
  function spark(values) {
    const w = 64, hh = 22, max = Math.max(1, ...values);
    const svg = s("svg", { width: w, height: hh, viewBox: `0 0 ${w} ${hh}` });
    const pts = values.map((v, i) => [i * (w / (values.length - 1)), hh - 2 - (v / max) * (hh - 4)]);
    const path = s("path", { d: "M" + pts.map((p) => p.join(",")).join(" L"), fill: "none", stroke: "var(--accent)", "stroke-width": 1.5 });
    svg.appendChild(path);
    const len = 200; path.setAttribute("stroke-dasharray", len); path.setAttribute("stroke-dashoffset", len);
    path.style.transition = "stroke-dashoffset 1.4s cubic-bezier(.2,.8,.2,1)";
    after(() => path.setAttribute("stroke-dashoffset", 0));
    return svg;
  }
  function weekly(n) {
    const out = [], now = new Date(), monday = new Date(now);
    monday.setDate(now.getDate() - ((now.getDay() + 6) % 7)); monday.setHours(0, 0, 0, 0);
    for (let i = n - 1; i >= 0; i--) { const w = new Date(monday); w.setDate(monday.getDate() - 7 * i); out.push({ start: w, n: 0 }); }
    jobs.forEach((j) => { if (!j.applied) return; const d = new Date(j.applied + "T12:00:00"); out.forEach((wk) => { const e = new Date(wk.start); e.setDate(e.getDate() + 7); if (d >= wk.start && d < e) wk.n++; }); });
    return out;
  }
  function renderKpis() {
    const k = $("kpis"); k.textContent = "";
    const scored = jobs.filter((j) => fitOf(j) && fitOf(j).score != null);
    const avg = scored.length ? Math.round(scored.reduce((a, j) => a + fitOf(j).score, 0) / scored.length) : NaN;
    const active = jobs.filter((j) => isOpen(j) && j.status !== "Planned").length;
    const interviews = jobs.filter((j) => j.status === "Interviewing" || j.status === "Offer").length;
    const replies = jobs.filter(replied).length;
    const strong = scored.filter((j) => fitOf(j).fitLabel === "Strong fit" && fitOf(j).eligibility.status !== "blocked" && isOpen(j)).length;
    const wk = weekly(8).map((w) => w.n);
    [
      [jobs.length, "", "Tracked", spark(wk)],
      [active, "", "Active applications"],
      [interviews, "", "Interviews / offers"],
      [pct(replies, jobs.length), "%", "Reply rate"],
      [avg, "", "Average fit", null, scored.length + " scored"],
      [strong, "", "Open strong fits"]
    ].forEach(([n, suf, label, extra, note], i) => {
      const num = h("div", { class: "n" }, "0");
      const tile = h("div", { class: "kpi" }, num, h("div", { class: "l" }, label + (note ? " · " + note : "")), extra || null);
      k.appendChild(tile);
      countUp(num, n, suf);
      setTimeout(() => tile.classList.add("in"), 80 * i);
    });
  }
  function renderDue() {
    const due = jobs.filter(isDue).sort((a, b) => a.followUp.localeCompare(b.followUp));
    $("due").hidden = !due.length;
    const ul = $("dueList"); ul.textContent = "";
    due.forEach((j) => ul.appendChild(h("li", null, h("a", { onclick: () => openDrawer(j.key) }, h("strong", null, j.company + " — " + j.role)), " · " + (j.contact ? "check in with " + j.contact : "follow up") + " (due " + fmt(j.followUp) + ")")));
  }

  // ---------- tabs ----------
  function moveInk() {
    const t = document.querySelector('.tab[aria-selected="true"]'), bar = $("inkBar");
    if (!t) return; bar.style.left = t.offsetLeft + "px"; bar.style.width = t.offsetWidth + "px";
  }
  function setTab(name) {
    tab = name;
    if (typeof window !== "undefined") { window.scrollTo(0,0); document.body.classList.remove("mobileOpen"); }
    document.querySelectorAll(".tab").forEach((t) => t.setAttribute("aria-selected", String(t.dataset.tab === name)));
    moveInk(); renderView();
    try { localStorage.setItem("js-tab", name); } catch (e) {}
  }
  document.querySelectorAll(".tab").forEach((t) => t.addEventListener("click", () => {
    if(t.dataset.tab==="pipeline")focusPipeline("all");else setTab(t.dataset.tab)
  }));
  addEventListener("resize", moveInk);

  function lensMatches(j, value = lens) {
    const r = fitOf(j);
    if (value === "due") return isDue(j);
    if (value === "strong") return isOpen(j) && r && r.score >= 80 && r.eligibility.status !== "blocked" && r.confidence.level !== "low";
    if (value === "review") return isOpen(j) && (!r || r.eligibility.status === "review" || r.confidence.level === "low");
    return true;
  }
  function focusPipeline(value) { lens = value; filter = "All"; query = ""; $("q").value = ""; setTab("pipeline"); }
  function toggleCompare(key) {
    for (const old of compareKeys) if (!jobs.some((j) => j.key === old)) compareKeys.delete(old);
    if (compareKeys.has(key)) compareKeys.delete(key);
    else if (compareKeys.size < 3) compareKeys.add(key);
    else { toast("Compare up to 3 jobs. Remove one to add another."); renderView(); return; }
    renderView();
  }
  function visible() {
    const q = query.toLowerCase();
    return jobs.filter((j) => (filter === "All" || j.status === filter) && lensMatches(j) && (!q || [j.company, j.role, j.jobIds, j.contact].join(" ").toLowerCase().includes(q)));
  }
  function sorted(list) {
    const by = {
      fit: (a, b) => { const v = (j) => { const r = fitOf(j); if (!r || r.score == null) return -2; return r.eligibility.status === "blocked" ? -1 + r.score / 1000 : r.score; }; return v(b) - v(a); },
      follow: (a, b) => (a.followUp || "9999").localeCompare(b.followUp || "9999"),
      recent: (a, b) => (b.applied || b.created || "").localeCompare(a.applied || a.created || ""),
      company: (a, b) => String(a.company).localeCompare(String(b.company))
    }[sort];
    return list.slice().sort((a, b) => ((isOpen(b) ? 1 : 0) - (isOpen(a) ? 1 : 0)) || by(a, b));
  }

  function renderView() {
    const focusId = document.activeElement && document.activeElement.dataset.focus;
    const v = $("view"); v.textContent = "";
    const p = h("section", { class: "panel" }); v.appendChild(p);
    $("c-pipeline").textContent = jobs.length;
    const fn = ({ pipeline: renderPipeline, board: renderBoard, insights: renderInsights, lab: renderLab })[tab] || extraTabs[tab] || renderPipeline;
    fn(p);
    renderHooks.forEach((fn) => fn());
    if (focusId) document.querySelectorAll("[data-focus]").forEach((el) => { if (el.dataset.focus === focusId) el.focus(); });
  }

  // ---------- Pipeline ----------
  function renderPipeline(p) {
    const lenses = [["all", "All jobs"], ["strong", "Strong fits"], ["due", "Follow up"], ["review", "Needs review"]];
    p.appendChild(h("div", { class: "lens-bar" },
      h("div", { class: "lens-group", role: "group", "aria-label": "Quick filters" }, lenses.map(([value, label]) => h("button", { class: "lens", "data-focus": "lens-" + value, "aria-pressed": String(lens === value), onclick: () => { lens = value; renderView(); } }, label, h("span", null, String(jobs.filter((j) => lensMatches(j, value)).length))))),
      h("button", { class: "density", "data-focus": "density", "aria-pressed": String(compact), onclick: () => { compact = !compact; renderView(); } }, compact ? "Comfortable rows" : "Compact rows")));
    const counts = { All: jobs.length }; STATUSES.forEach((st) => (counts[st] = 0)); jobs.forEach((j) => counts[j.status] != null && counts[j.status]++);
    const chips = h("div", { class: "chips" });
    ["All"].concat(STATUSES).forEach((st) => { if (st !== "All" && !counts[st]) return; chips.appendChild(h("button", { class: "chip", "aria-pressed": String(filter === st), onclick: () => { filter = st; renderView(); } }, st, h("b", null, String(counts[st])))); });
    const sel = h("select", { onchange: (e) => { sort = e.target.value; renderView(); } }, [["fit", "Best fit first"], ["follow", "Next follow-up"], ["recent", "Most recent"], ["company", "Company A–Z"]].map(([v, l]) => h("option", { value: v, selected: sort === v }, l)));
    p.appendChild(h("div", { class: "bar-row" }, chips, h("label", { class: "sort" }, "Sort", sel)));
    const list = h("div", { class: "list" + (compact ? " compact" : "") });
    const rows = sorted(visible());
    const selectRow=rows.length && self.Studio61 ? self.Studio61.bulk(p,rows) : ()=>null;
    if (!rows.length) list.appendChild(h("div", { class: "empty" }, jobs.length ? "Nothing matches this filter." : "No jobs yet. Browse a posting, click the Job Saver icon and Save — or scan your “My applications” pages."));
    rows.forEach((j, i) => {
      const r = fitOf(j);
      const meta = h("div", { class: "meta" },
        h("span", null, "Applied ", h("strong", null, fmt(j.applied))),
        j.followUp && isOpen(j) ? h("span", { class: isDue(j) ? "late" : null }, "Follow up ", h("strong", null, fmt(j.followUp))) : null,
        j.source ? h("span", null, h("strong", null, j.source)) : null,
        j.resume ? h("span", null, "Resume ", h("strong", null, j.resume)) : null,
        r ? h("span", null, h("strong", null, r.fitLabel)) : null,
        r ? h("span", { class: "elig " + r.eligibility.status }, r.eligibility.label) : null,
        r && r.confidence.level !== "high" ? h("span", null, r.confidence.label) : null);
      const compare = h("input", { type: "checkbox", "data-focus": "compare-" + j.key, checked: compareKeys.has(j.key), "aria-label": "Compare " + j.company + " " + j.role,
        onclick: (e) => e.stopPropagation(), onkeydown: (e) => e.stopPropagation(), onchange: () => toggleCompare(j.key) });
      list.appendChild(h("article", { class: "row", style: { "--stripe": STRIPE[j.status] || "var(--line)", "--i": Math.min(i, 20) }, onclick: () => openDrawer(j.key), tabindex: 0, onkeydown: (e) => { if (e.key === "Enter") openDrawer(j.key); } },
        ring(r, 52),
        h("div", { class: "main" }, h("div", { class: "t" }, h("span", { class: "co" }, j.company || "—"), h("span", { class: "role" }, j.role || ""), j.jobIds ? h("span", { class: "ids" }, j.jobIds) : null), meta),
        h("div", { class: "side" }, selectRow(j),h("span", { class: "pill s-" + j.status.replace(/\s/g, "") }, j.status), h("label", { class: "compare-check", onclick: (e) => e.stopPropagation() }, compare, "Compare"))));
    });
    p.appendChild(list);
  }

  // ---------- Board (drag & drop) ----------
  let lastLanded = null;
  function renderBoard(p) {
    p.appendChild(h("p", { class: "takeaway" }, "Drag a card to another column to change its status."));
    const board = h("div", { class: "board" });
    const list = jobs.filter(j=>!query || [j.company,j.role,j.jobIds].join(" ").toLowerCase().includes(query.toLowerCase()));
    STATUSES.forEach((st) => {
      const items = sorted(list.filter((j) => j.status === st));
      const cards = h("div", { class: "cards" });
      items.forEach((j, i) => {
        const r = fitOf(j);
        const c = h("div", { class: "kcard" + (lastLanded === j.key ? " landed" : ""), draggable: "true", style: { "--i": i }, onclick: () => openDrawer(j.key),
          ondragstart: (e) => { e.dataTransfer.setData("text/plain", j.key); e.dataTransfer.effectAllowed = "move"; c.classList.add("dragging"); },
          ondragend: () => c.classList.remove("dragging") },
          h("div", null, h("div", { class: "co" }, j.company), h("div", { class: "role" }, j.role)), ring(r, 34));
        cards.appendChild(c);
      });
      const col = h("div", { class: "col", style: { "--stripe": STRIPE[st] } }, h("h4", null, st, h("b", null, String(items.length))), cards);
      col.addEventListener("dragover", (e) => { e.preventDefault(); col.classList.add("over"); });
      col.addEventListener("dragleave", (e) => { if (!col.contains(e.relatedTarget)) col.classList.remove("over"); });
      col.addEventListener("drop", (e) => {
        e.preventDefault(); col.classList.remove("over");
        const key = e.dataTransfer.getData("text/plain"), j = jobs.find((x) => x.key === key);
        if (!j || j.status === st) return;
        const patch = { status: st };
        if (st !== "Planned" && !j.applied) patch.applied = today();
        if (["Applied", "Referred", "Waiting"].includes(st) && !j.followUp) patch.followUp = plusDays(Number(profile.followUpDays) || 7);
        lastLanded = key;
        updateJob(key, patch, j.company + " → " + st);
      });
      board.appendChild(col);
    });
    p.appendChild(board);
    lastLanded = null;
  }

  // ---------- Insights ----------
  function hbar(label, n, total, text) {
    const fill = h("span"); after(() => (fill.style.width = (total && n ? Math.max(2, (100 * n) / total) : 0) + "%"));
    return h("div", { class: "frow" }, h("span", null, label), h("div", { class: "track-h" }, fill), h("span", { class: "v" }, text != null ? text : n + " · " + pct(n, total) + "%"));
  }
  function renderInsights(p) {
    const total = jobs.length;
    const submitted = jobs.filter((j) => ["Applied", "Referred", "Interviewing", "Offer", "Waiting", "Rejected"].includes(j.status)).length;
    const scored = jobs.filter((j) => fitOf(j) && fitOf(j).score != null);
    const grid = h("div", { class: "grid2" }); p.appendChild(grid);
    let ci = 0; const card = (title, sub, ...kids) => { const c = h("div", { class: "card", style: { "--i": ci++ } }, h("h2", null, title), sub ? h("p", { class: "sub" }, sub) : null, ...kids); grid.appendChild(c); return c; };

    // Funnel
    card("Pipeline funnel", null,
      hbar("Tracked", total, total), hbar("Submitted", submitted, total),
      hbar("Referred", jobs.filter((j) => j.source === "Referral" || j.status === "Referred").length, total),
      hbar("Replied", jobs.filter(replied).length, total),
      hbar("Interviewing", jobs.filter((j) => j.status === "Interviewing" || j.status === "Offer").length, total),
      hbar("Offer", jobs.filter((j) => j.status === "Offer").length, total));

    // Fit distribution
    const buckets = [["Strong fit", (r) => r.fitLabel === "Strong fit"], ["Good fit", (r) => r.fitLabel === "Good fit"], ["Partial fit", (r) => r.fitLabel === "Partial fit"], ["Weak fit", (r) => r.fitLabel === "Weak fit"]];
    const withJd = jobs.filter((j) => fitOf(j));
    const el = (st) => withJd.filter((j) => fitOf(j).eligibility.status === st).length;
    card("Fit across your roles", scored.length + " of " + total + " roles scored (the rest have no saved job description, or too little text)",
      ...buckets.map(([l, f]) => hbar(l, scored.filter((j) => f(fitOf(j))).length, scored.length)));
    card("Eligibility", "Kept separate from fit — “Not eligible” only for explicit restrictions",
      hbar("Eligible", el("eligible"), withJd.length), hbar("Needs review", el("review"), withJd.length), hbar("Not eligible", el("blocked"), withJd.length),
      hbar("Low confidence", withJd.filter((j) => fitOf(j).confidence.level === "low").length, withJd.length));

    // Weekly bars
    const wk = weekly(8), W = 340, H = 160, pb = 22, bw = W / wk.length, max = Math.max(1, ...wk.map((w) => w.n));
    const svg = s("svg", { viewBox: `0 0 ${W} ${H}`, width: "100%", role: "img", "aria-label": "Applications per week" });
    svg.appendChild(s("line", { x1: 0, x2: W, y1: H - pb, y2: H - pb, stroke: "var(--line)" }));
    const trace = self.CTSThemes.flags(profile.theme).chart === "trace";
    if (trace) {   // Waveform theme: draw weeks as a digital signal trace
      let d = "", px = 0;
      wk.forEach((w, i) => { const y = H - pb - ((H - pb - 18) * w.n) / max, x0 = i * bw, x1 = (i + 1) * bw; d += (i ? " L" + x0 + "," + y : "M0," + y) + " L" + x1 + "," + y; px = x1; });
      const path = s("path", { d, fill: "none", stroke: "var(--accent)", "stroke-width": 2 });
      path.setAttribute("stroke-dasharray", 2000); path.setAttribute("stroke-dashoffset", 2000); path.style.transition = "stroke-dashoffset 1.6s ease";
      svg.appendChild(path); after(() => path.setAttribute("stroke-dashoffset", 0));
    }
    wk.forEach((w, i) => {
      const hh = ((H - pb - 18) * w.n) / max, x = i * bw + 6, cx = x + (bw - 12) / 2;
      if (trace) { if (w.n) { const t = s("text", { x: cx, y: H - pb - hh - 6, "text-anchor": "middle" }); t.textContent = w.n; svg.appendChild(t); } const l = s("text", { x: cx, y: H - 6, "text-anchor": "middle" }); l.textContent = w.start.getMonth() + 1 + "/" + w.start.getDate(); svg.appendChild(l); return; }
      const r = s("rect", { class: "vbar", x, y: H - pb - hh, width: bw - 12, height: hh, fill: i === wk.length - 1 ? "var(--accent)" : "var(--ink)", "fill-opacity": i === wk.length - 1 ? 1 : 0.18 });
      r.style.transitionDelay = i * 60 + "ms"; svg.appendChild(r);
      if (w.n) { const t = s("text", { x: cx, y: H - pb - hh - 4, "text-anchor": "middle" }); t.textContent = w.n; svg.appendChild(t); }
      const l = s("text", { x: cx, y: H - 6, "text-anchor": "middle" }); l.textContent = w.start.getMonth() + 1 + "/" + w.start.getDate(); svg.appendChild(l);
    });
    const wc = card("Applications per week", "Last 8 weeks, by applied date", svg);
    after(() => wc.classList.add("in"));

    // Status mix stacked bar
    const colors = { "Planned": "var(--line)", "Reached out": "color-mix(in srgb, var(--muted) 50%, transparent)", "Applied": "var(--ink)", "Referred": "color-mix(in srgb, var(--accent) 55%, transparent)", "Waiting": "var(--muted)", "Interviewing": "var(--accent)", "Offer": "var(--good)", "Rejected": "color-mix(in srgb, var(--bad) 35%, transparent)" };
    const stack = h("div", { class: "stack" }), legend = h("div", { class: "legend" });
    STATUSES.forEach((st) => { const n = jobs.filter((j) => j.status === st).length; if (!n) return; const seg = h("span", { style: { background: colors[st] }, title: st + ": " + n }); stack.appendChild(seg); after(() => (seg.style.width = (100 * n) / total + "%")); legend.appendChild(h("span", null, h("i", { style: { background: colors[st] } }), st + " " + n)); });
    card("Status mix", null, stack, legend);

    // Source table
    const bySrc = {}; jobs.forEach((j) => { const k = j.source || "Unknown"; bySrc[k] = bySrc[k] || { n: 0, rep: 0, iv: 0 }; bySrc[k].n++; if (replied(j)) bySrc[k].rep++; if (j.status === "Interviewing" || j.status === "Offer") bySrc[k].iv++; });
    card("What's working, by source", null, h("table", null, h("thead", null, h("tr", null, ["Source", "Jobs", "Replies", "Rate", "Interviews"].map((t, i) => h("th", { style: { textAlign: i ? "right" : "left" } }, t)))),
      h("tbody", null, Object.keys(bySrc).sort((a, b) => bySrc[b].n - bySrc[a].n).map((k) => h("tr", null, h("td", null, k), h("td", { class: "num" }, bySrc[k].n), h("td", { class: "num" }, bySrc[k].rep), h("td", { class: "num" }, pct(bySrc[k].rep, bySrc[k].n) + "%"), h("td", { class: "num" }, bySrc[k].iv))))));

    // Most-requested gaps across all scored jobs
    const gapCount = {}, dont = {};
    scored.forEach((j) => { const r = fitOf(j); r.gaps.filter((g) => !g.tool).forEach((g) => (gapCount[g.label + (g.req ? " · must-have" : "")] = (gapCount[g.label + (g.req ? " · must-have" : "")] || 0) + 1)); r.dontClaim.forEach((g) => (dont[g.label] = (dont[g.label] || 0) + 1)); });
    const topGaps = Object.entries(gapCount).sort((a, b) => b[1] - a[1]).slice(0, 7);
    const topDont = Object.entries(dont).sort((a, b) => b[1] - a[1]).slice(0, 5);
    card("Skills your roles keep asking for", "Gaps across " + scored.length + " scored roles — what to learn next",
      topGaps.length ? h("div", { class: "gap-list" }, topGaps.map(([l, n]) => hbar(l, n, scored.length, n + " roles"))) : h("p", { class: "sub" }, "No gaps yet — or no roles scored."),
      topDont.length ? h("p", { class: "sub", style: { marginTop: "12px" } }, "On your don't-claim list and still asked for: " + topDont.map(([l, n]) => l + " (" + n + ")").join(", ")) : null);

    // Top open matches
    const top = scored.filter((j) => isOpen(j) && fitOf(j).eligibility.status !== "blocked").sort((a, b) => fitOf(b).score - fitOf(a).score).slice(0, 6);
    card("Best open matches", "Highest-fit roles that are still open",
      top.length ? h("div", { class: "list" }, top.map((j, i) => h("article", { class: "row", style: { "--stripe": STRIPE[j.status], "--i": i }, onclick: () => openDrawer(j.key) }, ring(fitOf(j), 44), h("div", { class: "main" }, h("div", { class: "t" }, h("span", { class: "co" }, j.company), h("span", { class: "role" }, j.role))), h("span", { class: "pill s-" + j.status.replace(/\s/g, "") }, j.status)))) : h("p", { class: "sub" }, "Save a few postings to see your best matches here."));

    // Stale
    const stale = jobs.filter((j) => isOpen(j) && j.status !== "Planned" && j.reply !== "yes" && daysSince(j.applied) >= 14 && !(j.followUp && j.followUp > today()));
    card("Going stale", "14+ days since applying, no reply, no follow-up planned",
      stale.length ? h("ul", null, stale.map((j) => h("li", null, h("a", { style: { cursor: "pointer", textDecoration: "underline" }, onclick: () => openDrawer(j.key) }, j.company), " — " + j.role + " · " + daysSince(j.applied) + " days"))) : h("p", { class: "sub" }, "Nothing stale."));
    insightExtras.forEach((fn) => { try { fn(card); } catch (e) { console.error(e); } });
  }

  // Three bars: must-haves, duties, preferred (each null = not in this post)
  function partsOf(r) {
    const row = (label, v) => v == null ? h("div", { class: "frow" }, h("span", null, label), h("div", { class: "track-h" }), h("span", { class: "v" }, "n/a")) : hbar(label, v, 100, v);
    return h("div", { class: "parts" }, row("Must", r.parts.mandatory), row("Duties", r.parts.duty), row("Preferred", r.parts.preferred),
      h("div", { class: "trio" }, h("span", { class: "elig " + r.eligibility.status }, r.eligibility.label), h("span", { class: "conf " + r.confidence.level }, r.confidence.label)));
  }

  // ---------- Fit lab ----------
  function renderLab(p) {
    const lab = h("div", { class: "lab" });
    const co = h("input", { id: "labCo", placeholder: "Company", value: labInput ? labInput.company : "" });
    const ro = h("input", { id: "labRole", placeholder: "Job title", value: labInput ? labInput.role : "" });
    const tx = h("textarea", { id: "labText", placeholder: "Paste the full job description here" }); tx.value = labInput ? labInput.text : "";
    const msg = h("div", { class: "msg" });
    const out = h("div", { class: "card" }, h("p", { class: "sub", style: { margin: 0 } }, "Your score shows here."));
    const form = h("form", { onsubmit: (e) => {
      e.preventDefault();
      if (!PR.isSetUp(profile)) { msg.textContent = "Set up your profile first."; return; }
      if (tx.value.trim().length < 80) { msg.textContent = "Paste the full job description."; return; }
      labInput = { company: co.value.trim(), role: ro.value.trim(), text: tx.value.slice(0, M.MAX_TEXT), meta: { source: "pasted", truncated: tx.value.length > M.MAX_TEXT, max: M.MAX_TEXT } };
      labResult = M.score(labInput, profile); msg.textContent = ""; drawLab(out);
    } },
      h("div", { class: "two" }, h("label", null, "Company", co), h("label", null, "Job title", ro)),
      h("label", null, "Job description", tx),
      h("div", { style: { display: "flex", gap: "8px" } }, h("button", { class: "btn", type: "submit" }, "Score it"), h("button", { class: "btn ghost", type: "button", onclick: () => { co.value = ro.value = tx.value = ""; labResult = labInput = null; drawLab(out); } }, "Clear")), msg);
    lab.append(form, out); p.appendChild(lab);
    if (labResult) drawLab(out);
  }
  function drawLab(out) {
    out.textContent = "";
    if (!labResult) { out.appendChild(h("p", { class: "sub", style: { margin: 0 } }, "Your score shows here.")); return; }
    const r = labResult;
    out.appendChild(h("div", { class: "result-hero" }, ring(r, 128), h("div", { style: { flex: 1 } }, h("div", { style: { fontFamily: "var(--display)", fontSize: "1.5rem", marginBottom: "8px" } }, r.fitLabel), partsOf(r))));
    const det = h("div"); V.render(det, r, { open: true }); out.appendChild(det);
    out.appendChild(h("div", { class: "dbar" }, h("button", { class: "btn", onclick: () => {
      const j = { company: labInput.company || "Unknown company", role: labInput.role || "Role", jobIds: "", status: "Planned", source: "Cold", contact: "", resume: r.resume || "", applied: "", followUp: "", notes: (r.score == null ? "Fit unknown" : "Fit " + r.score + "/100 (" + r.fitLabel + ")") + " · " + r.eligibility.label + " · from Fit lab", jd: labInput.text.slice(0, M.MAX_TEXT), jdMeta: labInput.meta || { source: "pasted" }, url: "", reply: "", synced: false, created: new Date().toISOString() };
      j.key = keyOf(j); if (jobs.some((x) => x.key === j.key)) j.key += "|" + Date.now();
      jobs.push(j); fits.set(j.key, r); persist("Added to your pipeline as Planned");
    } }, "Add to pipeline as Planned")));
  }

  // ---------- Drawer ----------
  function openDrawer(key,draft) {
    const j = draft || jobs.find((x) => x.key === key); if (!j) return;
    openKey = key;
    const d = $("drawer"); d.textContent = "";
    const r = fitOf(j);
    const f = {};
    const field = (k, label, el, full) => { f[k] = el; el.value = j[k] || ""; return h("label", { class: full ? "full" : null }, label, el); };
    const statusSel = h("select", null, STATUSES.map((st) => h("option", { value: st, selected: j.status === st }, st)));
    const srcSel = h("select", null, SOURCES.map((st) => h("option", { value: st, selected: (j.source || "Cold") === st }, st)));
    const reply = h("input", { type: "checkbox" }); reply.checked = j.reply === "yes";
    const jd = h("textarea", { style: { minHeight: "140px", fontFamily: "var(--mono)", fontSize: ".78rem" }, placeholder: "Paste the job description to score this role" }); jd.value = j.jd || "";
    const msg = h("div", { class: "msg" });
    const fitBox = h("div");
    function drawFit(res) {
      fitBox.textContent = "";
      if (!res) { fitBox.appendChild(h("p", { class: "sub", style: { color: "var(--muted)" } }, PR.isSetUp(profile) ? "No job description saved for this role. Paste it below and press Score." : "Set up your profile to score roles.")); return; }
      fitBox.appendChild(h("div", { class: "result-hero" }, ring(res, 96), partsOf(res)));
      const det = h("div"); V.render(det, res); fitBox.appendChild(det);
    }
    drawFit(r);
    const extras = drawerExtras.map((fn) => fn(j)).filter(Boolean);
    const del = h("button", { class: "btn danger", onclick: () => {
      if (del.textContent !== "Click again to delete") { del.textContent = "Click again to delete"; setTimeout(() => (del.textContent = "Delete"), 3000); return; }
      batch([j],null); closeDrawer();
    } }, "Delete");
    d.append(
      h("div", { class: "dh" }, h("div", null, h("p", { class: "eyebrow" }, j.jobIds || "No job ID"), h("h2", null, draft ? "Add a job" : j.company), h("div", null, j.role)), h("button", { class: "x", "aria-label": "Close", onclick: closeDrawer }, "×")),
      h("div", { class: "dsec" }, h("h3", null, "Fit"), fitBox),
      h("div", { class: "dsec" }, h("h3", null, "Details"),
        h("div", { class: "dgrid" },
          field("company", "Company", h("input")), field("role", "Role", h("input")),
          field("jobIds", "Job ID(s)", h("input")), h("label", null, "Status", statusSel),
          h("label", null, "Source", srcSel), field("contact", "Contact / referrer", h("input")),
          field("resume", "Resume sent", h("input")), field("applied", "Applied on", h("input", { type: "date" })),
          field("followUp", "Follow up on", h("input", { type: "date" })), field("url", "Posting link", h("input", { type: "url" })),
          h("label", { class: "full", style: { display: "flex", gap: "8px", alignItems: "center", color: "var(--ink)", fontWeight: 500 } }, reply, "A person replied"),
          field("notes", "Notes", h("textarea", { style: { minHeight: "80px" } }), true))),
      h("div", { class: "dsec" }, h("h3", null, "Job description"), jd,
        h("div", { style: { marginTop: "8px", display: "flex", gap: "8px" } }, h("button", { class: "btn ghost small", onclick: () => {
          if (!PR.isSetUp(profile)) { msg.textContent = "Set up your profile first."; return; }
          if (jd.value.trim().length < 80) { msg.textContent = "Paste the full job description."; return; }
          drawFit(M.score({ company: f.company.value, role: f.role.value, text: jd.value.slice(0, M.MAX_TEXT), meta: jd.value === (j.jd || "") ? (j.jdMeta || {}) : { source: "pasted", truncated: jd.value.length > M.MAX_TEXT, max: M.MAX_TEXT } }, profile)); msg.textContent = "Scored. Press Save to keep it.";
        } }, "Score"), j.url ? h("button", { class: "btn ghost small", onclick: () => (self.CTSWeb || chrome).tabs.create({ url: j.url }) }, "Open posting ↗") : null)),
      ...extras.map((x) => x.el),
      msg,
      h("div", { class: "dbar" }, draft ? h("span") : del, h("div", { style: { display: "flex", gap: "8px" } }, h("button", { class: "btn ghost", onclick: closeDrawer }, "Cancel"), h("button", { class: "btn", onclick: () => {
        const patch = {}; ["company", "role", "jobIds", "contact", "resume", "applied", "followUp", "url", "notes"].forEach((k) => (patch[k] = f[k].value.trim()));
        if (!patch.company || !patch.role) { msg.textContent = "Add a company and a role."; return; }
        patch.status = statusSel.value; patch.source = srcSel.value; patch.reply = reply.checked ? "yes" : ""; patch.jd = jd.value.slice(0, M.MAX_TEXT); if (patch.jd !== (j.jd || "")) patch.jdMeta = { source: "pasted", truncated: jd.value.length > M.MAX_TEXT, max: M.MAX_TEXT };
        extras.forEach((x) => { if (x.patch) Object.assign(patch, x.patch(patch)); });
        if (patch._status) { if (statusSel.value === j.status) patch.status = patch._status; delete patch._status; }
        if(jobs.some(x=>x.key!==key && keyOf(x)===keyOf(patch)) && !confirm("A similar job exists. Save another record?")) return;
        if(draft) {j.key=key=keyOf(patch); if(jobs.some(x=>x.key===key))j.key=key=key+"|"+Date.now();jobs.push(j);}
        updateJob(key, patch, "Saved",!!draft); closeDrawer();
      } }, "Save"))));
    d.setAttribute("aria-hidden", "false"); d.classList.add("open"); $("scrim").classList.add("open"); d.scrollTop = 0;
  }
  function closeDrawer() { $("drawer").classList.remove("open"); $("drawer").setAttribute("aria-hidden", "true"); $("scrim").classList.remove("open"); openKey = null; }
  $("scrim").addEventListener("click", closeDrawer);
  addEventListener("keydown", (e) => { if (e.key === "Escape") closeDrawer(); if (e.key === "/" && document.activeElement.tagName !== "INPUT" && document.activeElement.tagName !== "TEXTAREA") { e.preventDefault(); $("q").focus(); } });

  // ---------- top tools ----------
  $("q").addEventListener("input", (e) => { query = e.target.value; filter="All";lens="all";if(tab!=="pipeline" && tab!=="board"){setTab("pipeline");}else renderView(); });
  $("addBtn").addEventListener("click", () => {
    const j = { company: "", role: "", jobIds: "", status: "Planned", source: "Cold", contact: "", resume: "", applied: "", followUp: "", notes: "", jd: "", url: "", reply: "", synced: false, created: new Date().toISOString() };
    j.key = "new|" + Date.now(); openDrawer(j.key,j);
  });
  $("profileBtn").addEventListener("click", () => (self.CTSWeb || chrome).runtime.openOptionsPage());
  $("menuBtn").addEventListener("click", (e) => { e.stopPropagation(); $("menu").classList.toggle("open"); });
  document.addEventListener("click", () => $("menu").classList.remove("open"));
  $("rescoreBtn").addEventListener("click", () => { scoreAll(); renderAll(); toast("Re-scored " + fits.size + " roles"); });
  $("exportBtn").addEventListener("click", () => {
    self.CTSStore.snapshot().then((snap) => {
      const a = document.createElement("a"); a.href = URL.createObjectURL(new Blob([JSON.stringify(snap)], { type: "application/json" }));
      a.download = "cts-backup-" + today() + ".json"; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 2000);
    });
  });
  $("importBtn").addEventListener("click", () => $("importFile").click());
  $("importFile").addEventListener("change", async () => {
    const file = $("importFile").files[0]; if (!file) return;
    try {
      const res = await self.CTSStore.restore(JSON.parse(await file.text()));
      await load(); scoreAll(); renderAll();
      toast("Restored " + res.added + " job(s), " + res.people + " contact(s)" + (res.profile ? " and your profile" : ""));
    } catch (e) { toast("That file isn't a CTS / Job Saver backup."); }
    $("importFile").value = "";
  });

  // Live updates from the popup, page badge, or scans in other tabs
  let selfWrite = false;
  const origPersist = persist;
  persist = async function (msg) { selfWrite = true; try {await origPersist(msg)} catch(e){await load();scoreAll();toast("Save failed. Reloaded saved data.")} finally {setTimeout(() => (selfWrite = false), 50);renderAllSoft()} };
  (self.CTSWeb || chrome).storage.onChanged.addListener(async (c) => {
    if (c.profile) { profile = PR.withDefaults(c.profile.newValue); scoreAll(); renderAll(); return; }
    if ((c.jobs || c.contacts || c.portals) && !selfWrite) { await load(); scoreAll(); renderAllSoft(); }
  });

  // ---------- Extension points used by dash-extra.js and dash-capture.js ----------
  self.CTS = {
    h, s, $, ring, hbar, toast, fmt, iso, today, plusDays, daysSince, isOpen, replied, keyOf, after, countUp, partsOf, STATUSES, SOURCES, STRIPE,
    M, PR, V,
    get jobs() { return jobs; }, set jobs(v) { jobs = v; },
    get contacts() { return contacts; }, set contacts(v) { contacts = v; },
    get portals() { return portals; },
    get profile() { return profile; },
    batch, undo, byStatus: st => { lens="all"; filter=st; query=$("q").value=""; setTab("pipeline"); }, focusPipeline, get lens() { return lens; }, isDue,
    get compareKeys() { return [...compareKeys].filter((key) => jobs.some((j) => j.key === key)); }, toggleCompare,
    clearCompare: () => { compareKeys.clear(); renderView(); }, addRender: (fn) => renderHooks.push(fn),
    fitOf, fits: () => fits, persist: (m) => persist(m), updateJob, openDrawer, closeDrawer, setTab, renderAll: () => renderAll(), renderView: () => renderView(), scoreAll: () => scoreAll(),
    addTab: (name, fn) => { extraTabs[name] = fn; }, addDrawer: (fn) => drawerExtras.push(fn), addInsight: (fn) => insightExtras.push(fn),
    openLab: (input) => { labInput = input; labResult = PR.isSetUp(profile) ? M.score(input, profile) : null; setTab("lab"); },
    get tab() { return tab; },
    onReady: (self.CTS && self.CTS.onReady) || []
  };

  function renderAll() { renderHeader(); renderKpis(); renderDue(); renderView(); after(moveInk); }
  function renderAllSoft() { renderKpis(); renderDue(); renderView(); }

  (async function init() {
    await load(); scoreAll();
    try { const t = localStorage.getItem("js-tab"); if (t && document.querySelector('.tab[data-tab="' + t + '"]')) tab = t; } catch (e) {}
    const hash = location.hash.replace("#", "").replace(/[^a-z]/gi,"");
    if (hash && document.querySelector('.tab[data-tab="' + hash + '"]')) tab = hash;
    if (hash === "home" || (tab==="capture" && document.querySelector('.tab[data-tab="capture"]')?.hidden)) tab="home";
    if (hash === "due") {tab = "pipeline";lens="due";}
    document.querySelectorAll(".tab").forEach((t) => t.setAttribute("aria-selected", String(t.dataset.tab === tab)));
    renderAll();
    (self.CTS.onReady || []).forEach((fn) => fn());
  })();
})();
