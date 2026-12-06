import { TestBed } from '@angular/core/testing';
import { ThemeService } from './theme.service';

describe('ThemeService', () => {
  beforeEach(() => {
    localStorage.removeItem('patxondo.theme');
    document.documentElement.removeAttribute('data-theme');
  });

  afterEach(() => {
    vi.restoreAllMocks();
    localStorage.removeItem('patxondo.theme');
    document.documentElement.removeAttribute('data-theme');
  });

  it('uses the light theme by default and restores the saved choice', () => {
    const preferences = TestBed.inject(ThemeService);
    expect(preferences.theme()).toBe('light');
    expect(document.documentElement.dataset['theme']).toBe('light');

    preferences.toggle();
    expect(preferences.theme()).toBe('dark');
    expect(localStorage.getItem('patxondo.theme')).toBe('dark');
    expect(document.documentElement.dataset['theme']).toBe('dark');

    const restored = TestBed.runInInjectionContext(() => new ThemeService());
    expect(restored.theme()).toBe('dark');
    restored.toggle();
    expect(localStorage.getItem('patxondo.theme')).toBe('light');
    expect(document.documentElement.dataset['theme']).toBe('light');
  });

  it('keeps the active theme and reports a storage failure', () => {
    const preferences = TestBed.inject(ThemeService);
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new DOMException('Storage unavailable', 'SecurityError');
    });

    preferences.toggle();

    expect(preferences.theme()).toBe('dark');
    expect(document.documentElement.dataset['theme']).toBe('dark');
    expect(preferences.storageError()).toContain('ne peut pas être enregistrée');
  });
});
