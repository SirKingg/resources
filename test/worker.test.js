import { test } from "node:test";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { zip } from "../tools/zipwrite.mjs";
import worker from "../src/worker.js";
import { fakeEnv } from "./fake-env.js";

const ORIGIN = "https://resources.vimp.app";
const TOKEN = "publish-secret";

const pkg = (name, version, over = {}, extra = []) => zip([
  [`${name}/vimp-resource.json`, JSON.stringify({
    name, title: name, version, kind: "server", summary: `${name} ${version}`, authors: ["someone"], license: "MIT", ...over,
  })],
  [`${name}/fxmanifest.lua`, "fx_version 'cerulean'\n"],
  [`${name}/README.md`, `about ${name} ${version}`],
  ...extra,
]);

const call = (env, path, init = {}) => worker.fetch(new Request(ORIGIN + path, init), env);
const body = async (res) => res.json();

/** A signed-in player: a user and a session made as sign-in makes them. */
async function player(env, id, name) {
  const sid = `sid-${id}`;
  const hash = createHash("sha256").update(sid).digest("hex");
  env.sql.prepare("INSERT INTO users (id, name, created_at) VALUES (?, ?, ?)").run(id, name, Date.now());
  env.sql.prepare("INSERT INTO sessions (id, user_id, expires_at) VALUES (?, ?, ?)").run(hash, id, Date.now() + 1e9);
  return { cookie: `vimp_sid=${sid}`, origin: ORIGIN };
}

const upload = (env, buf, headers) => call(env, "/api/versions", { method: "POST", body: buf, headers: { "content-type": "application/zip", ...headers } });

test("the publish token makes official, approved versions the launcher sees", async () => {
  const env = fakeEnv({ PUBLISH_TOKEN: TOKEN });
  const res = await upload(env, pkg("oxmysql", "1.0.0"), { authorization: `Bearer ${TOKEN}` });
  assert.equal(res.status, 201);
  const up = await body(res);
  assert.equal(up.status, "approved");
  const cat = await body(await call(env, "/api/catalog"));
  assert.equal(cat.resources.length, 1);
  const r = cat.resources[0];
  assert.equal(r.name, "oxmysql");
  assert.equal(r.official, true);
  assert.equal(r.version, "1.0.0");
  assert.equal(r.sha256, up.sha256);
  const dl = await call(env, r.url);
  assert.equal(dl.status, 200);
  assert.equal(dl.headers.get("x-sha256"), up.sha256);
  assert.equal(createHash("sha256").update(env.files.get("oxmysql/1.0.0.zip")).digest("hex"), up.sha256);
  const one = await body(await call(env, "/api/resources/oxmysql"));
  assert.equal(one.resource.downloads, 1);
  assert.equal(one.resource.readme, "about oxmysql 1.0.0");
});

