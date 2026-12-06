// Galerie : proposer, modérer, publier, appliquer un design.
import { api, call, store, KEY, KEY2, PNG, JPG } from './harness.mjs';

const lib = api('_lib');
const style = api('style'), upload = api('upload'), publish = api('publish'), gallery = api('gallery'), use = api('use'), moderate = api('moderate'), images = api('images');
const ADMIN = 'cle-admin-secrete';

const addImage = (key, slot = 'back', body = PNG) => call(upload, { method: 'POST', url: `/api/upload?k=${key}&slot=${slot}`, body });
const propose = (key, name = 'Mon dragon', author = 'Moi', o = '') => call(publish, { method: 'POST', url: '/api/publish?k=' + key + (o ? '&o=' + o : ''), body: { name, author } });
const saveStyle = (key, o, s) => call(style, { method: 'POST', url: `/api/style?k=${key}&o=${o}`, body: { style: s } });
const approveAll = async () => { for (const id of await pendingIds()) await mod(`admin=${ADMIN}&id=${id}&action=approve`, 'POST'); };
const mod = (query, method = 'GET', headers = {}) => call(moderate, { method, url: '/api/moderate?' + query, headers });
const pendingIds = async () => (await mod('admin=' + ADMIN)).json.pending.map((d) => d.id);

beforeEach(() => {
  store.reset();
  process.env.ADMIN_KEY = ADMIN;
  delete process.env.ADMIN_USERS;
  delete process.env.SESSION_SECRET;
});

describe('POST /api/publish', () => {
  it('exige un nom de 3 caractères et une image derrière le compteur', async () => {
    expect((await propose(KEY, 'ab')).json.error).toMatch(/3 caractères/);
    expect((await propose(KEY)).json.error).toMatch(/image derrière le compteur/);
  });

  it('copie les deux images dans un design en attente, sans les retirer de l’overlay', async () => {
    await addImage(KEY, 'back');
    await addImage(KEY, 'front', JPG);
    const r = await propose(KEY, '  <i>Mon dragon</i> ', '');
    expect(r.status).toBe(200);
    const pending = (await mod('admin=' + ADMIN)).json.pending;
    expect(pending).toHaveLength(1);
    expect(pending[0]).toMatchObject({ id: r.json.id, name: 'iMon dragon/i', author: 'Anonyme' });
    expect(pending[0].front).toMatch(/front\.jpg&v=\d+$/);
    expect((await call(images, { url: '/api/images?k=' + KEY })).json.back).toBeTruthy();
  });

  it('pas plus de 3 designs en attente par joueur', async () => {
    await addImage(KEY);
    for (let i = 0; i < 3; i++) expect((await propose(KEY, 'Design ' + i)).status).toBe(200);
    expect((await propose(KEY, 'Design 4')).status).toBe(429);
    await addImage(KEY2);
    expect((await propose(KEY2)).status).toBe(200);   // un autre joueur peut toujours proposer
  });

  it('refuse GET', async () => {
    expect((await call(publish, { url: '/api/publish?k=' + KEY })).status).toBe(405);
  });
});

