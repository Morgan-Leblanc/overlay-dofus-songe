# Overlay Farm : lecture des gains dans le chat

Source OBS `/farm?k=CLE` (580 × 1000). Code : `src/farm/`. Ce document dit ce que le comptage automatique **suppose**
du jeu, et ce qu'il faut valider sur de vraies captures de Dofus 3 (client Unity).

## D'où vient la logique

- **Pas de lecture de l'écran de fin de combat dans le dépôt.** Les drops de légendes de l'overlay Songes se valident
  à la main dans le panneau (« Valider le drop », « Qui l'a eue ») ; les pseudos enregistrés sur la clé étaient prévus
  pour lire cet écran, mais aucun code ne le fait. La fenêtre de butin montre surtout des **icônes** avec un nombre
  (pas de nom lisible) : la lire demanderait de reconnaître les icônes, hors de portée de l'OCR texte actuel.
- **Le mécanisme « légendes » réutilisé** est celui de la première version de l'overlay (commit `c74ea88`, retiré
  avec le passage au WebSocket d'OBS) : la zone du chat était lue, les lignes écrites par des joueurs écartées
  (`infoLines`), et chaque nom de légende normalisé (`norm` de `src/overlay/legends.ts`) compté ; une hausse du compte
  entre deux lectures = un drop. L'overlay Farm reprend ce filtre (`infoMask` dans `parse.ts`) et la normalisation,
  et remplace le « compte qui monte » par un suivi du fil du chat (`chat.ts`), qui ne rate plus une ligne nouvelle
  quand une ancienne sort en haut au même moment.

## Chaîne de lecture

1. `captureLoop.ts` (commun) : capture de la source du jeu via le WebSocket d'OBS, toutes les 1,5 s.
2. `farm/ocr.ts` : découpe de chaque zone cadrée (`cut` de la forge : agrandie, gris inversés : texte clair → sombre),
   Tesseract.js `fra`, une ligne de texte par ligne de chat.
3. `farm/chat.ts` (`ChatFollower`) : **double lecture** (une capture compte si elle est lue deux fois pareil), puis
   rattachement au fil déjà lu (`overlap`) : seules les lignes qui le prolongent sont nouvelles. Deux lignes sont « les
   mêmes » à 85 % de caractères près **et** avec les mêmes nombres (heure, quantité), confusions O/0, l/1 corrigées.
   La première lecture confirmée sert de départ (le chat déjà affiché ne compte pas). Un chat entièrement inconnu
   d'au moins 4 lignes (autre onglet, fenêtre posée dessus) repart de zéro sans compter.
4. `farm/parse.ts` : lignes de joueurs écartées, puis `parseGain` : verbe de gain avant le nom (ou `+N` en tête),
   rapprochement flou du nom (`match.ts` : Levenshtein, 0 faute sur un nom de 4 lettres ou moins, 1 jusqu'à 8, puis
   1 par tranche de 10 lettres, 3 au plus ; le nom le plus long gagne : « Bois de Frêne » avant « Frêne »), quantité.
5. `farm/model.ts` (`applyGains`) : gains additionnés par item, animation `+N`, dernière ligne comptée affichée dans
   le panneau.

## Formats de messages supposés (à valider)

| Format | Exemple | Statut |
|---|---|---|
| Gain d'objet (chat, info) | `Vous avez obtenu 12 'Blé'.` / `« Blé »` / `[Blé]` | supposé, format Dofus 2 connu |
| Récolte (chat, info) | `Vous avez récolté 7 Ortie.` | supposé |
| Quantité après le nom | `Vous avez obtenu Potion de Rappel x 2`, `(x4)` | toléré |
| Notification flottante | `+5 Blé` | toléré si une 2e zone la cadre ; position et durée inconnues |
| Heure des messages | `[14:02] …` | option du chat, **fortement conseillée** |
| Ligne de joueur | `[14:00] (Commerce) Pseudo : …`, `Pseudo : …` | ignorée |
| Perte, vente, échange | `Vous avez perdu 1 …`, `vendu`, `échangé`… | ignorée |

Mots de gain reconnus (une faute de lecture tolérée) : obtenu(e)(s), récolté(e)(s), gagné(s), ramassé(s), reçu(s), butin.

## Limites connues

- **Sans l'heure des messages**, un chat plein qui défile sur des lignes strictement identiques (« Vous avez obtenu
  3 Blé. » plusieurs fois) ne permet pas de voir qu'une ligne est arrivée : rien n'est compté (test « limite connue »).
  Avec l'heure, deux gains identiques à des minutes différentes sont distincts ; dans la même minute, ils comptent tant
  que le fil n'est pas rompu.
- Le décor du jeu derrière un chat transparent peut gêner l'OCR : laisser le fond du chat opaque.
- Un nom d'item absent des 8 suivis n'est jamais compté (pas de détection « tout ce qui tombe »).
- La fin de combat n'est lue que si le jeu écrit le butin dans le chat (à vérifier).
- Les types d'objets « ressources » et « consommables » de DofusDB sont listés dans `dofusdb.ts` (relevé du 06/12/2026).

## À valider sur de vraies captures (à fournir par Morgan)

Captures PNG pleine taille de la source OBS du jeu (comme `GetSourceScreenshot`), chat visible, de préférence avec et
sans l'heure des messages :

1. récolte (paysan, bûcheron, alchimiste…) : 3 à 4 récoltes d'affilée, dont deux identiques ;
2. fin de combat avec butin : le chat montre-t-il les objets gagnés ? quelle phrase exacte ?
3. objet reçu d'une quête ou d'un PNJ, objet consommé ou vendu (pour vérifier qu'ils ne comptent pas ou bien) ;
4. chat avec messages de joueurs (commerce, guilde) mentionnant un item suivi ;
5. la notification de récolte à l'écran (le `+N` au-dessus du personnage ou en bord d'écran) si elle existe ;
6. la police et les couleurs du chat (thème clair/sombre, taille de police réglée).

Pour chaque capture, la phrase exacte attendue et le compte attendu. Elles iront dans `tests/fixtures/farm/` à la place
des images synthétiques (`make-chat.mjs`), et leurs lignes dans `src/farm/fixtures.ts`.

## Tester

- `npm test` : `src/farm/*.test.ts` (lignes bruitées, défilement, doublons, recherche DofusDB, rendu, réglages).
- Bout en bout avec le vrai OCR : générer les captures (`make-chat.mjs`), `npm run build && npm run preview`, puis
  `tests/fixtures/farm/e2e-ocr.cjs` (Playwright) : faux OBS qui sert ces captures, vrai Tesseract.js ; attendu :
  0 au départ, Blé 5 après `chat-2.png` (et toujours 5 en le relisant), Bois de Frêne 3 après `chat-3.png`.
- En vrai : source `/farm?k=…` dans OBS, WebSocket branché, zone du chat cadrée, puis récolter : la ligne « Dernière
  ligne comptée » du panneau montre ce qui a été lu.
