// Stockage des fichiers dans Postgres (Neon), à la place de Vercel Blob.
// Une seule table « files » : chaque ligne garde le chemin qu'avait le fichier dans Blob (u/<empreinte>/back.png,
// gallery/<id>~<infos>/style.json, links/…), son type et ses octets. Les fichiers sont servis par /api/file.
// Requêtes HTTP du pilote neon() (pas de connexion à garder ouverte), toujours paramétrées.
// (fichier préfixé « _ » : ce n'est pas une route)
const { neon } = require('@neondatabase/serverless');

let client = null, schema = null;
function sql() {
  if (!client) {
    const url = process.env.DATABASE_URL;
    if (!url) throw new Error('DATABASE_URL absente');
    client = neon(url);
  }
  return client;
}

// la table est créée au premier appel de chaque démarrage à froid (sans effet si elle existe déjà)
const SCHEMA = `CREATE TABLE IF NOT EXISTS files (
  path text PRIMARY KEY,
  content_type text NOT NULL,
  bytes bytea NOT NULL,
  size integer NOT NULL,
  updated_at timestamptz NOT NULL DEFAULT clock_timestamp()
)`;
function ensureSchema() {
  if (!schema) {
    schema = sql().query(SCHEMA).catch(async (e) => {
      // deux démarrages simultanés peuvent se gêner à la création : on réessaie une fois
      try { await sql().query(SCHEMA); } catch (e2) { schema = null; throw e2; }
    });
  }
  return schema;
}
async function query(text, params) {
  await ensureSchema();
  return sql().query(text, params);
}

// adresse publique d'un fichier ; « v » (date d'écriture) change à chaque remplacement : le navigateur peut la garder en cache
const fileUrl = (path, at) => '/api/file?p=' + path + '&v=' + new Date(at).getTime();
const entry = (r) => ({ pathname: r.path, url: fileUrl(r.path, r.updated_at), uploadedAt: new Date(r.updated_at), size: r.size });

/** Fichiers dont le chemin commence par prefix, par ordre alphabétique. */
async function list(prefix, limit = 1000) {
  const rows = await query('SELECT path, size, updated_at FROM files WHERE starts_with(path, $1) ORDER BY path LIMIT $2', [prefix, limit]);
  return rows.map(entry);
}

/** Écrit (ou remplace) un fichier. */
async function put(path, body, contentType) {
  const buf = Buffer.isBuffer(body) ? body : Buffer.from(String(body), 'utf8');
  const rows = await query(
    `INSERT INTO files (path, content_type, bytes, size, updated_at) VALUES ($1, $2, decode($3, 'base64'), $4, clock_timestamp())
     ON CONFLICT (path) DO UPDATE SET content_type = EXCLUDED.content_type, bytes = EXCLUDED.bytes, size = EXCLUDED.size, updated_at = EXCLUDED.updated_at
     RETURNING path, size, updated_at`,
    [path, contentType, buf.toString('base64'), buf.length]);
  return entry(rows[0]);
}

/** Copie un fichier sous un autre chemin, sans faire transiter ses octets par la fonction. */
async function copy(from, to) {
  const rows = await query(
    `INSERT INTO files (path, content_type, bytes, size, updated_at) SELECT $2, content_type, bytes, size, clock_timestamp() FROM files WHERE path = $1
     ON CONFLICT (path) DO UPDATE SET content_type = EXCLUDED.content_type, bytes = EXCLUDED.bytes, size = EXCLUDED.size, updated_at = EXCLUDED.updated_at
     RETURNING path, size, updated_at`,
    [from, to]);
  if (!rows.length) throw new Error('source introuvable : ' + from);
  return entry(rows[0]);
}

/** Supprime des fichiers par leurs chemins. */
async function del(paths) {
  const list = [].concat(paths).filter(Boolean);
  if (list.length) await query('DELETE FROM files WHERE path = ANY($1::text[])', [list]);
}

/** Lit un fichier : { contentType, body, uploadedAt } ou null. */
async function get(path) {
  const rows = await query("SELECT content_type, encode(bytes, 'base64') AS b64, updated_at FROM files WHERE path = $1", [path]);
  if (!rows.length) return null;
  return { contentType: rows[0].content_type, body: Buffer.from(rows[0].b64, 'base64'), uploadedAt: new Date(rows[0].updated_at) };
}

module.exports = { list, put, copy, del, get, fileUrl, SCHEMA };
