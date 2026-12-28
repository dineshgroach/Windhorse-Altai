import { L, sm, clamp, path, yaw } from "./game.js";

// The simulation still resolves each strike exactly once at 120 Hz. Stretch
// the wall time of a handful of ticks after a clean contact, never the input
// or the attack window leading up to it.
export function impactFrame(race, reduced) {
  const age = race.time - race.impactAt;
  if (reduced || age < 0 || age >= 0.17 || race.me.s >= L) return 0;
  return sm(0, 0.023, age) * (1 - sm(0.04, 0.17, age));
}
// The camera and the clock share one cue. Never seek or rerun physics.
// Transform only wall time so steering, hit tests and the race clock agree.
export function shotFrame(race, reduced = false) {
  const c = race.cue;
  if (!c || reduced || race.done || race.me.fall || race.me.finish) return null;
  const age = race.time - c.at,
    left = c.end - race.time;
  if (age < 0 || left <= 0) return null;
  const entry = c.cast || c.kick ? 0.027 : 0.075;
  const exit = c.fast
    ? 0.068
    : c.kick || c.cast
      ? 0.158
      : c.down
        ? 0.233
        : c.rebound
          ? 0.165
          : 0.148;
  const back = sm(exit, 0.005, left);
  const strength = sm(0, entry + 0.036, age) * sm(0, exit + 0.114, left);
  return {
    c,
    age,
    left,
    strength,
    external: age >= entry && left > 0.005,
    back,
    shutter: Math.max(
      1 - sm(0, 0.05, Math.abs(age - entry)),
      0.68 * 4 * back * (1 - back),
    ),
    since: c.down ? Math.max(0, race.time - c.contact) : 0,
  };
}
export function raceSpeed(race, reduced) {
  if (reduced || race.done || race.me.s >= L) return 1;
  const frame = shotFrame(race, reduced);
  if (frame) {
    const { c, age, left, since } = frame;
    const fall = c.down ? race.riders[c.down].fall : null;
    const land = fall ? (fall.horseLand ?? fall.land) : 0;
    if (c.cast || c.kick) {
      // Keep the release legible and linger only for the impulse and touchdown.
      const glide = c.kick ? 0.63 : 0.59 + 0.31 * sm(0.16, 0.59, age);
      const crest = c.down ? sm(0, 0.16, since) : 0;
      let v = glide + (0.85 - glide) * crest;
      if (c.down)
        v -=
          (c.kick ? 0.26 : 0.21) *
            sm(0, 0.032, since) *
            sm(0.155, 0.032, since) +
          0.23 * sm(land - 0.11, land, since) * sm(land + 0.11, land, since);
      return (
        1 -
        (1 - v) * sm(-0.004, 0.036, age) * sm(0, c.fast ? 0.079 : 0.158, left)
      );
    }
    const speed =
      0.284 +
      0.191 * sm(0.018, 0.29, since) -
      0.158 * sm(land - 0.19, land, since) +
      0.355 * sm(land + 0.047, land + 0.52, since);
    return (
      1 -
      (1 - speed) *
        sm(-0.004, 0.045, age) *
        sm(0, c.fast ? 0.079 : c.down ? 0.386 : 0.185, left)
    );
  }
  if (race.me.fall) {
    const age = race.time - race.me.fall.at;
    return 1 - 0.68 * sm(0, 0.031, age) * sm(0.96, 0.52, age);
  }
  const age = race.time - race.impactAt;
  return age < 0
    ? 1
    : 1 - 0.72 * sm(-0.004, 0.018, age) * (1 - sm(0.036, 0.16, age));
}
export function tickCost(race, reduced) {
  return 1 / (120 * raceSpeed(race, reduced));
}

