// Publishes VI:MP's own resources (tools/official.mjs) to the hub, as official ones, with the publish token.
//   PowerShell:  $env:PUBLISH_TOKEN = "<the token>"; node tools/publish-official.mjs [hub] [VI-MP checkout]
// hub: https://resources.vimp.app by default. A version the hub already has is skipped (409), so it can run again.
import { findRepo, officialPackages } from "./official.mjs";

const hub = (process.argv[2] || "https://resources.vimp.app").replace(/\/+$/, "");
const repo = process.argv[3] || findRepo();
const token = (process.env.PUBLISH_TOKEN || "").trim();
if (!token) {
  console.error("PUBLISH_TOKEN is not set: the token you put in Cloudflare with `npx wrangler secret put PUBLISH_TOKEN`.");
  process.exit(2);
}
if (!repo) {
  console.error("No VI-MP checkout: pass its folder, or set VIMP_REPO.");
  process.exit(2);
}
let failed = 0;
for (const p of officialPackages(repo)) {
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
