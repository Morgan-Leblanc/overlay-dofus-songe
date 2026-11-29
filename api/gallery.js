// GET /api/gallery  ->  { designs: [{ id, name, author, back, front }] }   (designs validés uniquement)
const { list } = require('@vercel/blob');
const { designsFrom, send } = require('./_lib');

module.exports = async (req, res) => {
  try {
    const { blobs } = await list({ prefix: 'gallery/', limit: 1000 });
    const designs = designsFrom(blobs, 'gallery').map(({ id, name, author, back, front }) => ({ id, name, author, back, front }));
    // la liste est mise en cache 2 minutes pour ne pas interroger le stockage à chaque visite
    res.statusCode = 200;
    res.setHeader('Content-Type', 'application/json; charset=utf-8');
    res.setHeader('Cache-Control', 'public, s-maxage=120, stale-while-revalidate=600');
    res.end(JSON.stringify({ designs }));
  } catch (e) { send(res, 500, { error: 'stockage indisponible' }); }
};
