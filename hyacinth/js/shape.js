// The paper: petal outline, the seven flowers, how they fold, how they sit on the print sheet, and the card.
// Everything is in inches. Flower frame: drawn side up, the cut-out gap points to +y.
import { clamp, mix, smooth, seg, V, Q, DEG } from './m.js?v=169493f0';
import bloom from './bloom-data.js?v=169493f0';

export const R = 1.65, S = 3.5, Q8 = Math.PI / 8, C45 = Math.SQRT1_2;
export const FL = [...'ABCDEFG'], NF = 7, NP = 7;
export const SHEET = { w: 8.5, h: 11 };
export const PLACE = { A: [-2.146, 3.624, 196.82], B: [1.791, 3.785, 7.751], C: [-1.004, .746, 145.57], D: [2.308, .377, 179.3], E: [-2.679, -1.6, 89.958], F: [2.336, -2.475, 127.068], G: [-.088, -3.543, 305.179] };
export const MID = { A: 0, D: 0, G: 0, B: -90, E: -90, C: 90, F: 90 }, LAY = { A: 0, B: 1, C: 1, D: 2, E: 3, F: 3, G: 4 };
export const HH = .012, DOT = .78, SPINE = 11 * HH * R, LZ = 2 * HH * R, CC = .82 * R, TAB = .97;
// one colour per glue joint: [flower, petal, flower that lands on it, its underside petal, colour]
export const PAIRS = [['A', 2, 'B', 5, '#E6194B'], ['A', 4, 'C', 1, '#2FA84F'], ['A', 3, 'D', 6, '#FFE119'], ['B', 4, 'D', 1, '#3557D6'], ['C', 2, 'D', 5, '#F58231'], ['D', 2, 'E', 5, '#42D4F4'],
  ['B', 3, 'E', 6, '#8A1EB4'], ['D', 4, 'F', 1, '#BFEF45'], ['C', 3, 'F', 6, '#F032E6'], ['F', 2, 'G', 5, '#0F8A80'], ['D', 3, 'G', 6, '#8C5A1E'], ['E', 4, 'G', 1, '#FFC0D6'], ['A', 6, '', 0, '#111111'], ['G', 3, '', 0, '#B8B8B8']];

/* ---- petal outline ---- */
const SN = Math.sin(Q8);
export const TIP_D = 1 / (1 + SN), TIP_R = TIP_D * SN;             // rounded end: centre distance and radius, petal length 1
export const mid = k => Math.PI / 2 - (k + 1) * Math.PI / 4;       // direction of petal k on the flat flower
export const rim = f => TIP_D * Math.cos(f) + Math.sqrt(Math.max(0, TIP_R * TIP_R - (TIP_D * Math.sin(f)) ** 2));
export function arcPts(k, scale = R, n = 24) { // rounded end of petal k, going clockwise from its left side
  const a = mid(k), d = TIP_D * scale, r = TIP_R * scale, o = [];
  for (let i = 0; i <= n; i++) { const s = a + Q8 + Math.PI / 2 - (2 * Q8 + Math.PI) * i / n; o.push([d * Math.cos(a) + r * Math.cos(s), d * Math.sin(a) + r * Math.sin(s)]); }
  return o;
}
export const petalPts = (k, scale = R, n = 24) => [[0, 0], ...arcPts(k, scale, n)];
export function cutPts(n = 24) { // the whole line scissors follow
  const o = [[0, 0]]; for (let k = 0; k < 7; k++) o.push(...arcPts(k, k == 6 ? R * TAB : R, n)); return o;
}
// petal map: a sheet of paper a little larger than one petal; x to the right with the tip up, seen from the side being drawn
export const MAP = { x0: -.31 * R, x1: .31 * R, y0: -.03 * R, y1: 1.03 * R }; MAP.w = MAP.x1 - MAP.x0; MAP.h = MAP.y1 - MAP.y0;

