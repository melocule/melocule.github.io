// A looping GIF from a list of pictures: {px: RGBA, ms}. see: keep see-through places see-through.
const CLEAR = 255;
function palette(frames) { // median cut: 255 colours that suit every frame
  const pts = []; for (let f = 0; f < frames.length; f += Math.max(1, frames.length >> 4)) { const d = frames[f].px; for (let i = 0; i < d.length; i += 4 * 23) if (d[i + 3] > 127) pts.push(d[i] << 16 | d[i + 1] << 8 | d[i + 2]); }
  const ch = (p, c) => p >> (16 - 8 * c) & 255, box = list => { const lo = [255, 255, 255], hi = [0, 0, 0]; for (const p of list) for (let c = 0; c < 3; c++) { const v = ch(p, c); if (v < lo[c]) lo[c] = v; if (v > hi[c]) hi[c] = v; } const r = [0, 1, 2].map(c => hi[c] - lo[c]), c = r.indexOf(Math.max(...r)); return { list, c, score: r[c] * Math.sqrt(list.length) }; };
  const boxes = [box(pts.length ? pts : [0])];
  while (boxes.length < 255) { let b = 0; for (let i = 1; i < boxes.length; i++) if (boxes[i].score > boxes[b].score) b = i; const { list, c, score } = boxes[b]; if (score <= 0 || list.length < 2) break; list.sort((p, q) => ch(p, c) - ch(q, c)); const m = list.length >> 1; boxes.splice(b, 1, box(list.slice(0, m)), box(list.slice(m))); }
  const pal = new Uint8Array(768); boxes.forEach(({ list }, i) => { const s = [0, 0, 0]; for (const p of list) for (let c = 0; c < 3; c++) s[c] += ch(p, c); for (let c = 0; c < 3; c++) pal[i * 3 + c] = Math.round(s[c] / list.length); }); return { pal, n: boxes.length };
}
function indexer({ pal, n }) {
  const seen = new Int16Array(1 << 18).fill(-1);
  return (r, g, b) => { const k = (r >> 2) << 12 | (g >> 2) << 6 | b >> 2; let v = seen[k]; if (v < 0) { let best = 1e9; for (let i = 0; i < n; i++) { const x = r - pal[i * 3], y = g - pal[i * 3 + 1], z = b - pal[i * 3 + 2], d = 2 * x * x + 4 * y * y + z * z; if (d < best) { best = d; v = i; } } seen[k] = v; } return v; };
}
function lzw(ix, out) {
  let bits = 0, have = 0; const bytes = [], put = (c, len) => { bits |= c << have; have += len; while (have >= 8) { bytes.push(bits & 255); bits >>>= 8; have -= 8; } };
  let table = new Map(), next = 258, size = 9; put(256, size); let cur = ix[0];
  for (let i = 1; i < ix.length; i++) { const k = cur << 8 | ix[i], c = table.get(k); if (c !== undefined) { cur = c; continue; } put(cur, size); if (next < 4096) { if (next >= (1 << size)) size++; table.set(k, next++); } else { put(256, size); table = new Map(); next = 258; size = 9; } cur = ix[i]; }
  put(cur, size); put(257, size); if (have) bytes.push(bits & 255);
  out.push([8]); for (let i = 0; i < bytes.length; i += 255) { const s = bytes.slice(i, i + 255); out.push([s.length], s); } out.push([0]);
}
export function gif(w, h, frames, { see = false, rest = async () => { } } = {}) {
  return (async () => {
    const p = palette(frames), find = indexer(p), out = [], u16 = v => [v & 255, v >> 8 & 255], text = s => [...s].map(c => c.charCodeAt(0));
    out.push(text('GIF89a'), [...u16(w), ...u16(h), 0xf7, see ? CLEAR : 0, 0], p.pal, [0x21, 0xff, 11], text('NETSCAPE2.0'), [3, 1, 0, 0, 0]); // goes round for ever
    let shown = null;
    for (const f of frames) {
      const d = f.px, ix = new Uint8Array(w * h); let x0 = w, y0 = h, x1 = -1, y1 = -1;
      for (let y = 0, i = 0; y < h; y++) for (let x = 0; x < w; x++, i++) { const v = see && d[i * 4 + 3] < 128 ? CLEAR : find(d[i * 4], d[i * 4 + 1], d[i * 4 + 2]); ix[i] = v; if (see ? v != CLEAR : !shown || shown[i] != v) { if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; } }
      if (x1 < 0) x0 = y0 = x1 = y1 = 0; const cw = x1 - x0 + 1, ch = y1 - y0 + 1, cut = new Uint8Array(cw * ch);
      for (let y = 0; y < ch; y++) for (let x = 0; x < cw; x++) { const i = (y + y0) * w + x + x0; cut[y * cw + x] = !see && shown && shown[i] == ix[i] ? CLEAR : ix[i]; }
      // see-through: wipe the whole picture before the next one. Solid: paint only what changed
      const see_ = see || !!shown; out.push([0x21, 0xf9, 4, (see ? 2 : 1) << 2 | (see_ ? 1 : 0), ...u16(Math.round(f.ms / 10)), CLEAR, 0]);
      if (see) { out.push([0x2c, ...u16(0), ...u16(0), ...u16(w), ...u16(h), 0]); lzw(ix, out); } else { out.push([0x2c, ...u16(x0), ...u16(y0), ...u16(cw), ...u16(ch), 0]); lzw(cut, out); }
      shown = ix; await rest();
    }
    out.push([0x3b]); return new Blob(out.map(a => a instanceof Uint8Array ? a : new Uint8Array(a)), { type: 'image/gif' });
  })();
}
