"use strict";
// Part of Pickaxe Pit. All js/ files share one global scope, loaded in the order index.html lists them. See CLAUDE.md.
// ---------- dev tools: money, a full wipe, and stepping between depths ----------
{
  const dev = document.getElementById('dev'), tg = document.getElementById('sDev');
  // v63: the dev tools live in the settings card now (the sign in the shop), folded away by default
  const setOpen = o => { dev.hidden = !o; tg.textContent = o ? 'Hide' : 'Show'; tg.classList.toggle('on', o); try { localStorage.setItem('pickaxe-pit-dev', o ? '1' : '0'); } catch (e) { } };
  setOpen((() => { try { return localStorage.getItem('pickaxe-pit-dev') === '1'; } catch (e) { return false; } })());
  tg.addEventListener('click', () => { setOpen(dev.hidden); sfx('click', 1, 0.05); if (!dev.hidden) dev.scrollIntoView({ block: 'nearest' }); });
  // three taps buy the whole pick ladder up to obsidian (5,690 coins, 12 emeralds, 12 rubies)
  document.getElementById('devMoney').addEventListener('click', () => { save.coins += 2000; save.emeralds = (save.emeralds || 0) + 4; save.rubies = (save.rubies || 0) + 4; persist(); coinPop = 1; updateHud(); sfx('sell', 20, 0.1); if (tree.open) treeInfo(); });
  const go = dir => { if (!W || depthSlide) return; const d = Math.max(1, depth + dir); if (d === depth) { sfx('clang', 0.2, 0.1); return; } if (camTarget < 0) setDepth(d, false); else setDepth(d, dir); };
  document.getElementById('devDown').addEventListener('click', () => go(-1));
  document.getElementById('devUp').addEventListener('click', () => go(1));
  document.getElementById('devFog').addEventListener('click', e => { fogOn = !fogOn; fogRefresh(); e.target.textContent = `Fog of war: ${fogOn ? 'on' : 'off'}`; });
  document.getElementById('devFps').addEventListener('click', e => { gfx.show = !gfx.show; document.getElementById('fps').hidden = !gfx.show; e.target.textContent = gfx.show ? 'Hide FPS' : 'Show FPS'; });
  document.getElementById('devGoal').addEventListener('click', () => { setgClose(); setTimeout(() => goalShow(null, true), 150); });
  document.getElementById('devAway').addEventListener('click', () => { if (!museumRate().perH) { const P = PIECES[0]; bankPiece(P, 0.9, '1'.repeat(P.n), depth); } wbCheck(5 * 3600000); });
  // v64: unlock everything: every tool, every upgrade level and rank, masterwork quality, every skin and geode find,
  // a full dynamite belt, plenty of coins and gems, and every depth on the map reachable by the lift. Bones are left
  // alone (the museum is the story, and it would hide what still needs testing).
  document.getElementById('devAll').addEventListener('click', () => {
    for (const k in TOOLS) if (!save.owned.includes(k)) save.owned.push(k);
    for (const k in LADDERS) save.lv[k] = LADDERS[k].length;
    if (!tree.nodes || !tree.nodes.length) treeBuild();
    save.rk = save.rk || {}; for (const n of tree.nodes || []) if (n.k && RANK[n.k]) save.rk[n.id] = rankMax(n) - 1;
    save.q = Object.assign(save.q || {}, { pick: 2, chisel: 2 });
    const G = save.geo; for (const slot in SKINS) for (const sk of SKINS[slot]) if (sk.t >= 0 && !G.skins.includes(skinKey(slot, sk.id))) G.skins.push(skinKey(slot, sk.id));
    for (const it of GEO_ITEMS) G.items[it.id] = Math.max(1, G.items[it.id] || 0);
    save.coins += 50000; save.emeralds = (save.emeralds || 0) + 50; save.rubies = (save.rubies || 0) + 50; save.dynamite = dynMax();
    save.deep = Math.max(save.deep || 1, SITE_N);
    rankMemo.clear(); persist(); resetPick(); fogRefresh(); updateHud(); coinPop = 1; sfx('unlock', 1, 0.05); buzz(60);
    popups.push({ x: camX + W / 2, y: H * 0.3, text: 'Everything unlocked', t: 0, big: true, life: 2 });
  });
  const rb = document.getElementById('devReset'); let armT = 0;
  rb.addEventListener('click', () => {
    if (rb.classList.contains('armed')) { wipeAll(); return; }
    rb.classList.add('armed'); rb.textContent = 'Tap again to wipe all'; clearTimeout(armT);
    armT = setTimeout(() => { rb.classList.remove('armed'); rb.textContent = 'Reset everything'; }, 3000);
  });
}

