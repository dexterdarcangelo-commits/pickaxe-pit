"use strict";
// Part of Pickaxe Pit. All js/ files share one global scope, loaded in the order index.html lists them. See CLAUDE.md.
const cvs = document.getElementById('c');
const ctx = cvs.getContext('2d');
const hintEl = document.getElementById('hint');

// ---------- constants ----------
const CS = 8;                 // world cell size in px
const G = 2300;               // gravity px/s^2
const DT = 1 / 240;           // physics step
const MAX_STEPS = 8;           // v52: physics steps per drawn frame at most
const IMPACT = 330;           // min tip speed (px/s) that chips stone
const MAX_ROCKS = 420;           // v52: was 520. Past this the oldest loose plain stone crumbles (physics cost grows with every loose rock)
const MAT = {
  1: { hp: 0.9, c: [120, 108, 96] },       // stone
  2: { hp: Infinity, c: [38, 37, 46] },     // hard stone: unbreakable. v53: near-black so it can't be mistaken for stone
  3: { hp: 1.35, c: [104, 92, 80] },         // ore-bearing stone
  5: { hp: 2.2, c: [112, 70, 56] },          // the big boulder at the end of each depth: slow to dig through
  6: { hp: 1.35, c: [62, 168, 118] },        // gem (emerald)
  7: { hp: 1.6, c: [176, 38, 58] },          // gem (ruby), from depth 4
  8: { hp: 0.8, c: [226, 212, 180] },        // fossil bone: brittle
  9: { hp: Infinity, c: [38, 33, 32] },     // bedrock
  10: { hp: 0.8, c: [112, 102, 86] },        // v51: gas-bearing stone (looks like stone, with a few yellow-green flecks)
  11: { hp: 1.0, c: [86, 92, 104] }          // v51: seep rock: damp blue-grey, full of water
};
const UNBREAKABLE = m => m === 2 || m === 9;
const isGem = m => m === 6 || m === 7;
const valuable = r => r.ore || r.gem;
const clamp = (v, a, b) => v < a ? a : v > b ? b : v;
const wrapA = a => { while (a > Math.PI) a -= Math.PI * 2; while (a < -Math.PI) a += Math.PI * 2; return a; };

// ---------- noise ----------
let seed = (Math.random() * 1e4) | 0;
function hash(x, y) {
  let h = (Math.imul(x | 0, 374761393) + Math.imul(y | 0, 668265263) + Math.imul(seed, 982451653)) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}
function vnoise(x, y) {
  const xi = Math.floor(x), yi = Math.floor(y), xf = x - xi, yf = y - yi;
  const u = xf * xf * (3 - 2 * xf), v = yf * yf * (3 - 2 * yf);
  const a = hash(xi, yi), b = hash(xi + 1, yi), c = hash(xi, yi + 1), d = hash(xi + 1, yi + 1);
  return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
}

// ---------- world ----------
let W = 0, H = 0;
let viewW = 0, viewH = 0, DPR = 1, vs = 1, vox = 0, voy = 0;
let cols, rows, grid, hp, maxhp, goldCells = [];
let wallCv, wctx, bgCv;
const dirty = new Set();
let broken = 0;

