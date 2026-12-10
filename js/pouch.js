"use strict";
// Part of Pickaxe Pit. All js/ files share one global scope, loaded in the order index.html lists them. See CLAUDE.md.
// ---------- pouch ----------
// A soft drawstring pouch: a closed loop of mesh points with a tiny opening at the top, tied with rope.
// Neighbour springs, light bending stiffness and inflation hold it round; rocks inside push the mesh out,
// and its rest lengths grow with what's inside, so the whole mesh stretches as it fills.
// The drawstring is a soft spring across the opening, so a rock forced through pushes the opening wide.
const bag = { pts: [], N: 30, rest: [], rest2: [], baseArea: 1, growth: 1, count: 0, gold: 0, bbox: null, sgn: 1,
  bx: 60, floorY: 300, R: 18, gap: 8, tilt: 0.3, alpha: 1, tails: [], mouth: { x: 0, y: 0 }, cen: { x: 0, y: 0 }, insideArea: 0 };
function makeBag(floorY) {
  const N = bag.N;
  bag.floorY = floorY; bag.bx = Math.max(48, W * 0.075);
  bag.R = clamp(H * 0.06, 16, 26); bag.gap = bag.R * 0.45;
  const R = bag.R, cx = bag.bx, cy = floorY - R - 1;
  const half = Math.asin(bag.gap / 2 / R);
  bag.pts = [];
  for (let i = 0; i < N; i++) {
    const t = i / (N - 1), a = -Math.PI / 2 + bag.tilt - half - t * (Math.PI * 2 - 2 * half);
    // a little neck: the points beside the opening sit slightly higher
    const neck = Math.max(0, 1 - Math.min(t, 1 - t) * 10) * R * 0.25;
    const x = cx + Math.cos(a) * R + Math.sin(bag.tilt) * neck, y = cy + Math.sin(a) * R - Math.cos(bag.tilt) * neck;
    bag.pts.push({ x, y, px: x, py: y });
  }
  bag.rest = []; bag.rest2 = [];
  for (let i = 0; i < N - 1; i++) bag.rest.push(Math.hypot(bag.pts[i + 1].x - bag.pts[i].x, bag.pts[i + 1].y - bag.pts[i].y));
  for (let i = 0; i < N - 2; i++) bag.rest2.push(Math.hypot(bag.pts[i + 2].x - bag.pts[i].x, bag.pts[i + 2].y - bag.pts[i].y));
  bag.baseArea = Math.max(200, Math.abs(polyArea(bag.pts)));
  // remember the pouch's own shape, so it can't get twisted inside out
  { let mx = 0, my = 0; for (const p of bag.pts) { mx += p.x; my += p.y; } mx /= N; my /= N; bag.shape0 = bag.pts.map(p => ({ x: p.x - mx, y: p.y - my })); }
  bag.growth = 1; bag.count = 0; bag.gold = 0; bag.alpha = 1; bag.insideArea = 0; bag.carry = null; bag.carryAt = null; bag.moved = false; bag.restAngle = -Math.PI / 2 + bag.tilt; bag.calmT = 0; bag.open = 0.35; bag.shake = 0; bag.used = 0; bag.pocket = bag.pocket || { em: 0, ru: 0 }; bag.pocketPop = 0;
  // two loose drawstring ends hanging from the knot
  bag.tails = [0, 1].map(s => { const p0 = bag.pts[s ? N - 1 : 0]; return Array.from({ length: 5 }, (_, k) => ({ x: p0.x + (s ? 2 : -2), y: p0.y + k * 3.5, px: p0.x + (s ? 2 : -2), py: p0.y + k * 3.5 })); });
  updateBagInfo();
}
function moveBag(dx, dy) {
  if (bag.carry !== null) { bag.carry = null; bag.carryAt = null; bag.carryIdx = null; }
  for (const q of bag.pts) { q.x += dx; q.y += dy; q.px = q.x; q.py = q.y; }
  for (const t of bag.tails) for (const q of t) { q.x += dx; q.y += dy; q.px = q.x; q.py = q.y; }
  for (const r of rocks) if (r.inside) { r.x += dx; r.y += dy; r.px = r.x; r.py = r.y; }
  bag.moved = true; updateBagInfo();
}
// would moving the pouch (and what's in it) sideways by dx put any of it inside rock?
function bagCanShift(dx) {
  for (const q of bag.pts) if (solidPx(q.x + dx, q.y)) return false;
  for (const r of rocks) if (r.inside && solidPx(r.x + dx, r.y)) return false;
  return true;
}
function polyArea(P) {
  let s = 0;
  for (let i = 0, n = P.length; i < n; i++) { const a = P[i], b = P[(i + 1) % n]; s += a.x * b.y - b.x * a.y; }
  return s / 2;
}
function inPoly(P, x, y) {
  let c = false;
  for (let i = 0, j = P.length - 1; i < P.length; j = i++) {
    const a = P[i], b = P[j];
    if ((a.y > y) !== (b.y > y) && x < (b.x - a.x) * (y - a.y) / (b.y - a.y) + a.x) c = !c;
  }
  return c;
}
function updateBagInfo() {
  const P = bag.pts, N = bag.N;
  let x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9, sx = 0, sy = 0;
  for (const p of P) { if (p.x < x0) x0 = p.x; if (p.x > x1) x1 = p.x; if (p.y < y0) y0 = p.y; if (p.y > y1) y1 = p.y; sx += p.x; sy += p.y; }
  bag.bbox = { x0: x0 - 12, y0: y0 - 12, x1: x1 + 12, y1: y1 + 12 };
  bag.cen = { x: sx / N, y: sy / N };
  bag.mouth = { x: (P[0].x + P[N - 1].x) / 2, y: (P[0].y + P[N - 1].y) / 2 };
  bag.sgn = polyArea(P) > 0 ? 1 : -1;
  // the opening counts as facing down once it is level with the middle of the pouch or lower
  const ox = bag.mouth.x - bag.cen.x, oy = bag.mouth.y - bag.cen.y, ol = Math.hypot(ox, oy) || 1;
  // no leaking while it's flying; it pours once it has slowed down, or while you drag it with the opening low
  let mv = 0; for (const p of P) mv += Math.abs(p.x - p.px) + Math.abs(p.y - p.py);
  const slow = mv / N < 0.35;
  bag.spill = oy / ol > -0.2 && (bag.carry != null || slow);
}
function stepBag() {
  const P = bag.pts, N = bag.N, g = bag.growth;
  // the pouch as a whole keeps its momentum (so it can be thrown), but wobbling, rolling and rattling inside it die out fast
  let vmx = 0, vmy = 0; for (const p of P) { vmx += p.x - p.px; vmy += p.y - p.py; } vmx /= N; vmy /= N;
  bag.vmx = vmx; bag.vmy = vmy;
  for (const p of P) {
    const vx = (vmx + (p.x - p.px - vmx) * 0.975) * 0.998, vy = (vmy + (p.y - p.py - vmy) * 0.975) * 0.998;
    p.px = p.x; p.py = p.y; p.x += vx; p.y += vy + G * 0.5 * DT * DT;
  }
  // the drawstring: carried still it pulls tight and the rocks jam in the opening; shake the pouch and it loosens so they pour.
  // Left lying about it sits half open, so small rocks can roll out if the opening ends up low.
  const want = bag.carry === null ? 0.5 : Math.max(Math.min(1, bag.shake), bag.carryIdx != null && bag.stillT > 0.35 ? 0.62 : 0);
  bag.open += (want - bag.open) * 0.03;
  const gapRest = bag.gap * (0.8 + 0.2 * g) * (0.5 + 1.4 * bag.open);
  for (let it = 0; it < 6; it++) {
    for (let i = 0; i < N - 1; i++) {
      const a = P[i], b = P[i + 1], dx = b.x - a.x, dy = b.y - a.y, d = Math.hypot(dx, dy) || 1, diff = (d - bag.rest[i] * g) / d * 0.5;
      a.x += dx * diff; a.y += dy * diff; b.x -= dx * diff; b.y -= dy * diff;
    }
    for (let i = 0; i < N - 2; i++) {
      const a = P[i], b = P[i + 2], dx = b.x - a.x, dy = b.y - a.y, d = Math.hypot(dx, dy) || 1;
      if (d > bag.rest2[i] * g) continue;
      const diff = (d - bag.rest2[i] * g) / d * (0.08 / (1 + bag.count * 0.25));
      a.x += dx * diff; a.y += dy * diff; b.x -= dx * diff; b.y -= dy * diff;
    }
    // drawstring across the opening: soft, so rocks can force it open
    { const a = P[0], b = P[N - 1], dx = b.x - a.x, dy = b.y - a.y, d = Math.hypot(dx, dy) || 1, diff = (d - gapRest) / d * 0.12;
      a.x += dx * diff; a.y += dy * diff; b.x -= dx * diff; b.y -= dy * diff; }
  }
  updateBagInfo();
  // carried by the neck: the opening follows the finger and the rest hangs below
  if (bag.carry !== null && bag.carryAt) {
    const a = bag.carryAt;
    if (bag.carryIdx == null) {
      // move the neck toward the finger without forcing which way round it faces (forcing it made the pouch spin)
      const mx = (P[0].x + P[N - 1].x) / 2, my = (P[0].y + P[N - 1].y) / 2;
      const dx = (a.x - mx) * 0.25, dy = (a.y - my) * 0.25;
      for (const k of [0, N - 1]) { P[k].x += dx; P[k].y += dy; }
      for (const k of [1, N - 2]) { P[k].x += dx * 0.5; P[k].y += dy * 0.5; }
    } else {
      // held by the body: that spot follows the finger and the rest hangs from it, opening and all
      const k = bag.carryIdx, dx = (a.x - P[k].x) * 0.25, dy = (a.y - P[k].y) * 0.25;
      P[k].x += dx; P[k].y += dy;
      for (const [j, f] of [[k - 1, 0.6], [k + 1, 0.6], [k - 2, 0.3], [k + 2, 0.3]]) { P[j].x += dx * f; P[j].y += dy * f; }
    }
  }
  // damp spinning and rolling so the pouch doesn't turn over by itself (lighter while carried, so it can still swing)
  {
    let num = 0, den = 0; const ox = bag.cen.x, oy = bag.cen.y;
    for (const p of P) { const rx = p.x - ox, ry = p.y - oy; num += rx * (p.y - p.py) - ry * (p.x - p.px); den += rx * rx + ry * ry; }
    const om = den ? num / den : 0, flying = Math.hypot(bag.vmx || 0, bag.vmy || 0) > 300 * DT;
    // a resting pouch resists rolling strongly, and a very slow roll just stops (like friction on the ground)
    const k = om * (bag.carry !== null ? 0.03 : flying ? 0.04 : Math.abs(om) < 0.6 * DT ? 1 : 0.2);
    for (const p of P) { const rx = p.x - ox, ry = p.y - oy; p.px -= ry * k; p.py += rx * k; }
  }
  // soft shape memory: each point is gently drawn toward where it sits on the pouch's own (best-fit rotated, resized) shape.
  // It never chooses which way the pouch faces, it only stops the mesh twisting or folding into itself
  { let cx = 0, cy = 0; for (const p of P) { cx += p.x; cy += p.y; } cx /= N; cy /= N;
    let sc = 0, ss = 0; const Q = bag.shape0;
    for (let i = 0; i < N; i++) { const x = P[i].x - cx, y = P[i].y - cy; sc += Q[i].x * x + Q[i].y * y; ss += Q[i].x * y - Q[i].y * x; }
    const th = Math.atan2(ss, sc), c = Math.cos(th), sn = Math.sin(th);
    const scale = Math.sqrt(Math.max(Math.abs(polyArea(P)), bag.baseArea * g * g) / bag.baseArea);
    const kS = (bag.carry !== null ? 0.02 : 0.035) / (1 + bag.count * 0.3 * (pouchLv().stiff || 1)); // a full pouch is mostly held by its load, so it slumps (v46: stiff canvas less)
    for (let i = 0; i < N; i++) { const q = Q[i], gx = cx + (q.x * c - q.y * sn) * scale, gy = cy + (q.x * sn + q.y * c) * scale; P[i].x += (gx - P[i].x) * kS; P[i].y += (gy - P[i].y) * kS; }
  }
  // inflation toward the area the contents need
  const S = polyArea(P), A = Math.abs(S), sgn = S > 0 ? 1 : -1;
  // empty it keeps its little round shape; with rocks in it only needs room for them, so the slack mesh sags over them
  const target = bag.count ? Math.max(bag.baseArea, bag.insideArea * 1.12) : bag.baseArea * g * g, pr = (target - A) / target;
  if (pr > 0) {
    for (let i = 0; i < N; i++) {
      const a = P[i], b = P[(i + 1) % N], dx = b.x - a.x, dy = b.y - a.y, k = pr * 0.05;
      a.x += dy * sgn * k; a.y += -dx * sgn * k; b.x += dy * sgn * k; b.y += -dx * sgn * k;
    }
  }
  // the pouch stays where it sits: drift is pulled back gently
  const offL = bag.carry === null && bag.cen.x > 0 && bag.cen.x < W * 0.5 && bag.bbox ? 3 - (bag.bbox.x0 + 12) : 0;
  if (bag.carry === null && !bag.moved && !(offL > 0 && bag.cen.x < bag.bx + 1)) { const sx = (bag.bx - bag.cen.x) * 0.02; for (const p of P) { p.x += sx; p.px += sx; } }
  // v47: a big full sack slumping in the mine is eased back onto the screen instead of spilling off its left edge
  { const over = offL;
    if (over > 0) { const sx = Math.min(0.5, over * 0.1); if (!P.some(q => !solidPx(q.x, q.y - 3) && solidPx(q.x + sx + 2, q.y - 3))) { for (const p of P) { p.x += sx; p.px += sx; } for (const r of rocks) if (r.inside) { r.x += sx; r.px += sx; } } } }
  for (let i = 0; i < N; i++) collidePoint(P[i], 0, 0.4);
  // drawstring tails
  bag.tails.forEach((tail, s) => {
    const anchor = P[s ? N - 1 : 0];
    for (const p of tail) { const vx = (p.x - p.px) * 0.96, vy = (p.y - p.py) * 0.96; p.px = p.x; p.py = p.y; p.x += vx; p.y += vy + G * 0.6 * DT * DT; }
    for (let it = 0; it < 3; it++) {
      tail[0].x = anchor.x; tail[0].y = anchor.y;
      for (let k = 0; k < tail.length - 1; k++) {
        const a = tail[k], b = tail[k + 1], dx = b.x - a.x, dy = b.y - a.y, d = Math.hypot(dx, dy) || 1, diff = (d - 3.5) / d;
        if (k === 0) { b.x -= dx * diff; b.y -= dy * diff; } else { a.x += dx * diff * 0.5; a.y += dy * diff * 0.5; b.x -= dx * diff * 0.5; b.y -= dy * diff * 0.5; }
      }
    }
    for (const p of tail) collidePoint(p, 0, 0.5);
  });
  updateBagInfo();
}
function rockVsBag(r) {
  if (r.siftT > 0) { r.siftT -= DT; return; } // v46: just fell out through the mesh bottom; it's clear of the sack in a moment
  const R = r.r;
  const b = bag.bbox;
  if (r.x < b.x0 - 4 || r.x > b.x1 + 4 || r.y < b.y0 - 4 || r.y > b.y1 + 4) return;
  const P = bag.pts, N = bag.N, sgn = bag.sgn, th = 1.5;
  const wr = r.held ? 0.3 : 0.6;
  // The opening is just a gap in the mesh: nothing stops a rock that fits through it, either way.
  // Only a full pouch closes it to rocks coming in.
  const segs = !r.inside && bagFull() && !(r.gem && pouchLv().pocket) ? N : N - 1; // a full sack still takes gems: they go in the pocket
  // a rock you've brought to the opening gets eased in: it stretches the drawstring round itself and slips past the neck
  const coax = !r.inside && r.feed > 0 && Math.hypot(r.x - bag.mouth.x, r.y - bag.mouth.y) < R + bag.gap + 10;
  if (coax) {
    const a = P[0], c = P[N - 1], dx = c.x - a.x, dy = c.y - a.y, d = Math.hypot(dx, dy) || 1, want = R * 2 + 2;
    if (d < want) { const k = (want - d) / d * 0.25; a.x -= dx * k; a.y -= dy * k; c.x += dx * k; c.y += dy * k; }
  }
  for (let i = 0; i < segs; i++) {
    const a = P[i], c = P[(i + 1) % N], ex = c.x - a.x, ey = c.y - a.y, l2 = ex * ex + ey * ey || 1;
    let t = ((r.x - a.x) * ex + (r.y - a.y) * ey) / l2; t = t < 0 ? 0 : t > 1 ? 1 : t;
    const qx = a.x + ex * t, qy = a.y + ey * t, dx = r.x - qx, dy = r.y - qy, rr = R + th, d2 = dx * dx + dy * dy;
    if (d2 >= rr * rr) continue;
    if (coax && (i <= 2 || i >= N - 4)) continue;
    const l = Math.sqrt(l2), nx = ey * sgn / l, ny = -ex * sgn / l, d = Math.sqrt(d2);
    // the lip of the opening is a rope edge: a rock just slides off it on whichever side it is
    // (only right at the opening, so a rock thrown against the neck can't pop through it)
    const lip = (i === 0 || i === N - 2) && Math.hypot(r.x - bag.mouth.x, r.y - bag.mouth.y) < R + bag.gap * 0.5 + 3;
    let mx, my, amt;
    if (lip) {
      const want = r.inside ? -1 : 1;
      mx = d > 1e-4 ? dx / d : nx * want; my = d > 1e-4 ? dy / d : ny * want; amt = rr - d;
    } else {
      // the rest of the mesh is a wall with a side: rocks inside stay inside, rocks outside stay out
      const want = r.inside ? -1 : 1, side = dx * nx + dy * ny;
      if (side * want < 0) { mx = nx * want; my = ny * want; amt = d + rr; }
      else { mx = d ? dx / d : nx * want; my = d ? dy / d : ny * want; amt = rr - d; }
    }
    r.x += mx * amt * wr; r.y += my * amt * wr;
    // the mesh gives a little (more at the lip, so a rock pressing on the opening stretches it); a big shove made the pouch take off and spin
    const back = Math.min(amt * (1 - wr), lip ? 0.6 : 0.35);
    a.x -= mx * back * (1 - t); a.y -= my * back * (1 - t);
    c.x -= mx * back * t; c.y -= my * back * t;
    r.touch = true;
  }
  const inside = inPoly(P, r.x, r.y);
  if (inside && !r.inside) { r.inside = true; r.held = false; r.feed = 0; buzz(6); sfx('pouchIn', valuable(r) ? 1 : 0, 0.05); }
  else if (!inside && r.inside) {
    // went out through the opening: it's simply a loose rock now, moving as it was
    const h0 = P[0], h1 = P[N - 1];
    const sm = (h1.x - h0.x) * (r.y - h0.y) - (h1.y - h0.y) * (r.x - h0.x), sc = (h1.x - h0.x) * (bag.cen.y - h0.y) - (h1.y - h0.y) * (bag.cen.x - h0.x);
    const byMouth = Math.hypot(r.x - bag.mouth.x, r.y - bag.mouth.y) < bag.gap * 0.5 + R * 2 + 6;
    // v43: rocks only come out while you hold the pouch by the bottom (to pour); otherwise the opening keeps them in
    if (sm * sc <= 0 && byMouth && bag.carryIdx != null && bag.carry !== null && tNow - (bag.lastOut || 0) > 0.2) { r.inside = false; r.feed = 0; r.noFeed = 1.2; bag.lastOut = tNow; } // and one at a time
    else { // slipped through the mesh itself: put it back in without giving it speed (a speed kick here made rocks rattle and the pouch spin)
      const dx = (bag.cen.x - r.x) * 0.15, dy = (bag.cen.y - r.y) * 0.15;
      r.x += dx; r.y += dy; r.px += dx; r.py += dy;
    }
  }
}
// rocks brought to the opening get coaxed through it, slowly
function feedRock(r) {
  const M = bag.mouth, C = bag.cen;
  let ix = C.x - M.x, iy = C.y - M.y; const il = Math.hypot(ix, iy) || 1; ix /= il; iy /= il;
  const tx = M.x - ix * (r.r * 0.5), ty = M.y - iy * (r.r * 0.5);
  const dx = tx - r.x, dy = ty - r.y, d = Math.hypot(dx, dy);
  // a rock being fed is carried to the opening (its weight cancelled, so it doesn't just drop beside the pouch)
  if (d > r.r * 0.6 + 2) { const a = 1600 * DT * DT; r.px -= dx / d * a; r.py -= dy / d * a - G * DT * DT; r.px += (r.x - r.px) * 0.05; r.py += (r.y - r.py) * 0.05; }
  else { r.x += ix * 0.9; r.y += iy * 0.9; r.px += (r.x - r.px) * 0.2; r.py += (r.y - r.py) * 0.2; }
}

