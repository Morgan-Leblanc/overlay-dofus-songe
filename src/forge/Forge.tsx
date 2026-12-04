import { useCallback, useEffect, useRef, useState, type SyntheticEvent } from 'react';
import { useForgeDemo, useForgeImages, useForgeState, useForgeTrack } from './hooks';
import { forgeStatus } from './tracker';
import { ExoBurst, ForgeCard } from './components/ForgeCard';
import { ForgeSettings } from './components/ForgeSettings';
import { cleanImage } from './image';
import type { SharedLoop } from '../multi/sharedLoop';
import { FORGE_SCHEMA, forgeStyle, legacyLook, styleVars, useAtelierMessage, useFont, useStyleFile } from '../lib/style';

/** Largeur de la zone de l'overlay et de la carte (mêmes mesures que le compteur des Songes). */
const WRAP_W = 560;
const CARD_W = 520;
/** Les images se posent sur la carte : seul leur bas (le socle) mord sur le cadre, jamais sur le contenu. */
const OVERLAP = 14;

/**
 * Overlay OBS de forgemagie : source Navigateur 580 × 1000, fond transparent.
 * Clic droit sur la source > Interagir, puis clic sur la carte pour ouvrir les réglages.
 */
export function Forge({ demo, myKey = null, shared, onPanel }: {
  demo: boolean; myKey?: string | null;
  /** Mode double overlay (/multi) : connexion OBS et capture partagées avec les Songes. */
  shared?: SharedLoop | null;
  onPanel?: (open: boolean) => void;
}) {
  const { state: saved, update, setState } = useForgeState(demo);
  // apparence : celle de l'aperçu de l'atelier, sinon celle enregistrée sur la clé, sinon les anciens réglages gardés dans OBS
  const atelier = useAtelierMessage('forge');
  const mine = useForgeImages(demo ? null : myKey);
  const styleRaw = useStyleFile(atelier ? null : mine.style);
  const look = forgeStyle(atelier ? atelier.style : styleRaw ?? legacyLook(FORGE_SCHEMA, saved as unknown as Record<string, unknown>));
  const state = { ...saved, ...look };
  useFont(look.font);
  const [open, setOpen] = useState(false);
  const [burst, setBurst] = useState<{ label: string; n: number } | null>(null);
  const [now, setNow] = useState(() => Date.now());
  const app = useRef<HTMLDivElement>(null);
  const fx = useRef(state.fx);
  fx.current = state.fx;

  const announce = useCallback((label: string) => {
    if (fx.current) setBurst((b) => ({ label, n: (b?.n ?? 0) + 1 }));
  }, []);
  const burstMs = state.burstSec * 1000;
  useEffect(() => {
    if (!burst) return;
    const id = setTimeout(() => setBurst(null), burstMs);
    return () => clearTimeout(id);
  }, [burst, burstMs]);
  // « il y a 3 min » reste à jour
  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), 30_000);
    return () => clearInterval(id);
  }, []);

  useForgeDemo(demo, setState, announce);
  const { snap, reconnect, capture } = useForgeTrack(state, update, announce, !demo, shared);
  useEffect(() => { onPanel?.(open); }, [open, onPanel]);
  const status = snap ? forgeStatus(snap, state, now) : null;
  // images en haut de la carte, comme le dragon des Songes : celles de la page Mon overlay (?k=), sinon les anciennes du panneau
  const back = atelier ? atelier.back : mine.back || cleanImage(state.decorImg);
  const front = atelier ? atelier.front : mine.front || cleanImage(state.decorFrontImg);
  const decor = !!(back || front);
  const w = Math.round(CARD_W * state.decorSize / 100);
  // hauteur réelle des images (la plus haute des deux) : la place au-dessus de la carte en découle
  const [ratio, setRatio] = useState(0);
  useEffect(() => setRatio(0), [back, front]);
  const measure = (e: SyntheticEvent<HTMLImageElement>) => {
    const { naturalWidth: nw, naturalHeight: nh } = e.currentTarget;
    if (nw > 0) setRatio((r) => Math.max(r, nh / nw));
  };
  const h = Math.round(w * ratio);
  // « Hauteur des images » (decorY) : positif = l'image descend sur la carte
  const space = ratio ? Math.max(0, h - OVERLAP - state.decorY) : state.decorSpace;
  const layer = { width: w, left: (WRAP_W - w) / 2, top: ratio ? space + OVERLAP + state.decorY - h : state.decorY };

  return (
    <div id="app" ref={app} className={open ? 'open' : undefined}>
      <div className={'wrap forge-wrap' + (decor ? ' has-drac' : '') + (state.fx ? '' : ' no-fx-w')} data-testid="forge-wrap"
        style={{ ...styleVars(look), zoom: state.scale / 100, paddingTop: decor ? space : undefined, ['--burst' as string]: `${state.burstSec}s` }}>
        {back && <img className="drac" src={back} alt="" data-testid="decor" style={layer} onLoad={measure} />}
        {front && <img className="drac front" src={front} alt="" data-testid="decor-front" style={layer} onLoad={measure} />}
        <ForgeCard state={state} now={now} auto={!!status?.ok} onClick={demo ? undefined : () => setOpen((o) => !o)} />
        {burst && <ExoBurst key={burst.n} label={burst.label} />}
      </div>
      {open && (
        <ForgeSettings
          state={state}
          update={update}
          sources={snap?.sources ?? []}
          status={status}
          capture={capture}
          onTestExo={() => announce('1 PA')}
          onReconnect={reconnect}
          onClose={() => { setOpen(false); if (app.current) app.current.scrollTop = 0; }}
        />
      )}
    </div>
  );
}
