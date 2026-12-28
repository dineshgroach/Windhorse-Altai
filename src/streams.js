import * as T from "three";
import { Reflector } from "three/addons/objects/Reflector.js";
import { bend, path, streams, sm, rng, wet } from "./game.js";

// Use the very same stones for the rendered bank and the downstream foam field.
export const shoals = new Map();
for (const w of streams) {
  const random = rng(843 + w.a),
    rocks = [];
  for (const side of [-1, 1]) {
    for (let i = 0; i < (w.b - w.a) * (w.small ? 2.7 : 1.7); i++) {
      const size =
        (w.small ? 0.35 : 0.48) + random() ** 2 * (w.small ? 1.04 : 2.18);
      const x = side * (5.2 + 0.46 * size + random() ** 1.6 * 11);
      const a = w.a + bend(w, x),
        b = w.b + bend(w, x, true);
      rocks.push({ x, s: a + (b - a) * random(), size });
    }
  }
  shoals.set(w, rocks);
}

// Periodic, multi-octave heightfield with matching slopes, generated once.
// Samples are advected at several scales rather than changing the texture in place.
function ripples() {
  const n = 256,
    values = new Float32Array(n * n),
    random = rng(962);
  const pixel = (x, y) => (x & (n - 1)) + n * (y & (n - 1));
  for (let k = 0; k < 64; k++) {
    const angle = random() * Math.PI * 2;
    const freq = 3 + random() ** 2 * 39,
      phase = random() * 6.283;
    const dx = (Math.round(freq * Math.cos(angle)) * 2 * Math.PI) / n;
    const dy = (Math.round(freq * Math.sin(angle)) * 2 * Math.PI) / n;
    for (let y = 0; y < n; y++)
      for (let x = 0; x < n; x++)
        values[pixel(x, y)] += Math.sin(x * dx + y * dy + phase) / (freq + 1);
  }
  const data = new Uint8ClampedArray(n * n * 4);
  for (let y = 0; y < n; y++)
    for (let x = 0; x < n; x++) {
      const i = pixel(x, y);
      data[4 * i] =
        128 + 280 * (values[pixel(x + 1, y)] - values[pixel(x - 1, y)]);
      data[4 * i + 1] =
        128 + 280 * (values[pixel(x, y + 1)] - values[pixel(x, y - 1)]);
      data[4 * i + 2] = 128 + 133 * values[i];
      data[4 * i + 3] = random() * 255;
    }
  const tex = new T.DataTexture(new Uint8Array(data.buffer), n, n);
  tex.wrapS = tex.wrapT = T.RepeatWrapping;
  tex.minFilter = T.LinearMipMapLinearFilter;
  tex.magFilter = T.LinearFilter;
  tex.generateMipmaps = true;
  tex.needsUpdate = true;
  return tex;
}
function channelGeometry(w) {
  const positions = [],
    flow = [],
    indices = [];
  // More detail in the riding corridor, where hoof wakes and shorelines meet.
  const across = 184,
    along = Math.ceil((w.b - w.a) * 3.5);
  const stones = shoals.get(w);
  for (let j = 0; j <= across; j++) {
    const u = (j / across) * 2 - 1;
    const x = 14 * u + 58 * u ** 5;
    const a = w.a + bend(w, x),
      b = w.b + bend(w, x, true);
    for (let k = 0; k <= along; k++) {
      const v = k / along,
        s = a + v * (b - a),
        edge = Math.min(s - a, b - s);
      const i = positions.length / 3;
      positions.push(path(s) + x, s - w.middle, 0);
      let churn = 0;
      if (Math.abs(x) < 24)
        for (const stone of stones) {
          const dx = ((x - stone.x) * Math.sign(w.speed)) / stone.size;
          const dz = (s - stone.s) / stone.size;
          if (dx < -0.8 || dx > 3.4 || Math.abs(dz) > 1.4) continue;
          const lateral = Math.abs(dz) - Math.max(0, dx) * 0.17;
          churn = Math.max(
            churn,
            sm(-0.8, -0.15, dx) * sm(3.4, 0.3, dx) * sm(0.82, 0.21, lateral),
          );
        }
      flow.push(edge, churn, x);
      if (j && k)
        indices.push(i - along - 2, i - 1, i, i - along - 2, i, i - along - 1);
    }
  }
  const g = new T.BufferGeometry();
  g.setAttribute("position", new T.Float32BufferAttribute(positions, 3));
  g.setAttribute("channel", new T.Float32BufferAttribute(flow, 3));
  g.setIndex(indices);
  return g;
}

