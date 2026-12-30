'use strict';
// ============================================================
//  AUDIO: fully synthesized Web Audio SFX (no asset files)
// ============================================================
const Sfx = (() => {
  let ac = null, master = null, noiseBuf = null, muted = false;
  const lastPlay = {};
  let clock = null;   // offline rendering: virtual time source
  const now = () => clock ? clock() : ac.currentTime;
  function init() {
    if (ac) { if (ac.state === 'suspended') ac.resume(); return; }
    try { ac = new (window.AudioContext || window.webkitAudioContext)(); } catch (e) { return; }
    master = ac.createGain(); master.gain.value = muted ? 0 : 0.5;
    const comp = ac.createDynamicsCompressor(); comp.threshold.value = -14; comp.ratio.value = 6;
    master.connect(comp); comp.connect(ac.destination);
    noiseBuf = ac.createBuffer(1, ac.sampleRate, ac.sampleRate);
    const d = noiseBuf.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  }
  function gate(name, ms) { const n = performance.now(); if (lastPlay[name] && n - lastPlay[name] < ms) return false; lastPlay[name] = n; return true; }
  function env(g, t, a, peak, d) { g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(peak, t + a); g.gain.exponentialRampToValueAtTime(0.0001, t + a + d); }
  function tone(type, f0, f1, dur, vol, delay = 0) {
    if (!ac || muted) return; const t = now() + delay;
    const o = ac.createOscillator(), g = ac.createGain(); o.type = type;
    o.frequency.setValueAtTime(f0, t); o.frequency.exponentialRampToValueAtTime(Math.max(1, f1), t + dur);
    env(g, t, 0.004, vol, dur); o.connect(g); g.connect(master); o.start(t); o.stop(t + dur + 0.05);
  }
  function noise(dur, vol, freq, q = 1, type = 'bandpass', delay = 0) {
    if (!ac || muted) return; const t = now() + delay;
    const s = ac.createBufferSource(); s.buffer = noiseBuf;
    const f = ac.createBiquadFilter(); f.type = type; f.frequency.value = freq; f.Q.value = q;
    const g = ac.createGain(); env(g, t, 0.003, vol, dur);
    s.connect(f); f.connect(g); g.connect(master); s.start(t, Math.random() * 0.5); s.stop(t + dur + 0.05);
  }
  // render SFX into an OfflineAudioContext (promo video); clk() = seconds on the ctx timeline
  function offline(ctx, clk) {
    ac = ctx; clock = clk; muted = false;
    master = ac.createGain(); master.gain.value = 0.5;
    const comp = ac.createDynamicsCompressor(); comp.threshold.value = -14; comp.ratio.value = 6;
    master.connect(comp); comp.connect(ac.destination);
    noiseBuf = ac.createBuffer(1, ac.sampleRate, ac.sampleRate);
    const d = noiseBuf.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    for (const k in lastPlay) delete lastPlay[k];
    return master;
  }
  return {
    init, offline,
    get muted() { return muted; },
    setMuted(m) { muted = m; if (master) master.gain.value = m ? 0 : 0.5; },
    shoot() { noise(0.05, 0.22, 2600, 0.7, 'highpass'); tone('square', 520, 110, 0.06, 0.06); },
    gun(kind) {
      if (kind === 'shotgun') { noise(0.22, 0.45, 900, 0.6, 'lowpass'); tone('square', 180, 50, 0.16, 0.14); noise(0.06, 0.2, 3000, 1, 'highpass'); }
      else if (kind === 'smg') { if (gate('smg', 30)) { noise(0.035, 0.16, 3200, 0.8, 'highpass'); tone('square', 700, 200, 0.04, 0.04); } }
      else if (kind === 'rail') { tone('sawtooth', 2400, 180, 0.32, 0.22); tone('sine', 90, 40, 0.3, 0.3); noise(0.12, 0.25, 5000, 2, 'highpass'); }
      else if (kind === 'rocket') { noise(0.35, 0.3, 500, 0.5, 'bandpass'); tone('sawtooth', 120, 60, 0.3, 0.1); }
      else this.shoot();
    },
    weaponGet() { [440, 660, 990].forEach((f, i) => tone('square', f, f, 0.08, 0.1, i * 0.05)); noise(0.1, 0.15, 2000, 1, 'highpass', 0.15); },
    empty() { tone('square', 200, 120, 0.05, 0.12); tone('square', 160, 90, 0.05, 0.12, 0.08); },
    scream() { tone('sawtooth', 300, 1400, 0.45, 0.14); tone('square', 310, 1300, 0.45, 0.06); noise(0.4, 0.15, 2500, 4); },
    clank() { if (gate('clank', 45)) { tone('triangle', 2600, 2200, 0.08, 0.12); tone('square', 1300, 1100, 0.05, 0.05); } },
    hit() { if (gate('hit', 35)) noise(0.04, 0.12, 1400, 2); },
    crit() { if (gate('crit', 50)) { tone('triangle', 1800, 900, 0.07, 0.14); noise(0.05, 0.15, 3500, 3); } },
    kill() { if (gate('kill', 40)) { noise(0.12, 0.22, 600, 1.2); tone('sawtooth', 200, 45, 0.14, 0.07); } },
    bigKill() { noise(0.35, 0.45, 220, 0.8, 'lowpass'); tone('sine', 120, 30, 0.4, 0.4); },
    dash() { noise(0.16, 0.2, 900, 0.6, 'bandpass'); tone('sine', 300, 900, 0.12, 0.08); },
    pulse() { tone('sine', 160, 40, 0.35, 0.45); noise(0.25, 0.25, 400, 0.7, 'lowpass'); },
    ult() { tone('sawtooth', 90, 25, 1.1, 0.4); noise(1.0, 0.6, 300, 0.5, 'lowpass'); tone('sine', 60, 20, 1.2, 0.5); },
    hurt() { if (gate('hurt', 80)) { tone('square', 220, 70, 0.18, 0.18); noise(0.12, 0.2, 800, 1); } },
    pickup() { tone('triangle', 600, 1200, 0.12, 0.16); tone('triangle', 900, 1800, 0.12, 0.12, 0.07); },
    spit() { if (gate('spit', 90)) tone('sine', 500, 160, 0.12, 0.07); },
    boom() { if (gate('boom', 60)) { noise(0.3, 0.4, 300, 0.7, 'lowpass'); tone('sine', 140, 35, 0.3, 0.3); } },
    tick(i) { tone('square', 700 + i * 60, 700 + i * 60, 0.05, 0.12); },
    phase() { for (let i = 0; i < 3; i++) tone('sawtooth', 330, 220, 0.22, 0.12, i * 0.25); },
    bossRoar() { tone('sawtooth', 110, 55, 0.9, 0.25); noise(0.8, 0.25, 250, 1.5); },
    start() { tone('triangle', 220, 440, 0.15, 0.15); tone('triangle', 440, 880, 0.2, 0.15, 0.12); },
    newBest() { [660, 880, 1100].forEach((f, i) => tone('triangle', f, f, 0.12, 0.13, i * 0.08)); },
    death() { tone('sawtooth', 300, 30, 1.2, 0.3); noise(0.9, 0.35, 500, 0.6, 'lowpass'); },
    win() { [523, 659, 784, 1046, 1318].forEach((f, i) => { tone('triangle', f, f, 0.35, 0.16, i * 0.12); tone('square', f / 2, f / 2, 0.3, 0.05, i * 0.12); }); },
  };
})();
