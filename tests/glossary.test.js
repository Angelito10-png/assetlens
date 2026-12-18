import { test } from "node:test";
import assert from "node:assert/strict";
import { TERMS, CATS, fold, filterTerms, initial } from "../src/glossary.js";
import { SITE_KEYS } from "../src/i18n-site.js?v=__V__";

test("library: every term is complete in both languages and its links point somewhere", () => {
  const ids = new Set();
  for (const x of TERMS) {
    assert.ok(/^[a-z0-9-]+$/.test(x.id), x.id);
    assert.ok(!ids.has(x.id), "duplicate " + x.id); ids.add(x.id);
    assert.ok(CATS.includes(x.c), x.id + " category");
    for (const L of ["en", "el"]) {
      assert.ok(Array.isArray(x[L]) && x[L].length >= 2 && x[L].length <= 3, x.id + " " + L);
      assert.ok(x[L][0].trim() && x[L][1].length > 40, x.id + " " + L + " text");
    }
    assert.equal(x.en.length, x.el.length, x.id + ": example in both languages or neither");
    assert.ok(/[α-ω]/i.test(x.el[1]), x.id + " Greek text is Greek");
    if (x.app) assert.match(x.app, /^(crypto|markets|portfolio|invest)\.html$/, x.id);
  }
  for (const x of TERMS) for (const r of x.rel || []) assert.ok(ids.has(r), `${x.id} → ${r}`);
  for (const c of CATS) assert.ok(TERMS.some((x) => x.c === c), c + " has terms");
  assert.ok(TERMS.length >= 80);
  for (const c of ["all", ...CATS]) for (const L of ["en", "el"]) assert.ok(SITE_KEYS[L]["lib_cat_" + c], `lib_cat_${c} ${L}`);
});

test("library: search ignores accents and case, finds either language, names first", () => {
  assert.equal(fold("Μετοχή"), "μετοχη");
  assert.equal(fold("ΑΡΑΊΩΣΗ"), fold("αραιωσης").slice(0, -1));
  const el = filterTerms(TERMS, { q: "μερισμα", lang: "el" });
  assert.equal(el[0].id, "dividend", "the term named after the search comes first");
  assert.ok(filterTerms(TERMS, { q: "dividend", lang: "el" }).some((x) => x.id === "dividend"), "English word on the Greek page");
  assert.deepEqual(filterTerms(TERMS, { q: "zzzz" }), []);
  const crypto = filterTerms(TERMS, { cat: "crypto", lang: "en" });
  assert.ok(crypto.length > 10 && crypto.every((x) => x.c === "crypto"));
  const names = crypto.map((x) => x.en[0]);
  assert.deepEqual(names, [...names].sort((a, b) => a.localeCompare(b, "en", { sensitivity: "base" })));
});

test("library: letter groups", () => {
  assert.equal(initial("Ανατοκισμός"), "Α");
  assert.equal(initial("Ώρα"), "Ω");
  assert.equal(initial("bitcoin"), "B");
  assert.equal(initial("10-K"), "#");
});
