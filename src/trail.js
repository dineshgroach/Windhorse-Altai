// Visual relief around a wandering cart track. The race still samples the
// original, smooth grade. The deepest groove is below the hoof wall.
import { sm, snow, nearbyStream, bankDistance, Y } from "./game.js";
const { sin, cos, abs } = Math;
export function lineOfTravel(s) {
  return (
    0.45 * sin(0.058 * s + 0.71 * sin(s * 0.092)) +
    0.18 * cos(0.143 * s) +
    0.072 * sin(0.39 * s)
  );
}
export function traceSurface(x, s) {
  const y = Y(x, s);
  if (abs(x) > 8) return y;
  const winter = snow(s);
  const w = nearbyStream(s, 13);
  const river = w ? sm(-2.5, -0.08, bankDistance(w, x, s)) : 0;
  const cross = x - lineOfTravel(s);
  const width = 1.18 + 0.14 * cos(s * 0.073) + 0.058 * sin(s * 0.37 + cross);
  const distance = abs(abs(cross) - width);
  const rut = sm(0.43, 0.057, distance);
  const shoulder = sm(2.12, 5.4, abs(cross));
  const humps =
    sin(s * 1.24 + x * 1.8) * 0.43 +
    0.35 * cos(0.49 * s - x * 3.15) +
    0.22 * sin(s * 2.04 + x * 4.7);
  const drift =
    winter *
    shoulder *
    sm(4.9, 6.2, abs(x)) *
    (0.5 + 0.5 * cos(x * 1.3 + s * 0.37));
  const relief =
    (0.006 + 0.014 * shoulder) * humps -
    0.016 * rut +
    0.009 * sm(0.34, 0, abs(0.43 - distance)) +
    0.132 * drift;
  return y + sm(8, 6.75, abs(x)) * relief * (1 - river);
}
