import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { App } from './app';

describe('App', () => {
  beforeEach(async () => {
    localStorage.removeItem('patxondo.theme');
    document.documentElement.removeAttribute('data-theme');
    await TestBed.configureTestingModule({
      imports: [App],
      providers: [provideRouter([])],
    }).compileComponents();
  });

  afterEach(() => {
    localStorage.removeItem('patxondo.theme');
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
});
