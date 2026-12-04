import { ObsClient } from '../overlay/obs';
import { createFakeSocket, FakeSocket, flush } from '../test/fakeObs';
import { pickMode, SharedLoop, type Reader, type SwitchRules } from './sharedLoop';

const OBS = { obsOn: true, obsPort: 4455, obsPass: 'secret', obsSource: '' };

describe('pickMode', () => {
  const now = 100_000;
  const R: SwitchRules = { defaultMode: 'songes', priority: 'songes', holdMs: 6000 };
  it('sans suivi actif : l’overlay par défaut (les Songes si le défaut est « rien »)', () => {
    expect(pickMode(now, 0, 0, false, R)).toBe('songes');
    expect(pickMode(now, 0, 0, false, { ...R, defaultMode: 'forge' })).toBe('forge');
    expect(pickMode(now, 0, 0, false, { ...R, defaultMode: 'rien' })).toBe('songes');
  });
  it('les deux lus : la priorité choisit', () => {
    expect(pickMode(now, now - 1000, now - 1000, true, R)).toBe('songes');
    expect(pickMode(now, now - 1000, now - 1000, true, { ...R, priority: 'forge' })).toBe('forge');
  });
  it('un seul lu : celui-là, même sans priorité', () => {
    expect(pickMode(now, 0, now - 1000, true, R)).toBe('forge');
  });
  it('plus rien de lu après le délai : retour au défaut', () => {
    expect(pickMode(now, 0, now - 6001, true, R)).toBe('songes');
    expect(pickMode(now, 0, now - 5000, true, R)).toBe('forge');
    expect(pickMode(now, 0, 0, true, { ...R, defaultMode: 'rien' })).toBeNull();
    expect(pickMode(now, 0, now - 9000, true, { ...R, holdMs: 10_000 })).toBe('forge');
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
