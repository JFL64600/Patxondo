import { Component } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { Router, provideRouter } from '@angular/router';
import { App } from './app';
import { PageTitleService } from './core/navigation/page-title.service';

@Component({ template: '' })
class StubPage {}

describe('App', () => {
  beforeEach(async () => {
    localStorage.removeItem('patxondo.theme');
    localStorage.removeItem('patxondo.language');
    document.documentElement.removeAttribute('data-theme');
    await TestBed.configureTestingModule({
      imports: [App],
      providers: [provideRouter([])],
    }).compileComponents();
  });

  afterEach(() => {
    localStorage.removeItem('patxondo.theme');
    localStorage.removeItem('patxondo.language');
    document.documentElement.lang = 'fr';
    document.documentElement.removeAttribute('data-theme');
  });

  it('should render the Patxondo logo linking to the portal without navigation buttons', async () => {
    const fixture = TestBed.createComponent(App);
    await fixture.whenStable();
    const compiled = fixture.nativeElement as HTMLElement;
    expect(compiled.querySelector('.brand-name')?.textContent).toContain('Patxondo');
    expect(compiled.querySelector('.brand[href="/"] img')?.getAttribute('src')).toBe(
      'patxondo.svg',
    );
    expect(compiled.querySelector('.site-header nav')).toBeNull();
  });

  it('switches the theme through the accessible header control', async () => {
    const fixture = TestBed.createComponent(App);
    await fixture.whenStable();
    const button = fixture.nativeElement.querySelector('.theme-toggle') as HTMLButtonElement;

    expect(button.getAttribute('aria-pressed')).toBe('false');
    button.click();
    await fixture.whenStable();
    expect(button.getAttribute('aria-pressed')).toBe('true');
    expect(document.documentElement.dataset['theme']).toBe('dark');
    expect(localStorage.getItem('patxondo.theme')).toBe('dark');
  });

  it('uses the Plakondo title on tool routes and Patxondo on the portal', async () => {
    const router = TestBed.inject(Router);
    router.resetConfig([
      { path: '', component: StubPage },
      { path: 'plakondo', component: StubPage },
      { path: 'plakondo/events/:id', component: StubPage },
    ]);
    const fixture = TestBed.createComponent(App);
    fixture.detectChanges();

    await router.navigateByUrl('/plakondo/events/test');
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('.brand-name')?.textContent).toBe('Plakondo');
    expect(fixture.nativeElement.querySelector('.brand')?.getAttribute('href')).toBe('/plakondo');
    TestBed.inject(PageTitleService).title.set('Tournoi');
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('.page-title')?.textContent?.trim()).toBe('- Tournoi');

    await router.navigateByUrl('/');
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('.brand-name')?.textContent).toBe('Patxondo');
    expect(fixture.nativeElement.querySelector('.page-title')).toBeNull();
  });

  it('switches the language using the header controls', async () => {
    const fixture = TestBed.createComponent(App);
    fixture.detectChanges();
    const basque = fixture.nativeElement.querySelector('button[lang="eu"]') as HTMLButtonElement;
    basque.click();
    fixture.detectChanges();

    expect(basque.getAttribute('aria-pressed')).toBe('true');
    expect(document.documentElement.lang).toBe('eu');
    expect(localStorage.getItem('patxondo.language')).toBe('eu');
    expect(fixture.nativeElement.querySelector('.skip-link')?.textContent).toBe('Joan edukira');
  });
});
