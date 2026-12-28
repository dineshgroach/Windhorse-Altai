import { lineOfTravel, traceSurface } from "./src/trail.js";
import { radii } from "./src/ragdoll.js";
import {
  Race,
  L,
  FOREST_START,
  streams,
  contactTime,
  cutDuration,
  barriers,
  biome,
  wet,
  ground,
  ordinal,
} from "./src/game.js";
import assert from "node:assert/strict";
const tick = 1 / 120;
let r = new Race(913),
  p = r.me;
assert.equal(r.rank, 6);
assert.equal(ordinal(3), "3rd");
for (let i = 0; i < 260; i++)
  r.step(tick, { go: true, sprint: true, left: true });
assert(p.v > 10 && p.stam < 100 && p.x < 0);
let energy = p.stam;
for (let i = 0; i < 160; i++) r.step(tick, { go: true, right: true });
assert(p.stam > energy && p.x > -6);
r = new Race(111);
p = r.me;
let q = r.target(p);
assert(q);
q.v = p.v = 16;
r.swing(p, q);
assert.equal(r.hits, 0);
for (let i = 0; i < Math.round(contactTime / tick); i++)
  r.step(tick, { go: true });
assert.equal(r.hits, 1);
assert(q.v < 12 && q.hit > 0 && p.attackFX > 0);
assert.equal(r.events.filter((e) => e.type === "swish").length, 1);
r = new Race(111);
p = r.me;
q = r.target(p);
q.s = p.s + 0.6; // The attacker is riding alongside, within saber reach.
r.swing(q, p);
for (let i = 0; i < 32; i++) r.step(tick, { block: i > 12 });
assert.equal(r.blocks, 1);
assert(p.boost > 0 && p.parry > 0 && q.deflected > 0);
r = new Race(111);
p = r.me;
q = r.target(p);
r.swing(p, q);
q.s += 10;
for (let i = 0; i < 80; i++) r.step(tick, {});
assert.equal(r.hits, 0, "out of reach during contact");
r = new Race(884);
p = r.me;
p.s = barriers[0][0] - 0.02;
p.v = 17;
r.step(tick, { go: true });
assert(p.stun && p.v < 10);
r = new Race(884);
p = r.me;
p.s = barriers[0][0] - 8;
p.v = 16;
for (let j = 0; j < 72; j++) r.step(tick, { go: true, jump: j === 0 });
assert.equal(r.cleared, 1);
r = new Race();
p = r.me;
p.s = L - 0.03;
p.v = 16;
for (let j = 0; j < 120; j++) r.step(tick, { go: true });
assert.equal(p.s, L);
assert(p.finish > 0 && p.finish < tick);
assert(r.done && r.rank === 1 && r.order[0] === p);
r = new Race();
p = r.me;
p.s = L - 0.12;
p.v = 16;
r.riders[1].s = L - 0.02;
r.riders[1].v = 16;
r.step(tick, { go: true });
assert(r.done && r.order[0] === r.riders[1] && r.order[1] === p);
assert.equal(r.rank, 2);
function run(seed, strategy, start = 0) {
  let race = new Race(seed),
    p = race.me,
    regions = new Set(),
    splashes = 0,
    swings = 0;
  for (let rider of race.riders) rider.s += start;
  for (let j = 0; j < 69000 && !race.done; j++) {
    let jump = barriers.some(
      ([s, x, w]) =>
        s > p.s && s - p.s < 0.47 * p.v && Math.abs(p.x - x) < w + 0.49,
    );
    let block = race.riders.some(
      (q) => ((q.wind > 0 && q.wind < 0.38) || q.committed) && q.who === p,
    );
    let k = strategy
      ? {
          go: true,
          sprint: (race.time % 12 < 4.6 && p.stam > 4) || L - p.s < 70,
          jump,
          block,
          attack: !!race.target(p, 4.1),
        }
      : {};
    race.step(tick, k);
    for (let ev of race.events) {
      if (ev.r === p && ev.type === "splash") splashes++;
      if (ev.type === "swish") swings++;
    }
    race.events.length = 0;
    regions.add(biome(p.s));
    assert(Number.isFinite(ground(p.s)));
    assert(Math.abs(p.x) <= 6.45);
  }
  assert(race.done && race.me.finish && !race.me.fall);
  assert(race.order.every((q) => q.hp > 0));
  assert.equal(splashes, streams.filter((w) => w.a > start).length);
  assert.equal(regions.size, start > 0 ? 6 : 9);
  assert(swings > 0);
  console.log(
    "Seed",
    seed,
    strategy ? "active rider" : "coasting",
    race.rank,
    "of",
    race.standings.length,
    "in",
    p.finish.toFixed(2),
    "seconds, hits",
    race.hits,
    "blocks",
    race.blocks,
    "jumps",
    race.cleared,
  );
  return race;
}
const idle = run(913, false);
assert.equal(idle.rank, idle.standings.length);
assert.equal(idle.standings.at(-1), idle.me);
for (let seed of [913, 914, 915]) {
  let race = run(seed, true);
  assert(race.rank <= 3 && race.cleared > 3);
  assert(race.hits > 0);
}
assert(run(916, true, FOREST_START).rank <= 3);
console.log("Race and combat checks passed.");

// Exercise the leg solver at each speed through an entire stride.
const { hoofPose } = await import("./src/models.js");
for (const speed of [0, 4.5, 11.5, 16, 20.35])
  for (const rear of [false, true])
    for (const side of [-1, 1]) {
      let contacts = 0;
      for (let k = 0; k < 240; k++) {
        let t = (k * Math.PI) / 120,
          bob = 0.062 * Math.cos(t + 0.61) - 0.013 * Math.cos(2 * t - 1.25),
          pitch = 0.057 * Math.sin(t + 0.28);
        let pose = hoofPose(t, speed, rear, side, 0, 0, bob, pitch, 0);
        assert(Number.isFinite(pose.upper + pose.lower + pose.stretch));
        assert(pose.stretch > 0 && pose.stretch < 1.38);
        if (pose.contact) contacts++;
        let leap = hoofPose(t, speed, rear, side, 1.47, 0.47, 0.02, 0, 0);
        assert(!leap.contact && Number.isFinite(leap.lower));
      }
      assert(contacts > 20 && contacts < 120);
    }
const route = await import("./src/game.js");
assert.equal(L, 3600);
assert.equal(barriers.length, 39);
assert.deepEqual(
  streams.map((w) => w.b - w.a),
  [8, 15, 40, 52, 55],
);
assert.equal(route.starts.length, 9);
route.starts.forEach((start, index) => {
  assert.equal(biome(start), index);
  const next = barriers.find(([d]) => d > start);
  assert(
    next[0] - start >= 35,
    "Leave room to spot the first rail at every start",
  );
});
const { crowdAt } = await import("./src/audio.js");
const camp = crowdAt(0),
  summit = crowdAt(L, true);
