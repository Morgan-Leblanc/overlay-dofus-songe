# Butin de fin de combat : un seul moteur pour le Farm et les Songes

La fenêtre « Combat terminé » de Dofus 3 est lue par un seul moteur, `src/lib/loot/`, utilisé tel quel par les deux
overlays. Seule la suite diffère :

| | Farm (`src/farm/tracker.ts`) | Songes (`src/overlay/tracker.ts`) |
|---|---|---|
| Mode | `FARM_MODE` | `SONGES_MODE` |
| Lignes lues | celles de mes persos (Mon overlay), toutes sans perso réglé | toutes les lignes des gagnants (à moi / au groupe) |
| Références | icônes des items suivis | les 33 entrées DofusDB des Songes (30 légendes + 3 concurrents jamais comptés) |
| Quantité | lue sur l'icône si un nombre est lisible, sinon 1 | non (une légende = un drop) |
| Une fois par combat | `FightWatch` → `CombatFollower`, empreinte `lastFight` dans l'état | idem |

## Structure

- `engine.ts` : fonctions pures sur des pixels RGBA. `findWindow` (la fenêtre sans OCR), `textFloor` / `textImage` /
  `textImageLocal` (texte clair → noir), `findLayout` (GAGNANTS, en-tête « … Butin », PERDANTS), `parseStamp` /
  `stampBox` (durée et tours), `winnerRows`, `findIcons`, `matchIcon`, `readBadge`, `readCombat`.
- `follower.ts` : `CombatFollower`, `sameFight` (une lecture confirmée deux fois, comptée une seule fois).
- `reader.ts` : branchement navigateur (`grabRegion`, `combatOcr`, `loadIcon`) et `combatReader(mode)` : recherche de la
  fenêtre d'abord, lecture précédente réutilisée si la fenêtre n'a pas bougé (vignette 16 × 12), OCR sinon.
- `watch.ts` : `FightWatch` (icônes de référence chargées une fois, lecture, une fois par combat), `iconRefs`,
  `FARM_MODE`, `SONGES_MODE`, `WHOLE_CAPTURE`.

## Fenêtre et texte, quel que soit le thème

1. **Fenêtre sans OCR** (`findWindow`, ≈ 10 ms sur une capture 1080p) : sur une grille de points, les pixels « de
   panneau » (max des canaux entre 24 et 175, saturation ≤ 0,45, n'importe quelle teinte) et unis (proches d'un
   voisin). Les trois couleurs les plus fréquentes sont candidates ; pour chacune, le plus grand rectangle de pixels de
   sa famille (même teinte à 14 près, luminosité de 0,55 à 1,9 fois) en tolérant les trous du texte et des icônes. Le
   plus grand rectangle d'au moins 360 × 240 l'emporte. Le décor (plage, chat, interface des Songes) ne passe pas.
2. **Vérification par l'OCR** : sans les repères (GAGNANTS, en-tête Butin, PERDANTS), ce n'est pas la fin de combat.
3. **Seuil de lecture adapté** (`textFloor`) : 95e centile de la luminosité du fond de la fenêtre + 35, entre 95 et
   170 (violet-gris : 170, bleu nuit : ≈ 121, vert sombre : 95), noir complet 60 au-dessus du seuil. Agrandissement
   selon la largeur de la fenêtre (`scaleFor` : 2 à 3,5).
4. **Second essai, seuil local** (`textImageLocal`) si les repères manquent : le seuil suit la moyenne locale du fond
   (texte pâle et fin d'une capture réduite). Le réglage qui trouve les repères sert ensuite pour la durée et les noms.

## Vraies captures (`tests/fixtures/farm/combat/`)

| Capture | Taille | Thème | Échelle | Attendu (vérifié par les tests) |
|---|---|---|---|---|
| `combat-fin-reel.png` | 792 × 564 | violet-gris #4f4757 | jeu | Tyrana, 1 Fragment d'anomalie (0,949), « 03:51 20 » ; aucune légende |
| `combat-fin-reel-2.png` | 792 × 562 | violet-gris | jeu | Tyrana, 1 Fragment (0,939) + icône turquoise non suivie, « 01:33 11 » ; aucune légende |
| `obs-plein-ecran.png` | 1919 × 1076 | violet-gris | capture OBS entière | fenêtre retrouvée (cadre serré, large ou absent), 1 Fragment, « 01:36 10 » |
| `songes-equipe-4.png` | 990 × 680 | bleu nuit #2b2c4a | jeu | 4 gagnants, « 02:31 2 », Légende de Rykke Errel chez Elenttari (0,890), 4 Reflets oniriques |
| `theme-vert-equipe-4.png` | 976 × 704 | vert sombre #262c2b, noms verts | jeu | 4 gagnants, « 01:41 2 », Légende animale de Kwakarticho chez Lance-Stroll (0,977), Légende de Thanatena chez Moul-Romh (0,958), 4 Reflets |
| `obs-songes-reduit.png` | 1102 × 616 | bleu nuit | jeu entier réduit (texte ≈ 5 px) | fenêtre ≈ 636 × 474 retrouvée, 4 gagnants (second essai, seuil local), Légende animale de Magicrabe chez Jeanbombeur (0,907), 4 Reflets (≈ 0,90) ; durée lue « 01:35 20 » au lieu de « 01:33 2 » |

Tests : `tests/ocr/combat-reel.test.ts`, `farm-parcours-reel.test.ts`, `songes-drops-reel.test.ts`,
`butin-themes-reel.test.ts` (les 6 captures dans les deux overlays, à moi / au groupe, une seule fois par combat,
aucune fausse légende).

## Temps (Node, Tesseract.js 5 ; compter 1,5 à 2 fois plus dans OBS)

| Étape | Temps |
|---|---|
| Recherche de la fenêtre, à chaque capture | ≈ 10 ms (1080p), rien d'autre sans fenêtre |
| Fenêtre immobile depuis la capture précédente | lecture précédente réutilisée, pas d'OCR |
| Lecture complète, fenêtre à l'échelle du jeu | 470 à 730 ms (dont OCR 380 à 630 ms) |
| Lecture complète, capture réduite (deux essais) | ≈ 800 ms (dont OCR ≈ 730 ms) |

## Limites connues

- **Quantité sur le nuage** (Reflet onirique ×42) : le nombre est gris sur un nuage blanc, ≈ 5 px de haut ; l'OCR ne
  le lit pas. Le Farm compte alors 1 par nuage (jamais une fausse quantité). Un nombre blanc sur une icône sombre
  (« 3 » synthétique) est lu.
- **Capture réduite** : les légendes et les noms passent, mais la durée est lue de travers (« 01:35 20 »). Elle reste
  stable d'une capture à l'autre, donc la règle « une fois par combat » tient ; deux combats d'affilée de même durée
  approximative et même expérience pourraient se confondre. Pour une lecture fiable : **capture OBS en résolution
  native** (fenêtre à l'échelle du jeu, texte d'au moins 7 px).
