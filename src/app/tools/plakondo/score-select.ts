import { Component, input, output } from '@angular/core';
import { MAX_SCORE, MIN_SCORE } from './core/tournament/tournament';

@Component({
  selector: 'app-score-select',
  template: `
    <select
      [attr.aria-label]="label()"
      [disabled]="disabled()"
      (change)="selectScore($event)"
    >
      <option value="" [selected]="score() === null">—</option>
      @for (points of options; track points) {
        <option [value]="points" [selected]="score() === points" [disabled]="opponent() === points">
          {{ points }}
        </option>
      }
    </select>
  `,
  styles: `
    select {
      border: 1px solid var(--line);
      border-radius: 0.4rem;
      background: var(--surface);
      color: inherit;
      font: inherit;
      min-height: 2.75rem;
      padding: 0.4rem;
    }
  `,
})
export class ScoreSelect {
  readonly label = input.required<string>();
  readonly score = input.required<number | null>();
  readonly opponent = input.required<number | null>();
  readonly disabled = input(false);
  readonly scoreChange = output<number | null>();
  protected readonly options = Array.from(
    { length: MAX_SCORE - MIN_SCORE + 1 },
    (_, index) => index + MIN_SCORE,
  );

  protected selectScore(event: Event): void {
    const select = event.target as HTMLSelectElement;
    const score = select.value === '' ? null : Number(select.value);
    select.value = String(this.score() ?? '');
    this.scoreChange.emit(score);
  }
}
