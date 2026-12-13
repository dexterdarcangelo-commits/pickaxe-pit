"use strict";
// Part of Pickaxe Pit. All js/ files share one global scope, loaded in the order index.html lists them. See CLAUDE.md.
// ---------- the sorting table: tip the pouch out and sort it for the golem ----------
// Everything in the pouch slides out onto a big table, seen from above. Drag a rock to carry it, flick it to send it
// sliding, or drag across the bare table to sweep a whole bunch along. Trays along the near edge take gold, emeralds,
// rubies and dark rock; plain stone is junk, pushed off the far end into the lava (it still fetches its coin as fuel,
// but gold or a gem that goes in is lost). A tray with only the right things
// in it earns 10% on what's in it (stone in the lava counts too); a clean table (nothing left on it, no tray mixed)
// earns 15% on the lot. A buyer's order is filled by a clean gold tray with enough gold in it.
const SORT_TRAYS = [
  { k: 'gold', name: 'Gold', col: '#f3c25a', note: '+10%' },
  { k: 'em', name: 'Emeralds', col: '#7dffb8', note: 'kept safe' },
  { k: 'ru', name: 'Rubies', col: '#ff8aa0', note: 'kept safe' },
  { k: 'hard', name: 'Dark rock', col: '#a9a6b8', note: '+10%' }
];
const so = { open: false, items: [], drag: null, sweep: null, fx: [], t: 0, touched: false };
const SORT_FINE = 5; // v40: coins lost, for good, each time a rock goes in the wrong bin
const sortKind = r => r.ruby ? 'ru' : r.gem ? 'em' : r.ore ? 'gold' : r.mat === 2 ? 'hard' : 'stone';
const SORT_TABLE_N = 14; // about this many rocks on the sorting table, however full the pouch
// a gem out of the gem pocket, shaped like a fresh one from the wall (only for the table: it's never put in the mine)
function soGemRock(ruby) { const r = CS * (0.6 + Math.random() * 0.35), v = (Math.random() - 0.5) * 20, shape = [], nv = 6 + (Math.random() * 3 | 0);
  for (let k = 0; k < nv; k++) { const a = (k / nv) * Math.PI * 2 + Math.random() * 0.4; shape.push(Math.cos(a) * r * (0.8 + Math.random() * 0.3), Math.sin(a) * r * (0.8 + Math.random() * 0.3)); }
  return { r, shape, ph: Math.random() * 20, col: ruby ? `rgb(${214 + v | 0},${46 + v | 0},${70 + v | 0})` : `rgb(${70 + v | 0},${200 + v | 0},${140 + v | 0})`, shade: ruby ? '#5c1220' : '#1d5c3c' }; }
function sortOpen() {
  if (!so.cv) {
    so.cv = document.getElementById('sortCv'); so.ctx = so.cv.getContext('2d');
    so.cv.addEventListener('pointerdown', soDown); so.cv.addEventListener('pointermove', soMove);
    so.cv.addEventListener('pointerup', soUp); so.cv.addEventListener('pointercancel', soUp);
    document.getElementById('sortBack').addEventListener('click', () => sortClose(false));
    document.getElementById('sortSell').addEventListener('click', () => sortClose(true));
  }
  const src = rocks.filter(r => r.inside), pk = bag.pocket || { em: 0, ru: 0 }; if (!src.length && !pk.em && !pk.ru) return;
  document.getElementById('sorter').hidden = false; sortResize();
  // v54 (too many rocks on the table): the pouch is grouped into about SORT_TABLE_N table rocks with the same mix
  // of kinds. Each table rock stands for n pouch rocks and is paid as n; every kind present gets at least one.
  const per = Math.max(1, Math.round(src.length / SORT_TABLE_N)), byKind = {}, groups = [];
  for (const r of src) (byKind[sortKind(r)] = byKind[sortKind(r)] || []).push(r);
  // v57 (gems in the bag but none on the table): gems tucked in the sack's gem pocket aren't rocks in the sack
  // any more, so the table never saw them. They come out onto the table now too (and every kind present gets at least one)
  for (const [k, ruby] of [['em', false], ['ru', true]]) for (let i = 0; i < pk[k]; i++) (byKind[k] = byKind[k] || []).push(soGemRock(ruby));
  for (const k in byKind) { const A = byKind[k], m = Math.max(1, Math.round(A.length / per));
    for (let i = 0; i < m; i++) { const part = A.filter((_, j) => j % m === i); groups.push({ k, n: part.length, r: part.reduce((a, b) => b.r > a.r ? b : a) }); } }
  for (let i = groups.length - 1; i > 0; i--) { const j = Math.random() * (i + 1) | 0; [groups[i], groups[j]] = [groups[j], groups[i]]; }
  const grow = g => Math.min(1.45, 1 + 0.09 * (g.n - 1)); // a rock standing for more is a little bigger
  // as big as the table allows: the rocks cover about a fifth of it
  const L = soLayout(), area = groups.reduce((a, g) => a + Math.PI * (g.r.r * grow(g)) ** 2, 0), sc = clamp(Math.sqrt(0.2 * L.w * L.h / Math.max(1, area)), 2, 4.5);
  // the pouch is tipped out at the left end: everything spills across the table
  so.items = groups.map((g, n) => {
    const r = g.r, a = (Math.random() - 0.5) * 1.6, v = 260 + Math.random() * 420, R = Math.max(5, r.r * sc * grow(g));
    return { kind: g.k, n: g.n, x: L.x0 + 26 + Math.random() * 20, y: (L.y0 + L.y1) / 2 + (Math.random() - 0.5) * 40, vx: Math.cos(a) * v, vy: Math.sin(a) * v, r: R,
      shape: r.shape.map(c => c * R / r.r), col: r.col, shade: r.shade, ph: r.ph || Math.random() * 6, where: null, t: 0, delay: n * 0.03, free: 0,
      a: Math.random() * Math.PI * 2, w: (Math.random() - 0.5) * 14 }; // v57: angle and spin (rad/s)
  });
  Object.assign(so, { open: true, drag: null, sweep: null, fx: [], t: 0, touched: false, fined: 0, bubbles: [], drops: [], splats: [], popT: 0.5 });
  sfx('pouchIn', 1, 0.1); setTimeout(() => sfx('rockLand', 1, 0.05), 120);
  cancelAnimationFrame(so.raf); let last = performance.now();
  const loop = now => { if (!so.open) return; const dt = Math.min(0.033, (now - last) / 1000); last = now; soStep(dt); soDraw(); so.raf = requestAnimationFrame(loop); };
  so.raf = requestAnimationFrame(loop); soUi();
}
function sortResize() { const r = so.cv.getBoundingClientRect(), dpr = Math.max(1, Math.floor(SP * Math.min(1.5, window.devicePixelRatio || 1))) / SP; // v57: at most 1.5 like the mine. v66: rounded down so an art pixel is a whole number of canvas pixels (4, not 4.5): at 4.5 the pixels came out 4 and 5 wide by turns, so a sliding rock's pixels thinned and fattened as it moved
  so.cv.width = Math.max(1, r.width * dpr | 0); so.cv.height = Math.max(1, r.height * dpr | 0); so.dpr = dpr; so.W = r.width; so.H = r.height; }
