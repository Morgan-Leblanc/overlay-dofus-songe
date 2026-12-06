# Overlay Songes Infinis

Site Vercel en React (Vite, TypeScript) : une page HTML par adresse, les fonctions serveur restent dans `api/` (stockage Postgres Neon, voir plus bas).

| Adresse | Page | Code |
|---|---|---|
| `/` | accueil (démo du compteur) | `src/pages/home/` |
| `/overlay?k=…` | overlay OBS (580 × 1000), suivi via le WebSocket d'OBS | `src/overlay/` |
| `/farm?k=…` | overlay OBS Farm : items suivis, compteurs, objectifs, comptage par lecture du chat ([docs](docs/overlay-farm.md)) | `src/farm/` |
| `/reglages` | mon overlay : personnages, images, lien OBS, compte | `src/pages/reglages/` |
| `/galerie`, `/admin`, `/aide` | galerie, modération, installation | `src/pages/` |

## Développer

```sh
npm install
npm run dev        # site en local (sans l'API : utiliser `vercel dev` pour l'avoir)
npm test           # tests : site (Vitest + Testing Library) et fonctions api/ (faux stockage en mémoire, tests/api/)
npm run build      # vérification des types puis build dans dist/
```

## Stockage (Neon Postgres)

Images, apparences de l'atelier, pseudos, designs de la galerie et comptes rattachés vivent dans une seule table `files` de la base Neon (`DATABASE_URL`, ajoutée par l'intégration Neon de Vercel). Chaque ligne garde le chemin qu'avait le fichier dans l'ancien Vercel Blob (`u/<empreinte de la clé>/back.png`, `gallery/<id>~<infos>/style.json`, `links/…`), son type et ses octets ; `api/_db.js` offre `list`, `put`, `copy`, `del`, `get`.

- La table est créée automatiquement (`CREATE TABLE IF NOT EXISTS`) au premier appel de chaque démarrage à froid : pas de migration à lancer.
- Les fichiers sont servis par `GET /api/file?p=<chemin>&v=<version>` : seuls les chemins d'images, d'apparences et de designs sont servis (pas les pseudos ni les comptes), avec `nosniff` et une CSP `sandbox`. Avec la bonne version, l'adresse est gardée en cache un an par le navigateur et le CDN.
- Seuls PNG, JPG et WebP sont acceptés (reconnus à leurs octets), 4 Mo au plus.
- `node scripts/verifier-neon.mjs` (avec `DATABASE_URL`) vérifie le tout sur la vraie base avec une clé jetable, puis l'efface.
- `node scripts/migrer-blob-vers-neon.mjs [--ecrire]` (avec `BLOB_READ_WRITE_TOKEN` et `DATABASE_URL`) recopie les fichiers de l'ancien Blob, si celui-ci accepte encore la lecture.

## Overlay : ce qui ne doit pas bouger

- Les adresses `/overlay?k=…` et `/reglages?k=…` sont collées dans les sources OBS des streamers.
- Les clés du navigateur `songes-overlay-v1` (réglages du compteur), `songes-overlay-v1-legendes` (cache DofusDB) et `songes-overlay-key` (clé personnelle) gardent leur nom : les réglages existants sont repris tels quels.
- Le panneau de réglages utilise des menus déroulants maison (`Dropdown`) : la fenêtre « Interagir » d'OBS n'affiche pas les listes natives.

Logique sans interface, testée à part : `model.ts` (salles, paliers, sauvegarde), `banner.ts` (lecture du bandeau), `obs.ts` (protocole WebSocket d'OBS), `tracker.ts` (suivi automatique), `legends.ts` (DofusDB).
Farm : `parse.ts` (gains dans une ligne), `chat.ts` (anti-doublon), `match.ts` (rapprochement flou), `dofusdb.ts` (recherche), `model.ts`.
