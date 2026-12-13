"use strict";
// Part of Pickaxe Pit. All js/ files share one global scope, loaded in the order index.html lists them. See CLAUDE.md.
// ---------- the shop: a room to the left of the mine (x < 0), one screen wide ----------
// It has a flat floor level with the mine's, a stone bench, a lava pit beside the bench, and the shopkeeper.
let SW = 0, SC = 0, camX = 0, camTarget = 0;
const shop = { thanksT: 0, keeperBox: { x0: 0, y0: 0, x1: 0, y1: 0 }, bubble: null, floorRow: 0, benchX0: 0, benchX1: 0, benchRow: 0, lavaX0: 0, lavaX1: 0, lavaRow: 0, keeperX: 0, quote: null, quoteT: 0, melt: 0 };
function layoutShop(floorTop) {
  SW = W; SC = Math.ceil(SW / CS);
  const c = (f) => -Math.round(SC * f);
  shop.floorRow = floorTop;
  // the stall: two posts, an awning, and a counter wide enough to set the pouch on (the counter is solid down to the floor)
  shop.stallX0 = c(0.685); shop.stallX1 = c(0.335);
  shop.benchX0 = shop.stallX0; shop.benchX1 = shop.stallX1; shop.benchRow = floorTop - Math.max(6, Math.round(rows * 0.18));
  shop.keeperX = (c(0.585) + 0.5) * CS;
  // the lava cavity: a basin of heaped rock standing on the floor, its mouth open at the top and narrowing down to a
  // pool of lava at the bottom, so you can hold the pouch over it and pour
  // (v39: smaller, and at the left end of the shop, away from the stall)
  shop.lavaX0 = c(0.875); shop.lavaX1 = c(0.765);
  const rimRows = Math.max(6, Math.round(rows * 0.14));
  shop.mouthRow = floorTop - rimRows; shop.lavaRow = floorTop - 3; shop.bowlRow = shop.lavaRow + 2;
  shop.pitL = {}; shop.pitR = {}; shop.outL = {}; shop.outR = {};
  for (let y = shop.mouthRow; y < floorTop; y++) {
    const k = (y - shop.mouthRow) / (shop.bowlRow - shop.mouthRow), w = shop.lavaX1 - shop.lavaX0;
    const l = Math.round(k * w * 0.16 + hash(y, 801) * 1.1), r = Math.round(k * w * 0.13 + hash(y, 802) * 1.1);
    shop.pitL[y] = y < shop.bowlRow ? shop.lavaX0 + l : 0; shop.pitR[y] = y < shop.bowlRow ? shop.lavaX1 - r : 0;
    const t = Math.max(0, Math.min(1, (y - shop.mouthRow) / rimRows)), wall = 2 + Math.round(Math.pow(t, 0.5) * 5 + hash(y, 803) * 1.2);
    shop.outL[y] = shop.lavaX0 + l - wall - (y === shop.mouthRow && hash(1, 804) > 0.5 ? -1 : 0); shop.outR[y] = shop.lavaX1 - r + wall;
  }
  shop.bubbles = []; shop.drops = []; shop.splats = []; shop.bursts = []; shop.popT = 1;
  if (W) buildShopArt();
}
function shopSolid(x, y) {
  if (x < -SC || y < 0 || y >= rows) return true;
  if (y >= shop.floorRow) return true;
  if (y >= shop.mouthRow && x >= shop.outL[y] && x < shop.outR[y]) return !(x >= shop.pitL[y] && x < shop.pitR[y]); // the basin's walls, open in the middle
  if (x >= shop.benchX0 && x < shop.benchX1 && y >= shop.benchRow) return true; // the counter
  return false;
}
// the edges of the world, including the top, act as solid rock so nothing can fly away
const solidCell = (x, y) => x < 0 ? shopSolid(x, y) : (x >= cols || y < 0 || y >= rows) ? true : grid[y * cols + x] !== 0;
const inLava = (x, y) => { const gx = Math.floor(x / CS); return gx >= shop.lavaX0 && gx < shop.lavaX1 && y > (shop.lavaRow - 3) * CS && y < shop.floorRow * CS; }; // the lava, and the lowest ledges of the shaft just above it
const solidPx = (px, py) => solidCell(Math.floor(px / CS), Math.floor(py / CS));
const matAt = (px, py) => { const x = Math.floor(px / CS), y = Math.floor(py / CS); return (x < 0 || y < 0 || x >= cols || y >= rows) ? 9 : grid[y * cols + x]; };