// Convert the actual drawn positions to a bearing, including bends in the
// trail. Reserve a little space on the weapon side of the frame.
export function aimAngle(race, manual = 0, reduced = false) {
  const p = race.me,
    q = race.focus;
  if (p.s >= L) return 0;
  if (
    !q ||
    q.finish ||
    q.s >= L ||
    race.focusUntil <= race.time ||
    race.dist(p, q) > 4.65
  )
    return manual * 0.95;
  const dx = path(q.s) - path(p.s) + (q.x - p.x) * 0.73;
  const ahead = q.s - p.s + 0.169 + 0.27 * sm(0, 9, q.v);
  const bearing = Math.atan2(dx, ahead) + yaw(p.s + 4.6);
  const rel = Math.atan2(Math.sin(bearing), Math.cos(bearing));
  const side = Math.sign(q.x - p.x);
  // The chest leads the saddle in a gallop. Aim slightly forward of the seat.
  // If a rider drops directly behind, never whip around through the
  // opposite shoulder. The lane separation still identifies the side.
  const pan =
    Math.abs(rel) > 1.91 && side ? 1.91 * side : clamp(rel, -1.91, 1.91);
  const settle = sm(0, 0.135, race.focusUntil - race.time);
  // The left arm crosses the frame for a right-side guard. Offset the
  // framing enough to keep the attacker's face clear of the shield boss.
  const room =
    0.086 + (side > 0 && (p.guard || p.parry) ? 0.1 * sm(0.94, 1.4, pan) : 0);
  return (
    manual * 0.95 * (1 - settle) +
    settle *
      (pan * 0.955 - side * room * sm(0.2, 0.98, Math.abs(pan))) *
      (reduced ? 0.8 : 1)
  );
}

export function turnSpring() {
  let value = 0,
    velocity = 0;
  return (target, dt, active, reduced, reset = false) => {
    if (reset) velocity = value = 0;
    const rate = (active ? 25 : 15) * (reduced ? 0.79 : 1);
    const delta = value - target,
      b = velocity + rate * delta,
      damp = Math.exp(-rate * dt);
    value = target + (delta + b * dt) * damp;
    velocity = (velocity - rate * b * dt) * damp;
    return value;
  };
}

// The slowest impact ticks can span several display frames. Keep two poses
// and blend into a read-only view so rendering can never change combat logic.
export function playback(race) {
  const fields = [
    "x",
    "s",
    "v",
    "walk",
    "side",
    "h",
    "jump",
    "slash",
    "hit",
    "parry",
    "ricochet",
    "blocking",
    "turn",
    "wound",
    "attackFX",
    "reactionTime",
    "deflected",
    "wind",
    "draw",
    "cast",
    "kicking",
  ];
  const before = race.riders.map(() => ({}));
  const view = Object.create(race);
  view.riders = race.riders.map((q) => Object.create(q));
  const ref = (q) => (q ? view.riders[q.i] : null);
  view.me = ref(race.me);
  let previous = race.time;
  function capture() {
    previous = race.time;
    for (const q of race.riders) for (const k of fields) before[q.i][k] = q[k];
  }
  capture();
  function sample(f) {
    view.time = previous + (race.time - previous) * f;
    const shot = race.projectile;
    if (shot && !shot.rest) {
      const lag = Math.min(shot.age, race.time - view.time);
      view.projectile = {
        ...shot,
        x: shot.x - shot.vx * lag,
        y: shot.y - shot.vy * lag - 4.905 * lag * lag,
        z: shot.z - shot.vz * lag,
        age: shot.age - lag,
      };
    } else view.projectile = shot;
    view.focus = ref(race.focus);

    for (const q of race.riders) {
      const a = before[q.i],
        b = ref(q);
      for (const k of fields) {
        const delta = q[k] - a[k];
        // A new attack or a timer reset is a discrete event.
        b[k] = Math.abs(delta) > 0.3 ? q[k] : a[k] + delta * f;
      }
      b.who = ref(q.who);
      b.blockedRider = ref(q.blockedRider);
      if (q.fall) {
        const age = Math.max(0, view.time - q.fall.at);
        b.fall = {
          ...q.fall,
          age,
          distance: Math.max(0, q.fall.distance + b.s - q.s),
        };
      }
    }
    return view;
  }
  return { capture, sample };
}

// A sampled rider inherits equipment, identity and damage from the live
// rider. Continue the ride past the gate without moving the finish time.
export function runout(q, finishT) {
  if (!q.finish) return q;
  const t = clamp(finishT, 0, 1.75),
    speed = q.finishSpeed || 0;
  const travel = speed * t * (1 - t / 3.5);
  return Object.assign(Object.create(q), {
    s: L + travel,
    v: speed * (1 - t / 1.75),
    walk: q.walk + 0.52 * travel + 4.9 * t * (1 - t / 3.5),
    draw: Math.max(0, q.draw - 4 * t),
  });
}
