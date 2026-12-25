// The studio: one table, one card, five things to do with it. Everything here is about where the camera
// goes, what is on the table, and what a touch means at each moment.
import { initGL, gl, target } from './gl.js?v=62ac8db7';
import { M, V, Q, DEG, clamp, mix, seg, smooth, easeOut, damp, TAU } from './m.js?v=62ac8db7';
import { R, S, MAP, FL, NF, VN, VP, FA, FR, TIP_D, TIP_R, mesh, card, poseOpen, poseCard, spineAt } from './shape.js?v=62ac8db7';
import * as paint from './paint.js?v=62ac8db7';
import * as world from './world.js?v=62ac8db7';
import { cam, G } from './world.js?v=62ac8db7';
import { design, setDesign, blankDesign, colorsOf, KEY, isAuto, pushColors, history, record, beginChange, endChange, undoStep, redoStep, tween, stepTweens, stopTweens, moving as tweening, wait, calm } from './state.js?v=62ac8db7';
import { PRESETS, SMUDGE, ERASERS } from './brushes.js?v=62ac8db7';
import { listen, pen } from './input.js?v=62ac8db7';
import { hex, rgb, lum } from './color.js?v=62ac8db7';
import { $ } from './ui.js?v=62ac8db7';

export const cv = $('gl');
export const sc = { flowers: 0, card: 1, open: .5, turn: 0, bq: 0, sheet: 0, flip: 0, map: 1, art: 1, top: 1, dim: 0, sel: [0, 0, 0, 0, 0, 0, 0], tpl: 0, table: 1, shade: 1, ghost: 1 };
export const A = {
  stage: '', side: 0, focus: 'D', picked: ['D'], part: 'base', tool: 'brush', val: 0, col: '#6B4FA0', recent: [], mirror: false, ghost: true, guided: false, busy: false, vw: 1, vh: 1, k: 1,
  hooks: { stage() { }, tool() { }, color() { }, pick() { }, stroke() { }, side() { }, layout() { }, paint() { }, focus() { } },
};
let mode = null; export const setMode = m => { mode = m; A.hooks.hover?.(-1, -1); poke(); }; export const getMode = () => mode;
let dirty = 2; export const poke = (n = 2) => { dirty = Math.max(dirty, n); };

/* ---- brushes in hand ---- */
export const kit = { list: PRESETS.map(b => ({ ...b, s: {}, o: {} })), smudge: { ...SMUDGE, s: {}, o: {} }, cur: { petal: { brush: 'pencil', erase: 'liner' }, art: { brush: 'water', erase: 'felt' } } };
export const ctx = () => A.stage == 'petal' ? 'petal' : 'art';
export const brushById = id => kit.list.find(b => b.id == id) || kit.list[0];
export const brushNow = (tool = A.tool) => tool == 'smudge' ? kit.smudge : brushById(kit.cur[ctx()][tool == 'erase' ? 'erase' : 'brush']);
const slot = () => ctx() + (A.tool == 'erase' ? 'E' : '');
export const inches = (b, s) => .004 + (b.max - .004) * Math.pow(s, 2.3), sliderOf = (b, i) => Math.pow(clamp((i - .004) / (b.max - .004)), 1 / 2.3);
export const sizeS = (b = brushNow()) => b.s[slot()] ??= sliderOf(b, b.size * (A.tool == 'erase' ? 1.8 : ctx() == 'petal' ? .85 : 1.15));
export const opac = (b = brushNow()) => b.o[slot()] ??= A.tool == 'smudge' ? .8 : 1;
export const sizeIn = () => inches(brushNow(), sizeS());

