// Connexion Discord / Google, session signée, compte relié à un overlay, administrateurs par compte.
import { api, call, cookiesFrom, store, KEY } from './harness.mjs';

const auth = api('_auth'), me = api('me'), moderate = api('moderate');
const discord = api('auth/discord'), google = api('auth/google');
const SECRET = 'secret-de-session-tres-long';

beforeEach(() => {
  store.reset();
  Object.assign(process.env, { SESSION_SECRET: SECRET, DISCORD_CLIENT_ID: 'id', DISCORD_CLIENT_SECRET: 'sec' });
  delete process.env.GOOGLE_CLIENT_ID;
  delete process.env.ADMIN_USERS;
  delete process.env.ADMIN_KEY;
});
afterEach(() => vi.unstubAllGlobals());

/** Aller-retour OAuth complet avec un faux Discord ; renvoie le cookie de session. */
async function login(user = { id: '123456789', global_name: 'Moi' }) {
  const start = await call(discord, { url: '/api/auth/discord' });
  const state = new URL(start.headers.location).searchParams.get('state');
  vi.stubGlobal('fetch', vi.fn(async (url) => {
    if (String(url).includes('oauth2/token')) return new Response(JSON.stringify({ access_token: 'jeton' }));
    return new Response(JSON.stringify(user));
  }));
  const back = await call(discord, { url: `/api/auth/discord?code=abc&state=${state}`, headers: { cookie: cookiesFrom(start) } });
  return { back, cookie: cookiesFrom(back).split('; ').find((c) => c.startsWith('songes_session=')) };
}
const whoami = (cookie) => call(me, { headers: cookie ? { cookie } : {} });

describe('OAuth', () => {
  it('fournisseur non configuré : retour avec « indisponible »', async () => {
    const r = await call(google, { url: '/api/auth/google' });
    expect(r.status).toBe(302);
    expect(r.headers.location).toBe('/reglages?login=indisponible');
  });

  it('sans secret de session assez long, rien n’est activé', async () => {
    process.env.SESSION_SECRET = 'court';
    expect((await call(discord, { url: '/api/auth/discord' })).headers.location).toBe('/reglages?login=indisponible');
  });

  it('départ : redirection vers Discord avec un « state » gardé en cookie', async () => {
    const r = await call(discord, { url: '/api/auth/discord' });
    const to = new URL(r.headers.location);
    expect(to.origin + to.pathname).toBe('https://discord.com/oauth2/authorize');
    expect(to.searchParams.get('redirect_uri')).toBe('https://songes.test/api/auth/discord');
    expect(to.searchParams.get('scope')).toBe('identify');
    expect(r.headers['set-cookie']).toContain('songes_state=' + to.searchParams.get('state'));
    expect(r.headers['set-cookie']).toMatch(/HttpOnly; Secure; SameSite=Lax/);
  });

  it('annulation chez Discord', async () => {
    expect((await call(discord, { url: '/api/auth/discord?error=access_denied' })).headers.location).toBe('/reglages?login=annule');
  });

  it('refuse un retour dont le « state » ne correspond pas (CSRF)', async () => {
    const start = await call(discord, { url: '/api/auth/discord' });
    const r = await call(discord, { url: '/api/auth/discord?code=abc&state=' + 'x'.repeat(24), headers: { cookie: cookiesFrom(start) } });
    expect(r.headers.location).toBe('/reglages?login=echec');
    const none = await call(discord, { url: '/api/auth/discord?code=abc&state=abc' });
    expect(none.headers.location).toBe('/reglages?login=echec');
  });

  it('connexion réussie : session posée, compte reconnu', async () => {
    const { back, cookie } = await login();
    expect(back.headers.location).toBe('/reglages?login=ok');
    const r = await whoami(cookie);
    expect(r.json.providers).toEqual({ discord: true, google: false });
    expect(r.json.user).toMatchObject({ uid: 'discord:123456789', name: 'Moi', provider: 'Discord', admin: false, linked: false });
    expect(r.json.user.key).toMatch(/^[A-Za-z0-9_-]{43}$/);
  });

  it('profil invalide ou jeton refusé : échec propre', async () => {
    expect((await login({ id: 'pas-un-nombre' })).back.headers.location).toBe('/reglages?login=echec');
    const start = await call(discord, { url: '/api/auth/discord' });
    const state = new URL(start.headers.location).searchParams.get('state');
    vi.stubGlobal('fetch', vi.fn(async () => new Response('{}', { status: 400 })));
    const r = await call(discord, { url: `/api/auth/discord?code=abc&state=${state}`, headers: { cookie: cookiesFrom(start) } });
    expect(r.headers.location).toBe('/reglages?login=echec');
  });
});

