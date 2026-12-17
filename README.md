# VI:MP Resources

**resources.vimp.app**: where VI:MP's resources live, and where the launcher's **Resources** tab installs them from in
one click.

- **Server resources**: everyone on the server sees them (a speedometer, a framework, a game mode). The launcher puts
  them in your server's `resources` folder and `ensure`s them.
- **Personal resources**: only you see them (a HUD, a map, a theme). No Lua at all: they change what you see, never the
  game, so they cannot be a mod menu.
- **Official** ones are VI:MP's own (the speedometer, oxmysql, mysql-async, the trainer, and the next ones).

Anyone can publish after signing in with Discord. The VI:MP team reviews every version before the launcher offers it,
every version is kept as uploaded, and the launcher checks each download's SHA-256.

| | |
|---|---|
| [docs/FORMAT.md](docs/FORMAT.md) | What a package holds, and what is refused |
| [docs/API.md](docs/API.md) | The API the site and the launcher use |
| [docs/DEPLOY.md](docs/DEPLOY.md) | Putting it online on Cloudflare, and running it on your PC |

```
src/worker.js     the Worker: API, sign-in, downloads
src/package.js    the package checks (src/zip.js reads the zip)
public/           the site
schema.sql        the database
tools/            pack.mjs (makes a package), dev.mjs (the site on your PC)
official/         VI:MP's own personal resources (pages and themes), and their preview pictures
test/             npm test
```

## Putting it online (Cloudflare)

From a PowerShell, on a PC signed in to the Cloudflare account that has `vimp.app`, with a VI-MP checkout beside this
repo (a folder named `VI-MP`). [docs/DEPLOY.md](docs/DEPLOY.md) explains each step.

**1. Get the repo and sign in**

```powershell
git clone git@github.com:VI-MP/resources.git
```
```powershell
cd resources; npm install
```
```powershell
npx wrangler login
```

**2. The database and the storage** (once). The first command prints a `database_id`: copy it.

```powershell
npx wrangler d1 create vimp-resources
```
```powershell
npx wrangler r2 bucket create vimp-resources
```

If Cloudflare asks to turn R2 on, do it in the dashboard (R2 has a free tier).

**3. Settings.** Copy `wrangler.toml.example` to `wrangler.toml` (git ignores it) and fill in:

- `database_id`: the one from step 2;
- `DISCORD_CLIENT_ID = "1581710184504361142"` (the "VI:MP Resources" Discord application);
- `ADMINS = "discord:<a Discord user id>,discord:<another>"`: who reviews uploads (Discord: Settings → Advanced →
  Developer Mode, then right-click yourself → Copy User ID).

**4. The tables, then publish**

```powershell
npx wrangler d1 execute vimp-resources --remote --file schema.sql
```
```powershell
npx wrangler deploy
```

It must end with `vimp-resources` deployed on `resources.vimp.app (custom domain)`. Use these commands rather than
creating a Worker in the dashboard: they name it, bind the database, the storage and the site's files, and add the
domain. Cloudflare can take a couple of minutes to make the domain.

**5. Secrets.** Paste each one into the terminal when wrangler asks: never in a file, a commit or a chat.

```powershell
npx wrangler secret put DISCORD_CLIENT_SECRET
```
```powershell
node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"
```
```powershell
npx wrangler secret put PUBLISH_TOKEN
```

The Discord secret comes from the Discord application (OAuth2 → Reset Secret), whose redirect must be
`https://resources.vimp.app/auth/discord/callback`. The second command makes the publish token, the third puts it
in Cloudflare: keep a copy in a password manager, it is needed again for each official release.

**6. VI:MP's own resources** (the speedometer, oxmysql, mysql-async, chat, playerlist, playernames, playerblips, voice and pvp; from a
VI-MP checkout beside this repo with its `server-data` submodule: `git submodule update --init`):

```powershell
$env:PUBLISH_TOKEN = "<the publish token>"; node tools/publish-official.mjs
```

**7. Check:** https://resources.vimp.app shows them, and https://resources.vimp.app/api/catalog lists them.

Later changes to the site: `git pull`, then `npx wrangler deploy` again (and `schema.sql` again if it changed).

## The header and footer

The top of every page is vimp.app's own header (logo, the menu Play / Host / Develop / Community, the language) and
the bottom its footer, so moving between the two sites changes nothing; the hub's own pages (Browse, Publish, My
resources, Admin, sign in) are in the bar under it. `public/site.css` and `public/site.js` are copies of vimp.app's,
and the header and footer HTML in `public/index.html` comes from VI-MP/web
(`python3 tools/site-chrome.py --print resources --base https://vimp.app`): change them there first, then copy them
here. Their texts are the `nav.*` and `footer` keys of `public/locales/*.json`.
