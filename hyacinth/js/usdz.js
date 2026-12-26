// The card as a 3D file (USDZ) that iPhones open by themselves. It is put together here: nothing is sent anywhere.
// Paper bends through a few joints per petal; the card's four leaves only turn. It pulls open, waits, and folds shut again, round and round.
import { mesh, card, poseOpen, poseCard, spineAt } from './shape.js?v=9fc56524';
import { pageFlowers, pageCard } from './world.js?v=9fc56524';
import { design } from './state.js?v=9fc56524';
import { surface } from './print.js?v=9fc56524';
import { crc32 } from './zip.js?v=9fc56524';

const NP = 7, FA = 20, FR = 8, VP = 1 + (FA + 1) * FR, VN = VP * NP, AK = 5, RK = 5, NJ = NP * AK * RK, STEPS = 48, FPS = 30, END = 270;
const ease = x => (x = Math.max(0, Math.min(1, x)), x * x * (3 - 2 * x)), gam = t => 180 * (ease((t - 15) / 90) - ease((t - 180) / 75));
const up = (a, i) => [a[i], a[i + 2], -a[i + 1]]; // the studio's table is flat in x and y; in the file, y points up
const num = v => +v.toFixed(5), tup = a => `(${a.map(num).join(', ')})`, list = a => `[${a.join(', ')}]`;

function skin() { // each point of a petal follows the four joints nearest to it
  const ji = new Int32Array(VN * 4), jw = new Float32Array(VN * 4), hat = (x, n) => { const i = Math.min(n - 2, Math.floor(x * (n - 1))), t = x * (n - 1) - i; return [[i, 1 - t], [i + 1, t]]; };
  for (let v = 0; v < VN; v++) { const k = Math.floor(v / VP), i = v % VP, s = i ? Math.floor((i - 1) / FR) / FA : .5, t = i ? ((i - 1) % FR + 1) / FR : 0; let n = 0; for (const [a, wa] of hat(s, AK)) for (const [r, wr] of hat(t, RK)) { ji[v * 4 + n] = (k * AK + a) * RK + r; jw[v * 4 + n] = wa * wr; n++; } }
  return { ji, jw };
}
/* the turn that best carries one cloud of points onto another (Müller's way), starting from the last one found */
function turn(A, q) {
  for (let n = 0; n < 40; n++) {
    const [w, x, y, z] = q, R = [1 - 2 * (y * y + z * z), 2 * (x * y + w * z), 2 * (x * z - w * y), 2 * (x * y - w * z), 1 - 2 * (x * x + z * z), 2 * (y * z + w * x), 2 * (x * z + w * y), 2 * (y * z - w * x), 1 - 2 * (x * x + y * y)]; // by columns
    let ox = 0, oy = 0, oz = 0, d = 0; for (let c = 0; c < 9; c += 3) { ox += R[c + 1] * A[c + 2] - R[c + 2] * A[c + 1]; oy += R[c + 2] * A[c] - R[c] * A[c + 2]; oz += R[c] * A[c + 1] - R[c + 1] * A[c]; d += R[c] * A[c] + R[c + 1] * A[c + 1] + R[c + 2] * A[c + 2]; }
    const k = 1 / (Math.abs(d) + 1e-9); ox *= k; oy *= k; oz *= k; const a = Math.hypot(ox, oy, oz); if (a < 1e-7) break;
    const s = Math.sin(a / 2) / a, c = Math.cos(a / 2), dx = ox * s, dy = oy * s, dz = oz * s, p = [c * w - dx * x - dy * y - dz * z, c * x + dx * w + dy * z - dz * y, c * y - dx * z + dy * w + dz * x, c * z + dx * y - dy * x + dz * w], l = Math.hypot(...p); q = p.map(v => v / l);
  }
  return q;
}
function fit(weights, rest, frames, at) { // weights over points; for every pose: where the weighted middle goes and how the patch turns
  let total = 0; const c = [0, 0, 0]; for (const [v, w] of weights) { total += w; for (let k = 0; k < 3; k++) c[k] += w * rest[v * 3 + k]; } for (let k = 0; k < 3; k++) c[k] /= total;
  const T = [], Q = []; let q = [1, 0, 0, 0];
  for (let f = frames.length - 1; f >= 0; f--) {
    const P = frames[f], t = [0, 0, 0], A = new Float64Array(9); for (const [v, w] of weights) for (let k = 0; k < 3; k++) t[k] += w * P[at + v * 3 + k] / total;
    for (const [v, w] of weights) for (let j = 0; j < 3; j++) for (let i = 0; i < 3; i++) A[j * 3 + i] += w * (P[at + v * 3 + i] - t[i]) * (rest[v * 3 + j] - c[j]);
    q = turn(A, q); T[f] = t; Q[f] = q;
  }
  return { c, T, Q };
}
const keys = (() => { const k = [0]; for (let t = 15; t < 105; t += 3) k.push(t); k.push(105, 180); for (let t = 183; t < 255; t += 3) k.push(t); k.push(255, END); return [...new Set(k)]; })();
const blend = t => { const x = gam(t) / 180 * STEPS, i = Math.min(STEPS - 1, Math.floor(x)); return [i, x - i]; };
const lerp = (a, b, w) => a.map((v, k) => v + (b[k] - v) * w), nlerp = (a, b, w) => { const s = a[0] * b[0] + a[1] * b[1] + a[2] * b[2] + a[3] * b[3] < 0 ? -1 : 1, p = a.map((v, k) => v + (s * b[k] - v) * w), l = Math.hypot(...p); return p.map(v => v / l); };
const samples = f => `{\n${keys.map(t => `      ${t}: ${f(t)},`).join('\n')}\n    }`;

