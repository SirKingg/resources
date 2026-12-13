# Performance Meter

How fast is your car, really? Stop, then launch: the meter times **0-100 km/h**, **0-200 km/h** and the
**quarter mile** with its trap speed, and keeps your best of the session beside your last run. It also shows the top
speed and the distance you drove. Only you see it, on any server that allows personal pages.

![The performance meter after a run: 0-100 km/h in 3.55 s, 0-200 in 9.71 s, the quarter mile in 11.15 s at 215 km/h](https://raw.githubusercontent.com/VI-MP/resources/main/official/previews/vimp-performance.png)

## How a run works

1. Drive any vehicle and come to a full stop. The meter says **Ready: launch!**
2. Go. The clock starts the moment the car moves.
3. Each time is written as you reach it. A new best flashes.
4. The run ends when everything is timed, when you lift off (well under the run's top speed), or after a minute.
   Stop again for another.

Leaving the vehicle, dying or opening the pause menu cancels a run. The panel hides a few seconds after you get out.

Times come from VI:MP's feed, ten samples a second, with the moments in between worked out from the samples: they
are good to a few hundredths of a second, which is plenty to compare cars and launches.

## Install

In the VI:MP launcher: **Resources**, find **Performance Meter**, then **Install**. It shows the next time you join a
server.

## Settings

`config.json`, in the `vimp-performance` folder the launcher installed (beside your `config.ini`, under `personal`):

| Setting | Default | What it does |
|---|---|---|
| `units` | `"kmh"` | `"mph"` times 0-60 and 0-120 mph, and shows miles. |
| `position` | `"middle-left"` | `"middle-right"` or `"bottom-center"`. |
| `offsetX`, `offsetY` | `24`, `0` | Pixels from that place, at 1080p. |
| `scale` | `1` | Size. It already grows and shrinks with your window. |
| `hideAfterSeconds` | `6` | How long it stays after you leave the vehicle. |

An update from the launcher puts the default `config.json` back: the old folder is kept in `hub-backups`.

## What it reads

Only VI:MP's personal-page feed: your speed and whether you are in a vehicle, alive, and not paused. Nothing about
other players, nothing from the internet, nothing sent anywhere. Bests are kept until the game closes.

It sits half way down the left edge, between VI:MP's notices (top left) and its chat (bottom left).

## Licence

MIT (`LICENSE.txt`). The Barlow Condensed font is under the SIL Open Font License 1.1 (`THIRD_PARTY.md`).
