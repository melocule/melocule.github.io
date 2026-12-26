// The finished card to send: a moving picture that goes round for ever, and for iPhones the card in 3D.
// Both are made here on this device and handed to the person to send however they like. Nothing is uploaded.
import { $, el, button } from './ui.js?v=9fc56524';
import { svg } from './icons.js?v=9fc56524';
import { acts, parts } from './studio.js?v=9fc56524';
import { sc, finishStroke } from './app.js?v=9fc56524';
import { saveFile } from './host.js?v=9fc56524';
import { showPicture } from './file.js?v=9fc56524';

const rest = () => new Promise(r => setTimeout(r, 16));
function close() { $('sent')?.remove(); document.body.classList.remove('sending'); }
async function open() {
  if ($('sent')) return close(); finishStroke(true);
  const w = el('div', 'panel', '', { id: 'sent' }), box = el('div', 'env'), bar = el('div', 'making', '<i></i>'), img = el('img', 'off checks', '', { alt: 'Your card opening and closing' });
  const x = button('close', 'Close', close), row = el('div', 'row'), save = button('save', 'Save the moving picture', null, 'big off'), three = button('cube', 'Save the card in 3D, for iPhone', null, 'off');
  box.append(img, bar); row.append(save, three); w.append(x, box, row); document.body.classList.add('sending'); $('ui').append(w);
  let made = null; const live = () => w.isConnected;
  const put = async (name, blob, btn) => { const r = await saveFile(name, blob); if (r == 'blocked' && blob.type == 'image/gif') showPicture(blob); else if (r != 'no') { const was = btn.innerHTML; btn.innerHTML = svg('check', 30, 2.4); setTimeout(() => btn.innerHTML = was, 1500); } };
  async function show() {
    const { film } = await import('./film.js?v=9fc56524'); made = await film({ rest, at: k => { bar.firstChild.style.width = k * 100 + '%'; if (!live()) throw 'closed'; } });
    img.src = URL.createObjectURL(made); img.classList.remove('off'); bar.classList.add('off'); save.classList.remove('off');
  }
  const fail = e => { if (e == 'closed') return; console.error(e); w.classList.add('shake'); };
  save.addEventListener('click', () => put('Hyacinth card.gif', made, save));
  try {
    await rest(); await show(); if (!live()) return; await rest(); // then the 3D card, ready for when it is asked for
    const { usdz } = await import('./usdz.js?v=9fc56524'); const model = await usdz({ rest, open: sc.open }); if (!live()) return; three.classList.remove('off'); three.addEventListener('click', () => put('Hyacinth card.usdz', model, three));
  } catch (e) { fail(e); }
}
export function startSharing() { acts.film = open; const old = acts.stage; acts.stage = (n, p) => { old?.(n, p); if (n != 'done') close(); }; }
