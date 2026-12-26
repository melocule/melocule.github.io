// Colour: conversions, and the companion shades picked for every petal colour.
import { clamp, mix } from './m.js?v=9fc56524';
export const hex = c => '#' + c.map(v => Math.round(clamp(v) * 255).toString(16).padStart(2, '0')).join('');
export const rgb = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16) / 255);
export const lum = c => .299 * c[0] + .587 * c[1] + .114 * c[2];
export function hsv(c) { const [r, g, b] = c, M = Math.max(r, g, b), m = Math.min(r, g, b), d = M - m; let h = 0; if (d) h = M == r ? ((g - b) / d + 6) % 6 : M == g ? (b - r) / d + 2 : (r - g) / d + 4; return [h / 6, M ? d / M : 0, M]; }
export function unhsv([h, s, v]) { const f = n => { const k = (n + h * 6) % 6; return v - v * s * Math.max(0, Math.min(k, 4 - k, 1)); }; return [f(5), f(3), f(1)]; }
const toLin = v => v <= .04045 ? v / 12.92 : Math.pow((v + .055) / 1.055, 2.4), toS = v => v <= .0031308 ? v * 12.92 : 1.055 * Math.pow(v, 1 / 2.4) - .055;
export function lab(c) { const [r, g, b] = c.map(toLin), l = Math.cbrt(.4122214708 * r + .5363325363 * g + .0514459929 * b), m = Math.cbrt(.2119034982 * r + .6806995451 * g + .1073969566 * b), s = Math.cbrt(.0883024619 * r + .2817188376 * g + .6299787005 * b); return [.2104542553 * l + .793617785 * m - .0040720468 * s, 1.9779984951 * l - 2.428592205 * m + .4505937099 * s, .0259040371 * l + .7827717662 * m - .808675766 * s]; }
export function unlab([L, a, b]) { const l = (L + .3963377774 * a + .2158037573 * b) ** 3, m = (L - .1055613458 * a - .0638541728 * b) ** 3, s = (L - .0894841775 * a - 1.291485548 * b) ** 3; return [4.0767416621 * l - 3.3077115913 * m + .2309699292 * s, -1.2684380046 * l + 2.6097574011 * m - .3413193965 * s, -.0041960863 * l - .7034186147 * m + 1.707614701 * s].map(v => clamp(toS(clamp(v)))); }
// Painters rarely shade with plain grey: shadows lean toward cool violet, lights toward warm sun, and both calm down a little.
const COOL = lab(rgb('#45407A')), WARM = lab(rgb('#FFEFCB')), chroma = c => Math.hypot(c[1], c[2]);
function lean(c, to, k, dL, cap) {
  const B = lab(c), o = B.map((v, i) => mix(v, to[i], k)); if (dL < 0) o[0] = Math.min(o[0], B[0] + dL); else o[0] = Math.max(o[0], Math.min(.995, B[0] + dL * (1 - B[0]) * 2));
  const C = chroma(o), m = Math.max(chroma(B) * cap, .03); if (C > m) { o[1] *= m / C; o[2] *= m / C; } return hex(unlab(o));
}
export const shadeOf = c => lean(c, COOL, .37, -.055, .84);        // a touch darker, less saturated, cooler
export const lightOf = c => lean(c, WARM, .40, .05, .84);          // a touch lighter, less saturated, warmer
// back of the petal: darker and quieter, because it sits inside the flower
export function backOf(c) { const [r, g, b] = c, M = Math.max(r, g, b), m = Math.min(r, g, b), L = (M + m) / 2, d = M - m, s = d ? d / (1 - Math.abs(2 * L - 1)) : 0, h = hsv(c)[0]; const l2 = L * .8, s2 = s * .62, C = (1 - Math.abs(2 * l2 - 1)) * s2, f = unhsv([h, 1, 1]); return hex(f.map(v => (v - .5) * C + l2)); }
export function ramp(shade, base, light) { // 256 steps, shade -> base -> light, blended the way the eye expects
  const A = lab(rgb(shade)), B = lab(rgb(base)), C = lab(rgb(light)), o = new Uint8Array(1024);
  for (let i = 0; i < 256; i++) { const v = i / 255, c = unlab(v < .5 ? A.map((x, q) => mix(x, B[q], v * 2)) : B.map((x, q) => mix(x, C[q], v * 2 - 1))); o.set([c[0] * 255 + .5, c[1] * 255 + .5, c[2] * 255 + .5, 255], i * 4); }
  return o;
}
