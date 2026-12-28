import * as T from "three";
import {
  landingPose,
  fallenMount,
  nearbyStream,
  storm,
  snow,
  rng,
  path,
  Y,
  sm,
} from "./game.js";

// Emit from the actual contact and slide track. Dust follows the rider's
// momentum, then hangs in the air as grit drops back onto the surface.
export function landingCloud(scene, noise) {
  // One extra trail for the single throwable spear's horse impact.
  const n = 7 * 15;
  const geometry = new T.PlaneGeometry(1, 1);
  const data = new T.InstancedBufferAttribute(new Float32Array(4 * n), 4);
  geometry.setAttribute("haze", data);
  const material = new T.ShaderMaterial({
    uniforms: { noise: { value: noise } },
    transparent: true,
    depthWrite: false,
    vertexShader: `
      attribute vec4 haze;
      varying vec2 fallUV;
      varying float gain,seed;
      varying vec3 tint;
      void main(){
        fallUV=uv;
        vec4 p=viewMatrix*vec4(instanceMatrix[3].xyz,1.);
        p.xy+=position.xy*vec2(instanceMatrix[0].x,instanceMatrix[1].y);
        gl_Position=projectionMatrix*p;
        tint=haze.xyz;
        gain=haze.w;
        seed=instanceMatrix[2].z;
      }`,
    fragmentShader: `
      uniform sampler2D noise;
      varying vec3 tint;
      varying vec2 fallUV;
      varying float gain,seed;
      void main(){
        vec2 q=fallUV-.5;
        float billow=texture2D(noise,fallUV*.65+vec2(seed,.42)).r;
        float alpha=(1.-smoothstep(.006,.25,dot(q,q)))*smoothstep(.18,.78,billow)*gain;
        gl_FragColor=vec4(tint,alpha);
      }`,
  });
  const cloud = new T.InstancedMesh(geometry, material, n);
  cloud.frustumCulled = false;
  cloud.visible = false;
  scene.add(cloud);
  const matrix = new T.Matrix4();
  const rand = rng(4024);
  const specs = Array.from({ length: 15 }, (_, j) => ({
    delay: 0.002 * j * j,
    dr: 0.36 + rand() * 0.42,
    rise: 0.24 + rand() * 0.86,
    spread: (rand() - 0.5) * 1.48,
    seed: rand(),
  }));
  return (race, lite) => {
    let k = 0;
    for (const q of race.riders) {
      const f = q.fall;
      if (
        !f ||
        f.age < (f.horseLand ?? f.land) ||
        f.age > f.land + 1.2 ||
        Math.abs(f.start - race.me.s) > 52
      )
        continue;
      for (let trail = 0; trail <= (f.mountHit ? 1 : 0); trail++) {
        const land = trail ? f.horseLand : f.land;
        for (const spec of specs) {
          const age = f.age - land - spec.delay;
          if (age < 0 || age >= spec.dr || (lite && spec.delay > 0.12))
            continue;
          const at = { ...f, age: land + spec.delay };
          const point = trail ? fallenMount(at) : landingPose(at);
          if (nearbyStream(point.s)) continue;
          const snowline = snow(point.s);
          const fraction = age / spec.dr;
          const carry = f.speed * 0.17 * age * (1 - 0.65 * fraction);
          const s = point.s + carry * Math.cos(f.heading);
          const x =
            point.x + spec.spread * (0.33 + age) - carry * Math.sin(f.heading);
          const y =
            Y(x - path(s), s) + 0.045 + age * spec.rise * (1 - 0.34 * fraction);
          const radius =
            (trail ? 1.44 : 1) * (0.27 + 0.47 * spec.seed + 0.66 * fraction);
          matrix
            .makeScale(radius, radius * 0.62, spec.seed)
            .setPosition(x, y, -s);
          cloud.setMatrixAt(k, matrix);
          const alpha =
            sm(0, 0.048, age) *
            sm(1, 0.11, fraction) *
            (0.33 + 0.17 * snowline) *
            (1 - 0.82 * storm(s)) *
            (1 - 0.6 * spec.delay);
          data.setXYZW(
            k,
            0.66 + snowline * 0.17,
            0.54 + snowline * 0.39,
            0.38 + snowline * 0.62,
            alpha,
          );
          k++;
        }
      }
    }
    cloud.count = k;
    cloud.visible = k > 0;
    if (k) cloud.instanceMatrix.needsUpdate = data.needsUpdate = true;
  };
}
