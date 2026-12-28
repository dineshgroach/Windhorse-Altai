import { response } from "./impact.js";
// Shared by the collision sweep and the visible skeleton. Positions are
// relative to the mount, then the saddle, torso and finally the shield.
import {
  clamp,
  sm,
  cutDuration,
  contactTime,
  lerp,
  hoofPhase,
  stance,
  extension,
} from "./game.js";
const { sin, cos, max, PI } = Math;
export function recoil(left, duration) {
  const t = duration - left;
  if (left <= 0) return 0;
  // One weighted impact and a smaller return, with the vibration settling
  // before control passes back to the player.
  const phase = clamp(t / duration);
  return (
    Math.sin(t * 31) * Math.exp(-t * 11.5) * (1 - phase ** 3) * clamp(t / 0.019)
  );
}

export function advanceGuard(r, dt) {
  const braced = r.guard || r.parry > 0.135 ? 1 : 0;
  const rate = braced ? 25 : 14,
    lag = r.blocking - braced;
  const slope = r.braceVelocity + rate * lag,
    decay = Math.exp(-rate * dt);
  r.blocking = braced + (lag + dt * slope) * decay;
  r.braceVelocity = (r.braceVelocity - rate * dt * slope) * decay;
}
export function mountPose(a, r, gait) {
  const t = r.walk,
    jump = r.h / 1.47;
  a.position.y =
    gait * (0.062 * cos(t + 0.61) - 0.013 * cos(2 * t - 1.25)) +
    0.006 * sin(t * 0.19 + r.i);
  a.rotation.x = 0.057 * gait * sin(t + 0.28) + jump * (r.jump - 0.45) * 0.54;
  a.rotation.z = -r.side * 0.012;
}
export function torsoPose(a, r, gait, glance, drop = 0) {
  const i = r.i,
    t = r.walk,
    age = r.fall?.age || 0;
  const remaining = r.fall ? max(0, r.fall.pose - age) : r.slash;
  const elapsed = cutDuration - remaining;
  const prepare = r.wind
    ? sm(r.prepTime, r.prepTime * 0.23, r.wind)
    : remaining
      ? 1 - sm(0.056, contactTime, elapsed)
      : r.fall?.wind
        ? sm(0.92, 0.22, r.fall.wind) * sm(0.19, 0, age)
        : 0;
  const flinch = recoil(r.hit, 1.05),
    recoilGuard = recoil(max(r.parry, r.ricochet), 0.33);

  let anticipate = prepare * (1 - drop),
    swipe =
      sm(0.021, 0.279, elapsed) *
      (1 - sm(0.314, cutDuration, elapsed)) *
      (1 - drop),
    vault = sm(0, 1.42, r.h);
  a.rotation.x =
    -0.123 -
    0.238 * gait +
    0.059 * gait * sin(t + 0.61) -
    0.196 * vault -
    0.13 * swipe +
    0.27 * flinch +
    0.13 * recoilGuard;
  a.rotation.z =
    -r.side * 0.026 - 0.103 * r.sign * swipe + 0.031 * gait * sin(t * 0.5);
  a.rotation.y =
    0.06 * sin(t * 0.52 + i) +
    0.22 * r.sign * (anticipate - swipe) -
    0.34 * glance -
    0.13 * r.impactSide * flinch;
  a.position.y =
    1.478 +
    gait * (0.057 - 0.037 * cos(t + 0.48) - 0.012 * sin(2 * t + 1.8)) +
    0.058 * vault +
    0.004 * sin(r.walk * 0.19 + i);
  a.position.z =
    -0.063 -
    0.039 * gait * cos(t - 0.29) -
    0.044 * vault -
    0.034 * anticipate -
    0.046 * swipe +
    0.06 * flinch;
  a.position.x = 0.013 * gait * sin(t * 0.5) - 0.023 * r.side * (1 - drop);

  const reaction = response(r);
  if (reaction && !r.fall) {
    a.position.x += reaction.shift;
    a.rotation.z += reaction.roll;
    a.rotation.y += reaction.twist;
    a.rotation.x += reaction.pitch;
  }
  return { flinch, recoilGuard, swipe, anticipate, elapsed, vault };
}
export function shieldPose(guard, blocking, recoilGuard) {
  guard.position.set(
    -0.045 - 0.404 * blocking - 0.19 * sin(PI * blocking),
    0.305 + 0.042 * blocking - 0.04 * recoilGuard,
    0.247 - 0.35 * blocking,
  );
  guard.rotation.y = -1.72 * blocking + 0.22 * recoilGuard;
  guard.rotation.x = 0.18 * blocking - 0.29 * recoilGuard;
  guard.rotation.z = -0.21 * sin(blocking * PI) + 0.11 * recoilGuard;
}

