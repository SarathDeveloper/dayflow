import { useState } from 'react';
import type { FormEvent } from 'react';
import {
  AlertTriangle, ArrowLeft, Download, Fingerprint, RotateCcw, Upload,
} from 'lucide-react';
import type { VaultEntry } from '../../lib/passwordVault';
import { AUTO_LOCK_CHOICES } from '../../services/vaultPrefs';
import type { AutoLockMinutes } from '../../services/vaultPrefs';
import type { QuickUnlockStatus } from '../../services/vaultQuickUnlock';
import { MIN_VAULT_PASSPHRASE } from '../../lib/passwordVault';
import { beginExternalActivity, endExternalActivity } from '../../lib/externalActivity';
import { Button } from '../ui/Button';
import { Card } from '../ui/Card';
import { cn } from '../../lib/cn';
import { VaultAutofillCard } from './VaultAutofillCard';
import { inputClass, ItemAvatar, itemSubtitle, labelClass } from './VaultParts';

export const TRASH_DAYS = 30;

// ---------------------------------------------------------------------------
// Trash
// ---------------------------------------------------------------------------

export function VaultTrashPanel({ entries, busy, now, onBack, onRestore, onDelete }: {
  entries: VaultEntry[];
  busy: boolean;
  now: number;
  onBack: () => void;
  onRestore: (entry: VaultEntry) => void;
  onDelete: (entry: VaultEntry) => void;
}) {
  const [confirming, setConfirming] = useState<string>();
  return (
    <div className="space-y-3">
      <Button variant="ghost" size="sm" onClick={onBack}><ArrowLeft className="size-4" /> All items</Button>
      <Card className="space-y-1 p-4">
        <h3 className="text-lg font-bold">Trash</h3>
        <p className="text-sm text-slate-600 dark:text-slate-300">Items here are deleted for good {TRASH_DAYS} days after you trash them, on all your devices.</p>
      </Card>
      {entries.length === 0 && <p className="text-sm text-slate-500 dark:text-slate-400">The trash is empty.</p>}
      {entries.map((entry) => {
        const daysLeft = Math.max(0, TRASH_DAYS - Math.floor((now - Date.parse(entry.trashedAt ?? '')) / 86_400_000));
        return (
          <Card key={entry.id} className="space-y-2 p-3">
            <div className="flex items-center gap-3">
              <ItemAvatar entry={entry} />
              <div className="min-w-0 flex-1">
                <div className="truncate font-semibold">{entry.title}</div>
                <div className="text-xs text-slate-500 dark:text-slate-400">{itemSubtitle(entry)} · deleted in {daysLeft} {daysLeft === 1 ? 'day' : 'days'}</div>
              </div>
            </div>
            {confirming === entry.id ? (
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-sm">Delete for good on all devices?</span>
                <Button size="sm" variant="destructive" disabled={busy} onClick={() => onDelete(entry)}>Delete forever</Button>
                <Button size="sm" variant="ghost" disabled={busy} onClick={() => setConfirming(undefined)}>Cancel</Button>
              </div>
            ) : (
              <div className="flex flex-wrap gap-2">
                <Button size="sm" variant="secondary" disabled={busy} onClick={() => onRestore(entry)}><RotateCcw className="size-4" /> Restore</Button>
                <Button size="sm" variant="ghost" disabled={busy} onClick={() => setConfirming(entry.id)}>Delete forever</Button>
              </div>
            )}
          </Card>
        );
      })}
    </div>
  );
}

// ---------------------------------------------------------------------------
// Settings
// ---------------------------------------------------------------------------

