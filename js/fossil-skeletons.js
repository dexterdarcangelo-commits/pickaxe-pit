"use strict";
// Part of Pickaxe Pit. All js/ files share one global scope, loaded in the order index.html lists them. See CLAUDE.md.
// ---------- v50: skeletons rebuilt bone by bone ----------
// Dexter: "those bones don't look accurate at all". The old body plans were sticks and blobs. beast() now builds a
// skeleton the way a mount is put together: a vertebral column (centra with neural spines, chevrons under the tail,
// elongated neck vertebrae), ribs that curve back and are longest mid-chest, a real pelvis (ilium blade, pubis and
// ischium, bird-hipped or lizard-hipped as the animal really was), a scapula, limb bones with knobbly joints set at
// the right angles (knees forward, ankles back, toes on the ground), and skulls drawn from their real profiles with
// the eye socket, the openings in front of it, the nostril, a separate lower jaw and teeth.
// Facing right, ground at h. Units are wall blocks; skulls are drawn in skull lengths (s) from the back of the skull.
const PIECE_NAMES = { skull: 'Skull', neck: 'Neck', back: 'Backbone', ribs: 'Rib cage', arms: 'Arms', hips: 'Hips', legs: 'Legs', tail: 'Tail', tip: 'Tail tip',
  front: 'Front legs', rear: 'Back legs', crest: 'Crest', sail: 'Sail', plates: 'Armour', club: 'Tail club', tusks: 'Tusks', wings: 'Wings', flippers: 'Flippers',
  fins: 'Fins', shield: 'Head shield', jaw: 'Jaw', claws: 'Claws', spine: 'Spine', body: 'Body', frill: 'Frill', legL: 'Left leg', legR: 'Right leg',
  plates1: 'Front plates', plates2: 'Back plates', spikes: 'Tail spikes' };
