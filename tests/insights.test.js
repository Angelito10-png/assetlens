import { test } from "node:test";
import assert from "node:assert/strict";
import * as E from "../src/engine.js";
import { pickContract, securityReport } from "../src/security.js";
import { dcf, fairValue, zone } from "../src/fairvalue.js";
import { normalizeAsset } from "../src/markets-engine.js";
import { buildDefi } from "../scripts/defi-lib.mjs";

/* ---------------- DeFi usage factor ---------------- */

const dex = {
  id: "dexcoin", name: "Dexcoin", symbol: "dex", market_cap_rank: 40, genesis_date: "2020-09-01",
  links: { repos_url: { github: ["https://github.com/dex/dex"] } },
  market_data: { current_price: { usd: 5 }, market_cap: { usd: 5e9 }, total_volume: { usd: 2e8 }, circulating_supply: 6e8, total_supply: 1e9, max_supply: 1e9 },
};
const usage = (c) => E.score(c, "longterm").factors.find((f) => f.key === "usage");

test("DeFi usage: a protocol is scored from fees, revenue, deposits and their trend", () => {
  const defi = { name: "Dex", kind: "protocol", tvl: 2.5e9, tvl30dAgo: 3e9, fees1y: 9e8, fees30d: 5e7, rev1y: 7e7, rev30d: 6e6 };
  const f = usage(E.normalize(dex, null, null, { defi, defiLoaded: true }));
  assert.ok(f.score > 4 && f.score < 8, String(f.score));
  assert.ok(!f.na);
  assert.ok(f.notes.some((n) => /fees/.test(n)));
});

test("DeFi usage: a protocol earning nothing scores low; a cheap one scores higher", () => {
  const base = { name: "Dex", kind: "protocol", tvl: 1e9, tvl30dAgo: 1e9 };
  const none = usage(E.normalize(dex, null, null, { defi: { ...base, fees1y: 0, rev1y: 0 }, defiLoaded: true })).score;
  const rich = usage(E.normalize(dex, null, null, { defi: { ...base, fees1y: 1e9, rev1y: 4e8 }, defiLoaded: true })).score;
  assert.ok(none < 4 && rich > none + 4, `${none} vs ${rich}`);
});

test("DeFi usage: coins that aren't DeFi protocols and blockchains don't count against coverage", () => {
  const plain = E.score(E.normalize(dex, null, null, { defiLoaded: true }), "longterm");
  assert.equal(plain.factors.find((f) => f.key === "usage").na, true);
  assert.ok(!plain.missing.includes(E.FACTORS.find((F) => F.key === "usage").name));
  const chain = usage(E.normalize(dex, null, null, { defi: { name: "Chain", kind: "chain", tvl: 3e10, fees1y: 2e8, rev1y: 5e7 }, defiLoaded: true }));
  assert.equal(chain.score, null);
  assert.equal(chain.na, true);
  assert.ok(chain.notes.length >= 2); // figures still shown
  // Without the snapshot (e.g. running locally) the factor is missing data, and coverage says so.
  const noFile = E.score(E.normalize(dex, null, null, {}), "longterm");
  assert.ok(noFile.missing.length >= 1);
});

test("old 7-number weight links still open; the new factor keeps the profile's weight", () => {
  const w = E.decodeWeights("10,10,10,10,10,10,10");
  assert.equal(Object.keys(w).length, 7);
  assert.equal(w.usage, undefined);
  assert.equal(E.decodeWeights(E.encodeWeights(E.PROFILES.aggressive.weights)).usage, 10);
  assert.equal(E.decodeWeights("1,2,3"), null);
});

/* ---------------- contract safety ---------------- */

test("pickContract prefers Ethereum, spots native coins and unsupported chains", () => {
  assert.deepEqual(pickContract({ "": "" }), { native: true });
  assert.deepEqual(pickContract(undefined), { native: true });
  const a = "0x1f9840a85d5af5bf1d1762f925bdaddc4201f984";
  assert.deepEqual(pickContract({ "binance-smart-chain": "0x" + "b".repeat(40), ethereum: a.toUpperCase().replace("0X", "0x") }), { chainId: "1", chain: "Ethereum", address: a });
  assert.deepEqual(pickContract({ solana: "So11111111111111111111111111111111111111112" }), { unsupported: ["solana"] });
  assert.deepEqual(pickContract({ ethereum: a }, null), { native: true }); // a chain's own coin with a bridged copy
  assert.equal(pickContract({ ethereum: a, base: "0x" + "c".repeat(40) }, "base").chain, "Base");
});

