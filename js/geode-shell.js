"use strict";
// Part of Pickaxe Pit. All js/ files share one global scope, loaded in the order index.html lists them. See CLAUDE.md.
// ---------- v49: the geode shell as a grid of 2 px cells ----------
// Dexter: "more simulated or dynamic rather than just breaking in half and losing progress". The shell is now a grid
// of pixel cells. A strike knocks out a little crater and sends cracks running cell by cell from it; a crack that
// meets another crack (or the rim, or a hole) joins it, and any piece of shell that ends up cut off from the main body
// breaks away and tumbles onto the bench, so the crystal inside shows through more with every hit. Nothing resets:
// the last hit cracks whatever's left into pieces that fall away and the open geode stays on the bench with the find
// in its hollow. Every strike is saved (where it landed, and if it was perfect) and replayed with the same random
// numbers when the bench opens again, so a half-cracked geode comes back exactly as you left it.
// v56 (Dexter: the rim had "jagged arcs protruding or just dipping down"): the outline's 24 bumps were used as flat
// steps, so each 15 degree slice had its own radius with a cliff between slices. Now it eases smoothly from bump to bump.
function geoLumpAt(g, a) { const u = ((a + Math.PI) / (Math.PI * 2)) * 24, k = Math.floor(u) % 24, f = u - Math.floor(u), e = f * f * (3 - 2 * f);
  return g.lump[k] * (1 - e) + g.lump[(k + 1) % 24] * e; }
