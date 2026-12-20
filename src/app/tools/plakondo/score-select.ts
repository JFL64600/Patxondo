import { Component, computed, inject, input, output } from '@angular/core';
import { LanguageService } from '../../core/preferences/language.service';
import { MAX_SCORE, MIN_SCORE } from './core/tournament/tournament';
import { NumberPad } from './number-pad';
import { PLAKONDO_TEXT } from './plakondo-text';

@Component({
  selector: 'app-score-select',
  imports: [NumberPad],
  styles: ':host { display: inline-block; }',
  template: `
    <app-number-pad
      [label]="label()"
      [value]="score()"
      [options]="options"
      [disabled]="disabled()"
      [disabledOptions]="disabledOptions()"
      [highlighted]="max"
      [clearLabel]="text().clearScore"
      [cancelLabel]="text().cancel"
      (valueChange)="scoreChange.emit($event)"
    />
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
  protected readonly max = MAX_SCORE;
  protected readonly options = Array.from(
    { length: MAX_SCORE - MIN_SCORE + 1 },
    (_, index) => index + MIN_SCORE,
  );
  protected readonly disabledOptions = computed(() => {
    const opponent = this.opponent();
    return opponent === null ? [] : [opponent];
  });
}
