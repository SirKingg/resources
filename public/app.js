// resources.vimp.app's pages, from the API (docs/API.md). Every text from the API goes in with textContent:
// nothing a publisher wrote is ever read as HTML. READMEs are Markdown, turned into DOM nodes by md.js the same way.
import { renderMarkdown } from "./md.js";

const view = document.getElementById("view");
let me = { user: null, admin: false };

// ---- little helpers ---------------------------------------------------------------------------------------
function h(tag, attrs = {}, ...kids) {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (v === undefined || v === null || v === false) continue;
    if (k === "class") el.className = v;
    else if (k.startsWith("on")) el.addEventListener(k.slice(2), v);
    else el.setAttribute(k, v === true ? "" : v);
  }
  for (const kid of kids.flat()) if (kid !== null && kid !== undefined && kid !== false) el.append(kid instanceof Node ? kid : String(kid));
  return el;
}
async function api(path, init = {}) {
  const res = await fetch(path, { credentials: "same-origin", ...init });
  let body = {};
  try { body = await res.json(); } catch { /* not JSON */ }
  if (!res.ok) { const e = new Error(body.error || `HTTP ${res.status}`); e.body = body; e.status = res.status; throw e; }
  return body;
}
const post = (path, data) => api(path, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(data) });
const size = (n) => (n >= 1048576 ? `${(n / 1048576).toFixed(1)} MB` : `${Math.max(1, Math.round(n / 1024))} KB`);
const when = (ms) => new Date(ms).toLocaleDateString(undefined, { year: "numeric", month: "short", day: "numeric" });
const KIND = { server: "Server", page: "Personal page", theme: "Personal theme" };
const kindTag = (k) => h("span", { class: `tag ${k === "server" ? "server" : "personal"}` }, KIND[k] || k);
const show = (...els) => { view.replaceChildren(...els); window.scrollTo(0, 0); };
const error = (e) => h("div", { class: "note err" }, e.message || String(e));
const stripe = () => h("div", { class: "stripe" }, h("i"), h("i"), h("i"));
const head = (title) => h("div", { class: "head" }, h("h2", {}, title), stripe());
const logo = () => h("span", { class: "vimp" }, h("span", { class: "vi sun" }, "VI"), h("span", { class: "dp" }, h("i"), h("i")), h("span", {}, "MP"));

// ---- who is signed in -------------------------------------------------------------------------------------
async function loadMe() {
  try { me = await api("/api/me"); } catch { me = { user: null }; }
  const who = document.getElementById("who");
  document.getElementById("nav-mine").hidden = !me.user;
  document.getElementById("nav-admin").hidden = !me.admin;
  if (me.user) {
    who.replaceChildren(
      me.user.avatar ? h("img", { src: me.user.avatar, alt: "" }) : "",
      h("span", { class: "name" }, me.user.name),
      h("button", { class: "ghost", onclick: async () => { await post("/auth/logout", {}); location.hash = "#/"; location.reload(); } }, "Sign out"),
    );
  } else {
    who.replaceChildren(h("a", { class: "btn", href: "/auth/discord" }, "Sign in with Discord"));
  }
}