describe('session', () => {
  it('la clé du compte est stable d’une connexion à l’autre', async () => {
    const a = (await whoami((await login()).cookie)).json.user.key;
    const b = (await whoami((await login()).cookie)).json.user.key;
    expect(a).toBe(b);
    const other = (await whoami((await login({ id: '987654321', username: 'Autre' })).cookie)).json.user;
    expect(other.key).not.toBe(a);
    expect(other.name).toBe('Autre');
  });

  it('refuse un cookie modifié', async () => {
    const { cookie } = await login();
    const [body, sig] = cookie.slice('songes_session='.length).split('.');
    const forged = Buffer.from(JSON.stringify({ uid: 'discord:111111111', name: 'Pirate', exp: Date.now() + 1e9 })).toString('base64url');
    expect((await whoami(`songes_session=${forged}.${sig}`)).json.user).toBeNull();
    expect((await whoami(`songes_session=${body}.${sig.slice(0, -2)}xx`)).json.user).toBeNull();
  });

  it('refuse une session expirée', async () => {
    const { cookie } = await login();
    const now = Date.now();
    vi.spyOn(Date, 'now').mockReturnValue(now + 31 * 864e5);
    expect((await whoami(cookie)).json.user).toBeNull();
    vi.restoreAllMocks();
  });

  it('changer le secret invalide toutes les sessions', async () => {
    const { cookie } = await login();
    process.env.SESSION_SECRET = 'un-autre-secret-tres-long';
    expect((await whoami(cookie)).json.user).toBeNull();
  });

  it('déconnexion : cookie effacé', async () => {
    const r = await call(me, { method: 'POST', body: { action: 'logout' } });
    expect(r.json).toEqual({ ok: true });
    expect(r.headers['set-cookie']).toMatch(/^songes_session=; .*Max-Age=0/);
  });
});

describe('rattacher un overlay existant au compte', () => {
  it('le compte reprend ensuite cette clé', async () => {
    const { cookie } = await login();
    const r = await call(me, { method: 'POST', body: { action: 'link', key: KEY }, headers: { cookie, origin: 'https://songes.test' } });
    expect(r.json).toEqual({ key: KEY, linked: true });
    expect((await whoami(cookie)).json.user).toMatchObject({ key: KEY, linked: true });
    expect(store.paths().join()).not.toContain(KEY);   // la clé est chiffrée dans le stockage
  });

  it('un nouveau rattachement remplace le précédent', async () => {
    const { cookie } = await login();
    const link = (key) => call(me, { method: 'POST', body: { action: 'link', key }, headers: { cookie } });
    await link(KEY);
    await link('ZYXWVUTSRQPONMLKJIHGFEDCBA987654');
    expect((await whoami(cookie)).json.user.key).toBe('ZYXWVUTSRQPONMLKJIHGFEDCBA987654');
    expect(store.paths().filter((p) => p.startsWith('links/'))).toHaveLength(1);
  });

  it('refuse sans session, avec une clé invalide, ou depuis un autre site', async () => {
    const { cookie } = await login();
    expect((await call(me, { method: 'POST', body: { action: 'link', key: KEY } })).status).toBe(401);
    expect((await call(me, { method: 'POST', body: { action: 'link', key: 'x' }, headers: { cookie } })).status).toBe(400);
    expect((await call(me, { method: 'POST', body: { action: 'link', key: KEY }, headers: { cookie, origin: 'https://pirate.test' } })).status).toBe(403);
    expect((await call(me, { method: 'POST', body: { action: 'oups' }, headers: { cookie } })).status).toBe(400);
  });
});

describe('administrateurs par compte (ADMIN_USERS)', () => {
  it('un compte listé ouvre la modération sans clé', async () => {
    process.env.ADMIN_USERS = 'google:1, discord:123456789';
    const { cookie } = await login();
    expect((await whoami(cookie)).json.user.admin).toBe(true);
    expect((await call(moderate, { url: '/api/moderate', headers: { cookie } })).json).toEqual({ pending: [], published: [] });
  });

  it('un compte non listé reçoit une consigne précise', async () => {
    const { cookie } = await login();
    const r = await call(moderate, { url: '/api/moderate', headers: { cookie } });
    expect(r.status).toBe(403);
    expect(r.json.error).toMatch(/ADMIN_USERS/);
  });

  it('isAdminUser ignore les espaces et les entrées vides', () => {
    process.env.ADMIN_USERS = ' discord:1 ,, google:2 ';
    expect(auth.isAdminUser('discord:1')).toBe(true);
    expect(auth.isAdminUser('')).toBe(false);
  });
});
