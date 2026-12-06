// POST /api/style?k=CLE&o=songes|forge|multi|farm  { style: {…} }  ->  { url }
// L'apparence d'un overlay (couleurs, police, tailles, cases visibles), réglée dans l'atelier de la page Mon overlay.
// Rangée dans « style-<overlay>.json » du dossier de la clé ; /api/images en donne l'adresse, l'overlay la relit.
// Le serveur ne garde qu'un objet simple et court ; chaque overlay revalide champ par champ à la lecture.
const db = require('./_db');
const { folderOf, send, fail, readJson, cleanStyle, multiAllowed, STYLE_KINDS } = require('./_lib');

module.exports = async (req, res) => {
  const url = new URL(req.url, 'http://x');
  const folder = folderOf(url.searchParams.get('k'));
  const kind = url.searchParams.get('o');
  if (!folder) return send(res, 400, { error: 'clé invalide' });
  if (!STYLE_KINDS.includes(kind)) return send(res, 400, { error: 'overlay inconnu' });
  if (req.method !== 'POST') return send(res, 405, { error: 'méthode non autorisée' });
  if (kind === 'multi' && !multiAllowed(folder)) return send(res, 403, { error: "l'overlay multi n'est pas inclus avec cette clé" });
  const style = cleanStyle((await readJson(req, 6000)).style);
  if (!style) return send(res, 400, { error: 'réglages invalides' });
  try {
    const file = await db.put(folder + 'style-' + kind + '.json', JSON.stringify(style), 'application/json');
    send(res, 200, { url: file.url });
  } catch (e) {
    fail(res, 'style', e);
  }
};
