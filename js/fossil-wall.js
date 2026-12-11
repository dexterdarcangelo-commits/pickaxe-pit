"use strict";
// Part of Pickaxe Pit. All js/ files share one global scope, loaded in the order index.html lists them. See CLAUDE.md.
// ---------- skeleton pieces in the wall ----------
// Every wall holds one piece of a skeleton (for now: later it becomes one a day), buried, with only a faint pale tint
// in the rock to give it away. Uncover any of it and the whole piece shows. The pick, fists and dynamite chip and
// smash bone; the chisel works the rock away from it safely (only a hard ram chips it, until you have the fine point).
// Clear most of the rock around it and it comes away and goes off to the museum, which pays a finder's fee.
save.bones = save.bones || {}; save.boneNew = save.boneNew || []; save.boneDone = save.boneDone || {};
// v50: the skeletons were redrawn, so a saved piece's kept/lost blocks are stretched over its new shape
for (const id in save.bones) { const P = PIECE_BY[id], st = save.bones[id]; if (P && st && typeof st.m === 'string' && st.m.length && st.m.length !== P.n) { let m = ''; for (let i = 0; i < P.n; i++) m += st.m[Math.floor(i * st.m.length / P.n)]; st.m = m; } }
let fossils = [], boneOf = null; // boneOf[cell] = index into fossils + 1
const RUIN_AT = 0.35, FREE_AT = 0.5; // crumbles below 35% condition; comes loose once half the rock around it is gone
const shuffle = a => { for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
// the skeleton you're working on: the first one that isn't whole yet (the last one once they all are)
// v44: the rock at each depth is from one era, so it's the first unfinished one from the era you're digging in
const spDone = sp => sp.P.every(P => save.bones[P.id]);
const eraSpecies = d => { const E = eraOfDepth(d); return SPECIES.filter(sp => E.ids.includes(sp.id)); };
// v64 (Dexter: one bone per depth, with longer eras; now and then two or three small ones together): every piece
// of every skeleton has its own depth, in era order. Where small pieces (30 blocks or less) come together, a depth
// sometimes holds two or three of them (fixed by a hash, so the layout is the same for every player and session).
// Each era spans the depths its pieces take up.
const SITES = [], SITE_OF = {};
{ const small = P => P.n <= 30, fh = (a, b) => { let h = (Math.imul(a, 374761393) + Math.imul(b, 668265263)) | 0; h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; }; // fixed, not the per-wall hash
  for (const sp of SPECIES) { const L = sp.P; for (let k = 0; k < L.length;) {
    const r = fh(SITES.length * 7 + 3, 53); let n = 1;
    if (r < 0.15 && k + 2 < L.length && small(L[k]) && small(L[k + 1]) && small(L[k + 2]) && L[k].n + L[k + 1].n + L[k + 2].n <= 70) n = 3;
    else if (r < 0.5 && k + 1 < L.length && small(L[k]) && small(L[k + 1]) && L[k].n + L[k + 1].n <= 55) n = 2;
    const g = L.slice(k, k + n); for (const P of g) SITE_OF[P.id] = SITES.length + 1; SITES.push(g); k += n; } }
  for (const E of ERAS) { const i = SITES.findIndex(g => E.ids.includes(g[0].sp.id)); E.from = i + 1; }
  SITE_N = SITES.length; }
// v65 (Dexter: a clearer word between depths and eras): an ERA is a long stretch of rock from one time; each era is
// made of LAYERS (the walls you dig through one after another, the code's "depth"), numbered from 1 inside the era.
// A boulder is the way from one layer to the next; a mine cart is the way from one era to the next.
const layerOf = d => d - eraOfDepth(d).from + 1;
const placeName = d => `${eraOfDepth(d).name}, layer ${layerOf(d)}`;
const nextEra = d => ERAS[ERAS.indexOf(eraOfDepth(d)) + 1] || null;
const eraEnd = d => { const N = nextEra(d); return N ? N.from - 1 : Infinity; }; // the last layer of d's era
const eraDone = E => SPECIES.filter(sp => E.ids.includes(sp.id)).every(spDone);
const sitePieces = d => d >= 1 && d <= SITES.length ? SITES[d - 1] : [];
const siteSpecies = d => { const g = sitePieces(d); return g.length ? g[0].sp : null; };
const siteOpen = d => sitePieces(d).some(P => !save.bones[P.id]); // this depth still holds bones
const siteDepth = sp => { const P = sp.P.find(q => !save.bones[q.id]); return P ? SITE_OF[P.id] : 0; }; // where a skeleton's next missing piece is
const curSpecies = () => { const d = typeof depth === 'number' ? depth : 1; return siteOpen(d) ? siteSpecies(d) : SPECIES.find(q => !spDone(q)) || SPECIES[SPECIES.length - 1]; };
// until a skeleton is whole the museum doesn't tell you what it is: a found piece is just a "mystery skull"
const pieceLabel = P => spDone(P.sp) ? P.name : 'Mystery ' + P.short.toLowerCase();
// which pieces the next wall holds. v64: the missing ones of this depth's site (one, now and then two or three);
// once they're all found this depth holds no more bones (the map shows which depths still do). Past the last site:
// any missing piece, then the worst-kept ones come round again for a better copy.
// v65 (Dexter: bones never repeat unless you choose to redo a depth): a wall holds only pieces you haven't found yet;
// redoing a depth from the map (save.redo) brings back that depth's own pieces, so you can dig a better copy of each,
// up to 100%. Past the last site: only pieces still missing anywhere.
function pieceOrder() {
  const d = typeof depth === 'number' ? depth : 1, miss = P => !save.bones[P.id];
  if (save.redo === d && d <= SITES.length) return sitePieces(d).filter(P => !boneFull(P)); // Dexter: a piece already at 100% doesn't come back
  if (d <= SITES.length) return sitePieces(d).filter(miss);
  return shuffle(PIECES.filter(miss)).slice(0, 1);
}
const boneFull = P => !!save.bones[P.id] && save.bones[P.id].c >= 0.995; // shows as 100%
const siteFull = d => { const g = sitePieces(d); return g.length > 0 && g.every(boneFull); }; // every bone here at 100%: the layer is Complete
const siteWorn = d => { const g = sitePieces(d).filter(P => save.bones[P.id]); return g.length ? g.reduce((a, P) => a + save.bones[P.id].c, 0) / g.length : 0; }; // mean condition found here
function placeFossils(d, face0, bandX, floorTop) {
  fossils = []; boneOf = new Int16Array(cols * rows); boneSense.t = 0; boneSense.on = false;
  if (save.redo && save.redo !== d) { save.redo = 0; persist(); } // leaving the depth ends a redo
  const order = pieceOrder(); if (!order.length) return;
  for (const P of order) if (!placePiece(P, face0, bandX, floorTop, false)) placePiece(P, face0, bandX, floorTop, true);
}
// v64: bone sense. After a while on a wall without uncovering its bone, a faint pale shimmer rises from the rock
// somewhere near it (never exactly on it) so a missed bone doesn't stay lost.
const BONE_SENSE_AT = 75;
const boneSense = { t: 0, on: false, x: 0, y: 0 };
function boneSenseTick(dt) {
  const f = fossils.find(q => !q.done && !q.seen); if (!f) { boneSense.on = false; return; }
  if (boneSense.f !== f) { if (boneSense.f) boneSense.t = 0; boneSense.on = false; boneSense.f = f; } // the next piece on this wall starts its own wait
  if (camTarget !== 0 || depthSlide) return;
  boneSense.t += dt;
  if (!boneSense.on && boneSense.t >= BONE_SENSE_AT) {
    const c = fossilCentre(f), a = Math.random() * 6.283, r = 14 + Math.random() * 22;
    boneSense.on = true; boneSense.x = c.x + Math.cos(a) * r; boneSense.y = c.y + Math.sin(a) * r;
    const h = save.hz || (save.hz = {}); if ((h.senseTip || 0) < 3) { h.senseTip = (h.senseTip || 0) + 1; persist(); popups.push({ x: camX + W / 2, y: H * 0.26, text: 'Bone sense: something pale is buried near the shimmer', t: 0, big: true, life: 3.4 }); }
    sfx('tink', 0.6, 0.2);
  }
}
function drawBoneSense() {
  if (!boneSense.on) return;
  const R = 46, n = fxQ() ? 22 : 12;
  for (let k = 0; k < n; k++) { // pale motes drifting up out of the rock, each fading in and out on its own beat
    const s = hash(k, 77), ph = (tNow * (0.25 + 0.2 * hash(k, 78)) + s) % 1, a = hash(k, 79) * 6.283, r = Math.sqrt(hash(k, 80)) * R;
    const x = Math.round((boneSense.x + Math.cos(a) * r) / 2) * 2, y = Math.round((boneSense.y + Math.sin(a) * r * 0.8 - ph * 16) / 2) * 2;
    ctx.fillStyle = `rgba(250,238,206,${(Math.sin(ph * Math.PI) * 0.55).toFixed(2)})`; ctx.fillRect(x, y, 2, 2);
  }
}
// strict: buried in plain rock two blocks deep, with no dark rock right against it (so the chisel can reach all
// round it). Relaxed: only the block next to it has to be rock; dark rock there and under it is turned to stone.
function placePiece(P, face0, bandX, floorTop, relaxed) {
  const h = P.mask.length, w = P.mask[0].length, spots = [];
  const fits = (x0, y0) => {
    for (let y = y0 - 2; y < y0 + h + 2; y++) for (let x = x0 - 2; x < x0 + w + 2; x++) {
      if (x < 0 || y < 0 || x >= cols || y >= rows) return false;
      const m = grid[y * cols + x], inMask = y >= y0 && y < y0 + h && x >= x0 && x < x0 + w && P.mask[y - y0][x - x0] !== '.';
      const nearRing = y >= y0 - 1 && y <= y0 + h && x >= x0 - 1 && x <= x0 + w;
      if (!relaxed) { if (inMask ? (m !== 1 && m !== 3) : (m === 0 || m === 8 || isGem(m) || m === 9 || m === 5 || (m === 2 && nearRing))) return false; }
      else if (inMask ? (m !== 1 && m !== 2 && m !== 3) : nearRing && (m === 0 || m === 8 || m === 9 || m === 5)) return false;
    }
    return true;
  };
  if (!relaxed) { for (let tries = 0; tries < 500 && !spots.length; tries++) { const x0 = Math.floor(face0 + 2 + Math.random() * Math.max(1, bandX - face0 - w - 4)), y0 = 2 + Math.floor(Math.random() * Math.max(1, floorTop - h - 4)); if (fits(x0, y0)) spots.push([x0, y0]); } }
  else for (let y0 = 2; y0 + h + 2 <= rows - 2; y0++) for (let x0 = Math.max(2, Math.floor(face0) - 2); x0 + w + 2 <= bandX; x0++) if (fits(x0, y0)) spots.push([x0, y0]);
  if (!spots.length) return false;
  const [x0, y0] = spots[Math.floor(Math.random() * spots.length)];
  const f = { F: P, x: x0, y: y0, cells: [], ring: [], seen: false, done: false, hurt: 0, cond: 1, loose: 0 };
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (P.mask[y][x] !== '.') { const i = (y0 + y) * cols + x0 + x; grid[i] = 8; f.cells.push(i); boneOf[i] = fossils.length + 1; }
  const ring = new Set();
  for (const i of f.cells) { const cx = i % cols, cy = (i / cols) | 0; for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) { const j = (cy + dy) * cols + cx + dx; if (!boneOf[j]) { ring.add(j); if (grid[j] === 2) grid[j] = 1; } } }
  f.ring = [...ring]; f.ring0 = f.ring.length;
  fossils.push(f); return true;
}
const fossilOf = i => boneOf && boneOf[i] ? fossils[boneOf[i] - 1] : null;
const BONE = [226, 212, 180], BONE_D = [168, 150, 118];
// v60: a bone's condition as a colour: red at the crumbling point (35%), amber in the middle, green when perfect
function condCol(cnd) { const t = clamp((cnd - 0.35) / 0.65, 0, 1), A = [226, 74, 52], B = [236, 184, 60], C = [96, 200, 96];
  const m = t < 0.5 ? mixc(A, B, t * 2) : mixc(B, C, (t - 0.5) * 2); return m.map(v => Math.round(v)); }