// v68: how soaked each block of the wall is, 0..1 (see wet rock in hazards.js)
let soak = null;
function drawCell(x, y) {
  if (x < 0 || y < 0 || x >= cols || y >= rows) return;
  const i = y * cols + x, m = grid[i];
  wctx.clearRect(x * CS, y * CS, CS, CS);
  if (!m) return;
  if (fogD && fogOn && fogD[i] > fogS) { drawFogCell(x, y, i, m); return; } // v61: past your light
  const base = MAT[m].c, v = (hash(x * 3 + 1, y * 7 + 2) - 0.5) * 16;
  let r = base[0] + v, g = base[1] + v, b = base[2] + v;
  if (m === 3 && hash(x + 9, y + 3) > 0.5) { r = 212 + v; g = 160 + v; b = 70; }
  if (m === 2 && hash(x + 5, y + 1) > 0.88) { r += 26; g += 28; b += 40; } // a few cold glints
  if (m === 5) { const h = hash(x * 5 + 2, y * 3 + 1); if (h > 0.75) { r += 22; g += 12; b += 6; } else if (h < 0.15) { r -= 18; g -= 14; b -= 10; } }
  if (m === 6) { const h = hash(x + 3, y + 8); r = 52 + h * 40; g = 176 + h * 50; b = 122 + h * 40; }
  if (m === 7) { const h = hash(x + 3, y + 8); r = 168 + h * 60; g = 28 + h * 30; b = 48 + h * 30; }
  if (m === 8) [r, g, b] = boneCol(i, m);
  const hzFleck = m === 10 ? (hash(x * 5 + 7, y * 9 + 1) > 0.55 ? [176, 188, 92] : null) : m === 11 ? (hash(x * 5 + 7, y * 9 + 1) > 0.5 ? [150, 192, 226] : null) : null;
  const frac = UNBREAKABLE(m) ? 1 : Math.max(0, hp[i] / maxhp[i]);
  const wl = soak ? soakLv(soak[i]) : 0; // v68: soaked rock goes darker and a little blue
  if (wl) { r -= 8 * wl; g -= 4 * wl; b += 4 * wl; }
  const k = (0.62 + 0.38 * frac) * (1 - 0.32 * depthT(depth)) * (1 - 0.09 * wl);
  const col = (dr, dg, db) => `rgb(${clamp((r + dr) * k, 0, 255) | 0},${clamp((g + dg) * k, 0, 255) | 0},${clamp((b + db) * k, 0, 255) | 0})`;
  // v49: each 8 px block is 4x4 art pixels of 2 px: a flat fill, a lit 2 px rim where it faces open air above or to
  // the left, a shaded rim below and to the right, and a speckle or two, so the wall shares the sack's and rocks' grid
  const X = x * CS, Y = y * CS, up = !solidCell(x, y - 1), lf = !solidCell(x - 1, y), dn = !solidCell(x, y + 1), rt = !solidCell(x + 1, y);
  wctx.fillStyle = col(0, 0, 0); wctx.fillRect(X, Y, CS, CS);
  const h1 = hash(x * 13 + 5, y * 11 + 3), h2 = hash(x * 7 + 1, y * 17 + 9);
  if (m !== 6 && m !== 7) { wctx.fillStyle = col(-14, -14, -12); wctx.fillRect(X + (Math.floor(h1 * 4) << 1), Y + (Math.floor(h2 * 4) << 1), 2, 2);
    if (h1 > 0.55) { wctx.fillStyle = col(12, 10, 8); wctx.fillRect(X + (Math.floor(h2 * 4) << 1), Y + (Math.floor(h1 * 7) % 4 << 1), 2, 2); } }
  else { wctx.fillStyle = col(60, 60, 60); wctx.fillRect(X + 2, Y + 2, 2, 2); } // a facet on emeralds and rubies
  if (hzFleck) { wctx.fillStyle = col(hzFleck[0] - r, hzFleck[1] - g, hzFleck[2] - b); wctx.fillRect(X + (Math.floor(h2 * 3) << 1) + 2, Y + (Math.floor(h1 * 3) << 1), 2, 2); } // v51: the tell
  if (dn) { wctx.fillStyle = col(-28, -28, -26); wctx.fillRect(X, Y + CS - 2, CS, 2); }
  if (rt) { wctx.fillStyle = col(-16, -16, -16); wctx.fillRect(X + CS - 2, Y, 2, CS); }
  if (lf) { wctx.fillStyle = col(18, 15, 10); wctx.fillRect(X, Y, 2, CS); }
  if (up) { wctx.fillStyle = col(34, 29, 21); wctx.fillRect(X, Y, CS, 2); }
  if (frac < 0.8) {
    // v49: the crack is 2 px pixels (a jagged line down the block), like everything else on the grid
    wctx.fillStyle = `rgba(10,6,4,${(0.3 + (1 - frac) * 0.55).toFixed(2)})`;
    const o = Math.floor(hash(x, y + 77) * 4), bx = x * CS, by = y * CS, path = [o, 1 + (o >> 1), 2, frac < 0.5 ? 3 - (o & 1) : -1];
    for (let j = 0; j < 4; j++) if (path[j] >= 0) wctx.fillRect(bx + Math.min(3, path[j]) * 2, by + j * 2, 2, 2);
    if (frac < 0.45) { wctx.fillStyle = 'rgba(255,240,215,.12)'; wctx.fillRect(bx + Math.min(3, path[1]) * 2 + 2, by + 2, 2, 2); }
  }
  if (m === 8 && frac < 0.92) { // v65: bone shows every knock: hairline cracks first, then chips knocked out of its corners
    wctx.fillStyle = `rgba(70,44,24,${(0.45 + (1 - frac) * 0.5).toFixed(2)})`;
    const o = Math.floor(hash(x + 41, y + 9) * 3); for (let j = 0; j < 4; j++) if (j < 2 || frac < 0.7) wctx.fillRect(X + Math.min(3, (o + j) % 4) * 2, Y + j * 2, 2, 2);
    if (frac < 0.6) { const cx = hash(x, y + 5) > 0.5 ? CS - 2 : 0, cy = hash(x + 3, y) > 0.5 ? CS - 2 : 0; wctx.fillStyle = 'rgba(30,20,14,.85)'; wctx.fillRect(X + cx, Y + cy, 2, 2);
      if (frac < 0.45) wctx.fillRect(X + (cx ? cx - 2 : 2), Y + cy, 2, 2); }
  }
  if (wl) { // v68: and glossy: a wet sheen along its open faces and a glint or two
    wctx.fillStyle = `rgba(190,224,255,${(0.12 + 0.1 * wl).toFixed(2)})`;
    if (up) wctx.fillRect(X, Y, CS, 2); if (lf) wctx.fillRect(X, Y, 2, CS);
    wctx.fillStyle = `rgba(225,242,255,${(0.3 + 0.15 * wl).toFixed(2)})`;
    wctx.fillRect(X + (Math.floor(h2 * 3) << 1), Y + 2 + (Math.floor(h1 * 2) << 1), 2, 2);
    if (wl > 1 && h1 > 0.4) wctx.fillRect(X + 4 - (Math.floor(h1 * 2) << 1), Y + (Math.floor(h2 * 2) << 1), 2, 2);
  }
  if (geoAt && geoAt[i] && xraySees(i, 'geode')) fogGeodeMark(X, Y, 1); // v61: x-ray finds the geode inside the stone
}

