# A VI:MP resource package

What `resources.vimp.app` accepts and what the VI:MP launcher installs: one `.zip` with one resource in it.

## Kinds

| `kind` | Who sees it | What it may hold | Where it goes |
|---|---|---|---|
| `server` | everyone on the server | anything a VI:MP resource holds (`fxmanifest.lua`, Lua, pages, data) | the server's `resources` folder, plus `ensure <name>` |
| `page` | only the player who installed it | a page (HTML, CSS, JS) and its images, fonts, sounds and JSON. **No Lua.** | the player's `personal` folder |
| `theme` | only the player who installed it | `theme.json` and its images and fonts. **No code at all.** | the player's `personal` folder |

`page` and `theme` are the **personal** kinds. They change what one player sees and nothing else:

- No Lua, so no game function can be called: no mod menu, no spawning, no teleporting.
- A `page` gets, from the VI:MP client, only a fixed read-only feed of what the player already sees: their own speed,
  their vehicle's health, their own position and heading, the time, the weather and their voice state. It never
  gets other players' positions (that would be a wallhack), sends nothing to the server, never takes the keyboard,
  and loads nothing from the internet.
- A `theme` only changes the colours, fonts and pictures of VI:MP's own interface.
- A server can turn personal pages off for its players (`vimp_personal 0`); themes always stay.

### What a page gets

Ten times a second, a `message` event whose `data` is the client's feed (VI:MP 0.2.9-beta.6 and newer):

```js
addEventListener("message", (e) => {
  const s = e.data;
  if (s.type !== "vimp:state") return;
  // s.kmh, s.mph, s.speed (m/s), s.health, s.maxHealth, s.alive, s.position [x, y, z], s.heading,
  // s.vehicle (null on foot, else { driver, engine, body }: 0 to 1000), s.time { hour, minute },
  // s.weather (e.g. "am_sunny", or null), s.voice { on, talking, mode: "ptt" | "open", range }, s.paused
});
```

The page sits over the whole game window, transparent, and never gets the mouse or the keyboard. It may load only
its own files (`fetch("data.json")` works; anything on the internet is refused), and is hidden under the pause menu.

### `theme.json`

```json
{ "colors": { "flamingo": "#3366FF", "sunset": "#33CCFF" } }
```

The colours of VI:MP's own interface, `#RRGGBB`, any of: `night0` (darkest background), `night2` (panels),
`flamingo` (main accent), `sunset` (second accent), `aqua` (highlights), `sun` (gold, the badge), `sand` (text),
`mist`, `mist2` (quieter text, lines), `ok`, `warn`, `danger`. The rest stay VI:MP's. Fonts and pictures are for a
later version.

## Layout

The zip holds **one folder**, named as the resource, and everything is inside it:

```
vimp-speedometer/
  vimp-resource.json      required, every kind
  fxmanifest.lua          required for server; never in page or theme
  theme.json              required for theme
  client.lua
  html/index.html
  ...
```

The folder's name is the resource's id: 2 to 48 characters, lowercase letters, digits, `-` and `_`, starting with a
letter or a digit. It is the name servers `ensure`, and it is unique on the site: the first one to publish a name owns
it.

## `vimp-resource.json`

```json
{
  "name": "vimp-speedometer",
  "title": "Speedometer",
  "version": "1.0.3",
  "kind": "server",
  "summary": "A sports car speedometer: speed, revs, gear and health, bottom right.",
  "authors": ["VI:MP"],
  "license": "MIT",
  "minVimp": "0.2.9-beta.4",
  "dependencies": [],
  "convars": [
    { "name": "vimp_speedometer_units", "default": "kmh", "description": "kmh or mph" }
  ],
  "tags": ["hud", "vehicles"],
  "homepage": "https://github.com/VI-MP/VI-MP"
}
```

