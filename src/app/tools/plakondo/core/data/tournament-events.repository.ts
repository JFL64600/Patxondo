import { InjectionToken } from '@angular/core';

export interface TournamentEvent {
  readonly id: string;
  readonly name: string;
}

export interface NewTournamentEvent {
  readonly name: string;
}

export interface TournamentEventsRepository {
  watchEvents(
    onEvents: (events: readonly TournamentEvent[]) => void,
    onError: (error: unknown) => void,
  ): () => void;
  createEvent(event: NewTournamentEvent): Promise<TournamentEvent>;
}

export const TOURNAMENT_EVENTS_REPOSITORY = new InjectionToken<TournamentEventsRepository>(
  'TOURNAMENT_EVENTS_REPOSITORY',
);
