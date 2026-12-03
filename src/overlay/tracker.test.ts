import { AutoTracker, AWAY_MS, isAway, pickSource, statusText, type TrackerSnapshot } from './tracker';
import { ObsClient } from './obs';
import { DEFAULTS, type OverlayState } from './model';
import { createFakeSocket, FakeSocket, flush } from '../test/fakeObs';

const INPUTS = {
  inputs: [
    { inputName: 'Micro', inputKind: 'wasapi_input_capture' },
    { inputName: 'Navigateur', inputKind: 'browser_source' },
    { inputName: 'Cam', inputKind: 'dshow_input' },
    { inputName: 'Dofus', inputKind: 'game_capture' },
  ],
};

function setup(over: Partial<OverlayState> = {}, read = vi.fn(async () => 'Palier II Profondeur 5 Paradoxe 2')) {
  const state = { ...DEFAULTS, ...over };
  const onReading = vi.fn();
  let now = 100_000;
  const tracker = new AutoTracker({
    getState: () => state,
    onReading,
    createClient: (o) => new ObsClient({ ...o, createSocket: createFakeSocket }),
    loadOcr: async () => ({ recognize: async () => '' }),
    read,
    now: () => now,
  });
  return { tracker, onReading, read, state, later: (ms: number) => { now += ms; } };
}

/** Connexion + identification + liste des sources, comme le ferait OBS. */
async function connected(t: ReturnType<typeof setup>) {
  await t.tracker.tick();
  const ws = FakeSocket.last!;
  ws.emit(0, {});
  await flush();
  ws.emit(2, {});
  ws.reply(INPUTS);
  await flush();
  return ws;
}

describe('pickSource', () => {
  it('prend la source choisie si elle existe, sinon celle qui ressemble à Dofus', () => {
    expect(pickSource(['Écran', 'Dofus 3'], 'Écran')).toBe('Écran');
    expect(pickSource(['Écran', 'Dofus 3'], 'Disparue')).toBe('Dofus 3');
    expect(pickSource(['Écran', 'Capture jeu'], '')).toBe('Capture jeu');
    expect(pickSource(['Écran'], '')).toBe('Écran');
    expect(pickSource([], '')).toBe('');
  });
});

describe('isAway (option « Seulement en songe »)', () => {
  const on = { onlySongs: true }, T = 1_000_000;
  it('reste affiché tant que le bandeau a été lu récemment', () => {
    expect(isAway({ activeSince: T - 60_000, seenAt: T - AWAY_MS + 1 }, on, T)).toBe(false);
  });
  it('se cache quand le suivi lit les captures mais ne voit plus le bandeau', () => {
    expect(isAway({ activeSince: T - 60_000, seenAt: T - AWAY_MS - 1 }, on, T)).toBe(true);
    expect(isAway({ activeSince: T - AWAY_MS - 1, seenAt: 0 }, on, T)).toBe(true);
  });
  it('laisse le temps de lire le bandeau juste après la connexion', () => {
    expect(isAway({ activeSince: T - 5_000, seenAt: 0 }, on, T)).toBe(false);
    expect(isAway({ activeSince: T - 5_000, seenAt: T - 3_600_000 }, on, T)).toBe(false);
  });
  it('ne cache rien sans suivi actif, ni quand l\'option est décochée', () => {
    expect(isAway({ activeSince: 0, seenAt: 0 }, on, T)).toBe(false);
    expect(isAway({ activeSince: T - 60_000, seenAt: 0 }, { onlySongs: false }, T)).toBe(false);
  });
});

