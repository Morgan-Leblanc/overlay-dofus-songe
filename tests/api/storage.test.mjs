// Images, pseudos, envoi : tout ce qui vit dans le dossier personnel d'une clé.
import { api, call, store, KEY, KEY2, PNG, JPG, WEBP, GIF } from './harness.mjs';

const lib = api('_lib');
const images = api('images'), chars = api('chars'), upload = api('upload'), style = api('style');
const folder = lib.folderOf(KEY);

beforeEach(() => store.reset());

describe('_lib', () => {
  it('folderOf : un dossier par clé, sans jamais stocker la clé', () => {
    expect(folder).toMatch(/^u\/[0-9a-f]{40}\/$/);
    expect(folder).not.toContain(KEY);
    expect(lib.folderOf(KEY2)).not.toBe(folder);
    for (const bad of [null, '', 'court', 'a'.repeat(65), KEY.slice(0, 23), 'abc/def'.padEnd(30, 'x'), 42]) expect(lib.folderOf(bad)).toBeNull();
  });

  it('sniff : reconnaît PNG, JPG, WebP à leurs octets, refuse le reste', () => {
    expect(lib.sniff(PNG)).toBe('png');
    expect(lib.sniff(JPG)).toBe('jpg');
    expect(lib.sniff(WEBP)).toBe('webp');
    expect(lib.sniff(GIF)).toBeNull();
    expect(lib.sniff(Buffer.from('<svg onload=alert(1)>'))).toBeNull();
  });

  it('cleanChars : 8 pseudos max, lettres et tirets, sans doublon', () => {
    expect(lib.cleanChars(['Monperso', 'monperso', 'Été-Rose', 'a', 'Mauvais pseudo', '<b>', 42])).toEqual(['Monperso', 'Été-Rose']);
    expect(lib.cleanChars(Array.from({ length: 12 }, (_, i) => 'Perso' + 'abcdefghijkl'[i]))).toHaveLength(8);
    expect(lib.cleanChars('pas une liste')).toEqual([]);
  });

  it('clean : retire balises et caractères de contrôle, coupe à la longueur', () => {
    expect(lib.clean('  <b>Mon\n\tdragon</b>  ', 40)).toBe('bMon dragon/b');
    expect(lib.clean('x'.repeat(50), 40)).toHaveLength(40);
  });

  it("isAdmin : clé d'au moins 12 caractères, comparée exactement", () => {
    process.env.ADMIN_KEY = 'cle-admin-secrete';
    expect(lib.isAdmin('cle-admin-secrete')).toBe(true);
    expect(lib.isAdmin('cle-admin-secretX')).toBe(false);
    expect(lib.isAdmin('court')).toBe(false);
    process.env.ADMIN_KEY = 'court';
    expect(lib.isAdmin('court')).toBe(false);
    delete process.env.ADMIN_KEY;
  });
});

describe('GET /api/images', () => {
  it('refuse une clé invalide', async () => {
    expect((await call(images, { url: '/api/images?k=nope' })).status).toBe(400);
  });

  it('dossier vide : rien', async () => {
    expect((await call(images, { url: '/api/images?k=' + KEY })).json).toEqual({ back: null, front: null, forgeBack: null, forgeFront: null, chars: [], styles: { songes: null, forge: null, multi: null, farm: null }, multi: true });
  });

  it("renvoie les images (avec version anti-cache) et les pseudos", async () => {
    await call(upload, { method: 'POST', url: `/api/upload?k=${KEY}&slot=back`, body: PNG });
    await call(chars, { method: 'POST', url: '/api/chars?k=' + KEY, body: { chars: ['Monperso'] } });
    const r = await call(images, { url: '/api/images?k=' + KEY });
    expect(r.json.back).toMatch(new RegExp('^https://blob.test/' + folder + 'back.png\\?v=\\d+$'));
    expect(r.json.front).toBeNull();
    expect(r.json.chars).toEqual(['Monperso']);
  });

  it('ne mélange pas les dossiers de deux clés', async () => {
    await call(upload, { method: 'POST', url: `/api/upload?k=${KEY2}&slot=back`, body: PNG });
    expect((await call(images, { url: '/api/images?k=' + KEY })).json.back).toBeNull();
  });

  it('stockage en panne : 500', async () => {
    store.failNext = true;
    expect((await call(images, { url: '/api/images?k=' + KEY })).json).toEqual({ error: 'stockage indisponible' });
  });
});

