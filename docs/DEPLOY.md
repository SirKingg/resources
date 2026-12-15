# Putting resources.vimp.app online

It is one Cloudflare Worker, on the account that has `vimp.app`, with a D1 database (the list) and an R2 bucket (the
zips). Every step is run once, from this folder, with `npx wrangler` signed in (`npx wrangler login`).

## 1. Database and storage

```sh
npx wrangler d1 create vimp-resources        # prints the database_id
npx wrangler r2 bucket create vimp-resources
```

Copy `wrangler.toml.example` to `wrangler.toml` (git ignores it) and put the `database_id` in it. Then make the tables:

```sh
npx wrangler d1 execute vimp-resources --remote --file schema.sql
```

`schema.sql` can run again at any time: it only adds what is missing.

## 2. The Discord application

1. https://discord.com/developers/applications → **New Application** → "VI:MP Resources" (once).
2. **OAuth2** → **Redirects**: add `https://resources.vimp.app/auth/discord/callback` and save.
3. Copy the **Application ID** into `wrangler.toml` (`DISCORD_CLIENT_ID`).
4. `ADMINS` in `wrangler.toml`: who reviews, as `discord:<Discord user id>`, comma separated (Discord: Settings →
   Advanced → Developer Mode, then right-click yourself → Copy User ID).

## 3. Publish

```sh
npx wrangler deploy
```

`routes` in `wrangler.toml` puts it on `resources.vimp.app` (Cloudflare makes the DNS record and the certificate).
The site works from here; signing in waits for the secrets below.

## 4. Secrets

Each one is typed or pasted into the terminal when wrangler asks: never in a file, a commit or a chat.

- Discord: **OAuth2** → **Reset Secret**, copy it, then:

  ```sh
  npx wrangler secret put DISCORD_CLIENT_SECRET
  ```

- The publish token, which lets VI:MP publish its official resources. Make a long random one, put it in Cloudflare,
  and keep a copy in a password manager (it is needed again for each official release):

  ```sh
  node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"
  npx wrangler secret put PUBLISH_TOKEN
  ```

## 5. The official resources

With a [VI-MP/server-data](https://github.com/VI-MP/server-data) checkout beside this repo (`../server-data`; or set
`VIMP_SERVER_DATA`, or a VI-MP checkout `../VI-MP` with its `server-data/` submodule), in PowerShell:

```powershell
$env:PUBLISH_TOKEN = "<the publish token>"
node tools/publish-official.mjs
```

It publishes the speedometer, oxmysql and mysql-async, the optional parts chat, playerlist, playernames and playerblips, the pvp commands, the trainer when `bcortezf/vimp-resources` is checked out
beside this repo as `bcortezf-vimp-resources`, and the personal resources in this repo's `official/` (the compass,
the performance meter and two themes; `tools/official.mjs`), as official, approved versions. A version the hub
already has is skipped: to publish a change to one in `official/`, raise `version` in its `vimp-resource.json`.
`official/previews/` holds the pictures their READMEs show; it is not part of any package.

**Automatically:** the workflow `Publish official resources` (`.github/workflows/publish-official.yml`) does the same
from GitHub every 6 hours, on demand and when these tools or `official/` change, from VI-MP/server-data's `main` and the trainer's `main`. It
needs the publish token as this repo's Actions secret `PUBLISH_TOKEN`:

```powershell
gh secret set PUBLISH_TOKEN -R VI-MP/resources
```

A changed resource is published once its `version` in fxmanifest.lua is raised: versions never change once published.

## On this PC

```sh
npm test                 # the package checks and the whole API, over SQLite
node tools/dev.mjs       # the site on http://localhost:8787, with the official resources of ../server-data
```

`tools/dev.mjs` signs in without Discord at `/auth/dev?as=<name>` (add `&admin=1` for an admin). That route exists
only there, never in the Worker.
