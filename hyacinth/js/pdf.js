// A small PDF writer: a canvas-like pen for shapes, pictures as JPEG, and the finished three-page print.
import { SHEET } from './shape.js?v=62ac8db7';
import { rgb } from './color.js?v=62ac8db7';

const N = v => { const s = (+v).toFixed(4); return s.includes('.') ? s.replace(/\.?0+$/, '') : s; }, K = .5522847498;
export class Pen { // understands the handful of canvas calls the drawings use
  constructor() { this.out = []; this.p = []; this.alphas = new Set(); this.st = []; Object.assign(this, { fillStyle: '#000000', strokeStyle: '#000000', lineWidth: 1, lineJoin: 'miter', lineCap: 'butt', globalAlpha: 1 }); this.dash = []; this.x = this.y = 0; }
  w(...a) { this.out.push(a.map(v => typeof v == 'number' ? N(v) : v).join(' ')); }
  save() { this.st.push([this.fillStyle, this.strokeStyle, this.lineWidth, this.lineJoin, this.lineCap, this.globalAlpha, this.dash]); this.w('q'); }
  restore() { [this.fillStyle, this.strokeStyle, this.lineWidth, this.lineJoin, this.lineCap, this.globalAlpha, this.dash] = this.st.pop(); this.w('Q'); }
  transform(a, b, c, d, e, f) { this.w(a, b, c, d, e, f, 'cm'); }
  translate(x, y) { this.transform(1, 0, 0, 1, x, y); } scale(x, y) { this.transform(x, 0, 0, y, 0, 0); } rotate(t) { const c = Math.cos(t), s = Math.sin(t); this.transform(c, s, -s, c, 0, 0); }
  beginPath() { this.p = []; } moveTo(x, y) { this.p.push(`${N(x)} ${N(y)} m`); } lineTo(x, y) { this.p.push(`${N(x)} ${N(y)} l`); } closePath() { this.p.push('h'); }
  bezierCurveTo(a, b, c, d, e, f) { this.p.push([a, b, c, d, e, f].map(N).join(' ') + ' c'); }
  arc(x, y, r) { const k = r * K; this.moveTo(x + r, y); this.bezierCurveTo(x + r, y + k, x + k, y + r, x, y + r); this.bezierCurveTo(x - k, y + r, x - r, y + k, x - r, y); this.bezierCurveTo(x - r, y - k, x - k, y - r, x, y - r); this.bezierCurveTo(x + k, y - r, x + r, y - k, x + r, y); }
  rect(x, y, w, h) { this.p.push([x, y, w, h].map(N).join(' ') + ' re'); }
  setLineDash(d) { this.dash = d; }
  gs() { const a = Math.round(this.globalAlpha * 100); this.alphas.add(a); this.w(`/A${a}`, 'gs'); }
  fill(rule) { this.gs(); this.w(...rgb(this.fillStyle), 'rg'); this.out.push(this.p.join(' ') + (rule == 'evenodd' ? ' f*' : ' f')); }
  stroke() { this.gs(); this.w(...rgb(this.strokeStyle), 'RG'); this.w(this.lineWidth, 'w', this.lineJoin == 'round' ? 1 : 0, 'j', this.lineCap == 'round' ? 1 : 0, 'J', `[${this.dash.map(N).join(' ')}]`, 0, 'd'); this.out.push(this.p.join(' ') + ' S'); }
  clip() { this.out.push(this.p.join(' ') + ' W n'); }
  picture(name, x, y, w, h) { this.save(); this.globalAlpha = 1; this.gs(); this.transform(w, 0, 0, h, x, y); this.w('/' + name, 'Do'); this.restore(); }
}
const enc = new TextEncoder();
export async function writePDF({ pages, title, extra }) { // pages: [{pen, pictures: {name: {jpg: Uint8Array, w, h}}}]
  const parts = [], at = []; let len = 0; const put = d => { const b = typeof d == 'string' ? enc.encode(d) : d; parts.push(b); len += b.length; }, obj = (n, dict, stream) => { at[n] = len; put(`${n} 0 obj\n`); if (stream) { put(`<<${dict}/Length ${stream.length}>>\nstream\n`); put(stream); put('\nendstream'); } else put(dict); put('\nendobj\n'); };
  put('%PDF-1.7\n'); put(new Uint8Array([37, 0xE2, 0xE3, 0xCF, 0xD3, 10])); let id = 5; const kids = [], esc = s => s.replace(/[\\()]/g, '\\$&');
  for (const { pen, pictures } of pages) {
    const xo = []; for (const k in pictures) { const p = pictures[k]; obj(id, `/Type/XObject/Subtype/Image/Width ${p.w}/Height ${p.h}/ColorSpace/DeviceRGB/BitsPerComponent 8/Filter/DCTDecode`, p.jpg); xo.push(`/${k} ${id} 0 R`); id++; }
    const gs = [...pen.alphas].map(a => `/A${a}<</ca ${a / 100}/CA ${a / 100}>>`).join(''); obj(id, '', enc.encode(pen.out.join('\n'))); const c = id++;
    obj(id, `<</Type/Page/Parent 2 0 R/MediaBox[0 0 ${SHEET.w * 72} ${SHEET.h * 72}]/Contents ${c} 0 R/Resources<</XObject<<${xo.join('')}>>/ExtGState<<${gs}>>>>>>`); kids.push(`${id++} 0 R`);
  }
  let own = ''; if (extra) { obj(id, '/Type/HyacinthCard', extra); own = `/HyacinthCard ${id++} 0 R`; }
  obj(2, `<</Type/Pages/Count ${kids.length}/Kids[${kids.join(' ')}]>>`); obj(3, `<</Title(${esc(title)})/Creator(Hyacinth card studio)>>`);
  obj(1, `<</Type/Catalog/Pages 2 0 R/ViewerPreferences<</Duplex/DuplexFlipLongEdge/PrintScaling/None/PickTrayByPDFSize true/DisplayDocTitle true>>${own}>>`); at[4] = 0;
  const x = len; put(`xref\n0 ${id}\n0000000000 65535 f \n`); for (let i = 1; i < id; i++) put(at[i] ? String(at[i]).padStart(10, '0') + ' 00000 n \n' : '0000000000 65535 f \n'); put(`trailer\n<</Size ${id}/Root 1 0 R/Info 3 0 R>>\nstartxref\n${x}\n%%EOF\n`);
  return new Blob(parts, { type: 'application/pdf' });
}
export const jpeg = (cv, q = .94) => new Promise((ok, no) => cv.toBlob(async b => b ? ok({ jpg: new Uint8Array(await b.arrayBuffer()), w: cv.width, h: cv.height }) : no(new Error('no jpeg')), 'image/jpeg', q));
