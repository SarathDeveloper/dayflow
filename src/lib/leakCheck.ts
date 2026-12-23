/**
 * Leaked password check (Have I Been Pwned, k-anonymity): the service is asked
 * for every leaked hash starting with the same 5 characters, and the match is
 * made here. Neither a password nor its full hash leaves the device.
 */

/** How often each checked password appears in known leaks (0 = never). In memory only. */
export type LeakResults = ReadonlyMap<string, number>;

export async function leakHash(password: string): Promise<{ prefix: string; suffix: string }> {
  const digest = await crypto.subtle.digest('SHA-1', new TextEncoder().encode(password));
  const hex = [...new Uint8Array(digest)].map((byte) => byte.toString(16).padStart(2, '0')).join('').toUpperCase();
  return { prefix: hex.slice(0, 5), suffix: hex.slice(5) };
}

/** Reads "SUFFIX:COUNT" lines. Padding lines have count 0 and never match. */
export function leakCount(body: string, suffix: string): number {
  for (const line of body.split('\n')) {
    const [candidate, count] = line.trim().split(':');
    if (candidate === suffix) return Number.parseInt(count, 10) || 0;
  }
  return 0;
}

/** Checks each different password once. Throws if any lookup fails, so "no leaks" is never a guess. */
export async function findLeaks(
  passwords: readonly string[],
  fetchRange: (prefix: string) => Promise<string>,
  parallel = 6,
): Promise<Map<string, number>> {
  const queue = [...new Set(passwords)].filter(Boolean);
  const results = new Map<string, number>();
  let failed = false;
  const worker = async () => {
    for (let password = queue.shift(); password !== undefined && !failed; password = queue.shift()) {
      try {
        const { prefix, suffix } = await leakHash(password);
        results.set(password, leakCount(await fetchRange(prefix), suffix));
      } catch (cause) {
        failed = true;
        throw cause;
      }
    }
  };
  await Promise.all(Array.from({ length: Math.min(parallel, queue.length) }, worker));
  return results;
}
