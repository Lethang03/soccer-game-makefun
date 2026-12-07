// All sound is synthesised with the Web Audio API — no audio files, no network.
// A kick is a low thump, the whistle is two sine tones, a goal is a rising
// arpeggio over crowd noise. The context is created on the first user gesture;
// every call is guarded so a silent environment never breaks the game.
export function createAudio() {
  let ctx = null;
  let muted = false;

  function ensure() {
    if (muted) return null;
    try {
      if (!ctx) ctx = new (window.AudioContext || window.webkitAudioContext)();
      if (ctx.state === 'suspended') void ctx.resume();
      return ctx;
    } catch {
      return null;
    }
  }

  function tone(freq, dur, type, gain, when = 0) {
    const ac = ensure();
    if (!ac) return;
    try {
      const t0 = ac.currentTime + when;
      const osc = ac.createOscillator();
      const g = ac.createGain();
      osc.type = type;
      osc.frequency.setValueAtTime(freq, t0);
      g.gain.setValueAtTime(gain, t0);
      g.gain.exponentialRampToValueAtTime(0.001, t0 + dur);
      osc.connect(g).connect(ac.destination);
      osc.start(t0);
      osc.stop(t0 + dur + 0.02);
    } catch { /* sound is optional */ }
  }

  function noise(dur, gain, when = 0, lowpass = 1200) {
    const ac = ensure();
    if (!ac) return;
    try {
      const t0 = ac.currentTime + when;
      const len = Math.max(1, Math.floor(ac.sampleRate * dur));
      const buf = ac.createBuffer(1, len, ac.sampleRate);
      const data = buf.getChannelData(0);
      for (let i = 0; i < len; i += 1) data[i] = (Math.random() * 2 - 1) * (1 - i / len);
      const src = ac.createBufferSource();
      src.buffer = buf;
      const filter = ac.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.value = lowpass;
      const g = ac.createGain();
      g.gain.setValueAtTime(gain, t0);
      g.gain.exponentialRampToValueAtTime(0.001, t0 + dur);
      src.connect(filter).connect(g).connect(ac.destination);
      src.start(t0);
    } catch { /* sound is optional */ }
  }

  return {
    unlock() {
      ensure();
    },
    toggleMute() {
      muted = !muted;
      return muted;
    },
    get muted() {
      return muted;
    },
    kick() {
      tone(140, 0.09, 'sine', 0.35);
      noise(0.06, 0.2, 0, 500);
    },
    whistle(long = false) {
      tone(2350, long ? 0.5 : 0.18, 'sine', 0.16);
      tone(2350, long ? 0.5 : 0.18, 'sine', 0.16, long ? 0.6 : 0.24);
      if (long) tone(2350, 0.7, 'sine', 0.16, 1.25);
    },
    goal() {
      [523, 659, 784, 1047].forEach((f, i) => tone(f, 0.22, 'triangle', 0.22, i * 0.09));
      noise(1.1, 0.25, 0, 900);
    },
    click() {
      tone(880, 0.05, 'square', 0.08);
    },
  };
}
