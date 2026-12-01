// Lumen Drift v2: the loop, the screens and the wiring. It owns the canvas,
// the clock and the screen table (title, play, pause, over, win); the rules
// live in engine.js, the drawing in paint.js, the sound in sfx.js.
//
// Each screen is one row of a table — a paint step and a tick step — so the
// frame loop never branches on the screen name itself.
//
// Query strings: ?seed=N replays one deterministic run; ?shot=start|play|
// wave|end stages one screenshot scene and freezes it.
import { ARENA, TICK } from './tuning.js';
import { makeControls } from './controls.js';
import { makeSound } from './sfx.js';
import { EVENT_HIT, EVENT_NOVA, EVENT_OVER, EVENT_PICKUP, EVENT_POWER, EVENT_PULSE, EVENT_WAVE, EVENT_WIN, makeWorld, resetWorld, stepWorld } from './engine.js';
import { SCREEN_OVER, SCREEN_PAUSE, SCREEN_PLAY, SCREEN_TITLE, SCREEN_WIN, drawHud, drawOver, drawPause, drawTitle, drawWin, drawWorld } from './paint.js';
import { stageShot } from './staging.js';

const canvas = document.getElementById('game');
const status = document.getElementById('status');
const context = canvas.getContext('2d');
canvas.width = ARENA.w;
canvas.height = ARENA.h;

const params = new URLSearchParams(window.location.search);
const seed = Number.parseInt(params.get('seed') || '1', 10) || 1;
const shot = params.get('shot');

const keys = makeControls(canvas);
const sfx = makeSound();
const run = makeWorld(seed);
// Best score across restarts in this page session; the run resets it.
let best = 0;

// Best runs ever on this machine, kept in local storage (top five by score).
const BESTS_KEY = 'lumen-drift-bests';
function loadBests() {
  try {
    const raw = window.localStorage.getItem(BESTS_KEY);
    const list = raw ? JSON.parse(raw) : [];
    return Array.isArray(list) ? list.filter((row) => typeof row.score === 'number').slice(0, 5) : [];
  } catch {
    return [];
  }
}
let bests = loadBests();
function saveBest() {
  const row = { score: run.state.score, wave: run.state.wave, caught: run.state.caught, at: Date.now() };
  bests = [...bests, row].sort((a, b) => b.score - a.score).slice(0, 5);
  try {
    window.localStorage.setItem(BESTS_KEY, JSON.stringify(bests));
  } catch {
    // Storage is a bonus: a run without it still counts.
  }
}

// Test hook, only with ?debug=1: lets an automated playtest read the run
// and drive it. Never active in normal play.
if (params.get('debug') === '1') {
  window.__lumen = { world: run, screen: () => screen, stepWorld, stageShot, resetWorld, makeWorld };
}

let screen = SCREEN_TITLE;

function fit() {
  const scale = Math.min(window.innerWidth / ARENA.w, window.innerHeight / ARENA.h);
  canvas.style.width = `${Math.floor(ARENA.w * scale)}px`;
  canvas.style.height = `${Math.floor(ARENA.h * scale)}px`;
}
window.addEventListener('resize', fit);
fit();

function say(text) {
  if (status) status.textContent = text;
}

function soundEvents(events) {
  const s = run.state;
  if (events & EVENT_PICKUP) sfx.pickup(s.combo);
  if (events & EVENT_NOVA) sfx.nova();
  if (events & EVENT_HIT) sfx.hit();
  if (events & EVENT_WAVE) sfx.wave();
  if (events & EVENT_POWER) sfx.power();
  if (events & EVENT_PULSE) sfx.pulse();
  if (events & EVENT_WIN) sfx.win();
  if (events & EVENT_OVER) sfx.over();
}

function beginRun() {
  resetWorld(run);
  run.state.best = best;
  screen = SCREEN_PLAY;
  keys.clearTaps();
  sfx.unlock();
  say('Flying. Catch the light, dodge the void mines.');
}