assert.equal(camp.zone, "camp");
assert(camp.singing > 0 && camp.ride < 0.05 && camp.cheers > 0);
assert(crowdAt(68).singing < camp.singing);
assert.deepEqual(crowdAt(130), { zone: null, singing: 0, cheers: 0, ride: 1 });
assert.equal(summit.zone, "summit");
assert(summit.singing > 0 && summit.ride < 0.05 && summit.cheers > 0);
assert(crowdAt(L - 35).singing > crowdAt(L - 60).singing);
assert.equal(crowdAt(L - 76).zone, null);
for (let i = 0; i < route.ends.length; i++) {
  let at = i ? route.ends[i - 1] : 0;
  assert.equal(biome(at), i);
}
for (let s = 0; s <= L; s += 0.5) {
  assert(Math.abs(ground(s) - ground(s + 0.5)) < 0.249);
  for (let x of [-6, -4, 0, 4, 6]) assert(Number.isFinite(route.Y(x, s)));
  assert(Math.abs(lineOfTravel(s)) < 0.71);
  for (const x of [-9, -7, -4, -1.25, 0, 1.25, 4, 7, 9]) {
    const relief = traceSurface(x, s) - route.Y(x, s);
    assert(Math.abs(relief) < (Math.abs(x) <= 4 ? 0.04 : 0.18));
    if (Math.abs(x) > 8) assert.equal(relief, 0);
  }
}
for (let [a, b] of route.crossings)
  assert(Math.abs(ground((a + b) / 2) + 0.83) < 0.002);
assert(ground(L) > 150);
console.log("All nine stages, river depths and hoof movement checks passed.");

for (const w of streams) {
  assert(!wet(w.a - 0.1) && wet(w.middle) && !wet(w.b + 0.1));
  assert(Math.abs(w.level - ground(w.middle) - w.depth) < 0.001);
  assert(!barriers.some(([at]) => at > w.a - 15 && at < w.b + 15));
  for (let x of [-4.7, 0, 4.7]) {
    for (let d = w.a + 0.3; d < w.b; d += 0.5) {
      assert(route.Y(x, d) < w.level);
      assert.equal(traceSurface(x, d), route.Y(x, d));
    }
  }
}
console.log("Both brooks and all three fords match the riding surface.");

const { sampleCut } = await import("./src/combat.js");
for (const direction of [-1, 1]) {
  const pose = new Float32Array(6),
    rest = new Float32Array(6);
  sampleCut(rest, 0, direction);
  sampleCut(pose, cutDuration, direction);
  assert.deepEqual(pose, rest);
  for (let t = 0; t < cutDuration; t += tick) {
    sampleCut(pose, cutDuration - t, direction);
    assert(pose.every(Number.isFinite));
    assert(pose[2] < -0.5, "hand stays forward of the camera");
  }
  sampleCut(pose, cutDuration - contactTime, direction);
  assert(pose[4] * direction < 0, "cut sweeps toward its target");
}
const { shoals } = await import("./src/streams.js");
for (const w of streams) {
  assert(shoals.get(w).length > 0);
  for (const rock of shoals.get(w)) {
    assert(route.bankDistance(w, rock.x, rock.s) >= -1e-6);
    assert(Math.abs(rock.x) > 5, "clear the horse lane");
  }
  for (const x of [-21, -14, -7, 0, 7, 14, 21]) {
    for (const [edge, far] of [
      [w.a, false],
      [w.b, true],
    ]) {
      assert(
        Math.abs(route.Y(x, edge + route.bend(w, x, far)) - w.level) < 1e-5,
        "no gap at waterline",
      );
    }
  }
}
console.log("Saber poses, foam sources and channel edges passed.");

// Footfall positions are integrated at the instant of impact. A renderer
// batching many steps should get precisely the same set of strikes.
function gallop(hz, batch) {
  const sim = new Race(12);
  sim.riders.length = 1;
  const horse = sim.me,
    log = [];
  horse.v = 15.9;
  horse.walk = 0;
  horse.s = 66;
  for (let i = 0; i < hz * 2; i++) {
    sim.step(1 / hz, { go: true });
    if ((i + 1) % batch === 0 || i + 1 === 2 * hz)
      log.push(...sim.events.splice(0).filter((e) => e.type === "hoof"));
  }
  return log;
}
const regular = gallop(120, 1),
  batched = gallop(120, 8),
  coarse = gallop(60, 2);
assert.equal(regular.length, 18);
assert.deepEqual(
  regular.slice(0, 4).map((a) => [a.rear, a.side]),
  [
    [true, -1],
    [true, 1],
    [false, -1],
    [false, 1],
  ],
);
for (const strikes of [batched, coarse]) {
  assert.equal(strikes.length, regular.length);
  for (const [i, e] of strikes.entries()) {
    const a = regular[i];
    assert.equal(e.side, a.side);
    assert.equal(e.rear, a.rear);
    assert(Math.hypot(e.x - a.x, e.s - a.s) < 1e-6);
  }
}
const jumping = new Race(45);
jumping.me.v = 16;
for (let i = 0; i < 140; i++) {
  jumping.step(tick, { go: true, jump: i === 0 });
  if (jumping.me.jump)
    assert(
      !jumping.events.some((e) => e.r === jumping.me && e.type === "hoof"),
    );
}
assert.equal(
  jumping.events.filter((e) => e.r === jumping.me && e.type === "land").length,
  1,
);
assert(jumping.events.some((e) => e.r === jumping.me && e.type === "hoof"));

for (const side of [-1, 1]) {
  const fight = new Race(631),
    defender = fight.me,
    first = fight.riders[1],
    later = fight.riders[2];
  first.x = side * 1.78;
  first.s = defender.s + 0.3;
  later.wind = 0.46;
  later.who = defender;
  fight.swing(first, defender);
  assert.equal(fight.incoming(), first);
  assert(fight.canContact(first, defender));
  for (let i = 0; i < 28; i++) fight.step(tick, { block: true });
  assert.equal(defender.impactSide, side);
  assert.equal(defender.blockedRider, first);
  assert.equal(fight.blocks, 1);
  assert(first.deflected > 0);
  for (let i = 0; i < 42; i++) fight.step(tick, { go: true });
  assert.equal(defender.blockedRider, null);
}
const THREE = await import("three");
const { tracks } = await import("./src/tracks.js");
const scene = new THREE.Scene(),
  marks = tracks(scene);
marks.strike(regular[0]);
marks.strike({ ...regular[1], s: streams[0].middle }, streams[0]);
marks.update(1 / 60, 55, false);
const [mesh, plume] = scene.children;
assert.equal(plume.count, 2);
assert(plume.instanceMatrix.array.every(Number.isFinite));
assert(plume.geometry.attributes.phase.array.every(Number.isFinite));
assert.equal(mesh.count, 2);
assert(mesh.instanceMatrix.array.every(Number.isFinite));
marks.update(0.65, 55, false);
assert.equal(mesh.count, 1);
assert.equal(plume.count, 0);
for (let i = 0; i < 215; i++) marks.strike(regular[0]);
marks.update(1 / 60, 55, false);
assert.equal(plume.count, 192);
marks.update(0, 55, true);
assert.equal(plume.count, 0);
assert.equal(mesh.count, 0);
console.log(
  "Hoof timing, landings, track lifetime and parries on both sides passed.",
);

const { legSkin, barrel, neckShape, skullShape } =
  await import("./src/sculpt.js");
