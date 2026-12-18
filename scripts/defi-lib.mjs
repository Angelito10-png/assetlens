/**
 * Pure helpers for the DeFi usage snapshot (scripts/fetch-defi.mjs → defi.json).
 * Joins DefiLlama's protocol list, its fees and revenue overviews and its chain
 * list into one small record per CoinGecko id. No network here, so it is unit-tested.
 */

const num = (v) => (typeof v === "number" && isFinite(v) ? v : null);
const r0 = (v) => (v === null ? null : Math.round(v));
const add = (a, b) => (a === null ? b : b === null ? a : a + b);

/** Sum a fees/revenue overview by group key (parent protocol, else the protocol itself). */
function flowsByGroup(overview, groupOf) {
  const out = new Map();
  for (const p of (overview && overview.protocols) || []) {
    const key = groupOf(p);
    if (!key) continue;
    const prev = out.get(key) || { d30: null, y1: null };
    out.set(key, { d30: add(prev.d30, num(p.total30d)), y1: add(prev.y1, num(p.total1y)) });
  }
  return out;
}

/**
 * @param lite      DefiLlama /lite/protocols2 ({ protocols, parentProtocols })
 * @param fees      /overview/fees (dailyFees)
 * @param revenue   /overview/fees?dataType=dailyRevenue
 * @param chains    /v2/chains
 * @returns { [coingeckoId]: { name, kind, category, tvl, tvl30dAgo, fees30d, fees1y, rev30d, rev1y, slug } }
 */
export function buildDefi({ lite, fees, revenue, chains }) {
  const out = {};
  const protocols = (lite && lite.protocols) || [];
  const parents = new Map(((lite && lite.parentProtocols) || []).map((p) => [p.id, p]));
  // 1) Protocols, grouped under their parent (Uniswap V2 + V3 + V4 → Uniswap).
  const groups = new Map();
  for (const p of protocols) {
    const key = p.parentProtocol || String(p.defillamaId ?? p.id ?? p.name);
    const g = groups.get(key) || { key, tvl: null, tvl30: null, categories: new Map(), gecko: null, name: null, slug: null };
    const tvl = num(p.tvl);
    g.tvl = add(g.tvl, tvl);
    g.tvl30 = add(g.tvl30, num(p.tvlPrevMonth));
    if (tvl) g.categories.set(p.category, (g.categories.get(p.category) || 0) + tvl);
    if (!p.parentProtocol) { g.gecko = g.gecko || p.geckoId || p.gecko_id || null; g.name = g.name || p.name; }
    groups.set(key, g);
  }
  for (const g of groups.values()) {
    const parent = parents.get(g.key);
    if (parent) { g.gecko = g.gecko || parent.gecko_id || null; g.name = parent.name; }
    g.slug = String(g.name || "").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
  }
  // Fees and revenue rows carry parentProtocol too; match them to the same groups.
  const groupOf = (p) => (p.protocolType === "chain" ? null : p.parentProtocol || String(p.defillamaId ?? p.id));
  const feeG = flowsByGroup(fees, groupOf), revG = flowsByGroup(revenue, groupOf);
  for (const g of groups.values()) {
    if (!g.gecko) continue;
    const f = feeG.get(g.key) || {}, r = revG.get(g.key) || {};
    if (!(g.tvl > 1e6) && !(f.y1 > 1e5)) continue; // too small to say anything
    const category = [...g.categories.entries()].sort((a, b) => b[1] - a[1])[0]?.[0] || null;
    const rec = { name: g.name, kind: "protocol", category, tvl: r0(g.tvl), tvl30dAgo: r0(g.tvl30), fees30d: r0(f.d30 ?? null), fees1y: r0(f.y1 ?? null), rev30d: r0(r.d30 ?? null), rev1y: r0(r.y1 ?? null), slug: g.slug };
    // Two groups can share a CoinGecko id (a renamed project); keep the bigger one.
    if (!out[g.gecko] || (out[g.gecko].tvl || 0) < (rec.tvl || 0)) out[g.gecko] = rec;
  }
  // 2) Blockchains (Ether, Solana…): value locked in apps on the chain, and the fees its users pay.
  const chainFlows = (overview) => {
    const m = new Map();
    for (const p of (overview && overview.protocols) || []) if (p.protocolType === "chain") m.set(String(p.name).toLowerCase(), { d30: num(p.total30d), y1: num(p.total1y) });
    return m;
  };
  const cf = chainFlows(fees), cr = chainFlows(revenue);
  for (const c of chains || []) {
    const id = c.gecko_id;
    if (!id) continue;
    const f = cf.get(String(c.name).toLowerCase()) || {}, r = cr.get(String(c.name).toLowerCase()) || {};
    const tvl = num(c.tvl);
    if (!(tvl > 1e6) && !(f.y1 > 1e5)) continue;
    const rec = { name: c.name, kind: "chain", category: "Chain", tvl: r0(tvl), tvl30dAgo: null, fees30d: r0(f.d30 ?? null), fees1y: r0(f.y1 ?? null), rev30d: r0(r.d30 ?? null), rev1y: r0(r.y1 ?? null), slug: String(c.name) };
    // A chain's token is often also listed as a small "foundation" protocol (Sui, Arbitrum). The chain wins,
    // unless the app earns far more than the chain itself (Hyperliquid's exchange vs its L1).
    const prev = out[id];
    const replace = !prev ? true : prev.kind === "chain" ? (prev.tvl || 0) < (rec.tvl || 0) : (prev.fees1y || 0) <= 5 * (rec.fees1y || 0);
    if (replace) out[id] = rec;
  }
  return out;
}
