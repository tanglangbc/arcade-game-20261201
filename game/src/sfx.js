// Synthesised sound effects: one tiny WebAudio helper, no audio files.
// The context is created on the first user gesture, so the title screen
// stays silent until the player starts; muted with M.
//
// Every jingle is a table: [frequency, delay, length] rows, played in order
// by one small scheduler, so a new sound is a new row, not a new function.
export function makeSound() {
  let ac = null;
  let silent = false;
  let bus = null;

  function ready() {
    if (ac) {
      if (ac.state === 'suspended') ac.resume();
      return true;
    }
    try {
      const AudioContext = window.AudioContext || window.webkitAudioContext;
      if (!AudioContext) return false;
      ac = new AudioContext();
      bus = ac.createGain();
      bus.gain.value = 0.2;
      bus.connect(ac.destination);
      return true;
    } catch {
      return false;
    }
  }

  // One short synthesised note: an oscillator through a decaying gain.
  function blip(freq, dur, type, vol, slideTo) {
    if (silent || !ready()) return;
    try {
      const now = ac.currentTime;
      const osc = ac.createOscillator();
      const gain = ac.createGain();
      osc.type = type;
      osc.frequency.setValueAtTime(freq, now);
      if (slideTo) osc.frequency.exponentialRampToValueAtTime(Math.max(20, slideTo), now + dur);
      gain.gain.setValueAtTime(vol, now);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + dur);
      osc.connect(gain);
      gain.connect(bus);
      osc.start(now);
      osc.stop(now + dur + 0.02);
    } catch {
      // Sound is garnish: never let it break the game.
    }
  }

  // Play a jingle table: each row is [freq, delayMs, dur, type, vol, slideTo].
  function playSeq(rows) {
    for (const row of rows) {
      const [freq, delay, dur, type, vol, slideTo] = row;
      setTimeout(() => blip(freq, dur, type, vol, slideTo), delay);
    }
  }

  const JINGLES = {
    nova: [[660, 0, 0.12, 'triangle', 0.5, 990], [990, 70, 0.16, 'triangle', 0.4, 1320]],
    hit: [[180, 0, 0.28, 'sawtooth', 0.55, 55], [90, 0, 0.22, 'square', 0.3, 40]],
    power: [[440, 0, 0.1, 'triangle', 0.45, 660], [660, 80, 0.1, 'triangle', 0.45, 880], [880, 160, 0.16, 'triangle', 0.4, 1174]],
    wave: [[392, 0, 0.14, 'triangle', 0.4, 523], [523, 120, 0.2, 'triangle', 0.35, 784]],
    over: [[392, 0, 0.25, 'triangle', 0.4, 311], [311, 220, 0.3, 'triangle', 0.4, 233], [233, 480, 0.5, 'triangle', 0.35, 155]],
    win: [[523, 0, 0.22, 'triangle', 0.4, 523], [659, 110, 0.22, 'triangle', 0.4, 659], [784, 220, 0.22, 'triangle', 0.4, 784], [1046, 330, 0.22, 'triangle', 0.4, 1046]],
  };

  return {
    /** Call from any gesture handler; safe to call often. */
    unlock() {
      ready();
    },
    toggleMute() {
      silent = !silent;
      return silent;
    },
    isMuted: () => silent,
    /** Pitch climbs with the combo, so a chain sounds like it is rising. */
    pickup(combo) {
      const base = 540 + Math.min(combo, 5) * 85;
      blip(base, 0.09, 'sine', 0.5, base * 1.6);
    },
    nova() {
      playSeq(JINGLES.nova);
    },
    hit() {
      playSeq(JINGLES.hit);
    },
    pulse() {
      blip(300, 0.18, 'sine', 0.45, 90);
    },
    power() {
      playSeq(JINGLES.power);
    },
    wave() {
      playSeq(JINGLES.wave);
    },
    over() {
      playSeq(JINGLES.over);
    },
    win() {
      playSeq(JINGLES.win);
    },
  };
}
