// POST /api/use?k=CLE&id=ID   ->  applique un design de la galerie à l'overlay pour lequel il est fait
// Seules les images de cet overlay (et son apparence, si le design en a une) sont remplacées.
const { list, copy, del } = require('@vercel/blob');
const { folderOf, designsFrom, copyOpts, OVERLAY_SLOTS, send } = require('./_lib');

module.exports = async (req, res) => {
  if (req.method !== 'POST') return send(res, 405, { error: 'méthode non autorisée' });
  const q = new URL(req.url, 'http://x').searchParams;
  const folder = folderOf(q.get('k')), id = q.get('id') || '';
  if (!folder) return send(res, 400, { error: 'clé invalide' });
  if (!/^[a-z0-9]{6,24}$/.test(id)) return send(res, 400, { error: 'design invalide' });
  try {
    const d = designsFrom((await list({ prefix: `gallery/${id}~`, limit: 10 })).blobs, 'gallery')[0];
    if (!d) return send(res, 404, { error: 'design introuvable' });
    const slots = OVERLAY_SLOTS[d.kind];
    const styleFile = folder + 'style-' + d.kind + '.json';
    const old = (await list({ prefix: folder, limit: 20 })).blobs.filter((b) =>
      b.pathname.startsWith(folder + slots.back + '.') || b.pathname.startsWith(folder + slots.front + '.') || (d.style && b.pathname === styleFile));
    if (old.length) await del(old.map((b) => b.url));
    await copy(d.back, folder + slots.back + '.' + d.backPath.split('.').pop(), copyOpts);
    if (d.front) await copy(d.front, folder + slots.front + '.' + d.frontPath.split('.').pop(), copyOpts);
    if (d.style) await copy(d.style, styleFile, { ...copyOpts, contentType: 'application/json', cacheControlMaxAge: 60 });
    send(res, 200, { ok: true, kind: d.kind });
  } catch (e) { send(res, 500, { error: 'stockage indisponible' }); }
};
