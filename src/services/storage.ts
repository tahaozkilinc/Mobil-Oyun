import { Capacitor } from '@capacitor/core';
import { Preferences } from '@capacitor/preferences';

/** Minimal async key-value store; every implementation swallows its own failures. */
export interface KeyValueStore {
  get(key: string): Promise<string | null>;
  set(key: string, value: string): Promise<boolean>;
  remove(key: string): Promise<void>;
}

export class MemoryStore implements KeyValueStore {
  private readonly data = new Map<string, string>();
  get(key: string): Promise<string | null> {
    return Promise.resolve(this.data.get(key) ?? null);
  }
  set(key: string, value: string): Promise<boolean> {
    this.data.set(key, value);
    return Promise.resolve(true);
  }
  remove(key: string): Promise<void> {
    this.data.delete(key);
    return Promise.resolve();
  }
}

/** Browser storage; private modes and full quotas throw, which we report as a failed write. */
export class LocalStore implements KeyValueStore {
  get(key: string): Promise<string | null> {
    try {
      return Promise.resolve(localStorage.getItem(key));
    } catch {
      return Promise.resolve(null);
    }
  }
  set(key: string, value: string): Promise<boolean> {
    try {
      localStorage.setItem(key, value);
      return Promise.resolve(true);
    } catch {
      return Promise.resolve(false);
    }
  }
  remove(key: string): Promise<void> {
    try {
      localStorage.removeItem(key);
    } catch {
      // nothing to do
    }
    return Promise.resolve();
  }
}

/** Capacitor Preferences: survives app updates and OS storage cleanups better than WebView storage. */
export class PreferencesStore implements KeyValueStore {
  async get(key: string): Promise<string | null> {
    try {
      return (await Preferences.get({ key })).value;
    } catch {
      return null;
    }
  }
  async set(key: string, value: string): Promise<boolean> {
    try {
      await Preferences.set({ key, value });
      return true;
    } catch {
      return false;
    }
  }
  async remove(key: string): Promise<void> {
    try {
      await Preferences.remove({ key });
    } catch {
      // nothing to do
    }
  }
}

export function createStore(): KeyValueStore {
  if (Capacitor.isNativePlatform()) return new PreferencesStore();
  try {
    const probe = '__fu_probe__';
    localStorage.setItem(probe, '1');
    localStorage.removeItem(probe);
    return new LocalStore();
  } catch {
    return new MemoryStore();
  }
}
