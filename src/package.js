// What makes a resource package acceptable (docs/FORMAT.md): its entries, then its vimp-resource.json.
// `check(buf)` returns { meta, files, size } or throws PackageError with every problem found, one per line.
import { entries, read, ZipError } from "./zip.js";

export class PackageError extends Error {
  constructor(problems) {
    super(problems.join("\n"));
    this.problems = problems;
  }
}

export const LIMITS = {
  zip: 25 * 1024 * 1024,
  unpacked: 100 * 1024 * 1024,
  file: 50 * 1024 * 1024,
  files: 2000,
  path: 200,
  depth: 12,
};

export const KINDS = ["server", "page", "theme"];
export const PERSONAL = ["page", "theme"];

const FORBIDDEN = ["exe", "dll", "asi", "sys", "bat", "cmd", "ps1", "vbs", "scr", "msi", "com", "jar", "so", "dylib"];
const PAGE_OK = ["html", "htm", "css", "js", "mjs", "json", "png", "jpg", "jpeg", "webp", "gif", "svg", "ttf", "otf", "woff",
  "woff2", "ogg", "mp3", "wav", "txt", "md"];
const THEME_OK = ["json", "png", "jpg", "jpeg", "webp", "svg", "ttf", "otf", "woff", "woff2", "txt", "md"];

export const NAME_RE = /^[a-z0-9][a-z0-9_-]{1,47}$/;
export const VERSION_RE = /^(0|[1-9]\d{0,5})\.(0|[1-9]\d{0,5})\.(0|[1-9]\d{0,5})(-[a-z]+(\.(0|[1-9]\d{0,5}))?)?$/;
export const LICENSE_RE = /^[A-Za-z0-9.+-]{2,40}$/;
export const TAG_RE = /^[a-z0-9][a-z0-9-]{0,23}$/;
const CONVAR_RE = /^[A-Za-z0-9_]{1,64}$/;

const ext = (path) => {
  const base = path.slice(path.lastIndexOf("/") + 1);
  const dot = base.lastIndexOf(".");
  return dot > 0 ? base.slice(dot + 1).toLowerCase() : "";
};

/** Problems with one path inside the zip ("" when it is fine). */
export function pathProblem(name) {
  if (name.length > LIMITS.path) return `${name.slice(0, 60)}...: path over ${LIMITS.path} characters`;
  if (/[\u0000-\u001f\u007f\\:]/.test(name)) return `${name}: \\, : and control characters are not allowed in paths`;
  if (name.startsWith("/")) return `${name}: absolute path`;
  const parts = name.replace(/\/$/, "").split("/");
  if (parts.some((p) => p === ".." || p === "." || p === "")) return `${name}: empty, . or .. in the path`;
  if (parts.length > LIMITS.depth) return `${name}: more than ${LIMITS.depth} levels`;
  return "";
}

/** The entries' problems for a resource of `kind` (null: kind not known yet, only the rules for every kind). */
export function entryProblems(list, kind) {
  const problems = [];
  const files = list.filter((e) => !e.dir);
  if (files.length > LIMITS.files) problems.push(`more than ${LIMITS.files} files`);
  let total = 0;
  const tops = new Set();
  for (const e of list) {
    const bad = pathProblem(e.name);
    if (bad) { problems.push(bad); continue; }
    tops.add(e.name.split("/")[0]);
    if (e.symlink) problems.push(`${e.name}: links are not allowed`);
    if (e.flags & 1) problems.push(`${e.name}: encrypted`);
    if (e.dir) continue;
    if (!e.name.includes("/")) problems.push(`${e.name}: outside the resource's folder`);
    total += e.usize;
    if (e.usize > LIMITS.file) problems.push(`${e.name}: over ${LIMITS.file / 1048576} MB unpacked`);
    const x = ext(e.name);
    if (FORBIDDEN.includes(x)) problems.push(`${e.name}: programs and libraries (.${x}) are not allowed`);
    else if (kind === "page" && !PAGE_OK.includes(x)) problems.push(`${e.name}: a page may not hold .${x || "(no extension)"} files`);
    else if (kind === "theme" && !THEME_OK.includes(x)) problems.push(`${e.name}: a theme may not hold .${x || "(no extension)"} files`);
  }
  if (total > LIMITS.unpacked) problems.push(`over ${LIMITS.unpacked / 1048576} MB unpacked`);
  if (tops.size !== 1) problems.push(`the zip must hold exactly one folder, the resource (it holds ${tops.size}: ${[...tops].slice(0, 5).join(", ")})`);
  return problems;
}

const str = (v, min, max) => typeof v === "string" && v.trim().length >= min && v.length <= max && !/[\u0000-\u001f\u007f]/.test(v);

