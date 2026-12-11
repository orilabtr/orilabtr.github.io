// İş Nerde yönetim paneli: laboratuvarlar, klinikler, hesaplar, planlar, mesajlar, yedekler.
// Yalnızca sistem yöneticisi (role: platform) açar; diğer hesaplar giriş sayfasına döner.
"use strict";
(async () => {
  const $ = (s, r = document) => r.querySelector(s);
  const esc = (v) => String(v ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
  const day = (iso) => iso ? new Date(iso).toLocaleDateString("tr-TR", { day: "numeric", month: "short", year: "numeric", timeZone: "Europe/Istanbul" }) : "—";
  const PAGES = { ozet: "Genel bakış", lablar: "Laboratuvarlar", klinikler: "Klinikler", hesaplar: "Hesaplar", planlar: "Planlar", mesajlar: "Mesajlar", yedekler: "Yedekler" };
  let query = "";

  try { await Platform.ready(); } catch { $("#view").innerHTML = '<p class="admin-empty">Sunucuya ulaşılamadı. İnternet nerde?</p>'; return; }
  const S = Platform.session();
  if (!S || S.user.role !== "platform") { location.replace("./giris.html"); return; }

  function toast(msg, bad) {
    const t = $("#toast");
    t.textContent = msg; t.hidden = false; t.classList.toggle("is-error", !!bad);
    clearTimeout(toast.timer); toast.timer = setTimeout(() => { t.hidden = true; }, 3200);
  }
  async function run(fn, ok) {
    try { await fn(); if (ok) toast(ok); render(); } catch (e) { toast(e.message, true); }
  }
  const data = () => Platform.platformData() || { labs: [], clinics: [], users: [], plans: [], messages: [] };
  const planName = (id) => data().plans.find((p) => p.id === id)?.name || id;
  const page = () => (PAGES[location.hash.slice(1)] ? location.hash.slice(1) : "ozet");
  const head = (title, extra = "") => '<section class="hero"><div><h1>' + esc(title) + "</h1></div>" + extra + "</section>";
  const search = (ph) => '<label class="search admin-search"><input type="search" id="q" placeholder="' + esc(ph) + '" value="' + esc(query) + '" aria-label="Ara"></label>';
  const match = (...vals) => !query || vals.join(" ").toLocaleLowerCase("tr-TR").includes(query.toLocaleLowerCase("tr-TR"));
  const empty = (msg) => '<p class="admin-empty">' + esc(msg) + "</p>";
  const table = (cols, rows) => '<div class="table-wrap"><table><thead><tr>' + cols.map((c) => "<th>" + c + "</th>").join("") + "</tr></thead><tbody>" + rows + "</tbody></table></div>";

  /* ---- Sayfalar ---- */
  function overview() {
    const d = data();
    const tile = (n, label, href) => '<a class="admin-tile" href="' + href + '"><b>' + n + "</b><span>" + esc(label) + "</span></a>";
    return head("Hangi lab, hangi iş, nerde?") + '<div class="admin-tiles">' +
      tile(d.labs.filter((l) => l.active).length + " / " + d.labs.length, "Aktif laboratuvar", "#lablar") + tile(d.clinics.length, "Klinik", "#klinikler") +
      tile(d.users.length, "Hesap", "#hesaplar") + tile(d.labs.reduce((s, l) => s + (l.open || 0), 0), "Açık iş", "#lablar") +
      tile(d.messages.filter((m) => !m.done).length, "Yeni mesaj", "#mesajlar") + "</div>";
  }
  function labForm(plans) {
    return '<form class="admin-form panel" id="new-lab" hidden><h2>Yeni laboratuvar</h2><div class="admin-grid">' +
      '<label>Laboratuvar adı<input name="name" required maxlength="100"></label><label>Şehir<input name="city" maxlength="60"></label>' +
      '<label>Plan<select name="plan">' + plans.map((p) => '<option value="' + p.id + '">' + esc(p.name) + "</option>").join("") + "</select></label>" +
      '<label>Telefon<input name="phone" type="tel" maxlength="16"></label><label>Yönetici adı<input name="adminName" required maxlength="80"></label>' +
      '<label>Yönetici e-postası<input name="adminEmail" type="email" required autocomplete="off"></label>' +
      '<label>İlk şifre<input name="adminPassword" type="password" required minlength="8" autocomplete="new-password"></label></div>' +
      '<div class="admin-buttons"><button class="primary" type="submit">Aç</button><button class="secondary" type="button" id="new-lab-cancel">Vazgeç</button></div></form>';
  }
  function labs() {
    const d = data();
    const rows = d.labs.filter((l) => match(l.name, l.city)).map((l) =>
      '<tr class="job-row' + (l.active ? "" : " is-off") + '"><td><span class="cell-main">' + esc(l.name) + '</span><span class="cell-sub">' + esc([l.city, "Açılış " + day(l.createdAt)].filter(Boolean).join(" · ")) + "</span></td>" +
      '<td><select data-lab-plan="' + l.id + '" aria-label="Plan">' + d.plans.map((p) => '<option value="' + p.id + '"' + (p.id === l.plan ? " selected" : "") + ">" + esc(p.name) + "</option>").join("") + "</select></td>" +
      "<td>" + l.clinics + " klinik · " + l.users + " hesap</td><td>" + l.open + " açık / " + l.jobs + " iş</td>" +
      '<td><span class="badge ' + (l.active ? "status-uretim" : "status-red") + '">' + (l.active ? "Aktif" : "Durduruldu") + "</span></td>" +
      '<td class="admin-actions"><button type="button" class="secondary small-btn" data-lab-active="' + l.id + '" data-on="' + (!l.active) + '">' + (l.active ? "Durdur" : "Aç") + "</button></td></tr>").join("");
    return head("Laboratuvarlar", '<button type="button" class="primary" id="new-lab-open">Laboratuvar aç</button>') + labForm(d.plans) +
      '<section class="panel">' + search("Laboratuvar ara") + (rows ? table(["Laboratuvar", "Plan", "Hesaplar", "İşler", "Durum", ""], rows) : empty("Lab yok, iş yok. Henüz.")) + "</section>";
  }
  function clinics() {
    const rows = data().clinics.filter((c) => match(c.name, c.labNames.join(" "))).map((c) =>
      '<tr class="job-row"><td><span class="cell-main">' + esc(c.name) + '</span><span class="cell-sub">' + esc((c.doctors || []).length + " hekim") + "</span></td><td>" + esc(c.labNames.join(", ")) + "</td><td>" + day(c.createdAt) + "</td></tr>").join("");
    return head("Klinikler") + '<section class="panel">' + search("Klinik veya laboratuvar ara") + (rows ? table(["Klinik", "Laboratuvar", "Açılış"], rows) : empty("Klinik yok. İş nerden gelecek?")) + "</section>";
  }
  function accounts() {
    const roleName = (u) => u.role === "clinic" ? "Klinik" : u.admin ? "Lab yöneticisi" : "Laboratuvar";
    const rows = data().users.filter((u) => match(u.name, u.email, u.orgName)).map((u) =>
      '<tr class="job-row' + (u.active ? "" : " is-off") + '"><td><span class="cell-main">' + esc(u.name) + '</span><span class="cell-sub">' + esc(u.email) + "</span></td><td>" + esc(u.orgName) + "</td><td>" + roleName(u) + "</td>" +
      '<td class="admin-actions"><button type="button" class="secondary small-btn" data-user-active="' + u.id + '" data-on="' + (!u.active) + '">' + (u.active ? "Kapat" : "Aç") + "</button>" +
      '<button type="button" class="secondary small-btn" data-user-pass="' + u.id + '">Şifre</button></td></tr>').join("");
    return head("Hesaplar") + '<section class="panel">' + search("Ad, e-posta veya kurum ara") + (rows ? table(["Hesap", "Kurum", "Rol", ""], rows) : empty("Hesap yok.")) + "</section>";
  }
  function plans() {
    const fields = data().plans.map((p) => '<fieldset class="admin-plan" data-plan="' + p.id + '"><legend>' + esc(p.name) + (p.clinics ? " · klinik girişi var" : " · yalnız laboratuvar") + "</legend>" +
      '<label>Ad<input name="name" value="' + esc(p.name) + '" maxlength="40"></label><label>Aylık (₺)<input name="monthly" type="number" min="0" step="50" value="' + p.monthly + '"></label>' +
      '<label>Yıllık (₺)<input name="yearly" type="number" min="0" step="100" value="' + p.yearly + '"></label></fieldset>').join("");
    return head("Planlar") + '<form class="admin-form panel" id="plans-form">' + fields + '<div class="admin-buttons"><button class="primary" type="submit">Kaydet</button></div></form>';
  }
  function messages() {
    const list = data().messages.filter((m) => match(m.name, m.email, m.phone, m.lab, m.message));
    return head("Mesajlar") + '<section class="panel">' + search("Mesajlarda ara") + (list.length ? '<ul class="admin-msgs">' + list.map((m) =>
      '<li class="' + (m.done ? "is-done" : "") + '"><div class="admin-msg-head"><b>' + esc(m.name) + "</b><span>" + esc([m.lab, m.email, m.phone].filter(Boolean).join(" · ")) + "</span><time>" + day(m.at) + "</time></div>" +
      "<p>" + esc(m.message) + '</p><button type="button" class="secondary small-btn" data-msg="' + esc(m.id) + '" data-done="' + (!m.done) + '">' + (m.done ? "Geri al" : "Tamam") + "</button></li>").join("") + "</ul>" : empty("Mesaj yok. Telefon da çalmıyor.")) + "</section>";
  }
  const backups = () => head("Yedekler", '<button type="button" class="primary" id="backup-now">Şimdi yedekle</button>') + '<section class="panel" id="backup-list">' + empty("Yükleniyor…") + "</section>";
  async function fillBackups() {
    const box = $("#backup-list");
    if (!box) return;
    try {
      const list = await Platform.backups();
      box.innerHTML = list.length ? table(["Gün", "İş", "Boyut", ""], list.map((b) =>
        '<tr class="job-row"><td>' + esc(b.day) + "</td><td>" + b.jobs + "</td><td>" + Platform.fileSize(b.size) + '</td><td><button type="button" class="secondary small-btn" data-backup="' + esc(b.day) + '">İndir</button></td></tr>').join("")) : empty("Henüz yedek yok.");
    } catch (e) { box.innerHTML = empty(e.message); }
  }

  const VIEWS = { ozet: overview, lablar: labs, klinikler: clinics, hesaplar: accounts, planlar: plans, mesajlar: messages, yedekler: backups };
  function render() {
    const p = page();
    $("#view").innerHTML = VIEWS[p]();
    $("#breadcrumb").textContent = PAGES[p];
    for (const a of document.querySelectorAll(".side-nav a")) a.classList.toggle("active", a.dataset.page === p);
    const fresh = data().messages.filter((m) => !m.done).length;
    $("#msg-count").textContent = fresh; $("#msg-count").hidden = !fresh;
    if (p === "yedekler") fillBackups();
    const q = $("#q");
    if (q && query) { q.focus(); q.setSelectionRange(query.length, query.length); }
  }
  function toggleNav(open) {
    document.body.classList.toggle("nav-open", open); $("#nav-overlay").hidden = !open; $("#menu-toggle").setAttribute("aria-expanded", String(open));
  }

  /* ---- Olaylar ---- */
  document.addEventListener("click", (e) => {
    const t = e.target.closest("button");
    if (!t) return;
    if (t.id === "new-lab-open") { $("#new-lab").hidden = false; $("#new-lab input")?.focus(); return; }
    if (t.id === "new-lab-cancel") { $("#new-lab").hidden = true; return; }
    if (t.id === "menu-toggle" || t.id === "nav-overlay") { toggleNav(!document.body.classList.contains("nav-open")); return; }
    if (t.dataset.labActive) {
      const on = t.dataset.on === "true";
      const lab = data().labs.find((l) => l.id === t.dataset.labActive);
      if (!on && !confirm(lab.name + " durdurulsun mu? Laboratuvar ve klinikleri giriş yapamaz.")) return;
      run(() => Platform.admin.updateLab(t.dataset.labActive, { active: on }), on ? "Laboratuvar açıldı. İşler yeniden yolda." : "Laboratuvar durduruldu.");
      return;
    }
    if (t.dataset.userActive) { const on = t.dataset.on === "true"; run(() => Platform.admin.user(t.dataset.userActive, { active: on }), on ? "Hesap açıldı." : "Hesap kapatıldı."); return; }
    if (t.dataset.userPass) {
      const pass = prompt("Yeni şifre (en az 8 karakter)");
      if (pass) run(() => Platform.admin.user(t.dataset.userPass, { password: pass }), "Şifre değişti.");
      return;
    }
    if (t.dataset.msg) { run(() => Platform.admin.contactDone(t.dataset.msg, t.dataset.done === "true")); return; }
    if (t.id === "backup-now") { run(() => Platform.backupNow(), "Yedek alındı."); return; }
    if (t.dataset.backup) Platform.downloadBackup(t.dataset.backup).catch((err) => toast(err.message, true));
  });
  document.addEventListener("change", (e) => {
    const s = e.target.closest("[data-lab-plan]");
    if (s) run(() => Platform.admin.updateLab(s.dataset.labPlan, { plan: s.value }), "Plan: " + planName(s.value));
  });
  let qTimer = 0;
  document.addEventListener("input", (e) => {
    if (e.target.id !== "q") return;
    clearTimeout(qTimer); qTimer = setTimeout(() => { query = e.target.value; render(); }, 150);
  });
  document.addEventListener("submit", (e) => {
    e.preventDefault();
    const f = e.target;
    if (f.id === "new-lab") {
      const form = Object.fromEntries(new FormData(f));
      run(() => Platform.admin.createLab(form), form.name + " açıldı. Artık iş nerde diye o da soracak.");
    } else if (f.id === "plans-form") {
      const list = [...f.querySelectorAll("[data-plan]")].map((fs) => ({ id: fs.dataset.plan, name: fs.querySelector('[name="name"]').value, monthly: fs.querySelector('[name="monthly"]').value, yearly: fs.querySelector('[name="yearly"]').value }));
      run(() => Platform.admin.savePlans(list), "Planlar kaydedildi.");
    }
  });
  window.addEventListener("hashchange", () => { query = ""; toggleNav(false); render(); $("#view").focus(); });
  Platform.onChange(() => {
    if (!Platform.session()) { location.replace("./giris.html"); return; }
    if (!document.querySelector("#new-lab:not([hidden]), #plans-form :focus, #q:focus")) render();
  });
  render();
})();
