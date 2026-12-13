// Packs a resource folder into the zip resources.vimp.app takes (docs/FORMAT.md): the folder itself at the top.
//   node tools/pack.mjs <folder> [out.zip]
// With `meta`, that vimp-resource.json goes in instead of (or where there is no) the folder's own.
import { readdirSync, readFileSync, statSync, writeFileSync } from "node:fs";
import { basename, join, relative, sep } from "node:path";
import { deflateRawSync } from "node:zlib";
import { zip } from "./zipwrite.mjs";

export function packFolder(dir, meta) {
  const name = basename(dir);
  const files = [];
  const walk = (d) => {
    for (const e of readdirSync(d).sort()) {
      const p = join(d, e);
      if (statSync(p).isDirectory()) walk(p);
      else files.push(p);
    }
  };
  walk(dir);
  const out = files
    .filter((p) => !(meta && relative(dir, p) === "vimp-resource.json"))
    .map((p) => [`${name}/${relative(dir, p).split(sep).join("/")}`, new Uint8Array(readFileSync(p))]);
  if (meta) out.unshift([`${name}/vimp-resource.json`, JSON.stringify(meta, null, 2)]);
  return zip(out, { deflateRaw: (b) => deflateRawSync(b, { level: 9 }) });
}

if (process.argv[1] && process.argv[1].endsWith("pack.mjs")) {
  const [dir, out] = process.argv.slice(2);
  if (!dir) {
    console.error("node tools/pack.mjs <folder> [out.zip]");
    process.exit(2);
  }
  const target = out || `${basename(dir)}.zip`;
  writeFileSync(target, packFolder(dir));
  console.log(`${target}: packed`);
}
