import { impact } from "./impact.js";
import { releaseRider } from "./ragdoll.js";
import { advanceGuard } from "./mount.js";
import { levels, levelName, planBot } from "./tactics.js";
import {
  launch,
  positionAt,
  targetPose,
  firstContact,
  meleeContact,
  castDuration,
  releaseTime,
  drawTime,
} from "./flight.js";
// Windhorse • mounted physics and race rules. Distances in metres, time in seconds.
export const L = 3600,
  endX = 6.45;
export const kickCost = 35,
  kickContact = 0.235,
  kickDuration = 0.63;
export const clamp = (x, a = 0, b = 1) => Math.max(a, Math.min(b, x)),
  lerp = (a, b, t) => a + (b - a) * t,
  sm = (a, b, x) => {
    const t = clamp((x - a) / (b - a));
    return t * t * (3 - 2 * t);
  };
const { sin, cos, abs, max, min, hypot, PI } = Math;
export function rng(seed) {
  return () =>
    (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296;
}
export const path = (s) =>
  20 * sin(s * 0.012) -
  9 * sin(s * 0.023) +
  10 * sin(s * 0.007) +
  sm(58, 132, s) *
    sm(L - 70, L - 165, s) *
    (0.25 + 0.75 * sm(930, 1192, s)) *
    (3.25 * sin(s * 0.072) + 1.24 * sin(s * 0.097));
export const yaw = (s) => -Math.atan((path(s + 1) - path(s - 1)) / 2);
export const FOREST_START = 1275;
export const snow = (s) => sm(2708, 2940, s);
export const storm = (s) => sm(1058, 1238, s) * sm(2190, 1852, s);
export const woods = (s) => sm(1005, 1178, s) * sm(2182, 1972, s);
export const meadow = (s) => sm(40, 105, s) * sm(1178, 938, s);
export const high = (s) => sm(2325, 2738, s);
// The approach lanes are shorter. Keep enough room for each ford's
// banks and preserve the range of widths, depths and water speeds.
export const crossings = [
  [1692, 1732],
  [1840, 1892],
  [2006, 2061],
];
export const brooks = [
  [153, 161],
  [664, 679],
];
export const streams = [...brooks, ...crossings].map(([a, b], i) => {
  const small = i < brooks.length,
    middle = (a + b) * 0.5;
  const depth = small ? 0.155 : 0.29;
  return {
    a,
    b,
    middle,
    small,
    depth,
    run: small ? 6 : 15,
    speed: [0.81, -1.15, 1.76, -2.18, 1.92][i],
    level: elevation(middle) - (small ? 0.37 : 0.83) + depth,
  };
});
export function nearbyStream(s, radius = 0) {
  if (s < streams[0].a - radius || s > streams[streams.length - 1].b + radius)
    return;
  return streams.find((w) => s >= w.a - radius && s <= w.b + radius);
}
// Both the water mesh and riverbed use this channel. Preserve a level riding lane.
export function bend(w, x, farBank = false) {
  return (
    sm(4.9, 20, abs(x)) *
    ((w.small ? 3.2 : 7.3) * sin(0.104 * x + 0.03 * w.a) +
      (farBank ? 1 : -1) * (1.3 * sin(0.31 * x + w.b) + 0.52 * cos(0.81 * x)))
  );
}
export function bankDistance(w, x, s) {
  return min(s - w.a - bend(w, x), w.b + bend(w, x, true) - s);
}
export function ford(s) {
  const w = nearbyStream(s, 15);
  if (!w) return 0;
  return sm(-w.run, 0, min(s - w.a, w.b - s));
}
export const wet = (s) => !!nearbyStream(s);

function elevation(s) {
  const plain =
    1.14 * sin(s * 0.019) - 0.68 * sin(s * 0.042) + 0.71 * sin(s * 0.012);
  const valleys =
    3.9 * sin(s * 0.018) + 2.7 * cos(s * 0.012) + 1.33 * sin(s * 0.034);
  const hills = lerp(plain, valleys, sm(383, 598, s)) * sm(1672, 1522, s);
  const climb =
    sm(2085, 2550, s) * 37 + sm(2482, 3105, s) * 86 + sm(3172, 3578, s) * 36;
  const crests =
    sm(2092, 2242, s) *
    sm(3578, 3488, s) *
    (3.3 * sin(s * 0.024) + 1.42 * cos(s * 0.045) + 4.2 * cos(s * 0.012));
  return hills + climb + crests;
}
function riverbed(w, d) {
  return w.level - w.depth * sm(0, w.small ? 1.6 : 4.2, d);
}
export function ground(s) {
  const w = nearbyStream(s, 15);
  if (!w) return elevation(s);
  const d = min(s - w.a, w.b - s);
  return lerp(elevation(s), riverbed(w, d), sm(-w.run, 0, d));
}
// Shallow secondary channels sit below the level of the three main fords.
// They only occupy the floodplain outside the riding corridor.
export const marshLevel = -0.56;
export const marsh = (s) => sm(1556, 1650, s) * sm(2130, 2055, s);
export function cutbank(x, s) {
  const u = s + (x > 0 ? 78 : 0),
    d = abs(x);
  const branch =
    14.6 + 5.4 * sin(u * 0.052) + 2.8 * cos(u * 0.113) + 0.71 * sin(u * 0.254);
  const outer = 26 + 10 * sin(u * 0.034 + 1.7) + 4.2 * cos(u * 0.096);
  const w = 3.77 + 1.54 * sin(u * 0.134) + 0.51 * cos(u * 0.304);
  const dist = min(
    abs(d - branch) - w,
    abs(d - outer) - 4 + 0.98 * cos(0.23 * u),
  );
  return sm(-1.77, 2, dist + 0.38 * cos(x * 0.97 + s * 0.49));
}
// Fixed value noise keeps the silhouettes continuous between 64 m tiles.
function relief(x, z) {
  const u = Math.floor(x),
    v = Math.floor(z);
  function h(i, j) {
    let bits = Math.imul(i, 0x76b74d9) ^ Math.imul(j, 0x1a8d25bd);
    bits = Math.imul(bits ^ (bits >>> 15), 0x45d9f3b);
    return (bits ^ (bits >>> 16)) / 2147483648;
  }
  const a = sm(0, 1, x - u),
    b = sm(0, 1, z - v);
  return lerp(
    lerp(h(u, v), h(u + 1, v), a),
    lerp(h(u, v + 1), h(u + 1, v + 1), a),
    b,
  );
}
export function Y(x, s) {
  const a = abs(x),
    field = sm(39, 114, s) * sm(1132, 998, s),
    ridge = sm(3165, 3300, s) * sm(3570, 3502, s);
  const valley = sm(404, 638, s) * sm(1155, 998, s);
  const steep = sm(2115, 2242, s) * sm(2752, 2588, s);
  let low = sm(6, 18, a),
    wide = sm(11, 79, a),
    side = sin(x * 0.055 + s * 0.008);
  const rolls =
    wide *
    (2.8 +
      3.6 * sin(s * 0.013 + x * 0.044) +
      1.44 * cos(s * 0.047 + x * 0.022) +
      2.1 * side);
  const bank =
    valley *
    sm(9, 51 + 22 * sin(s * 0.012 + x * 0.044), a) *
    (10 + 6.8 * sin(s * 0.029 + x * 0.053) + 3.7 * cos(x * 0.084 - s * 0.018));
  const rough =
    sm(6, 34, a) *
      (2 +
        min(23, a * 0.22) *
          (1 - sm(79, 153, a)) *
          (1 +
            0.52 * sin(s * 0.041 + x * 0.054) +
            0.23 * cos(x * 0.147 + s * 0.027))) *
      sm(80, 199, s) +
    sm(6, 12, a) * sm(105, 220, s) * (1.08 + 1.08 * sin(s * 0.083 + x * 0.156));
  let y = lerp(rough, rolls + bank, field);
  y += steep * sm(7, 18, a) * (5 + 4.5 * sin(s * 0.028 + x * 0.071));
  y = lerp(
    y,
    x < 0 ? -15 * sm(7, 41, a) + rolls * 0.81 : rolls * 0.56 + 4.2 * low,
    ridge,
  );
  y +=
    sm(5, 13, a) *
    (0.19 * sin(s * 0.51 + x * 0.7) + 0.14 * cos(s * 0.32 - x * 2.07)) *
    (1 - field * 0.72);
  y *= sm(L - 12, L - 72, s);
  // Break up the long, regular slopes with overlapping spurs and shallow gullies.
  const fold =
    sin(x * 0.093 + sin(s * 0.04) * 1.7 + s * 0.023) +
    0.52 * cos(x * 0.172 - s * 0.061) +
    0.23 * sin(x * 0.34 + s * 0.132);
  y += field * sm(9, 49, a) * (1.25 + 1.64 * valley) * fold;
  if (a > 8 && s > 386 && s < 1129)
    y +=
      field *
      valley *
      sm(8, 26, a) *
      (0.83 * relief(0.16 * x, 0.12 * s) + 0.21 * relief(0.47 * x, 0.35 * s));
  // Root hummocks and shallow drainage gullies persist through the
  // forest-to-gorge transition. Flood channels still cut the final surface.
  if (s > 1110 && s < 2602 && a > 5.1) {
    const weight =
      sm(1110, 1282, s) * sm(2602, 2408, s) * sm(5.1, 12, a) * sm(84, 36, a);
    const wash = s + x * 0.58 + 1.8 * relief(x * 0.137, s * 0.08);
    y +=
      weight *
      (1.37 * relief(0.14 * x, 0.103 * wash) +
        0.52 * relief(0.29 * x, 0.37 * wash) +
        0.19 * relief(0.63 * x, 0.75 * s));
  }
  if (s > 1556 && s < 2130 && a > 5) {
    const grassbar =
      0.07 * sin(1.43 * x + 0.71 * s) +
      0.052 * cos(0.91 * s - 0.86 * x) +
      0.11 * cos(0.43 * x + 0.16 * s);
    const shelf = marshLevel - 0.29 + 0.63 * cutbank(x, s) + grassbar;
    const flood = marsh(s) * sm(5.05, 8.4, a) * sm(54, 32, a);
    y = lerp(y, shelf, flood);
  }
  // Erosion gullies running down the pass and blown snow on the lee side.
  // The central track and the flat summit gate keep their original grade.
  if (s > 2122 && a > 4.9) {
    const alpine = sm(2122, 2528, s) * sm(3596, 3556, s);
    const drift = relief(x * 0.04, s * 0.051);
    const run = s + x * 0.36 + drift * 3;
    const shelf = relief(x * 0.113, run * 0.108);
    const seam = relief(x * 0.29, run * 0.26);
    const reliefY =
      1.7 * drift +
      0.83 * shelf +
      0.29 * seam +
      0.113 * relief(x * 0.53, s * 0.69);
    const curtain = ridge * (x < 0 ? 0.14 : 0.73) + (1 - ridge);
    y +=
      alpine *
      curtain *
      sm(5.3, 22, a) *
      (1.05 + reliefY) *
      (1 + 1.67 * sm(18, 61, a)) *
      sm(103, 57, a);
    y += alpine * sm(5, 12, a) * (0.14 * seam + 0.15 * drift);
    y +=
      alpine *
      sm(4.91, 8.3, a) *
      (0.36 + 0.24 * sin(0.274 * s + x) + 0.09 * cos(2.71 * x - 0.21 * s));
    if (x < 0)
      y = lerp(
        y,
        -0.44 * (a - 7) + 2.3 * drift + 0.95 * shelf,
        sm(3338, 3442, s) * sm(3592, 3570, s) * sm(7, 32, a),
      );
    y -= sm(3225, 3360, s) * sm(41, 100, a) * 42;
  }
  if (a > 88) y -= sm(88, 182, a) * 28;
  const channel = nearbyStream(s, 26);
  const natural =
    elevation(s) + y + 0.016 * sin(s * 0.94 + x * 1.66) * sm(9, 4, a);
  if (!channel) return natural;
  const d = bankDistance(channel, x, s);
  const bankY =
    riverbed(channel, d) +
    sm(5, 9, a) * sm(0, 2, d) * (0.054 * sin(x * 0.96 + s * 1.36) - 0.055);
  return lerp(natural, bankY, sm(-channel.run, 0, d));
}
export const stages = [
  "The encampment",
  "Open steppe",
  "Emerald valley",
  "Rainy forest",
  "Three fords",
  "Ochre gorge",
  "High pass",
  "Snow pines",
  "Summit ridge",
];
export const ends = [94, 548, 1125, 1642, 2108, 2505, 2865, 3248, L];
export const starts = [0, 126, 615, FOREST_START, 1655, 2205, 2538, 2958, 3290];
export const biome = (s) => {
  let k = ends.findIndex((a) => s < a);
  return k < 0 ? ends.length - 1 : k;
};
export const barriers = [
  [99, 0, 2.2],
  [191, -3.7, 2.1],
  [272, 2.6, 2.7],
  [385, -1.6, 2.5],
  [506, 3.9, 2.3],
  [592, -2.8, 3.4],
  [705, 1.6, 3.15],
  [774, -2.5, 2.9],
  [867, 1, 2.7],
  [972, -4, 2],
  [1072, 2.5, 3.4],
  [1172, -2, 3],
  [1226, 1, 3.6],
  [1314, 4.2, 2],
  [1358, -2.8, 3.4],
  [1429, 0, 2.9],
  [1526, 2.9, 3.3],
  [1604, -3, 3],
  [1770, 0.9, 2.9],
  [1929, -1.66, 2.7],
  [1980, 3, 2.36],
  [2092, -2.5, 3.4],
  [2174, 2, 2.98],
  [2261, -3, 3.15],
  [2350, 3.3, 2.2],
  [2440, -0.26, 3.6],
  [2528, -3.9, 2.15],
  [2584, 2.86, 2.7],
  [2674, -1, 3.5],
  [2754, 2, 3.1],
  [2840, -3, 2.8],
  [2920, 1.55, 2.6],
  [3007, -3.1, 3.1],
  [3092, 2.94, 3.37],
  [3187, -1.65, 2.9],
  [3269, 1.5, 2.6],
  [3358, -3.1, 3.3],
  [3441, 2.2, 3.5],
  [3518, 0, 2.9],
];
export const format = (t) => {
  let n = Math.round(t * 100);
  return (
    Math.floor(n / 6000) + ":" + ((n % 6000) / 100).toFixed(2).padStart(5, "0")
  );
};
export const ordinal = (n) => n + (["", "st", "nd", "rd"][n] || "th");
export const colors = [
  0xe2af50, 0xc0381b, 0x187876, 0x334999, 0xcc8a20, 0x913966,
];
export const cutDuration = 0.65;
export const contactTime = 0.225;
// Keep the cutting edge in the moving saddle frame during the short
// follow-through, after the opponent can have staggered or fallen.
function bindBlade(r, point) {
  const offset = point.clone();
  offset.x -= path(r.s) + 0.73 * r.x;
  offset.y -= ground(r.s) + r.h;
  offset.z += r.s;
  r.edgePoint = offset;
}
export function bladeContact(r) {
  const offset = r.edgePoint;
  if (
    !offset ||
    !r.slash ||
    r.fall ||
    cutDuration - r.slash >= contactTime + 0.129
  )
    return null;
  const point = offset.clone();
  point.x += path(r.s) + 0.73 * r.x;
  point.y += ground(r.s) + r.h;
  point.z -= r.s;
  return point;
}
// The leg solver and the effects share one stride clock, in radians.
const strideLength = 2 * PI;
export function hoofPhase(walk, rear, side) {
  const cycle =
    walk / strideLength - (rear ? 0.032 : 0.436) - (side > 0 ? 0.142 : 0);
  return cycle - Math.floor(cycle);
}
// Limit stance duration to the distance a planted hoof can travel
// under the body. At a gallop that distance is twice the extension.
export const stance = (v) =>
  min(
    lerp(0.32, 0.167, sm(2, 17, v)),
    (1.286 * (v * 0.52 + 4.9)) / (strideLength * max(0.01, v)),
  );
export const extension = (v) =>
  clamp(
    ((v * strideLength) / (v * 0.52 + 4.9)) * stance(v) * 0.5,
    0.23,
    0.643,
  ) * sm(0, 8.2, v);
const hooves = [
  [true, -1],
  [true, 1],
  [false, -1],
  [false, 1],
];
function hoofbeats(r, dt, advance, events) {
  // Interpolate back to the instant of contact, even between rendered frames.
  for (const [rear, side] of hooves) {
    const elapsed = hoofPhase(r.walk, rear, side) * strideLength;
    if (elapsed >= advance) continue;
    const lag = (dt * elapsed) / advance;
    const center = r.s - r.v * lag;
    const angle = yaw(center) - r.side * 0.021;
    const dx = side * 0.178,
      dz = (rear ? 0.685 : -0.622) - extension(r.v);
    const x =
      path(center) +
      (r.x - r.side * lag) * 0.73 +
      dx * cos(angle) +
      dz * sin(angle);
    const s = center - dz * cos(angle) + dx * sin(angle);
    events.push({ type: "hoof", r, rear, side, angle, x, s });
  }
}
// Unseat in world space. Capture the launch slope once, then find where
// the pelvis actually meets the surface along its trajectory.
export const landingTime = (f) =>
  f.land ??
  0.075 +
    ((f.vertical || 0) +
      Math.sqrt((f.vertical || 0) ** 2 + 19.62 * (1.23 + f.height))) /
      9.81;
export function sliding(f) {
  const t = Math.min(f.age, landingTime(f));
  const drag = f.mountHit ? 0.29 : 0.205;
  const v = f.speed * (1 - drag * t);
  const stop = 0.48 + 0.16 * sm(6, 19, f.speed);
  const dt = clamp(f.age - t, 0, stop);
  // Continuous velocity at impact, rapid friction on the first shoulder roll.
  return (
    f.speed * t * (1 - 0.5 * drag * t) +
    v * dt * (1 - dt / stop + (dt * dt) / (3 * stop * stop))
  );
}
// The rider slides independently, retaining more speed than the horse.
// Integrate speed analytically so a slow-motion frame, the skid effects and
// the final resting place all agree, even after skipping the camera shot.
const skidTime = 0.63;
function skid(f) {
  const t = min(f.age, f.horseLand);
  const dt = clamp(f.age - t, 0, skidTime);
  const v = f.speed * (1 - 0.375 * t);
  const u = dt / skidTime;
  return {
    forward: f.speed * t * (1 - 0.1875 * t) + v * dt * (1 - u + (u * u) / 3),
    velocity: v * (1 - u) ** 2,
  };
}

// Centre of the barrel in world coordinates. The shoulders buckle first.
// Roll away from the rider, across the track, then settle along the terrain
// sampled under the shoulder, rump and flanks.
export function fallenMount(f) {
  if (!f?.mountHit) return null;
  const t = f.age;
  const u = clamp(t / f.horseLand);
  const after = max(0, t - f.horseLand);
  const { forward } = skid(f);
  const d = f.side;
  const lateral = -d * (0.57 * sm(0.18, 1, u) + 0.24 * sm(0, 0.5, after));
  const x =
    path(f.start) +
    0.73 * f.lane +
    lateral * cos(f.heading) -
    forward * sin(f.heading);
  const s = f.start + forward * cos(f.heading) + lateral * sin(f.heading);
  const heading =
    f.heading + d * (0.12 * sm(0.16, 1, u) + 0.15 * sm(0, 0.57, after));
  const dx = sin(heading),
    dz = cos(heading);
  const sample = (a, b) => Y(x + a - path(s + b), s + b);
  const grade = Math.atan2(
    sample(-dx * 0.61, dz * 0.61) - sample(dx * 0.61, -dz * 0.61),
    1.22,
  );
  const cross = Math.atan2(
    sample(dz * 0.44, dx * 0.44) - sample(-dz * 0.44, -dx * 0.44),
    0.88,
  );
  const bounce = sin(PI * clamp(after / 0.19));
  const dive = sm(0.09, 0.64, u) * sm(1, 0.65, u);
  const injury = f.ragdoll?.hit?.area;
  const diveAngle =
    injury === "hindleg"
      ? -0.086
      : injury === "foreleg"
        ? 0.342
        : injury === "muzzle"
          ? 0.3
          : 0.245;
  const pitch = grade - diveAngle * dive + 0.048 * bounce;
  const bank =
    cross +
    d *
      (1.455 * sm(0.18, 1, u) + 0.075 * bounce + 0.028 * sm(0.19, 0.42, after));
  const air =
    1.17 + f.height + f.vertical * t * (1 - u) - (0.79 + f.height) * u * u;
  const settle =
    -0.017 * sin(PI * clamp(after / 0.068)) +
    0.044 * sin(PI * clamp((after - 0.068) / 0.19)) * Math.exp(-after * 2.6);
  const floor = sample(0, 0);
  const y = floor + max(0.38, air) + settle;
  return {
    x,
    s,
    y,
    pitch,
    bank,
    heading,
    lift: y - floor,
    roll: bank - cross,
    dive,
  };
}
function dropPoint(f) {
  const t = f.age;
  const impulse = f.mountHit ? 1.39 : f.kicked ? 1.81 : f.thrown ? 1.62 : 1.35;
  const lateral =
    f.side *
    (impulse * sm(0.022, 0.625, t) +
      0.29 * sm(0.46, 0.975, t) +
      (f.kicked ? 0.2 * sm(0, 0.105, t) * sm(0.43, 0.11, t) : 0));
  const forward = sliding(f);
  const x =
    path(f.start) +
    0.73 * f.lane +
    lateral * cos(f.heading) -
    forward * sin(f.heading);
  const s = f.start + forward * cos(f.heading) + lateral * sin(f.heading);
  const floor = Y(x - path(s), s);
  const air = max(0, t - 0.075);
  const height =
    ground(f.start) +
    1.47 +
    f.height +
    (f.grade || 0) * forward +
    air * (f.vertical || 0) -
    4.905 * air * air;
  return { x, s, floor, height };
}
export function landingPose(f) {
  if (f.ragdoll) {
    const [hip] = f.ragdoll.sample(f.age);
    return { x: hip.x, y: hip.y, s: -hip.z, land: f.land };
  }
  const land = landingTime(f),
    after = max(0, f.age - land);
  const { x, s, floor, height } = dropPoint(f);
  // A small compression, hip rebound and softer second contact.
  const settle =
    -0.034 * sin(PI * clamp(after / 0.076)) +
    0.074 * sin(PI * clamp((after - 0.076) / 0.206)) * Math.exp(-after * 2.9) +
    0.016 * sin(PI * clamp((after - 0.282) / 0.138));
  const lift = f.age < land ? max(0, height - floor - 0.24) : 0;
  return { x, y: floor + 0.24 + lift + settle, s, land };
}
function riderCenter(q) {
  const lead = 0.12 + 0.16 * sm(0, 9, q.v);
  return {
    x: path(q.s) + q.x * 0.73 - sin(yaw(q.s)) * lead,
    y: ground(q.s) + q.h + 0.034 * cos(q.walk + 0.61),
    z: -q.s - cos(yaw(q.s)) * lead,
  };
}
export class Race {
  constructor(seed = 189, difficulty = "medium") {
    this.difficulty = levelName(difficulty);
    this.rand = rng(seed);
    this.time = 0;
    this.done = false;
    this.events = [];
    this.order = [];
    this.hits = 0;
    this.blocks = 0;
    this.cleared = 0;
    this.riders = ["You", "Altan", "Saran", "Temür", "Batu", "Erdene"].map(
      (name, i) => ({
        i,
        name,
        think: rng(seed * 31 + i * 1249),
        cover: 0,
        duelCD: 0,
        swingId: 0,
        prepTime: 0.92,
        x: [0, -2.3, 2.25, -4.68, 4.8, 0][i],
        s: [0, 3, 3, 5.9, 6, 8.3][i],
        v: 0,
        side: 0,
        hp: 100,
        wound: 0,
        bladeBlood: 0,
        fall: null,
        stam: 100,
        energy: false,
        stun: 0,
        guard: false,
        blocking: 0,
        braceVelocity: 0,
        turn: 0,
        jump: 0,
        h: 0,
        leapCD: 0,
        wind: 0,
        cd: i ? 2 + this.rand() * 3 : 0,
        slash: 0,
        who: null,
        sign: 1,
        boost: 0,
        attackFX: 0,
        reactionTime: 0,
        reaction: null,
        edgePoint: null,
        parry: 0,
        ricochet: 0,
        blockedRider: null,
        deflected: 0,
        impactSide: -1,
        reachForward: 0,
        committed: false,
        hit: 0,
        stains: [0, 0],
        woundSites: [null, null],
        lastWound: 0,
        aiming: false,
        spent: false,
        draw: 0,
        cast: 0,
        kick: null,
        kicking: 0,
        pending: null,
        aimX: 0,
        aimY: 0,
        finish: 0,
        steer: 0,
        line: 0,
        aim: 0,
        pace: [0, 16.28, 16.21, 16.07, 15.93, 15.98][i] + this.rand() * 0.23,
        walk: this.rand() * 6,
        roll: 0,
        exhausted: false,
      }),
    );
    this.me = this.riders[0];
    this.projectile = null;
    this.spearHit = null;
    this.pulse = 0;
    this.focus = null;
    this.focusUntil = 0;
    this.guardSince = -Infinity;
    this.impactAt = -Infinity;
    this.impactSide = 0;
    this.cue = null;
    this.lastFall = -Infinity;
  }
  get standings() {
    return [
      ...this.order,
      ...this.riders
        .filter((q) => !q.finish && !q.fall)
        .sort((a, b) => b.s - a.s),
    ];
  }
  get rank() {
    if (this.me.fall) return 0;
    return this.me.finish
      ? this.order.indexOf(this.me) + 1
      : 1 +
          this.riders
            .slice(1)
            .filter((r) => !r.fall && (r.finish || r.s > this.me.s)).length;
  }
  emit(type, r = this.me, other = null) {
    this.events.push({ type, r, other });
  }
  dist(r, q) {
    return hypot((r.s - q.s) * 0.83, r.x - q.x);
  }
  target(r, range = 3.55) {
    if (r.fall || r.finish) return null;
    let near = null;
    for (const q of this.riders) {
      if (
        q === r ||
        q.fall ||
        q.finish ||
        q.s >= L ||
        q.s < r.s - 1.9 ||
        q.h > 1.12
      )
        continue;
      let w = this.dist(q, r) + (q.s < r.s ? 0.32 : 0);
      if (w < range) {
        range = w;
        near = q;
      }
    }
    return near;
  }
  // Project into the rider's local frame so a bend cannot turn a rider
  // ahead of the horse into a valid sideways strike.
  beside(q, contact = false) {
    const p = this.me;
    if (!q || !q.i || q.fall || q.finish || q.s >= L || q.jump || q.h > 0.08)
      return null;
    const ds = q.s - p.s;
    if (abs(ds) > 1.35) return null;
    const heading = yaw(p.s) - 0.021 * p.side;
    const offset = path(q.s) - path(p.s) + 0.73 * (q.x - p.x);
    const x = offset * cos(heading) + ds * sin(heading);
    const z = offset * sin(heading) - ds * cos(heading);
    const range = hypot(x, z);
    if (
      abs(x) < 0.68 ||
      abs(z) > (contact ? 0.84 : 0.68) ||
      range > (contact ? 1.63 : 1.5)
    )
      return null;
    return { target: q.i, side: Math.sign(x), x, z, range };
  }
  kickTarget() {
    const p = this.me;
    if (
      this.done ||
      p.fall ||
      p.finish ||
      p.s >= L ||
      p.stam < kickCost ||
      p.jump ||
      p.stun ||
      p.cast ||
      p.draw ||
      p.aiming ||
      p.slash ||
      p.guard ||
      p.kick ||
      p.cd ||
      this.cue ||
      (this.projectile && !this.projectile.rest)
    )
      return null;
    let best = null;
    for (const rider of this.riders) {
      const candidate = this.beside(rider);
      if (candidate && (!best || candidate.range < best.range))
        best = candidate;
    }
    return best;
  }
  startKick() {
    const p = this.me,
      strike = this.kickTarget();
    if (!strike) return;
    this.face(null, 0);
    p.stam -= kickCost;
    p.kick = strike;
    p.kicking = kickDuration;
    p.cd = 1.45;
    this.cue = {
      kick: true,
      at: this.time,
      side: strike.side,
      target: strike.target,
      end: this.time + kickDuration,
    };
    this.emit("kick", p, this.riders[strike.target]);
  }
  advanceKick(dt) {
    const p = this.me,
      strike = p.kick;
    if (!strike) return;
    p.kicking = max(0, p.kicking - dt);
    if (!p.kicking || p.fall || p.stun || p.finish) {
      p.kick = null;
      p.kicking = 0;
      return;
    }
    if (strike.resolved) return;
    const q = this.riders[strike.target],
      now = this.beside(q, true);
    if (now?.side === strike.side) Object.assign(strike, now);
    if (kickDuration - p.kicking < kickContact) return;
    strike.resolved = true;
    // Contact is checked again at extension. No switching to another rival.
    strike.connected = now?.side === strike.side;
    if (strike.connected)
      this.damage(
        p,
        q,
        q.hp,
        true,
        strike.side,
        false,
        meleeContact(p, q, strike.side, true),
      );
    else this.emit("kickMiss");
  }
  leap(r) {
    if (!r.fall && !r.leapCD && r.v > 2 && r.s < L - 4 && !r.stun) {
      r.jump = 0.94;
      r.leapCD = 1.32;
      this.emit("leap", r);
    }
  }
  face(q, seconds) {
    this.focus = q;
    this.focusUntil = q ? this.time + seconds : 0;
  }
  highlight(q) {
    // Keep rapid exchanges playable and never trigger a shot on a miss.
    if (this.time - this.impactAt < 1.7 || this.me.s >= L - 5) return;
    this.impactAt = this.time;
    this.impactSide = Math.sign(q.x - this.me.x);
  }
  swing(r, q) {
    if (r.fall || q?.fall) return;
    if (r === this.me) this.face(q, 0.49);
    if (!r.wind && r.who !== q) r.swingId++;
    r.slash = cutDuration;
    r.edgePoint = null;
    r.who = q;
    r.committed = true;
    r.wind = 0;
    r.sign = q ? Math.sign(q.x - r.x) || 1 : -1;
    // A rider ahead calls for a longer, forward cut than a shoulder-to-shoulder pass.
    r.reachForward = q
      ? sm(0.5, 2.8, q.s - r.s) * sm(3, 0.2, abs(q.x - r.x))
      : 0;
    // Space out rival duels so a pack can still contest the finish.
    r.cd = r.i ? levels[this.difficulty].reset + r.think() * 2.6 : 0.82;
    if (r.i && q?.i) r.duelCD = r.cd + 20;
  }
  // Use the same timing for the direction hint, shield and actual strike.
  incoming(range = 6.2) {
    if (this.me.fall) return null;
    let threat = null,
      soonest = Infinity;
    for (const q of this.riders) {
      if (
        q.who !== this.me ||
        q.fall ||
        q.stun ||
        q.finish ||
        (!q.committed && !q.wind) ||
        this.dist(q, this.me) >= range
      )
        continue;
      const remaining =
        contactTime + (q.committed ? q.slash - cutDuration : q.wind);
      if (remaining < soonest) {
        threat = q;
        soonest = remaining;
      }
    }
    return threat;
  }
  canContact(r, q) {
    return (
      !!q &&
      !q.fall &&
      !r.fall &&
      !r.stun &&
      !r.finish &&
      r.s < L &&
      this.dist(q, r) <= 3.82 &&
      q.s >= r.s - 2 &&
      !q.finish &&
      abs(q.h - r.h) <= 1.23 &&
      q.s < L
    );
  }
  contact(r) {
    const q = r.who;
    r.committed = false;
    r.who = null;
    if (!this.canContact(r, q)) {
      r.edgePoint = null;
      return;
    }
    const hit = meleeContact(r, q, r.sign);
    bindBlade(r, hit.point);
    if (q.guard) {
      q.blockedRider = r;
      q.parry = 0.33;
      q.impactSide = -r.sign;
      r.deflected = 0.31;
      q.reaction = impact(r, q, hit, r.sign, yaw(q.s), false, false);
      q.reactionTime = 0.74;
      this.events.push({ type: "block", r: q, other: r, contact: hit });
      if (!q.i) {
        this.blocks++;
        this.face(r, 0.31);
        if (this.time - this.guardSince <= 0.42) this.highlight(r);
      }
      if (q.i && !r.i && q.think() < levels[this.difficulty].parry) {
        q.cd = min(q.cd, 0.21);
        q.aim = clamp(r.x - Math.sign(r.x - q.x || 1) * 1.88, -5.77, 5.77);
        q.line = 0.87;
      }
      q.boost = 0.63;
      q.stam = min(100, q.stam + 7);
      r.v *= 0.88;
      r.stun = 0.26;
      r.wind = 0;
      return;
    }
    if (q.hit > 0) return;
    const counter = q.committed || q.wind > 0;
    const close = this.dist(r, q) <= 2.72;
    const serious = !!(counter || r.boost || close || q.hp <= 6);
    const damage = min(q.hp, serious ? 12 : 6);
    this.damage(r, q, damage, serious, r.sign, false, hit);
  }
  damage(r, q, damage, serious, side, thrown, contact = null) {
    const kicked = contact?.surface === "kick";
    const heading = yaw(q.s) - q.side * 0.021;
    const impulse = impact(r, q, contact, side, heading, serious, thrown);
    const ragdoll = q.hp === damage ? releaseRider(q, impulse, heading) : null;
    q.reaction = impulse;
    q.reactionTime = 0.74;
    q.hp -= damage;
    if (!kicked && contact?.surface !== "horse") {
      if (!thrown && damage > 0)
        r.bladeBlood = min(1, r.bladeBlood + (serious ? 0.49 : 0.34));
      q.lastWound = damage;
      const index = side > 0 ? 0 : 1;
      // A second hit expands the marked patch about its weighted centre.
      const point = impulse.point;
      const site = [
        clamp(abs(point.x) + 0.53 * point.z, 0.048, 0.26),
        clamp(point.y + 0.23 * point.z, 0.046, 0.533),
      ];
      const old = q.woundSites[index] ?? site;
      q.stains[index] += damage;
      q.woundSites[index] = site.map((n, i) =>
        lerp(old[i], n, damage / q.stains[index]),
      );
      q.wound = 0.78;
    }
    q.aiming = false;
    q.pending = null;
    if (q.kick) {
      q.kick = null;
      q.kicking = 0;
    }
    const speed = q.v,
      wind = q.wind;
    if (!thrown && !kicked) r.attackFX = 0.21;
    q.impactSide = -side;
    q.v *= q.i ? 0.58 : 0.69;
    q.stun = 0.45;
    q.hit = 1.05;
    q.wind = 0;
    q.side += side * 2.7;
    if (!r.i) {
      this.hits++;
      if (!thrown && !kicked) this.face(q, 0.36);
      if (!thrown && !kicked && (this.dist(q, r) < 3.25 || serious))
        this.highlight(q);
      if (!kicked) r.stam = min(100, r.stam + 5);
    }
    this.events.push({
      type: "hit",
      contact,
      r: q,
      other: r,
      damage,
      serious,
      thrown,
      speed,
    });
    if (!q.hp) {
      q.fall = {
        at: this.time,
        age: 0,
        kicked,
        ragdoll,
        mountHit: contact?.surface === "horse",
        side: side,
        speed,
        height: q.h,
        start: q.s,
        lane: q.x,
        heading,
        thrown,
        vertical: q.jump
          ? ((-1.47 * PI) / 0.94) * cos((PI * q.jump) / 0.94)
          : 0,
        wind,
        pose: q.slash,
        fromGuard: q.guard,
        distance: 0,
      };
      q.fall.land = ragdoll.land;
      if (q.fall.mountHit) {
        const lag =
          impulse.area === "foreleg"
            ? 0.131
            : impulse.area === "hindleg"
              ? 0.091
              : 0.064;
        q.fall.horseLand = max(0.16, ragdoll.land - lag);
      }
      q.guard = q.committed = q.energy = false;
      q.who = q.blockedRider = null;
      q.wind = q.slash = q.steer = q.boost = q.parry = q.stun = q.cast = 0;
      q.v = speed;
      q.side -= side * 2.7;
      for (const other of this.riders) {
        if (other.who === q) {
          other.who = null;
          other.wind = 0;
          other.committed = false;
        }
        if (other.blockedRider === q) other.blockedRider = null;
      }
      if (this.focus === q || !q.i) this.face(null, 0);
      const audience =
        !this.me.fall &&
        !this.me.aiming &&
        !this.cue &&
        q.s - this.me.s > -1.8 &&
        this.dist(q, this.me) < 8.5 &&
        this.time - this.lastFall > 2.2;
      if (!q.i || !r.i || audience) {
        this.impactAt = this.time;
        this.impactSide = q.i ? side : -side;
        if (!q.i) this.cue = null;
        else if (
          !this.me.fall &&
          !(thrown && this.skipFlight) &&
          (kicked ? this.cue?.kick && !this.cue.fast : !this.cue || thrown)
        ) {
          const start =
            kicked || (thrown && this.cue?.launch)
              ? this.cue
              : { at: this.time, side, cast: thrown };
          this.cue = {
            ...start,
            down: q.i,
            contact: this.time,
            side,
            end:
              this.time +
              (q.fall.horseLand ?? landingTime(q.fall)) +
              (kicked ? 0.21 : thrown ? 0.29 : 0.69),
          };
          this.lastFall = this.time;
        }
      }
      this.emit("fall", q, r);
    }
  }
  spearControls(dt, k) {
    const p = this.me;
    if (p.fall || p.finish || p.kick) return;
    if (k.aim && !p.spent && !p.stun && !p.slash && !p.guard && !p.cast) {
      p.aiming = !p.aiming;
      p.pending = null;
      if (p.aiming) {
        this.face(null, 0);
        this.cue = null;
      }
    }
    if ((k.block && !p.cast) || p.stun) {
      p.aiming = false;
      p.pending = null;
    }
    if (p.aiming && !p.pending) {
      p.aimX = clamp(k.aimX ?? 0, -1, 1);
      p.aimY = clamp(k.aimY ?? 0, -1, 1);
      if (
        k.fire &&
        Number.isFinite(Math.hypot(k.fire.x, k.fire.y, k.fire.z)) &&
        Math.hypot(k.fire.x, k.fire.y, k.fire.z) > 1e-6
      )
        p.pending = { ...k.fire };
    }
    p.draw = clamp(
      p.draw +
        (dt / drawTime) * (p.aiming || p.cast > castDuration - 0.39 ? 1 : -1),
    );
    if (p.draw === 1 && p.pending && !p.cast) {
      p.cast = castDuration;
      p.aiming = false;
      this.skipFlight = false;
      this.cue = {
        cast: true,
        at: this.time - dt,
        side: Math.sign(p.aimX) || 1,
        end: this.time + releaseTime + 0.94,
      };
      this.emit("cast", p);
    }
    if (!p.cast) return;
    p.cast = max(0, p.cast - dt);
    if (!p.spent && p.cast <= castDuration - releaseTime) {
      if (p.pending) {
        const s = p.s,
          v = p.v;
        const carry = {
          x: -Math.tan(yaw(s)) * v + 0.73 * p.side,
          y: (ground(s + 0.5) - ground(s - 0.5)) * v,
          z: -v,
        };
        this.projectile = launch(
          {
            x: path(s) + p.x * 0.73,
            y: ground(s) + p.h + 2.507,
            z: -s + 0.169,
          },
          p.pending,
          carry,
        );
        p.spent = !!this.projectile;
        const side = Math.sign(p.aimX) || 1;
        if (!this.skipFlight)
          this.cue = {
            cast: true,
            at: this.cue?.at ?? this.time - dt,
            released: this.time - dt,
            launch: { ...this.projectile },
            side,
            end: this.time + 0.94,
          };
        this.emit("throw", p);
        p.cd = max(p.cd, 0.55);
      }
      p.pending = null;
    }
  }
  flight(dt) {
    const a = this.projectile;
    if (!a) return;
    if (a.rest) {
      a.rest -= dt;
      if (a.rest <= 0) this.projectile = null;
      return;
    }
    const b = positionAt(a, dt);
    let victim = null,
      surface = null,
      area = null,
      local = null,
      first = Infinity;
    for (const q of this.riders) {
      if (!q.i || q.finish || q.fall || q.s >= L) continue;
      const center = riderCenter(q);
      if (!q.beforeFlight || abs(b.z - center.z) > 3 || abs(b.x - center.x) > 3)
        continue;
      const hit = firstContact(a, b, q.beforeFlight, targetPose(q)),
        { t, part } = hit;
      // Keep a close pass in frame, then cut back once the tip is clear.
      if (
        this.cue?.launch &&
        !this.cue.down &&
        hypot(b.x - center.x, b.y - center.y - 1.9, b.z - center.z) < 1.54
      ) {
        this.cue.pass = this.time;
      }
      if (t < first) {
        first = t;
        victim = q;
        surface = part;
        area = hit.area;
        local = hit.local;
      }
    }
    const s = -b.z;
    const floor = max(Y(b.x - path(s), s), nearbyStream(s)?.level ?? -Infinity);
    const groundTime =
      b.y <= floor ? clamp((a.y - floor) / max(0.00001, a.y - b.y)) : Infinity;
    if (victim && first <= groundTime) {
      const side = this.cue?.side || Math.sign(victim.x - this.me.x) || 1;
      const point = {
        ...a,
        ...positionAt(a, first * dt),
        age: a.age + first * dt,
      };
      if (this.cue?.launch) this.cue.point = point;
      this.projectile = null;
      if (surface === "shield") {
        // A ricochet consumes the single throw, including in a packed field.
        victim.reaction = impact(
          this.me,
          victim,
          { surface, area, local, point },
          side,
          yaw(victim.s),
          false,
          true,
        );
        victim.reactionTime = 0.74;
        victim.ricochet = 0.33;
        victim.impactSide = -side;
        this.events.push({ type: "deflect", r: victim, other: this.me, point });
        if (this.cue?.launch) {
          this.cue.pass = 0;
          this.cue.rebound = {
            target: victim.i,
            side,
            heading: yaw(victim.s),
            speed: victim.v,
            at: this.time,
          };
          if (!this.cue.fast) this.cue.end = this.time + 0.39;
        }
        return;
      }
      this.spearHit = victim;
      this.damage(this.me, victim, victim.hp, true, side, true, {
        surface,
        area,
        local,
        point,
      });
      return;
    }
    Object.assign(a, b);
    a.age += dt;
    if (groundTime !== Infinity || a.age >= 2.55 || abs(b.x - path(s)) > 62) {
      if (this.cue?.launch && !this.cue.down)
        this.cue.end = min(this.cue.end, this.time + 0.16);
      this.emit("miss");
      if (groundTime === Infinity) this.projectile = null;
      else {
        a.rest = 1.2;
        a.y = floor - 0.055;
      }
    }
  }
  coast(r, dt) {
    // A loose mount can coast but cannot finish or trigger route events.
    const fall = r.fall;
    const lastAge = fall.age;
    fall.age = this.time - fall.at;
    r.reactionTime = max(0, r.reactionTime - dt);
    advanceGuard(r, dt);
    const land = landingTime(fall);
    if (lastAge < land && fall.age >= land) this.emit("groundHit", r);
    r.wound = max(0, r.wound - dt);
    r.ricochet = max(0, r.ricochet - dt);
    r.hit = max(0, r.hit - dt);
    r.side *= Math.exp(-7 * dt);
    if (fall.mountHit) {
      if (lastAge < fall.horseLand && fall.age >= fall.horseLand)
        this.emit("horseGround", r);
      const { forward, velocity } = skid(fall);
      r.v = velocity;
      fall.distance = forward;
      r.s = min(L, fall.start + forward * cos(fall.heading));
    } else {
      r.v = fall.speed * (1 - sm(0, 1.72, fall.age));
      const ds = min(L - r.s, r.v * dt);
      r.s += ds;
      fall.distance += ds;
    }
    r.walk += dt * (r.v * 0.52 + sm(0, 8, r.v) * 4.9);
    r.jump = max(0, r.jump - dt);
    r.h = 1.47 * sin((PI * r.jump) / 0.94);
    if (!r.i && fall.age >= max(1.48, land + 0.47)) this.done = true;
  }
  finish(r, time = this.time) {
    if (r.fall || r.finish) return;
    r.finish = time;
    r.finishSpeed = r.v;
    r.aiming = r.guard = r.committed = false;
    r.wind = r.slash = r.cast = 0;
    r.kick = null;
    r.kicking = 0;
    r.pending = null;
    this.order.push(r);
    this.emit("line", r);
    if (!r.i) {
      this.done = true;
      this.cue = null;
    }
  }
  bot(r, dt) {
    planBot(this, r, dt, barriers, L);
  }
  advanceShot(k) {
    const take = this.cue;
    if (!take) return;
    const p = this.me;
    const danger = this.incoming(4.2);
    const rail =
      !p.jump &&
      barriers.some(
        ([s, x, w]) =>
          s > p.s && s - p.s < 0.91 * p.v && abs(x - p.x) < w + 0.36,
      );
    if (
      k.skipShot ||
      p.stun ||
      p.s > L - 3 ||
      rail ||
      ((danger?.committed || (danger && danger.wind < 0.22)) &&
        (!take.kick || danger.i !== take.target))
    ) {
      if (take.cast) this.skipFlight = true;
      if (k.skipShot && this.time - take.at < 0.027) {
        this.cue = null;
        return;
      }
      take.fast = true;
      take.end = min(take.end, this.time + 0.07);
    }
    if (!take.down && take.pass && this.time - take.pass > 0.079)
      take.end = min(take.end, this.time + 0.201);
    if (this.time >= take.end || p.fall || p.finish) this.cue = null;
  }
  step(dt, k = {}) {
    if (this.done) return;
    this.time += dt;
    this.spearControls(dt, k);
    if (k.kick && !k.block && !k.jump && !k.attack) this.startKick();
    if (this.projectile && !this.projectile.rest)
      for (const q of this.riders)
        if (q.i && !q.finish && !q.fall) {
          const a = this.projectile;
          q.beforeFlight =
            abs(q.s + a.z) < 5 && abs(path(q.s) + q.x * 0.73 - a.x) < 5
              ? targetPose(q)
              : null;
        }
    let crossings;
    this.advanceShot(k);
    for (const r of this.riders) {
      if (r.fall) {
        this.coast(r, dt);
        continue;
      }
      if (r.finish) {
        if (r.i) {
          r.v = 9.6 * (1 - sm(0, 1.8, this.time - r.finish));
          r.walk += dt * r.v * 0.87;
        }
        continue;
      }
      const airborne = r.jump > 0;
      for (let key of [
        "cd",
        "duelCD",
        "stun",
        "jump",
        "leapCD",
        "slash",
        "boost",
        "hit",
        "wound",
        "attackFX",
        "reactionTime",
        "parry",
        "ricochet",
        "deflected",
      ])
        r[key] = max(0, r[key] - dt);
      if (!r.slash || cutDuration - r.slash > contactTime + 0.138)
        r.edgePoint = null;
      r.h = 1.47 * sin((PI * r.jump) / 0.94);
      if (!r.parry) r.blockedRider = null;
      if (airborne && !r.jump) this.emit("land", r);
      if (r.s >= L) {
        (crossings ??= []).push({ r, time: this.time - dt });
        continue;
      }
      if (r.i) this.bot(r, dt);
      else {
        r.steer = (k.right ? 1 : 0) - (k.left ? 1 : 0);
        if (!r.steer && abs(r.x) > 5.54) r.steer = -Math.sign(r.x) * 0.41;
        const raised = r.guard;
        r.guard = !!k.block && !r.stun && !r.slash && !r.cast && !r.kick;
        if (r.guard && !raised) {
          this.guardSince = this.time;
          this.face(this.target(r), 0.52);
        }
        if (r.stam > 32) r.exhausted = false;
        r.energy =
          k.sprint &&
          !r.kick &&
          r.stam > 0 &&
          !r.exhausted &&
          !r.guard &&
          !k.brake;
        if (k.jump && !r.kick) this.leap(r);
        if (
          k.attack &&
          !r.guard &&
          !r.cd &&
          !r.stun &&
          !r.aiming &&
          !r.cast &&
          !r.draw &&
          !k.fire
        )
          this.swing(r, this.target(r));
      }
      const watch = r.who || r.blockedRider;
      const looking = watch
        ? Math.sign(watch.x - r.x) * sm(4.2, 1.4, abs(watch.s - r.s))
        : 0;
      r.turn = lerp(r.turn, looking, 1 - Math.exp(-dt * 13));
      advanceGuard(r, dt);
      let dash = r.energy && r.stam > 0 && !r.guard;
      if (dash) {
        r.stam = max(0, r.stam - dt * 13.6);
        if (!r.stam) r.exhausted = true;
      } else if (!r.kick)
        r.stam = min(
          100,
          r.stam + dt * (r.guard ? 2 : !r.i && k.sprint ? 3.5 : 5.8),
        );
      let v = r.i
        ? r.pace +
          sin(this.time * 1.73 + r.i) * 0.46 +
          (dash ? 2.7 : 0) +
          clamp((this.me.s - r.s) * 0.148, -1.83, 2.78) *
            (0.12 + 0.88 * sm(L - 104, L - 240, r.s))
        : k.brake
          ? 4.5
          : dash
            ? 20.35
            : k.go
              ? 15.9
              : 11.5;
      if (r.guard) v *= 0.86;
      if (wet(r.s) && r.h < 0.05) v *= nearbyStream(r.s).small ? 0.92 : 0.765;
      if (abs(r.x) > 5.89) v *= 0.79;
      if (r.boost) v += 3;
      if (r.stun) v *= 0.63;
      r.v += clamp(v - r.v, -dt * 12, dt * (r.v < 8 ? 6.7 : 4.75));
      r.side +=
        (r.steer * (r.i ? 3.36 : 6.6) * sm(0, 5, r.v) - r.side) *
        min(1, dt * (snow(r.s) > 0.7 ? 5.1 : 8.4));
      r.x = clamp(r.x + r.side * dt, -endX, endX);
      let prev = r.s;
      const travel = r.v * dt;
      r.s = min(L, r.s + travel);
      const advance = dt * (r.v * 0.52 + sm(0, 8, r.v) * 4.9);
      r.walk += advance;
      if (!r.jump && r.v > 2 && abs(r.s - this.me.s) < 38 && r.s < L)
        hoofbeats(r, dt, advance, this.events);
      if (r.s >= L) {
        r.h = r.jump = r.wind = r.slash = 0;
        r.committed = false;
        r.guard = false;
        const fraction = clamp((L - prev) / max(0.000001, travel));
        (crossings ??= []).push({ r, time: this.time - dt * (1 - fraction) });
      }
      for (const [s, x, w] of barriers)
        if (prev < s && r.s >= s && abs(x - r.x) < w + 0.22) {
          if (r.h < 0.67) {
            r.v *= 0.47;
            r.stun = 0.46;
            this.emit("bump", r);
          } else {
            if (!r.i) this.cleared++;
            this.emit("clear", r);
          }
        }
      const inWater = wet(r.s) && r.h < 0.06;
      if (inWater && !r.inWater) this.emit("splash", r);
      r.inWater = inWater;
    }
    if (crossings) {
      for (const { r, time } of crossings.sort((a, b) => a.time - b.time)) {
        this.finish(r, max(time, 1e-9));
        if (this.done) break;
      }
    }
    if (this.done) return;
    this.flight(dt);
    this.advanceKick(dt);
    // An attacker about to connect outranks a nearer, passive rider. Never
    // look toward a distant wind-up on the other side of the pack.
    if (this.me.guard && this.me.s < L) {
      const threat = this.incoming(3.83);
      if (threat && this.canContact(threat, this.me)) this.face(threat, 0.27);
    }
    if (
      this.focusUntil <= this.time ||
      this.me.s >= L ||
      this.me.stun ||
      this.focus?.finish ||
      (this.focus && this.dist(this.me, this.focus) > 4.65)
    )
      this.face(null, 0);
    // Resolve once, after both riders have moved and can raise their guard.
    for (const r of this.riders) {
      if (!r.committed) continue;
      if (r.stun || r.finish) {
        r.committed = false;
        r.who = null;
        continue;
      }
      const elapsed = cutDuration - r.slash;
      if (elapsed >= 0.125 && elapsed - dt < 0.125)
        this.emit("swish", r, r.who);
      if (elapsed >= contactTime - 1e-7) this.contact(r);
      else if (elapsed >= 0.119 && this.canContact(r, r.who))
        bindBlade(r, meleeContact(r, r.who, r.sign).point);
    }
    // Horses shoulder past each other, preventing two racers from occupying the same space.
    for (let a of this.riders)
      for (let b of this.riders)
        if (
          a.i < b.i &&
          !a.fall &&
          !b.fall &&
          !a.finish &&
          !b.finish &&
          a.s < L &&
          b.s < L &&
          abs(a.s - b.s) < 2.45 &&
          abs(a.x - b.x) < 1.52
        ) {
          let n = (1.53 - abs(a.x - b.x)) * 0.51 * (a.x > b.x ? 1 : -1);
          a.x = clamp(a.x + n, -endX, endX);
          b.x = clamp(b.x - n, -endX, endX);
        }
  }
}
