import { useRef, useState, type FocusEvent, type InputHTMLAttributes } from 'react';

export interface Option { value: string; label: string }

interface DropdownProps {
  id: string;
  value: string;
  options: Option[];
  onChange: (value: string) => void;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

/**
 * Menu déroulant maison : la fenêtre « Interagir » d'OBS n'affiche pas les listes natives des <select>.
 * Un seul menu est ouvert à la fois : c'est le parent qui le décide (open / onOpenChange).
 */
export function Dropdown({ id, value, options, onChange, open, onOpenChange }: DropdownProps) {
  const current = options.find((o) => o.value === value) ?? options[0];
  return (
    <div className={'dd' + (open ? ' open' : '')}>
      <button type="button" id={id} aria-haspopup="listbox" aria-expanded={open} onClick={() => onOpenChange(!open)}>
        {current?.label ?? ''}
      </button>
      <ul role="listbox" aria-labelledby={id}>
        {options.map((o) => (
          <li
            key={o.value}
            role="option"
            aria-selected={o === current}
            className={o === current ? 'cur' : undefined}
            onClick={() => { onChange(o.value); onOpenChange(false); }}
          >
            {o.label}
          </li>
        ))}
      </ul>
    </div>
  );
}

/** Appelle `onCommit` quand on quitte un champ dont la valeur a changé (l'événement « change » natif). */
function useCommit(onCommit?: () => void) {
  const start = useRef('');
  return {
    onFocus: (e: FocusEvent<HTMLInputElement>) => { start.current = e.target.value; },
    onBlur: (e: FocusEvent<HTMLInputElement>) => { if (onCommit && e.target.value !== start.current) onCommit(); },
  };
}

type NumberFieldProps = Omit<InputHTMLAttributes<HTMLInputElement>, 'value' | 'onChange' | 'type' | 'onFocus' | 'onBlur'> & {
  value: number;
  onChange: (n: number) => void;
  /** Quand la saisie est validée (champ quitté après une modification). */
  onCommit?: () => void;
};

/**
 * Champ numérique : tant qu'il a le focus, on laisse taper librement (champ vide compris) ;
 * chaque nombre valide est appliqué tout de suite, jamais en dessous de 0.
 */
export function NumberField({ value, onChange, onCommit, ...rest }: NumberFieldProps) {
  const [draft, setDraft] = useState<string | null>(null);
  const commit = useCommit(onCommit);
  return (
    <input
      {...rest}
      type="number"
      value={draft ?? String(value)}
      onFocus={(e) => { setDraft(String(value)); commit.onFocus(e); }}
      onChange={(e) => {
        setDraft(e.target.value);
        const n = parseInt(e.target.value, 10);
        if (Number.isFinite(n)) onChange(Math.max(0, n));
      }}
      onBlur={(e) => { commit.onBlur(e); setDraft(null); }}
    />
  );
}

type TextFieldProps = Omit<InputHTMLAttributes<HTMLInputElement>, 'value' | 'onChange' | 'onFocus' | 'onBlur'> & {
  value: string;
  onChange: (v: string) => void;
  onCommit?: () => void;
};

export function TextField({ value, onChange, onCommit, type = 'text', ...rest }: TextFieldProps) {
  const commit = useCommit(onCommit);
  return <input {...rest} type={type} value={value} onChange={(e) => onChange(e.target.value)} onFocus={commit.onFocus} onBlur={commit.onBlur} />;
}
