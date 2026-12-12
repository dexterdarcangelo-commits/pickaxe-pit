"use strict";
// Part of Pickaxe Pit. All js/ files share one global scope, loaded in the order index.html lists them. See CLAUDE.md.
// ---------- shop drawing ----------
const PRICE = { stone: 1, hard: 3, gold: 10, gem: 40 };
// Sorting is a small extra now, not a chore on every trip: the table opens only for a full pouch or a buyer's order,
// sorting pays 10% more (15% for a clean table), and the sorting machine upgrade does it for you on every sale.
const SORT_BONUS = 0.10, CLEAN_BONUS = 0.15;
const MACHINE_BONUS = [0, 0.20, 0.25]; // v67: the machine pays more than a clean table, or it isn't worth buying
const autoSortRate = () => MACHINE_BONUS[Math.min(2, save.lv.sorter || 0)];
const canSort = () => bagFull() || !!save.order;
// now and then a buyer leaves an order on the stall: so much gold, sorted, for a tip
function maybeNewOrder() {
  save.sells = (save.sells || 0) + 1;
  if (save.order || save.sells < 2 || Math.random() > 0.35) return;
  const n = clamp(2 + depth + (Math.random() * 3 | 0), 3, 14);
  save.order = { n, tip: n * 3 }; shop.orderPop = 1;
}
function sell() {
  const q = shop.quote; if (!q || !(q.total || q.gem || q.ruby)) return false;
  save.coins += q.total; save.emeralds = (save.emeralds || 0) + q.gem; save.rubies = (save.rubies || 0) + q.ruby;
  if (q.tip) save.order = null;
  if (q.machine) { shop.sortSpin = 1.6; sfx('whirr', 1, 0.3); }
  maybeNewOrder();
  persist(); sfx('sell', bag.count, 0.3);
  const k = shop.keeperBox;
  for (let i = rocks.length - 1; i >= 0; i--) { const r = rocks[i]; if (!r.inside) continue; if (Math.random() < 0.5) spawnSparks(r.x, r.y, (k.x0 - r.x) * 2, -200, 1, true); rocks.splice(i, 1); }
  bag.count = 0; bag.gold = 0; bag.gems = 0; bag.rubies = 0; bag.used = 0; bag.pocket = { em: 0, ru: 0 }; bag.insideArea = 0; shop.quote = null; shop.quoteT = 0; shop.thanksT = 2.5; coinPop = 1;
  if (q.tip && !shop.sortedT) { shop.sortedT = 3; shop.sortedMsg = ['The buyer is pleased:', `${q.tip} coins tip.`]; }
  buzz(40); updateHud();
  return true;
}
let coinPop = 0;
function updateQuote(dt) {
  if (shop.thanksT > 0) shop.thanksT -= dt;
  if (shop.sortedT > 0) shop.sortedT -= dt;
  if (shop.sortSpin > 0) shop.sortSpin -= dt;
  if (shop.orderPop > 0) shop.orderPop -= dt;
  coinPop = Math.max(0, coinPop - dt * 2);
  const bx0 = shop.benchX0 * CS, bx1 = shop.benchX1 * CS, top = shop.benchRow * CS, b = bag.bbox;
  const onBench = bag.carry === null && b && bag.cen.x > bx0 && bag.cen.x < bx1 && b.y1 - 12 < top + 4 && b.y1 - 12 > top - 30 && Math.hypot(bag.vmx || 0, bag.vmy || 0) < 0.5;
  if (onBench) {
    let stone = 0, hard = 0, gold = 0, gem = 0, ruby = 0;
    for (const r of rocks) if (r.inside) { if (r.ruby) ruby++; else if (r.gem) gem++; else if (r.ore) gold++; else if (r.mat === 2) hard++; else stone++; }
    gem += bag.pocket.em; ruby += bag.pocket.ru; // v46: and whatever's in the gem pocket
    shop.quoteT = Math.min(1, shop.quoteT + dt * 3);
    // gems aren't sold: you keep them to pay for the big upgrades. The sorting machine adds its cut, and fills orders.
    const base = Math.round((stone * PRICE.stone + hard * PRICE.hard + gold * PRICE.gold) * tradeMul()), rate = autoSortRate();
    const bonus = Math.round(base * rate), tip = rate && save.order && gold >= save.order.n ? save.order.tip : 0;
    shop.quote = { stone, hard, gold, gem, ruby, base, bonus, tip, machine: rate > 0, total: base + bonus + tip };
  } else { shop.quoteT = Math.max(0, shop.quoteT - dt * 3); if (shop.quoteT === 0) shop.quote = null; }
}
function rr(x, y, w, h, r) { ctx.beginPath(); ctx.moveTo(x + r, y); ctx.arcTo(x + w, y, x + w, y + h, r); ctx.arcTo(x + w, y + h, x, y + h, r); ctx.arcTo(x, y + h, x, y, r); ctx.arcTo(x, y, x + w, y, r); ctx.closePath(); }
function blob(cx, cy, rx, ry, seedN, col, dark) {
  ctx.beginPath();
  for (let k = 0; k <= 9; k++) { const a = k / 9 * Math.PI * 2, j = 0.86 + hash(seedN, k) * 0.22; const x = cx + Math.cos(a) * rx * j, y = cy + Math.sin(a) * ry * j; k ? ctx.lineTo(x, y) : ctx.moveTo(x, y); }
  ctx.closePath(); ctx.fillStyle = col; ctx.fill(); ctx.strokeStyle = dark; ctx.lineWidth = 1.5; ctx.stroke();
}
// ---------- shop drawing: a pixel-art trading stall and a lava cavity ----------
// The still parts are painted once into two canvases (what's behind the shopkeeper, and the counter in front of him)
// in 4 px "pixels", half a rock block, with flat tones and hand-placed highlights and shadows. Glows, the lava,
// the shopkeeper and his speech are drawn live on top.
const SU = 4;
let shopBackCv = null, shopFrontCv = null, shopGlows = [];
const JAR_COLS = ['#f3b54a', '#7fe6ff', '#ff7aa8', '#9cff8a', '#c9a2ff', '#ffd9a0'];
const WOOD = { hi: hx('#b98250'), lit: hx('#9a6a3c'), mid: hx('#7a5030'), dk: hx('#573620'), deep: hx('#3a2313'), line: hx('#25150b') };
function shopCanvas() { const c = document.createElement('canvas'); c.width = Math.ceil(SW * DPR); c.height = Math.ceil(H * DPR); const b = c.getContext('2d'); b.setTransform(DPR, 0, 0, DPR, 0, 0); b.translate(SW, 0); return [c, b]; }
// a rock block of the shop floor, the heap and the cavity walls: lit from above, and orange where the lava can see it
function shopRockCol(x, y) {
  const v = (hash(x * 3 + 11, y * 7 + 5) - 0.5) * 14, big = (vnoise(x * 0.3 + 300, y * 0.3) - 0.5) * 26;
  let c = [104 + v + big, 92 + v + big, 82 + v + big];
  if (!shopSolid(x, y - 1)) c = mixc(c, [158, 142, 124], 0.55);
  else if (!shopSolid(x - 1, y) || !shopSolid(x + 1, y)) c = mixc(c, [128, 112, 98], 0.3);
  if (!shopSolid(x, y + 1)) c = mixc(c, [40, 32, 28], 0.4);
  if (y >= rows - 1) c = mixc(c, [30, 26, 24], 0.5);
  // the lava's light on the shaft walls
  if (y >= shop.mouthRow && x >= shop.outL[y] - 1 && x < shop.outR[y] + 1 && y < shop.floorRow + 1) {
    let open = 0; for (const [dx, dy] of [[1, 0], [-1, 0], [0, -1], [0, 1]]) { const xx = x + dx, yy = y + dy; if (!shopSolid(xx, yy) && yy >= shop.mouthRow && xx >= shop.pitL[yy] && xx < shop.pitR[yy]) open = 1; }
    const k = clamp(1 - (shop.lavaRow - y) / (shop.lavaRow - shop.mouthRow + 1), 0, 1);
    if (open) c = mixc(c, [255, 120, 40], 0.25 + 0.5 * k); else c = mixc(c, [120, 50, 20], 0.18 * k);
  }
  return c;
}
function buildShopArt() {
  const [bc, b] = shopCanvas(), [fc, f] = shopCanvas();
  shopBackCv = bc; shopFrontCv = fc; shopGlows = [];
  const fy = shop.floorRow * CS;
  // the cavern wall: the same shaded rock as the mine, warmer, lit by the stall's lamps
  b.save(); b.translate(-SW, 0);
  const g0 = paintCave(b, SW, fy + 8, { ramp: CAVE_SHOP, lamp: { x: SW * 0.3, y: H * 0.28 }, seed: 91, floorY: fy, crystals: ['#9fe8ff', '#c9a2ff'], nCrystals: 4, lampCol: 'rgba(255,180,90,.2)' });
  b.restore();
  for (const g of g0) { g.x -= SW; shopGlows.push(g); }
  // the cavity's inside: dark rock going down to an orange glow
  for (let y = shop.mouthRow; y < shop.bowlRow; y++) for (let x = shop.pitL[y]; x < shop.pitR[y]; x++) {
    const k = clamp((y - shop.mouthRow) / (shop.lavaRow - shop.mouthRow), 0, 1), v = (hash(x + 7, y * 3) - 0.5) * 10;
    b.fillStyle = rgb(mixc([26 + v, 19 + v, 16 + v], [170, 60, 20], k * k * 0.85)); b.fillRect(x * CS, y * CS, CS, CS);
    if (hash(x * 3, y + 9) > 0.8) { b.fillStyle = 'rgba(0,0,0,.25)'; b.fillRect(x * CS + 2, y * CS + 2, CS - 4, CS - 4); }
  }
  // floor, heap and shaft walls, in rock blocks
  for (let y = shop.mouthRow - 1; y < rows; y++) for (let x = -SC; x < 0; x++) {
    if (!shopSolid(x, y) || (x >= shop.benchX0 && x < shop.benchX1 && y < shop.floorRow)) continue;
    const c = shopRockCol(x, y); b.fillStyle = rgb(c); b.fillRect(x * CS, y * CS, CS, CS);
    b.fillStyle = 'rgba(255,255,255,.07)'; b.fillRect(x * CS, y * CS, CS, 1); b.fillStyle = 'rgba(0,0,0,.12)'; b.fillRect(x * CS, y * CS + CS - 1, CS, 1);
  }
  paintStall(b, f);
}
function paintStall(b, f) {
  const x0 = shop.stallX0 * CS, x1 = shop.stallX1 * CS, fy = shop.floorRow * CS, ty = shop.benchRow * CS;
  const wU = Math.round((x1 - x0) / SU), fU = Math.round(fy / SU), tU = Math.round(ty / SU);
  const beamU = Math.max(4, Math.round(H * 0.1 / SU)), awTop = beamU + 4, awH = Math.max(8, Math.round(H * 0.075 / SU)), backTop = awTop + awH + 3;
  const px = (c, ux, uy, w, h, col) => { c.fillStyle = Array.isArray(col) ? rgb(col) : col; c.fillRect(x0 + ux * SU, uy * SU, w * SU, h * SU); };
  // back wall: dark horizontal planks, shaded under the awning
  for (let y = backTop; y < tU; y++) for (let x = 2; x < wU - 2; x++) {
    const row = Math.floor((y - backTop) / 4), seam = (y - backTop) % 4 === 3, joint = (x + row * 9) % 17 === 0;
    let c = seam || joint ? [28, 17, 10] : mixc([56, 35, 20], [70, 45, 26], hash(row, 31));
    if (!seam && !joint && hash(x * 5 + row, y) > 0.93) c = mixc(c, [40, 25, 14], 0.6); // grain
    px(b, x, y, 1, 1, rgb(c, 0.62 + 0.38 * clamp((y - backTop) / 7, 0, 1)));
  }
  // shelves with goods: jars of coloured dust, crystals and nuggets
  const sh = [backTop + Math.round((tU - backTop) * 0.36), backTop + Math.round((tU - backTop) * 0.72)];
  sh.forEach((sy, si) => {
    px(b, 2, sy, wU - 4, 1, WOOD.hi); px(b, 2, sy + 1, wU - 4, 1, WOOD.dk); px(b, 2, sy + 2, wU - 4, 1, 'rgba(8,4,2,.5)');
    for (const bx of [4, wU - 5]) px(b, bx, sy + 2, 1, 2, WOOD.deep);
    let x = 4 + (si * 3);
    while (x < wU - 7) {
      const r = hash(x * 7 + si, 40 + si), room = Math.min(sy - (si ? sh[0] + 2 : backTop) - 1, 7);
      if (r < 0.5) { // a jar
        const w = 3 + (hash(x, si + 41) * 2 | 0), h = Math.min(room, 3 + (hash(x + 1, si) * 3 | 0)), col = hx(JAR_COLS[hash(x + 3, si + 2) * JAR_COLS.length | 0]);
        px(b, x, sy - h, w, h, [150, 175, 190]); px(b, x, sy - h + 2, w, h - 2, col); px(b, x, sy - h + 2, w, 1, rgb(col, 1.3));
        px(b, x + w - 1, sy - h + 1, 1, h - 1, 'rgba(0,0,0,.3)'); px(b, x, sy - h + 1, 1, 1, 'rgba(255,255,255,.85)');
        px(b, x + (w > 3 ? 1 : 0), sy - h - 1, w > 3 ? w - 2 : w, 1, WOOD.mid);
        x += w + 1 + (hash(x, 44) * 4 | 0) + (hash(x, 47) > 0.7 ? 5 : 0);
      } else if (r < 0.78) { // a little crystal cluster
        const col = hx(hash(x, 45 + si) < 0.5 ? '#7fe6ff' : '#c9a2ff');
        px(b, x, sy - 2, 1, 2, rgb(col, 0.7)); px(b, x + 1, sy - Math.min(room, 4), 1, Math.min(room, 4), col); px(b, x + 2, sy - 3, 1, 3, rgb(col, 0.6)); px(b, x + 1, sy - Math.min(room, 4), 1, 1, '#ffffff');
        shopGlows.push({ x: x0 + (x + 1.5) * SU, y: (sy - 2) * SU, col, ph: hash(x, 46) * 6, r: 16 });
        x += 5 + (hash(x, 48) * 3 | 0);
      } else { // a few gold nuggets
        px(b, x, sy - 1, 3, 1, [212, 160, 70]); px(b, x + 1, sy - 2, 1, 1, [255, 214, 120]); px(b, x, sy - 1, 1, 1, [255, 226, 150]);
        x += 4;
      }
    }
  });
  // posts: square timbers, lit on the left, notched
  for (const pxU of [0, wU - 4]) for (let y = awTop + 2; y < fU; y++) {
    px(b, pxU, y, 1, 1, WOOD.hi); px(b, pxU + 1, y, 2, 1, WOOD.mid); px(b, pxU + 3, y, 1, 1, WOOD.deep);
    if (hash(pxU, y) > 0.86) px(b, pxU + 1 + (hash(y, pxU) * 2 | 0), y, 1, 1, WOOD.dk);
  }
  // the beam across the top, with round log ends
  for (let x = -3; x < wU + 3; x++) { px(b, x, beamU, 1, 1, WOOD.hi); px(b, x, beamU + 1, 1, 2, hash(x, 50) > 0.85 ? WOOD.dk : WOOD.lit); px(b, x, beamU + 3, 1, 1, WOOD.deep); }
  for (const cx of [-4, wU + 3]) for (let dy = -3; dy <= 3; dy++) for (let dx = -3; dx <= 3; dx++) {
    const d = Math.hypot(dx, dy); if (d > 3.4) continue;
    px(b, cx + dx, beamU + 1.5 + dy, 1, 1, d > 2.6 ? WOOD.deep : (Math.round(d) % 2 ? WOOD.lit : WOOD.mid));
  }
  b.save(); b.font = `700 ${Math.round(SU * 2.6)}px "Pixelify Sans", system-ui, sans-serif`; b.textAlign = 'center'; b.textBaseline = 'middle';
  b.fillStyle = 'rgba(30,16,6,.8)'; b.fillText('ROCK TRADER', x0 + wU * SU / 2 + 1, (beamU + 2) * SU + 1); b.fillStyle = '#ffd27a'; b.fillText('ROCK TRADER', x0 + wU * SU / 2, (beamU + 2) * SU); b.restore();
  // the awning: violet and lilac stripes with a scalloped edge and a little diamond on each
  const stripe = 7, aw0 = -2, aw1 = wU + 2;
  for (let x = aw0; x < aw1; x++) {
    const si = Math.floor((x - aw0) / stripe), ix = (x - aw0) % stripe, light = si % 2;
    const base = light ? [150, 124, 196] : [96, 66, 146];
    const edge = ix === 0 ? 1.18 : ix === stripe - 1 ? 0.78 : 1;
    const scal = Math.round(Math.sqrt(Math.max(0, 1 - Math.pow((ix - (stripe - 1) / 2) / (stripe / 2), 2))) * 3);
    for (let y = awTop; y < awTop + awH + scal; y++) {
      const k = y === awTop ? 0.6 : y === awTop + 1 ? 0.8 : y >= awTop + awH + scal - 1 ? 0.72 : 1;
      px(b, x, y, 1, 1, rgb(base, edge * k));
    }
    // the diamond
    const dyc = awTop + Math.round(awH * 0.55), dd = Math.abs(ix - 3);
    if (dd <= 2) { const half = 2 - dd; px(b, x, dyc - half, 1, half * 2 + 1, rgb(base, light ? 0.8 : 1.35)); }
    px(b, x, Math.floor(awTop + awH + scal), 1, 1, 'rgba(8,4,2,.35)'); // its shadow
  }
  // hanging crystals: on chains from the log ends and from under the awning, glowing
  const hang = [[-4, 7, '#7fe6ff'], [wU + 3, 7, '#7fe6ff'], [Math.round(wU * 0.3), 4, '#ffc46a'], [Math.round(wU * 0.7), 4, '#ffc46a']];
  for (const [hxU, len, colS] of hang) {
    const top = hxU < 0 || hxU >= wU ? beamU + 5 : backTop + 2, col = hx(colS);
    for (let j = 0; j < len; j++) px(b, hxU, top + j, 1, 1, j % 2 ? [90, 84, 78] : [140, 132, 120]);
    const cy = top + len; px(b, hxU - 1, cy, 3, 1, [120, 110, 100]);
    for (let j = 0; j < 6; j++) { const w = j < 1 || j > 4 ? 1 : 3; px(b, hxU - (w >> 1), cy + 1 + j, w, 1, rgb(col, j < 2 ? 1.25 : 0.85)); }
    px(b, hxU - 1, cy + 3, 1, 2, rgb(col, 1.4)); px(b, hxU + 1, cy + 2, 1, 3, rgb(col, 0.6));
    shopGlows.push({ x: x0 + (hxU + 0.5) * SU, y: (cy + 4) * SU, col, ph: hash(hxU, 60) * 6, r: 46, big: 1 });
  }
  // a cluster of big crystals at the foot of the right post
  { const cx = -8, col = hx('#7fe6ff');
    [[0, 9, 2], [2, 13, 3], [5, 7, 2], [-2, 5, 2]].forEach(([dx, h, w]) => { for (let j = 0; j < h; j++) { const ww = j > h - 3 ? 1 : w; px(f, cx + dx, fU - 1 - j, ww, 1, rgb(col, j > h - 3 ? 1.3 : 0.75)); px(f, cx + dx, fU - 1 - j, 1, 1, rgb(col, 1.15)); } });
    shopGlows.push({ x: x0 + (cx + 2) * SU, y: (fU - 7) * SU, col, ph: 1.3, r: 60, big: 1 }); }
  // the counter, in front of the shopkeeper: a thick top you can set the pouch on, and a panelled front
  const c0 = -1, c1 = wU + 1;
  for (let x = c0; x < c1; x++) { px(f, x, tU, 1, 1, WOOD.hi); px(f, x, tU + 1, 1, 1, hash(x, 70) > 0.8 ? WOOD.mid : WOOD.lit); px(f, x, tU + 2, 1, 1, WOOD.mid); px(f, x, tU + 3, 1, 1, WOOD.line); }
  px(f, c0, tU, 1, 3, WOOD.lit); px(f, c1 - 1, tU, 1, 3, WOOD.dk);
  for (let y = tU + 4; y < fU; y++) for (let x = 0; x < wU; x++) {
    const frame = x < 3 || x >= wU - 3 || Math.abs(x - wU / 2) < 1.5 || y >= fU - 2, inPanel = !frame;
    let c;
    if (frame) c = y >= fU - 2 ? (y === fU - 2 ? WOOD.lit : WOOD.dk) : (x === 0 || x === wU - 3 || Math.abs(x - wU / 2 + 1) < 0.6 ? WOOD.lit : x === 2 || x === wU - 1 ? WOOD.dk : WOOD.mid);
    else { const row = Math.floor((y - tU - 4) / 3), seam = (y - tU - 4) % 3 === 2; c = seam ? WOOD.deep : mixc(WOOD.dk, WOOD.mid, hash(row, x > wU / 2 ? 72 : 71) * 0.6); if (!seam && hash(x * 3, y) > 0.95) c = WOOD.deep; }
    if (y === tU + 4) c = mixc(c, [10, 5, 2], 0.55); // shadow under the top
    px(f, x, y, 1, 1, c);
  }
  // a brass coin set in the middle of the front
  { const cx = Math.round(wU / 2) - 0.5, cy = Math.round((tU + fU) / 2) + 1;
    for (let dy = -2; dy <= 2; dy++) for (let dx = -2; dx <= 2; dx++) { const d = Math.hypot(dx, dy); if (d > 2.4) continue; px(f, cx + dx, cy + dy, 1, 1, d > 1.6 ? [150, 104, 34] : dx + dy < 0 ? [255, 222, 120] : [226, 172, 66]); } }
}
// the shopkeeper: a golem of dark slate with a glowing visor and crystal spikes, a different gem in each.
// Built from shaded blocks (lit from the stall lamps on his left), standing behind the counter with his fists on it.
const GEM_SPIKES = [ // x, y (base, in blocks), height, lean, colour
  [3, 7, 7, -1, [80, 220, 140]], [6, 7, 5, -0.5, [176, 120, 240]],   // left shoulder: emerald, amethyst
  [10, 3, 5, -1, [226, 240, 255]], [14, 3, 6, 1, [90, 150, 255]],    // head: diamond, sapphire
  [18, 7, 5, 0.5, [235, 60, 90]], [21, 7, 8, 1, [255, 196, 70]]];      // right shoulder: ruby, topaz      // right shoulder: ruby, topaz
