// La bibliothèque des overlays : une fiche par overlay, utilisée par l'accueil et la navigation.

export interface OverlayEntry {
  id: 'songes' | 'forge';
  name: string;
  /** Une phrase : ce que l'overlay montre à l'antenne. */
  pitch: string;
  /** Ce qu'il suit tout seul, en quelques mots. */
  tracks: string[];
  /** Page de présentation et d'installation. */
  page: string;
  /** Création de l'adresse personnelle et des images (page Mon overlay). */
  setup: string;
  /** Démo animée (iframe), et sa hauteur utile en pixels pour 580 de large. */
  demo: string;
  demoHeight: number;
  /** Ambiance de l'aperçu sur l'accueil. */
  theme: 'astral' | 'parchment';
}

export const OVERLAYS: OverlayEntry[] = [
  {
    id: 'songes',
    name: 'Songes Infinis',
    pitch: 'Le compteur de run : salle sur 26, palier, difficulté, runs, légendes et coffres.',
    tracks: ['Salle et palier', 'Difficulté', 'Nouvelles runs'],
    page: '/songes',
    setup: '/reglages',
    demo: '/overlay?demo=1',
    demoHeight: 312,
    theme: 'astral',
  },
  {
    id: 'forge',
    name: 'Forgemagie',
    pitch: "L'objet, son jet, les runes passées, et une grosse annonce quand un exo PA, PM, PO ou dommages passe.",
    tracks: ['Lignes et jet', 'Runes passées', 'Exos'],
    page: '/forgemagie',
    setup: '/reglages?o=forge',
    demo: '/forge?demo=1',
    demoHeight: 430,
    theme: 'parchment',
  },
];
