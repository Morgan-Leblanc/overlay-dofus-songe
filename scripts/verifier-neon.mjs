// Vérification de bout en bout sur la vraie base Neon (DATABASE_URL) : appelle les fonctions de api/ comme le ferait Vercel.
// Utilise une clé de test jetable et supprime tout ce qu'elle a créé à la fin, même en cas d'échec.
//   DATABASE_URL=… node scripts/verifier-neon.mjs
import { createRequire } from 'node:module';
import { Readable } from 'node:stream';
import crypto from 'node:crypto';
import assert from 'node:assert/strict';

const require = createRequire(import.meta.url);
const db = require('../api/_db.js');
const { folderOf } = require('../api/_lib.js');
const api = (n) => require('../api/' + n + '.js');

const KEY = 'zz-test-' + crypto.randomBytes(12).toString('hex');
const folder = folderOf(KEY);
const TEST = 'zz-test-' + crypto.randomBytes(4).toString('hex') + '/';

async function call(handler, { method = 'GET', url, body, headers = {} }) {
  const req = Readable.from(body === undefined ? [] : [Buffer.isBuffer(body) ? body : Buffer.from(JSON.stringify(body))]);
  Object.assign(req, { method, url, headers: { host: 'local.test', ...headers } });
  return new Promise((done, fail) => {
    const out = { headers: {} };
    const res = { statusCode: 200, setHeader: (k, v) => { out.headers[k.toLowerCase()] = v; }, end: (d) => { out.status = res.statusCode; out.raw = d; try { out.json = JSON.parse(d); } catch {} done(out); } };
    Promise.resolve(handler(req, res)).catch(fail);
  });
}

// un vrai PNG 1×1, puis une image de près de 4 Mo (taille maximale acceptée)
const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==', 'base64');
const BIG = Buffer.concat([PNG, crypto.randomBytes(4 * 1024 * 1024 - PNG.length - 16)]);

const steps = [];
const step = async (name, fn) => { const t = Date.now(); await fn(); steps.push(name); console.log('ok', name, `(${Date.now() - t} ms)`); };
try {
  await step('_db : put / list / copy / get / del', async () => {
    const a = await db.put(TEST + 'a.bin', Buffer.from([0, 1, 2, 255]), 'application/octet-stream');
    assert.match(a.url, /^\/api\/file\?p=zz-test-.*&v=\d+$/);
    await db.copy(TEST + 'a.bin', TEST + 'b.bin');
    assert.deepEqual((await db.list(TEST)).map((f) => f.pathname), [TEST + 'a.bin', TEST + 'b.bin']);
    assert.deepEqual([...(await db.get(TEST + 'b.bin')).body], [0, 1, 2, 255]);
    await db.del([TEST + 'a.bin', TEST + 'b.bin']);
    assert.equal((await db.list(TEST)).length, 0);
  });
  let url;
  await step('POST /api/upload (PNG, emplacement back)', async () => {
    const r = await call(api('upload'), { method: 'POST', url: `/api/upload?k=${KEY}&slot=back`, body: PNG });
    assert.equal(r.status, 200, JSON.stringify(r.json));
    url = r.json.url;
  });
  await step('GET /api/images', async () => {
    const r = await call(api('images'), { url: '/api/images?k=' + KEY });
    assert.equal(r.status, 200);
    assert.equal(r.json.back, url);
  });
  await step('GET /api/file (adresse renvoyée)', async () => {
    const r = await call(api('file'), { url });
    assert.equal(r.status, 200);
    assert.equal(r.headers['content-type'], 'image/png');
    assert.match(r.headers['cache-control'], /immutable/);
    assert.equal(Buffer.compare(r.raw, PNG), 0);
  });
  await step('POST /api/upload (image de 4 Mo)', async () => {
    const r = await call(api('upload'), { method: 'POST', url: `/api/upload?k=${KEY}&slot=front`, body: BIG });
    assert.equal(r.status, 200, JSON.stringify(r.json));
    const f = await call(api('file'), { url: r.json.url });
    assert.equal(Buffer.compare(f.raw, BIG), 0);
  });
  await step('POST /api/style + /api/chars', async () => {
    assert.equal((await call(api('style'), { method: 'POST', url: `/api/style?k=${KEY}&o=forge`, body: { style: { font: 'bungee' } } })).status, 200);
    assert.deepEqual((await call(api('chars'), { method: 'POST', url: '/api/chars?k=' + KEY, body: { chars: ['Testeur'] } })).json, { chars: ['Testeur'] });
    const r = await call(api('images'), { url: '/api/images?k=' + KEY });
    assert.deepEqual(r.json.chars, ['Testeur']);
    assert.ok(r.json.styles.forge);
  });
  await step('DELETE /api/upload', async () => {
    assert.deepEqual((await call(api('upload'), { method: 'DELETE', url: `/api/upload?k=${KEY}&slot=back` })).json, { ok: true });
    assert.equal((await call(api('images'), { url: '/api/images?k=' + KEY })).json.back, null);
    assert.equal((await call(api('file'), { url })).status, 404);
  });
} finally {
  const left = [...await db.list(folder), ...await db.list(TEST)].map((f) => f.pathname);
  await db.del(left);
  const after = (await db.list(folder)).length + (await db.list(TEST)).length;
  console.log(`nettoyage : ${left.length} ligne(s) de test supprimée(s), ${after} restante(s)`);
}
console.log(`${steps.length} étapes réussies`);
