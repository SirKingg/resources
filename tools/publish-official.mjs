// Publishes VI:MP's own resources (tools/official.mjs) to the hub, as official ones, with the publish token.
//   PowerShell:  $env:PUBLISH_TOKEN = "<the token>"; node tools/publish-official.mjs [hub] [server-data checkout]
// Where the sources are checked out: tools/official.mjs (VIMP_SERVER_DATA, VIMP_TRAINER_REPO).
// hub: https://resources.vimp.app by default. A version the hub already has is skipped (409), so it can run again.
import { findSources, officialPackages, serverData } from "./official.mjs";

const hub = (process.argv[2] || "https://resources.vimp.app").replace(/\/+$/, "");
const sources = { ...findSources(), ...(process.argv[3] ? { data: serverData(process.argv[3]) } : {}) };
const token = (process.env.PUBLISH_TOKEN || "").trim();
if (!token) {
  console.error("PUBLISH_TOKEN is not set: the token you put in Cloudflare with `npx wrangler secret put PUBLISH_TOKEN`.");
  process.exit(2);
}
const packages = officialPackages(sources);
if (!packages.length) {
  console.error("No sources checked out: pass server-data's folder, or set VIMP_SERVER_DATA and VIMP_TRAINER_REPO.");
  process.exit(2);
}
let failed = 0;
for (const p of packages) {
  const res = await fetch(`${hub}/api/versions`, {
    method: "POST",
    headers: { authorization: `Bearer ${token}`, "content-type": "application/zip" },
    body: p.zip,
  });
  const body = await res.json().catch(() => ({}));
  if (res.status === 201) console.log(`${p.name} ${p.version}: published (${body.status})`);
  else if (res.status === 409) console.log(`${p.name} ${p.version}: already there`);
  else {
    failed++;
    console.error(`${p.name} ${p.version}: ${res.status} ${body.error || ""}${body.problems ? ` (${body.problems.join("; ")})` : ""}`);
  }
}
process.exit(failed ? 1 : 0);
