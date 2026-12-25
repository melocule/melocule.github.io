// Putting the real card together: sixteen short looping scenes made of the person's own printed flowers.
import { $, el, button } from './ui.js?v=275c82af';
import { svg } from './icons.js?v=275c82af';
import { R, S, Q8, FL, PLACE, PAIRS, LAY, LZ, HH, CC, DOT, MID, cutPts, cup, put, poseRays, hideAll, held, fanQ, Qface, card, poseCard, poseOpen, spineAt, mesh } from './shape.js?v=275c82af';
import { V, Q, M, DEG, clamp, mix, seg, lin, damp } from './m.js?v=275c82af';
import { fromCanvas } from './gl.js?v=275c82af';
import * as world from './world.js?v=275c82af';
import * as marks from './marks.js?v=275c82af';
import { A, sc, cam, G, cv, setMode, getMode, fitCam, sceneOpts, goStage, poke, unpose, finishStroke } from './app.js?v=275c82af';
import { design, colorsOf, stopTweens } from './state.js?v=275c82af';
import { show, freeUI, acts, closePop } from './studio.js?v=275c82af';

/* ---- helpers ---- */
const N = FL, props = world.props, park = { A: [0, 0], B: [2.9, -.6], C: [-2.9, -.6], D: [0, 2.55], E: [3.05, 2.45], F: [-3.05, 2.45], G: [0, -3.45] };
const zOf = (n, q = 1) => mix(.014, 1.5 * HH * R, q) + LAY[n] * mix(.009, LZ, q), only = n => { mesh.on.fill(0); mesh.on[FL.indexOf(n)] = 1; }, hideFrom = i => { for (let j = i; j < 7; j++) mesh.on[j] = 0; };
const stacked = upto => N.forEach((n, i) => { if (i <= upto) put(n, 0, 0, zOf(n), fanQ(n), 2); });
const landsOn = n => PAIRS.filter(p => p[2] == n).map(p => ({ n: p[0], k: p[1] }));
function drops(list, s) { // wet glue
  if (s < .02) return; for (const p of list) { let at, nn; if (p.at) { at = p.at; nn = [0, 0, 1]; } else { const f = held[p.n]; nn = V.mul(f.nr[p.k], p.inner ? 1 : -1); at = V.mad(V.add(f.O, V.mul(V.add(f.e[p.k], f.e[p.k + 1]), .5 * DOT / Math.cos(Q8) * R)), nn, .02); } props.push({ kind: 'ball', gloss: 1, shadow: 1, c: [.97, .985, 1], m: M.trs(at, Q.between([0, 0, 1], nn), [.105 * s, .105 * s, .045 * s]) }); }
}
const rod = (a, b, w = .034, c = [1, 1, 1]) => { const d = V.sub(b, a), l = V.len(d); props.push({ kind: 'box', c, m: M.trs(V.mul(V.add(a, b), .5), Q.between([0, 1, 0], V.norm(d)), [w, l, w * .5]) }); };
const sheet = (p, q) => props.push({ kind: 'box', shadow: 1, c: [1, .995, .98], m: M.trs(p, q, [8.5, 11, .012]) });
const onSheet = (p, q, lift = 0) => { for (const n of N) { const [x, y, r] = PLACE[n], up = Q.rot(q, [0, 0, 1])[2] > 0 ? 1 : -1; put(n, ...V.add(p, V.add(Q.rot(q, [x, y, 0]), V.mul(Q.rot(q, [0, 0, 1]), up > 0 ? .02 + lift : -.05))), Q.mul(q, Q.mul(Q.z(r), Qface)), 0); } };
let snip = null;                                                   // scissors that run along the first outline
const add = i => t => {
  const n = N[i], p = park[n], m = seg(t, .5, .85), fl = 180 * (1 - seg(t, .34, .6)), up = seg(t, 0, .1); hideAll(); card.on = 0; stacked(i - 1);
  put(n, p[0] * (1 - m), p[1] * (1 - m), zOf(n) + up * (1 - m) * .9 + Math.sin(Math.PI * m) * .9, Q.mul(fanQ(n), Q.y(fl)), 2); for (let j = i + 1; j < 7; j++) put(N[j], ...park[N[j]], .06, fanQ(N[j]), 2); drops(landsOn(n), seg(t, .14, .32) * (1 - seg(t, .8, .86)));
};
const BIG = { w: 9.9, h: 7.9, p: .27, t: [0, .35, 0] };
const ico = (n, s = 34) => svg(n, s, 1.7), pairs = c => `<span class="pairs">${c.map(x => `<i style="--c:${x}"><b></b><b></b></i>`).join('')}</span>`, joint = n => PAIRS.filter(p => p[2] == n).map(p => p[4]);
export const STEPS = [
  { say: 'Print both sides of one sheet, flipped on the long edge', pic: () => ico('print') + ico('flip'), s: 5, v: { w: 10.6, h: 12, p: .3 }, f(t) { const a = 180 * (seg(t, .25, .5) - seg(t, .8, 1)), q = Q.y(a), p = [0, 0, .04 + 4.3 * Math.abs(Math.sin(a * DEG))]; card.on = 0; sheet(p, q); onSheet(p, q); } },
  { say: 'Cut along every outline, right into the middle at the gap', pic: () => ico('cut', 40), s: 6.5, v: { w: 9.4, h: 11.4, p: .3 }, f(t) {
    card.on = 0; const c = lin(t, .03, .56), o = seg(t, .62, .84), m = seg(t, .72, 1), l = seg(t, .54, .66); if (o < 1) sheet([0, -16 * o, .02], Q.id());
    for (const n of N) { const [x, y, r] = PLACE[n]; if (n == 'A') put(n, x * (1 - m), y * (1 - m), .05 + l * .8 * (1 - m), Q.mul(Q.z(r * (1 - m)), Qface), 0); else { put(n, x * (1 + 2.6 * m), y * (1 + 2.6 * m), .05 + l * .8, Q.mul(Q.z(r), Qface), 0); if (m > .98) mesh.on[FL.indexOf(n)] = 0; } }
    const P = cutPts(16), k = c * (P.length - 1), i = Math.min(P.length - 2, Math.floor(k)), a = P[i], b = P[i + 1], [x, y, r] = PLACE.A, w = q => { const z = Q.rot(Q.z(r), [q[0], q[1], 0]); return [z[0] + x, z[1] + y, .08]; }; snip = c > 0 && c < 1 ? [w([mix(a[0], b[0], k - i), mix(a[1], b[1], k - i)]), w([b[0] + (b[0] - a[0]), b[1] + (b[1] - a[1])])] : null; } },
  { say: 'Fold it in half with the drawn side inside, then open it. Do that along all 4 lines between the petals', pic: () => ico('crease', 38) + '<em>×4</em>', s: 9, v: { w: 4.8, h: 4.6, p: .6 }, f(t) {
    card.on = 0; only('A'); const i = Math.min(3, Math.floor(t * 4)), u = t * 4 - i, h = Math.PI * .93 * (seg(u, .06, .44) - seg(u, .58, .96)), e = cup(Math.PI / 4), j = i + 1, ax = e[j];
    if (h > 0) for (const s of [1, -1]) { const m = Q.rot(Q.axis(ax, .5 * s), e[(j + 2) % 8]); if (m[2] > 0) { for (let q = 1; q < 4; q++) e[(j + q) % 8] = Q.rot(Q.axis(ax, h * s), e[(j + q) % 8]); break; } }
    poseRays('A', [0, 0, .06], e); if (u < .62) { const c = [0, 0, .1]; rod(V.mad(c, e[j], R * .74), V.mad(c, e[(j + 4) % 8], R * .74)); } } },
  { say: 'Put glue on the front TAB and slide the next petal over it, so the TAB on its back lands on the glue', pic: () => ico('glue', 30) + ico('star', 32), s: 4.5, v: { w: 4.4, h: 4.2, p: .6 }, f(t) { card.on = 0; only('A'); put('A', 0, 0, .06, Qface, seg(t, .4, .9)); drops([{ n: 'A', k: 6, inner: 1 }], seg(t, .08, .3) * (1 - seg(t, .8, .9))); } },
  { say: 'Press it flat into a fan with the dots outside', pic: () => ico('hand', 36), s: 5, v: { w: 4.6, h: 4.8, p: .5, t: [0, -.2, .2] }, f(t) { card.on = 0; only('A'); const m = seg(t, .1, .55), f = seg(t, .5, .9); put('A', 0, -.8 * seg(t, .1, .9), mix(.06, .6, Math.sin(Math.PI * clamp(m * .5 + f * .5))) + .02, Q.slerp(Qface, fanQ('A'), m), 1 + f); } },
  { say: 'Do that with all 7 flowers and lay them out like this', pic: () => ico('again', 32) + '<em>×7</em>', s: 3.6, v: BIG, f(t) { card.on = 0; N.forEach((n, i) => { const m = seg(t, i * .09, i * .09 + .3), p = park[n]; put(n, p[0], p[1] - (1 - m) * (i ? 10 : .4), .06, fanQ(n), 2); }); } },
  ...[1, 2, 3, 4, 5, 6].map(i => ({ say: 'Glue the dots, flip the next flower and match dots of the same color', pic: () => ico('glue', 30) + pairs(joint(N[i])), s: 6, v: BIG, f: add(i) })),
  { say: 'Fold the covers behind the inside pages, then fold it like a book', pic: () => ico('book', 36), s: 6, v: { w: 8.6, h: 8.6, p: .5, t: [0, 1.1, .4] }, f(t) { hideAll(); const a = seg(t, .08, .42), g = 180 - 165 * (seg(t, .5, .75) - seg(t, .85, 1)); poseCard({ fold: 180 * a, open: g, z: .06 + 3.6 * Math.sin(Math.PI * a) }); } },
  { say: 'Glue the stack in: match the black dots, with the gap pointing at the fold', pic: () => ico('glue', 30) + pairs(['#111111']), s: 5, v: { w: 8, h: 7, p: .42, t: [0, -.9, .3] }, f(t) { hideAll(); poseCard({ z: .03 }); const m = seg(t, .38, .85); N.forEach(n => put(n, mix(1, CC, m), mix(-4.2, 0, m), zOf(n) + .03 + Math.sin(Math.PI * m) * 1.3, fanQ(n, -90 * m), 2)); drops([{ at: [CC + DOT * R, 0, .05] }], seg(t, .08, .28) * (1 - seg(t, .8, .86))); } },
  { say: 'Glue the gray dot, close the card, press hard and let it dry shut', pic: () => ico('glue', 30) + pairs(['#B8B8B8']) + ico('weight', 32), s: 5, v: { w: 8, h: 5.8, p: .66, t: [0, 0, .7] }, f(t) { const c = seg(t, .42, .9); N.forEach(n => put(n, CC, 0, zOf(n, 1 - c) + .03, fanQ(n, -90), 2, mix(.011, .008, c))); poseCard({ open: 180 - 172 * c, z: .03, spine: .1 * c }); drops([{ n: 'G', k: 3 }], seg(t, .08, .3) * (1 - seg(t, .88, .92))); } },
  { say: 'Open it', pic: () => `<svg viewBox="0 0 24 24" width="38" height="38" fill="#ee5f96"><path d="M12 20.500C5.500 15.600 3 12.300 3 8.700A4.900 4.900 0 0 1 12 6a4.900 4.900 0 0 1 9 2.700c0 3.600-2.500 6.900-9 11.800z"/></svg>`, s: 5, once: 1, v: { w: 7.7, h: 5.7, p: .52, t: [0, 0, .5] }, f(t) { const g = 8 + 172 * seg(t, .12, .85); mesh.on.fill(1); poseOpen(g, .04); poseCard({ open: g, spine: spineAt(g), z: .03 }); } },
];

