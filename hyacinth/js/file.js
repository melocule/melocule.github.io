// Keeping cards: one file that is both a picture of the card and the whole painting, and a shelf in this browser.
import { deflate, inflate, crc32 } from './zip.js?v=9fc56524';
import * as paint from './paint.js?v=9fc56524';
import { SPEC, isEmpty } from './paint.js?v=9fc56524';
import * as world from './world.js?v=9fc56524';
import { A, G, sceneOpts, withPose, poke, finishStroke, drawing, goStage, select } from './app.js?v=9fc56524';
import * as app from './app.js?v=9fc56524';
import { design, setDesign, blankDesign, tidyDesign, pushColors, clearHistory, history } from './state.js?v=9fc56524';
import { Q, DEG } from './m.js?v=9fc56524';
import { $, el, button } from './ui.js?v=9fc56524';
import { svg } from './icons.js?v=9fc56524';
import { acts, closePop, sync, thumbsSoon } from './studio.js?v=9fc56524';
import { defaultLines } from './lines.js?v=9fc56524';
import { saveFile, shareSheet } from './host.js?v=9fc56524';

const LAYERS = Object.keys(SPEC), T = 256, breathe = () => new Promise(r => setTimeout(r)), enc = new TextEncoder(), dec = new TextDecoder(), MAGIC = 'HYACCARD';
const join = l => { const o = new Uint8Array(l.reduce((n, x) => n + x.length, 0)); let p = 0; for (const x of l) { o.set(x, p); p += x.length; } return o; };

/* ---- one painted layer <-> a few small bytes: only squares with paint in them, squeezed ---- */
export async function shrink(id) {
  const d = await paint.readSoon(id); if (!d) return null; const { w, h } = SPEC[id], ch = id.startsWith('petal') ? [0, 3] : [0, 1, 2, 3], tiles = [], parts = []; let n = 0;
  for (let ty = 0; ty * T < h; ty++) for (let tx = 0; tx * T < w; tx++) {
    const x0 = tx * T, y0 = ty * T, tw = Math.min(T, w - x0), th = Math.min(T, h - y0); let any = false; for (let y = 0; y < th && !any; y++) for (let i = ((y0 + y) * w + x0) * 4 + 3, e = i + tw * 4; i < e; i += 4) if (d[i]) { any = true; break; }
    if (!any) continue; const p = new Uint8Array(tw * th * ch.length); let o = 0; for (const c of ch) for (let y = 0; y < th; y++) { let v = 0; for (let i = ((y0 + y) * w + x0) * 4 + c, e = i + tw * 4; i < e; i += 4) { p[o++] = d[i] - v; v = d[i]; } } tiles.push(ty * 64 + tx); parts.push(p); if (++n % 6 == 0) await breathe();
  }
  if (!tiles.length) return null; const raw = join(parts), z = await deflate(raw); return { id, w, h, c: ch.length, tiles, z: z ? 1 : 0, data: z || raw };
}
export async function grow(l) { // back to pixels
  const { w, h } = l, p = l.z ? await inflate(l.data) : l.data, d = new Uint8Array(w * h * 4), ch = l.c == 2 ? [0, 3] : [0, 1, 2, 3]; let o = 0;
  for (const k of l.tiles) { const x0 = k % 64 * T, y0 = Math.floor(k / 64) * T, tw = Math.min(T, w - x0), th = Math.min(T, h - y0); for (const c of ch) for (let y = 0; y < th; y++) { let v = 0; for (let i = ((y0 + y) * w + x0) * 4 + c, e = i + tw * 4; i < e; i += 4) { v = v + p[o++] & 255; d[i] = v; if (l.c == 2 && !c) d[i + 1] = d[i + 2] = v; } } }
  return d;
}

