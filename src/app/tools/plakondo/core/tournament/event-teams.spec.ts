import { createEmptyTeams, createEventGroups, validateEventTeams } from './event-teams';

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
});
