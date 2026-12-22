/* All sound is synthesised, so there are no audio files. */
'use strict';
const Sound = (() => {
  let ctx, master, noiseBuf, muted = false, musicTimer = 0, step = 0;

  function init() {
    if (ctx) { ctx.resume(); return; }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    ctx = new AC();
    master = ctx.createGain();
    master.gain.value = muted ? 0 : 0.6;
    master.connect(ctx.destination);
    noiseBuf = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
    const d = noiseBuf.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    musicTimer = setInterval(music, 2400);
    music();
  }

  function tone(freq, to, dur, type = 'sine', vol = 0.2, delay = 0, attack = 0.005) {
    if (!ctx || muted) return;
    const t = ctx.currentTime + delay;
    const o = ctx.createOscillator(), g = ctx.createGain();
    o.type = type;
    o.frequency.setValueAtTime(freq, t);
    o.frequency.exponentialRampToValueAtTime(Math.max(20, to), t + dur);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(vol, t + attack);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g).connect(master);
    o.start(t); o.stop(t + dur + 0.05);
  }

  function noise(dur, freq, vol) {
    if (!ctx || muted) return;
    const t = ctx.currentTime;
    const s = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain();
    s.buffer = noiseBuf; s.loop = true;
    f.type = 'lowpass';
    f.frequency.setValueAtTime(freq, t);
    f.frequency.exponentialRampToValueAtTime(60, t + dur);
    g.gain.setValueAtTime(vol, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    s.connect(f).connect(g).connect(master);
    s.start(t); s.stop(t + dur);
  }

  // slow ambient pad: A minor -> F -> C -> G
  function music() {
    const chords = [[110, 164.8, 261.6], [87.3, 130.8, 220], [130.8, 196, 329.6], [98, 146.8, 246.9]];
    const c = chords[step++ % chords.length];
    c.forEach(f => tone(f, f * 1.003, 3.4, 'triangle', 0.035, 0, 1.1));
    tone(c[2] * 2, c[2] * 2, 1.8, 'sine', 0.018, 1.2, 0.4);
  }

  return {
    init,
    toggle() { muted = !muted; if (master) master.gain.value = muted ? 0 : 0.6; return muted; },
    shoot() { tone(720, 180, 0.12, 'square', 0.045); },
    hit() { tone(300, 160, 0.07, 'triangle', 0.1); },
    boom(size = 1) { noise(0.25 + size * 0.2, 900 + 300 * size, 0.16 + 0.09 * size); },
    earth() { noise(0.9, 500, 0.6); tone(90, 30, 0.7, 'sine', 0.5); },
    stun() { tone(200, 60, 0.45, 'sawtooth', 0.16); },
    shield() { tone(180, 720, 0.7, 'sawtooth', 0.09); tone(360, 1440, 0.7, 'sine', 0.09); },
    denied() { tone(130, 100, 0.18, 'square', 0.08); },
    crystal() { [523, 659, 784, 1047].forEach((f, i) => tone(f, f, 0.6, 'sine', 0.16, i * 0.11)); },
    boss() { [70, 66, 62].forEach((f, i) => tone(f, f * 0.9, 1.1, 'sawtooth', 0.17, i * 0.45, 0.2)); },
    beam() { tone(880, 840, 0.14, 'sawtooth', 0.03); },
    tick() { tone(660, 660, 0.12, 'sine', 0.14); },
  };
})();
