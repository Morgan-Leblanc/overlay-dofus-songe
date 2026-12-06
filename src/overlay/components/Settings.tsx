import { useState } from 'react';
import { DIFFICULTIES, MAX_LEVEL, type Difficulty, type OverlayState } from '../model';
import type { Legend } from '../legends';
import { Dropdown, NumberField, TextField, type Option } from './fields';
import { CharsEditor } from './CharsEditor';

type Update = (p: Partial<OverlayState> | ((s: OverlayState) => Partial<OverlayState>)) => void;

interface Props {
  state: OverlayState;
  update: Update;
  legends: Legend[];
  /** Sources de capture trouvées dans OBS. */
  sources: string[];
  /** null tant que le suivi n'a pas encore tourné. */
  status: { text: string; ok: boolean } | null;
  /** `mine` : c'est un de mes persos qui l'a eue (grande apparition), sinon quelqu'un du groupe. */
  onDrop: (l: Legend, mine: boolean) => void;
  chars: string[];
  onSaveChars: (chars: string[]) => Promise<void>;
  onNewRun: () => void;
  onReconnect: () => void;
  onClose: () => void;
  onReset: () => void;
  /** Cases d'affichage (légendes, coffres…) : enregistrées dans l'apparence de la clé, comme dans l'atelier. */
  onDisplay: (k: DisplayKey, on: boolean) => void;
}

export type DisplayKey = 'showLeg' | 'showLast' | 'showChests' | 'clawLeg' | 'fx';
/** Ce qu'affiche le compteur : cochable ici dans OBS (Interagir) et dans l'atelier du site, les deux restent d'accord. */
export const DISPLAY: [DisplayKey, string][] = [
  ['showLeg', 'Légendes'], ['showLast', 'Dernière légende'], ['showChests', 'Coffres'], ['clawLeg', 'Légende dans les griffes'], ['fx', 'Animations'],
];

// couleurs, police, taille et images se règlent dans l'atelier du site ; le suivi, ici
const CHECKS: [keyof OverlayState, string][] = [['obsOn', 'Suivi auto'], ['onlySongs', 'Seulement en songe'], ['autoDrop', 'Drops auto (fin de combat)']];

/** Panneau de réglages, ouvert en cliquant sur le compteur (clic droit sur la source > Interagir, dans OBS). */
export function Settings({ state, update, legends, sources, status, onDrop, chars, onSaveChars, onNewRun, onReconnect, onClose, onReset, onDisplay }: Props) {
  const [menu, setMenu] = useState<string | null>(null);
  const [pick, setPick] = useState('');
  const [who, setWho] = useState('me');
  const menuProps = (id: string) => ({ id, open: menu === id, onOpenChange: (o: boolean) => setMenu(o ? id : null) });
  const num = (k: keyof OverlayState) => ({ value: state[k] as number, onChange: (n: number) => update({ [k]: n }) });
  const text = (k: keyof OverlayState) => ({ value: state[k] as string, onChange: (v: string) => update({ [k]: v }) });

  const pickOptions: Option[] = [
    { value: '', label: legends.length ? 'Choisir une légende…' : 'Liste DofusDB indisponible' },
    ...legends.map((l, i) => ({ value: String(i), label: l.name })),
  ];
  // « qui l'a eue » : moi (ou un de mes persos, nommés), sinon quelqu'un du groupe
  const whoOptions: Option[] = [
    ...(chars.length ? chars.map((c) => ({ value: 'me:' + c, label: c })) : [{ value: 'me', label: 'Moi' }]),
    { value: 'group', label: 'Le groupe' },
  ];
  const whoValue = whoOptions.some((o) => o.value === who) ? who : whoOptions[0].value;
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
        </div></div>
      <div className="row"><label htmlFor="f-who">Qui l'a eue</label>
        <div className="two">
          <Dropdown {...menuProps('f-who')} value={whoValue} options={whoOptions} onChange={setWho} />
          <button type="button" className="gold" style={{ flex: 'none' }}
            onClick={() => { const l = legends[Number(pick)]; if (pick !== '' && l) { onDrop(l, whoValue !== 'group'); setPick(''); } }}>Valider le drop</button>
        </div></div>
      <CharsEditor chars={chars} onSave={onSaveChars} />
      <div className="row"><label htmlFor="f-last">Dernière légende</label><div className="two">
          <TextField id="f-last" maxLength={40} placeholder="Nom de la légende" {...text('last')} />
          <NumberField id="f-lastRun" aria-label="Run du drop" title="Run du drop (0 = pas de pastille)" min={0} style={{ width: 70 }} {...num('lastRun')} />
        </div></div>
      <div className="row"><label htmlFor="f-lastImg">Son image</label><TextField id="f-lastImg" placeholder="legende.png" {...text('lastImg')} /></div>
      <div className="row"><label htmlFor="f-chests">Coffres générés</label>
        <NumberField id="f-chests" min={0} {...num('chests')} /></div>
      <div className="row"><label htmlFor="f-bgImg">Image de fond</label><TextField id="f-bgImg" placeholder="adresse https://… d'une image (optionnel)" {...text('bgImg')} /></div>
      <div className="row"><label htmlFor="f-obsSource">Source du jeu (OBS)</label>
        <Dropdown {...menuProps('f-obsSource')} value={sources.includes(state.obsSource) ? state.obsSource : ''} options={sourceOptions}
          onChange={(v) => update({ obsSource: v })} /></div>
      <div className="row"><label htmlFor="f-obsPass">WebSocket OBS</label>
        <div className="two">
          <TextField id="f-obsPass" type="password" placeholder="Mot de passe (si OBS en demande un)" autoComplete="off" onCommit={onReconnect} {...text('obsPass')} />
          <NumberField id="f-obsPort" aria-label="Port" title="Port" min={1} max={65535} style={{ width: 90 }} onCommit={onReconnect} {...num('obsPort')} />
        </div></div>
      <div className="checks">
        {CHECKS.map(([k, label]) => (
          <label key={k}><input type="checkbox" checked={!!state[k]} onChange={(e) => update({ [k]: e.target.checked })} /> {label}</label>
        ))}
      </div>
      <div className="checks" role="group" aria-label="Affichage">
        {DISPLAY.map(([k, label]) => (
          <label key={k}><input type="checkbox" checked={!!state[k]} onChange={(e) => onDisplay(k, e.target.checked)} /> {label}</label>
        ))}
      </div>
      <div className="actions">
        <button type="button" className="pri" onClick={onClose}>Fermer</button>
        <button type="button" onClick={onReset}>Réinitialiser</button>
        <span className="hint">Le panneau se voit à l'antenne tant qu'il est ouvert.</span>
      </div>
      <p className="hint">Couleurs, police, taille et images : dans l'atelier du site, page Mon overlay.</p>
    </form>
  );
}
