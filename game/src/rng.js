// A small seeded random stream, so ?seed=N replays the same run every time.
// One seed always deals the same shards, mines and comets, in the same
// order — that is what makes staged screenshots and balance runs repeatable.
//
// The core is the mulberry32 step: a 32-bit state stirred and read out as a
// float. Nothing here calls Math.random, so the game never draws a number
// the seed cannot explain.
export function createRng(seed) {
  let s = (seed >>> 0) || 1;
  return {
    // A float in [0, 1).
    next() {
      s = (s + 0x6d2b79f5) >>> 0;
      let v = s;
      v = Math.imul(v ^ (v >>> 15), v | 1);
      v ^= v + Math.imul(v ^ (v >>> 7), v | 61);
      return ((v ^ (v >>> 14)) >>> 0) / 4294967296;
    },
    // A float in [low, high).
    range(low, high) {
      return low + this.next() * (high - low);
    },
    // A whole number in [low, high], both ends included.
    int(low, high) {
      return low + Math.floor(this.next() * (high - low + 1));
    },
    // One item of a list, chosen uniformly.
    pick(list) {
      return list[Math.floor(this.next() * list.length)];
    },
  };
}
