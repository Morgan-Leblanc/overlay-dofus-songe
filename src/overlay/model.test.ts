import {
  DEFAULTS, DEMO_STATE, STORAGE_KEY, demoStep, difficultyLabel, dragonSources, initialState, loadSaved, normalize,
  saveFields, shortLegendName, tierLabel, TIERS, tierIndex,
} from './model';

describe('normalize', () => {
  it('borne la salle entre 1 et 26', () => {
    expect(normalize({ ...DEFAULTS, room: 0 }).room).toBe(1);
    expect(normalize({ ...DEFAULTS, room: 40 }).room).toBe(26);
  });

  it('borne le niveau selon la difficulté', () => {
    expect(normalize({ ...DEFAULTS, diff: 'Paradoxe', level: 9 }).level).toBe(4);
    expect(normalize({ ...DEFAULTS, diff: 'Rêve', level: 4 }).level).toBe(3);
  });

  it('remplace une difficulté inconnue par Paradoxe', () => {
    expect(normalize({ ...DEFAULTS, diff: 'Facile' as never }).diff).toBe('Paradoxe');
  });
});

describe('paliers', () => {
  it('couvrent les 26 salles sans trou', () => {
    for (let r = 1; r <= 26; r++) expect(tierIndex(r)).toBeGreaterThanOrEqual(0);
    expect(TIERS.map((t) => t.to - t.from + 1)).toEqual([3, 6, 6, 6, 5]);
  });

  it('nomment le palier, et la fin du rêve en salle 26', () => {
    expect(tierLabel(1)).toBe('Palier I');
    expect(tierLabel(25)).toBe('Palier V');
    expect(tierLabel(26)).toBe('Fin du rêve');
    expect(difficultyLabel({ diff: 'Cauchemar', level: 2 })).toBe('Cauchemar II');
  });
});

describe('dragonSources', () => {
  it("déduit l'image des griffes du nom de l'image", () => {
    expect(dragonSources({ dracImg: 'draconiros.png' }, null)).toEqual({ back: 'draconiros.png', front: 'draconiros-griffes.png' });
  });

  it("retire ce qui pourrait sortir d'un url() CSS", () => {
    expect(dragonSources({ dracImg: 'a"b(c).png' }, null).back).toBe('abc.png');
  });

  it('préfère les images envoyées depuis Mon overlay', () => {
    expect(dragonSources({ dracImg: 'x.png' }, { back: 'https://b/1.png', front: null, chars: [] })).toEqual({ back: 'https://b/1.png', front: '' });
  });
});

it('raccourcit le nom des légendes', () => {
  expect(shortLegendName('Légende du Dragon')).toBe('Dragon');
  expect(shortLegendName("Legende d'Ombre")).toBe('Ombre');
  expect(shortLegendName('Autre chose')).toBe('Autre chose');
  expect(shortLegendName('Légende d’Ombre')).toBe('Ombre');
  expect(shortLegendName("Légende de l'Œil-du-Dragon")).toBe("l'Œil-du-Dragon");
  expect(shortLegendName('Légende : Ombre')).toBe('Ombre');
  expect(shortLegendName('')).toBe('');
});

describe('sauvegarde', () => {
  it("relit l'état laissé par l'ancien overlay (même clé)", () => {
    localStorage.setItem(STORAGE_KEY, JSON.stringify({ room: 12, diff: 'Rêve', obsPass: 'secret' }));
    const s = initialState(loadSaved());
    expect(s).toMatchObject({ room: 12, diff: 'Rêve', obsPass: 'secret', chestLabel: 'Coffres' });
  });

  it('résiste à un contenu illisible', () => {
    localStorage.setItem(STORAGE_KEY, '{oups');
    expect(loadSaved()).toEqual({});
    localStorage.setItem(STORAGE_KEY, '[1,2]');
    expect(loadSaved()).toEqual({});
  });

  it('ne garde que les champs modifiés, et efface tout quand il n’y en a plus', () => {
    saveFields({ ...DEFAULTS, room: 5 }, ['room']);
    expect(JSON.parse(localStorage.getItem(STORAGE_KEY)!)).toEqual({ room: 5 });
    saveFields(DEFAULTS, []);
    expect(localStorage.getItem(STORAGE_KEY)).toBeNull();
  });
});

describe('demoStep', () => {
  it('avance d’une salle, avec un coffre en 12 et une légende en 18', () => {
    expect(demoStep({ ...DEMO_STATE, room: 11 })).toMatchObject({ room: 12, chests: DEMO_STATE.chests + 1 });
    expect(demoStep({ ...DEMO_STATE, room: 17 })).toMatchObject({ room: 18, leg: DEMO_STATE.leg + 1 });
  });

  it('repart en salle 1 avec la difficulté suivante après la salle 26', () => {
    expect(demoStep({ ...DEMO_STATE, room: 26 })).toMatchObject({ room: 1, runs: DEMO_STATE.runs + 1, diff: 'Cauchemar', level: 1 });
    expect(demoStep({ ...DEMO_STATE, room: 26, diff: 'Cauchemar' })).toMatchObject({ diff: 'Rêve', level: 3 });
  });
});
