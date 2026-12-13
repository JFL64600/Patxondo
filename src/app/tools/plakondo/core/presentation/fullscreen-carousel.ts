export const CAROUSEL_INTERVAL_MS = 5000;

export interface CarouselKeyboardActions {
  readonly step: (offset: number) => void;
  readonly togglePlayback: () => void;
  readonly exit: () => void;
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