| Field | Required | Rule |
|---|---|---|
| `name` | yes | the folder's name |
| `title` | yes | 1 to 48 characters |
| `version` | yes | `MAJOR.MINOR.PATCH`, optionally `-pre.N` (e.g. `1.2.0`, `1.2.0-beta.1`); each version is published once and never changes |
| `kind` | yes | `server`, `page` or `theme` |
| `summary` | yes | 1 to 140 characters, one line |
| `authors` | yes | 1 to 8 names |
| `license` | yes | an SPDX id (`MIT`, `GPL-3.0-only`, ...) or `proprietary` |
| `minVimp` | no | the oldest VI:MP version it works with |
| `dependencies` | no | names of other resources it needs (server kind only); the launcher installs them first |
| `convars` | no | up to 32 `{ name, default, description }` the server owner may want to set |
| `tags` | no | up to 8, lowercase words |
| `homepage` | no | an `https://` address |
| `page` | page kind: yes | the page's HTML file inside the folder, e.g. `html/index.html` |
| `cover` | no | the main picture, a file inside the folder, e.g. `media/cover.webp`: shown on the resource's card and page, and in the launcher |
| `screenshots` | no | up to 8 more pictures, files inside the folder, in the order they are shown |

### Pictures

`cover` and `screenshots` are PNG, JPEG or WebP files inside the resource's folder (`media/` is the usual place). Each
must really be the picture its extension says (the site reads its first bytes), a cover at most 1 MB and a screenshot
at most 2 MB. Make them 16:9: 1280×720 for the cover and 1600×900 or 1920×1080 for screenshots work well. They are
kept with the version and shown once that version is approved, like the rest of it; a new picture needs a new version.

A `README.md` in the folder, if there is one, is shown on the resource's page as Markdown: headings, lists, code blocks, quotes, tables, links and images. HTML in it is shown as text, links go only to `http`, `https` and `mailto` addresses, and images load only over `https`. A first `#` heading that only repeats the resource's name or title is left out, because the page already shows it.

## What is refused

Every kind:

- more than one top folder, or files outside it;
- paths with `..`, a leading `/`, `\`, `:` or control characters, more than 200 characters or 12 levels;
- links (symlinks), encrypted entries, ZIP64;
- programs and libraries: `.exe .dll .asi .sys .bat .cmd .ps1 .vbs .scr .msi .com .jar .so .dylib`;
- more than 2000 files, a zip over 25 MB, more than 100 MB unpacked, or one file over 50 MB unpacked.

`page`: only `.html .htm .css .js .mjs .json .png .jpg .jpeg .webp .gif .svg .ttf .otf .woff .woff2 .ogg .mp3 .wav .txt .md`.
No `.lua` of any kind, `fxmanifest.lua` included: the page is named in `vimp-resource.json` (`page`).

`theme`: only `.json .png .jpg .jpeg .webp .svg .ttf .otf .woff .woff2 .txt .md`.

The site checks all of this when a version is uploaded, and the launcher checks it again before installing.

### JavaScript and C# in a `server` resource

VI:MP 0.3.3-beta.1 and newer run a resource's JavaScript and C# next to its Lua, as FiveM does
([RESOURCES.md](https://github.com/VI-MP/VI-MP/blob/develop/docs/RESOURCES.md#lua-javascript-and-c)). Here:

- **JavaScript is accepted** in a `server` resource (`server.js`, `client.js` named in `fxmanifest.lua`). It only runs
  where it is turned on: `set vimp_js 1` on the server, `js=1` in a player's game, with the release's runtimes zip.
  Elsewhere the resource's Lua runs and its JS is skipped, so say in your description that it needs `vimp_js`, and
  keep what the resource cannot do without in Lua.
- **Compiled C# (`.dll`, `.net.dll`) is refused**, as every library is: client C# is not sandboxed, and the hub does
  not hand out code that would run with the player's rights. Share a C# resource as source, or from your own site.
Then a person reviews every version of a community resource before it shows in the launcher.
