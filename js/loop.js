"use strict";
// Part of Pickaxe Pit. All js/ files share one global scope, loaded in the order index.html lists them. See CLAUDE.md.
// ---------- loop ----------
let last = performance.now(), acc = 0, hudShop = null;
const beltEl = document.getElementById('belt'), coinsEl = document.getElementById('coins');
const setStyle = (el, k, v) => { const c = el.__st || (el.__st = {}); if (c[k] !== v) { c[k] = v; el.style[k] = v; } };
function frame(now) {
  requestAnimationFrame(frame);
  gfxFrame(now);
  if (gd.open) { last = now; return; } // v43: the geode bench covers the whole screen, so the world waits (phones were drawing both)
  if (!W) { if (viewW !== cvs.getBoundingClientRect().width || viewH !== cvs.getBoundingClientRect().height) resize(); last = now; return; }
  try { tick(now); } catch (err) { console.error(err); recover(); }
}
// ---------- v52: graphics that adapt to the phone ----------
// Every 2 s of play in the mine, the average frame time is checked. Slower than about 40 fps: the canvas drops to the
// next lower resolution (1.5 -> 1 -> 0.75 backing pixels per screen pixel). If that didn't help (the time goes into
// physics, or the phone caps the frame rate), it goes back up and stops trying. After a minute at a lower level it
// tries one level up again, and keeps it if frames stay fast. Graphics: Auto / High / Medium / Low in the dev panel.
function gfxSet(lv) { if (lv === gfx.lv) return; gfx.lv = lv; resize(); gfxUi(); }
function gfxUi() { try { if (setg.open) setgUi(); } catch (e) { } }
function gfxCycle() { const order = ['auto', 'High', 'Medium', 'Low'], m = order[(order.indexOf(gfx.mode) + 1) % order.length];
  gfx.mode = m; save.gfx = m; persist(); gfx.stuck = 0; gfx.prev = null; gfx.slow = 0; gfx.upT = 0; if (m !== 'auto') gfxSet(GFX_NAME.indexOf(m)); else gfxSet(0); gfxUi(); }
