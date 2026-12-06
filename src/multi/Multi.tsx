import { useEffect, useMemo, useState } from 'react';
import { Overlay } from '../overlay/Overlay';
import { Forge } from '../forge/Forge';
import { Farm } from '../farm/Farm';
import { TICK_MS } from '../forge/tracker';
import { onImages } from '../lib/api';
import { isAtelier, MULTI_MODES, multiStyle, parseOrder, useMultiMessage, useStyleFile, type MultiStyle } from '../lib/style';
import { pickMode, SharedLoop, type MultiMode } from './sharedLoop';

type Choice = 'auto' | MultiMode;
const CHOICES: [Choice, string][] = [['auto', 'Auto'], ['songes', 'Songes'], ['forge', 'Forge'], ['farm', 'Farm']];
const NO_PANEL: Record<MultiMode, boolean> = { songes: false, forge: false, farm: false };

/** Réglages du multi enregistrés sur la clé (onglet Multi de Mon overlay), lus à l'ouverture. */
function useMultiStyleUrl(key: string | null) {
  const [url, setUrl] = useState<string | null>(null);
  useEffect(() => {
    if (!key) return;
    return onImages(key, (d) => setUrl(d.styles?.multi ?? null));
  }, [key]);
  return url;
}

/**
 * Overlay multi pour OBS (/multi?k=CLE) : le compteur des Songes, la carte de forgemagie et le farm dans une seule source.
 * Il montre l'écran lu dans la capture du jeu (pour le farm : un gain compté il y a peu), selon les réglages de l'onglet
 * Multi (défaut, ordre de priorité, transition). Chaque overlay garde ses réglages ; la connexion OBS est commune.
 * Avec ?atelier=1, c'est l'aperçu de la page Mon overlay : tout vient de la page, rien ne se connecte à OBS.
 */
export function Multi({ myKey, shared: given }: { myKey: string | null; shared?: SharedLoop }) {
  const [preview] = useState(isAtelier);
  const [shared] = useState(() => given ?? new SharedLoop());
  const msg = useMultiMessage();
  const saved = useStyleFile(useMultiStyleUrl(preview ? null : myKey));
  const rules: MultiStyle = multiStyle(preview ? msg?.style : saved);
  const [auto, setAuto] = useState<MultiMode | null>(rules.defaultMode === 'rien' ? 'songes' : rules.defaultMode);
  // dans Interagir, on peut forcer l'un ou l'autre pour le régler (jamais gardé : au rechargement, retour en Auto)
  const [choice, setChoice] = useState<Choice>('auto');
  const [panel, setPanel] = useState<Record<MultiMode, boolean>>(NO_PANEL);

  const { defaultMode, order, backSec } = rules;
  useEffect(() => {
    if (preview) return;
    const ranked = parseOrder(order);
    (window as unknown as { __multi: SharedLoop }).__multi = shared;   // débogage depuis la console d'OBS (__multi.timings())
    const id = setInterval(() => {
      void shared.tick();
      const active = shared.loopSnapshot().activeSince > 0;
      const seen = Object.fromEntries(MULTI_MODES.map((m) => [m, shared.seenAt(m)]));
      setAuto(pickMode(Date.now(), seen, active, { defaultMode, order: ranked, holdMs: backSec * 1000 }));
    }, TICK_MS);
    return () => clearInterval(id);
  }, [shared, preview, defaultMode, order, backSec]);
  useEffect(() => () => { if (!given) shared.dispose(); }, [shared, given]);

  const { songes: onSonges, forge: onForge, farm: onFarm } = useMemo(() => Object.fromEntries(MULTI_MODES.map((m) => [m,
    (o: boolean) => setPanel((p) => (p[m] === o ? p : { ...p, [m]: o }))])) as Record<MultiMode, (open: boolean) => void>, []);

  // un panneau ouvert reste à l'écran, même si le jeu change pendant qu'on règle
  const open: MultiMode | null = MULTI_MODES.find((m) => panel[m]) ?? null;
  const mode = preview ? msg?.show ?? 'songes' : choice !== 'auto' ? choice : open ?? auto;

  const layer = (m: MultiMode) => 'multi-layer' + (mode === m ? '' : ' off');
  const loop = preview ? null : shared;
  return (
    <div className={'multi t-' + rules.transition}>
      <div className={layer('songes')} data-testid="multi-songes" aria-hidden={mode !== 'songes'}>
        <Overlay demo={preview} myKey={myKey} shared={loop} onPanel={onSonges} />
      </div>
      <div className={layer('forge')} data-testid="multi-forge" aria-hidden={mode !== 'forge'}>
        <Forge demo={preview} myKey={myKey} shared={loop} onPanel={onForge} />
      </div>
      <div className={layer('farm')} data-testid="multi-farm" aria-hidden={mode !== 'farm'}>
        <Farm demo={preview} myKey={myKey} shared={loop} onPanel={onFarm} />
      </div>
      {!preview && (
        <nav className="multi-switch" aria-label="Overlay affiché">
          {CHOICES.map(([c, label]) => (
            <button key={c} type="button" aria-pressed={choice === c} onClick={() => setChoice(c)}>{label}</button>
          ))}
        </nav>
      )}
    </div>
  );
}
