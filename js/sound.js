"use strict";
// Part of Pickaxe Pit. All js/ files share one global scope, loaded in the order index.html lists them. See CLAUDE.md.
// ---------- sound: everything is synthesised on the fly with Web Audio, no sound files ----------
// Phones only allow sound after a touch, so the audio starts on the first touch.
let AC = null, master = null, noiseBuf = null, sfxOn = save.sound !== false, voices = 0;
const sfxLast = {};
function audioInit() {
  if (AC) { if (AC.state === 'suspended') AC.resume(); return; }
  const C = window.AudioContext || window.webkitAudioContext; if (!C) return;
  try {
    AC = new C();
    const comp = AC.createDynamicsCompressor();
    comp.threshold.value = -18; comp.knee.value = 12; comp.ratio.value = 4; comp.attack.value = 0.003; comp.release.value = 0.2;
    master = AC.createGain(); master.gain.value = sfxOn ? 0.8 : 0;
    master.connect(comp); comp.connect(AC.destination);
    noiseBuf = AC.createBuffer(1, AC.sampleRate, AC.sampleRate);
    const d = noiseBuf.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    if (AC.state === 'suspended') AC.resume();
  } catch (e) { AC = null; }
}
// one voice: a tone or a burst of noise, through an optional filter, with a fast attack and an exponential fade
// o: { w: 'sine'|'triangle'|'square'|'sawtooth'|'noise', f, f2 (glide to), d (seconds), v (volume), a (attack), dl (delay), fl (filter type), ff, ff2, q }
function voice(o) {
  if (!AC) return; // no sound until the first touch has woken the audio up
  const t = AC.currentTime + (o.dl || 0), end = t + o.d;
  let src;
  if (o.w === 'noise') { src = AC.createBufferSource(); src.buffer = noiseBuf; src.loop = true; src.playbackRate.value = o.rate || 1; }
  else { src = AC.createOscillator(); src.type = o.w || 'sine'; src.frequency.setValueAtTime(o.f, t); if (o.f2) src.frequency.exponentialRampToValueAtTime(o.f2, end); }
  let node = src;
  if (o.fl) {
    const bq = AC.createBiquadFilter(); bq.type = o.fl; bq.frequency.setValueAtTime(o.ff, t);
    if (o.ff2) bq.frequency.exponentialRampToValueAtTime(o.ff2, end); bq.Q.value = o.q || 0.8; node.connect(bq); node = bq;
  }
  const g = AC.createGain(), a = o.a || 0.002;
  g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(Math.max(0.0002, o.v), t + a); g.gain.exponentialRampToValueAtTime(0.0001, end);
  node.connect(g); g.connect(master);
  src.start(t); src.stop(end + 0.03); voices++; src.onended = () => { voices--; };
}
const rnd = (a, b) => a + Math.random() * (b - a);
// little pieces most sounds are built from
function crunch(k, low) { // rock giving way: a low thump, a gritty burst and a scatter of grit
  voice({ w: 'sine', f: rnd(140, 170) * (low || 1), f2: 50, d: 0.12 + 0.08 * k, v: 0.25 + 0.35 * k });
  voice({ w: 'noise', fl: 'lowpass', ff: 2200 + 1800 * k, ff2: 300, d: 0.1 + 0.12 * k, v: 0.25 + 0.3 * k, rate: rnd(0.8, 1.2) });
  for (let i = 0; i < 2 + (k * 4 | 0); i++) voice({ w: 'noise', fl: 'bandpass', ff: rnd(1800, 5000), q: 4, d: 0.018, v: rnd(0.04, 0.1), dl: rnd(0.01, 0.12) });
}
function ping(f, v, d, dl) { voice({ w: 'sine', f, d, v, dl }); voice({ w: 'sine', f: f * 2.01, d: d * 0.5, v: v * 0.35, dl }); }
const NOTES = [523.3, 587.3, 659.3, 784, 880, 1046.5, 1174.7, 1318.5, 1568, 1760, 2093]; // C major pentatonic-ish, rising
const SFX = {
  stone(k) { crunch(k); },
  boulder(k) { crunch(k, 0.75); voice({ w: 'noise', fl: 'lowpass', ff: 600, d: 0.25, v: 0.2 * k + 0.1 }); },
  gold(k) { crunch(k * 0.8); ping(rnd(1720, 1800), 0.1 + 0.06 * k, 0.4); ping(2637, 0.05, 0.25, 0.03); },
  gem() { [2093, 2637, 3136, 4186].forEach((f, i) => ping(f, 0.075, 0.55, i * 0.055)); voice({ w: 'noise', fl: 'highpass', ff: 7000, d: 0.35, v: 0.05, a: 0.02 }); },
  clang(k) { // pick or chisel on dark rock: a bright, inharmonic ring
    const b = rnd(400, 460);
    [[1, 0.5, 0.12], [2.76, 0.35, 0.07], [5.4, 0.22, 0.05], [8.93, 0.14, 0.03]].forEach(([m, d, v]) => voice({ w: 'triangle', f: b * m, d, v: v * (0.5 + k) }));
    voice({ w: 'noise', fl: 'bandpass', ff: 3200, q: 2, d: 0.05, v: 0.2 * (0.5 + k) });
  },
  punch(k) { voice({ w: 'sine', f: 130, f2: 55, d: 0.13, v: 0.2 + 0.35 * k }); voice({ w: 'noise', fl: 'lowpass', ff: 500, d: 0.08, v: 0.2 + 0.15 * k }); },
  chisel(k) {
    voice({ w: 'triangle', f: rnd(2500, 2800), f2: 2000, d: 0.07, v: 0.08 + 0.12 * k });
    voice({ w: 'noise', fl: 'highpass', ff: 4500, d: 0.035, v: 0.1 + 0.1 * k });
    if (k > 0.3) crunch(k * 0.8);
  },
  flat() { voice({ w: 'sine', f: 95, f2: 50, d: 0.1, v: 0.28 }); voice({ w: 'noise', fl: 'lowpass', ff: 700, d: 0.08, v: 0.18 }); },
  charged() { // v40: the pick locks in. A short rising hum that rings out like a struck anvil
    voice({ w: 'noise', fl: 'bandpass', ff: 500, ff2: 2600, q: 7, d: 0.22, v: 0.16, a: 0.15 });
    voice({ w: 'triangle', f: 220, f2: 440, d: 0.2, v: 0.07, a: 0.14 });
    const b = 1180; [[1, 0.9, 0.09], [2.42, 0.6, 0.05], [3.93, 0.45, 0.035], [5.36, 0.3, 0.02]].forEach(([m, d, v]) => voice({ w: 'sine', f: b * m, d, v, dl: 0.2 }));
    voice({ w: 'sine', f: 180, f2: 90, d: 0.14, v: 0.22, dl: 0.2 });
    voice({ w: 'noise', fl: 'highpass', ff: 5000, d: 0.06, v: 0.08, dl: 0.2 });
  },
  boom() { // charged strike: a deep boom with crackle
    voice({ w: 'sine', f: 120, f2: 34, d: 0.75, v: 0.55 });
    voice({ w: 'noise', fl: 'lowpass', ff: 1200, ff2: 140, d: 0.8, v: 0.45 });
    voice({ w: 'noise', fl: 'highpass', ff: 2800, d: 0.22, v: 0.14 });
    for (let i = 0; i < 8; i++) voice({ w: 'noise', fl: 'bandpass', ff: rnd(1500, 6000), q: 5, d: 0.02, v: rnd(0.06, 0.14), dl: rnd(0.03, 0.4) });
  },
  stick() { voice({ w: 'sine', f: 190, f2: 90, d: 0.09, v: 0.22 }); voice({ w: 'noise', fl: 'bandpass', ff: 1300, q: 1.5, d: 0.05, v: 0.14 }); },
  unstick() { voice({ w: 'sine', f: 280, f2: 620, d: 0.07, v: 0.1 }); voice({ w: 'noise', fl: 'lowpass', ff: 1500, d: 0.08, v: 0.16 }); },
  crackForm() { // the rock splits: a fast run of crackles and a low creak
    for (let i = 0; i < 12; i++) voice({ w: 'noise', fl: 'bandpass', ff: rnd(1500, 5500), q: 5, d: 0.016, v: rnd(0.06, 0.14), dl: i * 0.03 + rnd(0, 0.02) });
    voice({ w: 'sawtooth', fl: 'lowpass', ff: 320, f: 72, f2: 52, d: 0.45, v: 0.12, a: 0.04 });
    ping(NOTES[0], 0.08, 0.3, 0.05);
  },
  crackStack(n) { // each stack rings a higher note, so a combo climbs
    for (let i = 0; i < 6; i++) voice({ w: 'noise', fl: 'bandpass', ff: rnd(1500, 5500), q: 5, d: 0.016, v: rnd(0.06, 0.12), dl: i * 0.025 });
    const f = NOTES[Math.min(NOTES.length - 1, Math.round(n * 2))];
    voice({ w: 'triangle', f, d: 0.3, v: 0.12 }); voice({ w: 'sine', f: f * 1.5, d: 0.25, v: 0.05, dl: 0.04 });
  },
  shatterStart() { voice({ w: 'noise', fl: 'bandpass', ff: 300, ff2: 3000, q: 1.2, d: 0.85, v: 0.22, a: 0.3 }); voice({ w: 'sine', f: 60, f2: 120, d: 0.85, v: 0.25, a: 0.2 }); },
  shatterTick(p) { voice({ w: 'noise', fl: 'bandpass', ff: 700 + p * 2500, q: 3, d: 0.035, v: 0.1 }); voice({ w: 'sine', f: 220 + p * 700, d: 0.05, v: 0.05 }); },
  shatter() { // the payoff (the boom itself comes from the burst): a bright rising chord
    [0, 2, 4, 5, 7, 9].forEach((n, i) => { voice({ w: 'triangle', f: NOTES[n], d: 0.9, v: 0.07, dl: 0.05 + i * 0.06 }); voice({ w: 'sine', f: NOTES[n] * 2, d: 0.6, v: 0.03, dl: 0.05 + i * 0.06 }); });
    voice({ w: 'noise', fl: 'highpass', ff: 6500, d: 0.7, v: 0.05, a: 0.05, dl: 0.1 });
  },
  rockLand(k) { voice({ w: 'noise', fl: 'bandpass', ff: rnd(900, 2600), q: 3, d: 0.03 + 0.04 * k, v: 0.04 + 0.16 * k }); if (k > 0.5) voice({ w: 'sine', f: rnd(120, 180), f2: 60, d: 0.06, v: 0.1 * k }); },
  pouchIn(g) { voice({ w: 'sine', f: rnd(240, 290), f2: 140, d: 0.08, v: 0.13 }); voice({ w: 'noise', fl: 'lowpass', ff: 800, d: 0.06, v: 0.09 }); if (g) ping(rnd(2900, 3200), 0.05, 0.15, 0.02); },
  grab() { voice({ w: 'noise', fl: 'bandpass', ff: 2200, q: 2, d: 0.025, v: 0.08 }); voice({ w: 'sine', f: 520, d: 0.04, v: 0.05 }); },
  hurt() { voice({ w: 'sine', f: 180, f2: 60, d: 0.35, v: 0.3 }); voice({ w: 'noise', fl: 'lowpass', ff: 700, d: 0.4, v: 0.25 }); voice({ w: 'sine', f: 2400, d: 1.2, v: 0.03, a: 0.05, dl: 0.1 }); },
  sizzle(k) { voice({ w: 'noise', fl: 'highpass', ff: 4200, ff2: 2200, d: 0.35 + 0.2 * k, v: 0.05 * k, a: 0.01 }); voice({ w: 'noise', fl: 'bandpass', ff: 6000, q: 4, d: 0.2, v: 0.03 * k, dl: 0.05 }); },
  plop(k) { // something lands in the lava: a thick, round bubble sound with a wet tail
    voice({ w: 'sine', f: rnd(150, 190), f2: rnd(520, 640), d: 0.09, v: 0.32 * k, a: 0.004 });
    voice({ w: 'sine', f: rnd(90, 110), f2: 60, d: 0.18, v: 0.18 * k, dl: 0.02 });
    voice({ w: 'noise', fl: 'lowpass', ff: 900, ff2: 300, d: 0.12, v: 0.12 * k, dl: 0.03 });
    voice({ w: 'noise', fl: 'highpass', ff: 3500, ff2: 1500, d: 0.3, v: 0.04 * k, a: 0.02, dl: 0.06 });
  },
  pop(k) { voice({ w: 'sine', f: rnd(240, 320), f2: rnd(750, 950), d: 0.06, v: 0.17 * k }); voice({ w: 'noise', fl: 'bandpass', ff: 1300, q: 3, d: 0.035, v: 0.08 * k }); },
  sploosh(k) { // v40: a rock lands in lava. Kept in the middle of the range so phone speakers carry it:
    // a thick gloopy splash, a few fat bubbles bursting, then a hiss as it melts
    k = clamp(k, 0.35, 1);
    voice({ w: 'noise', fl: 'lowpass', ff: 1600, ff2: 260, d: 0.32, v: 0.4 * k, a: 0.008, rate: 0.7 });
    voice({ w: 'sine', f: rnd(320, 380), f2: rnd(130, 160), d: 0.16, v: 0.26 * k });
    voice({ w: 'noise', fl: 'bandpass', ff: 2100, ff2: 900, q: 1.2, d: 0.14, v: 0.14 * k });
    const nb = 3 + (k * 3 | 0); for (let i = 0; i < nb; i++) { const dl = 0.06 + i * rnd(0.05, 0.09); voice({ w: 'sine', f: rnd(200, 300), f2: rnd(650, 1000), d: rnd(0.05, 0.08), v: rnd(0.1, 0.18) * k, dl }); }
    voice({ w: 'noise', fl: 'highpass', ff: 4200, ff2: 2300, d: 0.9, v: 0.08 * k, a: 0.1, dl: 0.12 });
  },
  whirr(k) { voice({ w: 'sawtooth', f: 70, f2: 140, d: 0.5, v: 0.05 * k, a: 0.05, fl: 'lowpass', ff: 600 }); for (let i = 0; i < 6; i++) voice({ w: 'triangle', f: rnd(900, 1300), d: 0.03, v: 0.05 * k, dl: 0.05 + i * 0.07 }); },
  lava(k) { voice({ w: 'noise', fl: 'highpass', ff: 3200, ff2: 1400, d: 0.4, v: 0.1 * k, a: 0.01 }); voice({ w: 'sine', f: 85, f2: 55, d: 0.22, v: 0.12 * k }); },
  sell(n) { // a run of coins that speeds up and climbs, then a cha-ching
    const c = Math.min(16, 3 + (n / 2 | 0)); let t = 0;
    for (let i = 0; i < c; i++) { ping(1700 + i * 85, 0.06, 0.16, t); voice({ w: 'triangle', f: (1700 + i * 85) * 1.5, d: 0.07, v: 0.03, dl: t }); t += 0.075 * (1 - i / (c * 1.6)); }
    [1568, 2093, 2637, 3136].forEach((f, i) => ping(f, 0.06, 0.6, t + 0.05 + i * 0.03));
  },
  buy() { [0, 2, 4, 5].forEach((n, i) => voice({ w: 'triangle', f: NOTES[n] * 2, d: 0.4, v: 0.08, dl: i * 0.07 })); },
  click() { voice({ w: 'sine', f: 900, d: 0.035, v: 0.06 }); },
  bellows() { voice({ w: 'noise', fl: 'lowpass', ff: 1100, ff2: 250, d: 0.28, v: 0.22, a: 0.04 }); voice({ w: 'sine', f: 70, f2: 50, d: 0.25, v: 0.12, a: 0.05 }); for (let i = 0; i < 3; i++) voice({ w: 'noise', fl: 'bandpass', ff: rnd(1500, 4000), q: 4, d: 0.02, v: 0.05, dl: 0.08 + i * 0.05 }); },
  fizz() { voice({ w: 'noise', fl: 'highpass', ff: 5000, d: 0.15, v: 0.06 }); },
  pour(k) { voice({ w: 'noise', fl: 'bandpass', ff: rnd(700, 1100), q: 1.2, d: 0.14, v: 0.05 + 0.08 * k }); if (Math.random() < 0.5) voice({ w: 'noise', fl: 'bandpass', ff: rnd(2500, 5000), q: 6, d: 0.015, v: 0.05 }); },
  quench() { voice({ w: 'noise', fl: 'highpass', ff: 2500, ff2: 6500, d: 1.3, v: 0.3, a: 0.01 }); voice({ w: 'noise', fl: 'bandpass', ff: 700, q: 1, d: 0.6, v: 0.15 }); for (let i = 0; i < 10; i++) voice({ w: 'noise', fl: 'bandpass', ff: rnd(2000, 6000), q: 6, d: 0.015, v: rnd(0.04, 0.09), dl: rnd(0, 0.8) }); },
  fossilFind() { // a hollow knock and a soft three-note chime: something's in here
    voice({ w: 'sine', f: 180, f2: 120, d: 0.18, v: 0.25 }); voice({ w: 'noise', fl: 'bandpass', ff: 900, q: 3, d: 0.06, v: 0.12 });
    [4, 6, 9].forEach((n, i) => ping(NOTES[n], 0.07, 0.6, 0.12 + i * 0.11));
  },
  boneCrack(k) { // dry, brittle snap
    voice({ w: 'noise', fl: 'highpass', ff: rnd(2200, 3200), d: 0.03 + 0.04 * k, v: 0.12 + 0.18 * k });
    voice({ w: 'square', fl: 'lowpass', ff: 900, f: rnd(150, 210), f2: 70, d: 0.06, v: 0.06 + 0.08 * k });
  },
  boneTick(k) { voice({ w: 'triangle', f: rnd(3100, 3500), d: 0.04, v: 0.05 + 0.04 * k }); voice({ w: 'noise', fl: 'bandpass', ff: 6000, q: 4, d: 0.015, v: 0.05 }); },
  fossilFree(c) { // it comes away whole: a pop, then a rising run that goes higher the better it's kept
    voice({ w: 'sine', f: 240, f2: 90, d: 0.16, v: 0.3 }); voice({ w: 'noise', fl: 'lowpass', ff: 1400, d: 0.12, v: 0.15 });
    const top = 4 + Math.round((c || 1) * 5); for (let i = 0; i <= top; i++) ping(NOTES[Math.min(10, i)], 0.06, 0.4, 0.1 + i * 0.06);
  },
  boneRuin() { voice({ w: 'noise', fl: 'lowpass', ff: 2200, ff2: 200, d: 0.6, v: 0.25, a: 0.02 }); [5, 3, 1].forEach((n, i) => voice({ w: 'triangle', f: NOTES[n] * 0.5, d: 0.35, v: 0.06, dl: 0.1 + i * 0.12 })); },
  tick(p) { // a wooden tick that climbs as the hold fills
    voice({ w: 'triangle', f: 700 + p * 1100, d: 0.035, v: 0.06 + p * 0.03 });
    voice({ w: 'noise', fl: 'bandpass', ff: 2500 + p * 2500, q: 5, d: 0.012, v: 0.05 });
  },
  unlockRun() { voice({ w: 'sine', f: 220, f2: 1500, d: 0.42, v: 0.1, a: 0.03 }); voice({ w: 'noise', fl: 'bandpass', ff: 800, ff2: 6000, q: 2, d: 0.42, v: 0.08, a: 0.05 }); },
  unlock() { // the node bursts open: a thump, a bright chord and a sparkle tail
    voice({ w: 'sine', f: 110, f2: 45, d: 0.35, v: 0.4 });
    voice({ w: 'noise', fl: 'lowpass', ff: 1800, ff2: 200, d: 0.3, v: 0.25 });
    [0, 2, 4, 7].forEach((n, i) => { voice({ w: 'triangle', f: NOTES[n], d: 1, v: 0.08, dl: i * 0.03 }); voice({ w: 'sine', f: NOTES[n] * 2, d: 0.7, v: 0.04, dl: i * 0.03 }); });
    for (let i = 0; i < 7; i++) ping(NOTES[5 + (i % 6)] * 1.5, 0.035, 0.3, 0.12 + i * 0.05);
  },
  depth() { voice({ w: 'noise', fl: 'bandpass', ff: 200, ff2: 2400, q: 1.4, d: 0.75, v: 0.24, a: 0.25 }); voice({ w: 'sine', f: 55, d: 0.9, v: 0.25, a: 0.1 }); ping(784, 0.06, 0.5, 0.45); ping(1174.7, 0.06, 0.6, 0.55); },
  sift() { for (let i = 0; i < 4; i++) voice({ w: 'noise', fl: 'bandpass', ff: rnd(1800, 4200), q: 4, d: 0.02, v: rnd(0.04, 0.08), dl: i * 0.018 }); voice({ w: 'triangle', f: rnd(2400, 2900), d: 0.05, v: 0.025 }); },
  plant() { voice({ w: 'sine', f: 160, f2: 80, d: 0.12, v: 0.25 }); voice({ w: 'noise', fl: 'bandpass', ff: 900, ff2: 400, q: 1.5, d: 0.18, v: 0.18 }); },
  scratch() { voice({ w: 'noise', fl: 'bandpass', ff: rnd(2500, 4500), q: 2, d: 0.05, v: 0.12 }); },
  ignite() { voice({ w: 'noise', fl: 'highpass', ff: 1200, ff2: 4000, d: 0.35, v: 0.2, a: 0.02 }); voice({ w: 'noise', fl: 'lowpass', ff: 700, d: 0.3, v: 0.12, a: 0.05 }); for (let i = 0; i < 5; i++) voice({ w: 'noise', fl: 'bandpass', ff: rnd(2000, 6000), q: 5, d: 0.015, v: 0.08, dl: rnd(0, 0.25) }); },
  fuse() { voice({ w: 'noise', fl: 'highpass', ff: rnd(4500, 6500), d: 0.11, v: 0.07, a: 0.01 }); if (Math.random() < 0.4) voice({ w: 'noise', fl: 'bandpass', ff: rnd(2500, 5000), q: 6, d: 0.012, v: 0.08 }); },
  matchOut() { voice({ w: 'noise', fl: 'lowpass', ff: 1500, ff2: 300, d: 0.25, v: 0.1, a: 0.02 }); },
  dynamite() { // the big one: a deep blast, a roar of rock and a long tail of falling debris
    voice({ w: 'sine', f: 90, f2: 24, d: 1.3, v: 0.75 });
    voice({ w: 'triangle', f: 60, f2: 30, d: 0.8, v: 0.3 });
    voice({ w: 'noise', fl: 'lowpass', ff: 2500, ff2: 90, d: 1.6, v: 0.7 });
    voice({ w: 'noise', fl: 'highpass', ff: 2000, d: 0.3, v: 0.25 });
    for (let i = 0; i < 26; i++) voice({ w: 'noise', fl: 'bandpass', ff: rnd(700, 4000), q: 3, d: rnd(0.02, 0.06), v: rnd(0.04, 0.12), dl: 0.15 + Math.pow(Math.random(), 1.5) * 1.6 });
  },
  // v41 geodes
  geoHit(k) { // pick on a geode: a hard knock, grit, and a ring that climbs with every hit
    crunch(0.5 + k * 0.4, 0.9); voice({ w: 'triangle', f: rnd(1900, 2100), d: 0.12, v: 0.08 });
    const f = NOTES[Math.min(NOTES.length - 1, Math.round(k * 6))]; voice({ w: 'triangle', f, d: 0.35, v: 0.09, dl: 0.02 }); voice({ w: 'sine', f: f * 2, d: 0.2, v: 0.04, dl: 0.02 });
  },
  geoTense(t) { // it's about to go: a swelling hum, brighter the better it is
    voice({ w: 'noise', fl: 'bandpass', ff: 300, ff2: 2400 + t * 600, q: 3, d: 0.3 + t * 0.15, v: 0.14, a: 0.25 });
    voice({ w: 'sawtooth', fl: 'lowpass', ff: 900, f: 110, f2: 220 + t * 40, d: 0.3 + t * 0.15, v: 0.06, a: 0.2 });
    for (let i = 0; i < 4 + t * 2; i++) voice({ w: 'sine', f: NOTES[(i * 2) % 11] * 2, d: 0.08, v: 0.03, dl: i * 0.07 });
  },
  geoOpen(t) { // it splits: a crack and a whoosh, then a chord that grows with the tier
    t = clamp(Math.round(t), 0, 4);
    voice({ w: 'sine', f: 140, f2: 45, d: 0.4, v: 0.45 }); voice({ w: 'noise', fl: 'lowpass', ff: 2600, ff2: 200, d: 0.45, v: 0.3 });
    for (let i = 0; i < 10; i++) voice({ w: 'noise', fl: 'bandpass', ff: rnd(1500, 6000), q: 5, d: 0.016, v: rnd(0.06, 0.14), dl: i * 0.02 });
    const chord = [[0, 2, 4], [0, 2, 4, 7], [0, 2, 4, 5, 7], [0, 2, 4, 5, 7, 9], [0, 2, 4, 5, 7, 9, 10]][t];
    chord.forEach((n, i) => { voice({ w: 'triangle', f: NOTES[n], d: 0.8 + t * 0.2, v: 0.08, dl: 0.08 + i * 0.05 }); voice({ w: 'sine', f: NOTES[n] * 2, d: 0.6 + t * 0.2, v: 0.035, dl: 0.08 + i * 0.05 }); });
    if (t >= 3) for (let i = 0; i < 10; i++) ping(NOTES[4 + (i % 7)] * 2, 0.03, 0.3, 0.4 + i * 0.05);
    if (t === 4) { voice({ w: 'sawtooth', fl: 'lowpass', ff: 1400, f: 261.6, d: 1.6, v: 0.05, a: 0.3, dl: 0.2 }); voice({ w: 'sawtooth', fl: 'lowpass', ff: 1400, f: 392, d: 1.6, v: 0.04, a: 0.3, dl: 0.2 }); }
    voice({ w: 'noise', fl: 'highpass', ff: 6500, d: 0.6 + t * 0.2, v: 0.04 + t * 0.015, a: 0.05, dl: 0.1 });
  },
  perfect(k) { const m = Math.pow(1.122, Math.max(0, (k || 1) - 1)); voice({ w: 'triangle', f: 2637 * m, d: 0.18, v: 0.09 }); voice({ w: 'sine', f: 3951 * m, d: 0.25, v: 0.05, dl: 0.03 }); voice({ w: 'noise', fl: 'highpass', ff: 6000, d: 0.12, v: 0.06 }); },
  tierUp(t) { // up a tier: a quick rising run that ends higher for each tier
    t = clamp(Math.round(t), 1, 4); for (let i = 0; i <= 2 + t; i++) { voice({ w: 'triangle', f: NOTES[Math.min(10, i + t * 1.5 | 0)], d: 0.22, v: 0.08, dl: i * 0.045 }); voice({ w: 'sine', f: NOTES[Math.min(10, i + t * 1.5 | 0)] * 2, d: 0.16, v: 0.035, dl: i * 0.045 }); }
    voice({ w: 'noise', fl: 'bandpass', ff: 1200, ff2: 6000, q: 2, d: 0.3, v: 0.07, a: 0.05 });
  },
  geoNew() { [7, 9, 10].forEach((n, i) => ping(NOTES[n], 0.07, 0.5, i * 0.09)); },
  tink(k) { ping(rnd(2600, 3300), 0.04 * k + 0.02, 0.12); },
  drill(k) { voice({ w: 'sawtooth', f: 150 - k * 45 + rnd(-6, 6), d: 0.09, v: 0.035, fl: 'lowpass', ff: 1400 }); voice({ w: 'noise', fl: 'bandpass', ff: rnd(1800, 2600) - k * 600, q: 2, d: 0.08, v: 0.05 }); }, // v45
  drillIdle(k) { voice({ w: 'sawtooth', f: 210 - k * 40, d: 0.12, v: 0.016, fl: 'lowpass', ff: 900 }); },
  overheat() { voice({ w: 'sawtooth', f: 160, f2: 40, d: 0.6, v: 0.08, fl: 'lowpass', ff: 1200, ff2: 200 }); voice({ w: 'noise', fl: 'highpass', ff: 3000, d: 0.8, v: 0.06, dl: 0.1 }); },
  heatBeep(k) { voice({ w: 'square', f: 1400 + k * 400, d: 0.06, v: 0.03, fl: 'lowpass', ff: 3000 }); },
  vac(k) { voice({ w: 'noise', fl: 'bandpass', ff: rnd(800, 1000), q: 0.7, d: 0.2, v: 0.035 * k, a: 0.04 }); },
  vacThunk() { voice({ w: 'sine', f: 240, f2: 110, d: 0.08, v: 0.08 }); voice({ w: 'noise', fl: 'bandpass', ff: 1200, d: 0.05, v: 0.05 }); },
  vacPlop() { voice({ w: 'sine', f: 160, f2: 90, d: 0.07, v: 0.05 }); },
  hiss(k) { voice({ w: 'noise', fl: 'highpass', ff: 3800, ff2: 2600, d: 0.45 * k + 0.15, v: 0.07 * k, a: 0.04 }); voice({ w: 'noise', fl: 'bandpass', ff: 6500, q: 3, d: 0.3, v: 0.03 * k, a: 0.05 }); },
  whoomph(k) { voice({ w: 'sine', f: 90, f2: 40, d: 0.35 * k + 0.1, v: 0.25 * Math.min(1.4, k) }); voice({ w: 'noise', fl: 'lowpass', ff: 900, ff2: 3000, d: 0.3 * k + 0.1, v: 0.2 * Math.min(1.4, k), a: 0.03 }); voice({ w: 'noise', fl: 'highpass', ff: 2500, d: 0.2, v: 0.05 * k, dl: 0.05 }); },
  splash(k) { voice({ w: 'noise', fl: 'bandpass', ff: rnd(900, 1400), ff2: 400, q: 1.5, d: 0.18 + 0.1 * k, v: 0.08 + 0.12 * k }); voice({ w: 'sine', f: rnd(500, 700), f2: 1200, d: 0.05, v: 0.05 * k }); for (let i = 0; i < 3; i++) voice({ w: 'sine', f: rnd(1300, 2200), f2: rnd(2200, 3000), d: 0.03, v: 0.03 * k, dl: rnd(0.04, 0.16) }); },
  drip() { voice({ w: 'sine', f: rnd(900, 1300), f2: rnd(1800, 2400), d: 0.06, v: 0.06 }); },
  rumble() { voice({ w: 'noise', fl: 'lowpass', ff: 350, d: 0.55, v: 0.28, a: 0.03 }); for (let i = 0; i < 6; i++) voice({ w: 'noise', fl: 'bandpass', ff: rnd(800, 2500), q: 3, d: 0.03, v: 0.07, dl: rnd(0, 0.4) }); }
};
// play a sound, at most once per `gap` seconds for that sound, and never more than a few dozen voices at once
function sfx(name, arg, gap) {
  if (!AC || !sfxOn || AC.state !== 'running') return;
  const now = AC.currentTime; if (now - (sfxLast[name] || -9) < (gap === undefined ? 0.035 : gap) || voices > 32) return; // v52: 32 voices at once (was 60): a blast's pile of rock thuds was a lot of audio nodes made at once
  sfxLast[name] = now; if (window.__sfxLog) window.__sfxLog.push(name);
  try { SFX[name](arg === undefined ? 1 : arg); } catch (e) { }
}
addEventListener('pointerdown', audioInit, true);
addEventListener('touchend', audioInit, true);

