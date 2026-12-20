import { DOCUMENT } from '@angular/common';
import { inject, Signal, signal } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { fromEvent, map } from 'rxjs';

export function injectMobileLayout(): Signal<boolean> {
  const media = inject(DOCUMENT).defaultView?.matchMedia?.('(max-width: 40rem)');
  if (!media) return signal(false);

  return toSignal(
    fromEvent<MediaQueryListEvent>(media, 'change').pipe(map((event) => event.matches)),
    {
      initialValue: media.matches,
    },
  );
}
