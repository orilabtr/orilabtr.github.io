"use strict";
/* Canlı aşama görselleri: sinter fırını, CAM kazıma, tasarım, bitim, kargo vb.
   Hem klinik portalında hem laboratuvar panosunda kullanılır. Platform'a bağlıdır. */
const Live = (() => {
  const esc = (v) => String(v ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
  function fmtDuration(ms) {
    const total = Math.max(0, Math.round(ms / 60000));
    const h = Math.floor(total / 60);
    const m = total % 60;
    return h ? h + " sa " + String(m).padStart(2, "0") + " dk" : m + " dk";
  }
  const clock = (ts) => new Date(ts).toLocaleTimeString("tr-TR", { hour: "2-digit", minute: "2-digit" });
  const dayClock = (ts) => {
    const d = new Date(ts);
    const today = new Date();
    const tomorrow = new Date(); tomorrow.setDate(today.getDate() + 1);
    const prefix = d.toDateString() === today.toDateString() ? "Bugün" : d.toDateString() === tomorrow.toDateString() ? "Yarın" : d.toLocaleDateString("tr-TR", { day: "numeric", month: "short" });
    return prefix + " " + clock(ts);
  };

  const art = {
    furnace: () => '<div class="art furnace" aria-hidden="true"><div class="f-body"><div class="f-window"><div class="f-glow"></div><div class="f-crowns"><i></i><i></i><i></i></div></div><div class="f-panel"><span class="f-led"></span><span class="f-temp" data-temp></span></div></div><div class="f-heat"><i></i><i></i><i></i></div></div>',
    mill: () => '<div class="art mill" aria-hidden="true"><div class="m-spindle"><div class="m-bur"></div></div><div class="m-disc"><div class="m-cut"></div></div><div class="m-chips"><i></i><i></i><i></i><i></i></div></div>',
    design: () => '<div class="art design" aria-hidden="true"><div class="d-screen"><svg viewBox="0 0 60 50"><path class="d-path" d="M30 10c-3-1-5-4-10-3.5C12 7.5 11 16 14.5 23c2.4 5.2 2.4 13.5 6.7 14.4 3.8.9 3.4-10.8 8.8-10.8s5 11.7 8.8 10.8c4.3-.9 4.3-9.2 6.7-14.4C49 16 48 7.5 40 6.5 35 6 33 9 30 10Z"/></svg><span class="d-cursor"></span></div><div class="d-stand"></div></div>',
    print: () => '<div class="art print" aria-hidden="true"><div class="p-frame"><div class="p-head"></div><div class="p-plate"><div class="p-layer"></div></div></div></div>',
    brush: () => '<div class="art brush" aria-hidden="true"><svg viewBox="0 0 60 50"><path class="b-tooth" d="M30 10c-3-1-5-4-10-3.5C12 7.5 11 16 14.5 23c2.4 5.2 2.4 13.5 6.7 14.4 3.8.9 3.4-10.8 8.8-10.8s5 11.7 8.8 10.8c4.3-.9 4.3-9.2 6.7-14.4C49 16 48 7.5 40 6.5 35 6 33 9 30 10Z"/></svg><i class="b-spark s1"></i><i class="b-spark s2"></i><i class="b-spark s3"></i><span class="b-brush"></span></div>',
    truck: () => '<div class="art truck" aria-hidden="true"><div class="t-road"></div><div class="t-van"><span class="t-cab"></span><span class="t-w w1"></span><span class="t-w w2"></span></div></div>',
    box: () => '<div class="art box" aria-hidden="true"><div class="x-box"><span class="x-lid"></span><span class="x-tape"></span></div><i class="x-ring"></i></div>',
    check: () => '<div class="art check" aria-hidden="true"><svg viewBox="0 0 40 40"><circle cx="20" cy="20" r="16"/><path d="m12 20.5 5.5 5.5L28.5 15"/></svg></div>',
    done: () => '<div class="art check done" aria-hidden="true"><svg viewBox="0 0 40 40"><circle cx="20" cy="20" r="16"/><path d="m12 20.5 5.5 5.5L28.5 15"/></svg></div>',
    inbox: () => '<div class="art inbox" aria-hidden="true"><div class="i-tray"></div><div class="i-paper"></div></div>',
    x: () => '<div class="art check rejected" aria-hidden="true"><svg viewBox="0 0 40 40"><circle cx="20" cy="20" r="16"/><path d="m14 14 12 12M26 14 14 26"/></svg></div>'
  };

  /** Bir işin şu anki aşamasını animasyonlu kartla gösterir. */
  function widget(job, { compact = false } = {}) {
    const meta = Platform.STAGES[job.status] || { label: job.status, anim: "inbox" };
    const p = Platform.stageProgress(job);
    let detail = "";
    let progress = "";
    if (p) {
      const pct = Math.round(p.ratio * 100);
      detail = p.done ? "Süre tamamlandı · laboratuvar bir sonraki aşamaya alacak" : '<span data-remaining>Kalan ' + fmtDuration(p.remaining) + "</span>";
      progress = '<div class="live-bar" role="progressbar" aria-label="' + esc(meta.short) + ' ilerlemesi" aria-valuemin="0" aria-valuemax="100" aria-valuenow="' + pct + '"><span data-bar style="width:' + pct + '%"></span></div>';
    }
    return '<div class="live-card anim-' + meta.anim + (compact ? " compact" : "") + (p && !p.done ? " is-running" : "") + '" data-live-job="' + job.id + '">' +
      (art[meta.anim] || art.inbox)() +
      '<div class="live-copy"><span class="live-stage">' + esc(meta.label) + (p ? ' <b data-pct>%' + Math.round(p.ratio * 100) + "</b>" : "") + "</span>" +
      (job.status === "sinter" && p && !p.done ? '<span class="live-temp">Fırın sıcaklığı <b data-temp-text>' + Platform.sinterTemp(p.ratio) + " °C</b></span>" : "") +
      progress + (detail ? '<span class="live-detail">' + detail + "</span>" : "") + "</div></div>";
  }

  /** Aşama zaman çizelgesi: yalnızca laboratuvarın gerçekten geçtiği aşamalar,
      ardından belirsiz ara ve en sonda bitim tarihi. Her iş türünün aşamaları farklı olabilir. */
  function timeline(job) {
    const short = (s) => (s === "talep" ? "Talep" : Platform.STAGES[s]?.short || s);
    const steps = [];
    for (const h of job.history || []) {
      const label = short(h.status);
      if (steps.length && steps[steps.length - 1].label === label) continue;
      steps.push({ label, at: h.at });
    }
    if (!steps.length || steps[steps.length - 1].label !== short(job.status)) steps.push({ label: short(job.status) });
    const finished = job.status === "teslim" || job.status === "red";
    const day = (v) => { const d = new Date(v); return isNaN(d) ? "" : d.toLocaleDateString("tr-TR", { day: "numeric", month: "short" }); };
    const items = steps.map((s, i) => {
      const state = i < steps.length - 1 || finished ? "done" : "current";
      return '<li class="tl-' + state + '"><span class="tl-dot"></span><span class="tl-label">' + esc(s.label) + "</span>" + (s.at ? "<small>" + day(s.at) + "</small>" : "") + "</li>";
    });
    // Sonrası belli değil: başta 6-7, ilerledikçe her zaman en az 3 boş nokta kalır; bitim verilince bitime ulaşır.
    if (job.status !== "red") {
      const blanks = finished ? 0 : Math.max(3, 8 - steps.length);
      for (let i = 0; i < blanks; i++) items.push('<li class="tl-blank"><span class="tl-dot"></span><span class="tl-label">&nbsp;</span></li>');
      items.push('<li class="tl-end' + (finished ? " tl-reached" : "") + '"><span class="tl-dot"></span><span class="tl-label">Bitim</span>' + (job.due ? "<small>" + day(job.due) + "</small>" : "") + "</li>");
    }
    return '<ol class="timeline" style="grid-template-columns:repeat(' + items.length + ',minmax(52px,1fr))">' + items.join("") + "</ol>";
  }

  /** Her saniye çalışan küçük güncelleyici: kalan süre, yüzde, sıcaklık. */
  function tick(root = document) {
    for (const el of root.querySelectorAll("[data-live-job]")) {
      const job = Platform.job(el.dataset.liveJob);
      if (!job) continue;
      const p = Platform.stageProgress(job);
      if (!p) continue;
      const pct = Math.round(p.ratio * 100);
      const bar = el.querySelector("[data-bar]");
      if (bar) { bar.style.width = (p.ratio * 100).toFixed(2) + "%"; bar.parentElement.setAttribute("aria-valuenow", String(pct)); }
      const pctEl = el.querySelector("[data-pct]"); if (pctEl) pctEl.textContent = "%" + pct;
      const rem = el.querySelector("[data-remaining]"); if (rem) rem.textContent = "Kalan " + fmtDuration(p.remaining);
      const t = Platform.sinterTemp(p.ratio);
      const temp = el.querySelector("[data-temp-text]"); if (temp) temp.textContent = t + " °C";
      const disp = el.querySelector("[data-temp]"); if (disp) disp.textContent = t + "°";
      const glow = el.querySelector(".f-glow"); if (glow) glow.style.opacity = String(0.45 + 0.55 * Math.min(1, t / 1530));
    }
  }
  return { widget, timeline, tick, fmtDuration, dayClock };
})();
