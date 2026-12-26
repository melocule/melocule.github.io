// The controls around the picture, and what each one does.
import { $, el, button, drag, press, Disc, vslider, hslider, bouquetSVG, petalSVG, SPOTS, onDark } from './ui.js?v=9fc56524';
import { svg } from './icons.js?v=9fc56524';
import { PETAL_PATH, LINES } from './art.js?v=9fc56524';
import { FL, MAP, R } from './shape.js?v=9fc56524';
import { clamp, mix, rng, TAU, DEG } from './m.js?v=9fc56524';
import * as app from './app.js?v=9fc56524';
import { A, sc, kit, cv, goStage, setSide, setTool, setColor, setVal, select, setFocus, reframe, poke, cams, fitCam, sceneOpts, paint, world, extras, STAGES, brushNow, brushById, ctx, inches, sizeS, opac } from './app.js?v=9fc56524';
import { design, colorsOf, KEY, isAuto, pushColors, history, record, beginChange, endChange, undoStep, redoStep, PALETTES, tween } from './state.js?v=9fc56524';
import { GROUPS, ERASERS } from './brushes.js?v=9fc56524';
import { pen } from './input.js?v=9fc56524';
import { hex, rgb, hsv, unhsv, lab, unlab } from './color.js?v=9fc56524';

const ui = $('ui'), over = $('over');
export const acts = {};                                            // filled in by the file, print, share and guide modules
let parts = {}, pop = null, disc = new Disc(232), popDisc = null;
const labelOf = n => ({ A: 'indigo', B: 'peach', C: 'cerise', D: 'sky', E: 'plum', F: 'pink', G: 'yellow' })[n] + ' flower';

/* ---- which controls belong to which stage ---- */
const SETS = { color: ['tl', 'stages', 'colors', 'under'], petal: ['tl', 'tr', 'stages', 'side', 'ramp', 'under'], card: ['tl', 'tr', 'stages', 'side', 'under', 'lens'], paint: ['tl', 'tr', 'stages', 'side', 'under'], done: ['tl', 'stages', 'finish'] };
const ALL = ['tl', 'tr', 'stages', 'side', 'colors', 'ramp', 'under', 'lens', 'finish', 'go', 'skip'];
export function show(list) { for (const n of ALL) $(n)?.classList.toggle('off', !list.includes(n)); }
export const setFor = s => s == 'petal' && A.vw > 760 ? [...SETS.petal, 'lens'] : SETS[s] || [];
export const freeUI = () => show(A.gift ? [] : setFor(A.stage));

