import { type EventMatchScore, type EventTeam } from './event-teams';
import {
  compareQualifiedTeams,
  createFinalBrackets,
  getFinalMatchDescendants,
  resolveFinalBracketMatches,
  validateFinalBracketScores,
  type FinalBracket,
  type FinalBracketScore,
  type QualifiedTeam,
} from './final-brackets';

function tournament(count: number) {
  const teams: EventTeam[] = Array.from({ length: count }, (_, index) => ({
    name: `Team ${index + 1}`,
    group: Math.floor(index / 4) + 1,
  }));
  const scores: EventMatchScore[] = [];
  for (let first = 0; first < count; first++) {
    for (let second = first + 1; second < count; second++) {
      if (teams[first].group === teams[second].group) {
        scores.push({ first, second, scoreA: 13, scoreB: 3 });
      }
    }
  }
  return { teams, scores };
}

function brackets(count: number) {
  const { teams, scores } = tournament(count);
  const result = createFinalBrackets(teams, scores);
  if (result.status !== 'ready') throw new Error(result.status);
  return result.brackets;
}

function firstRoundSlots(bracket: FinalBracket) {
  return bracket.rounds[0].flatMap((match) => [match.first, match.second]);
}

function sectionOf(bracket: FinalBracket, team: QualifiedTeam, sections: number) {
  const index = firstRoundSlots(bracket).findIndex(
    (slot) => slot.kind === 'team' && slot.team === team,
  );
  if (index === -1) throw new Error(`Missing team ${team.teamName}`);
  return Math.floor(index / (bracket.size / sections));
}

