'use client';

import { type ComponentProps, type CSSProperties, type ReactNode, useEffect, useId, useRef, useState } from 'react';
import { Check, ChevronDown, Loader2, LockKeyhole, type LucideIcon, Minus, Plus, Search } from 'lucide-react';
import { num } from '@/lib/format';
import { cn } from '@/lib/utils';
import { t } from '@/lib/i18n';

const TONES = {
  neutral: 'bg-sunken text-body',
  brand: 'bg-brand-50 text-brand-700',
  gold: 'bg-gold-50 text-gold-700',
  danger: 'bg-danger-50 text-danger-700',
  info: 'bg-info-50 text-info-700',
} as const;
export type Tone = keyof typeof TONES;

const BUTTONS = {
  primary: 'bg-brand-600 text-white shadow-sm hover:bg-brand-hover',
  secondary: 'border border-line bg-surface text-ink hover:bg-sunken',
  ghost: 'text-body hover:bg-sunken hover:text-ink',
  danger: 'bg-danger-500 text-white hover:bg-danger-hover',
  dangerGhost: 'text-danger-700 hover:bg-danger-50',
} as const;

const PRESS = 'transition duration-150 active:scale-[0.97] disabled:pointer-events-none disabled:opacity-50';

interface ButtonProps extends ComponentProps<'button'> {
  variant?: keyof typeof BUTTONS;
  size?: 'sm' | 'md';
  icon?: LucideIcon;
  busy?: boolean;
}

export function Button({ variant = 'primary', size = 'md', icon: Icon, busy, className, children, disabled, ...props }: ButtonProps) {
  return (
    <button
      type="button"
      disabled={disabled || busy}
      className={cn(
        'inline-flex shrink-0 items-center justify-center gap-2 rounded-control font-medium whitespace-nowrap',
        size === 'sm' ? 'h-9 px-3 text-sm' : 'h-11 px-4 text-[15px]',
        BUTTONS[variant],
        PRESS,
        className,
      )}
      {...props}
    >
      {busy ? <Loader2 className="size-4 animate-spin" aria-hidden /> : Icon && <Icon className="size-4" aria-hidden />}
      {children}
    </button>
  );
}

interface IconButtonProps extends ComponentProps<'button'> {
  icon: LucideIcon;
  label: string;
  busy?: boolean;
  danger?: boolean;
}

export function IconButton({ icon: Icon, label, busy, danger, className, disabled, ...props }: IconButtonProps) {
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      disabled={disabled || busy}
      className={cn(
        'inline-flex size-10 shrink-0 items-center justify-center rounded-control text-muted',
        danger ? 'hover:bg-danger-50 hover:text-danger-700' : 'hover:bg-sunken hover:text-ink',
        PRESS,
        className,
      )}
      {...props}
    >
      {busy ? <Loader2 className="size-[18px] animate-spin" /> : <Icon className="size-[18px]" />}
    </button>
  );
}

export function Card({ className, order, style, ...props }: ComponentProps<'section'> & { order?: number }) {
  return (
    <section
      style={order === undefined ? style : ({ '--i': order, ...style } as CSSProperties)}
      className={cn('rounded-card border border-line bg-surface shadow-card', order !== undefined && 'rise', className)}
      {...props}
    />
  );
}

export function CardHeader({ title, hint, children }: { title: string; hint?: ReactNode; children?: ReactNode }) {
  return (
    <header className="flex min-h-14 flex-wrap items-center justify-between gap-x-4 gap-y-2 px-4 pt-3 pb-2 sm:px-5">
      <div className="min-w-0 flex-1 basis-28">
        <h2 className="text-base">{title}</h2>
        {hint && <p className="text-sm text-muted">{hint}</p>}
      </div>
      {children}
    </header>
  );
}

export function PageHeader({ title, hint, children }: { title: string; hint?: ReactNode; children?: ReactNode }) {
  return (
    <header className="mb-5 flex flex-wrap items-end justify-between gap-x-6 gap-y-3">
      <div className="min-w-0">
        <h1 className="text-2xl sm:text-[1.75rem]">{title}</h1>
        {hint && <p className="mt-0.5 text-muted">{hint}</p>}
      </div>
      {children && <div className="flex flex-wrap items-center gap-2">{children}</div>}
    </header>
  );
}

