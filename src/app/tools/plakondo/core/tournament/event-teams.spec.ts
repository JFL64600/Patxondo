import {
  createEmptyTeams,
  createEventGroups,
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
