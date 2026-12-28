import * as T from "three";
import { sm, rng } from "./game.js";

// Keep the pattern on the animated armour in local coordinates. Each side
// holds its own damage history. Bake the shader once and update only uniforms.
export function injuryMaterial(mesh, uniform, arm = 0) {
  const source = mesh.material,
    m = source.clone();
  mesh.material = m;
  m.customProgramCacheKey = () =>
    source.customProgramCacheKey() + "-stains-" + arm;
  m.onBeforeCompile = (shader, renderer) => {
    source.onBeforeCompile(shader, renderer);
    shader.uniforms.injury = uniform;
    shader.uniforms.sites = uniform.sites;
    shader.vertexShader =
      "varying vec3 wornPoint;\n" +
      shader.vertexShader.replace(
        "#include <begin_vertex>",
        "#include <begin_vertex>\nwornPoint=position;",
      );
    const position = arm
      ? "vec3 p=vec3(" +
        arm +
        ".0*(.21+wornPoint.x*.55),.52+wornPoint.y,.94*wornPoint.z);"
      : "vec3 p=wornPoint;";
    shader.fragmentShader =
      "uniform vec2 injury;uniform vec4 sites;varying vec3 wornPoint;\n" +
      shader.fragmentShader.replace(
        "#include <opaque_fragment>",
        position +
          `
    float affected=mix(injury.x,injury.y,smoothstep(-.065,.065,p.x));
    float loss=injury.x+injury.y;
    if(loss>0.){
      float layer=min(1.,sqrt(.94*affected+.06*loss));
      vec2 uv=vec2(abs(p.x)+p.z*.53,p.y+.23*p.z);
      vec2 site=mix(sites.xy,sites.zw,smoothstep(-.035,.035,p.x));
      vec2 d=uv-${arm ? "mix(vec2(.207,.423),site,.28)" : "site"};
      float bleed=.018*sin(uv.x*93.+1.7*sin(uv.y*73.))+.01*cos(uv.y*117.+uv.x*129.);
      float blot=length(d*vec2(.83,.66))+bleed;
      float mask=1.-smoothstep(.014+.127*layer,.023+.137*layer,blot);
      mask*=.76+.24*smoothstep(-.013,.016,bleed);
      float run=abs(sin(uv.x*96.+.32*sin(uv.y*26.)));
      float drip=(1.-smoothstep(.015,.14+.28*layer,run))*smoothstep(-.03,.07,-d.y)*(1.-smoothstep(.07+.27*layer,.12+.27*layer,blot));
      vec2 cells=uv*vec2(55.,47.);
      vec2 index=floor(cells);
      vec2 seed=fract(sin(vec2(dot(index,vec2(93.,51.)),dot(index,vec2(48.,107.))))*7432.72);
      float splash=(1.-smoothstep(.05,.09+.33*seed.x,length(fract(cells)-(.19+.62*seed))))*step(.81-.31*layer,seed.y);
      splash*=1.-smoothstep(.13+.15*layer,.22+.2*layer,blot);
      float cover=clamp(max(mask,max(drip,splash))*smoothstep(.06,.215,layer),0.,1.);
      vec3 claret=mix(vec3(.062,.002,.002),vec3(.41,.009,.004),clamp(.43+12.*bleed+.26*splash,0.,1.));
      float lit=clamp(.48+dot(outgoingLight,vec3(.76,1.1,.61)),.48,1.44);
      outgoingLight=mix(outgoingLight,claret*lit+outgoingLight*vec3(.34,.08,.067),cover*.96);
    }
    #include <opaque_fragment>`,
      );
  };
}
export const injuryUniform = () => ({
  value: new T.Vector2(),
  sites: { value: new T.Vector4() },
});
export function updateInjury(uniform, r) {
  const [left, right] = r.woundSites;
  uniform.sites.value.set(
    ...(left ?? [0.207, 0.423]),
    ...(right ?? [0.207, 0.423]),
  );
  const fresh = r.lastWound * sm(0.62, 0.78, r.wound);
  uniform.value.set(
    (r.stains[0] - (r.impactSide < 0 ? fresh : 0)) / 100,
    (r.stains[1] - (r.impactSide > 0 ? fresh : 0)) / 100,
  );
}

// Break a short spray off the shoulder and carry it with the rider's
// initial velocity. Its trajectory stays in world space after impact.
export function bloodSpray(scene) {
  const random = rng(509),
    particles = [];
  const drops = new T.InstancedMesh(
    new T.SphereGeometry(1, 7, 5),
    new T.MeshPhongMaterial({
      color: 0xffffff,
      specular: 0x742d22,
      shininess: 29,
    }),
    112,
  );
  drops.frustumCulled = false;
  drops.count = 0;
  scene.add(drops);
  const dummy = new T.Object3D(),
    color = new T.Color();
  function splash(x, y, z, side, v, heading, serious, thrown) {
    const count = thrown ? 33 : serious ? 24 : 13;
    for (let i = 0; i < count; i++) {
      const a = side * (0.31 + random() * 1.9);
      const back = (random() - 0.45) * 3.38;
      particles.push({
        x,
        y,
        z,
        age: -random() * 0.052,
        vx: a - v * Math.sin(heading),
        vy: (random() - 0.29) * (serious ? 2.85 : 1.83),
        vz: back - v * Math.cos(heading),
        back,
        a,
        radius: (0.004 + random() ** 2 * 0.012) * (serious ? 1 : 0.75),
        life: 0.21 + 0.26 * random(),
        tint: random() > 0.4 ? 0xa9090a : 0x750708,
      });
    }
    if (particles.length > 112) particles.splice(0, particles.length - 112);
  }
  function update(dt, reset) {
    if (reset) particles.length = 0;
    let n = 0;
    for (let i = particles.length - 1; i >= 0; i--) {
      const b = particles[i];
      b.age += dt;
      const t = b.age;
      if (t > b.life) {
        particles.splice(i, 1);
        continue;
      }
      if (t < 0) continue;
      dummy.position.set(
        b.x + b.vx * t,
        b.y + t * (b.vy - 4.905 * t),
        b.z + b.vz * t,
      );
      const r = b.radius * sm(b.life, b.life * 0.58, t);
      dummy.scale.set(r, r * (1.45 + 0.56 * Math.abs(b.vy - 9.81 * t)), r);
      dummy.rotation.set(0.21 * b.back, 0, -Math.atan2(b.a, b.vy - 9.81 * t));
      dummy.updateMatrix();
      drops.setMatrixAt(n, dummy.matrix);
      drops.setColorAt(n++, color.setHex(b.tint));
    }
    drops.count = n;
    drops.instanceMatrix.needsUpdate = true;
    if (drops.instanceColor) drops.instanceColor.needsUpdate = true;
  }
  return { splash, update };
}
