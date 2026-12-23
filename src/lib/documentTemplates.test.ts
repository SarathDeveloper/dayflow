import { describe, expect, it } from 'vitest';
import { DOCUMENT_TEMPLATES, reminderChoices, reminderLabel, toggleReminder } from './documentTemplates';
import { DOCUMENT_LIMITS, normalizeReminderDays } from './documentVault';

describe('document templates', () => {
  it('have unique ids and fit the vault limits', () => {
    expect(new Set(DOCUMENT_TEMPLATES.map((template) => template.id)).size).toBe(DOCUMENT_TEMPLATES.length);
    for (const template of DOCUMENT_TEMPLATES) {
      expect(template.title.length).toBeLessThanOrEqual(DOCUMENT_LIMITS.maxTitle);
      expect(template.category.length).toBeLessThanOrEqual(DOCUMENT_LIMITS.maxCategory);
    }
  });
});

describe('reminder choices', () => {
  it('keeps days saved before the chips existed', () => {
    expect(reminderChoices([45, 7])).toEqual([0, 7, 30, 45, 90]);
    expect(reminderLabel(45)).toBe('45 days');
    expect(reminderLabel(1)).toBe('1 day');
  });

  it('toggles without changing the input, in the stored order', () => {
    const selected = [30, 7];
    expect(toggleReminder(selected, 90)).toEqual([90, 30, 7]);
    expect(toggleReminder(selected, 30)).toEqual([7]);
    expect(selected).toEqual([30, 7]);
    expect(normalizeReminderDays(toggleReminder(selected, 0))).toEqual([30, 7, 0]);
  });
});
