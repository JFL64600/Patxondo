import { TestBed } from '@angular/core/testing';
import { vi } from 'vitest';
import { FIRESTORE } from '../../../../core/firebase/firebase.tokens';
import { createFinalBrackets } from '../tournament/final-brackets';
import { EventSetupConflictError } from './tournament-events.repository';
import { FirebaseTournamentEventsRepository } from './firebase-tournament-events.repository';

const fake = vi.hoisted(() => ({
  documents: new Map<string, Record<string, unknown>>(),
  writes: [] as string[],
  callback: undefined as
    ((snapshot: { exists(): boolean; data(): Record<string, unknown> }) => void) | undefined,
}));

vi.mock('firebase/firestore', () => ({
  collection: (_db: unknown, path: string) => ({ path }),
  doc: (parent: { path?: string }, ...parts: string[]) => ({
    path: [parent.path, ...parts].filter(Boolean).join('/'),
  }),
  onSnapshot: (_ref: unknown, callback: typeof fake.callback) => {
    fake.callback = callback;
    return () => {};
  },
  orderBy: vi.fn(),
  query: vi.fn(),
  runTransaction: async (
    _db: unknown,
    action: (transaction: {
      get(ref: {
        path: string;
      }): Promise<{ id: string; exists(): boolean; data(): Record<string, unknown> }>;
      set(ref: { path: string }, value: Record<string, unknown>): void;
      delete(ref: { path: string }): void;
    }) => Promise<unknown>,
  ) =>
    action({
      async get(ref) {
        const data = fake.documents.get(ref.path);
        return {
          id: ref.path.split('/').at(-1) ?? '',
          exists: () => data !== undefined,
          data: () => data ?? {},
        };
      },
      set(ref, value) {
        fake.writes.push(ref.path);
        fake.documents.set(ref.path, value);
      },
      delete(ref) {
        fake.writes.push(ref.path);
        fake.documents.delete(ref.path);
      },
    }),
}));

