import clips from "./voice-cues.json" with { type: "json" };
import { clamp, sm } from "./game.js";

// One foreground reaction per exchange. Use the audio clock so a slowdown
// never stretches the performance or triggers it on consecutive frames.
export function voiceDirector() {
  const recent = new Map();
  const takes = new Map();
  let next = 0;
  let concluded = false;
  function reset() {
    recent.clear();
    next = 0;
    concluded = false;
  }
  function choose(events, race, time, defeat = false) {
    if (concluded) return;
    let best;
    const p = race.me;
    for (const { type, r, other, contact } of events) {
      if (!clips[r.i]) continue;
      const distance = Math.hypot(p.s - r.s, (p.x - r.x) * 0.73);
      const cinematic =
        race.cue?.down === r.i || race.cue?.rebound?.target === r.i;
      const close = cinematic || !r.i;
      let kind;
      if (type === "line") kind = race.order[0] === r ? "win" : "loss";
      else if (type === "defeat" && defeat && !r.i) kind = "loss";
      else if (type === "hit")
        kind =
          contact?.surface === "horse" && clips[r.i].horse ? "horse" : "hit";
      else if (type === "block" || type === "deflect") kind = "block";
      else continue;
      const final = !r.i && (kind === "win" || kind === "loss");
      if (
        !final &&
        (time < next ||
          (!close && distance > 8) ||
          (recent.get(r.i) ?? 0) > time)
      )
        continue;
      // Avoid playing every incidental clash within a crowded pack.
      if (r.i && other !== p && !cinematic && type !== "line" && distance > 3.3)
        continue;
      const priority = final
        ? 10
        : cinematic
          ? 8
          : !r.i
            ? 6
            : other === p
              ? 4
              : type === "line"
                ? 3
                : 1;
      if (best && best.priority >= priority) continue;
      best = { r, kind, priority, final, close, distance };
    }
    if (!best) return;
    const { r, kind, final, close, distance } = best;
    if (final) concluded = true;
    const key = r.i + "-" + kind;
    const lines = clips[r.i][kind];
    const index = takes.get(key) ?? 0;
    takes.set(key, (index + 1) % lines.length);
    const [offset, duration] = lines[index];
    next = time + duration + 1.3;
    recent.set(r.i, time + 5);
    return {
      rider: r.i,
      kind,
      offset,
      duration,
      final,
      volume: close ? (final ? 0.92 : 0.82) : 0.67 * sm(11, 1, distance),
      pan: !r.i ? 0 : clamp((r.x - p.x) * 0.18, -0.78, 0.78),
    };
  }
  return { choose, reset };
}
