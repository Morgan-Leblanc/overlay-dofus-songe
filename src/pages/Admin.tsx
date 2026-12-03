import { useCallback, useEffect, useState } from 'react';
import { ApiError, fetchModeration, moderate, type Design, type Moderation } from '../lib/api';
import { Layout } from '../site/Layout';
import './admin.css';

const ADMIN_STORAGE = 'songes-admin';
type Action = 'approve' | 'reject' | 'remove';

function ModCard({ design, actions, onAction }: { design: Design; actions: [string, Action, string?][]; onAction: (id: string, a: Action) => Promise<void> }) {
  const [busy, setBusy] = useState(false);
  return (
    <div className="card">
      <img src={design.back} alt="" />
      {design.front && <img src={design.front} alt="" />}
      <b>{design.name}</b>
      <span className="kind">{design.kind === 'forge' ? 'Forgemagie' : 'Songes Infinis'}{design.style ? ', avec police et couleurs' : ''}</span>
      <span>par {design.author}</span>
      <div className="row">
        {actions.map(([label, action, cls]) => (
          <button key={action} className={cls} disabled={busy} onClick={async () => { setBusy(true); await onAction(design.id, action); setBusy(false); }}>{label}</button>
        ))}
      </div>
    </div>
  );
}

/**
 * Modération de la galerie. Ouverte par la session d'un compte administrateur,
 * ou par la clé de secours (gardée pour la durée de l'onglet).
 */
export function Admin() {
  const [key, setKey] = useState(() => sessionStorage.getItem(ADMIN_STORAGE) || '');
  const [state, setState] = useState('');
  const [data, setData] = useState<Moderation | null>(null);

  const load = useCallback(async (admin: string) => {
    setState('Chargement…');
    try {
      const d = await fetchModeration(admin);
      if (admin) sessionStorage.setItem(ADMIN_STORAGE, admin);
      setData(d);
      setState(`${d.pending.length} en attente, ${d.published.length} publié(s). Un design retiré disparaît de la galerie en 2 minutes environ.`);
    } catch (e) {
      setState((e instanceof ApiError && e.message) || 'Stockage indisponible.');
    }
  }, []);

  useEffect(() => { void load(sessionStorage.getItem(ADMIN_STORAGE) || ''); }, [load]);

  const act = async (id: string, action: Action) => {
    const admin = key.trim();
    await moderate(admin, id, action).catch(() => {});
    await load(admin);
  };

  return (
    <Layout page="admin">
      <h1>Modération de la galerie</h1>
      <p className="muted">Réservée aux comptes administrateurs : connecte-toi sur <a href="/reglages">Mon overlay</a>, la page s'ouvre toute seule.</p>
      <details>
        <summary>Ouvrir avec la clé de secours</summary>
        <p>
          <input type="password" style={{ width: 300 }} placeholder="Clé d'administration" aria-label="Clé d'administration" autoComplete="off"
            value={key} onChange={(e) => setKey(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter') void load(key.trim()); }} />{' '}
          <button style={{ flex: 'none' }} onClick={() => void load(key.trim())}>Ouvrir</button>
        </p>
      </details>
      <p className="muted" role="status">{state}</p>
      <h2>En attente de validation</h2>
      <div className="grid">
        {data?.pending.map((d) => <ModCard key={d.id} design={d} onAction={act} actions={[['Publier', 'approve'], ['Refuser', 'reject', 'no']]} />)}
      </div>
      <h2>Publiés</h2>
      <div className="grid">
        {data?.published.map((d) => <ModCard key={d.id} design={d} onAction={act} actions={[['Retirer de la galerie', 'remove', 'no']]} />)}
      </div>
    </Layout>
  );
}
