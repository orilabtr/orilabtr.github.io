"use strict";
/* Orilab genişletilmiş modüller: üretim panosu, hekimler, cari & tahsilat, fiyat listesi,
   raporlar, ayarlar, diş şeması, yazdırma, WhatsApp bildirimi ve demo modu.
   Bu dosya app.js'ten ÖNCE yüklenir; yalnızca fonksiyon tanımlar, app.js'deki
   değişkenlere çalışma anında erişir. */

/* Platform modu: hesaplar ve işler Platform katmanından gelir (eski sunucuya bağlanılmaz). */
const DEMO = true;
const featurePages = new Set(["yedekleme", "teslimat", "pano", "hekimler", "cari", "fiyatlar", "raporlar", "ayarlar", "hesaplar"]);
const money = new Intl.NumberFormat("tr-TR", { style: "currency", currency: "TRY", maximumFractionDigits: 2 });
const fmtMoney = (value) => value == null || Number.isNaN(value) ? "—" : money.format(value);
const clinicKey = (name) => String(name || "").trim().replace(/\s+/g, " ").toLocaleLowerCase("tr-TR");
const uid = () => (crypto.randomUUID ? crypto.randomUUID() : String(Date.now()) + Math.random().toString(16).slice(2));
const fxIcons = {
  kanban: '<rect x="3" y="4" width="5" height="16" rx="1"/><rect x="10" y="4" width="5" height="10" rx="1"/><rect x="17" y="4" width="4" height="13" rx="1"/>',
  users: '<circle cx="9" cy="8" r="3.5"/><path d="M2.5 20c.6-3.6 3.2-5.5 6.5-5.5s5.9 1.9 6.5 5.5M16 4.8a3.3 3.3 0 0 1 0 6.4M18 14.8c2 .7 3.2 2.4 3.5 5.2"/>',
  wallet: '<path d="M4 7h15a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2h11v3"/><path d="M16 13.5h2"/>',
  tag: '<path d="M3 12V4h8l10 10-8 8L3 12Z"/><circle cx="7.5" cy="8.5" r="1.3"/>',
  chart: '<path d="M4 20V4m0 16h16"/><path d="M8 16v-5m4 5V8m4 8v-3"/>',
  settings: '<circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1Z"/>',
  printer: '<path d="M7 9V3h10v6M7 17H4v-6a2 2 0 0 1 2-2h12a2 2 0 0 1 2 2v6h-3"/><rect x="7" y="14" width="10" height="7" rx="1"/>',
  truck: '<path d="M3 6h11v10H3zM14 9h4l3 3v4h-7"/><circle cx="7" cy="17.5" r="1.8"/><circle cx="17" cy="17.5" r="1.8"/>',
  message: '<path d="M4 20l1.4-4A8 8 0 1 1 8 18.6L4 20Z"/><path d="M9 10h6m-6 3h4"/>',
  mobile: '<rect x="7" y="2.5" width="10" height="19" rx="2.2"/><path d="M11 18.5h2"/>',
  monitor: '<rect x="3" y="4" width="18" height="12" rx="1.8"/><path d="M8 20h8M12 16v4"/>',
  refresh: '<path d="M20 11a8 8 0 0 0-14.5-4.5L4 8M4 4v4h4M4 13a8 8 0 0 0 14.5 4.5L20 16m0 4v-4h-4"/>',
  phone: '<path d="M5 4h4l2 5-2.5 1.5a11 11 0 0 0 5 5L15 13l5 2v4a2 2 0 0 1-2 2A16 16 0 0 1 3 6a2 2 0 0 1 2-2Z"/>',
  trash: '<path d="M4 7h16M10 11v6m4-6v6M6 7l1 13h10l1-13M9 7V4h6v3"/>',
  upload: '<path d="M12 16V4m-4 4 4-4 4 4M4 16v4h16v-4"/>',
  sparkle: '<path d="M12 3v4m0 10v4M3 12h4m10 0h4M6 6l2.5 2.5m7 7L18 18M6 18l2.5-2.5m7-7L18 6"/>',
  bell: '<path d="M6 8a6 6 0 1 1 12 0c0 7 3 8 3 8H3s3-1 3-8"/><path d="M10 20a2 2 0 0 0 4 0"/>',
  logout: '<path d="M15 4h4v16h-4M10 8l-4 4 4 4M6 12h11"/>',
  key: '<circle cx="8" cy="15" r="4"/><path d="m11 12 9-9m-3 3 3 3m-6 0 2 2"/>'
};

/* ---------- Yerel depo (bu cihazda saklanan yönetim verileri) ---------- */
const OLD_LOCAL_KEY = "orilab-lab-local-v2"; // eski sürüm: laboratuvardan bağımsızdı, başka laboratuvara taşınabiliyordu
const localStore = {
  /** Her laboratuvarın bu cihazdaki kopyası ayrı anahtarda; oturum yokken hiçbir şey okunmaz/yazılmaz. */
  get key() { return labSession?.org?.id ? "orilab-lab-local-v3:" + labSession.org.id : ""; },
  data: null,
  load() {
    let parsed = null;
    try { parsed = this.key ? JSON.parse(localStorage.getItem(this.key) || "null") : null; } catch { parsed = null; }
    this.data = Object.assign({ prices: {}, clinicPrices: {}, clinics: {}, payments: [], jobPrices: {}, settings: {} }, parsed || {});
    this.data.settings = Object.assign({ labName: "Orilab", labPhone: "", labAddress: "", labTax: "", waTemplate: "" }, this.data.settings);
  },
  /** Fiyat / cari yetkisi olmayan hesapta bu cihazda kalmış para verilerini siler. */
  scrub() {
    if (!labSession || canFinance()) return;
    Object.assign(this.data, { prices: {}, clinicPrices: {}, payments: [], jobPrices: {} });
    for (const c of Object.values(this.data.clinics || {})) if (c) delete c.discount;
    try { localStorage.setItem(this.key, JSON.stringify(this.data)); } catch { /* */ }
  },
  syncedAt: "",
  base: null, // son eşitlenen sunucu kopyası (iki cihaz aynı anda kaydederse birleştirmek için)
  uploadTimer: null,
  uploading: false,
  save() {
    if (!this.key) return false;
    try { localStorage.setItem(this.key, JSON.stringify(this.data)); } catch { /* sunucu kaydı yeterli */ }
    // Fiyatlar, cari, hekim bilgileri ve ayarlar sunucuya da yazılır (her cihaz aynı veriyi görür)
    if (labSession) {
      clearTimeout(this.uploadTimer);
      this.uploading = true;
      this.uploadTimer = setTimeout(() => this.upload(), 700);
    }
    return true;
  },
  async upload() {
    try {
      for (let attempt = 0; attempt < 4; attempt++) {
        const res = await Platform.saveLabData(this.data, this.syncedAt || null);
        if (!res.conflict) {
          this.syncedAt = res.updatedAt;
          this.base = clone(this.data);
          return;
        }
        // Başka bir cihaz bu arada kaydetmiş: onun değişiklikleriyle bizimkini birleştir, sonra tekrar dene
        this.data = mergeLabData(this.base || {}, this.data, res.data || {});
        this.base = clone(res.data || {});
        this.syncedAt = res.updatedAt;
        try { localStorage.setItem(this.key, JSON.stringify(this.data)); } catch { /* */ }
      }
      notify("Laboratuvar verisi şu an kaydedilemedi; birazdan tekrar denenecek.");
      setTimeout(() => this.save(), 5000);
    } catch (error) {
      notify("Laboratuvar verisi sunucuya kaydedilemedi: " + error.message);
      setTimeout(() => this.save(), 15000); // bağlantı gelince tekrar dene; veri kaybolmasın
    } finally { this.uploading = false; }
  },
  /** Sunucudaki kopyayı alır; sunucuda hiç yoksa bu tarayıcıdaki eski veriyi yükler. */
  syncFromServer() {
    const remote = Platform.labData();
    if (remote && remote.updatedAt !== this.syncedAt && !this.uploading) {
      const keep = this.data.settings;
      // Bu cihazda henüz gönderilmemiş değişiklik varsa kaybolmasın: birleştir
      const merged = this.base ? mergeLabData(this.base, this.data, remote.data) : remote.data;
      if (this.key) localStorage.setItem(this.key, JSON.stringify(merged));
      this.load();
      if (!this.key) Object.assign(this.data, merged);
      this.scrub();
      if (!remote.data.settings) this.data.settings = keep;
      this.syncedAt = remote.updatedAt;
      this.base = clone(remote.data);
      if (this.base && JSON.stringify(merged) !== JSON.stringify(remote.data)) this.save();
      return true;
    }
    if (remote && !this.base) this.base = clone(remote.data);
    if (!remote && !this.uploading) {
      const d = this.data;
      const hasLocal = Object.keys(d.prices).length || Object.keys(d.clinics).length || d.payments.length || Object.keys(d.jobPrices).length || Object.keys(d.clinicPrices).length;
      if (hasLocal) { this.uploading = true; this.upload(); }
    }
    return false;
  }
};
const clone = (v) => JSON.parse(JSON.stringify(v ?? null));
/** Üç yönlü birleştirme: ortak taban, bu cihaz ve sunucu. Her iki tarafın değişikliği korunur;
    aynı kayıt iki yerde değiştiyse bu cihazdaki geçerli olur. Tahsilatlar kimliklerine göre birleşir. */
function mergeLabData(base, local, remote) {
  const out = clone(remote) || {};
  const mergeMap = (b = {}, l = {}, r = {}) => {
    const res = { ...r };
    for (const k of new Set([...Object.keys(b), ...Object.keys(l)])) {
      const changed = JSON.stringify(b[k]) !== JSON.stringify(l[k]);
      if (!changed) continue;
      if (l[k] === undefined) delete res[k];
      else if (l[k] && typeof l[k] === "object" && !Array.isArray(l[k]) && r[k] && typeof r[k] === "object") res[k] = mergeMap(b[k] || {}, l[k], r[k]);
      else res[k] = l[k];
    }
    return res;
  };
  for (const key of ["prices", "clinicPrices", "clinics", "jobPrices", "settings"]) out[key] = mergeMap((base || {})[key], (local || {})[key], (remote || {})[key]);
  const byId = (list) => Object.fromEntries((Array.isArray(list) ? list : []).filter((p) => p && p.id).map((p) => [p.id, p]));
  const pays = mergeMap(byId(base?.payments), byId(local?.payments), byId(remote?.payments));
  out.payments = Object.values(pays).sort((a, b) => String(a.date).localeCompare(String(b.date)));
  return out;
}
localStore.load();
const S = () => localStore.data;

/* ---------- Demo modu: platform (hesaplar + klinikler) üzerinden çalışan sahte API ---------- */
const demoStatusExtras = { talep: "Yeni talep (klinik)", sinter: "Sinterde" };
/** app.js'teki aşama listesine demo/platform aşamalarını ekler: talep (başa) ve sinter (kazımadan sonra). */
function extendStatuses(list) {
  if (!DEMO) return;
  const entries = Object.entries(list);
  for (const key of Object.keys(list)) delete list[key];
  list.talep = demoStatusExtras.talep;
  for (const [key, label] of entries) {
    list[key] = label;
    if (key === "kazima") list.sinter = demoStatusExtras.sinter;
  }
}
let labSession = null;
let demoSynced = false;
async function demoReady() {
  if (labSession && Platform.session()) return labSession; // oturum kurulduysa her çağrıda tam veri indirme
  await Platform.ready();
  labSession = Platform.session();
  if (!labSession || labSession.user.role !== "lab") {
    location.replace("./giris.html");
    throw new Error("Oturum gerekli");
  }
  if (!demoSynced) {
    demoSynced = true;
    try { localStorage.removeItem(OLD_LOCAL_KEY); } catch { /* */ } // eski ortak kopya hiçbir laboratuvara yüklenmez
    localStore.load();
    localStore.syncFromServer();
  }
  syncAdminNav();
  if (S().settings.labName === "Orilab" && labSession.org.name) { S().settings.labName = labSession.org.name; localStore.save(); }
  { const sub = document.querySelector(".sidebar .brand small"); if (sub && labSession.org.name) sub.textContent = labSession.org.name; }
  return labSession;
}
const toApiJob = (job) => { const { history, ...rest } = job; return { ...rest }; };
async function mockApi(path, options = {}) {
  const session = await demoReady();
  const labId = session.org.id;
  const method = options.method || "GET";
  const body = options.body ? JSON.parse(options.body) : {};
  if (path === "/api/backup") return { exportedAt: new Date().toISOString(), jobs: Platform.jobsOfLab(labId) };
  if (path === "/api/jobs" && method === "GET") return { jobs: Platform.jobsOfLab(labId).map(toApiJob), etag: "" };
  if (path === "/api/jobs" && method === "POST") return toApiJob(await Platform.createJobByLab(labId, body));
  const match = path.match(/^\/api\/jobs\/(\d+)$/);
  if (!match) { const error = new Error("Bulunamadı"); error.status = 404; throw error; }
  const id = Number(match[1]);
  if (method === "GET") {
    const job = Platform.job(id);
    if (!job || job.labId !== labId) { const error = new Error("Bu iş kaydı artık mevcut değil."); error.status = 404; throw error; }
    return { ...toApiJob(job), history: job.history || [] };
  }
  if (method === "DELETE") { await Platform.deleteJobByLab(labId, id, body.version); return { deleted: true }; }
  return toApiJob(await Platform.updateJobByLab(labId, id, body));
}

/* ---------- Laboratuvar bildirim zili ve kullanıcı ---------- */
let labUnreadSeen = null;
function renderLabChrome() {
  if (!DEMO || !labSession) return;
  const orgId = labSession.org.id;
  const notes = Platform.notificationsOf(orgId);
  const unread = notes.filter((n) => !n.read);
  const count = $("#lab-bell-count");
  count.textContent = unread.length > 9 ? "9+" : unread.length;
  count.hidden = !unread.length;
  const ago = (iso) => { const m = Math.round((Date.now() - Date.parse(iso)) / 60000); return m < 1 ? "şimdi" : m < 60 ? m + " dk önce" : m < 1440 ? Math.round(m / 60) + " sa önce" : displayDate(iso.slice(0, 10)); };
  $("#lab-bell-list").innerHTML = '<ul class="note-list">' + (notes.slice(0, 8).map((n) => '<li class="note-item' + (n.read ? "" : " unread") + '"><button type="button" data-lab-note="' + n.id + '"' +
    (n.jobId && jobs.some((j) => j.id === n.jobId) ? ' data-job="' + n.jobId + '"' : "") + "><i></i><span>" + escapeHtml(n.text) + "<small>" + ago(n.at) + "</small></span></button></li>").join("") || '<li class="small-empty pad-x">Bildirim yok</li>') + "</ul>";
  const ids = new Set(unread.map((n) => n.id));
  if (labUnreadSeen) {
    const fresh = unread.find((n) => !labUnreadSeen.has(n.id));
    if (fresh) { notify("🔔 " + fresh.text); const bell = $("#lab-bell"); bell.classList.remove("ring"); void bell.offsetWidth; bell.classList.add("ring"); }
  }
  labUnreadSeen = ids;
  $("#user-chip").innerHTML = '<span class="uc-avatar">' + escapeHtml(labSession.user.name.slice(0, 1)) + '</span><span class="uc-copy"><b>' + escapeHtml(labSession.user.name) + "</b><small>" + escapeHtml(labSession.org.name) +
    '</small></span><a class="uc-out" href="./giris.html?cikis=1" title="Çıkış yap" aria-label="Çıkış yap">' + fxSvg("logout") + "</a>";
}
function initLabPlatform() {
  demoReady().then(() => {
    $("#lab-bell-wrap").hidden = false;
    $("#user-chip").hidden = false;
    renderLabChrome();
    render();
    if (isAdmin() && clinicPortal() && !Platform.users().some((u) => u.role === "clinic") && location.hash !== "#hekimler") notify("İpucu: Kliniğe giriş açmak için Klinikler’de kliniği açın.");
    Platform.onChange(() => {
      if (!Platform.session()) { location.replace("./giris.html"); return; }
      const dataChanged = localStore.syncFromServer();
      renderLabChrome();
      if (!mutationPending && !$("#job-dialog").open && !$("#side-dialog").open) { if (dataChanged) render(); refresh(true); }
    });
  }).catch(() => {});
  $("#lab-bell").addEventListener("click", (event) => {
    event.stopPropagation();
    const panel = $("#lab-bell-panel");
    panel.hidden = !panel.hidden;
    $("#lab-bell").setAttribute("aria-expanded", String(!panel.hidden));
  });
  document.addEventListener("click", (event) => {
    if (!event.target.closest("#lab-bell-wrap")) { $("#lab-bell-panel").hidden = true; $("#lab-bell").setAttribute("aria-expanded", "false"); }
    const note = event.target.closest("[data-lab-note]");
    if (note) { Platform.markRead(labSession.org.id, note.dataset.labNote); $("#lab-bell-panel").hidden = true; }
    if (event.target.closest("#lab-read-all")) Platform.markRead(labSession.org.id);
  });
}

/* ---------- Yardımcılar ---------- */
const fx = (name, cls = "") => '<span data-icon="' + name + '" class="' + cls + '">' + fxSvg(name) + "</span>";
const fxSvg = (name) => '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + (fxIcons[name] || icons[name] || "") + "</svg>";
/** Teslim tarihi: aşama geçmişindeki son "teslim" kaydı (yoksa son güncelleme) */
const deliveredMemo = new Map();
const istanbulDay = (iso) => { const d = new Date(iso); if (isNaN(d)) return String(iso || "").slice(0, 10); const p = Object.fromEntries(localDate.formatToParts(d).map(({ type, value }) => [type, value])); return p.year + "-" + p.month + "-" + p.day; };
const deliveredDate = (job) => {
  const memoKey = job.id + ":" + job.version;
  if (deliveredMemo.has(memoKey)) return deliveredMemo.get(memoKey);
  const hist = job.history || Platform.job(job.id)?.history || [];
  let out = "";
  for (let i = hist.length - 1; i >= 0; i--) if (hist[i].status === "teslim") { out = istanbulDay(hist[i].at); break; }
  if (!out) out = job.updatedAt ? istanbulDay(job.updatedAt) : "";
  if (deliveredMemo.size > 20000) deliveredMemo.clear();
  deliveredMemo.set(memoKey, out);
  return out;
};
/** İşin bittiği gün: laboratuvarın "Teslime hazır" yaptığı gün (klinik geç teslim alsa da); kayıt yoksa teslim günü */
const finishedDate = (job) => { const at = Platform.readyAt({ ...job, history: job.history || Platform.job(job.id)?.history }); return at ? istanbulDay(at) : deliveredDate(job); };
const num = (value) => { const n = Number(String(value).replace(",", ".")); return Number.isFinite(n) ? n : null; };

