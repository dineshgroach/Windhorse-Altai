import * as T from "three";
import { fallenMount, lerp, sm, clamp } from "./game.js";
import { legJoints } from "./mount.js";

// Keep rider and mount on independent trajectories. Convert the barrel
// pose back into the gallop frame so the horse, saddle, bridle, irons and
// reins all roll together without turning the ejected rider with them.
export function stumble(root, frame, horse, crest, tail) {
  const inverse = new T.Matrix4();
  const centre = new T.Vector3(),
    pivot = new T.Vector3(0, 1.17, 0);
  const angles = new T.Euler(0, 0, 0, "YXZ");
  const turn = new T.Quaternion(),
    neutral = new T.Quaternion();
  const arc = new T.Vector3();
  return (f) => {
    horse.position.set(0, 0, 0);
    horse.quaternion.identity();
    const p = fallenMount(f);
    if (!p) return;
    root.updateMatrix();
    frame.updateMatrix();
    inverse.multiplyMatrices(root.matrix, frame.matrix).invert();
    const t = f.age,
      d = f.side,
      u = t / f.horseLand;
    const release = sm(0.014, 0.17, t);
    centre.set(p.x, p.y, -p.s).applyMatrix4(inverse);
    turn.setFromEuler(angles.set(p.pitch, p.heading, p.bank));
    horse.quaternion.setFromRotationMatrix(inverse).multiply(turn);
    horse.quaternion.slerp(neutral, 1 - release);
    horse.position
      .copy(pivot)
      .lerp(centre, release)
      .sub(arc.copy(pivot).applyQuaternion(horse.quaternion));

    // Head counterbalances the first stumble. The neck turns so the
    // cheek, rather than the tip of the muzzle, settles against the turf.
    const relax = sm(0.23, 1.08, u);
    const hit = Math.sin(Math.PI * clamp((t - f.horseLand) / 0.23));
    crest.rotation.x = lerp(crest.rotation.x, -0.125 + 0.078 * hit, relax);
    crest.rotation.y = lerp(crest.rotation.y, d * (0.199 - 0.055 * hit), relax);
    crest.rotation.z = lerp(crest.rotation.z, d * 0.112, relax);
    const trail = sm(0.38, 1.35, u);
    tail.rotation.x = lerp(tail.rotation.x, -0.99, trail);
    tail.rotation.y = lerp(tail.rotation.y, -d * 0.062, trail);
    tail.rotation.z = lerp(tail.rotation.z, -d * 0.086, trail);
    return p;
  };
}

// Preserve the leg segment lengths, folding from the carpus on the
// foreleg and the opposite way through the hock. The loaded foreleg
// gives first. The other three lag slightly and extend through the skid.
export function foldLeg(P, joint, f, rear, side, p) {
  joint.rotation.z = 0;
  if (!f?.mountHit) return;
  const top = side === f.side;
  const u = f.age / f.horseLand;
  const injury = f.ragdoll?.hit;
  const struck =
    injury?.area === (rear ? "hindleg" : "foreleg") &&
    side === Math.sign(injury.point.x);
  const lag = struck
    ? -0.048
    : (rear ? 0.21 : 0.01) +
      (top ? 0.095 : 0) +
      (injury?.area === "hindleg" ? 0.119 : 0);
  const tuck = sm(0.055 + lag, 0.57 + lag, u);
  const stretch = sm(0.83 + lag, 1.69 + lag, u);
  const buckle = sm(0.5, 0.93, u);
  const upper = rear ? -0.59 - 0.25 * buckle : 0.85 + 0.24 * buckle;
  const lower = rear ? 0.55 + 0.33 * buckle : -0.8 - 0.46 * buckle;
  const restUpper = rear ? (top ? -0.66 : -0.49) : top ? 0.99 : 0.61;
  const restLower = rear ? (top ? 0.87 : -0.01) : top ? -0.38 : 0.18;
  P.upper = lerp(P.upper, lerp(upper, restUpper, stretch), tuck);
  P.lower = lerp(P.lower, lerp(lower, restLower, stretch), tuck);
  P.stretch = lerp(P.stretch, 1, tuck);
  P.hoofAngle = lerp(
    P.hoofAngle,
    lerp(rear ? 0.37 : -1.24, rear ? 0.19 : -0.42, stretch),
    tuck,
  );
  // Once the barrel is on its side, let the upper pair settle across
  // their partners. The whole skinned limb pivots with its hoof.
  const { fY, fZ } = legJoints(P, rear);
  const drop = top ? 0.37 : 0.029;
  joint.rotation.z =
    -f.side *
    sm(top ? 0.87 : 0.8, top ? 1.85 : 1.27, u) *
    Math.asin(clamp(drop / Math.max(0.42, 1.241 - fY), 0, 0.58));
  // The downhill pair supports the barrel until the shoulder takes
  // the weight. Solve the swing about the hip in the local ground plane.
  if (!top && u < 1) {
    const reach = 1.241 - fY;
    const h =
      p.lift +
      0.071 * Math.cos(p.roll) +
      side * 0.18 * Math.sin(p.roll) +
      0.245 * p.dive * fZ -
      0.083;
    // Ease through maximum reach. A hard clamp here produces a
    // sharp outward snap as the hoof crosses the contact plane.
    const flex = 1 - h / Math.hypot(reach, 0.016);
    const bend = 0.5 * (flex + Math.hypot(flex, 0.055));
    const angle =
      f.side * Math.acos(clamp(1 - bend, -1, 1)) +
      side * Math.atan2(0.016, reach) -
      p.roll;
    const weight = sm(0.09, 0.33, u) * sm(1, 0.83, u);
    joint.rotation.z = lerp(
      joint.rotation.z,
      clamp(angle, -0.59, 0.59),
      weight,
    );
  }
}
