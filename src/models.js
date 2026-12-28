import { traceSurface } from "./trail.js";
import { wear } from "./finish.js";
import { dressDoll } from "./dollPose.js";
import { response } from "./impact.js";
import { stumble, foldLeg } from "./tumble.js";
import {
  mountPose,
  torsoPose,
  shieldPose,
  hoofPose,
  legJoints,
  sabreHand,
  shieldHand,
  upperArm,
  elbowToGrip,
} from "./mount.js";
import { joint, armChain, legChain } from "./human.js";
import { injuryMaterial, injuryUniform, updateInjury } from "./wounds.js";
import { castDuration, releaseTime } from "./flight.js";
import { sculptFace } from "./portrait.js";
import {
  loft,
  gauss,
  barrel,
  neckShape,
  skullShape,
  hoofWall,
  legSkin,
} from "./sculpt.js";
import * as T from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import horse from "../assets/horse.json" with { type: "json" };
import { sampleCut, recoil } from "./combat.js";
import {
  colors,
  bladeContact,
  clamp,
  lerp,
  rng,
  sm,
  kickDuration,
  kickContact,
  cutDuration,
  contactTime,
  landingTime,
  landingPose,
  path,
  yaw,
  ground,
  Y,
} from "./game.js";
const { sin, cos, PI, abs, max, min } = Math,
  TAU = PI * 2;
const rand = rng(72);
export const V = (...a) => new T.Vector3(...a);
export const G = (p, x = 0, y = 0, z = 0) => {
  let a = new T.Group();
  a.position.set(x, y, z);
  if (p) p.add(a);
  return a;
};
export const iron = 0x414348,
  gold = 0xd39a49,
  hide = 0x522616,
  black = 0x1f1816,
  felt = 0xe8d29f;
const unit = new T.BoxGeometry(),
  sphere = new T.SphereGeometry(1, 12, 9),
  minisphere = new T.SphereGeometry(1, 7, 5);
export const material = new T.MeshPhongMaterial({
  vertexColors: true,
  specular: 0x131311,
  shininess: 14,
  side: T.DoubleSide,
});
const geo = {};
for (const k of ["ear", "earInner"]) {
  let [a, b] = horse[k],
    o = new T.BufferGeometry();
  o.setAttribute("position", new T.Float32BufferAttribute(a, 3));
  o.setIndex(b);
  o.computeVertexNormals();
  geo[k] = o;
}
function part(p, g, c, x = 0, y = 0, z = 0, sx = 1, sy = 1, sz = 1) {
  let a = new T.Mesh(g, material);
  a.userData.tint = c;
  a.scale.set(sx, sy, sz);
  a.position.set(x, y, z);
  p.add(a);
  return a;
}
export const box = (p, c, x, y, z, w, h, l) =>
  part(p, unit, c, x, y, z, w, h, l);
export const oval = (p, c, x, y, z, w, h = w, l = w, n = 9) =>
  part(p, n > 6 ? sphere : minisphere, c, x, y, z, w, h, l);
export const cyl = (p, c, x, y, z, t, b, h, n = 12) =>
  part(p, new T.CylinderGeometry(t, b, h, n), c, x, y, z);
export function line(p, c, start, end, b, t = b, n = 8) {
  let a = V(...start),
    d = V(...end).sub(a),
    q = cyl(p, c, 0, 0, 0, t, b, d.length(), n);
  q.position.copy(a.addScaledVector(d, 0.5));
  q.quaternion.setFromUnitVectors(V(0, 1, 0), d.normalize());
  return q;
}
export function cord(p, c, pts, r = 0.012, n = 14) {
  return part(
    p,
    new T.TubeGeometry(
      new T.CatmullRomCurve3(pts.map((q) => V(...q))),
      n,
      r,
      6,
      false,
    ),
    c,
  );
}
export function ring(p, c, x, y, z, r, t, n = 20) {
  return part(p, new T.TorusGeometry(r, t, 6, n), c, x, y, z);
}
export function cloth(p, c, pts, idx) {
  let g = new T.BufferGeometry();
  g.setAttribute("position", new T.Float32BufferAttribute(pts.flat(), 3));
  g.setIndex(idx);
  g.computeVertexNormals();
  return part(p, g, c);
}
// Bake model-space transforms and material tints into a single indexed mesh per joint.
export function bake(p, shade) {
  p.updateMatrixWorld(true);
  let inv = p.matrixWorld.clone().invert(),
    v = [],
    n = [],
    co = [],
    idx = [],
    col = new T.Color(),
    pt = V(),
    nm = V();
  p.traverse((m) => {
    if (!m.isMesh) return;
    let g = m.geometry,
      a = g.attributes,
      mat = inv.clone().multiply(m.matrixWorld),
      nor = new T.Matrix3().getNormalMatrix(mat),
      base = v.length / 3;
    let tint = m.userData.tint ?? 0xffffff;
    for (let j = 0; j < a.position.count; j++) {
      pt.fromBufferAttribute(a.position, j).applyMatrix4(mat);
      nm.fromBufferAttribute(a.normal, j).applyMatrix3(nor).normalize();
      v.push(pt.x, pt.y, pt.z);
      n.push(nm.x, nm.y, nm.z);
      if (a.color) col.fromBufferAttribute(a.color, j);
      else col.set(tint);
      if (shade) shade(col, pt, tint);
      co.push(col.r, col.g, col.b);
    }
    let count = g.index ? g.index.count : a.position.count;
    for (let j = 0; j < count; j += 3) {
      let u = g.index ? g.index.getX(j) : j,
        w = g.index ? g.index.getX(j + 1) : j + 1,
        h = g.index ? g.index.getX(j + 2) : j + 2;
      if (mat.determinant() < 0) idx.push(base + u, base + h, base + w);
      else idx.push(base + u, base + w, base + h);
    }
  });
  let geo = new T.BufferGeometry();
  for (let [k, a] of [
    ["position", v],
    ["normal", n],
    ["color", co],
  ])
    geo.setAttribute(k, new T.Float32BufferAttribute(a, 3));
  geo.setIndex(idx);
  p.clear();
  let m = new T.Mesh(geo, material);
  m.castShadow = true;
  m.receiveShadow = true;
  p.add(m);
  return m;
}
const bladeMesh = forgedBlade();
let skinTone,
  lamellar,
  textures,
  ironwork,
  brass,
  leather,
  quilt,
  bronze,
  steel,
  glove,
  equine;
