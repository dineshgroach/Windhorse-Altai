import * as T from "three";
import { lineOfTravel, traceSurface } from "./trail.js";
import {
  Y,
  streams,
  marsh,
  marshLevel,
  bend,
  path,
  bankDistance,
  nearbyStream,
  rng,
  sm,
  lerp,
} from "./game.js";

const { abs, sin, cos, PI, floor } = Math;

// A seamless, low-frequency field sampled in world coordinates by the ground
// and by the grass, so cloud cover moves over both at the same speed.
export function meadowLight() {
  const n = 256,
    random = rng(653);
  const data = new Uint8Array(n * n);
  const layers = [4, 8, 16, 32, 64, 128].map((size) => ({
    size,
    values: Float32Array.from({ length: size * size }, random),
  }));
  for (let j = 0; j < n; j++)
    for (let i = 0; i < n; i++) {
      let sum = 0,
        total = 0,
        amplitude = 1;
      for (const { size, values } of layers) {
        const u = (i * size) / n,
          v = (j * size) / n,
          x = floor(u),
          y = floor(v);
        const a = sm(0, 1, u - x),
          b = sm(0, 1, v - y);
        const h = (p, q) => values[(p % size) + (q % size) * size];
        sum +=
          amplitude *
          lerp(
            lerp(h(x, y), h(x + 1, y), a),
            lerp(h(x, y + 1), h(x + 1, y + 1), a),
            b,
          );
        total += amplitude;
        amplitude *= 0.61;
      }
      data[j * n + i] = Math.round((sum / total) * 255);
    }
  const map = new T.DataTexture(data, n, n, T.RedFormat);
  map.wrapS = map.wrapT = T.RepeatWrapping;
  map.minFilter = T.LinearMipmapLinearFilter;
  map.generateMipmaps = true;
  map.magFilter = T.LinearFilter;
  map.needsUpdate = true;
  return map;
}

export const sunlightGLSL = `
uniform sampler2D meadowMap;
float passingLight(vec2 p,float t){
  float cover=texture2D(meadowMap,p*vec2(.0042,.0058)-vec2(.006,.002)*t).r;
  return .57+.61*smoothstep(.31,.65,cover);
}
// Fronts travel diagonally across the valley at about 6 m/s. Moving the
// sampling point instead of fading between random fields keeps the wave
// intact as it crosses clumps, exposed ground and distant hills.
float grassWind(vec2 p,float t){
  vec2 q=p-vec2(6.1,1.12)*t;
  float curl=texture2D(meadowMap,q*.019).r;
  float pressure=texture2D(meadowMap,vec2(q.x*.055+.19*curl,q.y*.021)).r;
  float ruffle=texture2D(meadowMap,q*vec2(.166,.053)+.018*t).r;
  return smoothstep(.37,.634,pressure+.15*(ruffle-.5));
}
float drought(vec2 p){
  float ridge=texture2D(meadowMap,p*vec2(.012,.019)).r;
  float tuft=texture2D(meadowMap,p*vec2(.082,.165)+ridge*.045).r;
  float summer=1.-smoothstep(356.,644.,p.y);
  return smoothstep(.31,.77,ridge*.64+tuft*.36+.146*summer);
}
`;

