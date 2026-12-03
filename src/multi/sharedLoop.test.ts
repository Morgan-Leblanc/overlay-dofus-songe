import { ObsClient } from '../overlay/obs';
import { createFakeSocket, FakeSocket, flush } from '../test/fakeObs';
import { pickMode, SEEN_MS, SharedLoop, type Reader } from './sharedLoop';

const OBS = { obsOn: true, obsPort: 4455, obsPass: 'secret', obsSource: '' };

describe('pickMode', () => {
  const now = 100_000;
  it('sans suivi actif : le compteur des Songes, comme avant', () => {
    expect(pickMode(now, 0, 0, false)).toBe('songes');
  });
  it('les Songes passent en premier si les deux sont lus', () => {
    expect(pickMode(now, now - 1000, now - 1000, true)).toBe('songes');
  });
  it('la forge lue (et pas les Songes) : la carte de forge', () => {
    expect(pickMode(now, now - SEEN_MS - 1, now - 1000, true)).toBe('forge');
  });
  it("ni l'un ni l'autre : les Songes, par défaut", () => {
    expect(pickMode(now, 0, now - SEEN_MS - 1, true)).toBe('songes');
    expect(pickMode(now, 0, 0, true)).toBe('songes');
  });
});

describe('SharedLoop.offer', () => {
  it("au chargement, un overlay sans mot de passe n'écrase pas celui de l'autre", () => {
    const l = new SharedLoop();
    expect(l.offer(OBS, true)).toBe(true);
    expect(l.offer({ ...OBS, obsPass: '' }, true)).toBe(false);
    expect(l.current()?.obsPass).toBe('secret');
  });
  it('ensuite, la dernière modification dans un panneau gagne', () => {
    const l = new SharedLoop();
    l.offer(OBS, true);
    expect(l.offer({ ...OBS, obsPass: 'nouveau' }, false)).toBe(true);
    expect(l.current()?.obsPass).toBe('nouveau');
    expect(l.offer({ ...OBS, obsPass: 'nouveau' }, false)).toBe(false);
  });
});

describe('SharedLoop', () => {
  function reader(fail = false): Reader & { feed: ReturnType<typeof vi.fn> } {
    let seen = 0;
    return {
      feed: vi.fn(async (_i: string, _e: unknown, now: number) => { if (fail) throw new Error('raté'); seen = now; }),
      snapshot: () => ({ seenAt: seen }),
    };
  }

  it('une seule capture par passage, lue par les deux suivis, même si l’un échoue', async () => {
    const l = new SharedLoop({
      createClient: (o) => new ObsClient({ ...o, createSocket: createFakeSocket }),
      loadOcr: async () => ({ recognize: async () => '' }),
      now: () => 42_000,
    });
    l.offer(OBS, true);
    const songes = reader(true), forge = reader();
    l.register('songes', songes);
    const off = l.register('forge', forge);
    await l.tick();
    const ws = FakeSocket.last!;
    ws.emit(0, {}); await flush();
    ws.emit(2, {});
    ws.reply({ inputs: [{ inputName: 'Dofus', inputKind: 'game_capture' }] });
    await flush();
    const before = ws.sent.length;
    const tick = l.tick();
    ws.reply({ imageData: 'data:image/jpg;base64,xx' });
    await tick;
    expect(ws.sent.length - before).toBe(1);
    expect(songes.feed).toHaveBeenCalledTimes(1);
    expect(forge.feed).toHaveBeenCalledTimes(1);
    expect(l.seenAt('forge')).toBe(42_000);
    expect(l.loopSnapshot().error).toBe('');
    off();
    expect(l.seenAt('forge')).toBe(0);
    l.dispose();
  });
});
