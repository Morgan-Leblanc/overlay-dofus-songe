// La bibliothèque des overlays : une fiche par overlay, utilisée par l'accueil et la navigation.

export interface OverlayEntry {
  id: 'songes' | 'forge' | 'farm' | 'masque';
  name: string;
  /** Une phrase : ce que l'overlay montre à l'antenne. */
  pitch: string;
  /** Ce qu'il suit tout seul, en quelques mots. */
  tracks: string[];
  /** Page de présentation et d'installation. */
  page: string;
  /** Création de l'adresse personnelle et des images (page Mon overlay). */
  setup: string | null;
  /** Démo animée (iframe), et sa hauteur utile en pixels pour 580 de large ; sans démo, un visuel à la place. */
  demo: string | null;
  demoHeight: number;
  /** Ambiance de l'aperçu sur l'accueil. */
  theme: 'astral' | 'parchment' | 'meadow' | 'mask';
  /** Petit badge (« Nouveau »…). */
  badge?: string;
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
  {
    id: 'farm',
    name: 'Farm',
    pitch: 'Tes ressources et consommables farmés, avec compteurs et objectifs, comptés tout seuls en lisant le chat.',
    tracks: ['Items DofusDB', 'Compteurs', 'Objectifs'],
    page: '/aide#farm',
    setup: '/reglages?o=farm',
    demo: '/farm?demo=1',
    demoHeight: 340,
    theme: 'meadow',
    badge: 'Nouveau',
  },
  {
    id: 'masque',
    name: 'Masque du chat',
    pitch: "Cache à l'antenne tes messages privés, de guilde ou d'alliance, d'après leur couleur. Un filtre OBS, sans aucun délai.",
    tracks: ['Par couleur', 'Temps réel', 'Filtre OBS'],
    page: '/masque-chat',
    setup: null,
    demo: null,
    demoHeight: 0,
    theme: 'mask',
    badge: 'Nouveau',
  },
];
