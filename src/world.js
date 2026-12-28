import { traceSurface } from "./trail.js";
import { spectators } from "./spectators.js";
import { obstacleMaterials, trailObstacle } from "./obstacles.js";
import { backwaters } from "./backwaters.js";
import { pasture, meadowLight } from "./meadow.js";
import { makeStreams } from "./streams.js";
import { soil } from "./pass.js";
import { wilds, storm } from "./wild.js";
import * as T from "three";
import {
  G,
  V,
  box,
  oval,
  cyl,
  cloth,
  line,
  cord,
  bake,
  hide,
  gold,
  felt,
  iron,
  black,
  material,
} from "./models.js";
import {
  rng,
  path,
  ground,
  nearbyStream,
  bankDistance,
  sm,
  L,
  barriers,
  Y,
} from "./game.js";
const { PI, sin, cos, floor } = Math,
  R = rng(1218),
  pick = (a) => a[floor(R() * a.length)],
  TAU = 2 * PI;
const red = 0x9a281a,
  blue = 0x18435a;
export function landscape(scene, tex) {
  let clock = { value: 0 },
    frost = { value: 0 },
    rain = { value: 0 };
  // Use object coordinates to keep grain fixed to hides, wool, wood and metal through the animation.
  material.onBeforeCompile = (s) => {
    s.uniforms.leather = { value: tex.dirt };
    s.vertexShader =
      "varying vec3 handPos;\n" +
      s.vertexShader.replace(
        "#include <begin_vertex>",
        "#include <begin_vertex>\nhandPos=position;",
      );
    s.fragmentShader =
      "uniform sampler2D leather; varying vec3 handPos;\n" +
      s.fragmentShader.replace(
        "#include <map_fragment>",
        `
 vec2 local=vec2(handPos.x+.76*handPos.z,handPos.y+.3*handPos.z);
 float detail=texture2D(leather,local*1.86).g;
 float patches=texture2D(leather,local*.36).g;
 diffuseColor.rgb*=clamp(.25+1.15*detail+1.02*patches,.31,1.55);`,
      );
  };

  tex.meadowMap = meadowLight();
  const sky = new T.Mesh(
    new T.PlaneGeometry(2, 2),
    new T.ShaderMaterial({
      depthTest: false,
      depthWrite: false,
      uniforms: {
        sky1: { value: tex.valley },
        hills: { value: tex.meadowMap },
        rain,
        stormSky: { value: tex.sky },
        sky2: { value: tex.peak },
        frost,
      },
      vertexShader: `varying vec3 ray;void main(){
 vec3 eye=vec3(position.x/projectionMatrix[0][0],position.y/projectionMatrix[1][1],-1.);
 ray=eye*mat3(viewMatrix);gl_Position=vec4(position.xy,.9999,1.);}`,
      fragmentShader: `varying vec3 ray;uniform sampler2D sky1,sky2,hills;uniform float frost,rain;uniform sampler2D stormSky;
 void main(){
 vec3 v=normalize(ray);
 // Fold the mirrored panorama at the sides to keep mip gradients continuous behind the rider.
 float a=atan(v.x,max(abs(v.z),.00001));
 vec2 uv=vec2(.5+a*.318309886,.306+asin(v.y)*1.28-.027*frost);
 uv.y=clamp(uv.y,.006,.986);
 vec3 c=mix(texture2D(sky1,uv).rgb,texture2D(sky2,uv).rgb,frost);
 c=mix(c,texture2D(stormSky,uv).rgb,.032+.962*rain);
 c+=vec3(.061,.041,.02)*pow(max(dot(v,normalize(vec3(-.6,.39,-1.))),0.),14.);
 // Atmospheric perspective. Two intervening ridgelines sit between
 // the far peaks and the track. Their angular offsets change with travel.
 vec3 air=mix(vec3(.37,.463,.529),vec3(.54,.61,.69),frost);
 air=mix(air,vec3(.39,.46,.49),rain);
 c=mix(c,air,(.41+.29*rain)*(1.-smoothstep(.002,.237,v.y)));
 if(v.y<.18){
   for(int i=0;i<2;i++){
     float j=float(i);
     vec2 q=(v.xz+cameraPosition.xz/(1770.-j*956.))*vec2(1.43,1.58)+vec2(.153,.37)*j;
     float foothill=texture2D(hills,q*.43,2.4).r;
     float edge=texture2D(hills,q*3.74,1.7).r;
     float height=.017+.016*sin(5.2*q.x+q.y)+.021*cos(7.*q.y+q.x*3.)+.081*(foothill-.36)+.022*edge-.033*j;
     // Bent, inclined gullies read as shaded faces under the same sun as the road.
     float drop=height-v.y;
     vec2 face=vec2((q.x+.43*q.y)*1.35+drop*1.79+edge*.045,v.y*2.28+q.y*.18);
     float folds=texture2D(hills,face).r;
     float scarps=texture2D(hills,2.83*face+folds*.11).r;
     float seam=1.-smoothstep(height-.003,height+.003,v.y);
     vec3 soil=mix(mix(vec3(.051,.099,.102),vec3(.135,.176,.078),j),vec3(.33,.42,.54),frost);
     soil*=.34+.44*foothill+.73*folds+.51*scarps;
     soil+=mix(vec3(.096,.078,.041),vec3(.26,.248,.246),frost)*smoothstep(.46,.83,folds+.19*scarps);
     vec3 ridge=mix(soil,air,clamp(.48-.19*j+.28*rain-.29*edge+1.43*drop,.14,.89));
     c=mix(c,ridge,seam*(.63-.43*rain));
   }
 }
 c=mix(c,air,(.49+.23*rain)*(1.-smoothstep(-.081,.01,v.y)));
 gl_FragColor=vec4(c,1.);
 #include <colorspace_fragment>
 }`,
    }),
  );
  for (let t of [tex.peak, tex.sky, tex.valley])
    t.wrapS = T.MirroredRepeatWrapping;
  sky.frustumCulled = false;
  sky.renderOrder = -100;
  scene.add(sky);
  const land = soil(tex, clock);
  let zones = [],
    group = new T.Group();
  scene.add(group);
  for (let z = -48; z < L + 375; z += 64) {
    let p = [],
      uv = [],
      gravel = [],
      ids = [],
      xs = [
        -183, -150, -114, -87, -69, -55, -42, -32, -25, -21, -18, -15, -13, -11,
        -10, -9,
      ];
    for (let x = -8; x <= 8; x += 0.25) xs.push(x);
    xs.push(
      ...xs
        .slice(0, 16)
        .reverse()
        .map((x) => -x),
    );
    // Identical cross sections prevent cracks at the edge of each tile.
    for (let j = 9; j <= 68; j++) if (!xs.includes(j)) xs.push(j, -j);
    xs.sort((a, b) => a - b);
    let N = xs.length;
    for (let j = 0; j <= 64; j++) {
      let s = z + j,
        water = nearbyStream(s, 19);
      for (let i = 0; i < N; i++) {
        let x = xs[i],
          k = p.length / 3;
        p.push(path(s) + x, traceSurface(x, s), -s);
        uv.push(x, s);
        gravel.push(water ? sm(-3.4, 0.22, bankDistance(water, x, s)) : 0);
        if (i && j) ids.push(k - N - 1, k - N, k, k, k - 1, k - N - 1);
      }
    }
    let geo = new T.BufferGeometry();
    geo.setAttribute("position", new T.Float32BufferAttribute(p, 3));
    geo.setAttribute("uv", new T.Float32BufferAttribute(uv, 2));
    geo.setAttribute("bankWet", new T.Float32BufferAttribute(gravel, 1));
    geo.setIndex(ids);
    geo.computeVertexNormals();
    if (zones.length) {
      const prev = zones.at(-1).m.geometry.attributes.normal;
      const here = geo.attributes.normal;
      const n = new T.Vector3(),
        adjacent = new T.Vector3();
      for (let j = 0; j < N; j++) {
        const k = prev.count - N + j;
        n.fromBufferAttribute(prev, k)
          .add(adjacent.fromBufferAttribute(here, j))
          .normalize();
        prev.setXYZ(k, n.x, n.y, n.z);
        here.setXYZ(j, n.x, n.y, n.z);
      }
    }
    let m = new T.Mesh(geo, land);
    m.receiveShadow = true;
    group.add(m);
    zones.push({ z, m });
  }
  const water = makeStreams(scene, tex, clock);
  const channels = backwaters(scene, tex, clock);
  return (s, t, riders, quality) => {
    water(s, riders, quality);
    channels(s);
    clock.value = t;
    frost.value = sm(2050, 2790, s);
    rain.value = 0.64 * storm(s) + 0.36 * storm(s + 126);
    for (let z of zones)
      z.m.visible = z.z < s + (quality ? 410 : 378) && z.z > s - 164;
  };
}
function ger(winter = false, variant = 0) {
  const band = [blue, 0x713626, 0x4e503a, 0x483243][variant];
  const canvas = [0xc4b49c, 0xd6c6ad, 0xab9273, 0xb8ae9e][variant];
  let a = G();
  cyl(a, canvas, 0, 0.79, 0, 3.17, 3.24, 1.86, 32);
  cyl(a, winter ? 0xdeebef : canvas, 0, 2.225, 0, 0.736, 3.35, 1.08, 32);
  if (winter) {
    cyl(a, 0xe6ebef, 0, 1.724, 0, 3.33, 3.365, 0.113, 36);
    cyl(a, 0x64503e, 0, 3.35, 0, 0.141, 0.116, 0.087, 12);
    cyl(a, 0x35261e, 0, 3.53, 0, 0.215, 0.217, 0.054, 12);
    for (let d of [-1, 1]) {
      line(a, hide, [d * 0.74, -0.03, 3.39], [d * 0.74, 1.84, 3.39], 0.059);
      box(a, 0x60382a, d * 0.376, 1.83, 3.42, 0.89, 0.128, 0.21);
      box(a, 0xffbd5b, d * 1.18, 1.29, 3.08, 0.39, 0.4, 0.079).rotation.y =
        d * 0.39;
      for (const h of [1.09, 1.29, 1.5])
        box(a, hide, d * 1.18, h, 3.14, 0.44, 0.039, 0.046).rotation.y =
          d * 0.39;
    }
  }
  for (let y of [0.21, 0.91, 1.54, 1.73])
    cyl(
      a,
      y === 1.54 ? band : 0x563729,
      0,
      y,
      0,
      3.276,
      3.277,
      y === 1.54 ? 0.19 : 0.062,
      32,
    );
  cyl(a, band, 0, 2.756, 0, 0.744, 0.819, 0.103, 24);
  cyl(a, hide, 0, 2.84, 0, 0.46, 0.53, 0.076, 18);
  cyl(a, black, 0, 3.14, 0, 0.082, 0.089, 0.72, 8);
  for (let j = 0; j < 16; j++) {
    let b = G(a);
    b.rotation.y = (j * TAU) / 16;
    line(b, 0xb69062, [0, 1.72, 3.35], [0, 2.8, 0.718], 0.019);
    box(b, felt, 0, 1.53, 3.277, 0.114, 0.114, 0.025).rotation.z = PI / 4;
  }
  box(a, hide, 0, 0.902, 3.245, 1.36, 1.8, 0.14);
  box(
    a,
    [0x983d19, 0x43302b, 0x88432b, 0x314751][variant],
    0,
    0.848,
    3.331,
    1.128,
    1.6,
    0.08,
  );
  for (let s of [-1, 1]) {
    box(a, gold, s * 0.545, 0.864, 3.383, 0.057, 1.66, 0.05);
    for (let y of [0.487, 1.263]) {
      box(a, gold, s * 0.272, y, 3.382, 0.308, 0.306, 0.022).rotation.z =
        PI / 4;
      box(a, red, s * 0.272, y, 3.405, 0.226, 0.224, 0.022).rotation.z = PI / 4;
    }
  }
  // Tension ropes, a layered felt skirt and household goods give
  // each camp a different outline. Bake once per tent style.
  for (let i = 0; i < 8; i++) {
    const frame = G(a);
    frame.rotation.y = ((i + 0.5) * TAU) / 8;
    line(frame, 0x705034, [0, 1.77, 3.315], [0, 0.06, 3.81], 0.026, 0.018, 6);
    line(frame, hide, [0, -0.11, 3.82], [0.07, 0.33, 3.76], 0.04, 0.025, 6);
  }
  if (variant === 1 || variant === 3) {
    box(a, 0x1d130f, -0.19, 0.815, 3.456, 0.638, 1.57, 0.049);
    for (let j = 0; j < 5; j++)
      box(
        a,
        canvas,
        0.165 + 0.073 * j,
        0.82,
        3.51 + 0.025 * sin(2 * j),
        0.096,
        1.55,
        0.062,
      );
  }
  if (variant === 2 || variant === 3) {
    // A small stack of split larch and a wooden pail beside the doorway.
    for (let j = 0; j < 9; j++) {
      const x = 1.39 + (j % 3) * 0.229 + 0.072 * sin(j);
      const y = 0.092 + floor(j / 3) * 0.185;
      line(
        a,
        j % 3 ? 0x553820 : 0x664529,
        [x, y, 2.51],
        [x + 0.065, y, 3.58],
        0.101,
        0.094,
        8,
      );
      line(
        a,
        0xc09767,
        [x + 0.065, y, 3.58],
        [x + 0.065, y, 3.59],
        0.081,
        0.086,
        8,
      );
    }
    cyl(a, 0x835a3b, -1.5, 0.26, 3.12, 0.31, 0.27, 0.59, 12);
    for (let y of [0.08, 0.45])
      cyl(a, iron, -1.5, y, 3.12, 0.306, 0.309, 0.055, 12);
    cyl(a, black, -1.5, 0.552, 3.12, 0.264, 0.262, 0.012, 12);
  } else {
    const rack = G(a, 1.94, 0, 2.89);
    for (const d of [-1, 1])
      line(rack, hide, [0.62 * d, -0.09, 0], [0.62 * d, 1.43, 0], 0.047);
    line(rack, hide, [-0.91, 1.33, 0], [0.91, 1.33, 0], 0.055);
    box(rack, band, 0, 0.902, 0.05, 1.04, 0.96, 0.091);
    for (let y of [0.54, 0.59, 1.16])
      box(rack, 0xb79560, 0, y, 0.104, 1.04, 0.035, 0.018);
  }
  const result = bake(a, (col, v) => {
    const grime = 0.55 + 0.45 * sm(0.01, 0.62, v.y);
    col.multiplyScalar(
      grime * (0.94 + 0.063 * cos(v.x * 6.2 + v.z * 3.6 + variant)),
    );
  }).geometry;
  result.scale(1, [1, 0.94, 1.11, 1.037][variant], 1);
  return result;
}
function banner() {
  let p = G();
  line(p, hide, [0, -0.18, 0], [0, 4.81, 0], 0.069, 0.048);
  cyl(p, gold, 0, 4.839, 0, 0, 0.109, 0.409, 5);
  line(p, hide, [-0.53, 4.526, 0], [0.53, 4.526, 0], 0.033);
  for (let s of [-1, 1]) oval(p, gold, 0.53 * s, 4.526, 0, 0.052);
  for (let s of [-1, 1]) {
    let v = [],
      ind = [];
    for (let j = 0; j <= 13; j++) {
      let t = j / 13,
        y = 4.49 - t * 2.31,
        z = 0.14 * sin(6 * t);
      v.push([0, y, z], [0.437 * s, y - 0.55 * t ** 8, z + 0.1 * sin(t * 12)]);
      let i = j * 2;
      if (i) ind.push(i - 2, i - 1, i, i, i - 1, i + 1);
    }
    cloth(p, red, v, ind);
    box(p, gold, 0.403 * s, 3.795, 0.132, 0.024, 1.387, 0.026);
  }
  for (let [b, c] of [
    [0.41, gold],
    [0.302, red],
    [0.143, gold],
  ])
    box(p, c, 0, 3.866, 0.185 + (1 - b) * 0.022, b, b, 0.015).rotation.z =
      0.785;
  box(p, gold, 0, 3.35, 0.101, 0.036, 0.894, 0.022);
  return bake(p).geometry;
}
function gateway() {
  let a = G();
  for (let d of [-1, 1]) {
    let x = d * 7.35;
    line(a, hide, [x, -0.3, 0], [x, 6.9, 0], 0.209, 0.132);
    for (let y of [0.59, 0.89, 4.6, 4.9, 6.2, 6.6])
      cyl(a, gold, x, y, 0, 0.217, 0.214, 0.113);
    cyl(a, iron, x, 7, 0, 0.005, 0.226, 0.715, 6);
    line(a, hide, [x, 3.99, 0], [x - d * 1.708, 5.77, 0], 0.084, 0.104);
  }
  box(a, hide, 0, 5.82, 0, 16.5, 0.336, 0.326);
  for (let k of [-1, 1])
    box(a, gold, 0, 5.83 + k * 0.14, 0.174, 16.4, 0.056, 0.054);
  for (let i = -12; i <= 12; i++) {
    let x = i * 0.556,
      y = 5.596 - 0.558 * cos(x * 0.219);
    let c = pick([0xfbce65, red, blue, 0xe9e1c4, 0x0d807c]);
    cloth(
      a,
      c,
      [
        [x - 0.24, y, 0.061],
        [x + 0.24, y, 0.066],
        [x + 0.069, y - 0.63, -0.038],
      ],
      [0, 1, 2],
    );
  }
  cord(
    a,
    hide,
    [
      [-7.4, 5.68, 0.032],
      [0, 5.04, 0.034],
      [7.4, 5.68, 0.032],
    ],
    0.024,
  );
  for (let [w, c] of [
    [1.358, gold],
    [1.237, red],
    [0.84, gold],
    [0.691, red],
    [0.262, gold],
  ])
    box(a, c, 0, 5.92, 0.38 - w * 0.1, w, w, 0.055).rotation.z = PI / 4;
  return bake(a).geometry;
}
export function decor(scene, tex) {
  let wild = wilds(scene, tex),
    plains = grassland(scene, tex.meadowMap);
  const tents = [false, true].map((cold) =>
    [0, 1, 2, 3].map((i) => ger(cold, i)),
  );
  const campSeed = rng(451);
  let hut = tents[0][0],
    winterHut = tents[1][0],
    flag = banner(),
    oppositeFlag = flag.clone(),
    gate = gateway(),
    crowd = spectators(scene, R),
    sets = new Map(),
    chunks = [];
  let unit = new T.Object3D(),
    q = V(),
    axis = V(0, 1, 0),
    zero = new T.Color(0xffffff);
  function add(geo, x, s, size, ang = 0, shade = zero, dy = 0, fixed = false) {
    if (geo === hut || geo === winterHut) {
      const cold = geo === winterHut;
      geo = tents[+cold][floor(campSeed() * 4)];
      ang += (campSeed() - 0.5) * 0.56;
      size *= 0.935 + 0.107 * campSeed();
      if (Math.abs(x) > 8) {
        x += Math.sign(x) * (campSeed() - 0.27) * 2.86;
        s += (campSeed() - 0.5) * 1.31;
      }
      shade = new T.Color(0xfff8ed).multiplyScalar(0.78 + campSeed() * 0.28);
    }
    if (geo === flag && x < 0) geo = oppositeFlag;
    let k = floor(s / 52);
    if (!sets.has(k)) sets.set(k, new Map());
    let map = sets.get(k);
    if (!map.has(geo)) map.set(geo, []);
    unit.position.set(path(s) + x, Y(x, s) + dy, -s);
    unit.rotation.set(
      fixed ? Math.atan((ground(s + 1) - ground(s - 1)) * 0.5) : 0,
      ang,
      0,
      "YXZ",
    );
    unit.scale.setScalar(size);
    unit.updateMatrix();
    map.get(geo).push([unit.matrix.clone(), shade]);
  }
  for (let side of [-1, 1]) {
    for (let j = 0; j < 11; j++) {
      let s = 5 + j * 9 + (side < 0 ? 2.3 : 0);
      add(
        hut,
        side * (13 + R() * 3),
        s,
        0.87 + R() * 0.34,
        -side * 1.09,
        zero,
        -0.15,
      );
      add(
        hut,
        side * (26 + R() * 6),
        s + R() * 7,
        1.05,
        -side * 1.31,
        zero,
        -0.34,
      );
    }
    // The horse travels another 10–18 m after the clock stops. Continue
    // the settlement beyond that resting point and face doors down the lane.
    for (const [j, d] of [-14, -4, 6, 17, 28, 39, 51, 64, 76].entries()) {
      const s = L + d + (side > 0 ? 1.7 : 0);
      const x = side * (d < 16 ? 13.6 : 10.35 + 1.26 * sin(1.4 * j));
      add(
        winterHut,
        x,
        s,
        0.93 + 0.147 * (j % 3),
        -side * (0.82 + 0.18 * cos(j)),
        zero,
        -0.046,
      );
      if (d > 6)
        add(
          winterHut,
          side * (21.5 + 1.3 * sin(j)),
          s + 5,
          1.06,
          -side * 0.57,
          zero,
          -0.075,
        );
    }
    for (const d of [15, 26, 39, 52, 65])
      add(flag, side * 6.32, L + d, 0.84, -side * 0.17);
    for (let j = 0; j < 29; j++) {
      const z = L + 11.7 + j * 1.48 + 0.23 * side;
      if (j % 8 !== 6)
        crowd.add(side, z + 0.51 * sin(j * 1.95), side * (5.68 + R() * 1.68));
    }
    for (let j = 0; j < 41; j++)
      crowd.add(
        side,
        2 + j * 0.916 + 0.21 * sin(j * 1.14),
        side * (6.11 + R() * 2.83),
      );
    for (let j = 0; j < 27; j++)
      crowd.add(
        side,
        L - 15 + j * 0.986 + 0.26 * sin(j * 2.7),
        side * (6.47 + R() * 2.78),
      );
    for (let s of [
      6,
      17,
      29,
      41,
      53,
      67,
      80,
      L - 39,
      L - 27,
      L - 15,
      L - 4,
      L + 5,
    ])
      add(flag, side * 6.91, s, 0.92, -side * 0.21);
    for (let s = 100; s < L - 50; s += 61)
      if (!nearbyStream(s, 4)) add(flag, side * 5.54, s, 0.62, -side * 0.35);
  }
  for (const [s, side] of [
    [230, -1],
    [430, 1],
    [719, -1],
    [945, 1],
    [2640, -1],
  ]) {
    for (let k = 0; k < 5; k++) {
      const x = side * (19 + R() * 22);
      add(hut, x, s + k * 8, 0.85 + R() * 0.31, -side * 1.27, zero, -0.21);
    }
    add(flag, side * 12, s + 18, 0.87, -side * 0.37);
  }
  for (let [s, x, w] of barriers) add(trailObstacle(s, x, w), x * 0.73, s, 1);
  // A gathering at the far end closes the view, well clear of the runout.
  add(winterHut, 0, L + 61, 1.25, 0.18, zero, -0.05);
  for (let j = -5; j <= 5; j++)
    crowd.add(Math.sign(j) || 1, L + 54 + R(), j * 0.87);
  for (let s of [25, L + 2]) add(gate, 0, s, 1, 0);
  let ribbon = G();
  box(ribbon, 0x94291c, 0, 0.027, 0, 14.6, 0.044, 0.705);
  for (let d of [-1, 1])
    box(ribbon, gold, 0, 0.052, d * 0.307, 14.6, 0.02, 0.047);
  for (let j = -14; j <= 14; j++) {
    let d = box(ribbon, 0xf8d59b, j * 0.51, 0.055, 0, 0.28, 0.02, 0.28);
    d.rotation.y = 0.7854;
    d = box(ribbon, 0x94291c, j * 0.51, 0.068, 0, 0.175, 0.02, 0.175);
    d.rotation.y = 0.7854;
  }
  add(bake(ribbon).geometry, 0, L + 2.76, 1);

  const obstacles = obstacleMaterials(tex);
  const windCloth = material.clone(),
    breeze = { value: 0 };
  windCloth.onBeforeCompile = (s) => {
    s.uniforms.breeze = breeze;
    s.vertexShader =
      "uniform float breeze;\n" +
      s.vertexShader.replace(
        "#include <begin_vertex>",
        `
 #include <begin_vertex>
 float ripple=clamp((4.49-position.y)*.45,0.,1.)*smoothstep(.07,.18,abs(position.x));
 transformed.z+=sin(position.y*3.1+breeze*4.+instanceMatrix[3].z)*.185*ripple;
 transformed.x+=sin(position.y*1.8+breeze*2.4+instanceMatrix[3].x)*.075*ripple;`,
      );
  };
  for (let [k, map] of sets)
    for (let [g, items] of map) {
      let isGrass = false;
      let m = new T.InstancedMesh(
        g,
        g === flag || g === oppositeFlag
          ? windCloth
          : (obstacles[g.userData.obstacle] ?? material),
        items.length,
      );
      m.castShadow = true;
      m.receiveShadow = !isGrass;
      items.forEach(([mat, co], i) => {
        m.setMatrixAt(i, mat);
        m.setColorAt(i, co);
      });
      scene.add(m);
      chunks.push({
        m,
        verge: g === flag ? 1 : g === oppositeFlag ? -1 : 0,
        a: 52 * k,
        b: 52 * (k + 1),
        range: isGrass ? 47 : 382,
      });
    }
  return (s, t, lite, cameraSide = 0) => {
    breeze.value = t;
    wild(s, lite);
    plains(s, t, lite);
    for (let { a, b, m, range, verge } of chunks) {
      m.visible =
        !(cameraSide && cameraSide === verge && s > a - 58 && s < b + 11) &&
        s < b + 20 &&
        s > a - range * (lite ? 0.93 : 1);
      if (!m.userData.n) m.userData.n = m.count;
      if (range < 50)
        m.count = lite ? Math.ceil(m.userData.n * 0.47) : m.userData.n;
    }
    crowd.update(s, t, lite);
  };
}