describe('AutoTracker', () => {
  it('ne garde que les captures vidéo dans la liste des sources', async () => {
    const t = setup();
    await connected(t);
    expect(t.tracker.snapshot().sources).toEqual(['Dofus']);
  });

  it('confirme une lecture après deux captures identiques', async () => {
    const t = setup();
    const ws = await connected(t);
    for (let i = 0; i < 2; i++) {
      const tick = t.tracker.tick();
      expect(ws.lastRequest()).toMatchObject({ requestType: 'GetSourceScreenshot', requestData: { sourceName: 'Dofus' } });
      ws.reply({ imageData: 'data:image/jpg;base64,xx' });
      await tick;
    }
    expect(t.onReading).toHaveBeenCalledTimes(1);
    expect(t.onReading).toHaveBeenCalledWith({ depth: 5, diff: 'Paradoxe', level: 2 });
    expect(t.tracker.snapshot()).toMatchObject({ connected: true, ocrReady: true, error: '', source: 'Dofus' });
  });

  it('note quand le bandeau a été vu et depuis quand les captures sont lues', async () => {
    let text = 'Palier II Profondeur 5 Paradoxe 2';
    const t = setup({}, vi.fn(async () => text));
    const ws = await connected(t);
    const shot = async () => { const tick = t.tracker.tick(); ws.reply({ imageData: 'data:image/jpg;base64,xx' }); await tick; };
    expect(t.tracker.snapshot()).toMatchObject({ seenAt: 0, activeSince: 0 });
    await shot();
    expect(t.tracker.snapshot()).toMatchObject({ seenAt: 100_000, activeSince: 100_000 });
    text = 'rien du tout'; t.later(30_000);
    await shot();
    expect(t.tracker.snapshot()).toMatchObject({ seenAt: 100_000, activeSince: 100_000 });      // hors songe : le bandeau n'est plus vu
    expect(isAway(t.tracker.snapshot(), { onlySongs: true }, 130_000)).toBe(true);
    text = 'Profondeur 6 Paradoxe 2';
    await shot();
    expect(isAway(t.tracker.snapshot(), { onlySongs: true }, 130_000)).toBe(false);
    ws.drop(1006);
    await t.tracker.tick();
    expect(t.tracker.snapshot().activeSince).toBe(0);                                           // plus de suivi : on ne cache rien
  });

  it('attend 5 s entre deux tentatives de connexion', async () => {
    const t = setup();
    await t.tracker.tick();
    const first = FakeSocket.last!;
    first.drop(1006);
    await t.tracker.tick();
    expect(FakeSocket.last).toBe(first);
    t.later(5001);
    await t.tracker.tick();
    expect(FakeSocket.last).not.toBe(first);
    expect(FakeSocket.last!.url).toBe('ws://127.0.0.1:4455');
  });

  it('reset() reconnecte tout de suite (nouveau port ou mot de passe)', async () => {
    const t = setup();
    await t.tracker.tick();
    const first = FakeSocket.last!;
    t.tracker.reset();
    expect(first.closed).toBe(true);
    await t.tracker.tick();
    expect(FakeSocket.last).not.toBe(first);
  });

  it("l'ancienne connexion fermée n'écrase pas l'état de la nouvelle", async () => {
    const t = setup();
    await t.tracker.tick();
    const old = FakeSocket.last!;
    t.tracker.reset();
    await t.tracker.tick();
    old.onclose?.({ code: 1006 });
    expect(t.tracker.snapshot().error).toBe('');
  });

  it('coupe la connexion quand le suivi est désactivé, et ne se reconnecte pas', async () => {
    const t = setup();
    const ws = await connected(t);
    t.state.obsOn = false;
    FakeSocket.last = null;
    await t.tracker.tick();
    await t.tracker.tick();
    expect(ws.closed).toBe(true);
    expect(FakeSocket.last).toBeNull();
    expect(t.tracker.snapshot().connected).toBe(false);
  });

  it("signale l'absence de source de jeu", async () => {
    const t = setup();
    await t.tracker.tick();
    const ws = FakeSocket.last!;
    ws.emit(2, {});
    ws.reply({ inputs: [] });
    await flush();
    await t.tracker.tick();
    expect(t.tracker.snapshot().error).toBe('aucune source de jeu trouvée dans OBS');
  });

  it("signale un module de lecture qui ne se charge pas", async () => {
    const state = { ...DEFAULTS };
    const tracker = new AutoTracker({
      getState: () => state, onReading: vi.fn(),
      createClient: (o) => new ObsClient({ ...o, createSocket: createFakeSocket }),
      loadOcr: async () => { throw new Error('cdn'); },
    });
    await tracker.tick();
    FakeSocket.last!.emit(2, {});
    FakeSocket.last!.reply(INPUTS);
    await flush();
    expect(tracker.snapshot()).toMatchObject({ connected: true, ocrReady: false, error: 'lecture de texte indisponible' });
  });
});

describe('statusText', () => {
  const snap = (s: Partial<TrackerSnapshot>): TrackerSnapshot => ({ connected: false, ocrReady: false, error: '', sources: [], source: '', last: null, seenAt: 0, activeSince: 0, ...s });

  it('suivi désactivé', () => {
    expect(statusText(snap({}), { ...DEFAULTS, obsOn: false }).text).toBe('Suivi auto : désactivé.');
  });

  it('connecté, avec la dernière lecture', () => {
    const r = statusText(snap({ connected: true, ocrReady: true, source: 'Dofus', last: { depth: 7, diff: 'Rêve', level: 2 } }), DEFAULTS);
    expect(r).toEqual({ ok: true, text: 'Suivi auto : connecté à OBS · source « Dofus » · lu : salle 7, Rêve 2' });
  });

  it('connecté, bandeau pas encore vu', () => {
    expect(statusText(snap({ connected: true, ocrReady: true, sources: ['Dofus'] }), DEFAULTS).text)
      .toBe('Suivi auto : connecté à OBS · source « Dofus » · bandeau des Songes pas encore vu');
  });

  it('lecture en préparation', () => {
    expect(statusText(snap({ connected: true }), DEFAULTS).text).toBe('Suivi auto : connecté à OBS, préparation de la lecture…');
  });

  it('donne une consigne précise, avec le port', () => {
    const r = statusText(snap({ error: 'OBS ne répond pas' }), { ...DEFAULTS, obsPort: 4460 });
    expect(r.ok).toBe(false);
    expect(r.text).toContain('ne répond pas sur le port 4460');
  });

  it('affiche une erreur inconnue telle quelle', () => {
    expect(statusText(snap({ error: 'boum' }), DEFAULTS).text).toBe('Suivi auto : pas connecté à OBS (boum).');
    expect(statusText(snap({}), DEFAULTS).text).toBe('Suivi auto : pas connecté à OBS.');
  });
});
