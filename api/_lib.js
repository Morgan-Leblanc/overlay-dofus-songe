// Outils communs : la clé de l'utilisateur (dans l'adresse) sert d'identifiant.
// On ne stocke jamais la clé elle-même, seulement son empreinte, qui nomme son dossier d'images.
const crypto = require('crypto');

const SLOTS = ['back', 'front'];                       // image derrière le compteur / image par-dessus le bord
// images de l'overlay de forgemagie, rangées à côté de celles du compteur (même clé) ; hors galerie
const FORGE_SLOTS = ['forgeBack', 'forgeFront'];
const ALL_SLOTS = [...SLOTS, ...FORGE_SLOTS];
const TYPES = { png: 'image/png', jpg: 'image/jpeg', webp: 'image/webp' };
const MAX_BYTES = 4 * 1024 * 1024;

function folderOf(key) {
  if (typeof key !== 'string' || !/^[A-Za-z0-9_-]{24,64}$/.test(key)) return null;
  return 'u/' + crypto.createHash('sha256').update(key).digest('hex').slice(0, 40) + '/';
}

// reconnaît le vrai format du fichier à ses premiers octets (on ne se fie pas au nom ni au type annoncé)
function sniff(buf) {
  if (buf.length > 8 && buf.readUInt32BE(0) === 0x89504e47) return 'png';
  if (buf.length > 3 && buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) return 'jpg';
  if (buf.length > 12 && buf.toString('ascii', 0, 4) === 'RIFF' && buf.toString('ascii', 8, 12) === 'WEBP') return 'webp';
  return null;
}

function send(res, status, body) {
  res.statusCode = status;
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.setHeader('Cache-Control', 'no-store');
  res.end(JSON.stringify(body));
}

// erreur de stockage : la vraie cause va dans les journaux de Vercel (sans adresse de base de données), le joueur voit un message simple
const safeError = (e) => String((e && (e.stack || e.message)) || e).replace(/postgres(?:ql)?:\/\/\S+/gi, 'postgres://***');
function fail(res, where, e) {
  console.error('[api/' + where + ']', safeError(e));
  send(res, 500, { error: 'stockage indisponible' });
}

module.exports = { SLOTS, FORGE_SLOTS, ALL_SLOTS, TYPES, MAX_BYTES, folderOf, sniff, send, fail, safeError };

// ---------- galerie ----------
// Un design = un dossier « <zone>/<id>~<infos>/ » contenant back.ext (+ front.ext, + style.json : l'apparence de l'atelier).
// infos.k dit pour quel overlay il est fait (absent = Songes, pour les designs d'avant la forgemagie).
// Les infos (nom, auteur, propriétaire) sont codées dans le nom du dossier : une simple liste suffit à tout afficher.
const b64 = {
  enc: (o) => Buffer.from(JSON.stringify(o), 'utf8').toString('base64url'),
  dec: (s) => { try { return JSON.parse(Buffer.from(s, 'base64url').toString('utf8')); } catch (e) { return null; } },
};
const clean = (t, max) => String(t || '').replace(/[\u0000-\u001f]/g, ' ').replace(/[<>]/g, '').replace(/\s+/g, ' ').trim().slice(0, max);
function ownerOf(key) { const f = folderOf(key); return f ? f.slice(2, 14) : null; }

const DESIGN_FILES = ['back', 'front', 'style'];
// les emplacements d'images de chaque overlay, dans le dossier de l'utilisateur
const OVERLAY_SLOTS = { songes: { back: 'back', front: 'front' }, forge: { back: 'forgeBack', front: 'forgeFront' } };
const overlayOf = (v) => (v === 'forge' ? 'forge' : 'songes');
// ce que la galerie montre d'un design (sans le propriétaire)
const publicDesign = ({ id, kind, name, author, back, front, style }) => ({ id, kind, name, author, back, front, style });

// regroupe une liste de fichiers (entrées de _db.list) en designs
function designsFrom(blobs, zone) {
  const map = new Map();
  for (const b of blobs) {
    const parts = b.pathname.split('/');
    if (parts.length !== 3 || parts[0] !== zone) continue;
    const cut = parts[1].indexOf('~');
    if (cut < 1) continue;
    const id = parts[1].slice(0, cut), meta = b64.dec(parts[1].slice(cut + 1));
    const slot = parts[2].split('.')[0];
    if (!meta || !DESIGN_FILES.includes(slot)) continue;
    if (!map.has(id)) map.set(id, { id, kind: overlayOf(meta.k), name: meta.n || 'Sans nom', author: meta.a || 'Anonyme', owner: meta.o || '', folder: parts[0] + '/' + parts[1] + '/', back: null, front: null, style: null, at: 0 });
    const d = map.get(id);
    d[slot] = b.url; d[slot + 'Path'] = b.pathname;
    d.at = Math.max(d.at, new Date(b.uploadedAt).getTime());
  }
  return [...map.values()].filter((d) => d.back).sort((x, y) => y.at - x.at);
}

function readJson(req, max = 4000) {
  return new Promise((resolve) => {
    let s = ''; req.on('data', (c) => { s += c; if (s.length > max) req.destroy(); });
    req.on('end', () => { try { resolve(JSON.parse(s || '{}')); } catch (e) { resolve({}); } });
    req.on('error', () => resolve({}));
  });
}
function isAdmin(given) {
  const want = (process.env.ADMIN_KEY || '').trim();
  if (want.length < 12 || typeof given !== 'string' || given.length !== want.length) return false;
  return crypto.timingSafeEqual(Buffer.from(given), Buffer.from(want));
}

// pseudos de personnages : 8 au plus, lettres (accents compris) et tirets, sans doublon
function cleanChars(list) {
  const out = [];
  for (const c of Array.isArray(list) ? list : []) {
    const n = String(c || '').normalize('NFC').trim();
    if (/^[\p{L}][\p{L}-]{1,24}$/u.test(n) && !out.some((o) => o.toLowerCase() === n.toLowerCase())) out.push(n);
    if (out.length === 8) break;
  }
  return out;
}
// dit si la clé d'administration est utilisable (sans rien révéler d'elle)
const adminReady = () => (process.env.ADMIN_KEY || '').trim().length >= 12;
Object.assign(module.exports, { OVERLAY_SLOTS, overlayOf, publicDesign, adminReady, cleanChars, b64, clean, ownerOf, designsFrom, readJson, isAdmin });

// ---------- apparence réglée dans l'atelier ----------
const STYLE_KINDS = ['songes', 'forge', 'multi', 'farm'];
// Overlay multi (/multi) : ouvert à tous pour l'instant. Il deviendra payant : c'est ici qu'on dira quelles clés y ont droit.
const multiAllowed = (folder) => !!folder;
// un objet plat : 40 champs au plus, noms simples, valeurs booléennes, nombres ou textes courts sans balises
function cleanStyle(o) {
  if (!o || typeof o !== 'object' || Array.isArray(o)) return null;
  const out = {};
  for (const [k, v] of Object.entries(o).slice(0, 40)) {
    if (!/^[a-zA-Z][a-zA-Z0-9]{0,23}$/.test(k)) continue;
    if (typeof v === 'boolean') out[k] = v;
    else if (typeof v === 'number' && Number.isFinite(v)) out[k] = Math.round(v * 100) / 100;
    else if (typeof v === 'string') out[k] = clean(v, 60);
  }
  return out;
}
Object.assign(module.exports, { STYLE_KINDS, multiAllowed, cleanStyle });
