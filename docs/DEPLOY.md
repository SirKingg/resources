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

## 2. Discord sign-in

1. https://discord.com/developers/applications → **New Application** → "VI:MP Resources".
2. **OAuth2** → **Redirects**: add `https://resources.vimp.app/auth/discord/callback`.
3. Copy the **Client ID** into `wrangler.toml` (`DISCORD_CLIENT_ID`).
4. **Reset Secret**, and put it straight into Cloudflare (never in a file, a commit or a chat):

```sh
npx wrangler secret put DISCORD_CLIENT_SECRET
```

## 3. Admins and the publish token

- `ADMINS` in `wrangler.toml`: who reviews, as `discord:<Discord user id>`, comma separated (Discord: Settings →
  Advanced → Developer Mode, then right-click yourself → Copy User ID).
- The publish token lets VI:MP's CI publish the official resources. Make a long random one and keep it in Cloudflare
  and in the VI-MP repo's Actions secrets (`RESOURCES_PUBLISH_TOKEN`), nowhere else:

```sh
node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"
npx wrangler secret put PUBLISH_TOKEN
```

## 4. Publish

```sh
npx wrangler deploy
```

`routes` in `wrangler.toml` puts it on `resources.vimp.app` (Cloudflare makes the DNS record and the certificate).

## 5. The official resources

From a VI-MP checkout, each one as its own version:

```sh
node tools/pack.mjs ../VI-MP/testdata/example/resources/vimp-speedometer speedo.zip
curl -fsS -H "Authorization: Bearer $PUBLISH_TOKEN" -H "content-type: application/zip" \
  --data-binary @speedo.zip https://resources.vimp.app/api/versions
```

A resource needs a `vimp-resource.json` in its folder first (`docs/FORMAT.md`).

## On this PC

```sh
npm test                 # the package checks and the whole API, over SQLite
node tools/dev.mjs       # the site on http://localhost:8787, with the official resources of ../VI-MP
```

`tools/dev.mjs` signs in without Discord at `/auth/dev?as=<name>` (add `&admin=1` for an admin). That route exists
only there, never in the Worker.
