import * as T from "three";
import { biome, path, rng, sm, snow, Y } from "./game.js";

const { sin, cos, PI, abs, min, max } = Math;
const labels = [
  "Rock ledge",
  "Rock ledge",
  "Mossy outcrop",
  "Fallen pine",
  "Driftwood",
  "Shale ledge",
  "Slate outcrop",
  "Fallen spruce",
  "Snowy outcrop",
];
export const obstacleKind = (s) => labels[biome(s)];

// Both materials use the same lighting as the trail. Deposit snow on shelves,
// expose pale wood at fractures, and let moss collect in humid crevices.
export function obstacleMaterials(tex) {
  const result = {};
  for (const key of ["bark", "stones"]) {
    const m = new T.MeshPhongMaterial({
      map: tex[key],
      normalMap: tex[key + "_n"],
      normalScale: new T.Vector2(0.72, 0.72),
      vertexColors: true,
      side: T.DoubleSide,
      shininess: 16,
      specular: 0x161817,
    });
    m.onBeforeCompile = (sh) => {
      sh.uniforms.surfaceDust = { value: tex.dirt };
      sh.uniforms.surfaceIce = { value: tex.powder };
      sh.vertexShader =
        "attribute vec3 erosion; varying vec3 weathering; varying vec3 localPt; varying float upward;\n" +
        sh.vertexShader.replace(
          "#include <begin_vertex>",
          `
        #include <begin_vertex>
        weathering=erosion; localPt=position; upward=normal.y;`,
        );
      sh.fragmentShader =
        "uniform sampler2D surfaceDust,surfaceIce; varying vec3 weathering; varying vec3 localPt; varying float upward;\n" +
        sh.fragmentShader
          .replace(
            "#include <map_fragment>",
            `
        vec3 grain=texture2D(map,vMapUv).rgb;
        vec2 p=vec2(localPt.x+.34*localPt.y,localPt.z-.79*localPt.y);
        float patchNoise=texture2D(surfaceDust,p*.83).g;
        float speck=texture2D(surfaceDust,p*3.3).g;
        float wear=clamp(.36+3.1*grain.g+.82*grain.r+.38*speck,.39,1.59);
        diffuseColor.rgb*=mix(wear,.84+.43*speck,weathering.z);
        `,
          )
          .replace(
            "#include <color_fragment>",
            `
        #include <color_fragment>
        float growth=smoothstep(.46,.68,patchNoise+.43*speck+.15*upward)*weathering.y;
        diffuseColor.rgb=mix(diffuseColor.rgb, vec3(.18,.226,.065)*wear,growth*.84);
        float cap=smoothstep(.21,.42,upward+.5*patchNoise+.28*speck-.23*sin(p.x*5.4))*weathering.x;
        vec3 ice=texture2D(surfaceIce,p*.72).rgb;
        diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.67,.76,.84)*(.49+.83*ice.g),cap);
        `,
          );
    };
    result[key] = m;
  }
  return result;
}

