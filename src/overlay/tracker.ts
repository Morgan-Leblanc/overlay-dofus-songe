// Suivi automatique des Songes : à chaque capture du jeu (voir captureLoop), on lit le bandeau des Songes.
// Option « Drops auto » : la fenêtre de fin de combat est lue comme pour le Farm (src/farm/loot.ts), et chaque
// légende reconnue dans le butin des gagnants devient un drop (à moi ou au groupe), une seule fois par combat.
import { ObsCaptureLoop, loopProblem, pickSource, type LoopDeps, type LoopSnapshot } from './captureLoop';
import { readBanner, type OcrEngine } from './ocr';
import { parseBanner, ReadingFilter, type Reading } from './banner';
import type { OverlayState } from './model';
import type { Legend } from './legends';
import { dropsOf, legendItems, legendRefs, type LegendDrop, type LegendItem } from './legendDrops';
import { CombatFollower, type CombatReading, type IconRef, type Img } from '../farm/loot';
import { combatReader, loadIcon } from '../farm/ocr';
import type { Region } from '../forge/ocr';

export { pickSource, type TrackerError } from './captureLoop';

export const TICK_MS = 1500;
/** Sans bandeau des Songes lu pendant ce délai, on considère que le joueur n'est plus en songe. */
export const AWAY_MS = 20000;

export interface TrackerSnapshot extends LoopSnapshot {
  last: Reading | null;
  /** Moment de la dernière lecture du bandeau des Songes (0 : jamais). */
  seenAt: number;
  /** Dernière capture où la fenêtre de fin de combat a été reconnue (0 : jamais). */
  combatAt?: number;
  /** Ce qu'a donné le dernier combat lu (pour le panneau). */
  combat?: string;
}

export type SongesCombatRead = (imageData: string, engine: OcrEngine, region: Region, refs: IconRef<LegendItem>[], chars: string[]) => Promise<CombatReading<LegendItem> | null>;

/** Toute la capture : la fenêtre de fin de combat y est retrouvée à sa couleur. */
const WHOLE_CAPTURE: Region = { x: 0, y: 0, w: 1, h: 1 };

export interface TrackerDeps extends LoopDeps {
  getState: () => OverlayState;
  /** Une lecture confirmée (deux fois la même de suite). */
  onReading: (r: Reading) => void;
  read?: (imageData: string, engine: OcrEngine) => Promise<string>;
  /** Liste des légendes DofusDB (avec leurs icônes). */
  getLegends?: () => Legend[];
  /** Personnages du streamer (Mon overlay). */
  getChars?: () => string[];
  /** Légendes reconnues dans le butin d'un combat (`fight` : son empreinte, à garder dans l'état). */
  onDrops?: (drops: LegendDrop[], fight: string) => void;
  readCombat?: SongesCombatRead;
  loadIcon?: (url: string) => Promise<Img | null>;
  /** Cache des icônes (tests) ; par défaut, celui de la page. */
  iconCache?: Map<string, Img | null | undefined>;
}

export class AutoTracker extends ObsCaptureLoop {
  private filter = new ReadingFilter();
  private last: Reading | null = null;
  private seenAt = 0;
  private fights: CombatFollower<LegendItem> | null = null;
  private combatAt = 0;
  private combat = '';
  private readFight: SongesCombatRead;
  private items: { list: Legend[]; items: LegendItem[] } | null = null;

  constructor(private deps: TrackerDeps) {
    super(deps);
    // toutes les lignes des gagnants (drops du groupe aussi), sans lire de quantité, tri par teinte avant comparaison
    this.readFight = deps.readCombat ?? combatReader<LegendItem>({ allRows: true, qty: false, prefilter: true });
  }

  protected settings() { return this.deps.getState(); }

  snapshot(): TrackerSnapshot {
    return { ...this.loopSnapshot(), last: this.last, seenAt: this.seenAt, combatAt: this.combatAt, combat: this.combat };
  }