function geoShellInit(g, R) {
  const n = Math.ceil(R / GSP), N = 2 * n + 1, sc = g.T.shell, dark = mixc(sc, [18, 14, 14], 0.62), light = mixc(sc, [246, 236, 218], 0.42);
  const S = { n, N, R, alive: new Uint8Array(N * N), crack: new Uint8Array(N * N), inside: new Uint8Array(N * N), rr: new Float32Array(N * N), ang: new Float32Array(N * N),
    shell: new Uint8ClampedArray(N * N * 3), face: new Uint8ClampedArray(N * N * 3), faceTier: -1, born: new Float32Array(N * N), cv: null, img: null, glowCv: null, dirty: true, anim: 0, total: 0 };
  for (let y = -n; y <= n; y++) for (let x = -n; x <= n; x++) {
    const a = Math.atan2(y, x), j = geoLumpAt(g, a), r = Math.hypot(x, y / 0.94) / (n * j), i = (y + n) * N + x + n;
    if (r > 1) continue;
    S.inside[i] = 1; S.alive[i] = 1; S.rr[i] = r; S.ang[i] = a; S.total++;
    // a lumpy ball lit from the top left in five flat steps, pitted, with a dark rim
    const nx = x / (n * j), ny = y / (n * j), nz = Math.sqrt(Math.max(0, 1 - r * r)), bump = (vnoise(x * 0.12 + g.seed, y * 0.12) - 0.5) * 0.5;
    let sh = clamp(-0.5 * nx - 0.6 * ny + 0.62 * nz + bump, 0, 1); sh = Math.round(sh * 4) / 4;
    let col = mixc(dark, light, sh);
    const pit = vnoise(x * 0.2 + 40 + g.seed, y * 0.2); if (pit > 0.7) col = mixc(col, [16, 12, 12], 0.4); else if (pit > 0.66) col = mixc(col, [255, 245, 230], 0.12);
    if (hash(x + g.seed, y) > 0.975) col = mixc(col, [0, 0, 0], 0.25);
    if (r > 0.95) col = mixc(col, [14, 10, 8], 0.6);
    S.shell[i * 3] = col[0]; S.shell[i * 3 + 1] = col[1]; S.shell[i * 3 + 2] = col[2];
  }
  g.S = S; geoShellFace(g);
  // replay every strike so far, quietly
  const log = g.log || [];
  for (let k = 0; k < log.length; k++) geoShellHit(g, log[k][0], log[k][1], !!log[k][2], k, false);
  if (g.phase !== 'whole') geoShellShatter(g, false);
  S.anim = 0; S.dirty = true;
  return S;
}
// what you see where the shell has gone: the broken edge of the rind, a pale band, then the inside.
// v56 (Dexter: "make the inside different than just a row of spikes"): each geode has one of five insides, picked from
// its seed (so a saved geode keeps its look): a ring of crystal points, a few long "cathedral" crystals, banded agate
// with a tiny hollow, a druzy lining of glittering facets round a hollow, or a water-line geode (flat agate layers
// settled in the bottom, crystals above).
const GEO_INSIDES = ['spikes', 'cathedral', 'agate', 'druzy', 'waterline'];
const geoInside = g => g.insideK || GEO_INSIDES[Math.floor(seeded((g.seed + 11) * 48271)() * GEO_INSIDES.length)];
function geoShellFace(g) {
  const S = g.S, T2 = GEO_TIERS[g.tier], sc = g.T.shell, n = S.n, N = S.N; S.faceTier = g.tier;
  const kind = geoInside(g), rng = seeded((g.seed + 17) * 69069), HOLE = mixc(T2.col, [10, 6, 14], 0.86), HOLE2 = mixc(T2.col, [10, 6, 14], 0.74);
  const teeth = kind === 'cathedral' ? 9 + (rng() * 5 | 0) : 18 + (rng() * 16 | 0) + g.tier * 3;
  const tip0 = kind === 'cathedral' ? 0.08 : 0.22 + rng() * 0.12, jag = kind === 'cathedral' ? 0.35 : 0.2;
  // spikes: a ring of points running in to the hollow (lit on one face, shaded on the other)
  const spike = (r, a, x, y, inner) => {
    const u = (a + Math.PI) / (Math.PI * 2) * teeth, f = u % 1, id = Math.floor(u);
    const tip = tip0 + jag * Math.abs(f - 0.5) * 2 + hash(id, g.seed) * 0.12;
    if (r < tip) return r < tip * 0.7 ? HOLE : HOLE2;
    const k = (r - tip) / (inner - tip); let col = mixc(T2.hi, T2.col, Math.min(1, k * 1.3));
    col = f < 0.5 ? mixc(col, [255, 255, 255], 0.16) : mixc(col, [0, 0, 0], 0.2);
    if (hash(x * 3 + g.seed, y * 5) > 0.97) col = [255, 255, 255];
    return col;
  };
  // agate bands: rings that follow the outline, wobbling, in the tier's colours with milky and dark lines between
  const wob = rng() * 9, nb = 7 + (rng() * 5 | 0);
  const band = v => { const b = ((v % 1) + 1) % 1, t = b * nb, k = Math.floor(t), e = t - k;
    if (e < 0.12) return mixc(T2.hi, [255, 255, 255], 0.5);
    return [mixc(T2.col, [20, 12, 24], 0.35), T2.col, mixc(T2.col, T2.hi, 0.5), mixc(T2.col, [20, 12, 24], 0.15), T2.hi][k % 5]; };
  // druzy: facets round seeds scattered in the lining
  const facets = []; if (kind === 'druzy') for (let t = 0; t < 70; t++) { const a = rng() * Math.PI * 2, r = 0.36 + rng() * 0.42; facets.push([Math.cos(a) * r * n, Math.sin(a) * r * n * 0.94, rng()]); }
  const wl = n * (0.02 + rng() * 0.3); // the water line, in cells below the centre
  for (let i = 0; i < N * N; i++) {
    if (!S.inside[i]) continue;
    const r = S.rr[i], a = S.ang[i], x = i % N - n, y = (i / N | 0) - n; let col;
    if (r > 0.86) col = mixc(mixc(sc, [255, 245, 230], 0.25), [20, 16, 14], r > 0.97 ? 0.55 : 0.1 + (hash(x >> 1, (y >> 1) + g.seed) - 0.5) * 0.2);
    else if (r > 0.78) col = mixc(T2.hi, r > 0.82 ? [255, 255, 255] : T2.col, 0.4);
    else if (kind === 'agate') {
      if (r < 0.14 + 0.05 * Math.sin(a * 3 + wob)) col = hash(x * 7 + g.seed, y * 3) > 0.8 ? mixc(T2.hi, [255, 255, 255], 0.6) : HOLE2; // a tiny crystal-lined hollow
      else col = band(r * 1.0 + 0.035 * Math.sin(a * 5 + wob) + 0.02 * Math.sin(a * 11 + wob * 2) + (vnoise(x * 0.15 + g.seed, y * 0.15) - 0.5) * 0.06);
    } else if (kind === 'druzy') {
      if (r < 0.33 + 0.05 * Math.sin(a * 4 + wob)) col = r < 0.26 ? HOLE : HOLE2;
      else { let b = null, bd = 1e9, b2 = 1e9; for (const f of facets) { const d = (x - f[0]) ** 2 + (y - f[1]) ** 2; if (d < bd) { b2 = bd; bd = d; b = f; } else if (d < b2) b2 = d; }
        const dx = x - b[0], dy = y - b[1], lit = (-dx * 0.6 - dy * 0.8) / (Math.sqrt(bd) + 0.01);
        col = mixc(T2.col, T2.hi, 0.35 + b[2] * 0.3); col = lit > 0.25 ? mixc(col, [255, 255, 255], 0.28) : lit < -0.25 ? mixc(col, [0, 0, 0], 0.28) : col;
        if (Math.sqrt(b2) - Math.sqrt(bd) < 0.9) col = mixc(col, [0, 0, 0], 0.35); // the seams between crystals
        if (hash(x * 5 + g.seed, y * 3) > 0.965) col = [255, 255, 255]; }
    } else if (kind === 'waterline' && y > wl) {
      col = band(y / n * 1.6 + 0.01 * Math.sin(x * 0.5 + wob)); if (r > 0.72) col = mixc(col, T2.hi, 0.3);
    } else col = spike(r, a, x, y, 0.78);
    S.face[i * 3] = col[0]; S.face[i * 3 + 1] = col[1]; S.face[i * 3 + 2] = col[2];
  }
  S.dirty = true;
}
// one strike at (ux, uy), in units of the radius from the centre. k is which hit this is (it seeds the randomness).
function geoShellHit(g, ux, uy, perfect, k, fx, L) {
  const S = g.S, n = S.n, N = S.N, rng = seeded((g.seed + 1) * 7919 + k * 104729 + 13), at = gd.t || 0;
  const ci = Math.round(ux * n) + n, cj = Math.round(uy * n) + n, A = (i, j) => i >= 0 && j >= 0 && i < N && j < N;
  const out = []; // cells that came away this strike
  // the crater
  const rc = n * ((perfect ? 0.17 : 0.125) + k * 0.015); // v59 (Dexter: "not enough breaking"): bigger craters (were 0.13 / 0.085)
  for (let j = Math.floor(cj - rc - 1); j <= cj + rc + 1; j++) for (let i = Math.floor(ci - rc - 1); i <= ci + rc + 1; i++) {
    if (!A(i, j)) continue; const q = j * N + i; if (!S.alive[q]) continue;
    if (Math.hypot(i - ci, j - cj) < rc * (0.75 + 0.5 * hash(i + k * 31, j + g.seed))) { S.alive[q] = 0; S.crack[q] = 0; out.push(q); }
  }
  // the cracks: walk cell by cell, wandering a little; stop on reaching the rim, a hole, or another crack (they join)
  const a0 = Math.atan2(uy, ux), nCr = perfect ? 5 : 4, cr0 = Math.max(1, rc * 0.6);
  for (let c = 0; c < nCr; c++) {
    // the first two head for the rim either side of the strike, the rest run in across the geode
    let ang = c === 0 ? a0 + 0.5 + rng() * 0.5 : c === 1 ? a0 - 0.5 - rng() * 0.5 : a0 + Math.PI + (rng() - 0.5) * 1.6;
    let x = ci + Math.cos(ang) * cr0, y = cj + Math.sin(ang) * cr0;
    const len = c < 2 ? n * 0.9 : n * (perfect ? 0.95 : 0.7) * (0.6 + rng() * 0.5);
    let order = 0;
    for (let st = 0; st < len; st++) {
      if (st % 3 === 0) ang += (rng() - 0.5) * 0.9;
      x += Math.cos(ang); y += Math.sin(ang);
      const i = Math.round(x), j = Math.round(y); if (!A(i, j)) break; const q = j * N + i;
      if (!S.inside[q]) break;                           // out at the rim
      if (!S.alive[q]) { if (st < rc + 3) continue; break; } // still leaving the crater, or into a hole
      if (S.crack[q] && st > 2) break;                   // ran into another crack: joined
      S.crack[q] = 1; S.born[q] = at + (order++) * 0.006;
      // keep the line 4-connected, so it really does cut the shell in two
      const pi = Math.round(x - Math.cos(ang)), pj = Math.round(y - Math.sin(ang));
      if (pi !== i && pj !== j && A(i, pj)) { const q2 = pj * N + i; if (S.alive[q2] && !S.crack[q2]) { S.crack[q2] = 1; S.born[q2] = S.born[q]; } }
    }
    if (c >= 2 && rng() < (perfect ? 0.8 : 0.45)) { // a fork off the inward crack
      const fa = ang + (rng() < 0.5 ? 1 : -1) * (0.7 + rng() * 0.6); let fx2 = x, fy2 = y;
      for (let st = 0; st < n * 0.35; st++) { fx2 += Math.cos(fa); fy2 += Math.sin(fa); const i = Math.round(fx2), j = Math.round(fy2); if (!A(i, j)) break; const q = j * N + i; if (!S.inside[q] || !S.alive[q]) break; if (S.crack[q] && st > 1) break; S.crack[q] = 1; S.born[q] = at + 0.05 + st * 0.006; }
    }
  }
  // v59: every strike also spalls: a jagged ring crack round the crater, so a dish of shell comes away with it
  { const R2 = rc * (perfect ? 2.3 : 1.9), ph = rng() * 6;
    for (let j = Math.floor(cj - R2 - 2); j <= cj + R2 + 2; j++) for (let i = Math.floor(ci - R2 - 2); i <= ci + R2 + 2; i++) {
      if (!A(i, j)) continue; const q = j * N + i; if (!S.alive[q] || S.crack[q]) continue;
      const a = Math.atan2(j - cj, i - ci), rr = R2 * (0.85 + 0.15 * Math.sin(a * 3 + ph) + 0.1 * Math.sin(a * 7 + ph * 2)), d = Math.hypot(i - ci, j - cj);
      if (d >= rr && d < rr + 1.3) { S.crack[q] = 1; S.born[q] = at + d * 0.004; } } }
  geoShellRelease(g, fx, L, out, false, { i: ci, j: cj, k });
  S.anim = at + 0.4; S.dirty = true;
}
// any piece of shell cut off from the biggest piece comes away; with all=true every piece does
function geoShellRelease(g, fx, L, out, all, hit) {
  const S = g.S, N = S.N, lab = new Int32Array(N * N).fill(-1), comps = [], stack = [];
  for (let s = 0; s < N * N; s++) {
    if (!S.alive[s] || S.crack[s] || lab[s] >= 0) continue;
    const id = comps.length, cells = []; lab[s] = id; stack.push(s);
    while (stack.length) { const q = stack.pop(); cells.push(q); const i = q % N, j = q / N | 0;
      if (i > 0) { const r = q - 1; if (S.alive[r] && !S.crack[r] && lab[r] < 0) { lab[r] = id; stack.push(r); } }
      if (i < N - 1) { const r = q + 1; if (S.alive[r] && !S.crack[r] && lab[r] < 0) { lab[r] = id; stack.push(r); } }
      if (j > 0) { const r = q - N; if (S.alive[r] && !S.crack[r] && lab[r] < 0) { lab[r] = id; stack.push(r); } }
      if (j < N - 1) { const r = q + N; if (S.alive[r] && !S.crack[r] && lab[r] < 0) { lab[r] = id; stack.push(r); } } }
    comps.push(cells);
  }
  let big = -1; if (!all) comps.forEach((c, k) => { if (big < 0 || c.length > comps[big].length) big = k; });
  const pieces = [];
  comps.forEach((cells, k) => { if (k === big) return; pieces.push(cells); for (const q of cells) S.alive[q] = 0; });
  // crack cells no longer touching the body go with the pieces round them
  for (let q = 0; q < N * N; q++) {
    if (!S.alive[q] || !S.crack[q]) continue;
    let keep = false; const i = q % N, j = q / N | 0;
    if (!all) for (const r of [q - 1, q + 1, q - N, q + N, q - N - 1, q - N + 1, q + N - 1, q + N + 1]) { const ri = r % N; if (r >= 0 && r < N * N && Math.abs(ri - i) <= 1 && S.alive[r] && !S.crack[r]) { keep = true; break; } }
    if (!keep) { S.alive[q] = 0; let best = null, bd = 9; for (const p of pieces) { const t = p[p.length >> 1], d = Math.hypot(t % N - i, (t / N | 0) - j); if (d < bd) { bd = d; best = p; } } if (best && bd < 6) best.push(q); else out.push(q); }
  }
  // v56 (Dexter: pieces "too big to roll away or show actual breakage"): no piece is bigger than about 2.5% of the shell.
  // A bigger one is split along new cracks into chunks; on an ordinary hit only the chunks near the strike come away
  // and the rest stay on, cracked all over, to fall on later hits. Seeded, so replaying the saved hits gives the same shell.
  if (hit) {
    const CAP = Math.max(24, S.total * 0.025), rng = seeded((g.seed + 5) * 2654435761 + hit.k * 40503), split = [], born = (gd.t || 0) + 0.12;
    const queue = pieces.slice();
    while (queue.length) { const cells = queue.shift();
      if (cells.length <= CAP) { split.push(cells); continue; }
      const m = Math.ceil(cells.length / (CAP * 0.6)), seeds = [];
      for (let t = 0; t < m; t++) { const q = cells[rng() * cells.length | 0]; seeds.push([q % N + (rng() - 0.5) * 2, (q / N | 0) + (rng() - 0.5) * 2]); }
      const sub = seeds.map(() => []), own = new Map();
      for (const q of cells) { const i = q % N, j = q / N | 0; let b = 0, bd = 1e9; for (let t = 0; t < m; t++) { const dx = i - seeds[t][0], dy = (j - seeds[t][1]) * 1.15, d = dx * dx + dy * dy; if (d < bd) { bd = d; b = t; } } sub[b].push(q); own.set(q, b); }
      const near = sub.filter(c => c.length).map(c => { let x = 0, y = 0; for (const q of c) { x += q % N; y += q / N | 0; } return { c, d: Math.hypot(x / c.length - hit.i, y / c.length - hit.j) }; }).sort((a, b) => a.d - b.d);
      near.forEach((o, t) => {
        if (all || t <= 1 || o.d < S.n * 0.6) { /* v59: chunks within 0.6 of the radius come off (was 0.3, only the nearest) */ (o.c.length > CAP * 1.3 ? queue : split).push(o.c); return; }
        // stays on: back on the shell, with its edges cracked so the break shows
        for (const q of o.c) { S.alive[q] = 1; const b = own.get(q), i = q % N;
          for (const r of [q - 1, q + 1, q - N, q + N]) { if (r < 0 || r >= N * N || Math.abs(r % N - i) > 1) continue; const ob = own.get(r); if ((ob !== undefined && ob !== b) || (!S.alive[r] && S.inside[r] && ob === undefined)) { if (!S.crack[q]) { S.crack[q] = 1; S.born[q] = born + rng() * 0.15; } break; } } }
      });
    }
    pieces.length = 0; for (const c of split) pieces.push(c);
  }
  if (!fx) return;
  // the pieces fall as pixel sprites; the crater's loose bits fly as dust
  const ox = L.cx - S.n * GSP, oy = L.cy - S.n * GSP, sc = g.T.shell;
  for (const cells of pieces) {
    let x0 = N, y0 = N, x1 = 0, y1 = 0; for (const q of cells) { const i = q % N, j = q / N | 0; x0 = Math.min(x0, i); y0 = Math.min(y0, j); x1 = Math.max(x1, i); y1 = Math.max(y1, j); }
    const w = x1 - x0 + 3, h = y1 - y0 + 3, cv = document.createElement('canvas'); cv.width = w; cv.height = h; const c = cv.getContext('2d'), id = c.createImageData(w, h), D = id.data;
    const set = (i, j, col) => { const d = (j * w + i) * 4; D[d] = col[0]; D[d + 1] = col[1]; D[d + 2] = col[2]; D[d + 3] = 255; };
    const has = new Set(cells);
    for (const q of cells) { const i = q % N - x0 + 1, j = (q / N | 0) - y0 + 1; set(i, j, S.crack[q] ? [36, 26, 20] : [S.shell[q * 3], S.shell[q * 3 + 1], S.shell[q * 3 + 2]]); }
    // the broken back edge shows the crystal lining in the tier's colour along its bottom, and an outline round it
    const T2 = GEO_TIERS[g.tier];
    for (const q of cells) { const i = q % N - x0 + 1, j = (q / N | 0) - y0 + 1; if (!has.has(q + N)) set(i, j, mixc(T2.col, [255, 255, 255], 0.2)); }
    { const al = new Uint8Array(w * h); for (let q = 0; q < w * h; q++) al[q] = D[q * 4 + 3];
      for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) { const q = j * w + i, d = q * 4; if (al[q]) continue; if ((i > 0 && al[q - 1]) || (i < w - 1 && al[q + 1]) || (j > 0 && al[q - w]) || (j < h - 1 && al[q + w])) { D[d] = 16; D[d + 1] = 11; D[d + 2] = 8; D[d + 3] = 255; } } }
    c.putImageData(id, 0, 0);
    const cx = (x0 + x1) / 2 - S.n, cy = (y0 + y1) / 2 - S.n, d = Math.hypot(cx, cy) || 1, push = all ? 260 + 260 * Math.random() : 60 + 2400 / (cells.length + 30);
    gd.chunks.push({ cv, x: ox + (x0 - 1) * GSP, y: oy + (y0 - 1) * GSP, w: w * GSP, h: h * GSP, vx: cx / d * push * (0.8 + Math.random() * 0.6) + (Math.random() - 0.5) * 40, vy: (all ? -260 : -120) - Math.random() * 160 + cy / d * 40, t: 0, rest: 0, big: cells.length, quick: all });
  }
  if (pieces.length) setTimeout(() => sfx('tink', 0.4, 0.04), 160);
  for (const q of out) { if (Math.random() > 0.5) continue; const i = q % N, j = q / N | 0;
    gd.fx.push({ x: ox + i * GSP, y: oy + j * GSP, vx: (i - S.n) * 6 + (Math.random() - 0.5) * 160, vy: -rnd(80, 300), g: 900, t: 0, life: rnd(0.5, 1), col: rgb(mixc(sc, [220, 210, 190], Math.random() * 0.5)), s: GSP }); }
}
// the last strike: cracks run right across what's left and every piece falls away, leaving the geode open
function geoShellShatter(g, fx, L) {
  const S = g.S, n = S.n, N = S.N, rng = seeded((g.seed + 3) * 15485863), at = gd.t || 0;
  for (let c = 0; c < 7; c++) {
    const a = rng() * Math.PI * 2; let x = n + Math.cos(a) * n * 0.15, y = n + Math.sin(a) * n * 0.15, ang = a;
    for (let st = 0; st < n * 1.2; st++) { if (st % 3 === 0) ang += (rng() - 0.5) * 0.7; x += Math.cos(ang); y += Math.sin(ang); const i = Math.round(x), j = Math.round(y); if (i < 0 || j < 0 || i >= N || j >= N) break; const q = j * N + i; if (!S.inside[q]) break; if (S.alive[q]) { S.crack[q] = 1; S.born[q] = at; } }
  }
  geoShellRelease(g, fx, L, [], true, { i: n, j: n, k: 97 });
  S.dirty = true;
}
// paint the grid: shell where it's still there, the open geode where it isn't, cracks dark as they grow
function geoShellPaint(g) {
  const S = g.S, N = S.N, t = gd.t || 0;
  if (S.faceTier !== g.tier) geoShellFace(g);
  if (!S.dirty && t > S.anim) return;
  if (!S.cv) { S.cv = document.createElement('canvas'); S.cv.width = S.cv.height = N; S.img = S.cv.getContext('2d').createImageData(N, N);
    S.glowCv = document.createElement('canvas'); S.glowCv.width = S.glowCv.height = N; S.glowImg = S.glowCv.getContext('2d').createImageData(N, N); }
  const D = S.img.data, G2 = S.glowImg.data, T2 = GEO_TIERS[g.tier];
  for (let q = 0; q < N * N; q++) {
    const d = q * 4; G2[d + 3] = 0;
    if (!S.inside[q]) { D[d + 3] = 0; continue; }
    let src = S.alive[q] ? S.shell : S.face;
    if (S.alive[q] && S.crack[q] && S.born[q] <= t) { D[d] = 22; D[d + 1] = 15; D[d + 2] = 11; D[d + 3] = 255; G2[d] = T2.col[0]; G2[d + 1] = T2.col[1]; G2[d + 2] = T2.col[2]; G2[d + 3] = 255; continue; }
    // a lit lip where shell meets a hole, so the holes read as broken edges
    if (!S.alive[q]) { const up = q - N; if (up >= 0 && S.alive[up] && !S.crack[up]) { D[d] = 236; D[d + 1] = 226; D[d + 2] = 210; D[d + 3] = 255; continue; } }
    D[d] = src[q * 3]; D[d + 1] = src[q * 3 + 1]; D[d + 2] = src[q * 3 + 2]; D[d + 3] = 255;
  }
  S.cv.getContext('2d').putImageData(S.img, 0, 0); S.glowCv.getContext('2d').putImageData(S.glowImg, 0, 0);
  S.dirty = false;
}
function geoShellDraw(c, g, L, dx, dy) {
  const S = geoShellOf(g, L); geoShellPaint(g);
  const x = Math.round((L.cx - S.n * GSP + dx) / GSP) * GSP, y = Math.round((L.cy - S.n * GSP + dy) / GSP) * GSP;
  c.imageSmoothingEnabled = false; c.drawImage(S.cv, x, y, S.N * GSP, S.N * GSP);
  if (g.glow > 0.05 && g.phase !== 'gone') { // the tier's light glowing in the cracks, pulsing
    c.save(); c.globalCompositeOperation = 'lighter'; c.globalAlpha = Math.min(1, g.glow) * (0.55 + 0.35 * Math.sin(gd.t * 5)); c.drawImage(S.glowCv, x, y, S.N * GSP, S.N * GSP); c.restore(); }
}
function geoChunksStep(dt, L) {
  for (let k = gd.chunks.length - 1; k >= 0; k--) { const p = gd.chunks[k]; p.t += dt;
    if (!p.rest) { p.vy += 1500 * dt; p.x += p.vx * dt; p.y += p.vy * dt;
      if (p.y + p.h > L.benchY + 4 && p.vy > 0) { p.y = L.benchY + 4 - p.h; if (p.vy > 90) { if (p.vy > 220 && p.big > 30) sfx('tink', 0.25, 0.03); p.vy *= -0.3; p.vx *= 0.8; if (Math.abs(p.vx) < 60) p.vx = (p.vx < 0 ? -1 : 1) * (60 + Math.random() * 50); } else { p.vy = 0; p.slide = true; } }
      if (p.slide) { p.vx *= Math.max(0, 1 - 1.6 * dt); if (Math.abs(p.vx) < 12) { p.vx = 0; p.rest = p.t; } } } // v56: pieces slide and tumble off along the bench
    if (p.x + p.w < -20 || p.x > gd.W + 20 || (p.rest && p.t - p.rest > (p.quick ? 1.6 : 3.5)) || p.t > 6) gd.chunks.splice(k, 1); }
}
function geoChunksDraw(c) {
  c.imageSmoothingEnabled = false;
  for (const p of gd.chunks) { const a = p.rest ? clamp(1 - (p.t - p.rest - (p.quick ? 0.8 : 2.5)) * 1.25, 0, 1) : 1; if (a <= 0) continue; c.globalAlpha = a; c.drawImage(p.cv, Math.round(p.x / GSP) * GSP, Math.round(p.y / GSP) * GSP, p.w, p.h); }
  c.globalAlpha = 1;
}
// v49: circles made of pixels, for glows and rings on the bench
function pxRing(c, cx, cy, r, w, col) { c.fillStyle = col; const P = GSP; for (let y = Math.floor((cy - r - w) / P); y <= (cy + r + w) / P; y++) for (let x = Math.floor((cx - r - w) / P); x <= (cx + r + w) / P; x++) { const d = Math.hypot((x + 0.5) * P - cx, (y + 0.5) * P - cy); if (d > r - w / 2 && d <= r + w / 2) c.fillRect(x * P, y * P, P, P); } }
function pxDisc(c, cx, cy, r, col) { c.fillStyle = col; const P = GSP; for (let y = Math.floor((cy - r) / P); y <= (cy + r) / P; y++) { const dy = (y + 0.5) * P - cy, hw = Math.sqrt(Math.max(0, r * r - dy * dy)); if (hw <= 0) continue; const x0 = Math.round((cx - hw) / P) * P, x1 = Math.round((cx + hw) / P) * P; if (x1 > x0) c.fillRect(x0, y * P, x1 - x0, P); } }
function geoHammer() { return sprGet('geoHammer', () => { // the head's striking face sits at (0,0), the handle runs off up and left
  const S = sprNew(-4, -6, 30, 5);
  sprRect(S, 2, -2, 30, 1, TWOOD, { ol: TWOOD_OL, tex: grain });
  sprRect(S, 23, -2, 30, 1, [[52, 30, 18], [90, 56, 32], [128, 86, 54]], { ol: [30, 18, 10] });
  sprPoly(S, [[-3, -6], [4, -6], [4, 5], [-1, 5], [-3, 3]], STEEL, { ol: STEEL_OL });
  return S; }); }
