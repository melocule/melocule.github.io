// Brushes people bring along: Photoshop .abr (old and new), Procreate .brush / .brushset, or any picture used as a tip.
import { BASE } from './brushes.js?v=169493f0';
import { addTip, tips } from './paint.js?v=169493f0';
import { kit, ctx, A, setTool } from './app.js?v=169493f0';
import { acts, closePop, togglePop, popKind } from './studio.js?v=169493f0';
import { recall, remember } from './file.js?v=169493f0';
import { unzip } from './zip.js?v=169493f0';
import { pen } from './input.js?v=169493f0';
import { clamp } from './m.js?v=169493f0';

/* ---- reading Photoshop's file ---- */
class In { // big-endian reader
  constructor(b, p = 0) { this.b = b; this.v = new DataView(b.buffer, b.byteOffset, b.byteLength); this.p = p; }
  u8() { return this.v.getUint8(this.p++); } i16() { const x = this.v.getInt16(this.p); this.p += 2; return x; } u16() { const x = this.v.getUint16(this.p); this.p += 2; return x; }
  i32() { const x = this.v.getInt32(this.p); this.p += 4; return x; } u32() { const x = this.v.getUint32(this.p); this.p += 4; return x; } f64() { const x = this.v.getFloat64(this.p); this.p += 8; return x; } f32() { const x = this.v.getFloat32(this.p); this.p += 4; return x; }
  s(n) { let o = ''; for (let i = 0; i < n; i++) o += String.fromCharCode(this.b[this.p++]); return o; } key() { return this.s(this.i32() || 4); }
  text() { const n = this.u32(); let o = ''; for (let i = 0; i < n; i++) { const c = this.u16(); if (c) o += String.fromCharCode(c); } return o; }
}
function thing(r, d = 0) { r.text(); const o = Object.create(null); o.is = r.key(); const n = r.u32(); for (let i = 0; i < n; i++) { const k = r.key(); o[k.trim()] = value(r, r.s(4), d + 1); } return o; }
function value(r, t, d) {
  if (d > 40) throw new Error('too deep');
  switch (t) {
    case 'Objc': case 'GlbO': return thing(r, d); case 'VlLs': { const n = r.i32(), l = []; for (let i = 0; i < n; i++) l.push(value(r, r.s(4), d + 1)); return l; }
    case 'doub': return r.f64(); case 'UntF': { const u = r.s(4), x = r.f64(); return u == '#Prc' ? x / 100 : x; } case 'UnFl': { const u = r.s(4), x = r.f32(); return u == '#Prc' ? x / 100 : x; }
    case 'TEXT': return r.text(); case 'enum': r.key(); return r.key(); case 'long': return r.i32(); case 'comp': r.p += 8; return 0; case 'bool': return !!r.u8(); case 'type': case 'GlbC': r.text(); return r.key(); case 'alis': case 'tdta': { const n = r.i32(); r.p += n; return null; }
    case 'obj ': { const n = r.i32(); for (let i = 0; i < n; i++) { const q = r.s(4); if (q == 'prop') { r.text(); r.key(); r.key(); } else if (q == 'Clss') { r.text(); r.key(); } else if (q == 'Enmr') { r.text(); r.key(); r.key(); r.key(); } else if (q == 'rele') { r.text(); r.key(); r.i32(); } else if (q == 'Idnt' || q == 'indx') r.i32(); else if (q == 'name') { r.text(); r.key(); r.text(); } else throw new Error('ref ' + q); } return null; }
    default: throw new Error('type ' + t);
  }
}
function bitmap(r, end) { // -> {w, h, a: opacity 0..255, top row first}
  const y = r.i32(), x = r.i32(), h = r.i32() - y, w = r.i32() - x, depth = r.i16(), pack = r.u8(); if (w < 1 || h < 1 || w > 10000 || h > 10000 || (depth != 8 && depth != 16)) throw new Error('bad tip'); const q = depth / 8, row = w * q, raw = new Uint8Array(row * h);
  if (!pack) { raw.set(r.b.subarray(r.p, Math.min(end, r.p + raw.length))); r.p += raw.length; } else { const n = []; for (let i = 0; i < h; i++) n.push(r.u16()); for (let i = 0; i < h; i++) { let o = i * row; const e = r.p + n[i], stop = o + row; while (r.p < e && o < stop) { const c = r.v.getInt8(r.p++); if (c >= 0) { for (let k = 0; k <= c && o < stop; k++) raw[o++] = r.b[r.p++]; } else if (c != -128) { const v = r.b[r.p++]; for (let k = 0; k <= -c && o < stop; k++) raw[o++] = v; } } r.p = e; } }
  if (q == 1) return { w, h, a: raw }; const a = new Uint8Array(w * h); let m = 0; for (let i = 0; i < a.length; i++) m = Math.max(m, raw[i * 2] << 8 | raw[i * 2 + 1]); const k = m > 32768 ? 255 / 65535 : 255 / 32768; for (let i = 0; i < a.length; i++) a[i] = Math.round((raw[i * 2] << 8 | raw[i * 2 + 1]) * k); return { w, h, a };
}
export function readABR(b) { // -> list of plain brush descriptions
  const r = new In(b), v = r.i16(), out = [];
  if (v == 1 || v == 2) {
    const n = r.u16(); for (let i = 0; i < n && r.p + 6 < b.length; i++) { const type = r.u16(), size = r.u32(), end = r.p + size; if (end > b.length) break; try { r.p += 4; const spacing = r.u16() / 100; if (type == 1) { const d = r.u16(), round = r.u16() / 100, angle = r.i16(), hard = r.u16() / 100; out.push({ name: '', px: d, spacing, round, angle, hard }); } else if (type == 2) { const name = v == 2 ? r.text() : ''; r.p += 9; const tip = bitmap(r, end); out.push({ name, px: Math.max(tip.w, tip.h), spacing, tip }); } } catch (e) { console.warn(e); } r.p = end; } return out;
  }
  if (![6, 7, 9, 10].includes(v)) throw new Error('unknown brush file ' + v); const minor = r.i16(), tipsBy = new Map(); let desc = null;
  while (r.p + 12 <= b.length) {
    if (r.s(4) != '8BIM') break; const kind = r.s(4), size = r.u32(), end = Math.min(b.length, r.p + size);
    try { if (kind == 'samp') while (r.p + 4 <= end) { const n = r.u32() + 3 & ~3, e = Math.min(end, r.p + n); try { const id = r.s(r.u8()); r.p += minor == 1 ? 10 : 264; tipsBy.set(id, bitmap(r, e)); } catch (x) { console.warn(x); } r.p = e; } else if (kind == 'desc') { r.i32(); desc = thing(r); } } catch (x) { console.warn(kind, x); }
    r.p = end + 3 & ~3;
  }
  if (desc?.Brsh) for (const d of desc.Brsh) { const s = d.Brsh || {}, o = { name: d.Nm || '', px: s.Dmtr || 30, spacing: s.Intr === false ? .05 : s.Spcn ?? .25, round: s.Rndn ?? 1, angle: s.Angl || 0, hard: s.Hrdn, d }; if (s.sampledData) { o.tip = tipsBy.get(s.sampledData); if (!o.tip) continue; } else if (s.is == 'dBrush' || s.is == 'dTips') o.kind = 'bristle'; out.push(o); }
  if (!out.length) for (const [id, tip] of tipsBy) out.push({ name: '', px: Math.max(tip.w, tip.h), spacing: .25, tip }); return out;
}
const PEN = 2, TILT = 3, DIR = 6;
function fromPhotoshop(o) { // Photoshop's settings in this studio's terms
  const d = o.d || {}, t = d.toolOptions || {}, on = (x, k) => x?.bVTy == k, b = { spacing: clamp(o.spacing, .01, 3), round: clamp(o.round ?? 1, .05, 1), angle: o.angle || 0, hard: o.hard ?? .95, accum: 'over', raw: true, flow: clamp((t.flow ?? 100) / 100, .02, 1), opacity: clamp((t.Opct ?? 100) / 100, .05, 1), stream: clamp((t.smoothingValue ?? 20) / 110, .1, .8) };
  if (d.useTipDynamics) { const m = d.minimumDiameter ?? 0; if (on(d.szVr, PEN)) { b.pSize = 1; b.minSize = clamp(m, .02, 1); } if (on(d.szVr, TILT)) b.tiltSize = 2; b.jSize = clamp(d.szVr?.jitter || 0); b.jAngle = clamp(d.angleDynamics?.jitter || 0); if (on(d.angleDynamics, DIR) || on(d.angleDynamics, 5)) b.follow = true; if (on(d.angleDynamics, TILT)) b.azimuth = true; }
  if (t.usePressureOverridesSize) { b.pSize = 1; b.minSize = Math.min(b.minSize ?? .05, .05); } if (d.usePaintDynamics) { for (const x of [d.opVr, d.prVr]) if (on(x, PEN)) b.pFlow = Math.max(b.pFlow || 0, 1 - (x.Mnm || 0)); b.jFlow = clamp(d.opVr?.jitter || 0); } if (t.usePressureOverridesOpacity) b.pFlow = 1; if (!b.pSize && !b.pFlow) b.pFlow = .6;
  if (d.useScatter) { b.scatter = clamp((d.scatterDynamics?.jitter || 0) * .5, 0, 4); b.count = clamp(Math.round(d.Cnt || 1), 1, 8); } if (d.useTexture) b.tooth = clamp((d.textureDepth ?? .5) * .9); if (d.Nose) b.tooth = Math.max(b.tooth || 0, .35); if (d.Wtdg) Object.assign(b, { wet: .6, gran: .2, blend: 'multiply', opacity: .85, accum: 'max' });
  if (o.kind == 'bristle') Object.assign(b, { tip: 'bristle', follow: true, spacing: .02, accum: 'max' }); const size = clamp(o.px / 300, .02, 1.1); return { ...b, size, max: clamp(size * 4, .4, 3) };
}

