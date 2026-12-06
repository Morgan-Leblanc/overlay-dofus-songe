import { useCallback, useEffect, useRef, useState } from 'react';
import { COLORS, cleanSrc, dragonSources, shortLegendName } from './model';
import type { Legend } from './legends';
import { useAutoTrack, useImageStatus, useLegends, useMyImages, useOverlayState } from './hooks';
import { isAway, statusText } from './tracker';
import { Counter } from './components/Counter';
import { HeldLegend } from './components/HeldLegend';
import { BigDrop, type DropTarget } from './components/BigDrop';
import { saveChars, saveStyle } from '../lib/api';
import { Settings, type DisplayKey } from './components/Settings';
import type { SharedLoop } from '../multi/sharedLoop';
import { SONGES_SCHEMA, legacyLook, songesStyle, styleVars, useAtelierMessage, useFont, useStyleFile } from '../lib/style';

interface Props {
  /** Mode démo de la page d'accueil : la run avance seule, rien n'est sauvegardé, pas de réglages. */
  demo: boolean;
  /** Clé personnelle (?k=) : les images envoyées depuis Mon overlay s'affichent. */
  myKey: string | null;
  /** Mode double overlay (/multi) : connexion OBS et capture partagées avec la forge. */
  shared?: SharedLoop | null;
  /** Mode double overlay : prévient quand le panneau de réglages s'ouvre ou se ferme. */
  onPanel?: (open: boolean) => void;
}

/**
 * Overlay OBS : source Navigateur 580 × 1000, fond transparent.
 * Clic droit sur la source > Interagir, puis clic sur le compteur pour ouvrir les réglages.
 */
