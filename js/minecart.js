"use strict";
// Part of Pickaxe Pit. All js/ files share one global scope, loaded in the order index.html lists them. See CLAUDE.md.
// ---------- v65: the mine cart ----------
// Dexter: boulders are between layers, mine carts are between eras. Once every bone of an era is found, a mine cart
// comes and asks for your tools. Drop your tool into it and the map opens: pick where to go (the next era's first
// layer, or any layer you've reached) and the cart takes you there in a short ride through the tunnels. Throw your
// tool past the cart instead and you just keep digging.
// The cart stands on the mine floor; its two end walls are solid (unbreakable cells) so a tool can land inside it, or
// bounce off it and go over. Taking the lift from the shop map plays the same ride.
const cart = { on: false, x0: 0, base: 0, t: 0, cells: [], inT: 0, loaded: false, tip: false };
const CART_W = 8;
// v65 (Dexter: boulders are between layers, mine carts between eras): the cart comes once every bone of this era has
// been found, on any layer of it whose wall has nothing left to dig out. The era's last layer ends in bedrock, so
// the cart is the only way on to the next era.
function cartWanted() {
  if (!W || depthSlide || ride.on || camTarget !== 0 || (typeof tut !== 'undefined' && tut.on)) return false;
  if (fossils.some(f => !f.done)) return false; // bones still in this wall
  const E = eraOfDepth(depth); if (!nextEra(depth) || !eraDone(E)) return false;
  save.eraCart = save.eraCart || {};
  if (!save.eraCart[E.name]) { save.eraCart[E.name] = 1; persist(); cart.first = E.name; } // the first time: it says so
  return true;
}
// a stretch of level floor in the open part of the mine, wide enough for the cart, nearest the middle of the room
function cartSpot() {
  const surf = x => { for (let y = Math.floor(rows * 0.35); y < rows; y++) if (grid[y * cols + x]) return y; return rows; };
  let best = -1, bd = 1e9; const want = Math.floor(cols * 0.46), px = Math.floor(wpt(0, 0).x / CS); // not where the tool is lying now
  for (let x0 = Math.floor(cols * 0.24); x0 + CART_W < cols * 0.75; x0++) {
    const b = surf(x0); let ok = b < rows - 1;
    for (let x = x0; x < x0 + CART_W && ok; x++) { if (Math.abs(surf(x) - b) > 1) ok = false; for (let y = b - 5; y < b - 1 && ok; y++) if (y < 0 || grid[y * cols + x]) ok = false; }
    if (ok && (px < x0 - 3 || px > x0 + CART_W + 3) && Math.abs(x0 - want) < bd) { bd = Math.abs(x0 - want); best = x0; }
  }
  return best < 0 ? null : { x0: best, base: surf(best) };
}
function cartPlace() {
  const s = cartSpot(); if (!s) return false;
  cart.on = true; cart.x0 = s.x0; cart.base = s.base; cart.t = 0; cart.inT = 0; cart.loaded = false; cart.armed = false; cart.cells = [];
  // level the floor under it, then stand its two end walls up (they're solid, so tools and rocks land in it or bounce off)
  for (let x = s.x0; x < s.x0 + CART_W; x++) { const i = s.base * cols + x; if (!grid[i]) { grid[i] = 9; hp[i] = maxhp[i] = Infinity; cart.cells.push(i); markDirty(x, s.base); } }
  for (const x of [s.x0, s.x0 + CART_W - 1]) for (let y = s.base - 3; y < s.base; y++) { const i = y * cols + x; grid[i] = 9; hp[i] = maxhp[i] = Infinity; cart.cells.push(i); markDirty(x, y); }
  sfx('rumble', 0.6, 0.2); sfx('clang', 0.4, 0.1);
  const N = nextEra(depth);
  if (cart.first) { popups.push({ x: camX + W / 2, y: H * 0.26, text: `Every ${cart.first} bone found! A mine cart has come to take you on to the ${N.name}`, t: 0, big: true, life: 4.2 }); cart.first = null; cart.tip = true; sfx('unlock', 1, 0.1); }
  else if (!cart.tip) { cart.tip = true; popups.push({ x: camX + W / 2, y: H * 0.26, text: `Drop your tool in the cart to ride on to the ${N.name}`, t: 0, big: true, life: 3.6 }); }
  return true;
}
function cartRemove() {
  for (const i of cart.cells) if (grid[i] === 9) { grid[i] = 0; markDirty(i % cols, (i / cols) | 0); }
  cart.cells = []; cart.on = false; cart.loaded = false; cart.inT = 0;
}
// where the inside of the tub is (world px)
const cartIn = () => ({ x0: (cart.x0 + 1) * CS, x1: (cart.x0 + CART_W - 1) * CS, y0: (cart.base - 6) * CS, y1: cart.base * CS });
function cartTick(dt) {
  if (cart.on && (cart.base >= rows || !grid[cart.base * cols + cart.x0])) cartRemove(); // a new wall came in under it
  if (!cart.on) { if (cartWanted()) cartPlace(); return; }
  cart.t = Math.min(1, cart.t + dt / 1.2);
  if (cart.loaded || cart.t < 1) return;
  if (pickPtr !== null) cart.armed = true; // only a tool you've picked up and dropped in counts, not one lying there already
  if (!cart.armed) return;
  // a tool lying still in the tub counts as put in
  const R = cartIn(), m = wpt(pick.tool === 'pick' ? pick.Lg * 0.6 : 10, 0), still = Math.hypot(pick.vx, pick.vy) < 90;
  const inside = pickPtr === null && !pick.held && !dyn.mode && m.x > R.x0 && m.x < R.x1 && m.y > R.y0 && m.y < R.y1;
  cart.inT = inside && still ? cart.inT + dt : 0;
  if (cart.inT > 0.45) { cart.loaded = true; sfx('clang', 0.8, 0.05); buzz(40); mapOpen(true); }
}
// the map was closed without picking anywhere: the cart tips the tool back out
function cartUnload() {
  if (!cart.loaded) return; cart.loaded = false; cart.inT = -1.5; // a moment before it can count again
  pick.vy = -420; pick.vx = (Math.random() - 0.5) * 120; pick.w += 6; sfx('clang', 0.5, 0.1);
}
// the cart, side on: an iron-banded wooden tub on two wheels, on a short length of rail. The front is drawn after the
// tool, so a tool in the tub sinks behind its side.
function drawCartBack() {
  if (!cart.on) return;
  const roll = (1 - easeOut(cart.t)) * -260, X = cart.x0 * CS + roll, Y = cart.base * CS, w = CART_W * CS;
  ctx.fillStyle = '#4a3a2c'; ctx.fillRect(X - 30 - roll, Y - 2, w + 60 + roll, 2); // rail
  ctx.fillStyle = '#2a1c12'; for (let x = X - 28 - roll; x < X + w + 30; x += 10) ctx.fillRect(Math.round(x / 2) * 2, Y, 4, 2); // sleepers
  ctx.fillStyle = '#1a100a'; ctx.fillRect(X + 4, Y - 24, w - 8, 20); // the dark inside
}
function drawCartFront() {
  if (!cart.on) return;
  const roll = (1 - easeOut(cart.t)) * -260, X = Math.round((cart.x0 * CS + roll) / 2) * 2, Y = cart.base * CS, w = CART_W * CS, R = (x, y, ww, hh, c) => { ctx.fillStyle = c; ctx.fillRect(x, y, ww, hh); };
  // the side: planks, slightly wider at the top
  R(X - 2, Y - 26, w + 4, 4, '#2a170a'); R(X, Y - 22, w, 16, '#6b4524'); R(X + 2, Y - 8, w - 4, 4, '#2a170a');
  R(X, Y - 22, w, 2, '#8c5e34'); R(X, Y - 15, w, 2, '#5a3a1c');
  R(X - 2, Y - 26, w + 4, 2, '#9aa0a6'); R(X + 6, Y - 24, 4, 18, '#7a8088'); R(X + w - 10, Y - 24, 4, 18, '#7a8088'); // iron bands
  for (const bx of [X + 7, X + w - 9]) for (const by of [Y - 20, Y - 12]) R(bx, by, 2, 2, '#c8ccd0'); // rivets
  // wheels, turning as it rolls
  const ang = roll * 0.08;
  for (const cx of [X + 12, X + w - 12]) { R(cx - 5, Y - 9, 10, 10, '#1e1e22'); R(cx - 3, Y - 7, 6, 6, '#50545a');
    const a = ang + cx; R(Math.round(cx + Math.cos(a) * 2) - 1, Math.round(Y - 4 + Math.sin(a) * 2) - 1, 2, 2, '#9aa0a6'); }
  // the sign on a post: what it wants
  if (cart.t >= 1 && !cart.loaded && !ride.on) {
    const bob = Math.round(Math.sin(tNow * 3) * 1) * 2, sx = X + w / 2, sy = Y - 46 + bob;
    ctx.font = '700 10px "Pixelify Sans", system-ui, sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    const t = 'TOOLS IN: NEXT ERA', tw = Math.ceil(ctx.measureText(t).width) + 12;
    R(Math.round(sx - tw / 2) - 2, sy - 9, tw + 4, 18, '#170d07'); R(Math.round(sx - tw / 2), sy - 7, tw, 14, '#e4d2aa');
    ctx.fillStyle = '#3a2812'; ctx.fillText(t, sx, sy + 1); ctx.textAlign = 'left'; ctx.textBaseline = 'alphabetic';
    R(Math.round(sx) - 1, sy + 9, 2, 6, '#170d07'); R(Math.round(sx) - 3, sy + 13, 6, 2, '#170d07'); // a little arrow down
  }
}
const easeOut = t => 1 - (1 - t) * (1 - t) * (1 - t);

