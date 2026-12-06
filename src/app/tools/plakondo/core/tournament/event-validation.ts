export const EVENT_NAME_MAX_LENGTH = 80;

export function isValidEventName(name: string): boolean {
  const normalized = name.trim();
  return normalized.length > 0 && normalized.length <= EVENT_NAME_MAX_LENGTH;
}

export function isValidTeamCount(value: unknown): value is number {
  return typeof value === 'number' && Number.isSafeInteger(value) && value > 0;
}
