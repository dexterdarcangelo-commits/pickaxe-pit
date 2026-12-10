"use strict";
// Part of Pickaxe Pit. All js/ files share one global scope, loaded in the order index.html lists them. See CLAUDE.md.
// ---------- the workshop: a skill tree of every tool and its upgrades ----------
// Drag to look around (it glides and settles), tap a node to fly to it, and press and hold to unlock it:
// light runs down the branch into the new node and it bursts open.
const TREE_BRANCHES = [
  { k: 'pick', ang: 0, icon: 'pick' },
  { k: 'shovel', ang: -0.9, icon: 'shovel' },
  { k: 'chisel', ang: -2.1, icon: 'chisel' },
  { k: 'pouch', ang: 1.0, icon: 'pouch' },
  { k: 'belt', ang: 2.15, icon: 'dyn' },
  { k: 'magnet', ang: Math.PI, icon: 'magnet' },
  { k: 'gold', ang: -1.2, icon: 'gold', from: 'chisel:1' },
  { k: 'fossil', ang: -3.1, icon: 'bone', from: 'chisel:1' },
  { k: 'sorter', ang: 0.3, icon: 'sorter', from: 'pouch:2' },
  { k: 'trade', ang: 1.9, icon: 'coin', from: 'pouch:2' },
  { k: 'luck', ang: -0.62, icon: 'clover', from: 'pick:1' },
  { k: 'drill', ang: 0.62, icon: 'drill', from: 'pick:2' },
  { k: 'vacuum', ang: -0.3, icon: 'vacuum', from: 'shovel:2' },
  { k: 'lamp', ang: 2.64, icon: 'lamp', d0: 175 }, // v61: starts further out, in the gap between the belt and the magnet
  { k: 'xray', ang: -3.1, icon: 'eye', from: 'lamp:2' },
  { k: 'senses', ang: 1.5, icon: 'bird', from: 'lamp:3' }
];
function treeBuild() {
  const N = [{ id: 'root', k: null, lv: 0, x: 0, y: 0, icon: 'fist', parent: null }];
  for (const b of TREE_BRANCHES) {
    const lad = LADDERS[b.k], ux = Math.cos(b.ang), uy = Math.sin(b.ang), nx = -uy, ny = ux;
    const o = b.from ? N.find(n => n.id === b.from) : { x: 0, y: 0 }, d0 = b.d0 || (b.from ? 130 : 110), step = b.from ? 105 : 100;
    lad.forEach((L, i) => {
      const d = d0 + i * step, wob = Math.sin((i + 1) * 1.3 + b.ang * 2) * (b.from ? 8 : 16);
      N.push({ id: `${b.k}:${i + 1}`, k: b.k, lv: i + 1, x: o.x + ux * d + nx * wob, y: o.y + uy * d + ny * wob, icon: b.icon, parent: i ? `${b.k}:${i}` : (b.from || 'root') });
    });
  }
  // dynamite sticks hang off the first belt node: buy them again and again
  const belt = N.find(n => n.id === 'belt:1'), a = 2.15 - 1.35;
  N.push({ id: 'stick', k: 'stick', lv: 1, x: belt.x + Math.cos(a) * 95, y: belt.y + Math.sin(a) * 95, icon: 'stick', parent: 'belt:1' });
  tree.nodes = N;
}
const treeNode = id => tree.nodes.find(n => n.id === id);
function nodeDef(n) { return n.k === 'stick' ? { name: 'Dynamite stick', price: DYN_PRICE, info: 'One stick of dynamite. Push it into rock, strike a match on the rock and touch it to the fuse.' } : n.k ? LADDERS[n.k][n.lv - 1] : null; }
function nodeState(n) { // owned | next | locked
  if (n.id === 'root') return 'owned';
  if (n.k === 'stick') return (save.dynamite || 0) >= dynMax() ? 'owned' : 'next';
  const lv = save.lv[n.k] || 0;
  if (lv < n.lv && n.lv === 1 && n.parent !== 'root' && nodeState(treeNode(n.parent)) !== 'owned') return 'locked'; // a side branch opens once its tool is yours
  return lv >= n.lv ? 'owned' : lv === n.lv - 1 ? 'next' : 'locked';
}
// what pressing the buy button would get you on this node: the next level, another rank, or a stick of dynamite
function buyOf(n) {
  if (!n || n.id === 'root') return null;
  const st = nodeState(n);
  if (st === 'next') return { kind: n.k === 'stick' ? 'stick' : 'level', d: nodeDef(n) };
  if (st === 'owned' && n.k !== 'stick' && rankOf(n) < rankMax(n)) return { kind: 'rank', d: rankCost(n) };
  return null;
}
const fillCost = () => Math.max(0, dynMax() - (save.dynamite || 0)) * DYN_PRICE;
function canAfford(d) { return save.coins >= (d.price || 0) && (save.emeralds || 0) >= (d.em || 0) && (save.rubies || 0) >= (d.ru || 0); }
function treeOpen() {
  if (!tree.cv) {
    tree.cv = document.getElementById('treeCv'); tree.ctx = tree.cv.getContext('2d');
    const cv = tree.cv;
    cv.addEventListener('pointerdown', e => { cv.setPointerCapture(e.pointerId); tree.drag = { id: e.pointerId, x: e.clientX, y: e.clientY, sx: e.clientX, sy: e.clientY, t: performance.now(), moved: 0 }; tree.vx = tree.vy = 0; tree.glide = null; });
    cv.addEventListener('pointermove', e => {
      const d = tree.drag; if (!d || d.id !== e.pointerId) return;
      const dx = e.clientX - d.x, dy = e.clientY - d.y, now = performance.now(), dt = Math.max(1, now - d.t) / 1000;
      tree.cx -= dx / tree.zoom; tree.cy -= dy / tree.zoom; tree.vx = tree.vx * 0.6 + (-dx / tree.zoom / dt) * 0.4; tree.vy = tree.vy * 0.6 + (-dy / tree.zoom / dt) * 0.4;
      d.x = e.clientX; d.y = e.clientY; d.t = now; d.moved += Math.hypot(dx, dy);
    });
    const up = e => {
      const d = tree.drag; if (!d || d.id !== e.pointerId) return; tree.drag = null;
      if (performance.now() - d.t > 80) { tree.vx = tree.vy = 0; } // the finger had stopped
      if (d.moved < 8) { // a tap: pick the node under it
        const r = cv.getBoundingClientRect(), wx = (e.clientX - r.left - tree.ox) / tree.zoom + tree.cx, wy = (e.clientY - r.top - tree.oy) / tree.zoom + tree.cy;
        let best = null, bd = 40; for (const n of tree.nodes) { const dd = Math.hypot(n.x - wx, n.y - wy); if (dd < bd) { bd = dd; best = n; } }
        if (best) treeSelect(best.id);
      }
    };
    cv.addEventListener('pointerup', up); cv.addEventListener('pointercancel', up);
    const hb = document.getElementById('treeBuy');
    const stopHold = () => { if (tree.hold && !tree.hold.done) { tree.hold = null; hb.style.setProperty('--p', '0'); } };
    hb.addEventListener('pointerdown', e => { e.preventDefault(); const n = treeNode(tree.sel), b = buyOf(n); if (!b || !canAfford(b.d)) { sfx('clang', 0.1, 0.2); return; } if (b.kind === 'stick') { treeBuy(n); return; } tree.hold = { t: 0, id: n.id, tick: 0 }; hb.setPointerCapture(e.pointerId); });
    hb.addEventListener('keydown', e => { if (e.key !== 'Enter' && e.key !== ' ') return; e.preventDefault(); const n = treeNode(tree.sel); if (n) treeBuy(n); });
    hb.addEventListener('pointerup', stopHold); hb.addEventListener('pointercancel', stopHold); hb.addEventListener('pointerleave', stopHold);
    document.getElementById('treeEquip').addEventListener('click', () => { const n = treeNode(tree.sel); if (n && n.k === 'stick') { const k = Math.max(0, dynMax() - (save.dynamite || 0)); if (!k || save.coins < fillCost()) { sfx('clang', 0.1, 0.2); return; } save.coins -= fillCost(); save.dynamite = dynMax(); persist(); updateHud(); tree.pop[n.id] = 1.4; treeFlair(n, `Belt full: ${dynMax()} sticks`, 0.6); treeInfo(); return; } if (!n || !TOOLS[n.k]) return; save.tool = n.k; persist(); resetPick(); updateHud(); sfx('click', 1, 0.05); treeInfo(); });
    document.getElementById('treeX').addEventListener('click', treeClose);
  }
  treeBuild();
  tree.open = true; document.getElementById('tree').hidden = false;
  treeResize();
  // start at the root, then glide to the first thing you can afford (if any)
  tree.cx = 0; tree.cy = 0; tree.vx = tree.vy = 0;
  const can = tree.nodes.find(n => n.id !== 'root' && nodeState(n) === 'next' && canAfford(nodeDef(n)));
  treeSelect(can ? can.id : 'root', true);
  cancelAnimationFrame(tree.raf); let last = performance.now();
  const loop = now => { if (!tree.open) return; const dt = Math.min(0.05, (now - last) / 1000); last = now; treeStep(dt); treeDraw(); tree.raf = requestAnimationFrame(loop); };
  tree.raf = requestAnimationFrame(loop);
}
function treeClose() { tree.open = false; tree.hold = null; document.getElementById('tree').hidden = true; cancelAnimationFrame(tree.raf); updateHud(); }
function treeResize() {
  // v49: the tree's shapes are drawn at half a pixel per CSS pixel and blown up square, so its hexes, links and glows
  // come out on the game's 2 px grid; the words go on a sharp canvas over the top (see treeDraw)
  const cv = tree.cv, r = cv.getBoundingClientRect(), dpr = 0.5, tdpr = Math.min(2, window.devicePixelRatio || 1);
  cv.width = Math.max(1, Math.ceil(r.width * dpr)); cv.height = Math.max(1, Math.ceil(r.height * dpr)); tree.dpr = dpr;
  const tx = tree.tx || (tree.tx = document.getElementById('treeTx')); tx.width = Math.max(1, r.width * tdpr | 0); tx.height = Math.max(1, r.height * tdpr | 0); tree.tdpr = tdpr; tree.tctx = tx.getContext('2d');
  tree.zoom = clamp(Math.min(r.width, r.height) / 430, 0.75, 1.2);
  // the info panel sits on the right in landscape, along the bottom otherwise: centre the view on what's left
  const pn = document.getElementById('treePanel'), pr = pn.getBoundingClientRect(), side = pr.height > r.height * 0.6;
  tree.ox = side ? (r.width - pr.width - 12) / 2 : r.width / 2; tree.oy = side ? r.height / 2 + 18 : (r.height - pr.height - 12) / 2 + 24;
}
function treeSelect(id, quiet) {
  const n = treeNode(id); if (!n) return;
  tree.sel = id; tree.glide = { x: n.x, y: n.y }; tree.vx = tree.vy = 0;
  tree.pop[id] = 1;
  if (!quiet) sfx('tick', n.lv / 4, 0.03);
  treeInfo();
}
function treeInfo() {
  const n = treeNode(tree.sel); if (!n) return;
  const st = nodeState(n), d = nodeDef(n);
  const el = document.getElementById('treeInfo'), hb = document.getElementById('treeBuy'), eq = document.getElementById('treeEquip');
  const coinTxt = document.getElementById('treeCoins'); coinTxt.innerHTML = `<span class="coin"></span>${save.coins}<span class="gemi em"></span>${save.emeralds || 0}<span class="gemi ru"></span>${save.rubies || 0}`;
  let h = '';
  if (n.id === 'root') h = `<b>Fists</b><p>Everything grows from here. Each branch is one tool or piece of gear: unlock along it, outwards.</p>`;
  else {
    const lad = LADDERS[n.k];
    h = `<b>${d.name}</b>${lad && lad.length > 1 ? `<span class="lvl">Level ${n.lv} of ${lad.length}</span>` : ''}<p>${d.info}</p>`;
    if (n.k === 'stick') h += `<p class="dim">Carrying ${save.dynamite || 0} of ${dynMax()}.</p>`;
    if (rankMax(n) > 1 && n.k !== 'stick') { // v40: say exactly what each extra rank of this hexagon gives
      const rk = Math.max(0, rankOf(n)), R = RANK[n.k];
      let li = `<li class="${rk >= 1 ? 'got' : ''}">Rank 1: unlock ${d.name}</li>`;
      for (let i = 2; i <= rankMax(n); i++) li += `<li class="${rk >= i ? 'got' : rk + 1 === i && rk >= 1 ? 'nx' : ''}">Rank ${i}: ${R.txt}${rk + 1 === i && rk >= 1 ? ` <em>(next, ${rankCost(n).price} coins)</em>` : ''}</li>`;
      h += `<ul class="ranks">${li}</ul>`;
      const sum = rankSum(n.k); if (sum) h += `<p class="dim">Extra ranks on this branch so far: ${R.tot(sum)}.</p>`;
    }
    if (st === 'locked') h += `<p class="dim">Unlock ${nodeDef(treeNode(n.parent)).name} first.</p>`;
    if (forgeKind(n) && st !== 'owned') h += `<p class="dim">${forgeKind(n) === 'smelt' ? 'Smelted and poured at the forge' : 'Forged on the anvil'}: do it well for a better piece.</p>`;
    if (forgeKind(n) && st === 'owned' && (n.k === 'pick' ? save.lv.pick === n.lv : true)) { const qb = qualOf(n.k), Q = QUALITY.find(x => x.bonus === qb) || QUALITY[0]; h += `<p class="dim">Your ${n.k === 'pick' ? 'pick head' : 'chisel'}: ${'\u2605'.repeat(Q.stars)}${'\u2606'.repeat(3 - Q.stars)} ${Q.name}${qb ? ` (+${Math.round(qb * 100)}%)` : ''}</p>`; }
  }
  el.innerHTML = h;
  // the whole branch as a list: tap a row to fly to that node
  const path = document.getElementById('treePath'); path.innerHTML = '';
  const br = n.k === 'stick' ? 'belt' : n.k;
  if (br && LADDERS[br]) LADDERS[br].forEach((L, i) => {
    const id = `${br}:${i + 1}`, ns = nodeState(treeNode(id)), row = document.createElement('button');
    row.type = 'button'; row.className = ns + (id === tree.sel ? ' on' : '');
    row.innerHTML = `<i></i>${L.name}`; row.addEventListener('click', () => treeSelect(id));
    path.appendChild(row);
  });
  // the cost, with what you're short of in red
  const cost = document.getElementById('treeCost'); cost.innerHTML = '';
  const bo = buyOf(n);
  if (bo) {
    const d = bo.d;
    const chip = (cls, have, need) => `<span class="${have < need ? 'short' : ''}"><span class="${cls}"></span>${need}</span>`;
    let c = chip('coin', save.coins, d.price || 0); if (d.em) c += chip('gemi em', save.emeralds || 0, d.em); if (d.ru) c += chip('gemi ru', save.rubies || 0, d.ru);
    cost.innerHTML = c;
  }
  const buyable = !!bo && canAfford(bo.d);
  hb.hidden = !bo; hb.disabled = !buyable; hb.textContent = !buyable ? 'Not enough yet' : n.k === 'stick' ? 'Tap to buy a stick' : bo.kind === 'rank' ? `Hold for rank ${rankOf(n) + 1}: ${RANK[n.k].txt}` : forgeKind(n) === 'smelt' ? 'Hold to smelt it' : forgeKind(n) ? 'Hold to forge it' : 'Hold to unlock';
  hb.style.setProperty('--p', '0');
  if (n.k === 'stick') { const k = Math.max(0, dynMax() - (save.dynamite || 0)); eq.hidden = k < 2; eq.disabled = save.coins < fillCost(); eq.textContent = `Fill the belt: ${k} for ${fillCost()}`; return; }
  eq.hidden = !(TOOLS[n.k] && st === 'owned'); eq.disabled = save.tool === n.k; if (TOOLS[n.k]) eq.textContent = save.tool === n.k ? `${toolName(n.k)} in hand` : `Equip ${toolName(n.k)}`;
}
function treeBuy(n) {
  const b = buyOf(n); if (!b || !canAfford(b.d)) return;
  const d = b.d;
  save.coins -= d.price || 0; save.emeralds = (save.emeralds || 0) - (d.em || 0); save.rubies = (save.rubies || 0) - (d.ru || 0);
  if (b.kind === 'rank') {
    save.rk = save.rk || {}; save.rk[n.id] = (save.rk[n.id] || 0) + 1; persist(); updateHud(); buzz(40); rankMemo.clear(); if (n.k === 'lamp' || n.k === 'xray') fogRefresh();
    treeFlair(n, `${d.name} rank ${rankOf(n)}: ${RANK[n.k].txt}`, 0.8); treeInfo(); return;
  }
  if (b.kind === 'stick') { save.dynamite = (save.dynamite || 0) + 1; persist(); updateHud(); buzz(15); tree.pop[n.id] = 1.2; sfx('tick', 1, 0.02); sfx('unlock', 0.4, 0.05); treeFlair(n, null, 0.25); treeInfo(); return; }
  {
    save.lv[n.k] = n.lv; if (n.k === 'lamp' || n.k === 'xray' || n.k === 'senses') fogRefresh();
    if (TOOLS[n.k]) { if (!save.owned.includes(n.k)) save.owned.push(n.k); save.tool = n.k; resetPick(); }
  }
  persist(); updateHud(); buzz(40);
  // the light runs down the branch into the node, then it bursts open
  const reveal = () => { tree.fx.push({ from: treeNode(n.parent), to: n, t: 0, em: !!d.em, ru: !!d.ru }); sfx('unlockRun', 1, 0.1); treeInfo(); };
  const fk = forgeKind(n);
  if (fk) { save.q = save.q || {}; save.q[n.k === 'pick' ? 'pick' : 'chisel'] = 0; persist(); treeInfo(); setTimeout(() => forgeOpen(fk, n, reveal), 250); }
  else reveal();
}
function treeStep(dt) {
  // gliding to a node, or coasting after a drag
  if (tree.glide && !tree.drag) { const k = 1 - Math.exp(-7 * dt); tree.cx += (tree.glide.x - tree.cx) * k; tree.cy += (tree.glide.y - tree.cy) * k; if (Math.hypot(tree.glide.x - tree.cx, tree.glide.y - tree.cy) < 0.5) tree.glide = null; }
  else if (!tree.drag) { tree.cx += tree.vx * dt; tree.cy += tree.vy * dt; const f = Math.exp(-4 * dt); tree.vx *= f; tree.vy *= f; }
  // soft edges: it springs back if you pull it past the ends of the branches
  let x0 = 1e9, x1 = -1e9, y0 = 1e9, y1 = -1e9; for (const n of tree.nodes) { x0 = Math.min(x0, n.x); x1 = Math.max(x1, n.x); y0 = Math.min(y0, n.y); y1 = Math.max(y1, n.y); }
  const spring = (v, a, b) => v < a ? v + (a - v) * (1 - Math.exp(-10 * dt)) : v > b ? v + (b - v) * (1 - Math.exp(-10 * dt)) : v;
  if (!tree.drag) { tree.cx = spring(tree.cx, x0, x1); tree.cy = spring(tree.cy, y0, y1); }
  for (const id in tree.pop) { tree.pop[id] -= dt * 3; if (tree.pop[id] <= 0) delete tree.pop[id]; }
  // holding the button: it fills, ticking faster and higher
  const hb = document.getElementById('treeBuy');
  if (tree.hold && !tree.hold.done) {
    const h = tree.hold; h.t += dt; const p = Math.min(1, h.t / 0.75); hb.style.setProperty('--p', p.toFixed(3));
    h.tick -= dt; if (h.tick <= 0) { h.tick = 0.13 - p * 0.08; sfx('tick', p, 0.02); buzz(5); }
    tree.shake = Math.max(tree.shake, p * 2);
    if (p >= 1) { h.done = true; treeBuy(treeNode(h.id)); setTimeout(() => { tree.hold = null; hb.style.setProperty('--p', '0'); }, 300); }
  }
  for (let k = tree.fx.length - 1; k >= 0; k--) {
    const f = tree.fx[k]; f.t += dt;
    if (f.t >= 0.4 && !f.burst) {
      f.burst = true; tree.pop[f.to.id] = 1.6; tree.shake = 12; sfx('unlock', 1, 0.1); buzz(70); treeFlair(f.to, `${nodeDef(f.to).name} unlocked!`, 1.4);
      for (let i = 0; i < 70; i++) { const a = Math.random() * Math.PI * 2, s = 80 + Math.random() * 380; tree.parts.push({ x: f.to.x, y: f.to.y, vx: Math.cos(a) * s, vy: Math.sin(a) * s, t: 0, life: 0.5 + Math.random() * 0.7, c: i % 3 === 0 ? '255,240,190' : i % 3 === 1 ? '240,170,60' : '255,210,110' }); }
    }
    if (f.t > 1.2) tree.fx.splice(k, 1);
  }
  for (let k = tree.parts.length - 1; k >= 0; k--) { const p = tree.parts[k]; p.t += dt; if (p.t > p.life) { tree.parts.splice(k, 1); continue; } p.x += p.vx * dt; p.y += p.vy * dt; p.vx *= Math.exp(-3 * dt); p.vy = p.vy * Math.exp(-3 * dt) + 120 * dt; }
  tree.shake *= Math.exp(-8 * dt);
  for (let k = tree.rings.length - 1; k >= 0; k--) { const r = tree.rings[k]; r.t += dt; if (r.t > r.life) tree.rings.splice(k, 1); }
  for (const id in (tree.jolt || {})) { tree.jolt[id].t += dt; if (tree.jolt[id].t > 0.45) delete tree.jolt[id]; }
  tree.flash = Math.max(0, tree.flash - dt * 2.2); tree.punch = Math.max(0, tree.punch - dt * 3);
  if (tree.banner) { tree.banner.t += dt; if (tree.banner.t > 2.2) tree.banner = null; }
}
// the celebration: shockwave rings, a flash, a zoom punch, sparks in gem colours and a banner across the slab
function treeFlair(n, text, k) {
  const big = k >= 1;
  // v40: every ring is gold, to match the gold of the tree; the shock of it rattles the other hexagons as it passes them
  for (let i = 0; i < (big ? 3 : 2); i++) tree.rings.push({ x: n.x, y: n.y, t: -i * 0.09, life: 0.7 + i * 0.1, R: (big ? 170 : 110) * k + i * 30, col: i === 1 ? '255,232,160' : i === 2 ? '232,170,60' : '255,206,96' });
  tree.jolt = tree.jolt || {};
  for (const m of tree.nodes) { if (m === n) continue; const dd = Math.hypot(m.x - n.x, m.y - n.y); tree.jolt[m.id] = { t: -dd / 520, a: (big ? 7 : 4.5) * Math.max(0.3, 1 - dd / 1000), ph: Math.random() * 6 }; }
  tree.flash = Math.max(tree.flash, 0.55 * k); tree.punch = Math.max(tree.punch, 0.6 * k); tree.shake = Math.max(tree.shake, 6 * k);
  const cols = ['255,220,130', '255,250,220', '255,196,80', '232,160,50', '255,236,170'];
  for (let i = 0; i < 40 * k; i++) { const a = Math.random() * Math.PI * 2, sp = 60 + Math.random() * 320 * k; tree.parts.push({ x: n.x, y: n.y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp - 60, t: 0, life: 0.6 + Math.random() * 0.9, c: cols[i % cols.length] }); }
  if (text) tree.banner = { text, t: 0, big };
  if (!big && k > 0.5) { sfx('unlock', 0.7, 0.05); [784, 988, 1175].forEach((f, i) => setTimeout(() => sfx('tick', 0.6 + i * 0.2, 0.01), i * 70)); }
}
// little line pictures for each branch
function treeIcon(c, icon, r, col) {
  c.save(); c.strokeStyle = col; c.fillStyle = col; c.lineWidth = 2.4; c.lineCap = 'round'; c.lineJoin = 'round';
  const s = r / 22;
  c.scale(s, s);
  if (icon === 'pick') { c.beginPath(); c.moveTo(-9, 10); c.lineTo(6, -5); c.stroke(); c.beginPath(); c.moveTo(-6, -12); c.quadraticCurveTo(6, -10, 12, 2); c.lineWidth = 4; c.stroke(); }
  else if (icon === 'shovel') { c.beginPath(); c.moveTo(-10, -10); c.lineTo(3, 3); c.stroke(); c.beginPath(); c.moveTo(1, 5); c.lineTo(5, 1); c.lineTo(12, 8); c.lineTo(8, 12); c.closePath(); c.fill(); c.beginPath(); c.moveTo(-13, -7); c.lineTo(-7, -13); c.stroke(); }
  else if (icon === 'chisel') { c.beginPath(); c.moveTo(-10, 10); c.lineTo(4, -4); c.lineWidth = 5; c.stroke(); c.beginPath(); c.moveTo(4, -4); c.lineTo(11, -11); c.lineWidth = 2; c.stroke(); }
  else if (icon === 'pouch') { c.beginPath(); c.arc(0, 3, 9, 0, Math.PI * 2); c.fill(); c.beginPath(); c.moveTo(-4, -6); c.lineTo(0, -11); c.lineTo(4, -6); c.stroke(); }
  else if (icon === 'dyn' || icon === 'stick') { c.save(); c.rotate(-0.6); c.fillRect(-10, -4, 20, 8); c.restore(); c.beginPath(); c.moveTo(-8, 5); c.quadraticCurveTo(-13, 9, -12, 13); c.lineWidth = 1.6; c.stroke(); if (icon === 'stick') { c.beginPath(); c.arc(-12, 13, 2.5, 0, Math.PI * 2); c.fill(); } }
  else if (icon === 'gold') { c.beginPath(); c.moveTo(-9, 4); c.lineTo(-4, -6); c.lineTo(5, -7); c.lineTo(10, 2); c.lineTo(4, 9); c.lineTo(-6, 8); c.closePath(); c.fill(); c.save(); c.globalAlpha = 0.5; c.fillStyle = '#fff'; c.fillRect(-3, -4, 4, 3); c.restore(); }
  else if (icon === 'bone') { c.lineWidth = 4; c.beginPath(); c.moveTo(-7, 7); c.lineTo(7, -7); c.stroke(); for (const [x, y] of [[-9, 5], [-5, 9], [9, -5], [5, -9]]) { c.beginPath(); c.arc(x, y, 3.2, 0, Math.PI * 2); c.fill(); } }
  else if (icon === 'magnet') { c.lineWidth = 5; c.beginPath(); c.arc(0, -1, 8, Math.PI, 0); c.lineTo(8, 9); c.moveTo(-8, -1); c.lineTo(-8, 9); c.stroke(); c.save(); c.globalAlpha = 0.6; c.fillStyle = '#fff'; c.fillRect(-11, 6, 6, 4); c.fillRect(5, 6, 6, 4); c.restore(); }
  else if (icon === 'sorter') { c.beginPath(); c.moveTo(-11, -9); c.lineTo(11, -9); c.lineTo(3, 1); c.lineTo(3, 6); c.lineTo(-3, 6); c.lineTo(-3, 1); c.closePath(); c.stroke(); for (const [x, y] of [[-8, 12], [0, 12], [8, 12]]) { c.beginPath(); c.arc(x, y, 2.4, 0, Math.PI * 2); c.fill(); } }
  else if (icon === 'coin') { c.beginPath(); c.arc(0, 0, 9, 0, Math.PI * 2); c.stroke(); c.font = '700 12px sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText('$', 0, 1); }
  else if (icon === 'clover') { for (let i = 0; i < 4; i++) { c.save(); c.rotate(i * Math.PI / 2 + Math.PI / 4); c.beginPath(); c.arc(0, -6, 4.5, 0, Math.PI * 2); c.fill(); c.restore(); } c.beginPath(); c.moveTo(0, 2); c.quadraticCurveTo(3, 9, 7, 12); c.stroke(); }
  else if (icon === 'drill') { c.fillRect(-11, -8, 13, 8); c.fillRect(-7, 0, 5, 11); c.lineWidth = 3; c.beginPath(); c.moveTo(2, -4); c.lineTo(13, -4); c.stroke(); c.lineWidth = 1.4; for (let x = 4; x < 13; x += 3) { c.beginPath(); c.moveTo(x, -7); c.lineTo(x + 2, -1); c.stroke(); } }
  else if (icon === 'vacuum') { c.lineWidth = 4; c.beginPath(); c.moveTo(-8, -11); c.lineTo(4, 5); c.stroke(); c.beginPath(); c.moveTo(1, 7); c.lineTo(12, 1); c.lineTo(13, 10); c.closePath(); c.fill(); c.lineWidth = 2; c.beginPath(); c.moveTo(-8, -11); c.quadraticCurveTo(-16, -2, -12, 10); c.stroke(); }
  else if (icon === 'lamp') { c.beginPath(); c.moveTo(-6, -8); c.lineTo(6, -8); c.lineTo(8, 8); c.lineTo(-8, 8); c.closePath(); c.stroke(); c.beginPath(); c.arc(0, -11, 4, Math.PI, 0); c.stroke(); c.beginPath(); c.moveTo(0, 5); c.quadraticCurveTo(-4, 0, 0, -5); c.quadraticCurveTo(4, 0, 0, 5); c.fill(); }
  else if (icon === 'eye') { c.beginPath(); c.moveTo(-12, 0); c.quadraticCurveTo(0, -11, 12, 0); c.quadraticCurveTo(0, 11, -12, 0); c.closePath(); c.stroke(); c.beginPath(); c.arc(0, 0, 4.5, 0, Math.PI * 2); c.fill(); c.lineWidth = 1.4; for (const a of [-2.4, -1.57, -0.74]) { c.beginPath(); c.moveTo(Math.cos(a) * 12, Math.sin(a) * 12); c.lineTo(Math.cos(a) * 15, Math.sin(a) * 15); c.stroke(); } }
  else if (icon === 'bird') { c.beginPath(); c.ellipse(-1, 2, 8, 6, -0.2, 0, Math.PI * 2); c.fill(); c.beginPath(); c.arc(6, -5, 4.5, 0, Math.PI * 2); c.fill(); c.beginPath(); c.moveTo(10, -6); c.lineTo(14, -4); c.lineTo(10, -3); c.fill(); c.beginPath(); c.moveTo(-8, 4); c.lineTo(-14, 9); c.lineTo(-7, 8); c.fill(); }
  else if (icon === 'fist') { c.beginPath(); c.arc(0, 0, 9, 0, Math.PI * 2); c.stroke(); for (let i = -1; i <= 1; i++) { c.beginPath(); c.moveTo(i * 5 - 2, -6); c.lineTo(i * 5 - 2, -1); c.stroke(); } }
  c.restore();
}
// the price under a node: a coin, then emeralds and rubies as little cut gems; red when you're short
function treeCostTag(c, x, y, d) {
  const parts = [['coin', d.price || 0, save.coins]]; if (d.em) parts.push(['em', d.em, save.emeralds || 0]); if (d.ru) parts.push(['ru', d.ru, save.rubies || 0]);
  c.font = '700 10px "Pixelify Sans", system-ui, sans-serif'; c.textAlign = 'left';
  const ws = parts.map(p => 11 + c.measureText(String(p[1])).width + 6); let cx = x - ws.reduce((a, b) => a + b, 0) / 2 + 3;
  parts.forEach(([k, need, have], i) => {
    if (k === 'coin') { c.fillStyle = '#f3c25a'; c.fillRect(cx, y - 4, 8, 8); c.fillStyle = '#b8862a'; c.fillRect(cx + 5, y - 4, 3, 8); c.fillRect(cx, y + 1, 8, 3); }
    else { c.save(); c.translate(cx + 4, y); c.rotate(Math.PI / 4); c.fillStyle = k === 'em' ? '#3fd08a' : '#e0304f'; c.fillRect(-3.5, -3.5, 7, 7); c.fillStyle = k === 'em' ? '#c4ffe0' : '#ffc6d2'; c.fillRect(-3.5, -3.5, 3, 3); c.restore(); }
    c.fillStyle = have >= need ? '#f3dcae' : '#ff8a7a'; c.fillText(String(need), cx + 11, y + 3.5);
    cx += ws[i];
  });
  c.textAlign = 'center';
}
function treeDraw() {
  const c = tree.ctx, cv = tree.cv, dpr = tree.dpr, w = cv.width / dpr, h = cv.height / dpr, z = tree.zoom;
  c.setTransform(dpr, 0, 0, dpr, 0, 0);
  if (!c.__txt) { // text goes to the sharp canvas, with the same transform and style, so labels stay readable
    c.__txt = true; const k = () => tree.tdpr / tree.dpr;
    const sync = () => { const t = tree.tctx, T = c.getTransform(), f = k(); t.setTransform(T.a * f, T.b * f, T.c * f, T.d * f, T.e * f, T.f * f);
      t.font = c.font; t.fillStyle = c.fillStyle; t.strokeStyle = c.strokeStyle; t.lineWidth = c.lineWidth; t.lineJoin = c.lineJoin; t.textAlign = c.textAlign; t.textBaseline = c.textBaseline; t.globalAlpha = c.globalAlpha; return t; };
    c.fillText = (...a) => sync().fillText(...a); c.strokeText = (...a) => sync().strokeText(...a);
  }
  { const t = tree.tctx; t.setTransform(1, 0, 0, 1, 0, 0); t.clearRect(0, 0, tree.tx.width, tree.tx.height); }
  // a carved stone slab, lit from the middle
  const bg = c.createRadialGradient(tree.ox, tree.oy, 20, tree.ox, tree.oy, Math.max(w, h) * 0.75); bg.addColorStop(0, '#2b211a'); bg.addColorStop(1, '#0c0806');
  c.fillStyle = bg; c.fillRect(0, 0, w, h);
  const sx = (Math.random() - 0.5) * tree.shake, sy = (Math.random() - 0.5) * tree.shake;
    // two layers of grit: the far one drifts at half speed, so dragging feels like sliding a slab over deep rock
  for (const [par, step, col] of [[0.45, 52, 'rgba(255,235,200,.035)'], [1, 40, 'rgba(255,235,200,.06)']]) {
    const px = tree.cx * par, py = tree.cy * par; c.fillStyle = col;
    const gx0 = Math.floor((px - tree.ox / z) / step) * step, gy0 = Math.floor((py - tree.oy / z) / step) * step;
    for (let x = gx0; x < px + w / z + step; x += step) for (let y = gy0; y < py + h / z + step; y += step) {
      const hh = hash(x * 0.37 + par, y * 0.91), sz = (par < 1 ? 1.5 : 2) + hh * 2;
      c.fillRect((x + hh * 30 - px) * z + tree.ox, (y + hash(y, x) * 30 - py) * z + tree.oy, sz, sz);
    }
  }
  const zp = z * (1 + Math.sin(Math.min(1, tree.punch) * Math.PI) * 0.06);
  c.save(); c.translate(tree.ox + sx, tree.oy + sy); c.scale(zp, zp); c.translate(-tree.cx, -tree.cy);
  const t = performance.now() / 1000;
  // branches: dark grooves; unlocked ones run with molten gold
  for (const n of tree.nodes) {
    if (!n.parent) continue; const p = treeNode(n.parent), st = nodeState(n);
    const mx = (p.x + n.x) / 2 + (n.y - p.y) * 0.08, my = (p.y + n.y) / 2 - (n.x - p.x) * 0.08;
    c.beginPath(); c.moveTo(p.x, p.y); c.quadraticCurveTo(mx, my, n.x, n.y);
    c.strokeStyle = '#070504'; c.lineWidth = 9; c.stroke();
    if (st === 'owned') {
      c.strokeStyle = '#a8701f'; c.lineWidth = 5; c.stroke();
      c.save(); c.globalCompositeOperation = 'lighter'; c.setLineDash([6, 14]); c.lineDashOffset = -t * 40; c.strokeStyle = 'rgba(255,220,130,.85)'; c.lineWidth = 2.5; c.stroke(); c.restore();
    } else if (st === 'next') { c.setLineDash([4, 6]); c.strokeStyle = 'rgba(243,181,74,.35)'; c.lineWidth = 2; c.stroke(); c.setLineDash([]); }
    else { c.strokeStyle = 'rgba(255,255,255,.05)'; c.lineWidth = 2; c.stroke(); }
  }
  // the unlock run: a bright bead racing down the branch
  for (const f of tree.fx) {
    if (f.t > 0.4) continue; const k = f.t / 0.4, e = k * k;
    const mx = (f.from.x + f.to.x) / 2 + (f.to.y - f.from.y) * 0.08, my = (f.from.y + f.to.y) / 2 - (f.to.x - f.from.x) * 0.08;
    const x = (1 - e) * (1 - e) * f.from.x + 2 * (1 - e) * e * mx + e * e * f.to.x, y = (1 - e) * (1 - e) * f.from.y + 2 * (1 - e) * e * my + e * e * f.to.y;
    c.save(); c.globalCompositeOperation = 'lighter'; const g = c.createRadialGradient(x, y, 0, x, y, 22); g.addColorStop(0, 'rgba(255,245,210,1)'); g.addColorStop(1, 'rgba(255,170,60,0)'); c.fillStyle = g; c.beginPath(); c.arc(x, y, 22, 0, Math.PI * 2); c.fill(); c.restore();
  }
  // nodes: cut like gems
  for (const n of tree.nodes) {
    const st = nodeState(n), d = nodeDef(n), sel = n.id === tree.sel, can = st === 'next' && d && canAfford(d);
    const pop = tree.pop[n.id] || 0, R = (n.id === 'root' ? 30 : n.k === 'stick' ? 20 : 25) * (1 + Math.sin(Math.min(1.6, pop) * Math.PI) * 0.18 * Math.min(1, pop));
    const bob = can ? Math.sin(t * 3 + n.x) * 1.5 : 0;
    const jo = tree.jolt && tree.jolt[n.id], jk = jo && jo.t > 0 ? jo.a * (1 - jo.t / 0.45) : 0;
    c.save(); c.translate(n.x + jk * Math.sin(jo ? jo.t * 62 + jo.ph : 0), n.y + bob + jk * 0.6 * Math.cos(jo ? jo.t * 55 + jo.ph : 0)); if (jk) c.rotate(jk * 0.012 * Math.sin(jo.t * 48));
    if (st === 'owned' || can) { // glow
      c.save(); c.globalCompositeOperation = 'lighter'; const gr = c.createRadialGradient(0, 0, R * 0.5, 0, 0, R * 2.2);
      gr.addColorStop(0, can ? `rgba(255,200,90,${0.25 + 0.2 * Math.sin(t * 4)})` : 'rgba(255,190,90,.22)'); gr.addColorStop(1, 'rgba(255,150,40,0)'); c.fillStyle = gr; c.beginPath(); c.arc(0, 0, R * 2.2, 0, Math.PI * 2); c.fill(); c.restore();
    }
    c.beginPath(); for (let i = 0; i < 6; i++) { const a = i / 6 * Math.PI * 2 + Math.PI / 6; c[i ? 'lineTo' : 'moveTo'](Math.cos(a) * R, Math.sin(a) * R); } c.closePath();
    const fill = c.createLinearGradient(0, -R, 0, R);
    if (st === 'owned') { fill.addColorStop(0, '#ffd37a'); fill.addColorStop(1, '#a8661c'); }
    else if (st === 'next') { fill.addColorStop(0, '#3a2c20'); fill.addColorStop(1, '#1d150f'); }
    else { fill.addColorStop(0, '#1c1612'); fill.addColorStop(1, '#100c09'); }
    c.fillStyle = fill; c.fill();
    c.lineWidth = sel ? 3.5 : 2; c.strokeStyle = sel ? '#fff1c8' : st === 'owned' ? '#ffe2a0' : can ? `rgba(255,200,90,${0.6 + 0.4 * Math.sin(t * 5)})` : st === 'next' ? 'rgba(243,181,74,.45)' : 'rgba(255,255,255,.12)';
    c.stroke();
    if (sel) { c.save(); c.rotate(t * 0.8); c.setLineDash([5, 7]); c.beginPath(); c.arc(0, 0, R + 7, 0, Math.PI * 2); c.strokeStyle = 'rgba(255,241,200,.6)'; c.lineWidth = 1.5; c.stroke(); c.restore(); }
    treeIcon(c, n.icon, R * 0.8, st === 'owned' ? '#3a2410' : st === 'next' ? '#f3c25a' : 'rgba(255,255,255,.18)');
    { const mx = rankMax(n); if (mx > 1 && n.k !== 'stick') { const rk = rankOf(n), up = st === 'owned' && rk < mx && canAfford(rankCost(n));
      for (let i = 0; i < mx; i++) { const x = (i - (mx - 1) / 2) * 9, y = -R - 7; c.save(); c.translate(x, y); c.rotate(Math.PI / 4);
        c.fillStyle = i < rk ? '#ffd37a' : up && i === rk ? `rgba(255,200,90,${0.35 + 0.35 * Math.sin(t * 5)})` : 'rgba(0,0,0,.55)'; c.fillRect(-3, -3, 6, 6);
        c.strokeStyle = i < rk ? '#fff1c8' : 'rgba(243,181,74,.5)'; c.lineWidth = 1; c.strokeRect(-3, -3, 6, 6); c.restore(); } } }
    c.restore();
    // labels
    c.textAlign = 'center'; c.font = '600 11px "Pixelify Sans", system-ui, sans-serif';
    const label = n.id === 'root' ? 'Fists' : d.name;
    c.lineJoin = 'round'; c.lineWidth = 4; c.strokeStyle = 'rgba(12,8,6,.85)'; c.strokeText(label, n.x, n.y + bob + R + 15);
    c.fillStyle = st === 'owned' ? '#ffe2a0' : st === 'next' ? '#eadfce' : 'rgba(234,223,206,.3)';
    c.fillText(label, n.x, n.y + bob + R + 15);
    if (st === 'next' && d) treeCostTag(c, n.x, n.y + bob + R + 25, d);
  }
  for (const r of tree.rings) { if (r.t < 0) continue; const k = r.t / r.life, e = 1 - Math.pow(1 - k, 3), rr = 20 + r.R * e, lw = 6 * (1 - k) + 1;
    c.beginPath(); c.arc(r.x, r.y, rr, 0, Math.PI * 2);
    c.strokeStyle = `rgba(120,70,14,${(1 - k) * 0.7})`; c.lineWidth = lw + 3; c.stroke();          // a dark gold rim under it
    c.strokeStyle = `rgba(${r.col},${(1 - k) * 0.9})`; c.lineWidth = lw; c.stroke();
    c.strokeStyle = `rgba(255,248,220,${(1 - k) * 0.6})`; c.lineWidth = Math.max(0.8, lw * 0.3); c.stroke(); } // and a bright glint on top
  for (const p of tree.parts) { const a = 1 - p.t / p.life; c.fillStyle = `rgba(${p.c},${a})`; c.fillRect(p.x - 1.5, p.y - 1.5, 3, 3); }
  c.restore();
  if (tree.flash > 0) { c.fillStyle = `rgba(255,236,190,${tree.flash * 0.35})`; c.fillRect(0, 0, w, h); }
  if (tree.banner) { const B = tree.banner, a = Math.min(1, B.t * 5, (2.2 - B.t) * 2.5), sl = Math.pow(Math.max(0, 1 - B.t * 4), 2) * 80;
    c.save(); c.globalAlpha = Math.max(0, a); c.textAlign = 'center'; c.textBaseline = 'middle'; const bx = tree.ox + sl, by = 92;
    c.font = `700 ${B.big ? 24 : 17}px "Pixelify Sans", system-ui, sans-serif`; const tw = c.measureText(B.text).width + 44;
    const g = c.createLinearGradient(bx - tw / 2, 0, bx + tw / 2, 0); g.addColorStop(0, 'rgba(120,70,20,0)'); g.addColorStop(0.15, 'rgba(120,70,20,.92)'); g.addColorStop(0.85, 'rgba(120,70,20,.92)'); g.addColorStop(1, 'rgba(120,70,20,0)');
    c.fillStyle = g; c.fillRect(bx - tw / 2, by - (B.big ? 22 : 16), tw, B.big ? 44 : 32);
    c.fillStyle = '#fff1c8'; pxText(c, B.text, bx, by + 1, '#7a4a10'); c.restore(); }
  // the tree fades out under the title bar instead of being cut off by it
  const top = c.createLinearGradient(0, 0, 0, 70); top.addColorStop(0, 'rgba(12,8,6,.95)'); top.addColorStop(1, 'rgba(12,8,6,0)'); c.fillStyle = top; c.fillRect(0, 0, w, 70);
}

// ---------- the forge: new pick heads are smelted and poured, new chisels are forged on the anvil ----------
// Unlocking a pick level or a chisel opens a short hands-on job instead of just paying. You've already paid, so it
// always works out; how well you do sets the piece's quality (plain, fine or masterwork), a small lasting bonus.
//   smelt (picks):   heat  -> pour   -> quench
//   forge (chisels): heat  -> hammer -> quench
const forgeKind = n => null; // v40: the forge mini-game is gone (Dexter asked to remove it); buying a chisel level just unlocks it
const QUALITY = [{ stars: 1, name: 'Plain', bonus: 0 }, { stars: 2, name: 'Fine', bonus: 0.05 }, { stars: 3, name: 'Masterwork', bonus: 0.1 }];
const qualOf = k => ((save.q || {})[k === 'pick' ? 'pick' : 'chisel'] || 0);
const fg = { open: false, cv: null, ctx: null, raf: 0, kind: null, node: null, done: null, stage: 0, t: 0, heat: 0.15, prog: 0, hot: 0, scores: [], fx: [], pump: 0, tilt: 0, holding: false, fill: 0, flow: 0, dry: 0, marks: [], mi: 0, strike: 0, temp: 1, drag: null, piece: null, quenched: 0, result: null, msg: '' };
const HEAT_BAND = [0.6, 0.82];
function forgeOpen(kind, node, done) {
  if (!fg.cv) {
    fg.cv = document.getElementById('forgeCv'); fg.ctx = fg.cv.getContext('2d');
    fg.cv.addEventListener('pointerdown', forgeDown); fg.cv.addEventListener('pointermove', forgeMove);
    fg.cv.addEventListener('pointerup', forgeUp); fg.cv.addEventListener('pointercancel', forgeUp);
    document.getElementById('forgeSkip').addEventListener('click', () => forgeFinish(true));
    document.getElementById('forgeOk').addEventListener('click', forgeClose);
  }
  Object.assign(fg, { open: true, kind, node, done, stage: 0, t: 0, heat: 0.15, prog: 0, hot: 0, scores: [], fx: [], pump: 0, tilt: 0, holding: false, fill: 0, flow: 0, dry: 0, marks: [], mi: 0, strike: 0, temp: 1, drag: null, piece: null, quenched: 0, result: null });
  const d = nodeDef(node);
  document.getElementById('forgeT').textContent = `${kind === 'smelt' ? 'Smelting' : 'Forging'}: ${d.name}`;
  document.getElementById('forge').hidden = false; document.getElementById('forgeDone').hidden = true; document.getElementById('forgeSkip').hidden = false;
  forgeResize(); forgeStage(0);
  cancelAnimationFrame(fg.raf); let last = performance.now();
  const loop = now => { if (!fg.open) return; const dt = Math.min(0.05, (now - last) / 1000); last = now; forgeStep(dt); forgeDraw(); fg.raf = requestAnimationFrame(loop); };
  fg.raf = requestAnimationFrame(loop);
}
function forgeResize() { const r = fg.cv.getBoundingClientRect(), dpr = Math.min(2, window.devicePixelRatio || 1); fg.cv.width = Math.max(1, r.width * dpr | 0); fg.cv.height = Math.max(1, r.height * dpr | 0); fg.dpr = dpr; fg.w = r.width; fg.h = r.height; }
const FORGE_HINTS = {
  smelt: ['Tap the bellows to keep the heat in the green band until the ore melts. Too hot spoils it.', 'Hold anywhere to tip the crucible. Let go just before the mould is full: it keeps dripping for a moment.', 'Drag the glowing head into the water barrel while it is cherry red.'],
  forge: ['Tap the bellows to bring the bar into the green band and hold it there. Too hot spoils it.', 'Tap each glowing mark as the ring closes on it to draw out the point.', 'Drag the glowing chisel into the water barrel while it is cherry red.']
};
function forgeStage(s) {
  fg.stage = s; fg.t = 0;
  const steps = fg.kind === 'smelt' ? ['Heat', 'Pour', 'Quench'] : ['Heat', 'Hammer', 'Quench'];
  document.getElementById('forgeStep').innerHTML = steps.map((n, i) => `<span class="${i < s ? 'ok' : i === s ? 'on' : ''}">${n}</span>`).join('');
  document.getElementById('forgeHint').textContent = FORGE_HINTS[fg.kind][s];
  if (s === 1 && fg.kind === 'forge') { // marks along the bar, each with its own timing ring
    fg.marks = []; for (let i = 0; i < 6; i++) fg.marks.push({ u: 0.18 + i * 0.13, t: -0.35 - i * 0.9, hit: null });
    fg.mi = 0;
  }
  if (s === 2) { fg.temp = 1; fg.piece = forgeAnvilPos(); }
}
// where things stand, in screen units
function forgeLayout() {
  const w = fg.w, h = fg.h, floor = h * 0.84, u = clamp(h / 390, 0.75, 1.4);
  return { w, h, floor, u, bel: { x: w * 0.04, y: floor - 70 * u, w: 70 * u, h: 52 * u }, fur: { x: w * 0.14, y: floor - 128 * u, w: 128 * u, h: 128 * u },
    mould: { x: w * 0.14 + 150 * u, y: floor - 26 * u, w: 86 * u, h: 26 * u }, anvil: { x: w * 0.5, y: floor - 58 * u, w: 120 * u, h: 58 * u }, barrel: { x: w * 0.74, y: floor - 92 * u, w: 74 * u, h: 92 * u },
    gauge: { x: w * 0.92, y: h * 0.2, w: 16 * u, h: h * 0.5 } };
}
function forgeAnvilPos() { const L = forgeLayout(); return { x: L.anvil.x + L.anvil.w * 0.5, y: L.anvil.y - 6 * L.u }; }
function forgePt(e) { const r = fg.cv.getBoundingClientRect(); return { x: e.clientX - r.left, y: e.clientY - r.top }; }
function forgeDown(e) {
  if (fg.result) return;
  fg.cv.setPointerCapture(e.pointerId);
  const p = forgePt(e), L = forgeLayout();
  if (fg.stage === 0) { // a pump of the bellows (anywhere left of the anvil counts, so a thumb can't miss)
    if (p.x < L.anvil.x) { fg.heat = Math.min(1.08, fg.heat + 0.085); fg.pump = 1; sfx('bellows', 1, 0.04); for (let i = 0; i < 6; i++) fg.fx.push({ x: L.fur.x + L.fur.w * (0.3 + Math.random() * 0.4), y: L.fur.y + L.fur.h * 0.55, vx: (Math.random() - 0.5) * 60, vy: -120 - Math.random() * 160, t: 0, life: 0.6, c: '255,170,60', s: 2 }); }
  } else if (fg.stage === 1 && fg.kind === 'smelt') { fg.holding = true; }
  else if (fg.stage === 1 && fg.kind === 'forge') { forgeStrike(); }
  else if (fg.stage === 2 && fg.piece && Math.hypot(p.x - fg.piece.x, p.y - fg.piece.y) < 50 * L.u) { fg.drag = { dx: fg.piece.x - p.x, dy: fg.piece.y - p.y }; sfx('grab', 1, 0.05); }
}
function forgeMove(e) { if (fg.drag && fg.piece) { const p = forgePt(e); fg.piece.x = p.x + fg.drag.dx; fg.piece.y = p.y + fg.drag.dy; } }
function forgeUp() {
  fg.holding = false;
  if (fg.drag && fg.piece) {
    fg.drag = null; const L = forgeLayout(), b = L.barrel;
    if (fg.piece.x > b.x - 10 && fg.piece.x < b.x + b.w + 10 && fg.piece.y > b.y - 30) forgeQuench();
    else { const a = forgeAnvilPos(); fg.piece.back = { x: a.x, y: a.y }; }
  }
}
// hammer: the ring for the current mark closes in; a strike when it meets the mark is perfect
function forgeStrike() {
  const m = fg.marks[fg.mi]; if (!m) return;
  const off = Math.abs(m.t); // 0 = the ring is right on the mark
  const sc = off < 0.09 ? 1 : off < 0.2 ? 0.75 : off < 0.35 ? 0.45 : 0.2;
  m.hit = sc; fg.mi++; fg.strike = 1;
  const L = forgeLayout(), a = forgeAnvilPos(), x = a.x - 44 * L.u + m.u * 88 * L.u;
  for (let i = 0; i < 18 + sc * 20; i++) { const an = -Math.PI * Math.random(); const s = 120 + Math.random() * 380; fg.fx.push({ x, y: a.y, vx: Math.cos(an) * s, vy: Math.sin(an) * s, t: 0, life: 0.4 + Math.random() * 0.4, c: sc >= 1 ? '255,235,160' : '255,170,70', s: 2, g: 1 }); }
  sfx('clang', 0.3 + sc * 0.6, 0.02); buzz(10 + sc * 25);
  fg.msg = sc >= 1 ? 'Perfect!' : sc >= 0.75 ? 'Good' : sc >= 0.45 ? 'Off' : 'Miss'; fg.msgT = 0.7;
  if (fg.mi >= fg.marks.length) { fg.scores.push(fg.marks.reduce((a, m) => a + m.hit, 0) / fg.marks.length); setTimeout(() => { if (fg.open && fg.stage === 1) forgeStage(2); }, 500); }
}
function forgeQuench() {
  const T = fg.temp, sc = clamp(1 - Math.max(0, Math.abs(T - 0.55) - 0.08) / 0.3, 0.15, 1); // cherry red is about halfway down the glow
  fg.scores.push(sc); fg.quenched = 1; fg.piece = null;
  const b = forgeLayout().barrel;
  for (let i = 0; i < 40; i++) fg.fx.push({ x: b.x + b.w * (0.2 + Math.random() * 0.6), y: b.y + 6, vx: (Math.random() - 0.5) * 80, vy: -60 - Math.random() * 140, t: 0, life: 1 + Math.random(), c: '230,230,225', s: 6 + Math.random() * 8, steam: 1 });
  sfx('quench', 1, 0.1); buzz(30);
  fg.msg = sc > 0.85 ? 'Perfect temper' : sc > 0.55 ? 'Good temper' : 'A bit off'; fg.msgT = 1;
  setTimeout(() => forgeFinish(false), 900);
}
function forgeStep(dt) {
  if (!fg.open) return;
  fg.t += dt; fg.pump = Math.max(0, fg.pump - dt * 4); fg.strike = Math.max(0, fg.strike - dt * 6); if (fg.msgT > 0) fg.msgT -= dt;
  const L = forgeLayout();
  if (fg.stage === 0 && !fg.result) {
    fg.heat = Math.max(0, fg.heat - dt * (0.1 + fg.heat * 0.08)); // the fire dies back without air
    const inBand = fg.heat >= HEAT_BAND[0] && fg.heat <= HEAT_BAND[1], over = fg.heat > HEAT_BAND[1];
    if (inBand) fg.prog += dt / (fg.kind === 'smelt' ? 3.2 : 2.4);
    if (over) { fg.hot += dt; if (Math.random() < 0.3) fg.fx.push({ x: L.fur.x + L.fur.w * 0.5, y: L.fur.y + 10, vx: (Math.random() - 0.5) * 200, vy: -200 - Math.random() * 200, t: 0, life: 0.5, c: '255,255,220', s: 2, g: 1 }); if (Math.random() < 0.1) sfx('fizz', 1, 0.15); }
    if (fg.prog >= 1) { fg.scores.push(clamp(1 - fg.hot / 2.5, 0.2, 1)); sfx('buy', 1, 0.2); forgeStage(1); }
  } else if (fg.stage === 1 && fg.kind === 'smelt' && !fg.result) {
    fg.tilt += ((fg.holding ? 1 : 0) - fg.tilt) * Math.min(1, dt * (fg.holding ? 2.2 : 4));
    const target = Math.max(0, (fg.tilt - 0.25) / 0.75); fg.flow += (target - fg.flow) * Math.min(1, dt * 3); // the stream lags behind the tip
    fg.fill += fg.flow * dt * 0.42;
    if (fg.flow > 0.05) sfx('pour', fg.flow, 0.09);
    if (fg.fill > 1.02 && fg.flow > 0.05 && Math.random() < 0.4) { const m = L.mould; fg.fx.push({ x: m.x + (Math.random() < 0.5 ? 0 : m.w), y: m.y, vx: (Math.random() - 0.5) * 80, vy: -40, t: 0, life: 0.6, c: '255,140,40', s: 3, g: 1 }); }
    if (fg.fill > 0.5 && fg.flow < 0.03 && !fg.holding) fg.dry += dt; else fg.dry = 0;
    if (fg.fill >= 1.25 || (fg.dry > 0.5 && fg.fill >= 0.88)) { fg.scores.push(clamp(1 - Math.abs(fg.fill - 1) * 4, 0.15, 1)); fg.msg = Math.abs(fg.fill - 1) < 0.05 ? 'Right to the line!' : fg.fill > 1 ? 'Spilled a little' : 'A touch short'; fg.msgT = 1; sfx('stick', 1, 0.1); forgeStage(2); }
  } else if (fg.stage === 1 && fg.kind === 'forge' && !fg.result) {
    for (let i = fg.mi; i < fg.marks.length; i++) fg.marks[i].t += dt;
    const m = fg.marks[fg.mi]; if (m && m.t > 0.4) { m.hit = 0.2; fg.mi++; fg.msg = 'Miss'; fg.msgT = 0.6; sfx('click', 1, 0.05); if (fg.mi >= fg.marks.length) { fg.scores.push(fg.marks.reduce((a, m) => a + m.hit, 0) / fg.marks.length); setTimeout(() => { if (fg.open && fg.stage === 1) forgeStage(2); }, 500); } }
  } else if (fg.stage === 2 && fg.piece) {
    fg.temp = Math.max(0, fg.temp - dt / 5.5); // it cools from white-hot to dark over a few seconds
    if (fg.piece.back && !fg.drag) { fg.piece.x += (fg.piece.back.x - fg.piece.x) * Math.min(1, dt * 10); fg.piece.y += (fg.piece.back.y - fg.piece.y) * Math.min(1, dt * 10); }
  }
  for (let i = fg.fx.length - 1; i >= 0; i--) { const p = fg.fx[i]; p.t += dt; if (p.t > p.life) { fg.fx.splice(i, 1); continue; } p.x += p.vx * dt; p.y += p.vy * dt; if (p.g) p.vy += 900 * dt; if (p.steam) { p.vx *= 0.98; p.s += dt * 10; } }
}
function forgeFinish(skipped) {
  if (fg.result) return;
  const avg = skipped ? 0 : fg.scores.reduce((a, b) => a + b, 0) / Math.max(1, fg.scores.length);
  const Q = skipped ? QUALITY[0] : avg >= 0.82 ? QUALITY[2] : avg >= 0.55 ? QUALITY[1] : QUALITY[0];
  fg.result = { Q, avg };
  save.q = save.q || {}; save.q[fg.node.k === 'pick' ? 'pick' : 'chisel'] = Q.bonus; persist();
  if (skipped) { forgeClose(); return; }
  document.getElementById('forgeSkip').hidden = true;
  const d = nodeDef(fg.node), el = document.getElementById('forgeDone');
  el.querySelector('.stars').innerHTML = [0, 1, 2].map(i => `<i class="${i < Q.stars ? 'on' : ''}" style="animation-delay:${0.15 + i * 0.25}s"></i>`).join('');
  el.querySelector('.name').textContent = `${Q.name} ${d.name}`;
  el.querySelector('.bonus').textContent = Q.bonus ? `+${Math.round(Q.bonus * 100)}% ${fg.node.k === 'pick' ? 'striking power' : 'chisel bite'} for as long as you use it.` : 'No bonus this time. The next one can be better.';
  el.hidden = false;
  for (let i = 0; i < Q.stars; i++) setTimeout(() => ping(NOTES[4 + i * 2], 0.08, 0.6, 0), 150 + i * 250);
}
function forgeClose() {
  fg.open = false; cancelAnimationFrame(fg.raf); document.getElementById('forge').hidden = true;
  const cb = fg.done; fg.done = null; if (cb) cb(fg.result ? fg.result.Q : QUALITY[0]);
}
// ---- drawing ----
function fBlocks(c, x, y, w, h, base, seedN, bs) { // a slab of chunky blocks, like the rock
  for (let by = 0; by < h; by += bs) for (let bx = 0; bx < w; bx += bs) { const v = (hash(bx + seedN, by + seedN * 3) - 0.5) * 18; c.fillStyle = `rgb(${base[0] + v | 0},${base[1] + v | 0},${base[2] + v | 0})`; c.fillRect(x + bx, y + by, Math.min(bs, w - bx), Math.min(bs, h - by)); }
}
function glowCol(T) { // the colour of hot metal: dark, cherry, orange, yellow, white
  const stops = [[0, [70, 60, 58]], [0.35, [150, 30, 20]], [0.55, [220, 60, 30]], [0.75, [255, 150, 50]], [0.9, [255, 230, 140]], [1, [255, 255, 235]]];
  for (let i = 1; i < stops.length; i++) if (T <= stops[i][0]) { const [t0, a] = stops[i - 1], [t1, b] = stops[i], k = (T - t0) / (t1 - t0); return a.map((v, j) => v + (b[j] - v) * k | 0); }
  return [255, 255, 235];
}
function forgeDraw() {
  const c = fg.ctx, dpr = fg.dpr; c.setTransform(dpr, 0, 0, dpr, 0, 0);
  const L = forgeLayout(), { w, h, floor, u } = L, t = performance.now() / 1000;
  // the smithy: warm dark stone, lit by the furnace
  c.fillStyle = '#140d09'; c.fillRect(0, 0, w, h);
  for (let y = 0; y < floor; y += 16) for (let x = 0; x < w; x += 16) { const n = vnoise(x * 0.02 + 900, y * 0.02 + 900); c.fillStyle = `rgba(${80 + n * 30 | 0},${54 + n * 20 | 0},${34 + n * 14 | 0},${0.12 + n * 0.18})`; c.fillRect(x, y, 16, 16); }
  const fire = fg.stage === 0 ? fg.heat : 0.45, fx0 = L.fur.x + L.fur.w / 2, fy0 = L.fur.y + L.fur.h * 0.62;
  const lg = c.createRadialGradient(fx0, fy0, 10, fx0, fy0, w * 0.6); lg.addColorStop(0, `rgba(255,140,50,${0.12 + fire * 0.3})`); lg.addColorStop(1, 'rgba(255,140,50,0)'); c.fillStyle = lg; c.fillRect(0, 0, w, h);
  fBlocks(c, 0, floor, w, h - floor, [70, 60, 52], 7, 12 * u); c.fillStyle = 'rgba(255,220,160,.12)'; c.fillRect(0, floor, w, 2);
  // bellows: two boards and leather, squeezed on each pump
  const B = L.bel, sq = fg.pump * 0.5;
  c.fillStyle = '#5a3a1e'; c.beginPath(); c.moveTo(B.x, B.y + B.h * (0.1 + sq * 0.3)); c.lineTo(B.x + B.w, B.y + B.h * 0.45); c.lineTo(B.x + B.w, B.y + B.h * 0.55); c.lineTo(B.x, B.y + B.h * (0.9 - sq * 0.3)); c.closePath(); c.fill();
  c.fillStyle = '#8a5c30'; c.fillRect(B.x - 4, B.y + B.h * (0.06 + sq * 0.3), B.w * 0.75, 6 * u); c.fillRect(B.x - 4, B.y + B.h * (0.9 - sq * 0.3) - 6 * u, B.w * 0.75, 6 * u);
  c.fillStyle = '#3a2615'; c.fillRect(B.x + B.w, B.y + B.h * 0.45, L.fur.x - B.x - B.w + 4, B.h * 0.1);
  if (fg.stage === 0) { c.fillStyle = `rgba(243,181,74,${0.5 + 0.3 * Math.sin(t * 6)})`; c.font = `700 ${12 * u}px "Pixelify Sans", system-ui, sans-serif`; c.textAlign = 'center'; c.fillText('TAP', B.x + B.w * 0.4, B.y - 8); }
  // furnace: a stone box with a fire mouth
  const F = L.fur; fBlocks(c, F.x, F.y, F.w, F.h, [96, 86, 78], 3, 12 * u);
  const mx = F.x + F.w * 0.2, my = F.y + F.h * 0.45, mw = F.w * 0.6, mh = F.h * 0.4;
  c.fillStyle = '#1a0c06'; c.fillRect(mx, my, mw, mh);
  for (let i = 0; i < 9; i++) { const fx = mx + (i + 0.5) * mw / 9, fl = (0.35 + fire * 0.65) * (0.6 + 0.4 * Math.sin(t * 9 + i * 2.3)); const col = glowCol(0.55 + fire * 0.4); c.fillStyle = `rgba(${col[0]},${col[1]},${col[2]},.9)`; c.fillRect(fx - mw / 22, my + mh * (1 - fl), mw / 11, mh * fl); }
  c.fillStyle = 'rgba(255,200,120,.15)'; c.fillRect(mx, my + mh - 6 * u, mw, 6 * u);
  // what's in the fire: a crucible on top (smelting) or a bar in the coals (forging)
  if (fg.kind === 'smelt' && fg.stage <= 1) {
    const cx = F.x + F.w * 0.5, cy = F.y - 2, ang = fg.tilt * 1.15;
    c.save(); c.translate(cx + 18 * u * fg.tilt, cy); c.rotate(ang);
    c.fillStyle = '#4a3a30'; c.beginPath(); c.moveTo(-26 * u, -44 * u); c.lineTo(26 * u, -44 * u); c.lineTo(18 * u, 0); c.lineTo(-18 * u, 0); c.closePath(); c.fill();
    const melt = fg.stage === 0 ? fg.prog : 1 - Math.min(1, fg.fill * 0.85), mc = glowCol(fg.stage === 0 ? 0.4 + fg.heat * 0.6 : 0.85);
    if (fg.stage === 0) { for (let i = 0; i < 5; i++) { c.fillStyle = `rgb(${120 + melt * 100 | 0},${100 + melt * 40 | 0},${70})`; c.fillRect((-18 + i * 8) * u, (-46 - (i % 2) * 5) * u * (1 - melt * 0.6), 7 * u, 7 * u); } }
    if (melt > 0.05) { c.fillStyle = `rgb(${mc[0]},${mc[1]},${mc[2]})`; c.fillRect(-22 * u, -40 * u, 44 * u, 10 * u * Math.min(1, melt + 0.2)); }
    c.restore();
    if (fg.stage === 1 && fg.flow > 0.02) { // the stream into the mould
      const lipX = cx + 18 * u * fg.tilt + Math.cos(ang) * 26 * u + Math.sin(ang) * 44 * u, lipY = cy + Math.sin(ang) * 26 * u - Math.cos(ang) * 44 * u, M = L.mould;
      const tx = M.x + M.w * 0.5, ty = M.y + M.h * (0.5 - Math.min(1, fg.fill) * 0.4);
      c.save(); c.globalCompositeOperation = 'lighter'; c.strokeStyle = 'rgba(255,190,80,.95)'; c.lineCap = 'round'; c.lineWidth = 2 + fg.flow * 7 * u;
      c.beginPath(); c.moveTo(lipX, lipY); c.quadraticCurveTo(tx + 6, lipY + 10, tx, ty); c.stroke(); c.restore();
    }
  } else if (fg.kind === 'forge' && fg.stage === 0) {
    const col = glowCol(Math.min(1, 0.2 + fg.prog * 0.5 + fg.heat * 0.4));
    c.fillStyle = `rgb(${col[0]},${col[1]},${col[2]})`; c.fillRect(mx + mw * 0.15, my + mh * 0.55, mw * 0.95, 7 * u);
    c.fillStyle = '#3a2615'; c.fillRect(mx + mw * 1.1, my + mh * 0.55 - 1, 40 * u, 9 * u);
  }
  // the mould for a pick head
  if (fg.kind === 'smelt') {
    const M = L.mould; fBlocks(c, M.x - 6, M.y - 4, M.w + 12, M.h + 8, [60, 52, 46], 11, 8 * u);
    // the cavity is the shape of a pick head; the metal fills it from the bottom
    const cav = () => { c.beginPath(); c.moveTo(M.x + 2, M.y + M.h * 0.95); c.quadraticCurveTo(M.x + M.w / 2, M.y - M.h * 0.6, M.x + M.w - 2, M.y + M.h * 0.95); c.lineTo(M.x + M.w * 0.86, M.y + M.h); c.quadraticCurveTo(M.x + M.w / 2, M.y + M.h * 0.15, M.x + M.w * 0.14, M.y + M.h); c.closePath(); c.rect(M.x + M.w * 0.44, M.y + M.h * 0.1, M.w * 0.12, M.h * 0.9); };
    c.fillStyle = '#120a06'; cav(); c.fill();
    if (fg.fill > 0 && fg.stage <= 1) { const lv = Math.min(1, fg.fill), col = glowCol(0.88); c.save(); cav(); c.clip(); c.fillStyle = `rgb(${col[0]},${col[1]},${col[2]})`; c.fillRect(M.x, M.y + M.h * (1 - lv * 1.05), M.w, M.h * lv * 1.05 + 1); c.restore(); }
    if (fg.stage === 1) { c.fillStyle = 'rgba(160,255,140,.9)'; c.fillRect(M.x - 8, M.y, M.w + 16, 2); c.font = `600 ${10 * u}px "Pixelify Sans", system-ui, sans-serif`; c.textAlign = 'left'; c.fillText('FULL', M.x + M.w + 10, M.y + 4); }
  }
  // the anvil
  const A = L.anvil; c.fillStyle = '#3c3a40';
  c.beginPath(); c.moveTo(A.x, A.y); c.lineTo(A.x + A.w, A.y); c.lineTo(A.x + A.w * 0.86, A.y + A.h * 0.3); c.lineTo(A.x + A.w * 0.66, A.y + A.h * 0.36); c.lineTo(A.x + A.w * 0.72, A.y + A.h); c.lineTo(A.x + A.w * 0.28, A.y + A.h); c.lineTo(A.x + A.w * 0.34, A.y + A.h * 0.36); c.lineTo(A.x - A.w * 0.12, A.y + A.h * 0.12); c.closePath(); c.fill();
  c.fillStyle = 'rgba(255,255,255,.12)'; c.fillRect(A.x, A.y, A.w, 3);
  // the hot piece: a bar being drawn to a point, or the cast pick head
  const drawPiece = (x, y, T, kind) => {
    const col = glowCol(T); c.save(); c.translate(x, y);
    if (T > 0.5) { c.save(); c.globalCompositeOperation = 'lighter'; const g = c.createRadialGradient(0, 0, 4, 0, 0, 60 * u); g.addColorStop(0, `rgba(255,120,40,${(T - 0.5) * 0.6})`); g.addColorStop(1, 'rgba(255,120,40,0)'); c.fillStyle = g; c.fillRect(-60 * u, -60 * u, 120 * u, 120 * u); c.restore(); }
    c.fillStyle = `rgb(${col[0]},${col[1]},${col[2]})`;
    if (kind === 'smelt') { c.beginPath(); c.moveTo(-46 * u, 4 * u); c.quadraticCurveTo(0, -22 * u, 46 * u, 4 * u); c.lineTo(40 * u, 8 * u); c.quadraticCurveTo(0, -10 * u, -40 * u, 8 * u); c.closePath(); c.fill(); c.fillRect(-6 * u, -10 * u, 12 * u, 12 * u); }
    else { const pt = fg.stage >= 2 ? 1 : fg.mi / 6; c.beginPath(); c.moveTo(-46 * u, -4 * u); c.lineTo(30 * u - pt * 4 * u, -4 * u); c.lineTo(46 * u, -1 * u + pt * 1 * u); c.lineTo(46 * u, 1 * u); c.lineTo(30 * u - pt * 4 * u, 4 * u); c.lineTo(-46 * u, 4 * u); c.closePath(); c.fill(); }
    c.restore();
  };
  if (fg.kind === 'forge' && fg.stage === 1) {
    const a = forgeAnvilPos(); drawPiece(a.x, a.y, 0.82 - fg.mi * 0.04, 'forge');
    for (let i = 0; i < fg.marks.length; i++) { const m = fg.marks[i], x = a.x - 44 * u + m.u * 88 * u;
      if (m.hit !== null) { c.fillStyle = m.hit >= 1 ? 'rgba(255,240,170,.9)' : m.hit >= 0.75 ? 'rgba(255,200,90,.8)' : 'rgba(160,120,90,.6)'; c.fillRect(x - 2, a.y - 10 * u, 4, 4); continue; }
      const live = i === fg.mi, rr0 = live ? Math.max(6 * u, 6 * u + (-m.t) * 70 * u) : 0;
      c.beginPath(); c.arc(x, a.y, 6 * u, 0, Math.PI * 2); c.fillStyle = live ? `rgba(255,240,170,${0.7 + 0.3 * Math.sin(t * 12)})` : 'rgba(255,200,120,.35)'; c.fill();
      if (live && m.t < 0.3) { c.beginPath(); c.arc(x, a.y, rr0, 0, Math.PI * 2); c.strokeStyle = Math.abs(m.t) < 0.09 ? '#b6f5a0' : 'rgba(255,240,200,.85)'; c.lineWidth = 2.5; c.stroke(); }
    }
    // the hammer comes down on each strike
    const hm = fg.marks[Math.max(0, fg.mi - 1)], hx = a.x - 44 * u + (hm ? hm.u : 0.2) * 88 * u, lift = fg.strike > 0 ? (1 - fg.strike) * 30 * u : 30 * u;
    c.fillStyle = '#6b4625'; c.fillRect(hx + 10 * u, a.y - 30 * u - lift, 50 * u, 6 * u); c.fillStyle = '#7a7d86'; c.fillRect(hx - 8 * u, a.y - 40 * u - lift, 18 * u, 26 * u);
  }
  if (fg.stage === 2 && fg.piece) drawPiece(fg.piece.x, fg.piece.y, fg.temp, fg.kind);
  // the water barrel
  const Bb = L.barrel; c.fillStyle = '#5a3a1e'; c.fillRect(Bb.x, Bb.y, Bb.w, Bb.h); for (let i = 1; i < 5; i++) { c.fillStyle = 'rgba(30,18,8,.5)'; c.fillRect(Bb.x + i * Bb.w / 5, Bb.y, 2, Bb.h); }
  c.fillStyle = '#2b2f36'; c.fillRect(Bb.x - 3, Bb.y + Bb.h * 0.2, Bb.w + 6, 5 * u); c.fillRect(Bb.x - 3, Bb.y + Bb.h * 0.75, Bb.w + 6, 5 * u);
  c.fillStyle = `rgb(40,${80 + 10 * Math.sin(t * 2) | 0},110)`; c.fillRect(Bb.x + 3, Bb.y, Bb.w - 6, 7 * u);
  if (fg.stage === 2 && fg.piece) { // the temper strip: when to quench
    const sx = Bb.x - 10 * u, sy = Bb.y - 40 * u, sw = Bb.w + 20 * u;
    for (let i = 0; i < 40; i++) { const col = glowCol(1 - i / 40); c.fillStyle = `rgb(${col[0]},${col[1]},${col[2]})`; c.fillRect(sx + i * sw / 40, sy, sw / 40 + 1, 8 * u); }
    c.strokeStyle = 'rgba(160,255,140,.9)'; c.lineWidth = 2; c.strokeRect(sx + (1 - 0.72) * sw, sy - 2, (0.34) * sw, 8 * u + 4);
    c.fillStyle = '#fff'; c.fillRect(sx + (1 - fg.temp) * sw - 1, sy - 5, 3, 8 * u + 10);
  }
  // the heat gauge
  if (fg.stage === 0) {
    const G0 = L.gauge; c.fillStyle = 'rgba(20,14,10,.8)'; c.fillRect(G0.x - 4, G0.y - 4, G0.w + 8, G0.h + 8);
    for (let i = 0; i < 30; i++) { const col = glowCol(1 - i / 30); c.fillStyle = `rgb(${col[0]},${col[1]},${col[2]})`; c.fillRect(G0.x, G0.y + i * G0.h / 30, G0.w, G0.h / 30 + 1); }
    const by0 = G0.y + G0.h * (1 - HEAT_BAND[1] / 1.08), by1 = G0.y + G0.h * (1 - HEAT_BAND[0] / 1.08);
    c.strokeStyle = '#b6f5a0'; c.lineWidth = 2.5; c.strokeRect(G0.x - 6, by0, G0.w + 12, by1 - by0);
    const ny = G0.y + G0.h * (1 - fg.heat / 1.08); c.fillStyle = '#fff'; c.beginPath(); c.moveTo(G0.x - 14, ny - 6); c.lineTo(G0.x - 4, ny); c.lineTo(G0.x - 14, ny + 6); c.closePath(); c.fill();
    // progress: the ore melting / the bar coming up to heat
    c.fillStyle = 'rgba(255,255,255,.12)'; c.fillRect(F.x, F.y - 70 * u, F.w, 6 * u); c.fillStyle = '#f3c25a'; c.fillRect(F.x, F.y - 70 * u, F.w * Math.min(1, fg.prog), 6 * u);
    c.font = `600 ${10 * u}px "Pixelify Sans", system-ui, sans-serif`; c.textAlign = 'left'; c.fillStyle = 'rgba(234,223,206,.8)'; c.fillText(fg.kind === 'smelt' ? 'MELTING' : 'HEATING', F.x, F.y - 76 * u);
  }
  for (const p of fg.fx) { const a = 1 - p.t / p.life; c.fillStyle = `rgba(${p.c},${p.steam ? a * 0.35 : a})`; c.fillRect(p.x - p.s / 2, p.y - p.s / 2, p.s, p.s); }
  if (fg.msgT > 0) { c.font = `700 ${18 * u}px "Pixelify Sans", system-ui, sans-serif`; c.textAlign = 'center'; c.fillStyle = `rgba(255,226,140,${Math.min(1, fg.msgT * 2)})`; c.fillText(fg.msg, w * 0.5, h * 0.3); }
}
