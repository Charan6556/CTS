// CTS Screenshot tab: drop / paste / upload a screenshot (or use "Screenshot this tab" in the popup).
// Reads it on your computer with Tesseract (no AI, no network), then either:
//   • an applications list → editable review table → Import (adds new, only moves statuses forward)
//   • a job post           → scores it in the Fit lab
(function () {
  "use strict";
  const C = self.CTS, P = self.CTSOcrParse, L = self.JobSaverAppList;
  const { h, $, toast } = C;
  const STATUSES = ["Planned", "Reached out", "Applied", "Referred", "Waiting", "Interviewing", "Offer", "Rejected"];
  let worker = null, workerLoading = null, state = null;   // state: { img, url, text, lines, kind, list, post, progress, conf }

  function loadScript(src) { return new Promise((res, rej) => { const s = document.createElement("script"); s.src = src; s.onload = res; s.onerror = rej; document.head.appendChild(s); }); }
  async function getWorker(onProgress) {
    if (worker) return worker;
    if (!workerLoading) workerLoading = (async () => {
      if (!self.Tesseract) await loadScript("vendor/tesseract/tesseract.min.js");
      const base = (self.CTSWeb || chrome).runtime.getURL("vendor/");
      worker = await self.Tesseract.createWorker("eng", 1, {
        workerPath: base + "tesseract/worker.min.js", corePath: base + "tesseract/", langPath: base + "tessdata",
        workerBlobURL: false, gzip: true, cacheMethod: "none",
        logger: (m) => { if (state && m.progress != null) { state.progress = m.progress; state.phase = m.status; paintProgress(); } }
      });
      await worker.setParameters({ preserve_interword_spaces: "1" });
      return worker;
    })();
    return workerLoading;
  }

  // Make the screenshot easy to read: enlarge small images, grayscale, stretch contrast, flip dark mode to light.
  function loadImg(src) { return new Promise((res, rej) => { const i = new Image(); i.onload = () => res(i); i.onerror = rej; i.src = src; }); }
  // mode: "auto" (enlarge to ~2400px, grayscale, contrast), "big" (enlarge more + sharpen), "bw" (black & white)
  async function prepare(src, mode) {
    const img = await loadImg(src);
    const target = mode === "big" ? 3200 : 2400;
    const scale = Math.max(1, Math.min(4, target / img.naturalWidth));
    const w = Math.round(img.naturalWidth * scale), hh = Math.round(img.naturalHeight * scale);
    const cv = document.createElement("canvas"); cv.width = w; cv.height = hh;
    const g = cv.getContext("2d", { willReadFrequently: true });
    g.imageSmoothingEnabled = true; g.imageSmoothingQuality = "high";
    g.drawImage(img, 0, 0, w, hh);
    const d = g.getImageData(0, 0, w, hh), px = d.data, n = w * hh;
    const lum = new Float32Array(n); let sum = 0;
    for (let i = 0; i < n; i++) { const v = 0.299 * px[i * 4] + 0.587 * px[i * 4 + 1] + 0.114 * px[i * 4 + 2]; lum[i] = v; sum += v; }
    const dark = sum / n < 110;                                   // dark-mode page → invert
    if (dark) for (let i = 0; i < n; i++) lum[i] = 255 - lum[i];
    if (mode === "big") {                                         // unsharp mask: crisper small gray text
      const blur = new Float32Array(n);
      for (let y = 1; y < hh - 1; y++) for (let x = 1; x < w - 1; x++) { const i = y * w + x; blur[i] = (lum[i] * 4 + lum[i - 1] + lum[i + 1] + lum[i - w] + lum[i + w]) / 8; }
      for (let i = 0; i < n; i++) lum[i] = Math.max(0, Math.min(255, lum[i] + 1.2 * (lum[i] - (blur[i] || lum[i]))));
    }
    const hist = new Uint32Array(256); for (let i = 0; i < n; i++) hist[lum[i] | 0]++;
    let lo = 0, hi = 255, acc = 0; for (; lo < 255 && (acc += hist[lo]) < n * 0.01; lo++); acc = 0; for (; hi > 0 && (acc += hist[hi]) < n * 0.01; hi--);
    const span = Math.max(1, hi - lo), mid = lo + span * 0.62;
    for (let i = 0; i < n; i++) { let v = mode === "bw" ? (lum[i] < mid ? 0 : 255) : ((lum[i] - lo) * 255) / span; px[i * 4] = px[i * 4 + 1] = px[i * 4 + 2] = v; }
    g.putImageData(d, 0, 0);
    return cv;
  }

  async function readImage(src, origin) {
    state = { img: src, origin: origin || "", progress: 0, phase: "loading OCR engine", text: "" };
    C.setTab("capture");
    try {
      const w = await getWorker();
      // Try up to four versions of the image; keep the one that finds the most applications (then highest confidence)
      const tries = [["auto"], ["big"], ["original"], ["bw"]];
      let best = null;
      for (const [mode] of tries) {
        state.phase = mode === "original" ? "reading original" : "reading (" + mode + ")";
        const input = mode === "original" ? src : await prepare(src, mode);
        const d = (await w.recognize(input)).data;
        const ls = (d.lines || []).map((l) => ({ text: l.text, conf: l.confidence }));
        const parsed = P.parseList(ls, d.text || ""), n = parsed.rows.filter((r) => r.applied || r.jobIds).length;
        const score = n * 100 + (d.confidence || 0);
        if (!best || score > best.score) best = { data: d, score, n };
        if (n >= 1 && n >= parsed.titles && (d.confidence || 0) >= 75) break;   // every title has its date — stop early
        if (mode === "big" && !best.n && P.classify(ls, d.text || "") === "post" && (d.confidence || 0) >= 80) break;   // a clean job post
      }
      const data = best.data;
      state.text = data.text || "";
      state.conf = Math.round(data.confidence || 0);
      state.lines = (data.lines || []).map((l) => ({ text: l.text, conf: l.confidence }));
      state.kind = P.classify(state.lines, state.text);
      state.inactive = false;
      state.list = P.parseList(state.lines, state.text);
      state.post = P.parsePost(state.text);
      state.done = true;
    } catch (e) { console.error(e); state.error = "Couldn't read this image. Try a sharper, full-size screenshot."; }
    if (C.tab === "capture") C.renderView();
    self.__ctsShotCount = (self.__ctsShotCount || 0) + 1;      // lets automated tests know a read finished
  }

  function paintProgress() {
    const bar = document.getElementById("ocrBar"), ph = document.getElementById("ocrPhase");
    if (bar) bar.style.width = Math.round((state.progress || 0) * 100) + "%";
    if (ph) ph.textContent = (state.phase || "") + " · " + Math.round((state.progress || 0) * 100) + "%";
  }

  function fileToDataUrl(file) { return new Promise((res) => { const r = new FileReader(); r.onload = () => res(r.result); r.readAsDataURL(file); }); }
  async function takeFile(file) { if (!file || !/^image\//.test(file.type)) { toast("That isn't an image."); return; } readImage(await fileToDataUrl(file), "upload"); }

  // Paste anywhere on the dashboard
  document.addEventListener("paste", (e) => {
    if (/INPUT|TEXTAREA/.test(document.activeElement.tagName)) return;
    const item = [...(e.clipboardData || {}).items || []].find((i) => i.type.startsWith("image/"));
    if (item) { e.preventDefault(); takeFile(item.getAsFile()); }
  });

  // ---------- The tab ----------
  C.addTab("capture", (p) => {
    const input = h("input", { type: "file", accept: "image/*", hidden: true, onchange: (e) => takeFile(e.target.files[0]) });
    const drop = h("div", { class: "drop", onclick: () => input.click(),
      ondragover: (e) => { e.preventDefault(); drop.classList.add("over"); }, ondragleave: () => drop.classList.remove("over"),
      ondrop: (e) => { e.preventDefault(); drop.classList.remove("over"); takeFile(e.dataTransfer.files[0]); } },
      h("h3", null, "Drop a screenshot"), h("p", { class: "sub", style: { margin: 0 } }, "or click to upload · or press Ctrl+V / ⌘V to paste · or use “Screenshot this tab” in the popup"),
      h("p", { class: "sub", style: { margin: "6px 0 0", color: "var(--muted)" } }, "Works with “My applications” pages (imports every row) and job posts (scores the role). Read on your computer — nothing is uploaded."), input);
    p.appendChild(drop);
    if (!state) return;

    const wrap = h("div", { class: "shot-wrap" });
    const imgBox = h("div", { class: state.done ? "" : "scan-line" }, h("img", { src: state.img, alt: "Your screenshot" }));
    const side = h("div", { class: "card" });
    wrap.append(imgBox, side); p.appendChild(wrap);

    if (state.error) { side.appendChild(h("p", { class: "msg" }, state.error)); return; }
    if (!state.done) {
      side.append(h("h2", null, "Reading…"), h("div", { class: "progress" }, h("span", { id: "ocrBar" })), h("p", { class: "sub", id: "ocrPhase" }, "loading OCR engine"),
        h("p", { class: "sub", style: { color: "var(--muted)" } }, "First time takes a few seconds while the reader loads."));
      setTimeout(paintProgress, 0);
      return;
    }

    const modeSeg = h("div", { class: "seg", style: { maxWidth: "320px", marginBottom: "12px" } },
      [["list", "Applications list"], ["post", "Job post"]].map(([k, l]) => h("button", { "aria-pressed": String(state.kind === k), onclick: () => { state.kind = k; C.renderView(); } }, l)));
    side.append(h("div", { class: "bar-row", style: { marginBottom: "6px" } }, h("h2", { style: { margin: 0 } }, state.kind === "list" ? "Applications found" : "Job post"), h("span", { class: "sub", style: { color: "var(--muted)" } }, "OCR confidence " + state.conf + "%")), modeSeg);

    if (state.conf < 75) side.appendChild(h("p", { class: "nudge", style: { margin: "0 0 10px" } }, h("b", null, "Hard to read: "), "this screenshot is small or blurry. For best results take it at 100% browser zoom, or use “Screenshot this tab” in the popup. Check highlighted rows."));
    if (state.kind === "list") drawList(side); else drawPost(side);
  });

  function drawList(side) {
    const rows = state.list.rows;
    const company = h("input", { value: state.list.company || "", placeholder: "Company (required)" });
    const inactive = h("input", { type: "checkbox" }); inactive.checked = !!state.inactive;
    inactive.addEventListener("change", () => { state.inactive = inactive.checked; rows.forEach((r) => { if (inactive.checked && r.status === "Applied") { r.status = "Rejected"; r._fromInactive = true; } else if (!inactive.checked && r._fromInactive) { r.status = "Applied"; r._fromInactive = false; } }); C.renderView(); });
    side.append(h("div", { class: "dgrid", style: { marginBottom: "10px" } }, h("label", null, "Company", company),
      h("label", { style: { display: "flex", gap: "8px", alignItems: "center", color: "var(--ink)", fontWeight: 500 } }, inactive, "These are from an Inactive / closed tab")));
    if (!rows.length) { side.appendChild(h("p", { class: "sub" }, "No application rows found. If this is a job post, switch to “Job post” above.")); return; }
    const tb = h("tbody");
    rows.forEach((r) => {
      if (r.include === undefined) r.include = true;
      const inc = h("input", { type: "checkbox" }); inc.checked = r.include; inc.addEventListener("change", () => (r.include = inc.checked));
      const role = h("input", { value: r.role, oninput: (e) => (r.role = e.target.value) });
      const id = h("input", { value: r.jobIds, style: { width: "110px" }, oninput: (e) => (r.jobIds = e.target.value) });
      const st = h("select", { onchange: (e) => (r.status = e.target.value) }, STATUSES.map((x) => h("option", { value: x, selected: r.status === x }, x)));
      const dt = h("input", { type: "date", value: r.applied, onchange: (e) => (r.applied = e.target.value) });
      tb.appendChild(h("tr", { class: r.conf < 75 ? "low" : null, title: r.conf < 75 ? "Low OCR confidence — check this row" : "" },
        h("td", null, inc), h("td", null, role), h("td", null, id), h("td", null, st, r.portalStatus ? h("div", { class: "cf" }, "“" + r.portalStatus + "”") : null), h("td", null, dt), h("td", { class: "cf" }, r.conf + "%")));
    });
    const msg = h("div", { class: "msg" });
    side.append(h("div", { class: "tbl-wrap", style: { overflowX: "auto" } }, h("table", { class: "rtable" }, h("thead", null, h("tr", null, ["", "Role", "Job ID", "Status", "Applied", "OCR"].map((t) => h("th", null, t)))), tb)),
      h("p", { class: "sub", style: { color: "var(--muted)", fontSize: ".8rem" } }, "Highlighted rows were hard to read — check them. Existing jobs aren't duplicated; their status only moves forward."),
      msg,
      h("div", { class: "dbar" }, h("button", { class: "btn ghost", onclick: () => { state = null; C.renderView(); } }, "Discard"), h("button", { class: "btn", onclick: async () => {
        const co = company.value.trim();
        if (!co) { msg.textContent = "Add the company name first."; company.focus(); return; }
        const pick = rows.filter((r) => r.include && r.role.trim());
        if (!pick.length) { msg.textContent = "Nothing selected."; return; }
        const found = pick.map((r) => ({ company: co, role: r.role.trim(), jobIds: r.jobIds.trim(), status: r.status, applied: r.applied, portalStatus: r.portalStatus || "screenshot" }));
        const res = L.merge(C.jobs, found, co + " screenshot");
        C.jobs = res.jobs.map((j) => (j.key ? j : Object.assign({}, j, { key: C.keyOf(j) })));
        await C.persist();
        toast("Imported " + res.added + ", updated " + res.updated.length + " from the screenshot");
        state = null; C.setTab("pipeline");
      } }, "Import " + rows.length + " row(s)")));
  }

  function drawPost(side) {
    const co = h("input", { value: state.post.company || "" }), ro = h("input", { value: state.post.role || "" });
    const tx = h("textarea", { style: { minHeight: "200px", fontFamily: "var(--mono)", fontSize: ".78rem" } }); tx.value = state.text;
    side.append(h("div", { class: "dgrid" }, h("label", null, "Company", co), h("label", null, "Job title", ro)),
      h("label", { style: { marginTop: "10px" } }, "Text read from the screenshot (fix anything wrong)", tx),
      h("p", { class: "sub", style: { color: "var(--muted)", fontSize: ".8rem" } }, "Tip: for long posts, take two screenshots and paste the second one's text at the end."),
      h("div", { class: "dbar" }, h("button", { class: "btn ghost", onclick: () => { state = null; C.renderView(); } }, "Discard"),
        h("button", { class: "btn", onclick: () => C.openLab({ company: co.value.trim(), role: ro.value.trim(), text: tx.value.slice(0, C.M.MAX_TEXT), meta: { source: "screenshot" } }) }, "Score it in Fit lab →")));
  }

  // Screenshot sent from the popup
  async function takePending() {
    try {
      const r = await (self.CTSWeb || chrome).storage.session.get("pendingShot");
      if (r.pendingShot && Date.now() - r.pendingShot.at < 5 * 60 * 1000) {
        await (self.CTSWeb || chrome).storage.session.remove("pendingShot");
        readImage(r.pendingShot.dataUrl, r.pendingShot.url);
      }
    } catch (e) {}
  }
  C.onReady.push(() => { if (location.hash === "#capture") takePending(); });
  self.CTSCapture = { readImage, takeFile, debug: () => state };
})();
