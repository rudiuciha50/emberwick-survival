// WebAudio synth: every sound is generated, nothing is loaded. The context is created on the
// first gesture (browsers refuse earlier), and every call is a no-op when it is not there, so
// the headless screenshot run stays silent instead of throwing.

export function createAudio() {
  let ctx = null;
  let master = null;
  let drone = null;
  let muted = false;
  // noise has its own small generator: a run of identical hits should not sound identical
  let noiseSeed = 0x9e3779b9;
  function noiseRandom() {
    noiseSeed = (noiseSeed + 0x6d2b79f5) >>> 0;
    let t = noiseSeed;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  }

  function ensure() {
    if (ctx) return true;
    const Ctor = window.AudioContext || window.webkitAudioContext;
    if (!Ctor) return false;
    ctx = new Ctor();
    master = ctx.createGain();
    master.gain.value = 0.18;
    master.connect(ctx.destination);
    return true;
  }

  /** tone: one shaped blip, the unit every sound below is built from. */
  function tone(freq, duration, type, gain, slideTo) {
    if (muted || !ensure()) return;
    const osc = ctx.createOscillator();
    const env = ctx.createGain();
    osc.type = type ?? 'sine';
    osc.frequency.value = freq;
    if (slideTo) osc.frequency.exponentialRampToValueAtTime(Math.max(20, slideTo), ctx.currentTime + duration);
    env.gain.setValueAtTime(0.0001, ctx.currentTime);
    env.gain.exponentialRampToValueAtTime(gain ?? 0.4, ctx.currentTime + 0.012);
    env.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + duration);
    osc.connect(env);
    env.connect(master);
    osc.start();
    osc.stop(ctx.currentTime + duration + 0.02);
  }

  /** noise: a short filtered burst, for hits, crackle and rain. */
  function noise(duration, gain, cutoff) {
    if (muted || !ensure()) return;
    const frames = Math.floor(ctx.sampleRate * duration);
    const buffer = ctx.createBuffer(1, frames, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    let last = 0;
    for (let i = 0; i < frames; i += 1) {
      const white = noiseRandom() * 2 - 1;
      last = (last + 0.02 * white) / 1.02;
      data[i] = last * 3.2;
    }
    const src = ctx.createBufferSource();
    src.buffer = buffer;
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = cutoff ?? 1400;
    const env = ctx.createGain();
    env.gain.value = gain ?? 0.3;
    src.connect(filter);
    filter.connect(env);
    env.connect(master);
    src.start();
  }

  return {
    ensure,
    swing() {
      tone(420, 0.09, 'triangle', 0.22, 220);
    },
    hit() {
      noise(0.12, 0.32, 900);
      tone(120, 0.1, 'square', 0.18, 60);
    },
    pickup() {
      tone(720, 0.07, 'sine', 0.2, 1080);
    },
    howl() {
      tone(220, 0.7, 'sawtooth', 0.14, 150);
      tone(330, 0.55, 'sine', 0.1, 240);
    },
    heartbeat() {
      tone(60, 0.16, 'sine', 0.26, 40);
    },
    craft() {
      tone(520, 0.09, 'triangle', 0.2, 780);
      tone(780, 0.14, 'sine', 0.16, 1040);
    },
    hurt() {
      noise(0.18, 0.3, 600);
      tone(90, 0.2, 'square', 0.2, 45);
    },
    shriek() {
      tone(1180, 0.22, 'triangle', 0.16, 640);
    },
    /** drone: the low bed under the night, started once and faded with the darkness. */
    startDrone() {
      if (muted || !ensure() || drone) return;
      const osc = ctx.createOscillator();
      const env = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.value = 46;
      env.gain.value = 0.0001;
      osc.connect(env);
      env.connect(master);
      osc.start();
      drone = { osc, env };
    },
    setDrone(level) {
      if (!drone) return;
      drone.env.gain.setTargetAtTime(Math.max(0.0001, Math.min(0.12, level * 0.12)), ctx.currentTime, 0.6);
    },
    mute(value) {
      muted = value;
      if (master) master.gain.value = muted ? 0 : 0.18;
    },
    get muted() {
      return muted;
    },
  };
}
