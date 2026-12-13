"use strict";
// Part of Pickaxe Pit. All js/ files share one global scope, loaded in the order index.html lists them. See CLAUDE.md.
// ---------- contact helpers ----------
const DIRS = [];
for (let k = 0; k < 16; k++) { const a = k / 16 * Math.PI * 2; DIRS.push([Math.cos(a), Math.sin(a)]); }
// shortest way out of solid rock from (x,y)
function pushOut(x, y) {
  for (let d = 1; d <= 16; d += 1) {
    let sx = 0, sy = 0, n = 0, fx = 0, fy = 0;
    for (const [dx, dy] of DIRS) if (!solidPx(x + dx * d, y + dy * d)) { if (!n) { fx = dx; fy = dy; } sx += dx; sy += dy; n++; }
    if (!n) continue;
    let l = Math.hypot(sx, sy), nx = l > 1e-6 ? sx / l : fx, ny = l > 1e-6 ? sy / l : fy;
    let hi = d; while (hi < d + 6 && solidPx(x + nx * hi, y + ny * hi)) hi += 1;
    if (solidPx(x + nx * hi, y + ny * hi)) { nx = fx; ny = fy; hi = d; }
    let lo = 0;
    for (let k = 0; k < 6; k++) { const m = (lo + hi) / 2; if (solidPx(x + nx * m, y + ny * m)) lo = m; else hi = m; }
    return { nx, ny, depth: hi + 0.05 };
  }
  return { nx: 0, ny: -1, depth: 16 };
}
function march(ax, ay, bx, by) {
  const d = Math.hypot(bx - ax, by - ay), n = Math.max(1, Math.ceil(d / 2.5));
  let fx = ax, fy = ay;
  for (let k = 1; k <= n; k++) {
    const t = k / n, x = ax + (bx - ax) * t, y = ay + (by - ay) * t;
    if (solidPx(x, y)) return { fx, fy, sx: x, sy: y };
    fx = x; fy = y;
  }
  return null;
}
function collidePoint(p, bounce, friction) {
  if (!solidPx(p.x, p.y)) return false;
  const vx = p.x - p.px, vy = p.y - p.py;
  let nx = p.x, ny = p.y, hitX = false, hitY = false;
  if (solidPx(nx, p.py)) { nx = p.px; hitX = true; }
  if (solidPx(nx, ny)) { ny = p.py; hitY = true; }
  if (solidPx(nx, ny)) { const o = pushOut(p.x, p.y); nx = p.x + o.nx * o.depth; ny = p.y + o.ny * o.depth; hitX = hitY = true; }
  p.x = nx; p.y = ny;
  p.px = nx - (hitX ? -vx * bounce : vx * friction);
  p.py = ny - (hitY ? -vy * bounce : vy * friction);
  return true;
}