function unitPrice(clinic, type) {
  const key = clinicKey(clinic);
  // Adı değişen türlerde eski adla girilmiş fiyat da bulunur
  for (const t of Platform.typeKeys(type)) {
    const special = S().clinicPrices[key]?.[t];
    if (special != null && special !== "") return { price: Number(special), special: true };
  }
  for (const t of Platform.typeKeys(type)) {
    const base = S().prices[t];
    if (base != null && base !== "") return { price: Number(base), special: false };
  }
  return null;
}
/* RPT (yeniden yapım) işlerinin ücreti normal iş ücretinden ayrı tutulur ve ayrı gösterilir. */
const isRpt = (job) => !!job.remake;
/** Ayarlar'daki günlük teslim kapasitesi (0 = kapalı) */
const labCapacity = () => { const n = Number(S()?.settings?.dailyCapacity); return Number.isInteger(n) && n > 0 ? n : 0; };
const normalAmount = (job) => isRpt(job) ? 0 : (jobAmount(job) || 0);
const rptAmount = (job) => isRpt(job) ? (jobAmount(job) || 0) : 0;
const isRptPayment = (p) => p.kind === "rpt";
/* Ek malzeme fiyatı (Titanyum bar vb.) fiyat listesinde bu önekle tutulur; iş başına bir kez eklenir. */
const MATERIAL_PRICE = "Ek malzeme: ";
function materialPrice(clinic, material) {
  if (!material) return 0;
  const key = MATERIAL_PRICE + material;
  const special = S().clinicPrices[clinicKey(clinic)]?.[key];
  if (special != null && special !== "") return Number(special) || 0;
  const base = S().prices[key];
  return base != null && base !== "" ? Number(base) || 0 : 0;
}
function jobAmount(job) {
  const unit = unitPrice(job.clinic, job.type);
  if (!unit) return null;
  const discount = unit.special ? 0 : Number(S().clinics[clinicKey(job.clinic)]?.discount || 0);
  const extra = materialPrice(job.clinic, Platform.legacyMaterial(job));
  return Math.round((unit.price * (job.units || 1) + extra) * (1 - discount / 100) * 100) / 100;
}
function clinicList() {
  const map = new Map();
  const add = (name) => {
    const key = clinicKey(name);
    if (!key) return null;
    if (!map.has(key)) map.set(key, { key, name: String(name).trim(), jobs: [] });
    return map.get(key);
  };
  for (const card of Object.values(S().clinics)) add(card.name);
  if (labSession) for (const org of Platform.clinicsOf(labSession.org.id)) add(org.name);
  for (const job of jobs) add(job.clinic)?.jobs.push(job);
  for (const payment of S().payments) add(payment.clinic);
  return [...map.values()];
}
/** Kliniğin hesabı (varsa) — hesap açılmış klinikler sunucudaki kuruluştur. */
const clinicOrgByName = (name) => labSession ? Platform.clinicsOf(labSession.org.id).find((o) => clinicKey(o.name) === clinicKey(name)) : null;
/** Kliniğin hekimleri: klinik kartı + kliniğin kendi listesi + geçmiş işlerde yazılan hekimler. */
function doctorsOf(clinicName) {
  const key = clinicKey(clinicName);
  if (!key) return [];
  const out = [];
  const add = (name) => { const n = String(name || "").trim().replace(/\s+/g, " "); if (n && !out.some((d) => clinicKey(d) === clinicKey(n))) out.push(n); };
  const card = S().clinics[key];
  const org = clinicOrgByName(clinicName);
  for (const d of card?.doctors || []) add(d);
  for (const d of org?.doctors || []) add(d);
  // Liste hiç tanımlanmadıysa geçmiş işlerde yazılan hekimler önerilir
  if (!Array.isArray(card?.doctors) && !(org?.doctors || []).length) for (const job of jobs) if (clinicKey(job.clinic) === key) add(job.doctor);
  return out.sort((a, b) => a.localeCompare(b, "tr"));
}
function syncDoctorDatalist(clinicName) {
  const list = $("#doctor-options");
  if (list) list.innerHTML = doctorsOf(clinicName).map((d) => '<option value="' + escapeHtml(d) + '">').join("");
}
function ledger(key) {
  const entries = [];
  for (const job of jobs) {
    if (job.status !== "teslim" || clinicKey(job.clinic) !== key) continue;
    entries.push({ date: deliveredDate(job), kind: "job", rpt: isRpt(job), job, desc: (isRpt(job) ? "RPT · " : "") + [jobTitle(job), job.type, job.units ? job.units + " üye" : ""].filter(Boolean).join(" · "), debit: jobAmount(job) });
  }
  for (const payment of S().payments) {
    if (clinicKey(payment.clinic) !== key) continue;
    entries.push({ date: payment.date, kind: "payment", rpt: isRptPayment(payment), payment, desc: (isRptPayment(payment) ? "RPT tahsilatı · " : "Tahsilat · ") + payment.method + (payment.note ? " · " + payment.note : ""), credit: Number(payment.amount) || 0 });
  }
  entries.sort((a, b) => a.date.localeCompare(b.date));
  let balance = 0;
  let missing = 0;
  for (const entry of entries) {
    if (entry.kind === "job" && entry.debit == null) missing++;
    balance += (entry.debit || 0) - (entry.credit || 0);
    entry.balance = balance;
  }
  const sum = (filter, key) => entries.filter(filter).reduce((s, e) => s + (e[key] || 0), 0);
  const debit = sum((e) => !e.rpt, "debit");
  const credit = sum((e) => !e.rpt, "credit");
  const rptDebit = sum((e) => e.rpt, "debit");
  const rptCredit = sum((e) => e.rpt, "credit");
  // Bakiye: normal işler ve RPT birlikte; ayrıntı ayrı tutulur
  return { entries, debit, credit, rptDebit, rptCredit, rptBalance: rptDebit - rptCredit, balance, missing };
}
function clinicOptionsHtml(selected = "") {
  return clinicList().sort((a, b) => a.name.localeCompare(b.name, "tr")).map((clinic) =>
    '<option value="' + escapeHtml(clinic.name) + '"' + (clinicKey(selected) === clinic.key ? " selected" : "") + ">" + escapeHtml(clinic.name) + "</option>").join("");
}
function syncClinicDatalist() {
  const list = $("#clinic-options");
  if (list) list.innerHTML = clinicList().map((clinic) => '<option value="' + escapeHtml(clinic.name) + '">').join("");
}

/* ---------- Ortak hızlı güncelleme (pano sürükle-bırak vb.) ---------- */
const jobFields = ["patientCode", "clinic", "doctor", "type", "received", "due", "trial", "status", "owner", "assistant", "teeth", "units", "shade", "notes", "doctorNotes"];
async function quickUpdateJob(job, patch) {
  const data = {};
  for (const field of jobFields) data[field] = job[field] ?? "";
  data.units = job.units ?? null;
  Object.assign(data, patch);
  data.temporary = !!hasTemporary({ ...job, ...data });
  data.version = job.version;
  mutationPending = true;
  try {
    const saved = await api("/api/jobs/" + job.id, { method: "PUT", body: JSON.stringify(data) });
    snapshotSequence++;
    jobs = [...jobs.filter((entry) => entry.id !== saved.id), saved];
    jobsTag = "";
    return saved;
  } catch (error) {
    notify(error.status === 409 ? "Bu iş başka biri tarafından güncellenmiş. Liste yenilendi." : (error.message || "Güncellenemedi."));
    await refresh(true);
    return null;
  } finally {
    mutationPending = false;
  }
}

/* ---------- Sayfa yönlendirme ---------- */
function renderFeature(page) {
  const root = $("#feature-panel");
  const active = document.activeElement;
  if (root.contains(active) && active.matches("input, select, textarea")) return;
  syncClinicDatalist();
  if (["fiyatlar", "cari", "raporlar", "hekimler"].includes(page) && !canFinance()) { syncAdminNav(); root.innerHTML = noAccess(page === "hekimler" ? "Klinikleri yalnızca yönetici ve Admin hesapları görebilir." : "Fiyat, cari, tahsilat ve raporları yalnızca yönetici ve Admin hesapları görebilir."); return; }
  const renderers = { yedekleme: renderBackupPage, teslimat: renderDelivery, pano: renderBoard, hekimler: renderClinics, cari: renderLedgerPage, fiyatlar: renderPrices, raporlar: renderReports, ayarlar: renderSettings, hesaplar: renderAccounts };
  root.innerHTML = renderers[page]();
  if (page === "pano") bindBoard();
}

/* ---------- Üretim panosu (kanban) ---------- */
const boardColumns = [
  { key: "kabul", label: "İş kabul", match: ["kabul"] },
  { key: "tasarim", label: "Tasarımda", match: ["tasarim"] },
  { key: "gecici", label: "Geçici & onay", match: ["gecici", "gecici_basildi", "gecici_prova", "gecici_goruldu", "gecici_duzeltme", "hekim_onay"] },
  { key: "kazima", label: "Kazımada", match: ["kazima"] },
  ...(DEMO ? [{ key: "sinter", label: "Sinterde", match: ["sinter"] }] : []),
  { key: "uretim", label: "Üretimde", match: ["uretim"] },
  { key: "prova", label: "Prova", match: ["prova"] },
  { key: "hazir", label: "Teslime hazır", match: ["hazir"] }
];
if (DEMO) boardColumns.unshift({ key: "talep", label: "Klinik talepleri", match: ["talep"] });
let boardQuery = "";
function boardNext(status, job = {}) {
  if (temporaryStages.has(status) && temporaryNext[status]) return temporaryNext[status][0];
  if (status === "tasarim" && hasTemporary(job)) return "gecici";
  // Her iş aynı yoldan geçmez: sinter yalnızca zirkonda, kazıma hareketli protez ve plaklarda yok.
  const type = Platform.canonicalType(job.type || "").toLocaleLowerCase("tr-TR");
  const fam = Platform.typeFamily(job.type);
  const noMill = ["total", "bolumlu", "esnek", "tamir", "waxup", "rehber", "tasarim"].includes(fam) || /şeffaf|beyazlatma|koruyucu|ortodontik/.test(type);
  const order = (DEMO ? ["talep", "kabul", "tasarim", "kazima", "sinter", "uretim", "prova", "hazir", "teslim"] : ["kabul", "tasarim", "kazima", "uretim", "prova", "hazir", "teslim"])
    .filter((s) => s === status || ((s !== "sinter" || !type || type.includes("zirkon") || type.includes("tam çene")) && (s !== "kazima" || !noMill)));
  const index = order.indexOf(status);
  return index >= 0 && index < order.length - 1 ? order[index + 1] : null;
}
function renderBoard() {
  const query = boardQuery.toLocaleLowerCase("tr-TR");
  const active = jobs.filter(openStatus).filter((job) => !query ||
    [jobDescription(job), job.clinic, job.doctor, job.type, job.owner].some((value) => (value || "").toLocaleLowerCase("tr-TR").includes(query)));
  const columns = boardColumns.map((column) => {
    const cards = active.filter((job) => column.match.includes(job.status)).sort(sortActive);
    return '<section class="board-col" data-column="' + column.key + '" aria-label="' + column.label + '"><header><span class="badge status-' + column.key + '">' +
      column.label + '</span><b>' + cards.length + '</b>' + (column.key === "hazir" && cards.length ? '<button type="button" class="text-button bulk-deliver" data-bulk-deliver>Toplu teslim</button>' : "") + '</header><div class="board-cards">' +
      (cards.map(boardCard).join("") || '<p class="board-empty">İş yok</p>') + "</div></section>";
  }).join("");
  return '<section class="panel feature-card"><div class="panel-head"><div><h2>Üretim panosu</h2><p>Kartı sürükleyip başka sütuna bırakın veya ok düğmesiyle sonraki aşamaya geçirin.</p></div>' +
    '<label class="search board-search"><span data-icon="search">' + svg("search") + '</span><input id="board-search" type="search" placeholder="Pano içinde ara" value="' + escapeHtml(boardQuery) + '" aria-label="Panoda ara"></label></div>' +
    '<div class="board" id="board">' + columns + "</div></section>";
}
function boardCard(job) {
  const late = Platform.isLate(job, today);
  const doneAt = job.status === "hazir" ? Platform.readyAt(job) : "";
  const next = boardNext(job.status, job);
  const amount = jobAmount(job);
  return '<article class="board-card' + (late ? " is-late" : "") + (isUrgent(job) ? " is-urgent" : "") + '" draggable="true" data-card="' + job.id + '">' +
    '<button type="button" class="board-open" data-job="' + job.id + '"><span class="cell-tags">' + jobTags(job) + '</span><span class="cell-main case">' + escapeHtml(jobTitle(job)) + "</span>" +
    '<span class="cell-sub">' + escapeHtml([job.type, job.units ? job.units + " üye" : "", job.shade].filter(Boolean).join(" · ")) + "</span>" +
    (job.clinic || job.doctor ? '<span class="cell-sub">' + escapeHtml([job.clinic, job.doctor].filter(Boolean).join(" · ")) + "</span>" : "") +
    (job.source === "clinic" ? '<span class="src-tag">Klinikten geldi</span>' : "") + "</button>" +
    '<footer><span class="board-date' + (late ? " date-late" : "") + '">' + (doneAt ? "Hazır · " + Platform.dayTime(doneAt) : job.due ? (late ? "Gecikti · " : "Bitim · ") + displayDate(job.due) : "Tarih yok") + "</span>" +
    (job.status !== boardColumns.find((column) => column.match.includes(job.status))?.key ? '<span class="badge status-' + job.status + '">' + statuses[job.status] + "</span>" : "") +
    (job.owner ? '<span class="avatar" title="Teknisyen: ' + escapeHtml(job.owner) + '">' + escapeHtml(job.owner.slice(0, 2).toLocaleUpperCase("tr-TR")) + "</span>" : "") +
    (amount != null ? '<span class="board-amount">' + fmtMoney(amount) + "</span>" : "") + waButton(job) +
    (next ? '<button type="button" class="board-next" data-advance="' + job.id + '" title="' + statuses[next] + ' aşamasına geçir" aria-label="' + escapeHtml(jobTitle(job)) + ": " + statuses[next] + ' aşamasına geçir">' + svg("arrow") + "</button>" : "") +
    "</footer></article>";
}
function bindBoard() {
  const board = $("#board");
  if (!board) return;
  board.addEventListener("dragstart", (event) => {
    const card = event.target.closest("[data-card]");
    if (!card) return;
    event.dataTransfer.setData("text/plain", card.dataset.card);
    event.dataTransfer.effectAllowed = "move";
    card.classList.add("dragging");
  });
  board.addEventListener("dragend", (event) => event.target.closest?.("[data-card]")?.classList.remove("dragging"));
  board.addEventListener("dragover", (event) => {
    const column = event.target.closest("[data-column]");
    if (!column) return;
    event.preventDefault();
    for (const col of board.querySelectorAll(".drop-target")) if (col !== column) col.classList.remove("drop-target");
    column.classList.add("drop-target");
  });
  board.addEventListener("dragleave", (event) => {
    const column = event.target.closest("[data-column]");
    if (column && !column.contains(event.relatedTarget)) column.classList.remove("drop-target");
  });
  board.addEventListener("drop", async (event) => {
    const column = event.target.closest("[data-column]");
    if (!column) return;
    event.preventDefault();
    column.classList.remove("drop-target");
    if (mutationPending) return;
    const job = jobs.find((entry) => entry.id === Number(event.dataTransfer.getData("text/plain")));
    const target = boardColumns.find((col) => col.key === column.dataset.column);
    if (!job || !target || target.match.includes(job.status)) return;
    const saved = await quickUpdateJob(job, { status: target.key });
    if (saved) notify(jobTitle(saved) + " → " + statuses[saved.status]);
    render();
  });
}
async function advanceJob(id) {
  const job = jobs.find((entry) => entry.id === id);
  const next = job && boardNext(job.status, job);
  if (!next || mutationPending) return;
  const saved = await quickUpdateJob(job, { status: next });
  if (saved) notify(jobTitle(saved) + " → " + statuses[saved.status]);
  render();
}

