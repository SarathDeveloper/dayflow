import React, { useEffect, useState } from 'react';
import { AlertTriangle, Check, CheckCircle2, CloudDownload, CloudOff, Loader2, LogOut, RefreshCw, ShieldCheck, XCircle } from 'lucide-react';
import { showConfirm } from './ui/AppDialog';
import { SettingRow, SettingsGroup } from './ui/SettingsList';
import { cn } from '../lib/cn';
import type { CloudSyncApi } from '../hooks/useCloudSync';
import type { CloudCheckStep } from '../services/cloudSyncService';

interface CloudSyncSectionProps {
  sync: CloudSyncApi;
}

function formatRelative(iso: string | null): string {
  if (!iso) return 'Never synced';
  const time = Date.parse(iso);
  if (!Number.isFinite(time)) return 'Never synced';
  const minutes = Math.round((Date.now() - time) / 60_000);
  if (minutes < 1) return 'Synced just now';
  if (minutes < 60) return `Synced ${minutes} min ago`;
  const hours = Math.round(minutes / 60);
  if (hours < 24) return `Synced ${hours} h ago`;
  return `Synced ${Math.round(hours / 24)} d ago`;
}

/** Who is signed in and whether their data is synced: the card at the top of Settings. */
export const AccountSummary: React.FC<CloudSyncSectionProps> = ({ sync }) => {
  const { status, account, lastSyncedAt, error, configured } = sync;
  const failed = status === 'error';
  const StatusIcon = status === 'syncing' ? Loader2 : failed ? AlertTriangle : Check;
  const line = !configured
    ? 'Sync is off. Data stays here.'
    : status === 'syncing' ? 'Syncing…'
    : failed ? error ?? 'Last sync failed.'
    : formatRelative(lastSyncedAt);
  return (
    <>
      <span aria-hidden="true" className="grid size-11 shrink-0 place-items-center rounded-full bg-indigo-600 text-[17px] font-semibold text-white">
        {account ? account.email.charAt(0).toUpperCase() : <CloudOff className="size-5" />}
      </span>
      <span className="min-w-0 flex-1">
        <span className="block truncate text-[15px] leading-5 font-semibold text-slate-900 dark:text-slate-100">{account?.email ?? 'This device only'}</span>
        <span
          className={cn(
            'mt-0.5 flex items-start gap-1.5 text-[13px] leading-[1.125rem]',
            !configured || !account ? 'text-slate-600 dark:text-slate-400'
              : failed ? 'text-amber-800 dark:text-amber-300'
              : 'text-emerald-800 dark:text-emerald-300',
          )}
        >
          {configured && account && <StatusIcon aria-hidden="true" className={cn('mt-0.5 size-3.5 shrink-0', status === 'syncing' && 'animate-spin')} />}
          <span className="min-w-0 wrap-break-word">{line}</span>
        </span>
      </span>
    </>
  );
};

/** Account and sync controls. Sign-in itself happens on the login screen before the app opens. */
export const CloudSyncSection: React.FC<CloudSyncSectionProps> = ({ sync }) => {
  const { status, account, configured } = sync;
  const isBusy = status === 'syncing';
  const [checking, setChecking] = useState(false);
  const [signingOut, setSigningOut] = useState(false);
  const [checks, setChecks] = useState<CloudCheckStep[] | null>(null);

  useEffect(() => {
    if (!account) setChecks(null);
  }, [account]);

  const runCheck = async () => {
    setChecking(true);
    setChecks(null);
    try {
      setChecks(await sync.testConnection());
    } catch (e) {
      setChecks([{ step: 'Connection test', ok: false, message: e instanceof Error ? e.message : String(e) }]);
    } finally {
      setChecking(false);
    }
  };

  const restore = async () => {
    const confirmed = await showConfirm({
      title: 'Restore from the cloud?',
      message: 'This device is replaced with the cloud copy. Unsynced changes are lost.',
      tone: 'warning',
      confirmLabel: 'Restore',
    });
    if (confirmed) void sync.restoreFromCloud();
  };

  const signOut = async () => {
    const confirmed = await showConfirm({
      title: 'Sign out of Dayflow?',
      message: 'Your data stays on this device. You need to sign in again to use the app.',
      confirmLabel: 'Sign out',
    });
    if (!confirmed) return;
    setSigningOut(true);
    void sync.disconnect().finally(() => setSigningOut(false));
  };

  return (
    <>
      <div className="flex items-center gap-3 rounded-2xl border border-slate-200 bg-white p-3.5 dark:border-slate-800 dark:bg-slate-900">
        <AccountSummary sync={sync} />
      </div>

      {configured && account && (
        <>
          <SettingsGroup title="Sync" note="Synced to your account, with a full offline copy here.">
            <SettingRow icon={RefreshCw} label="Sync now" busy={isBusy} disabled={isBusy || signingOut} onClick={() => void sync.syncNow()} />
            <SettingRow icon={ShieldCheck} label="Test connection" busy={checking} disabled={isBusy || checking || signingOut} onClick={() => void runCheck()} />
            {checks && (
              <ul aria-label="Connection test results" className="space-y-2 px-3.5 py-3">
                {checks.map((check, index) => (
                  <li key={`${check.step}-${index}`} className="flex items-start gap-2 text-[13px] leading-[1.125rem]">
                    {check.ok ? (
                      <CheckCircle2 role="img" aria-label="Passed" className="size-4 shrink-0 text-emerald-700 dark:text-emerald-400" />
                    ) : (
                      <XCircle role="img" aria-label="Failed" className="size-4 shrink-0 text-rose-700 dark:text-rose-400" />
                    )}
                    <span className="min-w-0 wrap-break-word text-slate-600 dark:text-slate-300">
                      <span className="font-semibold text-slate-900 dark:text-slate-100">{check.step}:</span> {check.message}
                    </span>
                  </li>
                ))}
              </ul>
            )}
            <SettingRow icon={CloudDownload} label="Restore from cloud" description="Replaces the data on this device" arrow disabled={isBusy || signingOut} onClick={() => void restore()} />
          </SettingsGroup>

          <SettingsGroup>
            <SettingRow icon={LogOut} label={signingOut ? 'Signing out…' : 'Sign out'} danger busy={signingOut} disabled={signingOut} onClick={() => void signOut()} />
          </SettingsGroup>
        </>
      )}
    </>
  );
};
