import { useEffect, useState } from 'react';
import { fetchMe, linkKey, logout, type Me, type User } from '../../lib/api';
import { isValidKey, newKey, storeKey, storedKey } from '../../lib/overlayKey';

export interface Session {
  loading: boolean;
  /** Clé de l'overlay affiché sur cette page (null : pas encore d'overlay). */
  key: string | null;
  user: User | null;
  providers: Me['providers'];
  create: () => void;
  forget: () => Promise<void>;
}

/** Clé de départ : celle de l'adresse (?k=), sinon celle gardée dans le navigateur. */
function startKey(): string | null {
  const k = new URLSearchParams(location.search).get('k');
  return isValidKey(k) ? k : storedKey();
}

/**
 * Qui est là et quel overlay afficher. Connecté, c'est le compte qui décide de la clé ;
 * un overlay déjà créé sur ce navigateur est alors rattaché au compte.
 */
export function useSession(): Session {
  const [loading, setLoading] = useState(true);
  const [key, setKey] = useState<string | null>(null);
  const [user, setUser] = useState<User | null>(null);
  const [providers, setProviders] = useState<Me['providers']>({});

  useEffect(() => {
    let alive = true;
    (async () => {
      let k = startKey();
      try {
        const me = await fetchMe();
        if (!alive) return;
        setProviders(me.providers || {});
        setUser(me.user);
        if (me.user) {
          if (!me.user.linked && k && k !== me.user.key) {
            k = await linkKey(k).then(() => k, () => me.user!.key);
          } else k = me.user.key;
        }
      } catch { /* API injoignable : on garde la clé locale */ }
      if (!alive) return;
      setKey(k);
      setLoading(false);
    })();
    return () => { alive = false; };
  }, []);

  // la clé est gardée dans le navigateur et dans l'adresse (pour la mettre en favori)
  useEffect(() => {
    if (loading) return;
    if (!key) return;
    storeKey(key);
    const q = new URLSearchParams(location.search);
    if (q.get('k') !== key) { q.set('k', key); history.replaceState(null, '', '/reglages?' + q.toString()); }
  }, [key, loading]);

  return {
    loading, key, user, providers,
    create: () => setKey(newKey()),
    forget: async () => {
      if (user) { await logout().catch(() => {}); setUser(null); }
      storeKey(null);
      history.replaceState(null, '', '/reglages');
      setKey(null);
    },
  };
}