// Trimmed from GoPlus's real answer for UNI on Ethereum (2026-12-18).
const uni = {
  buy_tax: "0", sell_tax: "0", is_honeypot: "0", is_open_source: "1", is_mintable: "1", is_proxy: "0", owner_change_balance: "0", hidden_owner: "0",
  can_take_back_ownership: "0", selfdestruct: "0", transfer_pausable: "0", is_blacklisted: "0", trust_list: "1", holder_count: "410135",
  is_in_cex: { listed: "1", cex_list: ["Binance", "Coinbase"] },
  holders: [{ address: "0x1a9c8182c09f50c8318d769245bea52c32be35bc", percent: "0.262", is_locked: 0 }, { address: "0x000000000000000000000000000000000000dead", percent: "0.116", is_locked: 1 }, { address: "0x5a52e96bacdabb82fd05763e25335261b270efcb", percent: "0.035", is_locked: 0 }],
};

test("security report: a well-known token gets no cap, only a note about minting", () => {
  const r = securityReport(uni);
  assert.equal(r.cap, null);
  assert.equal(r.highCount, 0);
  assert.ok(r.checks.some((c) => c.key === "mintable" && c.level === "mid"));
  const top = r.checks.find((c) => c.key === "holders");
  assert.match(top.text, /30%/); // 26.2 + 3.5, the burn address left out
});

test("security report: a honeypot caps the score at 2, other serious findings at 4.5", () => {
  assert.equal(securityReport({ ...uni, is_honeypot: "1" }).cap, 2);
  assert.equal(securityReport({ ...uni, sell_tax: "0.6" }).cap, 2);
  assert.equal(securityReport({ ...uni, hidden_owner: "1" }).cap, 4.5);
  assert.equal(securityReport({ ...uni, sell_tax: "0.12" }).cap, 4.5);
  assert.equal(securityReport(null), null);
});

test("the score applies the contract cap and lists the findings as risk flags", () => {
  const security = securityReport({ ...uni, owner_change_balance: "1" });
  const r = E.score(E.normalize(dex, null, null, { security, defiLoaded: true }), "aggressive");
  assert.ok(r.total <= 4.5);
  assert.ok(r.caps.length === 1 || r.total < 4.5);
  assert.ok(r.flags.some(([k, txt]) => k === "high" && /balances/.test(txt)));
});

/* ---------------- fair value ---------------- */

test("dcf: no growth and no fade equals a plain perpetuity", () => {
  // cash 100 growing at the terminal rate forever, discounted at 10%: 100*1.025/(0.10-0.025)
  const v = dcf({ cash0: 100, g1: 2.5, r: 10 });
  assert.ok(Math.abs(v - (100 * 1.025) / 0.075) < 1e-6, String(v));
  assert.equal(dcf({ cash0: 100, g1: 5, r: 2 }), null); // discount below growth: no answer
});

const stockEntry = (fin, sector = "tech") => ({ t: "TEST", name: "Test Inc", sector, fin: { revenue: 1e11, netIncome: 2e10, fcf: 2.4e10, shares: 1e9, cash: 3e10, debt: 1e10, revGrowth: 8, revCagr3: 6, equity: 5e10, assets: 1e11, ...fin } });

test("fair value: free cash flow basis, net cash added, three ordered scenarios", () => {
  const c = normalizeAsset(stockEntry({}), "stock");
  const fv = fairValue(c, 300);
  assert.equal(fv.ok, true);
  assert.equal(fv.basis, "fcf");
  assert.equal(fv.growth, 7);
  assert.equal(fv.discount, 9.5);
  assert.ok(fv.bear < fv.base && fv.base < fv.bull);
  assert.equal(fv.netCashPerShare, 20);
  assert.ok(Math.abs(fv.upside - (fv.base / 300 - 1) * 100) < 1e-9);
  assert.equal(zone(fv, fv.bear - 1), "below");
  assert.equal(zone(fv, fv.bull + 1), "above");
});

