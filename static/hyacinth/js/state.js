// The design itself (colours and switches), undo history, and small animation helpers.
import { FL } from './shape.js?v=9fc56524';
import { rgb, hex, shadeOf, lightOf, backOf, ramp } from './color.js?v=9fc56524';
import { setLut } from './world.js?v=9fc56524';
import { undo as tiles } from './paint.js?v=9fc56524';
import { smooth, mix } from './m.js?v=9fc56524';

export const HYACINTH = ['#6A74C8', '#F6AE8B', '#E2568E', '#9DB1E8', '#A05A92', '#F5A3C3', '#F8ECA8'];
export const PALETTES = [
  HYACINTH,
  ['#3F4FA3', '#8FB1EE', '#5D78D1', '#B9D0F7', '#6F63C9', '#A6B5F0', '#DCE7FB'],
  ['#C93A74', '#F9B7CF', '#E2568E', '#F7D0DC', '#EE7BA3', '#F58FB4', '#FBE3EA'],
  ['#F2784B', '#F9A65A', '#E2507A', '#FBE08A', '#C8479B', '#F48C7F', '#F6C667'],
  ['#5B3F94', '#A47CD6', '#8E4B8C', '#C9AEEA', '#7E57B8', '#B98AC9', '#E3D3F5'],
  ['#FBF7EC', '#F5E3C8', '#F3DDE2', '#FFFDF7', '#E6E3F3', '#F9F1E2', '#F6ECCF'],
  ['#8E2B4E', '#E8C9A0', '#C75B6B', '#F4E3D3', '#5E3A6B', '#E79A8B', '#D9B25F'],
];
export const blankDesign = () => ({ f: Object.fromEntries(FL.map((n, i) => [n, { base: HYACINTH[i] }])), paperIn: '#F7F3EA', paperOut: '#F7F3EA', line: { on: true, color: '#574068' } });
/* a card can come from anyone, as a file or a link: only plain colours and the outline switch get in */
const colour = v => typeof v == 'string' && /^#[0-9a-f]{6}$/i.test(v) ? v : null, colours = (o, keys) => Object.fromEntries(keys.map(k => [k, colour(o?.[k])]).filter(x => x[1]));
export function tidyDesign(d) { const b = blankDesign(); return { f: Object.fromEntries(FL.map(n => [n, { ...b.f[n], ...colours(d?.f?.[n], ['base', 'shade', 'light', 'back', 'bshade', 'blight']) }])), paperIn: b.paperIn, paperOut: b.paperOut, ...colours(d, ['paperIn', 'paperOut']), line: { on: d?.line?.on !== false, color: colour(d?.line?.color) || b.line.color } }; }
export let design = blankDesign();
export const setDesign = d => { design = d; };
/* any colour left out is picked automatically from the one it belongs to */
export function colorsOf(n, side = 0) {
  const f = design.f[n]; if (!side) return { base: f.base, shade: f.shade || shadeOf(rgb(f.base)), light: f.light || lightOf(rgb(f.base)) };
  const b = f.back || backOf(rgb(f.base)); return { base: b, shade: f.bshade || shadeOf(rgb(b)), light: f.blight || lightOf(rgb(b)) };
}
export const KEY = [{ base: 'base', shade: 'shade', light: 'light' }, { base: 'back', shade: 'bshade', light: 'blight' }];
export const isAuto = (n, side, part) => !(side == 0 && part == 'base') && !design.f[n][KEY[side][part]];
export function pushColors(names = FL) { for (const n of names) for (const s of [0, 1]) { const c = colorsOf(n, s); setLut(FL.indexOf(n) * 2 + s, ramp(c.shade, c.base, c.light)); } }

/* ---- history ---- */
export const history = { past: [], next: [], on: () => { }, reveal: () => { }, redraw: () => { } };
const freeze = () => JSON.stringify(design);
let held = null;
export const beginChange = () => { held ??= freeze(); };
export function endChange(where) { if (held == null) return; const a = held, b = freeze(); held = null; if (a != b) record({ kind: 'colors', a, b, where }); }
export function record(e) { if (!e || (e.kind == 'px' && !e.list.length)) return; history.past.push(e); for (const n of history.next) if (n.kind == 'px') n.list.forEach(t => tiles.drop(t)); history.next = []; while (history.past.length > 250) drop(history.past.shift()); if (e.kind == 'px') tidySoon(); history.on(); }
const squares = () => [...history.past, ...history.next].flatMap(x => x.kind == 'px' ? x.list : []); let tidyT = 0;
const tidySoon = () => { clearTimeout(tidyT); tidyT = setTimeout(() => { while (tiles.tidy(squares()) && history.past.length > 1) drop(history.past.shift()); }, 90); };
tiles.far = () => squares().find(t => [...t.tiles.values()].some(Array.isArray));
const drop = e => { if (e?.kind == 'px') e.list.forEach(t => tiles.drop(t)); };
tiles.starve = () => { const i = history.past.findIndex(e => e.kind == 'px'); if (i < 0 || history.past.length < 2) return false; drop(history.past.splice(i, 1)[0]); history.on(); return true; };
function apply(e, back) { if (e.kind == 'colors') { setDesign(JSON.parse(back ? e.a : e.b)); pushColors(); } else for (const t of back ? [...e.list].reverse() : e.list) tiles.swap(t); tidySoon(); history.reveal(e.where); history.redraw(e); }
export function undoStep() { const e = history.past.pop(); if (!e) return false; apply(e, true); history.next.push(e); history.on(); return true; }
export function redoStep() { const e = history.next.pop(); if (!e) return false; apply(e, false); history.past.push(e); history.on(); return true; }
export function clearHistory() { history.past.forEach(drop); history.next.forEach(drop); history.past = []; history.next = []; history.on(); }

/* ---- motion ---- */
const live = new Set(); export const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
export function tween(o, to, ms = 600, ease = smooth, delay = 0) { // animates numbers and arrays of numbers; a new tween takes over the same fields
  for (const t of live) if (t.o === o) { for (const k in to) delete t.to[k]; if (!Object.keys(t.to).length) { live.delete(t); t.done(false); } }
  return new Promise(done => { const from = {}; for (const k in to) from[k] = Array.isArray(o[k]) || ArrayBuffer.isView(o[k]) ? [...o[k]] : o[k]; live.add({ o, from, to: { ...to }, t: -delay, ms: Math.max(1, ms), ease, done }); });
}
export function stepTweens(dt) { for (const t of [...live]) { t.t += dt * 1000; if (t.t < 0) continue; const k = t.ease(Math.min(1, t.t / t.ms)); for (const p in t.to) { const a = t.from[p], b = t.to[p]; if (typeof a == 'number') t.o[p] = mix(a, b, k); else for (let i = 0; i < b.length; i++) t.o[p][i] = mix(a[i], b[i], k); } if (t.t >= t.ms) { live.delete(t); t.done(true); } } return live.size > 0; }
export const moving = o => { for (const t of live) if (t.o === o) return true; return false; };
export const stopTweens = o => { for (const t of [...live]) if (t.o === o) { live.delete(t); t.done(false); } };
export const wait = ms => new Promise(r => setTimeout(r, ms));
