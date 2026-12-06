import { useState, type FormEvent } from 'react';
import { ApiError, deleteImage, publishDesign, saveChars, uploadImage, type Me, type OverlayKind, type Slot, type User } from '../../lib/api';
import { useCopy } from '../../site/useCopy';
import { ObsInstaller } from './ObsInstaller';

type Msg = { text: string; cls?: 'ok' | 'err' };
const MAX_IMAGE = 4 * 1024 * 1024;

export function ProviderButtons({ providers }: { providers: Me['providers'] }) {
  return (
    <div className="row">
      {providers.discord && <a className="btn" href="/api/auth/discord">Continuer avec Discord</a>}
      {providers.google && <a className="btn alt" href="/api/auth/google">Continuer avec Google</a>}
    </div>
  );
}

export function LoginMessage({ text }: { text: string }) {
  return <p className="msg loginMsg" role="status">{text}</p>;
}

/** Étape 1 : les pseudos des personnages (pour ne compter que les drops du joueur). */
export function CharsForm({ myKey, chars, onSaved }: { myKey: string; chars: string[]; onSaved: (c: string[]) => void }) {
  const [value, setValue] = useState<string | null>(null);
  const [msg, setMsg] = useState('');
  const submit = async (e: FormEvent) => {
    e.preventDefault();
    const typed = (value ?? chars.join(', ')).split(',').map((t) => t.trim()).filter(Boolean);
    try {
      const saved = (await saveChars(myKey, typed)).chars;
      setValue(null);
      onSaved(saved);
      setMsg(saved.length < typed.length ? 'Enregistré, sauf les pseudos non reconnus (lettres et tirets seulement, 8 au plus).' : saved.length ? 'Enregistré.' : 'Liste vidée.');
    } catch {
      setMsg('Enregistrement impossible, réessaie dans un instant.');
    }
  };
  return (
    <form className="acct" style={{ gridTemplateColumns: '1fr' }} onSubmit={submit}>
      <label>Pseudos
        <input maxLength={220} autoComplete="off" spellCheck={false} placeholder="Exemple : Monperso, Mon-autre-perso"
          value={value ?? chars.join(', ')} onChange={(e) => setValue(e.target.value)} />
      </label>
      <div className="row"><button type="submit">Enregistrer</button></div>
      <p className="msg" role="status">{msg}</p>
    </form>
  );
}

interface SlotProps {
  myKey: string;
  slot: Slot;
  title: string;
  hint: string;
  url: string | null;
  /** Erreur de chargement commune aux deux emplacements. */
  error?: string;
  onChange: (url: string | null) => void;
}

/** Étape 2 : une image (envoi, aperçu, retrait). */
export function ImageSlot({ myKey, slot, title, hint, url, error, onChange }: SlotProps) {
  const [msg, setMsg] = useState<Msg>({ text: '' });
  const shown = msg.text ? msg : error ? { text: error, cls: 'err' as const } : msg;

  const upload = async (file: File | undefined) => {
    if (!file) return;
    if (file.size > MAX_IMAGE) return setMsg({ text: 'Image trop lourde : 4 Mo maximum.', cls: 'err' });
    setMsg({ text: 'Envoi en cours…' });
    try {
      const d = await uploadImage(myKey, slot, file);
      onChange(d.url);
      setMsg({ text: 'Image enregistrée.', cls: 'ok' });
    } catch (e) {
      setMsg(e instanceof ApiError ? { text: e.message || 'Envoi refusé.', cls: 'err' } : { text: 'Envoi impossible. Réessaie dans un instant.', cls: 'err' });
    }
  };
  const remove = async () => {
    setMsg({ text: 'Suppression…' });
    try {
      await deleteImage(myKey, slot);
      onChange(null);
      setMsg({ text: 'Image retirée.', cls: 'ok' });
    } catch (e) {
      setMsg({ text: e instanceof ApiError ? 'Suppression refusée.' : 'Suppression impossible.', cls: 'err' });
    }
  };

  return (
    <div className="card slot" data-testid={'slot-' + slot}>
      <div className={'thumb' + (url ? ' has' : '')} style={url ? { backgroundImage: `url("${url}")` } : undefined}>aucune image</div>
      <div>
        <b>{title}</b>
        <div className="muted">{hint}</div>
        <div className="row">
          <label className="btn">Choisir une image
            <input type="file" accept="image/png,image/jpeg,image/webp" onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ''; void upload(f); }} />
          </label>
          <button className="danger" disabled={!url} onClick={remove}>Retirer</button>
        </div>
        <div className={'msg' + (shown.cls ? ' ' + shown.cls : '')}>{shown.text}</div>
      </div>
    </div>
  );
}

