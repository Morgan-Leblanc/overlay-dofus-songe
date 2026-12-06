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
    const snap = { connected: true, ocrReady: true, error: '', sources: ['Dofus'], source: 'Dofus', activeSince: 1, lines: 6, seenAt: 1000 };
    expect(farmStatus(snap, { ...DEFAULTS, items: ITEMS }, 2000).text).toMatch(/Cadre la zone du chat/);
    expect(farmStatus(snap, { ...DEFAULTS, regions: [region] }, 2000).text).toMatch(/Ajoute au moins un item/);
    const ok = farmStatus(snap, { ...DEFAULTS, items: ITEMS, regions: [region] }, 2000);
    expect(ok).toEqual({ text: 'Suivi auto : connecté à OBS · source « Dofus » · chat lu : 6 lignes', ok: true });
    expect(farmStatus(snap, { ...DEFAULTS, autoCount: false }, 0).text).toMatch(/coupé/);
  });
});
