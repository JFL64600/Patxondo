import {
  addEventTeam,
  createEmptyTeams,
  createEventGroups,
  removeEventTeam,
  validateEventTeams,
  withEventMatchScores,
} from './event-teams';
import { createRoundRobinMatches } from './tournament';

describe('event teams and groups', () => {
  it('creates two groups with four empty places for six teams', () => {
    const teams = createEmptyTeams(6);
    expect(teams).toHaveLength(6);
    expect(createEventGroups(teams, 6)).toEqual([
      { number: 1, slots: [null, null, null, null] },
      { number: 2, slots: [null, null, null, null] },
    ]);
  });

  it('keeps teams unassigned until placed and rejects an overfilled group', () => {
    const teams = Array.from({ length: 6 }, (_, index) => ({
      name: `Équipe ${index + 1}`,
      group: index < 4 ? 1 : null,
    }));
    expect(createEventGroups(teams, 6)[0].slots).toEqual([
      'Équipe 1',
      'Équipe 2',
      'Équipe 3',
      'Équipe 4',
    ]);
    expect(() =>
      validateEventTeams(
        teams.map((team, index) => (index === 4 ? { ...team, group: 1 } : team)),
        6,
      ),
    ).toThrow();
    expect(() => validateEventTeams([{ name: '', group: 1 }], 1)).toThrow();
    expect(() => validateEventTeams([{ name: 'Test', group: 2 }], 1)).toThrow();
  });

  it('adds an empty team place at the end and stops at 64 teams', () => {
    expect(addEventTeam([{ name: 'A', group: 1 }])).toEqual([
      { name: 'A', group: 1 },
      { name: '', group: null },
    ]);
    expect(() => addEventTeam(createEmptyTeams(64))).toThrow(RangeError);
  });

  it('removes a team, cancels its scores and renumbers the remaining ones', () => {
    const teams = ['A', 'B', 'C', 'D'].map((name) => ({ name, group: 1 }));
    const scores = [
      { first: 0, second: 1, scoreA: 13, scoreB: 2 },
      { first: 1, second: 2, scoreA: 5, scoreB: 13 },
      { first: 2, second: 3, scoreA: 13, scoreB: 9 },
    ];

    expect(removeEventTeam(teams, scores, 1)).toEqual({
      teams: [
        { name: 'A', group: 1 },
        { name: 'C', group: 1 },
        { name: 'D', group: 1 },
      ],
      scores: [{ first: 1, second: 2, scoreA: 13, scoreB: 9 }],
    });
  });

  it('unassigns teams of a pool that disappears and cancels their scores', () => {
    const teams = [
      ...['A', 'B', 'C', 'D'].map((name) => ({ name, group: 1 })),
      { name: 'E', group: 2 },
      { name: 'F', group: null },
    ];
    const result = removeEventTeam(teams, [], 0);
    expect(result.teams).toHaveLength(5);
    expect(createEventGroups(result.teams, 5)).toHaveLength(2);

    const shrunk = removeEventTeam(result.teams, [], 4);
    expect(shrunk.teams).toEqual([
      { name: 'B', group: 1 },
      { name: 'C', group: 1 },
      { name: 'D', group: 1 },
      { name: 'E', group: null },
    ]);
    expect(createEventGroups(shrunk.teams, 4)).toHaveLength(1);
  });

  it('keeps at least two teams', () => {
    expect(() => removeEventTeam(createEmptyTeams(2), [], 0)).toThrow(RangeError);
  });

  it('applies saved scores to their matches and leaves unscored matches empty', () => {
    const teams = [
      { id: '2', name: 'A' },
      { id: '5', name: 'B' },
      { id: '8', name: 'C' },
    ];
    const matches = createRoundRobinMatches(teams);

    expect(withEventMatchScores(matches, [{ first: 2, second: 5, scoreA: 13, scoreB: 7 }])).toEqual(
      [
        { id: 'match-1', teamAId: '2', teamBId: '5', scoreA: 13, scoreB: 7 },
        { id: 'match-2', teamAId: '2', teamBId: '8', scoreA: null, scoreB: null },
        { id: 'match-3', teamAId: '5', teamBId: '8', scoreA: null, scoreB: null },
      ],
    );
  });
});