export function Overlay({ demo, myKey, shared, onPanel }: Props) {
  const { state: saved, update, reset } = useOverlayState(demo);
  // apparence : celle de l'aperçu de l'atelier, sinon celle enregistrée sur la clé, sinon les anciens réglages gardés dans OBS
  const atelier = useAtelierMessage('songes');
  const stored = useMyImages(myKey);
  const mine = atelier ? { back: atelier.back, front: atelier.front, chars: [] } : stored;
  const styleRaw = useStyleFile(atelier ? null : stored?.style);
  const look = songesStyle(atelier ? atelier.style : styleRaw ?? legacyLook(SONGES_SCHEMA, saved as unknown as Record<string, unknown>));
  // cases d'affichage cochées dans le panneau d'OBS : appliquées tout de suite, puis enregistrées sur la clé
  const [display, setDisplay] = useState<Partial<Record<DisplayKey, boolean>>>({});
  const state = { ...saved, ...look, ...display };
  useFont(look.font);
  const legends = useLegends(!demo);
  const [open, setOpen] = useState(false);
  const [runPulse, setRunPulse] = useState(0);
  const app = useRef<HTMLDivElement>(null);

  const pulseRun = useCallback(() => setRunPulse((n) => n + 1), []);
  const newRun = useCallback(() => { update((s) => ({ runs: s.runs + 1, room: 1 })); pulseRun(); }, [update, pulseRun]);
  // drops auto (fin de combat) : exactement le même drop que le bouton « Valider le drop » (dropRef : la version à jour)
  const dropRef = useRef<(l: Legend, mine: boolean) => void>(() => {});
  const autoDrop = useCallback((l: Legend, mine: boolean) => dropRef.current(l, mine), []);
  const [charsEdit, setCharsEdit] = useState<string[] | null>(null);
  const chars = charsEdit ?? stored?.chars ?? [];
  const { snap, reconnect } = useAutoTrack(state, update, pulseRun, !demo, shared, { legends, chars, onDrop: autoDrop });
  useEffect(() => { onPanel?.(open); }, [open, onPanel]);
  const status = snap ? statusText(snap, state) : null;   // null : premier passage pas encore fait

  const changeDisplay = (k: DisplayKey, on: boolean) => {
    const next = { ...display, [k]: on };
    setDisplay(next);
    // avec une clé : dans l'apparence enregistrée (l'atelier la relit) ; sans clé : dans les réglages gardés par OBS
    // on repart du fichier de l'atelier tel quel (l'API garde 40 champs au plus : pas l'apparence complète)
    const base = styleRaw && typeof styleRaw === 'object' ? (styleRaw as Record<string, unknown>) : {};
    if (myKey && !atelier) saveStyle(myKey, 'songes', { ...base, ...next }).catch(() => update({ [k]: on }));
    else update({ [k]: on });
  };

  // mes persos : ceux de Mon overlay, modifiables aussi depuis le panneau
  const saveMyChars = async (list: string[]) => {
    if (!myKey) throw new Error('Ouvre cet overlay avec ton adresse personnelle (page Mon overlay) pour garder tes persos.');
    setCharsEdit((await saveChars(myKey, list)).chars);
  };

  // drop d'une légende : un reflet sur le compteur si c'est le groupe, la grande apparition si c'est moi
  const [groupDrop, setGroupDrop] = useState<{ id: number; img: string; name: string } | null>(null);
  const [big, setBig] = useState<{ id: number; img: string; name: string; run: number; target: DropTarget; stage: DropTarget } | null>(null);
  const wrapRef = useRef<HTMLDivElement>(null);
  const drop = (l: Legend, mine: boolean) => {
    const name = shortLegendName(l.name), run = state.runs;
    // le drop d'un autre du groupe ne compte pas : le compteur, la case « Dernier drop » et les griffes sont à moi
    if (!mine) { if (state.fx) setGroupDrop({ id: Date.now(), img: cleanSrc(l.img), name }); return; }
    update((s) => ({ lastImg: l.img, last: name, lastRun: s.runs, leg: s.leg + 1 }));
    if (!state.fx) return;
    const w = wrapRef.current;
    if (!w) return;
    const z = state.scale / 100 || 1;
    const box = w.getBoundingClientRect();
    const spot = (sel: string, size: number): DropTarget | null => {
      const el = w.querySelector(sel);
      if (!el) return null;
      const r = el.getBoundingClientRect();
      return { x: (r.left + r.width / 2 - box.left) / z, y: (r.top + r.height / 2 - box.top) / z, size };
    };
    const inClaws = back.loaded && state.clawLeg;
    const target = (inClaws && spot('.held', 68)) || spot('.cell.last .icon', 36) || { x: 280, y: 200, size: 36 };
    // 80 % de la largeur de l'overlay, centrée sur le compteur (et le dragon) sans sortir par le haut de la source
    const W = w.offsetWidth || 560, H = w.offsetHeight || 400;
    const size = Math.round(W * 0.8);
    setBig({ id: Date.now(), img: cleanSrc(l.img), name, run, target, stage: { x: W / 2, y: Math.max(H / 2, size / 2 - 6), size } });
  };
  dropRef.current = drop;
  const endBig = useCallback(() => setBig(null), []);

  // couleur de la difficulté, utilisée par toute la feuille de style
  const diffColor = ({ 'Rêve': look.reveColor, 'Paradoxe': look.paradoxeColor, 'Cauchemar': look.cauchemarColor })[state.diff] || COLORS[state.diff];
  useEffect(() => { document.documentElement.style.setProperty('--c', diffColor); }, [diffColor]);
  // pour piloter la salle depuis la console d'OBS
  useEffect(() => {
    const w = window as unknown as { setRoom?: (n: number) => void };
    w.setRoom = (n) => update({ room: n });
    return () => { delete w.setRoom; };
  }, [update]);

  const dragon = dragonSources(state, mine);
  const back = useImageStatus(dragon.back);
  const imgW = Math.round(520 * look.imgSize / 100);
  const layer = { width: imgW, left: (560 - imgW) / 2, top: look.imgY };
  const heldSrc = cleanSrc(state.lastImg);
  // la légende tenue n'apparaît en « pop » que pour un drop, pas au chargement de la page
  const mounted = useRef(false);
  useEffect(() => { mounted.current = true; }, []);

  // « Seulement en songe » : le compteur s'efface hors des Songes (il reste cliquable, et revient quand les réglages sont ouverts)
  const away = !shared && !!snap && isAway(snap, state, Date.now());
  const wrapCls = ['wrap', back.loaded && 'has-drac', !state.fx && 'no-fx-w', state.clawLeg && 'claw-leg', away && 'away'];
  return (
    <div id="app" ref={app} className={open ? 'open' : undefined}>
      <div ref={wrapRef} className={wrapCls.filter(Boolean).join(' ')} data-testid="wrap"
        style={{ ...styleVars(look), zoom: state.scale / 100, paddingTop: back.loaded ? look.imgSpace : undefined }}>
        {dragon.back && <img className="drac" src={dragon.back} alt="" style={layer} onLoad={back.onLoad} onError={back.onError} />}
        <HeldLegend key={heldSrc + (big ? '~' : '')} src={heldSrc} pop={mounted.current && state.fx} wait={!!big} />
        {dragon.back && dragon.front && <img className="drac front" src={dragon.front} alt="" style={layer} />}
        {big && <BigDrop key={big.id} {...big} onDone={endBig} />}
        <Counter state={state} runPulse={runPulse} groupDrop={groupDrop} auto={!!status?.ok} onClick={demo ? undefined : () => setOpen((o) => !o)} />
      </div>
      {open && (
        <Settings
          state={state}
          update={update}
          legends={legends}
          sources={snap?.sources ?? []}
          status={status}
          onDrop={drop}
          chars={chars}
          onSaveChars={saveMyChars}
          onNewRun={newRun}
          onReconnect={reconnect}
          onClose={() => { setOpen(false); if (app.current) app.current.scrollTop = 0; }}
          onReset={reset}
          onDisplay={changeDisplay}
        />
      )}
    </div>
  );
}
