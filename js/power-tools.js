"use strict";
// Part of Pickaxe Pit. All js/ files share one global scope, loaded in the order index.html lists them. See CLAUDE.md.
// ---------- v45: the drill. It bores through anything but bedrock, dark rock included, but it gets hot: the harder the
// rock, the faster. Past the red line it seizes up and won't turn again until it has cooled down. ----------
var drill = { heat: 0, jam: false, boring: 0, spin: 0, dark: new Map(), warnT: 0, lastBore: 0 };
const drillLv = () => lvOf('drill'), drillHeatMul = () => drillLv().heat * (1 - 0.08 * rankSum('drill'));
const DRILL_HEAT = { 1: 0.1, 3: 0.12, 6: 0.14, 7: 0.16, 8: 0.1, 5: 0.2, 2: 0.3 }; // heat per second of boring, by rock
function drillTip(blocks) {
  const D = drill, Lv = drillLv(), loc = pick.tipLoc, tp = pick.spikePrev[0];
  let tip = wpt(loc.a, loc.b); const ux = Math.cos(pick.th), uy = Math.sin(pick.th);
  D.boring = 0;
  if (pick.held && !D.jam) {
    D.spin += DT * 46;
    const bx = tip.x + ux * 3, by = tip.y + uy * 3, rad = CS * 0.95, cx = Math.floor(bx / CS), cy = Math.floor(by / CS);
    const hf = D.heat > 0.7 ? Math.max(0.35, 1 - (D.heat - 0.7) * 1.8) : 1, rate = 5.5 * Lv.speed * hf; // it slows as it gets too hot
    let hot = 0;
    for (let gy = cy - 2; gy <= cy + 2; gy++) for (let gx = cx - 2; gx <= cx + 2; gx++) {
      if (gx < 0 || gy < 0 || gx >= cols || gy >= rows) continue;
      const i = gy * cols + gx, m = grid[i]; if (!m || m === 9) continue;
      if (Math.hypot(gx * CS + CS / 2 - bx, gy * CS + CS / 2 - by) > rad + CS * 0.5) continue;
      hot = Math.max(hot, DRILL_HEAT[m] || 0.1); D.boring = m === 2 ? 2 : Math.max(D.boring, 1);
      if (m === 2) { // dark rock: ground away slowly, with sparks
        const v = (D.dark.get(i) || 0) + rate * 0.42 * DT; D.dark.set(i, v);
        if (Math.random() < 0.08) spawnSparks(gx * CS + CS / 2, gy * CS + CS / 2, -ux * 300, -uy * 300, 1, false);
        if (v >= 1.4) { D.dark.delete(i); grid[i] = 0; broken++; markDirty(gx, gy); if (Math.random() < 0.3) spawnRock(gx * CS + CS / 2, gy * CS + CS / 2, -ux * 120 + (Math.random() - 0.5) * 100, -uy * 120 - 80, 2); spawnSparks(gx * CS + CS / 2, gy * CS + CS / 2, -ux * 300, -uy * 300, 4, false); }
      } else damageCell(gx, gy, rate * (m === 5 ? 0.6 : 1) * DT, -ux * 260, -uy * 260);
    }
    if (D.boring) {
      D.heat = Math.min(1, D.heat + hot * drillHeatMul() * DT); D.lastBore = tNow;
      if (Math.random() < 0.25) { const c = MAT[matAt(bx, by)] ? MAT[matAt(bx, by)].c : [150, 140, 130]; spawnDust(tip.x, tip.y, -ux * 260 + (Math.random() - 0.5) * 200, -uy * 260 - 60, 1, `rgb(${c[0] + 40},${c[1] + 36},${c[2] + 30})`); }
      shake = Math.max(shake, 1.2 + D.boring * 0.6); if (Math.random() < 0.02) buzz(12);
      sfx('drill', D.heat, 0.07);
      if (D.heat >= 1) { // seized
        D.jam = true; sfx('overheat', 1, 0.3); buzz(160); shake = Math.min(10, shake + 4);
        spawnSmoke(tip.x, tip.y, 10); spawnSparks(tip.x, tip.y, -ux * 200, -uy * 200, 16, true);
        popups.push({ x: tip.x, y: Math.max(40, tip.y - 70), text: 'Overheated! Let it cool down', t: 0, big: true });
      }
    } else sfx('drillIdle', D.heat, 0.11);
  }
  if (!tp) return;
  const hit = march(tp.x, tp.y, tip.x, tip.y); if (!hit) return;
  const o = pushOut(hit.sx, hit.sy); if (blocks && !blocks(o.nx, o.ny)) return;
  if (!solidPx(tp.x, tp.y)) { pick.cx += hit.fx - tip.x; pick.cy += hit.fy - tip.y; tip = wpt(loc.a, loc.b); contact(tip, o.nx, o.ny, 0, 0.02, 0.25); }
  else contact(tip, o.nx, o.ny, o.depth, 0.02, 0.2);
  pick.touchAny = true;
  if (D.jam && pick.held && Math.random() < 0.004) sfx('clang', 0.15, 0.2);
}
// cooling: always, a little faster once it's put down, and much faster with the water jacket
function drillCool(dt) {
  const D = drill; if (!(save.lv.drill > 0)) return;
  const working = pick.tool === 'drill' && tNow - D.lastBore < 0.1;
  if (!working) D.heat = Math.max(0, D.heat - dt * (pick.tool === 'drill' && pick.held ? 0.07 : 0.12) * (D.jam ? 2 : 1) * drillLv().cool); // a seized motor sheds heat faster (it's off)
  if (D.jam && D.heat < 0.35) { D.jam = false; sfx('click', 1, 0.05); sfx('drillIdle', 0, 0.05); if (pick.tool === 'drill') { const t = wpt(pick.tipLoc.a, 0); popups.push({ x: t.x, y: Math.max(40, t.y - 30), text: 'Cool enough: drill away', t: 0 }); } }
  if (pick.tool !== 'drill') return;
  const m = wpt(-pick.Ld * 0.05, -pick.Ld * 0.08 * (Math.cos(pick.th) < 0 ? -1 : 1));
  if (D.heat > 0.6 && Math.random() < (D.heat - 0.6) * dt * 30) spawnSmoke(m.x, m.y - 4, 1);
  if (save.lv.drill >= 2 && D.heat > 0.35 && Math.random() < dt * 6 * D.heat) { smoke.push({ x: m.x, y: m.y - 6, vx: (Math.random() - 0.5) * 30, vy: -70 - Math.random() * 40, r: 3, t: 0, life: 0.7, shade: 236 }); if (Math.random() < 0.1) sfx('sizzle', 0.3, 0.3); }
  if (D.heat > 0.8 && !D.jam && (D.warnT -= dt) <= 0) { D.warnT = 0.42 - (D.heat - 0.8) * 1.2; sfx('heatBeep', D.heat, 0.1); }
  if (D.jam && Math.random() < dt * 2) sfx('sizzle', 0.4, 0.2);
  if (!D.jam && !(pick.held && tNow - D.lastBore < 0.1)) D.spin += dt * (pick.held ? 30 : 0);
}
// ---------- v45: the vacuum. A nozzle on a hose that runs back into the pouch: loose rocks in front of it are sucked
// in, thunk along the hose and drop into the pouch. ----------
const vac = { q: [], t: 0 };
const vacLv = () => lvOf('vacuum'), vacReach = () => vacLv().R + 12 * rankSum('vacuum');
function vacuumStep() {
  // what's in the hose rides along it and comes out at the pouch
  for (let k = vac.q.length - 1; k >= 0; k--) { const it = vac.q[k]; it.t += DT / it.T; if (it.t < 1) continue;
    vac.q.splice(k, 1); const r = it.r, M = bag.mouth; r.x = r.px = M.x; r.y = r.py = M.y - 2; r.held = false; r.sh = null; r.feed = 3; r.noFeed = 0; if (rocks.length < MAX_ROCKS) rocks.push(r); sfx('vacPlop', 1, 0.05); }
  if (pick.tool !== 'vacuum' || !pick.held || dyn.mode) return;
  const L = pick.Lv, mo = wpt(L + 2, 0), ux = Math.cos(pick.th), uy = Math.sin(pick.th), R = vacReach(), pw = vacLv().pow, filt = vacLv().filter;
  // v67: with the nozzle in water it drinks the pit dry (the water runs out the far end of the hose; it takes no room)
  if (wVol > 0 && wetAt(mo.x, mo.y) > 0.3) { wVol = Math.max(0, wVol - 3 * (vacLv().wat || 1) * DT); wFillT = Math.min(wFillT, 0.1); if (Math.random() < 0.3) spawnDust(mo.x, mo.y, -ux * 200, -uy * 200, 1, 'rgb(150,206,250)'); if (Math.random() < 0.05) sfx('splash', 0.3, 0.1); }
  const room = Math.floor(bagMax() - (bag.used || 0)) - vac.q.length;
  sfx('vac', room > 0 ? 1 : 0.4, 0.14);
  if (room <= 0) { if ((vac.t -= DT) <= 0) { vac.t = 1.5; popups.push({ x: mo.x, y: Math.max(40, mo.y - 30), text: 'The pouch is full', t: 0 }); } return; }
  let took = 0;
  for (let k = rocks.length - 1; k >= 0; k--) { const r = rocks[k];
    if (r.inside || r.held || r.sh || r.feed > 0) continue;
    if (filt && !valuable(r)) continue;
    const dx = mo.x - r.x, dy = mo.y - r.y, d = Math.hypot(dx, dy) || 1; if (d > R) continue;
    if (d > 16 && (-dx * ux - dy * uy) / d < 0.25) continue; // only what's in front of the nozzle
    if (d < 9 + r.r && took < 2 && room - took > 0) { // in it goes
      rocks.splice(k, 1); took++;
      const hl = Math.hypot(bag.mouth.x - mo.x, bag.mouth.y - mo.y);
      vac.q.push({ r, t: 0, T: 0.3 + hl / 1400 }); sfx('vacThunk', 1, 0.04); buzz(6); continue;
    }
    const a = pw * (1800 + 4200 * (1 - d / R)) * DT * DT;
    r.px -= dx / d * a; r.py -= dy / d * a; r.px += (r.x - r.px) * 0.04; r.py += (r.y - r.py) * 0.04; // pulled in, and steadied so it doesn't orbit
  }
  // dust and smoke drift in too
  if (Math.random() < 0.3) { const a = pick.th + (Math.random() - 0.5) * 1.6, dd = R * (0.5 + Math.random() * 0.5); dust.push({ x: mo.x + Math.cos(a) * dd, y: mo.y + Math.sin(a) * dd, vx: -Math.cos(a) * dd * 3, vy: -Math.sin(a) * dd * 3 - 40, t: 0, life: 0.3, size: 2, col: 'rgba(200,190,175,.6)' }); }
}
// where the hose runs: from the back of the nozzle, sagging, to the pouch's mouth
function hosePts() {
  const a = wpt(-6, 0), b = bag.mouth, d = Math.hypot(b.x - a.x, b.y - a.y), sag = 30 + d * 0.22;
  const c = { x: (a.x + b.x) / 2, y: Math.max(a.y, b.y) + sag }; return { a, b, c };
}
const qAt = (h, t) => { const u = 1 - t; return { x: u * u * h.a.x + 2 * u * t * h.c.x + t * t * h.b.x, y: u * u * h.a.y + 2 * u * t * h.c.y + t * t * h.b.y }; };
function drawHose() {
  if (!(save.lv.vacuum > 0) || pick.tool !== 'vacuum' || dyn.mode || !bag.mouth) return;
  const h = hosePts(); ctx.lineCap = 'round';
  const path = () => { ctx.beginPath(); ctx.moveTo(h.a.x, h.a.y); ctx.quadraticCurveTo(h.c.x, h.c.y, h.b.x, h.b.y); };
  path(); ctx.strokeStyle = '#1a1410'; ctx.lineWidth = 9; ctx.stroke();
  path(); ctx.strokeStyle = '#4a5a52'; ctx.lineWidth = 6; ctx.stroke();
  path(); ctx.strokeStyle = 'rgba(160,190,175,.5)'; ctx.lineWidth = 6; ctx.setLineDash([2, 5]); ctx.lineDashOffset = -tNow * (pick.held ? 40 : 0); ctx.stroke(); ctx.setLineDash([]);
  for (const it of vac.q) { const p = qAt(h, it.t), s = it.r.r + 2; ctx.fillStyle = '#1a1410'; ctx.beginPath(); ctx.arc(p.x, p.y, s + 1.5, 0, Math.PI * 2); ctx.fill(); ctx.fillStyle = '#5c6e64'; ctx.beginPath(); ctx.arc(p.x, p.y, s, 0, Math.PI * 2); ctx.fill(); ctx.fillStyle = it.r.col; ctx.globalAlpha = 0.5; ctx.beginPath(); ctx.arc(p.x, p.y, s * 0.5, 0, Math.PI * 2); ctx.fill(); ctx.globalAlpha = 1; }
}
function pickCapsules() {
  const L = (a, b) => wpt(a, b);
  if (pick.tool === 'fist') { const c = L(0, 0); return [[c, c, pick.rf]]; }
  if (pick.tool === 'chisel') return [[L(-6, 0), L(pick.Lc, 0), 3]];
  if (pick.tool === 'drill') return [[L(-pick.Ld * 0.2, 0), L(pick.Ld, 0), 4]];
  if (pick.tool === 'vacuum') return [[L(0, 0), L(pick.Lv * 0.8, 0), 4]];
  if (isScoop()) return [[L(-pick.Ls * 0.2, 0), L(pick.blade0, 0), 3], [L(pick.blade0, 0), L(pick.blade1, 0), 2.5]];
  const { Lg, Lb, hf, thk } = pick;
  return [
    [L(-Lb, 0), L(Lg, 0), 3.5],
    [L(Lg, 0), L(pick.tipLoc.a + 2, pick.tipLoc.b - 3), 4.5],
    [L(Lg - thk, -hf * 0.55), L(Lg + thk, -hf * 0.55), hf * 0.5]
  ];
}
function rockVsPick(r, caps) {
  const bb = caps.bb; if (bb && (r.x < bb[0] - r.r || r.x > bb[2] + r.r || r.y < bb[1] - r.r || r.y > bb[3] + r.r)) return; // v52: nowhere near the tool
  for (const [A, B, rad] of caps) {
    const ex = B.x - A.x, ey = B.y - A.y, l2 = ex * ex + ey * ey || 1;
    let t = ((r.x - A.x) * ex + (r.y - A.y) * ey) / l2; t = t < 0 ? 0 : t > 1 ? 1 : t;
    const qx = A.x + ex * t, qy = A.y + ey * t, dx = r.x - qx, dy = r.y - qy, rr = r.r + rad, d2 = dx * dx + dy * dy;
    if (d2 >= rr * rr) continue;
    const d = Math.sqrt(d2) || 0.001, nx = d2 ? dx / d : 0, ny = d2 ? dy / d : -1, depth = rr - d;
    if (pick.stuck) { r.x += nx * depth; r.y += ny * depth; continue; }
    const rx = qx - pick.cx, ry = qy - pick.cy, mp = effMass(rx, ry, nx, ny) * (pick.tool === 'pick' ? 4 : 1), mr = r.m; // loose rocks barely deflect a pickaxe swing
    r.x += nx * depth * mp / (mp + mr); r.y += ny * depth * mp / (mp + mr);
    pick.cx -= nx * depth * mr / (mp + mr); pick.cy -= ny * depth * mr / (mp + mr);
    const rv = { x: (r.x - r.px) / DT, y: (r.y - r.py) / DT }, pv = pvel(rx, ry);
    const vn = (rv.x - pv.x) * nx + (rv.y - pv.y) * ny;
    if (vn < 0) {
      const j = -1.1 * vn / (1 / mr + 1 / mp);
      r.px -= nx * j / mr * DT; r.py -= ny * j / mr * DT;
      if (pick.tool !== 'pick') impulse(rx, ry, -nx * j, -ny * j); // loose rocks don't kick the heavy pickaxe around (that wound it up and flung it)
    }
  }
}

