// Clé personnelle de l'overlay : elle nomme le dossier des images du joueur. Gardée dans le navigateur.

export const KEY_STORAGE = 'songes-overlay-key';

export const isValidKey = (k: unknown): k is string => typeof k === 'string' && /^[A-Za-z0-9_-]{24,64}$/.test(k);

/** 24 octets aléatoires en base64 « url » (32 caractères). */
export function newKey(): string {
  const a = new Uint8Array(24);
  crypto.getRandomValues(a);
  return btoa(String.fromCharCode(...a)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

export function storedKey(): string | null {
  try {
    const k = localStorage.getItem(KEY_STORAGE);
    return isValidKey(k) ? k : null;
  } catch {
    return null;
  }
}

export function storeKey(k: string | null) {
  try {
    if (k) localStorage.setItem(KEY_STORAGE, k);
    else localStorage.removeItem(KEY_STORAGE);
  } catch { /* navigation privée */ }
}
