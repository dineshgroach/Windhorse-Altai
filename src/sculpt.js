import { legJoints } from "./mount.js";
// Profiles use metres in model space, with the nose towards negative Z.
// Rows give a centre and two radii. Interpolate rings so changes in section
// survive at the silhouette even with a low circumferential vertex count.
import * as T from "three";
import { sm, lerp, clamp } from "./game.js";
const { sin, cos, PI, exp, abs, max, min, hypot } = Math;

function rings(rows, n) {
  const geo = new T.BufferGeometry(),
    indices = [];
  for (let j = 1; j < rows; j++)
    for (let k = 0; k < n; k++) {
      const a = j * n + k,
        b = j * n + ((k + 1) % n);
      indices.push(a - n, b - n, a, b - n, b, a);
    }
  for (let k = 1; k < n - 1; k++) {
    const end = (rows - 1) * n;
    indices.push(0, k + 1, k, end, end + k, end + k + 1);
  }
  geo.setIndex(indices);
  geo.setAttribute(
    "position",
    new T.BufferAttribute(new Float32Array(3 * n * rows), 3),
  );
  return geo;
}

export function loft(rows, n = 20, steps = 3, alongZ = false, sculpt) {
  const count = (rows.length - 1) * steps,
    g = rings(count + 1, n);
  const position = g.attributes.position;
  for (let i = 0; i <= count; i++) {
    const j = min(rows.length - 2, Math.floor(i / steps)),
      t = i / steps - j;
    const a = rows[max(0, j - 1)],
      b = rows[j],
      c = rows[j + 1],
      d = rows[min(rows.length - 1, j + 2)];
    const [x, y, z, w, h] = b.map(
      (v, k) =>
        v +
        0.5 *
          t *
          (c[k] -
            a[k] +
            t *
              (2 * a[k] -
                5 * v +
                4 * c[k] -
                d[k] +
                t * (-a[k] + 3 * v - 3 * c[k] + d[k]))),
    );
    for (let k = 0; k < n; k++) {
      const angle = (2 * PI * k) / n,
        dx = max(0.001, w) * sin(angle),
        dy = max(0.001, h) * cos(angle);
      const pt = new T.Vector3(
        x + dx,
        y + (alongZ ? dy : 0),
        z + (alongZ ? 0 : dy),
      );
      if (sculpt) sculpt(pt, angle, i / count);
      position.setXYZ(i * n + k, pt.x, pt.y, pt.z);
    }
  }
  g.computeVertexNormals();
  return g;
}
export const gauss = (x, y, u, v) => exp(-((x / u) ** 2 + (y / v) ** 2));

export const barrel = loft(
  [
    [0, 1.192, 0.936, 0.036, 0.081],
    [0, 1.175, 0.892, 0.198, 0.202],
    [0, 1.177, 0.795, 0.315, 0.322],
    [0, 1.2, 0.649, 0.344, 0.353],
    [0, 1.188, 0.501, 0.334, 0.357],
    [0, 1.155, 0.312, 0.319, 0.323],
    [0, 1.119, 0.102, 0.335, 0.322],
    [0, 1.101, -0.138, 0.35, 0.365],
    [0, 1.123, -0.37, 0.33, 0.398],
    [0, 1.173, -0.578, 0.316, 0.41],
    [0, 1.183, -0.747, 0.292, 0.345],
    [0, 1.162, -0.855, 0.204, 0.221],
    [0, 1.173, -0.897, 0.026, 0.084],
  ],
  44,
  4,
  true,
  (p, a) => {
    const { x, y, z } = p;
    p.x *=
      1 +
      0.055 * gauss(z - 0.63, y - 1.24, 0.24, 0.17) -
      0.072 * gauss(z - 0.36, y - 1.06, 0.119, 0.164) +
      0.127 * gauss(z + 0.58 - 0.45 * (y - 1.15), y - 1.16, 0.16, 0.32);
    p.y -= 0.033 * gauss(x, z - 0.64, 0.078, 0.235) * sm(1.22, 1.46, y);
    p.z -= 0.026 * gauss(x, y - 1.11, 0.066, 0.25) * sm(-0.61, -0.86, z);
    p.z -= 0.029 * gauss(x, y - 1.19, 0.069, 0.22) * sm(0.69, 0.91, z);
  },
);

export const neckShape = loft(
  [
    [0, 1.015, -0.607, 0.172, 0.147],
    [0, 1.182, -0.614, 0.272, 0.273],
    [0, 1.341, -0.64, 0.277, 0.309],
    [0, 1.485, -0.698, 0.229, 0.326],
    [0, 1.607, -0.792, 0.194, 0.303],
    [0, 1.739, -0.889, 0.147, 0.267],
    [0, 1.846, -0.993, 0.133, 0.216],
    [0, 1.919, -1.076, 0.107, 0.143],
    [0, 1.965, -1.102, 0.045, 0.05],
  ],
  36,
  4,
  false,
  (p) => {
    p.x *=
      1 +
      0.095 * gauss(p.z + 0.83 + (p.y - 1.5) * 0.84, p.y - 1.49, 0.076, 0.268) -
      0.079 * gauss(p.z + 0.71 + (p.y - 1.5) * 0.85, p.y - 1.59, 0.066, 0.24);
  },
);