for (const mesh of [barrel, neckShape, skullShape]) {
  mesh.computeBoundingSphere();
  assert(
    Number.isFinite(mesh.boundingSphere.radius) &&
      mesh.boundingSphere.radius > 0,
  );
}
for (const rear of [false, true])
  for (const side of [-1, 1]) {
    const leg = legSkin(rear, side, 0x894623, 2),
      pos = leg.geometry.attributes.position;
    let plants = 0;
    for (let k = 0; k < 64; k++) {
      const p = hoofPose((k * Math.PI) / 32, 16, rear, side, 0, 0, 0, 0, 0);
      const foot = leg.pose(p);
      assert(foot.every(Number.isFinite));
      assert(pos.array.every(Number.isFinite));
      assert(leg.geometry.attributes.normal.array.every(Number.isFinite));
      assert.equal(leg.geometry.attributes.position, pos);
      if (p.contact) {
        plants++;
        assert(Math.abs(foot[1] - 0.067) < 0.01);
      }
    }
    assert(plants > 0);
  }
const { lineup, coats } = await import("./src/riders.js");
const gallery = lineup(),
  playerStart = gallery.race.me.s;
for (let j = 1; j <= 5; j++) {
  gallery.pose.index = j;
  const rider = gallery.race.riders[j];
  assert(coats[j] && rider.name);
  for (let f = 0; f < 300; f++) {
    gallery.advance(1 / 30, true);
    assert(rider.s >= 388 && rider.s <= 495);
  }
  assert(rider.v > 14 && Number.isFinite(rider.walk));
  for (let f = 0; f < 45; f++) gallery.advance(1 / 30, false);
  assert.equal(rider.v, 0);
  const stopped = rider.s;
  gallery.advance(1 / 30, false);
  assert.equal(rider.s, stopped);
}
assert.equal(gallery.race.me.s, playerStart);
console.log(
  "All four leg meshes, hoof contact and the five rider previews passed.",
);

const { aimAngle, turnSpring, tickCost, impactFrame } =
  await import("./src/duel.js");
const closeDuel = (side) => {
  const race = new Race(347);
  const [player, rival] = race.riders;
  for (const r of race.riders) r.s = 390 + r.i * 32;
  rival.s = player.s + 0.25;
  rival.line = 2;
  rival.x = rival.aim = 2.08 * side;
  player.v = rival.v = 15;
  return race;
};
for (const side of [-1, 1]) {
  const fight = closeDuel(side),
    [player, opponent] = fight.riders;
  const spring = turnSpring();
  let angle = 0;
  for (let k = 0; k < 30; k++) {
    fight.step(tick, { go: true, attack: k === 0 });
    // The same opponent stays in frame across the contact tick even after
    // the simulator clears the attack target.
    assert.equal(fight.focus, opponent);
    angle = spring(aimAngle(fight), tick, true, false);
    assert.equal(player.steer, 0);
  }
  assert.equal(fight.hits, 1);
  assert(angle * side > 0.72);
  assert(impactFrame(fight, false) > 0.7);
  assert(tickCost(fight, false) > tick * 2.2);
  assert.equal(impactFrame(fight, true), 0);
  assert.equal(tickCost(fight, true), tick);
  let wallTime = 0;
  while (fight.time - fight.impactAt < 0.17) {
    wallTime += tickCost(fight, false);
    fight.step(tick, { go: true });
  }
  assert(wallTime > 0.2 && wallTime < 0.45);
  assert.equal(tickCost(fight, false), tick);
  for (let i = 0; i < 96; i++) {
    fight.step(tick, { go: true });
    angle = spring(aimAngle(fight), tick, !!fight.focus, false);
  }
  assert(!fight.focus && Math.abs(angle) < 0.002);
  const defense = closeDuel(side),
    [me, enemy, bystander] = defense.riders;
  bystander.x = -side * 1.63;
  bystander.s = me.s;
  assert.equal(defense.target(me), bystander);
  defense.swing(enemy, me);
  for (let k = 0; k < 30; k++) {
    defense.step(tick, { go: true, block: k >= 6 });
    if (k >= 6) assert.equal(defense.focus, enemy);
  }
  assert(aimAngle(defense) * side > 0.75);
  assert.equal(defense.blocks, 1);
  assert(impactFrame(defense, false) > 0.7);
  const first = defense.impactAt;
  defense.highlight(bystander);
  assert.equal(defense.impactAt, first);
  const simple = closeDuel(side);
  simple.step(tick, { block: true });
  assert.equal(simple.focus, simple.riders[1]);
  assert(aimAngle(simple) * side > 0.75);
  assert.equal(impactFrame(simple, false), 0);
}
for (const action of ["attack", "block"]) {
  const empty = new Race(114);
  empty.riders.slice(1).forEach((q) => (q.s = 59));
  empty.step(tick, { [action]: true });
  assert(!empty.focus && !aimAngle(empty));
  assert.equal(aimAngle(empty, 1), 0.95);
  assert(action === "attack" ? empty.me.slash > 0 : empty.me.guard);
  assert.equal(impactFrame(empty, false), 0);
}
for (let s = 1568; s < L - 10; s += 3)
  for (const x of [-72, -16, -5, 0, 5, 18, 72]) {
    assert(Number.isFinite(route.Y(x, s)));
    if (Math.abs(x) < 4.75) assert(Math.abs(route.Y(x, s) - ground(s)) < 0.02);
  }
for (let s of [1666, 1780, 1918, 1988]) {
  const heights = Array.from({ length: 34 }, (_, k) => route.Y(k + 6, s));
  assert(heights.some((y) => y < route.marshLevel));
  assert(heights.some((y) => y > route.marshLevel));
  assert(!wet(s));
}
console.log(
  "Left and right attack, incoming guard priority, empty swings, impact timing, wetland channels and summit terrain passed.",
);

