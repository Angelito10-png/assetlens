/**
 * Zygos service worker: makes the site installable and quick to reopen.
 * - Pages and data files (*.json): network first, the saved copy when offline.
 * - Versioned code, styles, fonts and icons: saved copy first (their URLs change with every release).
 * - Other sites (CoinGecko, GitHub, GoPlus, Supabase…) are never touched: always live.
 * The deploy stamps the release into VERSION, so each release gets a fresh cache and old ones are deleted.
 */
const VERSION = "59930ef";
const CACHE = "zygos-" + VERSION;
const CORE = ["./", "index.html", "crypto.html", "markets.html", "portfolio.html", "invest.html", "library.html", "styles.css?v=" + VERSION, "manifest.webmanifest", "icons/icon-192.png"];

self.addEventListener("install", (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(CORE)).then(() => self.skipWaiting()));
});

self.addEventListener("activate", (e) => {
  e.waitUntil(caches.keys().then((keys) => Promise.all(keys.filter((k) => k.startsWith("zygos-") && k !== CACHE).map((k) => caches.delete(k)))).then(() => self.clients.claim()));
});

async function networkFirst(req) {
  const cache = await caches.open(CACHE);
  try {
    const res = await fetch(req);
    if (res.ok) cache.put(req, res.clone());
    return res;
  } catch (err) {
    const hit = (await cache.match(req, { ignoreSearch: req.mode === "navigate" })) || (req.mode === "navigate" ? await cache.match("./") : null);
    if (hit) return hit;
    throw err;
  }
}

async function cacheFirst(req) {
  const cache = await caches.open(CACHE);
  const hit = await cache.match(req);
  if (hit) return hit;
  const res = await fetch(req);
  if (res.ok) cache.put(req, res.clone());
  return res;
}

self.addEventListener("fetch", (e) => {
  const req = e.request;
  if (req.method !== "GET") return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return; // live third-party data stays live
  if (req.mode === "navigate" || url.pathname.endsWith(".json") || url.pathname.endsWith(".html")) { e.respondWith(networkFirst(req)); return; }
  if (/\.(js|css|woff2|png|svg|webmanifest)$/.test(url.pathname)) e.respondWith(cacheFirst(req));
});
