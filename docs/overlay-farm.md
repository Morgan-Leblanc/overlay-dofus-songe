# Overlay Farm : lecture des gains dans le chat et du butin de fin de combat

Source OBS `/farm?k=CLE` (580 × 1000). Code : `src/farm/`. Ce document dit ce que le comptage automatique **suppose**
du jeu, et ce qu'il faut valider sur de vraies captures de Dofus 3 (client Unity).

## D'où vient la logique

- **Le butin des combats n'est pas écrit dans le chat** (vérifié sur de vraies captures) : il n'apparaît qu'en
  **icônes**, sans texte, dans la colonne « Butin » de la fenêtre « Combat terminé ». Le farm le lit à part
  (moteur commun aux Songes `src/lib/loot/`, voir « Butin de fin de combat » plus bas et `docs/butin-fin-de-combat.md`), en reconnaissant les icônes DofusDB des items suivis.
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

## Butin de fin de combat (`src/lib/loot/`, commun aux Songes)

La fenêtre « Combat terminé » est retrouvée sans OCR, quel que soit le thème (`findWindow` : grand panneau uni,
sombre et peu saturé, de n'importe quelle teinte ; détail dans `docs/butin-fin-de-combat.md`) dans la zone cadrée, ou dans toute la capture si rien n'est cadré (cadrage facultatif depuis le
06/12/2026, après un échec sur une vraie capture OBS 1919 × 1076 cadrée large). L'OCR ne tourne que sur la fenêtre
retrouvée, jamais sur toute la capture. Dans le cadre, rien n'est supposé fixe : tout est retrouvé à partir des mots lus.

À chaque capture (1,5 s), dans `FarmTracker.readCombat` (`FightWatch`, `combatReader`) puis `readCombat` :

1. **Fenêtre, sans OCR** (`findWindow`, ≈ 10 ms) : un grand panneau uni de la couleur d'un thème de fenêtre
   (violet-gris, bleu nuit, vert sombre…). Sinon rien de plus.
2. **Zone immobile** (`thumb`, vignette 16 × 12) : si elle n'a pas bougé depuis la capture précédente, la lecture
   précédente resservit sans OCR (fenêtre restée ouverte, autre fenêtre posée là).
3. **Repères** : OCR de la fenêtre agrandie 2 à 3,5 fois (texte clair → noir, seuil d'après le fond de la fenêtre,
   `textFloor` ; second essai avec un seuil local si rien n'est trouvé) :
   « GAGNANTS », l'en-tête « Nom de personnage / Niveau / Expérience gagnée / Kamas / Butin » (« Butin » à une faute
   près, avec « Niveau », « Kamas » ou « Expérience » sur la ligne, ou sous « GAGNANTS ») et « PERDANTS ». Ils donnent
   la colonne Butin, la colonne des noms, la bande des gagnants et l'échelle (hauteur du texte). Pas d'en-tête : ce
   n'est pas la fenêtre (ou elle est sur l'onglet Résumé / Statistiques).
4. **Durée et tours** (« 01:33 • 11 ») : OCR à part de la ligne des onglets, à droite au-dessus de « GAGNANTS »,
   agrandie 3 fois, icônes effacées (`dropBlobs`). Lue dans toute la fenêtre, elle se perd (2e capture).
5. **Lignes des gagnants** : OCR de la bande seule, portraits effacés (sinon « Tyrana » est lu « és »). Le nom (colonne
   des noms) est rapproché des **personnages de Mon overlay** (ceux des Songes, `/api/images`), même tolérance que les
   items (`findItem`). Seules leurs lignes comptent ; sans personnage réglé, toutes les lignes des gagnants. Les
   perdants (monstres) sont hors de la bande.
