import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { saveStyle, type Images } from '../../lib/api';
import { MULTI_STYLE, multiStyle, type AtelierMessage, type MultiMessage, type MultiStyle } from '../../lib/style';

type StyleKind = 'songes' | 'forge';
import { Atelier, Group, Preview, Slider } from './Atelier';

const MODES: [MultiStyle['defaultMode'], string][] = [['songes', 'Songes'], ['forge', 'Forge'], ['rien', 'Rien']];
const PRIORITIES: [MultiStyle['priority'], string][] = [['songes', 'Songes'], ['forge', 'Forge']];
const TRANSITIONS: [MultiStyle['transition'], string][] = [['fondu', 'Fondu'], ['glisse', 'Glissé'], ['aucune', 'Aucune']];
const TABS: [StyleKind, string][] = [['songes', 'Songes Infinis'], ['forge', 'Forgemagie']];

function Chips<T extends string>({ label, value, options, onChange }: { label: string; value: T; options: [T, string][]; onChange: (v: T) => void }) {
  return (
    <div className="multi-row">
      <span>{label}</span>
      <div className="chips" role="radiogroup" aria-label={label}>
        {options.map(([v, name]) => (
          <button key={v} type="button" role="radio" aria-checked={value === v} className={'chip' + (value === v ? ' on' : '')} onClick={() => onChange(v)}>{name}</button>
        ))}
      </div>
    </div>
  );
}

/** Réglages de bascule du multi, lus puis enregistrés sur la clé (comme l'apparence de l'atelier). */
function useMultiSettings(myKey: string, url: string | null | undefined) {
  const [rules, setRules] = useState<MultiStyle | null>(null);
  const [status, setStatus] = useState<{ text: string; err?: boolean }>({ text: '' });
  const dirty = useRef(false);
  useEffect(() => {
    if (!url) { setRules(multiStyle({})); return; }
    let alive = true;
    fetch(url).then((r) => (r.ok ? r.json() : {})).catch(() => ({})).then((d) => { if (alive) setRules(multiStyle(d)); });
    return () => { alive = false; };
  }, [url]);
  useEffect(() => {
    if (!rules || !dirty.current) return;
    setStatus({ text: 'Enregistrement…' });
    const id = setTimeout(() => {
      saveStyle(myKey, 'multi', rules as unknown as Record<string, unknown>).then(
        () => setStatus({ text: 'Enregistré. Dans OBS : clic droit sur la source > Actualiser pour le voir.' }),
        () => setStatus({ text: "L'enregistrement a échoué. Réessaie dans un instant.", err: true }),
      );
    }, 600);
    return () => clearTimeout(id);
  }, [rules, myKey]);
  const set = (p: Partial<MultiStyle>) => { dirty.current = true; setRules((r) => ({ ...r!, ...p })); };
  return { rules, set, status };
}

/**
 * Onglet Multi de Mon overlay : comment l'overlay multi bascule, l'apparence des deux overlays,
 * et un seul aperçu qui montre l'un ou l'autre.
 */
export function MultiAtelier({ myKey, images, error, onImages }: { myKey: string; images: Images; error: string; onImages: (p: Partial<Images>) => void }) {
  const { rules, set, status } = useMultiSettings(myKey, images.styles?.multi);
  const [tab, setTab] = useState<StyleKind>('songes');
  // l'aperçu montre l'overlay de l'onglet ouvert, sauf si on choisit d'en voir un autre
  const [show, setShow] = useState<StyleKind>('songes');
  const [looks, setLooks] = useState<Partial<Record<StyleKind, AtelierMessage>>>({});
  const onMessage = useCallback((m: AtelierMessage) => setLooks((l) => ({ ...l, [m.kind!]: m })), []);
  const msgs = useMemo(() => {
    const multi: MultiMessage | null = rules ? { type: 'atelier-multi', style: rules as unknown as Record<string, unknown>, show } : null;
    return [looks.songes, looks.forge, multi].filter(Boolean);
  }, [looks, rules, show]);

  if (!rules) return <p className="muted">Chargement…</p>;
  const pickTab = (k: StyleKind) => { setTab(k); setShow(k); };
  return (
    <div className="atelier multi-atelier" data-testid="atelier-multi">
      <div className="atelier-controls">
        <Group title="Bascule">
          <Chips label="Affiché par défaut" value={rules.defaultMode} options={MODES} onChange={(v) => set({ defaultMode: v })} />
          <Chips label="Si les deux sont à l'écran" value={rules.priority} options={PRIORITIES} onChange={(v) => set({ priority: v })} />
          <Chips label="Transition" value={rules.transition} options={TRANSITIONS} onChange={(v) => set({ transition: v })} />
          <Slider label="Retour au défaut après" value={rules.backSec} min={2} max={30} unit=" s" onChange={(n) => set({ backSec: n })} />
          <p className="muted">« Rien » : la source reste vide hors des Songes et de la forge. Tant que le suivi automatique n'est pas branché, l'overlay par défaut reste affiché.</p>
          <div className="atelier-foot">
            <span className={'save' + (status.err ? ' err' : '')} role="status" data-testid="multi-save">{status.text}</span>
            <button type="button" className="ghost small" onClick={() => set(MULTI_STYLE)}>Bascule par défaut</button>
          </div>
        </Group>

        <div className="kinds multi-tabs" role="tablist" aria-label="Apparence">
          {TABS.map(([k, label]) => (
            <button key={k} type="button" role="tab" aria-selected={tab === k} className={tab === k ? undefined : 'ghost'} onClick={() => pickTab(k)}>Apparence {label}</button>
          ))}
        </div>
        {/* les deux restent montés : l'aperçu a toujours l'apparence des deux */}
        {TABS.map(([k]) => (
          <div key={k} hidden={tab !== k}>
            <Atelier kind={k} myKey={myKey} images={images} error={error} onImages={onImages} onMessage={onMessage} />
          </div>
        ))}
      </div>
      <div className="multi-preview">
        <Preview src="/multi?atelier=1" msgs={msgs} title="Aperçu de mon overlay multi" />
        <div className="stage-bg" role="radiogroup" aria-label="Overlay montré dans l'aperçu">
          {TABS.map(([k, label]) => (
            <button key={k} type="button" role="radio" aria-checked={show === k} className={show === k ? undefined : 'ghost'} onClick={() => setShow(k)}>{label}</button>
          ))}
        </div>
      </div>
    </div>
  );
}
