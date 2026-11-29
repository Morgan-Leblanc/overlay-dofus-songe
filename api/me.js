// GET  /api/me                              -> { providers: { discord, google }, user: null | { uid, name, provider, admin, key, linked } }
// POST /api/me  { action: 'link', key }     -> rattache un overlay existant au compte connecté
// POST /api/me  { action: 'logout' }        -> déconnexion
const { send, readJson, folderOf } = require('./_lib');
const { PROVIDERS, enabled, readSession, clearSession, isAdminUser, derivedKey, linkedKey, linkKey } = require('./_auth');

module.exports = async (req, res) => {
  const s = readSession(req);
  const providers = { discord: enabled('discord'), google: enabled('google') };
  try {
    if (req.method === 'GET') {
      if (!s) return send(res, 200, { providers, user: null });
      const linked = await linkedKey(s.uid);
      return send(res, 200, { providers, user: { uid: s.uid, name: s.name, provider: PROVIDERS[s.uid.split(':')[0]].label, admin: isAdminUser(s.uid), key: linked || derivedKey(s.uid), linked: !!linked } });
    }
    if (req.method !== 'POST') return send(res, 405, { error: 'méthode non autorisée' });
    // une requête qui change quelque chose doit venir du site lui-même
    const from = req.headers.origin; if (from && from !== 'https://' + req.headers.host && from !== 'http://' + req.headers.host) return send(res, 403, { error: 'origine refusée' });
    const body = await readJson(req, 500);
    if (body.action === 'logout') { res.setHeader('Set-Cookie', clearSession()); return send(res, 200, { ok: true }); }
    if (!s) return send(res, 401, { error: 'non connecté' });
    if (body.action === 'link') {
      if (!folderOf(body.key)) return send(res, 400, { error: 'clé invalide' });
      await linkKey(s.uid, body.key);
      return send(res, 200, { key: body.key, linked: true });
    }
    return send(res, 400, { error: 'action inconnue' });
  } catch (e) {
    send(res, 500, { error: 'stockage indisponible' });
  }
};
