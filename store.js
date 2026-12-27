// CTS shared data layer: schema upgrades, backups, portals, contacts.
// Everything lives in (self.CTSWeb || chrome).storage.local:
//   jobs[]  profile{}  contacts[]  portals{}  schemaVersion  backupState{}  reminderState{}
(function (root) {
  const SCHEMA = 5;
  const KEYS = ["jobs", "profile", "contacts", "portals", "schemaVersion"];
  const keyOf = (j) => (String(j.company || "") + "|" + String(j.jobIds || j.role || "")).toLowerCase();
  const uid = (p) => (p || "id") + "-" + Date.now().toString(36) + "-" + Math.random().toString(36).slice(2, 7);

  // ---------- Upgrades: run on every update and on load; safe to run many times ----------
  function migrateData(d) {
    const out = { jobs: Array.isArray(d.jobs) ? d.jobs : [], profile: d.profile || null, contacts: Array.isArray(d.contacts) ? d.contacts : [], portals: d.portals && typeof d.portals === "object" ? d.portals : {} };
    const seen = new Set();
    out.jobs = out.jobs.filter((j) => j && (j.company || j.role)).map((j) => {
      const x = Object.assign({}, j);
      if (!x.key) x.key = keyOf(x);
      while (seen.has(x.key)) x.key += "|" + Math.random().toString(36).slice(2, 5);
      seen.add(x.key);
      if (!x.status) x.status = "Applied";
      if (!Array.isArray(x.interviews)) x.interviews = [];
      if (x.referral && typeof x.referral !== "object") x.referral = null;
      if (x.jd && !x.jdMeta) x.jdMeta = { source: "block" };
      if (x.fit && x.fit.score !== undefined && x.fit.eligibility === undefined) x.fit = null;   // old v3 summary — re-scored live
      delete x.synced;
      return x;
    });
    if (out.profile) {
      const p = Object.assign({}, out.profile);
      delete p.trackerUrl;
      if (!p.theme) p.theme = p.accent && p.accent.toLowerCase() !== "#7a1f2b" ? "custom" : "tapeout";
      if (!p.themeMode) p.themeMode = "auto";
      if (!p.motion) p.motion = "full";
      if (p.reminders === undefined) p.reminders = true;
      if (p.reminderHour === undefined) p.reminderHour = 9;
      if (p.autoBackup === undefined) p.autoBackup = true;
      out.profile = p;
    }
    out.contacts = out.contacts.filter(Boolean).map((c) => Object.assign({ id: uid("c"), name: "", company: "", role: "", howMet: "", link: "", lastContact: "", notes: "" }, c));
    return out;
  }
  async function migrate() {
    const r = await (self.CTSWeb || chrome).storage.local.get(KEYS);
    const before = r.schemaVersion || 0;
    const m = migrateData(r);
    await (self.CTSWeb || chrome).storage.local.set({ jobs: m.jobs, contacts: m.contacts, portals: m.portals, schemaVersion: SCHEMA, ...(m.profile ? { profile: m.profile } : {}) });
    return { from: before, to: SCHEMA, jobs: m.jobs.length };
  }

  // ---------- Backups ----------
  async function snapshot() {
    const r = await (self.CTSWeb || chrome).storage.local.get(KEYS);
    return { ctsBackup: SCHEMA, at: new Date().toISOString(), profile: r.profile || null, jobs: r.jobs || [], contacts: r.contacts || [], portals: r.portals || {} };
  }
  function hashOf(obj) {   // small, fast change detector
    const s = JSON.stringify([obj.profile, obj.jobs, obj.contacts, obj.portals]);
    let h = 2166136261;
    for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); }
    return (h >>> 0).toString(16) + ":" + s.length;
  }
  // Accepts: a CTS backup, an old Job Saver backup {jobs}, a plain jobs array, or a profile export.
  function parseBackup(data) {
    if (Array.isArray(data)) return { jobs: data };
    if (!data || typeof data !== "object") throw new Error("not a backup");
    if (data.ctsBackup || data.jobSaverBackup || data.jobs) return { jobs: data.jobs || [], profile: data.profile || null, contacts: data.contacts || [], portals: data.portals || {} };
    if ("strongSkills" in data || data.jobSaverProfile) return { profile: data };
    throw new Error("not a backup");
  }
  // Merge a backup into what's stored. Never deletes; existing jobs keep their newer status.
  async function restore(data, opts) {
    opts = opts || {};
    const b = migrateData(parseBackup(data));
    const r = await (self.CTSWeb || chrome).storage.local.get(KEYS);
    const cur = migrateData(r);
    const have = new Map(cur.jobs.map((j) => [j.key, j]));
    let added = 0;
    b.jobs.forEach((j) => { if (!have.has(j.key)) { cur.jobs.push(j); have.set(j.key, j); added++; } });
    const cids = new Set(cur.contacts.map((c) => c.id));
    let people = 0;
    b.contacts.forEach((c) => { if (!cids.has(c.id)) { cur.contacts.push(c); people++; } });
    Object.keys(b.portals || {}).forEach((k) => { if (!cur.portals[k]) cur.portals[k] = b.portals[k]; });
    const set = { jobs: cur.jobs, contacts: cur.contacts, portals: cur.portals, schemaVersion: SCHEMA };
    let profile = false;
    if (b.profile && (opts.overwriteProfile || !cur.profile || (!cur.profile.name && !cur.profile.strongSkills && !cur.profile.familiarSkills))) { set.profile = b.profile; profile = true; }
    await (self.CTSWeb || chrome).storage.local.set(set);
    return { added, people, profile };
  }

  // ---------- Portals ("My applications" pages you've visited) ----------
  async function notePortal(host, url, company, count) {
    const r = await (self.CTSWeb || chrome).storage.local.get("portals");
    const portals = r.portals || {};
    portals[host] = { host, url, company, count, lastChecked: new Date().toISOString() };
    await (self.CTSWeb || chrome).storage.local.set({ portals });
  }

  // ---------- Contacts ----------
  async function getContacts() { const r = await (self.CTSWeb || chrome).storage.local.get("contacts"); return r.contacts || []; }
  async function saveContacts(list) { await (self.CTSWeb || chrome).storage.local.set({ contacts: list }); }

  root.CTSStore = { SCHEMA, KEYS, keyOf, uid, migrate, migrateData, snapshot, hashOf, parseBackup, restore, notePortal, getContacts, saveContacts };
})(typeof self !== "undefined" ? self : globalThis);
