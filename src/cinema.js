import { path, yaw, ground, Y, sm, lerp, clamp, fallenMount } from "./game.js";
import { landingPose, V } from "./models.js";

// A shared camera follows the two saddles, then the point of contact.
// Keep the take continuous, including very short, point-blank throws.
function pairShot(frame, race, aspect) {
  const { c, age } = frame,
    p = race.me;
  const heading = yaw(p.s),
    wide = Math.max(1, 1.49 / aspect);
  const forward = V(-Math.sin(heading), 0, -Math.cos(heading));
  const right = V(-forward.z, 0, forward.x);
  const seat = (r) => V(path(r.s) + 0.73 * r.x, ground(r.s) + 1.69 + r.h, -r.s);
  const focus = seat(p);
  if (c.kick) {
    const q = race.riders[c.target];
    const body = q.fall && landingPose(q.fall);
    const other = seat(q);
    const t = q.fall?.age ?? 0;
    const open = sm(0.02, 0.63, t);
    if (body) other.lerp(V(body.x, body.y + 0.27, -body.s), sm(0, 0.18, t));
    focus.lerp(other, 0.48 + 0.19 * open);
    const swing = sm(0, 0.84, age);
    const eye = focus
      .clone()
      .addScaledVector(forward, (3.48 + 0.88 * open) * wide)
      .addScaledVector(right, c.side * (-0.23 + 1.42 * swing) * wide);
    eye.y += 1.035 + 0.89 * open;
    return {
      eye,
      focus,
      fov: 44 + 6 * open,
      bank: 0.028 * c.side * (1 - 2 * swing),
    };
  }
  const push = sm(0, 0.19, age);
  focus.addScaledVector(forward, 0.47 + 0.32 * push);
  focus.y += 0.17;
  const eye = focus
    .clone()
    .addScaledVector(forward, -(3.34 - 0.44 * push) * wide)
    .addScaledVector(right, (2.62 + 0.11 * push) * wide);
  eye.y += 0.93 + 0.24 * push;
  return { eye, focus, bank: -0.022 * push, fov: 47 };
}

