// Accès privé au site (décision de Morgan, 06/12/2026) : tant que SITE_ACCESS_KEY est définie, seules les
// personnes qui ont ouvert une fois le lien secret (…?acces=<clé>) voient le site. Le lien pose un cookie d'un an,
// y compris dans la source navigateur d'OBS. Sans cookie valide : page « site privé » (pages) ou 403 (API).
// Pour rouvrir le site à tous : supprimer SITE_ACCESS_KEY sur Vercel (ou ce fichier) et redéployer.
import { next } from '@vercel/functions';

export const config = { matcher: '/((?!favicon\\.ico|robots\\.txt).*)' };

export const COOKIE = 'site_acces';
const YEAR = 60 * 60 * 24 * 365;

/** Comparaison à durée constante (évite de deviner la clé caractère par caractère). */
function same(a, b) {
  if (typeof a !== 'string' || typeof b !== 'string' || a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}

function cookieOf(request, name) {
  for (const part of (request.headers.get('cookie') || '').split(';')) {
    const [k, ...v] = part.trim().split('=');
    if (k === name) return decodeURIComponent(v.join('='));
  }
  return null;
}

const PRIVATE_PAGE = `<!doctype html><html lang="fr"><head><meta charset="utf-8"><meta name="robots" content="noindex">
<meta name="viewport" content="width=device-width,initial-scale=1"><title>Site privé</title>
<style>body{margin:0;min-height:100vh;display:grid;place-items:center;background:#0d1117;color:#c9d1d9;font:16px system-ui,sans-serif}</style>
</head><body><p>Ce site est privé pour le moment.</p></body></html>`;

/** Décide pour une requête : laisser passer, poser le cookie (lien secret) ou refuser. */
export function gate(request, key) {
  const url = new URL(request.url);
  const deny = () => url.pathname.startsWith('/api/')
    ? new Response(JSON.stringify({ error: 'site privé' }), { status: 403, headers: { 'content-type': 'application/json', 'x-robots-tag': 'noindex' } })
    : new Response(PRIVATE_PAGE, { status: 403, headers: { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store', 'x-robots-tag': 'noindex' } });
  // clé absente ou trop courte : on ferme (jamais d'ouverture par erreur de configuration)
  if (!key || key.length < 24) return deny();
  const given = url.searchParams.get('acces');
  if (given !== null) {
    if (!same(given, key)) return deny();
    // lien secret valide : cookie, puis même adresse sans la clé (elle ne reste pas dans l'historique)
    url.searchParams.delete('acces');
    return new Response(null, {
      status: 302,
      headers: {
        location: url.pathname + url.search,
        'set-cookie': `${COOKIE}=${encodeURIComponent(key)}; Max-Age=${YEAR}; Path=/; HttpOnly; Secure; SameSite=Lax`,
        'cache-control': 'no-store',
      },
    });
  }
  if (same(cookieOf(request, COOKIE), key)) return null;
  return deny();
}

export default function middleware(request) {
  return gate(request, process.env.SITE_ACCESS_KEY) || next({ headers: { 'x-robots-tag': 'noindex' } });
}
