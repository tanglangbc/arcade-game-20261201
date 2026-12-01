// Lumen Drift v2 — everything the eye sees: the field, the skiff, the HUD
// and the five screens. It only reads run state; it never changes it.
//
// Shapes here are data, not hand-written path calls: a polygon is a list of
// points, a disc is a centre and a radius, and two tiny helpers paint them.
// That keeps every sprite a short table instead of twenty canvas calls.
import { ARENA, PALETTE, POINTS, SKIFF_TUNING, WAVES } from './tuning.js';

export const SCREEN_TITLE = 'title';
export const SCREEN_PLAY = 'play';
export const SCREEN_PAUSE = 'pause';
export const SCREEN_OVER = 'over';
export const SCREEN_WIN = 'win';

const CIRCLE = Math.PI * 2;
const FACE = "'Trebuchet MS', 'Segoe UI', system-ui, sans-serif";

// Fill a polygon from a list of [x, y] points, relative to the origin.
function poly(ctx, pts) {
  ctx.beginPath();
  ctx.moveTo(pts[0][0], pts[0][1]);
  for (let i = 1; i < pts.length; i += 1) ctx.lineTo(pts[i][0], pts[i][1]);
  ctx.closePath();
  ctx.fill();
}

// Fill a disc.
function disc(ctx, x, y, r) {
  ctx.beginPath();
  ctx.arc(x, y, r, 0, CIRCLE);
  ctx.fill();
}

// One line of text, with its font, colour and alignment in a single call.
function text(ctx, str, x, y, font, color, align) {
  ctx.font = font;
  ctx.fillStyle = color;
  ctx.textAlign = align || 'center';
  ctx.fillText(str, x, y);
}

// A soft coloured glow, painted as a radial wash.
function halo(ctx, x, y, radius, color) {
  const wash = ctx.createRadialGradient(x, y, 0, x, y, radius);
  wash.addColorStop(0, color);
  wash.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = wash;
  ctx.fillRect(x - radius, y - radius, radius * 2, radius * 2);
}

function sky(ctx, s) {
  const night = ctx.createLinearGradient(0, 0, 0, ARENA.h);
  night.addColorStop(0, PALETTE.skyTop);
  night.addColorStop(1, PALETTE.skyBottom);
  ctx.fillStyle = night;
  ctx.fillRect(0, 0, ARENA.w, ARENA.h);
  halo(ctx, 220, 150, 320, 'rgba(88,60,180,0.20)');
  halo(ctx, 1060, 560, 360, 'rgba(20,120,140,0.16)');
  halo(ctx, 980, 110, 240, 'rgba(180,90,40,0.10)');
  for (const star of s.stars) {
    ctx.globalAlpha = 0.45 + 0.55 * Math.abs(Math.sin(star.twinkle));
    ctx.fillStyle = PALETTE.star;
    ctx.fillRect(star.x, star.y, star.size, star.size);
  }
  ctx.globalAlpha = 1;
}

function diamond(r, squash) {
  return [[0, -r], [r * squash, 0], [0, r], [-r * squash, 0]];
}

// A shard is a spinning diamond; a nova shard is bigger, gold, and wears a halo.
function shardShape(ctx, shard) {
  const isNova = shard.kind === 'nova';
  const color = isNova ? PALETTE.nova : PALETTE.shard;
  const heart = isNova ? PALETTE.novaHeart : PALETTE.shardHeart;
  const r = shard.r;
  ctx.save();
  ctx.translate(shard.x, shard.y);
  if (isNova) {
    ctx.strokeStyle = color;
    ctx.globalAlpha = 0.5 + 0.25 * Math.sin(shard.spin * 2);
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.arc(0, 0, r + 7, 0, CIRCLE);
    ctx.stroke();
    ctx.globalAlpha = 1;
  }
  ctx.rotate(shard.spin);
  ctx.shadowColor = color;
  ctx.shadowBlur = 14;
  ctx.fillStyle = color;
  poly(ctx, diamond(r, 0.72));
  ctx.shadowBlur = 0;
  ctx.fillStyle = heart;
  poly(ctx, diamond(r * 0.45, 0.32));
  ctx.restore();
}

