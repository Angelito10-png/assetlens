/**
 * Raw screenshots of the live Zygos site for a promo video and social posts.
 * Runs in GitHub Actions (.github/workflows/promo.yml), which has open internet,
 * so every panel (CoinGecko, GoPlus, DefiLlama, SEC, TradingView) shows real data.
 *
 * Usage: node scripts/promo/shoot.mjs <baseUrl> <outDir>
 * Writes <outDir>/<lang>-<device>/<name>.png
 */
import { chromium } from "playwright";
import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";

const BASE = (process.argv[2] || "https://zygos-app.vercel.app").replace(/\/$/, "");
const OUT = process.argv[3] || "promo-raw";
const COIN = process.env.PROMO_COIN || "uniswap";
const STOCK = process.env.PROMO_STOCK || "AAPL";
const PROFILE_COIN = process.env.PROMO_PROFILE_COIN || "solana"; // a coin whose score moves visibly between profiles
const PORTFOLIO = "h=e:VOO:10000,e:QQQ:6000,e:BND:4000,c:bitcoin:2000";
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const log = (...a) => console.log("[promo]", ...a);

async function stockPrice(tk) {
  try {
    const r = await fetch(`https://query1.finance.yahoo.com/v8/finance/chart/${tk}?range=1d&interval=1d`, { headers: { "user-agent": "Mozilla/5.0" } });
    const px = (await r.json()).chart.result[0].meta.regularMarketPrice;
    if (px > 0) return px;
  } catch { /* try the next source */ }
  try {
    const r = await fetch(`https://stooq.com/q/l/?s=${tk.toLowerCase()}.us&f=sd2t2c&h&e=csv`);
    const close = Number((await r.text()).trim().split("\n")[1].split(",")[4]);
    return close > 0 ? close : null;
  } catch { return null; }
}

async function settle(page, sel, timeout = 60000) {
  try { await page.waitForLoadState("networkidle", { timeout: 20000 }); } catch { /* live APIs can keep a socket open */ }
  if (sel) { try { await page.waitForSelector(sel, { timeout }); } catch { log("timed out waiting for", sel, "on", page.url()); } }
  await sleep(1500);
}

// One answer per CoinGecko URL for the whole run: the four language/device passes show the same live
// numbers, and the free tier isn't asked four times (it refuses bursts from shared CI addresses).
const cgCache = new Map();
async function cacheCoinGecko(ctx) {
  await ctx.route(/api\.coingecko\.com/, async (route) => {
    const url = route.request().url();
    const hit = cgCache.get(url);
    if (hit) return route.fulfill(hit);
    for (let i = 0; i < 5; i++) {
      try {
        const r = await route.fetch();
        if (r.status() === 429) { log("429, waiting", url.slice(0, 80)); await sleep(20000); continue; }
        const res = { status: r.status(), headers: r.headers(), body: await r.body() };
        if (r.ok()) cgCache.set(url, res);
        return route.fulfill(res);
      } catch (e) { log("cg fetch", e.message); await sleep(5000); }
    }
    return route.abort();
  });
}

