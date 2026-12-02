// Banc d'essai des fonctions de api/ : un faux Vercel Blob en mémoire, et de fausses requêtes HTTP.
// Les fonctions sont en CommonJS : on remplace « @vercel/blob » directement dans le cache de require.
import { createRequire } from 'node:module';
import { Readable } from 'node:stream';

const require = createRequire(import.meta.url);

/** Stockage Blob simulé : mêmes fonctions et mêmes réponses que @vercel/blob pour ce qu'utilise le site. */
export const store = {
  files: new Map(),   // pathname -> { pathname, url, uploadedAt, body, contentType }
  clock: 1_700_000_000_000,
  failNext: false,
  reset() { this.files.clear(); this.failNext = false; },
  url: (pathname) => 'https://blob.test/' + pathname,
  add(pathname, body = 'x') {
    const f = { pathname, url: store.url(pathname), uploadedAt: new Date(++store.clock).toISOString(), body };
    store.files.set(pathname, f);
    return f;
  },
  paths() { return [...this.files.keys()].sort(); },
  check() { if (this.failNext) { this.failNext = false; throw new Error('blob en panne'); } },
};

const fakeBlob = {
  async put(pathname, body, opts = {}) {
    store.check();
    if (store.files.has(pathname) && !opts.allowOverwrite) throw new Error('existe déjà : ' + pathname);
    const f = store.add(pathname, body);
    f.contentType = opts.contentType;
    return { url: f.url, pathname };
  },
  async list({ prefix = '', limit = 1000 } = {}) {
    store.check();
    const blobs = [...store.files.values()].filter((f) => f.pathname.startsWith(prefix)).slice(0, limit)
      .map(({ pathname, url, uploadedAt }) => ({ pathname, url, uploadedAt: new Date(uploadedAt) }));
    return { blobs, hasMore: false };
  },
  async del(urls) {
    store.check();
    for (const u of [].concat(urls)) for (const [p, f] of store.files) if (f.url === u) store.files.delete(p);
  },
  async copy(fromUrl, toPath, opts = {}) {
    store.check();
    const src = [...store.files.values()].find((f) => f.url === fromUrl.split('?')[0]);
    if (!src) throw new Error('source introuvable');
    return fakeBlob.put(toPath, src.body, opts);
  },
};
require.cache[require.resolve('@vercel/blob')] = { id: '@vercel/blob', loaded: true, exports: fakeBlob };

/** Charge une fonction de api/ (avec le faux Blob). */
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
