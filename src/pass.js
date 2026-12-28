import * as T from "three";
import { sunlightGLSL } from "./meadow.js";
import { rng } from "./game.js";
// Texture blends use track coordinates for longitudinal ruts and world coordinates for the stones.
export function soil(tex, clock) {
  const m = new T.MeshPhongMaterial({ shininess: 24, specular: 0x252628 });
  m.onBeforeCompile = (s) => {
    let decl =
      "varying float shore;varying float altitude;varying vec3 stp;uniform float age;\n";
    for (let a of [
      "grass",
      "ruts",
      "ruts_n",
      "gravel",
      "gravel_n",
      "powder",
      "powder_n",
      "cliff",
      "soil",
      "sky",
      "dirt",
    ]) {
      s.uniforms["t_" + a] = { value: tex[a] };
      decl += "uniform sampler2D t_" + a + ";\n";
    }
    s.uniforms.age = clock;
    s.uniforms.meadowMap = { value: tex.meadowMap };
    decl += sunlightGLSL;
    s.vertexShader =
      "attribute float bankWet; varying float altitude; varying float shore; varying vec3 stp;\n" +
      s.vertexShader.replace(
        "#include <begin_vertex>",
        "#include <begin_vertex>\n stp=vec3(uv,position.x);shore=bankWet;altitude=position.y;",
      );
    s.fragmentShader =
      decl +
      s.fragmentShader
        .replace(
          "#include <map_fragment>",
          `
 vec2 p=stp.zy;
 float lengthwise=stp.y;
 float rain=smoothstep(1058.,1238.,lengthwise)*(1.-smoothstep(1852.,2190.,lengthwise));
 float cold=smoothstep(2708.,2940.,lengthwise);
 float x=stp.x+.16*sin(p.y*.18);
 float meander=.45*sin(.058*p.y+.71*sin(p.y*.092))+.18*cos(.143*p.y)+.072*sin(.39*p.y);
 float along=stp.x-meander;
 float spacing=1.18+.14*cos(p.y*.073)+.058*sin(p.y*.37+along);
 vec2 grainUV=mat2(.81,.59,-.59,.81)*p;
 float wear=texture2D(meadowMap,p*vec2(.135,.043)).r;
 float aggregate=texture2D(t_gravel,grainUV*.82).r;
 float split=texture2D(t_dirt,grainUV*.339).g;
 float rutDist=abs(along)-spacing+.092*(aggregate-.28)+.19*(split-.26);
 float rut=(1.-smoothstep(.038,.19+.32*wear,abs(rutDist)))*smoothstep(.08,.63,wear+.19*split);
 float braid=(1.-smoothstep(.02,.34,abs(rutDist-.42-.22*sin(.102*p.y))))*smoothstep(.4,.78,wear);
 vec2 lane=vec2(along*.29+.036*split,p.y*.112+.06*wear);
 vec2 rockuv=p*.32;
 vec3 r=texture2D(t_ruts,lane).rgb;
 vec3 g=texture2D(t_gravel,rockuv).rgb;
 vec3 h=texture2D(t_powder,rockuv*.49).rgb;
 float tone=texture2D(t_dirt,p*.037).g;
 float fleck=texture2D(t_dirt,p*.83).g;
 float n=texture2D(t_gravel,vec2(x*.44,p.y*.069)).g;
 float edge=abs(stp.x-meander*.64)+.69*(wear-.46)+.49*(aggregate-.25)+.31*sin(p.y*.51)+1.3*(tone-.27)+.64*(fleck-.31);
 float steppe=smoothstep(33.,105.,lengthwise)*(1.-smoothstep(975.,1132.,lengthwise));
 float ravine=smoothstep(2055.,2220.,lengthwise)*(1.-smoothstep(2498.,2708.,lengthwise));
 float field=smoothstep(3.6-.94*steppe,5.32-.76*steppe,edge+.12*rain);
 float trail=clamp(.84*rut+.39*braid+.15*wear,0.,1.);

 float ice=smoothstep(2708.,2940.,lengthwise+(tone-.31)*190.);
 float blotch=.87+.17*sin(p.y*.15+p.x*.21)+.15*cos(p.x*.37+p.y*.36);
 float wetness=smoothstep(.03,.98,rain);
 float puddle=smoothstep(.13,.30,tone*.54+n*.61+trail*.075+fleck*.06)*(1.-smoothstep(2.56,4.69,edge));
 vec3 b=mix(g*vec3(.97,1.05,1.16),r*1.39,.32+.31*trail);
 b=mix(b,vec3(dot(b,vec3(.29,.58,.13)))*vec3(.87,.98,1.02),.34+.41*wetness);
 b*=1.24-.24*trail-.11*wetness;
 vec3 grass=texture2D(t_grass,rockuv).rgb*vec3(.98,.85,.72);
 float meadowShade=1.;
 if(steppe>.0){
   float dry=drought(p);
   float patchiness=texture2D(meadowMap,p*.048+vec2(.4,.26)).r;
   float grit=texture2D(meadowMap,p*.32).r;
   float wiggle=.14*sin(p.y*.3)+.12*sin(p.y*.057)+.28*(grit-.5);
   float lanes=1.-smoothstep(.16,.76+.47*wear,abs(rutDist+.42*wiggle)+.26*(n-.25)+.26*(patchiness-.5));
   float road=smoothstep(2.1,3.8,edge+grit*.42-.17);
   vec3 loam=texture2D(t_grass,p*vec2(.067,.056)+.015*grit).rgb;
   float grain=.48+.46*grit+.48*patchiness;
   vec3 green=mix(grass,loam,.32)*mix(vec3(.58,1.12,.79),vec3(1.54,1.19,.67),dry);
   vec3 limestone=mix(g,texture2D(t_gravel,p*.071).rgb,.46)*vec3(.98,1.,.9);
   float steep=1.-clamp(dot(normalize(vNormal),mat3(viewMatrix)*vec3(0.,1.,0.)),0.,1.);
   float cuts=smoothstep(.35,.58,steep+.27*(grit-.35)+.14*patchiness)*smoothstep(7.,14.,edge);
   green=mix(green*grain,limestone,cuts*.8);
   // Thatch and faded seed grass between greener patches.
   float straw=smoothstep(.31,.73,patchiness*.57+grit*.17+.34*dry);
   green=mix(green,green*vec3(1.24,1.01,.96)+vec3(.035,.021,.012),straw);
   grass=mix(grass,green,steppe);
   float grassCover=clamp(-.12+1.14*patchiness+.61*(grit-.39)+.34*(wear-.49)+.44*road,.024,.97);
   field=mix(field,max(road,(1.-lanes)*grassCover),steppe);
   float leeward=grassWind(p,age);
   float silver=leeward*smoothstep(3.1,6.5,edge);
   grass*=mix(vec3(.956,.974,.959),vec3(1.34,1.21,1.056),silver);
   meadowShade=mix(1.,passingLight(p,age)*(.84+.34*patchiness),steppe);
   b*=mix(vec3(1.),vec3(.93,1.03,1.13)*(.76+.48*grit),steppe);
 }
 b*=mix(vec3(1.),vec3(1.55,1.06,.78),ravine);
 vec3 floorTone=mix(grass,texture2D(t_soil,rockuv*.96).rgb*vec3(.59,.66,.5),.86*rain+.08);
 floorTone=mix(floorTone,g*vec3(1.47,.89,.63),ravine*.72);
 vec3 base=mix(b*vec3(1.,.97,.92),floorTone*blotch,field);
 // Churned loam, thin grass islands and patches of light exposed grit.
 float track=1.-smoothstep(2.7,4.89,edge);
 float gravelPatch=smoothstep(.22,.58,split+.43*(wear-.5)+.39*aggregate);
 vec3 ochre=texture2D(t_soil,grainUV*.47+vec2(.08*split)).rgb*vec3(1.46,1.26,1.09);
 float gritMask=track*gravelPatch*(.66-.41*trail);
 base=mix(base,mix(ochre,g*1.45,.31+.34*wear),gritMask);
 base*=1.+track*(.45*(wear-.48)+.63*(aggregate-.23)-.31*rut-.20*braid);
 float traceGrass=track*smoothstep(.44,.72,wear+.38*split+.24*aggregate)*(1.-smoothstep(.1,.62,trail));
 base=mix(base,grass*vec3(.86,1.08,.65),traceGrass*(.47-.23*rain-.16*ravine));
 // Worn paths overlap, narrow and disappear in the verge.
 float eroded=texture2D(meadowMap,grainUV*vec2(.41,.20)+split*.16).r;
 float scuff=texture2D(t_ruts,vec2(along*.71+.4*wear,p.y*.34+.23*split)).r;
 float ditch=abs(rutDist+.35*eroded-.17);
 float outer=abs(along+.13*split)-.78*(wear-.51)-.92*(eroded-.48)-.39*sin(.21*p.y);
 float repeated=1.-smoothstep(1.61,3.63,outer);
 float raking=smoothstep(.17,.73,eroded+.41*(wear-.44)+.35*scuff+.21*(aggregate-.34));
 float disturbed=clamp((1.-smoothstep(.11,.89,ditch))*.47+raking*.67+.51*(1.-steppe)+.094,0.,1.);
 vec3 earth=mix(g*vec3(1.38,1.17,.91),mix(ochre,r*1.67,.64),.42+.45*wear);
 earth=mix(earth,texture2D(t_gravel,grainUV*.56).rgb*1.48,.28*gravelPatch);
 earth*=mix(vec3(1.03,.96,.89),vec3(.62,.69,.69),rain)*mix(vec3(1.),vec3(1.23,.86,.66),ravine);
 earth*=.65+.59*eroded+.41*scuff+.23*aggregate;
 // Let compressed seams and patches of grit survive the earth blend.
 float lip=1.-smoothstep(.018,.128,abs(ditch-.31));
 float rubbed=smoothstep(.34,.69,.41*eroded+.57*wear+.44*split);
 earth*=clamp(1.08+.97*(aggregate-.24)+.49*(eroded-.5)+.52*(scuff-.25)-.32*rut-.18*braid+.19*lip*wear,.43,1.64);
 earth=mix(earth,vec3(.49,.41,.31)*(.22+1.46*aggregate),rubbed*.32*(1.-rain));
 base=mix(base,earth,disturbed*repeated*.81);
 field*=1.-repeated*disturbed*.82;
 float bankMix=smoothstep(.04,.89,shore+.56*(fleck-.19)+.26*(wear-.42));
 vec3 cobble=texture2D(t_gravel,p*.58).rgb;
 vec3 riverRock=texture2D(t_gravel,grainUV*1.11).rgb;
 base=mix(base,(riverRock*.34+g*.27+cobble*.39)*vec3(.81,.84,.79),bankMix);
 base*=1.-.47*smoothstep(.21,.86,shore+.41*(split-.22));
 field*=1.-bankMix;
 float fen=smoothstep(1556.,1650.,p.y)*(1.-smoothstep(2055.,2130.,p.y));
 float grassBar=fen*smoothstep(3.54,5.28,edge)*(1.-bankMix)*(1.-smoothstep(1.,4.,altitude));
 float patchWet=texture2D(meadowMap,p*.064).r;
 vec3 rush=texture2D(t_grass,p*.21).rgb*mix(vec3(.68,1.27,.79),vec3(1.64,1.28,.72),patchWet);
 rush*=.82+fleck*.46;
 vec3 mud=mix(cobble,grass,.15)*vec3(.39,.51,.42);
 base=mix(base,mix(mud,rush*.92,smoothstep(-.62,-.13,altitude+.22*(patchWet-.53))),grassBar);
 // Wind scours the windward faces. Broken stone shows through snow on
 // steep ground. Lower slopes catch irregular drifts and blue sky light.
 vec3 slopeN=normalize(vNormal)*mat3(viewMatrix);
 float alp=smoothstep(2152.,2602.,p.y);
 float strata=texture2D(meadowMap,p*vec2(.033,.074)).r;
 float erosion=texture2D(meadowMap,p*.28).r;
 float steepness=1.-max(0.,slopeN.y)+.082*slopeN.x;
 float crag=smoothstep(.055,.36,steepness+.35*(strata-.5)+.21*(erosion-.58))*smoothstep(5.35,10.,edge);
 // Saturated banks grade into gravel and fractured ochre on drained
 // faces. Sample the steep cuts vertically to avoid stretched soil.
 float basin=smoothstep(1102.,1268.,p.y)*(1.-smoothstep(2392.,2595.,p.y));
 float verge=basin*smoothstep(3.55,5.89,edge+.44*(erosion-.4))*(1.-bankMix);
 float seep=0.;
 if(basin>.0){
   float moss=smoothstep(.22,.72,.52*patchWet+.32*erosion+.29*strata+.18*rain-.16*ravine);
   vec2 cut=vec2(.119*p.y+.071*p.x,.43*altitude+.056*p.y+.09*erosion);
   vec3 slab=texture2D(t_cliff,cut).rgb;
   vec3 loam=texture2D(t_soil,p*.41+.031*erosion).rgb;
   float cleft=smoothstep(.37,.74,steepness+.12*erosion+.07*strata);
   float runnel=texture2D(meadowMap,vec2(.42*p.y+.17*p.x,.15*altitude+.031*erosion)).r;
   seep=verge*smoothstep(.34,.81,runnel+.14*strata)*(1.-.68*cleft);
   vec3 humus=mix(loam*vec3(.76,.81,.68),grass*vec3(.86,1.19,.81),moss);
   vec3 broken=mix(g*.86,cobble,.42)*mix(vec3(.76,.88,.91),vec3(1.23,.93,.76),ravine);
   vec3 bluff=mix(broken,slab*vec3(.78,.94,.96),.65)*(.62+.76*erosion);
   vec3 bank=mix(humus,bluff,clamp(cleft+.65*(1.-moss),0.,1.));
   float lichen=smoothstep(.29,.73,.43*patchWet+.47*erosion+.32*runnel-.19*steepness);
   bank=mix(bank,mix(loam*vec3(.52,.75,.61),rush,.77),.75*lichen);
   bank*=.61+.44*strata+.45*erosion+.21*fleck;
   base=mix(base,bank,verge*(1.-.69*grassBar));
   base=mix(base,base*vec3(.51,.65,.65),seep);
   base=mix(base,mix(base,broken,.61*fleck+.14),basin*ravine);
 }
 vec3 slate=g*vec3(.81,.89,1.06);
 if(alp>.0){
  vec3 wall=texture2D(t_cliff,vec2(.095*p.y,.16*altitude+.058*p.x)).rgb;
  slate=mix(slate,wall*vec3(.84,.9,.99),.68)*(.72+.77*erosion);
  base=mix(base,slate,alp*max(crag,smoothstep(2460.,2805.,p.y)*.91));
 }
 float apron=clamp(1.-crag,0.,1.);
 float dust=texture2D(meadowMap,p*vec2(.081,.021)+.018*erosion).r;
 float roadside=smoothstep(2.9,5.38,edge+2.*(dust-.5));
 float drift=smoothstep(.21,.75,.51*dust+.37*strata+.12*erosion);
 vec3 snow=mix(vec3(.48,.61,.8),vec3(.89,.895,.93),clamp(.29+.52*drift-.46*slopeN.x-.31*slopeN.z,0.,1.));
 float grooves=clamp(rut+.5*braid,0.,1.);
 float churn=.69+.065*fleck-.09*grooves-.084*trail+.13*(erosion-.5);
 snow*=mix(churn,1.,roadside)*(.57+.42*h.g)*(.82+.21*drift);
 snow*=vec3(.87,.973,1.06);
 snow=mix(snow,snow*vec3(.63,.75,.91),clamp(steepness*1.6+.43*(1.-strata),0.,.76));
 snow=mix(snow,mix(g,slate,.64),.28*smoothstep(.65,.84,erosion)*(1.-roadside));
 snow*=.92+.14*texture2D(t_powder,vec2(p.x*.31,p.y*.24)).g;
 // Wind-scoured crust along the drifts.
 vec2 scour=p*vec2(.17,.61)+.15*strata+.046*erosion;
 float ribs=texture2D(meadowMap,scour).r;
 float frostline=smoothstep(.35,.84,ribs+.15*drift);
 snow*=1.+roadside*(.19*frostline-.079);
 float packed=smoothstep(.0,.78,apron+.24*(erosion-.48)+.39*(strata-.53));
 float iceCover=ice*packed;
 float slush=track*clamp(.38*rut+.27*braid+.34*smoothstep(.57,.84,wear+.49*split)+.29*smoothstep(.48,.75,eroded+.19*scuff),0.,1.);
 float churned=smoothstep(.24,.68,slush+.17*(aggregate-.21)+.25*(erosion-.55));
 snow=mix(snow,mix(vec3(.088,.082,.072),g,.36),.54*churned);
 snow*=1.+.34*(dust-.47)+.26*(aggregate-.28);
 snow*=mix(vec3(1.),vec3(.69,.735,.82),slush);
 float cloudShadow=.77+.19*texture2D(meadowMap,p*.047-vec2(.039,.012)*age).r+.13*(erosion-.47);
 float varA=mix(1.,cloudShadow,.32+.68*rain);
 diffuseColor.rgb=mix(base*(.71+.88*tone)*varA,snow,iceCover);
 `,
        )
        .replace(
          "#include <normal_fragment_maps>",
          `
 vec3 detailN=mix(texture2D(t_gravel_n,rockuv).xyz,texture2D(t_ruts_n,lane).xyz,.52+.19*trail);
 detailN=mix(detailN,texture2D(t_gravel_n,p*.63+.019*erosion).xyz,.87*verge);
 detailN=mix(detailN,texture2D(t_powder_n,rockuv*.49).xyz,iceCover)*2.-1.;
 vec2 ripple=texture2D(t_ruts_n,p*.49+vec2(age*.05,age*.024)).xy-.5;
 vec3 slopes=vec3(detailN.x,0.,-detailN.y)*mix(mix(.69,.28,iceCover),.08,wetness*puddle)+vec3(ripple.x,0.,ripple.y)*.13*wetness;
 vec2 seam=vec2(dFdx(erosion),dFdy(erosion));
 vec3 ridgeDetail=vec3(seam*.42,0.)*clamp(crag+.41*verge,0.,1.);
 float wall=sign(rutDist)*smoothstep(.01,.14,abs(rutDist))*(1.-smoothstep(.15,.42,abs(rutDist)));
 slopes.x-=wall*(.11+.15*iceCover)*sign(along)*track;
 slopes.xz+=(texture2D(t_gravel_n,grainUV*.82).rg-.5)*(.62*gritMask+.32*track+.47*bankMix);
 normal=normalize(normal+mat3(viewMatrix)*slopes+ridgeDetail);
 `,
        )
        .replace(
          "#include <opaque_fragment>",
          `
 vec3 look=normalize(vViewPosition);
 vec3 rr=reflect(-look,normal)*mat3(viewMatrix);
 float fr=pow(1.-clamp(dot(look,normal),0.,1.),2.2);
 vec3 reflection=texture2D(t_sky,vec2(.5+.38*rr.x,.41+rr.y*.82)).rgb;
 float sunF=pow(max(dot(rr,normalize(vec3(-.4,.54,-.85))),.0),8.);
 float sheen=(.053+.49*wetness)*(1.-field)*(.24+puddle*.84)*(.21+.68*fr);
 outgoingLight+=.17*seep*fr*reflection;
 outgoingLight+=sheen*(reflection*.61+vec3(.20,.21,.208)*sunF);
 outgoingLight*=1.-.42*field*(.5+.5*rain)*(1.-iceCover)*(1.-.79*grassBar);
 outgoingLight*=mix(vec3(1.),vec3(.96,1.022,1.085),iceCover);
 float glint=pow(max(0.,dot(rr,normalize(vec3(-.61,.64,-.72)))),38.);
 outgoingLight+=vec3(.31,.34,.37)*iceCover*glint*(.31+frostline);
 outgoingLight+=iceCover*vec3(1.,.79,.59)*.085*max(0.,dot(slopeN,normalize(vec3(-.65,.29,-.6))));
 outgoingLight*=meadowShade*(1.+steppe*.24*field);
 // Mottled skylight underneath the forest canopy. Keep open meadows and camps clear.
 float woodland=smoothstep(933.,1100.,lengthwise)*(1.-smoothstep(1550.,1660.,lengthwise))
   +smoothstep(2770.,2980.,lengthwise)*(1.-smoothstep(3170.,3310.,lengthwise));
 float opening=smoothstep(.41,.66,.62*strata+.25*erosion+.13*wear);
 outgoingLight*=mix(vec3(1.),mix(vec3(.69,.76,.86),vec3(1.12,1.085,1.025),opening),woodland);
 outgoingLight*=1.+(.61*(split-.27)-.21*trail+.43*(fleck-.24))*track*(1.-.54*iceCover);
 outgoingLight+=bankMix*reflection*.17*fr;
 outgoingLight*=mix(vec3(1.),vec3(.68,.78,.86),iceCover*(1.-smoothstep(.12,.65,dust)));
 #include <opaque_fragment>`,
        );
  };
  return m;
}
export function filters(renderer, scene, cam, fg, fc, quality) {
  const buffer = new T.WebGLRenderTarget(8, 8, {
    samples: quality > 1 ? 2 : 0,
    type: renderer.extensions.has("EXT_color_buffer_float")
      ? T.HalfFloatType
      : T.UnsignedByteType,
    depthTexture: new T.DepthTexture(8, 8, T.UnsignedIntType),
  });
  // Only the return to the saddle needs both views. A smaller buffer
  // keeps the overlap affordable while the focus is shifting.
  const riding = new T.WebGLRenderTarget(8, 8);
  const uni = {
    saddle: { value: riding.texture },
    back: { value: 0 },
    pic: { value: buffer.texture },
    depthMap: { value: buffer.depthTexture },
    detailLevel: { value: quality },
    nearFar: { value: new T.Vector4(cam.near, cam.far, fc.near, fc.far) },
    time: { value: 0 },
    cold: { value: 0 },
    pour: { value: 0 },
    speed: { value: 0 },
    size: { value: new T.Vector2(1, 1) },
    impact: { value: 0 },
    film: { value: 0 },
    cut: { value: 0 },
  };
  const group = new T.Scene(),
    ortho = new T.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  const m = new T.ShaderMaterial({
    depthTest: false,
    depthWrite: false,
    uniforms: uni,
    vertexShader: `varying vec2 vUv;void main(){vUv=uv;gl_Position=vec4(position.xy,0.,1.);}`,
    fragmentShader: `
 varying vec2 vUv;
 uniform sampler2D pic,saddle,depthMap;
 uniform float detailLevel;
 uniform vec4 nearFar;
 uniform float back;
 uniform float time,pour,speed,cold,impact,film,cut;
 uniform vec2 size;
 float hash(vec2 p){vec3 x=fract(vec3(p.xyx)*vec3(.1673,.1127,.1541));x+=dot(x,x.yzx+19.11);return fract((x.x+x.y)*x.z);}
 vec3 sampleAt(vec2 q){return texture2D(pic,q).rgb;}
 // The weapon camera occupies the nearest half of the depth range. Depth
 // comparisons stay inside one projection, including at the shield rim.
 float metres(float z,bool hand) {
   vec2 range=hand ? nearFar.zw : nearFar.xy;
   return range.x*range.y / (range.y-(hand?z*2.:z)*(range.y-range.x));
 }
 float contactShadow(vec2 uv){
   if(detailLevel<.5)return 1.;
   float z=texture2D(depthMap,uv).r;
   bool hand=z<.5;
   float center=metres(z,hand);
   if(center>42.)return 1.;
   float extent=hand?.065:clamp(.13+.032*center,.14,.59);
   float radius=clamp(size.y*.59*extent/center,2.,24.);
   // Opposing samples cancel the slope of an uninterrupted surface.
   float total=0.;
   int pairs=detailLevel>1.5?6:3;
   vec2 v=vec2(1.,0.);
   for(int i=0;i<6;i++){
     if(i>=pairs)break;
     vec2 delta=v*(radius*(.22+.78*(float(i)+.5)/float(pairs)))/size;
     float x=texture2D(depthMap,uv+delta).r, y=texture2D(depthMap,uv-delta).r;
     float a=center-metres(x,hand), b=center-metres(y,hand);
     float bias=.0025*center+.018*extent;
     float wa=((x<.5)==hand)?1.-smoothstep(.63*extent,extent*1.85,abs(a)):0.;
     float wb=((y<.5)==hand)?1.-smoothstep(.63*extent,extent*1.85,abs(b)):0.;
     float concavity=clamp((a*wa+b*wb-bias)/(extent*.35),0.,1.);
     total+=concavity;
     v=mat2(.362,.932,-.932,.362)*v;
   }
   return 1.-.68*total/float(pairs)*(1.-smoothstep(22.,42.,center));
 }

 void main(){
 vec2 q=vUv-.5;float v=dot(q,q);
 vec2 lens=q*vec2(size.x/size.y,1.);
 float drop=0.;
 if(pour>.05){
 vec2 cells=lens*16.;vec2 p=floor(cells);vec2 f=fract(cells)-.5;
 float seed=hash(p);f+=vec2(hash(p*3.1)-.5,hash(p*1.7)-.5)*.61;
 f.y*=.78;
 float vis=smoothstep(.08,.36,v)*smoothstep(.7,.99,seed)*(.5+.5*sin(seed*23.+time*1.49));
 float d=length(f);
 drop=vis*(1.-smoothstep(.045,.127,d))*pour;
 q+=drop*vec2(f*.26);
 }
 vec2 uv=q+.5;vec2 stepv=1./size;
 // Camera-space shutter, with a sharp area over the path and mount.
 float amount=speed*smoothstep(.06,.42,v)*.017*(.34+.66*smoothstep(.15,.37,vUv.y));
 // Keep the blade and opponent sharp and let only the periphery streak.
 vec2 dir=q*(amount+impact*.027*smoothstep(.042,.36,v));
 dir+=q*cut*.063*smoothstep(.015,.28,v);
 vec3 c=sampleAt(uv)*2.;
 for(int k=1;k<6;k++)c+=sampleAt(uv-dir*float(k)*.19);
 c/=7.;
 float occlusion=contactShadow(uv);
 // Local contrast at leather seams and the edges of blades. Clamp contrast
 // in highlights so silhouettes never acquire a bright outline.
 vec3 neighbours=(sampleAt(uv+vec2(stepv.x,0.))+sampleAt(uv-vec2(stepv.x,0.))+
                  sampleAt(uv+vec2(0.,stepv.y))+sampleAt(uv-vec2(0.,stepv.y)))*.25;
 c+=clamp(sampleAt(uv)-neighbours,-.26*c,.28*c)*.395*(1.-cut);
 c*=occlusion;
 if(back>0.){
    float bridge=4.*back*(1.-back);
    vec2 smear=q*bridge*.092;
    vec2 roadUV=uv+smear*.44;
    vec3 road=texture2D(saddle,roadUV).rgb*2.;
    for(int j=1;j<6;j++)road+=texture2D(saddle,roadUV-smear*float(j)*.17).rgb;
    c=mix(c,road/7.,back);
 }
 vec3 glow=(sampleAt(uv+stepv*vec2(4.,4.))+sampleAt(uv-stepv*vec2(4.,4.))+sampleAt(uv+stepv*vec2(-4.,4.))+sampleAt(uv-stepv*vec2(-4.,4.)))*.25;
 c+=(1.-back)*(.14+.26*impact)*max(glow-.44,vec3(0.));
 c*=1.+impact*(.105-.44*smoothstep(.04,.41,v));
 c+=.11*drop;
 float flare=pow(max(.0,1.-length((vUv-vec2(.37,.78))*vec2(1.46,1.))),4.);
 c+=vec3(.91,.84,.59)*flare*(.086+.068*pour)*(.64+.36*sin(time*.9));
 float b=dot(c,vec3(.26,.61,.13));
 c=mix(vec3(b),c,.82-.052*pour);
 // Retain cloud structure and the warm specular shoulder of polished brass.
 vec3 bright=max(c-.61,vec3(0.));
 c=min(c,vec3(.61))+bright/(1.+bright*1.96);
 c*=mix(vec3(1.045,.99,.90),vec3(.86,1.02,1.09),pour);
 c+=vec3(.002,.009,.016)*(1.-smoothstep(.0,.15,b));
 c*=1.-.30*smoothstep(.06,.54,v);
 c=pow(max(c,vec3(.0)),vec3(.466));
 c=smoothstep(-.08,1.085,c)*.56+c*.44;
 c+=.009*(hash(gl_FragCoord.xy+fract(time*.3))-.5);
 float matte=film*clamp((1.-size.x/size.y/2.27)*.5,.0,.086);
 c*=1.-film*.17*smoothstep(.035,.37,v)-.17*cut;
 c*=smoothstep(matte-stepv.y,matte+stepv.y,min(vUv.y,1.-vUv.y));
 gl_FragColor=vec4(c,1.);
 }`,
  });
  group.add(new T.Mesh(new T.PlaneGeometry(2, 2), m));
  return function (
    t,
    rain,
    motion,
    ice,
    done,
    mode,
    impact = 0,
    film = 0,
    cut = 0,
    back = 0,
    returnView = null,
  ) {
    const samples = mode > 1 ? 2 : 0;
    if (samples !== buffer.samples) {
      buffer.dispose();
      buffer.samples = samples;
    }
    let x = renderer.domElement.width,
      y = renderer.domElement.height;
    if (buffer.width !== x || buffer.height !== y) {
      buffer.setSize(x, y);
      uni.size.value.set(x, y);
    }
    uni.time.value = t;
    uni.detailLevel.value = mode;
    uni.pour.value = rain;
    uni.cold.value = ice;
    uni.speed.value = motion;
    uni.impact.value = impact;
    uni.film.value = film;
    uni.cut.value = cut;
    renderer.setRenderTarget(buffer);
    renderer.autoClear = true;
    renderer.render(scene, cam);
    renderer.autoClear = false;
    if (!done) {
      // Place hands in [0,.5] without erasing the terrain depth needed by
      // the contact pass. Restore the projection before aim and photo queries.
      const m = fc.projectionMatrix.elements,
        a = m[10],
        b = m[14];
      m[10] = 0.5 * a + 0.5;
      m[14] = 0.5 * b;
      renderer.render(fg, fc);
      m[10] = a;
      m[14] = b;
    }
    uni.back.value = back;
    if (returnView) {
      const saddleCam = returnView();
      const f = mode === 2 ? 0.87 : 0.8;
      riding.setSize(Math.round(f * x), Math.round(f * y));
      renderer.setRenderTarget(riding);
      const shadows = renderer.shadowMap.autoUpdate;
      renderer.shadowMap.autoUpdate = false;
      renderer.autoClear = true;
      renderer.render(scene, saddleCam);
      renderer.autoClear = false;
      renderer.clearDepth();
      renderer.shadowMap.autoUpdate = shadows;
      renderer.render(fg, fc);
    }
    renderer.setRenderTarget(null);
    renderer.render(group, ortho);
  };
}
export function rainAndMist(scene) {
  let R = rng(647),
    pos = [],
    length = 1490;
  for (let k = 0; k < length; k++) {
    let x = (R() - 0.5) * 34,
      y = R() * 23,
      z = R() * 33 - 32;
    pos.push(x, y, z, x + 0.054, y - 0.24 - R() * 0.22, z + 0.26 + R() * 0.15);
  }
  let g = new T.BufferGeometry(),
    b = new T.Float32BufferAttribute(pos, 3);
  g.setAttribute("position", b);
  let drops = new T.LineSegments(
    g,
    new T.LineBasicMaterial({
      color: 0xc5ddec,
      transparent: true,
      opacity: 0.23,
      depthWrite: false,
    }),
  );
  drops.frustumCulled = false;
  scene.add(drops);
  const v = [],
    i = [],
    uv = [],
    a = [];
  for (let j = 0; j < 125; j++) {
    let x = R() * 80 - 40,
      y = 0.22 + R() * 3.8,
      z = R() * 120 - 128,
      s = 6 + R() * 16,
      t = 1 + R() * 3,
      k = v.length / 3;
    v.push(x - s, y - t, z, x + s, y - t, z, x + s, y + t, z, x - s, y + t, z);
    i.push(k, k + 1, k + 2, k, k + 2, k + 3);
    uv.push(0, 0, 1, 0, 1, 1, 0, 1);
    a.push(x, x, x, x);
  }
  let geo = new T.BufferGeometry();
  geo.setAttribute("position", new T.Float32BufferAttribute(v, 3));
  geo.setAttribute("uv", new T.Float32BufferAttribute(uv, 2));
  geo.setIndex(i);
  const mat = new T.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    uniforms: { rain: { value: 0 }, age: { value: 0 } },
    vertexShader: `varying vec2 t;varying float dep;uniform float age;void main(){t=uv;vec3 p=position;p.x+=2.*sin(age*.24+p.z);gl_Position=projectionMatrix*modelViewMatrix*vec4(p,1.);dep=-position.z;}`,
    fragmentShader: `varying vec2 t;varying float dep; uniform float rain;
 void main(){float s=dot(t-.5,t-.5);gl_FragColor=vec4(.61,.71,.78,(1.-smoothstep(.0,.243,s))*smoothstep(10.,55.,dep)*(.006+rain*.041));}`,
  });
  let mist = new T.Mesh(geo, mat);
  mist.renderOrder = 4;
  scene.add(mist);
  return (x, y, z, dt, v, t, q) => {
    drops.visible = q > 0.03;
    drops.position.set(x, y, z);
    drops.material.opacity = 0.162 * q;
    mist.position.set(x, y, z);
    mat.uniforms.rain.value = q;
    mat.uniforms.age.value = t;
    if (!drops.visible) return;
    for (let j = 0; j < pos.length; j += 6) {
      let x = b.array[j] + dt * 2.4,
        y = b.array[j + 1] - dt * (14 + (j % 11)),
        z = b.array[j + 2] + dt * v;
      if (y < -0.23) y += 23;
      if (z > 0.3) z -= 32;
      if (x > 17) x -= 34;
      b.array[j] = x;
      b.array[j + 1] = y;
      b.array[j + 2] = z;
      b.array[j + 3] = x + 0.045;
      b.array[j + 4] = y - 0.177 - (j % 17) * 0.009;
      b.array[j + 5] = z + 0.231;
    }
    b.needsUpdate = true;
  };
}