/* ---- meshes ---- */
const NA = 10, NR = 5, VF = 1 + 6 * NA * NR;                        // simulation grid
export const FA = 20, FR = 8, VP = 1 + (FA + 1) * FR, VN = VP * NP; // drawing grid, per petal and per flower
const phiU = u => Q8 * (.7 * (2 * u - 1) - .3 * Math.cos(Math.PI * u));
const simId = (k, j, i) => i == 0 ? 0 : 1 + ((k % 6) * NA + j) % (6 * NA) * NR + i - 1;
function cr(x, n) { // Catmull-Rom weights on 0..n, straight past the ends
  const i = Math.min(n - 1, Math.floor(x)), t = x - i, t2 = t * t, t3 = t2 * t, w = [-.5 * t3 + t2 - .5 * t, 1.5 * t3 - 2.5 * t2 + 1, -1.5 * t3 + 2 * t2 + .5 * t, .5 * t3 - .5 * t2], m = new Map(), put = (a, v) => m.set(a, (m.get(a) || 0) + v);
  w.forEach((v, q) => { const a = i - 1 + q; if (a < 0) { put(0, 2 * v); put(1, -v); } else if (a > n) { put(n, 2 * v); put(n - 1, -v); } else put(a, v); });
  return m;
}
/* where on the simulated grid a point of the flat paper really lies. Between grid lines the two drift apart, most of all beside the notches, which would bend the outline there */
const node = Array.from({ length: NA + 1 }, (_, j) => Array.from({ length: NR + 1 }, (_, i) => { const f = phiU(j / NA), q = Math.pow(i / NR, .9) * rim(f) * R; return [q * Math.sin(f), q * Math.cos(f)]; }));
function onGrid(ju, iu, x, y) {
  const at = (j, i) => { let X = 0, Y = 0; for (const [a, p] of cr(j, NA)) for (const [b, r] of cr(i, NR)) { X += p * r * node[a][b][0]; Y += p * r * node[a][b][1]; } return [X, Y]; }, edge = ju == 0 || ju == NA, e = 1e-3; let j = ju, i = iu;
  for (let n = 0; n < 12; n++) {
    const [X, Y] = at(j, i), dx = x - X, dy = y - Y; if (Math.hypot(dx, dy) < 1e-7) break; const [ax, ay] = at(j, i + e), ux = (ax - X) / e, uy = (ay - Y) / e; if (edge) { i += (dx * ux + dy * uy) / (ux * ux + uy * uy); continue; } // a crease stays a crease
    const s = j + e > NA ? -e : e, [bx, by] = at(j + s, i), vx = (bx - X) / s, vy = (by - Y) / s, D = vx * uy - vy * ux; if (Math.abs(D) < 1e-9) break; j = clamp(j + clamp((dx * uy - dy * ux) / D, -.5, .5), .02, NA - .02); i = clamp(i + clamp((vx * dy - vy * dx) / D, -.5, .5), .02, NR + .8);
  }
  return [j, i];
}
export const mesh = (() => {
  const N = VN * NF, flat = new Float32Array(N * 2), loc = new Float32Array(N * 2), tag = new Float32Array(N * 2), uv = new Float32Array(N * 2), st = new Float32Array(VN * 2), idx = [], wi = new Uint16Array(VN * 16), ww = new Float32Array(VN * 16), ni = new Uint16Array(VN * 4), nw = new Float32Array(VN * 4);
  let v = 0;
  for (let k = 0; k < NP; k++) {
    const sc = k == 6 ? TAB : 1, a = mid(k), a0 = a + Q8, a1 = a - Q8, den = Math.sin(a1 - a0), b = v;
    const add = (ju, iu) => { // ju in 0..NA, iu in 0..NR
      const f = phiU(ju / NA), q = Math.pow(iu / NR, .9) * rim(f) * R * sc, x = q * Math.cos(a - f), y = q * Math.sin(a - f), [ej, ei] = iu ? onGrid(ju, iu * Math.pow(sc, 1 / .9), q * Math.sin(f), q * Math.cos(f)) : [ju, 0], wj = cr(ej, NA), wr = cr(ei, NR), m = new Map();
      for (const [j, p] of wj) for (const [i, r] of wr) { const id = simId(k, j, i); m.set(id, (m.get(id) || 0) + p * r); }
      let c = 0; for (const [id, w] of m) if (Math.abs(w) > 1e-7) { wi[v * 16 + c] = id; ww[v * 16 + c] = w; c++; }
      const nj = clamp(ej, 0, NA), nr = Math.min(ei, NR), j0 = Math.min(NA - 1, Math.floor(nj)), i0 = Math.min(NR - 1, Math.floor(nr)), tj = nj - j0, ti = nr - i0, g = (j, i) => ((k % 6) * (NA + 1) + j) * (NR + 1) + i;
      ni.set([g(j0, i0), g(j0 + 1, i0), g(j0, i0 + 1), g(j0 + 1, i0 + 1)], v * 4); nw.set([(1 - tj) * (1 - ti), tj * (1 - ti), (1 - tj) * ti, tj * ti], v * 4);
      st[v * 2] = (x * Math.sin(a1) - y * Math.cos(a1)) / den; st[v * 2 + 1] = (Math.cos(a0) * y - Math.sin(a0) * x) / den;
      for (let n = 0; n < NF; n++) {
        const o = (n * VN + v) * 2, [px, py, rot] = PLACE[FL[n]], c = Math.cos(rot * DEG), s = Math.sin(rot * DEG);
        flat[o] = x; flat[o + 1] = y; loc[o] = q * Math.sin(f); loc[o + 1] = q * Math.cos(f); tag[o] = n; tag[o + 1] = k;
        uv[o] = (px + x * c - y * s) / SHEET.w + .5; uv[o + 1] = (py + x * s + y * c) / SHEET.h + .5;
      }
      v++;
    };
    add(NA / 2, 0); for (let j = 0; j <= FA; j++) for (let i = 1; i <= FR; i++) add(j / FA * NA, i / FR * NR);
    const at = (j, i) => i ? b + 1 + j * FR + i - 1 : b;
    for (let j = 0; j < FA; j++) for (let i = 0; i < FR; i++) { idx.push(at(j, i), at(j + 1, i + 1), at(j, i + 1)); if (i) idx.push(at(j, i), at(j + 1, i), at(j + 1, i + 1)); }
  }
  const IN = idx.length, all = new Uint32Array(IN * NF); for (let n = 0; n < NF; n++) for (let i = 0; i < IN; i++) all[n * IN + i] = idx[i] + n * VN;
  return { N, IN, flat, loc, tag, uv, st, idx: all, wi, ww, ni, nw, pos: new Float32Array(N * 3), nor: new Float32Array(N * 3), on: new Uint8Array(NF).fill(1), ver: 0 };
})();

