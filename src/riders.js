import { Race, clamp, sm } from "./game.js";

// The viewer borrows the five race rigs and the course renderer. Its clock
// and rider records are separate so browsing never advances a race or a seed.
export const coats = ["", "Chestnut", "Grey", "Seal brown", "Dun", "Bay"];
export function lineup() {
  const race = new Race(347);
  const pose = { index: 1, angle: 0.985, elevation: 0.04, zoom: 0, horse: 0 };
  const start = 388;
  let clock = 0,
    walk = 0,
    s = start,
    v = 0;
  return {
    race,
    pose,
    advance(dt, gallop) {
      const q = race.riders[pose.index];
      v = clamp((gallop ? 14.8 : 0) - v, -14 * dt, 14 * dt) + v;
      const step = dt * (1 - 0.67 * sm(0, 12, v));
      clock += step;
      walk += step * (v * 0.52 + sm(0, 8, v) * 4.9);
      s += step * v;
      if (s > 495) s = start;
      q.v = v;
      q.s = s;
      q.x = 0;
      q.walk = walk;
      race.time = clock;
      return clock;
    },
  };
}

export function riderControls(el, canvas, draw) {
  const sample = lineup(),
    { pose, race } = sample;
  const get = (id) => el.querySelector("#" + id);
  let last = 0,
    frame = 0,
    drag = null,
    canter = false,
    zoom = 0,
    horse = 0,
    turnTo = null;
  function choose(step) {
    pose.index = 1 + ((pose.index + step + 4) % 5);
    get("riderName").textContent = race.riders[pose.index].name;
    get("riderCoat").textContent = coats[pose.index];
    get("riderIndex").textContent = "0" + pose.index + "  /  05";
  }
  function move() {
    canter = !canter;
    get("runModel").setAttribute("aria-pressed", String(canter));
    get("runModel").textContent = canter ? "Stand" : "Gallop";
  }
  function detail() {
    if (zoom < 0.45) zoom = 1;
    else if (zoom < 1.6) {
      zoom = 2;
      horse = 0;
      turnTo = 0.51;
    } else if (!horse) {
      horse = 1;
      turnTo = 1.1;
    } else {
      zoom = 0;
      horse = 0;
    }
    get("zoomModel").textContent =
      zoom === 0
        ? "Close up"
        : zoom === 1
          ? "Rider"
          : horse
            ? "Full view"
            : "Horse";
  }
  function key(e) {
    if (e.metaKey || e.ctrlKey || e.altKey) return;
    if (e.key === "ArrowRight") choose(1);
    else if (e.key === "ArrowLeft") choose(-1);
    else if (e.key === "ArrowUp" || e.key === "ArrowDown")
      pose.angle += e.key === "ArrowUp" ? 0.13 : -0.13;
    else return;
    e.preventDefault();
  }
  function down(e) {
    if (e.button !== 0) return;
    canvas.setPointerCapture(e.pointerId);
    turnTo = null;
    drag = [e.clientX, e.clientY, pose.angle, pose.elevation];
    canvas.style.cursor = "grabbing";
  }
  function rotate(e) {
    if (!drag) return;
    pose.angle = drag[2] + (drag[0] - e.clientX) * 0.009;
    pose.elevation = clamp(
      drag[3] + (e.clientY - drag[1]) * 0.004,
      -0.126,
      0.49,
    );
  }
  function up() {
    drag = null;
    canvas.style.cursor = "grab";
  }
  function wheel(e) {
    e.preventDefault();
    zoom = clamp(zoom - e.deltaY * 0.003, 0, 2);
    get("zoomModel").textContent =
      zoom < 0.45
        ? "Close up"
        : zoom < 1.6
          ? "Rider"
          : horse
            ? "Full view"
            : "Horse";
  }
  const handlers = {
    pointerdown: down,
    pointermove: rotate,
    lostpointercapture: up,
    wheel,
  };
  function tick(now) {
    const dt = last ? Math.min(0.065, (now - last) / 1000) : 0.016;
    last = now;
    pose.horse += (horse - pose.horse) * (1 - Math.exp(-7 * dt));
    if (turnTo !== null && !drag) {
      const diff = turnTo - pose.angle;
      pose.angle +=
        Math.atan2(Math.sin(diff), Math.cos(diff)) * (1 - Math.exp(-6 * dt));
      if (Math.abs(Math.sin(diff * 0.5)) < 0.001) turnTo = null;
    }
    pose.zoom += (zoom - pose.zoom) * (1 - Math.exp(-10 * dt));
    const t = sample.advance(dt, canter);
    draw(race, t, dt, 0, true, 0, pose);
    frame = requestAnimationFrame(tick);
  }
  get("prevModel").onclick = () => choose(-1);
  get("nextModel").onclick = () => choose(1);
  get("runModel").onclick = move;
  get("zoomModel").onclick = detail;
  get("runModel").setAttribute("aria-pressed", "false");
  get("runModel").textContent = "Gallop";
  get("zoomModel").textContent = "Close up";
  canvas.style.touchAction = "none";
  for (const [type, handler] of Object.entries(handlers))
    canvas.addEventListener(type, handler, { passive: false });
  window.addEventListener("keydown", key);
  up();
  choose(0);
  tick(performance.now());
  return () => {
    cancelAnimationFrame(frame);
    window.removeEventListener("keydown", key);
    for (const [type, handler] of Object.entries(handlers))
      canvas.removeEventListener(type, handler);
    canvas.style.cursor = "";
    canvas.style.touchAction = "";
  };
}
