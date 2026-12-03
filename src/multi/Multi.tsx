import { useEffect, useState } from 'react';
import { Overlay } from '../overlay/Overlay';
import { Forge } from '../forge/Forge';
import { TICK_MS } from '../forge/tracker';
import { pickMode, SharedLoop, type MultiMode } from './sharedLoop';

type Choice = 'auto' | MultiMode;
const CHOICES: [Choice, string][] = [['auto', 'Auto'], ['songes', 'Songes'], ['forge', 'Forge']];

/**
 * Overlay double pour OBS (/multi?k=CLE) : le compteur des Songes et la carte de forgemagie dans une seule source.
 * Le compteur des Songes par défaut ; la carte de forge prend sa place quand la fenêtre de forgemagie est lue.
 * Chaque overlay garde ses réglages ; la connexion OBS est commune.
 */
export function Multi({ myKey, shared: given }: { myKey: string | null; shared?: SharedLoop }) {
  const [shared] = useState(() => given ?? new SharedLoop());
  const [auto, setAuto] = useState<MultiMode>('songes');
  // dans Interagir, on peut forcer l'un ou l'autre pour le régler (jamais gardé : au rechargement, retour en Auto)
  const [choice, setChoice] = useState<Choice>('auto');
  const [panel, setPanel] = useState<Record<MultiMode, boolean>>({ songes: false, forge: false });

  useEffect(() => {
    const id = setInterval(() => {
      void shared.tick();
      const active = shared.loopSnapshot().activeSince > 0;
      setAuto(pickMode(Date.now(), shared.seenAt('songes'), shared.seenAt('forge'), active));
    }, TICK_MS);
    return () => { clearInterval(id); if (!given) shared.dispose(); };
  }, [shared, given]);

  // un panneau ouvert reste à l'écran, même si le jeu change pendant qu'on règle
  const [held, setHeld] = useState<MultiMode | null>(null);
  const open = panel.songes ? 'songes' : panel.forge ? 'forge' : null;
  useEffect(() => { if (open) setHeld(open); else setHeld(null); }, [open]);
  const mode = choice !== 'auto' ? choice : held ?? auto;

  const layer = (m: MultiMode) => 'multi-layer' + (mode === m ? '' : ' off');
  return (
    <>
      <div className={layer('songes')} data-testid="multi-songes" aria-hidden={mode !== 'songes'}>
        <Overlay demo={false} myKey={myKey} shared={shared} onPanel={(o) => setPanel((p) => (p.songes === o ? p : { ...p, songes: o }))} />
      </div>
      <div className={layer('forge')} data-testid="multi-forge" aria-hidden={mode !== 'forge'}>
        <Forge demo={false} myKey={myKey} shared={shared} onPanel={(o) => setPanel((p) => (p.forge === o ? p : { ...p, forge: o }))} />
      </div>
      <nav className="multi-switch" aria-label="Overlay affiché">
        {CHOICES.map(([c, label]) => (
          <button key={c} type="button" aria-pressed={choice === c} onClick={() => setChoice(c)}>{label}</button>
        ))}
      </nav>
    </>
  );
}
