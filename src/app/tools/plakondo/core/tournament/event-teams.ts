import { GROUP_SIZE } from './tournament';
import { isValidTeamCount } from './event-validation';

export const TEAM_NAME_MAX_LENGTH = 80;

export interface EventTeam {
  readonly name: string;
  readonly group: number | null;
}

export interface EventTeamSetup {
  readonly revision: number;
  readonly teams: readonly EventTeam[];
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
