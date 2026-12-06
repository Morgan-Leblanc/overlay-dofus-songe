# Overlay Songes Infinis

Site Vercel en React (Vite, TypeScript) : une page HTML par adresse, les fonctions serveur restent dans `api/` (stockage Vercel Blob).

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
npm test           # tests : site (Vitest + Testing Library) et fonctions api/ (faux Vercel Blob en mémoire, tests/api/)
npm run build      # vérification des types puis build dans dist/
```

## Overlay : ce qui ne doit pas bouger

- Les adresses `/overlay?k=…` et `/reglages?k=…` sont collées dans les sources OBS des streamers.
- Les clés du navigateur `songes-overlay-v1` (réglages du compteur), `songes-overlay-v1-legendes` (cache DofusDB) et `songes-overlay-key` (clé personnelle) gardent leur nom : les réglages existants sont repris tels quels.
- Le panneau de réglages utilise des menus déroulants maison (`Dropdown`) : la fenêtre « Interagir » d'OBS n'affiche pas les listes natives.

Logique sans interface, testée à part : `model.ts` (salles, paliers, sauvegarde), `banner.ts` (lecture du bandeau), `obs.ts` (protocole WebSocket d'OBS), `tracker.ts` (suivi automatique), `legends.ts` (DofusDB).
Farm : `parse.ts` (gains dans une ligne), `chat.ts` (anti-doublon), `match.ts` (rapprochement flou), `dofusdb.ts` (recherche), `model.ts`.
