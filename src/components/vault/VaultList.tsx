import { useMemo, useState } from 'react';
import type { FC, ReactNode } from 'react';
import { ArrowLeft, ChevronRight, Clock, Download, ExternalLink, Plus, Search, Settings2, ShieldAlert, ShieldCheck, Star, Trash2, Upload, UserRound } from 'lucide-react';
import type { VaultEntry, VaultItemKind } from '../../lib/passwordVault';
import { groupBySite } from '../../lib/vaultSites';
import type { SiteGroup } from '../../lib/vaultSites';
import { beginExternalActivity, endExternalActivity } from '../../lib/externalActivity';
import { Button } from '../ui/Button';
import { Card } from '../ui/Card';
import { cn } from '../../lib/cn';
import { CopyButton, inputClass, ItemAvatar, itemSubtitle, KIND_PLURAL, kindOf } from './VaultParts';
import { problemCount } from '../../lib/vaultHealth';
import type { VaultHealth } from '../../lib/vaultHealth';

type Filter = 'all' | 'favorites' | VaultItemKind | `category:${string}`;

const Chip: FC<{ active: boolean; onClick: () => void; children: ReactNode }> = ({ active, onClick, children }) => (
  <button type="button" aria-pressed={active} onClick={onClick}
    className={cn('inline-flex min-h-11 shrink-0 items-center gap-1 rounded-full border px-3.5 text-sm font-semibold',
      active ? 'border-transparent bg-indigo-600 text-white'
        : 'border-slate-300 text-slate-600 hover:bg-slate-100 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800')}>
    {children}
  </button>
);

/** The most serious problem of an item, or of any account in a site's row. */
function ProblemBadge({ ids, health }: { ids: string[]; health: VaultHealth }) {
  const has = (list: string[]) => ids.some((id) => list.includes(id));
  const label = has(health.leaked) ? 'Leaked' : has(health.weak) ? 'Weak' : has(health.reused) ? 'Reused' : null;
  if (!label) return null;
  return (
    <span className={cn('shrink-0 rounded-full px-2 text-[11px] font-semibold', label === 'Reused'
      ? 'bg-amber-50 text-amber-800 dark:bg-amber-950 dark:text-amber-100' : 'bg-rose-50 text-rose-700 dark:bg-rose-950 dark:text-rose-200')}>{label}</span>
  );
}

const rowClass = 'flex min-w-0 flex-1 items-center gap-3 rounded-xl p-1 text-left hover:bg-slate-50 focus:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500 dark:hover:bg-slate-800/50';

const ItemRow: FC<{
  entry: VaultEntry;
  title: string;
  health: VaultHealth;
  onOpen: () => void;
  onCopy: (text: string) => Promise<void>;
}> = ({ entry, title, health, onOpen, onCopy }) => {
  const kind = kindOf(entry);
  const copyValue = kind === 'card' ? entry.card?.number : kind === 'note' ? entry.notes : entry.password;
  const subtitle = itemSubtitle(entry);
  return (
    <li className="flex items-center gap-1 px-2 py-2">
      <button type="button" onClick={onOpen} className={rowClass}>
        <ItemAvatar entry={entry} />
        <span className="min-w-0 flex-1">
          <span className="flex items-center gap-1.5">
            <span className="truncate font-semibold">{title}</span>
            {entry.favorite && <Star className="size-3.5 shrink-0 fill-amber-400 text-amber-500" />}
            <ProblemBadge ids={[entry.id]} health={health} />
          </span>
          {subtitle !== title && <span className="block truncate text-xs text-slate-500 dark:text-slate-400">{subtitle}</span>}
        </span>
      </button>
      {kind === 'login' && entry.username && <CopyButton icon={UserRound} label={`Copy username for ${title}`} onCopy={() => onCopy(entry.username)} />}
      {copyValue && <CopyButton label={`Copy ${kind === 'card' ? 'card number' : kind === 'note' ? 'note' : 'password'} for ${title}`} onCopy={() => onCopy(copyValue)} />}
    </li>
  );
};

const SiteRow: FC<{ group: SiteGroup; health: VaultHealth; onOpen: () => void }> = ({ group, health, onOpen }) => {
  return (
    <li className="flex items-center px-2 py-2">
      <button type="button" onClick={onOpen} className={rowClass}>
        <ItemAvatar entry={{ ...group.entries[0], title: group.label }} />
        <span className="min-w-0 flex-1">
          <span className="flex items-center gap-1.5">
            <span className="truncate font-semibold">{group.label}</span>
            {group.favorite && <Star className="size-3.5 shrink-0 fill-amber-400 text-amber-500" />}
            <ProblemBadge ids={group.entries.map((entry) => entry.id)} health={health} />
          </span>
          <span className="block text-xs text-slate-500 dark:text-slate-400">{group.entries.length} accounts</span>
        </span>
        <ChevronRight className="mr-2 size-5 shrink-0 text-slate-400" aria-hidden />
      </button>
    </li>
  );
};