/* ---- the whole card as bytes ---- */
export async function pack() {
  finishStroke(true); const list = []; for (const id of LAYERS) { const l = await shrink(id); if (l) list.push(l); }
  const head = enc.encode(JSON.stringify({ v: 1, design, layers: list.map(({ data, ...r }) => ({ ...r, n: data.length })) })), len = new Uint8Array(4); new DataView(len.buffer).setUint32(0, head.length); return join([enc.encode(MAGIC), len, head, ...list.map(l => l.data)]);
}
export function unpack(b) { // -> {design, layers:[...]}
  if (dec.decode(b.subarray(0, 8)) != MAGIC) throw new Error('not a card'); const n = new DataView(b.buffer, b.byteOffset).getUint32(8), h = JSON.parse(dec.decode(b.subarray(12, 12 + n))); let p = 12 + n; for (const l of h.layers) { l.data = b.subarray(p, p + l.n); p += l.n; } return h;
}
export async function wear({ design: d, layers = [] }) { // put a design on the table
  finishStroke(true); clearHistory(); setDesign(tidyDesign(d)); pushColors();
  for (const id of LAYERS) { const l = layers.find(x => x.id == id); if (l) paint.writeLayer(id, l.px || await grow(l), false, l.w, l.h); else paint.dropLayer(id); } sync(); thumbsSoon(); poke(3);
}

/* ---- a picture of the open card ---- */
export function portrait(w, h, { open = 180, table = 1 } = {}) {
  const q = G.q, p = G.p, asp = w / h, shut = open < 90; G.q = Q.id(); G.p = [0, 0, 0]; let c; const cam = { t: shut ? [1.75, 0, .1] : [0, 0, .42], h: shut ? 4.7 : Math.max(5.7, 7.9 / asp), fov: 26 * DEG, yaw: shut ? -.22 : 0, pitch: .5, roll: 0, ox: 0, oy: 0 };
  withPose(open, () => { world.look.ext = 5.4; c = world.snapshot(w, h, cam, sceneOpts({ flowers: 1, card: 1, sel: [0, 0, 0, 0, 0, 0, 0], dim: 0, tpl: 0, live: null, table, map: 1, art: 1, top: 1, shade: 1 })); }); G.q = q; G.p = p; poke(2); return c;
}
const blobOf = (c, type, q) => new Promise((ok, no) => c.toBlob(b => b ? ok(b) : no(new Error('no picture')), type, q));

/* ---- PNG with the painting tucked inside ---- */
const CHUNK = 'hyAc';
export async function toPNG() {
  const data = await pack(), png = new Uint8Array(await (await blobOf(portrait(1600, 1200), 'image/png')).arrayBuffer()), c = new Uint8Array(12 + data.length), v = new DataView(c.buffer); v.setUint32(0, data.length); c.set(enc.encode(CHUNK), 4); c.set(data, 8); v.setUint32(8 + data.length, crc32(c.subarray(4, 8 + data.length)));
  return new Blob([png.subarray(0, png.length - 12), c, png.subarray(png.length - 12)], { type: 'image/png' });
}
export function findCard(b) { // the painting inside a saved picture or a printed PDF, or null
  const v = new DataView(b.buffer, b.byteOffset, b.byteLength); if (b[0] == 0x89 && b[1] == 0x50) { for (let p = 8; p + 8 < b.length;) { const n = v.getUint32(p); if (dec.decode(b.subarray(p + 4, p + 8)) == CHUNK) return b.subarray(p + 8, p + 8 + n); p += 12 + n; } return null; }
  const m = enc.encode(MAGIC); for (let i = b.length - 12; i >= 0; i--) if (b[i] == m[0]) { let k = 1; while (k < 8 && b[i + k] == m[k]) k++; if (k == 8) return b.subarray(i); } return null;
}
const shake = x => { const e = x || $('stages'); e.classList.remove('shake'); void e.offsetWidth; e.classList.add('shake'); setTimeout(() => e.classList.remove('shake'), 500); };
export async function save(btn) {
  if (save.busy) return; save.busy = true; btn?.classList.add('wait'); try { await breathe(); const b = await toPNG(), r = await saveFile('Hyacinth card.png', b); if (r == 'blocked') showPicture(b); } catch (e) { console.error(e); shake(btn); } finally { save.busy = false; btn?.classList.remove('wait'); }
}
export function showPicture(...blobs) { // where files can't be saved, the picture itself can be: press and hold, or right-click
  const w = el('div', '', '', { id: 'shelf', class: 'hold' }), g = el('div', 'pics'); for (const b of blobs) { const i = el('img', '', '', { alt: 'Hyacinth card' }); i.src = URL.createObjectURL(b); g.append(i); } const x = button('close', 'Close', () => w.remove()); w.append(g, x, el('div', 'holdhint', svg('hand', 40) + svg('save', 30))); $('over').append(w);
}
export async function openFiles(files, brushes = false) {
  for (const f of files) {
    const b = new Uint8Array(await f.arrayBuffer()), name = f.name.toLowerCase(); let c = null; if (!/\.(abr|brush|brushset)$/.test(name)) c = findCard(b);
    if (c) { try { const d = unpack(c); await keepNow(); current = newId(); await wear(d); LAYERS.forEach(i => dirty.add(i)); moved = true; await keepNow(); closeShelf(); acts.leaveGuide?.(); goStage('paint', { fresh: true }); } catch (e) { console.error(e); shake(); } }
    else if (acts.readBrush && (brushes || /\.(abr|brush|brushset)$/.test(name))) { const ok = await acts.readBrush(b, name).catch(e => (console.error(e), false)); if (!ok) shake($('shelf') || undefined); } else shake();
  }
}
export function pickFile(accept, on, multiple = false) { const i = el('input', '', '', { type: 'file' }); if (accept) i.accept = accept; i.multiple = multiple; i.style.cssText = 'position:fixed;left:-99px;opacity:0'; document.body.append(i); i.addEventListener('change', () => { if (i.files.length) on([...i.files]); i.remove(); }); i.addEventListener('cancel', () => i.remove()); i.click(); }

