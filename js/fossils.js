"use strict";
// Part of Pickaxe Pit. All js/ files share one global scope, loaded in the order index.html lists them. See CLAUDE.md.
// ---------- skeletons: whole species, found one piece at a time ----------
// Every species is drawn from a few bone shapes on a grid of blocks (one block = one cell of the wall). Each shape
// belongs to a piece; a piece is what one wall holds. A piece id starting with '~' is the far side (drawn darker).
// ops: line(width, x1,y1, x2,y2, ...), ell(cx,cy,rx,ry), poly(x1,y1, ...), vert(size, gap, x1,y1, ...) a chain of
// vertebrae, hole(cx,cy,rx,ry) clears whatever is there.
function rasterSpecies(sp) {
  const w = sp.w, h = sp.h, g = new Int8Array(w * h), far = new Uint8Array(w * h);
  const ids = sp.pieces.map(p => p[0]);
  const segD = (px, py, ax, ay, bx, by) => { const dx = bx - ax, dy = by - ay, L = dx * dx + dy * dy; let t = L ? ((px - ax) * dx + (py - ay) * dy) / L : 0; t = t < 0 ? 0 : t > 1 ? 1 : t; const qx = ax + dx * t - px, qy = ay + dy * t - py; return Math.sqrt(qx * qx + qy * qy); };
  const inPoly = (px, py, P) => { let c = false; for (let i = 0, j = P.length - 2; i < P.length; j = i, i += 2) { const xi = P[i], yi = P[i + 1], xj = P[j], yj = P[j + 1]; if ((yi > py) !== (yj > py) && px < (xj - xi) * (py - yi) / (yj - yi) + xi) c = !c; } return c; };
  for (const [op, pc, ...a] of sp.draw) {
    const isFar = pc && pc[0] === '~', v = pc ? ids.indexOf(isFar ? pc.slice(1) : pc) + 1 : 0;
    if (pc && v <= 0) throw new Error('no piece ' + pc);
    let test;
    // v50: in the wall a block is the smallest thing there is, so thin bones are widened to stay in one piece
    if (op === 'line') { const r = Math.max(a[0], 0.95) / 2; test = (px, py) => { for (let k = 1; k + 3 < a.length; k += 2) if (segD(px, py, a[k], a[k + 1], a[k + 2], a[k + 3]) <= r) return true; return false }; }
    else if (op === 'ell') { const rx = Math.max(a[2], 0.5), ry = Math.max(a[3], 0.5); test = (px, py) => ((px - a[0]) / rx) ** 2 + ((py - a[1]) / ry) ** 2 <= 1; }
    else if (op === 'gap') test = (px, py) => segD(px, py, a[1], a[2], a[3], a[4]) <= a[0] / 2; // v44: a seam between plates
    else if (op === 'hole') test = (px, py) => ((px - a[0]) / a[2]) ** 2 + ((py - a[1]) / a[3]) ** 2 <= 1;
    else if (op === 'poly') test = (px, py) => inPoly(px, py, a);
    else if (op === 'vert') { // blocks of `size` every size+gap along the line
      const pts = []; const step = a[0] + a[1];
      for (let k = 2; k + 3 < a.length; k += 2) { const dx = a[k + 2] - a[k], dy = a[k + 3] - a[k + 1], L = Math.hypot(dx, dy); for (let s = 0; s < L; s += step) pts.push(a[k] + dx * s / L, a[k + 1] + dy * s / L); }
      pts.push(a[a.length - 2], a[a.length - 1]);
      test = (px, py) => { for (let k = 0; k < pts.length; k += 2) if (Math.abs(px - pts[k]) <= a[0] / 2 && Math.abs(py - pts[k + 1]) <= a[0] / 2) return true; return false; };
    }
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (test(x + 0.5, y + 0.5)) { g[y * w + x] = v; far[y * w + x] = isFar ? 1 : 0; }
  }
  // each piece: its box in the drawing and its mask ('#' bone, 'o' shaded bone: an underside or the far side)
  sp.g = g; sp.far = far;
  sp.P = sp.pieces.map(([pid, name], k) => {
    let x0 = w, y0 = h, x1 = -1, y1 = -1;
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (g[y * w + x] === k + 1) { x0 = Math.min(x0, x); y0 = Math.min(y0, y); x1 = Math.max(x1, x); y1 = Math.max(y1, y); }
    const mask = [];
    for (let y = y0; y <= y1; y++) { let row = ''; for (let x = x0; x <= x1; x++) { const i = y * w + x; row += g[i] !== k + 1 ? '.' : (far[i] || (y + 1 < h && !g[i + w])) ? 'o' : '#'; } mask.push(row); }
    return { id: sp.id + ':' + pid, pid, k, sp, short: name, name: (sp.short || (sp.id === 'rex' ? 'T. rex' : sp.id === 'raptor' ? 'Raptor' : sp.name)) + ' ' + name.toLowerCase(), x0, y0, mask };
  });
  // each block's place in its piece, in reading order (the same order the wall lists a piece's cells in)
  sp.ord = new Int16Array(w * h); const cnt = sp.P.map(() => 0);
  for (let i = 0; i < w * h; i++) if (g[i]) sp.ord[i] = cnt[g[i] - 1]++;
  sp.P.forEach((P, k) => { P.n = cnt[k]; });
}