function gfxFrame(now) {
  const d = gfx.lastNow ? now - gfx.lastNow : 0; gfx.lastNow = now;
  const busy = document.hidden || so.open || tree.open || mu.open || gd.open || wb.open || depthSlide || !W;
  if (d <= 0 || d > 250 || busy) { gfx.acc = gfx.n = 0; return; } // a pause, a hidden tab or another screen: don't count it
  gfx.acc += d; gfx.n++; gfx.ms = gfx.ms ? gfx.ms * 0.95 + d * 0.05 : d;
  if (gfx.show && (gfx.fpsT += d) > 500) { gfx.fpsT = 0; const el = document.getElementById('fps'); el.textContent = `${Math.round(1000 / gfx.ms)} fps  ${gfx.ms.toFixed(1)} ms\nrocks ${rocks.length} (${rocks.filter(r => r.sl).length} resting)\nres ${DPR}x ${GFX_NAME[gfx.lv]}${gfx.mode === 'auto' ? ' auto' : ''}`; }
  if (gfx.acc < 2000) return;
  const avg = gfx.acc / gfx.n; gfx.acc = gfx.n = 0;
  if (gfx.mode !== 'auto') return;
  if (gfx.prev) { // judge the last change
    const p = gfx.prev; gfx.prev = null;
    if (p.down && avg > p.avg * 0.9) { gfx.stuck = now + 120000; gfxSet(p.from); return; } // no better: resolution isn't the problem here
    if (!p.down && avg > 25) { gfx.upT = now + 120000; gfxSet(p.from); return; } // too slow at the higher level: back down, for a while
  }
  if (avg > 25 && gfx.lv < GFX_DPR.length - 1 && !(gfx.stuck > now)) { if (++gfx.slow >= 2) { gfx.slow = 0; gfx.prev = { from: gfx.lv, avg, down: true }; gfx.upT = now + 60000; gfxSet(gfx.lv + 1); } }
  else { gfx.slow = 0; if (avg < 18 && gfx.lv > 0 && now > gfx.upT) { gfx.prev = { from: gfx.lv, avg, down: false }; gfxSet(gfx.lv - 1); } }
}
// if anything in the simulation goes non-finite, put the pick and bag back instead of freezing
function recover() {
  resetPick();
  makeBag(bag.floorY);
  for (let k = rocks.length - 1; k >= 0; k--) { const r = rocks[k]; if (!isFinite(r.x) || !isFinite(r.y) || r.y > H + 60 || r.y < -60) rocks.splice(k, 1); }
}
function tick(now) {
  let dt = (now - last) / 1000; last = now;
  if (dt > 0.05) dt = 0.05;
  tNow += dt; caseStep(dt);
  if (dyn.mode && camX < -20) endItem();
  acc += dt;
  let n = Math.floor(acc / DT); acc -= n * DT;
  // v52: never more than 8 physics steps (1/30 s) per frame. A slow frame used to ask for up to 12, which made the next
  // frame slower still (a phone that dipped below 30 fps could spiral down). Below 30 fps the game now runs a little slow
  // instead of stuttering.
  if (n > MAX_STEPS) { n = MAX_STEPS; acc = 0; }
  reinAim();
  if (n > 0 && fingerFrom && fingerTo) {
    for (let k = 0; k < n; k++) {
      const t = (k + 1) / n;
      fingerCur = { x: fingerFrom.x + (fingerTo.x - fingerFrom.x) * t, y: fingerFrom.y + (fingerTo.y - fingerFrom.y) * t };
      step();
    }
    fingerFrom = fingerTo;
  } else {
    for (let k = 0; k < n; k++) step();
  }
  // the view slides to the shop when you carry the pouch to the left edge, and back when you carry it to the right edge
  if (bag.carry !== null && bag.carryAt) {
    const sx = bag.carryAt.x - camX;
    if (camTarget === 0 && sx < W * 0.07) camTarget = -SW;
    else if (camTarget === -SW && sx > W * 0.93) camTarget = 0;
  }
  if (depthSlide) { // breaking through: the view pans from the old wall onto the new one, and the pouch rolls out of the tunnel
    const S = depthSlide; S.t = Math.min(1, S.t + dt / 1.9);
    const e = S.t < 0.5 ? 4 * S.t * S.t * S.t : 1 - Math.pow(-2 * S.t + 2, 3) / 2;
    camX = S.off * (1 - e); camTarget = 0;
    if (S.bagShift) { const d = S.bagShift * e - S.shifted; S.shifted += d;
      for (const q of bag.pts) { q.x += d; q.px += d; } for (const t of bag.tails) for (const q of t) { q.x += d; q.px += d; }
      for (const r of rocks) if (r.inside) { r.x += d; r.px += d; } updateBagInfo(); }
    refreshPointers();
    if (S.t >= 1) { depthSlide = null; camX = 0; }
  }
  // a pouch thrown (or tumbling) across into the other room takes the view with it
  else if (bag.carry === null && Math.hypot(bag.vmx || 0, bag.vmy || 0) > 120 * DT) {
    const room = bag.cen.x < 0 ? -SW : 0;
    if (room !== camTarget) camTarget = room;
  }
  if (!depthSlide) {
    const oc = camX;
    const e = camTarget - camX, stepMax = SW * 1.6 * dt; // eased, and never faster than a smooth glide
    camX += clamp(e * Math.min(1, dt * 4), -stepMax, stepMax); if (Math.abs(camTarget - camX) < 0.3) camX = camTarget;
    const d = camX - oc;
    if (d) {
      // whatever your finger holds rides along with the view, so the slide doesn't yank it
      if (bag.carry !== null) {
        // the pouch rides along as far as it can without going into rock; if it can't move at all, it's let go
        // (rather than being yanked through the rock by your finger, which used to fling everything out of it)
        let dd = d; for (let k = 0; k < 4 && dd && !bagCanShift(dd); k++) dd = k < 3 ? dd / 2 : 0;
        if (!dd) { bag.carry = null; bag.carryAt = null; bag.carryIdx = null; }
        for (const q of bag.pts) { q.x += dd; q.px += dd; }
        for (const t of bag.tails) for (const q of t) { q.x += dd; q.px += dd; }
        for (const r of rocks) if (r.inside) { r.x += dd; r.px += dd; }
        updateBagInfo();
      }
      if (grabPtr !== null) for (const r of rocks) if (r.held) { r.x += d; r.px += d; }
      if (pick.held && !pick.stuck) pick.cx += d;
      refreshPointers();
    }
  }
  // how hard the pouch is being shaken (sudden changes in the finger's speed)
  if (bag.carry !== null && bag.carryAt) {
    const c = { x: bag.carryAt.x - camX, y: bag.carryAt.y }, l = bag.shakeAt; // on-screen, so the view sliding isn't a shake
    if (l && dt > 0) {
      const vx = (c.x - l.x) / dt, vy = (c.y - l.y) / dt, pv = bag.shakeV;
      bag.stillT = Math.hypot(vx, vy) < 70 ? (bag.stillT || 0) + dt : 0; // holding it still over a spot
      if (Math.hypot(vx, vy) > 40) {
        // only back-and-forth counts: a quick but smooth carry isn't a shake
        if (pv && vx * pv.x + vy * pv.y < 0) bag.shake += Math.hypot(vx - pv.x, vy - pv.y) * 0.0016;
        bag.shakeV = { x: vx, y: vy };
      }
    }
    bag.shakeAt = { x: c.x, y: c.y };
  } else { bag.shakeAt = null; bag.shakeV = null; }
  bag.shake = Math.min(1.5, bag.shake * Math.exp(-dt * 3));
  // v49: the HUD is only touched when something changes (writing it every frame made the browser restyle every frame)
  const inShop = camTarget < 0;
  if (hudShop !== inShop) { hudShop = inShop;
    navEl.innerHTML = inShop ? 'Mine &#9654;' : '&#9664; Shop';
    navEl.style.left = inShop ? 'auto' : ''; navEl.style.right = inShop ? 'calc(12px + env(safe-area-inset-right,0px))' : '';
    document.getElementById('reset').style.display = inShop ? 'none' : '';
    storeBtn.style.display = museumBtn.style.display = document.getElementById('mapBtn').style.display = document.getElementById('dynBtn').style.display = inShop ? 'block' : 'none'; dynBtnShow(); }
  { const q = shop.quote, show = camTarget < 0 && Math.abs(camX - camTarget) < 4 && !so.open && q && shop.quoteT > 0.5 && (q.stone + q.hard + q.gold + q.gem + q.ruby) > 0 && canSort() && !q.machine;
    setStyle(sortBtn, 'display', show ? 'block' : 'none');
    if (show) { const wx = (shop.benchX0 + shop.benchX1) / 2 * CS, wy = (shop.benchRow + 2) * CS + 14; setStyle(sortBtn, 'left', `${Math.round(vox + (wx - camX) * vs)}px`); setStyle(sortBtn, 'top', `${Math.round(voy + wy * vs)}px`); } }
  setStyle(beltEl, 'display', camTarget < 0 || so.open || tree.open || mu.open || gd.open ? 'none' : '');
  setStyle(coinsEl, 'transform', `translateX(-50%) scale(${(1 + coinPop * 0.25).toFixed(2)})`);
  updateQuote(dt); updateLava(dt); tutStep(dt);
  // a finger dragging over loose rocks keeps scooping them up while the hand has room
  if (grabPtr !== null && grabAt && !(Math.hypot(grabAt.x - bag.mouth.x, grabAt.y - bag.mouth.y) < 26 + bag.gap)) {
    if (sweepRocks(16)) buzz(4);
  }
  const tp = wpt(pick.tipLoc.a, pick.tipLoc.b);
  pick.trail.push({ x: tp.x, y: tp.y }); if (pick.trail.length > 10) pick.trail.shift();
  // the bag turns see-through while a finger is over it
  let over = false;
  const bb = bag.bbox;
  if (bb) for (const p of pointers.values()) if (p.x > bb.x0 && p.x < bb.x1 && p.y > bb.y0 - 20 && p.y < bb.y1) over = true;
  bag.alpha += ((over ? 0.25 : 1) - bag.alpha) * Math.min(1, dt * 10);
  updateDust(dt); updateFx(dt); updateFractures(dt); updateFossils(dt); hazardTick(dt); cartTick(dt);
  if ((settleT -= dt) <= 0 && broken !== settleBroken) { settleT = 0.12; settleBroken = broken; settleGrid(); }
  if (depthBanner > 0) depthBanner -= dt;
  // dug all the way through the boulder at the far right: on to the next depth
  // (the pouch has to make it through: carry or throw it into the hole at the far right edge)
  if (!depthSlide && camTarget === 0 && bag.bbox && bag.bbox.x1 >= W - 5 && bag.cen.x > W * 0.75) setDepth(depth + 1, true, true);
  // or the tool, thrown through the hole: the pouch comes along with you
  else if (!depthSlide && camTarget === 0 && holeY !== null && !pick.held && pickPtr === null) { const g = wpt(0, 0); if (g.x > W - 10 && Math.abs(g.y - holeY) < 40 && bag.bbox) { const b = bag.bbox; moveBag(W - (b.x1 - b.x0) / 2 - 6 - bag.cen.x + (bag.cen.x - (b.x0 + b.x1) / 2), Math.min(holeY, bag.floorY - (b.y1 - b.y0) / 2) - bag.cen.y); setDepth(depth + 1, true, true); } }
  // is there a way through the boulder yet? (checked a few times a second)
  if ((holeT -= dt) <= 0) { holeT = 0.25; holeY = findHole(); }
  pick.heat = Math.max(0, pick.heat - dt * 0.05); drillCool(dt);
  if (pick.tool === 'pick' && pick.heat > 0.9 && Math.random() < (pick.heat - 0.9) * 0.5) { const h = wpt(pick.Lg, 0); spawnSmoke(h.x, h.y - 3, 1); }
  shake *= Math.pow(0.0005, dt); hurtT = Math.max(0, hurtT - dt);
  if (dirty.size) {
    fogStep();
    for (const key of dirty) drawCell(key % 65536, Math.floor(key / 65536));
    dirty.clear();
  }
  if (!isFinite(pick.cx + pick.cy + pick.th) || !bag.pts.every(p => isFinite(p.x + p.y))) recover();
  else if (pick.cx < -SW - 60 || pick.cx > W + 60 || pick.cy < -60 || pick.cy > H + 60) resetPick();
  // v57 (low fps on the sorting table): the mine was still drawn every frame under the sorting table and the
  // geode bench, which cover the whole screen. Two full-screen canvases a frame; now only the one you can see.
  if (!so.open && !gd.open) render();
}