// A mine is a spiked red star that breathes — the spikes say "do not touch".
function mineShape(ctx, mine) {
  const breathe = 1 + 0.12 * Math.sin(mine.phase * 2);
  const pts = [];
  for (let i = 0; i < 16; i += 1) {
    const angle = (i / 16) * CIRCLE;
    const radius = (i % 2 === 0 ? mine.r : mine.r * 0.55) * breathe;
    pts.push([Math.cos(angle) * radius, Math.sin(angle) * radius]);
  }
  ctx.save();
  ctx.translate(mine.x, mine.y);
  ctx.shadowColor = PALETTE.mine;
  ctx.shadowBlur = 16;
  ctx.fillStyle = PALETTE.mine;
  poly(ctx, pts);
  ctx.shadowBlur = 0;
  ctx.fillStyle = PALETTE.mineHeart;
  disc(ctx, 0, 0, mine.r * 0.52);
  ctx.fillStyle = PALETTE.mine;
  disc(ctx, 0, 0, mine.r * 0.2);
  ctx.restore();
}

function seekerShape(ctx, seeker) {
  const wobble = Math.sin(seeker.phase * 2) * 0.2;
  ctx.save();
  ctx.translate(seeker.x, seeker.y);
  ctx.rotate(wobble);
  ctx.shadowColor = PALETTE.seeker;
  ctx.shadowBlur = 14;
  ctx.fillStyle = PALETTE.seeker;
  poly(ctx, [[0, -16], [13, 11], [0, 5], [-13, 11]]);
  ctx.shadowBlur = 0;
  ctx.fillStyle = PALETTE.seekerHeart;
  disc(ctx, 0, -2, 3.5);
  ctx.restore();
}

function cometShape(ctx, comet) {
  ctx.save();
  ctx.shadowColor = PALETTE.comet;
  ctx.shadowBlur = 14;
  ctx.strokeStyle = PALETTE.comet;
  ctx.lineWidth = 5;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(comet.x - comet.vx * 0.09, comet.y - comet.vy * 0.09);
  ctx.lineTo(comet.x, comet.y);
  ctx.stroke();
  ctx.fillStyle = '#ffd9a0';
  disc(ctx, comet.x, comet.y, comet.r * 0.7);
  ctx.restore();
}

// A power-up is a dark coin with a glowing rim and a pictogram inside it.
// The pictograms are small polylines, drawn point to point.
function powerShape(ctx, power) {
  const color = PALETTE[power.kind];
  const bob = Math.sin(power.phase) * 3;
  ctx.save();
  ctx.translate(power.x, power.y + bob);
  ctx.shadowColor = color;
  ctx.shadowBlur = 12;
  ctx.fillStyle = 'rgba(5,8,20,0.85)';
  ctx.strokeStyle = color;
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(0, 0, power.r, 0, CIRCLE);
  ctx.fill();
  ctx.stroke();
  ctx.shadowBlur = 0;
  ctx.strokeStyle = color;
  ctx.lineWidth = 2.5;
  ctx.lineCap = 'round';
  ctx.beginPath();
  if (power.kind === 'shield') {
    ctx.moveTo(0, -7);
    ctx.lineTo(6, -4);
    ctx.lineTo(6, 2);
    ctx.quadraticCurveTo(6, 7, 0, 9);
    ctx.quadraticCurveTo(-6, 7, -6, 2);
    ctx.lineTo(-6, -4);
    ctx.closePath();
  } else if (power.kind === 'magnet') {
    ctx.arc(0, -1, 6, Math.PI, 0);
    ctx.lineTo(6, 5);
    ctx.moveTo(-6, -1);
    ctx.lineTo(-6, 5);
  } else {
    ctx.arc(0, 0, 7, 0, CIRCLE);
    ctx.moveTo(0, 0);
    ctx.lineTo(0, -4);
    ctx.moveTo(0, 0);
    ctx.lineTo(4, 1);
  }
  ctx.stroke();
  ctx.restore();
}

