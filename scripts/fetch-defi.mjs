/**
 * Build step: the DeFi usage snapshot (defi.json) the crypto page reads from its own origin.
 * Runs in GitHub Actions on every deploy. DefiLlama's data is free and open, with no key;
 * its full lists are several megabytes each, so the build boils them down to one small
 * record per CoinGecko id (deposits, fees and revenue) instead of every visitor downloading them.
 *
 * Usage: node scripts/fetch-defi.mjs <out.json>
 */
import { writeFileSync } from "node:fs";
import { buildDefi } from "./defi-lib.mjs";

const OUT = process.argv[2] || "defi.json";
const API = "https://api.llama.fi";
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function get(url, tries = 3) {
  let last;
  for (let i = 0; i < tries; i++) {
    try {
      const r = await fetch(url, { headers: { accept: "application/json" }, signal: AbortSignal.timeout(60000) });
      if (!r.ok) throw new Error(`${r.status} ${url}`);
      return await r.json();
    } catch (e) { last = e; await sleep(2000 * (i + 1)); }
  }
  throw last;
}

async function main() {
  const started = Date.now();
  const q = "excludeTotalDataChart=true&excludeTotalDataChartBreakdown=true";
  const [lite, fees, revenue, chains] = await Promise.all([
    get(`${API}/lite/protocols2?b=2`),
    get(`${API}/overview/fees?${q}`),
    get(`${API}/overview/fees?${q}&dataType=dailyRevenue`),
    get(`${API}/v2/chains`),
  ]);
  const coins = buildDefi({ lite, fees, revenue, chains });
  const n = Object.keys(coins).length;
  if (n < 50) throw new Error(`only ${n} coins matched; DefiLlama's format may have changed`);
  writeFileSync(OUT, JSON.stringify({ updated: new Date().toISOString(), source: "DefiLlama", coins }));
  console.log(`Wrote ${OUT}: ${n} coins (${Object.values(coins).filter((c) => c.kind === "chain").length} chains); ${Math.round((Date.now() - started) / 1000)}s`);
}

main().catch((e) => { console.error("DeFi snapshot failed:", e.message); process.exit(1); });
