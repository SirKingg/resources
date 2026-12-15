import { test } from "node:test";
import assert from "node:assert/strict";
import { deflateRawSync } from "node:zlib";
import { zip } from "../tools/zipwrite.mjs";
import { entries, read } from "../src/zip.js";
import { check, compareVersions, PackageError } from "../src/package.js";
import { packFolder } from "../tools/pack.mjs";
import { mkdtempSync, mkdirSync, writeFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

const meta = (over = {}) => JSON.stringify({
  name: "vimp-speedometer", title: "Speedometer", version: "1.0.3", kind: "server",
  summary: "A speedometer.", authors: ["VI:MP"], license: "MIT", ...over,
});

const server = (over = {}, extra = []) => zip([
  ["vimp-speedometer/vimp-resource.json", meta(over)],
  ["vimp-speedometer/fxmanifest.lua", "fx_version 'cerulean'\n"],
  ["vimp-speedometer/client.lua", "print('hi')\n"],
  ...extra,
]);

const problems = async (buf) => {
  try {
    await check(buf);
    return [];
  } catch (e) {
    assert.ok(e instanceof PackageError, e.stack);
    return e.problems;
  }
};

test("reads stored and deflated entries", async () => {
  for (const deflateRaw of [undefined, deflateRawSync]) {
    const buf = zip([["a/b.txt", "hello hello hello hello"]], { deflateRaw });
    const [e] = entries(buf);
    assert.equal(e.name, "a/b.txt");
    assert.equal(new TextDecoder().decode(await read(buf, e)), "hello hello hello hello");
  }
});

test("a good server resource passes, deflated too", async () => {
  for (const deflateRaw of [undefined, deflateRawSync]) {
    const buf = zip([
      ["vimp-speedometer/vimp-resource.json", meta({ dependencies: ["oxmysql"], tags: ["hud"], convars: [{ name: "units", default: "kmh" }] })],
      ["vimp-speedometer/fxmanifest.lua", "fx_version 'cerulean'\n"],
      ["vimp-speedometer/README.md", "Fast."],
    ], { deflateRaw });
    const r = await check(buf);
    assert.equal(r.meta.name, "vimp-speedometer");
    assert.equal(r.folder, "vimp-speedometer");
    assert.equal(r.files, 3);
    assert.equal(r.readme, "Fast.");
  }
});

test("refuses what is not one safe folder", async () => {
  assert.match((await problems(new Uint8Array([1, 2, 3])))[0], /not a zip/);
  assert.ok((await problems(server({}, [["other/x.txt", "x"]]))).some((p) => /exactly one folder/.test(p)));
  assert.ok((await problems(server({}, [["vimp-speedometer/../evil.lua", "x"]]))).some((p) => /\.\./.test(p)));
  assert.ok((await problems(server({}, [["/abs/x.lua", "x"]]))).some((p) => /absolute/.test(p)));
  assert.ok((await problems(server({}, [["vimp-speedometer\\x.lua", "x"]]))).some((p) => /not allowed in paths/.test(p)));
  assert.ok((await problems(server({}, [["vimp-speedometer/cheat.dll", "MZ"]]))).some((p) => /\.dll/.test(p)));
  assert.ok((await problems(server({}, [["vimp-speedometer/run.EXE", "MZ"]]))).some((p) => /\.exe/.test(p)));
  const link = zip([["vimp-speedometer/vimp-resource.json", meta()], ["vimp-speedometer/fxmanifest.lua", "x"], ["vimp-speedometer/l", "/etc"]],
    { unixMode: { "vimp-speedometer/l": 0o120777 } });
  assert.ok((await problems(link)).some((p) => /links/.test(p)));
});

test("refuses a bad vimp-resource.json", async () => {
  assert.ok((await problems(zip([["x1/fxmanifest.lua", "x"]]))).some((p) => /vimp-resource.json is missing/.test(p)));
  assert.ok((await problems(zip([["x1/vimp-resource.json", "{nope"]]))).some((p) => /not valid JSON/.test(p)));
  assert.ok((await problems(server({ name: "other" }))).some((p) => /not the folder's name/.test(p)));
  assert.ok((await problems(server({ version: "1.0" }))).some((p) => /^version/.test(p)));
  assert.ok((await problems(server({ kind: "mod" }))).some((p) => /^kind/.test(p)));
  assert.ok((await problems(server({ summary: "" }))).some((p) => /^summary/.test(p)));
  assert.ok((await problems(server({ homepage: "http://x.example" }))).some((p) => /^homepage/.test(p)));
  assert.ok((await problems(server({ dependencies: ["vimp-speedometer"] }))).some((p) => /itself/.test(p)));
  const noManifest = zip([["vimp-speedometer/vimp-resource.json", meta()]]);
  assert.ok((await problems(noManifest)).some((p) => /needs fxmanifest/.test(p)));
});

test("personal pages hold no Lua at all and name their page", async () => {
  const page = (files, over = {}) => zip([
    ["my-hud/vimp-resource.json", meta({ name: "my-hud", kind: "page", page: "html/index.html", ...over })],
    ["my-hud/html/index.html", "<p>hi</p>"],
    ...files,
  ]);
  assert.deepEqual(await problems(page([["my-hud/html/app.js", "1"], ["my-hud/html/bg.webp", "x"]])), []);
  assert.ok((await problems(page([["my-hud/client.lua", "x"]]))).some((p) => /\.lua/.test(p)));
  assert.ok((await problems(page([["my-hud/fxmanifest.lua", "x"]]))).some((p) => /\.lua/.test(p)));
  assert.ok((await problems(page([], { page: "html/missing.html" }))).some((p) => /not in the folder/.test(p)));
  assert.ok((await problems(page([], { page: undefined }))).some((p) => /^page/.test(p)));
  assert.ok((await problems(page([], { dependencies: ["oxmysql"] }))).some((p) => /only server/.test(p)));
});

test("themes hold no code", async () => {
  const theme = (files) => zip([
    ["neon/vimp-resource.json", meta({ name: "neon", kind: "theme" })],
    ["neon/theme.json", "{}"],
    ...files,
  ]);
  assert.deepEqual(await problems(theme([["neon/font.woff2", "x"]])), []);
  assert.ok((await problems(theme([["neon/x.js", "1"]]))).some((p) => /\.js/.test(p)));
  assert.ok((await problems(theme([["neon/x.html", "1"]]))).some((p) => /\.html/.test(p)));
  const noTheme = zip([["neon/vimp-resource.json", meta({ name: "neon", kind: "theme" })]]);
  assert.ok((await problems(noTheme)).some((p) => /needs theme.json/.test(p)));
});

test("versions order releases above their betas", () => {
  assert.equal(compareVersions("1.0.0", "1.0.0"), 0);
  assert.equal(compareVersions("1.0.1", "1.0.0"), 1);
  assert.equal(compareVersions("1.0.0-beta.2", "1.0.0"), -1);
  assert.equal(compareVersions("1.0.0-beta.10", "1.0.0-beta.9"), 1);
  assert.equal(compareVersions("0.10.0", "0.9.9"), 1);
});

test("pack leaves out what it is told to", async () => {
  const root = mkdtempSync(join(tmpdir(), "vimp-pack-"));
  const dir = join(root, "my-res");
  mkdirSync(join(dir, "tools"), { recursive: true });
  writeFileSync(join(dir, "fxmanifest.lua"), "fx_version 'cerulean'");
  writeFileSync(join(dir, "tools", "build.ps1"), "x");
  const meta = { name: "my-res", title: "Mine", version: "1.0.0", kind: "server", summary: "Mine.", authors: ["me"], license: "MIT" };
  assert.ok((await problems(packFolder(dir, meta))).some((p) => /\.ps1/.test(p)), "without exclude the .ps1 is refused");
  const r = await check(packFolder(dir, meta, ["tools/"]));
  assert.equal(r.files, 2);
  rmSync(root, { recursive: true, force: true });
});

// ---- cover and screenshots ----------------------------------------------------------------------------------
const PNG = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 13]);
const JPG = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 0, 16]);
const WEBP = new Uint8Array([0x52, 0x49, 0x46, 0x46, 4, 0, 0, 0, 0x57, 0x45, 0x42, 0x50]);