/* ---- this browser's shelf ---- */
let db = null, current = null, moved = false, saving = null, timer = 0; const known = new Set(); const dirty = new Set(), newId = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
const ask = r => new Promise((ok, no) => { r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error); });
const at = (s, m = 'readonly') => db.transaction(s, m).objectStore(s);
export async function openShelf_() { try { const r = indexedDB.open('hyacinth-cards', 1); r.onupgradeneeded = () => { r.result.createObjectStore('cards', { keyPath: 'id' }); r.result.createObjectStore('layers'); r.result.createObjectStore('misc'); }; db = await Promise.race([ask(r), new Promise((_, no) => setTimeout(no, 2500, new Error('slow')))]); db.onversionchange = () => db.close(); for (const k of await ask(at('cards').getAllKeys())) known.add(k); } catch (e) { db = null; } return db; }
export const recall = async k => { try { return db ? await ask(at('misc').get(k)) : null; } catch { return null; } };
export const remember = async (k, v) => { try { if (db) await ask(at('misc', 'readwrite').put(v, k)); } catch { } };
let settled = /firefox/i.test(navigator.userAgent); const settle = () => { if (settled) return; settled = true; navigator.storage?.persist?.().catch(() => { }); }; // ask the browser not to clear the shelf when space runs low (Firefox would put up a question)
export async function keepNow() { // write what changed since last time
  clearTimeout(timer); timer = 0; if (saving) await saving; if (!db || !current || (!moved && !dirty.size)) return; finishStroke(true);
  saving = (async () => { const id = current; if (!known.has(id)) LAYERS.forEach(l => dirty.add(l)); const list = [...dirty]; dirty.clear(); moved = false; try { for (const l of list) { const k = id + '/' + l, s = await shrink(l); await ask(s ? at('layers', 'readwrite').put(s, k) : at('layers', 'readwrite').delete(k)); } const c = portrait(480, 360); await ask(at('cards', 'readwrite').put({ id, t: Date.now(), pic: c.toDataURL('image/jpeg', .86), design: JSON.parse(JSON.stringify(design)) })); known.add(id); await remember('last', id); settle(); } catch (e) { list.forEach(l => dirty.add(l)); moved = true; console.warn('not kept', e); } })();
  await saving; saving = null;
}
export function touched(id) { if (A.gift) return; if (id) dirty.add(id); // somebody else's card on the table is never kept as yours
  moved = true; if (!current) current = newId(); clearTimeout(timer); timer = setTimeout(function go() { if (drawing() || A.guided || app.getMode()) timer = setTimeout(go, 700); else keepNow(); }, 1500); }
