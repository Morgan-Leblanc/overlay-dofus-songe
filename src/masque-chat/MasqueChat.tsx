import { useDeferredValue, useEffect, useMemo, useRef, useState, type DragEvent } from 'react';
import { Layout } from '../site/Layout';
import { useCopy } from '../site/useCopy';
import { applyMask, bgLumaLimit, DEFAULT_SETTINGS, estimateBackground, estimateLineHeight, MODES, type MaskColor, type MaskSettings, type Mode } from './algorithm';
import { isHex, rgbToHex } from './color';
import { MAX_COLORS, PRESETS, SUGGESTIONS } from './presets';
import { drawSample, SAMPLE_LINE_HEIGHT } from './sample';
import { generateShader, SHADER_FILENAME } from './shader';
import { loadSettings, normHex, saveSettings } from './storage';
import './masque-chat.css';

const MODE_HELP: Record<Mode, string> = {
  0: 'Transparente partout, sauf une bande sur chaque ligne cachée, remplie avec le fond pris juste au-dessus et en dessous. Le raccord suit le décor qui bouge sous le chat.',
  1: 'Pareil, mais la bande est toujours de la couleur de remplissage.',
  2: 'Pareil, mais la bande montre la ligne très floutée.',
  3: 'Le filtre ressort toute la zone, lignes cachées remplies avec le fond auto. Pour une copie qui remplace le chat.',
  4: 'Le filtre ressort toute la zone, lignes cachées découpées (transparentes).',
};

/** Les pixels d'un fichier image (déposé, collé ou choisi). */
async function readImage(file: Blob): Promise<ImageData | null> {
  // valeurs brutes du fichier, sans conversion de profil couleur : ce sont elles qu'OBS verra dans la capture
  const bmp = await createImageBitmap(file, { colorSpaceConversion: 'none' });
  const cv = document.createElement('canvas');
  cv.width = bmp.width; cv.height = bmp.height;
  const g = cv.getContext('2d');
  if (!g) return null;
  g.drawImage(bmp, 0, 0);
  return g.getImageData(0, 0, bmp.width, bmp.height);
}

/** Une image en pixels, cliquable pour la pipette. */
function PixelCanvas({ img, label, onPick, onHover, picking }: {
  img: { width: number; height: number; data: Uint8ClampedArray | Uint8Array }; label: string;
  onPick?: (x: number, y: number) => void; onHover?: (x: number, y: number) => void; picking?: boolean;
}) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const cv = ref.current;
    const g = cv?.getContext('2d');
    if (!cv || !g) return;
    cv.width = img.width; cv.height = img.height;
    g.putImageData(new ImageData(new Uint8ClampedArray(img.data), img.width, img.height), 0, 0);
  }, [img]);
  const at = (e: { clientX: number; clientY: number }, f?: (x: number, y: number) => void) => {
    const r = ref.current!.getBoundingClientRect();
    if (!f || !r.width) return;
    f(Math.min(img.width - 1, Math.floor((e.clientX - r.left) / r.width * img.width)), Math.min(img.height - 1, Math.floor((e.clientY - r.top) / r.height * img.height)));
  };
  return (
    <canvas ref={ref} aria-label={label} role="img" className={picking ? 'picking' : undefined}
      onClick={(e) => at(e, onPick)} onMouseMove={(e) => at(e, onHover)} />
  );
}

