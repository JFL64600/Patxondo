import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { Home } from './home';

describe('Home', () => {
  it('displays only the Plakondo tile linking to the tool', async () => {
    await TestBed.configureTestingModule({
      imports: [Home],
      providers: [provideRouter([])],
    }).compileComponents();

    const fixture = TestBed.createComponent(Home);
    await fixture.whenStable();
    const home = fixture.nativeElement as HTMLElement;
    const tile = home.querySelector<HTMLAnchorElement>('.tool-card');

    expect(home.textContent?.trim()).toBe('Plakondo');
    expect(tile?.getAttribute('href')).toBe('/plakondo');
    expect(tile?.querySelector('img')?.getAttribute('src')).toBe('images/plakondo.svg');
  });
});
