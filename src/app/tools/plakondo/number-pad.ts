import { Component, ElementRef, input, output, signal, viewChild } from '@angular/core';

@Component({
  selector: 'app-number-pad',
  template: `
    <button
      type="button"
      class="trigger"
      [class.empty]="value() === null"
      [attr.aria-label]="label()"
      aria-haspopup="dialog"
      [attr.aria-expanded]="opened()"
      [disabled]="disabled()"
      (click)="open()"
    >
      {{ value() ?? '—' }}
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
            @for (number of options(); track number) {
              <button
                type="button"
                class="key"
                [class.max]="number === highlighted()"
                [attr.aria-label]="optionLabel()?.(number)"
                [attr.aria-pressed]="value() === number"
                [disabled]="value() !== number && disabledOptions().includes(number)"
                (click)="choose(number)"
              >
                {{ number }}
              </button>
            }
          </div>
          <div class="actions">
            <button
              type="button"
              class="clear"
              [disabled]="value() === null"
              (click)="choose(null)"
            >
              {{ clearLabel() }}
            </button>
            <button type="button" class="cancel" (click)="close()">{{ cancelLabel() }}</button>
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
      width: var(--number-pad-trigger-width, auto);
      min-width: 3rem;
      min-height: var(--number-pad-trigger-height, 3rem);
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
      grid-template-columns: repeat(var(--number-pad-columns, 7), minmax(0, 1fr));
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
export class NumberPad {
  readonly label = input.required<string>();
  readonly value = input.required<number | null>();
  readonly options = input.required<readonly number[]>();
  readonly disabled = input(false);
  readonly disabledOptions = input<readonly number[]>([]);
  readonly highlighted = input<number>();
  readonly optionLabel = input<(number: number) => string>();
  readonly clearLabel = input.required<string>();
  readonly cancelLabel = input.required<string>();
  readonly valueChange = output<number | null>();
  protected readonly opened = signal(false);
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

  protected choose(value: number | null): void {
    this.close();
    navigator.vibrate?.(15);
    this.valueChange.emit(value);
  }
}