function pose(rest) { // the studio's own shapes, from shut to open
  const F = [], C = []; for (let f = 0; f <= STEPS; f++) { const g = 180 * f / STEPS; poseOpen(g, .035); poseCard({ open: g, spine: spineAt(g) });
    const a = new Float32Array(mesh.pos.length), b = new Float32Array(card.pos.length); for (let i = 0; i < a.length; i += 3) a.set(up(mesh.pos, i), i); for (let i = 0; i < b.length; i += 3) b.set(up(card.pos, i), i); F.push(a); C.push(b); }
  const nor = new Float32Array(mesh.nor.length); for (let i = 0; i < nor.length; i += 3) nor.set(up(mesh.nor, i), i); poseOpen(rest, .035); poseCard({ open: rest, spine: spineAt(rest) });
  return { F, C, nor };
}
function paintPage(src, mirror, NF) { // the throat of each flower shaded in, and the cut line, as the studio draws them
  const c = document.createElement('canvas'), w = c.width = src.width, h = c.height = src.height, g = c.getContext('2d'); g.drawImage(src, 0, 0);
  const at = (n, v) => { const u = mesh.uv[(n * VN + v) * 2]; return [(mirror ? 1 - u : u) * w, (1 - mesh.uv[(n * VN + v) * 2 + 1]) * h]; }, rim = (k, j) => k * VP + 1 + j * FR + FR - 1;
  g.globalCompositeOperation = 'multiply';
  for (let n = 0; n < NF; n++) { const [x, y] = at(n, 0), [X, Y] = at(n, rim(0, FA / 2)), R = .55 * Math.hypot(X - x, Y - y), s = g.createRadialGradient(x, y, 0, x, y, R), lo = Math.round(255 * (mirror ? .84 : .78)); s.addColorStop(0, `rgb(${lo},${lo},${lo})`); s.addColorStop(1, '#fff'); g.fillStyle = s; g.beginPath(); g.arc(x, y, R, 0, 7); g.fill(); }
  g.globalCompositeOperation = 'source-over';
  if (design.line.on) { g.strokeStyle = design.line.color; g.lineWidth = w / 8.5 * .052; g.lineJoin = g.lineCap = 'round'; for (let n = 0; n < NF; n++) for (let k = 0; k < NP; k++) { g.beginPath(); for (let j = 0; j <= FA; j++) g.lineTo(...at(n, rim(k, j))); g.stroke(); } }
  return c;
}
const jpg = c => new Promise((ok, no) => c.toBlob(b => b ? b.arrayBuffer().then(a => ok(new Uint8Array(a))) : no(new Error('no picture')), 'image/jpeg', .9));