/* ---- pose from the paper simulation: gam = how far the card is open, 0..180, right page flat on the table ---- */
const raw = (() => { const b = atob(bloom), u = new Uint8Array(b.length); for (let i = 0; i < b.length; i++) u[i] = b.charCodeAt(i); return new Int16Array(u.buffer); })(), FRAMES = raw.length / (NF * VF * 3);
const simP = new Float32Array(NF * VF * 3), gridN = new Float32Array(6 * (NA + 1) * (NR + 1) * 3);
export function poseOpen(gam, z = .03, only = null) {
  if (!touching) { touching = []; poseOpen(180); touching = findTouching(); }
  const x = clamp(gam / 180) * (FRAMES - 1), i = Math.min(FRAMES - 2, Math.floor(x)), w = x - i, q = R / 8000, W = NF * VF * 3, A = i * W, B = A + W;
  for (let v = 0; v < W; v++) simP[v] = (raw[A + v] * (1 - w) + raw[B + v] * w) * q;
  const { pos, nor, wi, ww, ni, nw } = mesh, G = (NR + 1) * 3;
  for (let n = 0; n < NF; n++) {
    if (only && !only.includes(n)) continue;
    mesh.on[n] = 1; const b = n * VF * 3, P = (k, j, i) => b + simId(k, j, i) * 3;
    for (let k = 0; k < 6; k++) for (let j = 0; j <= NA; j++) {
      const row = (k * (NA + 1) + j) * G; let sx = 0, sy = 0, sz = 0;
      for (let i = 1; i <= NR; i++) {
        const jl = P(k, Math.max(0, j - 1), i), jr = P(k, Math.min(NA, j + 1), i), ii = P(k, j, i - 1), io = P(k, j, Math.min(NR, i + 1));
        const ax = simP[jr] - simP[jl], ay = simP[jr + 1] - simP[jl + 1], az = simP[jr + 2] - simP[jl + 2], bx = simP[io] - simP[ii], by = simP[io + 1] - simP[ii + 1], bz = simP[io + 2] - simP[ii + 2];
        let nx = ay * bz - az * by, ny = az * bx - ax * bz, nz = ax * by - ay * bx; const l = Math.hypot(nx, ny, nz) || 1; nx /= l; ny /= l; nz /= l;
        gridN[row + i * 3] = nx; gridN[row + i * 3 + 1] = ny; gridN[row + i * 3 + 2] = nz; if (i == 1) { sx = nx; sy = ny; sz = nz; }
      }
      gridN[row] = sx; gridN[row + 1] = sy; gridN[row + 2] = sz;
    }
    for (let v = 0; v < VN; v++) {
      let px = 0, py = 0, pz = 0, nx = 0, ny = 0, nz = 0;
      for (let c = v * 16, e = c + 16; c < e; c++) { const w = ww[c]; if (w == 0) break; const s = b + wi[c] * 3; px += w * simP[s]; py += w * simP[s + 1]; pz += w * simP[s + 2]; }
      for (let c = v * 4, e = c + 4; c < e; c++) { const w = nw[c], s = ni[c] * 3; nx += w * gridN[s]; ny += w * gridN[s + 1]; nz += w * gridN[s + 2]; }
      const l = Math.hypot(nx, ny, nz) || 1, o = (n * VN + v) * 3, d = v >= 6 * VP ? -.007 : 0; nx /= l; ny /= l; nz /= l;
      pos[o] = px + nx * d; pos[o + 1] = py + ny * d; pos[o + 2] = pz + nz * d + z; nor[o] = nx; nor[o + 1] = ny; nor[o + 2] = nz;
    }
  }
  if (!only) keepApart();
  { // paper never passes through the card: anything that sank into a page is laid on it instead
    const g = gam * DEG, c = Math.cos(g), s = Math.sin(g), z0 = z - .005 + spineAt(gam), E = .012, Y = S / 2 + .02;
    for (let i = 0; i < pos.length; i += 3) { if (Math.abs(pos[i + 1]) > Y) continue; const x = pos[i], w = pos[i + 2] - z0, d = x * c + w * s, h = x * s - w * c; if (d > -.05 && d < S + .02 && h < E && h > -.6) { pos[i] += (E - h) * s; pos[i + 2] -= (E - h) * c; } if (pos[i] > -.05 && pos[i] < S + .02 && pos[i + 2] < z - .005 + E) pos[i + 2] = z - .005 + E; }
  }
  mesh.ver++;
}

