import { type EventMatchScore, type EventTeam, validateEventScores } from './event-teams';
import { createRoundRobinMatches, rankRoundRobin, type Standing } from './tournament';

export interface QualifiedTeam extends Standing {
  readonly group: number;
  readonly position: number;
}

export type BracketSlot =
  | { readonly kind: 'team'; readonly team: QualifiedTeam }
  | { readonly kind: 'bye' }
  | { readonly kind: 'winner'; readonly match: number };

export interface BracketMatch {
  readonly number: number;
  readonly first: BracketSlot;
  readonly second: BracketSlot;
}

export interface FinalBracket {
  readonly size: number;
  readonly teams: readonly QualifiedTeam[];
  readonly rounds: readonly (readonly BracketMatch[])[];
}

export type FinalBracketsResult =
  | {
      readonly status: 'unassigned' | 'unfinished' | 'insufficient';
      readonly brackets: readonly [];
    }
  | { readonly status: 'ready'; readonly brackets: readonly FinalBracket[] };

export function compareQualifiedTeams(first: QualifiedTeam, second: QualifiedTeam): number {
  return (
    first.position - second.position ||
    second.wins - first.wins ||
    second.bonuses - first.bonuses ||
    second.pointDifference - first.pointDifference ||
    second.totalPoints - first.totalPoints ||
    first.pointsConceded - second.pointsConceded ||
    first.teamName.localeCompare(second.teamName, 'fr') ||
    first.teamId.localeCompare(second.teamId, 'fr', { numeric: true })
  );
}

export function createFinalBrackets(
  teams: readonly EventTeam[],
  scores: readonly EventMatchScore[],
): FinalBracketsResult {
  if (teams.some((team) => team.group === null || !team.name.trim())) {
    return { status: 'unassigned', brackets: [] };
  }
  validateEventScores(teams, scores);
  const groups = new Map<number, { id: string; name: string }[]>();
  teams.forEach((team, index) => {
    if (team.group === null) return;
    const group = groups.get(team.group) ?? [];
    group.push({ id: String(index), name: team.name.trim() });
    groups.set(team.group, group);
  });
  const scoreMap = new Map(scores.map((score) => [`${score.first}:${score.second}`, score]));
  const qualified: QualifiedTeam[] = [];
  for (const [number, group] of groups) {
    const matches = createRoundRobinMatches(group).map((match) => {
      const score = scoreMap.get(`${match.teamAId}:${match.teamBId}`);
      return { ...match, scoreA: score?.scoreA ?? null, scoreB: score?.scoreB ?? null };
    });
    if (matches.some((match) => match.scoreA === null || match.scoreB === null)) {
      return { status: 'unfinished', brackets: [] };
    }
    qualified.push(
      ...rankRoundRobin(group, matches).map((standing, index) => ({
        ...standing,
        group: number,
        position: index + 1,
      })),
    );
  }
  qualified.sort(compareQualifiedTeams);
  const automaticCount = qualified.filter((team) => team.position <= 2).length;
  const mainSize = nextPowerOfTwo(automaticCount);
  if (automaticCount < 2 || mainSize > qualified.length) {
    return { status: 'insufficient', brackets: [] };
  }
  const brackets = [createBracket(qualified.slice(0, mainSize), mainSize)];
  for (let offset = mainSize; offset < qualified.length; offset += mainSize) {
    const remaining = qualified.slice(offset, offset + mainSize);
    brackets.push(createBracket(remaining, nextPowerOfTwo(remaining.length)));
  }
  return { status: 'ready', brackets };
}

function nextPowerOfTwo(count: number): number {
  return 2 ** Math.ceil(Math.log2(Math.max(2, count)));
}

function createBracket(teams: readonly QualifiedTeam[], size: number): FinalBracket {
  let seeds = [1, 2];
  for (let width = 4; width <= size; width *= 2) {
    seeds = seeds.flatMap((seed) => [seed, width + 1 - seed]);
  }
  let slots: BracketSlot[] = seeds.map((seed) =>
    seed <= teams.length ? { kind: 'team', team: teams[seed - 1] } : { kind: 'bye' },
  );
  const rounds: BracketMatch[][] = [];
  let number = 1;
  while (slots.length > 1) {
    const round: BracketMatch[] = [];
    const next: BracketSlot[] = [];
    for (let index = 0; index < slots.length; index += 2) {
      const first = slots[index];
      const second = slots[index + 1];
      const match = { number: number++, first, second };
      round.push(match);
      next.push(
        first.kind === 'bye'
          ? second
          : second.kind === 'bye'
            ? first
            : { kind: 'winner', match: match.number },
      );
    }
    rounds.push(round);
    slots = next;
  }
  return { size, teams, rounds };
}
