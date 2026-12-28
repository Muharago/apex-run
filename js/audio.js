// ===== 소리 (Web Audio로 합성, 음원 파일 없음) =====
G.Sound = class {
  constructor() { this.on = true; this.fxv = 1; }
  start() { // 브라우저 정책상 사용자가 누른 뒤에만 시작 가능
    if (this.c) { this.c.resume(); return; } const AC = window.AudioContext || window.webkitAudioContext; if (!AC) return; const c = this.c = new AC(), M = this.m = c.createGain(), cp = c.createDynamicsCompressor(); M.gain.value = this.on ? .7 : 0; M.connect(cp).connect(c.destination);
    const X = this.x = c.createGain(); X.gain.value = this.fxv; X.connect(M); // 효과음 전용 음량
    const nb = c.createBuffer(1, c.sampleRate * 2, c.sampleRate), d = nb.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    const noise = (type, f, q) => { const s = c.createBufferSource(), b = c.createBiquadFilter(), g = c.createGain(); s.buffer = nb; s.loop = true; b.type = type; b.frequency.value = f; b.Q.value = q; g.gain.value = 0; s.connect(b).connect(g).connect(X); s.start(); return { g: g.gain, f: b.frequency }; };
    const curve = new Float32Array(512).map((_, i) => Math.tanh((i / 256 - 1) * 2.6)), eng = () => { const sh = c.createWaveShaper(), lp = c.createBiquadFilter(), g = c.createGain(), pan = c.createStereoPanner ? c.createStereoPanner() : c.createGain(); sh.curve = curve; lp.type = 'lowpass'; lp.Q.value = 1.2; g.gain.value = 0; const os = [['sawtooth', 1, .5], ['square', .5, .22], ['sawtooth', 2.005, .22], ['triangle', .25, .3]].map(([t, k, v]) => { const o = c.createOscillator(), a = c.createGain(); o.type = t; a.gain.value = v; o.connect(a).connect(sh); o.start(); return [o.frequency, k]; }); sh.connect(lp).connect(g).connect(pan).connect(X); return { os, lp: lp.frequency, g: g.gain, pan: pan.pan }; };
    this.me = eng(); this.ai = eng(); this.wind = noise('bandpass', 500, .5); this.sq = noise('bandpass', 1500, 7); this.rn = noise('highpass', 2400, .4); this.rmb = noise('lowpass', 110, 1); this.gear = 1;
  }
  setFx(v) { this.fxv = v; if (this.x) this.set(this.x.gain, v); }
  toggle() { this.on = !this.on; if (this.m) this.m.gain.setTargetAtTime(this.on ? .7 : 0, this.c.currentTime, .05); return this.on; }
  set(p, v, k = .04) { p.setTargetAtTime(v, this.c.currentTime, k); }
  voice(e, rpm, load, vol, pan = 0) { const f = rpm / 60 * 1.5; for (const [o, k] of e.os) this.set(o, f * k, .02); this.set(e.lp, 500 + load * 3600 + rpm * .12, .05); this.set(e.g, vol, .05); if (e.pan) this.set(e.pan, pan, .08); }
  quiet() { if (!this.c) return; for (const e of [this.me, this.ai, this.wind, this.sq, this.rn, this.rmb]) this.set(e.g, 0, .12); }
  update(p, cars, env, cam) {
    if (!this.c) return; const v = p.speed; this.voice(this.me, p.rpm, .25 + p.throttle * .75, .10 + p.throttle * .10); if (p.gear !== this.gear) { if (p.throttle > .5 && p.gear > this.gear) this.blip(90, .05, .18, 'square'); this.gear = p.gear; }
    this.set(this.wind.g, Math.min(.22, v * v * .000032)); this.set(this.wind.f, 350 + v * 11); const sl = Math.max(Math.abs(p.slipF) - .1, Math.abs(p.slipR) - .1, 0) * 3 + p.lock * .6 + p.spin * .4; this.set(this.sq.g, p.mode === 'phys' && v > 6 ? Math.min(.2, sl) * (1 - env.wet * .8) : 0); this.set(this.sq.f, 1100 + v * 9); this.set(this.rn.g, env.rain * .07); this.set(this.rmb.g, p.surf !== 'road' && v > 4 ? .5 : 0);
    let b = null, bd = 90; for (const c of cars) if (c !== p) { const q = Math.hypot(c.x - p.x, c.z - p.z); if (q < bd) { bd = q; b = c; } }
    if (b) { const dx = b.x - p.x, dz = b.z - p.z, rv = ((Math.sin(b.h) * b.vx - Math.sin(p.h) * p.vx) * dx + (Math.cos(b.h) * b.vx - Math.cos(p.h) * p.vx) * dz) / (bd + .1); this.voice(this.ai, b.rpm * (1 - Math.max(-40, Math.min(40, rv)) / 340), .5, .13 / (1 + bd * .11), Math.max(-.9, Math.min(.9, -(dx * Math.cos(p.h) - dz * Math.sin(p.h)) / 12))); } else this.set(this.ai.g, 0);
  }
  blip(f, d, v, type = 'sine') { if (!this.c) return; const o = this.c.createOscillator(), g = this.c.createGain(), t = this.c.currentTime; o.type = type; o.frequency.value = f; g.gain.setValueAtTime(v, t); g.gain.exponentialRampToValueAtTime(.001, t + d); o.connect(g).connect(this.x); o.start(t); o.stop(t + d); }
  crash(v) { if (!this.c) return; const s = this.c.createBufferSource(), n = this.c.sampleRate * .35 | 0, b = this.c.createBuffer(1, n, this.c.sampleRate), d = b.getChannelData(0), g = this.c.createGain(); for (let i = 0; i < n; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / n, 3); s.buffer = b; g.gain.value = Math.min(.6, v * .04); s.connect(g).connect(this.x); s.start(); }
};
