import { useEffect, useState } from 'react';

interface Props {
  chars: string[];
  onSave: (chars: string[]) => Promise<void>;
}

/** Mes persos, depuis le panneau d'OBS : renommer, retirer, ajouter. Enregistré sur ma clé, comme sur la page Mon overlay. */
export function CharsEditor({ chars, onSave }: Props) {
  const [list, setList] = useState(chars);
  const [add, setAdd] = useState('');
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  useEffect(() => { setList(chars); }, [chars]);

  const save = async (next: string[]) => {
    const clean = next.map((c) => c.trim()).filter(Boolean);
    setList(clean);
    try {
      await onSave(clean);
      setMsg({ ok: true, text: 'Persos enregistrés.' });
    } catch (e) {
      setMsg({ ok: false, text: e instanceof Error && e.message ? e.message : 'Enregistrement impossible.' });
      setList(chars);
    }
  };
  const changed = (i: number, v: string) => setList((l) => l.map((c, j) => (j === i ? v : c)));

  return (
    <div className="row" style={{ alignItems: 'start' }}>
      <label htmlFor="f-addChar">Mes persos</label>
      <div>
        <div className="chars-list" data-testid="chars">
          {list.length === 0 && <span className="hint">Aucun perso pour l'instant.</span>}
          {list.map((c, i) => (
            <span className="char" key={i}>
              <input aria-label={'Perso ' + (i + 1)} value={c} maxLength={25} onChange={(e) => changed(i, e.target.value)}
                onBlur={() => { if (list.join() !== chars.join()) void save(list); }}
                onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); (e.target as HTMLInputElement).blur(); } }} />
              <button type="button" aria-label={'Retirer ' + c} title="Retirer" onClick={() => void save(list.filter((_, j) => j !== i))}>✕</button>
            </span>
          ))}
        </div>
        <div className="two" style={{ marginTop: 6 }}>
          <input id="f-addChar" placeholder="Nom du perso" maxLength={25} value={add} onChange={(e) => setAdd(e.target.value)}
            onKeyDown={(e) => { if (e.key === 'Enter' && add.trim()) { e.preventDefault(); void save([...list, add]); setAdd(''); } }} />
          <button type="button" disabled={!add.trim() || list.length >= 8} style={{ flex: 'none' }}
            onClick={() => { void save([...list, add]); setAdd(''); }}>Ajouter</button>
        </div>
        {msg && <div className="hint" role="status" style={{ color: msg.ok ? '#7dffa8' : '#ffb37a' }}>{msg.text}</div>}
      </div>
    </div>
  );
}
