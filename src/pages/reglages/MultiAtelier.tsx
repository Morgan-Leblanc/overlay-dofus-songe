import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { saveStyle, type Images } from '../../lib/api';
import { MULTI_STYLE, multiStyle, parseOrder, type AtelierMessage, type MultiMessage, type MultiMode, type MultiStyle } from '../../lib/style';
import { Atelier, Group, Preview, Slider } from './Atelier';

const NAMES: Record<MultiMode, string> = { songes: 'Songes', forge: 'Forge', farm: 'Farm' };
const MODES: [MultiStyle['defaultMode'], string][] = [['songes', 'Songes'], ['forge', 'Forge'], ['farm', 'Farm'], ['rien', 'Rien']];
const TRANSITIONS: [MultiStyle['transition'], string][] = [['fondu', 'Fondu'], ['glisse', 'Glissé'], ['aucune', 'Aucune']];
const TABS: [MultiMode, string][] = [['songes', 'Songes Infinis'], ['forge', 'Forgemagie'], ['farm', 'Farm']];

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

/**
 * Ordre de priorité quand plusieurs écrans sont lus en même temps : une liste numérotée, chaque overlay se monte ou se
 * descend d'un cran (boutons ↑ ↓, au clavier comme à la souris).
 */
function OrderPicker({ value, onChange }: { value: string; onChange: (v: string) => void }) {
  const order = parseOrder(value);
  const move = (i: number, d: -1 | 1) => {
    const next = [...order];
    [next[i], next[i + d]] = [next[i + d], next[i]];
    onChange(next.join(','));
  };
  return (
    <div className="multi-row">
      <span id="multi-order-label">Si plusieurs sont à l'écran</span>
      <ol className="multi-order" aria-labelledby="multi-order-label" data-testid="multi-order">
        {order.map((m, i) => (
          <li key={m}>
            <b aria-hidden="true">{i + 1}</b>
            <span>{NAMES[m]}</span>
            <button type="button" className="ghost small" aria-label={`Monter ${NAMES[m]}`} disabled={i === 0} onClick={() => move(i, -1)}>↑</button>
            <button type="button" className="ghost small" aria-label={`Descendre ${NAMES[m]}`} disabled={i === order.length - 1} onClick={() => move(i, 1)}>↓</button>
          </li>
        ))}
      </ol>
    </div>
  );
}

/** Réglages de bascule du multi, lus puis enregistrés sur la clé (comme l'apparence de l'atelier). */
function useMultiSettings(myKey: string, url: string | null | undefined) {
  const [rules, setRules] = useState<MultiStyle | null>(null);
  const [status, setStatus] = useState<{ text: string; err?: boolean }>({ text: '' });
  const dirty = useRef(false);
  useEffect(() => {
    // un réglage fait pendant le chargement n'est jamais écrasé par l'arrivée des réglages enregistrés
    if (!url) { setRules((r) => (dirty.current && r ? r : multiStyle({}))); return; }
    let alive = true;
    fetch(url).then((r) => (r.ok ? r.json() : {})).catch(() => ({})).then((d) => { if (alive && !dirty.current) setRules(multiStyle(d)); });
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
 * Onglet Multi de Mon overlay : comment l'overlay multi bascule, l'apparence des trois overlays,
 * et un seul aperçu qui montre l'un ou l'autre.
 */
export function MultiAtelier({ myKey, images, error, onImages }: { myKey: string; images: Images; error: string; onImages: (p: Partial<Images>) => void }) {
  const { rules, set, status } = useMultiSettings(myKey, images.styles?.multi);
  const [tab, setTab] = useState<MultiMode>('songes');
  // l'aperçu montre l'overlay de l'onglet ouvert, sauf si on choisit d'en voir un autre
  const [show, setShow] = useState<MultiMode>('songes');
  const [looks, setLooks] = useState<Partial<Record<MultiMode, AtelierMessage>>>({});
  const onMessage = useCallback((m: AtelierMessage) => setLooks((l) => ({ ...l, [m.kind!]: m })), []);
  const msgs = useMemo(() => {
    const multi: MultiMessage | null = rules ? { type: 'atelier-multi', style: rules as unknown as Record<string, unknown>, show } : null;
    return [looks.songes, looks.forge, looks.farm, multi].filter(Boolean);
  }, [looks, rules, show]);

  if (!rules) return <p className="muted">Chargement…</p>;
  const pickTab = (k: MultiMode) => { setTab(k); setShow(k); };
  return (
    <div className="atelier multi-atelier" data-testid="atelier-multi">
      <div className="atelier-controls">
        <Group title="Bascule">
          <Chips label="Affiché par défaut" value={rules.defaultMode} options={MODES} onChange={(v) => set({ defaultMode: v })} />
          <OrderPicker value={rules.order} onChange={(v) => set({ order: v })} />
          <Chips label="Transition" value={rules.transition} options={TRANSITIONS} onChange={(v) => set({ transition: v })} />
          <Slider label="Retour au défaut après" value={rules.backSec} min={2} max={30} unit=" s" onChange={(n) => set({ backSec: n })} />
          <p className="muted">Le farm compte comme « à l'écran » tant qu'un gain a été compté il y a moins de ce délai. « Rien » : la source reste vide hors des Songes, de la forge et du farm. Tant que le suivi automatique n'est pas branché, l'overlay par défaut reste affiché.</p>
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
        {/* tous restent montés : l'aperçu a toujours l'apparence des trois */}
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
