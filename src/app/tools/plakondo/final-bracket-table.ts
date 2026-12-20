import { NgTemplateOutlet } from '@angular/common';
import { Component, computed, inject, input, type TemplateRef } from '@angular/core';
import { LanguageService } from '../../core/preferences/language.service';
import type { BracketMatch } from './core/tournament/final-brackets';
import { PLAKONDO_TEXT } from './plakondo-text';

@Component({
  selector: 'app-final-bracket-table',
  imports: [NgTemplateOutlet],
  styleUrl: './finals-match-list.css',
  template: `
    <div class="bracket" [class.presenting]="presenting()">
      @for (column of columns(); track $index) {
        <section
          class="round"
          [class.left]="column.side === 'left'"
          [class.right]="column.side === 'right'"
          [class.final]="column.side === 'final'"
        >
          <h3>{{ text().finalRound(column.matchCount) }}</h3>
          <ol>
            @for (match of column.matches; track match.number) {
              <ng-container *ngTemplateOutlet="matchTemplate(); context: { $implicit: match }" />
            }
          </ol>
        </section>
      }
    </div>
  `,
  styles: `
    :host {
      display: block;
    }
    .bracket {
      display: flex;
      gap: 0.75rem;
      overflow-x: auto;
      padding-bottom: 1rem;
    }
    .round {
      flex: 1 0 6rem;
      display: flex;
      flex-direction: column;
    }
    .bracket:not(.presenting) .round {
      flex-basis: 9rem;
    }
    .round h3 {
      font-size: 1em;
      margin-top: 0;
      text-align: center;
    }
    .round.final {
      --final-match-border: var(--accent);
    }
  `,
})
export class FinalBracketTable {
  readonly rounds = input.required<readonly (readonly BracketMatch[])[]>();
  readonly presenting = input.required<boolean>();
  readonly matchTemplate = input.required<TemplateRef<{ $implicit: BracketMatch }>>();
  private readonly language = inject(LanguageService);
  protected readonly text = computed(() => PLAKONDO_TEXT[this.language.language()]);
  protected readonly columns = computed(() => {
    const rounds = this.rounds();
    const outerRounds = rounds.slice(0, -1);
    return [
      ...outerRounds.map((round) => ({
        side: 'left',
        matchCount: round.length,
        matches: round.slice(0, round.length / 2),
      })),
      { side: 'final', matchCount: 1, matches: rounds[rounds.length - 1] },
      ...outerRounds.reverse().map((round) => ({
        side: 'right',
        matchCount: round.length,
        matches: round.slice(round.length / 2),
      })),
    ];
  });
}
