// Reads "My applications" pages on ANY careers site (Workday, Eightfold, iCIMS,
// Taleo, SuccessFactors, LinkedIn "Applied", company portals…).
// Finds each application card, reads its status words, and maps them to CTS statuses.
// Also merges results into saved jobs: adds new ones, and moves existing ones forward
// (Applied → Interviewing → Offer, or → Rejected). Never moves a job backward.
(function (root) {
  const STATUS_RULES = [
    ["Offer", /\boffer (extended|made|accepted|letter)\b|\boffered\b|\bhired\b/i],
    ["Rejected", /not selected|no longer (under|being|in) consideration|no longer being considered|not (moving|proceeding) forward|\brejected\b|\bdeclined\b|\bunsuccessful\b|not (been )?shortlisted|(position|job|requisition|role) (has been )?(closed|filled|cancell?ed)|\binactive\b|\bwithdrawn\b|\barchived\b|\bdisqualified\b|candidate withdrew|other candidates?|regret/i],
    ["Interviewing", /\binterview(ing|s)?\b|phone screen|on-?site interview|assessment (scheduled|sent|invited)|hiring manager review|technical screen/i],
    ["Applied", /\bsubmitted\b|\bapplied\b|in review|under (review|consideration)|application (received|complete|completed|in progress)|being reviewed|\bscreening\b|\bactive\b|\bconsidered\b|\bin progress\b|\breceived\b/i]
  ];
  // "No longer accepting applications" (LinkedIn) means the post closed, not that you were rejected.
  const NOT_STATUS = /no longer accepting applications|apply now|easy apply|similar jobs|save job|interview (prep|preparation|tips|guide|guides|resources|process|faq|questions)|prepare for (your |the )?interview|how we interview|our interview|interviewing (at|with) [a-z]|what to expect|learn more|view job|job details|offers? (benefits|perks)|we offer|offer letter faq/gi;
  const ANY_STATUS = new RegExp(STATUS_RULES.map((r) => r[1].source).join("|"), "i");
  const ID_RE = /(?:Job\s*ID|Req(?:uisition)?\s*(?:ID|#|No\.?|Number)?|Job\s*Requisition\s*ID|Job\s*(?:#|Number)|Posting\s*ID|Reference)\s*[:#]?\s*([A-Z]{0,4}[-_]?\d{4,}(?:-\d+)?)(?![A-Za-z0-9])|\b(JR\d{6,}|R-?\d{5,7}|REQ-?\d{4,})\b/i;
  const LIST_URL = /applications|candidatehome|candidate-home|candidate\/home|my-?applications|userhome|submissions|jobpage|my-items|applied-?jobs|appliedjobs|candidate-?dashboard|myjobs|my-jobs|application-?status|\/applicant\b|\/dashboard/i;
  const LIST_TEXT = /my applications|my submissions|candidate home|application status|applied jobs|my job applications|your applications|my jobs|my job page|jobs (i've|i have) applied|application history|candidate dashboard|your submissions/i;
  const RANK = { "Planned": 0, "Reached out": 1, "Applied": 2, "Referred": 2, "Waiting": 2, "Interviewing": 3, "Offer": 4, "Rejected": 5 };
  const MONTHS = { jan: 1, feb: 2, mar: 3, apr: 4, may: 5, jun: 6, jul: 7, aug: 8, sep: 9, oct: 10, nov: 11, dec: 12 };
  const pad = (n) => String(n).padStart(2, "0");
  const iso = (d) => d.getFullYear() + "-" + pad(d.getMonth() + 1) + "-" + pad(d.getDate());

  function statusOf(text) {
    NOT_STATUS.lastIndex = 0;
    const t = String(text || "").replace(NOT_STATUS, " ");
    for (const [name, re] of STATUS_RULES) if (re.test(t)) return name;
    return "";
  }
  function dateOf(text) {
    const t = String(text || "");
    let m = t.match(/\b([A-Za-z]{3})[a-z]*\.?\s+(\d{1,2})\s*,?\s*(20\d\d)/);
    if (m && MONTHS[m[1].toLowerCase()]) return m[3] + "-" + pad(MONTHS[m[1].toLowerCase()]) + "-" + pad(m[2]);
    m = t.match(/\b(\d{1,2})\s+([A-Za-z]{3})[a-z]*\.?,?\s+(20\d\d)/);
    if (m && MONTHS[m[2].toLowerCase()]) return m[3] + "-" + pad(MONTHS[m[2].toLowerCase()]) + "-" + pad(m[1]);
    m = t.match(/\b(20\d\d)-(\d{2})-(\d{2})\b/);
    if (m) return m[0];
    m = t.match(/\b(\d{1,2})\/(\d{1,2})\/(20\d\d)\b/);
    if (m) return m[3] + "-" + pad(m[1]) + "-" + pad(m[2]);
    m = t.match(/\b(\d+)\s*(d|day|days|w|wk|week|weeks|mo|month|months|h|hr|hour|hours)\s*ago\b/i);
    if (m) {
      const n = +m[1], u = m[2].toLowerCase(), d = new Date();
      if (u[0] === "d") d.setDate(d.getDate() - n);
      else if (u[0] === "w") d.setDate(d.getDate() - 7 * n);
      else if (u[0] === "m") d.setMonth(d.getMonth() - n);
      return iso(d);
    }
    if (/\b(today|just now|yesterday)\b/i.test(t)) { const d = new Date(); if (/yesterday/i.test(t)) d.setDate(d.getDate() - 1); return iso(d); }
    return "";
  }

  function isListPage() {
    const host = location.hostname;
    if (host.includes("linkedin.com")) return /my-items/.test(location.pathname) && /APPLIED/i.test(location.search + location.hash) || /my-items\/saved-jobs/.test(location.pathname) && /applied/i.test(document.title + " " + (document.querySelector("h1,h2") ? document.querySelector("h1,h2").textContent : ""));
    if (LIST_URL.test(location.href)) return true;
    const heads = [...document.querySelectorAll("h1,h2,h3,[role=tab],[aria-selected=true],title")].slice(0, 40).map((e) => e.textContent || "").join(" | ");
    return LIST_TEXT.test(heads + " | " + document.title);
  }

  // Tab hint: an active tab named Inactive / Archived / Closed / Past means those cards are finished.
  function tabHint() {
    if (/[?&#](tab|status|filter)=?(inactive|archived|closed|past)/i.test(location.href) || /\/(inactive|archived|closed)\b/i.test(location.pathname)) return "Rejected";
    const sel = [...document.querySelectorAll('[aria-selected="true"], [aria-current="page"], [aria-current="true"], .active, .selected, .is-active')].map((e) => (e.textContent || "").trim()).filter((t) => t.length < 40).join(" ");
    return /\b(inactive|archived|closed|past|not selected)\b/i.test(sel) ? "Rejected" : "";
  }

  // Text of an element split into visual lines. Block, flex, grid and table cells start new lines;
  // inline elements are joined with a space (so <span>Status</span><span>Rejected</span> → "Status Rejected").
  let lineCache = new WeakMap();
  const BLOCKISH = /^(block|flex|grid|list-item|table|table-row|table-cell|table-row-group|flow-root)$/;
  // Text that's in the HTML but not on screen (screen-reader labels, tooltips, collapsed menus)
  function hiddenText(el) {
    if (el.getAttribute && (el.getAttribute("aria-hidden") === "true" || el.hidden)) return true;
    if (/(^|\s)(sr-only|visually-hidden|screen-reader|a11y-hidden|offscreen|tooltip)/i.test(el.className && el.className.baseVal === undefined ? el.className : "")) return true;
    if (el.getClientRects && !el.getClientRects().length && el.tagName !== "BR") return true;
    const cs = getComputedStyle(el);
    if (cs.position === "absolute" && (parseFloat(cs.width) <= 1 || parseFloat(cs.height) <= 1) && cs.overflow === "hidden") return true;
    if (cs.clip && cs.clip !== "auto" && /rect\(0/.test(cs.clip)) return true;
    return false;
  }
  // ---------- Progress trackers (Meta, Google, Amazon…): "Application → Recruiter → Technical → Onsite → Decision" ----------
  // Every stage label is always on the page; only the highlighted one is your real stage.
  const STAGE = /^(application( submitted| received| review| in review)?|applied|submitted|resume (review|screen)|under review|in review|recruiter (conversation|screen|call|chat|review)|phone (screen|interview)|hiring manager( screen| review| interview)?|technical (screen|interview|assessment|round)|(online )?assessment|coding (challenge|assessment)|take[- ]home|full[- ]loop( interview)?|on-?site( interview)?|virtual onsite|final (round|interview|interviews)|interviews?|interview loop|team match(ing)?|decision|final decision|offer( extended)?|hired|background check|start date|onboarding)$/i;
  const stageStatus = (t) => /^(application|applied|submitted|resume|under review|in review)/i.test(t) ? "Applied" : /^(decision|final decision)$/i.test(t) ? "Waiting" : /^(offer|hired|background check|start date|onboarding)/i.test(t) ? "Offer" : "Interviewing";
  function emphasis(el) {
    // How "highlighted" a label looks: colorful, bold, or marked active/current
    const cs = getComputedStyle(el);
    const m = (cs.color || "").match(/\d+(\.\d+)?/g) || [0, 0, 0];
    const [r, g, b] = m.slice(0, 3).map(Number), mx = Math.max(r, g, b), mn = Math.min(r, g, b);
    const sat = mx ? (mx - mn) / mx : 0;
    let score = sat * 2 + (parseInt(cs.fontWeight, 10) >= 600 ? 1 : 0);
    let a = el;
    for (let i = 0; a && i < 3; i++, a = a.parentElement) {
      if (a.getAttribute && (a.getAttribute("aria-current") && a.getAttribute("aria-current") !== "false")) score += 3;
      if (/(^|[\s_-])(active|current|complete|completed|done|selected|is-active|is-current)([\s_-]|$)/i.test(typeof a.className === "string" ? a.className : "")) score += 2;
    }
    return Math.round(score * 10) / 10;
  }
  function stepperOf(card) {
    const leaves = [...card.querySelectorAll("*")].filter((el) => {
      if (hiddenText(el)) return false;
      const t = (el.textContent || "").replace(/\s+/g, " ").trim();
      return t && t.length < 40 && STAGE.test(t) && ![...el.children].some((c) => (c.textContent || "").trim() === t);
    });
    const uniq = []; leaves.forEach((el) => { const t = el.textContent.replace(/\s+/g, " ").trim(); if (!uniq.some((u) => u.t === t)) uniq.push({ el, t, e: emphasis(el) }); });
    if (uniq.length < 3) return null;
    const scores = [...new Set(uniq.map((u) => u.e))];
    const texts = new Set(uniq.map((u) => u.t.toLowerCase()));
    if (scores.length < 2) return { known: false, texts };              // all look the same — can't tell which stage is current
    const top = Math.max(...scores), lit = uniq.filter((u) => u.e === top);
    if (lit.length === uniq.length) return { known: false, texts };
    const current = lit[lit.length - 1].t;                              // last highlighted stage = where you are
    return { known: true, stage: current, status: stageStatus(current), texts };
  }

  function lines(el) {
    if (lineCache.has(el)) return lineCache.get(el);
    const out = []; let cur = "";
    const flush = () => { const t = cur.replace(/\s+/g, " ").trim(); if (t) out.push(t); cur = ""; };
    (function walk(n) {
      n.childNodes.forEach((c) => {
        if (c.nodeType === 3) { cur += c.nodeValue; return; }
        if (c.nodeType !== 1 || /^(SCRIPT|STYLE|NOSCRIPT|SVG|TEMPLATE)$/.test(c.tagName)) return;
        const cs = getComputedStyle(c);
        if (cs.display === "none" || cs.visibility === "hidden" || hiddenText(c)) return;
        if (c.tagName === "BR") { flush(); return; }
        const block = BLOCKISH.test(cs.display);
        if (block) flush(); else cur += " ";
        walk(c);
        if (block) flush(); else cur += " ";
      });
    })(el);
    flush();
    lineCache.set(el, out);
    return out;
  }
  const JUNK = /^(view( job| application| details)?|withdraw( application)?|apply( now)?|details|more|less|share|save|delete|message|\+\d+ more|job id|req(uisition)? id|status|date|location|actions?)$/i;
  const ANY_STATUS_G = new RegExp(ANY_STATUS.source, "gi");
  const FILLER = /\b(on|date|status|application|applications|your|the|was|has|been|is|at|for|of|to|by|this|job|position|candidate|scheduled|pending|stage|step|currently)\b|[:\-–|•·()]/gi;
  // A line is "just a status" if nothing meaningful is left after removing status words ("Applied Scientist" stays a title).
  function statusOnly(l) {
    if (!ANY_STATUS.test(l)) return false;
    const rest = l.replace(ANY_STATUS_G, " ").replace(FILLER, " ").trim().split(/\s+/).filter((w) => /[a-z]{2}/i.test(w));
    return rest.length < 2;
  }
  function looksLikeRole(l) {
    if (l.length < 4 || l.length > 140) return false;
    if (statusOnly(l)) return false;
    if (ID_RE.test(l) || JUNK.test(l) || dateOf(l)) return false;
    if (/^[\d\s,./:-]+$/.test(l)) return false;
    if (/,\s*[A-Z]{2}\b|united states|\bremote\b|\bhybrid\b|\bon-?site\b|, usa?$|^usa?$/i.test(l) && l.split(" ").length <= 6) return false;
    return /[A-Za-z]{3}/.test(l);
  }

  function findCards() {
    lineCache = new WeakMap();
    // 1) Anchors: small elements that show a status or a job ID
    const anchors = [];
    document.querySelectorAll("body *").forEach((el) => {
      if (el.children.length > 4 || el.closest("#job-saver-badge,nav,header,footer,[role=tablist]")) return;
      const t = (el.textContent || "").trim();
      NOT_STATUS.lastIndex = 0;
      if (!t || t.length > 120 || NOT_STATUS.test(t) || hiddenText(el)) return;
      if ((ANY_STATUS.test(t) || ID_RE.test(t)) && !el.closest("thead")) anchors.push(el);
    });
    if (!anchors.length) return [];
    // 2) For every ancestor, count how many different children hold an anchor
    const kids = new Map();
    anchors.forEach((a) => {
      let child = a, p = a.parentElement, depth = 0;
      while (p && p !== document.documentElement && depth < 14) {
        if (!kids.has(p)) kids.set(p, new Set());
        kids.get(p).add(child);
        child = p; p = p.parentElement; depth++;
      }
    });
    // 3) A list container has 2+ multi-line children that each hold an anchor and look alike
    const cands = [];
    kids.forEach((set, p) => {
      const arr = [...set];
      if (arr.length < 2) return;
      const multi = arr.filter((c) => lines(c).length >= 2).length / arr.length;
      const tag = arr[0].tagName, same = arr.filter((c) => c.tagName === tag).length / arr.length;
      const withRole = arr.filter((c) => lines(c).some(looksLikeRole)).length / arr.length;
      if (multi >= 0.6 && same >= 0.6 && withRole >= 0.6) cands.push({ p, arr, n: arr.length });
    });
    cands.sort((a, b) => b.n - a.n);
    const chosen = [];
    cands.forEach((c) => { if (!chosen.some((x) => x.p.contains(c.p) || c.p.contains(x.p))) chosen.push(c); });
    let cards = chosen.flatMap((c) => c.arr);
    // 4) Only one application on the page: use the smallest ancestor of the status that also has a title
    if (!cards.length) {
      const a = anchors.find((x) => statusOf(x.textContent));
      let c = a;
      while (c && c.parentElement && !(lines(c).some(looksLikeRole) && lines(c).length >= 2) && (c.innerText || "").length < 800) c = c.parentElement;
      if (c && lines(c).some(looksLikeRole) && (c.innerText || "").length < 800) cards = [c];
    }
    return cards;
  }

  function scan(companyOverride) {
    const X = root.JobSaverExtract;
    const host = location.hostname;
    const linkedin = host.includes("linkedin.com");
    let pageCompany = (companyOverride || "").trim() || (X && X.companyForHost(host)) || "";
    if (!pageCompany) {
      const icims = host.match(/^(?:careers?|jobs)-([a-z0-9]+)\.icims\.com$/i);
      pageCompany = icims ? icims[1] : ((document.querySelector('meta[property="og:site_name"]') || {}).content || host.replace(/^(www|careers?|jobs|apply|recruiting)\./, "").split(".")[0]);
    }
    pageCompany = pageCompany ? pageCompany.charAt(0).toUpperCase() + pageCompany.slice(1) : "";
    const hint = tabHint();
    const out = [], seen = new Set();
    findCards().forEach((card) => {
      const ls = lines(card), text = ls.join("\n");
      const roleIdx = ls.findIndex(looksLikeRole);
      if (roleIdx < 0) return;
      const role = ls[roleIdx].slice(0, 160);
      const company = linkedin ? (ls.slice(roleIdx + 1).find(looksLikeRole) || pageCompany) : pageCompany;
      const idm = text.match(ID_RE);
      if (card.closest("thead") || card.querySelector("th")) return;
      const step = stepperOf(card);
      const notStage = (l) => !(step && (step.texts.has(l.toLowerCase()) || l.split(/\s{2,}|\s(?=[A-Z])/).every((x) => STAGE.test(x.trim()))));
      const usable = ls.filter((l, i) => i !== roleIdx && notStage(l));
      const label = usable.find((l) => l.length < 60 && statusOnly(l) && statusOf(l));
      let status = label ? statusOf(label) : statusOf(usable.filter((l) => l.split(/\s+/).length <= 8).join("\n"));
      let portalStatus = (label || usable.find((l) => l.length < 60 && ANY_STATUS.test(l) && statusOf(l)) || "").slice(0, 60);
      // A tracker's highlighted stage wins over generic words, unless the card clearly says rejected/withdrawn
      if (step && step.known && status !== "Rejected" && status !== "Offer") { status = step.status; portalStatus = "Stage: " + step.stage; }
      else if (step && !step.known && status === "Interviewing" && !label) status = "Applied";
      if (hint === "Rejected" && (!status || status === "Applied")) status = "Rejected";
      if (!status) status = "Applied";
      const dateLine = ls.find((l) => /applied|submitted|date/i.test(l) && dateOf(l)) || ls.find((l) => dateOf(l)) || "";
      const job = { company, role, jobIds: idm ? (idm[1] || idm[2]) : "", status, applied: dateOf(dateLine), portalStatus: portalStatus || (hint ? "Inactive tab" : "") };
      const k = (job.company + "|" + (job.jobIds || job.role)).toLowerCase();
      if (seen.has(k)) return;
      seen.add(k); out.push(job);
    });
    return out;
  }

  // ---------- Merge into saved jobs ----------
  // Keep "(University Grad)" etc. — it can be the only difference between two real roles
  const normRole = (s) => String(s || "").toLowerCase().replace(/[^a-z0-9]+/g, " ").replace(/\b(remote|hybrid|onsite|on site|usa?|united states)\b/g, "").replace(/\s+/g, " ").trim();
  const idsOf = (s) => String(s || "").split(/[,;\s/|]+/).map((x) => x.replace(/^linkedin/i, "")).filter((x) => /\d{4,}/.test(x)).map((x) => x.replace(/[^0-9a-z]/gi, "").toLowerCase());
  function sameJob(a, b) {
    if (String(a.company || "").toLowerCase().trim() !== String(b.company || "").toLowerCase().trim()) return false;
    const ia = idsOf(a.jobIds), ib = idsOf(b.jobIds);
    if (ia.length && ib.length) return ia.some((x) => ib.indexOf(x) >= 0);
    const ra = normRole(a.role), rb = normRole(b.role);
    // Same title, or one is the other plus a tiny suffix (e.g. a location) — not "Design" vs "Design Verification"
    if (!ra || !rb) return false;
    if (ra === rb) return true;
    const [sh, lo] = ra.length < rb.length ? [ra, rb] : [rb, ra];
    return sh.length >= 12 && lo.startsWith(sh) && sh.length / lo.length >= 0.85;
  }
  function moveForward(oldS, newS) {
    if (!newS || oldS === newS || oldS === "Offer" || oldS === "Rejected") return false;
    return (RANK[newS] != null ? RANK[newS] : -1) > (RANK[oldS] != null ? RANK[oldS] : -1);
  }
  function merge(jobs, found, sourceLabel) {
    jobs = jobs.slice();
    let added = 0; const updated = [];
    const stamp = iso(new Date());
    found.forEach((f) => {
      const i = jobs.findIndex((j) => sameJob(j, f));
      if (i < 0) {
        const job = {
          company: f.company, role: f.role, jobIds: f.jobIds || "", status: f.status, source: "Cold",
          contact: "", resume: "", applied: f.applied || "", followUp: "",
          notes: "Imported from " + (sourceLabel || f.company + " applications page") + (f.portalStatus ? " · portal status: " + f.portalStatus : ""),
          synced: false
        };
        job.key = (job.company + "|" + (job.jobIds || job.role)).toLowerCase();
        jobs.push(job); added++;
        return;
      }
      const j = jobs[i];
      const patch = {};
      if (moveForward(j.status, f.status)) patch.status = f.status;
      if (!j.applied && f.applied) patch.applied = f.applied;
      if (!j.jobIds && f.jobIds) patch.jobIds = f.jobIds;
      if (!Object.keys(patch).length) return;
      if (patch.status) patch.history=[...(j.history||[]),{from:j.status,to:patch.status,at:new Date().toISOString()}];
      if (patch.status) patch.notes = (j.notes ? j.notes + "\n" : "") + stamp + ": portal shows “" + (f.portalStatus || f.status) + "” → " + f.status;
      jobs[i] = Object.assign({}, j, patch, { synced: false });
      if (patch.status) updated.push(j.company + " — " + j.role + " → " + f.status);
    });
    return { jobs, added, updated };
  }

  root.JobSaverAppList = { isListPage, scan, merge, statusOf, dateOf, sameJob, moveForward, RANK, ANY_STATUS, ID_RE, STATUS_RULES };
  if (typeof module !== "undefined") module.exports = root.JobSaverAppList;
})(typeof self !== "undefined" ? self : globalThis);
