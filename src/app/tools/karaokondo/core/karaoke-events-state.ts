import { FirebaseError } from 'firebase/app';
import { catchError, map, of, startWith, type Observable } from 'rxjs';
import { KaraokeNotConfigured, KaraokeTooLarge } from './karaoke-events.repository';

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
  return error instanceof KaraokeTooLarge ||
    (error instanceof FirebaseError &&
      (error.code === 'invalid-argument' || error.code === 'resource-exhausted') &&
      /size|bytes|too large/i.test(error.message))
    ? 'tooLarge'
    : 'writeError';
}
