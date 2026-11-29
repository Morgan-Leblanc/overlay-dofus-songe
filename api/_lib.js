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