6. **Icônes** (`findIcons`) : dans la case Butin de chaque ligne retenue, colonnes de pixels qui tranchent sur le fond
   de la ligne (écart > 28), regroupées (trou ≤ 15 % de la taille d'une icône), bornées en hauteur ; le bord de la
   fenêtre et le fond hors de la ligne surlignée sont écartés. Une case **encadrée** (objet rare : case plus claire,
   cadre) est reconnue (`framedSlot`) et on compare ce qu'il y a dedans, sur le fond de la case.
7. **Quantité** (`readBadge`) : OCR de l'icône agrandie, l'icône elle-même effacée ; un seul mot, nombre de 2 à 9999 :
   c'est la quantité, et l'endroit du nombre est laissé hors de la comparaison. Sinon 1.
8. **Reconnaissance** (`matchIcon`) : seulement contre les icônes des **items suivis** (DofusDB, chargées en
   `crossOrigin` : `api.dofusdb.fr` répond `Access-Control-Allow-Origin: *`, le canvas reste lisible). Chaque icône
   (en jeu : écart au fond ; DofusDB : alpha, posée sur la couleur du fond) est recadrée sur sa silhouette et réduite
   à 16 × 16 : corrélation normalisée de la silhouette et de la luminosité (moitié-moitié), moins une pénalité si les
   teintes moyennes n'ont rien à voir. Comptée si le score ≥ **0,85** et devance le deuxième de **0,08** ; sinon
   ignorée (pas de faux positif). Le farm attend que toutes les icônes suivies soient chargées.
9. **Une fois par combat** (`CombatFollower`) : une lecture compte quand elle est lue deux fois pareille ; ensuite plus
   rien tant que la fenêtre reste à l'écran (2 captures sans elle pour la dire fermée). L'empreinte = durée et tours
   + chiffres des lignes retenues + butin reconnu ; une fenêtre rouverte avec la même empreinte n'est pas recomptée,
   même après un rechargement de la source (`lastFight` gardé dans l'état). Sans durée lisible, rien n'est compté
   (deux combats peuvent rapporter la même expérience : c'est le cas des deux vraies captures).
10. Les gains passent par le même `onGains` que le chat : compteurs, « +N », vitrine, « vu » du multi (`gainAt`).

Mesures sur les vraies captures (`tests/ocr/combat-reel.test.ts`, Node, Tesseract.js 5) :

| | Score |
|---|---|
| Fragment d'anomalie (capture 1 / 2) | 0,949 / 0,939 |
| Avec un « 3 » synthétique dessiné dessus | 0,948 |
| Meilleur témoin, seul (Laine de Bouftou, blanche) | 0,755 |
| Autres témoins (Poudre de Perlinpainpain, Grain de Sel, Coquille de Dragoeuf Calcaire, pierres…) | 0,66 et moins |
| Icône turquoise en case encadrée (capture 2), contre tous | 0,62 au mieux |

Temps : OCR de la fenêtre ≈ 250 ms, ligne des onglets ≈ 30 ms, bande des gagnants ≈ 25 ms, nombre par icône ≈ 10 ms ;
pixels (préparation, icônes, comparaison à 8 items) < 15 ms. Dans OBS (Tesseract en WebAssembly), compter 1,5 à 2 fois
plus. Uniquement quand la zone ressemble à une fenêtre et a bougé ; le reste du temps, < 1 ms.

Limites : une seule taille d'icône observée (≈ 24 px, rendu très pâle) ; quantité jamais vue en vrai (le « 3 » est
synthétique, en bas à droite) ; plusieurs personnages et une ligne de butin qui déborde (« +N ») jamais vus ; une
fenêtre déplacée hors du cadre n'est plus lue (recadrer, ou cadrer large).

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
- Le butin de combat ne passe pas par le chat : il est lu dans la fenêtre de fin de combat, retrouvée toute seule (voir plus haut).
- Les types d'objets « ressources » et « consommables » de DofusDB sont listés dans `dofusdb.ts` (relevé du 06/12/2026).

## À valider sur de vraies captures (à fournir par Morgan)

Captures PNG pleine taille de la source OBS du jeu (comme `GetSourceScreenshot`), chat visible, de préférence avec et
sans l'heure des messages :

1. récolte (paysan, bûcheron, alchimiste…) : 3 à 4 récoltes d'affilée, dont deux identiques ;
2. fin de combat (fait : deux captures dans `tests/fixtures/farm/combat/`) ; manquent : un butin avec une quantité
   > 1, plusieurs personnages gagnants, beaucoup d'objets, une capture OBS pleine taille (pas seulement la fenêtre) ;
3. objet reçu d'une quête ou d'un PNJ, objet consommé ou vendu (pour vérifier qu'ils ne comptent pas ou bien) ;
4. chat avec messages de joueurs (commerce, guilde) mentionnant un item suivi ;
5. la notification de récolte à l'écran (le `+N` au-dessus du personnage ou en bord d'écran) si elle existe ;
6. la police et les couleurs du chat (thème clair/sombre, taille de police réglée).

Pour chaque capture, la phrase exacte attendue et le compte attendu. Elles iront dans `tests/fixtures/farm/` à la place
des images synthétiques (`make-chat.mjs`), et leurs lignes dans `src/farm/fixtures.ts`.

## Tester

- `npm test` : `src/farm/*.test.ts` (lignes bruitées, défilement, doublons, recherche DofusDB, rendu, réglages ; butin :
  icônes des vraies captures, empreintes, une fois par combat) et `tests/ocr/combat-reel.test.ts` (lecture complète
  des deux vraies fenêtres de fin de combat avec le vrai OCR, ≈ 2 s).
- Bout en bout avec le vrai OCR : générer les captures (`make-chat.mjs`), `npm run build && npm run preview`, puis
  `tests/fixtures/farm/e2e-ocr.cjs` (Playwright) : faux OBS qui sert ces captures, vrai Tesseract.js ; attendu :
  0 au départ, Blé 5 après `chat-2.png` (et toujours 5 en le relisant), Bois de Frêne 3 après `chat-3.png`.
- En vrai : source `/farm?k=…` dans OBS, WebSocket branché, zone du chat cadrée, puis récolter : la ligne « Dernière
  ligne comptée » du panneau montre ce qui a été lu.

## Réutilisé par les Songes (drops de légende)

Même moteur (`src/lib/loot/`), mode `SONGES_MODE`. `readCombat(zone, refs, chars, ocr, opts)` accepte des réglages
facultatifs, sans effet sur le Farm (`FARM_MODE`, défauts) :
`allRows` (butin de toutes les lignes des gagnants, chaque trouvaille porte `char`, le perso reconnu ou null),
`qty: false` (pas d'OCR de quantité par icône) et `prefilter` (les références d'une tout autre teinte ne sont pas
comparées : la pénalité de teinte borne leur score sous `MATCH_MIN − MATCH_MARGIN`, la décision est la même).
`refSig` garde par icône deux signatures (fond noir, fond blanc) et interpole la luminosité selon le fond : 33 icônes
comparées en ≈ 0,15 ms au lieu de ≈ 20 ms. `combatReader<T>(opts)` est générique. Voir `src/overlay/legendDrops.ts`.
