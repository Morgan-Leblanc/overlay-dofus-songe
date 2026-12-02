// Client minimal du serveur WebSocket intégré à OBS (protocole v5) : identification, puis requêtes/réponses.

export type ObsError =
  | 'OBS ne répond pas'
  | 'mot de passe demandé par OBS'
  | 'mot de passe refusé'
  | 'connexion refusée par le navigateur';

const REQUEST_TIMEOUT = 8000;

const b64 = (buf: ArrayBuffer) => btoa(String.fromCharCode(...new Uint8Array(buf)));
const sha256 = async (t: string) => b64(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(t)));

/** Réponse au défi d'OBS : base64(sha256(base64(sha256(mot de passe + sel)) + défi)). */
export async function obsAuth(password: string, salt: string, challenge: string) {
  return sha256((await sha256(password + salt)) + challenge);
}

interface Pending { ok: (d: Record<string, unknown>) => void; ko: (e: Error) => void; timer: ReturnType<typeof setTimeout> }

export interface ObsClientOptions {
  port: number;
  password: string;
  onReady: () => void;
  /** Appelé une fois, quand la connexion se ferme ou échoue. */
  onClose: (error: ObsError | '') => void;
  createSocket?: (url: string) => WebSocket;
}

export class ObsClient {
  ready = false;
  private ws: WebSocket | null = null;
  private seq = 0;
  private pending = new Map<string, Pending>();
  private error: ObsError | '' = '';
  private closed = false;

  constructor(private opts: ObsClientOptions) {
    const create = opts.createSocket ?? ((url) => new WebSocket(url));
    try {
      this.ws = create('ws://127.0.0.1:' + (opts.port || 4455));
    } catch {
      // signalé après le constructeur, comme une fermeture normale
      queueMicrotask(() => this.finish('connexion refusée par le navigateur'));
      return;
    }
    this.ws.onmessage = (ev) => { void this.receive(ev.data); };
    this.ws.onclose = (ev) => {
      if (ev.code === 4009) this.error = 'mot de passe refusé';
      else if (!this.ready && !this.error) this.error = 'OBS ne répond pas';
      this.finish(this.error);
    };
    this.ws.onerror = () => {};
  }

  request(type: string, data: Record<string, unknown> = {}): Promise<Record<string, unknown>> {
    return new Promise((ok, ko) => {
      if (!this.ready || !this.ws) return ko(new Error('non connecté'));
      const id = 'r' + ++this.seq;
      const timer = setTimeout(() => { if (this.pending.delete(id)) ko(new Error('pas de réponse')); }, REQUEST_TIMEOUT);
      this.pending.set(id, { ok, ko, timer });
      this.ws.send(JSON.stringify({ op: 6, d: { requestType: type, requestId: id, requestData: data } }));
    });
  }

  close() {
    if (this.closed) return;
    const ws = this.ws;
    this.finish('');   // détache d'abord les écouteurs : une fermeture voulue n'est pas une erreur
    try { ws?.close(); } catch { /* déjà fermée */ }
  }

  private async receive(raw: unknown) {
    let m: { op: number; d: any };
    try { m = JSON.parse(String(raw)); } catch { return; }
    if (m.op === 0) {
      // Hello : on s'identifie, avec le mot de passe si OBS en demande un
      const d: Record<string, unknown> = { rpcVersion: 1, eventSubscriptions: 0 };
      const auth = m.d?.authentication;
      if (auth) {
        if (!this.opts.password) { this.error = 'mot de passe demandé par OBS'; this.ws?.close(); return; }
        d.authentication = await obsAuth(this.opts.password, auth.salt, auth.challenge);
      }
      this.ws?.send(JSON.stringify({ op: 1, d }));
    } else if (m.op === 2) {
      // Identified
      this.ready = true;
      this.opts.onReady();
    } else if (m.op === 7) {
      const p = this.pending.get(m.d.requestId);
      if (!p) return;
      this.pending.delete(m.d.requestId);
      clearTimeout(p.timer);
      if (m.d.requestStatus?.result) p.ok(m.d.responseData || {});
      else p.ko(new Error(m.d.requestStatus?.comment || 'refusé'));
    }
  }

  private finish(error: ObsError | '') {
    if (this.closed) return;
    this.closed = true;
    this.ready = false;
    for (const p of this.pending.values()) { clearTimeout(p.timer); p.ko(new Error('connexion fermée')); }
    this.pending.clear();
    if (this.ws) { this.ws.onmessage = this.ws.onclose = null; }
    this.opts.onClose(error);
  }
}
