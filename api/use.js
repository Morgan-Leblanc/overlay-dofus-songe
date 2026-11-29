// POST /api/use?k=CLE&id=ID   ->  applique un design de la galerie à l'overlay de l'utilisateur
const { list, copy, del } = require('@vercel/blob');
const { folderOf, designsFrom, copyOpts, send } = require('./_lib');

module.exports = async (req, res) => {
  if (req.method !== 'POST') return send(res, 405, { error: 'méthode non autorisée' });
  const q = new URL(req.url, 'http://x').searchParams;
  const folder = folderOf(q.get('k')), id = q.get('id') || '';
  if (!folder) return send(res, 400, { error: 'clé invalide' });
  if (!/^[a-z0-9]{6,24}$/.test(id)) return send(res, 400, { error: 'design invalide' });
  try {
    const d = designsFrom((await list({ prefix: `gallery/${id}~`, limit: 10 })).blobs, 'gallery')[0];
    if (!d) return send(res, 404, { error: 'design introuvable' });
    const old = (await list({ prefix: folder, limit: 10 })).blobs;
    if (old.length) await del(old.map((b) => b.url));
    await copy(d.back, folder + 'back.' + d.backPath.split('.').pop(), copyOpts);
    if (d.front) await copy(d.front, folder + 'front.' + d.frontPath.split('.').pop(), copyOpts);
    send(res, 200, { ok: true });
  } catch (e) { send(res, 500, { error: 'stockage indisponible' }); }
};