// Four distinct hoof contacts per stride. Both joints solve for one hoof target
// in body space, giving the front knee and rear hock opposite folding directions.
export function hoofPose(t, v, rear, side, height, jump, bob, pitch, roll) {
  const gait = sm(0, 8.2, v),
    air = sm(0, 1.44, height);
  const phase = hoofPhase(t, rear, side);
  const swingTime = stance(v);
  const f = clamp((phase - swingTime) / (1 - swingTime));
  // Continue the stance velocity through toe-off and swing the foot
  // back under the shoulder before touchdown. Hocks fold later than knees.
  const gain = (2 * (1 - swingTime)) / swingTime;
  const rollOver = (x) => x * (1 - x) ** 2 * Math.exp(-x * 14);
  const reach = f + (rear ? 0.042 : -0.039) * sin(PI * f) ** 2;
  const stride =
    phase < swingTime
      ? (2 * phase) / swingTime - 1
      : cos(reach * PI) + gain * (rollOver(f) - rollOver(1 - f));
  const fold = f + (rear ? -0.035 : 0.112) * sin(PI * f) ** 2;
  const lift = sin(fold * PI) ** 1.64;
  const rest = rear ? 0.12 : -0.09;
  // Offset the resting stance slightly so the horse carries its weight
  // on one hind leg. Blend out before the first full-speed stride.
  const step =
    rest + extension(v) * stride + (1 - gait) * side * (rear ? 0.103 : -0.078);
  const footZ = lerp(step, (rear ? 0.54 : 0.21) + 0.31 * (jump - 0.47), air);
  const footHeight = lerp(
    0.067 + gait * lift * (rear ? 0.405 : 0.55) * (1 + side * 0.035),
    rear ? 0.49 : 0.72,
    air,
  );
  const downward =
    1.241 +
    bob -
    footHeight -
    pitch * ((rear ? 0.565 : -0.532) + footZ) +
    roll * side * 0.178;
  let len = Math.hypot(downward, footZ),
    l1 = rear ? 0.539 : 0.523,
    l2 = 0.628;
  // Soften the transition through full joint extension. A hard clamp
  // creates a visible kick as the inverse cosine approaches one.
  const reachRatio = len / (l1 + l2) - 1;
  const stretch = 1 + 0.5 * (reachRatio + Math.hypot(reachRatio, 0.019));
  const angle = Math.atan2(-footZ, downward);
  const alpha = Math.acos(
    clamp(
      (l1 * l1 + (len / stretch) ** 2 - l2 * l2) / ((2 * l1 * len) / stretch),
      -1,
      1,
    ),
  );
  let upper = angle + (rear ? -alpha : alpha);
  const lower = Math.atan2(
    -footZ - l1 * stretch * sin(upper),
    downward - l1 * stretch * cos(upper),
  );
  return {
    upper: upper + Math.atan2(rear ? 0.129 : -0.017, 0.523),
    lower: lower - Math.atan2(0.049, 0.625),
    contact: phase < swingTime && air < 0.04,
    stretch,
    hoofAngle:
      lerp(
        -(rear ? 0.62 : 1.04) * gait * sm(0, 0.27, f) * sm(0.86, 0.36, f),
        -0.91,
        air,
      ) - pitch,
  };
}

