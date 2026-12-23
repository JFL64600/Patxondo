import { signal, type Signal } from '@angular/core';

export type PreferenceStorageError = 'invalid' | 'unavailable';

export interface StoredPreference<T extends string> {
  readonly value: Signal<T>;
  readonly error: Signal<PreferenceStorageError | null>;
  set(value: T): void;
}

/** A string preference kept in localStorage, reporting rather than throwing storage failures. */
export function storedPreference<T extends string>(
  document: Document,
  key: string,
  allowed: readonly T[],
  fallback: T,
): StoredPreference<T> {
  const value = signal(fallback);
  const error = signal<PreferenceStorageError | null>(null);

  try {
    const saved = document.defaultView?.localStorage.getItem(key);
    if (allowed.includes(saved as T)) {
      value.set(saved as T);
    } else if (saved !== null && saved !== undefined) {
      error.set('invalid');
    }
  } catch {
    error.set('unavailable');
  }

  return {
    value: value.asReadonly(),
    error: error.asReadonly(),
    set(next: T): void {
      value.set(next);
      try {
        const storage = document.defaultView?.localStorage;
        if (!storage) {
          error.set('unavailable');
          return;
        }
        storage.setItem(key, next);
        error.set(null);
      } catch {
        error.set('unavailable');
      }
    },
  };
}
