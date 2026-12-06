// Réglages du masque gardés dans le navigateur (jamais l'image) ; tout est revalidé à la lecture.

import { DEFAULT_SETTINGS, MODES, type MaskColor, type MaskSettings, type Mode } from './algorithm';
import { isHex } from './color';
import { MAX_COLORS } from './presets';

const KEY = 'masque-chat:v1';

const num = (v: unknown, lo: number, hi: number, d: number) => (typeof v === 'number' && Number.isFinite(v) ? Math.min(hi, Math.max(lo, v)) : d);
const normHex = (h: string) => { let s = h.trim().toLowerCase().replace(/^#/, ''); if (s.length === 3) s = s.split('').map((c) => c + c).join(''); return '#' + s; };

export function sanitize(raw: unknown): MaskSettings {
  const d = DEFAULT_SETTINGS;
  if (!raw || typeof raw !== 'object') return d;
  const r = raw as Record<string, unknown>;
  const colors: MaskColor[] = Array.isArray(r.colors)
    ? r.colors.filter((c): c is MaskColor => !!c && typeof c === 'object' && typeof c.hex === 'string' && isHex(c.hex)).slice(0, MAX_COLORS)
      .map((c) => ({ hex: normHex(c.hex), on: c.on !== false, label: typeof c.label === 'string' ? c.label.slice(0, 40) : '', ...(typeof c.presetId === 'string' ? { presetId: c.presetId } : {}) }))
    : d.colors;
  const mode = MODES.some((m) => m.value === r.mode) ? (r.mode as Mode) : d.mode;
  return {
    colors,
    tolerance: num(r.tolerance, 0, 0.25, d.tolerance),
    lineHeight: Math.round(num(r.lineHeight, 4, 80, d.lineHeight)),
    minHits: Math.round(num(r.minHits, 1, 100, d.minHits)),
    mode,
    fill: typeof r.fill === 'string' && isHex(r.fill) ? normHex(r.fill) : d.fill,
    bgMaxLuma: num(r.bgMaxLuma, 0, 1, d.bgMaxLuma),
  };
}

export function loadSettings(): MaskSettings {
  try {
    const s = localStorage.getItem(KEY);
    return s ? sanitize(JSON.parse(s)) : DEFAULT_SETTINGS;
  } catch {
    return DEFAULT_SETTINGS;
  }
}

export function saveSettings(s: MaskSettings) {
  try { localStorage.setItem(KEY, JSON.stringify(s)); } catch { /* stockage indisponible : tant pis, rien de grave */ }
}

export { normHex };
