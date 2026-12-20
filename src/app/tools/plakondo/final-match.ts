import { Component, computed, inject, input, output } from '@angular/core';
import { LanguageService } from '../../core/preferences/language.service';
import type { BracketMatch, FinalMatchParticipants } from './core/tournament/final-brackets';
import { PLAKONDO_TEXT } from './plakondo-text';
import { ScoreSelect } from './score-select';

export interface FinalMatchScores {
  scoreA: number | null;
  scoreB: number | null;
}

@Component({
  selector: 'li[appFinalMatch]',
  imports: [ScoreSelect],
  template: `
    @let item = match();
    @let participants = resolved();
    <small class="match-label">{{ text().finalMatch(item.number) }}</small>
    <div class="match-card">
      @for (row of scoreRows; track row.slot) {
        @let team = participants?.[row.slot];
        @let slot = item[row.slot];
        <div class="slot">
          <span class="slot-name">
            @if (team) {
              <strong
                [attr.title]="presenting() ? null : text().qualification(team.group, team.position)"
                >{{ team.teamName }}</strong
              >
            } @else if (slot.kind === 'team') {
              <strong
                [attr.title]="
                  presenting() ? null : text().qualification(slot.team.group, slot.team.position)
                "
                >{{ slot.team.teamName }}</strong
              >
            } @else if (slot.kind === 'bye') {
              <span class="bye">{{ text().bye }}</span>
            } @else {
              <span>{{ text().matchWinner(slot.match) }}</span>
            }
          </span>
          @if (presenting()) {
            @if (participants?.score; as saved) {
              <strong class="slot-score">{{ saved[row.score] }}</strong>
            }
          } @else if (team && participants?.first && participants?.second) {
            <app-score-select
              [label]="text().matchScore(item.number, team.teamName)"
              [score]="scores()[row.score]"
              [opponent]="scores()[row.opponent]"
              [disabled]="saving()"
              (scoreChange)="scoreChange.emit({ side: row.score, score: $event })"
            />
          }
        </div>
      }
    </div>
  `,
  styles: `
    .match-label {
      display: block;
      padding-inline: 0.5rem;
    }
    .match-card {
      border: 1px solid var(--final-match-border, var(--line));
      border-radius: 0.5rem;
      padding-inline: 0.5rem;
    }
    .slot {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 0.5rem;
      padding: 0.5rem;
      min-height: 3.5rem;
    }
    .slot-name {
      min-width: 0;
      overflow-wrap: anywhere;
    }
    .slot + .slot {
      border-top: 1px solid var(--line);
    }
    small,
    .bye {
      color: var(--muted);
    }
  `,
})
export class FinalMatch {
  readonly match = input.required<BracketMatch>();
  readonly resolved = input<FinalMatchParticipants>();
  readonly scores = input.required<FinalMatchScores>();
  readonly presenting = input.required<boolean>();
  readonly saving = input.required<boolean>();
  readonly scoreChange = output<{ side: keyof FinalMatchScores; score: number | null }>();
  private readonly language = inject(LanguageService);
  protected readonly text = computed(() => PLAKONDO_TEXT[this.language.language()]);
  protected readonly scoreRows = [
    { slot: 'first', score: 'scoreA', opponent: 'scoreB' },
    { slot: 'second', score: 'scoreB', opponent: 'scoreA' },
  ] as const;
}
