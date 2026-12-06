import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { saveStyle, type Images } from '../../lib/api';
import {
  FARM_STYLE, FONTS, FORGE_STYLE, SONGES_STYLE, farmStyle, forgeStyle, songesStyle,
  type AtelierMessage, type FarmStyle, type ForgeStyle, type SongesStyle, type StyleKind,
} from '../../lib/style';
import { ImageSlot } from './sections';

type AnyStyle = SongesStyle | ForgeStyle | FarmStyle;
type Patch = Partial<SongesStyle> & Partial<ForgeStyle> & Partial<FarmStyle>;
const DEFAULT_STYLE: Record<StyleKind, AnyStyle> = { songes: SONGES_STYLE, forge: FORGE_STYLE, farm: FARM_STYLE };
const NORMALIZE: Record<StyleKind, (raw: unknown) => AnyStyle> = { songes: songesStyle, forge: forgeStyle, farm: farmStyle };
/** Overlays dont la carte prend des images autour d'elle (pas l'overlay Farm). */
const HAS_IMAGES: Record<StyleKind, boolean> = { songes: true, forge: true, farm: false };
const PREVIEW: Record<StyleKind, string> = { songes: '/overlay', forge: '/forge', farm: '/farm' };

/** Couleurs du thème, montrées tant que la couleur n'est pas changée. */
const THEME_COLORS: Record<string, Record<string, string>> = {
  songes: { cardColor: '#17343c', textColor: '#ffffff', frameColor: '#ecebb8', accentColor: '#4fd6e0', reveColor: '#5fb4ff', paradoxeColor: '#9b7bff', cauchemarColor: '#ff4f6d' },
  parchemin: { cardColor: '#f4e7c5', textColor: '#3b2914', frameColor: '#e0b866', accentColor: '#e0b866', exoColor: '#1f74d1' },
  nuit: { cardColor: '#17343c', textColor: '#ffffff', frameColor: '#ffcf5a', accentColor: '#4fd6e0', exoColor: '#7fd0ff' },
};

const COLOR_FIELDS: Record<StyleKind, [string, string][]> = {
  songes: [['cardColor', 'Fond'], ['textColor', 'Texte'], ['frameColor', 'Cadre'], ['accentColor', 'Lueur'],
    ['reveColor', 'Rêve'], ['paradoxeColor', 'Paradoxe'], ['cauchemarColor', 'Cauchemar']],
  forge: [['cardColor', 'Fond'], ['textColor', 'Texte'], ['frameColor', 'Cadre'], ['accentColor', 'Barres'], ['exoColor', 'Exos']],
  farm: [['cardColor', 'Fond'], ['textColor', 'Texte'], ['frameColor', 'Cadre'], ['accentColor', 'Barres']],
};

const SHOW: Record<StyleKind, [string, string][]> = {
  songes: [['showLeg', 'Légendes'], ['showLast', 'Dernière légende'], ['showChests', 'Coffres'], ['clawLeg', 'Légende dans les griffes'], ['fx', 'Animations']],
  forge: [['showLines', "Lignes de l'objet"], ['showJet', 'Jet'], ['showReliquat', 'Reliquat'], ['showRunes', 'Runes'], ['showExos', 'Exos'],
    ['showLastExo', 'Dernier exo'], ['fx', 'Animations']],
  farm: [['showGoal', 'Objectif'], ['showBar', 'Barre de progression'], ['showIcons', 'Icônes'], ['showLevel', 'Niveau'], ['vitrine', 'Vitrine des items'], ['fx', 'Animations']],
};

/** Champs des images : mêmes réglages, noms différents d'un overlay à l'autre. */
const IMG_KEYS: Record<StyleKind, { size: string; space: string; y: string }> = {
  songes: { size: 'imgSize', space: 'imgSpace', y: 'imgY' },
  forge: { size: 'decorSize', space: 'decorSpace', y: 'decorY' },
  farm: { size: '', space: '', y: '' },
};

const ALL_FONTS_URL = 'https://fonts.googleapis.com/css2?' + FONTS.filter((f) => f.value !== 'rubik').map((f) => 'family=' + f.google).join('&') + '&display=swap';

