import { NgTemplateOutlet } from '@angular/common';
import { Component, computed, inject } from '@angular/core';
import { LanguageService } from '../../core/preferences/language.service';
import { EventTeamsStore } from './core/data/event-teams.store';
import { createFinalBrackets } from './core/tournament/final-brackets';
import { PLAKONDO_TEXT } from './plakondo-text';

@Component({
  selector: 'app-event-finals',
  imports: [NgTemplateOutlet],
  template: `
    @let finals = result();
    <p>{{ text().finalsRules }}</p>
    @if (finals.status !== 'ready') {
      <p role="status">{{ text().finalsWaiting[finals.status] }}</p>
    } @else {
      <p>{{ text().finalsPreview }}</p>
      <ng-template #slot let-slot>
        @switch (slot.kind) {
          @case ('team') {
            <strong>{{ slot.team.teamName }}</strong>
            <small>{{ text().qualification(slot.team.group, slot.team.position) }}</small>
          }
          @case ('bye') {
            <span class="bye">{{ text().bye }}</span>
          }
          @case ('winner') {
            <span>{{ text().matchWinner(slot.match) }}</span>
          }
        }
      </ng-template>
      @for (bracket of finals.brackets; track $index; let index = $index) {
        <article>
          <h2>{{ text().finalBracket(index + 1) }}</h2>
          <p>
            {{ bracket.teams.length }} {{ text().teamsPlural }} · {{ bracket.size }}
            {{ text().places }}
          </p>
          <div class="bracket">
            @for (round of bracket.rounds; track $index) {
              <section class="round">
                <h3>{{ text().finalRound(round.length) }}</h3>
                <ol>
                  @for (match of round; track match.number) {
                    <li>
                      <small>{{ text().finalMatch(match.number) }}</small>
                      <div class="slot">
                        <ng-container
                          *ngTemplateOutlet="slot; context: { $implicit: match.first }"
                        />
                      </div>
                      <div class="slot">
                        <ng-container
                          *ngTemplateOutlet="slot; context: { $implicit: match.second }"
                        />
                      </div>
                    </li>
                  }
                </ol>
              </section>
            }
          </div>
        </article>
      }
    }
  `,
  styles: `
    :host {
      display: block;
    }
    article {
      margin-top: 1.5rem;
    }
    h2 {
      color: var(--accent-strong);
      font-size: 1.2rem;
    }
    h3 {
      font-size: 1rem;
    }
    .bracket {
      display: flex;
      gap: 1.25rem;
      overflow-x: auto;
      padding-bottom: 1rem;
    }
    .round {
      flex: 1 0 14rem;
      display: flex;
      flex-direction: column;
    }
    ol {
      display: flex;
      flex-direction: column;
      justify-content: space-around;
      gap: 1rem;
      flex: 1;
      list-style: none;
      padding: 0;
      margin: 0;
    }
    li {
      border: 1px solid var(--line);
      border-radius: 0.5rem;
      padding: 0.5rem;
    }
    .slot {
      display: flex;
      flex-direction: column;
      padding: 0.5rem;
      overflow-wrap: anywhere;
      min-height: 3.5rem;
      justify-content: center;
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
export class EventFinals {
  private readonly state = inject(EventTeamsStore);
  private readonly language = inject(LanguageService);
  protected readonly text = computed(() => PLAKONDO_TEXT[this.language.language()]);
  protected readonly result = computed(() =>
    createFinalBrackets(this.state.teams(), this.state.scores()),
  );
}