test("a player's version waits for review, then shows; its name is theirs", async () => {
  const env = fakeEnv({ ADMINS: "discord:9" });
  const ana = await player(env, "discord:1", "Ana");
  const bob = await player(env, "discord:2", "Bob");
  const mod = await player(env, "discord:9", "Mod");

  assert.equal((await upload(env, pkg("cars", "1.0.0"), {})).status, 401, "signed out");
  const res = await upload(env, pkg("cars", "1.0.0"), ana);
  assert.equal(res.status, 201);
  assert.equal((await body(res)).status, "pending");
  assert.equal((await body(await call(env, "/api/catalog"))).resources.length, 0, "pending: not in the launcher");
  assert.equal((await call(env, "/api/resources/cars")).status, 404, "pending: not public");
  assert.equal((await call(env, "/dl/cars/1.0.0.zip")).status, 404);
  assert.equal((await call(env, "/dl/cars/1.0.0.zip", { headers: ana })).status, 200, "its owner can get it");
  assert.equal((await body(await call(env, "/api/mine", { headers: ana }))).resources[0].versions[0].status, "pending");

  assert.equal((await upload(env, pkg("cars", "1.0.1"), bob)).status, 403, "someone else's name");
  assert.equal((await upload(env, pkg("cars", "1.0.0"), ana)).status, 409, "a version is published once");
  assert.equal((await upload(env, pkg("cars", "1.1.0", { kind: "theme" }, [["cars/theme.json", "{}"]]), ana)).status, 422,
    "a theme with a fxmanifest.lua is refused");

  assert.equal((await call(env, "/api/admin/queue", { headers: ana })).status, 403);
  const q = await body(await call(env, "/api/admin/queue", { headers: mod }));
  assert.equal(q.pending.length, 1);
  const review = (b, h = mod) => call(env, "/api/admin/review", { method: "POST", body: JSON.stringify(b), headers: h });
  assert.equal((await review({ name: "cars", version: "1.0.0", approve: false })).status, 400, "a rejection needs a reason");
  assert.equal((await review({ name: "cars", version: "1.0.0", approve: true }, { cookie: mod.cookie, origin: "https://evil.example" })).status, 403,
    "no cross-site writes");
  assert.equal((await review({ name: "cars", version: "1.0.0", approve: true })).status, 200);

  const cat = await body(await call(env, "/api/catalog"));
  assert.equal(cat.resources[0].name, "cars");
  assert.equal(cat.resources[0].official, false);
  const list = await body(await call(env, "/api/resources?q=car"));
  assert.equal(list.resources.length, 1);
  assert.equal((await body(await call(env, "/api/resources?kind=personal"))).resources.length, 0);
});

test("the newest approved version is the one offered", async () => {
  const env = fakeEnv({ PUBLISH_TOKEN: TOKEN, ADMINS: "discord:9" });
  const auth = { authorization: `Bearer ${TOKEN}` };
  await upload(env, pkg("hud", "1.0.0"), auth);
  await upload(env, pkg("hud", "1.2.0-beta.1"), auth);
  await upload(env, pkg("hud", "1.1.0"), auth);
  assert.equal((await body(await call(env, "/api/catalog"))).resources[0].version, "1.2.0-beta.1");
  await upload(env, pkg("hud", "1.2.0"), auth);
  const one = await body(await call(env, "/api/resources/hud"));
  assert.equal(one.resource.latest, "1.2.0");
  assert.deepEqual(one.versions.map((v) => v.version), ["1.2.0", "1.2.0-beta.1", "1.1.0", "1.0.0"]);
  assert.equal(one.resource.summary, "hud 1.2.0");
});

test("refused packages say why", async () => {
  const env = fakeEnv({ PUBLISH_TOKEN: TOKEN });
  const res = await upload(env, pkg("bad", "1.0.0", {}, [["bad/menu.dll", "MZ"]]), { authorization: `Bearer ${TOKEN}` });
  assert.equal(res.status, 422);
  assert.ok((await body(res)).problems.some((p) => /\.dll/.test(p)));
  assert.equal(env.files.size, 0, "nothing stored");
});

test("hidden resources leave the list and the launcher; banned players lose their session", async () => {
  const env = fakeEnv({ PUBLISH_TOKEN: TOKEN, ADMINS: "discord:9" });
  const mod = await player(env, "discord:9", "Mod");
  const ana = await player(env, "discord:1", "Ana");
  await upload(env, pkg("menu", "1.0.0"), { authorization: `Bearer ${TOKEN}` });
  const post = (path, b) => call(env, path, { method: "POST", body: JSON.stringify(b), headers: mod });
  assert.equal((await post("/api/admin/resource", { name: "menu", hidden: true })).status, 200);
  assert.equal((await body(await call(env, "/api/catalog"))).resources.length, 0);
  assert.equal((await call(env, "/dl/menu/1.0.0.zip")).status, 404);
  assert.equal((await post("/api/admin/ban", { user: "discord:1" })).status, 200);
  assert.equal((await body(await call(env, "/api/me", { headers: ana }))).user, null);
});