describe('/api/moderate (clé de secours)', () => {
  it("sans session ni clé : invite à se connecter", async () => {
    expect((await mod('')).status).toBe(401);
  });

  it('ADMIN_KEY absente ou trop courte : 503 explicite', async () => {
    process.env.ADMIN_KEY = 'court';
    const r = await mod('admin=court');
    expect(r.status).toBe(503);
    expect(r.json.error).toMatch(/ADMIN_KEY/);
  });

  it('mauvaise clé : 403', async () => {
    expect((await mod('admin=cle-admin-secretX')).status).toBe(403);
  });

  it('publie un design en attente', async () => {
    await addImage(KEY);
    await addImage(KEY, 'front');
    await propose(KEY);
    const [id] = await pendingIds();
    expect((await mod(`admin=${ADMIN}&id=${id}&action=approve`, 'POST')).json).toEqual({ ok: true });
    const list = (await mod('admin=' + ADMIN)).json;
    expect(list.pending).toEqual([]);
    expect(list.published).toEqual([expect.objectContaining({ id, name: 'Mon dragon', author: 'Moi' })]);
    expect(list.published[0].front).toBeTruthy();
  });

  it('refuse un design en attente', async () => {
    await addImage(KEY);
    await propose(KEY);
    const [id] = await pendingIds();
    await mod(`admin=${ADMIN}&id=${id}&action=reject`, 'POST');
    expect(await pendingIds()).toEqual([]);
    expect((await call(gallery)).json.designs).toEqual([]);
  });

  it('retire un design publié', async () => {
    await addImage(KEY);
    await propose(KEY);
    const [id] = await pendingIds();
    await mod(`admin=${ADMIN}&id=${id}&action=approve`, 'POST');
    await mod(`admin=${ADMIN}&id=${id}&action=remove`, 'POST');
    expect((await call(gallery)).json.designs).toEqual([]);
  });

  it('identifiant, action ou design inconnus', async () => {
    await addImage(KEY);
    await propose(KEY);
    const [id] = await pendingIds();
    expect((await mod(`admin=${ADMIN}&id=../x&action=approve`, 'POST')).status).toBe(400);
    expect((await mod(`admin=${ADMIN}&id=abcdef123&action=approve`, 'POST')).status).toBe(404);
    expect((await mod(`admin=${ADMIN}&id=${id}&action=supprimer`, 'POST')).status).toBe(400);
    expect(await pendingIds()).toEqual([id]);   // rien n'a bougé
  });
});

describe('GET /api/gallery', () => {
  it('ne montre que les designs publiés, du plus récent au plus ancien, sans le propriétaire', async () => {
    await addImage(KEY);
    await propose(KEY, 'Premier');
    await propose(KEY, 'Second');
    await propose(KEY, 'En attente');
    const ids = await pendingIds();
    const byName = Object.fromEntries((await mod('admin=' + ADMIN)).json.pending.map((d) => [d.name, d.id]));
    await mod(`admin=${ADMIN}&id=${byName.Premier}&action=approve`, 'POST');
    await mod(`admin=${ADMIN}&id=${byName.Second}&action=approve`, 'POST');
    const r = await call(gallery);
    expect(ids).toHaveLength(3);
    expect(r.json.designs.map((d) => d.name)).toEqual(['Second', 'Premier']);
    expect(Object.keys(r.json.designs[0]).sort()).toEqual(['author', 'back', 'front', 'id', 'kind', 'name', 'style']);
    expect(r.headers['cache-control']).toMatch(/s-maxage=120/);
  });
});

describe('galerie de la forgemagie', () => {
  it("propose les images de la forge et l'apparence de l'atelier, dans la galerie de la forge seulement", async () => {
    await addImage(KEY, 'forgeBack');
    expect((await propose(KEY, 'Mon enclume', 'Moi', 'forge')).status).toBe(200);
    await approveAll();
    expect((await call(gallery)).json.designs).toEqual([]);
    const forge = (await call(gallery, { url: '/api/gallery?o=forge' })).json.designs;
    expect(forge).toEqual([expect.objectContaining({ kind: 'forge', name: 'Mon enclume', style: null })]);
    await saveStyle(KEY, 'forge', { font: 'bungee' });
    await propose(KEY, 'Avec style', 'Moi', 'forge');
    await approveAll();
    const [withStyle] = (await call(gallery, { url: '/api/gallery?o=forge' })).json.designs;
    expect(withStyle.style).toMatch(/style\.json&v=\d+$/);
  });

  it("sans image de forge : refusé, même avec une image des Songes", async () => {
    await addImage(KEY, 'back');
    expect((await propose(KEY, 'Mon enclume', 'Moi', 'forge')).json.error).toMatch(/derrière la carte/);
  });

  it("appliquer un design de forge ne touche ni aux Songes, ni aux personnages", async () => {
    await addImage(KEY2, 'forgeBack', JPG);
    await saveStyle(KEY2, 'forge', { font: 'bungee' });
    await propose(KEY2, 'Forge partagée', 'Moi', 'forge');
    await approveAll();
    const [d] = (await call(gallery, { url: '/api/gallery?o=forge' })).json.designs;
    await addImage(KEY, 'back');
    await addImage(KEY, 'forgeFront');
    await saveStyle(KEY, 'songes', { font: 'lexend' });
    expect((await call(use, { method: 'POST', url: `/api/use?k=${KEY}&id=${d.id}` })).json).toEqual({ ok: true, kind: 'forge' });
    const mine = (await call(images, { url: '/api/images?k=' + KEY })).json;
    expect(mine.forgeBack).toMatch(/forgeBack\.jpg/);
    expect(mine.forgeFront).toBeNull();
    expect(mine.back).toBeTruthy();
    expect(mine.styles.songes).toBeTruthy();
    expect(mine.styles.forge).toBeTruthy();
  });
});