// ---------- pickaxe: a rigid body ----------
// Local coords: a runs along the handle from the grip toward the head, b runs sideways toward the spike.
// The finger is a spring-damper on the grip with a force limit, so the heavy head lags, hangs and drags.
const pick = {
  cx: 0, cy: 0, vx: 0, vy: 0, th: 0, w: 0, m: 5, I: 1, com: { a: 0, b: 0 },
  Lh: 100, Lg: 60, Lb: 40, hw: 36, hf: 12, back: 10, thk: 7,
  held: false, stuck: null, tipPrev: null, cool: 0, contactT: 0, noStick: 0, charge: 0, trail: [], samples: [], tipLoc: null,
  heat: 0, assist: 0, rockT: 0, lastW: 0, swingPeak: 0, fingerDir: 0, fingerSpeed: 0
};
// ---------- tools ----------
// Every tool is the same kind of rigid body, held at its grip (local 0,0). What differs is its shape, weight and what it can break.
const TOOLS = {
  fist:   { name: 'Fists',   price: 0 },
  chisel: { name: 'Chisel',  price: 15 },
  shovel: { name: 'Shovel',  price: 30 },
  pick:   { name: 'Pickaxe', price: 80 },
  drill:  { name: 'Drill', price: 300 },
  vacuum: { name: 'Vacuum', price: 350 }
};
// Upgrade ladders: tools and gear get better in levels, each level changing how it plays. Prices climb steeply;
// deeper rock pays more, so going deeper is how you afford the next level (and the next level is how you go deeper).
const LADDERS = {
  chisel: [
    { name: 'Chisel', price: 15, info: 'Aims itself at the wall. Ram it in: the harder you ram, the more breaks. Stone and gold.' },
    { name: 'Hard chisel', price: 140, em: 2, info: 'A hardened point: it cuts dark rock too.' }],
  gold: [ // off the chisel: more out of gold
    { name: "Prospector's chisel", price: 120, em: 1, info: 'Two chiselled gold blocks in three drop their gold (a plain chisel: under half), and one gem in four splits into two.' },
    { name: "Assayer's chisel", price: 520, ru: 2, info: 'Every chiselled gold block drops its gold, one in three gives two pieces, and every gem splits into two.' }],
  fossil: [ // off the chisel: fossil work
    { name: 'Fine point', price: 90, info: 'A needle-fine chisel point: even a hard ram never chips bone.' },
    { name: 'Field journal', price: 320, em: 1, info: 'The museum pays half again for every skeleton piece you send it.' }],
  shovel: [
    { name: 'Shovel', price: 30, info: 'Scoops up loose rocks on its blade (18). Hold it over the pouch opening and they slide in.' },
    { name: 'Wide shovel', price: 90, info: 'A wider blade that carries 28 rocks.' }],
  pick: [
    { name: 'Pickaxe', price: 80, info: 'Swing it. Spin it a full turn to charge it, then strike. The flat side cracks dark rock when glowing.', mul: 1, spin: 1, col: [[85, 92, 98], [170, 178, 186], [110, 118, 124]] },
    { name: 'Iron pick', price: 260, em: 2, info: 'Hits 40% harder.', mul: 1.4, spin: 1, col: [[62, 64, 70], [138, 142, 150], [86, 90, 96]] },
    { name: 'Steel pick', price: 650, ru: 2, info: 'Hits 80% harder and charges in three quarters of a turn.', mul: 1.8, spin: 0.75, col: [[78, 94, 116], [196, 214, 232], [112, 130, 152]] },
    { name: 'Diamond pick', price: 1500, em: 4, ru: 4, info: 'Hits 2.4 times harder and charges in half a turn.', mul: 2.4, spin: 0.5, col: [[40, 120, 140], [170, 245, 255], [80, 175, 195]] },
    { name: 'Obsidian pick', price: 3200, em: 6, ru: 6, info: 'Hits 3 times harder and charges in under half a turn.', mul: 3, spin: 0.4, col: [[26, 18, 34], [132, 98, 176], [62, 44, 84]] }],
  // v46: the pouch keeps pace with the rest of the game. Early levels just hold more; later ones change WHAT takes up the
  // room, so a late trip is mostly gold and gems instead of 1-coin stone. Every level also packs its load a little tighter
  // (pack = rock size inside), so a 100-rock sack is about the size the old 60-rock one was instead of a blob off the screen.
  pouch: [
    { name: 'Pouch', price: 0, info: 'A cloth drawstring pouch. Room for 40 rocks.', cap: 40, pack: 1 },
    { name: 'Big pouch', price: 70, info: 'Room for 50 rocks.', cap: 50, pack: 1 },
    { name: 'Leather sack', price: 260, ru: 1, info: 'Room for 60, and a gem pocket stitched on the side: emeralds and rubies go in there, take no room and never pour out.', cap: 60, pack: 0.95, pocket: true },
    { name: 'Sifting sack', price: 650, em: 3, ru: 2, info: 'Room for 72, with a wire-mesh bottom: carry it by the neck and shake it, and plain stone falls out through the mesh. Gold, gems and dark rock stay in.', cap: 72, pack: 0.9, pocket: true, sift: 1 },
    { name: 'Hauling sack', price: 1500, em: 4, ru: 4, info: 'Room for 86, in stiff riveted canvas that keeps its shape when full, and gold nuggets lie flat: each one takes only half a space.', cap: 86, pack: 0.84, pocket: true, sift: 1, half: true, stiff: 0.45 },
    { name: 'Ore sack', price: 3200, em: 6, ru: 6, info: 'Room for 100, and a coarser mesh: shaking it sifts out dark rock too, so only gold and gems ride home.', cap: 100, pack: 0.78, pocket: true, sift: 2, half: true, stiff: 0.35 }],
  sorter: [ // off the pouch: the sorting chore done for you
    { name: 'Sorting machine', price: 380, em: 1, info: 'A clanking sorter beside the stall. Every sale gets +20%, more than a clean table pays, and it fills buyers\' orders without the table.' },
    { name: 'Steam sorter', price: 1100, ru: 2, info: 'Faster and finer: +25% on every sale.' }],
  trade: [ // off the root: the golem pays more
    { name: 'Haggler', price: 150, info: 'The trader pays 5% more for everything you sell.', pct: 5 },
    { name: 'Silver tongue', price: 600, em: 2, info: 'He pays 10% more.', pct: 10 },
    { name: 'Golden tongue', price: 1800, ru: 3, info: 'He pays 15% more.', pct: 15 }],
  luck: [ // off the pick: more cracks
    { name: 'Lucky strike', price: 200, info: 'Pick strikes start cracks twice as often.', m: 2 },
    { name: 'Fault finder', price: 750, em: 2, info: 'Cracks start three times as often: you can feel the faults in the rock.', m: 3 }],
  // v45: off the iron pick. Bores through dark rock, but it overheats (heat = how fast it warms, cool = how fast it cools)
  drill: [
    { name: 'Hand drill', price: 300, em: 2, info: 'Push it into rock and it bores straight in, dark rock too. Twist a second finger to turn it, like the chisel. It heats up, fastest in dark rock: it slows near the red line, and at the top it seizes until it cools.', speed: 1, heat: 1, cool: 1 },
    { name: 'Water-cooled drill', price: 750, em: 2, ru: 1, info: 'A water jacket round the motor: heats up 40% slower and cools twice as fast (it hisses steam when warm).', speed: 1, heat: 0.6, cool: 2 },
    { name: 'Diamond-tipped drill', price: 1600, em: 3, ru: 3, info: 'A diamond bit: bores 60% faster and runs cooler still.', speed: 1.6, heat: 0.5, cool: 2.3 }],
  // v45: off the wide shovel. A nozzle on a hose into the pouch
  vacuum: [
    { name: 'Rock vacuum', price: 350, em: 1, info: 'A nozzle on a hose that runs into the pouch. Hold it near loose rocks or water and it sucks them up. Its draught also pulls loose gold and gems near the pouch in by themselves.', R: 70, pow: 1, mag: 60, wat: 1 },
    { name: 'Turbo vacuum', price: 900, ru: 1, info: 'Sucks much harder, from further away, drains water twice as fast, and pulls gold and gems into the pouch from further.', R: 105, pow: 1.8, mag: 90, wat: 2 },
    { name: 'Storm vacuum', price: 1800, em: 3, ru: 2, info: 'The strongest pull: drains a flooded pit in seconds, and gold and gems roll into the pouch from twice as far.', R: 125, pow: 2, mag: 120, wat: 3.5 }],
  // v67: water stays in the pit until it's pumped out (or vacuumed). rate = blocks of water a second
  pump: [
    { name: 'Hand pump', price: 100, info: 'A pump by the pouch with a hose down into the pit: it drains standing water, about two blocks a second.', rate: 2 },
    { name: 'Steam pump', price: 280, em: 1, info: 'Drains water three times as fast.', rate: 6 }],
  // v61: fog of war. Your light only reaches the outer rock; each lamp lights further in (S = extra blocks of light)
  lamp: [
    { name: 'Tallow candle', price: 25, info: 'A candle stub on your helmet. Your light reaches one block further into the rock.', S: 1 },
    { name: 'Oil lantern', price: 80, info: 'Lights two blocks further in than bare eyes.', S: 2 },
    { name: 'Carbide lamp', price: 220, em: 1, info: 'A hissing white flame: three blocks further in.', S: 3 },
    { name: 'Helmet lamp', price: 520, ru: 1, info: 'A lamp with a polished reflector: four and a half blocks further in.', S: 4.5 },
    { name: 'Arc lamp', price: 1200, em: 2, ru: 2, info: 'A crackling arc light: six blocks further in. Little stays hidden near the face.', S: 6 }],
  // off the lantern: see some things through the dark (X = blocks past your light)
  xray: [
    { name: 'Ore glass', price: 300, em: 1, info: 'A tinted lens: gold and gems show through 3 blocks of the dark past your light, and gas pockets show anywhere in the wall.', X: 3 },
    { name: 'X-ray goggles', price: 700, em: 2, info: 'Sees 5 blocks past your light, and now bones and geodes inside the rock too, even in rock you can see. Water seeps show anywhere in the wall.', X: 5 },
    { name: 'Deep goggles', price: 1500, ru: 2, info: 'Sees 9 blocks past your light.', X: 9 },
    { name: "Seer's lens", price: 3000, em: 4, ru: 4, info: 'Sees right through the whole wall: every gold block, gem, bone and geode in it.', X: 99 }],
  belt: [
    { name: 'Dynamite belt', price: 0, info: 'Carries 3 sticks.', slots: 3, R: 88 },
    { name: 'Bigger belt', price: 160, em: 1, info: 'Carries 4 sticks, and blasts are wider.', slots: 4, R: 100 },
    { name: 'Bandolier', price: 450, ru: 2, info: 'Carries 5 sticks, and blasts are wider still.', slots: 5, R: 115 },
    { name: 'Demolition belt', price: 900, em: 2, ru: 3, info: 'Carries 6 sticks, with the widest blasts.', slots: 6, R: 132 }]
};
const save = { coins: 0, owned: ['fist'], tool: 'fist', lv: {} };
const tree = { rings: [], flash: 0, punch: 0, banner: null, open: false, cx: 0, cy: 0, vx: 0, vy: 0, zoom: 1, sel: 'root', drag: null, glide: null, hold: null, fx: [], parts: [], pop: {}, shake: 0, nodes: [], cv: null, ctx: null, raf: 0 };
const DYN_PRICE = 35, STICK_L = 30, FUSE_L = 11, MATCH_L = 18, FUSE_TIME = 3;
// ---------- v43: pixel-art tools ----------
// Each tool is a small pixel sprite (1 art pixel = TAP world px), shaded like the stall, sorting table and geode art: a dark
// outline, a lit top edge, a shadowed bottom edge. Every frame the sprite is turned by nearest-neighbour sampling onto a
// grid that stays square to the screen, so the pixels never tilt with the tool.
const TAP = 2;
function sprNew(x0, y0, x1, y1) { const w = x1 - x0 + 1, h = y1 - y0 + 1; return { w, h, ox: -x0, oy: -y0, d: new Uint8ClampedArray(w * h * 4), part: new Int16Array(w * h).fill(-1), np: 0 }; }
function sprSet(S, x, y, col, a = 255) { const X = x + S.ox, Y = y + S.oy; if (X < 0 || Y < 0 || X >= S.w || Y >= S.h) return; const i = (Y * S.w + X) * 4; S.d[i] = col[0]; S.d[i + 1] = col[1]; S.d[i + 2] = col[2]; S.d[i + 3] = a; }
// fill a shape (inside(x, y) tests a pixel's centre) and shade it: outline, lit top/left edge, shadowed bottom/right edge
function sprShape(S, x0, y0, x1, y1, inside, ramp, o = {}) {
  const id = S.np++, ins = (x, y) => x >= x0 && x <= x1 && y >= y0 && y <= y1 && inside(x + 0.5, y + 0.5);
  const out = o.ol || mixc(ramp[0], [12, 8, 6], 0.6);
  for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
    if (!ins(x, y)) continue;
    let col;
    if (!ins(x - 1, y) || !ins(x + 1, y) || !ins(x, y - 1) || !ins(x, y + 1)) col = out;
    else if (!ins(x, y - 2) || !ins(x - 2, y)) col = ramp[2];
    else if (!ins(x, y + 2) || !ins(x + 2, y)) col = ramp[0];
    else col = ramp[1];
    if (o.tex) col = o.tex(x, y, col) || col;
    sprSet(S, x, y, col); const X = x + S.ox, Y = y + S.oy; if (X >= 0 && Y >= 0 && X < S.w && Y < S.h) S.part[Y * S.w + X] = id;
  }
  return id;
}
const sprRect = (S, x0, y0, x1, y1, ramp, o) => sprShape(S, x0, y0, x1, y1, () => true, ramp, o);
function sprPoly(S, pts, ramp, o) {
  let x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9; for (const [x, y] of pts) { x0 = Math.min(x0, x); y0 = Math.min(y0, y); x1 = Math.max(x1, x); y1 = Math.max(y1, y); }
  const P = pts.map(([x, y]) => ({ x, y }));
  return sprShape(S, Math.floor(x0), Math.floor(y0), Math.ceil(x1), Math.ceil(y1), (x, y) => inPoly(P, x, y), ramp, o);
}
const qbez = (a, c, b, n = 8) => { const r = []; for (let k = 0; k <= n; k++) { const t = k / n, u = 1 - t; r.push([u * u * a[0] + 2 * u * t * c[0] + t * t * b[0], u * u * a[1] + 2 * u * t * c[1] + t * t * b[1]]); } return r; };
const TWOOD = [[92, 58, 32], [146, 96, 54], [198, 142, 86]], TWOOD_OL = [42, 25, 15];
const STEEL = [[78, 86, 94], [142, 152, 160], [205, 212, 218]], STEEL_OL = [27, 30, 33];
const grain = (x, y, c) => hash(x >> 1, y * 7 + 3) > 0.8 ? mixc(c, [40, 24, 12], 0.25) : null;
// the buffer a sprite is turned into
const sprBuf = { cv: null, c: null, img: null, w: 0, h: 0 };
// turn a sprite into sprBuf (square to the screen) and say where it goes; mask: only its glass pixels, solid white
function sprRaster(S, gx, gy, th, ap, mask) {
  const cs = Math.cos(th), sn = Math.sin(th);
  let mx0 = 1e9, my0 = 1e9, mx1 = -1e9, my1 = -1e9;
  for (const [lx, ly] of [[-S.ox, -S.oy], [S.w - S.ox, -S.oy], [-S.ox, S.h - S.oy], [S.w - S.ox, S.h - S.oy]]) { const x = gx + (lx * cs - ly * sn) * ap, y = gy + (lx * sn + ly * cs) * ap; mx0 = Math.min(mx0, x); my0 = Math.min(my0, y); mx1 = Math.max(mx1, x); my1 = Math.max(my1, y); }
  const bx0 = Math.floor(mx0 / ap), by0 = Math.floor(my0 / ap), bw = Math.ceil(mx1 / ap) - bx0 + 1, bh = Math.ceil(my1 / ap) - by0 + 1;
  if (bw > 400 || bh > 400) return null;
  const B = sprBuf; if (!B.cv) { B.cv = document.createElement('canvas'); B.c = B.cv.getContext('2d'); }
  if (bw > B.w || bh > B.h) { B.w = Math.max(B.w, bw); B.h = Math.max(B.h, bh); B.cv.width = B.w; B.cv.height = B.h; B.img = B.c.createImageData(B.w, B.h); }
  const D = B.img.data, Wd = B.w; D.fill(0, 0, Wd * bh * 4);
  for (let j = 0; j < bh; j++) { const Y = (by0 + j + 0.5) * ap - gy;
    for (let i = 0; i < bw; i++) { const X = (bx0 + i + 0.5) * ap - gx, sx = Math.floor((X * cs + Y * sn) / ap + S.ox), sy = Math.floor((-X * sn + Y * cs) / ap + S.oy);
      if (sx < 0 || sy < 0 || sx >= S.w || sy >= S.h) continue; const di = (j * Wd + i) * 4;
      if (mask) { if (!S.glass || !S.glass[sy * S.w + sx]) continue; D[di] = D[di + 1] = D[di + 2] = D[di + 3] = 255; continue; }
      const si = (sy * S.w + sx) * 4; if (!S.d[si + 3]) continue;
      D[di] = S.d[si]; D[di + 1] = S.d[si + 1]; D[di + 2] = S.d[si + 2]; D[di + 3] = S.d[si + 3]; } }
  B.c.putImageData(B.img, 0, 0, 0, 0, bw, bh);
  return { bx0, by0, bw, bh };
}
function drawSprite(c, S, gx, gy, th, ap = TAP, alpha = 1) {
  const r = sprRaster(S, gx, gy, th, ap); if (!r) return;
  const B = sprBuf, sm = c.imageSmoothingEnabled; c.imageSmoothingEnabled = false; const ga = c.globalAlpha; c.globalAlpha = ga * alpha;
  c.drawImage(B.cv, 0, 0, r.bw, r.bh, r.bx0 * ap, r.by0 * ap, r.bw * ap, r.bh * ap); c.imageSmoothingEnabled = sm; c.globalAlpha = ga;
}
// v64: the clear-glass pick. What's behind the head is copied from the frame drawn so far, magnified a little and
// rippled row by row (like looking through a lens of real glass), then cut to the head's shape; the sprite's pale
// rim and highlights go over it.
const glassBuf = { cv: null, c: null };
function drawGlassUnder(S, gx, gy, th) {
  const r = sprRaster(S, gx, gy, th, TAP, true); if (!r) return;
  const ap = TAP, X = r.bx0 * ap, Y = r.by0 * ap, w = r.bw * ap, h = r.bh * ap, G = glassBuf;
  if (!G.cv) { G.cv = document.createElement('canvas'); G.c = G.cv.getContext('2d'); }
  if (G.cv.width < w || G.cv.height < h) { G.cv.width = Math.max(G.cv.width, w); G.cv.height = Math.max(G.cv.height, h); }
  const g = G.c, m = ctx.getTransform(), src = ctx.canvas, mag = 0.78, cx = X + w / 2, cy = Y + h / 2;
  g.globalCompositeOperation = 'copy'; g.clearRect(0, 0, w, h); g.globalCompositeOperation = 'source-over'; g.imageSmoothingEnabled = true;
  for (let y = 0; y < h; y += 2) {
    const wy = Y + y, off = Math.sin(wy * 0.16 + tNow * 1.4) * 2.2 + Math.sin(wy * 0.05 - tNow * 0.7) * 1.5;
    const sx = cx + (X - cx) * mag + off, sy = cy + (wy - cy) * mag;
    const dx = m.a * sx + m.e, dy = m.d * sy + m.f, dw = m.a * w * mag, dh = Math.max(1, m.d * 2 * mag);
    if (dx + dw <= 0 || dy + dh <= 0 || dx >= src.width || dy >= src.height) continue;
    g.drawImage(src, dx, dy, dw, dh, 0, y, w, 2);
  }
  g.globalCompositeOperation = 'destination-in'; g.imageSmoothingEnabled = false; g.drawImage(sprBuf.cv, 0, 0, r.bw, r.bh, 0, 0, w, h);
  g.globalCompositeOperation = 'source-over';
  g.fillStyle = 'rgba(200,236,255,0.10)'; g.globalCompositeOperation = 'source-atop'; g.fillRect(0, 0, w, h); g.globalCompositeOperation = 'source-over'; // a faint cool tint
  const sm = ctx.imageSmoothingEnabled; ctx.imageSmoothingEnabled = false; ctx.drawImage(G.cv, 0, 0, w, h, X, Y, w, h); ctx.imageSmoothingEnabled = sm;
}
// a sprite as a plain canvas (for the belt icons)
function sprCanvas(S) { if (S.cv) return S.cv; const cv = document.createElement('canvas'); cv.width = S.w; cv.height = S.h; const id = cv.getContext('2d').createImageData(S.w, S.h); id.data.set(S.d); cv.getContext('2d').putImageData(id, 0, 0); return S.cv = cv; }
const sprCache = new Map();
function sprGet(key, make) { let S = sprCache.get(key); if (!S) { if (sprCache.size > 200) sprCache.clear(); S = make(); sprCache.set(key, S); } return S; }
// the pickaxe: a wooden haft with a leather grip, the steel head with its curved point and flat poll
function sprPick(head, hl, sh = -1, glass = false) {
  const p = pick, Lg = p.Lg / TAP, thk = p.thk / TAP, hf = p.hf / TAP, tx = (p.Lg - p.back) / TAP, ty = p.hw / TAP, Lb = p.Lb / TAP;
  const S = sprNew(-Math.ceil(Lb) - 2, -Math.ceil(hf) - 2, Math.ceil(Lg + thk * 1.6) + 2, Math.ceil(ty) + 2);
  sprRect(S, -Math.round(Lb), -2, Math.round(Lg + 2), 2, TWOOD, { ol: TWOOD_OL, tex: grain });
  sprRect(S, -Math.round(Lb) - 1, -2, -Math.round(Lb) + 1, 2, [[60, 64, 70], [100, 106, 112], [150, 156, 162]], { ol: STEEL_OL }); // a butt cap
  sprRect(S, -5, -2, 5, 2, [[52, 30, 18], [90, 56, 32], [128, 86, 54]], { ol: [30, 18, 10], tex: (x, y, c) => (x + y + 99) % 3 === 0 ? mixc(c, [20, 10, 6], 0.45) : null }); // grip wrap
  const ramp = [head[0], head[2], head[1]].map(c => hl ? mixc(c, [255, 246, 214], hl) : c);
  const right = qbez([Lg + thk + 0.5, 0], [Lg + thk * 1.4, ty * 0.62], [tx, ty]), left = qbez([tx, ty], [Lg - thk * 1.2, ty * 0.5], [Lg - thk - 0.5, 0]);
  const pts = [[Lg - thk - 0.5, -hf + 1], [Lg - thk - 1.2, -hf], [Lg + thk + 1.2, -hf], [Lg + thk + 0.5, -hf + 1], ...right, ...left];
  const hid = sprPoly(S, pts, ramp, { ol: STEEL_OL });
  for (let x = Math.floor(Lg - thk); x <= Math.ceil(Lg + thk); x++) { const X = x + S.ox, Y = 2 + S.oy; if (S.d[(Y * S.w + X) * 4 + 3]) sprSet(S, x, 2, mixc(ramp[0], [0, 0, 0], 0.35)); } // the eye band
  // v64: the head's pixels, from the poll at the top to the point, as 0..1 along a diagonal (for the shine)
  let u0 = 1e9, u1 = -1e9; const U = (X, Y) => (X - S.ox) * 0.8 + (Y - S.oy);
  for (let Y = 0; Y < S.h; Y++) for (let X = 0; X < S.w; X++) if (S.part[Y * S.w + X] === hid) { const u = U(X, Y); u0 = Math.min(u0, u); u1 = Math.max(u1, u); }
  if (glass) { // clear glass: only the rim and the lit edges stay; the inside is see-through (drawGlassUnder fills it)
    S.glass = new Uint8Array(S.w * S.h); const same = (i, c) => S.d[i] === c[0] && S.d[i + 1] === c[1] && S.d[i + 2] === c[2];
    for (let k = 0; k < S.w * S.h; k++) { if (S.part[k] !== hid) continue; const i = k * 4; S.glass[k] = 1;
      if (same(i, STEEL_OL)) { S.d[i] = 176; S.d[i + 1] = 214; S.d[i + 2] = 232; S.d[i + 3] = 235; }
      else if (same(i, ramp[2])) { S.d[i] = 255; S.d[i + 1] = 255; S.d[i + 2] = 255; S.d[i + 3] = 190; }
      else if (same(i, ramp[0])) { S.d[i] = 150; S.d[i + 1] = 196; S.d[i + 2] = 224; S.d[i + 3] = 110; }
      else { S.d[i] = 214; S.d[i + 1] = 240; S.d[i + 2] = 255; S.d[i + 3] = (hash(k, 7) > 0.93 ? 120 : 0); } } }
  if (sh >= 0) { // a band of light that sweeps across the head
    const c0 = u0 + (u1 - u0 + 8) * sh - 4;
    for (let k = 0; k < S.w * S.h; k++) { if (S.part[k] !== hid) continue; const d = Math.abs(U(k % S.w, (k / S.w) | 0) - c0); if (d > 2.2) continue;
      const i = k * 4, t = d < 1 ? 0.75 : 0.4, c = mixc([S.d[i], S.d[i + 1], S.d[i + 2]], [255, 252, 230], t); S.d[i] = c[0]; S.d[i + 1] = c[1]; S.d[i + 2] = c[2]; if (glass) S.d[i + 3] = Math.max(S.d[i + 3], 210); } }
  return S;
}
function sprChisel(L) {
  const S = sprNew(-7, -5, L + 2, 4), st = [[96, 104, 112], [150, 160, 168], [212, 218, 224]];
  sprRect(S, -3, -2, L - 6, 1, st, { ol: STEEL_OL });
  sprPoly(S, [[L - 7, -2], [L + 1.2, -0.2], [L + 1.2, 0.4], [L - 7, 2]], [[150, 158, 166], [190, 198, 204], [236, 240, 244]], { ol: STEEL_OL });
  sprRect(S, -2, -3, Math.round(L * 0.34), 2, [[74, 56, 38], [114, 88, 60], [156, 124, 86]], { ol: [36, 26, 16], tex: (x, y, c) => (x + 99) % 4 === 0 && y > -3 && y < 2 ? mixc(c, [30, 20, 10], 0.3) : null });
  sprRect(S, -6, -4, -3, 3, [[66, 72, 78], [108, 116, 122], [160, 168, 174]], { ol: STEEL_OL });
  return S;
}
function sprShovel(Ls, b0, b1, sieve) {
  const T = Math.round(-0.22 * Ls / TAP), B0 = Math.round(b0 / TAP), B1 = Math.round(b1 / TAP);
  const S = sprNew(T - 2, -5, B1 + 4, 5);
  sprRect(S, T, -2, B0, 1, TWOOD, { ol: TWOOD_OL, tex: grain });
  sprRect(S, T - 1, -4, T + 1, 3, TWOOD, { ol: TWOOD_OL });
  sprRect(S, B0 - 4, -2, B0 - 1, 1, [[70, 76, 82], [112, 120, 126], [170, 178, 184]], { ol: STEEL_OL });
  sprPoly(S, [[B0 - 2, -2.6], [B1, -3.6], [B1 + 2.2, 0], [B1, 3.6], [B0 - 2, 2.6]], STEEL, { ol: STEEL_OL,
    tex: sieve ? (x, y, c) => (x % 2 === 0 && (y + 99) % 2 === 0) ? [24, 18, 14] : null : (x, y, c) => (x === B0 + 1 ? mixc(c, [0, 0, 0], 0.2) : null) });
  return S;
}
// v45: the drill: a yellow motor body over a black pistol grip, a steel chuck, and a fluted bit that turns (ph) and glows
// as it heats (hq). flip draws it upside down, so the grip always hangs below when it points left.
function sprDrill(L, hq, flip, ph = 0) {
  const La = Math.round(L / TAP), f = flip ? -1 : 1, S = sprNew(-13, -12, La + 2, 12), Y = (y0, y1) => f > 0 ? [y0, y1] : [-y1, -y0];
  const rub = [[30, 30, 34], [54, 54, 60], [88, 88, 96]], yel = [[176, 120, 20], [232, 172, 40], [255, 218, 110]];
  sprPoly(S, [[-5, 1 * f], [1, 1 * f], [0, 11 * f], [-6, 11 * f]], rub, { ol: [12, 12, 14] }); // the grip
  { const [a, b] = Y(2, 4); sprRect(S, 1, a, 2, b, [[120, 30, 20], [190, 50, 30], [240, 110, 80]], { ol: [50, 12, 8] }); } // the trigger
  { const [a, b] = Y(-7, 1); sprRect(S, -10, a, Math.round(La * 0.42), b, yel, { ol: [70, 44, 8], tex: (x, y) => x > -7 && x < 4 && x % 2 === 0 && Math.abs(y + 3 * f) <= 2 ? [70, 48, 12] : null }); } // the motor
  { const [a, b] = Y(-6, 0); sprRect(S, -13, a, -10, b, rub, { ol: [12, 12, 14] }); } // the back cap
  sprRect(S, Math.round(La * 0.42), -2, Math.round(La * 0.55), 2, STEEL, { ol: STEEL_OL }); // the chuck
  const hot = c => hq > 0.25 ? mixc(c, hq > 0.7 ? [255, 150, 60] : [220, 70, 30], Math.min(1, (hq - 0.25) * 1.5)) : c;
  const bit = [[96, 104, 112], [160, 168, 176], [222, 228, 234]].map(hot);
  sprPoly(S, [[Math.round(La * 0.55), -1.6], [La - 2, -1.6], [La + 1, 0], [La - 2, 1.6], [Math.round(La * 0.55), 1.6]], bit, { ol: hot(STEEL_OL), tex: (x, y, c) => (x + y * f + ph + 99) % 3 === 0 ? mixc(c, [20, 20, 24], 0.45) : null });
  return S;
}
// v45: the vacuum: a rubber grip (where the hose goes in), a long tube, a flared brass nozzle
function sprVacuum(L) {
  const La = Math.round(L / TAP), S = sprNew(-8, -7, La + 2, 7);
  sprRect(S, -7, -3, -4, 3, [[70, 76, 82], [112, 120, 126], [170, 178, 184]], { ol: STEEL_OL }); // the hose cuff
  sprRect(S, -4, -3, 3, 3, [[30, 30, 34], [54, 54, 60], [88, 88, 96]], { ol: [12, 12, 14], tex: (x) => x % 2 === 0 ? [24, 24, 28] : null }); // the grip
  sprRect(S, 3, -2, La - 7, 2, [[40, 90, 84], [74, 142, 132], [150, 212, 200]], { ol: [16, 36, 32] }); // the tube
  sprPoly(S, [[La - 8, -2.5], [La, -6], [La + 1.5, -6], [La + 1.5, 6], [La, 6], [La - 8, 2.5]], [[150, 100, 30], [210, 160, 60], [250, 214, 120]], { ol: [60, 38, 10] }); // the nozzle
  for (let y = -5; y <= 5; y++) sprSet(S, La + 1, y, [14, 10, 8]);
  return S;
}
const FIST_MAP = ['....ooooooo...', '..oowvwlllloo.', '.owvwvwlmlmllo', '.owvwvwlllllmo', '.owvwvwlmlmllo', '.owvwvwlllllmo', '.owvwvwlmlmllo', '.owvwvwllllldo', '..oowvwddddoo.', '....ooooooo...'];
function sprFist() {
  const S = sprNew(-7, -5, 6, 4), C = { o: [40, 26, 16], l: [217, 176, 126], m: [156, 111, 69], d: [109, 74, 44], w: [128, 90, 56], v: [80, 54, 32] };
  FIST_MAP.forEach((row, y) => [...row].forEach((ch, x) => { if (C[ch]) sprSet(S, x - 7, y - 5, C[ch]); }));
  return S;
}
function sprStick() {
  const L = Math.round(STICK_L / TAP), S = sprNew(0, -2, L, 2);
  sprRect(S, 0, -2, L, 2, [[122, 21, 16], [184, 35, 28], [236, 92, 72]], { ol: [64, 12, 8] });
  sprRect(S, Math.round(L * 0.38), -2, Math.round(L * 0.38) + 3, 2, [[176, 160, 134], [226, 214, 190], [250, 244, 230]], { ol: [64, 12, 8] });
  return S;
}
const dyn = { mode: null, stick: null, match: null, blasts: [] }; // mode: null | 'stick' | 'match'
// v62: saves are read defensively. Keys that could change how objects work (__proto__ and friends) are dropped, a save
// that won't parse falls back to the copy kept from the last good start, and numbers that came back broken are put right.
var wiping = false; // set while "Reset everything" / "Delete my save" reloads, so nothing writes the save back on the way out
const SAVE_KEY = 'pickaxe-pit-save', SAVE_BAK = 'pickaxe-pit-save-bak';
function readSave(k) {
  try { const t = localStorage.getItem(k); if (!t) return null;
    const d = JSON.parse(t, (key, v) => key === '__proto__' || key === 'constructor' || key === 'prototype' ? undefined : v);
    return d && typeof d === 'object' && !Array.isArray(d) && Array.isArray(d.owned) ? { d, t } : null; } catch (e) { return null; }
}
{ const main = readSave(SAVE_KEY), got = main || readSave(SAVE_BAK);
  if (got) Object.assign(save, got.d);
  if (main) { try { localStorage.setItem(SAVE_BAK, main.t); } catch (e) { } } // the last save that loaded fine
  const num = (v, lo, hi) => Number.isFinite(+v) ? Math.min(hi, Math.max(lo, Math.round(+v))) : lo;
  save.coins = num(save.coins, 0, 1e12); save.emeralds = num(save.emeralds, 0, 1e9); save.rubies = num(save.rubies, 0, 1e9);
  save.dynamite = num(save.dynamite, 0, 1e6); save.depth = num(save.depth || 1, 1, 9999);
  save.owned = save.owned.filter(k => typeof k === 'string'); if (!save.owned.includes('fist')) save.owned.unshift('fist');
  if (typeof save.tool !== 'string' || !save.owned.includes(save.tool)) save.tool = save.owned.includes('sieve') ? 'shovel' : 'fist';
  for (const k of ['lv', 'rk', 'bones', 'boneDone']) if (save[k] !== undefined && (typeof save[k] !== 'object' || save[k] === null || Array.isArray(save[k]))) delete save[k];
  for (const k of ['boneNew', 'boneOrder']) if (save[k] !== undefined && !Array.isArray(save[k])) delete save[k]; }
