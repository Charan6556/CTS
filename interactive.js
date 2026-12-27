// CTS interaction layer. Uses existing local jobs; selection never changes a job.
(function () {
  "use strict";
  const C = self.CTS, { h, $ } = C;
  function focusHome() {
    const host = $("focusHome"); host.textContent = "";
    const active = C.jobs.filter(C.isOpen);
    const due = active.filter(C.isDue);
    const strong = active.filter((j) => { const r = C.fitOf(j); return r && r.score >= 80 && r.eligibility.status !== "blocked" && r.confidence.level !== "low"; });
    const review = active.filter((j) => { const r = C.fitOf(j); return !r || r.eligibility.status === "review" || r.confidence.level === "low"; });
    const date = new Intl.DateTimeFormat(undefined, { weekday: "long", month: "long", day: "numeric" }).format(new Date());
    const actions = [["strong", strong.length, "Strong fits", "Explore your best matches", "↗"], ["due", due.length, "Follow-ups due", "Keep the conversation moving", "↗"], ["review", review.length, "Need a closer look", "Check the evidence before applying", "↗"]];
    host.appendChild(h("div", { class: "focus-intro" }, h("span", { class: "focus-date" }, date), h("h2", null, "Your next ", h("em", null, "move.")), h("p", null, C.jobs.length ? "A little clarity for your job search. Find the right role, then take the next step." : "Your search, with a little more direction. Save a role to start building your pipeline."),
      h("div", { class: "focus-intro-actions" }, h("button", { class: "btn", onclick: () => C.setTab("lab") }, "Explore a job →"), h("button", { class: "text-action", onclick: () => C.setTab("board") }, "Open board ↗"))));
    const grid = h("div", { class: "focus-actions" });
    actions.forEach(([lens, n, title, sub, arrow], i) => grid.appendChild(h("button", { class: "focus-action", onclick: () => C.focusPipeline(lens), "aria-label": n + " " + title + ". " + sub },
      h("span", { class: "focus-index" }, "0" + (i + 1)), h("strong", null, String(n)), h("span", { class: "focus-action-title" }, title), h("small", null, sub), h("span", { class: "focus-arrow", "aria-hidden": "true" }, arrow))));
    host.appendChild(grid);
  }
  function renderDock() {
    const keys = C.compareKeys, dock = $("compareDock");
    dock.hidden = !keys.length || C.tab === "compare"; dock.textContent = "";
    $("c-compare").textContent = keys.length;
    if (!keys.length) return;
    dock.append(h("div", null, h("strong", null, keys.length + " of 3 selected"), h("small", null, "Compare fit, gaps and eligibility")),
      h("button", { class: "btn ghost small", onclick: C.clearCompare }, "Clear"),
      h("button", { class: "btn small", onclick: () => C.setTab("compare") }, "Compare jobs →"));
  }
  C.addTab("compare", (p) => {
    const selected = C.compareKeys.map((key) => C.jobs.find((j) => j.key === key)).filter(Boolean);
    p.appendChild(h("div", { class: "compare-heading" }, h("div", null, h("p", { class: "eyebrow" }, "A clearer choice"), h("h2", null, "See the trade-offs."), h("p", { class: "sub" }, "Choose up to three jobs in Pipeline to compare the evidence side by side.")),
      h("button", { class: "btn ghost", onclick: () => C.focusPipeline("all") }, "Choose jobs →")));
    if (!selected.length) {
      p.appendChild(h("div", { class: "compare-empty" }, h("div", { class: "compare-empty-icon", "aria-hidden": "true" }, "⇄"), h("h3", null, "Give your options some perspective."), h("p", null, "Select Compare on a job in your pipeline. Your saved jobs stay exactly where they are."), h("button", { class: "btn", onclick: () => C.focusPipeline("all") }, "Go to pipeline →")));
      return;
    }
    const wrap = h("div", { class: "compare-scroll", tabindex: 0, "aria-label": "Job comparison table; scroll horizontally on small screens" });
    const table = h("table", { class: "compare-table" });
    table.appendChild(h("caption", { class: "sr-only" }, "Comparison of selected jobs"));
    const head = h("tr", null, h("th", { scope: "col" }, "Your options"));
    selected.forEach((j) => head.appendChild(h("th", { scope: "col" },
      h("span", { class: "compare-company" }, j.company), h("span", { class: "compare-role" }, j.role),
      h("button", { class: "text-action", onclick: () => C.openDrawer(j.key) }, "Open job ↗"),
      h("button", { class: "remove-compare", "aria-label": "Remove " + j.company + " " + j.role + " from comparison", onclick: () => C.toggleCompare(j.key) }, "×"))));
    table.appendChild(h("thead", null, head));
    const body = h("tbody");
    const rows = [
      ["Skill fit", (j, r) => r ? h("div", { class: "compare-fit" }, C.ring(r, 62), h("div", null, h("strong", null, r.fitLabel), h("small", null, "Based on recognized requirements"))) : "No description saved"],
      ["Eligibility", (j, r) => r ? h("span", { class: "compare-badge " + r.eligibility.status }, r.eligibility.label) : "Not assessed"],
      ["Confidence", (j, r) => r ? h("span", { class: "conf " + r.confidence.level }, r.confidence.label) : "Not assessed"],
      ["Must-have gaps", (j, r) => { const gs = r ? r.gaps.filter((g) => g.req) : []; return !r ? "Not assessed" : gs.length ? h("div", { class: "compare-tags" }, gs.map((g) => h("span", null, g.label))) : "No recognized gaps"; }],
      ["Needs a closer look", (j, r) => { const flags = r ? r.flags.filter((f) => f.type === "risk" || f.type === "block") : []; const unknown = r ? r.confidence.unrecognized || [] : []; return !r ? "Add a description to assess this job" : flags.length || unknown.length ? h("ul", { class: "compare-notes" }, flags.map((f) => h("li", null, f.text)), unknown.map((x) => h("li", null, "Check wording: " + x))) : "No review items found"; }],
      ["Suggested resume", (j, r) => r ? r.resume || "No clear winner" : "Not assessed"],
      ["Next follow-up", (j) => j.followUp ? C.fmt(j.followUp) : "Not scheduled"],
      ["Application stage", (j) => j.status]
    ];
    rows.forEach(([label, get]) => body.appendChild(h("tr", null, h("th", { scope: "row" }, label), selected.map((j) => h("td", null, get(j, C.fitOf(j)))))));
    table.appendChild(body); wrap.appendChild(table); p.appendChild(wrap);
    p.appendChild(h("div", { class: "compare-foot" }, h("p", null, "A high fit score describes recognized skills. Read eligibility and confidence alongside it."), h("button", { class: "btn ghost small", onclick: C.clearCompare }, "Clear comparison")));
  });
  C.addRender(() => { focusHome(); renderDock(); });
  C.onReady.push(() => { focusHome(); renderDock(); });
  // Supports both synchronous and asynchronous storage adapters.
  if (C.profile) { focusHome(); renderDock(); }
})();