/** Les polices de l'atelier, chargées une fois pour que chaque choix s'affiche dans sa police. */
function useAllFonts() {
  useEffect(() => {
    if (document.getElementById('atelier-fonts')) return;
    const link = document.createElement('link');
    link.id = 'atelier-fonts'; link.rel = 'stylesheet'; link.href = ALL_FONTS_URL;
    document.head.appendChild(link);
  }, []);
}

/** Lit l'apparence enregistrée (adresse donnée par /api/images). */
function useSavedStyle(kind: StyleKind, url: string | null | undefined) {
  const [style, setStyle] = useState<AnyStyle | null>(null);
  useEffect(() => {
    const norm = NORMALIZE[kind];
    if (!url) { setStyle(norm({})); return; }
    let alive = true;
    fetch(url).then((r) => (r.ok ? r.json() : {})).catch(() => ({})).then((d) => { if (alive) setStyle(norm(d)); });
    return () => { alive = false; };
  }, [kind, url]);
  return [style, setStyle] as const;
}

/** L'overlay lui-même, en mode démo, qui reçoit l'apparence et les images en direct (plusieurs messages pour le multi). */
export function Preview({ src, msgs, title = 'Aperçu de mon overlay' }: { src: string; msgs: unknown[]; title?: string }) {
  const box = useRef<HTMLDivElement>(null);
  const frame = useRef<HTMLIFrameElement>(null);
  const [w, setW] = useState(460);
  const [bg, setBg] = useState<'jeu' | 'sombre' | 'clair'>('jeu');
  const last = useRef(msgs);
  last.current = msgs;
  const send = () => { for (const m of last.current) frame.current?.contentWindow?.postMessage(m, location.origin); };
  useEffect(() => {
    const measure = () => { if (box.current) setW(box.current.clientWidth); };
    measure();
    addEventListener('resize', measure);
    // l'aperçu dit quand il est prêt : on lui renvoie l'apparence en cours
    const ready = (e: MessageEvent) => { if (e.origin === location.origin && (e.data as { type?: string })?.type === 'atelier-ready') send(); };
    addEventListener('message', ready);
    return () => { removeEventListener('resize', measure); removeEventListener('message', ready); };
  }, []);
  useEffect(send, [msgs]);
  const H = 820, k = Math.min(1, w / 580);
  return (
    <div className="atelier-preview">
      <div className={'stage ' + bg} ref={box} style={{ height: H * k }}>
        <iframe ref={frame} title={title} src={src}
          style={{ width: 580, height: H, transform: `scale(${k})` }} tabIndex={-1} />
      </div>
      <div className="stage-bg" role="radiogroup" aria-label="Fond de l'aperçu">
        {(['jeu', 'sombre', 'clair'] as const).map((b) => (
          <button key={b} type="button" role="radio" aria-checked={bg === b} className={bg === b ? undefined : 'ghost'} onClick={() => setBg(b)}>
            {b === 'jeu' ? 'Fond de jeu' : b === 'sombre' ? 'Sombre' : 'Clair'}
          </button>
        ))}
      </div>
    </div>
  );
}

export function Group({ title, children }: { title: string; children: ReactNode }) {
  return <fieldset className="atelier-group"><legend>{title}</legend>{children}</fieldset>;
}

export function Slider({ label, value, min, max, step = 1, unit, onChange }:
  { label: string; value: number; min: number; max: number; step?: number; unit: string; onChange: (n: number) => void }) {
  return (
    <label className="slider">
      <span>{label}</span>
      <input type="range" min={min} max={max} step={step} value={value} onChange={(e) => onChange(Number(e.target.value))} />
      <output>{value}{unit}</output>
    </label>
  );
}

/**
 * L'atelier : les images, la police, les couleurs, les tailles et les cases affichées, avec l'overlay en direct à côté.
 * Chaque changement s'enregistre tout seul sur la clé ; l'overlay dans OBS le prend quand on actualise la source.
 */
