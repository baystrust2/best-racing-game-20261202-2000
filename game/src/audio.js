// Synthesised sound, no audio files: a WebAudio engine hum whose pitch
// follows the speed, a skid noise, and the countdown beeps. Everything is
// created lazily on the first user gesture, so the page stays silent until
// the player starts, and M mutes it all.

export function createAudio() {
  let ctx = null;
  let engineOsc = null;
  let engineGain = null;
  let skidGain = null;
  let muted = false;
  let started = false;

  function ensure() {
    if (ctx) return true;
    try {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (!AudioCtx) return false;
      ctx = new AudioCtx();
      engineOsc = ctx.createOscillator();
      engineOsc.type = 'sawtooth';
      engineOsc.frequency.value = 60;
      const filter = ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.value = 900;
      engineGain = ctx.createGain();
      engineGain.gain.value = 0;
      engineOsc.connect(filter).connect(engineGain).connect(ctx.destination);
      engineOsc.start();
      // Skid: looped white noise through a bandpass, gain driven by drift.
      const buffer = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
      const data = buffer.getChannelData(0);
      for (let i = 0; i < data.length; i += 1) data[i] = Math.random() * 2 - 1;
      const noise = ctx.createBufferSource();
      noise.buffer = buffer;
      noise.loop = true;
      const band = ctx.createBiquadFilter();
      band.type = 'bandpass';
      band.frequency.value = 1100;
      skidGain = ctx.createGain();
      skidGain.gain.value = 0;
      noise.connect(band).connect(skidGain).connect(ctx.destination);
      noise.start();
      started = true;
      return true;
    } catch {
      return false;
    }
  }

  /** Call on any user gesture: starts the context and the engine loop. */
  function unlock() {
    if (ensure() && ctx.state === 'suspended') ctx.resume().catch(() => {});
  }

  /** Per-frame: speed 0..1 sets the engine note, drift 0..1 the skid. */
  function frame(speed01, drifting) {
    if (!ctx || muted || !started) return;
    const now = ctx.currentTime;
    engineOsc.frequency.setTargetAtTime(55 + speed01 * 210, now, 0.05);
    engineGain.gain.setTargetAtTime(0.05 + speed01 * 0.05, now, 0.08);
    skidGain.gain.setTargetAtTime(drifting ? 0.09 : 0, now, 0.05);
  }

  /** A short beep: `high` for the GO note, low for the count. */
  function beep(high) {
    if (!ensure() || muted) return;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.value = high ? 880 : 440;
    gain.gain.setValueAtTime(0.18, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + (high ? 0.5 : 0.18));
    osc.connect(gain).connect(ctx.destination);
    osc.start();
    osc.stop(ctx.currentTime + 0.55);
  }

  /** A two-note chime for the finish. */
  function fanfare() {
    if (!ensure() || muted) return;
    [523, 659, 784].forEach((freq, i) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.value = freq;
      const t = ctx.currentTime + i * 0.12;
      gain.gain.setValueAtTime(0.16, t);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.4);
      osc.connect(gain).connect(ctx.destination);
      osc.start(t);
      osc.stop(t + 0.45);
    });
  }

  function toggleMute() {
    muted = !muted;
    if (ctx) {
      engineGain.gain.value = 0;
      skidGain.gain.value = 0;
    }
    return muted;
  }

  return { unlock, frame, beep, fanfare, toggleMute, get muted() { return muted; } };
}