let shake = 0, hurtT = 0, holeY = null, holeT = 0;
// v40: plain stone leaves fewer loose rocks, except to the fists, and fewer still once the floor is cluttered
let punching = false;
// v56: only LOOSE rocks count here. Rocks in the pouch used to count too, so a full sack halved stone drops on its own.
// v67: gold that breaks without dropping a nugget says so: a burst of gold dust, and a word the first few times
function goldShatter(x, y) {
  spawnDust(x, y, 0, -60, 6, '#e8b84a'); spawnSparks(x, y, 0, -80, 3, true);
  const h = save.hz || (save.hz = {}); if ((h.shatTip || 0) < 4 && !(goldShatter.t > tNow - 1.5)) { goldShatter.t = tNow; h.shatTip = (h.shatTip || 0) + 1; persist();
    popups.push({ x, y: y - 10, text: h.shatTip <= 2 ? 'Gold shattered! The chisel saves more of it' : 'Shattered', t: 0, life: 1.8 }); }
}
function stoneDrop() { return (punching ? 0.55 : 0.12) * (rocks.length - (bag.count || 0) > 70 ? 0.5 : 1); }
function damageCell(gx, gy, dmg, vx, vy) {
  if (gx < 0 || gy < 0 || gx >= cols || gy >= rows) return false;
  const i = gy * cols + gx, m = grid[i];
  if (!m || UNBREAKABLE(m)) return false;
  if (m !== 8 && soak && soak[i] >= SOAK_MIN) { // v68: wet rock breaks with less, but a hard hit turns it to mud
    if (wetHard) { mudCell(i, m, vx, vy); return true; }
    dmg *= 1 + 1.5 * soak[i]; wetTouch(gx, gy);
  }
  hp[i] -= dmg;
  markDirty(gx, gy);
  if (m === 8) { const br = hp[i] <= 0; if (br) { grid[i] = 0; broken++; } boneHit(i, br); return br; }
  if (m === 10 && gasOf) gasStruck(i, hp[i] <= 0);
  if (hp[i] <= 0) {
    grid[i] = 0; broken++;
    if (Math.random() < 0.6) spawnSmoke(gx * CS + CS / 2, gy * CS + CS / 2, 1);
    const gl = chiselling ? (save.lv.gold || 0) : 0; // the prospector's chisels get more out of gold and gems
    // v51 (the chisel dropped too much): a plain chisel no longer splits gems, the prospector's splits one in four,
    // the assayer's every one in two (was 2 and 3 pieces). Gold: 45% / 67% / every block, and only the assayer's doubles, one in three
    if (chiselling && isGem(m) && (gl >= 2 || (gl === 1 && Math.random() < 0.25))) spawnRock(gx * CS + CS / 2, gy * CS + CS / 2, (Math.random() - 0.5) * 160, -140, m);
    const dropped = isGem(m) || Math.random() < (chiselling && m === 3 ? (gl >= 2 ? 1 : gl ? 0.67 : 0.45) : m === 1 ? stoneDrop() : 0.28);
    if (!dropped && m === 3) goldShatter(gx * CS + CS / 2, gy * CS + CS / 2);
    if (dropped) spawnRock(gx * CS + CS / 2, gy * CS + CS / 2, -vx * 0.1 + (Math.random() - 0.5) * 200, -vy * 0.1 - 100 - Math.random() * 160, m);
    if (chiselling && m === 3 && gl >= 2 && Math.random() < 0.34) { spawnRock(gx * CS + CS / 2, gy * CS + CS / 2, (Math.random() - 0.5) * 180, -120 - Math.random() * 100, m); spawnSparks(gx * CS + CS / 2, gy * CS + CS / 2, 0, -150, 4, true); }
    if (isGem(m)) { spawnSparks(gx * CS + CS / 2, gy * CS + CS / 2, 0, -200, 10, false); buzz(25); sfx('gem', m === 7 ? 0.7 : 1, 0.12); }
    return true;
  }
  return false;
}
function impact(x, y, vx, vy, s, charge) {
  if (toolWet) { s = IMPACT + (s - IMPACT) * WATER_SOFT; charge = 0; } // v67: a swing under water lands soft, and a charge fizzles
  const power = ((s - IMPACT) / 700 + 0.25) * (1 + charge * 3.2) * (pick.tool === 'pick' ? lvOf('pick').mul * (1 + qualOf('pick')) * (1 + 0.08 * rankSum('pick')) : pick.tool === 'chisel' ? 1 + 0.1 * rankSum('chisel') : 1);
  pick.heat = Math.min(1.4, pick.heat + 0.11 + Math.min(0.12, power * 0.04));
  const rad = CS * (0.9 + Math.min(4.2, power * 0.55));
  const cx = Math.floor(x / CS), cy = Math.floor(y / CS), cr = Math.ceil(rad / CS) + 1;
  const centreMat = matAt(x, y);
  wetHard = charge >= 0.9 || s > WET_HARD_S; // v68: judged by the swing itself, so a better pick isn't punished
  for (let gy = cy - cr; gy <= cy + cr; gy++) for (let gx = cx - cr; gx <= cx + cr; gx++) {
    const d = Math.hypot(gx * CS + CS / 2 - x, gy * CS + CS / 2 - y);
    if (d > rad) continue;
    damageCell(gx, gy, (0.9 + power * 1.6) * (1 - d * 0.7 / rad), vx, vy);
  }
  wetHard = false;
  crumbleCrumbs(cx, cy, cr + 2, vx, vy);
  if (charge >= 0.9) chargedBurst(x, y, vx, vy);
  const sk = clamp(power / 2, 0.15, 1);
  if (charge < 0.9) sfx(centreMat === 3 ? 'gold' : centreMat === 5 ? 'boulder' : 'stone', sk, 0.04);
  if (centreMat === 1) spawnSmoke(x, y, 2 + Math.min(5, power * 2 | 0));
  if (centreMat === 3) spawnSparks(x, y, vx, vy, 8 + Math.min(10, power * 4 | 0), true);
  const c = MAT[centreMat] ? MAT[centreMat].c : [120, 110, 100];
  spawnDust(x, y, -vx, -vy, 4 + Math.min(18, power * 5 | 0), `rgb(${c[0] + 40},${c[1] + 36},${c[2] + 30})`);
  if (power > 0.5) spawnDust(x, y, -vx, -vy, 3 + (charge * 14 | 0), '#ffd27a');
  shake = Math.min(9, shake + 0.8 + power * 1.4);
  buzz(Math.min(45, 8 + power * 10));
  return !solidPx(x, y);
}
// a charged strike lets it all out: a shower of sparks and a big cloud of smoke
function chargedBurst(x, y, vx, vy) {
  spawnSparks(x, y, vx, vy, 70, false); spawnSparks(x, y, vx, vy, 40, true);
  for (let k = 0; k < 4; k++) spawnSparks(x, y, (Math.random() - 0.5) * 1600, -600 - Math.random() * 600, 12, k % 2 === 0);
  spawnSmoke(x, y, 22);
  for (let k = 0; k < 10; k++) spawnSmoke(x + (Math.random() - 0.5) * 30, y + (Math.random() - 0.5) * 30, 1);
  spawnDust(x, y, -vx, -vy, 30, '#ffd27a');
  shake = Math.min(14, shake + 6); buzz(70); sfx('boom', 1, 0.15);
}
// a cell knocked loose by settling or a fracture: it crumbles, and sometimes leaves a rock
function breakLoose(i, chance) {
  let m = grid[i]; if (!m || m === 9) return;
  const x = i % cols, y = (i / cols) | 0, px = x * CS + CS / 2, py = y * CS + CS / 2;
  if (m !== 8 && typeof grayOut === 'function' && grayOut(px, py)) m = 1; // v64: a gas blast leaves only grey rock
  if (m !== 8 && soak && soak[i] >= SOAK_MIN) { mudCell(i, m, 0, 0); return; } // v68: shaken loose while soaked: it slumps into mud
  grid[i] = 0; broken++; markDirty(x, y);
  if (m === 8) { boneHit(i, true); return; }
  if (isGem(m) || Math.random() < chance * (m === 1 ? 0.5 : 1)) spawnRock(px, py, (Math.random() - 0.5) * 140, -60 - Math.random() * 90, m);
  if (m === 2 || m === 5) { if (Math.random() < 0.4) spawnSparks(px, py, 0, -100, 2, false); } else if (Math.random() < 0.3) spawnSmoke(px, py, 1);
}
// after breaking: anything left hanging in the air with nothing holding it falls away, and small leftover bits of
// dark rock near the break crumble too (nobody wants to charge the pick again for seven stray dark cells)
function settleGrid() {
  const N = cols * rows;
  if (!prevGrid || prevGrid.length !== N) { prevGrid = grid.slice(); return; }
  const changed = []; for (let i = 0; i < N; i++) if (prevGrid[i] && !grid[i]) changed.push(i);
  if (!changed.length) return;
  const seen = new Uint8Array(N), st = [];
  const seed = i => { if (grid[i] && !seen[i]) { seen[i] = 1; st.push(i); } };
  for (let x = 0; x < cols; x++) { seed(x); seed((rows - 1) * cols + x); }
  for (let y = 0; y < rows; y++) { seed(y * cols); seed(y * cols + cols - 1); }
  while (st.length) {
    const i = st.pop(), x = i % cols, y = (i / cols) | 0;
    if (x > 0) seed(i - 1); if (x < cols - 1) seed(i + 1); if (y > 0) seed(i - cols); if (y < rows - 1) seed(i + cols);
  }
  let fell = 0;
  for (let i = 0; i < N; i++) if (grid[i] && !seen[i]) {
    if (grid[i] === 8) { const f = fossilOf(i); if (f && !f.done) { f.seen = true; popFossil(f); continue; } }
    breakLoose(i, 0.3); fell++;
  }
  // leftover dark rock near the break
  const near = new Uint8Array(N);
  for (const i of changed) { const x = i % cols, y = (i / cols) | 0; for (let dy = -3; dy <= 3; dy++) for (let dx = -3; dx <= 3; dx++) { const xx = x + dx, yy = y + dy; if (xx >= 0 && yy >= 0 && xx < cols && yy < rows) near[yy * cols + xx] = 1; } }
  const done = new Uint8Array(N);
  for (let i0 = 0; i0 < N; i0++) {
    if (!near[i0] || grid[i0] !== 2 || done[i0]) continue;
    const comp = [], q = [i0]; done[i0] = 1;
    while (q.length && comp.length <= 12) {
      const i = q.pop(); comp.push(i); const x = i % cols, y = (i / cols) | 0;
      for (const j of [x > 0 ? i - 1 : -1, x < cols - 1 ? i + 1 : -1, y > 0 ? i - cols : -1, y < rows - 1 ? i + cols : -1]) if (j >= 0 && grid[j] === 2 && !done[j]) { done[j] = 1; q.push(j); }
    }
    if (comp.length <= 12) for (const i of comp) breakLoose(i, 0.35);
  }
  if (fell > 6) { shake = Math.min(8, shake + 2); buzz(25); sfx('rumble', 1, 0.3); }
  prevGrid.set(grid);
}
