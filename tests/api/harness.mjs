// Banc d'essai des fonctions de api/ : un faux stockage (api/_db.js) en mémoire, et de fausses requêtes HTTP.
// Les fonctions sont en CommonJS : on remplace « api/_db.js » directement dans le cache de require.
// Le vrai _db.js (requêtes SQL sur Neon) est vérifié à part : scripts/verifier-neon.mjs.
import { createRequire } from 'node:module';
import { Readable } from 'node:stream';

const require = createRequire(import.meta.url);
const real = require('../../api/_db.js');

/** Stockage simulé : mêmes fonctions et mêmes réponses que api/_db.js. */
export const store = {
  files: new Map(),   // pathname -> { pathname, uploadedAt, body, contentType }
  clock: 1_700_000_000_000,
  failNext: false,
  reset() { this.files.clear(); this.failNext = false; },
  url: (pathname, at) => real.fileUrl(pathname, at),
  add(pathname, body = 'x', contentType = 'text/plain') {
    const f = { pathname, uploadedAt: new Date(++store.clock), body: Buffer.isBuffer(body) ? body : Buffer.from(String(body)), contentType };
    store.files.set(pathname, f);
    return entry(f);
  },
  paths() { return [...this.files.keys()].sort(); },
  check() { if (this.failNext) { this.failNext = false; throw new Error('base en panne'); } },
};
const entry = (f) => ({ pathname: f.pathname, url: store.url(f.pathname, f.uploadedAt), uploadedAt: f.uploadedAt, size: f.body.length });

const fakeDb = {
  fileUrl: real.fileUrl,
  async list(prefix, limit = 1000) {
    store.check();
    return [...store.files.values()].filter((f) => f.pathname.startsWith(prefix)).sort((a, b) => (a.pathname < b.pathname ? -1 : 1)).slice(0, limit).map(entry);
  },
  async put(pathname, body, contentType) { store.check(); return store.add(pathname, body, contentType); },
  async copy(from, to) {
    store.check();
    const src = store.files.get(from);
    if (!src) throw new Error('source introuvable');
    return store.add(to, src.body, src.contentType);
  },
  async del(paths) { store.check(); for (const p of [].concat(paths)) store.files.delete(p); },
  async get(pathname) {
    store.check();
    const f = store.files.get(pathname);
    return f ? { contentType: f.contentType, body: f.body, uploadedAt: f.uploadedAt } : null;
  },
};
require.cache[require.resolve('../../api/_db.js')].exports = fakeDb;

/** Charge une fonction de api/ (avec le faux stockage). */
export const api = (name) => require('../../api/' + name);

/** Appelle une fonction comme Vercel : (req, res) Node, et renvoie statut, en-têtes et JSON. */
export async function call(handler, { method = 'GET', url = '/', headers = {}, body } = {}) {
  const chunks = body === undefined ? [] : [Buffer.isBuffer(body) ? body : Buffer.from(typeof body === 'string' ? body : JSON.stringify(body))];
  const req = Readable.from(chunks);
  Object.assign(req, { method, url, headers: { host: 'songes.test', ...headers } });
  const out = { headers: {} };
  await new Promise((done) => {
    const res = {
      statusCode: 200,
      setHeader: (k, v) => { out.headers[k.toLowerCase()] = v; },
      end: (data) => { out.status = res.statusCode; out.raw = data; done(); },
    };
    Promise.resolve(handler(req, res)).catch((e) => { out.status = 'exception'; out.error = e; done(); });
  });
  try { out.json = out.raw ? JSON.parse(out.raw) : undefined; } catch { out.json = undefined; }
  return out;
}

/** Cookies posés par une réponse, prêts à être renvoyés dans l'en-tête Cookie. */
export function cookiesFrom(res) {
  return [].concat(res.headers['set-cookie'] || []).map((c) => c.split(';')[0]).join('; ');
}

export const KEY = 'abcdefghijklmnopqrstuvwxyz012345';
export const KEY2 = 'ZYXWVUTSRQPONMLKJIHGFEDCBA987654';
export const PNG = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 0]);
export const JPG = Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0, 0]);
export const WEBP = Buffer.concat([Buffer.from('RIFF'), Buffer.from([0, 0, 0, 0]), Buffer.from('WEBPVP8 ')]);
export const GIF = Buffer.from('GIF89a......');
