import * as T from "three";
import { traceSurface } from "./trail.js";
import { path, snow, storm, sm } from "./game.js";

// One dynamic draw for both compressed earth and foam rings. The per-strike
// transforms stay in course coordinates, independent of the moving camera.
export function tracks(scene, noise = null) {
  const limit = 192;
  const geometry = new T.PlaneGeometry(1, 1);
  const state = new T.InstancedBufferAttribute(new Float32Array(limit * 3), 3);
  state.setUsage(T.DynamicDrawUsage);
  geometry.setAttribute("mark", state);
  const mesh = new T.InstancedMesh(
    geometry,
    new T.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      vertexShader: `
      attribute vec3 mark;
      varying vec3 info;
      varying vec2 pt;
      void main(){
        pt=uv*2.-1.;
        info=mark;
        gl_Position=projectionMatrix*modelViewMatrix*instanceMatrix*vec4(position,1.);
      }`,
      fragmentShader: `
      varying vec2 pt;
      varying vec3 info;
      void main(){
        float age=info.x;
        float d=length(pt);
        float fade=1.-smoothstep(.26,1.,age);
        if(info.y>0.){
          float theta=atan(pt.y,pt.x);
          float wave=.023*sin(9.*theta+info.z)+.04*cos(4.*theta-age*3.);
          float r=d+wave;
          float foam=.43*exp(-350.*(r-.84)*(r-.84))+.34*exp(-195.*(r-.58)*(r-.58));
          float gaps=.48+.34*sin(13.*theta+info.z+8.*d)+.14*cos(5.*theta-26.*d);
          gl_FragColor=vec4(.55,.71,.75,fade*gaps*foam*.64);
        } else {
          float r=length(vec2(pt.x,max(0.,pt.y+.06)));
          float heel=smoothstep(-.74,-.26,pt.y);
          float rim=smoothstep(.33,.66,r)*(1.-smoothstep(.66,.85,r));
          float scuff=.037*sin(26.*pt.y+info.z)+.023*cos(34.*pt.x+pt.y);
          float sole=.54*(1.-smoothstep(.34,.88,d+scuff));
          float bank=info.z*(1.-smoothstep(.025,.18,abs(r+scuff-.87)))*heel;
          gl_FragColor=vec4(mix(vec3(.022,.011,.008),vec3(.10,.15,.19),info.z)+vec3(.68,.7,.76)*bank,
                            fade*(-info.y)*max(max(sole,rim*heel),.67*bank));
        }
      }`,
    }),
    limit,
  );
  mesh.frustumCulled = false;
  mesh.count = 0;
  mesh.renderOrder = 2;
  mesh.instanceMatrix.setUsage(T.DynamicDrawUsage);
  scene.add(mesh);
  // Transient fans of fine spray sit underneath the individual airborne
  // droplets. Each instance uses a fixed patch of noise anchored at contact.
  const plumeData = new T.InstancedBufferAttribute(
    new Float32Array(limit * 4),
    4,
  );
  plumeData.setUsage(T.DynamicDrawUsage);
  const quad = new T.PlaneGeometry(1, 1);
  quad.setAttribute("phase", plumeData);
  const plume = new T.InstancedMesh(
    quad,
    new T.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      uniforms: { cloud: { value: noise } },
      vertexShader: `
    attribute vec4 phase;
    varying vec4 layer;
    varying vec2 pt;
    void main(){
      layer=phase;
      pt=uv*2.-1.;
      float age=phase.x;
      // Expand in camera space without yaw changes during the action camera.
      vec4 eye=modelViewMatrix*vec4(instanceMatrix[3].xyz,1.);
      vec2 size=vec2(.28+.97*age,.22+.54*age);
      size.y+=phase.y*.39*sin(age*3.14159);
      eye.xy+=position.xy*size;
      gl_Position=projectionMatrix*eye;
    }`,
      fragmentShader: `
    uniform sampler2D cloud;
    varying vec4 layer;
    varying vec2 pt;
    void main(){
      float age=layer.x;
      float water=layer.y;
      float snow=max(0.,layer.z);
      vec2 uv=pt*vec2(.22,.18)+vec2(layer.w,layer.w*.37);
      float mass=texture2D(cloud,uv+vec2(.027,.042)*age).r;
      float fine=texture2D(cloud,2.7*uv+mass*.12).r;
      vec2 fan=pt*vec2(1.-.31*water*pt.y,1.);
      float edge=dot(fan,fan)+.57*(.5-mass);
      float density=smoothstep(.25,.69,.73*mass+.27*fine)*(1.-smoothstep(.06,.93,edge));
      float envelope=smoothstep(0.,.14,age)*(1.-smoothstep(.18,1.,age));
      vec3 hue=mix(vec3(.34,.24,.14),vec3(.71,.82,.94),max(snow,water));
      float opacity=.25+.42*water+.27*snow+.21*min(0.,layer.z);
      gl_FragColor=vec4(hue,density*opacity*envelope);
    }`,
    }),
    limit,
  );
  plume.frustumCulled = false;
  plume.instanceMatrix.setUsage(T.DynamicDrawUsage);
  plume.count = 0;
  plume.renderOrder = 3;
  scene.add(plume);
  const temp = new T.Object3D();
  const active = [];
  function strike({ x, s, angle, side = 0 }, w) {
    if (active.length === limit) active.shift();
    const dx = x - path(s);
    const pitch = w
      ? 0
      : Math.atan(
          (traceSurface(dx, s + 0.3) - traceSurface(dx, s - 0.3)) / 0.6,
        );
    const roll = w
      ? 0
      : Math.atan(
          (traceSurface(dx + 0.16, s) - traceSurface(dx - 0.16, s)) / 0.32,
        );
    active.push({
      x,
      s,
      angle,
      pitch,
      roll,
      y: w ? w.level + 0.027 : traceSurface(dx, s) + 0.016,
      age: 0,
      elapsed: 0,
      side,
      rain: storm(s),
      w,
      ice: snow(s),
      strength: 0.51 + 0.23 * storm(s) + 0.31 * snow(s),
    });
  }
  function update(dt, s, reset) {
    let index = 0,
      clouds = 0;
    for (const a of active) {
      a.age += dt / (a.w ? 0.61 : 3.35 + 2.7 * a.ice);
      if (reset || a.age >= 1 || a.s < s - 6) continue;
      const { age, w } = a;
      const radius = 0.22 + 1.36 * age;
      temp.position.set(a.x + (w ? w.speed * age * 0.54 : 0), a.y, -a.s);
      temp.rotation.set(-Math.PI / 2 + a.pitch, a.roll, a.angle, "XYZ");
      temp.scale.set(w ? radius : 0.22, w ? 0.86 * radius : 0.29, 1);
      temp.updateMatrix();
      mesh.setMatrixAt(index, temp.matrix);
      state.setXYZ(index, age, w ? 1 : -a.strength, w ? a.s : a.ice);
      active[index++] = a;
      a.elapsed += dt;
      const t = a.elapsed / (w ? 0.39 : 0.61);
      if (t < 1) {
        temp.matrix.makeTranslation(
          a.x +
            a.side * t * (w ? 0.28 : 0.12) +
            (w ? w.speed * a.elapsed * 0.18 : 0),
          a.y + 0.077 + (w ? 0.27 * Math.sin(t * Math.PI) : 0.21 * t),
          -a.s + t * (w ? 0.64 : 0.49),
        );
        plume.setMatrixAt(clouds, temp.matrix);
        plumeData.setXYZW(
          clouds++,
          t,
          w ? 1 : 0,
          w ? 0 : a.ice - a.rain,
          a.s * 0.13 + a.x,
        );
      }
    }
    plume.count = clouds;
    if (clouds) plume.instanceMatrix.needsUpdate = plumeData.needsUpdate = true;
    mesh.count = active.length = index;
    if (index) mesh.instanceMatrix.needsUpdate = state.needsUpdate = true;
  }
  return { strike, update };
}
