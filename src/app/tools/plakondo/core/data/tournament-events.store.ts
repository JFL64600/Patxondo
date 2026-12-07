import { DestroyRef, Injectable, computed, inject, signal } from '@angular/core';
import { LanguageService } from '../../../../core/preferences/language.service';
import { PLAKONDO_TEXT } from '../../plakondo-text';
import { isValidEventName, isSupportedTeamCount } from '../tournament/event-validation';
import {
  DuplicateTournamentEventError,
  TOURNAMENT_EVENTS_REPOSITORY,
  type TournamentEvent,
} from './tournament-events.repository';

type EventError = 'loadError' | 'invalidEvent' | 'duplicateEvent' | 'createError' | 'deleteError';

@Injectable()
export class TournamentEventsStore {
  private readonly repository = inject(TOURNAMENT_EVENTS_REPOSITORY);
  private readonly language = inject(LanguageService);
  readonly events = signal<readonly TournamentEvent[]>([]);
  readonly loading = signal(true);
  private readonly loadError = signal<EventError | null>(null);
  private readonly saveError = signal<EventError | null>(null);
  readonly error = computed(() => {
    const error = this.saveError() ?? this.loadError();
    return error ? PLAKONDO_TEXT[this.language.language()][error] : null;
  });

  constructor() {
    const stopWatching = this.repository.watchEvents(
      (events) => {
        this.events.set(events);
        this.loading.set(false);
        this.loadError.set(null);
      },
      () => {
        this.loading.set(false);
        this.loadError.set('loadError');
      },
    );
    inject(DestroyRef).onDestroy(stopWatching);
  }

  clearSaveError(): void {
    this.saveError.set(null);
  }

  async create(name: string, teamCount: number): Promise<TournamentEvent | null> {
    const normalizedName = name.trim();
    if (!isValidEventName(normalizedName) || !isSupportedTeamCount(teamCount)) {
      this.saveError.set('invalidEvent');
      return null;
    }

    this.saveError.set(null);
    try {
      return await this.repository.createEvent({ name: normalizedName, teamCount });
    } catch (error) {
      this.saveError.set(
        error instanceof DuplicateTournamentEventError ? 'duplicateEvent' : 'createError',
      );
      return null;
    }
  }

  async remove(id: string): Promise<void> {
    this.saveError.set(null);
    try {
      await this.repository.deleteEvent(id);
    } catch {
      this.saveError.set('deleteError');
    }
  }
}
