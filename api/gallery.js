// GET /api/gallery?o=songes|forge  ->  { designs: [{ id, kind, name, author, back, front, style }] }   (designs validés de cet overlay)
const db = require('./_db');
const { designsFrom, overlayOf, publicDesign, fail } = require('./_lib');

module.exports = async (req, res) => {
  const kind = overlayOf(new URL(req.url, 'http://x').searchParams.get('o'));
  try {
    const designs = designsFrom(await db.list('gallery/', 1000), 'gallery').filter((d) => d.kind === kind).map(publicDesign);
    // la liste est mise en cache 2 minutes pour ne pas interroger le stockage à chaque visite
    res.statusCode = 200;
    res.setHeader('Content-Type', 'application/json; charset=utf-8');
    res.setHeader('Cache-Control', 'public, s-maxage=120, stale-while-revalidate=600');
    res.end(JSON.stringify({ designs }));
  } catch (e) { fail(res, 'gallery', e); }
};
