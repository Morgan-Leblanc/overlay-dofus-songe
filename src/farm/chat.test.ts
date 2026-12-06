import { ChatFollower, overlap, sameFrame } from './chat';
import { gainsIn } from './parse';
import { BLE, CHAT_START, FRENE, ITEMS } from './fixtures';

/** Pousse deux fois la même lecture (double lecture) et renvoie les lignes nouvelles. */
function confirm(f: ChatFollower, lines: string[]) {
  expect(f.push(lines)).toBeNull();
  return [...(f.push(lines) ?? [])].map((i) => lines[i]);
}

/** Total compté par item, comme le ferait le suivi, sur une suite de captures (chacune lue deux fois). */
function countOver(frames: string[][]) {
  const f = new ChatFollower();
  const total = new Map<number, number>();
  for (const lines of frames) {
    f.push(lines);
    const fresh = f.push(lines);
    for (const g of gainsIn(lines, fresh ?? new Set(), ITEMS)) total.set(g.item.id, (total.get(g.item.id) ?? 0) + g.qty);
  }
  return total;
}

describe('ChatFollower', () => {
  it("la première lecture confirmée sert de départ : ce qui était déjà là ne compte pas", () => {
    const f = new ChatFollower();
    expect(confirm(f, CHAT_START)).toEqual([]);
  });

  it("une lecture isolée (pas lue deux fois pareil) ne compte pas", () => {
    const f = new ChatFollower();
    confirm(f, CHAT_START);
    expect(f.push([...CHAT_START, '[14:02] Vous avez obtenu 5 Blé.'])).toBeNull();
    expect(f.push([...CHAT_START, '[14:02] Vous avez obtenu 6 Blé.', 'autre'])).toBeNull();
  });

  it('une ligne ajoutée en bas compte une fois, même lue à plusieurs captures', () => {
    const f = new ChatFollower();
    confirm(f, CHAT_START);
    const next = [...CHAT_START, '[14:02] Vous avez obtenu 5 Blé.'];
    expect(confirm(f, next)).toEqual(['[14:02] Vous avez obtenu 5 Blé.']);
    expect(confirm(f, next)).toEqual([]);
    expect(confirm(f, next)).toEqual([]);
  });

  it('le chat défile : les lignes qui remontent ne recomptent pas', () => {
    const f = new ChatFollower();
    confirm(f, CHAT_START);
    const scrolled = [...CHAT_START.slice(2), '[14:02] Vous avez obtenu 5 Blé.', '[14:02] Vous avez obtenu 1 Bois de Frêne.'];
    expect(confirm(f, scrolled)).toEqual(['[14:02] Vous avez obtenu 5 Blé.', '[14:02] Vous avez obtenu 1 Bois de Frêne.']);
    expect(confirm(f, [...scrolled.slice(1), '[14:03] Ami : ok'])).toEqual(['[14:03] Ami : ok']);
  });

  it("tolère une ligne mal lue d'une capture à l'autre", () => {
    const f = new ChatFollower();
    confirm(f, CHAT_START);
    const noisy = ['[l4:00] (Commerce) Vendeur : vends 1OOO Ble pas cher', ...CHAT_START.slice(1), '[14:02] Vous avez obtenu 5 Blé.'];
    expect(confirm(f, noisy)).toEqual(['[14:02] Vous avez obtenu 5 Blé.']);
  });

  it('chat masqué puis revenu (fenêtre posée dessus) : rien ne recompte, seules les vraies nouveautés', () => {
    const f = new ChatFollower();
    confirm(f, CHAT_START);
    expect(confirm(f, ['Inventaire', 'Équipement'])).toEqual(['Inventaire', 'Équipement']);
    expect(confirm(f, [...CHAT_START.slice(1), '[14:05] Vous avez obtenu 2 Blé.'])).toEqual(['[14:05] Vous avez obtenu 2 Blé.']);
  });

  it("un chat entièrement inconnu (autre onglet) ne compte rien", () => {
    const f = new ChatFollower();
    confirm(f, CHAT_START);
    const other = ['[13:00] Vous avez obtenu 50 Blé.', '[13:01] Vous avez obtenu 50 Blé.', '[13:02] Guilde : salut', '[13:03] Vous avez obtenu 9 Blé.'];
    expect(confirm(f, other)).toEqual([]);
  });

  it('gains identiques à la suite, avec l’heure des messages : chacun compte', () => {
    const t = countOver([
      CHAT_START,
      [...CHAT_START, '[14:02] Vous avez obtenu 3 Blé.'],
      [...CHAT_START.slice(1), '[14:02] Vous avez obtenu 3 Blé.', '[14:03] Vous avez obtenu 3 Blé.'],
      [...CHAT_START.slice(2), '[14:02] Vous avez obtenu 3 Blé.', '[14:03] Vous avez obtenu 3 Blé.', '[14:03] Vous avez obtenu 3 Blé.'],
    ]);
    // la 2e ligne « [14:03] … 3 Blé » est identique à la précédente : elle prolonge le fil, elle compte
    expect(t.get(BLE.id)).toBe(9);
  });

  it('limite connue sans heure : chat plein qui défile sur des lignes identiques (rien de neuf détectable)', () => {
    const same = Array(5).fill('Vous avez obtenu 3 Blé.');
    const t = countOver([same, same]);
    expect(t.get(BLE.id)).toBeUndefined();
  });

  it('scénario complet : 3 récoltes de Frêne et 2 de Blé', () => {
    const l = (h: string, n: number, what: string) => `[14:${h}] Vous avez obtenu ${n} ${what}.`;
    const t = countOver([
      CHAT_START,
      [...CHAT_START, l('10', 2, 'Bois de Frêne')],
      [...CHAT_START, l('10', 2, 'Bois de Frêne'), l('11', 3, 'Blé')],
      [...CHAT_START.slice(1), l('10', 2, 'Bois de Frêne'), l('11', 3, 'Blé'), l('12', 1, 'Bois de Frêne')],
      [...CHAT_START.slice(3), l('10', 2, 'Bois de Frêne'), l('11', 3, 'Blé'), l('12', 1, 'Bois de Frêne'), l('13', 4, 'Bois de Frêne'), l('13', 5, 'Blé')],
    ]);
    expect(t.get(FRENE.id)).toBe(7);
    expect(t.get(BLE.id)).toBe(8);
  });
});

describe('overlap / sameFrame', () => {
  it('trouve combien de lignes du début de la capture sont déjà connues', () => {
    expect(overlap(['a1 a1', 'b2 b2', 'c3 c3'], ['b2 b2', 'c3 c3', 'd4 d4'])).toBe(2);
    expect(overlap(['a1 a1', 'b2 b2'], ['x9 x9'])).toBe(0);
    expect(sameFrame(['Vous avez obtenu 3 Blé'], ['Vous avez obtenu 3 Ble'])).toBe(true);
    expect(sameFrame(['Vous avez obtenu 3 Blé'], ['Vous avez obtenu 3 Blé', 'x'])).toBe(false);
  });
});
