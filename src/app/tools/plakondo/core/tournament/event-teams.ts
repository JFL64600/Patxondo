import { evaluateMatchScore, GROUP_SIZE, MAX_SCORE, MIN_SCORE, type Match } from './tournament';
import { isValidTeamCount } from './event-validation';
import type { FinalBracket, FinalBracketScore } from './final-brackets';

export const TEAM_NAME_MAX_LENGTH = 80;

export interface EventTeam {
  readonly name: string;
  readonly group: number | null;
}

export interface EventTeamSetup {
  readonly revision: number;
  readonly teams: readonly EventTeam[];
  readonly scores?: readonly EventMatchScore[];
  readonly finalBrackets?: readonly FinalBracket[];
  readonly finalScores?: readonly FinalBracketScore[];
}

export interface EventMatchScore {
  readonly first: number;
  readonly second: number;
  readonly scoreA: number | null;
  readonly scoreB: number | null;
}

export function withEventMatchScores(
  matches: readonly Match[],
  scores: readonly EventMatchScore[],
): readonly Match[] {
  const scoreMap = new Map(scores.map((score) => [`${score.first}:${score.second}`, score]));
  return matches.map((match) => {
    const score = scoreMap.get(`${match.teamAId}:${match.teamBId}`);
    return { ...match, scoreA: score?.scoreA ?? null, scoreB: score?.scoreB ?? null };
  });
}

export function isEventMatchScore(value: unknown): value is EventMatchScore {
  return (
    typeof value === 'object' &&
    value !== null &&
    'first' in value &&
    typeof value.first === 'number' &&
    Number.isSafeInteger(value.first) &&
    'second' in value &&
    typeof value.second === 'number' &&
    Number.isSafeInteger(value.second) &&
    'scoreA' in value &&
    isOptionalScore(value.scoreA) &&
    'scoreB' in value &&
    isOptionalScore(value.scoreB)
  );
}

function isOptionalScore(value: unknown): value is number | null {
  return (
    value === null ||
    (typeof value === 'number' &&
      Number.isInteger(value) &&
      value >= MIN_SCORE &&
      value <= MAX_SCORE)
  );
}

export function validateEventScores(
  teams: readonly EventTeam[],
  scores: readonly EventMatchScore[],
): void {
  const pairs = new Set<string>();
  for (const score of scores) {
    const { first, second, scoreA, scoreB } = score;
    const key = `${first}:${second}`;
    if (
      !canRecordMatchScore(teams, score) ||
      pairs.has(key) ||
      (scoreA === null && scoreB === null)
    ) {
      throw new RangeError('The event contains an invalid or duplicate match score.');
    }

    pairs.add(key);
  }
}

export function canRecordMatchScore(teams: readonly EventTeam[], score: EventMatchScore): boolean {
  const { first, second, scoreA, scoreB } = score;
  const group = teams[first]?.group;
  return (
    isEventMatchScore(score) &&
    first < second &&
    group != null &&
    teams[second]?.group === group &&
    (scoreA === null || scoreB === null || evaluateMatchScore(scoreA, scoreB).valid)
  );
}

export interface EventGroup {
  readonly number: number;
  readonly slots: readonly (string | null)[];
}

export function isGroupFull(slots: readonly (string | null)[]): boolean {
  return slots.every((slot) => slot !== null);
}

export function createEmptyTeams(teamCount: number): readonly EventTeam[] {
  if (!isValidTeamCount(teamCount)) {
    throw new RangeError('The team count must be a positive integer.');
  }
  return Array.from({ length: teamCount }, () => ({ name: '', group: null }));
}

export function validateEventTeams(teams: readonly EventTeam[], teamCount: number): void {
  if (teams.length !== teamCount || !isValidTeamCount(teamCount)) {
    throw new RangeError('The number of teams does not match the event.');
  }
  const counts = new Map<number, number>();
  const groupCount = Math.ceil(teamCount / GROUP_SIZE);
  for (const team of teams) {
    if (
      typeof team.name !== 'string' ||
      team.name.length > TEAM_NAME_MAX_LENGTH ||
      team.name !== team.name.trim()
    ) {
      throw new RangeError('Team names must be trimmed and at most 80 characters.');
    }
    if (team.group === null) continue;
    if (
      !team.name ||
      !Number.isSafeInteger(team.group) ||
      team.group < 1 ||
      team.group > groupCount
    ) {
      throw new RangeError('An assigned team must have a name and a valid group.');
    }
    const count = (counts.get(team.group) ?? 0) + 1;
    if (count > GROUP_SIZE) throw new RangeError('A group cannot contain more than four teams.');
    counts.set(team.group, count);
  }
}

export function createEventGroups(
  teams: readonly EventTeam[],
  teamCount: number,
): readonly EventGroup[] {
  validateEventTeams(teams, teamCount);
  const assignments = new Map<number, string[]>();
  for (const team of teams) {
    if (team.group === null) continue;
    const assigned = assignments.get(team.group) ?? [];
    assigned.push(team.name);
    assignments.set(team.group, assigned);
  }
  return Array.from({ length: Math.ceil(teamCount / GROUP_SIZE) }, (_, index) => {
    const assigned = assignments.get(index + 1) ?? [];
    return {
      number: index + 1,
      slots: Array.from({ length: GROUP_SIZE }, (_, slot) => assigned[slot] ?? null),
    };
  });
}
