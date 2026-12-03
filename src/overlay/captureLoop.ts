// Boucle de capture commune aux overlays : OBS prête ses yeux. À chaque passage, on demande une capture de la
// source du jeu et on la confie à l'overlay (bandeau des Songes, fenêtre de forgemagie…).
// Rien à installer : il suffit d'activer le serveur WebSocket d'OBS.
import { ObsClient, type ObsError } from './obs';
import { loadTesseract, type OcrEngine } from './ocr';

const RETRY_MS = 5000;

export type TrackerError = ObsError | 'aucune source de jeu trouvée dans OBS' | 'lecture de texte indisponible' | string;

/** Les réglages OBS dont la boucle a besoin (chaque overlay les garde dans son propre état). */
export interface ObsSettings {
  obsOn: boolean;
  obsPort: number;
  obsPass: string;
  obsSource: string;
}

export interface LoopSnapshot {
  connected: boolean;
  ocrReady: boolean;
  error: TrackerError;
  sources: string[];
  source: string;
  /** Depuis quand les captures sont lues sans erreur (0 : le suivi ne lit rien en ce moment). */
  activeSince: number;
}

export interface LoopDeps {
  createClient?: (opts: ConstructorParameters<typeof ObsClient>[0]) => ObsClient;
  loadOcr?: () => Promise<OcrEngine>;
  now?: () => number;
}

const CAPTURE_KINDS = /capture|window|game|monitor|display|screen/i;
const NOT_VIDEO = /audio|wasapi|pulse|alsa|browser/i;

/** La source choisie dans le panneau, sinon celle qui ressemble le plus au jeu. */
export function pickSource(sources: string[], chosen: string) {
  if (chosen && sources.includes(chosen)) return chosen;
  return sources.find((n) => /dofus/i.test(n)) || sources.find((n) => /jeu|game/i.test(n)) || sources[0] || '';
}

export abstract class ObsCaptureLoop {
  private client: ObsClient | null = null;
  private engine: OcrEngine | null = null;
  private ocrLoading = false;
  private retryAt = 0;
  private busy = false;
  protected error: TrackerError = '';
  private sources: string[] = [];
  private source = '';
  private activeSince = 0;
  protected disposed = false;

  constructor(private loopDeps: LoopDeps) {}

  /** Réglages OBS actuels. */
  protected abstract settings(): ObsSettings;
  /** Traite une capture (image en data URL). Une exception devient l'erreur affichée. */
  protected abstract handle(imageData: string, engine: OcrEngine, now: number): Promise<void>;

  protected now() { return (this.loopDeps.now ?? Date.now)(); }

  loopSnapshot(): LoopSnapshot {
    return {
      connected: !!this.client?.ready, ocrReady: !!this.engine, error: this.error,
      sources: this.sources, source: this.source, activeSince: this.activeSince,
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

  /** Capture de la source du jeu, en pleine taille, hors de la boucle (cadrage d'une zone, par exemple). */
  async capture(): Promise<string | null> {
    if (!this.client?.ready) return null;
    const source = pickSource(this.sources, this.settings().obsSource);
    if (!source) return null;
    const shot = await this.client.request('GetSourceScreenshot', { sourceName: source, imageFormat: 'png' });
    return String(shot.imageData);
  }

  async tick() {
    const state = this.settings();
    if (!state.obsOn) { this.reset(); return; }
    const now = this.now();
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
      this.source = source;
      this.error = '';
      await this.handle(String(shot.imageData), this.engine, now);
      if (!this.activeSince && !this.error) this.activeSince = now;
    } catch (e) {
      this.error = String((e as Error)?.message || e);
      this.activeSince = 0;
    }
    this.busy = false;
  }

  private connect(state: ObsSettings) {
    const create = this.loopDeps.createClient ?? ((o) => new ObsClient(o));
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
      this.engine = await (this.loopDeps.loadOcr ?? loadTesseract)();
    } catch {
      this.error = 'lecture de texte indisponible';
    }
    this.ocrLoading = false;
  }
}

/** Messages communs de la ligne « Suivi auto » quand la boucle n'est pas prête ; null si tout va bien. */
export function loopProblem(snap: LoopSnapshot, state: Pick<ObsSettings, 'obsOn' | 'obsPort'>): string | null {
  if (!state.obsOn) return 'Suivi auto : désactivé.';
  if (snap.connected && snap.ocrReady && !snap.error) return null;
  if (snap.connected && !snap.ocrReady && !snap.error) return 'Suivi auto : connecté à OBS, préparation de la lecture…';
  const port = Number(state.obsPort) || 4455;
  const how: Record<string, string> = {
    'OBS ne répond pas': `le serveur WebSocket d'OBS ne répond pas sur le port ${port}. Dans OBS : Outils > Paramètres du serveur WebSocket, coche « Activer le serveur WebSocket », vérifie le port, clique Appliquer.`,
    'mot de passe demandé par OBS': 'OBS demande un mot de passe. Dans OBS : Outils > Paramètres du serveur WebSocket > Afficher les informations de connexion, copie le mot de passe et colle-le ci-dessous, ligne « WebSocket OBS ».',
    'mot de passe refusé': 'mot de passe refusé par OBS. Recopie-le depuis Outils > Paramètres du serveur WebSocket > Afficher les informations de connexion.',
    'aucune source de jeu trouvée dans OBS': 'connecté à OBS, mais aucune capture de jeu trouvée. Choisis ta source Dofus dans la liste ci-dessous.',
    'lecture de texte indisponible': 'connecté à OBS, mais le module de lecture de texte ne se charge pas. Vérifie ta connexion Internet puis actualise la source.',
  };
  return 'Suivi auto : ' + (how[snap.error] || `pas connecté à OBS${snap.error ? ' (' + snap.error + ')' : ''}.`);
}
