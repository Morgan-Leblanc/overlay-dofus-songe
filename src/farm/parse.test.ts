import { gainsIn, infoMask, parseGain, readQty } from './parse';
import { BLE, FRENE, FRENE_SEUL, GAIN_LINES, ITEMS, POTION_MINI, RAPPEL } from './fixtures';

describe('parseGain', () => {
  it.each(GAIN_LINES)('« %s »', (line, item, qty) => {
    const g = parseGain(line, ITEMS);
    if (!item) expect(g).toBeNull();
    else expect(g).toMatchObject({ item: { id: item.id }, qty });
  });

  it('préfère le nom le plus long (« Bois de Frêne » plutôt que « Frêne »)', () => {
    expect(parseGain('Vous avez obtenu 2 Bois de Frêne', [FRENE_SEUL, FRENE])?.item.id).toBe(FRENE.id);
    expect(parseGain('Vous avez obtenu 2 Frêne', [FRENE_SEUL, FRENE])?.item.id).toBe(FRENE_SEUL.id);
  });

  it("ne confond pas deux potions proches", () => {
    expect(parseGain('Vous avez obtenu 1 Potion de Rappel', [POTION_MINI, RAPPEL])?.item.id).toBe(RAPPEL.id);
    expect(parseGain('Vous avez obtenu 1 Potion de Mini Soin', [POTION_MINI, RAPPEL])?.item.id).toBe(POTION_MINI.id);
  });

  it("un nom très court doit être lu exactement (« Blé » ≠ « Bleu »)", () => {
    expect(parseGain('Vous avez obtenu 1 Bleu', [BLE])).toBeNull();
    expect(parseGain('Vous avez obtenu 1 Bla', [BLE])).toBeNull();
  });

  it("sans item suivi, rien n'est lu", () => {
    expect(parseGain('Vous avez obtenu 12 Blé', [])).toBeNull();
  });
});

describe('readQty', () => {
  it('lit les nombres abîmés par l’OCR', () => {
    expect(readQty('12')).toBe(12);
    expect(readQty('l2')).toBe(12);
    expect(readQty('x5')).toBe(5);
    expect(readQty('5x')).toBe(5);
    expect(readQty('1O')).toBe(10);
    expect(readQty('ble')).toBeNaN();
    expect(readQty('lo')).toBeNaN();
  });
});

describe('infoMask (filtre des lignes de joueurs, repris des légendes)', () => {
  it('ignore les lignes de joueurs et leur suite, garde les messages du jeu', () => {
    const lines = [
      '[14:00] (Commerce) Vendeur : vends Blé, obtenu hier',
      'suite du message : Vous avez obtenu 12 Blé',
      '[14:01] Vous avez obtenu 4 Blé.',
      'Ami : Vous avez obtenu 3 Blé ?',
      'Vous avez obtenu : 2 Blé',
      '+3 Blé',
      '/w Ami salut',
    ];
    expect(infoMask(lines)).toEqual([false, false, true, false, true, true, false]);
  });

  it('gainsIn ne lit que les lignes nouvelles et non écrites par un joueur', () => {
    const lines = ['[14:00] Ami : Vous avez obtenu 3 Blé', '[14:01] Vous avez obtenu 4 Blé.', '[14:02] Vous avez obtenu 1 Potion de Rappel'];
    const g = gainsIn(lines, new Set([0, 1]), ITEMS);
    expect(g.map((x) => [x.item.id, x.qty])).toEqual([[BLE.id, 4]]);
  });
});
