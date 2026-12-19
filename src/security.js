/**
 * Token contract safety checks from GoPlus Security's free token API
 * (https://api.gopluslabs.io, no key, browser calls allowed).
 * Pure functions: picking the contract to check and turning GoPlus's answer
 * into checks, flags and a score cap. Unit-tested in tests/security.test.js.
 */
import { t } from "./i18n.js?v=59930ef";
import "./i18n-insights.js?v=59930ef";

/** CoinGecko platform id → GoPlus chain id, in the order we prefer to check them. */
export const GOPLUS_CHAINS = [
  ["ethereum", "1", "Ethereum"],
  ["binance-smart-chain", "56", "BNB Chain"],
  ["base", "8453", "Base"],
  ["arbitrum-one", "42161", "Arbitrum"],
  ["polygon-pos", "137", "Polygon"],
  ["optimistic-ethereum", "10", "Optimism"],
  ["avalanche", "43114", "Avalanche"],
  ["linea", "59144", "Linea"],
  ["zksync", "324", "zkSync Era"],
  ["scroll", "534352", "Scroll"],
  ["mantle", "5000", "Mantle"],
  ["fantom", "250", "Fantom"],
  ["cronos", "25", "Cronos"],
];

const isAddr = (a) => typeof a === "string" && /^0x[0-9a-fA-F]{40}$/.test(a.trim());

/**
 * The token contract to check, from CoinGecko's `platforms` map and `asset_platform_id`.
 * A coin whose asset_platform_id is null is its blockchain's own currency, even when bridged copies exist elsewhere.
 * Returns { chainId, chain, address } for a supported EVM chain,
 * { native: true } for a coin with no token contract (Bitcoin, Ether, Solana…),
 * or { unsupported: [platform ids] } when the token only lives on chains GoPlus's free API doesn't cover here.
 */
export function pickContract(platforms, home) {
  const p = platforms && typeof platforms === "object" ? platforms : {};
  const entries = Object.entries(p).filter(([k, v]) => k && typeof v === "string" && v.trim());
  if (!entries.length || home === null) return { native: true };
  const order = home ? [...GOPLUS_CHAINS.filter((x) => x[0] === home), ...GOPLUS_CHAINS.filter((x) => x[0] !== home)] : GOPLUS_CHAINS;
  for (const [cg, id, name] of order) {
    const a = p[cg];
    if (isAddr(a)) return { chainId: id, chain: name, address: a.trim().toLowerCase() };
  }
  return { unsupported: entries.map(([k]) => k) };
}

const flag = (v) => v === "1" || v === 1 || v === true;
const pct = (v) => { const n = Number(v); return Number.isFinite(n) ? n * 100 : null; };
const BURN = /^0x0{40}$|^0x0{36}dead$|^0x0{39}1$/i;

/**
 * GoPlus token_security result for one contract → a report.
 * checks: [{ key, level: "ok" | "info" | "mid" | "high", text }]
 * cap: the highest total score the coin can get (null when nothing is serious enough to cap it).
 */
export function securityReport(r) {
  if (!r || typeof r !== "object") return null;
  const checks = [];
  const add = (key, level, text) => checks.push({ key, level, text });
  const buy = pct(r.buy_tax), sell = pct(r.sell_tax);

  if (flag(r.is_honeypot) || flag(r.cannot_sell_all)) add("honeypot", "high", t("sec_honeypot"));
  else if (r.is_honeypot === "0") add("honeypot", "ok", t("sec_sellable"));
  if (flag(r.cannot_buy)) add("cannotBuy", "high", t("sec_cannotBuy"));

  const tax = Math.max(buy ?? 0, sell ?? 0);
  if (tax >= 10) add("tax", "high", t("sec_taxHigh", (buy ?? 0).toFixed(0), (sell ?? 0).toFixed(0)));
  else if (tax > 0.5) add("tax", "mid", t("sec_taxSome", (buy ?? 0).toFixed(1), (sell ?? 0).toFixed(1)));
  else if (buy !== null || sell !== null) add("tax", "ok", t("sec_taxNone"));

  if (r.is_open_source === "0") add("openSource", "high", t("sec_closedSource"));
  else if (flag(r.is_open_source)) add("openSource", "ok", t("sec_openSource"));

  if (flag(r.owner_change_balance)) add("ownerBalance", "high", t("sec_ownerBalance"));
  if (flag(r.hidden_owner)) add("hiddenOwner", "high", t("sec_hiddenOwner"));
  if (flag(r.can_take_back_ownership)) add("takeBack", "high", t("sec_takeBack"));
  if (flag(r.selfdestruct)) add("selfdestruct", "high", t("sec_selfdestruct"));
  if (flag(r.honeypot_with_same_creator)) add("creatorHoneypot", "high", t("sec_creatorHoneypot"));

  if (flag(r.is_mintable)) add("mintable", "mid", t("sec_mintable"));
  if (flag(r.transfer_pausable)) add("pausable", "mid", t("sec_pausable"));
  if (flag(r.is_blacklisted)) add("blacklist", "mid", t("sec_blacklist"));
  if (flag(r.slippage_modifiable) || flag(r.personal_slippage_modifiable)) add("taxChange", "mid", t("sec_taxChange"));
  if (flag(r.is_proxy)) add("proxy", "info", t("sec_proxy"));
  if (flag(r.trading_cooldown)) add("cooldown", "mid", t("sec_cooldown"));

  // How much of the supply the 10 biggest wallets hold, leaving out burn addresses and locked balances.
  const holders = Array.isArray(r.holders) ? r.holders : [];
  if (holders.length) {
    const top = holders.filter((h) => !flag(h.is_locked) && !BURN.test(String(h.address || ""))).slice(0, 10).reduce((s, h) => s + (pct(h.percent) || 0), 0);
    add("holders", top > 80 ? "mid" : "info", t("sec_top10", Math.min(top, 100).toFixed(0)));
  }
  const n = Number(r.holder_count);
  if (Number.isFinite(n) && n > 0) add("holderCount", n < 500 ? "mid" : "info", t("sec_holderCount", n));
  if (r.is_in_cex && flag(r.is_in_cex.listed) && Array.isArray(r.is_in_cex.cex_list) && r.is_in_cex.cex_list.length) add("cex", "ok", t("sec_cex", r.is_in_cex.cex_list.slice(0, 4).join(", ")));
  if (flag(r.trust_list)) add("trusted", "ok", t("sec_trusted"));

  const has = (k) => checks.some((c) => c.key === k && c.level === "high");
  const severe = has("honeypot") || has("cannotBuy") || (sell !== null && sell >= 50);
  const high = checks.filter((c) => c.level === "high").length;
  const cap = severe ? 2 : high ? 4.5 : null;
  return { checks, cap, highCount: high, midCount: checks.filter((c) => c.level === "mid").length, trusted: flag(r.trust_list) };
}