/* ---- reading Procreate's file ---- */
function plist(b) { // Apple's binary property list
  const v = new DataView(b.buffer, b.byteOffset, b.byteLength), e = b.length - 32, os = b[e + 6], rs = b[e + 7], big = p => Number(v.getBigUint64(p)), n = (p, s) => { let x = 0; for (let i = 0; i < s; i++) x = x * 256 + b[p + i]; return x; }, table = big(e + 24), seen = new Map();
  const at = i => { if (seen.has(i)) return seen.get(i); let p = n(table + i * os, os); const m = b[p++], hi = m >> 4, lo = m & 15; let len = lo; if (hi > 3 && hi != 8 && lo == 15) { const s = 1 << (b[p++] & 15); len = n(p, s); p += s; } let o = null;
    if (hi == 0) o = lo == 9 ? true : lo == 8 ? false : null; else if (hi == 1) o = lo == 3 ? Number(v.getBigInt64(p)) : n(p, 1 << lo); else if (hi == 2) o = lo == 2 ? v.getFloat32(p) : v.getFloat64(p); else if (hi == 5) { o = ''; for (let k = 0; k < len; k++) o += String.fromCharCode(b[p + k]); } else if (hi == 6) { o = ''; for (let k = 0; k < len; k++) o += String.fromCharCode(v.getUint16(p + k * 2)); } else if (hi == 8) o = { uid: n(p, lo + 1) }; else if (hi == 10) { o = []; seen.set(i, o); for (let k = 0; k < len; k++) o.push(at(n(p + k * rs, rs))); } else if (hi == 13) { o = {}; seen.set(i, o); for (let k = 0; k < len; k++) o[at(n(p + k * rs, rs))] = at(n(p + (len + k) * rs, rs)); } seen.set(i, o); return o; }; return at(big(e + 16));
}
async function picture(bytes, invert = null) { // any picture as a tip; light or dark, with or without see-through parts
  const i = await createImageBitmap(new Blob([bytes])), k = Math.min(1, 1024 / Math.max(i.width, i.height)), w = Math.max(1, Math.round(i.width * k)), h = Math.max(1, Math.round(i.height * k)), c = document.createElement('canvas'); c.width = w; c.height = h; const g = c.getContext('2d', { willReadFrequently: true }); g.imageSmoothingQuality = 'high'; g.drawImage(i, 0, 0, w, h); const d = g.getImageData(0, 0, w, h).data, a = new Uint8Array(w * h); let clear = 0, rim = 0, n = 0;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const j = (y * w + x) * 4; if (d[j + 3] < 250) clear++; if (!x || !y || x == w - 1 || y == h - 1) { rim += (d[j] + d[j + 1] + d[j + 2]) / 3; n++; } } const see = clear > w * h * .02, dark = invert ?? (!see && rim / n < 110); // dark surroundings mean light paint, as Procreate stores it
  for (let j = 0; j < a.length; j++) { const l = d[j * 4] * .299 + d[j * 4 + 1] * .587 + d[j * 4 + 2] * .114, m = d[j * 4 + 3] / 255; a[j] = see ? d[j * 4 + 3] : (dark ? l : 255 - l) * m; } return { w, h, a };
}
async function readProcreate(b) {
  const z = await unzip(b), out = []; for (const f of Object.keys(z).filter(n => /(^|\/)Brush\.archive$/.test(n) && !/Sub\d|__MACOSX/.test(n)).slice(0, 120)) {
    try { const dir = f.slice(0, -13), p = plist(await z[f]()), o = p.$objects, root = o[p.$top.root.uid], q = k => { const x = root[k]; return x && x.uid != null ? o[x.uid] : x; }, num = (k, d) => typeof q(k) == 'number' ? q(k) : d; let tip = null; if (z[dir + 'Shape.png']) tip = await picture(await z[dir + 'Shape.png'](), !q('shapeInverted'));
      const s = num('plotSpacing', .08), ps = num('dynamicsPressureSize', 0), po = Math.max(num('dynamicsPressureOpacity', 0), num('dynamicsPressureFlow', 0)), size = clamp(num('maxSize', .2) * .55, .03, 1); out.push({ name: String(q('name') || ''), tip, set: { size, max: clamp(size * 3.5, .4, 3), spacing: clamp(s * .8, .01, 2), accum: 'over', raw: true, flow: clamp(num('maxOpacity', 1), .1, 1), hard: .9, pSize: clamp(Math.abs(ps)), minSize: clamp(1 - Math.abs(ps), .03, 1), pFlow: clamp(po || (ps ? 0 : .6)), scatter: clamp(num('plotJitter', 0), 0, 3), jAngle: clamp(num('shapeScatter', 0)), follow: Math.abs(num('shapeRotation', 0)) > .5, tooth: q('textureApplication') || q('bundledGrainPath') || z[dir + 'Grain.png'] ? clamp(num('grainDepth', num('textureDepth', .5)) * .8) : 0, stream: clamp(num('plotSmoothing', .3), .1, .85) } }); } catch (e) { console.warn(f, e); }
  } return out;
}

