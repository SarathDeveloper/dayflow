import React, { useEffect, useRef, useState } from 'react';
import {
  ArrowLeft, Bell, CalendarClock, Check, ChevronRight, Cloud, Download, Folder, FolderX, HardDrive, LockKeyhole, Moon, RotateCcw, SlidersHorizontal, Sun, Upload, X,
} from 'lucide-react';
import { NotificationSettings } from '../types';
import { setAppLockEnabled } from '../lib/appLock';
import { cn } from '../lib/cn';
import { pushBackHandler } from '../lib/overlayBack';
import { isNativeAndroid } from '../lib/platform';
import {
  forgetAppLockCredential,
  isAppLockActive,
  isAppLockSupported,
  promptAppUnlock,
  setUpAppLock,
} from '../services/appLock';
import { storedAccount } from '../services/cloudSyncService';
import { isAppUpdaterAvailable } from '../services/appUpdater';
import { showConfirm } from './ui/AppDialog';
import { SettingRow, SettingRowContent, settingRowClass, SettingsGroup } from './ui/SettingsList';
import { SettingSwitch } from './ui/SettingSwitch';
import { AppUpdatesSection } from './AppUpdatesSection';
import { AccountSummary, CloudSyncSection } from './CloudSyncSection';
import { planningSummary, ProgressSettingsSection } from './ProgressSettingsSection';
import type { CloudSyncApi } from '../hooks/useCloudSync';

/**
 * On a computer these are the side menu. On a phone `general` is the first
 * screen, a list that also links to the others.
 */
const pages = [
  { id: 'general', label: 'General', icon: SlidersHorizontal },
  { id: 'planning', label: 'Planning', icon: CalendarClock },
  { id: 'account', label: 'Account and sync', icon: Cloud },
  { id: 'backup', label: 'Backup', icon: HardDrive },
] as const;
type PageId = (typeof pages)[number]['id'];

/** Matches the `md:` classes below, where the side menu shows. */
const hasSideMenu = () => window.matchMedia('(min-width: 48rem)').matches;

const iconButton = 'grid size-11 shrink-0 place-items-center rounded-xl text-slate-600 hover:bg-slate-200/70 hover:text-slate-900 focus-visible:outline-2 focus-visible:outline-indigo-500 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-white';

function savedAt(iso: string): string {
  return `Last saved ${new Date(iso).toLocaleString('en-IN', { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' })}`;
}

interface SettingsModalProps {
  isOpen: boolean;
  onClose: () => void;
  settings: NotificationSettings;
  theme: 'light' | 'dark';
  onToggleTheme: () => void;
  onUpdateSettings: (newSettings: NotificationSettings) => void;
  onResetTasks: () => void;
  onExportData: () => void;
  onImportData: (e: React.ChangeEvent<HTMLInputElement>) => void;
  backupFolderSupported: boolean;
  backupFolderName: string | null;
  backupLastSavedAt: string | null;
  backupFolderError: string;
  onChooseBackupFolder: () => void;
  onStopBackupFolder: () => void;
  cloudSync: CloudSyncApi;
  /** Sound, voice, quiet hours and alarm songs live on the Notifications page. */
  onOpenNotifications: () => void;
}

