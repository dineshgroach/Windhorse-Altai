import { obstacleKind } from "./obstacles.js";
import { crowdSelection } from "./crowd.js";
import { levelName } from "./tactics.js";
import { tickCost, playback, shotFrame, raceSpeed } from "./duel.js";
import { riderControls } from "./riders.js";
import {
  Race,
  kickCost,
  L,
  format,
  ordinal,
  clamp,
  sm,
  wet,
  biome,
  stages,
  ends,
  starts,
  FOREST_START,
  streams,
  barriers,
  colors,
} from "./game.js";
import { makeView } from "./render.js";
import { soundbank } from "./audio.js";
const $ = (id) => document.getElementById(id),
  txt = (id, value) => {
    let el = $(id);
    if (el.textContent !== String(value)) el.textContent = value;
  },
  show = (id, b) => ($(id).hidden = !b);
let offset = 0,
  photoRequested = false;
let prefs = {
    music: 48,
    voices: 78,
    master: 80,
    mute: false,
    quality: 2,
    motion: false,
    tips: true,
    difficulty: "medium",
    best: 0,
  },
  r,
  view,
  keys = {},
  mode = "menu",
  last = 0,
  now = 0,
  count = 3.15,
  prev = "race",
  interpolation,
  renderTime = 0,
  finishT = 0,
  news = "",
  until = 0,
  flash = 0,
  dialog = "",
  seed = 913,
  raf = 0,
  guardTap = 0,
  lag = 0;
try {
  Object.assign(
    prefs,
    JSON.parse(localStorage.getItem("windhorse.altai.v3") || "{}"),
  );
} catch {}
let buffered = {};
let snd = soundbank(RES, prefs);
const crowd = crowdSelection(snd);
function save() {
  try {
    localStorage.setItem("windhorse.altai.v3", JSON.stringify(prefs));
  } catch {}
  snd.tune();
  $("sound").innerHTML =
    '<svg><use href="' + (prefs.mute ? "#muted" : "#speaker") + '"/></svg>';
}
function difficulty(value) {
  prefs.difficulty = levelName(value);
  for (const el of $("difficulty").querySelectorAll("button")) {
    el.setAttribute("aria-pressed", el.dataset.level === prefs.difficulty);
    el.onclick = () => {
      difficulty(el.dataset.level);
      el.blur();
    };
  }
  save();
}
difficulty(prefs.difficulty);
const row = (name, item) =>
    '<div class="row"><span>' + name + "</span><span>" + item + "</span></div>",
  btn = (name, action, primary = false) =>
    '<button data-act="' +
    action +
    '" class="' +
    (primary ? "primary" : "secondary") +
    '">' +
    name +
    "</button>",
  key = (k) => "<kbd>" + k + "</kbd>",
  heading = (t, s) => '<div class="eyebrow">' + t + "</div><h2>" + s + "</h2>";
