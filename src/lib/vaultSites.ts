/** Which site a vault item belongs to, and the list grouped by site. */
import type { VaultEntry } from './passwordVault';

/** Adds https:// to a bare host; returns null for anything that is not http(s). */
export function openableUrl(website: string): string | null {
  const value = website.trim();
  if (!value) return null;
  try {
    const url = new URL(/^[a-z][a-z0-9+.-]*:/i.test(value) ? value : `https://${value}`);
    return url.protocol === 'https:' || url.protocol === 'http:' ? url.href : null;
  } catch {
    return null;
  }
}

/** "accounts.google.com" from a typed website, "" if it is not a host. */
export function siteName(website: string): string {
  const url = openableUrl(website);
  return url ? new URL(url).hostname.replace(/^www\./i, '') : '';
}

/** Second-level labels that belong to the suffix: "bank.co.in", not "co.in". */
const SECOND_LEVEL = new Set(['ac', 'co', 'com', 'edu', 'gov', 'net', 'nic', 'or', 'org', 'res']);
/** Hosts where every subdomain is somebody else's site. */
const SHARED_HOSTS = ['github.io', 'vercel.app', 'netlify.app', 'web.app', 'firebaseapp.com', 'pages.dev', 'blogspot.com', 'herokuapp.com'];

/**
 * "google.com" for accounts.google.com. For grouping on screen only: filling a
 * password by site needs the full Public Suffix List, not this short one.
 */
export function siteDomain(website: string): string {
  // Google Password Manager exports app logins as android://<hash>@com.example.app/
  const app = /^android:\/\/[^@/]*@([a-z0-9_.]+)/i.exec(website.trim());
  if (app) return app[1].toLowerCase();
  const host = siteName(website).toLowerCase().replace(/\.$/, '');
  if (!host.includes('.') || /^[\d.]+$/.test(host) || host.startsWith('[')) return host;
  const labels = host.split('.');
  const shared = SHARED_HOSTS.some((suffix) => host.endsWith(`.${suffix}`));
  const countrySuffix = labels.length > 2 && labels[labels.length - 1].length === 2 && SECOND_LEVEL.has(labels[labels.length - 2]);
  return labels.slice(shared || countrySuffix ? -3 : -2).join('.');
}

export interface SiteGroup {
  key: string;
  label: string;
  /** A to Z by username. */
  entries: VaultEntry[];
  favorite: boolean;
}

function byText(a: string, b: string): number {
  return a.localeCompare(b, undefined, { sensitivity: 'base' });
}

function groupLabel(domain: string, entries: VaultEntry[]): string {
  const [first] = entries;
  if (entries.every((entry) => entry.title === first.title)) return first.title;
  const name = domain.split('.')[0];
  return name.charAt(0).toUpperCase() + name.slice(1);
}

/** Key of the row an item is in: logins share their site's row, anything else has its own. */
export function siteKey(entry: VaultEntry): string {
  const domain = (entry.kind ?? 'login') === 'login' ? siteDomain(entry.website) : '';
  return domain ? `site:${domain}` : `item:${entry.id}`;
}

/** One row per site, favourites first, then A to Z. */
export function groupBySite(entries: VaultEntry[]): SiteGroup[] {
  const groups = new Map<string, VaultEntry[]>();
  for (const entry of entries) {
    const key = siteKey(entry);
    const group = groups.get(key);
    if (group) group.push(entry);
    else groups.set(key, [entry]);
  }
  return [...groups].map(([key, items]) => ({
    key,
    label: groupLabel(key.slice(5), items),
    entries: items.sort((a, b) => byText(a.username || a.title, b.username || b.title)),
    favorite: items.some((entry) => entry.favorite),
  })).sort((a, b) => Number(b.favorite) - Number(a.favorite) || byText(a.label, b.label));
}