test("a cover and screenshots come out with the package, each as the picture it says it is", async () => {
  const buf = server({ cover: "media/cover.png", screenshots: ["media/1.jpg", "media/2.webp"] },
    [["vimp-speedometer/media/cover.png", PNG], ["vimp-speedometer/media/1.jpg", JPG], ["vimp-speedometer/media/2.webp", WEBP]]);
  const pkg = await check(buf);
  assert.deepEqual(pkg.media.map((m) => [m.role, m.ext, m.type, m.bytes.length]),
    [["cover", "png", "image/png", PNG.length], ["shot-1", "jpg", "image/jpeg", JPG.length], ["shot-2", "webp", "image/webp", WEBP.length]]);
  assert.deepEqual((await check(server())).media, []);
});

test("pictures that are missing, too big, not pictures or badly named are refused", async () => {
  assert.match((await problems(server({ cover: "media/cover.png" })))[0], /not in the folder/);
  assert.match((await problems(server({ cover: "media/cover.png" }, [["vimp-speedometer/media/cover.png", JPG]])))[0], /not a PNG/);
  assert.match((await problems(server({ cover: "media/cover.gif" }, [["vimp-speedometer/media/cover.gif", PNG]])))[0], /^cover:/);
  assert.match((await problems(server({ cover: "../x.png" })))[0], /^cover:/);
  assert.match((await problems(server({ screenshots: "a.png" })))[0], /^screenshots:/);
  assert.match((await problems(server({ screenshots: ["a.png", "a.png"] })))[0], /^screenshots:/);
  assert.match((await problems(server({ screenshots: Array.from({ length: 9 }, (_, i) => `s${i}.png`) })))[0], /^screenshots:/);
  const big = new Uint8Array(1024 * 1024 + 1);
  big.set(PNG);
  assert.match((await problems(server({ cover: "c.png" }, [["vimp-speedometer/c.png", big]])))[0], /over 1 MB/);
});
