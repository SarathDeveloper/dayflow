import React, { useEffect, useState } from 'react';
import { RotateCw, Smartphone } from 'lucide-react';
import { isReleaseVersion } from '../lib/appUpdate';
import { checkForUpdates, getUpdateStatus, restartIntoUpdate, type UpdateStatus } from '../services/appUpdater';
import { offerApkUpdate } from '../hooks/useAppUpdates';
import { SettingRow, SettingsGroup } from './ui/SettingsList';

/** "20261114.1842-477f216" -> "14 Nov 2026, 18:42 UTC". */
function describeVersion(version: string): string {
  if (!isReleaseVersion(version)) return 'local build';
  const y = Number(version.slice(0, 4));
  const m = Number(version.slice(4, 6));
  const d = Number(version.slice(6, 8));
  const hh = Number(version.slice(9, 11));
  const mm = Number(version.slice(11, 13));
  const at = new Date(Date.UTC(y, m - 1, d, hh, mm));
  return at.toLocaleString('en-IN', { day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' });
}

/** Settings (Android): version, update status, and a manual check. */
export const AppUpdatesSection: React.FC = () => {
  const [status, setStatus] = useState<UpdateStatus | null>(null);
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    let cancelled = false;
    void getUpdateStatus()
      .then((value) => !cancelled && setStatus(value))
      .catch(() => undefined);
    return () => {
      cancelled = true;
    };
  }, []);

  const check = async () => {
    if (busy) return;
    setBusy(true);
    setMessage('Checking…');
    try {
      const result = await checkForUpdates();
      setStatus(await getUpdateStatus());
      switch (result.kind) {
        case 'up-to-date':
          setMessage('Dayflow is up to date.');
          break;
        case 'downloaded':
        case 'pending':
          setMessage('An update is ready. It applies the next time you open Dayflow, or restart now.');
          break;
        case 'apk':
          setMessage('A new app version is available.');
          await offerApkUpdate(result.manifest, true);
          break;
        case 'offline':
          setMessage('Could not reach the update server. Check your connection.');
          break;
        default:
          setMessage('The update check failed. Try again later.');
      }
    } finally {
      setBusy(false);
    }
  };

  const version = status
    ? `Version ${status.versionName} (build ${status.nativeBuild}), app code ${describeVersion(status.webVersion)}`
    : undefined;

  return (
    <SettingsGroup title="About" note="Updates download in the background and apply when you reopen Dayflow.">
      <SettingRow icon={Smartphone} label="App updates" description={message || version} action="Check" busy={busy} disabled={busy} onClick={() => void check()} />
      {status?.pendingVersion && (
        <SettingRow icon={RotateCw} label="Restart to update" description="An update is ready" onClick={() => void restartIntoUpdate()} />
      )}
    </SettingsGroup>
  );
};