export function build() {
  /* top left */
  const tl = el('div', 'bar'); tl.id = 'tl'; const bGal = button('gallery', 'My cards', () => acts.shelf?.()), bHand = button('hand', 'Show me how', () => acts.guide?.()), bKeys = button('keys', 'Keyboard shortcuts', () => document.body.classList.toggle('keys'), 'ib opt'); bGal.dataset.key = '⌘O'; bHand.dataset.key = 'H'; bKeys.dataset.key = 'K';
  if (!matchMedia('(any-hover: hover)').matches) bKeys.classList.add('opt'); tl.append(bGal, bHand, bKeys);
  /* tools */
  const tr = el('div', 'bar'); tr.id = 'tr'; const tool = (id, icon, label, key) => { const b = button(icon, label, () => { if (A.tool == id) togglePop('brushes'); else { closePop(); setTool(id); } }); b.dataset.key = key; b.dataset.tool = id; return b; };
  const chip = el('button', '', '', { id: 'chip', type: 'button', 'aria-label': 'Color' }); chip.dataset.key = 'C'; parts.layersB = button('layers', 'Layers', () => togglePop('layers')); parts.layersB.dataset.key = 'L';
  tr.append(tool('brush', 'brush', 'Brush', 'B'), tool('smudge', 'smudge', 'Smudge', 'S'), tool('erase', 'erase', 'Eraser', 'E'), el('div', 'sep'), parts.layersB, chip); parts.chip = chip; parts.tools = [...tr.querySelectorAll('[data-tool]')];
  chip.addEventListener('pointerdown', e => { const x0 = e.clientX, y0 = e.clientY; let d = null; drag(e, v => { if (!d && Math.hypot(v.clientX - x0, v.clientY - y0) > 9) { d = el('div', 'dropping'); d.style.background = A.col; over.append(d); closePop(); } if (d) { d.style.left = v.clientX + 'px'; d.style.top = v.clientY + 'px'; } }, v => { if (d) { d.remove(); app.dropColor(v.clientX, v.clientY); } else togglePop('color'); }); });
  chip.addEventListener('keydown', e => { if (e.key == 'Enter' || e.key == ' ') { e.preventDefault(); togglePop('color'); } });
  /* sliders */
  const side = el('div'); side.id = 'side'; const dot = el('div', 'off'); dot.id = 'dot'; over.append(dot); parts.dot = dot;
  const peek = (s, y) => { const b = brushNow(), d = Math.max(3, inches(b, s) * screenPPI()), r = side.getBoundingClientRect(); dot.style.cssText = `width:${d}px;height:${d}px;left:${r.right + 26 + d / 2}px;top:${y}px`; dot.classList.remove('off'); };
  parts.size = vslider('Brush size', 'size', v => { brushNow().s[slot()] = v; const r = parts.size.el.getBoundingClientRect(); peek(v, r.top + r.height / 2); ringSize(); }, () => dot.classList.add('off')); parts.size.el.dataset.key = '[ ]';
  parts.opac = vslider('Brush strength', 'opac', v => { brushNow().o[slot()] = Math.max(.02, v); }); parts.opac.el.dataset.key = '1–0';
  const bPick = button('dropper', 'Pick up a color', () => { A.tool == 'pick' ? setTool(parts.before || 'brush') : (parts.before = A.tool, setTool('pick')); }); bPick.dataset.key = 'I'; parts.pick = bPick; const bU = button('undo', 'Undo', undo), bR = button('redo', 'Redo', redo); bU.dataset.key = '⌘Z'; bR.dataset.key = '⇧⌘Z'; parts.undo = bU; parts.redo = bR; side.append(parts.size.el, bPick, parts.opac.el, bU, bR);
  /* stages */
  const st = el('nav', 'bar'); st.id = 'stages'; const names = { color: 'Flower colors', petal: 'Petal drawing', card: 'Card', paint: 'Paint in 3D', done: 'Finish' };
  STAGES.forEach((s, i) => { const b = el('button', 'bead', '', { type: 'button', 'aria-label': names[s] }); b.dataset.stage = s; b.dataset.key = '⇧' + (i + 1); b.addEventListener('click', () => { acts.leaveGuide?.(); goStage(s, { side: A.stage == s ? A.side : 0 }); }); st.append(b); });
  /* next */
  const go = el('button', 'off', svg('next', 34, 2.2), { type: 'button', 'aria-label': 'Next', id: 'go' }), skip = el('div', 'bar off'); skip.id = 'skip'; skip.append(button('skip', 'Skip the tour', () => acts.skip?.())); go.addEventListener('click', () => acts.next?.());
  /* what sits just above the stages: turning the paper, hiding helpers */
  const under = el('div', 'bar'); under.id = 'under';
  parts.flip = button('flip', 'Other side', () => setSide(1 - A.side)); parts.flip.dataset.key = 'F'; parts.turn = button('turn', 'Other side', () => setSide(1 - A.side)); parts.turn.dataset.key = 'F';
  parts.mirror = button('mirror', 'Mirror', () => { A.mirror = !A.mirror; press(parts.mirror, A.mirror); poke(); }); parts.mirror.dataset.key = 'M'; parts.ghost = button('ghost', 'Show where flowers cover', () => { A.ghost = !A.ghost; press(parts.ghost, A.ghost); if (A.stage == 'card' && !A.side) tween(sc, { flowers: A.ghost ? .34 : 0 }, 250); }); parts.ghost.dataset.key = 'G'; press(parts.ghost, true);
  parts.dice = button('dice', 'Surprise colors', shuffle); parts.dice.dataset.key = 'R'; parts.rim = button('rim', 'Petal outline', () => { beginChange(); design.line.on = !design.line.on; endChange({ stage: A.stage }); sync(); poke(); }); parts.rim.dataset.key = 'O';
  parts.frame = button('frame', 'Fit to view', () => reframe()); parts.frame.dataset.key = '0';
  const fold = el('div'); fold.id = 'fold'; const mini = (a, b) => `<svg viewBox="0 0 34 24" width="34" height="24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round"><path d="${a}"/>${b || ''}</svg>`; parts.fold = hslider('Open and close', mini('M9 4h13l3 2v14H9z', '<path d="M9 20l3-2h13"/>'), mini('M2 19 7 9h20l5 10z', '<circle cx="11" cy="8" r="3.4" fill="currentColor"/><circle cx="17" cy="6.500" r="3.4" fill="currentColor"/><circle cx="23" cy="8" r="3.4" fill="currentColor"/>'), v => { A.fold = sc.open = clamp(v * 180, 2, 180); poke(); }); fold.append(parts.fold.el); parts.foldBox = fold;
  under.append(parts.flip, parts.turn, parts.mirror, parts.ghost, parts.dice, parts.rim, fold, parts.frame);
  /* legend beside the loose petal: grey on the left, what it becomes on the right */
  const ramp = el('div', 'bar'); ramp.id = 'ramp'; const g = el('div', 'g', '<b></b>', { role: 'slider', tabindex: 0, 'aria-label': 'Dark to light' }), c = el('div', 'c'), p = el('div', 'p'); g.addEventListener('pointerdown', e => { const b = g.getBoundingClientRect(); closePop(); drag(e, v => setVal(1 - (v.clientY - b.top - 15) / (b.height - 30))); }); g.addEventListener('keydown', e => { const d = { ArrowUp: .05, ArrowDown: -.05 }[e.key]; if (d) { e.preventDefault(); e.stopPropagation(); setVal(A.val + d); } }); g.dataset.key = 'X';
  parts.rampP = {}; for (const [k, i, l] of [['light', 'sun', 'Light color'], ['base', '', 'Main color'], ['shade', 'moon', 'Shading color']]) { const b = el('button', '', i ? svg(i, 17, 2.2) : '', { type: 'button', 'aria-label': l }); b.addEventListener('click', () => { A.part = k; togglePop('part:' + k); }); p.append(b); parts.rampP[k] = b; } ramp.append(g, c, p); parts.ramp = g; parts.rampC = c;
  /* colour panel */
  const col = el('section', 'panel', '', { id: 'colors', 'aria-label': 'Flower colors' }), mn = el('div'); mn.id = 'mini'; const bq = el('div'); bq.id = 'bq'; parts.dots = {}; for (const n of ['F', 'C', 'E', 'B', 'G', 'A', 'D']) { const b = el('button', '', '', { type: 'button', 'aria-label': labelOf(n) }); b.style.left = 50 + SPOTS[n][0] * 28.5 + '%'; b.style.top = 50 + SPOTS[n][1] * 33 + '%'; b.addEventListener('click', () => select([n])); bq.append(b); parts.dots[n] = b; }
  parts.all = button('', 'All flowers', () => select(A.picked.length == 7 ? [A.focus] : [...FL])); parts.all.innerHTML = bouquetSVG(Array(7).fill('currentColor'), 30, .44); parts.all.dataset.key = 'A'; parts.side2 = button('flip', 'Other side of the petals', () => setSide(1 - A.side)); mn.append(parts.all, bq, parts.side2);
  const trio = el('div'); trio.id = 'trio'; parts.trio = {}; for (const [k, i, l] of [['shade', 'moon', 'Shading color'], ['base', '', 'Main color'], ['light', 'sun', 'Light color']]) { const b = el('button', k, (i ? svg(i, 19, 2) : '') + `<span class="un off">${svg('link', 15, 2.4)}</span>`, { type: 'button', 'aria-label': l }); b.addEventListener('click', e => { if (e.target.closest('.un')) return relink(k); A.part = k; sync(); }); trio.append(b); parts.trio[k] = b; }
  const pals = el('div'); pals.id = 'pals'; PALETTES.forEach((q, i) => { const b = el('button', '', bouquetSVG(q, 46), { type: 'button', 'aria-label': 'Color set ' + (i + 1) }); b.addEventListener('click', () => usePalette(q)); pals.append(b); });
  disc.begin = beginChange; disc.on = (h, end) => { paintPart(h, A.part); if (end) endChange({ stage: 'color', side: A.side }); }; col.append(mn, trio, disc.cv, pals);
  /* lens: the finished card, always in the corner while painting flat */
  const lens = el('div', '', '<canvas></canvas>', { id: 'lens', role: 'button', tabindex: 0, 'aria-label': 'See the whole card' }); parts.lens = lens; lens.addEventListener('pointerdown', e => { let m = 0, x = e.clientX, y = e.clientY; drag(e, v => { const dx = v.clientX - x, dy = v.clientY - y; m += Math.abs(dx) + Math.abs(dy); x = v.clientX; y = v.clientY; if (lens.classList.contains('big')) { lensCam.yaw -= dx * .008; lensCam.pitch = clamp(lensCam.pitch - dy * .006, .02, 1.45); poke(); } }, () => { if (m < 8) { lens.classList.toggle('big'); const s = performance.now(), f = () => { poke(); if (performance.now() - s < 600) requestAnimationFrame(f); }; f(); } }); });
  /* finish */
  const fin = el('div'); fin.id = 'finish'; const big = (i, b, l, f) => { const x = el('button', '', svg(i, 48, 1.6) + (b ? `<span class="badge">${svg(b, 21, 2.4)}</span>` : ''), { type: 'button', 'aria-label': l }); x.addEventListener('click', () => f(x)); return x; }; parts.fin = { save: big('save', '', 'Save this card as a file', x => acts.save?.(x)), print: big('print', '', 'Save the pages to print', x => acts.print?.(x)), send: big('loop', '', 'Make a moving picture to send', x => acts.film?.(x)) }; parts.fin.save.dataset.key = '⌘S'; parts.fin.print.dataset.key = '⌘P'; const both = el('div', 'both'), how = button('cut', 'How to cut, fold and glue it', () => acts.steps?.(), 'badge'); both.append(parts.fin.print, how); fin.append(parts.fin.save, both, parts.fin.send);
  const ring = el('div', 'off'); ring.id = 'ring'; over.append(ring); const loupe = el('div', 'off'); loupe.id = 'loupe'; over.append(loupe);
  ui.append(tl, tr, side, st, under, ramp, col, lens, fin, go, skip); show([]);
  hooks(); thumbs(); history.on(); onKeys(); extras.push(drawLens);
}

