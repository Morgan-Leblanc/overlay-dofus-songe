// GET /api/gallery?o=songes|forge  ->  { designs: [{ id, kind, name, author, back, front, style }] }   (designs validés de cet overlay)
const { list } = require('@vercel/blob');
const { designsFrom, overlayOf, publicDesign, send } = require('./_lib');

module.exports = async (req, res) => {
  const kind = overlayOf(new URL(req.url, 'http://x').searchParams.get('o'));
  try {
    const { blobs } = await list({ prefix: 'gallery/', limit: 1000 });
    const designs = designsFrom(blobs, 'gallery').filter((d) => d.kind === kind).map(publicDesign);
    // la liste est mise en cache 2 minutes pour ne pas interroger le stockage à chaque visite
    res.statusCode = 200;
    res.setHeader('Content-Type', 'application/json; charset=utf-8');
    res.setHeader('Cache-Control', 'public, s-maxage=120, stale-while-revalidate=600');
    res.end(JSON.stringify({ designs }));
  } catch (e) { send(res, 500, { error: 'stockage indisponible' }); }
};
