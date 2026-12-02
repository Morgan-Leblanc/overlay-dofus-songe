// Outils communs : la clé de l'utilisateur (dans l'adresse) sert d'identifiant.
// On ne stocke jamais la clé elle-même, seulement son empreinte, qui nomme son dossier d'images.
const crypto = require('crypto');

const SLOTS = ['back', 'front'];                       // image derrière le compteur / image par-dessus le bord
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

module.exports = { SLOTS, TYPES, MAX_BYTES, folderOf, sniff, send };

// ---------- galerie ----------
// Un design = un dossier « <zone>/<id>~<infos>/ » contenant back.ext (+ front.ext).
// Les infos (nom, auteur, propriétaire) sont codées dans le nom du dossier : une simple liste suffit à tout afficher.
const b64 = {
  enc: (o) => Buffer.from(JSON.stringify(o), 'utf8').toString('base64url'),
  dec: (s) => { try { return JSON.parse(Buffer.from(s, 'base64url').toString('utf8')); } catch (e) { return null; } },
};
const clean = (t, max) => String(t || '').replace(/[\u0000-\u001f]/g, ' ').replace(/[<>]/g, '').replace(/\s+/g, ' ').trim().slice(0, max);
function ownerOf(key) { const f = folderOf(key); return f ? f.slice(2, 14) : null; }

// regroupe une liste de fichiers en designs
function designsFrom(blobs, zone) {
  const map = new Map();
  for (const b of blobs) {
    const parts = b.pathname.split('/');
    if (parts.length !== 3 || parts[0] !== zone) continue;
    const cut = parts[1].indexOf('~');
    if (cut < 1) continue;
    const id = parts[1].slice(0, cut), meta = b64.dec(parts[1].slice(cut + 1));
    const slot = parts[2].split('.')[0];
    if (!meta || !SLOTS.includes(slot)) continue;
    if (!map.has(id)) map.set(id, { id, name: meta.n || 'Sans nom', author: meta.a || 'Anonyme', owner: meta.o || '', folder: parts[0] + '/' + parts[1] + '/', back: null, front: null, at: 0 });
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
const copyOpts = { access: 'public', addRandomSuffix: false, allowOverwrite: true, cacheControlMaxAge: 3600 };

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
Object.assign(module.exports, { adminReady, cleanChars, b64, clean, ownerOf, designsFrom, readJson, isAdmin, copyOpts });