/* ---- keeping controls in step with the design ---- */
const slot = () => ctx() + (A.tool == 'erase' ? 'E' : '');
export const screenPPI = () => A.stage == 'petal' ? app.sheetRest().s : world.view.ppi / A.k;
export function sync() {
  if (!parts.chip) return; const t = A.tool; for (const b of parts.tools) press(b, b.dataset.tool == t); press(parts.pick, t == 'pick'); parts.chip.style.background = A.col; parts.chip.classList.toggle('off', A.stage == 'petal'); parts.chip.style.display = A.stage == 'petal' ? 'none' : ''; parts.tools[1].style.display = A.stage == 'paint' ? 'none' : '';
  if (t != 'pick') { parts.size.set(sizeS()); parts.opac.set(opac()); }
  parts.ramp.style.setProperty('--v', A.val); const f = colorsOf(A.focus, A.side); parts.rampC.style.background = `linear-gradient(${f.light} 4%, ${f.base} 50%, ${f.shade} 96%)`; for (const k in parts.rampP) { parts.rampP[k].style.background = f[k]; parts.rampP[k].style.color = onDark(f[k]); press(parts.rampP[k], pop?.kind == 'part:' + k); }
  for (const n of FL) { const b = parts.dots[n]; b.style.background = colorsOf(n, A.side).base; b.classList.toggle('on', A.picked.includes(n)); } press(parts.all, A.picked.length == 7); press(parts.side2, A.side == 1);
  for (const k in parts.trio) { const b = parts.trio[k], c = f[k]; b.style.background = c; b.style.color = onDark(c); b.classList.toggle('on', A.part == k); b.querySelector('.un').classList.toggle('off', isAuto(A.focus, A.side, k) || (k == 'base' && !A.side)); }
  const show_ = (b, v) => b.style.display = v ? '' : 'none', s = A.stage; show_(parts.flip, s == 'petal'); show_(parts.turn, s == 'card'); show_(parts.mirror, s == 'petal'); show_(parts.ghost, s == 'card' && !A.side); show_(parts.dice, s == 'color'); show_(parts.rim, s == 'color'); show_(parts.foldBox, s == 'paint'); show_(parts.frame, s == 'card' || s == 'paint' || s == 'petal'); press(parts.flip, A.side == 1); press(parts.turn, A.side == 1); parts.rim.innerHTML = svg(design.line.on ? 'rim' : 'norim'); if (s == 'paint') parts.fold.set((A.fold ?? 180) / 180);
  if (!disc.busy) disc.set(f[A.part]); for (const b of $('stages').children) { b.classList.toggle('on', b.dataset.stage == s); b.setAttribute('aria-current', b.dataset.stage == s ? 'step' : 'false'); } if (popDisc && pop) popDisc.sync?.();
}
export function paintPart(h, part, names = A.picked, side = A.side) { disc.busy = true; for (const n of names) design.f[n][KEY[side][part]] = h; pushColors(names); sync(); disc.busy = false; poke(); thumbsSoon(); }
function relink(part) { beginChange(); for (const n of A.picked) design.f[n][KEY[A.side][part]] = null; pushColors(A.picked); endChange({ stage: 'color', side: A.side }); sync(); poke(); thumbsSoon(); }
export async function usePalette(q, step = 55) { beginChange(); const from = FL.map(n => design.f[n].base); FL.forEach((n, i) => { design.f[n] = { base: q[i] }; }); const t = { v: 0 }; const f = () => { FL.forEach((n, i) => { const k = clamp(t.v * 2 - i * .14); const c = hex(rgb(from[i]).map((x, j) => mix(x, rgb(q[i])[j], k))), keep = design.f[n].base; design.f[n].base = c; pushColors([n]); design.f[n].base = keep; }); poke(); }; app.ticks.add(f); await tween(t, { v: 1 }, 520); app.ticks.delete(f); pushColors(); endChange({ stage: 'color' }); sync(); thumbsSoon(); }
function shuffle() { // related hues, varied lightness: always sits well together
  const r = Math.random, h = r() * TAU, span = [1.1, 1.9, 2.6][Math.floor(r() * 3)], q = FL.map((_, i) => { const a = h + (r() - .5) * span + (i == 6 && r() < .5 ? 2.4 : 0), L = [.56, .82, .62, .76, .52, .8, .92][(i + Math.floor(r() * 2)) % 7] + (r() - .5) * .06, C = (L > .88 ? .05 : L > .78 ? .09 : .14) * (.75 + r() * .4); return hex(unlab([L, Math.cos(a) * C, Math.sin(a) * C])); }); usePalette(q); }
