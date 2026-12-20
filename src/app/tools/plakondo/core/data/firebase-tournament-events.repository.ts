import { inject, Injectable } from '@angular/core';
import {
  collection,
  doc,
  onSnapshot,
  orderBy,
  query,
  runTransaction,
  type DocumentData,
} from 'firebase/firestore';
import { FIRESTORE } from '../../../../core/firebase/firebase.tokens';
import {
  createEmptyTeams,
  isEventMatchScore,
  validateEventScores,
  validateEventTeams,
  type EventMatchScore,
  type EventTeam,
  type EventTeamSetup,
} from '../tournament/event-teams';
import {
  isFinalBracket,
  isFinalBracketScore,
  validateFinalBracketScores,
  type FinalBracket,
  type FinalBracketScore,
} from '../tournament/final-brackets';
import {
  isSupportedTeamCount,
  isValidEventName,
  isValidTeamCount,
} from '../tournament/event-validation';
import {
  DuplicateTournamentEventError,
  EventSetupConflictError,
  type NewTournamentEvent,
  type TournamentEvent,
  type TournamentEventsRepository,
} from './tournament-events.repository';

@Injectable()
export class FirebaseTournamentEventsRepository implements TournamentEventsRepository {
  private readonly firestore = inject(FIRESTORE);
  private readonly events = collection(this.firestore, 'events');

  watchEvents(
    onEvents: (events: readonly TournamentEvent[]) => void,
    onError: (error: unknown) => void,
  ): () => void {
    return onSnapshot(
      query(this.events, orderBy('name')),
      (snapshot) => {
        let events: readonly TournamentEvent[];
        try {
          events = mapTournamentEvents(snapshot.docs);
        } catch (error) {
          onError(error);
          return;
        }
        onEvents(events);
      },
      onError,
    );
  }

  async createEvent(event: NewTournamentEvent): Promise<TournamentEvent> {
    const name = event.name.trim();
    if (!isValidEventName(name)) {
      throw new RangeError('An event name must contain 1 to 80 characters.');
    }
    if (!isSupportedTeamCount(event.teamCount)) {
      throw new RangeError('The team count must be an integer between 1 and 64.');
    }

    const id = globalThis.crypto.randomUUID();
    const eventRef = doc(this.events, id);
    const nameRef = doc(this.firestore, 'event-names', eventNameKey(name));
    const setupRef = doc(eventRef, 'setup', 'current');
    await runTransaction(this.firestore, async (transaction) => {
      if ((await transaction.get(nameRef)).exists()) {
        throw new DuplicateTournamentEventError();
      }
      transaction.set(nameRef, { eventId: id });
      transaction.set(eventRef, { name, teamCount: event.teamCount });
      transaction.set(setupRef, { revision: 1, teams: createEmptyTeams(event.teamCount) });
    });
    return { id, name, teamCount: event.teamCount };
  }

  async deleteEvent(id: string): Promise<void> {
    const eventRef = doc(this.events, id);
    await runTransaction(this.firestore, async (transaction) => {
      const eventSnapshot = await transaction.get(eventRef);
      if (!eventSnapshot.exists()) {
        throw new Error('The event no longer exists.');
      }

      const event = mapTournamentEvent(eventSnapshot.id, eventSnapshot.data());
      const nameRef = doc(this.firestore, 'event-names', eventNameKey(event.name));
      const nameSnapshot = await transaction.get(nameRef);
      const setupRef = doc(eventRef, 'setup', 'current');
      const setupSnapshot = await transaction.get(setupRef);
      if (nameSnapshot.exists() && nameSnapshot.data()['eventId'] !== id) {
        throw new Error('The event name is reserved by a different event.');
      }

      transaction.delete(eventRef);
      if (nameSnapshot.exists()) {
        transaction.delete(nameRef);
      }
      if (setupSnapshot.exists()) {
        transaction.delete(setupRef);
      }
    });
  }

  watchSetup(
    event: TournamentEvent,
    onSetup: (setup: EventTeamSetup | null) => void,
    onError: (error: unknown) => void,
  ): () => void {
    return onSnapshot(
      doc(this.events, event.id, 'setup', 'current'),
      (snapshot) => {
        let setup: EventTeamSetup | null;
        try {
          setup = snapshot.exists() ? mapEventSetup(snapshot.data()) : null;
        } catch (error) {
          onError(error);
          return;
        }
        onSetup(setup);
      },
      onError,
    );
  }

