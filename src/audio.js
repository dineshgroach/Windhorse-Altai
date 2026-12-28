import { voiceDirector } from "./voices.js";
import {
  clamp,
  sm,
  nearbyStream,
  wet,
  snow,
  storm,
  L,
  landingPose,
  fallenMount,
} from "./game.js";
// Start the same performance afresh on entering each crowd. The racing
// music fades back in as the start recedes, without pitch-shifting the song.
export function crowdAt(s, finish = false) {
  const zone = finish || s > L - 71 ? "summit" : s < 90 ? "camp" : null;
  const amount = finish
    ? 1
    : zone === "summit"
      ? sm(L - 71, L - 31, s)
      : zone === "camp"
        ? 1 - sm(24, 90, s)
        : 0;
  return {
    zone,
    cheers: (finish ? 0.32 : 0.405) * amount,
    singing: (finish ? 1.26 : 1.55) * amount,
    ride: 1 - 0.98 * amount,
  };
}
// Only the decoded copy is tapered. The bundled user file stays intact.
function edgeFade(buffer) {
  const n = Math.min(
    Math.floor(0.09 * buffer.sampleRate),
    Math.floor(buffer.length / 4),
  );
  for (let c = 0; c < buffer.numberOfChannels; c++) {
    const channel = buffer.getChannelData(c);
    for (let i = 0; i < n; i++) {
      const gain = sm(0, n, i);
      channel[i] *= gain;
      channel[channel.length - 1 - i] *= gain;
    }
  }
  return buffer;
}
export function soundbank(assets, prefs) {
  let C,
    out,
    buf = {},
    loops = {},
    noise,
    ready;
  let crowdZone = null;
  const director = voiceDirector();
  let speaking;
  function stopVoice() {
    if (!speaking) return;
    const now = C.currentTime;
    const { node, gain } = speaking;
    gain.gain.cancelScheduledValues(now);
    gain.gain.setTargetAtTime(0, now, 0.014);
    node.stop(now + 0.07);
    speaking = null;
  }
  function react(events, race, defeat = false) {
    if (!C || !buf.voices || prefs.mute || !events.length) return;
    const now = C.currentTime;
    const line = director.choose(events, race, now, defeat);
    if (!line) return;
    stopVoice();
    const gain = C.createGain(),
      node = C.createBufferSource(),
      position = C.createStereoPanner();
    node.buffer = buf.voices;
    gain.gain.value = (line.volume * (prefs.voices ?? 78)) / 100;
    position.pan.value = line.pan;
    node.connect(gain).connect(position).connect(out);
    const at = now + (line.final ? 0.25 : line.kind === "hit" ? 0.66 : 0.032);
    node.start(at, line.offset, line.duration);
    // Read a short envelope from the actual take, independent of the
    // simulation rate. During a slow-motion shot the voice runs in real time.
    const pcm = buf.voices.getChannelData(0),
      sr = buf.voices.sampleRate;
    const motion = new Float32Array(Math.ceil(line.duration * 50) + 1);
    for (let k = 0; k < motion.length - 1; k++) {
      const from = Math.round((line.offset + k / 50) * sr);
      const end = Math.min(from + Math.floor(sr * 0.042), pcm.length);
      let power = 0;
      for (let j = from; j < end; j += 4) power += pcm[j] * pcm[j];
      const amplitude = Math.sqrt((4 * power) / Math.max(1, end - from));
      motion[k] =
        0.46 * (motion[k - 1] || 0) + 0.54 * sm(0.009, 0.18, amplitude);
    }
    speaking = {
      node,
      gain,
      volume: line.volume,
      rider: line.rider,
      at,
      motion,
    };
    node.onended = () => {
      if (speaking?.node === node) speaking = null;
    };
  }
  async function crowdFile(file) {
    if (!file) {
      delete buf.custom;
      return;
    }
    await start();
    if (!C) throw Error("Audio is unavailable");
    const audio = await C.decodeAudioData(await file.arrayBuffer());
    if (!audio.duration) throw Error("No audio");
    buf.custom = edgeFade(audio);
  }
  function tune() {
    if (!C) return;
    if (speaking)
      speaking.gain.gain.setTargetAtTime(
        (speaking.volume * (prefs.voices ?? 78)) / 100,
        C.currentTime,
        0.025,
      );
    out.gain.setTargetAtTime(
      prefs.mute ? 0 : prefs.master / 100,
      C.currentTime,
      0.055,
    );
  }
  async function start(context = null) {
    if (C) {
      C.resume();
      tune();
      return ready;
    }
    try {
      C = context ?? new AudioContext();
      if (!context) C.resume();
      out = C.createGain();
      out.connect(C.destination);
      tune();
      noise = C.createBuffer(1, C.sampleRate, C.sampleRate);
      let a = noise.getChannelData(0);
      for (let i = 0; i < a.length; i++) a[i] = Math.random() * 2 - 1;
      ready = Promise.all(
        [
          "hooves",
          "cheer",
          "festival",
          "voices",
          "metal",
          "pain",
          "neigh",
          "river",
          "brook",
          "rapids",
          "wind",
          "ride",
          "rain",
        ].map(async (key) => {
          let u = atob(assets[key].split(",")[1]),
            b = new Uint8Array(u.length);
          for (let i = 0; i < u.length; i++) b[i] = u.charCodeAt(i);
          const decoded = await C.decodeAudioData(b.buffer);
          buf[key] = key === "festival" ? edgeFade(decoded) : decoded;
        }),
      );
      await ready;
    } catch (e) {
      console.warn(e);
    }
  }
  function play(key, volume = 1, pitch = 1, loop = false, pan = 0, offset = 0) {
    if (!C || !buf[key]) return;
    let node = C.createBufferSource(),
      gain = C.createGain(),
      position = C.createStereoPanner();
    node.buffer = buf[key];
    node.loop = loop;
    position.pan.value = clamp(pan, -1, 1);
    gain.gain.value = volume;
    node.playbackRate.value = pitch;
    node.connect(gain).connect(position).connect(out);
    node.start(0, offset);
    return { node, gain, position };
  }
  function sustain(key, vol, pitch = 1, pan = 0) {
    if (!C) return;
    let slot = (loops[key] ??= play(
      key === "pack" ? "hooves" : key,
      0,
      pitch,
      true,
    ));
    if (!slot) return;
    slot.position.pan.setTargetAtTime(pan, C.currentTime, 0.12);
    slot.gain.gain.setTargetAtTime(vol, C.currentTime, 0.105);
    slot.node.playbackRate.setTargetAtTime(pitch, C.currentTime, 0.065);
  }
  function fade() {
    stopVoice();
    director.reset();
    if (!C) return;
    for (let k in loops)
      if (loops[k]) {
        let { node, gain } = loops[k];
        gain.gain.setTargetAtTime(0, C.currentTime, 0.023);
        node.stop(C.currentTime + 0.23);
      }
    loops = {};
    crowdZone = null;
  }
  function swoosh(f1, f2, dur, g = 0.14, type = "noise") {
    if (!C) return;
    let t = C.currentTime,
      s = type === "noise" ? C.createBufferSource() : C.createOscillator(),
      a = C.createGain(),
      q;
    if (type === "noise") {
      s.buffer = noise;
      q = C.createBiquadFilter();
      q.type = "bandpass";
      q.Q.value = 0.72;
      s.connect(q).connect(a);
    } else {
      s.type = type;
      q = s;
      s.connect(a);
    }
    q.frequency.setValueAtTime(f1, t);
    q.frequency.exponentialRampToValueAtTime(f2, t + dur);
    a.gain.setValueAtTime(0.0001, t);
    a.gain.linearRampToValueAtTime(g, t + 0.018);
    a.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    a.connect(out);
    s.start();
    s.stop(t + dur);
  }
  function tick(race, m, rate = 1) {
    if (!C) return;
    let p = race.me,
      v = p.v,
      s = p.s,
      ice = snow(s),
      channel = nearbyStream(s, 48),
      water = wet(s) && p.h < 0.06 ? 1 : 0,
      idle = m === "finish" && !p.fall,
      paused = m === "pause";
    let damp = paused
      ? 0.035
      : p.fall
        ? 1 - 0.91 * sm(0.35, 1.45, p.fall.age)
        : 1;
    if (paused) stopVoice();
    if (m === "finish" && p.fall) react([{ type: "defeat", r: p }], race, true);
    const crowd = crowdAt(s, idle);
    const key = buf.custom ? "custom" : "festival";
    if (
      crowd.zone !== crowdZone ||
      (crowd.zone && loops[key]?.node.buffer !== buf[key])
    ) {
      for (const id of ["custom", "festival", "cheer"]) {
        const old = loops[id];
        if (!old) continue;
        old.gain.gain.setTargetAtTime(0, C.currentTime, 0.055);
        old.node.stop(C.currentTime + 0.4);
        delete loops[id];
      }
      crowdZone = crowd.zone;
    }
    if (crowdZone) {
      sustain("cheer", damp * crowd.cheers);
      sustain(key, damp * crowd.singing * (prefs.music / 100));
    }
    sustain("rain", damp * 0.59 * storm(s));
    const stretch = 0.48 + 0.52 * rate;
    sustain(
      "wind",
      damp * (0.13 + 0.13 * ice + 0.022 * v) * (0.73 + 0.27 * rate),
      (0.87 + v * 0.014) * stretch,
    );
    sustain(
      "hooves",
      damp *
        (0.013 + 0.23 * sm(0, 9, v)) *
        (p.h > 0.06 ? 0.075 : 1) *
        (1 - 0.68 * water) *
        (1 - 0.23 * ice),
      (0.62 + v * 0.026) * stretch,
    );
    let close = race.riders
      .slice(1)
      .filter((q) => !q.fall && !q.finish && Math.abs(q.s - s) < 10).length;
    sustain(
      "pack",
      damp * close * 0.053 * sm(0, 6, v),
      (0.57 + v * 0.024) * stretch,
    );
    // Stationary current audible before entry. Only the hoof splashes track speed.
    const stream = channel?.small;
    const distance = channel
      ? Math.max(channel.a - s, s - channel.b, 0)
      : Infinity;
    const proximity = channel ? 1 - sm(0, stream ? 27 : 47, distance) : 0;
    const pan = channel ? Math.sign(channel.speed) * 0.22 - p.x * 0.03 : 0;
    sustain("brook", damp * proximity * (stream ? 0.48 : 0.064), 1, -pan);
    sustain("rapids", damp * proximity * (stream ? 0 : 0.38), 1, pan);
    sustain(
      "river",
      damp * water * sm(1, 10, v) * (stream ? 0.47 : 0.73),
      0.76 + v * 0.017,
    );
    sustain(
      "ride",
      (paused ? 0.15 : 0.39) *
        (prefs.music / 100) *
        (1 - 0.39 * proximity) *
        crowd.ride,
    );
  }
  function fx(events, race) {
    react(events, race);
    for (let { type, r, other, side, rear, s, contact, serious } of events) {
      let p = race.me,
        dist = Math.abs(p.s - r.s);
      const closeUp =
        (type === "groundHit" || type === "horseGround") &&
        race.cue?.down === r.i;
      if (dist > 14 && other !== p && !closeUp) continue;
      let vol = r === p || other === p ? 0.88 : 0.23 * (1 - sm(2, 14, dist)),
        pan = (r.x - p.x) / 6;
      if (type === "hoof") {
        // Short, separately panned contacts cut from the existing field tracks.
        // Leave distant horses in the quieter pack loop.
        if (!C || (r.i && dist > 5.5)) continue;
        const w = nearbyStream(s);
        const level =
          (r.i ? 0.105 : 0.84) * sm(1, 8, r.v) * (1 - 0.32 * snow(s));
        const offset = rear
          ? side < 0
            ? 0.296
            : 1.365
          : side < 0
            ? 2.634
            : 3.791;
        const pace = 0.83 + 0.009 * r.v + 0.06 * side + 0.025 * Math.sin(s);
        const sound = play(
          w ? "river" : "hooves",
          0,
          pace,
          false,
          pan + side * 0.161,
          w ? offset + 0.42 : offset,
        );
        if (sound) {
          const gain = sound.gain.gain,
            t = C.currentTime,
            duration = (w ? 0.188 : 0.081) / pace;
          gain.linearRampToValueAtTime(
            level * (w ? (w.small ? 0.5 : 0.71) : 1),
            t + 0.01,
          );
          gain.setValueAtTime(level * (w ? 0.44 : 0.89), t + 0.029);
          gain.exponentialRampToValueAtTime(0.0001, t + duration);
          sound.node.stop(t + duration + 0.002);
        }
        continue;
      }
      if (type === "leap" && !r.i) swoosh(480, 129, 0.38, 0.158);
      if (type === "land" && !wet(r.s)) {
        swoosh(260, 64, 0.234, 0.68 * vol);
        swoosh(92, 41, 0.159, 0.21 * vol, "sine");
      }
      if (type === "splash") {
        const splash = play(
          "river",
          vol * 0.84,
          1.13 + r.i * 0.025,
          false,
          pan,
        );
        if (splash) {
          splash.gain.gain.setTargetAtTime(0, C.currentTime + 0.36, 0.12);
          splash.node.stop(C.currentTime + 1);
        }
      }
      if (type === "kick") swoosh(570, 160, 0.22, 0.32 * vol);
      if (type === "swish") swoosh(1620, 290, 0.235, 0.36 * vol);
      if (type === "bump" || type === "hit") {
        swoosh(880, 80, 0.36, 0.56 * vol);
        swoosh(104, 47, 0.224, 0.36 * vol, "sine");
        if (type === "hit") {
          // Separate from dialogue cooldowns. Two isolated, dry exhalations
          // in the same file, separated by silence. Use real audio time.
          if (
            contact?.surface !== "horse" &&
            !prefs.mute &&
            prefs.voices !== 0
          ) {
            const long = serious || contact?.surface === "kick";
            const pitch =
              [1.01, 0.93, 1.29, 0.88, 0.96, 1.07][r.i] *
              (1 + 0.032 * Math.sin(r.hp));
            const level = (vol * (prefs.voices ?? 78)) / 100;
            const pain = play(
              "pain",
              level * (long ? 1.35 : 1.08),
              pitch,
              false,
              pan,
              long ? 0.988 : 0,
            );
            if (pain) {
              const end = C.currentTime + (long ? 0.61 : 0.53) / pitch;
              pain.gain.gain.setTargetAtTime(0.0001, end - 0.046, 0.011);
              pain.node.stop(end);
            }
          }
          if (contact?.surface === "horse") {
            play("neigh", 0.39 * vol, 0.95, false, pan);
            swoosh(172, 42, 0.31, 0.28 * vol, "sine");
          } else if (contact?.surface === "kick") {
            swoosh(340, 65, 0.136, 0.61 * vol);
            swoosh(89, 42, 0.26, 0.4 * vol, "sine");
          } else play("metal", 0.42 * vol, 0.76, 0, pan);
          if (other === race.me && race.time - race.impactAt < 0.11)
            swoosh(156, 52, 0.19, 0.31 * vol, "sine");
        }
      }
      if (type === "horseGround") {
        const z = fallenMount(r.fall).s;
        const level = closeUp ? 0.92 : vol;
        swoosh(109, 35, 0.45, 0.53 * level, "sine");
        swoosh(332, 63, 0.38, 0.49 * level);
        if (wet(z)) play("river", 0.62 * level, 0.83, false, pan);
        else swoosh(1460, 137, 0.65, 0.18 * level * (1 - 0.48 * snow(z)));
      }
      if (type === "groundHit") {
        const doll = r.fall.ragdoll;
        const z =
          doll && doll.landingBone >= 0
            ? -doll.sample(doll.land)[doll.landingBone].z
            : landingPose(r.fall).s;
        const level =
          (closeUp ? 0.85 : vol) *
          (0.79 + 0.42 * sm(1, 7, doll?.impactSpeed ?? 5));
        swoosh(131, 37, 0.28, 0.49 * level, "sine");
        if (wet(z)) play("river", 0.5 * level, 1.33, false, pan);
        else {
          const grit = level * (1 - 0.44 * snow(z));
          swoosh(562, 78, 0.31, 0.47 * grit);
          swoosh(1820, 162, 0.59, 0.13 * grit);
        }
      }
      if (type === "bump" && !r.i) play("neigh", 0.23, 0.78);
      if (type === "block" || type === "deflect") {
        play(
          "metal",
          vol,
          0.94 + 0.04 * r.impactSide,
          false,
          r.impactSide * 0.36,
        );
        swoosh(137, 54, 0.16, vol * 0.16, "sine");
      }
      if (type === "cast") swoosh(380, 163, 0.153, 0.19 * vol);
      if (type === "throw") {
        swoosh(1970, 255, 0.32, 0.45 * vol);
        swoosh(280, 70, 0.24, 0.21 * vol, "sine");
      }
      if (type === "miss") swoosh(264, 49, 0.15, 0.22 * vol);
      if (type === "line") {
        swoosh(353, 62, 0.46, 0.55 * vol, "sine");
        play("metal", vol * 0.49, 0.66, false, pan);
      }
      if (type === "line" && !r.i) play("neigh", 0.53, 0.85);
    }
  }
  return {
    start,
    crowdFile,
    jaw(rider) {
      if (!speaking || speaking.rider !== rider) return 0;
      const f = (C.currentTime - speaking.at) * 50,
        i = Math.floor(f);
      const a = speaking.motion;
      return i >= 0 && i + 1 < a.length
        ? a[i] + (a[i + 1] - a[i]) * (f - i)
        : 0;
    },
    tick,
    fx,
    tune,
    play,
    fade,
    bell(go = false) {
      swoosh(go ? 194 : 146, go ? 65 : 55, 0.5, 0.48, "sine");
      swoosh(990, 240, 0.233, 0.28);
      if (go) play("metal", 0.44, 0.79);
    },
  };
}
