import { useEffect, useState } from 'react';
import { fetchImages, type Images } from '../../lib/api';
import { Layout } from '../../site/Layout';
import { useSession } from './useSession';
import { AccountCards, CharsForm, FarmObsLink, ForgeObsLink, LoginMessage, MultiHint, MultiObsLink, ObsLink, ProviderButtons, PublishForm } from './sections';
import { Atelier } from './Atelier';
import { MultiAtelier } from './MultiAtelier';
import { MultiBackdrop } from './MultiBackdrop';
import '../reglages.css';
import '../forgemagie.css';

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
      (d) => { if (alive) setImages({ back: d.back, front: d.front, forgeBack: d.forgeBack ?? null, forgeFront: d.forgeFront ?? null, chars: d.chars || [], styles: d.styles, multi: d.multi }); },
      () => { if (alive) setError('Stockage des images indisponible pour le moment.'); },
    );
    return () => { alive = false; };
  }, [key]);
  const patch = (p: Partial<Images>) => setImages((i) => ({ ...i, ...p }));
  return { images, error, patch };
}

/** Les overlays réglables sur cette page (onglets), avec la même clé personnelle. */
type Kind = 'songes' | 'forge' | 'multi' | 'farm';
const KINDS: [Kind, string][] = [['songes', 'Songes Infinis'], ['forge', 'Forgemagie'], ['multi', 'Multi'], ['farm', 'Farm']];
const TITLES: Record<Kind, [string, string]> = {
  songes: ['Mon overlay Songes Infinis', 'Crée ton adresse personnelle pour OBS et ajoute tes propres images autour du compteur.'],
  forge: ['Mon overlay Forgemagie', 'Crée ton adresse personnelle pour OBS et ajoute tes propres images autour de la carte.'],
  multi: ['Mon overlay multi', 'Les Songes, la forgemagie et le farm dans une seule source OBS : il montre ce que tu fais en jeu.'],
  farm: ['Mon overlay Farm', 'Les ressources et consommables que tu farmes, comptés en lisant le chat du jeu, avec un objectif pour chacun.'],
};
const kindFromUrl = (): Kind => {
  const o = new URLSearchParams(location.search).get('o');
  return o === 'forge' || o === 'multi' || o === 'farm' ? o : 'songes';
};