async function fetchCard(id) { const c = await ask(at('cards').get(id)); if (!c) return null; const layers = []; for (const l of LAYERS) { const s = await ask(at('layers').get(id + '/' + l)); if (s) layers.push(s); } return { design: c.design, layers }; }
export async function takeOut(id) { const c = db && await fetchCard(id).catch(() => null); if (!c) return false; await wear(c); current = id; dirty.clear(); moved = false; clearTimeout(timer); await remember('last', id); return true; }
export async function freshCard(lines = true) { await keepNow(); current = newId(); await wear({ design: blankDesign() }); if (lines) defaultLines(); dirty.clear(); moved = false; }
export async function adopt(d) { await keepNow(); current = newId(); await wear(d); LAYERS.forEach(i => dirty.add(i)); moved = true; await keepNow(); }
const closeShelf = () => $('shelf')?.remove();
export async function shelf() {
  if ($('shelf')) return closeShelf(); closePop(); await keepNow(); const w = el('div', '', '', { id: 'shelf' }), g = el('div', 'grid'), cell = (inner, label, on, cls = '') => { const c = el('div', 'cell'), b = el('button', 'it ' + cls, inner, { type: 'button', 'aria-label': label }); b.addEventListener('click', on); c.append(b); g.append(c); return c; };
  cell(svg('plus', 54, 1.6), 'New card', async () => { await freshCard(); closeShelf(); goStage('color', { fresh: true }); }, 'new'); cell(svg('open', 54, 1.4), 'Open a saved card', () => acts.open(), 'new'); let list = []; try { if (db) list = (await ask(at('cards').getAll())).sort((a, b) => b.t - a.t); } catch { }
  for (const c of list) { const e = cell('', 'Open this card', async () => { if (c.id != current) await takeOut(c.id); closeShelf(); goStage('color', { fresh: true }); }); if (c.id == current) e.classList.add('now'); const i = el('img', '', '', { alt: '' }); i.src = c.pic; e.firstChild.append(i); let sure = 0; const x = button('trash', 'Throw away', async () => { if (!sure) { sure = 1; x.classList.add('sure'); setTimeout(() => { sure = 0; x.classList.remove('sure'); }, 2600); return; } e.remove(); try { await ask(at('cards', 'readwrite').delete(c.id)); for (const l of LAYERS) await ask(at('layers', 'readwrite').delete(c.id + '/' + l)); } catch { } if (c.id == current) { current = null; await freshCard(); } }); x.classList.add('x'); e.append(x); }
  const out = button('people', 'Share the studio', () => sheet?.open()), x = button('close', 'Close', closeShelf); let sheet = null; out.classList.add('off', 'lend'); shareSheet(out, s => out.classList.toggle('off', !s)).then(s => { sheet = s; }); w.append(g, out, x); $('over').append(w);
}
export function startFiles() {
  paint.setOnChange(id => { thumbsSoon(); touched(id); }); const old = history.on; history.on = () => { old(); touched(); };
  acts.save = b => save(b?.classList ? b : null); acts.shelf = shelf; acts.open = () => pickFile('image/png,application/pdf,.png,.pdf', openFiles); acts.importBrush = () => pickFile('', f => openFiles(f, true), true);
  for (const t of ['dragenter', 'dragover']) addEventListener(t, e => { if ([...e.dataTransfer?.types || []].includes('Files')) { e.preventDefault(); document.body.classList.add('drop'); } }); addEventListener('dragleave', e => { if (!e.relatedTarget) document.body.classList.remove('drop'); }); addEventListener('drop', e => { document.body.classList.remove('drop'); if (e.dataTransfer?.files.length) { e.preventDefault(); openFiles([...e.dataTransfer.files]); } });
  addEventListener('visibilitychange', () => { if (document.hidden && !A.guided && !app.getMode()) keepNow(); });
}