export function undo() { app.finishStroke(true); undoStep(); } export function redo() { app.finishStroke(true); redoStep(); }

function hooks() {
  history.on = () => { parts.undo.disabled = !history.past.length; parts.redo.disabled = !history.next.length; acts.changed?.(); };
  history.reveal = w => { if (!w || A.guided) return; if (w.stage && w.stage != A.stage && !(A.stage == 'paint' && w.stage == 'color') && !(w.stage == 'paint' && A.stage == 'color')) goStage(w.stage, { side: w.side || 0 }); else if (w.side != null && w.side != A.side && A.stage != 'paint' && A.stage == w.stage) setSide(w.side); };
  history.redraw = () => { sync(); thumbsSoon(); poke(); };
  Object.assign(A.hooks, {
    stage(n, prev) { closePop(); $('ring').classList.add('off'); cv.classList.remove('paint'); if (A.tool == 'pick') A.tool = parts.before || 'brush'; $('lens').classList.remove('big'); if (n == 'color') { A.part = 'base'; if (!A.guided) select(A.picked, true); } if (!A.guided) freeUI(); layout(); sync(); acts.stage?.(n, prev); },
    tool() { sync(); ringSize(); }, color() { sync(); }, pick() { sync(); acts.did?.('pick'); }, side() { closePop(); sync(); acts.did?.('side'); }, focus() { sync(); }, layout, undo, redo,
    paint(c) { thumbsSoon(); acts.changed?.(); if (!c.demo) acts.did?.('paint'); }, any() { if (pop) { closePop(); return true; } if ($('lens').classList.contains('big')) { $('lens').classList.remove('big'); return true; } acts.touched?.(); return false; },
    hide() { document.body.classList.toggle('zen'); }, hover, loupe(o) { const l = $('loupe'); l.classList.toggle('off', !o); if (o) { l.style.left = o.x + 'px'; l.style.top = o.y - 6 + 'px'; l.style.borderColor = o.col || hex([o.val, o.val, o.val]); } },
  });
  paint.setOnChange(() => { thumbsSoon(); });
}
function layout() { const u = $('under'); if (!u) return; if (A.stage == 'petal') { const c = app.wide() ? (86 + A.vw * .47) / 2 : A.vw / 2; u.style.left = (app.wide() ? c + 104 : Math.max(A.vw > 560 ? 246 : 92, c - 150)) + 'px'; $('ramp').style.cssText = app.wide() ? `left:${app.rampX()}px;top:50%;translate:0 -50%` : `right:8px;bottom:${96}px`; } else u.style.left = '50%'; ringSize(); }

/* ---- brush outline under the pointer ---- */
let rs = 0; function ringSize() { rs = Math.max(4, app.sizeIn?.() * screenPPI() || 0); const r = $('ring'); if (r) { r.style.width = r.style.height = rs + 'px'; } }
function hover(x, y, type) {
  const r = $('ring'), s = A.stage; let on = false; if (x >= 0 && type && type != 'touch' && !app.getMode() && A.tool != 'pick' && !app.space) { if (s == 'petal') on = app.petalDist(...app.toPetal(x, y)) < .3; else if (s == 'card') on = true; else if (s == 'paint') on = app.drawing() || !!world.pick(world.view, x * A.k, (A.vh - y) * A.k); }
  r.classList.toggle('off', !on); cv.classList.toggle('paint', on && rs > 7); if (on) { ringSize(); r.style.transform = `translate(${x}px,${y}px)`; }
}

