import { useEffect, useId, useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import { avatarColor, initialsOf } from '../lib/avatar.ts';
import type { Label, Present, User } from '../lib/types.ts';

const ICONS = {
  alert: 'M12 3 2 20h20L12 3Zm0 6v5m0 3v.5',
  check: 'm4 12 5 5L20 6',
  clock: 'M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18Zm0 4v5l3 2',
  offline: 'M3 3l18 18M5 12a10 10 0 0 1 4-2.4m6 .4a10 10 0 0 1 4 2M9 16a4.500 4.500 0 0 1 6 0M12 20h.01',
  sync: 'M20 11a8 8 0 0 0-14-4L4 9m0-5v5h5m-5 4a8 8 0 0 0 14 4l2-2m0 5v-5h-5',
  bell: 'M6 16V10a6 6 0 0 1 12 0v6l2 2H4l2-2Zm4 5h4',
  grip: 'M9 6h.01M15 6h.01M9 12h.01M15 12h.01M9 18h.01M15 18h.01',
  column: 'M5 4h14v16H5V4Zm0 5h14',
  sun: 'M12 8a4 4 0 1 0 0 8 4 4 0 0 0 0-8Zm0-6v2m0 16v2M4.900 4.900l1.400 1.400m11.400 11.400 1.400 1.400M2 12h2m16 0h2M4.900 19.100l1.400-1.400M17.700 6.300l1.400-1.400',
  moon: 'M20 14.500A8 8 0 0 1 9.500 4a8 8 0 1 0 10.500 10.500Z',
  trash: 'M4 7h16M9 7V4h6v3m-9 0 1 13h10l1-13',
};

export function Icon({ name }: { name: keyof typeof ICONS }) {
  return (
    <svg viewBox="0 0 24 24" width="1.25em" height="1.25em" fill="none" stroke="currentColor"
      strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d={ICONS[name]} />
    </svg>
  );
}

type Tone = 'warning' | 'info' | 'success' | 'danger';
const TONE_ICON = { warning: 'alert', info: 'sync', success: 'check', danger: 'alert' } as const;

export function Banner({ tone, icon, role = 'status', children }: {
  tone: Tone; icon?: keyof typeof ICONS; role?: 'status' | 'alert'; children: ReactNode;
}) {
  return (
    <div className={`banner tone-${tone}`} role={role}>
      <Icon name={icon ?? TONE_ICON[tone]} />
      <div className="text">{children}</div>
    </div>
  );
}

export function ErrorBlock({ message, detail, onRetry }: { message: string; detail?: string; onRetry?: () => void }) {
  return (
    <Banner tone="danger" role="alert">
      <div className="row">
        <span className="grow">{message}{detail && detail !== message ? ` ${detail}` : ''}</span>
        {onRetry && <button type="button" onClick={onRetry}>Try again</button>}
      </div>
    </Banner>
  );
}

export function Skeleton({ rows = 3, label }: { rows?: number; label: string }) {
  return (
    <div className="stack" role="status" aria-label={label}>
      {Array.from({ length: rows }, (_, i) => <div key={i} className="skeleton" />)}
    </div>
  );
}

export function Dialog({ title, onClose, children, role, narrow, aside }: {
  title: string; onClose(): void; children: ReactNode; role?: 'alertdialog'; narrow?: boolean; aside?: ReactNode;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const heading = useId();
  useLayoutEffect(() => {
    const dialog = ref.current!;
    const opener = document.activeElement as HTMLElement | null;
    dialog.showModal();
    return () => {
      dialog.close();
      if (opener?.isConnected) opener.focus();
    };
  }, []);
  return (
    <dialog ref={ref} role={role} className={narrow ? 'narrow' : undefined} aria-labelledby={heading}
      onCancel={(e) => { e.preventDefault(); onClose(); }}>
      <div className="stack">
        <div className="dialog-head">
          <h2 id={heading}>{title}</h2>
          {aside}
        </div>
        {children}
      </div>
    </dialog>
  );
}

export function Confirm({ title, message, action, danger, disabled, onConfirm, onCancel }: {
  title: string; message: string; action: string; danger?: boolean; disabled?: boolean;
  onConfirm(): void; onCancel(): void;
}) {
  return (
    <Dialog title={title} role="alertdialog" narrow onClose={onCancel}>
      <p>{message}</p>
      <div className="row">
        <button type="button" className={danger ? 'danger' : 'primary'} disabled={disabled} onClick={onConfirm}>{action}</button>
        <button type="button" autoFocus onClick={onCancel}>Cancel</button>
      </div>
    </Dialog>
  );
}

export function Popover({ trigger, label, triggerLabel, className, disabled, reason, region, children }: {
  trigger: ReactNode; label: string; triggerLabel?: string; className?: string; disabled?: boolean; reason?: string;
  region?: boolean; children(close: () => void): ReactNode;
}) {
  const id = useId();
  const button = useRef<HTMLButtonElement>(null);
  const panel = useRef<HTMLDivElement>(null);
  const [open, setOpen] = useState(false);

  useEffect(() => {
    const element = panel.current!;
    const toggled = (event: Event) => setOpen((event as ToggleEvent).newState === 'open');
    element.addEventListener('toggle', toggled);
    return () => element.removeEventListener('toggle', toggled);
  }, []);

  useLayoutEffect(() => {
    if (!open) return;
    const element = panel.current!;
    const anchor = button.current!.getBoundingClientRect();
    const edge = 8;
    const left = Math.max(edge, Math.min(anchor.left, innerWidth - element.offsetWidth - edge));
    const below = anchor.bottom + edge;
    const top = below + element.offsetHeight <= innerHeight ? below : Math.max(edge, anchor.top - element.offsetHeight - edge);
    element.style.left = `${left}px`;
    element.style.top = `${top}px`;
    element.querySelector<HTMLElement>('button:not(:disabled)')?.focus();
  }, [open]);

  return (
    <>
      <button ref={button} type="button" popoverTarget={id} aria-expanded={open} aria-label={triggerLabel}
        disabled={disabled} title={disabled ? reason : undefined}>
        {trigger}
      </button>
      <div ref={panel} id={id} popover="auto" className={className} role={region ? 'region' : 'group'} aria-label={label}>
        {open && children(() => { panel.current!.hidePopover(); })}
      </div>
    </>
  );
}

export function Avatars({ people, label }: { people: Present[]; label: string }) {
  if (!people.length) return null;
  return (
    <ul className="avatars" aria-label={label}>
      {people.map((p) => (
        <li key={p.id} className="avatar" aria-label={p.displayName} title={p.displayName}>
          <span aria-hidden="true">{p.displayName.slice(0, 2)}</span>
        </li>
      ))}
    </ul>
  );
}

export function Avatar({ user, size = 'md' }: { user: { displayName: string; avatarUrl?: string | null }; size?: 'sm' | 'md' | 'lg' }) {
  return user.avatarUrl
    ? <img className={`pic pic-${size}`} src={user.avatarUrl} alt="" aria-hidden="true" data-avatar="image" />
    : <span className={`pic pic-${size} label-${avatarColor(user.displayName)}`} aria-hidden="true" data-avatar="initials" data-initials={initialsOf(user.displayName)} />;
}

export const LabelChip = ({ label }: { label: Label }) => <span className={`label label-${label.color}`}>{label.name}</span>;

const day = new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' });
const moment = new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });
export const formatDay = (date: string) => day.format(new Date(`${date}T00:00:00Z`));
export const formatTime = (at: string) => moment.format(new Date(at));
export const ROLE_NAMES = { coordinator: 'Coordinator', member: 'Member', guest: 'Guest' } as const;

export function RoleBadge({ user }: { user: Pick<User, 'role' | 'customRole'> }) {
  const name = user.customRole?.name ?? ROLE_NAMES[user.role];
  return <span className={`label label-${user.customRole?.color ?? 'gray'}`} data-role-badge>{name}</span>;
}