// levels: 0 = don't have it yet. Older saves: owning a tool means level 1; the old separate sieve becomes the shovel's sieve level.
save.lv = Object.assign({ chisel: save.owned.includes('chisel') ? 1 : 0, shovel: save.owned.includes('shovel') ? 1 : 0, pick: save.owned.includes('pick') ? 1 : 0, pouch: 1, belt: 1, gold: 0, fossil: 0, magnet: 0, sorter: 0, trade: 0, luck: 0, drill: 0, vacuum: 0, lamp: 0, xray: 0, senses: 0, pump: 0 }, save.lv || {});
if (save.owned.includes('sieve')) { save.lv.shovel = 3; if (!save.owned.includes('shovel')) save.owned.push('shovel'); save.owned = save.owned.filter(k => k !== 'sieve'); if (save.tool === 'sieve') save.tool = 'shovel'; }
// v67: the sieve (shovel level 3), the magnet and the canary/dowsing rod are gone: sifting is the sacks' job, the
// magnet's pull is part of the vacuum, and the x-ray shows gas and water. Whatever was paid for them is paid back once.
if (!save.v67) {
  const OLD = { 'shovel:3': { price: 240, ru: 1 }, 'magnet:1': { price: 200, em: 1 }, 'magnet:2': { price: 600, ru: 2 }, 'senses:1': { price: 120 }, 'senses:2': { price: 260, em: 1 } };
  let c = 0, e = 0, r = 0;
  for (const id in OLD) { const [k, l] = id.split(':'); if ((save.lv[k] || 0) >= +l) { const d = OLD[id]; c += d.price; e += d.em || 0; r += d.ru || 0; }
    const rk = (save.rk || {})[id] || 0; for (let j = 1; j <= rk; j++) c += Math.max(20, Math.round(OLD[id].price * 0.35 * j)); if (save.rk) delete save.rk[id]; }
  if (save.lv.shovel > 2) save.lv.shovel = 2; delete save.lv.magnet; delete save.lv.senses;
  if (c || e || r) { save.coins += c; save.emeralds = (save.emeralds || 0) + e; save.rubies = (save.rubies || 0) + r; save.refund67 = { c, e, r }; }
  save.v67 = 1;
}
// v67 (the upgrades ran out long before the map did): everything past the first cheap steps costs half as much again
for (const k in LADDERS) for (const L of LADDERS[k]) if (L.price >= 100) L.price = Math.round(L.price * 1.5 / 10) * 10;
const lvOf = k => LADDERS[k][Math.max(0, (save.lv[k] || 1) - 1)];
// Every hexagon has its own ranks: after unlocking a level you can top it up a few times, cheaper than the next level,
// each rank a small step. Ranks along a branch add up.
const RANK = { pick: { n: 3, txt: '+8% hitting power', tot: r => `+${8 * r}% hitting power` }, pouch: { n: 3, txt: '+2 rocks of room', tot: r => `+${2 * r} rocks of room` },
  belt: { n: 2, txt: 'blasts 6 px wider', tot: r => `blasts ${6 * r} px wider` },
  trade: { n: 3, txt: '+2% on every sale', tot: r => `+${2 * r}% on every sale` }, luck: { n: 3, txt: 'cracks start 25% more often', tot: r => `cracks start ${25 * r}% more often` },
  shovel: { n: 2, txt: '+4 rocks per scoop', tot: r => `+${4 * r} rocks per scoop` },
  drill: { n: 3, txt: 'heats up 8% slower', tot: r => `heats up ${8 * r}% slower` }, vacuum: { n: 3, txt: 'reaches 12 px further', tot: r => `reaches ${12 * r} px further` }, chisel: { n: 2, txt: '+10% chisel force', tot: r => `+${10 * r}% chisel force` },
  lamp: { n: 3, txt: 'light reaches half a block further', tot: r => `light reaches ${r / 2} block${r > 2 ? 's' : ''} further` }, xray: { n: 3, txt: 'x-ray sees 1 block further', tot: r => `x-ray sees ${r} block${r > 1 ? 's' : ''} further` } };
