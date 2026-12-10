"use strict";
// Part of Pickaxe Pit. All js/ files share one global scope, loaded in the order index.html lists them. See CLAUDE.md.
// ---------- fractures: the pickaxe's critical hits ----------
// A strike can crit (often when charged) and crack the rock. A crack is a long, one-block-wide pixel line that zips deep
// into the rock away from the open face, with side branches; the darker a block on it, the weaker it is. It lives in the rock, so later strikes anywhere near
// those lines count even though the cells you first hit are gone. Every strike on cracked rock adds a stack (charged
// strikes add two) and drives the cracks deeper; the rock around them darkens and starts shedding dust. When the stacks
// reach what that rock needs, light runs out along every crack and blows the rock open behind it, then the core bursts
// and showers loot. A crack stays for minutes and keeps creeping slowly while it lasts.
const FRACTURE_NEED = { 1: 3, 3: 3, 6: 3, 5: 4, 2: 4 };
const FRACTURE_LIFE = 60, CRACK_STEP = 4, CRACK_GROW = 560, BOOM_TIME = 0.9;
// which way is "into" the rock from here: away from the open space nearby
function inwardAngle(x, y) {
  const gx = Math.floor(x / CS), gy = Math.floor(y / CS); let ax = 0, ay = 0;
  for (let dy = -4; dy <= 4; dy++) for (let dx = -4; dx <= 4; dx++) {
    const xx = gx + dx, yy = gy + dy;
    if (xx < 0 || yy < 0 || xx >= cols || yy >= rows || grid[yy * cols + xx]) continue;
    ax += dx; ay += dy;
  }
  return ax || ay ? Math.atan2(-ay, -ax) : Math.random() * Math.PI * 2;
}
// one jagged line that keeps its heading; it marks only the cells right on the line
// v42: a crack (or a shatter) never runs into a fossil: it stops a block short of any bone
function nearBone(gx, gy) { for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) { const x = gx + dx, y = gy + dy; if (x >= 0 && y >= 0 && x < cols && y < rows && grid[y * cols + x] === 8) return true; } return false; }
function crackLine(f, x, y, ang, len, width, delay) {
  let a = ang, px = x, py = y, inRock = false, gap = 0;
  const pts = [{ x, y }], n = Math.round(len / CRACK_STEP), born = tNow + (delay || 0);
  for (let k = 0; k < n; k++) {
    a += (Math.random() - 0.5) * 0.9 + (ang - a) * 0.15;
    px += Math.cos(a) * CRACK_STEP; py += Math.sin(a) * CRACK_STEP;
    const gx = Math.floor(px / CS), gy = Math.floor(py / CS);
    if (gx < 0 || gy < 0 || gx >= cols || gy >= rows) break;
    const m = grid[gy * cols + gx];
    if (m === 9 || nearBone(gx, gy)) break; // bedrock stops it, and so does a fossil (v42: cracks never reach bone)
    if (!m && inRock && ++gap > 4) break; // it jumps a little pocket of air, but ends where the rock does
    if (m && k * CRACK_STEP > 24) { inRock = true; gap = 0; } // (the hole right at the strike doesn't end it)
    // the stretch through the hole you just made counts too, so the next swing there lands on the crack.
    // Weakness fades toward the tip; the main line is weaker (darker) than its branches.
    const i = gy * cols + gx, w = Math.min(1, width / 1.7) * (1 - 0.6 * k / n), old = f.cells.get(i);
    if (!old) f.cells.set(i, { w, at: born + (k + 1) * CRACK_STEP / CRACK_GROW }); else if (old.w < w) old.w = w;
    pts.push({ x: px, y: py });
  }
  if (pts.length < 3) return null;
  const c = { pts, born, w: width, done: 0 };
  f.cracks.push(c); return c;
}
// a trunk plus a couple of side branches that split off as it goes
function crackTree(f, x, y, ang, len, width, delay) {
  const c = crackLine(f, x, y, ang, len, width, delay); if (!c) return null;
  const nb = 1 + (Math.random() * 2 | 0);
  for (let b = 0; b < nb; b++) {
    const k = 3 + (Math.random() * (c.pts.length - 3) | 0), p = c.pts[k]; if (!p) continue;
    crackLine(f, p.x, p.y, ang + (Math.random() < 0.5 ? -1 : 1) * (0.5 + Math.random() * 0.6), len * (0.25 + Math.random() * 0.25), width * 0.6, (delay || 0) + k * CRACK_STEP / CRACK_GROW);
  }
  return c;
}
function fractureAt(x, y) { // a crack whose lines run within a couple of cells of this spot (forgiving on a phone)
  const gx = Math.floor(x / CS), gy = Math.floor(y / CS);
  for (const f of fractures) for (let dy = -2; dy <= 2; dy++) for (let dx = -2; dx <= 2; dx++) if (f.cells.has((gy + dy) * cols + gx + dx)) return f;
  return null;
}
function fractureCrit(x, y, mat, charged) {
  if (pick.tool !== 'pick' || !FRACTURE_NEED[mat]) return;
  let f = fractureAt(x, y);
  if (f) { addStack(f, x, y, charged ? 2 : 1); return; }
  if (Math.random() > (charged ? 0.06 : 0.03) * luckMul()) return; // starting a crack takes a crit, and they're rare
  const ang = inwardAngle(x, y);
  f = { x, y, ang, mat, stacks: 0, need: FRACTURE_NEED[mat], t: 0, cracks: [], cells: new Map(), boom: -1, creep: 0, loot: 0, gems: 0 };
  fractures.push(f);
  crackTree(f, x, y, ang, 330 + Math.random() * 120, 1.7, 0);
  crackTree(f, x, y, ang + (Math.random() < 0.5 ? -1 : 1) * (0.6 + Math.random() * 0.4), 160 + Math.random() * 70, 1.2, 0.08);
  if (!f.cracks.length) { fractures.splice(fractures.indexOf(f), 1); return; }
  addStack(f, x, y, 1, true);
}
// any tool's hit near a crack builds it: fists, chisel, the pick's flat side
function crackHit(x, y, n) { const f = fractureAt(x, y); if (f) addStack(f, x, y, n || 1); }
function addStack(f, x, y, n, fresh) {
  if (f.boom >= 0) return;
  f.stacks = Math.min(f.need, f.stacks + n); f.t = 0;
  if (!fresh) {
    // the cracks drive deeper: the main line pushes on from its tip, and a new line splits off from the strike
    const main = f.cracks[0], tip = main.pts[main.pts.length - 1];
    crackLine(f, tip.x, tip.y, f.ang + (Math.random() - 0.5) * 0.5, 80 + f.stacks * 24, main.w * 0.8, 0);
    crackTree(f, x, y, inwardAngle(x, y) + (Math.random() - 0.5) * 0.8, 140 + f.stacks * 40, 1.4, 0);
  }
  const done = f.stacks >= f.need;
  popups.push({ x, y: y - 10, text: done ? 'SHATTER!' : `CRACK ${f.stacks}/${f.need}`, t: 0, big: done });
  spawnSparks(x, y, 0, -200, 10 + f.stacks * 4, false); spawnDust(x, y, 0, 0, 6 + f.stacks * 3, 'rgb(150,138,126)');
  shake = Math.min(10, shake + 1 + f.stacks); buzz(20 + f.stacks * 10);
  if (fresh) sfx('crackForm', 1, 0.1); else sfx('crackStack', f.stacks, 0.05);
  if (done) { f.boom = 0; f.chained = new Set(); buzz(60); sfx('shatterStart', 1, 0.2); }
}
function lootBreak(f, i) {
  const m = grid[i]; if (!m || m === 9 || m === 8) return; // a shatter breaks through anything but bedrock and bone, dark rock too
  const x = i % cols, y = (i / cols) | 0;
  if (nearBone(x, y)) return; // v42: and leaves a block of rock round any fossil
  grid[i] = 0; broken++; markDirty(x, y);
  // plain rock just crumbles away; gold and gems drop out right where they were in the wall
  if (isGem(m) || (m === 3 && Math.random() < 0.5)) { chiselling = true; spawnRock(x * CS + CS / 2, y * CS + CS / 2, 0, 0, m); chiselling = false; }
  else if (Math.random() < 0.25) spawnSmoke(x * CS + CS / 2, y * CS + CS / 2, 1);
}
// the shatter runs as a short show: light races out along every crack, bursting the rock open behind it
function stepBoom(f, dt) {
  f.boom += dt;
  const k = Math.min(1, f.boom / BOOM_TIME), ease = k * k * (3 - 2 * k);
  for (const c of f.cracks) {
    const upto = Math.floor(ease * (c.pts.length - 1));
    for (; c.done <= upto; c.done++) {
      const p = c.pts[c.done], gx = Math.floor(p.x / CS), gy = Math.floor(p.y / CS), r = 0; // only the blocks on the crack line itself break
      for (let dy = -r; dy <= r; dy++) for (let dx = -r; dx <= r; dx++) {
        const xx = gx + dx, yy = gy + dy; if (xx < 0 || yy < 0 || xx >= cols || yy >= rows) continue;
        const i = yy * cols + xx;
        for (const g of fractures) if (g !== f && g.boom < 0 && !f.chained.has(g) && g.cells.has(i)) { f.chained.add(g); addStack(g, p.x, p.y, 1); }
        lootBreak(f, i);
      }
      if (c.done % 3 === 0) { sfx('shatterTick', k, 0.03); spawnSparks(p.x, p.y, (Math.random() - 0.5) * 300, -250, 3, Math.random() < 0.5); spawnDust(p.x, p.y, 0, 0, 2, '#ffd27a'); }
    }
  }
  shake = Math.min(12, shake + dt * 40);
  if (f.boom >= BOOM_TIME) finishShatter(f);
}
function finishShatter(f) {
  const at = fractures.indexOf(f); if (at < 0) return;
  fractures.splice(at, 1);
  const cx0 = f.x, cy0 = f.y, R = 8 + f.need * 3;
  const cx = Math.floor(cx0 / CS), cy = Math.floor(cy0 / CS), cr = Math.ceil(R / CS) + 1;
  for (let gy = cy - cr; gy <= cy + cr; gy++) for (let gx = cx - cr; gx <= cx + cr; gx++) {
    if (gx < 0 || gy < 0 || gx >= cols || gy >= rows) continue;
    if (Math.hypot(gx * CS + CS / 2 - cx0, gy * CS + CS / 2 - cy0) < R * (0.7 + 0.4 * vnoise(gx * 0.5 + cx0, gy * 0.5))) lootBreak(f, gy * cols + gx);
  }
  chargedBurst(cx0, cy0, 0, -300); spawnSmoke(cx0, cy0, 12);
  flashes.push({ x: cx0, y: cy0, t: 0, R: R * 1.8 });
  shake = Math.min(16, shake + 8); buzz(110); sfx('shatter', 1, 0.1);
  // chain: the blast stresses any other crack nearby
  for (const g of fractures.slice()) {
    let near = false; for (const c of g.cracks) for (const p of c.pts) if (Math.hypot(p.x - cx0, p.y - cy0) < R * 2.2) near = true;
    if (near && g.boom < 0) setTimeout(() => { if (fractures.includes(g)) addStack(g, g.x, g.y, 1); }, 180);
  }
}
function updateFractures(dt) {
  for (let k = fractures.length - 1; k >= 0; k--) {
    const f = fractures[k]; f.t += dt;
    if (f.boom >= 0) { stepBoom(f, dt); continue; }
    let alive = false; for (const [i] of f.cells) if (grid[i]) { alive = true; break; }
    if (f.t > FRACTURE_LIFE || !alive) { fractures.splice(k, 1); continue; }
    // unstable rock sheds dust and grit from its cracks, more as it nears shattering
    const st = f.stacks / f.need;
    if (Math.random() < dt * (1 + st * 8)) {
      const c = f.cracks[(Math.random() * f.cracks.length) | 0], q = c.pts[(Math.random() * c.pts.length) | 0];
      if (solidPx(q.x, q.y)) spawnDust(q.x, q.y + 3, 0, 40, 1 + (st * 3 | 0), 'rgb(140,128,116)');
    }
    // and the cracks keep creeping slowly deeper while they last
    f.creep += dt;
    if (f.creep > 14 - st * 6 && f.cells.size < 1200) {
      f.creep = 0;
      const c = f.cracks[(Math.random() * f.cracks.length) | 0], q = c.pts[c.pts.length - 1];
      if (solidPx(q.x, q.y)) { crackLine(f, q.x, q.y, f.ang + (Math.random() - 0.5) * 0.8, 40, c.w * 0.7, 0); spawnDust(q.x, q.y, 0, 30, 3, 'rgb(140,128,116)'); }
    }
  }
  for (let k = popups.length - 1; k >= 0; k--) { const p = popups[k]; p.t += dt; p.y -= dt * (p.gold ? 18 : (p.life || 0) > 2 ? 6 : 30); if (p.t > (p.life || (p.gold ? 1.8 : 1.1))) popups.splice(k, 1); }
  for (let k = flashes.length - 1; k >= 0; k--) { const f = flashes[k]; f.t += dt; if (f.t > (f.beam ? 0.9 : 0.45)) flashes.splice(k, 1); }
  for (let k = glows.length - 1; k >= 0; k--) { const g = glows[k]; g.t += dt; if (g.t > g.life) glows.splice(k, 1); }
  boomFlash = Math.max(0, boomFlash - dt * 3);
}
function drawFractures() {
  ctx.save();
  for (const f of fractures) {
    const fade = Math.min(1, (FRACTURE_LIFE - f.t) / 10), heat = f.stacks / f.need, age = Math.min(1, f.t / FRACTURE_LIFE);
    const pulse = 0.6 + 0.4 * Math.sin(tNow * (4 + heat * 12)), boom = f.boom >= 0;
    const jit = heat >= 0.6 && !boom ? Math.round((Math.random() - 0.5) * heat * 1.6) : 0; // nearly gone: the cracked rock trembles
    // the crack is drawn in whole blocks, like the rock: the weaker a block, the darker it is
    for (const [i, c] of f.cells) {
      if (!grid[i] || tNow < c.at) continue;
      const x = (i % cols) * CS + jit, y = ((i / cols) | 0) * CS;
      if (tNow - c.at < 0.07) { ctx.fillStyle = 'rgba(255,236,190,0.9)'; ctx.fillRect(x, y, CS, CS); continue; } // the tip as it zips through
      ctx.fillStyle = `rgba(12,7,4,${Math.min(0.94, (0.5 + 0.35 * heat + 0.1 * age) * (0.35 + 0.65 * c.w)) * fade})`; ctx.fillRect(x, y, CS, CS);
      // the weakest blocks smoulder once it's close to going
      if (heat >= 0.5 && c.w > 0.7) { ctx.fillStyle = `rgba(255,110,30,${0.22 * heat * pulse * fade})`; ctx.fillRect(x + 2, y + 2, CS - 4, CS - 4); }
    }
    if (boom) for (const c of f.cracks) { // the shatter light racing along each line
      const p = c.pts[Math.min(c.done, c.pts.length - 1)], gx = Math.floor(p.x / CS), gy = Math.floor(p.y / CS);
      ctx.fillStyle = 'rgba(255,240,200,0.95)'; ctx.fillRect(gx * CS - 2, gy * CS - 2, CS + 4, CS + 4);
      ctx.fillStyle = 'rgba(255,190,90,0.5)'; ctx.fillRect(gx * CS - 6, gy * CS - 6, CS + 12, CS + 12);
    }
    if (!boom) for (let k = 0; k < f.need; k++) {
      const px = Math.round(f.x - (f.need - 1) * 5 + k * 10) - 3, py = Math.round(f.y - 18) - 3;
      ctx.fillStyle = `rgba(255,220,160,${0.6 * fade})`; ctx.fillRect(px - 1, py - 1, 8, 8);
      ctx.fillStyle = k < f.stacks ? `rgba(255,190,80,${fade})` : `rgba(30,20,12,${fade})`; ctx.fillRect(px, py, 6, 6);
    }
  }
  ctx.restore();
  for (const f of flashes) {
    const k = f.t / (f.beam ? 0.9 : 0.45);
    const kr = Math.min(1, f.t / 0.45);
    if (f.shock) { // v63: a pixel shock ring racing out
      const kk = Math.min(1, f.t / 0.3); if (kk >= 1) continue; const rr = f.R * (0.15 + 0.85 * Math.sqrt(kk)), n = Math.max(24, Math.round(rr * 0.8));
      ctx.fillStyle = `rgba(255,244,214,${(0.85 * (1 - kk)).toFixed(3)})`; const z = kk < 0.5 ? 4 : 2;
      for (let j = 0; j < n; j++) { const a = j / n * 6.2832; ctx.fillRect(Math.round((f.x + Math.cos(a) * rr) / 2) * 2 - z / 2, Math.round((f.y + Math.sin(a) * rr) / 2) * 2 - z / 2, z, z); }
      continue; }
    if (kr < 1) { ctx.beginPath(); ctx.arc(f.x, f.y, f.R * (0.3 + kr), 0, Math.PI * 2); ctx.strokeStyle = `rgba(255,230,170,${1 - kr})`; ctx.lineWidth = 4 * (1 - kr) + 1; ctx.stroke(); }
  }
  for (const p of popups) {
    if (p.t < 0) continue;
    const life = p.life || (p.gold ? 1.8 : 1.1), pop = Math.min(1, p.t / 0.12);
    ctx.save(); ctx.globalAlpha = Math.max(0, 1 - p.t / life); ctx.textAlign = 'center';
    ctx.font = `700 ${(p.big ? 18 : 12) * (p.gold ? 0.7 + 0.5 * pop : 1)}px "Pixelify Sans", system-ui, sans-serif`;
    ctx.fillStyle = p.gold ? '#ffe28a' : p.big ? '#ffd36e' : '#ffb35a'; pxText(ctx, p.text, p.x, p.y); ctx.restore();
  }
}
// small leftover pieces of hard rock (or any floating speck) break off instead of snagging the pick
function crumbleCrumbs(cx, cy, cr, vx, vy) {
  const seen = new Set();
  for (let gy = cy - cr; gy <= cy + cr; gy++) for (let gx = cx - cr; gx <= cx + cr; gx++) {
    if (gx < 0 || gy < 0 || gx >= cols || gy >= rows) continue;
    const i0 = gy * cols + gx, m0 = grid[i0];
    if (!m0 || m0 === 9 || m0 === 8 || seen.has(i0)) continue;
    // flood the connected piece of the same kind (hard) or of any rock (for specks), stopping once it's clearly big
    const same = m0 === 2, stack = [i0], piece = [], LIMIT = same ? 5 : 3;
    seen.add(i0);
    while (stack.length && piece.length <= LIMIT) {
      const i = stack.pop(); piece.push(i);
      const x = i % cols, y = (i / cols) | 0;
      for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const nx = x + dx, ny = y + dy; if (nx < 0 || ny < 0 || nx >= cols || ny >= rows) { if (!same) piece.length = LIMIT + 1; continue; }
        const j = ny * cols + nx, mj = grid[j];
        if (!mj || seen.has(j)) continue;
        if (same ? mj === 2 : true) { seen.add(j); stack.push(j); }
        else if (mj === 9) piece.length = LIMIT + 1;
      }
    }
    if (piece.length > (same ? 4 : 2) || piece.some(i => grid[i] === 8)) continue;
    for (const i of piece) {
      const x = i % cols, y = (i / cols) | 0, m = grid[i];
      grid[i] = 0; broken++; markDirty(x, y);
      if (Math.random() < 0.5) spawnRock(x * CS + CS / 2, y * CS + CS / 2, -vx * 0.1 + (Math.random() - 0.5) * 160, -vy * 0.1 - 80, m);
      if (m === 2) spawnSparks(x * CS + CS / 2, y * CS + CS / 2, vx, vy, 5, false); else spawnSmoke(x * CS + CS / 2, y * CS + CS / 2, 1);
    }
  }
}
// the flat face works like a hammer on hard rock: with enough charge it knocks a chunk out
function hammer(x, y, vx, vy, s) {
  const ch = pick.charge;
  clang(x, y, vx, vy, s);
  if (!pick.locked) return false;
  chargedBurst(x, y, vx, vy);
  pick.locked = false;
  const rad = CS * (2.65 + Math.min(1, (s - IMPACT) / 900));
  const cx = Math.floor(x / CS), cy = Math.floor(y / CS), cr = Math.ceil(rad / CS) + 1;
  let n = 0;
  for (let gy = cy - cr; gy <= cy + cr; gy++) for (let gx = cx - cr; gx <= cx + cr; gx++) {
    if (gx < 0 || gy < 0 || gx >= cols || gy >= rows) continue;
    const i = gy * cols + gx;
    if (grid[i] !== 2 || Math.hypot(gx * CS + CS / 2 - x, gy * CS + CS / 2 - y) > rad) continue;
    grid[i] = 0; broken++; n++; markDirty(gx, gy);
    if (Math.random() < 0.4) spawnRock(gx * CS + CS / 2, gy * CS + CS / 2, -vx * 0.1 + (Math.random() - 0.5) * 200, -vy * 0.1 - 90 - Math.random() * 120, 2);
  }
  crumbleCrumbs(cx, cy, cr + 2, vx, vy);
  fractureCrit(x, y, 2, true);
  spawnSparks(x, y, vx, vy, 18 + n, false);
  spawnSmoke(x, y, 2);
  pick.charge = 0;
  pick.heat = Math.min(1.4, pick.heat + 0.15);
  shake = Math.min(10, shake + 3); buzz(40);
  return n > 0;
}
function clang(x, y, vx, vy, s) {
  spawnSparks(x, y, vx, vy, 10 + Math.min(14, s / 120 | 0), false);
  spawnDust(x, y, -vx, -vy, 4, '#fff1c4');
  spawnDust(x, y, -vx, -vy, 3, 'rgb(150,150,165)');
  shake = Math.min(7, shake + 0.6 + s / 1500);
  buzz(14); sfx('clang', clamp(s / 1200, 0, 1), 0.05);
}
function markDirty(x, y) {
  // v52: only rocks near the changed cell re-check what they stand on (this used to wake every resting rock in the
  // mine on every hit, so a pile of rubble cost full physics again the moment you swung)
  wakeAt(x, y);
  for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) dirty.add((y + dy) * 65536 + (x + dx));
}