/** Étape 3 : le lien OBS, donné seulement une fois les personnages renseignés (l'image reste facultative). */
export function ObsLink({ myKey, hasChars, hasImage }: { myKey: string; hasChars: boolean; hasImage: boolean }) {
  const url = location.origin + '/overlay?k=' + myKey;
  const [label, copy] = useCopy("Copier l'adresse");
  return (
    <div className="card">
      <ul className="todo">
        <li className={hasChars ? 'ok' : undefined}>Pseudos de tes personnages enregistrés</li>
        <li className={hasImage ? 'ok' : undefined}>Image derrière le compteur <span className="muted">(facultatif)</span></li>
      </ul>
      {hasChars ? (
        <div>
          Dans OBS : source <b>Navigateur</b>, largeur <b>580</b>, hauteur <b>1000</b>, avec cette adresse :
          <span className="url" data-testid="obs-url">{url}</span>
          <div className="row"><button onClick={() => copy(url)}>{label}</button><a className="btn ghost" href="/aide">Activer le suivi automatique</a></div>
          <p className="muted">Cette adresse est personnelle : qui l'a peut afficher ton compteur. Ne la montre pas à l'antenne.</p>
          <ObsInstaller name="Overlay - Songes Infinis" url={url} />
        </div>
      ) : (
        <div className="muted">Enregistre au moins un personnage à l'étape 1 : ton lien apparaît ici.</div>
      )}
    </div>
  );
}

/** Overlay double : une seule source OBS qui montre les Songes ou la forge selon ce que lit la capture. */
export function MultiObsLink({ myKey }: { myKey: string }) {
  const url = location.origin + '/multi?k=' + myKey;
  const [label, copy] = useCopy("Copier l'adresse double");
  return (
    <div className="card">
      <p style={{ marginTop: 0 }}>Dans OBS : <b>une seule</b> source <b>Navigateur</b>, largeur <b>580</b>, hauteur <b>1000</b>, à la place des sources Songes et Forgemagie.</p>
      <span className="url" data-testid="multi-obs-url">{url}</span>
      <div className="row"><button onClick={() => copy(url)}>{label}</button><a className="btn ghost" href="/aide#multi">Comment ça bascule</a></div>
      <ObsInstaller name="Overlay - Multi" url={url} />
    </div>
  );
}

/** Sous le lien OBS d'un overlay : l'overlay multi, pour qui fait les deux. */
export function MultiHint() {
  return <p className="muted">Tu fais les Songes et la forgemagie ? <a href="/reglages?o=multi">L'overlay multi</a> les met dans une seule source.</p>;
}

/** Forgemagie : le lien OBS de l'overlay, avec la même clé que le compteur. */
export function ForgeObsLink({ myKey, hasImage }: { myKey: string; hasImage: boolean }) {
  const url = location.origin + '/forge?k=' + myKey;
  const [label, copy] = useCopy("Copier l'adresse");
  return (
    <div className="card">
      <ul className="todo">
        <li className={hasImage ? 'ok' : undefined}>Image derrière la carte <span className="muted">(facultatif)</span></li>
      </ul>
      Dans OBS : source <b>Navigateur</b>, largeur <b>580</b>, hauteur <b>1000</b>, avec cette adresse :
      <span className="url" data-testid="forge-obs-url">{url}</span>
      <div className="row"><button onClick={() => copy(url)}>{label}</button><a className="btn ghost" href="/aide#forge">Brancher le suivi automatique</a></div>
      <p className="muted">Cette adresse est personnelle : qui l'a peut afficher ton overlay. Ne la montre pas à l'antenne.</p>
      <ObsInstaller name="Overlay - Forgemagie" url={url} />
    </div>
  );
}