// Track the tip from the side of the throw, then transfer the same camera
// to the rider's ribs as the shaft glances off. Units are world metres.
export function followAction(frame, race, aspect) {
  const { c } = frame;
  if (c.kick || (c.cast && !c.launch && !c.down))
    return pairShot(frame, race, aspect);
  const age =
    c.released == null ? frame.age : Math.max(0, race.time - c.released);
  const side = c.side;
  const f = c.down ? race.riders[c.down].fall : null;
  const t = f?.age || 0,
    body = f ? landingPose(f) : null,
    horse = fallenMount(f),
    widen = horse ? sm(0.009, f.horseLand * 0.78, t) : 0,
    rise = horse ? sm(0.045, f.horseLand + 0.11, t) : 0;
  const focus = V(),
    eye = V(),
    heading = V();
  const bind = c.launch ? sm(0, 0.185, t) : 1;
  const point = c.point || race.projectile || c.launch;
  if (c.launch) {
    const a = c.launch;
    heading.set(a.vx, 0, a.vz).normalize();
    const lead = sm(0.03, 0.21, age);
    focus.set(point.x, point.y, point.z);
    // Preserve the forward drift through contact, without following the
    // dropped weapon into the ground.
    const travel = f ? f.speed * t : 0;
    focus.addScaledVector(heading, travel - 0.77 + 0.96 * lead);
    focus.y -= 0.085 * lead;
    if (c.rebound) {
      const dt = race.time - c.rebound.at;
      focus.addScaledVector(heading, c.rebound.speed * dt);
      focus.y -= 0.42 * sm(0.06, 0.34, dt);
    }
  }
  let down = 0,
    land = 0,
    thud = 0;
  if (f) {
    down = sm(0.12, body.land + 0.045, t);
    land = sm(body.land - 0.12, body.land + 0.35, t);
    const impulse = clamp((t - (f.horseLand ?? body.land)) / 0.206);
    const load = f.ragdoll ? clamp(f.ragdoll.impactSpeed / 5, 0.5, 1.29) : 1;
    thud = load * Math.sin(impulse * 2 * Math.PI) * Math.exp(-3 * impulse);
    const along = V(-Math.sin(f.heading), 0, -Math.cos(f.heading));
    heading.lerp(along, bind).normalize();
    const rider = V(body.x, body.y + 0.39 - 0.26 * down, -body.s);
    rider.addScaledVector(along, 0.14 + 0.19 * down);
    // Keep the shoulders in the frame when the pelvis rolls clear.
    if (f.ragdoll) rider.lerp(f.ragdoll.sample(t)[1], 0.44 * sm(0.04, 0.35, t));
    // The two bodies separate on a horse hit. Hold the centre between
    // them while the camera rises to see the far shoulder touch down.
    if (horse)
      rider.lerp(V(horse.x, horse.y + 0.15, -horse.s), 0.47 * sm(0, 0.28, t));
    focus.lerp(rider, bind);
    // Let the frame breathe and carry the eye up the trail before returning.
    const leadOut = sm(body.land + 0.1, body.land + 0.76, t);
    focus.addScaledVector(along, 0.72 * leadOut);
    focus.y += 0.31 * leadOut;
  }
  const pull = f ? sm(body.land - 0.054, body.land + 0.67, t) : 0;
  const wide = Math.max(1, 1.47 / aspect);
  const across = V(-heading.z, 0, heading.x).multiplyScalar(side);
  const sweep = sm(0.028, 0.37, age);
  const distance =
    lerp(1.95, 2.67, sweep) + bind * (0.55 - 0.34 * down + 0.35 * pull);
  const behind =
    lerp(2.81, 1.34, sweep) -
    bind * (0.71 - 1.68 * down - 1.13 * land - 0.61 * pull);
  eye
    .copy(focus)
    .addScaledVector(across, (distance + 1.38 * widen + 0.12 * rise) * wide)
    .addScaledVector(heading, -(behind + 1.24 * widen - 2.38 * rise) * wide);
  eye.y +=
    0.39 +
    (c.cast ? 0.29 : 0) -
    0.19 * sweep +
    bind * (0.19 + 0.89 * down - 0.25 * land) -
    0.11 * thud +
    0.52 * pull +
    1.84 * rise;
  eye.y = Math.max(
    eye.y,
    Y(eye.x - path(-eye.z), -eye.z) + 0.47,
    ground(-eye.z) + 0.36,
  );
  const fov =
    (c.cast ? 46 : 42) -
    6 * sm(0.047, 0.18, age) +
    bind * (7 + down * 0.4) -
    1.1 * thud +
    6 * pull +
    3 * widen;
  if (c.launch && age < 0.217) {
    const shot = pairShot(frame, race, aspect);
    const blend = sm(0, 0.217, age);
    // Cross the riding line above the pack for a left-hand throw.
    shot.eye.y += (side < 0 ? 1.59 : 0.29) * Math.sin(Math.PI * blend);
    return {
      eye: shot.eye.lerp(eye, blend),
      focus: shot.focus.lerp(focus, blend),
      fov: lerp(shot.fov, fov, blend),
      bank: lerp(
        shot.bank,
        side * (0.057 - 0.083 * sweep + 0.03 * down),
        blend,
      ),
    };
  }
  return {
    eye,
    focus,
    fov,
    bank: side * (0.057 - 0.083 * sweep + 0.03 * down + 0.03 * thud),
  };
}

// Release the thrown spear on impact. Momentum carries the shaft along
// the riding line, the ferrule drops first and the wood skips on landing.
export function deflection(cue, fall) {
  const p = cue.point,
    t = fall.age,
    side = fall.side;
  const initial = V(p.vx, p.vy, p.vz).normalize();
  const direction = initial.clone();
  const turn = sm(0.025, 0.72, t);
  const forward = V(-Math.sin(fall.heading), 0, -Math.cos(fall.heading));
  const across = V(-forward.z * side, 0, forward.x * side);
  const center = V(p.x, p.y, p.z).addScaledVector(initial, -1.3944);
  const glide = Math.min(t, 0.97);
  if (cue.rebound) {
    center.addScaledVector(initial, -4.7 * t);
    direction.addScaledVector(across, -1.4 * sm(0.012, 0.38, t));
  }
  center.addScaledVector(
    forward,
    fall.speed * 0.77 * glide * (1 - 0.46 * glide),
  );
  center.addScaledVector(across, -0.74 * sm(0.01, 0.74, t));
  direction.addScaledVector(across, turn * 0.91);
  direction.y +=
    0.54 * Math.sin(Math.PI * sm(0.016, 0.64, t)) - 0.1 * sm(0.33, 0.63, t);
  direction.normalize();
  const floor = Y(center.x - path(-center.z), -center.z);
  center.y = Math.max(
    center.y + 0.29 * t - 4.905 * t * t,
    floor + 0.054 + 1.39 * Math.abs(direction.y),
  );
  const skip = clamp((t - 0.66) / 0.18);
  center.y += 0.07 * Math.sin(skip * Math.PI);
  return { center, direction };
}
