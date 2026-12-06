import { ObsClient } from '../overlay/obs';
import { createFakeSocket, FakeSocket, flush } from '../test/fakeObs';
import { pickMode, SharedLoop, type Reader, type SwitchRules } from './sharedLoop';
import { MULTI_STYLE, multiStyle, parseOrder } from '../lib/style';

const OBS = { obsOn: true, obsPort: 4455, obsPass: 'secret', obsSource: '' };

describe('pickMode', () => {
  const now = 100_000;
  const R: SwitchRules = { defaultMode: 'songes', order: ['songes', 'forge', 'farm'], holdMs: 6000 };
  it('sans suivi actif : l’overlay par défaut (les Songes si le défaut est « rien »)', () => {
    expect(pickMode(now, {}, false, R)).toBe('songes');
    expect(pickMode(now, {}, false, { ...R, defaultMode: 'forge' })).toBe('forge');
    expect(pickMode(now, {}, false, { ...R, defaultMode: 'farm' })).toBe('farm');
    expect(pickMode(now, { forge: now }, false, { ...R, defaultMode: 'rien' })).toBe('songes');
  });
  it('plusieurs lus : l’ordre de priorité choisit', () => {
    const all = { songes: now - 1000, forge: now - 1000, farm: now - 1000 };
    expect(pickMode(now, all, true, R)).toBe('songes');
    expect(pickMode(now, { forge: now - 1000, farm: now - 500 }, true, R)).toBe('forge');
    expect(pickMode(now, all, true, { ...R, order: ['farm', 'forge', 'songes'] })).toBe('farm');
    expect(pickMode(now, { songes: now - 1000, forge: now - 1000 }, true, { ...R, order: ['farm', 'forge', 'songes'] })).toBe('forge');
  });
  it('un seul lu : celui-là, même en dernier dans l’ordre', () => {
    expect(pickMode(now, { forge: now - 1000 }, true, R)).toBe('forge');
    expect(pickMode(now, { farm: now - 1000 }, true, R)).toBe('farm');
  });
  it('plus rien de lu après le délai : retour au défaut', () => {
    expect(pickMode(now, { forge: now - 6001 }, true, R)).toBe('songes');
    expect(pickMode(now, { forge: now - 5000 }, true, R)).toBe('forge');
    expect(pickMode(now, { farm: now - 6001 }, true, { ...R, defaultMode: 'forge' })).toBe('forge');
    expect(pickMode(now, {}, true, { ...R, defaultMode: 'rien' })).toBeNull();
    expect(pickMode(now, { farm: 0, songes: 0 }, true, { ...R, defaultMode: 'farm' })).toBe('farm');
    expect(pickMode(now, { forge: now - 9000 }, true, { ...R, holdMs: 10_000 })).toBe('forge');
  });
  it('anciens réglages (une seule priorité) : passés par multiStyle, ils donnent un ordre complet', () => {
    const legacy = (raw: unknown) => parseOrder(multiStyle(raw).order);
    const both = { songes: now - 1000, forge: now - 1000 };
    expect(pickMode(now, both, true, { ...R, order: legacy({ priority: 'forge' }) })).toBe('forge');
    expect(pickMode(now, both, true, { ...R, order: legacy({ priority: 'songes' }) })).toBe('songes');
    // le farm reste dernier : un ancien réglage ne le fait pas passer devant le donjon
    expect(pickMode(now, { songes: now - 1000, farm: now - 1000 }, true, { ...R, order: legacy({ priority: 'forge' }) })).toBe('songes');
  });
});

