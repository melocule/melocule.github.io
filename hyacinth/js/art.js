// Shapes used by icons and thumbnails: one petal, tip up, length 1.
import { TIP_D, TIP_R, Q8 } from './shape.js?v=169493f0';
const t = TIP_D * Math.cos(Q8), x = t * Math.sin(Q8), y = t * Math.cos(Q8), f = v => v.toFixed(4);
export const PETAL_PATH = `M0 0L${f(-x)} ${f(-y)}A${f(TIP_R)} ${f(TIP_R)} 0 1 1 ${f(x)} ${f(-y)}Z`;
export const LINES = [-2, -1, 0, 1, 2].map(j => { const a = j * .1, r0 = .18 / 1.65, r1 = (.95 - .12 * Math.abs(j)) / 1.65; return `M${f(Math.sin(a) * r0)} ${f(-Math.cos(a) * r0)}L${f(Math.sin(a) * r1)} ${f(-Math.cos(a) * r1)}`; }).join('');
