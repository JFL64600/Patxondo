import { signal, type WritableSignal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { vi } from 'vitest';
import { EventTeamsStore } from './core/data/event-teams.store';
import type { EventMatchScore } from './core/tournament/event-teams';
import type { FinalBracket, FinalBracketScore } from './core/tournament/final-brackets';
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
  let state: {
    teams: WritableSignal<typeof teams>;
    scores: WritableSignal<EventMatchScore[]>;
    finalBrackets: WritableSignal<readonly FinalBracket[] | null>;
    finalScores: WritableSignal<readonly FinalBracketScore[]>;
    saving: WritableSignal<boolean>;
    freezeFinalBrackets: ReturnType<typeof vi.fn>;
    hasDependentFinalScores: ReturnType<typeof vi.fn>;
    setFinalScore: ReturnType<typeof vi.fn>;
  };

  beforeEach(() => {
    state = {
      teams: signal(teams),
      scores: signal(scores),
      finalBrackets: signal<readonly FinalBracket[] | null>(null),
      finalScores: signal<readonly FinalBracketScore[]>([]),
      saving: signal(false),
      freezeFinalBrackets: vi.fn(() => true),
      hasDependentFinalScores: vi.fn(() => false),
      setFinalScore: vi.fn(() => true),
    };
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

  it('navigates one round at a time on mobile with arrows or the round selector', () => {
    const media = Object.assign(new EventTarget(), { matches: true });
    vi.stubGlobal('matchMedia', () => media);
    try {
      const fixture = create();
      const page: HTMLElement = fixture.nativeElement;
      expect(page.querySelector('.fullscreen, .bracket')).toBeNull();
      const rounds = page.querySelector<HTMLSelectElement>('.match-list select')!;
      const [previous, next] = page.querySelectorAll<HTMLButtonElement>(
        '.match-list .navigation button',
      );
      const matchLabels = () =>
        Array.from(page.querySelectorAll('.match-list .match-label'), (label) =>
          label.textContent?.trim(),
        );
      expect(Array.from(rounds.options, (option) => option.text)).toEqual([
        '1/4 de finale',
        '1/2 de finale',
        'Finale',
      ]);
      expect(previous.disabled).toBe(true);
      expect(matchLabels()).toEqual(['Partie 1', 'Partie 2', 'Partie 3', 'Partie 4']);
      expect(page.querySelectorAll('.match-list app-score-select')).toHaveLength(8);
      next.click();
      fixture.detectChanges();
      expect(rounds.value).toBe('1');
      expect(matchLabels()).toEqual(['Partie 5', 'Partie 6']);
      rounds.value = '2';
      rounds.dispatchEvent(new Event('change'));
      fixture.detectChanges();
      expect(matchLabels()).toEqual(['Partie 7']);
      expect(next.disabled).toBe(true);
      previous.click();
      fixture.detectChanges();
      expect(rounds.value).toBe('1');
      expect(matchLabels()).toEqual(['Partie 5', 'Partie 6']);
      media.dispatchEvent(Object.assign(new Event('change'), { matches: false }));
      fixture.detectChanges();
      expect(page.querySelector('.match-list')).toBeNull();
      expect(page.querySelector('.bracket')).not.toBeNull();
      expect(page.querySelector('.fullscreen')).not.toBeNull();
      media.dispatchEvent(Object.assign(new Event('change'), { matches: true }));
      fixture.detectChanges();
      const reopenedRounds = page.querySelector<HTMLSelectElement>('.match-list select')!;
      expect(reopenedRounds.value).toBe('1');
      page.querySelectorAll<HTMLButtonElement>('.step')[1].click();
      fixture.detectChanges();
      expect(reopenedRounds.value).toBe('0');
    } finally {
      vi.unstubAllGlobals();
    }
  });

  it('shows one bracket at a time without explanatory paragraphs or team and place counts', () => {
    const fixture = create();
    const page: HTMLElement = fixture.nativeElement;
    const [previous, next] = page.querySelectorAll<HTMLButtonElement>('.step');
    expect(page.querySelector('h2')).toBeNull();
    expect(page.querySelector('select')?.getAttribute('aria-label')).toBe('Phases finales');
    expect(page.querySelectorAll('article')).toHaveLength(1);
    expect(page.querySelectorAll('p')).toHaveLength(0);
    expect(previous.disabled).toBe(true);
    expect(next.disabled).toBe(false);
    next.click();
    fixture.detectChanges();
    expect((page.querySelector('select') as HTMLSelectElement).value).toBe('1');
    expect(next.disabled).toBe(true);
    expect(page.querySelector('.bye')).not.toBeNull();
    previous.click();
    fixture.detectChanges();
    expect((page.querySelector('select') as HTMLSelectElement).value).toBe('0');
  });

  it('faces both bracket halves towards a single central final without changing matches', () => {
    const fixture = create();
    const page: HTMLElement = fixture.nativeElement;
    const columns = Array.from(page.querySelectorAll('.round'));
    expect(columns.map((column) => column.querySelectorAll('li').length)).toEqual([2, 1, 1, 1, 2]);
    expect(columns.map((column) => column.className)).toEqual([
      'round left',
      'round left',
      'round final',
      'round right',
      'round right',
    ]);
    expect(
      columns.map((column) =>
        Array.from(column.querySelectorAll('li > small'), (label) => label.textContent?.trim()),
      ),
    ).toEqual([
      ['Partie 1', 'Partie 2'],
      ['Partie 5'],
      ['Partie 7'],
      ['Partie 6'],
      ['Partie 3', 'Partie 4'],
    ]);
    expect(columns[2].textContent).toContain('Vainqueur de la partie 5');
    expect(columns[2].textContent).toContain('Vainqueur de la partie 6');
  });

  it('places the match label above the card containing both slots', () => {
    const fixture = create();
    const page: HTMLElement = fixture.nativeElement;
    const label = page.querySelector('.round li > .match-label');
    expect(label?.textContent?.trim()).toBe('Partie 1');
    expect(label?.nextElementSibling?.matches('.match-card')).toBe(true);
    expect(label?.nextElementSibling?.querySelectorAll('.slot')).toHaveLength(2);
  });

  it('only shows group and placement in team tooltips outside fullscreen', () => {
    const fixture = create();
    const page: HTMLElement = fixture.nativeElement;
    const firstTeam = () => page.querySelector('.slot strong');
    expect(firstTeam()?.getAttribute('title')).toMatch(/^Poule \d+ · place \d+$/);
    expect(page.querySelector('.bracket')?.textContent).not.toContain(' · place ');
    page.querySelector<HTMLButtonElement>('.fullscreen')!.click();
    fixture.detectChanges();
    expect(firstTeam()).not.toBeNull();
    expect(page.querySelector('.slot strong[title]')).toBeNull();
    expect(page.querySelector('.bracket')?.textContent).not.toContain(' · place ');
    page.querySelector<HTMLButtonElement>('.close')!.click();
    fixture.detectChanges();
    expect(firstTeam()?.getAttribute('title')).toMatch(/^Poule \d+ · place \d+$/);
  });

  it('shows only the central final for a two-team bracket', () => {
    state.teams.set(teams.slice(0, 4));
    state.scores.set(scores.filter((score) => score.second < 4));
    const fixture = create();
    const page: HTMLElement = fixture.nativeElement;
    expect(page.querySelectorAll('.round')).toHaveLength(1);
    expect(page.querySelectorAll('.round.final li')).toHaveLength(1);
    expect(page.querySelectorAll('.round.left, .round.right')).toHaveLength(0);
  });

  it('freezes the bracket on the first score entry and keeps score inputs out of fullscreen', () => {
    const fixture = create();
    const page: HTMLElement = fixture.nativeElement;
    const inputs = page.querySelectorAll<HTMLButtonElement>(
      '.match-card app-score-select .trigger',
    );
    expect(inputs.length).toBeGreaterThan(0);
    expect(inputs[0].closest('.slot')?.querySelector('.slot-name strong')).not.toBeNull();
    const choose = (trigger: HTMLButtonElement, value: string) => {
      trigger.click();
      fixture.detectChanges();
      const key = Array.from(
        trigger.closest('app-score-select')!.querySelectorAll<HTMLButtonElement>('.key'),
      ).find((button) => button.textContent?.trim() === value)!;
      return key;
    };
    choose(inputs[0], '13').click();
    fixture.detectChanges();
    expect(state.freezeFinalBrackets).toHaveBeenCalledOnce();
    expect(inputs[0].textContent?.trim()).toBe('13');
    const thirteen = choose(inputs[1], '13');
    expect(thirteen.disabled).toBe(true);
    expect(state.setFinalScore).not.toHaveBeenCalled();
    choose(inputs[1], '3').click();
    expect(state.setFinalScore).toHaveBeenCalledWith(0, 1, 13, 3);

    state.finalScores.set([{ bracket: 0, match: 1, scoreA: 13, scoreB: 3 }]);
    page.querySelector<HTMLButtonElement>('.fullscreen')!.click();
    fixture.detectChanges();
    expect(page.querySelectorAll('.match-card app-score-select')).toHaveLength(0);
    expect(
      Array.from(page.querySelectorAll('.slot-name + .slot-score'), (score) =>
        score.textContent?.trim(),
      ),
    ).toEqual(['13', '3']);
    fixture.destroy();
  });

  it('presents the selected bracket with autoplay, pause, navigation, dots and exit', async () => {
    const fixture = create();
    const page: HTMLElement = fixture.nativeElement;
    page.querySelectorAll<HTMLButtonElement>('.step')[1].click();
    fixture.detectChanges();
    vi.useFakeTimers();
    page.querySelector<HTMLButtonElement>('.fullscreen')!.click();
    fixture.detectChanges();
    expect(page.classList).toContain('presenting');
    expect(page.querySelector('h2')).toBeNull();
    expect(page.querySelectorAll('select')).toHaveLength(0);
    expect(page.querySelectorAll('.dot')).toHaveLength(2);
    expect(page.querySelectorAll('.dot')[1].getAttribute('aria-current')).toBe('true');
    await vi.advanceTimersByTimeAsync(5000);
    fixture.detectChanges();
    expect(page.querySelectorAll('.dot')[0].getAttribute('aria-current')).toBe('true');
    page.querySelector<HTMLButtonElement>('.play')!.click();
    fixture.detectChanges();
    expect(page.querySelector('.play')?.getAttribute('aria-label')).toBe('Lecture');
    await vi.advanceTimersByTimeAsync(10000);
    fixture.detectChanges();
    expect(page.querySelectorAll('.dot')[0].getAttribute('aria-current')).toBe('true');
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowLeft' }));
    fixture.detectChanges();
    expect(page.querySelectorAll('.dot')[1].getAttribute('aria-current')).toBe('true');
    page.querySelectorAll<HTMLButtonElement>('.dot')[0].click();
    fixture.detectChanges();
    expect(page.querySelectorAll('.dot')[0].getAttribute('aria-current')).toBe('true');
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
