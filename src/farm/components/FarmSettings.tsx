import { useState } from 'react';
import { Dropdown, NumberField, TextField, type Option } from '../../overlay/components/fields';
import { Calibrate } from '../../forge/components/Calibrate';
import { addItem, bump, MAX_ITEMS, MAX_REGIONS, patchItem, removeItem, resetCounts, type FarmState } from '../model';
import type { FarmPatch } from '../hooks';
import { ItemPicker } from './ItemPicker';
import { FARM_DISPLAY, type FarmDisplayKey, type FarmStyle } from '../../lib/style';

interface Props {
  state: FarmState;
  update: (p: FarmPatch) => void;
  sources: string[];
  status: { text: string; ok: boolean } | null;
  /** Capture du jeu pour le cadrage ; absente dans un dock (le cadrage se fait depuis la source). */
  capture?: () => Promise<string | null>;
  onReconnect: () => void;
  onClose?: () => void;
  /** Apparence en cours et cases d'affichage (absentes dans un dock : elles se cochent dans la source). */
  look?: FarmStyle;
  onDisplay?: (k: FarmDisplayKey, on: boolean) => void;
}

const CHAT_HINT = "Ouvre le chat en jeu (onglet où s'écrivent les messages d'information), puis trace un rectangle autour des lignes de texte du chat, sans la barre de saisie ni les onglets.";
const ZONE2_HINT = "Deuxième zone facultative : là où le jeu écrit d'autres messages de gain (notifications de récolte, par exemple). Trace un rectangle autour du texte.";
const COMBAT_HINT = "Termine un combat et laisse la fenêtre « Combat terminé » ouverte (onglet Personnage), puis trace un rectangle autour de toute la fenêtre, du titre jusqu'en dessous des perdants. Prends un peu de marge : la fenêtre peut s'ouvrir un peu plus grande avec plus de gagnants.";
/** Index de cadrage de la fenêtre de fin de combat (0 et 1 : zones du chat). */
const COMBAT = 9;

