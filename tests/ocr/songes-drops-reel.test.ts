// Drops de légende automatiques des Songes, sur les VRAIES fenêtres de fin de combat du Farm
// (tests/fixtures/farm/combat/) et la liste COMPLÈTE des légendes DofusDB (typeId 219 : 30 légendes + 3 objets
// des Songes qui n'en sont pas), icônes 128 px gardées dans tests/fixtures/songes/legendes/ (≈ 20 ko chacune).
//  - négatif : les 3 vraies captures n'ont aucune légende (un Fragment d'anomalie, une icône turquoise) → aucun drop ;
//  - positif synthétique : l'icône DofusDB d'une légende, réduite à 24 px, collée dans la case Butin de Tyrana à la
//    place du Fragment → drop(légende, moi) une fois, et une seule fois sur plusieurs captures.
// Même moteur OCR que le site (Tesseract.js 5, français, PSM 6), hors ligne.
import { createRequire } from 'node:module';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { createHash } from 'node:crypto';
import { createWorker, type Worker } from 'tesseract.js';
import { readPng } from '../../src/masque-chat/png.test-util';
import { background, crop, findIcons, matchIcon, readCombat, MATCH_MIN, type Box, type CombatOcr, type Img, type OcrRow, type ReadOptions } from '../../src/farm/loot';
import { parseLegends, type Legend } from '../../src/overlay/legends';
import { legendItems, dropsOf } from '../../src/overlay/legendDrops';
import { AutoTracker, type SongesCombatRead } from '../../src/overlay/tracker';
import { DEFAULTS, type OverlayState } from '../../src/overlay/model';
import type { OcrEngine } from '../../src/overlay/ocr';
import { encodePng } from './png';

const require = createRequire(import.meta.url);
const LANG_PATH = join(dirname(require.resolve('@tesseract.js-data/fra/package.json')), '4.0.0_best_int');
const DIR = 'tests/fixtures/farm/combat/';
const LEG = 'tests/fixtures/songes/legendes/';

const LEGENDS: Legend[] = parseLegends(JSON.parse(readFileSync(LEG + 'legendes.json', 'utf8')));
const iconOf = (url: string) => readPng(`${LEG}${url.match(/(\d+)\.png$/)![1]}.png`);
const ITEMS = legendItems(LEGENDS);
const REFS = ITEMS.map((item) => ({ item, icon: iconOf(item.legend.img) }));
/** Réglages de lecture des Songes (ceux du suivi). */
const OPTS: ReadOptions = { allRows: true, qty: false, prefilter: true };

let worker: Worker;
const cache = new Map<string, OcrRow[]>();
const ocr: CombatOcr = {
  rows: async (img) => {
    const k = `${img.width}x${img.height}:` + createHash('sha1').update(img.data).digest('hex');
    if (!cache.has(k)) {
      const { data } = await worker.recognize(encodePng(img), {}, { text: true, blocks: true });
      cache.set(k, (data.blocks ?? []).flatMap((b) => b.paragraphs.flatMap((p) => p.lines.map((l): OcrRow => ({
        text: l.text, bbox: l.bbox, words: l.words.map((w) => ({ text: w.text, bbox: w.bbox })),
      })))));
    }
    return cache.get(k)!;
  },
};

const win1 = readPng(DIR + 'combat-fin-reel.png');
const win2 = readPng(DIR + 'combat-fin-reel-2.png');
const full = readPng(DIR + 'obs-plein-ecran.png');
const decor = crop(full, { x0: 0, y0: 0, x1: 440, y1: full.height });
/** Case Butin de la ligne de Tyrana dans combat-fin-reel.png. */
const CELL: Box = { x0: 524, y0: 153, x1: 790, y1: 185 };

/** Réduction par moyenne de surface (alpha prémultiplié), comme un jeu qui affiche une icône 128 px en petit. */
function downscale(icon: Img, size: number): Img {
  const out = new Uint8ClampedArray(size * size * 4), k = icon.width / size;
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    let r = 0, g = 0, b = 0, a = 0, n = 0;
    for (let sy = Math.floor(y * k); sy < Math.ceil((y + 1) * k); sy++) for (let sx = Math.floor(x * k); sx < Math.ceil((x + 1) * k); sx++) {
      const i = (sy * icon.width + sx) * 4, al = icon.data[i + 3] / 255;
      r += icon.data[i] * al; g += icon.data[i + 1] * al; b += icon.data[i + 2] * al; a += al; n++;
    }
    const o = (y * size + x) * 4;
    out[o] = a ? r / a : 0; out[o + 1] = a ? g / a : 0; out[o + 2] = a ? b / a : 0; out[o + 3] = (255 * a) / n;
  }
  return { width: size, height: size, data: out };
}

