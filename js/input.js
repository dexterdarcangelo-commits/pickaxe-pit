"use strict";
// Part of Pickaxe Pit. All js/ files share one global scope, loaded in the order index.html lists them. See CLAUDE.md.
// ---------- input ----------
let fingerFrom = null, fingerTo = null, fingerCur = null, pickPtr = null;
// the tool is driven like a trackpad: it follows how your finger MOVES, not where it is, so your hand never covers it
const PAD_GAIN = 1.3; let padFrom = null, padAim = null; // finger and aim point (screen space) when the drag started
function padTarget(s) { return { x: clamp(padAim.x + (s.x - padFrom.x) * PAD_GAIN, 4, W - 4) + camX, y: clamp(padAim.y + (s.y - padFrom.y) * PAD_GAIN, 4, H - 4) }; }
// v40: the root of the 'stuck pick'. The aim point follows the finger even after the tool has hit the wall, so pushing
// into the wall ran the aim deep inside the rock; pulling back then had to bring it all the way out again before the tool
// moved at all (a dead zone of 100+ px that felt like the pick was glued in). Now the aim stops a little way inside the rock.
const AIM_LEAD = 26; // how far ahead of the grip the aim may sit while it's inside rock (the finger spring is already at full force by then)
function reinAim() {
  if (pickPtr === null || !padAim || !padFrom || pick.stuck) return;
  const sp = screenPts.get(pickPtr); if (!sp) return;
  const t = padTarget(sp);
  if (!solidPx(t.x, t.y)) return;
  // v42: with dynamite in hand the finger drives the stick or match, not the pick, so the lead is measured from the
  // stick's tip (or the match head). Measuring it from the pick left the stick unable to push into rock: dynamite broke.
  const it = dyn.mode === 'stick' && dyn.stick ? { x: dyn.stick.x + Math.cos(dyn.stick.a) * STICK_L, y: dyn.stick.y + Math.sin(dyn.stick.a) * STICK_L } : dyn.mode === 'match' && dyn.match ? { x: dyn.match.x + Math.cos(dyn.match.a) * MATCH_L, y: dyn.match.y + Math.sin(dyn.match.a) * MATCH_L } : null;
  // v42: the pick's handle and the shovel's shaft pass through rock now, so the lead is measured from the part that does
  // collide (the head, the blade). Measured from the grip, the grip could be walked down through the floor.
  const body = pick.tool === 'pick' ? wpt(pick.Lg, 0) : isScoop() ? wpt(pick.blade0 + pick.bl * 0.5, 0) : null;
  const g = it || body || wpt(0, 0), dx = t.x - g.x, dy = t.y - g.y, d = Math.hypot(dx, dy);
  if (d <= AIM_LEAD) return;
  // v67 (a quick flick punched nothing): the lead is measured from where the line to the aim first meets rock, not from
  // the grip. Measured from the grip, a flick that put the aim in the rock while the tool was still far off pulled the aim
  // back to just ahead of the tool, and the swing died in mid-air.
  let s0 = 0; const ux = dx / d, uy = dy / d; while (s0 < d && !solidPx(g.x + ux * s0, g.y + uy * s0)) s0 += 3;
  const lead = Math.min(d, Math.max(AIM_LEAD, s0 + AIM_LEAD));
  if (d <= lead) return;
  const fx = g.x + ux * lead, fy = g.y + uy * lead;
  padAim.x += fx - t.x; padAim.y += fy - t.y;
  fingerTo = padTarget(sp); if (!fingerFrom) fingerFrom = fingerTo;
}
let grabPtr = null, grabAt = null, turnPtr = null, turnA = 0, turnedOnce = false;
const TURN_GAIN = 2.5; // v45 (the chisel took too long to turn): a quarter twist of your fingers turns it more than half way round
const pointers = new Map();
let usedPick = false, usedGrab = false;
const screenPts = new Map();
function toWorld(e) {
  const r = cvs.getBoundingClientRect();
  const s = { x: ((e.clientX - r.left) - vox) / vs, y: ((e.clientY - r.top) - voy) / vs };
  screenPts.set(e.pointerId, s);
  return { x: s.x + camX, y: s.y };
}
// when the view slides, a finger that stays still on the glass is now over a different part of the world
function refreshPointers() {
  for (const [id, s] of screenPts) {
    if (!pointers.has(id)) continue;
    const p = { x: s.x + camX, y: s.y };
    pointers.set(id, p);
    if (id === pickPtr) fingerTo = padTarget(s); else if (id === grabPtr) grabAt = p; else if (id === bag.carry) bag.carryAt = p;
  }
}
function hideHintMaybe() { if (usedPick && usedGrab) hintEl.style.opacity = '0'; }
setTimeout(() => { hintEl.style.opacity = '0'; }, 12000);
cvs.addEventListener('pointerdown', e => {
  if (caseFx.dir) { e.preventDefault(); return; } // the case doors are opening or closing
  const p = toWorld(e);
  // tapping the shopkeeper (or what he's saying) sells what's in the pouch on the table
  if (camX < -SW * 0.5) { const k = shop.keeperBox, bb = shop.bubble, inK = p.x > k.x0 && p.x < k.x1 && p.y > k.y0 && p.y < k.y1, inB = bb && p.x > bb.x0 && p.x < bb.x1 && p.y > bb.y0 && p.y < bb.y1;
    const onBag = inPoly(bag.pts, p.x, p.y) || Math.hypot(p.x - bag.mouth.x, p.y - bag.mouth.y) < 18 + bag.gap; // the pouch in front of him is picked up, not sold
    if ((inB || (inK && !onBag)) && sell()) { e.preventDefault(); return; }
    const stb = shop.setBox; if (stb && !onBag && p.x > stb.x0 && p.x < stb.x1 && p.y > stb.y0 && p.y < stb.y1) { setgOpen(); e.preventDefault(); return; }
    const cb = shop.caseBox; if (cb && p.x > cb.x0 && p.x < cb.x1 && p.y > cb.y0 && p.y < cb.y1) { caseEnter(); e.preventDefault(); return; }
    const gb = shop.geoBox; if (gb && !onBag && p.x > gb.x0 && p.x < gb.x1 && p.y > gb.y0 && p.y < gb.y1) { geoOpen(); e.preventDefault(); return; } }
  pointers.set(e.pointerId, p);
  try { cvs.setPointerCapture(e.pointerId); } catch (err) { }
  if (bag.carry === null && Math.hypot(p.x - bag.mouth.x, p.y - bag.mouth.y) < 18 + bag.gap) {
    bag.carry = e.pointerId; bag.carryAt = p; bag.carryIdx = null; bag.moved = true; bag.cv = { x: 0, y: 0, t: e.timeStamp }; buzz(8);
    e.preventDefault();
    return;
  }
  // touching the body of the pouch picks it up by that spot, so you can hold it by the bottom and pour
  if (bag.carry === null) {
    let best = -1, bd = 1e9;
    let bestAny = 1e9; for (let i = 4; i < bag.N - 4; i++) { const q = bag.pts[i], d = Math.hypot(p.x - q.x, p.y - q.y); bestAny = Math.min(bestAny, d); }
    // you get hold of the bottom of the pouch (the part away from the opening), so it hangs upside down
    best = bag.N >> 1;
    if (best >= 0 && (bestAny < 16 || inPoly(bag.pts, p.x, p.y))) {
      bag.carry = e.pointerId; bag.carryAt = p; bag.carryIdx = best; bag.moved = true; bag.cv = { x: 0, y: 0, t: e.timeStamp }; buzz(8);
      e.preventDefault();
      return;
    }
  }
  // v43: with the chisel in hand, a second finger turns it: its angle around the first finger is added to the chisel's
  if (pickPtr !== null && turnPtr === null && (pick.tool === 'chisel' || pick.tool === 'drill') && !dyn.mode) {
    turnPtr = e.pointerId; const s0 = screenPts.get(pickPtr), s1 = screenPts.get(e.pointerId);
    turnA = s0 && s1 ? Math.atan2(s1.y - s0.y, s1.x - s0.x) : 0; e.preventDefault(); return;
  }
  // touching loose rocks picks them up by hand
  const onRock = rocks.some(r => !r.inside && !r.held && !r.sh && Math.hypot(r.x - p.x, r.y - p.y) < r.r + 7);
  if (grabPtr === null && (onRock || pickPtr !== null)) {
    grabPtr = e.pointerId; grabAt = p;
    if (sweepRocks(30)) { usedGrab = true; hideHintMaybe(); buzz(10); }
    e.preventDefault();
    return;
  }
  // anywhere else: take hold of the tool, trackpad style. The aim starts at the tool's grip, wherever your finger is.
  if (pickPtr === null) {
    const g = itemPos() || wpt(0, 0), s = screenPts.get(e.pointerId);
    padFrom = { x: s.x, y: s.y }; padAim = { x: clamp(g.x - camX, 4, W - 4), y: clamp(g.y, 4, H - 4) };
    pick.held = true; pickPtr = e.pointerId;
    fingerFrom = fingerTo = fingerCur = padTarget(s);
    if ((pick.tool === 'chisel' || pick.tool === 'drill') && !dyn.mode && ((pick.tool === 'drill' ? save.drillHint : save.turnHint) || 0) < 3 && !turnedOnce) { if (pick.tool === 'drill') save.drillHint = (save.drillHint || 0) + 1; else save.turnHint = (save.turnHint || 0) + 1; persist(); popups.push({ x: clamp(g.x, 90, camX + W - 90), y: Math.max(40, g.y - 40), text: `Twist a second finger to turn the ${pick.tool}`, t: 0, life: 2.6 }); }
    usedPick = true; hideHintMaybe();
    e.preventDefault();
  }
});
cvs.addEventListener('wheel', e => { if ((pick.tool !== 'chisel' && pick.tool !== 'drill') || dyn.mode) return; e.preventDefault(); pick.aim = wrapA(pick.aim + clamp(e.deltaY, -60, 60) * 0.014); turnedOnce = true; }, { passive: false }); // v43: mouse wheel turns the chisel
cvs.addEventListener('pointermove', e => {
  if (!pointers.has(e.pointerId)) return;
  const p = toWorld(e);
  pointers.set(e.pointerId, p);
  if (e.pointerId === pickPtr) fingerTo = padTarget(screenPts.get(e.pointerId));
  else if (e.pointerId === grabPtr) grabAt = p;
  else if (e.pointerId === turnPtr) {
    const s0 = screenPts.get(pickPtr), s1 = screenPts.get(e.pointerId);
    if (s0 && s1 && Math.hypot(s1.x - s0.x, s1.y - s0.y) > 24) { const a = Math.atan2(s1.y - s0.y, s1.x - s0.x); pick.aim = wrapA(pick.aim + wrapA(a - turnA) * TURN_GAIN); /* v45: a small twist turns it a lot */ turnA = a; turnedOnce = true; if (Math.random() < 0.15) sfx('tick', 0.3, 0.05); }
  }
  else if (e.pointerId === bag.carry) {
    const c = bag.cv, dt = Math.max(1, e.timeStamp - c.t) / 1000;
    if (bag.carryAt && dt < 0.2) { const vx = (p.x - bag.carryAt.x) / dt, vy = (p.y - bag.carryAt.y) / dt; c.x = c.x * 0.5 + vx * 0.5; c.y = c.y * 0.5 + vy * 0.5; }
    c.t = e.timeStamp; bag.carryAt = p;
  }
});
// the hand holds only what fits in a small circle; sweeping over more rocks tops it up
const HAND_R = 11; // a hand only holds a few rocks; the shovel carries more
function sweepRocks(reach) {
  if (!grabAt) return 0;
  let area = 0; for (const r of rocks) if (r.held) area += r.r * r.r * Math.PI;
  const cap = HAND_R * HAND_R * Math.PI * 0.8;
  const near = rocks.filter(r => !r.inside && !r.held && !(r.feed > 0) && Math.hypot(r.x - grabAt.x, r.y - grabAt.y) < reach + r.r)
    .sort((a, b) => Math.hypot(a.x - grabAt.x, a.y - grabAt.y) - Math.hypot(b.x - grabAt.x, b.y - grabAt.y));
  let got = 0;
  for (const r of near) {
    const a = r.r * r.r * Math.PI;
    if (area + a > cap) break;
    area += a; r.held = true; got++;
    let ox = (r.x - grabAt.x) * 0.5, oy = (r.y - grabAt.y) * 0.5; const ol = Math.hypot(ox, oy), lim = HAND_R - r.r;
    if (ol > lim) { ox *= lim / ol; oy *= lim / ol; }
    r.ox = ox; r.oy = oy;
  }
  if (got && grabPtr !== null) usedGrab = true;
  if (got) sfx('grab', 1, 0.08);
  return got;
}
function release(e) {
  pointers.delete(e.pointerId);
  if (e.pointerId === turnPtr) turnPtr = null;
  if (e.pointerId === pickPtr) { pickPtr = null; pick.held = false; }
  if (e.pointerId === bag.carry) {
    // let go while moving: the whole pouch (and what's in it) keeps the finger's speed, so it flies
    const c = bag.cv; let vx = c.x, vy = c.y;
    if (e.timeStamp - c.t > 90) { vx = 0; vy = 0; } // the finger had stopped
    const sp = Math.hypot(vx, vy), MX = 2600; if (sp > MX) { vx *= MX / sp; vy *= MX / sp; }
    if (sp > 120) {
      for (const q of bag.pts) { q.px = q.x - vx * DT * 0.85; q.py = q.y - vy * DT * 0.85; }
      for (const r of rocks) if (r.inside) { r.px = r.x - vx * DT * 0.85; r.py = r.y - vy * DT * 0.85; }
      bag.vmx = vx * DT * 0.85; bag.vmy = vy * DT * 0.85;
    }
    bag.carry = null; bag.carryAt = null; bag.carryIdx = null;
  }
  if (e.pointerId === grabPtr) {
    grabPtr = null;
    for (const r of rocks) if (r.held) { r.held = false; if (Math.hypot(r.x - bag.mouth.x, r.y - bag.mouth.y) < 60) r.feed = 3; }
  }
}
cvs.addEventListener('pointerup', release);
cvs.addEventListener('pointercancel', release);
cvs.addEventListener('contextmenu', e => e.preventDefault());
document.getElementById('reset').addEventListener('click', () => { if (W) setDepth(depth, false); sfx('click', 1, 0.05); });
{ // sound on/off, remembered
  const el = document.getElementById('snd');
  const show = () => { el.innerHTML = sfxOn ? '&#9834; On' : '&#9834; Off'; el.style.opacity = sfxOn ? '1' : '.6'; };
  show();
  window.toggleSound = () => { audioInit(); sfxOn = !sfxOn; save.sound = sfxOn; persist(); if (master) master.gain.value = sfxOn ? 0.8 : 0; show(); sfx('click', 1, 0); };
  el.addEventListener('click', () => window.toggleSound());
}
// full screen: only offered where the page may ask for it (it can when opened directly in a browser, not inside another app's frame)
{
  const fsEl = document.getElementById('fs'), de = document.documentElement;
  const req = de.requestFullscreen || de.webkitRequestFullscreen;
  if (req && (document.fullscreenEnabled || document.webkitFullscreenEnabled)) {
    fsEl.hidden = false;
    fsEl.addEventListener('click', async () => {
      try {
        if (document.fullscreenElement || document.webkitFullscreenElement) { (document.exitFullscreen || document.webkitExitFullscreen).call(document); return; }
        await req.call(de, { navigationUI: 'hide' });
        try { await screen.orientation.lock('landscape'); } catch (e) { }
      } catch (e) { }
    });
  }
}
// going full screen changes the screen's shape, so rebuild the mine to fill it exactly (no black bars)
for (const ev of ['fullscreenchange', 'webkitfullscreenchange']) document.addEventListener(ev, () => setTimeout(() => { W = 0; resize(); }, 300));
const navEl = document.getElementById('nav');
function updateHud() {
  document.getElementById('depthN').textContent = `${eraOfDepth(depth).name} · layer ${layerOf(depth)}`;
  document.getElementById('coinN').textContent = save.coins;
  if (typeof dynBtnShow === 'function') dynBtnShow();
  document.getElementById('emN').textContent = save.emeralds || 0; document.getElementById('ruN').textContent = save.rubies || 0;
  buildWheel();
  if (tree.open) treeInfo();
}
// ---------- the tool belt (v40, replaces the tool wheel): every tool you own sits in a leather loop on a strap ----------
// Tap one to take it in hand; it lifts out of its loop and glows.
const wheel = { open: false };
function wheelIcon(cv, icon, col) {
  const c = cv.getContext('2d'), w = cv.width; c.setTransform(1, 0, 0, 1, 0, 0); c.clearRect(0, 0, w, w); c.translate(w / 2, w / 2);
  if (icon === 'match') { c.strokeStyle = '#d9b37a'; c.lineWidth = w * 0.07; c.lineCap = 'round'; c.beginPath(); c.moveTo(-w * 0.2, w * 0.2); c.lineTo(w * 0.14, -w * 0.14); c.stroke(); c.fillStyle = '#d23a2a'; c.beginPath(); c.arc(w * 0.17, -w * 0.17, w * 0.08, 0, Math.PI * 2); c.fill(); return; }
  // v43: the same pixel sprites as in the hand
  const sk = typeof pickSkin === 'function' ? pickSkin() : null, hc = sk ? sk.head : lvOf('pick').col;
  const S = icon === 'pick' ? sprPick(hc, 0) : icon === 'chisel' ? sprChisel(24) : icon === 'shovel' ? sprShovel(100, 62, 88, false) : icon === 'fist' ? sprFist() : icon === 'stick' ? sprStick() : icon === 'drill' ? sprDrill(70, 0, false) : icon === 'vacuum' ? sprVacuum(84) : null;
  if (!S) { treeIcon(c, icon, w * 0.36, col); return; }
  const sc = Math.min(3.4, (w * 0.9) / S.w, (w * 0.9) / S.h), cv2 = sprCanvas(S);
  c.imageSmoothingEnabled = false; c.drawImage(cv2, -S.w * sc / 2, -S.h * sc / 2, S.w * sc, S.h * sc);
}
const WHEEL_ICON = { fist: 'fist', chisel: 'chisel', shovel: 'shovel', pick: 'pick', drill: 'drill', vacuum: 'vacuum' };
let beltBump = null;
function wheelPick(it) {
  sfx('click', 1, 0.05); buzz(12);
  if (it.k === 'match') { if (dyn.mode === 'match') endItem(); else { if (dyn.mode) endItem(); startItem('match'); } }
  else if (it.k === 'dyn') { const s = dyn.stick; if (dyn.mode) { endItem(); } else if (it.match) startItem('match'); else if ((save.dynamite || 0) > 0 && !(s && s.fuse >= 0)) startItem('stick'); }
  else { if (dyn.mode) endItem(); if (save.tool !== it.k) { save.tool = it.k; persist(); resetPick(); sfx('tick', 0.8, 0.02); } }
  beltBump = it.k; updateHud();
}
function wheelSet() { }
function buildWheel() {
  const belt = document.getElementById('belt'); if (!belt) return;
  const items = [];
  for (const k of ['fist', 'chisel', 'shovel', 'pick', 'drill', 'vacuum']) if (save.owned.includes(k)) items.push({ k, label: toolName(k), icon: WHEEL_ICON[k], on: save.tool === k && !dyn.mode });
  const n = save.dynamite || 0, st = dyn.stick, waiting = st && st.planted && st.fuse < 0;
  if (n > 0 || waiting) items.push({ k: 'dyn', label: waiting ? 'Match' : 'Dynamite', icon: waiting ? 'match' : 'stick', on: !!dyn.mode && !(dyn.mode === 'match' && !waiting), badge: waiting ? undefined : n, match: waiting });
  // v63: free matches whenever there's gas in the wall, to light it on purpose
  let gasHere = false; try { gasHere = pockets.some(P => P.amt > 0) || gasSum > GAS_IGN; } catch (e) { } // (pockets is set up further down the script)
  if (!waiting && (gasHere || dyn.mode === 'match')) items.push({ k: 'match', label: 'Match', icon: 'match', on: dyn.mode === 'match' });
  const sig = JSON.stringify(items);
  if (belt.dataset.sig === sig && !beltBump) return; // nothing changed: leave the buttons alone so a press isn't cut short
  belt.dataset.sig = sig; belt.innerHTML = '';
  for (const it of items) {
    const b = document.createElement('button'); b.type = 'button'; b.className = (it.on ? 'on' : '') + (it.on && beltBump === it.k ? ' bump' : '');
    b.setAttribute('aria-label', it.label); b.setAttribute('aria-pressed', it.on ? 'true' : 'false');
    b.innerHTML = `<span class="loop"></span><canvas width="88" height="88"></canvas><b>${it.label}</b>${it.badge !== undefined ? `<i>${it.badge}</i>` : ''}`;
    wheelIcon(b.querySelector('canvas'), it.icon, it.on ? '#ffd37a' : '#eadfce');
    b.addEventListener('pointerdown', e => { e.stopPropagation(); audioInit(); });
    b.addEventListener('click', e => { e.stopPropagation(); wheelPick(it); });
    belt.appendChild(b);
  }
  beltBump = null;
}