export const SettingsModal: React.FC<SettingsModalProps> = ({
  isOpen,
  onClose,
  settings,
  theme,
  onToggleTheme,
  onUpdateSettings,
  onResetTasks,
  onExportData,
  onImportData,
  backupFolderSupported,
  backupFolderName,
  backupLastSavedAt,
  backupFolderError,
  onChooseBackupFolder,
  onStopBackupFolder,
  cloudSync,
  onOpenNotifications,
}) => {
  const [page, setPage] = useState<PageId>('general');
  const panelRef = useRef<HTMLDivElement>(null);
  const titleRef = useRef<HTMLHeadingElement>(null);
  const contentRef = useRef<HTMLDivElement>(null);
  const closeRef = useRef<HTMLButtonElement>(null);
  const [appLockOn, setAppLockOn] = useState(() => isAppLockActive());
  const [appLockError, setAppLockError] = useState('');
  const [appLockBusy, setAppLockBusy] = useState(false);
  // Android always has the lock; a browser needs a built-in fingerprint/face/PIN authenticator.
  const [appLockSupported, setAppLockSupported] = useState(() => isNativeAndroid());

  useEffect(() => {
    if (!isOpen) {
      setPage('general');
      return;
    }
    setAppLockOn(isAppLockActive());
    let cancelled = false;
    void isAppLockSupported().then((supported) => {
      if (!cancelled) setAppLockSupported(supported);
    });
    return () => {
      cancelled = true;
    };
  }, [isOpen]);

  useEffect(() => {
    if (!isOpen) return;
    const previous = document.activeElement;
    closeRef.current?.focus();
    return () => {
      if (previous instanceof HTMLElement && previous.isConnected) previous.focus();
    };
  }, [isOpen]);

  // Android Back leaves a page before it closes Settings.
  useEffect(() => {
    if (!isOpen || page === 'general') return;
    return pushBackHandler(() => setPage('general'));
  }, [isOpen, page]);

  // The row that opened a page is gone once it shows: keep the focus in the dialog.
  useEffect(() => {
    if (!isOpen) return;
    if (contentRef.current) contentRef.current.scrollTop = 0;
    if (!panelRef.current?.contains(document.activeElement)) titleRef.current?.focus();
  }, [isOpen, page]);

  if (!isOpen) return null;

  const resetAll = async () => {
    const confirmed = await showConfirm({
      title: 'Delete everything?',
      message: 'Tasks, money, diary, habits, goals and alarms are deleted here and on your synced devices. Export a backup first: this cannot be undone.',
      tone: 'danger',
      confirmLabel: 'Delete everything',
    });
    if (confirmed) onResetTasks();
  };

  const toggleAppLock = async () => {
    if (appLockBusy) return;
    setAppLockError('');
    setAppLockBusy(true);
    try {
      const enabling = !appLockOn;
      // Turning it on checks (Android) or registers (website) the fingerprint. Turning it
      // off asks again on Android; on the website the open app is already unlocked, and a
      // broken fingerprint must not trap the lock on.
      if (enabling || isNativeAndroid()) {
        const result = enabling ? await setUpAppLock(storedAccount()?.email ?? '') : await promptAppUnlock();
        if (!result.ok) {
          if (!result.canceled) setAppLockError(result.message);
          return;
        }
      }
      if (!enabling) forgetAppLockCredential();
      setAppLockEnabled(enabling);
      setAppLockOn(enabling);
    } finally {
      setAppLockBusy(false);
    }
  };

  const title = pages.find(({ id }) => id === page)?.label;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 backdrop-blur-sm sm:p-4 dark:bg-slate-950/80">
      <div
        ref={panelRef}
        role="dialog"
        aria-modal="true"
        aria-label="Settings"
        onKeyDown={(event: React.KeyboardEvent<HTMLDivElement>) => {
          if (event.key === 'Escape' && !event.defaultPrevented) {
            event.preventDefault();
            if (page !== 'general' && !hasSideMenu()) setPage('general');
            else onClose();
          }
          if (event.key !== 'Tab') return;
          const panel: HTMLDivElement = event.currentTarget;
          const controls = Array.from(panel.querySelectorAll<HTMLElement>(
            'button:enabled, input:enabled, select:enabled, summary, a[href]',
          )).filter((element) => element.getClientRects().length > 0 && element.tabIndex >= 0);
          const first = controls[0];
          const last = controls[controls.length - 1];
          if (event.shiftKey && document.activeElement === first) {
            event.preventDefault();
            last?.focus();
          } else if (!event.shiftKey && document.activeElement === last) {
            event.preventDefault();
            first?.focus();
          }
        }}
        className="flex h-dvh w-full min-w-0 scheme-light overflow-hidden bg-slate-50 text-slate-900 shadow-2xl animate-in fade-in sm:h-[min(42rem,94dvh)] sm:max-w-lg sm:rounded-2xl sm:border sm:border-slate-200 md:max-w-4xl dark:scheme-dark dark:bg-slate-950 dark:text-slate-100 dark:sm:border-slate-800"
      >
        <aside className="hidden w-60 shrink-0 flex-col gap-4 border-r border-slate-200 bg-white px-3.5 py-6 md:flex dark:border-slate-800 dark:bg-slate-900">
          <p className="px-3 text-[22px] leading-7 font-bold tracking-tight">Settings</p>
          <nav aria-label="Settings pages" className="flex flex-col gap-1">
            {pages.map(({ id, label, icon: Icon }) => (
              <button
                key={id}
                type="button"
                aria-current={page === id ? 'page' : undefined}
                onClick={() => setPage(id)}
                className={cn(
                  'flex min-h-11 items-center gap-2.5 rounded-[10px] px-3 text-left text-sm font-semibold transition-colors focus-visible:outline-2 focus-visible:outline-indigo-500',
                  page === id
                    ? 'bg-indigo-50 text-indigo-700 dark:bg-indigo-500/20 dark:text-indigo-200'
                    : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-slate-100',
                )}
              >
                <Icon aria-hidden="true" className="size-4.5 shrink-0" />
                {label}
              </button>
            ))}
          </nav>
        </aside>

        <div className="flex min-w-0 flex-1 flex-col">
          <header className="flex shrink-0 items-center gap-1 px-4 pt-[max(0.75rem,env(safe-area-inset-top,0px))] pb-2 md:px-10 md:pt-4">
            {page !== 'general' && (
              <button type="button" aria-label="Back to settings" onClick={() => setPage('general')} className={cn(iconButton, '-ml-2.5 md:hidden')}>
                <ArrowLeft aria-hidden="true" className="size-5.5" />
              </button>
            )}
            <h2 ref={titleRef} tabIndex={-1} className={cn('min-w-0 flex-1 truncate font-bold tracking-tight outline-none md:text-xl', page === 'general' ? 'text-[26px]' : 'text-xl')}>
              {page === 'general' ? (
                <>
                  <span className="md:hidden">Settings</span>
                  <span className="hidden md:inline">General</span>
                </>
              ) : title}
            </h2>
            <button ref={closeRef} type="button" aria-label="Close settings" onClick={onClose} className={cn(iconButton, '-mr-2.5 md:-mr-6')}>
              <X aria-hidden="true" className="size-5.5" />
            </button>
          </header>

          <div ref={contentRef} className="min-h-0 flex-1 space-y-5 overflow-y-auto overscroll-contain px-4 pt-2 pb-[max(1.5rem,env(safe-area-inset-bottom,0px))] md:px-10">
            {page === 'general' && (
              <>
                <button
                  type="button"
                  onClick={() => setPage('account')}
                  className="flex w-full items-center gap-3 rounded-2xl border border-slate-200 bg-white p-3.5 text-left transition-colors hover:bg-slate-100 focus-visible:outline-2 focus-visible:outline-indigo-500 md:hidden dark:border-slate-800 dark:bg-slate-900 dark:hover:bg-slate-800/60"
                >
                  <AccountSummary sync={cloudSync} />
                  <ChevronRight aria-hidden="true" className="size-4.5 shrink-0 text-slate-500 dark:text-slate-400" />
                </button>

                <section>
                  <h3 className="mb-2 px-1 text-[13px] font-semibold text-slate-600 dark:text-slate-400">Appearance</h3>
                  <div role="group" aria-label="Color theme" className="grid grid-cols-2 gap-1 rounded-2xl border border-slate-200 bg-white p-2 md:gap-3 md:border-0 md:bg-transparent md:p-0 dark:border-slate-800 dark:bg-slate-900 md:dark:bg-transparent">
                    {([
                      { value: 'light', label: 'Light', icon: Sun },
                      { value: 'dark', label: 'Dark', icon: Moon },
                    ] as const).map(({ value, label, icon: Icon }) => (
                      <button
                        key={value}
                        type="button"
                        aria-pressed={theme === value}
                        onClick={() => { if (theme !== value) onToggleTheme(); }}
                        className={cn(
                          'min-h-11 rounded-[10px] text-sm font-semibold transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-indigo-500 md:rounded-2xl md:border-2 md:bg-white md:p-2 md:text-slate-900 md:dark:bg-slate-900 md:dark:text-slate-100',
                          theme === value
                            ? 'bg-indigo-600 text-white md:border-indigo-600 md:dark:border-indigo-400'
                            : 'text-slate-600 hover:bg-slate-100 md:border-slate-200 md:hover:border-slate-300 dark:text-slate-400 dark:hover:bg-slate-800 md:dark:border-slate-800 md:dark:hover:border-slate-700',
                        )}
                      >
                        <ThemePreview theme={value} />
                        <span className="flex items-center justify-center gap-2 md:min-h-6 md:justify-between md:px-1">
                          <Icon aria-hidden="true" className="size-4.5 md:hidden" />
                          {label}
                          {theme === value && <Check aria-hidden="true" className="hidden size-4.5 text-indigo-600 md:block dark:text-indigo-300" />}
                        </span>
                      </button>
                    ))}
                  </div>
                </section>

                <SettingsGroup title={appLockSupported || appLockOn ? 'Security and alerts' : 'Alerts'}>
                  {(appLockSupported || appLockOn) && (
                    <div className="px-3.5 py-1.5">
                      <SettingSwitch icon={LockKeyhole} label="App lock" description="Fingerprint, face or PIN opens Dayflow" checked={appLockOn} disabled={appLockBusy} onChange={() => void toggleAppLock()} />
                      {!isNativeAndroid() && (
                        <details className="pl-12 text-[13px] text-slate-600 dark:text-slate-400">
                          <summary className="w-fit cursor-pointer rounded py-1 font-medium text-indigo-700 focus-visible:outline-2 focus-visible:outline-indigo-500 dark:text-indigo-300">How it works</summary>
                          <p className="mt-1 pb-1.5 leading-relaxed">
                            Locks after 1 minute away. Your account password also unlocks it.
                            It blocks access but doesn't encrypt data in this browser.
                          </p>
                        </details>
                      )}
                      {appLockOn && !appLockSupported && (
                        <p className="py-1 pl-12 text-[13px] text-amber-800 dark:text-amber-300">
                          This device lost its fingerprint, face or PIN unlock. Set one up again, or turn the lock off.
                        </p>
                      )}
                      {appLockError && <p role="alert" className="py-1 pl-12 text-[13px] text-rose-700 dark:text-rose-300">{appLockError}</p>}
                    </div>
                  )}
                  <SettingRow icon={Bell} label="Notifications" description="Sounds, quiet hours, alarm songs" arrow onClick={onOpenNotifications} />
                </SettingsGroup>

                <SettingsGroup title="Planning and data" className="md:hidden">
                  <SettingRow icon={CalendarClock} label="Planning" description={planningSummary(settings)} arrow onClick={() => setPage('planning')} />
                  <SettingRow
                    icon={HardDrive}
                    label="Backup"
                    description={backupFolderError || (backupFolderName && backupLastSavedAt ? savedAt(backupLastSavedAt) : 'Export or import your data')}
                    arrow
                    onClick={() => setPage('backup')}
                  />
                </SettingsGroup>

                {isAppUpdaterAvailable() && <AppUpdatesSection />}
              </>
            )}

            {page === 'planning' && <ProgressSettingsSection settings={settings} onUpdateSettings={onUpdateSettings} />}

            {page === 'account' && <CloudSyncSection sync={cloudSync} />}

            {page === 'backup' && (
              <>
                {backupFolderSupported && (
                  <SettingsGroup title="Automatic backup" note="Leaving the app replaces dayflow-backup.json in that folder.">
                    {backupFolderName ? (
                      <>
                        <SettingRow icon={Folder} label={backupFolderName} description={backupLastSavedAt ? savedAt(backupLastSavedAt) : undefined} action="Change" onClick={onChooseBackupFolder} />
                        <SettingRow icon={FolderX} label="Stop automatic backup" onClick={onStopBackupFolder} />
                      </>
                    ) : (
                      <SettingRow icon={Folder} label="Choose folder" description="Save a copy each time you leave" arrow onClick={onChooseBackupFolder} />
                    )}
                    {backupFolderError && <p role="alert" className="px-3.5 py-2.5 text-[13px] text-rose-700 dark:text-rose-300">{backupFolderError}</p>}
                  </SettingsGroup>
                )}

                <SettingsGroup title="Backup file" note="Includes tasks, diary, habits, goals, money and alarms. Not alarm songs.">
                  <SettingRow icon={Download} label="Export" description="Save a copy of your data" onClick={onExportData} />
                  <label className={cn(settingRowClass, 'cursor-pointer focus-within:outline-2 focus-within:-outline-offset-2 focus-within:outline-indigo-500')}>
                    <SettingRowContent icon={Upload} label="Import" description="Load a saved copy" />
                    <input type="file" accept="application/json,.json,text/plain" onChange={onImportData} className="sr-only" />
                  </label>
                </SettingsGroup>

                <SettingsGroup title="Start over">
                  <SettingRow icon={RotateCcw} label="Delete everything" description="Clears all data and adds sample tasks" danger arrow onClick={() => void resetAll()} />
                </SettingsGroup>
              </>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};

/** A tiny picture of the app in one theme (the side-menu layout only). */
const ThemePreview: React.FC<{ theme: 'light' | 'dark' }> = ({ theme }) => {
  const dark = theme === 'dark';
  return (
    <span aria-hidden="true" className={cn('mb-2 hidden flex-col gap-2 rounded-lg border p-3 md:flex', dark ? 'border-slate-700 bg-slate-950' : 'border-slate-200 bg-slate-50')}>
      <span className={cn('h-1.5 w-2/5 rounded-full', dark ? 'bg-slate-100' : 'bg-slate-900')} />
      <span className={cn('h-4 rounded border', dark ? 'border-slate-700 bg-slate-900' : 'border-slate-200 bg-white')} />
      <span className="h-3 w-1/2 rounded bg-indigo-600" />
    </span>
  );
};
