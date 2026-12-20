import { TestBed } from '@angular/core/testing';
import { vi } from 'vitest';
import {
  EventSetupConflictError,
  TOURNAMENT_EVENTS_REPOSITORY,
  type TournamentEventsRepository,
} from './core/data/tournament-events.repository';
import type { EventTeamSetup } from './core/tournament/event-teams';
import { EventTeams } from './event-teams';

describe('event team setup', () => {
  let emitSetup: (setup: EventTeamSetup | null) => void;
  let emitError: (error: unknown) => void;
  let repository: TournamentEventsRepository;
  const event = { id: 'event-1', name: 'Tournoi', teamCount: 6 };

  beforeEach(() => {
    repository = {
      watchEvents: vi.fn(),
      createEvent: vi.fn(),
      deleteEvent: vi.fn(),
      watchSetup: vi.fn((_event, onSetup, onError) => {
        emitSetup = onSetup;
        emitError = onError;
        onSetup(null);
        return () => {};
      }),
      saveSetup: vi.fn(async () => 1),
    };
    TestBed.configureTestingModule({
      imports: [EventTeams],
      providers: [{ provide: TOURNAMENT_EVENTS_REPOSITORY, useValue: repository }],
    });
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  function create() {
    const fixture = TestBed.createComponent(EventTeams);
    fixture.componentRef.setInput('event', event);
    fixture.detectChanges();
    return fixture;
  }

  function nameTeam(fixture: ReturnType<typeof create>, index: number, name: string) {
    const input = fixture.nativeElement.querySelector(`#team-${index}`) as HTMLInputElement;
    input.value = name;
    input.dispatchEvent(new Event('input'));
    fixture.detectChanges();
  }

  function assign(fixture: ReturnType<typeof create>, index: number, group: string) {
    const pad = openGroupPad(fixture, index);
    const choice = group
      ? [...pad.querySelectorAll<HTMLButtonElement>('.key')].find(
          (button) => button.textContent?.trim() === group,
        )
      : pad.querySelector<HTMLButtonElement>('.clear');
    choice!.click();
    fixture.detectChanges();
  }

  function openGroupPad(fixture: ReturnType<typeof create>, index: number): HTMLElement {
    const page: HTMLElement = fixture.nativeElement;
    const pad = page.querySelectorAll<HTMLElement>('.group-pad')[index];
    pad.querySelector<HTMLButtonElement>('.trigger')!.click();
    fixture.detectChanges();
    return pad;
  }

  it('displays six teams and eight places and automatically saves manual assignments', async () => {
    const fixture = create();
    vi.useFakeTimers();
    const page: HTMLElement = fixture.nativeElement;
    const [teamsTab, groupsTab] = page.querySelectorAll<HTMLButtonElement>('[role="tab"]');
    const [teamsPanel, groupsPanel] = page.querySelectorAll<HTMLElement>('[role="tabpanel"]');
    expect(teamsTab.textContent?.trim()).toBe('Équipes');
    expect(groupsTab.textContent?.trim()).toBe('Poules');
    expect(teamsTab.getAttribute('aria-selected')).toBe('true');
    expect(teamsPanel.hidden).toBe(false);
    expect(groupsPanel.hidden).toBe(true);
    expect(teamsPanel.querySelectorAll('.team-row')).toHaveLength(6);
    const firstTeamInput = teamsPanel.querySelector<HTMLInputElement>('#team-0');
    expect(firstTeamInput?.placeholder).toBe('Équipe 1');
    expect(teamsPanel.querySelector('label[for="team-0"]')?.classList).toContain('visually-hidden');
    nameTeam(fixture, 0, '  A  ');
    nameTeam(fixture, 1, 'B');
    assign(fixture, 0, '2');
    groupsTab.click();
    fixture.detectChanges();
    expect(groupsTab.getAttribute('aria-selected')).toBe('true');
    expect(groupsPanel.id).toBe(groupsTab.getAttribute('aria-controls'));
    expect(groupsPanel.getAttribute('aria-labelledby')).toBe(groupsTab.id);
    expect(teamsPanel.hidden).toBe(true);
    expect(groupsPanel.hidden).toBe(false);
    expect(groupsPanel.querySelectorAll('.group')).toHaveLength(2);
    const slots = Array.from(groupsPanel.querySelectorAll('li'), (slot) =>
      slot.textContent?.trim(),
    );
    expect(slots).toEqual(['', '', '', '', 'A', '', '', '']);
    expect(page.querySelector('.event-detail > button')).toBeNull();
    await vi.advanceTimersByTimeAsync(600);
    teamsTab.click();
    fixture.detectChanges();
    expect(teamsPanel.querySelector<HTMLInputElement>('#team-1')?.value).toBe('B');
    expect(repository.saveSetup).toHaveBeenCalledWith(
      event,
      [
        { name: 'A', group: 2 },
        { name: 'B', group: null },
        ...Array.from({ length: 4 }, () => ({ name: '', group: null })),
      ],
      0,
      [],
    );
    expect(fixture.nativeElement.textContent).not.toContain('Modifications non enregistrées');
    fixture.destroy();
  });

  it('adds and removes teams, creating and dropping pools as needed', async () => {
    const fixture = create();
    vi.useFakeTimers();
    const page: HTMLElement = fixture.nativeElement;
    const addButton = page.querySelector<HTMLButtonElement>('.add-team');
    expect(addButton?.getAttribute('aria-label')).toBe('Ajouter une équipe');
    expect(addButton?.parentElement?.nextElementSibling).toBe(page.querySelector('.team-row'));
    ['A', 'B', 'C', 'D', 'E', 'F'].forEach((name, index) => nameTeam(fixture, index, name));
    [0, 1, 2, 3].forEach((index) => assign(fixture, index, '1'));
    assign(fixture, 4, '2');
    assign(fixture, 5, '2');

    addButton?.click();
    addButton?.click();
    addButton?.click();
    fixture.detectChanges();
    expect(page.querySelectorAll('.team-row')).toHaveLength(9);
    expect(page.querySelectorAll('.group')).toHaveLength(3);

    const remove = (index: number) => {
      page.querySelectorAll<HTMLButtonElement>('.remove-team')[index].click();
      fixture.detectChanges();
    };
    remove(8);
    remove(7);
    remove(6);
    remove(0);
    expect(page.querySelectorAll('.group')).toHaveLength(2);
    remove(0);
    expect(page.querySelectorAll('.team-row')).toHaveLength(4);
    expect(page.querySelectorAll('.group')).toHaveLength(1);
    expect(page.querySelectorAll('.remove-team')[0].getAttribute('aria-label')).toBe('Supprimer C');

    await vi.advanceTimersByTimeAsync(600);
    expect(repository.saveSetup).toHaveBeenLastCalledWith(
      event,
      [
        { name: 'C', group: 1 },
        { name: 'D', group: 1 },
        { name: 'E', group: null },
        { name: 'F', group: null },
      ],
      expect.any(Number),
      [],
    );
    fixture.destroy();
  });

  it('shows six matches for a full group and one match in the next group of two', () => {
    const fixture = create();
    emitSetup({
      revision: 1,
      teams: Array.from({ length: 6 }, (_, index) => ({
        name: `Équipe ${index + 1}`,
        group: index < 4 ? 1 : 2,
      })),
    });
    const page: HTMLElement = fixture.nativeElement;
    page.querySelector<HTMLButtonElement>('#event-tab-tournament')?.click();
    fixture.detectChanges();
    const panel = page.querySelector<HTMLElement>('#event-panel-tournament')!;
    expect(panel.hidden).toBe(false);
    expect(panel.querySelector('.overview :is(h2, h3)')).toBeNull();
    expect(panel.querySelector('.matches')?.getAttribute('title')).toBe('Parties');
    expect(panel.querySelector('table')?.getAttribute('title')).toBe('Classement');
    expect(panel.querySelectorAll('.matches li')).toHaveLength(6);
    panel.querySelectorAll('button')[1].click();
    fixture.detectChanges();
    expect(panel.querySelector('.navigation select option:checked')?.textContent?.trim()).toBe(
      'Poule 2',
    );
    expect(panel.querySelectorAll('.matches li')).toHaveLength(1);
    expect(panel.querySelector('.matches li span')?.textContent).toBe('Équipe 5');
  });

  it('displays final brackets only after pool results are complete and recomputes on updates', () => {
    const fixture = create();
    const page: HTMLElement = fixture.nativeElement;
    const finalsTab = page.querySelector<HTMLButtonElement>('#event-tab-finals')!;
    expect(finalsTab.textContent?.trim()).toBe('Phases finales');
    finalsTab.click();
    fixture.detectChanges();
    const panel = page.querySelector<HTMLElement>('#event-panel-finals')!;
    expect(panel.hidden).toBe(false);
    expect(panel.querySelector('[role="status"]')?.textContent).toContain('affectez');
    const teams = ['A', 'B', 'C', 'D', 'E', 'F'].map((name, index) => ({
      name,
      group: index < 4 ? 1 : 2,
    }));
    emitSetup({ revision: 1, teams });
    fixture.detectChanges();
    expect(panel.querySelector('[role="status"]')?.textContent).toContain('Terminez');
    const scores = [
      { first: 0, second: 1, scoreA: 13, scoreB: 3 },
      { first: 0, second: 2, scoreA: 13, scoreB: 3 },
      { first: 0, second: 3, scoreA: 13, scoreB: 3 },
      { first: 1, second: 2, scoreA: 13, scoreB: 3 },
      { first: 1, second: 3, scoreA: 13, scoreB: 3 },
      { first: 2, second: 3, scoreA: 13, scoreB: 3 },
      { first: 4, second: 5, scoreA: 13, scoreB: 3 },
    ];
    emitSetup({ revision: 2, teams, scores });
    fixture.detectChanges();
    expect(panel.querySelectorAll('article')).toHaveLength(1);
    expect(panel.querySelector('article h2')).toBeNull();
    expect(panel.querySelectorAll('article')[0].textContent).toContain('Vainqueur de la partie');
    expect(panel.querySelectorAll('.round')).toHaveLength(3);
    const navigation = panel.querySelector<HTMLSelectElement>('.navigation select')!;
    navigation.value = '1';
    navigation.dispatchEvent(new Event('change'));
    fixture.detectChanges();
    expect(navigation.value).toBe('1');
    expect(panel.querySelectorAll('.round')).toHaveLength(1);
    emitSetup({ revision: 3, teams, scores: scores.slice(1) });
    fixture.detectChanges();
    expect(panel.querySelectorAll('article')).toHaveLength(0);
    expect(panel.querySelector('[role="status"]')?.textContent).toContain('Terminez');
  });

  it('presents non-empty groups as a read-only full-screen carousel', async () => {
    const fixture = create();
    emitSetup({
      revision: 1,
      teams: ['A', 'B', 'C', 'D', 'E', 'F'].map((name, index) => ({
        name,
        group: index < 2 ? 1 : index === 2 ? 2 : null,
      })),
      scores: [{ first: 0, second: 1, scoreA: 13, scoreB: 4 }],
    });
    const page: HTMLElement = fixture.nativeElement;
    page.querySelector<HTMLButtonElement>('#event-tab-tournament')?.click();
    fixture.detectChanges();
    vi.useFakeTimers();
    const tournament = page.querySelector('app-event-tournament') as HTMLElement;
    tournament.requestFullscreen = vi.fn().mockRejectedValue(new Error('Denied'));
    page.querySelector<HTMLButtonElement>('.fullscreen')?.click();
    await Promise.resolve();
    document.dispatchEvent(new Event('fullscreenchange'));
    fixture.detectChanges();
    const show = () => page.querySelector<HTMLElement>('.show')!;
    const title = () => show().querySelector('.show-title')?.textContent?.trim();
    expect(tournament.classList).toContain('presenting');
    expect(tournament.querySelector('[role="alert"]')?.textContent).toContain('indisponible');
    expect(show().querySelectorAll('select, app-score-select')).toHaveLength(0);
    expect(show().querySelectorAll('.dot')).toHaveLength(2);
    expect(show().querySelector('.play')?.getAttribute('aria-label')).toBe('Pause');
    expect(show().querySelector('.play svg path')?.getAttribute('d')).toBe('M8 5v14M16 5v14');
    expect(title()).toBe('Poule 1');
    expect(show().querySelector('.overview :is(h2, h3)')).toBeNull();
    expect(show().querySelector('.results[title], table[title]')).toBeNull();
    expect(show().querySelector('.results .winner')?.textContent).toBe('A');
    await vi.advanceTimersByTimeAsync(5000);
    fixture.detectChanges();
    expect(title()).toBe('Poule 2');
    expect(show().querySelector('.show-empty')).not.toBeNull();
    expect(show().querySelectorAll('tbody tr')).toHaveLength(1);
    expect(
      show().querySelector('table[aria-label="Classement"] th:nth-child(2)')?.textContent?.trim(),
    ).toBe('Équipe');
    const key = (key: string) => {
      document.dispatchEvent(new KeyboardEvent('keydown', { key }));
      fixture.detectChanges();
    };
    key(' ');
    expect(show().querySelector('.play')?.getAttribute('aria-label')).toBe('Lecture');
    expect(show().querySelector('.play svg path')?.getAttribute('d')).toBe('m8 5 12 7-12 7z');
    await vi.advanceTimersByTimeAsync(10000);
    fixture.detectChanges();
    expect(title()).toBe('Poule 2');
    key('ArrowRight');
    expect(title()).toBe('Poule 1');
    key('Escape');
    expect(page.querySelector('.show')).toBeNull();
    expect(page.querySelectorAll('#event-panel-tournament .matches app-score-select')).toHaveLength(
      2,
    );
  });

  it('updates the visible pool standings from the score pad without offering fullscreen on mobile', () => {
    const media = Object.assign(new EventTarget(), { matches: true });
    vi.stubGlobal('matchMedia', () => media);
    try {
      const fixture = create();
      emitSetup({
        revision: 1,
        teams: [
          { name: 'A', group: 1 },
          { name: 'B', group: 1 },
          ...Array.from({ length: 4 }, () => ({ name: '', group: null })),
        ],
        scores: [{ first: 0, second: 1, scoreA: 3, scoreB: null }],
      });
      const page: HTMLElement = fixture.nativeElement;
      page.querySelector<HTMLButtonElement>('#event-tab-tournament')!.click();
      fixture.detectChanges();
      const panel = page.querySelector<HTMLElement>('#event-panel-tournament')!;
      const standings = panel.querySelector('table[aria-label="Classement"]')!;
      const leader = () => standings.querySelector('tbody th')?.textContent?.trim();
      expect(panel.querySelector('.fullscreen')).toBeNull();
      expect(leader()).toBe('A');
      panel.querySelectorAll<HTMLButtonElement>('.matches .trigger')[1].click();
      fixture.detectChanges();
      const keys = Array.from(panel.querySelectorAll<HTMLButtonElement>('dialog .key'));
      expect(keys.find((key) => key.textContent?.trim() === '3')?.disabled).toBe(true);
      keys.find((key) => key.textContent?.trim() === '13')!.click();
      fixture.detectChanges();
      expect(leader()).toBe('B');
      fixture.destroy();
    } finally {
      vi.unstubAllGlobals();
    }
  });

  it('scores a partial group, prevents draws and protects scores when reassigning a team', async () => {
    vi.mocked(repository.saveSetup).mockResolvedValueOnce(2).mockResolvedValueOnce(3);
    const fixture = create();
    const teams = [
      { name: 'A', group: 1 },
      { name: 'B', group: 1 },
      ...Array.from({ length: 4 }, () => ({ name: '', group: null })),
    ];
    emitSetup({ revision: 1, teams, scores: [{ first: 0, second: 1, scoreA: null, scoreB: 3 }] });
    const page: HTMLElement = fixture.nativeElement;
    const playTab = page.querySelector<HTMLButtonElement>('#event-tab-tournament')!;
    playTab.click();
    fixture.detectChanges();
    const [scoreA, scoreB] = page.querySelectorAll<HTMLButtonElement>('.matches .trigger');
    expect(scoreB.textContent?.trim()).toBe('3');
    expect(page.querySelector('tbody tr')?.textContent?.replace(/\s/g, '')).toBe('1A0000');
    const key = (trigger: HTMLButtonElement, value: string) =>
      Array.from(
        trigger.closest('app-score-select')!.querySelectorAll<HTMLButtonElement>('.key'),
      ).find((button) => button.textContent?.trim() === value)!;
    const enter = (trigger: HTMLButtonElement, value: string) => {
      trigger.click();
      fixture.detectChanges();
      const host = trigger.closest('app-score-select')!;
      (value === ''
        ? host.querySelector<HTMLButtonElement>('.clear')!
        : key(trigger, value)
      ).click();
      fixture.detectChanges();
      expect(host.querySelector('.key')).toBeNull();
    };
    scoreA.click();
    fixture.detectChanges();
    expect(key(scoreA, '3').disabled).toBe(true);
    expect(key(scoreA, '13').classList).toContain('max');
    scoreA.closest('app-score-select')!.querySelector<HTMLButtonElement>('.cancel')!.click();
    fixture.detectChanges();
    expect(scoreA.textContent?.trim()).toBe('—');
    enter(scoreB, '13');
    enter(scoreA, '3');
    expect(page.querySelector('tbody tr')?.textContent?.replace(/\s/g, '')).toBe('1B11313');
    expect(await fixture.componentInstance.flush()).toBe(true);
    expect(repository.saveSetup).toHaveBeenLastCalledWith(event, teams, 1, [
      { first: 0, second: 1, scoreA: 3, scoreB: 13 },
    ]);

    page.querySelector<HTMLButtonElement>('#event-tab-teamList')?.click();
    fixture.detectChanges();
    assign(fixture, 0, '2');
    nameTeam(fixture, 0, '');
    expect(page.querySelector('#event-panel-teamList [role="alert"]')?.textContent).toContain(
      'Effacez les scores',
    );
    expect(page.querySelector<HTMLInputElement>('#team-0')?.value).toBe('A');
    expect(page.querySelector('.group-pad .trigger')?.textContent?.trim()).toBe('1');
    playTab.click();
    fixture.detectChanges();
    enter(scoreA, '');
    enter(scoreB, '');
    page.querySelector<HTMLButtonElement>('#event-tab-teamList')?.click();
    fixture.detectChanges();
    assign(fixture, 0, '2');
    expect(await fixture.componentInstance.flush()).toBe(true);
    expect(repository.saveSetup).toHaveBeenLastCalledWith(
      event,
      [{ name: 'A', group: 2 }, ...teams.slice(1)],
      2,
      [],
    );
  });

  it('moves selection and focus between tabs by keyboard', () => {
    const fixture = create();
    const page: HTMLElement = fixture.nativeElement;
    const [teamsTab, groupsTab] = page.querySelectorAll<HTMLButtonElement>('[role="tab"]');
    teamsTab.focus();
    teamsTab.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowRight', bubbles: true }));
    fixture.detectChanges();
    expect(document.activeElement).toBe(groupsTab);
    expect(groupsTab.getAttribute('aria-selected')).toBe('true');
    expect(groupsTab.tabIndex).toBe(0);
    expect(teamsTab.tabIndex).toBe(-1);

    groupsTab.dispatchEvent(new KeyboardEvent('keydown', { key: 'Home', bubbles: true }));
    fixture.detectChanges();
    expect(document.activeElement).toBe(teamsTab);
    expect(teamsTab.getAttribute('aria-selected')).toBe('true');
  });

  it('shows the saved group and lets users cancel or clear the assignment', () => {
    const fixture = create();
    emitSetup({
      revision: 1,
      teams: [
        { name: 'A', group: 2 },
        ...Array.from({ length: 5 }, () => ({ name: '', group: null })),
      ],
    });
    fixture.detectChanges();

    const pad = openGroupPad(fixture, 0);
    const trigger = pad.querySelector<HTMLButtonElement>('.trigger')!;
    expect(trigger.textContent?.trim()).toBe('2');
    expect(trigger.getAttribute('aria-expanded')).toBe('true');
    expect(
      Array.from(pad.querySelectorAll('.key'), (key) => key.getAttribute('aria-label')),
    ).toEqual(['Poule 1', 'Poule 2']);
    expect(pad.querySelector('.key[aria-pressed="true"]')?.textContent?.trim()).toBe('2');

    pad.querySelector<HTMLButtonElement>('.cancel')!.click();
    fixture.detectChanges();
    expect(trigger.textContent?.trim()).toBe('2');
    expect(trigger.getAttribute('aria-expanded')).toBe('false');
    assign(fixture, 0, '');
    expect(trigger.textContent?.trim()).toBe('—');
    expect(trigger.getAttribute('aria-label')).toBe('A — Non affectée');
  });

  it('prevents assigning a fifth team to a full group', () => {
    const fixture = create();
    for (let index = 0; index < 5; index++) nameTeam(fixture, index, `T${index}`);
    for (let index = 0; index < 4; index++) assign(fixture, index, '1');
    const fifth = openGroupPad(fixture, 4);
    expect(fifth.querySelector<HTMLButtonElement>('[aria-label="Poule 1"]')?.disabled).toBe(true);
    expect(fifth.querySelector<HTMLButtonElement>('[aria-label="Poule 2"]')?.disabled).toBe(false);
    fifth.querySelector<HTMLButtonElement>('[aria-label="Poule 1"]')!.click();
    expect(fixture.nativeElement.querySelectorAll('.group')[0].textContent).not.toContain('T4');
  });

  it('preserves a draft on a concurrent update until the user confirms a reload', () => {
    const fixture = create();
    nameTeam(fixture, 0, 'Brouillon');
    emitSetup({
      revision: 1,
      teams: [
        { name: 'Autre', group: 1 },
        ...Array.from({ length: 5 }, () => ({ name: '', group: null })),
      ],
    });
    fixture.detectChanges();
    expect((fixture.nativeElement.querySelector('#team-0') as HTMLInputElement).value).toBe(
      'Brouillon',
    );
    expect(fixture.nativeElement.textContent).toContain('modifiées ailleurs');
    vi.spyOn(globalThis, 'confirm').mockReturnValue(true);
    (fixture.nativeElement.querySelector('.event-detail > button') as HTMLButtonElement).click();
    fixture.detectChanges();
    expect((fixture.nativeElement.querySelector('#team-0') as HTMLInputElement).value).toBe(
      'Autre',
    );
  });

  it('reports a transaction conflict without discarding the draft', async () => {
    vi.mocked(repository.saveSetup).mockRejectedValue(new EventSetupConflictError());
    const fixture = create();
    nameTeam(fixture, 0, 'Brouillon');
    await fixture.componentInstance.flush();
    fixture.detectChanges();
    expect(fixture.nativeElement.textContent).toContain('modifiées ailleurs');
    expect((fixture.nativeElement.querySelector('#team-0') as HTMLInputElement).value).toBe(
      'Brouillon',
    );
  });

  it('preserves a newer remote snapshot that arrives before a save resolves', async () => {
    let finishSave!: (revision: number) => void;
    vi.mocked(repository.saveSetup).mockReturnValue(
      new Promise((resolve) => {
        finishSave = resolve;
      }),
    );
    const fixture = create();
    nameTeam(fixture, 0, 'Local');
    const saving = fixture.componentInstance.flush();
    emitSetup({
      revision: 2,
      teams: [
        { name: 'Plus récent', group: null },
        ...Array.from({ length: 5 }, () => ({ name: '', group: null })),
      ],
    });
    finishSave(1);
    await saving;
    fixture.detectChanges();
    expect((fixture.nativeElement.querySelector('#team-0') as HTMLInputElement).value).toBe(
      'Plus récent',
    );
  });

  it('shows a loading failure without hiding an existing draft', async () => {
    const fixture = create();
    nameTeam(fixture, 0, 'Brouillon');
    emitError(new Error('permission-denied'));
    fixture.detectChanges();
    expect(fixture.nativeElement.textContent).toContain('Impossible de charger les équipes');
    expect((fixture.nativeElement.querySelector('#team-0') as HTMLInputElement).value).toBe(
      'Brouillon',
    );
    expect(await fixture.componentInstance.flush()).toBe(false);
  });

  it('queues edits made during a save and flushes before navigation', async () => {
    let finishSave!: (revision: number) => void;
    vi.mocked(repository.saveSetup)
      .mockReturnValueOnce(
        new Promise((resolve) => {
          finishSave = resolve;
        }),
      )
      .mockResolvedValueOnce(2);
    const fixture = create();
    nameTeam(fixture, 0, 'Premier');
    const saving = fixture.componentInstance.flush();
    nameTeam(fixture, 1, 'Second');
    expect((fixture.nativeElement.querySelector('#team-1') as HTMLInputElement).disabled).toBe(
      false,
    );
    finishSave(1);
    expect(await saving).toBe(true);
    expect(repository.saveSetup).toHaveBeenCalledTimes(2);
    expect(vi.mocked(repository.saveSetup).mock.calls[1][1][1].name).toBe('Second');
    expect(vi.mocked(repository.saveSetup).mock.calls[1][2]).toBe(1);
    fixture.destroy();
  });

  it('keeps later edits when a newer remote revision arrives during a save', async () => {
    let finishSave!: (revision: number) => void;
    vi.mocked(repository.saveSetup).mockReturnValue(
      new Promise((resolve) => {
        finishSave = resolve;
      }),
    );
    const fixture = create();
    nameTeam(fixture, 0, 'Premier');
    const saving = fixture.componentInstance.flush();
    nameTeam(fixture, 1, 'Brouillon');
    emitSetup({
      revision: 2,
      teams: [
        { name: 'Autre', group: null },
        ...Array.from({ length: 5 }, () => ({ name: '', group: null })),
      ],
    });
    finishSave(1);
    expect(await saving).toBe(false);
    fixture.detectChanges();
    expect((fixture.nativeElement.querySelector('#team-1') as HTMLInputElement).value).toBe(
      'Brouillon',
    );
    expect(fixture.nativeElement.textContent).toContain('modifiées ailleurs');
    expect(repository.saveSetup).toHaveBeenCalledOnce();
    fixture.destroy();
  });

  it('warns before unloading a page with unsaved edits', () => {
    const fixture = create();
    nameTeam(fixture, 0, 'Brouillon');
    const event = new Event('beforeunload', { cancelable: true });
    window.dispatchEvent(event);
    expect(event.defaultPrevented).toBe(true);
    fixture.destroy();
  });

  it('keeps unsaved input visible after an automatic save failure and retries', async () => {
    vi.mocked(repository.saveSetup)
      .mockRejectedValueOnce(new Error('offline'))
      .mockResolvedValueOnce(1);
    const fixture = create();
    nameTeam(fixture, 0, 'Brouillon');
    expect(await fixture.componentInstance.flush()).toBe(false);
    fixture.detectChanges();
    expect(fixture.nativeElement.textContent).toContain('Impossible d’enregistrer');
    expect((fixture.nativeElement.querySelector('#team-0') as HTMLInputElement).value).toBe(
      'Brouillon',
    );
    (fixture.nativeElement.querySelector('.event-detail > button') as HTMLButtonElement).click();
    await fixture.whenStable();
    expect(repository.saveSetup).toHaveBeenCalledTimes(2);
    fixture.destroy();
  });

  it('does not let an earlier event save interfere after switching events', async () => {
    let finishOldSave!: (revision: number) => void;
    vi.mocked(repository.saveSetup)
      .mockReturnValueOnce(
        new Promise((resolve) => {
          finishOldSave = resolve;
        }),
      )
      .mockResolvedValueOnce(1);
    const fixture = create();
    nameTeam(fixture, 0, 'Ancien');
    const oldSave = fixture.componentInstance.flush();

    const nextEvent = { id: 'event-2', name: 'Autre', teamCount: 6 };
    fixture.componentRef.setInput('event', nextEvent);
    fixture.detectChanges();
    nameTeam(fixture, 0, 'Nouveau');
    expect(await fixture.componentInstance.flush()).toBe(true);
    finishOldSave(1);
    expect(await oldSave).toBe(false);
    expect(repository.saveSetup).toHaveBeenCalledTimes(2);
    expect(vi.mocked(repository.saveSetup).mock.calls[1][0]).toEqual(nextEvent);
    expect((fixture.nativeElement.querySelector('#team-0') as HTMLInputElement).value).toBe(
      'Nouveau',
    );
    fixture.destroy();
  });
});
