// A ghost hand (or pencil) that shows what to do instead of saying it.
import { el, $ } from './ui.js?v=169493f0';
import { wait } from './state.js?v=169493f0';
import { smooth, mix } from './m.js?v=169493f0';
const HAND = '<svg viewBox="0 0 64 80" width="74" height="92" style="left:-24px;top:-3px"><path d="M21 6.500c0-3 2.300-5 5-5s5 2 5 5V33l14.600 3.200c5.600 1.200 8.800 5.800 8 11.400L51.400 62c-1.200 8.400-6.600 13.500-15 13.500h-7.900c-4.600 0-7.700-1.700-10.200-5.300L5.500 51.600c-2-2.900-1.600-6.200.8-8.100 2.500-1.900 5.800-1.400 8 1.100l6.700 7.600z" fill="#fff" stroke="#2d2340" stroke-width="3.200" stroke-linejoin="round"/><path d="M31 33v9M40 35v8.500M48 38.500V46" fill="none" stroke="#2d2340" stroke-width="2.600" stroke-linecap="round" opacity=".35"/></svg>';
const PENCIL = '<svg viewBox="0 0 150 150" width="150" height="150" style="left:0;top:-150px"><g transform="translate(0 150) rotate(-47)"><path d="M0 0 25-8.500V8.500z" fill="#e8e4ee" stroke="#2d2340" stroke-width="2.600" stroke-linejoin="round"/><path d="M0 0 8.500-2.900V2.900z" fill="#2d2340"/><rect x="25" y="-8.500" width="128" height="17" rx="6" fill="#fff" stroke="#2d2340" stroke-width="2.600"/><path d="M27-3h122" stroke="#d9d2e6" stroke-width="3.400" stroke-linecap="round"/></g></svg>';
export function hand(kind = 'hand') {
  const e = el('div', 'off', `<span class="tapring"></span><span class="who2">${kind == 'pencil' ? PENCIL : HAND}</span>`, { class: 'off ghosthand' }), o = { x: innerWidth / 2, y: innerHeight * .8, el: e, dead: false }; $('over').append(e); let job = 0;
  const put = () => { e.style.transform = `translate(${o.x}px,${o.y}px)`; }; put();
  o.kind = k => { e.querySelector('.who2').innerHTML = k == 'pencil' ? PENCIL : HAND; };
  o.at = (x, y) => { o.x = x; o.y = y; put(); };
  o.show = async (x, y, ms = 480) => { const was = e.classList.contains('off'); if (was) { o.at(x + 46, y + 70); e.classList.remove('off'); } await o.move(x, y, ms); };
  o.hide = () => { job++; e.classList.add('off'); e.classList.remove('press'); };
  o.move = (x, y, ms = 500, bow = 0) => new Promise(done => { const me = ++job, x0 = o.x, y0 = o.y, t0 = performance.now(), f = t => { if (me != job || o.dead) return done(false); const k = Math.min(1, (t - t0) / ms), q = smooth(k); o.at(mix(x0, x, q), mix(y0, y, q) - Math.sin(Math.PI * q) * bow); k < 1 ? requestAnimationFrame(f) : done(true); }; requestAnimationFrame(f); });
  o.press = v => e.classList.toggle('press', v); o.tap = async () => { e.classList.remove('tap'); void e.offsetWidth; e.classList.add('tap', 'press'); await wait(170); e.classList.remove('press'); await wait(150); }; o.stop = () => { job++; }; o.remove = () => { o.dead = true; job++; e.remove(); }; return o;
}