// Damage, elimination and interpolation are independent of frame rate.
const { playback } = await import("./src/duel.js");
const { sliding } = await import("./src/models.js");
for (const side of [-1, 1]) {
  const duel = closeDuel(side);
  const [you, opponent, observer] = duel.riders;
  assert(duel.riders.every((q) => q.hp === 100 && !q.fall));
  opponent.guard = true;
  duel.swing(you, opponent);
  duel.contact(you);
  assert.equal(opponent.hp, 100);
  assert.equal(opponent.wound, 0);
  assert.equal(you.bladeBlood, 0, "shield parry keeps saber clean");
  opponent.guard = false;
  you.stun = 0;
  opponent.x = side * 3.31;
  duel.swing(you, opponent);
  duel.contact(you);
  assert.equal(opponent.hp, 94);
  const firstBlood = you.bladeBlood;
  assert(firstBlood > 0);
  assert.equal(opponent.bladeBlood, 0);
  assert(opponent.wound > 0 && opponent.stains[side > 0 ? 0 : 1] === 6);
  duel.swing(you, opponent);
  duel.contact(you);
  assert.equal(
    opponent.hp,
    94,
    "A repeated contact in the recovery window cannot double-hit",
  );
  opponent.hit = opponent.stun = 0;
  opponent.wind = 0.18;
  duel.swing(you, opponent);
  duel.contact(you);
  assert.equal(opponent.hp, 82);
  assert(you.bladeBlood > firstBlood);
  assert(opponent.wound > 0);
  opponent.x = side * 2;
  opponent.hp = 9;
  opponent.hit = opponent.stun = 0;
  observer.who = opponent;
  observer.wind = 0.72;
  duel.swing(you, opponent);
  duel.contact(you);
  assert.equal(opponent.hp, 0);
  assert.equal(observer.who, null);
  assert(!duel.canContact(you, opponent) && !duel.canContact(opponent, you));
  assert(!duel.target(you) && !duel.focus);
  assert.equal(duel.rank, 5);
  assert.equal(duel.standings.length, 5);
  assert(!duel.standings.includes(opponent));
  const ev = duel.events.findLast((e) => e.type === "hit");
  assert(ev.serious && ev.damage === 9);
  assert.equal(you.bladeBlood, 1);
  assert.equal(new Race(913).me.bladeBlood, 0);
  assert.equal(duel.events.filter((e) => e.type === "fall").length, 1);
  const frames = playback(duel);
  let lastS = you.s;
  for (let k = 0; k < 240; k++) {
    frames.capture();
    duel.step(tick, { go: true });
    const expected = you.s;
    for (const fraction of [0.1, 0.4, 0.7, 1]) {
      const frame = frames.sample(fraction);
      assert(frame.me.s > lastS);
      assert(frame.riders[1].fall.age <= opponent.fall.age + 1e-9);
      lastS = frame.me.s;
    }
    assert.equal(you.s, expected);
  }
  assert.equal(
    duel.events.filter((e) => e.type === "groundHit" && e.r === opponent)
      .length,
    1,
  );
  const distance = sliding(opponent.fall);
  assert(distance > 0 && distance === sliding({ ...opponent.fall, age: 4 }));
  assert.equal(opponent.wound, 0);
  duel.finish(opponent);
  assert(!opponent.finish && !duel.order.includes(opponent));
  duel.finish(you);
  assert.equal(duel.rank, 1);
  assert(!duel.standings.includes(opponent));

  const defeat = closeDuel(side),
    [player, enemy] = defeat.riders;
  player.hp = 12;
  defeat.swing(enemy, player);
  defeat.contact(enemy);
  assert(player.fall && !defeat.done && !defeat.incoming());
  for (let f = 0; f < 210; f++)
    defeat.step(tick, {
      go: true,
      attack: true,
      block: true,
      jump: true,
    });
  assert(defeat.done && !player.finish && !player.guard && !player.slash);
  assert.equal(defeat.rank, 0);
  assert(!defeat.standings.includes(player));
}
const fresh = new Race();
assert.equal(fresh.standings.length, 6);
assert(fresh.riders.every((q) => !q.fall && q.hp === 100));
console.log(
  "Damage, blocks, fall landings, reset, standings and interpolated frames passed.",
);

for (const speed of [9, 11.5, 14.8, 16, 20.35]) {
  const stride = (2 * Math.PI * speed) / (speed * 0.52 + 4.9);
  assert(
    Math.abs(route.stance(speed) * stride - 2 * route.extension(speed)) < 1e-6,
  );
}

// Sphere sweeps use the rider's motion over the same physics step.
const { firstContact, targetPose, launch, positionAt } =
  await import("./src/flight.js");
const { Vector3 } = await import("three");
const zero = { x: 0, y: 0, z: 0 };
const posed = new Race(2).riders[1];
const trace = (pose, part, x, y, z = 1, end = -1) => {
  const m = pose[part].clone().invert();
  const from = new Vector3(x, y, z).applyMatrix4(m);
  const to = new Vector3(x, y, end).applyMatrix4(m);
  return firstContact(from, to, pose, pose);
};
for (const s of [46, 342, 1687, 2150, 3090]) {
  for (const lift of [0, 0.35, 0.67, 1]) {
    Object.assign(posed, {
      s,
      blocking: lift,
      v: 16,
      walk: s * 0.08,
      side: 1.3,
    });
    const pose = targetPose(posed);
    for (const x of [-0.31, 0, 0.31])
      assert.equal(trace(pose, "shield", x, 0, 0.44, -0.1).part, "shield");
    assert.equal(trace(pose, "rider", 0, 0.72).part, "rider");
    assert.equal(trace(pose, "horse", 0, 1.14, 1.6).part, "horse");
    assert.equal(trace(pose, "horse", 0.86, 1.14).part, null);
    const [hoofX, hoofY] = pose.limbs.horse.at(-1);
    assert.equal(trace(pose, "horse", hoofX, hoofY, 2, -2).part, "horse");
    assert.equal(trace(pose, "horse", 0, 0.18, 2, -2).part, null);
    if (lift === 0) assert.equal(trace(pose, "rider", 0, 0.31).part, "shield");
    if (lift === 1) assert.equal(trace(pose, "rider", 0, 0.31).part, "rider");
  }
}
const moving = new Race().riders[1];
const before = targetPose({ ...moving, x: -1 }),
  after = targetPose({ ...moving, x: 1 });
const tip = new Vector3(0, 0, 0.06).applyMatrix4(
  targetPose({ ...moving, x: 0 })
    .shield.clone()
    .invert(),
);
assert.equal(firstContact(tip, tip, before, after).part, "shield");
assert.equal(launch(zero, zero, zero), null);
const flight = launch(zero, { x: 0, y: 0, z: -1 }, { ...zero, z: -12 });
assert.equal(flight.vz, -44);
assert(positionAt(flight, 0.5).y < flight.y);

for (const hit of [true, false]) {
  const race = new Race(347);
  race.riders.length = 2;
  const [you, rival] = race.riders;
  you.s = 428;
  rival.s = 436;
  you.v = rival.v = 15;
  rival.x = rival.aim = 1.3;
  race.bot = (r) => {
    r.guard = true;
  };
  assert(!you.spent && !race.projectile);
  race.step(tick, { go: true, aim: true });
  assert(you.aiming);
  race.step(tick, { go: true, aim: true });
  assert(!you.spent && !you.aiming);
  race.step(tick, { go: true, aim: true });
  race.step(tick, { go: true, block: true });
  assert(!you.aiming && you.guard && !you.spent);
  race.step(tick, { go: true });
  for (let i = 0; i < 65; i++)
    race.step(tick, { go: true, aim: i === 0, aimX: 0.05 });
  assert(you.draw === 1 && you.aiming);
  const aim = hit
    ? {
        x: route.path(rival.s) - route.path(you.s) + 0.73 * (rival.x - you.x),
        y: ground(rival.s) + 1.91 - ground(you.s) - 2.507,
        z: you.s - rival.s - 0.169,
      }
    : { x: 1, y: -0.35, z: -1 };
  race.step(tick, { go: true, fire: aim, attack: true });
  assert(you.cast > 0 && !you.slash && !you.spent);
  for (let i = 0; i < 28; i++) race.step(tick, { go: true, block: i === 2 });
  assert(you.spent && race.projectile);
  for (let i = 0; i < 260; i++)
    race.step(tick, { go: true, aim: i === 121, fire: aim });
  assert(!race.projectile && !you.aiming && you.spent);
  assert.equal(race.events.filter((e) => e.type === "throw").length, 1);
  assert.equal(
    race.events.filter((e) => e.type === "miss").length,
    hit ? 0 : 1,
  );
  assert.equal(race.spearHit, hit ? rival : null);
  assert.equal(rival.hp, hit ? 0 : 100);
  assert.equal(race.standings.includes(rival), !hit);
  if (hit) {
    assert(rival.fall.fromGuard);
    assert.deepEqual(rival.stains, [100, 0]);
    assert.equal(
      race.events.filter((e) => e.type === "hit" && e.thrown).length,
      1,
    );
  }
  race.step(tick, { go: true, attack: true });
  assert(you.slash > 0, "The saber returns after the throw");
  you.s = L - 0.01;
  race.step(tick, { go: true });
  assert(race.done && you.finish > 0);
}

