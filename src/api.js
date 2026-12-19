/**
 * Data access: CoinGecko (market data) and GitHub (development activity).
 * Both public APIs allow browser calls without a key. Responses are cached in
 * sessionStorage so switching profiles or revisiting a coin costs no requests.
 */

const CG = "https://api.coingecko.com/api/v3";
const GH = "https://api.github.com";

export class ApiError extends Error {
  constructor(kind, message, retryAfter) {
    super(message);
    this.kind = kind; // "rate_limit" | "not_found" | "network" | "http"
    this.retryAfter = retryAfter || null;
  }
}

const cache = {
  get(key, maxAgeMs) {
    try {
      const hit = JSON.parse(sessionStorage.getItem(key) || "null");
      if (hit && Date.now() - hit.t < maxAgeMs) return hit.v;
    } catch { /* storage unavailable */ }
    return undefined;
  },
  set(key, v) {
    try { sessionStorage.setItem(key, JSON.stringify({ t: Date.now(), v })); } catch { /* quota or blocked */ }
  },
};

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function getJson(url, { maxAgeMs = 60_000, allow202 = false } = {}) {
  const cached = cache.get(url, maxAgeMs);
  if (cached !== undefined) return cached;
  try {
    return await fetchJson(url, allow202);
  } catch (e) {
    // If the live call fails, an older copy from this visit is better than an error.
    const stale = cache.get(url, 24 * 3600_000);
    if (stale !== undefined && e instanceof ApiError && (e.kind === "rate_limit" || e.kind === "network")) return stale;
    throw e;
  }
}

async function fetchJson(url, allow202) {
  let res;
  // The free CoinGecko API answers "too many requests" without the header browsers need to read it,
  // so a rate limit shows up as a failed request. While the browser is online, wait and try again
  // (2 s, then 6 s) before giving up, and then call it what it most likely is: a busy free API.
  for (let attempt = 0; ; attempt++) {
    try {
      res = await fetch(url, { headers: { Accept: "application/json" } });
      break;
    } catch {
      const online = typeof navigator === "undefined" || navigator.onLine !== false;
      if (!online) throw new ApiError("network", "Network error. Check your connection and try again.");
      if (attempt >= 2) throw new ApiError("rate_limit", "Rate limit reached.", 60);
      await sleep(attempt === 0 ? 2000 : 6000);
    }
  }
  if (res.status === 202 && allow202) return null; // GitHub is still computing stats
  if (res.status === 429 || (res.status === 403 && res.headers.get("x-ratelimit-remaining") === "0")) {
    const reset = Number(res.headers.get("x-ratelimit-reset"));
    const retry = Number(res.headers.get("retry-after")) || (reset ? Math.max(0, reset - Date.now() / 1000) : 60);
    throw new ApiError("rate_limit", "Rate limit reached.", retry);
  }
  if (res.status === 404) throw new ApiError("not_found", "Not found.");
  if (!res.ok) throw new ApiError("http", `Request failed (${res.status}).`);
  const json = await res.json();
  cache.set(url, json);
  return json;
}

/* ---------------- CoinGecko ---------------- */

export function topCoins() {
  return getJson(`${CG}/coins/markets?vs_currency=usd&order=market_cap_desc&per_page=250&page=1&sparkline=false&price_change_percentage=7d,30d,1y`, { maxAgeMs: 10 * 60_000 });
}

export function coinInfo(id) {
  return getJson(`${CG}/coins/${encodeURIComponent(id)}?localization=false&tickers=false&market_data=true&community_data=true&developer_data=true&sparkline=false`, { maxAgeMs: 60_000 });
}

export async function searchCoins(query) {
  const r = await getJson(`${CG}/search?query=${encodeURIComponent(query)}`, { maxAgeMs: 10 * 60_000 });
  return (r.coins || []).slice(0, 10).map((c) => ({ id: c.id, name: c.name, symbol: c.symbol, rank: c.market_cap_rank }));
}

/* ---------------- GitHub ---------------- */

