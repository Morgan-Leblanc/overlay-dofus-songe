// Copie ponctuelle des fichiers de l'ancien stockage Vercel Blob vers la table « files » de Neon.
// Les chemins sont gardés tels quels (u/…, gallery/…, pending/…, links/…) : le site les retrouve sans autre changement.
// Copier ne supprime rien dans Blob. Un fichier déjà présent dans Neon n'est pas écrasé.
//
//   BLOB_READ_WRITE_TOKEN=… DATABASE_URL=… node scripts/migrer-blob-vers-neon.mjs            # essai : liste et lit, n'écrit rien
//   BLOB_READ_WRITE_TOKEN=… DATABASE_URL=… node scripts/migrer-blob-vers-neon.mjs --ecrire   # copie dans Neon
//
// Limite : un magasin Blob suspendu (quota dépassé) refuse la lecture des fichiers (403 « Your store is blocked ») :
// il faut alors attendre la remise à zéro du quota, ou passer temporairement sur un forfait payant, avant de relancer.
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const write = process.argv.includes('--ecrire');
const token = process.env.BLOB_READ_WRITE_TOKEN || '';
if (!token) { console.error('BLOB_READ_WRITE_TOKEN absente'); process.exit(1); }
if (write && !process.env.DATABASE_URL) { console.error('DATABASE_URL absente'); process.exit(1); }
const db = write ? require('../api/_db.js') : null;

const TYPES = { png: 'image/png', jpg: 'image/jpeg', webp: 'image/webp', json: 'application/json' };
const typeOf = (path) => TYPES[path.split('.').pop()] || 'text/plain';
// on n'affiche pas les infos codées dans les noms (pseudos, clés chiffrées)
const show = (path) => path.replace(/~[^/]+/, '~…').replace(/^links\/[^/]+\/.*/, 'links/…');

async function listAll() {
  const out = [];
  let cursor;
  do {
    const q = new URLSearchParams({ limit: '1000' });
    if (cursor) q.set('cursor', cursor);
    const r = await fetch('https://blob.vercel-storage.com/?' + q, { headers: { authorization: 'Bearer ' + token, 'x-api-version': '11' } });
    if (!r.ok) throw new Error('liste Blob refusée : HTTP ' + r.status);
    const j = await r.json();
    out.push(...j.blobs);
    cursor = j.hasMore ? j.cursor : undefined;
  } while (cursor);
  return out;
}

const blobs = await listAll();
console.log(`${blobs.length} fichier(s) dans Blob${write ? '' : ' (essai : rien ne sera écrit)'}`);
let ok = 0, failed = 0, skipped = 0;
for (const b of blobs) {
  try {
    if (write && (await db.list(b.pathname, 1)).some((f) => f.pathname === b.pathname)) { skipped++; console.log('déjà là  ', show(b.pathname)); continue; }
    const r = await fetch(b.url);
    if (!r.ok) throw new Error('lecture HTTP ' + r.status + ' ' + (await r.text()).trim().slice(0, 60));
    const body = Buffer.from(await r.arrayBuffer());
    if (write) await db.put(b.pathname, body, typeOf(b.pathname));
    ok++; console.log(write ? 'copié    ' : 'lisible  ', show(b.pathname), body.length + ' o');
  } catch (e) {
    failed++; console.log('ÉCHEC    ', show(b.pathname), e.message);
  }
}
console.log(`terminé : ${ok} ${write ? 'copié(s)' : 'lisible(s)'}, ${skipped} déjà présent(s), ${failed} échec(s)`);
process.exit(failed ? 2 : 0);
