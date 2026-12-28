import * as T from "three";
import {
  Y,
  path,
  sm,
  rng,
  ford,
  snow,
  wet,
  ground,
  L,
  nearbyStream,
  bankDistance,
  bend,
  storm,
  woods as forest,
  meadow,
  marsh,
} from "./game.js";
import { lineOfTravel, traceSurface } from "./trail.js";
import { shoals } from "./streams.js";
import field from "../assets/wood.json";
const { sin, cos, PI, abs, floor, max, min } = Math,
  R = rng(719),
  tau = 2 * PI;
const C = (x) => new T.Color(x),
  vec = (...a) => new T.Vector3(...a);
const blend = (x, y, t) => x + (y - x) * t;
export { storm };

function surface(v, i, uv, col) {
  const g = new T.BufferGeometry();
  for (const [n, a, k] of [
    ["position", v, 3],
    ["uv", uv, 2],
    ["color", col, 3],
  ])
    if (a) g.setAttribute(n, new T.Float32BufferAttribute(a, k));
  g.setIndex(i);
  g.computeVertexNormals();
  return g;
}
function loud(b, c) {
  let a = C(b).multiplyScalar(c);
  return [a.r, a.g, a.b];
}
function imported([arr, idx], type) {
  let v = [],
    uv = [],
    col = [];
  for (let n = 0; n < arr.length; n += 5) {
    let [x, y, z, a, b] = arr.slice(n, n + 5);
    v.push(x, y, z);
    uv.push(a, b);
    col.push(
      ...loud(
        type === "rocks" ? 0xd1d8d5 : type === "hay" ? 0xc2cf89 : 0x9bbc78,
        type === "rocks"
          ? sm(-0.35, 0.12, y) * 0.58 + 0.44
          : 0.28 + 0.96 * sm(0, 0.85, y),
      ),
    );
  }
  return surface(v, idx, uv, col);
}
// A radial branch skeleton and bent textured sprays for the trees near the shoulders.
function spruce(variant) {
  let v = [],
    i = [],
    uv = [],
    col = [],
    a = 0;
  function off(y) {
    return 0.26 * sin(y * 0.27 + variant) + 0.02 * y * (variant - 1);
  }
  let nodes = [
    [-1, 0.65],
    [0.25, 0.42],
    [0.88, 0.33],
    [4, 0.28],
    [9, 0.193],
    [14, 0.13],
    [20, 0.08],
    [23, 0.05],
    [25, 0.01],
  ];
  let ring = 10;
  for (let [j, [y, w]] of nodes.entries())
    for (let k = 0; k <= ring; k++) {
      let angle = (tau * k) / ring,
        r = w * (1 + 0.067 * cos(5 * angle + 1) + 0.05 * R()),
        b = v.length / 3;
      v.push(off(y) + r * cos(angle), y, r * sin(angle));
      uv.push((k / ring) * 1.52, y * 0.64);
      col.push(...loud(0xa4a1a0, 0.62 + 0.65 * sm(0, 5, y)));
      if (k && j) i.push(b - ring - 2, b - 1, b, b, b - ring - 1, b - ring - 2);
    }
  const bole = surface(v, i, uv, col);
  v = [];
  i = [];
  uv = [];
  col = [];
  function limb(theta, y, len, angle, width, mode) {
    const dx = cos(theta),
      dz = sin(theta),
      base = v.length / 3;
    let tint = 0.49 + R() * 0.52;
    for (let k = 0; k <= 3; k++)
      for (let h of [-1, 1]) {
        let u = k / 3,
          w = width * h,
          dist = u * len;
        let drift = mode ? 0.27 : 1.0;
        v.push(
          off(y) + dx * dist + dz * w * drift,
          y + Math.sin(u * PI) * 0.26 + u * angle + w * (mode ? 0.89 : 0.22),
          dz * dist - dx * w * drift,
        );
        uv.push(u, (h + 1) * 0.5);
        col.push(...loud(0xb6caca, (0.34 + 0.78 * u) * tint));
        if (k && h === 1) {
          let n = base + k * 2;
          i.push(n - 2, n - 1, n, n, n - 1, n + 1);
        }
      }
  }
  for (let j = 0; j < 103; j++) {
    let y =
        (variant === 2 ? 6 : 2.42) +
        (variant === 2 ? 18 : 21.8) * (j / 103) +
        0.49 * R(),
      len = (0.46 + 3.5 * sm(25, 8, y)) * (0.52 + 0.61 * R());
    let theta = (a += 2.39 + R() * 0.64),
      angle = 0.49 - 1.7 * R(),
      width = len * 0.294;
    if (j < 12 && variant === 1) continue;
    limb(theta, y, len, angle, width, 0);
    limb(theta, y, len, angle, width * 0.91, 1);
  }
  return [bole, surface(v, i, uv, col)];
}
function crossed(width, height, layers, offset = 0, bend = 0.04) {
  let v = [],
    uv = [],
    i = [],
    col = [];
  for (let k = 0; k < layers; k++) {
    let a = (k * PI) / layers,
      dx = cos(a),
      dz = sin(a);
    for (let j = 0; j <= 2; j++)
      for (let h of [-1, 1]) {
        let u = j * 0.5,
          x = h * width * 0.5,
          y = height * u + offset,
          z = bend * u;
        v.push(dx * x - dz * z, y, dz * x + dx * z);
        uv.push(h > 0 ? 1 : 0, u);
        col.push(...loud(0xffffff, 0.45 + 0.55 * sm(0.0, 0.64, u)));
        if (j && h > 0) {
          let n = v.length / 3 - 1;
          i.push(n - 3, n - 2, n, n - 3, n, n - 1);
        }
      }
  }
  return surface(v, i, uv, col);
}
function clover() {
  let v = [],
    uv = [],
    c = [],
    i = [];
  for (let k = 0; k < 64; k++) {
    let x = R() - 0.5,
      z = R() - 0.5,
      h = 0.11 + R() * 0.35,
      w = 0.008 + 0.012 * R(),
      n = v.length / 3,
      dx = R() * 0.19;
    v.push(x - w, 0, z, x + w, 0, z + 0.023, x + dx, h, z + 0.06);
    uv.push(0, 0, 1, 0, 0.5, 1);
    c.push(
      ...loud(0x131d09, 1),
      ...loud(0x1b250c, 1),
      ...loud(0xafb54c, 0.52 + 0.62 * R()),
    );
    i.push(n, n + 1, n + 2);
    if (k % 9 === 0) {
      let m = n + 3;
      v.push(
        x + dx - 0.024,
        h,
        z + 0.05,
        x + dx + 0.024,
        h + 0.008,
        z + 0.04,
        x + dx,
        h + 0.043,
        z + 0.056,
        x + dx,
        h,
        z + 0.09,
      );
      uv.push(0, 0, 0, 0, 0, 0, 0, 0);
      for (let u = 0; u < 4; u++)
        c.push(...loud(k % 2 ? 0xffbd28 : 0xfff4c8, 1.1));
      i.push(m, m + 1, m + 2, m + 2, m + 1, m + 3, m, m + 2, m + 3);
    }
  }
  return surface(v, i, uv, c);
}
// Fold each sedge leaf around a raised midrib. The bent tips and
// dark bases hold their volume from the side as a rider passes.
function sedgeClump() {
  const v = [],
    idx = [],
    col = [],
    r = rng(618);
  for (let k = 0; k < 29; k++) {
    const angle = k * 2.4 + r() * 0.25,
      reach = 0.17 + r() * 0.42,
      height = 0.31 + r() * 0.47;
    const w = 0.014 + 0.031 * r(),
      bend = 0.15 + r() * 0.45,
      phi = 0.45 * r();
    const tone = r() < 0.22 ? 0xb09a58 : r() < 0.5 ? 0x738346 : 0x98a95a;
    for (let j = 0; j < 6; j++) {
      const t = j / 5,
        radius = reach * (0.23 + 0.76 * t * t),
        a = angle + phi * t;
      for (let l = -1; l <= 1; l++) {
        const side = w * l * (1 - 0.94 * t * t),
          n = v.length / 3;
        v.push(
          sin(a) * radius + side * cos(a),
          -0.074 +
            height * (1.6 * t - (0.58 + bend) * t * t * t) +
            (!l ? 0.012 : 0),
          cos(a) * radius - side * sin(a),
        );
        col.push(...loud(tone, (0.14 + 0.88 * t) * (!l ? 1.16 : 1)));
        if (j && l !== -1) idx.push(n - 4, n - 3, n, n - 4, n, n - 1);
      }
    }
  }
  return surface(v, idx, null, col);
}
// Shallow, widening roots connect near trunks to the irregular bank.
function rootFan() {
  const v = [],
    uv = [],
    col = [],
    idx = [],
    r = rng(431);
  for (let j = 0; j < 7; j++) {
    const a = j * 0.898,
      b = 0.7 + r() * 0.68;
    for (let k = 0; k <= 6; k++) {
      const t = k / 6,
        d = b * (t + 0.12),
        theta = a + 0.17 * sin(7 * t + j);
      for (let n = 0; n <= 6; n++) {
        const rad = (n * PI) / 3,
          width = (1 - t * 0.93) * (0.129 + 0.047 * cos(a));
        const x = d * sin(theta) + width * cos(rad) * cos(theta),
          z = d * cos(theta) - width * cos(rad) * sin(theta);
        const u = v.length / 3;
        v.push(x, 0.54 * (1 - t) ** 4 - 0.23 * t + width * 1.61 * sin(rad), z);
        uv.push(n / 6, t);
        col.push(...loud(0xad9982, 0.63 + 0.24 * sin(rad)));
        if (k && n) idx.push(u - 8, u - 7, u, u - 8, u, u - 1);
      }
    }
  }
  return surface(v, idx, uv, col);
}
export function wilds(scene, TEX) {
  const pale = new T.Color(0xffffff);
  const batches = new Map(),
    all = [];
  let unit = new T.Object3D(),
    probe = new T.Vector3();
  function track(geo, m, far, shadow = true) {
    return { geo, m, far, shadow };
  }
  function scatter(type, x, s, scale, theta, dy = 0, hue = pale, tilt = 0) {
    const isTree =
      silhouettes.includes(type) ||
      type === far ||
      type === snowy ||
      trunks.some((pair) => pair.includes(type));
    if (isTree && (s < 1125 || s > 3259)) return;
    if (marsh(s) > 0.02) {
      // Trees follow the boundary of the floodplain. Keep low bars open.
      const limit =
        marsh(s) *
        (26 + 11 * sin(0.049 * s + Math.sign(x) * 1.78) + 4 * sin(0.33 * s));
      if ((isTree || type === cliff || type === timber) && abs(x) < limit + 6)
        return;
      if ((type === fern || bushes.includes(type)) && abs(x) < limit) return;
      if (type === cliff || isTree || boulders.includes(type)) {
        if (Y(x, s) < -0.34) return;
      }
    }
    const stream = nearbyStream(s, 12);
    if (
      stream &&
      !boulders.includes(type) &&
      type !== small &&
      bankDistance(stream, x, s) > -1.2
    )
      return;
    let z = floor(s / 38) * 38;
    if (!batches.has(z)) batches.set(z, new Map());
    let batch = batches.get(z);
    if (!batch.has(type)) batch.set(type, []);
    unit.position.set(path(s) + x, Y(x, s) + dy, -s);
    if (type === small) unit.position.y = traceSurface(x, s) + dy;
    unit.rotation.set(tilt * 0.42, theta, tilt, "YXZ");
    if (Array.isArray(scale)) unit.scale.set(...scale);
    else unit.scale.setScalar(scale);
    if (isTree) {
      const patch = sin(0.192 * s + 0.53 * x),
        seed = cos(x * 69.1 + s * 1.891);
      const width = 0.89 + 0.24 * patch + 0.13 * seed;
      unit.scale.multiply(
        vec(
          width,
          0.95 - 0.12 * patch + 0.18 * seed,
          width * (0.92 + 0.15 * seed),
        ),
      );
      hue = hue
        .clone()
        .lerp(C(seed < 0 ? 0xab9874 : 0x99b2a5), 0.22 + 0.22 * patch);
    }
    if (type === cliff) {
      // Bury the base and vary strata inclination independently of width.
      const strata = cos(s * 3.27 + x * 1.47);
      unit.scale.y *= 0.74 + 0.23 * strata;
      unit.scale.z *= 0.82 + 0.18 * sin(s * 12.17);
      unit.rotation.x += 0.17 * strata;
      dy -= unit.scale.y * 0.16;
      unit.position.y -= unit.scale.y * 0.16;
    }
    unit.updateMatrix();
    if (type === roots) {
      // Shear the radial roots down the local gradient, including the
      // contribution of the trail bend to the world-space slope.
      const a = unit.matrix.elements;
      const slope = (Y(x + 0.55, s) - Y(x - 0.55, s)) / 1.1;
      const along =
        Y(x + path(s) - path(s - 0.5), s - 0.5) -
        Y(x + path(s) - path(s + 0.5), s + 0.5);
      a[1] += slope * a[0] + along * a[2];
      a[9] += slope * a[8] + along * a[10];
    }
    // Check the edge of the rotated outcrop against the bend at each vertex.
    // A radius check at the centre alone can leave an overhang across a rail.
    if (type === cliff || type === timber) {
      let dir = Math.sign(x),
        margin = type === cliff ? 6.9 : 5.85,
        shift = 0;
      const vertices = type.geo.attributes.position;
      for (let k = 0; k < vertices.count; k++) {
        probe.fromBufferAttribute(vertices, k).applyMatrix4(unit.matrix);
        shift = max(shift, margin - dir * (probe.x - path(-probe.z)));
      }
      if (shift > 0) {
        x += dir * shift;
        unit.position.set(path(s) + x, Y(x, s) + dy, -s);
        unit.updateMatrix();
      }
    }
    batch.get(type).push([unit.matrix.clone(), hue]);
  }
  function mat(key, norm = false, alpha = false) {
    let m = new T.MeshLambertMaterial({
      vertexColors: true,
      map: TEX[key] || null,
      side: T.DoubleSide,
      alphaTest: alpha ? 0.37 : 0,
    });
    if (norm) {
      m.normalMap = TEX[key + "_n"];
      m.normalScale.set(0.8, 0.8);
    }
    return m;
  }
  let wood = mat("bark", true),
    foliage = mat("needles", false, true),
    trunks = [];
  let bushMat = mat("brush", false, true);
  let twigMat = new T.MeshBasicMaterial({
    map: TEX.spruce,
    alphaTest: 0.36,
    vertexColors: true,
    side: T.DoubleSide,
  });
  let icyMat = twigMat.clone();
  icyMat.map = TEX.winterfir;
  // Keep the inexpensive crowns on the same horizon as the terrain.
  const skyline = 389;
  let snowy = track(crossed(9.9, 24, 2, -0.56), icyMat, skyline, false),
    far = track(crossed(10.7, 24, 2, -0.55), twigMat, skyline, false);
  const silhouettes = [
    track(far.geo, twigMat.clone(), skyline, false),
    track(snowy.geo, icyMat.clone(), skyline, false),
  ];
  for (let k = 0; k < 3; k++) {
    let [t, b] = spruce(k);
    trunks.push([track(t, wood, 130), track(b, foliage, 130, true)]);
  }
  // Nearby winter branches keep the same radial geometry as living pines.
  // Raised boughs trap a broken layer of snow, lower needles stay dark.
  foliage.onBeforeCompile = (sh) => {
    sh.vertexShader =
      "varying vec3 spray;varying float winter;\n" +
      sh.vertexShader.replace(
        "#include <begin_vertex>",
        `#include <begin_vertex>
      spray=position;
      winter=smoothstep(2662.,2932.,-instanceMatrix[3].z)*(.87+.13*sin(dot(instanceMatrix[3].xz,vec2(.46,1.62))));
    `,
      );
    sh.fragmentShader =
      "varying vec3 spray;varying float winter;\n" +
      sh.fragmentShader.replace(
        "#include <opaque_fragment>",
        `
    float cover=sin(dot(spray,vec3(4.,2.,3.)))+.53*cos(spray.z*6.8-spray.x*4.3);
    float snowWeight=smoothstep(.49,1.11,vMapUv.y+.21*cover+.13*vMapUv.x);
    vec3 powder=mix(vec3(.106,.143,.187),vec3(.73,.77,.82),clamp(.27+.52*vMapUv.x+.19*cover,.0,1.));
    powder*=.75+.28*smoothstep(.035,.32,outgoingLight.g);
    outgoingLight=mix(outgoingLight,powder,winter*snowWeight);
    #include <opaque_fragment>`,
      );
  };
  foliage.emissiveMap = TEX.needles;
  foliage.emissive.set(0x777b80);
  bushMat.emissiveMap = TEX.brush;
  bushMat.emissive.set(0x6f716f);
  const roots = track(rootFan(), wood.clone(), 45, false),
    sedge = track(sedgeClump(), mat(null), 88, false);
  let boulders = field.rocks.map((a) =>
    track(imported(a, "rocks"), mat("stones", true), 205),
  );
  const flake = new T.IcosahedronGeometry(0.5, 0),
    points = flake.attributes.position,
    tones = [];
  for (let i = 0; i < points.count; i++) {
    const x = points.getX(i),
      y = points.getY(i),
      z = points.getZ(i);
    points.setXYZ(
      i,
      x * (1 + 0.2 * cos(y * 12 + z * 7)),
      y * 0.76,
      z * 0.91 + 0.2 * x,
    );
    const shade = sm(-0.36, 0.23, y) * 0.97 + 0.24;
    tones.push(shade, shade, shade);
  }
  flake.setAttribute("color", new T.Float32BufferAttribute(tones, 3));
  flake.computeVertexNormals();
  let small = track(
    flake,
    new T.MeshLambertMaterial({ color: 0xf1eee8, vertexColors: true }),
    46,
    false,
  );
  let fern = track(crossed(2.27, 0.86, 3, -0.065, 0.09), bushMat, 86, false);
  let bushes = field.leaves.map((a) =>
    track(imported(a, "leaf"), mat("leaves"), 51, false),
  );
  let blooms = track(clover(), mat(null), 39, false);
  let turf = track(imported(field.hay[0], "hay"), mat("hay"), 34, false);
  let cliffGeo = new T.IcosahedronGeometry(1, 11),
    p = cliffGeo.attributes.position,
    cc = [];
  for (let j = 0; j < p.count; j++) {
    let x = p.getX(j),
      y = p.getY(j),
      z = p.getZ(j),
      b =
        1 +
        0.148 * sin(x * 6 + y * 3.9 - z * 5) * sin(y * 9 + x + z * 4) +
        0.048 * cos(14 * y + 3 * x) +
        0.036 * sin(x * 18 + z * 9 + y * 4) * cos(z * 17 - x * 5 + y * 9);
    p.setXYZ(
      j,
      x * b,
      y * (0.51 + 0.49 * b) + 0.04 * sin(z * 8 + x * 2),
      z * b,
    );
    cc.push(...loud(0xc2c6cb, 0.39 + sm(-0.64, 0.78, y) * 0.64));
  }
  cliffGeo.computeVertexNormals();
  cliffGeo.setAttribute("color", new T.Float32BufferAttribute(cc, 3));
  let cliffMat = mat("cliff", true);
  cliffMat.map.repeat.set(4, 3);
  cliffMat.normalMap.repeat.set(4, 3);
  let cliff = track(cliffGeo, cliffMat, 365);

  // Snow gathers on upward-facing facets. Embed it in the same geometry
  // as the stone to avoid floating caps on tilted boulders.
  for (const item of [...boulders, cliff]) {
    const material = item.m;
    material.onBeforeCompile = (sh) => {
      sh.uniforms.snowpack = { value: TEX.powder };
      sh.vertexShader =
        "varying vec3 outcrop;\n" +
        sh.vertexShader.replace(
          "#include <begin_vertex>",
          "#include <begin_vertex>\n outcrop=(modelMatrix*instanceMatrix*vec4(position,1.)).xyz;",
        );
      sh.fragmentShader =
        "uniform sampler2D snowpack;varying vec3 outcrop;\n" +
        sh.fragmentShader.replace(
          "#include <normal_fragment_maps>",
          `#include <normal_fragment_maps>
        vec3 nRock=normalize(vNormal)*mat3(viewMatrix);
        vec3 windblown=texture2D(snowpack,outcrop.xz*.39).rgb;
        float lift=dot(nRock,normalize(vec3(.14,1.,.08)))+.15*(windblown.g-.52);
        float damp=smoothstep(1110.,1238.,-outcrop.z)*(1.-smoothstep(2325.,2535.,-outcrop.z));
        float cover=smoothstep(.38,.89,lift+.4*windblown.g+.14*sin(outcrop.x*2.7+outcrop.y*4.));
        float strata=outcrop.y*2.83+outcrop.x*.51+outcrop.z*.47+.54*windblown.g;
        float fissure=smoothstep(.76,.995,sin(strata*3.9))*smoothstep(.21,.82,windblown.g);
        vec3 seams=texture2D(map,vec2(.157*(outcrop.x+outcrop.z),.28*strata)).rgb;
        diffuseColor.rgb=mix(diffuseColor.rgb,seams*vec3(.71,.64,.57),.21+.26*abs(nRock.y));
        diffuseColor.rgb*=1.-fissure*.52;
        float hue=dot(diffuseColor.rgb,vec3(.31,.56,.13));
        vec3 granite=mix(diffuseColor.rgb,vec3(hue)*vec3(.82,.93,.97),.44);
        vec3 moss=vec3(.065,.086,.036)*(.37+1.32*windblown.g);
        diffuseColor.rgb=mix(diffuseColor.rgb,mix(granite,moss,.73*cover),damp);
        float mantle=smoothstep(2640.,2940.,-outcrop.z)*smoothstep(.32,.75,lift);
        diffuseColor.rgb=mix(diffuseColor.rgb,mix(vec3(.51,.61,.77),vec3(.88,.9,.95),windblown.g),mantle);
        normal=normalize(mix(normal,normalize(vNormal),.81*mantle));`,
        );
    };
  }
  let logMat = mat("bark", true);
  let logGeo = new T.CylinderGeometry(0.17, 0.27, 5.41, 10, 1);
  logGeo.rotateZ(PI * 0.5);
  logGeo.setAttribute(
    "color",
    new T.Float32BufferAttribute(
      Array(logGeo.attributes.position.count * 3).fill(0.61),
      3,
    ),
  );
  let timber = track(logGeo, logMat, 56);
  const choose = (list) => list[floor(list.length * R())];
  for (let side of [-1, 1]) {
    for (let s = -5; s < L + 115; s += 1.07) {
      let rain = forest(s),
        ice = snow(s),
        brook = ford(s),
        dense = sm(885, 1125, s) * sm(3322, 3112, s),
        d = side;
      let grass = meadow(s),
        gorge = sm(2040, 2250, s) * sm(2565, 2460, s),
        snowline = sm(2505, 2828, s);
      let x = side * (5.12 + 0.38 * sin(s * 0.214) + R() * 0.49);
      if (!wet(s)) {
        for (let j = 0; j < 4; j++) {
          let u = R(),
            xs = x + d * R() ** 2 * 5.46,
            sz = 0.46 + R() * 0.89;
          if (
            R() > ice * 0.995 + 0.83 * gorge &&
            (grass < 0.2 || sin(xs * 1.93 + s * 0.44) + cos(0.15 * s) > 1.06)
          )
            scatter(
              blooms,
              xs,
              s + u,
              grass > 0.2 ? sz * 0.65 : sz,
              R() * tau,
              -0.059,
              C(0xffffff).multiplyScalar(1 - rain * 0.62),
            );
          if (j < 3 && R() > ice + gorge * 0.68 && (grass < 0.2 || j === 0))
            scatter(
              turf,
              xs,
              s + 0.36 + R(),
              0.24 + R() * 0.35,
              R() * tau,
              -0.059,
            );
        }
        if (R() > 0.083 + gorge * 0.79 && ice < 0.8 && dense > 0.2) {
          let z = s + R(),
            b = side * (5.57 + R() ** 2 * 6.1);
          scatter(
            fern,
            b,
            z,
            0.71 + R() * (0.48 + rain * 1.12),
            R() * tau,
            -0.089,
            C(sin(s * 1.74) > 0.24 ? 0xcbded5 : 0xf5edd4).multiplyScalar(
              0.91 + R() * 1.32,
            ),
          );
          if (R() < 0.36)
            scatter(
              choose(bushes),
              b + side * 0.91,
              z,
              0.48 + R() * 1.49,
              R() * tau,
              -0.13,
            );
        }
        for (let j = 0; j < 7; j++) {
          let xs = side * (2.2 + R() * 4.3),
            k = 0.021 + R() ** 3 * 0.148;
          scatter(
            small,
            xs,
            s + R(),
            [k, k * 0.48, k * 0.86],
            R() * tau,
            -k * 0.094,
            C(0x9d8977).multiplyScalar(0.42 + R() * 0.67),
          );
        }
      }
      if (R() < 0.71 * dense + 0.09 + gorge * 0.21) {
        let k = 0.15 + R() ** 2 * 2.28,
          b = d * (6.1 + R() * 4.71 + k * 0.4);
        scatter(
          choose(boulders),
          b,
          s,
          [k, k * (0.68 + R() * 0.42), k * 1.35],
          R() * tau,
          -k * 0.073,
          ice > 0.47 ? C(0xbbcce2) : C(0xe2e3d0),
          R() * 0.36,
        );
      }
      if (R() < (0.19 + 0.49 * gorge) * dense && s < 2625) {
        let xs = side * (13 + R() * 11),
          h = 2 + R() ** 2 * 7.6;
        scatter(
          cliff,
          xs,
          s,
          [h * 0.71, h * (0.71 + 0.37 * rain), h * 1.15],
          R() * tau,
          -h * 0.12,
          C(0xc1c7c5).lerp(C(0xf1a575), gorge),
          R() * 0.63,
        );
      }
      if (R() < 0.066 * dense && rain > 0.4)
        scatter(
          timber,
          d * (8 + 4 * R()),
          s,
          1.1 + R() * 0.52,
          1.06 + R(),
          0.17,
          pale,
          R() * 0.32 - 0.16,
        );
      if (
        !wet(s) &&
        R() < (0.036 + 0.618 * rain + 0.27 * ice + 0.08 * snowline) * dense
      ) {
        // Broader snow-laden boughs need clearance for side-on guards.
        let xs = d * (7.37 + ice * 1.94 + R() ** 2 * 10.5),
          pair = choose(trunks),
          k = 0.67 + 0.57 * R(),
          tilt = 0.075 * (R() - 0.5);
        let ang = R() * tau;
        // The same tree exists at both levels of detail. These crossed
        // crowns share scale, lean, and position with the bark and branches.
        scatter(
          silhouettes[+(s > 2790)],
          xs,
          s,
          k,
          ang,
          -0.28,
          C(s > 2790 ? 0xe1e9ed : 0x8b9a94),
          tilt,
        );
        scatter(pair[0], xs, s, k, ang, -0.28, pale, tilt);
        scatter(pair[1], xs, s, k, ang, -0.28, pale, tilt);
        if (s > 1125 && s < 2408 && marsh(s) < 0.13)
          scatter(roots, xs, s, k, ang, 0.015, pale, tilt);
      }
      for (let rep = 0; rep < 3; rep++) {
        let xs = d * (13 + R() * 54),
          cold = s > 2790;
        if (
          R() <
          ((0.07 + rain * 0.87 + ice * 0.68) * dense + 0.016) *
            (1 - 0.74 * brook)
        ) {
          let sz = 0.46 + R() * 0.73;
          scatter(
            cold ? snowy : far,
            xs,
            s + R(),
            [sz * (0.76 + R() * 0.63), sz, sz],
            R() * tau,
            -1.4,
            C(cold ? 0xfaeff0 : 0x7b9398).multiplyScalar(0.66 + R() * 0.56),
          );
        }
      }
    }
  }
  // Interlock the thin exposed banks with groups of weathered stone,
  // grasses and low foliage. Keep the racing line and deep channels open.
  const eddy = rng(12197);
  for (const side of [-1, 1])
    for (let z = 1162; z < 2558; z += 0.9 + eddy() * 1.66) {
      const wetland = marsh(z),
        base = 5.62 + eddy() ** 2 * (wetland > 0 ? 9 : 13);
      const verge = sm(2558, 2355, z) * sm(1162, 1252, z);
      const shelf = Y(side * base, z) - ground(z);
      if (shelf < -0.56 || wet(z)) continue;
      const outcrop = 0.36 + eddy() ** 2 * 1.46;
      const green = eddy() > 0.47;
      for (let j = 0; j < 7; j++) {
        const s = z + eddy() * 3.8,
          x = side * (base + eddy() * 2.75);
        if (Y(x, s) < -0.59 || wet(s)) continue;
        const size = outcrop * (0.2 + eddy() ** 2 * 0.74);
        const rock = boulders[floor(eddy() * boulders.length)];
        if (j < 4 || !green)
          scatter(
            rock,
            x,
            s,
            [size * 1.42, size * 0.86, size * 1.23],
            eddy() * tau,
            -size * 0.105,
            C(0xc4c6b7),
            side * 0.38 * eddy(),
          );
        if (eddy() < verge * 0.94)
          scatter(
            sedge,
            x,
            s,
            (0.62 + eddy() * 1.06) * (green ? 1 : 0.67),
            eddy() * tau,
            -0.026,
            C(0xffedd1).lerp(C(0xadbb95), storm(s)),
            0.13 * eddy(),
          );
        if (green && j === 4 && eddy() < verge)
          scatter(
            bushes[floor(eddy() * bushes.length)],
            x,
            s,
            1.24 + eddy(),
            eddy() * tau,
            -0.17,
          );
      }
      const s = z + eddy(),
        x = side * (4.93 + eddy() ** 2 * 2.17);
      if (eddy() < verge && Y(x, s) > -0.56)
        scatter(sedge, x, s, 0.74 + eddy() * 0.53, eddy() * tau, -0.025);
      if (z > 2048 && eddy() < 0.41) {
        const k = 0.63 + eddy() * 0.54,
          x = side * (9 + eddy() * 7.2),
          pair = trunks[floor(eddy() * 3)],
          theta = eddy() * tau;
        scatter(pair[0], x, z, k, theta, -0.25);
        scatter(pair[1], x, z, k, theta, -0.25);
        if (marsh(z) < 0.1) scatter(roots, x, z, k, theta);
      }
    }
  // Talus at the tree line, including the further side of the side channels.
  // Use a separate seed to keep placements in the rest of the race unchanged.
  const strand = rng(22772);
  for (const side of [-1, 1]) {
    for (let z = 1155; z < 2498; z += 2 + strand() * 3) {
      const width = marsh(z),
        cx = side * (8 + strand() * 11 + width * (11 + strand() * 19));
      const crown = 1.38 + strand() * 2.62;
      for (let k = 0; k < 12; k++) {
        const s = z + strand() * 6,
          x = cx + side * (strand() - 0.5) * 6;
        const h = Y(x, s),
          b = crown * (0.08 + strand() ** 2 * 0.74);
        if (abs(x) < 6.21 + b || wet(s) || h < -0.36) continue;
        const slope = Y(x + 0.5, s) - Y(x - 0.5, s);
        const ang = Math.atan(slope);
        const rock = boulders[floor(strand() * boulders.length)];
        scatter(
          rock,
          x,
          s,
          [b * 1.4, b * (0.82 + strand() * 0.43), b * 1.51],
          strand() * tau,
          -0.07 * b,
          C(0xb7bea8),
          ang * 0.48,
        );
        if (k % 2 === 0) {
          scatter(
            fern,
            x,
            s,
            0.86 + strand() * 1.25,
            strand() * tau,
            -0.1,
            C(0xb8c4a3),
            ang * 0.3,
          );
          scatter(
            sedge,
            x - 0.4 * side,
            s + 0.5,
            0.82 + strand(),
            strand() * tau,
            -0.083,
            C(0x93a377),
            ang * 0.43,
          );
        }
      }
    }
  }
  const copse = rng(1249);
  // Drifted gravel, broken pieces at the edges and islands of short grass.
  // Shared buffers are culled with the other plants, with no new shadow pass.
  const seed = rng(73841);
  for (let s = -2; s < L + 56; s += 0.34 + seed() * 0.81) {
    const side = seed() < 0.5 ? 1 : -1;
    const mid = seed() < 0.27;
    const x =
      lineOfTravel(s) +
      (mid ? (seed() - 0.5) * 1.54 : side * (1.88 + 2.72 * seed()));
    const w = snow(s),
      thaw = wet(s);
    const group = 2 + Math.floor(9 * seed());
    for (let j = 0; j < group; j++) {
      const px = x + (seed() - 0.5) * 1.29,
        z = s + seed() * 1.8;
      const k = 0.046 + seed() ** 2.7 * (mid ? 0.104 : 0.237);
      const tone =
        seed() < 0.42 ? 0x908071 : seed() < 0.67 ? 0xc4ad91 : 0x706860;
      const hue = C(tone)
        .lerp(C(0xe2e8f2), w * (0.27 + 0.69 * seed()))
        .multiplyScalar(0.54 + seed() * 0.62);
      scatter(
        small,
        px,
        z,
        [k * 1.27, k * (0.38 + seed() * 0.57), k],
        seed() * tau,
        -k * 0.018,
        hue,
        0.61 * seed(),
      );
    }
    if (!thaw && w < 0.4 && seed() < 0.52)
      scatter(
        turf,
        x,
        s,
        [0.27 + seed() * 0.42, mid ? 0.125 : 0.23 + seed() * 0.21, 0.41],
        seed() * tau,
        -0.023,
        C(seed() < 0.4 ? 0xb8b683 : 0x9ab57e),
      );
  }
  // Young, uneven stands at the forest edge, with quiet spaces between stands.
  for (let z = 1136; z < 3236; z += 5 + seed() * 15) {
    if (marsh(z) > 0.13 || wet(z) || sin(z * 0.074) < -0.25) continue;
    const d = seed() < 0.5 ? -1 : 1,
      x = d * (6.83 + seed() * 4.8);
    for (let j = 0; j < 3; j++) {
      const s = z + seed() * 4.5,
        dx = x + d * seed() * 3.2,
        sz = 0.115 + 0.29 * seed(),
        turn = seed() * tau;
      const pair = trunks[floor(seed() * trunks.length)];
      const tint = C(seed() < 0.5 ? 0xc7bf95 : 0x8aa7a0);
      for (const type of pair)
        scatter(type, dx, s, sz, turn, -0.075, tint, 0.095);
    }
  }
  // Scattered scree follows the shoulders of the valley in small groups.
  for (let s = 472; s < 1058; s += 4 + copse() * 16) {
    const side = copse() > 0.5 ? -1 : 1;
    const x = side * (11 + copse() * 34);
    for (let j = 0; j < 10; j++) {
      const size = 0.24 + copse() ** 2 * 2.36;
      scatter(
        boulders[floor(copse() * boulders.length)],
        x + copse() * 7,
        s + copse() * 9,
        [size * 1.41, size * 0.72, size],
        copse() * tau,
        -size * 0.07,
        C(0xbbb99b),
        copse() * 0.4,
      );
    }
  }
  // Fractured dark moraine along the exposed flanks.
  for (let z = 2460; z < L - 65; z += 4 + copse() * 9) {
    const side = copse() > 0.5 ? 1 : -1;
    const x = side * (11 + copse() * 23),
      scale = 1 + copse() * 4.6;
    for (let k = 0; k < 17; k++) {
      const b = scale * (0.12 + copse() ** 2);
      const dx = x + (copse() - 0.5) * 12,
        dist = z + copse() * 13;
      if (abs(dx) < 7 + b) continue;
      scatter(
        choose(boulders),
        dx,
        dist,
        [b * 1.37, b * (0.63 + copse() * 0.64), b * 1.5],
        copse() * 1.34,
        -b * 0.14,
        C(0xb2bdd0),
        side * (0.24 + 0.45 * copse()),
      );
    }
  }
  for (let s = 3180; s < L - 55; s += 3.33)
    for (let side of [-1, 1]) {
      const x = side * (6.71 + copse() * 12.4),
        k = 0.52 + copse() ** 2 * 2.57;
      scatter(
        choose(boulders),
        x,
        s,
        [k, k * 0.95, k * 1.32],
        copse() * tau,
        -k * 0.13,
        C(0xbbb5c5),
      );
      for (let j = 0; j < 9; j++) {
        const chip = 0.1 + copse() ** 2 * 0.64;
        scatter(
          choose(boulders),
          x + side * copse() * 4,
          s + copse() * 4,
          [chip * 1.47, chip * 0.61, chip],
          copse() * tau,
          -chip * 0.11,
          C(0xaaa8ac),
          copse() * 0.63,
        );
      }
    }
  // Keep the ford open between irregular banks of wet stone.
  const bank = rng(815);
  for (const [w, stones] of shoals) {
    for (const { x, s, size } of stones) {
      scatter(
        boulders[Math.floor(bank() * boulders.length)],
        x,
        s,
        [size * 1.08, size * (0.59 + 0.29 * bank()), size * 1.19],
        bank() * tau,
        0.15 * size,
        C(0xaab2ac),
        0.18 * bank(),
      );
    }
    for (const edge of [w.a, w.b])
      for (let i = 0; i < 280; i++) {
        const x = (bank() - 0.5) * 24;
        const k = (0.027 + 0.21 * bank() ** 2) * (Math.abs(x) < 3.8 ? 0.43 : 1);
        const s = edge + bend(w, x, edge === w.b) + bank() * 3 - 1.5;
        scatter(
          small,
          x,
          s,
          [k * 1.27, k * 0.74, k],
          bank() * tau,
          0.025,
          C(0x887e6c),
        );
      }
  }
  // Complementary coverage for the same tree avoids two opaque crowns or
  // a gap at the handoff. Distance uses the root of each individual instance.
  const budget = { value: 1 },
    prepared = new Set();
  function soften(m, range, proxy) {
    if (prepared.has(m)) return;
    prepared.add(m);
    const original = m.onBeforeCompile;
    const originalKey = m.customProgramCacheKey();
    m.customProgramCacheKey = () =>
      originalKey + "-distance-" + range + "-" + proxy;
    m.onBeforeCompile = (shader, renderer) => {
      original.call(m, shader, renderer);
      shader.uniforms.horizon = budget;
      shader.vertexShader =
        "uniform float horizon; varying float standDistance;\n" +
        shader.vertexShader.replace(
          "#include <begin_vertex>",
          `#include <begin_vertex>
        standDistance=length(instanceMatrix[3].xyz-cameraPosition)/horizon;`,
        );
      const limit = range.toFixed(1);
      shader.fragmentShader =
        "varying float standDistance;\n" +
        shader.fragmentShader.replace(
          "#include <clipping_planes_fragment>",
          `#include <clipping_planes_fragment>
        float coverage=fract(52.982*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715))));
        float thinning=smoothstep(${limit}*.72,${limit},standDistance);
        if(coverage<thinning) discard;
        ${proxy ? "if(coverage>=smoothstep(93.6,130.,standDistance)) discard;" : ""}`,
        );
    };
  }
  for (let [z, a] of batches)
    for (let [{ geo, m, far: range, shadow }, items] of a) {
      const proxy = silhouettes.some((tree) => tree.m === m);
      const reach = range < 100 ? Math.ceil(range * 1.37) : range;
      soften(m, reach, proxy);
      let batch = new T.InstancedMesh(geo, m, items.length);
      batch.receiveShadow = range <= 130;
      batch.castShadow = shadow;
      for (let k = 0; k < items.length; k++) {
        batch.setMatrixAt(k, items[k][0]);
        batch.setColorAt(k, items[k][1]);
      }
      batch.computeBoundingSphere();
      scene.add(batch);
      all.push({ batch, z, range: reach, shadow, n: items.length });
    }
  return (s, lite) => {
    budget.value = lite ? 0.85 : 1;
    for (let { batch, z, range, shadow, n } of all) {
      batch.visible = z < s + range * budget.value + 10 && z > s - 68;
      if (batch.visible) {
        batch.castShadow = shadow && z < s + 51;
        batch.count = lite && range < 70 ? Math.ceil(n * 0.45) : n;
      }
    }
  };
}