export function legJoints(P, rear) {
  const hip = rear ? 0.565 : -0.532;
  const kY =
    1.241 +
    P.stretch *
      (-0.523 * cos(P.upper) - (rear ? 0.129 : -0.017) * sin(P.upper));
  const kZ =
    hip +
    P.stretch *
      (-0.523 * sin(P.upper) + (rear ? 0.129 : -0.017) * cos(P.upper));
  const fY = kY + P.stretch * (-0.625 * cos(P.lower) + 0.049 * sin(P.lower));
  const fZ = kZ + P.stretch * (-0.625 * sin(P.lower) - 0.049 * cos(P.lower));
  const kneeY = lerp(kY, fY, rear ? 0.132 : 0.02),
    kneeZ = lerp(kZ, fZ, rear ? 0.132 : 0.02) + (rear ? 0.029 : -0.006);
  const angle = P.hoofAngle;
  const pasternZ = fZ + 0.064 * cos(angle) + 0.155 * sin(angle);
  const pasternY = fY + 0.155 * cos(angle) - 0.064 * sin(angle);
  return { hip, kneeY, kneeZ, fY, fZ, pasternY, pasternZ };
}

// Joint centres in metres. The distal length includes the distance from
// the wrist crease to the centre of the closed hand around the grip.
export const upperArm = 0.298,
  elbowToGrip = 0.307;
export function elbowPoint(side, strike, t, shoulder, hand, elbow, axis, bend) {
  axis.copy(hand).sub(shoulder);
  const requested = axis.length();
  if (requested < 0.00001) axis.set(0, 0, -1);
  else axis.multiplyScalar(1 / requested);
  // Let the last few centimetres of a cross-body cut compress smoothly.
  // Use the same reachable grip for the wrist, weapon and swept hit volumes.
  const limit = upperArm + elbowToGrip - 0.004;
  const reach = limit - 0.04;
  const span =
    requested > reach
      ? reach + 0.04 * Math.tanh((requested - reach) / 0.04)
      : max(0.135, requested);
  if (requested !== span) hand.copy(shoulder).addScaledVector(axis, span);
  const along = (upperArm ** 2 - elbowToGrip ** 2 + span ** 2) / (2 * span);
  const height = Math.sqrt(max(0, upperArm ** 2 - along ** 2));
  bend.set(
    side * (0.48 + 0.15 * strike),
    -0.96 + 0.27 * strike + 0.026 * sin(t),
    0.38,
  );
  bend.addScaledVector(axis, -axis.dot(bend)).normalize();
  elbow
    .copy(shoulder)
    .addScaledVector(axis, along)
    .addScaledVector(bend, height);
}

export function sabreHand(
  point,
  r,
  swipe,
  anticipate,
  elapsed,
  flinch,
  drop = 0,
) {
  point.set(
    0.266 + (r.sign > 0 ? 0.28 : 0.547) * swipe * r.sign,
    0.208 +
      0.243 * anticipate +
      0.171 * swipe +
      0.097 * sm(0.23, 0.295, r.deflected),
    -0.314 - 0.134 * swipe,
  );
  const sweep = sm(0.045, 0.18, elapsed) * sm(0.4, 0.23, elapsed) * (1 - drop);
  point.y += 0.061 * sweep + 0.048 * flinch;
  point.z -= 0.064 * sweep;
  const shock = response(r);
  if (shock && !r.fall) {
    point.y -= shock.wrist;
    point.x += shock.side * shock.wrist * 0.6;
  }
  return sweep;
}

export function shieldHand(leftHand, guard, blocking) {
  leftHand.set(
    -0.179 - 0.226 * blocking,
    0.177 + 0.105 * blocking,
    -0.336 + 0.178 * blocking,
  );
  // Keep the left hand on the handle as the shield clears the shoulder.
  guard.updateMatrix();
  leftHand.lerp(
    leftHand.clone().set(0, 0, -0.112).applyMatrix4(guard.matrix),
    sm(0.21, 0.81, blocking),
  );
}