const shader = {
  name: "Altai current",
  uniforms: {
    tDiffuse: { value: null },
    textureMatrix: { value: null },
    color: { value: null },
  },
  vertexShader: `
  attribute vec3 channel;
  uniform float age,speed;
  uniform mat4 textureMatrix;
  varying vec4 projected;
  varying vec3 waterPos,bank;
  void main(){
    bank=channel;
    float x=channel.z-speed*age;
    float z=position.y;
    float swell=sin(x*3.3+z*1.5+sin(z*3.))+ .53*cos(x*6.1-z*3.9+age*.84);
    vec3 p=position;
    p.z+=(.009+.004*abs(speed)+.032*bank.y)*swell*smoothstep(.0,.92,bank.x);
    projected=textureMatrix*vec4(position,1.);
    waterPos=(modelMatrix*vec4(p,1.)).xyz;
    gl_Position=projectionMatrix*viewMatrix*vec4(waterPos,1.);
  }`,
  fragmentShader: `
  varying vec4 projected;
  varying vec3 waterPos,bank;
  uniform float age,speed,mirror,small;
  uniform sampler2D tDiffuse,waves,sky,bed,sediment;
  uniform vec3 horses[6];
  void main(){
    vec3 view=cameraPosition-waterPos;
    float dist=length(view);
    vec3 eye=view/dist;
    float edge=bank.x;
    float turbulence=bank.y;
    float x=bank.z;
    float across=waterPos.z+.17*sin(.8*x)+.055*sin(x*2.3);
    vec2 p=vec2(x-speed*age,across);
    vec3 a=texture2D(waves,p*vec2(.125,.203)).rgb-.5;
    vec3 b=texture2D(waves,p*vec2(.27,.48)+vec2(.029*age,0.)+a.b*.043).rgb-.5;
    vec3 c=texture2D(waves,p*vec2(.73,1.24)+vec2(-age*.052,age*.026)+b.b*.035).rgb-.5;
    vec2 slope=(a.rg*.29+b.rg*.17+c.rg*.096)*(.76+abs(speed)*.15+turbulence*1.64);
    slope.x+=.036*sin(3.3*p.x-1.5*waterPos.z);
    // Rain rings drift with the surface between impacts. Fade before their
    // diameter falls below a couple of screen pixels.
    if(small<.5 && dist<21.){
      vec2 tile=(waterPos.xz-vec2(.43*speed*age,0.))*2.36;
      vec2 cell=floor(tile);
      vec3 noise=texture2D(waves,(cell+.5)/256.).bga;
      float phase=fract(age*1.87+noise.z);
      vec2 delta=fract(tile)-.5-.17*(noise.xy-.5);
      float r=length(delta);
      float peak=r-phase*.41;
      float wave=sin(peak*64.)*exp(-422.*peak*peak);
      slope+=delta/max(.01,r)*wave*(1.-phase)*.24*(1.-smoothstep(9.,21.,dist));
    }
    float wake=0.;
    for(int i=0;i<6;i++){
      if(horses[i].z<.001)continue;
      vec2 d=waterPos.xz-horses[i].xy;
      d.x-=speed*.085*max(0.,d.y);
      float trail=smoothstep(-1.22,-.21,d.y)*(1.-smoothstep(.3,5.8,d.y))*horses[i].z;
      float radius=abs(d.x)-.24*max(0.,d.y)-.36+.18*b.b;
      float band=1.-smoothstep(.06,.54,abs(radius));
      float crest=sin(18.*radius-10.*age+2.3*d.y);
      slope+=vec2(sign(d.x),-.26)*trail*band*crest*.29;
      wake+=trail*band*(.76+.21*crest);
    }
    vec3 normal=normalize(vec3(slope.x,1.,slope.y));
    vec3 ray=reflect(-eye,normal);
    float fresnel=.045+.955*pow(1.-max(dot(eye,normal),0.),4.4);
    vec2 coord=projected.xy/projected.w;
    vec2 distortion=slope*vec2(.086,.27)*clamp(13./dist,.18,1.2);
    vec3 reflected=texture2D(sky,vec2(.5+.38*ray.x,.32+.77*ray.y)).rgb;
    if(mirror>.0){
      vec3 scene=texture2D(tDiffuse,clamp(coord+distortion,.002,.998)).rgb;
      reflected=mix(reflected,scene,mirror);
    }
    // Let the bed show in shallows. Stationary stone and silt define
    // the irregular wet line, while refracted ripples move over it.
    vec2 bedUV=waterPos.xz*vec2(1.,-1.);
    float silt=texture2D(sediment,bedUV*.38).g;
    vec3 pebble=texture2D(bed,bedUV*.58+.039*slope).rgb;
    float ledge=(silt-.23)*1.63+.71*(pebble.g-.23)+.16*b.b+.04*sin(age*3.1+x*1.98);
    float margin=max(0.,edge-.23+ledge);
    float depth=smoothstep(.0,mix(4.1,1.89,small),margin);
    vec3 water=mix(vec3(.046,.131,.128),vec3(.021,.069,.077),depth);
    float lightNet=abs(a.b+.53*b.b-.16*c.b);
    float caustic=1.-smoothstep(.012,.066,lightNet);
    water*=.87+.21*a.b+.13*b.b+small*(.07+.31*caustic)*(1.-.63*fresnel);
    vec3 shallows=mix(pebble,texture2D(bed,bedUV*.32+vec2(.038*slope)).rgb,.48)*vec3(.46,.52,.49);
    water=mix(shallows*(.83+.31*caustic),water,.21+.79*depth);
    float glint=pow(max(0.,dot(ray,normalize(vec3(-.53,.53,-.72)))),175.);
    vec3 rgb=mix(water,reflected,clamp(.16+.77*fresnel,.0,.94));
    rgb+=vec3(1.,.91,.69)*glint*(.36+1.46*small);
    // Windrows spread downstream of obstacles. Faster capillary waves break the edges.
    float seam=(1.-smoothstep(.015,.35,abs(margin-.32)))*(.12+.37*max(0.,b.b+c.b));
    float streaks=smoothstep(.14,.46,a.b*.35+b.b*.57+c.b*.36+abs(slope.y)*.46);
    float riffle=clamp(turbulence*(.78-.21*small)+wake*.63+seam,0.,1.);
    float bubbles=smoothstep(.30,.91,riffle+.33*b.b+.49*c.b+.10*a.b);
    float foam=clamp(.57*bubbles+.41*riffle*streaks+.08*streaks,0.,1.);
    foam*=clamp(.58+1.65*abs(c.r)+.25*a.g,.32,1.);
    rgb=mix(rgb,vec3(.54,.64,.61)+.12*small,foam);
    rgb=mix(rgb,vec3(.38,.47,.51),smoothstep(84.,317.,dist));
    float alpha=(1.-smoothstep(270.,347.,dist))*(.28+.42*depth+.32*fresnel-.075*small+.36*foam)*smoothstep(.0,1.16,margin)*smoothstep(0.,.27,edge);
    gl_FragColor=vec4(rgb,clamp(alpha,0.,1.));
  }`,
};

