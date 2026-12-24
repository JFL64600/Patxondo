import { Component, ElementRef, input, model, output, viewChildren } from '@angular/core';

/** Icon button attached to a tab, such as refreshing the tab's content. */
export interface EventTabAction {
  readonly label: string;
  readonly icon?: 'plus';
  readonly expanded?: boolean;
  readonly disabled?: boolean;
  readonly busy?: boolean;
}

export interface EventTab<T extends string = string> {
  readonly id: T;
  readonly label: string;
  readonly action?: EventTabAction;
}

/**
 * Tab bar shared by the event pages. Panels must use the ids `event-panel-{id}` and be
 * labelled by `event-tab-{id}`.
 */
@Component({
  selector: 'app-event-tabs',
  template: `
    <div class="tabs" role="tablist" [attr.aria-label]="label()" (keydown)="onKeydown($event)">
      @for (tab of tabs(); track tab.id) {
        <span class="tab" [class.selected]="active() === tab.id" role="presentation">
          <button
            #tabButton
            type="button"
            role="tab"
            [id]="'event-tab-' + tab.id"
            [attr.aria-controls]="'event-panel-' + tab.id"
            [attr.aria-selected]="active() === tab.id"
            [tabIndex]="active() === tab.id ? 0 : -1"
            (click)="active.set(tab.id)"
          >
            {{ tab.label }}
          </button>
          @if (tab.action; as action) {
            <!-- Outside the tablist's arrow-key navigation: reached with Tab from the tab. -->
            <button
              class="action"
              type="button"
              [attr.aria-label]="action.label"
              [title]="action.label"
              [disabled]="action.disabled"
              [attr.aria-busy]="action.busy || null"
              [attr.aria-expanded]="action.expanded ?? null"
              (click)="tabAction.emit(tab.id)"
              (keydown)="$event.stopPropagation()"
            >
              <svg viewBox="0 0 24 24" aria-hidden="true" [class.spinning]="action.busy">
                @if (action.icon === 'plus') {
                  <path d="M12 5v14M5 12h14" />
                } @else {
                  <path d="M20 11a8 8 0 1 0-2.3 5.6" />
                  <path d="M20 4v7h-7" />
                }
              </svg>
            </button>
          }
        </span>
      }
    </div>
  `,
  styles: `
    :host {
      display: block;
      margin-bottom: 1rem;
    }
    .tabs {
      display: flex;
      flex-wrap: wrap;
      gap: 0.5rem;
    }
    .tab {
      display: inline-flex;
    }
    button {
      min-height: 2.5rem;
      padding: 0.45rem 0.75rem;
      border: 1px solid var(--line);
      border-radius: 0.45rem;
      background: var(--canvas);
      color: var(--ink);
      font: inherit;
      cursor: pointer;
    }
    button[role='tab']:hover:not([aria-selected='true']) {
      background: var(--accent-soft);
    }
    button[aria-selected='true'] {
      border-color: var(--tile);
      background: var(--tile);
      color: var(--on-accent);
      font-weight: 650;
    }
    .tab:has(.action) button[role='tab'] {
      border-start-end-radius: 0;
      border-end-end-radius: 0;
    }
    /* Same colours whichever tab is selected; the outline follows the attached tab. */
    .action {
      display: inline-grid;
      place-items: center;
      padding: 0 0.6rem;
      border-inline-start-width: 0;
      border-start-start-radius: 0;
      border-end-start-radius: 0;
      background: var(--canvas);
      color: var(--tile);
    }
    .selected .action {
      border-color: var(--tile);
    }
    .action:hover:not(:disabled) {
      background: var(--accent-soft);
    }
    .action:disabled {
      cursor: default;
      opacity: 0.6;
    }
    svg {
      width: 1.1rem;
      height: 1.1rem;
      fill: none;
      stroke: currentColor;
      stroke-width: 2.2;
      stroke-linecap: round;
      stroke-linejoin: round;
    }
    .spinning {
      animation: spin 0.9s linear infinite;
    }
    @keyframes spin {
      to {
        transform: rotate(360deg);
      }
    }
    @media (prefers-reduced-motion: reduce) {
      .spinning {
        animation: none;
      }
    }
  `,
})
export class EventTabs<T extends string = string> {
  readonly tabs = input.required<readonly EventTab<T>[]>();
  readonly label = input.required<string>();
  readonly active = model.required<T>();
  readonly tabAction = output<T>();
  private readonly buttons = viewChildren<ElementRef<HTMLButtonElement>>('tabButton');

  protected onKeydown(event: KeyboardEvent): void {
    const tabs = this.tabs();
    const count = tabs.length;
    const current = tabs.findIndex(({ id }) => id === this.active());
    let next: number;
    switch (event.key) {
      case 'ArrowLeft':
        next = (current + count - 1) % count;
        break;
      case 'ArrowRight':
        next = (current + 1) % count;
        break;
      case 'Home':
        next = 0;
        break;
      case 'End':
        next = count - 1;
        break;
      default:
        return;
    }
    event.preventDefault();
    this.active.set(tabs[next].id);
    this.buttons()[next]?.nativeElement.focus();
  }
}
