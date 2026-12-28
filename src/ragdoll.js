import { Vector3, Object3D } from "three";
import {
  mountPose,
  torsoPose,
  shieldPose,
  shieldHand,
  sabreHand,
  elbowPoint,
} from "./mount.js";
import { path, ground, Y, sm, wet, snow } from "./game.js";
const V = (x, y, z) => new Vector3(x, y, z);
const step = 1 / 120,
  cap = (x, a, b) => Math.min(b, Math.max(a, x));
const floor = (p) => Y(p.x - path(-p.z), -p.z);
export const radii = [
  0.24, 0.208, 0.172, 0.115, 0.115, 0.122, 0.122, 0.087, 0.087, 0.085, 0.085,
  0.12, 0.12, 0.11, 0.11, 0.092,
];
const mass = [11, 17, 5.2, 5, 5, 4, 4, 2, 2, 1.45, 1.65, 6, 6, 3, 3, 3.5];
const inverse = mass.map((m) => 1 / m);
const sides = [-1, 1];

// 0 pelvis, 1 chest, 2 helmet, then paired hips, shoulders, elbows,
// fists, knees and boots. The last particle supports the back shield.
function seated(r, heading) {
  const gait = sm(0, 9, r.v),
    rig = new Object3D(),
    seat = new Object3D(),
    torso = new Object3D(),
    shield = new Object3D();
  rig.position.set(path(r.s) + r.x * 0.73, ground(r.s) + r.h, -r.s);
  rig.rotation.set(
    Math.atan((ground(r.s + 1) - ground(r.s - 1)) * 0.5),
    heading,
    0,
    "YXZ",
  );
  rig.add(seat);
  seat.add(torso);
  torso.add(shield);
  mountPose(seat, r, gait);
  const { swipe, anticipate, elapsed, flinch, recoilGuard } = torsoPose(
    torso,
    r,
    gait,
    r.turn,
  );
  shieldPose(shield, r.blocking, recoilGuard);
  shield.scale.setScalar(0.806);
  rig.updateMatrixWorld(true);
  const trunk = (...p) => V(...p).applyMatrix4(torso.matrixWorld);
  const base = (...p) => V(...p).applyMatrix4(seat.matrixWorld);
  const nodes = [
    base(0, 1.47, 0),
    trunk(0, 0.401, -0.021),
    trunk(0, 0.7, -0.071),
  ];
  for (let i = 0; i < 2; i++) {
    const d = sides[i],
      start = V(0.226 * d, 0.401, -0.021),
      hand = V(),
      elbow = V();
    if (i) sabreHand(hand, r, swipe, anticipate, elapsed, flinch);
    else shieldHand(hand, shield, r.blocking);
    elbowPoint(
      d,
      i ? swipe + anticipate : r.blocking,
      r.walk + (i ? 0 : 0.21),
      start,
      hand,
      elbow,
      V(),
      V(),
    );
    nodes[3 + i] = base(d * 0.159, 1.49, -0.055);
    nodes[5 + i] = start.applyMatrix4(torso.matrixWorld);
    nodes[7 + i] = elbow.applyMatrix4(torso.matrixWorld);
    nodes[9 + i] = hand.applyMatrix4(torso.matrixWorld);
    nodes[11 + i] = base(d * 0.404, 1.15, -0.364);
    nodes[13 + i] = base(d * 0.427, 0.763, -0.245);
  }
  nodes[15] = trunk(0, 0.3, 0.236);
  return nodes;
}

