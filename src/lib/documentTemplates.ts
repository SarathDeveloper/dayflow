/** Quick starts for adding a document, and the reminder choices offered as chips. */
export interface DocumentTemplate {
  id: 'aadhaar' | 'pan' | 'licence' | 'passport' | 'vehicle-rc' | 'insurance';
  title: string;
  category: string;
  /** Asks for the back side up front. */
  twoSided: boolean;
  /** False for documents that never expire: the expiry date moves to More options. */
  expires: boolean;
}

export const DOCUMENT_TEMPLATES: readonly DocumentTemplate[] = [
  { id: 'aadhaar', title: 'Aadhaar', category: 'Identity', twoSided: true, expires: false },
  { id: 'pan', title: 'PAN card', category: 'Identity', twoSided: true, expires: false },
  { id: 'licence', title: 'Driving licence', category: 'Identity', twoSided: true, expires: true },
  { id: 'passport', title: 'Passport', category: 'Identity', twoSided: true, expires: true },
  { id: 'vehicle-rc', title: 'Vehicle RC', category: 'Vehicle', twoSided: true, expires: true },
  { id: 'insurance', title: 'Insurance', category: 'Insurance', twoSided: false, expires: true },
];

/** Search and filters appear from this many documents. */
export const SEARCH_FROM_DOCUMENTS = 5;

/** Days before expiry, soonest first. */
export const REMINDER_PRESETS: readonly number[] = [0, 7, 30, 90];

export function reminderLabel(days: number): string {
  if (days === 0) return 'On the day';
  if (days === 7) return '1 week';
  if (days === 30) return '1 month';
  if (days === 90) return '3 months';
  return `${days} ${days === 1 ? 'day' : 'days'}`;
}

/** The presets plus any other days the document already uses, so editing never drops them. */
export function reminderChoices(saved: readonly number[]): number[] {
  return [...new Set([...REMINDER_PRESETS, ...saved])].sort((a, b) => a - b);
}

/** Turns one reminder on or off; largest first, as the vault stores them. */
export function toggleReminder(selected: readonly number[], days: number): number[] {
  const next = selected.includes(days) ? selected.filter((value) => value !== days) : [...selected, days];
  return next.sort((a, b) => b - a);
}
