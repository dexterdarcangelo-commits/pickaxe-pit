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
  { k: 'gold', ang: -1.2, icon: 'gold', from: 'chisel:1' },
  { k: 'fossil', ang: -3.1, icon: 'bone', from: 'chisel:1' },
  { k: 'sorter', ang: 0.3, icon: 'sorter', from: 'pouch:2' },
  { k: 'trade', ang: 1.9, icon: 'coin', from: 'pouch:2' },
  { k: 'luck', ang: -0.62, icon: 'clover', from: 'pick:1' },
  { k: 'drill', ang: 0.62, icon: 'drill', from: 'pick:2' },
  { k: 'vacuum', ang: -0.3, icon: 'vacuum', from: 'shovel:2' },
  { k: 'pump', ang: Math.PI, icon: 'pump' }, // v67: drains the water out of the pit
  { k: 'lamp', ang: 2.64, icon: 'lamp', d0: 175 }, // v61: starts further out, in the gap between the belt and the left side
  { k: 'xray', ang: -3.1, icon: 'eye', from: 'lamp:2' }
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
  // v67: dynamite sticks are bought at the stall (the Dynamite button), not in the tree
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
  hb.hidden = !bo; hb.disabled = !buyable; hb.textContent = !buyable ? 'Not enough yet' : bo.kind === 'rank' ? `Hold for rank ${rankOf(n) + 1}: ${RANK[n.k].txt}` : 'Hold to unlock';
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
    save.lv[n.k] = n.lv; if (n.k === 'lamp' || n.k === 'xray') fogRefresh();
    if (TOOLS[n.k]) { if (!save.owned.includes(n.k)) save.owned.push(n.k); save.tool = n.k; resetPick(); }
  }
  persist(); updateHud(); buzz(40);
  // the light runs down the branch into the node, then it bursts open
  const reveal = () => { tree.fx.push({ from: treeNode(n.parent), to: n, t: 0, em: !!d.em, ru: !!d.ru }); sfx('unlockRun', 1, 0.1); treeInfo(); };
  reveal();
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
  else if (icon === 'pump') { c.lineWidth = 3; c.beginPath(); c.moveTo(0, -11); c.quadraticCurveTo(9, 1, 7, 5); c.arc(0, 5, 7, 0, Math.PI); c.quadraticCurveTo(-9, 1, 0, -11); c.closePath(); c.stroke(); c.save(); c.globalAlpha = 0.6; c.fillStyle = '#fff'; c.fillRect(-4, 2, 3, 4); c.restore(); }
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

// pick and chisel quality from the old forge mini-game (v35-v39 saves): a small lasting bonus, kept for those saves
const qualOf = k => ((save.q || {})[k === 'pick' ? 'pick' : 'chisel'] || 0);
