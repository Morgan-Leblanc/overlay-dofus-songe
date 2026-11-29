// POST /api/account  { action: 'register' | 'login' | 'delete', pseudo, password, key? }
// Un compte sert à retrouver sa clé d'overlay avec un pseudo et un mot de passe.
// Rien n'est stocké en clair : la clé est chiffrée (AES-256-GCM) avec une clé dérivée du mot de passe
// ET d'un secret du serveur. Le mot de passe lui-même n'est jamais enregistré, sous aucune forme.
const crypto = require('crypto');
const { put, list, del } = require('@vercel/blob');
const { folderOf, send, readJson } = require('./_lib');

const secret = () => process.env.ACCOUNT_SECRET || process.env.ADMIN_KEY || '';
const normPseudo = (p) => (typeof p === 'string' && /^[A-Za-z0-9_-]{3,20}$/.test(p) ? p.toLowerCase() : null);
const pathOf = (pseudo) => 'accounts/' + crypto.createHmac('sha256', secret()).update('pseudo:' + pseudo).digest('hex').slice(0, 40) + '.json';
const derive = (pseudo, password) => new Promise((ok, ko) => {
  const salt = crypto.createHmac('sha256', secret()).update('salt:' + pseudo).digest();
  crypto.scrypt(password, salt, 32, { N: 1 << 15, r: 8, p: 1, maxmem: 64 * 1024 * 1024 }, (e, k) => (e ? ko(e) : ok(k)));
});
async function find(pathname) {
  const { blobs } = await list({ prefix: pathname, limit: 1 });
  return blobs.find((b) => b.pathname === pathname) || null;
}
async function open(blob, dk) {
  const r = await fetch(blob.url + '?t=' + Date.now(), { cache: 'no-store' });
  if (!r.ok) throw new Error('lecture');
  const j = await r.json();
  const d = crypto.createDecipheriv('aes-256-gcm', dk, Buffer.from(j.iv, 'base64'));
  d.setAuthTag(Buffer.from(j.tag, 'base64'));
  return Buffer.concat([d.update(Buffer.from(j.ct, 'base64')), d.final()]).toString('utf8');   // lève une erreur si le mot de passe est faux
}

module.exports = async (req, res) => {
  if (req.method !== 'POST') return send(res, 405, { error: 'méthode refusée' });
  if (secret().length < 12) return send(res, 503, { error: 'comptes non configurés' });
  const body = await readJson(req, 2000);
  const pseudo = normPseudo(body.pseudo), password = body.password;
  if (!pseudo) return send(res, 400, { error: 'Pseudo : 3 à 20 caractères, lettres, chiffres, - ou _.' });
  if (typeof password !== 'string' || password.length < 8 || password.length > 200) return send(res, 400, { error: 'Mot de passe : 8 caractères minimum.' });
  try {
    const pathname = pathOf(pseudo), existing = await find(pathname), dk = await derive(pseudo, password);
    if (body.action === 'register') {
      if (existing) return send(res, 409, { error: 'Ce pseudo est déjà pris.' });
      const key = folderOf(body.key) ? body.key : crypto.randomBytes(24).toString('base64url');
      const iv = crypto.randomBytes(12), c = crypto.createCipheriv('aes-256-gcm', dk, iv);
      const ct = Buffer.concat([c.update(key, 'utf8'), c.final()]);
      const doc = JSON.stringify({ v: 1, iv: iv.toString('base64'), ct: ct.toString('base64'), tag: c.getAuthTag().toString('base64') });
      try { await put(pathname, doc, { access: 'public', addRandomSuffix: false, allowOverwrite: false, contentType: 'application/json', cacheControlMaxAge: 60 }); }
      catch (e) { return send(res, 409, { error: 'Ce pseudo est déjà pris.' }); }
      return send(res, 200, { key, pseudo });
    }
    if (body.action === 'login' || body.action === 'delete') {
      let key = null;
      if (existing) { try { key = await open(existing, dk); } catch (e) { key = null; } }
      if (!folderOf(key)) return send(res, 401, { error: 'Pseudo ou mot de passe incorrect.' });
      if (body.action === 'delete') { await del(existing.url); return send(res, 200, { deleted: true }); }
      return send(res, 200, { key, pseudo });
    }
    return send(res, 400, { error: 'action inconnue' });
  } catch (e) {
    return send(res, 500, { error: 'stockage indisponible' });
  }
};