const SLATE = { o: [16, 18, 26], d: [34, 39, 54], m: [50, 57, 78], l: [72, 82, 108], h: [104, 118, 150] };
function golemGeom() {
  const s = clamp(H / 390, 0.7, 1.5), u = Math.max(3, Math.round(CS * 0.78 * s)), top = shop.benchRow * CS;
  const gx0 = Math.round(shop.keeperX - 12 * u), gy0 = top - 22 * u + u;
  return { u, gx0, gy0, top };
}
function slateBlock(c, ox, oy, u, x, y, w, h, bob, seedN) {
  for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) {
    let col = SLATE.m;
    if (j === 0 || i === 0) col = SLATE.l; if (j === 0 && i < w - 1 && i > 0) col = i < w / 2 ? SLATE.h : SLATE.l;
    if (i === w - 1 || j === h - 1) col = SLATE.d;
    const n = hash(x * 7 + i + seedN, y * 5 + j) - 0.5; col = col.map(v => v + n * 14);
    c.fillStyle = rgb(col); c.fillRect(ox + (x + i) * u, oy + (y + j - bob) * u, u, u);
  }
  c.fillStyle = rgb(SLATE.o); // a dark outline round the block
  c.fillRect(ox + x * u - 1, oy + (y - bob) * u - 1, w * u + 2, 1); c.fillRect(ox + x * u - 1, oy + (y + h - bob) * u, w * u + 2, 1);
  c.fillRect(ox + x * u - 1, oy + (y - bob) * u, 1, h * u); c.fillRect(ox + (x + w) * u, oy + (y - bob) * u, 1, h * u);
}
function gemSpike(c, ox, oy, u, sp, bob, tw) {
  const [bx, by, h, lean, col] = sp;
  for (let j = 0; j < h; j++) { // a faceted shard: lit face, middle, shadow face, narrowing to a white tip
    const w = j < h * 0.45 ? 3 : j < h - 1 ? 2 : 1, x = bx - 1 + Math.round(lean * j / h * 1.8) + (w < 3 ? (lean > 0 ? 1 : 0) : 0), y = by - 1 - j;
    for (let i = 0; i < w; i++) { c.fillStyle = rgb(col, i === 0 ? 1.3 : i === w - 1 && w > 1 ? 0.6 : 0.95); c.fillRect(ox + (x + i) * u, oy + (y - bob) * u, u, u); }
    if (j === h - 1) { c.fillStyle = 'rgba(255,255,255,.95)'; c.fillRect(ox + x * u, oy + (y - bob) * u, u, Math.max(1, u >> 1)); }
    else if (j === 1) { c.fillStyle = 'rgba(255,255,255,.55)'; c.fillRect(ox + x * u + 1, oy + (y - bob) * u + 1, Math.max(1, u >> 1), u - 2); }
  }
  // its glow
  c.save(); c.globalCompositeOperation = 'lighter';
  const gx = ox + (bx + 1) * u, gy = oy + (by - h / 2 - bob) * u, g = c.createRadialGradient(gx, gy, 1, gx, gy, u * (2.4 + h * 0.4));
  g.addColorStop(0, `rgba(${col[0]},${col[1]},${col[2]},${0.32 * tw})`); g.addColorStop(1, `rgba(${col[0]},${col[1]},${col[2]},0)`); c.fillStyle = g; c.fillRect(gx - u * 6, gy - u * 6, u * 12, u * 12);
  c.restore();
}
function drawKeeper() {
  const { u, gx0, gy0, top } = golemGeom();
  shop.keeperBox = { x0: gx0, y0: gy0 - 2 * u, x1: gx0 + 24 * u, y1: top };
  const blink = (tNow % 4.3) < 0.14, bob = (tNow % 2.6) < 1.3 ? 0 : 1, tw = 0.75 + 0.25 * Math.sin(tNow * 2.4);
  // torso, then shoulders, arms and head on top
  slateBlock(ctx, gx0, gy0, u, 6, 9, 12, 13, 0, 1);
  // chest plates and a faint glowing seam
  ctx.fillStyle = rgb(SLATE.d); ctx.fillRect(gx0 + 11.5 * u, gy0 + 10 * u, u, 10 * u);
  ctx.fillStyle = `rgba(110,200,255,${0.25 + 0.15 * tw})`; ctx.fillRect(gx0 + 11.75 * u, gy0 + 13 * u, u * 0.5, 4 * u);
  slateBlock(ctx, gx0, gy0, u, 2, 12, 4, 8, 0, 7); slateBlock(ctx, gx0, gy0, u, 18, 12, 4, 8, 0, 9);  // upper arms
  slateBlock(ctx, gx0, gy0, u, 1, 7, 7, 5, bob, 3); slateBlock(ctx, gx0, gy0, u, 16, 7, 7, 5, bob, 5);  // shoulder pauldrons
  slateBlock(ctx, gx0, gy0, u, 9, 3, 6, 6, bob, 11);                                                  // head
  // the visor: a glowing slit
  const vy = gy0 + (5 - bob) * u + u * 0.3;
  ctx.fillStyle = rgb(SLATE.o); ctx.fillRect(gx0 + 9.6 * u, vy - u * 0.2, 4.8 * u, u * 1.3);
  if (!blink) { ctx.fillStyle = '#9fe8ff'; ctx.fillRect(gx0 + 10 * u, vy, 4 * u, u * 0.7); ctx.fillStyle = '#ffffff'; ctx.fillRect(gx0 + 10.6 * u, vy, u, u * 0.7); ctx.fillRect(gx0 + 12.6 * u, vy, u, u * 0.7);
    ctx.save(); ctx.globalCompositeOperation = 'lighter'; const g = ctx.createRadialGradient(gx0 + 12 * u, vy, 1, gx0 + 12 * u, vy, u * 5); g.addColorStop(0, 'rgba(120,220,255,.45)'); g.addColorStop(1, 'rgba(120,220,255,0)'); ctx.fillStyle = g; ctx.fillRect(gx0 + 7 * u, vy - 5 * u, 10 * u, 10 * u); ctx.restore(); }
  for (const sp of GEM_SPIKES) gemSpike(ctx, gx0, gy0, u, sp, bob, tw);
}
// his fists rest on the counter, in front of it
function drawKeeperFists() {
  const { u, gx0, gy0 } = golemGeom();
  slateBlock(ctx, gx0, gy0, u, 0, 19, 6, 4, 0, 13); slateBlock(ctx, gx0, gy0, u, 18, 19, 6, 4, 0, 15);
  ctx.fillStyle = rgb(SLATE.o); for (const fx of [0, 18]) for (let k = 1; k < 4; k++) ctx.fillRect(gx0 + (fx + k * 1.5) * u, gy0 + 19 * u, 1, u * 1.6); // knuckles
}
// the lava at the bottom of the cavity: a heaving pixel surface, bubbles that swell and pop, and droplets
function drawLava() {
  const sy = shop.lavaRow * CS, Q = 2;
  for (let x = shop.lavaX0 * CS; x < shop.lavaX1 * CS; x += Q) {
    const gx = Math.floor(x / CS); let open = false;
    const yb = shop.bowlRow - 1; if (gx >= shop.pitL[yb] && gx < shop.pitR[yb]) open = true;
    if (!open) continue;
    const w = Math.round((Math.sin(x * 0.11 + tNow * 2.3) * 1.6 + Math.sin(x * 0.047 - tNow * 1.4) * 1.4) / Q) * Q;
    const top = sy + w;
    let bub = 0; for (const bb of shop.bubbles) { const d = Math.abs(x - bb.x); if (d < bb.r) bub = Math.max(bub, Math.sqrt(bb.r * bb.r - d * d)); }
    const t2 = Math.round((top - bub) / Q) * Q;
    ctx.fillStyle = '#ffe27a'; ctx.fillRect(x, t2, Q, Q);
    ctx.fillStyle = '#ffb13a'; ctx.fillRect(x, t2 + Q, Q, 4);
    ctx.fillStyle = (Math.floor(x / 6 + tNow * 2) % 5) ? '#e2501c' : '#ff7a2a'; ctx.fillRect(x, t2 + Q + 4, Q, 6);
    ctx.fillStyle = '#9e2a10'; ctx.fillRect(x, t2 + Q + 10, Q, Math.max(0, shop.bowlRow * CS - t2 - Q - 10));
  }
  ctx.save(); ctx.globalCompositeOperation = 'lighter';
  const cx = (shop.lavaX0 + shop.lavaX1) / 2 * CS, rad = (shop.lavaX1 - shop.lavaX0) * CS * (0.75 + 0.05 * Math.sin(tNow * 1.3));
  const hg = ctx.createRadialGradient(cx, sy, 4, cx, sy, rad); hg.addColorStop(0, 'rgba(255,110,30,.4)'); hg.addColorStop(1, 'rgba(255,110,30,0)');
  ctx.fillStyle = hg; ctx.fillRect(cx - rad, sy - rad, rad * 2, rad * 2);
  ctx.restore();
  // v55: each bubble is a dome with a dark skin and a shine, so it reads as a bubble before it bursts
  for (const b of shop.bubbles) { if (b.r < 2) continue; const bx = Math.round(b.x / Q) * Q, by = Math.round((sy - b.r * 0.85) / Q) * Q;
    ctx.fillStyle = '#c2401a'; ctx.fillRect(bx - Math.round(b.r * 0.6 / Q) * Q, by, Math.round(b.r * 1.2 / Q) * Q || Q, Q);
    ctx.fillStyle = '#fff2b0'; ctx.fillRect(bx - Math.round(b.r * 0.4 / Q) * Q, by + Q, Q, Q); if (b.r > 5) ctx.fillRect(bx - Math.round(b.r * 0.4 / Q) * Q + Q, by + Q, Q, Q); }
  for (const b of (shop.bursts || [])) { const k = b.t / 0.22, rr = b.R * (0.6 + k * 1.4); ctx.globalAlpha = 1 - k; ctx.fillStyle = '#ffd25a';
    for (let i = 0; i < 8; i++) { const a = Math.PI + i / 7 * Math.PI; ctx.fillRect(Math.round((b.x + Math.cos(a) * rr) / Q) * Q, Math.round((b.y + Math.sin(a) * rr * 0.7) / Q) * Q, Q, Q); }
    ctx.globalAlpha = 1; }
  for (const d of shop.drops) { const s2 = d.s || 3; ctx.fillStyle = d.t < 0.25 ? '#ffe27a' : '#ff8a2a'; ctx.fillRect(Math.round(d.x / 2) * 2, Math.round(d.y / 2) * 2, s2, s2);
    if (d.vy < 0 || d.t < 0.4) { ctx.fillStyle = 'rgba(255,150,40,.5)'; ctx.fillRect(Math.round((d.x - d.vx * 0.016) / 2) * 2, Math.round((d.y - d.vy * 0.016) / 2) * 2, 2, 2); } }
  for (const p of shop.splats) { // hot orange, then dull red, then a black crust that fades away
    const k = p.t / p.life, col = k < 0.15 ? [255, 190, 80] : k < 0.45 ? mixc([255, 120, 40], [150, 30, 12], (k - 0.15) / 0.3) : mixc([150, 30, 12], [30, 22, 20], Math.min(1, (k - 0.45) / 0.35));
    ctx.globalAlpha = k > 0.85 ? (1 - k) / 0.15 : 1; ctx.fillStyle = rgb(col); ctx.fillRect(p.x - p.w / 2 | 0, p.y - 2 | 0, Math.ceil(p.w), 2); ctx.fillRect(p.x - p.w / 2 + 1 | 0, p.y - 3 | 0, Math.max(1, Math.ceil(p.w - 2)), 1);
    if (k < 0.4) { ctx.save(); ctx.globalCompositeOperation = 'lighter'; ctx.fillStyle = `rgba(255,110,30,${0.35 * (1 - k / 0.4)})`; ctx.fillRect(p.x - 5, p.y - 6, 10, 8); ctx.restore(); }
    ctx.globalAlpha = 1; }
}
// a bubble at x: it swells for a moment and pops. big ones are the plop of something landing in it
function lavaBubble(x, big) {
  shop.bubbles.push({ x, r: 0, R: big ? 9 + Math.random() * 4 : 5 + Math.random() * 4, t: 0, life: big ? 0.16 : 0.7 + Math.random() * 0.7, big }); // v55: bigger, so you see them swell
}
function updateLava(dt) {
  if (!shop.bubbles) return;
  shop.bursts = shop.bursts || [];
  const inShop = camX < -SW * 0.3;
  shop.popT -= dt;
  if (shop.popT <= 0) { shop.popT = 0.5 + Math.random() * 1.5; const x0 = shop.pitL[shop.lavaRow + 1] * CS, x1 = shop.pitR[shop.lavaRow + 1] * CS; if (x1 > x0 + 8) lavaBubble(x0 + 4 + Math.random() * (x1 - x0 - 8), false); }
  for (let k = shop.bubbles.length - 1; k >= 0; k--) {
    const b = shop.bubbles[k]; b.t += dt; b.r = b.R * Math.min(1, b.t / b.life);
    if (b.t >= b.life) { // pop
      shop.bubbles.splice(k, 1);
      // v55 (the sparks only fell back in): most drops are thrown hard enough to clear the rim and land on the rock
      // round the pit or the floor; a few small ones fall back in. (They used to be deleted on their first step, because
      // they start inside the band that counts as lava.)
      const rimH = (shop.lavaRow - shop.mouthRow) * CS + b.R;
      shop.bursts.push({ x: b.x, y: shop.lavaRow * CS - b.R * 0.5, R: b.R, t: 0 });
      for (let n = 0; n < (b.big ? 14 : 6); n++) { const side = Math.random() < 0.5 ? -1 : 1, out = Math.random() < (b.big ? 0.75 : 0.55);
        const hgt = out ? rimH + 12 + Math.random() * (b.big ? 70 : 40) : 10 + Math.random() * 24;
        shop.drops.push({ x: b.x + (Math.random() - 0.5) * b.R, y: shop.lavaRow * CS - b.R * 0.6, vx: side * (out ? 50 + Math.random() * (b.big ? 170 : 110) : 20 + Math.random() * 50), vy: -Math.sqrt(1800 * hgt), t: 0, s: out && Math.random() < 0.4 ? 3 : 2 }); }
      if (Math.random() < 0.5) spawnSmoke(b.x, shop.lavaRow * CS - 4, 1);
      if (inShop) sfx(b.big ? 'pop' : 'pop', b.big ? 1 : 0.5 + Math.random() * 0.5, b.big ? 0.03 : 0.15);
    }
  }
  for (let k = shop.drops.length - 1; k >= 0; k--) {
    const d = shop.drops[k]; d.t += dt; d.vy += 900 * dt; const nx = d.x + d.vx * dt, ny = d.y + d.vy * dt;
    if (d.vy > 0 && inLava(nx, ny)) { shop.drops.splice(k, 1); continue; }   // back into the pool (only on the way down)
    if (solidPx(nx, ny) || d.t > 3) {                                        // it lands on rock: a little glowing splat that sizzles and cools
      shop.drops.splice(k, 1); let y = d.y; for (let i = 0; i < 4 && solidPx(d.x, y); i++) y -= 2;
      if (!solidPx(d.x, y + 3)) continue;
      shop.splats.push({ x: d.x, y: y + 1, w: 2 + Math.random() * 3, t: 0, life: 18 + Math.random() * 16, sm: Math.random() });
      if (shop.splats.length > 60) shop.splats.shift();
      if (camX < -SW * 0.3) sfx('sizzle', 0.6 + Math.random() * 0.4, 0.05); spawnSmoke(d.x, y - 2, 1); continue;
    }
    d.x = nx; d.y = ny;
  }
  for (let k = shop.bursts.length - 1; k >= 0; k--) { const b = shop.bursts[k]; b.t += dt; if (b.t > 0.22) shop.bursts.splice(k, 1); }
  for (let k = shop.splats.length - 1; k >= 0; k--) { const p = shop.splats[k]; p.t += dt; if (p.t > p.life) shop.splats.splice(k, 1); else if (p.t < 6 && Math.random() < dt * 0.4) spawnSmoke(p.x, p.y - 2, 1); }
}
function drawShopBack() {
  if (!shopBackCv) buildShopArt();
  ctx.drawImage(shopBackCv, -SW, 0, SW, H);
  drawLava();
  // the lamps' light: glowing crystals, breathing
  ctx.save(); ctx.globalCompositeOperation = 'lighter';
  for (const g of shopGlows) { const a = (g.big ? 0.3 : 0.2) + 0.1 * Math.sin(tNow * 1.9 + g.ph); const gr = ctx.createRadialGradient(g.x, g.y, 1, g.x, g.y, g.r);
    gr.addColorStop(0, `rgba(${g.col[0]},${g.col[1]},${g.col[2]},${a})`); gr.addColorStop(1, `rgba(${g.col[0]},${g.col[1]},${g.col[2]},0)`); ctx.fillStyle = gr; ctx.fillRect(g.x - g.r, g.y - g.r, g.r * 2, g.r * 2); }
  // sparkles drifting round the stall
  const x0 = shop.stallX0 * CS, x1 = shop.stallX1 * CS;
  for (let i = 0; i < 14; i++) { const t = tNow * (0.15 + hash(i, 90) * 0.2) + hash(i, 91), x = x0 - 30 + ((t * 40 + hash(i, 92) * (x1 - x0 + 60)) % (x1 - x0 + 60)), y = H * 0.12 + (hash(i, 93) * H * 0.55 + Math.sin(t * 3 + i) * 12);
    const a = Math.max(0, Math.sin(tNow * 2.4 + i * 2.1)); if (a < 0.1) continue; const c = i % 3 ? [190, 160, 255] : [130, 230, 255];
    ctx.fillStyle = `rgba(${c[0]},${c[1]},${c[2]},${a * 0.8})`; ctx.fillRect(x | 0, y | 0, 2, 2); if (a > 0.85) { ctx.fillRect((x | 0) - 2, y | 0, 6, 2); ctx.fillRect(x | 0, (y | 0) - 2, 2, 6); } }
  ctx.restore();
  drawMuseumCase(); drawSetSign();
  { const G = golemGeom(); shop.keeperBox = { x0: G.gx0, y0: G.gy0, x1: G.gx0, y1: G.gy0 }; } // v40: the golem is gone; the sign sells
  ctx.drawImage(shopFrontCv, -SW, 0, SW, H);
  drawSorter();
  drawGeoCrate();
  drawOrderNote();
}
// the sorting machine (an upgrade): a hopper on legs with two gears and a chute to the lava, beside the stall
function drawSorter() {
  const lv = save.lv.sorter || 0; if (!lv) return;
  const fy = shop.floorRow * CS, xa = shop.stallX1 * CS + 10, xb = xa + 64, w = Math.min(64, xb - xa), x = xa, P = 3;
  if (w < 30) return;
  const spin = shop.sortSpin > 0 ? 1 : 0, jig = spin ? Math.round(Math.sin(tNow * 40)) : 0, h = Math.round(w * 1.05), y0 = fy - h + jig;
  const box = (bx, by, bw, bh, c) => { ctx.fillStyle = c; ctx.fillRect(Math.round(bx), Math.round(by), bw, bh); };
  // legs and body
  box(x + 6, fy - h * 0.35, P * 2, h * 0.35, '#3a2313'); box(x + w - 12, fy - h * 0.35, P * 2, h * 0.35, '#3a2313');
  const bodyY = y0 + h * 0.3, bodyH = h * 0.36;
  box(x, bodyY, w, bodyH, lv > 1 ? '#5b6670' : '#6b4a2c'); box(x, bodyY, w, P, lv > 1 ? '#8e9aa4' : '#9a6a3c'); box(x, bodyY + bodyH - P, w, P, lv > 1 ? '#39424a' : '#3a2313');
  for (let k = 0; k < 3; k++) box(x + 4 + k * (w - 8) / 2 - 1, bodyY + 4, P, P, '#c8a060'); // rivets
  // hopper on top
  ctx.fillStyle = lv > 1 ? '#6f7b86' : '#7a5030'; ctx.beginPath(); ctx.moveTo(x - 4, y0); ctx.lineTo(x + w + 4, y0); ctx.lineTo(x + w - 8, bodyY); ctx.lineTo(x + 8, bodyY); ctx.closePath(); ctx.fill();
  box(x - 4, y0, w + 8, P, lv > 1 ? '#a9b4bd' : '#b98250');
  // gears
  const gear = (cx, cy, r, dir) => { ctx.save(); ctx.translate(cx, cy); ctx.rotate(tNow * (spin ? 9 : 0.6) * dir); ctx.fillStyle = '#c8a060';
    for (let k = 0; k < 8; k++) { ctx.rotate(Math.PI / 4); ctx.fillRect(-P / 2, -r - P, P, P + 1); }
    ctx.beginPath(); ctx.arc(0, 0, r, 0, Math.PI * 2); ctx.fill(); ctx.fillStyle = '#7a5a2a'; ctx.beginPath(); ctx.arc(0, 0, r * 0.4, 0, Math.PI * 2); ctx.fill(); ctx.restore(); };
  gear(x + w * 0.32, bodyY + bodyH * 0.55, Math.max(5, w * 0.13), 1); gear(x + w * 0.62, bodyY + bodyH * 0.5, Math.max(4, w * 0.1), -1);
  // the chute toward the lava
  ctx.fillStyle = '#4a3a30'; ctx.beginPath(); ctx.moveTo(x + w, bodyY + bodyH - 8); ctx.lineTo(x + w + 22, bodyY + bodyH + 8); ctx.lineTo(x + w + 22, bodyY + bodyH + 13); ctx.lineTo(x + w, bodyY + bodyH - 2); ctx.closePath(); ctx.fill();
  if (lv > 1) { // the steam sorter puffs
    if (Math.random() < (spin ? 0.5 : 0.04)) spawnSmoke(x + w * 0.8, y0 - 4, 1);
    box(x + w * 0.75, y0 - 10, P * 2, 10, '#39424a'); }
  if (spin && Math.random() < 0.4) spawnSparks(x + w + 20, bodyY + bodyH + 10, 60, 40, 1, Math.random() < 0.5);
  ctx.font = '700 9px "Pixelify Sans", system-ui, sans-serif'; ctx.textAlign = 'center'; ctx.fillStyle = 'rgba(255,226,160,.8)'; ctx.fillText(lv > 1 ? 'STEAM SORTER' : 'SORTER', x + w / 2, fy + 12); ctx.textAlign = 'left';
}
// a buyer's order, pinned to the right-hand post
function drawOrderNote() {
  const O = save.order; if (!O) return;
  const x = shop.stallX0 * CS - 6, y = shop.benchRow * CS - Math.max(112, H * 0.3), pop = Math.max(0, shop.orderPop || 0), sw = Math.sin(tNow * 1.6) * 0.04;
  ctx.save(); ctx.translate(x, y); ctx.rotate(sw); ctx.scale(1 + pop * 0.3, 1 + pop * 0.3);
  ctx.fillStyle = 'rgba(0,0,0,.3)'; ctx.fillRect(-28, 4, 60, 42);
  ctx.fillStyle = '#e8d9b5'; ctx.fillRect(-30, 2, 60, 42); ctx.fillStyle = '#cdb98e'; ctx.fillRect(-30, 40, 60, 4); ctx.fillRect(26, 2, 4, 42);
  ctx.fillStyle = '#b8231c'; ctx.fillRect(-3, 0, 6, 6);
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillStyle = '#5a2a10'; ctx.font = '700 9px "Pixelify Sans", system-ui, sans-serif'; ctx.fillText('ORDER', 0, 13);
  ctx.fillStyle = '#2a1d12'; ctx.font = '700 11px "Pixelify Sans", system-ui, sans-serif'; ctx.fillText(`${O.n} gold`, 0, 25);
  ctx.fillStyle = '#9a6a10'; ctx.font = '600 9px "Pixelify Sans", system-ui, sans-serif'; ctx.fillText(`sorted: +${O.tip}`, 0, 36);
  ctx.restore(); ctx.textAlign = 'left'; ctx.textBaseline = 'alphabetic';
}
function drawShopFront() {
  const px = golemGeom().u;
  // what he says
  const q = shop.quote, a = shop.quoteT, O = save.order;
  let lines, hi = -1;
  if (q && a > 0) {
    if (!q.stone && !q.hard && !q.gold && !q.gem && !q.ruby) lines = shop.sortedT > 0 ? shop.sortedMsg : shop.thanksT > 0 ? ['Pleasure doing', 'business.'] : ['Empty pouch.', 'Nothing to pay for.'];
    else {
      const parts = []; if (q.stone) parts.push(`${q.stone} stone`); if (q.hard) parts.push(`${q.hard} hard`); if (q.gold) parts.push(`${q.gold} gold`);
      const keep = []; if (q.gem) keep.push(`${q.gem} emerald${q.gem > 1 ? 's' : ''}`); if (q.ruby) keep.push(`${q.ruby} rub${q.ruby > 1 ? 'ies' : 'y'}`);
      lines = [];
      if (parts.length) { lines.push(parts.join(', ')); hi = lines.length; lines.push(`Pays ${q.total} coin${q.total === 1 ? '' : 's'}.`);
        if (q.bonus || q.tip) lines.push([q.bonus ? `sorter +${q.bonus}` : '', q.tip ? `order tip +${q.tip}` : ''].filter(Boolean).join(', ')); }
      if (keep.length) lines.push(`You keep ${keep.join(' and ')}.`);
      if (!q.machine && sortBtn.style.display === 'block') lines.push(O ? `Sort it for the order: +${O.tip}` : 'Full pouch: sort it for +10%');
      lines.push(parts.length ? 'Tap this sign to sell.' : 'Tap this sign to bank them.');
    }
  } else lines = shop.sortedT > 0 ? shop.sortedMsg : shop.thanksT > 0 ? ['Pleasure doing', 'business.'] : O ? [`A buyer wants ${O.n} gold,`, `sorted. ${O.tip} coins tip.`] : ['Set your pouch', 'on the counter.'];
  const alpha = q ? 0.35 + a * 0.65 : 0.75;
  ctx.font = '600 12px "Pixelify Sans", system-ui, sans-serif'; ctx.textBaseline = 'middle';
  const w = Math.max(...lines.map(l => ctx.measureText(l).width)) + 20, h = lines.length * 16 + 12;
  // v40: with the golem gone, what he said is chalked on a slate hanging from the awning (tap it to sell)
  const bx = Math.round(clamp((shop.stallX0 + shop.stallX1) / 2 * CS - w / 2, -SW + 6, -w - 6)), byy = Math.round(Math.max(H * 0.15 + 6, shop.benchRow * CS - h - Math.max(46, H * 0.16)));
  shop.bubble = { x0: bx, y0: byy, x1: bx + w, y1: byy + h };
  const sw = Math.sin(tNow * 1.3) * 0.012;
  ctx.save(); ctx.translate(bx + w / 2, byy); ctx.rotate(sw); ctx.translate(-bx - w / 2, -byy);
  ctx.fillStyle = '#3a2516'; ctx.fillRect(bx + 12, byy - 40, 2, 40); ctx.fillRect(bx + w - 14, byy - 40, 2, 40); // cords up to the awning
  ctx.fillStyle = '#2a170a'; ctx.fillRect(bx - 5, byy - 5, w + 10, h + 10);                                   // wooden frame
  ctx.fillStyle = '#8a5a34'; ctx.fillRect(bx - 4, byy - 4, w + 8, h + 8);
  ctx.fillStyle = '#b07a46'; ctx.fillRect(bx - 4, byy - 4, w + 8, 2); ctx.fillStyle = '#5a361d'; ctx.fillRect(bx - 4, byy + h + 2, w + 8, 2);
  ctx.fillStyle = '#20272a'; ctx.fillRect(bx, byy, w, h);                                                     // the slate
  ctx.fillStyle = 'rgba(255,255,255,.04)'; for (let i = 0; i < 6; i++) ctx.fillRect(bx + hash(i, 3) * w | 0, byy + hash(i, 5) * h | 0, 14, 1);
  ctx.globalAlpha = Math.max(0.55, alpha);
  ctx.fillStyle = '#ece4d4'; lines.forEach((l, i) => ctx.fillText(l, bx + 10, byy + 14 + i * 16));
  if (hi > 0) { ctx.fillStyle = '#ffd37a'; ctx.fillText(lines[hi], bx + 10, byy + 14 + hi * 16); }
  ctx.globalAlpha = 1; ctx.restore();
}