// Each tuft has folded, tapering leaves in several directions and slender
// awned stems. The flex attribute keeps both roots and lower stems anchored.
function tuft(random, sedge = false) {
  const vertices = [],
    col = [],
    bend = [],
    indices = [];
  function vertex(x, y, z, color, shade, flex) {
    vertices.push(x, y, z);
    col.push(color.r * shade, color.g * shade, color.b * shade);
    bend.push(flex);
  }
  for (let j = 0; j < 18; j++) {
    const phi = random() * 2 * PI,
      az = random() * 2 * PI;
    const x = (random() - 0.5) * 0.72,
      z = (random() - 0.5) * 0.71;
    const w = 0.0045 + 0.0095 * random(),
      width = cos(az) * w,
      depth = sin(az) * w;
    const stalk = j === 0 || j === 13 || (sedge && j % 5 === 0);
    const length = stalk
      ? 0.58 + random() * 0.21
      : (sedge ? 0.29 : 0.16) + random() * 0.38;
    const curl = stalk ? 0.101 : random() * 0.31;
    const dx = cos(phi) * curl,
      dz = sin(phi) * curl;
    const shade = 0.61 + 0.52 * random();
    const hue = new T.Color(
      sedge ? (stalk ? 0xa68d53 : 0x687f44) : stalk ? 0xb3995e : 0x839746,
    );
    const k = bend.length;
    for (const side of [-1, 1])
      vertex(x + width * side, -0.045, z + depth * side, hue, 0.19 * shade, 0);
    for (const side of [-1, 1])
      vertex(
        x + dx * 0.22 + width * side * 0.65,
        length * 0.58,
        z + dz * 0.22 + depth * side * 0.65,
        hue,
        (side < 0 ? 0.66 : 0.92) * shade,
        0.22 * length,
      );
    vertex(x + dx, length, z + dz, hue, shade * 1.52, length);
    indices.push(k, k + 1, k + 2, k + 1, k + 3, k + 2, k + 2, k + 3, k + 4);
    if (stalk) {
      const grain = new T.Color(sedge ? 0x9a6d41 : 0xd8c692),
        u = bend.length;
      for (let l = 0; l < 4; l++) {
        const q = l / 3;
        for (const side of [-1, 1])
          vertex(
            x + dx * (1 + q * 0.44) + side * (0.002 + 0.009 * sin(q * PI)),
            length + q * (sedge ? 0.127 : 0.094),
            z + dz * (1 + q * 0.44) + side * 0.004,
            grain,
            0.8 + q * 0.46,
            length + q * 0.135,
          );
        if (l)
          indices.push(
            u + 2 * l - 2,
            u + 2 * l - 1,
            u + 2 * l,
            u + 2 * l,
            u + 2 * l - 1,
            u + 2 * l + 1,
          );
      }
    }
  }
  const geo = new T.BufferGeometry();
  geo.setAttribute("position", new T.Float32BufferAttribute(vertices, 3));
  geo.setAttribute("color", new T.Float32BufferAttribute(col, 3));
  geo.setAttribute("flex", new T.Float32BufferAttribute(bend, 1));
  // A vertical canopy normal keeps the shaded and sunlit faces of thin
  // double-sided blades close in value, as light transmits through the leaf.
  geo.setAttribute(
    "normal",
    new T.Float32BufferAttribute(
      vertices.map((_, i) => (i % 3 === 1 ? 1 : 0)),
      3,
    ),
  );
  geo.setIndex(indices);
  return geo;
}

