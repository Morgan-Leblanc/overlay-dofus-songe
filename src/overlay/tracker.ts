// Suivi automatique : OBS prête ses yeux. Toutes les 1,5 s, on demande une capture de la source du jeu
// et on y lit le bandeau des Songes. Rien à installer : il suffit d'activer le serveur WebSocket d'OBS.
import { ObsClient, type ObsError } from './obs';
import { loadTesseract, readBanner, type OcrEngine } from './ocr';
import { parseBanner, ReadingFilter, type Reading } from './banner';
import type { OverlayState } from './model';

export const TICK_MS = 1500;
const RETRY_MS = 5000;
/** Sans bandeau des Songes lu pendant ce délai, on considère que le joueur n'est plus en songe. */
export const AWAY_MS = 20000;

export type TrackerError = ObsError | 'aucune source de jeu trouvée dans OBS' | 'lecture de texte indisponible' | string;

export interface TrackerSnapshot {
  connected: boolean;
  ocrReady: boolean;
  error: TrackerError;
  sources: string[];
  source: string;
  last: Reading | null;
  /** Moment de la dernière lecture du bandeau des Songes (0 : jamais). */
  seenAt: number;
  /** Depuis quand les captures sont lues sans erreur (0 : le suivi ne lit rien en ce moment). */
  activeSince: number;
}

export interface TrackerDeps {
  getState: () => OverlayState;
  /** Une lecture confirmée (deux fois la même de suite). */
  onReading: (r: Reading) => void;
  createClient?: (opts: ConstructorParameters<typeof ObsClient>[0]) => ObsClient;
  loadOcr?: () => Promise<OcrEngine>;
  read?: (imageData: string, engine: OcrEngine) => Promise<string>;
  now?: () => number;
}

const CAPTURE_KINDS = /capture|window|game|monitor|display|screen/i;
const NOT_VIDEO = /audio|wasapi|pulse|alsa|browser/i;

/** La source choisie dans le panneau, sinon celle qui ressemble le plus au jeu. */
export function pickSource(sources: string[], chosen: string) {
  if (chosen && sources.includes(chosen)) return chosen;
  return sources.find((n) => /dofus/i.test(n)) || sources.find((n) => /jeu|game/i.test(n)) || sources[0] || '';
}

export class AutoTracker {
  private client: ObsClient | null = null;
  private engine: OcrEngine | null = null;
  private ocrLoading = false;
  private retryAt = 0;
  private busy = false;
  private filter = new ReadingFilter();
  private error: TrackerError = '';
  private sources: string[] = [];
  private source = '';
  private last: Reading | null = null;
  private seenAt = 0;
  private activeSince = 0;
  private disposed = false;

  constructor(private deps: TrackerDeps) {}

  snapshot(): TrackerSnapshot {
    return {
      connected: !!this.client?.ready, ocrReady: !!this.engine, error: this.error,
      sources: this.sources, source: this.source, last: this.last, seenAt: this.seenAt, activeSince: this.activeSince,
    };
  }

  /** Coupe la connexion ; la suivante est tentée dès le prochain passage (port ou mot de passe changé). */
  reset() {
    const c = this.client;
    this.client = null;
    c?.close();
    this.error = '';
    this.retryAt = 0;
    this.activeSince = 0;
  }

  dispose() {
    this.disposed = true;
    this.reset();
  }

  async tick() {
    const state = this.deps.getState();
    if (!state.obsOn) { this.reset(); return; }
    const now = (this.deps.now ?? Date.now)();
    if (!this.client?.ready) {
      this.activeSince = 0;
      if (!this.client && now > this.retryAt) { this.retryAt = now + RETRY_MS; this.connect(state); }
      return;
    }
    if (this.busy || !this.engine) return;
    const source = pickSource(this.sources, state.obsSource);
    if (!source) { this.error = 'aucune source de jeu trouvée dans OBS'; this.activeSince = 0; return; }
    this.busy = true;
    try {
      const shot = await this.client.request('GetSourceScreenshot', { sourceName: source, imageFormat: 'jpg', imageCompressionQuality: 90 });
      const text = await (this.deps.read ?? readBanner)(String(shot.imageData), this.engine);
      this.source = source;
      this.error = '';
      if (!this.activeSince) this.activeSince = now;
      const r = parseBanner(text);
      if (r.depth) {
        this.last = r;
        this.seenAt = now;
        const confirmed = this.filter.push(r);
        if (confirmed && !this.disposed) this.deps.onReading(confirmed);
      }
    } catch (e) {
      this.error = String((e as Error)?.message || e);
      this.activeSince = 0;
    }
    this.busy = false;
  }

