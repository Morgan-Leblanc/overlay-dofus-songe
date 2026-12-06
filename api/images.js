// GET /api/images?k=CLE  ->  { back, front, forgeBack, forgeFront: url|null, chars: [pseudos des personnages],
//                            styles: { songes, forge, multi, farm: adresse du fichier d'apparence (atelier) | null },
//                            multi: l'overlay multi est-il ouvert à cette clé }
const { list } = require('@vercel/blob');
const { ALL_SLOTS, STYLE_KINDS, folderOf, multiAllowed, send, b64, cleanChars } = require('./_lib');

module.exports = async (req, res) => {
  const url = new URL(req.url, 'http://x');
  const folder = folderOf(url.searchParams.get('k'));
  if (!folder) return send(res, 400, { error: 'clé invalide' });
  try {
    const { blobs } = await list({ prefix: folder, limit: 20 });
    const out = { back: null, front: null, forgeBack: null, forgeFront: null, chars: [], styles: { songes: null, forge: null, multi: null, farm: null }, multi: multiAllowed(folder) };
    for (const b of blobs) {
      const slot = b.pathname.slice(folder.length).split('.')[0];
      if (slot.startsWith('chars~')) out.chars = cleanChars(b64.dec(b.pathname.slice(folder.length + 6)));
      const kind = slot.startsWith('style-') ? slot.slice(6) : '';
      if (STYLE_KINDS.includes(kind)) out.styles[kind] = b.url + '?v=' + new Date(b.uploadedAt).getTime();
      if (ALL_SLOTS.includes(slot)) out[slot] = b.url + '?v=' + new Date(b.uploadedAt).getTime();
    }
    send(res, 200, out);
  } catch (e) {
    send(res, 500, { error: 'stockage indisponible' });
  }
};