describe('final brackets', () => {
  it('qualifies all top-two teams and only the best thirds needed for a complete main bracket', () => {
    const { teams, scores } = tournament(12);
    // The third team of pool 3 wins without a bonus and ranks below the other thirds.
    const result = createFinalBrackets(
      teams,
      scores.map((score) => (score.first === 10 ? { ...score, scoreA: 12 } : score)),
    );
    expect(result.status).toBe('ready');
    const [main, secondary] = result.brackets;
    expect(main.size).toBe(8);
    expect(main.teams.filter((team) => team.position <= 2)).toHaveLength(6);
    expect(main.teams.filter((team) => team.position === 3).map((team) => team.group)).toEqual([
      1, 2,
    ]);
    expect(secondary.teams.some((team) => team.teamId === '10')).toBe(true);
    expect(main.rounds.map((round) => round.length)).toEqual([4, 2, 1]);
    expect(main.rounds[0].flatMap((match) => [match.first.kind, match.second.kind])).not.toContain(
      'bye',
    );
  });

  it('uses fourths when five pools cannot fill a 16-team main bracket with thirds alone', () => {
    const [main, secondary] = brackets(20);
    expect(main.size).toBe(16);
    expect(main.teams.filter((team) => team.position <= 2)).toHaveLength(10);
    expect(main.teams.filter((team) => team.position === 3)).toHaveLength(5);
    expect(main.teams.filter((team) => team.position === 4)).toHaveLength(1);
    expect(secondary.teams).toHaveLength(4);
    expect(secondary.size).toBe(4);
  });

  it('assigns byes to the best secondary seeds and advances them without a match', () => {
    const [main, secondary] = brackets(28);
    expect(main.size).toBe(16);
    expect(secondary.size).toBe(16);
    expect(secondary.teams).toHaveLength(12);
    const byeMatches = secondary.rounds[0].filter((match) => match.second.kind === 'bye');
    expect(byeMatches).toHaveLength(4);
    expect(
      byeMatches.map((match) => (match.first.kind === 'team' ? match.first.team.teamId : '')),
    ).toEqual(expect.arrayContaining(secondary.teams.slice(0, 4).map((team) => team.teamId)));
    expect(
      secondary.rounds[1]
        .flatMap((match) => [match.first, match.second])
        .filter((slot) => slot.kind === 'team'),
    ).toHaveLength(4);
  });

  it('keeps the top two seeds and each pool pair apart until the final', () => {
    const [main] = brackets(16);
    expect(sectionOf(main, main.teams[0], 2)).not.toBe(sectionOf(main, main.teams[1], 2));
    for (const group of [1, 2, 3, 4]) {
      const [winner, runnerUp] = main.teams.filter((team) => team.group === group);
      expect(sectionOf(main, winner, 2)).not.toBe(sectionOf(main, runnerUp, 2));
    }
    expect(main.rounds[1][0]).toMatchObject({
      first: { kind: 'winner', match: 1 },
      second: { kind: 'winner', match: 2 },
    });
    expect(main.rounds[2][0]).toMatchObject({
      first: { kind: 'winner', match: 5 },
      second: { kind: 'winner', match: 6 },
    });
  });

  it('uses different quarters when three or four teams from a pool qualify for the main bracket', () => {
    const [main] = brackets(20);
    for (const group of [1, 2, 3, 4, 5]) {
      const qualified = main.teams.filter((team) => team.group === group);
      const [winner, runnerUp] = qualified;
      expect(sectionOf(main, winner, 2)).not.toBe(sectionOf(main, runnerUp, 2));
      expect(new Set(qualified.map((team) => sectionOf(main, team, 4))).size).toBe(
        qualified.length,
      );
    }
  });

  it('keeps the top seed exempt even when that forces a pool rematch in the semifinal', () => {
    const { teams, scores } = tournament(7);
    const result = createFinalBrackets(
      teams,
      scores.map((score) =>
        score.first < 4
          ? { ...score, scoreA: 12 }
          : score.first === 4 && score.second === 6
            ? { ...score, scoreA: 3, scoreB: 13 }
            : score,
      ),
    );
    if (result.status !== 'ready') throw new Error(result.status);
    const secondary = result.brackets[1];
    const [topSeed, first, second] = secondary.teams;
    expect([topSeed.group, first.group, second.group]).toEqual([2, 1, 1]);
    expect(sectionOf(secondary, first, 2)).toBe(sectionOf(secondary, second, 2));
    const byeMatch = secondary.rounds[0].find(({ second }) => second.kind === 'bye');
    expect(byeMatch?.first).toEqual({ kind: 'team', team: topSeed });
    expect(secondary.rounds[1][0]).toMatchObject({
      first: { kind: 'team', team: topSeed },
      second: { kind: 'winner' },
    });
  });

  it('separates pool pairs in an incomplete bracket when the best-seed byes permit it', () => {
    const secondary = brackets(14)[1];
    for (const group of [1, 2, 3]) {
      const [first, second] = secondary.teams.filter((team) => team.group === group);
      expect(sectionOf(secondary, first, 2)).not.toBe(sectionOf(secondary, second, 2));
    }
    const exemptTeams = secondary.rounds[0].flatMap(({ first, second }) =>
      first.kind === 'team' && second.kind === 'bye' ? [first.team] : [],
    );
    expect(new Set(exemptTeams)).toEqual(new Set(secondary.teams.slice(0, 2)));
  });

  it('retains a single remaining team in a secondary final with an exemption', () => {
    const [main, secondary] = brackets(3);
    expect(main.size).toBe(2);
    expect(secondary.teams).toHaveLength(1);
    expect(secondary.rounds[0][0].second.kind).toBe('bye');
  });

  it.each(Array.from({ length: 63 }, (_, index) => index + 2))(
    'partitions %i teams exactly once, with complete main and capped secondary brackets',
    (count) => {
      const all = brackets(count);
      const [main] = all;
      const ids = all.flatMap((bracket) => bracket.teams.map((team) => team.teamId));
      expect(ids).toHaveLength(count);
      expect(new Set(ids).size).toBe(count);
      expect(main.teams.length).toBe(main.size);
      for (const bracket of all) {
        expect(bracket.size).toBeLessThanOrEqual(main.size);
        expect(Number.isInteger(Math.log2(bracket.size))).toBe(true);
        expect(bracket.rounds).toHaveLength(Math.log2(bracket.size));
        expect(bracket.rounds.at(-1)).toHaveLength(1);
        expect(
          bracket.rounds[0]
            .flatMap((match) => [match.first, match.second])
            .filter((slot) => slot.kind === 'team'),
        ).toHaveLength(bracket.teams.length);
        const exemptTeams = bracket.rounds[0].flatMap(({ first, second }) =>
          first.kind === 'team' && second.kind === 'bye'
            ? [first.team.teamId]
            : second.kind === 'team' && first.kind === 'bye'
              ? [second.team.teamId]
              : [],
        );
        expect(exemptTeams.sort()).toEqual(
          bracket.teams
            .slice(0, bracket.size - bracket.teams.length)
            .map((team) => team.teamId)
            .sort(),
        );
      }
    },
  );

  it('waits for assignments and complete pool results, and reports impossible distributions', () => {
    const { teams, scores } = tournament(8);
    expect(createFinalBrackets([{ name: 'A', group: null }], []).status).toBe('unassigned');
    expect(createFinalBrackets([{ name: '', group: 1 }], []).status).toBe('unassigned');
    expect(createFinalBrackets(teams, scores.slice(1)).status).toBe('unfinished');
    expect(
      createFinalBrackets(
        teams,
        scores.map((score, index) => (index === 0 ? { ...score, scoreB: null } : score)),
      ).status,
    ).toBe('unfinished');
    expect(createFinalBrackets([{ name: 'A', group: 1 }], []).status).toBe('insufficient');
    expect(
      createFinalBrackets(
        teams.slice(0, 5).map((team, index) => ({
          ...team,
          group: index + 1,
        })),
        [],
      ).status,
    ).toBe('insufficient');
    expect(() =>
      createFinalBrackets(
        teams,
        scores.map((score) => ({
          ...score,
          scoreA: 13,
          scoreB: 13,
        })),
      ),
    ).toThrow(RangeError);
  });

  it('resolves final-round teams from saved scores and validates score dependencies', () => {
    const bracket = brackets(8)[0];
    const firstRoundScores: FinalBracketScore[] = [
      { bracket: 0, match: 1, scoreA: 13, scoreB: 3 },
      { bracket: 0, match: 2, scoreA: 4, scoreB: 13 },
    ];
    const resolved = resolveFinalBracketMatches(bracket, 0, firstRoundScores);
    expect(resolved.get(3)).toMatchObject({
      first: { teamId: expect.any(String) },
      second: { teamId: expect.any(String) },
      score: null,
    });
    expect(getFinalMatchDescendants(bracket, 1)).toEqual(new Set([3]));
    const larger = brackets(16)[0];
    expect(
      resolveFinalBracketMatches(larger, 0, [firstRoundScores[0]]).get(7)?.first,
    ).toBeNull();
    expect(() =>
      validateFinalBracketScores(brackets(8), [{ bracket: 0, match: 3, scoreA: 13, scoreB: 3 }]),
    ).toThrow(RangeError);
    expect(() => validateFinalBracketScores([bracket], firstRoundScores)).not.toThrow();
  });
});

