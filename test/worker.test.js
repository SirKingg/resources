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

test("owners and admins edit a page; the edits stay when a new version comes", async () => {
  const env = fakeEnv({ PUBLISH_TOKEN: TOKEN, ADMINS: "discord:9" });
  const mod = await player(env, "discord:9", "Mod");
  const ana = await player(env, "discord:1", "Ana");
  const bob = await player(env, "discord:2", "Bob");
  assert.equal((await upload(env, pkg("radio", "1.0.0"), ana)).status, 201);
  await call(env, "/api/admin/review", { method: "POST", body: JSON.stringify({ name: "radio", version: "1.0.0", approve: true }), headers: mod });
  const edit = (b, h) => call(env, "/api/resource", { method: "POST", body: JSON.stringify(b), headers: h });

  assert.equal((await edit({ name: "radio", fields: { summary: "Nope" } }, bob)).status, 403, "not the owner");
  assert.equal((await edit({ name: "radio", fields: { summary: "Nope" } }, { cookie: ana.cookie, origin: "https://evil.example" })).status, 401);
  assert.equal((await edit({ name: "radio", official: true }, ana)).status, 403, "official is for admins");
  const bad = await edit({ name: "radio", fields: { homepage: "javascript:alert(1)", tags: ["Bad Tag"], owner_id: "x" } }, ana);
  assert.equal(bad.status, 422);
  assert.equal((await body(bad)).problems.length, 3);

  const ok = await edit({ name: "radio", fields: { summary: "A radio for cars", homepage: "https://github.com/a/radio", readme: "# Radio\n\n**new**" } }, ana);
  assert.equal(ok.status, 200);
  let r = (await body(await call(env, "/api/resources/radio", { headers: ana }))).resource;
  assert.equal(r.summary, "A radio for cars");
  assert.equal(r.homepage, "https://github.com/a/radio");
  assert.equal(r.readme, "# Radio\n\n**new**");
  assert.deepEqual(r.edited.sort(), ["homepage", "readme", "summary"]);

  await upload(env, pkg("radio", "1.1.0", { title: "Car radio" }), ana);
  await call(env, "/api/admin/review", { method: "POST", body: JSON.stringify({ name: "radio", version: "1.1.0", approve: true }), headers: mod });
  r = (await body(await call(env, "/api/resources/radio"))).resource;
  assert.equal(r.latest, "1.1.0");
  assert.equal(r.title, "Car radio", "a field nobody edited follows the package");
  assert.equal(r.summary, "A radio for cars", "an edited one stays");

  assert.equal((await edit({ name: "radio", fields: { summary: null } }, ana)).status, 200);
  assert.equal((await body(await call(env, "/api/resources/radio"))).resource.summary, "radio 1.1.0", "back to the package's");

  assert.equal((await edit({ name: "radio", official: true, hidden: false, owner: "discord:2" }, mod)).status, 200);
  r = (await body(await call(env, "/api/resources/radio", { headers: bob }))).resource;
  assert.equal(r.official, true);
  assert.equal(r.owner, "Bob");
  assert.equal((await edit({ name: "radio", owner: "discord:404" }, mod)).status, 422);

  const all = await body(await call(env, "/api/admin/all", { headers: mod }));
  assert.equal(all.resources[0].name, "radio");
  assert.equal(all.resources[0].versions, 2);
  assert.ok(all.users.find((u) => u.id === "discord:9").admin);
  assert.equal((await call(env, "/api/admin/all", { headers: ana })).status, 403);
});

test("covers and screenshots: kept with the version, shown on cards and pages, hidden until approved", async () => {
  const PNG = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 1, 2, 3]);
  const JPG = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 4, 5]);
  const env = fakeEnv({ PUBLISH_TOKEN: TOKEN });
  const pics = { cover: "media/cover.png", screenshots: ["media/a.jpg"] };
  const files = [["phone/media/cover.png", PNG], ["phone/media/a.jpg", JPG]];
  const ana = await player(env, "discord:1", "Ana");
  assert.equal((await upload(env, pkg("phone", "1.0.0", pics, files), ana)).status, 201);
  // Pending: nobody but its owner (and the admins) sees its pictures.
  assert.equal((await call(env, "/media/phone/1.0.0/cover.png")).status, 404);
  const own = await call(env, "/media/phone/1.0.0/cover.png", { headers: { cookie: ana.cookie } });
  assert.equal(own.status, 200);
  assert.equal(own.headers.get("cache-control"), "no-store");
  const mine = await body(await call(env, "/api/resources/phone", { headers: { cookie: ana.cookie } }));
  assert.equal(mine.versions[0].cover, "/media/phone/1.0.0/cover.png");
  assert.deepEqual(mine.versions[0].screenshots, ["/media/phone/1.0.0/shot-1.jpg"]);

  // Approved (here by a new version through the token): the card, the page and the launcher get them.
  assert.equal((await upload(env, pkg("phone", "1.1.0", pics, files), { authorization: `Bearer ${TOKEN}` })).status, 201);
  const { resources } = await body(await call(env, "/api/resources"));
  assert.equal(resources[0].cover, "/media/phone/1.1.0/cover.png");
  const page = await body(await call(env, "/api/resources/phone"));
  assert.equal(page.resource.cover, "/media/phone/1.1.0/cover.png");
  assert.deepEqual(page.resource.screenshots, ["/media/phone/1.1.0/shot-1.jpg"]);
  assert.equal((await body(await call(env, "/api/catalog"))).resources[0].cover, "/media/phone/1.1.0/cover.png");
  const pic = await call(env, "/media/phone/1.1.0/shot-1.jpg");
  assert.equal(pic.status, 200);
  assert.equal(pic.headers.get("content-type"), "image/jpeg");
  assert.match(pic.headers.get("cache-control"), /immutable/);
  assert.match(pic.headers.get("content-security-policy"), /sandbox/);
  assert.deepEqual(new Uint8Array(await pic.arrayBuffer()), JPG);
  // Nothing else is served from /media/.
  assert.equal((await call(env, "/media/phone/1.1.0/shot-1.png")).status, 404);
  assert.equal((await call(env, "/media/phone/1.1.0/1.0.0.zip")).status, 404);
  assert.equal((await call(env, "/media/phone/1.1.0/../1.1.0.zip")).status, 404);

  // Without pictures, no cover: the card draws its initials.
  assert.equal((await upload(env, pkg("plain", "1.0.0"), { authorization: `Bearer ${TOKEN}` })).status, 201);
  const plain = (await body(await call(env, "/api/resources"))).resources.find((r) => r.name === "plain");
  assert.equal(plain.cover, undefined);
});
