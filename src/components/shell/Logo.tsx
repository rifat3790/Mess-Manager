import { cn } from '@/lib/utils';
import { t } from '@/lib/i18n';

/** A plate with a ledger tick: meals and accounts together. */
export const Logo = ({ className }: { className?: string }) => (
  <svg viewBox="0 0 48 48" className={cn('size-9 shrink-0', className)} role="img" aria-label={t`Mess Manager`}>
    <rect width="48" height="48" rx="12" fill="#0E6B4F" />
    <circle cx="24" cy="24" r="14.5" fill="none" stroke="#fff" strokeWidth="2.75" />
    <path d="M17.5 24.5l4.6 4.6 8.6-9.6" fill="none" stroke="#EAA934" strokeWidth="3.4" strokeLinecap="round" strokeLinejoin="round" />
  </svg>
);