describe('POST /api/style', () => {
  const save = (o, body, k = KEY) => call(style, { method: 'POST', url: `/api/style?k=${k}&o=${o}`, body });

  it("garde l'apparence de chaque overlay à part, et /api/images en donne l'adresse", async () => {
    expect((await save('forge', { style: { inkColor: '#112233', scale: 120, fx: false } })).status).toBe(200);
    expect(JSON.parse(store.files.get(folder + 'style-forge.json').body)).toEqual({ inkColor: '#112233', scale: 120, fx: false });
    const r = await call(images, { url: '/api/images?k=' + KEY });
    expect(r.json.styles.forge).toMatch(new RegExp('^https://blob.test/' + folder + 'style-forge.json\\?v=\\d+$'));
    expect(r.json.styles.songes).toBeNull();
    expect(r.json.forgeBack).toBeNull();
  });

  it('nettoie les champs : noms simples, valeurs courtes sans balises, pas d\'objets imbriqués', async () => {
    await save('songes', { style: { title: '<script>x</script>', 'bad key': 1, nested: { a: 1 }, n: 1.23456, big: 'x'.repeat(200) } });
    const saved = JSON.parse(store.files.get(folder + 'style-songes.json').body);
    expect(saved).toEqual({ title: 'scriptx/script', n: 1.23, big: 'x'.repeat(60) });
  });

  it("enregistre les réglages de l'overlay multi", async () => {
    expect((await save('multi', { style: { defaultMode: 'forge', backSec: 8 } })).status).toBe(200);
    const r = await call(images, { url: '/api/images?k=' + KEY });
    expect(r.json.styles.multi).toMatch(/style-multi\.json\?v=/);
    expect(r.json.multi).toBe(true);
  });

  it("enregistre l'apparence de l'overlay Farm", async () => {
    expect((await save('farm', { style: { layout: 'grille', showGoal: false } })).status).toBe(200);
    const r = await call(images, { url: '/api/images?k=' + KEY });
    expect(r.json.styles.farm).toMatch(/style-farm\.json\?v=/);
  });

  it('refuse clé, overlay, méthode ou corps invalides', async () => {
    expect((await save('forge', { style: {} }, 'x')).status).toBe(400);
    expect((await save('autre', { style: {} })).status).toBe(400);
    expect((await save('forge', { style: [1] })).status).toBe(400);
    expect((await call(style, { url: `/api/style?k=${KEY}&o=forge` })).status).toBe(405);
  });
});

describe('POST /api/chars', () => {
  it('enregistre, remplace puis vide la liste', async () => {
    const save = (list) => call(chars, { method: 'POST', url: '/api/chars?k=' + KEY, body: { chars: list } });
    expect((await save(['Un', 'Deux', 'pas valide!'])).json).toEqual({ chars: ['Un', 'Deux'] });
    expect((await save(['Trois'])).json).toEqual({ chars: ['Trois'] });
    expect(store.paths().filter((p) => p.includes('chars~'))).toHaveLength(1);
    expect((await save([])).json).toEqual({ chars: [] });
    expect(store.paths()).toEqual([]);
  });

  it('refuse GET et les clés invalides', async () => {
    expect((await call(chars, { url: '/api/chars?k=' + KEY })).status).toBe(405);
    expect((await call(chars, { method: 'POST', url: '/api/chars?k=x' })).status).toBe(400);
  });
});

describe('/api/upload', () => {
  const send = (body, slot = 'back', key = KEY) => call(upload, { method: 'POST', url: `/api/upload?k=${key}&slot=${slot}`, body });

  it('refuse clé, emplacement ou méthode invalides', async () => {
    expect((await send(PNG, 'back', 'x')).status).toBe(400);
    expect((await send(PNG, 'side')).json).toEqual({ error: 'emplacement invalide' });
    expect((await call(upload, { method: 'PUT', url: `/api/upload?k=${KEY}&slot=back` })).status).toBe(405);
  });

  it('enregistre une image avec la bonne extension, quel que soit son nom', async () => {
    const r = await send(JPG, 'front');
    expect(r.status).toBe(200);
    expect(r.json.url).toMatch(/front\.jpg\?v=\d+$/);
    expect(store.files.get(folder + 'front.jpg').contentType).toBe('image/jpeg');
  });

  it('remplace l’ancienne image même si le format change', async () => {
    await send(PNG);
    await send(WEBP);
    expect(store.paths()).toEqual([folder + 'back.webp']);
  });

  it('refuse un format non image (GIF, SVG…)', async () => {
    expect((await send(GIF)).status).toBe(415);
    expect(store.paths()).toEqual([]);
  });

  it('refuse plus de 4 Mo et garde l’image en place', async () => {
    await send(PNG);
    const big = Buffer.concat([PNG, Buffer.alloc(4 * 1024 * 1024)]);
    expect((await send(big)).status).toBe(413);
    expect(store.paths()).toEqual([folder + 'back.png']);
  });

  it('images de la forgemagie : emplacements à part, rendus par /api/images', async () => {
    await send(PNG, 'back');
    await send(WEBP, 'forgeBack');
    await send(PNG, 'forgeFront');
    expect(store.paths()).toEqual([folder + 'back.png', folder + 'forgeBack.webp', folder + 'forgeFront.png']);
    const r = (await call(images, { url: '/api/images?k=' + KEY })).json;
    expect(r.forgeBack).toMatch(/forgeBack\.webp\?v=\d+$/);
    expect(r.back).toMatch(/back\.png/);
    await call(upload, { method: 'DELETE', url: `/api/upload?k=${KEY}&slot=forgeBack` });
    expect(store.paths()).toEqual([folder + 'back.png', folder + 'forgeFront.png']);
  });

  it('DELETE retire l’image (et ne touche pas à l’autre emplacement)', async () => {
    await send(PNG, 'back');
    await send(PNG, 'front');
    const r = await call(upload, { method: 'DELETE', url: `/api/upload?k=${KEY}&slot=back` });
    expect(r.json).toEqual({ ok: true });
    expect(store.paths()).toEqual([folder + 'front.png']);
  });
});