const material = (name, file) => `    def Material "${name}" {
      token outputs:surface.connect = </Card/Looks/${name}/s.outputs:surface>
      def Shader "s" {
        uniform token info:id = "UsdPreviewSurface"
        float inputs:roughness = 1
        float inputs:metallic = 0
        float inputs:ior = 1
${file ? `        color3f inputs:diffuseColor.connect = </Card/Looks/${name}/d.outputs:rgb>
        color3f inputs:emissiveColor.connect = </Card/Looks/${name}/e.outputs:rgb>` : '        color3f inputs:diffuseColor = (0.96, 0.95, 0.92)'}
        token outputs:surface
      }
${file ? `      def Shader "st" {
        uniform token info:id = "UsdPrimvarReader_float2"
        string inputs:varname = "st"
        float2 outputs:result
      }
` + [['d', .6], ['e', .35]].map(([n, k]) => `      def Shader "${n}" {
        uniform token info:id = "UsdUVTexture"
        asset inputs:file = @./${file}@
        token inputs:sourceColorSpace = "sRGB"
        token inputs:wrapS = "clamp"
        token inputs:wrapT = "clamp"
        float4 inputs:scale = (${k}, ${k}, ${k}, 1)
        float2 inputs:st.connect = </Card/Looks/${name}/st.outputs:result>
        float3 outputs:rgb
      }
`).join('') : ''}    }
`;
function meshText(name, P, N, st, tris, look, extra = '') {
  const lo = [1e9, 1e9, 1e9], hi = [-1e9, -1e9, -1e9]; P.forEach(p => { for (let k = 0; k < 3; k++) { lo[k] = Math.min(lo[k], p[k]); hi[k] = Math.max(hi[k], p[k]); } });
  return `    def Mesh "${name}" (prepend apiSchemas = ["MaterialBindingAPI"${extra ? ', "SkelBindingAPI"' : ''}]) {
      uniform token subdivisionScheme = "none"
      float3[] extent = [${tup(lo)}, ${tup(hi)}]
      int[] faceVertexCounts = ${list(new Array(tris.length / 3).fill(3))}
      int[] faceVertexIndices = ${list(tris)}
      point3f[] points = ${list(P.map(tup))}
      normal3f[] normals = ${list(N.map(tup))} (interpolation = "vertex")
      texCoord2f[] primvars:st = ${list(st.map(tup))} (interpolation = "vertex")
      rel material:binding = </Card/Looks/${look}>
${extra}    }
`;
}
function zip(files) { // stored, each file starting on a 64-byte mark, as the format asks
  const enc = new TextEncoder(), parts = [], dir = []; let at = 0;
  const head = (sig, len) => { const b = new Uint8Array(len), v = new DataView(b.buffer); v.setUint32(0, sig, true); return [b, v]; };
  for (const [name, data] of files) {
    const n = enc.encode(name), pad = (64 - (at + 30 + n.length + 4) % 64) % 64, crc = crc32(data), [h, v] = head(0x04034b50, 30 + n.length + 4 + pad);
    v.setUint16(4, 20, true); v.setUint32(14, crc, true); v.setUint32(18, data.length, true); v.setUint32(22, data.length, true); v.setUint16(26, n.length, true); v.setUint16(28, 4 + pad, true); h.set(n, 30); v.setUint16(30 + n.length, 0x1986, true); v.setUint16(32 + n.length, pad, true);
    const [d, w] = head(0x02014b50, 46 + n.length); w.setUint16(4, 20, true); w.setUint16(6, 20, true); w.setUint32(16, crc, true); w.setUint32(20, data.length, true); w.setUint32(24, data.length, true); w.setUint16(28, n.length, true); w.setUint32(42, at, true); d.set(n, 46);
    parts.push(h, data); dir.push(d); at += h.length + data.length;
  }
  const size = dir.reduce((a, d) => a + d.length, 0), [e, v] = head(0x06054b50, 22); v.setUint16(8, files.length, true); v.setUint16(10, files.length, true); v.setUint32(12, size, true); v.setUint32(16, at, true);
  return new Blob([...parts, ...dir, e], { type: 'model/vnd.usdz+zip' });
}

