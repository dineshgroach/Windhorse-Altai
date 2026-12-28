import { Matrix4, Quaternion, Vector3 } from "three";
import { sm, path, Y } from "./game.js";
const v = (...a) => new Vector3(...a),
  q = () => new Quaternion();
function basis(x, y) {
  y.normalize();
  const z = v().crossVectors(x, y).normalize();
  return q().setFromRotationMatrix(
    new Matrix4().makeBasis(x.crossVectors(y, z).normalize(), y, z),
  );
}
function orient(bone, base, from, to, weight) {
  const axis = v()
    .subVectors(to, from)
    .normalize()
    .applyQuaternion(bone.parent.getWorldQuaternion(q()).invert());
  bone.quaternion.slerp(
    q().setFromUnitVectors(base.clone().normalize(), axis),
    weight,
  );
}

// Retarget the solved world-space links onto the articulated rider. Only
// the pelvis translates. The mesh skeleton retains its actual bone lengths.
export function dressDoll(f, pelvis, spine, neck, head, arms, legs, sabre) {
  const w = sm(0, 0.112, f.age);
  if (!w) return;
  const p = f.ragdoll.sample(f.age);
  const up = v().subVectors(p[1], p[0]);
  const ribs = basis(v().subVectors(p[6], p[5]), up.clone());
  const hips = basis(v().subVectors(p[4], p[3]), up);
  pelvis.position.lerp(pelvis.parent.worldToLocal(p[0].clone()), w);
  pelvis.quaternion.slerp(
    pelvis.parent.getWorldQuaternion(q()).invert().multiply(hips),
    w,
  );
  spine.position.lerp(v(0, 1.47, 0), w);
  spine.quaternion.slerp(hips.clone().invert().multiply(ribs), w);
  const skull = v()
    .subVectors(p[2], p[1])
    .normalize()
    .applyQuaternion(ribs.clone().invert());
  const nod = q().setFromUnitVectors(v(0, 1, -0.17).normalize(), skull);
  neck.quaternion.slerp(q().slerp(nod, 0.64), w);
  head.quaternion.slerp(q().slerp(nod, 0.36), w);
  for (let i = 0; i < 2; i++) {
    const { shoulder, elbow, wrist } = arms[i].rig;
    const { hip, knee, ankle, rest } = legs[i];
    hip.position.lerp(rest, w);
    orient(hip, knee.position, p[3 + i], p[11 + i], w);
    orient(knee, ankle.position, p[11 + i], p[13 + i], w);
    ankle.quaternion.slerp(q().setFromAxisAngle(v(1, 0, 0), -0.2), w);
    orient(shoulder, elbow.position, p[5 + i], p[7 + i], w);
    orient(elbow, wrist.position, p[7 + i], p[9 + i], w);
    arms[i].pad.quaternion.identity().slerp(shoulder.quaternion, 0.81);
    wrist.quaternion.slerp(q(), w);
  }
  // The grip stays in the fist, while the sword pivots clear of the ground.
  const hand = arms[1].rig.wrist,
    grip = hand.getWorldPosition(v());
  const line = v().subVectors(p[10], p[8]).normalize();
  const aim = line
    .clone()
    .lerp(v(0.44 * f.side, -0.64, -0.79), 0.52)
    .normalize();
  const floor = Y(grip.x + aim.x - path(-grip.z - aim.z), -grip.z - aim.z);
  aim.y = Math.max(aim.y, (floor + 0.045 - grip.y) * 0.85);
  aim.normalize();
  const tilt = q().setFromUnitVectors(v(0.08, 1, 0).normalize(), aim);
  sabre.position.lerp(spine.worldToLocal(grip), w);
  sabre.quaternion.slerp(
    spine.getWorldQuaternion(q()).invert().multiply(tilt),
    w,
  );
  hand.quaternion.slerp(
    hand.parent.getWorldQuaternion(q()).invert().multiply(tilt),
    w,
  );
}