// Wind moves the tips of the grass. Roots follow the terrain on each side of the trail.
function grassland(scene, map) {
  const grasses = pasture(scene, map);
  // Eagles bank high above the green pass.
  const birds = [];
  for (let j = 0; j < 7; j++) {
    const a = G(scene),
      wings = [];
    for (let d of [-1, 1]) {
      const half = G(a);
      cloth(
        half,
        0x32281d,
        [
          [0, 0, -0.16],
          [0, 0, 0.2],
          [0.56 * d, 0.076, -0.15],
          [0.72 * d, 0.109, 0.15],
          [1.06 * d, 0.021, 0.29],
          [1.18 * d, 0.07, 0.14],
        ],
        [0, 1, 2, 1, 2, 3, 2, 3, 4, 2, 4, 5],
      );
      bake(half);
      wings.push(half);
    }
    oval(a, 0x47311a, 0, 0, 0, 0.11, 0.107, 0.286);
    birds.push({ a, wings, s: [214, 227, 392, 622, 632, 813, 962][j] });
  }
  return (s, t, lite) => {
    grasses(s, t, lite);
    for (let { s: dist, a, wings } of birds) {
      a.visible = dist > s - 48 && dist < s + 178;
      if (!a.visible) continue;
      let h = dist + t * 0.36;
      a.position.set(
        path(dist) + 19 * cos(h),
        ground(dist) + 13.5 + 1.2 * sin(h * 2),
        -dist + 19 * sin(h),
      );
      a.rotation.set(0.1, -h + PI / 2, 0.26 * cos(h));
      wings[0].rotation.z =
        0.06 + 0.28 * sin(t * 4.8 + dist) * sm(0.06, 0.91, sin(h * 1.9));
      wings[1].rotation.z = -wings[0].rotation.z;
    }
  };
}
