// VI:MP's own resources, as packages for the hub. Each comes from a checkout of the repo it lives in:
//   data     a VI-MP/server-data checkout (VIMP_SERVER_DATA, else ../server-data, else the server-data/ submodule of
//            a VI-MP checkout: VIMP_REPO, else ../VI-MP): resources/<name>
//   trainer  a bcortezf/vimp-resources checkout (VIMP_TRAINER_REPO, else ../bcortezf-vimp-resources): resources/<name>
//   hub      this repo: official/<name>, VI:MP's personal resources (pages and themes), each with its vimp-resource.json
// Until each has its own vimp-resource.json, its hub fields are here; the version is fxmanifest.lua's. A version the
// hub has is never published again (versions are immutable): raise `version` in fxmanifest.lua to publish a change.
import { readFileSync, existsSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { packFolder } from "./pack.mjs";

const VIMP_HOME = "https://github.com/VI-MP/server-data";

export const OFFICIAL = [
  {
    name: "vimp-speedometer", from: "data", path: "resources/vimp-speedometer",
    meta: { title: "Speedometer", summary: "A sports car speedometer: speed, revs, gear and the car's health, bottom right.", tags: ["hud", "vehicles"],
      authors: ["VI:MP"], license: "GPL-3.0-only", homepage: VIMP_HOME },
  },
  {
    name: "oxmysql", from: "data", path: "resources/oxmysql",
    meta: { title: "oxmysql", summary: "oxmysql's API over VI:MP's built-in database: ESX and QBCore resources save without a MySQL server.",
      tags: ["database", "framework"], authors: ["VI:MP"], license: "GPL-3.0-only", homepage: VIMP_HOME },
  },
  {
    name: "mysql-async", from: "data", path: "resources/mysql-async",
    meta: { title: "mysql-async", summary: "mysql-async's API over VI:MP's built-in database, for older resources.", tags: ["database", "framework"],
      authors: ["VI:MP"], license: "GPL-3.0-only", homepage: VIMP_HOME },
  },
  // VI:MP's optional parts (0.3.1-beta.6): each is on for every player while its resource runs, off without it.
  {
    name: "chat", from: "data", path: "resources/chat",
    meta: { title: "Chat", summary: "The text chat for every player, with who joins, leaves and dies. Without it nobody has chat.",
      tags: ["chat", "core"], authors: ["VI:MP"], license: "GPL-3.0-only", minVimp: "0.3.1-beta.6", homepage: VIMP_HOME },
  },
  {
    name: "playerlist", from: "data", path: "resources/playerlist",
    meta: { title: "Player list", summary: "The list of everyone on the server, for every player. Without it nobody has it.",
      tags: ["hud", "core"], authors: ["VI:MP"], license: "GPL-3.0-only", minVimp: "0.3.1-beta.6", homepage: VIMP_HOME },
  },
  {
    name: "playernames", from: "data", path: "resources/playernames",
    meta: { title: "Player names", summary: "Name tags over the other players, for every player. Without it nobody sees them.",
      tags: ["hud", "core"], authors: ["VI:MP"], license: "GPL-3.0-only", minVimp: "0.3.1-beta.6", homepage: VIMP_HOME },
  },
  {
    name: "playerblips", from: "data", path: "resources/playerblips",
    meta: { title: "Player blips", summary: "Every other player on the minimap and the map, for every player.",
      tags: ["map", "core"], authors: ["VI:MP"], license: "GPL-3.0-only", minVimp: "0.3.1-beta.6", homepage: VIMP_HOME },
  },
  {
    name: "pvp", from: "data", path: "resources/pvp",
    meta: { title: "PvP commands", summary: "/passive, /pvp and /team for the players, under the server's vimp_pvp rule. Without it they have no commands.",
      tags: ["pvp", "core"], authors: ["VI:MP"], license: "GPL-3.0-only", minVimp: "0.3.1-beta.6", homepage: VIMP_HOME },
  },
  {
    name: "vimp-trainer", from: "trainer", path: "resources/vimp-trainer", exclude: ["tools/"],
    meta: { title: "VI:MP Trainer", summary: "An F1 menu: vehicles, teleports, health, weapons, and the server's time and weather. Admin actions need ACEs.",
      tags: ["trainer", "nui", "admin", "vehicles", "teleport"], authors: ["bcortezf"], license: "GPL-3.0-or-later", minVimp: "0.2.7",
      homepage: "https://github.com/bcortezf/vimp-resources/tree/main/resources/vimp-trainer" },
  },
  // Personal resources: their own vimp-resource.json says everything, the version included.
  { name: "vimp-compass", from: "hub", path: "official/vimp-compass" },
  { name: "vimp-performance", from: "hub", path: "official/vimp-performance" },
  { name: "vimp-theme-colorblind", from: "hub", path: "official/vimp-theme-colorblind" },
  { name: "vimp-theme-contrast", from: "hub", path: "official/vimp-theme-contrast" },
];

const beside = (folder) => {
  const u = new URL(`../../${folder}/`, import.meta.url);
  return existsSync(u) ? decodeURIComponent(u.pathname).replace(/^\/([A-Za-z]:)/, "$1") : "";
};

/** The server-data checkout in `dir`: `dir` itself, or a VI-MP checkout's server-data/ submodule ("" when neither). */
export function serverData(dir) {
  if (!dir) return "";
  const sub = join(dir, "server-data");
  if (existsSync(join(sub, "resources"))) return sub;
  return existsSync(join(dir, "resources")) ? dir : "";
}

/** Where each source is checked out ("" when it is not). */
export function findSources() {
  return {
    data: serverData(process.env.VIMP_SERVER_DATA) || serverData(beside("server-data"))
      || serverData(process.env.VIMP_REPO || beside("VI-MP")),
    trainer: process.env.VIMP_TRAINER_REPO || beside("bcortezf-vimp-resources"),
    hub: fileURLToPath(new URL("../", import.meta.url)),
  };
}

/** The server-data checkout alone (older callers). */
export function findRepo() {
  return findSources().data;
}

/** [{ name, version, zip }] for each official resource whose checkout is there. `sources`: findSources(), or a
 * server-data (or VI-MP) checkout's folder (only its resources). */
export function officialPackages(sources = findSources()) {
  const src = typeof sources === "string" ? { data: serverData(sources) } : sources;
  const out = [];
  for (const o of OFFICIAL) {
    const root = src[o.from];
    const dir = root ? join(root, o.path) : "";
    // A server resource has its fxmanifest.lua; a personal one (page, theme) has none, only its vimp-resource.json.
    if (!dir || !(existsSync(join(dir, "fxmanifest.lua")) || existsSync(join(dir, "vimp-resource.json")))) continue;
    const ownFile = join(dir, "vimp-resource.json");
    const own = existsSync(ownFile);
    const version = own
      ? JSON.parse(readFileSync(ownFile, "utf8")).version
      : (readFileSync(join(dir, "fxmanifest.lua"), "utf8").match(/^version\s+'([^']+)'/m) || [])[1] || "1.0.0";
    const meta = own ? undefined : { name: o.name, version, kind: "server", ...o.meta };
    out.push({ name: o.name, version, zip: packFolder(dir, meta, o.exclude || []) });
  }
  return out;
}
