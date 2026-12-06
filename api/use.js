// POST /api/use?k=CLE&id=ID   ->  applique un design de la galerie à l'overlay pour lequel il est fait
// Seules les images de cet overlay (et son apparence, si le design en a une) sont remplacées.
const db = require('./_db');
const { folderOf, designsFrom, OVERLAY_SLOTS, send, fail } = require('./_lib');

module.exports = async (req, res) => {
  if (req.method !== 'POST') return send(res, 405, { error: 'méthode non autorisée' });
  const q = new URL(req.url, 'http://x').searchParams;
  const folder = folderOf(q.get('k')), id = q.get('id') || '';
  if (!folder) return send(res, 400, { error: 'clé invalide' });
  if (!/^[a-z0-9]{6,24}$/.test(id)) return send(res, 400, { error: 'design invalide' });
  try {
    const d = designsFrom(await db.list(`gallery/${id}~`, 10), 'gallery')[0];
    if (!d) return send(res, 404, { error: 'design introuvable' });
    const slots = OVERLAY_SLOTS[d.kind];
    const styleFile = folder + 'style-' + d.kind + '.json';
    const old = (await db.list(folder, 20)).filter((b) =>
      b.pathname.startsWith(folder + slots.back + '.') || b.pathname.startsWith(folder + slots.front + '.') || (d.style && b.pathname === styleFile));
    if (old.length) await db.del(old.map((b) => b.pathname));
    await db.copy(d.backPath, folder + slots.back + '.' + d.backPath.split('.').pop());
    if (d.front) await db.copy(d.frontPath, folder + slots.front + '.' + d.frontPath.split('.').pop());
    if (d.style) await db.copy(d.stylePath, styleFile);
    send(res, 200, { ok: true, kind: d.kind });
  } catch (e) { fail(res, 'use', e); }
};
