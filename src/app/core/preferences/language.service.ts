import { DOCUMENT } from '@angular/common';
import { Injectable, computed, inject } from '@angular/core';
import { storedPreference } from './stored-preference';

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
  private readonly preference = storedPreference<Language>(
    this.document,
    STORAGE_KEY,
    LANGUAGES,
    'fr',
  );

  readonly language = this.preference.value;
  readonly storageError = computed(() => {
    const error = this.preference.error();
    return error ? STORAGE_ERRORS[this.language()][error] : null;
  });

  constructor() {
    this.document.documentElement.lang = this.language();
  }

  setLanguage(language: Language): void {
    this.preference.set(language);
    this.document.documentElement.lang = language;
  }
}
