// Le suivi de la fenêtre de fin de combat, identique pour le Farm et les Songes : à chaque capture, les icônes de
// référence chargées (une fois), la lecture (combatReader), puis une seule lecture retenue par combat
// (CombatFollower, empreinte gardée dans l'état de l'overlay : `lastFight`). Seule la suite diffère : le Farm compte
// les items suivis avec leur quantité, les Songes ne gardent que les légendes (à moi ou au groupe).
import type { OcrEngine } from '../../overlay/ocr';
import type { Region } from '../../forge/ocr';
import type { Named } from '../../farm/match';
import type { CombatReading, IconRef, Img, ReadOptions } from './engine';
import { CombatFollower } from './follower';
import { combatReader, loadIcon, type CombatRead } from './reader';

/** Farm : butin des lignes de mes persos seulement, quantité lue sur l'icône. */
export const FARM_MODE: ReadOptions = {};
/** Songes : butin de toutes les lignes des gagnants (drops du groupe), sans quantité, tri par teinte (33 références). */
export const SONGES_MODE: ReadOptions = { allRows: true, qty: false, prefilter: true };

/** Toute la capture : la fenêtre y est retrouvée seule, quel que soit son thème. */
export const WHOLE_CAPTURE: Region = { x: 0, y: 0, w: 1, h: 1 };

export type IconCache = Map<string, Img | null | undefined>;

/**
 * Les références de comparaison, une fois toutes les icônes chargées (null tant qu'il en manque : pas de comparaison
 * partielle). Le cache garde chaque icône : en cours (undefined), chargée, ou introuvable (null).
 */
export function iconRefs<T extends Named>(items: T[], urlOf: (item: T) => string | undefined, load: (url: string) => Promise<Img | null>, cache: IconCache): IconRef<T>[] | null {
  let pending = false;
  const refs: IconRef<T>[] = [];
  for (const item of items) {
    const url = urlOf(item);
    if (!url) continue;
    if (!cache.has(url)) {
      cache.set(url, undefined);
      void load(url).then((img) => cache.set(url, img), () => cache.set(url, null));
    }
    const icon = cache.get(url);
    if (icon === undefined) pending = true;
    else if (icon) refs.push({ item, icon });
  }
  return pending ? null : refs;
}

export interface FightWatchDeps<T extends Named> {
  /** Mode de lecture (FARM_MODE, SONGES_MODE). */
  mode: ReadOptions;
  /** Adresse de l'icône DofusDB d'une référence. */
  iconOf: (item: T) => string | undefined;
  /** Lecture d'une capture (tests) ; par défaut combatReader(mode). */
  read?: CombatRead<T>;
  loadIcon?: (url: string) => Promise<Img | null>;
  /** Cache des icônes ; par défaut, un par suivi. */
  iconCache?: IconCache;
}

export interface FightTick<T extends Named> {
  /** La fenêtre de fin de combat a été lue sur cette capture. */
  seen: boolean;
  /** Le combat à compter (une seule fois), sinon null. */
  fight: CombatReading<T> | null;
}

export class FightWatch<T extends Named> {
  private follower: CombatFollower<T> | null = null;
  private region = '';
  private read: CombatRead<T>;
  private cache: IconCache;

  constructor(private deps: FightWatchDeps<T>) {
    this.read = deps.read ?? combatReader<T>(deps.mode);
    this.cache = deps.iconCache ?? new Map();
  }

  /** Les références prêtes (null tant qu'une icône se charge encore). */
  refs(items: T[]): IconRef<T>[] | null {
    return iconRefs(items, this.deps.iconOf, this.deps.loadIcon ?? loadIcon, this.cache);
  }

  /**
   * Une capture. `lastFight` : empreinte du dernier combat compté, gardée dans l'état de l'overlay (reprise au premier
   * passage, ou quand la zone change). Rien n'est lu tant que les icônes ne sont pas toutes chargées.
   */
  async tick(imageData: string, engine: OcrEngine, region: Region, refs: IconRef<T>[], chars: string[], lastFight = ''): Promise<FightTick<T>> {
    const key = JSON.stringify(region);
    if (!this.follower || key !== this.region) {
      this.region = key;
      this.follower = new CombatFollower<T>(lastFight);
    }
    const reading = await this.read(imageData, engine, region, refs, chars);
    return { seen: !!reading, fight: this.follower.push(reading) };
  }
}
