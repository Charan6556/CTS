// CTS dashboard extras: theme picker, People (contacts + referrals), Interviews, Check statuses,
// resume performance, and the Referral / Interviews sections in each job's panel.
(function () {
  "use strict";
  const C = self.CTS, TH = self.CTSThemes, ST = self.CTSStore;
  const { h, $, fmt, today, daysSince, isOpen, replied, pct, toast } = Object.assign({ pct: (a, b) => (b ? Math.round((100 * a) / b) : 0) }, C);
  const ASK = ["", "Asked", "Agreed", "Submitted", "Declined"];
  const STAGES = ["Recruiter screen", "Hiring manager", "Technical", "Take-home", "Onsite / final", "Offer call", "Other"];
  const initials = (n) => String(n || "?").split(/\s+/).filter(Boolean).slice(0, 2).map((x) => x[0].toUpperCase()).join("");
  const contactName = (id) => (C.contacts.find((c) => c.id === id) || {}).name || "";

  // ---------- More menu items ----------
  $("backupNowBtn").addEventListener("click", async () => {
    const r = await (self.CTSWeb || chrome).runtime.sendMessage({ type: "cts-backup-now" });
    toast(r && r.saved ? "Backed up to Downloads › " + r.saved[0] : r && r.skipped === "empty" ? "Nothing to back up yet" : "Backup failed — check Chrome download settings");
  });
  $("shortcutsBtn").addEventListener("click", () => (self.CTSWeb || chrome).tabs.create({ url: "chrome://extensions/shortcuts" }));

  // ---------- People (contacts + referral asks) ----------
  function asksFor(cid) { return C.jobs.filter((j) => j.referral && j.referral.contactId === cid && j.referral.status); }
  function staleAsks() { return C.jobs.filter((j) => j.referral && j.referral.status === "Asked" && daysSince(j.referral.date) >= 7); }
  C.addTab("people", (p) => {
    const nudges = staleAsks();
    if (nudges.length) p.appendChild(h("div", { class: "nudge" }, h("b", null, "Nudge: "), nudges.map((j) => contactName(j.referral.contactId) + " (" + j.company + ", asked " + daysSince(j.referral.date) + " days ago)").join(" · "), " — a short, polite follow-up is fine after a week."));
    p.appendChild(h("div", { class: "bar-row" }, h("p", { class: "takeaway", style: { margin: 0 } }, "Referrals get far more replies than cold applications. Track who you asked and where it stands."), h("button", { class: "btn", onclick: () => openContact(null) }, "+ Add person")));
    const grid = h("div", { class: "people-grid" });
    const list = C.contacts.slice().sort((a, b) => (b.lastContact || "").localeCompare(a.lastContact || ""));
    if (!list.length) grid.appendChild(h("div", { class: "empty" }, "No people yet. Add engineers, recruiters and alumni you talk to — then link them to jobs as referrals."));
    list.forEach((c, i) => {
      const asks = asksFor(c.id);
      const ago = c.lastContact ? daysSince(c.lastContact) : null;
      grid.appendChild(h("article", { class: "person", style: { "--i": i }, onclick: () => openContact(c.id) },
        h("div", { class: "hd" }, h("span", { class: "avatar" }, initials(c.name)), h("div", null, h("div", { class: "nm" }, c.name || "—"), h("div", { class: "sub2" }, [c.role, c.company].filter(Boolean).join(" · ") || "—"))),
        h("div", { class: "sub2" }, (c.howMet ? "Met: " + c.howMet + " · " : "") + (ago == null ? "Not contacted yet" : "Last contact " + (ago === 0 ? "today" : ago + " day(s) ago"))),
        asks.length ? h("div", { class: "asks" }, asks.map((j) => h("div", { class: "ask" }, h("span", null, j.company + " — " + j.role), h("span", { class: "st st-" + j.referral.status }, j.referral.status)))) : null));
    });
    p.appendChild(grid);
  });

  function openContact(id) {
    const c = id ? C.contacts.find((x) => x.id === id) : { id: ST.uid("c"), name: "", company: "", role: "", howMet: "", link: "", lastContact: "", notes: "" };
    if (!c) return;
    const d = $("drawer"); d.textContent = "";
    const f = {};
    const field = (k, label, el, full) => { f[k] = el; el.value = c[k] || ""; return h("label", { class: full ? "full" : null }, label, el); };
    const msg = h("div", { class: "msg" });
    const linked = asksFor(c.id);
    const del = h("button", { class: "btn danger", onclick: async () => {
      if (del.textContent !== "Click again to delete") { del.textContent = "Click again to delete"; setTimeout(() => (del.textContent = "Delete"), 3000); return; }
      C.contacts = C.contacts.filter((x) => x.id !== c.id);
      C.jobs = C.jobs.map((j) => (j.referral && j.referral.contactId === c.id ? Object.assign({}, j, { referral: null }) : j));
      await C.persist("Deleted"); C.closeDrawer();
    } }, "Delete");
    d.append(
      h("div", { class: "dh" }, h("div", null, h("p", { class: "eyebrow" }, "Person"), h("h2", null, c.name || "New person")), h("button", { class: "x", "aria-label": "Close", onclick: C.closeDrawer }, "×")),
      h("div", { class: "dgrid" },
        field("name", "Name", h("input")), field("company", "Company", h("input")),
        field("role", "Role", h("input")), field("howMet", "How you met", h("input", { placeholder: "Career fair, LinkedIn, alumni…" })),
        field("link", "LinkedIn / email", h("input")), field("lastContact", "Last contact", h("input", { type: "date" })),
        field("notes", "Notes", h("textarea", { style: { minHeight: "80px" } }), true)),
      h("div", { style: { marginTop: "8px" } }, h("button", { class: "btn ghost small", onclick: () => { f.lastContact.value = today(); } }, "I contacted them today")),
      h("div", { class: "dsec" }, h("h3", null, "Referral asks"),
        linked.length ? h("div", { class: "asks" }, linked.map((j) => h("div", { class: "ask" }, h("a", { style: { cursor: "pointer", textDecoration: "underline" }, onclick: () => C.openDrawer(j.key) }, j.company + " — " + j.role), h("span", { class: "st st-" + j.referral.status }, j.referral.status + (j.referral.date ? " · " + fmt(j.referral.date) : ""))))) : h("p", { class: "sub" }, "Link this person from a job's panel (Referral section).")),
      msg,
      h("div", { class: "dbar" }, id ? del : h("span"), h("div", { style: { display: "flex", gap: "8px" } }, h("button", { class: "btn ghost", onclick: C.closeDrawer }, "Cancel"), h("button", { class: "btn", onclick: async () => {
        const patch = {}; Object.keys(f).forEach((k) => (patch[k] = f[k].value.trim()));
        if (!patch.name) { msg.textContent = "Add a name."; return; }
        const nc = Object.assign({}, c, patch);
        C.contacts = id ? C.contacts.map((x) => (x.id === id ? nc : x)) : C.contacts.concat([nc]);
        await C.persist("Saved " + nc.name); C.closeDrawer();
      } }, "Save"))));
    d.setAttribute("aria-hidden", "false"); d.classList.add("open"); $("scrim").classList.add("open"); d.scrollTop = 0;
  }

  // ---------- Job panel: Referral + Interviews sections ----------
  C.addDrawer((j) => {
    const r = j.referral || {};
    const who = h("select", null, h("option", { value: "" }, "— nobody —"), C.contacts.slice().sort((a, b) => a.name.localeCompare(b.name)).map((c) => h("option", { value: c.id, selected: r.contactId === c.id }, c.name + (c.company ? " (" + c.company + ")" : ""))));
    const st = h("select", null, ASK.map((x) => h("option", { value: x, selected: (r.status || "") === x }, x || "—")));
    const el = h("div", { class: "dsec" }, h("h3", null, "Referral"),
      h("div", { class: "dgrid" }, h("label", null, "Who", who), h("label", null, "Ask status", st)),
      h("p", { class: "sub", style: { color: "var(--muted)", fontSize: ".8rem", margin: "6px 0 0" } }, r.date ? "Last change " + fmt(r.date) + (r.status === "Asked" && daysSince(r.date) >= 7 ? " — waiting " + daysSince(r.date) + " days, consider a nudge." : "") : "Add people in the People tab, then link them here."));
    return { el, patch: () => {
      if (!who.value && !st.value) return { referral: null };
      const changed = who.value !== (r.contactId || "") || st.value !== (r.status || "");
      const out = { referral: { contactId: who.value, status: st.value, date: changed ? today() : r.date || today() } };
      if (st.value === "Submitted" || st.value === "Agreed") out.source = "Referral";
      return out;
    } };
  });

  C.addDrawer((j) => {
    let rows = (j.interviews || []).map((x) => Object.assign({}, x));
    const box = h("div", { class: "dlist" });
    function draw() {
      box.textContent = "";
      rows.forEach((x, i) => {
        const stage = h("select", { onchange: (e) => (x.stage = e.target.value) }, STAGES.map((s) => h("option", { value: s, selected: x.stage === s }, s)));
        const date = h("input", { type: "datetime-local", value: x.date || "", onchange: (e) => (x.date = e.target.value) });
        const who = h("input", { value: x.who || "", placeholder: "Interviewer(s)", oninput: (e) => (x.who = e.target.value) });
        const qs = h("textarea", { placeholder: "Questions they asked — one per line", oninput: (e) => (x.questions = e.target.value) }); qs.value = x.questions || "";
        const notes = h("textarea", { placeholder: "Notes: how it went, what to prepare next", oninput: (e) => (x.notes = e.target.value) }); notes.value = x.notes || "";
        box.appendChild(h("div", { class: "drow" }, h("label", null, "Stage", stage), h("label", null, "When", date), h("label", null, "With", who),
          h("button", { class: "btn ghost small", title: "Remove", onclick: () => { rows.splice(i, 1); draw(); } }, "×"),
          h("label", { class: "full" }, "Questions", qs), h("label", { class: "full" }, "Notes", notes)));
      });
    }
    draw();
    const el = h("div", { class: "dsec" }, h("h3", null, "Interviews"), box,
      h("button", { class: "btn ghost small", style: { marginTop: "8px" }, onclick: () => { rows.push({ id: ST.uid("iv"), stage: rows.length ? "Technical" : "Recruiter screen", date: "", who: "", questions: "", notes: "" }); draw(); } }, "+ Add interview"));
    return { el, patch: (cur) => {
      const clean = rows.filter((x) => x.date || x.who || x.questions || x.notes || x.stage);
      const out = { interviews: clean };
      if (clean.length && !(j.interviews || []).length && !["Offer", "Rejected", "Interviewing"].includes(j.status)) out._status = "Interviewing";
      return out;
    } };
  });

  // ---------- Interviews tab ----------
  let qFilter = "";
  C.addTab("interviews", (p) => {
    const all = [];
    C.jobs.forEach((j) => (j.interviews || []).forEach((x) => all.push({ j, x })));
    const now = new Date().toISOString().slice(0, 16);
    const upcoming = all.filter((a) => a.x.date && a.x.date >= now.slice(0, 10)).sort((a, b) => a.x.date.localeCompare(b.x.date));
    const past = all.filter((a) => !a.x.date || a.x.date < now.slice(0, 10)).sort((a, b) => String(b.x.date).localeCompare(String(a.x.date)));
    const card = (a, i, isPast) => {
      const d = a.x.date ? new Date(a.x.date) : null;
      return h("article", { class: "iv" + (isPast ? " past" : ""), style: { "--i": i }, onclick: () => C.openDrawer(a.j.key) },
        h("div", { class: "when" }, d ? [d.toLocaleString(undefined, { month: "short" }), h("b", null, String(d.getDate())), d.toLocaleTimeString(undefined, { hour: "numeric", minute: "2-digit" })] : "no date"),
        h("div", null, h("div", { class: "co" }, a.j.company + " — " + (a.x.stage || "Interview")), h("div", { class: "sub2", style: { color: "var(--muted)", fontSize: ".84rem" } }, a.j.role + (a.x.who ? " · with " + a.x.who : ""))),
        h("span", { class: "pill s-" + a.j.status.replace(/\s/g, "") }, a.j.status));
    };
    const grid = h("div", { class: "grid2" });
    grid.append(
      h("div", { class: "card" }, h("h2", null, "Upcoming"), upcoming.length ? h("div", { class: "iv-list" }, upcoming.map((a, i) => card(a, i))) : h("p", { class: "sub" }, "No interviews scheduled. Add them from a job's panel → Interviews.")),
      h("div", { class: "card" }, h("h2", null, "Past"), past.length ? h("div", { class: "iv-list" }, past.slice(0, 12).map((a, i) => card(a, i, true))) : h("p", { class: "sub" }, "Nothing yet.")));
    p.appendChild(grid);
    // Question bank across every company
    const qs = [];
    all.forEach((a) => String(a.x.questions || "").split("\n").map((q) => q.trim()).filter(Boolean).forEach((q) => qs.push({ q, co: a.j.company, stage: a.x.stage, date: a.x.date })));
    const bank = h("div", { class: "qbank" });
    const drawBank = () => { bank.textContent = ""; const f = qFilter.toLowerCase(); const shown = qs.filter((x) => !f || (x.q + " " + x.co).toLowerCase().includes(f)); if (!shown.length) bank.appendChild(h("p", { class: "sub" }, qs.length ? "No questions match." : "Questions you log in each interview collect here — your own prep list.")); shown.forEach((x) => bank.appendChild(h("div", { class: "q" }, x.q, h("small", null, x.co + " · " + (x.stage || "") + (x.date ? " · " + fmt(x.date.slice(0, 10)) : ""))))); };
    drawBank();
    p.appendChild(h("div", { class: "card", style: { marginTop: "14px" } }, h("div", { class: "bar-row" }, h("h2", { style: { margin: 0 } }, "Question bank (" + qs.length + ")"), h("input", { placeholder: "Filter questions…", value: qFilter, style: { maxWidth: "260px" }, oninput: (e) => { qFilter = e.target.value; drawBank(); } })), bank));
  });

  // ---------- Check statuses: only portals with open applications ----------
  C.addTab("statuses", (p) => {
    const portals = Object.values(C.portals || {});
    const openJobs = C.jobs.filter((j) => isOpen(j) && j.status !== "Planned");
    const byCo = {};
    openJobs.forEach((j) => { const k = String(j.company || "").toLowerCase(); (byCo[k] = byCo[k] || []).push(j); });
    const rows = [], usedCos = new Set();
    portals.forEach((pt) => {
      const k = String(pt.company || "").toLowerCase();
      const n = (byCo[k] || []).length;
      usedCos.add(k);
      rows.push({ pt, n, age: daysSince(String(pt.lastChecked || "").slice(0, 10)) });
    });
    const need = rows.filter((r) => r.n > 0).sort((a, b) => (b.age || 0) - (a.age || 0));
    const done = rows.filter((r) => r.n === 0);
    const unknown = Object.keys(byCo).filter((k) => !usedCos.has(k)).map((k) => ({ co: byCo[k][0].company, n: byCo[k].length }));
    const stale = need.filter((r) => r.age == null || r.age >= 3);
    p.appendChild(h("div", { class: "bar-row" },
      h("p", { class: "takeaway", style: { margin: 0 } }, "Only portals where you still have open applications. Closed jobs (Rejected / Offer) are skipped. Open a portal and CTS updates statuses as the page loads."),
      stale.length ? h("button", { class: "btn", onclick: () => { stale.forEach((r) => (self.CTSWeb || chrome).tabs.create({ url: r.pt.url, active: false })); toast("Opened " + stale.length + " portal(s) in background tabs"); } }, "Open " + stale.length + " due (3+ days)") : null));
    const list = h("div", { class: "list" });
    need.forEach((r, i) => list.appendChild(h("div", { class: "portal", style: { "--i": i } },
      h("div", null, h("div", { class: "co" }, r.pt.company + " · " + r.n + " open"), h("div", { style: { color: "var(--muted)", fontSize: ".8rem" } }, r.pt.host)),
      h("span", { class: "age" + (r.age == null || r.age >= 3 ? " old" : "") }, r.age == null ? "never checked" : r.age === 0 ? "checked today" : "checked " + r.age + " day(s) ago"),
      h("button", { class: "btn ghost small", onclick: () => (self.CTSWeb || chrome).tabs.create({ url: r.pt.url }) }, "Open ↗"))));
    unknown.forEach((u, i) => list.appendChild(h("div", { class: "portal none", style: { "--i": need.length + i } },
      h("div", null, h("div", { class: "co" }, u.co + " · " + u.n + " open"), h("div", { style: { color: "var(--muted)", fontSize: ".8rem" } }, "No applications page saved yet — open it once (or scan / screenshot it) and CTS will remember it.")),
      h("span"), h("span"))));
    if (!need.length && !unknown.length) list.appendChild(h("div", { class: "empty" }, "No open applications to check. 🎯"));
    p.appendChild(list);
    if (done.length) p.appendChild(h("p", { class: "sub", style: { color: "var(--muted)", marginTop: "12px" } }, "Skipped (nothing open): " + done.map((r) => r.pt.company).join(", ")));
  });

  // ---------- Insights: resume performance ----------
  C.addInsight((card) => {
    const SUB = ["Applied", "Referred", "Interviewing", "Offer", "Waiting", "Rejected"];
    const by = {};
    C.jobs.filter((j) => SUB.includes(j.status)).forEach((j) => { const k = j.resume || "(not recorded)"; by[k] = by[k] || { n: 0, rep: 0, iv: 0 }; by[k].n++; if (replied(j)) by[k].rep++; if (j.status === "Interviewing" || j.status === "Offer") by[k].iv++; });
    const keys = Object.keys(by).sort((a, b) => by[b].n - by[a].n);
    const best = keys.filter((k) => k !== "(not recorded)" && by[k].n >= 5).sort((a, b) => by[b].rep / by[b].n - by[a].rep / by[a].n)[0];
    card("Resume performance", best ? best + " gets the most replies so far (" + pct(by[best].rep, by[best].n) + "%)." : "Record which resume you sent on each job. After ~5 per version you'll see which one works.",
      h("table", null, h("thead", null, h("tr", null, ["Resume", "Sent", "Replies", "Reply %", "Interviews", "Interview %"].map((t, i) => h("th", { style: { textAlign: i ? "right" : "left" } }, t)))),
        h("tbody", null, keys.map((k) => h("tr", null, h("td", null, k + (by[k].n < 5 ? " ·" : "")), h("td", { class: "num" }, by[k].n), h("td", { class: "num" }, by[k].rep), h("td", { class: "num" }, pct(by[k].rep, by[k].n) + "%"), h("td", { class: "num" }, by[k].iv), h("td", { class: "num" }, pct(by[k].iv, by[k].n) + "%"))))),
      h("p", { class: "sub", style: { marginTop: "8px", color: "var(--muted)" } }, "· = fewer than 5 sent; too early to judge."));
    // Referral funnel
    const asked = C.jobs.filter((j) => j.referral && j.referral.status);
    if (asked.length) card("Referral asks", null,
      ["Asked", "Agreed", "Submitted", "Declined"].map((s) => C.hbar(s, asked.filter((j) => j.referral.status === s).length, asked.length)));
  });

  // ---------- Tab counters ----------
  function counters() {
    const n = (id, v) => { const e = $(id); if (e) e.textContent = v ? String(v) : ""; };
    n("c-people", C.contacts.length);
    n("c-interviews", C.jobs.reduce((a, j) => a + (j.interviews || []).filter((x) => x.date && x.date.slice(0, 10) >= today()).length, 0));
    const portals = Object.values(C.portals || {});
    n("c-statuses", portals.filter((pt) => C.jobs.some((j) => isOpen(j) && j.status !== "Planned" && String(j.company).toLowerCase() === String(pt.company).toLowerCase()) && (daysSince(String(pt.lastChecked).slice(0, 10)) || 0) >= 3).length);
  }
  const origRender = C.renderView;
  C.onReady.push(counters); C.addRender(counters);
  (self.CTSWeb || chrome).storage.onChanged.addListener(() => setTimeout(counters, 60));
})();
