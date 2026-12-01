// The screenshot scenes behind ?shot=start|play|wave|end. Each one plays the
// real rules forward from a fresh run for a fixed number of ticks, steered by
// an autopilot that aims ahead of the nearest shard — where the shard will
// be by the time the skiff gets there — while keeping clear of mines,
// comets and seekers. The frame is what a short game really looks like, and
// the same seed always gives the same frame.
import { ARENA, TICK } from './tuning.js';
import { EVENT_OVER, resetWorld, stepWorld } from './engine.js';
import { SCREEN_OVER, SCREEN_PLAY, SCREEN_TITLE } from './paint.js';

const TITLE_SECONDS = 5;
const PLAY_SECONDS = 26;
const WAVE_SECONDS = 80;
const END_LIMIT_SECONDS = 600;

// Aim at a shard's future position: where it will be when the skiff arrives.
function intercept(ship, shard) {
  const dx = shard.x - ship.x;
  const dy = shard.y - ship.y;
  const gap = Math.sqrt(dx * dx + dy * dy) || 1;
  const eta = gap / 460;
  return { x: shard.x + shard.vx * eta, y: shard.y + shard.vy * eta, gap };
}

/** Where the pilot wants to fly: the nearest shard, pushed off nearby hazards. */
function autopilot(s, careful) {
  const ship = s.skiff;
  let target = null;
  let targetScore = Infinity;
  for (const shard of s.shards) {
    const aim = intercept(ship, shard);
    const score = aim.gap + (shard.kind === 'nova' ? -60 : 0);
    if (score < targetScore) {
      targetScore = score;
      target = aim;
    }
  }
  let dx = 0;
  let dy = 0;
  if (target) {
    dx = target.x - ship.x;
    dy = target.y - ship.y;
    const len = Math.sqrt(dx * dx + dy * dy) || 1;
    dx /= len;
    dy /= len;
  }
  if (careful) {
    const pushOff = (list, radius, weight) => {
      for (const hazard of list) {
        const ox = ship.x - hazard.x;
        const oy = ship.y - hazard.y;
        const d = Math.sqrt(ox * ox + oy * oy);
        if (d < radius && d > 1) {
          const push = weight * (1 - d / radius);
          dx += (ox / d) * push;
          dy += (oy / d) * push;
        }
      }
    };
    pushOff(s.mines, 180, 2.4);
    pushOff(s.comets, 220, 2.0);
    pushOff(s.seekers, 200, 2.2);
    // Stay off the walls: the field's edges are a trap when a hazard closes in.
    if (ship.x < 90) dx += (90 - ship.x) / 90;
    if (ship.x > ARENA.w - 90) dx -= (ship.x - (ARENA.w - 90)) / 90;
    if (ship.y < 80) dy += (80 - ship.y) / 80;
    if (ship.y > ARENA.h - 80) dy -= (ship.y - (ARENA.h - 80)) / 80;
  }
  const len = Math.sqrt(dx * dx + dy * dy) || 1;
  return { x: dx / len, y: dy / len, steer: null };
}

function simulate(run, seconds, careful) {
  const ticks = Math.round(seconds / TICK);
  for (let i = 0; i < ticks; i += 1) {
    const control = autopilot(run.state, careful);
    const events = stepWorld(run, control, false);
    if (events & EVENT_OVER) return true;
  }
  return run.state.over;
}

/**
 * Set `run` to the named scene (start, play, wave or end; any other name
 * is start) and return the screen to draw over it.
 */
export function stageShot(name, run) {
  resetWorld(run);
  if (name !== 'play' && name !== 'wave' && name !== 'end') {
    const ticks = Math.round(TITLE_SECONDS / TICK);
    for (let i = 0; i < ticks; i += 1) {
      stepWorld(run, { x: 0, y: 0, steer: null }, false);
    }
    return { screen: SCREEN_TITLE, best: 0 };
  }
  if (name === 'wave') {
    simulate(run, WAVE_SECONDS, true);
    return { screen: run.state.over ? SCREEN_OVER : SCREEN_PLAY, best: run.state.score };
  }
  if (name === 'end') {
    simulate(run, END_LIMIT_SECONDS, false);
    return { screen: SCREEN_OVER, best: run.state.score };
  }
  simulate(run, PLAY_SECONDS, true);
  return { screen: run.state.over ? SCREEN_OVER : SCREEN_PLAY, best: run.state.score };
}
