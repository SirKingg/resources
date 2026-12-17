# The game link: players' Discord accounts on game servers

This site proves a player's Discord account to the VI:MP game servers they join. The whole design, and what it does
and does not protect, is in VI-MP/VI-MP's `docs/DISCORD.md`; this page is the site's part (`src/gamelink.js`).

| Step | Who | What |
|---|---|---|
| `GET /auth/game?port=&state=` | the player's browser, opened by the launcher | Signs in with Discord first if needed (and comes back), then asks "Link VI:MP to Discord" with a button |
| `POST /auth/game` | that button (the site's own form, `Origin` checked) | Makes a link token and sends the browser to `http://127.0.0.1:<port>/vimp-link?token=&state=&name=`: only the launcher on that PC gets it |
| `POST /api/game/pass` `{ token, server }` | the launcher, before the game starts | A pass for `server` (`host:port`), good for 24 hours. Kept: the pass's SHA-256, the server, the address the launcher asked from |
| `POST /api/game/redeem` `{ pass }` | the game server, when the player joins | `{ discord, name, server }`, only when the request comes from the server's address (below); else 403 |
| `POST /api/game/unlink` `{ token }` | the launcher | The link and its passes are gone |

**The address check.** A pass redeems only from the address it was made for: the request's address
(`CF-Connecting-IP`) must be the server's IP, or one its name has in DNS (looked up over DNS over HTTPS). When the
server's address is loopback, private, link-local or carrier-grade NAT, it must instead be the address the launcher
asked for the pass from (a server on the player's own network). So a server that learns a pass cannot use it at
another server.

Only accounts signed in with Discord can link. A banned account's passes stop working. A player keeps at most 10
linked PCs; a new one beyond that replaces the oldest.

The tables (`game_links`, `game_passes`) are in `schema.sql`, and the Worker also makes them the first time they are
needed, so a deploy needs no step by hand.
