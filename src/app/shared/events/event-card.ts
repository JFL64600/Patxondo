import { Component, computed, inject, input, output } from '@angular/core';
import { RouterLink } from '@angular/router';
import { LanguageService } from '../../core/preferences/language.service';
import { EVENT_TEXT } from './event-text';

@Component({
  selector: 'li[app-event-card]',
  imports: [RouterLink],
  template: `
    <div class="event-tile">
      <a class="event-link" [routerLink]="link()" [attr.aria-label]="text().open(name())">
        <span class="tile-icon" aria-hidden="true">
          <svg viewBox="0 0 24 24">
            <rect x="3.5" y="5" width="17" height="16" rx="2.5"></rect>
            <path d="M7.5 3v4M16.5 3v4M4 9.5h16"></path>
            <path d="m9 14 2 2 4-4"></path>
          </svg>
        </span>
        <span class="tile-details">
          <strong>{{ name() }}</strong>
          @if (description()) {
            <small>{{ description() }}</small>
          }
        </span>
      </a>
      @if (canRemove()) {
        <button
          class="delete-button"
          type="button"
          [attr.aria-label]="text().remove(name())"
          [disabled]="removing()"
          (click)="remove.emit()"
        >
          <svg viewBox="0 0 24 24" aria-hidden="true">
            <path d="M6 7h12l-1 13H7L6 7zm3-4h6l1 2h4v2H4V5h4l1-2z"></path>
          </svg>
        </button>
      }
    </div>
  `,
  styles: `
    :host {
      display: block;
      min-width: 0;
    }
    .event-tile {
      display: flex;
      min-height: 5.25rem;
      align-items: center;
      gap: 1rem;
      padding: 1rem 1.2rem;
      border: 1px solid var(--line);
      border-radius: 0.9rem;
      background: var(--surface);
      box-shadow: 0 0.25rem 0.8rem var(--shadow);
      color: inherit;
      text-decoration: none;
      transition:
        border-color 120ms ease,
        transform 120ms ease;
    }
    .event-tile:hover {
      transform: translateY(-1px);
      border-color: var(--accent);
    }
    .event-link {
      display: flex;
      min-width: 0;
      flex: 1;
      align-items: center;
      gap: 1rem;
      color: inherit;
      text-decoration: none;
    }
    .delete-button {
      display: inline-flex;
      width: 2.75rem;
      height: 2.75rem;
      flex: 0 0 auto;
      align-items: center;
      justify-content: center;
      padding: 0.6rem;
      border: 1px solid var(--line);
      border-radius: 0.7rem;
      background: var(--surface);
      color: var(--accent-strong);
      cursor: pointer;
    }
    .delete-button:hover:not(:disabled) {
      border-color: var(--accent);
      background: var(--accent-soft);
    }
    .delete-button:disabled {
      cursor: not-allowed;
      opacity: 0.65;
    }
    .delete-button svg {
      width: 1.25rem;
      fill: currentColor;
    }
    .tile-icon {
      display: grid;
      width: 2.8rem;
      aspect-ratio: 1;
      flex: 0 0 auto;
      place-items: center;
      border-radius: 0.75rem;
      background: var(--accent-soft);
      color: var(--accent-strong);
    }
    .tile-icon svg {
      width: 1.4rem;
      fill: none;
      stroke: currentColor;
      stroke-linecap: round;
      stroke-linejoin: round;
      stroke-width: 1.7;
    }
    .tile-details {
      display: grid;
      min-width: 0;
      gap: 0.3rem;
    }
    strong {
      overflow: hidden;
      color: var(--ink);
      font-size: 0.98rem;
      text-overflow: ellipsis;
      white-space: nowrap;
    }
    small {
      overflow-wrap: anywhere;
      color: var(--muted);
      font-size: 0.78rem;
    }
  `,
})
export class EventCard {
  private readonly language = inject(LanguageService);
  protected readonly text = computed(() => EVENT_TEXT[this.language.language()]);
  readonly name = input.required<string>();
  readonly link = input.required<string>();
  readonly description = input<string | null>(null);
  readonly canRemove = input(false);
  readonly removing = input(false);
  readonly remove = output<void>();
}
