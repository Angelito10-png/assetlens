/**
 * Installable app: registers the service worker (sw.js) and, where the browser
 * offers it (Chrome, Edge, Android), shows an "Install app" button next to the
 * language and theme switches. On iPhone, Safari's Share → Add to Home Screen does the same.
 */
import { t } from "./i18n.js?v=59930ef";
import "./i18n-insights.js?v=59930ef";

if ("serviceWorker" in navigator && window.isSecureContext) {
  addEventListener("load", () => { navigator.serviceWorker.register("sw.js").catch(() => { /* the site works without it */ }); });
}

let deferred = null;
addEventListener("beforeinstallprompt", (e) => {
  e.preventDefault();
  deferred = e;
  if (document.getElementById("installBtn")) return;
  const host = document.querySelector(".toggles");
  if (!host) return;
  const b = document.createElement("button");
  b.type = "button"; b.id = "installBtn"; b.className = "ghost install-btn"; b.dataset.i18n = "install_btn";
  b.textContent = t("install_btn");
  b.addEventListener("click", async () => {
    if (!deferred) return;
    deferred.prompt();
    await deferred.userChoice.catch(() => null);
    deferred = null; b.hidden = true;
  });
  host.append(b);
});
addEventListener("appinstalled", () => { const b = document.getElementById("installBtn"); if (b) b.hidden = true; deferred = null; });
