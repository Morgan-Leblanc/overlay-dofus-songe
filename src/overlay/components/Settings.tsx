import { useState } from 'react';
import { DIFFICULTIES, MAX_LEVEL, type Difficulty, type OverlayState } from '../model';
import type { Legend } from '../legends';
import { Dropdown, NumberField, TextField, type Option } from './fields';

type Update = (p: Partial<OverlayState> | ((s: OverlayState) => Partial<OverlayState>)) => void;

interface Props {
  state: OverlayState;
  update: Update;
  legends: Legend[];
  /** Sources de capture trouvées dans OBS. */
  sources: string[];
  /** null tant que le suivi n'a pas encore tourné. */
  status: { text: string; ok: boolean } | null;
  onDrop: (l: Legend) => void;
  onNewRun: () => void;
  onReconnect: () => void;
  onClose: () => void;
  onReset: () => void;
}

const CHECKS: [keyof OverlayState, string][] = [
  ['showLeg', 'Légendes'], ['showLast', 'Dernière légende'], ['showChests', 'Coffres'],
  ['fx', 'Animations'], ['obsOn', 'Suivi auto'], ['clawLeg', 'Légende dans les griffes'], ['onlySongs', 'Seulement en songe'],
];

/** Panneau de réglages, ouvert en cliquant sur le compteur (clic droit sur la source > Interagir, dans OBS). */
export function Settings({ state, update, legends, sources, status, onDrop, onNewRun, onReconnect, onClose, onReset }: Props) {
  const [menu, setMenu] = useState<string | null>(null);
  const [pick, setPick] = useState('');
  const menuProps = (id: string) => ({ id, open: menu === id, onOpenChange: (o: boolean) => setMenu(o ? id : null) });
  const num = (k: keyof OverlayState) => ({ value: state[k] as number, onChange: (n: number) => update({ [k]: n }) });
  const text = (k: keyof OverlayState) => ({ value: state[k] as string, onChange: (v: string) => update({ [k]: v }) });

  const pickOptions: Option[] = [
    { value: '', label: legends.length ? 'Choisir une légende…' : 'Liste DofusDB indisponible' },
    ...legends.map((l, i) => ({ value: String(i), label: l.name })),
  ];
  const sourceOptions: Option[] = [{ value: '', label: 'Automatique' }, ...sources.map((n) => ({ value: n, label: n }))];

  return (
    <form className="settings" onSubmit={(e) => e.preventDefault()} aria-label="Réglages">
      <h2>Réglages – Songes Infinis <span className="hint">· overlay v14</span></h2>
      <div className="hint" data-testid="auto-state" style={{ margin: '-4px 0 8px', color: status ? (status.ok ? '#7dffa8' : '#ffb37a') : undefined }}>
        {status?.text ?? 'Suivi auto : en attente…'}
      </div>
      <div className="quick">
        <button type="button" className="pri" onClick={() => update((s) => ({ room: s.room + 1 }))}>Salle suivante</button>
        <button type="button" onClick={() => update((s) => ({ room: s.room - 1 }))}>Salle −1</button>
        <button type="button" className="gold" onClick={() => update((s) => ({ leg: s.leg + 1 }))}>+1 légende</button>
        <button type="button" onClick={() => update((s) => ({ chests: s.chests + 1 }))}>+1 coffre</button>
        <button type="button" className="red" onClick={onNewRun}>Nouvelle run</button>
      </div>
      <div className="row"><label htmlFor="f-room">Salle</label><NumberField id="f-room" min={1} max={26} {...num('room')} /></div>
      <div className="row"><label htmlFor="f-diff">Difficulté</label>
        <div className="two">
          <Dropdown {...menuProps('f-diff')} value={state.diff} options={DIFFICULTIES.map((d) => ({ value: d, label: d }))}
            onChange={(v) => update({ diff: v as Difficulty })} />
          <NumberField id="f-level" aria-label="Niveau" title="Niveau" min={1} max={MAX_LEVEL[state.diff]} style={{ width: 70 }} {...num('level')} />
        </div></div>
      <div className="row"><label htmlFor="f-leg">Légendes obtenues</label>
        <div className="two">
          <NumberField id="f-leg" min={0} {...num('leg')} />
          <NumberField id="f-legTotal" aria-label="Total visé" title="Total visé (0 = masqué)" min={0} style={{ width: 70 }} {...num('legTotal')} />
        </div></div>
      <div className="row"><label htmlFor="f-pick">Légende droppée</label>
        <div className="two">
          <Dropdown {...menuProps('f-pick')} value={pick} options={pickOptions} onChange={setPick} />
          <button type="button" className="gold" style={{ flex: 'none' }}
            onClick={() => { const l = legends[Number(pick)]; if (pick !== '' && l) { onDrop(l); setPick(''); } }}>Valider le drop</button>
        </div></div>
      <div className="row"><label htmlFor="f-last">Dernière légende</label><TextField id="f-last" maxLength={40} placeholder="Nom de la légende" {...text('last')} /></div>
      <div className="row"><label htmlFor="f-lastImg">Son image</label><TextField id="f-lastImg" placeholder="legende.png" {...text('lastImg')} /></div>
      <div className="row"><label htmlFor="f-chests">Coffres générés</label>
        <div className="two">
          <NumberField id="f-chests" min={0} {...num('chests')} />
          <TextField id="f-chestLabel" aria-label="Libellé des coffres" title="Libellé" maxLength={16} style={{ width: 130 }} {...text('chestLabel')} />
        </div></div>
      <div className="row"><label htmlFor="f-dracImg">Image derrière</label><TextField id="f-dracImg" placeholder="draconiros.png" {...text('dracImg')} /></div>
      <div className="row"><label htmlFor="f-bgImg">Image de fond</label><TextField id="f-bgImg" placeholder="adresse https://… d'une image (optionnel)" {...text('bgImg')} /></div>
      <div className="row"><label htmlFor="f-obsSource">Source du jeu (OBS)</label>
        <Dropdown {...menuProps('f-obsSource')} value={sources.includes(state.obsSource) ? state.obsSource : ''} options={sourceOptions}
          onChange={(v) => update({ obsSource: v })} /></div>
      <div className="row"><label htmlFor="f-obsPass">WebSocket OBS</label>
        <div className="two">
          <TextField id="f-obsPass" type="password" placeholder="Mot de passe (si OBS en demande un)" autoComplete="off" onCommit={onReconnect} {...text('obsPass')} />
          <NumberField id="f-obsPort" aria-label="Port" title="Port" min={1} max={65535} style={{ width: 90 }} onCommit={onReconnect} {...num('obsPort')} />
        </div></div>
      <div className="row"><label htmlFor="f-scale">Taille (%)</label><NumberField id="f-scale" min={50} max={200} step={5} {...num('scale')} /></div>
      <div className="checks">
        {CHECKS.map(([k, label]) => (
          <label key={k}><input type="checkbox" checked={!!state[k]} onChange={(e) => update({ [k]: e.target.checked })} /> {label}</label>
        ))}
      </div>
      <div className="actions">
        <button type="button" className="pri" onClick={onClose}>Fermer</button>
        <button type="button" onClick={onReset}>Réinitialiser</button>
        <span className="hint">Le panneau se voit à l'antenne tant qu'il est ouvert.</span>
      </div>
    </form>
  );
}
