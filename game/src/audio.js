// Sound effects from WebAudio oscillators only — no sound files, no network.
// The context is created on the first user gesture; everything stays silent
// until then, and M toggles mute.
export function createAudio() {
  let context = null;
  let muted = false;

  function ensure() {
    if (context === null) {
      try {
        const AudioContext = window.AudioContext || window.webkitAudioContext;
        context = new AudioContext();
      } catch {
        context = null;
      }
    }
    if (context !== null && context.state === 'suspended') context.resume();
    return context;
  }

  function tone(freqStart, freqEnd, seconds, type, gainValue, delay) {
    const ctx = ensure();
    if (ctx === null || muted) return;
    const when = ctx.currentTime + (delay || 0);
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freqStart, when);
    osc.frequency.exponentialRampToValueAtTime(Math.max(30, freqEnd), when + seconds);
    gain.gain.setValueAtTime(gainValue, when);
    gain.gain.exponentialRampToValueAtTime(0.001, when + seconds);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(when);
    osc.stop(when + seconds + 0.05);
  }

  return {
    /** Call from any gesture so the browser unlocks sound. */
    unlock() {
      ensure();
    },
    toggleMute() {
      muted = !muted;
      return muted;
    },
    isMuted() {
      return muted;
    },
    /** A boot thump when the ball is kicked. */
    kick(hard) {
      tone(hard ? 220 : 170, 60, 0.12, 'sine', 0.25);
    },
    /** The referee's whistle: one blast, or two for full time. */
    whistle(times) {
      const blasts = times || 1;
      for (let i = 0; i < blasts; i += 1) {
        tone(2350, 2250, 0.28, 'square', 0.08, i * 0.38);
      }
    },
    /** The crowd's cheer after a goal: a rising little arpeggio. */
    cheer() {
      tone(523, 523, 0.14, 'triangle', 0.16, 0);
      tone(659, 659, 0.14, 'triangle', 0.16, 0.12);
      tone(784, 784, 0.22, 'triangle', 0.18, 0.24);
      tone(1047, 1047, 0.4, 'triangle', 0.16, 0.4);
    },
  };
}
