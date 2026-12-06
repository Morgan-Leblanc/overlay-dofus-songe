// Appels aux fonctions Vercel de api/. Une erreur HTTP devient une ApiError avec le message renvoyé par le serveur.

export class ApiError extends Error {
  constructor(public status: number, message: string) { super(message); }
}

async function call<T>(url: string, init?: RequestInit): Promise<T> {
  const r = await fetch(url, init);
  const body = await r.json().catch(() => ({}));
  if (!r.ok) throw new ApiError(r.status, (body as { error?: string }).error || '');
  return body as T;
}
const json = (method: string, data: unknown): RequestInit => ({
  method, headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(data),
});
const k = (key: string) => encodeURIComponent(key);

export interface Images {
  back: string | null; front: string | null;
  /** Images de l'overlay de forgemagie. */
  forgeBack?: string | null; forgeFront?: string | null;
  chars: string[];
  /** Adresses des fichiers d'apparence réglés dans l'atelier. */
  styles?: { songes: string | null; forge: string | null; multi?: string | null; farm?: string | null };
  /** L'overlay multi est-il ouvert à cette clé (il deviendra payant). */
  multi?: boolean;
}
export type OverlayKind = 'songes' | 'forge';
/** Un design de la galerie : ses images, et l'apparence de l'atelier si son auteur en avait réglé une. */
export interface Design { id: string; kind?: OverlayKind; name: string; author: string; back: string; front?: string | null; style?: string | null }
export interface User { uid: string; name: string; provider: string; admin: boolean; key: string; linked: boolean }
export interface Me { providers: { discord?: boolean; google?: boolean }; user: User | null }
export type Slot = 'back' | 'front' | 'forgeBack' | 'forgeFront';

export const fetchImages = (key: string) => call<Images>('/api/images?k=' + k(key), { cache: 'no-store' });

// Les overlays d'OBS lisent leurs images UNE fois à l'ouverture (chaque lecture coûte une opération Vercel Blob,
// au quota limité) : un changement sur Mon overlay s'applique en actualisant la source dans OBS.
// En mode multi, la forge, les Songes et le multi partagent cette même lecture.
const once = new Map<string, Promise<Images>>();
export function fetchImagesOnce(key: string): Promise<Images> {
  let p = once.get(key);
  if (!p) {
    p = fetchImages(key);
    once.set(key, p);
    p.catch(() => once.delete(key));   // en cas d'échec, une nouvelle tentative refera la lecture
  }
  return p;
}
/** Pour les tests : oublie les lectures déjà faites. */
export const forgetImages = () => once.clear();

/** Lit les images de la clé une fois ; ne réessaie (toutes les 30 s) que si la lecture a échoué. */
export function onImages(key: string, use: (d: Images) => void): () => void {
  let alive = true, timer: ReturnType<typeof setTimeout> | undefined;
  const load = () => fetchImagesOnce(key).then((d) => { if (alive) use(d); }, () => { if (alive) timer = setTimeout(load, 30_000); });
  load();
  return () => { alive = false; clearTimeout(timer); };
}
export const saveChars = (key: string, chars: string[]) => call<{ chars: string[] }>('/api/chars?k=' + k(key), json('POST', { chars }));
export const uploadImage = (key: string, slot: Slot, file: Blob) =>
  call<{ url: string }>(`/api/upload?k=${k(key)}&slot=${slot}`, { method: 'POST', headers: { 'Content-Type': 'application/octet-stream' }, body: file });
export const deleteImage = (key: string, slot: Slot) => call<unknown>(`/api/upload?k=${k(key)}&slot=${slot}`, { method: 'DELETE' });
export const publishDesign = (key: string, name: string, author: string, kind: OverlayKind = 'songes') =>
  call<unknown>('/api/publish?k=' + k(key) + (kind === 'forge' ? '&o=forge' : ''), json('POST', { name, author }));

export const fetchGallery = (kind: OverlayKind = 'songes') => call<{ designs: Design[] }>('/api/gallery' + (kind === 'forge' ? '?o=forge' : '')).then((d) => d.designs || []);
export const applyDesign = (key: string, id: string) => call<unknown>(`/api/use?k=${k(key)}&id=${encodeURIComponent(id)}`, { method: 'POST' });

export const fetchMe = () => call<Me>('/api/me', { cache: 'no-store' });
export const linkKey = (key: string) => call<{ key: string; linked: boolean }>('/api/me', json('POST', { action: 'link', key }));
export const logout = () => call<unknown>('/api/me', json('POST', { action: 'logout' }));

export interface Moderation { pending: Design[]; published: Design[] }
export const fetchModeration = (admin: string) => call<Moderation>('/api/moderate?admin=' + k(admin), { cache: 'no-store' });
export const moderate = (admin: string, id: string, action: 'approve' | 'reject' | 'remove') =>
  call<unknown>(`/api/moderate?admin=${k(admin)}&id=${encodeURIComponent(id)}&action=${action}`, { method: 'POST' });
export const saveStyle = (key: string, kind: 'songes' | 'forge' | 'multi' | 'farm', style: Record<string, unknown>) =>
  call<{ url: string }>(`/api/style?k=${k(key)}&o=${kind}`, json('POST', { style }));