/* ---- the player ---- */
let at = 0, tt = 0, play = true, rest = 0, turn = [0, 0], zoom = 1, tpl = null, ui = null, pips = [], seen = 0, scis = null;
function pose() { props.length = 0; snip = null; STEPS[at].f(clamp(tt)); poke(); }
function aim() { const v = STEPS[at].v, pad = { l: 14, r: 14, t: 66, b: A.vh > 560 ? 176 : 120 }; return fitCam({ w: v.w, h: v.h, t: v.t || [0, 0, 0], pitch: v.p, pad }); }
let want = null;
export function go(i, t = 0) { at = clamp(i, 0, STEPS.length - 1); tt = t; play = true; rest = 0; turn = [0, 0]; zoom = 1; want = aim(); seen = Math.max(seen, at); draw(); pose(); }
function draw() {
  const s = STEPS[at]; ui.pic.innerHTML = s.pic(); ui.pic.setAttribute('aria-label', s.say); ui.say.textContent = s.say; ui.prev.disabled = !at; ui.next.innerHTML = svg(at == STEPS.length - 1 ? 'check' : 'next', 30, 2.3); ui.next.classList.remove('beat');
  pips.forEach((p, i) => { p.className = i == at ? 'on' : i < at ? 'was' : ''; p.setAttribute('aria-current', i == at ? 'step' : 'false'); });
}
const mode = {
  posed: true, ext: 8.2, name: 'steps',
  draw(v) { world.drawScene(v, sceneOpts({ flowers: 1, card: card.on ? 1 : 0, props: 1, tpl: 1, sel: [0, 0, 0, 0, 0, 0, 0], dim: 0, live: null, line: [0, 0, 0, 0] })); if (scis) { if (snip) { const p = world.project(v, snip[0]), q = world.project(v, snip[1]), a = Math.atan2(-(q[1] - p[1]), q[0] - p[0]); scis.style.transform = `translate(${p[0] / A.k}px,${A.vh - p[1] / A.k}px) rotate(${a}rad)`; } scis.classList.toggle('off', !snip); } },
  tick(dt) {
    const s = STEPS[at]; if (want) { const k = damp(dt, 5); for (const q of ['h', 'pitch', 'yaw', 'roll', 'ox', 'oy', 'fov']) { const w = q == 'h' ? want.h / zoom : q == 'yaw' ? turn[0] : q == 'pitch' ? clamp(want.pitch + turn[1], .015, 1.45) : want[q]; cam[q] += (w - cam[q]) * k; } cam.t = V.lerp(cam.t, want.t, k); }
    if (play && tt < 1) { tt = Math.min(1, tt + dt / s.s); pose(); if (tt >= 1) ui.next.classList.add('beat'); } else if (play && !s.once) { rest += dt; if (rest > 1.5) { rest = 0; tt = 0; pose(); } } pips[at]?.style.setProperty('--t', tt); return true;
  },
  layout() { want = aim(); }, down: () => 'orbit', drag(m, dx, dy) { turn[0] -= dx * .0075; turn[1] -= dy * .006; }, pinch(dx, dy, k, a) { zoom = clamp(zoom * k, .5, 4); turn[0] += a; }, tap() { play = !play; if (tt >= 1) { tt = 0; play = true; } },
};
export function openSteps(i = 0) {
  if (getMode() == mode) return; finishStroke(true); closePop(); stopTweens(cam); const base = Object.fromEntries(FL.map(n => [n, colorsOf(n).base])), o = marks.overlays(design, base); tpl = { front: fromCanvas(o.front), back: fromCanvas(o.back), card: fromCanvas(o.card) }; world.setTemplate(tpl);
  G.q = Q.id(); G.p = [0, 0, 0]; show([]); const w = el('div', '', '', { id: 'steps' }), top = el('div', 'bar', '', { id: 'stepx' }), bar = el('div', 'bar stepbar'); top.append(button('close', 'Back to my card', close), button('print', 'Print again', () => acts.print?.()));
  const prev = button('prev', 'Step back', () => go(at - 1)), pic = el('div', 'pic', '', { role: 'img' }), next = el('button', 'nx', '', { type: 'button', 'aria-label': 'Next step' }), line = el('div', 'pips'), say = el('p', 'sr', '', { 'aria-live': 'polite' }); next.addEventListener('click', () => at == STEPS.length - 1 ? close() : go(at + 1));
  pips = STEPS.map((s, i) => { const b = el('button', '', '<i></i>', { type: 'button', 'aria-label': `Step ${i + 1}: ${s.say}` }); b.addEventListener('pointerdown', e => { if (i != at) return go(i); play = false; const r = b.getBoundingClientRect(), f = v => { tt = clamp((v.clientX - r.left) / r.width); pose(); }; f(e); const u = () => { removeEventListener('pointermove', f); removeEventListener('pointerup', u); play = true; rest = 0; }; addEventListener('pointermove', f); addEventListener('pointerup', u); }); line.append(b); return b; });
  bar.append(prev, pic, next); w.append(line, bar, say); $('ui').append(top, w); scis = el('div', 'off', svg('cut', 46, 1.9), { id: 'snip' }); $('over').append(scis); ui = { w, top, prev, pic, next, say }; world.look.ext = mode.ext; setMode(mode); go(i); Object.assign(cam, aim());
}
export function close() { if (getMode() != mode) return; props.length = 0; ui.w.remove(); ui.top.remove(); scis.remove(); scis = null; world.setTemplate(null); for (const k in tpl) tpl[k].free(); tpl = null; mesh.on.fill(1); card.on = 1; setMode(null); unpose(); sc.open = 180; goStage('done', { fresh: true, ms: 1200 }); freeUI(); }
acts.steps = openSteps;
export const stepKey = e => { if (getMode() != mode) return false; const k = e.key; if (k == 'ArrowRight' || k == 'Enter') at == STEPS.length - 1 ? close() : go(at + 1); else if (k == 'ArrowLeft') go(at - 1); else if (k == ' ') mode.tap(); else if (k == 'Escape') close(); else return false; return true; };
export const peekStep = (i, t) => { go(i, t); play = false; Object.assign(cam, aim()); pose(); }; // used by tests
