// The first visit: one idea at a time, shown by a ghost hand, then handed over. No words.
import { $, el, button } from './ui.js?v=9fc56524';
import { svg } from './icons.js?v=9fc56524';
import { FL } from './shape.js?v=9fc56524';
import { TAU, clamp, mix, smooth } from './m.js?v=9fc56524';
import { hand } from './hand.js?v=9fc56524';
import * as app from './app.js?v=9fc56524';
import { A, sc, cam, kit, goStage, setSide, select, setVal, setTool, setColor, startStroke, moveStroke, endStroke, finishStroke, markDemo, fromPetal, fromCard, layerId, paint, poke, tween, turnLeaf, brushById, ctx } from './app.js?v=9fc56524';
import { design, setDesign, pushColors, wait, calm } from './state.js?v=9fc56524';
import { acts, show, freeUI, parts, disc, sync, closePop, togglePop, paintPart, thumbsSoon } from './studio.js?v=9fc56524';
import { defaultLines, linePath, LINE, ORDER } from './lines.js?v=9fc56524';
import { remember } from './file.js?v=9fc56524';
import { hex, unhsv, hsv, rgb } from './color.js?v=9fc56524';

const STOP = Symbol('stop'), touch = matchMedia('(any-pointer: coarse)').matches; let h = null, run = null, at = -1, first = false, missing = [];
const mid = (e, fx = .5, fy = .5) => { const r = (typeof e == 'string' ? $(e) : e).getBoundingClientRect(); return [r.left + r.width * fx, r.top + r.height * fy]; };

/* ---- what the hand can do ---- */
class Show {
  constructor() { this.dead = false; this.made = []; this.back = []; }
  check() { if (this.dead) throw STOP; }
  async rest(ms) { await wait(calm ? Math.min(ms, 300) : ms); this.check(); }
  async to(x, y, ms = 520) { await h.show(x, y, ms); this.check(); }
  async tap(e, fx, fy) { const [x, y] = Array.isArray(e) ? e : mid(e, fx, fy); h.kind('hand'); await this.to(x, y); await h.tap(); this.check(); }
  async pull(pts, ms, each) { // press, move along points, let go
    h.kind('hand'); await this.to(...pts[0]); h.press(true); await this.rest(120); await this.along(ms, k => { const [x, y] = onPath(pts, k); h.at(x, y); each?.(k); }); h.press(false); await this.rest(160); }
  along(ms, f) { return new Promise((ok, no) => { const t0 = performance.now(), go = t => { if (this.dead) return no(STOP); const k = clamp((t - t0) / ms); f(k); k < 1 ? requestAnimationFrame(go) : ok(); }; requestAnimationFrame(go); }); }
  async draw(pts, { ms = 700, keep = false, ...force } = {}) { // a pencil stroke; pts: [x, y, pressure] on the screen
    h.kind('pencil'); await this.to(pts[0][0], pts[0][1], 380); const s = q => ({ x: q[0], y: q[1], p: q[2] ?? .6, tilt: 0, az: 0, t: performance.now(), type: 'pen' }); if (!startStroke(s(pts[0]), { force })) return; markDemo(l => { if (!keep || this.dead) this.made.push(...l); }); let last = 0;
    try { await this.along(ms, k => { const e = smooth(k), l = [], a = onPath(pts, last), n = clamp(Math.ceil((e - last) * pts.len[pts.length - 1] / 5), 1, 60); for (let i = 1; i <= n; i++) l.push(s(onPath(pts, mix(last, e, i / n)))); last = e; moveStroke(l); h.at(l[n - 1].x, l[n - 1].y); }); } finally { endStroke(); } if ((force.brush?.wet || 0) > 0) await this.rest(460); this.check();
  }
  after(f) { this.back.push(f); }
  async undo() { // everything drawn just now goes away again, the way people will undo it
    if (!this.made.length) return; const x = A.vw * (app.wide() ? .3 : .5), y = A.vh * .55; if (touch) { h.hide(); for (const dx of [-34, 34]) { const r = el('i', 'finger'); r.style.left = x + dx + 'px'; r.style.top = y + 'px'; $('over').append(r); setTimeout(() => r.remove(), 900); } } else { h.hide(); const r = el('div', 'keycap', `<b>${/Mac|iP/.test(navigator.platform) ? '⌘' : 'Ctrl'}</b><b>Z</b>`); r.style.left = x + 'px'; r.style.top = y + 'px'; $('over').append(r); setTimeout(() => r.remove(), 1100); }
    await this.rest(380); this.wipe(); await this.rest(500);
  }
  wipe() { for (const t of this.made.reverse()) { paint.undo.swap(t); paint.undo.drop(t); } this.made = []; poke(3); }
  clean() { this.wipe(); while (this.back.length) this.back.pop()(); }
}
function onPath(p, k) { // point a fraction k of the way along
  if (!p.len) { p.len = [0]; for (let i = 1; i < p.length; i++) p.len[i] = p.len[i - 1] + Math.hypot(p[i][0] - p[i - 1][0], p[i][1] - p[i - 1][1]); } const d = k * p.len[p.length - 1]; let i = 1; while (i < p.length - 1 && p.len[i] < d) i++; const a = p[i - 1], b = p[i], t = clamp((d - p.len[i - 1]) / Math.max(1e-6, p.len[i] - p.len[i - 1])); return [mix(a[0], b[0], t), mix(a[1], b[1], t), mix(a[2] ?? .6, b[2] ?? .6, t)];
}
const curve = (f, n = 40) => Array.from({ length: n + 1 }, (_, i) => f(i / n)), swell = k => .25 + .7 * Math.sin(Math.PI * k);
const hue = c => hsv(rgb(c)), rim = v => { const r = disc.cv.getBoundingClientRect(), a = v * TAU - Math.PI / 2, q = r.width / 2 * .9; return [r.left + r.width / 2 + Math.cos(a) * q, r.top + r.height / 2 + Math.sin(a) * q]; };
function holdDesign(s) { const d = JSON.stringify(design); s.after(() => { setDesign(JSON.parse(d)); pushColors(); sync(); thumbsSoon(); poke(); }); }

