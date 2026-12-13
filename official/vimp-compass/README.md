# Compass

A heading tape at the top of the screen: the cardinal points, the degrees, and where you look. The game's clock sits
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
| `follow` | `"camera"` | `camera`: the tape shows where you look; `character`: where your character or vehicle faces. Clients up to 0.3.0-beta.3 do not send the camera's heading, so there it always follows the character. |
| `heading` | `"auto"` | Which way the game's heading turns. `auto` learns it from how you move; `ccw` and `cw` fix it. |

An update from the launcher puts the default `config.json` back: the old folder is kept in `hub-backups`.

## What it reads

Only VI:MP's personal-page feed: your heading and the camera's, your position (to learn which way the heading turns), your speed,
the time and the weather. Nothing about other players, nothing from the internet, nothing sent anywhere.

It sits at the top centre, where VI:MP's own interface leaves room: the notices are top left and the player list
top right.

## Changes

- **1.0.1**: the tape follows the camera, and it moves again: clients up to 0.3.0-beta.3 send the heading in
  radians, which the tape read as degrees, so a whole turn moved it about 6 degrees.
- **1.0.0**: first version.

## Licence

MIT (`LICENSE.txt`). The Barlow Condensed font is under the SIL Open Font License 1.1 (`THIRD_PARTY.md`).