/* ---- into the brush case ---- */
function square({ w, h, a }) { // centred on a square of at most 512, rows from the bottom up, softly reduced
  const n = Math.max(w, h), S = [64, 128, 256, 512].find(s => s >= n) || 512, c = document.createElement('canvas'); c.width = w; c.height = h; const g = c.getContext('2d'), im = g.createImageData(w, h); for (let i = 0; i < a.length; i++) { im.data[i * 4] = im.data[i * 4 + 1] = im.data[i * 4 + 2] = 255; im.data[i * 4 + 3] = a[i]; } g.putImageData(im, 0, 0);
  let s = c, sw = w, sh = h; while (Math.max(sw, sh) > S * 2) { const t = document.createElement('canvas'); t.width = Math.max(1, sw >> 1); t.height = Math.max(1, sh >> 1); t.getContext('2d').drawImage(s, 0, 0, t.width, t.height); s = t; sw = t.width; sh = t.height; }
  const o = document.createElement('canvas'); o.width = o.height = S; const q = o.getContext('2d', { willReadFrequently: true }); q.imageSmoothingQuality = 'high'; const z = S / n * .985, W = w * z, H = h * z; q.drawImage(s, (S - W) / 2, (S - H) / 2, W, H); const d = q.getImageData(0, 0, S, S).data, r = new Uint8Array(S * S); for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) r[(S - 1 - y) * S + x] = d[(y * S + x) * 4 + 3]; return { size: S, data: r };
}
let count = 0; const newId = () => 'my' + Date.now().toString(36) + (count++).toString(36);
function add({ name, tip, set }) { const id = newId(), b = { ...BASE, ...set, id, group: 'mine', name: name || 'My brush', s: {}, o: {} }; if (tip) { const q = square(tip); if (!q.data.some(v => v > 8)) return null; b.tip = id; b.art = q; addTip(id, q.size, q.data); } kit.list.push(b); return b; }
export async function readBrush(bytes, name) {
  let list = []; if (/\.abr$/.test(name)) list = readABR(bytes).slice(0, 150).map(o => ({ name: o.name, tip: o.tip, set: fromPhotoshop(o) })); else if (/\.brush(set)?$/.test(name) || (bytes[0] == 80 && bytes[1] == 75)) list = await readProcreate(bytes); else list = [{ name: name.replace(/\.\w+$/, ''), tip: await picture(bytes), set: { size: .4, max: 2, spacing: .12, pSize: .7, minSize: .2, pFlow: .4, accum: 'over', raw: true, stream: .3 } }];
  const made = []; for (const x of list) { const b = add(x); if (b) made.push(b); if (made.length % 10 == 9) await new Promise(r => setTimeout(r)); } if (!made.length) return false;
  kit.cur[ctx()][A.tool == 'erase' ? 'erase' : 'brush'] = made[0].id; if (A.tool != 'erase') setTool('brush'); closePop(); if (['petal', 'card', 'paint'].includes(A.stage)) togglePop('brushes'); keepBrushes(); return true;
}

