import { en } from './en';
import type { MessageKey, Messages } from './tr';
import { tr } from './tr';

export type { MessageKey } from './tr';
export type Locale = 'tr' | 'en';
export type LocalePreference = Locale | 'auto';

const DICTIONARIES: Readonly<Record<Locale, Messages>> = { tr, en };

/** Turkish for Turkish devices, English everywhere else. */
export function detectLocale(languages: readonly string[] = globalThis.navigator?.languages ?? []): Locale {
  for (const lang of languages) {
    const code = lang.toLowerCase();
    if (code.startsWith('tr')) return 'tr';
    if (code.startsWith('en')) return 'en';
  }
  return 'en';
}

let current: Locale = 'tr';
const listeners = new Set<() => void>();

export function setLocale(preference: LocalePreference): void {
  const next = preference === 'auto' ? detectLocale() : preference;
  if (next === current) return;
  current = next;
  if (typeof document !== 'undefined') document.documentElement.lang = next;
  for (const fn of listeners) fn();
}

export const getLocale = (): Locale => current;

export function onLocaleChange(fn: () => void): () => void {
  listeners.add(fn);
  return () => listeners.delete(fn);
}

export type MessageParams = Readonly<Record<string, string | number>>;

/** Looks up a message and fills {placeholders}; numbers are formatted for the locale. */
export function t(key: MessageKey, params?: MessageParams, locale: Locale = current): string {
  const template = DICTIONARIES[locale][key];
  if (!params) return template;
  return template.replace(/\{(\w+)\}/g, (match, name: string) => {
    const value = params[name];
    if (value === undefined) return match;
    return typeof value === 'number' ? value.toLocaleString(locale === 'tr' ? 'tr-TR' : 'en-US') : value;
  });
}

/** Every key present in one dictionary must exist in the other; used by tests. */
export function missingKeys(): { tr: string[]; en: string[] } {
  const trKeys = Object.keys(tr);
  const enKeys = Object.keys(en);
  return {
    tr: enKeys.filter((k) => !trKeys.includes(k)),
    en: trKeys.filter((k) => !enKeys.includes(k)),
  };
}