// ---------- simulation ----------
const K_SPRING = 3200, C_SPRING = 150, F_MAX = 5 * G * 3.2;
function stepStuck() {
  const s = pick.stuck;
  if (pick.held && fingerCur) {
    const gl = { a: -s.loc.a, b: -s.loc.b };
    const alpha = Math.atan2(gl.b, gl.a);
    const want = wrapA(Math.atan2(fingerCur.y - s.ay, fingerCur.x - s.ax) - alpha);
    const dth = clamp(wrapA(want - s.theta0), -0.18, 0.18);
    s.theta += (s.theta0 + dth - s.theta) * 0.15;
    poseStuck(s.theta);
    const g = wpt(0, 0), pull = Math.hypot(fingerCur.x - g.x, fingerCur.y - g.y);
    s.tension = clamp(pull / 46, 0, 1);
    if (pull > 46) { unstick(fingerCur.x, fingerCur.y); return; }
    // trackpad: while it's stuck, don't let the aim run off far from the grip, or it slingshots when it comes free
    if (padAim && pickPtr !== null) { const sp = screenPts.get(pickPtr); if (sp) { const t = padTarget(sp), dx = t.x - g.x, dy = t.y - g.y, d = Math.hypot(dx, dy); if (d > 50) { padAim.x -= dx * (1 - 50 / d); padAim.y -= dy * (1 - 50 / d); } } }
  } else {
    s.theta += (s.theta0 - s.theta) * 0.1; s.tension *= 0.9;
    poseStuck(s.theta);
  }
  if (!solidPx(s.ax, s.ay)) { pick.stuck = null; pick.spikePrev = []; }
}

