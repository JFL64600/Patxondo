import { InjectionToken, inject, isDevMode } from '@angular/core';
import { getApps, initializeApp, type FirebaseOptions } from 'firebase/app';
import {
  collection,
  connectFirestoreEmulator,
  doc,
  getFirestore,
  onSnapshot,
  runTransaction,
  setDoc,
  type Firestore,
} from 'firebase/firestore';
import { Observable } from 'rxjs';
import { firebaseConfig } from '../../../core/firebase/firebase.config';
import {
  drawPassage,
  mergeClips,
  planPassage,
  plannedSingerNames,
  type KaraokeClip,
  type KaraokeEvent,
  type KaraokeEventSummary,
  type KaraokePassage,
  type KaraokePlannedPassage,
} from './karaoke-event';
import { isRecord } from '../../../core/validation/is-record';
import { validateParticipantName } from './karaoke-participant-name';

const karaokondoConfig: FirebaseOptions = {
  apiKey: 'AIzaSyCZl8dseYb_sqfr8bXb0GnqeY01ibei-Hc',
  authDomain: 'karaokondo.firebaseapp.com',
  projectId: 'karaokondo',
  storageBucket: 'karaokondo.firebasestorage.app',
  messagingSenderId: '172145439533',
  appId: '1:172145439533:web:115cbdd7aa3652bff959a4',
};
const APP_NAME = 'karaokondo';
const COLLECTION = 'events';

export class KaraokeNotConfigured extends Error {}
export class KaraokeFolderMismatch extends Error {}
export class KaraokeTooLarge extends Error {}
export const EVENT_NAME_MAX_LENGTH = 120;
const SOURCE_FOLDER_MAX_LENGTH = 255;
// Keep in sync with firestore.karaokondo.rules; these caps limit document growth.
const MAX_CLIPS = 3000;
const MAX_PARTICIPANTS = 200;
export const MAX_PROGRAMME = 500;
const MAX_HISTORY = 2000;

export interface KaraokeEventsRepository {
  list(): Observable<readonly KaraokeEventSummary[]>;
  observe(id: string): Observable<KaraokeEvent | null>;
  create(name: string, sourceFolder: string, clips: readonly KaraokeClip[]): Promise<string>;
  remove(id: string): Promise<void>;
  addParticipant(id: string, name: string): Promise<void>;
  renameParticipant(id: string, participantId: number, name: string): Promise<void>;
  removeParticipant(id: string, participantId: number): Promise<void>;
  schedulePassage(id: string, clipId: string, participantIds: readonly number[]): Promise<void>;
  drawRandomPassage(id: string): Promise<void>;
  finishPassage(id: string, passageId: string): Promise<void>;
  removePassage(id: string, passageId: string): Promise<void>;
  /** Replaces the catalogue with a new scan of the event's own source folder. */
  refreshClips(id: string, sourceFolder: string, clips: readonly KaraokeClip[]): Promise<void>;
}

const KARAOKE_FIRESTORE = new InjectionToken<Firestore | null>('Karaokondo Firestore', {
  providedIn: 'root',
  factory: () => {
    // Opt-in only, so local development uses the shared karaokondo project by default.
    const emulate =
      isDevMode() &&
      ['localhost', '127.0.0.1'].includes(location.hostname) &&
      localStorage.getItem('karaokondo.emulator') === 'on';
    const options = emulate
      ? { projectId: 'demo-karaokondo', apiKey: 'demo-key' }
      : karaokondoConfig;
    if (!options?.projectId || options.projectId === firebaseConfig.projectId) return null;
    const existing = getApps().find(({ name }) => name === APP_NAME);
    if (existing) return getFirestore(existing);
    const db = getFirestore(initializeApp(options, APP_NAME));
    if (emulate) connectFirestoreEmulator(db, '127.0.0.1', 8085);
    return db;
  },
});

export const KARAOKE_EVENTS = new InjectionToken<KaraokeEventsRepository>('Karaokondo events', {
  providedIn: 'root',
  factory: () => new FirestoreKaraokeEvents(inject(KARAOKE_FIRESTORE)),
});

function isClip(item: unknown): item is KaraokeClip {
  return (
    isRecord(item) &&
    typeof item['id'] === 'string' &&
    typeof item['filename'] === 'string' &&
    typeof item['title'] === 'string' &&
    typeof item['artist'] === 'string'
  );
}

function isParticipantId(id: unknown): id is number {
  return typeof id === 'number' && Number.isSafeInteger(id) && id > 0;
}

function isParticipant(item: unknown): item is { id: string | number; name: string } {
  return (
    isRecord(item) &&
    (typeof item['id'] === 'string' || isParticipantId(item['id'])) &&
    typeof item['name'] === 'string'
  );
}

function isNameList(value: unknown): value is string[] {
  return Array.isArray(value) && value.every((name: unknown) => typeof name === 'string');
}

type PassageDetails = Omit<KaraokePassage, 'singers' | 'playedAt'>;