const hashGrid = { w: 0, h: 0, head: null, next: new Int32Array(0) };
let sleepWake = false; // v49: set when the wall changes, so resting rocks re-check what they stand on (v52: whole-wall changes only)
// v52: cells where the wall changed this step, on a coarse map (one entry per 2x2 cells): sleepers next to one wake up
const WK = 2 * CS; let wakeMap = null, wakeW = 0, wakeH = 0; const wakeList = [];
function wakeAt(gx, gy) {
  if (!wakeMap) return;
  const x = (gx * CS + CS * 0.5 + SW) / WK | 0, y = (gy * CS + CS * 0.5) / WK | 0;
  for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) { const xx = x + dx, yy = y + dy; if (xx < 0 || yy < 0 || xx >= wakeW || yy >= wakeH) continue; const i = yy * wakeW + xx; if (!wakeMap[i]) { wakeMap[i] = 1; wakeList.push(i); } }
}
const wokenNear = (x, y) => { const xx = (x + SW) / WK | 0, yy = y / WK | 0; return xx >= 0 && yy >= 0 && xx < wakeW && yy < wakeH && wakeMap[yy * wakeW + xx] === 1; };
// v52: is a sleeping rock still held up? (wall just under it, or another rock it rests on). Checked every few seconds
// instead of waking every rock on a timer, which kept a settled pile shuffling forever.
function rockSupported(r) {
  const y = r.y + r.r + 1.5; if (solidPx(r.x, y) || solidPx(r.x - r.r * 0.6, y) || solidPx(r.x + r.r * 0.6, y)) return true;
  for (const c of rocks) { if (c === r || c.inside || c.held || c.y <= r.y) continue; const dx = c.x - r.x, dy = c.y - r.y, rr = r.r + c.r + 1.5; if (dx * dx + dy * dy < rr * rr && dy > Math.abs(dx) * 0.35) return true; }
  return false;
}
function stepRocks() {
  const n = rocks.length;
  // bring a handful to the opening and the pouch takes it from there
  if (grabAt && grabPtr !== null && Math.hypot(grabAt.x - bag.mouth.x, grabAt.y - bag.mouth.y) < 26 + bag.gap) {
    for (const r of rocks) if (r.held) { r.held = false; r.feed = 3; r.px = r.x - (r.x - r.px) * 0.3; r.py = r.y - (r.y - r.py) * 0.3; }
  }
  const magR = save.lv.vacuum && bag.cen.x >= 0 && !bag.spill && !bagFull() && bag.carry === null ? lvOf('vacuum').mag + 12 * rankSum('vacuum') : 0; // the vacuum's draught pulls gold and gems into the pouch
  const fullNow = bagFull(), pocketNow = pouchLv().pocket;
  for (let k = 0; k < n; k++) {
    const r = rocks[k];
    // v49: a rock resting on the floor sleeps (no gravity, no grid test) until something moves it, the wall changes or the pouch/tool comes near
    if (r.sl) {
      if ((r.wk -= DT) < 0 && rockSupported(r)) r.wk = 1 + Math.random() * 0.5;
      if (r.wk < 0 || r.x !== r.px || r.y !== r.py || r.held || r.inside || r.feed > 0 || sleepWake || (wakeList.length && wokenNear(r.x, r.y)) || (magR > 0 && (r.ore || r.gem)) || (wetN && wetAt(r.x, r.y) > 0.35 && !r.wet)) { r.sl = false; r.st = 0; } // (and every few seconds it checks it's still held up)
      else { r.ix = r.x; r.iy = r.y; r.touch = false; r.floor = true; continue; }
    }
    let vx = (r.x - r.px) * 0.9985, vy = (r.y - r.py) * 0.9985;
    if (wetN && !r.inside && !r.held) { // v51: in water a rock sinks slowly and drifts with the current
      const wi = waterIdx(r.x, r.y), w = wi >= 0 ? water[wi] : 0;
      if (w > 0.35) { vx *= 0.993; vy *= 0.99; vy -= G * DT * DT * 0.45; vx += clamp(wnx[wi], -0.05, 0.05) * 0.5;
        if (!r.wet) { r.wet = true; const sp = Math.hypot(vx, vy) / DT; if (sp > 90) splash(r.x, r.y, Math.min(1, sp / 600)); } }
      else r.wet = false;
    }
    if (r.inside && bag.vmx !== undefined) { vx = bag.vmx + (vx - bag.vmx) * 0.985; vy = bag.vmy + (vy - bag.vmy) * 0.985; }
    r.px = r.x; r.py = r.y;
    r.x += vx; r.y += vy + G * DT * DT;
    if (r.held && grabAt) {
      r.x += (grabAt.x + r.ox - r.x) * 0.2; r.y += (grabAt.y + r.oy - r.y) * 0.2;
      r.px += (r.x - r.px) * 0.12; r.py += (r.y - r.py) * 0.12;
    }
    if (magR > 0 && !r.inside && !r.held && (r.ore || r.gem) && !r.sh) {
      const dx = bag.mouth.x - r.x, dy = bag.mouth.y - r.y, d = Math.hypot(dx, dy);
      if (d < magR && d > 1) { const a = (2700 + 2400 * (1 - d / magR)) * DT * DT; r.x += dx / d * a; r.y += dy / d * a; r.px += (r.x - r.px) * 0.015; r.py += (r.y - r.py) * 0.015; if (Math.random() < 0.01) spawnSparks(r.x, r.y, dx / d * 80, dy / d * 80, 1, true); }
    }
    if (!r.inside && !r.held) {
      if (r.noFeed > 0) r.noFeed -= DT;
      else if (!bag.spill && (!fullNow || (r.gem && pocketNow)) && Math.hypot(r.x - bag.mouth.x, r.y - bag.mouth.y) < r.r + bag.gap + 4) r.feed = Math.max(r.feed || 0, 1.5);
      const fits = !fullNow || (r.gem && pocketNow);
      if (r.feed > 0 && !bag.spill && fits) { r.feed -= DT; feedRock(r); } else if (!fits) r.feed = 0;
    }
    r.ix = r.x; r.iy = r.y; r.touch = false; r.floor = false; r.onR = false; r.hv = 0;
  }
  // v49: a flat grid of linked lists instead of a Map of arrays (no garbage each step), and pairs are only looked at from
  // the side of a rock that's awake, so a pile of sleeping rubble costs next to nothing
  const HS = 18, gx0 = -SW - 2 * HS, gw = Math.ceil((W + SW) / HS) + 5, gh = Math.ceil(H / HS) + 6;
  if (hashGrid.w !== gw || hashGrid.h !== gh) { hashGrid.w = gw; hashGrid.h = gh; hashGrid.head = new Int32Array(gw * gh); }
  if (hashGrid.next.length < n) hashGrid.next = new Int32Array(Math.max(n, MAX_ROCKS + 64));
  const head = hashGrid.head, next = hashGrid.next, cxOf = x => clamp(((x - gx0) / HS) | 0, 0, gw - 1), cyOf = y => clamp(((y + 2 * HS) / HS) | 0, 0, gh - 1);
  head.fill(-1);
  for (let k = 0; k < n; k++) { const r = rocks[k], c = cyOf(r.y) * gw + cxOf(r.x); next[k] = head[c]; head[c] = k; }
  for (let it = 0; it < 2; it++) for (let k = 0; k < n; k++) {
    const a = rocks[k]; if (a.sl) continue;
    const cx = cxOf(a.x), cy = cyOf(a.y);
    for (let oy = -1; oy <= 1; oy++) { const yy = cy + oy; if (yy < 0 || yy >= gh) continue;
      for (let ox = -1; ox <= 1; ox++) { const xx = cx + ox; if (xx < 0 || xx >= gw) continue;
        for (let m = head[yy * gw + xx]; m !== -1; m = next[m]) {
          if (m === k) continue;
          const c = rocks[m]; if (!c.sl && m < k) continue; // awake pairs once; sleepers from the awake side
          const dx = c.x - a.x, dy = c.y - a.y, rr = a.r + c.r, d2 = dx * dx + dy * dy;
          // a neighbour moving (or falling away underneath) wakes a sleeper. v52: it has to really move (over 0.45 px a step,
          // about 110 px/s); the small shuffling inside a pile used to keep waking the whole heap. Something sliding away slowly
          // underneath is caught by the support check (rockSupported) within about a second.
          if (c.sl && it === 0 && d2 < (rr + 1.5) * (rr + 1.5) && (a.x - a.px) ** 2 + (a.y - a.py) ** 2 > 0.2) { c.sl = false; c.st = 0; }
          if (d2 >= rr * rr || d2 < 1e-6) continue;
          const d = Math.sqrt(d2), over = (rr - d) * 0.5; let wa = c.m / (a.m + c.m), wc = 1 - wa;
          if (c.sl) { wa = 2; wc = 0; if (!a.inside && dy > d * 0.5) a.floor = true; } // a sleeper is a solid floor for the rock settling on it (v52: with floor friction, so piles come to rest)
          else if (!a.inside && !c.inside) { if (dy > d * 0.5) a.onR = true; else if (-dy > d * 0.5) c.onR = true; }
          a.x -= dx / d * over * wa; a.y -= dy / d * over * wa; c.x += dx / d * over * wc; c.y += dy / d * over * wc;
          a.touch = c.touch = true;
          // v52: remember how fast the fastest thing that hit each rock was going (see the speed cap below)
          const va = (a.ix - a.px) ** 2 + (a.iy - a.py) ** 2, vc = c.sl ? 0 : (c.ix - c.px) ** 2 + (c.iy - c.py) ** 2;
          if (vc > a.hv) a.hv = vc; if (va > c.hv) c.hv = va;
        }
      }
    }
  }
  // separation must not launch rocks: cap the speed that overlap fixes add.
  // v52: and when only slow rocks were involved (a pile pressing together under its own weight), the push moves them
  // but adds almost no speed. The full 0.9 px/step turned that pressure into a constant ~100 px/s jiggle that kept whole
  // piles awake. A rock struck by something moving (over 1 px a step, ~240 px/s) still gets knocked as before.
  for (let k = 0; k < n; k++) {
    const r = rocks[k]; if (r.held) continue;
    if (r.sl) { if (r.x !== r.ix || r.y !== r.iy) { r.sl = false; r.st = 0; r.px = r.ix; r.py = r.iy; } else continue; } // shoved by a waking neighbour
    const own = (r.ix - r.px) ** 2 + (r.iy - r.py) ** 2, CAP = Math.max(own, r.hv) > 1 ? 0.9 : 0.12;
    const cx = r.x - r.ix, cy = r.y - r.iy, c = Math.hypot(cx, cy);
    if (c > CAP) { r.px += cx - cx * CAP / c; r.py += cy - cy * CAP / c; }
  }
  // the pickaxe's handle passes through loose rocks; only the head shoves them, so swings don't snag on rubble
  const caps = pick.tool === 'pick' ? pickCapsules().slice(1) : pickCapsules();
  { let x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9; for (const [A, B, rad] of caps) { x0 = Math.min(x0, A.x - rad, B.x - rad); y0 = Math.min(y0, A.y - rad, B.y - rad); x1 = Math.max(x1, A.x + rad, B.x + rad); y1 = Math.max(y1, A.y + rad, B.y + rad); } caps.bb = [x0, y0, x1, y1]; }
  let count = 0, gold = 0, gems = 0, rubies = 0, fos = 0, area = 0, used = 0;
  const pack = pouchLv().pack || 1, pocket = pouchLv().pocket;
  for (let k = 0; k < n; k++) {
    const r = rocks[k];
    if (r.sl) { rockVsBag(r); if (!r.inside && !r.sh && !(r.feed > 0 && isScoop())) rockVsPick(r, caps); continue; } // a push from either wakes it next step
    const bx0 = r.x, by0 = r.y;
    rockVsBag(r);
    // the mesh pushing a rock back moves it but doesn't fling it (big kicks here made rocks rattle and the pouch roll)
    if (r.inside) { const cx = r.x - bx0, cy = r.y - by0, c = Math.hypot(cx, cy), BC = 0.5;
      if (c > BC) { r.px += cx - cx * BC / c; r.py += cy - cy * BC / c; } }
    collideRockGrid(r);
    if (!r.inside && !r.sh && !(r.feed > 0 && isScoop())) rockVsPick(r, caps); // rocks tipped off the shovel into the pouch pass the blade
    if (!r.held && (r.floor || r.touch)) {
      let vx = r.x - r.px, vy = r.y - r.py;
      const f = r.floor ? 0.6 : (r.inside ? 0.975 : r.onR ? 0.7 : 0.85); // rocks in the pouch slide over each other, so a full pouch slumps (v52: rubble resting on rubble grips a bit more)
      vx *= f; if (r.floor) vy *= 0.9;
      if (r.floor && !r.inside && vx * vx + vy * vy < 0.02) { vx = 0; vy = Math.min(vy, 0); }
      r.px = r.x - vx; r.py = r.y - vy;
    }
    // v46: in the sack rocks pack down a little (more with each level); out of it they ease back to full size
    { const r0 = r.r0 || (r.r0 = r.r), want = r.inside ? r0 * pack : r0;
      if (Math.abs(r.r - want) > 0.01) { const nr = r.r + (want - r.r) * 0.08, f = nr / r.r; r.r = nr; for (let j = 0; j < r.shape.length; j++) r.shape[j] *= f; } }
    if (r.inside && r.gem && pocket && !r.pocketed) { r.pocketed = true; pocketIn(r); }
    // v52: at rest = within 1.5 px for 0.3 s (was 1 px for 0.4 s), so rubble jostling in a pile settles
    if (!r.inside && !r.held && (r.floor || r.touch) && !(r.feed > 0) && !r.siftT && Math.abs(r.r - (r.r0 || r.r)) < 0.02 && (r.x - r.ax) ** 2 + (r.y - r.ay) ** 2 < 2.25) { if ((r.st = (r.st || 0) + DT) > 0.3) { r.sl = true; r.px = r.x; r.py = r.y; r.wk = 1 + Math.random() * 0.5; } } else { r.st = 0; r.ax = r.x; r.ay = r.y; }
    if (r.inside) {
      count++; area += r.r * r.r * 3.4; used += roomOf(r); if (r.ore) gold++; if (r.gem && !r.ruby) gems++; if (r.ruby) rubies++;
      // inside a soft pouch a rock can't rattle around fast; cap its speed relative to the pouch
      if (bag.vmx !== undefined) {
        const rx = r.x - r.px - bag.vmx, ry = r.y - r.py - bag.vmy, rv = Math.hypot(rx, ry), RC = 260 * DT;
        if (rv > RC) { r.px = r.x - bag.vmx - rx * RC / rv; r.py = r.y - bag.vmy - ry * RC / rv; }
      }
    }
  }
  for (let k = rocks.length - 1; k >= 0; k--) {
    const r = rocks[k];
    if (r.pocketed && r.inside) { rocks.splice(k, 1); continue; } // tucked into the gem pocket
    if (!isFinite(r.x) || !isFinite(r.y) || r.y > H + 60) { rocks.splice(k, 1); continue; }
    // the lava pit takes anything that isn't in the pouch
    if (!r.inside && !r.held && r.x < 0 && inLava(r.x, r.y + r.r)) {
      rocks.splice(k, 1); shop.melt++;
      spawnSmoke(r.x, r.y - 2, 3); spawnSparks(r.x, r.y, 0, -300, 6, true); buzz(6); lavaBubble(r.x, true); sfx('sploosh', 0.45 + r.r / 14, 0.05);
    }
  }
  sleepWake = false;
  if (!wakeMap || wakeW !== Math.ceil((SW + W) / WK) + 1 || wakeH !== Math.ceil(H / WK) + 1) { wakeW = Math.ceil((SW + W) / WK) + 1; wakeH = Math.ceil(H / WK) + 1; wakeMap = new Uint8Array(wakeW * wakeH); wakeList.length = 0; }
  for (const i of wakeList) wakeMap[i] = 0; wakeList.length = 0;
  bag.count = count; bag.gold = gold; bag.gems = gems; bag.rubies = rubies; bag.used = used;
  bag.insideArea = area;
  const target = clamp(Math.sqrt(1 + area * 1.15 / bag.baseArea), 1, 4.5);
  bag.growth += (target - bag.growth) * 0.01;
}
// v52: an open spot near (x,y) where a rock of radius R fits, or null
function freeSpot(x, y, R) {
  const fits = (px, py) => !solidPx(px, py) && !solidPx(px - R, py) && !solidPx(px + R, py) && !solidPx(px, py - R) && !solidPx(px, py + R) && px > -SW + R && px < W - R && py > R && py < H - R;
  for (let d = 4; d <= 80; d += 4) for (let k = 0; k < 16; k++) { const a = k / 16 * Math.PI * 2 - Math.PI / 2, px = x + Math.cos(a) * d, py = y + Math.sin(a) * d; if (fits(px, py)) return { x: px, y: py }; }
  return null;
}
function collideRockGrid(r) {
  const vin = Math.hypot(r.x - r.px, r.y - r.py) / DT, wasG = r.gT; r.gT = false;
  // v52: a rock wedged into a slot of rock gets pushed out of one cell into the next every step, forever (each push is a
  // costly search, and it never rests). After a quarter second of that it pops out into the nearest open space.
  if ((r.po || 0) > 60) { r.po = 0; const f = freeSpot(r.x, r.y, r.r); spawnDust(r.x, r.y, 0, -40, 3, 'rgb(150,140,130)');
    if (f) { r.x = r.px = f.x; r.y = r.py = f.y; } else if (!valuable(r)) { r.y = r.py = H + 100; return; } } // (below the world: removed at the end of the step) // nowhere at all: plain stone crumbles away
  let po = false;
  // keep it in the world first, so a rock squeezed past an edge can't get stuck inside the edge and ride up it
  if (r.x < -SW + r.r) { r.x = -SW + r.r; r.touch = true; }
  if (r.x > W - r.r) { r.x = W - r.r; r.touch = true; }
  if (r.y < r.r) { r.y = r.r; if (r.py < r.y) r.py = r.y; r.touch = true; }
  const x0 = Math.floor((r.x - r.r) / CS), x1 = Math.floor((r.x + r.r) / CS);
  const y0 = Math.floor((r.y - r.r) / CS), y1 = Math.floor((r.y + r.r) / CS);
  for (let gy = y0; gy <= y1; gy++) for (let gx = x0; gx <= x1; gx++) {
    if (!solidCell(gx, gy)) continue;
    const qx = Math.max(gx * CS, Math.min(r.x, gx * CS + CS)), qy = Math.max(gy * CS, Math.min(r.y, gy * CS + CS));
    const dx = r.x - qx, dy = r.y - qy, d2 = dx * dx + dy * dy;
    if (d2 >= r.r * r.r) continue;
    if (d2 > 1e-6) { const d = Math.sqrt(d2), p = (r.r - d) / d; r.x += dx * p; r.y += dy * p; if (dy / d < -0.5) r.floor = true; }
    else { // centre inside a cell: leave by the nearest side of that cell, not always the top
      // v52: first try the cheap way: out through the nearest side of this cell that opens onto an empty cell (only an
      // open side, or it walks rocks down through the floor). Only when no side is open, the full search.
      let o = null, best = 1e9; po = true;
      const lx = r.x - gx * CS, rx = gx * CS + CS - r.x, ty = r.y - gy * CS, by = gy * CS + CS - r.y;
      if (!solidCell(gx - 1, gy) && lx < best) { best = lx; o = { nx: -1, ny: 0, depth: lx }; }
      if (!solidCell(gx + 1, gy) && rx < best) { best = rx; o = { nx: 1, ny: 0, depth: rx }; }
      if (!solidCell(gx, gy - 1) && ty < best) { best = ty; o = { nx: 0, ny: -1, depth: ty }; }
      if (!solidCell(gx, gy + 1) && by < best) { best = by; o = { nx: 0, ny: 1, depth: by }; }
      if (!o) o = pushOut(r.x, r.y); // the shortest way back out into open space
      r.x += o.nx * (o.depth + r.r * 0.5); r.y += o.ny * (o.depth + r.r * 0.5); if (o.ny < -0.5) r.floor = true;
    }
    r.touch = true; r.gT = true;
  }
  r.po = po ? (r.po || 0) + 1 : Math.max(0, (r.po || 0) - 0.1);
  if (r.gT && !wasG && vin > 160 && !r.inside) sfx('rockLand', clamp((vin - 160) / 700, 0, 1) * (r.r / CS), 0.03);
  if (r.x < -SW + r.r) { r.x = -SW + r.r; r.touch = true; }
  if (r.x > W - r.r) { r.x = W - r.r; r.touch = true; }
  // nothing should ever move faster than this; it stops one bad push from launching a rock
  const vx = r.x - r.px, vy = r.y - r.py, v = Math.hypot(vx, vy), cap = 2200 * DT;
  if (v > cap) { r.px = r.x - vx * cap / v; r.py = r.y - vy * cap / v; }
}