  private connect(state: OverlayState) {
    const create = this.deps.createClient ?? ((o) => new ObsClient(o));
    const client: ObsClient = create({
      port: Number(state.obsPort) || 4455,
      password: state.obsPass,
      onReady: () => {
        if (this.client !== client) return;
        this.error = '';
        void this.loadSources();
        void this.loadOcr();
      },
      onClose: (err: ObsError | '') => {
        // une connexion remplacée entre-temps ne doit pas écraser l'état de la nouvelle
        if (this.client !== client) return;
        this.client = null;
        if (err) this.error = err;
      },
    });
    this.client = client;
  }

  private async loadSources() {
    try {
      const d = await this.client!.request('GetInputList');
      const inputs = (d.inputs as { inputName: string; inputKind?: string }[]) || [];
      this.sources = inputs
        .filter((i) => CAPTURE_KINDS.test(i.inputKind || '') && !NOT_VIDEO.test(i.inputKind || ''))
        .map((i) => i.inputName);
    } catch { /* la liste reste vide : « aucune source » s'affichera */ }
  }

  private async loadOcr() {
    if (this.engine || this.ocrLoading) return;
    this.ocrLoading = true;
    try {
      this.engine = await (this.deps.loadOcr ?? loadTesseract)();
    } catch {
      this.error = 'lecture de texte indisponible';
    }
    this.ocrLoading = false;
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
export function statusText(snap: TrackerSnapshot, state: Pick<OverlayState, 'obsOn' | 'obsPort' | 'obsSource'>): { text: string; ok: boolean } {
  const ok = snap.connected && snap.ocrReady && !snap.error;
  if (!state.obsOn) return { text: 'Suivi auto : désactivé.', ok };
  if (ok) {
    const src = snap.source || pickSource(snap.sources, state.obsSource) || '…';
    const read = snap.last ? `lu : salle ${snap.last.depth}, ${snap.last.diff || '?'} ${snap.last.level || ''}` : 'bandeau des Songes pas encore vu';
    return { text: `Suivi auto : connecté à OBS · source « ${src} » · ` + read, ok };
  }
  if (snap.connected && !snap.ocrReady) return { text: 'Suivi auto : connecté à OBS, préparation de la lecture…', ok };
  const port = Number(state.obsPort) || 4455;
  const how: Record<string, string> = {
    'OBS ne répond pas': `le serveur WebSocket d'OBS ne répond pas sur le port ${port}. Dans OBS : Outils > Paramètres du serveur WebSocket, coche « Activer le serveur WebSocket », vérifie le port, clique Appliquer.`,
    'mot de passe demandé par OBS': 'OBS demande un mot de passe. Dans OBS : Outils > Paramètres du serveur WebSocket > Afficher les informations de connexion, copie le mot de passe et colle-le ci-dessous, ligne « WebSocket OBS ».',
    'mot de passe refusé': 'mot de passe refusé par OBS. Recopie-le depuis Outils > Paramètres du serveur WebSocket > Afficher les informations de connexion.',
    'aucune source de jeu trouvée dans OBS': 'connecté à OBS, mais aucune capture de jeu trouvée. Choisis ta source Dofus dans la liste ci-dessous.',
    'lecture de texte indisponible': 'connecté à OBS, mais le module de lecture de texte ne se charge pas. Vérifie ta connexion Internet puis actualise la source.',
  };
  return { text: 'Suivi auto : ' + (how[snap.error] || `pas connecté à OBS${snap.error ? ' (' + snap.error + ')' : ''}.`), ok };
}
