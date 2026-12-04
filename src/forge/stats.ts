// Les caractéristiques d'équipement, et la reconnaissance de leur nom malgré les erreurs de lecture.

export interface StatDef {
  name: string;
  /** Affiché « 2% Dommages distance » plutôt que « 2 ». */
  pct?: boolean;
  /** Seuil à partir duquel un exo de cette caractéristique compte (PA, PM, PO, % dommages distance / sorts). */
  exoFrom?: number;
  /** Nom court affiché dans l'annonce d'un exo. */
  short?: string;
}

const ELEMENTS = ['Neutre', 'Terre', 'Feu', 'Eau', 'Air'];

export const STATS: StatDef[] = [
  { name: 'Vitalité' }, { name: 'Sagesse' }, { name: 'Force' }, { name: 'Intelligence' }, { name: 'Chance' },
  { name: 'Agilité' }, { name: 'Puissance' }, { name: 'Initiative' }, { name: 'Prospection' }, { name: 'Pods' },
  { name: 'PA', exoFrom: 1, short: 'PA' }, { name: 'PM', exoFrom: 1, short: 'PM' }, { name: 'Portée', exoFrom: 1, short: 'PO' },
  { name: 'Invocation' }, { name: 'Critique', pct: true }, { name: 'Soins' }, { name: 'Dommages' },
  ...ELEMENTS.map((e) => ({ name: 'Dommages ' + e })),
  { name: 'Dommages Critiques' }, { name: 'Dommages Poussée' }, { name: 'Dommages Pièges' }, { name: 'Puissance Pièges' },
  { name: 'Renvoie dommages' }, { name: 'Tacle' }, { name: 'Fuite' },
  { name: 'Retrait PA' }, { name: 'Retrait PM' }, { name: 'Esquive PA' }, { name: 'Esquive PM' },
  ...ELEMENTS.map((e) => ({ name: 'Résistance ' + e })),
  ...ELEMENTS.map((e) => ({ name: 'Résistance ' + e, pct: true })),
  { name: 'Résistance Critiques' }, { name: 'Résistance Poussée' },
  { name: 'Dommages distance', pct: true, exoFrom: 2, short: '% Dommages distance' },
  { name: 'Dommages aux sorts', pct: true, exoFrom: 2, short: '% Dommages aux sorts' },
  { name: 'Dommages mêlée', pct: true }, { name: "Dommages d'armes", pct: true },
  { name: 'Résistance distance', pct: true }, { name: 'Résistance mêlée', pct: true },
];

/** Minuscules, sans accents ni ponctuation : « Dommages d'Armes » → « dommages d armes ». */
export function fold(s: string) {
  return s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z]+/g, ' ').trim();
}

function distance(a: string, b: string) {
  const row = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    let prev = row[0];
    row[0] = i;
    for (let j = 1; j <= b.length; j++) {
      const cur = row[j];
      row[j] = Math.min(row[j] + 1, row[j - 1] + 1, prev + (a[i - 1] === b[j - 1] ? 0 : 1));
      prev = cur;
    }
  }
  return row[b.length];
}

/** Ressemblance entre 0 et 1 (1 : identiques). */
function similarity(a: string, b: string) {
  if (!a || !b) return 0;
  return 1 - distance(a, b) / Math.max(a.length, b.length);
}

/**
 * Retrouve la caractéristique d'un texte lu (« Dommoges Feu », « Vrtalite »…). Les mots parasites en fin de ligne
 * (bordure, badge « +1 ») sont essayés en moins. `pct` départage « 8 Résistance Feu » et « 8% Résistance Feu ».
 * Les noms de deux lettres (PA, PM) doivent être lus exactement : trop de mots y ressemblent.
 */
export function matchStat(raw: string, pct: boolean): StatDef | null {
  const words = fold(raw).split(' ').filter(Boolean);
  let best: StatDef | null = null, bestScore = 0, bestWords = 0;
  for (let n = Math.min(words.length, 4); n >= 1; n--) {
    const text = words.slice(0, n).join(' ');
    for (const s of STATS) {
      const target = fold(s.name);
      let score = target.length <= 2 ? (text === target ? 1 : 0) : similarity(text, target);
      if (!!s.pct !== pct) score -= 0.05;   // même nom, mais avec ou sans % : on préfère la bonne variante
      // un nom plus court ne gagne que nettement : « Dommages aux sorls » reste « Dommages aux sorts », pas « Dommages »
      const margin = best && n < bestWords ? 0.1 : 0;
      if (score > bestScore + margin) { bestScore = score; best = s; bestWords = n; }
    }
  }
  return bestScore >= 0.7 ? best : null;
}
