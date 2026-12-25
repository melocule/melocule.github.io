// Controls. No words: every button is a picture, with a spoken label for screen readers only.
import { svg } from './icons.js?v=275c82af';
import { clamp, mix, TAU } from './m.js?v=275c82af';
import { hex, rgb, hsv, unhsv, lum } from './color.js?v=275c82af';
import { PETAL_PATH } from './art.js?v=275c82af';

export const $ = id => document.getElementById(id);
export const el = (tag, cls = '', html = '', attrs = {}) => { const e = document.createElement(tag); if (cls) e.className = cls; if (html) e.innerHTML = html; for (const k in attrs) e.setAttribute(k, attrs[k]); return e; };
export const button = (icon, label, on, cls = 'ib') => { const b = el('button', cls, svg(icon), { type: 'button', 'aria-label': label }); if (on) b.addEventListener('click', on); return b; };
export function drag(e, f, done) { // pointer drag inside a control
  const t = e.currentTarget, id = e.pointerId; e.preventDefault(); e.stopPropagation(); try { t.setPointerCapture(id); } catch { }
  const m = v => { if (v.pointerId == id) f(v); }, u = v => { if (v.pointerId != id) return; t.removeEventListener('pointermove', m); t.removeEventListener('pointerup', u); t.removeEventListener('pointercancel', u); done?.(v); };
  t.addEventListener('pointermove', m); t.addEventListener('pointerup', u); t.addEventListener('pointercancel', u); f(e);
}
export function press(b, on = true) { b.classList.toggle('on', on); b.setAttribute('aria-pressed', on); }

/* ---- colour disc: hue around the rim, richness and brightness inside (like the disc in painting apps) ---- */
export class Disc {
  constructor(size = 232) {
    this.s = size; this.c = [.7, .5, .8]; this.on = () => { }; const k = this.k = 2, c = this.cv = el('canvas', 'disc', '', { role: 'slider', tabindex: 0, 'aria-label': 'Color', 'aria-valuetext': '' });
    c.width = c.height = size * k; c.style.width = c.style.height = size + 'px'; this.R = size / 2; this.r1 = this.R - 1.5; this.r0 = this.R - size * .098; this.ri = this.r0 - size * .045; this.ring = null;
    c.addEventListener('pointerdown', e => { const b = c.getBoundingClientRect(), z = b.width / size, P = v => [(v.clientX - b.left) / z - this.R, (v.clientY - b.top) / z - this.R], [x, y] = P(e), rim = Math.hypot(x, y) > (this.r0 + this.ri) / 2; this.begin?.(); drag(e, v => { const [x, y] = P(v); rim ? this.c[0] = (Math.atan2(y, x) / TAU + 1.25) % 1 : this.inner(x, y); this.draw(); this.on(hex(unhsv(this.c)), false); }, () => this.on(hex(unhsv(this.c)), true)); });
    c.addEventListener('keydown', e => { const d = { ArrowLeft: [-.01, 0, 0], ArrowRight: [.01, 0, 0], ArrowUp: [0, 0, .03], ArrowDown: [0, 0, -.03], PageUp: [0, .04, 0], PageDown: [0, -.04, 0] }[e.key]; if (!d) return; e.preventDefault(); e.stopPropagation(); this.begin?.(); this.c = [(this.c[0] + d[0] + 1) % 1, clamp(this.c[1] + d[1]), clamp(this.c[2] + d[2])]; this.draw(); this.on(hex(unhsv(this.c)), true); });
  }
  inner(x, y) { let X = x / this.ri, Y = -y / this.ri; const l = Math.hypot(X, Y); if (l > 1) { X /= l; Y /= l; } const q = 2 * Math.SQRT2, s = (a, b) => .5 * Math.sqrt(Math.max(0, 2 + q * a + a * a - b * b)) - .5 * Math.sqrt(Math.max(0, 2 - q * a + a * a - b * b)); this.c[1] = clamp((s(X, Y) + 1) / 2); this.c[2] = clamp((s(Y, X) + 1) / 2); }
  spot() { const u = this.c[1] * 2 - 1, v = this.c[2] * 2 - 1; return [u * Math.sqrt(1 - v * v / 2) * this.ri, -v * Math.sqrt(1 - u * u / 2) * this.ri]; }
  set(h) { const c = hsv(rgb(h)); if (c[1] < .004 || c[2] < .004) c[0] = this.c[0]; if (c[2] < .004) c[1] = this.c[1]; this.c = c; this.draw(); }
  draw() {
    const { cv, k, R, r0, r1, ri } = this, g = cv.getContext('2d'), n = cv.width, h = this.c[0];
    if (!this.ring) { const o = this.ring = el('canvas'); o.width = o.height = n; const q = o.getContext('2d'); q.translate(n / 2, n / 2); q.lineWidth = (r1 - r0) * k; const m = 240, rr = (r0 + r1) / 2 * k; for (let i = 0; i < m; i++) { q.strokeStyle = hex(unhsv([(i + .5) / m, .86, .97])); q.beginPath(); q.arc(0, 0, rr, i / m * TAU - Math.PI / 2, (i + 1.6) / m * TAU - Math.PI / 2); q.stroke(); } }
    g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, n, n); g.drawImage(this.ring, 0, 0);
    if (this.hueDrawn != h) { // refill the inside only when the hue moved
      const m = 116, im = (this.im ||= new ImageData(m, m)), q = 2 * Math.SQRT2, s = (a, b) => .5 * Math.sqrt(Math.max(0, 2 + q * a + a * a - b * b)) - .5 * Math.sqrt(Math.max(0, 2 - q * a + a * a - b * b)), f = unhsv([h, 1, 1]);
      for (let y = 0; y < m; y++) for (let x = 0; x < m; x++) { let X = (x + .5) / m * 2 - 1, Y = 1 - (y + .5) / m * 2; const l = Math.hypot(X, Y); if (l > .999) { X *= .999 / l; Y *= .999 / l; } const S = clamp((s(X, Y) + 1) / 2), V = clamp((s(Y, X) + 1) / 2), i = (y * m + x) * 4; for (let c = 0; c < 3; c++) im.data[i + c] = 255 * V * (1 - S + S * f[c]); im.data[i + 3] = 255; }
      const t = this.fill ||= el('canvas'); t.width = t.height = m; t.getContext('2d').putImageData(im, 0, 0); this.hueDrawn = h;
    }
    g.save(); g.beginPath(); g.arc(R * k, R * k, ri * k, 0, TAU); g.clip(); g.imageSmoothingQuality = 'high'; g.drawImage(this.fill, (R - ri) * k, (R - ri) * k, ri * 2 * k, ri * 2 * k); g.restore();
    const dot = (x, y, r, c) => { g.beginPath(); g.arc((R + x) * k, (R + y) * k, r * k, 0, TAU); g.fillStyle = c; g.fill(); g.lineWidth = 2.6 * k; g.strokeStyle = '#fff'; g.stroke(); g.lineWidth = 1 * k; g.strokeStyle = 'rgba(30,18,50,.45)'; g.beginPath(); g.arc((R + x) * k, (R + y) * k, (r + 1.8) * k, 0, TAU); g.stroke(); };
    const a = h * TAU - Math.PI / 2, m = (r0 + r1) / 2; dot(Math.cos(a) * m, Math.sin(a) * m, (r1 - r0) / 2 - .5, hex(unhsv([h, .86, .97]))); const [x, y] = this.spot(); dot(x, y, 10, hex(unhsv(this.c))); this.cv.setAttribute('aria-valuetext', hex(unhsv(this.c)));
  }
}

