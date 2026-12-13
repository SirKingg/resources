// Performance: launch timing for whatever you drive. Stop, then go: it times 0-100 and 0-200 km/h (0-60 and 0-120 mph)
// and the quarter mile with its trap speed, and keeps your best of the session. It reads only VI:MP's personal-page
// feed ("vimp:state", ten times a second) and its own config.json; nothing is kept once the game closes.
(() => {
"use strict";

const config = { units: "kmh", position: "middle-left", offsetX: 24, offsetY: 0, scale: 1, hideAfterSeconds: 6 };
const QUARTER_MILE = 402.336;  // m
const KMH = 3.6, MPH = 2.236936;

let marks = [];        // what a run times: [{ key, label, speed (m/s) | distance (m) }]
const last = {};       // key -> { t, v? }
const best = {};
let run = null;        // { t0, dist, prev: { t, v }, done: Set, top }
let armed = false;     // stopped in a vehicle: the next launch is a run
let stoppedSince = 0;
let topSpeed = 0, trip = 0, lastSample = null, lastInCar = 0;

function setUnits() {
  const mph = config.units === "mph";
  const k = mph ? MPH : KMH;
  marks = mph
    ? [{ key: "a", label: "0-60 mph", speed: 60 / k }, { key: "b", label: "0-120 mph", speed: 120 / k }]
    : [{ key: "a", label: "0-100 km/h", speed: 100 / k }, { key: "b", label: "0-200 km/h", speed: 200 / k }];
  marks.push({ key: "q", label: "1/4 mile", distance: QUARTER_MILE });
  document.getElementById("topU").textContent = mph ? "mph" : "km/h";
  document.getElementById("tripU").textContent = mph ? "mi" : "km";
  drawRows();
}

const $ = (id) => document.getElementById(id);
const secs = (t) => (t == null ? "-" : t.toFixed(2));
const speedOut = (v) => Math.round(v * (config.units === "mph" ? MPH : KMH));

function drawRows(flashKey) {
  const rows = marks.map((m) => {
    const tr = document.createElement("tr");
    if (m.key === flashKey) tr.className = "flash";
    const cell = (r, cls) => {
      const td = document.createElement("td");
      if (cls) td.className = cls;
      td.textContent = r ? secs(r.t) : "-";
      if (r && r.v != null) {
        const sm = document.createElement("small");
        sm.textContent = `@${speedOut(r.v)}`;
        td.append(sm);
      }
      return td;
    };
    const name = document.createElement("td");
    name.textContent = m.label;
    tr.append(name, cell(last[m.key]), cell(best[m.key], "best"));
    return tr;
  });
  $("rows").replaceChildren(...rows);
}

function finish(key, t, v) {
  last[key] = { t, v };
  const isBest = !best[key] || t < best[key].t;
  if (isBest) best[key] = { t, v };
  drawRows(isBest ? key : undefined);
}

function state(text, cls) {
  const el = $("state");
  el.textContent = text;
  el.className = `state ${cls || ""}`;
}

/** One sample of the feed: s.speed (m/s), s.vehicle (null on foot), s.alive, s.paused. */
function sample(s) {
  const now = performance.now() / 1000;
  const v = Math.max(0, s.speed || 0);
  const inCar = !!(s.vehicle && s.vehicle.driver !== false) && s.alive !== false;
  const dt = lastSample ? Math.min(0.5, now - lastSample.t) : 0;
  if (inCar) {
    lastInCar = now;
    trip += lastSample ? ((v + lastSample.v) / 2) * dt : 0;
    topSpeed = Math.max(topSpeed, v);
  }

  if (!inCar || s.paused) {
    if (run) state("Run stopped", "");
    run = null;
    armed = false;
  } else if (run) {
    // Times between two samples are found by linear interpolation: the feed comes every 0.1 s.
    const p = run.prev;
    const step = ((v + p.v) / 2) * (now - p.t);
    for (const m of marks) {
      if (run.done.has(m.key)) continue;
      if (m.speed != null && v >= m.speed) {
        const f = v === p.v ? 1 : (m.speed - p.v) / (v - p.v);
        finish(m.key, p.t + f * (now - p.t) - run.t0);
        run.done.add(m.key);
      } else if (m.distance != null && run.dist + step >= m.distance) {
        const f = step > 0 ? (m.distance - run.dist) / step : 1;
        finish(m.key, p.t + f * (now - p.t) - run.t0, p.v + f * (v - p.v));
        run.done.add(m.key);
      }
    }
    run.dist += step;
    run.top = Math.max(run.top, v);
    run.prev = { t: now, v };
    $("clock").firstChild.textContent = (now - run.t0).toFixed(2);
    // A run ends when everything is timed, when you lift (well under its top speed), or after a minute.
    if (run.done.size === marks.length || v < run.top - 4 || now - run.t0 > 60) {
      state(run.done.size === marks.length ? "Done: stop again" : "Run ended", "");
      run = null;
    }
  } else if (v < 0.4) {
    if (!stoppedSince) stoppedSince = now;
    if (now - stoppedSince > 0.5 && !armed) { armed = true; state("Ready: launch!", "ready"); $("clock").firstChild.textContent = "0.00"; }
  } else {
    stoppedSince = 0;
    if (armed && v >= 0.4) {
      // The launch: when the speed crossed 0.4 m/s between the last two samples, then back by the time the car
      // took to reach 0.4 m/s at that acceleration (capped to 0.4 s), so the clock starts when the car moved.
      const p = lastSample && lastSample.v < 0.4 ? lastSample : { t: now - 0.1, v: 0 };
      const span = Math.max(0.01, now - p.t);
      const cross = p.t + ((0.4 - p.v) / Math.max(0.01, v - p.v)) * span;
      const accel = Math.max(1, (v - p.v) / span);
      const t0 = cross - 0.4 / accel;
      run = { t0, dist: (v / 2) * (now - t0), prev: { t: now, v }, done: new Set(), top: v };
      armed = false;
      state("Run", "run");
    }
  }
  lastSample = { t: now, v };

  $("top").textContent = String(speedOut(topSpeed));
  $("trip").textContent = (trip / (config.units === "mph" ? 1609.344 : 1000)).toFixed(1);
  $("panel").hidden = !(inCar || now - lastInCar < config.hideAfterSeconds) || s.paused;
}

function fit() {
  const k = innerHeight / 1080;
  const el = $("panel");
  el.className = `panel ${["middle-left", "middle-right", "bottom-center"].includes(config.position) ? config.position : "middle-left"}`;
  document.documentElement.style.setProperty("--scale", String(k * config.scale));
  document.documentElement.style.setProperty("--ox", `${config.offsetX * k}px`);
  document.documentElement.style.setProperty("--oy", `${config.offsetY * k}px`);
}

addEventListener("message", (e) => {
  const s = e.data;
  if (s && s.type === "vimp:state") sample(s);
});
addEventListener("resize", fit);
setUnits();
fit();
fetch("../config.json").then((r) => r.json()).then((c) => Object.assign(config, c)).catch(() => {}).finally(() => { setUnits(); fit(); });
})();