/* ---------- Hekimler ---------- */
let clinicQuery = "";
function renderClinics() {
  const month = today.slice(0, 7);
  const query = clinicQuery.toLocaleLowerCase("tr-TR");
  const list = clinicList().filter((clinic) => !query || clinic.key.includes(query))
    .map((clinic) => ({ ...clinic, card: S().clinics[clinic.key] || {}, book: ledger(clinic.key) }))
    .sort((a, b) => b.jobs.filter(openStatus).length - a.jobs.filter(openStatus).length || a.name.localeCompare(b.name, "tr"));
  const rows = list.map((clinic) => {
    const open = clinic.jobs.filter(openStatus).length;
    const thisMonth = clinic.jobs.filter((job) => (job.received || "").startsWith(month)).length;
    const doctors = doctorsOf(clinic.name);
    const hasAccount = !!clinicOrgByName(clinic.name);
    return '<tr class="job-row"><td><span class="cell-main case">' + escapeHtml(clinic.name) + (hasAccount ? ' <span class="tag-soft">Hesap açık</span>' : "") + "</span>" +
      '<span class="cell-sub">' + (doctors.length ? escapeHtml(doctors.slice(0, 3).join(", ") + (doctors.length > 3 ? " +" + (doctors.length - 3) : "")) : '<span class="muted-hint">Hekim eklenmedi</span>') + "</span>" +
      (clinic.card.phone ? '<span class="cell-sub">' + escapeHtml(clinic.card.phone) + "</span>" : "") +
      (canFinance() && clinic.card.discount ? '<span class="cell-sub">İskonto %' + escapeHtml(clinic.card.discount) + "</span>" : "") +
      '</td><td class="num">' + open + '</td><td class="num hide-sm">' + thisMonth + '</td><td class="num hide-sm">' + clinic.jobs.length +
      "</td>" + (canFinance() ? '<td class="num"><span class="cell-main ' + (clinic.book.balance > 0 ? "text-debt" : "text-ok") + '">' + fmtMoney(clinic.book.balance) + "</span></td>" : "") +
      '<td><button class="open-job" type="button" data-clinic="' + escapeHtml(clinic.key) + '" aria-label="' + escapeHtml(clinic.name) + ' kartını aç">' + svg("chevron") + "</button></td></tr>";
  }).join("");
  return '<section class="panel feature-card"><div class="panel-head"><div><h2>Klinikler</h2><p>Her klinik tek kart; hekimler kliniğin altında listelenir.' + (canFinance() ? " Fiyat, iskonto ve tahsilat klinik bazındadır." : "") + '</p></div>' +
    '<div class="panel-actions"><button class="primary" type="button" data-clinic-new>' + svg("plus") + "Yeni klinik</button></div></div>" +
    '<div class="filters"><label class="search"><span data-icon="search">' + svg("search") + '</span><input id="clinic-search" type="search" placeholder="Klinik ara" value="' + escapeHtml(clinicQuery) + '" aria-label="Klinik ara"></label></div>' +
    '<div class="table-scroll"><table class="data-table"><thead><tr><th>Klinik / Hekimler</th><th class="num">Aktif iş</th><th class="num hide-sm">Bu ay gelen</th><th class="num hide-sm">Toplam iş</th>' + (canFinance() ? '<th class="num">Bakiye</th>' : "") + '<th><span class="sr-only">Aç</span></th></tr></thead><tbody>' +
    rows + "</tbody></table>" + (list.length ? "" : '<div class="table-empty">' + fx("users", "empty-icon mint") + "<strong>Henüz klinik yok</strong><p>Yeni klinik ekleyin ya da iş kaydında Klinik alanını doldurun.</p></div>") +
    '</div><div class="table-footer"><span>' + list.length + " klinik</span></div></section>";
}
function openClinicDialog(key) {
  const clinic = key ? clinicList().find((entry) => entry.key === key) : null;
  const card = clinic ? (S().clinics[key] || { name: clinic.name }) : { name: "" };
  const book = clinic ? ledger(key) : null;
  const recent = clinic ? clinic.jobs.slice().sort((a, b) => (b.received || "").localeCompare(a.received || "")).slice(0, 8) : [];
  const org = clinic ? clinicOrgByName(clinic.name) : null;
  const doctorText = clinic ? doctorsOf(clinic.name).join("\n") : "";
  openSideDialog(clinic ? clinic.name : "Yeni klinik",
    '<div class="form-grid"><label>Klinik adı<input name="name" required maxlength="100" placeholder="Örn. Gülüş Diş Kliniği" value="' + escapeHtml(card.name || clinic?.name || "") + '"' + (clinic && (clinic.jobs.length || org) ? " readonly title=\"İş kayıtlarında / hesapta kullanılan ad değiştirilemez\"" : "") + "></label>" +
    '<label>Telefon (WhatsApp)<input name="phone" type="tel" maxlength="20" inputmode="tel" placeholder="05xx xxx xx xx" value="' + escapeHtml(card.phone || "") + '"></label>' +
    (canFinance() ? '<label>İskonto (%)<input name="discount" type="number" min="0" max="100" step="0.5" value="' + escapeHtml(card.discount ?? "") + '"></label>' : "") +
    '<label>E-posta<input name="email" type="email" maxlength="100" value="' + escapeHtml(card.email || "") + '"></label></div>' +
    '<label class="notes">Hekimler<textarea name="doctors" rows="4" maxlength="3000" placeholder="Her satıra bir hekim&#10;Örn. Dt. Ayşe Demir">' + escapeHtml(doctorText) + "</textarea>" +
    '<small class="field-hint">' + (org ? "Klinik hesabı açık: bu liste klinik ekranındaki hekim seçimine de yansır." : "İş kaydında hekim seçerken bu liste önerilir.") + "</small></label>" +
    '<label class="notes">Adres<textarea name="address" rows="2" maxlength="300">' + escapeHtml(card.address || "") + "</textarea></label>" +
    '<label class="notes">Not<textarea name="note" rows="2" maxlength="500" placeholder="Örn. Ay sonu toplu ödeme">' + escapeHtml(card.note || "") + "</textarea></label>" +
    (book && canFinance() ? '<div class="mini-stats"><div><small>İş ücreti</small><b>' + fmtMoney(book.debit) + '</b></div><div><small>Tahsilat</small><b>' + fmtMoney(book.credit) +
      '</b></div>' + (book.rptDebit || book.rptCredit ? '<div class="rpt-stat"><small>RPT iş ücreti</small><b>' + fmtMoney(book.rptDebit) + "</b>" + (book.rptCredit ? "<small>" + fmtMoney(book.rptCredit) + " tahsil edildi</small>" : "") + "</div>" : "") + '<div><small>Bakiye</small><b class="' + (book.balance > 0 ? "text-debt" : "text-ok") + '">' + fmtMoney(book.balance) + "</b></div></div>" +
      (book.missing ? '<p class="hint-warn">' + book.missing + ' teslim edilmiş işin fiyatı yok. <a href="#fiyatlar">Fiyat listesini</a> doldurun.</p>' : "") +
      '<div class="side-actions"><button type="button" class="secondary" data-print-statement="' + escapeHtml(key) + '">' + fxSvg("printer") + "Ekstre yazdır</button>" +
      '<button type="button" class="secondary" data-pay-for="' + escapeHtml(clinic.name) + '">' + fxSvg("wallet") + "Tahsilat ekle</button>" +
      (card.phone ? '<a class="secondary" target="_blank" rel="noopener" href="' + waLink(card.phone, "Merhaba " + clinic.name + ", güncel bakiyeniz " + fmtMoney(book.balance) + ". " + S().settings.labName) + '">' + fxSvg("message") + "WhatsApp</a>" : "") + "</div>" : "") +
    clinicLoginSection(org, clinic?.name || card.name) +
    (book ?'<h3 class="sub-title">Son işler</h3><ul class="plain-list">' + (recent.map((job) => '<li><button type="button" class="link-row" data-job="' + job.id + '"><span>' + escapeHtml(jobTitle(job)) +
        '<small>' + escapeHtml(job.type || "") + " · " + displayDate(job.received) + '</small></span><span class="badge status-' + job.status + '">' + statuses[job.status] + "</span></button></li>").join("") || "<li class=\"small-empty\">İş yok</li>") + "</ul>" : ""),
    (form) => {
      const name = form.name.value.trim().replace(/\s+/g, " ");
      if (!name) return "Klinik adını yazın.";
      const newKey = clinicKey(name);
      const doctors = [...new Set(form.doctors.value.split("\n").map((d) => d.trim().replace(/\s+/g, " ")).filter(Boolean))].slice(0, 60);
      S().clinics[newKey] = { name, doctors, phone: form.phone.value.trim(), ...(form.discount ? { discount: num(form.discount.value) || 0 } : {}), email: form.email.value.trim(), address: form.address.value.trim(), note: form.note.value.trim() };
      localStore.save();
      const account = clinicOrgByName(name);
      if (account) Platform.setDoctors(account.id, doctors).catch((error) => notify("Hekim listesi kliniğe iletilemedi: " + error.message));
      const loginEmail = form.loginEmail?.value.trim();
      const hasLogin = !!account && Platform.users().some((u) => u.orgId === account.id);
      if (!hasLogin && loginEmail && canOpenClinicLogin()) {
        createClinicLogin({ orgName: name, email: loginEmail, password: form.loginPassword.value, phone: form.phone.value, doctors });
        return "pending";
      }
      notify("Klinik kartı kaydedildi.");
      return true;
    }, clinic && !clinic.jobs.length && !org ? () => { delete S().clinics[key]; localStore.save(); notify("Klinik kartı silindi."); } : null);
  $("#side-dialog").dataset.clinicKey = key || "";
}
/* Klinik girişi: Klinikler kartında açılır ve yönetilir (yalnızca yönetici, Laboratuvar + Klinik planı) */
const canOpenClinicLogin = () => isAdmin() && clinicPortal();
function clinicLoginSection(org, name) {
  if (!canOpenClinicLogin()) return "";
  const users = org ? Platform.users().filter((u) => u.orgId === org.id) : [];
  if (!users.length) {
    return '<h3 class="sub-title">Klinik girişi</h3><div class="form-grid">' +
      '<label>Giriş e-postası<input name="loginEmail" type="email" autocapitalize="none" spellcheck="false" maxlength="100" autocomplete="off" placeholder="Boş bırakılırsa giriş açılmaz"></label>' +
      '<label>Şifre<input name="loginPassword" autocapitalize="none" spellcheck="false" minlength="6" value="' + genPassword() + '" autocomplete="off"></label></div>';
  }
  return '<h3 class="sub-title">Klinik girişi</h3><ul class="plain-list">' + users.map((u) =>
    '<li class="login-row' + (u.active === false ? " is-off" : "") + '"><span><b class="mono">' + escapeHtml(u.email) + "</b>" +
    (u.active === false ? ' <span class="badge status-gecici_duzeltme">Kapalı</span>' : "") + "</span>" +
    '<span class="row-actions"><button type="button" class="secondary small-btn" data-acc-pass="' + u.id + '">Şifre</button>' +
    '<button type="button" class="secondary small-btn" data-acc-toggle="' + u.id + '">' + (u.active === false ? "Aç" : "Kapat") + "</button>" +
    '<button type="button" class="icon-button ghost" data-acc-delete="' + u.id + '" aria-label="' + escapeHtml(u.email) + ' girişini sil">' + fxSvg("trash") + "</button></span></li>").join("") +
    '</ul><div class="side-actions"><button type="button" class="secondary" data-clinic-login="' + escapeHtml(name) + '">' + svg("plus") + "Giriş ekle</button></div>";
}
function createClinicLogin(data) {
  Platform.createAccount(labSession.user, { role: "clinic", name: "", ...data }).then(() => {
    $("#side-dialog").close();
    render();
    showCredentials(data.email, data.password, data.orgName);
  }).catch((error) => { $("#side-error").textContent = error.message; $("#side-error").hidden = false; });
}
function reopenClinicCard() {
  const key = $("#side-dialog").open && $("#side-dialog").dataset.clinicKey;
  if (key) openClinicDialog(key);
}
const waLink = (phone, text) => {
  let digits = String(phone || "").replace(/\D/g, "");
  if (digits.startsWith("0")) digits = "90" + digits.slice(1);
  else if (digits.length === 10) digits = "90" + digits;
  return "https://wa.me/" + digits + "?text=" + encodeURIComponent(text);
};

/* ---------- Cari & tahsilat ---------- */
function renderLedgerPage() {
  const month = today.slice(0, 7);
  const list = clinicList().map((clinic) => ({ ...clinic, book: ledger(clinic.key) })).filter((clinic) => clinic.book.entries.length)
    .sort((a, b) => b.book.balance - a.book.balance);
  const totalBalance = list.reduce((sum, clinic) => sum + clinic.book.balance, 0);
  const monthPayments = S().payments.filter((payment) => payment.date.startsWith(month));
  const monthCollected = monthPayments.reduce((sum, payment) => sum + Number(payment.amount || 0), 0);
  const monthDone = jobs.filter((job) => job.status === "teslim" && deliveredDate(job).startsWith(month));
  const monthBilled = monthDone.reduce((sum, job) => sum + normalAmount(job), 0);
  const monthRpt = monthDone.reduce((sum, job) => sum + rptAmount(job), 0);
  const missing = jobs.filter((job) => job.status === "teslim" && jobAmount(job) == null).length;
  const payments = S().payments.slice().sort((a, b) => b.date.localeCompare(a.date)).slice(0, 30);
  return '<div class="stat-row">' + stat("Toplam açık bakiye", fmtMoney(totalBalance), "Tüm kliniklerin bakiyesi", "wallet", "amber") +
    stat("Bu ay iş ücreti", fmtMoney(monthBilled), "Teslim edilen işler (RPT hariç)", "chart", "mint") +
    stat("Bu ay RPT iş ücreti", fmtMoney(monthRpt), "Yeniden yapım işleri ayrı", "circled", "rose") +
    stat("Bu ay tahsilat", fmtMoney(monthCollected), monthPayments.length + " tahsilat kaydı", "circled", "blue") +
    stat("Fiyatsız teslim", String(missing), missing ? "Fiyat listesini tamamlayın" : "Tüm işler fiyatlı", "tag", missing ? "rose" : "purple") + "</div>" +
    '<div class="two-col"><section class="panel feature-card"><div class="panel-head"><div><h2>Klinik bakiyeleri</h2><p>Teslim edilen işler borç, tahsilatlar alacak olarak işlenir.</p></div>' +
    '<div class="panel-actions"><button class="primary" type="button" data-pay-for="">' + svg("plus") + "Tahsilat ekle</button></div></div>" +
    '<div class="table-scroll"><table class="data-table"><thead><tr><th>Klinik</th><th class="num">İş ücreti</th><th class="num">Tahsilat</th><th class="num">RPT iş ücreti</th><th class="num">Bakiye</th><th><span class="sr-only">İşlem</span></th></tr></thead><tbody>' +
    list.map((clinic) => '<tr class="job-row"><td><span class="cell-main">' + escapeHtml(clinic.name) + "</span>" + (clinic.book.missing ? '<span class="cell-sub text-debt">' + clinic.book.missing + " fiyatsız iş</span>" : "") +
      '</td><td class="num">' + fmtMoney(clinic.book.debit) + '</td><td class="num">' + fmtMoney(clinic.book.credit) + '</td><td class="num rpt-money">' + (clinic.book.rptDebit || clinic.book.rptCredit ? fmtMoney(clinic.book.rptDebit) + (clinic.book.rptCredit ? '<small>' + fmtMoney(clinic.book.rptCredit) + " tahsil</small>" : "") : "—") + '</td><td class="num"><b class="' + (clinic.book.balance > 0 ? "text-debt" : "text-ok") + '">' + fmtMoney(clinic.book.balance) +
      '</b></td><td class="row-actions"><button type="button" class="icon-button" data-print-statement="' + escapeHtml(clinic.key) + '" title="Ekstre yazdır" aria-label="' + escapeHtml(clinic.name) + ' ekstresini yazdır">' + fxSvg("printer") +
      '</button><button type="button" class="icon-button" data-pay-for="' + escapeHtml(clinic.name) + '" title="Tahsilat ekle" aria-label="' + escapeHtml(clinic.name) + ' için tahsilat ekle">' + fxSvg("wallet") + "</button></td></tr>").join("") +
    "</tbody></table>" + (list.length ? "" : '<div class="table-empty">' + fx("wallet", "empty-icon mint") + "<strong>Henüz cari hareket yok</strong><p>Teslim edilen işler ve tahsilatlar burada görünür.</p></div>") + "</div></section>" +
    '<section class="panel feature-card"><div class="panel-head"><div><h2>Son tahsilatlar</h2><p>Son 30 kayıt</p></div></div><ul class="plain-list pad">' +
    (payments.filter((payment) => !isNaN(asDate(payment.date))).map((payment) => '<li class="pay-row"><span class="date-tile"><strong>' + asDate(payment.date).getUTCDate() + "</strong><small>" + shortMonth.format(asDate(payment.date)) + '</small></span><span class="deadline-copy"><span class="cell-main">' + escapeHtml(payment.clinic) +
      '</span><span class="cell-sub">' + (isRptPayment(payment) ? '<span class="tag-remake">RPT</span> ' : "") + escapeHtml(payment.method + (payment.note ? " · " + payment.note : "")) + '</span></span><b class="' + (isRptPayment(payment) ? "rpt-money" : "text-ok") + '">' + fmtMoney(Number(payment.amount)) +
      '</b><button type="button" class="icon-button ghost" data-pay-delete="' + escapeHtml(payment.id) + '" aria-label="Tahsilatı sil">' + fxSvg("trash") + "</button></li>").join("") || '<li class="small-empty">Henüz tahsilat yok.</li>') +
    "</ul></section></div>";
}
function stat(label, value, hint, glyph, color) {
  return '<div class="metric static"><span><span class="metric-label">' + label + '</span><strong class="metric-number small">' + value + "</strong></span>" + fx(glyph, "metric-icon " + color) + '<span class="metric-note">' + hint + "</span></div>";
}
function openPaymentDialog(clinic = "") {
  openSideDialog("Tahsilat ekle",
    '<div class="form-grid"><label>Klinik<input name="clinic" list="clinic-options" required maxlength="100" value="' + escapeHtml(clinic) + '" placeholder="Klinik seçin veya yazın"></label>' +
    '<label>Tarih<input name="date" type="date" required value="' + today + '"></label>' +
    '<label>Tutar (₺)<input name="amount" type="number" min="0.01" step="0.01" required inputmode="decimal" placeholder="0,00"></label>' +
    '<label>Ödeme şekli<select name="method"><option>Nakit</option><option>Havale / EFT</option><option>Kredi kartı</option><option>Çek</option><option>Senet</option></select></label>' +
    '<label>Tahsilat türü<select name="kind"><option value="">Normal iş ücreti</option><option value="rpt">RPT iş ücreti</option></select></label></div>' +
    '<label class="notes">Açıklama<input name="note" maxlength="120" placeholder="Örn. Kasım ödemesi"></label>',
    (form) => {
      const amount = num(form.amount.value);
      if (!form.clinic.value.trim()) return "Klinik seçin.";
      if (!amount || amount <= 0) return "Geçerli bir tutar girin.";
      S().payments.push({ id: uid(), clinic: form.clinic.value.trim().replace(/\s+/g, " "), date: form.date.value || today, amount, method: form.method.value, kind: form.kind.value === "rpt" ? "rpt" : "", note: form.note.value.trim() });
      localStore.save();
      notify("Tahsilat kaydedildi: " + fmtMoney(amount));
      return true;
    });
}

