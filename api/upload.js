// POST   /api/upload?k=CLE&slot=back|front|forgeBack|forgeFront   (corps = le fichier image, 4 Mo max)  ->  { url }
// DELETE /api/upload?k=CLE&slot=…                                                  ->  { ok: true }
const { put, list, del } = require('@vercel/blob');
const { ALL_SLOTS, TYPES, MAX_BYTES, folderOf, sniff, send } = require('./_lib');

function readBody(req) {
  return new Promise((resolve, reject) => {
    const chunks = []; let size = 0;
    req.on('data', (c) => { size += c.length; if (size > MAX_BYTES) { reject(new Error('trop gros')); req.destroy(); } else chunks.push(c); });
    req.on('end', () => resolve(Buffer.concat(chunks)));
    req.on('error', reject);
  });
}

module.exports = async (req, res) => {
  const url = new URL(req.url, 'http://x');
  const folder = folderOf(url.searchParams.get('k'));
  const slot = url.searchParams.get('slot');
  if (!folder) return send(res, 400, { error: 'clé invalide' });
  if (!ALL_SLOTS.includes(slot)) return send(res, 400, { error: 'emplacement invalide' });
  if (req.method !== 'POST' && req.method !== 'DELETE') return send(res, 405, { error: 'méthode non autorisée' });
  try {
    // une seule image par emplacement : on enlève l'ancienne (qui peut avoir une autre extension)
    const { blobs } = await list({ prefix: folder + slot + '.', limit: 10 });
    if (req.method === 'DELETE') {
      if (blobs.length) await del(blobs.map((b) => b.url));
      return send(res, 200, { ok: true });
    }
    let body;
    try { body = await readBody(req); } catch (e) { return send(res, 413, { error: 'image trop lourde (4 Mo max)' }); }
    const ext = sniff(body);
    if (!ext) return send(res, 415, { error: 'format non accepté (PNG, JPG ou WebP)' });
    if (blobs.length) await del(blobs.map((b) => b.url));
    const blob = await put(folder + slot + '.' + ext, body, {
      access: 'public', addRandomSuffix: false, allowOverwrite: true, contentType: TYPES[ext], cacheControlMaxAge: 3600,
    });
    send(res, 200, { url: blob.url + '?v=' + Date.now() });
  } catch (e) {
    send(res, 500, { error: 'stockage indisponible' });
  }
};
