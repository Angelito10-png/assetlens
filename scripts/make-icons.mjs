/**
 * Draws the app icons and the link-preview image (icons/*.png) in a headless browser.
 * Run once after changing the brand: node scripts/make-icons.mjs
 * (needs Playwright with Chromium; the PNGs are committed, so the site build doesn't run this).
 */
import { chromium } from "playwright";
import { mkdirSync } from "node:fs";
import { fileURLToPath } from "node:url";

const root = fileURLToPath(new URL("..", import.meta.url));
const font = (f) => `url(file://${root}fonts/${f})`;
const MARK = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64"><rect x="2" y="2" width="60" height="60" rx="8" fill="#1a1814"/><g fill="none" stroke="#f2ede3" stroke-width="3.4" stroke-linecap="round" stroke-linejoin="round"><path d="M32 14v32M23 48h18M12 20h40"/><path d="M12 20 7.5 33M12 20l4.5 13M52 20l-4.5 13M52 20l4.5 13" stroke-width="2.2"/></g><path fill="#2a3d9e" d="M6 33h12a6 6 0 0 1-12 0zM46 33h12a6 6 0 0 1-12 0z"/><circle cx="32" cy="13" r="3.4" fill="#2a3d9e"/></svg>`;
// the balance alone, for icons whose whole square is the dark tile
const GLYPH = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="2 2 60 60"><g fill="none" stroke="#f2ede3" stroke-width="3.4" stroke-linecap="round" stroke-linejoin="round"><path d="M32 14v32M23 48h18M12 20h40"/><path d="M12 20 7.5 33M12 20l4.5 13M52 20l-4.5 13M52 20l4.5 13" stroke-width="2.2"/></g><path fill="#2a3d9e" d="M6 33h12a6 6 0 0 1-12 0zM46 33h12a6 6 0 0 1-12 0z"/><circle cx="32" cy="13" r="3.4" fill="#2a3d9e"/></svg>`;
const FONTS = `
@font-face { font-family: Literata; font-weight: 200 900; src: ${font("literata-latin-wght-normal.woff2")}; }
@font-face { font-family: Commissioner; font-weight: 100 900; src: ${font("commissioner-latin-wght-normal.woff2")}; }
@font-face { font-family: JBM; font-weight: 100 800; src: ${font("jetbrains-mono-latin-wght-normal.woff2")}; }
* { margin: 0; box-sizing: border-box; } body { background: #f2ede3; }`;

// full-bleed dark square with the balance inside (the platform rounds the corners)
const icon = (size, pad) => `<style>${FONTS} body { width:${size}px; height:${size}px; display:grid; place-items:center; background:#1a1814; }</style>
<div style="width:${size - 2 * pad}px;height:${size - 2 * pad}px">${GLYPH.replace("<svg ", '<svg width="100%" height="100%" ')}</div>`;

const og = `<style>${FONTS}
body { width:1200px; height:630px; padding:32px; font-family: Commissioner, sans-serif; color:#1a1814; }
.card { height:100%; background:#fbf8f2; border:2px solid #d8cfbe; border-radius:6px; padding:56px 64px; display:grid; grid-template-rows:auto 1fr auto; }
.brand { display:flex; align-items:center; gap:18px; font-family: Literata, serif; font-size:44px; font-weight:600; }
.brand svg { width:60px; height:60px; }
h1 { font-family: Literata, serif; font-weight:600; font-size:62px; line-height:1.08; letter-spacing:-.01em; max-width:700px; margin-top:44px; }
p.sub { font-size:27px; color:#5d574c; margin-top:20px; max-width:700px; line-height:1.35; }
.row { display:flex; gap:14px; align-items:center; border-top:1px solid #d8cfbe; padding-top:24px; }
.chip { white-space:nowrap; font-family: JBM, monospace; font-size:19px; font-weight:500; padding:8px 14px; border-radius:4px; background:#e2e5f3; color:#2a3d9e; }
.url { white-space:nowrap; margin-left:auto; font-family: JBM, monospace; font-size:22px; font-weight:600; color:#2a3d9e; }
.dial { position:absolute; right:110px; top:150px; width:230px; height:230px; border-radius:50%; background: conic-gradient(#1d6b3a 0 74%, #ece6da 74% 100%); display:grid; place-items:center; }
.dial div { width:182px; height:182px; border-radius:50%; background:#fbf8f2; display:flex; flex-direction:column; align-items:center; justify-content:center; font-family: Literata, serif; font-size:76px; font-weight:700; line-height:1; }
.dial small { font-family: JBM, monospace; font-size:20px; color:#5d574c; font-weight:500; margin-top:8px; }
</style>
<div class="card">
  <div class="brand">${MARK}Zygos</div>
  <div><h1>Understand an investment before you make it.</h1>
  <p class="sub">A 1&#8211;10 score for crypto, US stocks and ETFs, tuned to your investor profile, with every factor explained.</p></div>
  <div class="row"><span class="chip">Crypto</span><span class="chip">Stocks &amp; ETFs</span><span class="chip">Portfolio</span><span class="chip">Fair value</span><span class="url">zygos-app.vercel.app</span></div>
</div>
<div class="dial"><div>7.4<small>/ 10</small></div></div>`;

mkdirSync(`${root}icons`, { recursive: true });
const browser = await chromium.launch();
const shot = async (html, w, h, out) => {
  const page = await browser.newPage({ viewport: { width: w, height: h }, deviceScaleFactor: 1 });
  await page.setContent(html, { waitUntil: "load" });
  await page.evaluate(() => document.fonts.ready);
  await page.screenshot({ path: `${root}icons/${out}`, clip: { x: 0, y: 0, width: w, height: h } });
  await page.close();
  console.log("wrote icons/" + out);
};
await shot(icon(192, 26), 192, 192, "icon-192.png");
await shot(icon(512, 70), 512, 512, "icon-512.png");
await shot(icon(512, 120), 512, 512, "icon-maskable-512.png"); // the mark inside the maskable safe zone
await shot(icon(180, 24), 180, 180, "apple-touch-icon.png");
await shot(og, 1200, 630, "og.png");
await browser.close();