/* ---- where things sit on the screen ---- */
export function fitCam({ w, h, t = [0, 0, 0], pitch = 0, yaw = 0, roll = 0, fov = 26 * DEG, pad }) {
  const { vw, vh } = A, aw = Math.max(80, vw - pad.l - pad.r), ah = Math.max(80, vh - pad.t - pad.b), ppi = Math.min(aw / w, ah / h);
  return { t: [...t], h: vh / ppi, fov, yaw, pitch, roll, ox: (pad.l + aw / 2 - vw / 2) / (vw / 2), oy: -(pad.t + ah / 2 - vh / 2) / (vh / 2) };
}
export const wide = () => A.vw >= 760 && A.vw > A.vh * .82, tall = () => !wide();
export const sheetNav = { z: 1, x: 0, y: 0, r: 0 };
function sheetBox() { const { vw, vh } = A; return wide() ? { l: 86, r: vw * .47, t: 62, b: vh - 86 } : { l: vw > 560 ? 86 : 52, r: vw - (vw > 560 ? 96 : 106), t: vh * .40, b: vh - 84 }; }
export function rampX() { const b = sheetBox(), s = Math.min((b.b - b.t) / 1.72, (b.r - b.l) / 1.04); return (b.l + b.r) / 2 + TIP_R * R * s + 26; } // just right of the petal
poseOpen(180, .035); poseCard();
const FRAME = Object.fromEntries(FL.map((n, f) => { // centre and facing of each flower in the open card
  const i = f * VN, c = [0, 0, 0], d = [0, 0, 0]; for (let v = 0; v < 6 * VP; v++) for (let q = 0; q < 3; q++) { c[q] += mesh.pos[(i + v) * 3 + q]; d[q] += mesh.nor[(i + v) * 3 + q]; } return [n, { c: V.mul(c, 1 / (6 * VP)), d: V.norm(d) }];
}));
export const cams = {
  color: () => fitCam({ w: A.side ? 6.3 : 7.1, h: 5.1, t: [0, 0, .5], pitch: A.side ? .3 : .5, pad: wide() ? { l: 20, r: 322, t: 58, b: 98 } : { l: 6, r: 6, t: 58, b: Math.min(330, A.vh * .43) } }),
  petal: () => {
    const f = FRAME[A.focus], up = V.norm(V.add(V.mul(f.d, .55), [0, -.16, .6])), q = Q.y(A.side ? 180 : 0), c = V.add(Q.rot(q, f.c), [0, 0, A.side ? 1.7 : 0]), b = A.side ? V.norm([up[0] * -.5, -.2, 1]) : up, { vw, vh } = A;
    return fitCam({ w: wide() ? 4.7 : 5.2, h: 4.4, t: V.lerp(c, [0, 0, .8], .22), pitch: Math.acos(clamp(b[2], -1, 1)), yaw: Math.atan2(b[0], -b[1]) * .55, pad: wide() ? { l: rampX() + 104, r: 14, t: 60, b: 92 } : { l: 10, r: 10, t: 52, b: vh * .60 } });
  },
  card: () => fitCam({ w: 7.25, h: 3.7, t: [0, 0, 0], pitch: 0, fov: 3 * DEG, pad: { l: A.vw > 560 ? 84 : 54, r: A.vw > 560 ? 26 : 10, t: 72, b: A.vh > 620 ? 168 : 96 } }),
  paint: () => fitCam({ w: 7.05, h: 5, t: [0, 0, .45], pitch: .56, pad: { l: A.vw > 560 ? 74 : 48, r: 14, t: 60, b: 140 } }),
  done: (o = 1) => { const pad = A.gift ? { l: 16, r: 16, t: 24, b: 24 } : { l: 24, r: 24, t: 60, b: Math.min(300, A.vh * .34) }, k = smooth(o / 180), a = fitCam({ w: 5, h: 4.6, t: [S / 2, 0, .1], pitch: .55, yaw: -.22, pad }), b = fitCam({ w: 7.5, h: 5.2, t: [0, 0, .45], pitch: .55, pad }), c = {}; for (const q in a) c[q] = q == 't' ? V.add(V.lerp(a.t, b.t, k), [0, 0, .75 * Math.sin(Math.PI * k)]) : q == 'h' ? a.h * Math.pow(b.h / a.h, k) * (1 + .3 * Math.sin(Math.PI * k)) : mix(a[q], b[q], k); return c; },
};
const goCam = (to, ms = 900) => tween(cam, to, ms);