// ---------- v61: fog of war (you can't see past the outer rock of the wall, and vision upgrades let you) ----------
// fogD[i] = how far block i is from open air, in blocks (straight-line, from the nearest open block). Your light reaches
// fogS blocks in (1.5 with no lamp: the face of the wall and its corners); past that the rock is dark and shows nothing:
// no gold, gems, dark rock, bones, gas or water. Light only ever spreads: dig a block out and everything within fogS of
// it lights up for good (on this wall). X-ray reaches fogX blocks further and shows only some things (see xraySees);
// the ore glass shows gas pockets, and the x-ray goggles water seeps, through the fog anywhere in the wall.
let fogD = null, fogOpen = null, geoAt = null, fogOn = true, fogS = 1.5, fogX = 0, fogAll = false;
const FOG_MAXR = 24;
function fogLevels() {
  fogS = 1.5 + (save.lv.lamp ? lvOf('lamp').S : 0) + 0.5 * rankSum('lamp');
  const xl = save.lv.xray || 0; fogX = xl ? lvOf('xray').X + rankSum('xray') : 0; fogAll = xl >= 4;
  if (depth < FOG_FROM) fogS = 1e9; // v67: the first layers are fully lit, so a new player sees the gold and the first bone
}
const FOG_FROM = 3;
// what the x-ray lets you see in block i
function xraySees(i, kind) {
  if (!fogD) return false;
  if (kind === 'gas') return (save.lv.xray || 0) >= 1;
  if (kind === 'water') return (save.lv.xray || 0) >= 2;
  const xl = save.lv.xray || 0; if (!xl) return false;
  if ((kind === 'bone' || kind === 'geode') && xl < 2) return false;
  return fogAll || fogD[i] <= fogS + fogX;
}
// a whole-wall distance transform (two chamfer passes, steps of 1 and 1.414): run for a new wall or a new lamp
function fogInit() {
  const n = cols * rows;
  if (!fogD || fogD.length !== n) { fogD = new Float32Array(n); fogOpen = new Uint8Array(n); }
  fogLevels();
  const D = fogD, R2 = Math.SQRT2;
  for (let i = 0; i < n; i++) { D[i] = grid[i] ? 1e6 : 0; fogOpen[i] = grid[i] ? 0 : 1; }
  // the left edge of the mine is open air above the floor (the shop is that way)
  for (let y = 0; y < rows; y++) if (!grid[y * cols] && y > 0) D[y * cols] = 0;
  for (let y = 0; y < rows; y++) for (let x = 0; x < cols; x++) { const i = y * cols + x; let d = D[i]; if (!d) continue;
    if (x > 0) d = Math.min(d, D[i - 1] + 1); if (y > 0) { d = Math.min(d, D[i - cols] + 1); if (x > 0) d = Math.min(d, D[i - cols - 1] + R2); if (x < cols - 1) d = Math.min(d, D[i - cols + 1] + R2); } D[i] = d; }
  for (let y = rows - 1; y >= 0; y--) for (let x = cols - 1; x >= 0; x--) { const i = y * cols + x; let d = D[i]; if (!d) continue;
    if (x < cols - 1) d = Math.min(d, D[i + 1] + 1); if (y < rows - 1) { d = Math.min(d, D[i + cols] + 1); if (x < cols - 1) d = Math.min(d, D[i + cols + 1] + R2); if (x > 0) d = Math.min(d, D[i + cols - 1] + R2); } D[i] = d; }
}
// a new upgrade: light the wall again with it and repaint (once, in the shop)
function fogRefresh() { if (!fogD || !wctx) return; fogLevels(); for (let y = 0; y < rows; y++) for (let x = 0; x < cols; x++) drawCell(x, y); dirty.clear(); }
// called with the frame's changed blocks, before they're redrawn: any block that has just opened spreads light round it
function fogStep() {
  if (!fogD || !dirty.size) return;
  const keys = [...dirty], lim = Math.min(FOG_MAXR, Math.ceil(fogS + Math.max(fogAll ? 0 : fogX, 4)) + 1), lim2 = lim * lim;
  for (const key of keys) {
    const x = key % 65536, y = Math.floor(key / 65536); if (x < 0 || y < 0 || x >= cols || y >= rows) continue;
    const i = y * cols + x; if (grid[i] || fogOpen[i]) continue;
    fogOpen[i] = 1; fogD[i] = 0;
    if (geoAt && geoAt[i]) { geoAt[i] = 0; geoFind(x * CS + CS / 2, y * CS + CS / 2); }
    for (let dy = -lim; dy <= lim; dy++) { const yy = y + dy; if (yy < 0 || yy >= rows) continue;
      for (let dx = -lim; dx <= lim; dx++) { const xx = x + dx; if (xx < 0 || xx >= cols) continue;
        const j = yy * cols + xx, o = fogD[j], d2 = dx * dx + dy * dy; if (d2 > lim2 || d2 >= o * o) continue;
        const d = Math.sqrt(d2); fogD[j] = d;
        // repaint only where what you can see has changed: it came into the light, or into x-ray reach
        if ((o > fogS && d <= fogS) || (o > fogS + fogX && d <= fogS + fogX && fogX > 0 && !fogAll) || (d > fogS && fogBand(o) !== fogBand(d))) { dirty.add(yy * 65536 + xx); if (d <= fogS) { dirty.add(yy * 65536 + xx + 1); dirty.add(yy * 65536 + xx - 1); dirty.add((yy + 1) * 65536 + xx); dirty.add((yy - 1) * 65536 + xx); } }
      } }
  }
}
const fogLit = i => !fogD || !fogOn || fogD[i] <= fogS;
// the dark: flat, cold, faintly mottled, so it reads as "can't see in there" and never as dark rock (which is near-black
// and glints). Where it meets lit rock, a dither of 2 px pixels softens the edge of the light. X-ray reach is tinted cool,
// and what the x-ray shows is drawn as a checker of its colour, half there, like a picture through the stone.
// The dark deepens away from the light in four steps, so the lit face fades into the rock instead of stopping at a line.
const FOG_C = [[66, 56, 50], [52, 44, 40], [40, 34, 32], [30, 26, 26]], FOG_XR = [[60, 60, 68], [48, 50, 60], [39, 41, 52], [31, 33, 44]];
const fogBand = d => Math.min(3, Math.max(0, Math.floor(d - fogS)));
function drawFogCell(x, y, i, m) {
  const X = x * CS, Y = y * CS, k = 1 - 0.3 * depthT(depth), xr = fogAll || (fogX > 0 && fogD[i] <= fogS + fogX);
  const v = (hash(x * 3 + 11, y * 5 + 7) - 0.5) * 6, B = (xr ? FOG_XR : FOG_C)[fogBand(fogD[i])];
  const col = (c, d = 0) => `rgb(${clamp((c[0] + v + d) * k, 0, 255) | 0},${clamp((c[1] + v + d) * k, 0, 255) | 0},${clamp((c[2] + v + d) * k, 0, 255) | 0})`;
  wctx.fillStyle = col(B); wctx.fillRect(X, Y, CS, CS);
  // a soft mottle: blotches of 2 px a shade lighter, joined across blocks by noise so it looks like haze, not tiles
  wctx.fillStyle = col(B, 7);
  for (let py = 0; py < 4; py++) for (let px = 0; px < 4; px++) if (vnoise((X + px * 2) * 0.09 + 300, (Y + py * 2) * 0.09) > 0.62) wctx.fillRect(X + px * 2, Y + py * 2, 2, 2);
  // the edge of the light: lit rock next door spills a dither into this block, two art pixels deep
  const lit = (xx, yy) => xx >= 0 && yy >= 0 && xx < cols && yy < rows && grid[yy * cols + xx] && fogD[yy * cols + xx] <= fogS;
  const L = lit(x - 1, y), Rr = lit(x + 1, y), U = lit(x, y - 1), Dn = lit(x, y + 1);
  if (L || Rr || U || Dn) {
    wctx.fillStyle = col([96, 86, 76]);
    for (let py = 0; py < 4; py++) for (let px = 0; px < 4; px++) {
      const e = Math.min(L ? px : 9, Rr ? 3 - px : 9, U ? py : 9, Dn ? 3 - py : 9);
      if (e === 0 ? ((px + py) & 1) === 0 : e === 1 ? ((px + py + y) & 3) === 0 : false) wctx.fillRect(X + px * 2, Y + py * 2, 2, 2);
    }
  }
  // what the x-ray picks out
  let g = null, pat = 1;
  if (m === 3 && hash(x + 9, y + 3) > 0.5 && xraySees(i, 'gold')) g = [212, 160, 70];
  else if (m === 6 && xraySees(i, 'gem')) g = [62, 200, 140];
  else if (m === 7 && xraySees(i, 'gem')) g = [220, 52, 80];
  else if (m === 8 && xraySees(i, 'bone')) { g = BONE; pat = 0; }
  else if (m === 10 && xraySees(i, 'gas')) { g = [176, 188, 92]; pat = 2; }
  else if (m === 11 && xraySees(i, 'water')) { g = [120, 170, 226]; pat = 2; }
  if (g) {
    wctx.fillStyle = `rgba(${g[0]},${g[1]},${g[2]},${pat === 0 ? 0.55 : pat === 2 ? 0.5 : 0.7})`;
    for (let py = 0; py < 4; py++) for (let px = 0; px < 4; px++) {
      const on = pat === 0 ? ((px + py) & 1) === 0 : pat === 2 ? ((px + 2 * py + x + y) % 3) === 0 : ((px + py) & 1) === 0 && !((px === 0 || px === 3) && (py === 0 || py === 3));
      if (on) wctx.fillRect(X + px * 2, Y + py * 2, 2, 2);
    }
  }
  if (geoAt && geoAt[i] && xraySees(i, 'geode')) fogGeodeMark(X, Y, 0);
}
// a geode seen by x-ray: a little ring of violet pixels round a dark core
function fogGeodeMark(X, Y, lit) {
  wctx.fillStyle = lit ? 'rgba(200,150,255,.85)' : 'rgba(186,140,246,.8)';
  for (const [px, py] of [[1, 0], [2, 0], [0, 1], [3, 1], [0, 2], [3, 2], [1, 3], [2, 3]]) wctx.fillRect(X + px * 2, Y + py * 2, 2, 2);
  wctx.fillStyle = 'rgba(30,16,46,.8)'; wctx.fillRect(X + 2, Y + 2, 4, 4);
  wctx.fillStyle = 'rgba(240,220,255,.9)'; wctx.fillRect(X + 2, Y + 2, 2, 2);
}
// v61: geodes sit in the wall now (one or two per wall, in plain stone, never on the face), instead of a 1-in-450 roll
// on every block broken: the same few per wall, but now there's something for the x-ray to find
function placeGeodes(face0, bandX, floorTop) {
  if (!geoAt || geoAt.length !== cols * rows) geoAt = new Uint8Array(cols * rows); else geoAt.fill(0);
  let n = 1 + (Math.random() < 0.5 ? 1 : 0);
  for (let tries = 0; n > 0 && tries < 400; tries++) {
    const x = Math.floor(face0 + 3 + Math.random() * Math.max(1, bandX - face0 - 6)), y = 3 + Math.floor(Math.random() * Math.max(1, floorTop - 4)), i = y * cols + x;
    if (grid[i] !== 1 || geoAt[i]) continue;
    let ok = true; for (let dy = -1; dy <= 1 && ok; dy++) for (let dx = -1; dx <= 1; dx++) if (!grid[i + dy * cols + dx]) { ok = false; break; }
    if (!ok) continue;
    geoAt[i] = 1; n--;
  }
  geoFindsLeft = 0;
}