describe('multiStyle (overlay multi)', () => {
  it('par défaut : Songes affiché, ordre songes > forge > farm', () => {
    expect(multiStyle(null)).toEqual(MULTI_STYLE);
    expect(MULTI_STYLE.order).toBe('songes,forge,farm');
  });
  it('anciens réglages : priority « forge » → forge,songes,farm ; « songes » ou invalide → défaut ; priority n’est plus gardé', () => {
    expect(multiStyle({ defaultMode: 'rien', priority: 'forge' })).toEqual({ ...MULTI_STYLE, defaultMode: 'rien', order: 'forge,songes,farm' });
    expect(multiStyle({ priority: 'songes' }).order).toBe('songes,forge,farm');
    expect(multiStyle({ priority: 'n/importe' }).order).toBe('songes,forge,farm');
    expect(multiStyle({ priority: 'forge' })).not.toHaveProperty('priority');
  });
  it('ordre enregistré : gardé s’il contient chaque overlay une fois, sinon l’ordre par défaut (même avec une ancienne priorité)', () => {
    expect(multiStyle({ order: 'farm,songes,forge' }).order).toBe('farm,songes,forge');
    expect(multiStyle({ order: ' forge , farm , songes ' }).order).toBe('forge,farm,songes');
    for (const bad of ['farm,farm,songes', 'songes,forge', 'songes,forge,farm,rien', 'songes,forge,xx', 42, ['songes', 'forge', 'farm'], '']) {
      expect(multiStyle({ order: bad, priority: 'forge' }).order).toBe('songes,forge,farm');
    }
  });
  it('le défaut peut être le farm ; une valeur inconnue redonne les Songes', () => {
    expect(multiStyle({ defaultMode: 'farm' }).defaultMode).toBe('farm');
    expect(multiStyle({ defaultMode: 'donjon' }).defaultMode).toBe('songes');
    expect(parseOrder(undefined)).toEqual(['songes', 'forge', 'farm']);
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

  it('une seule capture par passage, lue par les trois suivis, même si l’un échoue', async () => {
    const l = new SharedLoop({
      createClient: (o) => new ObsClient({ ...o, createSocket: createFakeSocket }),
      loadOcr: async () => ({ recognize: async () => '' }),
      now: () => 42_000,
    });
    l.offer(OBS, true);
    const songes = reader(true), forge = reader(), farm = reader();
    l.register('songes', songes);
    l.register('farm', farm);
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
    expect(farm.feed).toHaveBeenCalledTimes(1);
    expect(farm.feed.mock.calls[0][0]).toBe(forge.feed.mock.calls[0][0]);   // la même capture pour les trois
    expect(Object.keys(l.timings().readers).sort()).toEqual(['farm', 'forge', 'songes']);
    expect(l.seenAt('forge')).toBe(42_000);
    expect(l.loopSnapshot().error).toBe('');
    off();
    expect(l.seenAt('forge')).toBe(0);
    expect(l.timings().readers).not.toHaveProperty('forge');
    l.dispose();
  });

  it('une lecture lente (3 suivis) ne fait pas s’empiler les passages : le suivant est sauté, pas doublé', async () => {
    const l = new SharedLoop({
      createClient: (o) => new ObsClient({ ...o, createSocket: createFakeSocket }),
      loadOcr: async () => ({ recognize: async () => '' }),
    });
    l.offer(OBS, true);
    const slow = (ms: number): Reader => ({ feed: () => new Promise((r) => setTimeout(r, ms)), snapshot: () => ({ seenAt: 0 }) });
    l.register('songes', slow(20));
    l.register('forge', slow(20));
    l.register('farm', slow(20));
    await l.tick();
    const ws = FakeSocket.last!;
    ws.emit(0, {}); await flush();
    ws.emit(2, {});
    ws.reply({ inputs: [{ inputName: 'Dofus', inputKind: 'game_capture' }] });
    await flush();
    const before = ws.sent.length;
    const first = l.tick();
    ws.reply({ imageData: 'data:image/jpg;base64,xx' });
    await flush();
    await l.tick();   // passage suivant pendant la lecture : sauté
    await first;
    expect(ws.sent.length - before).toBe(1);
    const { total, readers } = l.timings();
    expect(Object.keys(readers)).toHaveLength(3);
    expect(total).toBeGreaterThanOrEqual(55);
    l.dispose();
  });
});