  async saveSetup(
    event: TournamentEvent,
    teams: readonly EventTeam[],
    revision: number,
    scores: readonly EventMatchScore[] = [],
    finalBrackets?: readonly FinalBracket[],
    finalScores?: readonly FinalBracketScore[],
  ): Promise<number> {
    validateEventTeams(teams, teams.length);
    validateEventScores(teams, scores);
    if (finalBrackets) validateFinalBracketScores(finalBrackets, finalScores ?? []);
    else if (finalScores?.length) throw new RangeError('Final scores require a saved bracket.');
    if (!Number.isSafeInteger(revision) || revision < 0) {
      throw new RangeError('The revision must be a non-negative integer.');
    }
    if (!Number.isSafeInteger(revision + 1)) {
      throw new RangeError('The revision cannot be incremented.');
    }
    const eventRef = doc(this.events, event.id);
    const setupRef = doc(eventRef, 'setup', 'current');
    return runTransaction(this.firestore, async (transaction) => {
      const eventSnapshot = await transaction.get(eventRef);
      if (!eventSnapshot.exists()) throw new Error('The event no longer exists.');
      const currentEvent = mapTournamentEvent(eventSnapshot.id, eventSnapshot.data());

      const snapshot = await transaction.get(setupRef);
      const current = snapshot.exists() ? mapEventSetup(snapshot.data()) : null;
      if ((current?.revision ?? 0) !== revision) throw new EventSetupConflictError();
      const nextRevision = revision + 1;
      const savedBrackets = finalBrackets ?? current?.finalBrackets;
      const savedFinalScores = finalScores ?? current?.finalScores;
      if (currentEvent.teamCount !== teams.length) {
        transaction.set(eventRef, { name: currentEvent.name, teamCount: teams.length });
      }
      transaction.set(setupRef, {
        revision: nextRevision,
        teams: [...teams],
        ...(scores.length ? { scores: [...scores] } : {}),
        ...(savedBrackets
          ? {
              finalBrackets: savedBrackets.map((bracket) => ({
                ...bracket,
                rounds: bracket.rounds.map((matches) => ({ matches })),
              })),
            }
          : {}),
        ...(savedFinalScores?.length ? { finalScores: [...savedFinalScores] } : {}),
      });
      return nextRevision;
    });
  }
}

export function eventNameKey(name: string): string {
  const normalized = name.replace(/[A-ZÀÁÂÄÇÈÉÊËÌÍÎÏÑÒÓÔÖÙÚÛÜŸŒ]/g, (letter) =>
    letter.toLowerCase(),
  );
  return `n-${normalized.replaceAll('%', '%25').replaceAll('/', '%2F')}`;
}

export function mapTournamentEvents(
  documents: readonly { readonly id: string; data(): DocumentData }[],
): readonly TournamentEvent[] {
  return documents.map((document) => mapTournamentEvent(document.id, document.data()));
}

function mapTournamentEvent(id: string, data: DocumentData): TournamentEvent {
  if (
    typeof data['name'] !== 'string' ||
    !data['name'].trim() ||
    !isValidTeamCount(data['teamCount'])
  ) {
    throw new Error(`Tournament event "${id}" has invalid data.`);
  }

  return { id, name: data['name'], teamCount: data['teamCount'] };
}

function mapEventSetup(data: DocumentData): EventTeamSetup {
  if (
    typeof data['revision'] !== 'number' ||
    !Number.isSafeInteger(data['revision']) ||
    data['revision'] < 1 ||
    !Array.isArray(data['teams'])
  ) {
    throw new Error('The event team setup has invalid data.');
  }
  const teams: EventTeam[] = data['teams'].map((team: unknown) => {
    if (
      typeof team !== 'object' ||
      team === null ||
      !('name' in team) ||
      typeof team.name !== 'string' ||
      !('group' in team) ||
      (team.group !== null && typeof team.group !== 'number')
    ) {
      throw new Error('The event team setup has invalid data.');
    }
    return { name: team.name, group: team.group };
  });
  validateEventTeams(teams, teams.length);
  const scores: unknown = data['scores'];
  if (scores !== undefined && (!Array.isArray(scores) || !scores.every(isEventMatchScore))) {
    throw new Error('The event setup has invalid match scores.');
  }
  if (scores !== undefined) validateEventScores(teams, scores);
  const rawFinalBrackets: unknown = data['finalBrackets'];
  const finalBrackets = readFinalBrackets(rawFinalBrackets);
  const rawFinalScores: unknown = data['finalScores'];
  const finalScores =
    Array.isArray(rawFinalScores) && rawFinalScores.every(isFinalBracketScore)
      ? rawFinalScores.filter(isFinalBracketScore)
      : undefined;
  if (rawFinalScores !== undefined && finalScores === undefined) {
    throw new Error('The event setup has invalid final scores.');
  }

  function readFinalBrackets(value: unknown): readonly FinalBracket[] | undefined {
    if (value === undefined) return undefined;
    if (!Array.isArray(value)) throw new Error('The event setup has invalid final brackets.');
    return value.map((bracket: unknown) => {
      if (
        typeof bracket !== 'object' ||
        bracket === null ||
        !('rounds' in bracket) ||
        !Array.isArray(bracket.rounds)
      ) {
        throw new Error('The event setup has invalid final brackets.');
      }
      const rounds = bracket.rounds.map((round: unknown) =>
        typeof round === 'object' && round !== null && 'matches' in round ? round.matches : round,
      );
      const decoded = { ...bracket, rounds };
      if (!isFinalBracket(decoded)) throw new Error('The event setup has invalid final brackets.');
      return decoded;
    });
  }
  if (finalScores !== undefined && finalBrackets === undefined) {
    throw new Error('The event setup has final scores without saved brackets.');
  }
  if (finalBrackets !== undefined) {
    validateFinalBracketScores(finalBrackets, finalScores ?? []);
  }
  return {
    revision: data['revision'],
    teams,
    ...(scores !== undefined ? { scores } : {}),
    ...(finalBrackets !== undefined ? { finalBrackets } : {}),
    ...(finalScores !== undefined ? { finalScores } : {}),
  };
}
