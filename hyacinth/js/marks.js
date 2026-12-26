// Glue helpers: pale patches, colour-matched dots, stars and the word TAB. They exist only on the printed
// pages and in the folding steps, never on the picture being painted. Drawn through a canvas-like pen,
// so paper and screen always agree. Units are inches, y up.
import { R, S, Q8, FL, PLACE, PAIRS, TIP_D, TIP_R, TAB, DOT, CC, SHEET, mid, cutPts } from './shape.js?v=169493f0';
import { DEG, TAU } from './m.js?v=169493f0';
import { rgb, hex } from './color.js?v=169493f0';

const INK = '#15101C', STAR = '#B9A3D6', WORD = '#5E5668';
export const pale = c => hex(rgb(c).map(v => v * .28 + .72));      // the tint that says "glue goes here"

/* three letters as shapes, so no font is needed anywhere */
const T = [[[0, 1], [.78, 1], [.78, .79], [.5, .79], [.5, 0], [.28, 0], [.28, .79], [0, .79]]];
const Aa = [[[0, 0], [.31, 1], [.55, 1], [.86, 0], [.625, 0], [.565, .21], [.295, .21], [.235, 0]], [[.352, .39], [.43, .67], [.508, .39]]];
const B = [[[0, 0], [0, 1], [.4, 1], ['c', .6, 1, .7, .9, .7, .74], ['c', .7, .63, .64, .555, .53, .53], ['c', .67, .5, .745, .4, .745, .275], ['c', .745, .1, .63, 0, .42, 0]], [[.225, .8], [.225, .615], [.37, .615], ['c', .445, .615, .475, .645, .475, .71], ['c', .475, .775, .445, .8, .37, .8]], [[.225, .43], [.225, .195], [.4, .195], ['c', .485, .195, .515, .235, .515, .315], ['c', .515, .395, .485, .43, .4, .43]]];
const WORDS = [[T, 0], [Aa, .74], [B, 1.68]], WIDE = 2.425;
function letters(g, h) { // centred on the origin, reading left to right with y up
  g.save(); g.scale(h, h); g.translate(-WIDE / 2, -.5); g.beginPath();
  for (const [l, dx] of WORDS) for (const c of l) { c.forEach((p, i) => { if (p[0] == 'c') g.bezierCurveTo(p[1] + dx, p[2], p[3] + dx, p[4], p[5] + dx, p[6]); else i ? g.lineTo(p[0] + dx, p[1]) : g.moveTo(p[0] + dx, p[1]); }); g.closePath(); }
  g.fill('evenodd'); g.restore();
}
export function trace(g, pts) { pts.forEach((p, i) => i ? g.lineTo(p[0], p[1]) : g.moveTo(p[0], p[1])); g.closePath(); }
const disc = (g, x, y, r, c) => { g.beginPath(); g.moveTo(x + r, y); g.arc(x, y, r, 0, TAU); g.closePath(); g.fillStyle = c; g.fill(); };
/* one petal drawn in smaller by d all round, along +y */
export function insetPetal(scale, d, n = 28) { const c = TIP_D * scale, r = TIP_R * scale - d, o = [[0, d / Math.sin(Q8)]]; for (let i = 0; i <= n; i++) { const s = Math.PI / 2 + Q8 + Math.PI / 2 - (2 * Q8 + Math.PI) * i / n; o.push([r * Math.cos(s), c + r * Math.sin(s)]); } return o; }
function star(g, y, rad) { g.beginPath(); for (let i = 0; i < 10; i++) { const a = Math.PI / 2 + i * Math.PI / 5, z = rad * (i % 2 ? .5 : 1); i ? g.lineTo(z * Math.cos(a), y + z * Math.sin(a)) : g.moveTo(z * Math.cos(a), y + z * Math.sin(a)); } g.closePath(); g.lineJoin = 'round'; g.lineWidth = .045; g.strokeStyle = INK; g.stroke(); g.fillStyle = STAR; g.fill(); }
const dot = (g, x, y, tint, c) => { disc(g, x, y, .25, tint); disc(g, x, y, .1475, INK); disc(g, x, y, .125, c); };
const onPetal = (g, k, f) => { g.save(); g.rotate(mid(k) - Math.PI / 2); f(); g.restore(); };
function flower(g, n, f) { const [x, y, r] = PLACE[n]; g.save(); g.translate(x, y); g.rotate(r * DEG); f(); g.restore(); }

