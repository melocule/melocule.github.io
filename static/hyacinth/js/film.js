// The card as a little film that goes round: it opens from the front and shuts with its back up,
// then opens the other way and shuts with its front up again, so both covers are seen.
import * as world from './world.js?v=9fc56524';
import { Q } from './m.js?v=9fc56524';
import { sc, sceneOpts, withPose, poke } from './app.js?v=9fc56524';
import { spineAt } from './shape.js?v=9fc56524';
import { gif } from './gif.js?v=9fc56524';

const ease = x => (x = Math.max(0, Math.min(1, x)), x * x * x * (x * (x * 6 - 15) + 10)), mix = (a, b, t) => a + (b - a) * t;
/* [how open 0..1, which leaf moves (0: the front one, 1: the back one), which cover the camera is nearer, how long in ms] */
export function shots(fps = 12) {
  const step = Math.round(1000 / fps / 10) * 10, open = Math.round(2 * fps), shut = Math.round(1.5 * fps), out = [];
  const move = (n, back, side, from, to) => { for (let i = 1; i < n; i++) out.push([mix(from, to, ease(i / n)), back, side, step]); };
  for (const side of [0, 1]) { // side: the cover this half starts on
    out.push([0, side, side, 1200]); move(open, side, side, 0, 1); out.push([1, side, side, 1800]); move(shut, 1 - side, 1 - side, 1, 0);
  }
  return out;
}
export function frame(size, [t, back, side], see, big = 2) {
  const q = world.G.q, p = world.G.p, gam = 180 * t, way = side ? -1 : 1;
  // the paper is always worked out with the back leaf lying still. For the front one to lie still instead, the whole card is turned about its fold
  if (back) { const turn = Q.y(-(180 - gam)), h = .03 + spineAt(gam) / 2 + .005, pivot = [0, 0, h], r = Q.rot(turn, pivot); world.G.q = turn; world.G.p = [pivot[0] - r[0], 0, pivot[2] - r[2]]; }
  else { world.G.q = Q.id(); world.G.p = [0, 0, 0]; }
  const cam = { t: [mix(1.75 * way, 0, t), mix(0, .05, t), mix(.1, .45, t)], h: mix(4.25, 7.75, t), fov: 26 * Math.PI / 180, yaw: -.12 * way * Math.sin(Math.PI * t), pitch: mix(0, .62, t), roll: 0, ox: 0, oy: 0 };
  let c; withPose(gam, () => { world.look.ext = 5.4; c = world.snapshot(size * big, size * big, cam, sceneOpts({ flowers: 1, card: 1, sel: [0, 0, 0, 0, 0, 0, 0], dim: 0, tpl: 0, live: null, table: see ? 0 : 1, clear: see, map: 1, art: 1, top: 1, shade: 1 })); });
  world.G.q = q; world.G.p = p; poke(2);
  const d = document.createElement('canvas'); d.width = d.height = size; const g = d.getContext('2d', { willReadFrequently: true }); g.imageSmoothingQuality = 'high'; g.drawImage(c, 0, 0, size, size); c.width = c.height = 0;
  return g.getImageData(0, 0, size, size).data;
}
export async function film({ size = 480, see = true, rest = () => new Promise(r => setTimeout(r)), at = () => { } } = {}) {
  const list = shots(), frames = [];
  for (const s of list) { frames.push({ px: frame(size, s, see), ms: s[3] }); at(frames.length / list.length); await rest(); }
  return gif(size, size, frames, { see, rest });
}