export async function usdz({ rest = () => new Promise(r => setTimeout(r)), open = 180 } = {}) {
  const NF = mesh.pos.length / 3 / VN, IN = mesh.IN, idx = Array.from(mesh.idx.subarray(0, IN)), back = []; for (let i = 0; i < idx.length; i += 3) back.push(idx[i + 2], idx[i + 1], idx[i]);
  const { F, C, nor } = pose(open), { ji, jw } = skin(); await rest();
  const o = { ...surface(), grain: 1 }, front = paintPage(pageFlowers(false, o, 150), false, NF), rear = paintPage(pageFlowers(true, o, 150), true, NF), sheet = pageCard(o, 220);
  const files = [['front.jpg', await jpg(front)], ['back.jpg', await jpg(rear)], ['card.jpg', await jpg(sheet)]]; await rest();
  const out = [`#usda 1.0
(
  defaultPrim = "Card"
  upAxis = "Y"
  metersPerUnit = 0.0254
  startTimeCode = 0
  endTimeCode = ${END}
  timeCodesPerSecond = ${FPS}
  framesPerSecond = ${FPS}
)

def Xform "Card" (kind = "component") {
  def Scope "Looks" {
${material('front', 'front.jpg')}${material('back', 'back.jpg')}${material('card', 'card.jpg')}${material('paper')}  }
`];
  const names = list(Array.from({ length: NJ }, (_, j) => `"j${j}"`)), weights = Array.from({ length: NJ }, () => []); for (let v = 0; v < VN; v++) for (let c = 0; c < 4; c++) if (jw[v * 4 + c] > 0) weights[ji[v * 4 + c]].push([v, jw[v * 4 + c]]);
  const indices = list(Array.from(ji)), shares = list(Array.from(jw, num));
  for (let n = 0; n < NF; n++) {
    const at = n * VN * 3, rst = F[STEPS].subarray(at, at + VN * 3), J = weights.map(w => fit(w, rst, F, at)), path = `</Card/flower${n}`;
    const lo = [1e9, 1e9, 1e9], hi = [-1e9, -1e9, -1e9]; for (const P of F) for (let i = at; i < at + VN * 3; i++) { const k = i % 3; lo[k] = Math.min(lo[k], P[i] - .05); hi[k] = Math.max(hi[k], P[i] + .05); }
    const binds = list(J.map(j => `((1,0,0,0), (0,1,0,0), (0,0,1,0), (${j.c.map(num).join(',')},1))`));
    out.push(`  def SkelRoot "flower${n}" {
    float3[] extent = [${tup(lo)}, ${tup(hi)}]
    def Skeleton "skel" (prepend apiSchemas = ["SkelBindingAPI"]) {
      uniform token[] joints = ${names}
      uniform matrix4d[] bindTransforms = ${binds}
      uniform matrix4d[] restTransforms = ${binds}
      rel skel:animationSource = ${path}/anim>
    }
    def SkelAnimation "anim" {
      uniform token[] joints = ${names}
      half3[] scales = ${list(new Array(NJ).fill('(1, 1, 1)'))}
      float3[] translations.timeSamples = ${samples(t => { const [i, w] = blend(t); return list(J.map(j => tup(lerp(j.T[i], j.T[i + 1], w)))); })}
      quatf[] rotations.timeSamples = ${samples(t => { const [i, w] = blend(t); return list(J.map(j => tup(nlerp(j.Q[i], j.Q[i + 1], w)))); })}
    }
`);
    for (const [name, sgn, tris] of [['front', 1, idx], ['back', -1, back]]) {
      const P = [], N = [], st = []; for (let v = 0; v < VN; v++) { const i = v * 3, m = [nor[at + i], nor[at + i + 1], nor[at + i + 2]]; P.push([0, 1, 2].map(k => rst[i + k] + m[k] * .0025 * sgn)); N.push(m.map(x => x * sgn)); const u = mesh.uv[(n * VN + v) * 2]; st.push([sgn > 0 ? u : 1 - u, mesh.uv[(n * VN + v) * 2 + 1]]); }
      out.push(meshText(name, P, N, st, tris, name, `      rel skel:skeleton = ${path}/skel>
      matrix4d primvars:skel:geomBindTransform = ((1,0,0,0), (0,1,0,0), (0,0,1,0), (0,0,0,1))
      int[] primvars:skel:jointIndices = ${indices} (\n        elementSize = 4\n        interpolation = "vertex"\n      )
      float[] primvars:skel:jointWeights = ${shares} (\n        elementSize = 4\n        interpolation = "vertex"\n      )
`));
    }
    out.push('  }\n'); await rest();
  }
  for (let q = 0; q < 4; q++) { // the card itself
    const at = q * 12, rst = C[STEPS].subarray(at, at + 12), corners = [0, 1, 2, 3].map(v => Array.from(rst.subarray(v * 3, v * 3 + 3))), J = fit([0, 1, 2, 3].map(v => [v, 1]), rst, C, at), inside = q < 2;
    const a = corners[1].map((v, k) => v - corners[0][k]), b = corners[3].map((v, k) => v - corners[0][k]); let n = [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]; const l = Math.hypot(...n); n = n.map(v => v / l);
    const st = [0, 1, 2, 3].map(v => { const u = card.uv[(q * 4 + v) * 2], w = card.uv[(q * 4 + v) * 2 + 1]; return inside ? [u, w / 2] : [1 - u, 1 - w / 2]; });
    const matrix = t => { const [i, f] = blend(t), [w, x, y, z] = nlerp(J.Q[i], J.Q[i + 1], f), to = lerp(J.T[i], J.T[i + 1], f), R = [[1 - 2 * (y * y + z * z), 2 * (x * y + w * z), 2 * (x * z - w * y)], [2 * (x * y - w * z), 1 - 2 * (x * x + z * z), 2 * (y * z + w * x)], [2 * (x * z + w * y), 2 * (y * z - w * x), 1 - 2 * (x * x + y * y)]]; const move = to.map((v, k) => v - (R[0][k] * J.c[0] + R[1][k] * J.c[1] + R[2][k] * J.c[2])); return `( ${R.map(r => tup([...r, 0])).join(', ')}, ${tup([...move, 1])} )`; };
    out.push(`  def Xform "leaf${q}" {
    matrix4d xformOp:transform.timeSamples = ${samples(matrix)}
    uniform token[] xformOpOrder = ["xformOp:transform"]
`, meshText('printed', corners, corners.map(() => n), st, [0, 1, 2, 0, 2, 3], 'card'), meshText('plain', corners.map(p => p.map((v, k) => v - n[k] * .004)), corners.map(() => n.map(v => -v)), st, [2, 1, 0, 3, 2, 0], 'paper'), '  }\n');
  }
  out.push('}\n');
  return zip([['card.usda', new TextEncoder().encode(out.join(''))], ...files]);
}