export function equip(tex) {
  textures = tex;
  const detail = (color, map, bumpScale, reflection, shine) =>
    new T.MeshPhongMaterial({
      map,
      color,
      specular: reflection,
      shininess: shine,
      bumpMap: map,
      bumpScale,
      side: T.DoubleSide,
    });
  bronze = detail(0xcdb196, tex.steel, 0.0031, 0x514333, 18);
  brass = detail(0xffdb97, tex.steel, 0.002, 0x63533a, 15);
  leather = detail(0xffe3cd, tex.glove, 0.004, 0x39322d, 18);
  glove = detail(0xcfb49e, tex.glove, 0.0024, 0x4c463b, 19);
  ironwork = detail(0x554f45, tex.steel, 0.0049, 0x333532, 17);
  quilt = detail(0xd9cbad, tex.silk, 0.0052, 0x211914, 8);
  for (const item of [glove, leather]) wear(item, "hide", tex);
  wear(quilt, "cloth", tex);
  // The player's gauntlets share the sky and warm ground reflection.
  // Coarse tarnish and narrow tooling marks break up the highlights.
  for (const [index, metal] of [ironwork, bronze, brass].entries()) {
    metal.customProgramCacheKey = () => "burnished" + index;
    metal.onBeforeCompile = (shader) => {
      shader.uniforms.reflection = { value: tex.valley };
      shader.fragmentShader =
        "uniform sampler2D reflection;\n" +
        shader.fragmentShader.replace(
          "#include <opaque_fragment>",
          `
       vec3 eyeDir=normalize(vViewPosition);
       vec3 refl=reflect(-eyeDir,normal)*mat3(viewMatrix);
       float up=smoothstep(-.18,.13,refl.y);
       float rim=pow(max(0.,1.-abs(dot(eyeDir,normal))),3.);
       vec3 tint=${index === 0 ? "vec3(.83,.94,1.)" : "vec3(1.,.675,.32)"};
       vec3 sky=texture2D(reflection,vec2(.5+.45*refl.x,.42+.39*refl.y),1.8).rgb;
       float brushed=texture2D(map,vMapUv*vec2(8.,.69)).r;
       float worn=texture2D(map,vMapUv*vec2(2.,8.)).r;
       float wornEdge=1.-smoothstep(.011,.073,min(vMapUv.y,1.-vMapUv.y));
       vec3 env=mix(vec3(.082,.063,.041),vec3(.105,.14,.18)+sky*.47,up);
       float highlight=pow(max(0.,dot(refl,normalize(vec3(-.58,.71,-.31)))),49.);
       outgoingLight*=.70+.18*brushed;
       outgoingLight+=tint*(env*(.17+rim*.28+.22*worn)+.084*wornEdge+highlight*(.18+.41*brushed));
       #include <opaque_fragment>`,
        );
    };
  }
  for (const item of [ironwork, brass, bronze]) wear(item, "iron", tex);
  steel = detail(0xc0bab2, tex.steel, 0.00147, 0x8b877b, 48);
  steel.vertexColors = true;
  steel.onBeforeCompile = (s) => {
    s.uniforms.highSky = { value: tex.valley };
    s.fragmentShader =
      "uniform sampler2D highSky;\n" +
      s.fragmentShader.replace(
        "#include <opaque_fragment>",
        `
 vec3 dir=reflect(-normalize(vViewPosition),normal)*mat3(viewMatrix);
 vec3 skycol=texture2D(highSky,vec2(.5+.47*dir.x,.52+.42*dir.y)).rgb;
 float horizon=smoothstep(-.25,.18,dir.y+.11*dir.x);
 float polish=clamp(vColor.r,.22,1.4);
 vec3 env=mix(vec3(.035,.032,.032),vec3(.129,.145,.153)+skycol*.31,horizon);
 float band=sin(dir.x*9.+dir.y*7.+vMapUv.y*.67);
 env*=.78+.24*band;
 float bevel=pow(max(0.,1.-abs(dot(normalize(vViewPosition),normal))),3.);
 float glint=pow(max(0.,dot(dir,normalize(vec3(-.52,.74,.42)))),42.);
 float scratch=texture2D(map,vMapUv*vec2(5.1,.35)).r;
 float grind=texture2D(map,vMapUv*vec2(2.,.65)).r;
 float edge=smoothstep(1.,1.22,polish);
 float wear=.59+.46*scratch+.62*grind;
 outgoingLight=outgoingLight*.34+env*polish*wear+
    vec3(.32,.329,.33)*edge+
    vec3(1.,.92,.76)*(glint*.53+.136*bevel)*polish;
 #include <opaque_fragment>`,
      );
  };
  wear(steel, "iron", tex);
  skinTone = new T.MeshPhongMaterial({
    vertexColors: true,
    specular: 0x372622,
    shininess: 19,
    side: T.DoubleSide,
  });
  skinTone.onBeforeCompile = (sh) => {
    sh.vertexShader =
      "varying vec3 facePoint;\n" +
      sh.vertexShader.replace(
        "#include <begin_vertex>",
        "#include <begin_vertex>\nfacePoint=position;",
      );
    sh.fragmentShader =
      "varying vec3 facePoint;\n" +
      sh.fragmentShader
        .replace(
          "#include <map_fragment>",
          `
      vec3 cell=floor(facePoint*1040.);
      float grain=fract(sin(dot(cell,vec3(31.2,17.8,41.9)))*1127.31);
      float stubble=1.-smoothstep(-.201,-.145,facePoint.y);
      float detail=1.-smoothstep(.0015,.005,length(fwidth(facePoint)));
      vec3 speck=floor(facePoint*463.);
      float mark=fract(sin(dot(speck,vec3(53.2,71.8,18.4)))*8391.27);
      float cheek=exp(-length((abs(facePoint.xy)-vec2(.057,.11))*vec2(38.,56.)));
      float warmth=sin(214.*facePoint.x+128.*facePoint.y)*sin(189.*facePoint.z-138.*facePoint.x);
      diffuseColor.rgb*=1.+detail*(grain-.5)*.166+cheek*warmth*.13;
      diffuseColor.rgb*=1.-detail*cheek*smoothstep(.81,.97,mark)*.32;
      diffuseColor.rgb*=1.-stubble*.215*(1.-grain);
      float temple=smoothstep(.072,.124,abs(facePoint.x));
      float socket=exp(-length((vec2(abs(facePoint.x),facePoint.y)-vec2(.046,-.064))*vec2(41.,67.)));
      diffuseColor.rgb*=1.-.36*socket-.13*temple;
      diffuseColor.rgb*=mix(vec3(1.),vec3(1.09,.93,.88),cheek);
    `,
        )
        .replace(
          "#include <opaque_fragment>",
          `
       float grazing=pow(1.-abs(dot(normal,normalize(vViewPosition))),2.8);
       outgoingLight+=vec3(.112,.049,.022)*grazing*(.36+temple);
       outgoingLight+=diffuseColor.rgb*vec3(.082,.045,.022)*(1.-socket);
       #include <opaque_fragment>`,
        );
  };
  lamellar = new T.MeshPhongMaterial({
    vertexColors: true,
    side: T.DoubleSide,
    shininess: 25,
    specular: 0x443d34,
  });
  lamellar.onBeforeCompile = (sh) => {
    sh.uniforms.pitting = { value: tex.steel };
    sh.uniforms.reflection = { value: tex.valley };
    sh.vertexShader =
      "varying vec3 forged;\n" +
      sh.vertexShader.replace(
        "#include <begin_vertex>",
        "#include <begin_vertex>\nforged=position;",
      );
    sh.fragmentShader =
      "uniform sampler2D pitting,reflection; varying vec3 forged;\n" +
      sh.fragmentShader
        .replace(
          "#include <map_fragment>",
          `
      vec2 uvSteel=vec2(forged.x+.6*forged.z,forged.y+.31*forged.z);
      vec3 pits=texture2D(pitting,uvSteel*3.7).rgb;
      float polished=.61+.92*pits.r;
      float scoring=texture2D(pitting,uvSteel*vec2(3.,25.)).r;
      polished*=.86+.38*scoring;
      diffuseColor.rgb*=polished;`,
        )
        .replace(
          "#include <opaque_fragment>",
          `
      vec3 ray=reflect(-normalize(vViewPosition),normal)*mat3(viewMatrix);
      float horizon=smoothstep(-.28,.21,ray.y);
      float edge=pow(1.-clamp(abs(dot(normal,normalize(vViewPosition))),.0,1.),3.);
      float glint=pow(max(0.,dot(ray,normalize(vec3(-.61,.73,-.27)))),21.);
      vec3 sky=texture2D(reflection,vec2(.5+.45*ray.x,.46+.36*ray.y),2.).rgb;
      outgoingLight*=.67+.32*horizon;
      outgoingLight+=sky*horizon*(.08+.31*edge)*polished;
      float oil=texture2D(pitting,uvSteel*vec2(24.,1.86)).r;
      float rust=smoothstep(.27,.52,pits.r+.24*oil);
      outgoingLight=mix(outgoingLight,outgoingLight*vec3(1.24,.68,.39),rust*.64);
      outgoingLight*=.94+.15*oil;
      outgoingLight+=glint*vec3(.54,.41,.28)*polished*(.44+.95*scoring);
      outgoingLight+=mix(vec3(.016,.011,.006),vec3(.091,.115,.145),horizon)*polished*(.41+edge);
      #include <opaque_fragment>`,
        );
  };
  wear(lamellar, "iron", tex);
  equine = new T.MeshPhongMaterial({
    vertexColors: true,
    specular: 0x41372f,
    shininess: 13,
    side: T.DoubleSide,
  });
  equine.onBeforeCompile = (s) => {
    s.uniforms.coatMap = { value: tex.stallion };
    s.uniforms.rug = { value: tex.tack };
    s.vertexShader =
      "attribute vec3 coatPoint; varying vec3 pt;\n" +
      s.vertexShader.replace(
        "#include <begin_vertex>",
        "#include <begin_vertex>\npt=coatPoint;",
      );
    s.fragmentShader =
      "uniform sampler2D coatMap,rug; varying vec3 pt;\n" +
      s.fragmentShader
        .replace(
          "#include <map_fragment>",
          `
 vec2 q=vec2(pt.x+.77*pt.z,pt.y+.19*pt.z);
 q.y+=.035*sin(pt.z*5.3+pt.y*3.2)+.017*sin(pt.x*12.-pt.z*7.);
 vec3 coat=texture2D(coatMap,q*2.82).rgb;
 vec3 geoColor=diffuseColor.rgb;
 float gold=smoothstep(.34,.52,geoColor.r)*(1.-smoothstep(.05,.16,geoColor.b));
 float hairs=clamp(.47+coat.r*3.37,.39,1.68);
 float dap=texture2D(coatMap,q.yx*vec2(.79,1.6)).r;
 hairs*=.82+clamp(dap*1.6,.045,.45);
 
 float mask=(1.-smoothstep(-1.45,-1.07,pt.z))*smoothstep(1.32,1.56,pt.y);
 vec2 muzzleUV=vec2(pt.y-pt.z*.72,pt.x+.47*pt.y+.61*pt.z);
 float freckle=texture2D(coatMap,muzzleUV*vec2(1.92,3.8)).r;
 hairs*=mix(1.,clamp(.75+1.77*freckle,.74,1.36),mask);
 float groove=exp(-400.*pt.x*pt.x)*smoothstep(.62,.92,pt.z);
 float haunches=sin(pt.x*14.)*sin(pt.x*14.)*smoothstep(.46,.91,pt.z);
 float contour=smoothstep(.47,.78,pt.z)*(1.-smoothstep(1.33,1.54,pt.y));
 float muscle=sin(14.*abs(pt.x)+2.8*pt.y-1.7*pt.z);
 float dapple=texture2D(coatMap,q*1.43+vec2(.12,.4)).r;
 hairs*=(1.-.64*groove+.18*haunches)*(.9+min(dapple,.34)*.57+.16*contour*muscle);
 
 
 // The short guard hairs run down the cheek, then sweep back over
 // the shoulder. Sample them in coat space to avoid swimming in motion.
 float fiber=texture2D(coatMap,q*vec2(3.3,8.7)).r;
 float dapples=texture2D(coatMap,q.yx*vec2(.89,1.31)+.042*coat.rb).g;
 hairs*=clamp(.82+fiber*1.04+dapples*.39,.73,1.39);
 float fleck=texture2D(rug,q*3.).r;
 // Speckled coat, deep flank shadow and darker damp lower legs.
 vec2 coatArea=vec2(pt.y+.43*pt.x,pt.z-.18*pt.y);
 float bloom=texture2D(coatMap,coatArea*1.65+.026*q).r;
 float dappled=smoothstep(.055,.19,bloom)*(1.-smoothstep(.20,.42,bloom));
 float guardHair=texture2D(coatMap,vec2(q.x*12.,q.y*2.7+q.x*1.42)).r;
 hairs*=.83+.29*dappled+.36*guardHair;
 float lower=1.-smoothstep(.096,.81,pt.y+guardHair*.063);
 float gray=smoothstep(.29,.64,geoColor.g);
 float dappling=texture2D(coatMap,coatArea*vec2(2.7,1.82)).g;
 hairs*=mix(1.,.72+.42*dappled+.33*dappling,gray);
 diffuseColor.rgb*=mix(hairs,.55+fleck*2.7,gold);
 diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.037,.024,.013),lower*(.42+.24*dappled));
 diffuseColor.rgb*=1.-.12*smoothstep(1.33,1.57,pt.y)*(1.-smoothstep(.16,.42,abs(pt.z)));
 `,
        )
        .replace(
          "#include <opaque_fragment>",
          `
 float sheen=pow(max(0.,1.-abs(dot(normalize(vViewPosition),normal))),3.);
 vec3 fibreDir=normalize(mat3(viewMatrix)*vec3(.16,.35+pt.z*.23,1.));
 float hairLobe=pow(max(0.,1.-abs(dot(fibreDir,normalize(vViewPosition)+normalize(vec3(-.68,.72,-.4))))),8.);
 outgoingLight+=sqrt(max(vec3(0.),diffuseColor.rgb))*(.115*hairLobe+.044*sheen)*(.57+.48*fiber);
 outgoingLight*=1.-.22*(1.-smoothstep(.42,1.33,pt.y));
 vec3 ray=reflect(-normalize(vViewPosition),normal)*mat3(viewMatrix);
 float lobe=pow(max(0.,dot(ray,normalize(vec3(-.56,.78,-.19)))),6.);
 float gloss=.22+.78*smoothstep(.05,.35,coat.r);
 outgoingLight+=vec3(.046,.055,.063)*lobe*gloss;
 outgoingLight+=.083*sheen*vec3(1.1,1.,.84)*hairs;
 outgoingLight+=diffuseColor.rgb*.117;
 // Soft sky bounce reveals the plane of the nose on very dark coats.
 outgoingLight+=mask*vec3(.021,.024,.028)*(.22+.88*abs(normal.x))*(.68+dapples);
 #include <opaque_fragment>`,
        );
  };
}
function coat(mesh) {
  const g = mesh.geometry;
  if (!g.hasAttribute("coatPoint"))
    g.setAttribute("coatPoint", g.attributes.position);
  mesh.material = equine;
  return mesh;
}
function addGeo(p, g, mat, x = 0, y = 0, z = 0) {
  let m = new T.Mesh(g, mat);
  m.position.set(x, y, z);
  m.castShadow = m.receiveShadow = true;
  p.add(m);
  return m;
}
function band(p, mat, r, y, h, w = r) {
  return addGeo(p, new T.CylinderGeometry(r, w, h, 32), mat, 0, y, 0);
}
export function shield(p, c, detailed = false) {
  const a = G(p),
    rad = 0.345;
  const mat = new T.MeshPhongMaterial({
    map: textures.kalkan,
    color: detailed ? 0xd8c6af : 0xfff8e7,
    bumpMap: textures.kalkan,
    bumpScale: 0.006,
    specular: 0x302821,
    shininess: 17,
    side: T.DoubleSide,
  });
  let pos = [],
    idx = [],
    uv = [],
    n = detailed ? 80 : 36;
  for (let j = 0; j <= 24; j++) {
    let t = j / 24,
      r = rad * t;
    for (let i = 0; i <= n; i++) {
      let ang = (i * TAU) / n,
        x = t * cos(ang),
        y = t * sin(ang),
        k = pos.length / 3;
      let depth =
        0.012 +
        0.049 * (1 - t * t) +
        0.049 * Math.sqrt(Math.max(0, 1 - (t / 0.195) ** 2)) +
        0.008 * Math.exp(-Math.pow((t - 0.935) / 0.026, 2));
      pos.push(x * rad, y * rad, depth);
      uv.push(0.5 + 0.489 * x, 0.5 + 0.489 * y);
      if (j && i) idx.push(k - n - 2, k - 1, k, k - n - 2, k, k - n - 1);
    }
  }
  let g = new T.BufferGeometry();
  g.setAttribute("position", new T.Float32BufferAttribute(pos, 3));
  g.setAttribute("uv", new T.Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  g.computeVertexNormals();
  addGeo(a, g, mat);
  let disk = band(a, ironwork, rad, 0, 0.025);
  disk.rotation.x = PI / 2;
  for (let [r, w, m, z] of [
    [0.344, 0.007, ironwork, 0.012],
    [0.337, 0.0034, brass, 0.022],
    [0.071, 0.0035, bronze, 0.063],
  ]) {
    addGeo(a, new T.TorusGeometry(r, w, 6, n), m, 0, 0, z);
  }
  if (!detailed) {
    // Dyed leather inlay with paired bronze borders and hammered bosses.
    mat.onBeforeCompile = (shader) => {
      shader.uniforms.livery = { value: new T.Color(c) };
      shader.fragmentShader =
        "uniform vec3 livery;\n" +
        shader.fragmentShader.replace(
          "#include <map_fragment>",
          `
        #include <map_fragment>
        vec2 q=vMapUv-vec2(.5);
        float radius=length(q);
        float ring=1.-smoothstep(.027,.035,abs(radius-.36));
        vec3 hide=livery*(.31+1.42*diffuseColor.r);
        diffuseColor.rgb=mix(diffuseColor.rgb,hide,.83*ring);
        `,
        );
    };
    const trim = G(a);
    for (const r of [0.229, 0.278]) {
      ring(trim, 0xac8549, 0, 0, 0.063 - 0.049 * (r / rad) ** 2, r, 0.004, 40);
    }
    for (let i = 0; i < 16; i++) {
      const k = (i * TAU) / 16;
      oval(
        trim,
        0xeac184,
        0.254 * cos(k),
        0.254 * sin(k),
        0.036,
        0.009,
        0.009,
        0.006,
        5,
      );
    }
    bake(trim);
  }
  if (detailed) {
    // Raised hide binding and burnished reinforcing rings on the inner bowl.
    for (const [r, thick, z, metal] of [
      [0.34, 0.01, 0.021, leather],
      [0.326, 0.0042, 0.032, bronze],
      [0.298, 0.0022, 0.034, ironwork],
      [0.177, 0.0043, 0.051, bronze],
      [0.17, 0.0025, 0.052, ironwork],
      [0.113, 0.008, 0.061, leather],
    ])
      addGeo(a, new T.TorusGeometry(r, thick, 9, n), metal, 0, 0, z);
    const stud = new T.InstancedMesh(
      new T.SphereGeometry(0.006, 10, 6),
      bronze,
      48,
    );
    const matrix = new T.Matrix4();
    for (let j = 0; j < 48; j++) {
      const radius = j < 32 ? 0.314 : 0.155;
      const az = (j * TAU) / (j < 32 ? 32 : 16);
      matrix.makeTranslation(
        radius * sin(az),
        radius * cos(az),
        j < 32 ? 0.032 : 0.055,
      );
      stud.setMatrixAt(j, matrix);
    }
    a.add(stud);
    // Soft contact beneath the hand and raised straps.
    mat.onBeforeCompile = (shader) => {
      shader.fragmentShader = shader.fragmentShader.replace(
        "#include <opaque_fragment>",
        `
        vec2 palm=vMapUv-vec2(.52,.48);
        float ao=exp(-dot(palm*vec2(5.5,3.9),palm*vec2(5.5,3.9)));
        float rim=smoothstep(.39,.49,distance(vMapUv,vec2(.5)));
        float abrasion=texture2D(map,vMapUv*2.63).r;
        float scar=smoothstep(.22,.58,abrasion)*rim;
        outgoingLight*=1.-.63*ao-.31*rim;
        outgoingLight+=vec3(.13,.081,.039)*scar;
        #include <opaque_fragment>`,
      );
    };
  }
  return a;
}
// Merge static pieces once per material. Keep wrists, handles and articulated
// parts in their own transforms for animation.
function batchDetails(group) {
  const batches = new Map();
  for (const child of group.children) {
    if (!child.isMesh || child.isInstancedMesh) continue;
    const list = batches.get(child.material) ?? [];
    list.push(child);
    batches.set(child.material, list);
  }
  for (const [material, meshes] of batches) {
    if (meshes.length < 2) continue;
    const geometry = mergeGeometries(
      meshes.map((mesh) => {
        mesh.updateMatrix();
        return mesh.geometry.clone().applyMatrix4(mesh.matrix);
      }),
    );
    group.remove(...meshes);
    addGeo(group, geometry, material);
  }
}
// Keep the shared blade geometry, but give each weapon its own stain uniform.
function saberFinish() {
  const m = steel.clone(),
    blood = { value: 0 };
  m.userData.blood = blood;
  m.customProgramCacheKey = () => "saber-streaks";
  m.onBeforeCompile = (sh, renderer) => {
    steel.onBeforeCompile(sh, renderer);
    sh.uniforms.bladeBlood = blood;
    sh.fragmentShader =
      "uniform float bladeBlood;\n" +
      sh.fragmentShader.replace(
        "#include <opaque_fragment>",
        `
   if(bladeBlood>0.){
     float t=vMapUv.y/2.3;
     float across=(vMapUv.x-.11)/.28;
     float streak=texture2D(grainMap,vec2(across*.7,t*2.8)).r;
     float broken=texture2D(grainMap,vec2(across*.26,t*11.)).g;
     float depth=t+.21*streak+.16*broken+.036*sin(29.*t+across*4.)-.18*across;
     float film=smoothstep(.70-.37*bladeBlood,.75-.37*bladeBlood,depth);
     float spots=smoothstep(.31,.49,broken)*smoothstep(.19,.58,t);
     float rub=smoothstep(.035,.25,streak+.23*broken);
     float gaps=smoothstep(.065,.235,streak+.28*broken+.064*sin(60.*t+across*3.));
     float amount=max(spots,film*(.31+.69*gaps)*(1.-.58*smoothstep(.58,.96,across)));
     vec3 stain=mix(vec3(.075,.001,.002),vec3(.295,.005,.003),.21+.61*rub);
     outgoingLight=mix(outgoingLight,stain*(.51+.53*broken)+outgoingLight*vec3(.32,.051,.035),.94*amount);
   }
   #include <opaque_fragment>`,
      );
  };
  return m;
}
function playerSaber(parent) {
  const a = G(parent);
  band(a, leather, 0.023, -0.038, 0.24, 0.026);
  band(a, bronze, 0.031, -0.163, 0.04, 0.026);
  for (let j = 0; j < 4; j++)
    band(a, ironwork, 0.027, -0.148 + j * 0.012, 0.004);
  for (const side of [-1, 1]) {
    const quillon = G(a, side * 0.069, 0.086, 0);
    quillon.rotation.z = side * 1.38;
    band(quillon, bronze, 0.014, 0, 0.103, 0.011);
    addGeo(
      quillon,
      new T.SphereGeometry(0.016, 16, 10),
      brass,
      0,
      -0.051,
      0,
    ).scale.z = 0.71;
  }
  band(a, ironwork, 0.08, 0.083, 0.014, 0.085).scale.z = 0.59;
  for (let q of [1, -1])
    band(a, brass, 0.079, 0.083 + q * 0.008, 0.005, 0.082).scale.z = 0.606;
  band(a, bronze, 0.024, 0.108, 0.045, 0.033).scale.z = 0.74;
  for (let i = 0; i < 13; i++) {
    let d = (i * TAU) / 13;
    addGeo(
      a,
      new T.SphereGeometry(0.0046, 9, 6),
      brass,
      0.068 * cos(d),
      0.091,
      0.039 * sin(d),
    );
  }
  const finish = saberFinish();
  a.userData.blood = finish.userData.blood;
  addGeo(a, bladeMesh, finish);
  batchDetails(a);
  return a;
}
function forgedBlade() {
  const g = new T.BufferGeometry(),
    c = [],
    idx = [],
    v = [],
    uv = [];
  // Two bevels, a shallow fuller and a narrow spine. Close the rear face,
  // which becomes visible on the return stroke.
  const profile = [
    [-1, 0, 1.42],
    [-0.78, 0.0039, 1.58],
    [-0.69, 0.0046, 0.88],
    [0.04, 0.0057, 0.72],
    [0.13, 0.0043, 0.31],
    [0.38, 0.0042, 0.39],
    [0.49, 0.0057, 0.94],
    [0.79, 0.0052, 0.72],
    [1, 0.0034, 1.04],
    [1, -0.0034, 0.73],
    [0.79, -0.0052, 0.64],
    [0.49, -0.0057, 0.85],
    [0.38, -0.0042, 0.38],
    [0.13, -0.0043, 0.33],
    [0.04, -0.0057, 0.74],
    [-0.69, -0.0046, 0.82],
    [-0.78, -0.0039, 1.48],
    [-1, 0, 1.42],
  ];
  for (let j = 0; j <= 72; j++) {
    const t = j / 72,
      w = 0.023 * (1 - 0.22 * t + 0.13 * t ** 5) * (1 - t ** 17);
    const curve = 0.048 * t * t + 0.104 * t ** 4;
    for (const [k, [d, z, f]] of profile.entries()) {
      const u = v.length / 3;
      v.push(
        curve + w * d,
        0.124 + t * 0.964,
        z * (1 - 0.36 * t) * (1 - t ** 14),
      );
      uv.push(0.25 + d * 0.14, 2.3 * t);
      c.push(f * 0.93, f, f * 1.035);
      if (j && k) {
        const n = profile.length;
        idx.push(u - n - 1, u - n, u, u, u - 1, u - n - 1);
      }
    }
  }
  g.setAttribute("position", new T.Float32BufferAttribute(v, 3));
  g.setAttribute("uv", new T.Float32BufferAttribute(uv, 2));
  g.setAttribute("color", new T.Float32BufferAttribute(c, 3));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}
function grip(p) {
  let a = G(p);
  function ell(m, x, y, z, w, h, d) {
    let e = addGeo(a, new T.SphereGeometry(1, 22, 14), m, x, y, z);
    e.scale.set(w, h, d);
    return e;
  }
  // A padded palm, four individually curled fingers and the opposing thumb.
  ell(glove, 0.032, -0.026, 0.005, 0.052, 0.081, 0.055).rotation.z = -0.19;
  function padded(points, radius, mat) {
    const curve = new T.CatmullRomCurve3(points.map((q) => V(...q)));
    addGeo(a, new T.TubeGeometry(curve, 14, radius, 10, false), mat);
    for (const [x, y, z] of [points[0], points[points.length - 1]])
      ell(mat, x, y, z, radius, radius, radius);
  }
  for (let j = 0; j < 4; j++) {
    const y = 0.027 - 0.032 * j,
      radius = [0.018, 0.0185, 0.017, 0.015][j];
    padded(
      [
        [0.048, y, -0.011],
        [0.016, y, -0.037],
        [-0.026, y - 0.004, -0.031],
        [-0.043 + j * 0.002, y - 0.005, 0.004],
        [-0.028, y + 0.001, 0.029],
        [-0.002, y + 0.002, 0.038],
      ],
      radius,
      j % 2 ? leather : glove,
    );
    ell(ironwork, 0.057, y, 0.025, 0.022, 0.013, 0.023).rotation.y = -0.73;
    ell(brass, 0.067, y, 0.042, 0.004, 0.004, 0.004);
    padded(
      [
        [-0.036, y - 0.007, -0.029],
        [-0.051 + j * 0.002, y - 0.009, -0.009],
        [-0.051 + j * 0.002, y - 0.009, 0.016],
        [-0.033, y - 0.003, 0.041],
      ],
      0.0013,
      bronze,
    );
  }
  padded(
    [
      [0.038, -0.033, 0.031],
      [0.022, -0.009, 0.056],
      [-0.011, 0.016, 0.058],
      [-0.031, 0.033, 0.044],
    ],
    0.021,
    leather,
  );
  ell(glove, -0.027, 0.028, 0.045, 0.019, 0.019, 0.022);
  batchDetails(a);
  return a;
}
function groom(p, detail, tail, light, ear = 0, index = 0) {
  let pos = [],
    idx = [],
    col = [];
  const ran = rng((tail ? 6745 : 712) + index * 1831),
    count = ear ? 0 : detail ? 1570 : tail ? 690 : 875;
  function strand(ctrl, w, c) {
    const length = detail ? 10 : 7;
    for (let j = 0; j <= length; j++) {
      let t = j / length,
        s = 1 - t,
        b = w * (0.038 + 1.16 * (1 - t ** 1.65)),
        pt = [0, 0, 0];
      for (let axis = 0; axis < 3; axis++)
        pt[axis] =
          ctrl[0][axis] * s ** 3 +
          ctrl[1][axis] * 3 * t * s * s +
          ctrl[2][axis] * 3 * t * t * s +
          ctrl[3][axis] * t ** 3;
      let x = pt[0],
        y = pt[1],
        z = pt[2],
        n = pos.length / 3;
      pos.push(x - b, y - 0.32 * b, z, x + b, y + 0.32 * b, z);
      for (let k of [1, 0.74]) {
        let amp = k * (0.66 + sin(j * 0.75) * 0.16 + t * 0.43);
        col.push(c.r * amp, c.g * amp, c.b * amp);
      }
      if (j) idx.push(n - 2, n - 1, n, n, n - 1, n + 1);
    }
  }
  // A heavier forelock breaks up the straight line above the browband.
  if (!tail && !ear) {
    for (let k = 0; k < 158; k++) {
      const x = (ran() - 0.5) * 0.141,
        v = ran(),
        z = ran() * 0.06;
      const tint = new T.Color(light ? 0x928064 : 0x24170e).multiplyScalar(
        0.25 + ran(),
      );
      strand(
        [
          [x, 1.962, -1.16],
          [
            x - 0.031 + v * 0.022,
            2.046 +
              z * 1.36 -
              (0.056 * abs(x)) / 0.071 +
              0.029 * cos(71 * x + v),
            -1.313 - 0.021 * v,
          ],
          [x - 0.016 + 0.017 * sin(k), 1.933 + z, -1.377 - 0.016 * v],
          [
            x + 0.009 + 0.052 * v,
            1.936 + 0.028 * sin(k * 3.74) - 0.172 * v,
            -1.372 - 0.062 * v,
          ],
        ],
        0.001 + ran() * 0.003,
        tint,
      );
    }
  }
  if (!tail && !ear) {
    // Fine flyaways around the poll lift in the slipstream.
    for (let j = 0; j < 214; j++) {
      const d = ran() - 0.5,
        x = d * 0.164,
        y = 1.989 + ran() * 0.06;
      strand(
        [
          [x, 1.931, -1.145],
          [x + 0.028, y + 0.119 * ran(), -1.141],
          [x + 0.061 * d, y + 0.016, -1.012],
          [
            x + ran() * 0.064,
            y - 0.042 - 0.149 * ran(),
            -0.976 + ran() * 0.159,
          ],
        ],
        0.00052 + ran() * 0.00163,
        new T.Color(light ? 0xbb9c78 : 0x483122).multiplyScalar(0.3 + ran()),
      );
    }
  }
  for (let i = 0; i < count; i++) {
    let q = ran(),
      f = ran(),
      k = ran() - 0.5,
      dir = ran() < (index % 2 ? 0.24 : 0.81) ? -1 : 1;
    let amp = 0.24 + 0.98 * ran() ** 2,
      base = new T.Color(light ? 0x786344 : 0x261911).multiplyScalar(amp);
    if (ran() < 0.07) base.set(light ? 0xc3b79f : 0x624939);
    if (tail) {
      let x = (q - 0.5) * 0.141,
        z = 0.045 + 0.081 * f,
        tip = 0.26 + ran() * 0.291;
      strand(
        [
          [x, -0.041 * q * q, -0.047 + 0.028 * f],
          [x * 1.23, -0.162, z + 0.18],
          [x * 2.14 + 0.125 * k, -0.64, 0.18],
          [x * 1.64 + 0.337 * k, -0.764 - 0.48 * ran(), tip],
        ],
        0.0035 + ran() * 0.005,
        base,
      );
    } else {
      // A lock falls with its neighbours from the crest. Keep its roots
      // narrow, and taper the outside fibres around the cheek and neck.
      const lock = sin(39 * f + index) + 0.54 * cos(21 * f);
      let u = f * 0.725,
        x = k * 0.093 + 0.014 * lock,
        y = 1.944 - u * 0.52,
        z = -1.105 + u * 0.81,
        j = 0.011 + 0.073 * ran() + 0.022 * lock,
        d = dir * (0.078 + 0.137 * q + 0.018 * lock);
      let w = detail ? 0.00063 + 0.00223 * ran() : 0.0025 + 0.0049 * ran();
      strand(
        [
          [x, y - 0.031, z],
          [x + d * 0.19, y + j, z + 0.08],
          [x + d * 0.71, y + j * 0.76, z + 0.157],
          [
            x + d,
            y - 0.124 - 0.235 * q + 0.027 * lock,
            z + 0.16 + 0.12 * ran() + 0.04 * lock,
          ],
        ],
        w,
        base,
      );
    }
  }
  if (ear) {
    const side = ear;
    for (let i = 0; i < 298; i++) {
      let u = ran(),
        a = ran() * TAU;
      let x = side * (0.107 + 0.072 * u + 0.044 * cos(a) * (1 - u ** 4)),
        y = 1.986 + 0.194 * u,
        z = -1.136 - 0.053 * u + 0.05 * sin(a) * (1 - u ** 3);
      let c = new T.Color(0x654537).multiplyScalar(0.43 + 0.69 * ran());
      strand(
        [
          [x, y, z],
          [x + 0.002 * side, y + 0.01, z + 0.01],
          [x + 0.004 * side, y + 0.013, z + 0.011],
          [x + 0.004 * side, y + 0.013, z + 0.006],
        ],
        0.00073,
        c,
      );
    }
  }
  let geo = new T.BufferGeometry();
  geo.setAttribute("position", new T.Float32BufferAttribute(pos, 3));
  geo.setAttribute("color", new T.Float32BufferAttribute(col, 3));
  geo.setIndex(idx);
  geo.computeVertexNormals();
  let mat = new T.MeshPhongMaterial({
    vertexColors: true,
    side: T.DoubleSide,
    specular: detail ? 0x392e24 : 0x201c19,
    shininess: 28,
  });
  mat.onBeforeCompile = (s) => {
    s.fragmentShader = s.fragmentShader.replace(
      "#include <opaque_fragment>",
      `
 float sheen=pow(max(0.,1.-abs(dot(normal,normalize(vViewPosition)))),3.);
 outgoingLight+=sheen*.073*vec3(.96,.89,.8)+diffuseColor.rgb*.35;
 #include <opaque_fragment>`,
    );
  };
  let m = addGeo(p, geo, mat);
  if (!tail && !ear) {
    const original = mat.onBeforeCompile;
    const flow = (p.userData.flow = { value: 0 });
    mat.customProgramCacheKey = () => "mane";
    mat.onBeforeCompile = (sh) => {
      original(sh);
      sh.uniforms.mane = flow;
      sh.vertexShader =
        "uniform float mane;\n" +
        sh.vertexShader.replace(
          "#include <begin_vertex>",
          `
        #include <begin_vertex>
        float fly=smoothstep(1.946,2.06,position.y);
        transformed.x+=fly*.018*cos(mane*1.92+position.x*38.);
        transformed.y+=fly*.012*sin(mane*1.36+position.z*12.);
        float weight=smoothstep(-1.09,-.52,position.z);
        transformed.x+=.029*weight*sin(4.*position.z+position.x*9.+mane);
        transformed.y+=.022*weight*cos(11.*position.z+mane*1.45);
        float tips=smoothstep(.047,.21,abs(position.x));
        transformed.x+=.027*tips*sin(mane*2.37+position.z*15.);
        transformed.z+=.037*tips*cos(mane*1.66+position.y*13.);
      `,
        );
    };
  }
  m.castShadow = false;
  return m;
}
function ornaments(p) {
  for (let dir of [-1, 1]) {
    for (let j = 0; j < 5; j++) {
      let q = j / 4,
        x = dir * (0.02 + 0.124 * q),
        z = -0.944 - 0.106 * q * q;
      let g = addGeo(
        p,
        new T.SphereGeometry(j === 4 ? 0.019 : 0.009, 14, 9),
        brass,
        x,
        1.951 - 0.036 * q,
        z,
      );
    }
    let base = G(p, 0.123 * dir, 1.902, -0.99);
    addGeo(base, new T.TorusGeometry(0.036, 0.005, 8, 26), brass);
    addGeo(base, new T.SphereGeometry(0.031, 20, 12), bronze).scale.z = 0.36;
    addGeo(
      base,
      new T.SphereGeometry(0.012, 15, 10),
      ironwork,
      0,
      0,
      0.012,
    ).scale.z = 0.42;
    let pts = [
      V(0.146 * dir, 1.906, -1.01),
      V(0.202 * dir, 1.757, -0.872),
      V(0.289 * dir, 1.672, -0.594),
      V(0.33 * dir, 1.76, -0.23),
    ];
    addGeo(
      p,
      new T.TubeGeometry(new T.CatmullRomCurve3(pts), 24, 0.014, 9),
      leather,
    );
    for (let i = 0; i < 5; i++) {
      let d = i * 0.012;
      addGeo(
        p,
        new T.SphereGeometry(0.004, 8, 6),
        brass,
        (0.178 + 0.19 * d) * dir,
        1.84 - d,
        -0.917 + 0.92 * d,
      );
    }
  }
}
// Keep attachment points fixed. The same deformed vertices cast shadows,
// including the fly of the pennant and the unrestrained hem of the mantle.
function fabric(parent, mat, across, along, pose) {
  const geo = new T.PlaneGeometry(1, 1, across, along),
    pos = geo.attributes.position;
  const mesh = addGeo(parent, geo, mat);
  pos.setUsage(T.DynamicDrawUsage);
  geo.attributes.normal.setUsage(T.DynamicDrawUsage);
  function animate(time, pace, turn) {
    for (let j = 0; j <= along; j++)
      for (let k = 0; k <= across; k++)
        pose(
          pos,
          j * (across + 1) + k,
          k / across,
          j / along,
          time,
          pace,
          turn,
        );
    pos.needsUpdate = true;
    geo.computeVertexNormals();
  }
  animate(0, 0, 0);
  geo.computeBoundingSphere();
  geo.boundingSphere.radius += 0.28;
  return animate;
}
function mantle(p, i) {
  const cloth = quilt.clone();
  cloth.color.set(
    [0xffffff, 0xffddcb, 0x90c1c6, 0xb2b9ef, 0xffd38f, 0xecabbc][i],
  );
  return fabric(p, cloth, 24, 16, (pos, k, u, v, t, pace, turn) => {
    const x = 2 * u - 1;
    const hem = sm(0.66, 1, v);
    const ripple = sin(t * 1.32 - v * 6.4 + x * 2.3);
    const billow = sin(t - v * 5.4 + x * 1.47);
    const pleat = cos(10.7 * x + 0.46 * sin(v * 5 + x) + hem * 0.66 * ripple);
    pos.setXYZ(
      k,
      x * (0.246 + 0.081 * v) + hem * (0.021 * billow - turn * 0.082),
      0.461 -
        v * (0.621 + 0.075 * cos(x * 3.2)) +
        hem * (0.046 * pace + (0.009 + 0.029 * pace) * ripple),
      0.15 +
        0.113 * v +
        hem * (0.105 + pace * 0.14 + (0.03 + 0.043 * pace) * billow) +
        0.029 * pleat -
        0.091 * x * x,
    );
  });
}
function plume(head, c, i) {
  const tuft = G(head, 0, 0.215, 0),
    random = rng(172 + i);
  for (let j = 0; j < 46; j++) {
    const w = 0.004 + random() * 0.008,
      phase = random() * TAU,
      dx = cos(phase) * random(),
      dy = sin(phase) * random(),
      len = 0.32 + 0.169 * random();
    const tint = new T.Color(i === 1 ? 0x362b23 : c).multiplyScalar(
      0.42 + random() * 0.83,
    );
    if (j % 11 === 0) tint.lerp(new T.Color(0xe8c694), 0.28);
    const pts = [],
      idx = [];
    for (let k = 0; k <= 10; k++) {
      const v = k / 10,
        fan = 0.009 + 0.049 * sin(v * 2.4);
      const y = 0.127 * sin(v * 3.12) - 0.072 * v + dy * fan;
      const x = dx * fan + 0.014 * v * cos(phase + 5 * v);
      const z = v * len;
      const a = w * (1.12 - v * v);
      pts.push([x - a, y - a * dx, z], [x + a, y + a * dx, z]);
      const n = 2 * k;
      if (k) idx.push(n - 2, n - 1, n, n, n - 1, n + 1);
    }
    cloth(tuft, tint.getHex(), pts, idx);
  }
  const mesh = bake(tuft),
    pos = mesh.geometry.attributes.position;
  pos.setUsage(T.DynamicDrawUsage);
  const rest = pos.array.slice();
  return (time, pace, turn) => {
    for (let j = 0; j < pos.count; j++) {
      const x = rest[3 * j],
        y = rest[3 * j + 1],
        z = rest[3 * j + 2],
        flex = z * z * 4.2;
      const breeze = time - 12 * z + 4 * y;
      pos.setXYZ(
        j,
        x + flex * ((0.022 + 0.062 * pace) * sin(breeze) - turn * 0.14),
        y +
          flex *
            ((0.024 + 0.046 * pace) * cos(breeze * 1.5 + 6 * x) -
              0.123 * (1 - pace)),
        z * (0.85 + 0.15 * pace),
      );
    }
    pos.needsUpdate = true;
    mesh.geometry.computeVertexNormals();
  };
}
function rivalSaber(p) {
  const a = G(p);
  cyl(a, hide, 0, -0.036, 0, 0.023, 0.026, 0.255);
  cyl(a, gold, 0, -0.16, 0, 0.036, 0.025, 0.042);
  oval(a, 0x94602b, 0, -0.185, 0, 0.032, 0.018, 0.036);
  cyl(a, iron, 0, 0.087, 0, 0.084, 0.089, 0.023, 24).scale.z = 0.71;
  cyl(a, gold, 0, 0.101, 0, 0.082, 0.086, 0.006, 24).scale.z = 0.71;
  cyl(a, 0xf4d592, 0, 0.11, 0, 0.025, 0.035, 0.038);
  for (const side of [-1, 1]) {
    line(
      a,
      gold,
      [side * 0.056, 0.087, 0],
      [side * 0.122, 0.071, 0],
      0.013,
      0.009,
    );
    oval(a, 0xca9c56, side * 0.12, 0.073, 0, 0.015);
  }
  bake(a);
  // Transfer just the blade to the foreground during a close-range deflection.
  const edge = addGeo(a, bladeMesh, saberFinish());
  return { hilt: a, edge };
}
export function spear(p, c, throwing = false) {
  let a = G(p);
  cyl(a, hide, 0, 0, 0, 0.019, 0.023, 2.74);
  for (let y of [1.12, 1.22, 1.29, 1.34, -1.33])
    cyl(a, gold, 0, y, 0, 0.025, 0.026, 0.036);
  cyl(a, 0xa7b4bc, 0, 1.52, 0, 0.001, 0.063, 0.28, 4);
  cyl(a, iron, 0, 1.36, 0, 0.065, 0.022, 0.064, 4);
  if (throwing) {
    for (let k = -9; k < 10; k++)
      cyl(
        a,
        k % 3 ? 0x47251a : 0x854a2b,
        0,
        k * 0.016,
        0,
        0.024,
        0.024,
        0.015,
        12,
      );
    for (const y of [-0.164, 0.164, 0.98, 1.08])
      cyl(a, 0xd2a566, 0, y, 0, 0.025, 0.025, 0.015, 16);
    for (let k = 0; k < 12; k++)
      line(
        a,
        k % 2 ? 0xb97436 : 0xc4965b,
        [0.019 * sin(k), 0.28, 0.019 * cos(k)],
        [0.019 * sin(k + 0.38), 0.95, 0.019 * cos(k + 0.38)],
        0.0016,
        0.0011,
        4,
      );
    for (const side of [-1, 1]) {
      line(
        a,
        0xe4e9f1,
        [0.059 * side, 1.38, 0],
        [0, 1.66, 0],
        0.004,
        0.0004,
        5,
      );
      line(
        a,
        0x354049,
        [0, 1.37, side * 0.063],
        [0, 1.65, side * 0.003],
        0.004,
        0.0002,
        4,
      );
    }
    const mesh = bake(a);
    mesh.material = material.clone();
    mesh.material.specular.setHex(0x654c35);
    mesh.material.shininess = 19;
    wear(mesh.material, "wood", textures);
  } else {
    const staff = bake(a);
    staff.material = wear(material.clone(), "wood", textures);
  }
  const clothMat = new T.MeshPhongMaterial({
    color: c,
    specular: 0x342721,
    side: T.DoubleSide,
    shininess: 12,
  });
  wear(clothMat, "cloth", textures);
  const flag = fabric(a, clothMat, 6, 17, (pos, k, u, v, t, pace, turn) => {
    const fly = v * (0.74 - 0.14 * sm(0.54, 1, v) * (1 - Math.abs(u * 2 - 1)));
    const flutter = sin(1.22 * t - 11 * fly + 0.64 * u);
    if (throwing) {
      // The long axis of a thrown shaft is local +Y. Trail the swallowtail
      // along -Y with enough bow to keep it visible in profile.
      const bow = Math.sin(v * 2.39);
      pos.setXYZ(
        k,
        0.018 +
          fly * (0.086 * flutter + 0.052 * cos(t - 7 * fly)) +
          bow * 0.066,
        1.282 - 0.157 * u - fly * (0.94 + 0.16 * pace),
        -0.012 -
          bow * (0.16 + 0.046 * flutter) -
          fly * (0.07 + 0.21 * u + 0.058 * sin(t - 6 * fly)),
      );
      return;
    }
    pos.setXYZ(
      k,
      fly * (0.113 * flutter + 0.064 * cos(t * 0.79 - 6 * fly) - 0.17 * turn),
      1.283 -
        0.133 * u * (1 - 0.53 * v) -
        fly * (0.39 - 0.28 * pace) +
        fly * 0.057 * sin(t - fly * 10),
      0.013 + fly * (0.85 + 0.12 * pace),
    );
  });
  a.userData.wave = flag;
  return a;
}
// Both gauntlets are children of a physical handle. Each wrist follows its hand,
// while the elbow remains on the rider's side of the camera through the swing.
function bracer(root, side, injuries) {
  const joint = G(root),
    base = V(0, -1, 0),
    direction = V(),
    wrist = V(),
    elbow = V();
  const scale = 0.42;
  band(joint, glove, 0.048, -0.03, 0.089, 0.057);
  band(joint, leather, 0.055, -0.106, 0.124, 0.071);
  // Gathered sleeve behind the overlapping scales of the vambrace.
  const sleeve = new T.CylinderGeometry(0.071, 0.102, 0.365, 36, 36);
  const pos = sleeve.attributes.position;
  for (let j = 0; j < pos.count; j++) {
    const y = pos.getY(j),
      x = pos.getX(j),
      z = pos.getZ(j);
    const radius =
      1 +
      0.049 * sin(117 * y + 11 * x + 2 * sin(z * 23)) +
      0.029 * cos(y * 66 - z * 27);
    pos.setXYZ(j, x * radius, y, z * radius);
  }
  sleeve.computeVertexNormals();
  addGeo(joint, sleeve, quilt, 0, -0.319, 0);
  for (let i = 0; i < 5; i++) {
    const rad = 0.059 + i * 0.0043,
      d = 0.047 + i * 0.042;
    band(
      joint,
      i === 0 || i === 4 ? bronze : ironwork,
      rad,
      -d,
      0.042,
      rad + 0.005,
    );
    band(joint, brass, rad + 0.005, -d - 0.016, 0.0036);
    for (let k = -1; k <= 1; k++) {
      let a = k * 0.62 + side * 0.42;
      addGeo(
        joint,
        new T.SphereGeometry(0.004, 8, 5),
        brass,
        sin(a) * (rad + 0.0025),
        -d,
        cos(a) * (rad + 0.0025),
      );
    }
  }
  // Overlapping hide stays with a line of worn saddle stitches.
  for (const d of [-1, 1]) {
    for (let k = 0; k < 17; k++) {
      const y = -0.037 - k * 0.0132,
        r = 0.064 + 0.108 * (-y - 0.042),
        a = d * 0.79 + side * 0.23;
      addGeo(
        joint,
        new T.CylinderGeometry(0.0011, 0.00135, 0.008, 5),
        bronze,
        Math.sin(a) * r,
        y,
        Math.cos(a) * r,
      );
    }
  }
  for (let u = 0; u < 3; u++)
    band(
      joint,
      u === 1 ? brass : leather,
      0.086 + u * 0.002,
      -0.26 - u * 0.012,
      0.012,
    );
  batchDetails(joint);
  for (const mesh of joint.children)
    if (mesh.isMesh) injuryMaterial(mesh, injuries, side);
  return (palm, aspect, action) => {
    palm.updateWorldMatrix(true, false);
    wrist.set(0.045, -0.057, 0.022).applyMatrix4(palm.matrixWorld);
    elbow.set(
      side * Math.min(0.385, aspect * 0.216) * (1 - 0.36 * action),
      -0.385 + 0.034 * action,
      -0.217 - 0.038 * action,
    );
    joint.position.copy(wrist);
    direction.copy(elbow).sub(wrist);
    joint.scale.y = clamp(direction.length() / scale, 0.86, 1.36);
    joint.quaternion.setFromUnitVectors(base, direction.normalize());
  };
}
function shieldHandle(parent) {
  // The paired grips are raised off the inner face, with a hand wrapped around the bar.
  const center = G(parent, 0.015, -0.008, 0.181);
  const hand = grip(center);
  hand.scale.set(-1.16, 1.16, 1.16);
  band(center, leather, 0.022, 0, 0.246, 0.023);
  for (const side of [-1, 1]) {
    let y = side * 0.107;
    band(center, brass, 0.028, y, 0.025);
    let mount = G(center, 0, y, -0.071);
    mount.rotation.x = PI * 0.5;
    band(mount, ironwork, 0.017, 0, 0.159, 0.024);
    band(mount, bronze, 0.037, -0.052, 0.019);
    const strap = addGeo(
      parent,
      new T.BoxGeometry(0.054, 0.128, 0.014),
      leather,
      0.015,
      side * 0.166,
      0.057,
    );
    strap.rotation.x = -side * 0.15;
    addGeo(
      parent,
      new T.SphereGeometry(0.011, 14, 8),
      brass,
      0.015,
      side * 0.211,
      0.06,
    );
  }
  return hand;
}
// Rotate the edge onto the moving strike line, preserving the roll of
// the forged blade. Ease into the bind before impact, then let it slip.
function guideEdge(blade, contact, elapsed, strength) {
  const w =
    sm(0.129, contactTime, elapsed) *
    sm(contactTime + 0.128, contactTime, elapsed);
  if (w <= 0) return;
  const axis = V(0.099, 1, 0).normalize().applyQuaternion(blade.quaternion);
  const line = contact.sub(blade.position).normalize();
  const rotation = new T.Quaternion().setFromUnitVectors(axis, line);
  const limit = Math.min(
    1,
    1.25 / Math.max(0.01, 2 * Math.acos(clamp(rotation.w, -1, 1))),
  );
  blade.quaternion.premultiply(
    new T.Quaternion().slerp(rotation, w * strength * limit),
  );
}
export function weapons(camera) {
  const wound = bleeding(camera, true);
  let root = G(camera),
    blade = G(root),
    hand = grip(blade),
    s = playerSaber(blade);
  let guard = shield(root, 0x194446, true),
    left = shieldHandle(guard);
  const injuries = injuryUniform();
  const lance = spear(root, 0xbd2914, true),
    spearHand = grip(root);
  let rightArm = bracer(root, 1, injuries),
    leftArm = bracer(root, -1, injuries);
  s.scale.setScalar(0.928);
  guard.scale.setScalar(0.744);
  lance.scale.setScalar(0.84);

  batchDetails(guard);
  const flash = new T.PointLight(0xffb671, 0, 0.46, 1.7);
  const flecks = new T.InstancedMesh(
    new T.OctahedronGeometry(1),
    new T.MeshBasicMaterial({
      color: 0xffce76,
      transparent: true,
      depthWrite: false,
      blending: T.AdditiveBlending,
    }),
    15,
  );
  flecks.frustumCulled = false;
  root.add(flash, flecks);
  const spark = new T.Object3D(),
    origin = V();
  const random = rng(911);
  const grains = Array.from({ length: 15 }, () => ({
    dx: random() * 3.8 - 1.9,
    dy: random() * 2.6 - 0.76,
    dz: random() * 0.68,
    length: 0.009 + random() * 0.017,
    life: 0.047 + random() * 0.114,
  }));
  const incoming = addGeo(root, bladeMesh, saberFinish()),
    strikePoint = V(),
    localHit = V();
  incoming.castShadow = false;
  const bladeAxis = V(),
    point = V(),
    anchor = V();
  function parry(r, motion, intercept, side, from) {
    const age = 0.33 - r.parry;
    flecks.visible = age < 0.16;
    flash.intensity = 0.037 * motion * sm(0.093, 0, age);
    incoming.visible = intercept !== null;
    if (!flecks.visible && !incoming.visible) return;
    guard.updateMatrix();
    origin
      .set(side < 0 ? 0.094 : 0.235, side < 0 ? 0.321 : 0.246, 0.019)
      .applyMatrix4(guard.matrix);
    if (incoming.visible) {
      // The blade meets the same measured point on the bronze rim as the
      // flash. The last part of the blade passes behind the face of the guard.
      const away =
        intercept < 0 ? sm(0, 0.144, -intercept) : sm(0.033, 0.223, intercept);
      // The hilt lives in the race scene, the shield in the foreground.
      // Preserve the screen bearing when bringing the opponent's hand into
      // this camera, then solve the edge between these two moving anchors.
      strikePoint.copy(origin);
      strikePoint.x += side * 0.44 * away;
      strikePoint.y += (intercept < 0 ? 0.73 : 0.63) * away;
      strikePoint.z -= 0.009 + 0.17 * away;
      anchor.copy(from);
      if (anchor.z < -1.88) anchor.multiplyScalar(-1.88 / anchor.z);
      bladeAxis.copy(strikePoint).sub(anchor);
      const length = bladeAxis.length();
      const stretch = clamp(length / 0.855, 0.55, 2.35);
      incoming.scale.set(1.12, stretch, 1);
      point.set(0.096, 0.85 * stretch, 0).normalize();
      incoming.quaternion.setFromUnitVectors(point, bladeAxis.normalize());
      localHit
        .set(0.096, 0.974 * stretch, 0)
        .applyQuaternion(incoming.quaternion);
      incoming.position.copy(strikePoint).sub(localHit);
    }
    if (!flecks.visible) return;
    flash.position.copy(origin);
    flash.position.z += 0.067;
    flecks.material.opacity = 0.94 * sm(0.16, 0.018, age);
    grains.forEach(({ dx, dy, dz, length, life }, i) => {
      spark.position.set(
        origin.x + age * dx,
        origin.y + age * (dy - 4.905 * age),
        origin.z + age * dz,
      );
      const fade = sm(life, 0, age);
      spark.scale.set(0.0017 * fade, length * fade, 0.0017 * fade);
      spark.rotation.z = -Math.atan2(dx, dy - 9.81 * age);
      spark.updateMatrix();
      flecks.setMatrixAt(i, spark.matrix);
    });
    flecks.instanceMatrix.needsUpdate = true;
  }
  let block = 0,
    liftSpeed = 0,
    braceSide = 0;
  const cut = new Float32Array(6);
  return (
    r,
    t,
    finishing,
    dt = 0.016,
    motion = 1,
    threat = 0,
    intercept = null,
    hiltPoint = null,
    fallShotWeight = 0,
    target = null,
    incomingBlood = 0,
  ) => {
    s.userData.blood.value = r.bladeBlood ?? 0;
    incoming.material.userData.blood.value = incomingBlood;
    const aspect = camera.aspect,
      rx = Math.min(0.443, aspect * 0.214);
    const phase = clamp((cutDuration - r.slash) / cutDuration);
    const swing = sin(PI * phase) ** 2;
    const shoulder = sm(0.04, 0.32, phase) * sm(0.83, 0.52, phase);
    const recoilGuard = recoil(r.parry, 0.33),
      bounce = recoil(r.deflected, 0.31);
    const hit = recoil(r.attackFX, 0.21);
    const breath = 0.004 * sin(t * 1.95) + motion * 0.008 * cos(r.walk);
    // Critically damped lift with a little extra travel on a successful block.
    const raise = (r.guard || r.parry > 0.16) && !finishing ? 1 : 0;
    updateInjury(injuries, r);
    const spring = raise ? 26 : 15,
      elapsed = Math.min(0.32, dt);
    const v0 = liftSpeed + spring * (block - raise),
      decay = Math.exp(-spring * elapsed);
    block = raise + (block - raise + v0 * elapsed) * decay;
    liftSpeed = (liftSpeed - spring * v0 * elapsed) * decay;
    braceSide = lerp(
      braceSide,
      r.parry > 0 ? r.impactSide : threat,
      1 - Math.exp(-dt * 17),
    );
    wound(r);
    const fall = sm(0.03, 0.54, r.fall?.age || 0);
    root.position.y = -fall * 0.92 - fallShotWeight * 0.28;
    root.rotation.z =
      fall * r.impactSide * 0.48 +
      motion * (0.028 * r.sign * shoulder - 0.038 * braceSide * recoilGuard);
    root.position.z = 0.032 * recoilGuard + 0.019 * hit;
    const draw = sm(0.33, 1, r.draw),
      swap = sm(0, 0.42, r.draw);
    const castAge = r.cast ? castDuration - r.cast : 0;
    const windup = sm(0, 0.081, castAge) * sm(0.17, 0.081, castAge);
    const push = sm(0.061, releaseTime + 0.055, castAge);
    const returnHand = sm(0.183, 0.392, castAge);
    const stow = 1 - draw + returnHand;
    const reach = push * (1 - returnHand);
    blade.visible = r.draw < 0.42;
    lance.visible = r.draw > 0.33 && !r.spent;
    if (lance.visible) lance.userData.wave(t * 7.4, 0.4, 0);
    spearHand.visible = r.draw > 0.33;
    lance.position.set(
      rx *
        (0.93 +
          0.11 * windup -
          0.5 * reach +
          0.45 * stow +
          0.33 * r.aimX * reach),
      -0.134 +
        0.177 * windup +
        0.139 * reach +
        breath -
        0.86 * stow +
        0.185 * r.aimY * reach,
      -0.549 + 0.13 * windup - 0.376 * reach,
    );
    lance.rotation.set(
      -1.23 + 0.28 * windup - 0.335 * push + 0.12 * r.aimY,
      0.204 - 0.27 * r.aimX - 0.093 * windup,
      -0.11 + 0.09 * reach,
      "YXZ",
    );
    spearHand.position.copy(lance.position);
    spearHand.rotation.copy(lance.rotation);
    spearHand.rotation.z += 0.66 * sm(releaseTime, 0.32, castAge);
    root.position.y -= finishing * 0.24;
    sampleCut(cut, r.slash, r.sign);
    const drive =
      r.reachForward *
      sm(0.13, contactTime, cutDuration - r.slash) *
      sm(0.23, cutDuration - contactTime, r.slash);
    cut[3] -= 0.55 * drive;
    cut[4] *= 1 - 0.73 * drive;
    cut[0] = lerp(cut[0], 0.18, drive);
    cut[2] -= 0.072 * drive + 0.054 * shoulder;
    // The shield takes the force through the forearm and the sword yields
    // away from its rim. Keep both wrists moving through the recovery.
    cut[0] += 0.089 * block - 0.056 * r.sign * shoulder;
    cut[4] -= 0.078 * block;
    blade.position.set(
      rx * (cut[0] + 0.038 * block) + 0.008 * sin(r.walk * 0.5),
      cut[1] + breath - 0.033 * block + 0.038 * bounce - 0.81 * swap,
      cut[2] + 0.068 * bounce + 0.021 * hit + 0.016 * block,
    );
    blade.rotation.set(
      cut[3] + 0.18 * bounce + 0.09 * hit + 0.016 * cos(r.walk) - 0.64 * swap,
      cut[5] + 0.22 * bounce - 0.17 * block,
      cut[4] +
        0.018 * sin(2 * t) +
        0.024 * sin(r.walk) +
        r.sign * (0.34 * bounce + 0.084 * hit) -
        0.106 * block,
      "ZXY",
    );
    guard.position.set(
      -rx * (1.245 - block * (0.564 + 0.092 * braceSide)) - 0.056 * swing,
      -0.302 +
        block * 0.132 -
        0.064 * swing +
        breath -
        0.071 * recoilGuard -
        0.145 * draw +
        0.047 * sin(block * PI),
      -0.841 +
        0.107 * block +
        0.087 * recoilGuard -
        0.108 * sin(PI * block) -
        0.035 * swing,
    );
    guard.rotation.set(
      -0.31 + 0.32 * block - 0.22 * recoilGuard,
      0.54 -
        0.315 * block -
        0.29 * braceSide * block +
        0.19 * recoilGuard * r.impactSide,
      -0.16 - 0.33 * block + 0.08 * swing - 0.12 * recoilGuard,
      "YXZ",
    );
    const shock = response(r);
    if (shock) {
      guard.rotation.x -= motion * (shock.guard * 0.25 + shock.pitch * 0.29);
      guard.position.z += motion * shock.guard * 0.092;
      blade.rotation.z += motion * shock.roll * 0.63;
      blade.position.y -= motion * shock.wrist * 0.52;
    }
    if (target && target.z < -0.15) {
      // Project the target ray onto the swept blade, so the tip reads at
      // the same screen location through both cameras' field of view.
      // Keep some separation between the forearm and blade in a
      // lengthwise cut down the trail, even when the target is centred.
      const press =
        sm(0.13, contactTime, cutDuration - r.slash) *
        sm(contactTime + 0.12, contactTime, cutDuration - r.slash);
      blade.position.x += rx * 0.4 * press * drive;
      blade.position.y -= 0.048 * press * drive;
      const hilt = blade.position
        .clone()
        .applyQuaternion(root.quaternion)
        .add(root.position);
      target.normalize();
      const along = target.dot(hilt);
      const dist =
        along +
        Math.sqrt(Math.max(0.08, 0.86 ** 2 - hilt.lengthSq() + along ** 2));
      target
        .multiplyScalar(dist)
        .sub(root.position)
        .applyQuaternion(root.quaternion.clone().invert());
      guideEdge(blade, target, cutDuration - r.slash, 0.92);
    }
    if (r.attackFX > 0) {
      // A struck blade yields at the wrist and only then follows through.
      const press = 0.21 - r.attackFX;
      const yieldBlade = sin(press * 41) * Math.exp(-press * 15);
      blade.rotation.z += motion * r.sign * 0.25 * yieldBlade;
      blade.rotation.x -= 0.147 * motion * yieldBlade;
      blade.position.z += 0.084 * motion * yieldBlade;
    }
    parry(r, motion, intercept, r.parry ? r.impactSide : threat, hiltPoint);
    leftArm(left, aspect, block);
    rightArm(r.draw > 0.38 ? spearHand : hand, aspect, max(swing, reach));
  };
}

import heads from "../assets/faces.json" with { type: "json" };
// Lightweight Blender faces for the roadside crowd.
export function portrait(parent, index, wearingHelmet) {
  const face = G(parent),
    seed = rng(index * 1453 + 71);
  const [points, triangles, values] = heads[index % 3];
  const tint = [0xbd8057, 0xa86443, 0xd29266, 0xb6784e, 0xcf885e, 0x9e5f3f][
    index % 6
  ];
  const hue = new T.Color(tint),
    colors = [];
  for (let n = 0; n < values.length; n++) {
    let value = values[n] * (0.97 + 0.06 * seed());
    colors.push(hue.r * value, hue.g * value, hue.b * value);
  }
  const geo = new T.BufferGeometry();
  geo.setAttribute("position", new T.Float32BufferAttribute(points, 3));
  geo.setAttribute("color", new T.Float32BufferAttribute(colors, 3));
  geo.setIndex(triangles);
  geo.computeVertexNormals();
  part(face, geo, tint);
  const hair = index === 5 ? 0x493127 : 0x221915;
  for (let d of [-1, 1]) {
    oval(face, tint, d * 0.106, -0.027, -0.012, 0.02, 0.034, 0.018, 6);
    const open = index % 2 ? 0.0051 : 0.0046;
    const lid = [],
      under = [],
      brow = [];
    for (let k = 0; k <= 10; k++) {
      const u = k / 10,
        x = 0.021 + 0.045 * u,
        y = -0.006 + 0.004 * u;
      const z = 0.107 - 0.015 * u - 0.0018 * sin(PI * u);
      lid.push([d * x, y + open * sin(PI * u), z]);
      under.push([d * x, y - 0.0044 * sin(PI * u), z]);
      brow.push([
        d * (0.016 + 0.058 * u),
        0.011 + 0.009 * sin(2.51 * u) + 0.003 * u,
        0.114 - 0.02 * u + 0.003 * sin(PI * u),
      ]);
    }
    oval(
      face,
      0x997361,
      d * 0.042,
      -0.004,
      0.096,
      0.019,
      open,
      0.005,
    ).rotation.y = d * 0.355;
    oval(face, 0x251912, d * 0.042, -0.004, 0.101, 0.0064, 0.0054, 0.0038);
    oval(face, 0xe9d9ba, d * 0.04, -0.002, 0.104, 0.0011, 0.001, 0.001);
    cord(face, 0x40261c, lid, 0.0019, 10);
    cord(face, 0x965943, under, 0.0012, 10);
    cord(face, hair, brow, 0.0036, 14);
    oval(face, 0x4f2316, d * 0.01, -0.055, 0.13, 0.0046, 0.0017, 0.003, 6);
    cord(
      face,
      0x693a32,
      [
        [0, -0.083, 0.117],
        [0.009 * d, -0.083, 0.116],
        [0.021 * d, -0.084, 0.112],
        [0.03 * d, -0.086, 0.108],
      ],
      0.0021,
      9,
    );
    if (!wearingHelmet) {
      line(
        face,
        hair,
        [d * 0.099, 0.04, -0.029],
        [d * 0.105, -0.086, 0.018],
        0.022,
        0.013,
        7,
      );
      ring(face, gold, d * 0.112, -0.066, -0.009, 0.013, 0.0027, 8);
    }
    if (index % 3 !== 2 && !wearingHelmet) {
      line(
        face,
        hair,
        [d * 0.002, -0.071, 0.117],
        [d * 0.04, -0.091, 0.102],
        0.005,
        0.0075,
        7,
      );
      line(
        face,
        hair,
        [d * 0.077, -0.092, 0.052],
        [d * 0.004, -0.154, 0.08],
        0.012,
        0.023,
        7,
      );
    }
  }
  oval(face, hair, 0, 0.042, -0.052, 0.116, 0.117, 0.084);
  if (index % 3 === 0 && !wearingHelmet)
    oval(face, hair, 0, -0.147, 0.071, 0.052, 0.057, 0.032, 7);
  return face;
}
function arms(parent, side, c, injuries) {
  const rig = armChain(parent, side);
  const upper = G(rig.shoulder),
    fore = G(rig.elbow),
    fist = G(rig.wrist);
  const sleeve = new T.Color(c).multiplyScalar(0.56).getHex();
  // A broad shoulder cap narrows into a padded sleeve. The elbow sleeve
  // sits under both cuffs so the joint stays covered even in a high guard.
  part(
    upper,
    loft(
      [
        [0, -upperArm - 0.031, 0, 0.051, 0.046],
        [0, -upperArm + 0.008, 0, 0.067, 0.072],
        [0, -0.251, 0, 0.076, 0.076],
        [0, -0.224, 0, 0.071, 0.075],
        [0, -0.204, 0, 0.079, 0.086],
        [0, -0.16, 0, 0.075, 0.084],
        [0, -0.117, 0, 0.083, 0.09],
        [0, -0.054, 0, 0.085, 0.092],
        [0, 0.009, 0, 0.089, 0.095],
        [0, 0.045, 0, 0.072, 0.076],
        [0, 0.068, 0, 0.04, 0.049],
      ],
      20,
      3,
      false,
      (p, a, f) => {
        const pleat =
          0.0048 * sin(55 * f + 3 * sin(a)) + 0.002 * sin(82 * f + a);
        p.x += pleat * sin(a);
        p.z += pleat * cos(a);
      },
    ),
    sleeve,
  );
  cyl(upper, 0x472616, 0, -0.176, 0, 0.082, 0.082, 0.03, 20).scale.z = 1.078;
  for (const h of [-0.187, -0.165])
    cyl(upper, 0xa88756, 0, h, 0, 0.083, 0.083, 0.004, 20).scale.z = 1.08;
  injuryMaterial(bake(upper), injuries, side);
  oval(fore, sleeve, 0, 0, 0, 0.069, 0.068, 0.072);
  const bracer = (i) => lerp(0.073, 0.047, clamp((i - 0.066) / 0.163));
  part(
    fore,
    loft(
      [
        [0, -elbowToGrip + 0.018, 0, 0.039, 0.035],
        [0, -0.237, 0, 0.048, 0.044],
        [0, -0.214, 0, 0.054, 0.051],
        [0, -0.163, 0, 0.06, 0.058],
        [0, -0.089, 0, 0.073, 0.068],
        [0, -0.053, 0, 0.071, 0.069],
        [0, -0.021, 0, 0.061, 0.064],
      ],
      20,
      3,
    ),
    0x573522,
  );
  // Bound edges, layered hide splints and the stitched cuff.
  for (const h of [0.064, 0.094, 0.205, 0.231]) {
    const r = bracer(h);
    cyl(fore, 0x2a1913, 0, -h, 0, r + 0.006, r + 0.005, 0.016, 20);
    cyl(
      fore,
      h === 0.064 || h === 0.231 ? 0xb19256 : 0x7e5636,
      0,
      -h + 0.003,
      0,
      r + 0.0065,
      r + 0.006,
      0.004,
      20,
    );
  }
  for (let n = 0; n < 12; n++) {
    const a = (n * TAU) / 12;
    const point = (h) => [
      (bracer(h) + 0.003) * sin(a),
      -h,
      (bracer(h) + 0.003) * cos(a),
    ];
    line(
      fore,
      n % 3 ? 0x39251d : 0x916849,
      point(0.097),
      point(0.201),
      0.0025,
      0.0023,
      5,
    );
    if (n % 2 === 0)
      oval(fore, 0xc59d62, ...point(0.112), 0.0038, 0.0038, 0.0038, 5);
  }
  bake(fore, (t, v) =>
    t.multiplyScalar(0.96 + 0.06 * sin(625 * v.x + 314 * v.y) * sin(582 * v.z)),
  );
  // Wrap a gloved palm, fingers and overlapping thumb around the grip's Y axis.
  oval(fist, 0x38241b, side * 0.025, 0.002, 0.006, 0.041, 0.064, 0.051);
  for (let n = 0; n < 4; n++) {
    const h = 0.039 - n * 0.025;
    const z = 0.027 + 0.003 * sin(n);
    const a = [side * 0.045, h, -0.01],
      b = [side * 0.018, h + 0.002, -z - 0.01],
      d = [-side * 0.022, h - 0.003, -z];
    cord(
      fist,
      n === 3 ? 0x543426 : 0x67442e,
      [a, b, d, [-side * 0.029, h - 0.004, 0.002]],
      0.0135 - 0.0005 * n,
      10,
    );
    oval(fist, 0x684735, ...a, 0.016, 0.014, 0.02, 6);
  }
  cord(
    fist,
    0x69412c,
    [
      [side * 0.036, 0.024, 0.038],
      [side * 0.004, 0.049, 0.028],
      [-side * 0.03, 0.043, 0.018],
      [-side * 0.038, 0.023, -0.006],
    ],
    0.016,
    12,
  );
  bake(fist);
  const hinge = G(parent, side * 0.226, 0.401, -0.021);
  const metal = G(hinge, -side * 0.226, -0.401, 0.021),
    braid = 0xa58045;
  // Curve overlapping lames around the outside of each deltoid.
  for (let row = 0; row < 3; row++) {
    const pts = [],
      idx = [],
      rim = [];
    for (let k = 0; k <= 12; k++) {
      const t = (PI * k) / 12;
      for (let j = 0; j <= 3; j++) {
        const v = (row + 0.42 * j) / 3.7;
        const r =
          0.046 + 0.087 * (1 - Math.exp(-6.7 * v)) + 0.008 * sin(j * 0.77);
        const corner = 0.039 * (1 - sin(t));
        const q = [
          side * (0.211 + r * sin(t)),
          0.498 - 0.179 * v - corner - 0.007 * sin(2 * t),
          -0.021 + (0.109 + 0.013 * v) * cos(t),
        ];
        const n = pts.length;
        pts.push(q);
        if (j === 3) rim.push(q);
        if (k && j) idx.push(n - 5, n - 4, n, n - 5, n, n - 1);
      }
    }
    cloth(metal, row % 2 ? 0x564a41 : 0x4c4f50, pts, idx);
    cord(metal, braid, rim, 0.004, 16);
    for (const n of [2, 6, 10]) {
      const [x, y, z] = rim[n];
      oval(
        metal,
        0xe2b362,
        x + 0.005 * side,
        y + 0.013,
        z,
        0.005,
        0.005,
        0.005,
        5,
      );
    }
  }

  const cap = bake(metal);
  cap.material = lamellar;
  injuryMaterial(cap, injuries);
  const animate = (hand, strike, t, grip, weight = 1) => {
    rig.pose(hand, strike, t, grip, weight);
    hinge.quaternion.identity().slerp(rig.shoulder.quaternion, 0.81);
  };
  return Object.assign(animate, { rig, pad: hinge });
}

// Trim is cut from tapered tufts along an elliptical band. Colour falls off
// towards the roots, so a collar still has depth under diffuse skylight.
function pelt(p, i, rx, rz, y, z, h, count, tint) {
  const R = rng(72 + i + count),
    v = [],
    idx = [],
    shades = [],
    tone = new T.Color(tint);
  for (let j = 0; j < count; j++) {
    const a = ((j + R()) * TAU) / count,
      s = sin(a),
      c = cos(a),
      w = (0.004 + 0.006 * R()) * min(1, rx * 4.8);
    const lift = h * (0.62 + 0.89 * R()),
      lean = 0.011 + 0.026 * R(),
      sweep = R() * 0.023;
    const value = 0.39 + R() * 0.97,
      base = v.length / 3;
    const top = y + 0.007 * sin(7 * a) + 0.012 * R();
    for (const t of [0, 0.53, 1]) {
      const x = rx * s + lean * s * t + sweep * c * t,
        back = z + rz * c + lean * c * t;
      const breadth = w * (1 - t * 0.98);
      for (const sign of [-1, 1]) {
        v.push(
          x + c * sign * breadth,
          top - lift * t,
          back - s * sign * breadth,
        );
        const shade =
          value * (0.6 + 0.46 * sin(PI * t) + 0.27 * t + 0.09 * sign);
        shades.push(tone.r * shade, tone.g * shade, tone.b * shade);
      }
    }
    for (let k = base; k <= base + 2; k += 2)
      idx.push(k, k + 1, k + 2, k + 2, k + 1, k + 3);
  }
  const g = new T.BufferGeometry();
  g.setAttribute("position", new T.Float32BufferAttribute(v, 3));
  g.setAttribute("color", new T.Float32BufferAttribute(shades, 3));
  g.setIndex(idx);
  g.computeVertexNormals();
  part(p, g, tint);
}

// Helmet cap and overlapping neck lames. The visor clears the brow, with
// cut-outs for the eyes and cheek guards hinged behind the temples.
// Raised nasal ridge, arched eye openings and pierced lower plate.
// Bake into the existing helmet draw so it moves with the skull in falls.
function faceGuard(metal) {
  const pts = [],
    idx = [],
    nx = 48,
    ny = 46;
  function surface(u, v) {
    const y = -0.021 - 0.204 * v;
    const x = u * (0.136 - 0.05 * v ** 3);
    const bridge = 0.042 * gauss(x, y + 0.115, 0.021, 0.047);
    const cheek = 0.016 * gauss(abs(x) - 0.056, y + 0.102, 0.039, 0.025);
    const brow = 0.018 * gauss(abs(x) - 0.042, y + 0.046, 0.037, 0.014);
    const chin = 0.016 * gauss(x, y + 0.188, 0.054, 0.023);
    const lip = 0.009 * gauss(x, y + 0.149, 0.046, 0.011);
    return [
      x,
      y + 0.021 * u * u * v,
      -0.171 +
        0.082 * u * u +
        0.036 * v ** 4 -
        bridge -
        cheek -
        brow -
        chin -
        lip,
    ];
  }
  for (let j = 0; j <= ny; j++)
    for (let k = 0; k <= nx; k++) {
      const u = (2 * k) / nx - 1,
        v = j / ny,
        n = pts.length;
      pts.push(surface(u, v));
      if (!k || !j) continue;
      const [x, y] = surface(u - 1 / nx, v - 0.5 / ny);
      if (((abs(x) - 0.043) / 0.033) ** 2 + ((y + 0.069) / 0.015) ** 2 < 1)
        continue;
      if (abs(x) < 0.034 && abs(y + 0.157) < 0.0033) continue;
      idx.push(n - nx - 2, n - nx - 1, n, n - nx - 2, n, n - 1);
    }
  cloth(metal, 0x968e7e, pts, idx);
  for (const d of [-1, 1]) {
    cord(
      metal,
      0xbfa171,
      Array.from({ length: 18 }, (_, j) => surface(d, j / 17)),
      0.003,
      18,
    );
    const arch = Array.from({ length: 24 }, (_, k) => {
      const a = (k * TAU) / 23,
        v = (0.048 + 0.016 * sin(a)) / 0.204;
      const [x, y, z] = surface(
        (d * (0.043 + 0.034 * cos(a))) / (0.136 - 0.05 * v ** 3),
        v,
      );
      return [x, y, z - 0.002];
    });
    cord(metal, 0x665745, arch, 0.0034, 26);
    for (const v of [0.12, 0.43, 0.74]) {
      const [x, y, z] = surface(0.89 * d, v);
      oval(metal, 0xd0b584, x, y, z - 0.002, 0.005, 0.005, 0.004, 6);
    }
  }
}
function helmet(p, i, c) {
  const metal = G(p),
    edge = 0xc29957;
  const steelTone = [
    0x594f3b, 0x595450, 0x484e51, 0x41484c, 0x604c3d, 0x515156,
  ][i];
  const profile = [
    [-0.031, 0.139],
    [-0.017, 0.143],
    [0.024, 0.142],
    [0.064, 0.132],
    [0.104, 0.113],
    [0.137, 0.08],
    [0.163, 0.042],
    [0.183, 0.023],
  ];
  part(
    metal,
    loft(
      profile.map(([y, w]) => [0, y, 0, w, w * 1.07]),
      36,
      3,
    ),
    steelTone,
  );
  for (let n = 0; n < 8; n++) {
    const a = (n * PI) / 4;
    cord(
      metal,
      0x9b7947,
      profile
        .slice(1)
        .map(([y, w]) => [
          (w + 0.002) * sin(a),
          y,
          (w + 0.003) * 1.07 * cos(a),
        ]),
      0.0037,
      14,
    );
  }
  for (const [y, r, h, tint] of [
    [0.013, 0.145, 0.034, 0x39291c],
    [-0.028, 0.148, 0.015, edge],
    [0.033, 0.145, 0.008, edge],
    [0.18, 0.033, 0.018, edge],
    [0.202, 0.022, 0.033, c],
    [0.219, 0.025, 0.009, edge],
  ])
    cyl(metal, tint, 0, y, 0, r, r + 0.001, h, 32).scale.z = 1.068;
  for (let n = 0; n < 24; n++) {
    const a = (n * PI) / 12;
    oval(
      metal,
      edge,
      0.146 * sin(a),
      0.013,
      0.157 * cos(a),
      0.0049,
      0.0053,
      0.0049,
      5,
    );
  }
  for (let row = 0; row < 3; row++) {
    const pts = [],
      idx = [],
      trim = [];
    for (let j = 0; j <= 26; j++) {
      const a = (j / 26 - 0.5) * 3.81,
        b = 0.141 + row * 0.008;
      for (const u of [0, 1]) {
        const r = b + u * 0.014;
        const q = [
          sin(a) * r,
          -0.012 - row * 0.054 - u * 0.06 - 0.032 * cos(a),
          0.014 + cos(a) * r,
        ];
        pts.push(q);
        if (u) trim.push(q);
      }
      const n = 2 * j;
      if (j) idx.push(n - 2, n - 1, n, n, n - 1, n + 1);
    }
    cloth(metal, steelTone, pts, idx);
    cord(metal, 0x916d42, trim, 0.0034, 28);
  }
  for (const side of [-1, 1]) {
    const points = [
      [0.139, -0.022, -0.05],
      [0.139, -0.041, -0.089],
      [0.117, -0.103, -0.09],
      [0.105, -0.162, -0.1],
      [0.114, -0.172, -0.052],
      [0.139, -0.118, 0.004],
      [0.14, -0.036, 0.006],
      [0.142, -0.085, -0.055],
    ].map(([x, y, z]) => [side * x, y, z]);
    const idx = [];
    for (let k = 0; k < 7; k++) idx.push(k, (k + 1) % 7, 7);
    cloth(metal, steelTone, points, idx);
    cord(metal, 0xb28c51, points.slice(0, 7), 0.0038, 14);
    oval(metal, edge, side * 0.14, -0.049, -0.054, 0.008, 0.012, 0.011);
    cord(
      p,
      hide,
      [
        [side * 0.116, -0.136, -0.043],
        [side * 0.084, -0.202, -0.052],
        [0, -0.221, -0.075],
      ],
      0.007,
      9,
    );
    for (let k = 0; k < 3; k++) {
      const braid = [];
      for (let j = 0; j <= 14; j++) {
        const a = (2 * PI * k) / 3 + 1.91 * j;
        braid.push([
          side * (0.118 - (0.02 * j) / 14 + 0.009 * sin(a)),
          -0.135 - j * 0.014,
          0.049 + j * 0.007 + 0.01 * cos(a),
        ]);
      }
      cord(p, k === 1 ? 0x3b291d : 0x1d1512, braid, 0.009, 27);
    }
  }
  if (i === 2 || i === 4)
    pelt(
      p,
      i,
      0.15,
      0.156,
      0.023,
      0,
      0.049,
      370,
      i === 2 ? 0x795c40 : 0x473322,
    );
  if (i === 1) faceGuard(metal);
  p.remove(metal);
  bake(p);
  bake(metal).material = lamellar;
  p.add(metal);
}

function cuirass(a, i, c) {
  const coat = G(a),
    metal = G(a);
  const rust = 0x965b37,
    braid = 0xa58045;
  const lining = new T.Color(c).multiplyScalar(0.57).getHex();
  const fabric = loft(
    [
      [0, -0.057, 0, 0.182, 0.15],
      [0, 0.035, 0, 0.193, 0.166],
      [0, 0.128, 0, 0.173, 0.121],
      [0, 0.224, 0, 0.181, 0.134],
      [0, 0.371, -0.01, 0.217, 0.147],
      [0, 0.455, -0.014, 0.214, 0.119],
      [0, 0.501, -0.025, 0.101, 0.089],
    ],
    24,
    3,
  );
  part(coat, fabric, lining);
  part(
    coat,
    loft(
      [
        [0, 0.45, -0.031, 0.113, 0.107],
        [0, 0.54, -0.034, 0.081, 0.091],
        [0, 0.609, -0.054, 0.075, 0.088],
      ],
      22,
    ),
    0x74503d,
  );
  for (const [y, w, d, h, tint] of [
    [0.078, 0.195, 0.165, 0.082, hide],
    [0.109, 0.19, 0.164, 0.009, braid],
    [0.041, 0.201, 0.168, 0.01, braid],
  ]) {
    cyl(coat, tint, 0, y, 0, w - 0.004, w + 0.004, h, 32).scale.z = d / w;
  }
  box(metal, braid, 0, 0.077, -0.168, 0.104, 0.067, 0.014);
  box(coat, hide, 0, 0.077, -0.179, 0.071, 0.043, 0.005);
  oval(metal, 0xd3ac60, 0, 0.078, -0.182, 0.019, 0.019, 0.007, 6);
  for (let n = 0; n < 14; n++) {
    const a = (n * TAU) / 14;
    oval(
      metal,
      braid,
      0.196 * sin(a),
      0.077,
      0.168 * cos(a),
      0.008,
      0.012,
      0.008,
      5,
    );
  }
  // Scales wrap around a tapered rib cage. Each plate has a rolled edge and
  // two lace slots. Stagger consecutive rows so the joints don't line up.
  const R = rng(271 + i),
    shades = [0x685a4d, 0x626664, 0x565352, 0x705f51];
  for (let j = 0; j < 5; j++) {
    const plates = 22,
      h = 0.109 + j * 0.063;
    const rx = 0.177 + 0.009 * j,
      rz = 0.14 + j * 0.006;
    for (let k = 0; k < plates; k++) {
      const a = ((k + (j % 2) * 0.5) * TAU) / plates;
      const pts = [],
        indices = [];
      for (let v = 0; v < 4; v++)
        for (let u = 0; u < 4; u++) {
          const t = a + (u / 3 - 0.5) * 0.288 * (v === 3 ? 0.77 : 1);
          const relief = 0.014 * (1 - v / 3) + 0.004 * sin((u * PI) / 3);
          const id = pts.length;
          pts.push([
            (rx + relief) * sin(t),
            h + [0, 0.006, 0.057, 0.076][v] + 0.003 * cos(2 * t),
            -0.009 + (rz + relief) * cos(t),
          ]);
          if (u && v) indices.push(id - 5, id - 4, id, id - 5, id, id - 1);
        }
      cloth(metal, shades[Math.floor(R() * 4)], pts, indices);
      // A narrow worn lip catches the light across each row of lames.
      line(metal, 0x9c8970, pts[4], pts[7], 0.00165, 0.00165, 3);
      for (const side of [-1, 1]) {
        const t = a + side * 0.061;
        const x = (rx + 0.014) * sin(t),
          z = -0.009 + (rz + 0.014) * cos(t);
        line(
          coat,
          j % 2 ? rust : braid,
          [x, h + 0.048, z],
          [x + 0.006 * sin(t), h + 0.024, z + 0.006 * cos(t)],
          0.0032,
          0.0035,
          4,
        );
      }
    }
  }
  // Sew the pauldrons into a raised yoke and bridge the collar to
  // the upper plates with leather tabs over each clavicle.
  for (const side of [-1, 1]) {
    oval(coat, lining, side * 0.183, 0.409, -0.021, 0.1, 0.084, 0.109);
    for (const back of [-1, 1]) {
      const tab = [
        [side * 0.13, 0.369, back * 0.151 - 0.01],
        [side * 0.172, 0.43, back * 0.108 - 0.018],
        [side * 0.21, 0.477, back * 0.049 - 0.019],
      ];
      cord(coat, 0x37231a, tab, 0.019, 10);
      for (const [x, y, z] of tab.slice(0, 2))
        oval(metal, braid, x, y, z + 0.016 * back, 0.007, 0.007, 0.004);
    }
  }
  const wool = i % 2 ? 0x705442 : 0x92745a;
  part(
    coat,
    loft(
      [
        [0, 0.424, -0.022, 0.155, 0.14],
        [0, 0.464, -0.023, 0.202, 0.156],
        [0, 0.494, -0.02, 0.167, 0.142],
        [0, 0.526, -0.024, 0.109, 0.116],
      ],
      26,
    ),
    wool,
  );
  pelt(coat, i, 0.176, 0.144, 0.494, -0.023, 0.065, 590, wool);
  pelt(coat, i, 0.153, 0.117, 0.522, -0.021, 0.049, 390, wool);
  const uniform = injuryUniform(),
    garment = bake(coat),
    plates = bake(metal);
  plates.material = lamellar;
  injuryMaterial(garment, uniform);
  injuryMaterial(plates, uniform);
  return uniform;
}
function seatAndBoots(p, c, i, horse) {
  const irons = G(horse),
    pivots = [],
    trousers = new T.Color(c)
      .multiplyScalar(0.37)
      .lerp(new T.Color(0x423126), 0.43)
      .getHex();
  const boot = i === 3 ? 0x251d1a : 0x3b271f;
  for (const s of [-1, 1]) {
    const rig = legChain(p, s);
    pivots.push(rig);
    const thigh = G(rig.hip),
      calf = G(rig.knee),
      shoe = G(rig.ankle);
    thigh.position.copy(rig.rest).negate();
    calf.position.copy(rig.bent).negate();
    shoe.position.copy(rig.iron).negate();
    part(
      thigh,
      loft(
        [
          [s * 0.407, 1.076, -0.352, 0.075, 0.077],
          [s * 0.409, 1.116, -0.372, 0.094, 0.103],
          [s * 0.391, 1.19, -0.373, 0.101, 0.123],
          [s * 0.361, 1.273, -0.292, 0.11, 0.167],
          [s * 0.302, 1.36, -0.166, 0.123, 0.192],
          [s * 0.253, 1.44, -0.062, 0.123, 0.152],
          [s * 0.166, 1.506, -0.041, 0.097, 0.118],
          [s * 0.105, 1.554, -0.029, 0.079, 0.105],
        ],
        18,
        3,
        false,
        (v, a, f) => {
          v.x += s * 0.005 * sin(f * 47 + sin(a * 4)) * sm(0.6, 0.2, f);
          v.z += 0.005 * sin(f * 46 + a);
        },
      ),
      trousers,
    );
    oval(thigh, trousers, s * 0.175, 1.475, -0.049, 0.138, 0.114, 0.143);
    const seam = [
      [0.264, 1.513, -0.047],
      [0.376, 1.442, -0.054],
      [0.427, 1.361, -0.172],
      [0.472, 1.273, -0.288],
      [0.489, 1.194, -0.369],
      [0.5, 1.135, -0.375],
    ];
    for (const l of [-1, 1])
      cord(
        thigh,
        l < 0 ? 0x241915 : 0x8e633b,
        seam.map(([x, y, z]) => [x * s, y, z + l * 0.006]),
        0.0048,
        16,
      );
    bake(thigh);
    // A shaped knee cap conceals the meeting of the shin and thigh.
    oval(calf, 0x382a20, s * 0.407, 1.143, -0.364, 0.095, 0.087, 0.1);
    oval(calf, 0x50463d, s * 0.409, 1.148, -0.438, 0.094, 0.091, 0.064);
    for (const h of [-1, 1]) {
      const edge = [];
      for (let k = 0; k <= 12; k++) {
        const a = (k * PI) / 12;
        edge.push([
          s * (0.409 + 0.089 * cos(a)),
          1.148 + h * 0.044,
          -0.43 - 0.065 * sin(a),
        ]);
      }
      cord(calf, 0x906d43, edge, 0.004, 12);
    }
    const rows = [
      [0.428, 0.727, -0.248, 0.058, 0.073],
      [0.427, 0.776, -0.243, 0.062, 0.071],
      [0.426, 0.805, -0.25, 0.056, 0.067],
      [0.421, 0.826, -0.248, 0.063, 0.068],
      [0.421, 0.853, -0.263, 0.055, 0.068],
      [0.418, 0.967, -0.302, 0.073, 0.086],
      [0.416, 1.066, -0.345, 0.079, 0.079],
      [0.408, 1.106, -0.361, 0.086, 0.089],
      [0.407, 1.13, -0.363, 0.092, 0.091],
    ];
    part(
      calf,
      loft(
        rows.map(([x, ...q]) => [x * s, ...q]),
        20,
        3,
      ),
      boot,
    );
    for (const [y, x, z, w, d] of [
      [1.098, 0.412, -0.354, 0.091, 0.094],
      [0.825, 0.424, -0.253, 0.069, 0.076],
    ]) {
      const edge = [];
      for (let k = 0; k <= 18; k++) {
        const a = (TAU * k) / 18;
        edge.push([s * (x + w * cos(a)), y + 0.009 * sin(a), z + d * sin(a)]);
      }
      cord(calf, 0x1e1511, edge, 0.014, 21);
      cord(
        calf,
        0x9d7343,
        edge.map(([x, y, z]) => [x, y + 0.013, z]),
        0.0036,
        21,
      );
      box(calf, 0xad844d, s * (x + w + 0.013), y, z, 0.009, 0.024, 0.03);
    }
    bake(calf);
    part(
      shoe,
      loft(
        [
          [s * 0.429, 0.722, -0.164, 0.034, 0.035],
          [s * 0.429, 0.724, -0.23, 0.064, 0.072],
          [s * 0.427, 0.732, -0.301, 0.07, 0.079],
          [s * 0.428, 0.721, -0.392, 0.074, 0.051],
          [s * 0.428, 0.727, -0.458, 0.064, 0.036],
          [s * 0.427, 0.736, -0.495, 0.026, 0.018],
        ],
        18,
        3,
        true,
      ),
      boot,
    );
    const welt = [];
    for (let k = 0; k <= 24; k++) {
      const a = (k * TAU) / 24;
      welt.push([
        s * (0.428 + 0.071 * cos(a)),
        0.69 + 0.008 * sin(a),
        -0.33 - 0.157 * sin(a),
      ]);
    }
    cord(shoe, 0x985d32, welt, 0.004, 24);
    oval(shoe, 0x261915, s * 0.43, 0.676, -0.333, 0.074, 0.021, 0.155);
    bake(shoe);
    const stirrup = [];
    for (let k = 0; k <= 12; k++) {
      const a = (k * PI) / 12;
      stirrup.push([
        s * (0.428 + 0.092 * cos(a)),
        0.65 + 0.187 * sin(a),
        -0.354,
      ]);
    }
    cord(irons, 0xb08754, stirrup, 0.009, 16);
    box(irons, 0x926637, s * 0.428, 0.652, -0.354, 0.197, 0.018, 0.079);
    cord(
      irons,
      0x462814,
      [
        [s * 0.426, 0.833, -0.354],
        [s * 0.479, 0.922, -0.291],
        [s * 0.489, 1.119, -0.243],
        [s * 0.414, 1.328, -0.187],
        [s * 0.256, 1.477, -0.156],
      ],
      0.013,
    );
  }
  bake(irons);
  const animate = (torso, fall, settle, move) => {
    const crushed = fall?.mountHit ? sm(0.17, fall.horseLand, fall.age) : 0;
    irons.scale.x = 1 - 0.21 * crushed;
    irons.position.x = 0.104 * crushed * (fall?.side || 0);
    for (let j = 0; j < 2; j++) {
      const side = 2 * j - 1;
      const age = fall?.age || 0;
      const outside = side === fall?.side;
      const release = sm(outside ? 0.05 : 0.105, outside ? 0.267 : 0.32, age);
      const kick = sm(0.053, 0.297, age) * sm(0.72, 0.39, age);
      const fold = fall
        ? sm(
            landingTime(fall) + (outside ? -0.08 : 0.012),
            landingTime(fall) + (outside ? 0.18 : 0.37),
            age,
          )
        : 0;
      const x = lerp(
        0.37 +
          0.22 * j +
          (outside ? -0.34 : 0.38) * kick -
          (outside ? 0.18 : 0.35) * settle,
        outside ? 0.056 : -0.26,
        fold,
      );
      const z = lerp(
        -side * 0.405 + side * 0.19 * kick,
        -side * (outside ? 0.421 : 0.716),
        fold,
      );
      const y = side * (outside ? -0.19 : -0.09) * fold;
      pivots[j].pose(
        torso,
        release,
        x,
        y,
        z,
        (outside ? 0.39 : 0.55) * kick + (outside ? 0.17 : 0.54) * fold,
        -0.32 * kick - 0.159 * fold,
        move,
      );
    }
  };
  return Object.assign(animate, { pivots });
}

export { sliding, landingPose } from "./game.js";
const dropMaterial = new T.MeshPhongMaterial({
  color: 0x930b0b,
  shininess: 48,
  specular: 0x862e24,
});
function bleeding(parent, firstPerson = false) {
  const group = G(parent);
  const drops = Array.from({ length: firstPerson ? 16 : 9 }, () => {
    const bead = new T.Mesh(minisphere, dropMaterial);
    bead.visible = false;
    group.add(bead);
    return bead;
  });
  return (r) => {
    group.visible = r.wound > 0;
    if (!group.visible) return;
    const d = r.impactSide;
    group.position.set(d * 0.253, 0.465, -0.075);
    if (firstPerson) {
      group.position.set(0.295 * d, -0.125, -0.56);
      group.scale.setScalar(0.32);
    }
    for (let j = 0; j < drops.length; j++) {
      const drop = drops[j],
        u = 0.78 - r.wound - 0.012 * j;
      drop.visible = u >= 0 && u < 0.54;
      if (!drop.visible) continue;
      const radius =
        (0.006 + 0.006 * (0.5 + 0.5 * sin(j * 33))) * sm(0.54, 0.29, u);
      const offset = 0.054 + u * (0.17 + 0.21 * (j % 4)) + 0.024 * sin(j * 2);
      drop.position.set(
        d * offset,
        0.044 * cos(j * 32) + u * (0.06 + 0.293 * (j % 5)) - 4.905 * u * u,
        -0.081 + sin(j * 4.2) * 0.054 + u * (0.18 + 0.109 * j),
      );
      drop.rotation.z = d * 0.5 * (1 - sm(0, 0.21, u));
      drop.scale.set(radius, radius * (1.16 + 2.65 * u), radius);
    }
  };
}
function rider(p, i, reinHand, hilt, horse = p) {
  const pelvis = joint(p, "rider root", 0, 1.47, 0),
    body = G(pelvis, 0, -1.47, 0);
  const a = joint(body, "spine", 0, 1.467, -0.075),
    c = colors[i];
  const injuries = cuirass(a, i, c);
  // Rotate at the base of the skull. A centre pivot makes the jaw and
  // cheek guards slide across the neck when the rider looks sideways.
  const neck = joint(a, "neck", 0, 0.563, -0.053);
  const head = joint(neck, "head", 0, 0.146, -0.016);
  // Keep the helmet attached to the skull while giving each rider
  // a distinct jaw-to-shoulder ratio.
  head.scale.set(
    0.886 + 0.044 * sin(i * 1.97),
    0.928 + 0.024 * cos(i * 2.64),
    0.948,
  );
  hilt.head = head;
  const faceEyes = sculptFace(head, i, { G, part, cord, line, oval, bake });
  const faceMesh = bake(head, (col, v) => {
    const temple = gauss(abs(v.x) - 0.079, v.y + 0.055, 0.059, 0.081);
    const cheek = gauss(abs(v.x) - 0.047, v.y + 0.097, 0.036, 0.019);
    col.multiplyScalar(
      (0.99 - 0.47 * sm(-0.096, -0.025, v.y)) *
        (1 - 0.26 * temple + 0.09 * cheek),
    );
    const underEye = gauss(abs(v.x) - 0.042, v.y + 0.078, 0.025, 0.007);
    const nose = gauss(v.x, v.y + 0.109, 0.016, 0.02);
    const cheekbone = gauss(abs(v.x) - 0.067, v.y + 0.101, 0.048, 0.044);
    col.multiplyScalar(1 - 0.24 * underEye + 0.093 * nose);
    col.r *= 1 + cheek * 0.085 + 0.115 * cheekbone;
    col.g *= 1 - 0.112 * cheekbone - 0.12 * nose;
  });
  faceMesh.material = skinTone;
  const blink = faceEyes(faceMesh);
  const helm = G(head);
  helmet(helm, i, c);
  helm.scale.set(0.946, 0.98, 0.983);
  const crest = plume(head, c, i);
  const rightArm = arms(a, 1, c, injuries),
    leftArm = arms(a, -1, c, injuries);
  let leftHand = V();
  const counterNeck = new T.Quaternion();
  const boots = seatAndBoots(body, c, i, horse),
    wound = bleeding(a);
  let cape = mantle(a, i);
  let guard = shield(a, c);
  guard.scale.setScalar(0.806);
  // A raised wooden handle actually seats in the left fist in guard,
  // and rests against the cape when the shield is carried on the back.
  const grip = G(guard);
  for (const end of [-1, 1]) {
    line(
      grip,
      hide,
      [0.002, end * 0.101, 0.055],
      [0, end * 0.099, -0.112],
      0.024,
      0.018,
    );
    oval(grip, 0x8c6846, 0, end * 0.101, 0.035, 0.043, 0.038, 0.013);
    cyl(grip, 0x977146, 0, end * 0.089, -0.112, 0.023, 0.023, 0.018);
  }
  cyl(grip, 0x412418, 0, 0, -0.112, 0.021, 0.021, 0.207);
  bake(grip);
  const { hilt: sc, edge } = rivalSaber(a);
  hilt.grip = sc;
  const javelin = i ? null : spear(a, 0xbd2914, true);
  if (javelin) javelin.scale.setScalar(0.84);
  let pole = spear(horse, c);
  pole.scale.setScalar(0.934);
  pole.position.set(-0.432, 1.803, 0.317);
  pole.rotation.set(0.208, 0, -0.084);
  let glance = 0;
  return (r, t, gait, dt, time, intercepted, watch, voice) => {
    const age = r.fall?.age || 0;
    const land = r.fall ? landingTime(r.fall) : 0.58;
    const drop = sm(0.046, land + 0.04, age),
      brace = sm(0.04, 0.24, age) * sm(land + 0.07, land - 0.2, age);
    const settle = sm(land - 0.035, land + 0.295, age);
    const buckle = sm(0.0, 0.104, age) * sm(0.32, 0.11, age);
    const strikeGround = sin(PI * sm(land - 0.04, land + 0.18, age));
    const tumble =
      sm(land - 0.1, land + 0.145, age) * sm(land + 0.38, land + 0.135, age);
    updateInjury(injuries, r);
    wound(r);

    pelvis.position.set(0, 1.47, 0);
    pelvis.rotation.set(0, 0, 0);
    if (r.fall && !r.fall.ragdoll) {
      const f = r.fall,
        world = landingPose(f),
        root = p.parent;
      root.updateMatrix();
      p.updateMatrix();
      const inv = root.matrix.clone().multiply(p.matrix).invert();
      const off = V(world.x, world.y, -world.s).applyMatrix4(inv);
      pelvis.position.lerp(off, sm(0, 0.147, age));
      // Shoulder contacts first. Roll around the long axis, letting the
      // hips catch up and the boots fold onto the downhill side.
      const roll = sm(land - 0.082, land + 0.264, age);
      const tilt = sm(0.038, land + 0.072, age);
      const twist = f.mountHit ? -0.41 : 0.29;
      pelvis.rotation.set(
        0.125 * drop + 0.13 * brace - 0.22 * tumble,
        f.side * (0.58 * drop + 0.18 * tumble + 0.097 * buckle + twist * roll),
        -f.side * (1.565 * tilt + 0.082 * strikeGround - 0.05 * settle),
        "YXZ",
      );
      const normal = V(
        Y(world.x - path(world.s) - 0.42, world.s) -
          Y(world.x - path(world.s) + 0.42, world.s),
        0.84,
        Y(world.x - path(world.s + 0.42), world.s + 0.42) -
          Y(world.x - path(world.s - 0.42), world.s - 0.42),
      ).normalize();
      const slopeRot = new T.Quaternion().setFromUnitVectors(
        V(0, 1, 0),
        normal,
      );
      const counter = root.quaternion.clone().multiply(p.quaternion).invert();
      counter.multiply(
        new T.Quaternion().setFromAxisAngle(V(0, 1, 0), f.heading),
      );
      const slopeBlend = sm(land - 0.24, land + 0.01, age);
      const orient = root.quaternion.clone().multiply(p.quaternion);
      const incline = orient
        .clone()
        .invert()
        .multiply(slopeRot)
        .multiply(orient);
      counter.premultiply(new T.Quaternion().slerp(incline, slopeBlend));
      pelvis.quaternion.premultiply(
        counter.slerp(new T.Quaternion(), 1 - sm(0, 0.33, age)),
      );
      gait *= 1 - drop;
    }
    glance = lerp(glance, watch, 1 - Math.exp(-dt * 13));
    edge.material.userData.blood.value = r.bladeBlood ?? 0;
    edge.visible = !intercepted;
    const { flinch, recoilGuard, swipe, anticipate, elapsed, vault } =
      torsoPose(a, r, gait, r.turn, drop);
    blink(time, flinch, drop, max(r.blocking, anticipate, swipe), voice);
    head.rotation.x =
      0.074 +
      0.198 * gait -
      0.064 * gait * sin(t + 0.35) +
      0.117 * vault +
      0.018 * sin(time * 2.2 + i);
    head.rotation.y =
      0.058 * sin(t * 0.28 + i) +
      (1 - gait) * 0.135 * sin(time * 0.87 + i) -
      0.62 * glance -
      0.18 * r.impactSide * flinch -
      0.39 * r.sign * (anticipate + swipe) * (1 - 0.76 * abs(glance)) -
      r.side * 0.047;
    head.rotation.z =
      0.024 * sin(time * 1.82 + i) + 0.075 * glance + 0.084 * flinch;
    a.rotation.x +=
      0.21 * brace -
      0.095 * settle -
      (r.fall?.thrown ? 0.36 : 0.18) * buckle -
      0.105 * strikeGround;
    a.rotation.y += r.impactSide * (0.15 * buckle - 0.17 * strikeGround);
    head.rotation.x += 0.19 * buckle - 0.22 * strikeGround;
    a.rotation.z +=
      r.impactSide * (0.19 * flinch + 0.23 * brace - 0.105 * settle);
    head.rotation.x += 0.12 * brace - 0.16 * settle;
    head.rotation.z += r.impactSide * (0.105 * brace + 0.18 * settle);
    if (r.fall) {
      const d = r.fall.side;
      const shoulder =
        sm(0.022, land * 0.61, age) * sm(land + 0.15, land - 0.13, age);
      a.rotation.z += d * (0.19 * shoulder + 0.095 * strikeGround);
      a.rotation.x += (r.fall.mountHit ? 0.43 : 0.21) * tumble;
      a.rotation.y += d * 0.28 * tumble;
      head.rotation.z += d * (0.121 * shoulder - 0.113 * strikeGround);
      head.rotation.x += 0.172 * tumble;
      // Roll onto the shoulder, with the head remaining above the terrain.
      a.rotation.z = lerp(a.rotation.z, -0.052 * d, settle);
    }
    if (settle) {
      a.rotation.y = lerp(a.rotation.y, 0.09 * r.impactSide, settle);
      a.position.y = lerp(a.position.y, 1.478, settle);
      head.rotation.y = lerp(head.rotation.y, 0.32 * r.impactSide, settle);
      head.rotation.x = lerp(head.rotation.x, -0.12, settle);
      head.rotation.z = lerp(head.rotation.z, 0.16 * r.impactSide, settle);
    }
    const shock = response(r);
    if (shock && !r.fall) {
      head.rotation.z -= shock.head;
      head.rotation.x += shock.pitch * 0.43;
      head.rotation.y -= shock.twist * 0.55;
    }
    // The hips stay in the saddle. Shoulders absorb the suspension phase
    // and the neck counters it so the gaze stays on the opponent.
    const carried =
      gait * (1 - sm(0.0, 0.3, age)) * (1 - 0.74 * max(anticipate, swipe));
    const landing = carried * (sin(t - 0.86) + 0.23 * sin(2 * t - 0.33));
    a.rotation.x += 0.051 * landing;
    a.rotation.z += carried * 0.027 * sin(0.5 * t + 0.46 * i);
    a.position.z += 0.021 * landing;
    a.position.y += 0.014 * carried * cos(t - 0.79);
    head.rotation.x -= 0.046 * landing;
    head.rotation.z -= 0.024 * carried * sin(0.5 * t + 0.46 * i);
    let move = null;
    if (r.kick && !r.fall) {
      const { side, x, z } = r.kick;
      const beat = kickDuration - r.kicking;
      const lift = sm(0.008, 0.16, beat) * sm(0.574, 0.352, beat);
      const drive = sm(0.113, kickContact, beat) * sm(0.455, 0.319, beat);
      const lean = sm(0, 0.194, beat) * sm(kickDuration, 0.282, beat);
      const shift =
        side *
        (0.198 * lean + (0.135 * sm(1.09, 1.46, abs(x)) - 0.048) * drive);
      const sink = 0.084 * lean;
      // Follow the first centimetres of the shove with the heel.
      const shove = r.kick.connected
        ? 0.296 * sm(kickContact, kickContact + 0.106, beat)
        : 0;
      move = {
        side,
        dx: x + side * shove,
        dz: z,
        lift,
        drive,
        shift,
        sink,
        lean,
      };
      pelvis.position.x += shift;
      pelvis.position.y -= sink;
      a.rotation.z -= side * (0.85 * lean - 0.42 * drive);
      a.rotation.y -= side * 0.36 * lean;
      a.rotation.x += 0.24 * lean;
      head.rotation.y -= side * 0.65 * lean;
      head.rotation.z += side * 0.47 * lean;
    }
    neck.quaternion.identity().slerp(head.quaternion, 0.53);
    head.quaternion.premultiply(counterNeck.copy(neck.quaternion).invert());
    boots(a, r.fall, settle, move);
    const blocking = r.blocking;
    shieldPose(guard, blocking, recoilGuard);
    const sweep = sabreHand(
      sc.position,
      r,
      swipe,
      anticipate,
      elapsed,
      flinch,
      drop,
    );
    sc.rotation.set(
      -1.19 + 1.41 * anticipate + 0.61 * swipe,
      -0.12 * r.sign + 0.35 * recoil(r.deflected, 0.31),
      -0.366 + 0.129 * anticipate - r.sign * swipe * 1.12,
    );
    sc.rotation.x -= 0.21 * sweep;
    sc.rotation.z +=
      r.sign * 0.19 * sm(0.31, 0.49, elapsed) * sm(cutDuration, 0.47, elapsed);
    sc.position.x += 0.23 * brace + 0.176 * drop - 0.26 * settle;
    sc.position.z -= 0.19 * drop;
    sc.rotation.z -= 0.68 * drop + 0.71 * settle;
    sc.rotation.x -= 0.61 * settle;
    sc.position.y += 0.17 * brace - 0.19 * settle;
    const groundArm = sm(land - 0.06, land + 0.272, age);
    if (groundArm)
      sc.position.lerp(V(r.fall.side * 0.103, 0.41, -0.468), groundArm);
    const wristDrop = sm(land - 0.18, land + 0.086, age);
    if (wristDrop) {
      // Relax the wrist as the rider rolls onto the turf. Express a low,
      // outward-pointing blade in the local frame of the fallen torso.
      const rest = pelvis.quaternion.clone().multiply(a.quaternion).invert();
      const edgeDirection = V(0.49 * r.fall.side, -0.066, -0.87).normalize();
      rest.multiply(
        new T.Quaternion().setFromUnitVectors(V(0, 1, 0), edgeDirection),
      );
      sc.quaternion.slerp(rest, wristDrop);
    }
    const throwing = !i && r.cast ? sm(0.14, 0.32, r.cast) : 0;
    if (!i) {
      const age = r.cast ? castDuration - r.cast : 0;
      const drive = sm(0.05, releaseTime + 0.034, age);
      const load = sm(0, 0.061, age) * (1 - drive);
      sc.visible = throwing < 0.04;
      if (throwing) {
        // Wind up at the ear. Rotate through the shoulder and let the hand
        // carry on after the projectile separates.
        a.rotation.y += (0.41 - 0.78 * drive) * throwing;
        a.rotation.x += (0.23 - 0.38 * drive) * throwing;
        sc.position.lerp(
          V(
            0.386 - 0.18 * drive,
            0.73 + 0.089 * load - 0.098 * drive,
            0.22 + 0.119 * load - 0.799 * drive,
          ),
          throwing,
        );
        const axis = V(
          0.61 * r.aimX,
          0.13 + 0.3 * r.aimY + 0.14 * load,
          -1,
        ).normalize();
        axis.applyQuaternion(a.quaternion.clone().invert());
        if (r.pending) {
          const line = V()
            .copy(r.pending)
            .normalize()
            .applyQuaternion(a.getWorldQuaternion(new T.Quaternion()).invert());
          axis.lerp(line, drive).normalize();
        }
        sc.quaternion.setFromUnitVectors(V(0, 1, 0), axis);
      }
      if (move) {
        sc.position.lerp(V(0.438, 0.341, 0.158), move.lean);
        sc.rotation.x += 1.96 * move.lean;
      }
      javelin.visible = !!throwing && !r.spent && !!r.pending;
      if (javelin.visible) {
        javelin.quaternion.copy(sc.quaternion);
        javelin.userData.wave(time * 7.4, 0.4, 0);
      }
    }
    const contact = bladeContact(r);
    if (contact) guideEdge(sc, a.worldToLocal(contact), elapsed, 0.88);
    rightArm(sc.position, swipe + anticipate + throwing, t, sc.quaternion);
    if (javelin?.visible) javelin.position.copy(sc.position);
    shieldHand(leftHand, guard, blocking);
    if (move) leftHand.lerp(V(-0.275, 0.544, -0.365), move.lean);
    leftHand.x -= 0.32 * drop;
    leftHand.y += 0.29 * brace + 0.13 * drop - 0.18 * settle;
    if (groundArm)
      leftHand.lerp(V(r.fall.side * 0.105, 0.205, -0.424), groundArm);
    leftArm(
      leftHand,
      blocking,
      t + 0.21,
      guard.quaternion,
      sm(0.21, 0.81, blocking),
    );
    if (r.fall?.ragdoll)
      dressDoll(
        r.fall,
        pelvis,
        a,
        neck,
        head,
        [leftArm, rightArm],
        boots.pivots,
        sc,
      );
    a.updateMatrix();
    reinHand.copy(leftHand).applyMatrix4(a.matrix);
    if (move) {
      reinHand.x += move.shift;
      reinHand.y -= move.sink;
    }
    reinHand.lerp(
      V(-0.128, 1.598, -0.324),
      max(sm(0.02, 0.64, blocking), sm(0, 0.15, age)),
    );
    const wind = time * 3.4 + t * 0.41 + i * 1.721,
      speed = sm(0, 18, r.v),
      turn = r.side * 0.22;
    cape(wind, speed, turn);
    crest(wind + 0.39, speed, turn);
    pole.userData.wave(wind + 2.14, speed, turn);
    pole.visible = (!!i || (!r.spent && !r.draw)) && !r.finish;
    const loose = r.fall?.mountHit ? sm(0.17, 0.65, age) : 0;
    pole.position.x = -0.432 + 0.072 * loose * (r.fall?.side || 0);
    pole.rotation.x = lerp(0.134 + 0.033 * sin(t - 0.3), -1.22, loose);
    pole.rotation.z = -0.084 * (1 - loose);
  };
}

export { hoofPose } from "./mount.js";

// Rolled lips, cheek hollows and an eyelid over the glossy almond-shaped eye.
function bridle(neck, skin, c, i) {
  const tack = G(neck),
    eyes = G(neck),
    nostrils = G(neck);
  const eyeRig = G(eyes, 0, -1.823, 0),
    noseRig = G(nostrils, 0, -1.492, 1.666);
  eyes.position.y = 1.823;
  nostrils.position.set(0, 1.492, -1.666);
  const blaze = i === 1 || i === 3 || i === 5,
    whisker = rng(81 + 923 * i);
  for (const j of [-1, 1]) {
    const eye = oval(
      eyeRig,
      0x492a16,
      j * 0.142,
      1.823,
      -1.269,
      0.017,
      0.017,
      0.029,
    );
    eye.rotation.y = -j * 0.226;
    oval(eyeRig, 0x080809, j * 0.156, 1.823, -1.272, 0.005, 0.0063, 0.019);
    oval(eyeRig, 0xefe6c9, j * 0.159, 1.829, -1.279, 0.002, 0.003, 0.004, 6);
    for (const sign of [-1, 1]) {
      const lid = [];
      for (let k = 0; k <= 10; k++) {
        const t = k / 10;
        lid.push([
          j * (0.15 - 0.012 * t + 0.009 * sin(PI * t)),
          1.829 - 0.013 * t + sign * 0.014 * sin(PI * t),
          -1.303 + 0.068 * t,
        ]);
      }
      cord(
        eyeRig,
        sign > 0 ? 0x261814 : 0x493324,
        lid,
        sign > 0 ? 0.0055 : 0.0035,
        12,
      );
    }
    // Moist lower rim and lashes following the upper lid.
    for (let k = 0; k < 18; k++) {
      const f = (k + whisker()) / 18,
        z = -1.301 + 0.061 * f,
        h = sin(PI * f);
      const y = 1.828 - 0.012 * f + 0.015 * h,
        x = j * (0.151 - 0.012 * f + 0.009 * h);
      line(
        eyeRig,
        0x211816,
        [x, y, z],
        [
          x + j * (0.007 + 0.006 * whisker()),
          y + 0.003 + 0.004 * whisker(),
          z + 0.005,
        ],
        0.00105,
        0.00012,
        4,
      );
    }
    cord(
      eyeRig,
      0x96604a,
      [
        [j * 0.156, 1.809, -1.278],
        [j * 0.152, 1.806, -1.261],
        [j * 0.144, 1.809, -1.246],
      ],
      0.0012,
      8,
    );
    oval(eyeRig, 0x92999b, j * 0.159, 1.828, -1.264, 0.0015, 0.0013, 0.004, 6);
    for (let k = 0; k < 30; k++) {
      const u = whisker(),
        v = whisker();
      const x = 0.045 + 0.073 * sin(u * 1.57),
        y = 1.423 + v * 0.036,
        z = -1.718 + 0.102 * u * u;
      line(
        tack,
        k % 3 ? 0x422b21 : 0x89705a,
        [x * j, y, z],
        [
          (x + 0.012 + v * 0.028) * j,
          y - 0.018 - 0.011 * whisker(),
          z - 0.024 - 0.013 * whisker(),
        ],
        0.00072,
        0.00008,
        3,
      );
    }
    // Nostrils are recessed into a rolled, tapered rim on each side of the muzzle.
    const lip = [];
    for (let k = 0; k <= 18; k++) {
      const t = (TAU * k) / 18;
      lip.push([
        j * (0.115 + 0.021 * cos(t)),
        1.492 + 0.025 * sin(t) * (1 - 0.26 * cos(t)) + 0.013 * cos(t),
        -1.666 + 0.029 * cos(t),
      ]);
    }
    cord(noseRig, 0x49332b, lip, 0.0056, 24);
    const nose = oval(
      noseRig,
      0x160f0f,
      j * 0.115,
      1.492,
      -1.666,
      0.014,
      0.023,
      0.037,
    );
    nose.rotation.set(-0.38, j * 0.58, 0);
    cord(
      tack,
      0x281a18,
      [
        [0, 1.433, -1.718],
        [j * 0.063, 1.426, -1.707],
        [j * 0.101, 1.419, -1.668],
        [j * 0.117, 1.423, -1.617],
        [j * 0.112, 1.441, -1.569],
      ],
      0.004,
      16,
    );
    // Split headstall, fitted to the poll behind the eye. The two sides of
    // the browband meet at the blaze and arc up under the forelock.
    const cheek = [
      [0.115, 1.959, -1.121],
      [0.157, 1.89, -1.196],
      [0.16, 1.802, -1.188],
      [0.142, 1.694, -1.309],
      [0.118, 1.556, -1.471],
      [0.126, 1.492, -1.54],
    ];
    const brow = [
      [0, 1.911, -1.354],
      [0.079, 1.911, -1.316],
      [0.142, 1.888, -1.249],
      [0.16, 1.881, -1.188],
      [0.142, 1.891, -1.071],
      [0.082, 1.919, -0.986],
      [0, 1.938, -0.962],
    ];
    const noseband = [
      [0, 1.651, -1.569],
      [0.074, 1.62, -1.555],
      [0.112, 1.567, -1.52],
      [0.097, 1.479, -1.477],
      [0.068, 1.432, -1.478],
      [0, 1.423, -1.479],
    ];
    for (const [pts, width] of [
      [cheek, 0.012],
      [brow, 0.015],
      [noseband, 0.014],
    ]) {
      cord(
        tack,
        0x371b12,
        pts.map(([x, y, z]) => [x * j, y, z]),
        width,
        26,
      );
      cord(
        tack,
        0x9e6637,
        pts.map(([x, y, z]) => [x * j * 1.069, y + 0.007, z - 0.009]),
        0.0033,
        24,
      );
    }
    for (let [x, y, z, r] of [
      [0.157, 1.882, -1.195, 0.027],
      [0.129, 1.569, -1.51, 0.015],
      [0.094, 1.906, -1.31, 0.011],
      [0.047, 1.915, -1.343, 0.009],
    ]) {
      oval(tack, 0xb3894b, x * j, y, z, r, r, r);
      oval(
        tack,
        0x5b3d21,
        (x + 0.012) * j,
        y,
        z - 0.006,
        r * 0.61,
        r * 0.61,
        r * 0.64,
      );
    }
    ring(tack, 0xb18244, j * 0.129, 1.47, -1.548, 0.039, 0.006).rotation.y =
      PI / 2;
    oval(tack, 0x44372b, j * 0.13, 1.466, -1.554, 0.012, 0.012, 0.014, 6);
    cord(
      tack,
      0x392117,
      [
        [0.154 * j, 1.881, -1.18],
        [0.167 * j, 1.802, -1.139],
        [0.159 * j, 1.715, -1.081],
        [0.164 * j, 1.615, -1.047],
        [0.134 * j, 1.529, -1.006],
        [0.084 * j, 1.468, -0.999],
        [0, 1.452, -0.996],
      ],
      0.012,
    );
    // Contrasting stitching and punched brass along the noseband.
    for (let k = 0; k < 6; k++) {
      const u = k / 5,
        x = 0.124 * j * u;
      oval(
        tack,
        0xbb955c,
        x,
        1.665 - 0.088 * u * u,
        -1.575 + 0.045 * u * u,
        0.005,
        0.005,
        0.005,
        5,
      );
    }
    for (let k = 0; k < 4; k++) {
      const u = k / 3;
      oval(
        tack,
        0xc8a164,
        j * (0.164 - 0.023 * u),
        1.798 - 0.115 * u,
        -1.201 - 0.132 * u,
        0.0055,
        0.0055,
        0.006,
        5,
      );
    }
  }
  const headstall = bake(tack);
  headstall.material = wear(material.clone(), "hide", textures);
  const light = new T.Color(0xeee3ce),
    mouse = new T.Color(0x392b28);
  const fur = bake(skin, (col, v, t) => {
    if (t !== c) return;
    const jaw = gauss(v.y - 1.65, v.z + 1.167, 0.127, 0.148);
    const hollow = gauss(v.y - 1.761, v.z + 1.33, 0.064, 0.083);
    const socket = gauss(v.y - 1.818, v.z + 1.276, 0.043, 0.055);
    col.multiplyScalar(
      (0.87 + 0.21 * sm(1.11, 1.81, v.y)) *
        (1 - 0.52 * socket - 0.19 * hollow + 0.14 * jaw),
    );
    if (blaze) {
      const width =
        (i === 3 ? 0.013 : 0.025) +
        0.025 * gauss(v.z + 1.344, v.y - 1.867, 0.051, 0.08) +
        0.006 * sin(v.z * 67 + i * 9);
      const streak = sm(
        width + 0.008,
        width - 0.008,
        abs(v.x + 0.009 * sin(v.y * 35 + i)),
      );
      const top =
        sm(-1.26, -1.334, v.z) * sm(1.48, 1.57, v.y) * sm(-1.65, -1.54, v.z);
      col.lerp(
        light,
        0.87 *
          streak *
          top *
          sm(-0.01, 0.05, v.y - (1.72 + 1.09 * (v.z + 1.37))),
      );
    }
    // Cooler bare skin around the nose, warm hair along the broad nasal bone.
    const bridge = gauss(v.x, v.z + 1.46, 0.049, 0.16) * sm(1.54, 1.71, v.y);
    const rim =
      gauss(abs(v.x) - 0.079, v.y - 1.517, 0.035, 0.049) *
      sm(-1.55, -1.635, v.z);
    col.multiplyScalar(1 + 0.23 * bridge);
    col.lerp(mouse, sm(-1.52, -1.693, v.z) * (i === 2 ? 0.78 : 0.92));
    col.multiplyScalar(1 + 0.58 * rim);
    const ridge = gauss(v.z + 1.294, v.y - 1.869, 0.051, 0.023);
    const vein = gauss(
      v.z + 1.397 - 0.6 * (v.y - 1.67),
      v.y - 1.67,
      0.012,
      0.115,
    );
    const nostril = gauss(v.z + 1.656, v.y - 1.492, 0.043, 0.034);
    col.multiplyScalar(
      1 +
        0.24 * ridge -
        0.13 * vein -
        0.42 * nostril -
        0.29 *
          gauss(v.z + 1.28 - 0.71 * (v.y - 1.725), v.y - 1.71, 0.029, 0.084) +
        0.23 *
          gauss(v.z + 1.33 - 0.72 * (v.y - 1.74), v.y - 1.723, 0.021, 0.087) -
        0.27 * gauss(v.z + 1.171, v.y - 1.578, 0.094, 0.03),
    );
    if (i === 2) col.multiplyScalar(0.87 + 0.15 * sm(1.53, 1.85, v.y));
  });
  const n = fur.geometry.attributes.normal,
    pts = fur.geometry.attributes.position;
  // Match shoulder normals across the neck pivot at the base of the crest.
  const old = V(),
    target = V();
  for (let j = 0; j < pts.count; j++) {
    const x = pts.getX(j),
      y = pts.getY(j),
      z = pts.getZ(j);
    if (y > 1.545 || z < -0.99) continue;
    target
      .set(x * 3.5, 0.26 + (y - 1.34) * 1.9, (z + 0.588) * 3.65)
      .normalize();
    old
      .fromBufferAttribute(n, j)
      .lerp(target, sm(1.56, 1.245, y) * 0.94)
      .normalize();
    n.setXYZ(j, old.x, old.y, old.z);
  }
  coat(fur);
  const glass = bake(eyes);
  glass.material = material.clone();
  glass.material.specular.setHex(0x7f7772);
  glass.material.shininess = 58;
  bake(nostrils);
  return (time, t, gait) => {
    const phase = (time + i * 1.929) % (4.36 + 0.31 * i);
    const close = sm(0.0, 0.073, phase) * sm(0.201, 0.073, phase);
    eyes.scale.y = 1 - 0.95 * close;
    const breath = 0.5 + 0.5 * lerp(sin(time * 2.9 + i), sin(t - 0.57), gait);
    nostrils.scale.y = 0.97 + 0.22 * breath + 0.19 * gait;
    nostrils.scale.z = 0.98 + 0.09 * breath + 0.08 * gait;
  };
}

// A flat split rein from the bit to the glove, with a small amount of slack.
// Its endpoints are evaluated in the same frame as the head and wrist.
function reins(body, crest, hand) {
  const n = 19,
    g = new T.BufferGeometry(),
    pos = new T.BufferAttribute(new Float32Array(2 * (n + 1) * 6), 3);
  const idx = [];
  for (let j = 0; j < 2; j++)
    for (let k = 1; k <= n; k++) {
      const m = 2 * (j * (n + 1) + k);
      idx.push(m - 2, m - 1, m, m, m - 1, m + 1);
    }
  g.setIndex(idx);
  g.setAttribute("position", pos.setUsage(T.DynamicDrawUsage));
  g.setAttribute(
    "uv",
    new T.Float32BufferAttribute(
      Array.from({ length: pos.count }, (_, i) => [
        i % 2,
        Math.floor(i / 2) / n,
      ]).flat(),
      2,
    ),
  );
  const mesh = addGeo(body, g, leather);
  mesh.frustumCulled = false;
  const bit = V(),
    end = V();
  return (t, gait) => {
    crest.updateMatrix();
    for (let j = 0; j < 2; j++) {
      const side = j * 2 - 1;
      bit.set(side * 0.14, 0.104, -0.914).applyMatrix4(crest.matrix);
      end.copy(hand);
      // Travel outside the neck up to the withers, then collect at the fist.
      for (let k = 0; k <= n; k++) {
        const u = k / n,
          arc = sin(u * PI);
        const z = lerp(bit.z, end.z, u);
        const x =
          lerp(bit.x, side * 0.243, sm(0, 0.55, u)) + 0.061 * side * arc;
        const grip = sm(0.62, 1, u);
        const sag = (0.039 + 0.021 * gait * sin(t - 5 * u)) * arc;
        const y =
          lerp(bit.y, end.y, u) -
          sag +
          (0.064 + (side > 0 ? 0.122 : 0)) *
            sm(0.33, 0.73, u) *
            (1 - sm(0.73, 1, u));
        const m = 2 * (j * (n + 1) + k);
        for (let q = 0; q < 2; q++)
          pos.setXYZ(
            m + q,
            lerp(x, end.x, grip) + q * 0.005,
            y + (q - 0.5) * 0.019,
            z,
          );
      }
    }
    pos.needsUpdate = true;
    g.computeVertexNormals();
  };
}

function tackAndSeat(a, i) {
  const straps = G(a);
  const saddleTone = [
    0x64422e, 0x542e20, 0x42332a, 0x553823, 0x663f2d, 0x45291d,
  ][i];
  part(
    straps,
    loft(
      [
        [0, 1.32, 0, 0.33, 0.408],
        [0, 1.403, -0.012, 0.355, 0.44],
        [0, 1.462, -0.03, 0.292, 0.41],
        [0, 1.488, -0.03, 0.226, 0.317],
      ],
      28,
    ),
    saddleTone,
  );
  for (const j of [-1, 1]) {
    const panel = quilt.clone();
    panel.color.set(
      [0xb89669, 0xedd1bb, 0x9bdada, 0x9ea4d1, 0xf6d49c, 0xe5b1c8][i],
    );
    const rug = new T.PlaneGeometry(1, 1, 17, 11),
      pos = rug.attributes.position;
    const edge = [];
    for (let k = 0; k <= 11; k++)
      for (let n = 0; n <= 17; n++) {
        const u = n / 17,
          v = k / 11,
          z = -0.363 + 0.824 * u;
        const x =
          j *
          (0.278 +
            0.103 * sm(0, 0.36, v) +
            0.014 * sin(u * 17 + v * 2) -
            0.013 * (u - 0.4) ** 2 +
            0.011 * v);
        const y =
          1.457 -
          v * (0.481 + 0.044 * sin(PI * u) - 0.031 * cos(u * 6.3)) -
          0.054 * z;
        pos.setXYZ(k * 18 + n, x, y, z);
        if (k === 11) edge.push([x, y, z]);
      }
    rug.computeVertexNormals();
    addGeo(a, rug, panel);
    cord(straps, 0x5e361f, edge, 0.012, 23);
    cord(
      straps,
      0xc89550,
      edge.map(([x, y, z]) => [x * 1.013, y + 0.015, z]),
      0.004,
      23,
    );
    const arch = [];
    for (let k = 0; k < 15; k++) {
      const t = (k / 14) * PI;
      arch.push([
        -0.316 * cos(t),
        1.375 + 0.201 * sin(t),
        0.308 * j - 0.035 + 0.046 * sin(t) * j,
      ]);
    }
    cord(straps, saddleTone, arch, 0.046, 25);
    cord(
      straps,
      0xc09157,
      arch.map(([x, y, z]) => [x * 1.048, y + 0.038, z]),
      0.007,
      25,
    );
    const band = [
      [0.358, 1.294, 0.361],
      [0.37, 1.245, 0.54],
      [0.379, 1.179, 0.671],
      [0.343, 1.133, 0.787],
      [0.234, 1.113, 0.901],
      [0.116, 1.125, 0.932],
      [0, 1.131, 0.934],
    ];
    for (const [tint, r, offset] of [
      [0x321910, 0.021, 0],
      [0x9b6435, 0.004, 0.016],
      [0xbb9158, 0.002, -0.016],
    ]) {
      cord(
        straps,
        tint,
        band.map(([x, y, z]) => [x * j * 1.014, y + offset, z + 0.009]),
        r,
        28,
      );
    }
    for (const k of [1, 2, 3, 4, 5]) {
      const [x, y, z] = band[k],
        b = (k / 6) * 1.68;
      const cx = j * (0.014 * x + x + 0.021 * cos(b)),
        cz = z + 0.009 + 0.021 * sin(b);
      oval(straps, 0xbc8e54, cx, y, cz, 0.022, 0.024, 0.021);
      oval(
        straps,
        0x542714,
        cx + j * 0.016 * cos(b),
        y,
        cz + 0.017 * sin(b),
        0.01,
        0.011,
        0.011,
      );
    }
    const harness = [
      [0.138, 1.439, 0.349],
      [0.225, 1.454, 0.559],
      [0.323, 1.391, 0.705],
      [0.355, 1.268, 0.762],
      [0.346, 1.133, 0.787],
    ];
    cord(
      straps,
      saddleTone,
      harness.map(([x, y, z]) => [x * j, y, z]),
      0.017,
      22,
    );
    cord(
      straps,
      0xc69556,
      harness.map(([x, y, z]) => [x * j * 1.025, y + 0.003, z + 0.012]),
      0.0028,
      22,
    );
    // The breast collar spans the moving neck junction.
    const chest = [
      [0.305, 1.396, -0.296],
      [0.333, 1.356, -0.527],
      [0.327, 1.324, -0.703],
      [0.247, 1.277, -0.826],
      [0.144, 1.219, -0.898],
      [0, 1.155, -0.912],
    ];
    for (const [dy, r, c] of [
      [0, 0.031, 0x48281c],
      [0.024, 0.006, 0x91613b],
      [-0.025, 0.005, 0x221410],
    ]) {
      cord(
        straps,
        c,
        chest.map(([x, y, z]) => [x * j, y + dy, z - 0.012]),
        r,
        27,
      );
    }
    // Saddle stitching along both edges of the breast strap.
    for (let k = 1; k < chest.length; k++) {
      const from = V(...chest[k - 1]),
        to = V(...chest[k]);
      const count = Math.ceil(from.distanceTo(to) / 0.032);
      for (let n = 0; n < count; n++) {
        const point = (u) => {
          const v = from.clone().lerp(to, (n + u) / count);
          return [j * v.x * 1.053, v.y + 0.015, v.z - 0.038];
        };
        line(straps, 0xc29b65, point(0.08), point(0.63), 0.0019, 0.0017, 4);
      }
    }
    for (const [x, y, z] of chest.slice(2, 5)) {
      oval(straps, 0xbf9758, x * j * 1.05, y, z - 0.038, 0.029, 0.03, 0.025);
    }
    cord(
      straps,
      0x3b251b,
      [
        [0.269 * j, 1.256, -0.197],
        [0.335 * j, 0.939, -0.24],
        [0.221 * j, 0.759, -0.274],
        [0, 0.718, -0.273],
      ],
      0.039,
      21,
    );
  }
  for (const [radius, depth, tint] of [
    [0.062, -0.946, 0x533421],
    [0.049, -0.96, 0xba8e4e],
    [0.028, -0.968, 0x345250],
  ])
    oval(straps, tint, 0, 1.151, depth, radius, radius, 0.014);
  ring(straps, 0xd6aa65, 0, 1.151, -0.975, 0.043, 0.0048);
  for (let j = 0; j < 8; j++) {
    const a = (j * PI) / 4;
    oval(
      straps,
      0xc19754,
      0.035 * sin(a),
      1.151 + 0.035 * cos(a),
      -0.979,
      0.005,
      0.005,
      0.005,
      5,
    );
  }
  // Two coats of fine fringe under the central breastplate.
  if (i)
    for (const side of [-1, 1]) {
      const tie = G(a, side * 0.064, 1.123, -0.953);
      cyl(tie, 0x9c7448, 0, -0.024, 0, 0.008, 0.014, 0.048, 10);
      pelt(tie, i, 0.012, 0.012, -0.049, 0, 0.113, 62, colors[i]);
      bake(tie);
    }
  if (i) {
    // The spear rests in a leather cup just aft of the stirrup leather.
    line(
      straps,
      0x39251b,
      [-0.532, 0.481, 0.139],
      [-0.504, 0.863, 0.19],
      0.032,
      0.046,
    );
    for (const h of [0.53, 0.811])
      cyl(
        straps,
        0xa07542,
        -0.531 + (h - 0.48) * 0.074,
        h,
        0.14 + 0.134 * (h - 0.48),
        0.044,
        0.043,
        0.018,
      );
    cord(
      straps,
      0x3f261b,
      [
        [-0.38, 1.36, 0.087],
        [-0.462, 1.143, 0.156],
        [-0.504, 0.835, 0.187],
        [-0.426, 1.145, 0.329],
        [-0.339, 1.34, 0.393],
      ],
      0.022,
    );
    cord(
      straps,
      0x59331b,
      [
        [-0.37, 1.22, 0.329],
        [-0.49, 1.21, 0.241],
        [-0.4, 1.21, 0.156],
      ],
      0.016,
    );
  }
  // A rolled felt pad behind the seat, held by stitched hide straps.
  if (i) {
    const dz = 0.475 + 0.029 * cos(i);
    const pad = [0x73584c, 0x786448, 0x564942, 0x684030, 0x625340, 0x69553c][i];
    line(
      straps,
      pad,
      [-0.294, 1.487, dz],
      [0.294, 1.487, dz],
      0.079,
      0.083,
      18,
    );
    for (const d of [-1, 1]) {
      const x = d * 0.194;
      line(
        straps,
        0x39251a,
        [x - 0.019, 1.487, dz],
        [x + 0.019, 1.487, dz],
        0.088,
        0.088,
        16,
      );
      box(straps, 0xa78352, x, 1.511, dz + 0.086, 0.051, 0.032, 0.013);
      box(straps, 0x463426, x, 1.511, dz + 0.094, 0.033, 0.018, 0.007);
      for (let j = 0; j < 12; j++) {
        const f = j / 12;
        line(
          straps,
          0xb79365,
          [
            d * (0.357 + 0.013 * sin(f * 3)),
            1.325 - 0.119 * f,
            0.386 + 0.26 * f,
          ],
          [
            d * (0.357 + 0.013 * sin(f * 3)),
            1.319 - 0.119 * f,
            0.397 + 0.26 * f,
          ],
          0.0021,
          0.0021,
          4,
        );
      }
    }
  }
  const leatherwork = bake(straps);
  leatherwork.material = wear(material.clone(), "hide", textures);
}

export function mount(parent, i, external = false) {
  const complete = !!i || external;
  let root = G(parent),
    frame = G(root),
    a = G(frame),
    saddle = G(a),
    crest = G(a, 0, 1.37, -0.6),
    neck = G(crest, 0, -1.37, 0.6),
    skin = G(neck);
  let c = [0x563222, 0xa45c32, 0xd4c7af, 0x392923, 0xb4763c, 0x88461f][i],
    mane = i === 2 ? 0x9c8971 : 0x221818,
    detail = !complete;
  part(saddle, barrel, c);
  const hand = V(-0.14, 1.735, -0.48);
  tackAndSeat(a, i);
  coat(
    bake(saddle, (col, v, t) => {
      if (t !== c) return;
      const tuck = gauss(v.z - 0.28, v.y - 1.1, 0.15, 0.18);
      const shoulder = gauss(v.z + 0.59, v.y - 1.21, 0.168, 0.29);
      const saddleShadow = gauss(v.z, v.y - 1.34, 0.448, 0.26);
      const haunch = gauss(v.z - 0.66, v.y - 1.294, 0.19, 0.176);
      col.multiplyScalar(
        (0.49 + 0.57 * sm(0.77, 1.42, v.y)) *
          (1 +
            0.25 * haunch +
            0.2 * shoulder -
            0.19 * tuck -
            0.47 * saddleShadow),
      );
    }),
  );
  part(skin, neckShape, c);
  part(skin, skullShape, c);
  const ears = [-1, 1].map((side) => {
    const pivot = G(neck, 0.105 * side, 1.941, -1.14),
      ear = G(pivot, -0.105 * side, -1.941, 1.14);
    part(ear, geo.ear, c, 0, 0, 0, side, 1, 1);
    // The ear opening faces forward. A raised outer rim catches backlight.
    const inner = geo.earInner.clone(),
      ap = inner.attributes.position;
    for (let k = 0; k < ap.count; k++) {
      const y = ap.getY(k);
      ap.setZ(
        k,
        -2 * (1.139 + 0.046 * (y - 1.98) + 0.77 * (y - 1.98) ** 2) -
          ap.getZ(k) -
          0.012,
      );
    }
    inner.computeVertexNormals();
    part(ear, inner, mane, 0, 0, 0, side, 1, 1);
    cord(
      ear,
      0x37261c,
      [
        [side * 0.085, 1.974, -1.135],
        [side * 0.11, 2.06, -1.107],
        [side * 0.139, 2.134, -1.135],
        [side * 0.178, 2.19, -1.19],
      ],
      0.0037,
      15,
    );
    coat(
      bake(ear, (col, v, t) =>
        col.multiplyScalar((1 - 0.59 * sm(2.01, 2.19, v.y)) * 0.87),
      ),
    );
    if (detail) groom(ear, true, false, false, side);
    pivot.scale.set(0.86, 0.795, 0.87);
    return pivot;
  });
  const expression = bridle(neck, skin, c, i);
  const drawReins = complete ? reins(a, crest, hand) : null;
  let hair = G(neck),
    tail = G(a, 0, 1.368, 0.834);
  groom(hair, detail, false, i === 2, 0, i);
  if (detail) ornaments(neck);
  if (!detail) {
    let tails = groom(tail, false, true, i === 2, 0, i);
    let clock = { value: 0 };
    tail.userData.flow = clock;
    let plumes = tails.material.onBeforeCompile;
    tails.material.customProgramCacheKey = () => "wind-tail";
    tails.material.onBeforeCompile = (s) => {
      plumes(s);
      s.uniforms.windTime = clock;
      s.vertexShader =
        "uniform float windTime;\n" +
        s.vertexShader.replace(
          "#include <begin_vertex>",
          `
      #include <begin_vertex>
      float flow=max(0.,-position.y);
      transformed.x+=flow*flow*.091*sin(windTime+position.y*5.+position.x*7.);
      transformed.z+=flow*.082*sin(windTime*1.4+position.y*7.+position.z*3.);
    `,
        );
    };
  }
  let legs = [];
  if (complete)
    for (let rear of [false, true])
      for (let side of [-1, 1]) {
        const { geometry, pose } = legSkin(rear, side, c, i);
        const joint = G(a, side * 0.18, 1.241, 0);
        const limb = G(joint, -side * 0.18, -1.241, 0);
        const leg = addGeo(limb, geometry, equine);
        leg.name = (rear ? "hind" : "fore") + (side < 0 ? " left" : " right");
        const foot = G(limb);
        part(foot, hoofWall, 0x3d302a);
        part(foot, hoofWall, 0x211f1a, 0, -0.061, 0, 1.018, 0.119, 1.019);
        part(foot, hoofWall, 0x645850, 0, -0.057, 0, 1.024, 0.06, 1.027);
        bake(foot, (col, v) =>
          col.multiplyScalar(0.88 + 0.19 * sin(154 * v.x + 81 * v.z)),
        );
        legs.push({ rear, side, pose, foot, joint });
      }
  const hilt = {};
  const ride = complete ? rider(frame, i, hand, hilt, a) : null;
  const tumble = stumble(root, frame, a, crest, tail);
  return {
    root,
    portraitPoint(out, horse) {
      return horse
        ? neck.localToWorld(out.set(0, 1.706, -1.37))
        : hilt.head.localToWorld(out.set(0, -0.063, -0.082));
    },
    throwingHand(out) {
      return hilt.grip.getWorldPosition(out);
    },
    bladeRoot(out) {
      return hilt.grip.localToWorld(out.set(0, 0.124, 0));
    },
    tick(r, time, dt = 1 / 60, intercepted = false, watch = 0, voice = 0) {
      let t = r.walk,
        gait = sm(0, 9, r.v);
      expression(time, t, gait);
      const inhale = 0.5 + 0.5 * sin(time * 2.9 + i);
      saddle.scale.x =
        1 +
        0.043 * cos(i * 2.71) +
        0.013 * inhale +
        0.013 * gait * sin(t - 0.64);
      saddle.scale.z = 1 + 0.018 * sin(i * 1.71) + 0.009 * gait * cos(t + 0.11);
      mountPose(frame, r, gait);
      for (let j = 0; j < 2; j++) {
        const flick = sin(1.9 * time + i + j * 2.4);
        ears[j].rotation.x =
          0.048 * sin(t * 0.48 + j) + 0.34 * sm(0.79, 1, flick);
        ears[j].rotation.z =
          (j ? 1 : -1) * (0.046 * sin(t * 0.62) + 0.13 * sm(0.78, 1, flick));
      }
      crest.rotation.x =
        (0.096 + 0.008 * cos(i)) * gait * sin(t - 1.72 + 0.084 * sin(i)) +
        0.012 * gait * sin(2 * t) +
        0.016 * sin(time * 2.23 + i) -
        (1 - gait) * (0.044 + 0.033 * sin(time * 1.054 + i));
      // A loose mount lifts its head, then finds its stride again.
      if (r.fall) {
        const f = r.fall;
        const recoil = sm(0.02, 0.19, f.age) * sm(0.55, 0.19, f.age);
        crest.rotation.x += (f.mountHit ? 0.31 : 0.135) * recoil;
        crest.rotation.y = -f.side * 0.105 * recoil;
      } else crest.rotation.y = 0;
      crest.rotation.z =
        0.014 * sin(time * 1.37 + i) +
        0.023 * gait * sin(t * 0.5) +
        0.006 * r.side;
      crest.rotation.y +=
        0.027 * sin(time * 2.5 + i) +
        r.side * 0.014 +
        (1 - gait) * 0.061 * cos(time * 1.03 + i * 0.74);
      hair.position.x = 0.008 * gait * sin(t * 0.52);
      hair.rotation.z = 0.011 * gait * sin(t - 1.33);
      hair.userData.flow.value = t * 0.52 + time * 1.4;
      if (complete) tail.userData.flow.value = t * 0.62 + time * 1.5;
      tail.rotation.set(
        gait * (-0.46 + 0.123 * sin(t - 0.67)),
        0,
        0.09 * sin(t * 0.45 + i) +
          0.034 * sin(time * 2.77) +
          0.117 * sm(0.79, 1, sin(time * 1.78 + i)) * sin(time * 5.1),
      );
      const collapse = tumble(r.fall);
      for (let { rear, side, pose, foot, joint } of legs) {
        const P = hoofPose(
          t,
          r.v,
          rear,
          side,
          r.h,
          r.jump,
          frame.position.y,
          frame.rotation.x,
          frame.rotation.z,
        );
        // Resolve the visual hoof sole against the ruts and bank grade.
        // Blend correction out by mid-swing. Gameplay hit volumes stay fixed.
        if (!r.fall && !r.jump) {
          const { fZ, fY } = legJoints(P, rear);
          const az = yaw(r.s) - r.side * 0.021;
          const z = r.s - fZ * cos(az) + side * 0.18 * sin(az);
          const x =
            path(r.s) +
            r.x * 0.73 +
            side * 0.18 * cos(az) +
            fZ * sin(az) -
            path(z);
          const grade = (ground(r.s + 1) - ground(r.s - 1)) * 0.5;
          const adjust = clamp(
            traceSurface(x, z) - ground(r.s) - (z - r.s) * grade,
            -0.037,
            0.052,
          );
          const support = sm(0.297, 0.113, fY + frame.position.y);
          P.stretch *= 1 - (support * adjust) / 1.173;
        }
        foldLeg(P, joint, r.fall, rear, side, collapse);
        foot.position.fromArray(pose(P));
        foot.rotation.x = P.hoofAngle;
      }
      ride?.(r, t, gait, dt, time, intercepted, watch, voice);
      drawReins?.(t, gait);
    },
  };
}
