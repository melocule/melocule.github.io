// Squeezing bytes. Uses the browser's own deflate; if it is missing, bytes are stored as they are.
const pipe = async (data, s) => new Uint8Array(await new Response(new Blob([data]).stream().pipeThrough(s)).arrayBuffer());
export const canDeflate = typeof CompressionStream != 'undefined';
export async function deflate(data, kind = 'deflate') { return canDeflate ? pipe(data, new CompressionStream(kind)) : null; }
export async function inflate(data, kind = 'deflate') { return pipe(data, new DecompressionStream(kind)); }
let table = null; export function crc32(d) { if (!table) { table = new Uint32Array(256); for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xEDB88320 ^ c >>> 1 : c >>> 1; table[n] = c >>> 0; } } let c = 0xFFFFFFFF; for (let i = 0; i < d.length; i++) c = table[(c ^ d[i]) & 255] ^ c >>> 8; return (c ^ 0xFFFFFFFF) >>> 0; }
export async function unzip(bytes) { // -> {name: async () => Uint8Array}
  const v = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength); let e = bytes.length - 22; while (e >= 0 && v.getUint32(e, true) != 0x06054b50) e--; if (e < 0) throw new Error('not a zip');
  const n = v.getUint16(e + 10, true), out = {}; let p = v.getUint32(e + 16, true);
  for (let i = 0; i < n && v.getUint32(p, true) == 0x02014b50; i++) { const m = v.getUint16(p + 10, true), cs = v.getUint32(p + 20, true), nl = v.getUint16(p + 28, true), xl = v.getUint16(p + 30, true), cl = v.getUint16(p + 32, true), o = v.getUint32(p + 42, true), name = new TextDecoder().decode(bytes.subarray(p + 46, p + 46 + nl)); out[name] = async () => { const s = o + 30 + v.getUint16(o + 26, true) + v.getUint16(o + 28, true), d = bytes.subarray(s, s + cs); return m == 0 ? d : inflate(d, 'deflate-raw'); }; p += 46 + nl + xl + cl; }
  return out;
}