const { injuryUniform, updateInjury } = await import("./src/wounds.js");
const marked = closeDuel(1),
  armor = injuryUniform();
const [attacker, wounded] = marked.riders;
for (const d of [1, 1, -1]) {
  wounded.x = 2 * d;
  marked.swing(attacker, wounded);
  marked.contact(attacker);
  wounded.wound = wounded.stun = wounded.hit = 0;
  updateInjury(armor, wounded);
  assert.equal(wounded.stains[0] + wounded.stains[1], 100 - wounded.hp);
}
assert.deepEqual(armor.value.toArray(), [0.24, 0.12]);
wounded.guard = true;
marked.swing(attacker, wounded);
marked.contact(attacker);
updateInjury(armor, wounded);
assert.deepEqual(armor.value.toArray(), [0.24, 0.12]);
updateInjury(armor, new Race().riders[1]);
assert.deepEqual(armor.value.toArray(), [0, 0]);
console.log(
  "Spear aim, stow, blocked targets, misses, single use, saber recovery and cumulative wound checks passed.",
);

const { runout } = await import("./src/duel.js");
const finalRace = new Race();
finalRace.me.s = L - 0.005;
finalRace.me.v = 15;
const finalFilm = playback(finalRace);
finalFilm.capture();
finalRace.step(tick, { go: true });
const crossing = finalFilm.sample(1);
for (const t of [0, 0.1, 0.6, 1.25, 1.75, 1.81]) {
  const after = runout(crossing.me, t);
  assert.equal(after.i, 0);
  assert.equal(after.finish, finalRace.me.finish);
  assert.equal(after.stains, finalRace.me.stains);
  assert(Number.isFinite(after.s) && after.s >= L && after.v >= 0);
  assert.equal(finalRace.me.s, L);
  if (t >= 1.75) assert.equal(after.v, 0);
}

// Check the shot from each side in wall time as well as simulation time.
const { shotFrame, raceSpeed } = await import("./src/duel.js");
const { followAction, deflection } = await import("./src/cinema.js");
const { landingPose } = await import("./src/models.js");
function prepareThrow(side) {
  const sim = new Race(347);
  const [you, rival] = sim.riders;
  sim.riders.length = 2;
  you.s = 428;
  rival.s = 436;
  you.v = rival.v = 15;
  rival.x = rival.aim = side * 1.3;
  rival.line = 8;
  rival.cd = 6;
  for (let i = 0; i < 60; i++) sim.step(tick, { go: true, aim: i === 0 });
  return sim;
}
for (const side of [-1, 1])
  for (const surface of ["horse", "shield"]) {
    const sim = prepareThrow(side);
    const [you, rival] = sim.riders;
    const shield = surface === "shield";
    const ray = {
      x: route.path(rival.s) - route.path(you.s) + 0.73 * (rival.x - you.x),
      y: ground(rival.s) + (shield ? 1.8 : 1.02) - ground(you.s) - 2.507,
      z: you.s - rival.s - 0.169,
    };
    let bounced = false,
      prev = 0;
    for (let i = 0; i < 250; i++) {
      sim.step(tick, { go: true, aimX: side * 0.12, fire: i ? null : ray });
      const shot = shotFrame(sim);
      if (shot?.c.rebound) {
        bounced = true;
        assert.equal(rival.blocking, 0);
        assert(!rival.parry);
      }
      if (shot?.back > 0) {
        assert(shot.back >= prev);
        prev = shot.back;
      }
    }
    assert(prev > 0.98 && you.spent && !sim.cue && !sim.projectile);
    assert.equal(raceSpeed(sim, false), 1);
    assert.equal(bounced, shield);
    assert.equal(
      sim.events.filter((e) => e.type === "deflect").length,
      shield ? 1 : 0,
    );
    assert.equal(sim.hits, shield ? 0 : 1);
    assert.equal(rival.hp, shield ? 100 : 0);
    assert(sim.spearHit === (shield ? null : rival));
    assert.deepEqual(rival.stains, [0, 0]);
    assert.equal(
      sim.events.filter((e) => e.type === "horseGround").length,
      shield ? 0 : 1,
    );
    if (!shield) {
      assert(rival.fall.mountHit);
      assert.equal(rival.v, 0);
      assert(!sim.standings.includes(rival));
      assert(
        sim.events.findIndex((e) => e.type === "horseGround") <
          sim.events.findIndex((e) => e.type === "groundHit"),
      );
      const last = route.fallenMount(rival.fall);
      assert(Math.abs(last.bank) > 1.2);
      assert.deepEqual(last, route.fallenMount({ ...rival.fall, age: 3.0 }));
      const rider = landingPose(rival.fall);
      assert(Math.hypot(last.x - rider.x, last.s - rider.s) > 1.8);
    }
  }
