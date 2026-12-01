// Lumen Drift v2 — the rules, and one fixed tick of them.
// Nothing here touches the canvas or the network: paint.js draws the state,
// boot.js feeds it input, and sfx.js sounds the events a tick returns.
//
// A tick is always TICK seconds. The whole run is deterministic from its
// seed: the same seed draws the same shards, mines, comets and seekers, in
// the same order, so ?seed=N replays and the staged screenshots never wobble.
//
// Distances here are compared squared — no square root on the hot path — and
// dead entities are compacted in place instead of filtered into new arrays,
// so a tick allocates almost nothing.
import { ARENA, PALETTE, POINTS, RULES_TUNING, SEEKER_TUNING, SKIFF_TUNING, SPAWN_TUNING, TICK, WAVES } from './tuning.js';
import { createRng } from './rng.js';

// Event flags a tick returns, so the caller can sound them and flip screens.
export const EVENT_PICKUP = 1;
export const EVENT_HIT = 2;
export const EVENT_WAVE = 4;
export const EVENT_OVER = 8;
export const EVENT_WIN = 16;
export const EVENT_POWER = 32;
export const EVENT_PULSE = 64;
export const EVENT_NOVA = 128;

const CIRCLE = Math.PI * 2;

// True when two circles touch; a negative pad forgives near misses.
// Compares squared distances, so no square root is needed.
function overlap(ax, ay, ar, bx, by, br, pad) {
  const dx = ax - bx;
  const dy = ay - by;
  const reach = ar + br + (pad ?? 0);
  return dx * dx + dy * dy < reach * reach;
}

// Drop every entity flagged dead, in place, keeping the survivors in order.
function compact(list) {
  let w = 0;
  for (let i = 0; i < list.length; i += 1) {
    if (!list[i].dead) {
      list[w] = list[i];
      w += 1;
    }
  }
  list.length = w;
  return list;
}

/** A fresh run: skiff centred low, three lights, wave one, score zero. */
export function makeWorld(seed) {
  const sim = { seed, rng: createRng(seed), state: null };
  resetWorld(sim);
  return sim;
}

export function resetWorld(sim) {
  sim.rng = createRng(sim.seed);
  const s = {
    time: 0,
    elapsed: 0,
    score: 0,
    best: 0,
    caught: 0,
    novas: 0,
    combo: 0,
    comboTimer: 0,
    lives: RULES_TUNING.lights,
    wave: 1,
    won: false,
    endless: false,
    over: false,
    shake: 0,
    banner: null,
    bannerTimer: 0,
    skiff: {
      x: SKIFF_TUNING.spawnX,
      y: SKIFF_TUNING.spawnY,
      vx: 0,
      vy: 0,
      angle: -Math.PI / 2,
      mercy: 0,
      shield: false,
      magnet: 0,
      slow: 0,
      pulseIn: 0,
    },
    shards: [],
    mines: [],
    comets: [],
    powers: [],
    seekers: [],
    particles: [],
    floaters: [],
    timers: {
      shard: 0.4,
      mine: 1.8,
      comet: SPAWN_TUNING.cometGap,
      nova: SPAWN_TUNING.novaGap * 0.6,
      power: SPAWN_TUNING.powerGap,
      seeker: SEEKER_TUNING.gapSeconds,
    },
    stars: [],
  };
  sim.state = s;
  for (let i = 0; i < 110; i += 1) {
    s.stars.push({
      x: sim.rng.range(0, ARENA.w),
      y: sim.rng.range(0, ARENA.h),
      size: sim.rng.range(0.6, 2.2),
      twinkle: sim.rng.range(0, CIRCLE),
      speed: sim.rng.range(6, 26),
    });
  }
  // A few shards are already falling when the run opens, so the field is alive.
  for (let i = 0; i < 5; i += 1) {
    addShard(sim, sim.rng.range(120, ARENA.w - 120), sim.rng.range(60, 300));
  }
}

function addShard(sim, x, y, kind) {
  const s = sim.state;
  s.shards.push({
    x,
    y,
    vx: sim.rng.range(-14, 14),
    vy: sim.rng.range(SPAWN_TUNING.shardFallLo, SPAWN_TUNING.shardFallHi) + (s.wave - 1) * SPAWN_TUNING.fallGainPerWave,
    kind: kind || 'shard',
    r: kind === 'nova' ? 13 : 10,
    spin: sim.rng.range(0, CIRCLE),
    spinSpeed: sim.rng.range(1.5, 3.5),
  });
}

