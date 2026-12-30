// Sons feitos na hora: motor, pneu cantando, vento, batida, torcida e bipes da largada.
export function createAudio() {
  let ctx = null, on = localStorage.getItem('dnzr-som') !== '0', nodes = null;
  function noiseBuf() { const b = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate), d = b.getChannelData(0); let last = 0; for (let i = 0; i < d.length; i++) { const w = Math.random() * 2 - 1; last = (last + 0.02 * w) / 1.02; d[i] = w * 0.6 + last * 3; } return b; }
  function start() {
    if (ctx) { if (ctx.state === 'suspended') ctx.resume(); return; }
    try { ctx = new (window.AudioContext || window.webkitAudioContext)(); } catch { return; }
    const master = ctx.createGain(); master.gain.value = on ? 0.8 : 0; master.connect(ctx.destination);
    // motor: duas ondas + distorção + filtro
    const o1 = ctx.createOscillator(), o2 = ctx.createOscillator(), o3 = ctx.createOscillator(); o1.type = 'sawtooth'; o2.type = 'square'; o3.type = 'sawtooth';
    const sh = ctx.createWaveShaper(); const curve = new Float32Array(1024); for (let i = 0; i < 1024; i++) { const x = i / 512 - 1; curve[i] = Math.tanh(x * 2.6); } sh.curve = curve;
    const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.Q.value = 2.5; const eg = ctx.createGain(); eg.gain.value = 0;
    const g1 = ctx.createGain(), g2 = ctx.createGain(), g3 = ctx.createGain(); g1.gain.value = 0.5; g2.gain.value = 0.35; g3.gain.value = 0.18;
    o1.connect(g1).connect(sh); o2.connect(g2).connect(sh); o3.connect(g3).connect(sh); sh.connect(lp).connect(eg).connect(master);
    o1.start(); o2.start(); o3.start();
    const nb = noiseBuf();
    const mk = (type, f, q) => { const s = ctx.createBufferSource(); s.buffer = nb; s.loop = true; const fl = ctx.createBiquadFilter(); fl.type = type; fl.frequency.value = f; fl.Q.value = q; const g = ctx.createGain(); g.gain.value = 0; s.connect(fl).connect(g).connect(master); s.start(0, Math.random() * 1.5); return { g, fl }; };
    const screech = mk('bandpass', 1500, 6), wind = mk('lowpass', 700, 0.5), crowd = mk('bandpass', 900, 0.8), rumble = mk('lowpass', 120, 1);
    nodes = { master, o1, o2, o3, lp, eg, screech, wind, crowd, rumble, others: ctx.createGain() };
  }
  function engine(rpm, thr, speed, slip, surface, crowdK) {
    if (!nodes) return; const t = ctx.currentTime, f = (rpm / 60) * 2;
    nodes.o1.frequency.setTargetAtTime(f, t, 0.03); nodes.o2.frequency.setTargetAtTime(f * 0.5, t, 0.03); nodes.o3.frequency.setTargetAtTime(f * 1.01 * 2, t, 0.03);
    nodes.lp.frequency.setTargetAtTime(300 + rpm * 0.32 + thr * 900, t, 0.05); nodes.eg.gain.setTargetAtTime(0.07 + thr * 0.09 + rpm / 90000, t, 0.05);
    nodes.screech.g.gain.setTargetAtTime(surface === 'road' || surface === 'curb' ? Math.min(0.22, Math.max(0, slip - 1.2) * 0.05) : 0, t, 0.05);
    nodes.screech.fl.frequency.setTargetAtTime(1300 + Math.min(600, slip * 40), t, 0.1);
    nodes.wind.g.gain.setTargetAtTime(Math.min(0.12, speed * speed / 30000), t, 0.1);
    nodes.rumble.g.gain.setTargetAtTime(surface === 'gravel' ? 0.5 : surface === 'grass' ? 0.25 : surface === 'curb' ? 0.35 : 0, t, 0.04);
    nodes.rumble.fl.frequency.setTargetAtTime(surface === 'curb' ? 60 + speed * 2 : 140, t, 0.05);
    nodes.crowd.g.gain.setTargetAtTime(crowdK * 0.25, t, 0.3);
  }
  function quiet() { if (!nodes) return; const t = ctx.currentTime; for (const n of [nodes.eg, nodes.screech.g, nodes.wind.g, nodes.rumble.g, nodes.crowd.g]) n.gain.setTargetAtTime(0, t, 0.1); }
  function beep(f, d = 0.25, v = 0.25) { if (!ctx || !on) return; const o = ctx.createOscillator(), g = ctx.createGain(); o.type = 'square'; o.frequency.value = f; g.gain.value = v; g.gain.setTargetAtTime(0, ctx.currentTime + d * 0.7, 0.03); o.connect(g).connect(nodes.master); o.start(); o.stop(ctx.currentTime + d + 0.2); }
  function crash(k) { if (!ctx || !on || k < 0.15) return; const s = ctx.createBufferSource(); s.buffer = noiseBuf(); const f = ctx.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 500 + k * 1500; const g = ctx.createGain(); g.gain.value = Math.min(0.9, k); g.gain.setTargetAtTime(0, ctx.currentTime + 0.05, 0.12); s.connect(f).connect(g).connect(nodes.master); s.start(); s.stop(ctx.currentTime + 0.8); }
  function setOn(v) { on = v; localStorage.setItem('dnzr-som', v ? '1' : '0'); if (nodes) nodes.master.gain.value = v ? 0.8 : 0; }
  return { start, engine, quiet, beep, crash, setOn, get on() { return on; } };
}