// A broad cheek and narrow nasal bridge, an inset eye socket with brow bone,
// and soft lip volumes around the bit. Sections run from throat to muzzle.
export const skullShape = loft(
  [
    [0, 1.77, -0.974, 0.041, 0.044],
    [0, 1.761, -1.022, 0.105, 0.148],
    [0, 1.758, -1.105, 0.153, 0.213],
    [0, 1.769, -1.181, 0.164, 0.229],
    [0, 1.765, -1.261, 0.15, 0.212],
    [0, 1.751, -1.329, 0.13, 0.176],
    [0, 1.689, -1.401, 0.099, 0.151],
    [0, 1.601, -1.475, 0.091, 0.132],
    [0, 1.521, -1.552, 0.106, 0.125],
    [0, 1.483, -1.614, 0.122, 0.111],
    [0, 1.473, -1.676, 0.113, 0.089],
    [0, 1.465, -1.719, 0.079, 0.053],
    [0, 1.46, -1.734, 0.027, 0.026],
  ],
  64,
  8,
  true,
  (p) => {
    const { y, z } = p;
    p.x *=
      1 -
      0.087 * gauss(z + 1.305 - 0.61 * (y - 1.72), y - 1.694, 0.041, 0.076) +
      0.09 * gauss(z + 1.353 - 0.69 * (y - 1.72), y - 1.724, 0.023, 0.089) -
      0.064 * gauss(z + 1.21, y - 1.594, 0.044, 0.031) +
      0.064 * gauss(z + 1.671, y - 1.449, 0.051, 0.021) +
      0.096 * gauss(z + 1.155, y - 1.675, 0.115, 0.083) -
      0.114 * gauss(z + 1.272, y - 1.823, 0.049, 0.032) +
      0.095 * gauss(z + 1.257, y - 1.87, 0.061, 0.025) +
      0.051 * gauss(y - 1.47, z + 1.649, 0.051, 0.058);
    p.y -= 0.021 * gauss(z + 1.569, y - 1.391, 0.049, 0.029);
    p.y += 0.019 * gauss(p.x, z + 1.39, 0.032, 0.138) * sm(1.69, 1.808, y);
    p.z += 0.013 * gauss(y - 1.433, z + 1.704, 0.009, 0.049);
  },
);

export const hoofWall = loft(
  [
    [0, -0.059, -0.016, 0.077, 0.087],
    [0, -0.046, -0.016, 0.077, 0.086],
    [0, 0.012, 0.002, 0.067, 0.071],
    [0, 0.043, 0.012, 0.059, 0.059],
    [0, 0.054, 0.014, 0.054, 0.056],
  ],
  22,
  2,
  false,
  (p) => {
    p.y += 0.018 * sm(0.012, 0.066, p.z);
    p.x *= 1 - 0.16 * sm(0, 0.069, p.z);
  },
);

