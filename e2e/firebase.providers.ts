import type { Provider } from '@angular/core';
import {
  EventSetupConflictError,
  TOURNAMENT_EVENTS_REPOSITORY,
  type TournamentEventsRepository,
} from '../src/app/tools/plakondo/core/data/tournament-events.repository';
import type { EventTeamSetup } from '../src/app/tools/plakondo/core/tournament/event-teams';

const event = { id: 'mobile-finals', name: 'Tournoi mobile', teamCount: 14 };
const teams = Array.from({ length: event.teamCount }, (_, index) => ({
  name: `Équipe ${index + 1}`,
  group: Math.floor(index / 4) + 1,
}));
const initialSetup: EventTeamSetup = {
  revision: 1,
  teams,
  scores: teams.flatMap((team, first) =>
    teams.flatMap((opponent, second) =>
      first < second && team.group === opponent.group
        ? [{ first, second, scoreA: 13, scoreB: 3 }]
        : [],
    ),
  ),
};

function loadSetup(key: string): EventTeamSetup {
  const saved = localStorage.getItem(key);
  return saved === null ? initialSetup : JSON.parse(saved);
}

const repository: TournamentEventsRepository = {
  watchEvents(onEvents) {
    onEvents([event]);
    return () => {};
  },
  async createEvent() {
    throw new Error('Creating events is not supported by the mobile test fixture.');
  },
  async deleteEvent() {
    throw new Error('Deleting events is not supported by the mobile test fixture.');
  },
  watchSetup(item, onSetup, onError) {
    try {
      onSetup(loadSetup(item.id));
    } catch (error) {
      onError(error);
    }
    return () => {};
  },
  async saveSetup(item, teams, revision, scores, finalBrackets, finalScores) {
    if (loadSetup(item.id).revision !== revision) throw new EventSetupConflictError();
    const next: EventTeamSetup = {
      revision: revision + 1,
      teams,
      scores,
      finalBrackets,
      finalScores,
    };
    localStorage.setItem(item.id, JSON.stringify(next));
    return next.revision;
  },
};

export const firebaseProviders: Provider[] = [
  { provide: TOURNAMENT_EVENTS_REPOSITORY, useValue: repository },
];
