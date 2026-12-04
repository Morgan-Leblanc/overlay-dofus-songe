import { useEffect, useState } from 'react';
import { Overlay } from '../overlay/Overlay';
import { Forge } from '../forge/Forge';
import { TICK_MS } from '../forge/tracker';
import { fetchImages } from '../lib/api';
import { isAtelier, multiStyle, useMultiMessage, useStyleFile, type MultiStyle } from '../lib/style';
import { pickMode, SharedLoop, type MultiMode } from './sharedLoop';

type Choice = 'auto' | MultiMode;
const CHOICES: [Choice, string][] = [['auto', 'Auto'], ['songes', 'Songes'], ['forge', 'Forge']];

/** Réglages du multi enregistrés sur la clé (onglet Multi de Mon overlay) ; relus chaque minute. */
function useMultiStyleUrl(key: string | null) {
  const [url, setUrl] = useState<string | null>(null);
  useEffect(() => {
    if (!key) return;
    let alive = true;
    const load = () => fetchImages(key).then((d) => { if (alive) setUrl(d.styles?.multi ?? null); }, () => {});
    void load();
    const id = setInterval(load, 60_000);
    return () => { alive = false; clearInterval(id); };
  }, [key]);
  return url;
}

/**
 * Overlay multi pour OBS (/multi?k=CLE) : le compteur des Songes et la carte de forgemagie dans une seule source.
 * Il montre l'écran lu dans la capture du jeu, selon les réglages de l'onglet Multi (défaut, priorité, transition).
 * Chaque overlay garde ses réglages ; la connexion OBS est commune.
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
  const [panel, setPanel] = useState<Record<MultiMode, boolean>>({ songes: false, forge: false });

  const { defaultMode, priority, backSec } = rules;
  useEffect(() => {
    if (preview) return;
    const id = setInterval(() => {
      void shared.tick();
      const active = shared.loopSnapshot().activeSince > 0;
      setAuto(pickMode(Date.now(), shared.seenAt('songes'), shared.seenAt('forge'), active, { defaultMode, priority, holdMs: backSec * 1000 }));
    }, TICK_MS);
    return () => clearInterval(id);
  }, [shared, preview, defaultMode, priority, backSec]);
  useEffect(() => () => { if (!given) shared.dispose(); }, [shared, given]);

  // un panneau ouvert reste à l'écran, même si le jeu change pendant qu'on règle
  const open: MultiMode | null = panel.songes ? 'songes' : panel.forge ? 'forge' : null;
  const mode = preview ? msg?.show ?? 'songes' : choice !== 'auto' ? choice : open ?? auto;

  const layer = (m: MultiMode) => 'multi-layer' + (mode === m ? '' : ' off');
  return (
    <div className={'multi t-' + rules.transition}>
      <div className={layer('songes')} data-testid="multi-songes" aria-hidden={mode !== 'songes'}>
        <Overlay demo={preview} myKey={myKey} shared={preview ? null : shared}
          onPanel={(o) => setPanel((p) => (p.songes === o ? p : { ...p, songes: o }))} />
      </div>
      <div className={layer('forge')} data-testid="multi-forge" aria-hidden={mode !== 'forge'}>
        <Forge demo={preview} myKey={myKey} shared={preview ? null : shared}
          onPanel={(o) => setPanel((p) => (p.forge === o ? p : { ...p, forge: o }))} />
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
