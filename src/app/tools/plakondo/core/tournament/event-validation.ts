export const EVENT_NAME_MAX_LENGTH = 80;
export const MAX_TEAM_COUNT = 64;

export function isValidEventName(name: string): boolean {
  const normalized = name.trim();
  return normalized.length > 0 && normalized.length <= EVENT_NAME_MAX_LENGTH;
}

export function isValidTeamCount(value: unknown): value is number {
  return typeof value === 'number' && Number.isSafeInteger(value) && value > 0;
}

export function isSupportedTeamCount(value: unknown): value is number {
  return isValidTeamCount(value) && value <= MAX_TEAM_COUNT;
}