/** combat-fin-reel.png avec le Fragment effacé (fond de la ligne) et `icon` réduite à `size` px collée à sa place. */
function withLegend(icon: Img, size = 24): Img {
  const [frag] = findIcons(win1, CELL, 29);
  const data = new Uint8ClampedArray(win1.data);
  const bg = background(win1, CELL);
  for (let y = frag.y0 - 3; y < frag.y1 + 3; y++) for (let x = frag.x0 - 3; x < frag.x1 + 3; x++) data.set(bg, (y * win1.width + x) * 4);
  const small = downscale(icon, size);
  const ox = Math.round((frag.x0 + frag.x1 - size) / 2), oy = Math.round((frag.y0 + frag.y1 - size) / 2);
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    const s = (y * size + x) * 4, o = ((oy + y) * win1.width + ox + x) * 4, a = small.data[s + 3] / 255;
    for (let c = 0; c < 3; c++) data[o + c] = small.data[s + c] * a + data[o + c] * (1 - a);
  }
  return { width: win1.width, height: win1.height, data };
}

const TARGET = ITEMS.find((i) => i.name === 'Légende de Brumaire')!;
const synthetic = withLegend(iconOf(TARGET.legend.img));

beforeAll(async () => {
  worker = await createWorker('fra', 1, { langPath: LANG_PATH, gzip: true, cacheMethod: 'none' });
  await worker.setParameters({ tessedit_pageseg_mode: '6' as never });
}, 60_000);
afterAll(async () => { await worker?.terminate(); });

describe('drops de légende, vraies captures et liste complète des légendes', () => {
  it('la liste DofusDB : 33 entrées, dont 30 légendes (Bribe de rêve, Reflet onirique, Fragment de prysmaradite : non)', () => {
    expect(ITEMS).toHaveLength(33);
    expect(ITEMS.filter((i) => i.isLegend)).toHaveLength(30);
    expect(ITEMS.filter((i) => !i.isLegend).map((i) => i.name).sort()).toEqual(['Bribe de rêve', 'Fragment de prysmaradite', 'Reflet onirique']);
    expect(new Set(ITEMS.map((i) => i.id)).size).toBe(33);
  });

  it('les 3 vraies captures (sans légende) : aucune légende reconnue, avec ou sans tri par teinte', async () => {
    for (const [name, img] of Object.entries({ win1, win2, full })) {
      for (const opts of [OPTS, { ...OPTS, prefilter: false }]) {
        const r = await readCombat(img, REFS, ['Tyrana'], ocr, opts);
        expect(r, name).not.toBeNull();
        expect(r!.rows.map((x) => x.name), name).toEqual(['Tyrana']);
        expect(r!.loot, name).toEqual([]);
        expect(dropsOf(r!, ['Tyrana']), name).toEqual([]);
      }
    }
  }, 60_000);

  it("le Fragment d'anomalie face à chaque légende seule (seul le seuil protège) : toujours sous le seuil", () => {
    const [frag] = findIcons(win1, CELL, 29);
    const scores = REFS.map((r) => ({ name: r.item.name, score: matchIcon(win1, frag, [r]).score })).sort((a, b) => b.score - a.score);
    for (const s of scores) expect(s.score, s.name).toBeLessThan(MATCH_MIN);
    console.log(`Fragment contre les légendes : meilleur ${scores[0].name} ${scores[0].score.toFixed(3)}, puis ${scores[1].name} ${scores[1].score.toFixed(3)}`);
  });

  it('chaque légende collée à 24 px dans la case Butin est reconnue comme elle-même (et rien d\'autre)', () => {
    const lines: string[] = [];
    let worst = 1, t = 0, n = 0;
    for (const target of ITEMS) {
      const img = withLegend(iconOf(target.legend.img));
      const icons = findIcons(img, CELL, 29);
      expect(icons, target.name).toHaveLength(1);
      const t0 = performance.now();
      const m = matchIcon(img, icons[0], REFS, undefined, { prefilter: true });
      t += performance.now() - t0; n++;
      expect(m.item?.id, target.name).toBe(target.id);
      expect(matchIcon(img, icons[0], REFS).item?.id, target.name + ' (sans tri)').toBe(target.id);
      worst = Math.min(worst, m.score);
      lines.push(`${target.name} ${m.score.toFixed(3)}/${m.second.toFixed(3)}`);
    }
    console.log(`33 icônes collées : pire score ${worst.toFixed(3)} ; comparaison d'une icône aux 33 : ${(t / n).toFixed(2)} ms\n` + lines.join(', '));
  });

  it('positif synthétique (lecture complète) : la Légende de Brumaire dans la ligne de Tyrana → mon drop', async () => {
    const t0 = performance.now();
    const r = await readCombat(synthetic, REFS, ['Tyrana'], ocr, OPTS);
    console.log(`lecture complète du positif : ${Math.round(performance.now() - t0)} ms, score ${r!.loot[0]?.score.toFixed(3)}`);
    expect(r!.loot).toHaveLength(1);
    expect(r!.loot[0]).toMatchObject({ item: { id: TARGET.id }, char: 'Tyrana', qty: 1 });
    expect(dropsOf(r!, ['Tyrana'])).toEqual([{ legend: TARGET.legend, mine: true, row: 'Tyrana' }]);
    // Tyrana n'est pas un de mes persos : drop du groupe ; aucun perso réglé : à moi (je joue seul)
    expect(dropsOf((await readCombat(synthetic, REFS, ['Percimol'], ocr, OPTS))!, ['Percimol'])).toMatchObject([{ mine: false, row: 'Tyrana' }]);
    expect(dropsOf((await readCombat(synthetic, REFS, [], ocr, OPTS))!, [])).toMatchObject([{ mine: true }]);
  }, 60_000);
});