export function Badge({ tone = 'neutral', className, children }: { tone?: Tone; className?: string; children: ReactNode }) {
  return (
    <span className={cn('inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[13px] font-medium whitespace-nowrap', TONES[tone], className)}>
      {children}
    </span>
  );
}

export function Avatar({ name, photo, className }: { name?: string; photo?: string; className?: string }) {
  const [broken, setBroken] = useState(false);
  return (
    <span
      aria-hidden
      className={cn('inline-flex size-10 shrink-0 items-center justify-center overflow-hidden rounded-full bg-brand-50 font-semibold text-brand-700', className)}
    >
      {photo && !broken ? (
        // eslint-disable-next-line @next/next/no-img-element -- small avatars from Google's own CDN
        <img src={photo} alt="" loading="lazy" referrerPolicy="no-referrer" onError={() => setBroken(true)} className="size-full object-cover" />
      ) : (
        ([...(name?.trim() || '?')][0] ?? '?').toUpperCase()
      )}
    </span>
  );
}

export function Notice({ tone, icon: Icon, title, children, action }: { tone: Tone; icon: LucideIcon; title: string; children?: ReactNode; action?: ReactNode }) {
  return (
    <div className={cn('flex flex-wrap items-center gap-x-4 gap-y-3 rounded-card p-4', TONES[tone])}>
      <Icon className="size-5 shrink-0 self-start sm:self-center" aria-hidden />
      <div className="min-w-0 flex-1 basis-52">
        <p className="font-semibold">{title}</p>
        {children && <div className="text-[15px] opacity-90">{children}</div>}
      </div>
      {action}
    </div>
  );
}

export function Empty({ icon: Icon, title, children }: { icon: LucideIcon; title: string; children?: ReactNode }) {
  return (
    <div className="flex flex-col items-center px-6 py-10 text-center">
      <Icon className="size-7 text-brand-300" strokeWidth={1.75} aria-hidden />
      <p className="mt-3 font-medium text-ink">{title}</p>
      {children && <div className="mt-1 max-w-sm text-[15px] text-muted">{children}</div>}
    </div>
  );
}

export const Skeleton = ({ className }: { className?: string }) => (
  <div aria-hidden className={cn('animate-shimmer rounded-control bg-line/80', className)} />
);

export function PageSkeleton() {
  return (
    <div aria-label={t`Loading`} className="space-y-4">
      <Skeleton className="h-9 w-48" />
      <Skeleton className="h-36 rounded-card" />
      <div className="grid gap-4 sm:grid-cols-2">
        <Skeleton className="h-52 rounded-card" />
        <Skeleton className="h-52 rounded-card" />
      </div>
    </div>
  );
}

export function LoadError({ message, onRetry }: { message: string; onRetry: () => void }) {
  return (
    <Card className="flex flex-col items-center gap-4 p-8 text-center">
      <p className="text-body">{message}</p>
      <Button variant="secondary" onClick={onRetry}>{t`Try again`}</Button>
    </Card>
  );
}

/* Forms */

const FIELD =
  'w-full rounded-control border border-line bg-surface px-3.5 text-ink transition placeholder:text-muted/70 hover:border-brand-300/70 focus:border-brand-500 focus:outline-none focus:ring-3 focus:ring-brand-500/15';

export function Field({ label, hint, children }: { label: string; hint?: ReactNode; children: ReactNode }) {
  return (
    <label className="block">
      <span className="mb-1.5 block text-[15px] font-medium text-ink">{label}</span>
      {children}
      {hint && <span className="mt-1.5 block text-sm text-muted">{hint}</span>}
    </label>
  );
}

export const Input = ({ className, ...props }: ComponentProps<'input'>) => (
  <input className={cn(FIELD, 'h-11', className)} {...props} />
);

export const Textarea = ({ className, ...props }: ComponentProps<'textarea'>) => (
  <textarea className={cn(FIELD, 'min-h-28 resize-y py-2.5', className)} {...props} />
);

export function Select({ className, children, ...props }: ComponentProps<'select'>) {
  return (
    <span className={cn('relative block', className)}>
      <select className={cn(FIELD, 'h-11 appearance-none pr-10')} {...props}>
        {children}
      </select>
      <ChevronDown className="pointer-events-none absolute top-1/2 right-3 size-4 -translate-y-1/2 text-muted" aria-hidden />
    </span>
  );
}

