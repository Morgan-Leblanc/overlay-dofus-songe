// Couleurs de départ du masque de chat.
//
// Le plus fiable : dans Dofus, donner à chaque canal à cacher une couleur vive et unique (le jeu permet de
// recolorer les canaux), puis recopier son code ici. Les SUGGESTIONS ci-dessous sont choisies loin du gris
// des horodatages, du blanc du commerce et du jaune des infos système.
//
// Les PRESETS reprennent les couleurs d'origine quand on les connaît :
// - Alliance et Commerce : mesurées sur une vraie capture du chat de Dofus 3 (thème par défaut), médiane des
//   pixels du texte. Fiables pour ce thème, à la compression de la capture près.
// - Privé, Guilde, Groupe, Recrutement : aucune source officielle ni capture ; teintes reprises des guides de
//   joueurs (privé rose sur Dofus 3 d'après le propriétaire du site, guilde violette, groupe bleu, recrutement gris).
//   Confiance faible : à reprendre à la pipette sur sa propre capture.

export type Confidence = 'mesurée' | 'faible';

export interface ChannelPreset {
  id: string;
  label: string;
  hex: string;
  /** Cochée d'office (les trois canaux demandés : privé, guilde, alliance). */
  defaultOn: boolean;
  confidence: Confidence;
}

export const PRESETS: ChannelPreset[] = [
  { id: 'prive', label: 'Privé', hex: '#f07df0', defaultOn: true, confidence: 'faible' },
  { id: 'guilde', label: 'Guilde', hex: '#a57bff', defaultOn: true, confidence: 'faible' },
  { id: 'alliance', label: 'Alliance', hex: '#e4d9a2', defaultOn: true, confidence: 'mesurée' },
  { id: 'groupe', label: 'Groupe', hex: '#66ccff', defaultOn: false, confidence: 'faible' },
  { id: 'commerce', label: 'Commerce', hex: '#e5dddc', defaultOn: false, confidence: 'mesurée' },
  { id: 'recrutement', label: 'Recrutement', hex: '#b8b8b8', defaultOn: false, confidence: 'faible' },
];

/** Couleurs faciles à détecter, à donner aux canaux dans les options du chat de Dofus. */
export const SUGGESTIONS: { hex: string; name: string }[] = [
  { hex: '#ff00ff', name: 'Magenta' },
  { hex: '#00e5ff', name: 'Cyan' },
  { hex: '#39ff14', name: 'Vert vif' },
  { hex: '#ff3b30', name: 'Rouge' },
  { hex: '#3d7bff', name: 'Bleu roi' },
];

/** Couleurs du thème par défaut de Dofus 3 qu'il ne faut PAS cacher (mesurées sur la même capture). */
export const DOFUS3_REFERENCE = {
  chatBackground: '#47414d',   // fond violet-gris semi-transparent, médiane des pixels sombres
  timestamp: '#d3cfda',        // [09:47] et (Canal), gris clair, sur toutes les lignes
  infoSystem: '#ddd774',       // « Dofus Pourpre équipé. »
  infoName: '#e9ebb6',         // pseudos et liens d'objets [ ... ] jaune pâle
} as const;

/** Nombre de couleurs que le shader sait suivre (une paire couleur + case à cocher par emplacement). */
export const MAX_COLORS = 6;

export function presetById(id: string): ChannelPreset | undefined {
  return PRESETS.find((p) => p.id === id);
}
