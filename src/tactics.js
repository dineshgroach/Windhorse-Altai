// Perception, planning and commitment. A difficulty change never alters
// sword reach, impact damage, invulnerability or a horse's maximum speed.
export const levels = {
  low: {
    reaction: 0.191,
    read: 0.22,
    prepare: 1.04,
    reset: 4.8,
    plan: 2.9,
    lead: 0,
    parry: 0.16,
    jump: 0.74,
    reserve: 47,
  },
  medium: {
    reaction: 0.135,
    read: 0.61,
    prepare: 0.79,
    reset: 3.6,
    plan: 1.83,
    lead: 0.47,
    parry: 0.45,
    jump: 0.91,
    reserve: 34,
  },
  high: {
    reaction: 0.096,
    read: 0.78,
    prepare: 0.57,
    reset: 2.73,
    plan: 1.13,
    lead: 0.83,
    parry: 0.74,
    jump: 0.987,
    reserve: 24,
  },
};
export const levelName = (value) =>
  Object.hasOwn(levels, value) ? value : "medium";
const limit = (x, a, b) => Math.max(a, Math.min(b, x));
function rival(r, q) {
  return r !== q && !q.finish && !q.fall;
}
function opening(race, r, m) {
  let best = null,
    score = -Infinity;
  for (const q of race.riders) {
    if (
      !rival(r, q) ||
      (q.i && (r.duelCD > 0 || (r.hp < 36 && m.lead))) ||
      q.h > 1.1 ||
      q.s < r.s - 1.85 ||
      race.dist(r, q) > 3.85
    )
      continue;
    const dt = m.lead * (m.prepare + 0.225);
    const gap = q.s - r.s + (q.v - r.v) * dt;
    const span = Math.abs(q.x - r.x + (q.side - r.side) * dt * 0.6);
    if (gap < -2 || gap > 4.32 || span > 4.18) continue;
    if (m.lead > 0.6 && q.guard && !r.boost) continue;
    const value =
      4 -
      Math.hypot(0.83 * gap, span) +
      m.lead *
        ((q.wind || q.committed ? 1.5 : 0) +
          (q.hp <= 12 ? 2 : 0) +
          (!q.i ? 0.53 : 0) -
          (q.guard ? 2.3 : 0) -
          (q.hit > m.prepare ? 2 : 0));
    if (value > score) {
      best = q;
      score = value;
    }
  }
  return score > -0.28 ? best : null;
}
// Start exactly one reaction clock for each observed attack. A failed
// read cannot be rerolled on every physics step.
function defense(race, r, m, dt) {
  r.cover = Math.max(0, r.cover - dt);
  if (r.stun || r.slash) {
    r.cover = 0;
    return false;
  }
  let attack = null,
    soon = Infinity;
  for (const q of race.riders) {
    if (
      !rival(r, q) ||
      q.who !== r ||
      q.stun ||
      (!q.wind && !q.committed) ||
      race.dist(q, r) > 4.35
    )
      continue;
    const delay = q.wind || 0;
    if (delay < soon) {
      attack = q;
      soon = delay;
    }
  }
  if (!attack) r.seen = null;
  else if (attack !== r.seen || attack.swingId !== r.seenSwing) {
    r.seen = attack;
    r.seenSwing = attack.swingId;
    r.respond =
      r.think() < m.read
        ? race.time + m.reaction + 0.127 * r.think()
        : Infinity;
    r.breakWind = r.think() < m.parry;
  }
  if (
    attack &&
    race.time >= r.respond &&
    soon < 0.16 &&
    (!r.wind || r.breakWind)
  ) {
    r.cover = 0.15;
    if (r.wind) {
      r.who = null;
      r.wind = 0;
    }
  }
  return r.cover > 0;
}
export function planBot(race, r, dt, barriers, L) {
  const m = levels[race.difficulty],
    roll = r.think;
  if ((r.line -= dt) <= 0) {
    r.line = m.plan * (0.73 + roll() * 0.73);
    r.aim = (roll() - 0.5) * 10.7;
    const p = race.me;
    // Wounded leaders protect a clear lane. Cross to the opposite side
    // if the nearest pursuer has been matching their line.
    const protect = r.hp <= 36 && m.lead > 0 && roll() < m.lead;
    if (protect) {
      const danger = race.riders
        .filter((q) => rival(r, q) && Math.abs(q.s - r.s) < 8)
        .sort((a, b) => race.dist(a, r) - race.dist(b, r))[0];
      if (danger)
        r.aim = limit(r.x + Math.sign(r.x - danger.x || 1) * 3.9, -5.3, 5.3);
    } else if (
      rival(r, p) &&
      Math.abs(p.s - r.s) < 7 &&
      roll() < 0.28 + 0.39 * m.lead
    ) {
      // Find an open flank rather than piling up behind the player's mount.
      let side = Math.sign(r.x - p.x || 1);
      if (m.lead && Math.abs(p.x + side * 2.05) > 5.65) side = -side;
      r.aim = limit(p.x + side * (1.87 + roll() * 0.38), -5.6, 5.6);
    }
    r.dodge = roll();
    const gap = p.s - r.s;
    r.energy =
      r.stam > m.reserve &&
      (protect ||
        roll() < 0.39 ||
        (m.lead && gap > 3 && gap < 14) ||
        (m.lead > 0.6 && gap > 14));
  }
  if (r.stun && r.wind) {
    r.wind = 0;
    r.who = null;
  }
  const covered = defense(race, r, m, dt);
  r.guard = covered && !r.stun && !r.slash;
  if (!r.cd && !r.wind && !r.guard && !r.stun && !r.slash && r.s < L - 3) {
    const q = opening(race, r, m);
    if (q) {
      r.wind = m.prepare * (r.boost ? 0.7 : 1);
      r.prepTime = r.wind;
      r.swingId++;
      r.who = q;
      r.sign = q.x > r.x ? 1 : -1;
      race.emit("threat", r, q);
    }
  }
  let dest = r.aim;
  if (r.wind) {
    const q = r.who;
    if (!q || !rival(r, q) || r.stun || race.dist(q, r) > 5.6) {
      r.wind = 0;
      r.who = null;
      r.cd = Math.max(0.43, r.cd);
    } else {
      const intercept = limit(
        q.x + q.side * Math.min(r.wind, 0.42) - r.sign * 1.85,
        -5.6,
        5.6,
      );
      dest += (intercept - dest) * m.lead;
      if ((r.wind -= dt) <= 0) {
        if (
          m.lead > 0.6 &&
          (q.guard || !race.canContact(r, q)) &&
          roll() < 0.58
        ) {
          // A guarded or lost target makes an experienced opponent abort.
          r.wind = 0;
          r.who = null;
          r.cd = 0.34;
          r.line = 0;
        } else race.swing(r, q);
      }
    }
  }
  for (const [s, x, w] of barriers) {
    const d = s - r.s;
    if (d <= 0 || d > 32) continue;
    const eta = d / Math.max(4, r.v);
    const lane = r.x + r.side * Math.min(0.24, eta) * m.lead;
    if (
      Math.abs(x - lane) < w + 0.61 &&
      eta < 0.5 &&
      eta > 0.28 &&
      r.dodge < m.jump
    )
      race.leap(r);
    if (Math.abs(x - dest) < w + 0.6 && r.dodge > m.jump - 0.38) {
      const a = x - w - 1,
        b = x + w + 1;
      dest = limit(Math.abs(r.x - a) < Math.abs(r.x - b) ? a : b, -5.78, 5.78);
    }
    break;
  }
  for (const q of race.riders)
    if (rival(r, q) && Math.abs(q.s - r.s) < 4.5 && Math.abs(q.x - r.x) < 1.55)
      dest += (r.x > q.x ? 1 : -1) * 1.6;
  r.steer = limit((dest - r.x) * 0.75, -0.82, 0.82);
  if (!r.stam) r.energy = false;
  if (r.stam > 15 && r.s > L - 100) r.energy = true;
}