// The skiff: a dart with an engine flame that grows with speed. After a hit
// it blinks while mercy lasts; a shield draws a ring around it.
function skiffShape(ctx, s) {
  const ship = s.skiff;
  const speed = Math.hypot(ship.vx, ship.vy);
  ctx.save();
  ctx.translate(ship.x, ship.y);
  if (ship.mercy > 0 && Math.floor(s.time * 14) % 2 === 0) ctx.globalAlpha = 0.35;
  if (ship.shield) {
    ctx.strokeStyle = PALETTE.shield;
    ctx.globalAlpha = 0.8;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(0, 0, SKIFF_TUNING.radius + 9 + Math.sin(s.time * 5) * 2, 0, CIRCLE);
    ctx.stroke();
    ctx.globalAlpha = 1;
  }
  const flame = 10 + (speed / 460) * 16 + Math.sin(s.time * 31) * 3;
  ctx.rotate(ship.angle);
  ctx.shadowColor = PALETTE.skiff;
  ctx.shadowBlur = 16;
  ctx.fillStyle = '#ff9a3c';
  poly(ctx, [[-12, 5], [-12 - flame, 0], [-12, -5]]);
  ctx.fillStyle = PALETTE.skiff;
  poly(ctx, [[20, 0], [-10, 13], [-5, 0], [-10, -13]]);
  ctx.shadowBlur = 0;
  ctx.fillStyle = PALETTE.skiffMark;
  disc(ctx, 6, 0, 3.5);
  ctx.restore();
}

function sparkLayer(ctx, s) {
  for (const particle of s.particles) {
    ctx.globalAlpha = Math.max(0, particle.life / particle.maxLife);
    ctx.fillStyle = particle.color;
    ctx.fillRect(particle.x - particle.size / 2, particle.y - particle.size / 2, particle.size, particle.size);
  }
  ctx.globalAlpha = 1;
  ctx.font = `bold 17px ${FACE}`;
  ctx.textAlign = 'center';
  for (const item of s.floaters) {
    ctx.globalAlpha = Math.min(1, item.life / 0.5);
    ctx.fillStyle = item.color;
    ctx.fillText(item.text, item.x, item.y);
  }
  ctx.globalAlpha = 1;
}

// A red edge glow while the last light is all that is left.
function dangerGlow(ctx, s) {
  if (s.lives !== 1 || s.over) return;
  const pulse = 0.10 + 0.08 * Math.sin(s.time * 4);
  const edge = ctx.createLinearGradient(0, 0, 0, ARENA.h);
  edge.addColorStop(0, `rgba(255,93,122,${pulse})`);
  edge.addColorStop(0.12, 'rgba(255,93,122,0)');
  edge.addColorStop(0.88, 'rgba(255,93,122,0)');
  edge.addColorStop(1, `rgba(255,93,122,${pulse})`);
  ctx.fillStyle = edge;
  ctx.fillRect(0, 0, ARENA.w, ARENA.h);
}

/** The playfield and everything flying in it — no HUD, no screens. */
export function drawWorld(ctx, run) {
  const s = run.state;
  ctx.save();
  if (s.shake > 0) {
    // A deterministic wobble from the clock, never Math.random: the same
    // seed must draw the same frame, so screenshots stay reproducible.
    const size = s.shake * 7;
    ctx.translate(Math.sin(s.time * 47.3) * size, Math.cos(s.time * 39.1) * size);
  }
  sky(ctx, s);
  for (const shard of s.shards) shardShape(ctx, shard);
  for (const power of s.powers) powerShape(ctx, power);
  for (const mine of s.mines) mineShape(ctx, mine);
  for (const seeker of s.seekers) seekerShape(ctx, seeker);
  for (const comet of s.comets) cometShape(ctx, comet);
  sparkLayer(ctx, s);
  skiffShape(ctx, s);
  ctx.restore();
  dangerGlow(ctx, s);
}

function lightIcons(ctx, lives, maxLives) {
  for (let i = 0; i < maxLives; i += 1) {
    ctx.save();
    ctx.translate(34 + i * 30, 30);
    ctx.rotate(-Math.PI / 2);
    ctx.fillStyle = i < lives ? PALETTE.skiff : 'rgba(140,160,190,0.25)';
    poly(ctx, [[11, 0], [-7, 8], [-3, 0], [-7, -8]]);
    ctx.restore();
  }
}

