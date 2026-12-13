"use strict";
// Part of Pickaxe Pit. All js/ files share one global scope, loaded in the order index.html lists them. See CLAUDE.md.
// ---------- v51: depth hazards: gas pockets (from depth 5) and water seeps (from depth 7) ----------
// Both sit in the wall like any other rock and give themselves away only by a tell: gas rock is stone with a few
// yellow-green flecks, seep rock is a damp blue-grey. They change how you dig.
// Gas: break into a pocket (or lay it open) and it hisses out as a drifting yellow haze. Sparks set the haze alight
// (gold and dark rock throw sparks, so do charged strikes, fuses and lit matches; plain stone and the chisel on stone
// don't). A burning haze flashes through, scorches the rock round it and knocks the tool out of your hand; if the flame
// reaches the pocket, the pocket itself goes off like a small stick of dynamite. Dynamite near a pocket sets it off too.
// Or you vent it: wait for the haze to thin out, or suck it up with the vacuum. A vented pocket turns to plain stone.
// Water: a seep opened to the air runs until it's dry, and the water fills the pit from the bottom up and stays (v67).
// Rocks in it sink slowly, a burning haze goes out over it, a fuse or a match in it is soaked, and a tool under it
// hits soft. The pump and the vacuum get it out.
// v68: wet rock. Rock that water stands against soaks it up, a block or two deep (and rock round a seep is damp
// already), and goes dark and glossy. Soaked rock breaks with less, up to 2.5x per hit, but a hard swing, a charged
// strike, a hard chisel ram or a blast turns it to mud: it slumps away and anything in it (gold, a gem) is lost.
// It dries out over a couple of minutes once the water's gone.
const GAS_FROM = 5, WATER_FROM = 7;
const pockets = [], gas = [], springs = [];
let gasOf = null, water = null, wnx = null, wetN = 0, wT = 0, wFlip = 0, gasT = 0, gasNearT = 0, springT = 0, gasHurtT = 0;
const waterIdx = (px, py) => { const x = Math.floor(px / CS), y = Math.floor(py / CS); return (x < 0 || y < 0 || x >= cols || y >= rows) ? -1 : y * cols + x; };
const wetAt = (px, py) => { if (!wetN || !water) return 0; const i = waterIdx(px, py); return i < 0 ? 0 : water[i]; };
function hazardArrays() { const N = cols * rows; gasOf = new Int16Array(N); gasF = new Float32Array(N); gasF2 = new Float32Array(N); water = new Float32Array(N); wnx = new Float32Array(N); soak = new Float32Array(N); }
function placeHazards(d, face0, bandX, floorTop) {
  if (!gasOf || gasOf.length !== cols * rows) hazardArrays();
  pockets.length = 0; gas.length = 0; springs.length = 0; gasOf.fill(0); water.fill(0); wnx.fill(0); wetN = 0; soak.fill(0); soakN = 0; soakT = 0; wVol = 0; wFill = 0; wFillT = 0; wOut.length = 0; gasF.fill(0); gasSum = 0; gasBox = null; gasThick = false; grayZone = null;
  if (d < GAS_FROM && d < WATER_FROM) return;
  // a spot with solid rock all round it (no air, bone, boulder, gems or other hazards within two blocks)
  const ok = (x, y, R) => { for (let dy = -R - 2; dy <= R + 2; dy++) for (let dx = -R - 2; dx <= R + 2; dx++) {
      const xx = x + dx, yy = y + dy; if (xx < 2 || yy < 1 || xx >= cols || yy >= rows - 2) return false;
      const m = grid[yy * cols + xx]; if (!m || m === 5 || m === 6 || m === 7 || m === 8 || m === 10 || m === 11) return false; }
    return true; };
  const place = (n, mat, R0, R1, yLo, yHi, made) => { for (let tries = 0; n > 0 && tries < 400; tries++) {
      const R = R0 + Math.random() * (R1 - R0), Ri = Math.ceil(R), span = Math.max(1, bandX - face0 - 8 - 2 * Ri);
      const x = Math.floor(face0 + 4 + Ri + Math.random() * span), y = Math.floor(yLo + Math.random() * Math.max(1, yHi - yLo));
      if (!ok(x, y, Ri)) continue;
      const cells = [];
      for (let dy = -Ri; dy <= Ri; dy++) for (let dx = -Ri; dx <= Ri; dx++) {
        const q = Math.hypot(dx, dy * 1.25) / R + (vnoise((x + dx) * 0.6 + 200, (y + dy) * 0.6) - 0.5) * 0.5; if (q > 1) continue;
        const i = (y + dy) * cols + x + dx; if (grid[i] === 9) continue; grid[i] = mat; cells.push(i);
      }
      if (cells.length >= 4) { made(cells, x, y); n--; }
    } };
  if (d >= GAS_FROM) place(Math.min(3, 1 + Math.floor((d - GAS_FROM) / 3)), 10, 2.2, 3.6, 4, floorTop - 4, (cells, x, y) => {
    const P = { cells, amt: Math.min(36, Math.round(cells.length * 1.2)), max: 0, open: false, x: (x + 0.5) * CS, y: (y + 0.5) * CS, jet: null, jetAcc: 0, torch: -1, hole: 0, careless: false, fuse: false, near: 0, rad: Math.sqrt(cells.length) * CS * 0.6 }; P.max = P.amt;
    pockets.push(P); for (const i of cells) gasOf[i] = pockets.length; });
  if (d >= WATER_FROM) place(Math.min(3, 1 + Math.floor((d - WATER_FROM) / 3)), 11, 1.4, 2.4, 3, Math.max(5, floorTop * 0.55), cells => {
    springs.push({ cells, res: Math.min(360, cells.length * 30), open: false, out: -1 }); }); // v67: enough to flood a few rows of the pit
}
// ---- gas ----
// v64: a punctured pocket just keeps leaking. What leaks out hangs in the dug-out rock as a cloud (gasF: how
// much gas each open block holds) that rises and spreads to fill the space. ANY spark lights it: the pick's or the
// drill's sparks, a match, a fuse, dynamite. A thin cloud only flares off with a whoosh, but once a cloud holds
// GAS_BOOM or more it all goes up, and the blast leaves nothing but plain grey rock. Nothing blows by itself any more:
// v63 set a pocket off when it was smashed or opened by more than three holes at once, and a chisel with upgrades
// (bigger, stronger rams) opened that many in one hit, which is why chiselled pockets kept exploding.
const GAS_BOOM = 10, GAS_IGN = 0.006, GAS_D = 0.18, GAS_UP = 0.05;
let gasF = null, gasF2 = null, gasSum = 0, gasStepT = 0, gasBox = null, gasThick = false, grayZone = null, gasCloudN = 0;
const gasOpen = j => !grid[j] && !(water && water[j] > 0.6);
function gasGrow(i) { const x = i % cols, y = (i / cols) | 0, B = gasBox; if (!B) { gasBox = { x0: x, y0: y, x1: x, y1: y }; return; }
  if (x < B.x0) B.x0 = x; if (x > B.x1) B.x1 = x; if (y < B.y0) B.y0 = y; if (y > B.y1) B.y1 = y; }