/* ---- the scenes ---- */
const SCENES = [
  { stage: 'done', ui: [], auto: true, async demo(s) { sc.open = 1; await s.rest(700); const v = app.spotOnCover(), pts = curve(k => [v[0] - v[2] * 1.35 * k, v[1] - Math.sin(Math.PI * k) * 46]); await s.pull(pts, 1500, k => { sc.open = 1 + 150 * smooth(k); poke(); }); await turnLeaf(180, 700); s.check(); h.hide(); await s.rest(900); } },
  { stage: 'color', ui: ['stages', 'colors'], async demo(s) {
    holdDesign(s); const pick = [...A.picked]; s.after(() => select(pick)); await s.rest(500); const n = 'B'; await s.tap(app.spotOf(n)); select([n]); await s.rest(250); const c = hue(design.f[n].base), to = c[0] + .42; await s.pull(curve(k => rim(c[0] + (to - c[0]) * k)), 1500, k => { const x = hex(unhsv([(c[0] + (to - c[0]) * smooth(k)) % 1, c[1], c[2]])); paintPart(x, 'base', [n], 0); disc.set(x); });
    await s.tap(parts.side2); await setSide(1); await s.rest(1100); await s.tap(parts.side2); await setSide(0); await s.rest(500); h.hide(); } },
  { stage: 'petal', ui: ['stages'], async demo(s, intro) { setVal(0); await s.rest(500); const todo = intro ? [...missing] : ORDER; for (const j of todo) { await s.draw(linePath(j, 16).map(([x, y, p]) => [...fromPetal(x, y), p]), { ms: 430, keep: intro, brush: brushById(LINE.brush), size: LINE.size, opacity: LINE.opacity, color: [0, 0, 0], noMirror: true }); if (intro) missing = missing.filter(q => q != j); } h.hide(); await s.rest(900); if (!intro) await s.undo(); } },
  { stage: 'petal', ui: ['stages', 'ramp'], async demo(s) { const v = A.val; await s.rest(400); await s.pull(curve(k => mid(parts.ramp, .5, mix(1 - v, 0, k) * .86 + .07)), 1000, k => setVal(mix(v, 1, smooth(k)))); for (const [r, w] of [[1.42, .3], [1.27, .22]]) await s.draw(curve(k => [...fromPetal((k - .5) * 2 * w, r - Math.pow((k - .5) * 2, 2) * .09), swell(k)]), { ms: 620, brush: brushById('ink'), size: .075, opacity: 1, color: [1, 1, 1], noMirror: true }); h.hide(); await s.rest(1100); await s.undo(); } },
  { stage: 'petal', ui: ['stages', 'ramp'], async demo(s) { holdDesign(s); s.after(closePop); const n = A.focus; await s.rest(300); await s.tap(parts.rampP.shade); togglePop('part:shade'); await s.rest(450); const d = document.querySelector('.cpop .disc'), r = d.getBoundingClientRect(), c = hue(app.world && (await import('./state.js?v=9fc56524')).colorsOf(n).shade), ring = v => { const a = v * TAU - Math.PI / 2, q = r.width / 2 * .9; return [r.left + r.width / 2 + Math.cos(a) * q, r.top + r.height / 2 + Math.sin(a) * q]; }, S = Math.max(c[1], .62), V = clamp(c[2], .45, .7); await s.pull(curve(k => ring(c[0] + .42 * k)), 1700, k => paintPart(hex(unhsv([(c[0] + .42 * smooth(k)) % 1, S, V])), 'shade', [n], 0)); h.hide(); await s.rest(900); } },
  { stage: 'petal', ui: ['stages', 'ramp', 'under'], async demo(s) { await s.rest(400); if (!A.side) { await s.tap(parts.flip); await setSide(1); } await s.rest(350); setVal(0); for (const j of [-1, 0, 1]) await s.draw(curve(k => [...fromPetal(j * .13 + j * .16 * k * k, .35 + .85 * k), swell(k)], 20), { ms: 480, brush: brushById('ink'), size: .06, opacity: .9, color: [0, 0, 0], noMirror: true }); h.hide(); await s.rest(1200); await s.undo(); } },
  { stage: 'card', ui: ['tr', 'side', 'stages', 'under', 'lens'], async demo(s) {
    await s.rest(500); const was = kit.cur.art.brush, col = A.col; s.after(() => { closePop(); A.col = col; kit.cur.art.brush = was; sync(); }); await s.tap(parts.tools[0]); setTool('brush'); togglePop('brushes'); await s.rest(500); const row = [...document.querySelectorAll('.br')].find(e => e.querySelector('canvas').dataset.b == 'wash'); row?.scrollIntoView({ block: 'center' }); await s.rest(250); if (row) await s.tap(row, .35); closePop(); kit.cur.art.brush = 'wash'; sync(); await s.rest(150);
    const B = brushById('wash'); await s.draw(curve(k => [...fromCard(.5 + 6 * k, 2.35 + .35 * Math.sin(k * 5)), .5 + .4 * Math.sin(k * 9)]), { ms: 1600, brush: B, size: .95, opacity: 1, color: rgb('#8CC3EE') }); await s.draw(curve(k => [...fromCard(6.4 - 5.9 * k, .75 + .22 * Math.sin(k * 6)), .6]), { ms: 1500, brush: B, size: .85, opacity: 1, color: rgb('#9CCB86') }); h.hide(); $('lens').classList.add('glow'); s.after(() => $('lens').classList.remove('glow')); await s.rest(1900); await s.undo(); } },
  { stage: 'card', ui: ['tr', 'side', 'stages', 'under', 'lens'], async demo(s) { await s.rest(300); if (!A.side) { await s.tap(parts.turn); await setSide(1); } await s.rest(350); const X = 5.25, Y = 1.72; await s.draw(curve(k => { const t = k * TAU, u = 16 * Math.sin(t) ** 3, v = 13 * Math.cos(t) - 5 * Math.cos(2 * t) - 2 * Math.cos(3 * t) - Math.cos(4 * t); return [...fromCard(X + u * .062, Y + v * .062), .35 + .5 * Math.abs(Math.sin(t))]; }, 70), { ms: 1700, brush: brushById('ink'), size: .1, opacity: 1, color: rgb('#E2568E') }); h.hide(); await s.rest(1100); await s.undo(); } },
  { stage: 'paint', ui: ['stages', 'under'], async demo(s) {
    await s.rest(500); const x = A.vw * .3, y = A.vh * .16, y0 = cam.yaw, p0 = cam.pitch; s.after(() => app.reframe(500)); await s.pull(curve(k => [x + A.vw * .4 * k, y + 20 * Math.sin(k * 3)]), 1500, k => { cam.yaw = y0 - 1.05 * smooth(k); cam.pitch = p0 + .32 * Math.sin(Math.PI * k); poke(); }); await s.pull(curve(k => [x + A.vw * .4 * (1 - k), y + 20 * Math.sin(k * 3)]), 1200, k => { cam.yaw = y0 - 1.05 * (1 - smooth(k)); poke(); });
    const t = parts.fold.el.children[1], f = v => mid(t, .05 + .9 * v), fold = v => { A.fold = sc.open = 2 + 178 * v; parts.fold.set(v); poke(); }; s.after(() => { A.fold = 180; tween(sc, { open: 180 }, 500); sync(); }); await s.pull(curve(k => f(1 - .62 * k)), 1100, k => fold(1 - .62 * smooth(k))); await s.pull(curve(k => f(.38 + .62 * k)), 1000, k => fold(.38 + .62 * smooth(k))); h.hide(); } },
  { stage: 'paint', ui: ['tr', 'side', 'stages', 'under'], async demo(s) {
    await s.rest(400); const t = A.tool; s.after(() => setTool(t)); setTool('brush'); const a = app.spotOf('E'), b = app.spotOf('B'), r = Math.abs(b[0] - a[0]) * .5, wave = curve(k => [mix(a[0] - r * .5, b[0] + r * .5, k), mix(a[1], b[1], k) + r * (.32 + .26 * Math.sin(k * 11)), .35 + .45 * Math.abs(Math.sin(k * 11))], 60); await s.draw(wave, { ms: 1700, brush: brushById('gouache'), size: .13, opacity: 1, color: [1, 1, 1] }); await s.rest(500);
    await s.tap(parts.tools[2]); setTool('erase'); await s.rest(200); await s.draw(wave.slice(24, 50), { ms: 900, tool: 'erase', brush: brushById('felt'), size: .3, opacity: 1 }); h.hide(); await s.rest(700); await s.undo(); } },
  { stage: 'done', ui: ['stages', 'finish'], last: true, async demo(s) { await s.rest(300); } },
];