// ---------- parcours complet : AutoTracker, comme dans /overlay et /multi (feed) ----------

/**
 * VRAI drop de légende (capture du streamer, 990 × 680, thème de fenêtre « bleu nuit ») : combat de Songes « 02:31 • 2 »,
 * 4 gagnants (Ne-oxx, Shibukkai, Cheops, Elenttari), chacun un Reflet onirique (×42) ; Cheops une icône violette
 * (pas une légende) ; Elenttari la Légende de Rykke Errel.
 */
const equipe = readPng(DIR + 'songes-equipe-4.png');
const SCREENS: Record<string, Img> = { decor, obs: full, win1, win2, synth: synthetic, equipe };
const realRead: SongesCombatRead = async (screen, _e, _region, refs, chars) => readCombat(SCREENS[screen], refs, chars, ocr, OPTS);
const engine = { recognize: async () => '' } as unknown as OcrEngine;

function songes(over: Partial<OverlayState> = {}, chars = ['Tyrana']) {
  let state: OverlayState = { ...DEFAULTS, ...over };
  const drops: { name: string; mine: boolean }[] = [];
  const t = new AutoTracker({
    getState: () => state, onReading: () => {}, read: async () => '',
    getLegends: () => LEGENDS, getChars: () => chars, readCombat: realRead,
    loadIcon: async (url) => iconOf(url), iconCache: new Map(),
    onDrops: (found, fight) => {
      state = { ...state, lastFight: fight };
      drops.push(...found.map((d) => ({ name: d.legend.name, mine: d.mine })));
    },
  });
  let at = 1000;
  const see = async (...screens: string[]) => { for (const s of screens) await t.feed(s, engine, (at += 1500)); };
  return { t, see, drops, state: () => state };
}

describe('Songes, parcours complet du suivi sur les vraies captures', () => {
  it('les 3 vrais combats à la suite : aucun drop de légende', async () => {
    const s = songes();
    await s.see('decor', 'decor', 'obs', 'obs', 'decor', 'decor', 'win1', 'win1', 'decor', 'decor', 'win2', 'win2', 'win2');
    expect(s.drops).toEqual([]);
    expect(s.t.snapshot().combat).toBe('aucune légende');
  }, 60_000);

  it('positif synthétique : mon drop une seule fois sur 6 captures, puis pas de recomptage après rechargement', async () => {
    const s = songes();
    await s.see('decor', 'synth', 'synth', 'synth', 'synth', 'synth', 'synth');
    expect(s.drops).toEqual([{ name: 'Légende de Brumaire', mine: true }]);
    expect(s.state().lastFight).toMatch(/^03:51 20 \|/);
    expect(s.t.snapshot().combat).toBe('Légende de Brumaire (Tyrana)');
    // fenêtre fermée puis rouverte : même combat
    await s.see('decor', 'decor', 'synth', 'synth');
    expect(s.drops).toHaveLength(1);
    // source rechargée : l'empreinte est gardée dans l'état des Songes
    const g = songes({ lastFight: s.state().lastFight });
    await g.see('decor', 'synth', 'synth', 'synth');
    expect(g.drops).toEqual([]);
  }, 60_000);

  it('Drops auto décoché : rien', async () => {
    const s = songes({ autoDrop: false });
    await s.see('decor', 'synth', 'synth', 'synth');
    expect(s.drops).toEqual([]);
  }, 60_000);
});

// ---------- capture OBS plein écran : chaque légende à la taille réelle du jeu ----------