let tNow = 0;
// v49: pixel-style text (a hard 2 px drop instead of a blurred shadow) and a blocky arrow on the 2 px grid
function pxText(c, t, x, y, sh = '#120a05', d = 2) { const f = c.fillStyle; c.fillStyle = sh; c.fillText(t, x, y + d); c.fillText(t, x + d / 2, y + d); c.fillStyle = f; c.fillText(t, x, y); }
const ARROW = ['....##......', '...#o#......', '..#oo#......', '.#ooo######.', '#ooooooooooo#', '.#ooo######.', '..#oo#......', '...#o#......', '....##......'];
function pxArrow(x, y, dir, col, ol) { // the arrow's tip is at (x, y); dir -1 points left, 1 points right
  const P = 2, h = ARROW.length;
  for (let j = 0; j < h; j++) for (let i = 0; i < ARROW[j].length; i++) { const ch = ARROW[j][i]; if (ch === '.') continue;
    ctx.fillStyle = ch === '#' ? ol : j < h / 2 - 1 ? '#fffbe6' : col; const ii = dir < 0 ? i : -i - 1; ctx.fillRect(x + ii * P, y + (j - (h >> 1)) * P, P, P); }
}
function render() {
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.fillStyle = '#0b0807'; ctx.fillRect(0, 0, cvs.width, cvs.height);
  const sx = (Math.random() - 0.5) * shake, sy = (Math.random() - 0.5) * shake;
  ctx.setTransform(DPR * vs, 0, 0, DPR * vs, DPR * (vox + sx - camX * vs), DPR * (voy + sy));
  caseZoomXf();
  raysBegin();
  if (depthSlide) { // the old depth sits right beside the new one while the view pans across
    const S = depthSlide;
    ctx.drawImage(S.oldBg, S.off, 0, W, H); ctx.drawImage(S.old, S.off, 0, cols * CS, rows * CS);
    ctx.drawImage(bgCv, 0, 0, W, H); drawBgLive(0); ctx.drawImage(wallCv, 0, 0, cols * CS, rows * CS); drawGold();
    // a soft shadow where the tunnel joins them
    const sx = S.off > 0 ? S.off : 0, g = ctx.createLinearGradient(sx - 40, 0, sx + 40, 0);
    g.addColorStop(0, 'rgba(8,5,4,0)'); g.addColorStop(0.5, 'rgba(8,5,4,.35)'); g.addColorStop(1, 'rgba(8,5,4,0)'); ctx.fillStyle = g; ctx.fillRect(sx - 40, 0, 80, H);
  } else if (camX > -SW + 0.5) {
    ctx.drawImage(bgCv, 0, 0, W, H); drawBgLive(0);
    ctx.drawImage(wallCv, 0, 0, cols * CS, rows * CS); drawGold();
  }
  if (camX < -0.5 && !depthSlide) drawShopBack();
  drawBagBack();
  for (const r of rocks) if (r.inside) drawRock(r);
  drawBagFront();
  drawLooseRocks();
  raysEnd();
  if (camX > -SW + 0.5) drawWater();
  for (const d of dust) { // v49: dust is 2 px art pixels (4 for the big bits), snapped to the grid, fading in 3 steps
    const f = 1 - d.t / d.life, z = d.size > 2.4 ? 4 : 2; if (f <= 0) continue;
    ctx.globalAlpha = f > 0.66 ? 1 : f > 0.33 ? 0.66 : 0.33;
    ctx.fillStyle = d.col; ctx.fillRect(Math.floor(d.x / 2) * 2, Math.floor(d.y / 2) * 2, z, z);
  }
  ctx.globalAlpha = 1;
  if (camX < -0.5 && !depthSlide) drawShopFront();
  drawFractures();
  if (camX > -SW + 0.5 && !depthSlide) { drawFossilMarks(); drawBoneSense(); }
  drawFx(); if (camX > -SW + 0.5) { drawGas(); drawJets(); } drawGeoFly();
  if (camX > -SW + 0.5) drawCartBack();
  if (!dyn.mode) { drawHose(); drawTool(); }
  if (camX > -SW + 0.5) drawCartFront();
  drawItems();
  if (!pick.held && !dyn.mode) {
    const g = wpt(0, 0), pr = 11 + Math.sin(tNow * 4) * 2.5;
    ctx.beginPath(); ctx.arc(g.x, g.y, pr, 0, Math.PI * 2);
    ctx.strokeStyle = `rgba(243,181,74,${0.55 + Math.sin(tNow * 4) * 0.25})`; ctx.lineWidth = 2.2; ctx.stroke();
  }
  if (grabPtr !== null && grabAt) {
    ctx.beginPath(); ctx.arc(grabAt.x, grabAt.y, 20, 0, Math.PI * 2);
    ctx.strokeStyle = 'rgba(234,223,206,.25)'; ctx.lineWidth = 1.5; ctx.stroke();
  }
  // a full pouch: a glowing arrow points back to the shop
  if (bagFull() && camTarget === 0) {
    const p = 0.5 + 0.5 * Math.sin(tNow * 5), x = camX + 14 - Math.round(p * 3) * 2, y = Math.round(H * 0.3 / 2) * 2;
    pxArrow(x, y, -1, p > 0.5 ? '#ffe08a' : '#f3b54a', '#5a3208');
    ctx.font = '700 15px "Pixelify Sans", system-ui, sans-serif'; ctx.textBaseline = 'middle'; ctx.textAlign = 'left'; ctx.fillStyle = '#ffd37a'; pxText(ctx, 'Sell here', x + 38, y + 1);
  }
  tutDraw();
  // "Depth N" as you break through
  if (depthBanner > 0) {
    const a = Math.min(1, depthBanner / 0.5, (2.2 - depthBanner) / 0.3);
    ctx.save(); ctx.globalAlpha = Math.max(0, a); ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.font = '700 34px "Pixelify Sans", system-ui, sans-serif'; ctx.fillStyle = '#f3c25a';
    pxText(ctx, placeName(depth), camX + W / 2, H * 0.36, '#2a1606', 3);
    const gems = goldCells.some(g => g.gem && !g.ruby && grid[g.i]), rubies = goldCells.some(g => g.ruby && grid[g.i]);
    ctx.font = '600 14px "Pixelify Sans", system-ui, sans-serif'; ctx.fillStyle = rubies ? '#ff8aa0' : gems ? '#7dffb8' : '#eadfce';
    pxText(ctx, rubies ? (gems ? 'Rubies and emeralds in this wall' : 'Rubies in this wall') : gems ? 'Emeralds in this wall' : 'More gold in this wall', camX + W / 2, H * 0.36 + 30);
    const hz = [pockets.length ? `${pockets.length} gas pocket${pockets.length > 1 ? 's' : ''}` : '', springs.length ? `${springs.length} water seep${springs.length > 1 ? 's' : ''}` : ''].filter(Boolean);
    if (hz.length) { ctx.fillStyle = '#d8e27a'; pxText(ctx, `Watch out: ${hz.join(' and ')}`, camX + W / 2, H * 0.36 + 50); }
    ctx.restore();
  }
  // the hole through the boulder: an arrow shows you can throw the pouch and your tool through it
  if (holeY !== null && camTarget === 0 && !depthSlide && camX > -1) {
    const p = 0.5 + 0.5 * Math.sin(tNow * 5), x = W - 14 + Math.round(p * 3) * 2, y = Math.round(holeY / 2) * 2;
    pxArrow(x, y, 1, p > 0.5 ? '#c8f4ff' : '#7fe6ff', '#0c3a4a');
    ctx.font = '700 14px "Pixelify Sans", system-ui, sans-serif'; ctx.textAlign = 'right'; ctx.textBaseline = 'middle'; ctx.fillStyle = '#bff0ff';
    pxText(ctx, 'Throw the pouch and your tool', x - 38, y - 8); pxText(ctx, 'through the hole', x - 38, y + 9);
  }
  // v63: a big blast whites the screen out for a blink
  if (boomFlash > 0 && fxQ()) { ctx.save(); ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.fillStyle = `rgba(255,236,190,${(Math.min(0.6, boomFlash) * (fxQ() > 1 ? 0.7 : 0.4)).toFixed(3)})`; ctx.fillRect(0, 0, cvs.width, cvs.height); ctx.restore(); }
  // hurt: the screen flushes red from the edges
  if (hurtT > 0) {
    const a = Math.min(1, hurtT) * 0.65; ctx.save(); ctx.setTransform(1, 0, 0, 1, 0, 0);
    const g = ctx.createRadialGradient(cvs.width / 2, cvs.height / 2, Math.min(cvs.width, cvs.height) * 0.2, cvs.width / 2, cvs.height / 2, Math.max(cvs.width, cvs.height) * 0.7);
    g.addColorStop(0, `rgba(200,0,0,${a * 0.25})`); g.addColorStop(1, `rgba(160,0,0,${a})`); ctx.fillStyle = g; ctx.fillRect(0, 0, cvs.width, cvs.height); ctx.restore();
  }
}

