// VI:MP's own resources, as packages for the hub. Each comes from a checkout of the repo it lives in:
//   vimp     a VI-MP checkout with its server-data submodule (VIMP_REPO, else ../VI-MP): server-data/resources/<name>
//   trainer  a bcortezf/vimp-resources checkout (VIMP_TRAINER_REPO, else ../bcortezf-vimp-resources): resources/<name>
//   hub      this repo: official/<name>, VI:MP's personal resources (pages and themes), each with its vimp-resource.json
// Until each has its own vimp-resource.json, its hub fields are here; the version is fxmanifest.lua's. A version the
// hub has is never published again (versions are immutable): raise `version` in fxmanifest.lua to publish a change.
// Pictures: official/media/<name>/ in this repo holds a resource's cover.* and shot-<n>.* (png, jpg or webp). They go
// into its package as media/, named in its vimp-resource.json as `cover` and `screenshots`, so the resource's own
// repo needs no pictures. Changing them needs a new version too.
import { readFileSync, readdirSync, existsSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { packFolder } from "./pack.mjs";

const VIMP_HOME = "https://github.com/VI-MP/VI-MP";

export const OFFICIAL = [
  {
    name: "vimp-speedometer", from: "vimp", path: "server-data/resources/vimp-speedometer",
    meta: { title: "Speedometer", summary: "A sports car speedometer: speed, revs, gear and the car's health, bottom right.", tags: ["hud", "vehicles"],
      authors: ["VI:MP"], license: "GPL-3.0-only", homepage: VIMP_HOME },
  },
  {
    name: "oxmysql", from: "vimp", path: "server-data/resources/oxmysql",
    meta: { title: "oxmysql", summary: "oxmysql's API over VI:MP's built-in database: ESX and QBCore resources save without a MySQL server.",
      tags: ["database", "framework"], authors: ["VI:MP"], license: "GPL-3.0-only", homepage: VIMP_HOME },
  },
  {
    name: "mysql-async", from: "vimp", path: "server-data/resources/mysql-async",
    meta: { title: "mysql-async", summary: "mysql-async's API over VI:MP's built-in database, for older resources.", tags: ["database", "framework"],
      authors: ["VI:MP"], license: "GPL-3.0-only", homepage: VIMP_HOME },
  },
  // VI:MP's optional parts (0.3.1-beta.6): each is on for every player while its resource runs, off without it.
  {
    name: "chat", from: "vimp", path: "server-data/resources/chat",
    meta: { title: "Chat", summary: "The text chat for every player, with who joins, leaves and dies. Without it nobody has chat.",
      tags: ["chat", "core"], authors: ["VI:MP"], license: "GPL-3.0-only", minVimp: "0.3.1-beta.6", homepage: VIMP_HOME },
  },
  {
    name: "playerlist", from: "vimp", path: "server-data/resources/playerlist",
    meta: { title: "Player list", summary: "The list of everyone on the server, for every player. Without it nobody has it.",
      tags: ["hud", "core"], authors: ["VI:MP"], license: "GPL-3.0-only", minVimp: "0.3.1-beta.6", homepage: VIMP_HOME },
  },
  {
    name: "playernames", from: "vimp", path: "server-data/resources/playernames",
    meta: { title: "Player names", summary: "Name tags over the other players, for every player. Without it nobody sees them.",
      tags: ["hud", "core"], authors: ["VI:MP"], license: "GPL-3.0-only", minVimp: "0.3.1-beta.6", homepage: VIMP_HOME },
  },
  {
    name: "playerblips", from: "vimp", path: "server-data/resources/playerblips",
    meta: { title: "Player blips", summary: "Every other player on the minimap and the map, for every player.",
      tags: ["map", "core"], authors: ["VI:MP"], license: "GPL-3.0-only", minVimp: "0.3.1-beta.6", homepage: VIMP_HOME },
  },
  {
    name: "pvp", from: "vimp", path: "server-data/resources/pvp",
    meta: { title: "PvP commands", summary: "/passive, /pvp and /team for the players, under the server's vimp_pvp rule. Without it they have no commands.",
      tags: ["pvp", "core"], authors: ["VI:MP"], license: "GPL-3.0-only", minVimp: "0.3.1-beta.6", homepage: VIMP_HOME },
  },
  {
    name: "voice", from: "vimp", path: "server-data/resources/voice",
    meta: { title: "Voice chat", summary: "Proximity voice chat with push to talk, for every player. With its HUD. VI:MP only carries voice: without a voice resource no microphone opens.",
      tags: ["voice", "core"], authors: ["VI:MP"], license: "GPL-3.0-only", homepage: VIMP_HOME },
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

/** Where each source is checked out ("" when it is not). */
export function findSources() {
  return {
    vimp: process.env.VIMP_REPO || beside("VI-MP"),
    trainer: process.env.VIMP_TRAINER_REPO || beside("bcortezf-vimp-resources"),
    hub: fileURLToPath(new URL("../", import.meta.url)),
  };
}

/** VI-MP's checkout alone (older callers). */
export function findRepo() {
  return findSources().vimp;
}

const PICTURE = /^(cover|shot-(\d+))\.(png|jpe?g|webp)$/;

/** The pictures this repo keeps for a resource: { files: [[rel, bytes]], cover, screenshots }. */
export function mediaFor(hub, name) {
  const dir = hub ? join(hub, "official", "media", name) : "";
  if (!dir || !existsSync(dir)) return { files: [], fields: {} };
  const found = readdirSync(dir).map((f) => [f, f.match(PICTURE)]).filter(([, m]) => m);
  const cover = found.find(([, m]) => m[1] === "cover");
  const shots = found.filter(([, m]) => m[2]).sort((a, b) => Number(a[1][2]) - Number(b[1][2]));
  const files = [...(cover ? [cover] : []), ...shots].map(([f]) => [`media/${f}`, new Uint8Array(readFileSync(join(dir, f)))]);
  const fields = {};
  if (cover) fields.cover = `media/${cover[0]}`;
  if (shots.length) fields.screenshots = shots.map(([f]) => `media/${f}`);
  return { files, fields };
}

/** [{ name, version, zip }] for each official resource whose checkout is there. `sources`: findSources(), or a
 * VI-MP checkout's folder (only its resources). */
export function officialPackages(sources = findSources()) {
  const src = typeof sources === "string" ? { vimp: sources } : sources;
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
    const media = mediaFor(src.hub, o.name);
    let meta = own ? undefined : { name: o.name, version, kind: "server", ...o.meta };
    if (media.files.length) meta = { ...(meta || JSON.parse(readFileSync(ownFile, "utf8"))), ...media.fields };
    out.push({ name: o.name, version, zip: packFolder(dir, meta, o.exclude || [], media.files) });
  }
  return out;
}
