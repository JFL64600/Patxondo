import { Component } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { vi } from 'vitest';
import { LanguageService } from '../../core/preferences/language.service';
import { PageTitleService } from '../../core/navigation/page-title.service';
import {
  TOURNAMENT_EVENTS_REPOSITORY,
  type TournamentEvent,
  type TournamentEventsRepository,
} from './core/data/tournament-events.repository';
import { TournamentEventsStore } from './core/data/tournament-events.store';
import { EventDetail } from './event-detail';

@Component({ template: '' })
class EventListStub {}

describe('event details', () => {
  let emitEvents: (events: readonly TournamentEvent[]) => void;
  let emitError: (error: unknown) => void;
  let repository: TournamentEventsRepository;

  afterEach(() => {
    localStorage.removeItem('patxondo.language');
    document.documentElement.lang = 'fr';
  });

  beforeEach(() => {
    repository = {
      watchEvents: vi.fn((onEvents, onError) => {
        emitEvents = onEvents;
        emitError = onError;
        return () => {};
      }),
      createEvent: vi.fn(),
      deleteEvent: vi.fn(),
      watchSetup: vi.fn((_event, onSetup) => {
        onSetup(null);
        return () => {};
      }),
      saveSetup: vi.fn(),
    };

    TestBed.overrideComponent(EventDetail, {
      set: {
        providers: [
          TournamentEventsStore,
          { provide: TOURNAMENT_EVENTS_REPOSITORY, useValue: repository },
        ],
      },
    });
    TestBed.configureTestingModule({
      providers: [
        provideRouter([
          {
            path: 'plakondo/events/:id',
            component: EventDetail,
            canDeactivate: [(page: EventDetail) => page.canLeave()],
          },
          { path: 'plakondo', component: EventListStub },
        ]),
      ],
    });
  });

  it('puts the event name in the shared header and removes the old details', async () => {
    const harness = await RouterTestingHarness.create();
    await harness.navigateByUrl('/plakondo/events/event-1', EventDetail);
    emitEvents([{ id: 'event-1', name: 'Tournoi', teamCount: 12 }]);
    harness.detectChanges();

    expect(TestBed.inject(PageTitleService).title()).toBe('Tournoi');
    expect(harness.routeNativeElement?.querySelector('h1')).toBeNull();
    expect(harness.routeNativeElement?.textContent).not.toContain('Nombre d’équipes : 12');
    expect(harness.routeNativeElement?.querySelector('.share-link')).toBeNull();
    expect(harness.routeNativeElement?.querySelector('.back-link')).toBeNull();
  });

  it('places the tab bar above the frame containing the tab panels', async () => {
    const harness = await RouterTestingHarness.create();
    await harness.navigateByUrl('/plakondo/events/event-1', EventDetail);
    emitEvents([{ id: 'event-1', name: 'Tournoi', teamCount: 6 }]);
    harness.detectChanges();

    const tabBar = harness.routeNativeElement?.querySelector('app-event-tabs');
    expect(tabBar?.querySelector('[role="tablist"]')).not.toBeNull();
    const frame = tabBar?.nextElementSibling;
    expect(frame?.matches('.event-detail')).toBe(true);
    expect(frame?.querySelectorAll('[role="tabpanel"]')).toHaveLength(4);
  });

  it('distinguishes a missing event from a connection failure', async () => {
    const harness = await RouterTestingHarness.create();
    await harness.navigateByUrl('/plakondo/events/event-1', EventDetail);
    emitEvents([]);
    harness.detectChanges();
    expect(harness.routeNativeElement?.querySelector('[role=alert]')?.textContent).toContain(
      'Événement introuvable',
    );

    emitError(new Error('permission-denied'));
    harness.detectChanges();
    expect(harness.routeNativeElement?.querySelector('[role=alert]')?.textContent).toContain(
      'Impossible de charger',
    );
  });

  it('updates the event details when switching to Basque', async () => {
    const harness = await RouterTestingHarness.create();
    await harness.navigateByUrl('/plakondo/events/event-1', EventDetail);
    emitEvents([{ id: 'event-1', name: 'Tournoi', teamCount: 12 }]);
    TestBed.inject(LanguageService).setLanguage('eu');
    harness.detectChanges();

    expect(harness.routeNativeElement?.textContent).toContain('Taldeak');
  });

  it('waits for autosave and asks before leaving if saving fails', async () => {
    vi.mocked(repository.saveSetup).mockRejectedValue(new Error('offline'));
    const confirm = vi.spyOn(globalThis, 'confirm').mockReturnValue(false);
    const harness = await RouterTestingHarness.create();
    await harness.navigateByUrl('/plakondo/events/event-1', EventDetail);
    emitEvents([{ id: 'event-1', name: 'Tournoi', teamCount: 6 }]);
    harness.detectChanges();
    const input = harness.routeNativeElement?.querySelector('#team-0') as HTMLInputElement;
    input.value = 'Équipe A';
    input.dispatchEvent(new Event('input'));
    harness.detectChanges();

    await harness.navigateByUrl('/plakondo');
    expect(repository.saveSetup).toHaveBeenCalledOnce();
    expect(confirm).toHaveBeenCalledOnce();
    expect(TestBed.inject(PageTitleService).title()).toBe('Tournoi');
    confirm.mockReturnValue(true);
    await harness.navigateByUrl('/plakondo', EventListStub);
    expect(TestBed.inject(PageTitleService).title()).toBeNull();
    confirm.mockRestore();
  });
});
