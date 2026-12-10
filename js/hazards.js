"use strict";
// Part of Pickaxe Pit. All js/ files share one global scope, loaded in the order index.html lists them. See CLAUDE.md.
// ---------- v51: depth hazards: gas pockets (from depth 5) and water seeps (from depth 7) ----------
// Both sit in the wall like any other rock and give themselves away only by a tell: gas rock is stone with a few
// yellow-green flecks, seep rock is a damp blue-grey. Neither ever takes anything away from you; they change how you dig.
// Gas: break into a pocket (or lay it open) and it hisses out as a drifting yellow haze. Sparks set the haze alight
// (gold and dark rock throw sparks, so do charged strikes, fuses and lit matches; plain stone and the chisel on stone
// don't). A burning haze flashes through, scorches the rock round it and knocks the tool out of your hand; if the flame
// reaches the pocket, the pocket itself goes off like a small stick of dynamite. Dynamite near a pocket sets it off too.
// Or you vent it: wait for the haze to thin out, or suck it up with the vacuum. A vented pocket turns to plain stone.
// Water: a seep opened to the air trickles water, which runs down and pools in the low holes you've dug. Rocks in it sink
// slowly and drift with the current, a burning haze goes out over it, and a fuse or a match in it is soaked.
// It drains off the floor toward the shop and slowly soaks away.
const GAS_FROM = 5, WATER_FROM = 7;
const pockets = [], gas = [], springs = [];
let gasOf = null, water = null, wnx = null, wetN = 0, wT = 0, wFlip = 0, gasT = 0, gasNearT = 0, springT = 0, gasHurtT = 0;
const waterIdx = (px, py) => { const x = Math.floor(px / CS), y = Math.floor(py / CS); return (x < 0 || y < 0 || x >= cols || y >= rows) ? -1 : y * cols + x; };
const wetAt = (px, py) => { if (!wetN || !water) return 0; const i = waterIdx(px, py); return i < 0 ? 0 : water[i]; };
function hazardArrays() { const N = cols * rows; gasOf = new Int16Array(N); water = new Float32Array(N); wnx = new Float32Array(N); }
function placeHazards(d, face0, bandX, floorTop) {
  if (!gasOf || gasOf.length !== cols * rows) hazardArrays();
  pockets.length = 0; gas.length = 0; springs.length = 0; gasOf.fill(0); water.fill(0); wnx.fill(0); wetN = 0;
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
    springs.push({ cells, res: Math.min(46, cells.length * 4), open: false }); });
}
// ---- gas ----
function gasPuff(x, y, vx, vy, burn, o) {
  if (gas.length >= 220) { const k = gas.findIndex(p => p.burn < 0); gas.splice(k >= 0 ? k : 0, 1); }
  const p = { x, y, vx, vy, r: 7 + Math.random() * 5, r1: 0, t: 0, life: 7 + Math.random() * 4, burn: burn ? 0 : -1, fx: !!burn, bl: 0.4, jet: false, hot: false };
  if (o) Object.assign(p, o);
  gas.push(p); return p;
}
const gasBlocked = (x, y) => y < 3 || x < 2 || solidPx(x, y) || wetAt(x, y) > 0.6;
function gasTip(text) {
  const h = save.hz || (save.hz = {}); if ((h.gasTip || 0) >= 3) return; h.gasTip = (h.gasTip || 0) + 1; persist();
  popups.push({ x: camX + W / 2, y: H * 0.26, text, t: 0, big: true, life: 3.2 });
}
// v63 (Dexter): the pick and fists throw sparks, so smashing into gas rock itself sets the pocket off. The chisel and the
// drill make a clean little hole instead: the gas jets out, and a match flares it off safely.
let fireDmg = false; // set while flame or a blast is doing the damage, not your tool
function gasStruck(i, broke) {
  if (fireDmg) return;
  const P = pockets[gasOf[i] - 1]; if (!P || P.amt <= 0) return;
  const clean = chiselling || pick.tool === 'chisel' || pick.tool === 'drill';
  if (!clean && broke) P.careless = true;
  if (!clean && !P.open) gasTip('Gas rock! Pick sparks set it off. Chisel a small hole, then light the jet with a match');
}
function ventPocket(P) {
  P.amt = 0;
  for (const i of P.cells) { gasOf[i] = 0; if (grid[i] === 10) { grid[i] = 1; markDirty(i % cols, (i / cols) | 0); } }
  const flared = P.torch >= 0; P.jet = null; P.torch = -1;
  popups.push({ x: P.x, y: P.y - 16, text: flared ? 'Flared off safely' : 'Pocket vented', t: 0, big: flared });
  if (flared) { sfx('fizz', 1, 0.2); spawnSmoke(P.x, P.y, 4); }
  updateHud();
}
// the whole pocket goes up at once: a blast scaled by how much gas was still in it (v63: bigger, with a fireball)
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
  const cx = Math.floor(x / CS), cy = Math.floor(y / CS), cr = Math.ceil(R / CS) + 1;
  for (let gy = cy - cr; gy <= cy + cr; gy++) for (let gx = cx - cr; gx <= cx + cr; gx++) {
    if (gx < 0 || gy < 0 || gx >= cols || gy >= rows) continue;
    const i = gy * cols + gx, d = Math.hypot(gx * CS + CS / 2 - x, gy * CS + CS / 2 - y);
    if (grid[i] === 8) { if (d < R * 1.8) damageCell(gx, gy, 0.85 * (1 - d / (R * 1.8)) * MAT[8].hp, 0, 0); continue; } // the shock cracks bone (v63: harder and farther)
    if (d < R * (0.62 + 0.35 * vnoise(gx * 0.45 + x, gy * 0.45))) breakLoose(i, 0.25);
    if (water && water[i] && d < R) { water[i] *= 0.3; }
  }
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
function igniteGas(p) {
  if (p.burn >= 0) return;
  if (wetAt(p.x, p.y) > 0.3) { sfx('sizzle', 0.6, 0.2); p.life = p.t; return; } // it just goes out over water
  p.burn = 0;
  if (p.fx) return;
  // a flash of flame where the puff was: it scorches the rock it touches and throws what's loose
  const R = p.r + 5, cx = Math.floor(p.x / CS), cy = Math.floor(p.y / CS), cr = Math.ceil(R / CS);
  fireDmg = true; for (let gy = cy - cr; gy <= cy + cr; gy++) for (let gx = cx - cr; gx <= cx + cr; gx++) if (Math.hypot(gx * CS + CS / 2 - p.x, gy * CS + CS / 2 - p.y) < R) damageCell(gx, gy, 0.35, 0, -100); fireDmg = false;
  for (const r of rocks) { if (r.inside) continue; const dx = r.x - p.x, dy = r.y - p.y, d = Math.hypot(dx, dy); if (d > 34 || d < 1) continue; const kick = (1 - d / 34) * 300 * DT; r.sl = false; r.px = r.x - dx / d * kick; r.py = r.y - dy / d * kick - 60 * DT; }
  const g = wpt(0, 0), t = wpt(pick.tipLoc.a, pick.tipLoc.b);
  if (Math.hypot(g.x - p.x, g.y - p.y) < p.r + 16 || Math.hypot(t.x - p.x, t.y - p.y) < p.r + 12) knockTool(0.5);
  for (const P of pockets) if (P.amt > 0 && P.open) {
    // v63: a jetting pocket catches at its hole and roars as a torch for a moment, then the flame gets inside: boom
    if (P.torch >= 0) continue; // already flaring
    if (P.jet) { if (P.torch < 0 && Math.hypot(p.x - P.jet.x, p.y - P.jet.y) < P.jet.reach + p.r + 10) torchOn(P); continue; }
    for (const i of P.cells) { const dx = (i % cols) * CS + CS / 2 - p.x, dy = ((i / cols) | 0) * CS + CS / 2 - p.y; if (dx * dx + dy * dy < (p.r + 10) ** 2) { setTimeout(() => pocketBlow(P), 90); break; } }
  }
  shake = Math.min(10, shake + 1.2); sfx('whoomph', 0.6, 0.06);
}
function torchOn(P) {
  P.torch = 1; sfx('whoomph', 1, 0.05); sfx('ignite', 1, 0.1); shake = Math.min(12, shake + 4); buzz(60);
  popups.push({ x: P.jet.x, y: P.jet.y - 18, text: 'Flaring it off', t: 0, big: true });
}
// a blast nearby (dynamite) sets off every pocket it reaches and every puff in the air round it
function gasNearBlast(x, y, R) {
  for (const p of gas) if (Math.hypot(p.x - x, p.y - y) < R * 2) igniteGas(p);
  for (const P of pockets) if (P.amt > 0) for (const i of P.cells) { if (Math.hypot((i % cols) * CS + CS / 2 - x, ((i / cols) | 0) * CS + CS / 2 - y) < R * 1.35) { setTimeout(() => pocketBlow(P), 160); break; } }
}
function gasTick(dt) {
  gasHurtT = Math.max(0, gasHurtT - dt);
  // v63: pockets are under pressure. Find each open pocket's holes every tenth of a second; a pinhole (one or two
  // openings) makes a jet that shoots out of it, a pocket broken wide open whooshes out all at once.
  if (pockets.length && (gasT -= dt) <= 0) {
    gasT = 0.1;
    for (const P of pockets) {
      if (P.amt <= 0) continue;
      let holes = 0, bx = 0, by = 0, brk = 0;
      for (const i of P.cells) {
        const x = i % cols, y = (i / cols) | 0;
        if (grid[i] !== 10) { holes++; brk++; bx += x; by += y; continue; }
        for (const [dx, dy] of [[0, -1], [-1, 0], [1, 0], [0, 1]]) if (!solidCell(x + dx, y + dy) && x + dx >= 0) { holes++; bx += x + dx * 0.5; by += y + dy * 0.5; }
      }
      if (!holes) { P.jet = null; continue; }
      const hx = (bx / holes + 0.5) * CS, hy = (by / holes + 0.5) * CS;
      let ux = hx - P.x, uy = hy - P.y, ul = Math.hypot(ux, uy);
      if (ul < 2) { // the hole is right over the middle: shoot toward whichever side is open
        let ox = 0, oy = 0; for (let k = 0; k < 16; k++) { const a = k / 16 * 6.283; if (!solidPx(hx + Math.cos(a) * 10, hy + Math.sin(a) * 10)) { ox += Math.cos(a); oy += Math.sin(a); } }
        ux = ox; uy = oy; ul = Math.hypot(ux, uy) || 1; if (ul < 0.01) { ux = 0; uy = -1; ul = 1; } }
      ux /= ul; uy /= ul;
      if (!P.open) { P.open = true; sfx('hiss', 1.4, 0.3); gasTip(!(save.hz && save.hz.gasTip) ? 'Gas! Light the jet with a match to flare it off safely' : 'Gas! Keep sparks away'); }
      P.hole = holes;
      const press = P.amt / (P.max || 1);
      if (P.careless || (holes > 3 + (P.cells.length > 30 ? 1 : 0) && !(P.torch >= 0 && P.jet))) {
        // smashed into, or broken wide open: the sparks are already in it
        if (!P.fuse) { P.fuse = true; P.jet = null; sfx('hiss', 1.6, 0.05); popups.push({ x: hx, y: hy - 14, text: 'Hssss...', t: 0, big: true }); setTimeout(() => pocketBlow(P), 280); }
        continue;
      }
      {
        // the pressure behind the hole sets the speed and reach of the jet
        const sp = 170 + 380 * press;
        P.jet = { x: hx + ux * 3, y: hy + uy * 3, ux, uy, sp, press, reach: sp * 0.3 + 10 };
      }
    }
  }
  // v63: a closed pocket gives itself away when your tool gets close: a faint hiss and a shimmer over the gas rock
  if (pockets.length && (gasNearT -= dt) <= 0) { gasNearT = 0.25; const t = wpt(pick.tipLoc.a, pick.tipLoc.b);
    for (const P of pockets) { const n = P.amt > 0 && !P.open && Math.hypot(t.x - P.x, t.y - P.y) < P.rad + 30; P.near = n ? Math.min(1, P.near + 0.5) : Math.max(0, P.near - 0.25); if (n && Math.random() < 0.3) sfx('hiss', 0.25, 1); } }
  // the jets themselves run every frame: a steady stream of fast, thin gas that slows and spreads as it goes
  for (const P of pockets) {
    const J = P.jet; if (!J || P.amt <= 0) continue;
    const press = P.amt / (P.max || 1); J.press = press; J.sp = 170 + 380 * press; J.reach = J.sp * 0.3 + 10;
    const torch = P.torch >= 0;
    P.jetAcc += dt * (14 + 26 * press) * (fxQ() ? 1 : 0.6) * (torch ? 1.6 : 1);
    while (P.jetAcc >= 1) {
      P.jetAcc--; const a = Math.atan2(J.uy, J.ux) + (Math.random() - 0.5) * 0.16, v = J.sp * (0.85 + Math.random() * 0.3);
      gasPuff(J.x, J.y, Math.cos(a) * v, Math.sin(a) * v, torch, torch ? { jet: true, r: 4 + Math.random() * 2, r1: 10 + Math.random() * 5, bl: 0.45 + Math.random() * 0.25 } : { jet: true, r: 2.5 + Math.random() * 1.5, r1: 7 + Math.random() * 5, life: 2.5 + Math.random() * 2 });
      P.amt -= torch ? 0.22 : 0.09;
    }
    // it pushes loose rocks along
    const R = J.reach;
    for (const r of rocks) { if (r.inside || r.held) continue; const dx = r.x - J.x, dy = r.y - J.y, t = dx * J.ux + dy * J.uy; if (t < 0 || t > R) continue;
      const off = Math.abs(dx * -J.uy + dy * J.ux); if (off > 5 + t * 0.18 + r.r) continue;
      const k = (1 - t / R) * J.sp * 0.9 * dt * DT; r.sl = false; r.px -= J.ux * k; r.py -= J.uy * k; }
    if (Math.random() < dt * 8) sfx('hiss', 0.5 + press, 0.12);
    if (torch) {
      // a roaring torch: it scorches the rock it plays on, then the flame gets back into the pocket
      if (Math.random() < dt * 10) { const t = R * (0.5 + Math.random() * 0.5), x = J.x + J.ux * t, y = J.y + J.uy * t; const gx = Math.floor(x / CS), gy = Math.floor(y / CS); if (solidCell(gx, gy) && grid[gy * cols + gx] !== 10) { fireDmg = true; damageCell(gx, gy, 0.3, J.ux * 60, J.uy * 60); fireDmg = false; } }
      if (Math.random() < dt * 14) sfx('whoomph', 0.35, 0.08);
      if (fxQ()) { if (!P.tg || !glows.includes(P.tg)) { P.tg = { x: 0, y: 0, R: 0, t: 0, life: 0.2, col: RAY_C.au[1] }; glows.push(P.tg); } P.tg.t = 0.06 * Math.random(); P.tg.x = J.x + J.ux * R * 0.35; P.tg.y = J.y + J.uy * R * 0.35; P.tg.R = 24 + R * 0.45; }
    }
    if (P.amt <= 0) ventPocket(P);
  }
  if (!gas.length) return;
  // the vacuum draws the haze in through its nozzle
  let mo = null, vR = 0;
  if (pick.tool === 'vacuum' && pick.held && !dyn.mode && save.lv.vacuum) { mo = wpt(pick.Lv + 2, 0); vR = vacReach() * 1.2; }
  let x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9;
  for (let k = gas.length - 1; k >= 0; k--) {
    const p = gas[k]; p.t += dt;
    if (p.burn >= 0) { p.burn += dt; if (p.burn > p.bl) { if (Math.random() < 0.5) spawnSmoke(p.x, p.y, 1); gas.splice(k, 1); continue; } }
    else if (p.t > p.life) { gas.splice(k, 1); continue; }
    if (p.jet) { // v63: a jet puff: strong drag, it grows as it slows, then it's ordinary drifting gas
      const f = Math.pow(0.05, dt); p.vx *= f; p.vy *= f; if (p.r1 && p.r < p.r1) p.r = Math.min(p.r1, p.r + dt * 18);
      if (p.vx * p.vx + p.vy * p.vy < 2500) p.jet = false;
      const nx = p.x + p.vx * dt, ny = p.y + p.vy * dt;
      if (gasBlocked(nx, ny)) { const s = Math.hypot(p.vx, p.vy) * 0.35, a = Math.atan2(p.vy, p.vx) + (Math.random() < 0.5 ? 1.57 : -1.57); p.vx = Math.cos(a) * s; p.vy = Math.sin(a) * s; } // it splashes along the rock it hits
      else { p.x = nx; p.y = ny; }
      if (p.burn < 0) { if (p.x < x0) x0 = p.x; if (p.x > x1) x1 = p.x; if (p.y < y0) y0 = p.y; if (p.y > y1) y1 = p.y; }
      continue;
    }
    if (mo) { const dx = mo.x - p.x, dy = mo.y - p.y, d = Math.hypot(dx, dy); if (d < vR) { if (d < 14) { gas.splice(k, 1); sfx('vac', 0.6, 0.2); continue; } p.vx += dx / d * 900 * dt; p.vy += dy / d * 900 * dt; } }
    p.vx = p.vx * Math.pow(0.4, dt) + (Math.random() - 0.5) * 60 * dt; p.vy = p.vy * Math.pow(0.4, dt) - 16 * dt + (Math.random() - 0.5) * 40 * dt;
    const nx = p.x + p.vx * dt, ny = p.y + p.vy * dt;
    if (gasBlocked(nx, p.y)) p.vx *= -0.3; else p.x = nx;
    if (gasBlocked(p.x, ny)) p.vy *= -0.3; else p.y = ny;
    if (p.burn < 0) { if (p.x < x0) x0 = p.x; if (p.x > x1) x1 = p.x; if (p.y < y0) y0 = p.y; if (p.y > y1) y1 = p.y; }
  }
  // flame spreads from puff to puff; sparks, a lit match or a burning fuse start it
  for (const p of gas) if (p.burn > 0.03 && p.burn < Math.max(0.25, p.bl * 0.6)) for (const q of gas) if (q.burn < 0) { const dx = q.x - p.x, dy = q.y - p.y, rr = (p.r + q.r) * 1.15; if (dx * dx + dy * dy < rr * rr) igniteGas(q); }
  if (x1 < x0) return;
  const pad = 14, lit = [];
  for (const s of sparks) if (s.t < s.life * 0.7 && s.x > x0 - pad - 20 && s.x < x1 + pad + 20 && s.y > y0 - pad - 20 && s.y < y1 + pad + 20) { lit.push(s); lit.push({ x: s.x - s.vx * dt * 0.5, y: s.y - s.vy * dt * 0.5 }); lit.push({ x: s.x - s.vx * dt, y: s.y - s.vy * dt }); } // along its path this frame
  const m = dyn.match; if (m && m.lit > 0) lit.push({ x: m.x + Math.cos(m.a) * MATCH_L, y: m.y + Math.sin(m.a) * MATCH_L });
  if (!lit.length) return;
  for (const p of gas) { if (p.burn >= 0) continue; const rr = Math.max(p.r, 8); for (const s of lit) { const dx = s.x - p.x, dy = s.y - p.y; if (dx * dx + dy * dy < rr * rr) { igniteGas(p); break; } } }
}
// a haze of 2 px pixels on its own grid (like the smoke): thin yellow-green where it's gas, orange and white where it burns
const gsk = { cv: null, c: null, img: null, d: null, b: null, w: 0, h: 0 };
let GAS_NZ = null;
const GAS_FL = [[255, 246, 196], [255, 206, 92], [246, 128, 40], [178, 60, 20]];
function drawGas() {
  if (!gas.length) return;
  const gw = Math.ceil(W / SMP) + 2, gh = Math.ceil(H / SMP) + 2, ox = Math.floor(camX / SMP) - 1;
  if (gsk.w !== gw || gsk.h !== gh) { gsk.cv = document.createElement('canvas'); gsk.cv.width = gw; gsk.cv.height = gh; gsk.c = gsk.cv.getContext('2d'); gsk.img = gsk.c.createImageData(gw, gh); gsk.d = new Float32Array(gw * gh); gsk.b = new Float32Array(gw * gh); gsk.w = gw; gsk.h = gh; }
  const D = gsk.d, B = gsk.b; D.fill(0); B.fill(0);
  let i0 = gw, j0 = gh, i1 = -1, j1 = -1;
  for (const p of gas) {
    const burning = p.burn >= 0, k = p.t / p.life;
    const a = burning ? 1 - p.burn / p.bl : (1 - k) * Math.min(1, p.jet ? 1 : p.t / 0.4) * (p.jet ? 1.4 : 1);
    const R = (burning ? p.r * (1.2 + p.burn / p.bl * 0.8) : p.r) / SMP, ci = p.x / SMP - ox, cj = p.y / SMP;
    const a0 = Math.max(1, Math.floor(ci - R)), a1 = Math.min(gw - 2, Math.ceil(ci + R)), b0 = Math.max(1, Math.floor(cj - R)), b1 = Math.min(gh - 2, Math.ceil(cj + R));
    if (a0 > a1 || b0 > b1) continue;
    i0 = Math.min(i0, a0); i1 = Math.max(i1, a1); j0 = Math.min(j0, b0); j1 = Math.max(j1, b1);
    const R2 = R * R, T = burning ? B : D;
    for (let j = b0; j <= b1; j++) for (let i = a0; i <= a1; i++) { const dx = i + 0.5 - ci, dy = j + 0.5 - cj, q = 1 - (dx * dx + dy * dy) / R2; if (q > 0) T[j * gw + i] += q * a; }
  }
  if (i1 < 0) return;
  const P = gsk.img.data, nzY = Math.floor(tNow * 1.6);
  if (!GAS_NZ) { GAS_NZ = new Float32Array(64 * 64); for (let j = 0; j < 64; j++) for (let i = 0; i < 64; i++) GAS_NZ[j * 64 + i] = (vnoise(i * 0.3 + 300, j * 0.3) - 0.5) * 0.45; } // a tile of swirl noise that drifts up
  for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
    const n = j * gw + i, o = n * 4, b = B[n], d = D[n], th = (BAYER[(j & 3) * 4 + ((i + ox) & 3)] / 16 - 0.5) * 0.2;
    if (b + th > 0.15) { const c = GAS_FL[b > 1.2 ? 0 : b > 0.7 ? 1 : b > 0.35 ? 2 : 3]; P[o] = c[0]; P[o + 1] = c[1]; P[o + 2] = c[2]; P[o + 3] = b > 0.35 ? 235 : 170; continue; }
    if (d > 0.05 && d + th + GAS_NZ[((j + nzY) & 63) * 64 + ((i + ox) & 63)] > 0.16) { const top = d - D[n - gw] > 0.08; /* swirls drift through it */ P[o] = top ? 214 : 170; P[o + 1] = top ? 226 : 190; P[o + 2] = top ? 120 : 84; P[o + 3] = d > 0.7 ? 120 : d > 0.4 ? 90 : 60; continue; }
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
const SOAK = 0.0007; // per 1/30 s step: a full block soaks away in about 50 s
function waterTick(dt) {
  if (!water) return;
  if (springs.length && (springT -= dt) <= 0) {
    springT = 0.05;
    for (const S of springs) {
      if (S.res <= 0) continue;
      let out = 0;
      for (const i of S.cells) {
        if (S.res <= 0) break;
        const x = i % cols, y = (i / cols) | 0;
        if (grid[i] !== 11) { // broken out: what it held gushes out right there
          const add = Math.min(S.res, 0.25, Math.max(0, 1.2 - water[i])); water[i] += add; S.res -= add; out += add; continue; }
        for (const [dx, dy] of [[0, 1], [-1, 0], [1, 0], [0, -1]]) {
          const xx = x + dx, yy = y + dy; if (xx < 0 || yy < 0 || xx >= cols || yy >= rows) continue; const j = yy * cols + xx; if (grid[j]) continue;
          const add = Math.min(S.res, 0.07, Math.max(0, 1 - water[j])); if (add <= 0) continue; water[j] += add; S.res -= add; out += add;
          if (Math.random() < 0.15) spawnDust(xx * CS + CS / 2, yy * CS + 2, dx * 30, 20, 1, 'rgb(150,200,240)');
          break;
        }
      }
      if (out > 0) { wetN = Math.max(wetN, 1);
        if (!S.open) { S.open = true; sfx('splash', 0.6, 0.3); const h = save.hz || (save.hz = {}); if ((h.waterTip || 0) < 3) { h.waterTip = (h.waterTip || 0) + 1; persist(); popups.push({ x: camX + W / 2, y: H * 0.26, text: h.waterTip === 1 ? 'Water! It pools in low holes and soaks fuses' : 'Water seeping in', t: 0, big: true, life: 3.2 }); } }
        if (Math.random() < 0.08) sfx('drip', 1, 0.25); }
      if (S.res <= 0) for (const i of S.cells) if (grid[i] === 11) { grid[i] = 1; markDirty(i % cols, (i / cols) | 0); }
    }
  }
  if (!wetN) return;
  wT += dt; let n = 0;
  while (wT >= 1 / 30 && n < 3) { wT -= 1 / 30; waterStep(); n++; }
  if (n >= 3) wT = 0;
}
function waterStep() {
  const N = cols * rows; wFlip ^= 1; let wet = 0;
  wnx.fill(0);
  for (let y = rows - 1; y >= 0; y--) {
    const ltr = ((y + wFlip) & 1) === 1;
    for (let xx = 0; xx < cols; xx++) {
      const x = ltr ? xx : cols - 1 - xx, i = y * cols + x; let w = water[i]; if (w <= 0) continue;
      if (grid[i]) { water[i] = 0; if (y > 0 && !grid[i - cols]) water[i - cols] += w; continue; } // rock where water was: it's pushed up
      w -= SOAK; if (x === 0) w *= 0.8; // soaks away, and runs off the floor toward the shop
      if (w < 0.004) { water[i] = 0; continue; }
      if (y < rows - 1 && !grid[i + cols]) { const m = Math.min(w, Math.max(0, 1 - water[i + cols])); water[i + cols] += m; w -= m; }
      if (w > 0.005) {
        const l = x > 0 && !grid[i - 1] ? i - 1 : -1, r = x < cols - 1 && !grid[i + 1] ? i + 1 : -1;
        if (l >= 0 && water[l] < w) { const t = (w - water[l]) / 3; water[l] += t; w -= t; wnx[i] -= t; }
        if (r >= 0 && water[r] < w) { const t = (w - water[r]) / 3; water[r] += t; w -= t; wnx[i] += t; }
      }
      if (w > 1 && y > 0 && !grid[i - cols]) { water[i - cols] += w - 1; w = 1; } // squeezed up
      water[i] = w; if (w > 0.01) wet++;
    }
  }
  wetN = wet;
}
// a rock or tool plunging in throws up a few droplets
function splash(x, y, k) { spawnDust(x, y, 0, -120, 3 + (k * 6 | 0), 'rgb(150,206,250)'); sfx('splash', k, 0.08); }
function drawWater() {
  if (!wetN) return;
  const x0 = Math.max(0, Math.floor(camX / CS)), x1 = Math.min(cols - 1, Math.ceil((camX + W) / CS));
  const body = [], top = [], fall = [], shine = [], ph = Math.floor(tNow * 5);
  for (let y = 0; y < rows; y++) for (let x = x0; x <= x1; x++) {
    const i = y * cols + x, w = water[i]; if (w < 0.03 || grid[i]) continue;
    const X = x * CS, Y = y * CS, above = y > 0 ? water[i - cols] : 0, below = y < rows - 1 && !grid[i + cols] ? water[i + cols] : 1;
    if (below < 0.85 && w < 0.85 && above < 0.05) { fall.push(X + 2 + ((hash(x, y + ph) * 2) | 0) * 2, Y, 2 + (w > 0.3 ? 2 : 0), CS); continue; } // a trickle running down
    const full = above > 0.05 || w > 0.9, h = full ? CS : Math.max(2, Math.round(w * CS / 2) * 2);
    body.push(X, Y + CS - h, CS, h);
    if (!full) { top.push(X, Y + CS - h, CS, 2); if (hash(x * 3 + 1, ph) > 0.82) shine.push(X + ((hash(x, ph + 3) * 4) | 0) * 2, Y + CS - h); }
  }
  const run = (a, col, w) => { if (!a.length) return; ctx.fillStyle = col; for (let k = 0; k < a.length; k += w) ctx.fillRect(a[k], a[k + 1], w === 2 ? 2 : a[k + 2], w === 2 ? 2 : a[k + 3]); };
  run(body, 'rgba(40,104,178,.58)', 4); run(fall, 'rgba(120,186,240,.7)', 4); run(top, 'rgba(150,212,255,.8)', 4); run(shine, 'rgba(236,250,255,.95)', 2);
}
// the tool going into water splashes, once
let toolWet = false;
function hazardTick(dt) {
  gasTick(dt); waterTick(dt);
  if (wetN) { const t = wpt(pick.tipLoc.a, pick.tipLoc.b), w = wetAt(t.x, t.y) > 0.4; if (w && !toolWet && Math.hypot(pick.vx, pick.vy) > 120) splash(t.x, t.y, 0.7); toolWet = w; }
}
