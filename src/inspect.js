// Offline studio build. Render the same scene and materials as the playable build.
// Advance the actual simulation at 120 Hz, then export just the WebGL surface.
import {
  Race,
  L,
  FOREST_START,
  barriers,
  cutDuration,
  contactTime,
} from "./game.js";
import { makeView } from "./render.js";
let view;
const canvas = document.querySelector("#game");
window.exportFrame = async function (
  distance,
  start = FOREST_START,
  seed = 913,
  pose = 0,
  quality = 2,
  timeOffset = 0,
) {
  if (!view) {
    view = makeView(canvas, RES, 2);
    await view.ready;
  }
  view.quality(quality);
  const sim = new Race(seed),
    p = sim.me;
  sim.riders.forEach((a) => (a.s += start));
  while (!sim.done && p.s < Math.min(L, distance) && sim.time < 515) {
    const jump = barriers.some(
      ([s, x, w]) =>
        s > p.s && s - p.s < 0.47 * p.v && Math.abs(p.x - x) < w + 0.49,
    );
    sim.step(1 / 120, {
      go: true,
      jump,
      block: !!sim.incoming(4),
      sprint: sim.time % 12 > 7.5,
    });
    sim.events.length = 0;
  }
  p.guard = false;
  p.slash = 0;
  if (pose === 1 || pose === 4) p.guard = true;
  if (pose === 4) {
    p.parry = 0.3;
    p.impactSide = 1;
  }
  if (pose === 2 || pose === 3) {
    p.sign = pose === 2 ? -1 : 1;
    p.slash = cutDuration - contactTime;
  }
  view.paint(sim, sim.time + 3.15 + timeOffset, 0.32, 0, false, 0);
  return canvas.toDataURL("image/jpeg", 0.955);
};

// Load Test.html#distance,start,seed,pose to inspect a frame without DevTools.
async function preview() {
  if (!location.hash) return;
  document.body.replaceChildren(canvas);
  const args = location.hash.slice(1).split(",").map(Number);
  try {
    await window.exportFrame(...args);
    document.title = "Rendered " + args[0] + " m";
  } catch (error) {
    document.body.textContent = String(error);
    console.error(error);
  }
}
addEventListener("hashchange", preview);
preview();
