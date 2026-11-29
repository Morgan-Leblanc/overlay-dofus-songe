// GET /api/images?k=CLE  ->  { back: url|null, front: url|null, chars: [pseudos des personnages] }
const { list } = require('@vercel/blob');
const { SLOTS, folderOf, send, b64, cleanChars } = require('./_lib');

module.exports = async (req, res) => {
  const url = new URL(req.url, 'http://x');
  const folder = folderOf(url.searchParams.get('k'));
  if (!folder) return send(res, 400, { error: 'clé invalide' });
  try {
    const { blobs } = await list({ prefix: folder, limit: 10 });
    const out = { back: null, front: null, chars: [] };
    for (const b of blobs) {
      const slot = b.pathname.slice(folder.length).split('.')[0];
      if (slot.startsWith('chars~')) out.chars = cleanChars(b64.dec(b.pathname.slice(folder.length + 6)));
      if (SLOTS.includes(slot)) out[slot] = b.url + '?v=' + new Date(b.uploadedAt).getTime();
    }
    send(res, 200, out);
  } catch (e) {
    send(res, 500, { error: 'stockage indisponible' });
  }
};
