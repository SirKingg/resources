// VI:MP's own resources, as packages for the hub: the ones in a VI-MP checkout's testdata/example/resources.
// Until each has its own vimp-resource.json, the hub's fields come from OFFICIAL (the version from fxmanifest.lua).
import { readFileSync, existsSync } from "node:fs";
import { join } from "node:path";
import { packFolder } from "./pack.mjs";

export const OFFICIAL = {
  "vimp-speedometer": { title: "Speedometer", summary: "A sports car speedometer: speed, revs, gear and the car's health, bottom right.", tags: ["hud", "vehicles"] },
  oxmysql: { title: "oxmysql", summary: "oxmysql's API over VI:MP's built-in database: ESX and QBCore resources save without a MySQL server.", tags: ["database", "framework"] },
  "mysql-async": { title: "mysql-async", summary: "mysql-async's API over VI:MP's built-in database, for older resources.", tags: ["database", "framework"] },
};

/** The VI-MP checkout: VIMP_REPO, else one beside this repo (../VI-MP), else "". */
export function findRepo() {
  if (process.env.VIMP_REPO) return process.env.VIMP_REPO;
  const beside = new URL("../../VI-MP/", import.meta.url);
  return existsSync(beside) ? decodeURIComponent(beside.pathname).replace(/^\/([A-Za-z]:)/, "$1") : "";
}

/** [{ name, version, zip }] for each official resource the checkout has. */
export function officialPackages(repo) {
  const out = [];
  for (const [name, m] of Object.entries(OFFICIAL)) {
    const dir = join(repo, "testdata", "example", "resources", name);
    if (!existsSync(dir)) continue;
    const version = (readFileSync(join(dir, "fxmanifest.lua"), "utf8").match(/^version\s+'([^']+)'/m) || [])[1] || "1.0.0";
    const own = existsSync(join(dir, "vimp-resource.json"));
    const meta = own ? undefined : { name, version, kind: "server", authors: ["VI:MP"], license: "GPL-3.0-only", homepage: "https://github.com/bcortezf/VI-MP", ...m };
    out.push({ name, version: own ? JSON.parse(readFileSync(join(dir, "vimp-resource.json"), "utf8")).version : version, zip: packFolder(dir, meta) });
  }
  return out;
}