/* glued petals lie on each other without cutting through: a point of the upper petal that dipped into the lower one is lifted back out */
let touching = null; const side = [0, 0]; // [how far above, how far beside] a triangle a point is
function over(v, t) {
  const { pos: P, idx } = mesh, a = idx[t] * 3, b = idx[t + 1] * 3, c = idx[t + 2] * 3, ux = P[b] - P[a], uy = P[b + 1] - P[a + 1], uz = P[b + 2] - P[a + 2], wx = P[c] - P[a], wy = P[c + 1] - P[a + 1], wz = P[c + 2] - P[a + 2];
  let nx = uy * wz - uz * wy, ny = uz * wx - ux * wz, nz = ux * wy - uy * wx; const l = Math.hypot(nx, ny, nz); if (l < 1e-9) return null; nx /= l; ny /= l; nz /= l;
  const dx = P[v] - P[a], dy = P[v + 1] - P[a + 1], dz = P[v + 2] - P[a + 2], h = dx * nx + dy * ny + dz * nz; side[0] = h; side[1] = Math.sqrt(Math.max(0, dx * dx + dy * dy + dz * dz - h * h)); return [nx, ny, nz, a, b, c];
}
function findTouching() { // which point rests on which triangle, looked up once with the card open
  const { pos: P, idx, IN } = mesh, T = IN / NP, out = [];
  for (const [a, ka, b, kb] of PAIRS) {
    if (!b) continue; const A = FL.indexOf(a), B = FL.indexOf(b);
    for (const e of [-1, 0, 1]) for (let i = 0, k = (kb + e + NP) % NP; i < VP; i++) {
      const v = (B * VN + k * VP + i) * 3; let best = -1, near = .12;
      for (const d of [-1, 0, 1]) for (let t = A * IN + (ka + d + NP) % NP * T, end = t + T; t < end; t += 3) {
        const q = idx[t] * 3; if (Math.abs(P[v] - P[q]) > .3 || Math.abs(P[v + 1] - P[q + 1]) > .3 || Math.abs(P[v + 2] - P[q + 2]) > .3) continue; const n = over(v, t); if (!n || Math.abs(side[0]) >= near) continue;
        const h = side[0], f = [P[v] - n[0] * h, P[v + 1] - n[1] * h, P[v + 2] - n[2] * h], c = n.slice(3); let inside = true;
        for (let s = 0; s < 3 && inside; s++) { const g = c[s], j = c[(s + 1) % 3], x = P[j] - P[g], y = P[j + 1] - P[g + 1], z = P[j + 2] - P[g + 2], X = f[0] - P[g], Y = f[1] - P[g + 1], Z = f[2] - P[g + 2]; inside = (y * Z - z * Y) * n[0] + (z * X - x * Z) * n[1] + (x * Y - y * X) * n[2] > -1e-9; }
        if (inside) { near = Math.abs(h); best = t; }
      }
      if (best >= 0) out.push([v, best, k == 6 ? .005 : kb == 6 && k == 0 ? .013 : .008]); // the tab lies between its neighbour and its own first petal
    }
  }
  return out;
}
function keepApart() {
  const P = mesh.pos;
  for (const [v, t, gap] of touching) { const n = over(v, t), h = side[0]; if (!n || h < -gap || h > .05 || side[1] > .2) continue; const m = h + gap; P[v] -= n[0] * m; P[v + 1] -= n[1] * m; P[v + 2] -= n[2] * m; }
}