export function Atelier({ kind, myKey, images, error, onImages, onMessage }:
  {
    kind: StyleKind; myKey: string; images: Images; error: string; onImages: (p: Partial<Images>) => void;
    /** Onglet Multi : l'aperçu est celui de la page, l'atelier ne fait que lui donner l'apparence en cours. */
    onMessage?: (msg: AtelierMessage) => void;
  }) {
  useAllFonts();
  const [style, setStyle] = useSavedStyle(kind, images.styles?.[kind]);
  const [status, setStatus] = useState<{ text: string; err?: boolean }>({ text: '' });
  const dirty = useRef(false);

  // enregistrement automatique, un instant après le dernier changement
  useEffect(() => {
    if (!style || !dirty.current) return;
    setStatus({ text: 'Enregistrement…' });
    const id = setTimeout(() => {
      saveStyle(myKey, kind, style as unknown as Record<string, unknown>).then(
        () => setStatus({ text: 'Enregistré. Dans OBS : clic droit sur la source > Actualiser pour le voir.' }),
        () => setStatus({ text: "L'enregistrement a échoué. Réessaie dans un instant.", err: true }),
      );
    }, 600);
    return () => clearTimeout(id);
  }, [style, myKey, kind]);

  const back = kind === 'forge' ? images.forgeBack ?? null : images.back;
  const front = kind === 'forge' ? images.forgeFront ?? null : images.front;
  const msg = useMemo<AtelierMessage | null>(() => (style ? { type: 'atelier', kind, style: style as unknown as Record<string, unknown>, back, front } : null), [style, kind, back, front]);
  useEffect(() => { if (msg) onMessage?.(msg); }, [msg, onMessage]);
  const msgs = useMemo(() => [msg], [msg]);

  if (!style || !msg) return <p className="muted">Chargement de l'atelier…</p>;
  const s = style as AnyStyle & Record<string, unknown>;
  const set = (p: Patch) => { dirty.current = true; setStyle((cur) => ({ ...cur!, ...p } as AnyStyle)); };
  const theme = kind === 'songes' ? THEME_COLORS.songes : THEME_COLORS[(s as ForgeStyle | FarmStyle).theme];
  const imgs = IMG_KEYS[kind];
  const label = kind === 'forge' ? 'la carte' : 'le compteur';

  return (
    <div className={'atelier' + (onMessage ? ' solo' : '')} data-testid={'atelier-' + kind}>
      <div className="atelier-controls">
        {HAS_IMAGES[kind] && <Group title="Images">
          <ImageSlot myKey={myKey} slot={kind === 'forge' ? 'forgeBack' : 'back'} url={back} error={error}
            onChange={(u) => onImages(kind === 'forge' ? { forgeBack: u } : { back: u })}
            title={`Image derrière ${label}`}
            hint={`Elle dépasse au-dessus de ${label}. PNG transparent conseillé, large (1300 px ou plus), 4 Mo max.`} />
          <ImageSlot myKey={myKey} slot={kind === 'forge' ? 'forgeFront' : 'front'} url={front} error={error}
            onChange={(u) => onImages(kind === 'forge' ? { forgeFront: u } : { front: u })}
            title={`Image devant ${label} (optionnel)`}
            hint={`Même taille et même cadrage que la première : seules les parties qui passent devant ${label}, le reste transparent.`} />
          <Slider label="Largeur des images" value={s[imgs.size] as number} min={20} max={250} step={5} unit=" %" onChange={(n) => set({ [imgs.size]: n })} />
          {/* forgemagie : la place au-dessus suit la hauteur réelle des images */}
          {kind !== 'forge' && <Slider label="Place au-dessus" value={s[imgs.space] as number} min={0} max={600} step={10} unit=" px" onChange={(n) => set({ [imgs.space]: n })} />}
          <Slider label="Hauteur des images" value={s[imgs.y] as number} min={-300} max={300} step={5} unit=" px" onChange={(n) => set({ [imgs.y]: n })} />
          <p className="muted">N'envoie que des images que tu as le droit d'utiliser.</p>
        </Group>}

        {kind !== 'songes' && (
          <Group title="Thème">
            <div className="chips" role="radiogroup" aria-label="Thème">
              {(['parchemin', 'nuit'] as const).map((t) => (
                <button key={t} type="button" role="radio" aria-checked={(s as ForgeStyle | FarmStyle).theme === t}
                  className={'chip theme-' + t + ((s as ForgeStyle | FarmStyle).theme === t ? ' on' : '')} onClick={() => set({ theme: t })}>
                  {t === 'parchemin' ? 'Parchemin' : 'Nuit'}
                </button>
              ))}
            </div>
          </Group>
        )}

        <Group title="Police">
          <div className="chips fonts" role="radiogroup" aria-label="Police">
            {FONTS.map((f) => (
              <button key={f.value} type="button" role="radio" aria-checked={s.font === f.value} className={'chip' + (s.font === f.value ? ' on' : '')}
                style={{ fontFamily: f.family }} onClick={() => set({ font: f.value })}>{f.label}</button>
            ))}
          </div>
        </Group>

        <Group title="Couleurs">
          <div className="swatches">
            {COLOR_FIELDS[kind].map(([k, name]) => {
              const v = (s[k] as string) || theme[k];
              return (
                <label key={k} className={'swatch' + (s[k] ? ' changed' : '')}>
                  <input type="color" value={v} aria-label={'Couleur : ' + name} onChange={(e) => set({ [k]: e.target.value })} />
                  <span>{name}</span>
                  {s[k] ? <button type="button" className="reset" aria-label={'Couleur du thème : ' + name} onClick={() => set({ [k]: '' })}>×</button> : null}
                </label>
              );
            })}
          </div>
          <button type="button" className="ghost small" onClick={() => set(Object.fromEntries(COLOR_FIELDS[kind].map(([k]) => [k, ''])))}>Couleurs du thème</button>
        </Group>

        <Group title="Contenu">
          {kind === 'farm' ? (
            <>
              <label className="field">Titre (vide : pas de titre)
                <input type="text" maxLength={30} value={(s as FarmStyle).title} onChange={(e) => set({ title: e.target.value })} /></label>
              <div className="chips" role="radiogroup" aria-label="Disposition">
                {(['liste', 'grille'] as const).map((l) => (
                  <button key={l} type="button" role="radio" aria-checked={(s as FarmStyle).layout === l}
                    className={'chip' + ((s as FarmStyle).layout === l ? ' on' : '')} onClick={() => set({ layout: l })}>{l === 'liste' ? 'Liste' : 'Grille'}</button>
                ))}
              </div>
            </>
          ) : kind === 'forge' ? (
            <>
              <label className="field">Titre
                <input type="text" maxLength={30} value={(s as ForgeStyle).title} onChange={(e) => set({ title: e.target.value })} /></label>
              <Slider label="Lignes affichées" value={(s as ForgeStyle).maxLines} min={1} max={12} unit="" onChange={(n) => set({ maxLines: n })} />
              <Slider label="Annonce d'exo" value={(s as ForgeStyle).burstSec} min={2} max={30} unit=" s" onChange={(n) => set({ burstSec: n })} />
            </>
          ) : (
            <label className="field">Nom de la case des coffres
              <input type="text" maxLength={16} value={(s as SongesStyle).chestLabel} onChange={(e) => set({ chestLabel: e.target.value })} /></label>
          )}
          <Slider label="Taille de l'overlay" value={s.scale} min={50} max={200} step={5} unit=" %" onChange={(n) => set({ scale: n })} />
          <div className="toggles">
            {SHOW[kind].map(([k, name]) => (
              <label key={k}><input type="checkbox" checked={!!s[k]} onChange={(e) => set({ [k]: e.target.checked })} /> {name}</label>
            ))}
          </div>
        </Group>

        <div className="atelier-foot">
          <span className={'save' + (status.err ? ' err' : '')} role="status" data-testid="atelier-save">{status.text}</span>
          <button type="button" className="ghost small" onClick={() => set(DEFAULT_STYLE[kind])}>Tout remettre par défaut</button>
        </div>
      </div>
      {!onMessage && <Preview src={PREVIEW[kind] + '?demo=1&atelier=1'} msgs={msgs} />}
    </div>
  );
}