let depth = 1, depthBanner = 0, depthSlide = null, gemSpots = [], goldSpots = [], mouthTop = null;
const fractures = [], popups = [], flashes = [], glows = []; let boomFlash = 0;
let prevGrid = null, settleBroken = -1, settleT = 0;
// v45 (Dexter: the deeper, the more the hard rock takes over): dark rock keeps spreading with depth instead of levelling
// off at depth 9. About a quarter of the wall at depth 1, close to half by depth 10, about 60% from depth 14 on.
const darkT = d => 0.68 - Math.min(0.32, 0.024 * (d - 1));
// one depth's wall: the further in you are, the more gold, and from depth 2 on, emeralds
function genGrid(d) {
  sleepWake = true;
  seed = (Math.random() * 1e4) | 0;
  grid.fill(0); drill.dark.clear(); goldCells = []; gemSpots = []; goldSpots = []; fractures.length = 0; prevGrid = null; geoFindsLeft = 2;
  const floorRows = Math.max(6, Math.round(rows * 0.17));
  const floorTop = rows - floorRows;
  const wallX = cols * 0.6;
  const bandX = cols - Math.max(6, Math.round(cols * 0.09)); // the boulder you dig through to reach the next depth
  const oreT = Math.max(0.6, 0.74 - 0.014 * (d - 1));        // gold gets a little more common each depth
  let face0 = cols;
  for (let y = 0; y < rows; y++) {
    const face = wallX + (vnoise(y * 0.07, 3.3) - 0.5) * cols * 0.16 + (vnoise(y * 0.35, 7.7) - 0.5) * 4;
    if (y < floorTop) face0 = Math.min(face0, face);
    for (let x = 0; x < cols; x++) {
      // keep the floor under the bag flat
      const ft = x < cols * 0.2 ? floorTop : floorTop + (vnoise(x * 0.08, 11.1) - 0.5) * 4;
      if (!(x >= face || y >= ft || x >= bandX)) continue;
      let m = 1;
      if (vnoise(x * 0.09 + 40, y * 0.09) > darkT(d)) m = 2; // more dark rock deeper
      if (m === 1 && vnoise(x * 0.2 + 90, y * 0.2 + 90) > oreT) m = 3;
      if (x >= bandX + (vnoise(y * 0.2, 5.5) - 0.5) * 2) m = typeof eraEnd === 'function' && d === eraEnd(d) ? 9 : 5; // v65: the last layer of an era ends in bedrock: the mine cart is the way on
      if (y >= rows - 2) m = 9;
      if (x < cols * 0.2 && m === 2) m = 1;
      grid[y * cols + x] = m;
    }
  }
  // the tunnel mouth you came in through: a rock ceiling at the left edge that thins out and lifts away into the cave,
  // so the hole you dug through the last boulder runs on into this depth instead of cutting straight to open air
  {
    const mW = Math.max(10, Math.round(cols * 0.24));
    const c0 = Math.max(2, Math.min(Math.round(floorTop * 0.42), mouthTop !== null ? Math.floor(mouthTop / CS) - 3 : 1e9));
    for (let x = 0; x < mW; x++) {
      const t = x / mW, e = t * t * (3 - 2 * t);
      const cb = Math.round(c0 * (1 - e) + (vnoise(x * 0.25, 21.7) - 0.5) * 3 * (1 - t * 0.5) - e * 2);
      for (let y = 0; y <= cb && y < floorTop - 4; y++) {
        let m = vnoise(x * 0.2 + 90, y * 0.2 + 90) > oreT ? 3 : 1;
        if (vnoise(x * 0.09 + 40, y * 0.09) > 0.74) m = 2;
        if (y < 1) m = 9;
        if (!grid[y * cols + x]) grid[y * cols + x] = m;
      }
    }
    // a few stalactites hanging off the lip
    for (let k = 0; k < 3; k++) { const x = Math.floor(mW * (0.2 + k * 0.28 + hash(k, d) * 0.1)); let y = 0; while (y < rows && grid[y * cols + x]) y++; const L = 1 + Math.floor(hash(k + 5, d) * 3); for (let j = 0; j < L && y + j < floorTop - 5; j++) grid[(y + j) * cols + x] = 1; }
  }
  mouthTop = null;
  // emeralds: at least one on every second depth, sometimes one on the others, a few more the deeper you go.
  // rubies: from depth 4, at least one cluster every depth
  const placeGems = (gm, n) => { for (let tries = 0; n > 0 && tries < 400; tries++) {
      const x = Math.floor(face0 + 3 + Math.random() * Math.max(1, bandX - face0 - 6)), y = 3 + Math.floor(Math.random() * (floorTop + 2));
      if (grid[y * cols + x] !== 1 && grid[y * cols + x] !== 3) continue;
      const spot = { x: (x + 1) * CS, y: (y + 1) * CS, cells: [], seed: Math.random() * 10, m: gm };
      for (const [dx, dy] of [[0, 0], [1, 0], [0, 1], [1, 1]]) if (Math.random() < 0.8 || (dx === 0 && dy === 0)) { const i = (y + dy) * cols + x + dx; if (grid[i] === 1 || grid[i] === 3 || grid[i] === 2) { grid[i] = gm; spot.cells.push(i); } }
      gemSpots.push(spot);
      n--;
    } };
  if (d >= 2) placeGems(6, (d % 2 === 0 ? 1 : (Math.random() < 0.5 ? 1 : 0)) + Math.floor((d - 2) / 4));
  if (d >= 4) placeGems(7, 1 + Math.floor((d - 4) / 3));
  placeFossils(d, face0, bandX, floorTop);
  placeHazards(d, face0, bandX, floorTop);
  placeGeodes(face0, bandX, floorTop);
  for (let y = 0; y < rows; y++) for (let x = 0; x < cols; x++) {
    const i = y * cols + x, m = grid[i]; if (!m) continue;
    maxhp[i] = hp[i] = MAT[m].hp * (0.85 + hash(x, y) * 0.3) * (m === 5 ? 1 + 0.3 * (d - 1) : 1); // and the boulder gets tougher every depth
    if ((m === 3 && hash(x + 9, y + 3) > 0.5) || isGem(m)) goldCells.push({ i, x, y, ph: hash(x + 1, y + 2) * 20, sp: 1.2 + hash(x + 4, y) * 1.6, gem: isGem(m), ruby: m === 7 });
  }
  // v63: gold veins as clusters (for their glow): flood the connected gold blocks
  { const seen = new Uint8Array(cols * rows);
    for (let i0 = 0; i0 < grid.length; i0++) { if (grid[i0] !== 3 || seen[i0]) continue; const st = [i0], cells = []; seen[i0] = 1;
      while (st.length) { const i = st.pop(); cells.push(i); const x = i % cols, y = (i / cols) | 0; for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const xx = x + dx, yy = y + dy; if (xx < 0 || yy < 0 || xx >= cols || yy >= rows) continue; const j = yy * cols + xx; if (grid[j] === 3 && !seen[j]) { seen[j] = 1; st.push(j); } } }
      if (cells.length < 3) continue; let sx = 0, sy = 0; for (const i of cells) { sx += (i % cols) * CS + CS / 2; sy += ((i / cols) | 0) * CS + CS / 2; }
      goldSpots.push({ x: sx / cells.length, y: sy / cells.length, cells, seed: hash(i0, 7) * 10 }); } }
  broken = 0;
  fogInit();
  return floorTop;
}
// rebuild the mine for a depth, keeping the pouch and what's in it
// a gap right through the boulder band, at least four blocks tall: where is it?
function findHole() {
  const x0 = cols - Math.max(6, Math.round(cols * 0.09)) + 1; let run = 0, best = null;
  for (let y = 1; y < rows - 2; y++) { let open = true; for (let x = x0; x < cols; x++) if (grid[y * cols + x]) { open = false; break; }
    run = open ? run + 1 : 0; if (run >= 4) best = (y - run / 2 + 1) * CS; }
  return best;
}
function setDepth(d, slide, carryBag) {
  let old = null, oldBg = bgCv;
  if (slide) { old = document.createElement('canvas'); old.width = wallCv.width; old.height = wallCv.height; old.getContext('2d').drawImage(wallCv, 0, 0); }
  if (carryBag && bag.bbox) mouthTop = bag.bbox.y0;
  let bagShift = 0;
  {
    if (dyn.stick && dyn.stick.planted && dyn.stick.fuse < 0) save.dynamite = Math.min(dynMax(), (save.dynamite || 0) + 1);
    dyn.stick = null; dyn.match = null; dyn.mode = null; if (typeof updateHud === 'function' && W) setTimeout(updateHud, 0);
  }
  depth = d; genGrid(d); save.depth = d; save.deep = Math.max(save.deep || 1, d); persist(); buildBg();
  wctx.clearRect(0, 0, cols * CS, rows * CS);
  for (let y = 0; y < rows; y++) for (let x = 0; x < cols; x++) drawCell(x, y);
  dirty.clear();
  // loose rubble in the mine is left behind
  for (let k = rocks.length - 1; k >= 0; k--) { const r = rocks[k]; if (!r.inside && r.x >= 0) rocks.splice(k, 1); }
  if (pick.cx >= -20 || slide) { if (pickPtr !== null) { pickPtr = null; pick.held = false; fingerFrom = fingerTo = fingerCur = null; } if (pick.cx >= -20) resetPick(); }
  // the pouch comes along: if the new wall is where it was, it's set back down on the floor by the entrance
  if (carryBag) { // the pouch came through the hole: it comes out at the left of the new depth, still moving
    if (bag.carry !== null) { bag.carry = null; bag.carryAt = null; bag.carryIdx = null; }
    const dx = -W; bagShift = Math.max(0, bag.bx + 10 - (bag.cen.x - W));
    { // the tunnel it comes out of is clear: no new rock where the pouch passes or lands
      const b = bag.bbox, x1 = Math.ceil((bag.bx + 10 + (b.x1 - b.x0) * 0.7 + 12) / CS), y0 = Math.max(1, Math.floor((b.y0 - 10) / CS)), y1 = Math.min(rows - 3, Math.ceil((b.y1 + 4) / CS));
      let changed = false;
      for (let y = y0; y <= y1; y++) for (let x = 0; x <= x1 && x < cols; x++) { const i = y * cols + x; if (grid[i] && grid[i] !== 9 && !(grid[i] === 8)) { grid[i] = 0; changed = true; } }
      if (changed) { fogInit(); wctx.clearRect(0, 0, cols * CS, rows * CS); for (let y = 0; y < rows; y++) for (let x = 0; x < cols; x++) drawCell(x, y); }
    } // exactly a screen back, then eased out of the tunnel as the view pans
    for (const q of bag.pts) { q.x += dx; q.px += dx; }
    for (const t of bag.tails) for (const q of t) { q.x += dx; q.px += dx; }
    for (const r of rocks) if (r.inside) { r.x += dx; r.px += dx; }
    updateBagInfo();
  } else if (bag.cen && bag.cen.x >= 0 && bag.pts.some(q => solidPx(q.x, q.y))) {
    if (bag.carry !== null) { bag.carry = null; bag.carryAt = null; bag.carryIdx = null; }
    const dx = bag.bx - bag.cen.x, dy = (bag.floorY - bag.R - 4) - bag.cen.y;
    for (const q of bag.pts) { q.x += dx; q.y += dy; q.px = q.x; q.py = q.y; }
    for (const t of bag.tails) for (const q of t) { q.x += dx; q.y += dy; q.px = q.x; q.py = q.y; }
    for (const r of rocks) if (r.inside) { r.x += dx; r.y += dy; r.px = r.x; r.py = r.y; }
    updateBagInfo();
  }
  // the camera pans across: the old wall sits just off one side of the new one, and the view glides from it to here.
  // Going deeper the old wall is to the left (the pouch comes out of the tunnel where it went in); going back up, to the right.
  if (slide) {
    const dir = slide < 0 ? -1 : 1, off = dir > 0 ? -W : W;
    depthSlide = { t: 0, old, oldBg, off, dir, bagShift, shifted: 0 };
    camTarget = 0; camX = off; if (typeof refreshPointers === 'function') refreshPointers();
    depthBanner = 2.2; buzz(60); sfx('depth', 1, 0.5);
  }
  updateHud();
}
function genWorld() {
  W = viewW; H = viewH;
  cols = Math.ceil(W / CS); rows = Math.ceil(H / CS);
  grid = new Uint8Array(cols * rows);
  hp = new Float32Array(cols * rows);
  maxhp = new Float32Array(cols * rows);
  depth = Math.max(1, save.depth || 1); depthSlide = null; // your depth is kept, between trips and between sessions
  const floorTop = genGrid(depth);
  wallCv = document.createElement('canvas');
  wallCv.width = Math.ceil(cols * CS * DPR); wallCv.height = Math.ceil(rows * CS * DPR);
  wctx = wallCv.getContext('2d');
  wctx.setTransform(DPR, 0, 0, DPR, 0, 0);
  for (let y = 0; y < rows; y++) for (let x = 0; x < cols; x++) drawCell(x, y);
  buildBg();
  rocks.length = 0; dust.length = 0; smoke.length = 0; sparks.length = 0; broken = 0;
  resetPick();
  layoutShop(floorTop);
  camX = camTarget = 0;
  makeBag(floorTop * CS);
  updateHud();
}