// ---------- sizing ----------
function resize() {
  const r = cvs.getBoundingClientRect();
  // v49: everything in the mine is pixel art on a 2 px grid, so the canvas doesn't need the phone's full density:
  // 1.5 backing pixels per CSS pixel (was up to 2.5) is 2.8x fewer pixels to fill each frame and still 3 per art pixel
  // v52: and lower still (1, then 0.75) when the phone can't keep up: see gfx below
  DPR = Math.min(window.devicePixelRatio || 1, GFX_DPR[gfx.lv]);
  viewW = Math.max(1, r.width); viewH = Math.max(1, r.height);
  cvs.width = Math.round(viewW * DPR); cvs.height = Math.round(viewH * DPR);
  const landscape = viewW >= viewH;
  // build the mine only once the screen has a real landscape size, and rebuild if that size changes a lot
  // (phones often report a tiny or portrait size for a moment while the page loads)
  if (landscape && viewH >= 150 && (!W || Math.abs(viewW - W) / W > 0.18 || Math.abs(viewH - H) / H > 0.25)) genWorld();
  if (!W) return;
  vs = Math.min(viewW / W, viewH / H);
  vox = (viewW - W * vs) / 2; voy = (viewH - H * vs);
}
window.addEventListener('resize', resize);
try { new ResizeObserver(() => resize()).observe(cvs); } catch (e) { }
resize();
// the first frame is requested at the end of js/test-hooks.js, once every file has loaded
// ---------- v51: welcome back: the museum's visitors paid while you were away ----------
// Coins an hour = 3 x sqrt(the kept share of every piece on show, added up) + 2 for every finished skeleton. Square root,
// so the first pieces count most and a full museum doesn't turn into an idle game. Pays for up to 8 hours away and
// shows once you've been gone 10 minutes. About a third of an early trip; around one trip a day once the museum is full.
const WB_CAP_H = 8, WB_MIN_MS = 10 * 60 * 1000;
function museumRate() {
  let S = 0, n = 0, C = 0;
  for (const id in (save.bones || {})) { S += save.bones[id].c || 0; n++; }
  for (const k in (save.boneDone || {})) if (save.boneDone[k]) C++;
  return { perH: n ? Math.round((3 * Math.sqrt(S) + 2 * C) * 10) / 10 : 0, n, C };
}
const wb = { open: false, total: 0, shown: 0, t: 0, raf: 0, walkers: [], coins: [], pile: 0, hours: 0 };
const fmtAway = ms => { const m = Math.round(ms / 60000), d = Math.floor(m / 1440), h = Math.floor((m % 1440) / 60), mm = m % 60;
  return d ? `${d} day${d > 1 ? 's' : ''} ${h} h` : h ? `${h} h ${mm} min` : `${mm} min`; };
