import { FarmTracker, farmStatus, type CombatRead } from './tracker';
import { DEFAULTS, type FarmState } from './model';
import { BLE, CHAT_START, ITEMS } from './fixtures';
import type { OcrEngine } from '../overlay/ocr';
import type { CombatReading } from '../lib/loot';
import type { FarmItem } from './model';

const engine: OcrEngine = { recognize: async () => '' };
const region = { x: 0, y: 0.6, w: 0.35, h: 0.35 };
/** Pas de fenêtre de fin de combat à l'écran (tests du chat). */
const noFight = { readCombat: async () => null, loadIcon: async () => null };

function setup(over: Partial<FarmState> = {}) {
  let state: FarmState = { ...DEFAULTS, items: ITEMS, regions: [region], ...over };
  let screen: string[] = [];
  const onGains = vi.fn();
  const t = new FarmTracker({ ...noFight, getState: () => state, onGains, read: async (_img, _e, regions) => regions.map(() => screen) });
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
    const t = new FarmTracker({ ...noFight, getState: () => ({ ...DEFAULTS, items: ITEMS, regions: [region] }), onGains: () => {},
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
    const snap = { connected: true, ocrReady: true, error: '', sources: ['Dofus'], source: 'Dofus', activeSince: 1, lines: 6, combatAt: 0, combat: '', seenAt: 1000, gainAt: 0 };
    expect(farmStatus(snap, { ...DEFAULTS, items: ITEMS }, 2000).text).toMatch(/Cadre la zone du chat/);
    expect(farmStatus(snap, { ...DEFAULTS, regions: [region] }, 2000).text).toMatch(/Ajoute au moins un item/);
    const ok = farmStatus(snap, { ...DEFAULTS, items: ITEMS, regions: [region] }, 2000);
    expect(ok).toEqual({ text: 'Suivi auto : connecté à OBS · source « Dofus » · chat lu : 6 lignes', ok: true });
    expect(farmStatus(snap, { ...DEFAULTS, autoCount: false }, 0).text).toMatch(/coupé/);
  });

  describe('butin de la fenêtre de fin de combat', () => {
    const combat = { x: 0.3, y: 0.2, w: 0.4, h: 0.5 };
    const icon = { width: 1, height: 1, data: new Uint8ClampedArray(4) };
    const items: FarmItem[] = ITEMS.map((i) => ({ ...i, img: `https://api.dofusdb.fr/img/items/${i.id}.png` }));
    const fight = (key: string, qty = 1): CombatReading<FarmItem> => ({
      rows: [], picked: [{ name: 'Tyrana', char: 'Tyrana', y: 10, digits: '76' }], unknown: [], key,
      loot: [{ item: items[0], qty, score: 0.95, row: 'Tyrana' }],
    });

    function combatSetup(over: Partial<FarmState> = {}) {
      let state: FarmState = { ...DEFAULTS, items, regions: [region], combat, ...over };
      let shown: CombatReading<FarmItem> | null = null;
      let chat: string[] = CHAT_START;
      const onGains = vi.fn();
      const readCombat = vi.fn<CombatRead>(async () => shown);
      const loadIcon = vi.fn(async () => icon);
      const t = new FarmTracker({ getState: () => state, onGains, getChars: () => ['Tyrana'], readCombat, loadIcon,
        read: async (_i, _e, regions) => regions.map(() => chat) });
      let at = 100;
      const tick = async (r: CombatReading<FarmItem> | null) => { shown = r; await t.feed('img', engine, at++); };
      return { t, onGains, readCombat, loadIcon, tick, setChat: (l: string[]) => { chat = l; }, set: (p: Partial<FarmState>) => { state = { ...state, ...p }; } };
    }

    it('compté une fois (même chemin que le chat : onGains), avec son empreinte ; la fenêtre restée ouverte ne recompte pas', async () => {
      const { t, onGains, readCombat, tick } = combatSetup();
      await Promise.resolve();
      const A = '0351 20 | 76 2989979 0 | 1x2', B = '0412 18 | 76 3012440 0 | 1x1';
      for (let i = 0; i < 6; i++) await tick(fight(A, 2));
      expect(onGains).toHaveBeenCalledTimes(1);
      const [gains, key] = onGains.mock.calls[0];
      expect(gains.map((g: { item: { id: number }; qty: number }) => [g.item.id, g.qty])).toEqual([[items[0].id, 2]]);
      expect(gains[0].line).toBe(`Butin de Tyrana : 2 × ${items[0].name}`);
      expect(key).toBe(A);
      expect(readCombat.mock.calls[1][4]).toEqual(['Tyrana']);   // personnages de Mon overlay transmis
      expect(t.snapshot().gainAt).toBeGreaterThan(0);              // le multi voit le farm
      expect(t.snapshot().combat).toBe(`2 × ${items[0].name}`);
      await tick(null); await tick(null);
      await tick(fight(A, 2)); await tick(fight(A, 2));            // rouverte : même combat
      expect(onGains).toHaveBeenCalledTimes(1);
      await tick(null); await tick(null);
      await tick(fight(B)); await tick(fight(B));
      expect(onGains).toHaveBeenCalledTimes(2);
    });

    it('attend que les icônes des items suivis soient chargées (pas de comparaison partielle)', async () => {
      const { readCombat, loadIcon, tick } = combatSetup();
      const waiting: (() => void)[] = [];
      loadIcon.mockImplementation(() => new Promise((ok) => { waiting.push(() => ok(icon)); }));
      await tick(fight('A'));
      expect(readCombat).not.toHaveBeenCalled();
      expect(loadIcon).toHaveBeenCalledTimes(items.length);
      waiting.slice(0, -1).forEach((ok) => ok());
      await new Promise((ok) => setTimeout(ok, 0));
      await tick(fight('A'));
      expect(readCombat).not.toHaveBeenCalled();   // il en manque encore une
      waiting[waiting.length - 1]();
      await new Promise((ok) => setTimeout(ok, 0));
      await tick(fight('A'));
      expect(readCombat).toHaveBeenCalledTimes(1);
      expect(readCombat.mock.calls[0][3].map((r) => r.item.id)).toEqual(items.map((i) => i.id));
    });

    it('combat déjà compté avant un rechargement (lastFight) : pas recompté', async () => {
      const { onGains, tick } = combatSetup({ lastFight: '0351 20 | 76 2989979 0 | 1x1' });
      await Promise.resolve();
      for (let i = 0; i < 3; i++) await tick(fight('0351 20 | 76 2989979 0 | 1x1'));
      expect(onGains).not.toHaveBeenCalled();
    });

    it('le chat continue de compter à côté ; sans zone du chat, la fin de combat seule suffit', async () => {
      const { onGains, tick, setChat, set } = combatSetup();
      await Promise.resolve();
      await tick(null); await tick(null);
      setChat([...CHAT_START, '[14:02] Vous avez obtenu 5 Blé.']);
      await tick(null); await tick(null);
      expect(onGains).toHaveBeenCalledTimes(1);
      expect(onGains.mock.calls[0][1]).toBeUndefined();
      set({ regions: [] });
      await tick(fight('0133 11 | 76 2989979 0 | 1x1')); await tick(fight('0133 11 | 76 2989979 0 | 1x1'));
      expect(onGains).toHaveBeenCalledTimes(2);
    });

    it('sans fenêtre cadrée, la fin de combat est cherchée dans toute la capture', async () => {
      const { onGains, readCombat, tick } = combatSetup({ combat: null });
      await tick(null); await Promise.resolve();   // icônes chargées
      const A = '0136 10 | 76 2989979 0 | 1x1';
      await tick(fight(A)); await tick(fight(A));
      expect(readCombat.mock.calls[0][2]).toEqual({ x: 0, y: 0, w: 1, h: 1 });
      expect(onGains).toHaveBeenCalledTimes(1);
    });

    it('ligne « Suivi auto » : la fin de combat lue', () => {
      const snap = { connected: true, ocrReady: true, error: '', sources: ['Dofus'], source: 'Dofus', activeSince: 1, lines: 6, combatAt: 1500, combat: '1 × Blé', seenAt: 1000, gainAt: 0 };
      expect(farmStatus(snap, { ...DEFAULTS, items: ITEMS, combat }, 2000).text).toBe('Suivi auto : connecté à OBS · source « Dofus » · fin de combat lue : 1 × Blé');
      expect(farmStatus({ ...snap, combatAt: 0 }, { ...DEFAULTS, items: ITEMS, combat }, 20_000).text).toMatch(/fin de combat : en attente \(dernier : 1 × Blé\)$/);
    });
  });
});