/* ---- vertical slider beside the canvas ---- */
export function vslider(label, cls, on, done) {
  const t = el('div', 'vs ' + cls, '<i></i><b></b>', { role: 'slider', tabindex: 0, 'aria-label': label, 'aria-valuemin': 0, 'aria-valuemax': 100 }), o = { el: t, v: .5, set(v) { o.v = clamp(v); t.style.setProperty('--v', o.v); t.setAttribute('aria-valuenow', Math.round(o.v * 100)); } };
  t.addEventListener('pointerdown', e => { const b = t.getBoundingClientRect(), h = b.height - 28; t.classList.add('act'); drag(e, v => { o.set(1 - (v.clientY - b.top - 14) / h); on(o.v); }, () => { t.classList.remove('act'); done?.(); }); });
  t.addEventListener('keydown', e => { const d = { ArrowUp: .04, ArrowRight: .04, ArrowDown: -.04, ArrowLeft: -.04 }[e.key]; if (!d) return; e.preventDefault(); e.stopPropagation(); o.set(o.v + d); on(o.v); done?.(); }); return o;
}
export function hslider(label, left, right, on, done, cls = '') { // pictures at both ends say what more and less mean
  const w = el('div', 'hs ' + cls, `<span>${left}</span><div role="slider" tabindex="0" aria-label="${label}" aria-valuemin="0" aria-valuemax="100"><b></b></div><span>${right}</span>`), t = w.children[1], o = { el: w, v: 0, set(v) { o.v = clamp(v); t.style.setProperty('--v', o.v); t.setAttribute('aria-valuenow', Math.round(o.v * 100)); } };
  t.addEventListener('pointerdown', e => { const b = t.getBoundingClientRect(); drag(e, v => { o.set((v.clientX - b.left - 11) / (b.width - 22)); on(o.v); }, () => done?.()); });
  t.addEventListener('keydown', e => { const d = { ArrowRight: .04, ArrowUp: .04, ArrowLeft: -.04, ArrowDown: -.04 }[e.key]; if (!d) return; e.preventDefault(); e.stopPropagation(); o.set(o.v + d); on(o.v); done?.(); });
  w.children[0].addEventListener('click', () => { o.set(0); on(0); done?.(); }); w.children[2].addEventListener('click', () => { o.set(1); on(1); done?.(); }); return o;
}

/* seven dots placed the way the flowers sit when the card is open, seen from above */
export const SPOTS = { G: [-1, 0], D: [0, 0], A: [1, 0], E: [-.5, .87], B: [.5, .87], F: [-.5, -.87], C: [.5, -.87] };
export const bouquetSVG = (cols, s = 40, r = .52) => `<svg viewBox="-1.72 -1.56 3.44 3.12" width="${s}" height="${s * .907}" aria-hidden="true">${['F', 'C', 'E', 'B', 'G', 'A', 'D'].map(n => `<circle cx="${SPOTS[n][0]}" cy="${SPOTS[n][1]}" r="${r}" fill="${cols[n] || cols['ABCDEFG'.indexOf(n)]}"/>`).join('')}</svg>`;
export const petalSVG = (fill, s = 40, extra = '') => `<svg viewBox="-.34 -1.04 .68 1.08" height="${s}" aria-hidden="true"><path d="${PETAL_PATH}" fill="${fill}"/>${extra}</svg>`;
export const onDark = h => lum(rgb(h)) < .55 ? '#fff' : '#2b2140';
