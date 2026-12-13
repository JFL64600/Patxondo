import { signal, type WritableSignal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { vi } from 'vitest';
import { EventTeamsStore } from './core/data/event-teams.store';
import type { EventMatchScore } from './core/tournament/event-teams';
import { EventFinals } from './event-finals';

describe('final phase presentation', () => {
  const teams = Array.from({ length: 14 }, (_, index) => ({
    name: `Team ${index + 1}`,
    group: Math.floor(index / 4) + 1,
  }));
  const scores: EventMatchScore[] = teams.flatMap((team, first) =>
    teams.flatMap((opponent, second) =>
      first < second && team.group === opponent.group
        ? [{ first, second, scoreA: 13, scoreB: 3 }]
        : [],
    ),
  );
  let state: { teams: WritableSignal<typeof teams>; scores: WritableSignal<EventMatchScore[]> };

  beforeEach(() => {
    state = { teams: signal(teams), scores: signal(scores) };
    TestBed.configureTestingModule({
      imports: [EventFinals],
      providers: [{ provide: EventTeamsStore, useValue: state }],
    });
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  function create() {
    const fixture = TestBed.createComponent(EventFinals);
    fixture.componentRef.setInput('eventId', 'test');
    fixture.detectChanges();
    return fixture;
  }

  it('shows one bracket at a time without explanatory paragraphs or team and place counts', () => {
    const fixture = create();
    const page: HTMLElement = fixture.nativeElement;
    const title = () => page.querySelector('h2')?.textContent?.trim();
    const [previous, next] = page.querySelectorAll<HTMLButtonElement>('.step');
    expect(title()).toBe('Principale');
    expect(page.querySelectorAll('article')).toHaveLength(1);
    expect(page.querySelectorAll('p')).toHaveLength(0);
    expect(previous.disabled).toBe(true);
    expect(next.disabled).toBe(false);
    next.click();
    fixture.detectChanges();
    expect(title()).toBe('Consolante');
    expect(next.disabled).toBe(true);
    expect(page.querySelector('.bye')).not.toBeNull();
    previous.click();
    fixture.detectChanges();
    expect(title()).toBe('Principale');
  });

  it('presents the selected bracket with autoplay, pause, navigation, dots and exit', async () => {
    const fixture = create();
    const page: HTMLElement = fixture.nativeElement;
    const title = () => page.querySelector('h2')?.textContent?.trim();
    page.querySelectorAll<HTMLButtonElement>('.step')[1].click();
    fixture.detectChanges();
    vi.useFakeTimers();
    page.querySelector<HTMLButtonElement>('.fullscreen')!.click();
    fixture.detectChanges();
    expect(page.classList).toContain('presenting');
    expect(title()).toBe('Consolante');
    expect(page.querySelectorAll('select')).toHaveLength(0);
    expect(page.querySelectorAll('.dot')).toHaveLength(2);
    expect(page.querySelectorAll('.dot')[1].getAttribute('aria-current')).toBe('true');
    await vi.advanceTimersByTimeAsync(5000);
    fixture.detectChanges();
    expect(title()).toBe('Principale');
    page.querySelector<HTMLButtonElement>('.play')!.click();
    fixture.detectChanges();
    expect(page.querySelector('.play')?.getAttribute('aria-label')).toBe('Lecture');
    await vi.advanceTimersByTimeAsync(10000);
    fixture.detectChanges();
    expect(title()).toBe('Principale');
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowLeft' }));
    fixture.detectChanges();
    expect(title()).toBe('Consolante');
    page.querySelectorAll<HTMLButtonElement>('.dot')[0].click();
    fixture.detectChanges();
    expect(title()).toBe('Principale');
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
    fixture.detectChanges();
    expect(page.classList).not.toContain('presenting');
    expect(page.querySelector('select')).not.toBeNull();
    fixture.destroy();
  });

  it('reports native fullscreen rejection and stops when the tab is hidden or scores become incomplete', async () => {
    const fixture = create();
    const page: HTMLElement = fixture.nativeElement;
    page.requestFullscreen = vi.fn().mockRejectedValue(new Error('Denied'));
    page.querySelector<HTMLButtonElement>('.fullscreen')!.click();
    await fixture.whenStable();
    expect(page.classList).toContain('presenting');
    expect(page.querySelector('[role="alert"]')?.textContent).toContain('indisponible');
    fixture.componentRef.setInput('active', false);
    fixture.detectChanges();
    expect(page.classList).not.toContain('presenting');
    fixture.componentRef.setInput('active', true);
    fixture.detectChanges();
    page.querySelector<HTMLButtonElement>('.fullscreen')!.click();
    fixture.detectChanges();
    state.scores.set([]);
    fixture.detectChanges();
    expect(page.classList).not.toContain('presenting');
    expect(page.querySelector('[role="status"]')?.textContent).toContain('Terminez');
    fixture.destroy();
  });

  it('leaves presentation after the browser exits native fullscreen', () => {
    const fixture = create();
    const page: HTMLElement = fixture.nativeElement;
    const descriptor = Object.getOwnPropertyDescriptor(document, 'fullscreenElement');
    let fullscreen: Element | null = page;
    Object.defineProperty(document, 'fullscreenElement', {
      configurable: true,
      get: () => fullscreen,
    });
    try {
      page.requestFullscreen = vi.fn().mockResolvedValue(undefined);
      page.querySelector<HTMLButtonElement>('.fullscreen')!.click();
      fixture.detectChanges();
      document.dispatchEvent(new Event('fullscreenchange'));
      expect(page.classList).toContain('presenting');
      fullscreen = null;
      document.dispatchEvent(new Event('fullscreenchange'));
      fixture.detectChanges();
      expect(page.classList).not.toContain('presenting');
      expect(page.querySelector('.fullscreen')).not.toBeNull();
    } finally {
      if (descriptor) Object.defineProperty(document, 'fullscreenElement', descriptor);
      else Reflect.deleteProperty(document, 'fullscreenElement');
      fixture.destroy();
    }
  });
});
