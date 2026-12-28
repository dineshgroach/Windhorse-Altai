import * as T from "three";
import { clamp, lerp, sm, rng } from "./game.js";
import { gauss } from "./sculpt.js";
const { sin, cos, abs, PI, sqrt } = Math;
// Continuous cross sections in metres in the same coordinates as faces.py.
// Keep a dense grid near the eyes and nose. The ears and rear sit under armour.
const profile = [
  [-0.158, 0.022, 0.037, 0.046],
  [-0.151, 0.04, 0.055, 0.038],
  [-0.138, 0.061, 0.07, 0.029],
  [-0.116, 0.081, 0.084, 0.017],
  [-0.092, 0.094, 0.096, 0.009],
  [-0.059, 0.101, 0.105, 0.004],
  [-0.03, 0.109, 0.111, 0],
  [-0.012, 0.111, 0.111, -0.001],
  [0.013, 0.11, 0.109, -0.004],
  [0.047, 0.112, 0.112, -0.006],
  [0.087, 0.104, 0.108, -0.009],
  [0.124, 0.075, 0.083, -0.012],
  [0.146, 0.029, 0.049, -0.015],
  [0.15, 0.003, 0.005, -0.015],
];
// Jaw, nose projection, cheek projection, eye spacing, mouth width and skin.
const faces = [
  [1.02, 0.031, 0.012, 0.041, 0.033, 0xb97950],
  [1, 0.032, 0.009, 0.04, 0.033, 0xb37653],
  [0.87, 0.026, 0.012, 0.042, 0.032, 0xd79870],
  [1.075, 0.035, 0.011, 0.043, 0.035, 0xac7455],
  [1.03, 0.028, 0.009, 0.04, 0.034, 0xcc8962],
  [0.966, 0.033, 0.013, 0.041, 0.032, 0xa66c4c],
];
function mesh(nx, ny, sample) {
  const pos = [],
    color = [],
    idx = [];
  for (let j = 0; j <= ny; j++)
    for (let k = 0; k <= nx; k++) {
      const [x, y, z, c] = sample(k / nx, j / ny),
        a = j * (nx + 1) + k;
      pos.push(x, y, z);
      color.push(c.r, c.g, c.b);
      if (k && j) idx.push(a - nx - 2, a - nx - 1, a, a - nx - 2, a, a - 1);
    }
  const g = new T.BufferGeometry();
  g.setAttribute("position", new T.Float32BufferAttribute(pos, 3));
  g.setAttribute("color", new T.Float32BufferAttribute(color, 3));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}
