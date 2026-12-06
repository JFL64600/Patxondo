import { eventNameKey, mapTournamentEvents } from './firebase-tournament-events.repository';

describe('Firestore event snapshots', () => {
  it('reads document data with its original receiver', () => {
    class Document {
      readonly id = 'event-1';
      private readonly fields = { name: 'Tournoi', teamCount: 4 };

      data() {
        return this.fields;
      }
    }

    expect(mapTournamentEvents([new Document()])).toEqual([
      { id: 'event-1', name: 'Tournoi', teamCount: 4 },
    ]);
  });
});

describe('event name reservation', () => {
  it('uses the same key regardless of case', () => {
    expect(eventNameKey('Tournoi Été')).toBe(eventNameKey('tournoi été'));
    expect(eventNameKey('ÉLÈVES')).toBe(eventNameKey('élèves'));
  });

  it('escapes slashes and percent signs without creating collisions', () => {
    expect(eventNameKey('A/B')).toBe('n-a%2Fb');
    expect(eventNameKey('A%2FB')).toBe('n-a%252fb');
    expect(eventNameKey('A/B')).not.toBe(eventNameKey('A%2FB'));
  });
});