function hasPassageDetails(item: unknown): item is PassageDetails & Record<string, unknown> {
  return (
    isRecord(item) &&
    typeof item['id'] === 'string' &&
    (item['clipId'] === undefined || typeof item['clipId'] === 'string') &&
    (item['melee'] === undefined || typeof item['melee'] === 'boolean') &&
    typeof item['clipTitle'] === 'string' &&
    typeof item['artist'] === 'string'
  );
}

function isPassage(item: unknown): item is KaraokePassage {
  return (
    hasPassageDetails(item) &&
    typeof item['playedAt'] === 'number' &&
    Math.abs(item['playedAt']) <= 8.64e15 &&
    isNameList(item['singers'])
  );
}

function isStoredPlannedPassage(
  item: unknown,
): item is KaraokePlannedPassage | (PassageDetails & { singers: readonly string[] }) {
  return (
    hasPassageDetails(item) &&
    !('playedAt' in item) &&
    ('singerIds' in item
      ? Array.isArray(item['singerIds']) &&
        item['singerIds'].every(isParticipantId) &&
        (item['legacySingers'] === undefined || isNameList(item['legacySingers']))
      : isNameList(item['singers']))
  );
}

function summary(id: string, data: Record<string, unknown>): KaraokeEventSummary {
  if (typeof data['name'] !== 'string' || typeof data['clipCount'] !== 'number') {
    throw new Error('Invalid Karaokondo event summary');
  }
  return { id, name: data['name'], clipCount: data['clipCount'] };
}

function readEvent(id: string, data: Record<string, unknown>): KaraokeEvent {
  const { sourceFolder, clips, participants, programme = [], history, nextParticipantId } = data;
  if (
    typeof sourceFolder !== 'string' ||
    !Array.isArray(clips) ||
    !clips.every(isClip) ||
    !Array.isArray(participants) ||
    !participants.every(isParticipant) ||
    !Array.isArray(programme) ||
    !programme.every(isStoredPlannedPassage) ||
    !Array.isArray(history) ||
    !history.every(isPassage)
  ) {
    throw new Error('Invalid Karaokondo event data');
  }
  const legacy = nextParticipantId === undefined;
  const nextId = legacy ? participants.length + 1 : nextParticipantId;
  if (!isParticipantId(nextId)) throw new Error('Invalid Karaokondo participant sequence');
  const people = participants.map(({ id, name }, index) => {
    if (legacy ? typeof id !== 'string' : !isParticipantId(id) || id >= nextId) {
      throw new Error('Invalid Karaokondo participant ID');
    }
    return { id: typeof id === 'string' ? index + 1 : id, name };
  });
  if (new Set(people.map(({ id }) => id)).size !== people.length) {
    throw new Error('Invalid Karaokondo participant sequence');
  }
  const idByName = new Map(people.map(({ id, name }) => [name, id]));
  const planned = programme.map((entry): KaraokePlannedPassage => {
    if ('singerIds' in entry) return entry;
    const { singers, ...details } = entry;
    const singerIds: number[] = [];
    const legacySingers: string[] = [];
    for (const name of singers) {
      const singerId = idByName.get(name);
      if (singerId === undefined) legacySingers.push(name);
      else singerIds.push(singerId);
    }
    return { ...details, singerIds, ...(legacySingers.length && { legacySingers }) };
  });
  return {
    ...summary(id, data),
    sourceFolder,
    clips,
    participants: people,
    nextParticipantId: nextId,
    programme: planned,
    history,
  };
}

class FirestoreKaraokeEvents implements KaraokeEventsRepository {
  constructor(private readonly db: Firestore | null) {}

  list(): Observable<readonly KaraokeEventSummary[]> {
    return new Observable((subscriber) =>
      onSnapshot(
        collection(this.database(), COLLECTION),
        { includeMetadataChanges: true },
        (snapshot) => {
          if (snapshot.metadata.hasPendingWrites) return;
          try {
            subscriber.next(
              snapshot.docs
                .map((item) => summary(item.id, item.data()))
                .sort((a, b) => a.name.localeCompare(b.name) || a.id.localeCompare(b.id)),
            );
          } catch (error) {
            subscriber.error(error);
          }
        },
        (error) => subscriber.error(error),
      ),
    );
  }

  observe(id: string): Observable<KaraokeEvent | null> {
    return new Observable((subscriber) =>
      onSnapshot(
        doc(this.database(), COLLECTION, id),
        (snapshot) => {
          try {
            subscriber.next(snapshot.exists() ? readEvent(id, snapshot.data()) : null);
          } catch (error) {
            subscriber.error(error);
          }
        },
        (error) => subscriber.error(error),
      ),
    );
  }

  async create(name: string, sourceFolder: string, clips: readonly KaraokeClip[]): Promise<string> {
    const trimmed = name.trim();
    if (
      !trimmed ||
      trimmed.length > EVENT_NAME_MAX_LENGTH ||
      !sourceFolder ||
      sourceFolder.length > SOURCE_FOLDER_MAX_LENGTH ||
      !clips.length
    ) {
      throw new Error('Invalid event');
    }
    if (clips.length > MAX_CLIPS) throw new KaraokeTooLarge();
    const id = crypto.randomUUID();
    await setDoc(doc(this.database(), COLLECTION, id), {
      name: trimmed,
      sourceFolder,
      clipCount: clips.length,
      clips,
      participants: [],
      nextParticipantId: 1,
      history: [],
    });
    return id;
  }