// ---------- v46: the gem pocket and the sifting mesh ----------
// The pocket is a leather patch stitched on the side of the sack (levels 3+). A gem that drops into the sack is tucked
// into it: it's just a count from then on, so it takes no room and can't pour out. It's banked when you sell.
function pocketAt() {
  const P = bag.pts, N = bag.N, a = P[Math.round(N * 0.19)], b = P[Math.round(N * 0.25)], c = bag.cen;
  const x = (a.x + b.x) / 2 * 0.62 + c.x * 0.38, y = (a.y + b.y) / 2 * 0.62 + c.y * 0.38;
  return { x, y, ang: Math.atan2(bag.mouth.y - c.y, bag.mouth.x - c.x) + Math.PI / 2 };
}
function pocketIn(r) {
  if (r.ruby) bag.pocket.ru++; else bag.pocket.em++;
  const q = pocketAt(); bag.pocketPop = 1;
  spawnSparks(q.x, q.y, 0, -120, 5, true); sfx('pouchIn', 1, 0.05); buzz(8);
  if ((save.pocketHint || 0) < 2) { save.pocketHint = (save.pocketHint || 0) + 1; persist(); popups.push({ x: q.x, y: Math.max(40, bag.bbox.y0 - 18), text: `${r.ruby ? 'Ruby' : 'Emerald'} into the gem pocket`, t: 0 }); }
}
// The mesh bottom (levels 4+): carried by the neck and shaken, the stone lying on the mesh falls out through it, one
// rock at a time, faster the harder you shake. Only through the mesh patch at the bottom, and only while it's underneath.
const SIFT_SPAN = 4; // mesh points either side of the bottom point
function siftStep() {
  const lv = pouchLv();
  if (!lv.sift || bag.carry === null || bag.carryIdx != null) { bag.siftHinted = bag.carry !== null && bag.siftHinted; return; }
  if (!bag.siftHinted && (save.siftHint || 0) < 3) { bag.siftHinted = true; save.siftHint = (save.siftHint || 0) + 1; persist(); popups.push({ x: bag.cen.x, y: Math.max(40, bag.bbox.y0 - 20), text: lv.sift >= 2 ? 'Shake it: stone and dark rock sift out' : 'Shake it to sift out plain stone', t: 0 }); }
  bag.siftHinted = true;
  if (bag.shake < 0.3) return;
  if ((bag.siftT = (bag.siftT || 0) - DT) > 0) return;
  bag.siftT = 0.1 / Math.min(1.5, bag.shake);
  const P = bag.pts, N = bag.N, m = N >> 1; let lo = m;
  for (let i = m - SIFT_SPAN; i <= m + SIFT_SPAN; i++) if (P[i].y > P[lo].y) lo = i;
  if (P[lo].y < bag.cen.y + 2) return; // the mesh isn't underneath
  let best = null, bd = 1e9;
  // a stone lying anywhere on the mesh patch can fall through (the lowest spot is where it comes out)
  for (const r of rocks) { if (!r.inside || !siftable(r)) continue;
    for (let i = m - SIFT_SPAN; i <= m + SIFT_SPAN; i++) { if (P[i].y < bag.cen.y) continue; const d = Math.hypot(r.x - P[i].x, r.y - P[i].y) - r.r; if (d < 14 && d < bd) { bd = d; best = r; lo = i; } } }
  if (!best) return;
  let nx = P[lo].x - bag.cen.x, ny = P[lo].y - bag.cen.y; const nl = Math.hypot(nx, ny) || 1; nx /= nl; ny /= nl;
  const r = best; r.inside = false; r.siftT = 0.45; r.noFeed = 2.5; r.feed = 0; r.held = false;
  r.x = P[lo].x + nx * (r.r + 2); r.y = P[lo].y + ny * (r.r + 2);
  r.px = r.x - (bag.vmx || 0) - nx * 50 * DT; r.py = r.y - (bag.vmy || 0) - ny * 50 * DT;
  spawnDust(r.x, r.y, 0, 60, 3, 'rgb(150,130,110)'); sfx('sift', 1, 0.04); bag.siftFx = 1;
}