function box(contents, type) {
  dialog = type;
  show("overlay", true);
  $("sheet").dataset.page = type;
  $("sheet").innerHTML =
    (["how", "settings", "sections"].includes(type)
      ? '<button class="close" data-act="back" aria-label="Close">×</button>'
      : "") + contents;
  $("sheet").scrollTop = 0;
  $("sheet").querySelector(".primary")?.focus({ preventScroll: true });
}
function closeBox() {
  show("overlay", false);
  dialog = "";
  $("sheet").innerHTML = "";
}
// Each start has its own clock and record. Leave enough room to gallop before the first obstacle.
const views = [
  "Felt tents and cheering crowds",
  "Grassland and a shallow brook",
  "Rolling hills and a rocky stream",
  "Rain and mist beneath the pines",
  "Wetlands and three river crossings",
  "Red rock walls",
  "Glacial rock and the snowline",
  "Snow-covered forest",
  "The last climb to the gate",
];
function sections() {
  const list = stages
    .map((stage, i) => {
      const distance = (L - starts[i]) / 1000;
      return (
        '<button class="routeRow" data-act="stage' +
        i +
        '"><span class="numeral">0' +
        (i + 1) +
        "</span><span><b>" +
        stage +
        "</b><small>" +
        views[i] +
        "</small></span><em>" +
        distance.toFixed(2) +
        " km</em></button>"
      );
    })
    .join("");
  box(
    heading("The Altai trail", "Choose section") +
      '<p>Race from any point below to the summit.</p><div class="routes">' +
      list +
      "</div>",
    "sections",
  );
}
function guide() {
  box(
    heading("Field guide", "How to ride") +
      "<p>Cross the summit line first. Aim past the shield. A rider hit leaves the horse running. A horse hit brings both down. Shields deflect the spear. One throw per race.</p><div>" +
      row("Gallop  /  slow down", key("W") + "  /  " + key("S")) +
      row("Steer left or right", key("A") + "  " + key("D")) +
      row("Sprint until tired", "Hold " + key("Shift")) +
      row("Jump an obstacle", key("Space")) +
      row("Strike a nearby rival", key("J") + " or left click") +
      row("Raise your shield", "Hold " + key("K") + " or right click") +
      row(
        "Unseat a rider alongside",
        key("L") + " · " + kickCost + " stamina",
      ) +
      row("Optional glance", key("Q") + "  " + key("E")) +
      row("Ready or stow spear", key("F")) +
      row("Aim and throw", "Mouse or arrows · " + key("J") + " or click") +
      row("Pause  /  mute", key("Esc") + "  /  " + key("M")) +
      "</div>" +
      "<p>J turns toward a nearby rival. K faces the incoming blade. Block to protect your 100 health. Close strikes and counters hit harder. At zero health you fall out of the race. Press X to leave an action shot early. Use H to hide the HUD and G to save a photo.</p>" +
      btn("Back", "back", true),
    "how",
  );
}
function settings() {
  box(
    heading("Windhorse", "Settings") +
      "<div>" +
      row(
        "Game volume",
        '<input aria-label="Game volume" type="range" id="master" value="' +
          prefs.master +
          '">',
      ) +
      row(
        "Music",
        '<input aria-label="Music" id="music" type="range" value="' +
          prefs.music +
          '">',
      ) +
      '<div class="row" id="crowds"><span>Start &amp; finish music<small aria-live="polite"></small></span><span><label>Choose audio<input type="file" aria-label="Choose start and finish audio" accept="audio/*,.m4a,.mp3,.wav,.ogg,.mp4"></label><button type="button" class="restore" hidden>Reset</button></span></div>' +
      row(
        "Rider voices · Mongolian",
        '<input aria-label="Rider voices" id="voices" type="range" value="' +
          prefs.voices +
          '">',
      ) +
      row(
        "Graphics",
        '<select aria-label="Graphics" id="quality"><option>Performance</option><option>Balanced</option><option>High</option></select>',
      ) +
      row(
        "Reduce camera motion",
        '<input aria-label="Reduce camera motion" id="motion" type=checkbox>',
      ) +
      row(
        "Riding tips",
        '<input aria-label="Riding tips" id="tips" type=checkbox>',
      ) +
      "</div>" +
      btn("Done", "back", true),
    "settings",
  );
  crowd.bind($("crowds"));
  $("quality").selectedIndex = prefs.quality;
  for (let k of ["motion", "tips"]) $(k).checked = prefs[k];
  for (let k of ["motion", "tips", "master", "music", "voices", "quality"])
    $(k).oninput = () => {
      prefs[k] =
        k === "quality"
          ? $(k).selectedIndex
          : $(k).type === "checkbox"
            ? $(k).checked
            : +$(k).value;
      if (k === "quality") view?.quality(prefs.quality);
      if (k === "master") prefs.mute = false;
      save();
    };
}
function pauseBox() {
  box(
    heading(
      region(r.me.s) + " • " + r.difficulty + " • " + format(r.time),
      "Race paused",
    ) +
      btn("Resume", "resume", true) +
      btn("How to ride", "how") +
      btn("Settings", "settings") +
      btn("Restart race", "play") +
      btn("Main menu", "home"),
    "pause",
  );
}
function pause() {
  if (mode !== "race" && mode !== "count") return;
  prev = mode;
  mode = "pause";
  document.body.classList.remove("actionShot");
  document.body.classList.remove("aiming");
  guardTap = 0;
  keys = {};
  buffered = {};
  snd.tick(r, mode);
  pauseBox();
}
function resume() {
  closeBox();
  last = performance.now();
  mode = prev;
  if (!raf) raf = requestAnimationFrame(frame);
}
let leaveModels;
async function riders() {
  if (mode !== "menu") return;
  mode = "loading";
  show("tools", false);
  show("init", true);
  try {
    await new Promise((resolve) =>
      requestAnimationFrame(() => requestAnimationFrame(resolve)),
    );
    if (!view) view = makeView($("game"), RES, prefs.quality, snd.jaw);
    await view.ready;
    view.quality(prefs.quality);
    mode = "riders";
    leaveModels = riderControls($("riderView"), $("game"), view.paint);
    show("riderView", true);
    show("menu", false);
  } catch (err) {
    console.error(err);
    home();
    box(
      heading("Riders", "Graphics unavailable") +
        "<p>Open the game in a browser with WebGL 2 and hardware acceleration enabled.</p>" +
        btn("Back", "back", true),
      "error",
    );
  } finally {
    show("init", false);
  }
}
function home() {
  if (leaveModels) {
    leaveModels();
    leaveModels = null;
    show("riderView", false);
    view.resize();
  }
  cancelAnimationFrame(raf);
  raf = 0;
  closeBox();
  mode = "menu";
  document.body.classList.remove("actionShot");
  document.body.classList.remove("aiming");
  document.body.classList.remove("clean");
  offset = 0;
  keys = {};
  snd.fade();
  show("menu", true);
  show("hud", false);
  show("pauseButton", false);
  show("tools", true);
  $("impact").style.opacity = 0;
}
function results() {
  document.body.classList.remove("clean");
  const recordKey = "best-" + L + "-" + offset + "-" + r.difficulty;
  mode = "finish";
  keys = {};
  snd.tick(r, "finish");
  if (r.me.fall) {
    box(
      heading("Out of the race", "Unseated") +
        "<p>You rode " +
        Math.floor(r.me.s - r.me.fall.distance - offset).toLocaleString(
          "en-US",
        ) +
        " m before you fell. Hold K as a blade approaches to protect your health.</p>" +
        "<div>" +
        row("Strikes", r.hits) +
        row("Blocks", r.blocks) +
        row("Riders still in contention", r.standings.length) +
        "</div>" +
        btn("Race again", "play", true) +
        btn("Main menu", "home"),
      "finish",
    );
    return;
  }
  const finishTime = r.me.finish;
  let win = r.rank === 1,
    record = !prefs[recordKey] || finishTime < prefs[recordKey];
  if (record) {
    prefs[recordKey] = finishTime;
    save();
  }
  const riders = r.standings;
  box(
    heading(
      r.difficulty + " • Finish • " + ordinal(r.rank) + " of " + riders.length,
      win ? "Victory" : "Race complete",
    ) +
      "<p>" +
      format(finishTime) +
      " &nbsp; ◆ &nbsp; " +
      (record ? "Personal best" : "Best " + format(prefs[recordKey])) +
      "</p><div>" +
      riders
        .map((a, i) =>
          row(
            (a.i ? "" : "◆ ") + (i + 1) + " &nbsp; " + a.name,
            a.finish
              ? format(a.finish)
              : a.s >= L
                ? "At the line"
                : Math.ceil(L - a.s) + " m left",
          ),
        )
        .join("") +
      "</div><p>" +
      r.hits +
      (r.hits === 1 ? " strike" : " strikes") +
      " &nbsp; · &nbsp; " +
      r.blocks +
      (r.blocks === 1 ? " block" : " blocks") +
      " &nbsp; · &nbsp; " +
      r.cleared +
      (r.cleared === 1 ? " jump" : " jumps") +
      "</p>" +
      btn("Race again", "play", true) +
      btn("Main menu", "home"),
    "finish",
  );
}
async function start(from = offset) {
  offset = mode === "menu" ? from : offset;
  if (mode === "loading") return;
  photoRequested = false;
  document.body.classList.remove("clean");
  mode = "loading";
  closeBox();
  keys = {};
  buffered = {};
  show("init", true);
  show("tools", false);
  snd.fade();
  const audio = Promise.all([snd.start(), crowd.prepare()]);
  await new Promise((done) =>
    requestAnimationFrame(() => requestAnimationFrame(done)),
  );
  try {
    if (!view) view = makeView($("game"), RES, prefs.quality, snd.jaw);
    view.quality(prefs.quality);
    r = new Race(seed++, prefs.difficulty);
    if (offset) for (let q of r.riders) q.s += offset;
    for (let [idx, el] of [...$("axis").querySelectorAll("i")].entries()) {
      let d = ends[idx];
      el.hidden = d <= offset;
      el.style.left = (100 * (d - offset)) / (L - offset) + "%";
    }
    await view.ready;
    count = 3.15;
    aimX = aimY = 0;
    interpolation = playback(r);
    renderTime = 0;
    now = finishT = flash = until = lag = guardTap = 0;
    news = "";
    $("markers").innerHTML = r.riders
      .slice(1)
      .map(
        (a) =>
          '<div id="tag' +
          a.i +
          '" class="label" style="--col:#' +
          colors[a.i].toString(16).padStart(6, "0") +
          '">' +
          a.name +
          "</div>",
      )
      .join("");
    view.paint(r, 0, 0.01, 0, prefs.motion, 0);
    await Promise.race([
      audio,
      new Promise((res) => setTimeout(res, 1700)),
    ]).catch(() => {});
    await new Promise((res) => setTimeout(res, 120));
  } catch (err) {
    console.error(err);
    home();
    show("init", false);
    box(
      heading("Graphics unavailable", "WebGL 2 needed") +
        "<p>Open the downloaded HTML in a current desktop browser with hardware acceleration enabled.</p>" +
        btn("Back", "back", true),
      "error",
    );
    return;
  }
  show("init", false);
  show("menu", false);
  show("hud", true);
  show("tools", true);
  show("pauseButton", true);
  $("play").blur();
  snd.play("neigh", 0.53, 0.91);
  mode = "count";
  last = performance.now();
  hud();
  if (raf) cancelAnimationFrame(raf);
  raf = requestAnimationFrame(frame);
}
function tip() {
  let p = r.me;
  if (p.fall) return "Unseated";
  if (mode === "runout" || p.finish) return "Finish  ·  " + ordinal(r.rank);
  if (p.aiming) {
    if (
      prefs.tips &&
      !p.jump &&
      barriers.some(
        ([s, x, w]) =>
          s > p.s &&
          s - p.s < Math.max(6, p.v * 0.83) &&
          Math.abs(p.x - x) < w + 0.4,
      )
    )
      return "Space  ·  Jump now";
    return "Aim past the shield   ·   J or click to throw   ·   F to stow";
  }
  if (p.s > L - 67) return "Sprint through the gate";
  if (mode === "count")
    return "W  Gallop    ·    A / D  Steer    ·    Shift  Sprint";
  if (!prefs.tips) return "";
  let next = barriers.find(
    ([s, x, w]) =>
      s > p.s &&
      s < p.s + Math.max(p.v * 1.9, 19) &&
      Math.abs(p.x - x) < w + 0.4,
  );
  if (next && !p.jump)
    return next[0] - p.s < Math.max(6, p.v * 0.78)
      ? "Space   ·   Jump now"
      : obstacleKind(next[0]) + "   ·   Steer or jump";
  if (Math.abs(p.x) > 5.89) return "Soft ground   ·   Move inward";
  if (p.exhausted) return "Catch your breath   ·   Keep galloping";
  const mark = r.kickTarget();
  if (mark)
    return (
      "L  ·  Kick " +
      r.riders[mark.target].name +
      (mark.side > 0 ? " on the right" : " on the left")
    );
  if (p.s < 63) return "Hold W  ·  Shift to sprint";
  if (p.s > 2475 && p.s < 2505) return "Climb ahead   ·   Save your stamina";
  if (p.s < 110) return "Gold name   ·   J to strike";
  const nextWater = streams.find(({ a }) => p.s > a - 46 && p.s < a);
  if (nextWater)
    return nextWater.small
      ? "Brook ahead   ·   Shallow crossing"
      : "River ahead   ·   Expect a slower pace";
  if (wet(p.s)) return "Shallow water";
  if (p.s > 2812 && p.s < 2862) return "Snow   ·   Steer early";
  if (p.guard) return "Shield raised";
  if (r.time > 12 && p.v < 11.8 && !p.stun && !keys.KeyS)
    return "Hold W to gallop";
  return "";
}
const region = (s) => stages[biome(s)];
function hud() {
  let p = r.me,
    near = r.focus || r.target(p),
    threat = r.incoming();
  txt("zone", region(p.s));
  txt("place", r.rank || "–");
  txt("of", " / " + r.riders.filter((q) => !q.fall).length);
  txt("life", p.hp);
  $("health").style.width = p.hp + "%";
  txt("clock", format(p.finish || r.time));
  txt("meters", Math.ceil(L - p.s).toLocaleString("en-US") + " m");
  txt("speed", Math.round(p.v * 3.6));
  let amount = ((p.s - offset) / (L - offset)) * 100 + "%";
  $("pin").style.left = amount;
  $("filled").style.width = amount;
  $("energy").style.width = p.stam + "%";
  $("energy").style.background = p.stam < 32 ? "#ff7455" : "";
  txt("stam", p.exhausted ? "Recovering" : p.energy ? "Sprinting" : "Stamina");
  $("slash").style.opacity = p.cd && !p.aiming ? 0.5 : 1;
  txt("cutLabel", p.aiming ? "J · Throw" : "J · Strike");
  txt(
    "spearLabel",
    p.spent ? "Spear spent" : p.aiming ? "F · Stow" : "F · Spear  1",
  );
  const kick = r.kickTarget();
  $("kick").classList.toggle("active", !!kick || !!p.kick);
  txt(
    "kickLabel",
    kick
      ? kick.side < 0
        ? "← L · Kick"
        : "L · Kick →"
      : "L · Kick " + kickCost,
  );
  $("spear").classList.toggle("active", p.aiming);
  $("spear").classList.toggle("spent", p.spent);
  show("reticle", p.aiming);
  document.body.classList.toggle("aiming", p.aiming && mode === "race");
  if (p.aiming) {
    $("reticle").style.left = 50 + 50 * aimX + "%";
    $("reticle").style.top = 50 - 50 * aimY + "%";
    $("reticle").classList.toggle("set", p.draw >= 1);
  }
  $("slash").classList.toggle(
    "active",
    !!near && !p.aiming && !p.cd && !p.cast,
  );
  $("block").classList.toggle("active", p.guard);
  for (let q of r.riders.slice(1)) {
    let tag = $("tag" + q.i),
      danger = (q.wind > 0 || q.committed) && q.who === p && !q.finish;
    let [x, y, inFront] = view.project(q, 2.69);
    tag.hidden =
      !!q.fall ||
      !!p.fall ||
      !inFront ||
      y < 16 ||
      (p.aiming &&
        Math.abs(x - 50 - 50 * aimX) < 6 &&
        Math.abs(y - 50 + 50 * aimY) < 6) ||
      x < 3 ||
      x > 97 ||
      (!danger && near !== q && !p.aiming) ||
      q.s - p.s > 14 ||
      (q.s - p.s < 1.35 && q !== r.focus) ||
      q.finish ||
      q.s >= L;
    if (!tag.hidden) {
      tag.style.left = x + "%";
      tag.style.top = y + "%";
      tag.className =
        "label" + (near === q ? " near" : "") + (danger ? " danger" : "");
      tag.textContent = q.name + (q.guard ? "  ◇" : "") + "  ·  " + q.hp;
      tag.style.setProperty("--hp", q.hp + "%");
    }
  }
  txt(
    "warn",
    !p.fall && p.s < L && threat
      ? p.guard
        ? "Guard up"
        : "K  ·  Block " +
          threat.name +
          (threat.sign < 0 ? " on right" : " on left")
      : "",
  );
  txt("tip", tip());
  txt("note", until > now && p.s < L ? news : "");
  txt(
    "count",
    mode === "count"
      ? Math.min(3, Math.ceil(count))
      : r.time < 0.64 &&
          !p.aiming &&
          !p.cast &&
          !r.focus &&
          !p.cd &&
          r.guardSince < 0
        ? "Ride"
        : "",
  );
  $("impact").style.opacity = String(flash);
  show("fight", p.s < L && !p.fall);
  show("power", p.s < L);
}
function notify(s, t = 1.05) {
  news = s;
  until = now + t;
}
function effects(ev) {
  snd.fx(ev, r);
  view.fx(ev);
  for (let { type, r: q, other, damage } of ev) {
    if (!q.i) {
      if (type === "hit" || type === "bump") {
        if (!prefs.motion) view.shake();
        flash = 0.85;
        notify(
          type === "hit"
            ? "Struck by " + other.name + "  ·  −" + damage
            : "Clipped the obstacle",
        );
      }
      if (type === "kickMiss") notify("Rider out of reach", 0.84);
      if (type === "miss") notify("Spear missed", 1.3);
      if (type === "clear") notify("Clean jump", 0.81);
      if (type === "block") notify("Blocked  ·  Speed boost");
    } else if (type === "deflect")
      notify(q.name + " deflected your spear", 1.6);
    else if (other === r.me && type === "hit")
      notify(q.name + "  ·  −" + damage + " health");
    else if (
      type === "fall" &&
      !r.me.fall &&
      (other === r.me || Math.abs(q.s - r.me.s) < 15)
    )
      notify(
        q.fall?.mountHit
          ? q.name + " and horse down"
          : (q.fall?.kicked
              ? "Kick  ·  "
              : r.spearHit === q
                ? "Spear hit  ·  "
                : "") +
              q.name +
              " unseated",
        1.5,
      );
    else if (other === r.me && type === "block") notify(q.name + " blocked");
  }
}
let aimX = 0,
  aimY = 0;