/* ---- small pictures ---- */
let tt = 0; export function thumbsSoon() { clearTimeout(tt); tt = setTimeout(thumbs, 180); }
export function petalThumb(c, side = 0, paperC = '#cfc9c3') { const k = 2, g = c.getContext('2d'), h = c.height, s = h / 1.08; g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, c.width, h); g.translate(c.width / 2, s * 1.04); g.scale(s, s); const p = new Path2D(PETAL_PATH); g.save(); g.clip(p); g.fillStyle = paperC; g.fillRect(-1, -1.1, 2, 2); const m = paint.readMip(side ? 'petalB' : 'petalF', 4); if (m) { const o = el('canvas'); o.width = m.w; o.height = m.h; const q = o.getContext('2d'), d = q.createImageData(m.w, m.h); for (let y = 0; y < m.h; y++) for (let x = 0; x < m.w; x++) { const i = ((m.h - 1 - y) * m.w + x) * 4, j = (y * m.w + x) * 4, a = m.px[i + 3]; if (a) { const v = m.px[i] / a; d.data[j] = 33 + v * 222; d.data[j + 1] = 27 + v * 228; d.data[j + 2] = 43 + v * 212; d.data[j + 3] = a; } } q.putImageData(d, 0, 0); g.drawImage(o, MAP.x0 / R, -MAP.y1 / R, MAP.w / R, MAP.h / R); } g.restore(); }
export function cardThumb(c, side = 0) { const g = c.getContext('2d'), w = c.width, h = c.height; g.fillStyle = side ? design.paperOut : design.paperIn; g.fillRect(0, 0, w, h); const m = paint.readMip(side ? 'cardOut' : 'cardIn', 4); if (m) { const o = el('canvas'); o.width = m.w; o.height = m.h; const q = o.getContext('2d'), d = q.createImageData(m.w, m.h); for (let y = 0; y < m.h; y++) for (let x = 0; x < m.w; x++) { const i = ((m.h - 1 - y) * m.w + x) * 4, j = (y * m.w + x) * 4, a = m.px[i + 3]; if (a) { for (let q2 = 0; q2 < 3; q2++) d.data[j + q2] = m.px[i + q2] * 255 / a; d.data[j + 3] = a; } } q.putImageData(d, 0, 0); g.drawImage(o, 0, 0, w, h); } g.fillStyle = 'rgba(60,40,90,.16)'; g.fillRect(w / 2 - 1, 0, 2, h); }
export function thumbs() {
  const b = $('stages')?.children; if (!b) return; const base = FL.map(n => colorsOf(n).base); b[0].innerHTML = bouquetSVG(base, 40);
  if (!b[1].firstChild) { const c = el('canvas'); c.width = 60; c.height = 84; c.style.cssText = 'width:27px;height:38px'; b[1].append(c); const d = el('canvas', 'cardmini'); d.width = 84; d.height = 42; b[2].append(d); b[4].innerHTML = `<svg viewBox="0 0 44 34" width="42" height="32"><path d="M3 11 22 2l19 9v19a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z" fill="#b7a4da"/><path d="M3 11.500 22 23l19-11.500V30a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z" fill="#e3d8f5"/><path d="M3 31 18.500 20.700M41 31 25.500 20.700" stroke="#a793cd" stroke-width="1.600" fill="none"/><path d="M22 17.500c-3.600-2.700-5-4.600-5-6.700a2.700 2.700 0 0 1 5-1.500 2.700 2.700 0 0 1 5 1.500c0 2.100-1.400 4-5 6.700z" fill="#ee5f96"/></svg>`; }
  petalThumb(b[1].firstChild); cardThumb(b[2].firstChild); const c = n => base[FL.indexOf(n)];
  b[3].innerHTML = `<svg viewBox="0 0 50 38" width="46" height="35"><path d="M8 30 13 19h24l5 11z" fill="${design.paperIn}"/>${[['F', 20, 14], ['C', 30, 14], ['G', 14.500, 18.500], ['A', 35.500, 18.500], ['D', 25, 17], ['E', 20, 23], ['B', 30, 23]].map(([n, x, y]) => `<circle cx="${x}" cy="${y}" r="5.200" fill="${c(n)}"/>`).join('')}<path d="M3.500 25.500C4 33 14 36.500 25 36.500S46 33 46.500 25.500M43 29l3.500-4 3 4.300" fill="none" stroke="#b3a5cc" stroke-width="1.900" stroke-linecap="round" stroke-linejoin="round"/></svg>`;
  poke();
}

/* ---- the lens ---- */
export const lensCam = { yaw: -.3, pitch: .72 }; let lensT = 0;
function drawLens() {
  const l = parts.lens; if ((A.stage != 'card' && A.stage != 'petal') || l.classList.contains('off') || app.getMode()) return; const now = performance.now(); if (app.drawing() && now - lensT < 110) return; lensT = now; const r = l.getBoundingClientRect(), k = A.k, w = Math.min(cv.width, Math.round(r.width * k)), h = Math.min(cv.height, Math.round(r.height * k)), c = l.firstChild; if (w < 8) return; if (c.width != w || c.height != h) { c.width = w; c.height = h; }
  const out = A.stage == 'card' && A.side, asp = w / h, cam = { t: out ? [1.75, 0, .2] : [0, 0, .55], h: (out ? 4.9 : Math.max(5.4, 7.6 / asp)), fov: 26 * DEG, yaw: lensCam.yaw, pitch: lensCam.pitch, roll: 0, ox: 0, oy: 0 }, q = world.G.q, p = world.G.p; world.G.q = [0, 0, 0, 1]; world.G.p = [0, 0, 0];
  app.withPose(out ? 1 : 180, () => { const v = world.makeView(cam, w, h), live = app.liveNow(); world.drawScene(v, sceneOpts({ flowers: 1, card: 1, live: live?.mode == 3 ? null : live }), 0, 0); }); c.getContext('2d').drawImage(cv, 0, cv.height - h, w, h, 0, 0, w, h); world.G.q = q; world.G.p = p;
}