export function Reglages() {
  const session = useSession();
  const [kind, setKind] = useState<Kind>(kindFromUrl);
  // chaque overlay se crée dans son propre design : parchemin pour la forgemagie, nuit astrale pour les Songes
  useEffect(() => {
    document.documentElement.classList.toggle('theme-forge', kind === 'forge');
    document.documentElement.classList.toggle('theme-songes', kind === 'songes');
    document.documentElement.classList.toggle('theme-multi', kind === 'multi');
    document.documentElement.classList.toggle('theme-farm', kind === 'farm');
  }, [kind]);
  const choose = (k: Kind) => {
    setKind(k);
    const q = new URLSearchParams(location.search);
    if (k === 'songes') q.delete('o'); else q.set('o', k);
    history.replaceState(null, '', '/reglages' + (q.toString() ? '?' + q.toString() : ''));
  };
  const { key, user, providers } = session;
  const { images, error, patch } = useImages(key);
  const [loginMsg] = useState(() => LOGIN_ERRORS[new URLSearchParams(location.search).get('login') || ''] || '');
  const anyProvider = !!(providers.discord || providers.google);

  return (
    <Layout page={kind === 'forge' ? 'forge-reglages' : kind === 'multi' ? 'multi-reglages' : kind === 'farm' ? 'farm-reglages' : 'reglages'} narrow={!key}>
      {kind === 'multi' && <MultiBackdrop />}
      <h1>{TITLES[kind][0]}</h1>
      <p className="muted">{TITLES[kind][1]}</p>
      <div className="kinds" role="tablist" aria-label="Overlay">
        {KINDS.map(([k, label]) => (
          <button key={k} type="button" role="tab" aria-selected={kind === k} className={kind === k ? undefined : 'ghost'} onClick={() => choose(k)}>{label}</button>
        ))}
      </div>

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

      {key && kind === 'multi' && (
        <div key={key + '-multi'}>
          {images.multi === false ? (
            <div className="card"><p>L'overlay multi n'est pas inclus avec ton overlay pour le moment.</p></div>
          ) : (
            <>
              <h2>1. Mon overlay multi</h2>
              <p className="muted">Quand il bascule, et l'apparence de chacun des trois overlays. L'aperçu à droite est ton overlay multi, en direct.</p>
              <MultiAtelier myKey={key} images={images} error={error} onImages={patch} />
              <div className="reg-rest">
                <h2>2. Mon lien pour OBS</h2>
                <MultiObsLink myKey={key} />
                <h2>3. Garder ou retrouver ma clé</h2>
                <AccountCards myKey={key} user={user} providers={providers} loginMsg={loginMsg} onForget={() => void session.forget()} overlay="multi" />
              </div>
            </>
          )}
        </div>
      )}

      {key && kind === 'farm' && (
        <div key={key + '-farm'}>
          <h2>1. Mon atelier</h2>
          <p className="muted">Thème, police, couleurs, disposition et ce qui s'affiche. Les items suivis et leurs compteurs se règlent dans OBS (clic sur la carte depuis « Interagir », ou le dock).</p>
          <Atelier kind="farm" myKey={key} images={images} error={error} onImages={patch} />
          <div className="reg-rest">
            <h2>2. Mon lien pour OBS</h2>
            <FarmObsLink myKey={key} />
            <h2>3. Garder ou retrouver ma clé</h2>
            <AccountCards myKey={key} user={user} providers={providers} loginMsg={loginMsg} onForget={() => void session.forget()} overlay="farm" />
          </div>
        </div>
      )}

      {key && kind === 'forge' && (
        <div key={key + '-forge'}>
          <h2>1. Mon atelier</h2>
          <p className="muted">Tes images, la police, les couleurs et ce qui s'affiche. L'aperçu à droite est ton overlay, en direct.</p>
          <Atelier kind="forge" myKey={key} images={images} error={error} onImages={patch} />

          <div className="reg-rest">
          <h2>2. Mon lien pour OBS</h2>
          <ForgeObsLink myKey={key} hasImage={!!images.forgeBack} />
          <MultiHint />

          <h2>3. Galerie des designs</h2>
          <PublishForm myKey={key} kind="forge" />

          <h2>4. Garder ou retrouver ma clé</h2>
          <AccountCards myKey={key} user={user} providers={providers} loginMsg={loginMsg} onForget={() => void session.forget()} overlay="forge" />
          </div>
        </div>
      )}

      {key && kind === 'songes' && (
        <div key={key}>
          <div className="reg-rest">
          <h2>1. Mes personnages</h2>
          <div className="card">
            <p>Les pseudos de tes personnages en Songes, séparés par des virgules. Ils servent à ne compter que tes légendes dans l'écran de fin de combat.</p>
            <CharsForm myKey={key} chars={images.chars} onSaved={(chars) => patch({ chars })} />
          </div>

          </div>
          <h2>2. Mon atelier</h2>
          <p className="muted">Tes images, la police, les couleurs et ce qui s'affiche. L'aperçu à droite est ton overlay, en direct.</p>
          <Atelier kind="songes" myKey={key} images={images} error={error} onImages={patch} />

          <div className="reg-rest">
          <h2>3. Mon lien pour OBS</h2>
          <ObsLink myKey={key} hasChars={images.chars.length > 0} hasImage={!!images.back} />
          <MultiHint />

          <h2>4. Galerie des designs</h2>
          <PublishForm myKey={key} />

          <h2>5. Garder ou retrouver ma clé</h2>
          <AccountCards myKey={key} user={user} providers={providers} loginMsg={loginMsg} onForget={() => void session.forget()} />
          </div>
        </div>
      )}
    </Layout>
  );
}
