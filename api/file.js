// GET /api/file?p=<chemin>&v=<version>   ->  le fichier (image de l'overlay, apparence de l'atelier, design de la galerie)
// Seuls les chemins connus sont servis : les fichiers techniques (pseudos, comptes rattachés) restent privés.
// Avec la bonne version (?v=), l'adresse ne change jamais de contenu : le navigateur et le CDN la gardent un an.
const db = require('./_db');
const { send, fail, STYLE_KINDS } = require('./_lib');

const IMG = '(?:png|jpg|webp)';
const ALLOWED = new RegExp('^(?:'
  + `u/[0-9a-f]{40}/(?:(?:back|front|forgeBack|forgeFront)\\.${IMG}|style-(?:${STYLE_KINDS.join('|')})\\.json)`
  + `|(?:gallery|pending)/[a-z0-9]{6,24}~[A-Za-z0-9_-]{1,600}/(?:(?:back|front)\\.${IMG}|style\\.json)`
  + ')$');
// le type vient de l'extension (fixée par le serveur après lecture des octets), jamais de ce qui a été envoyé
const TYPES = { png: 'image/png', jpg: 'image/jpeg', webp: 'image/webp', json: 'application/json; charset=utf-8' };

module.exports = async (req, res) => {
  if (req.method !== 'GET' && req.method !== 'HEAD') return send(res, 405, { error: 'méthode non autorisée' });
  const q = new URL(req.url, 'http://x').searchParams;
  const path = q.get('p') || '';
  if (!ALLOWED.test(path)) return send(res, 400, { error: 'fichier invalide' });
  try {
    const f = await db.get(path);
    if (!f) return send(res, 404, { error: 'fichier introuvable' });
    const version = String(f.uploadedAt.getTime());
    res.statusCode = 200;
    res.setHeader('Content-Type', TYPES[path.split('.').pop()]);
    res.setHeader('X-Content-Type-Options', 'nosniff');
    // rien ne s'exécute jamais depuis ces fichiers, même ouverts directement
    res.setHeader('Content-Security-Policy', "default-src 'none'; style-src 'unsafe-inline'; sandbox");
    res.setHeader('ETag', '"' + version + '"');
    res.setHeader('Cache-Control', q.get('v') === version
      ? 'public, max-age=31536000, s-maxage=31536000, immutable'
      : 'public, max-age=60, s-maxage=60');
    if (req.headers['if-none-match'] === '"' + version + '"') { res.statusCode = 304; return res.end(); }
    res.setHeader('Content-Length', String(f.body.length));
    res.end(req.method === 'HEAD' ? undefined : f.body);
  } catch (e) {
    fail(res, 'file', e);
  }
};
