import { DOCUMENT } from '@angular/common';
import { Injectable, computed, inject, signal } from '@angular/core';

export const LANGUAGES = ['fr', 'eu'] as const;
export type Language = (typeof LANGUAGES)[number];
const STORAGE_KEY = 'patxondo.language';

const STORAGE_ERRORS = {
  fr: {
    invalid: 'La préférence de langue enregistrée est invalide.',
    unavailable: 'La préférence de langue ne peut pas être enregistrée dans ce navigateur.',
  },
  eu: {
    invalid: 'Gordetako hizkuntza-hobespena baliogabea da.',
    unavailable: 'Hizkuntza-hobespena ezin da arakatzaile honetan gorde.',
  },
} as const;

@Injectable({ providedIn: 'root' })
export class LanguageService {
  private readonly document = inject(DOCUMENT);
  private readonly languageState = signal<Language>('fr');
  private readonly storageErrorState = signal<'invalid' | 'unavailable' | null>(null);

  readonly language = this.languageState.asReadonly();
  readonly storageError = computed(() => {
    const error = this.storageErrorState();
    return error ? STORAGE_ERRORS[this.language()][error] : null;
  });

  constructor() {
    try {
      const saved = this.document.defaultView?.localStorage.getItem(STORAGE_KEY);
      if (saved === 'fr' || saved === 'eu') {
        this.languageState.set(saved);
      } else if (saved !== null && saved !== undefined) {
        this.storageErrorState.set('invalid');
      }
    } catch {
      this.storageErrorState.set('unavailable');
    }
    this.document.documentElement.lang = this.language();
  }

  setLanguage(language: Language): void {
    this.languageState.set(language);
    this.document.documentElement.lang = language;
    try {
      const storage = this.document.defaultView?.localStorage;
      if (!storage) {
        this.storageErrorState.set('unavailable');
        return;
      }
      storage.setItem(STORAGE_KEY, language);
      this.storageErrorState.set(null);
    } catch {
      this.storageErrorState.set('unavailable');
    }
  }
}