function geoDraw() {
  const c = gd.ctx, W2 = gd.W, H2 = gd.H, L = geoLayout(); c.setTransform(gd.dpr, 0, 0, gd.dpr, 0, 0);
  if (!gd.bg) geoPaintBg(); c.imageSmoothingEnabled = false;
  const sx = (Math.random() - 0.5) * gd.shake, sy = (Math.random() - 0.5) * gd.shake;
  c.drawImage(gd.bg, 0, 0, gd.bg.width * GSP, gd.bg.height * GSP);
  if (gd.view === 'book') { geoDrawBook(c, L); geoDrawFx(c, L); return; }
  c.save(); c.translate(sx, sy);
  const g = gd.cur;
  if (g) {
    const T2 = GEO_TIERS[g.tier], R = L.R * g.T.size, dy = -g.drop * g.drop * H2 * 0.6;
    const wob = g.phase === 'tense' ? Math.round(Math.sin(gd.t * 60) * g.wob) * GSP : 0, bounce = -Math.round(g.pop * 2) * GSP;
    // a flat pixel shadow on the pad
    c.fillStyle = 'rgba(0,0,0,.35)'; for (let k = 0; k < 3; k++) { const w2 = Math.round(R * (0.85 - k * 0.12) / GSP) * GSP; c.fillRect(L.cx - w2, L.benchY - GSP + k * GSP - GSP, w2 * 2, GSP); }
    if (g.phase === 'whole' || g.phase === 'tense') {
      // the tier's glow round it: three stepped rings of pixels, not a soft gradient
      if (g.glow > 0) { c.save(); c.globalCompositeOperation = 'lighter';
        for (let k = 0; k < 3; k++) pxRing(c, L.cx, L.cy, R * (1.03 + k * 0.07 + g.glow * 0.05), GSP * 3, `rgba(${T2.col},${((0.12 - k * 0.035) * g.glow).toFixed(3)})`);
        c.restore(); }
      if (g.up > 0) { c.save(); c.globalCompositeOperation = 'lighter'; pxRing(c, L.cx, L.cy, R * (1.05 + (1 - g.up) * 0.8), GSP * 2, `rgba(${T2.hi},${g.up})`); c.restore(); }
      geoShellDraw(c, g, L, wob, dy + bounce); geoChunksDraw(c);
      if (g.phase === 'tense') { // light leaking out of the cracks and holes, harder the better it is
        c.save(); c.globalCompositeOperation = 'lighter';
        for (let k = 0; k < 3 + g.tier; k++) { const a = hash(k, g.seed) * Math.PI * 2 + gd.t * 0.6, len = R * (1.2 + g.wob * 1.4); c.fillStyle = `rgba(${T2.hi},${0.14 * g.wob})`; c.beginPath(); c.moveTo(L.cx, L.cy); c.lineTo(L.cx + Math.cos(a - 0.07) * len, L.cy + Math.sin(a - 0.07) * len); c.lineTo(L.cx + Math.cos(a + 0.07) * len, L.cy + Math.sin(a + 0.07) * len); c.fill(); }
        c.restore(); }
      // the weak spot: a pulsing pixel ring with a bright centre; strike it for a perfect hit
      if (g.spot && g.phase === 'whole') { const sp = g.spot, r = geoSpotR(sp), pu = 0.6 + 0.4 * Math.sin(gd.t * 14), T2s = GEO_TIERS[Math.min(4, g.tier + 1)];
        c.save(); c.globalCompositeOperation = 'lighter'; pxDisc(c, sp.x, sp.y, r * 1.1, `rgba(${T2s.col},${0.3 * pu})`); c.restore();
        pxRing(c, sp.x, sp.y, r, GSP, `rgba(255,246,210,${0.55 + 0.4 * pu})`);
        c.fillStyle = '#fffbe8'; const X = Math.round(sp.x / GSP) * GSP, Y = Math.round(sp.y / GSP) * GSP; c.fillRect(X - GSP, Y - GSP, GSP * 2, GSP * 2); c.fillRect(X - GSP * 2, Y - GSP / 2, GSP * 4, GSP); }
      // hits left, as notches under it
      const need = g.T.hits; for (let i = 0; i < need; i++) { const x = Math.round((L.cx + (i - (need - 1) / 2) * 16) / GSP) * GSP; c.fillStyle = '#120a05'; c.fillRect(x - 6, L.benchY + 12, 12, 8); c.fillStyle = i < g.hits ? `rgb(${T2.col})` : 'rgba(234,223,206,.25)'; c.fillRect(x - 4, L.benchY + 14, 8, 4); }
      if (!g.hits && g.drop === 0) geoText(c, 'Strike the glowing weak spot for a perfect hit', L.cx, L.cy - R - 14, 13, 'rgba(234,223,206,.85)', 0.6 + 0.4 * Math.sin(gd.t * 4));
      else if (g.phase === 'whole') { const left = g.S ? Math.round(100 * g.S.alive.reduce((a, v) => a + v, 0) / g.S.total) : 100; geoText(c, `${GEO_TIERS[g.tier].name}${g.lucky ? '  ·  lucky' : ''}  ·  ${100 - left}% open`, L.cx, L.cy - R - 14, 14, `rgb(${GEO_TIERS[g.tier].hi})`, 1, true); }
    } else {
      // open: the last pieces have fallen away and the hollow, lined with crystal, sits on the bench; the find rises out of it
      const u = g.phase === 'split' ? clamp(g.pt / 0.42, 0, 1) : 1, fade = g.phase === 'gone' ? clamp(1 - g.pt / 0.35, 0, 1) : 1;
      if (g.phase === 'split') { c.save(); c.globalCompositeOperation = 'lighter'; for (let k = 0; k < 3; k++) pxDisc(c, L.cx, L.cy, R * (0.5 + k * 0.45) * (0.4 + u), `rgba(${T2.hi},${(0.3 - k * 0.08) * (1 - u)})`); c.restore(); }
      if (g.phase !== 'gone') geoDrawRays(c, g, L, u);
      c.globalAlpha = fade; geoShellDraw(c, g, L, 0, (1 - fade) * 20); c.globalAlpha = 1; geoChunksDraw(c);
      if (g.phase !== 'gone') geoDrawReveal(c, g, L, u);
    }
  } else {
    geoText(c, geoStock() ? 'Tap a geode you own to set it on the bench' : 'Buy a geode from the crate', L.cx, L.cy - 20, 15, '#eadfce');
    geoText(c, 'Each one could hold coins, gems, fossils, rare finds or skins', L.cx, L.cy + 6, 12, 'rgba(234,223,206,.6)');
  }
  // the pick swinging down where you tapped
  if (gd.swing) { // v49: a pixel rock hammer (the same sprite system as the mine's tools) swinging down where you tapped
    const s = gd.swing, k = Math.min(1, s.t / 0.07), back = s.t > 0.07 ? (s.t - 0.07) / 0.18 : 0, ang = -2.2 + k * 1.25 - back * 0.5;
    drawSprite(c, geoHammer(), s.x + 2, s.y - 2, ang, GSP, 1 - back);
    if (s.t < 0.08) { c.save(); c.globalCompositeOperation = 'lighter'; pxDisc(c, s.x, s.y, 12, `rgba(255,240,200,${(0.7 * (1 - s.t / 0.08)).toFixed(2)})`); c.restore(); } }
  if (!g) geoChunksDraw(c);
  c.restore();
  geoDrawCards(c, L);
  geoDrawLuck(c, L);
  geoDrawFx(c, L);
  if (gd.flash > 0 && g) { c.fillStyle = `rgba(${gd.flashCol || GEO_TIERS[g.tier].hi},${Math.min(0.8, gd.flash)})`; c.fillRect(0, 0, W2, H2); }
  if (gd.tag) geoText(c, gd.tag.text, gd.tag.x, gd.tag.y, Math.round(15 * (gd.tag.big || 1)), gd.tag.col, Math.min(1, (0.8 - gd.tag.t) * 4), true);
  if (gd.tier && g) { const k = gd.tier.t, sc = 1 + Math.max(0, 0.3 - k) * 2; c.save(); c.translate(L.cx, L.cy - L.R * 0.15); c.scale(sc, sc); geoText(c, gd.tier.text, 0, 0, 26, gd.tier.col, Math.min(1, (1.2 - k) * 3), true); c.restore(); }
  if (gd.msg && !(g && (g.phase === 'reveal' || g.phase === 'split'))) { const a = Math.min(1, gd.msg.t * 5, (2.6 - gd.msg.t) * 2); geoText(c, gd.msg.text, L.cx, Math.min(gd.H - 16, L.benchY + 56), 15, gd.msg.col, a, true); }
}
// the prize: spinning rays, the thing itself bobbing, and a banner
function geoDrawRays(c, g, L, v) {
  const T2 = GEO_TIERS[g.tier], cx = L.cx, cy = L.cy - L.R * 0.25, rr2 = L.R * (1.1 + g.tier * 0.16) * v, a0 = gd.t * (0.4 + g.tier * 0.15);
  c.save(); c.globalCompositeOperation = 'lighter';
  const n = 8 + g.tier * 3; for (let k = 0; k < n; k++) { const a = a0 + k / n * Math.PI * 2; c.fillStyle = `rgba(${T2.col},${0.06 + g.tier * 0.025})`; c.beginPath(); c.moveTo(cx, cy); c.lineTo(cx + Math.cos(a - 0.09) * rr2 * 1.7, cy + Math.sin(a - 0.09) * rr2 * 1.7); c.lineTo(cx + Math.cos(a + 0.09) * rr2 * 1.7, cy + Math.sin(a + 0.09) * rr2 * 1.7); c.fill(); }
  const gg = c.createRadialGradient(cx, cy, 2, cx, cy, rr2 * 0.8); gg.addColorStop(0, `rgba(${T2.hi},.4)`); gg.addColorStop(1, `rgba(${T2.col},0)`); c.fillStyle = gg; c.fillRect(cx - rr2, cy - rr2, rr2 * 2, rr2 * 2);
  c.restore();
}
function geoDrawReveal(c, g, L, v) {
  const T2 = GEO_TIERS[g.tier], cx = L.cx, cy = L.cy - L.R * 0.25;
  const bob = Math.sin(gd.t * 3) * 4, up = g.phase === 'reveal' ? Math.min(1, g.pt * 4) : 0, sz = ICON_N * GSP;
  if (up > 0) geoIconDraw(c, g.reward, cx - sz / 2, cy - sz / 2 + bob - (1 - up) * 30, sz);
  if (g.phase === 'reveal' && g.res) {
    const a = clamp((g.pt - 0.15) * 4, 0, 1), y = cy - L.R - 30;
    c.globalAlpha = a; c.font = '700 13px "Pixelify Sans", system-ui, sans-serif';
    const tag = (g.res.isNew ? 'NEW!  ' : '') + T2.name.toUpperCase(), tw = c.measureText(tag).width + 22;
    c.fillStyle = `rgb(${mixc(T2.col, [0, 0, 0], 0.55)})`; c.fillRect(cx - tw / 2, y - 12, tw, 22); c.fillStyle = `rgb(${T2.col})`; c.fillRect(cx - tw / 2, y - 12, tw, 2); c.fillRect(cx - tw / 2, y + 8, tw, 2);
    c.globalAlpha = 1; geoText(c, tag, cx, y, 13, `rgb(${T2.hi})`, a);
    const ty = Math.min(L.benchY + 26, gd.H - 62);
    geoText(c, g.res.title, cx, ty, 20, '#ffe8b8', a, true);
    geoText(c, g.res.sub, cx, ty + 23, 12, '#eadfce', a);
    if (g.pt > 0.7) geoText(c, 'Tap to collect', cx, ty + 43, 12, `rgba(243,181,74,${0.6 + 0.4 * Math.sin(gd.t * 5)})`);
  }
}
function geoText(c, s, x, y, size, col, a = 1, big) {
  if (a <= 0) return; c.globalAlpha = a; c.font = `700 ${size}px "Pixelify Sans", system-ui, sans-serif`; c.textAlign = 'center'; c.textBaseline = 'middle';
  c.lineWidth = big ? 5 : 3; c.strokeStyle = 'rgba(16,9,4,.9)'; c.strokeText(s, x, y); c.fillStyle = col; c.fillText(s, x, y); c.globalAlpha = 1; c.textAlign = 'left'; c.textBaseline = 'alphabetic';
}
// the three kinds, as crates down the right: price, how many you have, a Buy plank
function geoDrawCards(c, L) {
  for (const cd of L.cards) {
    const T = cd.T, own = save.geo.stock[T.k], ok = save.coins >= T.price, w = cd.x1 - cd.x0, h = cd.y1 - cd.y0, mid = (cd.y0 + cd.y1) / 2;
    c.fillStyle = '#2a170a'; c.fillRect(cd.x0, cd.y0, w, h); c.fillStyle = '#6d4325'; c.fillRect(cd.x0 + 2, cd.y0 + 2, w - 4, h - 4);
    for (let y = cd.y0 + 2; y < cd.y1 - 2; y += 9) { c.fillStyle = 'rgba(0,0,0,.18)'; c.fillRect(cd.x0 + 2, y, w - 4, 1); }
    c.fillStyle = '#a8743f'; c.fillRect(cd.x0 + 2, cd.y0 + 2, w - 4, 2);
    // a little geode
    const gr = Math.min(h * 0.26, 24), gx = cd.x0 + 12 + gr, gy = cd.y0 + h * 0.34;
    // v49: a pixel geode with a crack of crystal showing (an icon like the finds), and a square count badge
    c.save(); c.imageSmoothingEnabled = false; c.drawImage(geoIconCv('geodeCard', (x, y) => Math.hypot((x - 9) / 7.6, (y - 9.5) / 7) < 1 + (hash(Math.floor(Math.atan2(y - 9, x - 9) * 3) + 4, 7) - 0.5) * 0.12,
      (x, y) => (x > 9 && x < 14 && Math.abs(y - 8 - (x - 9) * 0.3) < 0.9) ? GEO_TIERS[3].col : vnoise(x * 0.7, y * 0.7) > 0.62 ? mixc(T.shell, [0, 0, 0], 0.25) : T.shell), Math.round((gx - 24) / 2) * 2, Math.round((gy - 24) / 2) * 2, 48, 48); c.restore();
    if (own) { const bx = Math.round(gx + gr * 0.8), by = Math.round(gy - gr * 0.8); c.fillStyle = '#120a05'; c.fillRect(bx - 10, by - 9, 20, 18); c.fillStyle = '#b8231c'; c.fillRect(bx - 8, by - 7, 16, 14); c.fillStyle = '#e0453a'; c.fillRect(bx - 8, by - 7, 16, 2); c.fillStyle = '#fff'; c.font = '700 10px "Pixelify Sans", system-ui, sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(own, bx, by + 1); }
    c.textAlign = 'left'; c.textBaseline = 'middle';
    c.font = '700 13px "Pixelify Sans", system-ui, sans-serif'; c.fillStyle = '#f3e2c4'; c.fillText(T.name, gx + gr + 10, cd.y0 + h * 0.24);
    c.font = '600 10px "Pixelify Sans", system-ui, sans-serif'; c.fillStyle = 'rgba(243,226,196,.7)';
    c.fillText(own ? `You have ${own}${gd.cur && gd.cur.phase !== 'gone' ? '' : ' · tap to set out'}` : `${T.hits} hits, each can raise the tier`, gx + gr + 10, cd.y0 + h * 0.36);
    // the tiers it can climb through
    const sx0 = gx + gr + 10; for (let t = 0; t < 5; t++) { c.fillStyle = `rgb(${GEO_TIERS[t].col})`; c.fillRect(sx0 + t * 14, cd.y0 + h * 0.46, 10, 6); }
    // the Buy plank
    const by0 = mid + 4, by1 = cd.y1 - 6;
    c.fillStyle = ok ? '#e1b552' : '#5a4636'; c.fillRect(cd.x0 + 8, by0, w - 16, by1 - by0); c.fillStyle = ok ? '#ffe08a' : '#6e5848'; c.fillRect(cd.x0 + 8, by0, w - 16, 2); c.fillStyle = ok ? '#b8862e' : '#3a2c20'; c.fillRect(cd.x0 + 8, by1 - 2, w - 16, 2);
    c.textAlign = 'center'; c.font = '700 13px "Pixelify Sans", system-ui, sans-serif'; c.fillStyle = ok ? '#3a2208' : 'rgba(234,223,206,.55)';
    c.fillText(`Buy for ${T.price}`, (cd.x0 + cd.x1) / 2 + 6, (by0 + by1) / 2 + 1); c.fillStyle = ok ? '#8a5a10' : 'rgba(234,223,206,.4)'; c.beginPath(); c.arc((cd.x0 + cd.x1) / 2 - c.measureText(`Buy for ${T.price}`).width / 2 - 4, (by0 + by1) / 2, 5, 0, Math.PI * 2); c.fill();
    c.textAlign = 'left'; c.textBaseline = 'alphabetic';
  }
}
function geoDrawLuck(c, L) {
  const G = save.geo, x0 = 16, x1 = Math.min(L.rx0 - 20, 200), y = 74;
  const full = G.pity >= GEO_PITY - 1;
  c.fillStyle = '#1a100a'; c.fillRect(x0, y - 6, x1 - x0, 12); c.fillStyle = '#3a2516'; c.fillRect(x0 + 2, y - 4, x1 - x0 - 4, 8);
  const seg = GEO_PITY - 1, sw = (x1 - x0 - 4) / seg;
  for (let i = 0; i < seg; i++) if (i < G.pity) { c.fillStyle = full ? `rgb(${GEO_TIERS[3 + ((gd.t * 4 | 0) % 2)].col})` : `rgb(${mixc(GEO_TIERS[2].col, GEO_TIERS[3].col, i / seg)})`; c.fillRect(x0 + 2 + i * sw + 1, y - 4, sw - 2, 8); }
  c.font = '700 10px "Pixelify Sans", system-ui, sans-serif'; c.fillStyle = full ? '#e8c4ff' : 'rgba(234,223,206,.7)'; c.textBaseline = 'bottom';
  c.textBaseline = 'top'; c.fillText(full ? 'LUCKY! Next geode: every hit has double odds' : `Lucky meter: ${seg - G.pity} more to a lucky geode`, x0, y + 9); c.textBaseline = 'alphabetic';
}
function geoDrawFx(c, L) {
  for (const f of gd.fx) {
    const a = Math.max(0, 1 - f.t / f.life);
    if (f.smoke) { pxDisc(c, f.x, f.y, f.r + f.t * 20, `rgba(120,106,94,${(Math.ceil(a * 3) / 3 * 0.3).toFixed(2)})`); continue; } // v49: stepped pixel puffs
    c.globalAlpha = f.coin ? Math.min(1, a * 3) : a;
    if (f.coin) { const w = Math.max(1, Math.abs(Math.cos(gd.t * 9 + f.ph)) * 6); c.fillStyle = '#b8862e'; c.fillRect(f.x - w / 2, f.y - 3, w, 6); c.fillStyle = '#ffe08a'; c.fillRect(f.x - w / 2, f.y - 3, Math.max(1, w - 2), 2); }
    else if (f.glow) continue; // drawn together below
    else if (f.chunk) { const X = Math.round(f.x / GSP) * GSP, Y = Math.round(f.y / GSP) * GSP; c.fillStyle = f.dk; c.fillRect(X - 1, Y - 1, f.s + 2, f.s + 2); c.fillStyle = f.col; c.fillRect(X, Y, f.s, f.s); c.fillStyle = f.in; c.fillRect(X + f.s - GSP, Y + f.s - GSP, GSP, GSP); }
    else { c.fillStyle = f.col; c.fillRect(Math.round(f.x / GSP) * GSP, Math.round(f.y / GSP) * GSP, f.s, f.s); }
  }
  c.globalCompositeOperation = 'lighter'; // v43: all the glowing sparks in one go (one blend switch, not one per spark)
  for (const f of gd.fx) if (f.glow) { c.globalAlpha = Math.max(0, 1 - f.t / f.life); c.fillStyle = f.col; c.fillRect(Math.round(f.x / GSP) * GSP, Math.round(f.y / GSP) * GSP, f.s, f.s); }
  c.globalCompositeOperation = 'source-over'; c.globalAlpha = 1;
  if (gd.fly) { const f = gd.fly, k = Math.min(1, f.t / 0.5), e = k * k, x = f.x + (f.tx - f.x) * e, y = f.y + (f.ty - f.y) * e - Math.sin(k * Math.PI) * 60, s = 54 * (1 - k * 0.7); geoIconDraw(c, f.id, x - s / 2, y - s / 2, s); }
}
// ---- the collection book ----
function geoBookLayout() {
  // as big as fits: the finds in rows, then a row of pick skins and a row of pouch skins
  const W2 = gd.W, H2 = gd.H, nsk = Math.max(SKINS.pick.length, SKINS.pouch.length), sw = Math.min(96, (W2 - 40) / nsk), skH = Math.min(sw * 0.8, (H2 - 110) * 0.2, 74);
  let best = null;
  for (let cols2 = 5; cols2 <= 12; cols2++) { const rows2 = Math.ceil(GEO_ITEMS.length / cols2), cw = Math.min(92, (W2 - 40) / cols2, (H2 - 70 - skH * 2 - 44) / (rows2 * 0.92 + 0.05)); if (!best || cw > best.cw) best = { cols2, cw }; }
  const { cols2, cw } = best, x0 = (W2 - cols2 * cw) / 2;
  const slots = GEO_ITEMS.map((it, k) => ({ kind: 'item', it, x: x0 + (k % cols2) * cw, y: 70 + Math.floor(k / cols2) * cw * 0.92, w: cw - 6, h: cw * 0.92 - 6 }));
  const sy = slots[slots.length - 1].y + cw * 0.92 + 24;
  ['pick', 'pouch'].forEach((slot, row) => { const L = SKINS[slot], sx0 = (W2 - L.length * sw) / 2; L.forEach((sk, k) => slots.push({ kind: 'skin', slot, s: sk, x: sx0 + k * sw, y: sy + row * (skH + 4), w: sw - 6, h: skH })); });
  return { slots, skinY: sy };
}
function geoBookTap(p) {
  for (const S of geoBookLayout().slots) if (p.x > S.x && p.x < S.x + S.w && p.y > S.y && p.y < S.y + S.h) {
    gd.sel = S; gd.selT = 0;
    if (S.kind === 'skin' && hasSkin(S.slot, S.s)) { save.geo[S.slot] = S.s.id; persist(); sfx('buy', 1, 0.05); buzz(12); }
    else sfx('click', 1, 0.05);
    return;
  }
  gd.sel = null;
}
function geoDrawBook(c, L) {
  const B = geoBookLayout(), G = save.geo;
  c.fillStyle = 'rgba(12,8,6,.55)'; c.fillRect(0, 0, gd.W, gd.H);
  geoText(c, 'Finds', gd.W / 2, 56, 13, '#f3b54a');
  geoText(c, 'Skins (tap one you own to wear it)', gd.W / 2, B.skinY - 12, 13, '#f3b54a');
  for (const S of B.slots) {
    const t = S.kind === 'item' ? S.it.t : Math.max(0, S.s.t), T2 = GEO_TIERS[t], got = S.kind === 'item' ? G.items[S.it.id] || 0 : hasSkin(S.slot, S.s), on = S.kind === 'skin' && G[S.slot] === S.s.id;
    c.fillStyle = '#1c120c'; c.fillRect(S.x, S.y, S.w, S.h); c.fillStyle = got ? `rgb(${mixc(T2.col, [20, 12, 8], 0.7)})` : '#24180f'; c.fillRect(S.x + 2, S.y + 2, S.w - 4, S.h - 4);
    c.fillStyle = got ? `rgb(${T2.col})` : 'rgba(234,223,206,.15)'; c.fillRect(S.x, S.y, S.w, 2); c.fillRect(S.x, S.y + S.h - 2, S.w, 2);
    if (on) { c.strokeStyle = '#ffe08a'; c.lineWidth = 2; c.strokeRect(S.x - 2, S.y - 2, S.w + 4, S.h + 4); }
    const sz = Math.min(S.w, S.h - 16), R = S.kind === 'item' ? { kind: 'item', id: S.it.id } : { kind: 'skin', slot: S.slot, id: S.s.id };
    geoIconDraw(c, R, S.x + (S.w - sz) / 2, S.y + 4, sz, !got);
    c.font = '600 9px "Pixelify Sans", system-ui, sans-serif'; c.textAlign = 'center'; c.fillStyle = got ? '#eadfce' : 'rgba(234,223,206,.35)';
    const nm = got ? (S.kind === 'item' ? S.it.name : S.s.name) : '???'; c.fillText(nm.length > 16 ? nm.slice(0, 15) + '…' : nm, S.x + S.w / 2, S.y + S.h - 6);
    if (S.kind === 'item' && got > 1) { c.font = '700 10px "Pixelify Sans", system-ui, sans-serif'; c.fillStyle = '#ffe08a'; c.fillText(`×${got}`, S.x + S.w - 12, S.y + 13); }
    if (on) { c.font = '700 9px "Pixelify Sans", system-ui, sans-serif'; c.fillStyle = '#ffe08a'; c.fillText('WEARING', S.x + S.w / 2, S.y + 11); }
    c.textAlign = 'left';
  }
  if (gd.sel) { const S = gd.sel, t = S.kind === 'item' ? S.it.t : Math.max(0, S.s.t), got = S.kind === 'item' ? G.items[S.it.id] : hasSkin(S.slot, S.s);
    const s = got ? `${S.kind === 'item' ? S.it.name : S.s.name} · ${S.s && S.s.t < 0 ? 'starter' : GEO_TIERS[t].name}${S.kind === 'item' ? ` · found ${got}` : ''}` : `Not found yet · ${GEO_TIERS[t].name} · comes out of geodes`;
    geoText(c, s, gd.W / 2, gd.H - 16, 13, `rgb(${GEO_TIERS[t].hi})`); }
}
const geoIconCache = {};
// ---- pixel icons ----
// v49: every find and skin is drawn on a 24x24 grid and shown at 2 screen px per pixel (48 px), the game's pixel size
// everywhere (v48 stretched an 18x18 drawing up to 5-6 px per pixel in the reveal, which looked like a different game).
// The shapes are still designed on an 18 grid and sampled finer; the shading is worked out from each pixel's depth
// inside the shape: a lit rim on the top left, a shaded rim on the bottom right, soft steps inward, a highlight pixel
// or two, a dark outline and a one-pixel drop shadow.
const ICON_N = 24;
function geoIconCv(key, mask, colAt) {
  key += ':' + ICON_N; if (geoIconCache[key]) return geoIconCache[key];
  const N = ICON_N, k = 18 / N, cv = document.createElement('canvas'); cv.width = cv.height = N; const c = cv.getContext('2d'), id = c.createImageData(N, N), D = id.data;
  const inside = new Uint8Array(N * N), dist = new Uint8Array(N * N).fill(99);
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) inside[y * N + x] = mask((x + 0.5) * k, (y + 0.5) * k) ? 1 : 0;
  const In = (x, y) => x >= 0 && y >= 0 && x < N && y < N && inside[y * N + x];
  // depth: steps from the outside (two chamfer passes)
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) { const q = y * N + x; if (!inside[q]) { dist[q] = 0; continue; } let d = 99; if (!In(x - 1, y) || !In(x, y - 1)) d = 1; else d = Math.min(dist[q - 1], dist[q - N], x > 0 && y > 0 ? dist[q - N - 1] : 99) + 1; dist[q] = Math.min(dist[q], d); }
  for (let y = N - 1; y >= 0; y--) for (let x = N - 1; x >= 0; x--) { const q = y * N + x; if (!inside[q]) continue; let d = (!In(x + 1, y) || !In(x, y + 1)) ? 1 : Math.min(dist[q + 1], dist[q + N]) + 1; dist[q] = Math.min(dist[q], d); }
  const Dd = (x, y) => In(x, y) ? dist[y * N + x] : 0;
  const set = (x, y, col, a = 255) => { const d = (y * N + x) * 4; D[d] = col[0]; D[d + 1] = col[1]; D[d + 2] = col[2]; D[d + 3] = a; };
  let spec = 0;
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    if (!In(x, y)) continue;
    const base = colAt((x + 0.5) * k, (y + 0.5) * k), d = Dd(x, y), sl = (Dd(x - 1, y) + Dd(x, y - 1)) - (Dd(x + 1, y) + Dd(x, y + 1)); // < 0: this side faces the top left
    let col = base;
    if (d === 1) col = sl < 0 || !In(x - 1, y) || !In(x, y - 1) ? mixc(base, [255, 250, 235], 0.4) : mixc(base, [8, 4, 10], 0.42);
    else if (d === 2) col = sl < 0 ? mixc(base, [255, 250, 235], 0.16) : sl > 0 ? mixc(base, [8, 4, 10], 0.2) : base;
    else col = mixc(base, [8, 4, 10], Math.max(0, 0.08 - d * 0.01));
    if (d === 2 && sl < 0 && spec < 2 && x + y < N * 0.9 && hash(x * 7 + key.length, y) > 0.55) { col = [255, 255, 250]; spec++; }
    set(x, y, col);
  }
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) { if (In(x, y)) continue;
    if (In(x - 1, y) || In(x + 1, y) || In(x, y - 1) || In(x, y + 1)) set(x, y, [20, 12, 8]);
    else if (In(x - 1, y - 1) && !In(x, y - 1) && !In(x - 1, y)) set(x, y, [20, 12, 8], 120); }
  // the drop shadow: one pixel down and right of the outline
  const al = new Uint8Array(N * N); for (let q = 0; q < N * N; q++) al[q] = D[q * 4 + 3];
  for (let y = 1; y < N; y++) for (let x = 1; x < N; x++) { const q = y * N + x; if (!al[q] && al[q - N - 1] === 255) set(x, y, [0, 0, 0], 90); }
  c.putImageData(id, 0, 0);
  return geoIconCache[key] = cv;
}
function geoIconDraw(c, R, x, y, size, dark) {
  let cv;
  if (R.kind === 'item') cv = geoItemIcon(GEO_ITEM[R.id]);
  else if (R.kind === 'skin') cv = geoSkinIcon(R.slot, skinOf(R.slot, R.id));
  else if (R.kind === 'bone') cv = geoIconCv('bone', (x, y) => { const d = (px, py, qx, qy, w) => { const t = clamp(((x - px) * (qx - px) + (y - py) * (qy - py)) / ((qx - px) ** 2 + (qy - py) ** 2), 0, 1); return Math.hypot(x - px - t * (qx - px), y - py - t * (qy - py)) < w; }; return d(4, 4, 14, 14, 2) || Math.hypot(x - 3.5, y - 5) < 2.2 || Math.hypot(x - 5, y - 3.5) < 2.2 || Math.hypot(x - 13, y - 14.5) < 2.2 || Math.hypot(x - 14.5, y - 13) < 2.2; }, () => [226, 212, 180]);
  else if (R.kind === 'coins') cv = geoIconCv('coins', (x, y) => Math.hypot(x - 7, y - 11) < 5.5 || Math.hypot(x - 11.5, y - 7) < 5.5, (x, y) => Math.hypot(x - 11.5, y - 7) < 5.5 ? (Math.hypot(x - 11.5, y - 7) < 3.5 ? [255, 214, 100] : [230, 170, 50]) : (Math.hypot(x - 7, y - 11) < 3.5 ? [240, 190, 80] : [200, 140, 40]));
  else cv = geoIconCv('gems' + (R.ru ? 'r' : 'e'), (x, y) => Math.abs(x - 9) + Math.abs(y - 9) * 0.8 < 7, (x, y) => { const base = R.ru ? [220, 40, 70] : [50, 200, 120]; return x + y < 15 ? mixc(base, [255, 255, 255], 0.35) : base; });
  const pp = Math.max(size >= 36 ? 2 : 1, Math.floor(size / ICON_N)), sz = ICON_N * pp; x += (size - sz) / 2; y += (size - sz) / 2; // whole pixels only
  c.save(); c.imageSmoothingEnabled = false;
  if (dark) { c.globalAlpha = 0.9; c.filter = 'brightness(0)'; }
  c.drawImage(cv, Math.round(x / pp) * pp, Math.round(y / pp) * pp, sz, sz); c.restore();
  if (dark) { c.font = `700 ${Math.round(size * 0.4)}px "Pixelify Sans", system-ui, sans-serif`; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillStyle = 'rgba(234,223,206,.35)'; c.fillText('?', x + size / 2, y + size / 2); c.textAlign = 'left'; c.textBaseline = 'alphabetic'; }
}
function geoItemIcon(it) {
  const [D, M, Li, A] = it.c, sh = it.shape, mix = mixc;
  const S = {
    crystal: [(x, y) => { const p = (cx, top, w) => Math.abs(x - cx) < w && y > top + Math.abs(x - cx) * 1.2 && y < 16; return p(9, 1.5, 2.6) || p(5, 6, 2) || p(13.2, 5, 2.1) || (y > 14 && y < 17 && x > 2 && x < 16); },
      (x, y) => { if (y > 14) return [90, 84, 78]; const inC = Math.abs(x - 9) < 2.6 && y > 1.5 + Math.abs(x - 9) * 1.2; if (inC) return x < 9 ? Li : M; return x < 9 ? mix(M, D, 0.35) : D; }],
    cubes: [(x, y) => (x > 2 && x < 10 && y > 7 && y < 15) || (x > 8 && x < 16 && y > 4 && y < 12) || (x > 5 && x < 12 && y > 10 && y < 17), (x, y) => ((Math.floor(x) + Math.floor(y)) % 5 === 0 ? Li : (x > 8 && y < 12) ? M : mix(M, D, 0.4))],
    slice: [(x, y) => Math.hypot((x - 9) / 7.5, (y - 9) / 6.5) < 1, (x, y) => { const r = Math.hypot((x - 9) / 7.5, (y - 9) / 6.5); return r < 0.3 ? A : [D, M, Li, M, Li, D][Math.floor(r * 6) % 6]; }],
    pebble: [(x, y) => Math.hypot((x - 9) / 7.5, (y - 9.5) / 6) < 1, (x, y) => it.stripe ? (Math.floor(x * 0.9 + y * 0.3) % 3 === 0 ? Li : Math.floor(x * 0.9 + y * 0.3) % 3 === 1 ? M : D) : (hash(Math.floor(x / 2), Math.floor(y / 2)) > 0.75 ? A : hash(Math.floor(x), Math.floor(y)) > 0.6 ? Li : M)],
    spiral: [(x, y) => Math.hypot(x - 9, y - 9) < 7.5, (x, y) => { const a = Math.atan2(y - 9, x - 9), r = Math.hypot(x - 9, y - 9), s = (r - (a + Math.PI) * 0.8) % 2.6; return Math.abs(s) < 0.6 ? D : r < 2 ? D : mix(Li, M, r / 8); }],
    bug: [(x, y) => Math.hypot((x - 9) / 5.5, (y - 9.5) / 7.5) < 1 || (y > 3 && y < 6.5 && Math.abs(x - 9) < 6.5 - (y - 3)), (x, y) => (Math.round(y) % 2 === 0 && y > 6 ? D : Math.abs(x - 9) < 1.6 ? Li : M)],
    amber: [(x, y) => Math.hypot((x - 9) / 7, (y - 9.5) / 7.5) < 1 + Math.sin(Math.atan2(y - 9, x - 9) * 3) * 0.06, (x, y) => (Math.hypot(x - 9, y - 10) < 2.2 || (Math.abs(y - 10) < 0.6 && Math.abs(x - 9) < 4.5) || (Math.abs(x - 9) < 0.6 && y > 6 && y < 7.6)) ? A : x + y < 12 ? Li : M],
    gem: [(x, y) => y > 3 && y < 15.5 && (y < 7 ? Math.abs(x - 9) < 4 + (y - 3) * 1.1 : Math.abs(x - 9) < 8.4 - (y - 7) * 1.0), (x, y) => (hash(Math.floor(x), Math.floor(y)) > 0.82 ? A : y < 7 ? Li : ((Math.floor(x) + Math.floor(y)) % 4 < 2 ? M : D))],
    meteor: [(x, y) => Math.hypot((x - 9) / 7.5, (y - 9) / 6.5) < 1 + (hash(Math.floor(Math.atan2(y - 9, x - 9) * 3) + 9, 3) - 0.5) * 0.25, (x, y) => (vnoise(x * 0.6, y * 0.6) > 0.66 ? D : hash(Math.floor(x), Math.floor(y)) > 0.9 ? A : x + y < 13 ? Li : M)],
    cabochon: [(x, y) => Math.hypot((x - 9) / 7.5, (y - 9.5) / 6.5) < 1, (x, y) => { const dx = x - 7.5, dy = y - 7.5; return (Math.abs(dx) < 0.7 && Math.abs(dy) < 3.5) || (Math.abs(dy) < 0.7 && Math.abs(dx) < 3.5) || (Math.abs(Math.abs(dx) - Math.abs(dy)) < 0.6 && Math.abs(dx) < 2.2) ? A : mix(Li, D, Math.hypot(x - 7, y - 7) / 9); }],
    eye: [(x, y) => Math.hypot(x - 9, y - 9) < 7.5, (x, y) => (Math.abs(x - 9) < 1.2 - Math.abs(y - 9) * 0.05 && Math.abs(y - 9) < 5.5) ? A : mix(Li, D, Math.hypot(x - 9, y - 9) / 8)],
    idol: [(x, y) => Math.hypot(x - 9, y - 4.5) < 3.2 || (y > 7 && y < 13 && Math.abs(x - 9) < 2.5 + (y - 7) * 0.35) || (y >= 13 && y < 16.5 && Math.abs(x - 9) < 5.5) || (y > 8 && y < 10 && Math.abs(x - 9) < 6), (x, y) => (Math.abs(y - 4.5) < 0.6 && Math.abs(Math.abs(x - 9) - 1.3) < 0.6) ? A : x < 9 ? Li : M],
    skull: [(x, y) => Math.hypot((x - 9) / 6.5, (y - 7.5) / 6) < 1 || (y > 11 && y < 16 && Math.abs(x - 9) < 4), (x, y) => (Math.hypot(x - 6.5, y - 8.5) < 1.7 || Math.hypot(x - 11.5, y - 8.5) < 1.7 || (y > 13.5 && y < 15 && Math.floor(x) % 2 === 0) || (Math.abs(x - 9) < 0.7 && y > 10.5 && y < 12.5)) ? A : mix(Li, M, (x + y) / 26)],
    egg: [(x, y) => Math.hypot((x - 9) / 6, (y - 9.5) / (y < 9.5 ? 7.5 : 6.5)) < 1, (x, y) => { const f = Math.sin(x * 1.3 + y * 0.4) + Math.sin(y * 0.9); return f > 1.1 ? A : f > 0.2 ? Li : f > -0.8 ? M : D; }]
  }[sh];
  return geoIconCv('i' + it.id, S[0], S[1]);
}
function geoSkinIcon(slot, s) {
  if (slot === 'pick') {
    const head = s.head || [[90, 98, 108], [170, 180, 190], [70, 76, 84]];
    return geoIconCv('sp' + s.id, (x, y) => (Math.abs((x - 9) - (y - 9) * -0.0) < 1.3 && y > 4 && y < 17) || (y > 2.5 && y < 6 && Math.abs(x - 9) < 7.5 - Math.abs(y - 4.2) * 1.5), (x, y) => y >= 6 ? [140, 92, 52] : mixc(head[1], head[2], clamp((x - 2) / 14, 0, 1)));
  }
  const a = hx(s.a || '#a5845a'), b = hx(s.b || '#5e4329');
  return geoIconCv('sk' + s.id, (x, y) => Math.hypot((x - 9) / 6.5, (y - 11) / 5.8) < 1 || (y > 3 && y < 6.5 && Math.abs(x - 9) < 3), (x, y) => { if (y < 6.5 && y > 4.4 && y < 5.6) return [200, 160, 90]; let c = mixc(a, b, clamp((x + y - 8) / 18, 0, 1)); if (s.stars && hash(Math.floor(x), Math.floor(y)) > 0.88) c = [255, 240, 180]; if (s.scales && (Math.floor(x) + Math.floor(y) * 2) % 4 === 0) c = mixc(c, [0, 0, 0], 0.3); return c; });
}
// ---- the crate of geodes in the shop ----
function geoCrateBox() { const fy = shop.floorRow * CS, w = Math.max(60, Math.min(96, SW * 0.1)), x1 = -SW * 0.06, x0 = x1 - w; return { x0, x1, y0: fy - w * 0.62, y1: fy, w }; }
function drawGeoCrate() {
  const B = geoCrateBox(), P = 3, h = B.y1 - B.y0, x0 = Math.round(B.x0), y0 = Math.round(B.y0), w = Math.round(B.w), box = (x, y, ww, hh, col) => { ctx.fillStyle = col; ctx.fillRect(Math.round(x), Math.round(y), Math.round(ww), Math.round(hh)); };
  // geodes heaped in the crate, one cut open and glowing
  const heap = [[0.22, 0.05, 0.2, [128, 116, 102]], [0.5, -0.04, 0.22, [104, 108, 132]], [0.78, 0.06, 0.18, [128, 116, 102]], [0.36, 0.14, 0.17, [86, 66, 60]], [0.65, 0.16, 0.16, [128, 116, 102]]];
  heap.forEach(([fx, fy, fr, col], k) => { const cx = x0 + fx * w, cy = y0 + fy * h, r = fr * w;
    box(cx - r, cy - r * 0.8, r * 2, r * 1.8, rgb(mixc(col, [0, 0, 0], 0.45))); box(cx - r + P, cy - r * 0.8 + P, r * 2 - P * 2, r * 1.8 - P * 2, rgb(col)); box(cx - r + P, cy - r * 0.8 + P, r - P, P, rgb(mixc(col, [255, 255, 255], 0.3)));
    if (k === 1) { const tw = 0.6 + 0.4 * Math.sin(tNow * 3); box(cx - r * 0.55, cy - r * 0.45, r * 1.1, r * 0.95, '#f0e8ff'); box(cx - r * 0.4, cy - r * 0.32, r * 0.8, r * 0.7, '#b46cff'); box(cx - r * 0.15, cy - r * 0.1, r * 0.3, r * 0.25, '#3a1460');
      ctx.save(); ctx.globalCompositeOperation = 'lighter'; const g = ctx.createRadialGradient(cx, cy, 2, cx, cy, r * 3); g.addColorStop(0, `rgba(190,120,255,${0.35 * tw})`); g.addColorStop(1, 'rgba(190,120,255,0)'); ctx.fillStyle = g; ctx.fillRect(cx - r * 3, cy - r * 3, r * 6, r * 6); ctx.restore(); } });
  // the crate: slats, corner posts, a stencilled front
  const cy0 = y0 + h * 0.28;
  box(x0, cy0, w, B.y1 - cy0, WOOD ? rgb(WOOD.mid) : '#7a5030');
  for (let y = cy0; y < B.y1; y += 8) { box(x0, y, w, 1, rgb(WOOD.deep)); box(x0, y + 1, w, 1, rgb(WOOD.lit)); }
  box(x0, cy0, P * 2, B.y1 - cy0, rgb(WOOD.hi)); box(x0 + w - P * 2, cy0, P * 2, B.y1 - cy0, rgb(WOOD.dk)); box(x0, cy0, w, P, rgb(WOOD.hi)); box(x0, B.y1 - P, w, P, rgb(WOOD.line));
  ctx.font = '700 10px "Pixelify Sans", system-ui, sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillStyle = 'rgba(30,16,6,.75)'; ctx.fillText('GEODES', x0 + w / 2, (cy0 + B.y1) / 2 + 1);
  // the sign above, and what's waiting
  const st = geoStock(), free = geoFreeReady(), sy = y0 - 30;
  box(x0 + w * 0.15, sy, w * 0.7, 18, rgb(WOOD.dk)); box(x0 + w * 0.15 + 2, sy + 2, w * 0.7 - 4, 14, rgb(WOOD.lit)); box(x0 + w * 0.3, sy + 18, 2, y0 - sy - 18, rgb(WOOD.deep)); box(x0 + w * 0.7 - 2, sy + 18, 2, y0 - sy - 18, rgb(WOOD.deep));
  ctx.fillStyle = '#2a170a'; ctx.font = '700 9px "Pixelify Sans", system-ui, sans-serif'; ctx.fillText('CRACK ONE', x0 + w / 2, sy + 9.5);
  if (free || st) { const a = 0.7 + 0.3 * Math.sin(tNow * 5), t = free ? 'FREE TODAY' : `${st} TO CRACK`, tw = ctx.measureText(t).width + 12; ctx.fillStyle = free ? `rgba(255,214,110,${a})` : `rgba(184,35,28,${a})`; rr(x0 + w / 2 - tw / 2, sy - 18, tw, 15, 7); ctx.fill(); ctx.fillStyle = free ? '#3a2208' : '#fff'; ctx.fillText(t, x0 + w / 2, sy - 10); }
  ctx.fillStyle = 'rgba(234,223,206,.5)'; ctx.font = '600 10px "Pixelify Sans", system-ui, sans-serif'; ctx.fillText('Tap to crack geodes', x0 + w / 2, B.y1 + 12);
  ctx.textAlign = 'left'; ctx.textBaseline = 'alphabetic';
  shop.geoBox = { x0: x0 - 6, x1: x0 + w + 6, y0: sy - 20, y1: B.y1 };
}
// a geode turns up in the wall now and then: it pops out and goes to the crate
var geoFindsLeft = 2, geoFly = [];
function geoFind(x, y) {
  geoFindsLeft--; const T = GEO_TYPES[0]; save.geo.stock[T.k]++; persist();
  geoFly.push({ x, y, t0: tNow, T }); spawnSparks(x, y, 0, -220, 12, false); flashes.push({ x, y, t: 0, R: 26 });
  popups.push({ x, y: y - 24, text: `${T.name} found! Crack it at the shop`, t: 0, big: true }); sfx('fossilFind', 1, 0.3); buzz(40);
}
function drawGeoFly() {
  for (let k = geoFly.length - 1; k >= 0; k--) { const f = geoFly[k]; f.t = tNow - f.t0; if (f.t > 1.6) { geoFly.splice(k, 1); continue; }
    const u = Math.max(0, f.t - 0.5) / 1.1, e = u * u, x = f.x + (camX + 30 - f.x) * e, y = f.y - Math.sin(Math.min(1, f.t / 0.5) * Math.PI / 2) * 40 + (30 - f.y + 40) * e, r = 9 * (1 - e * 0.5);
    ctx.fillStyle = rgb(mixc(f.T.shell, [0, 0, 0], 0.4)); ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fill(); ctx.fillStyle = rgb(f.T.shell); ctx.beginPath(); ctx.arc(x - 1, y - 1, r - 2, 0, Math.PI * 2); ctx.fill();
    ctx.save(); ctx.globalCompositeOperation = 'lighter'; ctx.fillStyle = 'rgba(190,140,255,.35)'; ctx.beginPath(); ctx.arc(x, y, r * 2, 0, Math.PI * 2); ctx.fill(); ctx.restore(); }
}

