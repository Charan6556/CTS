// Reads company, role, job ID and the job description text from the page.
// Shared by capture.js (runs on job sites) and the popup (any page you open it on).
(function (root) {
  const txt = (el) => (el && el.textContent ? el.textContent.replace(/\s+/g, " ").trim() : "");
  const meta = (p) => { const m = document.querySelector('meta[property="' + p + '"], meta[name="' + p + '"]'); return m ? (m.content || "").trim() : ""; };

  const COMPANY_BY_HOST = [
    [/qualcomm/, "Qualcomm"], [/metacareers/, "Meta"], [/amazon\.jobs/, "Amazon"], [/apple\.com/, "Apple"],
    [/intel\./, "Intel"], [/nvidia\./, "NVIDIA"], [/hpe\./, "HPE"], [/amd\./, "AMD"], [/broadcom\./, "Broadcom"],
    [/marvell\./, "Marvell"], [/cadence\./, "Cadence"], [/synopsys\./, "Synopsys"], [/micron\./, "Micron"]
  ];
  const DESC = [
    ".jobs-description__content", ".jobs-box__html-content", "#job-details",
    '[data-automation-id="jobPostingDescription"]',
    ".job__description", "#content .body", "#app_body #content",
    '[data-qa="job-description"]', ".posting-page .section-wrapper",
    ".ashby-job-posting-right-pane", '[class*="_descriptionText"]',
    ".iCIMS_JobContent", '[class*="position-job-description"]', '[class*="job-description"]', '[class*="jobDescription"]',
    '[class*="JobDescription"]', "#job-description", ".job-description", '[itemprop="description"]',
    "article", "main"
  ];

  function companyForHost(host) {
    for (const [re, name] of COMPANY_BY_HOST) if (re.test(host)) return name;
    if (/myworkday(jobs|site)\.com/.test(host)) return host.split(".")[0];
    return "";
  }

  function job() {
    const host = location.hostname;
    let company = "", role = "", jobId = "";
    if (host.includes("linkedin.com")) {
      role = txt(document.querySelector(".job-details-jobs-unified-top-card__job-title, .jobs-unified-top-card__job-title, .t-24.job-details-jobs-unified-top-card__job-title, .top-card-layout__title, .jobs-details-top-card__job-title"));
      company = txt(document.querySelector(".job-details-jobs-unified-top-card__company-name, .jobs-unified-top-card__company-name, .topcard__org-name-link, .top-card-layout__second-subline a"));
      const m = location.href.match(/currentJobId=(\d+)|\/jobs\/view\/(\d+)/);
      if (m) jobId = "LinkedIn " + (m[1] || m[2]);
    } else if (/myworkday(jobs|site)\.com/.test(host)) {
      role = txt(document.querySelector('[data-automation-id="jobPostingHeader"]'));
      jobId = txt(document.querySelector('[data-automation-id="requisitionId"]')).replace(/^job requisition id\s*/i, "");
    } else if (host.includes("greenhouse.io") || host.includes("lever.co") || host.includes("ashbyhq.com")) {
      role = txt(document.querySelector(".posting-headline h2, .app-title, .job__title h1, h1"));
      company = meta("og:site_name") || (location.pathname.split("/")[1] || "");
    }
    if (!company) company = companyForHost(host);
    // Fallbacks, then a sanity check: a "title" like "Jobs", "Careers" or the company name is not a job title.
    const BAD = /^(jobs?|careers?|search|job search|home|apply|job details|my applications|sign in|linkedin)$/i;
    const fromTitle = () => {
      // "Role | Company | LinkedIn", "Role - Company - Workday", "Role at Company"
      const t = document.title.replace(/^\(\d+\)\s*/, "");
      let part = t.includes(" | ") ? t.split(" | ")[0] : t.split(/\s[–—-]\s(?=[^–—-]*$)/)[0]; // drop only the last " - Company" part
      part = part.replace(/\s+at\s+[^,]+$/, "").trim();
      return part && !BAD.test(part) ? part : "";
    };
    if (!role || BAD.test(role) || (company && role.toLowerCase() === company.toLowerCase())) {
      role = txt(document.querySelector(".top-card-layout__title, .job-details-jobs-unified-top-card__job-title h1, [data-test-job-title], [class*='job-title'], [class*='jobTitle'], [class*='JobTitle'], [itemprop='title'], .posting-headline h2, .job__title, .position-title"))
        || [...document.querySelectorAll("h1")].map(txt).find((t) => t && !BAD.test(t) && t.length < 140) || meta("og:title") || fromTitle();
    }
    if (BAD.test(role)) role = fromTitle() || role;
    if (!company) company = meta("og:site_name") || host.replace(/^(www|careers|jobs)\./, "").split(".")[0];

    if (!jobId) {
      const body = document.body ? document.body.innerText.slice(0, 20000) : "";
      const near = body.match(/(?:job\s*(?:requisition\s*)?id|req(?:uisition)?\s*(?:id|#|number)?|job\s*#)\s*[:#]?\s*([A-Z]{0,3}-?\d{4,})/i);
      const known = body.match(/\b(JR\d{6,}|R-?\d{5,7}|REQ-?\d{4,})\b/);
      jobId = near ? near[1] : known ? known[1] : "";
    }
    company = company ? company.charAt(0).toUpperCase() + company.slice(1) : "";
    return { company, role: role.slice(0, 200), jobIds: jobId, url: location.href };
  }

  // The exact text that gets scored AND saved, plus how it was found, so every screen shows the same result.
  const MAX = 20000;
  function description() {
    let text = "", source = "page", sel = "";
    for (const s of DESC) {
      let best = null;
      document.querySelectorAll(s).forEach((el) => { const t = el.innerText || ""; if (t.length > 300 && (!best || t.length > best.length)) best = t; });
      if (best) { text = best; source = s === "article" || s === "main" ? "main" : "block"; sel = s; break; }
    }
    if (!text) text = document.body ? document.body.innerText : "";
    const truncated = text.length > MAX;
    return { text: text.slice(0, MAX), truncated, source, selector: sel, chars: text.length, max: MAX };
  }

  root.JobSaverExtract = { job, description, companyForHost };
})(typeof self !== "undefined" ? self : globalThis);
