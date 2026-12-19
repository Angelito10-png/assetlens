/**
 * Live price panel for stocks and ETFs: TradingView's free "Symbol Overview"
 * widget (price, daily change, chart). TradingView offers these widgets for any
 * public website without a key, as long as its attribution link stays visible.
 * The widget shows prices to the visitor but gives no numbers to the page, so
 * the price-based score factors still come from Alpha Vantage (visitor's key).
 */
import { el } from "./ui.js?v=59930ef";
import { t } from "./i18n.js?v=59930ef";

const SRC = "https://s3.tradingview.com/external-embedding/embed-widget-symbol-overview.js";
let shown = ""; // ticker|theme of the widget on screen, so re-renders don't reload it
let lastTicker = null;

const darkNow = () => {
  const th = document.documentElement.dataset.theme;
  return th ? th === "dark" : window.matchMedia && matchMedia("(prefers-color-scheme: dark)").matches;
};
/** TradingView writes some class shares with a dot ("BRK.B"); others plain. */
export const tvSymbol = (tk) => String(tk || "").toUpperCase().replace(/-/g, ".");

/** Show (or refresh) the live price for a ticker in the #liveQuote panel. */
export function showQuote(tk, name) {
  const box = document.getElementById("liveQuote");
  if (!box) return;
  if (tk) lastTicker = { tk, name };
  if (!lastTicker) { box.hidden = true; return; }
  const theme = darkNow() ? "dark" : "light";
  const id = `${lastTicker.tk}|${theme}`;
  box.hidden = false;
  const head = el("div", { class: "section-head" }, el("h2", {}, t("m_liveTitle")), el("span", { class: "muted", style: "font-size:.82rem" }, t("m_liveNote")));
  if (id === shown && box.querySelector(".tradingview-widget-container")) { box.firstElementChild.replaceWith(head); return; }
  shown = id;
  const sym = tvSymbol(lastTicker.tk);
  const script = document.createElement("script");
  script.type = "text/javascript";
  script.src = SRC;
  script.async = true;
  script.textContent = JSON.stringify({
    symbols: [[lastTicker.name || sym, `${sym}|1D`]],
    chartOnly: false, width: "100%", height: 260, locale: "en", colorTheme: theme, autosize: false,
    showVolume: false, showMA: false, hideDateRanges: false, hideMarketStatus: false, hideSymbolLogo: false,
    scalePosition: "right", scaleMode: "Normal", chartType: "area", isTransparent: true, noTimeScale: false,
    dateRanges: ["1d|1", "1m|30", "3m|60", "12m|1D", "60m|1W", "all|1M"],
  });
  const widget = el("div", { class: "tradingview-widget-container" },
    el("div", { class: "tradingview-widget-container__widget" }),
    el("div", { class: "tradingview-widget-copyright" },
      el("a", { href: `https://www.tradingview.com/symbols/${encodeURIComponent(sym)}/`, rel: "noopener nofollow", target: "_blank" }, t("m_liveBy"))));
  widget.appendChild(script);
  box.replaceChildren(head, widget);
}
/** Redraw in the new colours when the visitor switches theme. */
export function watchTheme() {
  document.querySelectorAll("[data-theme-btn]").forEach((b) => b.addEventListener("click", () => setTimeout(() => showQuote(), 0)));
  if (window.matchMedia) matchMedia("(prefers-color-scheme: dark)").addEventListener?.("change", () => showQuote());
}
