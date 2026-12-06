// Drops de légende lus dans la fenêtre de fin de combat (« Combat terminé ») par le moteur de butin commun au Farm
// (src/lib/loot/) :
// les icônes de la colonne Butin des gagnants sont comparées aux icônes DofusDB de la liste des légendes.
//  - ligne d'un perso de Mon overlay (ou n'importe quel gagnant si aucun perso n'est réglé) : « mon » drop ;
//  - autre ligne des gagnants : drop du groupe. Les perdants (monstres) ne sont jamais lus.
// La liste DofusDB (typeId 219) contient aussi des objets qui ne sont pas des légendes (Bribe de rêve, Reflet
// onirique, Fragment de prysmaradite, très courants en Songes) : gardés comme concurrents pour la comparaison
// (une Bribe ne peut pas passer pour une légende qui lui ressemble), mais jamais comptés comme drop.
import { iconRefs, type CombatReading, type IconCache, type IconRef, type Img } from '../lib/loot';
import type { Legend } from './legends';

export interface LegendItem { id: number; name: string; legend: Legend; isLegend: boolean }
export interface LegendDrop { legend: Legend; mine: boolean; row: string }

/** Une vraie légende (« Légende de… », « Légende animale de… »), pas une Bribe de rêve. */
export const isLegendName = (name: string) => /^\s*l[ée]gende/i.test(name || '');

/** Les entrées de la liste DofusDB, avec un identifiant stable (le numéro de l'icône, sinon la position). */
export function legendItems(legends: Legend[]): LegendItem[] {
  return legends.map((l, i) => {
    const n = Number(/(\d+)\.\w+$/.exec(l.img)?.[1]);
    return { id: Number.isFinite(n) && n > 0 ? n : -(i + 1), name: l.name, legend: l, isLegend: isLegendName(l.name) };
  });
}

/** Les drops de légende d'un combat lu : à moi (un de mes persos) ou au groupe. */
export function dropsOf(reading: CombatReading<LegendItem>, chars: string[]): LegendDrop[] {
  return reading.loot
    .filter((l) => l.item.isLegend)
    // nom affiché : le perso reconnu, sinon le nom lu sans le bruit de l'OCR en tête (« - Tyrana »)
    .map((l) => ({ legend: l.item.legend, mine: chars.length ? !!l.char : true, row: l.char || l.row.replace(/^[^\p{L}]+/u, '') }));
}

/**
 * Icônes des légendes, chargées une fois par page (toutes les instances de l'overlay les partagent) : en cours
 * (undefined), chargée, ou introuvable (null).
 */
export const legendIcons: IconCache = new Map();

/** Les références pour la comparaison, une fois toutes les icônes chargées (null tant qu'il en manque). */
export function legendRefs(items: LegendItem[], load: (url: string) => Promise<Img | null>, cache = legendIcons): IconRef<LegendItem>[] | null {
  return iconRefs(items, (i) => i.legend.img, load, cache);
}