describe('POST /api/use', () => {
  async function publishedDesign() {
    await addImage(KEY2, 'back', JPG);
    await propose(KEY2, 'Partagé');
    const [id] = await pendingIds();
    await mod(`admin=${ADMIN}&id=${id}&action=approve`, 'POST');
    return id;
  }

  it("remplace les images de l'overlay par celles du design", async () => {
    const id = await publishedDesign();
    await addImage(KEY, 'back');
    await addImage(KEY, 'front');
    expect((await call(use, { method: 'POST', url: `/api/use?k=${KEY}&id=${id}` })).json).toEqual({ ok: true, kind: 'songes' });
    const mine = (await call(images, { url: '/api/images?k=' + KEY })).json;
    expect(mine.back).toMatch(/back\.jpg/);
    expect(mine.front).toBeNull();   // le design n'a pas d'image par-dessus : l'ancienne est retirée
  });

  it("garde les images de la forge, les personnages et l'apparence quand le design n'en a pas", async () => {
    const id = await publishedDesign();
    await addImage(KEY, 'forgeBack');
    await saveStyle(KEY, 'songes', { font: 'lexend' });
    await call(use, { method: 'POST', url: `/api/use?k=${KEY}&id=${id}` });
    const mine = (await call(images, { url: '/api/images?k=' + KEY })).json;
    expect(mine.forgeBack).toBeTruthy();
    expect(mine.styles.songes).toBeTruthy();
  });

  it('design inconnu ou identifiant invalide', async () => {
    expect((await call(use, { method: 'POST', url: `/api/use?k=${KEY}&id=abcdef123` })).status).toBe(404);
    expect((await call(use, { method: 'POST', url: `/api/use?k=${KEY}&id=../u` })).status).toBe(400);
    expect((await call(use, { method: 'POST', url: `/api/use?k=x&id=abcdef123` })).status).toBe(400);
  });

  it("n'applique pas un design encore en attente", async () => {
    await addImage(KEY2);
    await propose(KEY2);
    const [id] = await pendingIds();
    expect((await call(use, { method: 'POST', url: `/api/use?k=${KEY}&id=${id}` })).status).toBe(404);
  });
});

it('designsFrom ignore les fichiers mal rangés', () => {
  const b = (pathname) => ({ pathname, url: 'u/' + pathname, uploadedAt: new Date() });
  const meta = lib.b64.enc({ n: 'Ok', a: 'A', o: 'x' });
  const list = lib.designsFrom([b(`gallery/id1~${meta}/back.png`), b('gallery/sansmeta/back.png'), b(`gallery/id2~${meta}/autre.png`), b(`gallery/id3~${meta}/front.png`), b(`pending/id4~${meta}/back.png`)], 'gallery');
  expect(list.map((d) => d.id)).toEqual(['id1']);
});
