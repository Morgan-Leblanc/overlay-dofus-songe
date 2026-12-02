import { useEffect, useState } from 'react';
import { fetchImages, type Images } from '../../lib/api';
import { Layout } from '../../site/Layout';
import { useSession } from './useSession';
import { AccountCards, CharsForm, ImageSlot, LoginMessage, ObsLink, ProviderButtons, PublishForm } from './sections';
import '../reglages.css';

const LOGIN_ERRORS: Record<string, string> = {
  annule: 'Connexion annulée.',
  echec: 'La connexion a échoué, réessaie.',
  indisponible: "Ce mode de connexion n'est pas encore configuré.",
};

/** Images et pseudos de l'overlay ; `error` si le stockage ne répond pas. */
function useImages(key: string | null) {
  const [images, setImages] = useState<Images>({ back: null, front: null, chars: [] });
  const [error, setError] = useState('');
  useEffect(() => {
    if (!key) return;
    let alive = true;
    setImages({ back: null, front: null, chars: [] });
    setError('');
    fetchImages(key).then(
      (d) => { if (alive) setImages({ back: d.back, front: d.front, chars: d.chars || [] }); },
      () => { if (alive) setError('Stockage des images indisponible pour le moment.'); },
    );
    return () => { alive = false; };
  }, [key]);
  const patch = (p: Partial<Images>) => setImages((i) => ({ ...i, ...p }));
  return { images, error, patch };
}

export function Reglages() {
  const session = useSession();
  const { key, user, providers } = session;
  const { images, error, patch } = useImages(key);
  const [loginMsg] = useState(() => LOGIN_ERRORS[new URLSearchParams(location.search).get('login') || ''] || '');
  const anyProvider = !!(providers.discord || providers.google);

  return (
    <Layout page="reglages" narrow>
      <h1>Mon overlay Songes Infinis</h1>
      <p className="muted">Crée ton adresse personnelle pour OBS et ajoute tes propres images autour du compteur.</p>

      {!session.loading && !key && (
        <>
          <div className="card">
            <p>Tu n'as pas encore d'adresse personnelle sur ce navigateur.</p>
            <button onClick={session.create}>Créer mon overlay</button>
            <p className="muted">Une clé secrète est créée dans ton adresse. Garde-la pour toi, elle permet de changer tes images.</p>
          </div>
          {anyProvider && (
            <div>
              <h2>J'ai déjà un compte</h2>
              <div className="card">
                <p>Connecte-toi pour retrouver ton overlay et tes images.</p>
                <ProviderButtons providers={providers} />
                <LoginMessage text={loginMsg} />
              </div>
            </div>
          )}
        </>
      )}

      {key && (
        <div key={key}>
          <h2>1. Mes personnages</h2>
          <div className="card">
            <p>Les pseudos de tes personnages en Songes, séparés par des virgules. Ils servent à ne compter que tes légendes dans l'écran de fin de combat.</p>
            <CharsForm myKey={key} chars={images.chars} onSaved={(chars) => patch({ chars })} />
          </div>

          <h2>2. Mes images</h2>
          <ImageSlot myKey={key} slot="back" url={images.back} error={error} onChange={(back) => patch({ back })}
            title="Image derrière le compteur"
            hint="Elle dépasse au-dessus et sur les côtés. PNG transparent conseillé, large (1300 px ou plus), 4 Mo max." />
          <ImageSlot myKey={key} slot="front" url={images.front} error={error} onChange={(front) => patch({ front })}
            title="Image par-dessus le bord (optionnel)"
            hint="Même taille et même cadrage que la première : seules les parties qui doivent passer devant le compteur (des griffes, par exemple), le reste transparent." />
          <p className="muted">Dans OBS, l'overlay prend la nouvelle image en une minute environ (ou tout de suite avec clic droit sur la source &gt; Actualiser).<br />
            N'envoie que des images que tu as le droit d'utiliser.</p>

          <h2>3. Mon lien pour OBS</h2>
          <ObsLink myKey={key} hasChars={images.chars.length > 0} hasImage={!!images.back} />

          <h2>4. Galerie des designs</h2>
          <PublishForm myKey={key} />

          <h2>5. Garder ou retrouver ma clé</h2>
          <AccountCards myKey={key} user={user} providers={providers} loginMsg={loginMsg} onForget={() => void session.forget()} />
        </div>
      )}
    </Layout>
  );
}
