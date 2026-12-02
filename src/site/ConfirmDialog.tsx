import { useEffect, useRef } from 'react';

interface Props {
  /** Texte de la question ; null = fermée. */
  text: string | null;
  confirmLabel: string;
  onAnswer: (yes: boolean) => void;
}

/** Fenêtre de confirmation (élément <dialog> natif, modal). */
export function ConfirmDialog({ text, confirmLabel, onAnswer }: Props) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const d = ref.current;
    if (!d) return;
    if (text !== null && !d.open) d.showModal();
    if (text === null && d.open) d.close();
  }, [text]);
  return (
    <dialog ref={ref} onCancel={(e) => { e.preventDefault(); onAnswer(false); }}>
      <p>{text}</p>
      <div style={{ display: 'flex', gap: 8, justifyContent: 'flex-end' }}>
        <button className="ghost" onClick={() => onAnswer(false)}>Annuler</button>
        <button onClick={() => onAnswer(true)}>{confirmLabel}</button>
      </div>
    </dialog>
  );
}
