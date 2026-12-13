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
  const byeCount = size - teams.length;
  const exempt = new Set(teams.slice(0, byeCount));
  let slots: BracketSlot[] = placeTeams(teams, seeds, teams.length, byeCount, exempt).map((team) =>
    team ? { kind: 'team', team } : { kind: 'bye' },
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

interface Placement {
  readonly teams: readonly QualifiedTeam[];
  readonly cost: readonly [
    rematches: number,
    bestPairTogether: number,
    topSeedChanges: number,
    seedChanges: number,
  ];
}

function placeTeams(
  teams: readonly QualifiedTeam[],
  seeds: readonly number[],
  seedLimit: number,
  byeCount: number,
  exempt: ReadonlySet<QualifiedTeam>,
): (QualifiedTeam | undefined)[] {
  const occupied = seeds.filter((seed) => seed <= seedLimit).sort((a, b) => a - b);
  const bySeed = new Map(teams.map((team, index) => [occupied[index], team]));
  if (seeds.length <= 2 || new Set(teams.map((team) => team.group)).size === teams.length) {
    return seeds.map((seed) => bySeed.get(seed));
  }

  const groups = new Map<number, QualifiedTeam[]>();
  for (const team of teams) {
    const group = groups.get(team.group) ?? [];
    group.push(team);
    groups.set(team.group, group);
  }

  const leftSeeds = seeds.slice(0, seeds.length / 2);
  const rightSeeds = seeds.slice(seeds.length / 2);
  const preferredOnLeft = new Set(leftSeeds.map((seed) => bySeed.get(seed)));
  const leftSlots = leftSeeds.filter((seed) => seed <= seedLimit).length;
  const leftByes = leftSeeds.filter((seed) => seed <= byeCount).length;
  const rightSlots = teams.length - leftSlots;
  const rightByes = rightSeeds.filter((seed) => seed <= byeCount).length;
  let placements = new Map<string, Placement>([['0:0', { teams: [], cost: [0, 0, 0, 0] }]]);
  let processed = 0;
  let processedExempt = 0;
  for (const group of groups.values()) {
    const next = new Map<string, Placement>();
    processed += group.length;
    processedExempt += group.filter((team) => exempt.has(team)).length;
    // Pool groups have at most four teams, so enumerate their possible splits.
    for (let mask = 0; mask < 2 ** group.length; mask++) {
      const selected = group.filter((_, index) => (mask & (1 << index)) !== 0);
      const selectedExempt = selected.filter((team) => exempt.has(team)).length;
      const rightCount = group.length - selected.length;
      const rematches =
        (selected.length * (selected.length - 1) + rightCount * (rightCount - 1)) / 2;
      const bestPairTogether = group.length > 1 && Boolean(mask & 1) === Boolean(mask & 2) ? 1 : 0;
      const changed = group.filter(
        (team, index) => Boolean(mask & (1 << index)) !== preferredOnLeft.has(team),
      );
      for (const [key, placement] of placements) {
        const [count, byes] = key.split(':').map(Number);
        const total = count + selected.length;
        const totalByes = byes + selectedExempt;
        if (
          total > leftSlots ||
          totalByes > leftByes ||
          processed - total > rightSlots ||
          processedExempt - totalByes > rightByes
        )
          continue;
        const candidate: Placement = {
          teams: [...placement.teams, ...selected],
          cost: [
            placement.cost[0] + rematches,
            placement.cost[1] + bestPairTogether,
            placement.cost[2] +
              changed.filter((team) => team === teams[0] || team === teams[1]).length,
            placement.cost[3] + changed.length,
          ],
        };
        const state = `${total}:${totalByes}`;
        const existing = next.get(state);
        if (!existing || comparePlacement(candidate, existing) < 0) next.set(state, candidate);
      }
    }
    placements = next;
  }
  const placement = placements.get(`${leftSlots}:${leftByes}`);
  if (!placement) throw new Error('Cannot place teams while preserving the highest-ranked byes.');
  const left = new Set(placement.teams);
  return [
    ...placeTeams(
      teams.filter((team) => left.has(team)),
      leftSeeds,
      seedLimit,
      byeCount,
      exempt,
    ),
    ...placeTeams(
      teams.filter((team) => !left.has(team)),
      rightSeeds,
      seedLimit,
      byeCount,
      exempt,
    ),
  ];
}

function comparePlacement(first: Placement, second: Placement): number {
  return (
    first.cost[0] - second.cost[0] ||
    first.cost[1] - second.cost[1] ||
    first.cost[2] - second.cost[2] ||
    first.cost[3] - second.cost[3]
  );
}
