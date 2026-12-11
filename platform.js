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
    kazima: { label: "İş kazımada", short: "Kazıma", anim: "mill", group: "kazima", hours: 2 },
    sinter: { label: "Sinter fırınında", short: "Sinter", anim: "furnace", group: "sinter", hours: 13 },
    uretim: { label: "Üretimde", short: "Üretimde", anim: "brush", group: "uretim" },
    prova: { label: "Provaya gönderildi", short: "Prova", anim: "truck", group: "prova" },
    hazir: { label: "Teslime hazır", short: "Hazır", anim: "box", group: "hazir" },
    teslim: { label: "Teslim edildi", short: "Teslim", anim: "done", group: "teslim" },
    red: { label: "Laboratuvar talebi reddetti", short: "Reddedildi", anim: "x", group: "red" }
  };
  const TIMELINE = [
    ["talep", "Talep"], ["kabul", "Kabul"], ["tasarim", "Tasarım"], ["kazima", "Kazıma"], ["sinter", "Sinter"],
    ["uretim", "Bitim"], ["prova", "Prova"], ["hazir", "Hazır"], ["teslim", "Teslim"]
  ];
  /* İş türleri: gruplu ve açıklayıcı. Ayrıntı (malzeme, marka, renk tonu) hekim notuna yazılır. */
  const WORK_TYPE_GROUPS = [
    ["Sabit protez · diş üstü", ["Diş üstü zirkon", "Monolitik zirkon", "E.max", "Lamine veneer", "Metal destekli porselen", "Lazer sinter metal porselen",
      "İnley / Onley", "Endokron", "Maryland", "Post-core", "Teleskop kron", "Hassas tutuculu kron"]],
    ["İmplant üstü sabit · tek diş ve köprü", ["İmplant üstü zirkon", "İmplant üstü E.max", "İmplant üstü metal porselen", "Kişiye özel abutment"]],
    ["İmplant üstü sabit · tam çene", ["Toronto köprü", "Bar üstü zirkon köprü", "Monolitik zirkon tam çene", "All-on-4 / All-on-6 hibrit", "İmplant üstü hibrit"]],
    // Bir tür birden çok grupta olabilir (barlı işler kendi gruplarında da durur); WORK_TYPES tekildir
    ["İmplant üstü barlı", ["Barlı overdenture", "Bar üstü zirkon köprü", "Toronto köprü", "Monolitik zirkon tam çene", "Sadece bar"]],
    ["İmplant üstü hareketli · overdenture", ["Overdenture", "Barlı overdenture"]],
    ["Sadece alt yapı · diş yok", ["Sadece bar", "Sadece metal alt yapı", "Sadece zirkon alt yapı"]],
    ["Hareketli protez", ["Total protez", "İmmediat protez", "Bölümlü protez", "Akrilik bölümlü protez", "Esnek protez", "Hassas tutuculu protez",
      "Teleskopik protez", "Tamir / Besleme"]],
    ["Geçici", ["Diş üstü geçici", "İmplant üstü geçici"]],
    ["Plak ve aparey", ["Gece plağı", "Şeffaf plak / Retainer", "Beyazlatma plağı", "Sporcu ağız koruyucu", "Horlama apareyi", "Ortodontik aparey", "Cerrahi rehber"]],
    ["Model ve tasarım", ["Mock-up / Wax-up", "Dijital tasarım", "3D model baskısı", "Kişisel ölçü kaşığı", "Mum kapanış / kaide plak"]]
  ];
  /** Adı değişen eski iş türleri → yeni ad (eski kayıtlar ve fiyat listesi bozulmasın) */
  const TYPE_ALIASES = {
    "İmplant üstü bar": "Sadece bar",
    "İmplant üstü barlı overdenture": "Barlı overdenture",
    "İmplant üstü barsız overdenture": "Overdenture",
    "İmplant destekli overdenture": "Overdenture",
    "Barsız overdenture": "Overdenture",
    "Toronto köprü (bar + akrilik diş)": "Toronto köprü",
    "Bar üstü zirkon köprü (bar + zirkon diş)": "Bar üstü zirkon köprü",
    "Barlı overdenture (bar + çıkan protez)": "Barlı overdenture",
    "Barsız overdenture (locator / top)": "Overdenture",
    "Sadece bar (dişsiz)": "Sadece bar",
    "Dijital tasarım (yalnız tasarım)": "Dijital tasarım"
  };
  const canonicalType = (t) => TYPE_ALIASES[t] || t;
  /** Fiyat aramak için bir türün tüm adları (yeni ad + eski adlar) */
  const typeKeys = (t) => { const c = canonicalType(t); return [...new Set([t, c, ...Object.keys(TYPE_ALIASES).filter((k) => TYPE_ALIASES[k] === c)])]; };
  const WORK_TYPES = [...new Set(WORK_TYPE_GROUPS.flatMap(([, list]) => list))];
  /* Bar / overdenture işlerinde ek malzeme seçimi (barlı mı barsız mı burada belirlenir) */
  const BAR_MATERIALS = ["Titanyum bar", "Kobalt-krom bar", "Zirkon bar", "PEEK bar"];
  // Barlı işler "İmplant üstü barlı" grubundan seçilir; Overdenture yalnızca barsız (eski kayıtlardaki bar malzemesi korunur)
  const MATERIALS = { "Overdenture": ["Barsız · locator / top"], "Barlı overdenture": BAR_MATERIALS, "Bar üstü zirkon köprü": BAR_MATERIALS, "Toronto köprü": BAR_MATERIALS, "Monolitik zirkon tam çene": BAR_MATERIALS, "Sadece bar": BAR_MATERIALS };
  /** Bu iş türü için malzeme seçenekleri (yoksa boş liste) */
  const materialsFor = (t) => MATERIALS[canonicalType(t)] || [];
  /** Serbest metindeki bar malzemesini listedeki ada çevirir ("titanyum" → "Titanyum bar") */
  const barMaterialFrom = (s) => {
    const t = String(s || "").toLocaleLowerCase("tr-TR");
    return /titan/.test(t) ? "Titanyum bar" : /kobalt|krom|co-?cr/.test(t) ? "Kobalt-krom bar" : /zirkon/.test(t) ? "Zirkon bar" : /peek/.test(t) ? "PEEK bar" : "";
  };
  /** Eski "Barlı / Barsız overdenture" kayıtlarından malzemeyi çıkarır (eski implant ayrıntısındaki bar malzemesi de okunur) */
  const legacyMaterial = (job) => {
    if (job?.material) return job.material;
    const type = String(job?.type || "").toLocaleLowerCase("tr-TR");
    if (/barsız/.test(type)) return "Barsız · locator / top";
    const imp = job?.implant;
    const fromImplant = imp && typeof imp === "object" ? barMaterialFrom(imp.barMaterial) || barMaterialFrom(imp.bar) : barMaterialFrom(imp);
    return materialsFor(job?.type).length ? fromImplant : "";
  };
  /** Malzeme seçenekleri; kayıtlı değer listede yoksa (eski kayıt) o da seçenek olarak korunur */
  const materialOptions = (t, selected) => {
    const list = materialsFor(t);
    const all = selected && list.length && !list.includes(selected) ? [...list, selected] : list;
    return '<option value="">Seçilmedi</option>' + all.map((m) => "<option" + (m === selected ? " selected" : "") + ">" + m + "</option>").join("");
  };
  /** En çok kullanılan iş türleri (kayıtlardaki sayıya göre, en fazla n tane) */
  const frequentTypes = (jobs, n = 5) => {
    const counts = new Map();
    for (const j of jobs || []) { const t = canonicalType(j?.type); if (WORK_TYPES.includes(t)) counts.set(t, (counts.get(t) || 0) + 1); }
    return [...counts].sort((a, b) => b[1] - a[1] || WORK_TYPES.indexOf(a[0]) - WORK_TYPES.indexOf(b[0])).slice(0, n).map(([t]) => t);
  };
  /** İş türü seçenekleri; sık kullanılanlar en üstte, ardından gruplar */
  const workTypeOptions = (selected, top = []) => {
    let pending = canonicalType(selected); // birden çok grupta olan tür yalnızca ilk yerinde seçili işaretlenir
    const opt = (t) => { const on = t === pending; if (on) pending = null; return "<option" + (on ? " selected" : "") + ">" + t + "</option>"; };
    return top.map((t) => "<option>" + t + "</option>").join("") +
      WORK_TYPE_GROUPS.map(([group, list]) => '<optgroup label="' + group + '">' + list.map(opt).join("") + "</optgroup>").join("");
  };

  /* --- İş türüne göre aşama anlatımı ve animasyon ---
     Her işin üretimi farklıdır: total protezde dişler dizilir, implantta üst yapı hazırlanır, plak termoformla basılır. */
  function typeFamily(type) {
    // Eski "Barlı overdenture" adları tek "Overdenture" türüne eşlendi; barlı olduğu bilgisi eski addan okunur
    if (/barlı overdenture/.test(String(type || "").toLocaleLowerCase("tr-TR"))) return "bar";
    const t = String(canonicalType(type) || "").toLocaleLowerCase("tr-TR");
    if (/abutment/.test(t)) return "abutment";
    if (/sadece bar/.test(t)) return "bar";
    if (/overdenture/.test(t)) return "implant";
    if (/toronto|all-on|hibrit|bar üstü/.test(t)) return "hibrit";
    if (/tam çene/.test(t)) return "seramik";
    if (/geçici/.test(t)) return "gecici";
    if (/implant/.test(t)) return "implant";
    if (/total|immediat/.test(t)) return "total";
    if (/bölümlü|hassas tutuculu protez|teleskopik/.test(t)) return "bolumlu";
    if (/esnek/.test(t)) return "esnek";
    if (/tamir|besleme/.test(t)) return "tamir";
    if (/cerrahi rehber|3d model/.test(t)) return "rehber";
    if (/mock-up|wax-up|mum |kaşı/.test(t)) return "waxup";
    if (/plak|retainer|plağı|koruyucu|aparey/.test(t)) return "plak";
    if (/dijital tasarım/.test(t)) return "tasarim";
    if (/metal/.test(t)) return "metal";
    if (/zirkon|e\.max|veneer|inley|onley|maryland|endokron|teleskop kron|hassas tutuculu kron/.test(t)) return "seramik";
    if (/post/.test(t)) return "post";
    return "";
  }
  const PRODUCTION = {
    seramik: ["Porselen ve glaze uygulanıyor", "brush"],
    metal: ["Metal alt yapı üzerine porselen işleniyor", "brush"],
    post: ["Post-core hazırlanıyor", "implant"],
    implant: ["İmplant üstü kron hazırlanıyor", "implant"],
    abutment: ["Abutment hazırlanıyor", "implant"],
    bar: ["Bar ve üst yapı hazırlanıyor", "bar"],
    hibrit: ["Hibrit protez hazırlanıyor, dişler diziliyor", "bar"],
    total: ["Dişler diziliyor, akrilik işleniyor", "denture"],
    bolumlu: ["İskelet ve diş dizimi yapılıyor", "denture"],
    esnek: ["Esnek protez hazırlanıyor", "denture"],
    tamir: ["Tamir ve besleme yapılıyor", "denture"],
    plak: ["Plak basılıyor ve kenarları düzeltiliyor", "plate"],
    rehber: ["3D yazıcıda basılıyor", "print"],
    tasarim: ["Dijital tasarım yapılıyor", "design"],
    waxup: ["Mum modelaj yapılıyor", "brush"],
    gecici: ["Geçici hazırlanıyor", "print"]
  };
  const DESIGN = { total: "Ölçü ve model hazırlanıyor", bolumlu: "Ölçü ve model hazırlanıyor", esnek: "Ölçü ve model hazırlanıyor", tamir: "Protez inceleniyor",
    plak: "Model hazırlanıyor", bar: "Bar tasarımı yapılıyor", hibrit: "Hibrit tasarımı yapılıyor" };
  /** Bir işin şu anki aşaması: başlık (Üretimde), iş türüne göre açıklama ve animasyon */
  function stageView(job) {
    const base = STAGES[job.status] || { label: job.status, short: job.status, anim: "inbox" };
    let fam = typeFamily(job.type);
    if (canonicalType(job.type) === "Overdenture" && / bar$/i.test(legacyMaterial(job))) fam = "bar";
    if (job.status === "uretim") { const p = PRODUCTION[fam]; return { ...base, detail: p ? p[0] : "İşiniz üretim aşamasında", anim: p ? p[1] : "brush" }; }
    if (job.status === "tasarim" && DESIGN[fam]) return { ...base, label: fam === "tamir" ? "İnceleniyor" : "Hazırlık yapılıyor", detail: DESIGN[fam], anim: fam === "plak" ? "plate" : ["total", "bolumlu", "esnek", "tamir"].includes(fam) ? "denture" : "design" };
    return base;
  }

  /* --- İmplant işleri: ayrıntı hekim notuna yazılır; notun yanında yanıp sönen "?" ipucu --- */
  const isImplantType = (t) => /implant|all-on|abutment|toronto|overdenture|sadece bar|bar üstü|tam çene/.test(String(canonicalType(t) || "").toLocaleLowerCase("tr-TR"));
  /** Eski kayıtlarda kalan implant ayrıntısı (artık formda yok) */
  function implantSummary(imp) {
    if (!imp) return "";
    if (typeof imp === "string") return imp;
    return [imp.bar, imp.barMaterial, imp.retention, imp.connection, imp.brand, imp.count ? imp.count + " implant" : ""].filter(Boolean).join(" · ");
  }
  const NOTE_HINT = "Detay belirtebilirsiniz: bar malzemesi (titanyum, kobalt-krom, zirkon, PEEK), tutucu (locator, top, klips), vidalı veya simante, implant markası ve sayısı. İşinizle ilgili teknisyeni bilgilendirin.";
  /** Hekim notu etiketinin yanına konan "?" ve açılan bilgi kutusu */
  const noteHint = (id) => '<span class="note-hint" id="' + id + '" role="button" tabindex="0" aria-label="Hekim notu için bilgi" aria-expanded="false" hidden>?</span>' +
    '<span class="note-hint-pop" id="' + id + '-pop" role="note" hidden>' + NOTE_HINT + "</span>";
  function showNoteHint(id, on) {
    const btn = document.getElementById(id);
    const pop = document.getElementById(id + "-pop");
    if (!btn) return;
    btn.hidden = !on;
    if (!on && pop) { pop.hidden = true; btn.setAttribute("aria-expanded", "false"); }
  }
  const toggleHint = (e) => {
    const btn = e.target.closest?.(".note-hint");
    if (btn) {
      if (e.type === "keydown" && e.key !== "Enter" && e.key !== " ") return;
      e.preventDefault(); // etiketin not alanına odaklanmasını engelle
      const pop = document.getElementById(btn.id + "-pop");
      if (pop) { pop.hidden = !pop.hidden; btn.setAttribute("aria-expanded", String(!pop.hidden)); }
      return;
    }
    if (e.type === "click" && !e.target.closest?.(".note-hint-pop")) for (const p of document.querySelectorAll(".note-hint-pop:not([hidden])")) { p.hidden = true; document.getElementById(p.id.slice(0, -4))?.setAttribute("aria-expanded", "false"); }
  };
  document.addEventListener("click", toggleHint);
  document.addEventListener("keydown", toggleHint);

  /* --- Oturum anahtarı --- */
  const getToken = () => { try { return sessionStorage.getItem(TOKEN_KEY) || localStorage.getItem(TOKEN_KEY) || ""; } catch { return ""; } };
  /** Oturum her zaman bu cihazda saklanır: tarayıcı kapansa da kişi "Çıkış yap" diyene kadar açık kalır. */
  function setToken(t) {
    try { sessionStorage.setItem(TOKEN_KEY, t); localStorage.setItem(TOKEN_KEY, t); } catch { /* yok say */ }
  }
  // Eski girişlerde yalnızca bu sekmede tutulan oturumu kalıcı yap
  try { const st = sessionStorage.getItem(TOKEN_KEY); if (st && !localStorage.getItem(TOKEN_KEY)) localStorage.setItem(TOKEN_KEY, st); } catch { /* yok say */ }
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
  /* --- Sunucu yedekleri (her gece otomatik) --- */
  const backups = () => call("backups", {});
  /* --- Açık oturumlar (yalnızca yönetici) --- */
  const sessions = () => call("sessions", {});
  const endSession = (id) => call("endSession", { id });
  const endUserSessions = (userId) => call("endUserSessions", { userId });
  const RPT_CAUSES = ["Renk", "Uyum / oturma", "Kırık / çatlak", "Ölçü hatası", "Diğer"];
  const backupNow = () => call("backupNow", {});
  async function downloadBackup(day) {
    const t = getToken();
    const res = await fetch(API + "/api/backups/" + encodeURIComponent(day), { headers: t ? { Authorization: "Bearer " + t } : {} });
    if (!res.ok) { let d = null; try { d = await res.json(); } catch { /* yok */ } throw new Error(d?.error || "Yedek indirilemedi."); }
    const url = URL.createObjectURL(await res.blob());
    const a = document.createElement("a");
    a.href = url; a.download = "orilab-sunucu-yedek-" + day + ".json"; document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 5000);
  }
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
    setToken(out.token);
    etag = "";
    apply(out.state);
    startPolling();
    return session();
  }
  async function setupLab(form) {
    const out = await request("/api/setup", { method: "POST", body: form });
    setToken(out.token);
    setupNeeded = false;
    apply(out.state);
    startPolling();
    return session();
  }
  function logout() {
    const t = getToken();
    clearToken();
    state = null;
    const pushEndpoint = localStorage.getItem(PUSH_KEY) || "";
    localStorage.removeItem(PUSH_KEY);
    if (t) fetch(API + "/api/logout", { method: "POST", keepalive: true, headers: { Authorization: "Bearer " + t, "Content-Type": "application/json" }, body: JSON.stringify({ pushEndpoint }) }).catch(() => {});
  }

  /* --- Tema (açık / koyu) --- */
  const THEME_KEY = "orilab-theme";
  const theme = () => document.documentElement.dataset.theme === "dark" ? "dark" : "light";
  function setTheme(t) {
    const v = t === "dark" ? "dark" : "light";
    document.documentElement.dataset.theme = v;
    try { localStorage.setItem(THEME_KEY, v); } catch { /* */ }
    const meta = document.querySelector('meta[name="theme-color"]');
    if (meta) meta.content = v === "dark" ? "#212638" : (meta.dataset.light || meta.content);
    for (const b of document.querySelectorAll("[data-theme-pick]")) b.setAttribute("aria-pressed", String(b.dataset.themePick === v));
  }
  const themePicker = () => '<div class="theme-picker" role="group" aria-label="Tema">' +
    [["light", "Açık tema", '<span class="tp-swatch tp-light"></span>'], ["dark", "Koyu tema", '<span class="tp-swatch tp-dark"></span>']]
      .map(([v, label, sw]) => '<button type="button" class="theme-option" data-theme-pick="' + v + '" aria-pressed="' + (theme() === v) + '">' + sw + "<span>" + label + "</span></button>").join("") + "</div>";
  document.addEventListener("click", (e) => { const b = e.target.closest("[data-theme-pick]"); if (b) setTheme(b.dataset.themePick); });
  { const meta = document.querySelector('meta[name="theme-color"]'); if (meta) { meta.dataset.light = meta.content; if (theme() === "dark") meta.content = "#212638"; } }

  /* --- Telefona kurulum (PWA) ve anlık bildirim --- */
  const PUSH_KEY = "orilab-push-endpoint";
  const swReady = ("serviceWorker" in navigator && (location.protocol === "https:" || LOCAL))
    ? navigator.serviceWorker.register("./sw.js").catch(() => null) : Promise.resolve(null);
  const isStandalone = () => matchMedia("(display-mode: standalone)").matches || navigator.standalone === true;
  const isIos = () => /iphone|ipad|ipod/i.test(navigator.userAgent) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
  const pushSupported = () => "serviceWorker" in navigator && "PushManager" in window && "Notification" in window;
  /** "acik" | "kapali" | "engelli" | "desteklenmiyor" | "kurulum" (iPhone'da önce ana ekrana eklenmeli) */
  async function pushStatus() {
    if (!pushSupported()) return isIos() && !isStandalone() ? "kurulum" : "desteklenmiyor";
    if (Notification.permission === "denied") return "engelli";
    const reg = await swReady;
    const sub = reg && await reg.pushManager.getSubscription().catch(() => null);
    return sub && localStorage.getItem(PUSH_KEY) === sub.endpoint ? "acik" : "kapali";
  }
  async function enablePush() {
    if (!pushSupported()) throw new Error(isIos() ? "iPhone’da bildirim için önce Paylaş → Ana Ekrana Ekle ile İş Nerde’yi kurun, sonra uygulamadan açın." : "Bu tarayıcı anlık bildirimi desteklemiyor.");
    const perm = await Notification.requestPermission();
    if (perm !== "granted") throw new Error("Bildirim izni verilmedi. Tarayıcı ayarlarından bu siteye bildirim izni verebilirsiniz.");
    const reg = await swReady;
    if (!reg) throw new Error("Uygulama hizmeti başlatılamadı. Sayfayı yenileyip tekrar deneyin.");
    await navigator.serviceWorker.ready;
    const { key } = await call("pushKey", {});
    if (!key) throw new Error("Anlık bildirim sunucuda henüz açık değil.");
    const raw = Uint8Array.from(atob(key.replace(/-/g, "+").replace(/_/g, "/") + "===".slice((key.length + 3) % 4)), (c) => c.charCodeAt(0));
    let sub = await reg.pushManager.getSubscription();
    // Sunucu anahtarı değiştiyse eski aboneliği yenile
    if (sub && sub.options?.applicationServerKey && new Uint8Array(sub.options.applicationServerKey).join() !== raw.join()) { await sub.unsubscribe(); sub = null; }
    if (!sub) sub = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: raw });
    await call("pushSubscribe", sub.toJSON());
    localStorage.setItem(PUSH_KEY, sub.endpoint);
    return true;
  }
  async function disablePush() {
    const reg = await swReady;
    const sub = reg && await reg.pushManager.getSubscription().catch(() => null);
    if (sub) { await call("pushUnsubscribe", { endpoint: sub.endpoint }).catch(() => {}); await sub.unsubscribe().catch(() => {}); }
    localStorage.removeItem(PUSH_KEY);
  }
  const pushTest = () => call("pushTest", {});
  /** Ayarlar sayfalarındaki "Telefon uygulaması ve bildirimler" kutusu (laboratuvar ve klinik ortak) */
  let appCardCache = '<p class="small-empty">Yükleniyor…</p>';
  const appCardHtml = () => appCardCache;
  async function mountAppCard(el, notify) {
    if (!el) return;
    const [push, inst] = [await pushStatus(), installState()];
    if (!el.isConnected) return;
    const installHtml = inst === "kurulu" ? '<p class="app-ok">✓ İş Nerde bu cihazda uygulama olarak kurulu.</p>'
      : inst === "hazir" ? '<button type="button" class="primary" data-app="install">Telefona / bilgisayara uygulama olarak kur</button>'
      : inst === "ios" ? '<p class="field-hint"><b>iPhone / iPad:</b> Safari’de alttaki <b>Paylaş</b> düğmesine, sonra <b>Ana Ekrana Ekle</b>’ye dokunun. İş Nerde ana ekranda uygulama gibi açılır.</p>'
      : '<p class="field-hint"><b>Android:</b> Chrome menüsü (⋮) → <b>Uygulamayı yükle</b> / <b>Ana ekrana ekle</b>. <b>Bilgisayar:</b> adres çubuğundaki yükle simgesi.</p>';
    const pushHtml = push === "acik" ? '<p class="app-ok">✓ Anlık bildirimler bu cihazda açık.</p><div class="side-actions"><button type="button" class="secondary" data-app="test">Deneme bildirimi gönder</button><button type="button" class="text-button danger" data-app="off">Bu cihazda kapat</button></div>'
      : push === "kapali" ? '<button type="button" class="primary" data-app="on">Bu cihazda anlık bildirimleri aç</button>'
      : push === "engelli" ? '<p class="field-hint">Bildirim izni bu tarayıcıda engellenmiş. Adres çubuğundaki kilit simgesinden bildirimlere izin verip sayfayı yenileyin.</p>'
      : push === "kurulum" ? '<p class="field-hint">iPhone’da anlık bildirim için önce İş Nerde’yi ana ekrana ekleyin ve oradan açın; sonra bu düğme görünür.</p>'
      : '<p class="field-hint">Bu tarayıcı anlık bildirimi desteklemiyor.</p>';
    el.innerHTML = appCardCache = '<div class="app-card-row"><h3>Uygulama olarak kur</h3>' + installHtml + '</div><div class="app-card-row"><h3>Anlık bildirim</h3><p class="field-hint">Uygulama kapalıyken bile yeni iş, prova ve teslim haberleri telefonunuza bildirim olarak gelir.</p>' + pushHtml + "</div>";
    el.onclick = async (e) => {
      const b = e.target.closest("[data-app]");
      if (!b || b.disabled) return;
      b.disabled = true;
      try {
        const act = b.dataset.app;
        if (act === "install") await install();
        if (act === "on") { await enablePush(); notify?.("Anlık bildirimler açıldı."); await pushTest().catch(() => {}); }
        if (act === "off") { await disablePush(); notify?.("Bu cihazda bildirimler kapatıldı."); }
        if (act === "test") { await pushTest(); notify?.("Deneme bildirimi gönderildi."); }
      } catch (err) { notify?.(err.message); }
      b.disabled = false;
      mountAppCard(el, notify);
    };
  }
  // Ana ekrana ekle (Android/Chrome): tarayıcının kurulum isteğini sakla, düğmeyle göster
  let installPrompt = null;
  window.addEventListener("beforeinstallprompt", (e) => { e.preventDefault(); installPrompt = e; emit(); });
  window.addEventListener("appinstalled", () => { installPrompt = null; emit(); });
  /** "hazir" (tek tıkla kurulur) | "ios" (Paylaş → Ana Ekrana Ekle) | "kurulu" | "" */
  const installState = () => isStandalone() ? "kurulu" : installPrompt ? "hazir" : isIos() ? "ios" : "";
  async function install() {
    if (!installPrompt) return false;
    installPrompt.prompt();
    const r = await installPrompt.userChoice.catch(() => null);
    installPrompt = null; emit();
    return r?.outcome === "accepted";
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
  const setFinance = (userId, finance) => call("setFinance", { userId, finance });
  const deleteAccount = (actor, userId) => call("deleteAccount", { userId });
  const importJobs = (actor, jobs) => call("importJobs", { jobs });
  const labData = () => (state && state.labData) || null;
  const saveLabData = (data, base) => call("saveLabData", { data, base });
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

  /* --- Bitiş anı ve gecikme ---
     Laboratuvar işi "Teslime hazır" yaptığı an iş bitmiş sayılır; klinik geç teslim alsa da gecikme sayılmaz. */
  const FINISHED = new Set(["hazir", "teslim", "red"]);
  /** İşin bittiği an (ISO): son "Teslime hazır" kaydı; hazır kaydı yoksa teslim kaydı; bitmemişse "" */
  function readyAt(j) {
    if (!j || !["hazir", "teslim"].includes(j.status)) return "";
    const hist = j.history || (j.id != null ? job(j.id)?.history : null) || [];
    for (let i = hist.length - 1; i >= 0; i--) if (hist[i]?.status === "hazir") return String(hist[i].at || "");
    for (let i = hist.length - 1; i >= 0; i--) if (hist[i]?.status === "teslim") return String(hist[i].at || "");
    return "";
  }
  /** "Bugün 14:30", "Dün 09:10", "8 Ara 16:05" */
  function dayTime(ts) {
    const d = new Date(ts);
    if (isNaN(d)) return "";
    const day = (x) => x.toLocaleDateString("tr-TR", { timeZone: "Europe/Istanbul" });
    const now = new Date(), yesterday = new Date(now - 864e5);
    const prefix = day(d) === day(now) ? "Bugün" : day(d) === day(yesterday) ? "Dün" : d.toLocaleDateString("tr-TR", { day: "numeric", month: "short", timeZone: "Europe/Istanbul" });
    return prefix + " " + d.toLocaleTimeString("tr-TR", { hour: "2-digit", minute: "2-digit", timeZone: "Europe/Istanbul" });
  }
  /** Klinik ve hekim adlarını karşılaştırma anahtarı: büyük/küçük harf ve fazla boşluk farkı gözetilmez */
  const nameKey = (s) => String(s || "").trim().replace(/\s+/g, " ").toLocaleLowerCase("tr-TR");
  /** İşlerdeki bir alanın (clinic / doctor) tekil adları, alfabetik: [{ key, label, count }] */
  function nameOptions(jobs, field) {
    const map = new Map();
    for (const j of jobs || []) {
      const label = String(j?.[field] || "").trim().replace(/\s+/g, " ");
      if (!label) continue;
      const key = nameKey(label);
      const row = map.get(key) || { key, label, count: 0 };
      row.count++;
      map.set(key, row);
    }
    return [...map.values()].sort((a, b) => a.label.localeCompare(b.label, "tr"));
  }
  /** Bitim tarihi geçmiş ve hâlâ bitmemiş iş (today: "YYYY-AA-GG") */
  const isLate = (j, today) => !!(j?.due && j.due < today && !FINISHED.has(j.status));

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

  /* --- Sistem yönetimi (İş Nerde) --- */
  const platformData = () => state?.platform || null;
  const admin = {
    info: () => call("platformInfo", {}),
    setup: (password) => call("setupPlatform", { password }),
    overview: () => call("platformOverview", {}),
    createLab: (form) => call("createLab", form),
    updateLab: (labId, patch) => call("updateLab", { labId, ...patch }),
    savePlans: (plans) => call("savePlans", { plans }),
    user: (userId, patch) => call("platformUser", { userId, ...patch }),
    contactDone: (id, done) => call("contactDone", { id, done })
  };
  const plans = async () => (await request("/api/plans")).plans;
  const sendContact = (form) => request("/api/contact", { method: "POST", body: form });

  const api = {
    platformData, admin, plans, sendContact,
    STAGES, TIMELINE, WORK_TYPES, WORK_TYPE_GROUPS, workTypeOptions, frequentTypes, readyAt, isLate, dayTime, nameKey, nameOptions, materialsFor, materialOptions, legacyMaterial, canonicalType, typeKeys, typeFamily, stageView, isImplantType, implantSummary, noteHint, showNoteHint, NOTE_HINT, API, ready, refresh, session, login, logout, needsSetup, setupLab, labOrg, users, createAccount, setPassword, setActive, setFinance,
    deleteAccount, importJobs, labData, saveLabData, setDoctors, org, labsOf, clinicsOf, notificationsOf, markRead, jobsOfLab, jobsOfClinic, job, createJobByClinic, createJobByLab,
    updateJobByLab, deleteJobByLab, clinicAction, uploadFile, fileBlob, downloadFile, deleteFile, fileUsage, backups, backupNow, sessions, endSession, endUserSessions, RPT_CAUSES, downloadBackup, pushStatus, enablePush, disablePush, pushTest, installState, install, mountAppCard, appCardHtml, theme, setTheme, themePicker, isImage, fileSize, FILE_ACCEPT, stageProgress, sinterTemp, onChange: (fn) => listeners.add(fn)
  };
  return api;
})();
