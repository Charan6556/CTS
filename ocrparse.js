// CTS screenshot parsing: turns OCR'd lines into application rows or a job post.
// Pure functions (no DOM), so they can be tested outside the browser.
(function (root) {
  const L = root.JobSaverAppList || (typeof require !== "undefined" ? require("./applist.js") : null);
  const ID = /\b((?:JR|R|REQ|REQ-|J)[-_ ]?\d{4,10}|\d{6,9})\b/i;
  const ROLE_WORD = /\b(engineer|engineering|designer|developer|scientist|intern|internship|architect|analyst|specialist|technician|manager|lead|associate|consultant|researcher|validation|verification|design|test|hardware|software|asic|rtl|soc|fpga|silicon|firmware|co-?op)\b/i;
  const HEADER = /\b(job title|job req|req(uisition)? ?(id|#)?|status|date submitted|date applied|applied on|action|location)\b/gi;
  // Stage names in progress trackers (Meta, Google, Amazon…) — a line of these is a tracker, not a job
  const STAGE_WORDS = /\b(application|applied|submitted|resume review|recruiter (conversation|screen|call)|phone screen|hiring manager( screen)?|technical (screen|interview|assessment)|(online )?assessment|take[- ]home|full[- ]loop( interview)?|on-?site( interview)?|final (round|interview)|interviews?|team match(ing)?|decision|offer)\b/gi;
  const NOISE = /^(you have no tasks|my applications|my tasks|interested in your next steps|active \(\d+\)|inactive \(\d+\)|search|sign out|home|profile|candidate home)/i;

  function cleanRole(s) {
    s = String(s || "").split(/\s{3,}/)[0].replace(/\s*[>›»★☆*]+\s*$/g, "");   // columns are separated by wide gaps — keep the first
    // Drop junk OCR'd from icons/buttons at the end ("vi", "we", "(.-", "]"), keep real tokens like "II", "ML", "Grad)"
    s = s.replace(/(\s+(?:[a-z]{1,3}|[^A-Za-z0-9\s()]{1,4}|\(?[.\-\])]{1,4}))+\s*$/, "");
    return String(s || "").replace(/[|•·•]+/g, " ").replace(/\s{2,}/g, " ").replace(/^[\s\-:,.]+|[\s\-:,.]+$/g, "").replace(/\s+(\+\+\+|\.\.\.|…|we\.|ooo|eee)$/i, "").trim();
  }
  function statusSpan(text) {
    // Find the status phrase and where it sits in the line
    if (!L) return null;
    const re = new RegExp(L.ANY_STATUS.source, "ig");
    let m, first = null, last = null;
    while ((m = re.exec(text))) { if (!first) first = m; last = m; }
    if (!first) return null;
    // Extend to a short status phrase (e.g. "No Longer Under Consideration", "Under Review")
    let s = first.index, e = last.index + last[0].length;
    const before = text.slice(0, s).match(/\b(no longer|not|under|in)\s*$/i);
    if (before) s -= before[0].length;
    return { s, e, text: text.slice(s, e).trim() };
  }
  function guessCompany(full) {
    // Company names must start with a capital letter (patterns are case-sensitive on the name on purpose)
    const N = "([A-Z][\\w&.\\-]+(?: [A-Z][\\w&.\\-]+){0,2})";
    const pats = [
      new RegExp("\\b[Cc]areers? (?:with|at) " + N),
      new RegExp("\\b(?:[Ww]orking at|[Ww]ork at|[Rr]oles at|[Jj]obs at|[Ll]ife at|[Jj]oin|[Ww]elcome to) " + N),
      new RegExp("^" + N + " (?:[Cc]areers|[Jj]obs|[Cc]andidate [Hh]ome)", "m"),
      /[Cc]ompany:\s*([A-Z][\w&.,\- ]{1,40})/
    ];
    for (const re of pats) { const m = full.match(re); if (m) return m[1].replace(/\s+(Start|Find|Apply|View|Sign|Learn|Search|See|Explore|Home|Blog|Podcasts|Teams|Jobs|Careers|Programs?|Menu|Log|Back)\b.*$/, "").replace(/\b(Inc|Technologies|Corporation|Corp|LLC|Ltd)\b\.?/g, "").replace(/[\s.,]+$/, "").trim(); }
    return "";
  }

  // lines: [{ text, conf }]  → { rows, company }
  // Works for three layouts:
  //   table rows   "Role | ID | Status | Date" on one line          (Workday, NXP, Taleo)
  //   title first  "Role" then "Applied Oct 9 • City"               (Meta, Greenhouse, LinkedIn)
  //   date first   "Submitted - Oct 14" then "Role >"               (Apple)
  // Each OCR line is split into screen columns (wide gaps), so sidebars and buttons don't mix into titles.
  const YNOW = new Date().getFullYear();
  const LIST_PAGE = /my applications|your roles|submissions|candidate home|application status|my submissions|applied jobs|job applications|applications\b/i;
  const TAB_WORD = /^(active|inactive|archived|closed|past|current|open|all|submissions|favorites|withdrawn applications)\s*(\(?\d+\)?)?\s*[@®©ⓘi]?\s*$/i;
  function sigOf(text) {
    const idm = text.match(ID);
    let st = null;
    if (idm) { const off = text.indexOf(idm[0]) + idm[0].length, x = statusSpan(text.slice(off)); if (x) st = { s: x.s + off, e: x.e + off, text: x.text }; }
    else { const x = statusSpan(text); if (x && !(x.s === 0 && ROLE_WORD.test(text.slice(x.e, x.e + 40)))) st = x; }
    let date = L ? L.dateOf(text) : "";
    if (date) { const y = +date.slice(0, 4); if (y < YNOW - 3 || y > YNOW + 1) date = ""; }
    const id = idm && /\d{5,}/.test(idm[1]) ? idm[1].replace(/\s+/g, "") : "";
    if (!st && !date && !id) return null;
    return { id, date, status: st ? L.statusOf(st.text) || "" : "", label: st ? st.text : "", st, idm };
  }
  const isStageOnly = (t) => { STAGE_WORDS.lastIndex = 0; const hits = (t.match(STAGE_WORDS) || []).length; return hits >= 1 && t.replace(STAGE_WORDS, "").replace(/[^a-z]/gi, "").length < 6; };
  function roleLike(t) {
    const w = t.split(/\s+/).length;
    if (w < 2 || w > 14 || !ROLE_WORD.test(t) || isStageOnly(t)) return false;
    if (/\b(you|your|you've|we|our|marked|favorites)\b/i.test(t)) return false;   // sentences, not titles
    if (/^various locations|^locations?\b/i.test(t)) return false;
    return true;
  }
  function parseList(lines, full, opts) {
    opts = opts || {};
    const entries = [], rows = [];
    function mk(role, sg, conf) {
      const status = sg.status || "Applied";
      return { role, jobIds: sg.id || "", status: opts.inactive && status === "Applied" ? "Rejected" : status, portalStatus: sg.label || "", applied: sg.date || "", conf: Math.round(conf) };
    }
    lines.forEach((ln) => {
      const raw = String(ln.text || "").trim();
      if (!raw || NOISE.test(raw)) return;
      if ((raw.match(HEADER) || []).length >= 2) return;                            // table header
      const stageHits = (raw.match(STAGE_WORDS) || []).length;
      if (stageHits >= 2 && raw.replace(STAGE_WORDS, "").replace(/[^a-z]/gi, "").length < 12) return;   // tracker row
      const segs = raw.split(/\s{3,}/).map((x) => x.trim()).filter(Boolean);
      // Table row: a title and its ID/date on the same line
      const roleSeg = segs.find((x) => roleLike(cleanRole(x)) && !sigOf(x));
      const rest = segs.filter((x) => x !== roleSeg).join("   ");
      const lineSig = rest ? sigOf(rest) : null;
      if (roleSeg && lineSig && (lineSig.id || lineSig.date)) { rows.push(mk(cleanRole(roleSeg), lineSig, ln.conf)); return; }
      // Title and signal run together in one segment ("Senior CPU Architect JR2001111 | No Longer… | 08/15/2026")
      for (const x of segs) {
        const sg = sigOf(x);
        if (!sg || !(sg.id || sg.date)) continue;
        const cut = Math.min(...[sg.idm ? x.indexOf(sg.idm[0]) : Infinity, sg.st ? sg.st.s : Infinity, sg.date ? x.search(/\b(jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*\.?\s+\d|\b\d{1,2}\/\d{1,2}\//i) : Infinity].filter((v) => v >= 0));
        const inlineRole = cleanRole(isFinite(cut) ? x.slice(0, cut) : "");
        if (roleLike(inlineRole)) { const rs = segs.filter((y) => y !== x).join("   "), more = rs ? sigOf(rs) : null; rows.push(mk(inlineRole, more ? { id: sg.id || more.id, date: sg.date || more.date, status: sg.status || more.status, label: sg.label || more.label } : sg, ln.conf)); return; }
      }
      segs.forEach((x) => {
        if (TAB_WORD.test(x)) return;                                               // sidebar / tab labels: "Active", "Archived (3)"
        const sg = sigOf(x);
        if (sg) entries.push({ type: "sig", sig: sg, conf: ln.conf });
        else { const r = cleanRole(x); if (roleLike(r)) entries.push({ type: "role", role: r, conf: ln.conf }); }
      });
    });
    // Merge back-to-back signals ("Submitted - Oct 14" + the "Submitted" button) into one
    const merged = [];
    entries.forEach((e) => {
      const last = merged[merged.length - 1];
      if (e.type === "sig" && last && last.type === "sig") { const a = last.sig, b = e.sig; last.sig = { id: a.id || b.id, date: a.date || b.date, status: a.status === "Rejected" || b.status === "Rejected" ? "Rejected" : a.status || b.status, label: a.label || b.label }; last.conf = Math.min(last.conf, e.conf); }
      else merged.push(Object.assign({}, e));
    });
    // When the page has dates/IDs, a "signal" without one is just a sidebar or tracker word ("Active", "Technical screen")
    const anchored = merged.some((e) => e.type === "sig" && (e.sig.id || e.sig.date));
    const list = merged.filter((e) => e.type === "role" || !anchored || e.sig.id || e.sig.date);
    // Which comes first on this page: the title or the date?
    const firstSig = list.findIndex((e) => e.type === "sig"), firstRole = list.findIndex((e) => e.type === "role");
    const dateFirst = firstSig >= 0 && firstRole >= 0 && firstSig < firstRole;
    let pendingRole = null, pendingSig = null;
    list.forEach((e) => {
      if (dateFirst) {
        if (e.type === "sig") pendingSig = e;
        else if (pendingSig) { rows.push(mk(e.role, pendingSig.sig, Math.min(e.conf, pendingSig.conf))); e.used = true; pendingSig = null; }
      } else {
        if (e.type === "role") pendingRole = e;
        else if (pendingRole) { rows.push(mk(pendingRole.role, e.sig, Math.min(e.conf, pendingRole.conf))); pendingRole.used = true; pendingRole = null; }
      }
    });
    // Safety net: clearly an applications page, titles found, but dates/statuses unreadable → list titles, date blank
    // Titles with no readable date: shown for review (unticked if other rows were read fine)
    const hadRows = rows.length > 0;
    if (LIST_PAGE.test(full)) list.filter((e) => e.type === "role" && !e.used && !rows.some((r) => r.role === e.role)).forEach((e) => rows.push({ role: e.role, jobIds: "", status: "Applied", portalStatus: "date not readable", applied: "", conf: Math.min(60, Math.round(e.conf)), guess: true, include: !hadRows }));
    const out = [];
    rows.filter((r) => !isStageOnly(r.role) && !/^(application|applied|submitted)\s+(recruiter|on\b|-|\d)/i.test(r.role)).forEach((r) => { if (!out.some((o) => (r.jobIds && o.jobIds === r.jobIds) || (!r.jobIds && o.role === r.role))) out.push(r); });
    return { rows: out, company: guessCompany(full), titles: list.filter((e) => e.type === "role").length };
  }

  // Job post: guess title and company from the top of the text.
  function parsePost(full) {
    const lines = String(full || "").split(/\n+/).map((x) => x.trim()).filter(Boolean);
    let role = "", company = "";
    for (const l of lines.slice(0, 12)) {
      const w = l.split(/\s+/).length;
      if (!role && ROLE_WORD.test(l) && w >= 2 && w <= 12 && !/[.!?]$/.test(l) && !/^(about|responsibilities|requirements|qualifications|job|company)/i.test(l)) role = cleanRole(l.replace(/\s+[-–|]\s+.*$/, ""));
    }
    const co = full.match(/company:\s*([A-Z][\w&.,\- ]{1,40})/i) || full.match(/^([A-Z][\w&.\-]+(?: [A-Z][\w&.\-]+)?)\s*[·•|-]\s*[A-Z][a-z]+/m) || full.match(/\bat ([A-Z][\w&.\-]+(?: [A-Z][\w&.\-]+)?)[,.]/);
    if (co) company = co[1].replace(/\b(Inc|Technologies|Corporation|Corp|LLC|Ltd)\b\.?/g, "").replace(/[\s.,]+$/, "").trim();
    if (!company) company = guessCompany(full);
    return { role, company };
  }

  // Decide what the screenshot shows
  function classify(lines, full) {
    const list = parseList(lines, full);
    const looksList = list.rows.length >= 2 || (list.rows.length >= 1 && /my applications|candidate home|application status|my submissions|applied jobs|your roles|submissions|applications/i.test(full));
    return looksList ? "list" : "post";
  }

  const api = { parseList, parsePost, classify, guessCompany, cleanRole };
  root.CTSOcrParse = api;
  if (typeof module !== "undefined") module.exports = api;
})(typeof self !== "undefined" ? self : globalThis);