/** vimp-resource.json's problems; `folder` is the zip's one folder. */
export function metaProblems(meta, folder) {
  const p = [];
  if (!meta || typeof meta !== "object" || Array.isArray(meta)) return ["vimp-resource.json is not a JSON object"];
  if (!NAME_RE.test(meta.name || "")) p.push("name: 2 to 48 of a-z 0-9 - _, starting with a letter or digit");
  else if (meta.name !== folder) p.push(`name: "${meta.name}" is not the folder's name, "${folder}"`);
  if (!str(meta.title, 1, 48)) p.push("title: 1 to 48 characters");
  if (!VERSION_RE.test(meta.version || "")) p.push("version: MAJOR.MINOR.PATCH, optionally -pre or -pre.N");
  if (!KINDS.includes(meta.kind)) p.push(`kind: one of ${KINDS.join(", ")}`);
  if (!str(meta.summary, 1, 140)) p.push("summary: 1 to 140 characters, one line");
  if (!Array.isArray(meta.authors) || meta.authors.length < 1 || meta.authors.length > 8 || !meta.authors.every((a) => str(a, 1, 48)))
    p.push("authors: 1 to 8 names");
  if (!LICENSE_RE.test(meta.license || "")) p.push("license: an SPDX id (MIT, GPL-3.0-only, ...) or proprietary");
  if (meta.minVimp !== undefined && !VERSION_RE.test(meta.minVimp)) p.push("minVimp: a VI:MP version, e.g. 0.2.9 or 0.2.9-beta.4");
  if (meta.dependencies !== undefined) {
    if (!Array.isArray(meta.dependencies) || meta.dependencies.length > 16 || !meta.dependencies.every((d) => NAME_RE.test(d)))
      p.push("dependencies: up to 16 resource names");
    else if (meta.dependencies.length && meta.kind !== "server") p.push("dependencies: only server resources have them");
    else if (meta.dependencies.includes(meta.name)) p.push("dependencies: a resource cannot need itself");
  }
  if (meta.convars !== undefined) {
    const ok = Array.isArray(meta.convars) && meta.convars.length <= 32 && meta.convars.every((c) => c && CONVAR_RE.test(c.name || "")
      && (c.default === undefined || str(String(c.default), 0, 256)) && (c.description === undefined || str(c.description, 0, 200)));
    if (!ok) p.push("convars: up to 32 { name, default, description }");
    else if (meta.convars.length && meta.kind !== "server") p.push("convars: only server resources have them");
  }
  if (meta.tags !== undefined && (!Array.isArray(meta.tags) || meta.tags.length > 8 || !meta.tags.every((t) => TAG_RE.test(t))))
    p.push("tags: up to 8 lowercase words");
  if (meta.homepage !== undefined && !(typeof meta.homepage === "string" && /^https:\/\/[^\s<>"]{3,200}$/.test(meta.homepage)))
    p.push("homepage: an https:// address");
  if (meta.kind === "page") {
    if (!(typeof meta.page === "string" && /\.html?$/i.test(meta.page) && !pathProblem(`${folder}/${meta.page}`)))
      p.push("page: the page's HTML file in the folder, e.g. html/index.html");
  } else if (meta.page !== undefined) p.push("page: only page resources have one");
  return p;
}

/** Everything about a package: throws PackageError, or gives { meta, folder, files, size, readme }. */
export async function check(buf) {
  if (buf.length > LIMITS.zip) throw new PackageError([`the zip is over ${LIMITS.zip / 1048576} MB`]);
  let list;
  try {
    list = entries(buf);
  } catch (e) {
    throw new PackageError([e instanceof ZipError ? e.message : "not a zip"]);
  }
  const first = entryProblems(list, null);
  if (first.length) throw new PackageError(first);
  const folder = list[0].name.split("/")[0];
  const byName = new Map(list.map((e) => [e.name, e]));
  const metaEntry = byName.get(`${folder}/vimp-resource.json`);
  if (!metaEntry) throw new PackageError([`${folder}/vimp-resource.json is missing (docs/FORMAT.md)`]);
  let meta;
  try {
    meta = JSON.parse(new TextDecoder().decode(await read(buf, metaEntry, 64 * 1024)));
  } catch (e) {
    throw new PackageError([`vimp-resource.json: ${e instanceof ZipError ? e.message : "not valid JSON"}`]);
  }
  const problems = metaProblems(meta, folder);
  if (KINDS.includes(meta.kind)) problems.push(...entryProblems(list, meta.kind));
  const has = (rel) => byName.has(`${folder}/${rel}`);
  if (meta.kind === "server" && !has("fxmanifest.lua") && !has("__resource.lua")) problems.push("a server resource needs fxmanifest.lua");
  if (meta.kind === "theme" && !has("theme.json")) problems.push("a theme needs theme.json");
  if (meta.kind === "page" && typeof meta.page === "string" && !has(meta.page)) problems.push(`page: ${meta.page} is not in the folder`);
  if (problems.length) throw new PackageError([...new Set(problems)]);
  let readme = "";
  const r = byName.get(`${folder}/README.md`);
  if (r) {
    try { readme = new TextDecoder().decode(await read(buf, r, 64 * 1024)); } catch { readme = ""; }
  }
  const files = list.filter((e) => !e.dir);
  return { meta, folder, files: files.length, size: files.reduce((n, e) => n + e.usize, 0), readme };
}

/** -1, 0 or 1: a before, equal to or after b (MAJOR.MINOR.PATCH, a -pre before its release). */
export function compareVersions(a, b) {
  const split = (v) => {
    const [core, pre] = v.split("-", 2);
    return { n: core.split(".").map(Number), pre };
  };
  const x = split(a), y = split(b);
  for (let i = 0; i < 3; i++) if (x.n[i] !== y.n[i]) return x.n[i] < y.n[i] ? -1 : 1;
  if (x.pre === y.pre) return 0;
  if (!x.pre) return 1;
  if (!y.pre) return -1;
  const [xn, xi] = x.pre.split("."), [yn, yi] = y.pre.split(".");
  if (xn !== yn) return xn < yn ? -1 : 1;
  return Math.sign((Number(xi) || 0) - (Number(yi) || 0));
}