function throwStudy(side, miss = false, skip = false) {
  const sim = prepareThrow(side);
  const [you, rival] = sim.riders;
  const ray = {
    x:
      route.path(rival.s) -
      route.path(you.s) +
      0.73 * (rival.x - you.x) +
      (miss ? side * 0.98 : 0),
    y: ground(rival.s) + (miss ? 1.91 : 2.15) - ground(you.s) - 2.507,
    z: you.s - rival.s - 0.169,
  };
  let casting = 0,
    flying = 0,
    unseated = 0,
    grounded = 0,
    exited = false,
    passed = false;
  const film = playback(sim);
  for (let i = 0; i < 296; i++) {
    film.capture();
    sim.step(tick, {
      go: true,
      aimX: side * 0.12,
      fire: i ? null : ray,
      skipShot: skip && i === 30,
    });
    const delta = tickCost(sim, false);
    const frame = film.sample(0.5);
    assert.equal(tickCost(sim, true), tick);
    assert.equal(shotFrame(frame, true), null);
    const motion = shotFrame(frame);
    if (motion?.c.pass) passed = true;
    if (!motion?.external) {
      if (flying > 0) exited = true;
      continue;
    }
    assert(!exited, "The same action must not trigger a second cut");
    assert(raceSpeed(sim, false) < 1);
    for (const width of [1, 16 / 9]) {
      const pose = followAction(motion, frame, width);
      assert(pose.eye.distanceTo(pose.focus) > 1.8);
      assert(pose.eye.toArray().every(Number.isFinite));
    }
    if (!motion.c.down) {
      if (motion.c.cast && !motion.c.launch) casting += delta;
      else flying += delta;
      continue;
    }
    const f = frame.riders[1].fall;
    assert(f?.thrown && motion.c.point);
    assert(!f.mountHit && !f.horseLand);
    assert.equal(route.fallenMount(f), null);
    const dart = deflection(motion.c, f);
    assert(Math.abs(dart.direction.length() - 1) < 1e-6);
    assert(dart.center.toArray().every(Number.isFinite));
    unseated += delta;
    if (f.age > route.landingTime(f)) grounded += delta;
  }
  assert(you.spent && sim.me.s > 455);
  assert.equal(sim.cue, null);
  assert.equal(raceSpeed(sim, false), 1);
  assert.equal(!!sim.spearHit, !miss);
  assert(!sim.events.some((e) => e.type === "horseGround"));
  assert.equal(
    sim.events.filter((e) => e.type === "groundHit").length,
    miss ? 0 : 1,
  );
  assert(casting > 0.15 && casting < 0.32, "show the thrower before release");
  if (skip) {
    assert(unseated === 0 && flying < 0.4);
  } else if (miss) {
    assert(passed && flying > 0.35 && unseated === 0);
  } else {
    assert(
      flying > 0.28 && grounded > 0.2 && unseated > 0.85 && unseated < 1.33,
    );
  }
  return casting + flying + unseated;
}
for (const side of [-1, 1]) {
  const hit = throwStudy(side);
  const miss = throwStudy(side, true);
  assert(miss < hit && hit < 2);
  throwStudy(side, false, true);
  const race = closeDuel(side),
    [you, victim, attacker] = race.riders;
  victim.hp = 12;
  attacker.s = victim.s;
  attacker.x = victim.x + 1.9 * side;
  race.swing(attacker, victim);
  race.contact(attacker);
  assert.equal(race.cue.down, victim.i);
  for (let i = 0; i < 20; i++) race.step(tick, { go: true });
  assert(shotFrame(race)?.external && raceSpeed(race) < 0.7);
  race.step(tick, { go: true, skipShot: true });
  for (let i = 0; i < 26; i++) race.step(tick, { go: true });
  assert(!race.cue && raceSpeed(race) === 1);
}
for (const start of [324, 655, 1698, 2280, 2680, 3291]) {
  for (const side of [-1, 1]) {
    const sim = new Race(111);
    const [player, rival] = sim.riders;
    Object.assign(rival, { s: start, v: 17, x: side * 2 });
    sim.damage(player, rival, 100, true, side, true);
    const f = rival.fall;
    assert(f.land > 0.2 && f.land < 1.4);
    const at = (age) => landingPose({ ...f, age });
    const touch = at(f.land);
    // The shoulder, helmet or hip may arrive first. Test all contact
    // volumes against the terrain instead of a fixed pelvis height.
    const clearance = (pt, i) =>
      pt.y - route.Y(pt.x - route.path(-pt.z), -pt.z) - radii[i];
    const points = f.ragdoll.sample(f.land);
    assert(f.ragdoll.landingBone >= 0 && f.ragdoll.landingBone <= 6);
    assert(
      Math.abs(
        clearance(points[f.ragdoll.landingBone], f.ragdoll.landingBone),
      ) < 0.008,
    );
    for (let k = 0; k < 185; k++) {
      const nodes = f.ragdoll.sample(k / 120);
      assert(nodes.every((pt, i) => clearance(pt, i) > -0.001));
      for (const d of [0, 1]) {
        for (const [a, b] of [
          [5 + d, 7 + d],
          [7 + d, 9 + d],
          [3 + d, 11 + d],
          [11 + d, 13 + d],
        ]) {
          const length = nodes[a].distanceTo(nodes[b]);
          assert(
            Math.abs(length - points[a].distanceTo(points[b])) < 0.037,
            "constrained limb",
          );
        }
      }
    }
    assert(Math.abs(at(f.land - 0.0001).y - touch.y) < 0.003);
    assert(Math.abs(at(f.land + 0.0001).y - touch.y) < 0.003);
    const settled = at(f.land + 1);
    assert.deepEqual(settled, at(f.land + 2));
    const resting = f.ragdoll.sample(f.land + 1);
    assert(resting.filter((p, i) => clearance(p, i) < 0.012).length >= 3);
    assert(Math.abs(clearance(resting[0], 0)) < 0.105);
    assert.equal(
      sliding({ ...f, age: f.land + 0.8 }),
      sliding({ ...f, age: f.land + 2 }),
    );
  }
}
console.log(
  "Back shield, moving hooves, horse impacts, camera blend, terrain contact and crowd cues passed.",
);
for (const vertical of [-3, 0, 3]) {
  const f = {
    age: 0,
    speed: 16,
    start: 428,
    lane: 1,
    heading: route.yaw(428),
    height: 0.7,
    side: 1,
    vertical,
  };
  const land = route.landingTime(f);
  const a = landingPose({ ...f, age: land - 0.0001 }),
    b = landingPose({ ...f, age: land });
  assert(Math.abs(a.y - b.y) < 0.003);
  assert.deepEqual(
    landingPose({ ...f, age: land + 1 }),
    landingPose({ ...f, age: land + 3 }),
  );
}
assert.equal(new Race().difficulty, "medium");
assert.equal(new Race(22, "unknown").difficulty, "medium");
function challenge(level) {
  let defended = 0;
  for (let i = 0; i < 100; i++) {
    const sim = new Race(701 + i * 487, level);
    const [you, rival] = sim.riders;
    sim.riders.length = 2;
    rival.x = rival.aim = 1.88;
    rival.s = you.s + 0.16;
    rival.line = 4;
    you.v = rival.v = 15;
    sim.swing(you, rival);
    for (let j = 0; j < 29; j++) sim.step(tick, { go: true });
    assert([88, 100].includes(rival.hp));
    if (rival.parry) defended++;
  }
  return defended;
}
const reads = ["low", "medium", "high"].map(challenge);
assert(reads[0] < reads[1] && reads[1] < reads[2]);
console.log("Timed guards in 100 identical openings per difficulty", reads);
console.log(
  "Flight, near miss, landing, nearby rival falls, skip, reduced motion and return to speed passed.",
);