// ---- browse -----------------------------------------------------------------------------------------------
const browseState = { kind: "", q: "" };
async function browse() {
  const grid = h("div", { class: "grid" });
  const search = h("input", { type: "search", placeholder: "Search resources", value: browseState.q });
  const chips = [["", "All"], ["official", "Official"], ["server", "Server"], ["personal", "Personal"]].map(([k, label]) =>
    h("button", { class: `chip${browseState.kind === k ? " on" : ""}`, onclick: () => { browseState.kind = k; browse(); } }, label));
  let timer;
  search.addEventListener("input", () => { clearTimeout(timer); timer = setTimeout(() => { browseState.q = search.value; fill(); }, 250); });
  show(
    h("header", { class: "hero" },
      h("div", { class: "disc" }),
      logo(),
      h("span", { class: "sig" }, "resources"),
      h("p", { class: "lead" }, "Server resources everyone on a server sees, and personal ones only you see: a HUD, a map, a theme. Install them in one click from the VI:MP launcher's Resources tab."),
      h("div", { class: "btns" },
        h("a", { class: "btn", href: "#all" , onclick: (e) => { e.preventDefault(); document.getElementById("all").scrollIntoView(); } }, "Browse"),
        h("a", { class: "btn ghost", href: "#/upload" }, "Publish yours"),
        h("a", { class: "btn ghost", href: "https://vimp.app" }, "Get VI:MP"))),
    h("section", { id: "all" }, head("Resources"), h("div", { class: "bar" }, search, ...chips), grid),
  );
  async function fill() {
    const q = new URLSearchParams();
    if (browseState.q) q.set("q", browseState.q);
    if (browseState.kind === "official") q.set("official", "1");
    else if (browseState.kind) q.set("kind", browseState.kind);
    try {
      const { resources } = await api(`/api/resources?${q}`);
      grid.replaceChildren(...(resources.length ? resources.map(card) : [h("div", { class: "empty" }, "Nothing here yet.")]));
    } catch (e) { grid.replaceChildren(error(e)); }
  }
  fill();
}
function card(r) {
  return h("a", { class: `card ${r.official ? "official" : r.kind === "server" ? "server" : "personal"}`, href: `#/r/${r.name}` },
    h("div", { class: "meta" }, kindTag(r.kind), r.official && h("span", { class: "tag official" }, "Official")),
    h("h3", {}, r.title),
    h("p", {}, r.summary),
    h("div", { class: "meta" }, h("span", {}, h("b", {}, `v${r.latest}`)), h("span", {}, `${r.downloads} downloads`), h("span", {}, `by ${r.authors.join(", ")}`)),
  );
}

// ---- one resource -----------------------------------------------------------------------------------------
async function resource(name) {
  let d;
  try { d = await api(`/api/resources/${encodeURIComponent(name)}`); } catch (e) { return show(error(e)); }
  const r = d.resource;
  const latest = d.versions.find((v) => v.version === r.latest) || d.versions[0];
  const side = h("aside", { class: "side" },
    h("div", { class: "panel accent" },
      h("h3", {}, "Install"),
      r.kind === "server"
        ? h("p", { class: "muted" }, "In the VI:MP launcher: Resources, then Install. It goes into your server's resources folder and its server.cfg.")
        : h("p", { class: "muted" }, "In the VI:MP launcher: Resources, then Install. Only you see it, on any server that allows personal pages."),
      latest && latest.status === "approved" && h("a", { class: "btn ghost", href: latest.url }, `Download v${latest.version} (${size(latest.size)})`),
    ),
    h("div", { class: "panel" },
      h("h3", {}, "About"),
      h("dl", { class: "kv" },
        h("dt", {}, "Name"), h("dd", { class: "mono" }, r.name),
        h("dt", {}, "Authors"), h("dd", {}, r.authors.join(", ")),
        h("dt", {}, "License"), h("dd", {}, r.license),
        latest && latest.minVimp && [h("dt", {}, "VI:MP"), h("dd", {}, `${latest.minVimp} or newer`)],
        latest && latest.dependencies.length > 0 && [h("dt", {}, "Needs"), h("dd", {}, latest.dependencies.join(", "))],
        r.homepage && [h("dt", {}, "Home"), h("dd", {}, h("a", { href: r.homepage, rel: "noopener nofollow ugc", target: "_blank" }, r.homepage))],
        h("dt", {}, "Downloads"), h("dd", {}, String(r.downloads)),
      ),
    ),
    me.user && !d.mine && h("button", { class: "ghost", style: "margin-top:16px", onclick: () => reportIt(r.name, latest && latest.version) }, "Report"),
  );
  const convars = latest && latest.convars.length > 0 && h("div", {},
    head("Settings (server.cfg)"),
    h("div", { class: "tablewrap" }, h("table", {}, h("tr", {}, h("th", {}, "Convar"), h("th", {}, "Default"), h("th", {}, "What it does")),
      ...latest.convars.map((c) => h("tr", {}, h("td", { class: "mono" }, c.name), h("td", { class: "mono" }, c.default ?? ""), h("td", {}, c.description ?? ""))))));
  const versions = h("div", { class: "tablewrap" }, h("table", {},
    h("tr", {}, h("th", {}, "Version"), h("th", {}, "Published"), h("th", {}, "Size"), h("th", {}, "SHA-256"), d.mine && h("th", {}, "Status")),
    ...d.versions.map((v) => h("tr", {},
      h("td", {}, v.status === "approved" || d.mine ? h("a", { href: v.url }, v.version) : v.version),
      h("td", {}, when(v.createdAt)), h("td", {}, size(v.size)), h("td", { class: "mono" }, v.sha256),
      d.mine && h("td", {}, h("span", { class: `tag ${v.status}` }, v.status), v.reason ? h("div", { class: "muted" }, v.reason) : "")))));
  show(
    h("div", { class: "meta" }, kindTag(r.kind), r.official && h("span", { class: "tag official" }, "Official"), r.hidden && h("span", { class: "tag rejected" }, "Hidden")),
    h("h1", {}, r.title),
    h("p", { class: "lead" }, r.summary),
    h("div", { class: "detail" },
      h("div", { style: "min-width:0" },
        r.readme ? h("article", { class: "md", onclick: readmeAnchor }, renderMarkdown(r.readme, { dropTitle: [r.name, r.title], shift: 1, idPrefix: "readme-" }))
          : h("p", { class: "muted" }, "No README."),
        convars, head("Versions"), versions),
      side),
  );
}
// A README's own #links scroll to its headings: the page's routes use the hash too.
function readmeAnchor(e) {
  const a = e.target.closest && e.target.closest('a[href^="#"]');
  if (!a) return;
  e.preventDefault();
  const el = document.getElementById(`readme-${a.getAttribute("href").slice(1)}`);
  if (el) el.scrollIntoView({ behavior: "smooth" });
}
async function reportIt(name, version) {
  const reason = prompt(`What is wrong with ${name}? (cheats, malware, stolen work, ...)`);
  if (!reason) return;
  try { await post("/api/report", { name, version, reason }); alert("Thanks: the VI:MP team will look at it."); } catch (e) { alert(e.message); }
}

