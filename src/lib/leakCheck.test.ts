import { describe, expect, it, vi } from 'vitest';
import { findLeaks, leakCount, leakHash } from './leakCheck';

// SHA-1 of "password": 5BAA61E4C9B93F3F0682250B6CF8331B7EE68FD8
const PREFIX = '5BAA6';
const SUFFIX = '1E4C9B93F3F0682250B6CF8331B7EE68FD8';

describe('leaked passwords', () => {
  it('sends only the first 5 characters of the hash', async () => {
    expect(await leakHash('password')).toEqual({ prefix: PREFIX, suffix: SUFFIX });
    const fetchRange = vi.fn(async (_prefix: string) => `${SUFFIX}:42\r\n`);
    await findLeaks(['password'], fetchRange);
    expect(fetchRange.mock.calls).toEqual([[PREFIX]]);
  });

  it('matches the exact hash and ignores padding', () => {
    expect(leakCount(`${'0'.repeat(35)}:3\r\n${SUFFIX}:42\r\n`, SUFFIX)).toBe(42);
    expect(leakCount(`${SUFFIX}:0\r\n`, SUFFIX)).toBe(0);
    expect(leakCount(`${'0'.repeat(35)}:3`, SUFFIX)).toBe(0);
  });

  it('checks each password once and reports every result', async () => {
    const fetchRange = vi.fn(async (_prefix: string) => `${SUFFIX}:42`);
    const results = await findLeaks(['password', 'password', 'other', ''], fetchRange, 2);
    expect(fetchRange).toHaveBeenCalledTimes(2);
    expect([...results]).toEqual(expect.arrayContaining([['password', 42], ['other', 0]]));
  });

  it('fails as a whole rather than calling an unchecked password safe', async () => {
    await expect(findLeaks(['a', 'b', 'c'], async () => { throw new Error('offline'); })).rejects.toThrow('offline');
  });
});