function boneCol(i, m) { // the colour of a bone block: pale, with darker detail; buried, it only tints the rock
  const f = fossilOf(i); const x = i % cols, y = (i / cols) | 0, v = (hash(x * 3 + 1, y * 7 + 2) - 0.5) * 12;
  const ch = f ? f.F.mask[y - f.y][x - f.x] : '#';
  const bone = (ch === 'o' ? BONE_D : BONE).map(c => c + v);
  if (f && f.seen) return bone;
  const s = MAT[1].c, t = 0.3;
  return [s[0] + v + (bone[0] - s[0]) * t, s[1] + v + (bone[1] - s[1]) * t, s[2] + v + (bone[2] - s[2]) * t];
}
function revealFossil(f) {
  if (f.seen) return; f.seen = true;
  for (const i of f.cells) markDirty(i % cols, (i / cols) | 0);
  const c = fossilCentre(f);
  popups.push({ x: c.x, y: Math.max(40, f.y * CS - 36), text: 'A fossil! Chisel it out', t: 0 });
  sfx('fossilFind', 1, 0.3); buzz(30);
}
function fossilCentre(f) { return { x: (f.x + f.F.mask[0].length / 2) * CS, y: (f.y + f.F.mask.length / 2) * CS }; }
// a bone block took a hit from something that isn't the chisel
function boneHit(i, broke) {
  const f = fossilOf(i); if (!f || f.done) return;
  revealFossil(f); f.hurt = 0.5;
  const x = i % cols, y = (i / cols) | 0;
  spawnDust(x * CS + CS / 2, y * CS + CS / 2, 0, -60, broke ? 7 : 3, 'rgb(226,212,180)');
  sfx('boneCrack', broke ? 1 : 0.5, 0.05);
}
// the museum takes the piece: the best one of each is kept on display. A new piece earns the full finder's fee, a
// spare half; the field journal adds half again. Finishing a skeleton earns its reward in gems.
function bankPiece(P, cond, keep, d) {
  const old = save.bones[P.id], isNew = !old, better = !old || cond > old.c + 0.005;
  const fee = Math.round(P.sp.fee * cond * ((save.lv.fossil || 0) >= 2 ? 1.5 : 1) * (isNew ? 1 : 0.5));
  if (better) { save.bones[P.id] = { c: +cond.toFixed(3), m: keep, d }; if (!save.boneNew.includes(P.id)) save.boneNew.push(P.id); }
  save.coins += fee;
  let complete = false;
  if (isNew && !save.boneDone[P.sp.id] && P.sp.P.every(Q => save.bones[Q.id])) {
    complete = true; save.boneDone[P.sp.id] = 1; const R = P.sp.reward;
    save.emeralds = (save.emeralds || 0) + (R.em || 0); save.rubies = (save.rubies || 0) + (R.ru || 0);
  }
  persist(); if (typeof updateHud === 'function') updateHud();
  return { isNew, better, fee, complete };
}
const rewardText = R => [R.em ? `${R.em} emerald${R.em > 1 ? 's' : ''}` : '', R.ru ? `${R.ru} rub${R.ru > 1 ? 'ies' : 'y'}` : ''].filter(Boolean).join(' and ');
const boneFly = []; // freed pieces on their way to the museum (out through the shop)
function popFossil(f) {
  if (f.done) return; f.done = true;
  const keep = f.cells.map(i => grid[i] === 8 ? boneWearCh(hp[i] / maxhp[i]) : '0').join(''); // v65: how worn each block is, kept with the piece
  for (const i of f.cells) if (grid[i] === 8) { grid[i] = 0; markDirty(i % cols, (i / cols) | 0); }
  for (const i of f.cells) boneOf[i] = 0;
  const c = fossilCentre(f), res = bankPiece(f.F, f.cond, keep, depth), pct = Math.round(f.cond * 100);
  boneFly.push({ P: f.F, x: f.x * CS, y: f.y * CS, keep, t: 0 });
  spawnSparks(c.x, c.y, 0, -260, 14, true); spawnDust(c.x, c.y, 0, -80, 16, 'rgb(226,212,180)'); flashes.push({ x: c.x, y: c.y, t: 0, R: 30 });
  const lc = t => t[0].toLowerCase() + t.slice(1), what = res.isNew ? `${pieceLabel(f.F)}! ${pct}%` : res.better ? `Better ${lc(pieceLabel(f.F))}: ${pct}%` : `Spare ${lc(pieceLabel(f.F))}`; // v62: named the same way as everywhere else
  popups.push({ x: c.x, y: c.y - f.F.mask.length * CS / 2 - 14, text: `${what}  +${res.fee}`, t: 0, big: true });
  coinPop = 1;
  if (res.complete) setTimeout(() => {
    popups.push({ x: W * 0.5, y: H * 0.3, text: `${f.F.sp.name} complete! +${rewardText(f.F.sp.reward)}`, t: 0, big: true });
    [0, 2, 4, 7].forEach((n, k) => setTimeout(() => ping(NOTES[n], 0.08, 0.7, 0), k * 120)); buzz(80);
  }, 1100);
  sfx('fossilFree', f.cond, 0.2); buzz(60);
}
function ruinFossil(f) {
  if (f.done) return; f.done = true;
  for (const i of f.cells) { boneOf[i] = 0; if (grid[i] === 8) { const x = i % cols, y = (i / cols) | 0; grid[i] = 0; broken++; markDirty(x, y); spawnDust(x * CS + CS / 2, y * CS + CS / 2, 0, -40, 3, 'rgb(226,212,180)'); } }
  const c = fossilCentre(f);
  popups.push({ x: c.x, y: c.y - 20, text: `${pieceLabel(f.F)} crumbled`, t: 0 });
  sfx('boneRuin', 1, 0.3); buzz(50);
}
let fossilT = 0;
function updateFossils(dt) {
  boneSenseTick(dt);
  for (let k = boneFly.length - 1; k >= 0; k--) { boneFly[k].t += dt; if (boneFly[k].t > 1.6) boneFly.splice(k, 1); }
  if (!fossils.length) return;
  fossilT += dt; const check = fossilT > 0.1; if (check) fossilT = 0;
  for (const f of fossils) {
    if (f.done) continue;
    f.hurt = Math.max(0, f.hurt - dt);
    if (!check) continue;
    let sum = 0, open = false;
    for (const i of f.cells) {
      if (grid[i] !== 8) continue;
      sum += clamp(hp[i] / maxhp[i], 0, 1);
      if (!f.seen) { const x = i % cols, y = (i / cols) | 0; if (!solidCell(x + 1, y) || !solidCell(x - 1, y) || !solidCell(x, y + 1) || !solidCell(x, y - 1)) open = true; }
    }
    if (open) revealFossil(f);
    f.cond = sum / f.cells.length;
    if (f.cond < RUIN_AT) { ruinFossil(f); continue; }
    let held = 0; for (const j of f.ring) if (grid[j]) held++;
    f.loose = clamp((1 - held / f.ring0) / (1 - FREE_AT), 0, 1);
    if (f.seen && held <= Math.max(1, Math.floor(f.ring0 * FREE_AT))) popFossil(f);
  }
}
// uncovered pieces get an outline (red for a moment when they're hurt) and a tag with their condition and how loose they are
function drawFossilMarks() {
  ctx.save();
  for (const f of fossils) {
    if (f.done || !f.seen) continue;
    const red = f.hurt > 0, a = red ? 0.9 : 0.35 + 0.25 * Math.sin(tNow * 4);
    ctx.fillStyle = red ? `rgba(255,80,60,${a})` : `rgba(255,236,190,${a})`;
    for (const i of f.cells) {
      if (grid[i] !== 8) continue;
      const x = i % cols, y = (i / cols) | 0, X = x * CS, Y = y * CS, b = j => grid[j] === 8 && boneOf[j] === boneOf[i];
      if (!b(i - cols)) ctx.fillRect(X, Y, CS, 1); if (!b(i + cols)) ctx.fillRect(X, Y + CS - 1, CS, 1);
      if (x === 0 || !b(i - 1)) ctx.fillRect(X, Y, 1, CS); if (x === cols - 1 || !b(i + 1)) ctx.fillRect(X + CS - 1, Y, 1, CS);
    }
    const c = fossilCentre(f), top = Math.max(14, f.y * CS - 16), pct = Math.round(f.cond * 100);
    ctx.font = '700 10px "Pixelify Sans", system-ui, sans-serif'; ctx.textAlign = 'center';
    const label = `${f.seen ? pieceLabel(f.F) : 'Fossil'} ${pct}%`, tw = ctx.measureText(label).width + 10;
    ctx.fillStyle = 'rgba(20,14,10,.75)'; rr(c.x - tw / 2, top - 9, tw, 20, 4); ctx.fill();
    { const cc = mixc(condCol(f.cond), [255, 255, 255], 0.35); ctx.fillStyle = `rgb(${cc[0] | 0},${cc[1] | 0},${cc[2] | 0})`; } ctx.fillText(label, c.x, top - 1); // v60: colour by condition
    ctx.fillStyle = 'rgba(255,255,255,.15)'; ctx.fillRect(c.x - tw / 2 + 5, top + 6, tw - 10, 2);
    ctx.fillStyle = '#f3c25a'; ctx.fillRect(c.x - tw / 2 + 5, top + 6, (tw - 10) * f.loose, 2);
  }
  // a freed piece lifts out of the wall, then shrinks away out through the shop door to the museum
  if (boneFly.length) {
    const nav = document.getElementById('nav').getBoundingClientRect(), tx = camX + (nav.left + nav.width / 2 - vox) / vs, ty = (nav.top + nav.height / 2 - voy) / vs;
    for (const b of boneFly) {
      const P = b.P, w = P.mask[0].length, h = P.mask.length, t = b.t;
      const lift = Math.min(1, t / 0.45), go = clamp((t - 0.55) / 0.9, 0, 1), e = go * go * (3 - 2 * go);
      const S = CS * (1 + 0.15 * lift) * (1 - e) + 1.5 * e, cx0 = b.x + w * CS / 2, cy0 = b.y + h * CS / 2 - 18 * Math.sin(lift * Math.PI / 2);
      const cx = cx0 + (tx - cx0) * e, cy = cy0 + (ty - cy0) * e - Math.sin(e * Math.PI) * 60, x0 = cx - w * S / 2, y0 = cy - h * S / 2;
      ctx.globalAlpha = 1 - clamp((t - 1.35) / 0.25, 0, 1);
      if (go < 1) { const g = ctx.createRadialGradient(cx, cy, 2, cx, cy, Math.max(w, h) * S); g.addColorStop(0, `rgba(255,240,200,${0.35 * (1 - e)})`); g.addColorStop(1, 'rgba(255,240,200,0)'); ctx.fillStyle = g; ctx.fillRect(cx - Math.max(w, h) * S, cy - Math.max(w, h) * S, Math.max(w, h) * S * 2, Math.max(w, h) * S * 2); }
      // v60: as it lifts out of the wall the rock-dust falls off it: the blocky wall bone fades into the detailed
      // museum piece (the same picture it lands as in the museum), so it never jumps from one to the other
      const ga = ctx.globalAlpha, clean = clamp((t - 0.1) / 0.5, 0, 1); let n = 0;
      if (clean < 1) { ctx.globalAlpha = ga * (1 - clean);
        for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const ch = P.mask[y][x]; if (ch === '.') continue; if (b.keep[n++] === '0') continue;
          const v = (hash(x + 40, y + 40) - 0.5) * 14, B = ch === 'o' ? BONE_D : BONE; ctx.fillStyle = `rgb(${B[0] + v | 0},${B[1] + v | 0},${B[2] + v | 0})`; ctx.fillRect(x0 + x * S, y0 + y * S, S + 0.4, S + 0.4); } }
      if (clean > 0) { const cv = b.cv || (b.cv = muPieceSprite(P.sp, P, { m: b.keep })); ctx.globalAlpha = ga * clean; ctx.imageSmoothingEnabled = false; ctx.drawImage(cv, x0, y0, w * S, h * S); }
      if (clean > 0 && clean < 1 && Math.random() < 0.5) spawnDust(x0 + Math.random() * w * S, y0 + Math.random() * h * S, 0, 40, 1, 'rgb(150,140,128)'); // the dust shaking off
      ctx.globalAlpha = 1;
    }
  }
  ctx.restore();
}
// v65 (Dexter: durability should visibly damage the bone): each saved block is '1' sound, '2' cracked, '3' badly
// cracked and stained, or '0' lost (grey plaster). Old saves only have '1' and '0'.
const boneWearCh = r => r > 0.9 ? '1' : r > 0.55 ? '2' : '3';
// the crack through a worn block: a jagged diagonal of art pixels (n x n per block), one or two of them
function boneCrack(ch, bx, by, u, v, n) {
  if (ch !== '2' && ch !== '3') return false;
  const dir = hash(bx * 5 + 11, by * 3 + 7) > 0.5, a = dir ? u : n - 1 - u, j = Math.floor(hash(bx + 31, by * 13 + u) * 2);
  if (v === a || (ch === '3' && Math.abs(v - a - j) === 1 && hash(bx * 7 + u, by + v * 3) > 0.4)) return true;
  return ch === '3' && hash(bx * 3 + u * 7, by * 5 + v * 11) > 0.9; // pits
}
const WORN = (B, ch) => ch === '3' ? [B[0] * 0.82 | 0, B[1] * 0.78 | 0, B[2] * 0.7 | 0] : ch === '2' ? [B[0] * 0.95 | 0, B[1] * 0.93 | 0, B[2] * 0.9 | 0] : B; // stained
// a skeleton, block by block: found pieces in bone (blocks lost to damage are filled in with grey plaster, as museums
// do), missing pieces as a faint ghost. Used by the museum and by the case in the shop.
function drawSkel(c, sp, ox, oy, S, o = {}) {
  const w = sp.w, h = sp.h, g = sp.g, R = v => Math.round(v), hide = o.hide, ghost = o.ghost == null ? 0.07 : o.ghost;
  const state = sp.P.map(P => (hide && hide.has(P.id)) ? null : save.bones[P.id] || null);
  const X = x => R(ox + x * S), Y = y => R(oy + y * S);
  // shadow, ghosts
  const sh = Math.max(1, S * 0.3);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const i = y * w + x, k = g[i]; if (!k) continue; const st = state[k - 1];
    if (st) { c.fillStyle = 'rgba(0,0,0,.32)'; c.fillRect(X(x) + sh, Y(y) + sh, X(x + 1) - X(x), Y(y + 1) - Y(y)); }
    else if (ghost) { c.fillStyle = `rgba(234,223,206,${ghost})`; c.fillRect(X(x), Y(y), X(x + 1) - X(x), Y(y + 1) - Y(y)); } }
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const i = y * w + x, k = g[i]; if (!k) continue; const st = state[k - 1]; if (!st) continue;
    const kept = st.m[sp.ord[i]] !== '0', v = (hash(x * 3 + sp.w, y * 7 + 2) - 0.5) * 12;
    const under = y + 1 >= h || !g[i + w], top = y === 0 || !g[i - w];
    let B = kept ? (sp.far[i] ? [150, 136, 110] : under ? BONE_D : BONE) : (sp.far[i] ? [110, 110, 108] : [158, 156, 150]);
    const wc = st.m[sp.ord[i]]; if (kept) B = WORN(B, wc);
    if (o.glow) B = B.map(c2 => Math.min(255, c2 + o.glow * 40));
    c.fillStyle = `rgb(${B[0] + v | 0},${B[1] + v | 0},${B[2] + v | 0})`; c.fillRect(X(x), Y(y), X(x + 1) - X(x), Y(y + 1) - Y(y));
    if (kept && S >= 3 && (wc === '2' || wc === '3')) { const n = 3, q = S / n; c.fillStyle = 'rgba(58,38,22,.8)'; // the cracks, at a third of a block
      for (let vv = 0; vv < n; vv++) for (let uu = 0; uu < n; uu++) if (boneCrack(wc, x, y, uu, vv, n)) c.fillRect(R(ox + x * S + uu * q), R(oy + y * S + vv * q), Math.max(1, Math.ceil(q)), Math.max(1, Math.ceil(q))); }
    if (top && S >= 4 && kept && !sp.far[i]) { c.fillStyle = 'rgba(255,250,235,.35)'; c.fillRect(X(x), Y(y), X(x + 1) - X(x), Math.max(1, S * 0.18)); }
  }
}
// the museum's case in the shop: the skeleton you're working on, with a tap to go and see the whole collection
function drawMuseumCase() {
  const x0 = -SW * 0.31, x1 = -SW * 0.035, y0 = H * 0.2, y1 = H * 0.52;
  const found = PIECES.filter(P => save.bones[P.id]).length, isNew = save.boneNew.length > 0;
  // the case: a dark wooden frame around glass
  ctx.fillStyle = '#2b1a0d'; rr(x0 - 6, y0 - 6, x1 - x0 + 12, y1 - y0 + 12, 6); ctx.fill();
  const gg = ctx.createLinearGradient(0, y0, 0, y1); gg.addColorStop(0, '#1c1712'); gg.addColorStop(1, '#100c09'); ctx.fillStyle = gg; ctx.fillRect(x0, y0, x1 - x0, y1 - y0);
  // v44: only a finished skeleton is shown in the glass (the most recent one); otherwise a crate of mystery bones
  const fin = SPECIES.filter(s2 => spDone(s2) && save.boneDone[s2.id] === 2), last = fin.length ? fin.reduce((a, b) => (save.boneOrder || []).indexOf(b.id) > (save.boneOrder || []).indexOf(a.id) ? b : a) : null;
  const lg = ctx.createRadialGradient((x0 + x1) / 2, y0, 4, (x0 + x1) / 2, y0 + 20, (x1 - x0) * 0.7); lg.addColorStop(0, 'rgba(255,220,160,.16)'); lg.addColorStop(1, 'rgba(255,220,160,0)'); ctx.fillStyle = lg; ctx.fillRect(x0, y0, x1 - x0, y1 - y0);
  // v58 (Dexter: the doors should open onto "the actual thing", not a box): the glass now shows the museum hall itself,
  // the very page the dive opens on, cropped to the glass the same way the museum is while you dive into it
  { const snap = caseSnap(); if (snap) { const r = caseCover(x1 - x0, y1 - y0, snap.width, snap.height); ctx.save(); ctx.beginPath(); ctx.rect(x0, y0, x1 - x0, y1 - y0); ctx.clip();
      ctx.imageSmoothingEnabled = true; ctx.imageSmoothingQuality = 'high'; ctx.drawImage(snap, x0 + r.x, y0 + r.y, r.w, r.h); ctx.restore();
      ctx.fillStyle = `rgba(16,12,9,${0.35 * (1 - caseFx.door)})`; ctx.fillRect(x0, y0, x1 - x0, y1 - y0); } } // a little dim behind closed glass
  ctx.fillStyle = 'rgba(255,255,255,.05)'; ctx.beginPath(); ctx.moveTo(x0 + (x1 - x0) * 0.62, y0); ctx.lineTo(x0 + (x1 - x0) * 0.72, y0); ctx.lineTo(x0 + (x1 - x0) * 0.5, y1); ctx.lineTo(x0 + (x1 - x0) * 0.4, y1); ctx.fill();
  // two glass doors, hinged at the sides; they swing open (narrowing in perspective) when the case is tapped
  const o = caseFx.door, hw = (x1 - x0) / 2, ww = hw * Math.max(0.06, Math.cos(o * Math.PI * 0.47));
  for (const side of [0, 1]) {
    const hx = side ? x1 : x0, dx = side ? -ww : ww, sk = o * 10; // the free edge swings toward you: a touch taller
    ctx.fillStyle = `rgba(170,210,230,${0.07 + o * 0.08})`; ctx.strokeStyle = '#5a3a1c'; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.moveTo(hx, y0); ctx.lineTo(hx + dx, y0 - sk); ctx.lineTo(hx + dx, y1 + sk); ctx.lineTo(hx, y1); ctx.closePath(); ctx.fill(); ctx.stroke();
    ctx.strokeStyle = `rgba(255,255,255,${0.18 + o * 0.25})`; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(hx + dx * 0.25, y0 + 10); ctx.lineTo(hx + dx * 0.55, y1 - 10); ctx.stroke(); // glint
    ctx.fillStyle = '#d9a441'; ctx.fillRect(hx + dx * 0.88 - 2, (y0 + y1) / 2 - 7, 4, 14); // brass handle
  }
  ctx.font = '700 11px "Pixelify Sans", system-ui, sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.fillStyle = 'rgba(243,194,90,.85)'; ctx.fillText(`MUSEUM  ${found}/${PIECES.length}`, (x0 + x1) / 2, y0 + 12);
  if (isNew) { const a = 0.6 + 0.4 * Math.sin(tNow * 5); ctx.fillStyle = `rgba(255,220,130,${a})`; rr(x1 - 44, y0 + 4, 38, 16, 8); ctx.fill(); ctx.fillStyle = '#2b1a0d'; ctx.font = '700 10px "Pixelify Sans", system-ui, sans-serif'; ctx.fillText('NEW', x1 - 25, y0 + 12.5); }
  ctx.fillStyle = 'rgba(234,223,206,.5)'; ctx.font = '600 10px "Pixelify Sans", system-ui, sans-serif'; ctx.fillText('Tap to visit', (x0 + x1) / 2, y1 + 14);
  ctx.textBaseline = 'alphabetic'; ctx.textAlign = 'left';
  shop.caseBox = { x0: x0 - 6, x1: x1 + 6, y0: y0 - 6, y1: y1 + 22 };
  shop.caseView = { x0, x1, y0, y1 };
}
// v58: how a museum-sized picture (mw x mh) covers a glass of gw x gh: one scale, centred, cropped at the sides
function caseCover(gw, gh, mw, mh) { const k = Math.max(gw / mw, gh / mh); return { k, w: mw * k, h: mh * k, x: (gw - mw * k) / 2, y: (gh - mh * k) / 2 }; }
// v58: a picture of the museum page you'd walk into, at the museum's own size, redrawn only when that changes
const caseShot = { cv: null, key: '' };
// v62: the page the case shows and the museum opens on: new pieces first, else the skeleton you're working on, but if
// you haven't found any of that one yet, the last one you finished (an empty hall behind the glass looked broken)
function caseMuPage() {
  const first = save.boneNew.length ? PIECE_BY[save.boneNew[0]] : null; if (first) return SPECIES.indexOf(first.sp);
  const cur = curSpecies(); if (cur && cur.P.some(P => save.bones[P.id])) return SPECIES.indexOf(cur);
  const ord = (save.boneOrder || []).filter(id => SPECIES.some(s2 => s2.id === id && spDone(s2)));
  return ord.length ? SPECIES.findIndex(s2 => s2.id === ord[ord.length - 1]) : SPECIES.indexOf(cur);
}
function caseSnap() {
  if (mu.open) return caseShot.cv; // the real thing is on screen; keep the last picture
  const w = Math.round(window.innerWidth), h = Math.round(window.innerHeight); if (w < 50 || h < 50) return caseShot.cv;
  const p = caseMuPage(), sp = SPECIES[p]; if (!sp) return caseShot.cv;
  const key = [w, h, p, sp.P.filter(P => save.bones[P.id]).map(P => P.id + (save.bones[P.id].m || '')).join(), save.boneDone[sp.id] || 0, save.boneNew.length].join('|');
  if (caseShot.cv && caseShot.key === key) return caseShot.cv;
  const cv = caseShot.cv || (caseShot.cv = document.createElement('canvas')); cv.width = w; cv.height = h; caseShot.key = key;
  const c = cv.getContext('2d'), keep = { w: mu.w, h: mu.h, x: mu.x, page: mu.page, cheer: mu.cheer, sel: mu.sel, fly: mu.fly, tags: mu.tags, hide: mu.hide, plaque: mu.plaque, tray: mu.tray };
  try { mu.w = w; mu.h = h; mu.x = p; mu.page = p; mu.cheer = null; mu.sel = null; mu.fly = []; mu.tags = []; mu.hide = new Set(); mu.plaque = null; mu.tray = null; /* v62: the page at rest */ if (!mu.bg || mu.bgKey !== w + 'x' + h) muPaintBg();
    c.imageSmoothingEnabled = false; c.drawImage(mu.bg, 0, 0, mu.bg.width * MSP, mu.bg.height * MSP); muPage(c, sp, p);
  } catch (e) { } finally { Object.assign(mu, keep); }
  return cv;
}
// The museum case: tapping it opens the doors, the camera dives into the glass, then the museum takes over the screen.
// Leaving plays it backwards. caseFx.door 0..1 is the doors, caseFx.zoom 0..1 the dive.
const caseFx = { door: 0, zoom: 0, dir: 0 };
function caseEnter() { if (caseFx.dir || mu.open) return; caseFx.dir = 1; sfx('whirr', 0.7, 0.1); sfx('click', 1, 0.05); }
// v40: no fade any more. As soon as the doors are open the museum itself appears inside the glass, pinned to the case,
// and grows with the dive until it fills the screen; leaving shrinks it back into the case before the doors close.
function caseStep(dt) {
  if (caseFx.dir > 0) {
    if (caseFx.door < 1) caseFx.door = Math.min(1, caseFx.door + dt / 0.4);
    else {
      if (!mu.open) museumOpen();
      caseFx.zoom = Math.min(1, caseFx.zoom + dt / 0.6); caseMuseumRect();
      if (caseFx.zoom >= 1) { caseFx.dir = 0; caseMuseumRect(true); }
    }
  } else if (caseFx.dir < 0) {
    if (caseFx.zoom > 0) { caseFx.zoom = Math.max(0, caseFx.zoom - dt / 0.55); caseMuseumRect(); if (caseFx.zoom <= 0) museumHide(); }
    else { caseFx.door = Math.max(0, caseFx.door - dt / 0.35); if (caseFx.door <= 0) { caseFx.dir = 0; sfx('click', 0.8, 0.05); } }
  }
}
// where the case's glass is on screen right now (the same sums as caseZoomXf), and the museum laid over it
function caseMuseumRect(done) {
  const el = document.getElementById('museum'), v = shop.caseView;
  if (done || !v) { el.style.transform = ''; el.style.clipPath = ''; el.style.pointerEvents = ''; return; }
  const ez = caseFx.zoom, e = ez * ez * (3 - 2 * ez), cx = (v.x0 + v.x1) / 2, cy = (v.y0 + v.y1) / 2;
  const z = 1 + e * (Math.max(W / (v.x1 - v.x0), H / (v.y1 - v.y0)) * 1.08 - 1);
  const X = x => vox + ((x - cx) * z + cx + (camX + W / 2 - cx) * e - camX) * vs, Y = y => voy + ((y - cy) * z + cy + (H / 2 - cy) * e) * vs;
  const MW = el.offsetWidth || 1, MH = el.offsetHeight || 1, k = e;
  const x0 = X(v.x0) * (1 - k), y0 = Y(v.y0) * (1 - k), x1 = X(v.x1) * (1 - k) + MW * k, y1 = Y(v.y1) * (1 - k) + MH * k;
  // v58: one scale (no stretching), cropped to the glass, so it lines up with the picture of the hall in the case
  const r = caseCover(x1 - x0, y1 - y0, MW, MH), ix = Math.max(0, -r.x / r.k), iy = Math.max(0, -r.y / r.k);
  el.style.transformOrigin = '0 0'; el.style.transform = `translate(${(x0 + r.x).toFixed(1)}px,${(y0 + r.y).toFixed(1)}px) scale(${r.k.toFixed(4)})`;
  el.style.clipPath = `inset(${iy.toFixed(1)}px ${ix.toFixed(1)}px)`;
  el.style.pointerEvents = 'none';
}
// applied to the world transform in render(): scale around the case so it fills the screen
function caseZoomXf() {
  const v = shop.caseView; if (!caseFx.zoom || !v) return;
  const e = caseFx.zoom * caseFx.zoom * (3 - 2 * caseFx.zoom), cx = (v.x0 + v.x1) / 2, cy = (v.y0 + v.y1) / 2;
  const z = 1 + e * (Math.max(W / (v.x1 - v.x0), H / (v.y1 - v.y0)) * 1.08 - 1);
  ctx.translate(cx + (camX + W / 2 - cx) * e, cy + (H / 2 - cy) * e); ctx.scale(z, z); ctx.translate(-cx, -cy);
}

