// POST /api/publish?k=CLE&o=songes|forge   corps JSON { name, author }
// Propose les images actuelles de l'overlay (et son apparence réglée dans l'atelier) à la galerie.
// Le design reste en attente jusqu'à validation.
const { list, copy } = require('@vercel/blob');
const { folderOf, ownerOf, clean, b64, designsFrom, readJson, copyOpts, OVERLAY_SLOTS, overlayOf, send } = require('./_lib');

module.exports = async (req, res) => {
  if (req.method !== 'POST') return send(res, 405, { error: 'méthode non autorisée' });
  const q = new URL(req.url, 'http://x').searchParams;
  const key = q.get('k'), kind = overlayOf(q.get('o'));
  const folder = folderOf(key);
  if (!folder) return send(res, 400, { error: 'clé invalide' });
  const body = await readJson(req);
  const name = clean(body.name, 40), author = clean(body.author, 24);
  if (name.length < 3) return send(res, 400, { error: 'donne un nom à ton design (3 caractères minimum)' });
  try {
    const mine = (await list({ prefix: folder, limit: 20 })).blobs;
    const slots = OVERLAY_SLOTS[kind];
    const back = mine.find((b) => b.pathname.startsWith(folder + slots.back + '.'));
    const front = mine.find((b) => b.pathname.startsWith(folder + slots.front + '.'));
    const style = mine.find((b) => b.pathname === folder + 'style-' + kind + '.json');
    if (!back) return send(res, 400, { error: `ajoute d'abord une image derrière ${kind === 'forge' ? 'la carte' : 'le compteur'}` });
    const owner = ownerOf(key);
    const pending = designsFrom((await list({ prefix: 'pending/', limit: 1000 })).blobs, 'pending');
    if (pending.filter((d) => d.owner === owner).length >= 3) return send(res, 429, { error: 'tu as déjà 3 designs en attente de validation' });
    if (pending.length >= 200) return send(res, 429, { error: 'trop de designs en attente, réessaie plus tard' });
    const id = Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
    const meta = { n: name, a: author || 'Anonyme', o: owner };
    if (kind === 'forge') meta.k = 'forge';
    const dir = `pending/${id}~${b64.enc(meta)}/`;
    await copy(back.url, dir + 'back.' + back.pathname.split('.').pop(), copyOpts);
    if (front) await copy(front.url, dir + 'front.' + front.pathname.split('.').pop(), copyOpts);
    if (style) await copy(style.url, dir + 'style.json', { ...copyOpts, contentType: 'application/json' });
    send(res, 200, { ok: true, id });
  } catch (e) { send(res, 500, { error: 'stockage indisponible' }); }
};