/* ---------- Fiyat listesi ---------- */
let priceClinic = "";
let priceQuery = "";
/** Aramada Türkçe harf ve büyük/küçük harf farkı gözetilmez ("kopru" → "köprü", "IMPLANT" → "implant") */
const searchKey = (s) => String(s || "").toLocaleLowerCase("tr-TR").replace(/[ıİ]/g, "i").replace(/ş/g, "s").replace(/ğ/g, "g").replace(/ü/g, "u").replace(/ö/g, "o").replace(/ç/g, "c").replace(/\s+/g, " ").trim();
/** Fiyat listesinin bölümleri: tüm iş türü grupları, ek malzemeler, listede olmayan kayıtlı türler */
function priceSections() {
  const aliasesOf = (t) => Platform.typeKeys(t).filter((k) => k !== t);
  const known = new Set(Platform.WORK_TYPES.flatMap((t) => [t, ...aliasesOf(t)]));
  const sections = Platform.WORK_TYPE_GROUPS.map(([group, list]) => ({ group, rows: list.map((type) => ({ type, key: type, aliases: aliasesOf(type) })) }));
  const materials = [...new Set(Platform.WORK_TYPES.flatMap((t) => Platform.materialsFor(t)))];
  sections.push({ group: "Ek malzeme", material: true, rows: materials.map((m) => ({ type: m, key: MATERIAL_PRICE + m, aliases: [],
    uses: Platform.WORK_TYPES.filter((t) => Platform.materialsFor(t).includes(m)) })) });
  const other = [...new Set([...Object.keys(S().prices), ...jobs.map((job) => job.type).filter(Boolean)])]
    .filter((t) => !known.has(t) && !t.startsWith(MATERIAL_PRICE)).sort((a, b) => a.localeCompare(b, "tr"));
  if (other.length) sections.push({ group: "Diğer", rows: other.map((type) => ({ type, key: type, aliases: [] })) });
  return sections;
}
function renderPrices() {
  const key = clinicKey(priceClinic);
  const special = S().clinicPrices[key] || {};
  const q = searchKey(priceQuery);
  const priceOf = (map, row) => { for (const k of [row.key, ...row.aliases]) if (map[k] != null && map[k] !== "") return [map[k], k]; return ["", ""]; };
  const input = (attr, row, map, placeholder, label) => {
    const [value] = priceOf(map, row);
    return '<td class="num"><label class="money-input"><span class="sr-only">' + escapeHtml(row.type) + " " + label + '</span><input type="number" min="0" step="10" inputmode="decimal" ' + attr + '="' + escapeHtml(row.key) + '" value="' + escapeHtml(value) + '" placeholder="' + placeholder + '"><i>₺</i></label></td>';
  };
  let shown = 0;
  const body = priceSections().map((section) => {
    const rows = section.rows.map((row) => {
      const names = [row.type, ...row.aliases];
      const count = section.material ? jobs.filter((job) => Platform.legacyMaterial(job) === row.type).length : jobs.filter((job) => names.includes(job.type)).length;
      const haystack = searchKey([section.group, ...names, ...(row.uses || [])].join(" "));
      const hidden = q && !q.split(" ").every((w) => haystack.includes(w));
      if (!hidden) shown++;
      const sub = count + " iş kaydı";
      return '<tr class="job-row" data-price-row="' + escapeHtml(haystack) + '"' + (hidden ? " hidden" : "") + '><td><span class="cell-main">' + escapeHtml(row.type) + '</span><span class="cell-sub">' + escapeHtml(sub) + "</span></td>" +
        input("data-price", row, S().prices, "0", "liste fiyatı") + (key ? input("data-special", row, special, "Liste", "kliniğe özel fiyat") : "") + "</tr>";
    });
    const visible = !q || section.rows.some((row, i) => !rows[i].includes("hidden>"));
    return '<tr class="price-group" data-price-group' + (visible ? "" : " hidden") + '><th colspan="' + (key ? 3 : 2) + '" scope="rowgroup">' + escapeHtml(section.group) + "</th></tr>" + rows.join("");
  }).join("");
  return '<section class="panel feature-card"><div class="panel-head"><div><h2>Fiyat listesi</h2></div>' +
    '<label class="select-filter wide"><span data-icon="users">' + fxSvg("users") + '</span><select id="price-clinic" aria-label="Kliniğe özel fiyat"><option value="">Kliniğe özel fiyat: seçilmedi</option>' + clinicOptionsHtml(priceClinic) + "</select></label></div>" +
    '<label class="search price-search"><span data-icon="search">' + svg("search") + '</span><input type="search" id="price-search" placeholder="Ara" value="' + escapeHtml(priceQuery) + '" aria-label="Fiyat listesinde ara" autocomplete="off"></label>' +
    '<p class="small-empty" id="price-empty"' + (shown ? " hidden" : "") + ">Sonuç bulunamadı.</p>" +
    '<div class="table-scroll"><table class="data-table"><thead><tr><th>İş türü</th><th class="num">Liste fiyatı</th>' + (key ? '<th class="num">' + escapeHtml(priceClinic) + " özel</th>" : "") + "</tr></thead><tbody>" + body + "</tbody></table></div></section>";
}
/** Arama: tabloyu yeniden çizmeden satırları gizler/gösterir (yazarken odak kaybolmaz) */
function filterPrices(value) {
  priceQuery = value;
  const words = searchKey(value).split(" ").filter(Boolean);
  let shown = 0, group = null, groupHasRow = false;
  const close = () => { if (group) group.hidden = !groupHasRow; };
  for (const tr of document.querySelectorAll("#feature-panel tbody tr")) {
    if (tr.hasAttribute("data-price-group")) { close(); group = tr; groupHasRow = false; continue; }
    const hit = words.every((w) => (tr.dataset.priceRow || "").includes(w));
    tr.hidden = !hit;
    if (hit) { shown++; groupHasRow = true; }
  }
  close();
  const empty = $("#price-empty");
  if (empty) empty.hidden = shown > 0;
}
function savePriceInput(input) {
  const value = input.value === "" ? null : num(input.value);
  if (input.dataset.price) {
    if (value == null) delete S().prices[input.dataset.price]; else S().prices[input.dataset.price] = value;
  } else {
    const key = clinicKey(priceClinic);
    S().clinicPrices[key] ||= {};
    if (value == null) delete S().clinicPrices[key][input.dataset.special]; else S().clinicPrices[key][input.dataset.special] = value;
  }
  // Aynı tür birden çok grupta listelenir; öteki satırlardaki kutu da güncellenir
  const attr = input.dataset.price ? "data-price" : "data-special";
  for (const twin of document.querySelectorAll("[" + attr + "]")) if (twin !== input && twin.getAttribute(attr) === input.getAttribute(attr)) twin.value = input.value;
  if (localStore.save()) notify("Fiyat kaydedildi.");
}

/* ---------- Raporlar ---------- */
let reportPeriod = "month";
function periodRange(period) {
  const now = asDate(today);
  const y = now.getUTCFullYear();
  const m = now.getUTCMonth();
  const iso = (d) => d.toISOString().slice(0, 10);
  if (period === "month") return [iso(new Date(Date.UTC(y, m, 1))), today, "Bu ay"];
  if (period === "last") return [iso(new Date(Date.UTC(y, m - 1, 1))), iso(new Date(Date.UTC(y, m, 0))), "Geçen ay"];
  if (period === "3m") return [iso(new Date(Date.UTC(y, m - 2, 1))), today, "Son 3 ay"];
  if (period === "year") return [y + "-01-01", today, "Bu yıl"];
  return ["0000-01-01", "9999-12-31", "Tüm zamanlar"];
}
function bars(rows, valueKey, formatter) {
  const max = Math.max(1, ...rows.map((row) => row[valueKey] || 0));
  return rows.length ? '<ul class="bar-list">' + rows.map((row) => '<li><span class="bar-label">' + escapeHtml(row.label) + '</span><span class="bar-track"><span class="bar-fill" style="width:' +
    Math.max(2, (row[valueKey] || 0) / max * 100).toFixed(1) + '%"></span></span><span class="bar-value">' + formatter(row) + "</span></li>").join("") + "</ul>" : '<p class="small-empty">Bu dönemde veri yok.</p>';
}
function groupBy(list, keyFn) {
  const map = new Map();
  for (const job of list) {
    const label = keyFn(job) || "Belirtilmedi";
    const row = map.get(label) || { label, count: 0, units: 0, amount: 0 };
    row.count++; row.units += job.units || 1; row.amount += normalAmount(job); row.rpt = (row.rpt || 0) + rptAmount(job);
    map.set(label, row);
  }
  return [...map.values()].sort((a, b) => b.amount - a.amount || b.count - a.count);
}
/* ---------- Teslim ve kalite (yalnızca laboratuvar) ---------- */
const prodDays = (job) => job.received ? Math.max(0, (asDate(finishedDate(job)) - asDate(job.received)) / 864e5) : null;
const fmtDays = (d) => d == null ? "—" : d.toLocaleString("tr-TR", { maximumFractionDigits: 1 }) + " gün";
const pct = (a, b) => b ? Math.round(a / b * 100) : null;
/** Yeniden yapım hangi teknisyene yazılır: önceki işin teknisyeni */
const remakeOwner = (job) => (job.remakeOf && jobs.find((j) => j.id === job.remakeOf)?.owner) || job.owner || "";
function qualityRows(delivered, received, keyFn, remakeKeyFn) {
  const map = new Map();
  const row = (label) => { const k = label || "Belirtilmedi"; if (!map.has(k)) map.set(k, { label: k, done: 0, dated: 0, onTime: 0, days: [], jobs: 0, remakes: 0 }); return map.get(k); };
  for (const job of delivered) {
    const r = row(keyFn(job)); r.done++;
    if (job.due) { r.dated++; if (finishedDate(job) <= job.due) r.onTime++; }
    const d = prodDays(job); if (d != null && !job.remake) r.days.push(d);
  }
  for (const job of received) { const r = row(job.remake ? remakeKeyFn(job) : keyFn(job)); if (job.remake) r.remakes++; else r.jobs++; }
  return [...map.values()].filter((r) => r.done || r.jobs || r.remakes).sort((a, b) => b.done - a.done || b.jobs - a.jobs);
}
function qualityTable(title, hint, rows) {
  const cell = (v, bad) => '<td class="num' + (bad ? " q-bad" : "") + '">' + v + "</td>";
  return '<section class="panel feature-card span-2"><div class="panel-head"><div><h2>' + title + "</h2><p>" + hint + "</p></div></div>" +
    (rows.length ? '<div class="table-wrap"><table class="q-table"><thead><tr><th></th><th class="num">Teslim</th><th class="num">Zamanında</th><th class="num">Ort. süre</th><th class="num">RPT</th></tr></thead><tbody>' +
      rows.map((r) => { const ot = pct(r.onTime, r.dated); const rr = pct(r.remakes, r.jobs + r.remakes); const avg = r.days.length ? r.days.reduce((a, b) => a + b, 0) / r.days.length : null;
        return "<tr><th>" + escapeHtml(r.label) + "</th>" + cell(r.done) + cell(ot == null ? "—" : "%" + ot, ot != null && ot < 80) + cell(fmtDays(avg)) +
          cell(r.remakes ? r.remakes + " · %" + rr : "0", rr != null && rr >= 10) + "</tr>"; }).join("") + "</tbody></table></div>"
      : '<p class="small-empty pad">Bu dönemde veri yok.</p>') + "</section>";
}
function workloadPanel() {
  const day = asDate(today);
  const monday = new Date(day); monday.setUTCDate(day.getUTCDate() - ((day.getUTCDay() + 6) % 7));
  const weekStart = monday.toISOString().slice(0, 10);
  const monthStart = today.slice(0, 8) + "01";
  const map = new Map();
  const row = (name) => { const k = name || "Atanmamış"; if (!map.has(k)) map.set(k, { name: k, active: 0, late: 0, urgent: 0, week: 0, weekUnits: 0, month: 0, monthUnits: 0 }); return map.get(k); };
  for (const job of jobs) {
    if (openStatus(job)) { const r = row(job.owner); r.active++; if (Platform.isLate(job, today)) r.late++; if (isUrgent(job)) r.urgent++; }
    else if (job.status === "teslim") {
      const d = deliveredDate(job);
      if (d >= weekStart || d >= monthStart) {
        const r = row(job.owner);
        if (d >= monthStart) { r.month++; r.monthUnits += job.units || 1; }
        if (d >= weekStart) { r.week++; r.weekUnits += job.units || 1; }
      }
    }
  }
  const rows = [...map.values()].sort((a, b) => (a.name === "Atanmamış") - (b.name === "Atanmamış") || b.active - a.active || b.month - a.month);
  const max = Math.max(1, ...rows.map((r) => r.active));
  return '<section class="panel feature-card span-2"><div class="panel-head"><div><h2>Teknisyen iş yükü</h2><p>Şu anki aktif işler ve bu hafta / bu ay teslim edilen üretim</p></div></div>' +
    (rows.length ? '<div class="table-wrap"><table class="q-table wl-table"><thead><tr><th>Teknisyen</th><th>Aktif iş</th><th class="num">Geciken</th><th class="num">Acil</th><th class="num">Bu hafta</th><th class="num">Bu ay</th></tr></thead><tbody>' +
      rows.map((r) => "<tr><th>" + escapeHtml(r.name) + '</th><td><span class="wl-bar"><i style="width:' + (r.active / max * 100).toFixed(0) + '%"></i></span><b class="wl-n">' + r.active + "</b></td>" +
        '<td class="num' + (r.late ? " q-bad" : "") + '">' + r.late + '</td><td class="num">' + r.urgent + '</td><td class="num">' + r.week + " iş · " + r.weekUnits + " üye</td>" +
        '<td class="num">' + r.month + " iş · " + r.monthUnits + " üye</td></tr>").join("") + "</tbody></table></div>"
      : '<p class="small-empty pad">Henüz iş yok.</p>') + "</section>";
}
/** RPT analizi: neden, klinik ve iş türüne göre yeniden yapımlar */
function rptAnalysis(received, label) {
  const rpts = received.filter((job) => job.remake);
  const rateRows = (keyFn) => {
    const map = new Map();
    for (const job of received) {
      const k = keyFn(job) || "Belirtilmedi";
      if (!map.has(k)) map.set(k, { label: k, total: 0, count: 0 });
      const r = map.get(k); r.total++; if (job.remake) r.count++;
    }
    return [...map.values()].filter((r) => r.count).sort((a, b) => b.count - a.count || b.total - a.total).slice(0, 8);
  };
  const causes = Platform.RPT_CAUSES.concat(["Neden seçilmedi"]).map((c) => ({ label: c, count: rpts.filter((job) => (job.remakeCause || "Neden seçilmedi") === c).length })).filter((r) => r.count);
  const fmtRate = (r) => r.count + " RPT · %" + pct(r.count, r.total) + " (" + r.total + " işte)";
  const block = (title, body) => '<div class="rpt-block"><h3 class="sub-title">' + title + "</h3>" + body + "</div>";
  return '<section class="panel feature-card span-2"><div class="panel-head"><div><h2>RPT analizi</h2><p>' + label + " · " + rpts.length + " yeniden yapım / " + received.length + " gelen iş" +
    (rpts.length ? " · oran %" + pct(rpts.length, received.length) : "") + "</p></div></div>" +
    (rpts.length ? '<div class="pad rpt-grid">' +
      block("Nedene göre", bars(causes, "count", (r) => r.count + " RPT · %" + pct(r.count, rpts.length))) +
      block("Kliniğe göre", bars(rateRows((job) => job.clinic), "count", fmtRate)) +
      block("İş türüne göre", bars(rateRows((job) => job.type), "count", fmtRate)) + "</div>" +
      (causes.some((c) => c.label === "Neden seçilmedi") ? '<p class="field-hint pad-x">Nedeni seçilmemiş RPT işlerini açıp “RPT nedeni” alanını doldurursanız analiz netleşir.</p>' : "")
      : '<p class="small-empty pad">Bu dönemde RPT yok.</p>') + "</section>";
}
function renderReports() {
  const [from, to, label] = periodRange(reportPeriod);
  const inRange = (date) => date && date >= from && date <= to;
  const received = jobs.filter((job) => inRange(job.received));
  const delivered = jobs.filter((job) => job.status === "teslim" && inRange(deliveredDate(job)));
  const revenue = delivered.reduce((sum, job) => sum + normalAmount(job), 0);
  const rptRevenue = delivered.reduce((sum, job) => sum + rptAmount(job), 0);
  const durations = delivered.filter((job) => job.received && !job.remake).map(prodDays).filter((d) => d != null);
  const remakeCount = received.filter((job) => job.remake).length;
  const remakeRate = pct(remakeCount, received.length);
  const avg = durations.length ? durations.reduce((a, b) => a + b, 0) / durations.length : null;
  const onTime = delivered.filter((job) => job.due);
  const onTimeRate = onTime.length ? Math.round(onTime.filter((job) => finishedDate(job) <= job.due).length / onTime.length * 100) : null;
  const units = delivered.reduce((sum, job) => sum + (job.units || 1), 0);
  // Son 6 ay trendi
  const months = [];
  const now = asDate(today);
  for (let i = 5; i >= 0; i--) {
    const d = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - i, 1));
    const key = d.toISOString().slice(0, 7);
    const monthDelivered = jobs.filter((job) => job.status === "teslim" && deliveredDate(job).startsWith(key));
    months.push({ key, label: shortMonth.format(d), in: jobs.filter((job) => (job.received || "").startsWith(key)).length, out: monthDelivered.length, amount: monthDelivered.reduce((s, job) => s + normalAmount(job), 0) });
  }
  const maxTrend = Math.max(1, ...months.flatMap((m) => [m.in, m.out]));
  const trend = '<div class="trend" role="img" aria-label="Son 6 ay gelen ve teslim edilen iş sayıları">' + months.map((m) => '<div class="trend-col" title="' + m.label + ": " + m.in + " gelen, " + m.out + " teslim, " + fmtMoney(m.amount) + '"><div class="trend-bars"><span class="t-in" style="height:' +
    (m.in / maxTrend * 100).toFixed(1) + '%"><i>' + (m.in || "") + '</i></span><span class="t-out" style="height:' + (m.out / maxTrend * 100).toFixed(1) + '%"><i>' + (m.out || "") + "</i></span></div><small>" + m.label + "</small></div>").join("") + "</div>" +
    '<ul class="calendar-legend legend-inline"><li class="lg-in">Gelen iş</li><li class="lg-out">Teslim edilen</li></ul>';
  const periodSelect = '<label class="select-filter wide"><span data-icon="calendar">' + svg("calendar") + '</span><select id="report-period" aria-label="Rapor dönemi">' +
    [["month", "Bu ay"], ["last", "Geçen ay"], ["3m", "Son 3 ay"], ["year", "Bu yıl"], ["all", "Tüm zamanlar"]].map(([v, t]) => '<option value="' + v + '"' + (v === reportPeriod ? " selected" : "") + ">" + t + "</option>").join("") + "</select></label>";
  return '<div class="report-head">' + periodSelect + '<button type="button" class="secondary" id="print-report">' + fxSvg("printer") + "Raporu yazdır</button></div>" +
    '<div class="stat-row">' + stat("Gelen iş", String(received.length), label + " kabul edilen", "clipboard", "mint") +
    stat("Teslim edilen", String(delivered.length), units + " üye / adet", "circled", "blue") +
    stat("İş ücreti", fmtMoney(revenue), "Teslim edilen işler (RPT hariç)", "wallet", "amber") +
    stat("RPT iş ücreti", fmtMoney(rptRevenue), delivered.filter(isRpt).length + " RPT iş · ayrı tutulur", "wallet", "rose") +
    stat("Zamanında teslim", onTimeRate == null ? "—" : "%" + onTimeRate, "Ortalama üretim " + fmtDays(avg), "clock", "purple") +
    stat("RPT oranı", remakeRate == null ? "—" : "%" + remakeRate, remakeCount + " iş · " + label.toLocaleLowerCase("tr-TR"), "circled", "amber") + "</div>" +
    '<div class="report-grid">' +
    qualityTable("Teslim ve kalite · kliniğe göre", label + " · zamanında teslim, üretim süresi, RPT", qualityRows(delivered, received, (job) => job.clinic, (job) => job.clinic)) +
    qualityTable("Teslim ve kalite · teknisyene göre", label + " · RPT önceki işin teknisyenine yazılır", qualityRows(delivered, received, (job) => job.owner, remakeOwner)) +
    rptAnalysis(received, label) +
    workloadPanel() +
    '<section class="panel feature-card span-2"><div class="panel-head"><div><h2>Son 6 ay</h2><p>Aylık gelen ve teslim edilen iş sayısı</p></div></div><div class="pad">' + trend + "</div></section>" +
    '<section class="panel feature-card"><div class="panel-head"><div><h2>İş türüne göre</h2><p>' + label + " · teslim edilen</p></div></div><div class=\"pad\">" + bars(groupBy(delivered, (job) => job.type), "amount", (r) => r.count + " iş · " + fmtMoney(r.amount) + (r.rpt ? " · RPT " + fmtMoney(r.rpt) : "")) + "</div></section>" +
    '<section class="panel feature-card"><div class="panel-head"><div><h2>Kliniğe göre</h2><p>' + label + " · teslim edilen</p></div></div><div class=\"pad\">" + bars(groupBy(delivered, (job) => job.clinic).slice(0, 10), "amount", (r) => r.count + " iş · " + fmtMoney(r.amount) + (r.rpt ? " · RPT " + fmtMoney(r.rpt) : "")) + "</div></section>" +
    '<section class="panel feature-card"><div class="panel-head"><div><h2>Teknisyene göre</h2><p>' + label + " · teslim edilen üye</p></div></div><div class=\"pad\">" + bars(groupBy(delivered, (job) => job.owner).sort((a, b) => b.units - a.units), "units", (r) => r.units + " üye · " + r.count + " iş") + "</div></section>" +
    '<section class="panel feature-card"><div class="panel-head"><div><h2>Aktif işler aşamaya göre</h2><p>Şu anki üretim yükü</p></div></div><div class="pad">' +
    bars(boardColumns.map((col) => ({ label: col.label, count: jobs.filter((job) => openStatus(job) && col.match.includes(job.status)).length })).filter((r) => r.count), "count", (r) => r.count + " iş") + "</div></section></div>";
}