const storeBtn = document.getElementById('storeBtn');
storeBtn.addEventListener('click', () => { sfx('click', 1, 0.05); treeOpen(); document.getElementById('treeX').focus(); });
const museumBtn = document.getElementById('museumBtn');
museumBtn.addEventListener('click', () => { museumOpen(); document.getElementById('museumX').focus(); });
const sortBtn = document.getElementById('sortBtn');
sortBtn.addEventListener('click', () => { sortOpen(); });
window.addEventListener('keydown', e => { if (mu.open && (e.key === 'ArrowLeft' || e.key === 'ArrowRight')) { muGo(mu.page + (e.key === 'ArrowLeft' ? -1 : 1)); return; } if (e.key !== 'Escape') return; if (setg.open) { setgClose(); return; } if (gd.open) geoClose(); else if (so.open) sortClose(false); else if (mu.open) museumClose(); else if (fg.open) { if (fg.result) forgeClose(); else forgeFinish(true); } else if (tree.open) treeClose(); });
window.addEventListener('resize', () => { if (tree.open) treeResize(); if (fg.open) forgeResize(); if (mu.open) museumResize(); if (so.open) sortResize(); if (gd.open) geoResize(); });
updateHud();
navEl.addEventListener('click', () => { camTarget = camTarget < 0 ? 0 : -SW; });
