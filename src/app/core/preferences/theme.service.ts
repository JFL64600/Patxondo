import { DOCUMENT } from '@angular/common';
import { Injectable, computed, inject, signal } from '@angular/core';
import { LanguageService } from './language.service';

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
  private readonly themeState = signal<Theme>('light');
  private readonly storageErrorState = signal<'invalid' | 'unavailable' | null>(null);

  readonly theme = this.themeState.asReadonly();
  readonly storageError = computed(() => {
    const error = this.storageErrorState();
    return error ? STORAGE_ERRORS[this.language.language()][error] : null;
  });

  constructor() {
    try {
      const saved = this.document.defaultView?.localStorage.getItem(STORAGE_KEY);
      if (saved === 'dark' || saved === 'light') {
        this.themeState.set(saved);
      } else if (saved !== null && saved !== undefined) {
        this.storageErrorState.set('invalid');
      }
    } catch {
      this.storageErrorState.set('unavailable');
    }

    this.applyTheme(this.themeState());
  }

  toggle(): void {
    const theme = this.themeState() === 'dark' ? 'light' : 'dark';
    this.themeState.set(theme);
    this.applyTheme(theme);

    try {
      const storage = this.document.defaultView?.localStorage;
      if (!storage) {
        this.storageErrorState.set('unavailable');
        return;
      }
      storage.setItem(STORAGE_KEY, theme);
      this.storageErrorState.set(null);
    } catch {
      this.storageErrorState.set('unavailable');
    }
  }

  private applyTheme(theme: Theme): void {
    this.document.documentElement.setAttribute('data-theme', theme);
  }
}