function CheckupCard({ health, onOpen }: { health: VaultHealth; onOpen: () => void }) {
  const problems = problemCount(health);
  const text = problems ? `${problems} ${problems === 1 ? 'password needs' : 'passwords need'} attention`
    : health.unchecked ? 'Check your passwords for known leaks' : 'No problems found';
  const Icon = problems ? ShieldAlert : ShieldCheck;
  return (
    <button type="button" onClick={onOpen}
      className="flex w-full items-center gap-3 rounded-2xl border border-slate-200 bg-white p-4 text-left shadow-sm transition-colors hover:border-indigo-300 focus:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500 dark:border-slate-800 dark:bg-slate-900 dark:hover:border-indigo-700">
      <Icon className={cn('size-7 shrink-0', health.leaked.length ? 'text-rose-600 dark:text-rose-400' : problems ? 'text-amber-600 dark:text-amber-400'
        : health.unchecked ? 'text-indigo-600 dark:text-indigo-400' : 'text-emerald-600 dark:text-emerald-400')} aria-hidden />
      <span className="min-w-0 flex-1">
        <span className="block font-bold">Checkup</span>
        <span className="block text-sm text-slate-600 dark:text-slate-300">{text}</span>
      </span>
      <ChevronRight className="size-5 shrink-0 text-slate-400" aria-hidden />
    </button>
  );
}

/** A button that opens the CSV picker. */
function ImportButton({ busy, onImport }: { busy: boolean; onImport: (file: File) => void }) {
  const [input, setInput] = useState<HTMLInputElement | null>(null);
  return (
    <>
      <input ref={(node) => {
        setInput(node);
        node?.addEventListener('cancel', endExternalActivity);
        return () => node?.removeEventListener('cancel', endExternalActivity);
      }} type="file" accept=".csv,text/csv,text/comma-separated-values" className="hidden" onChange={(event) => {
        const file = event.currentTarget.files?.[0];
        event.currentTarget.value = '';
        if (file) onImport(file);
        else endExternalActivity();
      }} />
      <Button disabled={busy} onClick={() => { beginExternalActivity(); input?.click(); }}><Upload className="size-4" /> Import from Google</Button>
    </>
  );
}

