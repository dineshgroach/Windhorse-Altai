import { Vector3 } from "three";
const clip = (x, a, b) => Math.max(a, Math.min(x, b));

// Impulses are expressed in the struck rider's axes. A blow above the
// centre of mass turns the chest, a blow below it leads with the hips.
export function impact(r, q, hit, side, heading, serious, thrown) {
  const mount = hit?.surface === "horse",
    kick = hit?.surface === "kick",
    block = hit?.surface === "shield";
  const tool = mount ? "mount" : kick ? "kick" : thrown ? "spear" : "saber";
  const area = hit?.area ?? (mount ? "barrel" : kick ? "ribs" : "chest");
  const p = hit?.local ?? new Vector3(-0.19 * side, 0.36, 0);
  const delta = clip((r.v - q.v) / 8, -1, 1);
  const power =
    (block ? 0.48 : kick ? 1.33 : thrown ? 1.17 : serious ? 1 : 0.69) *
    (1 + Math.abs(delta) * 0.15);
  const forward = clip((q.s - r.s) * 0.34, -0.54, 0.76);
  const dir = new Vector3(
    side,
    kick ? 0.18 : -0.39,
    kick ? -0.07 : -forward - 0.18 * delta,
  );
  if (thrown && hit?.point) {
    const { vx, vy, vz } = hit.point;
    if (Number.isFinite(vx + vy + vz))
      dir.set(
        vx * Math.cos(heading) - vz * Math.sin(heading),
        vy,
        vx * Math.sin(heading) + vz * Math.cos(heading) + q.v,
      );
  } else if (thrown) dir.set(0.19 * side, 0.03, -1);
  dir.normalize();
  const lever = mount
    ? new Vector3(0, -0.32, 0.14)
    : new Vector3(p.x, p.y - 0.195, p.z);
  const torque = lever.cross(dir);
  const reach = mount ? 0.1 : clip(p.y, -0.55, 0.8);
  return {
    area,
    tool,
    side,
    power,
    dir,
    point: p.clone(),
    torque,
    reach,
    block,
    delta,
  };
}

// Underdamped response of the torso, neck and weapon arm. Starting at zero
// displacement keeps the frame before contact continuous with the next.
export function response(r) {
  const a = r.reaction;
  if (!a || !r.reactionTime) return null;
  const t = Math.max(0, 0.74 - r.reactionTime);
  const pulse = (rate, damp, delay = 0) => {
    const u = Math.max(0, t - delay);
    return (
      Math.sin(u * rate) * Math.exp(-u * damp) * Math.min(1, (0.74 - t) * 14)
    );
  };
  const gain = a.power * pulse(18, 8);
  const head = a.power * pulse(24, 10, a.area === "head" ? 0 : 0.038);
  const wrist = a.power * pulse(28, 10, 0.013);
  const high = clip(a.reach + 0.41, 0.22, 1.3);
  const nearArm =
    a.area === "upperArm" || a.area === "forearm" || a.area === "shoulder";
  return {
    roll: gain * (-0.25 * a.dir.x * high + 0.56 * a.torque.z),
    pitch: gain * (0.34 * a.dir.z + 0.69 * a.torque.x - 0.12 * a.dir.y),
    twist: gain * (0.93 * a.torque.y + 0.12 * a.side),
    head: head * a.dir.x * (a.area === "head" ? 0.53 : 0.24),
    wrist: wrist * (nearArm ? 0.245 : 0.091),
    side: a.side,
    shift: gain * a.dir.x * 0.066,
    guard: a.block ? wrist : 0,
  };
}
