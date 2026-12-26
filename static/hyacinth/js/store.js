// Where cards sent as links are kept when the studio runs on an ordinary website: one public folder in a Supabase project.
// Visitors may only add a card and open one they have the link to. They cannot list, change or delete any.
const PLACE = { url: 'https://xevdhsqrinckergmtizz.supabase.co', key: 'sb_publishable_RIjIvuzhnRXcU4dc5Z_XKw_klnyCEJv' }; // the project's address (https://….supabase.co) and its publishable key, never the secret one. While empty, the send button stays hidden.
const name = () => { const a = 'abcdefghijkmnpqrstuvwxyz23456789', r = crypto.getRandomValues(new Uint8Array(20)); return Array.from(r, v => a[v % 32]).join(''); };
export const shop = !PLACE.url ? null : {
  async put(blob) { const id = name(), r = await fetch(`${PLACE.url}/storage/v1/object/cards/${id}`, { method: 'POST', headers: { apikey: PLACE.key, 'content-type': 'application/json', 'cache-control': 'max-age=31536000' }, body: blob }); if (!r.ok) throw new Error('not kept: ' + r.status); return id; },
  async get(id) { const r = await fetch(`${PLACE.url}/storage/v1/object/public/cards/${encodeURIComponent(id)}`); if (!r.ok) throw new Error('no such card'); return r.json(); },
};