// the table fills the screen between the top bar and the trays; the lava chute runs down its far (right) end
function soLayout() {
  const x0 = 16 + 24, x1 = so.W - 96, y0 = 64, y1 = so.H - 84;
  const tw = (x1 - x0) / SORT_TRAYS.length;
  return { x0, x1, y0, y1, w: x1 - x0, h: y1 - y0, trays: SORT_TRAYS.map((T, k) => ({ T, x0: x0 + k * tw, x1: x0 + (k + 1) * tw, y0: y1, y1: so.H - 12 })), lava: { x0: x1, x1: so.W - 14, y0, y1: so.H - 12 } };
}
// what the golem pays for the table as it stands, and what it would pay for the pouch unsorted
function soQuote() {
  let coins = 0, sortedVal = 0, em = 0, ru = 0, lost = 0, plain = 0; const tm = tradeMul(), base = { stone: PRICE.stone * tm, hard: PRICE.hard * tm, gold: PRICE.gold * tm, em: 0, ru: 0 };
  const inTray = {}; for (const T of SORT_TRAYS) inTray[T.k] = so.items.filter(it => it.where === T.k);
  const mixed = {}; for (const T of SORT_TRAYS) mixed[T.k] = inTray[T.k].some(it => it.kind !== T.k);
  for (const it of so.items) { const n = it.n || 1; // v54: a table rock stands for n pouch rocks (not shown)
    plain += base[it.kind] * n;
    if (it.where === 'lava') { if (it.kind !== 'stone') lost += n; else { coins += base.stone * n; sortedVal += base.stone * n; } continue; }
    if (it.kind === 'em') em += n; if (it.kind === 'ru') ru += n;
    coins += base[it.kind] * n;
    if (it.where && !mixed[it.where] && it.kind === it.where) sortedVal += base[it.kind] * n;
  }
  const left = so.items.filter(it => !it.where).length, anyMixed = SORT_TRAYS.some(T => mixed[T.k]);
  coins = Math.round(coins); const clean = left === 0 && !anyMixed, bonus = Math.max(Math.round(clean ? coins * CLEAN_BONUS : sortedVal * SORT_BONUS), Math.round(coins * autoSortRate())); // the machine's cut if it's more
  const O = save.order, orderOk = !!O && !mixed.gold && inTray.gold.reduce((a, it) => a + (it.n || 1), 0) >= O.n, tip = orderOk ? O.tip : 0;
  return { coins, bonus, tip, total: coins + bonus + tip, em, ru, lost, left, mixed, clean, plain, orderOk };
}
function soUi() {
  const q = soQuote();
  document.getElementById('sortSell').textContent = `Sell for ${q.total}`;
  const O = save.order, ord = O ? (q.orderOk ? ` · order filled: +${q.tip}` : ` · order: ${O.n} gold in the gold tray`) : '';
  document.getElementById('sortSum').textContent = (q.clean ? `Clean table: +${q.bonus}` : q.left ? `${q.left} left on the table · sorted so far +${q.bonus}` : `A bin has the wrong thing in it · +${q.bonus}`) + ord + (so.fined ? ` · wrong bins: -${so.fined}` : '');
}
function sortClose(sellIt) {
  if (sellIt) {
    const q = soQuote();
    shop.quote = { stone: 0, hard: 0, gold: 0, gem: q.em, ruby: q.ru, total: q.total, tip: q.tip }; // v57: the pocket's gems are on the table now (q counts them)
    shop.sortedT = 3; shop.sortedMsg = q.tip ? ['Order filled!', `${q.total} coins, ${q.tip} of it the tip.`] : q.clean ? ['A clean table!', `${q.total} coins, with ${q.bonus} extra.`] : [`${q.total} coins,`, `${q.bonus} of it for sorting.`];
    if (!sell()) { shop.quote = null; shop.sortedT = 0; }
  }
  so.open = false; cancelAnimationFrame(so.raf); document.getElementById('sorter').hidden = true; so.items = [];
}
// ---- input ----
function soPt(e) { const r = so.cv.getBoundingClientRect(); return { x: e.clientX - r.left, y: e.clientY - r.top, t: performance.now() }; }
function soDown(e) {
  const p = soPt(e), L = soLayout(); so.touched = true;
  try { so.cv.setPointerCapture(e.pointerId); } catch (err) { } e.preventDefault();
  // a tray tapped tips back out onto the table, to fix a mistake
  for (const tr of L.trays) if (p.x > tr.x0 && p.x < tr.x1 && p.y > tr.y0 + 6 && p.y < tr.y1) {
    const its = so.items.filter(it => it.where === tr.T.k); if (!its.length) return;
    for (const it of its) { it.where = null; it.x = clamp(tr.x0 + 14 + Math.random() * (tr.x1 - tr.x0 - 28), L.x0 + it.r, L.x1 - it.r); it.y = L.y1 - it.r - 4 - Math.random() * 20; it.vx = (Math.random() - 0.5) * 120; it.vy = -200 - Math.random() * 200; }
    sfx('rockLand', 0.8, 0.05); soUi(); return;
  }
  // the nearest rock under the finger is picked up; otherwise the finger sweeps
  let best = null, bd = 1e9;
  for (const it of so.items) { if (it.where) continue; const d = Math.hypot(it.x - p.x, it.y - p.y) - it.r; if (d < Math.max(10, 22 - it.r * 0.5) && d < bd) { bd = d; best = it; } }
  if (best) { so.drag = { it: best, ox: best.x - p.x, oy: best.y - p.y, hist: [p], id: e.pointerId }; sfx('grab', 0.6, 0.05); }
  else so.sweep = { x: p.x, y: p.y, vx: 0, vy: 0, last: p, id: e.pointerId };
}
function soMove(e) {
  const p = soPt(e);
  if (so.drag && so.drag.id === e.pointerId) { so.drag.hist.push(p); if (so.drag.hist.length > 5) so.drag.hist.shift(); so.drag.to = p; }
  if (so.sweep && so.sweep.id === e.pointerId) { const dt = Math.max(0.008, (p.t - so.sweep.last.t) / 1000); so.sweep.vx = (p.x - so.sweep.last.x) / dt; so.sweep.vy = (p.y - so.sweep.last.y) / dt; so.sweep.x = p.x; so.sweep.y = p.y; so.sweep.last = p; }
}
function soUp(e) {
  if (so.drag && so.drag.id === e.pointerId) { // let go: it keeps the finger's speed, so a flick sends it sliding
    const h = so.drag.hist, a = h[0], b = h[h.length - 1], dt = (b.t - a.t) / 1000, it = so.drag.it;
    if (dt > 0.01) { it.vx = clamp((b.x - a.x) / dt, -1400, 1400); it.vy = clamp((b.y - a.y) / dt, -1400, 1400); }
    { const sp = Math.hypot(it.vx, it.vy); if (sp > 150) it.w += (Math.random() < 0.5 ? -1 : 1) * Math.min(16, sp / it.r * 0.12); } // a flick sends it spinning
    it.free = 1.5; so.drag = null;
  }
  if (so.sweep && so.sweep.id === e.pointerId) so.sweep = null;
}
// ---- simulation: rocks slide on the wood and slow down, knock into each other and the rails ----
function soStep(dt) {
  so.t += dt; const L = soLayout(), items = so.items, SW_R = 24;
  if (so.drag) { const it = so.drag.it, to = so.drag.to; if (to) { const tx = to.x + so.drag.ox, ty = to.y + so.drag.oy; it.vx = (tx - it.x) / Math.max(dt, 0.016) * 0.6; it.vy = (ty - it.y) / Math.max(dt, 0.016) * 0.6; } }
  const sub = 3, h = dt / sub;
  for (let s = 0; s < sub; s++) {
    for (const it of items) {
      if (it.where) { it.t += h; continue; }
      if (so.t < it.delay) continue;
      const f = Math.exp(-h * (so.drag && so.drag.it === it ? 0 : 2.6)); it.vx *= f; it.vy *= f;
      it.x += it.vx * h; it.y += it.vy * h;
      it.w *= Math.exp(-h * 2.2); it.a += it.w * h; // v57: spinning slows down on the wood, a little slower than sliding
      // rails: the far wall and the left end; the near edge is open over the trays, the right end over the lava
      if (it.y < L.y0 + it.r) { it.y = L.y0 + it.r; if (it.vy < -40) it.w += -it.vx / it.r * 0.5; it.vy = Math.abs(it.vy) * 0.45; }
      if (it.x < L.x0 + it.r) { it.x = L.x0 + it.r; if (it.vx < -40) it.w += it.vy / it.r * 0.5; it.vx = Math.abs(it.vx) * 0.45; }
      if (it.noBin > 0) { it.noBin -= h; if (it.y > L.y1 - it.r) { it.y = L.y1 - it.r; it.vy = -Math.abs(it.vy) * 0.45; } } // just thrown back out of a wrong bin
      // v54: the open edges only let a rock through if the player sent it (dragged, flicked, swept, or knocked by one
      // that was), so nothing slides into a bin or the lava by itself while the pile settles
      if (it.free > 0) it.free -= h;
      if (!(it.free > 0) && !(so.drag && so.drag.it === it)) {
        if (it.x > L.x1 - it.r) { it.x = L.x1 - it.r; it.vx = -Math.abs(it.vx) * 0.45; }
        if (it.y > L.y1 - it.r) { it.y = L.y1 - it.r; it.vy = -Math.abs(it.vy) * 0.45; }
      }
      if (it.x > L.x1) { soDrop(it, 'lava', L); continue; }
      if (it.y > L.y1) { const tr = L.trays.find(t => it.x >= t.x0 && it.x < t.x1) || L.trays[L.trays.length - 1]; soDrop(it, tr.T.k, L); continue; }
    }
    // the sweeping finger pushes everything it meets
    if (so.sweep) for (const it of items) { if (it.where) continue; const dx = it.x - so.sweep.x, dy = it.y - so.sweep.y, d = Math.hypot(dx, dy), m = SW_R + it.r;
      if (d < m && d > 0.01) { it.free = 1.2; const nx = dx / d, ny = dy / d; it.w += (so.sweep.vx * -ny + so.sweep.vy * nx) / it.r * 0.02; it.x = so.sweep.x + nx * m; it.y = so.sweep.y + ny * m; const vn = so.sweep.vx * nx + so.sweep.vy * ny; if (vn > 0) { it.vx += (vn - (it.vx * nx + it.vy * ny)) * nx * 0.8; it.vy += (vn - (it.vx * nx + it.vy * ny)) * ny * 0.8; } } }
    // rock on rock
    for (let i = 0; i < items.length; i++) { const a = items[i]; if (a.where || so.t < a.delay) continue;
      for (let j = i + 1; j < items.length; j++) { const b = items[j]; if (b.where || so.t < b.delay) continue;
        const dx = b.x - a.x, dy = b.y - a.y, m = a.r + b.r; if (Math.abs(dx) > m || Math.abs(dy) > m) continue;
        const d = Math.hypot(dx, dy); if (d >= m || d < 0.01) continue;
        const nx = dx / d, ny = dy / d, ov = (m - d) / 2, ma = a.r * a.r, mb = b.r * b.r, wa = mb / (ma + mb), wb = ma / (ma + mb);
        const held = so.drag && (so.drag.it === a ? a : so.drag.it === b ? b : null);
        a.x -= nx * ov * 2 * (held === a ? 0 : held === b ? 1 : wa); a.y -= ny * ov * 2 * (held === a ? 0 : held === b ? 1 : wa);
        b.x += nx * ov * 2 * (held === b ? 0 : held === a ? 1 : wb); b.y += ny * ov * 2 * (held === b ? 0 : held === a ? 1 : wb);
        const rv = (b.vx - a.vx) * nx + (b.vy - a.vy) * ny; if (rv < 0) { if (a.free > 0.2 || held === a) b.free = Math.max(b.free || 0, 0.8); if (b.free > 0.2 || held === b) a.free = Math.max(a.free || 0, 0.8); const jimp = -(1.35) * rv; a.vx -= jimp * nx * wa; a.vy -= jimp * ny * wa; b.vx += jimp * nx * wb; b.vy += jimp * ny * wb; if (-rv > 120) sfx('rockLand', Math.min(1, -rv / 700), 0.04);
          // v57: a glancing knock sets both spinning, opposite ways (from the sliding speed across the contact, plus a little luck)
          const vt = (b.vx - a.vx) * -ny + (b.vy - a.vy) * nx, kick = clamp(vt * 0.35, -500, 500) + (Math.random() - 0.5) * Math.min(200, -rv * 0.3);
          a.w += kick / a.r * wa; b.w -= kick / b.r * wb; }
      } }
  }
  for (let k = so.fx.length - 1; k >= 0; k--) { const f = so.fx[k]; f.t += dt; f.x += f.vx * dt; f.y += f.vy * dt; f.vy += (f.g || 0) * dt; if (f.smoke) { f.vx *= 0.96; f.vy = f.vy * 0.97 - 12 * dt; } if (f.t > f.life) so.fx.splice(k, 1); }
  soStepLava(dt, L);
}
// ---- v41: the trough's lava works like the shop's pit. Bubbles swell and pop now and then (the same pops), throwing
// drops that arc out; one that lands on rock or wood leaves a glowing splat that sizzles and cools to a black crust.
// Seen from above, so a drop's height is faked: it rises and falls in z and is drawn that far up from its shadow.
function soPoolPx() { return so.pool || {}; }
function soInPool(x, y) { const r = soPoolPx()[Math.floor(y / SP)]; return !!r && x / SP >= r[0] && x / SP < r[1]; }
function soBubble(x, y, big) { (so.bubbles = so.bubbles || []).push({ x, y, r: 0, R: big ? 9 + Math.random() * 4 : 3 + Math.random() * 3.5, t: 0, life: big ? 0.14 : 0.6 + Math.random() * 0.6, big }); }
function soSmoke(x, y, n) { for (let i = 0; i < n; i++) so.fx.push({ x: x + (Math.random() - 0.5) * 8, y, vx: (Math.random() - 0.5) * 30, vy: -20 - Math.random() * 30, t: 0, life: 1 + Math.random() * 0.8, smoke: 1, r: 3 + Math.random() * 3, shade: 70 + Math.random() * 40 | 0 }); }
function soStepLava(dt, L) {
  so.bubbles = so.bubbles || []; so.drops = so.drops || []; so.splats = so.splats || [];
  so.popT = (so.popT === undefined ? 0.6 : so.popT) - dt;
  if (so.popT <= 0 && so.pool) { // an idle bubble, as often as in the shop
    so.popT = 0.9 + Math.random() * 2.4; const ys = Object.keys(so.pool), y = +ys[(ys.length * (0.1 + Math.random() * 0.8)) | 0], r = so.pool[y];
    if (r && r[1] - r[0] > 4) soBubble((r[0] + 2 + Math.random() * (r[1] - r[0] - 4)) * SP, y * SP, false);
  }
  for (let k = so.bubbles.length - 1; k >= 0; k--) {
    const b = so.bubbles[k]; b.t += dt; b.r = b.R * Math.min(1, b.t / b.life);
    if (b.t < b.life) continue;
    so.bubbles.splice(k, 1); // pop
    for (let n = 0; n < (b.big ? 6 : 3); n++) { const a = Math.random() * Math.PI * 2, v = 20 + Math.random() * (b.big ? 90 : 55);
      so.drops.push({ x: b.x + Math.cos(a) * b.R * 0.5, y: b.y + Math.sin(a) * b.R * 0.5, vx: Math.cos(a) * v - (b.big ? 20 : 8), vy: Math.sin(a) * v * 0.7, z: 2, vz: (b.big ? 230 : 160) + Math.random() * (b.big ? 200 : 110), t: 0 }); }
    if (Math.random() < 0.5 || b.big) soSmoke(b.x, b.y - 4, 1);
    sfx('pop', b.big ? 1 : 0.5 + Math.random() * 0.5, b.big ? 0.03 : 0.15);
  }
  for (let k = so.drops.length - 1; k >= 0; k--) {
    const d = so.drops[k]; d.t += dt; d.vz -= 900 * dt; d.x += d.vx * dt; d.y += d.vy * dt; d.z += d.vz * dt;
    if (d.z > 0) continue;
    so.drops.splice(k, 1);
    if (soInPool(d.x, d.y)) continue; // back into the pool
    so.splats.push({ x: d.x, y: d.y, w: 2 + Math.random() * 3, t: 0, life: 18 + Math.random() * 16 }); if (so.splats.length > 28) so.splats.shift();
    sfx('sizzle', 0.6 + Math.random() * 0.4, 0.05); soSmoke(d.x, d.y - 2, 1);
  }
  for (let k = so.splats.length - 1; k >= 0; k--) { const p = so.splats[k]; p.t += dt; if (p.t > p.life) so.splats.splice(k, 1); else if (p.t < 6 && Math.random() < dt * 0.4) soSmoke(p.x, p.y - 2, 1); }
}
const LAVA_COL = { top: '#ffe27a', hi: '#ffb13a', a: '#e2501c', b: '#ff7a2a', deep: '#9e2a10' }; // the shop pit's colours
function soDrawLava(c, L) {
  const pool = soPoolPx(), t = so.t;
  // the pool: deep red with drifting bands of orange, and the bright heaving edge where it meets the rock (the shop
  // pit's surface line, seen from above)
  for (const ys in pool) { const y = +ys, [a, b] = pool[ys];
    for (let x = a; x < b; x++) {
      const e = Math.min(x - a, b - 1 - x) + Math.round(Math.sin(y * 0.55 + t * 2.3) * 0.8 + Math.sin(y * 0.21 - t * 1.4) * 0.7);
      let col = e <= 0 ? LAVA_COL.top : e === 1 ? LAVA_COL.hi : null;
      if (!col) { const f = vnoise(x * 0.3, y * 0.16 - t * 0.9), band = Math.floor((x * 2 + y) / 6 - t * 2);
        col = e === 2 ? LAVA_COL.a : f > 0.66 ? ((band % 5) ? LAVA_COL.a : LAVA_COL.b) : f > 0.6 && !(band % 5) ? LAVA_COL.a : null; }
      if (col) { c.fillStyle = col; c.fillRect(x * SP, y * SP, SP, SP); }
    } }
  // bubbles: a dome that swells, bright on top
  for (const bb of so.bubbles || []) { const r = Math.max(1, Math.round(bb.r / SP)), cx = Math.round(bb.x / SP), cy = Math.round(bb.y / SP);
    for (let dy = -r; dy <= r; dy++) for (let dx = -r; dx <= r; dx++) { const d = Math.hypot(dx, dy); if (d > r + 0.3) continue;
      c.fillStyle = d > r - 1 ? LAVA_COL.hi : (dx + dy < -r * 0.6 ? LAVA_COL.top : LAVA_COL.b); c.fillRect((cx + dx) * SP, (cy + dy) * SP, SP, SP); } }
  // the glow: over the pool and across the table edge
  c.save(); c.globalCompositeOperation = 'lighter';
  const lv = L.lava, cx = (lv.x0 + lv.x1) / 2, cy = (lv.y0 + lv.y1) / 2, rad = (lv.y1 - lv.y0) * (0.55 + 0.03 * Math.sin(t * 1.3));
  const hg = c.createRadialGradient(cx, cy, 4, cx, cy, rad); hg.addColorStop(0, 'rgba(255,110,30,.22)'); hg.addColorStop(1, 'rgba(255,110,30,0)'); c.fillStyle = hg; c.fillRect(cx - rad, cy - rad, rad * 2, rad * 2);
  const gl = c.createLinearGradient(lv.x0 - 70, 0, lv.x0, 0); gl.addColorStop(0, 'rgba(255,110,30,0)'); gl.addColorStop(1, `rgba(255,110,30,${0.16 + 0.05 * Math.sin(t * 2)})`); c.fillStyle = gl; c.fillRect(lv.x0 - 70, L.y0, 70, L.y1 - L.y0);
  c.restore();
  // splats: hot orange, then dull red, then a black crust that fades
  for (const p of so.splats || []) { const k = p.t / p.life, col = k < 0.15 ? [255, 190, 80] : k < 0.45 ? mixc([255, 120, 40], [150, 30, 12], (k - 0.15) / 0.3) : mixc([150, 30, 12], [30, 22, 20], Math.min(1, (k - 0.45) / 0.35));
    c.globalAlpha = k > 0.85 ? (1 - k) / 0.15 : 1; c.fillStyle = rgb(col); const x = Math.round(p.x / SP) * SP, y = Math.round(p.y / SP) * SP, w = Math.max(1, Math.round(p.w / 2)) * SP;
    c.fillRect(x - w / 2, y, w, SP); if (w > SP) c.fillRect(x - w / 2 + SP, y - SP, w - SP * 2 || SP, SP);
    if (k < 0.4) { c.save(); c.globalCompositeOperation = 'lighter'; c.fillStyle = `rgba(255,110,30,${0.3 * (1 - k / 0.4)})`; c.fillRect(x - 3, y - 6, 9, 9); c.restore(); }
    c.globalAlpha = 1; }
  // drops in the air: a shadow below, the drop up at its height
  for (const d of so.drops || []) { const x = Math.round(d.x / SP) * SP, y = Math.round(d.y / SP) * SP, zy = Math.round(d.z / SP) * SP;
    c.fillStyle = 'rgba(30,10,4,.35)'; c.fillRect(x, y, SP, SP); c.fillStyle = d.t < 0.25 ? LAVA_COL.top : '#ff8a2a'; c.fillRect(x, y - zy, SP, SP); }
}
function soDrop(it, where, L) {
  if (so.drag && so.drag.it === it) so.drag = null;
  it.where = where; it.t = 0;
  if (where === 'lava') {
    it.lx = L.lava.x0 + 18 + Math.random() * Math.max(2, L.lava.x1 - L.lava.x0 - 36); it.ly = clamp(it.y, L.lava.y0 + 24, L.lava.y1 - 24);
    // v41: the same melt as the shop's lava pit: a fat bubble that bursts and throws drops, smoke, sparks, the sploosh
    soBubble(it.lx, it.ly, true); soSmoke(it.lx, it.ly, 3); buzz(6);
    for (let n = 0; n < 6; n++) so.fx.push({ x: it.lx, y: it.ly, vx: (Math.random() - 0.5) * 160, vy: -120 - Math.random() * 160, g: 500, t: 0, life: 0.5 + Math.random() * 0.3, col: '#ffd27a', s: 3, glow: 1 });
    sfx('sploosh', 0.45 + Math.min(0.55, it.r / 28), 0.05);
    if (it.kind !== 'stone') so.fx.push({ x: it.lx, y: it.ly - 24, vx: 0, vy: -30, t: 0, life: 1.4, text: it.kind === 'gold' ? 'Gold melted!' : 'Lost in the lava!', col: '#ff8a7a' });
  } else {
    const tr = L.trays.find(t => t.T.k === where), right = it.kind === where;
    it.lx = tr.x0 + 14 + Math.random() * (tr.x1 - tr.x0 - 28); it.ly = tr.y0 + 40 + Math.random() * Math.max(2, tr.y1 - tr.y0 - 50);
    if (!right) { // v40: a wrong bin costs coins for good, and the rock is thrown back onto the table
      const fine = Math.min(save.coins, SORT_FINE); save.coins -= fine; so.fined = (so.fined || 0) + fine; persist(); updateHud();
      it.where = null; it.noBin = 0.9; it.x = clamp((tr.x0 + tr.x1) / 2, L.x0 + it.r, L.x1 - it.r); it.y = L.y1 - it.r - 6; it.vx = (Math.random() - 0.5) * 260; it.vy = -320 - Math.random() * 200;
      sfx('clang', 0.25, 0.05); sfx('hurt', 0.5, 0.2); buzz(35);
      so.fx.push({ x: (tr.x0 + tr.x1) / 2, y: tr.y0 - 12, vx: 0, vy: -34, t: 0, life: 1.4, text: fine ? `Wrong bin! -${fine} coins` : 'Wrong bin!', col: '#ff8a7a', big: true });
      soUi(); return;
    }
    sfx(where === 'gold' ? 'gold' : where === 'hard' ? 'stone' : 'gem', 0.6, 0.05);
  }
  soUi();
}
// ---- drawing ----
// v40: drawn like the rest of the game, in chunky shaded blocks. The table, bins and rock walls are painted once into
// so.bg; the rocks are drawn into a third-size buffer and scaled up without smoothing, so they come out pixelated too.
const SP = 3; // screen px per art pixel
function soPaintBg() {
  const W2 = so.W, H2 = so.H, L = soLayout(), cv = so.bg || (so.bg = document.createElement('canvas'));
  cv.width = Math.ceil(W2 / SP); cv.height = Math.ceil(H2 / SP); const c = cv.getContext('2d'), P = v => Math.round(v / SP);
  const px = (x, y, col) => { c.fillStyle = col; c.fillRect(x, y, 1, 1); };
  // the cave wall behind everything: dark rock in lit blocks
  for (let y = 0; y < cv.height; y++) for (let x = 0; x < cv.width; x++) {
    const n = vnoise(x * 0.09, y * 0.09) * 0.7 + hash(x >> 1, y >> 1) * 0.3, e = vnoise(x * 0.09 + 0.25, y * 0.09 - 0.25) - vnoise(x * 0.09, y * 0.09);
    const v = 24 + n * 18 + e * 30; px(x, y, `rgb(${v + 6 | 0},${v * 0.82 | 0},${v * 0.66 | 0})`);
  }
  // the table: planks running across, each with its own tone, grain streaks, seams and nail heads
  const tx0 = P(L.x0), tx1 = P(L.x1), ty0 = P(L.y0), ty1 = P(L.y1), PL = 9;
  for (let y = ty0; y < ty1; y++) { const pk = Math.floor((y - ty0) / PL), tone = (hash(pk, 7) - 0.5) * 16, seam = (y - ty0) % PL === 0, top = (y - ty0) % PL === 1;
    for (let x = tx0; x < tx1; x++) {
      const g = (vnoise(x * 0.05 + pk * 13, y * 0.6) - 0.5) * 22 + (hash(x, y) - 0.5) * 6, v = tone + g;
      const col = seam ? [62, 38, 20] : top ? [168 + v, 118 + v * 0.8, 70 + v * 0.5] : [138 + v, 92 + v * 0.75, 52 + v * 0.45];
      px(x, y, rgb(col));
    }
    if (!seam) continue;
    for (let x = tx0 + 6; x < tx1 - 4; x += 34) { px(x, y + 3, '#2a1a0e'); px(x + 1, y + 3, '#2a1a0e'); px(x, y + 2, '#7a5a3a'); }
    for (let x = tx0 + 23; x < tx1 - 4; x += 34) { px(x, y + 5, '#2a1a0e'); px(x + 1, y + 5, '#2a1a0e'); px(x, y + 4, '#7a5a3a'); }
  }
  // a thick frame round the table, lit from the top left
  const fr = (x, y, w, h, base) => { for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) { const n = (hash(x + i, y + j) - 0.5) * 10; px(x + i, y + j, rgb([base[0] + n, base[1] + n * 0.8, base[2] + n * 0.5])); } };
  fr(tx0 - 5, ty0 - 5, tx1 - tx0 + 5, 5, [92, 58, 30]); fr(tx0 - 5, ty0, 5, ty1 - ty0, [80, 50, 26]);
  c.fillStyle = '#c08a52'; c.fillRect(tx0 - 5, ty0 - 5, tx1 - tx0 + 5, 1); c.fillRect(tx0 - 5, ty0 - 5, 1, ty1 - ty0 + 5);
  c.fillStyle = '#2a170a'; c.fillRect(tx0, ty0, tx1 - tx0, 1); c.fillRect(tx0, ty0, 1, ty1 - ty0);
  // the bins: plain wooden crates along the near edge
  for (const tr of L.trays) {
    const x0 = P(tr.x0) + 1, x1 = P(tr.x1) - 1, y0 = P(tr.y0) + 1, y1 = P(tr.y1);
    for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) { // dark inside, slats showing
      const sl = Math.floor((y - y0) / 5), v = (hash(sl, x0) - 0.5) * 8 + (hash(x, y) - 0.5) * 5, edge = (y - y0) % 5 === 0;
      px(x, y, rgb(edge ? [40, 25, 13] : [74 + v, 48 + v * 0.8, 26 + v * 0.5]));
    }
    c.fillStyle = 'rgba(0,0,0,.35)'; c.fillRect(x0, y0, x1 - x0, 3);
    fr(x0 - 1, y0 - 1, x1 - x0 + 2, 3, [126, 84, 46]); c.fillStyle = '#d29a5e'; c.fillRect(x0 - 1, y0 - 1, x1 - x0 + 2, 1); // the rim
    fr(x0 - 1, y0, 3, y1 - y0, [104, 68, 36]); fr(x1 - 2, y0, 3, y1 - y0, [96, 62, 33]); // corner posts
    for (const xx of [x0, x1 - 1]) { px(xx, y0 + 3, '#cfc6b0'); px(xx, y1 - 3, '#cfc6b0'); }
    const lw = Math.min(x1 - x0 - 10, 34), lx = Math.round((x0 + x1) / 2 - lw / 2), ly = y0 + 3; // a burnt-in name plate
    fr(lx, ly, lw, 8, [176, 132, 82]); c.fillStyle = '#e2b77c'; c.fillRect(lx, ly, lw, 1); c.fillStyle = '#5a3a1e'; c.fillRect(lx, ly + 7, lw, 1);
    (so.plates = so.plates || {})[tr.T.k] = { x: (lx + lw / 2) * SP, y: (ly + 4) * SP };
  }
  // v41: the lava trough, built like the shop's lava pit: heaped rock blocks, lit from above, glowing orange where the
  // lava can see them, round a pool with a bright edge. so.pool[row] = [left, right] in art px for the live drawing.
  const lv = L.lava, lx0 = P(lv.x0), lx1 = P(lv.x1), ly0 = P(lv.y0) - 5, ly1 = P(lv.y1), B = 4; // B: art px per rock block
  so.pool = {};
  for (let y = ly0 + 4; y < ly1 - 3; y++) { const by = Math.floor(y / B), jl = Math.round(hash(by, 811) * 1.4), jr = Math.round(hash(by, 812) * 1.4); so.pool[y] = [lx0 + 6 + jl, lx1 - 5 - jr]; }
  const inPool = (x, y) => so.pool[y] && x >= so.pool[y][0] && x < so.pool[y][1];
  for (let y = ly0; y < ly1; y++) for (let x = lx0 - 2; x < lx1; x++) {
    if (inPool(x, y)) continue;
    const bx = Math.floor((x + (Math.floor(y / B) % 2) * 2) / B), by = Math.floor(y / B), v = (hash(bx * 3 + 11, by * 7 + 5) - 0.5) * 18, big = (vnoise(bx * 0.3 + 300, by * 0.3) - 0.5) * 26;
    let col = [104 + v + big, 92 + v + big, 82 + v + big];
    const ex = (x + (by % 2) * 2) - bx * B, ey = y - by * B;
    if (ey === 0) col = mixc(col, [170, 154, 134], 0.5); else if (ey === B - 1) col = mixc(col, [40, 32, 28], 0.18);
    if (ex === 0) col = mixc(col, [150, 134, 118], 0.2); else if (ex === B - 1) col = mixc(col, [40, 32, 28], 0.12);
    // the lava's light on the blocks next to it
    let near = 9; for (let d = 1; d < 6; d++) if (inPool(x - d, y) || inPool(x + d, y) || inPool(x, y - d) || inPool(x, y + d)) { near = d; break; }
    if (near < 9) col = mixc(col, [255, 120, 40], 0.62 - near * 0.1);
    if (x < lx0) col = mixc(col, [20, 12, 8], 0.35); // its shadow on the table
    px(x, y, rgb(col));
  }
  for (const y in so.pool) { const [a, b] = so.pool[y]; for (let x = a; x < b; x++) px(x, +y, '#9e2a10'); } // the deep lava under the live layer
}
function soDraw() {
  so.gen = 4; // v57: sprites that may be made this frame (see soPix)
  const c = so.ctx, W2 = so.W, H2 = so.H, L = soLayout(); c.setTransform(so.dpr, 0, 0, so.dpr, 0, 0);
  if (!so.bg || so.bgW !== W2 || so.bgH !== H2) { soPaintBg(); so.bgW = W2; so.bgH = H2; }
  c.imageSmoothingEnabled = false; c.drawImage(so.bg, 0, 0, so.bg.width * SP, so.bg.height * SP);
  soDrawLava(c, L);
  // what's in the bins, and what's sinking; then the rocks on the table, through a third-size buffer so their edges
  // come out pixelated (kept on purpose)
  const pv = so.pix || (so.pix = document.createElement('canvas')); if (pv.width !== Math.ceil(W2 / SP) || pv.height !== Math.ceil(H2 / SP)) { pv.width = Math.ceil(W2 / SP); pv.height = Math.ceil(H2 / SP); }
  const pc = pv.getContext('2d'); pc.__pix = true; pc.setTransform(1, 0, 0, 1, 0, 0); pc.clearRect(0, 0, pv.width, pv.height); pc.setTransform(1 / SP, 0, 0, 1 / SP, 0, 0);
  for (const it of so.items) {
    if (it.where === 'lava') { if (it.t > 1.1) continue; const k = clamp(it.t / 1.1, 0, 1); soRock(pc, it, it.lx, it.ly + k * 4, 0.8 * (1 - k * 0.55), 1 - k * k, false, k); continue; }
    if (it.where) { const k = Math.min(1, it.t * 5); soRock(pc, it, it.x + (it.lx - it.x) * k, it.y + (it.ly - it.y) * k, 1 - (1 - Math.min(1, 9 / it.r)) * Math.round(k * 4) / 4, 1); if (k >= 1) { it.x = it.lx; it.y = it.ly; } }
  }
  for (const it of so.items) if (!it.where && so.t >= it.delay) soRock(pc, it, it.x, it.y, so.drag && so.drag.it === it ? 1.12 : 1, 1, true);
  c.drawImage(pv, 0, 0, pv.width * SP, pv.height * SP);
  // bin labels and counts
  c.textAlign = 'center'; c.textBaseline = 'middle';
  for (const tr of L.trays) {
    const its = so.items.filter(it => it.where === tr.T.k), pl = (so.plates || {})[tr.T.k] || { x: (tr.x0 + tr.x1) / 2, y: tr.y0 + 14 };
    c.font = '700 11px "Pixelify Sans", system-ui, sans-serif'; c.fillStyle = '#3a220e'; c.fillText(tr.T.name.toUpperCase(), pl.x, pl.y + 1);
    c.font = '600 10px "Pixelify Sans", system-ui, sans-serif'; c.lineWidth = 3; c.strokeStyle = 'rgba(20,10,4,.8)'; c.strokeText(its.length ? `${its.reduce((a, it) => a + (it.n || 1), 0)} in · ${tr.T.note}` : tr.T.note, pl.x, pl.y + 23); c.fillStyle = 'rgba(243,220,180,.85)'; c.fillText(its.length ? `${its.reduce((a, it) => a + (it.n || 1), 0)} in · ${tr.T.note}` : tr.T.note, pl.x, pl.y + 23);
  }
  // glints on gold and gems, drawn sharp on top
  for (const it of so.items) { if (it.where === 'lava' || !(it.kind === 'gold' || it.kind === 'em' || it.kind === 'ru')) continue; const g = Math.pow(Math.max(0, Math.sin(so.t * 2.2 + it.ph)), 6); if (g < 0.05) continue;
    const x = (Math.round(it.x / SP - 0.5) - Math.round(it.r * 0.3 / SP)) * SP, y = (Math.round(it.y / SP - 0.5) - Math.round(it.r * 0.3 / SP)) * SP, l = Math.round(1 + g * 2) * SP; c.fillStyle = `rgba(255,250,220,${g})`; c.fillRect(x - l, y, l * 2 + SP, SP); c.fillRect(x, y - l, SP, l * 2 + SP); }
  if (so.sweep) { c.beginPath(); c.arc(so.sweep.x, so.sweep.y, 24, 0, Math.PI * 2); c.strokeStyle = 'rgba(243,181,74,.45)'; c.lineWidth = 2; c.stroke(); }
  for (const f of so.fx) { const a = Math.max(0, 1 - f.t / f.life); c.globalAlpha = a;
    if (f.smoke) { const k = f.t / f.life; c.fillStyle = `rgba(${f.shade},${f.shade - 8},${f.shade - 16},${(1 - k) * (k < 0.15 ? k / 0.15 : 1) * 0.35})`; c.globalAlpha = 1; c.beginPath(); c.arc(f.x, f.y, f.r + k * 16, 0, Math.PI * 2); c.fill(); continue; }
    if (f.glow) { c.save(); c.globalCompositeOperation = 'lighter'; c.fillStyle = f.col; c.fillRect(Math.round(f.x / SP) * SP, Math.round(f.y / SP) * SP, SP, SP); c.restore(); continue; }
    if (f.text) { c.font = `700 ${f.big ? 16 : 12}px "Pixelify Sans", system-ui, sans-serif`; c.lineWidth = 3; c.strokeStyle = 'rgba(20,10,4,.85)'; c.strokeText(f.text, f.x, f.y); c.fillStyle = f.col; c.fillText(f.text, f.x, f.y); } else { c.fillStyle = f.col; c.fillRect(Math.round(f.x / SP) * SP, Math.round(f.y / SP) * SP, SP, SP); } } c.globalAlpha = 1;
  // how it works, until the first touch
  if (!so.touched && so.t > 0.8) { const a = Math.min(1, (so.t - 0.8) * 2); c.globalAlpha = a; c.font = '600 13px "Pixelify Sans", system-ui, sans-serif'; const msg = 'Drag, flick or sweep rocks into the bins. A wrong bin costs coins.'; const tw = c.measureText(msg).width + 24; c.fillStyle = 'rgba(30,18,10,.88)'; c.fillRect((L.x0 + L.x1) / 2 - tw / 2, L.y0 + 10, tw, 26); c.strokeStyle = '#8a5a34'; c.lineWidth = 2; c.strokeRect((L.x0 + L.x1) / 2 - tw / 2, L.y0 + 10, tw, 26); c.fillStyle = '#eadfce'; c.fillText(msg, (L.x0 + L.x1) / 2, L.y0 + 23); c.globalAlpha = 1; }
  c.textAlign = 'left'; c.textBaseline = 'alphabetic';
}
// a black copy of a sprite, cached on it (canvas filters are slow or missing on older Safari)
function silhouette(cv) { if (cv.__sil && cv.__silW === cv.width) return cv.__sil; const t = document.createElement('canvas'); t.width = cv.width; t.height = cv.height; const q = t.getContext('2d'); q.drawImage(cv, 0, 0); q.globalCompositeOperation = 'source-in'; q.fillStyle = '#000'; q.fillRect(0, 0, t.width, t.height); cv.__sil = t; cv.__silW = cv.width; return t; }
// v53 (too pixelated on the table): the table is a close-up, so its rocks are rendered at the screen's own
// resolution with smooth light from the upper left, a soft rim, fine grain and, for dark rock, a glassy glint.
function soSprite(it) {
  const q = so.dpr || 1, key = q + ':' + it.r.toFixed(2);
  if (it.ssp && it.sspK === key) return it.ssp;
  const sh = it.shape, R = it.r, half = Math.ceil(R * 1.35 * q) + 2, w = half * 2, cv = document.createElement('canvas'); cv.width = cv.height = w;
  const c = cv.getContext('2d'), img = c.createImageData(w, w), D = img.data, n = sh.length / 2;
  const base = rgbOf(it.col), dark = rgbOf(it.shade), kind = it.kind, hard = kind === 'hard', gold = kind === 'gold', gem = kind === 'em' || kind === 'ru';
  const lit = mixc(base, [255, 250, 236], gem ? 0.55 : hard ? 0.28 : 0.4), seed = (it.ph || 1) * 977;
  for (let j = 0; j < w; j++) for (let i = 0; i < w; i++) {
    const px = (i + 0.5 - half) / q, py = (j + 0.5 - half) / q;
    let inside = false, ed = 1e9;
    for (let k = 0, l = n - 1; k < n; l = k++) { const xi = sh[k * 2], yi = sh[k * 2 + 1], xj = sh[l * 2], yj = sh[l * 2 + 1];
      if ((yi > py) !== (yj > py) && px < (xj - xi) * (py - yi) / (yj - yi) + xi) inside = !inside;
      const dx = xj - xi, dy = yj - yi, L2 = dx * dx + dy * dy, t = clamp(((px - xi) * dx + (py - yi) * dy) / (L2 || 1), 0, 1), ex = xi + dx * t - px, ey = yi + dy * t - py; ed = Math.min(ed, ex * ex + ey * ey); }
    if (!inside) continue;
    ed = Math.sqrt(ed); // distance to the edge, in CSS px
    const lgt = clamp(0.55 + (-px * 0.55 - py * 0.8) / (R * 1.25), 0, 1), rim = clamp(ed / (R * 0.35), 0, 1);
    let col = lgt > 0.5 ? mixc(base, lit, (lgt - 0.5) * 1.6) : mixc(dark, base, 0.35 + lgt * 1.3);
    col = mixc(dark, col, 0.35 + 0.65 * rim);
    const g = (hash(i * 3 + seed, j * 5 + 1) - 0.5) * (hard ? 10 : 16); col = [col[0] + g, col[1] + g, col[2] + g];
    if (hard && hash(i + seed, j * 7) > 0.985 && lgt > 0.4) col = [190, 196, 214]; // glints in the dark rock
    if (gold && hash(i * 7 + seed, j) > 0.975) col = [255, 246, 200];
    const aa = clamp(ed * q, 0, 1), d = (j * w + i) * 4; D[d] = col[0]; D[d + 1] = col[1]; D[d + 2] = col[2]; D[d + 3] = 255 * aa;
  }
  c.putImageData(img, 0, 0);
  if (gem || hard) { c.globalCompositeOperation = 'source-atop'; const hx = half - R * 0.35 * q, hy = half - R * 0.4 * q, gr = c.createRadialGradient(hx, hy, 0, hx, hy, R * 0.45 * q); gr.addColorStop(0, gem ? 'rgba(255,255,255,.8)' : 'rgba(220,228,255,.45)'); gr.addColorStop(1, 'rgba(255,255,255,0)'); c.fillStyle = gr; c.fillRect(0, 0, w, w); }
  const sil = document.createElement('canvas'); sil.width = sil.height = w; const u = sil.getContext('2d'); u.drawImage(cv, 0, 0); u.globalCompositeOperation = 'source-in'; u.fillStyle = '#1e0e04'; u.fillRect(0, 0, w, w);
  const hot = document.createElement('canvas'); hot.width = hot.height = w; const v = hot.getContext('2d'); v.drawImage(cv, 0, 0); v.globalCompositeOperation = 'source-in'; v.fillStyle = '#ff6a1e'; v.fillRect(0, 0, w, w);
  it.ssp = cv; it.sspK = key; it.sspSh = sil; it.sspHot = hot; it.sspH = half;
  return cv;
}
// v56 (table rocks too shimmery when they move): the smooth sprite was squeezed into the third-size buffer at
// a fresh sub-pixel spot every frame, so each art pixel's colour changed as a rock slid. Rocks are drawn straight in art
// pixels, cached, and moved in whole art pixels.
// v57 (make them rotate and spin on the table): one cached sprite per 1/64 turn. The light stays fixed
// (upper left) while the rock's shape, grain and specks turn with it, sampled 2x2 per art pixel so edges stay clean.
const SO_ANG = 64;
function soPix(it, s) {
  const ai = ((Math.round((it.a || 0) / (Math.PI * 2) * SO_ANG) % SO_ANG) + SO_ANG) % SO_ANG, key = ai + ':' + it.r.toFixed(2) + ':' + s.toFixed(2);
  const C = it.spx || (it.spx = new Map()); let P = C.get(key); if (P) return P;
  // making a sprite costs a little, and a whole spill starts spinning at once: at most a few new ones a frame, and
  // meanwhile the nearest turn already made stands in (a spinning rock can't be told apart from that)
  if ((so.gen | 0) <= 0) { for (let d = 1; d < SO_ANG / 2; d++) for (const e of [d, -d]) { const q = C.get(((ai + e + SO_ANG) % SO_ANG) + key.slice(key.indexOf(':'))); if (q) return q; } }
  so.gen = (so.gen | 0) - 1;
  if (C.size > 140) C.clear();
  const R = it.r * s, m = Math.ceil(R * 1.3 / SP) + 1, w = 2 * m + 1, th = ai / SO_ANG * Math.PI * 2, cs = Math.cos(th), sn = Math.sin(th);
  const sh = it.shape, n = sh.length / 2, kind = it.kind, hard = kind === 'hard', gold = kind === 'gold', gem = kind === 'em' || kind === 'ru';
  const base = rgbOf(it.col), dark = rgbOf(it.shade), lit = mixc(base, [255, 250, 236], gem ? 0.55 : hard ? 0.28 : 0.4), seed = (it.ph || 1) * 9.7;
  const mk = () => { const cv = document.createElement('canvas'); cv.width = cv.height = w; return cv; };
  const cv = mk(), c = cv.getContext('2d'), img = c.createImageData(w, w), D = img.data;
  const ins = (lx, ly) => { let inside = false; for (let k = 0, l = n - 1; k < n; l = k++) { const xi = sh[k * 2], yi = sh[k * 2 + 1], xj = sh[l * 2], yj = sh[l * 2 + 1]; if ((yi > ly) !== (yj > ly) && lx < (xj - xi) * (ly - yi) / (yj - yi) + xi) inside = !inside; } return inside; };
  const toL = (px, py) => [(px * cs + py * sn) / s, (-px * sn + py * cs) / s]; // world -> the rock's own frame
  for (let j = 0; j < w; j++) for (let i = 0; i < w; i++) {
    // covered if at least 2 of 4 samples are inside (clean edges at every turn); the colour is worked out once, at the centre
    // grain and specks are averaged over the same 4 samples, so as the rock turns they fade between art pixels instead of
    // blinking on and off (v66: specks finer than an art pixel flickered at every 1/64 turn)
    let cnt = 0, gsum = 0, spk = 0; const px = (i - m) * SP, py = (j - m) * SP;
    if (px * px + py * py > (R * 1.3 + SP) ** 2) continue;
    for (const oy of [-0.25, 0.25]) for (const ox of [-0.25, 0.25]) { const q = toL(px + ox * SP, py + oy * SP); if (ins(q[0], q[1])) cnt++;
      gsum += vnoise(q[0] * 0.16 + seed, q[1] * 0.16); if (hard || gold) spk += clamp((vnoise(q[0] * 0.13 + seed * 3, q[1] * 0.13 + 50) - (gold ? 0.78 : 0.82)) / 0.12, 0, 1); }
    if (cnt < 2) continue;
    const [lx, ly] = toL(px, py); let ed = 1e9;
    for (let k = 0, l = n - 1; k < n; l = k++) { const xi = sh[k * 2], yi = sh[k * 2 + 1], xj = sh[l * 2], yj = sh[l * 2 + 1], dx = xj - xi, dy = yj - yi, L2 = dx * dx + dy * dy, t = clamp(((lx - xi) * dx + (ly - yi) * dy) / (L2 || 1), 0, 1), ex = xi + dx * t - lx, ey = yi + dy * t - ly; ed = Math.min(ed, ex * ex + ey * ey); }
    ed = ins(lx, ly) ? Math.sqrt(ed) * s : 0;
    const lgt = clamp(0.55 + (-px * 0.55 - py * 0.8) / (R * 1.25), 0, 1), rim = clamp(ed / (R * 0.35), 0, 1);
    let col = lgt > 0.5 ? mixc(base, lit, (lgt - 0.5) * 1.6) : mixc(dark, base, 0.35 + lgt * 1.3);
    col = mixc(dark, col, 0.35 + 0.65 * rim);
    const gn = (gsum / 4 - 0.5) * (hard ? 26 : 40); col = [col[0] + gn, col[1] + gn, col[2] + gn];
    if (spk && hard && lgt > 0.45) col = mixc(col, [170, 176, 196], Math.min(1, spk / 3)); // glints in the dark rock
    if (spk && gold) col = mixc(col, [255, 246, 200], Math.min(1, spk / 3));
    if (gem || hard) { const hx = px + R * 0.35, hy = py + R * 0.4, hd = Math.hypot(hx, hy) / (R * 0.45); if (hd < 1) col = mixc(col, gem ? [255, 255, 255] : [220, 228, 255], (1 - hd) * (gem ? 0.8 : 0.45)); }
    const d = (j * w + i) * 4; D[d] = col[0]; D[d + 1] = col[1]; D[d + 2] = col[2]; D[d + 3] = 255;
  }
  c.putImageData(img, 0, 0);
  const tint = (col) => { const t = mk(), q = t.getContext('2d'); q.drawImage(cv, 0, 0); q.globalCompositeOperation = 'source-in'; q.fillStyle = col; q.fillRect(0, 0, w, w); return t; };
  P = { cv, sh: tint('#1e0e04'), m }; C.set(key, P); return P;
}
function soRock(c, it, x, y, s, a, shadow, hot) {
  if (c.__pix && !(it.where === 'lava')) { // the table and the bins: whole art pixels (see soPix)
    const P = soPix(it, s), bx = Math.round(x / SP - 0.5) - P.m, by = Math.round(y / SP - 0.5) - P.m;
    c.save(); c.setTransform(1, 0, 0, 1, 0, 0); c.imageSmoothingEnabled = false; c.globalAlpha = a;
    if (shadow) { c.globalAlpha = a * 0.4; c.drawImage(P.sh, bx + 1, by + 1); c.globalAlpha = a; }
    if (it.kind === 'em' || it.kind === 'ru') { const g = 0.25 + 0.2 * Math.sin(so.t * 3 + it.ph); c.globalAlpha = a * g * 0.35; c.fillStyle = it.kind === 'ru' ? '#ff5a78' : '#78ffb4'; const R = Math.round(it.r * 1.5 / SP), cx = bx + P.m, cy = by + P.m; for (let j = -R; j <= R; j++) { const hw = Math.round(Math.sqrt(R * R - j * j)); c.fillRect(cx - hw, cy + j, hw * 2 + 1, 1); } c.globalAlpha = a; }
    c.drawImage(P.cv, bx, by);
    c.restore(); return;
  }
  const cv = soSprite(it), q = so.dpr || 1, w = cv.width / q * s, o = it.sspH / q * s;
  c.save(); c.imageSmoothingEnabled = true; c.globalAlpha = a;
  if (shadow) { c.globalAlpha = a * 0.4; c.drawImage(it.sspSh, x - o + 3, y - o + 4, w, w); c.globalAlpha = a; }
  if (it.kind === 'em' || it.kind === 'ru') { const g = 0.25 + 0.2 * Math.sin(so.t * 3 + it.ph); c.globalAlpha = a * g * 0.35; c.fillStyle = it.kind === 'ru' ? '#ff5a78' : '#78ffb4'; c.beginPath(); c.arc(x, y, it.r * 1.5, 0, Math.PI * 2); c.fill(); c.globalAlpha = a; }
  c.drawImage(cv, x - o, y - o, w, w);
  if (hot) { c.globalAlpha = a * Math.min(0.85, hot * 1.4); c.drawImage(it.sspHot, x - o, y - o, w, w); } // melting: red-hot as it sinks
  c.restore();
}