describe('Firestore team setup repository', () => {
  const event = { id: 'event-1', name: 'Tournoi', teamCount: 2 };
  const setupPath = 'events/event-1/setup/current';
  const teams = [
    { name: 'A', group: 1 },
    { name: '', group: null },
  ];

  beforeEach(() => {
    fake.documents.clear();
    fake.writes.length = 0;
    fake.callback = undefined;
    fake.documents.set('events/event-1', { name: 'Tournoi', teamCount: 2 });
    TestBed.configureTestingModule({
      providers: [FirebaseTournamentEventsRepository, { provide: FIRESTORE, useValue: {} }],
    });
  });

  it('creates all team places together with the event', async () => {
    const repository = TestBed.inject(FirebaseTournamentEventsRepository);
    const created = await repository.createEvent({ name: 'Six teams', teamCount: 6 });
    expect(fake.documents.get(`events/${created.id}/setup/current`)).toEqual({
      revision: 1,
      teams: Array.from({ length: 6 }, () => ({ name: '', group: null })),
    });

    expect(fake.writes).toEqual([
      'event-names/n-six teams',
      `events/${created.id}`,
      `events/${created.id}/setup/current`,
    ]);
  });

  it('rejects invalid events before writing to Firestore', async () => {
    const repository = TestBed.inject(FirebaseTournamentEventsRepository);
    await expect(repository.createEvent({ name: 'x'.repeat(81), teamCount: 4 })).rejects.toThrow(
      RangeError,
    );
    await expect(repository.createEvent({ name: 'Tournoi', teamCount: 0 })).rejects.toThrow(
      RangeError,
    );
    await expect(repository.createEvent({ name: 'Trop grand', teamCount: 65 })).rejects.toThrow(
      RangeError,
    );
    expect(fake.writes).toEqual([]);
  });

  it('accepts 64 teams and creates all places in one setup', async () => {
    const repository = TestBed.inject(FirebaseTournamentEventsRepository);
    const created = await repository.createEvent({ name: 'Soixante-quatre', teamCount: 64 });
    expect(fake.documents.get(`events/${created.id}/setup/current`)).toEqual({
      revision: 1,
      teams: Array.from({ length: 64 }, () => ({ name: '', group: null })),
    });
  });

  it('saves and reads team assignments and rejects a stale revision', async () => {
    const repository = TestBed.inject(FirebaseTournamentEventsRepository);
    expect(await repository.saveSetup(event, teams, 0)).toBe(1);
    expect(fake.documents.get(setupPath)).toEqual({ revision: 1, teams });

    const onSetup = vi.fn();
    repository.watchSetup(event, onSetup, vi.fn());
    fake.callback?.({ exists: () => true, data: () => fake.documents.get(setupPath) ?? {} });
    expect(onSetup).toHaveBeenCalledWith({ revision: 1, teams });

    fake.writes.length = 0;
    await expect(repository.saveSetup(event, teams, 0)).rejects.toBeInstanceOf(
      EventSetupConflictError,
    );
    expect(fake.writes).toEqual([]);
    expect(await repository.saveSetup(event, teams, 1)).toBe(2);
  });

  it('updates the event team count in the same transaction when teams are added', async () => {
    const repository = TestBed.inject(FirebaseTournamentEventsRepository);
    const added = [...teams, { name: '', group: null }];
    expect(await repository.saveSetup(event, added, 0)).toBe(1);
    expect(fake.documents.get('events/event-1')).toEqual({ name: 'Tournoi', teamCount: 3 });
    expect(fake.documents.get(setupPath)).toEqual({ revision: 1, teams: added });
    expect(fake.writes).toEqual(['events/event-1', setupPath]);

    fake.writes.length = 0;
    expect(await repository.saveSetup(event, added, 1)).toBe(2);
    expect(fake.writes).toEqual([setupPath]);
  });

  it('rejects invalid stored assignments and deletes setup with its event', async () => {
    const repository = TestBed.inject(FirebaseTournamentEventsRepository);
    const onError = vi.fn();
    repository.watchSetup(event, vi.fn(), onError);
    fake.callback?.({
      exists: () => true,
      data: () => ({ revision: 1, teams: [{ name: '', group: 1 }] }),
    });

    expect(onError).toHaveBeenCalledOnce();

    fake.documents.set(setupPath, { revision: 1, teams });
    fake.documents.set('event-names/n-tournoi', { eventId: event.id });
    await repository.deleteEvent(event.id);
    expect(fake.writes).toEqual(['events/event-1', 'event-names/n-tournoi', setupPath]);
    expect(fake.documents.has(setupPath)).toBe(false);
  });

  it('saves and reads the frozen final bracket and its first score in one setup revision', async () => {
    const repository = TestBed.inject(FirebaseTournamentEventsRepository);
    const assigned = [
      { name: 'A', group: 1 },
      { name: 'B', group: 1 },
    ];
    const poolScores = [{ first: 0, second: 1, scoreA: 13, scoreB: 3 }];
    const result = createFinalBrackets(assigned, poolScores);
    if (result.status !== 'ready') throw new Error(result.status);
    const finalScores = [{ bracket: 0, match: 1, scoreA: 13, scoreB: 3 }];

    await expect(
      repository.saveSetup(event, assigned, 0, poolScores, result.brackets, finalScores),
    ).resolves.toBe(1);
    expect(fake.documents.get(setupPath)).toEqual({
      revision: 1,
      teams: assigned,
      scores: poolScores,
      finalBrackets: result.brackets.map((bracket) => ({
        ...bracket,
        rounds: bracket.rounds.map((matches) => ({ matches })),
      })),
      finalScores,
    });

    const onSetup = vi.fn();
    repository.watchSetup(event, onSetup, vi.fn());
    fake.callback?.({ exists: () => true, data: () => fake.documents.get(setupPath) ?? {} });
    expect(onSetup).toHaveBeenCalledWith({
      revision: 1,
      teams: assigned,
      scores: poolScores,
      finalBrackets: result.brackets,
      finalScores,
    });
  });

  it('round-trips match scores, rejects a draw and removes cleared scores', async () => {
    const repository = TestBed.inject(FirebaseTournamentEventsRepository);
    const assigned = [
      { name: 'A', group: 1 },
      { name: 'B', group: 1 },
    ];
    const match = { first: 0, second: 1, scoreA: 13, scoreB: 3 };
    await expect(repository.saveSetup(event, assigned, 0, [match])).resolves.toBe(1);
    const onSetup = vi.fn();
    repository.watchSetup(event, onSetup, vi.fn());
    fake.callback?.({ exists: () => true, data: () => fake.documents.get(setupPath) ?? {} });
    expect(onSetup).toHaveBeenCalledWith({ revision: 1, teams: assigned, scores: [match] });

    await expect(
      repository.saveSetup(event, assigned, 1, [{ ...match, scoreB: 13 }]),
    ).rejects.toThrow(RangeError);
    await expect(repository.saveSetup(event, assigned, 1, [])).resolves.toBe(2);
    expect(fake.documents.get(setupPath)).toEqual({ revision: 2, teams: assigned });
  });
});
