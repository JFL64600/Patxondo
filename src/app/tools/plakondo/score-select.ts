import {
  Component,
  computed,
  ElementRef,
  inject,
  input,
  output,
  signal,
  viewChild,
} from '@angular/core';
import { LanguageService } from '../../core/preferences/language.service';
import { MAX_SCORE, MIN_SCORE } from './core/tournament/tournament';
import { PLAKONDO_TEXT } from './plakondo-text';

@Component({
  selector: 'app-score-select',
  template: `
    <button
      type="button"
      class="trigger"
      [class.empty]="score() === null"
      [attr.aria-label]="label()"
      aria-haspopup="dialog"
      [attr.aria-expanded]="opened()"
      [disabled]="disabled()"
      (click)="open()"
    >
      {{ score() ?? '—' }}
    </button>
    <dialog
      #sheet
      [attr.aria-label]="label()"
      (close)="opened.set(false)"
      (click)="dismiss($event)"
    >
      @if (opened()) {
        <div class="sheet">
          <p class="title">{{ label() }}</p>
          <div class="keys" role="group" [attr.aria-label]="label()">
            @for (points of options; track points) {
              <button
                type="button"
                class="key"
                [class.max]="points === max"
                [attr.aria-pressed]="score() === points"
                [disabled]="opponent() === points"
                (click)="choose(points)"
              >
                {{ points }}
              </button>
            }
          </div>
          <div class="actions">
            <button
              type="button"
              class="clear"
              [disabled]="score() === null"
              (click)="choose(null)"
            >
              {{ text().clearScore }}
            </button>
            <button type="button" class="cancel" (click)="close()">{{ text().cancel }}</button>
          </div>
        </div>
      }
    </dialog>
  `,
  styles: `
    :host {
      display: inline-block;
    }
    button {
      border: 1px solid var(--line);
      border-radius: 0.5rem;
      background: var(--surface);
      color: inherit;
      font: inherit;
      cursor: pointer;
      touch-action: manipulation;
    }
    button:disabled {
      cursor: default;
      opacity: 0.4;
    }
    .trigger {
      min-width: 3rem;
      min-height: 3rem;
      padding: 0.4rem;
      font-weight: 700;
      font-variant-numeric: tabular-nums;
    }
    .trigger.empty {
      color: var(--muted);
      font-weight: 400;
    }
    dialog {
      border: 0;
      padding: 0;
      background: transparent;
      color: var(--ink);
      max-width: 28rem;
      width: 100%;
    }
    dialog::backdrop {
      background: rgb(0 0 0 / 40%);
    }
    .sheet {
      background: var(--canvas);
      border: 1px solid var(--line);
      border-radius: 1rem;
      box-shadow: 0 0.5rem 2rem var(--shadow);
      padding: 1rem;
    }
    .title {
      margin: 0 0 0.75rem;
      font-weight: 600;
      text-align: center;
    }
    .keys {
      display: grid;
      grid-template-columns: repeat(7, minmax(0, 1fr));
      gap: 0.5rem;
    }
    .key {
      min-height: 3.25rem;
      font-size: 1.25rem;
      font-weight: 600;
      font-variant-numeric: tabular-nums;
    }
    .key.max {
      background: var(--accent);
      border-color: var(--accent);
      color: var(--on-accent);
    }
    .key[aria-pressed='true'] {
      outline: 3px solid var(--accent);
      outline-offset: 1px;
    }
    .actions {
      display: grid;
      grid-template-columns: 1fr 1fr;
      gap: 0.5rem;
      margin-top: 0.75rem;
    }
    .actions button {
      min-height: 3rem;
    }
    @media (max-width: 40rem) {
      dialog {
        margin: auto 0 0;
        max-width: none;
      }
      .sheet {
        border-radius: 1rem 1rem 0 0;
        padding-bottom: max(1rem, env(safe-area-inset-bottom));
      }
    }
  `,
})
export class ScoreSelect {
  readonly label = input.required<string>();
  readonly score = input.required<number | null>();
  readonly opponent = input.required<number | null>();
  readonly disabled = input(false);
  readonly scoreChange = output<number | null>();
  private readonly language = inject(LanguageService);
  protected readonly text = computed(() => PLAKONDO_TEXT[this.language.language()]);
  protected readonly opened = signal(false);
  protected readonly max = MAX_SCORE;
  protected readonly options = Array.from(
    { length: MAX_SCORE - MIN_SCORE + 1 },
    (_, index) => index + MIN_SCORE,
  );
  private readonly sheet = viewChild.required<ElementRef<HTMLDialogElement>>('sheet');

  protected open(): void {
    const dialog = this.sheet().nativeElement;
    this.opened.set(true);
    if (dialog.open) return;
    if (typeof dialog.showModal === 'function') dialog.showModal();
    else dialog.setAttribute('open', '');
  }

  protected close(): void {
    const dialog = this.sheet().nativeElement;
    if (typeof dialog.close === 'function') dialog.close();
    else dialog.removeAttribute('open');
    this.opened.set(false);
  }

  protected dismiss(event: MouseEvent): void {
    if (event.target === this.sheet().nativeElement) this.close();
  }

  protected choose(score: number | null): void {
    this.close();
    navigator.vibrate?.(15);
    this.scoreChange.emit(score);
  }
}
