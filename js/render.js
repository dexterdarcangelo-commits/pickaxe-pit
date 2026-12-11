"use strict";
// Part of Pickaxe Pit. All js/ files share one global scope, loaded in the order index.html lists them. See CLAUDE.md.
// ---------- rendering ----------
function fingerGuide() {
  const Gp = wpt(0, 0);
  if (pick.held && fingerCur) {
    const d = Math.hypot(fingerCur.x - Gp.x, fingerCur.y - Gp.y);
    if (d > 6) {
      ctx.strokeStyle = `rgba(243,181,74,${Math.min(0.5, d / 60)})`; ctx.lineWidth = 1.5; ctx.setLineDash([3, 4]);
      ctx.beginPath(); ctx.moveTo(Gp.x, Gp.y); ctx.lineTo(fingerCur.x, fingerCur.y); ctx.stroke(); ctx.setLineDash([]);
    }
    ctx.beginPath(); ctx.arc(fingerCur.x, fingerCur.y, 7, 0, Math.PI * 2);
    ctx.strokeStyle = 'rgba(243,181,74,.45)'; ctx.lineWidth = 1.5; ctx.stroke();
  }
}
function drawTool() {
  if (pick.tool === 'pick') { drawPick(); return; }
  const ux = Math.cos(pick.th), uy = Math.sin(pick.th), nx = -uy, ny = ux, P = (a, b) => { const p = wpt(a, b); return [p.x, p.y]; };
  ctx.lineCap = 'round';
  // v43: pixel sprites, like the pick
  const G0 = wpt(0, 0);
  if (pick.tool === 'fist') drawSprite(ctx, sprGet('fist', sprFist), G0.x, G0.y, pick.th, Math.max(TAP, Math.round(pick.rf * 2.4 / 14 * 2) / 2));
  else if (pick.tool === 'chisel') { const L = Math.round(pick.Lc / TAP); drawSprite(ctx, sprGet('chisel:' + L, () => sprChisel(L)), G0.x, G0.y, pick.th); }
  else if (pick.tool === 'drill') { const fl = Math.cos(pick.th) < 0, hq = Math.round(drill.heat * 10) / 10, ph = Math.floor(drill.spin) % 3, L = Math.round(pick.Ld);
    drawSprite(ctx, sprGet(`drill:${L}:${hq}:${fl}:${ph}`, () => sprDrill(L, hq, fl, ph)), G0.x, G0.y, pick.th);
    if (drill.heat > 0.45) { const t = wpt(pick.Ld * 0.8, 0), k = (drill.heat - 0.45) / 0.55, r = 8 + k * 18, rg = ctx.createRadialGradient(t.x, t.y, 1, t.x, t.y, r); rg.addColorStop(0, `rgba(255,${120 + (1 - k) * 60 | 0},40,${k * 0.55})`); rg.addColorStop(1, 'rgba(255,80,20,0)'); ctx.fillStyle = rg; ctx.fillRect(t.x - r, t.y - r, r * 2, r * 2); }
    drawDrillGauge(); }
  else if (pick.tool === 'vacuum') { const L = Math.round(pick.Lv); drawSprite(ctx, sprGet('vac:' + L, () => sprVacuum(L)), G0.x, G0.y, pick.th);
    if (pick.held) { const m = wpt(L, 0), R = vacReach(); ctx.strokeStyle = 'rgba(220,235,230,.10)'; ctx.lineWidth = 1; ctx.setLineDash([3, 6]); for (const da of [-0.6, 0, 0.6]) { const a = pick.th + da; ctx.lineDashOffset = tNow * 60; ctx.beginPath(); ctx.moveTo(m.x + Math.cos(a) * R, m.y + Math.sin(a) * R); ctx.lineTo(m.x + Math.cos(a) * 8, m.y + Math.sin(a) * 8); ctx.stroke(); } ctx.setLineDash([]); } }
  else if (isScoop()) { const sv = pick.tool === 'sieve'; drawSprite(ctx, sprGet('shovel:' + Math.round(pick.Ls) + sv, () => sprShovel(pick.Ls, pick.blade0, pick.blade1, sv)), G0.x, G0.y, pick.th); }
  fingerGuide();
}
// v45: the drill's heat gauge, over the drill: green, then amber, then red past the line where it starts to slow
function drawDrillGauge() {
  const D = drill; if (!pick.held && D.heat < 0.05) return;
  const g = wpt(pick.Ld * 0.2, 0), w = 44, h = 6, x = Math.round(g.x - w / 2), y = Math.round(Math.max(14, g.y - pick.Ld * 0.42 - 16));
  ctx.fillStyle = 'rgba(12,8,6,.85)'; ctx.fillRect(x - 2, y - 2, w + 4, h + 4);
  const k = D.heat, col = D.jam ? (Math.sin(tNow * 14) > 0 ? '#ff3a20' : '#7a1408') : k < 0.5 ? '#7ad06a' : k < 0.8 ? '#f0b440' : '#ff5a2a';
  ctx.fillStyle = '#3a2a20'; ctx.fillRect(x, y, w, h); ctx.fillStyle = col; ctx.fillRect(x, y, Math.round(w * k), h);
  ctx.fillStyle = 'rgba(255,255,255,.7)'; ctx.fillRect(x + Math.round(w * 0.8), y - 2, 1, h + 4);
  if (D.jam || k > 0.8) { ctx.font = '700 10px "Pixelify Sans", system-ui, sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'bottom'; ctx.fillStyle = D.jam ? '#ff8a6a' : '#ffd08a'; ctx.fillText(D.jam ? 'TOO HOT' : 'HOT', x + w / 2, y - 3); ctx.textAlign = 'left'; ctx.textBaseline = 'alphabetic'; }
}
function drawPick() {
  const ux = Math.cos(pick.th), uy = Math.sin(pick.th), nx = -uy, ny = ux;
  const { hw, hf, Lh, Lg, Lb, thk } = pick;
  const P = (a, b) => { const p = wpt(a, b); return [p.x, p.y]; };
  const Gp = wpt(0, 0), B = wpt(Lg, 0), butt = wpt(-Lb, 0);
  let jx = 0, jy = 0;
  if (pick.stuck && pick.stuck.tension > 0.2) { const k = pick.stuck.tension; jx = (Math.random() - 0.5) * k * 1.5; jy = (Math.random() - 0.5) * k * 1.5; }
  ctx.save(); ctx.translate(jx, jy);
  if (pick.locked) { // fully charged: an aura round the head and sparks drifting off it
    const h = wpt(pick.Lg, pick.hw * 0.3), pr = 0.75 + 0.25 * Math.sin(tNow * 9);
    const ag = ctx.createRadialGradient(h.x, h.y, 2, h.x, h.y, pick.hw * 1.5);
    ag.addColorStop(0, `rgba(255,236,150,${0.45 * pr})`); ag.addColorStop(0.5, `rgba(255,170,60,${0.22 * pr})`); ag.addColorStop(1, 'rgba(255,140,40,0)');
    ctx.save(); ctx.globalCompositeOperation = 'lighter'; ctx.fillStyle = ag; ctx.beginPath(); ctx.arc(h.x, h.y, pick.hw * 1.5, 0, Math.PI * 2); ctx.fill(); ctx.restore();
    if (Math.random() < 0.5) { const t = wpt(pick.tipLoc.a, pick.tipLoc.b); spawnSparks(t.x + (Math.random() - 0.5) * 10, t.y + (Math.random() - 0.5) * 10, (Math.random() - 0.5) * 120, -60 - Math.random() * 80, 1, true); }
  }
  if (pick.trail.length > 2 && pick.charge > 0.3) {
    ctx.lineCap = 'round';
    for (let k = 1; k < pick.trail.length; k++) {
      const a = pick.trail[k - 1], b = pick.trail[k];
      ctx.strokeStyle = `rgba(255,${150 + pick.charge * 80 | 0},60,${(k / pick.trail.length) * pick.charge * 0.7})`;
      ctx.lineWidth = 2 + pick.charge * 5 * (k / pick.trail.length);
      ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.stroke();
    }
  }
  const tipP = P(pick.tipLoc.a, pick.tipLoc.b);
  if (pick.charge > 0.2) {
    const rg = ctx.createRadialGradient(tipP[0], tipP[1], 1, tipP[0], tipP[1], 10 + pick.charge * 26);
    rg.addColorStop(0, `rgba(255,200,90,${0.35 + pick.charge * 0.5})`); rg.addColorStop(1, 'rgba(255,140,40,0)');
    ctx.fillStyle = rg; ctx.beginPath(); ctx.arc(tipP[0], tipP[1], 10 + pick.charge * 26, 0, Math.PI * 2); ctx.fill();
  }
  // v43: the pick is a pixel sprite now. Heat, skin glows and the charged shine change its colours, in a few steps so
  // the few sprites they need are made once and reused.
  const heat = Math.round(clamp(pick.heat * 0.85, 0, 1) * 10) / 10; // red-hot head after fast mining (looks only, no penalty)
  // like real steel: the metal first goes a dull dark red, then cherry, then orange. It never passes through white.
  const skin = pickSkin(), hc = skin ? skin.head : lvOf('pick').col, k1 = Math.min(1, heat * 2), k2 = Math.max(0, heat * 2 - 1);
  const hot = (m, dull, bright) => [0, 1, 2].map(i => (m[i] + (dull[i] - m[i]) * k1) + (bright[i] - dull[i]) * k2 | 0);
  let hd = [hot(hc[0], [92, 22, 14], [170, 40, 20]), hot(hc[1], [140, 34, 18], [255, 120, 40]), hot(hc[2], [104, 26, 14], [200, 60, 25])];
  const q4 = v => Math.round(v * 4) / 4;
  if (skin && skin.molten) hd = hd.map(c => mixc(c, [255, 140, 30], 0.15 + 0.15 * q4(0.5 + 0.5 * Math.sin(tNow * 5))));
  if (skin && skin.voidy) hd = hd.map(c => mixc(c, [150, 90, 255], 0.1 + 0.12 * q4(0.5 + 0.5 * Math.sin(tNow * 2.3))));
  const hl = pick.locked ? 0.15 + 0.35 * q4(0.5 + 0.5 * Math.sin(tNow * 9)) : 0;
  // v64: the gilded and glass picks catch the light: a band of shine sweeps across the head every couple of seconds
  let sh = -1; if (skin && skin.shine) { const per = skin.glass ? 3.4 : 2.4, ph = (tNow % per) / per; if (ph < 0.4) sh = Math.round(ph / 0.4 * 12) / 12; }
  const glass = !!(skin && skin.glass && heat < 0.3);
  const S = sprGet('pick:' + Math.round(pick.Lg) + ':' + Math.round(pick.hw) + ':' + hd.join('/') + ':' + hl + ':' + sh + ':' + glass, () => sprPick(hd, hl, sh, glass));
  const B2 = wpt(Lg, hw * 0.3);
  if (heat > 0.15) { const rg = ctx.createRadialGradient(B2.x, B2.y, 2, B2.x, B2.y, 20 + heat * 26); rg.addColorStop(0, `rgba(255,70,20,${heat * 0.6})`); rg.addColorStop(1, 'rgba(255,70,20,0)'); ctx.fillStyle = rg; ctx.beginPath(); ctx.arc(B2.x, B2.y, 20 + heat * 26, 0, Math.PI * 2); ctx.fill(); }
  if (glass) drawGlassUnder(S, Gp.x, Gp.y, pick.th);
  drawSprite(ctx, S, Gp.x, Gp.y, pick.th);
  if (sh > 0.3 && sh < 0.7 && skin.shine && !glass && Math.random() < 0.15) { const q = P(Lg + (Math.random() - 0.5) * thk * 2, -hf * Math.random()); spawnSparks(q[0], q[1], 0, -20, 1, true); } // the gold glints as the shine passes
  if (skin && skin.molten && Math.random() < 0.06) spawnSparks(tipP[0], tipP[1], 0, -80, 1, true);
  if (skin && skin.sparkle && Math.random() < 0.05) { const q = P(Lg + (Math.random() - 0.5) * thk * 2, -hf * Math.random()); spawnSparks(q[0], q[1], 0, -30, 1, false); }
  ctx.restore();
  fingerGuide();
}

function bagPath() {
  const P = bag.pts, N = P.length;
  ctx.beginPath();
  const m0x = (P[N - 1].x + P[0].x) / 2, m0y = (P[N - 1].y + P[0].y) / 2;
  ctx.moveTo(m0x, m0y);
  for (let i = 0; i < N; i++) { const a = P[i], b = P[(i + 1) % N]; ctx.quadraticCurveTo(a.x, a.y, (a.x + b.x) / 2, (a.y + b.y) / 2); }
  ctx.closePath();
}
// ---------- v47: the sack as pixel art ----------
// Every frame the soft mesh is rasterized onto a grid of BAGP-px blocks that stays square to the screen (like the tools):
// a back layer (the dark inside), a cloth layer (2-3 leather shades, dithered, cords, skin pattern; mesh gaps left
// open so the stone shows through) and a line layer (outline, rope, pocket, rivets, hoop, drawstring ends), which stays
// solid while the cloth goes see-through under your finger. The physics underneath is unchanged.
const BAGP = 2; // v49: the same 2 px art pixel as the rocks and tools (was 3, with a 1 px opening)
const bagBufs = { back: null, cloth: null, line: null, w: 0, h: 0 };
const rgbOf = (c, f) => { const m = /^#/.test(c) ? hx(c) : c.match(/[\d.]+/g).slice(0, 3).map(Number); return f ? mixc(m, f[0], f[1]) : m; };
const BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5];
function bagBuf(k, w, h) {
  let B = bagBufs[k];
  if (!B || B.cv.width < w || B.cv.height < h) { const cv = document.createElement('canvas'); cv.width = Math.max(w, B ? B.cv.width : 0); cv.height = Math.max(h, B ? B.cv.height : 0); B = bagBufs[k] = { cv, c: cv.getContext('2d') }; B.img = B.c.createImageData(cv.width, cv.height); }
  B.img.data.fill(0); return B;
}
let bagPix = null; // this frame's raster: { x0, y0, w, h }
let bagKey = 0, bagMasks = { n: 0, ins: null, patch: null, cord: null };
// v49: a fingerprint of everything the raster depends on; when it's unchanged (the sack is resting) last frame's pixels are reused
function bagHash(lv, ps) {
  let h = 17;
  for (const q of bag.pts) h = (h * 31 + Math.round(q.x) * 7 + Math.round(q.y)) | 0;
  for (const t of bag.tails) for (const q of t) h = (h * 31 + Math.round(q.x) * 7 + Math.round(q.y)) | 0;
  h = (h * 31 + (save.lv.pouch || 1) * 101 + bag.pocket.em * 7 + bag.pocket.ru * 13 + (bag.pocketPop > 0 ? Math.round(bag.pocketPop * 20) : 0)) | 0;
  if (ps) { h = (h * 31 + ps.a.length * 3 + (ps.cord || '').length) | 0; for (let k = 0; k < ps.a.length; k++) h = (h * 31 + ps.a.charCodeAt(k)) | 0; if (ps.stars || ps.lava) h = (h * 31 + Math.floor(tNow * 10)) | 0; }
  return h;
}
function bagRaster() {
  const P = bag.pts, N = bag.N, ap = BAGP, lv = pouchLv(), ps = pouchSkin();
  const key = bagHash(lv, ps); if (key === bagKey && bagPix) return; bagKey = key;
  let mx0 = 1e9, my0 = 1e9, mx1 = -1e9, my1 = -1e9;
  for (const q of P) { mx0 = Math.min(mx0, q.x); my0 = Math.min(my0, q.y); mx1 = Math.max(mx1, q.x); my1 = Math.max(my1, q.y); }
  for (const t of bag.tails) for (const q of t) { mx0 = Math.min(mx0, q.x); my0 = Math.min(my0, q.y); mx1 = Math.max(mx1, q.x); my1 = Math.max(my1, q.y); }
  const x0 = Math.floor((mx0 - 10) / ap), y0 = Math.floor((my0 - 14) / ap), w = Math.ceil((mx1 + 10) / ap) - x0 + 1, h = Math.ceil((my1 + 10) / ap) - y0 + 1;
  if (w > 360 || h > 360 || !isFinite(w + h)) { bagPix = null; return; }
  const Bk = bagBuf('back', w, h), Bc = bagBuf('cloth', w, h), Bl = bagBuf('line', w, h), W2 = Bk.cv.width;
  const Dk = Bk.img.data, Dc = Bc.img.data, Dl = Bl.img.data;
  if (bagMasks.n < w * h) bagMasks = { n: w * h, ins: new Uint8Array(w * h), patch: new Uint8Array(w * h), cord: new Uint8Array(w * h) };
  const ins = bagMasks.ins, patch = bagMasks.patch, cord = bagMasks.cord; ins.fill(0, 0, w * h); patch.fill(0, 0, w * h); cord.fill(0, 0, w * h);
  // scanline fill of a polygon into a mask
  const fillPoly = (Q, M) => { for (let j = 0; j < h; j++) { const y = (y0 + j + 0.5) * ap, xs = [];
      for (let k = 0, n = Q.length; k < n; k++) { const a = Q[k], b = Q[(k + 1) % n]; if ((a.y > y) !== (b.y > y)) xs.push(a.x + (y - a.y) / (b.y - a.y) * (b.x - a.x)); }
      xs.sort((a, b) => a - b);
      for (let k = 0; k + 1 < xs.length; k += 2) { const i0 = Math.max(0, Math.ceil(xs[k] / ap - 0.5 - x0)), i1 = Math.min(w - 1, Math.floor(xs[k + 1] / ap - 0.5 - x0)); for (let i = i0; i <= i1; i++) M[j * w + i] = 1; } } };
  fillPoly(P, ins);
  const c = bag.cen, m = N >> 1;
  if (lv.sift) { const Q = []; for (let k = m - SIFT_SPAN; k <= m + SIFT_SPAN; k++) Q.push(P[k]); for (let k = m + SIFT_SPAN; k >= m - SIFT_SPAN; k--) Q.push({ x: P[k].x + (c.x - P[k].x) * 0.45, y: P[k].y + (c.y - P[k].y) * 0.45 }); fillPoly(Q, patch); }
  const line = (ax, ay, bx, by, M, v = 1) => { let i = Math.floor(ax / ap) - x0, j = Math.floor(ay / ap) - y0; const ie = Math.floor(bx / ap) - x0, je = Math.floor(by / ap) - y0, di = Math.abs(ie - i), dj = -Math.abs(je - j), si = i < ie ? 1 : -1, sj = j < je ? 1 : -1; let e = di + dj;
    for (let n = 0; n < 400; n++) { if (i >= 0 && j >= 0 && i < w && j < h) M[j * w + i] = v; if (i === ie && j === je) break; const e2 = 2 * e; if (e2 >= dj) { e += dj; i += si; } if (e2 <= di) { e += di; j += sj; } } };
  // the cords between points of the loop, so every cell visibly stretches
  for (let k = 2; k < N / 2; k += 2) { line(P[k].x, P[k].y, P[N - 2 - k].x, P[N - 2 - k].y, cord); line(P[N - 1 - k].x, P[N - 1 - k].y, P[k + 1].x, P[k + 1].y, cord); }
  const A = ps ? rgbOf(ps.a) : [165, 132, 90], Bb = ps ? rgbOf(ps.b) : [94, 67, 41];
  const ramp = [mixc(Bb, [0, 0, 0], 0.15), mixc(A, Bb, 0.55), A, mixc(A, [255, 240, 210], 0.28)]; // shadow, low, mid, lit
  const OL = mixc(Bb, [12, 8, 6], 0.65), CORD = ps && ps.cord ? rgbOf(ps.cord) : mixc(Bb, [20, 12, 6], 0.45), ROPE = ps ? rgbOf(ps.rope) : [197, 157, 99];
  const set = (D, i, j, col, al = 255) => { if (i < 0 || j < 0 || i >= w || j >= h) return; const d = (j * W2 + i) * 4; D[d] = col[0]; D[d + 1] = col[1]; D[d + 2] = col[2]; D[d + 3] = al; };
  const I = (i, j) => i >= 0 && j >= 0 && i < w && j < h && ins[j * w + i];
  // light from the upper left of the sack, three bands with a dither between them
  const bw = Math.max(8, (mx1 - mx0) / ap), bh = Math.max(8, (my1 - my0) / ap), lx = (c.x - (mx1 - mx0) * 0.2) / ap - x0, ly = (c.y - (my1 - my0) * 0.25) / ap - y0;
  for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) {
    if (!ins[j * w + i]) continue;
    set(Dk, i, j, [26, 18, 12]);
    if (!I(i - 1, j) || !I(i + 1, j) || !I(i, j - 1) || !I(i, j + 1)) { set(Dl, i, j, OL); continue; }
    const gi = i + x0, gj = j + y0;
    if (patch[j * w + i]) { // the wire mesh: a square grid of iron, open in between
      const sp = lv.sift >= 2 ? 4 : 3, on = ((gi + gj) % sp + sp) % sp === 0 || ((gi - gj) % sp + sp) % sp === 0;
      if (on) set(Dl, i, j, lv.sift >= 2 ? [112, 116, 124] : [168, 174, 182]);
      else if (!patch[j * w + i - 1] || !patch[j * w + i + 1] || !patch[(j - 1) * w + i] || !patch[(j + 1) * w + i]) set(Dl, i, j, (gi + gj) & 1 ? [228, 212, 176] : OL); // the seam
      continue;
    }
    const d = Math.hypot((i - lx) / bw, (j - ly) / bh) * 2.4 + (BAYER[(gj & 3) * 4 + (gi & 3)] / 16 - 0.5) * 0.35;
    let col = !I(i, j - 2) || !I(i - 2, j) ? ramp[3] : !I(i, j + 2) || !I(i + 2, j) ? ramp[0] : d < 0.55 ? ramp[3] : d < 1.05 ? ramp[2] : d < 1.5 ? ramp[1] : ramp[0];
    if (cord[j * w + i]) col = mixc(col, CORD, 0.4);
    if (ps) {
      if (ps.stripes && ((gi + gj) & 3) === 0) col = mixc(col, CORD, 0.6);
      if (ps.scales && (gj % 3 === 0) && ((gi + ((gj / 3 | 0) & 1) * 2) & 3) < 2) col = mixc(col, [10, 40, 16], 0.4);
      if (ps.stars) { const hv = hash(gi, gj); if (hv > 0.975) { const tw = Math.max(0, Math.sin(tNow * 2 + hv * 300)); col = mixc(col, [255, 240, 190], 0.3 + 0.7 * tw); } }
      if (ps.lava && hash(gi * 3, gj) > 0.95) col = mixc(col, [255, 120 + 40 * Math.sin(tNow * 3 + gi) | 0, 30], 0.75);
      if (ps.patches) { const pk = (Math.floor((i - bw * 0.2) / 6) + 7 * Math.floor((j - bh * 0.3) / 5)); if (pk >= 0 && pk < 3 && hash(pk, 71) > 0.2 && (i - bw * 0.2) >= 0 && (j - bh * 0.3) >= 0) col = mixc(col, [[138, 90, 58], [90, 110, 138], [154, 138, 90]][pk], 0.7); }
    }
    set(Dc, i, j, col);
  }
  // knots where the cords meet the edge
  for (let k = 2; k < N - 2; k += 2) set(Dl, Math.floor(P[k].x / ap) - x0, Math.floor(P[k].y / ap) - y0, OL);
  // brass rivets
  if (lv.half) for (let k = 3; k < N - 3; k += 3) { if (lv.sift && Math.abs(k - m) <= SIFT_SPAN) continue;
    const q = P[k], i = Math.floor((q.x + (c.x - q.x) * 0.16) / ap) - x0, j = Math.floor((q.y + (c.y - q.y) * 0.16) / ap) - y0;
    set(Dl, i, j, [236, 196, 96]); set(Dl, i + 1, j + 1, [90, 58, 18]); }
  // the gem pocket
  if (lv.pocket) {
    const q = pocketAt(), s = clamp(Math.max(20, b2w()) * 0.26, 12, 19) * (1 + 0.25 * bag.pocketPop), pw = Math.round(s / ap), ph = Math.round(s * 0.85 / ap), cs = Math.cos(q.ang), sn = Math.sin(q.ang), qi = q.x / ap - x0, qj = q.y / ap - y0;
    const PK = ps ? mixc(rgbOf(ps.b), [0, 0, 0], 0.15) : [74, 46, 24], R = Math.ceil(Math.max(pw, ph));
    for (let j = Math.floor(qj - R); j <= qj + R; j++) for (let i = Math.floor(qi - R); i <= qi + R; i++) {
      const dx = i + 0.5 - qi, dy = j + 0.5 - qj, u = dx * cs + dy * sn, v = -dx * sn + dy * cs;
      if (Math.abs(u) > pw / 2 || Math.abs(v) > ph / 2) continue;
      const edge = Math.abs(u) > pw / 2 - 1 || Math.abs(v) > ph / 2 - 1, inner = !edge && (Math.abs(u) > pw / 2 - 2 || Math.abs(v) > ph / 2 - 2);
      set(Dl, i, j, edge ? [36, 22, 12] : v < -ph / 2 + 2 ? mixc(PK, [255, 255, 255], 0.18) : inner && ((i + j + x0 + y0) & 1) ? ROPE : PK);
    }
    const n = Math.min(6, bag.pocket.em + bag.pocket.ru);
    for (let k = 0; k < n; k++) { const ruby = k < bag.pocket.ru, u = (n > 1 ? k / (n - 1) - 0.5 : 0) * (pw - 3), v = -ph / 2 - 1 - (k & 1);
      const i = Math.round(qi + u * cs - v * sn), j = Math.round(qj + u * sn + v * cs), col = ruby ? [224, 64, 94] : [79, 208, 142];
      set(Dl, i, j, col); set(Dl, i, j - 1, mixc(col, [255, 255, 255], 0.55)); set(Dl, i - 1, j, mixc(col, [0, 0, 0], 0.3)); set(Dl, i + 1, j, mixc(col, [0, 0, 0], 0.3)); }
  }
  mouthRaster(lv, ROPE, Dl, W2, x0, y0, w, h);
  for (const B of [Bk, Bc, Bl]) B.c.putImageData(B.img, 0, 0, 0, 0, w, h);
  bagPix = { x0, y0, w, h };
}
// v48 (Dexter: the drawstring at the hole was too blocky and read wrong at 3 px): the opening, the rope round it, the
// knot and the two loose ends are drawn on their own 1 px grid, three times finer than the cloth. The rope is twisted
// (light and dark strands slanting round it), the cloth puckers into it in short folds, and the loose ends are 2 px cords.
// v49: the opening on the sack's own 2 px grid (v48 had it on a 1 px grid, which looked finer than everything else).
// At this size detail has to be bold, not fine: a dark hole, a lit far lip, a 2-pixel rope ring with an outline and
// a dash every few pixels for the twist, a chunky knot, and two 1-pixel cord ends.
function mouthRaster(lv, ROPE, D, W2, X0, Y0, w, h) {
  const P = bag.pts, N = bag.N, L = P[0], R = P[N - 1], ap = BAGP, mx = (L.x + R.x) / 2, my = (L.y + R.y) / 2;
  const ang = Math.atan2(R.y - L.y, R.x - L.x), half = Math.hypot(R.x - L.x, R.y - L.y) / 2, cs = Math.cos(ang), sn = Math.sin(ang);
  const hx = half + 1, hy = 2 + half * 0.38, rw = 4, ox = hx + rw, oy = hy + rw, hoop = lv.sift >= 2;
  const set = (i, j, col) => { if (i < 0 || j < 0 || i >= w || j >= h) return; const d = (j * W2 + i) * 4; D[d] = col[0]; D[d + 1] = col[1]; D[d + 2] = col[2]; D[d + 3] = 255; };
  const RL = mixc(ROPE, [255, 248, 230], 0.3), RD = mixc(ROPE, [40, 24, 10], 0.45), OLc = [44, 28, 14], HOLE = [18, 12, 8], LIP = [58, 40, 24];
  // loose ends: a 1-pixel cord with a dark outline pixel either side where it bends, and a frayed tip
  for (const tail of bag.tails) {
    for (let k = 0; k + 1 < tail.length; k++) {
      const a = tail[k], b = tail[k + 1], n = Math.max(1, Math.ceil(Math.hypot(b.x - a.x, b.y - a.y) / (ap * 0.6)));
      for (let t = 0; t <= n; t++) { const px = a.x + (b.x - a.x) * t / n, py = a.y + (b.y - a.y) * t / n, i = Math.floor(px / ap) - X0, j = Math.floor(py / ap) - Y0;
        set(i, j + 1, OLc); }
    }
    for (let k = 0; k + 1 < tail.length; k++) {
      const a = tail[k], b = tail[k + 1], n = Math.max(1, Math.ceil(Math.hypot(b.x - a.x, b.y - a.y) / (ap * 0.6)));
      for (let t = 0; t <= n; t++) { const px = a.x + (b.x - a.x) * t / n, py = a.y + (b.y - a.y) * t / n, i = Math.floor(px / ap) - X0, j = Math.floor(py / ap) - Y0;
        set(i, j, ((k * 2 + (t > n / 2 ? 1 : 0)) & 1) ? ROPE : RL); }
    }
    const e = tail[tail.length - 1]; set(Math.floor(e.x / ap) - X0, Math.floor(e.y / ap) - Y0, RD);
  }
  // the ring, the hole and the hoop, sampled at the centre of each 2 px cell
  const R0 = Math.ceil((ox + 3) / ap) + 1, ci = mx / ap - X0, cj = my / ap - Y0;
  for (let j = Math.floor(cj - R0); j <= cj + R0; j++) for (let i = Math.floor(ci - R0); i <= ci + R0; i++) {
    const dx = (i + X0 + 0.5) * ap - mx, dy = (j + Y0 + 0.5) * ap - my, u = dx * cs + dy * sn, v = -dx * sn + dy * cs;
    const eh = Math.hypot(u / hx, v / hy), eo = Math.hypot(u / ox, v / oy);
    if (hoop && v < 0 && eo >= 1 && Math.hypot(u / (ox + 2.5), v / (oy + 2.5)) < 1) { set(i, j, v < -oy * 0.75 ? [214, 220, 228] : [128, 135, 144]); continue; }
    if (eo >= 1) continue;
    if (eh < 1) { set(i, j, v < -hy * 0.3 && eh > 0.5 ? LIP : HOLE); continue; }
    const band = (eo - hx / ox) / (1 - hx / ox);
    if (band > 0.62) { set(i, j, OLc); continue; }
    const th = Math.atan2(v / oy, u / ox), step = Math.floor((th + Math.PI) * (ox + oy) / 2 / (ap * 2.2));
    set(i, j, step % 3 === 0 ? RD : v < 0 ? RL : ROPE);
  }
  // the knot where the ends come out
  { const ki = Math.floor(L.x / ap) - X0, kj = Math.floor(L.y / ap) - Y0;
    for (let j = -2; j <= 2; j++) for (let i = -2; i <= 2; i++) { const d = Math.abs(i) + Math.abs(j); if (d > 3) continue; set(ki + i, kj + j, d === 3 || (d === 2 && (i === 0 || j === 0)) ? OLc : (i + j) & 1 ? ROPE : RL); } }
}
function blitBag(k, alpha) {
  if (!bagPix) return; const B = bagBufs[k], { x0, y0, w, h } = bagPix, ap = BAGP;
  const sm = ctx.imageSmoothingEnabled; ctx.imageSmoothingEnabled = false; const ga = ctx.globalAlpha; ctx.globalAlpha = ga * alpha;
  ctx.drawImage(B.cv, 0, 0, w, h, x0 * ap, y0 * ap, w * ap, h * ap); ctx.globalAlpha = ga; ctx.imageSmoothingEnabled = sm;
}
function drawBagBack() { if (bag.pocketPop > 0) bag.pocketPop = Math.max(0, bag.pocketPop - 0.05); bagRaster(); blitBag('back', 1); }
const b2w = () => bag.bbox ? Math.min(bag.bbox.x1 - bag.bbox.x0, bag.bbox.y1 - bag.bbox.y0) - 24 : 30;
function drawBagFront() {
  const a = bag.alpha, b = bag.bbox;
  blitBag('cloth', a * 0.94); blitBag('line', Math.max(a, 0.75));
  if (bag.siftFx > 0) bag.siftFx = Math.max(0, bag.siftFx - 0.08);
  ctx.font = '600 12px "Pixelify Sans", system-ui, sans-serif';
  ctx.textBaseline = 'bottom';
  ctx.fillStyle = 'rgba(234,223,206,.85)';
  if (shop.quote && shop.quoteT > 0.5) return; // on the bench, the golem's already reading it out
  // v46: how much ROOM is used (gems in the pocket take none, flat gold half), out of the sack's room
  const used = Math.ceil(bag.used || 0), cap = bagMax(), full = bagFull();
  const label = full ? `FULL ${used}/${cap}` : `${used}/${cap}`, lx = Math.max(camX + 6, b.x0), ly = b.y0 - 4;
  if (full) ctx.fillStyle = '#ffd37a';
  ctx.fillText(label, lx, ly);
  let w = ctx.measureText(label + '  ').width;
  const em = bag.gems + bag.pocket.em, ru = bag.rubies + bag.pocket.ru;
  if (bag.gold) { ctx.fillStyle = '#f3c25a'; ctx.fillText(`${bag.gold} gold`, lx + w, ly); w += ctx.measureText(`${bag.gold} gold  `).width; }
  if (em) { ctx.fillStyle = '#7dffb8'; ctx.fillText(`${em} emerald${em > 1 ? 's' : ''}`, lx + w, ly); w += ctx.measureText(`${em} emeralds  `).width; }
  if (ru) { ctx.fillStyle = '#ff8aa0'; ctx.fillText(`${ru} rub${ru > 1 ? 'ies' : 'y'}`, lx + w, ly); w += ctx.measureText(`${ru} rubies  `).width; }
}
// v47: loose rocks are little pixel sprites (2 px blocks, like the tools): outline, a lit top-left edge, a shaded
// bottom-right, made once per rock (again only when packing changes its size) and drawn on the pixel grid
const ROCKP = 2;
// the pixels of one rock: w x w, the rock's centre at (n, n)
function rockPixels(r, D, stride, ox, oy) {
  const s = r.shape, n = Math.ceil(r.r * 1.25 / ROCKP) + 1, w = n * 2 + 1;
  const Q = []; for (let k = 0; k < s.length; k += 2) Q.push({ x: s[k], y: s[k + 1] });
  const ins = (i, j) => i >= 0 && j >= 0 && i < w && j < w && inPoly(Q, (i - n) * ROCKP, (j - n) * ROCKP);
  const base = rgbOf(r.col), dark = rgbOf(r.shade), lit = mixc(base, [255, 250, 235], r.gem ? 0.45 : 0.3), low = mixc(base, dark, 0.45);
  for (let j = 0; j < w; j++) for (let i = 0; i < w; i++) {
    if (!ins(i, j)) continue;
    const col = !ins(i - 1, j) || !ins(i + 1, j) || !ins(i, j - 1) || !ins(i, j + 1) ? dark : !ins(i - 1, j - 1) ? lit : !ins(i + 1, j + 1) ? low : base;
    const d = ((oy + j) * stride + ox + i) * 4; D[d] = col[0]; D[d + 1] = col[1]; D[d + 2] = col[2]; D[d + 3] = 255;
  }
  if (r.gem) { const d = ((oy + n - 1) * stride + ox + n - 1) * 4; if (D[d + 3]) { D[d] = 255; D[d + 1] = 250; D[d + 2] = 245; } } // a bright facet
  return n;
}
// a rock as its own little canvas (the sorting table's rocks)
function rockSprite(r) {
  const key = Math.round(r.r * 2);
  if (r.spr && r.sprK === key) return r.spr;
  const n = Math.ceil(r.r * 1.25 / ROCKP) + 1, w = n * 2 + 1, cv = r.spr && r.spr.width === w ? r.spr : document.createElement('canvas');
  cv.width = cv.height = w; const c = cv.getContext('2d'), img = c.createImageData(w, w);
  rockPixels(r, img.data, w, 0, 0);
  c.putImageData(img, 0, 0); r.spr = cv; r.sprK = key; r.sprN = n;
  return cv;
}
// v52: the mine's rocks all live on one sprite sheet (16 x 16 slots). Every rock drawn from the same image lets the
// browser batch them; 400 separate little canvases were 400 separate textures to switch between each frame.
const RA = { cv: null, c: null, S: 16, N: 32, owner: [], free: [], img: null, frame: 0 };
function rockSlot(r) {
  const key = Math.round(r.r * 2);
  if (r.slot >= 0 && RA.owner[r.slot] === r && r.slotK === key) return true;
  if (!RA.cv) { RA.cv = document.createElement('canvas'); RA.cv.width = RA.cv.height = RA.S * RA.N; RA.c = RA.cv.getContext('2d'); RA.img = RA.c.createImageData(RA.S, RA.S);
    for (let k = RA.N * RA.N - 1; k >= 0; k--) { RA.free.push(k); RA.owner[k] = null; } }
  const w = (Math.ceil(r.r * 1.25 / ROCKP) + 1) * 2 + 1; if (w > RA.S) return false;
  if (!(r.slot >= 0 && RA.owner[r.slot] === r)) {
    if (!RA.free.length) rockSlotsReclaim(0);
    if (!RA.free.length) return false;
    r.slot = RA.free.pop(); RA.owner[r.slot] = r;
  }
  RA.img.data.fill(0); r.sprN = rockPixels(r, RA.img.data, RA.S, 0, 0); r.slotK = key;
  RA.c.putImageData(RA.img, (r.slot % RA.N) * RA.S, ((r.slot / RA.N) | 0) * RA.S);
  return true;
}
// slots of rocks that haven't been drawn for a while (gone into the lava, sold, crumbled) go back on the free list
function rockSlotsReclaim(age) { for (let k = 0; k < RA.owner.length; k++) { const o = RA.owner[k]; if (o && (o.seenF || 0) < RA.frame - age) { RA.owner[k] = null; o.slot = -1; RA.free.push(k); } } }
// draw a rock's body into context c (the screen or the rubble layer), offset dx
function blitRock(c, r, dx) {
  r.seenF = RA.frame;
  if (rockSlot(r)) { const n = r.sprN, w = 2 * n + 1, S = RA.S, sl = r.slot;
    c.drawImage(RA.cv, (sl % RA.N) * S, ((sl / RA.N) | 0) * S, w, w, Math.round(r.x / ROCKP - n - 0.5) * ROCKP + dx, Math.round(r.y / ROCKP - n - 0.5) * ROCKP, w * ROCKP, w * ROCKP); }
  else { const cv = rockSprite(r), n = r.sprN; c.drawImage(cv, Math.round(r.x / ROCKP - n - 0.5) * ROCKP + dx, Math.round(r.y / ROCKP - n - 0.5) * ROCKP, cv.width * ROCKP, cv.height * ROCKP); }
}
function drawRock(r, skipSprite) {
  if (!skipSprite) { const sm = ctx.imageSmoothingEnabled; ctx.imageSmoothingEnabled = false; blitRock(ctx, r, 0); ctx.imageSmoothingEnabled = sm; }
  else r.seenF = RA.frame;
  if (r.gem && !r.inside) gemRays(r.x, r.y, 28, r.ph, 1, r.ruby);
  if (r.gem) { // emeralds catch the light: a bright facet and a soft glow
    // v49: the glow is a ring of soft pixels round it (no round gradient blob)
    const a = 0.5 + 0.5 * Math.sin(tNow * 3 + r.ph), R = Math.ceil(r.r * 1.4 / 2) * 2, cx = Math.round(r.x / 2) * 2, cy = Math.round(r.y / 2) * 2;
    ctx.fillStyle = r.ruby ? `rgba(255,90,120,${(0.06 + a * 0.08).toFixed(2)})` : `rgba(120,255,180,${(0.06 + a * 0.08).toFixed(2)})`;
    ctx.fillRect(cx - R, cy - R + 2, 2 * R, 2 * R - 4); ctx.fillRect(cx - R + 2, cy - R, 2 * R - 4, 2 * R);
  }
  if (r.ore || r.gem) {
    const a = Math.pow(Math.max(0, Math.sin(tNow * 2.2 + r.ph)), 6);
    if (a > 0.05) {
      glint(r.x - r.r * 0.3, r.y - r.r * 0.3, a);
      if (a > 0.4 && !r.inside && r.ore && !r.gem) rayStar(r.x - r.r * 0.3, r.y - r.r * 0.3, Math.round((4 + a * 8) / 2) * 2, RAY_C.au[3], 0.45 * a);
    }
  }
}
// v52: rubble that has come to rest is drawn once into its own layer and that layer is drawn each frame as one image
// (hundreds of resting rocks were hundreds of draws every frame). A rock that wakes up, moves or goes away rebuilds it.
// Gold and gems keep their twinkle: only their body is in the layer.
const rub = { cv: null, c: null, n: 0, dirty: true };
function drawLooseRocks() {
  if (++RA.frame % 120 === 0) rockSlotsReclaim(90);
  const lw = Math.ceil(SW + W), lh = Math.ceil(H);
  if (!rub.cv) { rub.cv = document.createElement('canvas'); rub.c = rub.cv.getContext('2d'); }
  if (rub.cv.width !== lw || rub.cv.height !== lh) { rub.cv.width = lw; rub.cv.height = lh; rub.dirty = true; }
  // anything that left the layer (woke, moved, went into the pouch, picked up or removed) means a rebuild
  let n = 0;
  if (!rub.dirty) for (const r of rocks) if (r.inL) { if (!r.sl || r.inside || r.held || r.x !== r.lx || r.y !== r.ly || r.slotK !== r.lK || r.slot !== r.lspr) { rub.dirty = true; break; } n++; }
  if (n !== rub.n) rub.dirty = true;
  const c = rub.c;
  if (rub.dirty) { c.clearRect(0, 0, lw, lh); rub.n = 0; for (const r of rocks) r.inL = false; rub.dirty = false; }
  c.imageSmoothingEnabled = false;
  for (const r of rocks) if (!r.inL && r.sl && !r.inside && !r.held) { // newly at rest: add it
    blitRock(c, r, SW);
    r.inL = true; r.lx = r.x; r.ly = r.y; r.lK = r.slotK; r.lspr = r.slot; rub.n++;
  }
  if (rub.n) { const sm = ctx.imageSmoothingEnabled; ctx.imageSmoothingEnabled = false;
    const x0 = clamp(Math.floor(camX + SW) - 2, 0, lw), x1 = clamp(Math.ceil(camX + SW + W) + 2, 0, lw);
    if (x1 > x0) ctx.drawImage(rub.cv, x0, 0, x1 - x0, lh, x0 - SW, 0, x1 - x0, lh); ctx.imageSmoothingEnabled = sm; }
  for (const r of rocks) if (!r.inside) drawRock(r, r.inL);
}
// v63: graphics quality for effects: 2 High, 1 Medium, 0 Low (Auto moves between them with the frame time)
const fxQ = () => 2 - gfx.lv;
// v63: pixel light rays. Rays go into a half-resolution layer (one texel = one 2 px art pixel) that's laid over the
// scene additively without smoothing, so beams come out as stepped pixel light. Each beam is three nested wedges
// (long and faint, mid, short and bright) so its light falls off in bands, like hand-drawn pixel rays.
const rayL = { cv: null, c: null, w: 0, h: 0, ox: 0, n: 0, boxes: [], cl: [] };
// only the boxes that were drawn into are cleared and laid over the scene (a whole-screen pass every frame cost a lot).
// Boxes that overlap are merged, so no spot is added twice.
function rayBox(x, y, r) {
  rayL.n++; let b = [x - r, y - r, x + r, y + r];
  for (let k = rayL.boxes.length - 1; k >= 0; k--) { const o = rayL.boxes[k]; if (b[0] < o[2] && b[2] > o[0] && b[1] < o[3] && b[3] > o[1]) { b = [Math.min(b[0], o[0]), Math.min(b[1], o[1]), Math.max(b[2], o[2]), Math.max(b[3], o[3])]; rayL.boxes.splice(k, 1); k = rayL.boxes.length; } }
  rayL.boxes.push(b);
}
function raysBegin() {
  rayL.n = 0; if (!fxQ()) return;
  const w = Math.ceil(W / 2) + 4, h = Math.ceil(H / 2) + 2;
  if (rayL.w !== w || rayL.h !== h) { rayL.cv = document.createElement('canvas'); rayL.cv.width = w; rayL.cv.height = h; rayL.c = rayL.cv.getContext('2d'); rayL.w = w; rayL.h = h; }
  rayL.ox = Math.floor(camX / 2) - 2; rayL.c.setTransform(1, 0, 0, 1, 0, 0);
  for (const b of rayL.cl) rayL.c.clearRect(b[0], b[1], b[2], b[3]); rayL.cl.length = 0;
  rayL.c.setTransform(0.5, 0, 0, 0.5, -rayL.ox, 0); rayL.boxes.length = 0;
}
function raysEnd() {
  if (fxQ() && rayL.c) { // v63: fire lights up the cave round it (banded light, in the ray layer)
    const c = rayL.c;
    for (const g of glows) { const k = 1 - g.t / g.life; if (k <= 0) continue; rayBox(g.x, g.y, g.R); c.fillStyle = `rgba(${g.col},${(0.1 * k).toFixed(3)})`; for (const f of [1, 0.7, 0.45]) { c.beginPath(); c.arc(g.x, g.y, g.R * f, 0, 6.2832); c.fill(); } }
    if (fxQ() > 1) { let n = 0; for (const p of gas) if (p.burn >= 0 && n++ < 40) { const k = 1 - p.burn / p.bl; rayBox(p.x, p.y, p.r * 2.6); c.fillStyle = `rgba(255,170,70,${(0.07 * k).toFixed(3)})`; c.beginPath(); c.arc(p.x, p.y, p.r * 2.6, 0, 6.2832); c.fill(); } }
    const m = dyn.match; if (m && m.lit > 0) { const hx = m.x + Math.cos(m.a) * MATCH_L, hy = m.y + Math.sin(m.a) * MATCH_L, fl = 0.85 + 0.15 * Math.random(); rayBox(hx, hy, 38); c.fillStyle = 'rgba(255,190,90,0.08)'; for (const f of [36, 24, 14]) { c.beginPath(); c.arc(hx, hy, f * fl, 0, 6.2832); c.fill(); } }
  }
  if (!rayL.n) return;
  const L = rayL; L.n = 0;
  ctx.save(); ctx.globalCompositeOperation = 'lighter'; ctx.imageSmoothingEnabled = false;
  for (const b of L.boxes) { // each box in layer texels, clipped to the layer
    const ax = Math.max(0, Math.floor(b[0] / 2 - L.ox) - 1), ay = Math.max(0, Math.floor(b[1] / 2) - 1), bx = Math.min(L.w, Math.ceil(b[2] / 2 - L.ox) + 1), by = Math.min(L.h, Math.ceil(b[3] / 2) + 1);
    if (bx <= ax || by <= ay) continue; L.cl.push([ax, ay, bx - ax, by - ay]);
    ctx.drawImage(L.cv, ax, ay, bx - ax, by - ay, (L.ox + ax) * 2, ay * 2, (bx - ax) * 2, (by - ay) * 2);
  }
  ctx.restore();
}
const RAY_C = { em: [[150, 255, 190], [70, 255, 150], [200, 255, 225], [230, 255, 240]], ru: [[255, 150, 175], [255, 60, 100], [255, 190, 205], [255, 228, 234]], au: [[255, 222, 140], [255, 180, 60], [255, 236, 180], [255, 248, 220]] };
function rayWedge(c, x, y, a, L, w, col, al) { // a spindle: thin at the gem, widest a third of the way out, a point at the end
  const ux = Math.cos(a), uy = Math.sin(a), nx = -uy, ny = ux;
  c.fillStyle = `rgba(${col},${al.toFixed(3)})`; c.beginPath(); c.moveTo(x + nx * w * 0.3, y + ny * w * 0.3);
  c.lineTo(x + ux * L * 0.35 + nx * w, y + uy * L * 0.35 + ny * w); c.lineTo(x + ux * L, y + uy * L);
  c.lineTo(x + ux * L * 0.35 - nx * w, y + uy * L * 0.35 - ny * w); c.lineTo(x - nx * w * 0.3, y - ny * w * 0.3); c.closePath(); c.fill();
}
// a four-point pixel star: thin arms that grow and shrink (the classic sparkle), plus short diagonals on High
function rayStar(x, y, L, col, al) {
  const c = rayL.c, q = fxQ(); if (!q || L < 3) return; rayBox(x, y, L + 4);
  const X = Math.round(x / 2) * 2, Y = Math.round(y / 2) * 2;
  c.fillStyle = `rgba(${col},${al.toFixed(3)})`; c.fillRect(X - L, Y, L * 2 + 2, 2); c.fillRect(X, Y - L, 2, L * 2 + 2);
  c.fillStyle = `rgba(${col},${(al * 0.8).toFixed(3)})`; c.fillRect(X - L * 0.45, Y - 2, L * 0.9 + 2, 6); c.fillRect(X - 2, Y - L * 0.45, 6, L * 0.9 + 2);
  if (q > 1) { const d = Math.round(L * 0.3 / 2) * 2; c.fillStyle = `rgba(${col},${(al * 0.55).toFixed(3)})`; for (let k = 2; k <= d; k += 2) { c.fillRect(X + k, Y + k, 2, 2); c.fillRect(X - k, Y + k, 2, 2); c.fillRect(X + k, Y - k, 2, 2); c.fillRect(X - k, Y - k, 2, 2); } }
}
// emeralds and rubies throw slow-turning rays, with a banded halo, a pulsing star and glints drifting up
function gemRays(x, y, len, seed, alpha, ruby, gold) {
  const q = fxQ(), C = gold ? RAY_C.au : ruby ? RAY_C.ru : RAY_C.em;
  if (!q) { const a = Math.pow(Math.max(0, Math.sin(tNow * 2 + seed * 3)), 8); if (a > 0.1) glint(x, y, a, `rgb(${C[3]})`); return; }
  const c = rayL.c; rayBox(x, y, len * 1.6 + 6);
  const n = q > 1 ? 8 : 4, rot = tNow * 0.3 + seed, breathe = 0.85 + 0.15 * Math.sin(tNow * 1.7 + seed * 2);
  for (let k = 0; k < n; k++) {
    const major = q < 2 || k % 2 === 0, a = rot + k / n * Math.PI * 2 + (major ? 0 : 0.12 * Math.sin(tNow + k));
    const flick = 0.6 + 0.4 * Math.sin(tNow * 2.1 + k * 1.9 + seed * 3), L = len * (major ? 1.35 : 0.7) * (0.75 + 0.35 * flick) * breathe, w = len * (major ? 0.1 : 0.065);
    const A = Math.min(1, alpha) * (major ? 1 : 0.7);
    rayWedge(c, x, y, a, L, w, C[1], 0.15 * A); rayWedge(c, x, y, a, L * 0.62, w * 0.7, C[0], 0.17 * A * flick);
    if (q > 1) rayWedge(c, x, y, a, L * 0.3, w * 0.5, C[3], 0.24 * A * flick);
  }
  // a halo in rings, no gradient: each ring adds a step of light
  c.fillStyle = `rgba(${C[1]},${(0.07 * Math.min(1, alpha)).toFixed(3)})`;
  for (const f of q > 1 ? [0.42, 0.28, 0.16] : [0.36, 0.2]) { c.beginPath(); c.arc(x, y, len * f * breathe, 0, 6.2832); c.fill(); }
  rayStar(x, y, Math.round(len * (0.2 + 0.12 * Math.sin(tNow * 3.1 + seed)) / 2) * 2, C[3], 0.55 * Math.min(1, alpha));
  if (q > 1) for (let k = 0; k < 3; k++) { // glints drifting up out of it
    const ph = (tNow * 0.6 + k / 3 + seed) % 1, gx = x + Math.cos(seed * 7 + k * 2.1) * len * 0.5 * ph, gy = y - len * 0.6 * ph + Math.sin(seed + k) * 4;
    const ga = Math.sin(ph * Math.PI) * Math.min(1, alpha); if (ga > 0.05) glint(gx, gy, ga, `rgb(${C[3]})`);
  }
}
const GOLD_SHIM = [[255, 226, 140, 0.08, 0.12], [140, 255, 190, 0.12, 0.2], [255, 120, 150, 0.12, 0.2]].map(([r, g, b, a0, a1]) => Array.from({ length: 8 }, (_, k) => `rgba(${r},${g},${b},${(a0 + a1 * k / 7).toFixed(3)})`));
// v49: a pixel twinkle (a plus of 2 px blocks that grows to arms of 2 with the bright moment), used for gold, gems and glints
function glint(x, y, a, col) {
  const cx = Math.floor(x / 2) * 2, cy = Math.floor(y / 2) * 2, l = a > 0.5 ? 1 : 0;
  ctx.fillStyle = col || '#fffbe6'; const ga = ctx.globalAlpha; ctx.globalAlpha = ga * Math.min(1, 0.4 + a);
  ctx.fillRect(cx - 2 * l, cy, 2 * (2 * l + 1), 2); ctx.fillRect(cx, cy - 2 * l, 2, 2 * (2 * l + 1)); ctx.globalAlpha = ga;
}
function drawGold() {
  // v61: only what your light reaches shines; gold and gems the x-ray sees twinkle faintly through the dark
  for (const g of gemSpots) { let n = 0, lit = 0; for (const i of g.cells) if (isGem(grid[i])) { n++; if (fogLit(i)) lit++; } if (lit) gemRays(g.x, g.y, 52 + n * 9, g.seed, 1.3, g.m === 7); }
  for (const g of goldCells) {
    if (!grid[g.i]) continue;
    if (!fogLit(g.i)) { if (xraySees(g.i, 'gold')) { const a = Math.pow(Math.max(0, Math.sin(tNow * g.sp * 0.7 + g.ph)), 18); if (a > 0.05) { ctx.globalAlpha = 0.55; glint(g.x * CS + CS * 0.5, g.y * CS + CS * 0.5, a, g.ruby ? '#ffb0c0' : g.gem ? '#b0ffd8' : '#fff0c0'); ctx.globalAlpha = 1; } } continue; }
    const s = Math.sin(tNow * g.sp + g.ph), q = Math.round((s * 0.5 + 0.5) * 7); // v49: 8 steps of shimmer, colours made once
    ctx.fillStyle = GOLD_SHIM[g.ruby ? 2 : g.gem ? 1 : 0][q];
    ctx.fillRect(g.x * CS, g.y * CS, CS, CS);
    const a = Math.pow(Math.max(0, s), 14);
    if (a > 0.05) { glint(g.x * CS + CS * 0.5, g.y * CS + CS * 0.5, a); if (a > 0.55 && !g.gem && (g.i & 1)) rayStar(g.x * CS + CS * 0.5, g.y * CS + CS * 0.5, Math.round((4 + a * 6) / 2) * 2, RAY_C.au[3], 0.45 * a); }
  }
  // v63: gold veins glow: a soft banded light over each cluster you can see, and slow warm rays from the big ones
  if (fxQ() > 1) { // the three biggest veins you can see (more was a lot of drawing for little)
    const top = [];
    for (const g of goldSpots) { if (g.cells.length < 6) continue; let lit = 0; for (const i of g.cells) if (grid[i] === 3 && fogLit(i)) lit++; if (lit < 6) continue; g.lit = lit; top.push(g); }
    top.sort((a, b) => b.lit - a.lit);
    for (let k = 0; k < Math.min(3, top.length); k++) { const g = top[k], lit = g.lit, br = 0.5 + 0.5 * Math.sin(tNow * 1.3 + g.seed);
      gemRays(g.x, g.y, 18 + Math.min(14, lit) * 2.5, g.seed, 0.4 * Math.min(1, lit / g.cells.length) * (0.7 + 0.3 * br), false, true); } }
}
function drawPower() {
  const x = viewW - 140 - (viewW - W * vs) / 2, y = viewH - 22;
  ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
  const w = 110;
  ctx.fillStyle = 'rgba(20,15,12,.7)'; ctx.fillRect(x - 6, y - 18, w + 12, 30);
  ctx.font = '600 10px "Pixelify Sans", system-ui, sans-serif'; ctx.textBaseline = 'alphabetic';
  ctx.fillStyle = 'rgba(234,223,206,.75)'; ctx.fillText('POWER', x, y - 6);
  ctx.fillStyle = 'rgba(255,255,255,.12)'; ctx.fillRect(x, y - 2, w, 6);
  const c = pick.charge;
  ctx.fillStyle = c > 0.95 ? '#ffe39a' : `rgb(243,${150 + c * 60 | 0},${60})`;
  ctx.fillRect(x, y - 2, w * c, 6);
}

