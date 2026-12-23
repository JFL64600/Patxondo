import { DOCUMENT } from '@angular/common';
import { DestroyRef, effect, inject, signal } from '@angular/core';

export const CAROUSEL_INTERVAL_MS = 5000;

export interface CarouselKeyboardActions {
  readonly step: (offset: number) => void;
  readonly togglePlayback: () => void;
  readonly exit: () => void;
}

export function createCarouselFullscreen(
  host: HTMLElement,
  document: Document,
  onExit: () => void,
  onError: (action: 'enter' | 'exit') => void,
) {
  let requested = false;
  let nativeFullscreen = false;

  async function exit(): Promise<void> {
    requested = false;
    nativeFullscreen = false;
    if (document.fullscreenElement !== host) return;
    try {
      await document.exitFullscreen();
    } catch {
      onError('exit');
    }
  }

  return {
    async enter(): Promise<void> {
      requested = true;
      try {
        await host.requestFullscreen();
        if (!requested) await exit();
      } catch {
        if (requested) onError('enter');
      }
    },
    exit,
    sync(): void {
      const wasNative = nativeFullscreen;
      nativeFullscreen = requested && document.fullscreenElement === host;
      if (wasNative && !nativeFullscreen) onExit();
    },
  };
}

export function scheduleCarouselAdvance(advance: () => void): () => void {
  const timer = setTimeout(advance, CAROUSEL_INTERVAL_MS);
  return () => clearTimeout(timer);
}

export function handleCarouselKeydown(
  event: KeyboardEvent,
  presenting: boolean,
  actions: CarouselKeyboardActions,
): void {
  if (!presenting) return;
  const target = event.target;
  if (target instanceof HTMLElement) {
    if (target.closest('input, select, textarea, [contenteditable="true"]')) return;
    if (event.key === ' ' && target.closest('button')) return;
  }
  const handlers: Record<string, () => void> = {
    ArrowLeft: () => actions.step(-1),
    ArrowRight: () => actions.step(1),
    ' ': actions.togglePlayback,
    Escape: actions.exit,
  };
  const handler = handlers[event.key];
  if (!handler) return;
  event.preventDefault();
  handler();
}

export interface PresentationOptions {
  readonly host: HTMLElement;
  readonly slideCount: () => number;
  /** Signals read here restart the autoplay timer when they change. */
  readonly currentSlide: () => unknown;
  readonly step: (offset: number) => void;
  /** Leaves the presentation as soon as this becomes true. */
  readonly mustStop: () => boolean;
  readonly errors: () => {
    readonly fullscreenFallback: string;
    readonly fullscreenExitError: string;
  };
}

/** Fullscreen autoplaying presentation; must be created in an injection context. */
export function createPresentation(options: PresentationOptions) {
  const presenting = signal(false);
  const playing = signal(true);
  const error = signal<string | null>(null);
  const fullscreen = createCarouselFullscreen(
    options.host,
    inject(DOCUMENT),
    () => stop(),
    (action) =>
      error.set(
        action === 'enter'
          ? options.errors().fullscreenFallback
          : options.errors().fullscreenExitError,
      ),
  );

  function stop(): void {
    presenting.set(false);
    void fullscreen.exit();
  }

  function togglePlayback(): void {
    playing.update((value) => !value);
  }

  effect(() => {
    if (presenting() && options.mustStop()) stop();
  });
  effect((onCleanup) => {
    if (!presenting() || !playing() || options.slideCount() < 2) return;
    options.currentSlide();
    onCleanup(scheduleCarouselAdvance(() => options.step(1)));
  });
  inject(DestroyRef).onDestroy(() => {
    if (presenting()) stop();
  });

  return {
    presenting: presenting.asReadonly(),
    playing: playing.asReadonly(),
    error: error.asReadonly(),
    start(): void {
      error.set(null);
      playing.set(true);
      presenting.set(true);
      void fullscreen.enter();
    },
    stop,
    togglePlayback,
    syncFullscreen: () => fullscreen.sync(),
    onKeydown(event: KeyboardEvent): void {
      handleCarouselKeydown(event, presenting(), {
        step: options.step,
        togglePlayback,
        exit: stop,
      });
    },
  };
}
