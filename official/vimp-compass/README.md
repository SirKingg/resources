# Compass

A heading tape at the top of the screen: the cardinal points, the degrees, and where you face. The game's clock sits
on its left and the weather on its right, with its own icon. Only you see it, on any server that allows personal pages.

![The compass at the top of the screen, beside VI:MP's player list](https://raw.githubusercontent.com/VI-MP/resources/main/official/previews/vimp-compass.png)

## Install

In the VI:MP launcher: **Resources**, find **Compass**, then **Install**. It shows the next time you join a server.

## Settings

`config.json`, in the `vimp-compass` folder the launcher installed (beside your `config.ini`, under `personal`):

| Setting | Default | What it does |
|---|---|---|
| `scale` | `1` | Size. It already grows and shrinks with your window. |
| `offsetY` | `12` | Pixels from the top of the screen, at 1080p. |
| `showClock` | `true` | The game's clock on the left. |
| `clock24` | `true` | `false` for 2:05 PM instead of 14:05. |
| `showWeather` | `true` | The weather on the right. |
| `hideOnFoot` | `false` | `true` shows it only in a vehicle. |
| `heading` | `"auto"` | Which way the game's heading turns. `auto` learns it from how you move; `ccw` and `cw` fix it. |

An update from the launcher puts the default `config.json` back: the old folder is kept in `hub-backups`.

## What it reads

Only VI:MP's personal-page feed: your heading, your position (to learn which way the heading turns), your speed,
the time and the weather. Nothing about other players, nothing from the internet, nothing sent anywhere.

It sits at the top centre, where VI:MP's own interface leaves room: the notices are top left and the player list
top right.

## Licence

MIT (`LICENSE.txt`). The Barlow Condensed font is under the SIL Open Font License 1.1 (`THIRD_PARTY.md`).
