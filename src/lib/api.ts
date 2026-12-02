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

export interface Images { back: string | null; front: string | null; chars: string[] }
export interface Design { id: string; name: string; author: string; back: string; front?: string | null }
export interface User { uid: string; name: string; provider: string; admin: boolean; key: string; linked: boolean }
export interface Me { providers: { discord?: boolean; google?: boolean }; user: User | null }
export type Slot = 'back' | 'front';

export const fetchImages = (key: string) => call<Images>('/api/images?k=' + k(key), { cache: 'no-store' });
export const saveChars = (key: string, chars: string[]) => call<{ chars: string[] }>('/api/chars?k=' + k(key), json('POST', { chars }));
export const uploadImage = (key: string, slot: Slot, file: Blob) =>
  call<{ url: string }>(`/api/upload?k=${k(key)}&slot=${slot}`, { method: 'POST', headers: { 'Content-Type': 'application/octet-stream' }, body: file });
export const deleteImage = (key: string, slot: Slot) => call<unknown>(`/api/upload?k=${k(key)}&slot=${slot}`, { method: 'DELETE' });
export const publishDesign = (key: string, name: string, author: string) => call<unknown>('/api/publish?k=' + k(key), json('POST', { name, author }));

export const fetchGallery = () => call<{ designs: Design[] }>('/api/gallery').then((d) => d.designs || []);
export const applyDesign = (key: string, id: string) => call<unknown>(`/api/use?k=${k(key)}&id=${encodeURIComponent(id)}`, { method: 'POST' });

export const fetchMe = () => call<Me>('/api/me', { cache: 'no-store' });
export const linkKey = (key: string) => call<{ key: string; linked: boolean }>('/api/me', json('POST', { action: 'link', key }));
export const logout = () => call<unknown>('/api/me', json('POST', { action: 'logout' }));

export interface Moderation { pending: Design[]; published: Design[] }
export const fetchModeration = (admin: string) => call<Moderation>('/api/moderate?admin=' + k(admin), { cache: 'no-store' });
export const moderate = (admin: string, id: string, action: 'approve' | 'reject' | 'remove') =>
  call<unknown>(`/api/moderate?admin=${k(admin)}&id=${encodeURIComponent(id)}&action=${action}`, { method: 'POST' });
