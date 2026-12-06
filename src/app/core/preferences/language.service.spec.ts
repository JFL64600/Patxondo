import { TestBed } from '@angular/core/testing';
import { LanguageService } from './language.service';

describe('LanguageService', () => {
  beforeEach(() => {
    localStorage.removeItem('patxondo.language');
    document.documentElement.lang = 'fr';
  });

  afterEach(() => {
    vi.restoreAllMocks();
    localStorage.removeItem('patxondo.language');
    document.documentElement.lang = 'fr';
  });

  it('saves the language and restores it with the document language', () => {
    const language = TestBed.inject(LanguageService);
    expect(language.language()).toBe('fr');

    language.setLanguage('eu');
    expect(localStorage.getItem('patxondo.language')).toBe('eu');
    expect(document.documentElement.lang).toBe('eu');

    const restored = TestBed.runInInjectionContext(() => new LanguageService());
    expect(restored.language()).toBe('eu');
    restored.setLanguage('fr');
    expect(document.documentElement.lang).toBe('fr');
  });

  it('keeps the active language and reports a storage failure in that language', () => {
    const language = TestBed.inject(LanguageService);
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new DOMException('Storage unavailable', 'SecurityError');
    });

    language.setLanguage('eu');
    expect(language.language()).toBe('eu');
    expect(document.documentElement.lang).toBe('eu');
    expect(language.storageError()).toContain('ezin da');
  });
});