export function makeStreams(scene, tex, clock) {
  const wakes = Array.from({ length: 6 }, () => new T.Vector3());
  const waves = ripples();
  const pools = streams.map((w) => {
    const mesh = new Reflector(channelGeometry(w), {
      textureWidth: 640,
      textureHeight: 360,
      multisample: 0,
      shader,
      clipBias: 0.001,
    });
    mesh.rotation.x = -Math.PI / 2;
    mesh.position.set(0, w.level, -w.middle);
    mesh.material.transparent = true;
    mesh.material.depthWrite = false;
    mesh.renderOrder = 1;
    const uniforms = mesh.material.uniforms;
    Object.assign(uniforms, {
      age: clock,
      bed: { value: tex.gravel },
      sediment: { value: tex.dirt },
      speed: { value: w.speed },
      small: { value: Number(w.small) },
      sky: { value: w.small ? tex.valley : tex.sky },
      waves: { value: waves },
      horses: { value: wakes },
      mirror: { value: 0 },
    });
    const reflect = mesh.onBeforeRender;
    mesh.onBeforeRender = (...args) => {
      if (uniforms.mirror.value > 0) reflect(...args);
    };
    scene.add(mesh);
    return { w, mesh, uniforms };
  });
  return (s, riders, quality) => {
    for (const { w, mesh, uniforms } of pools) {
      const distance = Math.max(0, w.a - s, s - w.b);
      mesh.visible = distance < 364 && s < w.b + 14;
      uniforms.mirror.value = quality === 2 ? 1 - sm(27, 44, distance) : 0;
    }
    for (const r of riders)
      wakes[r.i].set(
        path(r.s) + r.x * 0.73,
        -r.s,
        !r.fall && wet(r.s) ? sm(0, 8, r.v) * sm(0.25, 0.04, r.h) : 0,
      );
  };
}