/** Score at the top, lights in a corner, wave number, wave progress: the HUD. */
export function drawHud(ctx, run) {
  const s = run.state;
  ctx.save();
  ctx.textBaseline = 'alphabetic';
  lightIcons(ctx, s.lives, 3);
  text(ctx, `BEST ${s.best}`, 24, 62, `14px ${FACE}`, PALETTE.inkSoft, 'left');
  // Score, top-centre, big.
  text(ctx, `${s.score}`, ARENA.w / 2, 42, `bold 34px ${FACE}`, PALETTE.ink);
  text(ctx, 'S C O R E', ARENA.w / 2, 62, `13px ${FACE}`, PALETTE.inkSoft);
  if (s.combo > 1) {
    text(ctx, `x${s.combo} COMBO`, ARENA.w / 2, 88, `bold 18px ${FACE}`, PALETTE.nova);
    ctx.fillStyle = 'rgba(255,201,60,0.35)';
    ctx.fillRect(ARENA.w / 2 - 40, 94, 80, 4);
    ctx.fillStyle = PALETTE.nova;
    ctx.fillRect(ARENA.w / 2 - 40, 94, 80 * (s.comboTimer / POINTS.chainWindow), 4);
  }
  // Wave, top-right, with a thin progress bar for the wave now running.
  text(ctx, `WAVE ${s.wave}`, ARENA.w - 24, 40, `bold 24px ${FACE}`, PALETTE.ink, 'right');
  text(ctx, s.endless ? 'ENDLESS' : `SURVIVE TO WAVE ${WAVES.winningWave}`, ARENA.w - 24, 62, `13px ${FACE}`, PALETTE.inkSoft, 'right');
  if (!s.endless && !s.won) {
    const inWave = (s.elapsed % WAVES.lengthSeconds) / WAVES.lengthSeconds;
    ctx.fillStyle = 'rgba(143,168,200,0.35)';
    ctx.fillRect(ARENA.w - 124, 70, 100, 4);
    ctx.fillStyle = PALETTE.skiff;
    ctx.fillRect(ARENA.w - 124, 70, 100 * inWave, 4);
  }
  // Pulse readiness, bottom-left.
  const ready = s.skiff.pulseIn <= 0;
  text(ctx, ready ? 'SPACE — PULSE READY' : `PULSE ${s.skiff.pulseIn.toFixed(1)}s`, 24, ARENA.h - 22, `bold 14px ${FACE}`, ready ? PALETTE.skiff : PALETTE.inkSoft, 'left');
  // Active powers, bottom-right.
  const active = [];
  if (s.skiff.shield) active.push('SHIELD');
  if (s.skiff.magnet > 0) active.push(`MAGNET ${Math.ceil(s.skiff.magnet)}s`);
  if (s.skiff.slow > 0) active.push(`SLOW ${Math.ceil(s.skiff.slow)}s`);
  if (active.length > 0) {
    text(ctx, active.join('   '), ARENA.w - 24, ARENA.h - 22, `bold 14px ${FACE}`, PALETTE.ink, 'right');
  }
  // Wave banner, centre.
  if (s.banner && s.bannerTimer > 0) {
    ctx.globalAlpha = Math.min(1, s.bannerTimer / 0.8);
    ctx.shadowColor = PALETTE.skiff;
    ctx.shadowBlur = 24;
    text(ctx, s.banner, ARENA.w / 2, ARENA.h / 2 - 40, `bold 54px ${FACE}`, PALETTE.ink);
    ctx.shadowBlur = 0;
    ctx.globalAlpha = 1;
  }
  ctx.restore();
}

function veil(ctx, alpha) {
  ctx.fillStyle = `rgba(4,6,16,${alpha})`;
  ctx.fillRect(0, 0, ARENA.w, ARENA.h);
}

