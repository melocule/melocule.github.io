// The world outside the page: saving files and keeping cards that were sent as links.
// On claude.ai the page asks its host. On any other web server the browser does the saving, and links need a
// small store (see store.js, or set window.CARD_STORE = { put: async blob => id, get: async id => object } yourself).
import { shop } from './store.js?v=169493f0';
export const hosted = !!window.claude?.use;
const got = {};
export const use = (name, ms = 9000) => got[name] ||= !hosted ? Promise.resolve(null) : Promise.race([window.claude.use(name).catch(() => null), new Promise(r => setTimeout(r, ms, null))]).then(v => { if (!v) delete got[name]; return v; });
if (hosted) for (const n of ['downloads', 'assets', 'ui', 'user']) use(n); // ask early, so the answer is there when a button is pressed

const apple = /iPad|iPhone|iPod/.test(navigator.userAgent) || (navigator.platform == 'MacIntel' && navigator.maxTouchPoints > 1);
const inApp = /Instagram|FBAN|FBAV|FB_IAB|musical_ly|Bytedance|TikTok|Snapchat|Pinterest|LinkedInApp|MicroMessenger|XiaoHongShu|\bLine\//i.test(navigator.userAgent); // opened inside another app, where ordinary downloads go nowhere
/* -> 'saved', 'no' (the person said no) or 'blocked' (this view cannot save files) */
export async function saveFile(filename, blob) {
  if (!hosted && (apple || inApp)) { // the sheet people know from Procreate: save to Files or Photos, print, AirDrop
    const f = new File([blob], filename, { type: blob.type }); if (navigator.canShare?.({ files: [f] })) try { await navigator.share({ files: [f] }); return 'saved'; } catch (e) { if (e?.name == 'AbortError') return 'no'; } if (inApp) return 'blocked'; // took too long to be allowed, or not offered here: the ordinary way
  }
  if (!hosted) { const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = filename; document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 60000); return 'saved'; }
  const d = await use('downloads'); if (!d) return 'blocked';
  try { await d.save({ filename, data: blob }); return 'saved'; } catch (e) { return e?.code == 'declined' || e?.code == 'rate_limited' ? 'no' : 'blocked'; }
}

/* cards sent as links */
const store = () => window.CARD_STORE || (hosted ? null : shop);
export async function canSend() { return !!store() || !!(await use('assets')); }
export async function putCard(obj) { // -> id for the link
  const blob = new Blob([JSON.stringify(obj)], { type: 'application/json' }); if (store()) return store().put(blob); const a = await use('assets'); if (!a) throw new Error('nowhere to keep it');
  for (let i = 0; ; i++) try { return (await a.upload(blob, { type: 'application/json' })).id; } catch (e) { if (i || e?.code != 'store_unavailable') throw e; await new Promise(r => setTimeout(r, 1200)); }
}
export async function getCard(id) { if (store()) return store().get(id); const r = await fetch('/_blob/' + id); if (!r.ok) throw new Error('no such card'); return r.json(); }
// Only plain letters, digits and hyphens survive in a shared link.
export const toHash = id => 'card-' + id.replace(/_/g, '--'), fromHash = h => /^#card-[A-Za-z0-9-]{4,}$/.test(h) ? h.slice(6).replace(/--/g, '_') : null;
/* the address to hand to someone. On claude.ai the page sits in a frame named after its id, and its public address is that id written shorter */
const B58 = '123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz', idOf = h => /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}(?=\.)/.exec(h)?.[0];
export function plainLink(hash = location.hash) { if (!hosted) return home(document.documentElement.dataset.cards || '') + hash; const id = idOf(location.hostname); if (!id) return null; let n = BigInt('0x' + id.replace(/-/g, '')), s = ''; while (n) { s = B58[Number(n % 58n)] + s; n /= 58n; } return 'https://claude.ai/artifact/' + s + hash; }
export const home = (sub = '') => new URL(sub || '.', document.baseURI).href.split(/[?#]/)[0]; // where the studio lives
/* the host's own share sheet: change(state) says who can open the page; open() shows the sheet */
export async function shareSheet(at, change) { const ui = await use('ui'); if (!ui?.share) return null; try { let s = null; const c = await ui.share({ at, change(v) { s = v; change(v); } }); return { open: () => c.set({ open: !s?.open }), release: () => c.release?.(), get state() { return s; } }; } catch { return null; } }