function finishRun(won) {
  best = Math.max(best, run.state.score);
  run.state.best = best;
  saveBest();
  screen = won ? SCREEN_WIN : SCREEN_OVER;
  keys.clearTaps();
  say(won ? `Drift complete. Final score ${run.state.score}.` : `Drift over. Final score ${run.state.score}. Press R to fly again.`);
}

function paintField() {
  drawWorld(context, run);
  drawHud(context, run);
}

let debt = 0;
function tickPlay(elapsed) {
  debt += elapsed;
  let steps = 0;
  while (debt >= TICK && steps < 5) {
    const pointer = keys.pointer();
    const control = keys.pointerDown() && pointer
      ? { x: 0, y: 0, steer: pointer }
      : { ...keys.axis(), steer: null };
    const events = stepWorld(run, control, keys.consume('Space'));
    soundEvents(events);
    if (events & EVENT_WIN) {
      finishRun(true);
      debt = 0;
      return;
    }
    if (events & EVENT_OVER) {
      finishRun(false);
      debt = 0;
      return;
    }
    if (keys.consume('KeyP') || keys.consume('Escape')) {
      screen = SCREEN_PAUSE;
      keys.clearTaps();
      debt = 0;
      return;
    }
    debt -= TICK;
    steps += 1;
  }
  if (steps === 5) debt = 0;
}

// One row per screen: how it draws, and what one frame does in it.
const screens = {
  [SCREEN_TITLE]: {
    paint: () => drawTitle(context, run),
    tick: () => {
      // The title drifts: shards fall behind the menu, the skiff cannot die.
      run.state.skiff.mercy = 999;
      stepWorld(run, { x: 0, y: 0, steer: null }, false);
      if (keys.consume('Enter') || keys.consume('Space') || keys.consume('Pointer')) beginRun();
    },
  },
  [SCREEN_PLAY]: {
    paint: paintField,
    tick: tickPlay,
  },
  [SCREEN_PAUSE]: {
    paint: () => { paintField(); drawPause(context); },
    tick: () => {
      if (keys.consume('KeyP') || keys.consume('Escape') || keys.consume('Enter')) {
        screen = SCREEN_PLAY;
        keys.clearTaps();
      } else if (keys.consume('KeyR')) {
        beginRun();
      }
    },
  },
  [SCREEN_OVER]: {
    paint: () => { paintField(); drawOver(context, run, bests); },
    tick: () => {
      if (keys.consume('KeyR') || keys.consume('Enter') || keys.consume('Pointer')) beginRun();
    },
  },
  [SCREEN_WIN]: {
    paint: () => { paintField(); drawWin(context, run); },
    tick: () => {
      if (keys.consume('Enter')) {
        run.state.won = false;
        run.state.endless = true;
        screen = SCREEN_PLAY;
        keys.clearTaps();
        say('Endless drift. How long can you last?');
      } else if (keys.consume('KeyR')) {
        beginRun();
      }
    },
  },
};

// A staged screenshot: freeze the run on the scene, draw it once.
if (shot) {
  const staged = stageShot(shot, run);
  screen = staged.screen;
  if (screen === SCREEN_OVER) say(`Drift over. Final score ${run.state.score}.`);
  if (screen === SCREEN_TITLE) say('Lumen Drift. Press Enter to fly.');
  context.clearRect(0, 0, ARENA.w, ARENA.h);
  screens[screen].paint();
} else {
  // Live play: fixed ticks, render every frame.
  let last = performance.now();
  function frame(now) {
    const elapsed = Math.min(0.25, (now - last) / 1000);
    last = now;
    if (keys.consume('KeyM')) sfx.toggleMute();
    screens[screen].tick(elapsed);
    context.clearRect(0, 0, ARENA.w, ARENA.h);
    screens[screen].paint();
    requestAnimationFrame(frame);
  }
  say('Lumen Drift. Press Enter to fly.');
  requestAnimationFrame(frame);
}
