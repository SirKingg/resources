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
test/             npm test
```