  /** Mode double overlay : la capture vient de la boucle partagée (src/multi/sharedLoop.ts). */
  feed(imageData: string, engine: OcrEngine, now: number) { return this.handle(imageData, engine, now); }

  protected async handle(imageData: string, engine: OcrEngine, now: number) {
    const text = await (this.deps.read ?? readBanner)(imageData, engine);
    const r = parseBanner(text);
    if (r.depth) {
      this.last = r;
      this.seenAt = now;
      const confirmed = this.filter.push(r);
      if (confirmed && !this.disposed) this.deps.onReading(confirmed);
    }
    const s = this.deps.getState();
    if (s.autoDrop && this.deps.onDrops) await this.readDrops(imageData, engine, now, s);
  }

  /** Les légendes en références (toutes les icônes chargées), null tant qu'il en manque ou sans liste. */
  private refs(): IconRef<LegendItem>[] | null {
    const list = this.deps.getLegends?.() ?? [];
    if (!list.length) return null;
    if (this.items?.list !== list) this.items = { list, items: legendItems(list) };
    return legendRefs(this.items.items, this.deps.loadIcon ?? loadIcon, this.deps.iconCache);
  }

  private async readDrops(imageData: string, engine: OcrEngine, now: number, s: OverlayState) {
    const refs = this.refs();
    if (!refs?.some((r) => r.item.isLegend)) return;
    this.fights ??= new CombatFollower<LegendItem>(s.lastFight);
    const chars = this.deps.getChars?.() ?? [];
    const reading = await this.readFight(imageData, engine, WHOLE_CAPTURE, refs, chars);
    if (reading) this.combatAt = now;
    const fight = this.fights.push(reading);
    if (!fight || this.disposed) return;
    const drops = dropsOf(fight, chars);
    this.combat = drops.length ? drops.map((d) => `${d.legend.name} (${d.mine ? d.row : 'groupe : ' + d.row})`).join(', ')
      : 'aucune légende';
    if (drops.length) this.deps.onDrops!(drops, fight.key);
  }
}

/**
 * Option « Seulement en songe » : vrai quand le suivi lit bien les captures mais n'a pas vu le bandeau des Songes
 * depuis AWAY_MS. Une lecture ratée isolée ne suffit pas, et sans suivi actif on ne sait pas où est le joueur :
 * le compteur reste alors affiché.
 */
export function isAway(snap: Pick<TrackerSnapshot, 'seenAt' | 'activeSince'>, state: Pick<OverlayState, 'onlySongs'>, now: number) {
  return state.onlySongs && snap.activeSince > 0 && now - Math.max(snap.seenAt, snap.activeSince) > AWAY_MS;
}

/** La ligne « Suivi auto » du panneau : une consigne précise par cas plutôt qu'un message unique. */
export function statusText(snap: TrackerSnapshot, state: Pick<OverlayState, 'obsOn' | 'obsPort' | 'obsSource'> & Partial<Pick<OverlayState, 'autoDrop'>>, now = Date.now()): { text: string; ok: boolean } {
  const ok = snap.connected && snap.ocrReady && !snap.error;
  const problem = loopProblem(snap, state);
  if (problem) return { text: problem, ok };
  const src = snap.source || pickSource(snap.sources, state.obsSource) || '…';
  const read = snap.last ? `lu : salle ${snap.last.depth}, ${snap.last.diff || '?'} ${snap.last.level || ''}` : 'bandeau des Songes pas encore vu';
  let text = `Suivi auto : connecté à OBS · source « ${src} » · ` + read;
  if (state.autoDrop) {
    const shown = !!snap.combatAt && now - snap.combatAt < 10_000;
    text += shown ? ' · fin de combat lue' + (snap.combat ? ` : ${snap.combat}` : '')
      : ' · drops auto : en attente d\'une fin de combat' + (snap.combat ? ` (dernier combat : ${snap.combat})` : '');
  }
  return { text, ok };
}
