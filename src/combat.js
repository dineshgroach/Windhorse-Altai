// Grip position, blade pitch, arc angle and axial wrist roll in camera space.
// Time in seconds. At contact the cutting edge is out in front of the knuckles.
import { cutDuration, contactTime, clamp } from "./game.js";
const rest = [1, -0.213, -0.661, -0.836, 0.11, -0.34];
const forehand = [
  [0, ...rest],
  [0.078, 1.096, -0.067, -0.565, -0.48, -0.38, -0.66],
  [0.122, 0.985, 0.005, -0.596, -0.465, -0.195, -0.48],
  [contactTime, 0.08, -0.073, -0.772, -0.62, 1.21, 0.35],
  [0.321, -0.437, -0.231, -0.728, -0.448, 1.94, 0.73],
  [0.421, -0.11, -0.295, -0.689, -0.84, 2.05, 0.48],
  [0.551, 0.72, -0.268, -0.641, -1.244, 0.89, -0.11],
  [cutDuration, ...rest],
];
const backhand = [
  [0, ...rest],
  [0.085, 0.174, -0.108, -0.596, -0.55, 1.09, 0.75],
  [0.131, 0.26, -0.06, -0.663, -0.55, 0.83, 0.89],
  [contactTime, 0.675, -0.095, -0.789, -0.72, -0.76, 0.44],
  [0.332, 1.157, -0.202, -0.705, -0.65, -1.27, 0.13],
  [0.475, 1.138, -0.259, -0.597, -1.066, -0.75, -0.53],
  [cutDuration, ...rest],
];

// Monotone cubic segments preserve the speed through contact without overshooting
// the limits of the wrist, or retracing the outward arc during recovery.
function velocity(keys, i, k) {
  if (!i || i === keys.length - 1) return 0;
  const a = keys[i - 1],
    b = keys[i],
    c = keys[i + 1];
  const v = (b[k] - a[k]) / (b[0] - a[0]),
    w = (c[k] - b[k]) / (c[0] - b[0]);
  return v * w > 0 ? (2 * v * w) / (v + w) : 0;
}
export function sampleCut(out, remaining, side) {
  if (!remaining) return out.set(rest);
  const keys = side > 0 ? backhand : forehand;
  const elapsed = cutDuration - remaining;
  let i = 0;
  while (i < keys.length - 2 && elapsed > keys[i + 1][0]) i++;
  const a = keys[i],
    b = keys[i + 1],
    span = b[0] - a[0];
  const t = clamp((elapsed - a[0]) / span),
    u = 1 - t;
  for (let k = 1; k <= 6; k++) {
    out[k - 1] =
      a[k] * u * u * (1 + 2 * t) +
      b[k] * t * t * (1 + 2 * u) +
      span * t * u * (u * velocity(keys, i, k) - t * velocity(keys, i + 1, k));
  }
}
export { recoil } from "./mount.js";
