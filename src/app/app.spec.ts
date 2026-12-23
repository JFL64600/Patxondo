import { Component } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { Router, provideRouter } from '@angular/router';
import { App } from './app';
import { routes } from './app.routes';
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
    const logo = compiled.querySelector('a.brand-mark[href="/"]');
    expect(logo?.getAttribute('aria-label')).toBe('Liste des outils');
    expect(logo?.querySelector('img')?.getAttribute('src')).toBe('patxondo.svg');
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

  it('returns to the tool list from the logo and preserves the title navigation', async () => {
    const router = TestBed.inject(Router);
    router.resetConfig([
      { path: '', component: StubPage },
      { path: 'plakondo', component: StubPage },
      { path: 'plakondo/events/:id', component: StubPage },
    ]);
    const fixture = TestBed.createComponent(App);
    fixture.detectChanges();
    const header = fixture.nativeElement as HTMLElement;
    const logo = () => header.querySelector<HTMLAnchorElement>('a.brand-mark')!;
    const title = () => header.querySelector<HTMLAnchorElement>('a.brand-name')!;

    await router.navigateByUrl('/plakondo/events/test');
    fixture.detectChanges();
    expect(title().textContent).toBe('Plakondo');
    TestBed.inject(PageTitleService).title.set('Tournoi');
    fixture.detectChanges();
    expect(header.querySelector('.page-title')?.textContent?.trim()).toBe('- Tournoi');

    title().click();
    await fixture.whenStable();
    expect(router.url).toBe('/plakondo');
    logo().click();
    await fixture.whenStable();
    expect(router.url).toBe('/');

    await router.navigateByUrl('/plakondo/events/test');
    fixture.detectChanges();
    logo().click();
    await fixture.whenStable();
    expect(router.url).toBe('/');
    expect(title().textContent).toBe('Patxondo');
    expect(header.querySelector('.page-title')).toBeNull();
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

  it('loads Karaokondo on its own route and links its events back to the list', async () => {
    const router = TestBed.inject(Router);
    router.resetConfig(routes);
    const fixture = TestBed.createComponent(App);
    fixture.detectChanges();

    await router.navigateByUrl('/karaokondo');
    fixture.detectChanges();

    const page = fixture.nativeElement as HTMLElement;
    expect(page.querySelector('main h1')?.textContent).toBe('Événements');
    const brand = () => page.querySelector<HTMLAnchorElement>('.brand-name');
    expect(brand()?.textContent).toBe('Karaokondo');
    expect(brand()?.getAttribute('href')).toBe('/');

    router.resetConfig([
      { path: 'karaokondo', component: StubPage },
      { path: 'karaokondo/events/:id', component: StubPage },
    ]);
    await router.navigateByUrl('/karaokondo/events/test');
    fixture.detectChanges();
    expect(brand()?.getAttribute('href')).toBe('/karaokondo');
    expect(brand()?.getAttribute('aria-label')).toBe('Karaokondo, événements');
  });
});