test("fair value: banks use earnings, heavy investors meet halfway, loss-makers get no estimate", () => {
  const bank = fairValue(normalizeAsset(stockEntry({ fcf: -5e10 }, "financials"), "stock"));
  assert.equal(bank.basis, "earnings");
  assert.equal(bank.netCash, 0);
  assert.equal(fairValue(normalizeAsset(stockEntry({ fcf: 5e9 }), "stock")).basis, "blend");
  assert.equal(fairValue(normalizeAsset(stockEntry({ fcf: -5e9 }), "stock")).basis, "earningsCapex");
  assert.equal(fairValue(normalizeAsset(stockEntry({ fcf: -5e9, netIncome: -1e9 }), "stock")).reason, "losses");
  assert.equal(fairValue(normalizeAsset(stockEntry({ shares: null }), "stock")).reason, "noShares");
  assert.equal(fairValue(normalizeAsset(stockEntry({ revGrowth: 80, revCagr3: 60 }), "stock")).growth, 20); // growth is capped
});

/* ---------------- DefiLlama snapshot ---------------- */

test("buildDefi groups versions under the parent, adds fees and revenue, and prefers chains to foundations", () => {
  const lite = {
    protocols: [
      { name: "Dex V2", defillamaId: "1", parentProtocol: "parent#dex", category: "Dexs", tvl: 5e8, tvlPrevMonth: 6e8 },
      { name: "Dex V3", defillamaId: "2", parentProtocol: "parent#dex", category: "Dexs", tvl: 1.5e9, tvlPrevMonth: 1.4e9 },
      { name: "Lend", defillamaId: "3", geckoId: "lend", category: "Lending", tvl: 2e9, tvlPrevMonth: 2e9 },
      { name: "Tiny", defillamaId: "4", geckoId: "tiny", category: "Dexs", tvl: 1e5 },
      { name: "Chainy Foundation", defillamaId: "5", geckoId: "chainy", category: "Bridge", tvl: 3e8 },
      { name: "Perps", defillamaId: "6", geckoId: "perps", category: "Derivatives", tvl: 4e9 },
    ],
    parentProtocols: [{ id: "parent#dex", name: "Dex", gecko_id: "dex" }],
  };
  const fees = { protocols: [
    { defillamaId: "1", parentProtocol: "parent#dex", total30d: 1e6, total1y: 1e7 }, { defillamaId: "2", parentProtocol: "parent#dex", total30d: 4e6, total1y: 5e7 },
    { defillamaId: "3", total30d: 2e6, total1y: 3e7 }, { defillamaId: "5", total1y: 8e6 }, { defillamaId: "6", total1y: 9e8 },
    { protocolType: "chain", name: "Chainy", total30d: 5e5, total1y: 6e6 }, { protocolType: "chain", name: "Perps L1", total1y: 9e6 },
  ] };
  const revenue = { protocols: [{ defillamaId: "2", parentProtocol: "parent#dex", total1y: 5e6 }] };
  const chains = [{ name: "Chainy", gecko_id: "chainy", tvl: 1e9 }, { name: "Perps L1", gecko_id: "perps", tvl: 2e7 }];
  const out = buildDefi({ lite, fees, revenue, chains });
  assert.equal(out.dex.name, "Dex");
  assert.equal(out.dex.tvl, 2e9);
  assert.equal(out.dex.tvl30dAgo, 2e9);
  assert.equal(out.dex.fees1y, 6e7);
  assert.equal(out.dex.rev1y, 5e6);
  assert.equal(out.lend.category, "Lending");
  assert.equal(out.tiny, undefined); // too small
  assert.equal(out.chainy.kind, "chain"); // the chain, not its foundation
  assert.equal(out.perps.kind, "protocol"); // the exchange earns 100x its chain
});

test("every new text exists in English and Greek", async () => {
  const { INSIGHT_KEYS } = await import("../src/i18n-insights.js");
  assert.deepEqual(Object.keys(INSIGHT_KEYS.el).sort(), Object.keys(INSIGHT_KEYS.en).sort());
});
