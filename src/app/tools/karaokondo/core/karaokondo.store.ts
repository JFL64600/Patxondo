import { DOCUMENT } from '@angular/common';
import { Injectable, inject, signal } from '@angular/core';
import {
  validateParticipantName,
  type Participant,
  type Round,
  type Session,
} from './karaokondo-session';

const STORAGE_KEY = 'patxondo.karaokondo.v1';
const EMPTY_SESSION: Session = { participants: [], history: [], cycle: [] };

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null;
}

function isParticipant(value: unknown): value is Participant {
  return (
    isRecord(value) && typeof value['name'] === 'string' && typeof value['present'] === 'boolean'
  );
}

function isRound(value: unknown): value is Round {
  if (!isRecord(value) || typeof value['singer'] !== 'string') return false;
  const song = value['song'];
  return (
    isRecord(song) &&
    typeof song['id'] === 'string' &&
    typeof song['title'] === 'string' &&
    typeof song['artist'] === 'string'
  );
}

function isSession(value: unknown): value is Session {
  if (
    !isRecord(value) ||
    !Array.isArray(value['participants']) ||
    !Array.isArray(value['history']) ||
    !value['history'].every(isRound) ||
    !Array.isArray(value['cycle'])
  ) {
    return false;
  }

  const keys = new Set<string>();
  const names = new Set<string>();
  for (const participant of value['participants']) {
    if (!isParticipant(participant)) return false;
    const result = validateParticipantName(participant.name, keys);
    if (typeof result === 'string' || result.name !== participant.name) return false;
    keys.add(result.key);
    names.add(result.name);
  }
  const cycle = value['cycle'];
  return (
    cycle.every((name: unknown) => typeof name === 'string' && names.has(name)) &&
    new Set(cycle).size === cycle.length
  );
}

@Injectable()
export class KaraokondoStore {
  private readonly document = inject(DOCUMENT);
  private readonly state = signal(EMPTY_SESSION);
  private readonly errorState = signal<'invalidStorage' | 'unavailableStorage' | null>(null);

  readonly session = this.state.asReadonly();
  readonly error = this.errorState.asReadonly();

  constructor() {
    try {
      const raw = this.storage().getItem(STORAGE_KEY);
      if (raw === null) return;
      const saved: unknown = JSON.parse(raw);
      if (isSession(saved)) {
        this.state.set(saved);
      } else {
        this.errorState.set('invalidStorage');
      }
    } catch (error) {
      this.errorState.set(error instanceof SyntaxError ? 'invalidStorage' : 'unavailableStorage');
    }
  }

  update(change: (session: Session) => Session): void {
    this.state.update(change);
    try {
      this.storage().setItem(STORAGE_KEY, JSON.stringify(this.state()));
      this.errorState.set(null);
    } catch {
      this.errorState.set('unavailableStorage');
    }
  }

  private storage(): Storage {
    const storage = this.document.defaultView?.localStorage;
    if (!storage) throw new Error('Local storage is unavailable');
    return storage;
  }
}