export function SearchInput({ className, ...props }: ComponentProps<'input'>) {
  return (
    <span className={cn('relative block', className)}>
      <Search className="pointer-events-none absolute top-1/2 left-3.5 size-4 -translate-y-1/2 text-muted" aria-hidden />
      <input type="search" aria-label={props.placeholder} className={cn(FIELD, 'h-11 pl-10')} {...props} />
    </span>
  );
}

export function Switch({ checked, onChange, label, hint, disabled }: { checked: boolean; onChange: (value: boolean) => void; label: string; hint?: string; disabled?: boolean }) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      disabled={disabled}
      onClick={() => onChange(!checked)}
      className="flex w-full items-center justify-between gap-4 py-3 text-left disabled:opacity-60"
    >
      <span>
        <span className="block font-medium text-ink">{label}</span>
        {hint && <span className="block text-sm text-muted">{hint}</span>}
      </span>
      <span className={cn('relative h-7 w-12 shrink-0 rounded-full transition-colors duration-200', checked ? 'bg-brand-600' : 'bg-edge')}>
        <span className={cn('absolute top-1 left-1 size-5 rounded-full bg-white shadow transition-transform duration-200 ease-out-soft', checked && 'translate-x-5')} />
      </span>
    </button>
  );
}

/** One choice out of a few. Scrolls sideways when it does not fit. */
export function Segments<V extends string>({ value, onChange, options, label, className }: { value: V; onChange: (value: V) => void; options: { value: V; label: ReactNode }[]; label: string; className?: string }) {
  const active = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    const button = active.current;
    const list = button?.parentElement;
    if (button && list) list.scrollTo({ left: button.offsetLeft - (list.clientWidth - button.clientWidth) / 2, behavior: 'smooth' });
  }, [value]);
  return (
    <div role="tablist" aria-label={label} className={cn('no-scrollbar relative flex max-w-full gap-1 overflow-x-auto rounded-control bg-track p-1', className)}>
      {options.map((option) => {
        const selected = option.value === value;
        return (
          <button
            key={option.value}
            ref={selected ? active : undefined}
            type="button"
            role="tab"
            aria-selected={selected}
            onClick={() => onChange(option.value)}
            className={cn(
              'h-9 flex-1 rounded-[7px] px-3.5 text-[15px] font-medium whitespace-nowrap transition duration-200',
              selected ? 'bg-surface text-brand-700 shadow-sm' : 'text-muted hover:text-ink',
            )}
          >
            {option.label}
          </button>
        );
      })}
    </div>
  );
}

export function Chip({ selected, onClick, children }: { selected?: boolean; onClick: () => void; children: ReactNode }) {
  return (
    <button
      type="button"
      aria-pressed={selected}
      onClick={onClick}
      className={cn(
        'inline-flex h-9 items-center gap-1.5 rounded-full border px-3.5 text-[15px]',
        PRESS,
        selected ? 'border-brand-600 bg-brand-50 font-medium text-brand-700' : 'border-line bg-surface text-body hover:border-brand-300',
      )}
    >
      {selected && <Check className="size-4" aria-hidden />}
      {children}
    </button>
  );
}

export function Stepper({ value, onChange, label, max = 10, step = 0.5, className }: { value: number; onChange: (value: number) => void; label: string; max?: number; step?: number; className?: string }) {
  const button = 'inline-flex h-9 w-9 min-w-0 items-center justify-center rounded-[7px] text-body hover:bg-surface hover:text-ink disabled:opacity-35 transition active:scale-90';
  return (
    <div role="group" aria-label={label} className={cn('inline-flex items-center rounded-control bg-track p-0.5', className)}>
      <button type="button" aria-label={t`Decrease: ${label}`} disabled={value <= 0} onClick={() => onChange(Math.max(0, value - step))} className={button}>
        <Minus className="size-4" />
      </button>
      <output className={cn('w-9 min-w-6 text-center font-semibold tabular-nums', value > 0 ? 'text-brand-700' : 'text-muted')}>{num(value, 1)}</output>
      <button type="button" aria-label={t`Increase: ${label}`} disabled={value >= max} onClick={() => onChange(Math.min(max, value + step))} className={button}>
        <Plus className="size-4" />
      </button>
    </div>
  );
}