/* ---- remembering the case between visits ---- */
let timer = 0; const KEYS = Object.keys(BASE).concat('raw', 's', 'o', 'size', 'max', 'name', 'group', 'id');
export function keepBrushes() { clearTimeout(timer); timer = setTimeout(() => remember('brushes', { v: 1, curve: pen.curve, cur: JSON.parse(JSON.stringify(kit.cur)), smudge: { s: kit.smudge.s, o: kit.smudge.o }, list: kit.list.map(b => { const o = {}; for (const k of KEYS) if (b[k] !== undefined) o[k] = b[k]; if (b.art) o.art = b.art; return o; }) }), 600); }
export async function recallBrushes() {
  const m = await recall('brushes'); if (!m?.list) return; if (typeof m.curve == 'number') pen.curve = m.curve; for (const b of m.list) { const own = kit.list.find(x => x.id == b.id); if (own) { kit.first ||= {}; kit.first[own.id] ||= JSON.parse(JSON.stringify({ ...own, s: undefined, o: undefined })); Object.assign(own, b); } else if (b.group == 'mine') { if (b.art) addTip(b.tip, b.art.size, b.art.data); kit.list.push({ ...BASE, ...b }); } }
  for (const c in kit.cur) for (const t in kit.cur[c]) if (kit.list.some(b => b.id == m.cur?.[c]?.[t])) kit.cur[c][t] = m.cur[c][t]; if (m.smudge) Object.assign(kit.smudge, m.smudge);
}
export function startBrushes() { acts.readBrush = readBrush; acts.brushes = keepBrushes; }
