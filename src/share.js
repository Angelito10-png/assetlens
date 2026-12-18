/**
 * "Share" for a score: draws a 1200×630 card (the size LinkedIn and X show best)
 * on a canvas, then offers the phone's share sheet, a download and a copy of the link.
 * Everything runs in the browser; nothing is uploaded.
 */
import { t } from "./i18n.js?v=__V__";
import "./i18n-insights.js?v=__V__";

const W = 1200, H = 630;
const C = { bg: "#f2ede3", surface: "#fbf8f2", ink: "#1a1814", muted: "#5d574c", line: "#d8cfbe", accent: "#2a3d9e", good: "#1d6b3a", mid: "#855508", bad: "#a3302a", goodSoft: "#dcecdf", midSoft: "#f3e6cc", badSoft: "#f4ddd6", sunk: "#ece6da" };
const tone = (vKey) => (vKey === "strong" || vKey === "good" ? [C.good, C.goodSoft] : vKey === "mixed" ? [C.mid, C.midSoft] : [C.bad, C.badSoft]);
const SERIF = '"Literata", Georgia, serif', SANS = '"Commissioner", "Segoe UI", system-ui, sans-serif', MONO = '"JetBrains Mono", ui-monospace, monospace';

async function fontsReady() {
  if (!document.fonts) return;
  const sample = "AaΑα0";
  await Promise.all([`600 64px ${SERIF}`, `700 150px ${SERIF}`, `500 28px ${SANS}`, `700 28px ${SANS}`, `500 22px ${MONO}`].map((f) => document.fonts.load(f, sample).catch(() => null)));
}

/** Fit text into maxW by shrinking the font size. */
function fitFont(ctx, text, weight, size, family, maxW, min = 16) {
  let s = size;
  ctx.font = `${weight} ${s}px ${family}`;
  while (ctx.measureText(text).width > maxW && s > min) { s -= 1; ctx.font = `${weight} ${s}px ${family}`; }
}

function mark(ctx, x, y, s) {
  // The Zygos balance-scale mark, from the favicon's 24×24 drawing.
  ctx.save(); ctx.translate(x, y); ctx.scale(s / 24, s / 24);
  ctx.strokeStyle = C.ink; ctx.lineWidth = 2; ctx.lineCap = "round"; ctx.lineJoin = "round";
  ctx.stroke(new Path2D("M12 3.5v16M7.5 20.5h9M3.5 7h17M3.5 7 1.5 13M3.5 7l2 6M20.5 7l-2 6M20.5 7l2 6"));
  ctx.fillStyle = C.accent;
  ctx.fill(new Path2D("M1 13h5a2.5 2.5 0 0 1-5 0zM18 13h5a2.5 2.5 0 0 1-5 0z"));
  ctx.beginPath(); ctx.arc(12, 3.5, 1.8, 0, Math.PI * 2); ctx.fill();
  ctx.restore();
}

function roundRect(ctx, x, y, w, h, r) { ctx.beginPath(); ctx.roundRect ? ctx.roundRect(x, y, w, h, r) : ctx.rect(x, y, w, h); }

