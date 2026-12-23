import { useId, type ChangeEvent } from 'react';

interface FieldProps {
  label: string;
  value: string;
  onChange: (value: string) => void;
  /** A <textarea> instead of an <input>. */
  multiline?: boolean;
  /** A message being written, not a log being pasted: the interface font, and a lower box. */
  words?: boolean;
  hint?: string;
  /** Replaces the hint, marks the input invalid and is announced at once. */
  error?: string;
  placeholder?: string;
  rows?: number;
  disabled?: boolean;
}

export function Field({ label, value, onChange, multiline, words, hint, error, placeholder, rows = 6, disabled }: FieldProps) {
  const id = useId();
  const noteId = `${id}-note`;
  const common = {
    id,
    className: words ? 'field__input field__input--message' : 'field__input',
    value,
    placeholder,
    disabled,
    'aria-invalid': error ? (true as const) : undefined,
    'aria-describedby': error || hint ? noteId : undefined,
    // Browsers keep what is typed: in a form history that offers it again later, and in the file
    // they restore tabs from. Both outlive "Delete everything". This asks them not to.
    autoComplete: 'off',
    // Some browsers check spelling on a server.
    spellCheck: false,
    onChange: (e: ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => onChange(e.currentTarget.value),
  };
  return (
    <div className="field">
      <label className="field__label" htmlFor={id}>
        {label}
      </label>
      {multiline ? (
        <textarea {...common} rows={rows} autoCapitalize="off" autoCorrect="off" />
      ) : (
        <input {...common} type="text" />
      )}
      {error ? (
        <p className="field__error" id={noteId} role="alert">
          {error}
        </p>
      ) : (
        hint && (
          <p className="field__hint" id={noteId}>
            {hint}
          </p>
        )
      )}
    </div>
  );
}
