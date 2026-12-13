export const GROUP_SIZE = 4;
export const MIN_SCORE = 0;
export const MAX_SCORE = 13;

export interface Team {
  readonly id: string;
  readonly name: string;
}

export interface Match {
  readonly id: string;
  readonly teamAId: string;
  readonly teamBId: string;
  readonly scoreA: number | null;
  readonly scoreB: number | null;
}

export interface Standing {
  readonly teamId: string;
  readonly teamName: string;
  readonly wins: number;
  readonly bonuses: number;
  readonly pointsConcededOnWins: number;
  readonly totalPoints: number;
  readonly pointsConceded: number;
  readonly pointDifference: number;
  readonly matchesPlayed: number;
}

export type MatchScoreEvaluation =
  | { readonly valid: true; readonly winner: 'teamA' | 'teamB'; readonly bonus: boolean }
  | {
      readonly valid: false;
      readonly reason: 'score-not-integer' | 'score-out-of-range' | 'draw-not-allowed';
    };

export function createGroupMatches(teams: readonly Team[]): readonly Match[] {
  if (teams.length !== GROUP_SIZE) {
    throw new RangeError(`A group must contain exactly ${GROUP_SIZE} teams.`);
  }

  return createRoundRobinMatches(teams);
}

export function createRoundRobinMatches(teams: readonly Team[]): readonly Match[] {
  const teamIds = teams.map(({ id }) => id);
  if (teamIds.some((id) => !id.trim()) || new Set(teamIds).size !== teams.length) {
    throw new RangeError('Every team in a group must have a unique, non-empty ID.');
  }

  const matches: Match[] = [];
  for (let first = 0; first < teams.length; first += 1) {
    for (let second = first + 1; second < teams.length; second += 1) {
      matches.push({
        id: `match-${matches.length + 1}`,
        teamAId: teams[first].id,
        teamBId: teams[second].id,
        scoreA: null,
        scoreB: null,
      });
    }
  }

  return matches;
}

export function evaluateMatchScore(scoreA: number, scoreB: number): MatchScoreEvaluation {
  if (!Number.isInteger(scoreA) || !Number.isInteger(scoreB)) {
    return { valid: false, reason: 'score-not-integer' };
  }

  if (scoreA < MIN_SCORE || scoreA > MAX_SCORE || scoreB < MIN_SCORE || scoreB > MAX_SCORE) {
    return { valid: false, reason: 'score-out-of-range' };
  }

  if (scoreA === scoreB) {
    return { valid: false, reason: 'draw-not-allowed' };
  }

  const winner = scoreA > scoreB ? 'teamA' : 'teamB';
  return {
    valid: true,
    winner,
    bonus: (winner === 'teamA' ? scoreA : scoreB) === MAX_SCORE,
  };
}

export function calculateStandings(
  teams: readonly Team[],
  matches: readonly Match[],
): readonly Standing[] {
  if (teams.length !== GROUP_SIZE) {
    throw new RangeError(`A group must contain exactly ${GROUP_SIZE} teams.`);
  }

  return rankRoundRobin(teams, matches);
}

export function rankRoundRobin(
  teams: readonly Team[],
  matches: readonly Match[],
): readonly Standing[] {
  const standings = new Map<
    string,
    {
      teamId: string;
      teamName: string;
      wins: number;
      bonuses: number;
      pointsConcededOnWins: number;
      totalPoints: number;
      pointsConceded: number;
      pointDifference: number;
      matchesPlayed: number;
    }
  >();

  for (const team of teams) {
    if (!team.id.trim() || standings.has(team.id)) {
      throw new RangeError('Every team must have a unique, non-empty ID.');
    }

    standings.set(team.id, {
      teamId: team.id,
      teamName: team.name,
      wins: 0,
      bonuses: 0,
      pointsConcededOnWins: 0,
      totalPoints: 0,
      pointsConceded: 0,
      pointDifference: 0,
      matchesPlayed: 0,
    });
  }

  const seenPairs = new Set<string>();
  for (const match of matches) {
    const teamA = standings.get(match.teamAId);
    const teamB = standings.get(match.teamBId);
    if (!teamA || !teamB || match.teamAId === match.teamBId) {
      throw new RangeError(`Match "${match.id}" must reference two different teams in the group.`);
    }

    const pair = JSON.stringify([match.teamAId, match.teamBId].sort());
    if (seenPairs.has(pair)) {
      throw new RangeError(`The group contains more than one match between the same teams.`);
    }
    seenPairs.add(pair);

    if (match.scoreA !== null && !isScoreInRange(match.scoreA)) {
      throw new RangeError(`Match "${match.id}" has an invalid score.`);
    }
    if (match.scoreB !== null && !isScoreInRange(match.scoreB)) {
      throw new RangeError(`Match "${match.id}" has an invalid score.`);
    }
    if (match.scoreA === null || match.scoreB === null) {
      continue;
    }

    const result = evaluateMatchScore(match.scoreA, match.scoreB);
    if (!result.valid) {
      throw new RangeError(`Match "${match.id}" cannot be ranked: ${result.reason}.`);
    }

    teamA.matchesPlayed += 1;
    teamB.matchesPlayed += 1;
    teamA.totalPoints += match.scoreA;
    teamB.totalPoints += match.scoreB;
    teamA.pointsConceded += match.scoreB;
    teamB.pointsConceded += match.scoreA;
    teamA.pointDifference += match.scoreA - match.scoreB;
    teamB.pointDifference += match.scoreB - match.scoreA;

    if (result.winner === 'teamA') {
      teamA.wins += 1;
      teamA.pointsConcededOnWins += match.scoreB;
      teamA.bonuses += Number(result.bonus);
    } else {
      teamB.wins += 1;
      teamB.pointsConcededOnWins += match.scoreA;
      teamB.bonuses += Number(result.bonus);
    }
  }

  return [...standings.values()].sort(
    (first, second) =>
      second.wins - first.wins ||
      second.bonuses - first.bonuses ||
      first.pointsConcededOnWins - second.pointsConcededOnWins ||
      second.totalPoints - first.totalPoints ||
      first.teamName.localeCompare(second.teamName, 'fr'),
  );
}

function isScoreInRange(score: number): boolean {
  return Number.isInteger(score) && score >= MIN_SCORE && score <= MAX_SCORE;
}