/** Réglages de l'overlay Farm : items suivis, compteurs, zones lues, connexion OBS. Tout est gardé dans OBS. */
export function FarmSettings({ state, update, sources, status, capture, onReconnect, onClose, look, onDisplay }: Props) {
  const [menu, setMenu] = useState<string | null>(null);
  const [calibrating, setCalibrating] = useState<number | null>(null);
  const menuProps = (id: string) => ({ id, open: menu === id, onOpenChange: (o: boolean) => setMenu(o ? id : null) });
  const sourceOptions: Option[] = [{ value: '', label: 'Automatique' }, ...sources.map((n) => ({ value: n, label: n }))];
  const full = state.items.length >= MAX_ITEMS;

  if (calibrating === COMBAT && capture) {
    return (
      <form className="settings farm-settings" onSubmit={(e) => e.preventDefault()} aria-label="Réglages">
        <h2>Cadrer la fenêtre de fin de combat</h2>
        <Calibrate capture={capture} region={state.combat} hint={COMBAT_HINT}
          onSave={(r) => { update({ combat: r }); setCalibrating(null); }} onCancel={() => setCalibrating(null)} />
      </form>
    );
  }

  if (calibrating != null && capture) {
    const i = calibrating;
    return (
      <form className="settings farm-settings" onSubmit={(e) => e.preventDefault()} aria-label="Réglages">
        <h2>{i === 0 ? 'Cadrer la zone du chat' : 'Cadrer la deuxième zone'}</h2>
        <Calibrate capture={capture} region={state.regions[i] ?? null} hint={i === 0 ? CHAT_HINT : ZONE2_HINT}
          onSave={(r) => { update((s) => { const regions = [...s.regions]; regions[i] = r; return { regions: regions.filter(Boolean) }; }); setCalibrating(null); }}
          onCancel={() => setCalibrating(null)} />
      </form>
    );
  }

  return (
    <form className="settings farm-settings" onSubmit={(e) => e.preventDefault()} aria-label="Réglages">
      <h2>Réglages – Farm</h2>
      <div className="hint" data-testid="auto-state" style={{ margin: '-4px 0 8px', color: status ? (status.ok ? '#7dffa8' : '#ffb37a') : undefined }}>
        {status?.text ?? 'Suivi auto : en attente…'}
      </div>
      {capture ? (
        <div className="quick">
          <button type="button" className="pri" onClick={() => setCalibrating(0)}>{state.regions[0] ? 'Recadrer la zone du chat' : 'Cadrer la zone du chat'}</button>
          {state.regions[0] && state.regions.length < MAX_REGIONS && <button type="button" onClick={() => setCalibrating(1)}>Ajouter une zone</button>}
          {state.regions[1] && <>
            <button type="button" onClick={() => setCalibrating(1)}>Recadrer la zone 2</button>
            <button type="button" className="red" onClick={() => update((s) => ({ regions: s.regions.slice(0, 1) }))}>Retirer la zone 2</button>
          </>}
        </div>
      ) : (
        <p className="hint">Le cadrage du chat se fait depuis la source elle-même (clic droit &gt; Interagir).</p>
      )}
      <p className="hint">Le butin des combats ne s'écrit pas dans le chat : il n'apparaît qu'en icônes dans la fenêtre « Combat terminé ». Le farm la retrouve tout seul dans la capture et y reconnaît les icônes de tes items suivis, sur les lignes de tes personnages (ceux de Mon overlay), une seule fois par combat. Cadrer la zone où elle s'ouvre est facultatif.</p>
      {capture && (
        <div className="quick">
          <button type="button" onClick={() => setCalibrating(COMBAT)}>{state.combat ? 'Recadrer la fenêtre de fin de combat' : 'Cadrer la fenêtre de fin de combat (facultatif)'}</button>
          {state.combat && <button type="button" className="red" onClick={() => update({ combat: null })}>Retirer le cadre (chercher dans toute la capture)</button>}
        </div>
      )}

      <h3>Items suivis ({state.items.length}/{MAX_ITEMS})</h3>
      {state.items.length === 0 && <p className="hint">Aucun item : cherche-en un ci-dessous.</p>}
      <ul className="tracked">
        {state.items.map((it) => (
          <li key={it.id} data-testid="tracked-item">
            {it.img ? <img src={it.img} alt="" /> : <span className="noimg" />}
            <span className="n" title={it.name}>{it.name}</span>
            <span className="ctl">
              <button type="button" aria-label={`Retirer 1 ${it.name}`} onClick={() => update((s) => bump(s, it.id, -1, Date.now()))}>−</button>
              <NumberField aria-label={`Compteur ${it.name}`} min={0} style={{ width: 74 }} value={it.count}
                onChange={(n) => update((s) => patchItem(s, it.id, { count: n }))} />
              <button type="button" aria-label={`Ajouter 1 ${it.name}`} onClick={() => update((s) => bump(s, it.id, 1, Date.now()))}>+</button>
            </span>
            <label className="goal"><span>Objectif</span>
              <NumberField aria-label={`Objectif ${it.name}`} min={0} style={{ width: 74 }} value={it.goal} placeholder="aucun"
                onChange={(n) => update((s) => patchItem(s, it.id, { goal: n }))} /></label>
            <button type="button" className="ghost" aria-label={`Remettre ${it.name} à zéro`} title="Remettre à zéro"
              onClick={() => update((s) => patchItem(s, it.id, { count: 0, lastGain: null }))}>0</button>
            <button type="button" className="red" aria-label={`Ne plus suivre ${it.name}`} title="Ne plus suivre"
              onClick={() => update((s) => removeItem(s, it.id))}>×</button>
          </li>
        ))}
      </ul>
      <ItemPicker taken={state.items.map((i) => i.id)} full={full} onPick={(info) => update((s) => addItem(s, info))} />
      <p className="hint" data-testid="last-line">Dernière ligne comptée : {state.lastLine ? `« ${state.lastLine} »` : 'aucune pour l’instant'}</p>

      <h3>OBS</h3>
      <div className="row"><label htmlFor="f-obsSource">Source du jeu</label>
        <Dropdown {...menuProps('f-obsSource')} value={sources.includes(state.obsSource) ? state.obsSource : ''} options={sourceOptions}
          onChange={(v) => update({ obsSource: v })} /></div>
      <div className="row"><label htmlFor="f-obsPass">WebSocket OBS</label>
        <div className="two">
          <TextField id="f-obsPass" type="password" placeholder="Mot de passe (si OBS en demande un)" autoComplete="off" onCommit={onReconnect}
            value={state.obsPass} onChange={(v) => update({ obsPass: v })} />
          <NumberField id="f-obsPort" aria-label="Port" title="Port" min={1} max={65535} style={{ width: 90 }} onCommit={onReconnect}
            value={state.obsPort} onChange={(n) => update({ obsPort: n })} />
        </div></div>
      <div className="checks">
        <label><input type="checkbox" checked={state.obsOn} onChange={(e) => update({ obsOn: e.target.checked })} /> Suivi auto (OBS)</label>
        <label><input type="checkbox" checked={state.autoCount} onChange={(e) => update({ autoCount: e.target.checked })} /> Comptage auto (chat et fin de combat)</label>
      </div>

      {look && onDisplay && <>
        <h3>Affichage</h3>
        <div className="checks" role="group" aria-label="Affichage">
          {FARM_DISPLAY.map(([k, label]) => (
            <label key={k}><input type="checkbox" checked={!!look[k]} onChange={(e) => onDisplay(k, e.target.checked)} /> {label}</label>
          ))}
        </div>
      </>}

      <div className="actions">
        {onClose && <button type="button" className="pri" onClick={onClose}>Fermer</button>}
        <button type="button" onClick={() => update(resetCounts)}>Remettre les compteurs à zéro</button>
      </div>
      <p className="hint">Le panneau se voit à l'antenne tant qu'il est ouvert. Les cases d'affichage sont les mêmes que dans l'atelier du site (page Mon overlay, onglet Farm), où se règlent aussi couleurs, police, taille et disposition.</p>
    </form>
  );
}