// A continuous skin from the shoulder/hip down to the coronet. A travelling
// frame follows the limb around the carpus, hock and fetlock. Rest-space
// colour and grain move with the skin instead of swimming across the leg.
export function legSkin(rear, side, coat, index) {
  const n = 16;
  // distance along the chain, transverse radius, sagittal radius
  const sections = [
    [-0.44, 0.029, 0.048],
    [-0.313, 0.073, 0.11],
    [-0.14, 0.126, 0.185],
    [0, 0.154, 0.21],
    [0.214, 0.157, 0.206],
    [0.411, 0.131, 0.152],
    [0.545, 0.111, 0.119],
    [0.695, 0.092, 0.098],
    [0.822, 0.069, 0.079],
    [0.938, 0.059, 0.065],
    [0.978, 0.062, 0.068],
    [1, 0.062, 0.069],
    [1.032, 0.06, 0.068],
    [1.078, 0.053, 0.058],
    [1.16, 0.041, 0.045],
    [1.31, 0.032, 0.041],
    [1.49, 0.031, 0.039],
    [1.626, 0.035, 0.042],
    [1.704, 0.047, 0.053],
    [1.762, 0.05, 0.059],
    [1.82, 0.042, 0.046],
    [1.913, 0.036, 0.045],
    [1.972, 0.049, 0.054],
    [2, 0.052, 0.053],
  ];
  const geometry = rings(sections.length, n),
    position = geometry.attributes.position;
  // The cross-section is fixed in local space. Only its centre and direction
  // need updating each frame, even when the hoof changes from lift to contact.
  const offsets = new Float32Array(sections.length * n * 2);
  let cursor = 0;
  const color = [],
    rest = [],
    tint = new T.Color(coat),
    sock = new T.Color(0xddc7a6);
  const white = index === 2 || (index + (rear ? 2 : 0) + side) % 3 === 0;
  const cols = new T.Color(),
    dark = new T.Color(0x211819);
  for (const [t, w, h] of sections)
    for (let j = 0; j < n; j++) {
      const a = (-j * PI * 2) / n;
      const outside =
        side * (0.179 + 0.024 * sin(PI * clamp(t)) - 0.015 * sm(1.32, 2, t));
      const bulge =
        1 +
        0.054 * sin(3 * a + side * t) * sm(1.04, 0.3, t) +
        0.064 * cos(4 * a) * sm(0.93, 1.21, t);
      offsets[cursor++] = outside + w * sin(a) * bulge * (rear ? 1 : 0.92);
      offsets[cursor++] = h * cos(a) * bulge * (rear ? 1.06 : 0.98);
      cols
        .copy(tint)
        .lerp(dark, (index === 2 ? 0.33 : 0.79) * sm(0.37, 1.51, t));
      if (white)
        cols.lerp(
          sock,
          sm(1.47, 1.73, t + 0.062 * sin(3 * a + index) + 0.032 * cos(a * 5)),
        );
      cols.multiplyScalar(
        (0.71 + 0.32 * sm(0.1, -0.18, t) + 0.2 * sm(0.46, 0.82, t)) *
          (0.84 + 0.16 * side * sin(a)),
      );
      color.push(cols.r, cols.g, cols.b);
      rest.push(w * sin(a), 1.24 - t * 0.585, h * cos(a));
    }
  geometry.setAttribute("color", new T.Float32BufferAttribute(color, 3));
  geometry.setAttribute("coatPoint", new T.Float32BufferAttribute(rest, 3));
  position.setUsage(T.DynamicDrawUsage);
  const hip = rear ? 0.565 : -0.532;
  const rows = sections.map(() => new T.Vector2());
  const bends = [1, 1.762].map((u) => sections.findIndex(([t]) => t === u));
  geometry.setAttribute(
    "normal",
    new T.BufferAttribute(
      new Float32Array(n * sections.length * 3),
      3,
    ).setUsage(T.DynamicDrawUsage),
  );
  function pose(P) {
    const { kneeY, kneeZ, fY, fZ, pasternY, pasternZ } = legJoints(P, rear);
    for (let i = 0; i < rows.length; i++) {
      const t = sections[i][0];
      if (t <= 0)
        rows[i].set(1.24 - t * 0.505, hip + (rear ? -0.06 : 0.053) * -t);
      else if (t < 1) {
        const arc = sin(PI * t);
        const u = t * (1.03 - 0.03 * t);
        rows[i].set(
          lerp(1.241, kneeY, u) - arc * (rear ? 0.115 : 0.051),
          lerp(hip, kneeZ, u) + arc * (rear ? -0.135 : 0.055),
        );
      } else if (t < 1.762) {
        const u = (t - 1) / 0.762;
        rows[i].set(lerp(kneeY, pasternY, u), lerp(kneeZ, pasternZ, u));
      } else {
        const u = (t - 1.762) / 0.238;
        rows[i].set(lerp(pasternY, fY, u), lerp(pasternZ, fZ + 0.009, u));
      }
    }
    // Round the hock and pastern through deep flexion. Do not move the hoof.
    for (const j of bends) {
      const p = rows[j],
        a = rows[j - 1],
        b = rows[j + 1];
      p.x = 0.54 * p.x + 0.23 * (a.x + b.x);
      p.y = 0.54 * p.y + 0.23 * (a.y + b.y);
    }
    for (let i = 0; i < rows.length; i++) {
      const center = rows[i];
      // A short span across each bend keeps the skin from folding into
      // a point when the foreleg tucks high underneath the chest.
      const span = Math.abs(sections[i][0] - 1) < 0.09 ? 2 : 1;
      const before = rows[max(0, i - span)],
        after = rows[min(rows.length - 1, i + span)];
      const dy = before.x - after.x,
        dz = before.y - after.y;
      const inv = 1 / max(0.00001, hypot(dy, dz));
      for (let j = 0; j < n; j++) {
        const k = i * n + j,
          depth = offsets[k * 2 + 1] * inv;
        position.setXYZ(
          k,
          offsets[k * 2],
          center.x - depth * dz,
          center.y + depth * dy,
        );
      }
    }
    position.needsUpdate = true;
    geometry.computeVertexNormals();
    return [side * 0.164, fY, fZ];
  }
  geometry.boundingSphere = new T.Sphere(
    new T.Vector3(0.18 * side, 0.74, hip),
    1.68,
  );
  return { geometry, pose };
}
