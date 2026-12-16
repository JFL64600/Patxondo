import { TestBed } from '@angular/core/testing';
import { vi } from 'vitest';
import { TOURNAMENT_EVENTS_REPOSITORY } from './tournament-events.repository';
import type { EventMatchScore, EventTeam, EventTeamSetup } from '../tournament/event-teams';
import { EventTeamsStore } from './event-teams.store';

describe('event teams store finals', () => {
  it('freezes finals on score entry and preserves them when pool scores change', async () => {
    const event = { id: 'event-1', name: 'Tournoi', teamCount: 4 };
    const teams: EventTeam[] = Array.from({ length: 4 }, (_, index) => ({
      name: `Team ${index + 1}`,
      group: 1,
    }));
    const scores: EventMatchScore[] = teams.flatMap((_, first) =>
      teams.flatMap((__, second) =>
        first < second ? [{ first, second, scoreA: 13, scoreB: 3 }] : [],
      ),
    );
    const initial: EventTeamSetup = { revision: 1, teams, scores };
    const repository = {
      watchSetup: (_event: typeof event, onSetup: (setup: EventTeamSetup) => void) => {
        onSetup(initial);
        return () => {};
      },
      saveSetup: vi.fn(
        async (_event: typeof event, _teams: readonly EventTeam[], revision: number) =>
          revision + 1,
      ),
    };
    TestBed.configureTestingModule({
      providers: [EventTeamsStore, { provide: TOURNAMENT_EVENTS_REPOSITORY, useValue: repository }],
    });
    const store = TestBed.inject(EventTeamsStore);
    const disconnect = store.connect(event);
    try {
      expect(store.freezeFinalBrackets()).toBe(true);
      const frozen = store.finalBrackets();
      expect(frozen).not.toBeNull();
      expect(store.setName(0, 'Renamed')).toBe(false);
      expect(store.setGroup(0, 2)).toBe(false);
      expect(store.setFinalScore(0, 1, 13, 3)).toBe(true);
      expect(await store.flush()).toBe(true);
      expect(repository.saveSetup).toHaveBeenLastCalledWith(event, teams, 1, scores, frozen, [
        { bracket: 0, match: 1, scoreA: 13, scoreB: 3 },
      ]);

      expect(store.setScore({ first: 0, second: 1, scoreA: 3, scoreB: 13 })).toBe(true);
      expect(await store.flush()).toBe(true);
      expect(store.finalBrackets()).toEqual(frozen);
      expect(repository.saveSetup).toHaveBeenLastCalledWith(
        event,
        teams,
        2,
        expect.arrayContaining([{ first: 0, second: 1, scoreA: 3, scoreB: 13 }]),
        frozen,
        [{ bracket: 0, match: 1, scoreA: 13, scoreB: 3 }],
      );
    } finally {
      disconnect();
    }
  });
});