function wbSeen() { if (document.visibilityState === 'visible' && !wb.open) { save.seen = Date.now(); persist(); } }
function wbCheck(force) {
  if (wb.open) return;
  const now = Date.now(), seen = force ? now - force : save.seen;
  if (!seen || seen > now) { save.seen = now; persist(); return; } // first run with v51, or the clock went back
  const away = now - seen, R = museumRate();
  if (away < WB_MIN_MS || R.perH <= 0) { if (!force) { save.seen = now; persist(); } return; }
  const hours = Math.min(WB_CAP_H, away / 3600000), total = Math.round(R.perH * hours);
  save.seen = now; persist();
  if (total < 1) return;
  // what you're owed is banked straight away, so closing the page doesn't lose it; the popup just shows it coming in
  save.wbOwed = (save.wbOwed || 0) + total; persist();
  wbShow(total, away, hours, R);
}
function wbShow(total, away, hours, R) {
  wb.open = true; wb.total = total; wb.shown = 0; wb.t = 0; wb.walkers = []; wb.coins = []; wb.pile = 0; wb.hours = hours; wb.done = false;
  document.getElementById('wbAway').textContent = `You were away ${fmtAway(away)}.`;
  document.getElementById('wbL1').textContent = `${R.n} piece${R.n === 1 ? '' : 's'} on show${R.C ? ` · ${R.C} skeleton${R.C === 1 ? '' : 's'} complete` : ''} · ${R.perH} coins an hour`;
  document.getElementById('wbL2').textContent = hours >= WB_CAP_H ? `The till was full: it holds ${WB_CAP_H} hours` : `Till: ${fmtAway(hours * 3600000)} of ${WB_CAP_H} h`;
  document.getElementById('wbFill').style.width = `${Math.round(Math.min(1, hours / WB_CAP_H) * 100)}%`;
  document.getElementById('wbN').textContent = '0';
  document.getElementById('wb').hidden = false;
  cancelAnimationFrame(wb.raf); let last = performance.now();
  const loop = now => { const dt = Math.min(0.05, (now - last) / 1000); last = now; wbStep(dt); wbDraw(); if (wb.open) wb.raf = requestAnimationFrame(loop); };
  wb.raf = requestAnimationFrame(loop);
}
function wbCollect() {
  if (!wb.open) return;
  const owed = save.wbOwed || 0; save.wbOwed = 0; save.coins += owed; persist(); updateHud(); coinPop = 1;
  audioInit(); sfx('sell', Math.min(24, 6 + owed / 20), 0.1); buzz(40);
  // a little stream of pixel coins from the button up to your purse
  const b = document.getElementById('wbOk').getBoundingClientRect(), c = coinsEl.getBoundingClientRect(), host = document.getElementById('wb').parentNode;
  for (let k = 0; k < Math.min(14, 4 + Math.ceil(owed / 25)); k++) {
    const el = document.createElement('i'); el.className = 'wbFly';
    el.style.left = `${b.left + b.width / 2 + (Math.random() - 0.5) * b.width * 0.6}px`; el.style.top = `${b.top + b.height / 2}px`;
    document.body.appendChild(el);
    setTimeout(() => { el.style.transform = `translate(${c.left + 18 - parseFloat(el.style.left)}px,${c.top + c.height / 2 - parseFloat(el.style.top)}px)`; el.style.opacity = '0.2'; }, 30 + k * 45);
    setTimeout(() => { el.remove(); if (k % 3 === 0) sfx('tink', 0.8, 0.03); }, 650 + k * 45);
  }
  wb.open = false; document.getElementById('wb').hidden = true;
}
// a little pixel scene (1 art pixel = 2 CSS px): the museum front, visitors walking in, coins dropping into the till
const WB_SHIRTS = ['#c8553d', '#3d7cc8', '#e0b13a', '#5aa35a', '#a45ac8', '#e07a9a', '#e8e0d0'];
function wbStep(dt) {
  wb.t += dt;
  const p = Math.min(1, wb.t / 1.8), e = 1 - Math.pow(1 - p, 3), was = wb.shown;
  wb.shown = Math.round(wb.total * e);
  if (wb.shown !== was) { document.getElementById('wbN').textContent = wb.shown; sfx('tink', 0.5 + 0.5 * p, 0.06);
    const drops = Math.min(3, Math.ceil((wb.shown - was) / Math.max(1, wb.total / 24))); for (let k = 0; k < drops; k++) wb.coins.push({ x: 101 + Math.random() * 14 | 0, y: 4 - k * 4, vy: 0 }); }
  if (p >= 1 && !wb.done) { wb.done = true; [0, 2, 4, 7].forEach((n, k) => setTimeout(() => ping(NOTES[n], 0.07, 0.6, 0), k * 90)); }
  if (Math.random() < dt * (wb.t < 2 ? 3 : 0.8) && wb.walkers.length < 7) wb.walkers.push({ x: 86, ph: Math.random() * 4, sp: 9 + Math.random() * 6, c: WB_SHIRTS[(Math.random() * WB_SHIRTS.length) | 0], hat: Math.random() < 0.3 });
  for (let k = wb.walkers.length - 1; k >= 0; k--) { const w = wb.walkers[k]; w.x -= w.sp * dt; w.ph += dt * w.sp * 0.5; if (w.x < 33) wb.walkers.splice(k, 1); }
  const floor = 46 - Math.round(Math.min(1, wb.shown / Math.max(1, wb.total)) * 7);
  for (let k = wb.coins.length - 1; k >= 0; k--) { const c = wb.coins[k]; c.vy += 260 * dt; c.y += c.vy * dt; if (c.y >= floor - 2) wb.coins.splice(k, 1); }
}
function wbDraw() {
  const cv = document.getElementById('wbCv'), c = cv.getContext('2d'), R = (x, y, w, h, col) => { c.fillStyle = col; c.fillRect(x | 0, y | 0, w, h); };
  c.clearRect(0, 0, 128, 56);
  R(0, 0, 128, 56, '#1d140e'); for (let k = 0; k < 18; k++) R((hash(k, 3) * 128) | 0, (hash(k, 7) * 40) | 0, 2, 2, '#2e2016'); // cave wall
  R(0, 48, 128, 8, '#43301f'); R(0, 48, 128, 2, '#5c432c'); // floor
  // the museum front: steps, four columns, a pediment with a bone on it, a lit doorway
  R(6, 44, 52, 4, '#8f8270'); R(8, 42, 48, 2, '#a89a84'); R(6, 44, 52, 1, '#c4b69c');
  R(10, 18, 44, 24, '#7a6e5e'); R(10, 18, 44, 2, '#958872');
  for (let k = 0; k < 4; k++) { const x = 12 + k * 12 - (k > 1 ? 0 : 0); R(x, 20, 4, 22, '#d8ccb2'); R(x, 20, 1, 22, '#f0e6d0'); R(x + 3, 20, 1, 22, '#a89a84'); R(x - 1, 20, 6, 2, '#e8dcc2'); R(x - 1, 40, 6, 2, '#b8ab92'); }
  R(26, 26, 12, 16, '#2a1a10'); R(27, 27, 10, 15, '#f3c25a'); R(27, 27, 10, 2, '#ffe08a'); // the doorway, lamplit inside
  for (let k = 0; k < 9; k++) R(8 + k * 3, 16 - k, 48 - k * 6, 2, k % 2 ? '#d0c4aa' : '#e0d4ba'); // stepped pediment
  R(24, 11, 16, 1, '#3a2c20'); R(26, 9, 12, 2, '#f6efe0'); R(24, 8, 3, 2, '#f6efe0'); R(24, 11, 3, 1, '#f6efe0'); R(37, 8, 3, 2, '#f6efe0'); R(37, 11, 3, 1, '#f6efe0'); // the bone
  // visitors walking in
  for (const w of wb.walkers) { const x = Math.round(w.x), st = Math.floor(w.ph) % 2;
    R(x, 40, 3, 4, w.c); R(x, 37, 3, 3, '#e8b48a'); if (w.hat) R(x - 1, 36, 5, 1, '#3a2c20');
    R(x + (st ? 0 : 1), 44, 1, 4, '#2a1f18'); R(x + (st ? 2 : 1), 44, 1, 4, '#2a1f18'); }
  // the till: a wooden chest, filling with coins
  const fill = Math.round(Math.min(1, wb.shown / Math.max(1, wb.total)) * 7);
  R(96, 38, 24, 10, '#6d4325'); R(96, 38, 24, 2, '#9a6a3e'); R(96, 46, 24, 2, '#4a2b14'); R(106, 41, 4, 3, '#f3c25a');
  R(96, 36, 24, 2, '#3a2410');
  for (let k = 0; k < fill; k++) { const wdt = 22 - k * 2; R(97 + k, 37 - k, wdt, 1, k % 2 ? '#e1b552' : '#ffd27a'); if (k % 2 === 0) R(99 + ((hash(k, 5) * (wdt - 4)) | 0), 37 - k, 1, 1, '#fff2c0'); }
  for (const co of wb.coins) { R(co.x, Math.round(co.y), 3, 3, '#e1b552'); R(co.x, Math.round(co.y), 2, 1, '#fff2c0'); R(co.x + 2, Math.round(co.y) + 2, 1, 1, '#8f6420'); }
  // a sign by the door: + coins
  R(62, 30, 26, 10, '#4a2b14'); R(62, 30, 26, 1, '#6d4325'); R(74, 40, 2, 8, '#3a2410');
  c.fillStyle = '#ffd27a'; c.font = '8px "Pixelify Sans", monospace'; c.textBaseline = 'middle'; c.textAlign = 'center'; c.fillText('OPEN', 75, 35.5);
}
document.getElementById('wbOk').addEventListener('click', wbCollect);
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden') { if (!wb.open) { save.seen = Date.now(); persist(); } } else wbCheck(); });
addEventListener('pagehide', () => { if (!wb.open) { save.seen = Date.now(); persist(); } });
setInterval(wbSeen, 15000);
// owed from a popup that was closed by leaving the page: paid on the next load
if (save.wbOwed > 0) { save.coins += save.wbOwed; save.wbOwed = 0; persist(); }
setTimeout(() => wbCheck(), 700);