function pointAim(e) {
  if (mode !== "race" || !r.me.aiming || r.me.pending) return;
  const rect = $("game").getBoundingClientRect();
  aimX = clamp((2 * (e.clientX - rect.left)) / rect.width - 1, -0.98, 0.98);
  aimY = clamp(1 - (2 * (e.clientY - rect.top)) / rect.height, -0.96, 0.96);
}
function controls(dt) {
  const aiming = r.me.aiming;
  if (aiming && !r.me.pending) {
    const rate = (keys.ShiftLeft || keys.ShiftRight ? 0.48 : 1.08) * dt;
    aimX = clamp(
      aimX + rate * (+!!keys.ArrowRight - +!!keys.ArrowLeft),
      -0.98,
      0.98,
    );
    aimY = clamp(
      aimY + rate * (+!!keys.ArrowUp - +!!keys.ArrowDown),
      -0.96,
      0.96,
    );
  }
  return {
    go: keys.KeyW || (!aiming && keys.ArrowUp),
    brake: keys.KeyS || (!aiming && keys.ArrowDown),
    left: keys.KeyA || (!aiming && keys.ArrowLeft),
    right: keys.KeyD || (!aiming && keys.ArrowRight),
    sprint: keys.ShiftLeft || keys.ShiftRight,
    block: keys.KeyK || keys.RightClick || guardTap > 0,
    attack:
      !aiming && (buffered.attack || (!r.cue && (keys.KeyJ || keys.LeftClick))),
    kick: buffered.kick,
    jump: keys.Space || buffered.jump,
    aim: buffered.aim,
    skipShot: buffered.skip,
    aimX,
    aimY,
    fire: aiming && buffered.attack ? view.aimRay(aimX, aimY) : null,
  };
}
function frame(stamp) {
  raf = 0;
  if (!["race", "count", "runout"].includes(mode)) return;
  let dt = clamp((stamp - last) / 1000, 0.001, 0.11);
  last = stamp;
  const realDt = dt;
  flash = Math.max(0, flash - dt * 2.18);
  if (mode === "count") {
    let before = Math.ceil(count);
    count -= dt;
    if (count <= 0) {
      mode = "race";
      snd.bell(true);
    } else if (Math.ceil(count) < before) snd.bell();
  }
  let frameRace;
  if (mode === "race") {
    let input = controls(dt);

    lag += dt;
    let cost;
    while (lag >= (cost = tickCost(r, prefs.motion))) {
      interpolation.capture();
      r.step(1 / 120, input);
      buffered = {};
      input.kick = false;
      input.aim = false;
      input.skipShot = false;
      input.fire = null;
      lag -= cost;
      guardTap = Math.max(0, guardTap - 1 / 120);
      input.block = keys.KeyK || keys.RightClick || guardTap > 0;
    }
    frameRace = interpolation.sample(r.done ? 1 : lag / cost);
    dt = frameRace.time - renderTime;
    renderTime = frameRace.time;
    effects(r.events.splice(0));
    if (r.done) {
      mode = "runout";
      finishT = 0;
      show("pauseButton", false);
    }
  }
  now += dt;
  if (mode === "runout") finishT += dt;
  let look = (keys.KeyE ? 1 : 0) - (keys.KeyQ ? 1 : 0);
  view.paint(
    frameRace || interpolation.sample(1),
    now,
    dt,
    r.me.s >= L ? 0 : look,
    prefs.motion,
    r.me.fall ? 0 : finishT,
    null,
    realDt,
  );
  if (photoRequested) {
    photoRequested = false;
    const at = Math.round(r.me.s);
    $("game").toBlob((blob) => {
      if (!blob) return;
      const link = document.createElement("a");
      link.href = URL.createObjectURL(blob);
      link.download = "Windhorse-" + at + "m.png";
      link.click();
      setTimeout(() => URL.revokeObjectURL(link.href), 30000);
    }, "image/png");
  }
  const shot = shotFrame(frameRace || r, prefs.motion);
  document.body.classList.toggle(
    "actionShot",
    !!shot?.external && shot.back < 0.87,
  );
  snd.tick(r, mode, raceSpeed(r, prefs.motion));
  hud();
  if (mode === "runout" && finishT > (r.me.fall ? 0.16 : 1.78)) {
    results();
    return;
  }
  raf = requestAnimationFrame(frame);
}
function back() {
  if (mode === "pause") pauseBox();
  else closeBox();
}
function mute() {
  prefs.mute = !prefs.mute;
  save();
}
async function full() {
  try {
    if (document.fullscreenElement) await document.exitFullscreen();
    else await document.documentElement.requestFullscreen();
  } catch {
    if (mode === "race") notify("Use your browser’s fullscreen option");
  }
}
const acts = {
  riders,
  leaveModels: home,
  play: () => start(0),
  forest: () => start(FOREST_START),
  sections,
  how: guide,
  prefs: settings,
  back,
  resume,
  settings,
  home,
  pauseButton: pause,
  sound: mute,
  fullscreen: full,
};
starts.forEach((s, i) => (acts["stage" + i] = () => start(s)));
for (let id of [
  "riders",
  "leaveModels",
  "play",
  "forest",
  "sections",
  "how",
  "prefs",
  "sound",
  "fullscreen",
  "pauseButton",
])
  $(id).onclick = () => {
    acts[id]();
    $(id).blur();
  };