/* ---- rigid folds used while building the card: each petal is a flat plate between two creases ---- */
export function fam(psi) { // a flower folded toward a flat fan: x right, y along the middle petal, z = side with three dots
  const a = Math.sin(Q8), b = Math.cos(Q8) * Math.cos(psi), c = Math.cos(Q8) * Math.sin(psi), al = Math.atan2(a, b) + Math.acos(Math.min(1, C45 / Math.hypot(a, b))), s = Math.sin(al), k = Math.cos(al);
  const e = [[-a, b, -c], [a, b, -c], [s, k, 0], [a, b, c], [-a, b, c], [-s, k, 0]]; e.push([...e[0]], [...e[1]]); return e;
}
export function cup(phi) { const s = Math.sqrt((1 - C45) / (1 - Math.cos(phi))), z = Math.sqrt(Math.max(0, 1 - s * s)); return Array.from({ length: 8 }, (_, k) => { const a = -Math.PI / 2 - (k - 3.5) * phi; return [s * Math.cos(a), s * Math.sin(a), z]; }); }
const frameQ = e => { const y = V.norm(V.add(e[2], e[5])), x = V.norm(V.sub(e[2], e[5])); return Q.basis(x, y, V.cross(x, y)); };
let PC = 1; { let lo = .1, hi = 1.4; const c = cup(Math.PI / 3), g = V.dot(c[2], c[5]); for (let i = 0; i < 50; i++) { PC = (lo + hi) / 2; const f = fam(PC); V.dot(f[2], f[5]) < g ? lo = PC : hi = PC; } }
const Qcup = Q.mul(frameQ(fam(PC)), Q.conj(frameQ(cup(Math.PI / 3)))), PSI = .011;
export const Qface = Q.conj(Qcup);                                 // turns a flower so its drawn side looks up
export const rays = (u, psi = PSI) => u <= 1 ? cup(mix(Math.PI / 4, Math.PI / 3, u)).map(v => Q.rot(Qcup, v)) : fam(mix(PC, psi, u - 1)); // 0 flat, 1 cup, 2 flat fan
export const fanQ = (n, turn = 0) => Q.z(MID[n] + turn);
export const stackZ = n => 1.5 * HH * R + LAY[n] * LZ;
export const held = {};                                            // last rigid pose of each flower, for placing glue drops
export function poseRays(name, O, e) {
  const n = FL.indexOf(name), { pos, nor, st } = mesh; mesh.on[n] = 1; mesh.ver++;
  const nr = []; for (let k = 0; k < 7; k++) nr.push(V.norm(V.cross(e[k + 1], e[k])));
  let op = 9; for (let j = 0; j < 6; j++) op = Math.min(op, V.dist(e[(j + 1) % 6], e[(j + 5) % 6])); op = V.dist(e[0], e[6]) > .01 ? 1 : clamp(op / .5);
  held[name] = { O, e, nr };
  for (let v = 0; v < VN; v++) {
    const k = Math.floor(v / VP), s = st[v * 2], t = st[v * 2 + 1], a = e[k], b = e[k + 1], m = nr[k], o = (k == 0 ? .022 : k == 6 ? .006 : .012) * op - (k == 6 ? .005 * (1 - op) : 0), i = (n * VN + v) * 3;
    pos[i] = O[0] + s * a[0] + t * b[0] + o * m[0]; pos[i + 1] = O[1] + s * a[1] + t * b[1] + o * m[1]; pos[i + 2] = O[2] + s * a[2] + t * b[2] + o * m[2]; nor[i] = m[0]; nor[i + 1] = m[1]; nor[i + 2] = m[2];
  }
}
export const put = (name, x, y, z, q, u, psi) => poseRays(name, [x, y, z], rays(u, psi).map(v => Q.rot(q, v)));
export function hideAll() { mesh.on.fill(0); mesh.ver++; }

