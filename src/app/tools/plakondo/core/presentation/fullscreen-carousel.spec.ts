import { vi } from 'vitest';
import {
  handleCarouselKeydown,
  scheduleCarouselAdvance,
  type CarouselKeyboardActions,
} from './fullscreen-carousel';

describe('fullscreen carousel helpers', () => {
  afterEach(() => {
    vi.useRealTimers();
  });

  it('schedules one advance after the shared interval and cancels it on cleanup', () => {
    vi.useFakeTimers();
    const advance = vi.fn();
    const cleanup = scheduleCarouselAdvance(advance);

    vi.advanceTimersByTime(4999);
    expect(advance).not.toHaveBeenCalled();
    cleanup();
    vi.advanceTimersByTime(1);
    expect(advance).not.toHaveBeenCalled();

    scheduleCarouselAdvance(advance);
    vi.advanceTimersByTime(5000);
    expect(advance).toHaveBeenCalledOnce();
  });

  it('shares carousel keys, ignores editable controls and leaves button space to native activation', () => {
    const actions: CarouselKeyboardActions = {
      step: vi.fn(),
      togglePlayback: vi.fn(),
      exit: vi.fn(),
    };
    const send = (target: HTMLElement, key: string) => {
      const event = new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true });
      target.dispatchEvent(event);
      handleCarouselKeydown(event, true, actions);
      return event.defaultPrevented;
    };
    const root = document.createElement('div');
    const button = document.createElement('button');
    const input = document.createElement('input');
    root.append(button, input);

    expect(send(root, 'ArrowLeft')).toBe(true);
    expect(actions.step).toHaveBeenCalledWith(-1);
    expect(send(root, 'ArrowRight')).toBe(true);
    expect(actions.step).toHaveBeenCalledWith(1);
    expect(send(root, ' ')).toBe(true);
    expect(actions.togglePlayback).toHaveBeenCalledOnce();
    expect(send(root, 'Escape')).toBe(true);
    expect(actions.exit).toHaveBeenCalledOnce();
    expect(send(button, ' ')).toBe(false);
    expect(send(input, 'ArrowRight')).toBe(false);
    expect(actions.step).toHaveBeenCalledTimes(2);
    expect(send(root, 'Enter')).toBe(false);
  });
});
