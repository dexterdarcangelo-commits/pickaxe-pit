"use strict";
// Part of Pickaxe Pit. All js/ files share one global scope, loaded in the order index.html lists them. See CLAUDE.md.
// ---------- the museum: one hall per species, flick between them ----------
// Each skeleton stands on its plinth as big as the screen allows; the pieces you haven't found are a faint ghost.
// Pieces you've found since your last visit are carried in and set in place one by one; a finished skeleton gets a
// moment of its own. Tap a piece to see what it is and how well it was kept.
const mu = { open: false, page: 0, x: 0, drag: null, sel: null, selT: 0, fly: [], dust: [], tags: [], hide: new Set(), cheer: null, t: 0 };
function museumOpen(page) {
  if (!mu.cv) {
    mu.cv = document.getElementById('museumCv'); mu.ctx = mu.cv.getContext('2d');
    mu.cv.addEventListener('pointerdown', muDown); mu.cv.addEventListener('pointermove', muMove);
    mu.cv.addEventListener('pointerup', muUp); mu.cv.addEventListener('pointercancel', muUp);
    document.getElementById('museumX').addEventListener('click', museumClose);
    document.getElementById('muPrev').addEventListener('click', () => muGo(mu.page - 1));
    document.getElementById('muNext').addEventListener('click', () => muGo(mu.page + 1));
  }
  const first = save.boneNew.length ? PIECE_BY[save.boneNew[0]] : null;
  const p = page != null ? page : caseMuPage();
  Object.assign(mu, { open: true, page: p, x: p, target: p, drag: null, sel: null, fly: [], dust: [], tags: [], hide: new Set(), cheer: null, plaque: null });
  document.getElementById('museum').hidden = false; museumResize(); muQueue(); muUi();
  cancelAnimationFrame(mu.raf); let last = performance.now();
  const loop = now => { if (!mu.open) return; const dt = Math.min(0.05, (now - last) / 1000); last = now; muStep(dt); muDraw(); mu.raf = requestAnimationFrame(loop); };
  mu.raf = requestAnimationFrame(loop);
  sfx('click', 1, 0.05);
}
function museumClose() {
  if (caseFx.dir) return;
  for (const f of mu.fly) mu.hide.delete(f.P.id); // anything still on its way in lands at once
  persist();
  if (camX < -SW * 0.5 && shop.caseView) { caseFx.zoom = 1; caseFx.door = 1; caseFx.dir = -1; caseMuseumRect(); } // back out through the glass, the museum shrinking into it
  else museumHide();
}
function museumHide() { mu.open = false; cancelAnimationFrame(mu.raf); const el = document.getElementById('museum'); el.hidden = true; el.style.transform = ''; el.style.clipPath = ''; el.style.pointerEvents = ''; }
function museumResize() { const r = { width: mu.cv.offsetWidth, height: mu.cv.offsetHeight }, dpr = Math.min(2, window.devicePixelRatio || 1); mu.cv.width = Math.max(1, r.width * dpr | 0); mu.cv.height = Math.max(1, r.height * dpr | 0); mu.dpr = dpr; mu.w = r.width; mu.h = r.height; } // layout size: a transform (the case dive) mustn't change it
// where a page's skeleton stands: on a pedestal in front of the velvet, as big as fits under the hall's sign
function muLayout(sp) {
  const floorY = Math.round(mu.h * 0.8), pedH = Math.max(26, Math.round(mu.h * 0.09)), pedTop = floorY - pedH, top = 78;
  // v49: the bones' art pixels land on whole screen pixels: 2 per pixel (the game's size) when it fits, else 1
  const fit = Math.min((mu.w - 130) / sp.w, (pedTop - top - 10) / sp.h), S = 3 * clamp(Math.floor(fit / 3), 1, 2);
  const ox = Math.round((mu.w - sp.w * S) / 2 / 2) * 2, oy = Math.round((pedTop - sp.h * S - (muShown(sp) ? 0 : 22)) / 2) * 2; // unfinished, it hangs on the wall above the pedestal
  const pw = Math.max(170, sp.w * S + 40), px0 = (mu.w - pw) / 2;
  const plW = Math.min(230, pw * 0.62), plH = Math.round(pedH * 0.66);
  const crW = Math.min(150, mu.w * 0.28), crH = Math.min(96, (pedTop - top) * 0.62);
  return { S, ox, oy, bot: pedTop, floorY, pedTop, pedH, px0, px1: px0 + pw,
    plaque: { x0: mu.w / 2 - plW / 2, y0: pedTop + (pedH - plH) / 2, w: plW, h: plH },
    crate: { x0: mu.w / 2 - crW / 2, y0: pedTop - crH, w: crW, h: crH } };
}
function muGo(p) {
  p = clamp(p, 0, SPECIES.length - 1); if (p === mu.page && Math.abs(mu.x - p) < 0.01) return;
  if (p !== mu.page) { mu.sel = null; mu.plaque = null; mu.tray = null; sfx('tick', p / SPECIES.length, 0.03); }
  mu.target = p; mu.page = p; muUi();
}
function muUi() {
  document.getElementById('muPrev').hidden = mu.page <= 0; document.getElementById('muNext').hidden = mu.page >= SPECIES.length - 1;
  const found = PIECES.filter(P => save.bones[P.id]).length;
  const vr = museumRate().perH;
  document.getElementById('muCount').textContent = `${SPECIES.filter(spDone).length} / ${SPECIES.length} skeletons · ${found} / ${PIECES.length} pieces${vr ? ` · visitors pay ${vr} coins/h` : ''}`;
}
// the new pieces for this page are carried in one after another
function muQueue() {
  const sp = SPECIES[mu.page], ids = save.boneNew.filter(id => PIECE_BY[id] && PIECE_BY[id].sp === sp);
  if (!ids.length) return;
  save.boneNew = save.boneNew.filter(id => !ids.includes(id)); persist();
  const gap = Math.max(0.28, 0.7 - 0.07 * ids.length); // a big haul comes in quicker
  ids.forEach((id, n) => { mu.hide.add(id); mu.fly.push({ P: PIECE_BY[id], t: -0.45 - n * gap }); });
}
// is this skeleton up on its pedestal yet? (not while its last piece is still on the way in, or the crate is opening)
const muShown = sp => save.boneDone[sp.id] === 2 && !(mu.cheer && mu.cheer.sp === sp && mu.cheer.t < 0.7);
function muStep(dt) {
  mu.t += dt; mu.selT += dt; if (mu.plaque) mu.plaque.t += dt; if (mu.tray) mu.tray.t += dt;
  if (!mu.drag) {
    mu.x += (mu.target - mu.x) * Math.min(1, dt * 9);
    if (Math.abs(mu.target - mu.x) < 0.002) { mu.x = mu.target; if (!mu.fly.length) muQueue(); }
  }
  const sp = SPECIES[mu.page];
  for (let k = mu.fly.length - 1; k >= 0; k--) {
    const f = mu.fly[k]; if (f.P.sp !== sp && Math.abs(mu.x - mu.page) < 0.5) { mu.hide.delete(f.P.id); mu.fly.splice(k, 1); continue; }
    if (Math.abs(mu.x - SPECIES.indexOf(f.P.sp)) > 0.05) continue; // waits until its page is in view
    const was = f.t; f.t += dt;
    if (was < 0.85 && f.t >= 0.85) { // it lands in the crate (or in its place, on a skeleton that's already up)
      mu.hide.delete(f.P.id); const L = muLayout(sp), st = save.bones[f.P.id], cr = L.crate, up = muShown(sp);
      for (let n = 0; n < 18; n++) { const x = L.ox + (f.P.x0 + Math.random() * f.P.mask[0].length) * L.S, y = L.oy + (f.P.y0 + f.P.mask.length) * L.S; mu.dust.push({ x, y, vx: (Math.random() - 0.5) * 120, vy: -40 - Math.random() * 80, t: 0, life: 0.6 + Math.random() * 0.4 }); }
      for (const tg of mu.tags) tg.t = Math.max(tg.t, 1.8); // one label at a time
      mu.tags.push({ P: f.P, t: 0, text: `${pieceLabel(f.P)}  ${Math.round(st.c * 100)}%` });
      sfx('fossilFree', st.c, 0.15); buzz(30);
    }
    if (f.t > 1.2) mu.fly.splice(k, 1);
  }
  if (save.boneDone[sp.id] === 1 && !mu.drag && Math.abs(mu.x - mu.page) < 0.01 && !mu.fly.some(q => q.P.sp === sp)) { // the last piece is in: the crate opens
    save.boneDone[sp.id] = 2; (save.boneOrder || (save.boneOrder = [])).push(sp.id); persist(); mu.cheer = { sp, t: 0, burst: false }; muUi(); sfx('boneCrack', 1, 0.1);
  }
  if (mu.cheer && !mu.cheer.burst && mu.cheer.t > 0.7) { // the crate's planks fly off and there it stands
    mu.cheer.burst = true; const L = muLayout(mu.cheer.sp), sp2 = mu.cheer.sp;
    for (let n = 0; n < 30; n++) mu.dust.push({ x: L.ox + Math.random() * sp2.w * L.S, y: L.oy + Math.random() * sp2.h * L.S, vx: (Math.random() - 0.5) * 220, vy: -60 - Math.random() * 160, t: 0, life: 0.9 + Math.random() * 0.5 });
    [0, 2, 4, 7, 9].forEach((n, j) => setTimeout(() => ping(NOTES[n], 0.08, 0.8, 0), j * 130)); buzz(80); sfx('fossilFree', 1, 0.1);
  }
  for (let k = mu.dust.length - 1; k >= 0; k--) { const d = mu.dust[k]; d.t += dt; d.x += d.vx * dt; d.y += d.vy * dt; d.vy += (d.plank ? 700 : 300) * dt; if (d.t > d.life) mu.dust.splice(k, 1); }
  for (let k = mu.tags.length - 1; k >= 0; k--) { mu.tags[k].t += dt; if (mu.tags[k].t > 2.2) mu.tags.splice(k, 1); }
  if (mu.cheer) { mu.cheer.t += dt; if (mu.cheer.t > 5.5) mu.cheer = null; }
}
// ---- input: drag to flick between halls, tap a piece to see it ----
function muPt(e) { const r = mu.cv.getBoundingClientRect(); return { x: e.clientX - r.left, y: e.clientY - r.top }; }
function muDown(e) { const p = muPt(e); mu.drag = { x0: p.x, y0: p.y, sx: mu.x, t0: performance.now(), moved: 0, hist: [{ x: p.x, t: performance.now() }] }; try { mu.cv.setPointerCapture(e.pointerId); } catch (err) { } e.preventDefault(); }
function muMove(e) {
  const d = mu.drag; if (!d) return; if (mu.tray) return; const p = muPt(e);
  d.moved = Math.max(d.moved, Math.abs(p.x - d.x0) + Math.abs(p.y - d.y0));
  let x = d.sx - (p.x - d.x0) / mu.w; const n = SPECIES.length - 1;
  if (x < 0) x *= 0.35; else if (x > n) x = n + (x - n) * 0.35; // a soft edge past the first and last hall
  mu.x = x; d.hist.push({ x: p.x, t: performance.now() }); if (d.hist.length > 6) d.hist.shift();
}
function muUp(e) {
  const d = mu.drag; if (!d) return; mu.drag = null; const p = muPt(e);
  if (d.moved < 10) { muTap(p); mu.target = mu.page; return; }
  const h0 = d.hist[0], h1 = d.hist[d.hist.length - 1], v = (h1.t - h0.t) > 0 ? -(h1.x - h0.x) / mu.w / ((h1.t - h0.t) / 1000) : 0; // pages a second
  // a fifth of the screen, or a quick flick, is enough to turn to the next hall
  const from = Math.round(d.sx), dx = mu.x - d.sx, dir = Math.abs(v) > 0.6 && Math.sign(v) === Math.sign(dx) ? Math.sign(v) : Math.abs(dx) > 0.2 ? Math.sign(dx) : 0;
  muGo(from + dir);
}
function muTap(p) {
  if (mu.plaque) { mu.plaque = null; sfx('tick', 0.4, 0.03); return; }
  if (mu.tray) { muTrayTap(p); return; }
  const sp = SPECIES[mu.page], L = muLayout(sp), pl = L.plaque;
  if (p.x > pl.x0 - 6 && p.x < pl.x0 + pl.w + 6 && p.y > pl.y0 - 6 && p.y < pl.y0 + pl.h + 6) { mu.plaque = { sp, t: 0 }; mu.sel = null; sfx('tick', 0.7, 0.03); return; }

  const x = Math.floor((p.x - L.ox) / L.S), y = Math.floor((p.y - L.oy) / L.S);
  let k = 0;
  if (x >= 0 && y >= 0 && x < sp.w && y < sp.h) { k = sp.g[y * sp.w + x];
    if (!k) for (let r = 1; r <= 2 && !k; r++) for (let dy = -r; dy <= r && !k; dy++) for (let dx = -r; dx <= r && !k; dx++) { const xx = x + dx, yy = y + dy; if (xx >= 0 && yy >= 0 && xx < sp.w && yy < sp.h) k = sp.g[yy * sp.w + xx]; } }
  const P = k && save.bones[sp.P[k - 1].id] ? sp.P[k - 1] : null; // v49: on the wall too, but only bones you've found
  mu.sel = P && mu.sel !== P ? P : null; mu.selT = 0; if (P) { sfx('tick', 0.6, 0.03); mu.tags.length = 0; }
}
// ---- drawing ----
// v44: a proper gallery. Red velvet drapes with a gold cornice, dark wood panelling, a polished floor; each skeleton
// on a pedestal with a brass plaque, behind a velvet rope on gold posts. Painted in pixels like the geode bench.
const MSP = 2; // v49: the game's 2 px pixel (was 3)
function muPaintBg() {
  const w = mu.w, h = mu.h, cv = mu.bg || (mu.bg = document.createElement('canvas')); mu.bgKey = w + 'x' + h;
  const W2 = Math.ceil(w / MSP), H2 = Math.ceil(h / MSP); cv.width = W2; cv.height = H2;
  const c = cv.getContext('2d'), id = c.createImageData(W2, H2), d = id.data;
  const floorY = Math.round(h * 0.8 / MSP), dado = floorY - Math.max(10, Math.round(H2 * 0.13)), corn = 6;
  const set = (x, y, col) => { const i = (y * W2 + x) * 4; d[i] = col[0]; d[i + 1] = col[1]; d[i + 2] = col[2]; d[i + 3] = 255; };
  const GOLD = [[120, 80, 24], [196, 146, 52], [244, 210, 120]];
  for (let y = 0; y < H2; y++) for (let x = 0; x < W2; x++) {
    let col;
    if (y < corn) { // the gold cornice
      col = y === 0 ? GOLD[0] : y === 1 ? GOLD[2] : y === corn - 1 ? GOLD[0] : (x + (y > 3 ? 2 : 0)) % 4 === 0 ? GOLD[0] : GOLD[1];
    } else if (y < dado) { // velvet drapes: deep folds, darker at the top and towards the floor
      const f = Math.sin(x / 9 * Math.PI * 2 + Math.sin(y * 0.02) * 0.4), q = Math.round((f * 0.5 + 0.5) * 4) / 4;
      const fall = 1 - Math.min(1, (y - corn) / 18) * 0.25 - 0.25 + (y - corn) / (dado - corn) * 0.1;
      const k = q * 0.55 + 0.25 + (hash(x, y) - 0.5) * 0.06;
      col = [Math.round((70 + 110 * k) * fall), Math.round((10 + 18 * k) * fall), Math.round((18 + 26 * k) * fall)];
      if (y - corn < 4 && Math.abs(((x + 6) % 12) - 6) < 6 - (y - corn) * 1.4) col = [150, 24, 36]; // the valance's scallops
      if (y - corn === 4 && x % 12 === 6) col = GOLD[1]; // tassels
    } else if (y < dado + 2) col = y === dado ? GOLD[2] : GOLD[0]; // the gold rail
    else if (y < floorY) { // dark wood panelling with frames
      const px = x % 40, py = y - dado - 2, ph = floorY - dado - 4, inPanel = px > 3 && px < 37 && py > 1 && py < ph - 1;
      const g = (vnoise(x * 0.3, y * 0.08) - 0.5) * 14;
      col = inPanel ? [62 + g, 34 + g * 0.6, 20 + g * 0.4] : [44 + g, 24 + g * 0.6, 14 + g * 0.4];
      if (inPanel && (px === 4 || py === 2)) col = [86, 52, 30]; if (inPanel && (px === 36 || py === ph - 2)) col = [30, 16, 8];
    } else { // the polished floor: planks with the light from above reflected in them
      const fy = y - floorY, pk = Math.floor((x + (fy % 2 ? 0 : 11) * Math.floor(fy / 3)) / 22), g = (hash(pk, Math.floor(fy / 3)) - 0.5) * 18 + (vnoise(x * 0.2, fy * 0.5) - 0.5) * 10;
      const shine = Math.max(0, 1 - fy / 10) * 30;
      col = fy === 0 ? [20, 12, 8] : fy % 3 === 0 ? [44, 26, 16] : [88 + g + shine, 54 + g * 0.7 + shine * 0.6, 32 + g * 0.5 + shine * 0.3];
    }
    set(x, y, col);
  }
  c.putImageData(id, 0, 0);
}
function muDraw() {
  const c = mu.ctx, w = mu.w, h = mu.h; c.setTransform(mu.dpr, 0, 0, mu.dpr, 0, 0);
  if (!mu.bg || mu.bgKey !== w + 'x' + h) muPaintBg();
  c.imageSmoothingEnabled = false; c.drawImage(mu.bg, 0, 0, mu.bg.width * MSP, mu.bg.height * MSP);
  for (let k = 0; k < SPECIES.length; k++) {
    const off = (k - mu.x) * w; if (Math.abs(off) > w * 1.05) continue;
    c.save(); c.translate(off, 0); muPage(c, SPECIES[k], k); c.restore();
  }
  // which hall you're in: gold studs for the finished ones
  const n = SPECIES.length, dx = Math.min(12, (w - 120) / n), cx = w / 2 - (n - 1) * dx / 2;
  for (let k = 0; k < n; k++) { const on = 1 - Math.min(1, Math.abs(mu.x - k)); c.fillStyle = spDone(SPECIES[k]) ? `rgba(255,214,120,${0.55 + on * 0.45})` : `rgba(234,223,206,${0.22 + on * 0.6})`; c.beginPath(); c.arc(cx + k * dx, h - 10, 2.2 + on * 1.6, 0, Math.PI * 2); c.fill(); }
  for (const d of mu.dust) { c.globalAlpha = Math.max(0, 1 - d.t / d.life); const x = d.x - (mu.x - mu.page) * w;
    if (d.plank) { c.fillStyle = '#8a5a30'; c.fillRect(x - 6, d.y - 2, 12, 4); c.fillStyle = '#5a3a1c'; c.fillRect(x - 6, d.y + 1, 12, 1); } else { c.fillStyle = '#e8dcc0'; c.fillRect(x, d.y, 3, 3); } }
  c.globalAlpha = 1;
  if (mu.plaque) muDrawPlaque(c, mu.plaque.sp, Math.min(1, mu.plaque.t * 6));
  if (mu.tray) muDrawTray(c, mu.tray.sp, Math.min(1, mu.tray.t * 6));
}
// ---- v45 (Dexter: see the bones you've collected so far): the crate opened up, every piece in it laid out on velvet.
// Until the skeleton is whole the pieces stay "mystery" bones, so the species is still a surprise.
function muTrayLayout(sp) {
  const n = sp.P.length, pw = Math.min(mu.w - 24, 680), ph = Math.min(mu.h - 24, 360), x0 = (mu.w - pw) / 2, y0 = (mu.h - ph) / 2, top = 46, pad = 14;
  const cols2 = Math.min(n, pw > 560 ? 5 : 4), rows2 = Math.ceil(n / cols2), sw = (pw - pad * 2) / cols2, sh = (ph - top - pad) / rows2;
  return { x0, y0, pw, ph, slots: sp.P.map((P, k) => ({ P, x: x0 + pad + (k % cols2) * sw, y: y0 + top + Math.floor(k / cols2) * sh, w: sw, h: sh })) };
}
function muTrayTap(p) {
  const T = mu.tray, L = muTrayLayout(T.sp);
  if (p.x < L.x0 || p.x > L.x0 + L.pw || p.y < L.y0 || p.y > L.y0 + L.ph) { mu.tray = null; sfx('tick', 0.4, 0.03); return; }
  const s = L.slots.find(s => p.x > s.x && p.x < s.x + s.w && p.y > s.y && p.y < s.y + s.h && save.bones[s.P.id]);
  T.sel = s && T.sel !== s.P ? s.P : null; T.selT = 0; if (s) sfx('tick', 0.6, 0.03);
}
// one piece on its own, centred on (cx, cy) at S px a block: lost blocks are grey plaster, like on the skeleton
function muPieceArt(c, sp, P, cx, cy, S, st) {
  const w = P.mask[0].length, h = P.mask.length; let n = 0;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const ch = P.mask[y][x]; if (ch === '.') continue; const X = P.x0 + x, Y = P.y0 + y, i = Y * sp.w + X;
    const wc = st.m[n++], kept = wc !== '0', v = (hash(X * 3 + sp.w, Y * 7 + 2) - 0.5) * 12, under = Y + 1 >= sp.h || !sp.g[i + sp.w];
    const B = kept ? WORN(sp.far[i] ? [150, 136, 110] : under ? BONE_D : BONE, wc) : (sp.far[i] ? [110, 110, 108] : [158, 156, 150]);
    const px = Math.round(cx + (x - w / 2) * S), py = Math.round(cy + (y - h / 2) * S);
    c.fillStyle = `rgb(${B[0] + v | 0},${B[1] + v | 0},${B[2] + v | 0})`; c.fillRect(px, py, Math.ceil(S), Math.ceil(S));
    if (kept && S >= 3) { const q = S / 3; c.fillStyle = 'rgba(58,38,22,.8)'; for (let vv = 0; vv < 3; vv++) for (let uu = 0; uu < 3; uu++) if (boneCrack(wc, X, Y, uu, vv, 3)) c.fillRect(Math.round(px + uu * q), Math.round(py + vv * q), Math.ceil(q), Math.ceil(q)); } }
}
function muDrawTray(c, sp, a) {
  const L = muTrayLayout(sp), T = mu.tray, have = sp.P.filter(P => save.bones[P.id]).length, R = Math.round;
  c.globalAlpha = a * 0.75; c.fillStyle = '#0c0604'; c.fillRect(0, 0, mu.w, mu.h); c.globalAlpha = a;
  const x0 = R(L.x0), y0 = R(L.y0 + (1 - a) * 30), pw = R(L.pw), ph = R(L.ph), dy = y0 - R(L.y0);
  // the crate, opened: plank walls round a velvet bed
  c.fillStyle = '#3a2412'; c.fillRect(x0 - 8, y0 - 8, pw + 16, ph + 16);
  for (let yy = y0 - 6; yy < y0 + ph + 6; yy += 14) { c.fillStyle = ((yy - y0) / 14 | 0) % 2 ? '#8a5a30' : '#7c4f29'; c.fillRect(x0 - 6, yy, pw + 12, 12); }
  c.fillStyle = '#4a0c16'; c.fillRect(x0, y0, pw, ph); c.fillStyle = '#5e121e'; for (let yy = y0; yy < y0 + ph; yy += 6) c.fillRect(x0, yy, pw, 2); // velvet ribs
  c.fillStyle = 'rgba(0,0,0,.35)'; c.fillRect(x0, y0, pw, 4); c.fillRect(x0, y0, 4, ph);
  c.font = '700 15px "Pixelify Sans", system-ui, sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillStyle = '#ffe2a0';
  c.fillText(`In the crate: ${have} of ${sp.P.length} pieces`, mu.w / 2, y0 + 20);
  c.font = '600 10px "Pixelify Sans", system-ui, sans-serif'; c.fillStyle = 'rgba(234,223,206,.7)'; c.fillText('Find them all to see what it is · tap outside to close', mu.w / 2, y0 + 36);
  for (const s of L.slots) {
    const st = save.bones[s.P.id], cx = s.x + s.w / 2, cy = s.y + dy + (s.h - 26) / 2 + 2, on = T.sel === s.P;
    c.fillStyle = on ? 'rgba(255,214,120,.16)' : 'rgba(0,0,0,.22)'; c.fillRect(R(s.x + 3), R(s.y + dy + 3), R(s.w - 6), R(s.h - 6));
    if (!st) { c.strokeStyle = 'rgba(234,223,206,.25)'; c.setLineDash([4, 4]); c.lineWidth = 1.5; c.strokeRect(R(s.x + 8) + 0.5, R(s.y + dy + 8) + 0.5, R(s.w - 16), R(s.h - 16)); c.setLineDash([]);
      c.font = '700 20px "Pixelify Sans", system-ui, sans-serif'; c.fillStyle = 'rgba(234,223,206,.3)'; c.fillText('?', cx, cy + 4); continue; }
    const w = s.P.mask[0].length, h = s.P.mask.length, S = Math.max(1, Math.min(6, (s.w - 18) / w, (s.h - 40) / h));
    c.fillStyle = 'rgba(0,0,0,.3)'; c.beginPath(); c.ellipse(cx, cy + h * S / 2 + 3, w * S * 0.45, 3, 0, 0, Math.PI * 2); c.fill();
    muPieceArt(c, sp, s.P, cx, cy, S, st);
    if (on) { c.strokeStyle = `rgba(255,214,120,${0.6 + 0.3 * Math.sin(mu.t * 6)})`; c.lineWidth = 2; c.strokeRect(R(s.x + 4) + 0.5, R(s.y + dy + 4) + 0.5, R(s.w - 8), R(s.h - 8)); }
    c.font = '700 11px "Pixelify Sans", system-ui, sans-serif'; c.fillStyle = '#f3e2c4'; c.fillText(pieceLabel(s.P), cx, s.y + dy + s.h - 22);
    c.font = '600 10px "Pixelify Sans", system-ui, sans-serif'; c.fillStyle = st.c >= 0.85 ? '#9fe8a8' : st.c >= 0.6 ? '#eadfce' : '#ffb08a';
    c.fillText(`${Math.round(st.c * 100)}% kept · ${placeName(st.d)}`, cx, s.y + dy + s.h - 9);
  }
  c.textAlign = 'left'; c.textBaseline = 'alphabetic'; c.globalAlpha = 1;
}
function muPage(c, sp, k) {
  const w = mu.w, h = mu.h, L = muLayout(sp), have = sp.P.filter(P => save.bones[P.id]).length, shown = muShown(sp);
  const E = ERAS.find(E => E.ids.includes(sp.id)), ch = mu.cheer && mu.cheer.sp === sp ? mu.cheer.t : -1;
  // the hall's sign: a brass plate hung from the cornice
  // (v62: drawn last, so a tall specimen board's wires don't cross it)
  const drawSign = () => { c.font = '700 12px "Pixelify Sans", system-ui, sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle';
    const sign = `${E ? E.name.toUpperCase() : ''} HALL`, sw = c.measureText(sign).width + 26, sy = 34;
    c.strokeStyle = '#7a5418'; c.lineWidth = 1; c.beginPath(); c.moveTo(w / 2 - sw / 3, 18); c.lineTo(w / 2 - sw / 4, sy - 9); c.moveTo(w / 2 + sw / 3, 18); c.lineTo(w / 2 + sw / 4, sy - 9); c.stroke();
    muBrass(c, w / 2 - sw / 2, sy - 10, sw, 20); c.fillStyle = '#3a2208'; c.fillText(sign, w / 2, sy + 1); };
  // a spotlight from above onto the pedestal
  const cx = w / 2, sg = c.createRadialGradient(cx, L.pedTop - 10, 10, cx, L.pedTop - 10, Math.max(L.px1 - L.px0, 220) * 0.75);
  sg.addColorStop(0, `rgba(255,226,170,${shown ? 0.22 : 0.12})`); sg.addColorStop(1, 'rgba(255,226,170,0)'); c.fillStyle = sg; c.fillRect(0, 0, w, h);
  c.fillStyle = 'rgba(255,230,180,.05)'; c.beginPath(); c.moveTo(cx - 30, 0); c.lineTo(cx + 30, 0); c.lineTo(L.px1, L.pedTop); c.lineTo(L.px0, L.pedTop); c.fill();
  // the pedestal: dark marble with a gold edge and plinth
  const R = Math.round, x0 = R(L.px0), x1 = R(L.px1), pt = R(L.pedTop), pb = R(L.floorY);
  c.fillStyle = 'rgba(0,0,0,.35)'; c.fillRect(x0 - 4, pb - 2, x1 - x0 + 8, 6);
  c.fillStyle = '#2a2420'; c.fillRect(x0, pt, x1 - x0, pb - pt); c.fillStyle = '#3c342e'; c.fillRect(x0, pt + 4, x1 - x0, 3);
  for (let i = 0; i < 6; i++) { c.fillStyle = 'rgba(200,190,180,.07)'; c.fillRect(x0 + ((i * 53 + k * 17) % (x1 - x0 - 30)), pt + 8 + (i * 7) % Math.max(1, pb - pt - 12), 22, 1); } // marble veins
  c.fillStyle = '#e6be62'; c.fillRect(x0 - 3, pt - 3, x1 - x0 + 6, 3); c.fillStyle = '#8a6220'; c.fillRect(x0 - 3, pt, x1 - x0 + 6, 1);
  c.fillStyle = '#b8862e'; c.fillRect(x0 - 5, pb - 4, x1 - x0 + 10, 4); c.fillStyle = '#ffe08a'; c.fillRect(x0 - 5, pb - 4, x1 - x0 + 10, 1);
  // the skeleton, in its full detail, or the crate its pieces wait in
  if (shown) {
    const fade = ch >= 0 ? clamp((ch - 0.7) / 0.6, 0, 1) : 1, glow = ch >= 0 ? Math.max(0, Math.sin(Math.min(1, (ch - 0.7) / 1.2) * Math.PI)) : 0, art = skelArt(sp, 3);
    c.globalAlpha = fade * 0.35; c.fillStyle = '#000'; c.beginPath(); c.ellipse(cx, L.pedTop + 1, sp.w * L.S * 0.42, 4, 0, 0, Math.PI * 2); c.fill();
    c.globalAlpha = fade; c.imageSmoothingEnabled = false; c.drawImage(art, R(L.ox), R(L.oy), R(sp.w * L.S), R(sp.h * L.S));
    // the steel rods holding it up
    c.fillStyle = 'rgba(40,40,44,.9)'; for (const fx of [0.3, 0.62]) c.fillRect(R(L.ox + sp.w * L.S * fx), R(L.oy + sp.h * L.S * 0.5), 2, R(L.pedTop - (L.oy + sp.h * L.S * 0.5)));
    if (glow > 0) { c.globalCompositeOperation = 'lighter'; c.globalAlpha = glow * 0.5; c.drawImage(art, R(L.ox), R(L.oy), R(sp.w * L.S), R(sp.h * L.S)); c.globalCompositeOperation = 'source-over'; }
    c.globalAlpha = 1;
    for (const f of mu.fly) if (f.P.sp === sp && f.t > 0) muFlyPiece(c, sp, L, f, false);
    if (mu.sel && mu.sel.sp === sp) muOutline(c, sp, L, mu.sel);
  }
  if (!shown || (ch >= 0 && ch < 0.75)) muBoard(c, sp, L, ch);
  if (!shown) { for (const f of mu.fly) if (f.P.sp === sp && f.t > 0) muFlyPiece(c, sp, L, f, false);
    if (mu.sel && mu.sel.sp === sp && save.bones[mu.sel.id]) { muOutline(c, sp, L, mu.sel); const P = mu.sel, st = save.bones[P.id];
      muLabel(c, L, P, `${pieceLabel(P)}  ·  ${Math.round(st.c * 100)}% kept  ·  ${placeName(st.d)}`, Math.min(1, mu.selT * 5), '#ffe2a0'); } }
  // the plaque on the pedestal
  const pl = L.plaque; muBrass(c, pl.x0, pl.y0, pl.w, pl.h);
  c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillStyle = '#3a2208';
  c.font = `700 ${Math.min(13, pl.h * 0.42)}px "Pixelify Sans", system-ui, sans-serif`;
  c.fillText(shown ? sp.name : have ? 'Unknown specimen' : 'Empty pedestal', w / 2, pl.y0 + pl.h * 0.38);
  c.font = `600 ${Math.min(9, pl.h * 0.3)}px "Pixelify Sans", system-ui, sans-serif`; c.fillStyle = 'rgba(58,34,8,.8)';
  c.fillText(shown ? 'tap to read' : have ? `${have} of ${sp.P.length} · tap a bone` : `${have} of ${sp.P.length} pieces`, w / 2, pl.y0 + pl.h * 0.74);
  // the velvet rope on its gold posts
  const ry = h - 12, py0 = ry - Math.min(46, h * 0.11), pxL = Math.max(18, L.px0 - 30), pxR = Math.min(w - 18, L.px1 + 30);
  c.strokeStyle = '#6e0c18'; c.lineWidth = 5; c.beginPath(); c.moveTo(pxL, py0 + 4); c.quadraticCurveTo(w / 2, py0 + 30, pxR, py0 + 4); c.stroke();
  c.strokeStyle = '#b4223a'; c.lineWidth = 2; c.beginPath(); c.moveTo(pxL, py0 + 3); c.quadraticCurveTo(w / 2, py0 + 28, pxR, py0 + 3); c.stroke();
  for (const x of [pxL, pxR]) { c.fillStyle = '#7a5418'; c.fillRect(x - 3, py0, 6, ry - py0); c.fillStyle = '#e6be62'; c.fillRect(x - 2, py0, 2, ry - py0); c.fillStyle = '#b8862e'; c.beginPath(); c.ellipse(x, ry, 9, 3, 0, 0, Math.PI * 2); c.fill(); c.fillStyle = '#ffe08a'; c.beginPath(); c.arc(x, py0 - 1, 4.5, 0, Math.PI * 2); c.fill(); c.fillStyle = '#b8862e'; c.beginPath(); c.arc(x + 1, py0, 3, 0, Math.PI * 2); c.fill(); }
  if (ch >= 0.7) { // the whole skeleton: a banner with its reward
    const a = Math.min(1, (ch - 0.7) * 2) * (1 - clamp((ch - 4.5) / 1, 0, 1)), y = 70;
    const t2 = `The museum gave you ${rewardText(sp.reward)}. Tap the plaque!`; c.font = '600 12px "Pixelify Sans", system-ui, sans-serif';
    const bw = Math.min(w - 16, Math.max(240, c.measureText(t2).width + 28));
    c.globalAlpha = a; c.fillStyle = 'rgba(30,8,12,.9)'; c.beginPath(); c.roundRect(w / 2 - bw / 2, y - 4, bw, 50, 8); c.fill(); c.strokeStyle = '#e6be62'; c.lineWidth = 1.5; c.stroke();
    c.font = '700 17px "Pixelify Sans", system-ui, sans-serif'; c.fillStyle = '#ffe2a0'; c.fillText(`${sp.name} complete!`, w / 2, y + 14);
    c.font = `600 ${bw < w - 16 ? 12 : 10}px "Pixelify Sans", system-ui, sans-serif`; c.fillStyle = '#eadfce'; c.fillText(t2, w / 2, y + 33); c.globalAlpha = 1;
  }
  for (const tg of mu.tags) if (tg.P.sp === sp) muLabel(c, L, tg.P, tg.text, Math.min(1, tg.t * 4) * (1 - clamp((tg.t - 1.8) / 0.4, 0, 1)), '#ffe2a0');
  if (mu.sel && mu.sel.sp === sp && shown) { const P = mu.sel, st = save.bones[P.id];
    muLabel(c, L, P, `${P.short}  ·  ${Math.round(st.c * 100)}% kept  ·  ${placeName(st.d)}`, Math.min(1, mu.selT * 5), '#ffe2a0'); }
  drawSign();
  c.textAlign = 'left'; c.textBaseline = 'alphabetic';
}
// a polished brass plate with a bevel
function muBrass(c, x, y, w, h) {
  x = Math.round(x); y = Math.round(y); w = Math.round(w); h = Math.round(h);
  c.fillStyle = '#5b3d12'; c.fillRect(x - 1, y - 1, w + 2, h + 2);
  const g = c.createLinearGradient(0, y, 0, y + h); g.addColorStop(0, '#f2d27a'); g.addColorStop(0.5, '#c9973d'); g.addColorStop(1, '#9a6c24'); c.fillStyle = g; c.fillRect(x, y, w, h);
  c.fillStyle = 'rgba(255,248,220,.6)'; c.fillRect(x + 1, y + 1, w - 2, 1); c.fillStyle = 'rgba(60,36,8,.5)'; c.fillRect(x + 1, y + h - 2, w - 2, 1);
  c.fillStyle = '#7a5418'; for (const [sx, sy] of [[x + 3, y + 3], [x + w - 5, y + 3], [x + 3, y + h - 5], [x + w - 5, y + h - 5]]) c.fillRect(sx, sy, 2, 2); // screws
}
// v49 (Dexter: "instead of a crate full of the bones have them hanging on the wall, with detail"): until a skeleton is
// whole, the bones you've found hang on a specimen board on the wall, each in the place it goes, on brass hooks and
// wires from the board's top rail, with a paper tag. Lost blocks show as grey plaster. Missing bones are an empty hook
// with a "?" tag where they'll hang. You watch it come together; its name stays a mystery until the last piece.
function muPieceSprite(sp, P, st) {
  const key = P.id + ':' + st.m; sp.pc = sp.pc || {}; if (sp.pc[P.id] && sp.pc[P.id].key === key) return sp.pc[P.id].cv;
  const art = skelArt(sp, 3), A = art.getContext('2d').getImageData(0, 0, art.width, art.height).data, Wd = art.width;
  const w = P.mask[0].length, h = P.mask.length, cv = document.createElement('canvas'); cv.width = w * 3; cv.height = h * 3;
  const c = cv.getContext('2d'), id = c.createImageData(w * 3, h * 3), D = id.data; let n = 0;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { if (P.mask[y][x] === '.') continue; const wc = st.m[n++], kept = wc !== '0', X = P.x0 + x, Y = P.y0 + y;
    if (sp.g[Y * sp.w + X] !== P.k + 1) continue;
    for (let v = 0; v < 3; v++) for (let u = 0; u < 3; u++) { const si = ((Y * 3 + v) * Wd + X * 3 + u) * 4; if (!A[si + 3]) continue; const di = ((y * 3 + v) * w * 3 + x * 3 + u) * 4;
      let r = A[si], g = A[si + 1], b = A[si + 2]; if (!kept) { const l = (r + g + b) / 3; r = g = b = l * 0.78 + 30; } // plaster
      else if (wc !== '1') { [r, g, b] = WORN([r, g, b], wc); if (boneCrack(wc, X, Y, u, v, 3)) { r = r * 0.38 + 10; g = g * 0.34 + 6; b = b * 0.3 + 4; } } // v65: worn and cracked
      D[di] = r; D[di + 1] = g; D[di + 2] = b; D[di + 3] = 255; } }
  c.putImageData(id, 0, 0); sp.pc[P.id] = { key, cv }; return cv;
}
function muBoard(c, sp, L, ch) {
  const R = v => Math.round(v / 2) * 2, a = ch >= 0 ? clamp(1 - (ch - 0.25) / 0.45, 0, 1) : 1; if (a <= 0) return;
  const S = L.S, pp = S / 3, bx0 = R(L.ox - 20), by0 = R(Math.max(52, L.oy - 30)), bx1 = R(L.ox + sp.w * S + 20), by1 = R(Math.min(L.oy + sp.h * S + 12, L.pedTop - 6)), rail = by0 + 10;
  c.save(); c.globalAlpha = a; c.imageSmoothingEnabled = false;
  // the board: a dark walnut panel in a moulded frame, hung from two cords off the cornice, brass corner plates
  c.fillStyle = '#5a3c14'; c.fillRect(R((bx0 + bx1) / 2 - 60), 16, 2, by0 - 16); c.fillRect(R((bx0 + bx1) / 2 + 58), 16, 2, by0 - 16);
  c.fillStyle = 'rgba(0,0,0,.35)'; c.fillRect(bx0 + 4, by0 + 4, bx1 - bx0, by1 - by0);
  c.fillStyle = '#1e120a'; c.fillRect(bx0, by0, bx1 - bx0, by1 - by0);
  c.fillStyle = '#6b4524'; c.fillRect(bx0 + 2, by0 + 2, bx1 - bx0 - 4, by1 - by0 - 4);
  c.fillStyle = '#8c5e34'; c.fillRect(bx0 + 2, by0 + 2, bx1 - bx0 - 4, 2); c.fillRect(bx0 + 2, by0 + 2, 2, by1 - by0 - 4);
  c.fillStyle = '#2a170a'; c.fillRect(bx0 + 8, by0 + 8, bx1 - bx0 - 16, by1 - by0 - 16);
  for (let y = by0 + 10; y < by1 - 10; y += 2) { const t = (y - by0) / (by1 - by0); c.fillStyle = `rgb(${46 + (hash(y, 3) * 6 | 0) - t * 10 | 0},${28 - t * 6 | 0},${18 - t * 4 | 0})`; c.fillRect(bx0 + 10, y, bx1 - bx0 - 20, 2); }
  for (let k = 0; k < 7; k++) { c.fillStyle = 'rgba(0,0,0,.18)'; c.fillRect(R(bx0 + 14 + hash(k, sp.w) * (bx1 - bx0 - 40)), by0 + 10, 2, by1 - by0 - 20); } // grain
  c.fillStyle = '#c9973d'; c.fillRect(bx0 + 10, rail - 2, bx1 - bx0 - 20, 2); c.fillStyle = '#7a5418'; c.fillRect(bx0 + 10, rail, bx1 - bx0 - 20, 2); // the brass rail
  for (const [x, y] of [[bx0, by0], [bx1 - 10, by0], [bx0, by1 - 10], [bx1 - 10, by1 - 10]]) { c.fillStyle = '#7a5418'; c.fillRect(x, y, 10, 10); c.fillStyle = '#e6be62'; c.fillRect(x + 2, y + 2, 6, 6); c.fillStyle = '#9a6c24'; c.fillRect(x + 4, y + 4, 2, 2); }
  const found = [];
  for (const P of sp.P) {
    const st = save.bones[P.id], w = P.mask[0].length, h = P.mask.length, cx = R(L.ox + (P.x0 + w / 2) * S), top = R(L.oy + P.y0 * S);
    if (!st || mu.hide.has(P.id)) { // an empty hook waiting, with a "?" tag
      const y = R(L.oy + (P.y0 + h / 2) * S);
      c.fillStyle = 'rgba(234,223,206,.16)'; c.fillRect(cx - 1, rail + 2, 2, y - rail - 10);
      c.fillStyle = '#9a6c24'; c.fillRect(cx - 3, y - 10, 6, 2); c.fillRect(cx + 1, y - 10, 2, 6);
      c.fillStyle = 'rgba(214,196,160,.55)'; c.fillRect(cx - 7, y - 2, 14, 12); c.fillStyle = 'rgba(40,24,10,.7)'; c.font = '700 10px "Pixelify Sans", system-ui, sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText('?', cx, y + 4);
      continue; }
    found.push(P);
    // two wires from the rail down to the bone
    c.fillStyle = 'rgba(200,190,170,.45)'; for (const f of [-0.22, 0.22]) { const x = R(cx + f * w * S); c.fillRect(x, rail + 2, 2, Math.max(0, top - rail)); }
  }
  for (const P of found) { // the bones over their wires, with a soft shadow on the board
    const st = save.bones[P.id], w = P.mask[0].length, h = P.mask.length, x = R(L.ox + P.x0 * S), y = R(L.oy + P.y0 * S), cv = muPieceSprite(sp, P, st);
    c.globalAlpha = a * 0.4; c.drawImage(silhouette(cv), x + 4, y + 4, w * S, h * S); c.globalAlpha = a;
    c.drawImage(cv, x, y, w * S, h * S);
    for (const f of [-0.22, 0.22]) { c.fillStyle = '#e6be62'; c.fillRect(R(L.ox + (P.x0 + w / 2) * S + f * w * S) - 2, y - 2, 6, 4); } // the hooks
  }
  // v60 (Dexter: the % tags covered each other): each tag is placed where it overlaps no other tag (and no tag
  // already placed), trying spots round its bone, then hangs from a thin string to the bone. Its paper is tinted from
  // red (crumbling) through amber to green (perfect).
  const tags = [], hit = (r) => tags.some(o => r.x < o.x + o.w + 3 && r.x + r.w + 3 > o.x && r.y < o.y + o.h + 3 && r.y + r.h + 3 > o.y);
  c.font = '700 9px "Pixelify Sans", system-ui, sans-serif';
  for (const P of found.slice().sort((p1, p2) => (p1.y0 + p1.mask.length) - (p2.y0 + p2.mask.length) || p1.x0 - p2.x0)) {
    const st = save.bones[P.id], w = P.mask[0].length, h = P.mask.length, t = `${Math.round(st.c * 100)}%`, tw = R(c.measureText(t).width + 8), th = 12;
    const ax = L.ox + (P.x0 + w * 0.75) * S, ay = L.oy + (P.y0 + h * 0.75) * S; // where the string ties on
    const bL = L.ox + P.x0 * S, bR = L.ox + (P.x0 + w) * S, bT = L.oy + P.y0 * S, bB = L.oy + (P.y0 + h) * S;
    const cand = [[bR - 4, bB - 6], [bR + 4, (bT + bB) / 2 - 6], [bL - tw - 4, bB - 6], [bR - tw, bB + 4], [bL, bB + 4], [bR + 4, bT], [bL - tw - 4, bT], [(bL + bR) / 2 - tw / 2, bT - th - 4]];
    let best = null;
    find: for (let ring = 0; ring < 6; ring++) for (const [x, y] of cand) for (const dy of ring ? [ring * 14, -ring * 14] : [0]) {
      const r = { x: R(clamp(x, bx0 + 12, bx1 - 12 - tw)), y: R(clamp(y + dy, rail + 6, by1 - 12 - th)), w: tw, h: th };
      if (!hit(r)) { best = r; break find; } }
    if (!best) best = { x: R(clamp(bR - 4, bx0 + 12, bx1 - 12 - tw)), y: R(clamp(bB - 6, rail + 6, by1 - 12 - th)), w: tw, h: th };
    tags.push(Object.assign(best, { t, cnd: st.c, ax, ay }));
  }
  for (const g of tags) { // strings first, so tags sit on top of them
    const sx = clamp(g.ax, g.x, g.x + g.w), sy = clamp(g.ay, g.y, g.y + g.h), n = Math.ceil(Math.hypot(sx - g.ax, sy - g.ay) / 2);
    c.fillStyle = 'rgba(220,205,170,.55)'; for (let k = 0; k <= n; k++) c.fillRect(R(g.ax + (sx - g.ax) * k / n), R(g.ay + (sy - g.ay) * k / n), 2, 2);
    c.fillStyle = '#c9973d'; c.fillRect(R(g.ax) - 1, R(g.ay) - 1, 4, 4); }
  for (const g of tags) {
    const [pr, pg, pb] = condCol(g.cnd), paper = mixc([236, 228, 204], [pr, pg, pb], 0.55);
    c.fillStyle = '#20140a'; c.fillRect(g.x - 1, g.y - 1, g.w + 2, g.h + 2); c.fillStyle = `rgb(${paper[0] | 0},${paper[1] | 0},${paper[2] | 0})`; c.fillRect(g.x, g.y, g.w, g.h);
    c.fillStyle = `rgb(${pr},${pg},${pb})`; c.fillRect(g.x, g.y + g.h - 2, Math.max(2, R(g.w * g.cnd)), 2); // a strip as long as how much survived
    c.fillStyle = '#2a1808'; c.textAlign = 'left'; c.textBaseline = 'middle'; c.fillText(g.t, g.x + 4, g.y + 5);
  }
  c.restore(); c.textAlign = 'center'; c.textBaseline = 'middle';
}
function muLabel(c, L, P, text, a, col) {
  if (a <= 0) return;
  c.font = '700 12px "Pixelify Sans", system-ui, sans-serif'; c.textAlign = 'center';
  const tw = c.measureText(text).width + 16;
  let cx, y;
  { cx = clamp(L.ox + (P.x0 + P.mask[0].length / 2) * L.S, tw / 2 + 8, mu.w - tw / 2 - 8); y = L.oy + P.y0 * L.S - 16; if (y < 74) y = L.oy + (P.y0 + P.mask.length) * L.S + 22; }
  c.globalAlpha = a; c.fillStyle = 'rgba(16,11,8,.88)'; c.beginPath(); c.roundRect(cx - tw / 2, y - 14, tw, 22, 6); c.fill();
  c.fillStyle = col; c.fillText(text, cx, y + 1); c.globalAlpha = 1;
}
function muOutline(c, sp, L, P) {
  const a = 0.55 + 0.35 * Math.sin(mu.selT * 6), k = P.k + 1, R = v => Math.round(v), lw = Math.max(1.5, L.S * 0.2);
  c.fillStyle = `rgba(255,214,120,${a})`;
  for (let y = P.y0; y < P.y0 + P.mask.length; y++) for (let x = P.x0; x < P.x0 + P.mask[0].length; x++) {
    const i = y * sp.w + x; if (sp.g[i] !== k) continue;
    const X0 = R(L.ox + x * L.S), X1 = R(L.ox + (x + 1) * L.S), Y0 = R(L.oy + y * L.S), Y1 = R(L.oy + (y + 1) * L.S), same = (xx, yy) => xx >= 0 && yy >= 0 && xx < sp.w && yy < sp.h && sp.g[yy * sp.w + xx] === k;
    if (!same(x, y - 1)) c.fillRect(X0, Y0 - lw, X1 - X0, lw); if (!same(x, y + 1)) c.fillRect(X0, Y1, X1 - X0, lw);
    if (!same(x - 1, y)) c.fillRect(X0 - lw, Y0, lw, Y1 - Y0); if (!same(x + 1, y)) c.fillRect(X1, Y0, lw, Y1 - Y0);
  }
}
// a piece on its way in: it rises from below, a little big and tilted, and drops into the crate (or settles into its place)
function muFlyPiece(c, sp, L, f, toCrate) {
  if (f.t >= 0.85) return;
  const u = clamp(f.t / 0.85, 0, 1), e = 1 - Math.pow(1 - u, 3), P = f.P, st = save.bones[P.id]; if (!st) return;
  const w = P.mask[0].length, h = P.mask.length, S = toCrate ? Math.min(L.S, L.crate.w * 0.8 / Math.max(w, h)) : L.S;
  const tx = toCrate ? mu.w / 2 : L.ox + (P.x0 + w / 2) * L.S, ty = toCrate ? L.crate.y0 + 4 : L.oy + (P.y0 + h / 2) * L.S;
  const cx = tx, cy = ty + (mu.h - ty + h * S) * (1 - e), sc = (1 + 0.35 * (1 - e)) * (toCrate ? 1 - u * 0.5 : 1), rot = 0.35 * (1 - e) * (P.k % 2 ? 1 : -1);
  c.save(); c.translate(cx, cy); c.rotate(rot); c.scale(sc, sc);
  const g = c.createRadialGradient(0, 0, 4, 0, 0, Math.max(w, h) * S * 0.8); g.addColorStop(0, `rgba(255,236,190,${0.35 * (1 - u * 0.6)})`); g.addColorStop(1, 'rgba(255,236,190,0)'); c.fillStyle = g; c.fillRect(-w * S, -h * S, w * S * 2, h * S * 2);
  // v60 (Dexter: pieces popped from blocky to detailed when they landed): the piece flies in as its finished,
  // detailed self, the same picture it hangs as, so nothing changes when it settles
  { const cv = muPieceSprite(sp, P, st); c.imageSmoothingEnabled = false; c.globalAlpha = 0.35; c.drawImage(silhouette(cv), -w * S / 2 + 4 * (1 - e), -h * S / 2 + 6 * (1 - e), w * S, h * S); c.globalAlpha = 1; c.drawImage(cv, -w * S / 2, -h * S / 2, w * S, h * S); }
  c.restore();
}
// the plaque, close up: the name, when it lived, a fact most people know and one even fans might not
function muWrap(c, text, maxW) { const words = text.split(' '), lines = []; let cur = ''; for (const wd of words) { const t = cur ? cur + ' ' + wd : wd; if (c.measureText(t).width > maxW && cur) { lines.push(cur); cur = wd; } else cur = t; } if (cur) lines.push(cur); return lines; }
function muDrawPlaque(c, sp, a) {
  const w = mu.w, h = mu.h, done = spDone(sp) && save.boneDone[sp.id] === 2, F = FACTS[sp.id];
  c.globalAlpha = a * 0.7; c.fillStyle = '#0c0604'; c.fillRect(0, 0, w, h); c.globalAlpha = a;
  const pw = Math.min(600, w - 40), x = (w - pw) / 2, pad = 18, inner = pw - pad * 2;
  // lay the text out first, at the biggest size that fits
  let fs = 13, lines;
  const layout = s => { const L2 = []; c.font = `600 ${s}px "Pixelify Sans", system-ui, sans-serif`;
    if (done && F) { L2.push(['h', 'What it was']); for (const l of muWrap(c, F[0], inner)) L2.push(['p', l]); L2.push(['gap']); L2.push(['h', 'Did you know?']); for (const l of muWrap(c, F[1], inner)) L2.push(['p', l]); }
    else { const have = sp.P.filter(P => save.bones[P.id]).length; for (const l of muWrap(c, `An unknown specimen. ${have} of ${sp.P.length} pieces have come in so far. Dig them out of the ${(ERAS.find(E => E.ids.includes(sp.id)) || {}).name || ''} rock and the plaque will tell you what it was.`, inner)) L2.push(['p', l]); }
    return L2; };
  const hOf = (L2, s) => 56 + L2.reduce((t, l) => t + (l[0] === "gap" ? s * 0.6 : l[0] === "h" ? s * 1.5 : s * 1.32), 0) + pad * 1.6;
  for (; fs >= 9; fs -= 0.5) { lines = layout(fs); if (hOf(lines, fs) <= h - 30) break; }
  const ph = hOf(lines, fs), y = Math.max(15, (h - ph) / 2);
  c.fillStyle = 'rgba(0,0,0,.5)'; c.fillRect(x + 6, y + 6, pw, ph);
  muBrass(c, x, y, pw, ph); c.fillStyle = 'rgba(80,50,10,.18)'; c.fillRect(x + 8, y + 8, pw - 16, ph - 16); c.strokeStyle = 'rgba(80,50,10,.5)'; c.lineWidth = 1; c.strokeRect(x + 8.5, y + 8.5, pw - 17, ph - 17);
  c.textAlign = 'center'; c.textBaseline = 'alphabetic'; c.fillStyle = '#2a1604';
  c.font = '700 20px "Pixelify Sans", system-ui, sans-serif'; c.fillText(done ? sp.name : 'Unknown specimen', w / 2, y + 30);
  c.font = '600 11px "Pixelify Sans", system-ui, sans-serif'; c.fillStyle = 'rgba(42,22,4,.75)'; c.fillText(done ? sp.era : '???', w / 2, y + 47);
  c.textAlign = 'left'; let yy = y + 56 + pad * 0.4;
  for (const l of lines) {
    if (l[0] === 'gap') { yy += fs * 0.6; continue; }
    if (l[0] === 'h') { yy += fs * 1.5; c.font = `700 ${fs}px "Pixelify Sans", system-ui, sans-serif`; c.fillStyle = '#5a2a06'; c.fillText(l[1].toUpperCase(), x + pad, yy); continue; }
    yy += fs * 1.32; c.font = `500 ${fs}px "Pixelify Sans", system-ui, sans-serif`; c.fillStyle = '#2a1604'; c.fillText(l[1], x + pad, yy);
  }
  c.textAlign = 'center'; c.font = '600 10px "Pixelify Sans", system-ui, sans-serif'; c.fillStyle = 'rgba(234,223,206,.7)'; c.fillText('tap anywhere to step back', w / 2, Math.min(h - 6, y + ph + 16));
  c.globalAlpha = 1; c.textAlign = 'left';
}

