// Modération, réservée à l'administrateur (variable d'environnement ADMIN_KEY).
// L'administrateur est reconnu par sa connexion (identifiant listé dans ADMIN_USERS), ou à défaut par la clé ADMIN_KEY.
// GET  /api/moderate?admin=CLE                          -> { pending: [...], published: [...] }
// POST /api/moderate?admin=CLE&id=ID&action=approve     -> publie un design en attente
// POST /api/moderate?admin=CLE&id=ID&action=reject      -> supprime un design en attente
// POST /api/moderate?admin=CLE&id=ID&action=remove      -> retire un design de la galerie
const db = require('./_db');
const { designsFrom, isAdmin, adminReady, publicDesign, send, fail } = require('./_lib');
const { sessionAdmin, readSession } = require('./_auth');

module.exports = async (req, res) => {
  const q = new URL(req.url, 'http://x').searchParams;
  if (sessionAdmin(req)) { /* connecté en tant qu'administrateur */ }
  else if (readSession(req) && !q.get('admin')) return send(res, 403, { error: 'Ton compte n\'est pas administrateur. Ajoute ton identifiant (affiché sur la page Mon overlay) dans la variable ADMIN_USERS de Vercel, puis redéploie.' });
  else if (!q.get('admin')) return send(res, 401, { error: 'Connecte-toi sur la page Mon overlay avec ton compte administrateur.' });
  else if (!adminReady()) return send(res, 503, { error: 'ADMIN_KEY est absente ou fait moins de 12 caractères dans Vercel (Settings > Environment Variables, environnement Production). Corrige-la puis redéploie.' });
  else if (!isAdmin(q.get('admin'))) return send(res, 403, { error: 'Clé refusée : ce n\'est pas la valeur de ADMIN_KEY enregistrée dans Vercel. Ce n\'est pas le mot de passe d\'un compte.' });
  try {
    if (req.method === 'GET') {
      const pending = designsFrom(await db.list('pending/', 1000), 'pending').map(publicDesign);
      const published = designsFrom(await db.list('gallery/', 1000), 'gallery').map(publicDesign);
      return send(res, 200, { pending, published });
    }
    if (req.method !== 'POST') return send(res, 405, { error: 'méthode non autorisée' });
    const id = q.get('id') || '', action = q.get('action');
    if (!/^[a-z0-9]{6,24}$/.test(id)) return send(res, 400, { error: 'design invalide' });
    const zone = action === 'remove' ? 'gallery' : 'pending';
    const d = designsFrom(await db.list(`${zone}/${id}~`, 10), zone)[0];
    if (!d) return send(res, 404, { error: 'design introuvable' });
    if (action === 'approve') {
      const dir = 'gallery/' + d.folder.slice('pending/'.length);
      await db.copy(d.backPath, dir + d.backPath.split('/').pop());
      if (d.front) await db.copy(d.frontPath, dir + d.frontPath.split('/').pop());
      if (d.style) await db.copy(d.stylePath, dir + 'style.json');
    } else if (action !== 'reject' && action !== 'remove') return send(res, 400, { error: 'action invalide' });
    await db.del([d.backPath, d.frontPath, d.stylePath].filter(Boolean));
    send(res, 200, { ok: true });
  } catch (e) { fail(res, 'moderate', e); }
};
