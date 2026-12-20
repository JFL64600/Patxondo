import { NgTemplateOutlet } from '@angular/common';
import { Component, computed, inject, input, output, type TemplateRef } from '@angular/core';
import { LanguageService } from '../../core/preferences/language.service';
import type { BracketMatch } from './core/tournament/final-brackets';
import { PLAKONDO_TEXT } from './plakondo-text';

@Component({
  selector: 'app-final-rounds',
  imports: [NgTemplateOutlet],
  styleUrls: ['./finals-navigation.css', './finals-match-list.css'],
  template: `
    <div class="match-list mobile">
      <div class="navigation">
        <button
          type="button"
          [disabled]="selected() === 0"
          [attr.aria-label]="text().previousRound"
          (click)="roundChange.emit(selected() - 1)"
        >
          <svg viewBox="0 0 24 24" aria-hidden="true">
            <path d="M15 5l-7 7 7 7" />
          </svg>
        </button>
        <select
          #roundSelect
          [attr.aria-label]="text().round"
          (change)="roundChange.emit(roundSelect.selectedIndex)"
        >
          @for (round of rounds(); track $index) {
            <option [value]="$index" [selected]="$index === selected()">
              {{ text().finalRound(round.length) }}
            </option>
          }
        </select>
        <button
          type="button"
          [disabled]="selected() >= rounds().length - 1"
          [attr.aria-label]="text().nextRound"
          (click)="roundChange.emit(selected() + 1)"
        >
          <svg viewBox="0 0 24 24" aria-hidden="true">
            <path d="M9 5l7 7-7 7" />
          </svg>
        </button>
      </div>
      <ol>
        @for (match of rounds()[selected()]; track match.number) {
          <ng-container *ngTemplateOutlet="matchTemplate(); context: { $implicit: match }" />
        }
      </ol>
    </div>
  `,
  styles: `
    :host {
      display: block;
    }
    .match-list {
      display: grid;
      gap: 1.25rem;
      margin-top: 1rem;
    }
    .match-list ol {
      gap: 0.75rem;
    }
  `,
})
export class FinalRounds {
  readonly rounds = input.required<readonly (readonly BracketMatch[])[]>();
  readonly selected = input.required<number>();
  readonly matchTemplate = input.required<TemplateRef<{ $implicit: BracketMatch }>>();
  readonly roundChange = output<number>();
  private readonly language = inject(LanguageService);
  protected readonly text = computed(() => PLAKONDO_TEXT[this.language.language()]);
}
