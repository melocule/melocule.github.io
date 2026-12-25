// A card sent as a link: the person who opens it gets only the closed card on the table, to pull open and turn.
import * as paint from './paint.js?v=62ac8db7';
import { SPEC, isEmpty } from './paint.js?v=62ac8db7';
import { A, sc, goStage, finishStroke } from './app.js?v=62ac8db7';
import * as app from './app.js?v=62ac8db7';
import { design, wait } from './state.js?v=62ac8db7';
import { $, el, button } from './ui.js?v=62ac8db7';
import { svg } from './icons.js?v=62ac8db7';
import { acts, show, freeUI, parts } from './studio.js?v=62ac8db7';
import { pack, unpack, wear, adopt, portrait, keepNow } from './file.js?v=62ac8db7';
import { hosted, use, canSend, putCard, getCard, toHash, fromHash, shareSheet, plainLink, home } from './host.js?v=62ac8db7';
import { hand } from './hand.js?v=62ac8db7';

/* ---- sending ---- */
const webp = document.createElement('canvas').toDataURL('image/webp').startsWith('data:image/webp');
const asURL = (im, type, q) => { const c = document.createElement('canvas'); c.width = im.width; c.height = im.height; c.getContext('2d', { alpha: type != 'image/jpeg' }).putImageData(im, 0, 0); return c.toDataURL(type, q); };
/* one layer as an ordinary see-through picture. Safari cannot write WebP, and a PNG of a painting is huge, so there it becomes two JPEGs: the colour, and how see-through it is */
function picture(id, half) {
  const m = paint.readMip(id, half ? 1 : 0); if (!m) return null; const { w, h, px: s } = m, two = !webp && !id.startsWith('petal'), im = new ImageData(w, h), d = im.data;
  if (!two) { for (let y = 0; y < h; y++) { let i = (h - 1 - y) * w * 4, j = y * w * 4; for (let x = 0; x < w; x++, i += 4, j += 4) { const a = s[i + 3]; if (a) { d[j] = s[i] * 255 / a; d[j + 1] = s[i + 1] * 255 / a; d[j + 2] = s[i + 2] * 255 / a; d[j + 3] = a; } } } return webp ? asURL(im, 'image/webp', .9) : asURL(im, 'image/png'); }
  const see = new ImageData(w, h), t = see.data, B = 16; new Uint32Array(d.buffer).fill(0xffe0ecf4); new Uint32Array(t.buffer).fill(0xff000000); // empty squares stay one flat colour, which weighs nothing
  for (let v = 0; v < h; v += B) for (let u = 0; u < w; u += B) {
    const x1 = Math.min(w, u + B), y1 = Math.min(h, v + B); let r = 0, g = 0, b = 0, n = 0; for (let y = v; y < y1; y++) for (let x = u, i = ((h - 1 - y) * w + u) * 4; x < x1; x++, i += 4) { r += s[i]; g += s[i + 1]; b += s[i + 2]; n += s[i + 3]; }
    if (!n) continue; r *= 255 / n; g *= 255 / n; b *= 255 / n; // where a square is partly bare, its own average colour runs under the bare part, so edges stay clean
    for (let y = v; y < y1; y++) for (let x = u, i = ((h - 1 - y) * w + u) * 4, j = (y * w + u) * 4; x < x1; x++, i += 4, j += 4) { const a = s[i + 3], e = 6 * (1 - a / 255), q = 1 / (a + e || 1); d[j] = (s[i] * 255 + r * e) * q; d[j + 1] = (s[i + 1] * 255 + g * e) * q; d[j + 2] = (s[i + 2] * 255 + b * e) * q; t[j] = t[j + 1] = t[j + 2] = a; }
  }
  return [asURL(im, 'image/jpeg', .88), asURL(see, 'image/jpeg', .85)];
}
const b64 = b => { let s = ''; for (let i = 0; i < b.length; i += 32768) s += String.fromCharCode(...b.subarray(i, i + 32768)); return btoa(s); }, un64 = s => Uint8Array.from(atob(s), c => c.charCodeAt(0));
export async function wrap() { finishStroke(true); const l = {}; for (const half of [false, true]) { let n = 0; for (const id in SPEC) if (!isEmpty(id)) { l[id] = picture(id, half && !id.startsWith('petal')); n += String(l[id]).length; await wait(0); } if (n < 6e6) break; } return { v: 1, kind: 'hyacinth card', design: JSON.parse(JSON.stringify(design)), l }; }
let sheet = null, sent = {}; const clearHash = () => { if (location.hash) location.hash = ''; };
export async function send(btn) {
  if (send.busy) return; send.busy = true; btn?.classList.add('wait');
  try { await wait(30); const g = await wrap(), key = JSON.stringify(g); if (key != sent.key) { if (hosted) try { const full = await pack(); if (full.length < 2e7) g.full = await putCard({ v: 1, card: b64(full) }); } catch { } sent = { key, id: await putCard(g) }; } sent.hash = '#' + toHash(sent.id); if (hosted) location.hash = sent.hash; await ready(btn); }
  catch (e) { console.error(e); btn?.classList.add('shake'); setTimeout(() => btn?.classList.remove('shake'), 500); } finally { send.busy = false; btn?.classList.remove('wait'); }
}
async function ready(btn) { // the link exists: show the envelope, and one button that hands the link over
  $('sent')?.remove(); document.body.classList.add('sending'); const w = el('div', 'panel', '', { id: 'sent' }), pic = el('div', 'env'), go = button('link', 'Copy the link', null, 'big'), who = button('lock', 'Who can open it', () => sheet?.open(), 'who off'), x = button('close', 'Close', () => { w.remove(); document.body.classList.remove('sending'); sheet?.release?.(); clearHash(); });
  const i = el('img', '', '', { alt: '' }); i.src = portrait(520, 390, { open: 1 }).toDataURL('image/jpeg', .85); pic.append(i, el('span', 'seal', '<svg viewBox="0 0 24 24" width="26" height="26" fill="currentColor"><path d="M12 20.500C5.500 15.600 3 12.300 3 8.700A4.900 4.900 0 0 1 12 6a4.900 4.900 0 0 1 9 2.700c0 3.600-2.500 6.900-9 11.800z"/></svg>'));
  const row = el('div', 'row'); row.append(go, who); w.append(x, pic, row); $('ui').append(w); const ok = () => { go.innerHTML = svg('check', 34, 2.4); setTimeout(() => go.innerHTML = svg('link', 34, 2), 1600); };
  const show_ = s => { const a = s?.access || (s ? 'owner' : ''); who.innerHTML = svg(a == 'owner' ? 'lock' : a == 'public' ? 'globe' : 'people', 30, 1.8); who.className = 'who ' + (a || 'off'); if (s?.description) who.title = s.description; };
  shareSheet(who, show_).then(s => { sheet = s; }); go.addEventListener('click', async () => { const url = plainLink(sent.hash); if (!url) return sheet?.open(); try { if (navigator.share && matchMedia('(pointer: coarse)').matches) await navigator.share({ url }); else await navigator.clipboard.writeText(url); ok(); } catch { prompt_(w, url); } });
}
function prompt_(w, url) { if (w.querySelector('input')) return; const i = el('input', 'url', '', { readonly: '', 'aria-label': 'Link' }); i.value = url; w.append(i); i.select(); }

