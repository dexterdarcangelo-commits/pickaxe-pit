"use strict";
// Part of Pickaxe Pit. All js/ files share one global scope, loaded in the order index.html lists them. See CLAUDE.md.
// ---------- rocks + dust ----------
const rocks = [];
const dust = [];
const smoke = [];
const sparks = [];
// v63: fewer particles on lower graphics settings (whole numbers kept fair by rounding at random)
const FX_N = [0.4, 0.7, 1];
function fxN(n) { const m = n * FX_N[Math.max(0, Math.min(2, 2 - gfx.lv))]; return Math.floor(m) + (Math.random() < m % 1 ? 1 : 0); }
function spawnSmoke(x, y, n) {
  n = fxN(n);
  for (let k = 0; k < n; k++) {
    if (smoke.length > 230) smoke.shift();
    smoke.push({ x: x + (Math.random() - 0.5) * 6, y: y + (Math.random() - 0.5) * 6, vx: (Math.random() - 0.5) * 40, vy: -20 - Math.random() * 30,
      r: 3 + Math.random() * 4, t: 0, life: 0.9 + Math.random() * 0.9, shade: 120 + Math.random() * 50 | 0 });
  }
}
function spawnSparks(x, y, vx, vy, n, gold) {
  n = fxN(n);
  const sp = Math.hypot(vx, vy) || 1;
  for (let k = 0; k < n; k++) {
    if (sparks.length > 460) sparks.shift();
    // fly back off the surface, fanned out
    const a = Math.atan2(-vy, -vx) + (Math.random() - 0.5) * 2.2, s = 250 + Math.random() * 550 + Math.min(400, sp * 0.3);
    sparks.push({ x, y, vx: Math.cos(a) * s, vy: Math.sin(a) * s - 80, t: 0, life: 0.18 + Math.random() * 0.35, gold });
  }
}
let chiselling = false; // set while the chisel is working: it frees gold and emeralds cleanly
function spawnRock(x, y, vx, vy, m) {
  if (rocks.length >= MAX_ROCKS) {
    // v52: the oldest loose PLAIN stone crumbles to make room (it used to be the oldest loose rock of any kind, gold included)
    // v56: of those, the one farthest from this break, so rubble where you're digging never vanishes in front of you
    let k = -1, bd = -1; for (let j = 0; j < rocks.length; j++) { const r = rocks[j]; if (r.inside || r.held || r.sh || valuable(r)) continue; const d = (r.x - x) ** 2 + (r.y - y) ** 2 + (r.sl ? 1e6 : 0); if (d > bd) { bd = d; k = j; } }
    if (k < 0) k = rocks.findIndex(r => !r.inside && !r.held && !r.sh);
    // v56: a break always gives its rock. When nothing loose can make room (it's all in the pouch, held or on the
    // shovel) the new rock used to be silently skipped; now it's let through, up to a hard ceiling a little higher.
    if (k >= 0) { const o = rocks[k]; spawnDust(o.x, o.y, 0, -30, 3, o.col); rocks.splice(k, 1); }
    else if (rocks.length >= MAX_ROCKS + 80) return;
  }
  if (m === 10 || m === 11) m = 1; // v51: gas and seep rock break into plain stone
  const r = CS * (0.55 + Math.random() * 0.45);
  const base = MAT[m].c;
  const ore = m === 3 && (chiselling || Math.random() < 0.6), gem = isGem(m), ruby = m === 7;
  const v = (Math.random() - 0.5) * 20;
  const col = ruby ? `rgb(${214 + v | 0},${46 + v | 0},${70 + v | 0})` : gem ? `rgb(${70 + v | 0},${200 + v | 0},${140 + v | 0})` : ore ? `rgb(${218 + v | 0},${168 + v | 0},${70})` : `rgb(${base[0] + 14 + v | 0},${base[1] + 12 + v | 0},${base[2] + 10 + v | 0})`;
  const shade = ruby ? '#5c1220' : gem ? '#1d5c3c' : ore ? '#6e4a18' : `rgb(${base[0] * 0.5 | 0},${base[1] * 0.5 | 0},${base[2] * 0.5 | 0})`;
  const shape = [];
  const nv = 6 + (Math.random() * 3 | 0);
  for (let k = 0; k < nv; k++) {
    const a = (k / nv) * Math.PI * 2 + Math.random() * 0.4;
    shape.push(Math.cos(a) * r * (0.8 + Math.random() * 0.3), Math.sin(a) * r * (0.8 + Math.random() * 0.3));
  }
  return rocks[rocks.push({ x, y, px: x - vx * DT, py: y - vy * DT, r, m: r * r * (ore ? 0.03 : 0.02), col, shade, shape, ore,
    mat: m, gem, ruby, ph: Math.random() * 20, inside: false, held: false, feed: 0, ox: 0, oy: 0, ix: 0, iy: 0,
    // v52: every field a rock ever gets, set up front, so all rocks share one shape (fields added later in different
    // orders, and 'delete r.sh', made the hot physics loops look each one up the slow way)
    r0: r, sl: false, st: 0, wk: 0, ax: x, ay: y, touch: false, floor: false, onR: false, hv: 0, gT: false, po: 0, noFeed: 0, siftT: 0,
    wet: false, sh: null, pocketed: false, spr: null, sprK: -1, sprN: 0, slot: -1, slotK: -1, seenF: 0, inL: false, lx: 0, ly: 0, lK: -1, lspr: -1 }) - 1];
}
function spawnDust(x, y, vx, vy, n, col) {
  n = fxN(n);
  for (let k = 0; k < n; k++) {
    if (dust.length > 500) dust.shift();
    const a = Math.random() * Math.PI * 2, s = 40 + Math.random() * 260;
    dust.push({ x, y, vx: Math.cos(a) * s + vx * 0.1, vy: Math.sin(a) * s + vy * 0.1 - 60, life: 0.35 + Math.random() * 0.5, t: 0, size: 1 + Math.random() * 2.2, col });
  }
}
function buzz(ms) { if (save.vib === false) return; try { if (navigator.vibrate) navigator.vibrate(ms | 0); } catch (e) { } }
