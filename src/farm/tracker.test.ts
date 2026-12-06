import { FarmTracker, farmStatus } from './tracker';
import { DEFAULTS, type FarmState } from './model';
import { BLE, CHAT_START, ITEMS } from './fixtures';
import type { OcrEngine } from '../overlay/ocr';

const engine: OcrEngine = { recognize: async () => '' };
const region = { x: 0, y: 0.6, w: 0.35, h: 0.35 };

function setup(over: Partial<FarmState> = {}) {
  let state: FarmState = { ...DEFAULTS, items: ITEMS, regions: [region], ...over };
  let screen: string[] = [];
  const onGains = vi.fn();
  const t = new FarmTracker({ getState: () => state, onGains, read: async (_img, _e, regions) => regions.map(() => screen) });
  const show = async (lines: string[]) => { screen = lines; await t.feed('img', engine, 1); await t.feed('img', engine, 2); };
  return { t, onGains, show, set: (p: Partial<FarmState>) => { state = { ...state, ...p }; } };
}

describe('FarmTracker', () => {
  it('compte une nouvelle ligne de gain une seule fois, après double lecture', async () => {
    const { onGains, show } = setup();
    await show(CHAT_START);
    expect(onGains).not.toHaveBeenCalled();
    const next = [...CHAT_START, '[14:02] Vous avez obtenu 5 Blé.'];
    await show(next);
    await show(next);
    expect(onGains).toHaveBeenCalledTimes(1);
    expect(onGains.mock.calls[0][0].map((g: { item: { id: number }; qty: number }) => [g.item.id, g.qty])).toEqual([[BLE.id, 5]]);
  });

  it('overlay multi : « vu » (gainAt) seulement quand un gain nouveau est compté, pas parce que le chat est lu', async () => {
    let screenLines: string[] = CHAT_START;
    const t = new FarmTracker({ getState: () => ({ ...DEFAULTS, items: ITEMS, regions: [region] }), onGains: () => {},
      read: async (_img, _e, regions) => regions.map(() => screenLines) });
    let at = 10;
    const showAt = async (lines: string[]) => { screenLines = lines; await t.feed('img', engine, at++); await t.feed('img', engine, at++); };
    await showAt(CHAT_START);
    expect(t.snapshot().seenAt).toBe(11);   // le chat est lu…
    expect(t.snapshot().gainAt).toBe(0);    // …mais rien n'est compté : le farm ne réclame pas l'écran
    await showAt([...CHAT_START, '[14:02] Vous avez obtenu 5 Blé.']);
    expect(t.snapshot().gainAt).toBe(13);
    await showAt(screenLines);              // mêmes lignes : pas de nouveau gain, gainAt ne bouge pas
    expect(t.snapshot().gainAt).toBe(13);
    expect(t.snapshot().seenAt).toBe(15);
    await showAt([...screenLines, '[14:03] Vous avez obtenu 2 Lin.']);   // pas un item suivi

    expect(t.snapshot().gainAt).toBe(13);
  });

  it('rien sans zone, sans item ou avec le comptage coupé ; recadrer repart de zéro', async () => {
    const { onGains, show, set } = setup({ regions: [] });
    await show(CHAT_START);
    set({ regions: [region] });
    await show(CHAT_START);
    set({ regions: [{ ...region, y: 0.5 }] });
    await show([...CHAT_START, '[14:02] Vous avez obtenu 5 Blé.']);   // nouveau départ : pas compté
    set({ autoCount: false });
    await show([...CHAT_START, '[14:02] Vous avez obtenu 5 Blé.', '[14:03] Vous avez obtenu 1 Blé.']);
    expect(onGains).not.toHaveBeenCalled();
  });

  it('ligne « Suivi auto » : consignes précises', () => {
    const snap = { connected: true, ocrReady: true, error: '', sources: ['Dofus'], source: 'Dofus', activeSince: 1, lines: 6, seenAt: 1000, gainAt: 0 };
    expect(farmStatus(snap, { ...DEFAULTS, items: ITEMS }, 2000).text).toMatch(/Cadre la zone du chat/);
    expect(farmStatus(snap, { ...DEFAULTS, regions: [region] }, 2000).text).toMatch(/Ajoute au moins un item/);
    const ok = farmStatus(snap, { ...DEFAULTS, items: ITEMS, regions: [region] }, 2000);
    expect(ok).toEqual({ text: 'Suivi auto : connecté à OBS · source « Dofus » · chat lu : 6 lignes', ok: true });
    expect(farmStatus(snap, { ...DEFAULTS, autoCount: false }, 0).text).toMatch(/coupé/);
  });
});