function step() {
  rankMemo.clear();
  if (!dyn.mode) stepPick();
  stepItems();
  stepBag();
  siftStep();
  stepRocks();
  shovelRocks();
  vacuumStep();
}

// ---------- dynamite ----------
// Buy up to three sticks in the shop. Chisel a narrow hole, push a stick into it (it seats itself once it's deep
// enough), then strike a match by rubbing it fast along the rock and touch the flame to the fuse.
// While you're placing a stick or holding the match, your finger moves that instead of your tool.
function itemPos() { return dyn.mode === 'stick' ? { x: dyn.stick.x, y: dyn.stick.y } : dyn.mode === 'match' ? { x: dyn.match.x, y: dyn.match.y } : null; }
// a straight piece (from x,y pointing along a, length L) is clear of rock along its middle line
function segClear(x, y, a, L) { for (let k = 0; k <= 6; k++) { const t = L * k / 6; if (solidPx(x + Math.cos(a) * t, y + Math.sin(a) * t)) return false; } return true; }
// how much of a stick lies in a narrow hole: rock close by on both sides of it
function stickSeat(x, y, a) {
  const nx = -Math.sin(a), ny = Math.cos(a); let n = 0, tip = 0;
  for (let k = 1; k <= 8; k++) {
    const t = STICK_L * k / 8, px = x + Math.cos(a) * t, py = y + Math.sin(a) * t;
    let l = false, r = false; for (let d = 3; d <= 20; d += 3) { if (solidPx(px + nx * d, py + ny * d)) l = true; if (solidPx(px - nx * d, py - ny * d)) r = true; }
    if (l && r) { n++; if (k >= 6) tip++; }
  }
  return n >= 4 && tip >= 2;
}
function startItem(mode) {
  if (mode === 'stick') {
    const g = wpt(0, 0); let sx = g.x;
    for (let d = 0; d < 400 && !segClear(sx, g.y, 0, STICK_L); d += 8) sx = g.x - d; // start in open air
    dyn.stick = { x: sx, y: g.y, a: 0, planted: false, fuse: -1 };
    popups.push({ x: g.x, y: g.y - 24, text: 'Push it into the rock', t: 0 });
  } else {
    const s = dyn.stick && dyn.stick.planted ? dyn.stick : null;
    // v42: start it somewhere the whole match is in open air (it used to start half inside the rock and couldn't move)
    let p = null;
    if (!s) { const g = wpt(0, 0); for (let d = 0; d < 200 && !p; d += 6) for (const [ox, oy] of [[0, 0], [-d, 0], [0, d], [d, 0], [0, -d]]) { const x = g.x + ox, y = g.y + oy; if (segClear(x, y, -1.0, MATCH_L) && !solidPx(x, y + 4)) { p = { x, y }; break; } } } // v63: a loose match (for gas): start by your tool
    else for (let d = FUSE_L + 30; d < 260 && !p; d += 6) for (const up of [0, -12, 12, -24, 24]) { const x = s.x - Math.cos(s.a) * d, y = s.y - Math.sin(s.a) * d + up; if (segClear(x, y, -1.0, MATCH_L) && !solidPx(x, y + 4)) { p = { x, y }; break; } }
    if (!p) { const g = wpt(0, 0); p = { x: g.x, y: g.y }; }
    dyn.match = { x: p.x, y: p.y, a: -1.0, lit: 0, rub: 0, vx: 0, vy: 0 }; // held head-up, like in a hand
    popups.push({ x: p.x, y: p.y - 24, text: 'Rub the match on rock to light it', t: 0 });
  }
  dyn.mode = mode; regrabItem(); updateHud();
}
// the finger now drives the new item from where it is, trackpad style
function regrabItem() {
  if (pickPtr === null) return;
  const s = screenPts.get(pickPtr), g = itemPos() || wpt(0, 0); if (!s) return;
  padFrom = { x: s.x, y: s.y }; padAim = { x: clamp(g.x - camX, 4, W - 4), y: clamp(g.y, 4, H - 4) };
  fingerFrom = fingerTo = fingerCur = padTarget(s);
}
function endItem() {
  if (dyn.mode === 'stick' && dyn.stick && !dyn.stick.planted) dyn.stick = null; // an unplaced stick goes back in your pocket
  if (dyn.mode === 'match') dyn.match = null;
  dyn.mode = null; regrabItem(); updateHud();
}
// move a held item toward the finger without passing through rock; it slides along walls
function moveItem(o, L, follow) {
  const t = fingerCur; if (!t || !pick.held) return 0;
  const k = 1 - Math.exp(-28 * DT), dx = (t.x - o.x) * k, dy = (t.y - o.y) * k;
  const free = !segClear(o.x, o.y, o.a, L); // already overlapping rock somehow: let it move out rather than freeze
  const tryMove = (mx, my) => { if (free || segClear(o.x + mx, o.y + my, o.a, L)) { o.x += mx; o.y += my; return true; } return false; };
  const ux = Math.cos(o.a), uy = Math.sin(o.a), along = dx * ux + dy * uy;
  if (!tryMove(dx, dy) && !tryMove(ux * along, uy * along)) { if (!tryMove(dx, 0)) tryMove(0, dy); }
  // it turns to point the way it's being moved, unless that would put it into the rock
  const sp = Math.hypot(dx, dy) / DT;
  if (follow && sp > 60) {
    const want = Math.atan2(dy, dx); let da = wrapA(want - o.a); da *= 1 - Math.exp(-6 * DT);
    if (segClear(o.x, o.y, o.a + da, L)) o.a += da;
  }
  return sp;
}
function stepItems() {
  const s = dyn.stick, m = dyn.match;
  if (dyn.mode === 'stick' && s && !s.planted) {
    moveItem(s, STICK_L, true);
    // pressing the tip into any rock wedges it in: it bores its own snug hole
    const ux = Math.cos(s.a), uy = Math.sin(s.a), tx = s.x + ux * STICK_L, ty = s.y + uy * STICK_L;
    const pushing = pick.held && fingerCur && solidPx(tx + ux * 8, ty + uy * 8) && (fingerCur.x - tx) * ux + (fingerCur.y - ty) * uy > 2;
    s.press = pushing ? (s.press || 0) + DT : Math.max(0, (s.press || 0) - DT * 2);
    if (pushing && Math.random() < 0.15) spawnDust(tx, ty, -ux * 60, -uy * 60, 1, 'rgb(170,155,140)');
    if (s.press > 0.2 && !stickSeat(s.x, s.y, s.a)) {
      let go = 0;
      for (let t = 0; t <= STICK_L * 0.6; t += 2) { const qx = tx + ux * t, qy = ty + uy * t, gx = Math.floor(qx / CS), gy = Math.floor(qy / CS); if (gx < 0 || gy < 0 || gx >= cols || gy >= rows || grid[gy * cols + gx] === 9) break; go = t; }
      for (let t = 0; t <= go + 3; t += 2) { const gx = Math.floor((tx + ux * t) / CS), gy = Math.floor((ty + uy * t) / CS); const i = gy * cols + gx; if (grid[i] && grid[i] !== 9) { grid[i] = 0; broken++; markDirty(gx, gy); } }
      s.x += ux * go; s.y += uy * go;
      spawnDust(tx, ty, -ux * 120, -uy * 120, 8, 'rgb(170,155,140)'); shake = Math.min(6, shake + 2);
    }
    if (stickSeat(s.x, s.y, s.a) || s.press > 0.2) {
      // the fuse trails back out of the hole so the match can reach it
      s.fuseL = FUSE_L;
      for (let t = 0; t < 90; t += 2) {
        const px = s.x - Math.cos(s.a) * t, py = s.y - Math.sin(s.a) * t, nx = -Math.sin(s.a), ny = Math.cos(s.a);
        let l = false, r = false; for (let d = 3; d <= 20; d += 3) { if (solidPx(px + nx * d, py + ny * d)) l = true; if (solidPx(px - nx * d, py - ny * d)) r = true; }
        if (!(l && r)) { s.fuseL = Math.max(FUSE_L, t + 10); break; }
      }
      s.planted = true; save.dynamite = Math.max(0, (save.dynamite || 0) - 1); persist();
      spawnDust(s.x + Math.cos(s.a) * STICK_L, s.y + Math.sin(s.a) * STICK_L, 0, 0, 6, 'rgb(170,155,140)');
      buzz(20); sfx('plant', 1, 0.2);
      startItem('match');
    }
  }
  if (dyn.mode === 'match' && m) {
    const ox = m.x, oy = m.y;
    const sp = moveItem(m, MATCH_L, false);
    const hx = m.x + Math.cos(m.a) * MATCH_L, hy = m.y + Math.sin(m.a) * MATCH_L;
    // striking: rub the head fast along rock
    if (!m.lit) {
      let near = false; for (let k = 0; k < 8 && !near; k++) near = solidPx(hx + Math.cos(k * Math.PI / 4) * 10, hy + Math.sin(k * Math.PI / 4) * 10);
      // v42: the rub counts the finger's scrubbing, not how far the match itself got (on a jagged wall it barely moves)
      const f = fingerCur, fd = f && m.lf ? Math.min(30, Math.hypot(f.x - m.lf.x, f.y - m.lf.y)) : 0; m.lf = f ? { x: f.x, y: f.y } : null;
      m.age = (m.age || 0) + DT;
      if (near && m.age > 0.5 && (sp > 140 || fd / DT > 260)) {
        m.rub += Math.max(Math.hypot(m.x - ox, m.y - oy), fd * 0.6); sfx('scratch', 1, 0.06);
        if (Math.random() < 0.3) spawnSparks(hx, hy, 0, -100, 1, true);
        if (m.rub > 50) { m.lit = 14; sfx('ignite', 1, 0.3); spawnSparks(hx, hy, 0, -150, 10, true); buzz(15); popups.push({ x: hx, y: hy - 20, text: s && s.planted ? 'Touch it to the fuse' : 'Bring it to the gas', t: 0 }); }
      } else m.rub = Math.max(0, m.rub - DT * 15);
    } else {
      m.lit -= DT;
      if (wetAt(hx, hy) > 0.4) m.lit = 0; // v51: dipped in water
      if (m.lit <= 0) { m.lit = 0; m.rub = 0; spawnSmoke(hx, hy, 2); sfx('matchOut', 1, 0.3); }
      // the flame reaches the fuse
      if (s && s.planted && s.fuse < 0) {
        const fx = s.x - Math.cos(s.a) * s.fuseL, fy = s.y - Math.sin(s.a) * s.fuseL;
        if (Math.hypot(hx - fx, hy - fy) < 14) {
          s.fuse = 0; sfx('ignite', 1, 0.1); buzz(25);
          popups.push({ x: fx, y: fy - 20, text: 'RUN!', t: 0, big: true });
          dyn.match = null; dyn.mode = null; regrabItem(); updateHud();
        }
      }
    }
  }
  // a lit fuse burns down and the stick goes off
  if (s && s.fuse >= 0) {
    s.fuse += DT / FUSE_TIME;
    const k = Math.min(1, s.fuse), FL = s.fuseL || FUSE_L, fx = s.x - Math.cos(s.a) * FL * (1 - k), fy = s.y - Math.sin(s.a) * FL * (1 - k);
    if (Math.random() < 0.6) spawnSparks(fx, fy, 0, -60, 1, Math.random() < 0.5);
    sfx('fuse', 1, 0.09);
    if (wetAt(fx, fy) > 0.35) { // v51: water reached the burning fuse: it fizzles out, and you strike another match once it's dry
      s.fuse = -1; spawnSmoke(fx, fy, 3); sfx('sizzle', 1, 0.2); buzz(30);
      popups.push({ x: fx, y: fy - 22, text: 'Fuse soaked!', t: 0, big: true });
      setTimeout(() => { if (dyn.stick === s && !dyn.mode && s.fuse < 0) startItem('match'); }, 800);
      return;
    }
    if (s.fuse >= 1) { dyn.stick = null; explode(s.x + Math.cos(s.a) * STICK_L * 0.5, s.y + Math.sin(s.a) * STICK_L * 0.5, s.a); updateHud(); }
  }
}
// the blast breaks everything but bedrock, throws whatever is loose, and stresses any cracks nearby
function explode(x, y, a) {
  const R = lvOf('belt').R + 6 * rankSum('belt'), cx = Math.floor(x / CS), cy = Math.floor(y / CS), cr = Math.ceil(R / CS) + 1;
  for (let gy = cy - cr; gy <= cy + cr; gy++) for (let gx = cx - cr; gx <= cx + cr; gx++) {
    if (gx < 0 || gy < 0 || gx >= cols || gy >= rows) continue;
    const d = Math.hypot(gx * CS + CS / 2 - x, gy * CS + CS / 2 - y);
    if (d < R * (0.72 + 0.4 * vnoise(gx * 0.45 + x, gy * 0.45))) breakLoose(gy * cols + gx, d < R * 0.5 ? 0.18 : 0.32);
  }
  for (const r of rocks) {
    if (r.inside) continue;
    const dx = r.x - x, dy = r.y - y, d = Math.hypot(dx, dy); if (d > R * 2.2 || d < 1) continue;
    const kick = (1 - d / (R * 2.2)) * 1400 * DT; r.held = false; r.px = r.x - dx / d * kick; r.py = r.y - dy / d * kick - 300 * DT * (1 - d / (R * 2.2));
  }
  let hurt = 0;
  { const g = wpt(0, 0), dx = g.x - x, dy = g.y - y, d = Math.hypot(dx, dy); if (d < R * 1.8 && d > 1) {
      const held = pickPtr !== null, kick = (1 - d / (R * 1.8)) * (held ? 1500 : 700);
      if (held) { pickPtr = null; pick.held = false; fingerFrom = fingerTo = fingerCur = null; hurt = Math.max(hurt, 1 - d / (R * 1.8)); } // it's blown out of your hand
      pick.stuck = null; pick.vx += dx / d * kick; pick.vy += dy / d * kick - 260; pick.w += (Math.random() - 0.5) * 40; } }
  if (bag.cen) { const dx = bag.cen.x - x, dy = bag.cen.y - y, d = Math.hypot(dx, dy); if (d < R * 2 && d > 1) {
      const k = (1 - d / (R * 2)), held = bag.carry !== null, kick = k * (held ? 1100 : 650) * DT;
      if (held) { bag.carry = null; bag.carryAt = null; bag.carryIdx = null; hurt = Math.max(hurt, k); }
      bag.moved = true;
      for (const q of bag.pts) { q.px = q.x - dx / d * kick; q.py = q.y - dy / d * kick + 320 * DT * k; }
      for (const r of rocks) if (r.inside) { r.px = r.x - dx / d * kick; r.py = r.y - dy / d * kick + 320 * DT * k; } } }
  if (hurt > 0) { hurtT = Math.max(hurtT, 0.6 + hurt * 0.6); buzz(400); sfx('hurt', 1, 0.3); }
  for (const f of fractures) if (f.boom < 0) for (const [i] of f.cells) { if (Math.hypot((i % cols) * CS - x, ((i / cols) | 0) * CS - y) < R * 1.6) { addStack(f, x, y, 2); break; } }
  for (const f of fossils) if (!f.done) for (const i of f.cells) { // the shock cracks bone well beyond the hole it blows
    if (grid[i] !== 8) continue; const d = Math.hypot((i % cols) * CS + CS / 2 - x, ((i / cols) | 0) * CS + CS / 2 - y); if (d > R * 1.8) continue;
    damageCell(i % cols, (i / cols) | 0, 0.55 * (1 - d / (R * 1.8)) * MAT[8].hp, 0, 0);
  }
  gasNearBlast(x, y, R); // v51: sets off any gas pocket it reaches
  if (wetN) for (let gy = cy - cr; gy <= cy + cr; gy++) for (let gx = cx - cr; gx <= cx + cr; gx++) { const i = gy * cols + gx; if (gx >= 0 && gy >= 0 && gx < cols && gy < rows && water[i] > 0.05 && Math.hypot(gx * CS + CS / 2 - x, gy * CS + CS / 2 - y) < R) { waterTake(i, 0.8); if (Math.random() < 0.3) spawnDust(gx * CS + CS / 2, gy * CS + CS / 2, 0, -300, 2, 'rgb(150,206,250)'); } }
  chargedBurst(x, y, 0, -400); chargedBurst(x, y, 0, 400);
  for (let k = 0; k < 14; k++) spawnSmoke(x + (Math.random() - 0.5) * R, y + (Math.random() - 0.5) * R, 2);
  flashes.push({ x, y, t: 0, R: R * 2.4 });
  dyn.blasts.push({ x, y, t: 0 });
  shake = 22; buzz(200); sfx('dynamite', 1, 0.2);
}
function drawStick(s) {
  ctx.save(); ctx.translate(s.x, s.y); ctx.rotate(s.a);
  // the fuse comes out of the back end; burnt fuse is gone
  const burnt = s.fuse >= 0 ? Math.min(1, s.fuse) : 0, FL = s.fuseL || FUSE_L, end = -FL * (1 - burnt);
  ctx.strokeStyle = '#d9cdb5'; ctx.lineWidth = 1.4; ctx.beginPath(); ctx.moveTo(0, 0);
  ctx.quadraticCurveTo(end * 0.5, -2.5 * (1 - burnt), end, -1.5 * (1 - burnt)); ctx.stroke();
  if (s.planted && s.fuse < 0) { ctx.fillStyle = `rgba(255,211,110,${0.5 + 0.4 * Math.sin(tNow * 6)})`; ctx.fillRect(end - 2, -3.5, 3, 3); } // the fuse's end, where the flame goes
  if (s.fuse >= 0) { const g = ctx.createRadialGradient(end, 0, 0, end, 0, 7); g.addColorStop(0, 'rgba(255,240,180,1)'); g.addColorStop(1, 'rgba(255,140,40,0)'); ctx.fillStyle = g; ctx.beginPath(); ctx.arc(end, 0, 7, 0, Math.PI * 2); ctx.fill(); }
  ctx.restore(); drawSprite(ctx, sprGet('stick', sprStick), s.x, s.y, s.a); ctx.save(); ctx.translate(s.x, s.y); ctx.rotate(s.a); // v43: pixel stick
  if (!s.planted) { ctx.globalAlpha = 0.5 + 0.3 * Math.sin(tNow * 6); ctx.strokeStyle = '#ffd36e'; ctx.lineWidth = 1; ctx.strokeRect(-0.5, -4, STICK_L + 1, 8); }
  ctx.restore();
}
function drawMatch(m) {
  const hx = m.x + Math.cos(m.a) * MATCH_L, hy = m.y + Math.sin(m.a) * MATCH_L;
  ctx.strokeStyle = '#d6b27a'; ctx.lineWidth = 2.4; ctx.lineCap = 'round';
  ctx.beginPath(); ctx.moveTo(m.x, m.y); ctx.lineTo(hx, hy); ctx.stroke();
  ctx.fillStyle = m.lit ? '#2b1a12' : '#c9402e'; ctx.beginPath(); ctx.arc(hx, hy, 2.8, 0, Math.PI * 2); ctx.fill();
  if (m.lit) {
    const fl = 1 + 0.25 * Math.sin(tNow * 31) + 0.15 * Math.sin(tNow * 17), fade = Math.min(1, m.lit / 2);
    ctx.save(); ctx.globalCompositeOperation = 'lighter';
    const g = ctx.createRadialGradient(hx, hy - 3, 0, hx, hy - 3, 22 * fl); g.addColorStop(0, `rgba(255,190,90,${0.45 * fade})`); g.addColorStop(1, 'rgba(255,120,30,0)');
    ctx.fillStyle = g; ctx.beginPath(); ctx.arc(hx, hy - 3, 22 * fl, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = `rgba(255,170,60,${0.9 * fade})`; ctx.beginPath(); ctx.ellipse(hx, hy - 4 * fl, 3 * fade + 1, 6 * fl * fade + 1, 0, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = `rgba(255,245,200,${fade})`; ctx.beginPath(); ctx.ellipse(hx, hy - 2.5 * fl, 1.5, 3 * fl * fade + 0.5, 0, 0, Math.PI * 2); ctx.fill();
    ctx.restore();
  } else if (m.rub > 0) { ctx.fillStyle = `rgba(255,200,120,${Math.min(0.8, m.rub / 35)})`; ctx.beginPath(); ctx.arc(hx, hy, 4, 0, Math.PI * 2); ctx.fill(); }
}
function drawItems() {
  if (dyn.stick) drawStick(dyn.stick);
  if (dyn.match) drawMatch(dyn.match);
  const p = itemPos();
  if (p) {
    if (pick.held && fingerCur) { ctx.beginPath(); ctx.arc(fingerCur.x, fingerCur.y, 7, 0, Math.PI * 2); ctx.strokeStyle = 'rgba(243,181,74,.45)'; ctx.lineWidth = 1.5; ctx.stroke(); }
    else { const pr = 11 + Math.sin(tNow * 4) * 2.5; ctx.beginPath(); ctx.arc(p.x, p.y, pr, 0, Math.PI * 2); ctx.strokeStyle = `rgba(243,181,74,${0.55 + Math.sin(tNow * 4) * 0.25})`; ctx.lineWidth = 2.2; ctx.stroke(); }
  }
  // a blast's scorch: a hot glow that fades
  for (let k = dyn.blasts.length - 1; k >= 0; k--) {
    const b = dyn.blasts[k]; b.t += 1 / 60; if (b.t > 1.2) { dyn.blasts.splice(k, 1); continue; }
    const a = 1 - b.t / 1.2; ctx.save(); ctx.globalCompositeOperation = 'lighter';
    const g = ctx.createRadialGradient(b.x, b.y, 0, b.x, b.y, 110); g.addColorStop(0, `rgba(255,200,120,${0.8 * a})`); g.addColorStop(0.4, `rgba(255,110,40,${0.35 * a})`); g.addColorStop(1, 'rgba(255,80,20,0)');
    ctx.fillStyle = g; ctx.beginPath(); ctx.arc(b.x, b.y, 110, 0, Math.PI * 2); ctx.fill(); ctx.restore();
  }
}