const rankMax = n => n && n.k && RANK[n.k] ? RANK[n.k].n : 1;
const rankOf = n => (save.lv[n.k] || 0) >= n.lv ? 1 + ((save.rk || {})[n.id] || 0) : 0;
const rankMemo = new Map(); // v49: rankSum ran per rock per physics step (string splits -> GC); cleared every step()
const rankSum = k => { let a = rankMemo.get(k); if (a !== undefined) return a; a = 0; for (const id in (save.rk || {})) if (id.split(':')[0] === k) a += save.rk[id]; rankMemo.set(k, a); return a; };
const rankCost = n => { const d = LADDERS[n.k][n.lv - 1]; return { name: d.name, price: Math.max(20, Math.round((d.price || 70) * 0.35 * rankOf(n))) }; };
const tradeMul = () => 1 + ((save.lv.trade ? lvOf('trade').pct : 0) + 2 * rankSum('trade')) / 100;
const luckMul = () => (save.lv.luck ? lvOf('luck').m : 1) + 0.25 * rankSum('luck');
const bagMax = () => lvOf('pouch').cap + 2 * rankSum('pouch'), dynMax = () => lvOf('belt').slots;
// v46: room is counted, not rocks: gems in the pocket take none, gold in a hauling sack half a space
const pouchLv = () => lvOf('pouch'), roomOf = r => r.gem && pouchLv().pocket ? 0 : r.ore && pouchLv().half ? 0.5 : 1;
const bagFull = () => (bag.used || 0) > bagMax() - 0.75;
const siftable = r => !r.ore && !r.gem && (r.mat !== 2 || pouchLv().sift >= 2); // plain stone (and dark rock with the coarse mesh)
const toolName = k => LADDERS[k] ? lvOf(k).name : TOOLS[k].name;
function persist() { if (wiping) return; try { localStorage.setItem(SAVE_KEY, JSON.stringify(save)); } catch (e) { } }
// v52: graphics levels (see gfxFrame)
const GFX_DPR = [1.5, 1, 0.75], GFX_NAME = ['High', 'Medium', 'Low'];
const gfx = { mode: save.gfx || 'auto', lv: 0, acc: 0, n: 0, slow: 0, prev: null, stuck: 0, upT: 0, lastNow: 0, ms: 0, fps: 0, show: false, fpsT: 0 };
if (gfx.mode !== 'auto') gfx.lv = GFX_NAME.indexOf(gfx.mode) >= 0 ? GFX_NAME.indexOf(gfx.mode) : 0;
function inertiaOf(parts) { // parts: [{m, a, b, k}] point masses with a little spread k
  let m = 0, ca = 0, cb = 0; for (const q of parts) { m += q.m; ca += q.m * q.a; cb += q.m * q.b; }
  ca /= m; cb /= m; let I = 0; for (const q of parts) I += q.m * ((q.a - ca) ** 2 + (q.b - cb) ** 2 + (q.k || 0));
  return { m, com: { a: ca, b: cb }, I: Math.max(I, 1) };
}
function setupTool() {
  const t = pick.tool = save.tool;
  pick.spike = []; pick.flatOK = false; pick.fistFree = 1; pick.charge = 0; pick.locked = false; pick.assist = 0;
  if (t === 'fist') {
    const rf = clamp(H * 0.036, 10, 16); pick.rf = rf; pick.Lh = 90;
    Object.assign(pick, inertiaOf([{ m: 2, a: 0, b: 0, k: rf * rf / 2 }]));
    pick.samples = []; for (let k = 0; k < 8; k++) { const a = k / 8 * Math.PI * 2; pick.samples.push({ a: Math.cos(a) * rf, b: Math.sin(a) * rf, knuckle: Math.cos(a) > 0.2 }); } // v40: only the front of the fist punches
    pick.aim = 0; pick.aimT = 0;
    pick.tipLoc = { a: rf, b: 0 };
  } else if (t === 'chisel') {
    const L = clamp(H * 0.13, 38, 58); pick.Lc = L; pick.Lh = 100;
    Object.assign(pick, inertiaOf([{ m: 1.2, a: L * 0.55, b: 0, k: L * L / 14 }, { m: 0.6, a: 0, b: 0 }]));
    pick.tipLoc = { a: L, b: 0 };
    pick.samples = [{ a: -6, b: 0 }, { a: L * 0.3, b: 0 }, { a: L * 0.65, b: 0 }];
    pick.spike = [pick.tipLoc];
    pick.aim = 0; pick.aimT = 0;
  } else if (t === 'shovel') {
    const L = clamp(H * 0.3, 80, 125), bl = L * 0.26; Object.assign(pick, { Ls: L, bl, Lh: L });
    pick.blade0 = L * 0.62; pick.blade1 = L * 0.62 + bl;
    Object.assign(pick, inertiaOf([{ m: 1, a: L * 0.25, b: 0, k: L * L / 12 }, { m: 1.6, a: pick.blade0 + bl / 2, b: 0, k: bl * bl / 12 }]));
    pick.tipLoc = { a: pick.blade1, b: 0 };
    pick.samples = [{ a: -L * 0.2, b: 0, handle: true }, { a: L * 0.2, b: 0, handle: true }, { a: L * 0.5, b: 0, handle: true }, { a: pick.blade0, b: 0 }, { a: pick.blade0 + bl * 0.5, b: 0 }, { a: pick.blade1, b: 0 }, { a: pick.blade1, b: 4 }, { a: pick.blade1, b: -4 }];
  } else if (t === 'drill') { // v45: a pistol-grip drill; grip at 0, the motor over it, the bit out in front
    const L = clamp(H * 0.2, 56, 84); pick.Ld = L; pick.Lh = L;
    Object.assign(pick, inertiaOf([{ m: 2.2, a: L * 0.08, b: -L * 0.06, k: L * L / 20 }, { m: 0.5, a: L * 0.72, b: 0, k: L * L / 40 }]));
    pick.tipLoc = { a: L, b: 0 };
    pick.samples = [{ a: -L * 0.2, b: 0, handle: true }, { a: L * 0.15, b: 0, handle: true }, { a: L * 0.45, b: 0, handle: true }, { a: L * 0.7, b: 0, handle: true }]; // held, only the bit's point meets the rock (it bores its own way)
    pick.spike = [pick.tipLoc]; pick.aim = pick.aim || 0;
  } else if (t === 'vacuum') { // v45: a hand grip at the top, a tube, a flared nozzle at the far end
    const L = clamp(H * 0.24, 64, 100); pick.Lv = L; pick.Lh = L;
    Object.assign(pick, inertiaOf([{ m: 0.5, a: 0, b: 0 }, { m: 0.8, a: L * 0.5, b: 0, k: L * L / 12 }, { m: 1.3, a: L * 0.92, b: 0, k: 30 }]));
    pick.tipLoc = { a: L, b: 0 };
    pick.samples = [{ a: -4, b: 0, handle: true }, { a: L * 0.4, b: 0, handle: true }, { a: L * 0.75, b: 0 }, { a: L, b: 0 }, { a: L, b: 6 }, { a: L, b: -6 }];
  } else return false;
  return true;
}
function isScoop() { return pick.tool === 'shovel'; }
function resetPick() {
  pick.trail = []; pick.heat = pick.heat || 0;
  if (setupTool()) {
    pick.th = save.tool === 'chisel' ? 0 : save.tool === 'shovel' ? -0.3 : save.tool === 'vacuum' ? Math.PI / 2 : save.tool === 'drill' ? pick.aim || 0 : 0; pick.w = 0; pick.vx = pick.vy = 0;
    const r = rel(0, 0); pick.cx = W * 0.32 - r.x; pick.cy = H * 0.62 - r.y;
    pick.held = false; pick.stuck = null; pick.spikePrev = [];
    for (const r2 of rocks) delete r2.sh;
    return;
  }
  const Lh = clamp(H * 0.27, 70, 118);
  const Lg = Lh * 0.62, Lb = Lh * 0.38, hw = Lh * 0.36, hf = Lh * 0.12, back = hw * 0.3, thk = Lh * 0.075;
  Object.assign(pick, { Lh, Lg, Lb, hw, hf, back, thk });
  const mHead = 4, mRod = 1;
  const head = { a: Lg, b: hw * 0.12 }, rod = { a: (Lg - Lb) / 2, b: 0 };
  pick.m = mHead + mRod;
  pick.com = { a: (mHead * head.a + mRod * rod.a) / pick.m, b: (mHead * head.b) / pick.m };
  const d2 = (p) => (p.a - pick.com.a) ** 2 + (p.b - pick.com.b) ** 2;
  pick.I = mHead * (d2(head) + hw * hw / 5) + mRod * (Lh * Lh / 12 + d2(rod));
  pick.tipLoc = { a: Lg - back, b: hw };
  // v42: only the head touches the rock; the handle passes through it (the handle kept catching)
  pick.samples = [
    { a: -Lb, b: 0, handle: true }, { a: -Lb * 0.5, b: 0, handle: true }, { a: 0, b: 0, handle: true }, { a: Lg * 0.35, b: 0, handle: true }, { a: Lg * 0.7, b: 0, handle: true }, // v44: the handle collides again once you let go
    { a: Lg, b: 0 }, { a: Lg - thk, b: -hf * 0.5 }, { a: Lg + thk, b: -hf * 0.5 },
    { a: Lg - thk - 1, b: -hf, flat: true }, { a: Lg + thk + 1, b: -hf, flat: true }, { a: Lg, b: -hf, flat: true },
    { a: Lg - thk, b: hw * 0.4 }
  ];
  pick.spike = [pick.tipLoc, { a: Lg + thk * 0.3, b: hw * 0.78 }, { a: Lg + thk, b: hw * 0.45 }]; pick.flatOK = true;
  pick.spikePrev = [];
  pick.th = 0.15; pick.w = 0; pick.vx = pick.vy = 0;
  const gx = W * 0.32, gy = H * 0.62;
  const r = rel(0, 0);
  pick.cx = gx - r.x; pick.cy = gy - r.y;
  pick.held = false; pick.stuck = null; pick.spikePrev = []; pick.charge = 0; pick.trail = [];
}
function rel(a, b, th = pick.th) {
    const ux = Math.cos(th), uy = Math.sin(th), nx = -uy, ny = ux, ra = a - pick.com.a, rb = b - pick.com.b;
  return { x: ux * ra + nx * rb, y: uy * ra + ny * rb };
}
function wpt(a, b) { const r = rel(a, b); return { x: pick.cx + r.x, y: pick.cy + r.y, rx: r.x, ry: r.y }; }
function pvel(rx, ry) { return { x: pick.vx - pick.w * ry, y: pick.vy + pick.w * rx }; }
function impulse(rx, ry, jx, jy) {
  pick.vx += jx / pick.m; pick.vy += jy / pick.m;
  pick.w += (rx * jy - ry * jx) / pick.I;
}
function effMass(rx, ry, nx, ny) { const rn = rx * ny - ry * nx; return 1 / (1 / pick.m + rn * rn / pick.I); }
// resolve one contact point against rock: normal (nx,ny) points out of the rock
function contact(p, nx, ny, depth, e, mu) {
  pick.cx += nx * depth; pick.cy += ny * depth;
  const v = pvel(p.rx, p.ry), vn = v.x * nx + v.y * ny;
  if (vn >= 0) return 0;
  const j = -(1 + e) * vn * effMass(p.rx, p.ry, nx, ny);
  impulse(p.rx, p.ry, nx * j, ny * j);
  const tx = -ny, ty = nx, v2 = pvel(p.rx, p.ry), vt = v2.x * tx + v2.y * ty;
  const jt = clamp(-vt * effMass(p.rx, p.ry, tx, ty), -mu * j, mu * j);
  impulse(p.rx, p.ry, tx * jt, ty * jt);
  return -vn;
}
function spikeDir() { // which way the spike points, in world space
  const r = rel(pick.tipLoc.a, pick.tipLoc.b), h = rel(pick.Lg, 0), x = r.x - h.x, y = r.y - h.y, d = Math.hypot(x, y);
  const ux = Math.cos(pick.th), uy = Math.sin(pick.th);
  const ax = x / d + ux * 0.25, ay = y / d + uy * 0.25, l = Math.hypot(ax, ay);
  return { x: ax / l, y: ay / l };
}

