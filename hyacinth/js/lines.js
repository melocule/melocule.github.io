// The first drawing on every petal: five fine lines fanning out from the root.
import { MAP } from './shape.js?v=9fc56524';
import { SPEC, Stroke, keep } from './paint.js?v=9fc56524';
import { brushById } from './app.js?v=9fc56524';
import { acts } from './studio.js?v=9fc56524';
import { record } from './state.js?v=9fc56524';
export const LINE = { size: .025, opacity: .82, brush: 'liner' }, ORDER = [0, -1, 1, -2, 2];
export function linePath(j, n = 30) { const a = j * .1, r0 = .18, r1 = .95 - .12 * Math.abs(j), o = []; for (let i = 0; i <= n; i++) { const t = i / n, r = r0 + (r1 - r0) * t; o.push([Math.sin(a) * r, Math.cos(a) * r, .45 + .5 * Math.sin(Math.PI * (t * .78 + .16))]); } return o; }
export function defaultLines(which = ORDER) { // drawn quietly, without the demonstration
  const s = SPEC.petalF, list = []; for (const j of which) { const q = new Stroke({ w: s.w, h: s.h, ppi: s.ppi, brush: brushById(LINE.brush), color: [0, 0, 0], size: LINE.size, opacity: LINE.opacity }); linePath(j).forEach((p, i) => q.add({ x: (p[0] - MAP.x0) * s.ppi, y: (p[1] - MAP.y0) * s.ppi, p: p[2], tilt: 0, az: 0, t: i * 8 })); q.finish(); const e = keep(q, 'petalF'); if (e) list.push(e); }
  return list;
}
acts.defaultLines = before => { const l = [...before, ...defaultLines()]; record({ kind: 'px', list: l, where: { stage: 'petal', side: 0 } }); };
