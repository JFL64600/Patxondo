import { InjectionToken } from '@angular/core';
import type { EventMatchScore, EventTeam, EventTeamSetup } from '../tournament/event-teams';
import type { FinalBracket, FinalBracketScore } from '../tournament/final-brackets';

export interface TournamentEvent {
  readonly id: string;
  readonly name: string;
  readonly teamCount: number;
}

export interface NewTournamentEvent {
  readonly name: string;
  readonly teamCount: number;
}

export class DuplicateTournamentEventError extends Error {
  constructor() {
    super('An event with this name already exists.');
    this.name = 'DuplicateTournamentEventError';
  }
}

export class EventSetupConflictError extends Error {
  constructor() {
    super('The event setup was changed by another user.');
    this.name = 'EventSetupConflictError';
  }
}

export interface TournamentEventsRepository {
  watchEvents(
    onEvents: (events: readonly TournamentEvent[]) => void,
    onError: (error: unknown) => void,
  ): () => void;
  createEvent(event: NewTournamentEvent): Promise<TournamentEvent>;
  deleteEvent(id: string): Promise<void>;
  watchSetup(
    event: TournamentEvent,
    onSetup: (setup: EventTeamSetup | null) => void,
    onError: (error: unknown) => void,
  ): () => void;
  saveSetup(
    event: TournamentEvent,
    teams: readonly EventTeam[],
    revision: number,
    scores?: readonly EventMatchScore[],
    finalBrackets?: readonly FinalBracket[],
    finalScores?: readonly FinalBracketScore[],
  ): Promise<number>;
}

export const TOURNAMENT_EVENTS_REPOSITORY = new InjectionToken<TournamentEventsRepository>(
  'TOURNAMENT_EVENTS_REPOSITORY',
);
