import { useEffect, useState } from 'react';
import { TextCursorInput } from 'lucide-react';
import { beginExternalActivity } from '../../lib/externalActivity';
import { autofillStatus, PasswordVault } from '../../services/passwordVault';
import type { AutofillStatus } from '../../services/passwordVault';
import { Button } from '../ui/Button';
import { Card } from '../ui/Card';

/** Turns on filling passwords in other apps. Android app only. */
export function VaultAutofillCard() {
  const [status, setStatus] = useState<AutofillStatus | null>(null);
  const [error, setError] = useState('');

  // The switches are in Android's and Chrome's own settings: check again on return.
  useEffect(() => {
    let current = true;
    const check = () => void autofillStatus().then((next) => { if (current) setStatus(next); });
    const onVisible = () => { if (!document.hidden) check(); };
    check();
    document.addEventListener('visibilitychange', onVisible);
    window.addEventListener('focus', check);
    return () => {
      current = false;
      document.removeEventListener('visibilitychange', onVisible);
      window.removeEventListener('focus', check);
    };
  }, []);

  if (!status?.supported) return null;

  const open = (screen: () => Promise<void>) => {
    setError('');
    beginExternalActivity();
    void screen().catch((cause) => setError(cause instanceof Error ? cause.message : 'Could not open the settings.'));
  };

  return (
    <Card className="space-y-3 p-4">
      <h3 className="flex items-center gap-2 font-bold"><TextCursorInput className="size-5" /> Fill passwords in other apps</h3>
      {!status.enabled ? (
        <>
          <p className="text-sm text-slate-600 dark:text-slate-300">Sign in to apps and websites with your saved passwords.</p>
          <Button onClick={() => open(() => PasswordVault.openAutofillSettings())}>Turn on</Button>
        </>
      ) : (
        <>
          <p className="text-sm">On: tap a password box to fill it or save a new one.</p>
          {status.chrome === 'off' && (
            <div className="space-y-2 rounded-xl bg-amber-50 p-3 text-sm text-amber-900 dark:bg-amber-950 dark:text-amber-100">
              <p>One more step for Chrome: choose “Autofill using another service”.</p>
              <Button size="sm" variant="secondary" onClick={() => open(() => PasswordVault.openChromeAutofillSettings())}>Open Chrome settings</Button>
            </div>
          )}
        </>
      )}
      {error && <p role="alert" className="text-sm text-rose-700 dark:text-rose-300">{error}</p>}
      <details className="text-sm text-slate-600 dark:text-slate-300">
        <summary className="cursor-pointer font-semibold">How it works</summary>
        <ul className="mt-2 list-disc space-y-1 pl-5">
          <li>Dayflow asks for your fingerprint or screen lock before it fills a password.</li>
          <li>Usernames show in the suggestions before that check.</li>
          <li>A password is only suggested on the site or app it was saved for. Use “Search Dayflow” for the rest.</li>
          <li>It replaces Google’s autofill on this phone. You can switch back in Android settings.</li>
        </ul>
      </details>
    </Card>
  );
}
