// CTS — match engine v5. Runs fully on your computer: no AI, no network.
//
// Returns THREE independent results:
//   eligibility  eligible | review | blocked   (blocked only for an explicit, confidently parsed restriction)
//   fit          0–100 or null ("Unknown")       (how well your skills meet the requirements)
//   confidence   high | medium | low            (was enough reliable text extracted?)
//
// How it reads a job post:
//   1. Splits it into sections (mandatory / duties / preferred / boilerplate). "Requirements: UVM" keeps "UVM".
//   2. Splits each section into requirement sentences, keeping the original text.
//   3. Inside each requirement finds skills and keeps the logic: "Python or Rust" = one slot either fills,
//      "UVM and Python" = both needed, "Verilog/SystemVerilog" = either.
//   4. Degree + experience are read as paths: "BS + 3 yrs OR MS + 1 yr" = two alternatives. Separate
//      degree and experience bullets both apply.
//   5. Eligibility sentences are checked for negation first ("No clearance required" is not a restriction).
//      Every flag keeps the exact sentence it came from.
//   6. Tools of the same kind are treated as transferable (VCS ≈ Xcelium ≈ Questa) and count less than skills.
(function (root) {
  "use strict";

  // ---------- Skill dictionary ----------
  // kind: skill | lang | proto | tool | domain.  fam: tool family (tools in one family are transferable).
  // cs: aliases matched case-sensitively (ambiguous short words).  ctx: the sentence must also match this (e.g. "C").
  const D = [];
  const T = (label, kind, aliases, o) => D.push(Object.assign({ label, kind, aliases }, o || {}));
  // HDL / verification methodology
  T("SystemVerilog", "lang", ["systemverilog", "system verilog"]);
  T("Verilog", "lang", ["verilog"]);
  T("VHDL", "lang", ["vhdl"]);
  T("RTL design", "skill", ["rtl", "register transfer level", "rtl design", "rtl coding", "rtl development"]);
  T("UVM", "skill", ["uvm", "universal verification methodology"]);
  T("OVM", "skill", ["ovm"]);
  T("SVA", "skill", ["sva", "systemverilog assertions", "assertion-based verification", "assertion based verification", "assertions"]);
  T("Constrained-random verification", "skill", ["constrained-random", "constrained random", "crv"]);
  T("Functional coverage", "skill", ["functional coverage", "covergroup", "covergroups", "coverpoint", "coverpoints", "coverage-driven verification", "coverage driven verification"]);
  T("Code coverage", "skill", ["code coverage", "line coverage", "toggle coverage", "branch coverage"]);
  T("Coverage closure", "skill", ["coverage closure", "close coverage", "closing coverage", "coverage goals"]);
  T("Testbench development", "skill", ["testbench", "testbenches", "test bench", "test benches"]);
  T("Test planning", "skill", ["test plan", "test plans", "verification plan", "verification plans", "testplan"]);
  T("Scoreboards / reference models", "skill", ["scoreboard", "scoreboards", "reference model", "reference models", "golden model"]);
  T("Regression management", "skill", ["regression", "regressions"]);
  T("Formal verification", "skill", ["formal verification", "formal methods", "formal property verification", "fpv", "model checking", "formal tools"]);
  T("Gate-level simulation", "skill", ["gate-level simulation", "gate level simulation", "gls", "gate-level sim"]);
  T("Emulation", "skill", ["emulation", "hardware emulation"]);
  T("FPGA", "domain", ["fpga", "fpgas"]);
  T("Specman / e", "lang", ["specman", "e language"]);
  T("cocotb", "skill", ["cocotb"]);
  T("SystemC", "lang", ["systemc"]);
  T("High-level synthesis", "skill", ["high-level synthesis", "high level synthesis", "hls"]);
  // Implementation
  T("Logic synthesis", "skill", ["logic synthesis", "synthesis"]);
  T("Static timing analysis", "skill", ["static timing analysis", "STA", "timing analysis"], { cs: ["STA"] });
  T("Timing closure", "skill", ["timing closure", "closing timing"]);
  T("Place and route / physical design", "skill", ["place and route", "place-and-route", "p&r", "pnr", "physical design", "floorplanning", "floorplan", "gdsii", "clock tree synthesis", "CTS"], { cs: ["CTS"] });
  T("Low-power design", "skill", ["low-power design", "low power design", "low-power", "low power", "upf", "cpf", "power intent", "power gating", "clock gating", "multi-voltage"]);
  T("Power analysis", "skill", ["power analysis", "power estimation", "power optimization"]);
  T("CDC", "skill", ["cdc", "clock domain crossing", "clock-domain crossing", "clock domain crossings"]);
  T("RDC", "skill", ["rdc", "reset domain crossing"]);
  T("DFT", "skill", ["dft", "design for test", "design-for-test", "design for testability", "scan insertion", "scan chain", "scan chains", "atpg", "mbist", "bist"]);
  T("Lint", "skill", ["lint", "linting"]);
  // EDA tools (families are transferable)
  T("VCS", "tool", ["vcs"], { fam: "sim" });
  T("Xcelium", "tool", ["xcelium", "ncsim", "incisive", "irun"], { fam: "sim" });
  T("Questa / ModelSim", "tool", ["questa", "questasim", "modelsim"], { fam: "sim" });
  T("Verilator", "tool", ["verilator"], { fam: "sim" });
  T("Icarus / Riviera", "tool", ["icarus verilog", "iverilog", "riviera", "riviera-pro"], { fam: "sim" });
  T("Verdi", "tool", ["verdi"], { fam: "debug" });
  T("SimVision / DVE / Visualizer", "tool", ["simvision", "DVE", "visualizer", "gtkwave"], { fam: "debug", cs: ["DVE"] });
  T("Design Compiler", "tool", ["design compiler", "dc_shell", "fusion compiler"], { fam: "synth" });
  T("Genus", "tool", ["genus"], { fam: "synth" });
  T("Yosys", "tool", ["yosys"], { fam: "synth" });
  T("SpyGlass", "tool", ["spyglass"], { fam: "lint" });
  T("Questa CDC / Ascent / Meridian", "tool", ["questa cdc", "ascent lint", "real intent", "meridian cdc", "jasper cdc"], { fam: "lint" });
  T("JasperGold / VC Formal", "tool", ["jaspergold", "jasper gold", "vc formal", "questa formal"], { fam: "formal" });
  T("Innovus / ICC2", "tool", ["innovus", "icc2", "ic compiler"], { fam: "pnr" });
  T("PrimeTime / Tempus", "tool", ["primetime", "tempus"], { fam: "sta" });
  T("Palladium / ZeBu / Veloce", "tool", ["palladium", "zebu", "veloce"], { fam: "emu" });
  T("Vivado", "tool", ["vivado"], { fam: "fpga" });
  T("Quartus", "tool", ["quartus"], { fam: "fpga" });
  T("Libero / Radiant", "tool", ["libero", "lattice radiant"], { fam: "fpga" });
  T("Virtuoso", "tool", ["virtuoso"], { fam: "custom" });
  T("Spectre / HSPICE", "tool", ["spectre", "hspice", "spice"], { fam: "custom" });
  // Scripting / software
  T("Python", "lang", ["python"]);
  T("Perl", "lang", ["perl"]);
  T("Tcl", "lang", ["tcl"]);
  T("Shell scripting", "lang", ["shell scripting", "bash", "csh", "tcsh", "shell scripts", "shell script"]);
  T("C", "lang", ["C"], { cs: ["C"], ctx: /\b(program|language|languages|coding|code|software|firmware|embedded|scripting|python|perl|java|assembly|compiler)\b|c\+\+|\bc\s*\/|\/\s*c\b/i });
  T("C++", "lang", ["c++", "cpp"]);
  T("Make", "tool", ["makefile", "makefiles", "gnu make", "cmake"]);
  T("Git", "tool", ["git", "github", "gitlab", "perforce", "version control"], { fam: "src" });
  T("Linux / Unix", "skill", ["linux", "unix"]);
  T("MATLAB", "tool", ["matlab", "simulink"]);
  T("Java", "lang", ["java"]);
  T("JavaScript / TypeScript", "lang", ["javascript", "typescript"]);
  T("Rust", "lang", ["rust"]);
  T("Go", "lang", ["golang"]);
  T("SQL", "lang", ["sql", "postgresql", "mysql"]);
  T("React", "skill", ["react.js", "reactjs", "react native"]);
  T("Node.js", "skill", ["node.js", "nodejs"]);
  T("AWS / cloud", "skill", ["aws", "amazon web services", "gcp", "azure"]);
  T("Docker / Kubernetes", "tool", ["docker", "kubernetes", "k8s"]);
  T("Machine learning", "domain", ["machine learning", "deep learning", "neural network", "neural networks"]);
  T("PyTorch / TensorFlow", "tool", ["pytorch", "tensorflow"]);
  T("CUDA", "lang", ["cuda"]);
  T("Embedded / firmware", "domain", ["embedded software", "embedded c", "firmware", "embedded systems"]);
  T("RTOS", "skill", ["rtos", "freertos"]);
  // Protocols / interfaces
  T("AMBA", "proto", ["amba"]);
  T("AXI", "proto", ["axi", "axi4", "axi3", "axi-4"]);
  T("AXI4-Lite", "proto", ["axi4-lite", "axi-lite", "axi lite", "axi4 lite"]);
  T("AXI-Stream", "proto", ["axi-stream", "axi stream", "axi4-stream", "AXIS"], { cs: ["AXIS"] });
  T("AHB", "proto", ["ahb"]);
  T("APB", "proto", ["apb"]);
  T("CHI / ACE", "proto", ["CHI", "ACE", "amba chi", "amba ace"], { cs: ["CHI", "ACE"] });
  T("PCIe", "proto", ["pcie", "pci express", "pci-express"]);
  T("CXL", "proto", ["cxl", "compute express link"]);
  T("USB", "proto", ["usb"]);
  T("Ethernet", "proto", ["ethernet"]);
  T("DDR / DRAM", "proto", ["ddr", "ddr4", "ddr5", "lpddr", "lpddr4", "lpddr5", "dram"]);
  T("Memory controllers", "domain", ["memory controller", "memory controllers"]);
  T("HBM", "proto", ["hbm"]);
  T("UCIe", "proto", ["ucie"]);
  T("Network-on-chip", "domain", ["network-on-chip", "network on chip", "noc", "nocs"]);
  T("UART", "proto", ["uart"]);
  T("SPI", "proto", ["spi"]);
  T("I2C", "proto", ["i2c", "i²c"]);
  T("MIPI", "proto", ["mipi"]);
  T("SerDes", "domain", ["serdes"]);
  T("JTAG", "proto", ["jtag"]);
  // Architecture / domains
  T("CPU microarchitecture", "domain", ["microarchitecture", "micro-architecture", "cpu design", "processor design", "cpu core", "cpu cores"]);
  T("Computer architecture", "domain", ["computer architecture"]);
  T("RISC-V", "domain", ["risc-v", "riscv", "rv32i", "rv64"]);
  T("ARM architecture", "domain", ["ARM", "armv8", "armv9", "arm cortex", "aarch64"], { cs: ["ARM"] });
  T("x86", "domain", ["x86"]);
  T("Pipelining", "skill", ["pipelining", "pipelined", "pipeline design"]);
  T("Caches", "domain", ["cache", "caches", "cache design", "l1 cache", "l2 cache"]);
  T("Cache coherency", "domain", ["cache coherency", "cache coherence", "coherency", "coherence protocol", "coherence protocols"]);
  T("Branch prediction", "domain", ["branch prediction", "branch predictor", "branch predictors"]);
  T("Out-of-order execution", "domain", ["out-of-order", "out of order execution"]);
  T("GPU architecture", "domain", ["gpu architecture", "gpu design", "graphics pipeline", "shader"]);
  T("ML accelerators", "domain", ["ml accelerator", "ai accelerator", "ai accelerators", "ml accelerators", "neural network accelerator", "systolic", "systolic array", "tensor core", "npu"]);
  T("DSP", "domain", ["dsp", "digital signal processing"]);
  T("Floating point", "domain", ["floating point", "floating-point", "fpu"]);
  T("SoC integration", "skill", ["soc integration", "soc design", "system-on-chip", "system on chip", "soc", "socs"]);
  T("ASIC", "domain", ["asic", "asics"]);
  T("Digital design", "skill", ["digital design", "digital logic", "digital circuit design", "logic design"]);
  T("FIFOs / state machines", "skill", ["fifo", "fifos", "state machine", "state machines", "fsm", "fsms"]);
  T("Interconnects", "domain", ["interconnect", "interconnects", "interconnect fabric", "bus fabric"]);
  // Lab / silicon / analog
  T("Post-silicon validation", "skill", ["post-silicon", "post silicon", "silicon bring-up", "silicon bringup", "bring-up", "silicon validation"]);
  T("Lab equipment", "skill", ["oscilloscope", "oscilloscopes", "logic analyzer", "lab equipment", "spectrum analyzer"]);
  T("Analog / mixed-signal", "domain", ["analog design", "analog circuit", "analog circuits", "mixed-signal", "mixed signal", "AMS"], { cs: ["AMS"] });
  T("RF", "domain", ["RF", "radio frequency"], { cs: ["RF"] });
  T("PCB design", "skill", ["pcb", "schematic capture", "altium"]);

  // Shared vocabulary describes postings. Only skills supplied in a profile earn credit.
  const fields = {
    "General and transferable":"Communication skills|Teamwork|Problem solving|Time management|Public speaking|Technical writing|Leadership|Microsoft Excel|Microsoft Word|PowerPoint|Google Sheets|Customer service",
    "Accounting and finance":"Accounting|Budgeting|Financial modeling|Financial analysis|Forecasting|Auditing|Bookkeeping|GAAP|Accounts payable|Accounts receivable|QuickBooks|Payroll|Tax preparation",
    "AI and machine learning":"Python|Machine learning|Deep learning|PyTorch|TensorFlow|Natural language processing|Computer vision|scikit-learn|Model deployment|MLOps|Generative AI|Pandas",
    "Cloud and DevOps":"AWS|Azure|Google Cloud|Docker|Kubernetes|Terraform|Ansible|CI/CD|Linux|Jenkins|GitHub Actions|Prometheus",
    "Construction and trades":"Carpentry|Plumbing|Welding|Blueprint reading|Cost estimation|HVAC|Site supervision|Construction management|Preventive maintenance",
    "Customer support and retail":"Customer service|Zendesk|Customer retention|Conflict resolution|Cash handling|Point of sale|Merchandising|Inventory management|Order fulfillment",
    "Cybersecurity":"Incident response|Risk assessment|SIEM|Network security|Security auditing|Identity and access management|Splunk|Threat modeling|Security operations",
    "Data and analytics":"SQL|Python|Tableau|Power BI|Microsoft Excel|Data visualization|Data analysis|Data cleaning|Statistics|Pandas|Snowflake|ETL|Apache Spark|Looker",
    "Education":"Lesson planning|Classroom management|Curriculum development|Instructional design|Student assessment|Tutoring|Special education|Learning management systems",
    "Embedded systems":"Embedded C|C++|Firmware|RTOS|FreeRTOS|Microcontrollers|I2C|SPI|UART|Embedded Linux|Bluetooth|PCB design",
    "Healthcare":"Patient care|Clinical documentation|Electronic health records|Patient education|Medical terminology|Care coordination|Medication administration|Phlebotomy|Basic life support|HIPAA",
    "Human resources":"Recruiting|Talent acquisition|Employee relations|Onboarding|Benefits administration|Performance management|HRIS|Workday|Compensation analysis",
    "Marketing and sales":"Salesforce|Customer relationship management|Lead generation|Email marketing|Content marketing|Copywriting|Search engine optimization|Google Analytics|Digital marketing|Social media marketing|Market research|B2B sales",
    "Mechanical engineering":"AutoCAD|SolidWorks|CATIA|Mechanical design|Finite element analysis|GD&T|Prototyping|Thermodynamics|3D modeling|ANSYS",
    "Operations and logistics":"Supply chain management|Logistics|Procurement|Inventory management|Demand planning|Process improvement|Lean manufacturing|Six Sigma|Quality control|Vendor management",
    "Product and project management":"Agile|Scrum|Jira|Project management|Product management|Stakeholder management|Roadmapping|Sprint planning|User stories|Product strategy|A/B testing",
    "Research and science":"Research methods|Experimental design|Literature review|Data collection|Statistical analysis|Scientific writing|Qualitative research|Quantitative research|Survey design",
    "Semiconductor design and verification":"SystemVerilog|Verilog|UVM|SVA|RTL design|FPGA|ASIC|Functional coverage|Formal verification|VHDL|AXI|RISC-V",
    "Software engineering":"JavaScript|TypeScript|React|Node.js|Java|Python|C++|C#|Go programming|Rust|HTML|CSS|Git|REST APIs|PostgreSQL|Django|Spring Boot|Angular|MongoDB",
    "UX and creative design":"Figma|User research|Interaction design|Wireframing|Prototyping|Usability testing|Design systems|Adobe Photoshop|Adobe Illustrator|Graphic design|Accessibility|Typography"
  };
  const synonyms = {"Microsoft Excel":["Excel"],"Microsoft Word":["MS Word"],"Search engine optimization":["SEO"],"Customer relationship management":["CRM"],"Natural language processing":["NLP"],"Electronic health records":["EHR","electronic medical records"],"Amazon Web Services":["AWS"],AWS:["Amazon Web Services"],"Google Cloud":["GCP"],"Power BI":["PowerBI"],"React":["React.js","ReactJS"],"Node.js":["NodeJS"],"JavaScript":["JS"],"REST APIs":["REST API","RESTful APIs"],"Financial modeling":["financial modelling"],"Basic life support":["BLS"],"Finite element analysis":["FEA"],"Problem solving":["problem-solving"],"Adobe Photoshop":["Photoshop"],"Adobe Illustrator":["Illustrator"]};
  const registered=new Set(D.flatMap(d=>[d.label,...d.aliases]).map(v=>v.toLowerCase()));
  for(const [key,value] of Object.entries(fields)){
    fields[key]=value.split("|");
    for(const label of fields[key]){
      if(registered.has(label.toLowerCase()))continue;
      const names=[label,...(synonyms[label]||[])];
      T(label,"skill",names);names.forEach(v=>registered.add(v.toLowerCase()));
    }
  }
  const KIND_W = { skill: 1, lang: 1, proto: 1, domain: 1, tool: 0.5 };   // tool-only requirements count half
  const FAM_CREDIT = 0.8;                                                  // credit for knowing another tool of the same kind

  // ---------- Regex helpers ----------
  const esc = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const squash = (s) => String(s || "").toLowerCase().replace(/[\s\-_.]/g, "");
  function makeRe(alias, caseSensitive) {
    const body = esc(alias.trim()).replace(/(\\-|\s)+/g, "[\\s\\-]*");
    return new RegExp("(?<![A-Za-z0-9+#])" + body + "(?![A-Za-z0-9#]|\\+\\+)", caseSensitive ? "g" : "gi");
  }
  function compile(e, i) {
    const cs = new Set(e.cs || []);
    return { key: "d" + i, label: e.label, kind: e.kind, fam: e.fam || null, ctx: e.ctx || null, aliases: e.aliases.slice(), res: e.aliases.map((a) => makeRe(a, cs.has(a))) };
  }
  const DICT = D.map(compile);
  const BY_ALIAS = new Map();
  DICT.forEach((t) => { BY_ALIAS.set(squash(t.label), t); t.aliases.forEach((a) => { if (!BY_ALIAS.has(squash(a))) BY_ALIAS.set(squash(a), t); }); });
  const test = (re, s) => { re.lastIndex = 0; return re.test(s); };

  // ---------- Profile ----------
  const listOf = (s, comma) => String(s || "").split(comma ? /\n|,|;/ : /\n/).map((x) => x.replace(/^[-•*\s]+/, "").trim()).filter(Boolean);
  const DEGREE_LEVEL = { none: 0, associate: 0.5, bachelor: 1, master: 2, phd: 3 };

  // "Name" or "Name = alias, alias". Custom aliases are MERGED into the matching dictionary entry.
  function parseSkills(text, terms) {
    const keys = [];
    listOf(String(text||"").split("\n").map(l=>l.includes("=")?l:l.replace(/[,;]/g,"\n")).join("\n")).forEach((line) => {
      const parts = line.split("=");
      const name = parts[0].trim(); if (!name) return;
      const extra = parts[1] ? parts[1].split(",").map((x) => x.trim()).filter(Boolean) : [];
      const known = BY_ALIAS.get(squash(name)) || extra.map((x) => BY_ALIAS.get(squash(x))).find(Boolean);
      if (known) {
        const t = terms.get(known.key);
        const add = extra.filter((x) => !t.aliases.some((a) => squash(a) === squash(x)));
        if (add.length) terms.set(known.key, Object.assign({}, t, { aliases: t.aliases.concat(add), res: t.res.concat(add.map((a) => makeRe(a))) }));
        keys.push(known.key);
      } else {
        const key = "u:" + squash(name), aliases = [name].concat(extra);
        if (!terms.has(key)) terms.set(key, { key, label: name, kind: "skill", fam: null, ctx: null, aliases, res: aliases.map((a) => makeRe(a)) });
        keys.push(key);
      }
    });
    return keys;
  }

  const cache = new WeakMap();
  function prepare(p) {
    if (cache.has(p)) return cache.get(p);
    const terms = new Map(DICT.map((t) => [t.key, t]));
    const strong = parseSkills(p.strongSkills, terms);
    const familiar = parseSkills(p.familiarSkills, terms);
    const mustNot = parseSkills((p.mustNotClaim || "").split(/,|\n/).join("\n"), terms);
    const credit = new Map();
    familiar.forEach((k) => credit.set(k, 0.5));
    strong.forEach((k) => credit.set(k, 1));
    mustNot.forEach((k) => credit.set(k, 0));
    const famKnown = new Map();
    credit.forEach((c, k) => { const t = terms.get(k); if (t && t.fam && c > 0) { const prev = famKnown.get(t.fam); if (!prev || c > prev.c) famKnown.set(t.fam, { c, label: t.label }); } });
    // Resumes: "Name: kw, kw" lines, plus optional pasted resume text in blocks headed "=== Name ==="
    const texts = {};
    String(p.resumeTexts || "").split(/^===\s*(.+?)\s*===\s*$/m).forEach((chunk, i, arr) => { if (i % 2 === 1) texts[chunk.trim().toLowerCase()] = arr[i + 1] || ""; });
    const termList = () => [...terms.values()];
    const resumeTerms = new Map();   // resume-only keywords: used to pick a resume, never treated as job requirements
    const resumes = listOf(p.resumes).map((line) => {
      const i = line.indexOf(":");
      const name = (i > 0 ? line.slice(0, i) : line).trim();
      const keys = new Set();
      (i > 0 ? line.slice(i + 1).split(",") : []).map((x) => x.trim()).filter(Boolean).forEach((k) => {
        const t = BY_ALIAS.get(squash(k));
        if (t) keys.add(t.key);
        else { const key = "r:" + squash(k); if (!resumeTerms.has(key)) resumeTerms.set(key, { key, label: k, kind: "skill", fam: null, ctx: null, aliases: [k], res: [makeRe(k)] }); keys.add(key); }
      });
      const body = texts[name.toLowerCase()];
      if (body) mentionsIn(body, termList()).forEach((m) => keys.add(m.t.key));
      return { name, keys, fromText: !!body };
    }).filter((r) => r.name);
    const out = {
      p, terms: termList(), termMap: new Map([...terms, ...resumeTerms]), resumeTerms: [...resumeTerms.values()], credit, famKnown, mustKeys: new Set(mustNot), resumes,
      projects: listOf(p.projects),
      roles: listOf(p.targetRoles, true).map((x) => x.toLowerCase()),
      avoid: listOf(p.avoidWords, true).map((x) => x.toLowerCase()),
      companies: listOf(p.targetCompanies, true).map((x) => x.toLowerCase()),
      degree: DEGREE_LEVEL[p.degree] != null ? DEGREE_LEVEL[p.degree] : 1,
      years: Number(p.years) || 0
    };
    cache.set(p, out);
    return out;
  }

  // Your credit for one skill: your own level, or transferable credit from a tool of the same kind.
  function creditFor(t, P) {
    if (P.mustKeys.has(t.key)) return { c: 0, via: null };
    const c = P.credit.get(t.key) || 0;
    if (c > 0) return { c, via: null };
    if (t.fam && P.famKnown.has(t.fam)) { const f = P.famKnown.get(t.fam); return { c: Math.min(FAM_CREDIT, f.c), via: f.label }; }
    return { c: 0, via: null };
  }

  // ---------- Skill mentions (longest match wins: "AXI4-Lite" is not also "AXI") ----------
  function mentionsIn(text, terms) {
    const hits = [];
    terms.forEach((t) => {
      if (t.ctx && !t.ctx.test(text)) return;
      t.res.forEach((re) => {
        const g = re.global ? re : new RegExp(re.source, re.flags + "g");
        g.lastIndex = 0; let m;
        while ((m = g.exec(text))) { hits.push({ t, s: m.index, e: m.index + m[0].length }); if (!m[0].length) g.lastIndex++; }
      });
    });
    hits.sort((a, b) => a.s - b.s || (b.e - b.s) - (a.e - a.s));
    const out = [];
    hits.forEach((h) => { if (out.some((o) => h.s < o.e && h.e > o.s)) return; out.push(h); });
    return out.sort((a, b) => a.s - b.s);
  }

  // ---------- Sections ----------
  const H_PREF = /preferred|nice[- ]to[- ]have|bonus|pluses|desired|desirable|additional (qualifications|skills)|ideal(ly)?|extra credit|stand out|a plus/i;
  const H_REQ = /qualification|requirement|must[- ]haves?|what you('ll| will)? (need|bring)|you (have|bring|will have)|who you are|what we('re| are) looking for|what we need|about you|your (background|profile|experience|skills)|skills (and|&) experience|experience required|^basic|^minimum|key skills/i;
  const H_RESP = /responsibilit|what you('ll| will)? (do|be doing)|about the (role|job|position|team|opportunity)|role overview|job (description|summary|duties|overview)|your (role|impact|mission)|day[- ]to[- ]day|in this role|overview|the role|the opportunity|what you can expect|your team/i;
  const H_BOIL = /benefit|perks|compensation|salary|pay (range|transparency)|base pay|equal (employment )?opportunit|\beeo\b|about (us|the company)|^about [A-Z][\w&. ]+$|who we are|our (company|culture|values|commitment|story|mission)|accommodation|disclaimer|privacy|why join|life at|diversity|what we offer|^applicants|recruit|academic credentials|^company$/i;
  function sectionOf(h) {
    const s = h.replace(/[:\s]+$/, "").trim();
    if (H_PREF.test(s)) return "preferred";
    if (H_REQ.test(s) && !/benefit/i.test(s)) return "mandatory";
    if (H_RESP.test(s)) return "duty";
    if (H_BOIL.test(s)) return "boiler";
    return null;
  }
  const BOILER_LINE = /equal (employment )?opportunity|\beeo\b|benefits include|(pay|salary|base) range|reasonable accommodation|without regard to|protected veteran|unsolicited resumes|e-?verify/i;
  // Lines with { text, section }. Standalone headings are dropped; inline headings ("Requirements: UVM") are split off.
  function splitLines(text) {
    const raw = String(text || "").replace(/\r/g, "").replace(/[•▪●◦]/g, "\n").split(/\n+/).map((l) => l.replace(/\s+/g, " ").trim()).filter(Boolean);
    let section = "general"; const out = [];
    raw.forEach((line) => {
      const colon = line.indexOf(":");
      if (colon > 0 && colon <= 60) {
        const head = line.slice(0, colon), rest = line.slice(colon + 1).trim();
        const s = head.split(" ").length <= 8 ? sectionOf(head) : null;
        if (s) { section = s; if (rest) out.push({ text: rest, section, head }); return; }
      }
      if (line.length <= 80 && line.split(" ").length <= 8 && !/[.!?]$/.test(line)) {
        const s = sectionOf(line);
        if (s) { section = s; return; }
      }
      out.push({ text: line, section });
    });
    return out;
  }

  // ---------- Requirement units ----------
  const PREF_WORDS = /\b(preferred|a plus|is a plus|nice to have|bonus|desired|desirable|ideally|good to have|helpful|advantage|stand out)\b/i;
  const MUST_WORDS = /\b(must|required|requirement|minimum|mandatory|need to have|essential)\b/i;
  const ASK_WORDS = /\b(experience (with|in|using)|knowledge of|proficien\w*|familiar\w*|understanding of|skills? (in|with)|expertise|background in|hands-on|ability to|strong)\b/i;
  const SOFT = /communicat|team ?work|team player|collaborat|self-motivated|self-starter|problem[- ]solving|interpersonal|attention to detail|written|verbal|passion|attitude|fast-paced|independent|curious|ownership|leadership|organized|work ethic/i;
  const DEG_EXP = /\b(degree|bachelor|master|ph\.?\s?d|b\.?s\.?|m\.?s\.?|graduat\w*|years?|yrs?|pursuing)\b/i;
  const ELIG_WORDS = /citizen|sponsor|visa|clearance|authori[sz]ed to work|work authori[sz]ation|itar|export|u\.?s\.? person|relocat|on-?site|hybrid|remote|travel/i;

  // Sentence split that doesn't break on abbreviations (U.S., e.g., M.S., Ph.D., Inc.).
  const ABBR = /\b(U\.S|U\.S\.A|e\.g|i\.e|etc|Inc|Ltd|Corp|Co|Jr|Sr|vs|approx|incl|M\.S|B\.S|Ph\.D|M\.Sc|B\.Sc|Dr|St|No)\./g;
  const protect = (t) => t.replace(ABBR, (m) => m.replace(/\./g, "\u2024"));
  const restore = (t) => t.replace(/\u2024/g, ".");
  const splitSentences = (t, loose) => protect(t).split(loose ? /(?<=[.;!?])\s+|\n+/ : /(?<=[.;!?])\s+(?=[A-Z(])/).map((x) => restore(x).trim()).filter((x) => x.length > 2);
  const sentencesOf = (t) => splitSentences(t, false);
  const BLURB = /\b(our mission|our vision|we are (a|the|an)|we're (a|the|an)|world'?s? (leader|leading)|industry leader|is looking for|are looking for|join (us|our)|our (products|customers|company|culture)|at [A-Z][A-Za-z]+, (we|our)|pioneer(ed|ing)?|transforming|headquartered)\b/i;

  function buildUnits(lines, P) {
    const units = [];
    const structured = lines.some((l) => l.section === "mandatory" || l.section === "duty" || l.section === "preferred");
    lines.forEach((l, li) => {
      if (l.section === "boiler" || BOILER_LINE.test(l.text)) return;
      sentencesOf(l.text).forEach((text) => {
        let kind = { mandatory: "mandatory", preferred: "preferred", duty: "duty" }[l.section] || null;
        if ((kind === "mandatory" || kind === "duty") && PREF_WORDS.test(text)) kind = "preferred";
        if (!kind) {                                   // untitled text: company blurb unless it asks for something
          if (MUST_WORDS.test(text) && ASK_WORDS.test(text)) kind = "mandatory";
          else if (PREF_WORDS.test(text) && ASK_WORDS.test(text)) kind = "preferred";
          else if (ASK_WORDS.test(text) || !structured) kind = "duty";
          else return;
        }
        if (kind !== "mandatory" && BLURB.test(text) && !ASK_WORDS.test(text)) return;   // company blurb, not a duty
        const negated = /\b(?:no|without)\b[^.;]{0,90}\b(?:experience|knowledge|expertise|proficiency)\b[^.;]{0,25}\b(?:required|needed|necessary)\b|\b(?:not required|not needed|not necessary)\b/i;
        const ments = mentionsIn(text, P.terms).filter((m) => {
          const re = /;|,?\s+but\s+|,?\s+however\s+/gi;
          let start = 0, end = text.length, cut;
          while ((cut = re.exec(text))) {
            if (cut.index >= m.e) { end = cut.index; break; }
            if (cut.index + cut[0].length <= m.s) start = cut.index + cut[0].length;
          }
          return !negated.test(text.slice(start, end));
        });
        if (!ments.length && negated.test(text)) return;
        const unrecognized = unknownFragments(text, mentionsIn(text, P.terms));
        if (/\([^)]*\band\b[^)]*\)\s*(?:or|\/)|\bor\s*\([^)]*\band\b/i.test(text)) unrecognized.push("Complex alternative — check the full requirement");
        units.push({ id: "u" + units.length, kind, section: l.section, text, line: li, groups: groupMentions(text, ments), unrecognized });
      });
    });
    return units;
  }

  // AND of OR-groups. "Python or Rust" → [[Python, Rust]]; "UVM and Python" → [[UVM],[Python]];
  // "Verilog/SystemVerilog" → [[Verilog, SystemVerilog]]; "such as AXI, AHB, APB" → [[AXI, AHB, APB]].
  function groupMentions(text, ments) {
    if (!ments.length) return [];
    const groups = [];
    // AND separates independent slots. Inside each slot, slash/OR joins alternatives.
    // A comma list ending in OR is an alternative list (Python, Perl, or Tcl).
    let list = [ments[0]], gaps = [];
    function flush() {
      const before = text.slice(Math.max(0, list[0].s - 45), list[0].s);
      const after = text.slice(list[list.length - 1].e, list[list.length - 1].e + 25);
      const alternative = gaps.some((g) => /\bor\b/i.test(g)) ||
        /\b(such as|e\.g\.?|like|for example|one of|any of|either|one or more of)\s*[:(]?\s*$/i.test(before) ||
        /^\s*,?\s*(or similar|or equivalent|or other|or related|etc)/i.test(after);
      const ts = [...new Map(list.map((m) => [m.t.key, m.t])).values()];
      if (alternative) groups.push(ts);
      else {
        let local = [list[0].t];
        for (let i = 1; i < list.length; i++) {
          if (/\//.test(gaps[i - 1])) local.push(list[i].t);
          else { groups.push([...new Map(local.map((t) => [t.key, t])).values()]); local = [list[i].t]; }
        }
        groups.push([...new Map(local.map((t) => [t.key, t])).values()]);
      }
    }
    for (let i = 1; i < ments.length; i++) {
      const gap = text.slice(ments[i - 1].e, ments[i].s);
      const and = /\band\b|\bplus\b|\bas well as\b|&/i.test(gap) && !/and\s*\/\s*or/i.test(gap);
      const listGap = gap.length < 35 && /^[\s,/&()+|-]*(?:(?:and\s*\/\s*or|or)\b[\s,/()]*)?(?:(?:the|a|an|other|related|similar)\s+)?[\s,/()]*$/i.test(gap);
      if (and || !listGap) { flush(); list = [ments[i]]; gaps = []; }
      else { list.push(ments[i]); gaps.push(gap); }
    }
    flush();
    return groups.filter((g, i) => groups.findIndex((h) => groupKey(h) === groupKey(g)) === i);
  }
  const groupKey = (g) => g.map((t) => t.key).sort().join("|");

  // Surface unfamiliar clauses even when another part of the sentence is recognized.
  // These are review items, never assumed to be missing skills.
  function unknownFragments(text, ments) {
    if (!ments.length || ELIG_WORDS.test(text) || DEG_EXP.test(text) || SOFT.test(text)) return [];
    let rest = text;
    ments.slice().sort((a,b) => b.s - a.s).forEach((m) => { rest = rest.slice(0,m.s) + " KNOWN " + rest.slice(m.e); });
    return rest.split(/[,;]|\b(?:and|or|with|including)\b/i).map((x) => x
      .replace(/\b(?:KNOWN|no|not|without|prior|needed|necessary|but|however|experience|expertise|knowledge|proficiency|proficient|familiarity|familiar|understanding|strong|solid|excellent|working|hands-on|required|mandatory|preferred|essential|skills?|ability|using|use|development|develop|programming|language|languages|tools?|in|of|the|a|an|is|are|must|have|be|to|or|similar|equivalent|such|as)\b/gi, " ")
      .replace(/[^\p{L}\p{N}+# -]/gu," ").replace(/\s+/g," ").trim())
      .filter((x) => x.length > 4 && !/^\d[\d\s+-]*$/.test(x));
  }

  // ---------- Eligibility ----------
  const MONTHS = { jan: 1, feb: 2, mar: 3, apr: 4, may: 5, jun: 6, jul: 7, aug: 8, sep: 9, oct: 10, nov: 11, dec: 12 };
  const SEASON = { spring: 5, summer: 8, fall: 12, autumn: 12, winter: 12 };
  const DEG_RE = [
    [1, /\bbachelor|\bb\.s\.|\bbs\s+(degree|in)\b|\bbsee\b|\bb\.?tech\b|\bb\.?e\.?\s+in\b|\bundergraduate degree\b|\b4-year degree/i, /\b(BS|BSc|BE|BSEE|BA)\b/],
    [2, /\bmaster|\bm\.s\.|\bms\s+(degree|in)\b|\bmsee\b|\bm\.?tech\b|\bm\.?eng\b|\bgraduate degree\b/i, /\b(MS|MSc|ME|MSEE)\b/],
    [3, /\b(ph\.?\s?d|doctorate|doctoral)\b/i, /\bPhD\b/]
  ];
  const DEG_NAME = { 1: "a Bachelor's", 2: "a Master's", 3: "a PhD" };
  const degreesIn = (s) => DEG_RE.filter((d) => d[1].test(s) || d[2].test(s)).map((d) => d[0]);
  const YEARS_RE = /(\d{1,2})\s*(?:\+|plus)?\s*(?:(?:-|–|to)\s*(\d{1,2}))?\s*\+?\s*(?:years?|yrs?)(?!\s*(?:degree|program|college|university|bachelor|of (?:college|university|study)))/i;
  const ym = (s) => { const [y, m] = String(s || "").split("-").map(Number); return y ? y * 12 + (m || 6) : null; };
  const ymText = (n) => Object.keys(MONTHS)[(n - 1) % 12].replace(/^./, (c) => c.toUpperCase()) + " " + Math.floor((n - 1) / 12);
  function datesIn(s) {
    const out = [];
    const re = /\b(jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*\.?\s*(?:\d{1,2},?\s*)?(20\d\d)|\b(spring|summer|fall|autumn|winter)\s+(?:of\s+)?(20\d\d)|\b(0?[1-9]|1[0-2])\/(20\d\d)\b/gi;
    let m;
    while ((m = re.exec(s))) {
      if (m[1]) out.push(+m[2] * 12 + MONTHS[m[1].toLowerCase().slice(0, 3)]);
      else if (m[3]) out.push(+m[4] * 12 + SEASON[m[3].toLowerCase()]);
      else out.push(+m[6] * 12 + +m[5]);
    }
    return out;
  }
  const clip = (s) => { s = String(s || "").replace(/\s+/g, " ").trim(); return s.length > 260 ? s.slice(0, 257) + "…" : s; };

  // Read a restriction sentence: "none" (negated), "required", "preferred" or "ambiguous".
  function stance(s, topicRe) {
    const m = s.match(topicRe); if (!m) return null;
    const near = s.slice(Math.max(0, m.index - 50), m.index + m[0].length + 50);
    if (/\b(no|not|without)\b[^.]{0,35}\b(required|needed|necessary|requirement)\b|\b(not|no) (a )?(requirement|required)\b|\bno\b[^.]{0,20}\b(clearance|citizenship)\b|\b(clearance|citizenship)\b[^.]{0,30}\b(is |are )?not (required|needed|necessary)|\bdoes not require\b/i.test(near)) return "none";
    if (PREF_WORDS.test(near)) return "preferred";
    if (/\b(must|required|requires?|requirement|mandatory|need(ed)? to (have|hold|be|obtain|possess)|only|eligib\w*|ability to obtain|obtain and maintain|active|current(ly)? (hold|possess)|condition of employment)\b/i.test(near)) return "required";
    return "ambiguous";
  }

  function eligibility(lines, all, title, P, conf) {
    const p = P.p, flags = [];
    const add = (status, topic, text, evidence) => { if (!flags.some((f) => f.topic === topic && f.text === text)) flags.push({ status, topic, text, evidence: clip(evidence) }); };
    const auth = p.auth || "";
    const needs = auth === "needs", citizen = auth === "citizen", pr = auth === "pr";
    const sents = splitSentences(String(all).replace(/\r/g, ""), true);

    // Sponsorship
    sents.forEach((s) => {
      if (!/sponsor|authori[sz]ed to work|work authori[sz]ation|h-?1b|\bvisa\b/i.test(s)) return;
      if(!auth){add("review","sponsorship","Check the work authorization requirement. Your status is unspecified.",s);return}
      const notRequired = /\b(?:we|employer|company)\s+(?:do(?:es)?\s+)?not\s+require\b[^.]{0,35}\bsponsor/i.test(s);
      const noSponsor = !notRequired && /\b(not|unable to|cannot|can ?not|will not|won'?t|does not|do not|no|is not able to)\b[^.]{0,40}\bsponsor|without (the need for )?(current or future |any |future )?(visa |employer |employment |immigration )?sponsorship|sponsorship (is |will )?(not|unavailable)|no (visa |immigration )?sponsorship|not (eligible|available) for (visa )?sponsorship/i.test(s);
      const yesSponsor = !noSponsor && /(visa |immigration )?sponsorship (is |may be )?(available|offered|provided|possible)|will sponsor|we (do |can )?sponsor|open to sponsor|eligible for (visa )?sponsorship/i.test(s);
      if (noSponsor) add(needs ? "blocked" : "ok", "sponsorship", needs ? "No visa sponsorship, and you need it." : "No sponsorship offered — doesn't affect you.", s);
      else if (yesSponsor) add("ok", "sponsorship", /may be|case|possible/i.test(s) ? "Sponsorship may be available." : "Visa sponsorship is available.", s);
      else if (needs && /authori[sz]ed to work|work authori[sz]ation/i.test(s)) add("review", "sponsorship", "Asks for U.S. work authorization — check whether OPT / future sponsorship is OK.", s);
      else if (needs && /sponsor/i.test(s)) add("review", "sponsorship", "Mentions sponsorship but the wording is unclear.", s);
    });

    const sponsorFlags = flags.filter((f) => f.topic === "sponsorship");
    if (sponsorFlags.some((f) => f.status === "blocked") && sponsorFlags.some((f) => f.status === "ok")) {
      sponsorFlags.forEach((f) => { f.status = "review"; });
      add("review", "sponsorship", "Conflicting sponsorship statements — check the original posting.", sponsorFlags.map((f) => f.evidence).join(" / "));
    }

    // Citizenship / U.S. person / export control
    sents.forEach((s) => {
      if (/regardless of|without regard|equal opportunity|protected by law/i.test(s)) return;
      const cit = stance(s, /(u\.?s\.?|united states) citizen(ship|s)?|\bcitizenship\b/i);
      if(!auth && ((cit && cit!=="none") || /export control|itar|u\.?s\.? person/i.test(s))){add("review","citizenship","Review the listed eligibility requirements.",s);return}
      if (cit) {
        const prOk = /permanent resident|green card|lawful permanent/i.test(s);
        if (cit === "required") {
          if (citizen || (prOk && pr)) add("ok", "citizenship", "Requires U.S. citizenship" + (prOk ? " or permanent residency" : "") + " — you meet it.", s);
          else add("blocked", "citizenship", "Requires U.S. citizenship" + (prOk ? " or permanent residency." : "."), s);
        } else if (cit === "none") add("ok", "citizenship", "Citizenship not required.", s);
        else if (cit === "preferred" && !citizen) add("review", "citizenship", "U.S. citizenship preferred.", s);
        else if (cit === "ambiguous" && !citizen) add("review", "citizenship", "Mentions citizenship — check the wording.", s);
      }
      if (/\bitar\b|\bear\b|export control|export administration|u\.?s\.? person/i.test(s) && !(citizen || pr)) {
        const st = stance(s, /u\.?s\.? person|\bitar\b|export/i);
        if (st === "required" && /u\.?s\.? person|citizen/i.test(s) && /\b(must|required|requires?|only)\b/i.test(s)) add("blocked", "export", "Requires U.S.-person status (ITAR / export control).", s);
        else if (st !== "none") add("review", "export", "Export-control rules may apply — may need an export license or U.S.-person status.", s);
      }
    });

    // Security clearance
    sents.forEach((s) => {
      if (!/clearance|top secret|ts\/sci/i.test(s) || /customs clearance|\bheight clearance/i.test(s)) return;
      const st = stance(s, /security clearance|secret clearance|top secret|ts\/sci|\bclearance\b/i);
      if (st === "none") add("ok", "clearance", "No clearance required.", s);
      else if (st === "preferred") add(p.clearance ? "ok" : "review", "clearance", "Clearance preferred.", s);
      else if (st === "required") {
        if(p.clearance==null) add("review","clearance","Check the clearance requirement.",s);
        else if (p.clearance) add("ok", "clearance", "Requires a clearance — you hold one.", s);
        else if (/(ability|able|eligib\w*|willing\w*) to obtain|obtain and maintain/i.test(s)) add(citizen ? "review" : "blocked", "clearance", citizen ? "You'd need to obtain a clearance." : "Must be able to obtain a clearance (normally U.S. citizens only).", s);
        else add("blocked", "clearance", "Requires an active security clearance.", s);
      } else add("review", "clearance", "Mentions a clearance — check the wording.", s);
    });

    degreeExperience(lines, P, add);

    // Graduation window
    const myGrad = ym(p.gradDate);
    lines.flatMap((l) => splitSentences(l.text, true).map((s) => ({ s, section: l.section }))).forEach(({ s, section }) => {
      if (!myGrad || !/graduat|grad date|degree (completion|conferral)|class of/i.test(s)) return;
      const d = datesIn(s); if (!d.length) return;
      if (section === "preferred" || PREF_WORDS.test(s)) { add("info", "graduation", "Preferred graduation timing — check the listed dates; this does not block eligibility.", s); return; }
      if (d.length >= 2) {
        const lo = Math.min(...d), hi = Math.max(...d);
        if (myGrad < lo || myGrad > hi) add("blocked", "graduation", "Graduation window " + ymText(lo) + " – " + ymText(hi) + "; you graduate " + ymText(myGrad) + ".", s);
        else add("ok", "graduation", "Your graduation (" + ymText(myGrad) + ") is inside their window.", s);
      } else if (/\b(by|before|no later than|prior to)\b/i.test(s)) add(myGrad > d[0] ? "blocked" : "ok", "graduation", myGrad > d[0] ? "Wants graduation by " + ymText(d[0]) + "; you graduate " + ymText(myGrad) + "." : "Graduation deadline " + ymText(d[0]) + " — you meet it.", s);
      else if (/\b(or later|or after|after|no earlier than|onwards)\b/i.test(s)) add(myGrad < d[0] ? "blocked" : "ok", "graduation", myGrad < d[0] ? "Wants graduation in " + ymText(d[0]) + " or later; you graduate " + ymText(myGrad) + "." : "Graduation timing fits.", s);
      else add("review", "graduation", "Mentions a graduation date (" + ymText(d[0]) + ") — check it.", s);
    });

    // Job type, enrollment, seniority
    const intern = /\b(intern|internship|co-?op)\b/i.test(title);
    if (intern && p.jobTypes && p.jobTypes.fulltime && p.jobTypes.intern === false) add("review", "jobtype", "This is an internship; your profile is set to full-time only.", title);
    if (!intern && title && p.jobTypes && p.jobTypes.intern && p.jobTypes.fulltime === false) add("review", "jobtype", "Looks full-time; your profile is set to internships only.", title);
    const enr = sents.find((s) => /(currently enrolled|must be enrolled|returning to (school|your studies|university|campus)|return to school|(semester|quarter|term) (remaining|left) after|continuing (your )?education)/i.test(s));
    if (intern && enr) add("review", "enrollment", "Requires continued enrollment after the internship" + (myGrad ? " (you graduate " + ymText(myGrad) + ")." : "."), enr);
    if (/\b(senior|sr\.?|staff|principal|lead|manager|director|architect|head of|distinguished|fellow|vp)\b/i.test(title) && p.years!=null && p.years!=="" && P.years < 5) add("review", "seniority", "Senior-level title — usually needs several years of experience.", title);

    if (conf.unrecognized.length) add("review", "requirements", "Some requirement wording needs manual review.", conf.unrecognized.join(" / "));
    if (conf.level === "low") add("review", "extraction", "Not enough reliable job text to confirm eligibility.", "");
    const status = flags.some((f) => f.status === "blocked") ? "blocked" : flags.some((f) => f.status === "review") ? "review" : "eligible";
    return { status, label: { blocked: "Not eligible", review: "Needs review", eligible: "Eligible" }[status], flags };
  }

  // Degree / experience as paths. Lines joined by "OR" (own line, or inline before a degree / years) are alternatives.
  // Separate degree and experience bullets both apply. There is no global zero-year fallback.
  function degreeExperience(lines, P, add) {
    const groups = []; let cur = null, pendingOr = false;
    lines.forEach((l) => {
      if (l.section === "boiler" || BOILER_LINE.test(l.text)) return;
      const t = l.text.trim();
      if (/^[-—(]*\s*or\s*[-—)]*$/i.test(t)) { pendingOr = true; return; }
      const relevant = l.section === "mandatory" || l.section === "preferred" || (l.section !== "duty" && /degree|experience|\bph\.?\s?d\b/i.test(t));
      const paths = relevant ? pathsIn(t) : [];
      if (!paths.length) { pendingOr = false; cur = null; return; }
      const pref = l.section === "preferred" || PREF_WORDS.test(t);
      const explicit = !pref && (l.section === "mandatory" || MUST_WORDS.test(t));
      const equiv = /or equivalent (practical |work |industry |professional )?experience|equivalent combination/i.test(t);
      if ((pendingOr || /^[-*]?\s*or\b/i.test(t)) && cur && cur.section === l.section) { cur.paths.push(...paths); cur.evidence.push(t); cur.equiv = cur.equiv || equiv; cur.alt = true; }
      else { cur = { paths, section: l.section, evidence: [t], pref, explicit, equiv, alt: paths.length > 1 }; groups.push(cur); }
      pendingOr = /\bOR\s*$/.test(t);
    });

    groups.forEach((g) => {
      const ev = g.evidence.join(" / ");
      const anyYears = g.paths.some((x) => x.yrs != null);
      // Inside an explicit alternative group, a degree-only path ("OR PhD") is a 0-year path.
      const paths = g.paths.map((x) => ({ deg: x.deg, yrs: x.yrs == null && anyYears && g.alt ? 0 : x.yrs }));
      const incomplete=x=>(x.deg!=null&&!P.p.degree)||(x.yrs>0&&(P.p.years==null||P.p.years===""));
      const ok = (x) => !incomplete(x) && (x.deg == null || x.deg <= P.degree) && (x.yrs == null || x.yrs <= P.years);
      if (paths.some(ok)) { if (!g.pref && anyYears) add("ok", "experience", "Degree/experience requirement met on at least one path.", ev); return; }
      if (g.pref) { add("info", "experience", "Prefers " + describe(paths) + ".", ev); return; }
      if(paths.some(incomplete)){add("review","experience","Enter your degree or experience to check this requirement.",ev);return}
      const degOk = paths.filter((x) => x.deg == null || x.deg <= P.degree);
      if (!degOk.length) {
        const need = Math.min(...paths.map((x) => x.deg || 9));
        const hard = g.explicit && !g.equiv;
        add(hard ? "blocked" : "review", "degree", "Asks for " + (DEG_NAME[need] || "a higher") + " degree" + (hard ? "." : " (or equivalent) — check."), ev);
        return;
      }
      const need = Math.min(...degOk.map((x) => x.yrs || 0)), gap = need - P.years;
      if (gap <= 0) return;
      if (gap >= 3 && g.explicit && !g.equiv) add("blocked", "experience", "Needs at least " + need + " years of experience on every path you qualify for; you have " + P.years + ".", ev);
      else add("review", "experience", "Asks for " + need + "+ year(s) of experience; you have " + P.years + ". Projects or internships may count — check.", ev);
    });
  }
  function pathsIn(text) {
    // Uppercase "OR" / "; or" always separate paths; lowercase "or" only when a new degree or year count follows.
    const segs = text.split(/\bOR\b|;\s*or\b/).flatMap((x) => x.split(/\bor\s+(?=(?:an?\s+|equivalent\s+)?(?:bachelor|master|ph\.?\s?d|doctor|associate|b\.s\.|m\.s\.|bs\b|ms\b|b\.?tech|m\.?tech|\d{1,2}\s*\+?\s*(?:years?|yrs?)))/i));
    const paths = [];
    segs.forEach((seg) => {
      const degs = degreesIn(seg);
      const counts = [...seg.matchAll(new RegExp(YEARS_RE.source, "gi"))];
      const y = counts.length ? counts.reduce((a, b) => +a[1] >= +b[1] ? a : b) : null;
      const aboutWork = /experience|industry|work|professional|relevant|related|hands-on/i.test(seg) || /experience|professional|industry/i.test(text);
      const yrs = y && aboutWork ? +y[1] : null;
      const deg = degs.length && /degree|ph\.?\s?d|bachelor|master|\b(bs|ms|b\.s|m\.s|msee|bsee|bsc|msc)\b|pursuing|graduate/i.test(seg) ? Math.min(...degs) : null;
      if (deg != null || yrs != null) paths.push({ deg, yrs });
    });
    return paths;
  }
  const describe = (paths) => paths.map((x) => [x.deg ? DEG_NAME[x.deg].replace(/^an? /, "") : "", x.yrs ? x.yrs + "+ yrs" : ""].filter(Boolean).join(" + ")).filter(Boolean).join(" or ");

  // ---------- Confidence ----------
  function confidence(input, lines, units, title) {
    const text = String(input.text || ""), meta = input.meta || {};
    let s = 100; const reasons = [];
    const n = text.length;
    if (n < 500) { s -= 40; reasons.push("Very little text (" + n + " characters)."); }
    else if (n < 1200) { s -= 20; reasons.push("Short description (" + n + " characters)."); }
    if (meta.truncated) { s -= 15; reasons.push("Description was cut at " + (meta.max || n) + " characters — later sections may be missing."); }
    if (meta.source === "page") { s -= 15; reasons.push("Couldn't find the description block; read the whole page instead."); }
    const structured = lines.some((l) => l.section === "mandatory" || l.section === "duty");
    if (!structured) { s -= 15; reasons.push("No requirement or responsibility sections found."); }
    const reqUnits = units.filter((u) => u.kind === "mandatory" || u.kind === "preferred");
    const recognized = new Set(units.flatMap((u) => u.groups.map(groupKey))).size;
    const unrec = reqUnits.filter((u) => (u.unrecognized || []).length || (!u.groups.length && !DEG_EXP.test(u.text) && !ELIG_WORDS.test(u.text) && !SOFT.test(u.text)));
    if (recognized === 0) { s -= 40; reasons.push("No recognizable skill requirements."); }
    else if (recognized < 3) { s -= 20; reasons.push("Only " + recognized + " distinct skill requirement(s)."); }
    const ratio = unrec.length / Math.max(1, recognized + unrec.length);
    if (unrec.length) { s -= ratio > 0.5 ? 20 : 10; reasons.push(unrec.length + " requirement(s) contain wording that needs manual review."); }
    if (!title || title.length < 4) { s -= 10; reasons.push("Job title not found."); }
    s = Math.max(0, Math.min(100, s));
    const level = s >= 70 ? "high" : s >= 45 ? "medium" : "low";
    if (!reasons.length) reasons.push("Full description with clear sections and recognizable requirements.");
    return { level, label: { high: "High confidence", medium: "Medium confidence", low: "Low confidence" }[level], score: s, reasons, unrecognized: unrec.map((u) => clip(u.text)).slice(0, 6) };
  }

  // ---------- Fit ----------
  const CAT_W = { mandatory: 0.6, duty: 0.25, preferred: 0.15 };
  function assess(units, P) {
    units.forEach((u) => {
      u.groupResults = u.groups.map((g) => {
        let best = { c: 0, by: null, via: null };
        g.forEach((t) => { const r = creditFor(t, P); if (r.c > best.c) best = { c: r.c, by: t, via: r.via }; });
        const toolOnly = g.every((t) => t.kind === "tool");
        return { terms: g, credit: best.c, by: best.by, via: best.via, w: toolOnly ? KIND_W.tool : 1, toolOnly };
      });
      const W = u.groupResults.reduce((a, g) => a + g.w, 0);
      u.credit = W ? u.groupResults.reduce((a, g) => a + g.w * g.credit, 0) / W : null;
      u.status = u.credit == null ? "unknown" : u.groupResults.every((g) => g.credit >= 1) ? "met" : u.groupResults.every((g) => g.credit >= 0.5) ? "mostly" : u.credit > 0 ? "partial" : "missing";
      u.dontClaim = u.groups.flat().filter((t) => P.mustKeys.has(t.key)).map((t) => t.label);
    });
    const slots = [], seen = new Set();
    ["mandatory", "duty", "preferred"].forEach((kind) => units.filter((u) => u.kind === kind).forEach((u) => u.groupResults.forEach((g) => {
      const key = groupKey(g.terms); if (seen.has(key)) return; seen.add(key); slots.push({ ...g, kind, text: u.text });
    })));
    const cat = {};
    ["mandatory", "duty", "preferred"].forEach((k) => {
      const gs = slots.filter((g) => g.kind === k), w = gs.reduce((a, g) => a + g.w, 0);
      cat[k] = { n: gs.length, score: w ? gs.reduce((a, g) => a + g.w * g.credit, 0) / w : null,
        met: gs.filter((g) => g.credit >= 0.5).length, partial: gs.filter((g) => g.credit > 0 && g.credit < 0.5).length, missing: gs.filter((g) => !g.credit).length };
    });
    const present = Object.keys(CAT_W).filter((k) => cat[k].score != null);
    const mandatoryMissing = [];
    units.filter((u) => u.kind === "mandatory").forEach((u) => u.groupResults.forEach((g) => { if (g.credit === 0 && !g.toolOnly) mandatoryMissing.push({ options: g.terms.map((t) => t.label), text: clip(u.text) }); }));
    if (!present.length) return { score: null, label: "Unknown", cat, mandatoryMissing };
    // Preferred items never carry more than 20% of the score, even when a post has no skill must-haves.
    const W = Object.assign({}, CAT_W);
    if (cat.preferred.score != null && present.length > 1) { const others = present.filter((k) => k !== "preferred").reduce((a, k) => a + CAT_W[k], 0); W.preferred = Math.min(CAT_W.preferred, 0.25 * others); }
    const wsum = present.reduce((a, k) => a + W[k], 0);
    let score = (100 * present.reduce((a, k) => a + W[k] * cat[k].score, 0)) / wsum;
    // Only 1–2 recognizable requirements: too little to call it strong.
    const total = present.reduce((a, k) => a + cat[k].n, 0);
    if (total < 3) score = Math.min(score, 70);
    // A must-have skill with no credit and no alternative met blocks "Strong fit". Tool-only gaps don't.
    if (mandatoryMissing.length || units.some((u) => u.kind === "mandatory" && (u.unrecognized || []).length)) score = Math.min(score, 74);
    if (cat.mandatory.n >= 2 && cat.mandatory.missing / cat.mandatory.n >= 0.5) score = Math.min(score, 59);
    score = Math.round(score);
    const label = score >= 80 ? "Strong fit" : score >= 60 ? "Good fit" : score >= 40 ? "Partial fit" : "Weak fit";
    return { score, label, cat, mandatoryMissing };
  }

  // ---------- Resume pick (requirement-based) ----------
  function pickResume(units, P, title) {
    if (!P.resumes.length) return { name: "", best: "", noClearWinner: false, reasons: [], ranking: [] };
    const KW = { mandatory: 3, duty: 2, preferred: 1 };
    const ranking = P.resumes.map((r) => {
      let raw = 0; const seen = new Set(), covered = [];
      ["mandatory", "duty", "preferred"].forEach((kind) => units.filter((u) => u.kind === kind).forEach((u) => {
        u.groups.forEach((g) => {
          const key = groupKey(g); if (seen.has(key)) return; seen.add(key);
          const hit = g.find((t) => r.keys.has(t.key));
          if (hit) { raw += KW[kind]; covered.push({ kind, label: hit.label }); }
        });
        // Resume-only phrases supplement the dictionary without duplicate credit for a known alias.
        P.resumeTerms.forEach((t) => {
          const key = "resume:" + t.key;
          if (!seen.has(key) && r.keys.has(t.key) && t.res.some((re) => test(re, u.text))) {
            seen.add(key); raw += KW[kind] * 0.5; covered.push({ kind, label: t.label });
          }
        });
      }));
      const score = raw;
      return { name: r.name, score: Math.round(score * 10) / 10, covered, fromText: r.fromText };
    }).sort((a, b) => b.score - a.score);
    const top = ranking[0], second = ranking[1];
    const noClearWinner = !top.score || (!!second && top.score - second.score < Math.max(0.5, 0.12 * top.score));
    const uniq = (arr) => [...new Set(arr)];
    const mand = uniq(top.covered.filter((c) => c.kind === "mandatory").map((c) => c.label));
    const other = uniq(top.covered.filter((c) => c.kind !== "mandatory").map((c) => c.label));
    const hasMand = units.some((u) => u.kind === "mandatory" && u.groups.length);
    const reasons = top.score ? [
      hasMand ? top.name + " covers " + mand.length + " must-have skill(s)" + (mand.length ? ": " + mand.slice(0, 4).join(", ") : "") + "." : "",
      (hasMand ? "Also covers " : top.name + " covers ") + other.length + " duty/preferred skill(s)" + (other.length ? ": " + other.slice(0, 4).join(", ") : "") + (top.fromText ? " (from your pasted resume)." : " (from its keyword list)."),
      second ? (noClearWinner ? "Close to " : "Ahead of ") + second.name + " (" + top.score + " vs " + second.score + ")." : ""
    ].filter(Boolean) : ["None of your resume versions match this job's requirements."];
    return { name: noClearWinner ? "" : top.name, best: top.name, noClearWinner, reasons, ranking: ranking.map((r) => ({ name: r.name, score: r.score })) };
  }

  // ---------- Role match (shown, not part of the fit score) ----------
  function roleMatch(title, P) {
    if (!P.roles.length) return { match: "unknown", text: "No target titles in your profile." };
    const tl = title.toLowerCase();
    const STOP = new Set(["engineer", "engineering", "and", "the", "of", "i", "ii", "new", "grad", "&", "-", "/"]);
    let best = 0;
    P.roles.forEach((r) => {
      if (tl.includes(r)) best = 1;
      const toks = r.split(/[\s/,-]+/).filter((x) => x && !STOP.has(x));
      if (toks.length) best = Math.max(best, toks.filter((x) => new RegExp("(?<![a-z0-9])" + esc(x) + "(?![a-z0-9])").test(tl)).length / toks.length);
    });
    if (/\b(dv|verification)\b/.test(tl) && P.roles.some((r) => /verification|\bdv\b/.test(r))) best = Math.max(best, 0.95);
    return best >= 0.9 ? { match: "match", text: "Title matches your targets." } : best >= 0.5 ? { match: "partial", text: "Title partly matches your targets." } : { match: "none", text: title ? "Title isn't one of your targets." : "No title found." };
  }

  // ---------- Main ----------
  function score(input, profile) {
    const P = prepare(profile);
    const title = String(input.role || "").trim();
    const all = String(input.text || "");
    const lines = splitLines(all);
    const units = buildUnits(lines, P);
    const conf = confidence(input, lines, units, title);
    const fit = assess(units, P);
    const elig = eligibility(lines, all, title, P, conf);
    const role = roleMatch(title, P);
    const resume = pickResume(units, P, title);

    const proofFor = (t) => { const pl = P.projects.find((line) => t.res.some((re) => test(re, line))); return pl ? clip(pl).slice(0, 110) : ""; };
    const seen = new Set(), matches = [], gaps = [], dontClaim = [];
    const order = { mandatory: 0, duty: 1, preferred: 2 };
    units.slice().sort((a, b) => order[a.kind] - order[b.kind]).forEach((u) => (u.groupResults || []).forEach((g) => {
      if (g.credit > 0 && g.by) {
        const k = "m" + g.by.key; if (seen.has(k)) return; seen.add(k);
        matches.push({ label: g.by.label, level: g.via ? "transfer" : g.credit >= 1 ? "strong" : "familiar", via: g.via, proof: proofFor(g.by), kind: u.kind, req: u.kind === "mandatory" });
      } else if (g.credit === 0) {
        const k = "g" + g.terms.map((t) => t.key).join("|"); if (seen.has(k)) return; seen.add(k);
        const dc = g.terms.filter((t) => P.mustKeys.has(t.key));
        if (dc.length) dontClaim.push({ label: dc.map((t) => t.label).join(" / "), kind: u.kind, req: u.kind === "mandatory", evidence: clip(u.text) });
        gaps.push({ label: g.terms.map((t) => t.label).join(" or "), kind: u.kind, tool: g.toolOnly, req: u.kind === "mandatory" });
      }
    }));
    gaps.sort((a, b) => order[a.kind] - order[b.kind] || (a.tool ? 1 : 0) - (b.tool ? 1 : 0));

    const flags = elig.flags.map((f) => ({ type: f.status === "blocked" ? "block" : f.status === "review" ? "risk" : f.status === "ok" ? "good" : "info", text: f.text, evidence: f.evidence, topic: f.topic }));
    if (input.company && P.companies.some((c) => String(input.company).toLowerCase().includes(c))) flags.push({ type: "good", text: input.company + " is on your target list.", evidence: "", topic: "target" });
    const avoidHit = P.avoid.find((a) => new RegExp("(?<![a-z0-9])" + esc(a) + "(?![a-z0-9])", "i").test(title));
    if (avoidHit) flags.unshift({ type: "risk", text: "Title contains “" + avoidHit + "” (on your avoid list).", evidence: title, topic: "avoid" });

    const pc = (x) => (x == null ? null : Math.round(x * 100));
    return {
      version: 5,
      score: fit.score, fitLabel: fit.label, verdict: elig.status === "blocked" ? "Not eligible" : fit.label,
      eligibility: elig, confidence: conf, fit, role,
      resume: resume.name, resumePick: resume,
      requirements: units.map((u) => ({ id: u.id, kind: u.kind, section: u.section, text: u.text, unrecognized: u.unrecognized || [], status: u.status, credit: u.credit,
        groups: (u.groupResults || []).map((g) => ({ options: g.terms.map((t) => t.label), credit: g.credit, by: g.by ? g.by.label : null, via: g.via, tool: g.toolOnly })), dontClaim: u.dontClaim })),
      summary: fit.cat,
      parts: { mandatory: pc(fit.cat.mandatory.score), duty: pc(fit.cat.duty.score), preferred: pc(fit.cat.preferred.score) },
      matches, gaps, dontClaim, flags,
      lowConfidence: conf.level === "low"
    };
  }

  root.JobMatch = { fields, _pathsIn: (t) => pathsIn(t), score, splitLines, prepare, DICT: D.map((d) => [d.label]), MAX_TEXT: 20000 };
  if (typeof module !== "undefined") module.exports = root.JobMatch;
})(typeof self !== "undefined" ? self : globalThis);