// ---------- the cave behind everything: chunky pixel rock with real light and shade ----------
// A height field of layered noise is lit from the lamp side and cut into a few flat tones, so it reads like hand-shaded
// pixel art. Stalactites hang from the roof, a few crystals glint in the far wall, and the colours cool from warm brown
// toward violet the deeper you go.
const hx = h => [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16)];
const mixc = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
const rgb = (c, k = 1) => `rgb(${clamp(c[0] * k, 0, 255) | 0},${clamp(c[1] * k, 0, 255) | 0},${clamp(c[2] * k, 0, 255) | 0})`;
const CAVE_WARM = ['#0f0a08', '#1d140e', '#2e2016', '#43301f', '#5c432c', '#7a5c3c', '#9a7a52'].map(hx);
const CAVE_DEEP = ['#0b0a11', '#16131f', '#221d31', '#312945', '#43395c', '#5b4f78', '#786b96'].map(hx);
const CAVE_SHOP = ['#120b07', '#22150d', '#352115', '#4b301d', '#664229', '#855a37', '#a6784b'].map(hx);
// how far down you are, 0 at depth 1 to 1 at depth 13: the cave gets colder and darker all the way
const depthT = d => clamp((d - 1) / 12, 0, 1);
function caveRamp(d) { const t = depthT(d), dim = 1 - 0.55 * t * t - 0.1 * t; return CAVE_WARM.map((c, i) => mixc(c, CAVE_DEEP[i], Math.min(1, t * 1.4)).map(v => v * dim)); }
function crystalCols(d) { return d >= 7 ? ['#9fe8ff', '#c9a2ff', '#ff8aa0'] : d >= 4 ? ['#ff8aa0', '#7dffb8', '#9fe8ff'] : d >= 2 ? ['#7dffb8', '#ffd27a'] : ['#ffd27a', '#ffb46a']; }
function paintCave(b, w, h, o) {
  const B = 4, ramp = o.ramp, lx = o.lamp.x, ly = o.lamp.y, R = Math.max(w, h) * 1.05, sd = o.seed || 0;
  const hf = (x, y) => 0.55 * vnoise(x * 0.0055 + sd, y * 0.0065 + sd) + 0.3 * vnoise(x * 0.017 + 40 + sd, y * 0.02) + 0.15 * vnoise(x * 0.05, y * 0.05 + 70 + sd)
    + Math.sin(y * 0.028 + vnoise(x * 0.004 + sd, 3) * 5) * 0.06;
  for (let y = 0; y < h; y += B) for (let x = 0; x < w; x += B) {
    const z = hf(x, y), dx = hf(x - B, y) - hf(x + B, y), dy = hf(x, y - B) - hf(x, y + B);
    const ddx = x - lx, ddy = y - ly, dist = Math.hypot(ddx, ddy) || 1;
    const facing = (dx * -ddx + dy * -ddy) / dist; // slopes that face the lamp catch its light
    const L = Math.max(0, 1 - dist / R);
    const ridge = 1 - Math.abs(2 * vnoise(x * 0.021 + 7 + sd, y * 0.017 + 3) - 1);
    let v = 0.08 + z * 0.3 + facing * 7 + L * 0.42 - (1 - L) * 0.1;
    if (ridge > 0.95) v -= 0.18; else if (ridge > 0.91) v += 0.06; // cracks, with a lit lip
    v -= Math.max(0, 1 - y / (h * 0.22)) * 0.12;              // the roof is in shadow
    const f = v * 4.2, lvl = clamp(Math.floor(f), 0, 3);
    const dith = (f - lvl) > 0.72 && ((x / B) & 1) && ((y / B) & 1) ? 1 : 0; // a sparse dither between tones
    b.fillStyle = rgb(ramp[lvl + dith]); b.fillRect(x, y, B, B);
  }
  // stalactites: hanging blocks, lit on the lamp side
  for (let k = 0; k < Math.round(w / 46); k++) {
    const cx = Math.floor((hash(k + sd, 11) * w) / B) * B, len = (4 + hash(k, 12 + sd) * 12) | 0, wid = 3 + (hash(k, 13) * 4 | 0);
    for (let j = 0; j < len; j++) { const ww = Math.max(1, Math.round(wid * (1 - j / len))); for (let i = 0; i < ww; i++) {
      const xx = cx + (i - (ww >> 1)) * B, lit = i === 0 ? (xx < lx ? 2 : 0) : i === ww - 1 ? (xx > lx ? 2 : 0) : 1;
      b.fillStyle = rgb(ramp[clamp(lit, 0, 3)], 0.95); b.fillRect(xx, j * B, B, B); } }
  }
  // stalagmites rising behind the floor line
  if (o.floorY) for (let k = 0; k < Math.round(w / 70); k++) {
    const cx = Math.floor((hash(k + 31 + sd, 14) * w) / B) * B, len = (4 + hash(k, 15 + sd) * 12) | 0, wid = 3 + (hash(k, 16) * 3 | 0);
    for (let j = 0; j < len; j++) { const ww = Math.max(1, Math.round(wid * (1 - j / len))); for (let i = 0; i < ww; i++) {
      const xx = cx + (i - (ww >> 1)) * B, lit = i === 0 ? (xx < lx ? 2 : 0) : i === ww - 1 ? (xx > lx ? 2 : 0) : 1;
      b.fillStyle = rgb(ramp[lit], 0.9); b.fillRect(xx, o.floorY - (j + 1) * B, B, B); } }
  }
  // crystals set in the far wall
  const glows = [], cols = o.crystals || [];
  for (let k = 0; cols.length && k < (o.nCrystals || 5); k++) {
    const cx = Math.floor((0.05 + hash(k + sd, 21) * 0.9) * w / B) * B, cy = Math.floor((0.15 + hash(k, 22 + sd) * ((o.floorY || h) / h - 0.25)) * h / B) * B;
    const col = hx(cols[k % cols.length]), n = 2 + (hash(k, 23) * 3 | 0);
    for (let s2 = 0; s2 < n; s2++) {
      const ox = (s2 - n / 2) * B * 1.5 | 0, len = 2 + (hash(k, s2 + 24) * 3 | 0), lean = s2 < n / 2 ? -1 : 1;
      for (let j = 0; j < len; j++) { const xx = cx + ox + (j > len / 2 ? lean * B : 0), yy = cy - j * B;
        b.fillStyle = rgb(col, j === len - 1 ? 1.25 : 0.75); b.fillRect(xx, yy, B, B); b.fillStyle = rgb(col, 0.45); b.fillRect(xx + B - 1, yy, 1, B); }
    }
    glows.push({ x: cx + B / 2, y: cy - B, col, ph: hash(k, 25) * 6, r: 26 + hash(k, 26) * 18 });
  }
  // the lamp itself lights the air a little, and the edges fall away into the dark
  const lg = b.createRadialGradient(lx, ly, 6, lx, ly, R * 0.75); lg.addColorStop(0, o.lampCol || 'rgba(255,190,100,.16)'); lg.addColorStop(1, 'rgba(255,190,100,0)');
  b.fillStyle = lg; b.fillRect(0, 0, w, h);
  const vg = b.createRadialGradient(w / 2, h * 0.55, Math.min(w, h) * 0.3, w / 2, h * 0.55, Math.max(w, h) * 0.75); vg.addColorStop(0, 'rgba(0,0,0,0)'); vg.addColorStop(1, 'rgba(0,0,0,.45)');
  b.fillStyle = vg; b.fillRect(0, 0, w, h);
  return glows;
}
let bgGlows = [];
function buildBg() {
  bgCv = document.createElement('canvas');
  bgCv.width = Math.ceil(W * DPR); bgCv.height = Math.ceil(H * DPR);
  const b = bgCv.getContext('2d');
  b.setTransform(DPR, 0, 0, DPR, 0, 0);
  const fl = rows ? (rows - Math.max(6, Math.round(rows * 0.17))) * CS : H * 0.83;
  const t = depthT(depth);
  bgGlows = paintCave(b, W, H, { ramp: caveRamp(depth), lamp: { x: W * 0.22, y: H * 0.18 }, seed: depth * 13.7, floorY: fl, crystals: crystalCols(depth), nCrystals: 4 + Math.min(8, depth),
    lampCol: `rgba(${255 - t * 120 | 0},${190 - t * 40 | 0},${100 + t * 90 | 0},${0.16 - t * 0.08})` });
  // deeper down, a cold haze pools at the floor and the roof sinks into black
  if (t > 0) { const g = b.createLinearGradient(0, 0, 0, H); g.addColorStop(0, `rgba(2,2,6,${0.55 * t})`); g.addColorStop(0.35, 'rgba(2,2,6,0)'); g.addColorStop(0.8, 'rgba(40,60,110,0)'); g.addColorStop(1, `rgba(40,60,110,${0.22 * t})`); b.fillStyle = g; b.fillRect(0, 0, W, H); }
}
// what moves in the background: crystals breathing light, and dust drifting through the lamp light
function drawBgLive(ox) {
  const q = fxQ(); if (!q) return; // v63: Low skips the glowing crystals and the floating motes
  ctx.save(); ctx.globalCompositeOperation = 'lighter';
  for (const g of bgGlows) { const a = 0.18 + 0.1 * Math.sin(tNow * 1.7 + g.ph); const gr = ctx.createRadialGradient(ox + g.x, g.y, 1, ox + g.x, g.y, g.r);
    gr.addColorStop(0, `rgba(${g.col[0]},${g.col[1]},${g.col[2]},${a})`); gr.addColorStop(1, `rgba(${g.col[0]},${g.col[1]},${g.col[2]},0)`); ctx.fillStyle = gr; ctx.fillRect(ox + g.x - g.r, g.y - g.r, g.r * 2, g.r * 2); }
  for (let i = 0, N = q > 1 ? 40 : 12; i < N; i++) {
    const sp = 6 + hash(i, 41) * 10, x = ((hash(i, 42) * W + tNow * sp) % W), y = (hash(i, 43) * H * 0.8 + Math.sin(tNow * 0.6 + i) * 10 + H * 0.05);
    const a = (0.25 + 0.25 * Math.sin(tNow * 2 + i * 1.7)) * Math.max(0, 1 - Math.hypot(x - W * 0.22, y - H * 0.18) / (W * 0.7));
    if (a > 0.02) { const t = depthT(depth); ctx.fillStyle = `rgba(${255 - t * 120 | 0},${220 - t * 10 | 0},${160 + t * 95 | 0},${a})`; ctx.fillRect(ox + (x | 0), y | 0, 2, 2); }
  }
  ctx.restore();
}

