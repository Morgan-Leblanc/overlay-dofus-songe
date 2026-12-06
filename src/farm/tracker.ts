// Comptage automatique de l'overlay Farm : à chaque capture du jeu (voir captureLoop), on lit la ou les zones cadrées
// (le chat), on ne garde que les lignes nouvelles (ChatFollower) et on y cherche les gains des items suivis.
// Le butin des combats n'est pas écrit dans le chat : si la fenêtre de fin de combat est cadrée, on y reconnaît les
// icônes des items suivis (loot.ts), une fois par combat (CombatFollower).
import { ObsCaptureLoop, loopProblem, pickSource, type LoopDeps, type LoopSnapshot } from '../overlay/captureLoop';
import type { OcrEngine } from '../overlay/ocr';
import type { Region } from '../forge/ocr';
import { combatReader, loadIcon, readZones } from './ocr';
import { CombatFollower, type CombatReading, type IconRef, type Img } from './loot';
import { ChatFollower } from './chat';
import { gainsIn, type Gain } from './parse';
import type { FarmItem, FarmState } from './model';

export const TICK_MS = 1500;

export interface FarmSnapshot extends LoopSnapshot {
  /** Lignes lues à la dernière capture, toutes zones confondues. */
  lines: number;
  /** Dernière capture où la fenêtre de fin de combat a été reconnue (0 : jamais). */
  combatAt: number;
  /** Ce qu'a donné le dernier combat lu (pour le panneau). */
  combat: string;
  /** Dernière capture où la zone a donné du texte (0 : jamais). */
  seenAt: number;
  /**
   * Dernière capture où un gain nouveau a été compté (0 : jamais). Pour l'overlay multi, c'est ce qui compte
   * comme « écran du farm vu » : le chat est toujours à l'écran, seule l'activité dit qu'on farme.
   */
  gainAt: number;
}

export interface FarmDeps extends LoopDeps {
  getState: () => FarmState;
  /**
   * Gains lus dans des lignes nouvelles, confirmées par une double lecture, ou butin d'un combat (`fight` : son
   * empreinte, à garder dans l'état).
   */
  onGains: (gains: Gain<FarmItem>[], fight?: string) => void;
  /** Personnages du streamer (Mon overlay) : seul leur butin compte. */
  getChars?: () => string[];
  read?: (imageData: string, engine: OcrEngine, regions: Region[]) => Promise<string[][]>;
  readCombat?: CombatRead;
  loadIcon?: (url: string) => Promise<Img | null>;
}

export type CombatRead = (imageData: string, engine: OcrEngine, region: Region, refs: IconRef<FarmItem>[], chars: string[]) => Promise<CombatReading<FarmItem> | null>;

const zonesKey = (r: Region[]) => JSON.stringify(r);

/** Toute la capture du jeu, quand la fenêtre de fin de combat n'est pas cadrée. */
const WHOLE_CAPTURE: Region = { x: 0, y: 0, w: 1, h: 1 };

export class FarmTracker extends ObsCaptureLoop {
  private followers: ChatFollower[] = [];
  private zones = '';
  private lines = 0;
  private seenAt = 0;
  private gainAt = 0;
  private fights: CombatFollower<FarmItem> | null = null;
  private combatZone = '';
  private combatAt = 0;
  private combat = '';
  private readFight: CombatRead;
  /** Icônes des items suivis, par adresse : en cours de chargement (undefined), chargée, ou introuvable (null). */
  private icons = new Map<string, Img | null | undefined>();

  constructor(private deps: FarmDeps) {
    super(deps);
    this.readFight = deps.readCombat ?? combatReader();
  }

  protected settings() { return this.deps.getState(); }

  snapshot(): FarmSnapshot {
    return { ...this.loopSnapshot(), lines: this.lines, combatAt: this.combatAt, combat: this.combat, seenAt: this.seenAt, gainAt: this.gainAt };
  }

  /** Mode « nourri de l'extérieur » (boucle partagée, tests). */
  feed(imageData: string, engine: OcrEngine, now: number) { return this.handle(imageData, engine, now); }

  protected async handle(imageData: string, engine: OcrEngine, now: number) {
    const s = this.deps.getState();
    if (!s.autoCount || !s.items.length) return;
    if (s.regions.length) await this.readChat(imageData, engine, now, s);
    // fin de combat : la zone cadrée si elle existe, sinon toute la capture (la fenêtre y est retrouvée à sa couleur)
    await this.readCombat(imageData, engine, now, s.combat ?? WHOLE_CAPTURE);
  }

