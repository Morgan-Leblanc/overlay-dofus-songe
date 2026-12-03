# Overlay multi (Songes + Forgemagie) — design court

## Intention
Une seule source OBS pour les deux overlays. Elle montre le compteur des Songes quand le joueur est en Songes,
la carte de forge quand la fenêtre de forgemagie est ouverte. Le streamer n'a plus à cacher/montrer des sources.
Les deux configs restent séparées (« un overlay avec double config »).

## Objectifs / non-objectifs
- Objectif : bascule automatique selon ce que lit la capture, sans intervention.
- Objectif : une seule connexion OBS et une seule capture par passage (pas de charge doublée sur OBS).
- Non-objectif : trouver tout seul la fenêtre de forgemagie dans l'écran (le cadrage reste à faire une fois).
- Non-objectif : positions différentes pour chaque overlay dans la source (même coin, l'un remplace l'autre).
- Anti-objectif : que les deux overlays clignotent l'un sur l'autre, ou que des réglages existants se perdent.

## Approches
1. **Page `/multi` qui contient les deux overlays existants + une boucle de capture partagée** — retenue.
   Réutilise Overlay et Forge tels quels ; une seule capture lue par les deux suivis.
2. Deux iframes `/overlay` et `/forge` dans une page — écartée : deux connexions OBS, deux lectures par passage.
3. Réécrire un overlay fusionné — écartée : tout à retester sans gain.

## Ce qui est décidé
- Adresse : `/multi?k=CLE`, source Navigateur 580 × 1000 comme les autres.
- Boucle partagée : un passage = une capture de la source du jeu, donnée au lecteur des Songes (bandeau) puis à
  celui de la forge (zone cadrée). Les trackers existants gagnent un mode « nourri de l'extérieur ».
- Bascule : forge vue récemment → carte de forge (prioritaire) ; sinon bandeau des Songes vu récemment →
  compteur ; sinon rien n'est affiché. Fondu entre les deux. Tant que le suivi n'est pas actif, on montre
  les Songes (comme aujourd'hui sans suivi).
- Les deux overlays gardent chacun leurs réglages OBS (compteurs, exos, cadrage) et leur apparence de l'atelier.
- Interagir : clic sur l'overlay affiché → son panneau ; deux onglets Songes / Forge pour régler l'autre.
  Connexion OBS (port, mot de passe, source) commune aux deux en mode multi.
- Site : sur Mon overlay, un lien OBS « Multi (Songes + Forge) » ; une section Multi dans Aide.
- `/overlay` et `/forge` restent inchangés pour qui les utilise déjà.

## Laissé au constructeur
- Délais exacts de « vu récemment » (de l'ordre de 6 s pour la forge, 20 s pour les Songes).
- Où vit la connexion OBS commune (fusion des réglages existants des deux overlays au premier lancement).
- Cadence du passage partagé (≈ 2 s, celle de la forge).