/** Une couleur à cacher : case, pastille, code hexa, libellé, pipette, retrait. */
function ColorRow({ c, i, picking, onChange, onPick, onRemove }: {
  c: MaskColor; i: number; picking: boolean; onChange: (c: MaskColor) => void; onPick: () => void; onRemove: () => void;
}) {
  const [draft, setDraft] = useState(c.hex);
  useEffect(() => setDraft(c.hex), [c.hex]);
  const ok = isHex(draft);
  const preset = PRESETS.find((p) => p.id === c.presetId);
  return (
    <li className={'mc-color' + (c.on ? '' : ' off')}>
      <input type="checkbox" checked={c.on} onChange={(e) => onChange({ ...c, on: e.target.checked })} aria-label={`Cacher la couleur ${i + 1}`} />
      <span className="swatch" style={{ background: ok ? normHex(draft) : 'transparent' }} aria-hidden="true" />
      <input className={'hex' + (ok ? '' : ' bad')} value={draft} spellCheck={false} maxLength={7} aria-label={`Code de la couleur ${i + 1}`} aria-invalid={!ok}
        onChange={(e) => { const v = e.target.value.trim(); setDraft(v); if (isHex(v) && v.replace('#', '').length === 6) onChange({ ...c, hex: normHex(v), presetId: undefined }); }}
        onBlur={() => { if (isHex(draft)) onChange({ ...c, hex: normHex(draft) }); else setDraft(c.hex); }} />
      <input className="name" value={c.label} placeholder="Libellé (Privé, Guilde…)" maxLength={40} aria-label={`Libellé de la couleur ${i + 1}`}
        onChange={(e) => onChange({ ...c, label: e.target.value })} />
      <button type="button" className={'ghost icon' + (picking ? ' on' : '')} onClick={onPick} aria-pressed={picking} title="Prendre la couleur sur la capture">Pipette</button>
      <button type="button" className="ghost icon" onClick={onRemove} aria-label={`Retirer la couleur ${i + 1}`}>Retirer</button>
      {preset && preset.confidence === 'faible' && <small className="hint">Couleur d'origine supposée : à vérifier à la pipette.</small>}
      {preset && (preset.id === 'commerce' || preset.id === 'recrutement') && <small className="hint">Proche du blanc : risque de cacher d'autres lignes.</small>}
    </li>
  );
}

export function MasqueChat() {
  const [s, setS] = useState<MaskSettings>(loadSettings);
  useEffect(() => saveSettings(s), [s]);
  const set = (p: Partial<MaskSettings>) => setS((o) => ({ ...o, ...p }));

  const [img, setImg] = useState<ImageData | null>(null);
  const [detected, setDetected] = useState<{ bg: string; lh: number | null } | null>(null);
  const [pick, setPick] = useState<number | 'fill' | null>(null);
  const [hover, setHover] = useState<string | null>(null);
  const [err, setErr] = useState('');
  const [drag, setDrag] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);

  const view = useDeferredValue(s);
  const result = useMemo(() => (img ? applyMask(img, view) : null), [img, view]);
  const hiddenLines = useMemo(() => {
    // bandes cachées, en fusionnant celles séparées par moins d'une demi-ligne (petits trous du masque)
    if (!result) return 0;
    let n = 0, last = -Infinity;
    result.rows.forEach((r, y) => { if (!r) return; if (y - last > view.lineHeight / 2) n++; last = y; });
    return n;
  }, [result, view.lineHeight]);
  const shader = useMemo(() => generateShader(s), [s]);
  const [copyLabel, copy] = useCopy('Copier le code');

  /** Nouvelle capture : on devine le fond (remplissage) et la hauteur de ligne. */
  const takeImage = (d: ImageData | null, knownLh?: number) => {
    if (!d) { setErr("Ton navigateur n'a pas pu lire cette image."); return; }
    setErr('');
    setImg(d);
    const bg = estimateBackground(d);
    const lh = knownLh ?? estimateLineHeight(d, bg);
    setDetected({ bg: rgbToHex(bg), lh });
    setS((o) => ({ ...o, fill: rgbToHex(bg), bgMaxLuma: bgLumaLimit(bg), ...(lh ? { lineHeight: lh } : {}) }));
  };
  const loadFile = (f: Blob | null | undefined) => {
    if (!f || !f.type.startsWith('image/')) { setErr('Dépose une image (PNG, JPG…), une capture de ton chat.'); return; }
    readImage(f).then((d) => takeImage(d), () => setErr("Ton navigateur n'a pas pu lire cette image."));
  };
  useEffect(() => {
    const onPaste = (e: ClipboardEvent) => {
      const item = [...(e.clipboardData?.items ?? [])].find((i) => i.type.startsWith('image/'));
      if (item) { e.preventDefault(); loadFile(item.getAsFile()); }
    };
    addEventListener('paste', onPaste);
    return () => removeEventListener('paste', onPaste);
  });

  const onDrop = (e: DragEvent) => { e.preventDefault(); setDrag(false); loadFile(e.dataTransfer.files[0]); };

  const pixelHex = (x: number, y: number) => {
    if (!img) return '#000000';
    const i = (y * img.width + x) * 4;
    return rgbToHex({ r: img.data[i] / 255, g: img.data[i + 1] / 255, b: img.data[i + 2] / 255 });
  };
  const onPick = (x: number, y: number) => {
    if (pick === null) return;
    const hex = pixelHex(x, y);
    if (pick === 'fill') set({ fill: hex });
    else setColor(pick, { ...s.colors[pick], hex, presetId: undefined });
    setPick(null);
  };
  const setColor = (i: number, c: MaskColor) => setS((o) => ({ ...o, colors: o.colors.map((x, j) => (j === i ? c : x)) }));
  const addColor = (c: MaskColor) => {
    if (s.colors.length >= MAX_COLORS) return;
    set({ colors: [...s.colors, c] });
    if (c.hex === '#ffffff' && img) setPick(s.colors.length);   // « avec la pipette » : on enchaîne sur un clic
  };
  const removeColor = (i: number) => { set({ colors: s.colors.filter((_, j) => j !== i) }); setPick(null); };
  const missingPresets = PRESETS.filter((p) => !s.colors.some((c) => c.presetId === p.id));
  const full = s.colors.length >= MAX_COLORS;

  const download = () => {
    const url = URL.createObjectURL(new Blob([shader], { type: 'text/plain' }));
    const a = document.createElement('a');
    a.href = url; a.download = SHADER_FILENAME; a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  };

  const layerMode = MODES[s.mode].layer;
  const fillOk = isHex(s.fill);

  return (
    <Layout page="masque-chat">
      <section className="mc-hero">
        <h1>Masque du chat</h1>
        <p className="lede">Cache à l'antenne les messages privés, de guilde ou d'alliance de ton chat Dofus, d'après leur couleur. Un filtre OBS les recouvre image par image, sans aucun délai.</p>
        <p className="muted">Ta capture reste dans ton navigateur : elle n'est envoyée nulle part.</p>
      </section>

      <ol className="mc-steps-top">
        <li>
          <b>Dans Dofus, donne une couleur bien à part à chaque canal à cacher</b>
          <span>Dans les options du jeu, rubrique du chat, change la couleur des canaux Privé, Guilde, Alliance… puis recopie chaque code hexa ci-dessous. Choisis des couleurs vives, loin du gris des horodatages, du blanc du commerce et du jaune des infos :</span>
          <span className="sugg">{SUGGESTIONS.map((g) => <code key={g.hex} title={g.name}><i style={{ background: g.hex }} />{g.hex}</code>)}</span>
          <span className="muted">Tu peux aussi garder les couleurs d'origine : les préréglages ci-dessous partent de celles de Dofus 3, à vérifier à la pipette.</span>
        </li>
        <li><b>Dépose une capture de ton chat</b><span>Elle sert à régler et vérifier le masque.</span></li>
        <li><b>Télécharge le filtre et pose-le dans OBS</b><span>Le pas-à-pas est <a href="#obs">en bas de page</a>.</span></li>
      </ol>

      <div className="mc-work">
        <div className="mc-preview">
          {!img ? (
            <div className={'mc-drop' + (drag ? ' over' : '')} onDragOver={(e) => { e.preventDefault(); setDrag(true); }} onDragLeave={() => setDrag(false)} onDrop={onDrop}>
              <p><b>Dépose ici une capture de ton chat</b>, ou colle-la (Ctrl + V).</p>
              <div className="row">
                <button type="button" onClick={() => fileRef.current?.click()}>Choisir une image</button>
                <button type="button" className="ghost" onClick={() => takeImage(drawSample(), SAMPLE_LINE_HEIGHT)}>Essayer avec un exemple</button>
              </div>
              <p className="muted">Recadre la capture sur la zone du chat : c'est elle que le filtre verra dans OBS.</p>
            </div>
          ) : (
            <>
              <div className="mc-bar">
                <span>{img.width} × {img.height} px · <b>{hiddenLines} zone{hiddenLines > 1 ? 's' : ''} masquée{hiddenLines > 1 ? 's' : ''}</b></span>
                <span className="mc-hover">{pick !== null ? 'Clique sur la capture pour prendre la couleur' : 'Survole la capture pour lire une couleur'}{hover && <> · <i style={{ background: hover }} />{hover}</>}</span>
                <button type="button" className="ghost small" onClick={() => fileRef.current?.click()}>Changer d'image</button>
              </div>
              <figure>
                <figcaption>Avant</figcaption>
                <PixelCanvas img={img} label="Capture d'origine" picking={pick !== null} onPick={onPick} onHover={(x, y) => setHover(pixelHex(x, y))} />
              </figure>
              {result && (
                <>
                  <figure>
                    <figcaption>Après : ce que voit ton public</figcaption>
                    <PixelCanvas img={result.composite} label="Capture avec le masque appliqué" picking={pick !== null} onPick={onPick} onHover={(x, y) => setHover(pixelHex(x, y))} />
                  </figure>
                  <figure className="checker">
                    <figcaption>{layerMode ? 'La couche seule, posée par-dessus ta capture (le damier = transparent)' : 'La sortie du filtre (le damier = transparent)'}</figcaption>
                    <PixelCanvas img={result.output} label="Sortie du filtre sur fond damier" />
                  </figure>
                </>
              )}
            </>
          )}
          <input ref={fileRef} type="file" accept="image/*" hidden onChange={(e) => { loadFile(e.target.files?.[0]); e.target.value = ''; }} />
          {err && <p className="msg err" role="alert">{err}</p>}
        </div>

        <aside className="mc-panel" aria-label="Réglages du masque">
          <h2>Couleurs à cacher</h2>
          <ul className="mc-colors">
            {s.colors.map((c, i) => (
              <ColorRow key={i} c={c} i={i} picking={pick === i} onChange={(n) => setColor(i, n)} onRemove={() => removeColor(i)}
                onPick={() => setPick(pick === i ? null : i)} />
            ))}
          </ul>
          {!s.colors.length && <p className="muted">Aucune couleur : rien n'est caché.</p>}
          <div className="mc-add">
            <button type="button" className="ghost small" disabled={full} onClick={() => addColor({ hex: '#ffffff', on: true, label: '' })}>
              {img ? 'Ajouter une couleur (pipette)' : 'Ajouter une couleur'}
            </button>
            {missingPresets.map((p) => (
              <button key={p.id} type="button" className="chip" disabled={full} onClick={() => addColor({ hex: p.hex, on: true, label: p.label, presetId: p.id })}>
                <i style={{ background: p.hex }} />{p.label}
              </button>
            ))}
            {full && <small className="muted">6 couleurs au maximum (limite du filtre).</small>}
          </div>

          <h2>Remplissage</h2>
          <div role="radiogroup" aria-label="Mode" className="mc-modes">
            {MODES.map((m) => (
              <label key={m.value} className={s.mode === m.value ? 'on' : undefined}>
                <input type="radio" name="mode" checked={s.mode === m.value} onChange={() => set({ mode: m.value })} />
                <span><b>{m.label}{m.value === 0 && ' (conseillé)'}</b><small>{MODE_HELP[m.value]}</small></span>
              </label>
            ))}
          </div>
          <div className="mc-fill">
            <span className="swatch" style={{ background: fillOk ? s.fill : 'transparent' }} aria-hidden="true" />
            <label>Couleur du fond du chat
              <input className="hex" value={s.fill} maxLength={7} spellCheck={false} onChange={(e) => { const v = e.target.value.trim(); if (isHex(v)) set({ fill: normHex(v) }); }} aria-label="Couleur de remplissage" />
            </label>
            <button type="button" className={'ghost icon' + (pick === 'fill' ? ' on' : '')} aria-pressed={pick === 'fill'} disabled={!img} onClick={() => setPick(pick === 'fill' ? null : 'fill')}>Pipette</button>
            {detected && detected.bg !== s.fill && <button type="button" className="ghost small" onClick={() => set({ fill: detected.bg })}>Reprendre le fond détecté</button>}
          </div>
          <p className="muted small">{detected ? <>Fond détecté sur ta capture : <code>{detected.bg}</code>. </> : null}Sert au mode « couleur fixe » et de secours au fond auto.</p>

          <h2>Réglages fins</h2>
          <Slider label="Tolérance de couleur" value={s.tolerance} min={0} max={0.25} step={0.002} fmt={(v) => v.toFixed(3)} onChange={(v) => set({ tolerance: v })}
            help="Plus haut : rattrape les bords des lettres, mais risque de cacher des couleurs voisines." />
          <Slider label="Hauteur d'une ligne" value={s.lineHeight} min={4} max={80} step={1} fmt={(v) => v + ' px'} onChange={(v) => set({ lineHeight: v })}
            help={detected?.lh ? `Détectée sur ta capture : ${detected.lh} px. À la taille de la source dans OBS.` : "Écart entre deux lignes du chat, à la taille de la source dans OBS."} />
          <Slider label="Pixels colorés pour cacher une ligne" value={s.minHits} min={1} max={100} step={1} fmt={String} onChange={(v) => set({ minHits: v })}
            help="Plus bas : les messages très courts sont cachés aussi. Plus haut : moins de fausses alertes." />
          <details>
            <summary>Fond auto, avancé</summary>
            <Slider label="Luminosité max d'un pixel de fond" value={s.bgMaxLuma} min={0} max={1} step={0.01} fmt={(v) => v.toFixed(2)} onChange={(v) => set({ bgMaxLuma: v })}
              help="Les pixels plus clairs sont du texte et ne servent pas à calculer le fond." />
            <button type="button" className="ghost small" onClick={() => setS({ ...DEFAULT_SETTINGS, colors: s.colors })}>Remettre les réglages par défaut</button>
          </details>

          <h2>Le filtre pour OBS</h2>
          <div className="row">
            <button type="button" onClick={download}>Télécharger {SHADER_FILENAME}</button>
            <button type="button" className="ghost" onClick={() => copy(shader)}>{copyLabel}</button>
          </div>
          <p className="muted small">Tes réglages sont écrits dedans comme valeurs de départ ; tu peux encore les changer dans OBS.</p>
          <details><summary>Voir le code</summary><pre className="mc-code">{shader}</pre></details>
        </aside>
      </div>

      <h2 id="obs">Installer le filtre dans OBS</h2>
      <ol className="mc-howto">
        <li>Installe le plugin gratuit <b>obs-shaderfilter</b> (version d'Exeldro) depuis <a href="https://obsproject.com/forum/resources/obs-shaderfilter.1736/" target="_blank" rel="noreferrer">le site d'OBS</a>, puis redémarre OBS.</li>
        <li>Garde ta capture de jeu telle quelle. Clic droit dessus &gt; <b>Copier</b>, puis clic droit dans les sources &gt; <b>Coller (référence)</b> : la copie se place au-dessus.</li>
        <li>Rogne la copie sur la zone du chat : clic droit &gt; <b>Filtres</b> &gt; <b>+</b> &gt; <b>Rogner/Remplir</b> (ou Alt + glisser ses bords). Garde le même cadrage que ta capture d'essai.</li>
        <li>Toujours dans les filtres de la copie : <b>+</b> &gt; <b>User-defined shader</b> (Shader défini par l'utilisateur). Coche <b>Load shader text from file</b> et choisis <code>{SHADER_FILENAME}</code>. Ne coche pas « Use Effect File ».</li>
        <li>Place la copie <b>pile sur le chat d'origine</b> : même position, même taille (avec Rogner/Remplir, il suffit de ne pas la déplacer). Elle est transparente partout, sauf sur les lignes à cacher.</li>
        <li>Écris-toi un message privé en jeu : la ligne doit disparaître du stream. Ajuste au besoin la tolérance ou la hauteur de ligne dans les propriétés du filtre.</li>
      </ol>

      <h2>Bon à savoir</h2>
      <ul className="mc-limits">
        <li>Une ligne est cachée sur toute sa largeur. Un message qui passe sur plusieurs lignes est caché en entier : la suite a la même couleur.</li>
        <li>Si une autre ligne contient un mot dans une couleur cachée (un pseudo, un objet), elle peut être cachée aussi. Des couleurs vives et uniques évitent ça.</li>
        <li>Si tu changes la taille du chat ou de la police en jeu, refais une capture et retélécharge le filtre (la hauteur de ligne change).</li>
        <li>Mets le filtre sur la copie rognée, pas sur toute l'image du jeu : sur une zone de chat, il coûte peu ; sur un écran 1080p entier, beaucoup plus.</li>
        <li>Rien n'est lu ni envoyé : le filtre ne regarde que des couleurs, image par image, dans ton OBS.</li>
      </ul>
    </Layout>
  );
}

function Slider({ label, value, min, max, step, fmt, onChange, help }: {
  label: string; value: number; min: number; max: number; step: number; fmt: (v: number) => string; onChange: (v: number) => void; help: string;
}) {
  return (
    <label className="mc-slider">
      <span className="top"><span>{label}</span><output>{fmt(value)}</output></span>
      <input type="range" min={min} max={max} step={step} value={value} onChange={(e) => onChange(Number(e.target.value))} />
      <small>{help}</small>
    </label>
  );
}