// leaked gas settles into the block it's in (or the nearest open one, if it ended up against rock)
function gasAdd(px, py, a) {
  if (!gasF || !(a > 0)) return;
  const x = Math.floor(px / CS), y = Math.floor(py / CS);
  for (const [dx, dy] of [[0, 0], [0, -1], [-1, 0], [1, 0], [0, 1], [-1, -1], [1, -1], [-1, 1], [1, 1]]) {
    const xx = x + dx, yy = y + dy; if (xx < 0 || yy < 0 || xx >= cols || yy >= rows) continue;
    const j = yy * cols + xx; if (!gasOpen(j)) continue; gasF[j] += a; gasSum += a; gasGrow(j); return;
  }
}
// 15 times a second: each open block shares its gas with its open neighbours, a little rises, and it slowly thins out
// (fast at the edges of the screen, where it drifts away into the cave)
function gasFieldStep() {
  const B = gasBox; if (!B) return;
  const x0 = Math.max(0, B.x0 - 1), x1 = Math.min(cols - 1, B.x1 + 1), y0 = Math.max(0, B.y0 - 1), y1 = Math.min(rows - 1, B.y1 + 1);
  const F = gasF, G = gasF2; let sum = 0, nb = null;
  for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
    const i = y * cols + x, g = F[i];
    if (!gasOpen(i)) { G[i] = 0; if (g > 0) { const up = y > 0 && gasOpen(i - cols) ? i - cols : -1; if (up >= 0) F[up] += g; F[i] = 0; } continue; } // rock or water came in: it's pushed up
    let v = g;
    if (x > 0 && gasOpen(i - 1)) v += GAS_D * (F[i - 1] - g);
    if (x < cols - 1 && gasOpen(i + 1)) v += GAS_D * (F[i + 1] - g);
    const upO = y > 0 && gasOpen(i - cols), dnO = y < rows - 1 && gasOpen(i + cols);
    if (upO) v += GAS_D * (F[i - cols] - g) - GAS_UP * g;
    if (dnO) v += GAS_D * (F[i + cols] - g) + GAS_UP * F[i + cols];
    v *= x <= 1 || y <= 1 || x >= cols - 2 ? 0.86 : 0.9994;
    if (v < 2e-5) v = 0;
    G[i] = v;
    if (v) { sum += v; if (!nb) nb = { x0: x, y0: y, x1: x, y1: y }; else { if (x < nb.x0) nb.x0 = x; if (x > nb.x1) nb.x1 = x; if (y < nb.y0) nb.y0 = y; if (y > nb.y1) nb.y1 = y; } }
  }
  for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) { const i = y * cols + x; F[i] = G[i]; }
  gasBox = nb; gasSum = sum;
  // a warning once a cloud is nearly thick enough to blow
  const thick = sum >= GAS_BOOM * 0.75;
  if (thick && !gasThick) { gasTip('The gas is building up! One spark now and it all blows'); sfx('hiss', 1.2, 0.2); }
  gasThick = thick || (gasThick && sum > GAS_BOOM * 0.5);
}
function gasPuff(x, y, vx, vy, burn, o) {
  if (gas.length >= 220) { const k = gas.findIndex(p => p.burn < 0); const q = gas[k >= 0 ? k : 0]; if (q.amt && q.burn < 0) gasAdd(q.x, q.y, q.amt); gas.splice(k >= 0 ? k : 0, 1); }
  const p = { x, y, vx, vy, r: 7 + Math.random() * 5, r1: 0, t: 0, life: 7 + Math.random() * 4, burn: burn ? 0 : -1, fx: !!burn, bl: 0.4, jet: false, hot: false, amt: 0, wait: 0, src: null };
  if (o) Object.assign(p, o);
  gas.push(p); return p;
}
const gasBlocked = (x, y) => y < 3 || x < 2 || solidPx(x, y) || wetAt(x, y) > 0.6;
function gasTip(text) {
  const h = save.hz || (save.hz = {}); h.tips = h.tips || {}; if ((h.tips[text] || 0) >= 2) return; h.tips[text] = (h.tips[text] || 0) + 1; persist();
  popups.push({ x: camX + W / 2, y: H * 0.26, text, t: 0, big: true, life: 3.2 });
}
let fireDmg = false; // set while flame or a blast is doing the damage, not your tool
function gasStruck(i, broke) {
  if (fireDmg) return;
  const P = pockets[gasOf[i] - 1]; if (!P || P.amt <= 0 || P.open) return;
  gasTip('Gas rock! Once it leaks, flare it off with a match before it builds up');
}
function ventPocket(P) {
  P.amt = 0;
  for (const i of P.cells) { gasOf[i] = 0; if (grid[i] === 10) { grid[i] = 1; markDirty(i % cols, (i / cols) | 0); } }
  const flared = P.torch >= 0; P.jet = null; P.torch = -1;
  popups.push({ x: P.x, y: P.y - 16, text: flared ? 'Flared off safely' : 'Pocket empty', t: 0, big: flared });
  if (flared) { sfx('fizz', 1, 0.2); spawnSmoke(P.x, P.y, 4); }
  updateHud();
}
// v64: a blast from gas leaves only plain grey rock behind, whatever was in the wall there
const grayOut = (px, py) => grayZone && tNow < grayZone.t && Math.hypot(px - grayZone.x, py - grayZone.y) < grayZone.R;
// the whole pocket goes up at once (dynamite next to it, or a cloud blowing at its hole): scaled by the gas still in it
function pocketBlow(P) {
  if (P.amt <= 0 || !pockets.includes(P)) return;
  let sx = 0, sy = 0, n = 0; for (const i of P.cells) { sx += (i % cols) * CS + CS / 2; sy += ((i / cols) | 0) * CS + CS / 2; n++; }
  const x = sx / n, y = sy / n, fill = P.amt / (P.max || P.amt), R = clamp((20 + Math.sqrt(P.max || P.amt) * 8) * (0.55 + 0.45 * fill), 24, 72); // a pocket you've let run down blows smaller
  P.amt = 0; P.jet = null; P.torch = -1; for (const i of P.cells) { gasOf[i] = 0; if (grid[i] === 10) { grid[i] = 0; broken++; markDirty(i % cols, (i / cols) | 0); } }
  gasBlast(x, y, R, fill);
  popups.push({ x, y: y - R * 0.7, text: fill > 0.6 ? 'KABOOM!' : 'Gas pocket blew!', t: 0, big: true, life: 1.6 });
  updateHud();
}
function knockTool(k) {
  if (pickPtr === null || gasHurtT > 0) return;
  gasHurtT = 0.8; pickPtr = null; pick.held = false; fingerFrom = fingerTo = fingerCur = null; pick.stuck = null;
  pick.vy -= 200 * k; pick.vx += (Math.random() - 0.5) * 300 * k; pick.w += (Math.random() - 0.5) * 30;
  hurtT = Math.max(hurtT, 0.35 + 0.4 * k); buzz(160); sfx('hurt', 0.7, 0.3);
}
function gasBlast(x, y, R, fill) {
  grayZone = { x, y, R: R * 2.2, t: tNow + 1 };
  const cx = Math.floor(x / CS), cy = Math.floor(y / CS), cr = Math.ceil(R / CS) + 1;
  fireDmg = true;
  for (let gy = cy - cr; gy <= cy + cr; gy++) for (let gx = cx - cr; gx <= cx + cr; gx++) {
    if (gx < 0 || gy < 0 || gx >= cols || gy >= rows) continue;
    const i = gy * cols + gx, d = Math.hypot(gx * CS + CS / 2 - x, gy * CS + CS / 2 - y);
    if (grid[i] === 8) { if (d < R * 1.8) damageCell(gx, gy, 0.85 * (1 - d / (R * 1.8)) * MAT[8].hp, 0, 0); continue; } // the shock cracks bone (v63: harder and farther)
    if (d < R * (0.62 + 0.35 * vnoise(gx * 0.45 + x, gy * 0.45))) breakLoose(i, 0.25);
    if (water && water[i] && d < R) waterTake(i, 0.7);
  }
  fireDmg = false;
  for (const r of rocks) { if (r.inside) continue; const dx = r.x - x, dy = r.y - y, d = Math.hypot(dx, dy); if (d > R * 2 || d < 1) continue;
    const kick = (1 - d / (R * 2)) * 900 * DT; r.sl = false; r.held = false; r.px = r.x - dx / d * kick; r.py = r.y - dy / d * kick - 200 * DT * (1 - d / (R * 2)); }
  { const g = wpt(0, 0), d = Math.hypot(g.x - x, g.y - y), t = wpt(pick.tipLoc.a, pick.tipLoc.b), d2 = Math.hypot(t.x - x, t.y - y);
    if (Math.min(d, d2) < R * 1.5) knockTool(1 - Math.min(d, d2) / (R * 1.5)); }
  if (bag.cen) { const dx = bag.cen.x - x, dy = bag.cen.y - y, d = Math.hypot(dx, dy); if (d < R * 2.2 && d > 1) { const k = 1 - d / (R * 2.2), kick = k * 700 * DT; if (bag.carry !== null) { bag.carry = null; bag.carryAt = null; bag.carryIdx = null; } bag.moved = true;
      for (const q of bag.pts) { q.px = q.x - dx / d * kick; q.py = q.y - dy / d * kick; } for (const r of rocks) if (r.inside) { r.px = r.x - dx / d * kick; r.py = r.y - dy / d * kick; } } }
  spawnSparks(x, y, 0, -300, 40, true); spawnSparks(x, y, 0, 300, 20, false);
  // v63: a rolling fireball: burning gas thrown out in a ring and a hot core that billows up, then smoke
  const big = clamp(R / 50, 0.5, 1.4), nF = Math.round(18 + 22 * big);
  for (let k = 0; k < nF; k++) { const a = k / nF * 6.283 + Math.random() * 0.3, v = (180 + Math.random() * 260) * big;
    gasPuff(x + Math.cos(a) * 4, y + Math.sin(a) * 4, Math.cos(a) * v, Math.sin(a) * v - 60, true, { r: 6 + Math.random() * 6, r1: 14, bl: 0.55 + Math.random() * 0.5, jet: true }); }
  for (let k = 0; k < 8; k++) gasPuff(x + (Math.random() - 0.5) * R * 0.4, y + (Math.random() - 0.5) * R * 0.4, (Math.random() - 0.5) * 60, -40 - Math.random() * 90, true, { r: 10 + Math.random() * 8, bl: 0.8 + Math.random() * 0.5, hot: true });
  for (let k = 0; k < 26 && fxQ(); k++) { if (sparks.length > 460) sparks.shift(); const a = -Math.PI / 2 + (Math.random() - 0.5) * 2.6, v = 120 + Math.random() * 320; // embers: slow, long-lived, they rain down
    sparks.push({ x: x + (Math.random() - 0.5) * R * 0.5, y: y + (Math.random() - 0.5) * R * 0.5, vx: Math.cos(a) * v, vy: Math.sin(a) * v, t: 0, life: 0.8 + Math.random() * 0.9, gold: true }); }
  for (let k = 0; k < 12; k++) spawnSmoke(x + (Math.random() - 0.5) * R, y + (Math.random() - 0.5) * R, 2);
  setTimeout(() => { for (let k = 0; k < 10; k++) spawnSmoke(x + (Math.random() - 0.5) * R * 1.2, y - R * 0.3 + (Math.random() - 0.5) * R, 2); }, 350);
  flashes.push({ x, y, t: 0, R: R * 2.2 }); flashes.push({ x, y, t: 0, R: R * 3.2, shock: true });
  glows.push({ x, y, R: R * 3, t: 0, life: 0.9, col: RAY_C.au[1] }); boomFlash = Math.max(boomFlash, 0.5 * big);
  { const m = dyn.match; if (m && m.lit > 0 && Math.hypot(m.x - x, m.y - y) < R * 2) { m.lit = 0; m.rub = 0; spawnSmoke(m.x, m.y - 10, 2); sfx('matchOut', 1, 0.3); } } // the blast blows your match out
  shake = Math.min(24, shake + 12 + 6 * big); buzz(220); sfx('dynamite', 0.6 + 0.4 * big, 0.2); sfx('whoomph', 1.4, 0.05); sfx('rumble', 1, 0.3);
}
// a spark in the cloud: the flame runs through every block of it that's joined up. Under GAS_BOOM it's a harmless
// flare that sweeps out from the spark; at GAS_BOOM or more the whole cloud explodes where it's thickest.
function gasLight(i0) {
  if (!gasF || gasF[i0] < GAS_IGN) return;
  const N = cols * rows, seen = new Uint8Array(N), st = [i0], cells = []; seen[i0] = 1;
  let amt = 0, sx = 0, sy = 0;
  while (st.length) {
    const i = st.pop(), g = gasF[i]; cells.push(i); amt += g; sx += (i % cols) * g; sy += ((i / cols) | 0) * g;
    const x = i % cols, y = (i / cols) | 0;
    for (const j of [x > 0 ? i - 1 : -1, x < cols - 1 ? i + 1 : -1, y > 0 ? i - cols : -1, y < rows - 1 ? i + cols : -1]) if (j >= 0 && !seen[j] && gasF[j] > GAS_IGN * 0.3 && gasOpen(j)) { seen[j] = 1; st.push(j); }
  }
  for (const i of cells) { gasF[i] = 0; } gasSum = Math.max(0, gasSum - amt);
  const ix = (i0 % cols + 0.5) * CS, iy = (((i0 / cols) | 0) + 0.5) * CS, boom = amt >= GAS_BOOM;
  const cx = (sx / amt + 0.5) * CS, cy = (sy / amt + 0.5) * CS;
  // the flame sweeps out from the spark through the cloud: burning puffs that light up one after another
  const step = Math.max(1, Math.ceil(cells.length / (fxQ() ? 110 : 60)));
  for (let k = 0; k < cells.length; k += step) {
    const i = cells[k], x = (i % cols + 0.5) * CS + (Math.random() - 0.5) * CS, y = (((i / cols) | 0) + 0.5) * CS + (Math.random() - 0.5) * CS;
    const d = Math.hypot(x - ix, y - iy), dens = Math.min(1, gasF2[i] * 40 + 0.4);
    gasPuff(x, y, (Math.random() - 0.5) * 30, -20 - Math.random() * 40, true, { r: 5 + 5 * dens, r1: 0, bl: 0.3 + Math.random() * 0.3 * dens, wait: d / (boom ? 700 : 320) });
  }
  // an open jet in the cloud catches too: a thin cloud lights it as a torch (it flares the pocket off), a thick one
  // blows the pocket along with it
  for (const P of pockets) { const J = P.jet; if (!J || P.amt <= 0 || (P.torch >= 0 && !boom)) continue;
    const jx = Math.floor(J.x / CS), jy = Math.floor(J.y / CS); let hit = false;
    for (let dy = -2; dy <= 2 && !hit; dy++) for (let dx = -2; dx <= 2 && !hit; dx++) { const xx = jx + dx, yy = jy + dy; if (xx >= 0 && yy >= 0 && xx < cols && yy < rows && seen[yy * cols + xx]) hit = true; }
    if (!hit) continue;
    if (boom) setTimeout(() => pocketBlow(P), 140); else setTimeout(() => { if (P.jet && P.amt > 0 && P.torch < 0) torchOn(P); }, Math.hypot(J.x - ix, J.y - iy) / 320 * 1000);
  }
  if (boom) {
    const R = clamp(24 + Math.sqrt(amt) * 9, 30, 96);
    setTimeout(() => {
      gasBlast(cx, cy, R, 1);
      // the whole cloud burns at once, so the rock all round it is blown out too, not just at the middle
      let far = 0; for (const i of cells) far = Math.max(far, Math.hypot((i % cols + 0.5) * CS - cx, (((i / cols) | 0) + 0.5) * CS - cy));
      grayZone = { x: cx, y: cy, R: Math.max(R * 2.2, far + CS * 4), t: tNow + 1 };
      fireDmg = true;
      for (const i of cells) { const x = i % cols, y = (i / cols) | 0;
        for (let dy = -2; dy <= 2; dy++) for (let dx = -2; dx <= 2; dx++) { const xx = x + dx, yy = y + dy; if (xx < 0 || yy < 0 || xx >= cols || yy >= rows) continue;
          const j = yy * cols + xx, m = grid[j]; if (!m || m === 9 || m === 10) continue; const r = Math.hypot(dx, dy); if (r > 2.2 || Math.random() > (r <= 1.5 ? 0.85 : 0.35)) continue;
          if (m === 8) damageCell(xx, yy, 0.4 * MAT[8].hp, 0, 0); else breakLoose(j, 0.25); } }
      fireDmg = false;
      popups.push({ x: cx, y: cy - R * 0.7, text: 'KABOOM!', t: 0, big: true, life: 1.6 }); updateHud(); }, 90);
    sfx('whoomph', 1.4, 0.05);
  } else {
    popups.push({ x: ix, y: iy - 18, text: 'Whoosh! Flared off', t: 0, big: amt > 2 });
    sfx('whoomph', 0.5 + Math.min(1, amt / GAS_BOOM), 0.06); shake = Math.min(10, shake + 1 + amt * 0.4); buzz(40);
  }
  gasThick = false;
}
function gasLightAt(px, py) { if (!gasF || gasSum < GAS_IGN) return false; const i = waterIdx(px, py); if (i < 0 || gasF[i] < GAS_IGN) return false; gasLight(i); return true; }
// a jet puff caught by a spark: the jet becomes a torch, and the cloud round it goes too
function igniteGas(p) {
  if (p.burn >= 0) return;
  if (wetAt(p.x, p.y) > 0.3) { sfx('sizzle', 0.6, 0.2); if (p.amt) gasAdd(p.x, p.y, p.amt); p.amt = 0; p.life = p.t; return; } // it just goes out over water
  p.burn = 0; p.fx = true; p.amt = 0; p.bl = 0.3;
  const P = p.src; if (P && P.jet && P.amt > 0 && P.torch < 0) torchOn(P);
  gasLightAt(p.x, p.y);
  shake = Math.min(10, shake + 0.6); sfx('whoomph', 0.4, 0.06);
}
function torchOn(P) {
  P.torch = 1; sfx('whoomph', 1, 0.05); sfx('ignite', 1, 0.1); shake = Math.min(12, shake + 4); buzz(60);
  popups.push({ x: P.jet.x, y: P.jet.y - 18, text: 'Flaring it off', t: 0, big: true });
}
// a blast nearby (dynamite) lights the cloud and the puffs round it, and sets off every pocket it reaches
function gasNearBlast(x, y, R) {
  for (const p of gas) if (Math.hypot(p.x - x, p.y - y) < R * 2) igniteGas(p);
  if (gasF && gasSum > GAS_IGN) { const cx = Math.floor(x / CS), cy = Math.floor(y / CS), cr = Math.ceil(R * 2 / CS); let best = -1, bd = 1e9;
    for (let gy = cy - cr; gy <= cy + cr; gy++) for (let gx = cx - cr; gx <= cx + cr; gx++) { if (gx < 0 || gy < 0 || gx >= cols || gy >= rows) continue; const i = gy * cols + gx; if (gasF[i] < GAS_IGN) continue; const d = Math.hypot(gx - cx, gy - cy); if (d < bd) { bd = d; best = i; } }
    if (best >= 0) gasLight(best); }
  for (const P of pockets) if (P.amt > 0) for (const i of P.cells) { if (Math.hypot((i % cols) * CS + CS / 2 - x, ((i / cols) | 0) * CS + CS / 2 - y) < R * 1.35) { setTimeout(() => pocketBlow(P), 160); break; } }
}
function gasTick(dt) {
  gasHurtT = Math.max(0, gasHurtT - dt);
  // v63: pockets are under pressure. Find each open pocket's holes every tenth of a second; the gas jets out of them
  if (pockets.length && (gasT -= dt) <= 0) {
    gasT = 0.1;
    for (const P of pockets) {
      if (P.amt <= 0) continue;
      let holes = 0, bx = 0, by = 0;
      for (const i of P.cells) {
        const x = i % cols, y = (i / cols) | 0;
        if (grid[i] !== 10) { holes++; bx += x; by += y; continue; }
        for (const [dx, dy] of [[0, -1], [-1, 0], [1, 0], [0, 1]]) if (!solidCell(x + dx, y + dy) && x + dx >= 0) { holes++; bx += x + dx * 0.5; by += y + dy * 0.5; }
      }
      if (!holes) { P.jet = null; continue; }
      const hx = (bx / holes + 0.5) * CS, hy = (by / holes + 0.5) * CS;
      let ux = hx - P.x, uy = hy - P.y, ul = Math.hypot(ux, uy);
      if (ul < 2) { // the hole is right over the middle: shoot toward whichever side is open
        let ox = 0, oy = 0; for (let k = 0; k < 16; k++) { const a = k / 16 * 6.283; if (!solidPx(hx + Math.cos(a) * 10, hy + Math.sin(a) * 10)) { ox += Math.cos(a); oy += Math.sin(a); } }
        ux = ox; uy = oy; ul = Math.hypot(ux, uy) || 1; if (ul < 0.01) { ux = 0; uy = -1; ul = 1; } }
      ux /= ul; uy /= ul;
      if (!P.open) { P.open = true; sfx('hiss', 1.4, 0.3); gasTip('Gas is leaking! Light the jet with a match to flare it off'); }
      P.hole = holes;
      const press = P.amt / (P.max || 1), sp = 170 + 380 * press;
      P.jet = { x: hx + ux * 3, y: hy + uy * 3, ux, uy, sp, press, reach: sp * 0.3 + 10 };
    }
  }
  // v63: a closed pocket gives itself away when your tool gets close: a faint hiss and a shimmer over the gas rock
  if (pockets.length && (gasNearT -= dt) <= 0) { gasNearT = 0.25; const t = wpt(pick.tipLoc.a, pick.tipLoc.b);
    for (const P of pockets) { const n = P.amt > 0 && !P.open && Math.hypot(t.x - P.x, t.y - P.y) < P.rad + 30; P.near = n ? Math.min(1, P.near + 0.5) : Math.max(0, P.near - 0.25); if (n && Math.random() < 0.3) sfx('hiss', 0.25, 1); } }
  // the jets run every frame. v64: a pocket leaks at a steady rate whatever the graphics level (more holes, faster);
  // the puffs only carry it out into the open, where it joins the cloud
  for (const P of pockets) {
    const J = P.jet; if (!J || P.amt <= 0) continue;
    const press = P.amt / (P.max || 1); J.press = press; J.sp = 170 + 380 * press; J.reach = J.sp * 0.3 + 10;
    const torch = P.torch >= 0, leak = Math.min(P.amt, (0.35 + 0.65 * press) * Math.min(2, 1 + (P.hole - 1) * 0.15) * (torch ? 2.5 : 1) * dt);
    P.amt -= leak; if (!torch) P.pend = (P.pend || 0) + leak;
    P.jetAcc += dt * (14 + 26 * press) * (fxQ() ? 1 : 0.6) * (torch ? 1.6 : 1);
    while (P.jetAcc >= 1) {
      P.jetAcc--; const a = Math.atan2(J.uy, J.ux) + (Math.random() - 0.5) * 0.16, v = J.sp * (0.85 + Math.random() * 0.3);
      gasPuff(J.x, J.y, Math.cos(a) * v, Math.sin(a) * v, torch, torch ? { jet: true, r: 4 + Math.random() * 2, r1: 10 + Math.random() * 5, bl: 0.45 + Math.random() * 0.25 } : { jet: true, r: 2.5 + Math.random() * 1.5, r1: 7 + Math.random() * 5, life: 2.5 + Math.random() * 2, amt: P.pend || 0, src: P });
      P.pend = 0;
    }
    // it pushes loose rocks along
    const R = J.reach;
    for (const r of rocks) { if (r.inside || r.held) continue; const dx = r.x - J.x, dy = r.y - J.y, t = dx * J.ux + dy * J.uy; if (t < 0 || t > R) continue;
      const off = Math.abs(dx * -J.uy + dy * J.ux); if (off > 5 + t * 0.18 + r.r) continue;
      const k = (1 - t / R) * J.sp * 0.9 * dt * DT; r.sl = false; r.px -= J.ux * k; r.py -= J.uy * k; }
    if (Math.random() < dt * 8) sfx('hiss', 0.5 + press, 0.12);
    if (torch) {
      // a roaring torch: it scorches the rock it plays on
      if (Math.random() < dt * 10) { const t = R * (0.5 + Math.random() * 0.5), x = J.x + J.ux * t, y = J.y + J.uy * t; const gx = Math.floor(x / CS), gy = Math.floor(y / CS); if (solidCell(gx, gy) && grid[gy * cols + gx] !== 10) { fireDmg = true; damageCell(gx, gy, 0.3, J.ux * 60, J.uy * 60); fireDmg = false; } }
      if (Math.random() < dt * 14) sfx('whoomph', 0.35, 0.08);
      if (fxQ()) { if (!P.tg || !glows.includes(P.tg)) { P.tg = { x: 0, y: 0, R: 0, t: 0, life: 0.2, col: RAY_C.au[1] }; glows.push(P.tg); } P.tg.t = 0.06 * Math.random(); P.tg.x = J.x + J.ux * R * 0.35; P.tg.y = J.y + J.uy * R * 0.35; P.tg.R = 24 + R * 0.45; }
      // and it lights any cloud it reaches
      for (let k = 1; k <= 4; k++) if (gasLightAt(J.x + J.ux * R * k / 4, J.y + J.uy * R * k / 4)) break;
    }
    if (P.amt <= 0.01) { P.amt = 0; ventPocket(P); }
  }
  // the cloud spreads
  if (gasBox && (gasStepT -= dt) <= 0) { gasStepT = 1 / 15; gasFieldStep(); }
  // the vacuum draws the cloud and the puffs in through its nozzle
  let mo = null, vR = 0;
  if (pick.tool === 'vacuum' && pick.held && !dyn.mode && save.lv.vacuum) { mo = wpt(pick.Lv + 2, 0); vR = vacReach() * 1.2; }
  if (mo && gasBox) { const cx = Math.floor(mo.x / CS), cy = Math.floor(mo.y / CS), cr = Math.ceil(vR / CS); let got = 0;
    for (let gy = cy - cr; gy <= cy + cr; gy++) for (let gx = cx - cr; gx <= cx + cr; gx++) { if (gx < 0 || gy < 0 || gx >= cols || gy >= rows) continue; const i = gy * cols + gx, g = gasF[i]; if (!g) continue; const d = Math.hypot(gx - cx, gy - cy) * CS; if (d > vR) continue; const k = g * Math.min(1, dt * 5 * (1 - d / vR)); gasF[i] -= k; got += k; }
    gasSum = Math.max(0, gasSum - got); if (got > 0.02 && Math.random() < dt * 6) sfx('vac', 0.6, 0.2); }
  if (gas.length) {
    for (let k = gas.length - 1; k >= 0; k--) {
      const p = gas[k];
      if (p.wait > 0) { p.wait -= dt; continue; }
      p.t += dt;
      if (p.burn >= 0) { p.burn += dt; if (p.burn > p.bl) { if (Math.random() < 0.5) spawnSmoke(p.x, p.y, 1); gas.splice(k, 1); continue; } }
      else if (p.t > p.life || !p.jet) { gasAdd(p.x, p.y, p.amt); gas.splice(k, 1); continue; } // it's slowed down: it joins the cloud
      if (p.jet) { // a jet puff (or a fireball): strong drag, it grows as it slows
        const f = Math.pow(0.05, dt); p.vx *= f; p.vy *= f; if (p.r1 && p.r < p.r1) p.r = Math.min(p.r1, p.r + dt * 18);
        if (p.vx * p.vx + p.vy * p.vy < 2500) p.jet = false;
        const nx = p.x + p.vx * dt, ny = p.y + p.vy * dt;
        if (gasBlocked(nx, ny)) { const s = Math.hypot(p.vx, p.vy) * 0.35, a = Math.atan2(p.vy, p.vx) + (Math.random() < 0.5 ? 1.57 : -1.57); p.vx = Math.cos(a) * s; p.vy = Math.sin(a) * s; } // it splashes along the rock it hits
        else { p.x = nx; p.y = ny; }
        if (mo && p.burn < 0 && Math.hypot(mo.x - p.x, mo.y - p.y) < 14) { gas.splice(k, 1); continue; }
        continue;
      }
      // a burning puff drifts up as it burns
      p.vx *= Math.pow(0.4, dt); p.vy = p.vy * Math.pow(0.4, dt) - 30 * dt;
      const nx = p.x + p.vx * dt, ny = p.y + p.vy * dt;
      if (!gasBlocked(nx, p.y)) p.x = nx; if (!gasBlocked(p.x, ny)) p.y = ny;
    }
    // flame spreads from puff to puff, and into the cloud
    for (const p of gas) if (p.burn > 0.03 && p.wait <= 0 && p.burn < Math.max(0.25, p.bl * 0.6)) {
      for (const q of gas) if (q.burn < 0) { const dx = q.x - p.x, dy = q.y - p.y, rr = (p.r + q.r) * 1.15; if (dx * dx + dy * dy < rr * rr) igniteGas(q); }
      gasLightAt(p.x, p.y);
    }
  }
  // sparks, a lit match or a burning fuse in the cloud (or touching a jet) light it
  const unlit = gas.some(p => p.burn < 0);
  if (gasSum < GAS_IGN && !unlit) return;
  const lit = [];
  for (const s of sparks) if (s.t < s.life * 0.7) { lit.push(s); lit.push({ x: s.x - s.vx * dt * 0.5, y: s.y - s.vy * dt * 0.5 }); }
  const m = dyn.match; if (m && m.lit > 0) lit.push({ x: m.x + Math.cos(m.a) * MATCH_L, y: m.y + Math.sin(m.a) * MATCH_L });
  if (!lit.length) return;
  if (gasSum >= GAS_IGN) for (const s of lit) if (gasLightAt(s.x, s.y)) break;
  if (unlit) { let x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9; for (const p of gas) if (p.burn < 0) { x0 = Math.min(x0, p.x - p.r - 8); x1 = Math.max(x1, p.x + p.r + 8); y0 = Math.min(y0, p.y - p.r - 8); y1 = Math.max(y1, p.y + p.r + 8); }
    for (let k = lit.length - 1; k >= 0; k--) { const s = lit[k]; if (s.x < x0 || s.x > x1 || s.y < y0 || s.y > y1) lit.splice(k, 1); } }
  if (unlit && lit.length) for (const p of gas) { if (p.burn >= 0) continue; const rr = Math.max(p.r, 8); for (const s of lit) { const dx = s.x - p.x, dy = s.y - p.y; if (dx * dx + dy * dy < rr * rr) { igniteGas(p); break; } } }
}
// a haze of 2 px pixels on its own grid (like the smoke): thin yellow-green where it's gas, orange and white where it burns
const gsk = { cv: null, c: null, img: null, d: null, b: null, w: 0, h: 0 };
let GAS_NZ = null;
const GAS_FL = [[255, 246, 196], [255, 206, 92], [246, 128, 40], [178, 60, 20]];
function drawGas() {
  if (!gas.length && !gasBox) return;
  const gw = Math.ceil(W / SMP) + 2, gh = Math.ceil(H / SMP) + 2, ox = Math.floor(camX / SMP) - 1;
  if (gsk.w !== gw || gsk.h !== gh) { gsk.cv = document.createElement('canvas'); gsk.cv.width = gw; gsk.cv.height = gh; gsk.c = gsk.cv.getContext('2d'); gsk.img = gsk.c.createImageData(gw, gh); gsk.d = new Float32Array(gw * gh); gsk.b = new Float32Array(gw * gh); gsk.w = gw; gsk.h = gh; }
  const D = gsk.d, B = gsk.b; D.fill(0); B.fill(0);
  let i0 = gw, j0 = gh, i1 = -1, j1 = -1;
  for (const p of gas) {
    if (p.wait > 0) continue;
    const burning = p.burn >= 0, k = p.t / p.life;
    const a = burning ? 1 - p.burn / p.bl : (1 - k) * Math.min(1, p.jet ? 1 : p.t / 0.4) * (p.jet ? 1.4 : 1);
    const R = (burning ? p.r * (1.2 + p.burn / p.bl * 0.8) : p.r) / SMP, ci = p.x / SMP - ox, cj = p.y / SMP;
    const a0 = Math.max(1, Math.floor(ci - R)), a1 = Math.min(gw - 2, Math.ceil(ci + R)), b0 = Math.max(1, Math.floor(cj - R)), b1 = Math.min(gh - 2, Math.ceil(cj + R));
    if (a0 > a1 || b0 > b1) continue;
    i0 = Math.min(i0, a0); i1 = Math.max(i1, a1); j0 = Math.min(j0, b0); j1 = Math.max(j1, b1);
    const R2 = R * R, T = burning ? B : D;
    for (let j = b0; j <= b1; j++) for (let i = a0; i <= a1; i++) { const dx = i + 0.5 - ci, dy = j + 0.5 - cj, q = 1 - (dx * dx + dy * dy) / R2; if (q > 0) T[j * gw + i] += q * a; }
  }
  // v64: the cloud, smoothly between block centres (bilinear), so it fills the tunnels without looking blocky
  if (gasBox) {
    const Bx = gasBox, k = gasThick ? 16 + 4 * Math.sin(tNow * 6) : 13;
    const a0 = Math.max(1, Math.floor((Bx.x0 - 1) * CS / SMP - ox)), a1 = Math.min(gw - 2, Math.ceil((Bx.x1 + 2) * CS / SMP - ox)), b0 = Math.max(1, Math.floor((Bx.y0 - 1) * CS / SMP)), b1 = Math.min(gh - 2, Math.ceil((Bx.y1 + 2) * CS / SMP));
    if (a0 <= a1 && b0 <= b1) {
      i0 = Math.min(i0, a0); i1 = Math.max(i1, a1); j0 = Math.min(j0, b0); j1 = Math.max(j1, b1);
      const F = gasF, at = (x, y) => x < 0 || y < 0 || x >= cols || y >= rows ? 0 : F[y * cols + x];
      for (let j = b0; j <= b1; j += 2) { const fy = ((j + 1) * SMP) / CS - 0.5, y0 = Math.floor(fy), ty = fy - y0, j2 = j + 1 <= b1;
        for (let i = a0; i <= a1; i += 2) { const fx = ((i + ox + 1) * SMP) / CS - 0.5, x0 = Math.floor(fx), tx = fx - x0; // one sample per 2 x 2 pixels
          const a00 = at(x0, y0), a10 = at(x0 + 1, y0), a01 = at(x0, y0 + 1), a11 = at(x0 + 1, y0 + 1); if (!(a00 + a10 + a01 + a11)) continue;
          const v = Math.min(1.2, ((a00 * (1 - tx) + a10 * tx) * (1 - ty) + (a01 * (1 - tx) + a11 * tx) * ty) * k), n = j * gw + i;
          D[n] += v; if (i + 1 <= a1) D[n + 1] += v; if (j2) { D[n + gw] += v; if (i + 1 <= a1) D[n + gw + 1] += v; } } }
    }
  }
  if (i1 < 0) return;
  const P = gsk.img.data, nzY = Math.floor(tNow * 1.6);
  if (!GAS_NZ) { GAS_NZ = new Float32Array(64 * 64); for (let j = 0; j < 64; j++) for (let i = 0; i < 64; i++) GAS_NZ[j * 64 + i] = (vnoise(i * 0.3 + 300, j * 0.3) - 0.5) * 0.45; } // a tile of swirl noise that drifts up
  const th0 = gasThick; // a thick cloud turns a sicklier yellow
  for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
    const n = j * gw + i, o = n * 4, b = B[n], d = D[n], th = (BAYER[(j & 3) * 4 + ((i + ox) & 3)] / 16 - 0.5) * 0.2;
    if (b + th > 0.15) { const c = GAS_FL[b > 1.2 ? 0 : b > 0.7 ? 1 : b > 0.35 ? 2 : 3]; P[o] = c[0]; P[o + 1] = c[1]; P[o + 2] = c[2]; P[o + 3] = b > 0.35 ? 235 : 170; continue; }
    if (d > 0.05 && d + th + GAS_NZ[((j + nzY) & 63) * 64 + ((i + ox) & 63)] > 0.16) { const top = d - D[n - gw] > 0.08; /* swirls drift through it */
      P[o] = top ? 214 : th0 ? 196 : 170; P[o + 1] = top ? 226 : th0 ? 200 : 190; P[o + 2] = top ? 120 : th0 ? 70 : 84; P[o + 3] = d > 0.7 ? 120 : d > 0.4 ? 90 : 60; continue; }
    P[o + 3] = 0;
  }
  gsk.c.clearRect(0, 0, gw, gh); gsk.c.putImageData(gsk.img, 0, 0, i0, j0, i1 - i0 + 1, j1 - j0 + 1);
  // clear what we wrote so the next frame starts empty (only the box we touched)
  for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) P[(j * gw + i) * 4 + 3] = 0;
  const sm = ctx.imageSmoothingEnabled; ctx.imageSmoothingEnabled = false;
  ctx.drawImage(gsk.cv, ox * SMP, 0, gw * SMP, gh * SMP); ctx.imageSmoothingEnabled = sm;
}
// v63: the core of a jet: a tight stream of 2 px blocks out of the hole, flickering, paler and wider as it goes;
// a torch is the same stream in white-yellow-orange
function drawJets() {
  for (const P of pockets) if (P.near > 0 && P.amt > 0) { // the shimmer over a closed pocket you're close to
    ctx.fillStyle = `rgba(226,240,150,${(0.5 * P.near).toFixed(2)})`;
    for (const i of P.cells) { if (grid[i] !== 10 || !fogLit(i) || hash(i, Math.floor(tNow * 6)) > 0.35) continue; const x = (i % cols) * CS, y = ((i / cols) | 0) * CS - ((tNow * 8 + i) % 6);
      ctx.fillRect(x + 2 + Math.round(Math.sin(tNow * 5 + i) * 1) * 2, Math.round(y / 2) * 2, 2, 2); } }
  for (const P of pockets) {
    const J = P.jet; if (!J || P.amt <= 0) continue;
    const torch = P.torch >= 0, L = J.reach * (0.8 + 0.2 * Math.random()), n = Math.round(L / 2);
    for (let k = 0; k < n; k++) {
      const t = k / n, d = t * L, w = 1 + t * 5, jx = (Math.random() - 0.5) * w * 2;
      const x = J.x + J.ux * d - J.uy * jx, y = J.y + J.uy * d + J.ux * jx;
      if (Math.random() < t * 0.7) continue; // it breaks up toward the end
      ctx.fillStyle = torch ? (t < 0.25 ? '#fff6d0' : t < 0.55 ? '#ffd060' : '#f68028') : (t < 0.3 ? 'rgba(236,244,200,0.85)' : 'rgba(206,222,140,0.55)');
      ctx.fillRect(Math.round(x / 2) * 2 - 1, Math.round(y / 2) * 2 - 1, 2, 2);
    }
    ctx.fillStyle = torch ? '#ffffff' : '#f4f8dc'; ctx.fillRect(Math.round(J.x / 2) * 2 - 2, Math.round(J.y / 2) * 2 - 2, 4, 4); // the hole itself
  }
}
// ---- water ----
// v67 (water was barely an obstacle): an opened seep keeps running until it's dry, and the water stays. It fills the
// pit from the lowest open block up, so a flooded seep rises over the floor and up the wall you're digging. Nothing
// soaks it away: you pump it out (the pump upgrade) or suck it up with the vacuum. A tool under water hits soft.
// Cost: there's no per-block flow sim any more. The pit holds one volume (wVol, in blocks of water); a few times a
// second, and only when the volume or the rock changed, one lowest-first flood from the seeps' outlets decides which
// open blocks are under water. That's one pass over the open blocks, a handful of times a second at most.
let wVol = 0, wFill = 0, wFillT = 0, wBroken = -1, wOut = [], wLevel = 0;
const SEEP_FLOW = 3;     // blocks of water a second from one running seep (a row of the pit floor is ~80 blocks)
const WATER_SOFT = 0.35; // how hard a tool hits under water
const pumpRate = () => (save.lv.pump ? lvOf('pump').rate : 0);
const wetSoft = () => (toolWet ? WATER_SOFT : 1);
function waterTake(i, f) { if (!water || !water[i]) return; wVol = Math.max(0, wVol - water[i] * f); wFillT = 0; }
function waterTick(dt) {
  if (!water) return;
  // the seeps: one broken open (or with open air beside it) runs till it's dry
  for (const S of springs) {
    if (S.res <= 0) continue;
    let out = -1;
    for (const i of S.cells) {
      if (grid[i] !== 11) { out = i; break; }
      const x = i % cols, y = (i / cols) | 0;
      for (const [dx, dy] of [[0, 1], [-1, 0], [1, 0], [0, -1]]) { const xx = x + dx, yy = y + dy; if (xx < 0 || yy < 0 || xx >= cols || yy >= rows) continue; const j = yy * cols + xx; if (!grid[j]) { out = j; break; } }
      if (out >= 0) break;
    }
    S.out = out; if (out < 0) continue;
    const add = Math.min(S.res, SEEP_FLOW * dt * (S.cells.some(i => grid[i] !== 11) ? 1.6 : 1)); S.res -= add; wVol += add;
    if (Math.random() < 0.3) spawnDust((out % cols) * CS + CS / 2, ((out / cols) | 0) * CS + 2, 0, 30, 1, 'rgb(150,200,240)');
    if (!S.open) { S.open = true; sfx('splash', 0.6, 0.3); const h = save.hz || (save.hz = {}); if ((h.waterTip || 0) < 3) { h.waterTip = (h.waterTip || 0) + 1; persist();
      popups.push({ x: camX + W / 2, y: H * 0.26, text: h.waterTip === 1 ? 'Water! It will fill the pit. Tools hit soft under water: pump or vacuum it out' : 'A seep is running', t: 0, big: h.waterTip === 1, life: 3.4 }); } }
    if (Math.random() < dt * 1.5) sfx('drip', 1, 0.25);
    if (S.res <= 0) for (const i of S.cells) if (grid[i] === 11) { grid[i] = 1; markDirty(i % cols, (i / cols) | 0); }
  }
  // the pump drains it steadily
  if (wVol > 0 && pumpRate()) { wVol = Math.max(0, wVol - pumpRate() * dt); if (Math.random() < dt * 2) sfx('drip', 0.6, 0.2); }
  // re-pour the volume into the pit when it changed enough, or the rock did (4 times a second at most)
  wFillT -= dt;
  if (wFillT <= 0 && (Math.abs(wVol - wFill) > 0.05 || wBroken !== broken)) { wFillT = 0.25; waterPour(); }
}
// lowest-first flood from every seep outlet: rows are filled from the bottom of what the water can reach, so it
// spills over a lip into the next hollow only once it rises to the lip, like real water
function waterPour() {
  wFill = wVol; wBroken = broken;
  water.fill(0); wnx.fill(0); wetN = 0; wOut.length = 0;
  const outs = springs.filter(S => S.out >= 0 && S.out !== undefined && (S.open)).map(S => S.out);
  if (!outs.length || wVol < 0.02) return;
  // the drop from each outlet to the pool: a falling stream (drawn as a trickle; it doesn't count as volume)
  const N = cols * rows, seen = new Uint8Array(N), byRow = []; let lowest = -1;
  const push = j => { if (seen[j] || grid[j]) return; seen[j] = 1; const y = (j / cols) | 0; (byRow[y] || (byRow[y] = [])).push(j); if (y > lowest) lowest = y; };
  for (const o of outs) { let j = o; while (((j / cols) | 0) < rows - 1 && !grid[j + cols]) { wOut.push(j); j += cols; } push(j); }
  // grow the reachable set downward and sideways first: take the lowest frontier row each time
  let left = wVol, top = rows;
  while (left > 0 && lowest >= 0) {
    let y = lowest; while (y >= 0 && !(byRow[y] && byRow[y].length)) y--; if (y < 0) break;
    // spread through this row and anything lower that it opens onto
    const row = byRow[y]; let grew = false;
    for (let k = 0; k < row.length; k++) { const j = row[k], x = j % cols;
      if (y < rows - 1 && !grid[j + cols] && !seen[j + cols]) { push(j + cols); grew = true; }
      if (x > 0) push(j - 1); if (x < cols - 1) push(j + 1); }
    if (grew) { lowest = rows - 1; continue; } // something lower opened up: fill that first
    // this row is the lowest the water can reach now: fill it
    const n = row.length, f = Math.min(1, left / n);
    for (const j of row) { water[j] = f; if (y > 0) push(j - cols); }
    left -= n * f; top = y; byRow[y] = null; wetN += n;
    lowest = y - 1;
  }
  wLevel = top < rows ? top * CS : 0;
  for (const j of wOut) if (!water[j]) water[j] = 0.3; // the stream down from the seep
  if (wOut.length) wetN = Math.max(wetN, 1);
}
// ---- v68: wet rock ----
const SOAK_MIN = 0.25, WET_HARD_S = 900; // soaked enough to count; a pick swing faster than this (px/s) is too hard
let soakN = 0, soakT = 0, wetHard = false, wetTipT = 0, mudLostT = 0;
const soakLv = s => s < SOAK_MIN ? 0 : s < 0.5 ? 1 : s < 0.75 ? 2 : 3;
function soakTick(dt) {
  if (!soak || !water || (!springs.length && !soakN)) return;
  if ((soakT += dt) < 0.25) return; const st = Math.min(1, soakT); soakT = 0;
  let n = 0;
  for (let y = 0; y < rows; y++) for (let x = 0; x < cols; x++) {
    const i = y * cols + x, m = grid[i], s = soak[i];
    if (!m || UNBREAKABLE(m) || m === 8 || m === 11 || m === 5) { if (s) soak[i] = 0; continue; }
    let t = 0; // how wet its neighbours keep it: open water soaks it right through, seep rock and soaked rock less
    const nb = j => { const g = grid[j], v = !g ? (water[j] > 0.15 ? 1 : 0) : g === 11 ? 0.6 : soak[j] * 0.55; if (v > t) t = v; };
    if (y > 0) nb(i - cols); if (y < rows - 1) nb(i + cols); if (x > 0) nb(i - 1); if (x < cols - 1) nb(i + 1);
    if (!s && !t) continue;
    const s2 = t > s ? Math.min(t, s + 0.2 * st) : t < s - 0.02 ? Math.max(0, s - 0.007 * st) : s;
    if (s2 !== s) { soak[i] = s2; if (soakLv(s2) !== soakLv(s)) markDirty(x, y); }
    if (s2) n++;
  }
  soakN = n;
}
// a hit (gentle enough) on soaked rock: say once in a while what wet rock does
function wetTouch(gx, gy) {
  if (tNow - wetTipT < 20) return; wetTipT = tNow;
  const h = save.hz || (save.hz = {}); if ((h.wetTip || 0) >= 3) return; h.wetTip = (h.wetTip || 0) + 1; persist();
  popups.push({ x: camX + W / 2, y: H * 0.26, text: 'Wet rock breaks easy. Go gently or it turns to mud', t: 0, big: true, life: 3.4 });
}
// hit too hard while soaked: the block slumps into mud, and whatever was in it goes with it
function mudCell(i, m, vx, vy) {
  const x = i % cols, y = (i / cols) | 0, px = x * CS + CS / 2, py = y * CS + CS / 2;
  if (m === 10 && gasOf) gasStruck(i, true);
  grid[i] = 0; soak[i] = 0; broken++; markDirty(x, y);
  spawnDust(px, py, -vx * 0.05, 40, 3, 'rgb(92,70,50)'); if (Math.random() < 0.5) spawnDust(px, py, -vx * 0.05, 60, 2, 'rgb(120,96,70)');
  sfx('splash', 0.35, 0.09);
  const lost = isGem(m) || m === 3;
  if (lost && tNow - mudLostT > 1.2) { mudLostT = tNow; popups.push({ x: px, y: py - 14, text: isGem(m) ? 'Gem lost in the mud' : 'Gold lost in the mud', t: 0 }); }
  const h = save.hz || (save.hz = {}); if ((h.mudTip || 0) < 3 && tNow - wetTipT > 4) { wetTipT = tNow; h.mudTip = (h.mudTip || 0) + 1; persist();
    popups.push({ x: camX + W / 2, y: H * 0.26, text: 'Mud! Too hard for wet rock. Tap it gently', t: 0, big: true, life: 3.4 }); }
}
// a rock or tool plunging in throws up a few droplets
function splash(x, y, k) { spawnDust(x, y, 0, -120, 3 + (k * 6 | 0), 'rgb(150,206,250)'); sfx('splash', k, 0.08); }
// v64 (the water looked choppy): the sim still moves water a block at a time, 30 times a second, but what's
// drawn eases toward it (wDisp), so levels rise and fall smoothly instead of jumping. The surface is one line per
// pool, joined between blocks, with small rolling waves; highlights glide along it; falls run downward in streaks.
let wDisp = null, wDrawT = 0;
function drawWater() {
  if (!wetN && !wDisp) return;
  const N = cols * rows; if (!wDisp || wDisp.length !== N) wDisp = new Float32Array(N);
  const dt = Math.min(0.1, Math.max(0, tNow - wDrawT)); wDrawT = tNow; const ease = 1 - Math.exp(-dt * 7);
  const x0 = Math.max(0, Math.floor(camX / CS)), x1 = Math.min(cols - 1, Math.ceil((camX + W) / CS));
  const body = [], top = [], fall = [], fallL = [], shine = [], deep = [];
  const lvl = i => wDisp[i] < 0.03 || grid[i] ? 0 : wDisp[i];
  let any = false;
  for (let i = 0; i < N; i++) { const w = water[i], d = wDisp[i]; if (w || d) { const v = d + (w - d) * ease; wDisp[i] = v < 0.004 && w < 0.004 ? 0 : v; if (wDisp[i]) any = true; } }
  if (!any) { wDisp = null; return; }
  const wave = (X) => Math.round(Math.sin(tNow * 2.6 + X * 0.21) * 0.8 + Math.sin(tNow * 1.7 - X * 0.13) * 0.6); // in 2 px steps
  for (let y = 0; y < rows; y++) for (let x = x0; x <= x1; x++) {
    const i = y * cols + x, w = lvl(i); if (!w) continue;
    const X = x * CS, Y = y * CS, above = y > 0 ? lvl(i - cols) : 0, below = y < rows - 1 && !grid[i + cols] ? lvl(i + cols) : 1;
    if (below < 0.85 && w < 0.85 && above < 0.05) { // a trickle running down: streaks scroll down it
      const wd = w > 0.3 ? 4 : 2, fx = X + 2 + (x & 1) * 2; fall.push(fx, Y, wd, CS);
      const s = (Math.floor((tNow * 60 + x * 5 + y * CS) / 2) * 2) % CS; fallL.push(fx + (wd > 2 ? 1 : 0), Y + s, 2, 2); continue; }
    const full = above > 0.05 || w > 0.92;
    if (full) { body.push(X, Y, CS, CS); if (above >= 0.05) continue; } // a full block with nothing above is still the surface
    // the surface: this block's level, joined to its neighbours' half way across, plus the waves
    const lh = x > 0 && !grid[i - 1] && lvl(i - 1) && !(y > 0 && lvl(i - 1 - cols) > 0.05) ? lvl(i - 1) : w, rh = x < cols - 1 && !grid[i + 1] && lvl(i + 1) && !(y > 0 && lvl(i + 1 - cols) > 0.05) ? lvl(i + 1) : w;
    for (let c = 0; c < CS; c += 2) {
      const t = (c + 1) / CS, h0 = t < 0.5 ? w + (lh - w) * (0.5 - t) : w + (rh - w) * (t - 0.5);
      const h = full ? CS : Math.max(2, Math.min(CS, Math.round(h0 * CS / 2) * 2 + wave(X + c) * 2));
      const sy = Y + CS - h;
      if (!full) body.push(X + c, sy, 2, h);
      top.push(X + c, sy, 2, 2);
      if (h > 4) deep.push(X + c, sy + 2, 2, 2);
      // highlights that glide along the surface
      if (((X + c) / 2 + Math.floor(tNow * 7)) % 23 === 0 || ((X + c) / 2 - Math.floor(tNow * 4)) % 37 === 0) shine.push(X + c, sy, 2, 2);
    }
  }
  const run = (a, col) => { if (!a.length) return; ctx.fillStyle = col; for (let k = 0; k < a.length; k += 4) ctx.fillRect(a[k], a[k + 1], a[k + 2], a[k + 3]); };
  run(body, 'rgba(40,104,178,.58)'); run(deep, 'rgba(120,190,245,.22)'); run(fall, 'rgba(120,186,240,.7)'); run(fallL, 'rgba(220,242,255,.85)'); run(top, 'rgba(150,212,255,.8)'); run(shine, 'rgba(236,250,255,.95)');
}
// the tool going into water splashes, once
let toolWet = false;
function hazardTick(dt) {
  gasTick(dt); waterTick(dt); soakTick(dt);
  if (wetN) { const t = wpt(pick.tipLoc.a, pick.tipLoc.b), w = wetAt(t.x, t.y) > 0.4; if (w && !toolWet && Math.hypot(pick.vx, pick.vy) > 120) splash(t.x, t.y, 0.7); toolWet = w;
    if (w && !pick.stuck) { const k = Math.exp(-dt * 4); pick.vx *= k; pick.vy *= k; pick.w *= k; } } // v67: water drags on the tool
  else toolWet = false;
}