export function VaultSettingsPanel({
  busy, autoLock, quick, lastBackup, onBack, onAutoLock, onEnableQuick, onDisableQuick, onBackup, onImportBackup, onImportCsv,
}: {
  busy: boolean;
  autoLock: AutoLockMinutes;
  quick: QuickUnlockStatus | null;
  lastBackup: string | undefined;
  onBack: () => void;
  onAutoLock: (minutes: AutoLockMinutes) => void;
  onEnableQuick: () => void;
  onDisableQuick: () => void;
  onBackup: (password: string) => void;
  onImportBackup: (file: File) => void;
  onImportCsv: (file: File) => void;
}) {
  const [password, setPassword] = useState('');
  const [repeat, setRepeat] = useState('');
  const [backupError, setBackupError] = useState('');
  const quickName = quick?.method === 'fingerprint' ? 'fingerprint' : 'passkey';
  const submitBackup = (event: FormEvent) => {
    event.preventDefault();
    if (password.length < MIN_VAULT_PASSPHRASE) {
      setBackupError(`Use at least ${MIN_VAULT_PASSPHRASE} characters.`);
      return;
    }
    if (password !== repeat) {
      setBackupError('The two passwords do not match.');
      return;
    }
    setBackupError('');
    setPassword('');
    setRepeat('');
    onBackup(password);
  };
  const filePicker = (label: string, accept: string, onPick: (file: File) => void) => (
    <label className={labelClass}>
      <span>{label}</span>
      <input className={inputClass} type="file" accept={accept} disabled={busy}
        onClick={() => beginExternalActivity()}
        onChange={(event) => {
          const file = event.currentTarget.files?.[0];
          event.currentTarget.value = '';
          if (file) onPick(file);
          else endExternalActivity();
        }} />
    </label>
  );

  return (
    <div className="space-y-3">
      <Button variant="ghost" size="sm" onClick={onBack}><ArrowLeft className="size-4" /> All items</Button>

      <Card className="space-y-3 p-4">
        <h3 className="flex items-center gap-2 font-bold"><Fingerprint className="size-5" /> Ask for {quickName} to open</h3>
        {!quick ? <p className="text-sm">Checking this device…</p> : !quick.available ? (
          <p className="text-sm text-slate-600 dark:text-slate-300">
            {quick.method === 'fingerprint'
              ? 'Set up a fingerprint in the phone’s settings to use it here. On older app versions, update the app first.'
              : 'This browser has no fingerprint, face or screen lock it can use for passkeys.'}
          </p>
        ) : quick.enabled ? (
          <>
            <div className="flex flex-wrap items-center gap-2">
              <p className="flex-1 text-sm">On for this device: the vault asks for your {quickName} each time it opens.</p>
              <Button size="sm" variant="secondary" disabled={busy} onClick={onDisableQuick}>Turn off</Button>
            </div>
            <div className="space-y-2">
              <p className="text-sm font-semibold">Lock again after</p>
              <div role="radiogroup" aria-label="Auto-lock after" className="flex gap-2">
                {AUTO_LOCK_CHOICES.map((minutes) => (
                  <button key={minutes} type="button" role="radio" aria-checked={autoLock === minutes} onClick={() => onAutoLock(minutes)}
                    className={cn('min-h-10 flex-1 rounded-xl border text-sm font-semibold',
                      autoLock === minutes ? 'border-indigo-500 bg-indigo-50 text-indigo-800 dark:bg-indigo-950 dark:text-indigo-200'
                        : 'border-slate-300 dark:border-slate-700')}>
                    {minutes} min
                  </button>
                ))}
              </div>
              <p className="text-xs text-slate-500 dark:text-slate-400">The Android app also locks the vault when you leave the app.</p>
            </div>
          </>
        ) : (
          <div className="space-y-2">
            <p className="text-sm text-slate-600 dark:text-slate-300">
              {quick.method === 'fingerprint'
                ? 'Off: anyone who can open Dayflow on this phone can open the vault. Turn this on to ask for your fingerprint first.'
                : 'Off: anyone who can open Dayflow in this browser can open the vault. Turn this on to ask for Windows Hello, Touch ID or your phone’s screen lock first (needs a current Chrome or Edge).'}
            </p>
            <Button disabled={busy} onClick={onEnableQuick}><Fingerprint className="size-4" /> Turn on</Button>
          </div>
        )}
      </Card>

      <VaultAutofillCard />

      <Card className="space-y-3 p-4">
        <h3 className="flex items-center gap-2 font-bold"><Download className="size-5" /> Backup file</h3>
        <p className="text-sm text-slate-600 dark:text-slate-300">
          {lastBackup ? `Last saved on this device: ${lastBackup.slice(0, 10)}.` : 'No backup saved from this device yet.'}
          {' '}Your vault already syncs with your account. A backup file is an extra copy, locked with a password you choose now.
        </p>
        <form className="space-y-2" onSubmit={submitBackup} autoComplete="off">
          <div className="grid gap-2 sm:grid-cols-2">
            <label className={labelClass}>
              <span>Backup password</span>
              <input className={inputClass} type="password" maxLength={256} autoComplete="new-password" value={password}
                disabled={busy} onChange={(event) => setPassword(event.target.value)} />
            </label>
            <label className={labelClass}>
              <span>Repeat password</span>
              <input className={inputClass} type="password" maxLength={256} autoComplete="new-password" value={repeat}
                disabled={busy} onChange={(event) => setRepeat(event.target.value)} />
            </label>
          </div>
          {backupError && <p role="alert" className="text-sm text-rose-700 dark:text-rose-300">{backupError}</p>}
          <Button type="submit" variant="secondary" disabled={busy}><Download className="size-4" /> Save backup file</Button>
        </form>
      </Card>

      <Card className="space-y-3 p-4">
        <h3 className="flex items-center gap-2 font-bold"><Upload className="size-5" /> Import</h3>
        {filePicker('Dayflow backup file (.json)', '.json,application/json', onImportBackup)}
        {filePicker('Chrome, Google Password Manager or Bitwarden export (.csv)', '.csv,text/csv', onImportCsv)}
        <p className="flex gap-2 text-xs text-amber-800 dark:text-amber-200">
          <AlertTriangle className="size-4 shrink-0" /> A CSV export holds your passwords unencrypted. Delete the file after importing.
        </p>
      </Card>
    </div>
  );
}