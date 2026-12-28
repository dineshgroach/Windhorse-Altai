import * as T from "three";
import { path, Y, marshLevel, nearbyStream, bankDistance } from "./game.js";

// Water runs between grass bars. The opaque riverbed masks the surface,
// and the tributary fades under the white water at each crossing.
export function backwaters(scene, tex, clock) {
  const surface = new T.ShaderMaterial({
    uniforms: { clock, ripple: { value: tex.ruts_n }, sky: { value: tex.sky } },
    vertexShader: `
    attribute vec2 confluence; varying float shallows;
    varying float blend;
    varying vec3 pt;
    void main(){
      blend=confluence.x; shallows=confluence.y; pt=position;
      gl_Position=projectionMatrix*viewMatrix*vec4(position,1.);
    }`,
    fragmentShader: `
    varying vec3 pt;
    varying float blend;
    varying float shallows; uniform sampler2D ripple,sky;
    uniform float clock;
    void main(){
      vec2 p=pt.xz;
      vec2 n=texture2D(ripple,p*vec2(.22,.51)+vec2(.01,-.083)*clock).xy-.5;
      n+=.41*(texture2D(ripple,p.yx*.65+vec2(-.061,.044)*clock).yx-.5);
      vec3 normal=normalize(vec3(n.x*.28,1.,n.y*.36));
      vec3 v=normalize(cameraPosition-pt);
      vec3 r=reflect(-v,normal);
      float fr=pow(1.-clamp(dot(normal,v),0.,1.),4.);
      vec3 refl=texture2D(sky,vec2(.49+.42*r.x,.37+r.y*.9)).rgb;
      vec3 color=mix(vec3(.039,.104,.097),refl*vec3(.45,.54,.58)+vec3(.065,.085,.093),.22+.76*fr);
      float light=pow(max(0.,dot(r,normalize(vec3(-.55,.36,-.85)))),42.);
      color+=vec3(.39,.44,.48)*light;
      float dist=length(cameraPosition-pt);
      color=mix(color,vec3(.38,.45,.51),smoothstep(73.,288.,dist));
      gl_FragColor=vec4(color,(.63+.33*fr)*blend*smoothstep(-.035,.18,shallows+.18*n.x)*(1.-smoothstep(243.,315.,dist)));
      #include <colorspace_fragment>
    }`,
    transparent: true,
    depthWrite: false,
    side: T.DoubleSide,
    forceSinglePass: true,
  });
  const pieces = [];
  for (let s0 = 1560; s0 < 2130; s0 += 40) {
    const v = [],
      faces = [],
      blend = [];
    for (const sign of [-1, 1])
      for (let k = 0; k <= 40; k++) {
        const s = s0 + k,
          w = nearbyStream(s, 12);
        for (let j = 0; j <= 46; j++) {
          const x = sign * (j + 5.2),
            n = v.length / 3;
          v.push(path(s) + x, marshLevel, -s);
          blend.push(
            w ? T.MathUtils.smoothstep(-bankDistance(w, x, s), 0, 1.2) : 1,
            marshLevel - Y(x, s),
          );
          if (k && j) faces.push(n - 48, n - 47, n, n, n - 1, n - 48);
        }
      }
    const geo = new T.BufferGeometry();
    geo.setAttribute("position", new T.Float32BufferAttribute(v, 3));
    geo.setAttribute("confluence", new T.Float32BufferAttribute(blend, 2));
    geo.setIndex(faces);
    const mesh = new T.Mesh(geo, surface);
    mesh.renderOrder = 1;
    scene.add(mesh);
    pieces.push({ s0, mesh });
  }
  return (s) => {
    for (const { s0, mesh } of pieces)
      mesh.visible = s0 < s + 326 && s0 > s - 56;
  };
}