export function Progress({ value, tone = 'brand' }: { value: number; tone?: 'brand' | 'gold' | 'danger' | 'info' }) {
  const color = { brand: 'bg-brand-500', gold: 'bg-gold-400', danger: 'bg-danger-500', info: 'bg-info-500' }[tone];
  return (
    <div role="progressbar" aria-valuenow={Math.round(value)} aria-valuemin={0} aria-valuemax={100} className="h-2 overflow-hidden rounded-full bg-track">
      <div className={cn('h-full origin-left rounded-full transition-transform duration-700 ease-out-soft', color)} style={{ transform: `scaleX(${Math.min(100, Math.max(0, value)) / 100})` }} />
    </div>
  );
}

/** Counts from the previous value to the new one. */
export function Count({ value, format }: { value: number; format: (value: number) => string }) {
  const [shown, setShown] = useState(value);
  const from = useRef(value);
  useEffect(() => {
    const start = from.current;
    if (start === value) return;
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) {
      from.current = value;
      const frame = requestAnimationFrame(() => setShown(value));
      return () => cancelAnimationFrame(frame);
    }
    const began = performance.now();
    let frame = requestAnimationFrame(function tick(now) {
      const progress = Math.min(1, (now - began) / 600);
      const next = start + (value - start) * (1 - (1 - progress) ** 3);
      from.current = next;
      setShown(next);
      if (progress < 1) frame = requestAnimationFrame(tick);
    });
    return () => cancelAnimationFrame(frame);
  }, [value]);
  return <>{format(shown)}</>;
}

/* Dialogs use the browser's own <dialog>: it traps focus, closes on Escape and covers the page. */

export function Modal({ open, onClose, title, children, footer, wide }: { open: boolean; onClose: () => void; title: string; children: ReactNode; footer?: ReactNode; wide?: boolean }) {
  const ref = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  useEffect(() => {
    const dialog = ref.current;
    if (!dialog) return;
    if (open && !dialog.open) dialog.showModal();
    if (!open && dialog.open) dialog.close();
    document.documentElement.style.overflow = open ? 'hidden' : '';
    return () => {
      document.documentElement.style.overflow = '';
    };
  }, [open]);
  return (
    <dialog
      ref={ref}
      aria-labelledby={titleId}
      onClose={onClose}
      onClick={(event) => event.target === ref.current && onClose()}
      className={cn(
        'fixed inset-x-0 top-auto bottom-0 m-0 max-h-[92dvh] w-full max-w-none flex-col overflow-hidden rounded-t-2xl bg-surface p-0 text-body shadow-float backdrop:bg-brand-950/45 backdrop:animate-fade open:flex open:animate-sheet sm:inset-0 sm:m-auto sm:h-fit sm:rounded-2xl sm:open:animate-pop',
        wide ? 'sm:max-w-4xl' : 'sm:max-w-lg',
      )}
    >
      {open && (
        <>
          <div className="mx-auto mt-2 h-1 w-10 shrink-0 rounded-full bg-line sm:hidden" aria-hidden />
          <header className="flex shrink-0 items-center justify-between gap-4 px-5 pt-3 pb-2 sm:pt-4">
            <h2 id={titleId} className="text-lg">{title}</h2>
            <Button variant="ghost" size="sm" onClick={onClose} className="-mr-2">{t`Close`}</Button>
          </header>
          <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-5 pb-5">{children}</div>
          {footer && <footer className="pb-safe shrink-0 border-t border-line"><div className="flex justify-end gap-2 px-5 py-3">{footer}</div></footer>}
        </>
      )}
    </dialog>
  );
}

export interface Confirmation {
  title: string;
  message: string;
  action: string;
  run: () => Promise<unknown>;
}

/** Asks before something that cannot be undone. The button says what will happen. */
export function Confirm({ value, onClose }: { value: Confirmation | null; onClose: () => void }) {
  const [busy, setBusy] = useState(false);
  const proceed = async () => {
    setBusy(true);
    await value?.run();
    setBusy(false);
    onClose();
  };
  return (
    <Modal
      open={!!value}
      onClose={onClose}
      title={value?.title ?? ''}
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>{t`Keep it`}</Button>
          <Button variant="danger" busy={busy} onClick={proceed}>{value?.action}</Button>
        </>
      }
    >
      <p>{value?.message}</p>
    </Modal>
  );
}

export function Denied() {
  return (
    <Card>
      <Empty icon={LockKeyhole} title={t`You do not have access to this page`}>{t`Ask the manager of your mess if you need it.`}</Empty>
    </Card>
  );
}