/* ---- stages ---- */
export const STAGES = ['color', 'petal', 'card', 'paint', 'done'];
const SIDES = { color: 1, petal: 1, card: 1 };
function aim(stage, side) { // what the table looks like in each stage
  return {
    color: { flowers: 1, card: side ? 0 : A.noCard ? 0 : 1, open: 180, turn: 0, bq: side ? 180 : 0, sheet: 0 },
    petal: { flowers: 1, card: 0, open: 180, turn: 0, bq: side ? 180 : 0, sheet: 1 },
    card: { flowers: side || !A.ghost ? 0 : .34, card: 1, open: 180, turn: side ? 180 : 0, bq: 0, sheet: 0 },
    paint: { flowers: 1, card: 1, open: A.fold ?? 180, turn: 0, bq: 0, sheet: 0 },
    done: { flowers: 1, card: 1, open: 1, turn: 0, bq: 0, sheet: 0 },
  }[stage];
}
export async function goStage(name, { side = null, ms = 950, fresh = false } = {}) {
  finishStroke(true); const prev = A.stage, same = prev == name && !fresh; A.stage = name; A.side = side ?? (same ? A.side : 0); if (name != 'petal' && A.tool == 'smudge' && name == 'paint') A.tool = 'brush';
  if (!same) { leaf = null; Object.assign(sheetNav, { z: 1, x: 0, y: 0, r: 0 }); Object.assign(peek, { yaw: 0, pitch: 0, zoom: 1 }); if (name == 'paint') A.fold = 180; }
  A.hooks.stage(name, prev); const to = aim(name, A.side), T = calm ? 1 : ms; hold(T);
  if (name != 'color') tween(sc, { dim: 0, sel: [0, 0, 0, 0, 0, 0, 0] }, 300);
  if (prev == 'done' && name != 'done' || sc.open < 170) goCam(cams[name](), T * 1.1); else goCam(cams[name](), T);
  const { sheet, ...rest } = to; tween(sc, rest, T); return tween(sc, { sheet }, sheet ? T * 1.15 : T * .6, smooth, sheet ? T * .25 : 0);
}
export async function setSide(s, ms = 760) { // turn the paper over
  if (A.side == s) return; finishStroke(true); A.side = s; A.hooks.side(s); const T = calm ? 1 : ms, to = aim(A.stage, s); hold(T); if (A.stage == 'petal') { sc.flip = 0; tween(sc, { flip: 1 }, T); } goCam(cams[A.stage](), T); await tween(sc, to, T);
}
export const layerId = (stage = A.stage, side = A.side) => stage == 'petal' ? (side ? 'petalB' : 'petalF') : stage == 'card' ? (side ? 'cardOut' : 'cardIn') : null;
/* the finished card: pull a page to open it, pull anywhere else to look around */
export const peek = { yaw: 0, pitch: 0, zoom: 1 }; let leaf = null;
const ground = (x, y, z = .1) => { const r = world.ray(world.view, x * A.k, (A.vh - y) * A.k), t = (z - r.o[2]) / r.d[2]; return r.o[0] + r.d[0] * t; };
function grabLeaf(x, y) { const h = world.pick(world.view, x * A.k, (A.vh - y) * A.k); if (!h || (sc.open > 170 && !(h.kind == 'card' && h.half == 0))) return false; stopTweens(sc); const g = ground(x, y), c = Math.cos(sc.open * DEG); leaf = { r: Math.max(1.3, Math.abs(c) > .3 ? g / c : S * .8), from: sc.open }; return true; }
function pullLeaf(x, y) { const a = Math.acos(clamp(ground(x, y) / leaf.r, -1, 1)) / DEG; leaf.to = clamp(a, 1, 180); }
export function turnLeaf(to, ms) { leaf = null; const d = Math.abs(to - sc.open); A.hooks.leaf?.(to); return tween(sc, { open: to }, ms ?? 420 + d * 7, d > 120 ? smooth : easeOut); }
function dropLeaf() { const l = leaf; leaf = null; if (!l || l.to == null) return; turnLeaf(l.from < 90 ? (l.to > 38 ? 180 : 1) : (l.to < 142 ? 1 : 180)); }
export function reframe(ms = 500) { Object.assign(peek, { yaw: 0, pitch: 0, zoom: 1 }); if (A.stage == 'done') return poke(); Object.assign(sheetNav, { z: 1, x: 0, y: 0, r: 0 }); goCam(cams[A.stage](), ms); poke(); }
export function setFocus(n) { A.focus = n; A.hooks.focus(n); if (A.stage == 'petal') goCam(cams.petal(), 600); poke(); }
export function select(names, quiet) { A.picked = names; if (names.length == 1) A.focus = names[0]; const on = FL.map(n => names.includes(n) && names.length < 7 ? 1 : 0); tween(sc, { sel: on, dim: 0 }, 220); if (!quiet) A.hooks.pick(names); poke(); }

