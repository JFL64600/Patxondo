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
  mergeClips,
  planPassage,
  type KaraokeClip,
  type KaraokeEvent,
  type KaraokeEventSummary,
  type KaraokeParticipant,
  type KaraokePassage,
  type KaraokePlannedPassage,
} from './karaoke-event';
import { isRecord } from '../../../core/validation/is-record';
import { normalizeName, validateParticipantName } from './karaokondo-session';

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
export const SOURCE_FOLDER_MAX_LENGTH = 255;
// Keep in sync with firestore.karaokondo.rules; these caps limit document growth.
export const MAX_CLIPS = 3000;
export const MAX_PARTICIPANTS = 200;
export const MAX_PROGRAMME = 200;
export const MAX_HISTORY = 2000;

export interface KaraokeEventsRepository {
  list(): Observable<readonly KaraokeEventSummary[]>;
  observe(id: string): Observable<KaraokeEvent | null>;
  create(name: string, sourceFolder: string, clips: readonly KaraokeClip[]): Promise<string>;
  remove(id: string): Promise<void>;
  addParticipant(id: string, name: string): Promise<void>;
  renameParticipant(id: string, participantId: string, name: string): Promise<void>;
  removeParticipant(id: string, participantId: string): Promise<void>;
  schedulePassage(id: string, clipId: string, participantIds: readonly string[]): Promise<void>;
  finishPassage(id: string, passageId: string): Promise<void>;
  /** Replaces the catalogue with a new scan of the event's own source folder. */
  refreshClips(
    id: string,
    sourceFolder: string,
    clips: readonly KaraokeClip[],
  ): Promise<{ added: number; removed: number }>;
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

function isParticipant(item: unknown): item is KaraokeParticipant {
  return isRecord(item) && typeof item['id'] === 'string' && typeof item['name'] === 'string';
}

function hasPassageDetails(item: unknown): item is KaraokePlannedPassage {
  return (
    isRecord(item) &&
    typeof item['id'] === 'string' &&
    typeof item['clipTitle'] === 'string' &&
    typeof item['artist'] === 'string' &&
    Array.isArray(item['singers']) &&
    item['singers'].every((name: unknown) => typeof name === 'string')
  );
}

function isPassage(item: unknown): item is KaraokePassage {
  return (
    isRecord(item) &&
    typeof item['playedAt'] === 'number' &&
    Math.abs(item['playedAt']) <= 8.64e15 &&
    hasPassageDetails(item)
  );
}

function summary(id: string, data: Record<string, unknown>): KaraokeEventSummary {
  if (typeof data['name'] !== 'string' || typeof data['clipCount'] !== 'number') {
    throw new Error('Invalid Karaokondo event summary');
  }
  return { id, name: data['name'], clipCount: data['clipCount'] };
}

function readEvent(id: string, data: Record<string, unknown>): KaraokeEvent {
  const { sourceFolder, clips, participants, programme = [], history } = data;
  if (
    typeof sourceFolder !== 'string' ||
    !Array.isArray(clips) ||
    !clips.every(isClip) ||
    !Array.isArray(participants) ||
    !participants.every(isParticipant) ||
    !Array.isArray(programme) ||
    !programme.every((item: unknown) => hasPassageDetails(item) && !('playedAt' in item)) ||
    !Array.isArray(history) ||
    !history.every(isPassage)
  ) {
    throw new Error('Invalid Karaokondo event data');
  }
  return { ...summary(id, data), sourceFolder, clips, participants, programme, history };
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
    const participantId = crypto.randomUUID();
    await this.change(id, (event) => {
      const valid = validateParticipantName(
        name,
        new Set(event.participants.map((person) => normalizeName(person.name))),
      );
      if (typeof valid === 'string') throw new Error(valid);
      if (event.participants.length >= MAX_PARTICIPANTS) throw new KaraokeTooLarge();
      return { participants: [...event.participants, { id: participantId, name: valid.name }] };
    });
  }

  async removeParticipant(id: string, participantId: string): Promise<void> {
    await this.change(id, (event) => ({
      participants: event.participants.filter((person) => person.id !== participantId),
    }));
  }

  async renameParticipant(id: string, participantId: string, name: string): Promise<void> {
    await this.change(id, (event) => {
      if (!event.participants.some((person) => person.id === participantId)) {
        throw new Error('Karaokondo participant no longer exists');
      }
      const valid = validateParticipantName(
        name,
        new Set(
          event.participants
            .filter((person) => person.id !== participantId)
            .map((person) => normalizeName(person.name)),
        ),
      );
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
    participantIds: readonly string[],
  ): Promise<void> {
    const passageId = crypto.randomUUID();
    await this.change(id, (event) => {
      if (event.programme.length >= MAX_PROGRAMME) throw new KaraokeTooLarge();
      return {
        programme: [...event.programme, planPassage(event, clipId, participantIds, passageId)],
      };
    });
  }

  async finishPassage(id: string, passageId: string): Promise<void> {
    const playedAt = Date.now();
    await this.change(id, (event) => {
      const [passage, ...remaining] = event.programme;
      if (passage?.id !== passageId) throw new Error('Karaokondo passage is not first');
      if (event.history.length >= MAX_HISTORY) throw new KaraokeTooLarge();
      return {
        programme: remaining,
        history: [...event.history, { ...passage, playedAt }],
      };
    });
  }

  async refreshClips(
    id: string,
    sourceFolder: string,
    clips: readonly KaraokeClip[],
  ): Promise<{ added: number; removed: number }> {
    if (!clips.length) throw new Error('Invalid catalogue');
    if (clips.length > MAX_CLIPS) throw new KaraokeTooLarge();
    let counts = { added: 0, removed: 0 };
    await this.change(id, (event) => {
      if (event.sourceFolder !== sourceFolder) throw new KaraokeFolderMismatch();
      const merged = mergeClips(event.clips, clips);
      counts = { added: merged.added, removed: merged.removed };
      return { clips: merged.clips, clipCount: merged.clips.length };
    });
    return counts;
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
      Pick<KaraokeEvent, 'participants' | 'programme' | 'history' | 'clips' | 'clipCount'>
    >,
  ): Promise<void> {
    const db = this.database();
    const ref = doc(db, COLLECTION, id);
    await runTransaction(db, async (transaction) => {
      const snapshot = await transaction.get(ref);
      if (!snapshot.exists()) throw new Error('Karaokondo event no longer exists');
      transaction.update(ref, update(readEvent(id, snapshot.data())));
    });
  }
}