function addMine(sim) {
  const s = sim.state;
  if (s.mines.length >= 4 + s.wave) return;
  s.mines.push({
    x: sim.rng.range(50, ARENA.w - 50),
    y: -24,
    vx: sim.rng.range(-26, 26),
    vy: sim.rng.range(SPAWN_TUNING.mineFallLo, SPAWN_TUNING.mineFallHi) + (s.wave - 1) * 12,
    r: 17,
    phase: sim.rng.range(0, CIRCLE),
    sway: sim.rng.range(18, 46),
  });
}

function addComet(sim) {
  const s = sim.state;
  const fromLeft = sim.rng.next() < 0.5;
  s.comets.push({
    x: fromLeft ? -30 : ARENA.w + 30,
    y: sim.rng.range(90, ARENA.h - 120),
    vx: (fromLeft ? 1 : -1) * (420 + s.wave * 30),
    vy: sim.rng.range(-30, 30),
    r: 15,
  });
}

function addPower(sim) {
  const s = sim.state;
  const kind = sim.rng.pick(['shield', 'magnet', 'slow']);
  s.powers.push({
    x: sim.rng.range(60, ARENA.w - 60),
    y: -20,
    vy: 62,
    kind,
    r: 14,
    phase: sim.rng.range(0, CIRCLE),
  });
}

// A seeker slides down the field while drifting toward the skiff's lane:
// slow enough to outrun, but it punishes a pilot who stops watching it.
function addSeeker(sim) {
  const s = sim.state;
  const cap = s.wave >= 5 ? 2 : 1;
  if (s.seekers.length >= cap) return;
  s.seekers.push({
    x: sim.rng.range(80, ARENA.w - 80),
    y: -22,
    vx: 0,
    vy: SEEKER_TUNING.fallSpeed + (s.wave - 1) * SEEKER_TUNING.fallGainPerWave,
    r: SEEKER_TUNING.radius,
    phase: sim.rng.range(0, CIRCLE),
  });
}

// A spray of fading sparks at (x, y). The draws happen in a fixed order,
// so a burst never disturbs the run's deterministic stream.
function sparks(sim, x, y, color, count, speed) {
  const s = sim.state;
  for (let i = 0; i < count; i += 1) {
    const angle = sim.rng.range(0, CIRCLE);
    const push = sim.rng.range(speed * 0.3, speed);
    s.particles.push({
      x,
      y,
      vx: Math.cos(angle) * push,
      vy: Math.sin(angle) * push,
      life: sim.rng.range(0.35, 0.8),
      maxLife: 0.8,
      color,
      size: sim.rng.range(2, 5),
    });
  }
}

function popup(s, x, y, text, color) {
  s.floaters.push({ x, y, text, color, life: 0.9 });
}

// One hit on the skiff: the shield eats it, otherwise a light is lost.
// Returns the events the hit raises (a hit, and game over when it was the
// last light).
function hurtShip(sim) {
  const s = sim.state;
  const ship = s.skiff;
  if (ship.mercy > 0 || s.over) return 0;
  if (ship.shield) {
    ship.shield = false;
    ship.mercy = 1.2;
    s.shake = 0.7;
    sparks(sim, ship.x, ship.y, PALETTE.shield, 22, 260);
    popup(s, ship.x, ship.y - 30, 'SHIELD DOWN', PALETTE.shield);
    return EVENT_HIT;
  }
  s.lives -= 1;
  s.combo = 0;
  s.comboTimer = 0;
  ship.mercy = RULES_TUNING.mercyTime;
  s.shake = 1;
  sparks(sim, ship.x, ship.y, PALETTE.mine, 30, 320);
  if (s.lives <= 0) {
    s.over = true;
    s.shake = 0;
    s.best = Math.max(s.best, s.score);
    return EVENT_HIT | EVENT_OVER;
  }
  return EVENT_HIT;
}

// Shove one hazard away from the skiff, for the pulse blast.
function shove(ship, hazard, reach, power) {
  const dx = hazard.x - ship.x;
  const dy = hazard.y - ship.y;
  const d2 = dx * dx + dy * dy;
  if (d2 >= reach * reach || d2 < 1) return;
  const d = Math.sqrt(d2);
  const push = power * (1 - d / reach) + 160;
  hazard.vx += (dx / d) * push;
  hazard.vy += (dy / d) * push * 0.5;
}

