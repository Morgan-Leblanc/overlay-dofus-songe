import { useEffect, useRef, useState } from 'react';
import { useFarmDemo, useFarmMine, useFarmState, useFarmTrack } from './hooks';
import { farmStatus } from './tracker';
import { FarmCard } from './components/FarmCard';
import { FarmSettings } from './components/FarmSettings';
import { Vitrine } from './components/Vitrine';
import { VITRINE_SPACE } from './vitrine';
import type { SharedLoop } from '../multi/sharedLoop';
import { farmStyle, styleVars, useAtelierMessage, useFont, useStyleFile } from '../lib/style';

/**
 * Overlay OBS « Farm » : source Navigateur 580 × 1000, fond transparent. Les items suivis, leur compteur et leur objectif.
 * Clic droit sur la source > Interagir, puis clic sur la carte pour ouvrir les réglages.
 * Avec `dock`, la page ne montre que le panneau (dock personnalisé d'OBS) : elle partage les compteurs avec la source
 * mais ne lit pas l'écran elle-même (une seule lecture, donc pas de double comptage).
 */
export function Farm({ demo, myKey = null, dock = false, shared, onPanel }: {
  demo: boolean; myKey?: string | null; dock?: boolean;
  /** Overlay multi (/multi) : connexion OBS et capture partagées avec les Songes et la forge. */
  shared?: SharedLoop | null;
  onPanel?: (open: boolean) => void;
}) {
  const { state, update, setState } = useFarmState(demo);
  const atelier = useAtelierMessage('farm');
  const { styleUrl, chars } = useFarmMine(demo ? null : myKey);
  const styleRaw = useStyleFile(atelier ? null : styleUrl);
  const look = farmStyle(atelier ? atelier.style : styleRaw);
  useFont(look.font);
  const [open, setOpen] = useState(false);
  const [now, setNow] = useState(() => Date.now());
  const app = useRef<HTMLDivElement>(null);
  const since = useRef(Date.now()).current;
  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), 5000);
    return () => clearInterval(id);
  }, []);

  useFarmDemo(demo, setState);
  const { snap, reconnect, capture } = useFarmTrack(state, update, !demo && !dock, shared, chars);
  useEffect(() => { onPanel?.(open); }, [open, onPanel]);
  const status = snap ? farmStatus(snap, state, now) : null;
  // vitrine : seulement s'il y a au moins une image à montrer, sinon la carte garde sa place habituelle
  const vitrine = look.vitrine && state.items.some((i) => i.img);

  if (dock) {
    return (
      <div id="app" className="open farm-dock">
        <FarmSettings state={state} update={update} sources={[]} status={{ text: 'Page de contrôle : les compteurs sont partagés avec la source Farm.', ok: true }}
          onReconnect={() => {}} />
      </div>
    );
  }

  return (
    <div id="app" ref={app} className={open ? 'open' : undefined}>
      <div className={'wrap farm-wrap' + (look.fx ? '' : ' no-fx-w')} data-testid="farm-wrap"
        style={{ ...styleVars(look), zoom: look.scale / 100, paddingTop: vitrine ? VITRINE_SPACE : undefined }}>
        {vitrine && <Vitrine items={state.items} theme={look.theme} fx={look.fx} since={since} />}
        <FarmCard items={state.items} look={look} auto={!!status?.ok} onClick={demo ? undefined : () => setOpen((o) => !o)} />
      </div>
      {open && (
        <FarmSettings state={state} update={update} sources={snap?.sources ?? []} status={status} capture={capture}
          onReconnect={reconnect} onClose={() => { setOpen(false); if (app.current) app.current.scrollTop = 0; }} />
      )}
    </div>
  );
}