  async remove(id: string): Promise<void> {
    const db = this.database();
    const ref = doc(db, COLLECTION, id);
    // Keep the event visible until Firestore commits the deletion.
    await runTransaction(db, async (transaction) => {
      transaction.delete(ref);
    });
  }

  async addParticipant(id: string, name: string): Promise<void> {
    await this.change(id, (event) => {
      const valid = validateParticipantName(name, event.participants);
      if (typeof valid === 'string') throw new Error(valid);
      const participantId = event.nextParticipantId;
      if (
        event.participants.length >= MAX_PARTICIPANTS ||
        participantId === Number.MAX_SAFE_INTEGER
      ) {
        throw new KaraokeTooLarge();
      }
      return {
        participants: [...event.participants, { id: participantId, name: valid.name }],
        nextParticipantId: participantId + 1,
      };
    });
  }

  async removeParticipant(id: string, participantId: number): Promise<void> {
    await this.change(id, (event) => {
      return {
        participants: event.participants.filter((person) => person.id !== participantId),
        programme: event.programme.flatMap((passage) => {
          if (!passage.singerIds.includes(participantId)) return [passage];
          const singerIds = passage.singerIds.filter((singerId) => singerId !== participantId);
          return singerIds.length || passage.legacySingers?.length
            ? [{ ...passage, singerIds }]
            : [];
        }),
      };
    });
  }

  async renameParticipant(id: string, participantId: number, name: string): Promise<void> {
    await this.change(id, (event) => {
      const participant = event.participants.find((person) => person.id === participantId);
      if (!participant) {
        throw new Error('Karaokondo participant no longer exists');
      }
      const valid = validateParticipantName(name, event.participants, participantId);
      if (typeof valid === 'string') throw new Error(valid);
      return {
        participants: event.participants.map((person) =>
          person.id === participantId ? { ...person, name: valid.name } : person,
        ),
      };
    });
  }

  async schedulePassage(
    id: string,
    clipId: string,
    participantIds: readonly number[],
  ): Promise<void> {
    const passageId = crypto.randomUUID();
    await this.change(id, (event) => {
      if (event.programme.length >= MAX_PROGRAMME) throw new KaraokeTooLarge();
      return {
        programme: [...event.programme, planPassage(event, clipId, participantIds, passageId)],
      };
    });
  }

  async drawRandomPassage(id: string): Promise<void> {
    const passageId = crypto.randomUUID();
    await this.change(id, (event) => {
      if (event.programme.length >= MAX_PROGRAMME) throw new KaraokeTooLarge();
      return { programme: [drawPassage(event, passageId), ...event.programme] };
    });
  }

  async finishPassage(id: string, passageId: string): Promise<void> {
    const playedAt = Date.now();
    await this.change(id, (event) => {
      const [passage, ...remaining] = event.programme;
      if (passage?.id !== passageId) throw new Error('Karaokondo passage is not first');
      if (event.history.length >= MAX_HISTORY) throw new KaraokeTooLarge();
      const { singerIds, legacySingers, ...details } = passage;
      const singers = plannedSingerNames(
        { ...details, singerIds, legacySingers },
        event.participants,
      );
      return {
        programme: remaining,
        history: [...event.history, { ...details, singers, playedAt }],
      };
    });
  }

  async removePassage(id: string, passageId: string): Promise<void> {
    await this.change(id, (event) => ({
      programme: event.programme.filter((passage) => passage.id !== passageId),
    }));
  }

  async refreshClips(
    id: string,
    sourceFolder: string,
    clips: readonly KaraokeClip[],
  ): Promise<void> {
    if (!clips.length) throw new Error('Invalid catalogue');
    if (clips.length > MAX_CLIPS) throw new KaraokeTooLarge();
    await this.change(id, (event) => {
      if (event.sourceFolder !== sourceFolder) throw new KaraokeFolderMismatch();
      return { clips: mergeClips(event.clips, clips), clipCount: clips.length };
    });
  }

  private database(): Firestore {
    if (!this.db) throw new KaraokeNotConfigured();
    return this.db;
  }

  private async change(
    id: string,
    update: (
      event: KaraokeEvent,
    ) => Partial<
      Pick<
        KaraokeEvent,
        'participants' | 'nextParticipantId' | 'programme' | 'history' | 'clips' | 'clipCount'
      >
    >,
  ): Promise<void> {
    const db = this.database();
    const ref = doc(db, COLLECTION, id);
    await runTransaction(db, async (transaction) => {
      const snapshot = await transaction.get(ref);
      if (!snapshot.exists()) throw new Error('Karaokondo event no longer exists');
      const data = snapshot.data();
      const event = readEvent(id, data);
      const migration =
        data['nextParticipantId'] === undefined
          ? {
              participants: event.participants,
              programme: event.programme,
              nextParticipantId: event.nextParticipantId,
            }
          : {};
      transaction.update(ref, { ...migration, ...update(event) });
    });
  }
}