/** Parse "https://github.com/owner[/repo]" into { owner, repo? }. */
export function parseGithubUrl(url) {
  const m = /^https?:\/\/(?:www\.)?github\.com\/([^/?#]+)(?:\/([^/?#]+))?/i.exec(url || "");
  if (!m) return null;
  return { owner: m[1], repo: m[2] ? m[2].replace(/\.git$/, "") : null };
}

/** Number of contributors, read from the pagination header with per_page=1 (capped by GitHub at 500 for large repos). */
async function contributorCount(full) {
  const key = `${GH}/repos/${full}/contributors#count`;
  const cached = cache.get(key, 6 * 3600_000);
  if (cached !== undefined) return cached;
  const res = await fetch(`${GH}/repos/${full}/contributors?per_page=1&anon=1`);
  if (!res.ok) return null;
  const link = res.headers.get("link") || "";
  const m = /[?&]page=(\d+)>;\s*rel="last"/.exec(link);
  const n = m ? Number(m[1]) : (await res.json()).length;
  cache.set(key, n);
  return n;
}

/**
 * Development activity for a coin, from the first GitHub link CoinGecko lists.
 * Costs 3-4 unauthenticated requests (GitHub allows 60 per hour per visitor).
 * Resolves null when the coin lists no GitHub link.
 */
export async function githubActivity(repoUrls) {
  const target = (repoUrls || []).map(parseGithubUrl).find(Boolean);
  if (!target) return null;
  let full = target.repo ? `${target.owner}/${target.repo}` : null;
  if (!full) {
    // Organisation link only: use its most-starred repository.
    const s = await getJson(`${GH}/search/repositories?q=${encodeURIComponent("org:" + target.owner)}&sort=stars&order=desc&per_page=1`, { maxAgeMs: 6 * 3600_000 });
    if (!s.items || !s.items.length) return null;
    full = s.items[0].full_name;
  }
  const repo = await getJson(`${GH}/repos/${full}`, { maxAgeMs: 3600_000 });
  const [participation, contributors] = await Promise.all([
    getJson(`${GH}/repos/${full}/stats/participation`, { maxAgeMs: 3600_000, allow202: true }).catch(() => null),
    contributorCount(full).catch(() => null),
  ]);
  const weeks = participation && Array.isArray(participation.all) ? participation.all : null;
  return {
    repo: repo.full_name,
    url: repo.html_url,
    stars: repo.stargazers_count,
    forks: repo.forks_count,
    daysSincePush: repo.pushed_at ? (Date.now() - new Date(repo.pushed_at).getTime()) / 864e5 : null,
    commits4w: weeks ? weeks.slice(-4).reduce((a, b) => a + b, 0) : null,
    commits52w: weeks ? weeks.reduce((a, b) => a + b, 0) : null,
    contributors,
  };
}

/* ---------------- News (same-origin file built every 3 hours by GitHub Actions) ---------------- */

/** Headlines per coin id, or null when the file is missing (e.g. when running locally). */
export async function newsFeed() {
  try {
    const res = await fetch("news.json", { cache: "no-cache" });
    if (!res.ok) return null;
    const json = await res.json();
    return json && typeof json.coins === "object" ? json : null;
  } catch { return null; }
}

/** Current market rows for specific coins, in one request (used by the watchlist). */
export function marketsFor(ids) {
  if (!ids.length) return Promise.resolve([]);
  return getJson(`${CG}/coins/markets?vs_currency=usd&ids=${ids.map(encodeURIComponent).join(",")}&sparkline=false&price_change_percentage=7d,30d,1y`, { maxAgeMs: 2 * 60_000 });
}

/** Top coins in one CoinGecko category (one request, cached 10 minutes). */
export function categoryCoins(categoryId, perPage = 50) {
  return getJson(`${CG}/coins/markets?vs_currency=usd&category=${encodeURIComponent(categoryId)}&order=market_cap_desc&per_page=${perPage}&page=1&sparkline=false&price_change_percentage=7d,30d,1y`, { maxAgeMs: 10 * 60_000 });
}

/** Daily prices for the last year (the keyless API's limit), for the portfolio analyst's correlations. */
export function coinChart(id) {
  return getJson(`${CG}/coins/${encodeURIComponent(id)}/market_chart?vs_currency=usd&days=365&interval=daily`, { maxAgeMs: 6 * 3600_000 });
}

/** Total crypto market cap and Bitcoin dominance. One call, cached 5 minutes. */
export function globalMarket() {
  return getJson(`${CG}/global`, { maxAgeMs: 5 * 60_000 });
}

/* ---------------- Fear & Greed (alternative.me, free, no key) ---------------- */

export function fearGreed() {
  return getJson("https://api.alternative.me/fng/?limit=1", { maxAgeMs: 30 * 60_000 });
}

/* ---------------- DeFi usage (same-origin file built from DefiLlama by GitHub Actions) ---------------- */

let defiPromise = null;
/** { updated, coins: { [coingeckoId]: record } }, or null when the file is missing (e.g. when running locally). Loaded once per page. */
export function defiSnapshot() {
  if (!defiPromise) {
    defiPromise = fetch("defi.json", { cache: "no-cache" })
      .then((r) => (r.ok ? r.json() : null))
      .then((j) => (j && typeof j.coins === "object" ? j : null))
      .catch(() => null);
  }
  return defiPromise;
}

/* ---------------- Contract safety (GoPlus Security, free, no key) ---------------- */

/** GoPlus's token_security record for one contract, or null when GoPlus has none. Cached for 6 hours. */
export async function tokenSecurity(chainId, address) {
  if (!/^\d+$/.test(String(chainId)) || !/^0x[0-9a-f]{40}$/.test(address)) return null;
  const url = `https://api.gopluslabs.io/api/v1/token_security/${chainId}?contract_addresses=${address}`;
  const j = await getJson(url, { maxAgeMs: 6 * 3600_000 });
  if (!j || j.code !== 1 || !j.result) {
    try { sessionStorage.removeItem(url); } catch { /* storage unavailable */ } // don't keep an error answer
    throw new ApiError("http", (j && j.message) || "GoPlus error");
  }
  const r = j.result[address];
  return r && Object.keys(r).length ? r : null;
}