function stepPick() {
  if (pick.noStick > 0) pick.noStick -= DT;
  if (pick.cool > 0) pick.cool -= DT;
  if (pick.stuck) { stepStuck(); pick.charge = Math.max(0, pick.charge - DT * 0.6); return; }

  if (pick.held && fingerCur) {
    const g = wpt(0, 0), v = pvel(g.rx, g.ry);
    const as = pick.assist, K = K_SPRING * (1 + 1.6 * as), C = C_SPRING * (1 + 0.5 * as), FM = F_MAX * (1 + 1.2 * as);
    let fx = K * (fingerCur.x - g.x) - C * v.x, fy = K * (fingerCur.y - g.y) - C * v.y;
    const f = Math.hypot(fx, fy); if (f > FM) { fx *= FM / f; fy *= FM / f; }
    impulse(g.rx, g.ry, fx * DT, fy * DT);
  }
  // v44: a let-go chisel floats where you left it, bobbing a little, instead of dropping
  if (pick.tool === 'chisel' && !pick.held && !dyn.mode) { const k = Math.exp(-4 * DT); pick.vx *= k; pick.vy = pick.vy * k + Math.sin(tNow * 2.2) * 6 * DT; pick.w *= Math.exp(-3 * DT); }
  else pick.vy += G * DT * (1 - 0.4 * pick.assist);
  pick.vx *= 0.9995; pick.vy *= 0.9995; pick.w *= pick.held ? 0.9985 : 0.999;
  pick.cx += pick.vx * DT; pick.cy += pick.vy * DT; pick.th += pick.w * DT;

  // v43: the chisel no longer turns itself. It holds the angle you set: twist a second finger around the first one
  // (or use the mouse wheel) to turn it.
  if (pick.tool === 'chisel' && pick.held) {
    const e = wrapA(pick.aim - pick.th); pick.w += (e * 2600 - pick.w * 95) * DT; // v45: snappier. A firm wrist: pulling back doesn't swing it round
  }
  // v45: the drill holds its angle like the chisel: twist a second finger round the first (or use the mouse wheel) to
  // turn it. (Steering it by pushing was tried: turning the drill moves its grip, which fed back into the steering.)
  if (pick.tool === 'drill' && pick.held) {
    const e = wrapA(pick.aim - pick.th); pick.w += (e * 2000 - pick.w * 85) * DT;
  }
  if (pick.tool === 'vacuum' && pick.held) pick.w *= Math.exp(-2.5 * DT); // it hangs from your hand, nozzle down, and settles
  // v40: the fist turns its knuckles toward the nearest wall too, a looser wrist than the chisel's
  if (pick.tool === 'fist' && pick.held) {
    const g = wpt(0, 0), gv = pvel(g.rx, g.ry), fs = Math.hypot(gv.x, gv.y);
    pick.restT = fs < 160 ? (pick.restT || 0) + DT : 0;
    if (pick.restT > 0.15 && --pick.aimT <= 0) { pick.aimT = 8; const a = wallAngle(); if (a !== null) pick.aim = a; }
    const e = wrapA(pick.aim - pick.th); pick.w += (e * 700 - pick.w * 40) * DT;
  }
  // the shovel: your wrist keeps the blade roughly level, so it scoops along the ground; a quick flick tips it
  if (isScoop() && pick.held) {
    const right = Math.cos(pick.th) >= 0; let target = right ? 0 : Math.PI;
    // with room on the blade and loose rocks on the ground ahead, the blade dips toward them to scoop
    let load = 0; for (const r of rocks) if (r.sh) load++;
    if (load < 18) {
      const g = wpt(0, 0), dir = right ? 1 : -1; let best = null, bd = 1e9;
      for (const r of rocks) {
        if (r.inside || r.held || r.sh || r.feed > 0) continue;
        const dx = (r.x - g.x) * dir, dy = r.y - g.y;
        if (dx < pick.blade0 * 0.6 || dx > pick.blade1 + 40 || dy < -6 || dy > pick.blade1) continue;
        const d = Math.hypot(dx, dy); if (d < bd) { bd = d; best = Math.atan2(dy, dx); }
      }
      if (best !== null) { const dip = clamp(best, 0, 0.5); target = right ? dip : Math.PI - dip; }
    }
    pick.w += (clamp(wrapA(target - pick.th), -1.2, 1.2) * 1600 - pick.w * 50) * DT; // firm enough that dragging along the ground doesn't flip it
  }
  // charging: rock the pick back and forth (each strong swing that turns around adds charge), or spin it in loops.
  // Once it's full it stays charged (and glows) until it hits rock.
  const aw = Math.abs(pick.w);
  if (pick.tool !== 'pick') { pick.charge = 0; pick.assist = 0; }
  else if (pick.locked) { pick.charge = 1; if (pick.held) { pick.swingPeak = Math.max(pick.swingPeak, aw); if (pick.lastW && Math.sign(pick.w) !== Math.sign(pick.lastW) && aw > 0.6) { if (pick.swingPeak > 3) pick.rockT = 1; pick.swingPeak = 0; } if (aw > 0.6) pick.lastW = pick.w; } }
  else if (pick.held) {
    pick.swingPeak = Math.max(pick.swingPeak, aw);
    if (aw > 0.6) {
      if (pick.lastW && Math.sign(pick.w) !== Math.sign(pick.lastW)) {
        if (pick.swingPeak > 3) { pick.charge = Math.min(1, pick.charge + clamp((pick.swingPeak - 3) / 9, 0.06, 0.24)); pick.rockT = 1; }
        pick.swingPeak = 0;
      }
      pick.lastW = pick.w;
    }
    pick.charge = Math.max(0, pick.charge - DT * 0.07);
    // spinning: one full turn the same way, at a decent speed, charges it completely
    if (aw > 4 && (!pick.spinAcc || Math.sign(pick.w) === Math.sign(pick.spinAcc))) pick.spinAcc = (pick.spinAcc || 0) + pick.w * DT;
    else if (aw < 2.5 || (pick.spinAcc && Math.sign(pick.w) !== Math.sign(pick.spinAcc))) pick.spinAcc = 0;
    const turn = Math.abs(pick.spinAcc || 0) / (Math.PI * 2 * lvOf('pick').spin);
    pick.charge = Math.max(pick.charge, Math.min(0.85, turn * 0.85));
    if (turn >= 1) { pick.charge = 1; pick.spinAcc = 0; }
    if (pick.charge >= 0.9) { if (!pick.locked) sfx('charged', 1, 0.4); pick.locked = true; pick.charge = 1; buzz(30); spawnSparks(wpt(pick.Lg, 0).x, wpt(pick.Lg, 0).y, 0, -200, 16, true); }
  } else { pick.charge = Math.max(0, pick.charge - DT * 0.8); pick.lastW = 0; pick.swingPeak = 0; pick.spinAcc = 0; }
  if (pick.rockT > 0) pick.rockT -= DT;
  pick.assist += ((pick.held && pick.rockT > 0 ? 1 : 0) - pick.assist) * 0.02;

  // v42: never stuck. If the tool has been touching rock while your finger is well away from the grip (in open air) for
  // a moment, it goes ghostly for a fraction of a second and slides straight out toward the finger. The shovel does
  // this almost at once, so it just glides over everything.
  if (pick.held && fingerCur && !(pick.ghost > 0) && pick.tool !== 'drill') { // (v45: not the drill: it's meant to push into rock, and only its point collides)
    const g = wpt(0, 0), far = Math.hypot(fingerCur.x - g.x, fingerCur.y - g.y), sc = isScoop() || pick.tool === 'vacuum', ch = pick.tool === 'chisel' || pick.tool === 'drill';
    if (pick.touchAny && far > (sc || ch ? 30 : 40) && !solidPx(fingerCur.x, fingerCur.y)) pick.trapT = (pick.trapT || 0) + DT; else pick.trapT = 0;
    if (pick.trapT > (sc ? 0.12 : ch ? 0.15 : 0.28)) { pick.ghost = sc ? 0.2 : 0.25; pick.trapT = 0; pick.spikePrev = []; }
  }
  // while ghostly, rock between the tool and the finger doesn't block it; rock it rests on (facing the finger) still does
  let gdir = null; if (pick.ghost > 0) { pick.ghost -= DT; const g = wpt(0, 0); if (fingerCur) { const dx = fingerCur.x - g.x, dy = fingerCur.y - g.y, d = Math.hypot(dx, dy) || 1; gdir = { x: dx / d, y: dy / d }; } }
  const blocks = (nx, ny) => !gdir || nx * gdir.x + ny * gdir.y > -0.2;
  pick.touchAny = false;
  // --- the spike: the only part that breaks stone. Check its point first, then the rest of its edge.
  let touching = false;
  if (pick.tool === 'chisel') chiselTip(blocks);
  else if (pick.tool === 'drill') drillTip(blocks);
  for (let j = 0; j < pick.spike.length && !pick.stuck && pick.tool === 'pick'; j++) {
    const loc = pick.spike[j];
    let tip = wpt(loc.a, loc.b);
    const tp = pick.spikePrev[j];
    if (!tp) continue;
    const hit = march(tp.x, tp.y, tip.x, tip.y);
    if (!hit) continue;
    if (gdir) { const o = pushOut(hit.sx, hit.sy); if (!blocks(o.nx, o.ny)) continue; }
    touching = true;
    const v = pvel(tip.rx, tip.ry), s = Math.hypot(v.x, v.y), dir = spikeDir();
    const align = s > 1 ? (v.x * dir.x + v.y * dir.y) / s : 0;
    const mat = matAt(hit.sx, hit.sy);
    let done = false;
    if (s > IMPACT && align > 0.45 && pick.cool <= 0 && !UNBREAKABLE(mat)) {
      const ch = pick.charge;
      const cracked = fractureAt(hit.sx, hit.sy); // look for a crack here before this strike knocks the cells out
      const cleared = impact(hit.sx, hit.sy, v.x, v.y, s, ch);
      if (cracked && fractures.includes(cracked)) addStack(cracked, hit.sx, hit.sy, ch >= 0.9 ? 2 : 1); else fractureCrit(hit.sx, hit.sy, mat, ch >= 0.9);
      pick.charge = 0; pick.locked = false;
      pick.cool = 0.06;
      if (cleared && !solidPx(tip.x, tip.y)) { pick.vx *= 0.55; pick.vy *= 0.55; pick.w *= 0.55; done = true; }
    } else if (s > IMPACT && UNBREAKABLE(mat) && pick.cool <= 0) {
      // the ceiling and the edges of the world are just bounds: bumping them doesn't spend the charge
      const edge = hit.sy < 0 || hit.sx < 0 || hit.sx >= cols * CS || hit.sy >= rows * CS;
      if (!edge) { clang(hit.sx, hit.sy, v.x, v.y, s); pick.charge = 0; pick.locked = false; }
      pick.cool = 0.06;
    } // (v39: the pick no longer sets itself in the rock; it just bounces off)
    if (!done) {
      // v42 (the stuck pick, part 2): the old pin moved the tip back to the last free point of its path every frame. When
      // that point was itself inside rock (the head rolled in), it pinned the pick in place: stuck. Now the pin only
      // stops a tip arriving from open air (so it can't tunnel through), and a tip that's already in is pushed out.
      if (!solidPx(tp.x, tp.y)) {
        const o = pushOut(hit.sx, hit.sy);
        pick.cx += hit.fx - tip.x; pick.cy += hit.fy - tip.y;
        tip = wpt(loc.a, loc.b);
        contact(tip, o.nx, o.ny, 0, UNBREAKABLE(mat) ? 0.12 : 0.02, 0.3);
      } else if (solidPx(tip.x, tip.y)) { const o = pushOut(tip.x, tip.y); contact(tip, o.nx, o.ny, o.depth, 0.02, 0.3); }
    }
  }
  if (touching) { pick.contactT += DT; pick.touchAny = true; } else pick.contactT = 0;
  if (pick.stuck) return;

  let fistTouch = false;
  // v44: a let-go tool's handle collides again, once it's clear of the rock (so it never pops out of a wall it was in)
  if (pick.held) pick.handleOn = false;
  else if (!pick.handleOn) pick.handleOn = pick.samples.every(s => !s.handle || !solidPx(wpt(s.a, s.b).x, wpt(s.a, s.b).y));
  for (let pass = 0; pass < 2; pass++) {
    for (const s of pick.samples) {
      if (s.handle && !pick.handleOn) continue;
      const p = wpt(s.a, s.b);
      if (!solidPx(p.x, p.y)) continue;
      const o = pushOut(p.x, p.y); if (!blocks(o.nx, o.ny)) continue;
      const v = pvel(p.rx, p.ry), sp = Math.hypot(v.x, v.y);
      contact(p, o.nx, o.ny, o.depth, 0, isScoop() ? 0 : pick.tool === 'pick' ? 0.35 : 0.6); pick.touchAny = true; // v42: the shovel slides, frictionless
      if (pick.tool === 'fist') fistTouch = true;
      // v40: a punch needs the fist to come in from the air, fast, square on; a fist resting or rolling on rock stays quiet
      const vin = -(v.x * o.nx + v.y * o.ny);
      if (s.knuckle && vin > 240 && pick.fistFree > 0.05 && pick.cool <= 0) { pick.cool = 0.12; punch(p.x, p.y, v.x, v.y, vin); }
      if (s.flat && sp > IMPACT && pick.cool <= 0 && matAt(p.x, p.y) === 2) { pick.cool = 0.1; hammer(p.x, p.y, v.x, v.y, sp); continue; }
      if (s.flat && sp > IMPACT && pick.cool <= 0) { pick.cool = 0.08; sfx('flat', 1, 0.06); crackHit(p.x, p.y, 1); spawnDust(p.x, p.y, -v.x, -v.y, 3, 'rgb(150,140,130)'); shake = Math.min(7, shake + 1); buzz(10); }
    }
  }
  pick.fistFree = fistTouch ? 0 : (pick.fistFree || 0) + DT;
  // v42: with only the head (or blade) colliding, never let that part end up buried: if it's deep in rock with no way
  // out close by, put it back where it last was in open air
  if (pick.tool === 'pick' || isScoop()) {
    const bp = pick.tool === 'pick' ? wpt(pick.Lg, 0) : wpt(pick.blade0 + pick.bl * 0.5, 0);
    if (!solidPx(bp.x, bp.y) && bp.y > 2) pick.lastFree = { x: bp.x, y: bp.y };
    else if (pick.lastFree && (bp.y <= 2 || pushOut(bp.x, bp.y).depth >= 16)) { pick.cx += pick.lastFree.x - bp.x; pick.cy += pick.lastFree.y - bp.y; pick.vx *= 0.2; pick.vy *= 0.2; pick.w *= 0.2; }
  }
  pick.spikePrev = pick.spike.map(l => { const t = wpt(l.a, l.b); return { x: t.x, y: t.y }; });
}
// fists: only plain stone gives, a little at a time
function punch(x, y, vx, vy, s) {
  const m = matAt(x, y);
  spawnDust(x, y, -vx * 0.3, -vy * 0.3, 3, 'rgb(150,138,126)');
  shake = Math.min(5, shake + 0.5); buzz(8); sfx('punch', clamp((s - 240) / 900, 0, 1), 0.05);
  crackHit(x, y, 1);
  if (m !== 1) return;
  punching = true; damageCell(Math.floor(x / CS), Math.floor(y / CS), (0.5 + Math.min(0.45, (s - 240) / 1000)) * wetSoft(), vx, vy); // v67: fists were far too slow to start with punching = false;
}
// which way the nearest wall is from the chisel's grip (rays pointing down at the floor count for less)
function wallAngle() {
  const g = wpt(0, 0); let best = null, bs = 1e9;
  for (let k = 0; k < 24; k++) {
    const a = k / 24 * Math.PI * 2, ux = Math.cos(a), uy = Math.sin(a);
    if (Math.abs(uy) > 0.62) continue; // side walls only: never the ceiling or the floor
    for (let d = 8; d < 300; d += 5) {
      const x = g.x + ux * d, y = g.y + uy * d;
      if (y < CS * 2) break; // the top of the cave is out of bounds too
      if (solidPx(x, y)) { const sc = d * (1 + 0.8 * Math.abs(uy)); if (sc < bs) { bs = sc; best = a; } break; }
    }
  }
  return best;
}
// the chisel's point: ram it in, and the harder you ram, the more breaks off. Stone and gold give; dark rock doesn't.
function chiselTip(blocks) {
  const loc = pick.tipLoc, tp = pick.spikePrev[0];
  let tip = wpt(loc.a, loc.b);
  if (!tp) return;
  const hit = march(tp.x, tp.y, tip.x, tip.y); if (!hit) return;
  if (blocks) { const o0 = pushOut(hit.sx, hit.sy); if (!blocks(o0.nx, o0.ny)) return; }
  const v = pvel(tip.rx, tip.ry), ux = Math.cos(pick.th), uy = Math.sin(pick.th), along = v.x * ux + v.y * uy, mat = matAt(hit.sx, hit.sy);
  if (along > 130 && pick.cool <= 0) {
    pick.cool = 0.07;
    if (UNBREAKABLE(mat) && !(mat === 2 && save.lv.chisel >= 2)) clang(hit.sx, hit.sy, v.x, v.y, along);
    else chiselHit(hit.sx, hit.sy, v.x, v.y, along, mat);
  }
  const o = pushOut(hit.sx, hit.sy);
  // v43: the old pin held the point exactly on the rock face every frame, which is what made the chisel stick. Now it's
  // only pinned when it came from open air; otherwise it's pushed out along the surface, with little friction.
  if (!solidPx(tp.x, tp.y)) { pick.cx += hit.fx - tip.x; pick.cy += hit.fy - tip.y; tip = wpt(loc.a, loc.b); contact(tip, o.nx, o.ny, 0, 0.02, 0.3); }
  else contact(tip, o.nx, o.ny, o.depth, 0.02, 0.2);
  pick.touchAny = true;
}
function chiselHit(x, y, vx, vy, along, mat) {
  // a gentle ram flakes a cell or two; a hard one splits off a big piece
  const k = Math.pow(Math.min(1, (along - 130) / 1000), 1.4) * wetSoft(), rad = CS * (0.45 + k * 2.6) * (1 + qualOf('chisel')); // v67: under water it rams soft
  const cx = Math.floor(x / CS), cy = Math.floor(y / CS), cr = Math.ceil(rad / CS) + 1;
  if (save.lv.chisel >= 2) { // the hard chisel's point cuts dark rock: a smaller bite than stone
    for (let gy = cy - cr; gy <= cy + cr; gy++) for (let gx = cx - cr; gx <= cx + cr; gx++) {
      if (gx < 0 || gy < 0 || gx >= cols || gy >= rows) continue;
      const i = gy * cols + gx; if (grid[i] !== 2 || Math.hypot(gx * CS + CS / 2 - x, gy * CS + CS / 2 - y) > rad * 0.6 + 2) continue;
      grid[i] = 0; broken++; markDirty(gx, gy); if (Math.random() < 0.35) spawnRock(gx * CS + CS / 2, gy * CS + CS / 2, -vx * 0.1, -vy * 0.1 - 80, 2);
    }
    if (mat === 2) { spawnSparks(x, y, vx, vy, 6, false); sfx('clang', 0.3, 0.06); }
  }
  for (let gy = cy - cr; gy <= cy + cr; gy++) for (let gx = cx - cr; gx <= cx + cr; gx++) {
    const d = Math.hypot(gx * CS + CS / 2 - x, gy * CS + CS / 2 - y); if (d > rad) continue;
    // the chisel works round bone; only a hard ram chips it, and never with the fine point
    if (gx >= 0 && gy >= 0 && gx < cols && gy < rows && grid[gy * cols + gx] === 8) { if (k > 0.55 && !(save.lv.fossil >= 1)) damageCell(gx, gy, 0.3 * k, vx, vy); continue; }
    chiselling = true; wetHard = k > 0.5; damageCell(gx, gy, (0.45 + k * 3) * (1 - d * 0.6 / rad), vx, vy); chiselling = false; wetHard = false;
  }
  if (mat === 8) { sfx('boneTick', k, 0.05); spawnDust(x, y, -vx, -vy, 2, 'rgb(226,212,180)'); }
  if (mat === 3) spawnSparks(x, y, vx, vy, 4 + (k * 10 | 0), true); else spawnSmoke(x, y, 1 + (k * 3 | 0));
  spawnDust(x, y, -vx, -vy, 3 + (k * 10 | 0), 'rgb(160,148,136)');
  shake = Math.min(6, shake + 0.3 + k * 2.5); buzz(6 + k * 24); sfx('chisel', k, 0.04); if (mat === 3) sfx('gold', k * 0.5, 0.08);
  crackHit(x, y, 1);
  pick.heat = Math.min(1.4, pick.heat + 0.02);
}
// the shovel's blade carries loose rocks that land on it, and lets them slide off when it's tipped
function shovelRocks() {
  if (!isScoop()) return;
  const ux = Math.cos(pick.th), uy = Math.sin(pick.th), nx = -uy, ny = ux; // +b side normal
  let n = 0; for (const r of rocks) if (r.sh) n++;
  for (const r of rocks) {
    if (r.sh) {
      const up = r.sh.s * ny;
      // over the pouch's opening, what's on the blade slides in
      if (Math.hypot(r.x - bag.mouth.x, r.y - bag.mouth.y) < 45 + r.r && !bagFull()) { r.feed = 3; r.noFeed = 0; r.sh = null; continue; }
      if (!pick.held && Math.random() < 0.05) { r.sh = null; continue; } // let go of the shovel and its load spills // y of the face's normal on the side the rock is on (negative = facing up)
      if (up > -0.3 || r.held || r.inside) { const v = pvel(r.x - pick.cx, r.y - pick.cy); r.px = r.x - v.x * DT; r.py = r.y - v.y * DT; r.sh = null; continue; }
      const p = wpt(r.sh.a, r.sh.b), v = pvel(p.rx, p.ry);
      r.x = p.x; r.y = p.y; r.px = p.x - v.x * DT; r.py = p.y - v.y * DT;
      continue;
    }
    if (r.inside || r.held || r.feed > 0 || n >= (save.lv.shovel >= 2 ? 28 : 18) + 4 * rankSum('shovel')) continue;
    const dx = r.x - pick.cx, dy = r.y - pick.cy;
    const g = rel(0, 0); const la = (dx - g.x) * ux + (dy - g.y) * uy, lb = (dx - g.x) * nx + (dy - g.y) * ny;
    if (la < pick.Ls * 0.1 || la > pick.blade1 + r.r + 8 || Math.abs(lb) > r.r + 10) continue; // anything resting on the upper side rides along
    const sgn = Math.abs(lb) < 2.5 ? (ny < 0 ? 1 : -1) : lb >= 0 ? 1 : -1; // a rock met edge-on goes onto the upper face
    if (sgn * ny > -0.55) continue; // only the side facing up holds rocks
    r.sh = { a: Math.min(la, pick.blade1 - 2), b: sgn * clamp(Math.abs(lb), r.r + 2.5, r.r + 14), s: sgn }; n++;
  }
}