/* ---- receiving ---- */
async function pixels(src) { // a picture that came with a card, at its own size
  if (typeof src != 'string' || !/^data:image\/(webp|png|jpeg);base64,/.test(src)) throw new Error('not a picture'); const i = new Image(); i.src = src; await i.decode(); const w = i.naturalWidth, h = i.naturalHeight; if (!w || w * h > 1.2e7) throw new Error('too large'); const c = document.createElement('canvas'); c.width = w; c.height = h; const q = c.getContext('2d', { willReadFrequently: true }); q.drawImage(i, 0, 0); const d = q.getImageData(0, 0, w, h).data; c.width = c.height = 0; return { w, h, d };
}
async function unwrap(g) {
  const list = []; for (const id in SPEC) if (Object.hasOwn(g.l, id)) { const two = Array.isArray(g.l[id]), { w, h, d } = await pixels(two ? g.l[id][0] : g.l[id]), t = two ? await pixels(g.l[id][1]) : null; if (t && (t.w != w || t.h != h)) throw new Error('does not fit'); const px = new Uint8Array(w * h * 4);
    for (let y = 0; y < h; y++) { let a = y * w * 4, b = (h - 1 - y) * w * 4; for (let x = 0; x < w; x++, a += 4, b += 4) { let k = t ? t.d[a] : d[a + 3]; if (t) k = k < 6 ? 0 : k > 249 ? 255 : k; if (k) { px[b] = d[a] * k / 255; px[b + 1] = d[a + 1] * k / 255; px[b + 2] = d[a + 2] * k / 255; px[b + 3] = k; } } } list.push({ id, w, h, px }); }
  await wear({ design: g.design, layers: list });
}
export async function receive(start) { // true when this page was opened as somebody's card
  const id = fromHash(location.hash), none = () => { A.gift = false; if (document.querySelector('base')) history.replaceState(null, '', home()); return false; }; if (!id) return none(); let g; try { g = await getCard(id); if (!g?.design || !g.l) return none(); A.gift = true; await unwrap(g); } catch (e) { console.warn('card not found', e); return none(); }
  document.body.classList.add('gift'); show([]); await goStage('done', { fresh: true, ms: 1 }); let seen = false, n = 0; const h = hand(), tease = async () => { while (!seen && n++ < 6) { await wait(n == 1 ? 1100 : 4200); if (seen || !A.gift) break; const v = app.spotOnCover(); if (!v) break; await h.show(v[0], v[1]); if (seen) break; h.press(true); app.tween(sc, { open: 24 }, 900); await h.move(v[0] - v[2] * .34, v[1] - 10, 900); if (!seen) { h.press(false); app.tween(sc, { open: 1 }, 700); } h.hide(); await wait(300); } h.remove(); };
  const old = A.hooks.any; A.hooks.any = () => { if (A.gift) { seen = true; h.hide(); return false; } return old?.(); };
  const make = el('div', 'off', '', { id: 'mine' }), b = button('brush', 'Make your own card', () => leave(null), 'round'); make.append(b); if (g.full) use('user').then(async u => { if (u && await u.canEdit?.().catch(() => false)) make.prepend(button('open', 'Work on this card', () => leave(g.full), 'round')); }).catch(() => { });
  $('ui').append(make); A.hooks.leaf = to => { seen = true; h.hide(); if (to > 90) { flutter(); setTimeout(() => make.classList.remove('off'), 2600); } }; tease();
  async function leave(full) { let d = null; if (full) try { d = unpack(un64((await getCard(full)).card)); } catch (e) { console.warn(e); } make.remove(); h.remove(); A.gift = false; seen = true; document.body.classList.remove('gift'); A.hooks.leaf = null; A.hooks.any = old; if (hosted) clearHash(); else history.replaceState(null, '', home()); if (d) { await adopt(d); goStage('paint', { fresh: true }); } else start(); }
  return true;
}
function flutter() { // a few petals let go the first time it opens
  if (flutter.done || app.calm) return; flutter.done = true; const c = design.f, k = Object.keys(c); for (let i = 0; i < 26; i++) { const p = el('i', 'fall'), s = 10 + Math.random() * 14; p.style.cssText = `left:${50 + (Math.random() - .5) * 46}vw;top:${46 + (Math.random() - .5) * 20}vh;width:${s}px;height:${s * 1.35}px;background:${c[k[i % 7]].base};--x:${(Math.random() - .5) * 70}vw;--y:${-14 - Math.random() * 34}vh;--r:${(Math.random() - .5) * 900}deg;animation-duration:${2.6 + Math.random() * 2.4}s;animation-delay:${.35 + Math.random() * .5}s`; $('over').append(p); setTimeout(() => p.remove(), 6200); }
}
const oldStage = acts.stage; acts.stage = (n, p) => { oldStage?.(n, p); if (n != 'done' && $('sent')) { $('sent').remove(); document.body.classList.remove('sending'); sheet?.release?.(); clearHash(); } if (n == 'done') canSend().then(v => { parts.fin.send.style.display = v ? '' : 'none'; }); };
addEventListener('hashchange', () => { if (fromHash(location.hash) && location.hash != sent.hash) location.reload(); });
acts.share = send;
