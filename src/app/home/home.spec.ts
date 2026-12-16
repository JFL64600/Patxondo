import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { Home } from './home';

describe('Home', () => {
  it('links to both tools from the portal', async () => {
    await TestBed.configureTestingModule({
      imports: [Home],
      providers: [provideRouter([])],
    }).compileComponents();

    const fixture = TestBed.createComponent(Home);
    await fixture.whenStable();
    const home = fixture.nativeElement as HTMLElement;
    const tiles = Array.from(home.querySelectorAll<HTMLAnchorElement>('.tool-card'));
    expect(tiles.map((tile) => tile.querySelector('strong')?.textContent?.trim())).toEqual([
      'Plakondo',
      'Karaokondo',
    ]);
    expect(tiles.map((tile) => tile.getAttribute('href'))).toEqual(['/plakondo', '/karaokondo']);
    expect(tiles.map((tile) => tile.querySelector('img')?.getAttribute('src'))).toEqual([
      'images/plakondo.svg',
      'images/karaokondo.svg',
    ]);
  });
});