/* ---- the loose petal ---- */
export function petalFrameOn3D() { // where a petal of the focused flower is on screen right now
  const v = world.view, i = FL.indexOf(A.focus) * VN, g = world.groupM(), at = q => { const j = q * 3, p = world.project(v, M.pt(g, [mesh.pos[j], mesh.pos[j + 1], mesh.pos[j + 2]])); return [p[0] / A.k, A.vh - p[1] / A.k]; }; let best = null;
  for (let k = 0; k < 6; k++) { const b = i + k * VP, a = at(b), t = at(b + 1 + (FA / 2) * FR + FR - 1), up = a[1] - t[1]; if (!best || up > best.up) best = { up, a, t, l: at(b + 1 + FR - 1), r: at(b + 1 + FA * FR + FR - 1) }; }
  const w = 2 * .2556 * R, s = A.side ? -1 : 1; return { x: best.a[0], y: best.a[1], ax: [s * (best.r[0] - best.l[0]) / w, s * (best.r[1] - best.l[1]) / w], ay: [(best.t[0] - best.a[0]) / R, (best.t[1] - best.a[1]) / R] };
}
export function sheetRest() { const b = sheetBox(), s = Math.min((b.b - b.t) / 1.72, (b.r - b.l) / 1.04) * sheetNav.z, c = Math.cos(sheetNav.r), n = Math.sin(sheetNav.r), ay = [n * s, -c * s], cx = (b.l + b.r) / 2 + sheetNav.x, cy = (b.t + b.b) / 2 + sheetNav.y; return { x: cx - ay[0] * .825, y: cy - ay[1] * .825, ax: [c * s, n * s], ay, s }; }
function sheetNow() { const r = sheetRest(); if (sc.sheet >= .999) return r; const f = petalFrameOn3D(), t = sc.sheet, m = (a, b) => [mix(a[0], b[0], t), mix(a[1], b[1], t)], lift = Math.sin(Math.PI * t) * -36; return { x: mix(f.x, r.x, t), y: mix(f.y, r.y, t) + lift, ax: m(f.ax, r.ax), ay: m(f.ay, r.ay), s: r.s }; }
export function toPetal(x, y) { const f = sheetRest(), dx = x - f.x, dy = y - f.y, d = f.ax[0] * f.ay[1] - f.ax[1] * f.ay[0]; return [(dx * f.ay[1] - dy * f.ay[0]) / d, (f.ax[0] * dy - f.ax[1] * dx) / d]; }
export function fromPetal(px, py) { const f = sheetRest(); return [f.x + f.ax[0] * px + f.ay[0] * py, f.y + f.ax[1] * px + f.ay[1] * py]; }
export function petalDist(px, py) { const x = Math.abs(px) / R, y = py / R, cy = y - TIP_D, r = Math.hypot(x, cy); return (cy > -.3827 * r ? r - TIP_R : y < 0 ? Math.hypot(x, y) : x * .92388 - y * .38268) * R; }
/* flat card: screen point to paper inches (x across the spread, y up), as seen from the side being painted */
export function toCard(x, y) { const r = world.ray(world.view, x * A.k, (A.vh - y) * A.k), t = (.04 - r.o[2]) / r.d[2]; return [r.o[0] + r.d[0] * t + S, r.o[1] + r.d[1] * t + S / 2]; }
export function fromCard(u, v) { const p = world.project(world.view, [u - S, v - S / 2, .04]); return [p[0] / A.k, A.vh - p[1] / A.k]; }

