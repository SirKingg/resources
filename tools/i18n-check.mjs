// Checks the site's translations (public/locales/*.json) against English (en.json, the source), as vimp.app does:
//   - every key the pages ask for (t("..."), tn("...") in public/*.js, data-i18n* in index.html) is in en.json
//   - a translation has no key en.json lacks, is not empty, and keeps every {placeholder} and HTML tag
//   - languages.json and the files agree; how much of each language is done (what is missing shows in English)
// Run: node tools/i18n-check.mjs (exits 1 when something is wrong). npm test runs it too (test/i18n.test.js).
import { readFileSync, readdirSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const pub = join(root, "public");
const dir = join(pub, "locales");

/** The problems found (empty when all is well), and one summary line per language. */
export function check() {
  const problems = [];
  const lines = [];
  const read = (f) => JSON.parse(readFileSync(join(dir, f), "utf8"));
  const en = read("en.json");
  const languages = read("languages.json");
  const used = new Set();
  for (const f of readdirSync(pub).filter((f) => f.endsWith(".js") || f.endsWith(".html"))) {
    const src = readFileSync(join(pub, f), "utf8");
    for (const m of src.matchAll(/\b(?:t|tn)\(\s*"([a-z0-9_.-]+)"\s*[,)]/g)) used.add(m[1]);
    for (const m of src.matchAll(/data-i18n(?:-html|-content|-aria-label)?="([a-z0-9_.-]+)"/g)) used.add(m[1]);
    for (const m of src.matchAll(/"((?:kind|status|browse)\.[a-z_]+)"/g)) used.add(m[1]);
  }
  for (const k of used) if (!(k in en) && !(`${k}.other` in en)) problems.push(`en.json: the pages ask for "${k}", which it does not have`);

  const plural = (k) => k.replace(/\.(zero|one|two|few|many|other)$/, "");
  const marks = (s, k) => [...String(s).matchAll(/\{\w+\}|<[^>]+>/g)].map((m) => m[0])
    .filter((m) => !(m === "{n}" && /\.(zero|one|two)$/.test(k))).sort().join(" ");
  const files = readdirSync(dir).filter((f) => f.endsWith(".json") && f !== "languages.json" && f !== "en.json");
  for (const l of languages) if (l.code !== "en" && !files.includes(`${l.code}.json`)) problems.push(`languages.json lists ${l.code}, but there is no ${l.code}.json`);
  for (const f of files) {
    const code = f.slice(0, -5);
    if (!languages.some((l) => l.code === code)) problems.push(`${f}: not in languages.json: add { "code": "${code}", "name": "<its own name>" }`);
    let tr;
    try { tr = read(f); } catch (e) { problems.push(`${f}: not valid JSON: ${e.message}`); continue; }
    for (const [k, v] of Object.entries(tr)) {
      const src = en[k] ?? en[`${plural(k)}.other`];
      if (src == null) { problems.push(`${f}: "${k}" is not in en.json (renamed or removed?)`); continue; }
      if (typeof v !== "string" || !v.trim()) { problems.push(`${f}: "${k}" is empty`); continue; }
      if (marks(v, k) !== marks(src, k)) problems.push(`${f}: "${k}" must keep ${marks(src, k) || "no {placeholders} or tags"}; it has ${marks(v, k) || "none"}`);
    }
    const done = Object.keys(en).filter((k) => k in tr).length;
    lines.push(`${f}: ${Math.round((100 * done) / Object.keys(en).length)}% translated (${done} of ${Object.keys(en).length})`);
  }
  return { problems, lines };
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  const { problems, lines } = check();
  for (const l of lines) console.log(l);
  for (const p of problems) console.log(`  ✕ ${p}`);
  if (problems.length) { console.log(`\n${problems.length} problem${problems.length === 1 ? "" : "s"}`); process.exit(1); }
  console.log("\nOK");
}