export function drawTitle(ctx, run) {
  const s = run.state;
  drawWorld(ctx, run);
  veil(ctx, 0.55);
  text(ctx, 'LUMEN DRIFT', ARENA.w / 2, 218, `bold 84px ${FACE}`, PALETTE.ink);
  ctx.save();
  ctx.shadowColor = PALETTE.shard;
  ctx.shadowBlur = 26;
  text(ctx, 'LUMEN DRIFT', ARENA.w / 2, 218, `bold 84px ${FACE}`, '#d8fbff');
  ctx.restore();
  text(ctx, 'Catch the light. Dodge the void. Chain the glow.', ARENA.w / 2, 268, `22px ${FACE}`, PALETTE.inkSoft);
  text(ctx, 'WASD / ARROWS — fly      HOLD MOUSE — steer', ARENA.w / 2, 348, `18px ${FACE}`, PALETTE.ink);
  text(ctx, 'SPACE — pulse blast pushes mines away      P — pause      M — mute', ARENA.w / 2, 380, `18px ${FACE}`, PALETTE.ink);
  text(ctx, 'Gold nova shards pay 5x — but they drift where the mines are.', ARENA.w / 2, 412, `18px ${FACE}`, PALETTE.inkSoft);
  text(ctx, 'Survive to WAVE 7 to complete the drift. 3 lights. No second chances.', ARENA.w / 2, 444, `18px ${FACE}`, PALETTE.inkSoft);
  text(ctx, 'PRESS ENTER OR CLICK TO FLY', ARENA.w / 2, 540, `bold 26px ${FACE}`, PALETTE.nova);
  if (s.best > 0) text(ctx, `BEST ${s.best}`, ARENA.w / 2, 590, `18px ${FACE}`, PALETTE.inkSoft);
}

export function drawPause(ctx) {
  veil(ctx, 0.6);
  text(ctx, 'PAUSED', ARENA.w / 2, 330, `bold 64px ${FACE}`, PALETTE.ink);
  text(ctx, 'P or ESC — resume      R — restart', ARENA.w / 2, 400, `20px ${FACE}`, PALETTE.inkSoft);
}

export function drawOver(ctx, run, bests) {
  const s = run.state;
  veil(ctx, 0.72);
  text(ctx, 'DRIFT OVER', ARENA.w / 2, 250, `bold 76px ${FACE}`, PALETTE.alarm);
  text(ctx, 'The void took your last light.', ARENA.w / 2, 306, `20px ${FACE}`, PALETTE.inkSoft);
  text(ctx, 'FINAL SCORE', ARENA.w / 2, 396, `16px ${FACE}`, PALETTE.inkSoft);
  text(ctx, `${s.score}`, ARENA.w / 2, 462, `bold 64px ${FACE}`, PALETTE.ink);
  text(ctx, `BEST ${s.best}      WAVE ${s.wave}      SHARDS ${s.caught}`, ARENA.w / 2, 516, `18px ${FACE}`, PALETTE.inkSoft);
  if (bests && bests.length > 0) {
    const top = bests.slice(0, 3).map((row, i) => `${i + 1}. ${row.score} PTS — WAVE ${row.wave}`);
    text(ctx, top.join('      '), ARENA.w / 2, 552, `15px ${FACE}`, PALETTE.inkSoft);
  }
  text(ctx, 'R OR ENTER — FLY AGAIN', ARENA.w / 2, 600, `bold 24px ${FACE}`, PALETTE.nova);
}

export function drawWin(ctx, run) {
  const s = run.state;
  veil(ctx, 0.55);
  text(ctx, 'DRIFT COMPLETE', ARENA.w / 2, 240, `bold 68px ${FACE}`, PALETTE.nova);
  text(ctx, 'You outflew the storm — six waves survived.', ARENA.w / 2, 296, `20px ${FACE}`, PALETTE.inkSoft);
  text(ctx, 'FINAL SCORE', ARENA.w / 2, 386, `16px ${FACE}`, PALETTE.inkSoft);
  text(ctx, `${s.score}`, ARENA.w / 2, 452, `bold 64px ${FACE}`, PALETTE.ink);
  text(ctx, `BEST ${s.best}      SHARDS ${s.caught}`, ARENA.w / 2, 506, `18px ${FACE}`, PALETTE.inkSoft);
  text(ctx, 'ENTER — KEEP DRIFTING (ENDLESS)      R — RESTART', ARENA.w / 2, 590, `bold 22px ${FACE}`, PALETTE.skiff);
}
