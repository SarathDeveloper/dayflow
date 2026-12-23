import { describe, expect, it } from 'vitest';
import type { VaultEntry } from './passwordVault';
import { groupBySite, openableUrl, siteDomain, siteName } from './vaultSites';

const login = (id: string, title: string, website: string, username = id, extra: Partial<VaultEntry> = {}): VaultEntry =>
  ({ id, title, website, username, password: 'x', notes: '', ...extra });

describe('site names', () => {
  it('finds the site of a website', () => {
    expect(siteDomain('https://accounts.google.com/signin')).toBe('google.com');
    expect(siteDomain('www.sbi.co.in')).toBe('sbi.co.in');
    expect(siteDomain('netbanking.hdfcbank.com')).toBe('hdfcbank.com');
    expect(siteDomain('uidai.gov.in')).toBe('uidai.gov.in');
    expect(siteDomain('x.com')).toBe('x.com');
  });

  it('keeps hosts that share a domain, addresses and apps apart', () => {
    expect(siteDomain('one.github.io')).not.toBe(siteDomain('two.github.io'));
    expect(siteDomain('http://192.168.1.1/admin')).toBe('192.168.1.1');
    expect(siteDomain('http://localhost:3000')).toBe('localhost');
    expect(siteDomain('android://abc-_=@com.whatsapp/')).toBe('com.whatsapp');
    expect(siteDomain('not a site')).toBe('');
  });

  it('opens only web addresses', () => {
    expect(openableUrl('javascript:alert(1)')).toBeNull();
    expect(openableUrl('android://abc@com.whatsapp/')).toBeNull();
    expect(siteName('https://www.example.com/a')).toBe('example.com');
  });
});

describe('groupBySite', () => {
  it('puts the accounts of one site in one row', () => {
    const groups = groupBySite([
      login('1', 'Gmail', 'https://accounts.google.com', 'zoe'),
      login('2', 'YouTube', 'google.com', 'adam'),
      login('3', 'Amazon', 'amazon.in'),
    ]);
    expect(groups.map((group) => [group.label, group.entries.length])).toEqual([['Amazon', 1], ['Google', 2]]);
    expect(groups[1].entries.map((entry) => entry.username)).toEqual(['adam', 'zoe']);
  });

  it('never merges items without a site, or cards and notes', () => {
    const groups = groupBySite([
      login('1', 'Router', ''), login('2', 'Router', ''),
      login('3', 'Card', 'google.com', '', { kind: 'card' }), login('4', 'Gmail', 'google.com'),
    ]);
    expect(groups).toHaveLength(4);
  });

  it('keeps favourites on top', () => {
    const groups = groupBySite([login('1', 'A', 'a.com'), login('2', 'Z', 'z.com', 'z', { favorite: true })]);
    expect(groups.map((group) => group.label)).toEqual(['Z', 'A']);
  });
});