// skull profiles. top/bot: the cranium outline from the back of the skull over the snout and back along the tooth row;
// jaw: the lower jaw. Holes: [u, v, ru, rv]. Teeth: [from u, to u, length, upper?]. All in skull lengths.
const SKULLS = {
  theropod: (d, o) => ({
    cr: [0, -0.04, 0.01, -d * 0.78, 0.1, -d, 0.3, -d * 0.96, 0.52, -d * 0.76, 0.76, -d * (o.dish ? 0.4 : 0.52), 0.92, -d * 0.36, 1, -d * 0.16, 1, 0.01, 0.9, 0.05, 0.6, 0.07, 0.3, 0.08, 0.1, 0.09, 0.03, 0.16, -0.03, 0.06],
    jaw: [0.01, 0.12, 0.3, 0.11, 0.62, 0.1, 0.93, 0.07, 0.95, 0.11, 0.86, 0.15, 0.6, 0.19 + d * 0.1, 0.34, 0.2 + d * 0.18, 0.14, 0.2 + d * 0.18, 0.02, 0.2 + d * 0.12, -0.04, 0.16],
    holes: [[0.13, -d * 0.36, 0.05, d * 0.27], [0.28, -d * 0.6, 0.055, Math.min(0.075, d * 0.2)], [0.5, -d * 0.32, 0.13, d * 0.22], [0.9, -d * 0.2, 0.04, 0.03], [0.3, 0.155 + d * 0.06, 0.07, 0.025]],
    teeth: [[0.36, 0.96, 0.07 + d * 0.06, 1], [0.4, 0.92, 0.05, 0]] }),
  long: () => ({ // spinosaurus, coelophysis: a long low snout
    cr: [0, -0.04, 0.02, -0.18, 0.12, -0.23, 0.28, -0.2, 0.48, -0.12, 0.78, -0.08, 0.93, -0.1, 1, -0.04, 0.99, 0.03, 0.6, 0.05, 0.2, 0.07, 0.03, 0.12, -0.03, 0.05],
    jaw: [0.01, 0.09, 0.4, 0.075, 0.97, 0.05, 0.98, 0.09, 0.6, 0.11, 0.25, 0.14, 0.05, 0.16, -0.03, 0.12],
    holes: [[0.08, -0.1, 0.04, 0.06], [0.19, -0.14, 0.045, 0.05], [0.34, -0.08, 0.07, 0.035], [0.56, -0.08, 0.05, 0.02]], teeth: [[0.4, 0.98, 0.06, 1], [0.5, 0.95, 0.04, 0]] }),
  ceratops: () => ({
    cr: [0, -0.1, 0.14, -0.3, 0.34, -0.34, 0.54, -0.28, 0.7, -0.2, 0.84, -0.12, 0.96, -0.02, 1, 0.06, 0.95, 0.1, 0.86, 0.07, 0.6, 0.1, 0.32, 0.14, 0.1, 0.16, 0.02, 0.1],
    jaw: [0.1, 0.15, 0.5, 0.12, 0.88, 0.09, 0.97, 0.12, 0.9, 0.17, 0.66, 0.22, 0.45, 0.3, 0.32, 0.22, 0.12, 0.24],
    holes: [[0.32, -0.19, 0.06, 0.07], [0.78, -0.08, 0.06, 0.05], [0.18, -0.06, 0.05, 0.06]], teeth: [] }),
  parrot: () => ({ // psittacosaurus: short, deep, a parrot beak and cheek horns
    cr: [0, -0.08, 0.12, -0.32, 0.36, -0.4, 0.64, -0.34, 0.86, -0.22, 0.99, -0.06, 0.98, 0.1, 0.9, 0.08, 0.62, 0.1, 0.38, 0.14, 0.24, 0.3, 0.16, 0.16, 0.03, 0.12],
    jaw: [0.2, 0.17, 0.6, 0.13, 0.88, 0.11, 0.92, 0.2, 0.7, 0.28, 0.44, 0.3, 0.24, 0.26],
    holes: [[0.36, -0.18, 0.09, 0.09], [0.12, -0.12, 0.05, 0.07]], teeth: [] }),
  hadro: () => ({ // a duck bill
    cr: [0, -0.1, 0.12, -0.26, 0.34, -0.28, 0.58, -0.2, 0.82, -0.14, 0.97, -0.09, 1.02, -0.01, 0.98, 0.04, 0.84, 0.04, 0.6, 0.08, 0.3, 0.12, 0.08, 0.15, 0.02, 0.08],
    jaw: [0.08, 0.15, 0.5, 0.1, 0.9, 0.06, 0.92, 0.11, 0.62, 0.17, 0.4, 0.2, 0.3, 0.06, 0.24, 0.22, 0.08, 0.22],
    holes: [[0.3, -0.15, 0.06, 0.06], [0.14, -0.08, 0.04, 0.07]], teeth: [] }),
  iguano: () => ({
    cr: [0, -0.1, 0.16, -0.28, 0.42, -0.3, 0.72, -0.22, 0.93, -0.12, 1, 0.02, 0.9, 0.05, 0.55, 0.08, 0.2, 0.13, 0.04, 0.14],
    jaw: [0.05, 0.14, 0.5, 0.1, 0.88, 0.07, 0.9, 0.12, 0.6, 0.16, 0.4, 0.22, 0.32, 0.06, 0.26, 0.22, 0.06, 0.22],
    holes: [[0.3, -0.17, 0.06, 0.065], [0.84, -0.09, 0.08, 0.04], [0.14, -0.08, 0.04, 0.07], [0.5, -0.12, 0.04, 0.03]], teeth: [[0.4, 0.75, 0.04, 1]] }),
  dome: () => ({ // pachycephalosaurus: the thick dome, ringed with knobs
    cr: [0, -0.04, -0.03, -0.3, 0.06, -0.56, 0.26, -0.7, 0.46, -0.62, 0.6, -0.42, 0.78, -0.24, 0.96, -0.1, 1, 0.03, 0.86, 0.06, 0.5, 0.1, 0.2, 0.12, 0.04, 0.14],
    jaw: [0.08, 0.13, 0.5, 0.1, 0.86, 0.08, 0.86, 0.14, 0.55, 0.2, 0.2, 0.22],
    holes: [[0.5, -0.27, 0.07, 0.07]], teeth: [[0.6, 0.95, 0.04, 1]], knobs: [[-0.02, -0.42], [0.0, -0.22], [0.05, -0.6], [0.14, -0.7], [0.8, -0.25], [0.88, -0.2], [0.94, -0.14], [0.66, -0.4]] }),
  ankylo: () => ({ // low and wide, horns at the back corners
    cr: [0, -0.06, -0.08, -0.36, 0.1, -0.3, 0.4, -0.34, 0.72, -0.28, 0.94, -0.16, 1.02, 0, 0.9, 0.05, 0.5, 0.1, 0.22, 0.12, 0.14, 0.32, 0.06, 0.12],
    jaw: [0.2, 0.12, 0.6, 0.1, 0.9, 0.07, 0.88, 0.13, 0.6, 0.18, 0.3, 0.2],
    holes: [[0.32, -0.16, 0.05, 0.05], [0.86, -0.08, 0.05, 0.04]], teeth: [], knobs: [[0.2, -0.33], [0.5, -0.33], [0.66, -0.3], [0.08, -0.2]] }),
  stego: () => ({ // tiny, low and narrow
    cr: [0, -0.08, 0.14, -0.22, 0.4, -0.21, 0.7, -0.13, 0.94, -0.06, 1.01, 0.03, 0.86, 0.05, 0.4, 0.09, 0.1, 0.12, 0.02, 0.06],
    jaw: [0.08, 0.12, 0.5, 0.09, 0.9, 0.07, 0.86, 0.12, 0.5, 0.15, 0.14, 0.17],
    holes: [[0.27, -0.11, 0.06, 0.06], [0.5, -0.07, 0.05, 0.03], [0.88, -0.04, 0.04, 0.03]], teeth: [[0.45, 0.8, 0.03, 1]] }),
  brachio: () => ({ // the tall arch over the nostrils
    cr: [0, -0.06, 0.04, -0.3, 0.22, -0.44, 0.4, -0.78, 0.56, -0.72, 0.66, -0.46, 0.84, -0.26, 1, -0.1, 1, 0.06, 0.88, 0.08, 0.5, 0.1, 0.14, 0.12],
    jaw: [0.1, 0.12, 0.5, 0.1, 0.98, 0.08, 0.96, 0.15, 0.6, 0.19, 0.2, 0.2],
    holes: [[0.46, -0.52, 0.08, 0.13], [0.24, -0.26, 0.07, 0.08], [0.62, -0.2, 0.06, 0.06], [0.1, -0.16, 0.04, 0.08]], teeth: [[0.66, 0.99, 0.07, 1], [0.7, 0.97, 0.05, 0]] }),
  diplo: () => ({ // long and low, nostrils on top
    cr: [0, -0.08, 0.08, -0.3, 0.24, -0.36, 0.4, -0.28, 0.68, -0.18, 0.93, -0.12, 1.01, 0.01, 0.95, 0.06, 0.6, 0.07, 0.2, 0.1, 0.02, 0.08],
    jaw: [0.1, 0.1, 0.6, 0.08, 0.96, 0.07, 0.94, 0.13, 0.6, 0.14, 0.2, 0.17],
    holes: [[0.3, -0.29, 0.06, 0.04], [0.19, -0.18, 0.06, 0.07], [0.48, -0.12, 0.08, 0.04], [0.07, -0.14, 0.03, 0.07]], teeth: [[0.8, 1.0, 0.06, 1], [0.82, 0.97, 0.05, 0]] }),
  mammoth: () => ({ // a tall domed head, short face, tusks out of the bottom of the face
    cr: [0, 0.1, -0.1, -0.25, 0, -0.55, 0.22, -0.72, 0.5, -0.66, 0.7, -0.42, 0.85, -0.05, 0.9, 0.3, 0.85, 0.55, 0.68, 0.58, 0.56, 0.32, 0.36, 0.25, 0.12, 0.24],
    jaw: [0.08, 0.26, 0.46, 0.3, 0.56, 0.44, 0.48, 0.58, 0.26, 0.62, 0.08, 0.5, 0.02, 0.34],
    holes: [[0.56, -0.08, 0.07, 0.07]], teeth: [], mouth: false }),
  cat: () => ({ // smilodon: domed, a sagittal crest, the sabres
    cr: [0, -0.04, 0.04, -0.3, 0.24, -0.44, 0.5, -0.38, 0.74, -0.26, 0.94, -0.13, 1, 0.01, 0.9, 0.08, 0.6, 0.1, 0.34, 0.08, 0.1, 0.12, 0.02, 0.12],
    jaw: [0.06, 0.14, 0.6, 0.12, 0.88, 0.11, 0.92, 0.26, 0.76, 0.22, 0.36, 0.22, 0.22, 0.14, 0.12, 0.24, 0.04, 0.22],
    holes: [[0.58, -0.18, 0.09, 0.09], [0.96, -0.05, 0.03, 0.04]], teeth: [[0.36, 0.6, 0.05, 1]] }),
  sloth: () => ({ // megatherium: long deep face, a deep lower jaw, the long cheekbone prong
    cr: [0, -0.04, 0.08, -0.3, 0.36, -0.36, 0.7, -0.3, 0.95, -0.2, 1.01, -0.05, 0.95, 0.05, 0.6, 0.08, 0.3, 0.08, 0.08, 0.12],
    jaw: [0.06, 0.12, 0.7, 0.1, 0.94, 0.08, 0.9, 0.2, 0.66, 0.44, 0.42, 0.4, 0.2, 0.3, 0.08, 0.3],
    holes: [[0.4, -0.16, 0.06, 0.06], [0.97, -0.1, 0.03, 0.05]], teeth: [[0.36, 0.66, 0.05, 1]] }),
  whale: () => ({ // basilosaurus
    cr: [0, -0.05, 0.05, -0.24, 0.24, -0.25, 0.4, -0.18, 0.7, -0.1, 1, -0.04, 1, 0.02, 0.6, 0.05, 0.2, 0.08, 0.02, 0.08],
    jaw: [0.02, 0.09, 0.6, 0.07, 1, 0.04, 0.98, 0.09, 0.6, 0.12, 0.2, 0.17, 0.04, 0.16],
    holes: [[0.24, -0.15, 0.05, 0.05], [0.12, -0.1, 0.05, 0.06], [0.6, -0.11, 0.05, 0.02]], teeth: [[0.4, 0.98, 0.07, 1], [0.45, 0.95, 0.06, 0]] }),
  mosa: () => ({
    cr: [0, -0.05, 0.08, -0.22, 0.3, -0.25, 0.6, -0.16, 0.9, -0.1, 1.01, -0.03, 0.98, 0.03, 0.5, 0.05, 0.15, 0.08, 0.02, 0.06],
    jaw: [0.0, 0.07, 0.5, 0.06, 1, 0.04, 0.97, 0.11, 0.5, 0.15, 0.15, 0.18, -0.02, 0.14],
    holes: [[0.24, -0.14, 0.05, 0.05], [0.58, -0.11, 0.13, 0.03], [0.1, -0.1, 0.04, 0.06]], teeth: [[0.32, 0.98, 0.07, 1], [0.36, 0.95, 0.06, 0]] }),
  plesio: () => ({ // small, with long interlocking fangs
    cr: [0, -0.05, 0.1, -0.28, 0.4, -0.3, 0.7, -0.16, 1, -0.03, 0.98, 0.04, 0.6, 0.06, 0.15, 0.1],
    jaw: [0.04, 0.1, 0.6, 0.08, 0.98, 0.05, 0.96, 0.11, 0.6, 0.15, 0.1, 0.18],
    holes: [[0.4, -0.17, 0.08, 0.08], [0.16, -0.15, 0.06, 0.07]], teeth: [[0.5, 1.0, 0.14, 1], [0.55, 0.97, 0.12, 0]] }),
  ichthyo: () => ({ // a long thin snout and a huge eye with its ring of bony plates
    cr: [0, -0.05, 0.05, -0.28, 0.2, -0.36, 0.35, -0.3, 0.44, -0.12, 0.7, -0.06, 1, -0.02, 1, 0.02, 0.5, 0.04, 0.15, 0.1],
    jaw: [0.06, 0.09, 0.5, 0.05, 1, 0.03, 0.98, 0.06, 0.5, 0.09, 0.12, 0.16],
    holes: [[0.22, -0.18, 0.12, 0.13]], teeth: [[0.5, 0.98, 0.03, 1]], ring: [0.22, -0.18, 0.1] }),
  ptero: () => ({ // quetzalcoatlus: a long toothless beak
    cr: [0, -0.04, 0.02, -0.17, 0.12, -0.22, 0.24, -0.26, 0.34, -0.2, 0.6, -0.11, 1, 0, 0.6, 0.03, 0.2, 0.06, 0.04, 0.08],
    jaw: [0.05, 0.075, 0.6, 0.045, 0.98, 0.02, 0.6, 0.07, 0.1, 0.11],
    holes: [[0.3, -0.1, 0.13, 0.04], [0.12, -0.12, 0.035, 0.05]], teeth: [] }),
  synapsid: () => ({ // dimetrodon: tall, a step in the tooth row and big canines
    cr: [0, -0.05, 0.02, -0.36, 0.2, -0.48, 0.5, -0.45, 0.8, -0.35, 0.97, -0.2, 1, 0, 0.9, 0.06, 0.72, 0.03, 0.5, 0.08, 0.2, 0.08, 0.04, 0.12],
    jaw: [0.05, 0.12, 0.5, 0.1, 0.9, 0.08, 0.92, 0.13, 0.6, 0.18, 0.3, 0.22, 0.08, 0.2],
    holes: [[0.15, -0.16, 0.06, 0.09], [0.36, -0.28, 0.07, 0.07], [0.92, -0.1, 0.03, 0.04]], teeth: [[0.5, 0.72, 0.06, 1], [0.86, 0.88, 0.2, 1], [0.5, 0.9, 0.05, 0]] })
};
const SPECIES_OPTS = {};
function beast(o) {
  SPECIES_OPTS[o.id] = o;
  const D = [], h = o.h, G = h - 0.6, P = new Set(), map = o.map || {};
  const lerp = (a, b, t) => a + (b - a) * t, clamp1 = v => Math.max(0, Math.min(1, v));
  const nm = pc => { if (!pc) return pc; const far = pc[0] === '~', b = far ? pc.slice(1) : pc, m = map[pc] || map[b]; const out = m ? (far && m[0] !== '~' && !map[pc] ? '~' + m : m) : pc; P.add(out.replace('~', '')); return out; };
  const add = (op, pc, ...a) => D.push([op, nm(pc), ...a]);
  const seg = (pc, w, ...pts) => add('line', pc, w, ...pts);
  const bone = (pc, w, x1, y1, x2, y2, k = 0.62) => { seg(pc, w * 0.74, x1, y1, x2, y2); add('ell', pc, x1, y1, w * k * 0.92, w * k * 0.92); add('ell', pc, x2, y2, w * k * 0.92, w * k * 0.92); }; // a shaft with knobbly ends
  const qb = (a, b, c, t) => [lerp(lerp(a[0], b[0], t), lerp(b[0], c[0], t), t), lerp(lerp(a[1], b[1], t), lerp(b[1], c[1], t), t)];
  const curve = (pc, w0, w1, a, b, c, n = 6) => { let p = a; for (let i = 1; i <= n; i++) { const q = qb(a, b, c, i / n); seg(pc, lerp(w0, w1, (i - 0.5) / n), p[0], p[1], q[0], q[1]); p = q; } };
  const claw = (pc, x, y, dx, dy, w) => { const L = Math.hypot(dx, dy) || 1, px = -dy / L * w * 0.5, py = dx / L * w * 0.5; add('poly', pc, x + px, y + py, x + dx, y + dy, x - px, y - py); }; // a tapering claw
  const [hx, hy] = o.hip, [sx, sy] = o.sh, [nx, ny] = o.head, bw = o.backW || 2, hs = o.hipSize || 1, dep = o.ribDepth || 5;
  const spH = o.spines == null ? 1.6 : o.spines, biped = o.stance === 'biped';
  // the column: a gentle curve from the hips to the shoulders
  const cA = [hx, hy], cC = [sx, sy], cB = [(hx + sx) / 2, (hy + sy) / 2 - (o.arch || 0) * 2];
  const backAt = t => qb(cA, cB, cC, t);
  // ---- far limbs first: drawn darker, behind everything ----
  const hipJ = [hx + 0.4 * hs, hy + 1.7 * hs], shJ = [sx + 0.3, sy + (o.shDepth != null ? o.shDepth : biped ? dep * 0.42 : dep * 0.55)];
  const rk = o.rearKind || (biped ? 'bi' : 'quad'), rt = o.rearW || 2.2;
  const legPc = biped ? 'legs' : 'rear';
  const hind = (pc, A, t, far) => {
    const L = G - A[1], k = rk;
    const f = k === 'col' ? [0.05, 0.47, -0.03, 0.42, 0.06] : k === 'digi' ? [0.2, 0.37, -0.2, 0.37, 0.12] : k === 'quad' ? [0.14, 0.44, -0.08, 0.4, 0.07] : [0.2, 0.41, -0.17, 0.4, 0.09];
    const K = [A[0] + f[0] * L, A[1] + f[1] * L], N = [K[0] + f[2] * L, K[1] + f[3] * L], F = [N[0] + f[4] * L, G - (k === 'col' ? 0.25 : 0.35)];
    bone(pc, t, A[0], A[1], K[0], K[1], 0.64); bone(pc, t * 0.82, K[0], K[1], N[0], N[1], 0.6);
    if (k === 'col') { // a short deep foot on a pad
      seg(pc, t * 0.75, N[0], N[1], F[0], F[1]); seg(pc, t * 0.5, F[0] - t * 0.2, G - 0.25, F[0] + 0.16 * L, G - 0.2);
      if (o.hindClaws) claw(pc, F[0] + 0.14 * L, G - 0.35, 0.08 * L, 0.05 * L, t * 0.35);
    } else {
      bone(pc, t * 0.55, N[0], N[1], F[0], F[1], 0.55);
      const tl = (k === 'bi' ? 0.2 : 0.14) * L * (o.toeL || 1); // toes: phalanges in a row, the last one a claw
      for (const [dy, s] of [[0, 1], [-0.12, 0.85]]) { const x0 = F[0], y0 = F[1] + dy * t; seg(pc, t * 0.34 * s, x0, y0, x0 + tl * 0.45 * s, G - 0.18 + dy * t * 0.4); seg(pc, t * 0.3 * s, x0 + tl * 0.5 * s, G - 0.18 + dy * t * 0.4, x0 + tl * 0.82 * s, G - 0.12); claw(pc, x0 + tl * 0.85 * s, G - 0.15, tl * 0.25 * s, 0.1, t * 0.22 * s); }
      if (k === 'bi') seg(pc, t * 0.22, F[0] - 0.04 * L, F[1] - 0.1 * L, F[0] - 0.09 * L, F[1] - 0.04 * L); // the dewclaw
      if (k === 'digi') seg(pc, t * 0.45, N[0], N[1], N[0] - 0.08 * L, N[1] - 0.05 * L); // the heel
      if (o.sickle) { const x = F[0] + 0.02 * L, y = F[1] - 0.04 * L; seg(pc, t * 0.3, F[0], F[1], x + 0.06 * L, y - 0.03 * L); curve(pc, t * 0.36, t * 0.1, [x + 0.06 * L, y - 0.03 * L], [x + 0.16 * L, y - 0.08 * L], [x + 0.17 * L, y + 0.05 * L], 4); }
    }
    return { K, N, F };
  };
  const fk = o.front, ft = o.frontW || rt * 0.85;
  const fore = (pc, J, t) => {
    const L = G - J[1];
    if (fk === 'col' || fk === 'leg') {
      const f = fk === 'col' ? [-0.07, 0.47, 0.05, 0.42] : [-0.12, 0.42, 0.1, 0.38];
      const E = [J[0] + f[0] * L, J[1] + f[1] * L], W = [E[0] + f[2] * L, E[1] + f[3] * L], F = [W[0] + 0.04 * L, G - 0.25];
      bone(pc, t, J[0], J[1], E[0], E[1], 0.62); seg(pc, t * 0.5, E[0], E[1], E[0] - t * 0.6, E[1] - t * 0.35); // the elbow point
      bone(pc, t * 0.78, E[0], E[1], W[0], W[1], 0.58); seg(pc, t * 0.6, W[0], W[1], F[0], F[1]);
      const tl = (fk === 'col' ? 0.1 : 0.14) * L; seg(pc, t * 0.34, F[0], F[1], F[0] + tl * 0.8, G - 0.15);
      if (o.handClaw) { const cp = pc[0] === '~' ? '~' + o.handClaw : o.handClaw; curve(cp, t * 0.42, t * 0.1, [F[0] + tl * 0.6, G - 0.3], [F[0] + tl * 0.6 + o.clawL * 0.8, G - 0.4 - o.clawL * 0.4], [F[0] + tl * 0.6 + o.clawL, G - 0.1], 5); }
      else claw(pc, F[0] + tl * 0.8, G - 0.18, tl * 0.35, 0.1, t * 0.24);
      if (o.thumb) { seg(pc, t * 0.36, W[0] + 0.02 * L, W[1] + 0.05 * L, W[0] + 0.12 * L, W[1] - 0.04 * L); } // iguanodon's thumb spike
    } else if (fk === 'arm' || fk === 'wing') {
      const a = o.arm || 4, w = o.armW || 1.1, E = [J[0] - 0.12 * a, J[1] + 0.5 * a], W = [E[0] + 0.42 * a, E[1] + 0.26 * a];
      bone(pc, w, J[0], J[1], E[0], E[1], 0.6); bone(pc, w * 0.8, E[0], E[1], W[0], W[1], 0.55);
      const nf = o.fingers || 3, fl = fk === 'wing' ? a * 0.55 : a * 0.32, cl = o.clawL || fl * 0.35, cpc = o.claws === 'claws' ? 'claws' : pc;
      for (let i = 0; i < nf; i++) { const ang = 0.35 + i * 0.28, ex = W[0] + Math.cos(ang) * fl * (1 - i * 0.12), ey = W[1] + Math.sin(ang) * fl * (1 - i * 0.12);
        seg(pc, w * 0.45, W[0], W[1], ex, ey); claw(cpc, ex, ey, Math.cos(ang + 0.6) * cl, Math.sin(ang + 0.6) * cl, w * 0.45 + cl * 0.12); }
    } else if (fk === 'flipper') {
      const L2 = o.flip || 7, E = [J[0] + L2 * 0.18, J[1] + L2 * 0.22];
      bone(pc, Math.max(1.1, L2 * 0.2), J[0], J[1], E[0], E[1], 0.6);
      for (let d = 0; d < 4; d++) { const ang = 0.5 + d * 0.22, n = 4 + (d === 1 || d === 2 ? 1 : 0); // digits: rows of little bones fanning back
        for (let i = 0; i < n; i++) { const r = L2 * 0.1 + i * L2 * 0.13; const x = E[0] + Math.cos(ang) * r * 0.35 - Math.sin(ang) * 0 - i * L2 * 0.08, y = E[1] + Math.sin(ang) * r * 0.9;
          const s2 = Math.max(0.35, L2 * 0.075 * (1 - i / (n + 1))); add('ell', pc, x, y, s2, s2 * 0.8); } }
    } else if (fk === 'ptero') { // standing on its folded wings: long forearm and hand bone, the giant wing finger folded up behind
      const a = o.arm || 12, E = [J[0] - 0.15 * a, J[1] + 0.28 * a], W = [E[0] + 0.25 * a, E[1] + 0.42 * a], F = [W[0] + 0.02 * a, G - 0.3];
      bone(pc, 1.2, J[0], J[1], E[0], E[1], 0.62); bone(pc, 0.95, E[0], E[1], W[0], W[1], 0.6); bone(pc, 0.7, W[0], W[1], F[0], F[1], 0.55);
      seg(pc, 0.4, F[0], F[1], F[0] + 1.2, G - 0.1); claw(pc, F[0] + 1.2, G - 0.2, 0.6, 0.1, 0.35);
      const wp = (pc[0] === '~' ? '~' : '') + (o.wingPc || 'wings'); for (const [k, q] of [[0, 0.3], [1, 0.62]]) { const A = k ? [lerp(W[0], J[0] - 0.42 * a, 0.33), lerp(W[1], J[1] - 0.2 * a, 0.33)] : W, B = k ? [J[0] - 0.42 * a, J[1] - 0.2 * a] : [lerp(W[0], J[0] - 0.42 * a, 0.3), lerp(W[1], J[1] - 0.2 * a, 0.3)]; if (k) curve(wp, 0.8, 0.45, A, [lerp(A[0], B[0], 0.5) - 0.3, lerp(A[1], B[1], 0.5) - 0.5], B, 6); else bone(wp, 1, A[0], A[1], B[0], B[1], 0.6); } // the wing finger, folded back up
    }
  };
  const scapula = (pc, J) => { // the shoulder blade, from the joint up and back over the ribs
    const top = [J[0] - (o.scap || 1) * dep * 0.32, sy + bw * 0.4], w = biped ? 0.9 : 1.6 * (o.scap || 1);
    const dx = top[0] - J[0], dy = top[1] - J[1], L = Math.hypot(dx, dy), ux = -dy / L, uy = dx / L;
    add('poly', pc, J[0] + ux * 0.5, J[1] + uy * 0.5, top[0] + ux * w * 0.6, top[1] + uy * w * 0.6, top[0] - ux * w * 0.6, top[1] - uy * w * 0.6, J[0] - ux * 0.5, J[1] - uy * 0.5);
    add('ell', pc, J[0] + 0.4, J[1] + 0.3, 0.7, 0.6); // the coracoid
  };
  const farOff = [-1.6, -0.3];
  if (o.rear !== false) hind('~' + legPc, [hipJ[0] + farOff[0], hipJ[1] + farOff[1]], rt * 0.92, true);
  if (fk && fk !== 'flipper') fore((fk === 'arm' ? '~arms' : fk === 'wing' ? '~wings' : fk === 'ptero' ? '~front' : '~front'), [shJ[0] + farOff[0] * 0.8, shJ[1] + farOff[1]], (fk === 'arm' || fk === 'wing' ? (o.armW || 1.1) : ft) * 0.92);
  if (fk === 'flipper') fore('~flippers', [shJ[0] - 1, shJ[1] - 0.2], 1);
  if (o.rearFlip) { const sv = o.flip; o.flip = o.rearFlip; fore('~flippers', [hipJ[0] - 1, hipJ[1] - 0.6], 1); o.flip = sv; }
  // ---- the tail ----
  if (o.tail) {
    const t = o.tail, tw = t.w || 1.6, a = [hx - 1.2, hy + 0.2], c = t.end, b = t.mid || [lerp(a[0], c[0], 0.5), lerp(a[1], c[1], 0.5) + (t.sag || 0)];
    const len = Math.hypot(c[0] - a[0], c[1] - a[1]) * 1.05, n = Math.max(4, Math.round(len / (tw * 0.8 + 0.4))), split = t.tip ? 0.55 : 2;
    let prev = a;
    for (let i = 1; i <= n; i++) {
      const u = i / n, p = qb(a, b, c, u), pc = u > split ? 'tip' : 'tail', s = tw * (1 - u * 0.62), dx = p[0] - prev[0], dy = p[1] - prev[1], L = Math.hypot(dx, dy) || 1;
      const g = Math.min(0.42, L * 0.28), m0 = [prev[0] + dx / L * g * 0.5, prev[1] + dy / L * g * 0.5], m1 = [p[0] - dx / L * g * 0.5, p[1] - dy / L * g * 0.5];
      seg(pc, s, m0[0], m0[1], m1[0], m1[1]);
      const mx = (prev[0] + p[0]) / 2, my = (prev[1] + p[1]) / 2;
      if (t.tall && u < 0.92) seg(pc, Math.max(0.5, s * 0.36), mx, my - s * 0.4, mx - 0.4, my - s * 0.4 - t.tall * (1 - u * 0.75));
      else if (u < 0.5 && spH > 0) seg(pc, Math.max(0.5, s * 0.36), mx, my - s * 0.4, mx - 0.35, my - s * 0.4 - spH * 0.7 * (1 - u * 1.6)); // neural spines
      if (u < 0.62 && !t.noChev) seg(pc, Math.max(0.45, s * 0.32), mx - 0.1, my + s * 0.4, mx - 0.6, my + s * 0.4 + (t.chev || 1.7) * tw * 0.6 * (1 - u * 1.3)); // chevrons
      prev = p;
    }
    const ep = c, tp = t.tip ? 'tip' : 'tail';
    if (t.fluke) { add('poly', tp, ep[0] + 1.2, ep[1], ep[0] - 1.8, ep[1] - t.fluke, ep[0] - 0.6, ep[1], ep[0] - 1.8, ep[1] + t.fluke * 0.8); add('gap', null, 0.35, ep[0] + 0.4, ep[1], ep[0] - 1.5, ep[1] - t.fluke * 0.85); }
    if (t.club) { add('ell', 'club', ep[0] - 0.6, ep[1], t.club * 1.25, t.club * 0.8); add('ell', 'club', ep[0] + 0.6, ep[1] - 0.2, t.club * 0.7, t.club * 0.55); add('gap', null, 0.3, ep[0] - 0.2, ep[1] - t.club * 0.8, ep[0] - 0.2, ep[1] + t.club * 0.8); }
  }
  // ---- the pelvis ----
  const ht = o.hipType || 'sauri';
  if (ht === 'mammal') {
    const wing = [hx + 2.6 * hs, hy - 0.4], tub = [hipJ[0] - 2.4 * hs, hipJ[1] + 0.9 * hs];
    add('poly', 'hips', wing[0] + 0.6 * hs, wing[1] - 0.8 * hs, wing[0] - 0.4, wing[1] + 1.4 * hs, hipJ[0] + 0.5, hipJ[1] - 0.3, hipJ[0] - 0.4, hipJ[1] - 0.8, wing[0] - 1.6 * hs, wing[1] - 0.2);
    bone('hips', 1.2 * hs, hipJ[0], hipJ[1], tub[0], tub[1], 0.6); seg('hips', 0.9 * hs, hipJ[0] + 0.2, hipJ[1] + 0.3, hipJ[0] - 0.4, hipJ[1] + 1.8 * hs, tub[0] + 0.4, tub[1] + 0.4);
    add('hole', null, hipJ[0] - 1.1 * hs, hipJ[1] + 0.9 * hs, 0.55 * hs, 0.38 * hs); add('ell', 'hips', hipJ[0], hipJ[1], 0.85 * hs, 0.85 * hs);
  } else if (ht === 'tiny') { // whales, ichthyosaurs: a little floating pelvis
    bone('hips', 0.7 * hs, hipJ[0] + 1.2, hipJ[1] - 0.6, hipJ[0] - 1, hipJ[1] + 0.4, 0.6);
  } else {
    // the ilium: a long blade beside the hip vertebrae
    const il = 3.6 * hs, top = hy - 0.6 * hs;
    add('poly', 'hips', hx - il, top + 0.5 * hs, hx - il * 0.5, top - 0.15 * hs, hx + il * 0.4, top - 0.2 * hs, hx + il, top + 0.4 * hs, hx + il * 0.85, top + 1.3 * hs, hipJ[0] + 0.9, hipJ[1] - 0.5, hipJ[0] - 0.9, hipJ[1] - 0.5, hx - il * 0.8, top + 1.4 * hs);
    add('hole', null, hipJ[0], hipJ[1] - 0.45 * hs, 0.5 * hs, 0.42 * hs); // the hip socket
    if (ht === 'sauri') { const pb = [hipJ[0] + 1.3 * hs, hipJ[1] + 4.2 * hs]; // pubis points forward and down, ending in a boot
      bone('hips', 1 * hs, hipJ[0] + 0.6, hipJ[1], pb[0], pb[1], 0.5); if (o.boot) add('ell', 'hips', pb[0] - 0.2 * hs, pb[1] + 0.2, 1.3 * hs, 0.5 * hs);
      bone('hips', 0.85 * hs, hipJ[0] - 0.6, hipJ[1], hipJ[0] - 2.6 * hs, hipJ[1] + 3.3 * hs, 0.55);
    } else { // bird-hipped (and the sickle-claws, therizinosaurs): the pubis swings back beside the ischium
      seg('hips', 0.6 * hs, hipJ[0] - 0.3, hipJ[1] + 0.2, hipJ[0] - 3 * hs, hipJ[1] + 3.6 * hs);
      bone('hips', 0.85 * hs, hipJ[0] - 0.7, hipJ[1], hipJ[0] - 3.1 * hs, hipJ[1] + 2.9 * hs, 0.55);
      if (ht === 'ornith') { add('line', 'hips', 0.8 * hs, hipJ[0] + 0.5, hipJ[1] + 0.2, hipJ[0] + 2.6 * hs, hipJ[1] + 0.4 * hs); add('ell', 'hips', hipJ[0] + 2.6 * hs, hipJ[1] + 0.4 * hs, 0.7 * hs, 0.55 * hs); } // the prepubis
      else if (o.boot) add('ell', 'hips', hipJ[0] - 3 * hs, hipJ[1] + 3.6 * hs, 0.8 * hs, 0.5 * hs);
    }
  }
  // ---- ribs, hung from the back, longest mid-chest, curving back at the bottom ----
  const nd = Math.max(4, Math.round(Math.hypot(sx - hx, sy - hy) / (bw * 0.75 + 0.45)));
  if (o.ribs !== 0) {
    const n = o.ribs || nd - 1, rw = o.ribW || Math.max(0.75, bw * 0.42), ends = [];
    for (let k = 1; k <= n; k++) {
      const u = k / (n + 1), p = backAt(0.12 + u * 0.86), d = dep * (0.42 + 0.58 * Math.sin(Math.PI * clamp1(0.12 + 0.7 * u)));
      const a = [p[0], p[1] + bw * 0.3], c = [p[0] - 0.7 - d * 0.14, p[1] + d], b = [p[0] + 0.9 + d * 0.06, p[1] + d * 0.5];
      curve('ribs', rw, rw * 0.6, a, b, c, 5); ends.push(c);
    }
    if (o.sternum) { const e = ends.slice(-Math.ceil(ends.length * 0.5)); seg('ribs', rw * 0.9, ...e.flat()); }
    if (o.gast) { // gastralia: belly ribs, a row of little chevrons from the pubis to the chest
      const a = [hipJ[0] + 1.4 * hs, hipJ[1] + 4 * hs], c = ends[ends.length - 1] || [sx, sy + dep];
      const m = Math.max(3, Math.round(Math.abs(c[0] - a[0]) / 1.3));
      for (let i = 0; i < m; i++) { const u = (i + 0.5) / m, x = lerp(a[0], c[0], u), y = lerp(a[1], c[1], u) + Math.sin(u * Math.PI) * 0.8; seg('ribs', 0.55, x - 0.6, y - 0.7, x, y, x + 0.5, y - 0.8); }
    }
  }
  // ---- the back: centra with neural spines (or a sail) ----
  for (let i = 0; i <= nd; i++) {
    const u = i / nd, p = backAt(u), q = backAt(Math.min(1, u + 0.02)), tx = q[0] - p[0], ty = q[1] - p[1], tl = Math.hypot(tx, ty) || 1, len = Math.max(0.15, Math.hypot(sx - hx, sy - hy) / nd - bw * 0.8 - 0.35);
    const bpc = o.backSplit ? o.backSplit[u < 0.5 ? 0 : 1] : 'back';
    seg(bpc, bw * 0.82, p[0] - tx / tl * len / 2, p[1] - ty / tl * len / 2, p[0] + tx / tl * len / 2, p[1] + ty / tl * len / 2);
    if (o.sail) { const hh = o.sail * Math.sin(Math.min(1, (u + 0.1) * 0.95) * Math.PI) + 1; seg('sail', 0.7, p[0], p[1] - bw * 0.35, p[0] - 0.3, p[1] - bw * 0.35 - hh); if (o.sailSkin) add('ell', 'sail', p[0] - 0.15, p[1] - bw * 0.35 - hh * 0.55, 0.3, 0.3); }
    else if (spH > 0) seg(bpc, Math.max(0.6, bw * 0.34), p[0], p[1] - bw * 0.35, p[0] - spH * 0.18, p[1] - bw * 0.35 - spH * (1 + (o.spineRise || 0) * u));
  }
  if (o.plates) for (const pl of o.plates) { const [px, py, s, pc] = pl; if (o.plateShape === 'stego') add('poly', pc || 'plates', px - s * 0.55, py + s * 0.2, px - s * 0.4, py - s * 0.9, px + s * 0.1, py - s * 1.2, px + s * 0.5, py - s * 0.5, px + s * 0.55, py + s * 0.2); else { add('ell', pc || 'plates', px, py, s, s * 0.7); add('ell', pc || 'plates', px + s * 0.2, py - s * 0.35, s * 0.35, s * 0.25); } }
  if (o.platesAuto) { const A = o.platesAuto; for (const pass of [1, 0]) for (let i = 0; i < A.n; i++) { if (i % 2 !== pass) continue; const u = lerp(A.from, A.to, i / (A.n - 1)), p = backAt(u), sz = A.max * (0.35 + 0.65 * Math.sin(Math.PI * clamp1((u - A.from) / (A.to - A.from) * 0.9 + 0.1))), pc = (u < A.split ? A.pcs[0] : A.pcs[1]), far = i % 2 ? '~' : '', x = p[0] + (i % 2 ? -0.5 : 0.3), y = p[1] - bw * 0.4 - spH * 0.85 - (i % 2 ? 0.4 : 0);
      add('poly', far + pc, x - sz * 0.22, y + 0.3, x - sz * 0.5, y - sz * 0.45, x - sz * 0.12, y - sz * 1.05, x + sz * 0.38, y - sz * 0.6, x + sz * 0.26, y + 0.3); } } // tall pointed plates, two staggered rows
  if (o.spikes) for (const sp2 of o.spikes) curve('spikes', 0.8, 0.2, [sp2[0], sp2[1]], [sp2[0] + (sp2[2] - sp2[0]) * 0.4, sp2[3] + (sp2[1] - sp2[3]) * 0.5], [sp2[2], sp2[3]], 4);
  // ---- near limbs and the shoulder ----
  if (fk === 'col' || fk === 'leg' || fk === 'ptero') scapula(fk === 'ptero' ? 'front' : (o.scapPc || 'front'), shJ);
  else if (fk === 'arm' || fk === 'wing') scapula(o.scapPc || (fk === 'wing' ? 'wings' : 'arms'), shJ);
  else if (fk === 'flipper') add('ell', 'flippers', shJ[0], shJ[1] - 0.5, 1.4, 0.9);
  if (o.rear !== false) hind(legPc, hipJ, rt, false);
  if (fk) fore(fk === 'arm' ? 'arms' : fk === 'wing' ? 'wings' : fk === 'flipper' ? 'flippers' : 'front', shJ, fk === 'arm' || fk === 'wing' ? (o.armW || 1.1) : ft);
  if (o.rearFlip) { const sv = o.flip; o.flip = o.rearFlip; fore('flippers', [hipJ[0] + 0.4, hipJ[1] - 0.6], 1); o.flip = sv; }
  // ---- the neck: elongated vertebrae, each with a little spine ----
  if (o.neck !== false) {
    const nw = o.neckW || 1.7, a = [sx + 0.6, sy - 0.1], c = [nx - 0.2, ny + (o.neckEnd || 0)], b = [lerp(a[0], c[0], 0.5) + (o.neckBend || 0), lerp(a[1], c[1], 0.5) - (o.neckBend || 0) * 0.5 + (o.neckSag || 0)];
    const len = Math.hypot(c[0] - a[0], c[1] - a[1]), n = o.neckN || Math.max(3, Math.round(len / (nw * 1.4 + 0.4)));
    let prev = a;
    for (let i = 1; i <= n; i++) { const u = i / n, p = qb(a, b, c, u), dx = p[0] - prev[0], dy = p[1] - prev[1], L = Math.hypot(dx, dy) || 1, g = Math.min(0.4, L * 0.25), w = nw * (1 - u * 0.25);
      seg('neck', w, prev[0] + dx / L * g, prev[1] + dy / L * g, p[0] - dx / L * g, p[1] - dy / L * g);
      const mx = (prev[0] + p[0]) / 2, my = (prev[1] + p[1]) / 2, ux = dy / L, uy = -dx / L; // ux,uy points up from the neck
      seg('neck', Math.max(0.5, w * 0.32), mx, my, mx + ux * w * 0.75, my + uy * w * 0.75);
      if (o.cervRibs) seg('neck', 0.45, mx + dx / L * 0.3, my + dy / L * 0.3 - uy * w * 0.55, mx - dx / L * L * 0.7, my - dy / L * L * 0.7 - uy * w * 0.55);
      prev = p; }
  }
  // ---- the skull ----
  const s = o.skull || 6, K = (SKULLS[o.skullKind] || SKULLS.theropod)(o.depth || 0.34, o), sc = (pts, dx = 0, dy = 0) => pts.map((v, i) => i % 2 ? ny + (v + dy) * s : nx + (v + dx) * s);
  const jpc = o.jaw ? 'jaw' : 'skull';
  if (o.frill) { // ceratopsians: the frill sweeps up and back from behind the eyes, its edge lined with little bony points
    const F = o.frill, pts = [0.3, -0.28, 0.14, -0.5, -0.1, -0.74 * F, -0.3, -0.8 * F, -0.38, -0.68 * F, -0.2, -0.44, 0.02, -0.16, 0.14, -0.08];
    add('poly', 'frill', ...sc(pts)); for (let i = 0; i <= 6; i++) { const u = i / 6, x = lerp(0.14, -0.4, u) - Math.sin(u * Math.PI) * 0.1, y = lerp(-0.54, -0.62 * F, u) - Math.sin(u * Math.PI) * 0.22 * F; add('ell', 'frill', nx + x * s, ny + y * s, 0.06 * s, 0.06 * s); }
    if (o.frillHoles) { add('hole', null, nx - 0.2 * s, ny - 0.55 * s, 0.12 * s, 0.14 * s); }
  }
  add('poly', jpc, ...sc(K.jaw));
  add('poly', 'skull', ...sc(K.cr));
  if (K.mouth !== false) add('gap', null, Math.max(0.3, 0.02 * s), ...sc([0.05, 0.11, 0.92, 0.065]));
  for (const [u, v, ru, rv] of K.holes) if (ru * s >= 0.33 && rv * s >= 0.28) add('hole', null, nx + u * s, ny + v * s, Math.max(0.36, ru * s), Math.max(0.36, rv * s)); // openings too small to show are left out
  if (K.ring) { const [u, v, r] = K.ring; for (let i = 0; i < 10; i++) { const a = i / 10 * Math.PI * 2; add('ell', 'skull', nx + (u + Math.cos(a) * r * 0.85) * s, ny + (v + Math.sin(a) * r * 0.85) * s, 0.04 * s, 0.04 * s); } }
  if (K.knobs) for (const [u, v] of K.knobs) add('ell', 'skull', nx + u * s, ny + v * s, 0.055 * s, 0.055 * s);
  for (const [u0, u1, l, up] of (s >= 7.5 ? K.teeth : [])) { const n = Math.max(2, Math.round((u1 - u0) * s / 0.75)); for (let i = 0; i <= n; i++) { const u = lerp(u0, u1, i / n), base = up ? lerp(0.075, 0.04, (u - 0.3) / 0.7) : lerp(0.11, 0.07, (u - 0.3) / 0.7), tip = base + (up ? l : -l);
    seg(up ? 'skull' : jpc, Math.max(0.3, 0.035 * s), nx + u * s, ny + base * s, nx + (u - 0.012) * s, ny + tip * s); } }
  // horns, sabres, tusks, crests
  if (o.horns) for (const [x1, y1, x2, y2, w, pc] of o.horns) curve(pc || o.hornPiece || 'skull', (w || 0.1) * s, (w || 0.1) * s * 0.3, [nx + x1 * s, ny + y1 * s], [nx + (x1 + x2) / 2 * s + (x2 - x1) * 0.1 * s, ny + (y1 + y2) / 2 * s - Math.abs(x2 - x1) * 0.12 * s], [nx + x2 * s, ny + y2 * s], 5);
  if (o.tusks) { const T = o.tusks; curve('tusks', T.w * s, T.w * s * 0.62, [nx + T.a[0] * s, ny + T.a[1] * s], [nx + T.b[0] * s, ny + T.b[1] * s], [nx + T.c[0] * s, ny + T.c[1] * s], 10); }
  if (o.sabre) { const T = o.sabre; curve('tusks', T.w * s, 0.08 * s * 0.4, [nx + T.a[0] * s, ny + T.a[1] * s], [nx + T.b[0] * s, ny + T.b[1] * s], [nx + T.c[0] * s, ny + T.c[1] * s], 6); }
  if (o.crest) { const C = o.crest, pts = C.pts.map(([x, y]) => [nx + x * s, ny + y * s]); if (pts.length === 3) curve(C.pc || 'crest', C.w * s, (C.w1 || C.w) * s, ...pts, 8); else seg(C.pc || 'crest', C.w * s, ...pts.flat()); if (C.plate) add('poly', C.pc || 'crest', ...C.plate.flatMap(([x, y]) => [nx + x * s, ny + y * s])); }
  if (o.extra) for (const e of o.extra) add(...e);
  const order = o.order || ['frill', 'skull', 'jaw', 'crest', 'tusks', 'neck', 'back', 'sail', 'plates', 'plates1', 'plates2', 'ribs', 'arms', 'claws', 'wings', 'flippers', 'front', 'hips', 'legs', 'legL', 'legR', 'rear', 'tail', 'tip', 'club', 'spikes', 'fins', 'shield', 'body', 'spine'];
  const pieces = order.filter(p => P.has(p)).map(p => [p, PIECE_NAMES[p]]);
  const extra = [...P].filter(p => !order.includes(p)); if (extra.length) throw new Error(o.id + ': unordered pieces ' + extra);
  return { id: o.id, name: o.name, era: o.era, w: o.w, h: o.h, fee: o.fee, reward: o.reward, pieces, draw: D, short: o.short };
}
// fish and snakes have no legs at all: a few hand-placed parts
function swimmer(o) {
  const D = [], add = (...a) => D.push(a), P = new Set(), use = pc => { P.add(pc.replace('~', '')); return pc; };
  for (const e of o.parts) { add(...e); if (e[1]) use(e[1]); }
  const order = ['shield', 'skull', 'jaw', 'spine', 'body', 'ribs', 'fins', 'flippers', 'tail', 'tip'];
  return { id: o.id, name: o.name, era: o.era, w: o.w, h: o.h, fee: o.fee, reward: o.reward, pieces: order.filter(p => P.has(p)).map(p => [p, PIECE_NAMES[p]]), draw: D, short: o.short };
}
// a snake: vertebrae and ribs along a wave
function snakeParts(w, h, s) {
  const parts = [], pts = []; for (let x = 2; x <= w - 9; x += 1.5) pts.push([x, h * 0.55 + Math.sin(x / w * Math.PI * 2.2) * h * 0.22]);
  const third = Math.floor(pts.length / 3);
  [['tip', 0, third], ['body', third, third * 2], ['spine', third * 2, pts.length]].forEach(([pc, a, b]) => {
    parts.push(['vert', pc, pc === 'tip' ? 1.3 : 1.8, 0.3, ...pts.slice(a, b + 1).flat()]);
    for (let i = a; i < b; i += 2) { const [x, y] = pts[i]; parts.push(['line', 'ribs', 0.7, x, y - 1, x - 0.5, y - 2.6]); parts.push(['line', 'ribs', 0.7, x, y + 1, x - 0.5, y + 2.6]); } });
  const [ex, ey] = pts[pts.length - 1];
  parts.push(['ell', 'skull', ex + 2.6, ey - 0.3, 2.6, 1.5], ['line', 'skull', 1.4, ex + 3, ey, ex + 6.4, ey + 0.4], ['line', 'jaw', 0.9, ex + 1, ey + 1.3, ex + 6, ey + 1.5], ['hole', null, ex + 3, ey - 0.6, 0.5, 0.5]);
  return parts;
}
const SPECIES = [
  beast({ id: 'raptor', name: 'Velociraptor', era: 'Late Cretaceous, 75 million years ago', w: 48, h: 23, fee: 40, reward: { em: 3 }, stance: 'biped', order: ['skull', 'neck', 'back', 'ribs', 'arms', 'hips', 'legs', 'tail'],
    hip: [19, 8.5], sh: [29.5, 8.4], head: [37, 4.6], backW: 1.5, spines: 1, rearKind: 'bi', rearW: 1.7, sickle: true, front: 'arm', arm: 5.5, armW: 0.85, claws: true, clawL: 1.3, ribDepth: 5, gast: true,
    neckW: 1.3, neckBend: 1.8, neckSag: 1, skull: 9, skullKind: 'theropod', depth: 0.22, dish: true, hipType: 'retro', tail: { end: [1, 7.6], mid: [10, 8.2], w: 1.2, chev: 1.2 } }),
  beast({ id: 'trike', name: 'Triceratops', era: 'Late Cretaceous, 68 million years ago', w: 60, h: 29, fee: 60, reward: { em: 3, ru: 1 }, stance: 'quad', order: ['frill', 'skull', 'back', 'ribs', 'hips', 'front', 'rear', 'tail'],
    hip: [21, 11], sh: [37.5, 12.5], head: [41.5, 15.5], arch: 1.6, backW: 2.2, spines: 1.6, rearKind: 'quad', rearW: 2.8, front: 'leg', frontW: 2.3, ribDepth: 8, neck: false, hipType: 'ornith', sternum: true,
    skull: 14, skullKind: 'ceratops', frill: 1, horns: [[0.33, -0.3, 0.64, -0.8, 0.1], [0.72, -0.2, 0.78, -0.32, 0.07]], tail: { end: [2, 16], w: 2 } }),
  beast({ id: 'stego', name: 'Stegosaurus', era: 'Late Jurassic, 150 million years ago', w: 60, h: 30, fee: 70, reward: { em: 2, ru: 2 }, stance: 'quad', order: ['skull', 'neck', 'plates1', 'plates2', 'ribs', 'hips', 'front', 'rear', 'tail', 'spikes'],
    hip: [22, 12.5], sh: [38, 15.5], head: [50, 20.5], arch: 2.4, backW: 2.2, spines: 1.4, backSplit: ['plates2', 'plates1'], rearKind: 'col', rearW: 3, front: 'leg', frontW: 2.2, ribDepth: 8, hipType: 'ornith',
    platesAuto: { n: 15, from: -0.45, to: 1.08, max: 4.4, split: 0.42, pcs: ['plates2', 'plates1'] }, neckW: 1.6, neckBend: -0.5, neckEnd: 0, skull: 6.5, skullKind: 'stego',
    spikes: [[6.8, 15.4, 3.6, 10.2], [5.2, 15.9, 1.2, 11.6], [6.2, 16.6, 2, 14.4], [4.8, 16.9, 0.6, 15.6]], tail: { end: [3, 17], mid: [12, 15], w: 2, tip: false } }),
  beast({ id: 'rex', name: 'Tyrannosaurus', era: 'Late Cretaceous, 67 million years ago', w: 63, h: 30, fee: 100, reward: { ru: 5 }, stance: 'biped', order: ['skull', 'neck', 'back', 'ribs', 'arms', 'hips', 'legL', 'legR', 'tail', 'tip'],
    map: { legs: 'legR', '~legs': '~legL' }, hip: [25, 10.5], sh: [38.5, 10.5], head: [44.5, 7.5], arch: 0.6, backW: 2.3, spines: 1.9, rearKind: 'bi', rearW: 2.9, front: 'arm', arm: 3.2, armW: 0.95, fingers: 2, claws: true, clawL: 0.9,
    ribDepth: 7.5, gast: true, boot: true, neckW: 2.1, neckBend: 1.2, neckSag: 0.6, skull: 11.5, skullKind: 'theropod', depth: 0.4, hipType: 'sauri', tail: { end: [1, 12], mid: [12, 11], w: 2.2, tip: true } })
];
SPECIES.push(
  // ---- Ice Age ----
  beast({ id: 'mammoth', name: 'Woolly mammoth', era: 'Ice Age (Pleistocene), 400,000 to 4,000 years ago', w: 52, h: 30, fee: 40, reward: { em: 2 }, stance: 'quad',
    hip: [15, 11], sh: [30, 8.5], head: [33.5, 10.5], arch: 1, backW: 2.2, spines: 1.6, spineRise: 1.4, rearKind: 'col', rearW: 3, front: 'col', frontW: 3.1, ribDepth: 9.5, sternum: true, neck: false, hipType: 'mammal', hipSize: 1.3,
    skull: 8, skullKind: 'mammoth', tusks: { w: 0.2, a: [0.78, 0.55], b: [1.3, 1.5], c: [1.9, 0.35] }, tail: { end: [10, 17], w: 1.1, chev: 0.6 } }),
  beast({ id: 'smilodon', name: 'Smilodon', short: 'Smilodon', era: 'Ice Age (Pleistocene), 2.5 million to 10,000 years ago', w: 40, h: 22, fee: 35, reward: { em: 2 }, stance: 'quad',
    hip: [11, 8.5], sh: [24.5, 8.6], head: [29.5, 6.5], arch: 1.2, backW: 1.5, spines: 0.9, spineRise: 0.6, rearKind: 'digi', rearW: 1.7, front: 'leg', frontW: 1.8, ribDepth: 5.6, sternum: true, hipType: 'mammal', hipSize: 0.9,
    neckW: 1.3, neckBend: 0.8, skull: 6.5, skullKind: 'cat', sabre: { w: 0.085, a: [0.84, 0.06], b: [0.86, 0.36], c: [0.74, 0.62] }, tail: { end: [6.5, 11], w: 1, chev: 0.6 } }),
  beast({ id: 'megatherium', name: 'Megatherium', era: 'Ice Age (Pleistocene), 400,000 to 12,000 years ago', w: 48, h: 30, fee: 45, reward: { em: 2, ru: 1 }, stance: 'quad', map: { front: 'arms', '~front': '~arms' },
    hip: [15, 12.5], sh: [30, 11], head: [35, 9], arch: 1.6, backW: 2.4, spines: 1.4, rearKind: 'col', rearW: 3.2, front: 'leg', frontW: 2.6, handClaw: 'claws', clawL: 3, ribDepth: 8.5, sternum: true, hipType: 'mammal', hipSize: 1.5,
    neckW: 1.9, skull: 8, skullKind: 'sloth', tail: { end: [4, 25], mid: [7, 17], w: 2.4, chev: 0.8 } }),
  // ---- Age of Mammals (Paleogene) ----
  swimmer({ id: 'titanoboa', name: 'Titanoboa', era: 'Paleocene, 60 million years ago', w: 62, h: 18, fee: 50, reward: { em: 2, ru: 1 }, parts: snakeParts(62, 18) }),
  beast({ id: 'basilosaurus', name: 'Basilosaurus', era: 'Late Eocene, 38 to 34 million years ago', w: 64, h: 18, fee: 50, reward: { em: 2, ru: 1 }, stance: 'quad',
    hip: [22, 8], sh: [47, 7.5], head: [51, 7], backW: 1.9, spines: 1.2, rear: false, front: 'flipper', flip: 5, shDepth: 3, ribDepth: 4.5, sternum: true, neckW: 1.5, skull: 11, skullKind: 'whale', jaw: true, hipType: 'tiny',
    tail: { end: [1, 9.5], w: 1.8, tip: true, chev: 0.8 }, extra: [['line', 'legs', 0.5, 21.6, 10.4, 22.6, 12, 23.8, 12.3], ['ell', 'legs', 22.6, 12, 0.35, 0.35], ['line', '~legs', 0.45, 20.4, 10.4, 21.2, 12, 22.2, 12.2]] }),
  // ---- Late Cretaceous ----
  beast({ id: 'ankylo', name: 'Ankylosaurus', era: 'Late Cretaceous, 68 to 66 million years ago', w: 56, h: 24, fee: 70, reward: { em: 3, ru: 1 }, stance: 'quad',
    hip: [21, 10.5], sh: [37, 11.5], head: [42, 12], arch: 1.2, backW: 2, spines: 0.8, rearKind: 'quad', rearW: 2.6, front: 'leg', frontW: 2.3, ribDepth: 6.5, hipType: 'ornith', hipSize: 1.2,
    neckW: 1.7, skull: 9, skullKind: 'ankylo', tail: { end: [3, 12], w: 1.7, club: 2.3, chev: 0.8 },
    plates: [[22, 9.4, 1.4], [26, 9, 1.5], [30, 9.1, 1.5], [34, 9.7, 1.4], [37.5, 10.6, 1.2], [18, 10, 1.2], [14.5, 10.8, 1], [24, 11.6, 1], [28, 11.4, 1], [32, 11.8, 1], [11.5, 11.6, 0.8], [40.5, 11.6, 1], [8, 11.8, 0.7]] }),
  beast({ id: 'parasaur', name: 'Parasaurolophus', era: 'Late Cretaceous, 77 to 73 million years ago', w: 58, h: 30, fee: 60, reward: { em: 3 }, stance: 'biped',
    hip: [24, 12], sh: [37, 13.5], head: [44, 9], arch: 1.4, backW: 2, spines: 2.4, rearKind: 'bi', rearW: 2.6, front: 'leg', frontW: 1.3, ribDepth: 7, hipType: 'ornith', neckW: 1.6, neckBend: 1.8,
    skull: 9, skullKind: 'hadro', crest: { pc: 'crest', w: 0.2, w1: 0.15, pts: [[0.3, -0.26], [-0.08, -0.62], [-0.72, -0.84]] }, tail: { end: [2, 14], w: 1.8 } }),
  beast({ id: 'pachy', name: 'Pachycephalosaurus', era: 'Late Cretaceous, 70 to 66 million years ago', w: 46, h: 26, fee: 55, reward: { em: 2, ru: 1 }, stance: 'biped',
    hip: [18, 10], sh: [28, 11], head: [32, 8.5], arch: 1, backW: 1.8, spines: 1.4, rearKind: 'bi', rearW: 2.1, front: 'arm', arm: 3, armW: 0.8, ribDepth: 5.5, hipType: 'ornith', neckW: 1.5, neckBend: 1.2,
    skull: 6.5, skullKind: 'dome', tail: { end: [2, 11], w: 1.6 } }),
  beast({ id: 'carnotaurus', name: 'Carnotaurus', era: 'Late Cretaceous, 72 to 69 million years ago', w: 56, h: 28, fee: 70, reward: { em: 3, ru: 1 }, stance: 'biped',
    hip: [22, 10], sh: [35, 10], head: [41, 6.5], backW: 2, spines: 1.5, rearKind: 'bi', rearW: 2.4, front: 'arm', arm: 1.8, armW: 0.8, fingers: 3, ribDepth: 6.2, gast: true, boot: true, hipType: 'sauri', neckW: 1.8, neckBend: 1,
    skull: 8, skullKind: 'theropod', depth: 0.4, horns: [[0.24, -0.36, 0.2, -0.55, 0.13]], tail: { end: [1, 10.5], w: 1.9 } }),
  beast({ id: 'therizino', name: 'Therizinosaurus', era: 'Late Cretaceous, 70 million years ago', w: 50, h: 30, fee: 75, reward: { em: 3, ru: 1 }, stance: 'biped',
    hip: [18, 13.5], sh: [28, 10], head: [35, 3.5], arch: 0.8, backW: 2, spines: 1.3, rearKind: 'bi', rearW: 2.4, toeL: 0.7, front: 'arm', arm: 8, armW: 1.2, claws: 'claws', clawL: 4.5, ribDepth: 7, gast: true, hipType: 'retro',
    neckW: 1.5, neckBend: 1.5, skull: 6.5, skullKind: 'iguano', tail: { end: [5, 19], w: 1.6 } }),
  beast({ id: 'spino', name: 'Spinosaurus', era: 'mid-Cretaceous, 99 to 93 million years ago', w: 64, h: 30, fee: 90, reward: { ru: 4 }, stance: 'biped',
    hip: [24, 14.5], sh: [38, 14], head: [44, 11.5], backW: 2, sail: 10.5, rearKind: 'bi', rearW: 2, front: 'arm', arm: 6, armW: 1.4, claws: true, clawL: 1.8, ribDepth: 6.5, gast: true, boot: true, hipType: 'sauri',
    neckW: 1.6, neckBend: 1.6, skull: 11, skullKind: 'long', tail: { end: [2, 17], w: 2, tall: 4 } }),
  beast({ id: 'mosasaur', name: 'Mosasaurus', era: 'Late Cretaceous, 82 to 66 million years ago', w: 64, h: 18, fee: 75, reward: { em: 3, ru: 1 }, stance: 'quad',
    hip: [26, 8], sh: [45, 8], head: [48.5, 7.5], backW: 2, spines: 1.2, rear: false, front: 'flipper', flip: 6.5, rearFlip: 5, shDepth: 3, ribDepth: 4.5, hipType: 'tiny', neckW: 1.6,
    skull: 12.5, skullKind: 'mosa', jaw: true, tail: { end: [2, 11.5], mid: [12, 8.6], w: 1.9, tip: true, fluke: 3 } }),
  beast({ id: 'quetzal', name: 'Quetzalcoatlus', era: 'Late Cretaceous, 68 to 66 million years ago', w: 48, h: 30, fee: 80, reward: { em: 2, ru: 2 }, stance: 'quad',
    hip: [13, 16], sh: [19, 12.5], head: [28.5, 3.5], backW: 1.4, spines: 0.7, rearKind: 'quad', rearW: 1.1, front: 'ptero', arm: 13, wingPc: 'wings', ribDepth: 3.5, ribs: 4, hipType: 'sauri', hipSize: 0.6,
    neckW: 1.3, neckN: 6, neckBend: -1, skull: 15, skullKind: 'ptero', crest: { pc: 'crest', w: 0.05, pts: [[0.1, -0.22], [0.2, -0.42], [0.32, -0.22]] }, tail: { end: [10.5, 17], w: 0.6, chev: 0.4 } }),
  // ---- Early Cretaceous ----
  beast({ id: 'iguanodon', name: 'Iguanodon', era: 'Early Cretaceous, 126 to 122 million years ago', w: 58, h: 30, fee: 60, reward: { em: 3 }, stance: 'biped',
    hip: [24, 11], sh: [37, 13], head: [43, 9.5], arch: 1.4, backW: 2, spines: 2, rearKind: 'bi', rearW: 2.6, front: 'leg', frontW: 1.6, thumb: true, ribDepth: 7, hipType: 'ornith', neckW: 1.7, neckBend: 1.4,
    skull: 9, skullKind: 'iguano', tail: { end: [2, 13.5], w: 1.9 } }),
  beast({ id: 'deinonychus', name: 'Deinonychus', era: 'Early Cretaceous, 115 to 108 million years ago', w: 44, h: 20, fee: 50, reward: { em: 2, ru: 1 }, stance: 'biped',
    hip: [17, 7.5], sh: [26, 7.5], head: [31, 4.5], backW: 1.5, spines: 1.1, rearKind: 'bi', rearW: 1.6, sickle: true, front: 'arm', arm: 5, armW: 0.85, claws: true, clawL: 1.3, ribDepth: 4.6, gast: true, hipType: 'retro',
    neckW: 1.3, neckBend: 1.3, skull: 7, skullKind: 'theropod', depth: 0.27, tail: { end: [1, 6.8], mid: [9, 7.2], w: 1.2, chev: 1.1 } }),
  beast({ id: 'utahraptor', name: 'Utahraptor', era: 'Early Cretaceous, 135 million years ago', w: 54, h: 26, fee: 70, reward: { ru: 3 }, stance: 'biped',
    hip: [21, 10], sh: [32, 10], head: [37.5, 6], backW: 1.9, spines: 1.4, rearKind: 'bi', rearW: 2.3, sickle: true, front: 'arm', arm: 6, armW: 1.1, claws: true, clawL: 1.7, ribDepth: 6, gast: true, hipType: 'retro',
    neckW: 1.6, neckBend: 1.3, skull: 9, skullKind: 'theropod', depth: 0.28, tail: { end: [1, 9], mid: [11, 9.6], w: 1.6, chev: 1.1 } }),
  beast({ id: 'psittaco', name: 'Psittacosaurus', era: 'Early Cretaceous, 126 to 101 million years ago', w: 34, h: 18, fee: 35, reward: { em: 2 }, stance: 'biped',
    hip: [13, 7.5], sh: [20, 8.5], head: [23.5, 6.2], backW: 1.3, spines: 1, rearKind: 'bi', rearW: 1.5, front: 'leg', frontW: 0.9, ribDepth: 4.2, hipType: 'ornith', neckW: 1.2, neckBend: 0.8,
    skull: 4.8, skullKind: 'parrot', tail: { end: [1, 8.5], w: 1.1 },
    extra: [['line', 'tail', 0.45, 5, 7.9, 4.6, 5.2], ['line', 'tail', 0.45, 6.6, 7.8, 6.4, 4.8], ['line', 'tail', 0.45, 8.2, 7.8, 8.2, 5]] }),
  // ---- Jurassic ----
  beast({ id: 'allosaurus', name: 'Allosaurus', era: 'Late Jurassic, 155 to 145 million years ago', w: 60, h: 28, fee: 80, reward: { ru: 4 }, stance: 'biped',
    hip: [24, 10], sh: [37, 10], head: [43, 6.5], backW: 2.1, spines: 1.7, rearKind: 'bi', rearW: 2.6, front: 'arm', arm: 5.5, armW: 1.2, claws: true, clawL: 1.8, ribDepth: 6.5, gast: true, boot: true, hipType: 'sauri',
    neckW: 1.9, neckBend: 1.2, skull: 10, skullKind: 'theropod', depth: 0.32, horns: [[0.24, -0.3, 0.29, -0.37, 0.08]], tail: { end: [1, 10], mid: [12, 10.5], w: 2 } }),
  beast({ id: 'brachio', name: 'Brachiosaurus', era: 'Late Jurassic, 154 to 150 million years ago', w: 60, h: 30, fee: 100, reward: { em: 3, ru: 3 }, stance: 'quad',
    hip: [19, 13.5], sh: [31, 10.5], head: [46, 4.5], backW: 2.3, spines: 1.2, rearKind: 'col', rearW: 2.6, hindClaws: true, front: 'col', frontW: 2.6, ribDepth: 9, hipType: 'sauri', hipSize: 1.1,
    neckW: 1.9, neckBend: -2.5, cervRibs: true, skull: 5.5, skullKind: 'brachio', crest: { pc: 'crest', w: 0.12, w1: 0.12, pts: [[0.24, -0.44], [0.48, -0.95], [0.66, -0.46]] },
    tail: { end: [2, 21], mid: [9, 17], w: 1.7 } }),
  beast({ id: 'diplodocus', name: 'Diplodocus', era: 'Late Jurassic, 154 to 152 million years ago', w: 64, h: 24, fee: 90, reward: { em: 3, ru: 2 }, stance: 'quad',
    hip: [26, 9], sh: [37, 10], head: [57, 6], arch: 1, backW: 2.1, spines: 1.6, rearKind: 'col', rearW: 2.5, hindClaws: true, front: 'col', frontW: 2.2, ribDepth: 7.5, hipType: 'sauri',
    neckW: 1.6, neckBend: -1.5, cervRibs: true, skull: 5.5, skullKind: 'diplo', tail: { end: [1, 12], mid: [14, 11], w: 1.7, tip: true } }),
  beast({ id: 'bronto', name: 'Brontosaurus', era: 'Late Jurassic, 156 to 146 million years ago', w: 64, h: 26, fee: 95, reward: { em: 3, ru: 2 }, stance: 'quad',
    hip: [25, 10], sh: [38, 11], head: [56, 5], arch: 1.2, backW: 2.4, spines: 1.8, rearKind: 'col', rearW: 2.9, hindClaws: true, front: 'col', frontW: 2.6, ribDepth: 8, hipType: 'sauri',
    neckW: 2.3, neckBend: -2, cervRibs: true, skull: 5.5, skullKind: 'diplo', tail: { end: [1, 15], mid: [13, 13], w: 1.9, tip: true } }),
  beast({ id: 'archaeopteryx', name: 'Archaeopteryx', era: 'Late Jurassic, 150 million years ago', w: 30, h: 16, fee: 45, reward: { em: 2, ru: 1 }, stance: 'biped',
    hip: [12, 7], sh: [17.5, 6.8], head: [20.5, 3.8], backW: 1.1, spines: 0.5, rearKind: 'bi', rearW: 1.05, front: 'wing', arm: 5, armW: 0.65, claws: true, clawL: 0.7, ribDepth: 3, ribs: 4, gast: true, hipType: 'retro', hipSize: 0.6,
    neckW: 0.9, neckBend: 0.8, skull: 4, skullKind: 'theropod', depth: 0.32, tail: { end: [1, 5.5], w: 0.85, chev: 0.6 } }),
  beast({ id: 'dilophosaurus', name: 'Dilophosaurus', era: 'Early Jurassic, 193 million years ago', w: 54, h: 26, fee: 60, reward: { em: 3, ru: 1 }, stance: 'biped',
    hip: [21, 10], sh: [33, 10], head: [38.5, 6.5], backW: 1.8, spines: 1.4, rearKind: 'bi', rearW: 2.1, front: 'arm', arm: 4.5, armW: 1, claws: true, clawL: 1.5, ribDepth: 5.6, gast: true, boot: true, hipType: 'sauri',
    neckW: 1.5, neckBend: 1.4, skull: 8, skullKind: 'theropod', depth: 0.26, crest: { pc: 'crest', w: 0.04, pts: [[0.3, -0.24], [0.6, -0.74], [0.93, -0.2]], plate: [[0.32, -0.24], [0.46, -0.52], [0.6, -0.58], [0.76, -0.44], [0.92, -0.2], [0.62, -0.28]] },
    tail: { end: [1, 10], w: 1.6 } }),
  beast({ id: 'plesio', name: 'Plesiosaurus', era: 'Early Jurassic, 199 to 175 million years ago', w: 60, h: 20, fee: 65, reward: { em: 3, ru: 1 }, stance: 'quad',
    hip: [17, 10], sh: [29, 10], head: [53, 6], backW: 1.9, spines: 1, rear: false, front: 'flipper', flip: 8, rearFlip: 7, shDepth: 3, ribDepth: 4.5, gast: true, hipType: 'tiny', hipSize: 1.4,
    neckW: 1.8, neckN: 13, neckBend: -2, skull: 5.5, skullKind: 'plesio', tail: { end: [3, 12], w: 1.3 } }),
  beast({ id: 'ichthyo', name: 'Ichthyosaurus', era: 'Early Jurassic, 200 to 190 million years ago', w: 46, h: 20, fee: 55, reward: { em: 2, ru: 1 }, stance: 'quad',
    hip: [17, 9], sh: [28, 9], head: [29.5, 8.6], arch: 1.6, backW: 1.8, spines: 1, rear: false, front: 'flipper', flip: 6, rearFlip: 4, shDepth: 3, ribDepth: 5, neck: false, hipType: 'tiny',
    skull: 12.5, skullKind: 'ichthyo', tail: { end: [2, 13.5], mid: [8, 10], w: 1.5, fluke: 5 } }),
  // ---- Triassic ----
  beast({ id: 'coelophysis', name: 'Coelophysis', era: 'Late Triassic, 210 million years ago', w: 44, h: 20, fee: 45, reward: { em: 2 }, stance: 'biped',
    hip: [17, 8], sh: [25.5, 8], head: [31.5, 4], backW: 1.2, spines: 0.9, rearKind: 'bi', rearW: 1.35, front: 'arm', arm: 3.5, armW: 0.7, claws: true, clawL: 1, ribDepth: 4, gast: true, boot: true, hipType: 'sauri', hipSize: 0.8,
    neckW: 1, neckBend: 2, skull: 6.5, skullKind: 'long', tail: { end: [1, 8], w: 1.1 } }),
  beast({ id: 'plateo', name: 'Plateosaurus', era: 'Late Triassic, 214 to 204 million years ago', w: 54, h: 28, fee: 60, reward: { em: 3, ru: 1 }, stance: 'biped',
    hip: [21, 11], sh: [32, 12], head: [41, 6.5], backW: 2, spines: 1.5, rearKind: 'bi', rearW: 2.3, front: 'arm', arm: 6.5, armW: 1.3, claws: true, clawL: 1.7, ribDepth: 6.2, gast: true, hipType: 'sauri',
    neckW: 1.5, neckBend: 1.6, skull: 6, skullKind: 'theropod', depth: 0.28, tail: { end: [1, 13], w: 1.7 } }),
  beast({ id: 'herrera', name: 'Herrerasaurus', era: 'Late Triassic, 231 million years ago', w: 50, h: 22, fee: 55, reward: { em: 2, ru: 1 }, stance: 'biped',
    hip: [19, 9], sh: [29.5, 9], head: [35, 5.5], backW: 1.7, spines: 1.2, rearKind: 'bi', rearW: 1.9, front: 'arm', arm: 4.5, armW: 1, claws: true, clawL: 1.4, ribDepth: 5, gast: true, boot: true, hipType: 'sauri',
    neckW: 1.4, neckBend: 1.2, skull: 7.5, skullKind: 'theropod', depth: 0.3, tail: { end: [1, 9], w: 1.5 } }),
  // ---- Permian ----
  beast({ id: 'dimetrodon', name: 'Dimetrodon', era: 'Early Permian, 295 to 272 million years ago', w: 46, h: 22, fee: 50, reward: { em: 2, ru: 1 }, stance: 'quad',
    hip: [15, 13], sh: [27.5, 13.5], head: [30.5, 13.5], backW: 1.6, sail: 10, rearKind: 'quad', rearW: 1.6, front: 'leg', frontW: 1.5, ribDepth: 4.5, hipType: 'sauri', hipSize: 0.9,
    neckW: 1.3, skull: 8, skullKind: 'synapsid', tail: { end: [1, 18.5], w: 1.3 } }),
// (the fish follow)
  // ---- Devonian ----
  swimmer({ id: 'tiktaalik', name: 'Tiktaalik', era: 'Late Devonian, 375 million years ago', w: 44, h: 14, fee: 50, reward: { em: 2, ru: 1 }, parts: [
    ['vert', 'spine', 1.4, 0.3, 30, 7, 20, 7.6, 12, 8], ['vert', 'tail', 1.1, 0.3, 12, 8, 3, 8.4],
    ['poly', 'tail', 9, 7.7, 2, 6.2, 2, 10.4, 9, 8.6], ['gap', null, 0.35, 8, 8, 2.5, 6.8], ['gap', null, 0.35, 8, 8.2, 2.5, 9.8],
    ...[29, 27, 25, 23, 21, 19, 17].map(x => ['line', 'ribs', 0.9, x, 7.6, x - 0.8, 10.6]),
    ['poly', 'skull', 30, 5.6, 38, 6, 43, 7.6, 38, 9, 30, 9], ['gap', null, 0.4, 33, 5.8, 33.4, 9], ['gap', null, 0.4, 37, 6, 37.4, 9], ['line', 'jaw', 0.9, 30.5, 9.4, 42.5, 8.6], ['hole', null, 34, 6.3, 0.6, 0.6], ['hole', null, 35.6, 6.3, 0.6, 0.6],
    ['line', 'fins', 1.2, 29, 9, 31, 11.5, 33.4, 12.6], ['line', 'fins', 0.8, 33.4, 12.6, 35.6, 12.6], ['line', 'fins', 0.6, 33.4, 12.6, 35, 13.4], ['line', 'fins', 1, 16, 9.2, 17.4, 11.6, 19.6, 12.2]] }),
  swimmer({ id: 'dunkleosteus', name: 'Dunkleosteus', era: 'Late Devonian, 382 to 358 million years ago', w: 48, h: 20, fee: 70, reward: { em: 2, ru: 2 }, parts: [
    ['poly', 'shield', 30, 3, 39, 2.5, 45, 6, 46, 10, 41, 11, 31, 12], ['gap', null, 0.5, 36, 2.6, 36.5, 11.4], ['gap', null, 0.5, 30.5, 7.4, 45.6, 7.6], ['gap', null, 0.4, 40, 2.8, 41, 7.4], ['hole', null, 42, 5.4, 1, 1],
    ['poly', 'jaw', 34, 11, 46.6, 10.4, 47.4, 13, 43, 14.2, 35, 13.6], ['gap', null, 0.4, 40, 11, 40.5, 14], ['poly', 'jaw', 46, 9.8, 47.6, 11.2, 46.4, 12],
    ['poly', 'body', 28, 4.5, 31, 4, 31, 12, 28, 12.6],
    ['vert', 'spine', 1.4, 0.4, 28, 8, 18, 8.4, 10, 9], ['vert', 'tail', 1.1, 0.4, 10, 9, 3, 9.2],
    ['poly', 'tail', 5, 9, 0.5, 3, 2, 9.2, 0.5, 15], ['gap', null, 0.4, 4.5, 9, 1, 4.5], ['gap', null, 0.4, 4.5, 9.2, 1, 13.6],
    ['poly', 'fins', 31, 12, 27, 16, 25, 15.6, 28, 12], ['line', 'fins', 0.8, 20, 8, 18, 4.6], ['line', 'fins', 0.8, 16, 8.6, 15, 12]] }),
  // ---- Ordovician: the oldest animals with bone ----
  swimmer({ id: 'sacabambaspis', name: 'Sacabambaspis', era: 'Ordovician, 465 to 450 million years ago', w: 34, h: 12, fee: 50, reward: { em: 3, ru: 1 }, parts: [
    ['poly', 'shield', 18, 2.5, 28, 3, 32, 5.5, 32, 8, 28, 9.6, 18, 9.8], ['gap', null, 0.5, 20, 6.2, 29, 6.3], ['gap', null, 0.4, 24, 2.8, 24, 9.6], ['gap', null, 0.4, 28, 3, 28.5, 9.4], ['hole', null, 30, 5.2, 0.7, 0.7], ['hole', null, 30, 7.4, 0.7, 0.7],
    ['line', 'jaw', 0.6, 32.6, 6, 32.6, 7.6],
    ['ell', 'body', 14.5, 6.2, 4.2, 3], ...[11.5, 13.5, 15.5].map(x => ['gap', null, 0.4, x, 3.4, x - 0.6, 9]), ['gap', null, 0.4, 10.5, 6.2, 18.4, 6.2],
    ['vert', 'tail', 1, 0.35, 10.5, 6.2, 3.5, 6.3], ['poly', 'tail', 5, 6.2, 0.5, 3.6, 1.6, 6.2, 0.5, 8.8], ['gap', null, 0.3, 4.4, 6.2, 1, 4.4], ['gap', null, 0.3, 4.4, 6.2, 1, 8]] })
);
// eras by depth, shallowest first: the deeper you dig, the older the rock
const ERAS = [
  { name: 'Ice Age', from: 1, ids: ['mammoth', 'smilodon', 'megatherium'] },
  { name: 'Age of Mammals', from: 3, ids: ['titanoboa', 'basilosaurus'] },
  { name: 'Late Cretaceous', from: 4, ids: ['raptor', 'trike', 'rex', 'ankylo', 'parasaur', 'pachy', 'carnotaurus', 'therizino', 'spino', 'mosasaur', 'quetzal'] },
  { name: 'Early Cretaceous', from: 7, ids: ['iguanodon', 'deinonychus', 'utahraptor', 'psittaco'] },
  { name: 'Jurassic', from: 8, ids: ['stego', 'allosaurus', 'brachio', 'diplodocus', 'bronto', 'archaeopteryx', 'dilophosaurus', 'plesio', 'ichthyo'] },
  { name: 'Triassic', from: 10, ids: ['coelophysis', 'plateo', 'herrera'] },
  { name: 'Permian', from: 11, ids: ['dimetrodon'] },
  { name: 'Devonian', from: 12, ids: ['tiktaalik', 'dunkleosteus'] },
  { name: 'Ordovician', from: 13, ids: ['sacabambaspis'] }
];
// v64 (Dexter: one bone per depth, with a real map): every depth is the dig site of ONE skeleton, in era order, so an
// era spans as many depths as it has skeletons (Ice Age 1-3, ... Late Cretaceous 6-16, ... Ordovician 36)
{ let d = 1; for (const E of ERAS) { E.from = d; d += E.ids.length; } }
const SITE_N = ERAS.reduce((a, E) => a + E.ids.length, 0);
const eraOfDepth = d => { let e = ERAS[0]; for (const E of ERAS) if (d >= E.from) e = E; return e; };
// the finished skeleton for the museum: the same drawing at 3 pixels a block, shaded like the geode art
function skelArt(sp, R = 3) {
  if (sp.art && sp.artR === R) return sp.art;
  const W2 = sp.w * R, H2 = sp.h * R, m = new Uint8Array(W2 * H2);
  const segD = (px, py, ax, ay, bx, by) => { const dx = bx - ax, dy = by - ay, L = dx * dx + dy * dy; let t = L ? ((px - ax) * dx + (py - ay) * dy) / L : 0; t = t < 0 ? 0 : t > 1 ? 1 : t; return Math.hypot(ax + dx * t - px, ay + dy * t - py); };
  const inP = (px, py, P) => { let c = false; for (let i = 0, j = P.length - 2; i < P.length; j = i, i += 2) { const xi = P[i], yi = P[i + 1], xj = P[j], yj = P[j + 1]; if ((yi > py) !== (yj > py) && px < (xj - xi) * (py - yi) / (yj - yi) + xi) c = !c; } return c; };
  for (const [op, pc, ...a] of sp.draw) {
    const far = pc && pc[0] === '~'; let test, bb;
    if (op === 'line') { test = (px, py) => { for (let k = 1; k + 3 < a.length; k += 2) if (segD(px, py, a[k], a[k + 1], a[k + 2], a[k + 3]) <= a[0] / 2) return true; return false; }; const xs = a.slice(1).filter((_, i) => i % 2 === 0), ys = a.slice(1).filter((_, i) => i % 2 === 1); bb = [Math.min(...xs) - a[0], Math.min(...ys) - a[0], Math.max(...xs) + a[0], Math.max(...ys) + a[0]]; }
    else if (op === 'gap') { test = (px, py) => segD(px, py, a[1], a[2], a[3], a[4]) <= a[0] / 2; bb = [Math.min(a[1], a[3]) - a[0], Math.min(a[2], a[4]) - a[0], Math.max(a[1], a[3]) + a[0], Math.max(a[2], a[4]) + a[0]]; }
    else if (op === 'ell' || op === 'hole') { test = (px, py) => ((px - a[0]) / a[2]) ** 2 + ((py - a[1]) / a[3]) ** 2 <= 1; bb = [a[0] - a[2], a[1] - a[3], a[0] + a[2], a[1] + a[3]]; }
    else if (op === 'poly') { test = (px, py) => inP(px, py, a); const xs = a.filter((_, i) => i % 2 === 0), ys = a.filter((_, i) => i % 2 === 1); bb = [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)]; }
    else if (op === 'vert') { // round-cornered vertebrae, a little gap between each
      const pts = [], step = a[0] + a[1];
      for (let k = 2; k + 3 < a.length; k += 2) { const dx = a[k + 2] - a[k], dy = a[k + 3] - a[k + 1], L = Math.hypot(dx, dy); for (let s = 0; s < L; s += step) pts.push(a[k] + dx * s / L, a[k + 1] + dy * s / L); }
      pts.push(a[a.length - 2], a[a.length - 1]); const r = a[0] / 2;
      test = (px, py) => { for (let k = 0; k < pts.length; k += 2) { const dx = Math.abs(px - pts[k]), dy = Math.abs(py - pts[k + 1]); if (dx <= r && dy <= r && (dx + dy) <= r * 1.6) return true; } return false; };
      const xs = pts.filter((_, i) => i % 2 === 0), ys = pts.filter((_, i) => i % 2 === 1); bb = [Math.min(...xs) - r, Math.min(...ys) - r, Math.max(...xs) + r, Math.max(...ys) + r]; }
    if (!test) continue;
    const x0 = Math.max(0, Math.floor(bb[0] * R) - 1), y0 = Math.max(0, Math.floor(bb[1] * R) - 1), x1 = Math.min(W2 - 1, Math.ceil(bb[2] * R) + 1), y1 = Math.min(H2 - 1, Math.ceil(bb[3] * R) + 1);
    for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) if (test((x + 0.5) / R, (y + 0.5) / R)) m[y * W2 + x] = op === 'hole' || op === 'gap' ? 0 : far ? 2 : 1;
  }
  const cv = document.createElement('canvas'); cv.width = W2; cv.height = H2; const c = cv.getContext('2d'), id = c.createImageData(W2, H2), d = id.data;
  const at = (x, y) => x < 0 || y < 0 || x >= W2 || y >= H2 ? 0 : m[y * W2 + x];
  const NEAR = [[176, 156, 120], [224, 208, 172], [248, 238, 212]], FAR = [[118, 104, 82], [152, 138, 110], [176, 162, 134]];
  for (let y = 0; y < H2; y++) for (let x = 0; x < W2; x++) {
    const v = m[y * W2 + x];
    if (!v) { // v50: the outline goes around the bone, outside it, so thin bones keep their full width
      const nb = Math.max(at(x - 1, y), at(x + 1, y), at(x, y - 1), at(x, y + 1)); if (!nb) continue;
      const i = (y * W2 + x) * 4; d[i] = 34; d[i + 1] = 24; d[i + 2] = 16; d[i + 3] = 255; continue; }
    const me = v, same = (xx, yy) => at(xx, yy) === me, R0 = me === 2 ? FAR : NEAR;
    let col;
    // a near bone drawn over a far one keeps an outline against it, so the two read apart
    if (me === 1 && (at(x - 1, y) === 2 || at(x + 1, y) === 2 || at(x, y - 1) === 2 || at(x, y + 1) === 2)) col = [62, 46, 30];
    else if (!same(x, y - 1) || !same(x - 1, y)) col = R0[2];
    else if (!same(x, y + 1) || !same(x + 1, y)) col = R0[0];
    else col = R0[1];
    const n = (hash(x + sp.w * 7, y * 3 + 1) - 0.5) * 10; let r = col[0] + n, g = col[1] + n, b = col[2] + n * 0.8;
    if (hash(x * 5 + 3, y * 11 + sp.h) > 0.965 && col !== R0[2]) { r -= 30; g -= 30; b -= 26; } // pores
    const i = (y * W2 + x) * 4; d[i] = r; d[i + 1] = g; d[i + 2] = b; d[i + 3] = 255;
  }
  c.putImageData(id, 0, 0); sp.art = cv; sp.artR = R; return cv;
}