// The collision plane lies across the course at s. Work in world metres with
// no yaw, so the endpoints remain at the two lane limits even on sharp bends.
export function trailObstacle(s, lane, span) {
  const width = 0.73 * span,
    center = 0.73 * lane,
    level = Y(center, s);
  const region = biome(s),
    frost = snow(s);
  const timber = region === 3 || region === 4 || region === 7;
  const moss = [0, 0.28, 0.82, 0.91, 0.71, 0.08, 0.13, 0, 0][region];
  const random = rng(s * 5781 + 161),
    signed = () => random() * 2 - 1;
  const skew = 0.12 * signed(),
    phase = 6.28 * random();
  const curve = (x) => (skew * x) / width + 0.062 * sin(1.96 * x + phase);
  const p = [],
    uv = [],
    c = [],
    mask = [],
    faces = [];
  const hue = new T.Color();
  function vertex(x, y, z, u, v, tint, value, split = 0) {
    const i = p.length / 3;
    p.push(x, y, z);
    uv.push(u, v);
    hue.set(tint).multiplyScalar(value * (0.37 + 0.63 * sm(-0.053, 0.29, y)));
    c.push(hue.r, hue.g, hue.b);
    mask.push(frost * sm(0.08, 0.32, y), moss * (1 - split), split);
    return i;
  }
  // A broken seam of stone. Adjacent slabs share a dip, with thin, offset
  // strata in the gorge and rounder, deeply buried shoulders in the valley.
  function stone(cx, cz, w, d, h, small = false) {
    const shale = region === 5,
      slate = region >= 6;
    const tint = shale
      ? 0xba7350
      : slate
        ? 0x706966
        : region === 2
          ? 0x807866
          : 0x8f8276;
    const bright = 0.72 + 0.45 * random(),
      rise = 0.15 * signed(),
      dip = 0.13 * sin(phase) + 0.042 * signed();
    const shift = 0.12 * signed();
    const profile = small
      ? [
          [-0.35, 0.96],
          [0.47, 1],
          [0.93, 0.73],
          [1, 0.3],
        ]
      : shale
        ? [
            [-0.23, 1.13],
            [0.35, 1],
            [0.38, 0.86],
            [0.47, 0.96],
            [0.65, 0.94],
            [0.69, 0.83],
            [0.75, 0.91],
            [0.95, 0.82],
            [1, 0.73],
          ]
        : [
            [-0.26, 1.1],
            [0.25, 1.03],
            [0.59, 0.97],
            [0.81, 0.84],
            [0.95, slate ? 0.75 : 0.62],
            [1, slate ? 0.58 : 0.39],
          ];
    const n = small ? 7 : 13,
      ring = [];
    for (let i = 0; i < n; i++) {
      const a = ((i + 0.21 * signed()) * 2 * PI) / n;
      const shape = (x) =>
        Math.sign(x) * abs(x) ** (slate || shale ? 0.59 : 0.81);
      ring.push([
        shape(cos(a)) * (1 + 0.14 * signed()),
        shape(sin(a)) * (1 + 0.15 * signed()),
        0.055 * signed(),
      ]);
    }
    const start = p.length / 3;
    for (const [k, [t, r]] of profile.entries()) {
      const value = bright * (shale && [2, 5].includes(k) ? 0.45 : 1);
      for (let i = 0; i <= n; i++) {
        const [a, b, notch] = ring[i % n];
        const x = cx + w * (r * a + shift * t),
          z = cz + d * r * b + curve(x);
        const y = h * (t + (rise * b + dip * a + notch) * r);
        const j = vertex(x, y, z, (4 * w * i) / n, 0.83 * y, tint, value);
        if (i && k)
          faces.push(j - n - 2, j - 1, j - n - 1, j - n - 1, j - 1, j);
      }
    }
    const top = vertex(
      cx + w * shift,
      h,
      cz + curve(cx),
      2 * w,
      h * 0.98,
      tint,
      bright,
    );
    const last = start + (profile.length - 1) * (n + 1);
    for (let i = 0; i < n; i++) faces.push(top, last + i + 1, last + i);
  }

  // Sweep a tapered trunk and side branches around their centre lines.
  // The last ring fractures lengthwise and the exposed core sits below the bark.
  function wood(points, base, tip, n, steps, tint) {
    const line = new T.CatmullRomCurve3(points.map((p) => new T.Vector3(...p)));
    const axes = line.computeFrenetFrames(steps, false);
    const length = line.getLength(),
      ribs = [];
    for (let i = 0; i < n; i++)
      ribs.push([0.045 * signed(), signed(), signed()]);
    const start = p.length / 3;
    for (let k = 0; k <= steps; k++) {
      const u = k / steps,
        mid = line.getPointAt(u);
      const radius = base + (tip - base) * u;
      for (let i = 0; i <= n; i++) {
        const a = (i / n) * 2 * PI;
        const [flute, first, last] = ribs[i % n];
        const ridges =
          0.047 * sin(a * 7 + 2 * u) + 0.034 * cos(13 * a - u * 3) + flute;
        const r = radius * (1 + ridges + 0.038 * sin(u * 15 + a * 3));
        const fracture = k === 0 ? first : k === steps ? last : 0;
        const point = mid
          .clone()
          .addScaledVector(axes.normals[k], r * cos(a))
          .addScaledVector(axes.binormals[k], r * sin(a))
          .addScaledVector(axes.tangents[k], 0.45 * radius * fracture);
        const { x, y, z } = point;
        const j = vertex(
          x,
          y,
          z,
          (5 * base * i) / n,
          0.76 * u * length,
          tint,
          0.94 + 1.8 * ridges,
        );
        if (k && i)
          faces.push(j - n - 2, j - n - 1, j - 1, j - 1, j - n - 1, j);
      }
    }
    for (const end of [0, 1]) {
      const edge = start + end * steps * (n + 1),
        at = line.getPointAt(end);
      const center = vertex(at.x, at.y, at.z, 0.5, 0.5, 0x885132, 0.87, 1);
      for (let i = 0; i <= n; i++) {
        const k = (edge + i) * 3;
        const j = vertex(
          p[k],
          p[k + 1],
          p[k + 2],
          i / n,
          0.3,
          0xd6a266,
          0.87 + 0.22 * signed(),
          1,
        );
        if (i)
          end ? faces.push(center, j - 1, j) : faces.push(center, j, j - 1);
      }
    }
  }

  if (timber) {
    const dir = random() > 0.5 ? 1 : -1;
    const drift = region === 4;
    const tint = drift ? 0xa18a72 : 0x875b3e;
    const point = (u) => {
      const x = dir * (2 * u - 1) * (width - 0.16);
      return [x, 0.285 + 0.046 * cos(6 * u + phase) + 0.03 * u, curve(x)];
    };
    wood(
      [0, 0.24, 0.57, 0.8, 1].map(point),
      0.36,
      drift ? 0.236 : 0.28,
      32,
      28,
      tint,
    );
    for (let i = 0; i < 8; i++) {
      const u = 0.1 + (0.8 * (i + random())) / 8;
      const [x, y, z] = point(u);
      const h = 0.04 + 0.26 * random(),
        sign = i % 2 ? -1 : 1;
      const offset = dir * (0.12 + 0.18 * random());
      const dx = dir * (0.22 + 0.28 * random());
      const reach = sign * (0.39 + 0.22 * random());
      wood(
        [
          [x, y, z],
          [x + offset, y + h * 0.62, z + 0.25 * sign],
          [x + dx, y + h, z + reach],
        ],
        0.091,
        0.032,
        9,
        5,
        tint,
      );
    }
    // The root plate always stays inside the gameplay extent.
    const [x, y, z] = point(0.026);
    for (let i = 0; i < 7; i++) {
      const a = i * 0.84 + phase;
      const side = cos(a),
        lift = 0.36 * sin(a);
      wood(
        [
          [x, y, z],
          [x - 0.08 * dir, y + lift * 0.8, z + side * 0.34],
          [x + 0.08 * dir, y + lift, z + side * 0.49],
          [x + 0.25 * dir, y + lift - 0.12, z + side * 0.64],
        ],
        0.128,
        0.025,
        8,
        7,
        drift ? 0x816751 : 0x5a3d2e,
      );
    }
  } else {
    const count = Math.round(1.4 * width + random() * 1.5);
    let start = -width;
    for (let j = 0; j < count; j++) {
      const end =
        j === count - 1
          ? width
          : -width + (2 * width * (j + 1 + 0.25 * signed())) / count;
      const x = (start + end) / 2;
      stone(
        x,
        0.08 * signed(),
        (end - start) * 0.58,
        0.38 + 0.21 * random(),
        0.54 + 0.13 * random(),
      );
      start = end;
    }
    for (let j = 0; j < 22; j++) {
      const w = 0.068 + 0.17 * random();
      stone(
        signed() * (width - w),
        (0.36 + 0.33 * random()) * (j % 3 ? 1 : -1),
        w,
        w * (0.55 + 0.52 * random()),
        w * (0.51 + 0.7 * random()),
        true,
      );
    }
  }

  // Normalise the blocking silhouette to the physics dimensions. Conform the
  // base to the actual ground in the lane, including grade and bank camber.
  let left = 0,
    right = 0,
    crest = 0;
  for (let i = 0; i < p.length; i += 3) {
    left = min(left, p[i]);
    right = max(right, p[i]);
    crest = max(crest, p[i + 1]);
  }
  const pathCenter = path(s) + center;
  for (let i = 0; i < p.length; i += 3) {
    const x = (p[i] = width * ((2 * (p[i] - left)) / (right - left) - 1));
    const at = s - p[i + 2];
    const raise = Y(pathCenter + x - path(at), at) - level;
    p[i + 1] = (p[i + 1] * 0.67) / crest + raise;
  }
  const geometry = new T.BufferGeometry();
  for (const [name, data, stride] of [
    ["position", p, 3],
    ["color", c, 3],
    ["uv", uv, 2],
    ["erosion", mask, 3],
  ])
    geometry.setAttribute(name, new T.Float32BufferAttribute(data, stride));
  geometry.setIndex(faces);
  geometry.computeVertexNormals();
  geometry.userData.obstacle = timber ? "bark" : "stones";
  return geometry;
}
