// The three printed pages: flower fronts, flower backs (mirrored, for the other side of the same sheet), and the card.
import { S, FL } from './shape.js?v=9fc56524';
import { Pen, writePDF, jpeg } from './pdf.js?v=9fc56524';
import * as marks from './marks.js?v=9fc56524';
import { pageFlowers, pageCard } from './world.js?v=9fc56524';
import { design, colorsOf } from './state.js?v=9fc56524';
import { rgb } from './color.js?v=9fc56524';
import { sc } from './app.js?v=9fc56524';

const HAIR = { on: true, color: '#C4B8D6' };
export const surface = () => ({ paperIn: rgb(design.paperIn), paperOut: rgb(design.paperOut), top: sc.top, map: sc.map, art: sc.art });
export async function printPDF({ extra, ppi = 300, rest = () => Promise.resolve() } = {}) {
  const o = surface(), base = Object.fromEntries(FL.map(n => [n, colorsOf(n).base])), line = design.line, start = () => { const g = new Pen(); g.transform(72, 0, 0, 72, 4.25 * 72, 5.5 * 72); return g; }, cut = (g, w) => marks.cutLine(g, line.on ? line : HAIR, line.on ? w : .007);
  const F = await jpeg(pageFlowers(false, o, ppi)); await rest(); const B = await jpeg(pageFlowers(true, o, ppi)); await rest(); const C = await jpeg(pageCard(o, ppi)); await rest();
  const a = start(); a.save(); marks.clipFlowers(a); a.picture('P', -4.25, -5.5, 8.5, 11); a.restore(); marks.frontMarks(a, base); cut(a, .03);
  const b = start(); b.save(); b.scale(-1, 1); marks.clipFlowers(b); b.scale(-1, 1); b.picture('P', -4.25, -5.5, 8.5, 11); b.restore(); b.save(); b.scale(-1, 1); marks.backMarks(b, base); cut(b, .03); b.restore();
  const c = start(); c.picture('P', -S, -S, 2 * S, 2 * S); c.save(); c.translate(0, -S / 2); marks.cardMarks(c, design.paperIn); c.restore();
  c.beginPath(); c.rect(-S, -S, 2 * S, 2 * S); c.lineWidth = line.on ? .03 : .007; c.strokeStyle = line.on ? line.color : HAIR.color; c.lineJoin = 'miter'; c.stroke();
  // where to fold: one dot first, two dots second
  c.fillStyle = c.strokeStyle = '#574068'; c.lineWidth = .014; const tick = (x, y, dx, dy, n) => { c.beginPath(); c.moveTo(x + dx * .09, y + dy * .09); c.lineTo(x + dx * .3, y + dy * .3); c.setLineDash([.05, .035]); c.stroke(); c.setLineDash([]); for (let i = 0; i < n; i++) { const e = (i - (n - 1) / 2) * .1; c.beginPath(); c.arc(x + dx * .4 + (dy ? e : 0), y + dy * .4 + (dx ? e : 0), .032); c.closePath(); c.fill(); } };
  tick(S, 0, 1, 0, 1); tick(-S, 0, -1, 0, 1); tick(0, S, 0, 1, 2); tick(0, -S, 0, -1, 2);
  return writePDF({ title: 'Hyacinth card', extra, pages: [{ pen: a, pictures: { P: F } }, { pen: b, pictures: { P: B } }, { pen: c, pictures: { P: C } }] });
}

export async function printPictures(ppi = 200) { // the same pages as plain pictures, for places that cannot save a PDF
  const o = surface(), base = Object.fromEntries(FL.map(n => [n, colorsOf(n).base])), line = design.line.on ? design.line : HAIR, w = design.line.on ? .03 : .007, out = [];
  for (const side of [0, 1, 2]) {
    const c = document.createElement('canvas'); c.width = 8.5 * ppi; c.height = 11 * ppi; const g = c.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height); g.translate(c.width / 2, c.height / 2); g.scale(ppi, -ppi); const pic = (s, x, y, W, H) => { g.save(); g.scale(1, -1); g.drawImage(s, x, y, W, H); g.restore(); };
    if (side < 2) { g.save(); if (side) g.scale(-1, 1); marks.clipFlowers(g); if (side) g.scale(-1, 1); pic(pageFlowers(!!side, o, ppi), -4.25, -5.5, 8.5, 11); g.restore(); g.save(); if (side) g.scale(-1, 1); marks[side ? 'backMarks' : 'frontMarks'](g, base); marks.cutLine(g, line, w); g.restore(); }
    else { pic(pageCard(o, ppi), -S, -S, 2 * S, 2 * S); g.save(); g.translate(0, -S / 2); marks.cardMarks(g, design.paperIn); g.restore(); g.lineWidth = w; g.strokeStyle = line.color; g.strokeRect(-S, -S, 2 * S, 2 * S); }
    out.push(await new Promise(r => c.toBlob(r, 'image/jpeg', .93)));
  }
  return out;
}