$("sheet").onclick = (e) => acts[e.target.closest("button")?.dataset.act]?.();
$("overlay").onclick = (e) => {
  if (
    e.target === $("overlay") &&
    ["how", "settings", "sections"].includes(dialog)
  )
    back();
};
addEventListener("keydown", (e) => {
  if (e.metaKey || e.altKey || e.ctrlKey) return;
  let k = e.code;
  if (mode === "riders") {
    if (k === "Escape") {
      e.preventDefault();
      home();
    }
    return;
  }
  if (k === "KeyM" && !e.repeat) mute();
  if (k === "Escape" || k === "KeyP") {
    e.preventDefault();
    if (e.repeat) return;
    if (["settings", "how", "error", "sections"].includes(dialog)) back();
    else if (mode === "pause") resume();
    else pause();
    return;
  }
  if (dialog) return;
  if (k === "KeyG" && !e.repeat && mode === "race") photoRequested = true;
  if (k === "KeyH" && !e.repeat && mode === "race")
    document.body.classList.toggle("clean");
  if (
    mode === "menu" &&
    k === "Enter" &&
    document.activeElement.tagName !== "BUTTON"
  ) {
    start();
    return;
  }
  if (["race", "count"].includes(mode)) {
    if (k.startsWith("Arrow") || k === "Space") e.preventDefault();
    keys[k] = true;
    if (!e.repeat) {
      if (r.cue && ["KeyX", "KeyK", "KeyJ", "Space"].includes(k))
        buffered.skip = true;
      if (k === "Space") buffered.jump = true;
      if (k === "KeyJ") buffered.attack = true;
      if (k === "KeyL" && mode === "race") {
        if (r.kickTarget()) buffered.kick = true;
        else if (!r.me.kick)
          notify(
            r.me.stam < kickCost
              ? "Kick needs " + kickCost + " stamina"
              : r.me.aiming
                ? "Stow the spear first"
                : r.me.cd || r.me.guard || r.me.cast || r.me.stun || r.cue
                  ? "Recover before kicking"
                  : "Ride closer alongside a rival",
            0.95,
          );
      }
      if (k === "KeyK") guardTap = 0.185;
      if (k === "KeyF") {
        if (r.me.spent) notify("Spear already thrown");
        else {
          buffered.aim = true;
          if (!r.me.aiming) aimX = aimY = 0;
        }
      }
    }
  }
});
addEventListener("keyup", (e) => {
  keys[e.code] = false;
});
$("game").oncontextmenu = (e) => e.preventDefault();
$("game").addEventListener("pointermove", pointAim);
$("game").onpointerdown = (e) => {
  if (mode === "race") {
    if (r.cue) buffered.skip = true;
    if (e.button === 0) {
      pointAim(e);
      buffered.attack = true;
    }
    if (e.button === 2) guardTap = 0.185;
    keys[e.button === 2 ? "RightClick" : "LeftClick"] = true;
    e.preventDefault();
  }
};
addEventListener("pointerup", (e) => {
  keys[e.button === 2 ? "RightClick" : "LeftClick"] = false;
});
addEventListener("blur", () => {
  keys = {};
  pause();
});
document.addEventListener("visibilitychange", () => {
  if (document.hidden) pause();
});
$("fullscreen").title = "Fullscreen";
