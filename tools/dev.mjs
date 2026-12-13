// The site on this PC, without Cloudflare: the Worker over test/fake-env.js (SQLite in memory, files in memory)
// and public/ as the static files.
//   node tools/dev.mjs [port]          then http://localhost:8787
// VIMP_REPO=<a VI:MP checkout> (default: ../VI-MP) publishes its example resources first, as official ones.
// /auth/dev?as=<name>[&admin=1] signs in without Discord: only here, never in the Worker.
import { createServer } from "node:http";
import { readFileSync, existsSync } from "node:fs";
import { createHash, randomBytes } from "node:crypto";
import { extname, join } from "node:path";
import worker from "../src/worker.js";
import { fakeEnv } from "../test/fake-env.js";
import { packFolder } from "./pack.mjs";

const port = Number(process.argv[2]) || 8787;
const env = fakeEnv({ PUBLISH_TOKEN: randomBytes(16).toString("hex"), ADMINS: "dev:admin" });
const pub = new URL("../public/", import.meta.url);
const TYPES = { ".html": "text/html; charset=utf-8", ".js": "text/javascript", ".css": "text/css", ".svg": "image/svg+xml", ".png": "image/png" };

// What the official example resources say of themselves, until each has its own vimp-resource.json.
const OFFICIAL = {
  "vimp-speedometer": { title: "Speedometer", summary: "A sports car speedometer: speed, revs, gear and the car's health, bottom right.", tags: ["hud", "vehicles"] },
  oxmysql: { title: "oxmysql", summary: "oxmysql's API over VI:MP's built-in database: ESX and QBCore resources save without a MySQL server.", tags: ["database", "framework"] },
  "mysql-async": { title: "mysql-async", summary: "mysql-async's API over VI:MP's built-in database, for older resources.", tags: ["database", "framework"] },
};

async function seed() {
  // VIMP_REPO, or a VI-MP checkout beside this one.
  const beside = new URL("../../VI-MP/", import.meta.url);
  const repo = process.env.VIMP_REPO || (existsSync(beside) ? beside.pathname.replace(/^\/([A-Za-z]:)/, "$1") : "");
  if (!repo) return;
  for (const [name, m] of Object.entries(OFFICIAL)) {
    const dir = join(repo, "testdata", "example", "resources", name);
    if (!existsSync(dir)) continue;
    const own = join(dir, "vimp-resource.json");
    const version = (readFileSync(join(dir, "fxmanifest.lua"), "utf8").match(/^version\s+'([^']+)'/m) || [])[1] || "1.0.0";
    const meta = existsSync(own) ? undefined : { name, version, kind: "server", authors: ["VI:MP"], license: "GPL-3.0-only", homepage: "https://github.com/VI-MP/VI-MP", ...m };
    const res = await worker.fetch(new Request("http://localhost/api/versions", {
      method: "POST", body: packFolder(dir, meta), headers: { authorization: `Bearer ${env.PUBLISH_TOKEN}` },
    }), env);
    console.log(`seed ${name}: ${res.status} ${JSON.stringify(await res.json())}`);
  }
}

function devSignIn(url) {
  const as = (url.searchParams.get("as") || "player").replace(/[^A-Za-z0-9_-]/g, "").slice(0, 24) || "player";
  const id = url.searchParams.get("admin") === "1" ? "dev:admin" : `dev:${as}`;
  const sid = randomBytes(16).toString("hex");
  env.sql.prepare("INSERT INTO users (id, name, created_at) VALUES (?, ?, ?) ON CONFLICT(id) DO NOTHING").run(id, as, Date.now());
  env.sql.prepare("INSERT INTO sessions (id, user_id, expires_at) VALUES (?, ?, ?)").run(createHash("sha256").update(sid).digest("hex"), id, Date.now() + 864e5);
  return { status: 302, headers: { location: "/#/mine", "set-cookie": `vimp_sid=${sid}; Path=/; HttpOnly; SameSite=Lax` } };
}

createServer(async (req, res) => {
  const url = new URL(req.url, `http://localhost:${port}`);
  if (url.pathname === "/auth/dev") {
    const r = devSignIn(url);
    res.writeHead(r.status, r.headers).end();
    return;
  }
  if (/^\/(api|auth|dl)\//.test(url.pathname)) {
    const chunks = [];
    for await (const c of req) chunks.push(c);
    const body = chunks.length ? Buffer.concat(chunks) : undefined;
    const r = await worker.fetch(new Request(url, { method: req.method, headers: req.headers, body: req.method === "GET" ? undefined : body }), env);
    const headers = {};
    r.headers.forEach((v, k) => { headers[k] = v; });
    if (headers["set-cookie"]) headers["set-cookie"] = headers["set-cookie"].replace(/; Secure/g, ""); // http on this PC
    res.writeHead(r.status, headers).end(Buffer.from(await r.arrayBuffer()));
    return;
  }
  let file = new URL(`.${url.pathname === "/" ? "/index.html" : url.pathname}`, pub);
  if (!file.pathname.startsWith(pub.pathname) || !existsSync(file)) file = new URL("./index.html", pub);
  res.writeHead(200, { "content-type": TYPES[extname(file.pathname)] || "application/octet-stream" }).end(readFileSync(file));
}).listen(port, async () => {
  await seed();
  console.log(`resources.vimp.app (dev) on http://localhost:${port}  |  sign in: /auth/dev?as=you  or  /auth/dev?as=mod&admin=1`);
});
