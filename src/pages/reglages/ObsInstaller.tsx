import { useState, type FormEvent } from 'react';
import { accessKeyFrom, connectObs, installErrorText, installSource, withAccess } from '../../lib/obsInstall';

interface Props {
  /** Nom de la source dans OBS. */
  name: string;
  url: string;
  /** Remplacé dans les tests. */
  connect?: typeof connectObs;
}
type Msg = { text: string; cls: 'ok' | 'err' };

/**
 * Sous le lien OBS : ajoute la source à la scène affichée, sans copier-coller. Le navigateur parle à OBS sur ce PC ;
 * le mot de passe et le lien d'accès ne sont ni gardés ni envoyés au site.
 */
export function ObsInstaller({ name, url, connect = connectObs }: Props) {
  const [port, setPort] = useState('4455');
  const [password, setPassword] = useState('');
  const [accessText, setAccessText] = useState('');
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<Msg | null>(null);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    const p = Number(port);
    if (!Number.isInteger(p) || p < 1 || p > 65535) return setMsg({ text: 'Port invalide : celui d’OBS est 4455 par défaut.', cls: 'err' });
    const access = accessKeyFrom(accessText);
    if (accessText.trim() && !access) return setMsg({ text: "Lien d'accès non reconnu : colle le lien complet, celui qui contient « acces= ».", cls: 'err' });
    setBusy(true);
    setMsg(null);
    try {
      const obs = await connect(p, password);
      try {
        const r = await installSource(obs, { name, url: withAccess(url, access) });
        setMsg({
          cls: 'ok',
          text: r.created ? `Source « ${name} » ajoutée à la scène « ${r.scene} », en haut à droite. Déplace-la où tu veux.`
            : r.addedToScene ? `Source « ${name} » mise à jour et ajoutée à la scène « ${r.scene} ».`
              : `Source « ${name} » mise à jour dans la scène « ${r.scene} » ; sa place n'a pas bougé.`,
        });
      } finally {
        obs.close();
      }
    } catch (err) {
      setMsg({ text: installErrorText(err), cls: 'err' });
    } finally {
      setBusy(false);
    }
  };

  return (
    <details className="obs-install">
      <summary>Ajouter la source à OBS sans copier-coller</summary>
      <p className="muted">Ouvre cette page sur le PC où tourne OBS, affiche la scène voulue, puis remplis ce qui suit.
        Le port et le mot de passe sont dans OBS : <b>Outils &gt; Paramètres du serveur WebSocket</b>. Ils restent sur ce PC.</p>
      <form className="acct" onSubmit={submit}>
        <label>Port d'OBS
          <input inputMode="numeric" maxLength={5} autoComplete="off" value={port} onChange={(e) => setPort(e.target.value)} />
        </label>
        <label>Mot de passe d'OBS
          <input type="password" autoComplete="off" maxLength={200} value={password} onChange={(e) => setPassword(e.target.value)} />
        </label>
        <label style={{ gridColumn: '1 / -1' }}>Mon lien d'accès au site <span className="muted">(tant que le site est privé : sans lui, OBS affiche « site privé »)</span>
          <input type="password" autoComplete="off" spellCheck={false} maxLength={600} value={accessText} onChange={(e) => setAccessText(e.target.value)} />
        </label>
        <div className="row"><button className="alt" disabled={busy}>{busy ? 'Connexion à OBS…' : 'Ajouter à ma scène'}</button></div>
        <div className={'msg' + (msg ? ' ' + msg.cls : '')} role="status">{msg?.text}</div>
      </form>
    </details>
  );
}