function skeleton(p) {
  const links = [];
  const tie = (a, b, lo = p[a].distanceTo(p[b]), hi = lo, stiffness = 1) =>
    links.push({ a, b, lo, hi, stiffness });
  // Pelvic ring and upper rib cage. Opposite diagonals limit spinal twist.
  tie(0, 1, 0.416, 0.445);
  tie(3, 4);
  tie(5, 6);
  tie(0, 2, 0.545, 0.745);
  tie(1, 2, 0.295, 0.308);
  tie(0, 15, 0.35, 0.41);
  tie(1, 15, 0.255, 0.29);
  tie(2, 15, 0.378, 0.59);
  for (let i = 0; i < 2; i++) {
    const hip = 3 + i,
      shoulder = 5 + i,
      elbow = 7 + i,
      fist = 9 + i,
      knee = 11 + i,
      foot = 13 + i;
    tie(0, hip);
    tie(1, shoulder);
    tie(15, shoulder);
    tie(0, shoulder, 0.467, 0.5);
    tie(1, hip, 0.413, 0.466);
    tie(hip, shoulder, 0.391, 0.463);
    tie(hip, 6 - i, 0.518, 0.6);
    tie(2, shoulder, 0.332, 0.415);
    tie(shoulder, elbow);
    tie(elbow, fist);
    tie(hip, knee);
    tie(knee, foot);
    // Min and max spans are elbow/knee flexion stops. Keep limbs outside
    // the cuirass, and limit the reach behind the plane of the back.
    tie(shoulder, fist, 0.198, 0.602);
    tie(hip, foot, 0.284, 0.916);
    tie(elbow, 1, 0.295, 0.58);
    tie(fist, 1, 0.27, 0.84);
    tie(fist, 2, 0.232, 0.94);
    tie(elbow, 15, 0.29, 0.756);
    tie(knee, 1, 0.48, 0.96);
    tie(knee, 0, 0.425, 0.702);
    tie(knee, 15, 0.584, 1.02);
    tie(foot, 0, 0.29, 1.078);
  }
  tie(11, 12, 0.222, 0.85);
  tie(13, 14, 0.191, 1.13);
  return links;
}