// Verify skeletal constraints on both sides, from soft rein contact to
// extreme cross-body cuts and stirrup release.
const { armChain, legChain } = await import("./src/human.js");
const { upperArm, elbowToGrip } = await import("./src/mount.js");
const pointOf = (bone) => bone.getWorldPosition(new THREE.Vector3());
for (const side of [-1, 1]) {
  const torso = new THREE.Group(),
    arm = armChain(torso, side);
  const leg = legChain(torso, side);
  const spine = new THREE.Group();
  for (let k = 0; k <= 60; k++) {
    const t = k / 60;
    const grip = new THREE.Vector3(
      side * (0.35 - 0.9 * t),
      0.2 + 0.19 * Math.sin(t * 6),
      -0.61 * t,
    );
    const rotation = new THREE.Quaternion();
    arm.pose(grip, t, t * 6, rotation, t);
    assert(
      arm.wrist.isBone &&
        arm.elbow.parent === arm.shoulder &&
        arm.wrist.parent === arm.elbow,
    );
    assert(pointOf(arm.wrist).distanceTo(grip) < 1e-6);
    assert(
      Math.abs(
        pointOf(arm.shoulder).distanceTo(pointOf(arm.elbow)) - upperArm,
      ) < 1e-6,
    );
    assert(Math.abs(pointOf(arm.elbow).distanceTo(grip) - elbowToGrip) < 1e-6);
    spine.position.set(0.04 * side * t, 1.478 + 0.02 * Math.sin(k), -0.063);
    const release = Math.max(0, 2 * t - 1);
    leg.pose(spine, release, 0.75, 0.4, 0.21, 0.6, 0.03);
    assert(
      Math.abs(
        pointOf(leg.hip).distanceTo(pointOf(leg.knee)) -
          leg.rest.distanceTo(leg.bent),
      ) < 1e-6,
    );
    assert(
      Math.abs(
        pointOf(leg.knee).distanceTo(pointOf(leg.ankle)) -
          leg.bent.distanceTo(leg.iron),
      ) < 1e-6,
    );
    if (!release) assert(pointOf(leg.ankle).distanceTo(leg.iron) < 1e-6);
  }
}
const { trailObstacle, obstacleKind } = await import("./src/obstacles.js");
const types = new Set();
for (const [s, x, w] of barriers) {
  const geo = trailObstacle(s, x, w);
  types.add(obstacleKind(s));
  geo.computeBoundingBox();
  const { min, max } = geo.boundingBox;
  assert(
    Math.abs(min.x + 0.73 * w) < 1e-5 && Math.abs(max.x - 0.73 * w) < 1e-5,
  );
  const vertices = geo.attributes.position;
  let top = -Infinity;
  for (let i = 0; i < vertices.count; i++) {
    const lane = route.path(s) + x * 0.73 + vertices.getX(i);
    const z = s - vertices.getZ(i);
    top = Math.max(
      top,
      vertices.getY(i) +
        route.Y(0.73 * x, s) -
        route.Y(lane - route.path(z), z),
    );
  }
  assert(Math.abs(top - 0.67) < 1e-4);
  assert(geo.attributes.normal.array.every(Number.isFinite));
  assert(["bark", "stones"].includes(geo.userData.obstacle));
  geo.dispose();
}
assert.equal(types.size, 8);
const { voiceDirector } = await import("./src/voices.js");
const director = voiceDirector();
const exchange = new Race(818);
const [me, altan, saran] = exchange.riders;
Object.assign(altan, { x: 2, s: 1 });
Object.assign(saran, { x: -2, s: 1 });
const action = (type, r, other, time) =>
  director.choose([{ type, r, other }], exchange, time);
const hit = action("hit", altan, me, 0.1);
assert(hit.pan > 0 && hit.kind === "hit");
assert.equal(action("block", me, saran, 0.2), undefined);
const block = action("deflect", saran, me, 5);
assert(block.pan < 0 && block.kind === "block");
assert.notEqual(action("hit", altan, me, 9).offset, hit.offset);
assert.equal(action("hit", exchange.riders[4], me, 20), undefined);
altan.s = 48;
assert.equal(action("block", altan, me, 23), undefined);
exchange.finish(me);
assert.equal(action("line", me, null, 24).kind, "win");
assert.equal(action("line", me, null, 24.3), undefined);
director.reset();
assert.equal(
  director.choose([{ type: "defeat", r: me }], exchange, 0, true).kind,
  "loss",
);
director.reset();
const runnerUp = new Race(101);
runnerUp.finish(runnerUp.riders[1]);
runnerUp.finish(runnerUp.me);
assert.equal(director.choose(runnerUp.events, runnerUp, 0).kind, "loss");
console.log(
  "Mounted skeleton, paired falls, 39 natural obstacles and Mongolian voice triggers passed.",
);

// A stamina-funded kick has its own contact window and one fixed target.
for (const side of [-1, 1]) {
  const paired = () => {
    const sim = closeDuel(side);
    const [p, q] = sim.riders;
    q.s = p.s;
    q.x = q.aim = 1.71 * side;
    q.cd = 6;
    return sim;
  };
  for (const invalid of [
    "far",
    "ahead",
    "behind",
    "spent",
    "guard",
    "jump",
    "over",
    "down",
    "windup",
    "stun",
  ]) {
    const sim = paired(),
      [p, q] = sim.riders;
    if (invalid === "far") q.x = side * 4;
    if (invalid === "ahead") q.s += 1.8;
    if (invalid === "behind") q.s -= 1.8;
    if (invalid === "spent") p.stam = route.kickCost - 1;
    if (invalid === "guard") p.guard = true;
    if (invalid === "jump") p.jump = 0.8;
    if (invalid === "over") q.finish = 2;
    if (invalid === "down") q.fall = {};
    if (invalid === "windup") p.aiming = true;
    if (invalid === "stun") p.stun = 0.2;
    const before = p.stam;
    assert(!sim.kickTarget(), invalid);
    sim.startKick();
    assert(!p.kick && !sim.cue && p.stam === before);
  }
  for (const skip of [false, true]) {
    const sim = paired(),
      [p, q] = sim.riders;
    p.stam = route.kickCost;
    assert.equal(sim.kickTarget().side, side);
    let onScreen = 0;
    const film = playback(sim);
    for (let i = 0; i < 212; i++) {
      film.capture();
      sim.step(tick, {
        go: true,
        kick: i === 0 || i === 2,
        skipShot: skip && i === 10,
      });
      const sample = film.sample(0.5),
        shot = shotFrame(sample);
      if (i < 27) assert(!q.fall && p.stam === 0);
      if (shot?.external) {
        assert(shot.c.kick && shot.c.target === q.i);
        assert(!skip || i < 20);
        for (const aspect of [1, 16 / 9]) {
          const angle = followAction(shot, sample, aspect);
          assert(angle.eye.toArray().every(Number.isFinite));
          assert(angle.eye.distanceTo(angle.focus) > 2.9);
        }
        onScreen += tickCost(sim, false);
      }
      assert(shotFrame(sample, true) === null && raceSpeed(sim, true) === 1);
    }
    assert(!sim.cue && !p.kick && !sim.spearHit && !p.spent);
    assert(skip ? onScreen < 0.28 : onScreen > 1 && onScreen < 1.78);
    assert(q.fall?.kicked && !q.fall.mountHit && !q.fall.thrown);
    assert(q.s > q.fall.start && !q.hp && !sim.standings.includes(q));
    assert(q.stains.every((x) => x === 0) && !q.lastWound);
    assert.equal(sim.hits, 1);
    for (const type of ["kick", "hit", "fall", "groundHit"])
      assert.equal(sim.events.filter((e) => e.type === type).length, 1);
    assert.equal(raceSpeed(sim, false), 1);
  }
  const dodge = paired(),
    [p, q, other] = dodge.riders;
  dodge.step(tick, { kick: true, go: true });
  q.s += 4;
  other.s = p.s;
  other.x = 1.6 * side;
  for (let i = 0; i < 100; i++) dodge.step(tick, { go: true });
  assert(
    !q.fall && !other.fall && dodge.events.some((e) => e.type === "kickMiss"),
  );
  const early = prepareThrow(side);
  for (let i = 0; i < 50; i++) {
    early.step(tick, {
      go: true,
      fire: i ? null : { x: 0, y: 0.1, z: -1 },
      skipShot: i === 6,
    });
    if (i > 17) assert(!early.cue);
  }
  assert(early.me.spent && early.projectile);
  const base = new THREE.Group(),
    spine = new THREE.Group();
  spine.position.set(0, 1.478, -0.063);
  const boot = legChain(base, side),
    support = legChain(base, -side);
  for (let i = 0; i < 81; i++) {
    const u = Math.sin((Math.PI * i) / 80),
      shift = 0.2 * u * side,
      sink = 0.083 * u;
    base.position.set(shift, -sink, 0);
    const motion = {
      side,
      dx: 1.25 * side,
      dz: -0.09,
      shift,
      sink,
      lift: Math.min(1, 1.8 * u),
      drive: u ** 4,
    };
    for (const chain of [boot, support]) {
      chain.pose(spine, 0, 0, 0, 0, 0, 0, motion);
      assert(
        Math.abs(
          pointOf(chain.hip).distanceTo(pointOf(chain.knee)) -
            chain.rest.distanceTo(chain.bent),
        ) < 1e-6,
      );
      assert(
        Math.abs(
          pointOf(chain.knee).distanceTo(pointOf(chain.ankle)) -
            chain.bent.distanceTo(chain.iron),
        ) < 1e-6,
      );
    }
    assert(pointOf(support.ankle).distanceTo(support.iron) < 1e-6);
    if (i === 40)
      assert(pointOf(boot.ankle).y > 1.65 && pointOf(boot.ankle).x * side > 1);
  }
}
console.log(
  "Side kicks, evasion, stamina, boot support, camera duration and early skips passed.",
);

