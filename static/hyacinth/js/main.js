import { initGL } from './gl.js';
import { initPaint } from './paint.js';
import { initWorld } from './world.js';
import { $ } from './ui.js';
const ok = initGL($('gl'));
if (!ok) { document.body.innerHTML = '<p style="position:absolute;inset:0;display:grid;place-items:center;padding:24px;text-align:center;color:#2d2340;font-size:18px">This needs a browser with 3D graphics (WebGL 2) switched on.</p>'; throw new Error('no webgl2'); }
$('gl').addEventListener('webglcontextlost', e => { // tablets may drop the drawing board while the page sleeps: come back with what was kept
  e.preventDefault(); document.body.classList.add('boot'); let t = 0; try { t = +sessionStorage.getItem('again') || 0; sessionStorage.setItem('again', Date.now()); } catch { } if (Date.now() - t > 15000) setTimeout(() => location.reload(), 500);
});
initPaint(); initWorld();
const app = await import('./app.js'), studio = await import('./studio.js'), lines = await import('./lines.js'), file = await import('./file.js'), steps = await import('./steps.js'), printing = await import('./printing.js'), gift = await import('./gift.js'), guide = await import('./guide.js'), brushfile = await import('./brushfile.js');
studio.acts.key = e => steps.stepKey(e);
app.start(); studio.build(); file.startFiles(); printing.startPrinting(); guide.startGuide(); brushfile.startBrushes();
Object.assign(window, { app, studio, steps, file, gift, guide, brushfile });                      // handy in the console, used by the tests
await file.openShelf_(); await brushfile.recallBrushes();
async function studioOpens() { // where the person left off, or the first-visit tour
  const last = await file.recall('last'); if (last && await file.takeOut(last)) { studio.freeUI(); return app.goStage('color', { fresh: true }); }
  const skip = guide.seen() || /[?&]skip/.test(location.search); await file.freshCard(skip); if (skip) { studio.freeUI(); app.goStage('color', { fresh: true }); } else guide.begin();
}
const mail = await gift.receive(studioOpens);
if (!mail) await studioOpens();
document.body.classList.remove('boot');
