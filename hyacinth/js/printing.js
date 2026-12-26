// The print button: a PDF of the person's design with the glue helpers added, then the folding steps.
import { printPDF, printPictures } from './print.js?v=9fc56524';
import { saveFile } from './host.js?v=9fc56524';
import { pack, showPicture } from './file.js?v=9fc56524';
import { acts } from './studio.js?v=9fc56524';
import { finishStroke } from './app.js?v=9fc56524';
import { wait } from './state.js?v=9fc56524';
export async function print(btn) {
  if (print.busy) return; print.busy = true; btn?.classList.add('wait');
  try { finishStroke(true); await wait(40); const b = await printPDF({ extra: await pack(), rest: () => wait(0) }), r = await saveFile('Hyacinth card to print.pdf', b); if (r == 'blocked') showPicture(...await printPictures()); else if (r == 'saved') acts.steps?.(); }
  catch (e) { console.error(e); btn?.classList.add('shake'); setTimeout(() => btn?.classList.remove('shake'), 500); } finally { print.busy = false; btn?.classList.remove('wait'); }
}
export function startPrinting() { acts.print = b => print(b?.classList ? b : null); }