export function sculptFace(head, i, { G, part, line, cord, oval, bake }) {
  const [jaw, nose, cheek, eye, mouth, tint] = faces[i],
    skin = new T.Color(tint);
  const seed = rng(9107 + i * 73),
    mature = i === 5 || i === 3,
    beard = i !== 2 && i !== 4;
  const hair = i === 5 ? 0x47322a : 0x39261e;
  const base = G(head),
    eyes = G();
  for (const group of [base, eyes]) {
    group.rotation.y = PI;
    group.position.set(0, -0.064, -0.039);
    group.scale.setScalar(0.945);
  }
  const blink = G(eyes, 0, -0.004, 0),
    lids = G(blink, 0, 0.004, 0);
  function slice(y) {
    let k = 1;
    while (k < profile.length - 1 && profile[k][0] < y) k++;
    const a = profile[k - 1],
      b = profile[k],
      t = clamp((y - a[0]) / (b[0] - a[0]));
    // Tangents use the actual vertical spacing of the measurements.
    // Keep the silhouettes smooth across the jaw angle and temples.
    const prev = profile[Math.max(0, k - 2)],
      next = profile[Math.min(profile.length - 1, k + 1)];
    function cubic(j) {
      const m0 = (b[j] - prev[j]) / (b[0] - prev[0]),
        m1 = (next[j] - a[j]) / (next[0] - a[0]);
      return (
        lerp(a[j], b[j], t * t * (3 - 2 * t)) +
        (b[0] - a[0]) * t * (1 - t) * ((1 - t) * m0 - t * m1)
      );
    }
    return [cubic(1) * lerp(1, jaw, sm(-0.047, -0.15, y)), cubic(2), cubic(3)];
  }
  const seam = (x) =>
    -0.083 + 0.0013 * sin(128 * x + i) - 0.003 * (x / mouth) ** 2;
  function relief(x, y) {
    const u = abs(x),
      g = (a, b, c, d) => gauss(u - a, y - b, c, d);
    const fold = 0.019 - 0.48 * (y + 0.055);
    const side = Math.sign(x);
    const jawAngle = (mature ? 0.005 : 0.003) * g(0.074, -0.098, 0.017, 0.024);
    const orbitalRim =
      0.0039 * g(eye + 0.001, -0.021, 0.029, 0.009) -
      (mature ? 0.0031 : 0.0018) * g(eye - 0.002, -0.014, 0.026, 0.0038);
    const expression =
      0.0018 * side * sin(i + 1) * g(0.048, -0.039, 0.037, 0.033) -
      0.0027 * g(mouth, -0.085, 0.006, 0.005) -
      0.0022 * g(0.022, -0.054, 0.0038, 0.008);
    return (
      jawAngle +
      orbitalRim +
      expression +
      cheek * g(0.063, -0.027, 0.034, 0.023) -
      0.0075 * g(0.069, -0.071, 0.024, 0.024) -
      0.012 * g(eye, -0.003, 0.024, 0.014) +
      0.011 * g(0.038, 0.017, 0.038, 0.014) +
      0.004 * g(0.012, 0.011, 0.009, 0.018) +
      0.003 * g(0.081, -0.008, 0.015, 0.018) +
      nose *
        (0.58 * g(0, -0.026, 0.015, 0.043) +
          0.57 * g(0, -0.043, 0.016, 0.015)) +
      0.015 * g(0.016, -0.05, 0.01, 0.009) -
      0.003 * g(0.011, -0.056, 0.005, 0.004) +
      0.0034 * g(0.006, -0.066, 0.004, 0.012) +
      0.004 * g(0, -0.074, 0.036, 0.027) -
      (mature ? 0.0042 : 0.0032) * g(fold, -0.071, 0.004, 0.023) +
      0.004 * g(0.011, seam(x) + 0.004, 0.019, 0.0038) +
      0.006 * g(0.003, seam(x) - 0.005, 0.023, 0.0047) -
      0.0027 * g(0, seam(x), 0.024, 0.0016) -
      0.003 * g(0.003, -0.1, 0.019, 0.007) +
      0.007 * g(0.003, -0.128, 0.033, 0.02)
    );
  }
  function z(x, y) {
    const [w, d, c] = slice(y),
      r = sqrt(Math.max(0, 1 - (x / w) ** 2));
    return c + d * r + relief(x, y) * r;
  }
  const lip = new T.Color(i === 2 ? 0x984c45 : 0x85433a);
  part(
    base,
    mesh(112, 104, (u, v) => {
      const y = lerp(-0.157, 0.149, v),
        [w, d, c] = slice(y);
      const p = 2 * u - 1,
        a = PI * p * (0.39 + 0.61 * p * p),
        x = w * sin(a),
        r = cos(a);
      const q = abs(x),
        g = (a, b, c, d) => gauss(q - a, y - b, c, d);
      const tone = skin
        .clone()
        .multiplyScalar((0.83 + 0.22 * r) * (0.96 + 0.075 * seed()));
      if (r <= 0) return [x, y, c + d * r, tone];
      const socket = g(eye, -0.003, 0.023, 0.014),
        under = g(eye, -0.014, 0.026, 0.005);
      const hot =
        g(0.065, -0.036, 0.031, 0.016) + g(0.006, -0.046, 0.017, 0.012);
      const hollow =
        g(0.014, -0.056, 0.016, 0.005) +
        0.45 * g(0.019 - 0.48 * (y + 0.055), -0.071, 0.004, 0.019);
      tone.multiplyScalar(
        1 - 0.48 * socket - 0.21 * under - 0.48 * hollow + 0.07 * hot,
      );
      const weathered =
        g(0.054, -0.035, 0.049, 0.027) + 0.44 * g(0.011, -0.042, 0.024, 0.031);
      const freckles =
        0.5 + 0.5 * sin(x * 413 + y * 257 + i * 7.3) * cos(y * 438 - 139 * x);
      tone.multiplyScalar(
        1 - 0.14 * weathered * freckles - 0.14 * under - 0.09 * socket,
      );
      tone.r *= 1 + 0.064 * weathered;
      tone.g *= 1 - 0.13 * hot;
      tone.b *= 1 - 0.1 * hot;
      const beardShadow = beard ? g(0.012, -0.113, 0.044, 0.025) : 0;
      const nasolabial = g(0.025 - 0.42 * (y + 0.055), -0.078, 0.007, 0.023);
      const chinFold = g(0.005, -0.102, 0.022, 0.004);
      const crease = 0.008 + 0.002 * sin(218 * x + i);
      const forehead = g(crease, 0.014, 0.0026, 0.019);
      tone.multiplyScalar(
        1 -
          0.16 * nasolabial -
          0.14 * chinFold -
          0.12 * beardShadow -
          (mature ? 0.23 : 0.1) * forehead,
      );
      tone.r *= 1 + 0.04 * sin(51 * x + i) * g(0.055, -0.045, 0.04, 0.034);
      const height = y - seam(x),
        border = height > 0 ? 0.006 + 0.002 * sin(157 * q) : 0.009;
      tone.lerp(
        lip,
        sm(mouth, mouth * 0.54, q) *
          sm(border + 0.002, border - 0.002, abs(height)) *
          (height > 0 ? 0.86 : 0.66),
      );
      tone.multiplyScalar(1 + 0.22 * g(0.006, -0.09, 0.017, 0.002));
      if (mature) {
        const wrinkle = 0.5 + 0.5 * cos(1140 * y + 8 * sin(x * 32));
        tone.multiplyScalar(
          1 -
            0.18 * wrinkle * g(0.071, -0.011, 0.014, 0.013) -
            0.13 * g(eye, -0.021, 0.03, 0.003),
        );
      }
      if (i !== 2)
        tone.multiplyScalar(
          1 -
            (beard ? 0.53 : 0.21) *
              sm(-0.09, -0.138, y - 0.039 * (q / 0.093) ** 2),
        );
      if (beard) {
        const beardEdge =
          -0.113 + 0.038 * sm(0.038, 0.091, q) + 0.003 * sin(328 * x);
        const goatee =
          sm(beardEdge + 0.006, beardEdge - 0.007, y) * sm(0.102, 0.075, q);
        const whiskers =
          g(0.022, -0.07 - 0.016 * (q / 0.041) ** 2, 0.023, 0.007) *
          sm(0.001, 0.007, q);
        tone.lerp(new T.Color(hair), 0.87 * Math.max(goatee, whiskers));
      }
      return [x, y, c + d * r + relief(x, y) * r, tone];
    }),
    tint,
  );
  for (const side of [-1, 1]) {
    function point(x, y, offset = 0.001) {
      return [x * side, y, z(side * x, y) + offset];
    }
    const brow = [],
      upper = [],
      lower = [],
      fold = [],
      lineLip = [];
    const height = i === 2 ? 0.0065 : mature ? 0.0051 : 0.0058;
    const eyeLine = (f) => -0.006 + 0.0037 * f;
    function lens(f, t) {
      const x = eye + 0.02 * (2 * f - 1),
        arc = sin(PI * f) ** 0.83;
      const y = eyeLine(f) + (t > 0 ? height * t : 0.0044 * t) * arc;
      return [
        x * side,
        y,
        z(x * side, y) + 0.0017 + 0.005 * arc * (1 - 0.55 * t * t),
      ];
    }
    // An almond-shaped cornea with clipped iris, tear line and limbal ring.
    part(
      lids,
      mesh(42, 14, (u, v) => {
        const f = side > 0 ? u : 1 - u,
          t = 2 * v - 1,
          P = lens(f, t);
        const rad = Math.hypot(abs(P[0]) - eye + 0.0007, P[1] + 0.003);
        const c = new T.Color(0xcbb5a0).lerp(
          new T.Color(0x251913),
          sm(0.0077, 0.0066, rad),
        );
        // A thin limbal ring and a lighter, radially striated inner iris.
        if (rad < 0.0069) {
          const angle = Math.atan2(P[1] + 0.003, abs(P[0]) - eye + 0.0007);
          const iris = 0.86 + 0.19 * sin(38 * angle) + 0.12 * seed();
          c.lerp(new T.Color(0x603c22), sm(0.0068, 0.0054, rad)).multiplyScalar(
            iris,
          );
        }
        c.lerp(new T.Color(0x130e0c), sm(0.004, 0.0028, rad));
        c.multiplyScalar((0.84 - 0.27 * t) * (0.77 + 0.23 * sin(PI * f)));
        return [...P, c];
      }),
      0x2e2119,
    );
    for (let j = 0; j <= 20; j++) {
      const f = j / 20,
        x = 0.016 + f * 0.056;
      const y =
        0.007 +
        0.009 * sin(2.76 * f) +
        f * 0.006 +
        (i === 2 ? 0.003 : 0) +
        side * 0.0015 * sin(i + f * PI);
      brow.push(point(x, y, 0.002));
      upper.push(lens(f, 1));
      lower.push(lens(f, -1));
      fold.push(
        point(
          eye + 0.02 * (2 * f - 1),
          eyeLine(f) + 0.011 * sin(PI * f),
          0.0006,
        ),
      );
      lineLip.push(point(f * mouth, seam(f * mouth), 0.0034));
    }
    // Narrow tapered lid margins occupy the gap between the exposed eye
    // surface and the socket. Match the upper arc to each rider's eye shape.
    for (const edge of [-1, 1]) {
      const shade = edge > 0 ? 0.68 : 0.91;
      part(
        base,
        mesh(28, 4, (u, v) => {
          const f = side * edge > 0 ? u : 1 - u;
          const [x, y, depth] = lens(f, edge);
          const arc = sin(f * PI);
          const h = y + v * edge * arc * (edge > 0 ? 0.0056 : 0.0048);
          const c = skin.clone().multiplyScalar(shade + 0.18 * sin(PI * v));
          return [
            x,
            h,
            lerp(depth - 0.00026, z(x, h), v) + 0.001 * arc * sin(PI * v),
            c,
          ];
        }),
        tint,
      );
    }
    const glint = lens(0.48 + side * 0.05, 0.37);
    oval(
      lids,
      0xf6e5cc,
      glint[0],
      glint[1],
      glint[2] + 0.0006,
      0.00115,
      0.00085,
      0.0008,
      6,
    );
    cord(lids, 0x2d1b18, upper, 0.00155, 20);
    cord(lids, 0x985c49, lower, 0.00105, 20);
    cord(base, 0x794331, fold, 0.00057, 16);
    for (let j = 0; j < 20; j++)
      line(
        base,
        hair,
        brow[j],
        brow[j + 1],
        (i === 2 ? 0.0016 : 0.0024) * (0.65 + 0.58 * sin((PI * j) / 20)),
        0.0013,
        5,
      );
    for (let j = 0; j < 44; j++) {
      const f = seed(),
        x = 0.016 + f * 0.054,
        y = brow[Math.round(f * 20)][1] - 0.003 + seed() * 0.004;
      line(
        base,
        seed() < 0.26 ? 0x573728 : hair,
        point(x, y, 0.0028),
        point(x + 0.004 + seed() * 0.004, y + 0.006 - 0.004 * f, 0.0028),
        0.00081,
        0.00009,
        4,
      );
    }
    // Warm alar crease, nostril, and the line between the lips.
    const n = point(0.011, -0.055, 0.0018);
    oval(base, 0x49201a, ...n, 0.0041, 0.0019, 0.0022, 6).rotation.z =
      -side * 0.2;
    cord(base, 0x5e2e26, lineLip, 0.0012, 18);
    if (beard) {
      const long = i === 3;
      for (let j = 0; j < 448; j++) {
        const moustache = j < 98,
          f = seed(),
          k = seed();
        const x = moustache ? 0.002 + f * 0.039 : f * 0.082;
        const y = moustache
          ? -0.065 - 0.014 * f * f - 0.006 * k
          : -0.139 + 0.044 * f * f + k * (0.028 + 0.006 * f);
        const length =
          (moustache ? 0.011 : long ? 0.045 : i === 1 ? 0.021 : 0.016) *
          (0.47 + 0.69 * seed()) *
          (1 - 0.36 * f);
        const grey = mature && seed() < 0.1;
        const pt = point(x, y, -0.00045);
        line(
          base,
          grey ? 0x856b5c : seed() < 0.23 ? 0x52382a : hair,
          pt,
          [
            pt[0] + side * (moustache ? 0.008 : -0.005 * f + seed() * 0.002),
            y - length,
            pt[2] + 0.002 - 0.008 * f * seed(),
          ],
          moustache ? 0.00135 : 0.00166,
          0.00014,
          4,
        );
      }
    }
  }
  oval(base, hair, 0, 0.042, -0.052, 0.116, 0.117, 0.084);
  const wet = bake(lids);
  wet.material = wet.material.clone();
  wet.material.shininess = 102;
  wet.material.specular.setHex(0x211b15);
  return (face) => {
    head.add(eyes);
    // The helmet and eyes stay fixed to the skull. Rotate the lower jaw
    // around its hinge, drawing the lower lip and beard with the chin.
    const geometry = face.geometry;
    const pos = geometry.attributes.position;
    const offsets = new Float32Array(3 * pos.count);
    const brace = new Float32Array(3 * pos.count);
    for (let k = 0; k < pos.count; k++) {
      const x = -pos.getX(k) / 0.945,
        y = (pos.getY(k) + 0.064) / 0.945,
        z = -(pos.getZ(k) + 0.039) / 0.945;
      const low = sm(seam(x) + 0.002, seam(x) - 0.004, y);
      const weight = low * sm(-0.049, 0.087, z) * sm(0.107, 0.043, abs(x));
      offsets[3 * k + 1] = -0.016 * weight;
      offsets[3 * k + 2] = 0.004 * weight;
      // Pull the brows inward, raise the cheek pads below the lids
      // and tighten the lip corners without displacing the eyes.
      const front = sm(0.037, 0.087, z);
      const crease = front * gauss(abs(x) - 0.029, y - 0.024, 0.033, 0.016);
      const cheek = front * gauss(abs(x) - 0.051, y + 0.032, 0.031, 0.019);
      const corner = front * gauss(abs(x) - mouth, y + 0.083, 0.015, 0.012);
      brace[3 * k] = Math.sign(x) * (0.0033 * crease - 0.002 * corner);
      brace[3 * k + 1] = -0.006 * crease + 0.005 * cheek - 0.0035 * corner;
      brace[3 * k + 2] = -0.0017 * (cheek + crease);
    }
    geometry.morphTargetsRelative = true;
    geometry.morphAttributes.position = [
      new T.BufferAttribute(offsets, 3),
      new T.BufferAttribute(brace, 3),
    ];
    face.updateMorphTargets();
    const opening = G(eyes);
    oval(opening, 0x35171a, 0, 0, 0, mouth * 0.94, 0.009, 0.003);
    oval(opening, 0xc7aa88, 0, 0.0041, 0.001, mouth * 0.79, 0.0026, 0.0027);
    opening.position.set(0, seam(0), z(0, seam(0)) + 0.0024);
    bake(opening);
    return (time, flinch, drop, strain = 0, voice = 0) => {
      const open = Math.min(
        1,
        (voice + 0.16 * flinch + 0.055 * strain) * (1 - drop),
      );
      face.morphTargetInfluences[0] = clamp(open);
      face.morphTargetInfluences[1] =
        clamp(0.43 * strain + 1.4 * flinch + 0.12 * voice) * (1 - 0.58 * drop);
      opening.visible = open > 0.067;
      opening.scale.y = Math.max(0.01, open);
      opening.position.y = seam(0) - 0.007 * open;
      const phase = (time + i * 0.73) % (3.55 + i * 0.25);
      const shut = Math.max(
        0.065 + 0.045 * sin(time * 2.3 + i),
        sm(0, 0.068, phase) * sm(0.201, 0.078, phase),
        flinch * 0.77,
        0.14 * strain,
        drop,
      );
      blink.scale.y = 1 - 0.948 * shut;
    };
  };
}