/** Case Butin de la ligne de Tyrana dans obs-plein-ecran.png (1919 × 1076, fenêtre à l'échelle du jeu en 1080p). */
const OBS_CELL: Box = { x0: 1200, y0: 246, x1: 1500, y1: 296 };
const [OBS_FRAG] = findIcons(full, OBS_CELL, 40);

/** La capture OBS avec le Fragment effacé et `icon` collée à la même taille que lui (la taille d'une icône en jeu). */
function obsWithLegend(icon: Img): Img {
  const size = Math.round(Math.max(OBS_FRAG.x1 - OBS_FRAG.x0, OBS_FRAG.y1 - OBS_FRAG.y0));
  const data = new Uint8ClampedArray(full.data);
  const bg = background(full, OBS_CELL);
  for (let y = OBS_FRAG.y0 - 3; y < OBS_FRAG.y1 + 3; y++) for (let x = OBS_FRAG.x0 - 3; x < OBS_FRAG.x1 + 3; x++) data.set(bg, (y * full.width + x) * 4);
  const small = downscale(icon, size);
  const ox = Math.round((OBS_FRAG.x0 + OBS_FRAG.x1 - size) / 2), oy = Math.round((OBS_FRAG.y0 + OBS_FRAG.y1 - size) / 2);
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    const s = (y * size + x) * 4, o = ((oy + y) * full.width + ox + x) * 4, a = small.data[s + 3] / 255;
    for (let c = 0; c < 3; c++) data[o + c] = small.data[s + c] * a + data[o + c] * (1 - a);
  }
  return { width: full.width, height: full.height, data };
}

describe('capture OBS plein écran, rien de cadré : chaque vraie légende dans le butin de Tyrana', () => {
  it('le Fragment de la capture est bien trouvé (repère de taille)', () => {
    expect(OBS_FRAG).toBeTruthy();
    expect(OBS_FRAG.x1 - OBS_FRAG.x0).toBeGreaterThan(20);
  });

  it('les 30 légendes : chacune reconnue comme elle-même, mon drop (Tyrana), lecture complète sur toute la capture', async () => {
    const results: string[] = [];
    for (const target of ITEMS.filter((i) => i.isLegend)) {
      const r = await readCombat(obsWithLegend(iconOf(target.legend.img)), REFS, ['Tyrana'], ocr, OPTS);
      const drops = r ? dropsOf(r, ['Tyrana']) : [];
      results.push(`${target.name}: ${drops.map((d) => `${d.legend.name}/${d.mine ? 'moi' : 'groupe'}`).join(',') || 'RIEN'} (${r?.loot[0]?.score.toFixed(3) ?? '-'})`);
      expect(drops.map((d) => [d.legend.name, d.mine]), target.name).toEqual([[target.name, true]]);
    }
    console.log(results.join('\n'));
  }, 120_000);
});

describe('VRAI drop de légende : Légende de Rykke Errel chez Elenttari (équipe de 4, thème bleu nuit)', () => {
  it('lecture : 4 gagnants, durée « 02:31 2 », la légende chez Elenttari, rien d\'autre comme légende', async () => {
    const r = (await readCombat(equipe, REFS, ['Elenttari'], ocr, OPTS))!;
    expect(r).not.toBeNull();
    expect(r.rows).toHaveLength(4);
    expect(r.key).toMatch(/^02:31 2 \|/);
    const drops = dropsOf(r, ['Elenttari']);
    expect(drops.map((d) => [d.legend.name, d.mine])).toEqual([['Légende de Rykke Errel', true]]);
    // les nuages sont des Reflets oniriques (dans la liste DofusDB, mais jamais un drop de légende)
    expect(r.loot.filter((l) => l.item.name === 'Reflet onirique')).toHaveLength(4);
  }, 60_000);

  it('suivi complet : Elenttari est un de mes persos → mon drop (grande apparition), une seule fois', async () => {
    const s = songes({}, ['Ne-oxx', 'Shibukkai', 'Cheops', 'Elenttari']);
    await s.see('decor', 'equipe', 'equipe', 'equipe', 'equipe', 'decor', 'decor', 'equipe', 'equipe');
    expect(s.drops).toEqual([{ name: 'Légende de Rykke Errel', mine: true }]);
  }, 60_000);

  it("suivi complet : Elenttari n'est pas à moi → drop du groupe (reflet), pas compté pour moi", async () => {
    const s = songes({}, ['Ne-oxx']);
    await s.see('decor', 'equipe', 'equipe');
    expect(s.drops).toEqual([{ name: 'Légende de Rykke Errel', mine: false }]);
  }, 60_000);

  it('Drops auto décoché : rien, même avec un vrai drop', async () => {
    const s = songes({ autoDrop: false }, ['Elenttari']);
    await s.see('decor', 'equipe', 'equipe');
    expect(s.drops).toEqual([]);
  }, 60_000);
});
