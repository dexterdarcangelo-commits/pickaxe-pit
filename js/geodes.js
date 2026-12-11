"use strict";
// Part of Pickaxe Pit. All js/ files share one global scope, loaded in the order index.html lists them. See CLAUDE.md.
// ---------- v41: geodes. Buy a sealed geode at the crate in the shop (or find one in the wall), crack it open with the
// pick on the bench, and see what's inside. In-game coins only, never real money. ----------
// Every geode's tier is rolled when it's set on the bench (and saved, so closing the game doesn't re-roll it). The light
// leaking out of the cracks is the tier's colour, faint at first, so each hit is a little reveal. A lucky meter fills
// with every geode below Epic; when it's full the next one is Epic or better.
const GEO_TIERS = [
  { name: 'Common', col: [214, 204, 190], hi: [255, 250, 240] },
  { name: 'Uncommon', col: [96, 226, 132], hi: [190, 255, 205] },
  { name: 'Rare', col: [80, 160, 255], hi: [185, 225, 255] },
  { name: 'Epic', col: [186, 98, 255], hi: [232, 196, 255] },
  { name: 'Legendary', col: [255, 190, 60], hi: [255, 244, 190] }];
const GEO_VAL = [8, 20, 50, 120, 300]; // what a duplicate is worth, in coins
// v42 (Dexter): one kind for now. Every geode starts Common; each of its 5 hits may push it up a tier. Hitting the
// glowing weak spot is a perfect strike, with much better odds. The lucky meter, when full, doubles every hit's odds.
const GEO_TYPES = [{ k: 'rough', name: 'Geode', price: 50, hits: 5, shell: [122, 112, 100], size: 1 }];
const GEO_PITY = 12;
const GEO_UP = { perfect: [0.42, 0.3, 0.2, 0.12], plain: [0.2, 0.12, 0.07, 0.03] }; // chance to go up a tier, by current tier
const geoUpChance = (tier, perfect, lucky) => tier >= 4 ? 0 : Math.min(0.9, (perfect ? GEO_UP.perfect : GEO_UP.plain)[tier] * (lucky ? 2 : 1));
function seeded(seed) { let a = seed >>> 0; return () => { a = (a + 0x6D2B79F5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
function withRand(seed, fn) { const old = Math.random; Math.random = seeded(seed); try { return fn(); } finally { Math.random = old; } }
// the things inside. shape picks the drawing; c = [dark, mid, light, accent]
const GEO_ITEMS = [
  { id: 'quartz', name: 'Quartz point', t: 0, shape: 'crystal', c: [[150, 156, 170], [210, 216, 228], [250, 252, 255], [255, 255, 255]] },
  { id: 'pyrite', name: "Fool's gold", t: 0, shape: 'cubes', c: [[120, 96, 40], [196, 162, 74], [240, 214, 130], [255, 244, 200]] },
  { id: 'agate', name: 'Agate slice', t: 0, shape: 'slice', c: [[150, 70, 40], [230, 140, 80], [250, 220, 180], [120, 160, 200]] },
  { id: 'jasper', name: 'Red jasper', t: 0, shape: 'pebble', c: [[110, 30, 26], [176, 56, 44], [222, 108, 86], [240, 190, 160]] },
  { id: 'amethyst', name: 'Amethyst cluster', t: 1, shape: 'crystal', c: [[84, 40, 130], [150, 86, 210], [214, 170, 255], [255, 240, 255]] },
  { id: 'ammonite', name: 'Ammonite', t: 1, shape: 'spiral', c: [[110, 80, 50], [186, 146, 100], [236, 206, 160], [255, 236, 200]] },
  { id: 'trilobite', name: 'Trilobite', t: 1, shape: 'bug', c: [[56, 50, 46], [110, 100, 90], [170, 160, 146], [210, 200, 186]] },
  { id: 'tigereye', name: "Tiger's eye", t: 1, shape: 'pebble', c: [[90, 50, 16], [170, 110, 40], [236, 186, 90], [255, 230, 160]], stripe: 1 },
  { id: 'amber', name: 'Amber with a bug', t: 2, shape: 'amber', c: [[150, 70, 10], [230, 140, 30], [255, 200, 90], [50, 26, 10]] },
  { id: 'fireopal', name: 'Fire opal', t: 2, shape: 'gem', c: [[170, 50, 20], [250, 110, 40], [255, 190, 110], [120, 255, 200]] },
  { id: 'meteorite', name: 'Meteorite', t: 2, shape: 'meteor', c: [[40, 40, 46], [84, 84, 96], [150, 156, 170], [230, 236, 250]] },
  { id: 'aquamarine', name: 'Aquamarine', t: 2, shape: 'crystal', c: [[40, 120, 150], [90, 200, 220], [180, 245, 250], [255, 255, 255]] },
  { id: 'sapphire', name: 'Star sapphire', t: 3, shape: 'cabochon', c: [[20, 30, 110], [50, 80, 200], [120, 160, 255], [255, 255, 255]] },
  { id: 'dragoneye', name: "Dragon's eye", t: 3, shape: 'eye', c: [[30, 90, 30], [80, 190, 60], [210, 250, 120], [20, 10, 6]] },
  { id: 'idol', name: 'Golden idol', t: 3, shape: 'idol', c: [[130, 86, 20], [220, 168, 50], [255, 228, 130], [60, 30, 10]] },
  { id: 'skull', name: 'Crystal skull', t: 4, shape: 'skull', c: [[110, 150, 190], [190, 225, 250], [245, 252, 255], [40, 60, 90]] },
  { id: 'phoenix', name: 'Phoenix egg', t: 4, shape: 'egg', c: [[170, 30, 10], [250, 110, 30], [255, 210, 90], [255, 250, 210]] }];
const GEO_ITEM = Object.fromEntries(GEO_ITEMS.map(it => [it.id, it]));
// skins: tier -1 is what you start with
const SKINS = {
  pick: [
    { id: 'steel', name: 'Plain steel', t: -1 },
    { id: 'bone', name: 'Bone pick', t: 1, head: [[170, 156, 128], [236, 226, 200], [140, 126, 100]] },
    { id: 'rusty', name: 'Rusty pick', t: 1, head: [[110, 60, 34], [180, 104, 60], [86, 44, 24]] },
    { id: 'copper', name: 'Copper pick', t: 2, head: [[150, 76, 36], [236, 140, 78], [120, 56, 26]] },
    { id: 'frost', name: 'Frost pick', t: 2, head: [[150, 200, 230], [235, 250, 255], [110, 160, 200]], sparkle: 1 },
    { id: 'gilded', name: 'Gilded pick', t: 3, head: [[170, 120, 30], [255, 220, 110], [140, 96, 20]], sparkle: 1, shine: 1 },
    { id: 'emerald', name: 'Emerald pick', t: 3, head: [[30, 130, 70], [120, 255, 170], [20, 100, 56]], sparkle: 1 },
    { id: 'void', name: 'Void pick', t: 4, head: [[30, 16, 50], [120, 70, 200], [16, 8, 30]], sparkle: 1, molten: 0, voidy: 1 },
    { id: 'crystal', name: 'Crystal pick', t: 3, head: [[70, 160, 215], [190, 245, 255], [50, 120, 185]], sparkle: 1 },
    { id: 'molten', name: 'Molten pick', t: 4, head: [[110, 26, 8], [255, 150, 40], [170, 44, 10]], molten: 1 },
    { id: 'glass', name: 'Clear glass pick', t: 4, head: [[150, 196, 224], [214, 240, 255], [255, 255, 255]], glass: 1, shine: 1 }],
  pouch: [
    { id: 'leather', name: 'Plain leather', t: -1 },
    { id: 'canvas', name: 'Patched canvas', t: 1, a: '#c9b98e', b: '#6e6248', cord: 'rgba(60,50,30,.6)', rope: '#8a6a3a', patches: 1 },
    { id: 'moss', name: 'Mossy pouch', t: 1, a: '#7fa05a', b: '#3a4a24', cord: 'rgba(20,30,10,.6)', rope: '#a08850' },
    { id: 'frost', name: 'Frost-wool pouch', t: 2, a: '#dff2ff', b: '#7fa8c8', cord: 'rgba(60,90,120,.5)', rope: '#ffffff', stars: 1 },
    { id: 'gold', name: 'Gold-thread pouch', t: 3, a: '#e8c060', b: '#7a4e14', cord: 'rgba(255,230,150,.55)', rope: '#fff0b0', stripes: 1 },
    { id: 'ruby', name: 'Ruby-silk pouch', t: 3, a: '#ff6a88', b: '#7a1028', cord: 'rgba(60,0,10,.6)', rope: '#ffd0a0', stripes: 1 },
    { id: 'lava', name: 'Lava-hide pouch', t: 4, a: '#4a2418', b: '#160806', cord: 'rgba(255,120,30,.8)', rope: '#ff9a40', lava: 1 },
    { id: 'velvet', name: 'Velvet pouch', t: 2, a: '#a36bd0', b: '#4a2470', cord: 'rgba(28,8,40,.7)', rope: '#e6c46a' },
    { id: 'dragon', name: 'Dragon-hide pouch', t: 3, a: '#68c46e', b: '#1d5229', cord: 'rgba(8,30,12,.75)', rope: '#d9b25a', scales: 1 },
    { id: 'starry', name: 'Starry-night pouch', t: 4, a: '#4a5ab8', b: '#0f1338', cord: 'rgba(160,190,255,.35)', rope: '#ffe08a', stars: 1 }]
};
const skinOf = (slot, id) => SKINS[slot].find(s => s.id === id);
function geoSave() {
  const G = save.geo = Object.assign({ stock: {}, items: {}, skins: [], pick: 'steel', pouch: 'leather', pity: 0, cracked: 0, free: '', cur: null }, save.geo || {});
  for (const T of GEO_TYPES) G.stock[T.k] = G.stock[T.k] || 0;
  for (const k of ['crystal', 'ancient']) if (G.stock[k]) { G.stock.rough += G.stock[k]; delete G.stock[k]; } // v42: one kind now
  if (G.cur && (G.cur.k !== 'rough' || !G.cur.rolls)) { G.stock.rough++; G.cur = null; } // an old-style geode left on the bench goes back in the crate
  return G;
}
geoSave();
const pickSkin = () => { const s = skinOf('pick', save.geo.pick); return s && s.head ? s : null; };
const pouchSkin = () => { const s = skinOf('pouch', save.geo.pouch); return s && s.a ? s : null; };
const todayKey = () => { const d = new Date(); return `${d.getFullYear()}-${d.getMonth() + 1}-${d.getDate()}`; };
const geoFreeReady = () => save.geo.free !== todayKey();
const geoStock = () => GEO_TYPES.reduce((a, T) => a + (save.geo.stock[T.k] || 0), 0);

// ---- rolling ----
const pickOne = a => a[Math.random() * a.length | 0];
function geoPickItem(t) {
  const pool = GEO_ITEMS.filter(it => it.t === t), fresh = pool.filter(it => !save.geo.items[it.id]);
  return (fresh.length && Math.random() < 0.7 ? pickOne(fresh) : pickOne(pool)).id;
}
const skinKey = (slot, id) => slot + ':' + id, hasSkin = (slot, s) => s.t < 0 || save.geo.skins.includes(skinKey(slot, s.id)) || (slot === 'pick' ? ['copper', 'crystal', 'molten'] : ['velvet', 'dragon', 'starry']).includes(s.id) && save.geo.skins.includes(s.id);
function geoPickSkin(t) {
  const pool = [...SKINS.pick.map(s => ['pick', s]), ...SKINS.pouch.map(s => ['pouch', s])].filter(([sl, s]) => s.t === t && !hasSkin(sl, s));
  return pool.length ? pickOne(pool) : null;
}
function geoReward(T, t) {
  const p = T.price, r = Math.random(), coins = (a, b) => ({ kind: 'coins', n: Math.round(p * rnd(a, b)) });
  if (t === 0) return r < 0.55 ? coins(0.4, 0.9) : { kind: 'item', id: geoPickItem(0) };
  if (t === 1) { if (r < 0.3) return coins(1.1, 1.8); if (r < 0.45) return { kind: 'gems', em: 1, ru: 0, n: 0 }; if (r < 0.62) { const sk = geoPickSkin(1); if (sk) return { kind: 'skin', slot: sk[0], id: sk[1].id }; } return { kind: 'item', id: geoPickItem(1) }; }
  if (t === 2) {
    if (r < 0.25) return Math.random() < 0.5 ? { kind: 'gems', em: 2, ru: 0, n: 0 } : { kind: 'gems', em: 0, ru: 1, n: 0 };
    if (r < 0.45) { const miss = PIECES.filter(P => !save.bones[P.id]); if (miss.length) return { kind: 'bone', id: pickOne(miss).id }; return coins(2, 3); }
    if (r < 0.8) return { kind: 'item', id: geoPickItem(2) };
  }
  if (t === 3 && r < 0.25) return { kind: 'gems', em: 0, ru: 1 + (Math.random() < 0.4 ? 1 : 0), n: Math.round(p * 3) };
  if (t === 4 && r < 0.3) return { kind: 'gems', em: 2, ru: 3, n: Math.round(p * 10), jackpot: 1 };
  if (t === 2 || r < 0.58) { const s = geoPickSkin(t); if (s) return { kind: 'skin', slot: s[0], id: s[1].id }; }
  return { kind: 'item', id: geoPickItem(t) };
}
// what you get, banked: returns the words for the reveal
function geoGrant(R, t) {
  const G = save.geo; let title = '', sub = '', isNew = false;
  if (R.kind === 'coins') { save.coins += R.n; title = `${R.n} coins`; sub = 'A geode full of old coins.'; }
  else if (R.kind === 'gems') {
    save.coins += R.n || 0; save.emeralds = (save.emeralds || 0) + R.em; save.rubies = (save.rubies || 0) + R.ru;
    const g = [R.em ? `${R.em} emerald${R.em > 1 ? 's' : ''}` : '', R.ru ? `${R.ru} rub${R.ru > 1 ? 'ies' : 'y'}` : ''].filter(Boolean).join(' and ');
    title = R.jackpot ? 'JACKPOT!' : g; sub = R.n ? `${g} and ${R.n} coins` : 'Kept safe for the big upgrades.';
  } else if (R.kind === 'item') {
    const it = GEO_ITEM[R.id], had = G.items[R.id] || 0; G.items[R.id] = had + 1; title = it.name;
    if (had) { save.coins += GEO_VAL[t]; sub = `Duplicate (you have ${had + 1}): +${GEO_VAL[t]} coins`; }
    else { isNew = true; sub = `New find! ${GEO_ITEMS.filter(i => G.items[i.id]).length} of ${GEO_ITEMS.length} in your collection`; }
  } else if (R.kind === 'skin') {
    const s = skinOf(R.slot, R.id); title = s.name;
    if (hasSkin(R.slot, s)) { save.coins += GEO_VAL[t] * 2; sub = `Already yours: +${GEO_VAL[t] * 2} coins`; }
    else { G.skins.push(skinKey(R.slot, R.id)); G[R.slot] = R.id; isNew = true; sub = `New ${R.slot} skin, equipped! Change it in the collection.`; }
  } else if (R.kind === 'bone') {
    const P = PIECE_BY[R.id], res = bankPiece(P, rnd(0.75, 1), '1'.repeat(P.n), depth);
    title = pieceLabel(P); sub = res.complete ? `${P.sp.name} complete! The museum gave you ${rewardText(P.sp.reward)}` : `A skeleton piece, off to the museum: +${res.fee} coins`; isNew = res.isNew;
  }
  persist(); updateHud();
  return { title, sub, isNew };
}

// ---- the bench screen ----
const gd = { open: false, cv: null, ctx: null, W: 0, H: 0, dpr: 1, t: 0, cur: null, fx: [], chunks: [], view: 'bench', flash: 0, shake: 0, msg: null, sel: null, raf: 0, swing: null };
function geoOpen() {
  if (!gd.cv) {
    gd.cv = document.getElementById('geoCv'); gd.ctx = gd.cv.getContext('2d');
    gd.cv.addEventListener('pointerdown', geoDown);
    document.getElementById('geoX').addEventListener('click', geoClose);
    document.getElementById('geoBook').addEventListener('click', () => { gd.view = gd.view === 'book' ? 'bench' : 'book'; gd.sel = null; sfx('click', 1, 0.05); geoUi(); });
  }
  document.getElementById('geo').hidden = false; setStyle(beltEl, 'display', 'none'); geoResize();
  Object.assign(gd, { open: true, t: 0, fx: [], chunks: [], view: 'bench', flash: 0, shake: 0, msg: null, sel: null, swing: null });
  if (geoFreeReady()) { save.geo.free = todayKey(); save.geo.stock.rough++; persist(); gd.msg = { text: 'Free geode of the day!', t: 0, col: '#ffe08a' }; setTimeout(() => sfx('buy', 1, 0.1), 150); }
  // a geode left on the bench last time is still there, as it was
  const c = save.geo.cur; gd.cur = c ? geoMake(GEO_TYPES.find(T => T.k === c.k) || GEO_TYPES[0], c) : null;
  if (!gd.cur) geoNext();
  sfx('click', 1, 0.05);
  cancelAnimationFrame(gd.raf); let last = performance.now();
  const loop = now => { if (!gd.open) return; const dt = Math.min(0.033, (now - last) / 1000); last = now; geoStep(dt); geoDraw(); gd.raf = requestAnimationFrame(loop); };
  gd.raf = requestAnimationFrame(loop); geoUi();
}
function geoClose() { gd.open = false; cancelAnimationFrame(gd.raf); document.getElementById('geo').hidden = true; sfx('click', 1, 0.05); }
function geoResize() { const r = gd.cv.getBoundingClientRect(), dpr = Math.min(2, window.devicePixelRatio || 1); gd.cv.width = Math.max(1, r.width * dpr | 0); gd.cv.height = Math.max(1, r.height * dpr | 0); gd.dpr = dpr; gd.W = r.width; gd.H = r.height; gd.bg = null; }
function geoUi() {
  const G = save.geo;
  document.getElementById('geoSum').innerHTML = `<span class="coin"></span>${save.coins}<span class="gemi em"></span>${save.emeralds || 0}<span class="gemi ru"></span>${save.rubies || 0} &nbsp;·&nbsp; ${G.cracked} cracked`;
  document.getElementById('geoBook').textContent = gd.view === 'book' ? 'Back to the bench' : `Collection ${GEO_ITEMS.filter(i => G.items[i.id]).length}/${GEO_ITEMS.length}`;
}
// layout: the bench on the left two thirds, the crate of geodes to buy down the right
function geoLayout() {
  const W2 = gd.W, H2 = gd.H, rx0 = W2 - Math.min(230, W2 * 0.3) - 12, top = 62, bot = H2 - 12;
  const ch = Math.min(190, (bot - top - 16) / Math.max(1, GEO_TYPES.length));
  return { cx: rx0 * 0.5 + 10, cy: H2 * 0.56, R: Math.min(rx0 * 0.22, H2 * 0.25), rx0, rx1: W2 - 12, cards: GEO_TYPES.map((T, k) => ({ T, x0: rx0, x1: W2 - 12, y0: top + k * (ch + 8), y1: top + k * (ch + 8) + ch })), benchY: H2 * 0.56 + Math.min(rx0 * 0.22, H2 * 0.25) * 0.92 };
}
// a geode on the bench: its lumpy outline, pits, where it'll split, and what's inside
function geoMake(T, saved) {
  // what each hit will roll, and what the prize roll will be, are fixed now and saved: closing the game re-rolls nothing.
  // How well you strike decides whether a hit's roll is enough to go up.
  const seedN = saved ? saved.seed : Math.random() * 1000 | 0, tier = saved ? saved.tier : 0;
  const lucky = saved ? !!saved.lucky : save.geo.pity >= GEO_PITY - 1;
  if (!saved) { const rolls = []; for (let i = 0; i < T.hits; i++) rolls.push(+Math.random().toFixed(4)); save.geo.cur = { k: T.k, tier: 0, seed: seedN, hits: 0, rolls, rs: Math.random() * 1e9 | 0, lucky, perfect: 0, log: [] }; persist(); }
  const reward = null;
  const lump = []; for (let k = 0; k < 24; k++) lump.push(0.9 + hash(seedN, k) * 0.14);
  const cut = []; for (let k = 0; k < 40; k++) cut.push((hash(seedN + 7, k) - 0.5) * 0.16);
  const hits = saved ? saved.hits || 0 : 0;
  const done = saved && hits >= T.hits, rw = done ? withRand(saved.rs || 1, () => geoReward(T, tier)) : null;
  // v49: every strike is kept (where, and if perfect) so the cracked shell is rebuilt exactly on reopening.
  // A geode saved before v49 has hits but no record of where: it gets that many strikes round the rim.
  let log = saved ? saved.log : null;
  if (saved && !log) { log = saved.log = []; for (let k = 0; k < hits; k++) { const a = hash(seedN, k + 50) * Math.PI * 2; log.push([+(Math.cos(a) * 0.62).toFixed(3), +(Math.sin(a) * 0.58).toFixed(3), 0]); } }
  return { T, tier, reward: rw, seed: seedN, lump, cut, hits, lucky, log: log || [], cracks: [], glow: hits ? 0.25 + 0.75 * hits / T.hits : 0, phase: done ? 'tense' : 'whole', pt: 0, drop: saved ? 0 : 1, pop: 0, wob: 0, res: null, spot: null, up: 0 };
}
function geoNext(prefer) {
  const G = save.geo; G.cur = null;
  const T = (prefer && G.stock[prefer.k] > 0) ? prefer : GEO_TYPES.find(T => G.stock[T.k] > 0);
  if (!T) { gd.cur = null; persist(); geoUi(); return; }
  G.stock[T.k]--; gd.cur = geoMake(T); sfx('plant', 1, 0.05); geoUi();
}
function geoBuy(T) {
  const G = save.geo;
  if (save.coins < T.price) { sfx('clang', 0.15, 0.2); gd.msg = { text: `Not enough coins: ${T.name} costs ${T.price}`, t: 0, col: '#ff9a8a' }; return; }
  save.coins -= T.price; G.stock[T.k]++; persist(); updateHud(); sfx('buy', 1, 0.05); buzz(15);
  const L = geoLayout(), c = L.cards.find(c => c.T === T);
  for (let n = 0; n < 10; n++) gd.fx.push({ x: (c.x0 + c.x1) / 2, y: c.y0 + 30, vx: (Math.random() - 0.5) * 200, vy: -100 - Math.random() * 160, g: 500, t: 0, life: 0.7, col: '#ffd36a', s: 3 });
  if (!gd.cur || gd.cur.phase === 'gone') geoNext(T);
  geoUi();
}
// ---- input ----
function geoPt(e) { const r = gd.cv.getBoundingClientRect(); return { x: e.clientX - r.left, y: e.clientY - r.top }; }
function geoDown(e) {
  const p = geoPt(e), L = geoLayout(); e.preventDefault(); audioInit();
  if (gd.view === 'book') { geoBookTap(p); return; }
  for (const c of L.cards) if (p.x > c.x0 && p.x < c.x1 && p.y > c.y0 && p.y < c.y1) {
    // the card's lower half is its Buy button; the top half sets one you own on the bench
    const own = save.geo.stock[c.T.k];
    if (p.y < (c.y0 + c.y1) / 2 && own > 0 && (!gd.cur || gd.cur.phase === 'gone')) { geoNext(c.T); return; }
    geoBuy(c.T); return;
  }
  const g = gd.cur; if (!g) return;
  if (g.phase === 'reveal' && g.pt > 0.7) { geoCollect(); return; }
  if (g.phase !== 'whole' || g.drop > 0.2) return;
  const d = Math.hypot(p.x - L.cx, p.y - L.cy); if (d > L.R * g.T.size * 1.25) return;
  geoHit(p.x, p.y, L);
}
// the weak spot: a glowing fleck on the shell that shrinks away, then shows up somewhere else
function geoShellOf(g, L) { const R = L.R * g.T.size; if (!g.S || Math.abs(g.S.R - R) > 0.5) geoShellInit(g, R); return g.S; }
function geoNewSpot(g, L) {
  const R = L.R * g.T.size, S = geoShellOf(g, L); let a = 0, d = 0;
  for (let tries = 0; tries < 24; tries++) { // v49: on a bit of shell that's still there
    a = Math.random() * Math.PI * 2; d = R * rnd(0.4, 0.78); const i = Math.round(Math.cos(a) * d / GSP) + S.n, j = Math.round(Math.sin(a) * d * 0.94 / GSP) + S.n;
    if (S.alive[j * S.N + i] && !S.crack[j * S.N + i]) break; }
  g.spot = { x: L.cx + Math.cos(a) * d, y: L.cy + Math.sin(a) * d * 0.94, t: 0, life: 1.9 - g.hits * 0.12 };
}
const geoSpotR = sp => Math.max(9, 24 * (1 - sp.t / sp.life) + 6);
function geoHit(x, y, L) {
  const g = gd.cur, R = L.R * g.T.size, need = g.T.hits, C = save.geo.cur;
  const sp = g.spot, perfect = !!sp && Math.hypot(x - sp.x, y - sp.y) < geoSpotR(sp) + 6;
  const roll = C && C.rolls ? C.rolls[g.hits] : Math.random(), up = roll < geoUpChance(g.tier, perfect, g.lucky);
  g.hits++; if (C) { C.hits = g.hits; if (perfect) C.perfect++; }
  if (perfect) { x = sp.x; y = sp.y; }
  const k = g.hits / need, a = Math.atan2(y - L.cy, x - L.cx), r0 = Math.min(R * 0.9, Math.hypot(x - L.cx, y - L.cy)), hx = L.cx + Math.cos(a) * r0, hy = L.cy + Math.sin(a) * r0;
  gd.swing = { x: hx, y: hy, t: 0 };
  // v49: the shell grid takes the strike: a crater, cracks that run until they meet something, loose pieces fall
  geoShellOf(g, L); const ux = (hx - L.cx) / R, uy = (hy - L.cy) / R;
  g.log.push([+ux.toFixed(3), +uy.toFixed(3), perfect ? 1 : 0]); if (C) C.log = g.log;
  geoShellHit(g, ux, uy, perfect, g.hits - 1, true, L);
  const sc = g.T.shell;
  for (let n = 0; n < 10 + g.hits * 3; n++) gd.fx.push({ x: hx, y: hy, vx: Math.cos(a) * rnd(60, 260) + (Math.random() - 0.5) * 200, vy: -rnd(120, 360), g: 900, t: 0, life: rnd(0.5, 1), col: rgb(mixc(sc, [200, 190, 170], Math.random() * 0.5)), s: Math.random() < 0.3 ? 6 : 3 });
  for (let n = 0; n < 5; n++) gd.fx.push({ x: hx, y: hy, vx: (Math.random() - 0.5) * 80, vy: -20 - Math.random() * 40, t: 0, life: 0.9, smoke: 1, r: 8 + Math.random() * 8 });
  if (perfect) { for (let n = 0; n < 16; n++) { const aa = Math.random() * Math.PI * 2; gd.fx.push({ x: hx, y: hy, vx: Math.cos(aa) * 260, vy: Math.sin(aa) * 260, g: 200, t: 0, life: 0.5, col: '#fff6d0', s: 3, glow: 1 }); } gd.streak = (gd.streak || 0) + 1; gd.tag = { text: gd.streak > 1 ? `PERFECT x${gd.streak}!` : 'PERFECT!', x: hx, y: hy - 26, t: 0, col: gd.streak > 2 ? '#ffd36a' : '#fff2c0', big: 1 + Math.min(4, gd.streak) * 0.12 }; sfx('perfect', gd.streak, 0.03); }
  else gd.streak = 0;
  gd.freeze = perfect ? 0.085 : 0.045; // a beat of hit-stop: the world holds still for a few frames as the pick lands
  gd.shake = Math.min(14, (perfect ? 7 : 4) + g.hits * 1.5); buzz((perfect ? 30 : 16) + g.hits * 6);
  sfx('geoHit', k, 0.02);
  if (up) { // up a tier: the light through the cracks turns the new colour with a burst
    g.tier++; if (C) C.tier = g.tier; g.up = 1; g.cache = {}; const T2 = GEO_TIERS[g.tier];
    gd.flash = 0.25 + g.tier * 0.08; gd.flashCol = T2.hi;
    for (let n = 0; n < 20 + g.tier * 8; n++) { const aa = Math.random() * Math.PI * 2, v = rnd(120, 380); gd.fx.push({ x: L.cx + Math.cos(aa) * R * 0.5, y: L.cy + Math.sin(aa) * R * 0.5, vx: Math.cos(aa) * v, vy: Math.sin(aa) * v - 60, g: 200, t: 0, life: 0.8, col: rgb(Math.random() < 0.5 ? T2.hi : T2.col), s: 3, glow: 1 }); }
    gd.tier = { text: `${T2.name.toUpperCase()}!`, t: 0, col: `rgb(${T2.hi})` };
    setTimeout(() => sfx('tierUp', g.tier, 0.05), 60); buzz(40 + g.tier * 15);
  }
  g.glow = 0.25 + 0.75 * k; g.pop = 1; persist();
  if (g.hits >= need) { g.phase = 'tense'; g.pt = 0; g.spot = null; g.reward = withRand(C ? C.rs : 1, () => geoReward(g.T, g.tier)); if (g.tier >= 2) sfx('geoTense', g.tier, 0.1); }
  else geoNewSpot(g, L);
}
function geoCollect() {
  const g = gd.cur, L = geoLayout(); if (!g || g.phase !== 'reveal') return;
  g.phase = 'gone'; g.pt = 0;
  const R = g.reward, toBook = R.kind === 'item' || R.kind === 'skin';
  gd.fly = { x: L.cx, y: L.cy - L.R * 0.25, tx: toBook ? 90 : 60, ty: 30, t: 0, id: R, tier: g.tier };
  sfx('pouchIn', 1, 0.05); buzz(10);
  setTimeout(() => { if (gd.open && gd.cur === g) geoNext(g.T); }, 420);
}
// ---- simulation ----
function geoStep(dt) {
  if (gd.freeze > 0) { gd.freeze -= dt; gd.t += dt * 0.2; return; } // v45: hit-stop
  gd.t += dt; gd.flash = Math.max(0, gd.flash - dt * 2.5); gd.shake *= Math.pow(0.001, dt);
  if (gd.msg) { gd.msg.t += dt; if (gd.msg.t > 2.6) gd.msg = null; }
  if (gd.tag) { gd.tag.t += dt; gd.tag.y -= dt * 30; if (gd.tag.t > 0.8) gd.tag = null; }
  if (gd.tier) { gd.tier.t += dt; if (gd.tier.t > 1.2) gd.tier = null; }
  if (gd.swing) { gd.swing.t += dt; if (gd.swing.t > 0.25) gd.swing = null; }
  if (gd.fly) { gd.fly.t += dt; if (gd.fly.t > 0.5) gd.fly = null; }
  const g = gd.cur, L = geoLayout();
  if (g) {
    g.pt += dt; g.drop = Math.max(0, g.drop - dt * 3); g.pop = Math.max(0, g.pop - dt * 5);
    for (const c of g.cracks) c.t = Math.min(1, c.t + dt * 10);
    g.up = Math.max(0, g.up - dt * 1.5);
    if (g.phase === 'whole' && g.drop === 0) { if (!g.spot) geoNewSpot(g, L); else if ((g.spot.t += dt) > g.spot.life) geoNewSpot(g, L); }
    if (g.phase === 'tense') { // the last hit: it trembles and light leaks out, longer the better it is
      g.wob = Math.min(1, g.pt * 3); gd.shake = Math.max(gd.shake, 1 + g.tier * 1.2);
      if (Math.random() < 0.3 + g.tier * 0.12) { const T2 = GEO_TIERS[g.tier], a = Math.random() * Math.PI * 2; gd.fx.push({ x: L.cx + Math.cos(a) * L.R * 0.7, y: L.cy + Math.sin(a) * L.R * 0.7, vx: Math.cos(a) * 160, vy: Math.sin(a) * 160 - 60, g: 0, t: 0, life: 0.5, col: rgb(T2.hi), s: 3, glow: 1 }); }
      if (g.pt > [0.12, 0.25, 0.45, 0.7, 1.0][g.tier]) geoSplit(g, L);
    } else if (g.phase === 'split') { if (g.pt > 0.42) { g.phase = 'reveal'; g.pt = 0; } }
  }
  geoChunksStep(dt, L);
  for (let k = gd.fx.length - 1; k >= 0; k--) { const f = gd.fx[k]; f.t += dt; f.x += f.vx * dt; f.y += f.vy * dt; f.vy += (f.g || 0) * dt; if (f.smoke) { f.vx *= 0.96; f.vy -= 10 * dt; }
    if (f.floor && f.y > L.benchY && f.vy > 0) { f.y = L.benchY; f.vy *= -0.35; f.vx *= 0.6; if (Math.abs(f.vy) > 60 && (f.coin || f.chunk)) sfx('tink', f.chunk ? 0.25 : 0.5, 0.03); }
    if (f.t > f.life) gd.fx.splice(k, 1); }
}
function geoSplit(g, L) {
  g.phase = 'split'; g.pt = 0; g.res = geoGrant(g.reward, g.tier); save.geo.cur = null; save.geo.cracked++;
  geoShellOf(g, L); geoShellShatter(g, true, L);
  save.geo.pity = g.tier >= 3 ? 0 : save.geo.pity + 1; persist(); geoUi();
  const T2 = GEO_TIERS[g.tier]; gd.flash = 0.5 + g.tier * 0.15; gd.flashCol = null; gd.shake = 8 + g.tier * 3;
  sfx('geoOpen', g.tier, 0.1); buzz(40 + g.tier * 25);
  for (let n = 0; n < 30 + g.tier * 25; n++) { const a = Math.random() * Math.PI * 2, v = rnd(150, 520 + g.tier * 80); gd.fx.push({ x: L.cx, y: L.cy, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 120, g: 380, t: 0, life: rnd(0.7, 1.4 + g.tier * 0.2), col: rgb(Math.random() < 0.5 ? T2.hi : T2.col), s: Math.random() < 0.3 ? 6 : 3, glow: 1 }); }
  for (let n = 0; n < 14; n++) gd.fx.push({ x: L.cx + (Math.random() - 0.5) * L.R, y: L.cy + (Math.random() - 0.5) * L.R * 0.5, vx: (Math.random() - 0.5) * 120, vy: -30 - Math.random() * 60, t: 0, life: 1.3, smoke: 1, r: 12 + Math.random() * 14 });
  const R = g.reward, nc = R.kind === 'coins' || R.n ? Math.min(46, 10 + Math.round((R.n || 0) / 12)) : 0;
  for (let n = 0; n < nc; n++) setTimeout(() => { if (!gd.open) return; gd.fx.push({ x: L.cx + (Math.random() - 0.5) * 20, y: L.cy - 10, vx: (Math.random() - 0.5) * 420, vy: -rnd(260, 560), g: 1100, t: 0, life: 2.2, coin: 1, floor: 1, s: 6, col: '#ffd36a', ph: Math.random() * 6 }); }, 120 + n * 18);
  if (nc) setTimeout(() => sfx('sell', Math.min(30, nc), 0.1), 260);
  if (g.res.isNew) setTimeout(() => sfx('geoNew', g.tier, 0.1), 520);
}
// ---- drawing ----
const GSP = 2; // v49: screen px per art pixel, the same 2 px as the mine (was 3)
function geoPaintBg() {
  const W2 = gd.W, H2 = gd.H, cv = gd.bg || (gd.bg = document.createElement('canvas')), L = geoLayout();
  cv.width = Math.ceil(W2 / GSP); cv.height = Math.ceil(H2 / GSP); const c = cv.getContext('2d');
  const px = (x, y, col) => { c.fillStyle = col; c.fillRect(x, y, 1, 1); };
  for (let y = 0; y < cv.height; y++) for (let x = 0; x < cv.width; x++) { // cave wall, warm and dim
    const n = vnoise(x * 0.08, y * 0.08) * 0.7 + hash(x >> 1, y >> 1) * 0.3, e = vnoise(x * 0.08 + 0.25, y * 0.08 - 0.25) - vnoise(x * 0.08, y * 0.08);
    const v = 22 + n * 18 + e * 30; px(x, y, `rgb(${v + 8 | 0},${v * 0.8 | 0},${v * 0.7 | 0})`);
  }
  // the workbench: a thick plank top and a leather pad the geode sits on
  const by = Math.round(L.benchY / GSP), bx0 = Math.round(16 / GSP), bx1 = Math.round((L.rx0 - 12) / GSP);
  for (let y = by; y < cv.height; y++) for (let x = bx0; x < bx1; x++) {
    const pk = Math.floor((x - bx0) / 30), g = (vnoise(x * 0.3, y * 0.05 + pk * 7) - 0.5) * 22 + (hash(x, y) - 0.5) * 6, top = y - by;
    const col = top === 0 ? [196, 140, 86] : top < 3 ? [160 + g, 110 + g * 0.8, 64 + g * 0.5] : (x - bx0) % 30 === 0 ? [60, 36, 18] : [120 + g, 80 + g * 0.75, 46 + g * 0.45];
    px(x, y, rgb(top > 6 ? mixc(col, [20, 12, 8], Math.min(0.6, (top - 6) * 0.04)) : col));
  }
  const pcx = Math.round(L.cx / GSP), pw = Math.round(L.R * 1.2 / GSP);
  for (let y = by - 2; y < by + 3; y++) for (let x = pcx - pw; x < pcx + pw; x++) { const e = Math.abs(x - pcx) / pw; if (e > 1 - (y - by + 2) * 0.02) continue; px(x, y, rgb(y === by - 2 ? [150, 70, 50] : [110 + (hash(x, y) - 0.5) * 10, 46, 34])); }
  // tools hung on the wall: a little pick and a brush, just for looks
  c.fillStyle = 'rgba(0,0,0,.25)'; c.fillRect(bx0 + 6, Math.round(H2 * 0.18 / GSP), 1, 18);
}
