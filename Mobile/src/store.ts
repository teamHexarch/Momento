import AsyncStorage from '@react-native-async-storage/async-storage';

/**
 * Small settings kept between launches (theme, language, motion, nearby alerts…). Read synchronously from a copy
 * loaded once at start (`await store.load()` before the first screen), written through to AsyncStorage.
 * The login itself is not here: it's the server's HttpOnly cookie, kept by Android's cookie store.
 */
const PREFIX = 'momento-';
const cache = new Map<string, string>();
let loaded = false;

export const store = {
  async load(): Promise<void> {
    if (loaded) return;
    try {
      const keys = (await AsyncStorage.getAllKeys()).filter((k) => k.startsWith(PREFIX));
      // Legacy plaintext sessions (including restored backups) must never sign a user in.
      if (keys.includes(PREFIX + 'accounts')) await AsyncStorage.removeItem(PREFIX + 'accounts');
      const rows = await AsyncStorage.multiGet(keys.filter((k) => k !== PREFIX + 'accounts'));
      for (const [k, v] of rows) if (v !== null) cache.set(k.slice(PREFIX.length), v);
    } catch {
      // A broken store only loses preferences: start with defaults
    }
    loaded = true;
  },
  get(key: string): string | null {
    return cache.get(key) ?? null;
  },
  set(key: string, value: string): void {
    cache.set(key, value);
    AsyncStorage.setItem(PREFIX + key, value).catch(() => {});
  },
  remove(key: string): void {
    cache.delete(key);
    AsyncStorage.removeItem(PREFIX + key).catch(() => {});
  },
  getJSON<T>(key: string, fallback: T): T {
    const raw = cache.get(key);
    if (!raw) return fallback;
    try { return JSON.parse(raw) as T; } catch { return fallback; }
  },
  setJSON(key: string, value: unknown): void {
    store.set(key, JSON.stringify(value));
  },
  /** Everything this app keeps, for Settings > Space on this device */
  keys(): string[] {
    return [...cache.keys()];
  },
};
