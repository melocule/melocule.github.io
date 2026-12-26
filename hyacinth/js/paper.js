// A sheet of cold-pressed card stock, two inches square and seamless: r, g = which way the surface leans, b = how light the pulp is there.
import { texture } from './gl.js?v=9fc56524';

export const TILE = 2; // inches
const N = 1024;
function rng(s) { return () => (s = (s * 16807) % 2147483647) / 2147483647; }
function noise(period, rand) {
  const g = Float32Array.from({ length: period * period }, rand), o = new Float32Array(N * N), f = t => t * t * (3 - 2 * t), k = period / N;
  for (let y = 0; y < N; y++) { const fy = y * k, iy = fy | 0, ty = f(fy - iy), r0 = iy * period, r1 = ((iy + 1) % period) * period; for (let x = 0; x < N; x++) { const fx = x * k, ix = fx | 0, tx = f(fx - ix), b = (ix + 1) % period, top = g[r0 + ix] + (g[r0 + b] - g[r0 + ix]) * tx, bot = g[r1 + ix] + (g[r1 + b] - g[r1 + ix]) * tx; o[y * N + x] = top + (bot - top) * ty - .5; } }
  return o;
}
function fibres(count, len, width, rand) { // short bent hairs, lighter and darker than the pulp, wrapping round the edges
  const c = document.createElement('canvas'); c.width = c.height = N; const g = c.getContext('2d', { willReadFrequently: true }); g.fillStyle = 'rgb(128,128,128)'; g.fillRect(0, 0, N, N); g.lineCap = 'round';
  for (let i = 0; i < count; i++) {
    const x = rand() * N, y = rand() * N, a = rand() * 6.283, l = len * (.4 + rand()), bend = (rand() - .5) * l * .7, dx = Math.cos(a) * l, dy = Math.sin(a) * l;
    g.strokeStyle = rand() < .58 ? `rgba(255,255,255,${.18 + rand() * .4})` : `rgba(0,0,0,${.12 + rand() * .3})`; g.lineWidth = width * (.6 + rand());
    for (const ox of x < l * 2 ? [0, N] : x > N - l * 2 ? [0, -N] : [0]) for (const oy of y < l * 2 ? [0, N] : y > N - l * 2 ? [0, -N] : [0]) { g.beginPath(); g.moveTo(x + ox, y + oy); g.quadraticCurveTo(x + ox + dx / 2 - dy / l * bend, y + oy + dy / 2 + dx / l * bend, x + ox + dx, y + oy + dy); g.stroke(); }
  }
  const d = g.getImageData(0, 0, N, N).data, o = new Float32Array(N * N); for (let i = 0; i < o.length; i++) o[i] = (d[i * 4] - 128) / 128; return o;
}
export function sheetPixels() {
  const r = rng(7), cloud = noise(8, r), mid = noise(32, r), tooth = noise(96, r), fine = noise(256, r), dust = noise(512, r), F = fibres(5200, 26, 1.5, r), L = fibres(700, 70, 1.8, r), h = new Float32Array(N * N), px = new Uint8Array(N * N * 4);
  for (let i = 0; i < h.length; i++) h[i] = tooth[i] * 1.5 + mid[i] * .7 + fine[i] * .8 + dust[i] * .35 + F[i] * .7 + L[i] * .5;
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    const i = y * N + x, dx = h[y * N + (x + 2) % N] - h[y * N + (x + N - 2) % N], dy = h[((y + 2) % N) * N + x] - h[((y + N - 2) % N) * N + x];
    px[i * 4] = Math.max(0, Math.min(255, 128 + dx * 105)); px[i * 4 + 1] = Math.max(0, Math.min(255, 128 + dy * 105));
    px[i * 4 + 2] = Math.max(0, Math.min(255, 128 + cloud[i] * 46 + mid[i] * 30 + F[i] * 62 + L[i] * 40 + fine[i] * 24 + (dust[i] < -.47 ? -48 : 0))); px[i * 4 + 3] = 255;
  }
  return px;
}
let sheet = null;
export function sheetTexture() {
  if (sheet) return sheet; return sheet = texture(N, N, { data: sheetPixels(), mips: true, wrap: 'repeat', aniso: true });
}
/* doc: where on the sheet, in inches. press: how strongly the paper shows */
export const PAPER_GLSL = `
uniform sampler2D uGrain;
vec3 grain(vec2 doc){return texture(uGrain,doc/${TILE.toFixed(1)}).rgb-.5019;}
vec3 printedOn(vec3 c,vec2 doc){vec3 p=grain(doc);return c*(1.+p.b*.17-(p.r*-.6+p.g*-.7)*.2);} // flat, as a picture of the sheet lit from the upper left
vec3 onPaper(vec3 c,vec3 n,vec3 w,vec2 doc,vec3 sun){
  vec3 p=grain(doc),dp1=dFdx(w),dp2=dFdy(w),a=cross(dp2,n),b=cross(n,dp1);vec2 d1=dFdx(doc),d2=dFdy(doc);
  vec3 T=a*d1.x+b*d2.x,B=a*d1.y+b*d2.y;float s=inversesqrt(max(max(dot(T,T),dot(B,B)),1e-20));
  vec3 m=normalize(n-(T*p.r+B*p.g)*s*1.1);
  return c*(1.+p.b*.14)*(1.+clamp(dot(m,sun)-dot(n,sun),-.5,.5)*.62);}
`;