/* ---- painting ---- */
let cur = null, settle = null;
export const drawing = () => !!cur;
const inkFor = () => A.stage == 'petal' ? [A.val, A.val, A.val] : rgb(A.col);
let calmAt = 0; const hold = ms => { calmAt = performance.now() + ms * .7; }; // while the table is being rearranged, a touch waits
function arrive() { if (tweening(cam) || tweening(sc)) { for (let i = 0; i < 4; i++) stepTweens(9); pose(); world.setMain(world.makeView(cam, cv.width, cv.height)); } }
export function startStroke(s, { erase = false, simulated = false, force = null } = {}) {
  finishStroke(true); arrive(); const tool = force?.tool || (erase ? 'erase' : A.tool), b = force?.brush || brushNow(tool), size = force?.size ?? inches(b, sizeS(b)), opacity = force?.opacity ?? opac(b), id = layerId(), stage = A.stage; let map, stroke, surf;
  if (stage == 'petal') { const sp = paint.SPEC[id]; surf = sp; map = q => { const [px, py] = toPetal(q.x, q.y); return { ...q, x: (px - MAP.x0) * sp.ppi, y: (py - MAP.y0) * sp.ppi }; }; }
  else if (stage == 'card') { const sp = paint.SPEC[id]; surf = sp; map = q => { const [u, v] = toCard(q.x, q.y); return { ...q, x: u * sp.ppi, y: v * sp.ppi }; }; }
  else { const v = world.view, h = world.pick(v, s.x * A.k, (A.vh - s.y) * A.k), depth = h ? h.t : v.dist, ppi = v.h / 2 / Math.tan(v.cam.fov / 2) / depth; surf = { w: v.w, h: v.h, ppi }; map = q => ({ ...q, x: q.x * A.k, y: (A.vh - q.y) * A.k }); world.sceneDepth(v, { flowers: sc.flowers > .5, card: sc.card > .5 }); }
  if (tool == 'smudge') { if (!id) return false; stroke = new paint.Smudge({ id, brush: b, size, opacity }); }
  else stroke = new paint.Stroke({ ...surf, brush: stage == 'petal' && b.blend == 'multiply' && A.val > .5 && !force ? { ...b, blend: 'normal' } : b, color: force?.color || inkFor(), size, opacity, erase: tool == 'erase', mirror: stage == 'petal' && A.mirror && !force?.noMirror, seed: Math.random() * 1e9, simulated });
  cur = { stroke, map, id, stage, side: A.side, smudge: tool == 'smudge', erase: tool == 'erase', view: world.view }; stroke.add(map(s)); poke(); return true;
}
export function moveStroke(list) { if (!cur) return; for (const s of list) cur.stroke.add(cur.map(s)); poke(); }
export function endStroke(s) { if (!cur) return; if (s) cur.stroke.add(cur.map(s)); const c = cur; cur = null; const e = c.stroke.finish(); if (c.smudge) { if (e) record({ kind: 'px', list: [e], where: { stage: c.stage, side: c.side } }); A.hooks.paint(c); poke(); return; } settle = c; c.t = 0; if (!(c.stroke.b.wet > 0) || calm) press(); poke(); }
function press() { // the stroke dries into the paper
  const c = settle; if (!c) return; settle = null; c.stroke.bloom = c.stroke.b.wet > 0 ? 1 : 0; let list;
  if (c.id) { const e = paint.keep(c.stroke, c.id); list = e ? [e] : []; } else list = world.bakeTop(c.view, c.stroke, { flowers: sc.flowers > .5, card: sc.card > .5 });
  if (!c.silent) record({ kind: 'px', list, where: { stage: c.stage, side: c.side } }); else c.silent(list); if (!c.erase && c.stage != 'petal' && !c.demo) useColor(A.col); A.hooks.paint(c); poke();
}
export function finishStroke(now) { if (cur) endStroke(); if (settle && now) press(); }
export function cancelStroke() { if (!cur) return; if (cur.smudge && cur.stroke.saved) paint.undo.cancel(cur.stroke.saved); cur = null; poke(); }
export function markDemo(fn) { if (cur) { cur.demo = true; cur.silent = fn; } }
function useColor(c) { const i = A.recent.indexOf(c); if (i == 0) return; if (i > 0) A.recent.splice(i, 1); A.recent.unshift(c); A.recent.length = Math.min(A.recent.length, 14); A.hooks.color(); }
export function setColor(c) { A.col = c; if (A.tool == 'erase' || A.tool == 'smudge') setTool('brush'); A.hooks.color(); }
export function setVal(v) { A.val = clamp(v); if (A.tool != 'brush') setTool('brush'); A.hooks.color(); }
export function setTool(t) { A.tool = t; A.hooks.tool(t); poke(); }

/* ---- colour under a point ---- */
let probeT = null;
export function sample(x, y) {
  if (A.stage == 'petal') { const [px, py] = toPetal(x, y); if (petalDist(px, py) < .05) { const id = layerId(), sp = paint.SPEC[id], d = paint.readLayer(id, clamp(Math.round((px - MAP.x0) * sp.ppi), 0, sp.w - 1), clamp(Math.round((py - MAP.y0) * sp.ppi), 0, sp.h - 1), 1, 1); return { val: d ? d[0] / 255 + .5 * (1 - d[3] / 255) : .5 }; } return null; }
  const v = world.view, X = x * A.k, Y = (A.vh - y) * A.k, h = world.pick(v, X, Y, { flowers: sc.flowers > .5 }); if (!h) return null; probeT ||= target(1, 1, 'rgba8', { depth: true });
  const cx = X / v.w * 2 - 1, cy = Y / v.h * 2 - 1, Z = new Float32Array([v.w, 0, 0, 0, 0, v.h, 0, 0, 0, 0, 1, 0, -cx * v.w, -cy * v.h, 0, 1]); world.drawScene({ ...v, VP: M.mul(Z, v.VP), w: 1, h: 1 }, { ...sceneOpts(), flat: 1, table: 0, live: null, flowers: sc.flowers > .5 ? 1 : 0 }, 0, 0, probeT.fbo);
  const d = new Uint8Array(4); gl.bindFramebuffer(gl.FRAMEBUFFER, probeT.fbo); gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, d); gl.bindFramebuffer(gl.FRAMEBUFFER, null); poke(); return { col: hex([d[0] / 255, d[1] / 255, d[2] / 255]) };
}
export function dropColor(x, y) { // a colour let go over the picture fills what it lands on
  if (A.stage == 'petal') { const [px, py] = toPetal(x, y); if (petalDist(px, py) > 0) return false; const id = layerId(), sp = paint.SPEC[id]; finishStroke(true); const e = paint.flood(id, (px - MAP.x0) * sp.ppi, (py - MAP.y0) * sp.ppi, [A.val, A.val, A.val]); record({ kind: 'px', list: [e], where: { stage: 'petal', side: A.side } }); A.hooks.paint({ stage: 'petal' }); poke(); return true; }
  if (A.stage == 'card') { const [u, v] = toCard(x, y); if (u < 0 || v < 0 || u > 7 || v > 3.5) return false; const id = layerId(), sp = paint.SPEC[id]; finishStroke(true); const e = paint.flood(id, u * sp.ppi, v * sp.ppi, rgb(A.col)); record({ kind: 'px', list: [e], where: { stage: 'card', side: A.side } }); useColor(A.col); A.hooks.paint({ stage: 'card' }); poke(); return true; }
  const h = world.pick(world.view, x * A.k, (A.vh - y) * A.k); if (!h) return false; beginChange(); if (h.kind == 'flower') { design.f[h.name][KEY[h.side].base] = A.col; pushColors([h.name]); } else if (h.printed) design[h.side ? 'paperOut' : 'paperIn'] = A.col; endChange({ stage: A.stage }); useColor(A.col); A.hooks.paint({ stage: A.stage }); poke(); return true;
}