/* ---- running them ---- */
function stop() { const s = run; if (!s) return; run = null; s.dead = true; h.stop(); h.hide(); finishStroke(true); s.clean(); if (A.guided && at == 2 && missing.length) { defaultLines(missing); missing = []; } }
async function play(scene, intro) { stop(); const s = run = new Show(); let ok = false; try { await scene.demo(s, intro); s.check(); s.clean(); ok = true; } catch (e) { if (e !== STOP) { console.error(e); s.clean(); } } if (run == s) { run = null; h.hide(); } return ok; }
const beat = v => $('go').classList.toggle('beat', v);
async function enter(i) { // one idea: its picture, its few controls, its demonstration
  stop(); at = i; const c = SCENES[i]; document.body.classList.toggle('g-color', i == 1); if (c.last) return finish(true); beat(false); show([...c.ui, 'skip', ...(c.auto ? [] : ['go'])]); if (i > 2 && missing.length) { defaultLines(missing); missing = []; }
  const side = i == 5 ? A.side : i == 7 ? A.side : 0; if (A.stage != c.stage || (A.side != side && i != 5 && i != 7)) { const m = goStage(c.stage, { side: 0, fresh: i == 0, ms: i == 0 ? 1 : 1100 }); await m; } show([...c.ui, 'skip', ...(c.auto ? [] : ['go'])]); marks_(); if (at != i || !A.guided) return; const ok = await play(c, true); if (at != i || !A.guided) return; if (i == 1) document.body.classList.remove('g-color'); if (c.auto) { if (ok || sc.open > 90) enter(i + 1); } else beat(true);
}
function marks_() { const k = ['color', 'petal', 'card', 'paint', 'done'], n = k.indexOf(SCENES[at].stage); [...$('stages').children].forEach((b, i) => b.classList.toggle('later', A.guided && at && i > n)); }
function finish(toEnd) { stop(); if (missing.length) { defaultLines(missing); missing = []; } A.guided = false; at = -1; first = false; document.body.classList.remove('guided', 'g-color'); marks_2(); beat(false); try { localStorage.setItem('hyacinth-seen', '1'); } catch { } if (toEnd) goStage('done'); freeUI(); sync(); }
const marks_2 = () => { for (const b of $('stages').children) b.classList.remove('later'); };
export function begin() { // very first visit
  A.guided = true; first = true; missing = [...ORDER]; document.body.classList.add('guided'); enter(0);
}
export function startGuide() {
  h = hand(); const sk = $('skip'), again = button('hand', 'Show me again', () => { if (at >= 0) play(SCENES[at], true).then(() => beat(true)); }); sk.prepend(again);
  acts.next = () => { if (A.guided) enter(at + 1); }; acts.skip = () => { if (A.guided) { const c = A.stage; finish(false); if (c == 'done') goStage('color'); } }; acts.leaveGuide = () => { if (A.guided) finish(false); else stop(); };
  acts.guide = async () => { if (A.guided) return again.click(); if (run) return stop(); closePop(); const list = SCENES.filter(s => s.stage == A.stage && !s.auto && !s.last), st = A.stage; if (st == 'done') return void turnLeaf(sc.open > 90 ? 1 : 180, 1500); for (const c of list) { if (A.stage != st) break; if (c != list[0] && c.ui.includes('under') && st == 'petal') { } if (!await play(c, false)) break; } if (A.stage == st && A.side && st != 'paint') setSide(0); };
  acts.touched = () => { if (run) stop(); }; acts.did = k => { if (A.guided && !run) beat(true); }; $('ui').addEventListener('pointerdown', e => { if (run && !e.target.closest('#go,#skip')) stop(); }, true);
  const old = A.hooks.leaf; A.hooks.leaf = to => { old?.(to); if (A.guided && at == 0 && to > 90 && !run) setTimeout(() => { if (at == 0) enter(1); }, 1500); };
}
export const seen = () => { try { return !!localStorage.getItem('hyacinth-seen'); } catch { return false; } };
export const guideAt = () => at; export { enter };
