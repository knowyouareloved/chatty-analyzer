import { useEffect, useId, useRef, type MouseEventHandler, type ReactNode } from 'react';

interface SheetProps {
  open: boolean;
  /** Called when the user dismisses it (Esc, the backdrop, or a close action). */
  onClose: () => void;
  title: string;
  /** 'dialog' is centred (confirmations); 'sheet' is attached to the bottom on a phone. */
  variant?: 'sheet' | 'dialog';
  children?: ReactNode;
  /** Buttons, most important first. */
  actions?: ReactNode;
  /** While true, Esc and the backdrop do nothing (work is in progress). */
  busy?: boolean;
}

/**
 * A modal built on the native <dialog>: showModal() traps focus, Esc closes, the rest of the
 * page is inert, and focus returns to where it was. Falls back to a plain open dialog where
 * showModal is missing.
 */
export function Sheet({ open, onClose, title, variant = 'sheet', children, actions, busy }: SheetProps) {
  const ref = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  const bodyId = useId();

  useEffect(() => {
    const dialog = ref.current;
    if (!dialog) return;
    if (open && !dialog.open) {
      if (typeof dialog.showModal === 'function') dialog.showModal();
      else dialog.setAttribute('open', '');
    } else if (!open && dialog.open) {
      if (typeof dialog.close === 'function') dialog.close();
      else dialog.removeAttribute('open');
    }
  }, [open]);

  // A click that lands on the dialog element itself is a click on the backdrop.
  const onBackdrop: MouseEventHandler<HTMLDialogElement> = (event) => {
    if (event.target === event.currentTarget && !busy) onClose();
  };

  return (
    <dialog
      ref={ref}
      className={variant}
      aria-labelledby={titleId}
      aria-describedby={children ? bodyId : undefined}
      onClick={onBackdrop}
      onCancel={(event) => {
        // Esc: let the owner decide; keep the element in sync with `open`.
        event.preventDefault();
        if (!busy) onClose();
      }}
    >
      <h2 className={`${variant}__title`} id={titleId}>
        {title}
      </h2>
      {children && (
        <div className={`${variant}__body`} id={bodyId}>
          {children}
        </div>
      )}
      {actions && <div className={`${variant}__actions`}>{actions}</div>}
    </dialog>
  );
}
