// CTS themes. Each theme has light + dark palettes, fonts, and a little personality (background, ring style, chart style).
// applyTheme(document, profile, overrideName?) sets CSS variables on :root and data-theme / data-motion on <html>.
(function (root) {
  const F = {
    bodoni: '"Bodoni Moda", "Bodoni 72", Didot, Georgia, serif',
    manrope: 'Manrope, system-ui, -apple-system, "Segoe UI", sans-serif',
    mono: '"JetBrains Mono", ui-monospace, Menlo, monospace',
    georgia: 'Georgia, "Iowan Old Style", "Times New Roman", serif'
  };
  const circuit = (c) => `url("data:image/svg+xml,${encodeURIComponent(`<svg xmlns='http://www.w3.org/2000/svg' width='160' height='160'><g fill='none' stroke='${c}' stroke-width='1'><path d='M0 40h40l20 20h40l20-20h40'/><path d='M40 160v-40l20-20v-30'/><path d='M120 0v30l-20 20h-30'/><path d='M100 160v-30l30-30h30'/></g><g fill='${c}'><circle cx='60' cy='70' r='2.5'/><circle cx='70' cy='50' r='2.5'/><circle cx='130' cy='100' r='2.5'/><circle cx='40' cy='40' r='2.5'/></g></svg>`)}")`;
  const grid = (c, s) => `linear-gradient(${c} 1px, transparent 1px) 0 0 / ${s}px ${s}px, linear-gradient(90deg, ${c} 1px, transparent 1px) 0 0 / ${s}px ${s}px`;

  const THEMES = {
    tapeout: {
      name: "Tapeout", blurb: "White, black, burgundy",
      light: { bg: "#ffffff", surface: "#ffffff", raise: "#fafafa", ink: "#0b0b0b", muted: "#6e6e6e", line: "#e7e7e7", accent: "#7a1f2b", onInk: "#ffffff", bad: "#a3192b", warn: "#8a5a00", good: "#2f6b3f" },
      dark: { bg: "#0a0a0a", surface: "#111111", raise: "#151515", ink: "#f4f4f4", muted: "#9c9c9c", line: "#262626", accent: "#c64a5d", onInk: "#0a0a0a", bad: "#ef6b7c", warn: "#e0b25c", good: "#7cc58f" },
      fonts: { display: F.bodoni, ui: F.manrope, mono: F.mono }
    },
    silicon: {
      name: "Silicon", blurb: "Charcoal, copper, circuit traces", prefers: "dark",
      light: { bg: "#f7f4f0", surface: "#ffffff", raise: "#f3efe9", ink: "#1d1a17", muted: "#6f675e", line: "#e4ddd3", accent: "#a5582a", onInk: "#ffffff", bad: "#a3192b", warn: "#8a5a00", good: "#2f6b3f" },
      dark: { bg: "#101113", surface: "#16181b", raise: "#1b1e22", ink: "#ece8e2", muted: "#9a948b", line: "#2a2d31", accent: "#d4884a", onInk: "#101113", bad: "#ef6b7c", warn: "#e0b25c", good: "#7cc58f" },
      fonts: { display: F.manrope, ui: F.manrope, mono: F.mono },
      bg: { light: circuit("rgba(165,88,42,.10)"), dark: circuit("rgba(212,136,74,.10)") },
      glow: true
    },
    waveform: {
      name: "Waveform", blurb: "Terminal green, signal traces", prefers: "dark", chart: "trace",
      light: { bg: "#f2f7f3", surface: "#ffffff", raise: "#eaf3ec", ink: "#0f2416", muted: "#55705c", line: "#d3e3d7", accent: "#0f8a43", onInk: "#ffffff", bad: "#b3261e", warn: "#8a5a00", good: "#0f8a43" },
      dark: { bg: "#070a08", surface: "#0c120e", raise: "#101812", ink: "#c9f5d4", muted: "#6f9a7a", line: "#1b2a20", accent: "#39ff88", onInk: "#06110a", bad: "#ff6b6b", warn: "#ffd166", good: "#39ff88" },
      fonts: { display: F.mono, ui: F.mono, mono: F.mono },
      bg: { light: "repeating-linear-gradient(0deg, rgba(15,138,67,.035) 0 1px, transparent 1px 4px)", dark: "repeating-linear-gradient(0deg, rgba(57,255,136,.035) 0 1px, transparent 1px 4px)" },
      glow: true
    },
    wafer: {
      name: "Wafer", blurb: "Soft gray, iridescent rings",
      light: { bg: "#f4f5f8", surface: "#ffffff", raise: "#f0f1f6", ink: "#14151a", muted: "#6b6f7d", line: "#e2e4ec", accent: "#5b5bd6", onInk: "#ffffff", bad: "#c2185b", warn: "#8a5a00", good: "#2e7d5b" },
      dark: { bg: "#0e0f14", surface: "#15161d", raise: "#1a1b24", ink: "#eef0f7", muted: "#9aa0b4", line: "#272a37", accent: "#8f8cff", onInk: "#0e0f14", bad: "#ff7aa8", warn: "#ffcf70", good: "#6fd6a8" },
      fonts: { display: F.bodoni, ui: F.manrope, mono: F.mono },
      iris: true
    },
    blueprint: {
      name: "Blueprint", blurb: "Deep blue, drafting grid", prefers: "dark",
      light: { bg: "#eef4fb", surface: "#f7fbff", raise: "#e6eef8", ink: "#0d2747", muted: "#4f6b8f", line: "#bcd0ea", accent: "#1f5fbf", onInk: "#ffffff", bad: "#b3261e", warn: "#8a5a00", good: "#1e7a4c" },
      dark: { bg: "#0b2442", surface: "#0e2c50", raise: "#11325a", ink: "#eaf2ff", muted: "#9fb6d6", line: "#2c5283", accent: "#7fd1ff", onInk: "#0b2442", bad: "#ff8a80", warn: "#ffd166", good: "#8ee3b5" },
      fonts: { display: F.mono, ui: F.manrope, mono: F.mono },
      bg: { light: grid("rgba(31,95,191,.08)", 24), dark: grid("rgba(255,255,255,.06)", 24) },
      dashed: true
    },
    paper: {
      name: "Paper", blurb: "Warm off-white, serif, quiet",
      light: { bg: "#f6f1e7", surface: "#fbf8f1", raise: "#f1ebde", ink: "#2b2620", muted: "#7a6f60", line: "#e2d8c5", accent: "#8a3b12", onInk: "#fbf8f1", bad: "#9b1c1c", warn: "#8a5a00", good: "#3d6b35" },
      dark: { bg: "#1c1915", surface: "#23201b", raise: "#2a2620", ink: "#efe7d8", muted: "#a89a85", line: "#3a342c", accent: "#e09a6a", onInk: "#1c1915", bad: "#ef8a80", warn: "#e0b25c", good: "#9cc38f" },
      fonts: { display: F.bodoni, ui: F.georgia, mono: F.mono }
    },
    custom: {
      name: "Custom", blurb: "Tapeout with your own accent",
      light: null, dark: null, fonts: null, base: "tapeout"
    }
  };
  const ORDER = ["tapeout", "silicon", "waveform", "wafer", "blueprint", "paper", "custom"];

  function lighten(hex, amt) {
    const m = /^#?([0-9a-f]{6})$/i.exec(hex || ""); if (!m) return hex;
    const n = parseInt(m[1], 16), c = [n >> 16, (n >> 8) & 255, n & 255].map((v) => Math.round(v + (255 - v) * amt));
    return "#" + c.map((v) => v.toString(16).padStart(2, "0")).join("");
  }
  function resolve(name, profile) {
    const t = Object.hasOwn(THEMES,name) ? THEMES[name] : THEMES.tapeout;
    if (name !== "custom") return t;
    const base = THEMES.tapeout, a = /^#[0-9a-f]{6}$/i.test((profile && profile.accent) || "") ? profile.accent : "#7a1f2b";
    return Object.assign({}, base, { name: "Custom", light: Object.assign({}, base.light, { accent: a }), dark: Object.assign({}, base.dark, { accent: lighten(a, 0.35) }) });
  }
  const vars = (p, f) => `--bg:${p.bg};--surface:${p.surface};--raise:${p.raise};--ink:${p.ink};--muted:${p.muted};--line:${p.line};--accent:${p.accent};--on-ink:${p.onInk};--bad:${p.bad};--warn:${p.warn};--good:${p.good};--display:${f.display};--ui:${f.ui};--mono:${f.mono};--font-display:${f.display};--font-ui:${f.ui};--font-mono:${f.mono};--soft:color-mix(in srgb, ${p.accent} 10%, transparent);`;
  // CSS text for a selector (":root" for pages, ".wrap" inside the on-page badge's shadow DOM)
  function cssFor(name, mode, profile, sel) {
    const t = resolve(name, profile), f = t.fonts || THEMES.tapeout.fonts;
    sel = sel || ":root";
    const bgL = (t.bg && t.bg.light) || "none", bgD = (t.bg && t.bg.dark) || "none";
    const L = `${sel}{${vars(t.light, f)}--pattern:${bgL};color-scheme:light}`;
    const Dk = `${sel}{${vars(t.dark, f)}--pattern:${bgD};color-scheme:dark}`;
    if (mode === "light") return L;
    if (mode === "dark") return Dk;
    return L + `@media (prefers-color-scheme: dark){${Dk}}`;
  }
  // Decorations that depend on the theme (kept small)
  const DECOR = `
html[data-theme] body{background-image:var(--pattern);background-attachment:fixed}
html.theming *, html.theming *::before, html.theming *::after{transition:background-color .45s ease, color .45s ease, border-color .45s ease, fill .45s ease, stroke .45s ease !important}
html[data-theme="silicon"] .ring .val, html[data-theme="waveform"] .ring .val{filter:drop-shadow(0 0 3px var(--accent))}
html[data-theme="waveform"] .kpi .n, html[data-theme="waveform"] h1{letter-spacing:-.04em}
html[data-theme="waveform"] .card, html[data-theme="waveform"] .row, html[data-theme="waveform"] .kcard{box-shadow:inset 0 0 0 1px color-mix(in srgb, var(--accent) 12%, transparent)}
html[data-theme="wafer"] .ring .val{animation:cts-iris 6s ease-in-out infinite alternate}
@keyframes cts-iris{0%{filter:hue-rotate(-35deg) saturate(1.2)}100%{filter:hue-rotate(45deg) saturate(1.4)}}
html[data-theme="blueprint"] .card, html[data-theme="blueprint"] .row, html[data-theme="blueprint"] .kcard, html[data-theme="blueprint"] .col{border-style:dashed}
html[data-theme="blueprint"] h1, html[data-theme="blueprint"] h2{text-transform:uppercase;letter-spacing:.06em}
html[data-theme="paper"] .row, html[data-theme="paper"] .card{box-shadow:0 1px 0 var(--line)}
html[data-motion="subtle"] .ring .val{animation:none!important}
html[data-motion="subtle"] .row, html[data-motion="subtle"] .card, html[data-motion="subtle"] .kcard{animation-duration:.2s!important;animation-delay:0s!important}
html[data-motion="off"] *, html[data-motion="off"] *::before, html[data-motion="off"] *::after{animation:none!important;transition:none!important}
`;
  function applyTheme(doc, profile, override) {
    profile = profile || {};
    const name = override || profile.theme || "tapeout", mode = profile.themeMode || "auto";
    let s = doc.getElementById("cts-theme");
    if (!s) { s = doc.createElement("style"); s.id = "cts-theme"; (doc.head || doc.documentElement).appendChild(s); }
    s.textContent = cssFor(name, mode, profile) + DECOR;
    const colors=root.RoleArt?.roles[name];
    const branding=colors?colors.slice(2,5):["#81243b","#ffd7dd","#431224"];
    ["--brand","--glow","--deep"].forEach((key,i)=>doc.documentElement.style.setProperty(key,branding[i]));
    doc.documentElement.dataset.theme = name;
    doc.documentElement.dataset.motion = matchMedia("(prefers-reduced-motion: reduce)").matches ? "off" : (profile.motion || "full");
    return resolve(name, profile);
  }
  function crossfade(doc) { doc.documentElement.classList.add("theming"); clearTimeout(doc._ctsFade); doc._ctsFade = setTimeout(() => doc.documentElement.classList.remove("theming"), 500); }
  function swatch(name, profile) { const t = resolve(name, profile), m = t.prefers === "dark" ? t.dark : t.light; return { name: t.name, blurb: t.blurb, bg: m.bg, surface: m.surface, ink: m.ink, accent: m.accent, line: m.line }; }
  const flags = (name) => { const t = THEMES[name] || {}; return { chart: t.chart || "bars", glow: !!t.glow, iris: !!t.iris }; };

  root.CTSThemes = { THEMES, ORDER, applyTheme, cssFor, crossfade, swatch, flags, resolve };
})(typeof self !== "undefined" ? self : globalThis);
