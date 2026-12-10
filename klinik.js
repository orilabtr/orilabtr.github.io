"use strict";
/* Orilab klinik portalı */
(async () => {
  const $ = (s, r = document) => r.querySelector(s);
  const esc = (v) => String(v ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
  const K = {
    grid: '<rect x="3" y="3" width="7" height="7" rx="1"/><rect x="14" y="3" width="7" height="7" rx="1"/><rect x="3" y="14" width="7" height="7" rx="1"/><rect x="14" y="14" width="7" height="7" rx="1"/>',
    plus: '<path d="M12 5v14M5 12h14"/>',
    list: '<rect x="8" y="2" width="8" height="4" rx="1"/><path d="M8 4H6a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V6a2 2 0 0 0-2-2h-2M8 11h8m-8 5h6"/>',
    bell: '<path d="M6 8a6 6 0 1 1 12 0c0 7 3 8 3 8H3s3-1 3-8"/><path d="M10 20a2 2 0 0 0 4 0"/>',
    lab: '<path d="M9 3h6M10 3v6l-5 9a2 2 0 0 0 1.7 3h10.6a2 2 0 0 0 1.7-3l-5-9V3"/><path d="M7.5 15h9"/>',
    menu: '<path d="M4 6h16M4 12h16M4 18h16"/>', chevron: '<path d="m9 6 6 6-6 6"/>', x: '<path d="m6 6 12 12M6 18 18 6"/>',
    search: '<circle cx="10.5" cy="10.5" r="6.5"/><path d="m16 16 4 4"/>', logout: '<path d="M15 4h4v16h-4M10 8l-4 4 4 4M6 12h11"/>',
    send: '<path d="m4 12 16-8-6 16-2-6-8-2Z"/>', user: '<circle cx="12" cy="8" r="4"/><path d="M4 21c1-4 4-6 8-6s7 2 8 6"/>', check: '<path d="m5 12 5 5L19 8"/>', copy: '<rect x="9" y="9" width="11" height="11" rx="2"/><path d="M5 15V5a1 1 0 0 1 1-1h10"/>',
    gear: '<circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1Z"/>',
    box: '<path d="M21 8 12 3 3 8v8l9 5 9-5V8Z"/><path d="m3 8 9 5 9-5M12 13v8"/>'
  };
  const ico = (n) => '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + K[n] + "</svg>";
  const paint = (root = document) => { for (const n of root.querySelectorAll("[data-k]")) if (!n.firstChild) n.innerHTML = ico(n.dataset.k); };
  const fmtDate = (d) => d ? new Date(d + "T12:00:00Z").toLocaleDateString("tr-TR", { day: "numeric", month: "short", timeZone: "UTC" }) : "—";
  const ago = (iso) => {
    const m = Math.round((Date.now() - Date.parse(iso)) / 60000);
    if (m < 1) return "şimdi"; if (m < 60) return m + " dk önce";
    const h = Math.round(m / 60); if (h < 24) return h + " sa önce";
    return new Date(iso).toLocaleDateString("tr-TR", { day: "numeric", month: "short" });
  };
  const localIso = (d) => d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0") + "-" + String(d.getDate()).padStart(2, "0");
  const todayIso = () => localIso(new Date());

  try { await Platform.ready(); } catch (error) {
    $("#view").innerHTML = '<div class="callout"><div><strong>Sunucuya ulaşılamadı</strong><p>' + esc(error.message) + '</p></div><button class="primary" type="button" onclick="location.reload()">Yeniden dene</button></div>';
    return;
  }
  let S = Platform.session();
  if (!S || S.user.role !== "clinic") { location.replace("./giris.html"); return; }
  const orgId = S.org.id;

  let page = "ozet";
  let listFilter = "aktif";
  let overviewFilter = ""; // ana sayfada seçili durum kutusu (laboratuvar panelindeki gibi liste aynı sayfada açılır)
  let listQuery = "";
  let listDoctor = "";
  let openId = null;
  const draftTeeth = new Set();
  let repeatFrom = null; // "Aynı işi tekrar gönder": yeni iş formu bu işin bilgileriyle dolar

  const myJobs = () => Platform.jobsOfClinic(orgId).slice().sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
  const labName = (id) => Platform.org(id)?.name || "Laboratuvar";
  const stage = (j) => Platform.STAGES[j.status] || { label: j.status, short: j.status };
  /** Kliniğin hekimleri: hesaptaki liste + işlerde yazılan hekimler. */
  const clinicDoctors = () => {
    const out = [];
    for (const d of [...(Platform.org(orgId)?.doctors || []), ...myJobs().map((j) => j.doctor)]) {
      const n = String(d || "").trim();
      if (n && !out.some((x) => x.toLocaleLowerCase("tr-TR") === n.toLocaleLowerCase("tr-TR"))) out.push(n);
    }
    return out.sort((a, b) => a.localeCompare(b, "tr"));
  };
  const isProva = (j) => ["prova", "gecici_prova", "gecici_goruldu"].includes(j.status);
  const isActive = (j) => !["teslim", "red"].includes(j.status);
  const sameDoctor = (j) => !listDoctor || String(j.doctor || "").trim().toLocaleLowerCase("tr-TR") === listDoctor.toLocaleLowerCase("tr-TR");
  const FILTERS = { aktif: isActive, talep: (j) => j.status === "talep", lab: (j) => isActive(j) && j.status !== "talep", prova: isProva, hazir: (j) => j.status === "hazir", teslim: (j) => j.status === "teslim", tum: () => true };
  const doctorSelect = (id) => clinicDoctors().length > 1 ? '<label class="select-filter"><span class="sr-only">Hekim</span><select id="' + id + '"><option value="">Tüm hekimler</option>' +
    clinicDoctors().map((d) => "<option" + (d === listDoctor ? " selected" : "") + ">" + esc(d) + "</option>").join("") + "</select></label>" : "";
  const tags = (j) => '<span class="job-no">#' + j.id + "</span>" + (j.priority === "acil" ? '<span class="tag-urgent">Acil</span>' : "") + (j.remake ? '<span class="tag-remake" role="button" tabindex="0" data-rpt="' + (j.remakeOf || j.id) + '" title="Yeniden yapım' + (j.remakeOf ? " · önceki iş #" + j.remakeOf : "") + '">RPT</span>' : "") + (j.files?.length ? '<span class="tag-files">' + j.files.length + " dosya</span>" : "");
  const badge = (j) => '<span class="badge status-' + esc(j.status) + '">' + esc(stage(j).short) + "</span>";

  function toast(msg) {
    const t = $("#toast"); t.textContent = msg; t.hidden = false;
    clearTimeout(toast.t); toast.t = setTimeout(() => { t.hidden = true; }, 3800);
  }

  /* ---------- Sayfalar ---------- */
  const pages = {
    ozet: ["Genel bakış", renderOverview],
    yeni: ["Yeni iş gönder", renderNew],
    isler: ["İşler", renderList],
    bildirimler: ["Bildirimler", renderNotifications],
    ayarlar: ["Ayarlar", renderSettings],
    hesap: ["Klinik hesabı", renderAccount]
  };

  /** force: kullanıcı eylemi (sayfa değişimi, filtre). Arka plan yenilemesi yazılan formu silmez. */
  function render(force = false) {
    S = Platform.session();
    if (!S) { location.replace("./giris.html"); return; }
    const [title, fn] = pages[page];
    $("#breadcrumb").textContent = title;
    $("#clinic-name").textContent = S.org.name;
    document.title = title + " · Orilab Klinik";
    for (const a of document.querySelectorAll("[data-page]")) {
      if (a.dataset.page === page) a.setAttribute("aria-current", "page"); else a.removeAttribute("aria-current");
    }
    const active = document.activeElement;
    const keepFocus = $("#view").contains(active) && active.matches("input, textarea, select");
    const typed = [...$("#view").querySelectorAll("input:not([type=hidden]):not([type=search]), textarea")].some((i) => i.type === "checkbox" ? false : i.value);
    const skip = !force && (page === "yeni" || page === "ayarlar" || keepFocus || (page === "hesap" && typed));
    if (!skip) { $("#view").innerHTML = fn(); paint($("#view")); }
    renderBell();
    $("#side-user").innerHTML = '<div class="su-name">' + esc(S.user.name) + '</div><div class="su-org">' + esc(S.org.name) + '</div><a class="su-out" href="./giris.html?cikis=1">' + ico("logout") + "Çıkış yap</a>";
    if (openId) renderDetail();
    Live.tick();
  }

  function hero(title, sub, action = true) {
    return '<section class="hero"><div><div class="date-line">' + new Date().toLocaleDateString("tr-TR", { weekday: "long", day: "numeric", month: "long", year: "numeric" }) + "</div><h1>" + title + "</h1><p>" + sub + "</p></div>" +
      (action ? '<a class="primary new-button" href="#yeni">' + ico("plus") + "Yeni iş gönder</a>" : "") + "</section>";
  }

  function renderOverview() {
    const jobs = myJobs().filter(sameDoctor);
    const active = jobs.filter(isActive);
    const live = active.filter((j) => ["kabul", "sinter", "kazima", "tasarim", "uretim", "gecici", "gecici_basildi", "gecici_duzeltme", "hekim_onay"].includes(j.status));
    const waiting = active.filter((j) => j.status === "talep").length;
    const prova = active.filter(isProva);
    const readyJobs = active.filter((j) => j.status === "hazir");
    const ready = readyJobs.length;
    const notes = Platform.notificationsOf(orgId).slice(0, 6);
    const noLab = !Platform.labsOf(orgId).length;
    const docs = doctorSelect("ozet-doctor");
    return hero(esc(S.org.name), "Kliniğinizin tüm işlerini laboratuvarda canlı takip edin.") +
      (docs ? '<div class="ozet-filter">' + docs + (listDoctor ? '<span class="field-hint">Yalnızca bu hekimin işleri gösteriliyor</span>' : "") + "</div>" : "") +
      (noLab ? '<div class="callout">' + ico("lab") + '<div><strong>Hesabınız bir laboratuvara bağlı değil.</strong><p>Lütfen laboratuvarla iletişime geçin.</p></div></div>' : "") +
      '<section class="metrics clinic-metrics">' +
      metric("Laboratuvarda", active.filter((j) => j.status !== "talep").length, "Üretimdeki işleriniz", "list", "mint", "lab") +
      metric("Onay bekleyen", waiting, "Laboratuvarın kabul etmesi bekleniyor", "send", "amber", "talep") +
      metric("Prova bekleyen", prova.length, prova.length ? "Sonucu bildirin" : "Bekleyen prova yok", "check", "purple", "prova") +
      metric("Teslime hazır", ready, ready ? "Teslim almayı onaylayın" : "Hazır iş yok", "box", "blue", "hazir") + "</section>" +
      (overviewFilter ? overviewList(jobs) : "") +
      (readyJobs.length && !overviewFilter ? '<section class="panel"><div class="panel-head"><div><h2>Teslime hazır işler</h2><p>Laboratuvardan çıkmak üzere; teslim aldığınızda işi açıp onaylayın.</p></div></div><div class="row-list">' +
        readyJobs.map((j) => rowButton(j)).join("") + "</div></section>" : "") +
      (prova.length && !overviewFilter ? '<section class="panel"><div class="panel-head"><div><h2>Prova sonucunuzu bekleyen işler</h2><p>Onaylayın veya düzeltme isteyin; laboratuvara anında iletilir.</p></div></div><div class="row-list">' +
        prova.map((j) => rowButton(j)).join("") + "</div></section>" : "") +
      '<div class="clinic-grid"><section class="panel"><div class="panel-head"><div><h2>Şu an üretimde</h2><p>Laboratuvar aşamayı değiştirdikçe burası güncellenir</p></div></div><div class="live-list">' +
      (live.length ? live.map((j) => { const st = Live.stageText(j); return '<button type="button" class="live-row" data-open="' + j.id + '">' + Live.icon(j) +
        '<span class="lr-main"><b>' + esc(j.patientCode) + " " + tags(j) + "</b><small>" + esc([j.type, j.doctor].filter(Boolean).join(" · ")) + "</small></span>" +
        '<span class="lr-stage"><b>' + esc(st.label) + "</b>" + (st.detail ? "<small>" + esc(st.detail) + "</small>" : "") + "</span>" + ico("chevron") + "</button>"; }).join("") :
        '<p class="small-empty pad-x">Şu anda üretim aşamasında işiniz yok.</p>') + "</div></section>" +
      '<section class="panel"><div class="panel-head"><div><h2>Son bildirimler</h2><p>Aşama değişiklikleri</p></div><a class="text-button" href="#bildirimler">Tümü ' + ico("chevron") + "</a></div>" +
      '<ul class="note-list">' + (notes.map(noteItem).join("") || '<li class="small-empty pad-x">Henüz bildirim yok.</li>') + "</ul></section></div>";
  }
  const METRIC_TITLES = { lab: "Laboratuvarda", talep: "Onay bekleyen", prova: "Prova bekleyen", hazir: "Teslime hazır" };
  /** Seçili kutunun işleri, ana sayfada kutuların hemen altında */
  function overviewList(jobs) {
    const list = jobs.filter(FILTERS[overviewFilter] || isActive);
    return '<section class="panel" id="ozet-list"><div class="panel-head"><div><h2>' + METRIC_TITLES[overviewFilter] + " · " + list.length + '</h2></div>' +
      '<button type="button" class="text-button" data-ozet="' + overviewFilter + '">Kapat</button></div><div class="row-list">' +
      (list.map((j) => rowButton(j)).join("") || '<p class="small-empty pad-x">İş yok.</p>') + "</div></section>";
  }
  function metric(label, value, hint, icon, color, filter) {
    return '<button type="button" class="metric" data-ozet="' + filter + '" aria-pressed="' + (overviewFilter === filter) + '" aria-controls="ozet-list" aria-label="' + label + ": " + value + ' iş"><span><span class="metric-label">' + label + '</span><strong class="metric-number">' + value + '</strong></span><span class="metric-icon ' + color + '">' + ico(icon) + '</span><span class="metric-note">' + hint + "</span></button>";
  }
  function rowButton(j) {
    return '<button type="button" class="job-line" data-open="' + j.id + '"><span class="jl-main"><b>' + esc(j.patientCode) + " " + tags(j) + "</b><small>" + esc([j.type, j.units ? j.units + " üye" : "", j.doctor].filter(Boolean).join(" · ")) + "</small></span>" +
      '<span class="jl-date">' + (Platform.readyAt(j) ? "Hazır " + Platform.dayTime(Platform.readyAt(j)) : j.due ? "Teslim " + fmtDate(j.due) : "") + "</span>" + badge(j) + ico("chevron") + "</button>";
  }
  function noteItem(n) {
    return '<li class="note-item' + (n.read ? "" : " unread") + '"><button type="button" data-note="' + n.id + '"' + (n.jobId ? ' data-open="' + n.jobId + '"' : "") + "><i></i><span>" + esc(n.text) + "<small>" + ago(n.at) + "</small></span></button></li>";
  }

  function renderList() {
    const q = listQuery.toLocaleLowerCase("tr-TR");
    const filters = FILTERS;
    const all = myJobs().filter(sameDoctor);
    const list = all.filter(filters[listFilter] || isActive).filter((j) => !q || ["#" + j.id, j.patientCode, j.type, j.doctor, j.teeth].some((v) => String(v || "").toLocaleLowerCase("tr-TR").includes(q)));
    const chip = (k, t) => '<button type="button" class="chip" data-filter="' + k + '" aria-pressed="' + (listFilter === k) + '">' + t + " <b>" + all.filter(filters[k]).length + "</b></button>";
    return hero("İşler", "Kliniğinizin gönderdiği ve laboratuvarın kliniğiniz adına kaydettiği tüm işler.") +
      '<section class="panel"><div class="filters wrap-filters"><div class="chips">' + chip("aktif", "Aktif") + chip("talep", "Onay bekleyen") + chip("lab", "Laboratuvarda") + chip("prova", "Provada") + chip("hazir", "Teslime hazır") + chip("teslim", "Teslim edilen") + chip("tum", "Tümü") + "</div>" +
      doctorSelect("list-doctor") +
      '<label class="search"><span>' + ico("search") + '</span><input id="list-search" type="search" placeholder="Hasta, hekim, iş türü veya diş ara" value="' + esc(listQuery) + '" aria-label="İşlerde ara"></label></div>' +
      '<div class="row-list">' + (list.map(rowButton).join("") || '<div class="table-empty"><strong>Bu filtrede iş yok</strong><p>Yeni bir iş göndermek için “Yeni iş gönder”e basın.</p></div>') + "</div>" +
      '<div class="table-footer"><span>' + list.length + " iş</span></div></section>";
  }

  function renderNotifications() {
    const notes = Platform.notificationsOf(orgId);
    return hero("Bildirimler", "Laboratuvarın yaptığı her aşama değişikliği burada.", false) +
      '<section class="panel"><div class="panel-head"><div><h2>Tüm bildirimler</h2><p>' + notes.filter((n) => !n.read).length + ' okunmamış</p></div><button type="button" class="secondary" id="read-all-2">Tümünü okundu say</button></div>' +
      '<ul class="note-list">' + (notes.map(noteItem).join("") || '<li class="small-empty pad-x">Henüz bildirim yok.</li>') + "</ul></section>";
  }

  function renderSettings() {
    setTimeout(() => Platform.mountAppCard($("#app-card"), toast), 0);
    return hero("Ayarlar", "Bu cihaz için görünüm, telefon uygulaması ve bildirimler.", false) +
      '<div class="clinic-grid"><section class="panel"><div class="panel-head"><div><h2>Telefon uygulaması ve bildirimler</h2><p>Orilab’ı telefona kurun; işinizin durumu değişince anında haber alın.</p></div></div><div class="pad form-stack app-card" id="app-card">' + Platform.appCardHtml() + "</div></section>" +
      '<section class="panel"><div class="panel-head"><div><h2>Görünüm</h2><p>Açık veya koyu tema. Seçim yalnızca bu cihazda geçerlidir.</p></div></div><div class="pad">' + Platform.themePicker() + "</div></section></div>";
  }

  function renderAccount() {
    const lab = Platform.labsOf(orgId)[0];
    const doctors = Platform.org(orgId)?.doctors || [];
    return hero("Klinik hesabı", "Klinik bilgileri, hekimler ve şifre. Tema ve bildirimler Ayarlar’da.", false) +
      '<div class="clinic-grid"><section class="panel"><div class="panel-head"><div><h2>Hekimler</h2><p>İş gönderirken bu listeden hekim seçilir.</p></div></div>' +
      '<ul class="doctor-list">' + (doctors.map((d, i) => '<li><span>' + esc(d) + '</span><button type="button" class="text-button danger" data-doctor-remove="' + i + '">Kaldır</button></li>').join("") || '<li class="small-empty">Henüz hekim eklenmedi.</li>') + "</ul>" +
      '<form id="doctor-form" class="doctor-form pad"><label class="sr-only" for="doctor-input">Hekim adı</label><input id="doctor-input" maxlength="80" placeholder="Örn. Dt. Ayşe Demir" autocomplete="off"><button class="secondary" type="submit">' + ico("plus") + "Ekle</button></form></section>" +
      '<section class="panel"><div class="panel-head"><div><h2>Hesap bilgileri</h2><p>Bilgilerde değişiklik için laboratuvarla iletişime geçin.</p></div></div><dl class="kv pad"><dt>Klinik</dt><dd>' + esc(S.org.name) + "</dd>" + (S.user.name && S.user.name !== S.org.name ? "<dt>Yetkili</dt><dd>" + esc(S.user.name) + "</dd>" : "") +
      "<dt>E-posta</dt><dd>" + esc(S.user.email) + "</dd><dt>Laboratuvar</dt><dd>" + esc(lab ? lab.name : "—") + "</dd></dl></section>" +

      '<section class="panel"><div class="panel-head"><div><h2>Şifre değiştir</h2><p>En az 6 karakter.</p></div></div>' +
      '<form id="pass-form" class="pad form-stack"><label>Yeni şifre<input name="p1" type="password" required minlength="6" autocomplete="new-password"></label><label>Yeni şifre tekrar<input name="p2" type="password" required minlength="6" autocomplete="new-password"></label><p class="form-error" id="pass-error" hidden></p><div><button class="primary" type="submit">' + ico("check") + "Şifreyi kaydet</button></div></form></section></div>";
  }

  /* ---------- Yeni iş formu ---------- */
  const toothRows = [[18, 17, 16, 15, 14, 13, 12, 11, 21, 22, 23, 24, 25, 26, 27, 28], [48, 47, 46, 45, 44, 43, 42, 41, 31, 32, 33, 34, 35, 36, 37, 38]];
  const shades = ["BL1", "BL2", "BL3", "A1", "A2", "A3", "A3.5", "A4", "B1", "B2", "B3", "B4", "C1", "C2", "C3", "D2", "D3", "D4"];
  function compactTeeth(set) {
    const parts = [];
    for (const row of toothRows) {
      let run = [];
      const flush = () => { if (run.length) parts.push(run.length > 2 ? run[0] + "-" + run[run.length - 1] : run.join(" ")); run = []; };
      for (const t of row) { if (set.has(t)) run.push(t); else flush(); }
      flush();
    }
    return parts.join(", ");
  }
  function chartHtml() {
    return toothRows.map((row, r) => '<div class="tooth-row" role="group" aria-label="' + (r ? "Alt çene" : "Üst çene") + '">' + row.map((t, i) => (i === 8 ? '<span class="tooth-mid" aria-hidden="true"></span>' : "") +
      '<button type="button" class="tooth" data-tooth="' + t + '" aria-pressed="' + draftTeeth.has(t) + '">' + t + "</button>").join("") + "</div>").join("");
  }
  function renderNew() {
    const labs = Platform.labsOf(orgId);
    if (!labs.length) return hero("Yeni iş gönder", "Hesabınız bir laboratuvara bağlı değil.", false) +
      '<div class="callout">' + ico("lab") + '<div><strong>Laboratuvar bağlantısı yok</strong><p>Lütfen laboratuvarla iletişime geçin.</p></div></div>';
    const min = todayIso();
    draftTeeth.clear();
    const from = repeatFrom;
    repeatFrom = null;
    if (from) setTimeout(() => fillRepeat(from), 0);
    return hero("Yeni iş gönder", from ? "#" + from.id + " numaralı işin bilgileri dolduruldu. Tarihleri seçip kontrol edin, sonra gönderin." : "İş emri laboratuvara anında düşer; kabul edildiğinde bildirim alırsınız.", false) +
      '<form class="panel new-job" id="new-job" novalidate><div class="nj-grid">' +
      '<div class="nj-col"><h2>Hasta ve iş</h2>' +
      '<input type="hidden" name="labId" value="' + labs[0].id + '">' +
      '<label>Hekim<input name="doctor" required maxlength="80" list="nj-doctors" autocomplete="off" placeholder="Hekim seçin veya yazın"><datalist id="nj-doctors">' + clinicDoctors().map((d) => '<option value="' + esc(d) + '">').join("") + "</datalist></label>" +
      '<label>Hasta adı<input name="patientCode" required maxlength="60" placeholder="Örn. Ayşe Yılmaz" autocomplete="off"></label>' +
      '<label>İş türü<select name="type" id="nj-type" required><option value="">Seçin</option>' + Platform.workTypeOptions("", Platform.frequentTypes(Platform.jobsOfClinic(orgId))) + '<option value="__other">Diğer</option></select></label>' +
      '<label id="nj-material" hidden>Ek malzeme<select name="material"></select></label>' +
      '<label id="nj-other" hidden>İşi yazın<input name="otherType" maxlength="80" placeholder="Örn. Ortodontik aparey" autocomplete="off"></label>' +
      '<div class="nj-row"><label>Renk<select name="shade"><option value="">Seçilmedi</option>' + shades.map((s) => "<option>" + s + "</option>").join("") + '</select></label><label>Üye / adet<input name="units" type="number" min="1" max="32" inputmode="numeric" placeholder="1"></label></div>' +
      '<div class="nj-row"><label>İstenen teslim<input name="due" type="date" required min="' + min + '"></label><label>Prova tarihi<input name="trial" type="date" min="' + todayIso() + '"></label></div>' +
      '<fieldset class="seg"><legend>Ölçü</legend><label><input type="radio" name="impression" value="Dijital tarama" checked>Dijital tarama</label><label><input type="radio" name="impression" value="Fiziksel ölçü">Fiziksel ölçü</label></fieldset>' +
      '<div class="nj-flags"><label class="check-line urgent-line"><input type="checkbox" name="urgent">Acil iş</label><label class="check-line"><input type="checkbox" name="temporary">Geçici protez de istiyorum</label><label class="check-line rpt-line" title="Yeniden yapım"><input type="checkbox" name="remake">RPT</label></div></div>' +
      '<div class="nj-col"><h2>Diş şeması</h2><p class="field-hint">Dişlere dokunarak seçin.</p><div class="tooth-chart clinic-chart" id="nj-chart">' + chartHtml() + "</div>" +
      '<label>Diş / bölge<input name="teeth" maxlength="80" placeholder="Örn. 14-16 veya üst çene"></label>' +
      '<label class="note-label"><span class="note-title">Hekim notu' + Platform.noteHint("nj-hint") + '</span><textarea name="doctorNotes" rows="4" maxlength="1000" placeholder="Örn. Kontakt sıkı olsun, gülüş hattına dikkat."></textarea></label>' +
      '<div class="nj-files"><span class="nj-files-label">Tarama / fotoğraf</span>' + Files.picker('name="newFiles" id="nj-files"') + '<small id="nj-files-info">STL, PLY, OBJ, fotoğraf, PDF veya ZIP · dosya başına en fazla 25 MB</small></div></div></div>' +
      '<p class="form-error" id="nj-error" role="alert" hidden></p><div class="dialog-footer"><a class="secondary" href="#ozet">Vazgeç</a><button class="primary" type="submit">' + ico("send") + "İşi laboratuvara gönder</button></div></form>";
  }

  /** Diş metnini ("14-16, 21") şemadaki seçime çevirir. */
  function teethFromText(value) {
    const set = new Set();
    for (const part of String(value || "").split(/[,;\s]+(?![-–])/)) {
      const m = /^([1-4][1-8])\s*[-–]\s*([1-4][1-8])$/.exec(part.trim());
      if (m) {
        const row = toothRows.find((r) => r.includes(Number(m[1])) && r.includes(Number(m[2])));
        if (row) { const [a, b] = [row.indexOf(Number(m[1])), row.indexOf(Number(m[2]))]; for (let i = Math.min(a, b); i <= Math.max(a, b); i++) set.add(row[i]); }
        continue;
      }
      for (const t of part.match(/\b[1-4][1-8]\b/g) || []) set.add(Number(t));
    }
    return set;
  }
  function fillRepeat(j) {
    const form = $("#new-job");
    if (!form) return;
    const f = form.elements;
    f.doctor.value = j.doctor || "";
    f.patientCode.value = j.patientCode || "";
    const type = Platform.canonicalType(j.type || "");
    if ([...f.type.options].some((o) => o.value === type)) f.type.value = type;
    else if (type) { f.type.value = "__other"; $("#nj-other").hidden = false; f.otherType.value = type; }
    Platform.showNoteHint("nj-hint", Platform.isImplantType(type));
    syncNjMaterial(Platform.legacyMaterial(j));
    f.shade.value = j.shade || "";
    f.units.value = j.units || "";
    for (const r of form.querySelectorAll('input[name="impression"]')) r.checked = r.value === (j.impression || "Dijital tarama");
    f.temporary.checked = !!j.temporary;
    f.teeth.value = j.teeth || "";
    for (const t of teethFromText(j.teeth)) draftTeeth.add(t);
    for (const b of form.querySelectorAll("[data-tooth]")) b.setAttribute("aria-pressed", String(draftTeeth.has(Number(b.dataset.tooth))));
    // Yalnızca ilk gönderimdeki hekim notu (sonradan eklenen yazışmalar hariç)
    f.doctorNotes.value = String(j.doctorNotes || "").split("\n").filter((l) => l && !l.startsWith("[")).join("\n");
    f.due.focus();
  }

  function syncNjMaterial(value) {
    const form = $("#new-job"); if (!form) return;
    const t = form.elements.type.value, list = Platform.materialsFor(t);
    form.elements.material.innerHTML = Platform.materialOptions(t, value && list.length ? value : "");
    $("#nj-material").hidden = !list.length;
  }

  /* ---------- İş detayı ---------- */
  function renderDetail() {
    const j = Platform.job(openId);
    const dlg = $("#detail");
    if (!j || j.clinicOrgId !== orgId) { if (dlg.open) dlg.close(); openId = null; return; }
    const active = document.activeElement;
    if (dlg.contains(active) && active.matches("textarea, input")) { Live.tick(dlg); return; }
    $("#detail-title").textContent = "#" + j.id + " · " + j.patientCode + " · " + j.type;
    const notes = String(j.doctorNotes || "").split("\n").filter(Boolean);
    const info = [["Hekim", j.doctor], ["Laboratuvar", labName(j.labId)], ["Diş / bölge", j.teeth], ["Üye", j.units], ["Renk", j.shade], ["Ek malzeme", Platform.legacyMaterial(j)], ["İmplant", Platform.implantSummary(j.implant)], ["Ölçü", j.impression], ["Gönderim", fmtDate(j.received)],
      ["Prova", j.trial ? fmtDate(j.trial) : ""], ["İstenen teslim", fmtDate(j.due)], ["Öncelik", j.priority === "acil" ? "Acil" : ""],
      ["RPT", j.remake ? (j.remakeOf ? "Önceki iş #" + j.remakeOf : "Evet") + (j.remakeCause ? " · " + j.remakeCause : "") + (j.remakeReason ? " · " + j.remakeReason : "") : ""]].filter(([, v]) => v !== "" && v != null && v !== "—");
    let actions = "";
    if (isProva(j)) actions = '<div class="action-box"><h3>Prova sonucunu bildirin</h3><textarea id="act-note" rows="2" maxlength="500" placeholder="Not (düzeltme istiyorsanız ne değişmeli?)"></textarea><div class="side-actions">' +
      '<button type="button" class="primary" data-act="approve">' + ico("check") + 'Provayı onayla</button><button type="button" class="secondary warn" data-act="revise">Düzeltme iste</button></div></div>';
    else if (j.status === "talep") actions = '<div class="action-box"><h3>Laboratuvar onayı bekleniyor</h3><p>Laboratuvar işi kabul edene kadar talebi geri çekebilirsiniz.</p><div class="side-actions"><button type="button" class="secondary warn" data-act="cancel">Talebi geri çek</button></div></div>';
    else if (["hazir", "teslim"].includes(j.status) && !j.clinicReceivedAt) actions = '<div class="action-box"><h3>İşi teslim aldınız mı?</h3><p>Onayınız laboratuvara iletilir.</p><div class="side-actions"><button type="button" class="primary" data-act="received">' + ico("check") + "Teslim aldım</button></div></div>";
    else if (j.clinicReceivedAt) actions = '<p class="ok-line">' + ico("check") + " Teslim alındı · " + Live.dayClock(j.clinicReceivedAt) + "</p>";
    if (j.status === "teslim") actions += '<details class="action-box remake-box"><summary title="Yeniden yapım">RPT</summary><p>Uymayan veya sorunlu iş için laboratuvara yeni bir iş olarak iletilir.</p>' +
      '<label class="remake-cause">Neden<select id="remake-cause"><option value="">Seçilmedi</option><option>Renk</option><option>Uyum / oturma</option><option>Kırık / çatlak</option><option>Ölçü hatası</option><option>Diğer</option></select></label>' +
      '<textarea id="remake-note" rows="2" maxlength="500" placeholder="Açıklama. Örn. Kontakt açık, renk uymadı"></textarea><label class="check-line"><input type="checkbox" id="remake-urgent">Acil</label>' +
      '<div class="side-actions"><button type="button" class="secondary warn" data-act="remake">RPT gönder</button></div></details>';
    const wasOpen = !!$("#detail-body .remake-box")?.open;
    const draft = { cause: $("#remake-cause")?.value || "", remake: $("#remake-note")?.value || "", act: $("#act-note")?.value || "", thread: $("#thread-input")?.value || "" };
    $("#detail-body").innerHTML = Live.widget(j, { slim: true }) + Live.timeline(j) + actions +
      '<dl class="kv detail-kv">' + info.map(([k, v]) => "<dt>" + k + "</dt><dd>" + esc(v) + "</dd>").join("") + "</dl>" +
      (j.status !== "talep" ? '<div class="repeat-line"><button type="button" class="secondary" data-repeat="' + j.id + '">' + ico("plus") + "Aynı işi tekrar gönder</button><small>Bilgiler yeni iş formuna dolar; tarihleri seçip gönderirsiniz.</small></div>" : "") +
      Files.panel(j) +
      '<h3 class="sub-title">Notlar</h3><ul class="thread">' + (notes.map((n) => "<li>" + esc(n) + "</li>").join("") || '<li class="muted">Henüz not yok.</li>') + "</ul>" +
      '<form class="thread-form" id="thread-form"><label class="sr-only" for="thread-input">Laboratuvara not</label><input id="thread-input" maxlength="300" placeholder="Laboratuvara not yazın…" autocomplete="off"><button class="secondary" type="submit">' + ico("send") + "Gönder</button></form>";
    if (wasOpen && $("#detail-body .remake-box")) $("#detail-body .remake-box").open = true;
    if ($("#remake-note")) $("#remake-note").value = draft.remake;
    if ($("#remake-cause")) $("#remake-cause").value = draft.cause;
    if ($("#act-note")) $("#act-note").value = draft.act;
    if ($("#thread-input")) $("#thread-input").value = draft.thread;
    paint(dlg);
    Files.hydrate(dlg);
    Live.tick(dlg);
  }
  /* RPT etiketi: önceki (asıl) işin ayrıntısını açar */
  const openRpt = (e) => {
    const tag = e.target.closest?.("[data-rpt]");
    if (!tag || (e.type === "keydown" && e.key !== "Enter" && e.key !== " ")) return;
    e.preventDefault(); e.stopPropagation();
    const id = Number(tag.dataset.rpt);
    if (Platform.job(id)) openDetail(id);
  };
  document.addEventListener("click", openRpt, true);
  document.addEventListener("keydown", openRpt, true);
  function openDetail(id) {
    openId = Number(id);
    renderDetail();
    const dlg = $("#detail");
    if (!dlg.open) dlg.showModal();
    if (Platform.notificationsOf(orgId).some((n) => n.jobId === openId && !n.read)) Platform.markRead(orgId, openId);
  }

  /* ---------- Bildirim zili ---------- */
  function renderBell() {
    const notes = Platform.notificationsOf(orgId);
    const unread = notes.filter((n) => !n.read).length;
    for (const el of [$("#bell-count"), $("#nav-count")]) { el.textContent = unread > 9 ? "9+" : unread; el.hidden = !unread; }
    $("#bell-list").innerHTML = '<ul class="note-list">' + (notes.slice(0, 7).map(noteItem).join("") || '<li class="small-empty pad-x">Bildirim yok</li>') + "</ul>";
  }
  let lastUnreadIds = new Set(Platform.notificationsOf(orgId).filter((n) => !n.read).map((n) => n.id));
  function announceNew() {
    const unread = Platform.notificationsOf(orgId).filter((n) => !n.read);
    const fresh = unread.filter((n) => !lastUnreadIds.has(n.id));
    lastUnreadIds = new Set(unread.map((n) => n.id));
    if (fresh.length) {
      toast("🔔 " + fresh[0].text);
      $("#bell").classList.remove("ring"); void $("#bell").offsetWidth; $("#bell").classList.add("ring");
    }
  }

  /* ---------- Olaylar ---------- */
  function route() {
    const deep = /^is-(\d+)$/.exec(location.hash.slice(1));
    if (deep) {
      history.replaceState(null, "", location.pathname + "#isler");
      if (Platform.job(Number(deep[1]))) setTimeout(() => openDetail(Number(deep[1])), 0);
    }
    const h = location.hash.slice(1);
    page = pages[h] ? h : "ozet";
    setMenu(false);
    render(true);
    $("#view").focus({ preventScroll: true });
    window.scrollTo(0, 0);
  }
  function setMenu(open) {
    $("#sidebar").classList.toggle("open", open);
    $("#nav-overlay").hidden = !open;
    $("#menu-toggle").setAttribute("aria-expanded", String(open));
  }
  document.addEventListener("click", async (e) => {
    const el = e.target.closest("button, a");
    if (!el) return;
    if (el.dataset.note) Platform.markRead(orgId, el.dataset.note);
    if (el.dataset.open) { $("#bell-panel").hidden = true; $("#bell").setAttribute("aria-expanded", "false"); openDetail(el.dataset.open); }
    if (el.dataset.filter) { listFilter = el.dataset.filter; render(true); }
    if (el.dataset.ozet) {
      overviewFilter = overviewFilter === el.dataset.ozet ? "" : el.dataset.ozet;
      const key = overviewFilter || el.dataset.ozet;
      render(true);
      $('#view [data-ozet="' + key + '"].metric')?.focus({ preventScroll: true });
      if (overviewFilter) $("#ozet-list")?.scrollIntoView({ block: "nearest", behavior: "smooth" });
      return;
    }
    if (el.dataset.goto) { listFilter = el.dataset.goto; if (location.hash === "#isler") render(true); else location.hash = "isler"; return; }
    if (el.closest(".side-nav a, .brand")) setMenu(false);
    if (el.matches("[data-close-detail]")) $("#detail").close();
    if (el.id === "read-all" || el.id === "read-all-2") Platform.markRead(orgId);
    if (el.dataset.doctorRemove != null) {
      const list = (Platform.org(orgId)?.doctors || []).filter((_, i) => i !== Number(el.dataset.doctorRemove));
      try { await Platform.setDoctors(null, list); toast("Hekim listeden kaldırıldı."); } catch (err) { toast(err.message); }
    }
    if (el.dataset.tooth) {
      const t = Number(el.dataset.tooth);
      if (draftTeeth.has(t)) draftTeeth.delete(t); else draftTeeth.add(t);
      el.setAttribute("aria-pressed", String(draftTeeth.has(t)));
      const f = $("#new-job").elements;
      f.teeth.value = compactTeeth(draftTeeth);
      f.units.value = draftTeeth.size || "";
    }
    if (el.dataset.repeat) {
      const j = Platform.job(Number(el.dataset.repeat));
      if (!j) return;
      repeatFrom = j;
      if ($("#detail").open) $("#detail").close();
      if (location.hash === "#yeni") route(); else location.hash = "yeni";
      return;
    }
    if (el.dataset.act) {
      const action = el.dataset.act;
      const note = (action === "remake" ? $("#remake-note")?.value : $("#act-note")?.value)?.trim() || "";
      if (action === "remake" && !note) { $("#remake-note").focus(); toast("Lütfen RPT nedenini yazın."); return; }
      if (action === "revise" && !note) { $("#act-note").focus(); toast("Lütfen neyin düzeltilmesini istediğinizi yazın."); return; }
      if (action === "cancel" && !confirm("Talep geri çekilsin mi?")) return;
      el.disabled = true;
      try {
        const res = await Platform.clinicAction(orgId, openId, action, note, S.user.name, action === "remake" ? { urgent: !!$("#remake-urgent")?.checked, cause: $("#remake-cause")?.value || "" } : {});
        if (action === "remake") { toast("RPT laboratuvara iletildi."); if (res) setTimeout(() => openDetail(res.id), 50); return; }
        toast({ approve: "Prova onayı laboratuvara iletildi.", revise: "Düzeltme talebi laboratuvara iletildi.", cancel: "Talep geri çekildi.", received: "Teslim onayınız iletildi." }[action]);
        if (!res) $("#detail").close();
      } catch (err) { toast(err.message); } finally { el.disabled = false; }
    }
  });
  $("#bell").addEventListener("click", (e) => {
    e.stopPropagation();
    const panel = $("#bell-panel");
    panel.hidden = !panel.hidden;
    $("#bell").setAttribute("aria-expanded", String(!panel.hidden));
  });
  document.addEventListener("click", (e) => { if (!e.target.closest(".bell-wrap")) { $("#bell-panel").hidden = true; $("#bell").setAttribute("aria-expanded", "false"); } });
  document.addEventListener("keydown", (e) => { if (e.key === "Escape" && !$("#bell-panel").hidden) { $("#bell-panel").hidden = true; $("#bell").focus(); } });
  $("#detail").addEventListener("close", () => { openId = null; });
  $("#menu-toggle").addEventListener("click", () => setMenu($("#nav-overlay").hidden));
  $("#nav-overlay").addEventListener("click", () => setMenu(false));
  document.addEventListener("change", (e) => {
    if (e.target.id === "list-doctor" || e.target.id === "ozet-doctor") { listDoctor = e.target.value; render(true); }
    if (e.target.id === "nj-files") {
      const n = e.target.files.length;
      $("#nj-files-info").textContent = n ? n + " dosya seçildi: " + [...e.target.files].map((x) => x.name).join(", ") : "STL, PLY, OBJ, fotoğraf, PDF veya ZIP · dosya başına en fazla 25 MB";
    }
    if (e.target.id === "nj-type") {
      const other = e.target.value === "__other";
      $("#nj-other").hidden = !other;
      Platform.showNoteHint("nj-hint", Platform.isImplantType(e.target.value));
      syncNjMaterial();
      if (other) $("#nj-other input").focus();
    }
  });
  document.addEventListener("input", (e) => {
    if (e.target.id === "list-search") { listQuery = e.target.value; const pos = e.target.selectionStart; render(true); const i = $("#list-search"); i.focus(); i.setSelectionRange(pos, pos); }
  });
  document.addEventListener("submit", async (e) => {
    const form = e.target;
    if (form.id === "new-job") {
      e.preventDefault();
      const f = form.elements;
      const err = $("#nj-error");
      const fail = (field, msg) => { err.textContent = msg; err.hidden = false; field.focus(); };
      if (!f.doctor.value.trim()) return fail(f.doctor, "İşi gönderen hekimi seçin veya yazın.");
      if (!f.patientCode.value.trim()) return fail(f.patientCode, "Hasta adı veya kodunu girin.");
      if (!f.type.value) return fail(f.type, "İş türünü seçin.");
      const type = f.type.value === "__other" ? f.otherType.value.trim().replace(/\s+/g, " ") : f.type.value;
      if (!type) return fail(f.otherType, "Yapılacak işi yazın.");
      if (!f.due.value) return fail(f.due, "İstenen teslim tarihini seçin.");
      if (f.due.value < todayIso()) return fail(f.due, "Teslim tarihi geçmiş bir gün olamaz.");
      if (f.trial.value && f.trial.value > f.due.value) return fail(f.trial, "Prova tarihi teslim tarihinden sonra olamaz.");
      const submit = form.querySelector('[type="submit"]');
      if (submit) submit.disabled = true;
      let job;
      try {
        job = await Platform.createJobByClinic(orgId, f.labId.value, {
          doctor: f.doctor.value.trim().replace(/\s+/g, " "), patientCode: f.patientCode.value.trim(), type, shade: f.shade.value, units: Number(f.units.value) || draftTeeth.size || null,
          impression: f.impression.value, priority: f.urgent.checked ? "acil" : "", due: f.due.value, trial: f.trial.value, temporary: f.temporary.checked, remake: f.remake.checked, material: Platform.materialsFor(type).length ? f.material.value : "", teeth: f.teeth.value.trim(), doctorNotes: f.doctorNotes.value.trim()
        }, S.user.name);
      } catch (x) { err.textContent = x.message; err.hidden = false; if (submit) submit.disabled = false; return; }
      draftTeeth.clear();
      const newFiles = [...(f.newFiles?.files || [])];
      toast("İş laboratuvara gönderildi. Kabul edildiğinde bildirim alacaksınız.");
      location.hash = "isler";
      setTimeout(() => { openDetail(job.id); if (newFiles.length) Files.upload(job.id, newFiles, $("#detail .file-progress")); }, 50);
    }
    if (form.id === "doctor-form") {
      e.preventDefault();
      const input = $("#doctor-input");
      const name = input.value.trim().replace(/\s+/g, " ");
      if (!name) return;
      try { await Platform.setDoctors(null, [...(Platform.org(orgId)?.doctors || []), name]); input.value = ""; toast(name + " eklendi."); } catch (err) { toast(err.message); }
    }
    if (form.id === "pass-form") {
      e.preventDefault();
      const f = form.elements;
      const err = $("#pass-error");
      if (f.p1.value.length < 6) { err.textContent = "Şifre en az 6 karakter olmalı."; err.hidden = false; return; }
      if (f.p1.value !== f.p2.value) { err.textContent = "Şifreler eşleşmiyor."; err.hidden = false; return; }
      Platform.setPassword(S.user, S.user.id, f.p1.value).then(() => { form.reset(); err.hidden = true; toast("Şifreniz değiştirildi."); }).catch((x) => { err.textContent = x.message; err.hidden = false; });
    }
    if (form.id === "thread-form") {
      e.preventDefault();
      const input = $("#thread-input");
      const text = input.value.trim();
      if (!text) return;
      input.value = "";
      input.blur();
      try { await Platform.clinicAction(orgId, openId, "note", text, S.user.name); toast("Not laboratuvara iletildi."); }
      catch (x) { input.value = text; toast(x.message); }
    }
  });

  Platform.onChange(() => { announceNew(); render(); });
  Files.bind({ notify: toast, afterChange: () => { if ($("#detail").open) renderDetail(); } });
  window.addEventListener("hashchange", route);
  setInterval(() => Live.tick(), 1000);
  setInterval(() => { if (!document.hidden) render(); }, 60000);
  paint();
  route();
})();
