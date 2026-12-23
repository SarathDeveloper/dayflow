import { ArrowLeft, ExternalLink, Pencil, RefreshCw, ShieldAlert, ShieldCheck } from 'lucide-react';
import type { VaultEntry } from '../../lib/passwordVault';
import { problemCount } from '../../lib/vaultHealth';
import type { VaultHealth } from '../../lib/vaultHealth';
import { openableUrl } from '../../lib/vaultSites';
import { Button } from '../ui/Button';
import { Card } from '../ui/Card';
import { cn } from '../../lib/cn';
import { ItemAvatar } from './VaultParts';

const actionClass = 'inline-flex min-h-11 items-center gap-1.5 rounded-xl px-3 text-sm font-bold text-indigo-700 hover:bg-indigo-50 focus:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500 dark:text-indigo-300 dark:hover:bg-indigo-950';

export function VaultCheckup({ entries, health, busy, onBack, onOpen, onEdit, onCheckLeaks }: {
  entries: VaultEntry[];
  health: VaultHealth;
  busy: boolean;
  onBack: () => void;
  onOpen: (entry: VaultEntry) => void;
  onEdit: (entry: VaultEntry) => void;
  onCheckLeaks: () => void;
}) {
  const byId = new Map(entries.map((entry) => [entry.id, entry]));
  const problems = problemCount(health);
  const Icon = problems ? ShieldAlert : ShieldCheck;

  /** "Same as Amazon and 2 more" */
  const sharedWith = (entry: VaultEntry) => {
    const others = entries.filter((other) => other.id !== entry.id && health.reused.includes(other.id) && other.password === entry.password);
    return others.length ? `Same as ${others[0].title}${others.length > 1 ? ` and ${others.length - 1} more` : ''}` : entry.username;
  };

  const group = (title: string, hint: string, ids: string[], tone: string, detail: (entry: VaultEntry) => string) => ids.length > 0 && (
    <Card className="space-y-2 p-4">
      <h3 className={cn('font-bold', tone)}>{title} ({ids.length})</h3>
      <p className="text-sm text-slate-600 dark:text-slate-300">{hint}</p>
      <ul className="divide-y divide-slate-200 dark:divide-slate-800">
        {ids.map((id) => byId.get(id)).filter((entry): entry is VaultEntry => Boolean(entry)).map((entry) => {
          const url = openableUrl(entry.website);
          return (
            <li key={entry.id} className="py-2">
              <button type="button" onClick={() => onOpen(entry)} className="flex w-full items-center gap-3 rounded-xl text-left focus:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500">
                <ItemAvatar entry={entry} />
                <span className="min-w-0 flex-1">
                  <span className="block truncate font-semibold">{entry.title}</span>
                  <span className="block truncate text-xs text-slate-500 dark:text-slate-400">{detail(entry)}</span>
                </span>
              </button>
              <div className="flex flex-wrap pl-10">
                {url && <a href={url} target="_blank" rel="noopener noreferrer" aria-label={`Change password on ${entry.title}`} className={actionClass}><ExternalLink className="size-4" /> Change password</a>}
                <button type="button" disabled={busy} aria-label={`Save new password for ${entry.title}`} onClick={() => onEdit(entry)} className={actionClass}><Pencil className="size-4" /> {url ? 'Save new one' : 'Edit'}</button>
              </div>
            </li>
          );
        })}
      </ul>
    </Card>
  );

  return (
    <div className="space-y-3">
      <Button variant="ghost" size="sm" className="min-h-11" onClick={onBack}><ArrowLeft className="size-4" /> All items</Button>
      <Card className="space-y-3 p-4">
        <div className="flex items-center gap-3">
          <Icon className={cn('size-9 shrink-0', health.leaked.length ? 'text-rose-600 dark:text-rose-400' : problems ? 'text-amber-600 dark:text-amber-400' : 'text-emerald-600 dark:text-emerald-400')} aria-hidden />
          <div role="status">
            <h3 className="text-lg font-bold">{problems ? `${problems} ${problems === 1 ? 'password needs' : 'passwords need'} attention` : 'No problems found'}</h3>
            <p className="text-sm text-slate-600 dark:text-slate-300">
              {health.unchecked === 0 ? `Checked ${health.checked} for leaks, reuse and strength.`
                : `${health.unchecked === health.checked ? 'Passwords are' : `${health.unchecked} new or changed ${health.unchecked === 1 ? 'password is' : 'passwords are'}`} not checked for leaks yet.`}
            </p>
          </div>
        </div>
        <Button variant={health.unchecked ? 'primary' : 'secondary'} disabled={busy || health.checked === 0} onClick={onCheckLeaks}>
          <RefreshCw className={cn('size-4', busy && 'animate-spin')} /> {busy ? 'Checking…' : health.unchecked ? 'Check for leaks' : 'Check again'}
        </Button>
        <details>
          <summary className="flex min-h-11 cursor-pointer items-center text-sm font-semibold text-indigo-700 dark:text-indigo-300">How it works</summary>
          <p className="text-sm text-slate-600 dark:text-slate-300">
            Each password is turned into a hash on this device. Only its first 5 characters go to Have I Been Pwned, which answers with every leaked hash that starts the same way. The match is made here, so your passwords never leave this device. Results are forgotten when you leave the vault.
          </p>
        </details>
      </Card>
      {problems > 0 && <p className="px-1 text-sm text-slate-600 dark:text-slate-300">Change each password on its site, then save the new one here.</p>}
      {group('Leaked', 'Found in known data leaks. Change these first.', health.leaked, 'text-rose-700 dark:text-rose-300', (entry) => entry.username)}
      {group('Reused', 'If one site leaks it, the others are open too.', health.reused, 'text-amber-800 dark:text-amber-200', sharedWith)}
      {group('Weak', 'Short or easy to guess.', health.weak, 'text-rose-700 dark:text-rose-300', (entry) => entry.username)}
      {group('Old', 'Not changed for over a year.', health.old, 'text-slate-700 dark:text-slate-200', (entry) => entry.username)}
    </div>
  );
}
