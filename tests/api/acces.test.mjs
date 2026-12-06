import { gate, COOKIE } from '../../middleware.js';

const KEY = 'k'.repeat(16) + 'Az09_-xyzw12';
const req = (path, cookie) => new Request('https://site.test' + path, { headers: cookie ? { cookie } : {} });

describe('accès privé (middleware)', () => {
  it('refuse sans cookie : page privée pour les pages, 403 JSON pour l\'API', async () => {
    const page = gate(req('/songes'), KEY);
    expect(page.status).toBe(403);
    expect(await page.text()).toContain('privé');
    const api = gate(req('/api/images?k=x'), KEY);
    expect(api.status).toBe(403);
    expect(await api.json()).toEqual({ error: 'site privé' });
  });

  it('le lien secret pose un cookie HttpOnly et renvoie vers la même adresse sans la clé', () => {
    const r = gate(req(`/overlay?k=abc&acces=${KEY}&demo=1`), KEY);
    expect(r.status).toBe(302);
    expect(r.headers.get('location')).toBe('/overlay?k=abc&demo=1');
    const c = r.headers.get('set-cookie');
    expect(c).toContain(`${COOKIE}=`);
    expect(c).toMatch(/HttpOnly; Secure; SameSite=Lax/);
  });

  it('laisse passer avec le bon cookie, refuse un mauvais cookie ou une mauvaise clé', () => {
    expect(gate(req('/farm', `a=1; ${COOKIE}=${encodeURIComponent(KEY)}`), KEY)).toBeNull();
    expect(gate(req('/farm', `${COOKIE}=${KEY.slice(0, -1)}x`), KEY).status).toBe(403);
    expect(gate(req('/farm?acces=mauvaise'), KEY).status).toBe(403);
  });

  it('ferme tout si la clé serveur manque ou est trop courte', () => {
    expect(gate(req('/', `${COOKIE}=`), undefined).status).toBe(403);
    expect(gate(req('/?acces=court'), 'court').status).toBe(403);
  });
});