/* ---- the picture ---- */
export const sceneOpts = (x = {}) => ({ flowers: sc.flowers, card: sc.card, paperIn: rgb(design.paperIn), paperOut: rgb(design.paperOut), line: [...rgb(design.line.color), design.line.on ? .026 : 0], sel: sc.sel, dim: sc.dim, top: sc.top, map: sc.map, art: sc.art, tpl: sc.tpl, table: sc.table, shade: sc.shade, live: null, ...x });
let posed = null; export const unpose = () => { posed = null; };
function pose() { // paper follows the numbers in sc
  if (posed !== sc.open) { poseOpen(sc.open, .035); poseCard({ open: sc.open, spine: spineAt(sc.open) }); posed = sc.open; }
  if (sc.bq) { const s = Math.sin(sc.bq * DEG / 2); G.q = Q.y(sc.bq); G.p = [0, 0, 1.72 * s * s + .7 * Math.sin(sc.bq * DEG)]; } else if (sc.turn) { G.q = Q.y(sc.turn); G.p = [0, 0, .08 * Math.sin(sc.turn * DEG / 2) + 3.4 * Math.sin(sc.turn * DEG)]; } else { G.q = Q.id(); G.p = [0, 0, 0]; }
}
export function withPose(open, f) { const o = posed; if (o !== open) { poseOpen(open, .035); poseCard({ open, spine: spineAt(open) }); } f(); if (o !== open) posed = null; }
export const liveNow = () => { const c = cur && !cur.smudge ? cur : settle; return c ? { mode: c.stage == 'petal' ? (c.side ? 2 : 1) : c.stage == 'card' ? (c.side ? 5 : 4) : 3, stroke: c.stroke } : null; };
export const zoomView = f => { const x = A.stage == 'petal' ? (A.vw > 0 ? sheetRest().x : 0) : A.vw / 2, y = A.vh / 2; if (A.stage == 'petal') sheetZoom(f, x, y); else zoomAt(f, x, y); };
export const extras = [];                                          // small views (lens) drawn first, then copied out
function render() {
  world.look.ext = mode?.ext || 5.4; for (const f of extras) f(); if (!mode?.posed) pose(); const v = world.makeView(cam, cv.width, cv.height); world.setMain(v);
  if (mode?.draw) { mode.draw(v); return; }
  const c = cur && !cur.smudge ? cur : settle, live = liveNow();
  world.drawScene(v, sceneOpts({ live, bg0: A.bg?.[0], bg1: A.bg?.[1] }));
  if (sc.sheet > .004) { const f = sheetNow(), fl = A.stage == 'petal' && sc.flip > 0 && sc.flip < 1 ? sc.flip : 1, show = fl < .5 ? 1 - A.side : A.side, w = Math.abs(Math.cos(Math.PI * fl)), k = A.k, pet = live && c.stage == 'petal' ? live : null; world.drawSheet({ x: f.x * k, y: f.y * k, ax: [f.ax[0] * k * w, f.ax[1] * k * w], ay: [f.ay[0] * k, f.ay[1] * k] }, { id: show ? 'petalB' : 'petalF', live: pet, fade: clamp(sc.sheet * 5), mirror: A.mirror && sc.sheet > .99, edge: design.line.on ? [...rgb(design.line.color), .0] : [0, 0, 0, 0] }); }
}
export function size() {
  const w = Math.max(1, innerWidth), h = Math.max(1, innerHeight), k = Math.min(devicePixelRatio || 1, 2, Math.sqrt(5.6e6 / (w * h))); A.vw = w; A.vh = h; A.k = k; cv.width = Math.round(w * k); cv.height = Math.round(h * k); A.k = cv.width / w; world.resize(cv.width, cv.height); paint.freeBuffers(cur || settle ? [(cur || settle).stroke.buf.key] : []); world.setMain(world.makeView(cam, cv.width, cv.height));
  if (A.stage && !mode) { stopTweens(cam); Object.assign(cam, A.stage == 'done' ? cams.done(sc.open) : cams[A.stage]()); } mode?.layout?.(); A.hooks.layout(); poke(3);
}
let last = 0; export const ticks = new Set();
function frame(t) {
  const dt = Math.min(.05, (t - last) / 1000 || .016); last = t; const moving = stepTweens(dt); if (moving) poke(1); for (const f of ticks) f(dt); if (mode?.tick?.(dt)) poke(1);
  if (A.stage == 'done' && !mode) { // the camera steps back as the card opens
    if (leaf?.to != null && Math.abs(leaf.to - sc.open) > .05) { sc.open += (leaf.to - sc.open) * damp(dt, 16); poke(1); }
    if (!tweening(cam)) { const w = cams.done(sc.open), k = damp(dt, 7); w.yaw += peek.yaw; w.pitch = clamp(w.pitch + peek.pitch, .015, 1.45); w.h /= peek.zoom; let e = 0; for (const q of ['h', 'yaw', 'pitch', 'roll', 'ox', 'oy', 'fov']) { const d = w[q] - cam[q]; e += Math.abs(d); cam[q] += d * k; } e += V.dist(w.t, cam.t); cam.t = V.lerp(cam.t, w.t, k); if (e > .0015) poke(1); }
  }
  if (cur && cur.stroke.flush(cur.stage == 'petal')) poke(1); if (settle) { settle.t += dt; settle.stroke.bloom = easeOut(settle.t / .42); poke(1); if (settle.t > .42) press(); }
  if (dirty > 0) { dirty--; render(); } requestAnimationFrame(frame);
}

