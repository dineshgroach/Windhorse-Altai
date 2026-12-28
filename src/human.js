import * as T from "three";
import { clamp } from "./game.js";
import { upperArm, elbowToGrip, elbowPoint } from "./mount.js";

// The proportions and rig are in metres. Rigid pieces of armour move
// with the nearest bone, without stretching when a joint straightens.
export function joint(parent, name, x = 0, y = 0, z = 0) {
  const bone = new T.Bone();
  bone.name = name;
  bone.position.set(x, y, z);
  parent.add(bone);
  return bone;
}

export function armChain(torso, side) {
  const prefix = side > 0 ? "right " : "left ";
  const shoulder = joint(
    torso,
    prefix + "shoulder",
    0.226 * side,
    0.401,
    -0.021,
  );
  const elbow = joint(shoulder, prefix + "elbow", 0, -upperArm);
  const wrist = joint(elbow, prefix + "wrist", 0, -elbowToGrip);
  const down = new T.Vector3(0, -1, 0);
  const mid = new T.Vector3(),
    axis = new T.Vector3(),
    pole = new T.Vector3();
  const distal = new T.Quaternion(),
    inverse = new T.Quaternion();
  function pose(hand, strike, t, grip, weight) {
    const start = shoulder.position;
    elbowPoint(side, strike, t, start, hand, mid, axis, pole);
    shoulder.quaternion.setFromUnitVectors(
      down,
      axis.subVectors(mid, start).normalize(),
    );
    distal.setFromUnitVectors(down, axis.subVectors(hand, mid).normalize());
    inverse.copy(shoulder.quaternion).invert();
    elbow.quaternion.multiplyQuaternions(inverse, distal);
    // Centre the fingers on the hilt. Roll the shield hand with its grip
    // only after the fingers have left the reins.
    inverse.copy(distal).invert();
    wrist.quaternion.identity().slerp(grip, weight).premultiply(inverse);
  }
  return { shoulder, elbow, wrist, pose };
}

export function legChain(body, side) {
  const prefix = side > 0 ? "right " : "left ";
  const rest = new T.Vector3(side * 0.159, 1.49, -0.055);
  const bent = new T.Vector3(side * 0.404, 1.15, -0.364);
  const iron = new T.Vector3(side * 0.427, 0.763, -0.245);
  const hip = joint(body, prefix + "hip", ...rest.toArray());
  const knee = joint(hip, prefix + "knee");
  knee.position.subVectors(bent, rest);
  const ankle = joint(knee, prefix + "ankle");
  ankle.position.subVectors(iron, bent);
  const femur = knee.position.length(),
    shin = ankle.position.length();
  const up = knee.position.clone().normalize(),
    low = ankle.position.clone().normalize();
  const sideAxis = new T.Vector3(1, 0, 0),
    inward = new T.Vector3();
  const axis = new T.Vector3(),
    off = new T.Vector3(),
    mid = new T.Vector3();
  const inverse = new T.Quaternion(),
    free = new T.Quaternion(),
    euler = new T.Euler();
  const foot = new T.Vector3(),
    pole = new T.Vector3();
  function pose(torso, release, x, y, z, curl, toe, move) {
    // Follow the moving belt along the saddle. The two feet are pinned
    // independently, with the knee moving out around the horse's barrel.
    // The lumbar spine can bend substantially farther than the pelvis.
    // Let the hips travel along the seat while the shoulders lean and twist.
    hip.position.set(
      rest.x + 0.38 * torso.position.x,
      rest.y + 0.58 * (torso.position.y - 1.478),
      rest.z + 0.6 * (torso.position.z + 0.063),
    );
    hip.position.lerp(rest, release);
    const striking = move?.side === side;
    foot.copy(iron);
    if (move) {
      // Compensate for the pelvis moving off the saddle. The supporting
      // boot stays in its iron. The other knee chambers before extension.
      foot.x -= move.shift;
      foot.y += move.sink;
      if (striking) {
        const { lift, drive, dx, dz } = move;
        foot.x += (side * 0.7 - move.shift - foot.x) * lift;
        foot.y += (1.23 - foot.y) * lift;
        foot.z -= 0.21 * lift;
        foot.x += (dx - move.shift - side * 0.19 - foot.x) * drive;
        foot.y += (1.87 - foot.y) * drive;
        foot.z += (dz - 0.03 - foot.z) * drive;
      }
    }
    axis.subVectors(foot, hip.position);
    const span = clamp(
      axis.length(),
      Math.abs(femur - shin) + 0.001,
      femur + shin - 0.001,
    );
    axis.normalize();
    const along = (femur * femur - shin * shin + span * span) / (2 * span);
    // Intersect the joint circle with the outer flank of the mount.
    // Choose the forward solution so the shin always bends backwards.
    const radius = Math.sqrt(Math.max(0, femur * femur - along * along));
    off.copy(sideAxis).addScaledVector(axis, -axis.x).normalize();
    inward.crossVectors(axis, off);
    if (striking) {
      // Keep the knee pointing forward even when the shin passes through
      // horizontal, where the normal resting bend would flip over.
      pole.set(0.52 * side, 0.37, -1);
      pole.addScaledVector(axis, -pole.dot(axis)).normalize();
    }
    const lateral = clamp(
      (bent.x - hip.position.x - axis.x * along) / Math.max(1e-5, off.x),
      -0.91 * radius,
      0.91 * radius,
    );
    mid
      .copy(axis)
      .multiplyScalar(along)
      .addScaledVector(off, lateral)
      .addScaledVector(
        inward,
        -Math.sqrt(Math.max(0, radius * radius - lateral * lateral)),
      );
    if (striking) {
      const blend = Math.min(1, move.lift * 1.6);
      mid
        .addScaledVector(axis, -along)
        .lerp(pole.multiplyScalar(radius), blend)
        .setLength(radius)
        .addScaledVector(axis, along);
    }
    hip.quaternion.setFromUnitVectors(up, off.copy(mid).normalize());
    axis.multiplyScalar(span).sub(mid).normalize();
    knee.quaternion.setFromUnitVectors(low, axis);
    ankle.quaternion.copy(knee.quaternion).invert();
    knee.quaternion.premultiply(inverse.copy(hip.quaternion).invert());
    if (striking)
      ankle.quaternion.multiply(
        free.setFromEuler(
          euler.set(
            -0.28 * move.drive,
            0.18 * side * move.lift,
            side * (0.76 * move.lift + 0.97 * move.drive),
          ),
        ),
      );
    if (release > 0) {
      // Release the stirrup before folding the shin. Local rotations leave
      // both bone lengths unchanged all the way through the landing.
      hip.quaternion.slerp(free.setFromEuler(euler.set(x, y, z)), release);
      knee.quaternion.slerp(
        free.setFromEuler(euler.set(-curl, 0, -0.09 * side)),
        release,
      );
      ankle.quaternion.slerp(
        free.setFromEuler(euler.set(toe, 0, side * 0.09)),
        release,
      );
    }
  }
  return { hip, knee, ankle, rest, bent, iron, pose };
}
