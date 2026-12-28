import { Object3D, Vector3 } from "three";
import {
  mountPose,
  torsoPose,
  shieldPose,
  hoofPose,
  legJoints,
  elbowPoint,
  sabreHand,
  shieldHand,
} from "./mount.js";
import { ground, path, yaw, sm } from "./game.js";
// Coordinates are in world metres. The projectile has no target or homing
// term. Only the initial screen ray, the horse's velocity and gravity affect it.
export const castDuration = 0.66,
  releaseTime = 0.17,
  drawTime = 0.29;
const speed = 32,
  gravity = 9.81;
export function launch(origin, ray, carry) {
  const length = Math.hypot(ray.x, ray.y, ray.z);
  if (!Number.isFinite(length) || length < 1e-6) return null;
  const x = ray.x / length,
    y = ray.y / length,
    z = ray.z / length;
  return {
    x: origin.x + 0.42 * x,
    y: origin.y + 0.42 * y - 0.095,
    z: origin.z + 0.42 * z,
    vx: speed * x + carry.x,
    vy: speed * y + 1.85 + carry.y,
    vz: speed * z + carry.z,
    age: 0,
    rest: 0,
  };
}
export function positionAt(p, t) {
  return {
    x: p.x + t * p.vx,
    y: p.y + t * (p.vy - 0.5 * gravity * t),
    z: p.z + t * p.vz,
    vy: p.vy - gravity * t,
  };
}

// The two ends of one 120 Hz step are transformed into the local frame of
// each moving part. A fast tip cannot jump through a shield between ticks.
const root = new Object3D(),
  horse = new Object3D(),
  body = new Object3D(),
  guard = new Object3D();
root.add(horse);
horse.add(body);
body.add(guard);
guard.scale.setScalar(0.806);
export function targetPose(q) {
  root.position.set(path(q.s) + 0.73 * q.x, ground(q.s) + q.h, -q.s);
  root.rotation.set(
    Math.atan(0.5 * (ground(q.s + 1) - ground(q.s - 1))),
    yaw(q.s) - 0.021 * q.side,
    0,
    "YXZ",
  );
  const gait = sm(0, 9, q.v);
  mountPose(horse, q, gait);
  const torso = torsoPose(body, q, gait, q.turn);
  const { recoilGuard } = torso;
  shieldPose(guard, q.blocking, recoilGuard);
  root.updateMatrixWorld(true);
  return {
    limbs: limbVolumes(q, torso),
    horse: horse.matrixWorld.clone().invert(),
    rider: body.matrixWorld.clone().invert(),
    shield: guard.matrixWorld.clone().invert(),
  };
}

