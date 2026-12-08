// Google Analytics 4: yalnızca tanıtım sayfasında ve ziyaretçi izin verirse yüklenir.
// Uygulama sayfalarına (hasta bilgisi içeren ekranlar) eklenmez.
(function () {
  var GA_ID = ""; // Google Analytics ölçüm kimliği, örn. "G-ABC123XYZ"
  if (!GA_ID) return;
  var KEY = "orilab-cerez";
  function load() {
    var s = document.createElement("script");
    s.async = true;
    s.src = "https://www.googletagmanager.com/gtag/js?id=" + GA_ID;
    document.head.appendChild(s);
    window.dataLayer = window.dataLayer || [];
    window.gtag = function () { window.dataLayer.push(arguments); };
    window.gtag("js", new Date());
    window.gtag("config", GA_ID);
  }
  var choice = null;
  try { choice = localStorage.getItem(KEY); } catch (e) {}
  if (choice === "evet") return load();
  if (choice === "hayir") return;
  function banner() {
    var b = document.createElement("div");
    b.setAttribute("role", "region");
    b.setAttribute("aria-label", "Çerez tercihi");
    b.style.cssText = "position:fixed;left:16px;right:16px;bottom:16px;z-index:200;max-width:560px;margin:0 auto;background:#1c2454;color:#fff;border-radius:14px;padding:16px 18px;box-shadow:0 12px 32px rgba(0,0,0,.25);font:14px/1.5 system-ui,-apple-system,'Segoe UI',sans-serif;display:flex;gap:14px;align-items:center;flex-wrap:wrap";
    b.innerHTML = '<span style="flex:1 1 260px">Siteyi geliştirmek için anonim ziyaret istatistiği (Google Analytics) çerezi kullanmak istiyoruz.</span>' +
      '<span style="display:flex;gap:8px"><button type="button" data-c="hayir" style="min-height:40px;padding:8px 14px;border-radius:10px;border:1px solid rgba(255,255,255,.4);background:transparent;color:#fff;font-weight:600;cursor:pointer">Reddet</button>' +
      '<button type="button" data-c="evet" style="min-height:40px;padding:8px 14px;border-radius:10px;border:0;background:#a593d8;color:#122532;font-weight:700;cursor:pointer">Kabul et</button></span>';
    b.addEventListener("click", function (e) {
      var c = e.target.getAttribute && e.target.getAttribute("data-c");
      if (!c) return;
      try { localStorage.setItem(KEY, c); } catch (err) {}
      b.remove();
      if (c === "evet") load();
    });
    document.body.appendChild(b);
  }
  if (document.body) banner(); else document.addEventListener("DOMContentLoaded", banner);
})();