async function run(browser, lang, device, price) {
  const dir = join(OUT, `${lang}-${device}`);
  mkdirSync(dir, { recursive: true });
  const phone = device === "phone";
  const ctx = await browser.newContext(phone
    ? { viewport: { width: 390, height: 844 }, deviceScaleFactor: 3, isMobile: true, hasTouch: true, locale: lang === "el" ? "el-GR" : "en-US" }
    : { viewport: { width: 1440, height: 900 }, deviceScaleFactor: 2, locale: lang === "el" ? "el-GR" : "en-US" });
  // The help button floats over every panel: hide it except in the help-assistant shots
  await ctx.addInitScript(() => addEventListener("DOMContentLoaded", () => {
    if (!sessionStorage.getItem("promo-fab")) { const st = document.createElement("style"); st.textContent = ".hb-fab{display:none!important}"; document.head.append(st); }
  }));
  await cacheCoinGecko(ctx);
  const p = await ctx.newPage();
  await p.goto(BASE + "/index.html");
  await p.evaluate((l) => { localStorage.setItem("cs-theme", "light"); localStorage.setItem("cs-lang", l); }, lang);
  const q = (u) => BASE + u + (u.includes("?") ? "&" : "?") + "lang=" + lang;

  const shot = async (name, sel, opts = {}) => {
    try {
      if (sel) {
        const h = await p.$(sel);
        if (!h) { log("missing", sel, name); return; }
        await h.scrollIntoViewIfNeeded(); await sleep(300);
        await h.screenshot({ path: join(dir, name + ".png") });
      } else await p.screenshot({ path: join(dir, name + ".png"), ...opts });
      log(dir, name);
    } catch (e) { log("failed", name, e.message); }
  };
  const parts = async (prefix) => {
    const n = await p.$$eval("#result > div > *", (a) => a.length).catch(() => 0);
    for (let i = 0; i < n; i++) await shot(`${prefix}-part${i}`, `#result > div > *:nth-child(${i + 1})`);
  };
  const top = async () => { await p.evaluate(() => window.scrollTo(0, 0)); await sleep(400); };

  const PARTS = process.env.PROMO_PARTS || "all";
  const ready = async (url, sel) => { // CoinGecko's free tier can refuse a burst: wait and reload
    for (let i = 0; i < 4; i++) {
      await p.goto(url); await settle(p, sel, 40000);
      if (await p.$(sel)) return true;
      log("retrying", url); await sleep(30000);
    }
    return false;
  };

  // Profiles: the same coin under each profile
  await ready(q(`/crypto.html?coin=${PROFILE_COIN}&profile=aggressive`), "#result .scorecard"); await sleep(2000);
  for (const prof of ["aggressive", "defensive", "longterm"]) {
    await p.click(`label:has(#p-${prof})`); await sleep(1500);
    await shot(`profile-${prof}-hero`, "#result .hero");
    await shot(`profile-${prof}-card`, "#result .scorecard");
  }
  if (PARTS === "profile") { await ctx.close(); return; }

  // Home
  await p.goto(q("/index.html")); await settle(p, "#homeCards > *");
  await shot("home"); await shot("home-full", null, { fullPage: true });

  // Crypto: score, rationale, token safety, DeFi usage
  await ready(q(`/crypto.html?coin=${COIN}&profile=longterm`), "#result .scorecard");
  await sleep(4000); // GoPlus answers after the score
  await top(); await shot("crypto-top");
  await shot("crypto-full", null, { fullPage: true });
  await parts("crypto-longterm");
  await shot("crypto-card", "#result .scorecard");
  for (const prof of ["aggressive", "defensive"]) {
    await p.click(`label:has(#p-${prof})`); await sleep(1500);
    await shot(`crypto-${prof}-hero`, "#result .hero");
  }
  await p.click("label:has(#p-longterm)"); await sleep(1200);
  // Share card
  try {
    await p.click("#result .scorecard .card-actions button:last-child"); await sleep(2500);
    await shot("share-dialog", "dialog[open]");
    const src = await p.$eval("dialog[open] img", (i) => i.src).catch(() => null);
    if (src && src.startsWith("blob:")) {
      const b64 = await p.evaluate(async (u) => { const r = await fetch(u); const b = await r.arrayBuffer(); let s = ""; const a = new Uint8Array(b); for (let i = 0; i < a.length; i++) s += String.fromCharCode(a[i]); return btoa(s); }, src);
      writeFileSync(join(dir, "share-card.png"), Buffer.from(b64, "base64")); log("share-card");
    }
    await p.keyboard.press("Escape"); await sleep(500);
  } catch (e) { log("share failed", e.message); }

  // Stocks: score, fair value, live price
  await p.goto(q(`/markets.html?t=${STOCK}&profile=longterm`)); await settle(p, "#result .scorecard");
  if (price) { try { await p.fill("#fvPrice", price.toFixed(2)); await sleep(800); } catch { log("no fvPrice"); } }
  await sleep(6000); // TradingView widget
  await top(); await shot("stock-top");
  await shot("stock-full", null, { fullPage: true });
  await shot("stock-live", "#liveQuote");
  await shot("stock-fv", "#fvPanel");
  await parts("stock");

  // Portfolio
  await p.goto(q(`/portfolio.html?${PORTFOLIO}&profile=longterm`)); await settle(p, "#result > *", 90000);
  await sleep(5000);
  await top(); await shot("portfolio-top");
  await shot("portfolio-full", null, { fullPage: true });
  await parts("portfolio");

  // How to invest: DCA calculator + backtest
  await p.goto(q("/invest.html")); await settle(p, "#calcBody > *");
  await shot("invest-top"); await shot("invest-full", null, { fullPage: true });
  await shot("invest-calc", "#calc"); await shot("invest-bt", "#bt");

  // Library
  await p.goto(q("/library.html")); await settle(p, "#libList > *");
  await shot("library-top");
  await p.fill("#libQ", lang === "el" ? "μέρισμα" : "dividend"); await sleep(1200);
  await top(); await shot("library-search");

  // Help assistant
  await p.evaluate(() => sessionStorage.setItem("promo-fab", "1"));
  await ready(q(`/crypto.html?coin=${COIN}&profile=longterm`), "#result .scorecard");
  await p.click(".hb-fab"); await sleep(600);
  await p.fill(".hb-in", lang === "el" ? "Τι είναι το FDV;" : "What does FDV mean?"); await p.press(".hb-in", "Enter"); await sleep(2500);
  await shot("helper"); await shot("helper-panel", ".hb-panel");

  // Dark theme
  await p.evaluate(() => sessionStorage.removeItem("promo-fab"));
  await p.evaluate(() => localStorage.setItem("cs-theme", "dark"));
  await ready(q(`/crypto.html?coin=${COIN}&profile=longterm`), "#result .scorecard"); await sleep(3000);
  await top(); await shot("dark-crypto-top");
  await shot("dark-crypto-hero", "#result .hero");
  await p.goto(q(`/markets.html?t=${STOCK}&profile=longterm`)); await settle(p, "#result .scorecard"); await sleep(5000);
  await top(); await shot("dark-stock-top");
  await p.evaluate(() => localStorage.setItem("cs-theme", "light"));
  await ctx.close();
}

const price = await stockPrice(STOCK);
log("stock price", STOCK, price);
const browser = await chromium.launch();
try {
  const only = process.env.PROMO_ONLY; // e.g. "el-desktop" for a quick local check
  for (const lang of ["el", "en"]) for (const device of ["desktop", "phone"]) {
    if (only && only !== `${lang}-${device}`) continue;
    await run(browser, lang, device, price);
  }
} finally { await browser.close(); }
