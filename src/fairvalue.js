/**
 * "Fair value" of a stock: a two-stage discounted cash flow (DCF) model on the
 * company's own SEC figures (markets.json), in three scenarios.
 * Pure functions, unit-tested in tests/fairvalue.test.js.
 *
 * Method, in plain words:
 *  1. Start from the cash the business produced over the last twelve months:
 *     free cash flow (operating cash flow minus capital spending). Banks and
 *     insurers use net income instead, because their cash flows mix in
 *     customers' money. In a heavy investment year (free cash flow under half
 *     of net income) the model uses the average of the two, and when free
 *     cash flow is negative while the company is profitable, net income.
 *  2. Grow that cash for 5 years at the company's recent sales growth (the
 *     average of last year's and the 3-year rate, kept between 0% and 20%),
 *     then fade the growth to 2.5% a year over the next 5 years.
 *  3. Add a terminal value for all the years after that (growth 2.5%).
 *  4. Discount everything back to today at a rate that reflects the sector's
 *     risk (7.5% for utilities and staples up to 9.5% for technology).
 *  5. Add cash and subtract debt (not for banks), divide by the number of shares.
 *  Cautious and optimistic scenarios halve or raise the growth by half and
 *  move the discount rate up or down by one point.
 */

const num = (v) => (typeof v === "number" && isFinite(v) ? v : null);
const clamp = (x, a, b) => Math.max(a, Math.min(b, x));

export const TERMINAL_GROWTH = 2.5;
export const DISCOUNT = { utilities: 7.5, staples: 7.5, health: 8.5, comm: 8.5, industrials: 8.5, materials: 8.5, energy: 9, financials: 9, realestate: 8, discretionary: 9.5, tech: 9.5 };
const DEFAULT_DISCOUNT = 9;

/**
 * Present value per share of a cash flow growing at g1 for 5 years, fading
 * linearly to the terminal rate by year 10, then a perpetuity. Rates in %.
 */
export function dcf({ cash0, g1, r, tg = TERMINAL_GROWTH, years1 = 5, years2 = 5 }) {
  const R = r / 100, TG = tg / 100;
  if (!(R > TG)) return null;
  let cf = cash0, pv = 0;
  const n = years1 + years2;
  for (let y = 1; y <= n; y++) {
    const g = y <= years1 ? g1 : g1 + ((tg - g1) * (y - years1)) / years2;
    cf *= 1 + g / 100;
    pv += cf / (1 + R) ** y;
  }
  const terminal = (cf * (1 + TG)) / (R - TG);
  return pv + terminal / (1 + R) ** n;
}

/**
 * @param c a normalised stock from markets-engine.js normalizeAsset()
 * @returns null when the filings don't allow an estimate; otherwise
 *   { ok: true, basis: "fcf" | "earnings" | "blend" | "earningsCapex", cash0, growth, discount,
 *     bear, base, bull (per share), netCash, price, upside (%, when the price is known) }
 *   or { ok: false, reason: "noFin" | "losses" | "noShares" }.
 */
export function fairValue(c, price) {
  if (!c || c.kind !== "stock") return null;
  if (!c.hasFin) return { ok: false, reason: "noFin" };
  const shares = num(c.shares);
  if (!shares) return { ok: false, reason: "noShares" };
  const fin = c.sector === "financials";
  const fcf = num(c.fcf), ni = num(c.netIncome);
  let basis, cash0;
  if (fin) { basis = "earnings"; cash0 = ni; }
  else if (fcf !== null && fcf > 0 && !(ni > 0 && fcf < 0.5 * ni)) { basis = "fcf"; cash0 = fcf; }
  else if (fcf !== null && fcf > 0) { basis = "blend"; cash0 = (fcf + ni) / 2; } // a heavy investment year: meet halfway
  else { basis = "earningsCapex"; cash0 = ni; }
  if (!(cash0 > 0)) return { ok: false, reason: "losses" };

  const growths = [num(c.revGrowth), num(c.revCagr3)].filter((x) => x !== null);
  const rawGrowth = growths.length ? growths.reduce((a, b) => a + b, 0) / growths.length : 3;
  const g = clamp(rawGrowth, 0, 20);
  const r = DISCOUNT[c.sector] ?? DEFAULT_DISCOUNT;
  const netCash = fin ? 0 : (num(c.cash) || 0) - (num(c.debt) || 0);
  const perShare = (g1, rate) => { const v = dcf({ cash0, g1, r: rate }); return v === null ? null : (v + netCash) / shares; };
  const base = perShare(g, r), bear = perShare(g * 0.5, r + 1), bull = perShare(Math.min(g * 1.5, 25), r - 1);
  if (base === null || base <= 0) return { ok: false, reason: "losses" };
  const px = num(price) ?? num(c.price);
  return {
    ok: true, basis, cash0, growth: g, rawGrowth, discount: r, terminal: TERMINAL_GROWTH,
    bear: Math.max(bear, 0), base, bull, netCash, netCashPerShare: netCash / shares, shares,
    price: px, upside: px ? (base / px - 1) * 100 : null,
  };
}

/** Where a price sits against the range: "below" the cautious value, "under" base, "over" base, "above" the optimistic value. */
export function zone(fv, price) {
  if (!fv || !fv.ok || !(price > 0)) return null;
  if (price < fv.bear) return "below";
  if (price <= fv.base) return "under";
  if (price <= fv.bull) return "over";
  return "above";
}
