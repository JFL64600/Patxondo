import { InjectionToken, inject, isDevMode } from '@angular/core';
import { getApps, initializeApp, type FirebaseOptions } from 'firebase/app';
import {
  addDoc,
  collection,
  connectFirestoreEmulator,
  doc,
  getFirestore,
  onSnapshot,
  runTransaction,
  type Firestore,
} from 'firebase/firestore';
import { Observable } from 'rxjs';
import { firebaseConfig } from '../../../core/firebase/firebase.config';
import {
  createPassage,
  type KaraokeClip,
  type KaraokeEvent,
  type KaraokeEventSummary,
  type KaraokeParticipant,
  type KaraokePassage,
} from './karaoke-event';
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
const COLLECTION = 'karaoke-events';

export class KaraokeNotConfigured extends Error {}

export interface KaraokeEventsRepository {
  list(): Observable<readonly KaraokeEventSummary[]>;
  observe(id: string): Observable<KaraokeEvent | null>;
  create(name: string, clips: readonly KaraokeClip[]): Promise<string>;
  remove(id: string): Promise<void>;
  addParticipant(id: string, name: string): Promise<void>;
  removeParticipant(id: string, participantId: string): Promise<void>;
  recordPassage(id: string, clipId: string, participantIds: readonly string[]): Promise<void>;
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

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null;
}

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

function isPassage(item: unknown): item is KaraokePassage {
  return (
    isRecord(item) &&
    typeof item['id'] === 'string' &&
    typeof item['clipTitle'] === 'string' &&
    typeof item['artist'] === 'string' &&
    typeof item['playedAt'] === 'number' &&
    Math.abs(item['playedAt']) <= 8.64e15 &&
    Array.isArray(item['singers']) &&
    item['singers'].every((name: unknown) => typeof name === 'string')
  );
}

function summary(id: string, data: Record<string, unknown>): KaraokeEventSummary {
  if (typeof data['name'] !== 'string' || typeof data['clipCount'] !== 'number') {
    throw new Error('Invalid Karaokondo event summary');
  }
  return { id, name: data['name'], clipCount: data['clipCount'] };
}

function readEvent(id: string, data: Record<string, unknown>): KaraokeEvent {
  const { clips, participants, history } = data;
  if (
    !Array.isArray(clips) ||
    !clips.every(isClip) ||
    !Array.isArray(participants) ||
    !participants.every(isParticipant) ||
    !Array.isArray(history) ||
    !history.every(isPassage)
  ) {
    throw new Error('Invalid Karaokondo event data');
  }
  return { ...summary(id, data), clips, participants, history };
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

  async create(name: string, clips: readonly KaraokeClip[]): Promise<string> {
    const trimmed = name.trim();
    if (!trimmed || trimmed.length > 120 || !clips.length) throw new Error('Invalid event');
    const created = await addDoc(collection(this.database(), COLLECTION), {
      name: trimmed,
      clipCount: clips.length,
      clips,
      participants: [],
      history: [],
    });
    return created.id;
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
      return { participants: [...event.participants, { id: participantId, name: valid.name }] };
    });
  }

  async removeParticipant(id: string, participantId: string): Promise<void> {
    await this.change(id, (event) => ({
      participants: event.participants.filter((person) => person.id !== participantId),
    }));
  }

  async recordPassage(
    id: string,
    clipId: string,
    participantIds: readonly string[],
  ): Promise<void> {
    const passageId = crypto.randomUUID();
    const playedAt = Date.now();
    await this.change(id, (event) => ({
      history: [
        ...event.history,
        createPassage(event, clipId, participantIds, passageId, playedAt),
      ],
    }));
  }

  private database(): Firestore {
    if (!this.db) throw new KaraokeNotConfigured();
    return this.db;
  }

  private async change(
    id: string,
    update: (
      event: KaraokeEvent,
    ) => Pick<KaraokeEvent, 'participants'> | Pick<KaraokeEvent, 'history'>,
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