/** Draw the card. d: { name, symbol, kind, score, vKey, verdict, who, factors: [{ name, score, effWeight }] } */
export async function drawCard(d) {
  await fontsReady();
  const cv = document.createElement("canvas");
  cv.width = W; cv.height = H;
  const ctx = cv.getContext("2d");
  ctx.fillStyle = C.bg; ctx.fillRect(0, 0, W, H);
  ctx.fillStyle = C.surface; roundRect(ctx, 32, 32, W - 64, H - 64, 6); ctx.fill();
  ctx.strokeStyle = C.line; ctx.lineWidth = 2; ctx.stroke();

  // brand
  mark(ctx, 72, 66, 40);
  ctx.fillStyle = C.ink; ctx.font = `600 32px ${SERIF}`; ctx.textBaseline = "middle"; ctx.fillText("Zygos", 124, 88);
  ctx.fillStyle = C.muted; ctx.font = `500 20px ${MONO}`; ctx.textAlign = "right"; ctx.fillText(new Date().toISOString().slice(0, 10), W - 72, 88); ctx.textAlign = "left";
  ctx.strokeStyle = C.line; ctx.lineWidth = 1; ctx.beginPath(); ctx.moveTo(72, 128); ctx.lineTo(W - 72, 128); ctx.stroke();

  // asset
  ctx.fillStyle = C.ink; fitFont(ctx, d.name, 600, 64, SERIF, 640); ctx.textBaseline = "alphabetic"; ctx.fillText(d.name, 72, 214);
  ctx.fillStyle = C.muted; ctx.font = `500 22px ${MONO}`; ctx.fillText(`${d.symbol} · ${d.kind}`, 72, 252);

  // factors (the five that weigh most)
  const fs = (d.factors || []).filter((f) => f.score !== null && f.effWeight > 0).sort((a, b) => b.effWeight - a.effWeight).slice(0, 5);
  let y = 300;
  for (const f of fs) {
    ctx.fillStyle = C.ink; fitFont(ctx, f.name, 500, 22, SANS, 250); ctx.fillText(f.name, 72, y + 18);
    ctx.fillStyle = C.sunk; roundRect(ctx, 340, y + 2, 300, 18, 3); ctx.fill();
    ctx.fillStyle = f.score >= 6.5 ? C.good : f.score >= 4 ? C.mid : C.bad; roundRect(ctx, 340, y + 2, Math.max(4, f.score * 30), 18, 3); ctx.fill();
    ctx.fillStyle = C.muted; ctx.font = `500 20px ${MONO}`; ctx.fillText(f.score.toFixed(1), 656, y + 18);
    y += 44;
  }

  // score
  const [fg, bg] = tone(d.vKey);
  const cx = 930;
  ctx.textAlign = "center";
  ctx.fillStyle = C.ink; ctx.font = `700 150px ${SERIF}`; ctx.fillText(d.score.toFixed(1), cx, 330);
  ctx.fillStyle = C.muted; ctx.font = `500 26px ${MONO}`; ctx.fillText("/ 10", cx, 374);
  ctx.font = `700 28px ${SANS}`;
  const vw = ctx.measureText(d.verdict).width + 44;
  ctx.fillStyle = bg; roundRect(ctx, cx - vw / 2, 400, vw, 50, 4); ctx.fill();
  ctx.fillStyle = fg; ctx.textBaseline = "middle"; ctx.fillText(d.verdict, cx, 426);
  ctx.fillStyle = C.ink; fitFont(ctx, t("share_for", d.who), 500, 24, SANS, 380); ctx.fillText(t("share_for", d.who), cx, 484);
  ctx.textAlign = "left"; ctx.textBaseline = "alphabetic";

  // footer
  ctx.strokeStyle = C.line; ctx.beginPath(); ctx.moveTo(72, 540); ctx.lineTo(W - 72, 540); ctx.stroke();
  ctx.fillStyle = C.accent; ctx.font = `600 22px ${MONO}`; ctx.fillText("angelito10-png.github.io/zygos", 72, 576);
  ctx.fillStyle = C.muted; fitFont(ctx, t("share_foot"), 400, 18, SANS, 600, 12); ctx.textAlign = "right"; ctx.fillText(t("share_foot"), W - 72, 576); ctx.textAlign = "left";
  return cv;
}

const toBlob = (cv) => new Promise((res) => cv.toBlob(res, "image/png"));
const fileName = (d) => `zygos-${String(d.symbol || d.name).toLowerCase().replace(/[^a-z0-9]+/g, "-")}-${d.score.toFixed(1)}.png`;

function el(tag, attrs, ...kids) {
  const n = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs || {})) if (v != null) { if (k === "class") n.className = v; else n.setAttribute(k, v); }
  for (const kid of kids.flat()) if (kid != null) n.append(kid.nodeType ? kid : String(kid));
  return n;
}

/** Open the share dialog for the data getData() returns at click time. */
export async function openShare(d) {
  const cv = await drawCard(d);
  const blob = await toBlob(cv);
  const url = URL.createObjectURL(blob);
  const file = typeof File === "function" ? new File([blob], fileName(d), { type: "image/png" }) : null;
  const msg = el("p", { class: "muted", "aria-live": "polite", style: "margin:0;min-height:1.2em;font-size:.85rem" });
  const btn = (label, cls, fn) => { const b = el("button", { type: "button", class: cls }, label); b.addEventListener("click", fn); return b; };
  const dlg = el("dialog", { class: "share-dlg", "aria-labelledby": "shareTitle" });
  const close = () => { dlg.close(); };
  dlg.addEventListener("close", () => { URL.revokeObjectURL(url); dlg.remove(); });
  dlg.addEventListener("click", (e) => { if (e.target === dlg) close(); });
  const canFiles = file && navigator.canShare && navigator.canShare({ files: [file] });
  const actions = el("div", { class: "share-actions" },
    canFiles ? btn(t("share_native"), "primary", async () => { try { await navigator.share({ files: [file], title: `${d.name} · Zygos`, text: `${t("share_alt", d.name, d.score.toFixed(1), d.verdict)} · ${d.url}` }); } catch { /* cancelled */ } }) : null,
    btn(t("share_download"), canFiles ? "ghost" : "primary", () => { const a = el("a", { href: url, download: fileName(d) }); document.body.append(a); a.click(); a.remove(); }),
    btn(t("share_copy"), "ghost", async () => { try { await navigator.clipboard.writeText(d.url); msg.textContent = t("share_copied"); } catch { msg.textContent = d.url; } }),
    btn(t("share_close"), "ghost", close),
  );
  dlg.append(el("div", { class: "share-card" },
    el("h2", { id: "shareTitle" }, t("share_title")),
    el("img", { src: url, alt: t("share_alt", d.name, d.score.toFixed(1), d.verdict), width: W, height: H }),
    actions, msg));
  document.body.append(dlg);
  dlg.showModal();
}

/** A "Share" button; getData is called on click so it always shares what's on screen. */
export function shareButton(getData) {
  const b = el("button", { type: "button", class: "watch-btn share-btn" }, el("span", { "aria-hidden": "true" }, "↗"), " ", t("share_btn"));
  b.addEventListener("click", async () => { b.disabled = true; try { await openShare(getData()); } finally { b.disabled = false; } });
  return b;
}