/* ---------- Ayarlar ---------- */
async function loadBackups() {
  const box = $("#backup-list");
  if (!box) return;
  try {
    const list = await Platform.backups();
    if (!$("#backup-list")) return;
    $("#backup-list").innerHTML = list.length ? list.slice(0, 10).map((b) => '<li class="backup-row"><span><b>' + escapeHtml(displayDate(b.day)) + "</b><small>" + b.jobs + " iş · " + Platform.fileSize(b.size) + "</small></span>" +
      (labSession?.user?.admin ? '<button type="button" class="text-button" data-backup-dl="' + escapeHtml(b.day) + '">İndir</button>' : "") + "</li>").join("") +
      (list.length > 10 ? '<li class="small-empty">+' + (list.length - 10) + " eski yedek</li>" : "")
      : '<li class="small-empty">İlk otomatik yedek bu gece alınacak.</li>';
  } catch (e) { if ($("#backup-list")) $("#backup-list").innerHTML = '<li class="small-empty">Yedek listesi alınamadı.</li>'; }
}
document.addEventListener("click", async (e) => {
  const dl = e.target.closest("[data-backup-dl]");
  if (dl) { dl.disabled = true; try { await Platform.downloadBackup(dl.dataset.backupDl); } catch (err) { notify(err.message); } dl.disabled = false; return; }
  if (e.target.closest("#logo-remove") && canFinance()) { delete S().settings.logo; if (localStore.save()) notify("Logo kaldırıldı."); renderFeature("ayarlar"); return; }
  if (e.target.closest("#backup-now")) {
    const btn = e.target.closest("#backup-now"); btn.disabled = true;
    try { const r = await Platform.backupNow(); notify("Yedek alındı: " + r.jobs + " iş."); loadBackups(); } catch (err) { notify(err.message); }
    btn.disabled = false;
  }
});
/** İlk laboratuvarın yöneticisi, İş Nerde sistem yöneticisi hesabını buradan bir kez kurar. */
async function loadPlatformCard() {
  const card = $("#platform-card"), box = $("#platform-box");
  if (!card || !box) return;
  try {
    const info = await Platform.admin.info();
    if (!info.canSetup && !info.ready) return;
    card.hidden = false;
    box.innerHTML = info.ready
      ? '<p class="small-empty">Kurulu · <b>' + escapeHtml(info.email) + "</b></p>"
      : '<form id="platform-form" class="form-stack"><p class="small-empty">' + escapeHtml(info.email) + "</p>" +
        '<label>Şifre<input name="p1" type="password" minlength="10" required autocomplete="new-password"></label>' +
        '<label>Şifre tekrar<input name="p2" type="password" minlength="10" required autocomplete="new-password"></label>' +
        '<div><button type="submit" class="primary">Kur</button></div></form>';
  } catch { /* kutu gizli kalır */ }
}
document.addEventListener("submit", async (e) => {
  if (e.target.id !== "platform-form") return;
  e.preventDefault();
  const f = new FormData(e.target);
  if (f.get("p1") !== f.get("p2")) { notify("Şifreler aynı değil."); return; }
  try { const r = await Platform.admin.setup(String(f.get("p1"))); notify("Sistem yöneticisi kuruldu: " + r.email); loadPlatformCard(); } catch (err) { notify(err.message); }
});
function renderSettings() {
  setTimeout(() => { Platform.mountAppCard($("#app-card"), notify); loadPlatformCard(); }, 0);
  const s = S().settings;
  return '<div class="two-col">' + themeSection() + (canFinance() ? '<section class="panel feature-card"><div class="panel-head"><div><h2>Laboratuvar bilgileri</h2><p>İş emri, ekstre ve WhatsApp mesajlarında kullanılır.</p></div></div>' +
    '<form id="settings-form" class="pad form-stack"><div class="form-grid"><label>Laboratuvar adı<input name="labName" maxlength="80" value="' + escapeHtml(s.labName) + '"></label>' +
    '<label>Telefon<input name="labPhone" maxlength="30" value="' + escapeHtml(s.labPhone) + '"></label></div>' +
    '<label>Adres<textarea name="labAddress" rows="2" maxlength="300">' + escapeHtml(s.labAddress) + "</textarea></label>" +
    '<label>Vergi dairesi / No<input name="labTax" maxlength="80" value="' + escapeHtml(s.labTax) + '"></label>' +
    '<label>Günlük teslim kapasitesi<input name="dailyCapacity" type="number" min="0" max="999" step="1" inputmode="numeric" placeholder="Örn. 8" value="' + escapeHtml(s.dailyCapacity || "") + '">' +
    '<small class="field-hint">Bir güne bu sayıda veya daha fazla teslim planlanınca takvimde ve iş kaydında uyarı çıkar. Boş bırakırsanız uyarı kapalı.</small></label>' +
    '<div class="logo-field"><span class="logo-label">Logo <small>(iş emri, irsaliye ve ekstrede görünür)</small></span><div class="logo-row"><div class="logo-preview">' + (s.logo ? '<img src="' + escapeHtml(s.logo) + '" alt="Laboratuvar logosu">' : "<span>Logo yok</span>") + "</div>" +
    '<label class="secondary file-button">' + fxSvg("upload") + (s.logo ? "Logoyu değiştir" : "Logo yükle") + '<input type="file" id="logo-file" accept="image/png,image/jpeg,image/webp,image/svg+xml" hidden></label>' +
    (s.logo ? '<button type="button" class="text-button danger" id="logo-remove">Kaldır</button>' : "") + "</div></div>" +
    '<label>WhatsApp mesaj şablonu<textarea name="waTemplate" rows="3" maxlength="400" placeholder="Merhaba {hekim}, {hasta} hastanızın {tur} işi: {asama}. Teslim: {teslim}. {lab}">' + escapeHtml(s.waTemplate) + "</textarea>" +
    '<small class="field-hint">Kullanılabilir alanlar: {klinik} {hekim} {hasta} {tur} {asama} {teslim} {prova} {lab}</small></label>' +
    '<div><button type="submit" class="primary">' + svg("check") + "Kaydet</button></div></form></section>" : "") +
    (isAdmin() ? '<section class="panel feature-card" id="platform-card" hidden><div class="panel-head"><div><h2>Sistem yöneticisi</h2></div></div><div class="pad form-stack" id="platform-box"></div></section>' : "") +
    '<section class="panel feature-card"><div class="panel-head"><div><h2>Telefon uygulaması ve bildirimler</h2><p>İş Nerde’yi telefona kurun; yeni iş gelince ilk siz duyun.</p></div></div><div class="pad form-stack app-card" id="app-card">' + Platform.appCardHtml() + "</div></section>" +
    "</div>";
}
/* Görünüm (açık / koyu tema) — her hesap kendi cihazında seçer */
function themeSection() {
  return '<section class="panel feature-card"><div class="panel-head"><div><h2>Görünüm</h2><p>Bu cihazda kullanılacak tema.</p></div></div><div class="pad">' + Platform.themePicker() + "</div></section>";
}

/* ---------- Yedekleme (yalnızca yönetici hesabı) ---------- */
const isAdmin = () => !!labSession?.user?.admin;
/** Fiyat listesi, cari, tahsilat ve raporlar: yönetici ve yöneticinin "Admin" yaptığı hesaplar */
const canFinance = () => !!(labSession?.user?.admin || labSession?.user?.finance);
const noAccess = (text) => '<section class="panel feature-card"><p class="small-empty pad">' + text + "</p></section>";
/** Menüde yetkiye göre bölümleri göster / gizle */
/** Planında klinik girişi olan laboratuvar (Laboratuvar + Klinik) */
const clinicPortal = () => labSession?.org?.clinicPortal !== false;
const accountsLabel = () => "Laboratuvar hesapları";
function syncAdminNav() {
  const accLink = document.querySelector('.side-nav [data-page="hesaplar"]');
  if (accLink && accLink.lastChild?.nodeType === 3) accLink.lastChild.textContent = accountsLabel();
  if (typeof pages === "object" && pages.hesaplar) pages.hesaplar = [accountsLabel(), accountsLabel(), "Laboratuvar personelinin girişleri."];
  for (const page of ["yedekleme", "hesaplar"]) {
    const link = document.querySelector('.side-nav [data-page="' + page + '"]');
    if (link) link.hidden = !isAdmin();
  }
  for (const page of ["fiyatlar", "cari", "raporlar", "hekimler"]) {
    const link = document.querySelector('.side-nav [data-page="' + page + '"]');
    if (link) link.hidden = !canFinance();
  }
}
function renderBackupPage() {
  syncAdminNav();
  if (!isAdmin()) return '<section class="panel feature-card"><p class="small-empty pad">Yedekleme bölümünü yalnızca yönetici hesabı kullanabilir.</p></section>';
  setTimeout(loadBackups, 0);
  const counts = { payments: S().payments.length, clinics: Object.keys(S().clinics).length, prices: Object.keys(S().prices).length };
  const active = jobs.filter((j) => j.status !== "teslim").length;
  return '<div class="two-col">' +
    '<section class="panel feature-card"><div class="panel-head"><div><h2>İş yedeği</h2><p>Bütün işler ve aşama geçmişi tek dosyada (JSON). İstediğiniz an indirip saklayabilirsiniz.</p></div></div>' +
    '<div class="pad form-stack"><div class="mini-stats"><div><small>Toplam iş</small><b>' + jobs.length + '</b></div><div><small>Aktif</small><b>' + active + '</b></div><div><small>Teslim edilen</small><b>' + (jobs.length - active) + "</b></div></div>" +
    '<div class="side-actions"><button type="button" class="primary" id="backup-jobs">' + svg("archive") + "İş yedeğini indir</button></div></div></section>" +
    '<section class="panel feature-card"><div class="panel-head"><div><h2>İş listesini indir (CSV)</h2><p>Excel’de açılabilen tablo. Hangi işlerin ineceğini seçin.</p></div></div>' +
    '<div class="pad form-stack"><label>İşler<select id="csv-scope"><option value="all">Tüm işler</option><option value="active">Aktif işler</option><option value="done">Teslim edilen işler</option></select></label>' +
    '<div class="side-actions"><button type="button" class="secondary" id="csv-export">' + svg("download") + "CSV indir</button></div></div></section>" +
    '<section class="panel feature-card"><div class="panel-head"><div><h2>Otomatik sunucu yedekleri</h2><p>Tüm veriler sunucuda saklanır ve her gece 03:00’te otomatik yedeklenir. Son 30 günün yedeği tutulur.</p></div></div>' +
    '<div class="pad form-stack"><ul class="plain-list backup-list" id="backup-list"><li class="small-empty">Yükleniyor…</li></ul>' +
    (labSession?.user?.admin ? '<div class="side-actions"><button type="button" class="secondary" id="backup-now">' + svg("download") + "Şimdi yedekle</button></div>" : '<p class="field-hint">Yedekleri yönetici hesabı indirebilir.</p>') + "</div></section>" +
    '<section class="panel feature-card"><div class="panel-head"><div><h2>Fiyat, cari ve tahsilat verileri</h2><p>Sunucuda saklanır, tüm cihazlarda aynıdır. İki cihaz aynı anda kaydederse ikisinin değişikliği de korunur.</p></div></div>' +
    '<div class="pad form-stack"><div class="mini-stats"><div><small>Tahsilat</small><b>' + counts.payments + '</b></div><div><small>Klinik kartı</small><b>' + counts.clinics + '</b></div><div><small>Fiyat</small><b>' + counts.prices + "</b></div></div>" +
    '<div class="side-actions"><button type="button" class="secondary" id="local-export">' + svg("download") + 'Fiyat ve cari yedeğini indir</button><label class="secondary file-button">' + fxSvg("upload") + 'Yedekten geri yükle<input type="file" id="local-import" accept="application/json,.json" hidden></label></div>' +
    "</div></section>" +
    (labSession?.org?.legacyImport ? '<section class="panel feature-card"><div class="panel-head"><div><h2>Eski kayıtları içe aktar</h2><p>Önceki sürümdeki işleri buraya taşıyın. Aynı kayıt iki kez eklenmez.</p></div></div>' +
    '<div class="pad form-stack"><div class="side-actions"><button type="button" class="secondary" id="legacy-fetch">' + svg("download") + 'Eski sunucudan çek</button>' +
    '<label class="secondary file-button">' + fxSvg("upload") + 'Yedek dosyasından yükle (.json)<input type="file" id="legacy-file" accept="application/json,.json" hidden></label></div>' +
    '<p class="field-hint">Eski sunucu yalnızca sitenizin kendi adresinden (GitHub Pages) erişime izin verir. Bilgisayarda çalışırken eski uygulamadaki “Yedek al” dosyasını kullanın.</p></div></section>' : "") + "</div>";
}
function exportLocal() {
  const file = new Blob([JSON.stringify({ app: "orilab", kind: "local", exportedAt: new Date().toISOString(), data: S() }, null, 2)], { type: "application/json" });
  downloadFile(file, "orilab-yerel-yedek-" + today + ".json");
}
function importLocal(file) {
  const reader = new FileReader();
  reader.onload = () => {
    try {
      const parsed = JSON.parse(reader.result);
      const data = parsed.data || parsed;
      if (typeof data !== "object" || !data || !("prices" in data || "payments" in data)) throw new Error("bad");
      localStore.data = data;
      localStore.save();
      localStore.load();
      notify("Yedek geri yüklendi.");
      render();
    } catch {
      notify("Bu dosya İş Nerde yerel yedeği değil.");
    }
  };
  reader.readAsText(file);
}

