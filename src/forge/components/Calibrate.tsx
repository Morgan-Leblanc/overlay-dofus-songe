import { useEffect, useRef, useState, type PointerEvent } from 'react';
import type { Region } from '../ocr';

interface Props {
  /** Capture de la source du jeu (data URL), null si OBS n'est pas connecté. */
  capture: () => Promise<string | null>;
  region: Region | null;
  onSave: (r: Region) => void;
  onCancel: () => void;
  /** Consigne au-dessus de la capture (par défaut : celle de la fenêtre de forgemagie). */
  hint?: string;
}

const FORGE_HINT = "Ouvre la forgemagie en jeu, puis trace un rectangle autour de toute la fenêtre (du titre « Joaillomager », « Forgemagie »… jusqu'au bas du tableau des effets).";

/** Entre 0 et 1, arrondi au dix-millième (un cadre lisible une fois gardé). */
const clamp = (v: number) => Math.round(Math.min(1, Math.max(0, v)) * 1e4) / 1e4;

/**
 * Cadrage d'une zone de la capture (fenêtre de forgemagie, chat pour l'overlay Farm) : on affiche une capture du jeu, le streamer trace un rectangle autour de
 * la fenêtre (de la barre de titre jusqu'en bas du tableau). La zone est gardée en fractions de la capture.
 */
export function Calibrate({ capture, region, onSave, onCancel, hint = FORGE_HINT }: Props) {
  const [shot, setShot] = useState<string | null | undefined>(undefined);   // undefined : capture en cours
  const [rect, setRect] = useState<Region | null>(region);
  const start = useRef<{ x: number; y: number } | null>(null);
  const box = useRef<HTMLDivElement>(null);

  const take = () => { setShot(undefined); void capture().then(setShot, () => setShot(null)); };
  useEffect(take, []);   // eslint-disable-line react-hooks/exhaustive-deps

  const at = (e: PointerEvent) => {
    const b = box.current!.getBoundingClientRect();
    return { x: clamp((e.clientX - b.left) / b.width), y: clamp((e.clientY - b.top) / b.height) };
  };
  const down = (e: PointerEvent) => {
    start.current = at(e);
    (e.target as Element).setPointerCapture?.(e.pointerId);
    setRect({ ...start.current, w: 0, h: 0 });
  };
  const move = (e: PointerEvent) => {
    const s = start.current;
    if (!s) return;
    const p = at(e);
    setRect({ x: Math.min(s.x, p.x), y: Math.min(s.y, p.y), w: clamp(Math.abs(p.x - s.x)), h: clamp(Math.abs(p.y - s.y)) });
  };
  const up = () => { start.current = null; };
  const valid = !!rect && rect.w > 0.02 && rect.h > 0.02;

  return (
    <div className="calibrate" data-testid="calibrate">
      <p className="hint">{hint}</p>
      {shot === undefined && <p className="hint">Capture du jeu…</p>}
      {shot === null && <p className="hint" style={{ color: '#ffb37a' }}>Pas de capture : le suivi auto doit être connecté à OBS.</p>}
      {shot && (
        <div className="shot" ref={box} onPointerDown={down} onPointerMove={move} onPointerUp={up} data-testid="shot">
          <img src={shot} alt="Capture du jeu" draggable={false} />
          {rect && <span className="sel" style={{ left: `${rect.x * 100}%`, top: `${rect.y * 100}%`, width: `${rect.w * 100}%`, height: `${rect.h * 100}%` }} />}
        </div>
      )}
      <div className="actions">
        <button type="button" className="pri" disabled={!valid} onClick={() => rect && onSave(rect)}>Enregistrer le cadre</button>
        <button type="button" onClick={take}>Nouvelle capture</button>
        <button type="button" onClick={onCancel}>Annuler</button>
      </div>
    </div>
  );
}
