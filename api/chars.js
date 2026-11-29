// POST /api/chars?k=CLE  { chars: ["Nom", ...] }  ->  { chars }
// Les pseudos des personnages du joueur : ils servent à ne compter que SES drops dans l'écran de fin de combat.
// Ils sont rangés dans le nom d'un fichier vide (« chars~<infos> »), comme les infos des designs : la liste du dossier suffit à les relire.
const { put, list, del } = require('@vercel/blob');
const { folderOf, send, readJson, b64, cleanChars } = require('./_lib');

module.exports = async (req, res) => {
  const folder = folderOf(new URL(req.url, 'http://x').searchParams.get('k'));
  if (!folder) return send(res, 400, { error: 'clé invalide' });
  if (req.method !== 'POST') return send(res, 405, { error: 'méthode non autorisée' });
  try {
    const chars = cleanChars((await readJson(req, 2000)).chars);
    const { blobs } = await list({ prefix: folder + 'chars~', limit: 10 });
    if (blobs.length) await del(blobs.map((b) => b.url));
    if (chars.length) await put(folder + 'chars~' + b64.enc(chars), '-', { access: 'public', addRandomSuffix: false, allowOverwrite: true, contentType: 'text/plain' });
    send(res, 200, { chars });
  } catch (e) {
    send(res, 500, { error: 'stockage indisponible' });
  }
};
