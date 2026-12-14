// Languages, as on vimp.app: public/locales/<code>.json, en.json the source (a text a language lacks stays in
// English), languages.json the list the selector shows. index.html's own texts carry data-i18n (text),
// data-i18n-html, data-i18n-content and data-i18n-aria-label; app.js's come from t() and tn(). The language:
// ?lang=, else the one picked before (the selector in the top bar), else the browser's. How to add one:
// docs/TRANSLATING.md. tools/i18n-check.mjs checks them all (npm test).
const I18N = { en: {}, cur: {}, code: "en", list: [] };

const fill = (s, v) => (v ? s.replace(/\{(\w+)\}/g, (m, k) => (v[k] != null ? v[k] : m)) : s);
/** The text for `key` in the language shown, its {placeholders} filled from `vars`. */
export const t = (key, vars) => fill(key in I18N.cur ? I18N.cur[key] : key in I18N.en ? I18N.en[key] : key, vars);
/** A text that depends on a count: `key`.one, `key`.other, ... as the language's plural rules say; {n} is the count. */
export function tn(key, n, vars = {}) {
  const form = `${key}.${new Intl.PluralRules(I18N.code).select(n)}`;
  return t(form in I18N.cur || form in I18N.en ? form : `${key}.other`, { ...vars, n });
}
/** The language shown, as a BCP 47 code (for dates and numbers). */
export const lang = () => I18N.code;

const getJson = (f) => fetch(`/locales/${f}.json`).then((r) => (r.ok ? r.json() : {})).catch(() => ({}));

function pick() {
  let saved = null;
  try { saved = localStorage.getItem("vimp.lang"); } catch { /* storage off */ }
  const want = [new URLSearchParams(location.search).get("lang"), saved, ...(navigator.languages || [navigator.language])].filter(Boolean);
  const codes = I18N.list.map((x) => x.code);
  const lower = codes.map((c) => c.toLowerCase());
  for (const w of want.map((x) => x.toLowerCase())) {
    const exact = lower.indexOf(w);
    if (exact >= 0) return codes[exact];
    const base = lower.findIndex((c) => c.split("-")[0] === w.split("-")[0]);
    if (base >= 0) return codes[base];
  }
  return "en";
}

function apply() {
  document.documentElement.lang = I18N.code;
  const set = {
    "data-i18n": (el, x) => { el.textContent = x; },
    "data-i18n-html": (el, x) => { el.innerHTML = x; },
    "data-i18n-content": (el, x) => { el.setAttribute("content", x); },
    "data-i18n-aria-label": (el, x) => { el.setAttribute("aria-label", x); },
  };
  for (const [attr, put] of Object.entries(set)) {
    for (const el of document.querySelectorAll(`[${attr}]`)) {
      const k = el.getAttribute(attr);
      if (k in I18N.cur || k in I18N.en) put(el, t(k));
    }
  }
  const sel = document.getElementById("lang");
  if (!sel) return;
  sel.replaceChildren(...I18N.list.map((x) => {
    const o = document.createElement("option");
    o.value = x.code;
    o.textContent = x.name;
    o.selected = x.code === I18N.code;
    return o;
  }));
  sel.hidden = I18N.list.length < 2;
  sel.onchange = () => {
    try { localStorage.setItem("vimp.lang", sel.value); } catch { /* storage off: ?lang= still works */ }
    const u = new URL(location.href);
    u.searchParams.delete("lang");
    if (u.href === location.href) location.reload();
    else location.replace(u.href);
  };
}

/** Resolves once the language is chosen and the page's own texts are in it. */
export const ready = Promise.all([getJson("languages"), getJson("en")])
  .then(([list, en]) => {
    I18N.list = Array.isArray(list) && list.length ? list : [{ code: "en", name: "English" }];
    I18N.en = en;
    I18N.code = pick();
    return I18N.code === "en" ? en : getJson(I18N.code);
  })
  .then((cur) => { I18N.cur = cur; apply(); });