function poseStuck(th) {
  const s = pick.stuck, r = rel(s.loc.a, s.loc.b, th);
  pick.th = th; pick.cx = s.ax - r.x; pick.cy = s.ay - r.y;
  pick.vx = pick.vy = pick.w = 0;
}
function stick(ax, ay, why, loc) {
  const d = spikeDir();
  pick.stuck = { ax: ax + d.x * 3, ay: ay + d.y * 3, theta0: pick.th, theta: pick.th, tension: 0, why, loc };
  poseStuck(pick.th);
  spawnDust(ax, ay, 0, 0, 5, 'rgb(170,155,140)');
  shake = Math.min(7, shake + 1);
  buzz(12); sfx('stick', 1, 0.08);
}
function unstick(fx, fy) {
  const s = pick.stuck; pick.stuck = null;
  const d = spikeDir();
  pick.cx -= d.x * 7; pick.cy -= d.y * 7;
  const g = wpt(0, 0);
  pick.vx = clamp((fx - g.x) * 5, -260, 260); pick.vy = clamp((fy - g.y) * 5, -260, 260); pick.w = 0;
  const cx = Math.floor(s.ax / CS), cy = Math.floor(s.ay / CS);
  for (let gy = cy - 1; gy <= cy + 1; gy++) for (let gx = cx - 1; gx <= cx + 1; gx++) damageCell(gx, gy, gx === cx && gy === cy ? 1.2 : 0.35, -pick.vx, -pick.vy);
  spawnDust(s.ax, s.ay, -pick.vx, -pick.vy, 8, 'rgb(170,155,140)');
  shake = Math.min(7, shake + 2);
  buzz(18); sfx('unstick', 1, 0.08);
  pick.spikePrev = [];
  pick.noStick = 0.35; pick.cool = 0.12;
}

