// Lumen Drift v2 — every number that sets the feel of the game in one place.
// These values are the ones playtesting proved: a careful pilot wins, a
// careless one dies. Change one number here and the whole game shifts, so
// tune here and nowhere else.

// The playfield is fixed at 1280x720; the canvas is scaled to fit the window.
export const ARENA = { w: 1280, h: 720 };

// One simulation tick is a sixtieth of a second, always.
export const TICK = 1 / 60;

// The light-skiff the player flies: how hard it accelerates, how fast it
// can go, how quickly it bleeds speed, and where a run begins.
export const SKIFF_TUNING = {
  radius: 16,
  thrust: 2600,
  topSpeed: 460,
  damping: 3.2,
  spawnX: 640,
  spawnY: 560,
};

// Scoring. Catching shards quickly in a row builds a multiplier, capped at x5;
// a gold nova shard is worth five shards, and clearing a wave pays a bonus.
export const POINTS = {
  shard: 10,
  nova: 50,
  waveBonus: 100,
  chainWindow: 2.2,
  chainCap: 5,
};

// A wave lasts 25 seconds. Survive six of them — reach wave 7 — and the
// drift is complete.
export const WAVES = { lengthSeconds: 25, winningWave: 7 };

// Three lights, two seconds of mercy after a hit, and the reach of pickups.
export const RULES_TUNING = {
  lights: 3,
  mercyTime: 2.0,
  grabReach: 30,
  magnetReach: 220,
};

// Spawn pacing. Each wave tightens the intervals a little, and everything
// falls a little faster, so wave 6 feels much busier than wave 1.
export const SPAWN_TUNING = {
  shardGap: 0.55,
  shardGapTighten: 0.035,
  mineGap: 1.9,
  mineGapTighten: 0.14,
  cometGap: 7.0,
  novaGap: 14.0,
  powerGap: 17.0,
  shardFallLo: 90,
  shardFallHi: 150,
  fallGainPerWave: 14,
  mineFallLo: 100,
  mineFallHi: 175,
};

// Seekers: violet hunters that slide toward the skiff's lane from wave 3.
// Slow enough to outrun, but they punish a pilot who stops watching them.
export const SEEKER_TUNING = {
  radius: 13,
  fromWave: 3,
  gapSeconds: 16,
  fallSpeed: 70,
  fallGainPerWave: 4,
  chaseSpeed: 55,
};
export const PALETTE = {
  skyTop: '#0b1030',
  skyBottom: '#05060f',
  star: '#cfe4ff',
  shard: '#37e6ff',
  shardHeart: '#eafcff',
  nova: '#ffc93c',
  novaHeart: '#fff3c4',
  mine: '#ff4d6d',
  mineHeart: '#2b0a12',
  comet: '#ff9a3c',
  seeker: '#c07dff',
  seekerHeart: '#efe0ff',
  skiff: '#8ef7ff',
  skiffMark: '#ffffff',
  shield: '#6ef3ff',
  magnet: '#b78cff',
  slow: '#7dffb0',
  ink: '#eaf6ff',
  inkSoft: '#8fa8c8',
  alarm: '#ff5d7a',
};