/**
 * One fixed tick. `control` is { x, y } steering in -1..1 plus an optional
 * `steer` pointer target; `pulse` is true on the frame Space is pressed.
 * Returns the events bitmask: pickup, hit, wave, over, win, power, pulse,
 * nova — the caller sounds them and switches screens on win / over.
 */
export function stepWorld(sim, control, pulse) {
  const s = sim.state;
  if (s.over) return 0;
  let events = 0;
  const dt = TICK;
  const decay = (v) => Math.max(0, v - dt);
  s.time += dt;
  s.elapsed += dt;

  // Waves: a new one every WAVES.lengthSeconds; surviving wave 6 wins.
  const wave = Math.floor(s.elapsed / WAVES.lengthSeconds) + 1;
  if (wave !== s.wave) {
    s.wave = wave;
    if (!s.endless && wave >= WAVES.winningWave) {
      s.won = true;
      s.score += POINTS.waveBonus * 5;
      s.best = Math.max(s.best, s.score);
      return EVENT_WIN;
    }
    s.score += POINTS.waveBonus;
    s.banner = `WAVE ${wave}`;
    s.bannerTimer = 2.2;
    events |= EVENT_WAVE;
  }

  const ship = s.skiff;
  const slowFactor = ship.slow > 0 ? 0.45 : 1;

  // Steering: keys thrust, a held pointer pulls toward it instead.
  let ax = control.x * SKIFF_TUNING.thrust;
  let ay = control.y * SKIFF_TUNING.thrust;
  if (control.steer) {
    const dx = control.steer.x - ship.x;
    const dy = control.steer.y - ship.y;
    const d2 = dx * dx + dy * dy;
    if (d2 > 144) {
      const d = Math.sqrt(d2);
      ax += (dx / d) * SKIFF_TUNING.thrust * 1.15;
      ay += (dy / d) * SKIFF_TUNING.thrust * 1.15;
    }
  }
  // Thrust, then drag, in one line each: the same maths as accelerate-then-damp.
  const drag = Math.exp(-SKIFF_TUNING.damping * dt);
  ship.vx = (ship.vx + ax * dt) * drag;
  ship.vy = (ship.vy + ay * dt) * drag;
  const speed = Math.sqrt(ship.vx * ship.vx + ship.vy * ship.vy);
  if (speed > SKIFF_TUNING.topSpeed) {
    ship.vx = (ship.vx / speed) * SKIFF_TUNING.topSpeed;
    ship.vy = (ship.vy / speed) * SKIFF_TUNING.topSpeed;
  }
  ship.x = Math.min(ARENA.w - SKIFF_TUNING.radius, Math.max(SKIFF_TUNING.radius, ship.x + ship.vx * dt));
  ship.y = Math.min(ARENA.h - SKIFF_TUNING.radius, Math.max(SKIFF_TUNING.radius, ship.y + ship.vy * dt));
  if (speed > 40) ship.angle = Math.atan2(ship.vy, ship.vx);
  // A fast skiff leaves a short cyan trail on alternate ticks — fixed
  // offsets from the clock, never a random draw, so the trail cannot
  // shift the run's stream.
  if (speed > 260 && Math.floor(s.time * 60) % 2 === 0) {
    s.particles.push({
      x: ship.x - Math.cos(ship.angle) * 14,
      y: ship.y - Math.sin(ship.angle) * 14,
      vx: -ship.vx * 0.12,
      vy: -ship.vy * 0.12,
      life: 0.32,
      maxLife: 0.32,
      color: PALETTE.skiff,
      size: 3,
    });
  }

  // Pulse: Space shoves mines, comets and seekers away, 4 s cooldown.
  ship.pulseIn = decay(ship.pulseIn);
  if (pulse && ship.pulseIn <= 0) {
    ship.pulseIn = 4;
    events |= EVENT_PULSE;
    sparks(sim, ship.x, ship.y, PALETTE.skiff, 18, 200);
    for (const mine of s.mines) shove(ship, mine, 220, 420);
    for (const comet of s.comets) {
      const dx = comet.x - ship.x;
      const dy = comet.y - ship.y;
      const d2 = dx * dx + dy * dy;
      if (d2 < 220 * 220 && d2 > 1) {
        const d = Math.sqrt(d2);
        comet.vx += (dx / d) * 300;
      }
    }
    for (const seeker of s.seekers) shove(ship, seeker, 220, 420);
  }

  // Countdowns: mercy, powers, the combo chain, the wave banner, the shake.
  ship.mercy = decay(ship.mercy);
  ship.magnet = decay(ship.magnet);
  ship.slow = decay(ship.slow);
  if (s.comboTimer > 0) {
    s.comboTimer = decay(s.comboTimer);
    if (s.comboTimer <= 0) s.combo = 0;
  }
  s.bannerTimer = decay(s.bannerTimer);
  s.shake = Math.max(0, s.shake - dt * 1.6);

  // Spawning, tightened by the wave. The table runs in this order every
  // tick, so the random stream stays in the same order it always was.
  const spawners = [
    { key: 'shard', ready: () => true, gap: () => Math.max(0.22, SPAWN_TUNING.shardGap - (s.wave - 1) * SPAWN_TUNING.shardGapTighten), act: () => {
      addShard(sim, sim.rng.range(40, ARENA.w - 40), -20);
      if (sim.rng.next() < 0.22) {
        const cx = sim.rng.range(120, ARENA.w - 120);
        addShard(sim, cx - 34, -46);
        addShard(sim, cx + 34, -46);
      }
    } },
    { key: 'mine', ready: () => true, gap: () => Math.max(1.1, SPAWN_TUNING.mineGap - (s.wave - 1) * SPAWN_TUNING.mineGapTighten), act: () => addMine(sim) },
    { key: 'comet', ready: () => s.wave >= 2, gap: () => Math.max(4.5, SPAWN_TUNING.cometGap - (s.wave - 2) * 0.5), act: () => addComet(sim) },
    { key: 'nova', ready: () => true, gap: () => SPAWN_TUNING.novaGap, act: () => {
      const cx = sim.rng.range(140, ARENA.w - 140);
      addShard(sim, cx - 26, -24, 'nova');
      addShard(sim, cx, -48, 'nova');
      addShard(sim, cx + 26, -24, 'nova');
    } },
    { key: 'power', ready: () => true, gap: () => SPAWN_TUNING.powerGap, act: () => addPower(sim) },
    { key: 'seeker', ready: () => s.wave >= SEEKER_TUNING.fromWave, gap: () => SEEKER_TUNING.gapSeconds, act: () => addSeeker(sim) },
  ];
  for (const spawner of spawners) {
    if (!spawner.ready()) continue;
    s.timers[spawner.key] -= dt;
    if (s.timers[spawner.key] <= 0) {
      s.timers[spawner.key] = spawner.gap();
      spawner.act();
    }
  }

  // Drift: the starfield scrolls, everything falls (slow halves the pace).
  const fall = dt * slowFactor;
  for (const star of s.stars) {
    star.y += star.speed * fall;
    star.twinkle += dt * 2;
    if (star.y > ARENA.h + 2) {
      star.y = -2;
      star.x = sim.rng.range(0, ARENA.w);
    }
  }
  for (const shard of s.shards) {
    shard.spin += shard.spinSpeed * dt;
    if (ship.magnet > 0) {
      const dx = ship.x - shard.x;
      const dy = ship.y - shard.y;
      const d2 = dx * dx + dy * dy;
      if (d2 < RULES_TUNING.magnetReach * RULES_TUNING.magnetReach && d2 > 1) {
        const d = Math.sqrt(d2);
        const pull = 620 * (1 - d / RULES_TUNING.magnetReach) + 160;
        shard.x += (dx / d) * pull * dt;
        shard.y += (dy / d) * pull * dt;
      }
    }
    shard.x += shard.vx * fall;
    shard.y += shard.vy * fall;
  }
  for (const mine of s.mines) {
    mine.phase += dt * 2;
    // Mines lean toward the skiff's lane: camping one line gets punished.
    const lean = Math.min(1, Math.max(-1, ship.x - mine.x)) * 30 * fall;
    mine.vx = Math.min(95, Math.max(-95, mine.vx + lean));
    mine.x += (mine.vx + Math.sin(mine.phase) * mine.sway) * fall;
    mine.y += mine.vy * fall;
    if (mine.x < 20) mine.x = 20;
    if (mine.x > ARENA.w - 20) mine.x = ARENA.w - 20;
  }
  for (const comet of s.comets) {
    comet.x += comet.vx * fall;
    comet.y += comet.vy * fall;
  }
  for (const seeker of s.seekers) {
    seeker.phase += dt * 2;
    // Seekers slide toward the skiff's lane as they fall.
    const want = ship.x < seeker.x ? -SEEKER_TUNING.chaseSpeed : SEEKER_TUNING.chaseSpeed;
    seeker.vx += (want - seeker.vx) * Math.min(1, 1.6 * dt);
    seeker.x += seeker.vx * fall;
    seeker.y += seeker.vy * fall;
  }
  for (const power of s.powers) {
    power.phase += dt * 3;
    power.y += power.vy * fall;
  }

  // Pickups: shards pay, and a chain inside the window multiplies.
  for (const shard of s.shards) {
    if (shard.y > ARENA.h + 60) {
      shard.dead = true;
      continue;
    }
    if (overlap(ship.x, ship.y, SKIFF_TUNING.radius, shard.x, shard.y, RULES_TUNING.grabReach * 0.55, 0)) {
      shard.dead = true;
      const isNova = shard.kind === 'nova';
      s.caught += 1;
      if (isNova) s.novas += 1;
      s.combo = Math.min(POINTS.chainCap, s.combo + 1);
      s.comboTimer = POINTS.chainWindow;
      const value = (isNova ? POINTS.nova : POINTS.shard) * s.combo;
      s.score += value;
      s.best = Math.max(s.best, s.score);
      sparks(sim, shard.x, shard.y, isNova ? PALETTE.nova : PALETTE.shard, isNova ? 20 : 10, 220);
      popup(s, shard.x, shard.y - 18, `+${value}`, isNova ? PALETTE.nova : PALETTE.shard);
      events |= isNova ? EVENT_NOVA : EVENT_PICKUP;
    }
  }
  compact(s.shards);

  // Power-ups: shield eats one hit, magnet pulls shards 6 s, slow halves
  // falling speed for 4 s.
  for (const power of s.powers) {
    if (power.y > ARENA.h + 40) {
      power.dead = true;
      continue;
    }
    if (overlap(ship.x, ship.y, SKIFF_TUNING.radius, power.x, power.y, power.r, 6)) {
      power.dead = true;
      if (power.kind === 'shield') ship.shield = true;
      if (power.kind === 'magnet') ship.magnet = 6;
      if (power.kind === 'slow') ship.slow = 4;
      sparks(sim, power.x, power.y, PALETTE[power.kind], 16, 240);
      popup(s, power.x, power.y - 18, power.kind.toUpperCase(), PALETTE[power.kind]);
      events |= EVENT_POWER;
    }
  }
  compact(s.powers);

  // Hazards: a mine, a comet or a seeker costs a light (or the shield).
  for (const mine of s.mines) {
    if (mine.y > ARENA.h + 60) {
      mine.dead = true;
      continue;
    }
    if (overlap(ship.x, ship.y, SKIFF_TUNING.radius, mine.x, mine.y, mine.r, -6)) {
      events |= hurtShip(sim);
      mine.dead = true;
      if (s.over) break;
    }
  }
  compact(s.mines);
  if (!s.over) {
    for (const comet of s.comets) {
      if (comet.x < -60 || comet.x > ARENA.w + 60) {
        comet.dead = true;
        continue;
      }
      if (overlap(ship.x, ship.y, SKIFF_TUNING.radius, comet.x, comet.y, comet.r, -4)) {
        events |= hurtShip(sim);
        comet.dead = true;
        if (s.over) break;
      }
    }
    compact(s.comets);
    for (const seeker of s.seekers) {
      if (seeker.y > ARENA.h + 60) {
        seeker.dead = true;
        continue;
      }
      if (overlap(ship.x, ship.y, SKIFF_TUNING.radius, seeker.x, seeker.y, seeker.r, -4)) {
        events |= hurtShip(sim);
        seeker.dead = true;
        if (s.over) break;
      }
    }
    compact(s.seekers);
  }

  // Sparks and score popups fade out.
  for (const particle of s.particles) {
    particle.life -= dt;
    particle.x += particle.vx * dt;
    particle.y += particle.vy * dt;
    particle.vx *= 0.98;
    particle.vy *= 0.98;
  }
  compact(s.particles);
  for (const item of s.floaters) {
    item.life -= dt;
    item.y -= 34 * dt;
  }
  compact(s.floaters);

  return events;
}
