import { useState } from 'react';
import { useItemSearch } from '../hooks';
import { MIN_QUERY, slugQuery, type CategoryFilter, type ItemInfo } from '../dofusdb';

const FILTERS: [CategoryFilter, string][] = [['res', 'Ressources'], ['cons', 'Consommables'], ['all', 'Tous']];

interface Props {
  /** Identifiants déjà suivis (grisés dans la liste). */
  taken: number[];
  full: boolean;
  onPick: (item: ItemInfo) => void;
}

/** Recherche d'un item DofusDB à suivre : filtre, nom, puis clic sur un résultat. */
export function ItemPicker({ taken, full, onPick }: Props) {
  const [q, setQ] = useState('');
  const [cat, setCat] = useState<CategoryFilter>('res');
  const { items, loading, error } = useItemSearch(q, cat);
  const short = slugQuery(q).length < MIN_QUERY;
  return (
    <div className="picker" data-testid="item-picker">
      <div className="chips-row" role="radiogroup" aria-label="Type d'item">
        {FILTERS.map(([c, label]) => (
          <button key={c} type="button" role="radio" aria-checked={cat === c} className={cat === c ? 'on' : undefined} onClick={() => setCat(c)}>{label}</button>
        ))}
      </div>
      <input type="search" aria-label="Chercher un item" placeholder={full ? 'Liste pleine (8 items)' : 'Chercher : Blé, Frêne, Potion…'} disabled={full}
        value={q} onChange={(e) => setQ(e.target.value)} autoComplete="off" spellCheck={false} />
      {!short && (
        <ul className="results" role="listbox" aria-label="Résultats DofusDB" aria-busy={loading}>
          {error && <li className="hint err">{error}</li>}
          {!error && loading && !items.length && <li className="hint">Recherche dans DofusDB…</li>}
          {!error && !loading && !items.length && <li className="hint">Aucun item trouvé.</li>}
          {items.slice(0, 20).map((it) => {
            const off = taken.includes(it.id) || full;
            return (
              <li key={it.id} role="option" aria-selected={false} aria-disabled={off} className={off ? 'off' : undefined}
                onClick={() => { if (!off) { onPick(it); setQ(''); } }}>
                <img src={it.img} alt="" loading="lazy" />
                <span className="n">{it.name}</span>
                <span className="lv">niv. {it.level}</span>
                <span className="k">{it.cat === 'res' ? 'Ressource' : 'Consommable'}</span>
              </li>
            );
          })}
        </ul>
      )}
      <p className="hint">Données <a href="https://dofusdb.fr" target="_blank" rel="noreferrer">DofusDB</a>.</p>
    </div>
  );
}
