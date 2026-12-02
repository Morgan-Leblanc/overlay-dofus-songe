// Faux serveur WebSocket d'OBS pour les tests : on pilote à la main ce qu'il répond.

export class FakeSocket {
  static last: FakeSocket | null = null;
  sent: { op: number; d: any }[] = [];
  onmessage: ((ev: { data: string }) => void) | null = null;
  onclose: ((ev: { code: number }) => void) | null = null;
  onerror: (() => void) | null = null;
  closed = false;

  constructor(public url: string) { FakeSocket.last = this; }

  send(raw: string) { this.sent.push(JSON.parse(raw)); }
  close() { if (!this.closed) { this.closed = true; this.onclose?.({ code: 1000 }); } }

  /** OBS envoie un message. */
  emit(op: number, d: unknown) { this.onmessage?.({ data: JSON.stringify({ op, d }) }); }
  /** OBS ferme la connexion avec ce code. */
  drop(code: number) { this.closed = true; this.onclose?.({ code }); }
  /** OBS répond à la dernière requête envoyée. */
  reply(responseData: unknown, ok = true, comment = '') {
    const req = [...this.sent].reverse().find((m) => m.op === 6)!;
    this.emit(7, { requestId: req.d.requestId, requestStatus: { result: ok, comment }, responseData });
  }
  lastRequest() { return [...this.sent].reverse().find((m) => m.op === 6)?.d; }
}

export const createFakeSocket = (url: string) => new FakeSocket(url) as unknown as WebSocket;

/** Laisse passer les promesses en attente (réponses asynchrones). */
export const flush = () => new Promise((r) => setTimeout(r, 0));