// ---- publish ----------------------------------------------------------------------------------------------
function upload() {
  if (!me.user) {
    return show(h("h1", {}, "Publish"), h("p", { class: "lead" }, "Sign in to publish a resource."), h("a", { class: "btn", href: "/auth/discord" }, "Sign in with Discord"));
  }
  const out = h("div", {});
  const input = h("input", { type: "file", accept: ".zip,application/zip", hidden: true });
  const drop = h("div", { class: "drop", onclick: () => input.click() },
    h("h2", { style: "margin:0" }, "Drop a .zip here"), h("p", { class: "muted" }, "or click to pick one (25 MB at most)"));
  const send = async (file) => {
    if (!file) return;
    out.replaceChildren(h("div", { class: "note" }, `Checking ${file.name}...`));
    try {
      const r = await api("/api/versions", { method: "POST", headers: { "content-type": "application/zip" }, body: file });
      out.replaceChildren(h("div", { class: "note" },
        r.status === "approved" ? `${r.name} ${r.version} is published.` : `${r.name} ${r.version} is uploaded: the VI:MP team reviews it before it shows in the launcher.`,
        " ", h("a", { href: `#/r/${r.name}` }, "See it")));
    } catch (e) {
      out.replaceChildren(h("div", { class: "note err" }, e.message, e.body && e.body.problems && h("ul", { class: "problems" }, ...e.body.problems.map((p) => h("li", {}, p)))));
    }
  };
  input.addEventListener("change", () => send(input.files[0]));
  drop.addEventListener("dragover", (e) => { e.preventDefault(); drop.classList.add("over"); });
  drop.addEventListener("dragleave", () => drop.classList.remove("over"));
  drop.addEventListener("drop", (e) => { e.preventDefault(); drop.classList.remove("over"); send(e.dataTransfer.files[0]); });
  show(
    h("h1", {}, "Publish"),
    h("p", { class: "lead" }, "One .zip with one folder, the resource, and a vimp-resource.json in it. ",
      h("a", { href: "https://github.com/VI-MP/resources/blob/main/docs/FORMAT.md", target: "_blank", rel: "noopener" }, "The package format"), "."),
    h("div", { class: "note warn" }, "Personal resources (page, theme) hold no Lua: they can change what you see, never the game. Programs and libraries (.exe, .dll, .asi) are refused in every kind."),
    drop, input, out,
  );
}

