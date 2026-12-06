"use strict";
/* İş dosyaları (tarama, fotoğraf, PDF): liste, yükleme, indirme, silme.
   Hem laboratuvar hem klinik ekranında kullanılır. Platform'a bağlıdır. */
const Files = (() => {
  const esc = (v) => String(v ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
  let notify = (msg) => alert(msg);
  let afterChange = () => {};
  const role = () => Platform.session()?.user?.role;
  const ext = (name) => (String(name).split(".").pop() || "").toUpperCase().slice(0, 4);
  const day = (iso) => { const d = new Date(iso); return isNaN(d) ? "" : d.toLocaleDateString("tr-TR", { day: "numeric", month: "short" }); };

  function item(job, f) {
    const canDelete = role() === "lab" || f.by === role();
    const img = Platform.isImage(f);
    return '<li class="file-item">' +
      '<button type="button" class="file-thumb' + (img ? " is-img" : "") + '" data-file-open="' + esc(f.key) + '" data-job-id="' + job.id + '" title="Aç">' +
      (img ? '<img alt="" data-file-thumb="' + esc(f.key) + '">' : '<span class="file-ext">' + esc(ext(f.name)) + "</span>") + "</button>" +
      '<span class="file-meta"><b title="' + esc(f.name) + '">' + esc(f.name) + "</b><small>" + Platform.fileSize(f.size || 0) + " · " + (f.by === "lab" ? "Laboratuvar" : "Klinik") + " · " + day(f.at) + "</small></span>" +
      '<span class="file-actions"><button type="button" class="text-button" data-file-dl="' + esc(f.key) + '" data-job-id="' + job.id + '">İndir</button>' +
      (canDelete ? '<button type="button" class="text-button danger" data-file-del="' + esc(f.key) + '" data-job-id="' + job.id + '">Sil</button>' : "") + "</span></li>";
  }
  /** Bir işin dosya listesi + yükleme düğmesi */
  function panel(job, { title = "Dosyalar" } = {}) {
    const files = Array.isArray(job.files) ? job.files : [];
    return '<section class="files-panel" data-files-for="' + job.id + '"><div class="files-head"><h3>' + title + (files.length ? " <span>" + files.length + "</span>" : "") + "</h3>" +
      picker('data-file-up="' + job.id + '"') + "</div>" +
      (files.length ? '<ul class="file-list">' + files.map((f) => item(job, f)).join("") + "</ul>" : '<p class="files-empty">Tarama, fotoğraf veya PDF ekleyebilirsiniz.</p>') +
      '<div class="file-progress" hidden><span></span><i><b></b></i></div></section>';
  }
  /** Dosya seçme düğmesi (yeni iş formunda da kullanılır) */
  function picker(attrs) {
    return '<label class="file-pick"><input type="file" multiple accept="' + Platform.FILE_ACCEPT + '" ' + attrs + '><span>+ Dosya ekle</span></label>';
  }
  /** Görsel küçük resimlerini yükler */
  function hydrate(root = document) {
    for (const img of root.querySelectorAll("img[data-file-thumb]:not([src])")) {
      Platform.fileBlob(img.dataset.fileThumb).then((url) => { img.src = url; }).catch(() => img.remove());
    }
  }
  const findFile = (jobId, key) => (Platform.job(Number(jobId))?.files || []).find((f) => f.key === key);

  /** Seçilen dosyaları sırayla yükler; ilerleme çubuğunu günceller */
  async function upload(jobId, fileList, progressHint) {
    const list = [...fileList];
    let ok = 0;
    // Ekran yenilenince çubuk yeniden çizilir; her seferinde güncel olanı bul
    const bar = () => document.querySelector('.files-panel[data-files-for="' + jobId + '"] .file-progress') || (progressHint?.isConnected ? progressHint : null);
    let progressEl = null;
    for (const [i, file] of list.entries()) {
      progressEl = bar();
      if (progressEl) { progressEl.hidden = false; progressEl.querySelector("span").textContent = (list.length > 1 ? (i + 1) + "/" + list.length + " · " : "") + file.name; }
      try {
        await Platform.uploadFile(jobId, file, (r) => { const el = bar(); if (el) { el.hidden = false; el.querySelector("b").style.width = Math.round(r * 100) + "%"; } });
        ok++;
      } catch (e) { notify(e.message); }
    }
    progressEl = bar(); if (progressEl) progressEl.hidden = true;
    if (ok) notify(ok === 1 ? "Dosya eklendi." : ok + " dosya eklendi.");
    afterChange(jobId);
    return ok;
  }

  function bind(options = {}) {
    if (options.notify) notify = options.notify;
    if (options.afterChange) afterChange = options.afterChange;
    document.addEventListener("change", (e) => {
      const input = e.target.closest("input[data-file-up]");
      if (!input || !input.files.length) return;
      const progress = input.closest(".files-panel")?.querySelector(".file-progress");
      const files = [...input.files];
      input.value = "";
      upload(input.dataset.fileUp, files, progress);
    });
    document.addEventListener("click", async (e) => {
      const el = e.target.closest("[data-file-dl], [data-file-del], [data-file-open]");
      if (!el) return;
      e.preventDefault();
      const f = findFile(el.dataset.jobId, el.dataset.fileDl || el.dataset.fileDel || el.dataset.fileOpen);
      if (!f) return;
      try {
        if (el.dataset.fileDel) {
          if (!confirm(f.name + " silinsin mi?")) return;
          await Platform.deleteFile(Number(el.dataset.jobId), f.key);
          notify("Dosya silindi.");
          afterChange(el.dataset.jobId);
        } else if (el.dataset.fileOpen && Platform.isImage(f)) {
          const url = await Platform.fileBlob(f.key);
          const w = window.open("", "_blank");
          if (w) { w.document.title = f.name; w.document.body.style.cssText = "margin:0;background:#111;display:grid;place-items:center;min-height:100vh"; const im = w.document.createElement("img"); im.src = url; im.style.cssText = "max-width:100%;max-height:100vh"; w.document.body.appendChild(im); }
          else await Platform.downloadFile(f);
        } else {
          el.disabled = true;
          await Platform.downloadFile(f);
          el.disabled = false;
        }
      } catch (err) { el.disabled = false; notify(err.message); }
    });
  }
  return { panel, picker, hydrate, upload, bind };
})();
