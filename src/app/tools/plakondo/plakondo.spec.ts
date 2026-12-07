import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { afterEach, vi } from 'vitest';
import { LanguageService } from '../../core/preferences/language.service';
import {
  DuplicateTournamentEventError,
  TOURNAMENT_EVENTS_REPOSITORY,
  type TournamentEvent,
  type TournamentEventsRepository,
} from './core/data/tournament-events.repository';
import { TournamentEventsStore } from './core/data/tournament-events.store';
import { Plakondo } from './plakondo';

describe('Plakondo', () => {
  let repository: TournamentEventsRepository;
  let emitEvents: (events: readonly TournamentEvent[]) => void;
  let emitError: (error: unknown) => void;
  const stopWatching = vi.fn();

  afterEach(() => {
    vi.restoreAllMocks();
    localStorage.removeItem('patxondo.language');
    document.documentElement.lang = 'fr';
  });

  beforeEach(async () => {
    stopWatching.mockClear();
    repository = {
      watchEvents: vi.fn((onEvents, onError) => {
        emitEvents = onEvents;
        emitError = onError;
        return stopWatching;
      }),
      createEvent: vi.fn(async (event) => ({ id: 'event-1', ...event })),
      deleteEvent: vi.fn(async () => {}),
      watchSetup: vi.fn(),
      saveSetup: vi.fn(),
    };

    TestBed.overrideComponent(Plakondo, {
      set: {
        providers: [
          TournamentEventsStore,
          { provide: TOURNAMENT_EVENTS_REPOSITORY, useValue: repository },
        ],
      },
    });

    await TestBed.configureTestingModule({
      imports: [Plakondo],
      providers: [provideRouter([])],
    }).compileComponents();
  });

  it('creates an event from its name and team count', async () => {
    const fixture = TestBed.createComponent(Plakondo);
    fixture.detectChanges();
    emitEvents([]);
    fixture.detectChanges();
    (fixture.nativeElement.querySelector('.primary-button') as HTMLButtonElement).click();
    fixture.detectChanges();

    const nameInput = fixture.nativeElement.querySelector('#event-name') as HTMLInputElement;
    nameInput.value = ' Tournoi d’été ';
    nameInput.dispatchEvent(new Event('input'));

    const countInput = fixture.nativeElement.querySelector('#team-count') as HTMLInputElement;
    countInput.value = '12';
    countInput.dispatchEvent(new Event('input'));
    fixture.detectChanges();

    const form = fixture.nativeElement.querySelector('form') as HTMLFormElement;
    form.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
    await fixture.whenStable();
    fixture.detectChanges();

    expect(repository.createEvent).toHaveBeenCalledWith({
      name: 'Tournoi d’été',
      teamCount: 12,
    });
    expect(fixture.nativeElement.querySelector('form')).toBeNull();
    fixture.destroy();
    expect(stopWatching).toHaveBeenCalledOnce();
  });

  it('filters event cards by name and links to event details', () => {
    const fixture = TestBed.createComponent(Plakondo);
    fixture.detectChanges();
    emitEvents([
      { id: 'event-1', name: 'Tournoi d’été', teamCount: 12 },
      { id: 'event-2', name: 'Hiver', teamCount: 4 },
    ]);
    fixture.detectChanges();

    const search = fixture.nativeElement.querySelector('input[type=search]') as HTMLInputElement;
    search.value = 'ÉTÉ';
    search.dispatchEvent(new Event('input'));
    fixture.detectChanges();

    const links = fixture.nativeElement.querySelectorAll(
      '.event-link',
    ) as NodeListOf<HTMLAnchorElement>;
    expect(links).toHaveLength(1);
    expect(links[0].textContent).toContain('12 équipes');
    expect(links[0].getAttribute('href')).toBe('/plakondo/events/event-1');
  });

  it('prevents invalid input and keeps the form open after a failed save', async () => {
    vi.mocked(repository.createEvent).mockRejectedValue(new Error('permission-denied'));
    const fixture = TestBed.createComponent(Plakondo);
    fixture.detectChanges();
    emitEvents([]);
    fixture.detectChanges();
    (fixture.nativeElement.querySelector('.primary-button') as HTMLButtonElement).click();
    fixture.detectChanges();

    const nameInput = fixture.nativeElement.querySelector('#event-name') as HTMLInputElement;
    const countInput = fixture.nativeElement.querySelector('#team-count') as HTMLInputElement;
    const submit = fixture.nativeElement.querySelector('button[type=submit]') as HTMLButtonElement;
    nameInput.value = 'Test';
    nameInput.dispatchEvent(new Event('input'));
    countInput.value = '2.5';
    countInput.dispatchEvent(new Event('input'));
    fixture.detectChanges();
    expect(submit.disabled).toBe(true);

    countInput.value = '4';
    countInput.dispatchEvent(new Event('input'));
    fixture.detectChanges();
    countInput.value = '65';
    countInput.dispatchEvent(new Event('input'));
    fixture.detectChanges();
    expect(countInput.max).toBe('64');
    expect(submit.disabled).toBe(true);

    countInput.value = '4';
    countInput.dispatchEvent(new Event('input'));
    fixture.detectChanges();
    (fixture.nativeElement.querySelector('form') as HTMLFormElement).dispatchEvent(
      new Event('submit', { bubbles: true, cancelable: true }),
    );
    await fixture.whenStable();
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('[role=alert]')?.textContent).toContain(
      'Impossible de créer',
    );
    expect(fixture.nativeElement.querySelector('#event-name')).not.toBeNull();
    expect(nameInput.value).toBe('Test');
  });

  it('reports a subscription failure instead of an empty list', () => {
    const fixture = TestBed.createComponent(Plakondo);
    fixture.detectChanges();
    emitError(new Error('permission-denied'));
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('[role=alert]')?.textContent).toContain(
      'Impossible de charger',
    );
  });

  it('explains that an event name is already in use', async () => {
    vi.mocked(repository.createEvent).mockRejectedValue(new DuplicateTournamentEventError());
    const fixture = TestBed.createComponent(Plakondo);
    fixture.detectChanges();
    emitEvents([]);
    fixture.detectChanges();
    (fixture.nativeElement.querySelector('.primary-button') as HTMLButtonElement).click();
    fixture.detectChanges();

    const nameInput = fixture.nativeElement.querySelector('#event-name') as HTMLInputElement;
    const countInput = fixture.nativeElement.querySelector('#team-count') as HTMLInputElement;
    nameInput.value = 'Tournoi';
    nameInput.dispatchEvent(new Event('input'));
    countInput.value = '4';
    countInput.dispatchEvent(new Event('input'));
    fixture.detectChanges();
    (fixture.nativeElement.querySelector('form') as HTMLFormElement).dispatchEvent(
      new Event('submit', { bubbles: true, cancelable: true }),
    );
    await fixture.whenStable();
    fixture.detectChanges();

    expect(fixture.nativeElement.querySelector('[role=alert]')?.textContent).toContain(
      'Un événement porte déjà ce nom.',
    );
    expect(fixture.nativeElement.querySelector('#event-name')).not.toBeNull();
  });

  it('only removes an event after confirmation', async () => {
    const confirm = vi.spyOn(globalThis, 'confirm').mockReturnValue(false);
    const fixture = TestBed.createComponent(Plakondo);
    fixture.detectChanges();
    emitEvents([{ id: 'event-1', name: 'Tournoi', teamCount: 4 }]);
    fixture.detectChanges();

    const button = fixture.nativeElement.querySelector(
      'button[aria-label="Supprimer Tournoi"]',
    ) as HTMLButtonElement;
    button.click();
    expect(confirm).toHaveBeenCalledWith('Supprimer l’événement « Tournoi » ?');
    expect(repository.deleteEvent).not.toHaveBeenCalled();

    confirm.mockReturnValue(true);
    button.click();
    await fixture.whenStable();
    expect(repository.deleteEvent).toHaveBeenCalledWith('event-1');
  });

  it('shows an error when deleting an event fails', async () => {
    vi.spyOn(globalThis, 'confirm').mockReturnValue(true);
    vi.mocked(repository.deleteEvent).mockRejectedValue(new Error('permission-denied'));
    const fixture = TestBed.createComponent(Plakondo);
    fixture.detectChanges();
    emitEvents([{ id: 'event-1', name: 'Tournoi', teamCount: 4 }]);
    fixture.detectChanges();

    (fixture.nativeElement.querySelector('.delete-button') as HTMLButtonElement).click();
    await fixture.whenStable();
    fixture.detectChanges();

    expect(fixture.nativeElement.querySelector('[role=alert]')?.textContent).toContain(
      'Impossible de supprimer',
    );
    expect(fixture.nativeElement.querySelector('.event-link')?.textContent).toContain('Tournoi');
  });

  it('updates the list, form, accessible actions and errors when the language changes', () => {
    const fixture = TestBed.createComponent(Plakondo);
    fixture.detectChanges();
    emitEvents([{ id: 'event-1', name: 'Tournoi', teamCount: 4 }]);
    fixture.detectChanges();
    (fixture.nativeElement.querySelector('.primary-button') as HTMLButtonElement).click();
    fixture.detectChanges();

    TestBed.inject(LanguageService).setLanguage('eu');
    fixture.detectChanges();

    expect(fixture.nativeElement.querySelector('h1')?.textContent).toBe('Ekitaldiak');
    expect(fixture.nativeElement.querySelector('label[for=event-name]')?.textContent).toBe(
      'Ekitaldiaren izena',
    );
    expect(fixture.nativeElement.querySelector('label[for=team-count]')?.textContent).toBe(
      'Talde kopurua',
    );
    expect(fixture.nativeElement.querySelector('.event-link')?.textContent).toContain('4 talde');
    expect(
      fixture.nativeElement.querySelector('button[aria-label="Ezabatu Tournoi"]'),
    ).not.toBeNull();

    emitError(new Error('permission-denied'));
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('[role=alert]')?.textContent).toContain(
      'Ezin dira ekitaldiak kargatu',
    );
  });
});
