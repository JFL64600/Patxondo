import { Injectable, signal } from '@angular/core';
import { FirebaseError } from 'firebase/app';
import { catchError, map, of, startWith, type Observable } from 'rxjs';
import { KaraokeNotConfigured } from './karaoke-events.repository';

export function eventState<T>(source: Observable<T>) {
  return source.pipe(
    map((value) => ({ status: 'ready' as const, value })),
    catchError((error: unknown) =>
      of({
        status:
          error instanceof KaraokeNotConfigured
            ? ('unconfigured' as const)
            : ('loadError' as const),
      }),
    ),
    startWith({ status: 'loading' as const }),
  );
}

export function eventWriteError(error: unknown): 'tooLarge' | 'writeError' {
  return error instanceof FirebaseError &&
    (error.code === 'invalid-argument' || error.code === 'resource-exhausted') &&
    /size|bytes|too large/i.test(error.message)
    ? 'tooLarge'
    : 'writeError';
}

@Injectable({ providedIn: 'root' })
export class KaraokeLocalFolders {
  private readonly folders = signal<ReadonlyMap<string, readonly string[]>>(new Map());

  filenames(id: string): readonly string[] | undefined {
    return this.folders().get(id);
  }

  select(id: string, filenames: readonly string[]): void {
    this.folders.update((folders) => new Map(folders).set(id, filenames));
  }

  forget(id: string): void {
    this.folders.update((folders) => {
      const next = new Map(folders);
      next.delete(id);
      return next;
    });
  }
}