// Short overlapping spheres along the moving bones leave the open
// space between galloping legs clear. The tip is swept against the same
// point on each bone at the beginning and end of the physics step.
function limbVolumes(q, { swipe, anticipate, flinch, elapsed }) {
  const rider = [],
    legs = [];
  function chain(list, a, b, r1, r2, steps) {
    for (let i = 1; i <= steps; i++) {
      const u = i / steps;
      const pt = a.clone().lerp(b, u);
      const r = r1 + (r2 - r1) * u;
      list.push([pt.x, pt.y, pt.z, r, r, r]);
    }
  }
  const hand = new Vector3(),
    elbow = new Vector3(),
    axis = new Vector3(),
    bend = new Vector3();
  for (const d of [-1, 1]) {
    const shoulder = new Vector3(0.226 * d, 0.401, -0.021);
    if (d > 0) sabreHand(hand, q, swipe, anticipate, elapsed, flinch);
    else shieldHand(hand, guard, q.blocking);
    elbowPoint(
      d,
      d > 0 ? swipe + anticipate : q.blocking,
      q.walk + (d > 0 ? 0 : 0.21),
      shoulder,
      hand,
      elbow,
      axis,
      bend,
    );
    chain(rider, shoulder, elbow, 0.102, 0.078, 4);
    chain(rider, elbow, hand, 0.079, 0.064, 4);
    for (const rear of [true, false]) {
      const P = hoofPose(
        q.walk,
        q.v,
        rear,
        d,
        q.h,
        q.jump,
        horse.position.y,
        horse.rotation.x,
        horse.rotation.z,
      );
      const { hip, kneeY, kneeZ, fY, fZ, pasternY, pasternZ } = legJoints(
        P,
        rear,
      );
      const point = (y, z) => new Vector3(0.164 * d, y, z);
      const start = point(1.241, hip),
        knee = point(kneeY, kneeZ),
        pastern = point(pasternY, pasternZ);
      const mid = start.clone().lerp(knee, 0.5);
      mid.y -= rear ? 0.115 : 0.051;
      mid.z += rear ? -0.135 : 0.055;
      chain(legs, start, mid, 0.166, 0.116, 3);
      chain(legs, mid, knee, 0.116, 0.067, 4);
      chain(legs, knee, pastern, 0.055, 0.043, 9);
      chain(legs, pastern, point(fY, fZ), 0.043, 0.075, 4);
    }
  }
  return { horse: legs, rider };
}
const shapes = {
  // Curved face, rolled edge and central boss. All in unscaled shield space.
  shield: [
    [0, 0, 0.014, 0.356, 0.356, 0.023],
    [0, 0, 0.024, 0.338, 0.338, 0.044],
    [0, 0, 0.061, 0.08, 0.08, 0.057],
  ],
  rider: [
    [0, 0.25, 0, 0.235, 0.324, 0.159],
    [0, 0.459, 0, 0.27, 0.16, 0.156],
    [0, 0.719, -0.073, 0.157, 0.199, 0.16],
    ...[-1, 1].flatMap((d) => [
      [0.226 * d, 0.401, -0.021, 0.102, 0.105, 0.102],
      [0.203 * d, 0.027, 0, 0.123, 0.189, 0.18],
      [d * 0.32, -0.115, -0.177, 0.112, 0.242, 0.156],
      [d * 0.406, -0.411, -0.17, 0.092, 0.196, 0.105],
      [d * 0.428, -0.648, -0.245, 0.089, 0.091, 0.172],
    ]),
  ],
  horse: [
    [0, 1.19, 0.58, 0.344, 0.353, 0.373],
    [0, 1.125, 0.042, 0.347, 0.343, 0.56],
    [0, 1.155, -0.472, 0.335, 0.396, 0.432],
    [0, 1.48, -0.749, 0.223, 0.33, 0.28],
    [0, 1.724, -0.912, 0.157, 0.214, 0.228],
    [0, 1.766, -1.209, 0.164, 0.217, 0.236],
    [0, 1.58, -1.502, 0.11, 0.135, 0.195],
    [0, 1.483, -1.622, 0.11, 0.106, 0.098],
  ],
};
function enter(a, b, [cx, cy, cz, w, h, d]) {
  const x = (a.x - cx) / w,
    y = (a.y - cy) / h,
    z = (a.z - cz) / d;
  const dx = (b.x - a.x) / w,
    dy = (b.y - a.y) / h,
    dz = (b.z - a.z) / d;
  const A = dx * dx + dy * dy + dz * dz,
    B = x * dx + y * dy + z * dz,
    C = x * x + y * y + z * z - 1;
  if (C <= 0) return 0;
  const D = B * B - A * C;
  if (A < 1e-12 || B >= 0 || D < 0) return Infinity;
  const t = (-B - Math.sqrt(D)) / A;
  return t <= 1 ? t : Infinity;
}
// Map each swept shape to a bone. The renderer and the impact solver use
// the same contact in torso space, even on a banked, galloping mount.
function region(kind, i, limb) {
  if (kind === "shield") return "shield";
  if (kind === "horse")
    return limb
      ? Math.floor(i / 20) % 2
        ? "foreleg"
        : "hindleg"
      : i < 3
        ? "barrel"
        : i < 5
          ? "neck"
          : "muzzle";
  if (limb) return i % 8 < 4 ? "upperArm" : "forearm";
  if (i < 3) return ["ribs", "chest", "head"][i];
  return ["shoulder", "hip", "thigh", "shin", "foot"][(i - 3) % 5];
}
function trace(a, b, from, to, only) {
  let t = Infinity,
    part = null,
    area = null,
    local = null;
  const start = new Vector3(),
    end = new Vector3();
  for (const [kind, volumes] of Object.entries(shapes)) {
    if (only && only !== kind) continue;
    start.copy(a).applyMatrix4(from[kind]);
    end.copy(b).applyMatrix4(to[kind]);
    if (kind !== "shield") {
      const initial = from.limbs[kind],
        final = to.limbs[kind];
      for (let i = 0; i < initial.length; i++) {
        const j = initial[i],
          k = final[i];
        const relative = {
          x: end.x + j[0] - k[0],
          y: end.y + j[1] - k[1],
          z: end.z + j[2] - k[2],
        };
        const entry = enter(start, relative, j);
        if (entry < t) {
          t = entry;
          part = kind;
          area = region(kind, i, true);
          local = start.clone().lerp(end, entry);
        }
      }
    }
    for (const [i, volume] of volumes.entries()) {
      const entry = enter(start, end, volume);
      if (entry < t) {
        t = entry;
        part = kind;
        area = region(kind, i, false);
        local = start.clone().lerp(end, entry);
      }
    }
  }
  return { t, part, area, local };
}
export function firstContact(a, b, from, to) {
  return trace(a, b, from, to);
}

// Within the assisted melee reach, sweep across the actual posed volumes.
// A cut rises or drops with the relative saddle heights and the backswing.
export function meleeContact(r, q, side, kick = false) {
  const shape = targetPose(q);
  const basis = shape.rider.clone().invert();
  const ds = q.s - r.s;
  const delta = ground(r.s) + r.h - ground(q.s) - q.h;
  const offset = Math.max(-0.11, Math.min(0.11, ds * 0.052));
  const height = kick
    ? 0.255
    : Math.max(
        -0.27,
        Math.min(
          0.69,
          0.391 +
            0.39 * delta +
            0.118 * Math.sin(r.walk + 0.48) +
            0.048 * side -
            0.066 * Math.abs(ds),
        ),
      );
  if (!kick && q.guard) {
    // Catch the rim or boss with the same shield transform used in flight.
    const point = new Vector3(
      offset,
      0.18 * Math.sin(r.walk),
      0.082,
    ).applyMatrix4(shape.shield.clone().invert());
    return {
      surface: "shield",
      area: "shield",
      point,
      local: point.clone().applyMatrix4(shape.rider),
    };
  }
  const start = new Vector3(
    -side * 0.93,
    height + (kick ? -0.04 : 0.195),
    offset,
  ).applyMatrix4(basis);
  const end = new Vector3(
    0.15 * side,
    height - (kick ? -0.02 : 0.085),
    offset * 0.25,
  ).applyMatrix4(basis);
  const hit = trace(start, end, shape, shape, "rider");
  const local = hit.local ?? new Vector3(-side * 0.19, height, offset);
  const point = local.clone().applyMatrix4(basis);
  return {
    surface: kick ? "kick" : "rider",
    area: hit.area ?? "ribs",
    point,
    local,
  };
}
