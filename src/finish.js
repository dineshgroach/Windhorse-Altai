import { Vector2 } from "three";
// Common moisture / snow light for the world and the rider's hands.
export const weatherLight = { value: new Vector2() };
export function wear(material, kind, tex) {
  const old = material.onBeforeCompile;
  const key = material.customProgramCacheKey();
  material.customProgramCacheKey = () => key + "-worn-" + kind;
  material.onBeforeCompile = (s, renderer) => {
    old(s, renderer);
    s.uniforms.airMoisture = weatherLight;
    s.uniforms.grainMap = {
      value:
        kind === "wood" ? tex.bark : kind === "hide" ? tex.glove : tex.dirt,
    };
    s.vertexShader =
      "varying vec3 wearPoint;\n" +
      s.vertexShader.replace(
        "#include <begin_vertex>",
        "#include <begin_vertex>\n wearPoint=position;",
      );
    s.fragmentShader =
      "varying vec3 wearPoint;uniform vec2 airMoisture;uniform sampler2D grainMap;\n" +
      s.fragmentShader.replace(
        "#include <opaque_fragment>",
        `
      {
      vec2 coord=wearPoint.xy+vec2(.58,.37)*wearPoint.z;
      float wet=airMoisture.x;
      float frost=airMoisture.y;
      float grains=texture2D(grainMap,coord*6.7).g;
      float patina=texture2D(grainMap,coord*1.18+grains*.031).r;
      vec3 raw=outgoingLight;
      ${finishes[kind]}
      outgoingLight*=mix(vec3(1.),vec3(.94,.992,1.05),frost);
      }
      #include <opaque_fragment>`,
      );
  };
  return material;
}
const finishes = {
  iron: `
  float stain=smoothstep(.16,.48,patina*.78+grains*.33);
  float scoring=texture2D(grainMap,coord*vec2(4.,48.)+patina*.05).g;
  float scratch=smoothstep(.37,.64,scoring)*smoothstep(.23,.56,grains);
  vec3 umber=vec3(.087,.051,.024);
  outgoingLight=raw*(.61+.61*grains+.41*patina)*(1.-wet*.17);
  outgoingLight=mix(outgoingLight,umber,stain*.28)+.086*scratch;
  outgoingLight+=wet*vec3(.017,.022,.027)*grains;`,
  hide: `
  float pebbles=texture2D(grainMap,coord*2.1+vec2(.018*patina)).g;
  float scuffed=smoothstep(.19,.39,pebbles+.32*grains);
  outgoingLight*=vec3(1.02,.94,.83)*(.69+.57*patina+.74*grains)*(1.-.21*wet);
  outgoingLight+=vec3(.092,.058,.033)*scuffed*(.48+.52*pebbles);`,
  cloth: `
  float thread=sin(931.*coord.x+8.*patina)*sin(734.*coord.y);
  float fade=1.-smoothstep(.001,.012,fwidth(coord.x)+fwidth(coord.y));
  outgoingLight*=vec3(.92,.91,.88)*(.69+.62*grains+.42*patina+.16*thread*fade)*(1.-.27*wet);`,
  wood: `
  float rings=texture2D(grainMap,coord*vec2(9.6,.53)+.08*patina).r;
  float split=smoothstep(.11,.23,rings+.12*grains);
  float shaft=(1.-smoothstep(.019,.029,length(wearPoint.xz)))*(1.-smoothstep(1.04,1.2,abs(wearPoint.y)));
  outgoingLight=mix(raw*.84,(raw+vec3(.076,.036,.014))*(.49+2.4*rings+.29*split),shaft)*(1.-.21*wet);`,
};
