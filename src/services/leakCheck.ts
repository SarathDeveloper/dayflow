import { findLeaks } from '../lib/leakCheck';

const RANGE_URL = 'https://api.pwnedpasswords.com/range/';
const TIMEOUT_MS = 15_000;

async function fetchRange(prefix: string): Promise<string> {
  const controller = new AbortController();
  const timer = window.setTimeout(() => controller.abort(), TIMEOUT_MS);
  try {
    // Padding hides how many hashes matched from anyone watching the traffic.
    const response = await fetch(RANGE_URL + prefix, {
      headers: { 'Add-Padding': 'true' }, credentials: 'omit', referrerPolicy: 'no-referrer', cache: 'no-store', signal: controller.signal,
    });
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    const body = await response.text();
    // A captive portal's page must not read as "no leaks found".
    if (!/^[0-9A-F]{35}:\d+/.test(body)) throw new Error('Unexpected answer');
    return body;
  } finally {
    window.clearTimeout(timer);
  }
}

export async function checkLeakedPasswords(passwords: readonly string[]): Promise<Map<string, number>> {
  try {
    return await findLeaks(passwords, fetchRange);
  } catch {
    throw new Error('Could not reach the leak check. Check your connection and try again.');
  }
}
