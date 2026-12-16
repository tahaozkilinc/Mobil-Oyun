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

describe('customer stories', () => {
  it('has a story, customer and lines for every house in both languages', async () => {
    const { storyCopy } = await import('../../../src/i18n/stories');
    const { HOUSE_COUNT } = await import('../../../src/levels/campaign');
    const { CUSTOMERS } = await import('../../../src/meta/customers');
    expect(CUSTOMERS).toHaveLength(HOUSE_COUNT);
    for (const locale of ['tr', 'en'] as const) {
      const copy = storyCopy(locale);
      expect(copy.houses).toHaveLength(HOUSE_COUNT);
      for (const house of copy.houses) {
        expect(house.title.length).toBeGreaterThan(2);
        expect(house.story.length).toBeGreaterThan(20);
        expect(house.lines.length).toBeGreaterThan(0);
        expect(house.thanks.length).toBeGreaterThan(5);
      }
      for (const stars of [1, 2, 3] as const) expect(copy.reactions[stars].length).toBeGreaterThan(1);
    }
  });

  it('keeps copy free of emoji and non-Latin scripts', async () => {
    const { storyCopy } = await import('../../../src/i18n/stories');
    const { tr } = await import('../../../src/i18n/tr');
    const { en } = await import('../../../src/i18n/en');
    const text = JSON.stringify([storyCopy('tr'), storyCopy('en'), tr, en]);
    expect(text).not.toMatch(/[\u{1F000}-\u{1FFFF}\u{2500}-\u{27BF}Ѐ-ӿ]/u);
  });
});
