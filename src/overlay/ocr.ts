// Lecture du texte de la capture : Tesseract.js, chargé à la demande depuis un CDN (rien à installer chez le streamer).

export interface OcrBox { x0: number; y0: number; x1: number; y1: number }
export interface OcrWord { text: string; bbox: OcrBox }
export interface OcrLine { text: string; bbox: OcrBox; /** Mots de la ligne et leur position (fenêtre de fin de combat du farm). */ words?: OcrWord[] }

export interface OcrEngine {
  recognize(image: HTMLCanvasElement): Promise<string>;
  /** Lignes lues avec leur position dans l'image (pour y regarder la couleur du texte, par exemple). */
  lines?(image: HTMLCanvasElement): Promise<OcrLine[]>;
}

interface TesseractWorker {
  recognize(image: HTMLCanvasElement, opts?: object, output?: Record<string, boolean>): Promise<{ data: { text: string; lines?: OcrLine[]; blocks?: { paragraphs: { lines: OcrLine[] }[] }[] } }>;
  setParameters(p: Record<string, string>): Promise<unknown>;
}
declare global {
  interface Window {
    Tesseract?: { createWorker(lang: string, oem: number, opts: Record<string, unknown>): Promise<TesseractWorker> };
    /** Réglages facultatifs (chemins du worker, etc.), pour une installation hors ligne. */
    TESS_CFG?: { src?: string; workerPath?: string; corePath?: string; langPath?: string; gzip?: boolean };
  }
}

const TESSERACT_SRC = 'https://cdn.jsdelivr.net/npm/tesseract.js@5/dist/tesseract.min.js';

function loadScript(src: string) {
  return new Promise<void>((ok, ko) => {
    const sc = document.createElement('script');
    sc.src = src;
    sc.onload = () => ok();
    sc.onerror = () => ko(new Error('script'));
    document.head.appendChild(sc);
  });
}

export async function loadTesseract(): Promise<OcrEngine> {
  const cfg = window.TESS_CFG || {};
  if (!window.Tesseract) await loadScript(cfg.src || TESSERACT_SRC);
  const opt: Record<string, unknown> = {};
  for (const k of ['workerPath', 'corePath', 'langPath', 'gzip'] as const) if (cfg[k] !== undefined) opt[k] = cfg[k];
  const w = await window.Tesseract!.createWorker('fra', 1, opt);
  await w.setParameters({ tessedit_pageseg_mode: '6' });
  return {
    recognize: async (img) => (await w.recognize(img)).data.text,
    lines: async (img) => {
      const { data } = await w.recognize(img, {}, { text: true, blocks: true });
      // Tesseract.js 5 range les lignes dans blocks > paragraphs > lines (data.lines selon les versions)
      const lines = data.lines?.length ? data.lines : (data.blocks || []).flatMap((b) => b.paragraphs.flatMap((p) => p.lines));
      return lines.map((l) => ({ text: l.text, bbox: l.bbox, words: (l.words || []).map((x) => ({ text: x.text, bbox: x.bbox })) }));
    },
  };
}

const work = typeof document !== 'undefined' ? document.createElement('canvas') : null;

/** Coin haut-gauche de la capture, agrandi ; avec `filter`, le texte blanc est isolé en noir sur blanc. */
export function bannerImage(img: HTMLImageElement, filter: boolean): HTMLCanvasElement {
  const canvas = work!;
  const ctx = canvas.getContext('2d', { willReadFrequently: true })!;
  const sw = Math.round(img.naturalWidth * 0.3), sh = Math.round(img.naturalHeight * 0.2);
  const k = Math.max(1.5, Math.min(4, 1500 / sw));
  canvas.width = Math.round(sw * k);
  canvas.height = Math.round(sh * k);
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(img, 0, 0, sw, sh, 0, 0, canvas.width, canvas.height);
  if (filter) {
    const d = ctx.getImageData(0, 0, canvas.width, canvas.height), p = d.data;
    for (let i = 0; i < p.length; i += 4) {
      const mx = Math.max(p[i], p[i + 1], p[i + 2]), mn = Math.min(p[i], p[i + 1], p[i + 2]);
      const v = mn >= 195 && mx - mn <= 45 ? 0 : 255;
      p[i] = p[i + 1] = p[i + 2] = v;
    }
    ctx.putImageData(d, 0, 0);
  }
  return canvas;
}

/** Lit le bandeau d'une capture : d'abord en isolant le texte blanc, sinon sur l'image brute. */
export async function readBanner(imageData: string, engine: OcrEngine): Promise<string> {
  const img = new Image();
  img.src = imageData;
  await img.decode();
  let text = await engine.recognize(bannerImage(img, true));
  if (!/ndeur/i.test(text)) text = await engine.recognize(bannerImage(img, false));
  return text;
}
