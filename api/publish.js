// POST /api/publish?k=CLE   corps JSON { name, author }
// Propose les images actuelles de l'utilisateur à la galerie. Le design reste en attente jusqu'à validation.
const { list, copy } = require('@vercel/blob');
const { folderOf, ownerOf, clean, b64, designsFrom, readJson, copyOpts, send } = require('./_lib');

module.exports = async (req, res) => {
  if (req.method !== 'POST') return send(res, 405, { error: 'méthode non autorisée' });
  const key = new URL(req.url, 'http://x').searchParams.get('k');
  const folder = folderOf(key);
  if (!folder) return send(res, 400, { error: 'clé invalide' });
  const body = await readJson(req);
  const name = clean(body.name, 40), author = clean(body.author, 24);
  if (name.length < 3) return send(res, 400, { error: 'donne un nom à ton design (3 caractères minimum)' });
  try {
    const mine = (await list({ prefix: folder, limit: 10 })).blobs;
    const back = mine.find((b) => b.pathname.startsWith(folder + 'back.'));
    const front = mine.find((b) => b.pathname.startsWith(folder + 'front.'));
    if (!back) return send(res, 400, { error: 'ajoute d\'abord une image derrière le compteur' });
    const owner = ownerOf(key);
    const pending = designsFrom((await list({ prefix: 'pending/', limit: 1000 })).blobs, 'pending');
    if (pending.filter((d) => d.owner === owner).length >= 3) return send(res, 429, { error: 'tu as déjà 3 designs en attente de validation' });
    if (pending.length >= 200) return send(res, 429, { error: 'trop de designs en attente, réessaie plus tard' });
    const id = Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
    const dir = `pending/${id}~${b64.enc({ n: name, a: author || 'Anonyme', o: owner })}/`;
    await copy(back.url, dir + 'back.' + back.pathname.split('.').pop(), copyOpts);
    if (front) await copy(front.url, dir + 'front.' + front.pathname.split('.').pop(), copyOpts);
    send(res, 200, { ok: true, id });
  } catch (e) { send(res, 500, { error: 'stockage indisponible' }); }
};