/* ---- touch, pen, mouse ---- */
export let space = false; export const setSpace = v => { space = v; cv.classList.toggle('grab', v); };
const orbit = (dx, dy) => { if (A.stage == 'done') { peek.yaw -= dx * .0075; peek.pitch = clamp(peek.pitch - dy * .006, -.53, .9); return poke(); } stopTweens(cam); cam.yaw -= dx * .0075; cam.pitch = clamp(cam.pitch - dy * .006, .015, 1.48); poke(); };
const pan = (dx, dy) => { if (A.stage == 'done') return; stopTweens(cam); const v = world.view, u = A.k / v.ppi; cam.t = V.add(cam.t, V.add(V.mul(v.right, -dx * u), V.mul(v.up, dy * u))); poke(); };
function zoomAt(f, x, y) { if (A.stage == 'done') { peek.zoom = clamp(peek.zoom * f, .6, 4); return poke(); } stopTweens(cam); const lim = A.stage == 'card' ? [.5, 14] : [1.6, 22]; if (A.stage == 'card') { const a = toCard(x, y); cam.h = clamp(cam.h / f, ...lim); world.setMain(world.makeView(cam, cv.width, cv.height)); const b = toCard(x, y); cam.t = V.add(cam.t, [a[0] - b[0], a[1] - b[1], 0]); } else cam.h = clamp(cam.h / f, ...lim); poke(); }
function sheetZoom(f, x, y, a = 0) { const p = toPetal(x, y); sheetNav.z = clamp(sheetNav.z * f, .5, 9); sheetNav.r += a; const q = fromPetal(...p); sheetNav.x += x - q[0]; sheetNav.y += y - q[1]; poke(); }
let onSheet = false, swallow = false; const overSheet = (x, y) => A.stage == 'petal' && petalDist(...toPetal(x, y)) < .3;
export const ring = { x: -1, y: -1, on: false };
listen(cv, {
  space: () => space, any: e => { swallow = A.hooks.any?.(e); },
  down(s, i) {
    if (swallow) { swallow = false; return null; }
    if (mode?.down) return mode.down(s, i); if (A.busy) return null; onSheet = overSheet(s.x, s.y); const st = A.stage;
    if (i.alt && st != 'color' && st != 'done' || A.tool == 'pick') { this.hold(s.x, s.y); return 'pick'; }
    if (st == 'done') return !i.nav && grabLeaf(s.x, s.y) ? 'leaf' : 'orbit';
    if (st == 'petal') { if (!onSheet) return 'orbit'; if (i.nav) return 'sheet'; } else if (st == 'card') { if (i.nav) return 'pan'; } else if (st == 'paint') { if (i.nav || !world.pick(world.view, s.x * A.k, (A.vh - s.y) * A.k)) return i.button == 1 ? 'pan' : 'orbit'; } else return i.button == 1 ? 'pan' : 'orbit';
    return performance.now() > calmAt && startStroke(s, { erase: i.erase, simulated: i.type != 'pen' }) ? 'paint' : null;
  },
  move(l) { moveStroke(l); }, up(s) { endStroke(s); A.hooks.stroke(); }, cancel: cancelStroke,
  drag(m, dx, dy, x, y) { if (mode?.drag) return mode.drag(m, dx, dy, x, y); if (m == 'leaf') pullLeaf(x, y); else if (m == 'orbit') orbit(dx, dy); else if (m == 'pan') pan(dx, dy); else if (m == 'sheet') { sheetNav.x += dx; sheetNav.y += dy; poke(); } else if (m == 'pick') this.hold(x, y); },
  end(m) { mode?.end?.(m); if (leaf) dropLeaf(); if (m == 'pick') A.hooks.loupe?.(null); },
  hold(x, y) { if (mode || A.stage == 'color' || A.stage == 'done') return null; const c = sample(x, y); if (c?.col) { A.col = c.col; } else if (c?.val != null) A.val = c.val; A.hooks.loupe?.(c ? { x, y, ...c } : null); A.hooks.color(); return 'pick'; },
  pinchStart(x, y) { onSheet = overSheet(x, y); }, pinchEnd() { },
  pinch({ x, y, dx, dy, k, a }) { if (mode?.pinch) return mode.pinch(dx, dy, k, a, x, y); if (onSheet) { sheetNav.x += dx; sheetNav.y += dy; sheetZoom(k, x, y, a); } else if (A.stage == 'card') { pan(dx, dy); world.setMain(world.makeView(cam, cv.width, cv.height)); zoomAt(k, x, y); cam.roll += a; } else { zoomAt(k, x, y); pan(dx, dy); if (A.stage == 'done') peek.yaw += a; else cam.yaw += a; } },
  zoom(f, x, y) { if (mode?.pinch) return mode.pinch(0, 0, f, 0, x, y); overSheet(x, y) ? sheetZoom(f, x, y) : zoomAt(f, x, y); },
  scroll(dx, dy, x, y) { if (mode?.drag) return mode.drag('orbit', dx, dy, x, y); if (overSheet(x, y)) { sheetNav.x += dx; sheetNav.y += dy; poke(); } else if (A.stage == 'card') pan(dx, dy); else orbit(dx * .7, dy * .7); },
  tap(n, x, y) { if (mode?.tap) return mode.tap(n, x, y); if (n == 2) return A.hooks.undo?.(); if (n == 3) return A.hooks.redo?.(); if (n >= 4) return A.hooks.hide?.(); const h = world.pick(world.view, x * A.k, (A.vh - y) * A.k, { cards: A.stage != 'petal' }); if (A.stage == 'color') { if (h?.kind == 'flower') select([h.name]); } else if (A.stage == 'petal') { if (h?.kind == 'flower' && !overSheet(x, y)) setFocus(h.name); } else if (A.stage == 'done') { leaf = null; if (h) turnLeaf(sc.open > 90 ? 1 : 180, 1700); } },
  hover(x, y, type) { ring.x = x; ring.y = y; ring.type = type; A.hooks.hover?.(x, y, type); },
});

export function start() { size(); addEventListener('resize', size); pushColors(); requestAnimationFrame(frame); }
export const hurry = async () => { calmAt = 0; for (let i = 0; i < 12; i++) { stepTweens(4); await null; } pose(); world.setMain(world.makeView(cam, cv.width, cv.height)); poke(3); }; // finish every movement now (used by tests)
export const spotOf = n => { const p = world.project(world.view, M.pt(world.groupM(), FRAME[n].c)); return [p[0] / A.k, A.vh - p[1] / A.k]; }; // a flower's middle on screen
export function spotOnCover() { // [x, y, page width] of a good place to grab the closed card, on screen
  const v = world.makeView({ ...cam, ...cams.done(1) }, cv.width, cv.height), f = p => { const q = world.project(v, p); return [q[0] / A.k, A.vh - q[1] / A.k]; }, a = f([S * .8, -.35, .3]), b = f([0, -.35, .3]); return [a[0], a[1], (a[0] - b[0]) / .8]; }
export { cam, G, paint, world, design, goCam, tween, calm };