// A long shot may land after its flight camera has already returned.
{
  const race = closeDuel(-1),
    q = race.riders[1];
  race.damage(race.me, q, q.hp, true, -1, true, { surface: "rider" });
  assert(race.cue.cast && !race.cue.launch);
  let shown = 0;
  for (let i = 0; i < 190; i++) {
    race.step(tick, { go: true });
    const frame = shotFrame(race);
    if (!frame?.external) continue;
    const shot = followAction(frame, race, 16 / 9);
    assert(shot.eye.distanceTo(shot.focus) > 1.8);
    shown += tickCost(race, false);
  }
  assert(shown > 0.75 && shown < 1.38 && !race.cue);
  const instant = prepareThrow(-1);
  instant.step(tick, { fire: { x: 0, y: 0.13, z: -1 } });
  instant.step(tick, { skipShot: true });
  assert(!instant.cue);
  for (let i = 0; i < 30; i++) instant.step(tick);
  assert(!instant.cue && instant.me.spent);
}

// Compare identical passes while varying only the incoming contact.
{
  const { impact, response } = await import("./src/impact.js");
  const { bladeContact } = await import("./src/game.js");
  const { meleeContact } = await import("./src/flight.js");
  const [a, b] = new Race(815).riders;
  Object.assign(a, { v: 15, s: 402, x: 0 });
  Object.assign(b, { v: 15, s: 402, x: 2 });
  const strike = (area, y, d, surface = "rider") =>
    impact(
      a,
      b,
      { surface, area, local: new Vector3(-0.19 * d, y, 0) },
      d,
      0,
      true,
      false,
    );
  const react = (hit, time = 0.074) =>
    response({ reaction: hit, reactionTime: 0.74 - time });
  const high = strike("head", 0.72, 1),
    low = strike("hip", 0, 1);
  assert(high.torque.z * low.torque.z < 0);
  assert.equal(react(high, 0).wrist, 0);
  assert.equal(react(low, 0.74), null);
  assert(Math.abs(react(high).roll) > Math.abs(react(low).roll));
  assert(
    Math.abs(react(high).roll + react(strike("head", 0.72, -1)).roll) < 1e-6,
  );
  assert(react(strike("forearm", 0.4, 1)).wrist > react(high).wrist);
  assert(react(strike("shield", 0.4, 1, "shield")).guard > 0);
  assert.equal(react(high).guard, 0);
  const scene = new Race(152);
  const [you, other] = scene.riders;
  Object.assign(you, { x: 0, s: 420, v: 14 });
  Object.assign(other, { x: 1.8, s: 420, v: 14 });
  scene.swing(you, other);
  you.slash = cutDuration - contactTime;
  const hit = meleeContact(you, other, 1);
  scene.contact(you);
  assert(bladeContact(you).distanceTo(hit.point) < 1e-6);
  you.s += 0.25;
  assert(Math.abs(bladeContact(you).z - hit.point.z + 0.25) < 1e-6);
  you.slash = 0;
  assert.equal(bladeContact(you), null);
  assert.equal(other.reaction.area, hit.area);
  assert.equal(other.reaction.tool, "saber");
  assert(other.woundSites[0] && !other.woundSites[1]);
  assert(!other.fall && other.hp > 0);
}
{
  const poses = new Map();
  let count = 0;
  for (const s of [324, 655, 1698, 2280, 2680, 3291])
    for (const side of [-1, 1])
      for (const v of [5, 11, 18]) {
        for (const [weapon, area, y, dx] of [
          ["spear", "head", 0.7, 0],
          ["spear", "forearm", 0.15, 0.36],
          ["kick", "upperArm", 0.28, 0.29],
          ["saber", "hip", 0.041, 0.2],
          ["mount", "barrel", 1, 0.12],
          ["spear", "foot", -0.59, 0.39],
        ]) {
          const race = new Race(111),
            [a, b] = race.riders;
          Object.assign(b, {
            s,
            v,
            x: side * 2,
            walk: s * 0.12,
            side: Math.sin(s) * 2,
          });
          Object.assign(a, { s: s - 0.7, v: 16 });
          const mount = weapon === "mount";
          const surface = mount
            ? "horse"
            : weapon === "kick"
              ? "kick"
              : "rider";
          race.damage(a, b, 100, true, side, weapon === "spear" || mount, {
            surface,
            area,
            local: new Vector3(-side * dx, y, 0.05),
            point: { vx: 4 * side, vy: -1.4, vz: -47 },
          });
          const f = b.fall,
            doll = f.ragdoll;
          assert.equal(a.bladeBlood > 0, weapon === "saber");
          assert.equal(b.bladeBlood, 0);
          assert.equal(doll.hit.tool, weapon);
          assert.equal(doll.hit.area, area);
          assert.equal(f.mountHit, mount);
          assert(doll.first > 0 && doll.first <= f.land && f.land < 1.2);
          assert(Number.isFinite(doll.impactSpeed));
          const early = doll.sample(0.18),
            end = doll.sample(f.land + 1.1);
          assert.deepEqual(
            early,
            doll.sample(0.18),
            "pose lookup is order independent",
          );
          const h = (node) =>
            node.y - route.Y(node.x - route.path(-node.z), -node.z);
          assert(end.every((p, i) => h(p) > radii[i] - 0.001));
          assert(
            h(end[0]) < 0.37 && h(end[2]) < 0.48,
            "settled pelvis and helmet",
          );
          assert(Math.max(h(end[13]), h(end[14])) < 0.6, "boots have dropped");
          if (s === 324 && side === 1 && v === 18) poses.set(area, early);
          count++;
        }
      }
  assert(poses.get("head")[2].distanceTo(poses.get("foot")[2]) > 0.03);
  assert(poses.get("upperArm")[0].distanceTo(poses.get("hip")[0]) > 0.03);
  console.log(
    count,
    "directional falls passed across six terrain samples, both sides, three speeds and six strike locations.",
  );
}
