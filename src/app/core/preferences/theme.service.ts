import { DOCUMENT } from '@angular/common';
import { Injectable, computed, inject } from '@angular/core';
import { LanguageService } from './language.service';
import { storedPreference } from './stored-preference';

type Theme = 'light' | 'dark';

const STORAGE_KEY = 'patxondo.theme';
const STORAGE_ERRORS = {
  fr: {
    invalid: 'La préférence de thème enregistrée est invalide.',
    unavailable: 'La préférence de thème ne peut pas être enregistrée dans ce navigateur.',
  },
  eu: {
    invalid: 'Gordetako gai-hobespena baliogabea da.',
    unavailable: 'Gai-hobespena ezin da arakatzaile honetan gorde.',
  },
} as const;

@Injectable({ providedIn: 'root' })
export class ThemeService {
  private readonly document = inject(DOCUMENT);
  private readonly language = inject(LanguageService);
  private readonly preference = storedPreference<Theme>(
    this.document,
    STORAGE_KEY,
    ['light', 'dark'],
    'light',
  );

  readonly theme = this.preference.value;
  readonly storageError = computed(() => {
    const error = this.preference.error();
    return error ? STORAGE_ERRORS[this.language.language()][error] : null;
  });

  constructor() {
    this.applyTheme(this.theme());
  }

  toggle(): void {
    const theme = this.theme() === 'dark' ? 'light' : 'dark';
    this.preference.set(theme);
    this.applyTheme(theme);
  }

  private applyTheme(theme: Theme): void {
    this.document.documentElement.setAttribute('data-theme', theme);
  }
}
