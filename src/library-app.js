/**
 * Library page: a searchable, bilingual glossary of investing terms (data in glossary.js).
 * Search matches either language and ignores accents; category chips filter; A–Z jumps to a letter.
 * Each term has its own link (library.html#pe) so other pages and the help assistant can point at it.
 */
import { t, getLang } from "./i18n.js?v=59930ef";
import "./i18n-markets.js?v=59930ef";
import { $, el, initChrome } from "./ui.js?v=59930ef";
import { TERMS, CATS, filterTerms, initial } from "./glossary.js?v=59930ef";

const BY_ID = new Map(TERMS.map((x) => [x.id, x]));
const APP_NAV = { "crypto.html": "nav_crypto", "markets.html": "nav_markets", "portfolio.html": "nav_portfolio", "invest.html": "nav_invest" };
const state = { q: "", cat: "all" };
const slug = (k) => (k === "A–Z" ? "latin" : k);
const withLang = (p) => p + (getLang() !== "en" ? "?lang=" + getLang() : "");

function renderCats() {
  $("libCats").replaceChildren(...["all", ...CATS].map((c) => {
    const n = c === "all" ? TERMS.length : TERMS.filter((x) => x.c === c).length;
    const b = el("button", { type: "button", class: "chip", "aria-pressed": String(state.cat === c) }, t("lib_cat_" + c), el("span", { class: "lib-n" }, String(n)));
    b.addEventListener("click", () => { state.cat = c; renderCats(); renderList(); });
    return b;
  }));
}

function termCard(x) {
  const L = getLang(), O = L === "el" ? "en" : "el";
  const [name, def, ex] = x[L];
  const self = el("a", { class: "lib-self", href: "#" + x.id, title: t("lib_copy"), "aria-label": t("lib_copy") + ": " + name }, "#");
  self.addEventListener("click", (e) => {
    e.preventDefault();
    history.replaceState(null, "", "#" + x.id);
    const url = location.href;
    if (navigator.clipboard) navigator.clipboard.writeText(url).then(() => flash(self), () => {});
    highlight(x.id);
  });
  const rel = (x.rel || []).map((id) => BY_ID.get(id)).filter(Boolean);
  return el("article", { class: "lib-term", id: x.id, "data-cat": x.c },
    el("header", { class: "lib-head" },
      el("h3", {}, name, self),
      el("span", { class: "lib-tag" }, t("lib_cat_" + x.c))),
    x[O][0] !== name ? el("p", { class: "lib-other muted" }, t("lib_other") + " ", el("i", { lang: O }, x[O][0])) : null,
    el("p", { class: "lib-def" }, def),
    ex ? el("p", { class: "lib-ex" }, el("b", {}, t("lib_example") + ": "), ex) : null,
    rel.length || x.app ? el("div", { class: "lib-meta" },
      rel.length ? el("p", {}, el("span", { class: "muted" }, t("lib_related") + ": "),
        ...rel.flatMap((r, i) => { const a = el("a", { href: "#" + r.id }, r[L][0]); a.addEventListener("click", (e) => { e.preventDefault(); jump(r.id); }); return i ? [", ", a] : [a]; })) : null,
      x.app ? el("p", {}, el("span", { class: "muted" }, t("lib_inApp") + " "), el("a", { href: withLang(x.app) }, t(APP_NAV[x.app]) + " →")) : null) : null);
}

function flash(node) {
  node.dataset.done = "1"; node.title = t("lib_copied");
  setTimeout(() => { delete node.dataset.done; node.title = t("lib_copy"); }, 1600);
}

function renderList() {
  const L = getLang();
  const list = filterTerms(TERMS, { q: state.q, cat: state.cat, lang: L });
  $("libCount").textContent = t("lib_count", list.length);
  const box = $("libList");
  if (!list.length) {
    const clear = el("button", { type: "button", class: "linkbtn" }, t("lib_clear"));
    clear.addEventListener("click", () => { state.q = ""; state.cat = "all"; $("libQ").value = ""; renderCats(); renderList(); $("libQ").focus(); });
    box.replaceChildren(el("div", { class: "panel lib-empty" }, el("p", {}, t("lib_none")), clear));
    $("libAz").replaceChildren();
    return;
  }
  // A–Z groups while browsing; a flat list (best matches first) while searching
  if (state.q.trim()) {
    box.replaceChildren(el("div", { class: "lib-group" }, ...list.map(termCard)));
    $("libAz").replaceChildren();
    return;
  }
  const groups = new Map();
  for (const x of list) { let k = initial(x[L][0]); if (L === "el" && !/[Α-Ω]/.test(k)) k = "A–Z"; // English-named terms together on the Greek page
    if (!groups.has(k)) groups.set(k, []); groups.get(k).push(x); }
  box.replaceChildren(...[...groups].map(([k, xs]) => el("section", { class: "lib-group", id: "letter-" + slug(k), "aria-label": k },
    el("h2", { class: "lib-letter" }, k), ...xs.map(termCard))));
  $("libAz").replaceChildren(...[...groups.keys()].map((k) => {
    const a = el("a", { href: "#letter-" + slug(k) }, k);
    a.addEventListener("click", (e) => { e.preventDefault(); document.getElementById("letter-" + slug(k))?.scrollIntoView({ behavior: "smooth", block: "start" }); });
    return a;
  }));
}

function highlight(id) {
  document.querySelectorAll(".lib-term.on").forEach((n) => n.classList.remove("on"));
  const n = document.getElementById(id);
  if (n) n.classList.add("on");
  return n;
}

/** Show a term even if the current search or category hides it. */
function jump(id) {
  if (!BY_ID.has(id)) return;
  if (!document.getElementById(id)) { state.q = ""; state.cat = "all"; $("libQ").value = ""; renderCats(); renderList(); }
  history.replaceState(null, "", "#" + id);
  const n = highlight(id);
  if (n) { n.scrollIntoView({ behavior: "smooth", block: "center" }); n.querySelector("h3")?.setAttribute("tabindex", "-1"); n.querySelector("h3")?.focus({ preventScroll: true }); }
}

function renderAll() {
  document.title = t("lib_title");
  renderCats();
  renderList();
}

let timer;
$("libQ").addEventListener("input", (e) => { clearTimeout(timer); timer = setTimeout(() => { state.q = e.target.value; renderList(); }, 120); });
$("libQ").addEventListener("keydown", (e) => { if (e.key === "Escape" && e.target.value) { e.target.value = ""; state.q = ""; renderList(); } });
window.addEventListener("hashchange", () => jump(decodeURIComponent(location.hash.slice(1))));

initChrome(renderAll);
renderAll();
if (location.hash) requestAnimationFrame(() => jump(decodeURIComponent(location.hash.slice(1))));