describe('cross-pool seed comparison', () => {
  const base: QualifiedTeam = {
    teamId: '1',
    teamName: 'A',
    group: 1,
    position: 3,
    wins: 1,
    bonuses: 1,
    totalPoints: 25,
    pointsConceded: 24,
    pointDifference: 1,
    pointsConcededOnWins: 3,
    matchesPlayed: 3,
  };

  it.each([
    [{ position: 2 }, { wins: 3, bonuses: 3 }],
    [{ wins: 2 }, { bonuses: 3, pointDifference: 20 }],
    [{ bonuses: 2 }, { pointDifference: 20 }],
    [{ pointDifference: 2 }, { totalPoints: 40 }],
    [{ totalPoints: 26 }, { pointsConceded: 0 }],
    [{ pointsConceded: 23 }, {}],
  ])('prioritizes each criterion before the following criteria (%j)', (better, worse) => {
    expect(compareQualifiedTeams({ ...base, ...better }, { ...base, ...worse })).toBeLessThan(0);
  });

  it('breaks exact statistical ties deterministically without using conceded points on wins', () => {
    expect(
      compareQualifiedTeams(
        { ...base, teamName: 'A', pointsConcededOnWins: 12 },
        { ...base, teamName: 'B', pointsConcededOnWins: 0 },
      ),
    ).toBeLessThan(0);
    expect(compareQualifiedTeams(base, { ...base, teamId: '2' })).toBeLessThan(0);
  });
});
