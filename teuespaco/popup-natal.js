(function () {
  "use strict";
  var KEY = "teuespaco_natal_popup_2026";
  var IMAGE = "/images/uploads/1798117467807-0-download.webp";
  try { if (sessionStorage.getItem(KEY)) return; } catch (_) {}

  function showPopup() {
    if (!document.body || document.getElementById("te-popup-natal")) return;
    var overlay = document.createElement("div");
    overlay.id = "te-popup-natal";
    overlay.innerHTML = '<div class="te-popup-card" role="dialog" aria-modal="true" aria-label="Mensagem de Natal"><button class="te-popup-close" type="button" aria-label="Fechar">×</button><img class="te-popup-image" src="' + IMAGE + '" alt="Mensagem de Feliz Natal da Rádio e Jornal Teu Espaço"><div class="te-popup-count">Esta mensagem fechará em <strong>30</strong> segundos</div></div>';
    var style = document.createElement("style");
    style.textContent = '#te-popup-natal{position:fixed;inset:0;z-index:2147483000;background:rgba(0,0,0,.76);display:flex;align-items:center;justify-content:center;padding:18px;box-sizing:border-box;animation:tePopupFade .25s ease}#te-popup-natal .te-popup-card{position:relative;max-width:min(92vw,680px);max-height:92vh;background:#fff;border-radius:14px;overflow:hidden;box-shadow:0 18px 70px rgba(0,0,0,.4);display:flex;flex-direction:column}#te-popup-natal .te-popup-image{display:block;width:100%;height:auto;max-height:calc(92vh - 48px);object-fit:contain;background:#65120b}#te-popup-natal .te-popup-close{position:absolute;right:10px;top:10px;width:38px;height:38px;border:0;border-radius:50%;background:rgba(0,0,0,.72);color:#fff;font-size:29px;line-height:1;cursor:pointer;z-index:1}#te-popup-natal .te-popup-count{text-align:center;background:#fff;color:#555;font:12px/1.4 Arial,sans-serif;padding:8px}#te-popup-natal .te-popup-count strong{color:#a51c16}@keyframes tePopupFade{from{opacity:0}to{opacity:1}}@media(max-width:600px){#te-popup-natal{padding:10px}#te-popup-natal .te-popup-card{max-width:96vw;max-height:90vh}#te-popup-natal .te-popup-image{max-height:calc(90vh - 45px)}#te-popup-natal .te-popup-close{right:7px;top:7px;width:34px;height:34px}}';
    document.head.appendChild(style);
    document.body.appendChild(overlay);
    try { sessionStorage.setItem(KEY, "1"); } catch (_) {}
    var seconds = 30;
    var label = overlay.querySelector(".te-popup-count strong");
    var timer = window.setInterval(function () {
      seconds -= 1;
      if (label) label.textContent = String(seconds);
      if (seconds <= 0) close();
    }, 1000);
    function close() {
      window.clearInterval(timer);
      overlay.remove();
    }
    overlay.querySelector(".te-popup-close").addEventListener("click", close);
    overlay.addEventListener("click", function (event) { if (event.target === overlay) close(); });
    document.addEventListener("keydown", function esc(event) { if (event.key === "Escape" && document.getElementById("te-popup-natal")) { close(); document.removeEventListener("keydown", esc); } });
  }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", showPopup, { once: true });
  else showPopup();
})();