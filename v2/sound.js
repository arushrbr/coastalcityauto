// Coastal City - every sound is synthesised in the browser, no audio files.
export class Sound {
  constructor() { this.on = true; this.ctx = null; this.ear = { x: 0, y: 0, z: 0 }; }
  start() {
    if (this.ctx) { this.ctx.resume && this.ctx.resume(); return; } const A = self.AudioContext || self.webkitAudioContext; if (!A) return;
    try { const c = this.ctx = new A(), m = this.master = c.createGain(); m.gain.value = this.on ? .5 : 0; const cp = c.createDynamicsCompressor(); m.connect(cp); cp.connect(c.destination);
      const n = this.noise = c.createBuffer(1, c.sampleRate * 2, c.sampleRate), d = n.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
      const loop = (freq, q, type) => { const s = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain(); s.buffer = n; s.loop = true; f.type = type; f.frequency.value = freq; f.Q.value = q; g.gain.value = 0; s.connect(f); f.connect(g); g.connect(m); s.start(); return { f, g }; };
      this.air = loop(500, .6, 'lowpass'); this.tyre = loop(1500, 3, 'bandpass'); this.wet = loop(2600, .4, 'highpass'); this.city = loop(230, .4, 'lowpass');
      const g = this.eg = c.createGain(), f = this.ef = c.createBiquadFilter(); g.gain.value = 0; f.type = 'lowpass'; f.frequency.value = 500; f.connect(g); g.connect(m); this.os = [['sawtooth', 1], ['square', .5], ['sawtooth', 1.01]].map(([t, k]) => { const o = c.createOscillator(); o.type = t; o.frequency.value = 40; o.connect(f); o.start(); o.k = k; return o; });
      const so = this.siren = c.createOscillator(), sg = this.sg = c.createGain(); so.type = 'triangle'; sg.gain.value = 0; so.connect(sg); sg.connect(m); so.start();
    } catch (e) { this.ctx = null; }
  }
  set(on) { this.on = on; if (this.ctx) this.master.gain.setTargetAtTime(on ? .5 : 0, this.ctx.currentTime, .05); }
  vol(p) { return Math.min(1, 14 / (8 + Math.hypot(p.x - this.ear.x, p.y - this.ear.y, (p.z || 0) - this.ear.z))); }
  burst(v, dur, f0, f1, type = 'lowpass') { const c = this.ctx; if (!c || v < .01) return; const t = c.currentTime, s = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain(); s.buffer = this.noise; f.type = type; f.frequency.setValueAtTime(f0, t); f.frequency.exponentialRampToValueAtTime(f1, t + dur); g.gain.setValueAtTime(v, t); g.gain.exponentialRampToValueAtTime(.001, t + dur); s.connect(f); f.connect(g); g.connect(this.master); s.start(t, Math.random()); s.stop(t + dur); }
  tone(v, dur, f0, f1, type = 'sine', at = 0) { const c = this.ctx; if (!c || v < .01) return; const t = c.currentTime + at, o = c.createOscillator(), g = c.createGain(); o.type = type; o.frequency.setValueAtTime(f0, t); o.frequency.exponentialRampToValueAtTime(f1, t + dur); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(v, t + .008); g.gain.exponentialRampToValueAtTime(.001, t + dur); o.connect(g); g.connect(this.master); o.start(t); o.stop(t + dur + .02); }
  boom(p, n) { const v = this.vol(p); this.burst(.9 * v * Math.min(1, n), .9, 1400, 60); this.tone(.8 * v * Math.min(1, n), .6, 110, 28); }
  rumble(p) { const v = Math.min(1, 80 / (40 + Math.hypot(p.x - this.ear.x, p.y - this.ear.y))); this.burst(v, 1.9, 500, 40); this.tone(v, 1.8, 60, 22); }
  crash(p, vn) { const v = Math.min(1, vn / 26) * this.vol(p); this.burst(.8 * v, .32, 3800, 240); this.tone(.35 * v, .14, 240, 60, 'square'); }
  gadget(id) { if (id === 'water') this.burst(.10, .12, 5200, 2600, 'highpass'); else if (id === 'bubble') this.tone(.05, .09, 500 + Math.random() * 700, 1500 + Math.random() * 600); else if (id === 'conf') { this.burst(.35, .12, 3000, 600); [880, 1175, 1568].forEach((f, i) => this.tone(.1, .25, f, f, 'triangle', .05 + i * .05)); } else this.burst(.14, .1, 1800, 700, 'bandpass'); }
  honk(p) { const v = this.vol(p) * .3; for (const f of [392, 494]) this.tone(v, .42, f, f * .99, 'sawtooth'); }
  oof(p) { const v = this.vol(p); this.tone(.35 * v, .22, 330, 150, 'triangle'); }
  ding() { this.tone(.25, .25, 880, 880); this.tone(.25, .35, 1320, 1320, 'sine', .09); }
  win() { [523, 659, 784, 1047].forEach((f, i) => this.tone(.28, .4, f, f, 'triangle', i * .12)); }
  lose() { [392, 330, 262].forEach((f, i) => this.tone(.25, .4, f, f, 'triangle', i * .16)); }
  door() { this.burst(.35, .09, 900, 200); } splash() { this.burst(.7, .8, 2600, 300); } screech() { this.burst(.4, .5, 2600, 1500, 'bandpass'); } wind() { this.burst(.8, 2, 200, 900); }
  thunder(d) { this.burst(.9 * d, 2.4, 380, 45); this.tone(.5 * d, 1.6, 58, 24); }
  update(g, rain, dt) {
    const c = this.ctx; this.ear = g.eye; if (!c) return; const t = c.currentTime, s = (p, v) => p.setTargetAtTime(v, t, .08), k = g.kind, v = Math.max(Math.abs(g.v), g.vel.length()), air = ['jet', 'twin', 'stealth', 'biz', 'airliner'].includes(k), hel = ['heli', 'rescue', 'news', 'tandem'].includes(k), thr = Math.abs(g.my) > .1 || g.keys.has('KeyW');
    if (g.state === 'veh') { const gear = v % 17, b = air ? 60 + v * .35 : hel ? 26 : k === 'prop' || k === 'seaplane' ? 55 + v * .7 : (k === 'tank' || k === 'bus' || k === 'truck' ? 28 : 42) + gear * 4.4 + v * .7; for (const o of this.os) s(o.frequency, b * o.k); s(this.ef.frequency, (air ? 900 : 320) + v * 14 + (thr ? 420 : 0)); s(this.eg.gain, g.dmg >= 120 ? 0 : (thr ? .13 : .07)); } else s(this.eg.gain, 0);
    s(this.air.g.gain, g.state === 'chute' ? .22 : Math.min(.5, (g.state === 'veh' ? v * (air ? .0024 : .0016) : 0) + (g.storm ? .5 : 0))); s(this.air.f.frequency, 300 + v * 7); s(this.tyre.g.gain, g.skid && g.state === 'veh' ? .16 : 0); s(this.city.g.gain, g.eye.z < 80 ? .10 : .03);
    s(this.wet.g.gain, rain * .13); let d = 1e9; for (const q of [...g.cops, ...g.pboats]) if (q.on && !q.mil) d = Math.min(d, q.p.distanceTo(g.pos)); s(this.siren.frequency, 760 + 260 * Math.sin(g.t * (g.stars > 3 ? 9 : 4))); s(this.sg.gain, d < 200 ? .11 * Math.min(1, 26 / (12 + d)) : 0);
  }
}