/* ---------- Genel amaçlı yan diyalog ---------- */
let sideSubmit = null;
let sideDelete = null;
function openSideDialog(title, body, onSubmit, onDelete = null, submitLabel = "Kaydet") {
  const dlg = $("#side-dialog");
  $('#side-form [type="submit"] span:last-child').textContent = submitLabel;
  if (dlg.open) dlg.close();
  if ($("#job-dialog").open) $("#job-dialog").close();
  $("#side-title").textContent = title;
  dlg.dataset.title = title;
  $("#side-body").innerHTML = body;
  $("#side-error").hidden = true;
  $("#side-delete").hidden = !onDelete;
  sideSubmit = onSubmit;
  sideDelete = onDelete;
  dlg.dataset.clinicKey = "";
  dlg.showModal();
  $("#side-body").scrollTop = 0;
}

/* ---------- Diş şeması (FDI) ---------- */
const toothRows = [[18, 17, 16, 15, 14, 13, 12, 11, 21, 22, 23, 24, 25, 26, 27, 28], [48, 47, 46, 45, 44, 43, 42, 41, 31, 32, 33, 34, 35, 36, 37, 38]];
const selectedTeeth = new Set();
function parseTeeth(text) {
  const found = new Set();
  const value = String(text || "");
  for (const [, a, b] of value.matchAll(/\b([1-4][1-8])\s*[-–]\s*([1-4][1-8])\b/g)) {
    const all = toothRows.flat();
    const quadrantOrder = [...toothRows[0], ...toothRows[1]];
    const ia = quadrantOrder.indexOf(Number(a));
    const ib = quadrantOrder.indexOf(Number(b));
    const sameRow = (ia < 16) === (ib < 16);
    if (ia >= 0 && ib >= 0 && sameRow) for (let i = Math.min(ia, ib); i <= Math.max(ia, ib); i++) found.add(quadrantOrder[i]);
    else if (all.includes(Number(a))) { found.add(Number(a)); found.add(Number(b)); }
  }
  for (const [, t] of value.matchAll(/\b([1-4][1-8])\b/g)) found.add(Number(t));
  return found;
}
function compactTeeth(set) {
  const parts = [];
  for (const row of toothRows) {
    let run = [];
    const flush = () => { if (run.length) parts.push(run.length > 2 ? run[0] + "-" + run[run.length - 1] : run.join(" ")); run = []; };
    for (const tooth of row) { if (set.has(tooth)) run.push(tooth); else flush(); }
    flush();
  }
  return parts.join(", ");
}
function renderToothChart() {
  const box = $("#tooth-chart");
  box.innerHTML = toothRows.map((row, r) => '<div class="tooth-row" aria-label="' + (r ? "Alt çene" : "Üst çene") + '">' + row.map((tooth, i) =>
    (i === 8 ? '<span class="tooth-mid" aria-hidden="true"></span>' : "") + '<button type="button" class="tooth" data-tooth="' + tooth + '" aria-pressed="' + selectedTeeth.has(tooth) + '">' + tooth + "</button>").join("") + "</div>").join("") +
    '<div class="tooth-tools"><span>' + selectedTeeth.size + ' diş seçili</span><button type="button" class="text-button" data-tooth-clear>Temizle</button></div>';
}
function toggleTooth(tooth) {
  if (selectedTeeth.has(tooth)) selectedTeeth.delete(tooth); else selectedTeeth.add(tooth);
  const controlsRef = $("#job-form").elements;
  controlsRef.teeth.value = compactTeeth(selectedTeeth);
  if (selectedTeeth.size) controlsRef.units.value = selectedTeeth.size;
  renderToothChart();
  updatePricePreview();
  $('#tooth-chart [data-tooth="' + tooth + '"]')?.focus();
}

/* ---------- İş diyaloğu eklentileri ---------- */
function onJobDialogOpen(job) {
  selectedTeeth.clear();
  for (const t of parseTeeth(job?.teeth)) selectedTeeth.add(t);
  $("#tooth-chart").hidden = true;
  $("#tooth-toggle").setAttribute("aria-expanded", "false");
  $("#job-tools").hidden = !job;
  renderJobFiles(job ? job.id : null);
  syncClinicDatalist();
  syncDoctorDatalist(job?.clinic || "");
  updatePricePreview();
}
function updatePricePreview() {
  const f = $("#job-form").elements;
  const type = f.type.value === "__custom" ? f.customType.value.trim() : f.type.value;
  const units = Number(f.units.value) || 1;
  const unit = unitPrice(f.clinic.value, type);
  const discount = unit && !unit.special ? Number(S().clinics[clinicKey(f.clinic.value)]?.discount || 0) : 0;
  const preview = $("#price-preview");
  if (unit) {
    const total = unit.price * units * (1 - discount / 100);
    preview.innerHTML = "<span>Tutar</span><small>" + fmtMoney(unit.price) + " × " + units + (discount ? " − %" + discount : "") + "</small><b>" + fmtMoney(total) + "</b>";
    preview.hidden = false;
  } else {
    preview.innerHTML = "";
    preview.hidden = true;
  }
}
/* İşlem geçmişi: kim, neyi, ne zaman değiştirdi (yalnızca laboratuvar görür) */
const auditTime = new Intl.DateTimeFormat("tr-TR", { day: "2-digit", month: "2-digit", year: "numeric", hour: "2-digit", minute: "2-digit", timeZone: "Europe/Istanbul" });
function renderJobAudit(job) {
  const box = $("#job-audit");
  if (!box) return;
  const wasOpen = box.open && box.dataset.job === String(job?.id);
  let rows = (job?.audit || []).map((a) => ({ at: a.at, who: a.by + (a.role === "clinic" ? " (klinik)" : ""), text: a.text }));
  // Eski kayıtlarda yalnızca aşama geçmişi vardır
  if (job && !rows.length) rows = (job.history || []).map((h) => ({ at: h.at, who: h.name || (h.by === "clinic" ? "Klinik" : "Laboratuvar"), text: "Aşama: " + (statuses[h.status] || h.status) }));
  box.hidden = !job || !rows.length;
  if (box.hidden) { box.innerHTML = ""; return; }
  box.dataset.job = String(job.id);
  box.innerHTML = "<summary><h3>İşlem geçmişi</h3><span>" + rows.length + " kayıt</span></summary>" +
    '<ol class="audit-list">' + rows.slice().reverse().map((r) => {
      const d = new Date(r.at);
      return "<li><time>" + (isNaN(d) ? "" : auditTime.format(d)) + "</time><b>" + escapeHtml(r.who || "—") + "</b><span>" + escapeHtml(r.text) + "</span></li>";
    }).join("") + "</ol>";
  box.open = wasOpen;
}
/* İş formundaki dosyalar: kayıtlı işte liste, yeni işte kaydedince yüklenecek seçim */
function renderJobFiles(jobId) {
  const box = $("#job-files");
  const job = jobId != null ? Platform.job(jobId) : null;
  renderJobAudit(job);
  if (job) { box.innerHTML = Files.panel(job, { title: '<span class="jf-num">4</span>Dosyalar' }); Files.hydrate(box); return; }
  box.innerHTML = '<div class="files-head"><h3><span class="jf-num">4</span>Dosyalar</h3>' + Files.picker('id="jf-new-files"') + '</div><p class="files-empty" id="jf-new-info">Tarama, fotoğraf veya PDF seçin; iş kaydedilince yüklenir.</p>';
}
function afterJobSaved(saved) {
  const input = $("#jf-new-files");
  const files = input ? [...input.files] : [];
  if (saved && files.length) Files.upload(saved.id, files, null);
}
function afterJobDeleted(id) {
  if (id in S().jobPrices) { delete S().jobPrices[id]; localStore.save(); }
}
function fillTemplate(job) {
  const tpl = S().settings.waTemplate || "Merhaba {hekim}, {hasta} hastanızın {tur} işi: {asama}.{teslim_satir} {lab}";
  return tpl.replaceAll("{hekim}", job.doctor || job.clinic || "").replaceAll("{klinik}", job.clinic || "").replaceAll("{hasta}", jobTitle(job)).replaceAll("{tur}", job.type || "")
    .replaceAll("{asama}", statuses[job.status] || "").replaceAll("{teslim}", job.due ? displayDate(job.due) : "-").replaceAll("{prova}", job.trial ? displayDate(job.trial) : "-")
    .replaceAll("{teslim_satir}", job.due && job.status !== "teslim" ? " Planlanan teslim: " + displayDate(job.due) + "." : "").replaceAll("{lab}", S().settings.labName || "");
}
function shareJobWhatsApp(job) {
  const phone = clinicPhone(job.clinic);
  const text = fillTemplate(job);
  window.open(phone ? waLink(phone, text) : "https://wa.me/?text=" + encodeURIComponent(text), "_blank", "noopener");
}
/** İş satırı / pano kartındaki hızlı "WhatsApp ile durum bildir" düğmesi */
const waButton = (job) => '<button type="button" class="wa-job" data-wa-job="' + job.id + '" title="Kliniğe WhatsApp ile durum bildir" aria-label="' + escapeHtml(jobTitle(job)) + ': kliniğe WhatsApp ile durum bildir">' + fxSvg("message") + "</button>";