function updateFx(dt) {
  for (let k = smoke.length - 1; k >= 0; k--) {
    const s = smoke[k]; s.t += dt; if (s.t > s.life) { smoke.splice(k, 1); continue; }
    s.vx *= 0.96; s.vy = s.vy * 0.97 - 12 * dt; s.x += s.vx * dt; s.y += s.vy * dt;
  }
  for (let k = sparks.length - 1; k >= 0; k--) {
    const s = sparks[k]; s.t += dt; if (s.t > s.life) { sparks.splice(k, 1); continue; }
    s.vy += G * 0.5 * dt; s.x += s.vx * dt; s.y += s.vy * dt;
    if (solidPx(s.x, s.y)) { s.vx *= -0.3; s.vy *= -0.3; s.x += s.vx * dt * 2; s.y += s.vy * dt * 2; }
  }
}
// v47: pixel smoke. Every puff adds a soft blob of density into one coarse grid (SMP px cells) over the view; the
// grid is then shaded like a lit volume: thin parts dithered, thick parts more solid, cells whose upper-left neighbour is
// thinner catch the light and the undersides go darker. Puffs that overlap merge into one billow. One small
// putImageData per frame, no blur, no gradients.
const SMP = 2, smk = { cv: null, c: null, img: null, d: null, sh: null, w: 0, h: 0 };
function drawSmoke() {
  if (!smoke.length) return;
  const gw = Math.ceil(W / SMP) + 2, gh = Math.ceil(H / SMP) + 2, ox = Math.floor(camX / SMP) - 1;
  if (smk.w !== gw || smk.h !== gh) { smk.cv = document.createElement('canvas'); smk.cv.width = gw; smk.cv.height = gh; smk.c = smk.cv.getContext('2d'); smk.img = smk.c.createImageData(gw, gh); smk.d = new Float32Array(gw * gh); smk.sh = new Float32Array(gw * gh); smk.w = gw; smk.h = gh; }
  const D = smk.d, S = smk.sh; D.fill(0); S.fill(0);
  let i0 = gw, j0 = gh, i1 = -1, j1 = -1;
  for (const p of smoke) {
    const k = p.t / p.life, a = (1 - k) * (k < 0.15 ? k / 0.15 : 1), R = (p.r + k * 16) / SMP, ci = p.x / SMP - ox, cj = p.y / SMP;
    const a0 = Math.max(1, Math.floor(ci - R)), a1 = Math.min(gw - 2, Math.ceil(ci + R)), b0 = Math.max(1, Math.floor(cj - R)), b1 = Math.min(gh - 2, Math.ceil(cj + R));
    if (a0 > a1 || b0 > b1) continue;
    i0 = Math.min(i0, a0); i1 = Math.max(i1, a1); j0 = Math.min(j0, b0); j1 = Math.max(j1, b1);
    const R2 = R * R;
    for (let j = b0; j <= b1; j++) for (let i = a0; i <= a1; i++) { const dx = i + 0.5 - ci, dy = j + 0.5 - cj, q = 1 - (dx * dx + dy * dy) / R2; if (q <= 0) continue; const v = q * q * a; D[j * gw + i] += v; S[j * gw + i] += v * p.shade; }
  }
  if (i1 < 0) return;
  const P = smk.img.data; P.fill(0);
  for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
    const n = j * gw + i, d = D[n]; if (d < 0.05) continue;
    const th = d + (BAYER[(j & 3) * 4 + ((i + ox) & 3)] / 16 - 0.5) * 0.18; if (th < 0.12) continue;
    const al = th < 0.3 ? 0.26 : th < 0.6 ? 0.44 : 0.6, sh = S[n] / d, l = d - D[n - gw - 1], u = D[n + gw] - d;
    const t = l > 0.06 ? 46 : u < -0.08 ? -34 : 0, o = n * 4;
    P[o] = clamp(sh + t, 0, 255); P[o + 1] = clamp(sh - 8 + t, 0, 255); P[o + 2] = clamp(sh - 16 + t, 0, 255); P[o + 3] = al * 255;
  }
  smk.c.clearRect(0, 0, gw, gh); smk.c.putImageData(smk.img, 0, 0, i0, j0, i1 - i0 + 1, j1 - j0 + 1);
  const sm = ctx.imageSmoothingEnabled; ctx.imageSmoothingEnabled = false;
  ctx.drawImage(smk.cv, ox * SMP, 0, gw * SMP, gh * SMP); ctx.imageSmoothingEnabled = sm;
}
const SPARK_COL = [['rgb(255,250,215)', 'rgb(255,214,140)', 'rgb(190,110,50)', 'rgb(90,45,20)'], ['rgb(255,245,170)', 'rgb(255,205,80)', 'rgb(190,120,30)', 'rgb(90,55,10)']];
function drawFx() {
  drawSmoke();
  // v49: sparks are a bright 2 px head and a dimmer pixel trail along where they came from, on the 2 px grid
  ctx.save(); ctx.globalCompositeOperation = 'lighter';
  for (const s of sparks) {
    const a = 1 - s.t / s.life, st = a > 0.6 ? 0 : a > 0.3 ? 1 : 2;
    const tx = -s.vx * 0.018, ty = -s.vy * 0.018, n = Math.min(4, Math.max(1, Math.round(Math.hypot(tx, ty) / 2.5)));
    for (let k = n; k >= 0; k--) {
      const f = k / n, x = Math.floor((s.x + tx * f) / 2) * 2, y = Math.floor((s.y + ty * f) / 2) * 2;
      ctx.fillStyle = SPARK_COL[s.gold ? 1 : 0][Math.min(3, st + (k ? 1 : 0))]; ctx.fillRect(x, y, 2, 2);
    }
  }
  ctx.restore();
}
function updateDust(dt) {
  for (let k = dust.length - 1; k >= 0; k--) {
    const d = dust[k];
    d.t += dt; if (d.t > d.life) { dust.splice(k, 1); continue; }
    d.vy += G * 0.35 * dt; d.vx *= 0.97; d.vy *= 0.97;
    d.x += d.vx * dt; d.y += d.vy * dt;
  }
}

