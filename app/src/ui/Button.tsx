import type { MouseEventHandler, ReactNode } from 'react';
import { cx } from './cx';

export type ButtonVariant = 'primary' | 'secondary' | 'quiet' | 'danger';

interface CommonProps {
  variant?: ButtonVariant;
  /** Full width; the default look for footer actions on a phone. */
  block?: boolean;
  small?: boolean;
  children: ReactNode;
}

type ButtonProps = CommonProps & {
  href?: undefined;
  type?: 'button' | 'submit';
  onClick?: MouseEventHandler<HTMLButtonElement>;
  disabled?: boolean;
  /** Work in progress: announced to assistive tech and ignores further presses. */
  busy?: boolean;
  /** Ties the button to text that explains it (for example why it is disabled). */
  describedBy?: string;
  /** Id of the form this button submits, when it sits outside that form. */
  form?: string;
  /** Take focus when a dialog opens (the safe choice in a confirmation). */
  autoFocus?: boolean;
};

type LinkProps = CommonProps & { href: string; onClick?: MouseEventHandler<HTMLAnchorElement> };

function classes({ variant = 'secondary', block, small }: CommonProps): string {
  return cx(
    'btn',
    variant === 'primary' && 'btn--primary',
    variant === 'quiet' && 'btn--quiet',
    variant === 'danger' && 'btn--danger',
    block && 'btn--block',
    small && 'btn--small',
  );
}

/** A button, or a link that looks like one when given `href` (navigation stays a real link). */
export function Button(props: ButtonProps | LinkProps) {
  if (props.href !== undefined) {
    return (
      <a className={classes(props)} href={props.href} onClick={props.onClick}>
        {props.children}
      </a>
    );
  }
  const { type = 'button', onClick, disabled, busy, describedBy, form, autoFocus, children } = props;
  return (
    <button
      className={classes(props)}
      type={type}
      disabled={disabled}
      aria-busy={busy || undefined}
      aria-describedby={describedBy}
      form={form}
      // The native attribute, not React's autoFocus prop: <dialog>.showModal() looks for it.
      {...(autoFocus ? { autofocus: '' } : {})}
      onClick={busy ? undefined : onClick}
    >
      {children}
    </button>
  );
}