/* page coordinates: origin in the middle of the sheet. For the back page the caller mirrors x first. */
export function frontMarks(g, base) { // the petal that gets glue: washed pale, star, TAB
  for (const n of FL) flower(g, n, () => onPetal(g, 6, () => {
    g.fillStyle = pale(base[n]); g.beginPath(); trace(g, insetPetal(R * TAB, .03)); g.fill();
    star(g, .8 * R, .15); g.save(); g.translate(0, .55 * R); g.fillStyle = WORD; letters(g, .1); g.restore();
  }));
}
export function backMarks(g, base) { // where the tab lands, and one dot for every place two flowers meet
  for (const n of FL) flower(g, n, () => {
    const tint = pale(base[n]); onPetal(g, 0, () => { g.fillStyle = tint; g.beginPath(); trace(g, insetPetal(R, .05)); g.fill(); star(g, .8 * R, .15); g.save(); g.translate(0, .55 * R); g.scale(-1, 1); g.fillStyle = WORD; letters(g, .1); g.restore(); });
    for (const [a, k, b, j, c] of PAIRS) { const put = q => { const t = mid(q); dot(g, DOT * R * Math.cos(t), DOT * R * Math.sin(t), tint, c); }; if (a == n) put(k); if (b == n) put(j); }
  });
}
export function cutLine(g, line, w = .03) { if (!line.on) return; g.strokeStyle = line.color; g.lineWidth = w; g.lineJoin = 'round'; for (const n of FL) flower(g, n, () => { g.beginPath(); trace(g, cutPts(36)); g.stroke(); }); }
export function clipFlowers(g) { g.beginPath(); for (const n of FL) { const [x, y, r] = PLACE[n], c = Math.cos(r * DEG), s = Math.sin(r * DEG); trace(g, cutPts(36).map(([a, b]) => [x + a * c - b * s, y + a * s + b * c])); } g.clip(); }
/* inside of the card: origin at the middle of the spread, x right, y up */
export function cardMarks(g, paper) {
  for (const [s, c] of [[1, '#111111'], [-1, '#B8B8B8']]) {
    g.save(); g.scale(s, 1); g.translate(CC, 0); g.rotate(-Math.PI / 2); g.beginPath(); trace(g, insetPetal(R, .07)); g.lineWidth = .014; g.strokeStyle = '#8A7F9A'; g.setLineDash([.05, .05]); g.stroke(); g.setLineDash([]); g.restore();
    dot(g, s * (CC + DOT * R), 0, pale(paper), c);
  }
}
/* the same helpers as see-through pictures, laid over the 3D paper while showing how to glue */
export function overlays(design, base) {
  const make = (w, h, f) => { const c = document.createElement('canvas'); c.width = w; c.height = h; const g = c.getContext('2d'); f(g, w, h); return c; }, W = 1704, H = 2208, k = W / SHEET.w;
  return {
    front: make(W, H, g => { g.translate(W / 2, H / 2); g.scale(k, -k); frontMarks(g, base); cutLine(g, design.line, .05); }),
    back: make(W, H, g => { g.translate(W / 2, H / 2); g.scale(-k, -k); backMarks(g, base); cutLine(g, design.line, .05); }),
    card: make(1792, 896, (g, w, h) => { g.translate(w / 2, h / 2); g.scale(w / (2 * S), -w / (2 * S)); cardMarks(g, design.paperIn); }),
  };
}