export function releaseRider(r, hit, heading) {
  const p = seated(r, heading),
    links = skeleton(p),
    vel = [],
    previous = p.map((x) => x.clone());
  const d = hit.side,
    s = Math.sin(heading),
    c = Math.cos(heading);
  const drive = V(-s, 0, -c),
    out = V(c, 0, -s);
  const m = hit.tool === "mount",
    boot = hit.tool === "kick",
    spear = hit.tool === "spear";
  const frameSpeed = r.v / Math.max(0.91, c);
  const grade = (ground(r.s + 0.5) - ground(r.s - 0.5)) * r.v;
  const vertical = r.jump
    ? ((-1.47 * Math.PI) / 0.94) * Math.cos((Math.PI * r.jump) / 0.94)
    : 0;
  const point = hit.point;
  const right = point.x > 0 ? 1 : 0;
  const target =
    {
      head: 2,
      hip: 3 + right,
      shoulder: 5 + right,
      forearm: 9 + right,
      upperArm: 7 + right,
      thigh: 11 + right,
      shin: 11 + right,
      foot: 13 + right,
    }[hit.area] ?? 1;
  const force = out
    .clone()
    .multiplyScalar(hit.dir.x)
    .addScaledVector(drive, -hit.dir.z);
  force.y = hit.dir.y;
  const lever = hit.torque;
  const spin = drive
    .clone()
    .multiplyScalar(d * (boot ? 2.65 : m ? 2.15 : 2.54) - lever.z * 2.25)
    .addScaledVector(out, (m ? -1.54 : spear ? -0.77 : 0.48) + lever.x * 1.82);
  spin.y = lever.y * 2.61 + d * (m ? -0.77 : 0.57);
  const core = p[0].clone().lerp(p[1], 0.44);
  for (let i = 0; i < p.length; i++) {
    const rel = p[i].clone().sub(core);
    const v = drive
      .clone()
      .multiplyScalar(frameSpeed * (m ? 0.96 : 0.975))
      .addScaledVector(out, d * (m ? 3.02 : boot ? 3.16 : spear ? 2.79 : 2.13))
      .addScaledVector(force, m ? 0.17 : hit.power * 0.72);
    v.y += grade + vertical + (boot ? 0.7 : m ? 0.96 : 0.58);
    v.add(V().crossVectors(spin, rel));
    if (!m)
      v.addScaledVector(
        force,
        hit.power * 2.02 * Math.exp(-p[target].distanceToSquared(p[i]) * 11),
      );
    const inside = d > 0 ? 0 : 1;
    if (i === 13 || i === 14)
      v.addScaledVector(drive, -(i === 13 + inside ? 2.25 : 1.34));
    if (i === 11 + inside || i === 13 + inside)
      v.y += i === 11 + inside ? 0.17 : 0.36;
    vel.push(v);
  }
  // A moving capsule under the saddle deflects a departing knee away
  // from the barrel. Limit the impulse so a snag cannot catapult the rider.
  const barrel = V(),
    start = r.s,
    lane = 0.73 * r.x,
    speed = r.v,
    jump = r.jump;
  function saddleAt(t) {
    const s = start + speed * t * (1 - (m ? 0.19 * t : t * t * 0.33));
    const lift = 1.47 * Math.sin((Math.PI * Math.max(0, jump - t)) / 0.94);
    barrel.set(path(s) + lane, ground(s) + lift + 1.145, -s);
    if (m) barrel.addScaledVector(out, -d * t * 1.41).y -= 3.8 * t * t;
  }
  function clearSaddle(i, age) {
    delta.subVectors(p[i], barrel);
    delta.addScaledVector(drive, -cap(delta.dot(drive), -0.5, 0.49));
    const len = delta.length(),
      radius = (0.223 + radii[i]) * sm(0.25, 0.109, age);
    if (len < radius && len > 1e-6)
      p[i].addScaledVector(
        delta,
        Math.min(0.00004, (radius - len) * 0.16) / len,
      );
  }
  const frames = [],
    delta = V(),
    n = V(),
    height = new Float64Array(p.length),
    touch = new Uint8Array(p.length);
  const snapshot = () => frames.push(p.map((a) => a.clone()));
  snapshot();
  const drag = wet(r.s) ? 9.4 : snow(r.s) > 0.6 ? 4.4 : 6.1;
  let landed = 0,
    first = -1,
    contactIndex = -1,
    impactSpeed = 0,
    landingBone = -1;
  function integrate() {
    const age = frames.length * step;
    let count = 0;
    for (let i = 0; i < p.length; i++) {
      previous[i].copy(p[i]);
      vel[i].y -= 9.81 * step;
      p[i].addScaledVector(vel[i], step);
      height[i] = floor(p[i]) + radii[i];
      touch[i] = 0;
    }
    if (age < 0.25) saddleAt(age);
    for (let k = 0; k < 7; k++) {
      for (const link of links) {
        const { a, b, lo, hi, stiffness } = link;
        delta.subVectors(p[b], p[a]);
        const l = delta.length();
        if (!l || (l >= lo && l <= hi)) continue;
        const correction =
          ((1 - cap(l, lo, hi) / l) * stiffness) / (inverse[a] + inverse[b]);
        p[a].addScaledVector(delta, correction * inverse[a]);
        p[b].addScaledVector(delta, -correction * inverse[b]);
      }
      for (let i = 0; i < p.length; i++) {
        if (k < 5 && age < 0.25 && i >= 11 && i <= 14) clearSaddle(i, age);
        const point = p[i];
        if (k === 6 && point.y - height[i] < 0.08)
          height[i] = floor(point) + radii[i];
        if (point.y < height[i]) {
          point.y = height[i];
          touch[i] = 1;
        }
      }
    }
    for (let i = 0; i < p.length; i++) {
      const v = vel[i],
        before = v.y;
      v.subVectors(p[i], previous[i]).multiplyScalar(120);
      if (!touch[i]) continue;
      if (first < 0) {
        first = age;
        contactIndex = i;
      }
      if (i <= 6 && !landed) {
        landed = age;
        landingBone = i;
        impactSpeed = Math.abs(before);
      }
      count++;
      const x = p[i].x,
        z = p[i].z;
      const terrain = (x, z) => Y(x - path(-z), -z);
      n.set(
        terrain(x - 0.08, z) - terrain(x + 0.08, z),
        0.16,
        terrain(x, z - 0.08) - terrain(x, z + 0.08),
      ).normalize();
      const normal = v.dot(n);
      v.addScaledVector(n, -normal + Math.max(0, -before - 1.4) * 0.096);
      v.multiplyScalar(0.939);
    }
    // Sliding couples the whole body to the ground. Dissipate kinetic
    // energy at the contact patches, then bring resting limbs to sleep.
    const supported = sm(0.5, 0.25, p[0].y - floor(p[0]));
    const damping = Math.exp(
      -step *
        (0.13 +
          drag * Math.min(1, count * 0.29) +
          (landed ? sm(0.17, 0.74, age - landed) * 13 * supported : 0)),
    );
    for (const v of vel) {
      const vert = v.y;
      v.multiplyScalar(damping);
      if (landed) v.y += (vert - v.y) * (0.54 - 0.48 * supported);
    }
    snapshot();
  }
  // Solve to first torso contact for the shot clock. Cache the same samples
  // for rendering and lazily integrate the roll as the simulation advances.
  while (!landed && frames.length < 211) integrate();
  const land = landed || (frames.length - 1) * step;
  const stop = Math.ceil((land + 0.975) / step);
  function sample(age) {
    const at = cap(age * 120, 0, stop);
    while (frames.length <= Math.ceil(at)) integrate();
    const k = Math.floor(at),
      a = frames[k],
      b = frames[Math.ceil(at)];
    return a.map((v, i) => v.clone().lerp(b[i], at - k));
  }
  return { sample, land, first, landingBone, contactIndex, impactSpeed, hit };
}
