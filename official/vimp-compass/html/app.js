// Compass: a heading tape at the top of the screen, with the game's clock on its left and the weather on its right.
// It reads only VI:MP's personal-page feed ("vimp:state", ten times a second) and its own config.json.
(() => {
"use strict";

const PX_PER_DEG = 3.2;  // how wide a degree is on the tape, at 1080p
const CARD = ["N", "NE", "E", "SE", "S", "SW", "W", "NW"];
const config = {
  scale: 1, offsetY: 12, showClock: true, showWeather: true, clock24: true,
  // "auto": learn from how you move which way the game's heading turns; "ccw": 90 is west (as in GTA V); "cw": 90 is east.
  heading: "auto", hideOnFoot: false,
  // "camera": where you look (needs a client that sends camHeading; before that it follows the character);
  // "character": where your character or vehicle faces.
  follow: "camera",
};

// ---- weather: a name and an icon for each of the game's ids ------------------------------------------------------
const NAMES = {
  am_highpressure: "High pressure", am_highpressure_cool: "High pressure", am_clear: "Clear", am_clear_cool: "Clear",
  am_sunny: "Sunny", am_scattered_clouds: "Scattered clouds", am_clouds: "Cloudy", am_mixed: "Mixed clouds",
  am_mixed_heavy: "Heavy clouds", am_overcast_light: "Light overcast", am_overcast_bright: "Overcast", am_overcast: "Overcast",
  am_haze: "Haze", am_haze_cool: "Haze", am_veryhaze: "Heavy haze", am_misty: "Misty", am_patchymist: "Patchy mist",
  am_fog: "Fog", am_veryfoggy: "Thick fog", am_seafog: "Sea fog", am_drizzle: "Drizzle", am_shower: "Showers",
  am_heavyshowera: "Heavy showers", am_heavyshowerb: "Heavy showers", am_rain: "Rain", am_heavyrain: "Heavy rain",
  am_convection: "Storm building", am_thunder: "Thunder", am_thunder_lightning: "Lightning", am_thunder_storm: "Thunderstorm",
  am_tropical_storm: "Tropical storm", am_hurricane: "Hurricane", sandstorm: "Sandstorm", highpressure: "High pressure",
  sunny: "Sunny", misty: "Misty", fog: "Fog", clouds: "Cloudy", overcastdark: "Dark overcast", drizzle: "Drizzle",
  rain: "Rain", thunder: "Thunder", thunderstorm: "Thunderstorm", hurricane: "Hurricane", shower: "Showers",
};
const SUN = '<circle cx="12" cy="12" r="4.2" fill="#ffd166"/><g stroke="#ffd166" stroke-width="2" stroke-linecap="round"><path d="M12 2.5v2.6M12 18.9v2.6M2.5 12h2.6M18.9 12h2.6M5.3 5.3l1.8 1.8M16.9 16.9l1.8 1.8M5.3 18.7l1.8-1.8M16.9 7.1l1.8-1.8"/></g>';
const CLOUD = (c = "#a99fc2") => `<path d="M7 18.5h10.2a4 4 0 0 0 .3-8 5.6 5.6 0 0 0-10.8 1.2A3.4 3.4 0 0 0 7 18.5z" fill="${c}"/>`;
const ICONS = {
  sun: SUN,
  part: '<g transform="translate(-3 -3) scale(.75)">' + SUN + "</g>" + CLOUD(),
  cloud: CLOUD(),
  fog: '<g stroke="#a99fc2" stroke-width="2" stroke-linecap="round"><path d="M4 8h16M2.5 12h19M4 16h16M6 20h12"/></g>',
  rain: CLOUD() + '<g stroke="#27d3c3" stroke-width="2" stroke-linecap="round" transform="translate(0 -3)"><path d="M8 21l-1 2.2M12 21l-1 2.2M16 21l-1 2.2"/></g>',
  thunder: CLOUD("#8d84a8") + '<path d="M12.5 14.5l-3 5h3l-1 4 4-6h-3l1.5-3z" fill="#ffd166" transform="translate(0 -3.5)"/>',
  storm: '<g fill="none" stroke="#ff4f8b" stroke-width="2.2" stroke-linecap="round"><path d="M12 12m-3 0a3 3 0 1 0 6 0a3 3 0 1 0-6 0"/><path d="M12 4a8 8 0 0 1 8 8M12 20a8 8 0 0 1-8-8"/></g>',
  sand: '<g stroke="#ff9a4d" stroke-width="2" stroke-linecap="round" fill="none"><path d="M3 9h11a3 3 0 1 0-3-3M3 13h15a3 3 0 1 1-3 3M3 17h7"/></g>',
};
function iconFor(id) {
  if (/hurricane|tropical/.test(id)) return ICONS.storm;
  if (/sandstorm/.test(id)) return ICONS.sand;
  if (/thunder|convection/.test(id)) return ICONS.thunder;
  if (/rain|shower|drizzle/.test(id)) return ICONS.rain;
  if (/fog|mist|haze/.test(id)) return ICONS.fog;
  if (/scattered|mixed/.test(id)) return ICONS.part;
  if (/cloud|overcast/.test(id)) return ICONS.cloud;
  return ICONS.sun;
}

// ---- the tape ----------------------------------------------------------------------------------------------------
const ticks = document.getElementById("ticks");
// Ticks from -360 to 720 degrees, so any heading has a full tape around it.
for (let d = -360; d <= 720; d += 5) {
  const x = d * PX_PER_DEG;
  const n = ((d % 360) + 360) % 360;
  if (n % 45 === 0) {
    const b = document.createElement("b");
    b.className = `card${n === 0 ? " n" : ""}`;
    b.textContent = CARD[n / 45];
    b.style.left = `${x}px`;
    ticks.append(b);
  } else if (n % 15 === 0) {
    const b = document.createElement("b");
    b.textContent = String(n);
    b.style.left = `${x}px`;
    ticks.append(b);
    const i = document.createElement("i");
    i.className = "mid";
    i.style.left = `${x}px`;
    ticks.append(i);
  } else {
    const i = document.createElement("i");
    i.style.left = `${x}px`;
    ticks.append(i);
  }
}

// ---- the feed's headings, in degrees -----------------------------------------------------------------------------
// Clients up to 0.3.0-beta.3 send `heading` in radians (the game's own unit) and no `camHeading`; later ones send
// both in degrees. Without this the tape barely moved (a whole turn is 6.28 "degrees").
const RAD = 180 / Math.PI;
const degreesFeed = (s) => typeof s.camHeading === "number";
const ownHeading = (s) => (degreesFeed(s) ? s.heading : s.heading * RAD);
const shownHeading = (s) => (config.follow !== "character" && degreesFeed(s) ? s.camHeading : ownHeading(s));

// ---- which way the game's heading turns ---------------------------------------------------------------------------
// The game's heading may grow counter-clockwise (GTA V: 90 is west) or clockwise. With "auto", the page compares
// both readings with the direction you actually move in, and keeps the one that agrees over many samples.
const trail = [];  // [t, x, y]
let vote = 8;      // > 0: counter-clockwise, < 0: clockwise; starts on GTA V's way
const angleGap = (a, b) => Math.abs(((a - b + 540) % 360) - 180);
function learn(s, now) {
  if (!s.position) return;
  trail.push([now, s.position[0], s.position[1]]);
  while (trail.length && now - trail[0][0] > 1500) trail.shift();
  const [t0, x0, y0] = trail[0];
  const dx = s.position[0] - x0;
  const dy = s.position[1] - y0;
  if (now - t0 < 700 || Math.hypot(dx, dy) < 3 || (s.speed || 0) < 3) return;
  const moving = (Math.atan2(dx, dy) * 180 / Math.PI + 360) % 360;  // clockwise from north (+y)
  const h = ((ownHeading(s) % 360) + 360) % 360;
  const ccw = (360 - h) % 360;
  const cw = h;
  const a = angleGap(moving, ccw);
  const b = angleGap(moving, cw);
  // Only clear cases count: going forward and roughly straight; reversing or sliding agrees with neither.
  if (a < 20 && b > 50) vote = Math.min(40, vote + 1);
  else if (b < 20 && a > 50) vote = Math.max(-40, vote - 1);
}
function bearing(heading) {
  const ccw = config.heading === "ccw" || (config.heading === "auto" && vote >= 0);
  return ((ccw ? 360 - heading : heading) % 360 + 360) % 360;
}

// ---- drawing ------------------------------------------------------------------------------------------------------
const $ = (id) => document.getElementById(id);
let lastWeather = "";
// The feed comes ten times a second; the tape eases toward the newest bearing every frame, the short way round.
let target = 0;
let shown = 0;
let lastFrame = 0;
function frame(t) {
  const dt = Math.min(0.1, (t - lastFrame) / 1000 || 0);
  lastFrame = t;
  const diff = ((target - shown + 540) % 360) - 180;
  shown = (shown + diff * Math.min(1, dt * 14) + 360) % 360;
  ticks.style.transform = `translateX(${(-shown * PX_PER_DEG).toFixed(1)}px)`;
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);

function draw(s) {
  const now = performance.now();
  if (typeof s.heading !== "number" || !isFinite(s.heading)) return;
  learn(s, now);
  target = bearing(shownHeading(s));
  // No frames for a while (a page in the background gets none): move the tape with the feed instead.
  if (now - lastFrame > 300) {
    shown = target;
    ticks.style.transform = `translateX(${(-shown * PX_PER_DEG).toFixed(1)}px)`;
  }
  const d = Math.round(target) % 360;
  $("deg").textContent = `${d}°`;
  $("dir").textContent = CARD[Math.round(d / 45) % 8];

  if (config.showClock && s.time) {
    const h = s.time.hour, m = String(s.time.minute).padStart(2, "0");
    if (config.clock24) { $("time").textContent = `${String(h).padStart(2, "0")}:${m}`; $("ampm").textContent = ""; }
    else { $("time").textContent = `${((h + 11) % 12) + 1}:${m}`; $("ampm").textContent = h < 12 ? "AM" : "PM"; }
    $("clock").hidden = false;
  } else $("clock").hidden = true;

  const w = config.showWeather ? s.weather || "" : "";
  if (w !== lastWeather) {
    lastWeather = w;
    $("wicon").innerHTML = w ? `<svg viewBox="0 0 24 24">${iconFor(w)}</svg>` : "";
    $("wname").textContent = w ? NAMES[w] || w.replace(/^am_/, "").replace(/_/g, " ") : "";
  }
  $("weather").hidden = !w;

  $("bar").hidden = !s.alive || (config.hideOnFoot && !s.vehicle);
}

function fit() {
  const k = (innerHeight / 1080) * config.scale;
  document.documentElement.style.setProperty("--scale", String(k));
  document.documentElement.style.setProperty("--oy", `${config.offsetY * (innerHeight / 1080)}px`);
}

addEventListener("message", (e) => {
  const s = e.data;
  if (s && s.type === "vimp:state") draw(s);
});
addEventListener("resize", fit);
fetch("../config.json").then((r) => r.json()).then((c) => Object.assign(config, c)).catch(() => {}).finally(fit);
fit();
})();
