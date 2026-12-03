import { useState } from 'react';
import { Dropdown, NumberField, TextField, type Option } from '../../overlay/components/fields';
import type { ForgeState } from '../model';
import { DEFAULT_EXO_RULES } from '../parse';
import { STATS } from '../stats';
import type { ForgePatch } from '../hooks';
import { Calibrate } from './Calibrate';

interface Props {
  state: ForgeState;
  update: (p: ForgePatch) => void;
  sources: string[];
  status: { text: string; ok: boolean } | null;
  capture: () => Promise<string | null>;
  onTestExo: () => void;
  onReconnect: () => void;
  onClose: () => void;
}

/** Les exos qu'on peut faire annoncer, avec leur nom court. */
const EXO_STATS = STATS.filter((s) => s.exoFrom).map((s) => ({ name: s.name, label: s.short!, pct: !!s.pct }));

/** Réglages de l'overlay de forgemagie (clic sur la carte, depuis « Interagir » dans OBS). Tout est gardé dans OBS. */
export function ForgeSettings({ state, update, sources, status, capture, onTestExo, onReconnect, onClose }: Props) {
  const [menu, setMenu] = useState<string | null>(null);
  const [calibrating, setCalibrating] = useState(false);
  const menuProps = (id: string) => ({ id, open: menu === id, onOpenChange: (o: boolean) => setMenu(o ? id : null) });
  const num = (k: keyof ForgeState) => ({ value: state[k] as number, onChange: (n: number) => update({ [k]: n }) });
  const sourceOptions: Option[] = [{ value: '', label: 'Automatique' }, ...sources.map((n) => ({ value: n, label: n }))];
  const rule = (name: string) => state.exoRules[name] ?? 0;
  const setRule = (name: string, v: number) => update((s) => ({ exoRules: { ...s.exoRules, [name]: v } }));

  if (calibrating) {
    return (
      <form className="settings" onSubmit={(e) => e.preventDefault()} aria-label="Réglages">
        <h2>Cadrer la fenêtre de forgemagie</h2>
        <Calibrate capture={capture} region={state.region}
          onSave={(region) => { update({ region }); setCalibrating(false); }} onCancel={() => setCalibrating(false)} />
      </form>
    );
  }

  return (
    <form className="settings" onSubmit={(e) => e.preventDefault()} aria-label="Réglages">
      <h2>Réglages – {state.title || 'Forgemagie'}</h2>
      <div className="hint" data-testid="auto-state" style={{ margin: '-4px 0 8px', color: status ? (status.ok ? '#7dffa8' : '#ffb37a') : undefined }}>
        {status?.text ?? 'Suivi auto : en attente…'}
      </div>
      <div className="quick">
        <button type="button" className="pri" onClick={() => setCalibrating(true)}>
          {state.region ? 'Recadrer la fenêtre de forgemagie' : 'Cadrer la fenêtre de forgemagie'}
        </button>
        <button type="button" onClick={() => update((s) => ({ runes: s.runes + 1 }))}>+1 rune</button>
        <button type="button" className="gold" onClick={onTestExo}>Tester l'annonce d'exo</button>
      </div>

      <h3>Compteurs</h3>
      <div className="row"><label htmlFor="f-item">Objet</label>
        <TextField id="f-item" maxLength={60} placeholder="Lu dans la forge" value={state.item} onChange={(v) => update({ item: v })} /></div>
      <div className="row"><label htmlFor="f-runes">Runes / exos</label>
        <div className="two">
          <NumberField id="f-runes" min={0} {...num('runes')} />
          <NumberField id="f-exos" aria-label="Exos passés" title="Exos passés" min={0} style={{ width: 90 }} {...num('exoCount')} />
        </div></div>

      <h3>Exos annoncés</h3>
      <div className="exo-rules">
        {EXO_STATS.map((s) => (
          <label key={s.name} className="exo-rule">
            <input type="checkbox" aria-label={s.label} checked={rule(s.name) > 0}
              onChange={(e) => setRule(s.name, e.target.checked ? DEFAULT_EXO_RULES[s.name] : 0)} />
            <span>{s.label}</span>
            {s.pct && rule(s.name) > 0 && (
              <><span className="hint">dès</span>
                <NumberField id={'f-rule-' + s.name} aria-label={`Seuil ${s.label}`} min={1} max={20} style={{ width: 56 }}
                  value={rule(s.name)} onChange={(n) => setRule(s.name, Math.max(1, n))} />
                <span className="hint">%</span></>
            )}
          </label>
        ))}
      </div>

      <h3>OBS</h3>
      <div className="row"><label htmlFor="f-obsSource">Source du jeu</label>
        <Dropdown {...menuProps('f-obsSource')} value={sources.includes(state.obsSource) ? state.obsSource : ''} options={sourceOptions}
          onChange={(v) => update({ obsSource: v })} /></div>
      <div className="row"><label htmlFor="f-obsPass">WebSocket OBS</label>
        <div className="two">
          <TextField id="f-obsPass" type="password" placeholder="Mot de passe (si OBS en demande un)" autoComplete="off" onCommit={onReconnect}
            value={state.obsPass} onChange={(v) => update({ obsPass: v })} />
          <NumberField id="f-obsPort" aria-label="Port" title="Port" min={1} max={65535} style={{ width: 90 }} onCommit={onReconnect} {...num('obsPort')} />
        </div></div>
      <div className="checks">
        <label><input type="checkbox" checked={state.obsOn} onChange={(e) => update({ obsOn: e.target.checked })} /> Suivi auto</label>
      </div>

      <div className="actions">
        <button type="button" className="pri" onClick={onClose}>Fermer</button>
        <button type="button" onClick={() => update({ runes: 0, exoCount: 0 })}>Remettre les compteurs à zéro</button>
        <button type="button" className="red" onClick={() => update({ lastExo: null })}>Oublier le dernier exo</button>
      </div>
      <p className="hint">Le panneau se voit à l'antenne tant qu'il est ouvert. Couleurs, police, taille, images et cases affichées : dans l'atelier du site, page Mon overlay.</p>
    </form>
  );
}
