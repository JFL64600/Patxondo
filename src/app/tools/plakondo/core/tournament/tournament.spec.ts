import {
  calculateStandings,
  createGroupMatches,
  evaluateMatchScore,
  type Match,
  type Team,
} from './tournament';

const teams: readonly Team[] = [
  { id: 'a', name: 'Aviron' },
  { id: 'b', name: 'Biarritz' },
  { id: 'c', name: 'Cambo' },
  { id: 'd', name: 'Dax' },
];

describe('tournament rules', () => {
  it('creates exactly one match for every pair in a four-team group', () => {
    const matches = createGroupMatches(teams);
    const pairs = matches.map(({ teamAId, teamBId }) => [teamAId, teamBId].sort().join(':'));

    expect(matches).toHaveLength(6);
    expect(new Set(pairs).size).toBe(6);
    expect(matches.every(({ scoreA, scoreB }) => scoreA === null && scoreB === null)).toBe(true);
  });

  it('rejects groups that do not have four distinct teams', () => {
    expect(() => createGroupMatches(teams.slice(0, 3))).toThrow(RangeError);
    expect(() => createGroupMatches([...teams.slice(0, 3), teams[0]])).toThrow(RangeError);
    expect(() => calculateStandings(teams.slice(0, 3), [])).toThrow(RangeError);
  });

  it('rejects invalid scores and draws, and awards a bonus only to a winner on 13', () => {
    expect(evaluateMatchScore(13, 12)).toEqual({ valid: true, winner: 'teamA', bonus: true });
    expect(evaluateMatchScore(12, 13)).toEqual({ valid: true, winner: 'teamB', bonus: true });
    expect(evaluateMatchScore(12, 11)).toEqual({ valid: true, winner: 'teamA', bonus: false });
    expect(evaluateMatchScore(13, 13)).toEqual({
      valid: false,
      reason: 'draw-not-allowed',
    });
    expect(evaluateMatchScore(14, 8)).toEqual({
      valid: false,
      reason: 'score-out-of-range',
    });
    expect(evaluateMatchScore(4.5, 3)).toEqual({
      valid: false,
      reason: 'score-not-integer',
    });
  });

  it('ranks by wins, bonus, points conceded on wins, then total points', () => {
    const scores: Record<string, readonly [number, number]> = {
      'a:b': [5, 9],
      'a:c': [4, 10],
      'a:d': [8, 5],
      'b:c': [5, 10],
      'b:d': [10, 11],
      'c:d': [8, 3],
    };
    const matches = createGroupMatches(teams).map((match) => ({
      ...match,
      scoreA: scores[`${match.teamAId}:${match.teamBId}`][0],
      scoreB: scores[`${match.teamAId}:${match.teamBId}`][1],
    }));

    const standings = calculateStandings(teams, matches);

    expect(standings.map(({ teamId }) => teamId)).toEqual(['c', 'b', 'a', 'd']);
    expect(standings[1]).toMatchObject({
      wins: 1,
      bonuses: 0,
      pointsConcededOnWins: 5,
      totalPoints: 24,
    });
    expect(standings[2]).toMatchObject({
      wins: 1,
      bonuses: 0,
      pointsConcededOnWins: 5,
      totalPoints: 17,
    });
  });

  it('uses bonus count before points conceded when wins are equal', () => {
    const matches: readonly Match[] = [
      {
        id: 'bonus-win',
        teamAId: 'a',
        teamBId: 'b',
        scoreA: 13,
        scoreB: 12,
      },
      {
        id: 'ordinary-win',
        teamAId: 'c',
        teamBId: 'd',
        scoreA: 5,
        scoreB: 0,
      },
    ];

    const standings = calculateStandings(teams, matches);

    expect(standings.slice(0, 2).map(({ teamId }) => teamId)).toEqual(['a', 'c']);
    expect(standings[0].pointsConcededOnWins).toBe(12);
    expect(standings[1].pointsConcededOnWins).toBe(0);
  });

  it('uses the team name as the final tie-break and ignores unfinished matches', () => {
    const teamsWithTiedResults: readonly Team[] = [
      { id: 'z', name: 'Ziburu' },
      { id: 'a', name: 'Angelu' },
      { id: 'x', name: 'Xiberoa' },
      { id: 'b', name: 'Bokale' },
    ];
    const matches: readonly Match[] = [
      {
        id: 'z-win',
        teamAId: 'z',
        teamBId: 'x',
        scoreA: 5,
        scoreB: 4,
      },
      {
        id: 'a-win',
        teamAId: 'a',
        teamBId: 'b',
        scoreA: 5,
        scoreB: 4,
      },
      {
        id: 'unfinished',
        teamAId: 'z',
        teamBId: 'a',
        scoreA: 7,
        scoreB: null,
      },
    ];

    const standings = calculateStandings(teamsWithTiedResults, matches);

    expect(standings.slice(0, 2).map(({ teamId }) => teamId)).toEqual(['a', 'z']);
    expect(standings[0].matchesPlayed).toBe(1);
    expect(standings[1].matchesPlayed).toBe(1);
  });

  it('rejects duplicate pairings and scores that cannot be ranked', () => {
    const [match] = createGroupMatches(teams);
    const duplicate: Match = { ...match, id: 'duplicate' };
    const draw: Match = { ...match, scoreA: 6, scoreB: 6 };

    expect(() => calculateStandings(teams, [match, duplicate])).toThrow(
      'more than one match between the same teams',
    );
    expect(() => calculateStandings(teams, [draw])).toThrow('draw-not-allowed');
  });
});
