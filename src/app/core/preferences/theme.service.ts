import { DOCUMENT } from '@angular/common';
import { Injectable, inject, signal } from '@angular/core';

type Theme = 'light' | 'dark';

const STORAGE_KEY = 'patxondo.theme';
const STORAGE_ERROR = 'La préférence de thème ne peut pas être enregistrée dans ce navigateur.';

@Injectable({ providedIn: 'root' })
export class ThemeService {
  private readonly document = inject(DOCUMENT);
  private readonly themeState = signal<Theme>('light');
  private readonly storageErrorState = signal<string | null>(null);

  readonly theme = this.themeState.asReadonly();
  readonly storageError = this.storageErrorState.asReadonly();

  constructor() {
    try {
      const saved = this.document.defaultView?.localStorage.getItem(STORAGE_KEY);
      if (saved === 'dark' || saved === 'light') {
        this.themeState.set(saved);
      } else if (saved !== null && saved !== undefined) {
        this.storageErrorState.set('La préférence de thème enregistrée est invalide.');
      }
    } catch {
      this.storageErrorState.set(STORAGE_ERROR);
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
        this.storageErrorState.set(STORAGE_ERROR);
        return;
      }
      storage.setItem(STORAGE_KEY, theme);
      this.storageErrorState.set(null);
    } catch {
      this.storageErrorState.set(STORAGE_ERROR);
    }
  }

  private applyTheme(theme: Theme): void {
    this.document.documentElement.setAttribute('data-theme', theme);
  }
}