// ---- my resources -----------------------------------------------------------------------------------------
async function mine() {
  if (!me.user) return show(h("p", {}, "Sign in first."));
  let d;
  try { d = await api("/api/mine"); } catch (e) { return show(error(e)); }
  show(
    h("h1", {}, "My resources"),
    h("div", { class: "row", style: "margin-bottom:20px" }, h("a", { class: "btn", href: "#/upload" }, "Publish a version")),
    ...(d.resources.length ? d.resources.map((r) => h("div", { class: "panel", style: "margin-bottom:14px" },
      h("div", { class: "row" }, h("a", { href: `#/r/${r.name}` }, h("b", {}, r.title)), kindTag(r.kind), r.official && h("span", { class: "tag official" }, "Official"),
        r.hidden && h("span", { class: "tag rejected" }, "Hidden by the VI:MP team")),
      h("table", { style: "margin-top:10px" }, ...r.versions.map((v) => h("tr", {}, h("td", {}, v.version), h("td", {}, h("span", { class: `tag ${v.status}` }, v.status)),
        h("td", { class: "muted" }, v.reason || ""), h("td", {}, when(v.createdAt))))))) : [h("div", { class: "empty" }, "You have not published anything yet.")]),
  );
}

// ---- review (admins) --------------------------------------------------------------------------------------
async function admin() {
  if (!me.admin) return show(h("p", {}, "Admins only."));
  let d;
  try { d = await api("/api/admin/queue"); } catch (e) { return show(error(e)); }
  const review = async (v, approve) => {
    let reason = "";
    if (!approve) { reason = prompt(`Why is ${v.name} ${v.version} rejected? (the publisher sees this)`); if (!reason) return; }
    try { await post("/api/admin/review", { name: v.name, version: v.version, approve, reason }); admin(); } catch (e) { alert(e.message); }
  };
  show(
    h("h1", {}, "Review"),
    h("p", { class: "lead" }, "Download each version and read its code before approving: a server resource runs on servers and is sent to every player."),
    head(`Waiting (${d.pending.length})`),
    ...(d.pending.length ? d.pending.map((v) => h("div", { class: "panel", style: "margin-bottom:14px" },
      h("div", { class: "row" }, h("b", {}, `${v.title} ${v.version}`), kindTag(v.kind), h("span", { class: "muted" }, `by ${v.uploader}, ${when(v.createdAt)}`)),
      h("p", {}, v.meta.summary),
      h("p", { class: "muted" }, `${v.files} files, ${size(v.unpacked)} unpacked`, v.dependencies.length ? `, needs ${v.dependencies.join(", ")}` : ""),
      h("div", { class: "row" },
        h("a", { class: "btn ghost", href: v.url }, "Download to read"),
        h("button", { class: "ok", onclick: () => review(v, true) }, "Approve"),
        h("button", { class: "bad", onclick: () => review(v, false) }, "Reject")))) : [h("p", { class: "muted" }, "Nothing waits.")]),
    head(`Reports (${d.reports.length})`),
    ...(d.reports.length ? d.reports.map((p) => h("div", { class: "panel", style: "margin-bottom:10px" },
      h("div", { class: "row" }, h("a", { href: `#/r/${p.name}` }, h("b", {}, `${p.name} ${p.version}`)), h("span", { class: "muted" }, `from ${p.user}, ${when(p.createdAt)}`)),
      h("p", {}, p.reason),
      h("div", { class: "row" },
        h("button", { class: "bad", onclick: async () => { await post("/api/admin/resource", { name: p.name, hidden: true }); await post("/api/admin/report", { id: p.id }); admin(); } }, "Hide the resource"),
        h("button", { class: "ghost", onclick: async () => { await post("/api/admin/report", { id: p.id }); admin(); } }, "Dismiss")))) : [h("p", { class: "muted" }, "No reports.")]),
  );
}

// ---- routing ----------------------------------------------------------------------------------------------
function route() {
  const parts = location.hash.replace(/^#\/?/, "").split("/");
  for (const a of document.querySelectorAll("nav a")) a.classList.toggle("on", a.dataset.route === (parts[0] === "r" ? "" : parts[0]));
  if (parts[0] === "r" && parts[1]) return resource(decodeURIComponent(parts[1]));
  if (parts[0] === "upload") return upload();
  if (parts[0] === "mine") return mine();
  if (parts[0] === "admin") return admin();
  return browse();
}
window.addEventListener("hashchange", route);
loadMe().then(route);