/* ---- card: a 7 x 7 sheet folded in four. Quads: inside left/right, outside left/right ---- */
export const card = { pos: new Float32Array(48), nor: new Float32Array(48), uv: new Float32Array(32), on: 0, ver: 0 };
{ let o = 0; for (const iy of [0, 1]) for (const ix of [0, 1]) for (const [i, j] of [[0, 0], [1, 0], [1, 1], [0, 1]]) { const u = (ix + i) / 2; card.uv[o++] = iy ? 1 - u : u; card.uv[o++] = iy ? 1 - j : j; } }
export function poseCard({ fold = 180, open = 180, x: ox = 0, z: oz = .03, spine = 0 } = {}) {
  const a = fold * DEG, G = open * DEG, ca = Math.cos(a), sa = Math.sin(a), cg = Math.cos(G), sg = Math.sin(G), p = card.pos; let o = 0;
  for (const iy of [0, 1]) for (const ix of [0, 1]) {
    const s = o;
    for (const [i, j] of [[0, 0], [1, 0], [1, 1], [0, 1]]) {
      const x = (ix - 1 + i) * S; let y, h;
      if (!iy) { y = (j - .5) * S; h = 0; } else { y = S / 2 + j * S * ca; h = -j * S * sa - .02 * (fold / 180); }
      if (ix) { p[o] = x + ox; p[o + 1] = y; p[o + 2] = h + oz; } else { const d = -x; p[o] = d * cg + h * sg + ox; p[o + 1] = y; p[o + 2] = d * sg - h * cg + oz + spine; }
      o += 3;
    }
    const n = V.norm(V.cross([p[s + 3] - p[s], p[s + 4] - p[s + 1], p[s + 5] - p[s + 2]], [p[s + 9] - p[s], p[s + 10] - p[s + 1], p[s + 11] - p[s + 2]])); for (let q = 0; q < 4; q++) card.nor.set(n, s + q * 3);
  }
  card.on = 1; card.ver++;
}
export const spineAt = g => { const w = clamp((g - 5) / 50); return SPINE * (1 - w * w * (3 - 2 * w)); };
