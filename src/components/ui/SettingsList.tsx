import React from 'react';
import { ChevronRight, Loader2 } from 'lucide-react';
import type { LucideIcon } from 'lucide-react';
import { cn } from '../../lib/cn';

/** The building blocks of the Settings screens: titled groups of rows. */

export const SettingsGroup: React.FC<{
  title?: string;
  /** One line under the group. */
  note?: string;
  className?: string;
  children?: React.ReactNode;
}> = ({ title, note, className, children }) => (
  <section className={className}>
    {title && <h3 className="mb-2 px-1 text-[13px] font-semibold text-slate-600 dark:text-slate-400">{title}</h3>}
    <div className="divide-y divide-slate-200 overflow-hidden rounded-2xl border border-slate-200 bg-white dark:divide-slate-800 dark:border-slate-800 dark:bg-slate-900">
      {children}
    </div>
    {note && <p className="mt-2 px-1 text-[13px] leading-snug text-slate-600 dark:text-slate-400">{note}</p>}
  </section>
);

export const SettingIcon: React.FC<{ icon: LucideIcon; danger?: boolean; busy?: boolean }> = ({ icon, danger, busy }) => {
  const Icon = busy ? Loader2 : icon;
  return (
    <span
      aria-hidden="true"
      className={cn(
        'grid size-9 shrink-0 place-items-center rounded-[10px]',
        danger
          ? 'bg-rose-50 text-rose-700 dark:bg-rose-500/15 dark:text-rose-300'
          : 'bg-indigo-50 text-indigo-700 dark:bg-indigo-500/15 dark:text-indigo-300',
      )}
    >
      <Icon className={cn('size-5', busy && 'animate-spin')} />
    </span>
  );
};

export const settingRowClass =
  'flex min-h-15 w-full items-center gap-3 px-3.5 py-2.5 text-left transition-colors hover:bg-slate-50 dark:hover:bg-slate-800/60';

interface SettingRowContentProps {
  icon: LucideIcon;
  label: string;
  description?: string;
  /** Shown at the end, in place of the arrow. */
  action?: string;
  /** Ends with an arrow: the row opens another screen or a dialog. */
  arrow?: boolean;
  danger?: boolean;
  busy?: boolean;
}

export const SettingRowContent: React.FC<SettingRowContentProps> = ({ icon, label, description, action, arrow, danger, busy }) => (
  <>
    <SettingIcon icon={icon} danger={danger} busy={busy} />
    <span className="min-w-0 flex-1">
      <span className={cn('block text-[15px] leading-5 font-medium', danger ? 'text-rose-700 dark:text-rose-300' : 'text-slate-900 dark:text-slate-100')}>{label}</span>
      {description && <span className="mt-0.5 block text-[13px] leading-[1.125rem] wrap-break-word text-slate-600 dark:text-slate-400">{description}</span>}
    </span>
    {action && <span className="shrink-0 text-sm font-medium text-indigo-700 dark:text-indigo-300">{action}</span>}
    {arrow && <ChevronRight aria-hidden="true" className="size-4.5 shrink-0 text-slate-500 dark:text-slate-400" />}
  </>
);

export const SettingRow: React.FC<SettingRowContentProps & { onClick: () => void; disabled?: boolean }> = ({ onClick, disabled, ...content }) => (
  <button
    type="button"
    onClick={onClick}
    disabled={disabled}
    className={cn(settingRowClass, 'focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-indigo-500 disabled:opacity-60')}
  >
    <SettingRowContent {...content} />
  </button>
);
