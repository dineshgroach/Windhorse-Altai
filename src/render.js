import { traceSurface } from "./trail.js";
import { weatherLight } from "./finish.js";
import { response } from "./impact.js";
import { landingCloud } from "./landing.js";
import { followAction, deflection } from "./cinema.js";
import { bloodSpray } from "./wounds.js";
import {
  shotFrame,
  runout,
  aimAngle,
  turnSpring,
  impactFrame,
} from "./duel.js";
import { tracks } from "./tracks.js";
import { rainAndMist, filters } from "./pass.js";
import { storm } from "./wild.js";
import * as T from "three";
import { equip, mount, weapons, V, spear, landingPose } from "./models.js";
import { landscape, decor } from "./world.js";
import {
  L,
  clamp,
  lerp,
  sm,
  path,
  ground,
  fallenMount,
  Y,
  snow,
  wet,
  nearbyStream,
  contactTime,
  bladeContact,
  cutDuration,
  yaw,
  meadow,
  marsh,
  colors,
  rng,
} from "./game.js";
const { abs, max, min, sin, cos, PI } = Math;
const load = new T.TextureLoader(),
  R = rng(120);
export function makeView(canvas, assets, initial = 1, jaw = null) {
  const renderer = new T.WebGLRenderer({
    canvas,
    antialias: false,
    powerPreference: "high-performance",
    alpha: false,
  });
  let camera = new T.PerspectiveCamera(61, 1, 0.052, 410),
    scene = new T.Scene(),
    quality = initial,
    size = 1,
    lite = false;
  const tex = {},
    cache = [];
  for (let name of Object.keys(assets).filter((k) =>
    assets[k].startsWith("data:image"),
  )) {
    let t;
    cache.push(
      new Promise((ok, bad) => {
        t = tex[name] = load.load(assets[name], ok, undefined, bad);
      }),
    );
    t.colorSpace = name.endsWith("_n") ? T.NoColorSpace : T.SRGBColorSpace;
    if (
      ![
        "spruce",
        "winterfir",
        "needles",
        "brush",
        "valley",
        "peak",
        "sky",
        "kalkan",
      ].includes(name)
    ) {
      t.wrapT = t.wrapS = T.RepeatWrapping;
      t.anisotropy = 4;
    }
  }
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = T.PCFSoftShadowMap;
  scene.fog = new T.FogExp2(0xc4d6dd, 0.0072);
  scene.add(camera);
  const light = new T.DirectionalLight(0xffe3be, 2.68),
    hemi = new T.HemisphereLight(0xd6ebff, 0xc9ac83, 1.68);
  light.castShadow = true;
  light.shadow.mapSize.set(2048, 2048);
  Object.assign(light.shadow.camera, {
    left: -25,
    right: 25,
    top: 31,
    bottom: -31,
    near: 0.5,
    far: 110,
  });
  light.shadow.camera.updateProjectionMatrix();
  light.shadow.normalBias = 0.022;
  light.shadow.bias = -0.00026;
  scene.add(light, light.target, hemi);
  const land = landscape(scene, tex),
    world = decor(scene, tex),
    weather = rainAndMist(scene);
  equip(tex);
  const jet = bloodSpray(scene);
  const dust = landingCloud(scene, tex.meadowMap);
  const dart = spear(scene, 0xbd2914, true),
    axis = V(0, 1, 0),
    direction = V();
  const playerOutside = mount(scene, 0, true);
  const saddleCamera = new T.PerspectiveCamera();
  playerOutside.root.visible = false;
  const slots = colors.map((c, i) => {
    let a = mount(scene, i);
    let ao = new T.Mesh(
      new T.PlaneGeometry(1.9, 3.1),
      new T.ShaderMaterial({
        transparent: true,
        depthWrite: false,
        uniforms: { dark: { value: 1 } },
        vertexShader: `varying vec2 q;void main(){q=uv-.5;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
        fragmentShader: `varying vec2 q;uniform float dark;void main(){gl_FragColor=vec4(.004,.006,.009,.77*dark*(1.-smoothstep(.0,.25,dot(q,q))));}`,
      }),
    );
    ao.rotation.x = -Math.PI / 2;
    const contact = ao.clone();
    contact.material = ao.material.clone();
    contact.scale.set(1.11, 0.39, 1);
    contact.visible = false;
    scene.add(ao, contact);
    return { ...a, ao, contact };
  });
  playerOutside.ao = slots[0].ao;
  playerOutside.contact = slots[0].contact;
  const fg = new T.Scene(),
    fc = new T.PerspectiveCamera(61, 1, 0.018, 7);
  fg.add(fc);
  const sunlight = new T.DirectionalLight(0xffead9, 2.33);
  sunlight.position.set(-5, 6, 1);
  sunlight.target.position.set(0, -0.03, -0.73);
  fg.add(sunlight.target);
  Object.assign(sunlight.shadow.camera, {
    left: -1.05,
    right: 1.05,
    top: 1,
    bottom: -1,
    near: 0.4,
    far: 13,
  });
  sunlight.shadow.camera.updateProjectionMatrix();
  sunlight.shadow.mapSize.set(512, 512);
  sunlight.shadow.normalBias = 0.002;
  sunlight.shadow.bias = -0.00023;
  const bounceLight = new T.HemisphereLight(0xfff7ed, 0xb4987b, 1.64);
  const rim = new T.DirectionalLight(0xffe0aa, 1.56);
  const toSaddle = new T.Quaternion();
  rim.position.set(2, 4.1, 3.6);
  fg.add(sunlight, bounceLight, rim);
  const fill = new T.DirectionalLight(0xffe2c0, 1.18);
  fill.position.set(2, 5, 4);
  scene.add(fill);
  let hands = weapons(fc),
    post = filters(renderer, scene, camera, fg, fc, initial);
  function resize(scale = size) {
    size = scale;
    let w = canvas.clientWidth || innerWidth,
      h = canvas.clientHeight || innerHeight;
    camera.clearViewOffset();
    camera.aspect = fc.aspect = w / h;
    camera.fov = fc.fov = clamp(61 + max(0, 1.48 - w / h) * 22, 61, 85);
    camera.updateProjectionMatrix();
    fc.updateProjectionMatrix();
    renderer.setPixelRatio(min(devicePixelRatio, 1.6, 2060 / w) * size);
    renderer.setSize(w, h, false);
  }
  resize();
  addEventListener("resize", () => resize());
  let flakes = new Float32Array(1250 * 3);
  for (let j = 0; j < flakes.length; j += 3) {
    flakes[j] = R() * 44 - 22;
    flakes[j + 1] = R() * 18;
    flakes[j + 2] = R() * 47 - 45;
  }
  let flakeGeo = new T.BufferGeometry();
  flakeGeo.setAttribute("position", new T.BufferAttribute(flakes, 3));
  let frost = new T.Points(
    flakeGeo,
    new T.PointsMaterial({
      size: 0.063,
      color: 0xffffff,
      transparent: true,
      opacity: 0.84,
      depthWrite: false,
    }),
  );
  frost.material.onBeforeCompile = (shader) => {
    shader.fragmentShader = shader.fragmentShader.replace(
      "#include <color_fragment>",
      `
      #include <color_fragment>
      float d=distance(gl_PointCoord,vec2(.5));
      diffuseColor.a*=1.-smoothstep(.08,.49,d);
    `,
    );
    shader.vertexShader = shader.vertexShader.replace(
      "#include <logdepthbuf_vertex>",
      `
      gl_PointSize=clamp(gl_PointSize,1.2,7.);
      #include <logdepthbuf_vertex>
    `,
    );
  };
  frost.frustumCulled = false;
  scene.add(frost);
  const bits = new T.InstancedMesh(
    new T.IcosahedronGeometry(1, 0),
    new T.MeshBasicMaterial({
      transparent: true,
      opacity: 0.59,
      depthWrite: false,
    }),
    340,
  );
  bits.frustumCulled = false;
  scene.add(bits);
  const trail = tracks(scene, tex.meadowMap);
  let lastRace;
  let parts = [],
    temp = new T.Object3D();
  function spray(
    x,
    y,
    z,
    count,
    water,
    ice,
    metal = false,
    side = 0,
    current = 0,
  ) {
    for (let j = 0; j < count; j++)
      parts.push({
        x: x + (R() - 0.5) * (metal ? 0.075 : side ? 0.115 : 0.61),
        y: y + 0.06,
        surface: y,
        z,
        vx:
          (R() - 0.5) * (metal ? 5 : 2) +
          side * (water ? 1.38 : 0.47) * R() +
          current * 0.39,
        vy:
          (water ? 0.58 : 0) +
          R() * (water ? 3.4 : metal ? 4 : ice ? 2.26 : 1.68),
        vz:
          R() * (metal ? 4 : water ? 4.16 : ice ? 3.14 : 2) + (side ? 0.45 : 0),
        t: 0,
        life: metal ? 0.085 + 0.122 * R() : 0.32 + 0.36 * R(),
        col: new T.Color(
          metal ? 0xffc243 : ice ? 0xf5fcff : water ? 0xc7f7ff : 0x6c5b4a,
        ).multiplyScalar(0.66 + 0.38 * R()),
        size: metal
          ? 0.0039
          : water
            ? 0.005 + 0.021 * R() ** 2
            : 0.012 + R() * 0.017,
        water,
        metal,
      });
  }
  function fx(ev) {
    for (const event of ev) {
      const { type, r } = event;
      if (type === "hoof") {
        const { x, s, side } = event,
          w = nearbyStream(s);
        trail.strike(event, w);
        const ice = snow(s) > 0.5;
        const count = w
          ? w.small
            ? 12
            : 18
          : ice
            ? 5
            : storm(s) > 0.5
              ? 2
              : 3;
        spray(
          x,
          w ? w.level : traceSurface(x - path(s), s),
          -s,
          lite ? Math.ceil(count * 0.5) : count,
          !!w,
          ice,
          false,
          side,
          w?.speed,
        );
      } else if (type === "deflect") {
        const { x, y, z } = event.point;
        spray(x, y, z, 18, false, false, true);
      } else if (["block", "hit"].includes(type)) {
        const target = r;
        if (!target.i) continue;
        if (type === "hit") {
          const d = target.impactSide;
          const hit = event.contact?.point;
          if (["horse", "kick"].includes(event.contact?.surface)) continue;
          jet.splash(
            hit?.x ?? path(target.s) + target.x * 0.73 + d * 0.236,
            hit?.y ?? ground(target.s) + target.h + 1.927,
            hit?.z ?? -target.s - 0.208,
            d,
            event.speed,
            yaw(target.s),
            event.serious,
            event.thrown,
          );
          continue;
        }
        const rim = event.contact?.point;
        spray(
          rim?.x ?? path(target.s) + target.x * 0.73 + 0.21 * target.impactSide,
          rim?.y ?? ground(target.s) + target.h + 2.04,
          rim?.z ?? -target.s - 0.21,
          13,
          false,
          false,
          true,
        );
      } else if (type === "groundHit" || type === "horseGround") {
        const f = r.fall,
          mount = type === "horseGround",
          joint = !mount && f.ragdoll?.sample(f.land)[f.ragdoll.landingBone],
          body = mount
            ? fallenMount(f)
            : joint
              ? { x: joint.x, s: -joint.z }
              : landingPose(f),
          s = body.s;
        const water = nearbyStream(s);
        spray(
          body.x,
          water ? water.level : Y(body.x - path(s), s),
          -s,
          mount
            ? 57
            : Math.round(21 + 18 * sm(1, 7, f.ragdoll?.impactSpeed ?? 5)),
          !!water,
          snow(s) > 0.55,
          false,
          mount ? -f.side : f.side,
          water?.speed,
        );
      } else if (type === "bump" || type === "line")
        spray(
          path(r.s) + r.x * 0.73,
          ground(r.s),
          -r.s - 1,
          33,
          false,
          type === "line",
        );
    }
  }
  function project(r, h = 3.12) {
    let a = V(path(r.s) + r.x * 0.73, ground(r.s) + r.h + h, -r.s).project(
      camera,
    );
    return [50 + a.x * 50, 50 - a.y * 50, a.z < 1 && a.z > 0];
  }
  const turn = turnSpring(),
    hiltPoint = V();
  let shake = 0,
    jolt = 0,
    lean = 0;
  function paint(
    race,
    t,
    dt,
    look,
    lowMotion,
    finishT = 0,
    showcase = null,
    realDt = dt,
  ) {
    let p = showcase ? race.riders[showcase.index] : runout(race.me, finishT),
      s = p.s,
      sx = path(s) + p.x * 0.73,
      y = ground(s),
      v = p.v,
      g = sm(0, 9, v),
      icy = snow(s);
    const frame = showcase ? null : shotFrame(race, lowMotion);
    world(s, t, lite, frame?.external ? frame.c.side : 0);
    land(s, t, race.riders, quality);
    let rain = storm(s),
      fen = marsh(s);
    weatherLight.value.set(rain, icy);
    scene.fog.color
      .set(0xb1c4cb)
      .lerp(new T.Color(0x93abc2), meadow(s))
      .lerp(new T.Color(0xd5dfed), icy)
      .lerp(new T.Color(0xb1bac1), rain);
    light.color
      .set(0xffe5c1)
      .lerp(new T.Color(0xe6eef4), rain)
      .lerp(new T.Color(0xffe5d1), icy);
    hemi.color.set(0xdde8f6).lerp(new T.Color(0xb6cbd8), rain);
    hemi.groundColor
      .set(0x9a856a)
      .lerp(new T.Color(0x79685b), rain)
      .lerp(new T.Color(0xa0b7d6), icy);
    light.intensity =
      3.12 - 1.53 * rain - 0.76 * icy + 0.24 * sin(s * 0.048) * rain;
    hemi.intensity = 1.76 + 0.77 * rain + 0.091 * icy;
    weather(sx, y, -s, dt, v, t, rain * (1 - 0.53 * fen));

    // Preserve a veil of rain without whitening the next bend. In clear
    // weather retain mid-distance contrast and let silhouettes recede.
    const weatherAhead = rain * 0.78 + 0.22 * storm(s + 94);
    scene.fog.density =
      0.00435 -
      0.00093 * meadow(s) +
      0.0003 * icy -
      0.00112 * sm(3120, 3308, s) +
      (0.00235 - 0.00166 * fen) * weatherAhead +
      0.00031 * rain * sin(s * 0.029) +
      (lite ? 0.00035 : 0);
    light.position.set(sx - 31, y + 31, -s - 39);
    light.target.position.set(sx, y, -s - 13);
    fill.position.set(2, 5, 4);
    fill.intensity = 0.69 + rain * 0.18;
    sunlight.intensity = 2.05 - 1.15 * rain - 0.24 * icy;
    sunlight.color.copy(light.color);
    // Rotate the outdoor light into the first-person camera frame below.
    sunlight.position.set(-5, 5.7, -4.2);
    rim.color.copy(light.color);
    rim.intensity = 0.67 - 0.32 * rain;
    bounceLight.color.copy(hemi.color);
    bounceLight.groundColor.copy(hemi.groundColor);
    bounceLight.intensity = 1.84 + 0.55 * rain + 0.19 * icy;
    let m = lowMotion ? 0.25 : 1,
      slope = Math.atan((ground(s + 3) - ground(s - 1)) * 0.25);
    const beat = showcase ? 0 : impactFrame(race, lowMotion);
    const action = frame?.external
      ? followAction(frame, race, camera.aspect)
      : null;
    const followFall = frame?.strength || 0;
    const aiming = !showcase && !!race.focus;
    lean = turn(
      showcase || p.fall ? 0 : aimAngle(race, look, lowMotion),
      frame?.c.down && !frame.c.launch && frame.age < 0.085 ? 0 : realDt,
      aiming,
      lowMotion,
      lastRace !== race,
    );
    if (!showcase) {
      const fov = action?.fov ?? fc.fov - 3.8 * beat - 2 * followFall;
      if (camera.fov !== fov) {
        camera.fov = fov;
        camera.updateProjectionMatrix();
      }
    }
    let roll =
      m *
      (-p.side * 0.009 -
        (yaw(s + 12) - yaw(s)) * 0.105 +
        g * 0.0074 * sin(p.walk * 0.5) +
        jolt * 0.03 * sin(t * 32));
    const follow =
      sm(cutDuration, cutDuration - contactTime, p.slash) *
      sm(0, cutDuration - contactTime, p.slash);
    let az =
      yaw(s + 4.6) -
      lean -
      p.side * 0.009 -
      (aiming ? p.sign * follow * 0.044 * m * (1 - 0.72 * p.reachForward) : 0);
    roll +=
      m *
      ((aiming ? follow * p.sign * 0.025 : 0) +
        p.impactSide * sm(0, 0.33, p.parry) * 0.027);
    roll += beat * 0.033 * race.impactSide;
    let pitch =
      -0.091 +
      slope * 0.79 * cos(lean) -
      0.156 * abs(sin(lean)) -
      0.021 * beat +
      g * m * 0.008 * sin(p.walk - 0.36) -
      sm(0, 1.1, finishT) * 0.035;
    const shock = response(p);
    if (shock && !p.fall && !lowMotion) {
      roll += shock.roll * 0.163;
      pitch += shock.pitch * 0.097 + 0.029 * shock.guard;
      az += shock.twist * 0.123;
    }
    camera.position.set(
      sx + g * 0.019 * m * cos(p.walk * 0.5),
      y +
        2.507 +
        p.h +
        g * m * 0.037 * sin(p.walk - 0.83) +
        0.008 * sin(t * 2) +
        shake * sin(t * 54),
      -s + 0.169,
    );
    if (p.fall) {
      const f = p.fall,
        age = f.age,
        k = sm(0, 0.68, age);
      const body = landingPose(f);
      camera.position.x = lerp(camera.position.x, body.x, sm(0.01, 0.21, age));
      camera.position.z = lerp(
        camera.position.z,
        0.169 - body.s,
        sm(0.01, 0.21, age),
      );
      camera.position.y = lerp(
        camera.position.y,
        body.y + 1.037 - 0.932 * sm(0.03, body.land + 0.095, age),
        sm(0, 0.16, age),
      );
      roll = lerp(
        roll,
        -f.side * (lowMotion ? 0.085 : 0.79),
        sm(0.04, 0.69, age),
      );
      pitch = lerp(pitch, -0.018, k) - 0.25 * m * sin(PI * k);
      if (f.ragdoll && !lowMotion) {
        const [hip, , helmet] = f.ragdoll.sample(age);
        const weight = sm(0.025, 0.238, age);
        const eye = helmet.clone();
        const lateral =
          (helmet.x - hip.x) * cos(f.heading) -
          (helmet.z - hip.z) * sin(f.heading);
        // Follow the head, filtering the full rotation for the player.
        eye.y = max(eye.y + 0.128, Y(eye.x - path(-eye.z), -eye.z) + 0.29);
        camera.position.lerp(eye, 0.68 * weight);
        roll = lerp(roll, clamp(-1.34 * lateral, -0.94, 0.94), 0.56 * weight);
        const since = age - f.land;
        if (since > 0)
          pitch -=
            0.007 *
            min(8, f.ragdoll.impactSpeed) *
            sin(34 * since) *
            Math.exp(-13 * since);
      }
    }
    camera.rotation.set(pitch, az, roll, "YXZ");
    toSaddle.copy(camera.quaternion).invert();
    sunlight.position.applyQuaternion(toSaddle);
    bounceLight.position.set(0, 1, 0).applyQuaternion(toSaddle);
    rim.position.set(2, 4.1, 3.6).applyQuaternion(toSaddle);
    const returning = !!action && frame.back > 0;
    if (returning) {
      saddleCamera.copy(camera, false);
      saddleCamera.fov = fc.fov - 3.8 * beat - 2 * followFall;
      saddleCamera.updateProjectionMatrix();
    }
    if (action) {
      camera.position.copy(action.eye);
      camera.lookAt(action.focus);
      camera.rotateZ(action.bank);
      light.position.set(
        action.focus.x - 25,
        action.focus.y + 28,
        action.focus.z - 19,
      );
      light.target.position.copy(action.focus);
      fill.position.copy(action.eye).y += 1.4;
      fill.intensity = 0.98;
    }
    playerOutside.root.visible = false;
    slots[0].root.visible = false;
    if (showcase) {
      const { angle, elevation, zoom } = showcase;
      const narrow = fc.aspect < 1.2;
      const radius =
        6.35 * Math.max(1, 1.12 / fc.aspect) * Math.pow(0.465, zoom);
      const a = angle - yaw(s);
      const centerY = y + 1.493 + 0.431 * zoom,
        centerZ = -s - 0.092 - 0.497 * zoom;
      camera.fov = 37;
      const dist = radius * cos(elevation);
      camera.position.set(
        sx + dist * sin(a),
        centerY + radius * sin(elevation),
        centerZ - dist * cos(a),
      );
      camera.lookAt(sx, centerY, centerZ);
      camera.setViewOffset(
        1000 * fc.aspect,
        1000,
        (narrow ? 0 : -0.1) * 1000 * fc.aspect,
        narrow ? -38 : 0,
        1000 * fc.aspect,
        1000,
      );
      light.position.set(sx + 19, y + 27, -s - 27);
      light.target.position.set(sx, y + 1.12, -s);
      fill.position.set(
        sx + dist * sin(a) * 1.8,
        y + 3.4,
        -s - dist * cos(a) * 1.8,
      );
      fill.intensity = 1.08;
      hemi.intensity = 1.65;
      scene.fog.density = 0.009;
    }
    shake *= Math.exp(-dt * 9);
    jolt *= Math.exp(-dt * 6);
    const threat = race.incoming();
    const closing = p.guard && threat?.committed && race.canContact(threat, p);
    const strikeTime = p.parry
      ? 0.33 - p.parry
      : closing
        ? cutDuration - threat.slash - contactTime
        : -1;
    const aggressor = p.parry ? p.blockedRider : threat;
    const intercept =
      aggressor &&
      strikeTime > -0.144 &&
      strikeTime < 0.223 &&
      aggressor.s - p.s < 1.05 &&
      (aiming || Math.abs(look) < 0.5) &&
      aggressor.i > 0;
    if (lastRace !== race)
      for (const a of slots)
        a.root.visible = a.ao.visible = a.contact.visible = false;
    for (const rider of race.riders) {
      const r = rider === race.me && !showcase ? p : rider;
      let a = action && !r.i ? playerOutside : slots[r.i],
        d = r.s - s,
        x = path(r.s) + r.x * 0.73,
        h = ground(r.s);
      let coast =
        r.finish && r.i
          ? (1 - (1 - clamp((race.time + finishT - r.finish) / 1.8)) ** 2) * 8
          : 0;
      a.root.visible = showcase
        ? r === p
        : d > (r.fall ? -10 : -5) &&
          d < (lite ? 76 : 125) &&
          (!r.fall || (r.i ? d > -3 || r.fall.age < 2.4 : r.fall.age < 0.42));
      const hero =
        action &&
        (frame.c.kick ||
          (frame.c.cast &&
            (!frame.c.launch || race.time - frame.c.released < 0.14)));
      const featured =
        action &&
        (r.i === frame.c.down || r.i === frame.c.target || (hero && !r.i));
      if (featured) a.root.visible = true;
      // The player's horse can overtake the fallen pair during the close-up.
      if (
        action &&
        !featured &&
        !r.i &&
        race.riders[frame.c.down]?.fall?.mountHit
      )
        a.root.visible = false;
      if (action && !featured && r.i !== frame.c.rebound?.target) {
        // In a tight pack keep another horse from clipping the lens.
        const axis = action.focus.clone().sub(action.eye);
        const v = V(x, h + r.h + 1.44, -r.s).sub(action.eye);
        const along = clamp(v.dot(axis) / axis.lengthSq());
        // Check the head as well as the saddle so a rider crossing the
        // sight line cannot mask the contact or the landing.
        const inShot =
          v.addScaledVector(axis, -along).lengthSq() < 1.06 && along < 0.95;
        const neck = V(
          x - 0.92 * sin(yaw(r.s)),
          h + r.h + 1.77,
          -r.s - 0.92 * cos(yaw(r.s)),
        ).sub(action.eye);
        const depth = clamp(neck.dot(axis) / axis.lengthSq());
        if (
          inShot ||
          (depth < 0.91 && neck.addScaledVector(axis, -depth).lengthSq() < 0.66)
        )
          a.root.visible = false;
      }
      const fallen =
        a.root.visible && r.fall?.mountHit ? fallenMount(r.fall) : null;
      const zHorse = fallen?.s ?? r.s;
      const floor = fallen ? Y(fallen.x - path(zHorse), zHorse) : h;
      a.ao.visible = a.root.visible && !wet(zHorse);
      a.ao.position.set(fallen?.x ?? x, floor + 0.058, -zHorse - coast);
      const spread = fallen ? sm(0.13, 1.34, Math.abs(fallen.bank)) : 0;
      a.ao.scale.set(1 + spread * 0.56, 1 + spread * 0.19, 1);
      a.ao.rotation.set(
        -PI / 2 + Math.atan((ground(zHorse + 1) - ground(zHorse - 1)) * 0.5),
        fallen?.heading ?? yaw(r.s),
        0,
        "YXZ",
      );
      a.ao.material.uniforms.dark.value = fallen
        ? 1 - 0.45 * Math.max(0, fallen.y - floor - 1.17)
        : 1 - r.h * 0.45;
      a.contact.visible = !!(r.i && r.fall && a.root.visible);
      if (a.contact.visible) {
        const body = landingPose(r.fall),
          z = body.s,
          offset = body.x - path(z);
        const surface = Y(offset, z),
          strength = sm(0.85, 0.215, body.y - surface);
        a.contact.visible = strength > 0 && !wet(z);
        a.contact.position.set(body.x, surface + 0.049, -z);
        a.contact.rotation.set(
          -PI / 2 + Math.atan(ground(z + 0.5) - ground(z - 0.5)),
          0,
          0.73 * r.fall.side + r.fall.heading,
          "YXZ",
        );
        a.contact.material.uniforms.dark.value = strength;
      }
      if (a.root.visible) {
        a.root.position.set(x, h + r.h, -r.s - coast);
        a.root.rotation.set(
          Math.atan((ground(r.s + 1) - ground(r.s - 1)) * 0.5),
          yaw(r.s) - r.side * 0.021,
          0,
          "YXZ",
        );
        // Turn the opponent's head toward the exchange, independently of
        // the direction the horse is travelling.
        const watch =
          !showcase &&
          r.i &&
          (r === race.focus || r === threat || r === p.blockedRider)
            ? Math.sign(p.x - r.x) * sm(4.2, 1.4, abs(r.s - p.s))
            : 0;
        a.tick(
          r,
          t,
          dt,
          !action && intercept && r === aggressor,
          watch,
          jaw?.(r.i),
        );
      }
    }
    if (returning) {
      const first = slots[0];
      first.root.position.set(sx, y + p.h, -s);
      first.root.rotation.set(
        Math.atan((ground(s + 1) - ground(s - 1)) * 0.5),
        yaw(s) - p.side * 0.021,
        0,
        "YXZ",
      );
      first.tick(p, t, dt);
    }
    jet.update(dt, lastRace && lastRace !== race);
    const proj = race.projectile;
    dart.visible = !!proj && !showcase && !race.done;
    if (action && frame.c.point && (frame.c.down || frame.c.rebound)) {
      const bounce = deflection(
        frame.c,
        frame.c.rebound
          ? {
              ...frame.c.rebound,
              age: Math.max(0, race.time - frame.c.rebound.at),
            }
          : race.riders[frame.c.down].fall,
      );
      dart.visible = true;
      dart.scale.setScalar(0.84);
      dart.position.copy(bounce.center);
      dart.quaternion.setFromUnitVectors(axis, bounce.direction);
    } else if (dart.visible) {
      direction.set(proj.vx, proj.vy, proj.vz).normalize();
      const follow = 1 - sm(0, 0.052, proj.age);
      dart.scale.setScalar(0.84);
      dart.position
        .set(proj.x, proj.y, proj.z)
        .addScaledVector(direction, -1.66 * 0.84 + 1.85 * follow);
      // At release the shaft clears the right hand before aligning with
      // its world-space trajectory. Keep the tip on the sight line.
      const right = V(1, 0, 0).applyQuaternion(camera.quaternion);
      if (action && follow && playerOutside.root.visible) {
        // Anchor the first visible flight frame at the throwing wrist.
        // Only the rendered wood blends. Collision stays on the aimed ray.
        const hand = playerOutside.throwingHand(V());
        dart.position.lerp(hand, follow);
      } else {
        dart.position.addScaledVector(right, 0.139 * follow);
        direction.addScaledVector(right, -0.105 * follow).normalize();
      }
      dart.quaternion.setFromUnitVectors(axis, direction);
    }
    if (dart.visible) dart.userData.wave(t * 10.5, proj?.rest ? 0 : 1, 0);
    if (showcase && showcase.zoom > 1.201) {
      const slot = slots[p.i],
        u = sm(1.2, 2, showcase.zoom);
      const point = slot
        .portraitPoint(V(), false)
        .lerp(slot.portraitPoint(V(), true), showcase.horse || 0);
      const radius =
        (1.05 + 0.43 * (showcase.horse || 0)) * Math.max(1, 1.08 / fc.aspect);
      const a = showcase.angle - yaw(s),
        el = showcase.elevation;
      const destination = V(
        radius * sin(a) * cos(el),
        radius * sin(el),
        -radius * cos(a),
      ).add(point);
      const target = V(
        sx,
        y + 1.493 + 0.431 * showcase.zoom,
        -s - 0.092 - 0.497 * showcase.zoom,
      ).lerp(point, u);
      camera.position.lerp(destination, u);
      camera.lookAt(target);
    }
    if (icy > 0) {
      frost.visible = true;
      frost.position.set(sx, y, -s);
      frost.material.opacity = icy * 0.915;
      for (let j = 0; j < flakes.length; j += 3) {
        flakes[j] += dt * 1.33;
        flakes[j + 1] -= dt * (1.96 + sin(j));
        flakes[j + 2] += dt * v;
        if (flakes[j + 2] > 0.9) flakes[j + 2] -= 45;
        if (flakes[j] > 22) flakes[j] -= 44;
        if (flakes[j + 1] < 0) flakes[j + 1] += 18;
      }
      flakeGeo.attributes.position.needsUpdate = true;
    } else frost.visible = false;
    dust(race, lite);
    const reset = lastRace && lastRace !== race;
    if (reset) parts.length = 0;
    lastRace = race;
    trail.update(dt, s, reset);
    parts = parts.filter((a) => a.t < a.life).slice(-340);
    parts.forEach((a, i) => {
      a.t += dt;
      a.vy -= dt * (a.water || a.metal ? 9.81 : 7.2);
      a.y += a.vy * dt;
      a.z += a.vz * dt;
      a.x += a.vx * dt;
      if (a.y < a.surface && a.water) a.t = a.life;
      let b = a.size * max(0, 1 - a.t / a.life);
      temp.position.set(a.x, a.y, a.z);
      temp.scale.set(
        b,
        a.metal ? b * 6 : a.water ? b * (1 + abs(a.vy)) : 1.4 * b,
        a.water ? b * 1.33 : b,
      );
      temp.rotation.x = a.water ? Math.atan2(a.vz, Math.abs(a.vy) + 0.1) : 0;
      temp.rotation.z = a.metal || a.water ? -Math.atan2(a.vx, a.vy) : a.vx;
      temp.updateMatrix();
      bits.setMatrixAt(i, temp.matrix);
      bits.setColorAt(i, a.col);
    });
    bits.count = parts.length;
    bits.instanceMatrix.needsUpdate = true;
    if (bits.instanceColor) bits.instanceColor.needsUpdate = true;
    if (showcase) {
      post(t, rain, 0, icy, true, quality);
      return;
    }
    if (intercept && !action) {
      camera.worldToLocal(slots[aggressor.i].bladeRoot(hiltPoint));
      const f =
        camera.projectionMatrix.elements[5] / fc.projectionMatrix.elements[5];
      hiltPoint.x *= f;
      hiltPoint.y *= f;
    }
    const target = bladeContact(p);
    if (target) {
      camera.worldToLocal(target);
      const aspect =
        camera.projectionMatrix.elements[5] / fc.projectionMatrix.elements[5];
      target.x *= aspect;
      target.y *= aspect;
    }
    hands(
      p,
      t,
      sm(0, 0.71, finishT),
      dt,
      m,
      p.guard && race.focus ? Math.sign(race.focus.x - p.x) : 0,
      intercept && !action ? strikeTime : null,
      hiltPoint,
      followFall,
      target,
      aggressor?.bladeBlood ?? 0,
    );
    post(
      t,
      rain,
      sm(7, 20, v) * m * (action ? 0.57 : 1),
      icy,
      race.done || !!action,
      quality,
      beat,
      followFall,
      frame?.shutter || 0,
      returning ? frame.back : 0,
      returning
        ? () => {
            // The shoulder shot and first-person view share one simulation tick.
            playerOutside.root.visible = false;
            slots[0].root.visible = true;
            if (!proj) dart.visible = false;
            fill.position.set(2, 5, 4);
            fill.intensity = 0.69 + rain * 0.18;
            return saddleCamera;
          }
        : null,
    );
  }
  return {
    ready: Promise.all(cache),
    paint,
    resize,
    fx,
    project,
    aimRay(x, y) {
      camera.updateMatrixWorld();
      return V(x, y, 0.5).unproject(camera).sub(camera.position).normalize();
    },
    shake: () => {
      shake = 0.062;
      jolt = 1;
    },
    quality(mode) {
      quality = mode;
      lite = mode === 0;
      resize(mode === 0 ? 0.63 : mode === 1 ? 0.9 : 1);
      renderer.shadowMap.autoUpdate = true;
      light.castShadow = mode > 0;
      sunlight.castShadow = mode === 2;
    },
  };
}
