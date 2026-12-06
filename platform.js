"use strict";
/* Orilab platform katmanı: hesaplar, laboratuvar–klinik bağlantısı, ortak iş kayıtları ve bildirimler.
   Veriler Orilab API'de (Cloudflare Worker + D1) tutulur; her cihaz aynı kayıtları görür.
   Okuma işlevleri önbellekten eşzamanlı çalışır, değişiklik yapan işlevler Promise döndürür. */
const Platform = (() => {
  const PROD_API = "https://orilab-api.orilab-api.workers.dev";
  const LOCAL = ["localhost", "127.0.0.1", "[::1]"].includes(location.hostname);
  const API = (LOCAL && localStorage.getItem("orilab-api")) || (LOCAL ? "http://127.0.0.1:8787" : PROD_API);
  const TOKEN_KEY = "orilab-token-v3";
  const POLL_MS = 8000;
  const listeners = new Set();
  let state = null;          // { revision, me, org, orgs, users, jobs, notifications }
  let etag = "";
  let setupNeeded = false;
  let pollTimer = null;

  const STAGES = {
    talep: { label: "Laboratuvar onayı bekliyor", short: "Yeni talep", anim: "inbox", group: "talep" },
    kabul: { label: "İş kabul edildi", short: "Kabul", anim: "inbox", group: "kabul" },
    tasarim: { label: "Dijital tasarım yapılıyor", short: "Tasarım", anim: "design", group: "tasarim" },
    gecici: { label: "Geçici hazırlanıyor", short: "Geçici", anim: "print", group: "gecici" },
    gecici_basildi: { label: "Geçici basıldı", short: "Geçici", anim: "print", group: "gecici" },
    gecici_prova: { label: "Geçici provaya gönderildi", short: "Geçici prova", anim: "truck", group: "prova" },
    gecici_goruldu: { label: "Geçici prova görüldü", short: "Geçici prova", anim: "check", group: "prova" },
    gecici_duzeltme: { label: "Geçici düzeltiliyor", short: "Düzeltme", anim: "design", group: "gecici" },
    hekim_onay: { label: "Hekim onayladı", short: "Onaylandı", anim: "check", group: "tasarim" },
    kazima: { label: "CAM frezede kazınıyor", short: "Kazıma", anim: "mill", group: "kazima", hours: 2 },
    sinter: { label: "Sinter fırınında", short: "Sinter", anim: "furnace", group: "sinter", hours: 13 },
    uretim: { label: "Son işlemler yapılıyor", short: "Son işlemler", anim: "brush", group: "uretim" },
    prova: { label: "Provaya gönderildi", short: "Prova", anim: "truck", group: "prova" },
    hazir: { label: "Teslime hazır", short: "Hazır", anim: "box", group: "hazir" },
    teslim: { label: "Teslim edildi", short: "Teslim", anim: "done", group: "teslim" },
    red: { label: "Laboratuvar talebi reddetti", short: "Reddedildi", anim: "x", group: "red" }
  };
  const TIMELINE = [
    ["talep", "Talep"], ["kabul", "Kabul"], ["tasarim", "Tasarım"], ["kazima", "Kazıma"], ["sinter", "Sinter"],
    ["uretim", "Bitim"], ["prova", "Prova"], ["hazir", "Hazır"], ["teslim", "Teslim"]
  ];
  const WORK_TYPE_GROUPS = [
    ["Sabit protez", ["Diş üstü zirkon", "Monolitik zirkon", "E.max", "Lamine veneer", "Metal destekli porselen", "İnley / Onley", "Maryland", "Post-core"]],
    ["İmplant", ["İmplant üstü zirkon", "İmplant üstü metal porselen", "İmplant üstü hibrit", "All-on-4 / All-on-6 hibrit", "İmplant üstü barlı overdenture", "İmplant üstü barsız overdenture", "Kişiye özel abutment", "İmplant destekli overdenture"]],
    ["Hareketli protez", ["Total protez", "Bölümlü protez", "Esnek protez", "Tamir / Besleme"]],
    ["Geçici", ["Diş üstü geçici", "İmplant üstü geçici"]],
    ["Plak ve aparey", ["Gece plağı", "Şeffaf plak / Retainer", "Beyazlatma plağı", "Cerrahi rehber", "Mock-up / Wax-up"]]
  ];
  const WORK_TYPES = WORK_TYPE_GROUPS.flatMap(([, list]) => list);
  const workTypeOptions = (selected) => WORK_TYPE_GROUPS.map(([group, list]) => '<optgroup label="' + group + '">' +
    list.map((t) => "<option" + (t === selected ? " selected" : "") + ">" + t + "</option>").join("") + "</optgroup>").join("");

  /* --- İmplant ayrıntıları (bar, malzeme, tutucu, bağlantı, marka, sayı) --- */
  const IMPLANT_FIELDS = [
    ["bar", "Bar", ["Barsız", "Barlı"]],
    ["barMaterial", "Bar malzemesi", ["Titanyum", "Kobalt-krom", "Zirkonyum", "PEEK", "Diğer"]],
    ["retention", "Tutucu", ["Locator", "Top (ball)", "Klips", "Mıknatıs"]],
    ["connection", "Bağlantı", ["Vidalı", "Simante"]]
  ];
  const IMPLANT_BRANDS = ["Straumann", "Nobel Biocare", "Osstem", "Megagen", "Dentium", "Bego", "Zimmer Biomet", "Neodent", "MIS", "Bredent", "Medentika", "Implance", "Nucleoss"];
  const isImplantType = (t) => /implant|all-on|abutment/i.test(String(t || "").replace(/İ/g, "I"));
  const escA = (v) => String(v ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
  /** İmplant satırı: hepsi isteğe bağlı. Barsız seçilince bar malzemesi gizlenir. */
  function implantFields(id, value = {}, cls = "") {
    const v = value && typeof value === "object" ? value : {};
    const sel = ([key, label, opts]) => '<label data-imp-field="' + key + '"' + (key === "barMaterial" && v.bar === "Barsız" ? " hidden" : "") + ">" + label +
      '<select data-imp="' + key + '"><option value="">—</option>' + opts.map((o) => "<option" + (v[key] === o ? " selected" : "") + ">" + o + "</option>").join("") + "</select></label>";
    return '<fieldset class="implant-box ' + cls + '" id="' + id + '"><legend>İmplant</legend><div class="implant-grid">' + IMPLANT_FIELDS.map(sel).join("") +
      '<label>Marka<input data-imp="brand" maxlength="60" list="' + id + '-brands" autocomplete="off" placeholder="Örn. Straumann" value="' + escA(v.brand) + '"><datalist id="' + id + '-brands">' +
      IMPLANT_BRANDS.map((b) => '<option value="' + b + '">').join("") + "</datalist></label>" +
      '<label>İmplant sayısı<input data-imp="count" type="number" min="1" max="12" inputmode="numeric" value="' + escA(v.count) + '"></label></div></fieldset>';
  }
  /** Formdaki implant satırını okur; boşsa null */
  function readImplant(root) {
    const out = {};
    for (const el of root?.querySelectorAll("[data-imp]") || []) {
      const val = String(el.value || "").trim();
      if (!val || (el.dataset.imp === "barMaterial" && el.closest("[hidden]"))) continue;
      out[el.dataset.imp] = el.dataset.imp === "count" ? Math.min(12, Math.max(1, Number(val) || 0)) || undefined : val;
    }
    for (const k of Object.keys(out)) if (out[k] === undefined) delete out[k];
    return Object.keys(out).length ? out : null;
  }
  /** "Barlı · Titanyum · Klips · Vidalı · Straumann · 4 implant" */
  function implantSummary(imp) {
    if (!imp) return "";
    if (typeof imp === "string") return imp;
    return [imp.bar, imp.bar !== "Barsız" && imp.barMaterial ? imp.barMaterial + (imp.bar ? "" : " bar") : "", imp.retention, imp.connection, imp.brand, imp.count ? imp.count + " implant" : ""].filter(Boolean).join(" · ");
  }
  /** Bar seçimine göre malzeme alanını aç/kapat (her iki formda kullanılır) */
  document.addEventListener("change", (e) => {
    if (e.target.dataset?.imp !== "bar") return;
    const box = e.target.closest(".implant-box");
    const mat = box?.querySelector('[data-imp-field="barMaterial"]');
    if (mat) mat.hidden = e.target.value === "Barsız";
  });

  /* --- Oturum anahtarı --- */
  const getToken = () => { try { return sessionStorage.getItem(TOKEN_KEY) || localStorage.getItem(TOKEN_KEY) || ""; } catch { return ""; } };
  function setToken(t, remember) {
    try {
      sessionStorage.setItem(TOKEN_KEY, t);
      if (remember) localStorage.setItem(TOKEN_KEY, t); else localStorage.removeItem(TOKEN_KEY);
    } catch { /* yok say */ }
  }
  function clearToken() { try { sessionStorage.removeItem(TOKEN_KEY); localStorage.removeItem(TOKEN_KEY); } catch { /* yok say */ } }

  /* --- Sunucu --- */
  async function request(path, { method = "GET", body, conditional = false } = {}) {
    const headers = {};
    const t = getToken();
    if (t) headers.Authorization = "Bearer " + t;
    if (body !== undefined) headers["Content-Type"] = "application/json";
    if (conditional && etag) headers["If-None-Match"] = etag;
    let res;
    try {
      res = await fetch(API + path, { method, headers, body: body === undefined ? undefined : JSON.stringify(body), cache: "no-store" });
    } catch {
      const e = new Error("Sunucuya ulaşılamadı. İnternet bağlantınızı kontrol edin."); e.status = 0; e.offline = true; throw e;
    }
    if (res.status === 304) return null;
    let data = null;
    try { data = await res.json(); } catch { data = null; }
    if (!res.ok) {
      const e = new Error(data?.error || "İşlem tamamlanamadı (" + res.status + ")."); e.status = res.status;
      if (res.status === 401 && t) { clearToken(); state = null; emit(); }
      throw e;
    }
    const tag = res.headers.get("ETag");
    if (tag) etag = tag;
    return data;
  }
  function emit() { for (const fn of listeners) { try { fn(); } catch (e) { console.error(e); } } }
  function apply(next) {
    if (!next) return;
    const changed = !state || next.revision !== state.revision || next.me?.id !== state.me?.id;
    state = next;
    if (changed) emit();
  }
  async function refresh() {
    if (!getToken()) return;
    try { apply(await request("/api/state", { conditional: true })); } catch (e) { if (!e.offline) console.warn(e.message); }
  }
  function startPolling() {
    if (pollTimer) return;
    pollTimer = setInterval(() => { if (document.visibilityState === "visible") refresh(); }, POLL_MS);
    document.addEventListener("visibilitychange", () => { if (document.visibilityState === "visible") refresh(); });
    window.addEventListener("focus", refresh);
  }
  async function call(fn, args) {
    const out = await request("/api/call/" + fn, { method: "POST", body: args || {} });
    etag = "";
    apply(out.state);
    return out.result;
  }

  /* --- Dosyalar (tarama, fotoğraf) --- */
  const FILE_MAX = 25 * 1024 * 1024;
  const FILE_ACCEPT = ".stl,.ply,.obj,.3mf,.dcm,.zip,.rar,.7z,.jpg,.jpeg,.png,.webp,.heic,.heif,.gif,.pdf,.mp4,.mov";
  async function uploadFile(jobId, file, onProgress) {
    if (file.size > FILE_MAX) throw new Error(file.name + ": dosya en fazla 25 MB olabilir.");
    const t = getToken();
    const out = await new Promise((resolve, reject) => {
      const x = new XMLHttpRequest();
      x.open("POST", API + "/api/files/upload?job=" + encodeURIComponent(jobId));
      if (t) x.setRequestHeader("Authorization", "Bearer " + t);
      x.setRequestHeader("X-File-Name", encodeURIComponent(file.name));
      x.setRequestHeader("Content-Type", file.type || "application/octet-stream");
      if (onProgress) x.upload.onprogress = (e) => { if (e.lengthComputable) onProgress(e.loaded / e.total); };
      x.onload = () => { let d = null; try { d = JSON.parse(x.responseText); } catch { /* yok */ }
        if (x.status >= 200 && x.status < 300) resolve(d); else reject(new Error(d?.error || "Dosya yüklenemedi (" + x.status + ").")); };
      x.onerror = () => reject(new Error("Sunucuya ulaşılamadı. İnternet bağlantınızı kontrol edin."));
      x.send(file);
    });
    etag = "";
    apply(out.state);
    return out.file;
  }
  const blobCache = new Map();
  async function fileBlob(key) {
    if (blobCache.has(key)) return blobCache.get(key);
    const t = getToken();
    const res = await fetch(API + "/api/files/" + encodeURIComponent(key), { headers: t ? { Authorization: "Bearer " + t } : {} });
    if (!res.ok) { let d = null; try { d = await res.json(); } catch { /* yok */ } throw new Error(d?.error || "Dosya açılamadı."); }
    const url = URL.createObjectURL(await res.blob());
    blobCache.set(key, url);
    return url;
  }
  async function downloadFile(file) {
    const url = await fileBlob(file.key);
    const a = document.createElement("a");
    a.href = url; a.download = file.name; document.body.appendChild(a); a.click(); a.remove();
  }
  const deleteFile = (jobId, key) => call("deleteFile", { jobId, key });
  const fileUsage = () => call("fileUsage", {});
  const isImage = (f) => /^image\/(jpeg|png|webp|gif)$/i.test(f.type || "") || /\.(jpe?g|png|webp|gif)$/i.test(f.name || "");
  const fileSize = (n) => n >= 1048576 ? (n / 1048576).toFixed(1).replace(".", ",") + " MB" : Math.max(1, Math.round(n / 1024)) + " KB";

  async function ready() {
    if (getToken()) {
      try { etag = ""; apply(await request("/api/state")); } catch (e) { if (e.offline) throw e; }
    }
    if (!state) {
      try { setupNeeded = !!(await request("/api/status")).needsSetup; } catch (e) { if (e.offline) throw e; }
    }
    if (state) startPolling();
    return api;
  }

  /* --- Oturum --- */
  function session() {
    if (!state || !state.me || !state.org || state.me.active === false) return null;
    return { user: state.me, org: state.org };
  }
  const needsSetup = () => setupNeeded;
  async function login(email, password, remember) {
    const out = await request("/api/login", { method: "POST", body: { email, password } });
    setToken(out.token, remember);
    etag = "";
    apply(out.state);
    startPolling();
    return session();
  }
  async function setupLab(form) {
    const out = await request("/api/setup", { method: "POST", body: form });
    setToken(out.token, true);
    setupNeeded = false;
    apply(out.state);
    startPolling();
    return session();
  }
  function logout() {
    const t = getToken();
    clearToken();
    state = null;
    if (t) fetch(API + "/api/logout", { method: "POST", headers: { Authorization: "Bearer " + t } }).catch(() => {});
  }

  /* --- Okuma (önbellekten) --- */
  const list = (k) => (state && state[k]) || [];
  const users = () => list("users").slice().sort((a, b) => a.role.localeCompare(b.role) || String(a.name).localeCompare(String(b.name), "tr"));
  const org = (id) => list("orgs").find((o) => o.id === id);
  const labOrg = () => list("orgs").find((o) => o.type === "lab") || null;
  const labsOf = (clinicOrgId) => (org(clinicOrgId)?.labIds || []).map(org).filter(Boolean);
  const clinicsOf = (labId) => list("orgs").filter((o) => o.type === "clinic" && (o.labIds || []).includes(labId));
  const notificationsOf = (orgId) => list("notifications").filter((n) => n.orgId === orgId);
  const jobsOfLab = (labId) => list("jobs").filter((j) => j.labId === labId);
  const jobsOfClinic = (clinicOrgId) => list("jobs").filter((j) => j.clinicOrgId === clinicOrgId);
  const job = (id) => list("jobs").find((j) => j.id === Number(id));

  /* --- Değişiklikler (sunucuda) --- */
  const createAccount = (actor, form) => call("createAccount", form);
  const setPassword = (actor, userId, password) => call("setPassword", { userId, password });
  const setActive = (actor, userId, active) => call("setActive", { userId, active });
  const deleteAccount = (actor, userId) => call("deleteAccount", { userId });
  const importJobs = (actor, jobs) => call("importJobs", { jobs });
  const labData = () => (state && state.labData) || null;
  const saveLabData = (data) => call("saveLabData", { data });
  const setDoctors = (orgId, doctors) => call("setDoctors", { orgId, doctors });
  function markRead(orgId, id = null) {
    // Arayüz hemen güncellensin; sunucu arkadan onaylar
    for (const n of notificationsOf(orgId)) if (!id || n.id === id || n.jobId === Number(id)) n.read = true;
    emit();
    return call("markRead", { id }).catch(() => {});
  }
  const createJobByClinic = (clinicOrgId, labId, data) => call("createJobByClinic", { data });
  const createJobByLab = (labId, data) => call("createJobByLab", { data });
  const updateJobByLab = (labId, id, patch) => call("updateJobByLab", { id, patch });
  const deleteJobByLab = (labId, id, version) => call("deleteJobByLab", { id, version });
  const clinicAction = (clinicOrgId, id, action, note, _name, extra = {}) => call("clinicAction", { ...extra, id, action, note });

  /* --- Aşama ilerleme (sinter / kazıma geri sayımı) --- */
  function stageProgress(j, at = Date.now()) {
    const meta = STAGES[j.status];
    if (!meta?.hours) return null;
    const entry = [...(j.history || [])].reverse().find((h) => h.status === j.status);
    const start = entry ? Date.parse(entry.at) : Date.parse(j.updatedAt);
    const total = meta.hours * 3600e3;
    const elapsed = Math.max(0, at - start);
    return { start, total, elapsed, ratio: Math.min(1, elapsed / total), remaining: Math.max(0, total - elapsed), done: elapsed >= total };
  }
  function sinterTemp(ratio) {
    // Isıtma (%0–35) → bekleme 1530°C (%35–70) → soğuma (%70–100)
    if (ratio < 0.35) return Math.round(25 + (1530 - 25) * (ratio / 0.35));
    if (ratio < 0.7) return 1530;
    return Math.round(1530 - (1530 - 80) * ((ratio - 0.7) / 0.3));
  }

  const api = {
    STAGES, TIMELINE, WORK_TYPES, WORK_TYPE_GROUPS, workTypeOptions, isImplantType, implantFields, readImplant, implantSummary, API, ready, refresh, session, login, logout, needsSetup, setupLab, labOrg, users, createAccount, setPassword, setActive,
    deleteAccount, importJobs, labData, saveLabData, setDoctors, org, labsOf, clinicsOf, notificationsOf, markRead, jobsOfLab, jobsOfClinic, job, createJobByClinic, createJobByLab,
    updateJobByLab, deleteJobByLab, clinicAction, uploadFile, fileBlob, downloadFile, deleteFile, fileUsage, isImage, fileSize, FILE_ACCEPT, stageProgress, sinterTemp, onChange: (fn) => listeners.add(fn)
  };
  return api;
})();
