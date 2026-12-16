import { TestBed } from '@angular/core/testing';
import { vi } from 'vitest';
import { TOURNAMENT_EVENTS_REPOSITORY } from './tournament-events.repository';
import type { EventMatchScore, EventTeam, EventTeamSetup } from '../tournament/event-teams';
import { EventTeamsStore } from './event-teams.store';

describe('event teams store finals', () => {
  function connectStore(teamCount = 4) {
    const event = { id: 'event-1', name: 'Tournoi', teamCount };
    const teams: EventTeam[] = Array.from({ length: teamCount }, (_, index) => ({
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
    return { store, repository, event, teams, scores, disconnect: store.connect(event) };
  }

  it('freezes finals on score entry and preserves them when pool scores change', async () => {
    const { store, repository, event, teams, scores, disconnect } = connectStore();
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

  it('does not freeze or save brackets for invalid scores or matches', () => {
    const { store, repository, disconnect } = connectStore();
    try {
      expect(store.setFinalScore(0, 1, 13, 13)).toBe(false);
      expect(store.setFinalScore(0, 1, 14, 4)).toBe(false);
      expect(store.setFinalScore(0, 1, 9, null)).toBe(false);
      expect(store.setFinalScore(0, 99, 13, 4)).toBe(false);
      expect(store.setFinalScore(0, 1, null, null)).toBe(true);
      expect(store.finalBrackets()).toBeNull();
      expect(store.dirty()).toBe(false);
      expect(repository.saveSetup).not.toHaveBeenCalled();
    } finally {
      disconnect();
    }
  });

  it('clears only scores that depend on a changed winner', () => {
    const { store, disconnect } = connectStore(16);
    try {
      for (const match of [1, 2, 3, 4, 5, 6, 7]) {
        expect(store.setFinalScore(0, match, 13, 3)).toBe(true);
      }
      expect(store.setFinalScore(1, 1, 13, 3)).toBe(true);

      expect(store.hasDependentFinalScores(0, 1, 13, 4)).toBe(false);
      expect(store.setFinalScore(0, 1, 13, 4)).toBe(true);
      expect(store.finalScores()).toHaveLength(8);

      expect(store.hasDependentFinalScores(0, 1, 4, 13)).toBe(true);
      expect(store.setFinalScore(0, 1, 4, 13)).toBe(true);
      expect(
        store
          .finalScores()
          .map(({ bracket, match }) => `${bracket}:${match}`)
          .sort(),
      ).toEqual(['0:1', '0:2', '0:3', '0:4', '0:6', '1:1']);
    } finally {
      disconnect();
    }
  });

  it('acknowledges only the final scores sent in each save', async () => {
    const { store, repository, event, teams, scores, disconnect } = connectStore();
    let completeFirstSave!: (revision: number) => void;
    let firstAcknowledged: EventTeamSetup | null = null;
    repository.saveSetup
      .mockReturnValueOnce(
        new Promise((resolve) => {
          completeFirstSave = resolve;
        }),
      )
      .mockImplementationOnce(async () => {
        firstAcknowledged = store['serverSetup']();
        return 3;
      });
    try {
      expect(store.setFinalScore(0, 1, 13, 3)).toBe(true);
      const saving = store.flush();
      expect(store.setFinalScore(0, 1, 13, 4)).toBe(true);
      completeFirstSave(2);
      expect(await saving).toBe(true);

      const brackets = store.finalBrackets();
      const original = [{ bracket: 0, match: 1, scoreA: 13, scoreB: 3 }];
      const updated = [{ bracket: 0, match: 1, scoreA: 13, scoreB: 4 }];
      expect(repository.saveSetup).toHaveBeenNthCalledWith(
        1,
        event,
        teams,
        1,
        scores,
        brackets,
        original,
      );
      expect(firstAcknowledged).toMatchObject({ revision: 2, finalScores: original });
      expect(repository.saveSetup).toHaveBeenNthCalledWith(
        2,
        event,
        teams,
        2,
        scores,
        brackets,
        updated,
      );
      expect(store.dirty()).toBe(false);
    } finally {
      disconnect();
    }
  });
});