  private async readChat(imageData: string, engine: OcrEngine, now: number, s: FarmState) {
    // zones recadrées : on repart de zéro (le fil de lecture d'avant ne vaut plus)
    if (zonesKey(s.regions) !== this.zones) {
      this.zones = zonesKey(s.regions);
      this.followers = s.regions.map(() => new ChatFollower());
    }
    const zones = await (this.deps.read ?? readZones)(imageData, engine, s.regions);
    this.lines = zones.reduce((t, z) => t + z.length, 0);
    if (this.lines) this.seenAt = now;
    const gains: Gain<FarmItem>[] = [];
    zones.forEach((lines, i) => {
      const fresh = this.followers[i]?.push(lines);
      if (fresh?.size) gains.push(...gainsIn(lines, fresh, this.deps.getState().items));
    });
    if (gains.length && !this.disposed) {
      this.gainAt = now;
      this.deps.onGains(gains);
    }
  }

  /** Les icônes des items suivis, une fois toutes chargées (null tant qu'il en manque : pas de comparaison partielle). */
  private refs(items: FarmItem[]): IconRef<FarmItem>[] | null {
    let pending = false;
    const refs: IconRef<FarmItem>[] = [];
    for (const item of items) {
      if (!item.img) continue;
      if (!this.icons.has(item.img)) {
        this.icons.set(item.img, undefined);
        void (this.deps.loadIcon ?? loadIcon)(item.img).then((img) => this.icons.set(item.img, img), () => this.icons.set(item.img, null));
      }
      const icon = this.icons.get(item.img);
      if (icon === undefined) pending = true;
      else if (icon) refs.push({ item, icon });
    }
    return pending ? null : refs;
  }

  private async readCombat(imageData: string, engine: OcrEngine, now: number, region: Region) {
    const s = this.deps.getState();
    if (zonesKey([region]) !== this.combatZone || !this.fights) {
      this.combatZone = zonesKey([region]);
      this.fights = new CombatFollower<FarmItem>(s.lastFight);
    }
    const refs = this.refs(s.items);
    if (!refs) return;
    const reading = await this.readFight(imageData, engine, region, refs, this.deps.getChars?.() ?? []);
    if (reading) this.combatAt = now;
    const fight = this.fights.push(reading);
    if (!fight || this.disposed) return;
    const gains: Gain<FarmItem>[] = fight.loot.map((l) => ({ item: l.item, qty: l.qty, line: `Butin de ${l.row} : ${l.qty} × ${l.item.name}` }));
    this.combat = gains.length ? gains.map((g) => `${g.qty} × ${g.item.name}`).join(', ')
      : fight.picked.length ? 'aucun item suivi dans le butin' : 'aucune ligne de tes personnages chez les gagnants';
    if (!gains.length) return;
    this.gainAt = now;
    this.deps.onGains(gains, fight.key);
  }
}

/** La ligne « Suivi auto » du panneau. */
export function farmStatus(snap: FarmSnapshot, state: FarmState, now: number): { text: string; ok: boolean } {
  const ok = snap.connected && snap.ocrReady && !snap.error;
  if (!state.autoCount) return { text: 'Comptage auto : coupé (compteurs à la main).', ok: false };
  const problem = loopProblem(snap, state);
  if (problem) return { text: problem, ok };
  if (!state.regions.length && !state.combat) return { text: 'Suivi auto : connecté à OBS. Cadre la zone du chat (bouton ci-dessous).', ok: false };
  if (!state.items.length) return { text: 'Suivi auto : connecté à OBS. Ajoute au moins un item à suivre.', ok: false };
  const src = snap.source || pickSource(snap.sources, state.obsSource) || '…';
  const parts = [`Suivi auto : connecté à OBS · source « ${src} »`];
  if (state.regions.length) parts.push(snap.seenAt && now - snap.seenAt < 10_000 ? `chat lu : ${snap.lines} lignes` : 'pas de texte dans la zone (chat visible et bien cadré ?)');
  if (state.combat) {
    const shown = snap.combatAt && now - snap.combatAt < 10_000;
    parts.push(shown ? 'fin de combat lue' + (snap.combat ? ` : ${snap.combat}` : '') : 'fin de combat : en attente' + (snap.combat ? ` (dernier : ${snap.combat})` : ''));
  }
  return { text: parts.join(' · '), ok };
}
