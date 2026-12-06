import { EVENT_NAME_MAX_LENGTH, isValidEventName, isValidTeamCount } from './event-validation';

describe('event validation', () => {
  it('accepts a trimmed name up to the configured length', () => {
    expect(isValidEventName('  Tournoi  ')).toBe(true);
    expect(isValidEventName('x'.repeat(EVENT_NAME_MAX_LENGTH))).toBe(true);
    expect(isValidEventName('  ')).toBe(false);
    expect(isValidEventName('x'.repeat(EVENT_NAME_MAX_LENGTH + 1))).toBe(false);
  });

  it('requires a positive safe integer team count', () => {
    expect(isValidTeamCount(1)).toBe(true);
    for (const value of [null, 0, -1, 1.5, NaN, Infinity, Number.MAX_SAFE_INTEGER + 1, '4']) {
      expect(isValidTeamCount(value)).toBe(false);
    }
  });
});
