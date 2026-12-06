// POST /api/chars?k=CLE  { chars: ["Nom", ...] }  ->  { chars }
// Les pseudos des personnages du joueur : ils servent à ne compter que SES drops dans l'écran de fin de combat.
// Ils sont rangés dans le nom d'un fichier vide (table files) (« chars~<infos> »), comme les infos des designs : la liste du dossier suffit à les relire.
const db = require('./_db');
const { folderOf, send, fail, readJson, b64, cleanChars } = require('./_lib');

module.exports = async (req, res) => {
  const folder = folderOf(new URL(req.url, 'http://x').searchParams.get('k'));
  if (!folder) return send(res, 400, { error: 'clé invalide' });
  if (req.method !== 'POST') return send(res, 405, { error: 'méthode non autorisée' });
  try {
    const chars = cleanChars((await readJson(req, 2000)).chars);
    const old = await db.list(folder + 'chars~', 10);
    if (old.length) await db.del(old.map((b) => b.pathname));
    if (chars.length) await db.put(folder + 'chars~' + b64.enc(chars), '-', 'text/plain');
    send(res, 200, { chars });
  } catch (e) {
    fail(res, 'chars', e);
  }
};
