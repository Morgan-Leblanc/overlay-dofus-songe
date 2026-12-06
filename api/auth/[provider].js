// GET /api/auth/google | /api/auth/discord : une seule fonction pour les deux connexions
// (l'offre Hobby de Vercel limite un déploiement à 12 fonctions).
const { oauth } = require('../_auth');
const { send } = require('../_lib');

const handlers = { google: oauth('google'), discord: oauth('discord') };

module.exports = (req, res) => {
  const provider = new URL(req.url, 'http://x').pathname.split('/').filter(Boolean).pop();
  const handler = Object.hasOwn(handlers, provider) ? handlers[provider] : null;
  if (!handler) return send(res, 404, { error: 'fournisseur inconnu' });
  return handler(req, res);
};
