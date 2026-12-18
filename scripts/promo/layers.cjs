// Renders brand layers (caption bands, intro, outro) as PNGs with the site's own fonts.
const { chromium } = require("playwright");
const fs = require("fs"), path = require("path");
const F = path.resolve(__dirname, "../../fonts") + "/";
const T = JSON.parse(fs.readFileSync(__dirname + "/texts.json", "utf8"));
const MARK = (fs.readFileSync(__dirname + "/../../src/config.js", "utf8").match(/MARK_SVG = '([^']*)'/) || [, ""])[1];
const FMT = { v: [1080, 1920], s: [1080, 1080], w: [1920, 1080], p: [1080, 1350] };
const out = process.argv[2] || "/tmp/layers";
const ff = (fam, file) => `@font-face{font-family:${fam};src:url(file://${F}${file}) format("woff2");font-weight:100 900;}`;
const css = (W, H) => `
${ff("Literata", "literata-latin-wght-normal.woff2")}${ff("Literata", "literata-greek-wght-normal.woff2")}
${ff("Commissioner", "commissioner-latin-wght-normal.woff2")}${ff("Commissioner", "commissioner-greek-wght-normal.woff2")}
${ff("JBM", "jetbrains-mono-latin-wght-normal.woff2")}${ff("JBM", "jetbrains-mono-greek-wght-normal.woff2")}
*{margin:0;box-sizing:border-box} html,body{width:${W}px;height:${H}px;background:transparent;overflow:hidden}
body{font-family:Commissioner;color:#1a1814;position:relative}
.mark{display:inline-block;color:#1a1814} .mark svg{width:100%;height:100%} .brand-wedge{fill:#2a3d9e}
.kick{font-family:JBM;color:#2a3d9e;text-transform:uppercase;letter-spacing:.18em;display:flex;align-items:center;gap:.7em}
.kick:before{content:"";display:block;width:2.2em;border-top:2px solid #2a3d9e}
.rule{border-top:2px solid #1a1814;border-bottom:1px solid #1a1814;height:6px}
h1,h2{font-family:Literata;font-weight:600;letter-spacing:-.01em}
.paper{background:#f2ede3}`;
const brand = (sz) => `<span style="display:inline-flex;align-items:center;gap:${sz * .3}px;font-family:Literata;font-weight:700;font-size:${sz}px"><span class="mark" style="width:${sz * 1.1}px;height:${sz * 1.1}px">${MARK}</span>Zygos</span>`;
function band(fmt, kick, cap) {
  const [W, H] = FMT[fmt];
  const top = { v: 400, s: 250, w: 210, p: 300 }[fmt], foot = { v: 120, s: 80, w: 80, p: 90 }[fmt];
  const ks = { v: 30, s: 22, w: 22, p: 24 }[fmt], cs = { v: 62, s: 46, w: 50, p: 52 }[fmt], pad = { v: 70, s: 60, w: 110, p: 64 }[fmt];
  return `<div class="paper" style="position:absolute;left:0;top:0;width:${W}px;height:${top}px;padding:${fmt === "v" ? 120 : fmt === "p" ? 60 : 44}px ${pad}px 0">
    <div class="kick" style="font-size:${ks}px;margin-bottom:${ks * .7}px">${kick}</div>
    <h2 style="font-size:${cs}px;line-height:1.15">${cap}</h2></div>
  <div class="paper" style="position:absolute;left:0;bottom:0;width:${W}px;height:${foot}px;padding:0 ${pad}px;display:flex;align-items:center;justify-content:space-between">
    ${brand(fmt === "v" ? 40 : 30)}<span style="font-family:JBM;color:#2a3d9e;font-size:${fmt === "v" ? 28 : 22}px">zygos-app.vercel.app</span></div>
  <div style="position:absolute;left:${pad}px;right:${pad}px;bottom:${foot}px" class="rule"></div>`;
}
function intro(fmt, L) {
  const [W] = FMT[fmt]; const s = W / 1080, big = fmt === "w" ? 1.25 : 1;
  return `<div class="paper" style="position:absolute;inset:0;display:flex;flex-direction:column;justify-content:center;padding:0 ${90 * s}px">
   <div class="kick" style="font-size:${26 * big}px;margin-bottom:28px">${L.intro_kicker}</div>
   ${brand(150 * big)}
   <div class="rule" style="margin:36px 0 36px;width:100%"></div>
   <h2 style="font-size:${54 * big}px;line-height:1.2;max-width:${fmt === "w" ? 1300 : 920}px;font-weight:500">${L.tagline}</h2></div>`;
}
function outro(fmt, L) {
  const [W, H] = FMT[fmt]; const vert = fmt === "v";
  const cardW = vert ? 940 : fmt === "s" ? 760 : 960;
  return `<div class="paper" style="position:absolute;inset:0;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:${vert ? 56 : 30}px;text-align:center">
   <img src="file://__CARD__" style="width:${cardW}px;border:1px solid #d8d0c0;box-shadow:0 18px 50px rgba(26,24,20,.18)">
   <div style="display:flex;flex-direction:column;align-items:center;gap:${vert ? 22 : 12}px">
    <div class="kick" style="font-size:${vert ? 28 : 20}px">${L.outro_cta}</div>
    <div style="font-family:JBM;font-weight:700;font-size:${vert ? 60 : fmt === "s" ? 44 : 50}px;color:#1a1814">zygos-app.vercel.app</div>
    <div style="font-size:${vert ? 32 : 24}px;color:#5b554b">${L.outro_line}</div></div></div>`;
}
(async () => {
  const b = await chromium.launch();
  for (const lang of ["el", "en"]) for (const fmt of Object.keys(FMT)) {
    const [W, H] = FMT[fmt], L = T[lang], dir = path.join(out, `${lang}-${fmt}`);
    fs.mkdirSync(dir, { recursive: true });
    const p = await b.newPage({ viewport: { width: W, height: H } });
    const render = async (name, html, bg) => {
      fs.writeFileSync("/tmp/_layer.html", `<!doctype html><html lang="${lang}"><meta charset="utf-8"><style>${css(W, H)}</style><body>${html}</body></html>`); await p.goto("file:///tmp/_layer.html");
      await p.evaluate(() => document.fonts.ready); await p.waitForTimeout(150);
      await p.screenshot({ path: path.join(dir, name), omitBackground: !bg });
    };
    for (let i = 0; i < L.scenes.length; i++) await render(`cap${i}.png`, band(fmt, ...L.scenes[i]));
    await render("intro.png", intro(fmt, L), true);
    const card = process.env.CARD_DIR ? path.join(process.env.CARD_DIR, `${lang}-desktop`, "share-card.png") : "";
    await render("outro.png", outro(fmt, L).replace("__CARD__", card), true);
    await p.close();
  }
  await b.close();
})();
