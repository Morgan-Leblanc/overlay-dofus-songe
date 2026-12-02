import { ObsClient, obsAuth } from './obs';
import { createFakeSocket, FakeSocket, flush } from '../test/fakeObs';

// base64(sha256(base64(sha256('mdp' + 'sel')) + 'defi')), calculé à part avec le module crypto de Node
const EXPECTED = 'zD0Yn8FtOsG/vSu7CeqeedUVyjLiDcgLoTVAH+/L5cs=';

function connect(password = '') {
  const onReady = vi.fn(), onClose = vi.fn();
  const client = new ObsClient({ port: 4455, password, onReady, onClose, createSocket: createFakeSocket });
  return { client, onReady, onClose, ws: FakeSocket.last! };
}

describe('obsAuth', () => {
  it('suit la formule du protocole OBS v5', async () => {
    expect(await obsAuth('mdp', 'sel', 'defi')).toBe(EXPECTED);
  });
});

describe('ObsClient', () => {
  it('se connecte en local sur le port choisi', () => {
    const { ws } = connect();
    expect(ws.url).toBe('ws://127.0.0.1:4455');
  });

  it("s'identifie sans mot de passe quand OBS n'en demande pas", async () => {
    const { ws, onReady, client } = connect();
    ws.emit(0, {});
    await flush();
    expect(ws.sent[0]).toEqual({ op: 1, d: { rpcVersion: 1, eventSubscriptions: 0 } });
    ws.emit(2, {});
    expect(onReady).toHaveBeenCalled();
    expect(client.ready).toBe(true);
  });

  it('répond au défi avec le mot de passe', async () => {
    const { ws } = connect('mdp');
    ws.emit(0, { authentication: { salt: 'sel', challenge: 'defi' } });
    await vi.waitFor(() => expect(ws.sent).toHaveLength(1));   // le hachage est asynchrone
    expect(ws.sent[0].d.authentication).toBe(EXPECTED);
  });

  it("signale le mot de passe manquant quand OBS en demande un", async () => {
    const { ws, onClose } = connect('');
    ws.emit(0, { authentication: { salt: 's', challenge: 'c' } });
    await flush();
    expect(onClose).toHaveBeenCalledWith('mot de passe demandé par OBS');
  });

  it('signale le mot de passe refusé (code 4009)', () => {
    const { ws, onClose } = connect('faux');
    ws.drop(4009);
    expect(onClose).toHaveBeenCalledWith('mot de passe refusé');
  });

  it("signale qu'OBS ne répond pas si la connexion tombe avant l'identification", () => {
    const { ws, onClose } = connect();
    ws.drop(1006);
    expect(onClose).toHaveBeenCalledWith('OBS ne répond pas');
  });

  it('associe chaque réponse à sa requête', async () => {
    const { ws, client } = connect();
    ws.emit(2, {});
    const p = client.request('GetInputList');
    expect(ws.lastRequest()).toMatchObject({ requestType: 'GetInputList', requestData: {} });
    ws.reply({ inputs: [] });
    await expect(p).resolves.toEqual({ inputs: [] });
  });

  it('rejette une requête refusée par OBS', async () => {
    const { ws, client } = connect();
    ws.emit(2, {});
    const p = client.request('GetSourceScreenshot');
    ws.reply(null, false, 'source introuvable');
    await expect(p).rejects.toThrow('source introuvable');
  });

  it('abandonne une requête sans réponse après 8 s', async () => {
    vi.useFakeTimers();
    const { ws, client } = connect();
    ws.emit(2, {});
    const p = client.request('GetInputList');
    vi.advanceTimersByTime(8000);
    await expect(p).rejects.toThrow('pas de réponse');
  });

  it('refuse les requêtes avant la connexion', async () => {
    const { client } = connect();
    await expect(client.request('GetInputList')).rejects.toThrow('non connecté');
  });

  it('close() ne déclenche pas de message d’erreur', () => {
    const { client, onClose } = connect();
    client.close();
    expect(onClose).toHaveBeenCalledTimes(1);
    expect(onClose).toHaveBeenCalledWith('');
  });

  it('signale un navigateur qui refuse la connexion', async () => {
    const onClose = vi.fn();
    new ObsClient({ port: 1, password: '', onReady: vi.fn(), onClose, createSocket: () => { throw new Error('bloqué'); } });
    expect(onClose).not.toHaveBeenCalled();   // jamais pendant le constructeur
    await flush();
    expect(onClose).toHaveBeenCalledWith('connexion refusée par le navigateur');
  });
});