/* ---- popovers ---- */
export function closePop() { if (!pop) return; pop.el.remove(); pop.done?.(); pop = null; popDisc = null; sync(); }
export function togglePop(kind) {
  if (pop?.kind == kind) return closePop(); closePop(); const p = el('div', 'pop'); pop = { kind, el: p }; if (kind == 'brushes') brushList(p); else if (kind == 'tune') tuner(p); else if (kind == 'layers') layerList(p); else if (kind == 'color') colorPop(p, () => A.col, (h, end) => { setColor(h); }); else if (kind.startsWith('part:')) { const part = kind.slice(5); colorPop(p, () => colorsOf(A.focus, A.side)[part], (h, end) => { beginChange(); paintPart(h, part, [A.focus]); if (end) endChange({ stage: 'petal', side: A.side }); }, () => { if (part == 'base' && !A.side) return; beginChange(); design.f[A.focus][KEY[A.side][part]] = null; pushColors([A.focus]); endChange({ stage: 'petal', side: A.side }); sync(); poke(); }); }
  ui.append(p); if (kind.startsWith('part:')) { const r = $('ramp').getBoundingClientRect(), w = 264; p.style.right = 'auto'; p.style.left = Math.max(10, r.left - w - 12) + 'px'; p.style.top = Math.max(64, Math.min(A.vh - p.offsetHeight - 90, r.top - 10)) + 'px'; } sync(); return p;
}
export const popKind = () => pop?.kind;
const slotName = () => A.tool == 'erase' ? 'erase' : 'brush';
function brushList(p) {
  p.classList.add('brushes'); if (A.tool == 'smudge' || A.tool == 'pick') { A.tool = 'brush'; sync(); } let lastG = ''; const now = kit.cur[ctx()][slotName()];
  for (const g of GROUPS) for (const b of kit.list.filter(x => x.group == g)) { if (lastG && lastG != g) p.append(el('hr')); lastG = g; const r = el('div', 'br' + (b.id == now ? ' on' : ''), '', { role: 'button', tabindex: 0, 'aria-label': b.id + ' brush' }), c = el('canvas'); c.width = 372; c.height = 104; r.append(c, button('tune', 'Brush settings', e => { e.stopPropagation(); togglePop('tune'); }));
    r.addEventListener('click', () => { if (kit.cur[ctx()][slotName()] == b.id) return closePop(); kit.cur[ctx()][slotName()] = b.id; for (const x of p.querySelectorAll('.br')) x.classList.toggle('on', x == r); sync(); ringSize(); acts.did?.('brush'); }); p.append(r); c.dataset.b = b.id; }
  const add = el('button', 'add', svg('plus', 26, 2.2), { type: 'button', 'aria-label': 'Bring in Photoshop brushes' }); add.addEventListener('click', () => acts.importBrush?.()); p.append(add);
  const cs = [...p.querySelectorAll('canvas')]; let i = 0; const step = () => { if (!p.isConnected) return; for (let n = 0; n < 3 && i < cs.length; n++, i++) drawSample(cs[i], brushById(cs[i].dataset.b)); if (i < cs.length) requestAnimationFrame(step); }; requestAnimationFrame(() => { step(); p.querySelector('.on')?.scrollIntoView({ block: 'center' }); });
}
export function drawSample(c, b, pts) { const ppi = 190, size = b.group == 'mark' || b.group == 'mine' ? .34 : clamp(b.size * 1.5, .045, .3); c.getContext('2d').putImageData(paint.preview(b, c.width, c.height, { size, ppi, color: b.wet || b.blend == 'multiply' ? [.82, .74, 1] : [.96, .93, 1], pts }), 0, 0); }
const ends = { // little before/after pictures for brush settings
  s: (a, x = '') => `<svg viewBox="0 0 38 24" width="38" height="24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round">${a}</svg>`,
};
const E = ends.s, dots = (l, r = 2) => l.map(([x, y, q]) => `<circle cx="${x}" cy="${y}" r="${q || r}" fill="currentColor" stroke="none"/>`).join('');
const SETTINGS = [
  ['stream', 'Smoothing', E('<path d="M4 14c2-6 3 4 5-1s3 5 5 0 3 4 5-1 3 5 5 0 3 3 5-1 3 2 5-1"/>'), E('<path d="M4 16c8-12 20-8 30-6"/>'), b => b.stream, (b, v) => b.stream = v * .96],
  ['pSize', 'Pressure changes size', E('<path d="M5 12h28" stroke-width="6"/>'), E('<path d="M4 12.200 33 5.500q3 6.500 0 13z" fill="currentColor" stroke-width="1"/>'), b => b.pSize, (b, v) => b.pSize = v],
  ['pFlow', 'Pressure changes strength', E('<path d="M5 12h28" stroke-width="8"/>'), E('<path d="M5 12h6" stroke-width="8" opacity=".25" stroke-linecap="butt"/><path d="M12 12h7" stroke-width="8" opacity=".5" stroke-linecap="butt"/><path d="M20 12h13" stroke-width="8" stroke-linecap="butt"/>'), b => b.pFlow, (b, v) => b.pFlow = v],
  ['hard', 'Edge', E('<circle cx="19" cy="12" r="10" fill="currentColor" stroke="none" opacity=".2"/><circle cx="19" cy="12" r="6.500" fill="currentColor" stroke="none" opacity=".4"/><circle cx="19" cy="12" r="3" fill="currentColor" stroke="none"/>'), E('<circle cx="19" cy="12" r="8.500" fill="currentColor" stroke="none"/>'), b => b.hard, (b, v) => b.hard = v],
  ['spacing', 'Spacing', E('<path d="M6 12h26" stroke-width="7"/>'), E(dots([[7, 12], [19, 12], [31, 12]], 3.600)), b => Math.sqrt(clamp((b.spacing - .01) / 1.6)), (b, v) => b.spacing = .01 + v * v * 1.6],
  ['scatter', 'Scatter', E(dots([[6, 12], [13, 12], [19, 12], [25, 12], [32, 12]], 2.600)), E(dots([[6, 6], [12, 17], [19, 9], [26, 19], [32, 7]], 2.600)), b => Math.sqrt(clamp(b.scatter / 2)), (b, v) => b.scatter = v * v * 2],
  ['tooth', 'Paper grain', E('<rect x="6" y="6" width="26" height="12" rx="3" fill="currentColor" stroke="none"/>'), E(dots([[8, 8], [12, 14], [15, 7], [18, 16], [20, 10], [24, 14], [26, 7], [30, 12], [9, 17], [31, 17], [23, 18], [13, 10]], 1.700)), b => b.tooth, (b, v) => b.tooth = v],
  ['wet', 'Wet edge', E('<path d="M8 12c0-5 6-7 12-6s11 2 10 7-7 6-12 5-10-1-10-6z" fill="currentColor" stroke="none" opacity=".6"/>'), E('<path d="M8 12c0-5 6-7 12-6s11 2 10 7-7 6-12 5-10-1-10-6z" fill="currentColor" fill-opacity=".25"/>'), b => b.wet, (b, v) => { b.wet = v; }],
  ['round', 'Tip shape', E('<circle cx="19" cy="12" r="7.500" fill="currentColor" stroke="none"/>'), E('<ellipse cx="19" cy="12" rx="10" ry="2.600" fill="currentColor" stroke="none" transform="rotate(-38 19 12)"/>'), b => 1 - (b.round - .12) / .88, (b, v) => { b.round = 1 - v * .88; if (v > .02 && !b.follow && !b.azimuth && !b.angle) b.angle = 42; }],
  ['tilt', 'Tilt for shading', E('<path d="M19 4v13M16.500 17h5L19 21z" fill="currentColor"/>'), E('<path d="M31 5 14 16.500M12 14l3 4.500-7 2z" fill="currentColor"/>'), b => clamp(b.tiltSize / 7), (b, v) => { b.tiltSize = v * 7; b.tiltFade = v * .65; }],
];
function tuner(p) {
  p.classList.add('tune'); const b = brushNow(A.tool == 'smudge' ? 'brush' : A.tool), pad = el('canvas', 'pad'); pad.width = 552; pad.height = 200; const top = el('div', 'row'); top.append(button('prev', 'Back to brushes', () => { closePop(); togglePop('brushes'); }), button('again', 'Back to how it was', () => { const o = kit.first?.[b.id]; if (o) Object.assign(b, o); closePop(); togglePop('tune'); })); if (b.group == 'mine') top.append(button('trash', 'Remove this brush', () => { kit.list.splice(kit.list.indexOf(b), 1); for (const c in kit.cur) for (const t in kit.cur[c]) if (kit.cur[c][t] == b.id) kit.cur[c][t] = 'pencil'; closePop(); togglePop('brushes'); acts.brushes?.(); })); p.append(top, pad);
  kit.first ||= {}; kit.first[b.id] ||= JSON.parse(JSON.stringify({ ...b, s: undefined, o: undefined })); const ink = [.27, .18, .42], draw = pts => pad.getContext('2d').putImageData(paint.preview(b, 552, 200, { size: clamp(inches(b, sizeS(b)), .03, .5), ppi: 200, color: ink, pts }), 0, 0); draw();
  let pts = null; pad.addEventListener('pointerdown', e => { const r = pad.getBoundingClientRect(); pts = []; const at = v => { const p = v.pointerType == 'pen' ? Math.pow(Math.max(v.pressure, .001), pen.curve) : .5; pts.push({ x: (v.clientX - r.left) * 2, y: (r.bottom - v.clientY) * 2, p, tilt: 0, az: 0, t: v.timeStamp }); }; let q = 0; drag(e, v => { (v.getCoalescedEvents?.().length ? v.getCoalescedEvents() : [v]).forEach(at); if (!q) q = requestAnimationFrame(() => { q = 0; draw(pts); }); }); });
  for (const [k, l, a, z, get, set] of SETTINGS) { const h = hslider(l, a, z, v => { set(b, v); draw(); ringSize(); }, () => acts.brushes?.()); h.set(get(b)); p.append(h.el); }
  p.append(el('hr', '', '', { style: 'width:100%;border:0;height:1px;background:var(--line);margin:2px 0' })); const f = hslider('Light hand or heavy hand', svg('feather', 24), svg('weight', 24), v => { pen.curve = mix(.38, 1.9, v); }, () => acts.brushes?.()); f.set((pen.curve - .38) / 1.52); p.append(f.el);
}
function colorPop(p, get, set, auto) {
  p.classList.add('cpop'); const d = new Disc(236); d.set(get()); d.on = (h, end) => { d.own = true; set(h, end); d.own = false; }; popDisc = { sync() { if (!d.own) d.set(get()); } }; const rows = el('div', 'sw'), add = c => { const b = el('button', '', '', { type: 'button', 'aria-label': c }); b.style.background = c; b.addEventListener('click', () => { d.set(c); set(c, true); }); rows.append(b); };
  const seen = new Set(); for (const c of [...FL.map(n => colorsOf(n).base), ...FL.map(n => colorsOf(n).shade), ...FL.map(n => colorsOf(n).light), ...A.recent, '#ffffff', '#2d2340']) if (!seen.has(c)) { seen.add(c); add(c); } p.append(d.cv, rows); if (auto) { const b = button('link', 'Pick for me', () => { auto(); d.set(get()); }); p.append(b); }
}
function layerList(p) {
  p.classList.add('layers'); const row = (pic, key, ids, more) => { const l = el('div', 'l'), q = el('div', 'pic'); q.append(pic); const eye = button(sc[key] > .5 ? 'eye' : 'eyeoff', 'Show or hide', () => { sc[key] = sc[key] > .5 ? 0 : 1; eye.innerHTML = svg(sc[key] > .5 ? 'eye' : 'eyeoff'); poke(); }), bin = button('trash', 'Clear', () => { app.finishStroke(true); const list = ids.map(i => paint.wipe(i)).filter(Boolean); if (list.length) record({ kind: 'px', list, where: { stage: A.stage, side: A.side } }); acts.changed?.(); closePop(); togglePop('layers'); }); bin.disabled = ids.every(paint.isEmpty); l.append(q, eye); if (more) l.append(more); l.append(bin); p.append(l); };
  const c1 = el('canvas'); c1.width = 124; c1.height = 92; c1.style.cssText = 'width:62px;height:46px'; const base = FL.map(n => colorsOf(n).base), i = document.createElement('div'); i.innerHTML = bouquetSVG(base.map(() => '#6b5c88'), 46).replace('</svg>', '<path d="M-1.200.400C-.6-.9.2 1 .6-.1S1.200-.4 1.300-.6" fill="none" stroke="#ff8fb8" stroke-width=".34" stroke-linecap="round"/></svg>'); row(i, 'top', ['topF', 'topB', 'topIn', 'topOut']);
  const c2 = el('canvas'); c2.width = 66; c2.height = 92; c2.style.cssText = 'width:33px;height:46px'; petalThumb(c2, A.stage == 'petal' ? A.side : 0); const lines = button('', 'Default lines', () => { app.finishStroke(true); const l = [paint.wipe('petalF')].filter(Boolean); acts.defaultLines?.(l); closePop(); togglePop('layers'); }); lines.innerHTML = petalSVG('none', 25, `<path d="${PETAL_PATH}" fill="none" stroke="currentColor" stroke-width=".07"/><path d="${LINES}" stroke="currentColor" stroke-width=".05" stroke-linecap="round"/>`); row(c2, 'map', A.stage == 'petal' ? [A.side ? 'petalB' : 'petalF'] : ['petalF', 'petalB'], lines);
  const c3 = el('canvas'); c3.width = 112; c3.height = 56; c3.style.cssText = 'width:56px;height:28px;border-radius:3px'; cardThumb(c3, A.stage == 'card' ? A.side : 0); row(c3, 'art', A.stage == 'card' ? [A.side ? 'cardOut' : 'cardIn'] : ['cardIn', 'cardOut']);
}

