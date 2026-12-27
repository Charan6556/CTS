// Draws a match result: three independent results (eligibility · skill fit · confidence),
// then the evidence behind each. Used by the popup, the on-page badge, the dashboard and the profile test box.
(function (root) {
  function el(doc, tag, cls, text) { const e = doc.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; }
  const ELIG = { eligible: ["Eligible", "e-ok"], review: ["Needs review", "e-review"], blocked: ["Not eligible", "e-block"] };
  const CONF = { high: "High", medium: "Medium", low: "Low" };
  const STATUS_ICON = { met: "✓", mostly: "≈", partial: "½", missing: "✕", unknown: "?" };
  const fitClass = (r) => (r.score == null ? "v-mid" : r.score >= 60 ? "v-good" : r.score >= 40 ? "v-mid" : "v-bad");

  function render(box, r, opts) {
    const doc = box.ownerDocument; opts = opts || {};
    box.textContent = "";
    if (!r.eligibility) { box.appendChild(el(doc, "p", "fv-muted", "Re-score this job to see the new breakdown.")); return; }

    // Three results, side by side
    const head = el(doc, "div", "fv-head");
    head.appendChild(el(doc, "span", "fv-score", r.score == null ? "?" : String(r.score)));
    const right = el(doc, "div", "fv-hr");
    right.appendChild(el(doc, "span", "fv-pill " + fitClass(r), r.fitLabel));
    const trio = el(doc, "div", "fv-trio");
    const e = ELIG[r.eligibility.status];
    trio.appendChild(el(doc, "span", "fv-tag " + e[1], e[0]));
    trio.appendChild(el(doc, "span", "fv-tag c-" + r.confidence.level, CONF[r.confidence.level] + " confidence"));
    right.appendChild(trio);
    const s = r.summary || {};
    const bits = [];
    if (s.mandatory && s.mandatory.n) bits.push("must-haves " + s.mandatory.met + "/" + s.mandatory.n);
    if (s.duty && s.duty.n) bits.push("duties " + s.duty.met + "/" + s.duty.n);
    if (s.preferred && s.preferred.n) bits.push("preferred " + s.preferred.met + "/" + s.preferred.n);
    right.appendChild(el(doc, "span", "fv-parts", bits.join(" · ") || "no recognizable requirements"));
    head.appendChild(right);
    box.appendChild(head);

    // Eligibility flags with the sentence they came from
    const flags = (r.flags || []).slice().sort((a, b) => ({ block: 0, risk: 1, info: 2, good: 3 }[a.type] - { block: 0, risk: 1, info: 2, good: 3 }[b.type]));
    if (flags.length) {
      const ul = el(doc, "ul", "fv-flags");
      flags.forEach((f) => {
        const li = el(doc, "li", "f-" + (f.type === "info" ? "info" : f.type));
        li.appendChild(el(doc, "b", null, f.type === "block" ? "✕" : f.type === "risk" ? "!" : f.type === "info" ? "i" : "✓"));
        const body = el(doc, "span");
        body.appendChild(doc.createTextNode(f.text));
        if (f.evidence && f.evidence !== f.text) body.appendChild(el(doc, "q", "fv-quote", f.evidence));
        li.appendChild(body); ul.appendChild(li);
      });
      box.appendChild(ul);
    }
    if (r.role && r.role.match !== "unknown") box.appendChild(el(doc, "p", "fv-line", "Role: " + r.role.text));

    // Resume pick
    if (r.resumePick && r.resumePick.ranking && r.resumePick.ranking.length) {
      const p = el(doc, "div", "fv-send");
      p.appendChild(doc.createTextNode("Resume: "));
      p.appendChild(el(doc, "b", null, r.resumePick.noClearWinner ? "No clear winner" + (r.resumePick.best ? " (closest: " + r.resumePick.best + ")" : "") : r.resumePick.name));
      const ul = el(doc, "ul", "fv-reasons"); r.resumePick.reasons.forEach((x) => ul.appendChild(el(doc, "li", null, x)));
      p.appendChild(ul); box.appendChild(p);
    }

    // Don't claim (truthfulness warning — shown next to the requirement)
    if (r.dontClaim && r.dontClaim.length) {
      const d = el(doc, "details", "fv-group fv-warn"); d.open = true;
      d.appendChild(el(doc, "summary", null, "Don't claim (" + r.dontClaim.length + ")"));
      const ul = el(doc, "ul");
      r.dontClaim.forEach((x) => { const li = el(doc, "li"); li.appendChild(el(doc, "b", null, x.label + (x.req ? " · must-have" : x.kind === "preferred" ? " · preferred" : ""))); li.appendChild(el(doc, "q", "fv-quote", x.evidence)); ul.appendChild(li); });
      d.appendChild(ul); box.appendChild(d);
    }

    // Interactive requirement explorer. Filters affect this result only.
    const explorer = el(doc, "div", "fv-explorer");
    const controls = el(doc, "div", "fv-controls");
    controls.setAttribute("role", "group"); controls.setAttribute("aria-label", "Filter requirements");
    let mode = "all";
    const count = el(doc, "span", "fv-filter-count"); count.setAttribute("aria-live", "polite");
    const applyFilter = () => {
      let shown = 0;
      explorer.querySelectorAll(".rq").forEach((row) => {
        row.hidden = mode === "gaps" ? !["missing", "partial", "mostly"].includes(row.dataset.status) : mode === "met" ? row.dataset.status !== "met" : false;
        if (!row.hidden) shown++;
      });
      explorer.querySelectorAll("details").forEach((d) => { d.hidden = ![...d.querySelectorAll(".rq")].some((row) => !row.hidden); if (mode !== "all") d.open = true; });
      controls.querySelectorAll("button[data-mode]").forEach((b) => b.setAttribute("aria-pressed", String(b.dataset.mode === mode)));
      count.textContent = shown + " requirement" + (shown === 1 ? "" : "s");
    };
    [["all", "All"], ["gaps", "Gaps & basics"], ["met", "Met"]].forEach(([value, title]) => {
      const b = el(doc, "button", "fv-filter", title); b.type = "button"; b.dataset.mode = value;
      b.addEventListener("click", () => { mode = value; applyFilter(); }); controls.appendChild(b);
    });
    controls.appendChild(count);
    const expand = el(doc, "button", "fv-filter", "Expand all"); expand.type = "button"; expand.setAttribute("aria-expanded", "false");
    expand.addEventListener("click", () => { const open = expand.getAttribute("aria-expanded") !== "true"; explorer.querySelectorAll("details").forEach((d) => d.open = open); expand.setAttribute("aria-expanded", String(open)); expand.textContent = open ? "Collapse all" : "Expand all"; });
    controls.appendChild(expand); box.appendChild(controls); box.appendChild(explorer);

    // Requirements, grouped by kind, each with status and original text
    const KINDS = [["mandatory", "Must-haves"], ["duty", "Duties"], ["preferred", "Preferred"]];
    KINDS.forEach(([k, title], i) => {
      const reqs = (r.requirements || []).filter((u) => u.kind === k && u.groups.length);
      if (!reqs.length) return;
      const d = el(doc, "details", "fv-group");
      if (opts.open || (k === "mandatory")) d.open = true;
      const met = reqs.filter((u) => u.status === "met" || u.status === "mostly").length;
      d.appendChild(el(doc, "summary", null, title + " (" + met + "/" + reqs.length + " met)"));
      const ul = el(doc, "ul", "fv-reqs");
      reqs.forEach((u) => {
        const li = el(doc, "li", "rq rq-" + u.status); li.dataset.status = u.status;
        li.appendChild(el(doc, "b", "rq-i", STATUS_ICON[u.status]));
        const body = el(doc, "div");
        const chips = el(doc, "div", "rq-chips");
        u.groups.forEach((g, gi) => {
          if (gi) chips.appendChild(el(doc, "span", "rq-and", "and"));
          const c = el(doc, "span", "rq-chip " + (g.credit >= 1 ? "ok" : g.credit > 0 ? "part" : "no") + (g.tool ? " tool" : ""));
          c.textContent = g.options.join(" or ") + (g.via ? " ← " + g.via : g.credit > 0 && g.credit < 1 && g.by ? " (basics)" : "");
          c.title = g.via ? "You know " + g.via + " — same kind of tool" : g.tool ? "Tool — counts less than a skill" : "";
          chips.appendChild(c);
        });
        body.appendChild(chips);
        body.appendChild(el(doc, "div", "rq-text", u.text));
        if ((u.unrecognized || []).length) body.appendChild(el(doc, "div", "rq-review", "Check unfamiliar wording: " + u.unrecognized.join(" · ")));
        li.appendChild(body); ul.appendChild(li);
      });
      d.appendChild(ul); explorer.appendChild(d);
    });
    applyFilter();

    // Matches with proof
    if (r.matches && r.matches.length) {
      const d = el(doc, "details", "fv-group"); if (opts.open) d.open = true;
      d.appendChild(el(doc, "summary", null, "Proof from your projects (" + r.matches.filter((m) => m.proof).length + ")"));
      const ul = el(doc, "ul");
      r.matches.filter((m) => m.proof).slice(0, 8).forEach((m) => ul.appendChild(el(doc, "li", null, m.label + " — " + m.proof)));
      if (!ul.children.length) ul.appendChild(el(doc, "li", "fv-muted", "Add project lines to your profile to see proof here."));
      d.appendChild(ul); box.appendChild(d);
    }

    // Confidence reasons
    const c = el(doc, "details", "fv-group");
    c.appendChild(el(doc, "summary", null, "Why " + CONF[r.confidence.level].toLowerCase() + " confidence"));
    const cu = el(doc, "ul"); r.confidence.reasons.forEach((x) => cu.appendChild(el(doc, "li", null, x)));
    (r.confidence.unrecognized || []).forEach((x) => cu.appendChild(el(doc, "li", "fv-muted", "Not recognized: " + x)));
    c.appendChild(cu); box.appendChild(c);
  }

  const CSS = `
.fv-controls{display:flex;align-items:center;flex-wrap:wrap;gap:5px;margin:14px 0 8px}
.fv-filter{font:inherit;font-size:11px;cursor:pointer;background:var(--surface,var(--bg));color:var(--ink);border:1px solid var(--line);border-radius:20px;padding:5px 9px}
.fv-filter[aria-pressed="true"]{background:var(--accent);border-color:var(--accent);color:white}
.fv-filter:focus-visible{outline:2px solid var(--accent);outline-offset:2px}
.fv-filter-count{font-size:10px;color:var(--muted);margin:0 4px}
.fv-explorer [hidden]{display:none!important}
.rq-review{color:var(--warn);font-size:11px;margin-top:4px}

.fv-head{display:flex;align-items:center;gap:12px;margin-bottom:8px}
.fv-score{font-family:"Bodoni Moda","Bodoni 72",Didot,Georgia,serif;font-size:40px;line-height:1;font-weight:500;font-variant-numeric:lining-nums tabular-nums;min-width:44px}
.fv-hr{display:grid;gap:4px}
.fv-pill{justify-self:start;border:1px solid currentColor;border-radius:2px;padding:1px 8px;font-size:10px;font-weight:700;text-transform:uppercase;letter-spacing:.12em}
.v-good{color:var(--accent)}.v-mid{color:var(--ink)}.v-bad{color:var(--muted)}
.fv-trio{display:flex;flex-wrap:wrap;gap:4px}
.fv-tag{font-size:10px;font-weight:600;padding:1px 7px;border:1px solid var(--line);border-radius:2px;letter-spacing:.04em}
.e-ok{color:var(--good);border-color:var(--good)}.e-review{color:var(--warn);border-color:var(--warn)}.e-block{color:#fff;background:var(--bad);border-color:var(--bad)}
.c-high{color:var(--ink)}.c-medium{color:var(--warn)}.c-low{color:var(--bad)}
.fv-parts{font-family:"JetBrains Mono",ui-monospace,Menlo,monospace;font-size:10px;color:var(--muted)}
.fv-flags{list-style:none;margin:0 0 8px;padding:0;display:grid;gap:5px;font-size:12px}
.fv-flags li{display:flex;gap:6px;align-items:baseline}
.fv-flags b{font-family:"JetBrains Mono",ui-monospace,monospace;width:12px;flex:none;text-align:center}
.f-block{color:var(--bad)}.f-risk{color:var(--warn)}.f-good{color:var(--good)}.f-info{color:var(--muted)}
.fv-quote{display:block;color:var(--muted);font-size:11px;margin-top:2px;padding-left:8px;border-left:2px solid var(--line);quotes:"“" "”"}
.fv-line{margin:0 0 6px;font-size:12px;color:var(--muted)}
.fv-send{margin:0 0 6px;font-size:12px}
.fv-reasons{margin:2px 0 0;padding-left:16px;color:var(--muted);font-size:11px}
.fv-muted{color:var(--muted)}
.fv-group{border-top:1px solid var(--line);padding:5px 0;font-size:12px}
.fv-group summary{cursor:pointer;font-size:10px;text-transform:uppercase;letter-spacing:.14em;color:var(--muted);font-weight:600}
.fv-group ul{margin:4px 0 0;padding-left:16px}
.fv-warn summary{color:var(--bad)}
.fv-reqs{list-style:none;padding-left:0!important;display:grid;gap:6px}
.rq{display:flex;gap:8px;align-items:flex-start}
.rq-i{font-family:"JetBrains Mono",ui-monospace,monospace;width:14px;flex:none;text-align:center}
.rq-met .rq-i,.rq-mostly .rq-i{color:var(--good)}.rq-partial .rq-i{color:var(--warn)}.rq-missing .rq-i{color:var(--bad)}
.rq-chips{display:flex;flex-wrap:wrap;gap:3px;align-items:center}
.rq-chip{font-size:11px;padding:0 6px;border:1px solid var(--line);border-radius:2px}
.rq-chip.ok{border-color:var(--good);color:var(--good)}.rq-chip.part{border-color:var(--warn);color:var(--warn)}.rq-chip.no{border-color:var(--bad);color:var(--bad)}
.rq-chip.tool{border-style:dashed}
.rq-and{font-size:10px;color:var(--muted)}
.rq-text{font-size:11px;color:var(--muted);margin-top:2px}
`;
  root.JobSaverFitView = { render, CSS };
})(typeof self !== "undefined" ? self : globalThis);
