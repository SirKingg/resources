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