/* ---- keyboard ---- */
function onKeys() {
  const mac = /Mac|iP/.test(navigator.platform); if (!mac) for (const b of ui.querySelectorAll('[data-key*="⌘"]')) b.dataset.key = b.dataset.key.replace('⇧⌘', '^⇧').replace('⌘', '^');
  addEventListener('keydown', e => {
    const m = e.metaKey || e.ctrlKey, k = e.key.toLowerCase(), t = e.target; if (/INPUT|TEXTAREA/.test(t.tagName)) return; const paintable = ['petal', 'card', 'paint'].includes(A.stage) && !app.getMode(); let ok = true;
    if (m) { if (k == 'z') e.shiftKey ? redo() : undo(); else if (k == 'y') redo(); else if (k == 's') acts.save?.(); else if (k == 'o') acts.open?.(); else if (k == 'p') acts.print?.(); else if (k == '=' || k == '+') zoomKey(1.25); else if (k == '-') zoomKey(.8); else if (k == '0') reframe(); else ok = false; if (ok) e.preventDefault(); return; }
    if (k == ' ') { if (t.tagName == 'BUTTON') return; app.setSpace(true); e.preventDefault(); return; }
    if (e.shiftKey && /^Digit[1-5]$/.test(e.code)) { acts.leaveGuide?.(); goStage(STAGES[+e.code[5] - 1]); e.preventDefault(); return; }
    if (acts.key?.(e)) { e.preventDefault(); return; }
    const size = d => { const b = brushNow(), s = clamp(sizeS() + d); b.s[slot()] = s; sync(); ringSize(); };
    if (k == 'b' && paintable) A.tool == 'brush' && e.repeat == false ? togglePop('brushes') : setTool('brush'); else if (k == 'e' && paintable) setTool('erase'); else if (k == 's' && paintable && A.stage != 'paint') setTool('smudge'); else if (k == 'i' && paintable) parts.pick.click();
    else if (k == '[' && paintable) size(-.04); else if (k == ']' && paintable) size(.04); else if (k == '{' && paintable) { const b = brushNow(); b.hard = clamp(b.hard - .1); } else if (k == '}' && paintable) { const b = brushNow(); b.hard = clamp(b.hard + .1); }
    else if (/^[0-9]$/.test(k) && paintable) { brushNow().o[slot()] = k == '0' ? 1 : +k / 10; sync(); }
    else if (k == 'x') { if (A.stage == 'petal') setVal(A.val > .5 ? 0 : 1); else if (A.recent[1]) setColor(A.recent[0] == A.col ? A.recent[1] : A.recent[0]); } else if (k == 'd' && A.stage == 'petal') setVal(0);
    else if (k == 'f' && ['color', 'petal', 'card'].includes(A.stage)) setSide(1 - A.side); else if (k == 'm' && A.stage == 'petal') parts.mirror.click(); else if (k == 'g' && A.stage == 'card') parts.ghost.click(); else if (k == 'a' && A.stage == 'color') parts.all.click(); else if (k == 'r' && A.stage == 'color') shuffle(); else if (k == 'o' && A.stage == 'color') parts.rim.click();
    else if (k == 'c' && paintable && A.stage != 'petal') togglePop('color'); else if (k == 'l' && paintable) togglePop('layers'); else if (k == 'h') acts.guide?.(); else if (k == 'k' || k == '?') document.body.classList.toggle('keys');
    else if (k == 'tab' && !e.shiftKey && (t == document.body || t == cv)) document.body.classList.toggle('zen'); else if (k == 'escape') { if (pop) closePop(); else if (document.body.classList.contains('keys')) document.body.classList.remove('keys'); else if (document.body.classList.contains('zen')) document.body.classList.remove('zen'); else acts.esc?.(); }
    else if (k == ',' || k == '.') { const i = STAGES.indexOf(A.stage) + (k == '.' ? 1 : -1); if (STAGES[i]) { acts.leaveGuide?.(); goStage(STAGES[i]); } } else if (k == '=' || k == '+') zoomKey(1.25); else if (k == '-') zoomKey(.8); else ok = false;
    if (ok) e.preventDefault();
  });
  addEventListener('keyup', e => { if (e.key == ' ') app.setSpace(false); }); addEventListener('blur', () => app.setSpace(false));
}
const zoomKey = f => app.zoomView(f);
export { parts, disc };