// The flower heads bend in the same wind field as the surrounding blades.
function flowering(seed) {
  const vertices = [],
    colors = [],
    flex = [],
    idx = [];
  function point(x, y, z, c) {
    vertices.push(x, y, z);
    colors.push(...new T.Color(c).toArray());
    flex.push(Math.max(0, y));
  }
  for (let j = 0; j < 5; j++) {
    const x = seed() * 0.72 - 0.36,
      z = seed() * 0.66 - 0.33,
      dx = seed() * 0.25 - 0.125,
      h = 0.45 + seed() * 0.31;
    const k = flex.length;
    for (let i = 0; i < 3; i++) {
      const t = i / 2;
      for (const d of [-1, 1])
        point(
          x + dx * t * t + 0.005 * d,
          t * h,
          z + 0.047 * t,
          i ? 0x809549 : 0x415225,
        );
      if (i) {
        const a = k + 2 * i;
        idx.push(a - 2, a - 1, a, a - 1, a + 1, a);
      }
    }
    for (let b = 0; b < 3; b++) {
      const angle = b * 2.094 + j,
        cx = x + dx + 0.029 * cos(angle),
        cz = z + 0.047 + 0.029 * sin(angle);
      const n = flex.length;
      point(cx, h + 0.014, cz, 0xb18437);
      for (let i = 0; i < 8; i++) {
        const a = i * 0.7854,
          wide = i % 2 ? 0.043 : 0.027;
        point(
          cx + wide * cos(a),
          h + 0.021 + 0.019 * sin(angle + a),
          cz + wide * sin(a),
          i % 2 ? 0xfff9e2 : 0xd4d8c9,
        );
        idx.push(n, n + i + 1, n + ((i + 1) % 8) + 1);
      }
    }
  }
  const geo = new T.BufferGeometry();
  geo.setAttribute("position", new T.Float32BufferAttribute(vertices, 3));
  geo.setAttribute("color", new T.Float32BufferAttribute(colors, 3));
  geo.setAttribute("flex", new T.Float32BufferAttribute(flex, 1));
  geo.setIndex(idx);
  geo.computeVertexNormals();
  return geo;
}
export function pasture(scene, map) {
  const random = rng(4379),
    wind = { value: 0 },
    extent = { value: 102 },
    chunks = [];
  const material = new T.MeshLambertMaterial({
    vertexColors: true,
    side: T.DoubleSide,
  });
  material.onBeforeCompile = (shader) => {
    shader.uniforms.timeGrass = wind;
    shader.uniforms.grassReach = extent;
    shader.uniforms.meadowMap = { value: map };
    shader.vertexShader =
      "uniform float timeGrass,grassReach; attribute float flex;\n" +
      sunlightGLSL +
      shader.vertexShader.replace(
        "#include <begin_vertex>",
        `
        #include <begin_vertex>
        vec2 earth=instanceMatrix[3].xz*vec2(1.,-1.);
        float t=timeGrass;
        float gust=grassWind(earth,t);
        float dry=drought(earth);
        float sway=.046*sin(5.1*t+dot(earth,vec2(-.87,1.4))+position.x*3.6);
        float exposure=1.-.51*smoothstep(1060.,1240.,earth.y);
        float lean=.078+exposure*(.55*gust+sway+.066*sin(earth.x*2.7-t*6.));
        vColor.rgb*=mix(vec3(.79,1.04,.78),vec3(1.62,1.15,.96),dry);
        vColor.rgb*=mix(vec3(.79,.77,.62),vec3(1.18,1.12,.93),smoothstep(.02,.57,flex));
        vColor.rgb*=passingLight(earth,t)*(.92+.31*gust+.19*gust*flex);
        vec2 drift=vec2(lean,.045*cos(3.64*t+earth.y*.67)-.21*lean);
        // Invert the horizontal rotation and width. Height follows the
        // circular arc of a bending stem, leaving every root anchored.
        float scale=instanceMatrix[1].y;
        vec2 axis=instanceMatrix[0].xz;
        transformed.xz+=flex*scale*vec2(dot(drift,axis),dot(drift,instanceMatrix[2].xz))/max(.01,dot(axis,axis));
        transformed.y-=flex*(1.-sqrt(max(.22,1.-dot(drift,drift))));
        float distanceFade=1.-smoothstep(grassReach*.43,grassReach,distance(instanceMatrix[3].xyz,cameraPosition));
        transformed.y*=distanceFade;
      `,
      );
    shader.fragmentShader = shader.fragmentShader.replace(
      "#include <normal_fragment_begin>",
      "#include <normal_fragment_begin>\n normal*=faceDirection;",
    );
  };
  const flowers = rng(72983),
    yarrow = flowering(flowers);
  const variants = Array.from({ length: 4 }, () => tuft(random));
  const matrix = new T.Matrix4(),
    tint = new T.Color();
  // Match the exact triangle split used by the ground instead of floating a
  // level square of grass on top of a sloping hill.
  let heights = new Map();
  function elevation(x, s) {
    const key = s * 512 + x;
    if (!heights.has(key)) heights.set(key, traceSurface(x, s));
    return heights.get(key);
  }
  for (let base = 48; base < 1134; base += 16) {
    const patch = new T.InstancedMesh(
      variants[(base / 16) % 4],
      material,
      1480,
    );
    const bloom = new T.InstancedMesh(yarrow, material, 185);
    let flowersHere = 0;
    let n = 0;
    for (let j = 0; j < 1480; j++) {
      const s = base + 16 * random(),
        verge = 2.62 + 0.32 * sin(s * 0.31) + 0.23 * cos(s * 0.163);
      const bendOffset = lineOfTravel(s);
      const center = random() < 0.064;
      const x = center
        ? bendOffset + (random() - 0.5) * 1.26
        : 0.64 * bendOffset +
          (random() < 0.5 ? -1 : 1) * (verge + random() ** 2 * 29);
      const stream = nearbyStream(s, 10);
      const shore = stream ? -bankDistance(stream, x, s) : 100;
      if (shore < 0.62) continue;
      const fade = sm(48, 104, s) * sm(1134, 1020, s);
      const pocket =
        0.71 +
        0.2 * sin(s * 0.63 + sin(x * 0.74)) +
        0.14 * cos(x * 1.61 - s * 0.21);
      const h =
        fade *
        sm(0.62, 2.5, shore) *
        pocket *
        (0.61 + 0.73 * random()) *
        (center
          ? 0.064 + 0.16 * sm(-0.6, 0.68, sin(0.31 * s) + 0.52 * cos(0.7 * s))
          : lerp(0.23, 1, sm(verge, 4.8, abs(x - 0.64 * bendOffset))));
      if (h < 0.035) continue;
      const cell = abs(x) < 8 ? 0.25 : 1,
        xi = floor(x / cell) * cell,
        si = floor(s),
        u = (x - xi) / cell,
        v = s - si;
      const y00 = elevation(xi, si),
        y11 = elevation(xi + cell, si + 1);
      const across =
        u > v ? elevation(xi + cell, si) - y00 : y11 - elevation(xi, si + 1);
      const ds = y11 - y00 - across,
        dx = across / cell;
      const y = y00 + across * u + ds * v;
      const az = random() * PI * 2,
        width = 0.68 + random() * 0.5;
      const a = cos(az) * width,
        b = sin(az) * width;
      const trackSlope = path(si + 1) - path(si);
      const dz = dx * trackSlope - ds;
      matrix.set(
        a,
        0,
        b,
        path(si) + trackSlope * v + x,
        dx * a - dz * b,
        h,
        dx * b + dz * a,
        y - 0.007,
        -b,
        0,
        a,
        -s,
        0,
        0,
        0,
        1,
      );
      const drift =
        sin(x * 0.83 + s * 0.16) + cos(s * 0.51 + 0.38 * sin(x * 1.3));
      if (
        h > 0.25 &&
        abs(x) < 17 &&
        flowersHere < 185 &&
        flowers() < 0.021 + 0.36 * sm(0.39, 1.76, drift)
      ) {
        bloom.setMatrixAt(flowersHere, matrix);
        bloom.setColorAt(
          flowersHere++,
          tint.set(flowers() < 0.12 ? 0x8298d7 : 0xfff5dc),
        );
      }
      patch.setMatrixAt(n, matrix);
      patch.setColorAt(
        n,
        tint.setRGB(1, 0.99, 0.92).multiplyScalar(0.67 + 0.51 * random()),
      );
      n++;
    }
    patch.count = n;
    patch.receiveShadow = true;
    patch.computeBoundingSphere();
    scene.add(patch);
    chunks.push({ base, patch, n });
    if (flowersHere) {
      bloom.count = flowersHere;
      bloom.receiveShadow = true;
      bloom.computeBoundingSphere();
      scene.add(bloom);
      chunks.push({ base, patch: bloom, n: flowersHere });
    }
    heights.clear();
  }
  // Sedge beds on both banks share the grass wind field. Seed them separately
  // so a change to shoreline density leaves the plain and the race unchanged.
  const bank = rng(6183),
    reeds = tuft(bank, true);
  for (const w of streams)
    for (const far of [false, true]) {
      const edge = far ? w.b : w.a;
      const patch = new T.InstancedMesh(reeds, material, 380);
      let n = 0;
      for (let i = 0; i < 38; i++) {
        const side = bank() < 0.5 ? -1 : 1,
          root = 4.35 + bank() ** 1.26 * 14;
        const dist = bank() * 1.95 - 0.61;
        const height = (0.67 + 0.84 * bank()) * (w.small ? 1 : 1.24);
        for (let j = 0; j < 10; j++) {
          const x = side * (root + bank() * 1.58 - 0.79);
          if (abs(x) < 4.25) continue;
          const s =
            edge +
            bend(w, x, far) +
            (far ? 1 : -1) * (dist + bank() * 0.88 - 0.44);
          const y = Y(x, s);
          if (y < w.level - 0.117) continue;
          const a = bank() * 2 * PI,
            width = 0.42 + 0.41 * bank();
          const size = height * (0.65 + bank() * 0.54) * sm(3.83, 5.42, abs(x));
          matrix.makeRotationY(a).scale(new T.Vector3(width, size, width));
          matrix.setPosition(path(s) + x, y - 0.052, -s);
          patch.setMatrixAt(n, matrix);
          patch.setColorAt(
            n++,
            tint.setRGB(0.83, 0.98, 0.88).multiplyScalar(0.72 + 0.55 * bank()),
          );
        }
      }
      patch.count = n;
      patch.receiveShadow = true;
      patch.computeBoundingSphere();
      scene.add(patch);
      chunks.push({ base: edge - 8, patch, n });
    }
  // Dense pockets of copper seedheads, with open water in the deeper cuts.
  const flood = rng(10038);
  const scale = new T.Vector3();
  for (let base = 1560; base < 2115; base += 16) {
    const patch = new T.InstancedMesh(reeds, material, 1050);
    let n = 0;
    for (let j = 0; j < 1050; j++) {
      const x = (flood() > 0.5 ? -1 : 1) * (4.1 + flood() ** 1.86 * 27);
      const s = base + flood() * 16;
      const w = nearbyStream(s, 12);
      if (w && bankDistance(w, x, s) > -0.2) continue;
      const y = Y(x, s),
        wetness = sm(0.42, -0.1, y);
      if (y < marshLevel - 0.087) continue;
      const clump =
        0.66 +
        0.27 * cos(0.816 * x + 0.349 * s) +
        0.23 * sin(x * 1.39 - 0.831 * s);
      const size =
        marsh(s) *
        sm(4.1, 5.72, abs(x)) *
        clump *
        (0.42 + wetness * 0.8 + flood() * 0.53);
      if (size < 0.12) continue;
      matrix.makeRotationY(flood() * PI * 2).scale(scale.set(0.98, size, 0.98));
      matrix.setPosition(path(s) + x, y - 0.072, -s);
      patch.setMatrixAt(n, matrix);
      patch.setColorAt(
        n++,
        tint.setRGB(0.95, 1.12, 0.94).multiplyScalar(0.73 + flood() * 0.65),
      );
    }
    patch.count = n;
    patch.receiveShadow = true;
    patch.computeBoundingSphere();
    scene.add(patch);
    chunks.push({ base, patch, n });
  }
  // A sparse layer of sunlit seed husks breaks free on the gust fronts.
  // These are world-space quads, so they pass behind mounts and rocks.
  const seed = rng(13845),
    xyz = [],
    size = [];
  for (let j = 0; j < 1400; j++) {
    const z = 58 + seed() * 1054;
    const x = (seed() > 0.5 ? 1 : -1) * (4.4 + seed() * 19);
    xyz.push(path(z) + x, Y(x, z) + 0.28 + seed() * 1.09, -z);
    size.push(seed(), seed(), seed());
  }
  const seeds = new T.BufferGeometry();
  seeds.setAttribute("position", new T.Float32BufferAttribute(xyz, 3));
  seeds.setAttribute("phase", new T.Float32BufferAttribute(size, 3));
  const seedMat = new T.ShaderMaterial({
    uniforms: { meadowMap: { value: map }, timeGrass: wind },
    transparent: true,
    depthWrite: false,
    vertexShader:
      sunlightGLSL +
      `
      attribute vec3 phase;
      uniform float timeGrass;
      varying float strength,spin;
      void main(){
        float t=timeGrass;
        float age=fract(t*.334+phase.x);
        vec3 p=position;
        float travel=age*13.-6.;
        p.x+=travel;
        p.z-=travel*.18;
        float gust=grassWind(vec2(p.x,-p.z),t);
        p.y+=gust*.53+.21*sin(phase.y*19.+t*4.1);
        vec4 eye=modelViewMatrix*vec4(p,1.);
        spin=t*(3.+phase.x*7.)+phase.y*22.;
        strength=gust*smoothstep(.0,.21,age)*(1.-smoothstep(.73,1.,age))*(1.-smoothstep(14.,38.,-eye.z))*smoothstep(.86,3.,-eye.z);
        gl_Position=projectionMatrix*eye;
        gl_PointSize=clamp((14.+18.*phase.z)/max(.2,-eye.z),1.4,6.);
      }`,
    fragmentShader: `varying float strength,spin;
    void main(){
      vec2 d=gl_PointCoord-.5;
      float a=dot(d,vec2(cos(spin),sin(spin)));
      gl_FragColor=vec4(.97,.785,.44,.69*strength*(1.-smoothstep(.02,.25,dot(d,d)+a*a*3.7)));
    }`,
  });
  const husks = new T.Points(seeds, seedMat);
  scene.add(husks);
  return (s, t, lite) => {
    husks.visible = s < 1145 && !lite;
    wind.value = t;
    extent.value = lite ? 94 : 156;
    for (const { patch, base, n } of chunks) {
      patch.visible = s > base - (extent.value + 5) && s < base + 21;
      if (patch.visible)
        patch.count = Math.ceil(
          n *
            (lite ? 0.49 : 1) *
            (1 - 0.79 * sm(28, 88, base - s)),
        );
    }
  };
}
