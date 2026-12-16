import { describe, expect, it } from 'vitest';
import { detectLocale, missingKeys, t } from '../../../src/i18n';
import { en } from '../../../src/i18n/en';
import { tr } from '../../../src/i18n/tr';

describe('i18n', () => {
  it('has the same keys in both languages', () => {
    expect(missingKeys()).toEqual({ tr: [], en: [] });
  });

  it('uses the same placeholders in both languages', () => {
    const holes = (s: string): string[] => [...s.matchAll(/\{(\w+)\}/g)].map((m) => m[1]).sort();
    for (const key of Object.keys(tr) as (keyof typeof tr)[]) {
      expect(holes(en[key]), key).toEqual(holes(tr[key]));
    }
  });

  it('detects Turkish devices and falls back to English', () => {
    expect(detectLocale(['tr-TR', 'en-US'])).toBe('tr');
    expect(detectLocale(['de-DE', 'en-GB'])).toBe('en');
    expect(detectLocale(['fr-FR'])).toBe('en');
    expect(detectLocale([])).toBe('en');
  });

  it('fills placeholders and formats numbers per locale', () => {
    expect(t('common.coins', { n: 1250 }, 'tr')).toBe('1.250 altın');
    expect(t('common.coins', { n: 1250 }, 'en')).toBe('1,250 coins');
    expect(t('hud.progress', { done: 2, total: 5 }, 'en')).toBe('2/5 gaps');
  });

  it('contains no emoji or box-drawing characters', () => {
    const bad = /[─-╿\u{1f300}-\u{1faff}☀-➿]/u;
    for (const text of [...Object.values(tr), ...Object.values(en)]) expect(bad.test(text), text).toBe(false);
  });
});