/* ---------- Yazdırma ---------- */
function printHtml(html) {
  const root = $("#print-root");
  root.innerHTML = html;
  for (const dlg of document.querySelectorAll("dialog[open]")) dlg.close();
  document.body.classList.add("printing");
  const done = () => { document.body.classList.remove("printing"); root.innerHTML = ""; window.removeEventListener("afterprint", done); };
  window.addEventListener("afterprint", done);
  setTimeout(() => window.print(), 50);
}
/** Logoyu küçültüp ayarlara kaydeder (belgelerde kullanılır; sunucuda saklanır). */
function setLogo(file) {
  if (!/^image\//.test(file.type)) return notify("Lütfen bir resim dosyası seçin.");
  const url = URL.createObjectURL(file);
  const img = new Image();
  img.onload = () => {
    URL.revokeObjectURL(url);
    const scale = Math.min(1, 480 / (img.naturalWidth || 480), 200 / (img.naturalHeight || 200));
    const c = document.createElement("canvas");
    c.width = Math.max(1, Math.round((img.naturalWidth || 480) * scale));
    c.height = Math.max(1, Math.round((img.naturalHeight || 200) * scale));
    const g = c.getContext("2d");
    g.drawImage(img, 0, 0, c.width, c.height);
    let data = c.toDataURL("image/png");
    if (data.length > 90000) { g.globalCompositeOperation = "destination-over"; g.fillStyle = "#fff"; g.fillRect(0, 0, c.width, c.height); data = c.toDataURL("image/jpeg", 0.85); }
    S().settings.logo = data;
    if (localStore.save()) notify("Logo kaydedildi. Belgelerin üst kısmında görünecek.");
    renderFeature("ayarlar");
  };
  img.onerror = () => { URL.revokeObjectURL(url); notify("Resim okunamadı. PNG veya JPG deneyin."); };
  img.src = url;
}
function printHeader(title) {
  const s = S().settings;
  const logo = /^data:image\//.test(s.logo || "") ? '<img class="p-logo" src="' + s.logo + '" alt="">' : "";
  return '<header class="p-head"><div class="p-brand">' + logo + '<div><h1>' + escapeHtml(s.labName || labSession?.org?.name || "") + "</h1><p>" + escapeHtml([s.labAddress, s.labPhone, s.labTax].filter(Boolean).join(" · ")) +
    '</p></div></div><div class="p-title"><h2>' + title + "</h2><p>" + longDate.format(asDate(today)) + "</p></div></header>";
}
function printJob(job) {
  const teeth = parseTeeth(job.teeth);
  const chart = toothRows.map((row) => '<div class="p-teeth">' + row.map((t, i) => (i === 8 ? '<i class="p-mid"></i>' : "") + '<span class="' + (teeth.has(t) ? "on" : "") + '">' + t + "</span>").join("") + "</div>").join("");
  const amount = jobAmount(job);
  const rows = [["Klinik", job.clinic], ["Hekim", job.doctor], ["Hasta / İş", jobTitle(job)], ["İş türü", job.type], ["Diş / Bölge", job.teeth], ["Üye / Adet", job.units], ["Renk", job.shade], ["Ek malzeme", Platform.legacyMaterial(job)], ["İmplant", Platform.implantSummary(job.implant)],
    ["Giriş", displayDate(job.received)], ["Prova", job.trial ? displayDate(job.trial) : ""], ["Bitim teslim", job.due ? displayDate(job.due) : ""], ["Aşama", statuses[job.status]],
    ["Öncelik", isUrgent(job) ? "ACİL" : ""], ["RPT", job.remake ? "Evet" + (job.remakeOf ? " (önceki iş #" + job.remakeOf + ")" : "") + (job.remakeCause ? " · " + job.remakeCause : "") + (job.remakeReason ? " · " + job.remakeReason : "") : ""],
    ["Teknisyen", job.owner], ["Tutar", amount != null ? fmtMoney(amount) : ""]].filter(([, v]) => v !== "" && v != null);
  printHtml(printHeader("İş Emri No: " + job.id) + '<table class="p-table">' + rows.map(([k, v]) => "<tr><th>" + k + "</th><td>" + escapeHtml(v) + "</td></tr>").join("") + "</table>" +
    '<h3>Diş şeması</h3><div class="p-chart">' + chart + "</div>" +
    (job.doctorNotes ? "<h3>Hekim notları</h3><p class=\"p-notes\">" + escapeHtml(job.doctorNotes) + "</p>" : "") +
    (job.notes ? "<h3>Üretim notları</h3><p class=\"p-notes\">" + escapeHtml(job.notes) + "</p>" : "") +
    '<div class="p-sign"><div>Teslim eden</div><div>Teslim alan</div></div>');
}
/* ---------- Günlük teslim listesi (kurye) ---------- */
let deliveryDay = "";
const shiftDay = (d, n) => new Date(asDate(d).getTime() + n * 864e5).toISOString().slice(0, 10);
/** Klinik telefonu: klinik kartı, yoksa klinik hesabındaki telefon */
function clinicPhone(name) {
  const card = S().clinics[clinicKey(name)];
  if (card?.phone) return card.phone;
  const org = Platform.clinicsOf(labSession?.org?.id || "").find((o) => clinicKey(o.name) === clinicKey(name));
  return org?.phone || "";
}
/** Seçilen günün kurye listesi: teslime hazırlar, o gün provaya gidecekler ve uyarılar */
function deliveryGroups(day) {
  const groups = new Map();
  const add = (job, kind) => {
    const k = job.clinic || "Klinik belirtilmemiş";
    if (!groups.has(k)) groups.set(k, { clinic: k, items: [] });
    groups.get(k).items.push({ job, kind });
  };
  for (const job of jobs) {
    if (job.status === "teslim") continue;
    if (job.status === "hazir") add(job, "teslim");
    else if (job.trial === day) add(job, "prova");
    else if (job.due && job.due <= day) add(job, job.due < day ? "gecikti" : "yetismedi");
  }
  const order = { teslim: 0, prova: 1, yetismedi: 2, gecikti: 3 };
  return [...groups.values()].map((g) => ({ ...g, items: g.items.sort((a, b) => order[a.kind] - order[b.kind] || a.job.id - b.job.id) }))
    .sort((a, b) => a.clinic.localeCompare(b.clinic, "tr"));
}
const deliveryKind = {
  teslim: ["Teslime hazır", "dk-ready"],
  prova: ["Provaya gidecek", "dk-trial"],
  yetismedi: ["Bugün teslim · henüz hazır değil", "dk-warn"],
  gecikti: ["Gecikti · henüz hazır değil", "dk-late"]
};
function renderDelivery() {
  if (!deliveryDay) deliveryDay = today;
  const groups = deliveryGroups(deliveryDay);
  const count = (k) => groups.reduce((n, g) => n + g.items.filter((i) => i.kind === k).length, 0);
  const isToday = deliveryDay === today;
  const head = '<section class="panel feature-card delivery-head"><div class="delivery-bar">' +
    '<div class="delivery-day"><button type="button" class="secondary icon-only" data-dday="-1" aria-label="Önceki gün">‹</button>' +
    '<label class="sr-only" for="delivery-date">Gün</label><input type="date" id="delivery-date" value="' + deliveryDay + '">' +
    '<button type="button" class="secondary icon-only" data-dday="1" aria-label="Sonraki gün">›</button>' +
    (isToday ? "" : '<button type="button" class="text-button" data-dday="0">Bugün</button>') + "</div>" +
    '<div class="side-actions"><button type="button" class="secondary" id="delivery-print"' + (groups.length ? "" : " disabled") + ">" + fxSvg("printer") + "Kurye listesini yazdır</button></div></div>" +
    '<div class="mini-stats delivery-stats"><div><small>Teslime hazır</small><b>' + count("teslim") + '</b></div><div><small>Provaya gidecek</small><b>' + count("prova") + "</b></div>" +
    '<div class="' + (count("yetismedi") + count("gecikti") ? "dk-alert" : "") + '"><small>Yetişmeyen</small><b>' + (count("yetismedi") + count("gecikti")) + "</b></div><div><small>Klinik</small><b>" + groups.length + "</b></div></div></section>";
  if (!groups.length) return head + '<section class="panel feature-card"><p class="small-empty pad">' + escapeHtml(longDate.format(asDate(deliveryDay))) + " için teslim veya prova yok.</p></section>";
  return head + '<div class="delivery-groups">' + groups.map((g) => {
    const phone = clinicPhone(g.clinic);
    const ready = g.items.filter((i) => i.kind === "teslim");
    const waText = "Merhaba " + g.clinic + ", bugün " + [ready.length ? ready.length + " iş teslim" : "", g.items.some((i) => i.kind === "prova") ? g.items.filter((i) => i.kind === "prova").length + " prova" : ""].filter(Boolean).join(" ve ") +
      " için kuryemiz yola çıkıyor: " + g.items.filter((i) => i.kind === "teslim" || i.kind === "prova").map((i) => jobTitle(i.job)).join(", ") + ". " + (S().settings.labName || "");
    return '<section class="panel feature-card delivery-group"><div class="panel-head"><div><h2>' + escapeHtml(g.clinic) + "</h2><p>" +
      escapeHtml([S().clinics[clinicKey(g.clinic)]?.address, phone].filter(Boolean).join(" · ") || "Adres / telefon için klinik kartını doldurun.") + "</p></div>" +
      (phone && (ready.length || g.items.some((i) => i.kind === "prova")) ? '<a class="secondary" target="_blank" rel="noopener" href="' + waLink(phone, waText) + '">' + fxSvg("message") + "Kurye yolda</a>" : "") + "</div>" +
      '<ul class="delivery-list">' + g.items.map(({ job, kind }) => '<li class="' + deliveryKind[kind][1] + '">' +
        (kind === "teslim" ? '<input type="checkbox" class="dl-check" data-dl-job="' + job.id + '" checked aria-label="#' + job.id + ' teslim edilecek">' : '<span class="dl-dot" aria-hidden="true"></span>') +
        '<button type="button" class="dl-main" data-dl-open="' + job.id + '"><b>#' + job.id + " · " + escapeHtml(jobTitle(job)) + (isRpt(job) ? ' <span class="tag-remake">RPT</span>' : "") + (isUrgent(job) ? ' <span class="tag-urgent">Acil</span>' : "") + "</b><small>" +
        escapeHtml([job.type, job.units ? job.units + " üye" : "", job.doctor, kind === "prova" ? "Prova" : job.due ? "Teslim " + displayDate(job.due) : ""].filter(Boolean).join(" · ")) + "</small></button>" +
        '<span class="dl-kind">' + deliveryKind[kind][0] + "</span></li>").join("") + "</ul>" +
      (ready.length ? '<div class="side-actions pad-x dl-actions"><button type="button" class="primary" data-dl-deliver="' + escapeHtml(g.clinic) + '">' + svg("check") + "Seçilenleri teslim et</button></div>" : "") + "</section>";
  }).join("") + "</div>";
}
function printDeliveryList() {
  const groups = deliveryGroups(deliveryDay || today).map((g) => ({ ...g, items: g.items.filter((i) => i.kind === "teslim" || i.kind === "prova") })).filter((g) => g.items.length);
  if (!groups.length) return notify("Bu gün kuryeye verilecek iş yok.");
  printHtml(printHeader("Kurye Teslim Listesi · " + displayDate(deliveryDay || today)) + groups.map((g, n) => {
    const phone = clinicPhone(g.clinic);
    return '<section class="p-courier"><h3>' + (n + 1) + ". " + escapeHtml(g.clinic) + "</h3><p>" + escapeHtml([S().clinics[clinicKey(g.clinic)]?.address, phone].filter(Boolean).join(" · ")) + "</p>" +
      '<table class="p-table p-list"><thead><tr><th>✓</th><th>İş no</th><th>Hasta / iş</th><th>Hekim</th><th>İş türü</th><th>Gidiş</th></tr></thead><tbody>' +
      g.items.map(({ job, kind }) => "<tr><td>☐</td><td>#" + job.id + "</td><td>" + escapeHtml(jobTitle(job)) + "</td><td>" + escapeHtml(job.doctor || "") + "</td><td>" + escapeHtml(job.type || "") + (job.units ? " · " + job.units + " üye" : "") +
        "</td><td>" + (kind === "prova" ? "Prova" : "Teslim") + (isRpt(job) ? " (RPT)" : "") + "</td></tr>").join("") +
      '</tbody></table><div class="p-sign p-sign-sm"><div>Teslim alan (ad, imza, saat)</div></div></section>';
  }).join(""));
}
async function deliverSelected(clinic, btn) {
  const ids = [...document.querySelectorAll(".dl-check:checked")].map((el) => Number(el.dataset.dlJob))
    .filter((id) => (jobs.find((j) => j.id === id)?.clinic || "Klinik belirtilmemiş") === clinic);
  if (!ids.length) return notify("Teslim edilecek işi seçin.");
  if (!confirm(clinic + ": " + ids.length + " iş teslim edildi olarak işaretlensin mi?")) return;
  if (bulkRunning) return;
  bulkRunning = true;
  btn.disabled = true;
  const done = [];
  try {
    for (const id of ids) { const job = jobs.find((j) => j.id === id); if (job && job.status === "hazir") { const saved = await quickUpdateJob(job, { status: "teslim" }); if (saved) done.push(saved); } }
  } finally { bulkRunning = false; btn.disabled = false; }
  notify(done.length + " iş teslim edildi.");
  render();
  if (done.length && confirm("Teslim irsaliyesi yazdırılsın mı?")) printDelivery(done);
}

/* ---------- Toplu teslim ve teslim irsaliyesi ---------- */
let bulkRunning = false;
function openBulkDeliver() {
  const ready = jobs.filter((job) => job.status === "hazir").sort((a, b) => (a.clinic || "").localeCompare(b.clinic || "", "tr") || a.id - b.id);
  if (!ready.length) return notify("Teslime hazır iş yok. Daha yolda.");
  const groups = new Map();
  for (const job of ready) { const k = job.clinic || "Klinik belirtilmemiş"; if (!groups.has(k)) groups.set(k, []); groups.get(k).push(job); }
  const body = [...groups].map(([clinic, list]) => '<fieldset class="bulk-group"><legend>' + escapeHtml(clinic) + "</legend>" +
    list.map((job) => '<label class="bulk-item"><input type="checkbox" name="job" value="' + job.id + '" checked><span><b>#' + job.id + " · " + escapeHtml(jobTitle(job)) + "</b><small>" +
      escapeHtml([job.type, job.units ? job.units + " üye" : "", job.doctor].filter(Boolean).join(" · ")) + "</small></span></label>").join("") + "</fieldset>").join("") +
    '<label class="bulk-item bulk-print"><input type="checkbox" name="print" checked><span><b>Teslim irsaliyesi yazdır</b><small>Her klinik için ayrı sayfa</small></span></label>';
  openSideDialog("Toplu teslim", body, (f) => {
    const ids = [...document.querySelectorAll('#side-body input[name="job"]:checked')].map((el) => Number(el.value));
    if (!ids.length) return "En az bir iş seçin.";
    const print = document.querySelector('#side-body input[name="print"]').checked;
    if (bulkRunning) return "pending";
    bulkRunning = true;
    const dlg = $("#side-dialog");
    for (const b of dlg.querySelectorAll("button[type=submit], .primary")) b.disabled = true;
    (async () => {
      const done = [];
      try {
        for (const id of ids) { const job = jobs.find((j) => j.id === id); if (job) { const saved = await quickUpdateJob(job, { status: "teslim" }); if (saved) done.push(saved); } mutationPending = true; }
      } finally { mutationPending = false; bulkRunning = false; for (const b of dlg.querySelectorAll("button")) b.disabled = false; }
      if (dlg.open && dlg.dataset.title === "Toplu teslim") dlg.close();
      notify(done.length + " iş teslim edildi.");
      render();
      if (print && done.length) printDelivery(done);
    })();
    return "pending";
  }, null, "Teslim et");
}
function printDelivery(list) {
  const money = canFinance();
  const groups = new Map();
  for (const job of list) { const k = job.clinic || "Klinik belirtilmemiş"; if (!groups.has(k)) groups.set(k, []); groups.get(k).push(job); }
  const pages = [...groups].map(([clinic, items]) => {
    const total = items.reduce((sum, job) => sum + normalAmount(job), 0);
    const rptTotal = items.reduce((sum, job) => sum + rptAmount(job), 0);
    const rptCount = items.filter(isRpt).length;
    return '<section class="p-page">' + printHeader("Teslim İrsaliyesi") + '<p class="p-to"><b>Teslim edilen:</b> ' + escapeHtml(clinic) + "</p>" +
      '<table class="p-table p-list"><thead><tr><th>İş no</th><th>Hasta / iş</th><th>Hekim</th><th>İş türü</th><th>Üye</th>' + (money ? "<th>Tutar</th>" : "") + "</tr></thead><tbody>" +
      items.map((job) => { const a = jobAmount(job); return "<tr" + (isRpt(job) ? ' class="p-rpt"' : "") + "><td>#" + job.id + "</td><td>" + escapeHtml(jobTitle(job)) + "</td><td>" + escapeHtml(job.doctor || "") + "</td><td>" + escapeHtml(job.type || "") + (job.implant ? '<br><small>' + escapeHtml(Platform.implantSummary(job.implant)) + "</small>" : "") + (job.remake ? " (RPT)" : "") +
        "</td><td>" + escapeHtml(job.units || "") + "</td>" + (money ? "<td>" + (a != null ? fmtMoney(a) : "") + "</td>" : "") + "</tr>"; }).join("") +
      "</tbody>" + (money ? '<tfoot><tr><th colspan="5">İş ücreti (' + (items.length - rptCount) + " iş)</th><th>" + fmtMoney(total) + "</th></tr>" +
      (rptCount ? '<tr class="p-rpt"><th colspan="5">RPT iş ücreti (' + rptCount + " iş)</th><th>" + fmtMoney(rptTotal) + "</th></tr>" : "") + "</tfoot>" : "") + "</table>" +
      '<div class="p-sign"><div>Teslim eden</div><div>Teslim alan</div></div></section>';
  }).join("");
  printHtml(pages);
}
function printStatement(key) {
  if (!canFinance()) return;
  const clinic = clinicList().find((entry) => entry.key === key);
  if (!clinic) return;
  const book = ledger(key);
  printHtml(printHeader("Cari Hesap Ekstresi") + '<p class="p-to"><b>' + escapeHtml(clinic.name) + "</b>" + (S().clinics[key]?.address ? "<br>" + escapeHtml(S().clinics[key].address) : "") + "</p>" +
    '<table class="p-table p-ledger"><thead><tr><th>Tarih</th><th>Açıklama</th><th class="num">Borç</th><th class="num">Alacak</th><th class="num">Bakiye</th></tr></thead><tbody>' +
    book.entries.map((e) => "<tr" + (e.rpt ? ' class="p-rpt"' : "") + "><td>" + displayDate(e.date) + "</td><td>" + escapeHtml(e.desc) + '</td><td class="num">' + (e.kind === "job" ? (e.debit == null ? "Fiyatsız" : fmtMoney(e.debit)) : "") +
      '</td><td class="num">' + (e.credit ? fmtMoney(e.credit) : "") + '</td><td class="num">' + fmtMoney(e.balance) + "</td></tr>").join("") +
    '</tbody><tfoot><tr><th colspan="2">İş ücreti</th><th class="num">' + fmtMoney(book.debit) + '</th><th class="num">' + fmtMoney(book.credit) + '</th><th class="num"></th></tr>' +
    (book.rptDebit || book.rptCredit ? '<tr class="p-rpt"><th colspan="2">RPT iş ücreti</th><th class="num">' + fmtMoney(book.rptDebit) + '</th><th class="num">' + fmtMoney(book.rptCredit) + '</th><th class="num"></th></tr>' : "") +
    '<tr><th colspan="4">Bakiye</th><th class="num">' + fmtMoney(book.balance) + "</th></tr></tfoot></table>");
}

/* ---------- Pano eki: genel bakışa trend ---------- */
function renderDashExtra() {
  const box = $("#dash-extra");
  if (!box) return;
  const weeks = [];
  const now = asDate(today);
  const monday = new Date(now); monday.setUTCDate(now.getUTCDate() - ((now.getUTCDay() + 6) % 7));
  for (let i = 7; i >= 0; i--) {
    const start = new Date(monday); start.setUTCDate(monday.getUTCDate() - i * 7);
    const end = new Date(start); end.setUTCDate(start.getUTCDate() + 6);
    const a = start.toISOString().slice(0, 10); const b = end.toISOString().slice(0, 10);
    weeks.push({ label: start.getUTCDate() + " " + shortMonth.format(start), in: jobs.filter((j) => j.received >= a && j.received <= b).length, out: jobs.filter((j) => j.status === "teslim" && deliveredDate(j) >= a && deliveredDate(j) <= b).length });
  }
  const max = Math.max(1, ...weeks.flatMap((w) => [w.in, w.out]));
  const loadByClinic = groupBy(jobs.filter(openStatus), (j) => j.clinic).sort((a, b) => b.count - a.count).slice(0, 5);
  const late = jobs.filter((j) => Platform.isLate(j, today)).length;
  const month = today.slice(0, 7);
  const monthRevenue = jobs.filter((j) => j.status === "teslim" && deliveredDate(j).startsWith(month)).reduce((s, j) => s + normalAmount(j), 0);
  box.innerHTML = '<section class="panel feature-card"><div class="panel-head"><div><h2>Haftalık akış</h2><p>Son 8 hafta gelen ve teslim edilen iş</p></div>' + (canFinance() ? '<a class="text-button" href="#raporlar">Raporlar ' + svg("chevron") + "</a>" : "") + "</div>" +
    '<div class="pad"><div class="trend compact" role="img" aria-label="Son 8 hafta iş akışı">' + weeks.map((w) => '<div class="trend-col" title="' + w.label + " haftası: " + w.in + " gelen, " + w.out + ' teslim"><div class="trend-bars"><span class="t-in" style="height:' + (w.in / max * 100).toFixed(1) + '%"><i>' + (w.in || "") + '</i></span><span class="t-out" style="height:' + (w.out / max * 100).toFixed(1) + '%"><i>' + (w.out || "") + "</i></span></div><small>" + w.label + "</small></div>").join("") +
    '</div><ul class="calendar-legend legend-inline"><li class="lg-in">Gelen</li><li class="lg-out">Teslim</li></ul></div></section>' +
    '<section class="panel feature-card"><div class="panel-head"><div><h2>Klinik yükü</h2><p>En çok aktif işi olan klinikler</p></div>' + (canFinance() ? '<a class="text-button" href="#hekimler">Tümü ' + svg("chevron") + "</a>" : "") + "</div>" +
    '<div class="pad">' + bars(loadByClinic, "count", (r) => r.count + " iş") + '<div class="dash-foot"><span>Geciken iş: <b class="' + (late ? "text-debt" : "text-ok") + '">' + late + "</b></span>" + (canFinance() ? "<span>Bu ay ciro: <b>" + fmtMoney(monthRevenue) + "</b></span>" : "") + "</div></div></section>";
}

/* ---------- Klinik hesapları (laboratuvarın açtığı girişler) ---------- */
function renderAccounts() {
  if (!labSession) return '<section class="panel feature-card"><div class="pad"><p class="small-empty">Yükleniyor…</p></div></section>';
  syncAdminNav();
  if (!isAdmin()) return '<section class="panel feature-card"><p class="small-empty pad">Hesap açma, şifre ve hesap yönetimi yalnızca yönetici hesabındadır.</p></section>';
  const users = Platform.users().filter((u) => u.role === "lab");
  const row = (u) => {
    return '<tr class="job-row' + (u.active === false ? " is-off" : "") + '"><td><span class="cell-main">' + escapeHtml(u.name) + "</span>" +
      '<span class="cell-sub">' + escapeHtml(u.admin ? "Yönetici" : u.finance ? "Admin (fiyat ve cari)" : "Personel") + "</span></td>" +
      '<td><span class="cell-main mono">' + escapeHtml(u.email) + "</span>" + (u.phone ? '<span class="cell-sub">' + escapeHtml(u.phone) + "</span>" : "") + "</td>" +
      "<td>" + (u.active === false ? '<span class="badge status-gecici_duzeltme">Kapalı</span>' : '<span class="badge status-hekim_onay">Açık</span>') + "</td>" +
      '<td class="row-actions">' + (u.id === labSession.user.id ? '<span class="cell-sub">Siz</span>' :
        (u.role === "lab" && !u.admin ? '<button type="button" class="secondary small-btn' + (u.finance ? " is-on" : "") + '" data-acc-finance="' + u.id + '" title="Admin: fiyat listesi, cari ve tahsilatları görür; yedekleme ve hesap yönetimini görmez">' + (u.finance ? "Admin’i kaldır" : "Admin yap") + "</button>" : "") +
        '<button type="button" class="secondary small-btn" data-acc-pass="' + u.id + '">Şifre</button><button type="button" class="secondary small-btn" data-acc-toggle="' + u.id + '">' + (u.active === false ? "Aç" : "Kapat") + "</button>" +
        '<button type="button" class="icon-button ghost" data-acc-delete="' + u.id + '" aria-label="' + escapeHtml(u.email) + ' hesabını sil">' + fxSvg("trash") + "</button>") + "</td></tr>";
  };
  return '<section class="panel feature-card"><div class="panel-head"><div><h2>' + accountsLabel() + "</h2></div>" +
    '<div class="panel-actions"><button class="primary" type="button" data-acc-new="lab">' + svg("plus") + "Laboratuvar personeli</button></div></div>" +
    '<div class="table-scroll"><table class="data-table"><thead><tr><th>Personel</th><th>E-posta</th><th>Durum</th><th><span class="sr-only">İşlemler</span></th></tr></thead><tbody>' +
    users.map(row).join("") + "</tbody></table></div>" +
    '<div class="table-footer"><span>' + users.length + " laboratuvar hesabı</span></div></section>" +
    sessionsSection();
}
/* ---------- Açık oturumlar (yalnızca yönetici) ---------- */
function sessionsSection() {
  setTimeout(loadSessions, 0);
  return '<section class="panel feature-card sessions-panel"><div class="panel-head"><div><h2>Açık oturumlar</h2><p>Hangi hesabın hangi cihazda açık olduğunu görün. Kaybolan veya başkasına geçen bir cihazdaki oturumu buradan kapatın; o cihaz yeniden şifre ister ve bildirim almaz.</p></div>' +
    '<div class="panel-actions"><button type="button" class="secondary" id="sessions-refresh">' + fxSvg("refresh") + "Yenile</button></div></div>" +
    '<div id="session-list" class="session-list"><p class="small-empty pad">Yükleniyor…</p></div></section>';
}
const ago = (iso) => {
  if (!iso) return "bilinmiyor";
  const m = Math.round((Date.now() - new Date(iso)) / 60000);
  if (m < 10) return "şu an aktif";
  if (m < 60) return m + " dk önce";
  if (m < 1440) return Math.round(m / 60) + " sa önce";
  const d = Math.round(m / 1440);
  return d < 30 ? d + " gün önce" : displayDate(iso.slice(0, 10));
};
async function loadSessions() {
  const box = $("#session-list");
  if (!box || !isAdmin()) return;
  let list;
  try { list = await Platform.sessions(); } catch (error) { if ($("#session-list")) $("#session-list").innerHTML = '<p class="small-empty pad">' + escapeHtml(error.message) + "</p>"; return; }
  if (!$("#session-list")) return;
  const byUser = new Map();
  for (const s of list) { if (!byUser.has(s.userId)) byUser.set(s.userId, []); byUser.get(s.userId).push(s); }
  $("#session-list").innerHTML = list.length ? [...byUser.values()].map((items) => {
    const u = items[0];
    const who = u.role === "clinic" ? u.orgName || u.name : u.name || u.email;
    const others = items.filter((s) => !s.current).length;
    return '<div class="sess-user"><div class="sess-head"><span><b>' + escapeHtml(who) + '</b><small>' + escapeHtml(u.email) + " · " + (u.role === "clinic" ? "Klinik" : u.admin ? "Yönetici" : "Laboratuvar") + " · " + items.length + " cihaz</small></span>" +
      (others > 1 || (others && items.length > 1) ? '<button type="button" class="secondary small-btn" data-sess-user="' + u.userId + '">' + (items.some((s) => s.current) ? "Diğer cihazları kapat" : "Hepsini kapat") + "</button>" : "") + "</div>" +
      '<ul class="sess-rows">' + items.map((s) => '<li class="sess-row' + (s.current ? " is-current" : "") + '"><span class="sess-dev">' + fxSvg(/iPhone|Android telefon/.test(s.device) ? "mobile" : "monitor") +
        "<span><b>" + escapeHtml(s.device || "Önceki oturum") + "</b><small>" + escapeHtml(s.lastSeen ? [s.place, "son görülme: " + ago(s.lastSeen), s.createdAt ? "giriş: " + displayDate(s.createdAt.slice(0, 10)) : ""].filter(Boolean).join(" · ") : "Bu güncellemeden önce açılmış; cihaz bilgisi bir sonraki kullanımda görünür") + "</small></span></span>" +
        (s.current ? '<span class="badge status-hazir">Bu cihaz</span>' : '<button type="button" class="secondary small-btn warn" data-sess-end="' + s.id + '">Oturumu kapat</button>') + "</li>").join("") + "</ul></div>";
  }).join("") : '<p class="small-empty pad">Açık oturum yok.</p>';
}
const genPassword = () => { const c = "abcdefghjkmnpqrstuvwxyz23456789"; let s = ""; const r = crypto.getRandomValues(new Uint32Array(10)); for (const n of r) s += c[n % c.length]; return s; };
function openAccountDialog(role, orgName = "") {
  const clinic = role === "clinic";
  if (clinic && (!canOpenClinicLogin() || !orgName)) return;
  openSideDialog(clinic ? orgName + " · giriş ekle" : "Laboratuvar personeli ekle",
    '<div class="form-grid">' + (clinic ? "" : '<label>Ad soyad<input name="name" maxlength="80" required></label>') +
    '<label>E-posta (giriş adı)<input name="email" type="email" autocapitalize="none" spellcheck="false" required maxlength="100" autocomplete="off"></label>' +
    '<label>Telefon<input name="phone" type="tel" maxlength="20"></label>' +
    '<label>Şifre<input name="password" autocapitalize="none" spellcheck="false" required minlength="6" value="' + genPassword() + '" autocomplete="off"></label></div>' +
    '<p class="field-hint" style="margin-top:10px">E-posta ve şifreyi ' + (clinic ? "kliniğe" : "personele") + " siz iletin.</p>",
    (form) => {
      const base = { email: form.email.value, phone: form.phone.value, password: form.password.value };
      if (clinic) { createClinicLogin({ ...base, orgName, doctors: [] }); return "pending"; }
      const data = { ...base, role: "lab", orgName: "", name: form.name.value, doctors: [] };
      Platform.createAccount(labSession.user, data).then(() => {
        $("#side-dialog").close();
        render();
        showCredentials(data.email, data.password, data.name);
      }).catch((error) => { $("#side-error").textContent = error.message; $("#side-error").hidden = false; });
      return "pending";
    });
}
function showCredentials(email, password, name) {
  const link = new URL("./giris.html", location.href).href;
  const text = "İş Nerde giriş bilgileriniz\nAdres: " + link + "\nE-posta: " + email + "\nŞifre: " + password;
  openSideDialog("Hesap hazır", '<p>' + escapeHtml(name) + ' için hesap oluşturuldu. Bilgileri iletin:</p><pre class="cred-box">' + escapeHtml(text) + "</pre>" +
    '<div class="side-actions"><button type="button" class="secondary" id="cred-copy">Kopyala</button><a class="secondary" target="_blank" rel="noopener" href="https://wa.me/?text=' + encodeURIComponent(text) + '">WhatsApp ile gönder</a></div>',
    () => true);
  $("#cred-copy").addEventListener("click", () => navigator.clipboard?.writeText(text).then(() => notify("Kopyalandı.")).catch(() => notify("Kopyalanamadı; metni seçip kopyalayın.")));
}
async function importLegacy(list) {
  try {
    const added = await Platform.importJobs(labSession.user, list);
    notify(added ? added + " iş içe aktarıldı." : "Yeni iş bulunamadı (hepsi zaten aktarılmış).");
    refresh(true);
  } catch (error) { notify(error.message); }
}

/* ---------- Kurulum ---------- */
function initFeatures() {
  for (const node of document.querySelectorAll("[data-fx]")) node.innerHTML = fxSvg(node.dataset.fx);
  if (DEMO) initLabPlatform();
  document.addEventListener("click", async (event) => {
    const el = event.target.closest("button");
    if (!el || !labSession) return;
    if (el.dataset.accNew) openAccountDialog(el.dataset.accNew);
    if (el.dataset.clinicLogin) openAccountDialog("clinic", el.dataset.clinicLogin);
    if (el.id === "sessions-refresh") loadSessions();
    if (el.dataset.sessEnd && isAdmin()) {
      if (!confirm("Bu cihazdaki oturum kapatılsın mı? Cihaz yeniden giriş yapmadan İş Nerde’yi açamaz ve bildirim almaz.")) return;
      el.disabled = true;
      try { await Platform.endSession(el.dataset.sessEnd); notify("Oturum kapatıldı."); loadSessions(); } catch (error) { notify(error.message); el.disabled = false; }
    }
    if (el.dataset.sessUser && isAdmin()) {
      const mine = el.dataset.sessUser === labSession.user.id;
      if (!confirm(mine ? "Bu cihaz dışındaki tüm oturumlarınız kapatılsın mı?" : "Bu hesabın tüm cihazlardaki oturumları kapatılsın mı?")) return;
      el.disabled = true;
      try { await Platform.endUserSessions(el.dataset.sessUser); notify("Oturumlar kapatıldı."); loadSessions(); } catch (error) { notify(error.message); el.disabled = false; }
    }
    if (el.dataset.accPass) {
      const user = Platform.users().find((u) => u.id === el.dataset.accPass);
      const pass = prompt(user.email + " için yeni şifre (en az 6 karakter):", genPassword());
      if (pass == null) return;
      try { await Platform.setPassword(labSession.user, user.id, pass); showCredentials(user.email, pass, user.name); } catch (error) { notify(error.message); }
    }
    if (el.dataset.accFinance) {
      const user = Platform.users().find((u) => u.id === el.dataset.accFinance);
      const on = !user.finance;
      if (!confirm(user.email + (on ? " Admin yapılsın mı? Fiyat listesi, cari ve tahsilatları görebilecek; yedekleme ve hesap yönetimini göremeyecek." : " hesabından Admin yetkisi kaldırılsın mı? Fiyat, cari ve tahsilatları artık göremeyecek."))) return;
      el.disabled = true;
      try { await Platform.setFinance(user.id, on); notify(user.email + (on ? " artık Admin." : " artık Admin değil.")); render(); } catch (error) { notify(error.message); el.disabled = false; }
    }
    if (el.dataset.accToggle) {
      const user = Platform.users().find((u) => u.id === el.dataset.accToggle);
      try { await Platform.setActive(labSession.user, user.id, user.active === false); notify(user.email + (user.active === false ? " açıldı." : " kapatıldı; artık giriş yapamaz.")); render(); reopenClinicCard(); } catch (error) { notify(error.message); }
    }
    if (el.dataset.accDelete) {
      const user = Platform.users().find((u) => u.id === el.dataset.accDelete);
      if (!confirm(user.email + " hesabı silinsin mi? Kliniğin iş kayıtları silinmez.")) return;
      try { await Platform.deleteAccount(labSession.user, user.id); notify("Hesap silindi."); render(); reopenClinicCard(); } catch (error) { notify(error.message); }
    }
    if (el.id === "legacy-fetch" && labSession?.org?.legacyImport) {
      try {
        const res = await fetch($('meta[name="protez-api-origin"]').content + "/api/backup", { credentials: "omit", cache: "no-store" });
        const data = await res.json();
        importLegacy(data.jobs);
      } catch { notify("Eski sunucuya bu adresten ulaşılamıyor. Yedek dosyasıyla deneyin."); }
    }
  });
  document.addEventListener("change", (event) => {
    if (event.target.id !== "legacy-file" || !event.target.files[0]) return;
    const reader = new FileReader();
    reader.onload = () => { try { const data = JSON.parse(reader.result); importLegacy(Array.isArray(data) ? data : data.jobs); } catch { notify("Dosya okunamadı."); } };
    reader.readAsText(event.target.files[0]);
  });
  const jobForm = $("#job-form");
  for (const name of ["clinic", "units", "customType"]) jobForm.elements[name].addEventListener("input", updatePricePreview);
  jobForm.elements.type.addEventListener("change", updatePricePreview);
  jobForm.elements.clinic.addEventListener("input", () => syncDoctorDatalist(jobForm.elements.clinic.value));
  jobForm.elements.teeth.addEventListener("change", () => { selectedTeeth.clear(); for (const t of parseTeeth(jobForm.elements.teeth.value)) selectedTeeth.add(t); if (!$("#tooth-chart").hidden) renderToothChart(); });
  $("#tooth-toggle").addEventListener("click", (event) => {
    const chart = $("#tooth-chart");
    chart.hidden = !chart.hidden;
    event.currentTarget.setAttribute("aria-expanded", String(!chart.hidden));
    if (!chart.hidden) renderToothChart();
  });
  $("#tooth-chart").addEventListener("click", (event) => {
    const tooth = event.target.closest("[data-tooth]");
    if (tooth) toggleTooth(Number(tooth.dataset.tooth));
    if (event.target.closest("[data-tooth-clear]")) { selectedTeeth.clear(); jobForm.elements.teeth.value = ""; renderToothChart(); }
  });
  $("#job-print").addEventListener("click", () => { const job = jobs.find((j) => j.id === editId); if (job) printJob(job); });
  $("#job-whatsapp").addEventListener("click", () => { const job = jobs.find((j) => j.id === editId); if (job) shareJobWhatsApp(job); });

  const side = $("#side-dialog");
  $("#side-form").addEventListener("submit", (event) => {
    event.preventDefault();
    const result = sideSubmit ? sideSubmit(event.currentTarget.elements) : true;
    if (result === "pending") return;
    if (result === true) { side.close(); render(); } else { $("#side-error").textContent = result; $("#side-error").hidden = false; }
  });
  $("#side-delete").addEventListener("click", () => {
    if (!sideDelete || !confirm("Bu kaydı silmek istediğinize emin misiniz?")) return;
    sideDelete(); side.close(); render();
  });
  side.addEventListener("click", (event) => { if (event.target.closest("[data-side-close]")) side.close(); });

  document.addEventListener("click", (event) => {
    const el = event.target.closest("button, a");
    if (!el) return;
    if (el.matches("[data-close-link]")) $("#job-dialog").close();
    if (el.matches("[data-advance]")) { event.stopPropagation(); advanceJob(Number(el.dataset.advance)); }
    if (el.matches("[data-wa-job]")) { event.stopPropagation(); const job = jobs.find((j) => j.id === Number(el.dataset.waJob)); if (job) shareJobWhatsApp(job); }
    if (el.matches("[data-bulk-deliver]")) openBulkDeliver();
    if (el.matches("[data-dday]")) { const n = Number(el.dataset.dday); deliveryDay = n ? shiftDay(deliveryDay || today, n) : today; renderFeature("teslimat"); }
    if (el.id === "delivery-print") printDeliveryList();
    if (el.matches("[data-dl-deliver]")) deliverSelected(el.dataset.dlDeliver, el);
    if (el.matches("[data-dl-open]")) openJob(Number(el.dataset.dlOpen), el);
    if (el.matches("[data-clinic]") && canFinance()) openClinicDialog(el.dataset.clinic);
    if (el.matches("[data-clinic-new]") && canFinance()) openClinicDialog(null);
    if (el.matches("[data-pay-for]")) openPaymentDialog(el.dataset.payFor);
    if (el.matches("[data-print-statement]")) printStatement(el.dataset.printStatement);
    if (el.matches("[data-pay-delete]") && confirm("Bu tahsilat kaydı silinsin mi?")) {
      S().payments = S().payments.filter((p) => p.id !== el.dataset.payDelete);
      localStore.save(); notify("Tahsilat silindi."); render();
    }
    if (el.id === "local-export") exportLocal();
    if (el.id === "backup-jobs" && isAdmin()) downloadBackup(el);
    if (el.id === "csv-export" && isAdmin()) {
      const scope = $("#csv-scope")?.value || "all";
      const list = jobs.filter((j) => scope === "all" || (scope === "done" ? j.status === "teslim" : j.status !== "teslim")).sort((a, b) => b.id - a.id);
      if (!list.length) notify("Bu seçimde iş yok."); else exportCsv(list);
    }
    if (el.id === "print-report") { const panel = $("#feature-panel").innerHTML; printHtml(printHeader("Rapor · " + periodRange(reportPeriod)[2]) + '<div class="p-report">' + panel + "</div>"); }
  });
  const panel = $("#feature-panel");
  panel.addEventListener("input", (event) => {
    if (event.target.id === "board-search") { boardQuery = event.target.value; const pos = event.target.selectionStart; panel.innerHTML = renderBoard(); bindBoard(); const input = $("#board-search"); input.focus(); input.setSelectionRange(pos, pos); }
    if (event.target.id === "price-search") filterPrices(event.target.value);
    if (event.target.id === "clinic-search") { clinicQuery = event.target.value; const pos = event.target.selectionStart; panel.innerHTML = renderClinics(); const input = $("#clinic-search"); input.focus(); input.setSelectionRange(pos, pos); }
  });
  panel.addEventListener("change", (event) => {
    const t = event.target;
    if (t.matches("[data-price], [data-special]")) savePriceInput(t);
    if (t.id === "price-clinic") { priceClinic = t.value; t.blur(); renderFeature("fiyatlar"); }
    if (t.id === "report-period") { reportPeriod = t.value; t.blur(); renderFeature("raporlar"); }
    if (t.id === "local-import" && t.files[0]) importLocal(t.files[0]);
    if (t.id === "logo-file" && t.files[0] && canFinance()) setLogo(t.files[0]);
    if (t.id === "delivery-date" && /^\d{4}-\d{2}-\d{2}$/.test(t.value)) { deliveryDay = t.value; t.blur(); renderFeature("teslimat"); }
  });
  panel.addEventListener("submit", (event) => {
    if (event.target.id !== "settings-form") return;
    event.preventDefault();
    if (!canFinance()) return;
    const f = event.target.elements;
    for (const name of ["labName", "labPhone", "labAddress", "labTax", "waTemplate"]) S().settings[name] = f[name].value.trim();
    { const n = parseInt(f.dailyCapacity.value, 10); S().settings.dailyCapacity = Number.isInteger(n) && n > 0 ? Math.min(n, 999) : 0; }
    if (!S().settings.labName) S().settings.labName = labSession?.org?.name || "";
    if (localStore.save()) notify("Ayarlar kaydedildi.");
    document.activeElement?.blur();
  });
}

/* ---------- İş dosyaları (laboratuvar) ---------- */
Files.bind({
  notify: (msg) => notify(msg),
  afterChange: (id) => {
    // Listedeki kaydı da güncelle (sürüm ve dosya sayısı); aksi halde sonraki açılışta yanlış "güncellendi" uyarısı çıkar
    const latest = Platform.job(Number(id));
    if (latest) { jobs = jobs.map((j) => j.id === latest.id ? toApiJob(latest) : j); jobsTag = ""; }
    if (!$("#job-dialog").open || Number(id) !== editId) return;
    // Dosya eklemek/silmek işin sürümünü artırır; form kaydı çakışma vermesin
    const fresh = Platform.job(Number(id));
    if (fresh && editVersion !== null) editVersion = fresh.version;
    renderJobFiles(Number(id));
  }
});
document.addEventListener("change", (event) => {
  if (event.target.id !== "jf-new-files") return;
  const files = [...event.target.files];
  $("#jf-new-info").textContent = files.length ? files.length + " dosya seçildi: " + files.map((f) => f.name).join(", ") : "Tarama, fotoğraf veya PDF seçin; iş kaydedilince yüklenir.";
});