// ---------- the ride ----------
// A short scene on its own canvas over everything: the cart rattles along the rails through the tunnel, timber frames
// and hanging lamps sweep past, sparks fly off the wheels, the rock changes colour as the eras go by, and the depth
// counts up (or down) to where you're going. Half way, with the screen covered, the new depth is set up underneath.
const ride = { on: false, t: 0, dur: 2.6, from: 1, to: 1, redo: false, swapped: false, last: 0, cv: null, sparks: [] };
function rideTo(d, redo) {
  if (ride.on) return;
  Object.assign(ride, { on: true, t: 0, from: depth, to: d, redo: !!redo, swapped: false, last: performance.now(), sparks: [] });
  ride.cv = ride.cv || document.getElementById('rideCv'); ride.cv.hidden = false;
  sfx('rumble', 1, 0.2); sfx('clang', 0.6, 0.1); buzz(50);
  requestAnimationFrame(rideFrame);
}
function rideFrame(now) {
  if (!ride.on) return;
  const dt = Math.min(0.05, (now - ride.last) / 1000); ride.last = now; ride.t += dt;
  const k = ride.t / ride.dur;
  if (!ride.swapped && k >= 0.45) { // the screen is covered: the new depth goes in underneath
    ride.swapped = true; cartRemove(); camTarget = 0; camX = 0; setDepth(ride.to, false); cart.tip = false;
    if (pickPtr !== null) { pickPtr = null; pick.held = false; } resetPick();
  }
  if (Math.random() < dt * 9) sfx('clang', 0.15 + Math.random() * 0.2, 0.05);
  rideDraw(k, dt);
  if (k >= 1) { ride.on = false; ride.cv.hidden = true; depthBanner = 2.2; sfx('depth', 1, 0.5); buzz(60);
    popups.push({ x: camX + W / 2, y: H * 0.3, text: ride.redo ? `${placeName(ride.to)}: its bones are back` : placeName(ride.to), t: 0, big: true, life: 2.2 }); return; }
  requestAnimationFrame(rideFrame);
}
function rideDraw(k, dt) {
  const cv = ride.cv, w = Math.max(1, Math.floor(innerWidth / 2)), h = Math.max(1, Math.floor(innerHeight / 2));
  if (cv.width !== w || cv.height !== h) { cv.width = w; cv.height = h; }
  const c = cv.getContext('2d'), R = (x, y, ww, hh, col) => { c.fillStyle = col; c.fillRect(Math.round(x), Math.round(y), Math.round(ww), Math.round(hh)); };
  // speed: away fast, slowing at the end; the distance travelled scrolls everything
  const s = (k < 0.15 ? k * k / 0.15 : k - 0.075) * 2600, dCur = Math.round(ride.from + (ride.to - ride.from) * clamp((k - 0.1) / 0.8, 0, 1));
  const E = eraOfDepth(Math.max(1, dCur)), e = ERAS.indexOf(E), base = [[96, 84, 72], [104, 88, 70], [110, 92, 66], [98, 90, 78], [88, 82, 74], [112, 86, 64], [102, 76, 60], [80, 84, 90], [76, 86, 96]][e % 9];
  const ceil = h * 0.22, floor = h * 0.76;
  R(0, 0, w, h, '#0c0806');
  // the rock: blocky texture that scrolls past, darker above and below the tunnel
  for (let y = 0; y < h; y += 4) for (let x = 0; x < w; x += 4) {
    const wx = Math.floor((x + s * (y > ceil && y < floor ? 0.5 : 1)) / 4), n = hash(wx, y >> 2), inT = y > ceil + Math.sin(wx * 0.3) * 3 && y < floor;
    const f = inT ? 0.42 + n * 0.12 : 0.7 + n * 0.25, col = base.map(v => v * f | 0);
    R(x, y, 4, 4, `rgb(${col[0]},${col[1]},${col[2]})`);
  }
  // timber frames with a lamp each, at the front
  for (let k2 = -1; k2 < w / 140 + 2; k2++) {
    const x = Math.round(k2 * 140 - (s % 140));
    R(x, ceil - 6, 6, floor - ceil + 6, '#5a3a1c'); R(x - 10, ceil - 8, 26, 6, '#6b4524'); R(x + 1, ceil - 6, 2, floor - ceil, '#7a5230');
    const lx = x + 3, ly = ceil + 10, g = c.createRadialGradient(lx, ly, 1, lx, ly, 34); g.addColorStop(0, 'rgba(255,200,110,.55)'); g.addColorStop(1, 'rgba(255,170,60,0)');
    c.fillStyle = g; c.fillRect(lx - 34, ly - 34, 68, 68); R(lx - 2, ly - 2, 4, 5, '#ffe2a0');
  }
  // the rails and sleepers
  for (let x = -((s * 1) % 12); x < w; x += 12) R(x, floor + 4, 8, 3, '#2a1c12');
  R(0, floor + 2, w, 2, '#8a8e94'); R(0, floor + 4, w, 1, '#4a4e54');
  // the cart, rattling
  const cx = Math.round(w * 0.42), bob = Math.random() < 0.3 ? 1 : 0, Y = floor + 2 - bob, cw = 46;
  R(cx - 4, Y - 30, 4, 18, '#7a5230'); R(cx - 6, Y - 32, 8, 4, '#a0a4aa'); // the tool sticking out of the tub
  R(cx - cw / 2 - 1, Y - 22, cw + 2, 3, '#2a170a'); R(cx - cw / 2, Y - 19, cw, 12, '#6b4524'); R(cx - cw / 2, Y - 19, cw, 2, '#8c5e34');
  R(cx - cw / 2 + 4, Y - 21, 3, 14, '#7a8088'); R(cx + cw / 2 - 7, Y - 21, 3, 14, '#7a8088');
  for (const wx of [cx - 13, cx + 13]) { R(wx - 4, Y - 8, 8, 8, '#1e1e22'); const a = s * 0.2; R(wx + Math.round(Math.cos(a) * 2) - 1, Y - 4 + Math.round(Math.sin(a) * 2) - 1, 2, 2, '#9aa0a6'); }
  // sparks off the wheels
  if (Math.random() < 0.7) ride.sparks.push({ x: cx - 13 + (Math.random() < 0.5 ? 0 : 26), y: Y, vx: -60 - Math.random() * 120, vy: -40 - Math.random() * 60, t: 0 });
  for (let i = ride.sparks.length - 1; i >= 0; i--) { const p = ride.sparks[i]; p.t += dt; p.vy += 300 * dt; p.x += p.vx * dt; p.y += p.vy * dt; if (p.t > 0.35) { ride.sparks.splice(i, 1); continue; } R(p.x, p.y, 1, 1, p.t < 0.15 ? '#fff2c0' : '#ffb040'); }
  // where you are and where you're going
  c.font = '700 12px "Pixelify Sans", system-ui, sans-serif'; c.textAlign = 'center'; c.textBaseline = 'top';
  c.fillStyle = '#170d07'; c.fillText(E.name, w / 2 + 1, 9); c.fillStyle = '#ffe2a0'; c.fillText(E.name, w / 2, 8);
  c.font = '8px "Pixelify Sans", system-ui, sans-serif'; c.fillStyle = '#e4d2aa'; c.fillText(`layer ${layerOf(Math.max(1, dCur))}`, w / 2, 24); c.textAlign = 'left'; c.textBaseline = 'alphabetic';
  // fade in and out, and a dip to black at the swap
  const fade = k < 0.08 ? 1 - k / 0.08 : k > 0.88 ? (k - 0.88) / 0.12 : 0;
  if (fade > 0) { c.fillStyle = `rgba(0,0,0,${fade.toFixed(2)})`; c.fillRect(0, 0, w, h); }
}