/** Overlay Farm : le lien de la source, et celui d'un dock de contrôle (mêmes compteurs, dans OBS). */
export function FarmObsLink({ myKey }: { myKey: string }) {
  const url = location.origin + '/farm?k=' + myKey;
  const dock = url + '&dock=1';
  const [label, copy] = useCopy("Copier l'adresse");
  const [dockLabel, copyDock] = useCopy("Copier l'adresse du dock");
  return (
    <div className="card">
      Dans OBS : source <b>Navigateur</b>, largeur <b>580</b>, hauteur <b>1000</b>, avec cette adresse :
      <span className="url" data-testid="farm-obs-url">{url}</span>
      <div className="row"><button onClick={() => copy(url)}>{label}</button><a className="btn ghost" href="/aide#farm">Choisir les items et cadrer le chat</a></div>
      <ObsInstaller name="Overlay - Farm" url={url} />
      <p className="muted">Facultatif : pour régler tes compteurs sans passer par « Interagir », ajoute un dock dans OBS
        (<b>Docks &gt; Docks de navigateur personnalisés</b>) avec cette adresse. Il partage les compteurs avec la source.</p>
      <span className="url" data-testid="farm-dock-url">{dock}</span>
      <div className="row"><button className="ghost" onClick={() => copyDock(dock)}>{dockLabel}</button></div>
      <p className="muted">Ces adresses sont personnelles : ne les montre pas à l'antenne.</p>
    </div>
  );
}

/** Proposer ses images (et l'apparence de son atelier) à la galerie de l'overlay. */
export function PublishForm({ myKey, kind = 'songes' }: { myKey: string; kind?: OverlayKind }) {
  const [name, setName] = useState('');
  const [author, setAuthor] = useState('');
  const [msg, setMsg] = useState<Msg>({ text: '' });
  const publish = async () => {
    setMsg({ text: 'Envoi…' });
    try {
      await publishDesign(myKey, name, author, kind);
      setMsg({ text: 'Design proposé. Il apparaîtra dans la galerie après validation.', cls: 'ok' });
    } catch (e) {
      setMsg({ text: e instanceof ApiError ? e.message || 'Envoi refusé.' : 'Envoi impossible. Réessaie dans un instant.', cls: 'err' });
    }
  };
  return (
    <div className="card">
      <a className="btn" href={kind === 'forge' ? '/galerie?o=forge' : '/galerie'}>Voir les designs de la communauté</a>
      <p style={{ margin: '14px 0 6px' }}><b>Proposer mon design</b></p>
      <div className="muted">Tes images actuelles, avec la police et les couleurs de ton atelier, sont proposées à la galerie. Elles apparaissent après validation par l'administrateur.</div>
      <div className="row">
        <input maxLength={40} placeholder="Nom du design" aria-label="Nom du design" style={{ flex: 2, minWidth: 180 }} value={name} onChange={(e) => setName(e.target.value)} />
        <input maxLength={24} placeholder="Ton pseudo" aria-label="Ton pseudo" style={{ flex: 1, minWidth: 120 }} value={author} onChange={(e) => setAuthor(e.target.value)} />
        <button onClick={publish}>Proposer</button>
      </div>
      <div className={'msg' + (msg.cls ? ' ' + msg.cls : '')}>{msg.text}</div>
    </div>
  );
}

/** Étape 5 : le compte (pour retrouver l'overlay ailleurs) et le lien de cette page. */
export function AccountCards({ myKey, user, providers, loginMsg, onForget, overlay }:
  { myKey: string; user: User | null; providers: Me['providers']; loginMsg: string; onForget: () => void; overlay?: 'forge' | 'multi' | 'farm' }) {
  const pageUrl = location.origin + '/reglages?' + (overlay ? 'o=' + overlay + '&' : '') + 'k=' + myKey;
  const [label, copy] = useCopy('Copier');
  const anyProvider = !!(providers.discord || providers.google);
  return (
    <>
      {(user || anyProvider) && <div className="card">
        {user ? (
          <div>Connecté avec {user.provider} en tant que <b>{user.name}</b>
            {user.admin && <> · <a href="/admin">modération de la galerie</a></>}. Sur un autre PC, connecte-toi de la même façon pour retrouver cet overlay.
            <p className="muted">Ton identifiant : <code style={{ display: 'inline' }}>{user.uid}</code></p>
          </div>
        ) : anyProvider ? (
          <div>
            <p>Connecte-toi pour retrouver cet overlay et ses images depuis n'importe quel navigateur. Le site ne reçoit que ton identifiant et ton nom affiché, jamais de mot de passe ni d'e-mail.</p>
            <ProviderButtons providers={providers} />
            <LoginMessage text={loginMsg} />
          </div>
        ) : null}
      </div>}
      <div className="card">
        Ajoute cette page à tes favoris pour revenir changer tes images :
        <span className="url">{pageUrl}</span>
        <div className="row">
          <button className="ghost" onClick={() => copy(pageUrl)}>{label}</button>
          <button className="ghost" onClick={onForget}>Me déconnecter et oublier la clé sur ce navigateur</button>
        </div>
      </div>
    </>
  );
}
