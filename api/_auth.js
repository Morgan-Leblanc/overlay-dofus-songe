// Connexion par Discord ou Google (OAuth, « code flow ») et session par cookie signé.
// Le site ne voit jamais de mot de passe : il reçoit seulement l'identifiant et le nom affiché du compte.
// (fichier préfixé « _ » : ce n'est pas une route)
const crypto = require('crypto');
const { put, list, del } = require('@vercel/blob');
const { folderOf } = require('./_lib');

const secret = () => process.env.SESSION_SECRET || process.env.ADMIN_KEY || '';
const ready = () => secret().length >= 12;
const mac = (s) => crypto.createHmac('sha256', secret()).update(s).digest();

const PROVIDERS = {
  discord: {
    label: 'Discord', id: () => process.env.DISCORD_CLIENT_ID, secret: () => process.env.DISCORD_CLIENT_SECRET,
    authorize: 'https://discord.com/oauth2/authorize', token: 'https://discord.com/api/oauth2/token', me: 'https://discord.com/api/users/@me', scope: 'identify',
    user: (j) => ({ id: j.id, name: j.global_name || j.username }),
  },
  google: {
    label: 'Google', id: () => process.env.GOOGLE_CLIENT_ID, secret: () => process.env.GOOGLE_CLIENT_SECRET,
    authorize: 'https://accounts.google.com/o/oauth2/v2/auth', token: 'https://oauth2.googleapis.com/token', me: 'https://openidconnect.googleapis.com/v1/userinfo', scope: 'openid profile',
    user: (j) => ({ id: j.sub, name: j.name || j.given_name }),
  },
};
const enabled = (p) => !!(PROVIDERS[p] && PROVIDERS[p].id() && PROVIDERS[p].secret() && ready());

// ---------- cookies ----------
function cookies(req) {
  const out = {};
  for (const part of String(req.headers.cookie || '').split(';')) { const i = part.indexOf('='); if (i > 0) out[part.slice(0, i).trim()] = part.slice(i + 1).trim(); }
  return out;
}
const cookie = (name, value, maxAge) => `${name}=${value}; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=${maxAge}`;
const origin = (req) => 'https://' + req.headers.host;

// ---------- session : « données.signature », 30 jours ----------
const DAYS = 30;
function makeSession(uid, name) {
  const body = Buffer.from(JSON.stringify({ uid, name: String(name || 'Joueur').replace(/[\u0000-\u001f<>]/g, '').slice(0, 40), exp: Date.now() + DAYS * 864e5 })).toString('base64url');
  return cookie('songes_session', body + '.' + mac('session:' + body).toString('base64url'), DAYS * 86400);
}
function readSession(req) {
  if (!ready()) return null;
  const [body, sig] = String(cookies(req).songes_session || '').split('.');
  if (!body || !sig) return null;
  const want = mac('session:' + body), got = Buffer.from(sig, 'base64url');
  if (got.length !== want.length || !crypto.timingSafeEqual(got, want)) return null;
  try { const s = JSON.parse(Buffer.from(body, 'base64url').toString('utf8')); return s.exp > Date.now() && /^(discord|google):[0-9]{5,30}$/.test(s.uid) ? s : null; } catch (e) { return null; }
}
const clearSession = () => cookie('songes_session', '', 0);
// administrateurs : liste d'identifiants dans la variable ADMIN_USERS (ex. « discord:123456789,google:1098765 »)
const isAdminUser = (uid) => String(process.env.ADMIN_USERS || '').split(',').map((s) => s.trim()).filter(Boolean).includes(uid);
const sessionAdmin = (req) => { const s = readSession(req); return !!(s && isAdminUser(s.uid)); };

// ---------- clé d'overlay du compte ----------
// Par défaut elle est calculée à partir de l'identifiant (rien à stocker). Si le joueur avait déjà un overlay,
// sa clé est rattachée au compte : elle est rangée chiffrée dans le nom d'un fichier vide.
const derivedKey = (uid) => mac('key:' + uid).toString('base64url');
const linkDir = (uid) => 'links/' + mac('link:' + uid).toString('hex').slice(0, 40) + '/';
const linkAes = () => crypto.createHash('sha256').update('link-aes:' + secret()).digest();
async function linkedKey(uid) {
  const { blobs } = await list({ prefix: linkDir(uid), limit: 5 });
  for (const b of blobs) {
    try {
      const raw = Buffer.from(b.pathname.slice(linkDir(uid).length), 'base64url');
      const d = crypto.createDecipheriv('aes-256-gcm', linkAes(), raw.subarray(0, 12)); d.setAuthTag(raw.subarray(12, 28));
      const key = Buffer.concat([d.update(raw.subarray(28)), d.final()]).toString('utf8');
      if (folderOf(key)) return key;
    } catch (e) {}
  }
  return null;
}
async function linkKey(uid, key) {
  const { blobs } = await list({ prefix: linkDir(uid), limit: 5 });
  if (blobs.length) await del(blobs.map((b) => b.url));
  const iv = crypto.randomBytes(12), c = crypto.createCipheriv('aes-256-gcm', linkAes(), iv);
  const ct = Buffer.concat([c.update(key, 'utf8'), c.final()]);
  await put(linkDir(uid) + Buffer.concat([iv, c.getAuthTag(), ct]).toString('base64url'), '-', { access: 'public', addRandomSuffix: false, contentType: 'text/plain' });
}

// ---------- aller-retour OAuth ----------
function redirect(res, to, setCookies) {
  res.statusCode = 302; if (setCookies) res.setHeader('Set-Cookie', setCookies);
  res.setHeader('Location', to); res.setHeader('Cache-Control', 'no-store'); res.end();
}
function oauth(name) {
  return async (req, res) => {
    const P = PROVIDERS[name], q = new URL(req.url, 'http://x').searchParams, back = origin(req) + '/api/auth/' + name;
    if (!enabled(name)) return redirect(res, '/reglages?login=indisponible');
    if (!q.get('code')) {
      if (q.get('error')) return redirect(res, '/reglages?login=annule');
      const state = crypto.randomBytes(18).toString('base64url');
      const to = P.authorize + '?' + new URLSearchParams({ client_id: P.id(), response_type: 'code', redirect_uri: back, scope: P.scope, state });
      return redirect(res, to, cookie('songes_state', state, 600));
    }
    const state = cookies(req).songes_state || '', given = q.get('state') || '';
    if (state.length < 20 || given.length !== state.length || !crypto.timingSafeEqual(Buffer.from(given), Buffer.from(state))) return redirect(res, '/reglages?login=echec', cookie('songes_state', '', 0));
    try {
      const t = await fetch(P.token, { method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded', Accept: 'application/json' },
        body: new URLSearchParams({ client_id: P.id(), client_secret: P.secret(), grant_type: 'authorization_code', code: q.get('code'), redirect_uri: back }) });
      const tok = await t.json();
      if (!t.ok || !tok.access_token) throw new Error('jeton');
      const m = await fetch(P.me, { headers: { Authorization: 'Bearer ' + tok.access_token } });
      const u = P.user(await m.json());
      if (!m.ok || !/^[0-9]{5,30}$/.test(String(u.id))) throw new Error('profil');
      return redirect(res, '/reglages?login=ok', [makeSession(name + ':' + u.id, u.name), cookie('songes_state', '', 0)]);
    } catch (e) {
      return redirect(res, '/reglages?login=echec', cookie('songes_state', '', 0));
    }
  };
}

module.exports = { PROVIDERS, enabled, readSession, clearSession, isAdminUser, sessionAdmin, derivedKey, linkedKey, linkKey, oauth };
