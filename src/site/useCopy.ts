import { useState } from 'react';

/** Copie un texte et renvoie le libellé du bouton (« Copié » pendant 1,5 s). */
export function useCopy(label: string) {
  const [done, setDone] = useState(false);
  const copy = (text: string) =>
    navigator.clipboard.writeText(text).then(() => { setDone(true); setTimeout(() => setDone(false), 1500); }, () => {});
  return [done ? 'Copié' : label, copy] as const;
}