export function VaultList({ entries, health, trashCount, backupDue, busy, onOpen, onOpenSite, onAdd, onCopy, onCheckup, onTrash, onSettings, onImport }: {
  entries: VaultEntry[];
  health: VaultHealth;
  trashCount: number;
  backupDue: boolean;
  busy: boolean;
  onOpen: (entry: VaultEntry) => void;
  onOpenSite: (key: string) => void;
  onAdd: () => void;
  onCopy: (text: string) => Promise<void>;
  onCheckup: () => void;
  onTrash: () => void;
  onSettings: () => void;
  onImport: (file: File) => void;
}) {
  const [query, setQuery] = useState('');
  const [filter, setFilter] = useState<Filter>('all');
  const chips = useMemo(() => {
    const kinds = new Set(entries.map(kindOf));
    const list: { filter: Filter; label: ReactNode }[] = [];
    if (entries.some((entry) => entry.favorite)) list.push({ filter: 'favorites', label: <><Star className="size-3.5" /> Favourites</> });
    if (kinds.size > 1) for (const kind of ['login', 'card', 'wifi', 'note'] as const) if (kinds.has(kind)) list.push({ filter: kind, label: KIND_PLURAL[kind] });
    for (const category of [...new Set(entries.map((entry) => entry.category))].sort()) if (category) list.push({ filter: `category:${category}`, label: category });
    return list;
  }, [entries]);
  // The last item of a filter can go away while the filter is on.
  const current = chips.some((chip) => chip.filter === filter) ? filter : 'all';
  const groups = useMemo(() => {
    const needle = query.trim().toLowerCase();
    return groupBySite(entries.filter((entry) => {
      if (current === 'favorites' && !entry.favorite) return false;
      if (current.startsWith('category:') && entry.category !== current.slice(9)) return false;
      if ((['login', 'card', 'wifi', 'note'] as string[]).includes(current) && kindOf(entry) !== current) return false;
      return !needle || [entry.title, entry.website, entry.username, entry.category ?? '', entry.notes]
        .some((value) => value.toLowerCase().includes(needle));
    }));
  }, [entries, current, query]);

  const footer = (
    <div className="flex flex-wrap gap-2">
      {(entries.length > 0 || trashCount > 0) && <Button variant="ghost" className="min-h-11" size="sm" onClick={onTrash}><Trash2 className="size-4" /> Trash{trashCount ? ` (${trashCount})` : ''}</Button>}
      <Button variant="ghost" className="min-h-11" size="sm" onClick={onSettings}><Settings2 className="size-4" /> Vault settings</Button>
    </div>
  );

  if (entries.length === 0) {
    return (
      <div className="space-y-3">
        <Card className="space-y-4 p-5">
          <div className="space-y-1">
            <h3 className="text-lg font-bold">Bring your passwords here</h3>
            <p className="text-sm text-slate-600 dark:text-slate-300">Import them from Google, or add them one by one.</p>
          </div>
          <div className="flex flex-wrap gap-2">
            <ImportButton busy={busy} onImport={onImport} />
            <Button variant="secondary" disabled={busy} onClick={onAdd}><Plus className="size-4" /> Add a password</Button>
          </div>
          <details>
            <summary className="flex min-h-11 cursor-pointer items-center text-sm font-semibold text-indigo-700 dark:text-indigo-300">How to export from Google</summary>
            <ol className="list-decimal space-y-1 pl-5 text-sm text-slate-600 dark:text-slate-300">
              <li>Open <a className="font-semibold underline" href="https://passwords.google.com" target="_blank" rel="noopener noreferrer">Google Password Manager</a> and go to its settings.</li>
              <li>Choose Export passwords and save the CSV file.</li>
              <li>Import that file here, then delete it: it is not encrypted.</li>
            </ol>
          </details>
        </Card>
        {footer}
      </div>
    );
  }

  return (
    <div className="space-y-3">
      <div className="flex gap-2">
        <label className="relative min-w-0 flex-1">
          <span className="sr-only">Search vault</span>
          <Search className="pointer-events-none absolute left-4 top-1/2 size-5 -translate-y-1/2 text-slate-400" />
          <input type="search" placeholder="Search passwords" className={cn(inputClass, 'min-h-12 rounded-full pl-12')} value={query}
            onChange={(event) => setQuery(event.target.value)} />
        </label>
        <Button className="min-h-12 min-w-12 rounded-full" disabled={busy} onClick={onAdd} aria-label="Add item"><Plus className="size-5" /><span className="hidden sm:inline">Add</span></Button>
      </div>

      {health.checked > 0 && !query && <CheckupCard health={health} onOpen={onCheckup} />}

      {backupDue && !query && (
        <div className="flex flex-wrap items-center gap-2 rounded-xl bg-indigo-50 p-3 text-sm text-indigo-900 dark:bg-indigo-950 dark:text-indigo-100">
          <Clock className="size-4 shrink-0" />
          <span className="min-w-0 flex-1">No backup in 30 days. Save one in case you lose access.</span>
          <Button size="sm" variant="secondary" disabled={busy} onClick={onSettings}><Download className="size-4" /> Save backup</Button>
        </div>
      )}

      {chips.length > 0 && (
        <div className="flex gap-2 overflow-x-auto pb-1">
          <Chip active={current === 'all'} onClick={() => setFilter('all')}>All</Chip>
          {chips.map((chip) => <Chip key={chip.filter} active={current === chip.filter} onClick={() => setFilter(chip.filter)}>{chip.label}</Chip>)}
        </div>
      )}

      <Card className="p-1">
        {groups.length === 0 && <p className="p-4 text-sm text-slate-500 dark:text-slate-400">Nothing matches.</p>}
        <ul className="divide-y divide-slate-200 dark:divide-slate-800">
          {groups.map((group) => (group.entries.length === 1
            ? <ItemRow key={group.key} entry={group.entries[0]} title={group.entries[0].title} health={health} onOpen={() => onOpen(group.entries[0])} onCopy={onCopy} />
            : <SiteRow key={group.key} group={group} health={health} onOpen={() => onOpenSite(group.key)} />))}
        </ul>
      </Card>
      {footer}
    </div>
  );
}

/** Every account of one site. */
export function VaultSitePanel({ group, url, health, busy, onBack, onOpen, onCopy, onAdd }: {
  group: SiteGroup;
  url: string | null;
  health: VaultHealth;
  busy: boolean;
  onBack: () => void;
  onOpen: (entry: VaultEntry) => void;
  onCopy: (text: string) => Promise<void>;
  onAdd: () => void;
}) {
  return (
    <div className="space-y-3">
      <Button variant="ghost" size="sm" className="min-h-11" onClick={onBack}><ArrowLeft className="size-4" /> All items</Button>
      <div className="flex items-center gap-3 px-1">
        <ItemAvatar entry={{ ...group.entries[0], title: group.label }} size="lg" />
        <h3 className="min-w-0 flex-1 truncate text-lg font-bold">{group.label}</h3>
        {url && (
          <a href={url} target="_blank" rel="noopener noreferrer" aria-label={`Open ${group.label}`}
            className="flex size-11 items-center justify-center rounded-xl text-slate-500 hover:bg-slate-100 dark:text-slate-400 dark:hover:bg-slate-800"><ExternalLink className="size-5" /></a>
        )}
      </div>
      <Card className="p-1">
        <ul className="divide-y divide-slate-200 dark:divide-slate-800">
          {group.entries.map((entry) => <ItemRow key={entry.id} entry={entry} title={entry.username || entry.title} health={health} onOpen={() => onOpen(entry)} onCopy={onCopy} />)}
        </ul>
      </Card>
      <Button variant="secondary" disabled={busy} onClick={onAdd}><Plus className="size-4" /> Add account</Button>
    </div>
  );
}
