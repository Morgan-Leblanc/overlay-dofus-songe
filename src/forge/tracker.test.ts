import { ForgeTracker, forgeStatus } from './tracker';
import { ObsClient } from '../overlay/obs';
import { DEFAULTS, type ForgeState } from './model';
import type { ForgeReading } from './parse';
import { createFakeSocket, FakeSocket, flush } from '../test/fakeObs';

const REGION = { x: 0.1, y: 0.1, w: 0.5, h: 0.8 };
const R1: ForgeReading = { item: 'Amulette', reliquat: 1, lines: [{ stat: 'Force', value: 55, pct: false, min: 41, max: 60, exo: false }] };

function setup(over: Partial<ForgeState> = {}, result: ForgeReading = R1) {
  const state = { ...DEFAULTS, region: REGION, ...over };
  const onReading = vi.fn();
  const read = vi.fn(async () => result);
  const tracker = new ForgeTracker({
    getState: () => state,
    onReading,
    createClient: (o) => new ObsClient({ ...o, createSocket: createFakeSocket }),
    loadOcr: async () => ({ recognize: async () => '' }),
    read,
    now: () => 50_000,
  });
  return { tracker, onReading, read, state };
}

async function connected(t: ReturnType<typeof setup>) {
  await t.tracker.tick();
  const ws = FakeSocket.last!;
  ws.emit(0, {});
  await flush();
  ws.emit(2, {});
  ws.reply({ inputs: [{ inputName: 'Dofus', inputKind: 'game_capture' }] });
  await flush();
  return ws;
}
const shot = async (t: ReturnType<typeof setup>, ws: FakeSocket) => {
  const tick = t.tracker.tick();
  ws.reply({ imageData: 'data:image/jpg;base64,xx' });
  await tick;
};

describe('ForgeTracker', () => {
  it('lit la zone cadrée et confirme après deux captures identiques, avec la lecture précédente', async () => {
    const t = setup();
    const ws = await connected(t);
    await shot(t, ws);
    expect(t.read).toHaveBeenCalledWith('data:image/jpg;base64,xx', expect.anything(), REGION);
    expect(t.onReading).not.toHaveBeenCalled();
    await shot(t, ws);
    expect(t.onReading).toHaveBeenCalledWith(R1, null);
    expect(t.tracker.snapshot()).toMatchObject({ seenAt: 50_000, last: R1, source: 'Dofus' });
  });

  it('sans cadre, rien n’est lu et la consigne le dit', async () => {
    const t = setup({ region: null });
    const ws = await connected(t);
    await shot(t, ws);
    expect(t.read).not.toHaveBeenCalled();
    expect(forgeStatus(t.tracker.snapshot(), t.state, 50_000).text).toMatch(/Cadre la fenêtre de forgemagie/);
  });

  it('capture en pleine taille pour le cadrage', async () => {
    const t = setup();
    const ws = await connected(t);
    const p = t.tracker.capture();
    expect(ws.lastRequest()).toMatchObject({ requestType: 'GetSourceScreenshot', requestData: { sourceName: 'Dofus', imageFormat: 'png' } });
    ws.reply({ imageData: 'data:image/png;base64,yy' });
    expect(await p).toBe('data:image/png;base64,yy');
  });

  it('capture impossible sans OBS', async () => {
    expect(await setup().tracker.capture()).toBeNull();
  });
});

describe('forgeStatus', () => {
  const snap = { connected: true, ocrReady: true, error: '', sources: ['Dofus'], source: 'Dofus', activeSince: 1, last: R1, seenAt: 0 };
  it('dit si la fenêtre est lue en ce moment', () => {
    expect(forgeStatus({ ...snap, seenAt: 95_000 }, { ...DEFAULTS, region: REGION }, 100_000)).toEqual({ ok: true, text: expect.stringMatching(/forgemagie lue : 1 lignes/) });
    expect(forgeStatus({ ...snap, seenAt: 10_000 }, { ...DEFAULTS, region: REGION }, 100_000).text).toMatch(/pas vue/);
  });
  it('reprend les consignes communes de connexion', () => {
    expect(forgeStatus({ ...snap, connected: false, error: 'OBS ne répond pas' }, DEFAULTS, 0).text).toMatch(/ne répond pas sur le port 4455/);
  });
});
